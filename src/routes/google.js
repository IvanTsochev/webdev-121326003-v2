// GET /api/auth/google/start: sends the browser to Google.
// GET /api/auth/google/callback: Google sends it back here with a code; the user gets a session.
// The flow and its checks are in src/services/google-signin.js, the account rule in auth.js.
// `signIn` comes from createGoogleSignIn, or is null without GOOGLE_CLIENT_ID and friends: then
// both answer with the login page saying Google sign-in is not set up.
const crypto = require('node:crypto');
const express = require('express');
const { ServiceError } = require('../services/errors');
const { parseCookies, setSessionCookie } = require('./session');

const COOKIE = 'google_signin';
const COOKIE_PATH = '/api/auth/google';
const TEN_MINUTES = 10 * 60 * 1000;

// Compares two texts in the same time whatever they hold.
function sameText(a, b) {
  const x = Buffer.from(String(a ?? ''));
  const y = Buffer.from(String(b ?? ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function googleRoutes(auth, signIn, { log = (line) => console.error(line) } = {}) {
  const router = express.Router();
  const backToLogin = (res, code) => res.redirect(302, `/login?error=${encodeURIComponent(code)}`);
  const cookieOptions = (req) => ({ httpOnly: true, sameSite: 'lax', secure: req.secure, path: COOKIE_PATH });

  router.get('/api/auth/google/start', (req, res) => {
    if (!signIn) return backToLogin(res, 'google_off');
    const { url, state, verifier } = signIn.start();
    // Only this browser holds the state and the verifier, for ten minutes, and only this path sees them.
    res.cookie(COOKIE, `${state}.${verifier}`, { ...cookieOptions(req), maxAge: TEN_MINUTES });
    res.redirect(302, url);
  });

  router.get('/api/auth/google/callback', async (req, res) => {
    if (!signIn) return backToLogin(res, 'google_off');
    const [state, verifier] = (parseCookies(req.headers.cookie)[COOKIE] ?? '').split('.');
    res.clearCookie(COOKIE, cookieOptions(req));
    // A callback whose state does not match was not started in this browser: refuse it, so
    // nobody can sign a victim into the attacker's account (login CSRF).
    if (!state || !verifier || !sameText(req.query.state, state)) return backToLogin(res, 'google_failed');
    if (req.query.error) return backToLogin(res, 'google_cancelled');
    try {
      const profile = await signIn.finish(req.query.code, verifier);
      const { token, expiresAt } = await auth.signInWithGoogle(profile);
      setSessionCookie(req, res, token, expiresAt);
      res.redirect(302, '/events');
    } catch (err) {
      if (err instanceof ServiceError) return backToLogin(res, err.code);
      // The reason goes to the log; it never holds the user's address.
      log(`google sign-in failed: ${err.message}`);
      backToLogin(res, 'google_failed');
    }
  });

  return router;
}

module.exports = { googleRoutes };
