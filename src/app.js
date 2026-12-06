// Builds the Express app around a database. Tests pass their own database and clock.
const express = require('express');
const { createAuthService } = require('./services/auth');
const { createEventsService } = require('./services/events');
const { createRegistrationsService } = require('./services/registrations');
const { createOrganizerService } = require('./services/organizer');
const { createAnnouncementService, modelClientFromEnv } = require('./services/announcement');
const { loadUser } = require('./routes/session');
const { authRoutes } = require('./routes/auth');
const { eventRoutes } = require('./routes/events');
const { registrationRoutes } = require('./routes/registrations');
const { organizerRoutes } = require('./routes/organizer');
const { suggestionRoutes } = require('./routes/suggestion');
const { createGoogleSignIn } = require('./services/google-signin');
const { googleRoutes } = require('./routes/google');
const { pageRoutes, messagePage, PUBLIC } = require('./routes/pages');
const { ping, reasonOf } = require('./data/db');

// The answer to a request nobody could serve, as JSON for the API and curl, and as a small page
// for a browser. Never a stack trace.
function sendProblem(req, res, status, message) {
  res.status(status);
  const wantsPage = !req.path.startsWith('/api') && req.accepts(['json', 'html']) === 'html';
  if (wantsPage) return res.type('html').send(messagePage(message));
  res.json({ error: message });
}

const NOT_FOUND = 'There is nothing at this address.';
const UNREADABLE = 'The request could not be read. Check what was sent and try again.';
const WENT_WRONG = 'Something went wrong on our side. Try again in a moment.';

// `config` comes from src/config.js. Tests pass their own database, clock, model client and Google client.
function createApp({
  db,
  now,
  config = {},
  modelClient = modelClientFromEnv(process.env, globalThis.fetch),
  googleSignIn = config.google ? createGoogleSignIn(config.google) : null,
  log = (line) => console.error(line),
} = {}) {
  const auth = createAuthService(db, { now });
  const eventsService = createEventsService(db, { now });
  const registrationsService = createRegistrationsService(db, { now });
  const organizerService = createOrganizerService(db, { now });
  const announcementService = createAnnouncementService(db, { client: modelClient, now });
  const app = express();
  app.disable('x-powered-by');
  // Review R10: no other site may show these pages inside an <iframe> (clickjacking), and the
  // browser must not guess a content type. First of all, so /health and the 404 say it too.
  app.use((req, res, next) => {
    res.set({
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff',
    });
    next();
  });
  // Codespaces and Render sit behind a proxy that terminates https.
  app.set('trust proxy', 1);

  // 200 when the app and the database answer, 503 when the database does not. Before the
  // session lookup, so it needs nothing but one cheap query.
  app.get('/health', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      await ping(db);
      res.json({ status: 'ok', db: 'ok' });
    } catch (err) {
      log(`health: the database did not answer: ${reasonOf(err)}`);
      res.status(503).json({ status: 'error', db: 'down' });
    }
  });

  // Review R14: Google Search Console proves who owns the site with one file it names. Only that
  // name, which src/config.js has checked; every other .html stays 404 below.
  if (config.googleSiteVerification) {
    const file = config.googleSiteVerification;
    app.get(`/${file}`, (req, res) => res.type('html').send(`google-site-verification: ${file}`));
  }

  // Scripts and styles only; pages go through pageRoutes and their guards.
  app.use((req, res, next) => (/\.html?$/i.test(req.path) ? sendProblem(req, res, 404, NOT_FOUND) : next()));
  app.use(express.static(PUBLIC, { index: false }));

  app.use(loadUser(auth));
  app.use(authRoutes(auth));
  app.use(googleRoutes(auth, googleSignIn, { log }));
  app.use(eventRoutes(eventsService));
  app.use(registrationRoutes(registrationsService));
  app.use(organizerRoutes(organizerService));
  app.use(suggestionRoutes(announcementService));
  app.use(pageRoutes());

  // After every route: an address nobody serves.
  app.use((req, res) => sendProblem(req, res, 404, NOT_FOUND));

  // Anything that went wrong: the details go to the log, the user gets one sentence.
  app.use((err, req, res, next) => {
    const status = err.status ?? err.statusCode;
    if (Number.isInteger(status) && status >= 400 && status < 500) {
      // The request itself was wrong, for example broken JSON or a body that is too large.
      return sendProblem(req, res, status, err.type === 'entity.parse.failed' ? UNREADABLE : 'That request is not valid.');
    }
    log(err.stack ?? String(err));
    sendProblem(req, res, 500, WENT_WRONG);
  });

  return app;
}

module.exports = { createApp };
