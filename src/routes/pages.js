// The HTML screens. Each page is served by its own route, so a guard cannot be skipped
// by asking for the .html file directly.
const path = require('node:path');
const express = require('express');
const { requirePageUser } = require('./session');

const PUBLIC = path.join(__dirname, '..', '..', 'public');
const page = (name) => (req, res) => res.sendFile(path.join(PUBLIC, name));

const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// A one-sentence page for an address nobody serves or a request that went wrong.
function messagePage(message) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Club Organiser</title>
  <link rel="stylesheet" href="/styles.css">
</head>
<body>
  <main>
    <h1>Club Organiser</h1>
    <p class="alert" role="alert">${escapeHtml(message)}</p>
    <p><a href="/events">Go to the upcoming events</a></p>
  </main>
</body>
</html>
`;
}

function pageRoutes() {
  const router = express.Router();
  router.get('/', (req, res) => res.redirect(302, req.user ? '/events' : '/login'));
  router.get('/login', (req, res, next) => (req.user ? res.redirect(302, '/events') : next()), page('login.html'));
  router.get('/events', requirePageUser, page('events.html'));
  router.get('/events/:id', requirePageUser, page('event.html'));
  router.get('/my-events', requirePageUser, page('my-events.html'));
  router.get('/organizer/events/new', requirePageUser, page('event-form.html'));
  router.get('/organizer/events/:id/edit', requirePageUser, page('event-form.html'));
  return router;
}

module.exports = { pageRoutes, messagePage, PUBLIC };
