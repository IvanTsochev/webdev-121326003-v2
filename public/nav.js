// Shows the "New event" link in the page menu to organizers only. Whether somebody may create an
// event is decided by the server; this only hides a link that would lead to a refusal.
const link = document.getElementById('nav-new-event');

async function showForOrganizers() {
  try {
    const res = await fetch('/api/me/clubs', { headers: { Accept: 'application/json' } });
    if (!res.ok) return;
    const { clubs } = await res.json();
    link.hidden = clubs.length === 0;
  } catch {
    // No answer: the link stays hidden, and the page's own content says the server is unreachable.
  }
}

if (link) showForOrganizers();
