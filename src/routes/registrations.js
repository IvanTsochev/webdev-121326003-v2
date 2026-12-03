// Sign-ups: read the request, call the service, turn the answer into a status code.
// The rules (full, already signed up, whose sign-up it is) live in the service.
const express = require('express');
const { requireApiUser } = require('./session');
const { sendServiceError } = require('./service-errors');

function registrationRoutes(registrationsService) {
  const router = express.Router();

  router.post('/api/events/:id/registrations', requireApiUser, async (req, res, next) => {
    try {
      const { registration, freePlaces } = await registrationsService.signUp(req.user.id, Number(req.params.id));
      res.status(201).json({ registration, freePlaces, message: 'You are signed up' });
    } catch (err) {
      sendServiceError(err, res, next);
    }
  });

  router.delete('/api/registrations/:id', requireApiUser, async (req, res, next) => {
    try {
      await registrationsService.cancel(req.user.id, Number(req.params.id));
      res.status(204).end();
    } catch (err) {
      sendServiceError(err, res, next);
    }
  });

  router.get('/api/my/registrations', requireApiUser, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ registrations: await registrationsService.listMine(req.user.id) });
  });

  return router;
}

module.exports = { registrationRoutes };
