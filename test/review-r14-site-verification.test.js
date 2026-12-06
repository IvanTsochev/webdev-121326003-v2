// Exercise 5, review R14 (Radostin): Google Safe Browsing marks the live site as unsafe, so Chrome
// blocks the Google sign-in. Only the site's owner can ask Google to look again, in Search Console,
// and Search Console first asks for a file it names (e.g. google1a2b3c4d.html) at the site's root.
// The app serves that one file when GOOGLE_SITE_VERIFICATION names it; every other .html stays 404.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');
const { loadConfig } = require('../src/config');
const { openTestDatabase } = require('./helpers');

const DB = 'postgresql://user:password@localhost/club';
const FILE = 'google1a2b3c4d5e6f7a8b.html';

async function serve(config) {
  const db = await openTestDatabase();
  const server = createApp({ db, config, modelClient: null }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) };
}

test('R14 with GOOGLE_SITE_VERIFICATION the app serves exactly that file with the line Search Console expects', async () => {
  const app = await serve(loadConfig({ DATABASE_URL: DB, GOOGLE_SITE_VERIFICATION: FILE }));
  try {
    const res = await fetch(`${app.url}/${FILE}`);
    assert.equal(res.status, 200);
    assert.equal(await res.text(), `google-site-verification: ${FILE}`);
    assert.equal((await fetch(`${app.url}/google00000000.html`)).status, 404);
    assert.equal((await fetch(`${app.url}/events.html`)).status, 404);
  } finally {
    await app.close();
  }
});

test('R14 without it the file is 404, and a value that is not a Search Console file name stops the start', async () => {
  const app = await serve(loadConfig({ DATABASE_URL: DB }));
  try {
    assert.equal((await fetch(`${app.url}/${FILE}`)).status, 404);
  } finally {
    await app.close();
  }
  assert.throws(() => loadConfig({ DATABASE_URL: DB, GOOGLE_SITE_VERIFICATION: '../etc/passwd' }),
    { message: 'GOOGLE_SITE_VERIFICATION must look like google1a2b3c4d.html: see .env.example' });
});
