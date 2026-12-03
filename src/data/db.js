// The one place that opens the database and applies the numbered migrations.
//
// The app runs on Postgres: Neon in production, reached through `pg` and DATABASE_URL.
// The tests run the same SQL on PGlite, a Postgres that runs inside Node, so they never
// touch the real database.
//
// The rest of src/data/ sees only a small handle:
//   query(sql, params) → the rows        one(sql, params) → the first row, or undefined
//   exec(sql)          → runs one or more statements without parameters (migrations)
//   transaction(fn)    → runs fn(handle) between BEGIN and COMMIT on one connection;
//                        an error inside rolls everything back and is thrown again
//   close()
const fs = require('node:fs');
const path = require('node:path');

const MIGRATIONS_DIR = path.join(__dirname, '..', '..', 'migrations');
// Any number, as long as nothing else in the database takes the same advisory lock.
const MIGRATION_LOCK = 4_202_612;
// The largest value an INTEGER column holds.
const MAX_ID = 2_147_483_647;

// True for a value that can be the id of a row. Anything else finds nothing, instead of
// reaching Postgres and failing there ("invalid input syntax for type integer").
const isId = (value) => Number.isInteger(value) && value > 0 && value <= MAX_ID;

// `run(sql, params)` answers like pg: { rows }.
function handleFor(run, execute) {
  const handle = {
    async query(sql, params = []) {
      return (await run(sql, params)).rows;
    },
    async one(sql, params = []) {
      return (await run(sql, params)).rows[0];
    },
    async exec(sql) {
      await execute(sql);
    },
    // Already inside a transaction: the inner work joins it.
    transaction: (fn) => fn(handle),
  };
  return handle;
}

// A pg Pool (production). A transaction needs one connection for BEGIN, the work and COMMIT.
function fromPool(pool) {
  const handle = handleFor((sql, params) => pool.query(sql, params), (sql) => pool.query(sql));
  handle.transaction = async (fn) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(handleFor((sql, params) => client.query(sql, params), (sql) => client.query(sql)));
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  };
  handle.close = () => pool.end();
  return handle;
}

// A PGlite instance (tests). PGlite runs its own transaction() with BEGIN, COMMIT and ROLLBACK.
function fromPglite(pglite) {
  const handle = handleFor((sql, params) => pglite.query(sql, params), (sql) => pglite.exec(sql));
  handle.transaction = (fn) => pglite.transaction((tx) => fn(handleFor((sql, params) => tx.query(sql, params), (sql) => tx.exec(sql))));
  handle.close = () => pglite.close();
  // Whether a transaction is still open; the tests check that a failure leaves none behind.
  Object.defineProperty(handle, 'isTransaction', { get: () => pglite.isInTransaction() });
  return handle;
}

// Opens a pool to DATABASE_URL. It connects on the first query, so this never fails by itself.
function openDatabase(url = process.env.DATABASE_URL) {
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30_000 });
  // Without this, a dropped connection (Neon suspends an idle database) crashes the whole app.
  pool.on('error', (err) => console.error(`database: ${err.message}`));
  return fromPool(pool);
}

// Runs every migration file that has not run yet, each in its own transaction, in name order.
// The advisory lock makes two processes that start at the same moment take turns.
async function migrate(db) {
  const files = fs.readdirSync(MIGRATIONS_DIR).filter((name) => /^\d+_.*\.sql$/.test(name)).sort();
  const applied = [];
  for (const name of files) {
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, name), 'utf8');
    const ran = await db.transaction(async (tx) => {
      await tx.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK]);
      await tx.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
        name       TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);
      if (await tx.one('SELECT 1 FROM schema_migrations WHERE name = $1', [name])) return false;
      try {
        await tx.exec(sql);
      } catch (err) {
        throw new Error(`Migration ${name} failed: ${err.message}`);
      }
      await tx.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
      return true;
    });
    if (ran) applied.push(name);
  }
  return applied;
}

// Why a database call failed, in a few words. A refused connection to a name with two addresses
// (localhost: IPv4 and IPv6) is an AggregateError with an empty message and only a code.
const reasonOf = (err) => err?.message || err?.code || String(err);

// One cheap query, for /health: resolves when the database answers.
async function ping(db) {
  await db.one('SELECT 1 AS ok');
}

module.exports = { openDatabase, fromPool, fromPglite, migrate, ping, isId, reasonOf };
