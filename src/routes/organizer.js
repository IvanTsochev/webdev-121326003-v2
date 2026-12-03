// The organizer's API. Each handler reads the request, calls the organizer service and turns
// the result or its ServiceError into a status code. Who may do what is decided in the service.
const express = require('express');
const { requireApiUser } = require('./session');
const { sendServiceError } = require('./service-errors');

function organizerRoutes(organizer) {
  const router = express.Router();

  router.get('/api/me/clubs', requireApiUser, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ clubs: await organizer.clubsOf(req.user.id) });
  });

  router.post('/api/events', requireApiUser, express.json(), async (req, res, next) => {
    try {
      res.status(201).json({ event: await organizer.createEvent(req.user.id, req.body) });
    } catch (err) {
      sendServiceError(err, res, next);
    }
  });

  router.patch('/api/events/:id', requireApiUser, express.json(), async (req, res, next) => {
    try {
      res.json({ event: await organizer.updateEvent(req.user.id, Number(req.params.id), req.body) });
    } catch (err) {
      sendServiceError(err, res, next);
    }
  });

  router.get('/api/events/:id/registrations', requireApiUser, async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store');
      res.json({ registrations: await organizer.listRegistrations(req.user.id, Number(req.params.id)) });
    } catch (err) {
      sendServiceError(err, res, next);
    }
  });

  return router;
}

module.exports = { organizerRoutes };
