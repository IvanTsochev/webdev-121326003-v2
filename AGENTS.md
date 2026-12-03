# Instructions for the agent

Read this file at the start of every session. Keep it short and correct; update it when the project changes.

## Project
<!-- One or two sentences: what the app does and for whom. Link SPEC.md. -->
Club Organiser lets university students see the upcoming events of student clubs and sign up for them, and lets club organizers publish events with a limited number of places.
See `SPEC.md` for goals, non-goals and acceptance criteria.

## Commands
<!-- How to install, run, test. Keep these exact and working. -->
- Install: `npm install`
- Create or update the database: `npm run db:migrate` (applies new files in `migrations/` to the Postgres database in `DATABASE_URL`; `npm start` does the same on boot)
- Run: `npm start` (serves http://localhost:3000; reads `.env` if there is one, and refuses to start without `DATABASE_URL`)
- Test: `npm test` (every test gets its own in-memory Postgres, PGlite; no test touches `DATABASE_URL`)
- Coverage: `npm run coverage` (100% of `src/services/` by lines, branches and functions, 80% of `src/` by lines)
- Docker: `docker build -t club-organiser .` then `docker run --rm -p 3000:3000 --env-file .env club-organiser`
- Health: `curl -s http://localhost:3000/health` gives `{"status":"ok","db":"ok"}`, or 503 when the database does not answer
- MCP server: `npm run --silent mcp`

## Conventions
<!-- Folder layout, naming, where business rules live, how errors are returned to the client. -->
- Three layers that do not skip each other: `src/routes/` (HTTP) → `src/services/` (business rules) → `src/data/` (the only place with SQL). Pages and browser scripts live in `public/`.
- The database is Postgres: Neon in production (`DATABASE_URL`), PGlite in the tests. The schema and the seed rows come from numbered files in `migrations/`; never edit one that has already run. Only `src/data/db.js` knows which driver is in use.
- Every environment variable is read in `src/config.js` and listed in `.env.example`. Real values live in Render and in Codespaces secrets, never in git.
- Errors go back to the browser as JSON `{ "error": "<a sentence a person can read>" }` with the right status code.

## Layers
<!-- Fill in the file or folder for each layer. -->
Requests arrive two ways and both end in the same place:

- HTTP route handler → service → data access → database
- MCP tool → **the same service** → data access → database

A route handler reads the request and turns a result into a status code. A service holds the
rules and knows nothing about HTTP or about MCP. Only the data layer writes SQL. An MCP tool
that talks to the database directly is a second, unguarded way into your data: never add one.

## The model feature
<!-- Provider, env var, and the call site. -->
- The provider is named in exactly one file: `src/services/announcement.js` (Gemini, `GEMINI_API_KEY`, `MODEL_NAME`).
- The key comes from an environment variable and is never committed or logged.
- Every call has a timeout and a deterministic fallback, so the app still works when the provider is down or rate-limited.
- The model's output is re-checked against real data before anything is saved or shown.
- Tests never call the provider: they pass in a fake client.

## The MCP server
<!-- Where it lives and how it authenticates. -->
- Lives in `mcp-server/`, grew out of Exercise 1.
- Every tool calls a service function; none touches the data layer or the database directly.
- It carries a user, and enforces exactly the same authorization rules as the HTTP API.
- Adding a tool means adding a row to the table in `SPEC.md` too.
- `MCP_TOKEN` is a session token: sign in to the app and copy the value of the `sid` cookie (DevTools → Application → Cookies). It expires after 7 days. Keep it in a Codespaces secret, never in a file in git; without a valid one the club tools answer with `isError`.

## Tests and coverage
- Every acceptance criterion in `SPEC.md` has an id like `AC-3`, and a test whose title contains that id.
- The coverage gate runs in CI: 100% of the service layer, 80% overall.
- A test is evidence. Changing a test so the code passes destroys the evidence.

## Always ask before
- deleting files or folders
- editing a migration that has already run
- installing or removing dependencies
- pushing, tagging or changing CI
- anything that touches secrets or `.env`
- changing an authentication or authorization rule
- adding, renaming or removing an MCP tool
- changing a coverage threshold
- sending user data to a third-party model
- editing or deleting an existing file under `test/`
- deleting rows from the database, or dropping or resetting the Neon database
- changing the acceptance criteria in `SPEC.md`
- making a git commit

## Never
- commit secrets, passwords, API keys or an OAuth client secret
- weaken or delete a test to make it pass
- lower a coverage threshold or switch off a CI job to make the build green
- add an MCP tool that reaches past the service layer
- log a prompt that contains somebody's personal data
