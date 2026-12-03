// The model feature (AC-9), tested with fake clients: the real model is never called here.
// Three cases matter: a good answer that is used, nonsense that is rejected, and no answer at all.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createAnnouncementService, createGeminiClient, modelClientFromEnv, FALLBACK_NOTE } = require('../src/services/announcement');
const { ServiceError } = require('../src/services/errors');
const { openTestDatabase } = require('./helpers');

const MARIA = 1; // organises Chess Club
const NOW = new Date('2027-01-10T12:00:00Z');
const POST = 'Chess club: Rapid night on 20 January at 19:00 in Room 1234, 12 places. Come and play!';

const fakeClient = (answer) => {
  const calls = [];
  return {
    calls,
    async generate(prompt, options) {
      calls.push({ prompt, options });
      return typeof answer === 'function' ? answer(options) : answer;
    },
  };
};

async function setup(client, extra = {}) {
  const db = await openTestDatabase();
  const logged = [];
  const service = createAnnouncementService(db, { client, now: () => NOW, timeoutMs: 20, log: (l) => logged.push(l), ...extra });
  const events = async () => (await db.one('SELECT COUNT(*)::int AS n FROM events')).n;
  return { db, service, logged, events };
}

async function rejectsCode(promise, code) {
  await assert.rejects(promise, (err) => {
    assert.ok(err instanceof ServiceError, `expected a ServiceError, got ${err}`);
    assert.equal(err.code, code);
    return true;
  });
}

const fallback = { suggestion: null, note: FALLBACK_NOTE };

test('AC-9 with no key there is no model call: no suggestion, the note "Fill in the event yourself", and nothing saved', async () => {
  const { service, events } = await setup(null);
  const before = (await events());
  assert.deepEqual(await service.suggestEvent(MARIA, POST), fallback);
  assert.equal(FALLBACK_NOTE, 'Fill in the event yourself');
  assert.equal((await events()), before);
});

test('AC-9 a model that never answers is cut off after the timeout and the fallback is used', async () => {
  let signal;
  const client = fakeClient((options) => {
    signal = options.signal;
    return new Promise(() => {}); // never settles, as a provider that hangs
  });
  const { service, logged, events } = await setup(client);
  const before = (await events());

  assert.deepEqual(await service.suggestEvent(MARIA, POST), fallback);
  assert.equal(signal.aborted, true, 'the request is aborted, not left running');
  assert.match(logged[0], /TimeoutError/);
  assert.equal((await events()), before);
});

test('AC-9 a 429 from the model gives the fallback, and the log never contains the announcement', async () => {
  const client = { async generate() { throw new Error('the model answered 429'); } };
  const { service, logged } = await setup(client);
  assert.deepEqual(await service.suggestEvent(MARIA, POST), fallback);
  assert.match(logged[0], /429/);
  assert.ok(!logged[0].includes('Rapid night'), 'what the organizer pasted stays out of the log');
});

test('a good answer is used: every field is checked and the start is stored in UTC, but nothing is saved', async () => {
  const client = fakeClient('{"title":" Rapid night ","startsAt":"2027-01-20T19:00:00+02:00","place":"Room 1234","capacity":12}');
  const { service, events } = await setup(client);
  const before = (await events());

  assert.deepEqual(await service.suggestEvent(MARIA, POST), {
    suggestion: { title: 'Rapid night', startsAt: '2027-01-20T17:00:00.000Z', place: 'Room 1234', capacity: 12 },
    note: null,
  });
  assert.equal((await events()), before, 'a suggestion only fills the form; the organizer presses Save');
});

test('nonsense is rejected: a field that does not hold up is dropped, and an answer with nothing usable is the fallback', async () => {
  const partial = fakeClient('{"title":"Rapid night","startsAt":"2020-01-01T10:00:00Z","capacity":-3}');
  assert.deepEqual(await (await setup(partial)).service.suggestEvent(MARIA, POST), {
    suggestion: { title: 'Rapid night' }, // the past date and the negative limit are dropped; there was no place
    note: null,
  });

  for (const answer of ['not json at all', '[1, 2]', 'null', '42', '{"title":"","capacity":0}', '{}']) {
    assert.deepEqual(await (await setup(fakeClient(answer))).service.suggestEvent(MARIA, POST), fallback, answer);
  }
});

test('the prompt carries the announcement and today, and nothing about any member', async () => {
  const client = fakeClient('{}');
  await (await setup(client)).service.suggestEvent(MARIA, `  ${POST}  `);
  const { prompt } = client.calls[0];
  assert.ok(prompt.includes(POST));
  assert.ok(prompt.includes('2027-01-10T12:00:00.000Z'));
  for (const secret of ['maria@example.com', 'Maria Petrova', 'Georgi']) assert.ok(!prompt.includes(secret), secret);
});

test('only an organizer may ask, and the text must be there and not too long; the model is not called otherwise', async () => {
  const client = fakeClient('{}');
  const { db, service } = await setup(client);
  (await db.query("INSERT INTO users (id, email, password_hash, name) VALUES (3, 'member@example.com', 'x', 'Member')"));

  await rejectsCode(service.suggestEvent(3, POST), 'forbidden');
  await rejectsCode(service.suggestEvent(MARIA, '   '), 'invalid_event');
  await rejectsCode(service.suggestEvent(MARIA, undefined), 'invalid_event');
  await rejectsCode(service.suggestEvent(MARIA, 'x'.repeat(4001)), 'invalid_event');
  assert.equal(client.calls.length, 0);
});

test('without a clock, a timeout or a log the service uses the real ones', async (t) => {
  t.mock.method(console, 'error', () => {});
  const db = await openTestDatabase();
  const client = { async generate() { throw new Error('the model answered 503'); } };
  assert.deepEqual(await createAnnouncementService(db, { client }).suggestEvent(MARIA, POST), fallback);
  assert.match(console.error.mock.calls[0].arguments[0], /503/);
});

test('the real client is null without a key, sends the key in a header, and turns an error status into a throw', async () => {
  assert.equal(createGeminiClient({ apiKey: '', model: 'gemini-2.5-flash', fetchFn: fetch }), null);

  const sent = [];
  const answers = [
    { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"title":"x"}' }] } }] }) },
    { ok: true, status: 200, json: async () => ({}) },
    { ok: false, status: 429, json: async () => ({}) },
  ];
  const fetchFn = async (url, init) => { sent.push({ url, init }); return answers.shift(); };
  const client = createGeminiClient({ apiKey: 'test-key', model: 'gemini-2.5-flash', fetchFn });
  const signal = new AbortController().signal;

  assert.equal(await client.generate('the prompt', { signal }), '{"title":"x"}');
  assert.equal(sent[0].url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent');
  assert.equal(sent[0].init.headers['x-goog-api-key'], 'test-key');
  assert.ok(!sent[0].url.includes('test-key'), 'the key is never in the address');
  assert.equal(sent[0].init.signal, signal);
  assert.equal(JSON.parse(sent[0].init.body).contents[0].parts[0].text, 'the prompt');
  assert.equal(JSON.parse(sent[0].init.body).generationConfig.thinkingConfig, undefined, 'no thinking setting: Gemini 3 Flash-Lite answers 400 to one');

  assert.equal(await client.generate('again', { signal }), '', 'an answer without text is empty, not a crash');
  await assert.rejects(client.generate('third', { signal }), /429/);
});

test('the client from the environment: none without a key, the default model unless MODEL_NAME says otherwise', async () => {
  assert.equal(modelClientFromEnv({}, fetch), null);
  const urls = [];
  const fetchFn = async (url) => { urls.push(url); return { ok: true, status: 200, json: async () => ({}) }; };
  await modelClientFromEnv({ GEMINI_API_KEY: 'k' }, fetchFn).generate('p', {});
  await modelClientFromEnv({ GEMINI_API_KEY: 'k', MODEL_NAME: 'gemini-2.0-flash' }, fetchFn).generate('p', {});
  assert.match(urls[0], /models\/gemini-3\.5-flash-lite:generateContent$/);
  assert.match(urls[1], /models\/gemini-2\.0-flash:generateContent$/);
});

test("an error from the model carries Google's reason into the log line, and nothing else", async () => {
  const answers = [
    { ok: false, status: 400, json: async () => ({ error: { code: 400, status: 'INVALID_ARGUMENT', message: 'thinking_budget is not supported by this model.' } }) },
    { ok: false, status: 404, json: async () => ({ error: { message: 'models/x is not found' } }) },
    { ok: false, status: 502, json: async () => { throw new SyntaxError('Unexpected token <'); } },
    { ok: false, status: 500, json: async () => ({ error: { status: 'INTERNAL', message: 'x'.repeat(500) } }) },
  ];
  const client = createGeminiClient({ apiKey: 'k', model: 'm', fetchFn: async () => answers.shift() });
  const signal = new AbortController().signal;

  await assert.rejects(client.generate('p', { signal }), { message: 'the model answered 400: INVALID_ARGUMENT thinking_budget is not supported by this model.' });
  await assert.rejects(client.generate('p', { signal }), { message: 'the model answered 404: models/x is not found' });
  await assert.rejects(client.generate('p', { signal }), { message: 'the model answered 502' }, 'an HTML error page adds nothing');
  const long = await client.generate('p', { signal }).catch((err) => err.message);
  assert.equal(long.length, 'the model answered 500: '.length + 200, 'the reason is cut at 200 characters');
});
