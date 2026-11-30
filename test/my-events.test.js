// The /my-events screen and the Cancel button's module.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, signIn } = require('./helpers');

test('AC-4 /my-events sends a visitor without a session to /login with 302', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const res = await fetch(`${app.url}/my-events`, { redirect: 'manual' });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), '/login');
});

test('AC-4 /my-events gives a signed-in member the page with 200', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { cookie } = await signIn(app.url);

  const res = await fetch(`${app.url}/my-events`, { headers: { cookie }, redirect: 'manual' });
  assert.equal(res.status, 200);
  assert.match(await res.text(), /<script src="\/my-events\.js" type="module">/);
});

test('my-events.html cannot be fetched directly past the guard', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const res = await fetch(`${app.url}/my-events.html`, { redirect: 'manual' });
  assert.equal(res.status, 404);
});

// The Cancel button's outcomes, with a fake fetch that answers like our server or a proxy.
const load = () => import('../public/signup-result.mjs');
function answer(status, contentType, body) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    return {
      status,
      ok: status >= 200 && status < 300,
      headers: { get: (name) => (name.toLowerCase() === 'content-type' ? contentType : null) },
      json: async () => body,
    };
  };
  fn.calls = calls;
  return fn;
}
const JSON_TYPE = 'application/json; charset=utf-8';

test('AC-4 Cancel sends DELETE /api/registrations/:id and a 204 shows "Sign-up cancelled"', async () => {
  const { cancelSignUp } = await load();
  const fetch = answer(204, null);
  assert.deepEqual(await cancelSignUp(7, fetch), { kind: 'cancelled', text: 'Sign-up cancelled' });
  assert.equal(fetch.calls[0].url, '/api/registrations/7');
  assert.equal(fetch.calls[0].init.method, 'DELETE');
});

test('Cancel shows the server\'s sentence for 403 and 404', async () => {
  const { cancelSignUp } = await load();
  for (const [status, error] of [[403, 'You can only cancel your own sign-up.'], [404, 'There is no such sign-up.']]) {
    assert.deepEqual(await cancelSignUp(7, answer(status, JSON_TYPE, { error })), { kind: 'refused', text: error });
  }
});

test('Cancel with the server stopped shows "Could not reach the server, try again", whether fetch rejects or a proxy answers', async () => {
  const { cancelSignUp } = await load();
  const unreachable = { kind: 'unreachable', text: 'Could not reach the server, try again' };
  assert.deepEqual(await cancelSignUp(7, async () => { throw new TypeError('fetch failed'); }), unreachable);
  assert.deepEqual(await cancelSignUp(7, answer(401, 'text/html')), unreachable);
  assert.deepEqual(await cancelSignUp(7, answer(502, 'text/html')), unreachable);
});

test('Cancel with a 401 JSON answer sends the user to /login; any other non-JSON answer reads "Something went wrong"', async () => {
  const { cancelSignUp, UNREADABLE } = await load();
  assert.deepEqual(await cancelSignUp(7, answer(401, JSON_TYPE, { error: 'Sign in to continue.' })), { kind: 'signed-out' });
  assert.deepEqual(await cancelSignUp(7, answer(500, 'text/html')), { kind: 'refused', text: UNREADABLE });
});
