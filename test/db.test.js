const test = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase, migrate } = require('../src/data/db');

test('migrations create the slice 1 tables and the seed rows', () => {
  const db = openDatabase(':memory:');
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map((r) => r.name);
  for (const t of ['clubs', 'events', 'registrations', 'schema_migrations', 'sessions', 'users']) {
    assert.ok(tables.includes(t), `table ${t} exists`);
  }
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM clubs').get().n, 3);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 2);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM events').get().n, 5);
  const now = new Date().toISOString();
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM events WHERE starts_at < ?').get(now).n, 1, 'one seeded event is in the past');
});

test('passwords are stored only as bcrypt hashes', () => {
  const db = openDatabase(':memory:');
  for (const { password_hash } of db.prepare('SELECT password_hash FROM users').all()) {
    assert.match(password_hash, /^\$2[aby]\$10\$.{53}$/);
  }
});

test('running the migrations again applies nothing', () => {
  const db = openDatabase(':memory:');
  assert.deepEqual(migrate(db), []);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM events').get().n, 5);
});

test('a registration for the same member and event twice is refused by the database', () => {
  const db = openDatabase(':memory:');
  assert.throws(() => db.prepare('INSERT INTO registrations (event_id, user_id) VALUES (1, 1)').run(), /UNIQUE/);
});
