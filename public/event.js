// One event: its details and a Sign up button for everybody, and for an organizer of its club
// the list of members who signed up and an Edit link. The server decides who sees the list.
import { signUp, readAnswer, UNREACHABLE } from './signup-result.mjs';

const eventId = Number(window.location.pathname.split('/')[2]);
const $ = (id) => document.getElementById(id);

const dateFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

// The body of one API answer; throws an Error with a sentence a person can read.
async function getJson(url) {
  let res;
  try {
    res = await fetch(url, { headers: { Accept: 'application/json' } });
  } catch {
    throw new Error(UNREACHABLE);
  }
  const answer = await readAnswer(res);
  if (answer.kind === 'unreachable') throw new Error(UNREACHABLE);
  if (answer.kind === 'signed-out') {
    window.location.assign('/login');
    return new Promise(() => {}); // the page is leaving
  }
  if (answer.kind === 'error') throw new Error(answer.body.error || 'This could not be loaded. Try again in a moment.');
  return answer.body;
}

function showEvent(state) {
  $('event-loading').hidden = state !== 'loading';
  $('event-error').hidden = state !== 'error';
  $('event-retry').hidden = state !== 'error';
  $('event-details').hidden = state !== 'details';
  $('event').setAttribute('aria-busy', String(state === 'loading'));
}

const freeText = (n) => (n === 0 ? 'Full' : n === 1 ? '1 place left' : `${n} places left`);

function showFree(n, capacity) {
  const free = $('event-free');
  free.className = n === 0 ? 'event-free event-full' : 'event-free';
  free.textContent = `${freeText(n)} of ${capacity}`;
}

function signUpButton(event, signedUp) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button';
  const status = document.createElement('p');
  status.className = 'event-status';
  status.setAttribute('role', 'status');

  const done = () => {
    button.disabled = true;
    button.textContent = 'Signed up';
    button.classList.add('button-done');
  };
  button.textContent = 'Sign up';
  if (signedUp) done();

  button.addEventListener('click', async () => {
    button.disabled = true;
    button.textContent = 'Signing up…';
    status.textContent = '';
    status.classList.remove('event-status-error');
    const result = await signUp(event.id);
    if (result.kind === 'signed-out') return window.location.assign('/login');
    status.textContent = result.text;
    if (result.kind === 'signed-up') {
      showFree(result.freePlaces, event.capacity);
      done();
      if (!$('signups').hidden) loadSignups();
      return;
    }
    status.classList.add('event-status-error');
    button.disabled = false;
    button.textContent = 'Sign up';
  });
  $('event-actions').replaceChildren(button, status);
}

function showSignups(state) {
  $('signups-loading').hidden = state !== 'loading';
  $('signups-error').hidden = state !== 'error';
  $('signups-empty').hidden = state !== 'empty';
  $('signups-list').hidden = state !== 'list';
}

async function loadSignups() {
  showSignups('loading');
  try {
    const { registrations } = await getJson(`/api/events/${eventId}/registrations`);
    if (registrations.length === 0) return showSignups('empty');
    $('signups-list').replaceChildren(...registrations.map((r) => {
      const li = document.createElement('li');
      li.textContent = r.name;
      return li;
    }));
    showSignups('list');
  } catch (err) {
    $('signups-error').textContent = err.message;
    showSignups('error');
  }
}

async function load() {
  showEvent('loading');
  try {
    const [{ event }, { registrations }, { clubs }] = await Promise.all([
      getJson(`/api/events/${eventId}`),
      getJson('/api/my/registrations'),
      getJson('/api/me/clubs'),
    ]);
    document.title = `${event.title} · Club Organiser`;
    $('event-club').textContent = event.club.name;
    $('event-title').textContent = event.title;
    $('event-when').dateTime = event.startsAt;
    $('event-when').textContent = dateFormat.format(new Date(event.startsAt));
    $('event-place').textContent = event.place;
    showFree(event.freePlaces, event.capacity);
    signUpButton(event, registrations.some((r) => r.event.id === event.id));
    showEvent('details');

    if (clubs.some((c) => c.id === event.club.id)) {
      $('event-edit').href = `/organizer/events/${event.id}/edit`;
      $('event-edit-row').hidden = false;
      $('signups').hidden = false;
      loadSignups();
    }
  } catch (err) {
    $('event-error').textContent = err.message;
    showEvent('error');
  }
}

// After the form saved this event, it sends the browser here with ?saved=created or ?saved=changed.
const saved = new URLSearchParams(window.location.search).get('saved');
if (saved === 'created') $('event-saved').textContent = 'The event is created. Members can see it on "Upcoming events" now.';
if (saved === 'changed') $('event-saved').textContent = 'Your changes are saved.';

$('event-retry').addEventListener('click', load);
load();
