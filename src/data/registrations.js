// SQL for the registrations table.

function findByEventAndUser(db, eventId, userId) {
  return db.prepare('SELECT id, event_id, user_id FROM registrations WHERE event_id = ? AND user_id = ?').get(eventId, userId);
}

// Adds one sign-up and returns its id. The database refuses a duplicate (UNIQUE) and a full event (trigger).
function insert(db, eventId, userId) {
  const { lastInsertRowid } = db.prepare('INSERT INTO registrations (event_id, user_id) VALUES (?, ?)').run(eventId, userId);
  return Number(lastInsertRowid);
}

module.exports = { findByEventAndUser, insert };
