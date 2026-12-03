// The auth rules on their own, without HTTP.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createAuthService, SESSION_DAYS } = require('../src/services/auth');
const { ServiceError } = require('../src/services/errors');
const { DEMO_PASSWORD, openTestDatabase } = require('./helpers');

const fixedClock = (iso) => () => new Date(iso);

test('AC-11 login refuses a wrong password with "Wrong email or password"', async () => {
  const auth = createAuthService(await openTestDatabase());
  await assert.rejects(auth.login('maria@example.com', 'wrong'), { code: 'wrong_credentials', message: 'Wrong email or password' });
});

test('AC-11 login refuses an unknown email with the same message', async () => {
  const auth = createAuthService(await openTestDatabase());
  await assert.rejects(auth.login('nobody@example.com', DEMO_PASSWORD), { code: 'wrong_credentials', message: 'Wrong email or password' });
});

test('login refuses missing or non-text input before looking anything up', async () => {
  const auth = createAuthService(await openTestDatabase());
  for (const [email, password] of [[undefined, 'x'], ['a@b.c', undefined], ['   ', 'x'], ['a@b.c', ''], [42, 'x']]) {
    await assert.rejects(auth.login(email, password), (err) => err instanceof ServiceError && err.code === 'invalid_input');
  }
});

test('login accepts the email with surrounding spaces and in any case', async () => {
  const auth = createAuthService(await openTestDatabase());
  const { user } = await auth.login('  MARIA@example.com ', DEMO_PASSWORD);
  assert.equal(user.id, 1);
});

test('a session from login finds its user until it expires', async () => {
  const db = await openTestDatabase();
  const start = '2026-12-01T10:00:00.000Z';
  const { token, expiresAt } = await createAuthService(db, { now: fixedClock(start) }).login('maria@example.com', DEMO_PASSWORD);
  assert.equal(expiresAt.getTime() - new Date(start).getTime(), SESSION_DAYS * 24 * 60 * 60 * 1000);

  const justBefore = new Date(expiresAt.getTime() - 1000).toISOString();
  assert.equal((await createAuthService(db, { now: fixedClock(justBefore) }).userForSession(token)).email, 'maria@example.com');
  assert.equal(await createAuthService(db, { now: fixedClock(expiresAt.toISOString()) }).userForSession(token), null);
});

test('userForSession returns null for a missing or unknown token', async () => {
  const auth = createAuthService(await openTestDatabase());
  assert.equal(await auth.userForSession(undefined), null);
  assert.equal(await auth.userForSession(''), null);
  assert.equal(await auth.userForSession('made-up'), null);
});
