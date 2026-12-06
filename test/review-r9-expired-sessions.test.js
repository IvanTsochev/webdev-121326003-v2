// Exercise 5, review R9 (Radostin): expired sessions were never deleted, so the sessions table only
// grew. Every new sign-in now deletes the sessions that have expired, and only those.
const test = require('node:test');
const assert = require('node:assert/strict');
const { openTestDatabase, DEMO_PASSWORD } = require('./helpers');
const { createAuthService } = require('../src/services/auth');

test('R9 a sign-in deletes every expired session and keeps the ones still valid', async () => {
  const db = await openTestDatabase();
  const now = new Date('2027-01-10T12:00:00Z');
  await db.query(
    `INSERT INTO sessions (token, user_id, expires_at) VALUES
       ('expired-maria', 1, '2027-01-03T12:00:00Z'),
       ('expired-georgi', 2, '2027-01-10T12:00:00Z'),
       ('valid-georgi', 2, '2027-01-10T12:00:01Z')`,
  );
  await createAuthService(db, { now: () => now }).login('maria@example.com', DEMO_PASSWORD);
  const left = (await db.query("SELECT token FROM sessions WHERE token LIKE '%-%' ORDER BY token")).map((r) => r.token);
  assert.deepEqual(left, ['valid-georgi']);
  assert.equal((await db.one('SELECT COUNT(*)::int AS n FROM sessions')).n, 2, 'the valid one and the new one');
});
