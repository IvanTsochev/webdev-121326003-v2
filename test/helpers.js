// Starts the app on a free port over a fresh in-memory database.
const { openDatabase } = require('../src/data/db');
const { createApp } = require('../src/app');

const DEMO_PASSWORD = 'club-demo-2026';

async function startApp({ now } = {}) {
  const db = openDatabase(':memory:');
  const server = createApp({ db, now }).listen(0);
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

module.exports = { startApp, signIn, DEMO_PASSWORD };
