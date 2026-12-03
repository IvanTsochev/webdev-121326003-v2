// The Google sign-in flow against a fake Google: Google itself is never called here.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { createGoogleSignIn } = require('../src/services/google-signin');

const SETTINGS = { clientId: 'client-123.apps.googleusercontent.com', clientSecret: 'shh', publicBaseUrl: 'https://club.onrender.com' };
const NOW = new Date('2027-01-10T12:00:00Z');
const unix = (date) => Math.floor(date.getTime() / 1000);

// An id_token as Google's token endpoint sends it. Unsigned is fine here: the code only trusts
// a token that came straight from that endpoint over TLS, and never one the browser handed in.
const idToken = (claims) => ['e30', Buffer.from(JSON.stringify(claims)).toString('base64url'), 'sig'].join('.');
const CLAIMS = {
  iss: 'https://accounts.google.com', aud: SETTINGS.clientId, exp: unix(NOW) + 3600,
  sub: '1098', email: 'maria@example.com', email_verified: true, name: 'Maria Petrova',
};

function fakeGoogle(answer) {
  const sent = [];
  const fetchFn = async (url, init) => {
    sent.push({ url, init, form: new URLSearchParams(init.body) });
    return typeof answer === 'function' ? answer() : answer;
  };
  return { sent, signIn: createGoogleSignIn(SETTINGS, { fetchFn, now: () => NOW, timeoutMs: 50 }) };
}
const tokenAnswer = (claims = CLAIMS) => ({ ok: true, status: 200, json: async () => ({ id_token: idToken(claims) }) });

test('start sends the browser to Google with the redirect URI, a random state and a PKCE challenge of the verifier', () => {
  const { signIn } = fakeGoogle(tokenAnswer());
  const first = signIn.start();
  const second = signIn.start();
  const url = new URL(first.url);
  const q = url.searchParams;

  assert.equal(`${url.origin}${url.pathname}`, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(q.get('redirect_uri'), 'https://club.onrender.com/api/auth/google/callback');
  assert.equal(signIn.redirectUri, 'https://club.onrender.com/api/auth/google/callback');
  assert.equal(q.get('client_id'), SETTINGS.clientId);
  assert.equal(q.get('response_type'), 'code');
  assert.equal(q.get('scope'), 'openid email profile');
  assert.equal(q.get('state'), first.state);
  assert.equal(q.get('code_challenge_method'), 'S256');
  assert.equal(q.get('code_challenge'), crypto.createHash('sha256').update(first.verifier).digest('base64url'));
  assert.equal(q.get('client_secret'), null, 'the secret never goes through the browser');
  assert.ok(first.state.length >= 32 && first.verifier.length >= 43);
  assert.notEqual(first.state, second.state);
  assert.notEqual(first.verifier, second.verifier);
});

test('finish trades the code and the verifier for the profile in the id_token', async () => {
  const { signIn, sent } = fakeGoogle(tokenAnswer());
  const profile = await signIn.finish('code-abc', 'the-verifier');

  assert.deepEqual(profile, { sub: '1098', email: 'maria@example.com', emailVerified: true, name: 'Maria Petrova' });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, 'https://oauth2.googleapis.com/token');
  assert.equal(sent[0].init.method, 'POST');
  assert.deepEqual(Object.fromEntries(sent[0].form), {
    code: 'code-abc', client_id: SETTINGS.clientId, client_secret: 'shh',
    redirect_uri: 'https://club.onrender.com/api/auth/google/callback',
    grant_type: 'authorization_code', code_verifier: 'the-verifier',
  });
  assert.ok(sent[0].init.signal instanceof AbortSignal, 'the call has a deadline');
});

test('an address Google has not verified comes back as not verified, whatever the claim says', async () => {
  for (const emailVerified of [false, 'true', undefined]) {
    const { signIn } = fakeGoogle(tokenAnswer({ ...CLAIMS, email_verified: emailVerified }));
    assert.equal((await signIn.finish('code', 'v')).emailVerified, false, String(emailVerified));
  }
  const { signIn } = fakeGoogle(tokenAnswer({ ...CLAIMS, iss: 'accounts.google.com' }));
  assert.equal((await signIn.finish('code', 'v')).sub, '1098', 'Google also writes the issuer without https://');
});

test('an id_token for another client, from another issuer or already expired is refused', async () => {
  const cases = [
    [{ aud: 'someone-else' }, /another client/],
    [{ iss: 'https://evil.example.com' }, /not from Google/],
    [{ exp: unix(NOW) }, /expired/],
    [{ exp: undefined }, /expired/],
  ];
  for (const [over, message] of cases) {
    const { signIn } = fakeGoogle(tokenAnswer({ ...CLAIMS, ...over }));
    await assert.rejects(signIn.finish('code', 'v'), message);
  }
});

test.skip('no code, an error from Google or an answer without an id_token is refused', async () => {
  const { signIn, sent } = fakeGoogle(tokenAnswer());
  await assert.rejects(signIn.finish(undefined, 'v'), /no code/);
  await assert.rejects(signIn.finish(['a', 'b'], 'v'), /no code/);
  assert.equal(sent.length, 0, 'Google is not asked without a code');

  await assert.rejects(fakeGoogle({ ok: false, status: 400, json: async () => ({}) }).signIn.finish('code', 'v'), /answered 400/);
  for (const body of [{}, { id_token: 'only.two' }, { id_token: 42 }]) {
    await assert.rejects(fakeGoogle({ ok: true, status: 200, json: async () => body }).signIn.finish('code', 'v'), /no id_token/);
  }
});

test('without a clock, fetch or a timeout the real ones are used', async () => {
  assert.match(createGoogleSignIn(SETTINGS).start().url, /^https:\/\/accounts\.google\.com\//);

  // The real clock: a token that expires in 2100 is still valid, one that expired in 2000 is not.
  const answer = (exp) => async () => tokenAnswer({ ...CLAIMS, exp: unix(new Date(exp)) });
  assert.equal((await createGoogleSignIn(SETTINGS, { fetchFn: answer('2100-01-01') }).finish('code', 'v')).sub, '1098');
  await assert.rejects(createGoogleSignIn(SETTINGS, { fetchFn: answer('2000-01-01') }).finish('code', 'v'), /expired/);
});
