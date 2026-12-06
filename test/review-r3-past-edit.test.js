// Exercise 5, review R3 (Radostin): Georgi organises Robotics Club and could rename, move or resize
// event 5, which started ten days ago. Ownership was checked; time was not. An event that has
// started can no longer be changed, over HTTP and over MCP, which call the same service.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, signIn, openTestDatabase } = require('./helpers');
const { createOrganizerService } = require('../src/services/organizer');

const GEORGI = 2; // organises Robotics Club, the club of event 5
const PAST_EVENT = 5;
const STARTED = 'This event has already started, so it can no longer be changed.';

const row = async (db, id) => db.one('SELECT title, starts_at, place, capacity FROM events WHERE id = $1', [id]);

test('R3 the organizer of the club cannot change an event that has already started, and the row stays', async () => {
  const db = await openTestDatabase();
  const before = await row(db, PAST_EVENT);
  for (const patch of [{ title: 'changed after it happened' }, { capacity: 40 }, { place: 'Lab 3' }]) {
    await assert.rejects(createOrganizerService(db).updateEvent(GEORGI, PAST_EVENT, patch), { code: 'event_started', message: STARTED });
  }
  assert.deepEqual(await row(db, PAST_EVENT), before);
});

test('R3 somebody else still gets 403 for a past event, so the time says nothing to them', async () => {
  const db = await openTestDatabase();
  await assert.rejects(createOrganizerService(db).updateEvent(1, PAST_EVENT, { title: 'x' }), { code: 'forbidden' });
});

test('R3 PATCH /api/events/5 by its organizer is 409 with the reason', async () => {
  const app = await startApp();
  try {
    const { cookie } = await signIn(app.url, 'georgi@example.com');
    const res = await fetch(`${app.url}/api/events/${PAST_EVENT}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', cookie },
      body: JSON.stringify({ title: 'changed after it happened' }),
    });
    assert.equal(res.status, 409);
    assert.deepEqual(await res.json(), { error: STARTED });
  } finally {
    await app.close();
  }
});
