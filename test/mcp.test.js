// The MCP server's message handler over a fresh in-memory database, with a real session token.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createAuthService } = require('../src/services/auth');
const { createEventsService } = require('../src/services/events');
const { createRegistrationsService } = require('../src/services/registrations');
const { createHandler, tools } = require('../mcp-server/server');
const { DEMO_PASSWORD, openTestDatabase } = require('./helpers');

// Signs Maria in, as a person would before copying the sid cookie into MCP_TOKEN.
async function setUp({ signedIn = true } = {}) {
  const db = await openTestDatabase();
  const auth = createAuthService(db);
  const token = signedIn ? (await auth.login('maria@example.com', DEMO_PASSWORD)).token : undefined;
  const services = { events: createEventsService(db), registrations: createRegistrationsService(db) };
  const logged = [];
  const handle = createHandler({ services, currentUser: () => auth.userForSession(token), log: (l) => logged.push(l) });
  let nextId = 1;
  const call = (name, args = {}) => handle({ jsonrpc: '2.0', id: nextId++, method: 'tools/call', params: { name, arguments: args } });
  return { db, services, call, logged };
}

const text = (reply) => reply.result.content[0].text;
const rows = async (db, eventId) => (await db.one('SELECT COUNT(*)::int AS n FROM registrations WHERE event_id = $1', [eventId])).n;

test('AC-22 sign_up_for_event calls the same service function as the route, and a full event is a tool result with isError and "This event is full"', async (t) => {
  const { db, services, call } = await setUp();
  // Event 4 has a limit of 2 and Georgi in one place; a third member takes the other.
  (await db.query("INSERT INTO users (id, email, password_hash, name) VALUES (3, 'third@example.com', 'x', 'Third')"));
  (await db.query('INSERT INTO registrations (event_id, user_id) VALUES (4, 3)'));
  const signUp = t.mock.method(services.registrations, 'signUp');

  const reply = await call('sign_up_for_event', { id: 4 });

  assert.equal(reply.error, undefined, 'a refusal is a tool result, not a protocol error');
  assert.equal(reply.result.isError, true);
  assert.equal(text(reply), 'This event is full');
  assert.equal(signUp.mock.callCount(), 1);
  assert.deepEqual(signUp.mock.calls[0].arguments, [1, 4], 'as Maria (user 1), for event 4');
  assert.equal(await rows(db, 4), 2, 'no row was added');
});

test('sign_up_for_event signs the user behind MCP_TOKEN up and adds a row', async () => {
  const { db, call } = await setUp();
  const reply = await call('sign_up_for_event', { id: 3 });
  assert.equal(reply.result.isError, false);
  assert.match(text(reply), /You are signed up for event #3\. 19 place\(s\) left\./);
  assert.equal((await db.one('SELECT COUNT(*)::int AS n FROM registrations WHERE event_id = 3 AND user_id = 1')).n, 1);
});

test('sign_up_for_event a second time is refused with "You are already signed up"', async () => {
  const { call } = await setUp();
  const reply = await call('sign_up_for_event', { id: 1 });
  assert.equal(reply.result.isError, true);
  assert.equal(text(reply), 'You are already signed up');
});

test('list_upcoming_events lists the upcoming events from the same service as GET /api/events', async () => {
  const { services, call } = await setUp();
  const reply = await call('list_upcoming_events');
  assert.equal(reply.result.isError, false);
  const lines = text(reply).split('\n');
  assert.equal(lines.length, (await services.events.listUpcoming()).length);
  assert.match(lines[0], /^#1 Blitz tournament \(Chess Club\): .* Sofia time \[.*Z\], Room 1234; 14 of 16 places free$/);
  assert.ok(!text(reply).includes('robot demo'), 'the past event is left out');
});

test('list_upcoming_events says so when there are none', async () => {
  const { db, call } = await setUp();
  await db.exec('DELETE FROM events');
  assert.equal(text((await call('list_upcoming_events'))), 'There are no upcoming events.');
});

test('find_event returns one event, and an unknown id is a tool error', async () => {
  const { call } = await setUp();
  const found = await call('find_event', { id: 4 });
  assert.equal(found.result.isError, false);
  assert.match(text(found), /^#4 Endgame study evening \(Chess Club\): .*Room 1234; 1 of 2 places free$/);

  const missing = await call('find_event', { id: 9999 });
  assert.equal(missing.result.isError, true);
  assert.equal(text(missing), 'There is no such event.');
});

test('a club tool without a whole-number id is a tool error that says what to send', async () => {
  const { call } = await setUp();
  for (const args of [{}, { id: 'three' }, { id: 1.5 }]) {
    const reply = await call('find_event', args);
    assert.equal(reply.result.isError, true);
    assert.match(text(reply), /whole number/);
  }
});

test('without a valid MCP_TOKEN every club tool answers isError and nothing is written', async () => {
  const { db, call } = await setUp({ signedIn: false });
  const before = (await db.one('SELECT COUNT(*)::int AS n FROM registrations')).n;
  for (const [name, args] of [['list_upcoming_events', {}], ['find_event', { id: 3 }], ['sign_up_for_event', { id: 3 }]]) {
    const reply = await call(name, args);
    assert.equal(reply.result.isError, true, name);
    assert.match(text(reply), /^Sign in first/, name);
  }
  assert.equal((await db.one('SELECT COUNT(*)::int AS n FROM registrations')).n, before);
});

test('without a database the club tools answer isError, and the lecture tools still work', async () => {
  const handle = createHandler({ services: null, currentUser: () => null });
  const call = (name, args = {}) => handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
  assert.equal((await call('list_upcoming_events')).result.isError, true);
  assert.equal((await call('find_lecture', { number: 5 })).result.isError, false);
});

test('an unexpected error is a tool error with a readable sentence, and the details go to the log', async (t) => {
  const { services, call, logged } = await setUp();
  t.mock.method(services.events, 'listUpcoming', () => { throw new Error('disk I/O error'); });
  const reply = await call('list_upcoming_events');
  assert.equal(reply.result.isError, true);
  assert.equal(text(reply), 'Something went wrong on the server. Try again in a moment.');
  assert.deepEqual(logged, ['tool list_upcoming_events failed: disk I/O error']);
});

test('find_lecture and list_clubs from Exercise 1 are still there and answer as before', async () => {
  const { call } = await setUp();
  const names = tools.map((tool) => tool.name);
  for (const name of ['find_lecture', 'list_clubs', 'list_upcoming_events', 'find_event', 'sign_up_for_event']) {
    assert.ok(names.includes(name), name);
  }
  assert.equal((await call('find_lecture', { number: 5 })).result.isError, false);
  assert.equal((await call('find_lecture', { number: 99 })).result.isError, true);
  assert.equal((await call('list_clubs')).result.isError, false);
  assert.equal((await call('no_such_tool')).error.code, -32602);
});
