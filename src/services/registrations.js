// Signing up for events. Knows nothing about HTTP or MCP.
const events = require('../data/events');
const registrations = require('../data/registrations');
const { ServiceError } = require('./errors');

const NOT_FOUND = () => new ServiceError('not_found', 'There is no such event.');
const FULL = () => new ServiceError('event_full', 'This event is full');
const ALREADY = () => new ServiceError('already_signed_up', 'You are already signed up');
const STARTED = () => new ServiceError('event_started', 'This event has already started.');
const NO_REGISTRATION = () => new ServiceError('not_found', 'There is no such sign-up.');
const NOT_YOURS = () => new ServiceError('forbidden', 'You can only cancel your own sign-up.');
// Postgres's code for a row that breaks a UNIQUE constraint.
const UNIQUE_VIOLATION = '23505';

function createRegistrationsService(db, { now = () => new Date() } = {}) {
  // Signs `userId` up for `eventId`. Returns { registration, freePlaces } or throws a ServiceError.
  // One transaction holds the check and the insert, and the event row stays locked until it ends,
  // so the web server and the MCP server cannot both see the last free place and both take it.
  async function signUp(userId, eventId) {
    try {
      return await db.transaction(async (tx) => {
        const event = await events.findById(tx, eventId, { forUpdate: true });
        if (!event) throw NOT_FOUND();
        // Only events that have not started: the rule lives here, so HTTP and MCP both keep it (review R2).
        if (new Date(event.starts_at) <= now()) throw STARTED();
        if (await registrations.findByEventAndUser(tx, eventId, userId)) throw ALREADY();
        if (event.taken >= event.capacity) throw FULL();
        const id = await registrations.insert(tx, eventId, userId);
        return {
          registration: { id, eventId: event.id, userId },
          freePlaces: event.capacity - event.taken - 1,
        };
      });
    } catch (err) {
      throw toServiceError(err);
    }
  }

  // Cancels one of `userId`'s own sign-ups. Somebody else's sign-up is refused and stays.
  async function cancel(userId, registrationId) {
    const row = await registrations.findById(db, registrationId);
    if (!row) throw NO_REGISTRATION();
    if (row.user_id !== userId) throw NOT_YOURS();
    await registrations.remove(db, row.id);
  }

  // `userId`'s sign-ups for events that have not started yet.
  async function listMine(userId) {
    const rows = await registrations.listUpcomingByUser(db, userId, now().toISOString());
    return rows.map((row) => ({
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
  if (err.code === UNIQUE_VIOLATION) return ALREADY();
  return err;
}

module.exports = { createRegistrationsService };
