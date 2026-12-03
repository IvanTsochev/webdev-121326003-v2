// The organizer's event form: /organizer/events/new creates an event, /organizer/events/:id/edit
// changes one. "Suggest from announcement" asks the server, which asks the model; whatever comes
// back only fills the form and is marked as a suggestion. Nothing is saved until "Create event".
import { readAnswer, UNREACHABLE } from './signup-result.mjs';

const $ = (id) => document.getElementById(id);
const form = $('event-form');
const editId = /^\/organizer\/events\/(\d+)\/edit$/.exec(window.location.pathname)?.[1];
const FIELDS = ['title', 'startsAt', 'place', 'capacity'];
// form.title would be the form's own title attribute, so fields are looked up by name.
const field = (name) => form.elements.namedItem(name);

// One API call: { kind, body } as readAnswer gives it, or unreachable when there was no answer.
async function call(method, url, body) {
  try {
    const res = await fetch(url, {
      method,
      headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const answer = await readAnswer(res);
    if (answer.kind === 'signed-out') window.location.assign('/login');
    return answer;
  } catch {
    return { kind: 'unreachable' };
  }
}
const sentence = (answer, fallback) => (answer.kind === 'unreachable' ? UNREACHABLE : answer.body?.error || fallback);

function show(state) {
  $('form-loading').hidden = state !== 'loading';
  $('form-error').hidden = state !== 'error';
  $('form-retry').hidden = state !== 'error';
  $('form-empty').hidden = state !== 'empty';
  $('form-ready').hidden = state !== 'ready';
  $('form-section').setAttribute('aria-busy', String(state === 'loading'));
}

// <input type="datetime-local"> holds local time without a zone; the API wants an instant.
const pad = (n) => String(n).padStart(2, '0');
function toLocalInput(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const fromLocalInput = (value) => (value ? new Date(value).toISOString() : '');

function markSuggested(name, on) {
  document.querySelector(`.suggested[data-for="${name}"]`).hidden = !on;
}

let original = null; // the event as loaded, in edit mode

function fill(event) {
  field('title').value = event.title ?? '';
  field('startsAt').value = event.startsAt ? toLocalInput(event.startsAt) : '';
  field('place').value = event.place ?? '';
  field('capacity').value = event.capacity ?? '';
}

function formValues() {
  return {
    clubId: Number(field('club').value),
    title: field('title').value,
    startsAt: fromLocalInput(field('startsAt').value),
    place: field('place').value,
    capacity: field('capacity').value === '' ? undefined : Number(field('capacity').value),
  };
}

async function load() {
  show('loading');
  const clubs = await call('GET', '/api/me/clubs');
  if (clubs.kind !== 'ok') {
    $('form-error').textContent = sentence(clubs, 'Your clubs could not be loaded. Try again in a moment.');
    return show('error');
  }
  if (clubs.body.clubs.length === 0) return show('empty');
  $('club').replaceChildren(...clubs.body.clubs.map((club) => new Option(club.name, club.id)));

  if (editId) {
    const found = await call('GET', `/api/events/${editId}`);
    if (found.kind !== 'ok') {
      $('form-error').textContent = sentence(found, 'This event could not be loaded. Try again in a moment.');
      return show('error');
    }
    original = found.body.event;
    if (!clubs.body.clubs.some((c) => c.id === original.club.id)) {
      $('form-error').textContent = 'You can only edit events of a club you organise.';
      return show('error');
    }
    document.title = 'Edit event · Club Organiser';
    $('form-heading').textContent = `Edit: ${original.title}`;
    $('club').value = String(original.club.id);
    $('club').disabled = true; // the club of an event cannot be changed
    $('suggest').hidden = true;
    $('save').textContent = 'Save changes';
    fill(original);
  }
  show('ready');
}

// ---- Suggest from announcement ----------------------------------------------------------------
$('suggest-button').addEventListener('click', async () => {
  const button = $('suggest-button');
  const status = $('suggest-status');
  status.className = 'suggest-status';
  // Thinking: the model can take several seconds, and a free service may be waking up.
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  button.textContent = 'Reading the announcement…';
  status.textContent = 'This can take up to 10 seconds. You can keep filling in the form meanwhile.';

  const answer = await call('POST', '/api/events/suggestion', { text: $('announcement').value });

  button.disabled = false;
  button.removeAttribute('aria-busy');
  button.textContent = 'Suggest from announcement';
  if (answer.kind !== 'ok') {
    status.classList.add('suggest-status-error');
    status.textContent = sentence(answer, 'The suggestion did not work. Fill in the event yourself.');
    return;
  }
  const { suggestion, note } = answer.body;
  if (!suggestion) {
    status.classList.add('suggest-status-error');
    status.textContent = `${note}: the model could not help this time. The form still works as usual.`;
    return;
  }
  const filled = [];
  for (const name of FIELDS) {
    if (!(name in suggestion)) continue;
    field(name).value = name === 'startsAt' ? toLocalInput(suggestion.startsAt) : suggestion[name];
    markSuggested(name, true);
    filled.push(field(name).labels[0].firstChild.textContent.trim().toLowerCase());
  }
  status.textContent = `Suggested by the model: ${filled.join(', ')}. Check every marked field before you save; nothing is saved yet.`;
});

// A field the organizer changes is no longer the model's suggestion.
for (const name of FIELDS) {
  field(name).addEventListener('input', () => markSuggested(name, false));
}

// ---- Save -------------------------------------------------------------------------------------
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const error = $('save-error');
  error.textContent = '';
  const save = $('save');
  const label = save.textContent;
  save.disabled = true;
  save.textContent = 'Saving…';

  const values = formValues();
  let answer;
  if (editId) {
    // Only what changed: an edit that leaves the start alone is not checked against the clock.
    const patch = {};
    if (values.title !== original.title) patch.title = values.title;
    if (values.startsAt !== new Date(original.startsAt).toISOString()) patch.startsAt = values.startsAt;
    if (values.place !== original.place) patch.place = values.place;
    if (values.capacity !== original.capacity) patch.capacity = values.capacity;
    answer = await call('PATCH', `/api/events/${editId}`, patch);
  } else {
    answer = await call('POST', '/api/events', values);
  }

  if (answer.kind === 'ok') {
    window.location.assign(`/events/${answer.body.event.id}?saved=${editId ? 'changed' : 'created'}`);
    return;
  }
  error.textContent = sentence(answer, 'The event could not be saved. Try again in a moment.');
  error.focus();
  save.disabled = false;
  save.textContent = label;
});

$('form-retry').addEventListener('click', load);
load();
