// The MCP tool list_registrations over an in-memory database, with real session tokens.
const test = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../src/data/db');
const { createAuthService } = require('../src/services/auth');
const { createEventsService } = require('../src/services/events');
const { createRegistrationsService } = require('../src/services/registrations');
const { createOrganizerService } = require('../src/services/organizer');
const { createHandler, tools } = require('../mcp-server/server');
const { DEMO_PASSWORD } = require('./helpers');

async function setUp(email) {
  const db = openDatabase(':memory:');
  const auth = createAuthService(db);
  const { token } = await auth.login(email, DEMO_PASSWORD);
  const services = {
    events: createEventsService(db),
    registrations: createRegistrationsService(db),
    organizer: createOrganizerService(db),
  };
  const handle = createHandler({ services, currentUser: () => auth.userForSession(token), log: () => {} });
  const call = (name, args = {}) => handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
  return { services, call };
}

test('AC-6 list_registrations calls the same service function as the route: the organizer gets the names, a member gets isError', async (t) => {
  const maria = await setUp('maria@example.com'); // organises Chess Club, event 1
  const list = t.mock.method(maria.services.organizer, 'listRegistrations');
  const ok = maria.call('list_registrations', { id: 1 });
  assert.equal(ok.result.isError, false);
  assert.equal(ok.result.content[0].text, 'Georgi Ivanov\nMaria Petrova');
  assert.deepEqual(list.mock.calls[0].arguments, [1, 1], 'as Maria (user 1), for event 1');

  const georgi = await setUp('georgi@example.com');
  const refused = georgi.call('list_registrations', { id: 1 });
  assert.equal(refused.result.isError, true);
  assert.equal(refused.result.content[0].text, 'You can only see sign-ups of a club you organise.');
});

test('list_registrations says so when nobody has signed up, and needs a whole-number id', async () => {
  const { call } = await setUp('georgi@example.com');
  // Event 5 is Robotics, Georgi's club, and nobody signed up for it.
  assert.equal(call('list_registrations', { id: 5 }).result.content[0].text, 'Nobody has signed up for this event yet.');
  assert.equal(call('list_registrations', { id: 'five' }).result.isError, true);
});

test('list_registrations is offered with a real description and an id input', () => {
  const tool = tools.find((t) => t.name === 'list_registrations');
  assert.ok(tool.description.length >= 20);
  assert.deepEqual(tool.inputSchema.required, ['id']);
});
