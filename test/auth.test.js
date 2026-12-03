const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, signIn, DEMO_PASSWORD } = require('./helpers');

let app;
test.beforeEach(async () => { app = await startApp(); });
test.afterEach(async () => { await app.close(); });

const sessionCount = async () => (await app.db.one('SELECT COUNT(*)::int AS n FROM sessions')).n;

test('AC-10 a visitor who opens /events without signing in is redirected to /login', async () => {
  const res = await fetch(`${app.url}/events`, { redirect: 'manual' });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), '/login');
});

test('AC-10 a visitor with an unknown session cookie is redirected to /login', async () => {
  const res = await fetch(`${app.url}/events`, { redirect: 'manual', headers: { cookie: 'sid=made-up-token' } });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), '/login');
});

test('AC-10 asking for events.html directly does not skip the guard', async () => {
  const res = await fetch(`${app.url}/events.html`, { redirect: 'manual' });
  assert.equal(res.status, 404);
});

test('AC-10 a signed-in user who opens /events gets the page', async () => {
  const { res: login, cookie } = await signIn(app.url);
  assert.equal(login.status, 200);
  const res = await fetch(`${app.url}/events`, { redirect: 'manual', headers: { cookie } });
  assert.equal(res.status, 200);
  assert.match(await res.text(), /Upcoming events/);
});

test('AC-11 a wrong password gets 401 "Wrong email or password" and no session', async () => {
  const { res, cookie } = await signIn(app.url, 'maria@example.com', 'not-the-password');
  assert.equal(res.status, 401);
  assert.deepEqual(await res.json(), { error: 'Wrong email or password' });
  assert.equal(cookie, '');
  assert.equal(await sessionCount(), 0);
});

test('AC-11 an unknown email gets exactly the same answer as a wrong password', async () => {
  const { res, cookie } = await signIn(app.url, 'nobody@example.com', DEMO_PASSWORD);
  assert.equal(res.status, 401);
  assert.deepEqual(await res.json(), { error: 'Wrong email or password' });
  assert.equal(cookie, '');
});

test('AC-11 the /login page has the form that shows the message in place', async () => {
  const res = await fetch(`${app.url}/login`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /id="login-form"/);
  assert.match(html, /role="alert"/);
});

test('a correct password sets an httpOnly session cookie and stores only its hash', async () => {
  const { res, cookie } = await signIn(app.url);
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).user, { id: 1, email: 'maria@example.com', name: 'Maria Petrova' });
  const header = res.headers.get('set-cookie');
  assert.match(header, /HttpOnly/i);
  assert.match(header, /SameSite=Lax/i);
  const token = cookie.split('=')[1];
  const stored = (await app.db.query('SELECT token FROM sessions')).map((r) => r.token);
  assert.equal(stored.length, 1);
  assert.notEqual(stored[0], token);
});

test('an empty form gets 400 with a readable sentence', async () => {
  const { res } = await signIn(app.url, '', '');
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: 'Enter your email and your password.' });
});

test('a body that is not JSON gets 400 with a readable sentence', async () => {
  const res = await fetch(`${app.url}/api/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{not json',
  });
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /could not be read/);
});

test('a signed-in user who opens /login is sent on to /events', async () => {
  const { cookie } = await signIn(app.url);
  const res = await fetch(`${app.url}/login`, { redirect: 'manual', headers: { cookie } });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), '/events');
});

test('/ sends a visitor to /login', async () => {
  const res = await fetch(`${app.url}/`, { redirect: 'manual' });
  assert.equal(res.headers.get('location'), '/login');
});

test('an unknown API address gets 404 as JSON', async () => {
  const res = await fetch(`${app.url}/api/nothing-here`);
  assert.equal(res.status, 404);
  assert.ok((await res.json()).error);
});
