// SQL for the users table. An address matches whatever its letter case: the unique index is
// on lower(email), so this lookup uses it.

function findByEmail(db, email) {
  return db.one('SELECT id, email, name, password_hash, google_id FROM users WHERE lower(email) = lower($1)', [email]);
}

function findByGoogleId(db, googleId) {
  return db.one('SELECT id, email, name FROM users WHERE google_id = $1', [googleId]);
}

async function setGoogleId(db, userId, googleId) {
  await db.query('UPDATE users SET google_id = $1 WHERE id = $2', [googleId, userId]);
}

// A user who signs in only with Google. '!' is never a valid bcrypt hash, so no password matches it.
async function insertGoogleUser(db, { email, name, googleId }) {
  const row = await db.one(
    "INSERT INTO users (email, password_hash, name, google_id) VALUES ($1, '!', $2, $3) RETURNING id",
    [email, name, googleId],
  );
  return { id: row.id, email, name };
}

// Gives the listed accounts a new password hash (the demo accounts at start-up, review R1).
async function setPasswordHash(db, emails, passwordHash) {
  await db.query('UPDATE users SET password_hash = $1 WHERE lower(email) = ANY($2::text[])', [
    passwordHash,
    emails.map((email) => email.toLowerCase()),
  ]);
}

module.exports = { findByEmail, findByGoogleId, setGoogleId, insertGoogleUser, setPasswordHash };
