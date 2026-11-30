# План: Slice 3, организаторът

Обхват: AC-5, AC-6 и AC-7 от `SPEC.md` и MCP инструментът `list_registrations`. Без AC-8 (Google), AC-9 (модела) и AC-15 (Sign out). `AGENT_LOG.md`, `.env` и `.mcp.json` не се пипат.

## Миграция `migrations/004_club_organizers.sql`
- Таблица `club_organizers (club_id REFERENCES clubs(id) ON DELETE CASCADE, user_id REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY (club_id, user_id))`. Така един клуб може да има няколко организатори, а един човек може да организира няколко клуба. Всеки, който не е в таблицата за даден клуб, е член за този клуб.
- Индекс `club_organizers_user_id ON club_organizers(user_id)` за „кои клубове организирам“.
- Начални данни: Maria (1) е организатор на Chess Club (1), Georgi (2) е организатор на Robotics Club (2). Hiking Club (3) няма организатор. Нови потребители и събития не се добавят, защото `test/db.test.js` брои 2 потребители и 5 събития.
- Без тригер за лимита: правилото „лимитът не може да е под записаните“ се пази само в услугата. `001`–`003` не се пипат.

## Endpoints (`requireApiUser`, грешките са `{ "error": "..." }`)
| Метод и път | Кодове |
|---|---|
| `GET /api/me/clubs` | 200 `{ clubs: [{ id, name }] }` (празен списък за член) · 401 |
| `POST /api/events` тяло `{ clubId, title, startsAt, place, capacity }` | 201 `{ event }` · 400 нечетим JSON · 401 · 403 „You can only add events to a club you organise“ (и за несъществуващ `clubId`) · 422 невалидни данни · 500 |
| `PATCH /api/events/:id` тяло `{ title?, startsAt?, place?, capacity? }` | 200 `{ event }` · 401 · 403 „You can only edit events of a club you organise“ · 404 няма такова събитие · 422 невалидни данни · 500 |
| `GET /api/events/:id/registrations` | 200 `{ registrations: [{ id, name }] }` · 401 · 403 · 404 |
| `GET /events/:id`, `GET /organizer/events/new`, `GET /organizer/events/:id/edit` (страници) | 200 · 302 към `/login` |

422, когато: заглавието е празно или над 120 знака; `startsAt` не е валидна ISO дата или е в миналото; мястото е празно или над 120 знака; `capacity` не е цяло число от 1 до 1000; при PATCH лимитът е под броя записани. При POST проверката за организатор е първа, затова несъществуващ `clubId` дава 403 като чужд клуб. При PATCH `clubId` в тялото дава 422 „The club of an event cannot be changed“. Редът на проверките е 404 → 403 → 422, така че чужд човек не научава нищо от валидацията. Новият код `invalid_event` → 422 отива в `src/routes/service-errors.js`. `invalid_input` → 400 за входа остава както е.

## Услуга `src/services/organizer.js`: `createOrganizerService(db, { now })`
- `clubsOf(userId)`.
- `createEvent(userId, input)`: `assertOrganizer(userId, input.clubId)` (иначе `forbidden`) → `validateEvent(input, now)` (иначе `invalid_event`) → `events.insert`. Връща събитието във формата на `toEvent` от `events.js`.
- `updateEvent(userId, eventId, patch)`: `events.findById` (иначе `not_found`) → `assertOrganizer(userId, row.club_id)` → валидация на подадените полета и лимит ≥ записани → `events.update`.
- `listRegistrations(userId, eventId)`: `not_found` → `assertOrganizer` → `registrations.listByEvent`. Връща само име и id, без имейл.
- Правата: `clubId` за проверката идва от реда в базата, а не от тялото (освен при създаване, където се проверява самият той). `userId` идва само от `req.user.id` или от потребителя зад `MCP_TOKEN`.
- SQL: нов `src/data/organizers.js` (`isOrganizer`, `clubsOf`); в `src/data/events.js` `insert` и `update`; в `src/data/registrations.js` `listByEvent`. Нови маршрути в `src/routes/organizer.js`, монтирани в `src/app.js`.

## UI (`public/`, всеки екран с четирите състояния)
- `/events/:id` (`event.html`, `event.js`): зареждане „Loading event…“; грешка с „Try again“ (404 дава „There is no such event“); успех с детайлите и Sign up. Ако клубът на събитието е в `/api/me/clubs`, се зарежда и списъкът „Signed up“ с празно състояние „Nobody has signed up yet“ и бутон Edit. Член не вижда секцията и не прави заявка за нея. Картите на `/events` водят към тази страница.
- `/organizer/events/new` и `/organizer/events/:id/edit` (`event-form.html`, `event-form.js`): зареждане на клубовете, а при edit и на събитието; празно състояние за член: „You do not organise a club yet“ без форма; грешка: съобщението от 422/403 до полето или над формата, полетата пазят въведеното; успех: „Event saved“ и връзка към `/events/:id`. Бутонът Save е заключен по време на заявката. Всяко поле има `<label>`, датата е `datetime-local` в часа на София и се праща като UTC.
- `public/event-form-result.mjs` е ES модул без DOM: `saveEvent(input, fetchFn)` връща `saved`, `invalid`, `forbidden`, `signed-out` или `unreachable`.
- На `/events` връзка „New event“ само ако `/api/me/clubs` не е празен. Сървърът пак проверява всичко.

## MCP (`mcp-server/server.js`)
`list_registrations` с вход `{ id }` вика `organizer.listRegistrations(user.id, id)`. Член получава `isError` със същото „You can only see sign-ups of a club you organise“. Без токен е `isError` „Sign in first“. Описанието е над 20 знака, а `openServices` създава и `organizer`.

## Стъпки, по един commit за всяка
1. **Миграция 004.** Нов `test/migration-004.test.js`: таблицата, индексът и началните редове съществуват.
2. **Услуга, създаване.** Първо `test/organizer.service.test.js` с „AC-5 an organizer creates an event of their own club …“ и тестове за 403 (чужд и несъществуващ клуб) и всяко 422. Пускам `npm test` и ти показвам, че падат. После кодът и пак `npm test`.
3. **Услуга, редакция и списък.** Пак първо тестовете, после кода: „AC-7 an organizer who edits an event of another club is refused with forbidden and the row is unchanged“ и „AC-6 an organizer gets the sign-ups of an event of their club, a member is refused“, плюс 404, 422 и лимит под записаните. Това дава 100% покритие на услугата.
4. **Маршрути.** `test/organizer.test.js`: „AC-5 POST /api/events gives 201 and a row with the club's id; the event is in GET /api/events“, „AC-7 PATCH of another club's event gives 403 and the row is unchanged“, „AC-6 GET /api/events/:id/registrations gives the organizer 200 and a member 403“, плюс 401 за всеки endpoint, 404 и 422.
5. **`/events/:id`.** Страницата и тест: 302 без сесия, 200 със сесия. AC-6 във вида му проверяваш ти ръчно с Maria и Georgi.
6. **Формата.** `test/event-form-result.test.js`: „AC-5 …“ с фалшив `fetch` за 201, 422, 403, 401 и `TypeError`; страниците дават 302/200.
7. **MCP.** Преди тази стъпка те питам за одобрение, защото добавя инструмент. Нов `test/mcp-organizer.test.js`: „AC-6 list_registrations calls the same service function as the route …“, при което организаторът получава имената, а членът получава `isError: true`. Пускам `check.mjs`. Преди commit ти показвам редовете за Traceability в `SPEC.md` и ги записвам само след одобрението ти.

Новите правила за права (кой е организатор) са промяна в авторизацията, затова ги показвам преди стъпка 2. Не пипам съществуващите файлове в `test/`. Не правя commit без твое разрешение за всяка стъпка.
