// AC-8: signing in with Google and with a password keeps one person one account.
// The profile is what a verified Google id_token says; the redirect flow itself comes in Exercise 4.
const test = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../src/data/db');
const { createAuthService } = require('../src/services/auth');
const { ServiceError } = require('../src/services/errors');
const { DEMO_PASSWORD } = require('./helpers');

function setup() {
  const db = openDatabase(':memory:');
  const auth = createAuthService(db);
  const count = (table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
  const googleId = (id) => db.prepare('SELECT google_id FROM users WHERE id = ?').get(id).google_id;
  return { db, auth, count, googleId };
}

const maria = (over = {}) => ({ sub: 'google-111', email: 'maria@example.com', emailVerified: true, name: 'Maria P.', ...over });

async function rejectsCode(promise, code) {
  await assert.rejects(promise, (err) => {
    assert.ok(err instanceof ServiceError, `expected a ServiceError, got ${err}`);
    assert.equal(err.code, code);
    return true;
  });
}

test('AC-8 a Google sign-in with the same verified email as a password account lands in that same account, and no new row appears in users', async () => {
  const { auth, count, googleId } = setup();
  const before = count('users');

  const { token, user } = await auth.signInWithGoogle(maria());

  assert.equal(user.id, 1);
  assert.equal(count('users'), before);
  assert.equal(googleId(1), 'google-111', 'the account is now linked to that Google id');
  assert.equal(auth.userForSession(token).id, 1);
});

test('AC-8 the next Google sign-in is matched on the Google account id, even if the address at Google changed', async () => {
  const { auth, count } = setup();
  await auth.signInWithGoogle(maria());
  const { user } = await auth.signInWithGoogle(maria({ email: 'maria.new@example.com' }));
  assert.equal(user.id, 1);
  assert.equal(count('users'), 2);
});

test('AC-8 an address Google has not verified is never linked to an existing account, and no session is made', async () => {
  const { auth, count, googleId } = setup();
  await rejectsCode(auth.signInWithGoogle(maria({ emailVerified: false })), 'unverified_email');
  await rejectsCode(auth.signInWithGoogle(maria({ emailVerified: undefined })), 'unverified_email');
  assert.equal(googleId(1), null);
  assert.equal(count('sessions'), 0);
});

test('AC-8 email matching ignores letter case, as the users table does', async () => {
  const { auth } = setup();
  const { user } = await auth.signInWithGoogle(maria({ email: 'MARIA@Example.com' }));
  assert.equal(user.id, 1);
});

test('a verified Google user without an account gets a new one, which cannot sign in with a password', async () => {
  const { auth, count } = setup();
  const named = await auth.signInWithGoogle({ sub: 'google-333', email: 'new@example.com', emailVerified: true, name: 'New Person' });
  assert.equal(named.user.name, 'New Person');
  const unnamed = await auth.signInWithGoogle({ sub: 'google-444', email: 'quiet@example.com', emailVerified: true });
  assert.equal(unnamed.user.name, 'quiet@example.com', 'without a name the address is shown');
  assert.equal(count('users'), 4);

  await rejectsCode(auth.login('new@example.com', DEMO_PASSWORD), 'wrong_credentials');
  await rejectsCode(auth.login('new@example.com', '!'), 'wrong_credentials');
});

test('an unverified address cannot create an account either', async () => {
  const { auth, count } = setup();
  await rejectsCode(auth.signInWithGoogle({ sub: 'google-555', email: 'new@example.com', emailVerified: false }), 'unverified_email');
  assert.equal(count('users'), 2);
});

test('an account already linked to another Google id is not taken over', async () => {
  const { auth, googleId } = setup();
  await auth.signInWithGoogle(maria());
  await rejectsCode(auth.signInWithGoogle(maria({ sub: 'google-999' })), 'account_conflict');
  assert.equal(googleId(1), 'google-111');
});

test('a profile without a Google id or an address is invalid_input', async () => {
  const { auth } = setup();
  await rejectsCode(auth.signInWithGoogle({ email: 'maria@example.com', emailVerified: true }), 'invalid_input');
  await rejectsCode(auth.signInWithGoogle({ sub: 'google-111', emailVerified: true }), 'invalid_input');
  await rejectsCode(auth.signInWithGoogle(undefined), 'invalid_input');
});
