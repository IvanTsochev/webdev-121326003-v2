// `npm run db:migrate`: applies the migrations that have not run yet to the database in DATABASE_URL,
// then secures the demo accounts the way `npm start` does (review R1).
const { openDatabase } = require('./db');
const { loadConfig } = require('../config');
const { prepareDatabase } = require('../startup');

async function main() {
  const config = loadConfig(process.env);
  const db = openDatabase(config.databaseUrl);
  try {
    const { applied, demo } = await prepareDatabase(db, config);
    console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Nothing to apply: the database is up to date.');
    console.log(`Demo accounts: ${demo}.`);
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
