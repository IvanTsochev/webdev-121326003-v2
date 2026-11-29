// The upcoming events list: loading, empty, error and the list itself.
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

// Builds one card with textContent only, so a title can never inject markup.
function eventItem(event) {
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

  const free = document.createElement('p');
  free.className = event.freePlaces === 0 ? 'event-free event-full' : 'event-free';
  free.textContent = freePlacesText(event.freePlaces);

  li.append(club, title, meta, free);
  return li;
}

async function load() {
  show('loading');
  try {
    const res = await fetch('/api/events', { headers: { Accept: 'application/json' } });
    if (res.status === 401) {
      window.location.assign('/login');
      return;
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || 'The events could not be loaded. Try again in a moment.');

    if (body.events.length === 0) return show('empty');
    list.replaceChildren(...body.events.map(eventItem));
    show('list');
  } catch (err) {
    errorBox.textContent = err instanceof TypeError
      ? 'Could not reach the server. Check your connection and try again.'
      : err.message;
    show('error');
  }
}

retry.addEventListener('click', load);
load();
