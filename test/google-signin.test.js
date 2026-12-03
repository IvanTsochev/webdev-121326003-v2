// AC-8 over HTTP: the Google redirect flow with a fake Google, and the state check that stops
// somebody from signing a victim into their own account.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp } = require('./helpers');

let app;
test.afterEach(async () => { await app.close(); });

// A fake Google client with the same shape as createGoogleSignIn.
function fakeSignIn(profile) {
  const calls = [];
  return {
    calls,
    redirectUri: 'https://club.example/api/auth/google/callback',
    start: () => ({ url: 'https://accounts.google.com/o/oauth2/v2/auth?state=STATE123', state: 'STATE123', verifier: 'VERIFIER456' }),
    async finish(code, verifier) {
      calls.push({ code, verifier });
      if (profile instanceof Error) throw profile;
      return profile;
    },
  };
}
const MARIA = { sub: 'google-1', email: 'maria@example.com', emailVerified: true, name: 'Maria P.' };

const get = (path, cookie) => fetch(`${app.url}${path}`, { redirect: 'manual', headers: cookie ? { cookie } : {} });
const cookiesOf = (res) => res.headers.getSetCookie();

async function startFlow() {
  const res = await get('/api/auth/google/start');
  const cookie = cookiesOf(res).find((c) => c.startsWith('google_signin='));
  return { res, cookie, pair: cookie.split(';')[0] };
}

test('start sends the browser to Google and keeps the state and the verifier in a short, httpOnly cookie', async () => {
  app = await startApp({ googleSignIn: fakeSignIn(MARIA) });
  const { res, cookie } = await startFlow();
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), 'https://accounts.google.com/o/oauth2/v2/auth?state=STATE123');
  assert.match(cookie, /^google_signin=STATE123\.VERIFIER456;/);
  assert.match(cookie, /Max-Age=600/);
  assert.match(cookie, /Path=\/api\/auth\/google/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
});

test('AC-8 the callback with the right state signs the user into the existing account and goes to /events', async () => {
  const google = fakeSignIn(MARIA);
  app = await startApp({ googleSignIn: google });
  const users = (await app.db.one('SELECT COUNT(*)::int AS n FROM users')).n;
  const { pair } = await startFlow();

  const res = await get('/api/auth/google/callback?state=STATE123&code=CODE789', pair);

  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), '/events');
  assert.deepEqual(google.calls, [{ code: 'CODE789', verifier: 'VERIFIER456' }]);
  const set = cookiesOf(res);
  assert.ok(set.some((c) => /^sid=[^;]+;.*HttpOnly/.test(c)), 'a session cookie');
  assert.ok(set.some((c) => /^google_signin=;/.test(c)), 'the state cookie is cleared');
  assert.equal((await app.db.one('SELECT COUNT(*)::int AS n FROM users')).n, users, 'no new row in users');

  const sid = set.find((c) => c.startsWith('sid=')).split(';')[0];
  const me = await fetch(`${app.url}/api/my/registrations`, { headers: { cookie: sid } });
  assert.equal(me.status, 200, 'the session works');
});

test('a callback whose state does not match, or with no state cookie, is refused before Google is asked', async () => {
  const google = fakeSignIn(MARIA);
  app = await startApp({ googleSignIn: google });
  const { pair } = await startFlow();

  for (const [path, cookie] of [
    ['/api/auth/google/callback?state=FORGED&code=CODE', pair],
    ['/api/auth/google/callback?code=CODE', pair],
    ['/api/auth/google/callback?state=STATE123&code=CODE', undefined],
    ['/api/auth/google/callback?state=STATE123&code=CODE', 'google_signin=STATE123'],
  ]) {
    const res = await get(path, cookie);
    assert.equal(res.headers.get('location'), '/login?error=google_failed', path);
    assert.ok(!cookiesOf(res).some((c) => c.startsWith('sid=')), 'no session');
  }
  assert.equal(google.calls.length, 0);
});

test('cancelling at Google, a refusal by the account rule, and a failing Google all go back to /login with a reason', async () => {
  app = await startApp({ googleSignIn: fakeSignIn(MARIA) });
  let { pair } = await startFlow();
  let res = await get('/api/auth/google/callback?state=STATE123&error=access_denied', pair);
  assert.equal(res.headers.get('location'), '/login?error=google_cancelled');
  await app.close();

  app = await startApp({ googleSignIn: fakeSignIn({ ...MARIA, emailVerified: false }) });
  ({ pair } = await startFlow());
  res = await get('/api/auth/google/callback?state=STATE123&code=C', pair);
  assert.equal(res.headers.get('location'), '/login?error=unverified_email');
  await app.close();

  const logged = [];
  app = await startApp({ googleSignIn: fakeSignIn(new Error("Google's token endpoint answered 400")), log: (l) => logged.push(l) });
  ({ pair } = await startFlow());
  res = await get('/api/auth/google/callback?state=STATE123&code=C', pair);
  assert.equal(res.headers.get('location'), '/login?error=google_failed');
  assert.match(logged.join('\n'), /answered 400/);
});

test('without a Google client both addresses send the browser back to /login saying it is not set up', async () => {
  app = await startApp();
  for (const path of ['/api/auth/google/start', '/api/auth/google/callback?state=x&code=y']) {
    const res = await get(path);
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), '/login?error=google_off');
  }
});
