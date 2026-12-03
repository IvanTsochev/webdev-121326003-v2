// Exercise 4: the organizer screens are served behind the same guard as the other pages.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, signIn } = require('./helpers');

let app;
test.beforeEach(async () => { app = await startApp(); });
test.afterEach(async () => { await app.close(); });

const PAGES = ['/events/4', '/organizer/events/new', '/organizer/events/4/edit'];

test('the event page and the event form send a visitor without a session to /login', async () => {
  for (const path of PAGES) {
    const res = await fetch(`${app.url}${path}`, { redirect: 'manual' });
    assert.equal(res.status, 302, path);
    assert.equal(res.headers.get('location'), '/login', path);
  }
});

test('a signed-in user gets the event page and the event form, each with its own title', async () => {
  const { cookie } = await signIn(app.url);
  const titles = [];
  for (const path of PAGES) {
    const res = await fetch(`${app.url}${path}`, { headers: { cookie } });
    assert.equal(res.status, 200, path);
    titles.push(/<title>(.*)<\/title>/.exec(await res.text())[1]);
  }
  assert.deepEqual(titles, ['Event · Club Organiser', 'New event · Club Organiser', 'New event · Club Organiser']);
});

test('the login page offers "Sign in with Google"', async () => {
  const html = await (await fetch(`${app.url}/login`)).text();
  assert.match(html, /<a id="google-sign-in"[^>]*href="\/api\/auth\/google\/start"[^>]*>Sign in with Google<\/a>/);
});
