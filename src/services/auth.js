// Password sign-in, sign-in with Google, and sessions. Knows nothing about HTTP or cookies.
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

const UNVERIFIED = 'Google has not verified this address, so it cannot be used here. Sign in with your password.';

function createAuthService(db, { now = () => new Date() } = {}) {
  // A new session for the user: { token, user, expiresAt }. Only the token's hash is stored.
  async function startSession(user) {
    const token = crypto.randomBytes(32).toString('base64url');
    const expiresAt = new Date(now().getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
    await sessions.create(db, hashToken(token), user.id, expiresAt.toISOString());
    return { token, expiresAt, user: { id: user.id, email: user.email, name: user.name } };
  }

  // Returns { token, user, expiresAt } or throws a ServiceError.
  async function login(email, password) {
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      throw new ServiceError('invalid_input', 'Enter your email and your password.');
    }
    const user = await users.findByEmail(db, email.trim());
    const matches = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
    if (!user || !matches) throw new ServiceError('wrong_credentials', WRONG_CREDENTIALS);
    return startSession(user);
  }

  // Sign-in with Google (AC-8). `profile` is what a verified Google id_token says:
  // { sub, email, emailVerified, name }. One person stays one account:
  // 1. a known Google id is that user;
  // 2. otherwise an existing account with the same address is linked, but only when Google
  //    has verified the address, so nobody can take over an account with an unverified one;
  // 3. otherwise a verified address gets a new account that has no password.
  async function signInWithGoogle(profile) {
    const { sub, email, emailVerified, name } = profile ?? {};
    if (typeof sub !== 'string' || !sub || typeof email !== 'string' || !email) {
      throw new ServiceError('invalid_input', 'Google did not say who you are. Try again.');
    }
    const linked = await users.findByGoogleId(db, sub);
    if (linked) return startSession(linked);

    if (emailVerified !== true) throw new ServiceError('unverified_email', UNVERIFIED);
    const existing = await users.findByEmail(db, email);
    if (existing) {
      if (existing.google_id) {
        throw new ServiceError('account_conflict', 'This account is already linked to another Google account.');
      }
      await users.setGoogleId(db, existing.id, sub);
      return startSession(existing);
    }
    return startSession(await users.insertGoogleUser(db, { email, name: name || email, googleId: sub }));
  }

  // The signed-in user for a session token, or null when it is missing, unknown or expired.
  async function userForSession(token) {
    if (!token) return null;
    return (await sessions.findUser(db, hashToken(token), now().toISOString())) ?? null;
  }

  // Ends a session on the server, so the cookie stops working even if a browser keeps it.
  async function logout(token) {
    if (!token) return;
    await sessions.remove(db, hashToken(token));
  }

  return { login, signInWithGoogle, userForSession, logout };
}

module.exports = { createAuthService, SESSION_DAYS };
