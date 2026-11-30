// SQL for the events table.

// Events that start at `nowIso` or later, soonest first, with their club and how many
// members are signed up. julianday() compares instants, so '...18:00:00Z' and
// '...18:00:00.000Z' are the same moment.
function listUpcoming(db, nowIso) {
  return db.prepare(
    `SELECT e.id, e.title, e.starts_at, e.place, e.capacity,
            c.id AS club_id, c.name AS club_name,
            (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS taken
       FROM events e JOIN clubs c ON c.id = e.club_id
      WHERE julianday(e.starts_at) >= julianday(?)
      ORDER BY julianday(e.starts_at), e.id`,
  ).all(nowIso);
}

// One event with its club and how many members are signed up for it, or undefined.
function findById(db, id) {
  return db.prepare(
    `SELECT e.id, e.title, e.starts_at, e.place, e.capacity,
            c.id AS club_id, c.name AS club_name,
            (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS taken
       FROM events e JOIN clubs c ON c.id = e.club_id
      WHERE e.id = ?`,
  ).get(id);
}

// Adds one event and returns its id. `startsAt` is ISO 8601 in UTC.
function insert(db, { clubId, title, startsAt, place, capacity }) {
  const { lastInsertRowid } = db.prepare(
    'INSERT INTO events (club_id, title, starts_at, place, capacity) VALUES (?, ?, ?, ?, ?)',
  ).run(clubId, title, startsAt, place, capacity);
  return Number(lastInsertRowid);
}

// Changes the fields that are given and leaves the others as they are.
function update(db, id, { title = null, startsAt = null, place = null, capacity = null }) {
  db.prepare(
    `UPDATE events
        SET title = COALESCE(?, title), starts_at = COALESCE(?, starts_at),
            place = COALESCE(?, place), capacity = COALESCE(?, capacity)
      WHERE id = ?`,
  ).run(title, startsAt, place, capacity, id);
}

module.exports = { listUpcoming, findById, insert, update };
