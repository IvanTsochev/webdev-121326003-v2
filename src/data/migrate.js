// `npm run db:migrate`: applies the migrations that have not run yet to the database in DATABASE_URL.
const { openDatabase, migrate } = require('./db');
const { loadConfig } = require('../config');

async function main() {
  const db = openDatabase(loadConfig(process.env).databaseUrl);
  try {
    const applied = await migrate(db);
    console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Nothing to apply: the database is up to date.');
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
