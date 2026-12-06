// SQL for the sessions table. The `token` column holds a SHA-256 hash of the cookie value,
// so a copy of the database is not a list of working sessions.

async function create(db, tokenHash, userId, expiresAt) {
  await db.query('INSERT INTO sessions (token, user_id, expires_at) VALUES ($1, $2, $3)', [tokenHash, userId, expiresAt]);
}

// The user behind a session that has not expired yet, or undefined.
function findUser(db, tokenHash, nowIso) {
  return db.one(
    `SELECT u.id, u.email, u.name
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token = $1 AND s.expires_at > $2`,
    [tokenHash, nowIso],
  );
}

async function remove(db, tokenHash) {
  await db.query('DELETE FROM sessions WHERE token = $1', [tokenHash]);
}

// Deletes every session that no longer works: findUser accepts only expires_at > now (review R9).
async function removeExpired(db, nowIso) {
  await db.query('DELETE FROM sessions WHERE expires_at <= $1', [nowIso]);
}

module.exports = { create, findUser, remove, removeExpired };
