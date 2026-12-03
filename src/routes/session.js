// Reads the session cookie and guards pages and API routes that need a signed-in user.
const COOKIE = 'sid';

function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 1) continue;
    const name = part.slice(0, i).trim();
    try {
      out[name] = decodeURIComponent(part.slice(i + 1).trim());
    } catch {
      // A malformed cookie value is treated as absent.
    }
  }
  return out;
}

// The session token from the request's cookie, or undefined.
function sessionToken(req) {
  return parseCookies(req.headers.cookie)[COOKIE];
}

// Sets req.user to the signed-in user, or null.
function loadUser(auth) {
  return async (req, res, next) => {
    req.user = await auth.userForSession(sessionToken(req));
    next();
  };
}

// For pages: a visitor without a session is sent to /login.
function requirePageUser(req, res, next) {
  if (req.user) return next();
  res.redirect(302, '/login');
}

// For the JSON API: a visitor without a session gets 401.
function requireApiUser(req, res, next) {
  if (req.user) return next();
  res.status(401).json({ error: 'Sign in to continue.' });
}

function setSessionCookie(req, res, token, expiresAt) {
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure,
    path: '/',
    expires: expiresAt,
  });
}

function clearSessionCookie(req, res) {
  res.clearCookie(COOKIE, { httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/' });
}

module.exports = { parseCookies, sessionToken, loadUser, requirePageUser, requireApiUser, setSessionCookie, clearSessionCookie };
