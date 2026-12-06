// Exercise 5, review R1 (Radostin): Maria and Georgi organise clubs, and the seed gives them a
// password that README.md printed and git keeps forever. A running server must not accept it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { openTestDatabase, DEMO_PASSWORD } = require('./helpers');
const { createAuthService } = require('../src/services/auth');
const { loadConfig } = require('../src/config');
const { prepareDatabase } = require('../src/startup');

const DB = 'postgresql://user:password@localhost/club';
const DEMO = ['maria@example.com', 'georgi@example.com'];
const PRIVATE = 'a-private-demo-password-42';

test('R1 without DEMO_PASSWORD the start-up locks both demo organizers against the published password', async () => {
  const db = await openTestDatabase();
  const result = await prepareDatabase(db, loadConfig({ DATABASE_URL: DB }));
  assert.match(result.demo, /locked/);
  const auth = createAuthService(db);
  for (const email of DEMO) {
    await assert.rejects(auth.login(email, DEMO_PASSWORD), { code: 'wrong_credentials' });
  }
});

test('R1 with DEMO_PASSWORD only that password signs in as a demo organizer', async () => {
  const db = await openTestDatabase();
  await prepareDatabase(db, loadConfig({ DATABASE_URL: DB, DEMO_PASSWORD: PRIVATE }));
  const auth = createAuthService(db);
  for (const email of DEMO) {
    await assert.rejects(auth.login(email, DEMO_PASSWORD), { code: 'wrong_credentials' });
    assert.equal((await auth.login(email, PRIVATE)).user.email, email);
  }
});

test('R1 DEMO_PASSWORD is read from the environment, and a short one is refused at start-up', () => {
  assert.equal(loadConfig({ DATABASE_URL: DB, DEMO_PASSWORD: `  ${PRIVATE} ` }).demoPassword, PRIVATE);
  assert.throws(() => loadConfig({ DATABASE_URL: DB, DEMO_PASSWORD: 'short' }),
    { message: 'DEMO_PASSWORD is shorter than 12 characters: see .env.example' });
  assert.throws(() => loadConfig({ DATABASE_URL: DB, DEMO_PASSWORD }),
    { message: 'DEMO_PASSWORD is the password published in git: choose your own, see .env.example' });
});

test('R1 README.md no longer prints the demo password', () => {
  const readme = readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
  assert.ok(!readme.includes(DEMO_PASSWORD), 'README.md still contains the demo password');
});
