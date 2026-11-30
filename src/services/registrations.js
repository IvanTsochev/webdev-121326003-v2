// Signing up for events. Knows nothing about HTTP or MCP.
const events = require('../data/events');
const registrations = require('../data/registrations');
const { ServiceError } = require('./errors');

const NOT_FOUND = () => new ServiceError('not_found', 'There is no such event.');
const FULL = () => new ServiceError('event_full', 'This event is full');
const ALREADY = () => new ServiceError('already_signed_up', 'You are already signed up');
const NO_REGISTRATION = () => new ServiceError('not_found', 'There is no such sign-up.');
const NOT_YOURS = () => new ServiceError('forbidden', 'You can only cancel your own sign-up.');

function createRegistrationsService(db, { now = () => new Date() } = {}) {
  // Signs `userId` up for `eventId`. Returns { registration, freePlaces } or throws a ServiceError.
  // BEGIN IMMEDIATE takes the write lock first, so the web server and the MCP server, which share
  // the database file, cannot both see the last free place and both take it.
  function signUp(userId, eventId) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const event = events.findById(db, eventId);
      if (!event) throw NOT_FOUND();
      if (registrations.findByEventAndUser(db, eventId, userId)) throw ALREADY();
      if (event.taken >= event.capacity) throw FULL();
      const id = registrations.insert(db, eventId, userId);
      db.exec('COMMIT');
      return {
        registration: { id, eventId: event.id, userId },
        freePlaces: event.capacity - event.taken - 1,
      };
    } catch (err) {
      db.exec('ROLLBACK');
      throw toServiceError(err);
    }
  }

  // Cancels one of `userId`'s own sign-ups. Somebody else's sign-up is refused and stays.
  function cancel(userId, registrationId) {
    const row = registrations.findById(db, registrationId);
    if (!row) throw NO_REGISTRATION();
    if (row.user_id !== userId) throw NOT_YOURS();
    registrations.remove(db, row.id);
  }

  // `userId`'s sign-ups for events that have not started yet.
  function listMine(userId) {
    return registrations.listUpcomingByUser(db, userId, now().toISOString()).map((row) => ({
      id: row.id,
      event: {
        id: row.event_id,
        club: { id: row.club_id, name: row.club_name },
        title: row.title,
        startsAt: new Date(row.starts_at).toISOString(),
        place: row.place,
      },
    }));
  }

  return { signUp, cancel, listMine };
}

// The database guards the same rules (trigger and UNIQUE); its refusals read like ours.
function toServiceError(err) {
  if (err instanceof ServiceError) return err;
  if (/event full/.test(err.message)) return FULL();
  if (/UNIQUE constraint failed: registrations/.test(err.message)) return ALREADY();
  return err;
}

module.exports = { createRegistrationsService };
