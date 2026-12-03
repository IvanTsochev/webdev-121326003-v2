// GET /api/events: the upcoming events, and GET /api/events/:id: one event, for a signed-in user only.
const express = require('express');
const { requireApiUser } = require('./session');
const { sendServiceError } = require('./service-errors');

function eventRoutes(eventsService) {
  const router = express.Router();

  router.get('/api/events', requireApiUser, async (req, res) => {
    // Read from the database on every request, and never from a cache.
    res.set('Cache-Control', 'no-store');
    res.json({ events: await eventsService.listUpcoming() });
  });

  router.get('/api/events/:id', requireApiUser, async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store');
      res.json({ event: await eventsService.getEvent(Number(req.params.id)) });
    } catch (err) {
      sendServiceError(err, res, next);
    }
  });

  return router;
}

module.exports = { eventRoutes };
