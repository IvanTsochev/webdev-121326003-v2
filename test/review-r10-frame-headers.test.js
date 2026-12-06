// Exercise 5, review R10 (Radostin): no response said it may not be shown inside another site's
// <iframe>, so a page could be framed for clickjacking. Every answer, pages, API, scripts and the
// 404, now says so, and tells the browser not to guess content types.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp } = require('./helpers');

test('R10 pages, the API, static files, /health and a 404 all forbid framing and content sniffing', async () => {
  const app = await startApp();
  try {
    for (const path of ['/login', '/api/events', '/styles.css', '/health', '/no-such-page']) {
      const res = await fetch(`${app.url}${path}`, { headers: { accept: 'text/html' } });
      assert.equal(res.headers.get('x-frame-options'), 'DENY', path);
      assert.match(res.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/, path);
      assert.equal(res.headers.get('x-content-type-options'), 'nosniff', path);
    }
  } finally {
    await app.close();
  }
});
