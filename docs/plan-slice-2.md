# План: Slice 2, записване за събитие и отказ

Обхват: AC-1–AC-4 и AC-16–AC-22 от `SPEC.md`. До slice 3 всеки влязъл потребител е член. `AGENT_LOG.md`, `.env` и `.mcp.json` не се пипат.

## Миграция `migrations/003_registrations_guard.sql`
- `CREATE INDEX registrations_user_id ON registrations(user_id)` за „My events“.
- Тригер `registrations_capacity`, `BEFORE INSERT ON registrations`: когато `(SELECT COUNT(*) FROM registrations WHERE event_id = NEW.event_id) >= (SELECT capacity FROM events WHERE id = NEW.event_id)`, изпълнява `RAISE(ABORT, 'event full')`. Така правилото се пази и при грешка в кода. Seed данните са под лимита. `001` и `002` не се пипат.

## Endpoints (`requireApiUser`, грешките са `{ "error": "..." }`)
| Метод и път | Кодове |
|---|---|
| `POST /api/events/:id/registrations` | 201 `{ registration, freePlaces, message: "You are signed up" }` · 401 · 404 няма такова събитие · 409 „This event is full“ · 409 „You are already signed up“ · 500 |
| `DELETE /api/registrations/:id` | 204 · 401 · 403 чуждо записване · 404 няма такова · 500 |
| `GET /api/my/registrations` | 200 · 401 |
| `GET /api/events/:id` | 200 · 401 · 404 (за `find_event`) |
| `GET /api/events` | 200, всяко събитие получава и `myRegistrationId` (null или id) |
| `GET /my-events` (страница) | 200 · 302 към `/login` |

## Услуга `src/services/registrations.js`: `createRegistrationsService(db, { now })`
- `signUp(userId, eventId)` в `BEGIN IMMEDIATE` (уеб сървърът и MCP пишат в един файл): събитието съществува (иначе 404) → не е вече записан (иначе „You are already signed up“) → `taken < capacity` (иначе „This event is full“) → INSERT. Грешката `event full` от тригера също става „This event is full“, а UNIQUE грешката става „You are already signed up“.
- `cancel(userId, registrationId)`: 404, ако записването го няма; 403, ако `user_id ≠ userId`.
- `listMine(userId)`.
- SQL има само в `src/data/registrations.js` и `src/data/events.js` (`findById`). Превръщането на кодовете в статуси е в `src/routes/service-errors.js`.
- Права: `userId` идва само от `req.user.id` или от потребителя зад `MCP_TOKEN`, никога от тялото на заявката.

## UI
- `public/signup-result.mjs` е ES модул без DOM. `signUp(eventId, fetchFn)` връща `{ ok, text, freePlaces, registrationId }`. Текстовете: „You are signed up“ при 201; съобщението на сървъра при 409/404; пренасочване при 401; „Could not reach the server, try again“ при мрежова грешка.
- `events.js` става `type="module"` и ползва този модул. Състояния на бутона: Sign up → Signing up… (заключен) → Signed up; при пълно събитие е заключен с надпис „Full“. Свободните места се обновяват без презареждане, съобщението излиза в aria-live зона.
- `/my-events` има състояния за зареждане, празно (с връзка към `/events`), грешка с „Try again“ и списък с „Cancel“. След отказ редът изчезва и се показва „Sign-up cancelled“.

## MCP (`mcp-server/server.js`)
`createHandler({ user, services })` се изнася с `module.exports`, а stdio цикълът тръгва само при `require.main === module`. При старт: `openDatabase()` → `createAuthService().userForSession(process.env.MCP_TOKEN)`.
- `list_upcoming_events` вика `eventsService.listUpcoming()`.
- `find_event` вика `eventsService.getEvent(id)`.
- `sign_up_for_event` вика `registrationsService.signUp(user.id, id)`.

ServiceError става `isError: true` със същото съобщение. Без валиден токен отговорът е `isError` „Sign in: MCP_TOKEN is missing or expired“. `find_lecture` и `list_clubs` остават, а `check.mjs` трябва да минава както досега.

## Стъпки, по един commit за всяка
1. **Миграция 003.** Тест в нов файл: тригерът отказва INSERT в пълно събитие, а индексът съществува.
2. **Услуга `signUp`.** Първо тестовете AC-2/AC-17 и AC-3/AC-18 в `test/registrations.service.test.js`. Пускам `npm test` и ти показвам, че падат. После функцията и пак `npm test`, за да покажа, че минават. В същата стъпка добавям и тестове за успех, за несъществуващо събитие и за грешката от тригера, за да е покрита цялата услуга.
3. **Маршрути** с API тестове в `test/registrations.test.js`: AC-1, AC-2, AC-3, AC-4, AC-17, AC-18, AC-20. Тук `cancel` търси записването по id и потребител, затова чуждо записване не се трие и отговорът е 404. Така и този commit е безопасен.
4. **Права.** AC-16: POST без сесия дава 401, броят редове не се променя. AC-19: DELETE на чуждо записване дава 403 (вместо 404 от стъпка 3), редът остава. API тест за всеки.
5. **Sign up на `/events`.** AC-21: `test/signup-result.test.js` зарежда модула с `import()` и подава фалшив `fetch` за успех, за 409 и за `TypeError`. Видимата част проверяваш ти ръчно в браузъра.
6. **`/my-events` с Cancel.** Тест: страницата дава 302 без сесия и 200 със сесия.
7. **MCP инструментите.** AC-22 в `test/mcp.test.js`: в база в паметта събитие 4 се запълва, `sign_up_for_event` връща `isError: true` и „This event is full“, редовете не се менят. Освен това: двата инструмента за четене, липсващ токен, и че `find_lecture` и `list_clubs` работят. Пускам `check.mjs`. Преди commit ти показвам текста за Traceability в `SPEC.md` и реда за `MCP_TOKEN` в `AGENTS.md` и ги записвам само след одобрението ти.

Не пипам съществуващите файлове в `test/`. Не правя commit без твое разрешение за всяка стъпка.
