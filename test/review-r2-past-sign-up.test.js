// Exercise 5, review R2 (Radostin): event 5 in the seed started ten days ago, yet a member could
// still sign up for it, over HTTP and over the MCP tool. The rule "only events that have not started"
// lived only in the SQL of the list, so it now belongs to the service that both doors call.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, signIn, openTestDatabase, DEMO_PASSWORD } = require('./helpers');
const { createAuthService } = require('../src/services/auth');
const { createEventsService } = require('../src/services/events');
const { createRegistrationsService } = require('../src/services/registrations');
const { createHandler } = require('../mcp-server/server');

const PAST_EVENT = 5; // "Last month's robot demo", ten days before the seed ran
const STARTED = 'This event has already started.';
const rows = async (db, eventId) => (await db.one('SELECT COUNT(*)::int AS n FROM registrations WHERE event_id = $1', [eventId])).n;

test('R2 the service refuses a sign-up for an event that has already started, and adds no row', async () => {
  const db = await openTestDatabase();
  await assert.rejects(createRegistrationsService(db).signUp(2, PAST_EVENT), { code: 'event_started', message: STARTED });
  assert.equal(await rows(db, PAST_EVENT), 0);
});

test('R2 POST /api/events/5/registrations is 409 with the reason, and the event keeps no sign-up', async () => {
  const app = await startApp();
  try {
    const { cookie } = await signIn(app.url, 'georgi@example.com');
    const res = await fetch(`${app.url}/api/events/${PAST_EVENT}/registrations`, { method: 'POST', headers: { cookie } });
    assert.equal(res.status, 409);
    assert.deepEqual(await res.json(), { error: STARTED });
    assert.equal(await rows(app.db, PAST_EVENT), 0);
  } finally {
    await app.close();
  }
});

test('R2 the MCP tool sign_up_for_event gets the same refusal as a tool result with isError', async () => {
  const db = await openTestDatabase();
  const auth = createAuthService(db);
  const { token } = await auth.login('georgi@example.com', DEMO_PASSWORD);
  const services = { events: createEventsService(db), registrations: createRegistrationsService(db) };
  const handle = createHandler({ services, currentUser: () => auth.userForSession(token), log: () => {} });
  const reply = await handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'sign_up_for_event', arguments: { id: PAST_EVENT } } });
  assert.equal(reply.result.isError, true);
  assert.equal(reply.result.content[0].text, STARTED);
  assert.equal(await rows(db, PAST_EVENT), 0);
});
