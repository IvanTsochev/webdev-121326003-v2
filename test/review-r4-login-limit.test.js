// Exercise 5, review R4 (Radostin): POST /api/login answered every wrong guess with 401 and never
// slowed down, so a password could be guessed. After five wrong passwords for one address, the
// address is locked for 15 minutes, even for the right password; a success clears the count.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, openTestDatabase, DEMO_PASSWORD } = require('./helpers');
const { createAuthService } = require('../src/services/auth');

const LOCKED = 'Too many wrong passwords for this address. Wait 15 minutes and try again.';
const clock = (iso) => {
  let t = new Date(iso).getTime();
  return { now: () => new Date(t), advance: (ms) => { t += ms; } };
};

test('R4 the sixth try after five wrong passwords is refused even with the right one, until 15 minutes pass', async () => {
  const db = await openTestDatabase();
  const c = clock('2026-12-06T10:00:00Z');
  const auth = createAuthService(db, { now: c.now });
  for (let i = 0; i < 5; i += 1) {
    await assert.rejects(auth.login('maria@example.com', 'wrong'), { code: 'wrong_credentials' });
  }
  await assert.rejects(auth.login('MARIA@example.com', DEMO_PASSWORD), { code: 'too_many_attempts', message: LOCKED });
  c.advance(15 * 60 * 1000 - 1);
  await assert.rejects(auth.login('maria@example.com', DEMO_PASSWORD), { code: 'too_many_attempts' });
  c.advance(1);
  assert.equal((await auth.login('maria@example.com', DEMO_PASSWORD)).user.id, 1);
});

test('R4 a successful sign-in clears the count, and other addresses are not affected', async () => {
  const db = await openTestDatabase();
  const auth = createAuthService(db, { now: clock('2026-12-06T10:00:00Z').now });
  for (let i = 0; i < 4; i += 1) await assert.rejects(auth.login('maria@example.com', 'wrong'));
  await auth.login('maria@example.com', DEMO_PASSWORD);
  for (let i = 0; i < 4; i += 1) await assert.rejects(auth.login('maria@example.com', 'wrong'), { code: 'wrong_credentials' });
  assert.equal((await auth.login('maria@example.com', DEMO_PASSWORD)).user.id, 1);
  for (let i = 0; i < 5; i += 1) await assert.rejects(auth.login('nobody@example.com', 'wrong'), { code: 'wrong_credentials' });
  await assert.rejects(auth.login('nobody@example.com', 'wrong'), { code: 'too_many_attempts' });
  assert.equal((await auth.login('georgi@example.com', DEMO_PASSWORD)).user.id, 2);
});

test('R4 POST /api/login answers 429 after five wrong passwords', async () => {
  const app = await startApp();
  const login = (password) => fetch(`${app.url}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'maria@example.com', password }),
  });
  try {
    for (let i = 0; i < 5; i += 1) assert.equal((await login('wrong')).status, 401);
    const res = await login(DEMO_PASSWORD);
    assert.equal(res.status, 429);
    assert.deepEqual(await res.json(), { error: LOCKED });
  } finally {
    await app.close();
  }
});
