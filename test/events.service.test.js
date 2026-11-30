// The events list rules on their own, with a fixed clock.
const test = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../src/data/db');
const { createEventsService } = require('../src/services/events');

const NOW = '2027-03-01T12:00:00.000Z';
const at = (iso) => () => new Date(iso);

function dbWith(rows) {
  const db = openDatabase(':memory:');
  db.exec('DELETE FROM registrations; DELETE FROM events;');
  const insert = db.prepare('INSERT INTO events (id, club_id, title, starts_at, place, capacity) VALUES (?, 1, ?, ?, ?, ?)');
  for (const r of rows) insert.run(r.id, r.title, r.startsAt, 'Room 1', r.capacity ?? 10);
  return db;
}

test('AC-13 an event that started one second ago is left out; one starting now or later is shown', () => {
  const db = dbWith([
    { id: 1, title: 'A second ago', startsAt: '2027-03-01T11:59:59Z' },
    { id: 2, title: 'Right now', startsAt: '2027-03-01T12:00:00Z' },
    { id: 3, title: 'Tomorrow', startsAt: '2027-03-02T12:00:00Z' },
  ]);
  const titles = createEventsService(db, { now: at(NOW) }).listUpcoming().map((e) => e.title);
  assert.deepEqual(titles, ['Right now', 'Tomorrow']);
});

test('AC-13 half a second past the start counts as past, whatever the text format of the date', () => {
  const db = dbWith([{ id: 1, title: 'Started', startsAt: '2027-03-01T12:00:00Z' }]);
  assert.deepEqual(createEventsService(db, { now: at('2027-03-01T12:00:00.500Z') }).listUpcoming(), []);
});

test('AC-12 each event carries its club, title, date, place, limit and free places, soonest first', () => {
  const db = dbWith([
    { id: 1, title: 'Later', startsAt: '2027-04-01T09:00:00Z', capacity: 3 },
    { id: 2, title: 'Sooner', startsAt: '2027-03-05T09:00:00Z', capacity: 2 },
  ]);
  db.exec('INSERT INTO registrations (event_id, user_id) VALUES (2, 1), (2, 2)');
  const events = createEventsService(db, { now: at(NOW) }).listUpcoming();
  assert.deepEqual(events, [
    { id: 2, club: { id: 1, name: 'Chess Club' }, title: 'Sooner', startsAt: '2027-03-05T09:00:00.000Z', place: 'Room 1', capacity: 2, freePlaces: 0 },
    { id: 1, club: { id: 1, name: 'Chess Club' }, title: 'Later', startsAt: '2027-04-01T09:00:00.000Z', place: 'Room 1', capacity: 3, freePlaces: 3 },
  ]);
});

test('free places never go below zero, even if the rows say more people signed up than fit', () => {
  const db = dbWith([{ id: 1, title: 'Overbooked', startsAt: '2027-03-05T09:00:00Z', capacity: 2 }]);
  db.exec('INSERT INTO registrations (event_id, user_id) VALUES (1, 1), (1, 2)');
  db.exec('UPDATE events SET capacity = 1 WHERE id = 1');
  assert.equal(createEventsService(db, { now: at(NOW) }).listUpcoming()[0].freePlaces, 0);
});

test('with no upcoming events the list is empty', () => {
  assert.deepEqual(createEventsService(dbWith([]), { now: at(NOW) }).listUpcoming(), []);
});

test('without a clock the service uses the current time', () => {
  const db = dbWith([{ id: 1, title: 'Far future', startsAt: '2999-01-01T00:00:00Z' }]);
  assert.equal(createEventsService(db).listUpcoming().length, 1);
});
