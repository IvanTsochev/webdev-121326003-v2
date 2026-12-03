// Exercise 4: /health, an address nobody serves, and errors that never show a stack trace.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');
const { startApp, signIn } = require('./helpers');

let app;
test.afterEach(async () => { await app?.close(); });

test('GET /health answers 200 {"status":"ok","db":"ok"} when the database answers, and is never cached', async () => {
  app = await startApp();
  const res = await fetch(`${app.url}/health`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await res.json(), { status: 'ok', db: 'ok' });
});

test('GET /health answers 503 {"status":"error","db":"down"} when the database does not, and logs why', async () => {
  const logged = [];
  const down = { one: async () => { throw new Error('connect ECONNREFUSED 127.0.0.1:5432'); } };
  const server = createApp({ db: down, log: (line) => logged.push(line) }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  app = { close: () => new Promise((resolve) => server.close(resolve)) };

  const res = await fetch(`http://127.0.0.1:${server.address().port}/health`);
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { status: 'error', db: 'down' });
  assert.match(logged.join('\n'), /ECONNREFUSED/);
});

test('a refused connection with an empty message is still logged with its code', async () => {
  const logged = [];
  // What pg gives for localhost when nothing listens: one error per address, an empty message.
  const refused = Object.assign(new AggregateError([], ''), { code: 'ECONNREFUSED' });
  const down = { one: async () => { throw refused; } };
  const server = createApp({ db: down, log: (line) => logged.push(line) }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  app = { close: () => new Promise((resolve) => server.close(resolve)) };

  assert.equal((await fetch(`http://127.0.0.1:${server.address().port}/health`)).status, 503);
  assert.deepEqual(logged, ['health: the database did not answer: ECONNREFUSED']);
});

test('an address nobody serves is a 404 of one line for curl and the API, and a small page for a browser', async () => {
  app = await startApp();
  for (const url of ['/no-such-page', '/api/no-such-thing', '/events.html']) {
    const res = await fetch(`${app.url}${url}`);
    assert.equal(res.status, 404, url);
    assert.deepEqual(await res.json(), { error: 'There is nothing at this address.' }, url);
  }
  const page = await fetch(`${app.url}/no-such-page`, { headers: { Accept: 'text/html' } });
  assert.equal(page.status, 404);
  assert.match(page.headers.get('content-type'), /text\/html/);
  const html = await page.text();
  assert.match(html, /There is nothing at this address\./);
  assert.match(html, /<title>Club Organiser<\/title>/);
});

test('broken JSON is a 400 with one sentence, never a stack trace or a file name', async () => {
  app = await startApp();
  const { cookie } = await signIn(app.url);
  const res = await fetch(`${app.url}/api/events`, {
    method: 'POST',
    headers: { cookie, 'Content-Type': 'application/json' },
    body: '{"title": 12',
  });
  assert.equal(res.status, 400);
  const body = await res.text();
  assert.deepEqual(JSON.parse(body), { error: 'The request could not be read. Check what was sent and try again.' });
  assert.doesNotMatch(body, /SyntaxError|node_modules|\.js:\d+|\n\s+at /);
});

test('any other client error keeps its status with a plain sentence', async () => {
  app = await startApp();
  const { cookie } = await signIn(app.url);
  const res = await fetch(`${app.url}/api/events`, {
    method: 'POST',
    headers: { cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'x'.repeat(200_000) }), // over express.json()'s 100 kB limit
  });
  assert.equal(res.status, 413);
  assert.deepEqual(await res.json(), { error: 'That request is not valid.' });
});

test('an unexpected failure is a 500 with one sentence; the details go to the log only', async () => {
  const logged = [];
  const failing = {
    one: async () => { throw new Error('relation "sessions" does not exist'); },
    query: async () => { throw new Error('relation "sessions" does not exist'); },
  };
  const server = createApp({ db: failing, log: (line) => logged.push(line) }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  app = { close: () => new Promise((resolve) => server.close(resolve)) };
  const base = `http://127.0.0.1:${server.address().port}`;

  // The session lookup fails, so every request that needs it fails the same way.
  const api = await fetch(`${base}/api/events`, { headers: { cookie: 'sid=abc' } });
  assert.equal(api.status, 500);
  const body = await api.text();
  assert.deepEqual(JSON.parse(body), { error: 'Something went wrong on our side. Try again in a moment.' });
  assert.doesNotMatch(body, /relation|sessions/);
  assert.match(logged.join('\n'), /relation "sessions" does not exist/);

  const page = await fetch(`${base}/events`, { headers: { cookie: 'sid=abc', Accept: 'text/html' } });
  assert.equal(page.status, 500);
  assert.match(await page.text(), /Something went wrong on our side/);
});
