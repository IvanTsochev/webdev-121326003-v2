// AC-21: what /events says after "Sign up", tested on the browser module with a fake fetch.
const test = require('node:test');
const assert = require('node:assert/strict');

const load = () => import('../public/signup-result.mjs');

// A fake fetch that records the call and answers like the server would.
function fakeFetch(status, body) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    return {
      status,
      ok: status >= 200 && status < 300,
      // Every answer of our API is JSON with this header.
      headers: { get: (name) => (name.toLowerCase() === 'content-type' ? 'application/json; charset=utf-8' : null) },
      json: async () => {
        if (body === undefined) throw new SyntaxError('Unexpected end of JSON input');
        return body;
      },
    };
  };
  fn.calls = calls;
  return fn;
}

test('AC-21 a successful sign-up shows "You are signed up" and the new number of free places', async () => {
  const { signUp } = await load();
  const fetch = fakeFetch(201, { registration: { id: 7, eventId: 3, userId: 1 }, freePlaces: 19, message: 'You are signed up' });

  const result = await signUp(3, fetch);

  assert.deepEqual(result, { kind: 'signed-up', text: 'You are signed up', freePlaces: 19, registrationId: 7 });
  assert.equal(fetch.calls[0].url, '/api/events/3/registrations');
  assert.equal(fetch.calls[0].init.method, 'POST');
});

test('AC-21 a 409 shows the server\'s sentence, for a full event and for a second sign-up', async () => {
  const { signUp } = await load();
  for (const error of ['This event is full', 'You are already signed up']) {
    const result = await signUp(4, fakeFetch(409, { error }));
    assert.deepEqual(result, { kind: 'refused', text: error });
  }
});

test('AC-21 with the server stopped, fetch rejects with TypeError and the screen shows "Could not reach the server, try again"', async () => {
  const { signUp } = await load();
  const down = async () => { throw new TypeError('fetch failed'); };

  assert.deepEqual(await signUp(3, down), { kind: 'unreachable', text: 'Could not reach the server, try again' });
});

test('a 401 tells the page to send the user to /login', async () => {
  const { signUp } = await load();
  assert.deepEqual(await signUp(3, fakeFetch(401, { error: 'Sign in to continue.' })), { kind: 'signed-out' });
});

test('an answer without a readable body still shows a readable sentence', async () => {
  const { signUp, UNREADABLE } = await load();
  assert.deepEqual(await signUp(3, fakeFetch(500)), { kind: 'refused', text: UNREADABLE });
});

// A fake answer with an explicit Content-Type, like a real Response.
function answer(status, contentType, body) {
  return async () => ({
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (name) => (name.toLowerCase() === 'content-type' ? contentType : null) },
    json: async () => (typeof body === 'string' ? JSON.parse(body) : body),
  });
}

test('AC-21 with the server stopped behind a proxy, an HTML 401 shows "Could not reach the server, try again" and does not go to /login', async () => {
  const { signUp } = await load();
  const result = await signUp(3, answer(401, 'text/html; charset=utf-8', '<!doctype html><title>This page isn\'t working</title>'));
  assert.deepEqual(result, { kind: 'unreachable', text: 'Could not reach the server, try again' });
});

test('an answer that is not JSON with any other code shows "Something went wrong on our side"', async () => {
  const { signUp, UNREADABLE } = await load();
  for (const status of [200, 404, 500]) {
    const result = await signUp(3, answer(status, 'text/html; charset=utf-8', '<!doctype html>'));
    assert.deepEqual(result, { kind: 'refused', text: UNREADABLE }, `HTML ${status}`);
  }
});

test('AC-21 a 502, 503 or 504 from the proxy counts as an unreachable server, even with a JSON body', async () => {
  const { signUp } = await load();
  for (const status of [502, 503, 504]) {
    const result = await signUp(3, answer(status, 'application/json', { error: 'Bad gateway' }));
    assert.deepEqual(result, { kind: 'unreachable', text: 'Could not reach the server, try again' }, `status ${status}`);
  }
});

test('a 401 JSON answer from our server still sends the user to /login', async () => {
  const { signUp } = await load();
  const result = await signUp(3, answer(401, 'application/json; charset=utf-8', { error: 'Sign in to continue.' }));
  assert.deepEqual(result, { kind: 'signed-out' });
});

test('a JSON answer from our server is read as before: 201 is a sign-up, 409 shows its sentence', async () => {
  const { signUp } = await load();
  const json = 'application/json; charset=utf-8';
  assert.deepEqual(
    await signUp(3, answer(201, json, { registration: { id: 7 }, freePlaces: 19, message: 'You are signed up' })),
    { kind: 'signed-up', text: 'You are signed up', freePlaces: 19, registrationId: 7 },
  );
  assert.deepEqual(await signUp(4, answer(409, json, { error: 'This event is full' })), { kind: 'refused', text: 'This event is full' });
});
