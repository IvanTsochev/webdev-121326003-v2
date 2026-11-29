// What the events list shows. Knows nothing about HTTP or MCP.
const events = require('../data/events');

function createEventsService(db, { now = () => new Date() } = {}) {
  // Upcoming events of all clubs; an event whose start is before now is past and left out.
  function listUpcoming() {
    return events.listUpcoming(db, now().toISOString()).map((row) => ({
      id: row.id,
      club: { id: row.club_id, name: row.club_name },
      title: row.title,
      startsAt: new Date(row.starts_at).toISOString(),
      place: row.place,
      capacity: row.capacity,
      freePlaces: Math.max(0, row.capacity - row.taken),
    }));
  }

  return { listUpcoming };
}

module.exports = { createEventsService };
