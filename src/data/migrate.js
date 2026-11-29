// `npm run db:migrate`: creates data/club-organiser.db if needed and applies new migrations.
const { openDatabase } = require('./db');

const db = openDatabase();
console.log(db.applied.length ? `Applied: ${db.applied.join(', ')}` : 'Nothing to apply: the database is up to date.');
db.close();
