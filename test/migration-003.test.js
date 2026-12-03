const test = require('node:test');
const assert = require('node:assert/strict');
const { openTestDatabase } = require('./helpers');

const countFor = async (db, eventId) =>
  (await db.one('SELECT COUNT(*)::int AS n FROM registrations WHERE event_id = $1', [eventId])).n;

test('migration 003 runs and creates the index on registrations(user_id)', async () => {
  const db = await openTestDatabase();
  assert.ok(db.applied.includes('003_registrations_guard.sql'));
  const index = await db.one("SELECT tablename FROM pg_indexes WHERE indexname = 'registrations_user_id'");
  assert.equal(index?.tablename, 'registrations');
});

test('migration 003 lets a sign-up in while there are free places and refuses one once the event is full', async () => {
  const db = await openTestDatabase();
  // Event 4 has a limit of 2 and one seeded sign-up (user 2).
  await db.query("INSERT INTO users (id, email, password_hash, name) VALUES (3, 'third@example.com', 'x', 'Third')");
  assert.equal(await countFor(db, 4), 1);

  await db.query('INSERT INTO registrations (event_id, user_id) VALUES (4, 1)');
  assert.equal(await countFor(db, 4), 2);

  await assert.rejects(
    db.query('INSERT INTO registrations (event_id, user_id) VALUES (4, 3)'),
    /event full/,
  );
  assert.equal(await countFor(db, 4), 2, 'no row was added past the limit');
});
