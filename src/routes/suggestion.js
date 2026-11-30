// POST /api/events/suggestion: an organizer's announcement text in, a suggestion for the event
// form out. The handler only calls the service; the model, its timeout and its fallback live there.
const express = require('express');
const { requireApiUser } = require('./session');
const { sendServiceError } = require('./service-errors');

function suggestionRoutes(announcements) {
  const router = express.Router();

  router.post('/api/events/suggestion', requireApiUser, express.json(), async (req, res, next) => {
    try {
      res.json(await announcements.suggestEvent(req.user.id, req.body?.text));
    } catch (err) {
      sendServiceError(err, res, next);
    }
  });

  return router;
}

module.exports = { suggestionRoutes };
