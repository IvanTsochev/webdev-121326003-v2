// My sign-ups for upcoming events, each with Cancel: loading, empty, error and the list.
// Whether a sign-up may be cancelled is decided by the server, never here.
import { cancelSignUp, readAnswer, UNREACHABLE } from './signup-result.mjs';

const section = document.getElementById('mine');
const loading = document.getElementById('mine-loading');
const errorBox = document.getElementById('mine-error');
const retry = document.getElementById('mine-retry');
const empty = document.getElementById('mine-empty');
const browse = document.getElementById('mine-browse');
const list = document.getElementById('mine-list');
const pageStatus = document.getElementById('mine-status');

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

// After a row is removed, focus goes to the next Cancel button, so a keyboard user keeps their place.
function removeRow(li) {
  const next = li.nextElementSibling ?? li.previousElementSibling;
  li.remove();
  if (next) {
    next.querySelector('button')?.focus();
  } else {
    show('empty');
    browse.focus();
  }
}

// Builds one card with textContent only, so a title can never inject markup.
function registrationItem(registration) {
  const { event } = registration;
  const li = document.createElement('li');
  li.className = 'card event';

  const club = document.createElement('p');
  club.className = 'event-club';
  club.textContent = event.club.name;

  const title = document.createElement('h2');
  title.className = 'event-title';
  title.textContent = event.title;

  const when = document.createElement('time');
  when.dateTime = event.startsAt;
  when.textContent = dateFormat.format(new Date(event.startsAt));

  const meta = document.createElement('p');
  meta.className = 'muted';
  meta.append(when, ` · ${event.place}`);

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button button-secondary';
  button.textContent = 'Cancel';
  button.setAttribute('aria-label', `Cancel sign-up for ${event.title}`);

  const status = document.createElement('p');
  status.className = 'event-status event-status-error';
  status.setAttribute('role', 'status');

  button.addEventListener('click', async () => {
    button.disabled = true;
    button.textContent = 'Cancelling…';
    button.setAttribute('aria-busy', 'true');
    status.textContent = '';
    pageStatus.textContent = '';

    const result = await cancelSignUp(registration.id);
    button.removeAttribute('aria-busy');

    if (result.kind === 'signed-out') {
      window.location.assign('/login');
      return;
    }
    if (result.kind === 'cancelled') {
      pageStatus.textContent = result.text;
      removeRow(li);
      return;
    }
    status.textContent = result.text;
    button.disabled = false;
    button.textContent = 'Cancel';
  });

  const row = document.createElement('div');
  row.className = 'event-actions';
  row.append(button, status);

  li.append(club, title, meta, row);
  return li;
}

async function load() {
  show('loading');
  pageStatus.textContent = '';
  try {
    let res;
    try {
      res = await fetch('/api/my/registrations', { headers: { Accept: 'application/json' } });
    } catch {
      throw new Error(UNREACHABLE);
    }
    const answer = await readAnswer(res);
    if (answer.kind === 'unreachable') throw new Error(UNREACHABLE);
    if (answer.kind === 'signed-out') {
      window.location.assign('/login');
      return;
    }
    if (answer.kind === 'error') throw new Error(answer.body.error || 'Your sign-ups could not be loaded. Try again in a moment.');

    const { registrations } = answer.body;
    if (registrations.length === 0) return show('empty');
    list.replaceChildren(...registrations.map(registrationItem));
    show('list');
  } catch (err) {
    errorBox.textContent = err.message;
    show('error');
  }
}

retry.addEventListener('click', load);
load();
