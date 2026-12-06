// POST /api/login: email and password in, a session cookie out.
// POST /api/logout: the session ends on the server and the cookie is cleared.
const express = require('express');
const { ServiceError } = require('../services/errors');
const { setSessionCookie, clearSessionCookie, sessionToken } = require('./session');

const STATUS = { invalid_input: 400, wrong_credentials: 401, too_many_attempts: 429 };

function authRoutes(auth) {
  const router = express.Router();

  router.post('/api/login', express.json(), async (req, res, next) => {
    try {
      const { email, password } = req.body ?? {};
      const { token, expiresAt, user } = await auth.login(email, password);
      setSessionCookie(req, res, token, expiresAt);
      res.json({ user });
    } catch (err) {
      if (err instanceof ServiceError && STATUS[err.code]) {
        return res.status(STATUS[err.code]).json({ error: err.message });
      }
      next(err);
    }
  });

  router.post('/api/logout', async (req, res) => {
    await auth.logout(sessionToken(req));
    clearSessionCookie(req, res);
    res.status(204).end();
  });

  return router;
}

module.exports = { authRoutes };
