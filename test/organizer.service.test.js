const test = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../src/data/db');
const { createOrganizerService } = require('../src/services/organizer');
const { ServiceError } = require('../src/services/errors');

// Seed (migration 004): Maria (1) organises Chess Club (1), Georgi (2) organises Robotics Club (2),
// Hiking Club (3) has no organizer.
const MARIA = 1;
const GEORGI = 2;
const NOW = '2027-01-10T12:00:00.000Z';

function setup() {
  const db = openDatabase(':memory:');
  const service = createOrganizerService(db, { now: () => new Date(NOW) });
  return { db, service };
}

const countEvents = (db) => db.prepare('SELECT COUNT(*) AS n FROM events').get().n;

const valid = (over = {}) => ({
  clubId: 1,
  title: 'Rapid chess night',
  startsAt: '2027-01-20T17:00:00Z',
  place: 'Room 1234',
  capacity: 12,
  ...over,
});

// Asserts that fn throws a ServiceError with this code; the message is not checked.
function throwsCode(fn, code) {
  assert.throws(fn, (err) => {
    assert.ok(err instanceof ServiceError, `expected a ServiceError, got ${err}`);
    assert.equal(err.code, code);
    return true;
  });
}

test("AC-5 an organizer creates an event of their own club and a row appears in events with that club's id", () => {
  const { db, service } = setup();
  const before = countEvents(db);

  const event = service.createEvent(MARIA, valid({ title: '  Rapid chess night  ', place: ' Room 1234 ' }));

  assert.equal(countEvents(db), before + 1);
  const row = db.prepare('SELECT club_id, title, starts_at, place, capacity FROM events WHERE id = ?').get(event.id);
  assert.deepEqual({ ...row }, {
    club_id: 1,
    title: 'Rapid chess night',
    starts_at: '2027-01-20T17:00:00.000Z',
    place: 'Room 1234',
    capacity: 12,
  });
  assert.deepEqual(event, {
    id: event.id,
    club: { id: 1, name: 'Chess Club' },
    title: 'Rapid chess night',
    startsAt: '2027-01-20T17:00:00.000Z',
    place: 'Room 1234',
    capacity: 12,
    freePlaces: 12,
  });
});

test('createEvent stores a start given with a time-zone offset as the same instant in UTC', () => {
  const { db, service } = setup();
  const event = service.createEvent(MARIA, valid({ startsAt: '2027-01-20T19:00:00+02:00' }));
  assert.equal(db.prepare('SELECT starts_at FROM events WHERE id = ?').get(event.id).starts_at, '2027-01-20T17:00:00.000Z');
});

test('createEvent accepts an event that starts exactly now and limits of 1 and 1000', () => {
  const { service } = setup();
  assert.equal(service.createEvent(MARIA, valid({ startsAt: NOW, capacity: 1 })).capacity, 1);
  assert.equal(service.createEvent(MARIA, valid({ capacity: 1000 })).capacity, 1000);
});

test('createEvent uses the real clock when none is given: a start in 2000 is in the past, one in 2099 is not', () => {
  const service = createOrganizerService(openDatabase(':memory:'));
  throwsCode(() => service.createEvent(MARIA, valid({ startsAt: '2000-01-01T10:00:00Z' })), 'invalid_event');
  assert.equal(service.createEvent(MARIA, valid({ startsAt: '2099-01-01T10:00:00Z' })).startsAt, '2099-01-01T10:00:00.000Z');
});

test('createEvent by a user who does not organise the club is refused with forbidden and no row is added', () => {
  const { db, service } = setup();
  const before = countEvents(db);

  throwsCode(() => service.createEvent(MARIA, valid({ clubId: 2 })), 'forbidden'); // Robotics, Georgi's club
  throwsCode(() => service.createEvent(GEORGI, valid({ clubId: 1 })), 'forbidden'); // Chess, Maria's club
  throwsCode(() => service.createEvent(MARIA, valid({ clubId: 3 })), 'forbidden'); // Hiking, nobody's club
  throwsCode(() => service.createEvent(MARIA, valid({ clubId: 99 })), 'forbidden'); // no such club
  throwsCode(() => service.createEvent(MARIA, valid({ clubId: '1' })), 'forbidden'); // not a whole number
  throwsCode(() => service.createEvent(MARIA, valid({ clubId: undefined })), 'forbidden');

  assert.equal(countEvents(db), before);
});

test('createEvent checks the organizer before the data: invalid data for somebody else\'s club is forbidden, not invalid_event', () => {
  const { db, service } = setup();
  const before = countEvents(db);
  throwsCode(() => service.createEvent(MARIA, valid({ clubId: 2, title: '' })), 'forbidden');
  assert.equal(countEvents(db), before);
});

test('createEvent with no input at all is refused and no row is added', () => {
  const { db, service } = setup();
  const before = countEvents(db);
  throwsCode(() => service.createEvent(MARIA, undefined), 'forbidden');
  throwsCode(() => service.createEvent(MARIA, null), 'forbidden');
  assert.equal(countEvents(db), before);
});

const INVALID = [
  ['the title is missing', { title: undefined }],
  ['the title is empty', { title: '' }],
  ['the title is only spaces', { title: '   ' }],
  ['the title is not text', { title: 42 }],
  ['the title is longer than 120 characters', { title: 'x'.repeat(121) }],
  ['the start is missing', { startsAt: undefined }],
  ['the start is not text', { startsAt: 1800000000000 }],
  ['the start is not a date', { startsAt: 'next Friday' }],
  ['the start has no time', { startsAt: '2027-01-20' }],
  ['the start has no time zone', { startsAt: '2027-01-20T17:00:00' }],
  ['the start has an impossible month', { startsAt: '2027-13-20T17:00:00Z' }],
  ['the start is in the past', { startsAt: '2027-01-10T11:59:59Z' }],
  ['the place is missing', { place: undefined }],
  ['the place is empty', { place: '' }],
  ['the place is only spaces', { place: '  ' }],
  ['the place is not text', { place: ['Room 1234'] }],
  ['the place is longer than 120 characters', { place: 'x'.repeat(121) }],
  ['the limit is missing', { capacity: undefined }],
  ['the limit is 0', { capacity: 0 }],
  ['the limit is negative', { capacity: -5 }],
  ['the limit is more than 1000', { capacity: 1001 }],
  ['the limit is not a whole number', { capacity: 2.5 }],
  ['the limit is text', { capacity: '12' }],
];

for (const [what, over] of INVALID) {
  test(`createEvent is refused with invalid_event when ${what}, and no row is added`, () => {
    const { db, service } = setup();
    const before = countEvents(db);
    throwsCode(() => service.createEvent(MARIA, valid(over)), 'invalid_event');
    assert.equal(countEvents(db), before);
  });
}
