// What the events list shows. Knows nothing about HTTP or MCP.
const events = require('../data/events');
const { ServiceError } = require('./errors');

// One row from the data layer as the API and the MCP tools show it.
function toEvent(row) {
  return {
    id: row.id,
    club: { id: row.club_id, name: row.club_name },
    title: row.title,
    startsAt: new Date(row.starts_at).toISOString(),
    place: row.place,
    capacity: row.capacity,
    freePlaces: Math.max(0, row.capacity - row.taken),
  };
}

function createEventsService(db, { now = () => new Date() } = {}) {
  // Upcoming events of all clubs; an event whose start is before now is past and left out.
  async function listUpcoming() {
    return (await events.listUpcoming(db, now().toISOString())).map(toEvent);
  }

  // One event by its id, with its club, limit and free places. Throws not_found when there is none.
  async function getEvent(id) {
    const row = await events.findById(db, id);
    if (!row) throw new ServiceError('not_found', 'There is no such event.');
    return toEvent(row);
  }

  return { listUpcoming, getEvent };
}

module.exports = { createEventsService, toEvent };
