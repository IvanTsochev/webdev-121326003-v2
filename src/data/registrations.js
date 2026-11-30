// SQL for the registrations table.

function findByEventAndUser(db, eventId, userId) {
  return db.prepare('SELECT id, event_id, user_id FROM registrations WHERE event_id = ? AND user_id = ?').get(eventId, userId);
}

// Adds one sign-up and returns its id. The database refuses a duplicate (UNIQUE) and a full event (trigger).
function insert(db, eventId, userId) {
  const { lastInsertRowid } = db.prepare('INSERT INTO registrations (event_id, user_id) VALUES (?, ?)').run(eventId, userId);
  return Number(lastInsertRowid);
}

function findById(db, id) {
  return db.prepare('SELECT id, event_id, user_id FROM registrations WHERE id = ?').get(id);
}

function remove(db, id) {
  db.prepare('DELETE FROM registrations WHERE id = ?').run(id);
}

// One member's sign-ups for events that start at `nowIso` or later, soonest first.
function listUpcomingByUser(db, userId, nowIso) {
  return db.prepare(
    `SELECT r.id, e.id AS event_id, e.title, e.starts_at, e.place,
            c.id AS club_id, c.name AS club_name
       FROM registrations r
       JOIN events e ON e.id = r.event_id
       JOIN clubs c ON c.id = e.club_id
      WHERE r.user_id = ? AND julianday(e.starts_at) >= julianday(?)
      ORDER BY julianday(e.starts_at), e.id`,
  ).all(userId, nowIso);
}

// Who signed up for one event: the sign-up id and the member's name, never the email.
function listByEvent(db, eventId) {
  return db.prepare(
    `SELECT r.id, u.name
       FROM registrations r JOIN users u ON u.id = r.user_id
      WHERE r.event_id = ?
      ORDER BY u.name, r.id`,
  ).all(eventId).map((r) => ({ id: r.id, name: r.name }));
}

module.exports = { findByEventAndUser, insert, findById, remove, listUpcomingByUser, listByEvent };
