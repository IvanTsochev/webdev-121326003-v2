// The model feature (AC-9). An organizer pastes the text of an announcement, for example a
// Facebook post, and Gemini suggests the title, start, place and limit for the event form.
// The organizer corrects the form and presses Save: nothing here ever saves an event.
//
// What leaves the app: only the announcement text the organizer pasted, and today's date.
// Nothing about any member is sent.
//
// When the model cannot help (no key, a timeout, a 429 or any other error, or an answer that
// does not hold up), the fallback is no suggestion and the note "Fill in the event yourself".
// Every field the model suggests goes through the same checks as an event typed by hand.
const organizers = require('../data/organizers');
const { ServiceError } = require('./errors');
const { fields } = require('./organizer');

const FALLBACK_NOTE = 'Fill in the event yourself';
const TIMEOUT_MS = 10_000;
const MAX_ANNOUNCEMENT = 4000;
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
// gemini-2.5-flash answers 404 to keys made after it was retired; this is the current cheap model.
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

// Google's own reason for an error, such as "INVALID_ARGUMENT Model not found". It names the
// problem with the request, never the announcement, so it can go to the log.
async function reasonFrom(res) {
  try {
    const { error } = await res.json();
    const reason = [error?.status, error?.message].filter(Boolean).join(' ');
    return reason ? `: ${reason.slice(0, 200)}` : '';
  } catch {
    return '';
  }
}

// The real client: one HTTPS call to the Gemini API. Null without a key, so the app runs without one.
function createGeminiClient({ apiKey, model, fetchFn }) {
  if (!apiKey) return null;
  return {
    async generate(prompt, { signal }) {
      const res = await fetchFn(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        // The key goes in a header, never in the address, so it does not end up in access logs.
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          // No thinking setting: Gemini 3 Flash-Lite cannot switch thinking off and answers 400 to
          // thinkingBudget; its default is already the lowest level, "minimal".
          generationConfig: { responseMimeType: 'application/json', temperature: 0 },
        }),
        signal,
      });
      if (!res.ok) throw new Error(`the model answered ${res.status}${await reasonFrom(res)}`);
      const body = await res.json();
      return body.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    },
  };
}

// The client from the environment: GEMINI_API_KEY and MODEL_NAME. Null without a key, and the
// app still works. This file is the only one that names the provider.
function modelClientFromEnv(env, fetchFn) {
  return createGeminiClient({ apiKey: env.GEMINI_API_KEY, model: env.MODEL_NAME || DEFAULT_MODEL, fetchFn });
}

function buildPrompt(announcement, today) {
  return [
    'You read the announcement of a student club event and fill in a form.',
    `Today is ${today.toISOString()}. Times in the announcement are in Bulgarian time (Europe/Sofia).`,
    'Answer with JSON only: {"title": string, "startsAt": ISO 8601 date-time with a time-zone offset, "place": string, "capacity": whole number}.',
    'Leave out every field the announcement does not state. Do not guess.',
    '',
    'Announcement:',
    '"""',
    announcement,
    '"""',
  ].join('\n');
}

// Runs the call with a deadline. The client gets the signal, and the race makes sure a client
// that ignores it still cannot hold the request.
function withTimeout(call, ms) {
  const controller = new AbortController();
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`no answer within ${ms} ms`);
      err.name = 'TimeoutError';
      controller.abort(err);
      reject(err);
    }, ms);
  });
  return Promise.race([call(controller.signal), deadline]).finally(() => clearTimeout(timer));
}

// The fields of the model's answer that hold up, or null when none does. The model will
// confidently invent a date in the past or a limit of -3: those are dropped, not shown.
function checkSuggestion(answer, today) {
  let data;
  try {
    data = JSON.parse(answer);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;

  const suggestion = {};
  const keep = (key, check) => {
    if (!(key in data)) return;
    try {
      suggestion[key] = check(data[key]);
    } catch {
      // A field that does not hold up is left out of the suggestion.
    }
  };
  keep('title', (value) => fields.requiredText(value, 'title'));
  keep('startsAt', (value) => fields.startInstant(value, today));
  keep('place', (value) => fields.requiredText(value, 'place'));
  keep('capacity', fields.capacityValue);
  return Object.keys(suggestion).length > 0 ? suggestion : null;
}

// Review R8: the free model quota is shared, so each organizer gets MAX_PER_HOUR model calls per
// hour. The count lives in this process, so a restart clears it.
const MAX_PER_HOUR = 20;
const HOUR_MS = 60 * 60 * 1000;
const LIMITED = `You have asked for ${MAX_PER_HOUR} suggestions in the last hour. Fill in the event yourself or try again later.`;

function createAnnouncementService(db, {
  client,
  now = () => new Date(),
  timeoutMs = TIMEOUT_MS,
  log = (line) => console.error(line),
} = {}) {
  const fallback = () => ({ suggestion: null, note: FALLBACK_NOTE });
  // When each organizer called the model, in ms, only the last hour kept.
  const calls = new Map();

  // Records one model call for `userId`, or throws too_many_requests when the hour is used up.
  function takeCall(userId, at) {
    const recent = (calls.get(userId) ?? []).filter((t) => at - t < HOUR_MS);
    if (recent.length >= MAX_PER_HOUR) throw new ServiceError('too_many_requests', LIMITED);
    calls.set(userId, [...recent, at]);
  }

  // { suggestion, note }: a checked suggestion for the form, or none and the fallback note.
  async function suggestEvent(userId, text) {
    // Only organizers create events, and the free model quota is shared by the whole course.
    if ((await organizers.clubsOf(db, userId)).length === 0) {
      throw new ServiceError('forbidden', 'Only club organizers can ask for a suggestion.');
    }
    const announcement = typeof text === 'string' ? text.trim() : '';
    if (!announcement) throw new ServiceError('invalid_event', 'Paste the announcement first.');
    if (announcement.length > MAX_ANNOUNCEMENT) {
      throw new ServiceError('invalid_event', `The announcement can be at most ${MAX_ANNOUNCEMENT} characters.`);
    }
    if (!client) return fallback(); // no key: the app works without the model

    const today = now();
    takeCall(userId, today.getTime());
    let answer;
    try {
      answer = await withTimeout((signal) => client.generate(buildPrompt(announcement, today), { signal }), timeoutMs);
    } catch (err) {
      // A timeout, a 429 or any other failure. The log names the failure, never the announcement.
      log(`The model did not answer: ${err.name}: ${err.message}`);
      return fallback();
    }
    const suggestion = checkSuggestion(answer, today);
    return suggestion ? { suggestion, note: null } : fallback();
  }

  return { suggestEvent };
}

module.exports = { createAnnouncementService, createGeminiClient, modelClientFromEnv, FALLBACK_NOTE };
