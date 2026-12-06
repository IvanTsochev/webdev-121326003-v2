// Exercise 5, review R6 (Radostin): lowering an event's limit compared it with the number signed up,
// read without a lock, so a sign-up at the same moment could leave fewer places than members.
// The edit now reads the event with FOR UPDATE inside one transaction, the same lock a sign-up
// takes, so the two wait for each other. PGlite has one connection and cannot race two requests,
// so this test checks where the queries run.
const test = require('node:test');
const assert = require('node:assert/strict');
const { openTestDatabase } = require('./helpers');
const { createOrganizerService } = require('../src/services/organizer');

const MARIA = 1; // organises Chess Club; event 1 is Chess Club's, with two members signed up

// The same database handle, but every query that runs inside a transaction is written down.
function recording(db) {
  const inTransaction = [];
  const wrap = (tx) => ({
    ...tx,
    query: (sql, params) => { inTransaction.push(sql); return tx.query(sql, params); },
    one: (sql, params) => { inTransaction.push(sql); return tx.one(sql, params); },
  });
  return { inTransaction, db: { ...db, transaction: (fn) => db.transaction((tx) => fn(wrap(tx))) } };
}

test('R6 an edit of the limit locks the event row and checks and writes inside that one transaction', async () => {
  const db = await openTestDatabase();
  const rec = recording(db);
  const event = await createOrganizerService(rec.db).updateEvent(MARIA, 1, { capacity: 10 });
  assert.equal(event.capacity, 10);
  const locked = rec.inTransaction.findIndex((sql) => /FOR UPDATE/.test(sql));
  const written = rec.inTransaction.findIndex((sql) => /UPDATE events/.test(sql));
  assert.ok(locked >= 0, 'the event is read with FOR UPDATE inside the transaction');
  assert.ok(written > locked, 'the new limit is written after the lock, in the same transaction');
});

test('R6 under the lock the limit still cannot go below the members already signed up', async () => {
  const db = await openTestDatabase();
  await assert.rejects(createOrganizerService(db).updateEvent(MARIA, 1, { capacity: 1 }),
    { code: 'invalid_event', message: 'The limit cannot be lower than the 2 members already signed up.' });
  assert.equal((await db.one('SELECT capacity FROM events WHERE id = 1')).capacity, 16);
  assert.equal(db.isTransaction, false, 'the refused edit left no transaction open');
});
