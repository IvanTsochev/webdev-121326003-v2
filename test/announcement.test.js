// AC-9 over real HTTP requests, with a fake model client passed to the app.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');
const { signIn, openTestDatabase } = require('./helpers');

let app;
async function start(modelClient) {
  const db = await openTestDatabase();
  const server = createApp({ db, modelClient }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  app = { db, url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) };
  return app;
}
test.afterEach(async () => { await app.close(); });

const ask = (cookie, text) => fetch(`${app.url}/api/events/suggestion`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) },
  body: JSON.stringify({ text }),
});
const eventCount = async () => (await app.db.one('SELECT COUNT(*)::int AS n FROM events')).n;
const failing = { async generate() { throw new Error('the model answered 429'); } };

test('AC-9 when the model does not answer, the organizer gets 200 with no suggestion and "Fill in the event yourself", and nothing is saved in events', async (t) => {
  t.mock.method(console, 'error', () => {});
  await start(failing);
  const { cookie } = await signIn(app.url);
  const before = await eventCount();

  const res = await ask(cookie, 'Chess night on Friday at 19:00 in Room 1234, 12 places');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { suggestion: null, note: 'Fill in the event yourself' });
  assert.equal(await eventCount(), before);
});

test('a suggestion from the model comes back for the form to show', async () => {
  await start({ async generate() { return '{"title":"Chess night","place":"Room 1234","capacity":12}'; } });
  const { cookie } = await signIn(app.url);
  const res = await ask(cookie, 'Chess night in Room 1234, 12 places');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { suggestion: { title: 'Chess night', place: 'Room 1234', capacity: 12 }, note: null });
});

test('the suggestion answers 401 without a session, 403 to a member and 422 to an empty text', async () => {
  await start(failing);
  assert.equal((await ask(undefined, 'anything')).status, 401);

  const { cookie } = await signIn(app.url);
  assert.equal((await ask(cookie, '   ')).status, 422);

  const hash = (await app.db.one('SELECT password_hash FROM users WHERE id = 1')).password_hash;
  (await app.db.query("INSERT INTO users (id, email, password_hash, name) VALUES (3, 'member@example.com', $1, 'Member')", [hash]));
  const member = (await signIn(app.url, 'member@example.com')).cookie;
  assert.equal((await ask(member, 'anything')).status, 403);
});
