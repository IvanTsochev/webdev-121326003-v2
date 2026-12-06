// Slice 3, step 3: an organizer edits an event of their own club and sees who signed up.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createOrganizerService } = require('../src/services/organizer');
const { ServiceError } = require('../src/services/errors');
const { openTestDatabase } = require('./helpers');

// Seed: Maria (1) organises Chess Club (1), Georgi (2) organises Robotics Club (2).
// Event 1 (Chess) has Maria and Georgi signed up; event 2 (Robotics) has Maria.
const MARIA = 1;
const GEORGI = 2;
const NOW = '2027-01-10T12:00:00.000Z';

async function setup() {
  const db = await openTestDatabase();
  // The seed's dates are relative to when the migration ran, so from this test's clock they would all
  // have started already. Each one keeps its distance but is moved onto the clock, so event 1 is still
  // upcoming and event 5 still past (Exercise 5, review R3: an event that has started cannot be edited).
  await db.query('UPDATE events SET starts_at = starts_at - now() + $1::timestamptz', [NOW]);
  const service = createOrganizerService(db, { now: () => new Date(NOW) });
  return { db, service };
}

// The row as text, so it compares like the API's answer; starts_at is an instant in UTC.
const row = async (db, id) => {
  const r = await db.one('SELECT club_id, title, starts_at, place, capacity FROM events WHERE id = $1', [id]);
  return { ...r, starts_at: r.starts_at.toISOString() };
};

async function throwsCode(fn, code) {
  await assert.rejects(fn, (err) => {
    assert.ok(err instanceof ServiceError, `expected a ServiceError, got ${err}`);
    assert.equal(err.code, code);
    return true;
  });
}

test('AC-7 an organizer who edits an event of another club is refused with forbidden and the row is unchanged', async () => {
  const { db, service } = await setup();
  const robotics = await row(db, 2);
  const chess = await row(db, 1);

  await throwsCode(() => service.updateEvent(MARIA, 2, { title: 'Taken over' }), 'forbidden');
  await throwsCode(() => service.updateEvent(GEORGI, 1, { capacity: 99 }), 'forbidden');

  assert.deepEqual(await row(db, 2), robotics);
  assert.deepEqual(await row(db, 1), chess);
});

test('AC-6 an organizer gets the sign-ups of an event of their club, a member is refused with forbidden', async () => {
  const { service } = await setup();

  assert.deepEqual((await service.listRegistrations(MARIA, 1)).map((r) => r.name), ['Georgi Ivanov', 'Maria Petrova']);
  for (const r of await service.listRegistrations(MARIA, 1)) {
    assert.deepEqual(Object.keys(r).sort(), ['id', 'name'], 'only the id and the name, never the email');
  }
  await throwsCode(() => service.listRegistrations(GEORGI, 1), 'forbidden');
});

test('an organizer edits only the fields they send, and gets the event back', async () => {
  const { db, service } = await setup();
  const before = await row(db, 1);

  const event = await service.updateEvent(MARIA, 1, { title: '  Blitz finals ', startsAt: '2027-02-01T20:00:00+02:00' });

  assert.equal(event.title, 'Blitz finals');
  assert.equal(event.startsAt, '2027-02-01T18:00:00.000Z');
  assert.deepEqual(await row(db, 1), { ...before, title: 'Blitz finals', starts_at: '2027-02-01T18:00:00.000Z' });
});

test('the limit can be lowered to exactly the number signed up, and the place changed', async () => {
  const { db, service } = await setup();
  const event = await service.updateEvent(MARIA, 1, { capacity: 2, place: 'Room 2000' });
  assert.equal(event.capacity, 2);
  assert.equal(event.freePlaces, 0);
  assert.equal((await row(db, 1)).place, 'Room 2000');
});

test('editing or listing an event that does not exist is not_found', async () => {
  const { service } = await setup();
  await throwsCode(() => service.updateEvent(MARIA, 99, { title: 'x' }), 'not_found');
  await throwsCode(() => service.listRegistrations(MARIA, 99), 'not_found');
});

test('an edit that is not valid is refused with invalid_event and the row is unchanged', async () => {
  const { db, service } = await setup();
  const before = await row(db, 1);
  const cases = [
    undefined,
    {},
    { clubId: 2 },
    { title: '   ' },
    { title: 'x'.repeat(121) },
    { place: '' },
    { startsAt: '2027-01-01T10:00:00Z' },
    { startsAt: 'tomorrow' },
    { capacity: 0 },
    { capacity: 2.5 },
    { capacity: 1 }, // two members are already signed up for event 1
  ];
  for (const patch of cases) {
    await throwsCode(() => service.updateEvent(MARIA, 1, patch), 'invalid_event');
  }
  assert.deepEqual(await row(db, 1), before);
});

test('clubsOf lists the clubs a user organises, and nothing for a member', async () => {
  const { service } = await setup();
  assert.deepEqual(await service.clubsOf(MARIA), [{ id: 1, name: 'Chess Club' }]);
  assert.deepEqual(await service.clubsOf(GEORGI), [{ id: 2, name: 'Robotics Club' }]);
  assert.deepEqual(await service.clubsOf(99), []);
});
