// Password sign-in and sessions. Knows nothing about HTTP or cookies.
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const users = require('../data/users');
const sessions = require('../data/sessions');
const { ServiceError } = require('./errors');

const SESSION_DAYS = 7;
const WRONG_CREDENTIALS = 'Wrong email or password';
// Compared against when the email is unknown, so both failures take the same time.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

function createAuthService(db, { now = () => new Date() } = {}) {
  // Returns { token, user, expiresAt } or throws a ServiceError.
  async function login(email, password) {
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      throw new ServiceError('invalid_input', 'Enter your email and your password.');
    }
    const user = users.findByEmail(db, email.trim());
    const matches = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
    if (!user || !matches) throw new ServiceError('wrong_credentials', WRONG_CREDENTIALS);

    const token = crypto.randomBytes(32).toString('base64url');
    const expiresAt = new Date(now().getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
    sessions.create(db, hashToken(token), user.id, expiresAt.toISOString());
    return { token, expiresAt, user: { id: user.id, email: user.email, name: user.name } };
  }

  // The signed-in user for a session token, or null when it is missing, unknown or expired.
  function userForSession(token) {
    if (!token) return null;
    return sessions.findUser(db, hashToken(token), now().toISOString()) ?? null;
  }

  // Ends a session on the server, so the cookie stops working even if a browser keeps it.
  function logout(token) {
    if (!token) return;
    sessions.remove(db, hashToken(token));
  }

  return { login, userForSession, logout };
}

module.exports = { createAuthService, SESSION_DAYS };
