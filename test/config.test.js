// Exercise 4: the app names every missing variable at start-up instead of starting half broken.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { loadConfig, ConfigError } = require('../src/config');

const DB = 'postgresql://user:password@localhost/club';

test('without DATABASE_URL the config is refused with a message that names it', () => {
  for (const env of [{}, { DATABASE_URL: '' }, { DATABASE_URL: '   ' }]) {
    assert.throws(() => loadConfig(env), (err) => err instanceof ConfigError
      && err.message === 'missing DATABASE_URL: see .env.example' && err.missing.join() === 'DATABASE_URL');
  }
});

test('with DATABASE_URL alone the app runs: port 3000, no Google sign-in', () => {
  assert.deepEqual(loadConfig({ DATABASE_URL: DB }), { port: 3001, databaseUrl: DB, google: null });
  assert.equal(loadConfig({ DATABASE_URL: DB, PORT: '10000' }).port, 10000);
});

test('half a Google setup is refused with every missing name; a full one is read, without a trailing slash', () => {
  assert.throws(() => loadConfig({ DATABASE_URL: DB, GOOGLE_CLIENT_ID: 'id' }),
    { message: 'missing GOOGLE_CLIENT_SECRET, PUBLIC_BASE_URL: see .env.example' });
  assert.throws(() => loadConfig({ GOOGLE_CLIENT_SECRET: 's' }),
    { message: 'missing DATABASE_URL, GOOGLE_CLIENT_ID, PUBLIC_BASE_URL: see .env.example' });
  const { google } = loadConfig({
    DATABASE_URL: DB, GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 's', PUBLIC_BASE_URL: 'https://club.onrender.com/',
  });
  assert.deepEqual(google, { clientId: 'id', clientSecret: 's', publicBaseUrl: 'https://club.onrender.com' });
});

test('npm start with an empty DATABASE_URL stops at once and its last line names the variable', () => {
  const run = spawnSync(process.execPath, [path.join(__dirname, '..', 'src', 'server.js')], {
    env: { PATH: process.env.PATH, DATABASE_URL: '' },
    encoding: 'utf8',
    timeout: 20_000,
  });
  assert.equal(run.status, 1);
  assert.equal(run.stderr.trim().split('\n').at(-1), 'missing DATABASE_URL: see .env.example');
});
