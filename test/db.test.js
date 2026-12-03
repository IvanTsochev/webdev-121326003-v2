const test = require('node:test');
const assert = require('node:assert/strict');
const { migrate } = require('../src/data/db');
const { openTestDatabase } = require('./helpers');

test('migrations create the slice 1 tables and the seed rows', async () => {
  const db = await openTestDatabase();
  const tables = (await db.query("SELECT table_name AS name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name")).map((r) => r.name);
  for (const t of ['clubs', 'events', 'registrations', 'schema_migrations', 'sessions', 'users']) {
    assert.ok(tables.includes(t), `table ${t} exists`);
  }
  assert.equal((await db.one('SELECT COUNT(*)::int AS n FROM clubs')).n, 3);
  assert.equal((await db.one('SELECT COUNT(*)::int AS n FROM users')).n, 2);
  assert.equal((await db.one('SELECT COUNT(*)::int AS n FROM events')).n, 5);
  const now = new Date().toISOString();
  assert.equal((await db.one('SELECT COUNT(*)::int AS n FROM events WHERE starts_at < $1', [now])).n, 1, 'one seeded event is in the past');
});

test('passwords are stored only as bcrypt hashes', async () => {
  const db = await openTestDatabase();
  for (const { password_hash } of await db.query('SELECT password_hash FROM users')) {
    assert.match(password_hash, /^\$2[aby]\$10\$.{53}$/);
  }
});

test('running the migrations again applies nothing', async () => {
  const db = await openTestDatabase();
  assert.deepEqual(await migrate(db), []);
  assert.equal((await db.one('SELECT COUNT(*)::int AS n FROM events')).n, 5);
});

test('a registration for the same member and event twice is refused by the database', async () => {
  const db = await openTestDatabase();
  await assert.rejects(db.query('INSERT INTO registrations (event_id, user_id) VALUES (1, 1)'), /duplicate key|unique/i);
});
