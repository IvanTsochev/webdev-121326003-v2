const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, signIn } = require('./helpers');

let app;
let cookie;
test.beforeEach(async () => {
  app = await startApp();
  ({ cookie } = await signIn(app.url));
});
test.afterEach(async () => { await app.close(); });

async function listEvents() {
  const res = await fetch(`${app.url}/api/events`, { headers: { cookie } });
  assert.equal(res.status, 200);
  return { res, events: (await res.json()).events };
}

test('AC-10 the events API refuses a visitor without a session with 401', async () => {
  const res = await fetch(`${app.url}/api/events`);
  assert.equal(res.status, 401);
  assert.deepEqual(await res.json(), { error: 'Sign in to continue.' });
});

test('AC-12 after signing in with a seeded account, /events lists the seeded upcoming events with club, title, date and free places', async () => {
  const page = await fetch(`${app.url}/events`, { headers: { cookie } });
  assert.equal(page.status, 200);
  assert.match(await page.text(), /<script src="\/events\.js"/);

  const { events } = await listEvents();
  assert.deepEqual(
    events.map((e) => [e.club.name, e.title, e.freePlaces]),
    [
      ['Chess Club', 'Blitz tournament', 14],
      ['Robotics Club', 'Line-follower workshop', 7],
      ['Hiking Club', 'Vitosha day hike', 20],
      ['Chess Club', 'Endgame study evening', 1],
    ],
  );
  for (const e of events) {
    assert.ok(!Number.isNaN(Date.parse(e.startsAt)), `${e.title} has a real date`);
  }
});

test('AC-12 the free places are the limit minus the rows in registrations', async () => {
  app.db.prepare('INSERT INTO registrations (event_id, user_id) VALUES (3, 1)').run();
  const { events } = await listEvents();
  assert.equal(events.find((e) => e.id === 3).freePlaces, 19);
});

test('AC-13 an event whose date is in the past is not shown on /events', async () => {
  const past = app.db.prepare("SELECT id, title FROM events WHERE starts_at < strftime('%Y-%m-%dT%H:%M:%SZ', 'now')").all();
  assert.equal(past.length, 1, 'the seed has one past event');
  const { events } = await listEvents();
  assert.ok(!events.some((e) => e.id === past[0].id), `${past[0].title} is not listed`);
});

test('AC-14 deleting one event row in the database and reloading /events removes that event', async () => {
  const before = await listEvents();
  assert.ok(before.events.some((e) => e.id === 3));
  assert.equal(before.res.headers.get('cache-control'), 'no-store');

  app.db.prepare('DELETE FROM events WHERE id = 3').run();

  const after = await listEvents();
  assert.ok(!after.events.some((e) => e.id === 3));
  assert.equal(after.events.length, before.events.length - 1);
});
