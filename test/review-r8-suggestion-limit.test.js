// Exercise 5, review R8 (Radostin): an organizer could ask the model for suggestions without any
// limit, and the free Gemini quota is shared. Each organizer gets 20 model calls per hour; the
// 21st is refused before the model is called.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');
const { createAnnouncementService } = require('../src/services/announcement');
const { openTestDatabase, signIn } = require('./helpers');

const MARIA = 1; // organises Chess Club
const GEORGI = 2; // organises Robotics Club
const POST = 'Chess club: Rapid night on 20 January at 19:00 in Room 1234, 12 places.';
const LIMITED = 'You have asked for 20 suggestions in the last hour. Fill in the event yourself or try again later.';

const countingClient = () => {
  const calls = [];
  return { calls, async generate() { calls.push(1); return null; } };
};

test('R8 the 21st suggestion within an hour is refused before the model is called; other organizers and the next hour are not affected', async () => {
  const db = await openTestDatabase();
  let t = new Date('2027-01-10T12:00:00Z').getTime();
  const client = countingClient();
  const service = createAnnouncementService(db, { client, now: () => new Date(t), timeoutMs: 20, log: () => {} });
  for (let i = 0; i < 20; i += 1) {
    await service.suggestEvent(MARIA, POST);
    t += 60 * 1000;
  }
  await assert.rejects(service.suggestEvent(MARIA, POST), { code: 'too_many_requests', message: LIMITED });
  assert.equal(client.calls.length, 20, 'the refused request never reached the model');
  await service.suggestEvent(GEORGI, POST);
  assert.equal(client.calls.length, 21);
  t += 60 * 60 * 1000;
  await service.suggestEvent(MARIA, POST);
  assert.equal(client.calls.length, 22);
});

test('R8 POST /api/events/suggestion answers 429 with the reason after 20 requests in an hour', async () => {
  const db = await openTestDatabase();
  const server = createApp({ db, modelClient: countingClient() }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  try {
    const { cookie } = await signIn(url);
    const ask = () => fetch(`${url}/api/events/suggestion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie },
      body: JSON.stringify({ text: POST }),
    });
    for (let i = 0; i < 20; i += 1) assert.equal((await ask()).status, 200);
    const res = await ask();
    assert.equal(res.status, 429);
    assert.deepEqual(await res.json(), { error: LIMITED });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
