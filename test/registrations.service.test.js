// The sign-up rules on their own, called directly on the service.
const test = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../src/data/db');
const { createRegistrationsService } = require('../src/services/registrations');
const { ServiceError } = require('../src/services/errors');
const eventsData = require('../src/data/events');
const registrationsData = require('../src/data/registrations');

const countFor = (db, eventId) =>
  db.prepare('SELECT COUNT(*) AS n FROM registrations WHERE event_id = ?').get(eventId).n;

// Seed: event 4 has a limit of 2 and one sign-up (user 2); event 1 has a sign-up from user 1.
test('AC-2 AC-17 a member cannot sign up for an event with no free places', () => {
  const db = openDatabase(':memory:');
  db.prepare("INSERT INTO users (id, email, password_hash, name) VALUES (3, 'third@example.com', 'x', 'Third')").run();
  db.prepare('INSERT INTO registrations (event_id, user_id) VALUES (4, 1)').run();
  assert.equal(countFor(db, 4), 2, 'event 4 is full');

  const service = createRegistrationsService(db);
  assert.throws(
    () => service.signUp(3, 4),
    (err) => err instanceof ServiceError && err.code === 'event_full',
  );
  assert.equal(countFor(db, 4), 2, 'no row was added');
});

test('AC-3 AC-18 a member cannot sign up twice for the same event', () => {
  const db = openDatabase(':memory:');
  const before = db.prepare('SELECT COUNT(*) AS n FROM registrations WHERE event_id = 1 AND user_id = 1').get().n;
  assert.equal(before, 1, 'user 1 is already signed up for event 1');

  const service = createRegistrationsService(db);
  assert.throws(
    () => service.signUp(1, 1),
    (err) => err instanceof ServiceError && err.code === 'already_signed_up',
  );
  const after = db.prepare('SELECT COUNT(*) AS n FROM registrations WHERE event_id = 1 AND user_id = 1').get().n;
  assert.equal(after, 1, 'still exactly one row for that member and event');
});

test('a member signs up for an event with free places: a row is added and the free places drop by one', () => {
  const db = openDatabase(':memory:');
  // Event 3 has a limit of 20 and no sign-ups.
  assert.equal(countFor(db, 3), 0);

  const result = createRegistrationsService(db).signUp(1, 3);

  assert.equal(result.freePlaces, 19);
  assert.equal(result.registration.eventId, 3);
  assert.equal(result.registration.userId, 1);
  const row = db.prepare('SELECT event_id, user_id FROM registrations WHERE id = ?').get(result.registration.id);
  assert.deepEqual({ ...row }, { event_id: 3, user_id: 1 });
  assert.equal(countFor(db, 3), 1);
});

test('signing up for an event that does not exist is refused with not_found and adds no row', () => {
  const db = openDatabase(':memory:');
  const total = () => db.prepare('SELECT COUNT(*) AS n FROM registrations').get().n;
  const before = total();

  assert.throws(
    () => createRegistrationsService(db).signUp(1, 9999),
    (err) => err instanceof ServiceError && err.code === 'not_found',
  );
  assert.equal(total(), before);
});

// The next tests make the service's own check miss on purpose, as a bug would,
// so the database's refusal is what stops the row.
test('when the code misses a full event, the trigger refuses the row and the service answers event_full', (t) => {
  const db = openDatabase(':memory:');
  db.prepare('INSERT INTO registrations (event_id, user_id) VALUES (4, 1)').run();
  db.prepare("INSERT INTO users (id, email, password_hash, name) VALUES (3, 'third@example.com', 'x', 'Third')").run();
  t.mock.method(eventsData, 'findById', () => ({ id: 4, capacity: 2, taken: 0 }));

  assert.throws(
    () => createRegistrationsService(db).signUp(3, 4),
    (err) => err instanceof ServiceError && err.code === 'event_full',
  );
  assert.equal(countFor(db, 4), 2);
});

test('when the code misses an existing sign-up, UNIQUE refuses the row and the service answers already_signed_up', (t) => {
  const db = openDatabase(':memory:');
  t.mock.method(registrationsData, 'findByEventAndUser', () => undefined);

  assert.throws(
    () => createRegistrationsService(db).signUp(1, 1),
    (err) => err instanceof ServiceError && err.code === 'already_signed_up',
  );
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM registrations WHERE event_id = 1 AND user_id = 1').get().n, 1);
});

test('any other database error is passed on unchanged and the transaction is rolled back', (t) => {
  const db = openDatabase(':memory:');
  const failure = new Error('disk I/O error');
  t.mock.method(registrationsData, 'insert', () => { throw failure; });

  assert.throws(() => createRegistrationsService(db).signUp(1, 3), (err) => err === failure);
  assert.equal(db.isTransaction, false, 'no transaction is left open');
  assert.equal(countFor(db, 3), 0);
});

test('AC-19 a member who cancels somebody else\'s sign-up is refused with forbidden and the row stays', () => {
  const db = openDatabase(':memory:');
  // Seed: Georgi (user 2) is signed up for event 4.
  const georgis = db.prepare('SELECT id FROM registrations WHERE event_id = 4 AND user_id = 2').get().id;

  assert.throws(
    () => createRegistrationsService(db).cancel(1, georgis),
    (err) => err instanceof ServiceError && err.code === 'forbidden',
  );
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM registrations WHERE id = ?').get(georgis).n, 1);
});
