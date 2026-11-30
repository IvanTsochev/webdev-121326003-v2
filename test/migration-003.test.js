const test = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../src/data/db');

const countFor = (db, eventId) =>
  db.prepare('SELECT COUNT(*) AS n FROM registrations WHERE event_id = ?').get(eventId).n;

test('migration 003 runs and creates the index on registrations(user_id)', () => {
  const db = openDatabase(':memory:');
  assert.ok(db.applied.includes('003_registrations_guard.sql'));
  const index = db.prepare("SELECT tbl_name FROM sqlite_master WHERE type = 'index' AND name = 'registrations_user_id'").get();
  assert.equal(index?.tbl_name, 'registrations');
});

test('migration 003 lets a sign-up in while there are free places and refuses one once the event is full', () => {
  const db = openDatabase(':memory:');
  // Event 4 has a limit of 2 and one seeded sign-up (user 2).
  db.prepare("INSERT INTO users (id, email, password_hash, name) VALUES (3, 'third@example.com', 'x', 'Third')").run();
  assert.equal(countFor(db, 4), 1);

  db.prepare('INSERT INTO registrations (event_id, user_id) VALUES (4, 1)').run();
  assert.equal(countFor(db, 4), 2);

  assert.throws(
    () => db.prepare('INSERT INTO registrations (event_id, user_id) VALUES (4, 3)').run(),
    /event full/,
  );
  assert.equal(countFor(db, 4), 2, 'no row was added past the limit');
});
