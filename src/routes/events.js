// GET /api/events: the upcoming events, for a signed-in user only.
const express = require('express');
const { requireApiUser } = require('./session');

function eventRoutes(eventsService) {
  const router = express.Router();

  router.get('/api/events', requireApiUser, (req, res) => {
    // Read from the database on every request, and never from a cache.
    res.set('Cache-Control', 'no-store');
    res.json({ events: eventsService.listUpcoming() });
  });

  return router;
}

module.exports = { eventRoutes };
