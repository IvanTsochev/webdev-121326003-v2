// Sign-up and cancel through real HTTP requests against the app on a fresh in-memory database.
// Seed: Maria (user 1) is signed up for events 1 and 2; event 3 has 20 places and nobody;
// event 4 has 2 places and Georgi (user 2) in one of them.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, signIn } = require('./helpers');

let app;
let cookie;
test.beforeEach(async () => {
  app = await startApp();
  ({ cookie } = await signIn(app.url));
});
test.afterEach(async () => { await app.close(); });

const signUp = (eventId) => fetch(`${app.url}/api/events/${eventId}/registrations`, { method: 'POST', headers: { cookie } });
const cancel = (registrationId) => fetch(`${app.url}/api/registrations/${registrationId}`, { method: 'DELETE', headers: { cookie } });
const rows = async (eventId, userId) => (userId === undefined
  ? (await app.db.one('SELECT COUNT(*)::int AS n FROM registrations WHERE event_id = $1', [eventId])).n
  : (await app.db.one('SELECT COUNT(*)::int AS n FROM registrations WHERE event_id = $1 AND user_id = $2', [eventId, userId])).n);

async function freePlaces(eventId) {
  const res = await fetch(`${app.url}/api/events`, { headers: { cookie } });
  return (await res.json()).events.find((e) => e.id === eventId).freePlaces;
}

async function myEventIds() {
  const res = await fetch(`${app.url}/api/my/registrations`, { headers: { cookie } });
  assert.equal(res.status, 200);
  return (await res.json()).registrations.map((r) => r.event.id);
}

test('AC-1 a member who signs up for an event with free places gets 201 "You are signed up", the free places drop by one and a row is added', async () => {
  assert.equal(await freePlaces(3), 20);
  assert.equal(await rows(3, 1), 0);

  const res = await signUp(3);
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.equal(body.message, 'You are signed up');
  assert.equal(body.freePlaces, 19);

  assert.equal(await freePlaces(3), 19);
  assert.equal(await rows(3, 1), 1);
});

test('AC-2 AC-17 a member who signs up for a full event gets 409 "This event is full" and the rows stay equal to the limit', async () => {
  (await app.db.query("INSERT INTO users (id, email, password_hash, name) VALUES (3, 'third@example.com', 'x', 'Third')"));
  (await app.db.query('INSERT INTO registrations (event_id, user_id) VALUES (4, 3)'));
  assert.equal(await rows(4), 2, 'event 4 is full');

  const res = await signUp(4);
  assert.equal(res.status, 409);
  assert.deepEqual(await res.json(), { error: 'This event is full' });
  assert.equal(await rows(4), 2, 'still equal to the limit of 2');
  assert.equal(await rows(4, 1), 0);
});

test('AC-3 AC-18 a member who signs up for the same event a second time gets 409 "You are already signed up" and one row remains', async () => {
  assert.equal((await signUp(3)).status, 201);

  const res = await signUp(3);
  assert.equal(res.status, 409);
  assert.deepEqual(await res.json(), { error: 'You are already signed up' });
  assert.equal(await rows(3, 1), 1);
});

test('AC-4 a member who cancels a sign-up gets 204, no longer has that event under My events, and the row is gone', async () => {
  const { registration } = await (await signUp(3)).json();
  assert.ok((await myEventIds()).includes(3));

  const res = await cancel(registration.id);
  assert.equal(res.status, 204);

  assert.ok(!(await myEventIds()).includes(3));
  assert.equal(await rows(3, 1), 0);
  assert.equal((await app.db.one('SELECT COUNT(*)::int AS n FROM registrations WHERE id = $1', [registration.id])).n, 0);
});

test('AC-20 cancelling a sign-up that does not exist answers 404', async () => {
  const before = (await app.db.one('SELECT COUNT(*)::int AS n FROM registrations')).n;

  const res = await cancel(9999);
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: 'There is no such sign-up.' });
  assert.equal((await app.db.one('SELECT COUNT(*)::int AS n FROM registrations')).n, before);
});

test('AC-20 cancelling the same sign-up twice answers 404 the second time', async () => {
  const { registration } = await (await signUp(3)).json();
  assert.equal((await cancel(registration.id)).status, 204);
  assert.equal((await cancel(registration.id)).status, 404);
});

test('signing up for an event that does not exist answers 404 and adds no row', async () => {
  const before = (await app.db.one('SELECT COUNT(*)::int AS n FROM registrations')).n;

  for (const id of [9999, 'abc']) {
    const res = await signUp(id);
    assert.equal(res.status, 404, `event ${id}`);
    assert.deepEqual(await res.json(), { error: 'There is no such event.' });
  }
  assert.equal((await app.db.one('SELECT COUNT(*)::int AS n FROM registrations')).n, before);
});

test('My events lists only upcoming events the member signed up for', async () => {
  // Maria's seeded sign-ups are events 1 and 2; event 5 is in the past.
  (await app.db.query('INSERT INTO registrations (event_id, user_id) VALUES (5, 1)'));
  assert.deepEqual(await myEventIds(), [1, 2]);
});

test('AC-16 a visitor without a session who signs up gets 401, the service is not reached and no row is added', async (t) => {
  const eventsData = require('../src/data/events');
  const findById = t.mock.method(eventsData, 'findById');
  const before = (await app.db.one('SELECT COUNT(*)::int AS n FROM registrations')).n;

  const res = await fetch(`${app.url}/api/events/3/registrations`, { method: 'POST' });
  assert.equal(res.status, 401);
  assert.deepEqual(await res.json(), { error: 'Sign in to continue.' });
  assert.equal(findById.mock.callCount(), 0, 'the service never looked the event up');
  assert.equal((await app.db.one('SELECT COUNT(*)::int AS n FROM registrations')).n, before);
});

test('AC-16 a visitor without a session who cancels a sign-up gets 401 and the row stays', async () => {
  const id = (await app.db.one('SELECT id FROM registrations WHERE event_id = 1 AND user_id = 1')).id;

  const res = await fetch(`${app.url}/api/registrations/${id}`, { method: 'DELETE' });
  assert.equal(res.status, 401);
  assert.equal((await app.db.one('SELECT COUNT(*)::int AS n FROM registrations WHERE id = $1', [id])).n, 1);
});

test('AC-19 a member who cancels another member\'s sign-up gets 403 and that row stays in registrations', async () => {
  // Maria is signed in; the seeded sign-up for event 4 is Georgi's (user 2).
  const georgis = (await app.db.one('SELECT id FROM registrations WHERE event_id = 4 AND user_id = 2')).id;

  const res = await cancel(georgis);
  assert.equal(res.status, 403);
  assert.deepEqual(await res.json(), { error: 'You can only cancel your own sign-up.' });
  assert.equal((await app.db.one('SELECT COUNT(*)::int AS n FROM registrations WHERE id = $1', [georgis])).n, 1);
});
