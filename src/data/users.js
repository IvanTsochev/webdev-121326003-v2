// SQL for the users table.

function findByEmail(db, email) {
  return db.prepare('SELECT id, email, name, password_hash, google_id FROM users WHERE email = ?').get(email);
}

function findByGoogleId(db, googleId) {
  return db.prepare('SELECT id, email, name FROM users WHERE google_id = ?').get(googleId);
}

function setGoogleId(db, userId, googleId) {
  db.prepare('UPDATE users SET google_id = ? WHERE id = ?').run(googleId, userId);
}

// A user who signs in only with Google. '!' is never a valid bcrypt hash, so no password matches it.
function insertGoogleUser(db, { email, name, googleId }) {
  const { lastInsertRowid } = db.prepare(
    "INSERT INTO users (email, password_hash, name, google_id) VALUES (?, '!', ?, ?)",
  ).run(email, name, googleId);
  return { id: Number(lastInsertRowid), email, name };
}

module.exports = { findByEmail, findByGoogleId, setGoogleId, insertGoogleUser };
