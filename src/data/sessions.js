// SQL for the sessions table. The `token` column holds a SHA-256 hash of the cookie value,
// so a copy of the database is not a list of working sessions.

function create(db, tokenHash, userId, expiresAt) {
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(tokenHash, userId, expiresAt);
}

// The user behind a session that has not expired yet, or undefined.
function findUser(db, tokenHash, nowIso) {
  return db.prepare(
    `SELECT u.id, u.email, u.name
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND s.expires_at > ?`,
  ).get(tokenHash, nowIso);
}

function remove(db, tokenHash) {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(tokenHash);
}

module.exports = { create, findUser, remove };
