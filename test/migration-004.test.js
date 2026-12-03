const test = require('node:test');
const assert = require('node:assert/strict');
const { openTestDatabase } = require('./helpers');

test('migration 004 runs and creates club_organizers with its index on user_id', async () => {
  const db = await openTestDatabase();
  assert.ok(db.applied.includes('004_club_organizers.sql'));
  const table = await db.one("SELECT table_name AS name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'club_organizers'");
  assert.equal(table?.name, 'club_organizers');
  const index = await db.one("SELECT tablename FROM pg_indexes WHERE indexname = 'club_organizers_user_id'");
  assert.equal(index?.tablename, 'club_organizers');
});

test('migration 004 seeds Maria as organizer of Chess Club and Georgi of Robotics Club, and nobody for Hiking Club', async () => {
  const db = await openTestDatabase();
  const rows = (await db.query('SELECT club_id, user_id FROM club_organizers ORDER BY club_id, user_id')).map((r) => ({ ...r }));
  assert.deepEqual(rows, [
    { club_id: 1, user_id: 1 },
    { club_id: 2, user_id: 2 },
  ]);
});

test('migration 004 refuses the same organizer twice for one club and a club or user that does not exist', async () => {
  const db = await openTestDatabase();
  await assert.rejects(db.query('INSERT INTO club_organizers (club_id, user_id) VALUES (1, 1)'), /duplicate key|unique/i);
  await assert.rejects(db.query('INSERT INTO club_organizers (club_id, user_id) VALUES (99, 1)'), /foreign key/i);
  await assert.rejects(db.query('INSERT INTO club_organizers (club_id, user_id) VALUES (1, 99)'), /foreign key/i);
  assert.equal((await db.one('SELECT COUNT(*)::int AS n FROM club_organizers')).n, 2);
});
