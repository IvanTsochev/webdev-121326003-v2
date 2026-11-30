const test = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../src/data/db');

test('migration 004 runs and creates club_organizers with its index on user_id', () => {
  const db = openDatabase(':memory:');
  assert.ok(db.applied.includes('004_club_organizers.sql'));
  const table = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'club_organizers'").get();
  assert.equal(table?.name, 'club_organizers');
  const index = db.prepare("SELECT tbl_name FROM sqlite_master WHERE type = 'index' AND name = 'club_organizers_user_id'").get();
  assert.equal(index?.tbl_name, 'club_organizers');
});

test('migration 004 seeds Maria as organizer of Chess Club and Georgi of Robotics Club, and nobody for Hiking Club', () => {
  const db = openDatabase(':memory:');
  const rows = db.prepare('SELECT club_id, user_id FROM club_organizers ORDER BY club_id, user_id').all().map((r) => ({ ...r }));
  assert.deepEqual(rows, [
    { club_id: 1, user_id: 1 },
    { club_id: 2, user_id: 2 },
  ]);
});

test('migration 004 refuses the same organizer twice for one club and a club or user that does not exist', () => {
  const db = openDatabase(':memory:');
  assert.throws(() => db.prepare('INSERT INTO club_organizers (club_id, user_id) VALUES (1, 1)').run(), /UNIQUE|PRIMARY KEY/);
  assert.throws(() => db.prepare('INSERT INTO club_organizers (club_id, user_id) VALUES (99, 1)').run(), /FOREIGN KEY/);
  assert.throws(() => db.prepare('INSERT INTO club_organizers (club_id, user_id) VALUES (1, 99)').run(), /FOREIGN KEY/);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM club_organizers').get().n, 2);
});
