// Signing up for events. Knows nothing about HTTP or MCP.
const events = require('../data/events');
const registrations = require('../data/registrations');
const { ServiceError } = require('./errors');

const NOT_FOUND = () => new ServiceError('not_found', 'There is no such event.');
const FULL = () => new ServiceError('event_full', 'This event is full');
const ALREADY = () => new ServiceError('already_signed_up', 'You are already signed up');

function createRegistrationsService(db) {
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

  return { signUp };
}

// The database guards the same rules (trigger and UNIQUE); its refusals read like ours.
function toServiceError(err) {
  if (err instanceof ServiceError) return err;
  if (/event full/.test(err.message)) return FULL();
  if (/UNIQUE constraint failed: registrations/.test(err.message)) return ALREADY();
  return err;
}

module.exports = { createRegistrationsService };
