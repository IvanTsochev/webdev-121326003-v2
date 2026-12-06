// The two demo accounts from migrations/002_seed.sql organise clubs (migrations/004). Their seed
// password was printed in README.md and stays in git history, so it must never work on a running
// server (review R1). On every start the server gives them the password in DEMO_PASSWORD or, without
// one, the hash '!', which no password matches. Signing in with Google is not affected.
const bcrypt = require('bcryptjs');
const users = require('../data/users');

const DEMO_EMAILS = ['maria@example.com', 'georgi@example.com'];

// Returns a short note for the start-up log. It never contains the password.
async function secureDemoAccounts(db, demoPassword) {
  if (demoPassword) {
    await users.setPasswordHash(db, DEMO_EMAILS, await bcrypt.hash(demoPassword, 10));
    return 'password from DEMO_PASSWORD';
  }
  await users.setPasswordHash(db, DEMO_EMAILS, '!');
  return 'password sign-in locked (no DEMO_PASSWORD)';
}

module.exports = { secureDemoAccounts, DEMO_EMAILS };
