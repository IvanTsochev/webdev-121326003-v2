// AC-15: signing out ends the session on the server, not only in the browser.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, signIn } = require('./helpers');

let app;
test.beforeEach(async () => { app = await startApp(); });
test.afterEach(async () => { await app.close(); });

const sessionCount = async () => (await app.db.one('SELECT COUNT(*)::int AS n FROM sessions')).n;
const signOut = (cookie) => fetch(`${app.url}/api/logout`, { method: 'POST', headers: cookie ? { cookie } : {} });

test('AC-15 a signed-in user who signs out gets 204, the session row is gone, and /events then redirects to /login', async () => {
  const { cookie } = await signIn(app.url);
  assert.equal(await sessionCount(), 1);

  const res = await signOut(cookie);
  assert.equal(res.status, 204);
  assert.match(res.headers.get('set-cookie') ?? '', /^sid=;.*Expires=Thu, 01 Jan 1970/, 'the browser is told to forget the cookie');
  assert.equal(await sessionCount(), 0);

  // The old cookie no longer works anywhere, even if the browser kept it.
  const page = await fetch(`${app.url}/events`, { redirect: 'manual', headers: { cookie } });
  assert.equal(page.status, 302);
  assert.equal(page.headers.get('location'), '/login');
  assert.equal((await fetch(`${app.url}/api/events`, { headers: { cookie } })).status, 401);
});

test('AC-15 signing out without a session is 204 and changes nothing', async () => {
  await signIn(app.url);
  assert.equal((await signOut()).status, 204);
  assert.equal((await signOut('sid=made-up-token')).status, 204);
  assert.equal(await sessionCount(), 1, "somebody else's session is untouched");
});

test('AC-15 the /events and /my-events pages have a Sign out button', async () => {
  const { cookie } = await signIn(app.url);
  for (const path of ['/events', '/my-events']) {
    const html = await (await fetch(`${app.url}${path}`, { headers: { cookie } })).text();
    assert.match(html, /<button id="sign-out"[^>]*>Sign out<\/button>/, path);
    assert.match(html, /<script src="\/sign-out\.js" type="module"><\/script>/, path);
  }
});
