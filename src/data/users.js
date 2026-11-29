// SQL for the users table.

function findByEmail(db, email) {
  return db.prepare('SELECT id, email, name, password_hash FROM users WHERE email = ?').get(email);
}

module.exports = { findByEmail };
