// Builds the Express app around a database. Tests pass their own database and clock.
const express = require('express');
const { createAuthService } = require('./services/auth');
const { createEventsService } = require('./services/events');
const { createRegistrationsService } = require('./services/registrations');
const { createOrganizerService } = require('./services/organizer');
const { createAnnouncementService, createGeminiClient } = require('./services/announcement');
const { loadUser } = require('./routes/session');
const { authRoutes } = require('./routes/auth');
const { eventRoutes } = require('./routes/events');
const { registrationRoutes } = require('./routes/registrations');
const { organizerRoutes } = require('./routes/organizer');
const { suggestionRoutes } = require('./routes/suggestion');
const { pageRoutes, PUBLIC } = require('./routes/pages');

// The model client from the environment: null without GEMINI_API_KEY, and the app still works.
function modelClientFromEnv() {
  return createGeminiClient({
    apiKey: process.env.GEMINI_API_KEY,
    model: process.env.MODEL_NAME || 'gemini-2.5-flash',
    fetchFn: globalThis.fetch,
  });
}

function createApp({ db, now, modelClient = modelClientFromEnv() } = {}) {
  const auth = createAuthService(db, { now });
  const eventsService = createEventsService(db, { now });
  const registrationsService = createRegistrationsService(db, { now });
  const organizerService = createOrganizerService(db, { now });
  const announcementService = createAnnouncementService(db, { client: modelClient, now });
  const app = express();
  app.disable('x-powered-by');
  // Codespaces and Render sit behind a proxy that terminates https.
  app.set('trust proxy', 1);

  // Scripts and styles only; pages go through pageRoutes and their guards.
  app.use((req, res, next) => (/\.html?$/i.test(req.path) ? res.status(404).end() : next()));
  app.use(express.static(PUBLIC, { index: false }));

  app.use(loadUser(auth));
  app.use(authRoutes(auth));
  app.use(eventRoutes(eventsService));
  app.use(registrationRoutes(registrationsService));
  app.use(organizerRoutes(organizerService));
  app.use(suggestionRoutes(announcementService));
  app.use(pageRoutes());

  app.use('/api', (req, res) => res.status(404).json({ error: 'There is nothing at this address.' }));

  // Anything unexpected: a readable sentence, never a stack trace.
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'The request could not be read. Check what was sent and try again.' });
    }
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again in a moment.' });
  });

  return app;
}

module.exports = { createApp };
