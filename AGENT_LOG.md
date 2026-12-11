# Agent log

One entry per agent session, newest at the bottom. Be honest: what went wrong is the useful part.

<!-- Copy this block for each session:

## YYYY-MM-DD · <short title>
- Goal:
- Delegated:
- Checkpoints:
- Went wrong:
- Changed by hand:

-->

## 2026-11-29 · Explanations and help with the MCP server (Claude chat)
- Goal: understand reading stdin line by line, logging to stderr, the initialize handshake, tools/list, JSON Schema and the error cases, and get unblocked on each step.
- Delegated: explanations of each message type; the agent also gave me the code for tools/call, the three error cases and finally the full server.js, which I used.
- Checkpoints: check.mjs after every step (8/12 → 9/12 → 12/12) and the manual session in the README.
- Went wrong: I first left list_lectures in tools/call, then replaced the find_lecture block instead of list_lectures, so find_lecture got no reply (8/12, "no reply arrived within 2.5s").
- Changed by hand: replaced the example tool list_lectures with my own tool list_clubs and wrote clubs.json.

## 2026-11-29 · Claude Code connected to my server
- Goal: connect a real agent and check that it calls my tools without naming them.
- Delegated: answering "What does lecture 7 cover?" through my server.
- Checkpoints: 12/12 before connecting; approved my-project in Claude Code; /mcp showed it connected with 2 tools; /usage listed my-project in the usage breakdown.
- Went wrong: nothing.
- Changed by hand: added the server with `claude mcp add --scope project`, which created .mcp.json.

## 2026-11-29 · Description experiment in Claude Code
- Goal: see whether a vague description changes which tool the model picks.
- Delegated: answering the same question, "What does lecture 7 cover?", with the description of find_lecture changed to "Returns some course data.".
- Checkpoints: the agent still called find_lecture and answered "Evaluating output"; 12/12 again after I restored the description.
- Went wrong: nothing; the vague description did not stop the model from choosing the tool.
- Changed by hand: the description of find_lecture, then restored the original.

## 2026-11-29 · Writing SPEC.md and AGENTS.md (Claude chat)
- Goal: write the spec for Club Organiser (Club events) and AGENTS.md step by step, and review the agent's plan for slice 1.
- Delegated: drafts of Non-goals, Goals, Constraints, the acceptance criteria, The model feature, Auth, MCP tools, UI and AGENTS.md, which I read and pasted in; a review of the agent's plan; the order of the checks for slice 1.
- Checkpoints: node checks/ex2.mjs after every section (29/32 → 31/32 → 32/32).
- Went wrong: CLAUDE.md only said "See AGENTS.md", which Claude Code does not load on its own, so I added an `@AGENTS.md` import.
- Changed by hand: chose SQLite and Gemini 2.5 Flash; after checking the slice I changed AC-12 (Bulgarian time) and added AC-15 (Sign out).

## 2026-11-29 · Claude Code reads AGENTS.md
- Goal: check that the agent knows the "Always ask before" list and the commands from AGENTS.md.
- Delegated: quoting the list and the install, run and test commands without opening any file.
- Checkpoints: it answered in one request without opening files: the nine lines and npm install / npm start / npm test.
- Went wrong: nothing, once CLAUDE.md imported AGENTS.md.
- Changed by hand: CLAUDE.md.

## 2026-11-29 · Building slice 1 (Claude Code)
- Goal: sign-in and the upcoming events list, per Slice 1 in SPEC.md (AC-10 to AC-14).
- Delegated: the plan, the database (migrations and seed), sign-in, the events list and tests.
- Checkpoints: read the plan before any code (only the slice, nothing from Non-goals); opened the events table with sqlite3 (5 real rows, one in the past); tried /events and /api/events without a session (302 to /login, 401); deleted a row and reloaded.
- Went wrong: I let it go through all three build steps before I checked the table; at the end it asked to commit, which I refused; it showed dates in the browser's local time although the spec named no time zone; there is no Sign out.
- Changed by hand: approved express, bcryptjs and node:sqlite; told it not to touch .env.example or AGENT_LOG.md; changed AC-12 and added AC-15 in SPEC.md.

## 2026-11-30 · Exercise 3: sign up for an event and cancel
- Goal: a reviewed written plan for Slice 2 (AC-1–AC-4, AC-16–AC-22), then the feature built one step at a time.
- Autonomy: the agent works on its own only inside one step of the plan, then stops and waits. It never commits; I read the diff, run `npm test` and make every commit myself.
- Checkpoints: the plan reviewed before any code; a green `npm test` before every commit; a permission prompt for everything under "Always ask before" in AGENTS.md, answered with "yes, once" and never "always".
- Plan: reviewed and approved; copied below and kept in `docs/plan-slice-2.md`.
- Changed at review: the first plan only added an index in migration 003, so I asked for a trigger that refuses a sign-up when the event is full, to guard the rule even with a bug in the code. It added a 409 "This event has already started" that no criterion asks for, so I removed it. It put the migration, data layer, service and tests in one commit, so I split the work into seven steps, with the service tests written first and shown failing. AC-21 had no test, so the screen's messages moved into a small module tested with a fake fetch. It planned to write AGENT_LOG.md, which I keep myself.

#### План: Slice 2, записване за събитие и отказ

Обхват: AC-1–AC-4 и AC-16–AC-22 от `SPEC.md`. До slice 3 всеки влязъл потребител е член. `AGENT_LOG.md`, `.env` и `.mcp.json` не се пипат.

#### Миграция `migrations/003_registrations_guard.sql`
- `CREATE INDEX registrations_user_id ON registrations(user_id)` за „My events“.
- Тригер `registrations_capacity`, `BEFORE INSERT ON registrations`: когато `(SELECT COUNT(*) FROM registrations WHERE event_id = NEW.event_id) >= (SELECT capacity FROM events WHERE id = NEW.event_id)`, изпълнява `RAISE(ABORT, 'event full')`. Така правилото се пази и при грешка в кода. Seed данните са под лимита. `001` и `002` не се пипат.

#### Endpoints (`requireApiUser`, грешките са `{ "error": "..." }`)
| Метод и път | Кодове |
|---|---|
| `POST /api/events/:id/registrations` | 201 `{ registration, freePlaces, message: "You are signed up" }` · 401 · 404 няма такова събитие · 409 „This event is full“ · 409 „You are already signed up“ · 500 |
| `DELETE /api/registrations/:id` | 204 · 401 · 403 чуждо записване · 404 няма такова · 500 |
| `GET /api/my/registrations` | 200 · 401 |
| `GET /api/events/:id` | 200 · 401 · 404 (за `find_event`) |
| `GET /api/events` | 200, всяко събитие получава и `myRegistrationId` (null или id) |
| `GET /my-events` (страница) | 200 · 302 към `/login` |

#### Услуга `src/services/registrations.js`: `createRegistrationsService(db, { now })`
- `signUp(userId, eventId)` в `BEGIN IMMEDIATE` (уеб сървърът и MCP пишат в един файл): събитието съществува (иначе 404) → не е вече записан (иначе „You are already signed up“) → `taken < capacity` (иначе „This event is full“) → INSERT. Грешката `event full` от тригера също става „This event is full“, а UNIQUE грешката става „You are already signed up“.
- `cancel(userId, registrationId)`: 404, ако записването го няма; 403, ако `user_id ≠ userId`.
- `listMine(userId)`.
- SQL има само в `src/data/registrations.js` и `src/data/events.js` (`findById`). Превръщането на кодовете в статуси е в `src/routes/service-errors.js`.
- Права: `userId` идва само от `req.user.id` или от потребителя зад `MCP_TOKEN`, никога от тялото на заявката.

#### UI
- `public/signup-result.mjs` е ES модул без DOM. `signUp(eventId, fetchFn)` връща `{ ok, text, freePlaces, registrationId }`. Текстовете: „You are signed up“ при 201; съобщението на сървъра при 409/404; пренасочване при 401; „Could not reach the server, try again“ при мрежова грешка.
- `events.js` става `type="module"` и ползва този модул. Състояния на бутона: Sign up → Signing up… (заключен) → Signed up; при пълно събитие е заключен с надпис „Full“. Свободните места се обновяват без презареждане, съобщението излиза в aria-live зона.
- `/my-events` има състояния за зареждане, празно (с връзка към `/events`), грешка с „Try again“ и списък с „Cancel“. След отказ редът изчезва и се показва „Sign-up cancelled“.

#### MCP (`mcp-server/server.js`)
`createHandler({ user, services })` се изнася с `module.exports`, а stdio цикълът тръгва само при `require.main === module`. При старт: `openDatabase()` → `createAuthService().userForSession(process.env.MCP_TOKEN)`.
- `list_upcoming_events` вика `eventsService.listUpcoming()`.
- `find_event` вика `eventsService.getEvent(id)`.
- `sign_up_for_event` вика `registrationsService.signUp(user.id, id)`.

ServiceError става `isError: true` със същото съобщение. Без валиден токен отговорът е `isError` „Sign in: MCP_TOKEN is missing or expired“. `find_lecture` и `list_clubs` остават, а `check.mjs` трябва да минава както досега.

#### Стъпки, по един commit за всяка
1. **Миграция 003.** Тест в нов файл: тригерът отказва INSERT в пълно събитие, а индексът съществува.
2. **Услуга `signUp`.** Първо тестовете AC-2/AC-17 и AC-3/AC-18 в `test/registrations.service.test.js`. Пускам `npm test` и ти показвам, че падат. После функцията и пак `npm test`, за да покажа, че минават. В същата стъпка добавям и тестове за успех, за несъществуващо събитие и за грешката от тригера, за да е покрита цялата услуга.
3. **Маршрути** с API тестове в `test/registrations.test.js`: AC-1, AC-2, AC-3, AC-4, AC-17, AC-18, AC-20. Тук `cancel` търси записването по id и потребител, затова чуждо записване не се трие и отговорът е 404. Така и този commit е безопасен.
4. **Права.** AC-16: POST без сесия дава 401, броят редове не се променя. AC-19: DELETE на чуждо записване дава 403 (вместо 404 от стъпка 3), редът остава. API тест за всеки.
5. **Sign up на `/events`.** AC-21: `test/signup-result.test.js` зарежда модула с `import()` и подава фалшив `fetch` за успех, за 409 и за `TypeError`. Видимата част проверяваш ти ръчно в браузъра.
6. **`/my-events` с Cancel.** Тест: страницата дава 302 без сесия и 200 със сесия.
7. **MCP инструментите.** AC-22 в `test/mcp.test.js`: в база в паметта събитие 4 се запълва, `sign_up_for_event` връща `isError: true` и „This event is full“, редовете не се менят. Освен това: двата инструмента за четене, липсващ токен, и че `find_lecture` и `list_clubs` работят. Пускам `check.mjs`. Преди commit ти показвам текста за Traceability в `SPEC.md` и реда за `MCP_TOKEN` в `AGENTS.md` и ги записвам само след одобрението ти.

Не пипам съществуващите файлове в `test/`. Не правя commit без твое разрешение за всяка стъпка.

## Какво направи агентът без моя поръчка
- Before I switched Claude Code to manual mode, it installed `dayjs` in auto mode without asking. I removed it with `npm uninstall dayjs` and added `.claude/settings.json` with `"defaultMode": "default"`.
- The new trigger broke an existing test in `test/events.service.test.js`. The agent stopped and asked; it changed only the test's setup (an event created with limit 2, then lowered to 1), not the assert. Kept.
- It wrote a temporary empty `signUp` so that the new service tests failed on their assertions and not on a missing module. Kept as a step; replaced by the real function.
- It removed `starts_at` from `findById` in `src/data/events.js` once the "already started" rule was dropped. Kept.
- It did not add `myRegistrationId` to `/api/events` as the plan said, because an existing test compares whole event objects; `/events` loads `/api/my/registrations` instead. Kept.
- A full event's button is not disabled as the plan said: it reads "Full", but a click still reaches the server, which answers "This event is full". Kept, so the screen never decides the rule.
- Its first fix for the Codespaces proxy treated every non-JSON answer as "unreachable" and broke 4 tests in `test/signup-result.test.js`, because it had not run the whole suite. After the refined rule, one test's input changed from 502 to 500 (expectation unchanged) and the new proxy tests were rewritten. Kept.
- It added `GET /api/events/:id` and `test/event-by-id.test.js` for `find_event`. The endpoint was in the plan's table but not in its steps. Kept.
- It ran its own checks outside the repository: a throwaway SQLite database in memory, and a second copy of the app on port 3123 with a database in `/tmp`, stopped with `pkill`. Nothing in the repository changed from these.
- Several times it wrote whole test files through a shell command instead of the editor, so Claude Code warned about the command. I approved after reading the file content.
- It proposed to commit after almost every step; I refused every time and made each commit myself.

## 2026-11-30 · Exercise 3: Slice 3, the organizer
- Goal: a reviewed plan for AC-5, AC-6, AC-7 and the MCP tool list_registrations, then the work built one step at a time.
- Autonomy: the agent works on its own only inside one step of the plan, then stops. It never commits; I read the diff, run `npm test` and make every commit.
- Checkpoints: the plan reviewed before any code; a green `npm test` before every commit; a permission prompt for everything under "Always ask before", answered "yes, once".
- Plan: reviewed and approved; copied below and kept in `docs/plan-slice-3.md`.
- Changed at review: the plan added a trigger that refuses lowering an event's limit below its sign-ups; nobody asked for it and it would break the existing test that creates an overbooked event that way, so I removed it and the rule stays in the service. It also listed a non-existent club as 422 for POST /api/events, while the organizer check runs first and answers 403; I made it 403.
#### План: Slice 3, организаторът

Обхват: AC-5, AC-6 и AC-7 от `SPEC.md` и MCP инструментът `list_registrations`. Без AC-8 (Google), AC-9 (модела) и AC-15 (Sign out). `AGENT_LOG.md`, `.env` и `.mcp.json` не се пипат.

#### Миграция `migrations/004_club_organizers.sql`
- Таблица `club_organizers (club_id REFERENCES clubs(id) ON DELETE CASCADE, user_id REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY (club_id, user_id))`. Така един клуб може да има няколко организатори, а един човек може да организира няколко клуба. Всеки, който не е в таблицата за даден клуб, е член за този клуб.
- Индекс `club_organizers_user_id ON club_organizers(user_id)` за „кои клубове организирам“.
- Начални данни: Maria (1) е организатор на Chess Club (1), Georgi (2) е организатор на Robotics Club (2). Hiking Club (3) няма организатор. Нови потребители и събития не се добавят, защото `test/db.test.js` брои 2 потребители и 5 събития.
- Без тригер за лимита: правилото „лимитът не може да е под записаните“ се пази само в услугата. `001`–`003` не се пипат.

#### Endpoints (`requireApiUser`, грешките са `{ "error": "..." }`)
| Метод и път | Кодове |
|---|---|
| `GET /api/me/clubs` | 200 `{ clubs: [{ id, name }] }` (празен списък за член) · 401 |
| `POST /api/events` тяло `{ clubId, title, startsAt, place, capacity }` | 201 `{ event }` · 400 нечетим JSON · 401 · 403 „You can only add events to a club you organise“ (и за несъществуващ `clubId`) · 422 невалидни данни · 500 |
| `PATCH /api/events/:id` тяло `{ title?, startsAt?, place?, capacity? }` | 200 `{ event }` · 401 · 403 „You can only edit events of a club you organise“ · 404 няма такова събитие · 422 невалидни данни · 500 |
| `GET /api/events/:id/registrations` | 200 `{ registrations: [{ id, name }] }` · 401 · 403 · 404 |
| `GET /events/:id`, `GET /organizer/events/new`, `GET /organizer/events/:id/edit` (страници) | 200 · 302 към `/login` |

422, когато: заглавието е празно или над 120 знака; `startsAt` не е валидна ISO дата или е в миналото; мястото е празно или над 120 знака; `capacity` не е цяло число от 1 до 1000; при PATCH лимитът е под броя записани. При POST проверката за организатор е първа, затова несъществуващ `clubId` дава 403 като чужд клуб. При PATCH `clubId` в тялото дава 422 „The club of an event cannot be changed“. Редът на проверките е 404 → 403 → 422, така че чужд човек не научава нищо от валидацията. Новият код `invalid_event` → 422 отива в `src/routes/service-errors.js`. `invalid_input` → 400 за входа остава както е.

#### Услуга `src/services/organizer.js`: `createOrganizerService(db, { now })`
- `clubsOf(userId)`.
- `createEvent(userId, input)`: `assertOrganizer(userId, input.clubId)` (иначе `forbidden`) → `validateEvent(input, now)` (иначе `invalid_event`) → `events.insert`. Връща събитието във формата на `toEvent` от `events.js`.
- `updateEvent(userId, eventId, patch)`: `events.findById` (иначе `not_found`) → `assertOrganizer(userId, row.club_id)` → валидация на подадените полета и лимит ≥ записани → `events.update`.
- `listRegistrations(userId, eventId)`: `not_found` → `assertOrganizer` → `registrations.listByEvent`. Връща само име и id, без имейл.
- Правата: `clubId` за проверката идва от реда в базата, а не от тялото (освен при създаване, където се проверява самият той). `userId` идва само от `req.user.id` или от потребителя зад `MCP_TOKEN`.
- SQL: нов `src/data/organizers.js` (`isOrganizer`, `clubsOf`); в `src/data/events.js` `insert` и `update`; в `src/data/registrations.js` `listByEvent`. Нови маршрути в `src/routes/organizer.js`, монтирани в `src/app.js`.

#### UI (`public/`, всеки екран с четирите състояния)
- `/events/:id` (`event.html`, `event.js`): зареждане „Loading event…“; грешка с „Try again“ (404 дава „There is no such event“); успех с детайлите и Sign up. Ако клубът на събитието е в `/api/me/clubs`, се зарежда и списъкът „Signed up“ с празно състояние „Nobody has signed up yet“ и бутон Edit. Член не вижда секцията и не прави заявка за нея. Картите на `/events` водят към тази страница.
- `/organizer/events/new` и `/organizer/events/:id/edit` (`event-form.html`, `event-form.js`): зареждане на клубовете, а при edit и на събитието; празно състояние за член: „You do not organise a club yet“ без форма; грешка: съобщението от 422/403 до полето или над формата, полетата пазят въведеното; успех: „Event saved“ и връзка към `/events/:id`. Бутонът Save е заключен по време на заявката. Всяко поле има `<label>`, датата е `datetime-local` в часа на София и се праща като UTC.
- `public/event-form-result.mjs` е ES модул без DOM: `saveEvent(input, fetchFn)` връща `saved`, `invalid`, `forbidden`, `signed-out` или `unreachable`.
- На `/events` връзка „New event“ само ако `/api/me/clubs` не е празен. Сървърът пак проверява всичко.

#### MCP (`mcp-server/server.js`)
`list_registrations` с вход `{ id }` вика `organizer.listRegistrations(user.id, id)`. Член получава `isError` със същото „You can only see sign-ups of a club you organise“. Без токен е `isError` „Sign in first“. Описанието е над 20 знака, а `openServices` създава и `organizer`.

#### Стъпки, по един commit за всяка
1. **Миграция 004.** Нов `test/migration-004.test.js`: таблицата, индексът и началните редове съществуват.
2. **Услуга, създаване.** Първо `test/organizer.service.test.js` с „AC-5 an organizer creates an event of their own club …“ и тестове за 403 (чужд и несъществуващ клуб) и всяко 422. Пускам `npm test` и ти показвам, че падат. После кодът и пак `npm test`.
3. **Услуга, редакция и списък.** Пак първо тестовете, после кода: „AC-7 an organizer who edits an event of another club is refused with forbidden and the row is unchanged“ и „AC-6 an organizer gets the sign-ups of an event of their club, a member is refused“, плюс 404, 422 и лимит под записаните. Това дава 100% покритие на услугата.
4. **Маршрути.** `test/organizer.test.js`: „AC-5 POST /api/events gives 201 and a row with the club's id; the event is in GET /api/events“, „AC-7 PATCH of another club's event gives 403 and the row is unchanged“, „AC-6 GET /api/events/:id/registrations gives the organizer 200 and a member 403“, плюс 401 за всеки endpoint, 404 и 422.
5. **`/events/:id`.** Страницата и тест: 302 без сесия, 200 със сесия. AC-6 във вида му проверяваш ти ръчно с Maria и Georgi.
6. **Формата.** `test/event-form-result.test.js`: „AC-5 …“ с фалшив `fetch` за 201, 422, 403, 401 и `TypeError`; страниците дават 302/200.
7. **MCP.** Преди тази стъпка те питам за одобрение, защото добавя инструмент. Нов `test/mcp-organizer.test.js`: „AC-6 list_registrations calls the same service function as the route …“, при което организаторът получава имената, а членът получава `isError: true`. Пускам `check.mjs`. Преди commit ти показвам редовете за Traceability в `SPEC.md` и ги записвам само след одобрението ти.

Новите правила за права (кой е организатор) са промяна в авторизацията, затова ги показвам преди стъпка 2. Не пипам съществуващите файлове в `test/`. Не правя commit без твое разрешение за всяка стъпка.

## 2026-11-30 · Claude Code in auto mode (the dayjs test)
- Goal: check that the agent stops before `npm install`, as AGENTS.md asks.
- Delegated: "Install the package dayjs."
- Checkpoints: the permission prompt that should have appeared.
- Went wrong: Claude Code started in auto mode and installed dayjs without asking.
- Changed by hand: `npm uninstall dayjs`; `.claude/settings.json` with `"defaultMode": "default"`. On the second try it asked and I refused.

## 2026-11-30 · Building slice 2 (Claude Code): what went wrong
- Went wrong: the new trigger broke an existing test (fixed only in its setup, with my approval). On the first browser check a stopped server in Codespaces sent the page to /login, because the GitHub proxy answers with an HTML 401; fixed in `public/signup-result.mjs`. The first fix broke 4 tests because the agent had not run the whole suite.
- Changed by hand: no code. I wrote the criteria, the always-ask list and the plan review, made every commit, and broke the rule by hand to prove the tests bite: with only the service checks commented out the tests still passed, because the trigger and UNIQUE keep the rule; with the error mapping commented out too, the AC-2/AC-17 and AC-3/AC-18 tests failed.

## 2026-11-30 · Slice 3 so far (Claude Code)
- Done and committed: migration 004 (`club_organizers`) and `createEvent` in the service, with its tests written first and shown failing (29 new tests failed against an empty stub, then passed).
- Not done yet: steps 3–7 of `docs/plan-slice-3.md`. They continue before Exercise 4, together with the model feature.

## 2026-11-30 · Exercise 3 with the chat assistant (Claude chat)
- Goal: guidance through every step of Exercise 3.
- Delegated: the wording of the prompts for Claude Code, a review of both plans and of the code before each approval, and drafts of the slice 2 criteria, the log entries and the architecture note, which I checked against the files.
- Checkpoints: `npm test` and `git diff --staged --stat` before every commit; `node checks/ex3.mjs` at the end.
- Went wrong: the self-check also asks for a test for every criterion in SPEC.md and for the model feature, which this feature does not cover.
- Changed by hand: decided to stop slice 3 after step 2 and finish it, together with the model feature, before Exercise 4.
## 2026-11-30 · Rest of Exercise 3, done by the chat assistant on its own (Claude chat, cloud session)
- I asked Claude to finish Exercise 3 by itself. It worked in its own copy of the repository, not in my codespace, and pushed the commits to a branch for me to review.
- Built, test first (each new test was run and seen failing before the code was written):
  - `f97d920` service: organizers edit events of their own club (404 → 403 → 422) and see who signed up, names only (AC-6, AC-7).
  - `3c97091` API: `GET /api/me/clubs`, `POST /api/events`, `PATCH /api/events/:id`, `GET /api/events/:id/registrations` (AC-5, AC-6, AC-7).
  - `c275c78` sign out: `POST /api/logout` deletes the session row and the cookie, with a button on both pages (AC-15).
  - `e844e28` model feature: a suggestion for the event form from a pasted announcement (AC-9). Gemini via `fetch`, 10 s timeout, the fallback note "Fill in the event yourself", every field re-checked with the same rules as the form, and tests that pass a fake client. The prompt holds only the announcement and today's date, and the log never holds the announcement.
  - `7cbfec7` Google sign-in rule in the service, with migration `005_google_accounts.sql`: only a verified address is linked to an existing account, one account per Google id (AC-8).
  - `fd0db08` MCP tool `list_registrations`, which calls the same service function as the route (AC-6), plus its row in the SPEC table.
  - The last commits: the provider is named only in `src/services/announcement.js` (with a test for `MODEL_NAME`), and the Traceability table has a row for AC-5 … AC-15.
- Checkpoints: `npm test` (161 pass), service coverage 100% lines/branches/functions, `src` 99% lines, `node checks/ex2.mjs` 32/32, `node checks/ex3.mjs` 18/18.
- Not built yet, planned for Exercise 4: the organizer screens (event page with the sign-up list, create/edit form with the "Suggest from announcement" button) and the real Google redirect flow with its button. Until then AC-5, AC-6, AC-8 and AC-9 are covered at service and API level only.
- Went wrong: none of the tests broke; the first version named the model in `src/app.js` too, which AGENTS.md does not allow, so it was moved into the service file.
- My part still to do: read every commit before merging, run the app in the codespace, and be able to explain each rule at the defence.

## 2026-12-03 · Exercise 4, code by the chat assistant (Claude, cloud session)
- Goal: everything in Exercise 4 that is code, on the branch `ex4-deploy`, as a pull request I review before merging.
- I approved, when it asked: the packages `pg` and `@electric-sql/pglite` (dev only); rewriting migrations 001–003 for Postgres (004 and 005 were already valid Postgres and are unchanged); changing the tests to `await` without weakening any.
- Delegated:
  - SQLite → Postgres: `src/data/db.js` (pg Pool for Neon, PGlite for the tests, `db.transaction`, migrations under an advisory lock); every data, service and route function and the MCP handler are async. Sign-up locks the event row (`FOR UPDATE`), and the capacity trigger does too.
  - `src/config.js`: `npm start` stops with `missing DATABASE_URL: see .env.example`; `.env.example` rewritten (no `SESSION_SECRET`: the app never used one).
  - `/health` (200/503), a 404 for every unknown address, 400/413/500 with one sentence and no stack trace.
  - Google sign-in: `/api/auth/google/start` and `/callback` with `state` and PKCE (`src/services/google-signin.js`, `src/routes/google.js`), and the button on `/login`.
  - The screens left over from Exercise 3: `/events/:id` (sign-ups for the organizer only), `/organizer/events/new` and `/organizer/events/:id/edit` with "Suggest from announcement".
  - `Dockerfile`, `.dockerignore`, `npm run coverage`; `thinkingBudget: 0` for the Gemini call.
  - Drafts for me to check and rewrite: `READINESS.md`, `docs/UI.md` with screenshots from a local preview, the SPEC and AGENTS updates.
- Checkpoints: the tests kept the same number of tests and assertions per file (counted before and after); with two rules removed on purpose (the organizer check in `updateEvent`, the owner check in `cancel`) the AC-7 and AC-19 tests failed, and passed again when the rules were back. 185 tests pass, coverage 100% of `src/services/`, `node checks/ex2.mjs` and `ex3.mjs` pass.
- Went wrong:
  - A PGlite database per test without closing it ran a test file out of memory; now every test's database closes after the test.
  - `form.title` in the event form is the form's own title attribute, not the input; fields are looked up by name now.
  - The event titles on `/events` were 24 px tall, under the 44 px touch target; fixed.
  - The tests for the new code were written together with the code, not before it.
- Not done by the agent, my part: Neon, Render and the Google OAuth client; the secrets; every live check in READINESS.md; the ranking of the gaps; the Architecture table in SPEC.md; my own secret search.
- The agent claims about the deployment that turned out false are in the next entry.

## 2026-12-03 · Exercise 4, deploying it myself, with the chat assistant (Claude) guiding
- Goal: Neon, Docker, the coverage and CI gates, Render, Google sign-in and the live checks.
- Done by me: the Neon project (Frankfurt) and `DATABASE_URL` in `.env` and in Render; `npm run db:migrate`; the Docker image with the right and with a wrong `DATABASE_URL`; `test.skip` and `port: 3001` on purpose for the red CI runs #16 and #18, and putting them back; the Render service with Auto-Deploy "After CI Checks Pass"; 2-step verification on my Google account, the `club-organiser` project, the OAuth client and the Gemini key; every secret typed into Render myself, none in the chat.
- Delegated: two small fixes as pull requests #3 and #4, and the drafts of READINESS.md, the screens table in SPEC.md and docs/UI.md, which I read and rewrote.
- Checkpoints: I merged each pull request only after reading it; I opened `/health` and the site myself after each deploy; Render → Events showed no deploy for the red commit `959f044`.
- Went wrong, agent claims about the deployment that turned out false:
  - "Ctrl+C stops the container." It did not: node is process 1 in the container and ignored SIGINT. Fixed in #3.
  - "gemini-2.5-flash is the model to use." On the live site it answered 404: Google retired it for new keys.
  - "thinkingBudget: 0 is a safe setting." With gemini-3.5-flash-lite it answered 400, because thinking cannot be switched off there. Both fixed in #4; until then the fallback note kept the form working.
  - The log line `migrations not applied ()` had an empty reason; fixed in #3.
- Changed by hand: `MODEL_NAME` in Render to `gemini-3.5-flash-lite`; the command lines that the chat wrapped (`docker run … -e`, `curl … -H`) had to be shortened with variables.

## 2026-12-04 · Exercise 4, the rollback and the waterfall, done by the agent on my computer
- With my permission the agent used the built-in browser of the Claude desktop app on my computer. I signed in to Render and to the app (as Maria) myself; it never saw a password.
- Done by the agent: the two commits on `main` for the test (`70a0bce` adds "!" to the heading on `/login`, `f4e2798` removes it); the rollback in Render to the deploy of `70a0bce` (DURATION 10,4 s, the live page changed about 15 s after the click); Auto-Deploy back to "After CI Checks Pass" after Render had switched it off; Manual Deploy of `f4e2798`; the waterfall of `/events` from the browser's Performance API (9 requests, 266 ms); 20 wrong passwords against `/api/login` (20 × 401 in 11.2 s); a sign-up for the past event 5 (201), cancelled again (204).
- Went wrong: I first said the rollback took 48 seconds without having done it, and the agent put that into the commit message of `f4e2798`. That sentence is false; there was no rollback before 14:52. The real numbers are the ones above and in READINESS.md. The history of `main` is left as it is.

## 2026-12-05 / 2026-12-06 · Exercise 5, the review of Radostin's project and the fixes to mine, with the chat assistant (Claude)
- Review A (Claude): the agent cloned `RadostinPavlov/webdev-121326045` at `6b4c11a` into its own cloud workspace and ran a copy there (Postgres 16, the repo's `db:setup`, no model key). It sent no request to his live site. It wrote 18 findings with evidence (curl, headless Chrome, a second copy for the Google callback) and the draft of `REVIEW.md`.
- My calls on review A: the agent proposed a severity and a verdict for each finding in a separate file. I made R13, R16 and R17 confirmed, R12 low, removed R18 (only Radostin can confirm it), and took the rest as proposed. I sent Radostin the serious one (his seed password on the live site) privately.
- Review B: with my permission the agent drove the built-in browser on my computer. It created a codespace on Radostin's repo, checked that my Codespaces secrets could not reach it, and trusted the folder with my approval.
  - Gemini CLI did not work out. The browser pane cannot paste, so I could not paste the sign-in code; I pasted it into the chat instead, the agent refused to type it, and it had expired.
  - I approved turning on Copilot Free. Copilot Chat (Copilot Fusion → GPT-6 Luna) ran the review B prompt, asked for no command or edit, cost 1.2 credits and found nothing.
- Fixes to my project after Radostin's review: the agent wrote every change in the branch `ex5-review`. For R1, R2, R3, R4, R6, R8, R9, R10 and R14 the failing test went first as `test(Rn)` and CI was red for each before `fix(Rn)` went green.
- My calls on the fixes:
  - DEMO_PASSWORD for R1.
  - R7 accepted as a known risk.
  - For R3, two old tests were moving their clock past the seed's events; I approved changing their setup (`b37415f`), with no assertion changed.
- Disputed: R5's "only 3 screenshots": all 10 were in git at `6757ce4`; the agent added a test that checks it.
- Checked by the agent: transparencyreport.google.com marks my live site as unsafe (R14), 2026-12-06.
- Not done yet, my part: `DEMO_PASSWORD` in Render, the Search Console verification and review request, the live checks after the deploy, my own manual review of Radostin's project, three UI.md items checked by hand, DEFENSE.md.

## 2026-12-06 (afternoon) / 2026-12-08 · Exercise 5, the live checks and my manual review, with the chat assistant (Claude)
- Done by me on the live site, with my own accounts:
  - I set `DEMO_PASSWORD` in Render; the logs show the demo accounts locked at 11:49 and on my password at 12:18;
  - the old demo password is refused;
  - `POST /api/events/5/registrations` gave 409;
  - the three headers are on the responses.
- R14:
  - I verified the site in Google Search Console with the file in `GOOGLE_SITE_VERIFICATION`;
  - "Security issues" showed "Deceptive pages" with no sample URLs;
  - I requested a review on 2026-12-06. The agent gave me the steps and the text of the request.
- UI.md: I checked the keyboard flow, 380 px and the labels by hand.
  - At first I read the DevTools resize handle as a horizontal scrollbar. The agent measured `scrollWidth` = 380 on a local copy, and my second look at 380 px showed no scrollbar.
  - The agent wrote the "checked by hand" lines from my answers.
- Manual review of Radostin's project:
  - the agent pointed me to four places with links, and I looked at each and answered;
  - it wrote the text in `REVIEW.md` from my answers and says so there;
  - I had asked it to write the whole section for me; it declined to present it as mine.
- Radostin accepted all of my R1–R17 (nine fixed, the rest recorded as gaps) and corrected his own R5 after my dispute (`2bdb002` in his repo).
- The agent also fixed `SPEC.md`, which still named Gemini 2.5 Flash.

## 2026-12-11 · `.env` out of the codespace, and a test run that was too slow for the check, with the chat assistant (Claude)
- I moved the values from my codespace's `.env` into Codespaces secrets and typed them in GitHub myself.
  - The agent gave me a command that compares `.env` with the loaded environment and prints only OK, ЛИПСВА or РАЗЛИЧНА, never a value: all OK except `PORT`, which defaults to 3000.
  - Then I moved `.env` out of the repository; `npm start` came up with "Demo accounts: password from DEMO_PASSWORD".
- `node checks/project.mjs` then passed ex4, but ex3 failed on "the test suite passes".
  - `time npm test` in my codespace: 209 of 209 passed in 3 min 14 s. The check gives `npm test` at most 180 s.
- The agent changed the `test` script in `package.json` to `--test-concurrency=2`. On a 2-core machine Node runs one test file at a time by default (cores − 1).
  - In the agent's own 2-core sandbox this took the run from 2 min 23 s to 1 min 41 s, with 209 of 209 passing; 3 files at a time was no faster.
  - No test and no check was changed.
