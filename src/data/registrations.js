// SQL for the registrations table.
const { isId } = require('./db');

function findByEventAndUser(db, eventId, userId) {
  return db.one('SELECT id, event_id, user_id FROM registrations WHERE event_id = $1 AND user_id = $2', [eventId, userId]);
}

// Adds one sign-up and returns its id. The database refuses a duplicate (UNIQUE) and a full event (trigger).
async function insert(db, eventId, userId) {
  const row = await db.one('INSERT INTO registrations (event_id, user_id) VALUES ($1, $2) RETURNING id', [eventId, userId]);
  return row.id;
}

async function findById(db, id) {
  if (!isId(id)) return undefined;
  return db.one('SELECT id, event_id, user_id FROM registrations WHERE id = $1', [id]);
}

async function remove(db, id) {
  await db.query('DELETE FROM registrations WHERE id = $1', [id]);
}

// One member's sign-ups for events that start at `nowIso` or later, soonest first.
function listUpcomingByUser(db, userId, nowIso) {
  return db.query(
    `SELECT r.id, e.id AS event_id, e.title, e.starts_at, e.place,
            c.id AS club_id, c.name AS club_name
       FROM registrations r
       JOIN events e ON e.id = r.event_id
       JOIN clubs c ON c.id = e.club_id
      WHERE r.user_id = $1 AND e.starts_at >= $2
      ORDER BY e.starts_at, e.id`,
    [userId, nowIso],
  );
}

// Who signed up for one event: the sign-up id and the member's name, never the email.
function listByEvent(db, eventId) {
  return db.query(
    `SELECT r.id, u.name
       FROM registrations r JOIN users u ON u.id = r.user_id
      WHERE r.event_id = $1
      ORDER BY u.name, r.id`,
    [eventId],
  );
}

module.exports = { findByEventAndUser, insert, findById, remove, listUpcomingByUser, listByEvent };
