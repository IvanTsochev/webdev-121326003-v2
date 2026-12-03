// SQL for the events table.
const { isId } = require('./db');

// An event with its club and how many members are signed up for it.
const EVENT = `SELECT e.id, e.title, e.starts_at, e.place, e.capacity,
            c.id AS club_id, c.name AS club_name,
            (SELECT COUNT(*)::int FROM registrations r WHERE r.event_id = e.id) AS taken
       FROM events e JOIN clubs c ON c.id = e.club_id`;

// Events that start at `nowIso` or later, soonest first.
function listUpcoming(db, nowIso) {
  return db.query(`${EVENT} WHERE e.starts_at >= $1 ORDER BY e.starts_at, e.id`, [nowIso]);
}

// One event, or undefined. With `forUpdate` the event row stays locked until the transaction
// ends, so two sign-ups for the same event take turns instead of both seeing the last place.
async function findById(db, id, { forUpdate = false } = {}) {
  if (!isId(id)) return undefined;
  return db.one(`${EVENT} WHERE e.id = $1${forUpdate ? ' FOR UPDATE OF e' : ''}`, [id]);
}

// Adds one event and returns its id. `startsAt` is ISO 8601 in UTC.
async function insert(db, { clubId, title, startsAt, place, capacity }) {
  const row = await db.one(
    'INSERT INTO events (club_id, title, starts_at, place, capacity) VALUES ($1, $2, $3, $4, $5) RETURNING id',
    [clubId, title, startsAt, place, capacity],
  );
  return row.id;
}

// Changes the fields that are given and leaves the others as they are.
async function update(db, id, { title = null, startsAt = null, place = null, capacity = null }) {
  await db.query(
    `UPDATE events
        SET title = COALESCE($1::text, title), starts_at = COALESCE($2::timestamptz, starts_at),
            place = COALESCE($3::text, place), capacity = COALESCE($4::int, capacity)
      WHERE id = $5`,
    [title, startsAt, place, capacity, id],
  );
}

module.exports = { listUpcoming, findById, insert, update };
