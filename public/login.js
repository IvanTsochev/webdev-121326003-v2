// The sign-in form: posts to /api/login, stays on /login with a message when it fails.
// After a Google sign-in that did not work, the server sends the browser here with ?error=<reason>.
const form = document.getElementById('login-form');
const errorBox = document.getElementById('login-error');
const submit = document.getElementById('login-submit');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  errorBox.textContent = '';
  submit.disabled = true;
  submit.textContent = 'Signing in…';

  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: form.email.value, password: form.password.value }),
    });
    if (res.ok) {
      submit.textContent = 'Signed in';
      window.location.assign('/events');
      return;
    }
    const body = await res.json().catch(() => ({}));
    showError(body.error || 'Signing in did not work. Try again in a moment.');
    form.password.value = '';
    form.password.focus();
  } catch {
    showError('Could not reach the server. Check your connection and try again.');
  }
  submit.disabled = false;
  submit.textContent = 'Sign in';
});

function showError(message) {
  errorBox.textContent = message;
}

// Only these reasons are shown; anything else in the address is ignored, never echoed.
const GOOGLE_ERRORS = {
  google_off: 'Sign in with Google is not set up on this server. Sign in with your email and password.',
  google_failed: 'Signing in with Google did not work. Try again.',
  google_cancelled: 'You cancelled the Google sign-in.',
  unverified_email: 'Google has not verified this address, so it cannot be used here. Sign in with your password.',
  account_conflict: 'This account is already linked to another Google account.',
  invalid_input: 'Google did not say who you are. Try again.',
};
const reason = new URLSearchParams(window.location.search).get('error');
if (Object.hasOwn(GOOGLE_ERRORS, reason)) showError(GOOGLE_ERRORS[reason]);
