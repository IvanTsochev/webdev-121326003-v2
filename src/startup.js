// What the server does to the database before it serves anything: apply new migrations, then make
// sure the demo accounts do not accept the password printed in git (review R1).
const { migrate } = require('./data/db');
const { secureDemoAccounts } = require('./services/demo-accounts');

async function prepareDatabase(db, config) {
  const applied = await migrate(db);
  const demo = await secureDemoAccounts(db, config.demoPassword);
  return { applied, demo };
}

module.exports = { prepareDatabase };
