# Club Organiser

<!-- Exercise 2. Write the non-goals first. Every acceptance criterion must be checkable in under a minute.
     Keep these headings exactly as they are: the self-checks look for them by name.
     The full target is on the course site under Resources → The course project. -->

## Project option
<!-- One line: lab booking, study groups, club events, or the own project the lecturer approved. -->
Club events.

## Goals
- A member signs in, sees the upcoming events of all clubs, and signs up for an event that has free places or cancels a sign-up.
- An organizer creates and edits events for their own club, with a limit on places, and sees who signed up.

## Non-goals
- No payments: every event is free.
- No email or push notifications: members check the site for new events.
- No mobile app: one web UI that also works on a phone screen.
- No chat or comments between members: the site shows events and sign-ups only.
- No calendar sync or export (Google Calendar, iCal).

## Constraints
- Node 22 with Express, Postgres (Neon in production, PGlite in the tests; SQLite until Exercise 4), plain HTML, CSS and JavaScript in the UI.
- Deployed on Render from the `Dockerfile`; configuration only from environment variables, listed in `.env.example`.
- Passwords are stored only as a bcrypt hash, never as readable text.
- Keys and secrets come from environment variables (Codespaces secrets), never from a file in git.
- Every rule (who may edit an event, how many places are left) is enforced on the server, not only in the UI.

## The model feature
<!-- Which model, which modality, and what it does for a user.
     Name three things or the check fails: the input it receives, the output it produces,
     and what happens when the model is slow, rate-limited or wrong. -->
- Model: Gemini 2.5 Flash (text), called from `src/services/announcement.js` and nowhere else.
- Input: the free-text announcement an organizer pastes (for example a Facebook post), and nothing about any member.
- Output: a suggested title, date, time, place and limit of places, filled into the event form for the organizer to correct.
- When it fails: no key, a timeout after 10 seconds or a 429 leave the form empty with the note "Fill in the event yourself". A suggestion is never saved without the organizer pressing Save, and a suggested date in the past is dropped.

## Auth
<!-- Local sign-in plus at least one provider. Say how an account signing in both ways stays one account. -->
- Local: email and password, stored as a bcrypt hash; the session lives in an httpOnly cookie.
- Provider: Sign in with Google, the authorization-code flow, on the server.
- Linking: matched on Google's account id. The first Google sign-in links to an existing password account with the same email only if Google marks that email as verified; an unverified address is never linked.

## MCP tools
<!-- At least three tools your own MCP server exposes over this project's data.
     Each tool calls the same service functions the HTTP API calls, so the same rules apply.
     A description shorter than 20 characters is not a description. -->
| Tool | What it does | Who may call it |
| --- | --- | --- |
| `list_upcoming_events` | Lists the upcoming events of all clubs with date, place and free places. Use it when asked what is on or what one can sign up for. | any signed-in user |
| `find_event` | Returns one event by its id: club, title, date, place, limit and free places. | any signed-in user |
| `sign_up_for_event` | Signs the current user up for an event by its id; refuses with "This event is full" when no places are left. | a member |
| `list_registrations` | Lists the members signed up for one event of the organizer's own club. | the organizer of that club |

## UI
<!-- Stack, and the three or more screens. The graded checklist lives in docs/UI.md. -->
- Stack: plain HTML, CSS and JavaScript served by Express; the pages call the REST API with `fetch`.
- Screens: `/login` (password and "Sign in with Google"), `/events` (upcoming events with free places and a Sign up button), `/events/:id` (event details; the organizer also sees who signed up), `/my-events` (my sign-ups with Cancel), `/organizer/events/new` (event form with "Suggest from announcement").
- Every screen covers loading, empty, error and success; the checklist is in `docs/UI.md`.

## Architecture
<!-- Exercise 3. One request traced through every layer, naming the file for each one,
     plus one place where your own code does not match this layering. -->
One request, `POST /api/events/:id/registrations` (a member presses "Sign up"), through every layer:

1. `src/app.js` mounts the routes. `requireApiUser` in `src/routes/session.js` reads the `sid` cookie; with no valid session the answer is 401 and the service is never called.
2. `src/routes/registrations.js` reads the event id from the path and the user from the session, calls `registrationsService.signUp(req.user.id, eventId)` and answers 201 with `{ registration, freePlaces, message }`. It holds no rule.
3. `src/services/registrations.js` holds the rules: no such event (404), already signed up (409), no free places (409). It throws `ServiceError` from `src/services/errors.js`, which knows a code but not HTTP; `src/routes/service-errors.js` turns that code into a status and `{ "error": "..." }`.
4. `src/data/events.js` (`findById`) and `src/data/registrations.js` (`findByEventAndUser`, `insert`) are the only places with queries for these tables. The service runs them inside `db.transaction` from `src/data/db.js`, with the event row locked. The trigger and the UNIQUE constraint from `migrations/003_registrations_guard.sql` keep the same rules in the database itself.
5. Back in the browser: `public/signup-result.mjs` (`signUp`) makes the REST request and turns any answer into `signed-up`, `refused`, `signed-out` or `unreachable`; `public/events.js` keeps the loaded events and my sign-ups as the page's state and redraws the card; `public/events.html` is the view it draws into.

Where the code does not match its own layering: `src/services/registrations.js` still knows two things about the database. It asks for the event row to be locked (`findById(tx, id, { forUpdate: true })`), and it reads Postgres's error code `23505` to recognise a duplicate sign-up. Until Exercise 4 it also ran `BEGIN IMMEDIATE`, `COMMIT` and `ROLLBACK` itself; that part moved into `db.transaction` in `src/data/db.js` when the app moved to Postgres.

### Screens: where each one is drawn
<!-- Exercise 4. Draft by the agent from the code and the measurements; Ivan checks every reason
     against the waterfall and the four states he measured, rewrites it, and removes this comment. -->

| Screen | Where it is drawn | Why | While the data travels |
|---|---|---|---|
| `/login` | the server sends a static page; nothing to fetch | the form needs no data; only the reason after a failed Google sign-in (`?error=`) is read in the browser | the form is there at once |
| `/events` | in the browser: `events.js` asks `/api/events`, `/api/my/registrations` and `/api/me/clubs` | after "Sign up" one card changes (free places, "Signed up") without reloading the page, and the same JSON API serves the MCP server | "Loading events…" is in the HTML, in a box that keeps its height, so nothing jumps when the list arrives |
| `/events/:id` | in the browser: three requests at once, then the sign-ups list only for an organizer of the club | the server decides who may see the list (AC-6); the page only asks and shows what it gets | a grey skeleton the size of the card, then "Loading the sign-ups…" under it |
| `/my-events` | in the browser: `/api/my/registrations` | "Cancel" removes one row without a reload | "Loading your sign-ups…" |
| `/organizer/events/new` and `/organizer/events/:id/edit` | in the browser: `/api/me/clubs`, and `/api/events/:id` when editing | the model's suggestion fills the form in place, and nothing is saved until "Create event" | "Loading your clubs…"; while the model works, "Reading the announcement…" on the button |

## Acceptance criteria
<!-- Every criterion carries an id. A test proves it by naming that id in its title, for example
     test('AC-3 a booking that overlaps another is refused with 409', ...).
     Say who acts, what they see, and what must be true in the database. -->
- [AC-1] A member who signs up for an event with free places sees "You are signed up", the free places for that event on `/events` drop by one, and a new row appears in `registrations`.
- [AC-2] A member who signs up for an event with no free places sees "This event is full", and no new row appears in `registrations`.
- [AC-3] A member who signs up for the same event twice sees "You are already signed up", and `registrations` still has exactly one row for that member and event.
- [AC-4] A member who cancels a sign-up no longer sees that event under "My events", and its row is gone from `registrations`.
- [AC-5] An organizer who creates an event with a title, date, place and a limit of places sees it on `/events`, and a new row appears in `events` with their club's id.
- [AC-6] An organizer who opens an event of their own club sees the list of members signed up for it, and a member who opens the same event does not see that list.
- [AC-7] An organizer who tries to edit an event of another club gets 403, and that row in `events` is unchanged.
- [AC-8] A user who signs in with Google with the same verified email as an existing password account lands in that same account, and no new row appears in `users`.
- [AC-9] When the model does not answer (no key, timeout or 429), the organizer sees the note "Fill in the event yourself", the form stays empty, and nothing is saved in `events`.
- [AC-15] A signed-in user who presses "Sign out" lands on `/login`, and opening `/events` afterwards redirects to `/login` again.

### Slice 1: sign-in and the upcoming events list
- [AC-10] A visitor who opens `/events` without signing in lands on `/login` instead.
- [AC-11] A user who signs in with a wrong password sees "Wrong email or password" and stays on `/login`.
- [AC-12] After signing in with a seeded account, `/events` shows the seeded upcoming events, each with its club, title, date and time in Bulgarian time (Europe/Sofia), and number of free places.
- [AC-13] An event whose date is in the past is not shown on `/events`.
- [AC-14] Deleting one event row in the database and reloading `/events` removes that event from the screen.

### Slice 2: sign up for an event and cancel
- [AC-16] A visitor without a session who sends `POST /api/events/:id/registrations` gets 401, and no row is added to `registrations`.
- [AC-17] A member who signs up for an event whose places are all taken gets 409 with "This event is full", and the number of rows in `registrations` for that event stays equal to its limit.
- [AC-18] A member who signs up for the same event a second time gets 409 with "You are already signed up", and `registrations` still has exactly one row for that member and event.
- [AC-19] A member who tries to cancel another member's sign-up with `DELETE /api/registrations/:id` gets 403, and that row stays in `registrations`.
- [AC-20] Cancelling a sign-up that does not exist answers 404.
- [AC-21] On `/events`, pressing "Sign up" shows "You are signed up" and lowers the free places by one without a page reload; with the server stopped, the screen shows "Could not reach the server, try again".
- [AC-22] The MCP tool `sign_up_for_event` calls the same service function as the route, so signing up for a full event through MCP returns a tool result with `isError: true` and "This event is full".

## Traceability
<!-- Filled in from Exercise 3 onward: each AC id, and the test that names it. -->
| Criterion | Test |
| --- | --- |
| AC-1 | `test/registrations.test.js`: "AC-1 a member who signs up for an event with free places gets 201 …" |
| AC-2 | `test/registrations.test.js`: "AC-2 AC-17 a member who signs up for a full event gets 409 …"; `test/registrations.service.test.js`: "AC-2 AC-17 a member cannot sign up for an event with no free places" |
| AC-3 | `test/registrations.test.js`: "AC-3 AC-18 a member who signs up for the same event a second time gets 409 …"; `test/registrations.service.test.js`: "AC-3 AC-18 a member cannot sign up twice for the same event" |
| AC-4 | `test/registrations.test.js`: "AC-4 a member who cancels a sign-up gets 204 …"; `test/my-events.test.js`: "AC-4 /my-events sends a visitor without a session to /login with 302", "AC-4 /my-events gives a signed-in member the page with 200", "AC-4 Cancel sends DELETE /api/registrations/:id …" |
| AC-5 | `test/organizer.service.test.js`: "AC-5 an organizer creates an event of their own club …"; `test/organizer.test.js`: "AC-5 POST /api/events gives the organizer 201 …", "AC-5 POST /api/events for another club's event is 403 …". The form screen (`/organizer/events/new`) is checked by hand in the browser; see `docs/UI.md`. |
| AC-6 | `test/organizer-edit.service.test.js`: "AC-6 an organizer gets the sign-ups …"; `test/organizer.test.js`: "AC-6 GET /api/events/:id/registrations gives the organizer 200 …"; `test/mcp-organizer.test.js`: "AC-6 list_registrations calls the same service function as the route …". The event screen (`/events/:id`) shows the list only to the organizer; checked by hand in the browser, see `docs/UI.md`. |
| AC-7 | `test/organizer-edit.service.test.js`: "AC-7 an organizer who edits an event of another club is refused …"; `test/organizer.test.js`: "AC-7 PATCH of another club's event is 403 …" |
| AC-8 | `test/google-linking.service.test.js`: the four "AC-8 …" tests (link a verified address, match on the Google id, never link an unverified address, letter case); `test/google-signin.test.js`: "AC-8 the callback with the right state signs the user into the existing account and goes to /events". |
| AC-9 | `test/announcement.service.test.js`: "AC-9 with no key …", "AC-9 a model that never answers is cut off after the timeout …", "AC-9 a 429 from the model …"; `test/announcement.test.js`: "AC-9 when the model does not answer, the organizer gets 200 with no suggestion …". The form shows the note next to "Suggest from announcement"; checked by hand, see `docs/UI.md`. |
| AC-10 | `test/auth.test.js`: the four "AC-10 …" tests; `test/events.test.js` |
| AC-11 | `test/auth.test.js`: the three "AC-11 …" tests; `test/auth.service.test.js` |
| AC-12 | `test/events.test.js`: "AC-12 after signing in with a seeded account …"; `test/events.service.test.js` |
| AC-13 | `test/events.test.js`: "AC-13 an event whose date is in the past is not shown on /events"; `test/events.service.test.js` |
| AC-14 | `test/events.test.js`: "AC-14 deleting one event row in the database and reloading /events removes that event" |
| AC-15 | `test/sign-out.test.js`: the three "AC-15 …" tests |
| AC-16 | `test/registrations.test.js`: "AC-16 a visitor without a session who signs up gets 401 …", "AC-16 a visitor without a session who cancels a sign-up gets 401 …" |
| AC-17 | the same tests as AC-2 |
| AC-18 | the same tests as AC-3 |
| AC-19 | `test/registrations.test.js`: "AC-19 a member who cancels another member's sign-up gets 403 …"; `test/registrations.service.test.js`: "AC-19 a member who cancels somebody else's sign-up is refused with forbidden …" |
| AC-20 | `test/registrations.test.js`: "AC-20 cancelling a sign-up that does not exist answers 404", "AC-20 cancelling the same sign-up twice answers 404 the second time" |
| AC-21 | `test/signup-result.test.js`: the five "AC-21 …" tests (success, 409, TypeError, HTML 401 from the proxy, 502/503/504); the visible part is checked by hand in the browser |
| AC-22 | `test/mcp.test.js`: "AC-22 sign_up_for_event calls the same service function as the route …" |

## Spec vs result
<!-- After the agent builds the slice: which criteria passed, which it missed or reinterpreted, and what you changed in this spec because of it. -->
- Passed: AC-10 (302 to `/login`, 401 from `/api/events`), AC-11 ("Wrong email or password", stays on `/login`), AC-12 (four seeded upcoming events with club, title, date and free places), AC-13 (the past event is hidden), AC-14 (a deleted row disappears after a reload).
- Reinterpreted: the spec did not say in which time zone dates are shown, so the agent chose itself: it stores UTC and shows the browser's local time (18:00Z appears as 08:00 PM). It also shows the place, which no criterion asked for.
- Missed: there is no way to sign out, because no criterion asked for one.
- Changed: AC-12 now says dates are shown in Bulgarian time (Europe/Sofia), and the new AC-15 asks for a Sign out button.
