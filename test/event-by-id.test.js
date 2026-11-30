// GET /api/events/:id: the route behind find_event, and the service function both call.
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

test('GET /api/events/:id returns one event with its club, limit and free places', async () => {
  const res = await fetch(`${app.url}/api/events/4`, { headers: { cookie } });
  assert.equal(res.status, 200);
  const { event } = await res.json();
  assert.deepEqual(
    [event.id, event.club.name, event.title, event.place, event.capacity, event.freePlaces],
    [4, 'Chess Club', 'Endgame study evening', 'Room 1234', 2, 1],
  );
  assert.ok(!Number.isNaN(Date.parse(event.startsAt)));
});

test('GET /api/events/:id answers 404 for an event that does not exist', async () => {
  for (const id of [9999, 'abc']) {
    const res = await fetch(`${app.url}/api/events/${id}`, { headers: { cookie } });
    assert.equal(res.status, 404, `event ${id}`);
    assert.deepEqual(await res.json(), { error: 'There is no such event.' });
  }
});

test('GET /api/events/:id answers 401 without a session', async () => {
  const res = await fetch(`${app.url}/api/events/4`);
  assert.equal(res.status, 401);
});
