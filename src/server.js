// `npm start`: checks the environment, brings the database up to date and serves the app.
const { loadConfig, ConfigError } = require('./config');
const { openDatabase, migrate } = require('./data/db');
const { createApp } = require('./app');

const RETRY_MS = 30_000;

function readConfig() {
  try {
    return loadConfig(process.env);
  } catch (err) {
    if (!(err instanceof ConfigError)) throw err;
    // Stop here with one clear line, instead of starting half broken.
    console.error(err.message);
    process.exit(1);
  }
}

// Applies new migrations. When the database does not answer, the app still starts, /health says
// 503, and the migrations are tried again until they run.
async function migrateUntilDone(db) {
  try {
    const applied = await migrate(db);
    console.log(applied.length ? `Migrations applied: ${applied.join(', ')}` : 'The database is up to date.');
  } catch (err) {
    console.error(`database: migrations not applied (${err.message}); trying again in ${RETRY_MS / 1000} s`);
    setTimeout(() => migrateUntilDone(db), RETRY_MS);
  }
}

async function main() {
  const config = readConfig();
  const db = openDatabase(config.databaseUrl);
  await migrateUntilDone(db);
  const server = createApp({ db, config }).listen(config.port, () => {
    console.log(`Club Organiser listening on port ${config.port}`);
  });
  // Render stops the old container with SIGTERM on every deploy: finish the requests in flight first.
  process.on('SIGTERM', () => server.close(() => db.close().finally(() => process.exit(0))));
}

main();
