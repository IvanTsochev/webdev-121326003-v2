// The upcoming events list: loading, empty, error and the list itself, and a Sign up button
// on every card. Whether a sign-up is allowed is decided by the server, never here.
import { signUp, readAnswer, UNREACHABLE } from './signup-result.mjs';

const section = document.getElementById('events');
const loading = document.getElementById('events-loading');
const errorBox = document.getElementById('events-error');
const retry = document.getElementById('events-retry');
const empty = document.getElementById('events-empty');
const list = document.getElementById('events-list');

const dateFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

function show(state) {
  loading.hidden = state !== 'loading';
  errorBox.hidden = state !== 'error';
  retry.hidden = state !== 'error';
  empty.hidden = state !== 'empty';
  list.hidden = state !== 'list';
  section.setAttribute('aria-busy', String(state === 'loading'));
}

function freePlacesText(n) {
  if (n === 0) return 'Full';
  return n === 1 ? '1 place left' : `${n} places left`;
}

function showFreePlaces(free, n) {
  free.className = n === 0 ? 'event-free event-full' : 'event-free';
  free.textContent = freePlacesText(n);
}

function markSignedUp(button) {
  button.disabled = true;
  button.textContent = 'Signed up';
  button.classList.add('button-done');
}

// The button and the line under it. The status line is a live region, so a screen reader
// hears the outcome; the button stays where it is, so focus is not lost.
function signUpControls(event, signedUp, free) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button';
  button.textContent = 'Sign up';
  button.setAttribute('aria-label', `Sign up for ${event.title}`);

  const status = document.createElement('p');
  status.className = 'event-status';
  status.setAttribute('role', 'status');

  if (signedUp) markSignedUp(button);

  button.addEventListener('click', async () => {
    button.disabled = true;
    button.textContent = 'Signing up…';
    button.setAttribute('aria-busy', 'true');
    status.textContent = '';
    status.classList.remove('event-status-error');

    const result = await signUp(event.id);
    button.removeAttribute('aria-busy');

    if (result.kind === 'signed-out') {
      window.location.assign('/login');
      return;
    }
    status.textContent = result.text;
    if (result.kind === 'signed-up') {
      showFreePlaces(free, result.freePlaces);
      markSignedUp(button);
      return;
    }
    status.classList.add('event-status-error');
    button.disabled = false;
    button.textContent = 'Sign up';
  });

  const row = document.createElement('div');
  row.className = 'event-actions';
  row.append(button, status);
  return row;
}

// Builds one card with textContent only, so a title can never inject markup.
function eventItem(event, signedUp) {
  const li = document.createElement('li');
  li.className = 'card event';

  const club = document.createElement('p');
  club.className = 'event-club';
  club.textContent = event.club.name;

  const title = document.createElement('h2');
  title.className = 'event-title';
  const link = document.createElement('a');
  link.href = `/events/${event.id}`;
  link.textContent = event.title;
  title.append(link);

  const when = document.createElement('time');
  when.dateTime = event.startsAt;
  when.textContent = dateFormat.format(new Date(event.startsAt));

  const meta = document.createElement('p');
  meta.className = 'muted';
  meta.append(when, ` · ${event.place}`);

  const free = document.createElement('p');
  showFreePlaces(free, event.freePlaces);

  li.append(club, title, meta, free, signUpControls(event, signedUp, free));
  return li;
}

// The body of one API answer, or null after sending a signed-out user to /login.
// Throws an Error with a readable sentence otherwise.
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
    return null;
  }
  if (answer.kind === 'error') throw new Error(answer.body.error || 'The events could not be loaded. Try again in a moment.');
  return answer.body;
}

async function load() {
  show('loading');
  try {
    // The events, and which of them I am already signed up for (both from the API).
    const [eventsBody, mineBody] = await Promise.all([getJson('/api/events'), getJson('/api/my/registrations')]);
    if (!eventsBody || !mineBody) return;
    const mine = new Set(mineBody.registrations.map((r) => r.event.id));

    if (eventsBody.events.length === 0) return show('empty');
    list.replaceChildren(...eventsBody.events.map((event) => eventItem(event, mine.has(event.id))));
    show('list');
  } catch (err) {
    errorBox.textContent = err.message;
    show('error');
  }
}

retry.addEventListener('click', load);
load();
