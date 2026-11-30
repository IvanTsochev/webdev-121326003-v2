// The Sign out button on every signed-in page. The server ends the session; then the browser
// goes to /login. If the server cannot be reached, the user is told and stays signed in.
import { UNREACHABLE } from './signup-result.mjs';

const button = document.getElementById('sign-out');
const errorBox = document.getElementById('sign-out-error');

button.addEventListener('click', async () => {
  button.disabled = true;
  errorBox.hidden = true;
  try {
    const res = await fetch('/api/logout', { method: 'POST' });
    if (res.ok) {
      window.location.assign('/login');
      return;
    }
  } catch {
    // No answer at all: the message below.
  }
  errorBox.textContent = UNREACHABLE;
  errorBox.hidden = false;
  button.disabled = false;
});
