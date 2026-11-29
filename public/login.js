// The sign-in form: posts to /api/login, stays on /login with a message when it fails.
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
