// Test databases and a running app. Every test gets its own Postgres: PGlite, which runs inside
// this process, so no test ever reaches the real database in DATABASE_URL.
const { after, afterEach } = require('node:test');
const { PGlite } = require('@electric-sql/pglite');
const { fromPglite, migrate } = require('../src/data/db');
const { createApp } = require('../src/app');

const DEMO_PASSWORD = 'club-demo-2026';

// One copy with every migration and the seed rows, made once per test file, and a clone of it
// for each test: every test starts from the same rows, and none sees another's changes.
let template;
const opened = [];

async function openTestDatabase() {
  template ??= (async () => {
    const pglite = new PGlite();
    const applied = await migrate(fromPglite(pglite));
    return { pglite, applied };
  })();
  const { pglite, applied } = await template;
  const db = fromPglite(await pglite.clone());
  db.applied = applied;
  opened.push(db);
  return db;
}

// Each test's database closes when the test is done: an open one holds its memory and keeps
// the test process alive. The template closes when the file is done.
afterEach(async () => {
  await Promise.all(opened.splice(0).map((db) => db.close()));
});
after(async () => {
  if (template) await (await template).pglite.close();
});

async function startApp({ now, ...options } = {}) {
  const db = await openTestDatabase();
  const server = createApp({ db, now, ...options }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  const close = () => new Promise((resolve) => server.close(resolve));
  return { db, url, close };
}

async function signIn(url, email = 'maria@example.com', password = DEMO_PASSWORD) {
  const res = await fetch(`${url}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0];
  return { res, cookie };
}

module.exports = { startApp, signIn, openTestDatabase, DEMO_PASSWORD };
