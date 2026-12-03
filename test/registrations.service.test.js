// The sign-up rules on their own, called directly on the service.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createRegistrationsService } = require('../src/services/registrations');
const { ServiceError } = require('../src/services/errors');
const eventsData = require('../src/data/events');
const registrationsData = require('../src/data/registrations');
const { openTestDatabase } = require('./helpers');

const countFor = async (db, eventId) =>
  (await db.one('SELECT COUNT(*)::int AS n FROM registrations WHERE event_id = $1', [eventId])).n;

// Seed: event 4 has a limit of 2 and one sign-up (user 2); event 1 has a sign-up from user 1.
test('AC-2 AC-17 a member cannot sign up for an event with no free places', async () => {
  const db = await openTestDatabase();
  (await db.query("INSERT INTO users (id, email, password_hash, name) VALUES (3, 'third@example.com', 'x', 'Third')"));
  (await db.query('INSERT INTO registrations (event_id, user_id) VALUES (4, 1)'));
  assert.equal(await countFor(db, 4), 2, 'event 4 is full');

  const service = createRegistrationsService(db);
  await assert.rejects(
    () => service.signUp(3, 4),
    (err) => err instanceof ServiceError && err.code === 'event_full',
  );
  assert.equal(await countFor(db, 4), 2, 'no row was added');
});

test('AC-3 AC-18 a member cannot sign up twice for the same event', async () => {
  const db = await openTestDatabase();
  const before = (await db.one('SELECT COUNT(*)::int AS n FROM registrations WHERE event_id = 1 AND user_id = 1')).n;
  assert.equal(before, 1, 'user 1 is already signed up for event 1');

  const service = createRegistrationsService(db);
  await assert.rejects(
    () => service.signUp(1, 1),
    (err) => err instanceof ServiceError && err.code === 'already_signed_up',
  );
  const after = (await db.one('SELECT COUNT(*)::int AS n FROM registrations WHERE event_id = 1 AND user_id = 1')).n;
  assert.equal(after, 1, 'still exactly one row for that member and event');
});

test('a member signs up for an event with free places: a row is added and the free places drop by one', async () => {
  const db = await openTestDatabase();
  // Event 3 has a limit of 20 and no sign-ups.
  assert.equal(await countFor(db, 3), 0);

  const result = await createRegistrationsService(db).signUp(1, 3);

  assert.equal(result.freePlaces, 19);
  assert.equal(result.registration.eventId, 3);
  assert.equal(result.registration.userId, 1);
  const row = (await db.one('SELECT event_id, user_id FROM registrations WHERE id = $1', [result.registration.id]));
  assert.deepEqual({ ...row }, { event_id: 3, user_id: 1 });
  assert.equal(await countFor(db, 3), 1);
});

test('signing up for an event that does not exist is refused with not_found and adds no row', async () => {
  const db = await openTestDatabase();
  const total = async () => (await db.one('SELECT COUNT(*)::int AS n FROM registrations')).n;
  const before = await total();

  await assert.rejects(
    () => createRegistrationsService(db).signUp(1, 9999),
    (err) => err instanceof ServiceError && err.code === 'not_found',
  );
  assert.equal(await total(), before);
});

// The next tests make the service's own check miss on purpose, as a bug would,
// so the database's refusal is what stops the row.
test('when the code misses a full event, the trigger refuses the row and the service answers event_full', async (t) => {
  const db = await openTestDatabase();
  (await db.query('INSERT INTO registrations (event_id, user_id) VALUES (4, 1)'));
  (await db.query("INSERT INTO users (id, email, password_hash, name) VALUES (3, 'third@example.com', 'x', 'Third')"));
  t.mock.method(eventsData, 'findById', () => ({ id: 4, capacity: 2, taken: 0 }));

  await assert.rejects(
    () => createRegistrationsService(db).signUp(3, 4),
    (err) => err instanceof ServiceError && err.code === 'event_full',
  );
  assert.equal(await countFor(db, 4), 2);
});

test('when the code misses an existing sign-up, UNIQUE refuses the row and the service answers already_signed_up', async (t) => {
  const db = await openTestDatabase();
  t.mock.method(registrationsData, 'findByEventAndUser', () => undefined);

  await assert.rejects(
    () => createRegistrationsService(db).signUp(1, 1),
    (err) => err instanceof ServiceError && err.code === 'already_signed_up',
  );
  assert.equal((await db.one('SELECT COUNT(*)::int AS n FROM registrations WHERE event_id = 1 AND user_id = 1')).n, 1);
});

test('any other database error is passed on unchanged and the transaction is rolled back', async (t) => {
  const db = await openTestDatabase();
  const failure = new Error('disk I/O error');
  t.mock.method(registrationsData, 'insert', () => { throw failure; });

  await assert.rejects(() => createRegistrationsService(db).signUp(1, 3), (err) => err === failure);
  assert.equal(db.isTransaction, false, 'no transaction is left open');
  assert.equal(await countFor(db, 3), 0);
});

test('AC-19 a member who cancels somebody else\'s sign-up is refused with forbidden and the row stays', async () => {
  const db = await openTestDatabase();
  // Seed: Georgi (user 2) is signed up for event 4.
  const georgis = (await db.one('SELECT id FROM registrations WHERE event_id = 4 AND user_id = 2')).id;

  await assert.rejects(
    () => createRegistrationsService(db).cancel(1, georgis),
    (err) => err instanceof ServiceError && err.code === 'forbidden',
  );
  assert.equal((await db.one('SELECT COUNT(*)::int AS n FROM registrations WHERE id = $1', [georgis])).n, 1);
});
