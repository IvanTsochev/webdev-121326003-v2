// Slice 3, step 4: the organizer endpoints over real HTTP requests.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, signIn } = require('./helpers');

let app;
let maria;
let georgi;
test.beforeEach(async () => {
  app = await startApp({ now: () => new Date('2027-01-10T12:00:00Z') });
  // The seed's dates are relative to when the migration ran, so from this test's clock they would all
  // have started already. Each one keeps its distance but is moved onto the clock, so event 1 is still
  // upcoming and event 5 still past (Exercise 5, review R3: an event that has started cannot be edited).
  await app.db.query('UPDATE events SET starts_at = starts_at - now() + $1::timestamptz', ['2027-01-10T12:00:00Z']);
  maria = (await signIn(app.url)).cookie;
  georgi = (await signIn(app.url, 'georgi@example.com')).cookie;
});
test.afterEach(async () => { await app.close(); });

const send = (method, path, { cookie, body, raw } = {}) => fetch(`${app.url}${path}`, {
  method,
  headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) },
  body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
});
// The row with starts_at as text, so a before/after comparison reads like the API's answer.
const eventRow = async (id) => {
  const row = await app.db.one('SELECT club_id, title, starts_at, place, capacity FROM events WHERE id = $1', [id]);
  return { ...row, starts_at: row.starts_at.toISOString() };
};
const eventCount = async () => (await app.db.one('SELECT COUNT(*)::int AS n FROM events')).n;

const NEW_EVENT = { clubId: 1, title: 'Rapid chess night', startsAt: '2027-01-20T17:00:00Z', place: 'Room 1234', capacity: 12 };

test("AC-5 POST /api/events gives the organizer 201 and a row with the club's id, and the event is in GET /api/events", async () => {
  const res = await send('POST', '/api/events', { cookie: maria, body: NEW_EVENT });
  assert.equal(res.status, 201);
  const { event } = await res.json();
  assert.equal((await eventRow(event.id)).club_id, 1);

  const list = await (await send('GET', '/api/events', { cookie: maria })).json();
  assert.ok(list.events.some((e) => e.id === event.id && e.title === 'Rapid chess night'));
});

test("AC-5 POST /api/events for another club's event is 403 and no row is added", async () => {
  const before = await eventCount();
  const res = await send('POST', '/api/events', { cookie: georgi, body: NEW_EVENT });
  assert.equal(res.status, 403);
  assert.deepEqual(await res.json(), { error: 'You can only add events to a club you organise.' });
  assert.equal(await eventCount(), before);
});

test('POST /api/events with invalid data is 422, and an unreadable body is 400', async () => {
  const before = await eventCount();
  assert.equal((await send('POST', '/api/events', { cookie: maria, body: { ...NEW_EVENT, capacity: 0 } })).status, 422);
  assert.equal((await send('POST', '/api/events', { cookie: maria, raw: '{not json' })).status, 400);
  assert.equal(await eventCount(), before);
});

test("AC-7 PATCH of another club's event is 403 and the row is unchanged", async () => {
  const before = await eventRow(1); // Chess, Maria's club
  const res = await send('PATCH', '/api/events/1', { cookie: georgi, body: { title: 'Taken over' } });
  assert.equal(res.status, 403);
  assert.deepEqual(await eventRow(1), before);
});

test('PATCH by the organizer is 200; an event that does not exist is 404; invalid data is 422', async () => {
  const ok = await send('PATCH', '/api/events/1', { cookie: maria, body: { title: 'Blitz finals' } });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).event.title, 'Blitz finals');
  assert.equal((await send('PATCH', '/api/events/99', { cookie: maria, body: { title: 'x' } })).status, 404);
  assert.equal((await send('PATCH', '/api/events/1', { cookie: maria, body: { capacity: 1 } })).status, 422);
});

test('AC-6 GET /api/events/:id/registrations gives the organizer 200 with names and a member 403', async () => {
  const ok = await send('GET', '/api/events/1/registrations', { cookie: maria });
  assert.equal(ok.status, 200);
  assert.deepEqual((await ok.json()).registrations.map((r) => r.name), ['Georgi Ivanov', 'Maria Petrova']);

  const refused = await send('GET', '/api/events/1/registrations', { cookie: georgi });
  assert.equal(refused.status, 403);
  assert.equal((await send('GET', '/api/events/99/registrations', { cookie: maria })).status, 404);
});

test('GET /api/me/clubs lists the clubs the signed-in user organises', async () => {
  const res = await send('GET', '/api/me/clubs', { cookie: georgi });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { clubs: [{ id: 2, name: 'Robotics Club' }] });
});

test('every organizer endpoint answers 401 without a session, and nothing changes', async () => {
  const before = await eventCount();
  const title = (await eventRow(1)).title;
  assert.equal((await send('POST', '/api/events', { body: NEW_EVENT })).status, 401);
  assert.equal((await send('PATCH', '/api/events/1', { body: { title: 'x' } })).status, 401);
  assert.equal((await send('GET', '/api/events/1/registrations')).status, 401);
  assert.equal((await send('GET', '/api/me/clubs')).status, 401);
  assert.equal(await eventCount(), before);
  assert.equal((await eventRow(1)).title, title);
});
