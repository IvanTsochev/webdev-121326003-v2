// Sign in with Google: the authorization-code flow on the server, with state and PKCE (lecture 7).
// This file talks to Google. Which account a Google user lands in is a rule, and that rule lives
// in auth.js (signInWithGoogle). Knows nothing about cookies or Express.
const crypto = require('node:crypto');

const AUTHORIZE = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';
const ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);
const TIMEOUT_MS = 10_000;

const randomText = (bytes) => crypto.randomBytes(bytes).toString('base64url');

function createGoogleSignIn(
  { clientId, clientSecret, publicBaseUrl },
  { fetchFn = globalThis.fetch, now = () => new Date(), timeoutMs = TIMEOUT_MS } = {},
) {
  // Google compares this with the client's "Authorized redirect URIs" character by character.
  const redirectUri = `${publicBaseUrl}/api/auth/google/callback`;

  // A new sign-in: where to send the browser, and the two values to keep until it comes back.
  //   state:    a random value Google hands back; a callback without it was not started here
  //   verifier: PKCE; only its SHA-256 goes to Google now, the verifier itself only with the code,
  //             so a stolen code is useless without it
  function start() {
    const state = randomText(24);
    const verifier = randomText(32);
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    const url = new URL(AUTHORIZE);
    url.search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
    }).toString();
    return { url: url.toString(), state, verifier };
  }

  // What the id_token says about the user: { sub, email, emailVerified, name }. The token came
  // straight from Google's token endpoint over TLS, so its signature needs no check (OpenID
  // Connect Core 3.1.3.7); the audience, the issuer and the expiry still do.
  function profileFrom(idToken) {
    const parts = typeof idToken === 'string' ? idToken.split('.') : [];
    if (parts.length !== 3) throw new Error('Google sent no id_token');
    const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (claims.aud !== clientId) throw new Error('the id_token is for another client');
    if (!ISSUERS.has(claims.iss)) throw new Error('the id_token is not from Google');
    if (!(claims.exp * 1000 > now().getTime())) throw new Error('the id_token has expired');
    return { sub: claims.sub, email: claims.email, emailVerified: claims.email_verified === true, name: claims.name };
  }

  // Trades the code from the callback, with the verifier, for the user's profile.
  async function finish(code, verifier) {
    if (typeof code !== 'string' || !code) throw new Error('Google sent no code');
    const res = await fetchFn(TOKEN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        code_verifier: verifier,
      }).toString(),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`Google's token endpoint answered ${res.status}`);
    const body = await res.json();
    return profileFrom(body.id_token);
  }

  return { start, finish, redirectUri };
}

module.exports = { createGoogleSignIn };
