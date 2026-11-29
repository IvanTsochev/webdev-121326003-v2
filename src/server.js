// `npm start`: opens the database (applying new migrations) and serves the app.
const { openDatabase } = require('./data/db');
const { createApp } = require('./app');

const port = Number(process.env.PORT) || 3000;
const db = openDatabase();
createApp({ db }).listen(port, () => {
  console.log(`Club Organiser on http://localhost:${port}`);
});
