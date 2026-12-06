# Readiness report: Club Organiser

## 1. Live URL and how to verify it
https://webdev-121326003.onrender.com

- `/health` отговаря `{"status":"ok","db":"ok"}`.
- Влез като `maria@example.com` с паролата от README.md (тестов акаунт без истински данни), отвори „Vitosha day hike“ и натисни Sign up: бутонът става „Signed up“, а свободните места намаляват с едно.
- Натисни „Sign in with Google“ в прозорец без запазени данни: минаваш през страницата на Google и се връщаш в `/events` вече влязъл.

How I checked: на 2026-12-03 отворих адреса в прозорец Incognito: страницата за вход дойде по https без предупреждение. `curl -s https://webdev-121326003.onrender.com/health` върна `{"status":"ok","db":"ok"}`. Влязох с Google като `Tcochev3@gmail.com` и се озовах в `/events`.
Заспала услуга: на 2026-12-04 в 12:43:23 UTC браузърът на агента отвори `/login` и Render показа своя екран „Service waking up“; в 12:43:49 пишеше „almost live“, а страницата дойде няколко секунди след това, около 30 s общо. Следващите заявки идват веднага.

## 2. Environment variables

| Име | За какво служи | Откъде идва стойността | Тайна |
|---|---|---|---|
| `DATABASE_URL` | адрес на базата в Neon; без него приложението не тръгва | Neon → проектът → Connect (пряката връзка, не pooled) | да |
| `PORT` | портът, на който слуша | задава го Render; локално 3000 | не |
| `PUBLIC_BASE_URL` | адресът, към който Google връща потребителя (`…/api/auth/google/callback`) | адресът на услугата в Render | не |
| `GOOGLE_CLIENT_ID` | OAuth клиентът за „Sign in with Google“ | Google Cloud, проект `club-organiser` → Google Auth Platform → Clients | не, но не е за раздаване |
| `GOOGLE_CLIENT_SECRET` | тайната на същия клиент | същото място, показва се само при създаване | да |
| `GEMINI_API_KEY` | ключ за „Suggest from announcement“; без него формата казва „Fill in the event yourself“ | aistudio.google.com → API keys | да |
| `MODEL_NAME` | кой модел; по подразбиране `gemini-3.5-flash-lite` | избран от мен (виж раздел 8) | не |
| `MCP_TOKEN` | само за MCP сървъра: стойността на бисквитката `sid` | влизане в приложението | да |
| `DEMO_PASSWORD` | паролата на двата демо акаунта (организатори); без нея те не влизат с парола (упр. 5, R1) | избрана от мен, поне 12 знака | да |
| `GOOGLE_SITE_VERIFICATION` | името на файла, с който Google Search Console проверява, че сайтът е мой (упр. 5, R14) | Search Console → проверка с HTML файл | не |

Няма `SESSION_SECRET`: бисквитката `sid` не е подписана, а е случаен токен от 32 байта, и в базата се пази само неговият SHA-256 хеш.

How I checked: `src/config.js` чете всички освен `MCP_TOKEN` (`mcp-server/server.js`) и ключа за модела (`src/services/announcement.js`). В Render са въведени `DATABASE_URL`, `PUBLIC_BASE_URL`, `MODEL_NAME`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` и `GEMINI_API_KEY`, никоя в git. Тестът в `test/config.test.js` пуска сървъра без `DATABASE_URL` и вижда `missing DATABASE_URL: see .env.example`.
Агентът пусна `DATABASE_URL= node src/server.js`: последният ред е `missing DATABASE_URL: see .env.example`, изходен код 1.

## 3. What happens when things fail

| Какво се чупи | Какво вижда потребителят | Какво прави приложението |
| --- | --- | --- |
| Базата не отговаря | „Something went wrong on our side. Try again in a moment.“ и връзка към събитията | `/health` дава 503 `{"status":"error","db":"down"}`; подробностите (`AggregateError [ECONNREFUSED]`) отиват само в лога; миграциите се опитват пак на всеки 30 s |
| Commit с паднали тестове | нищо: живият сайт остава на последната зелена версия | Auto-Deploy е „After CI Checks Pass“ |
| Лош deploy | за ~15 s сайтът е на избраната по-стара версия | Rollback в Render → Events: 10,4 s по Render; Render изключва Auto-Deploy, връщам го на „After CI Checks Pass“ |
| Счупен JSON | 400 и „The request could not be read. Check what was sent and try again.“ | грешката не стига до отговора |
| Валидно тяло без вход | 401 и „Sign in to continue.“ | услугата изобщо не се вика |
| Gemini е спрял, бави се, дава 429 или не познава модела | „Fill in the event yourself: the model could not help this time.“, формата работи | заявката се прекъсва след 10 s; в лога: `The model did not answer: …` с причината от Google |
| Услугата спи (безплатен Render) | до ~50 s нищо, после страницата | Render пуска контейнера наново |

How I checked:
- База: `docker run --rm -it -p 3000:3000 --env-file .env -e DATABASE_URL=$BAD myapp` с `BAD=postgresql://user:wrong@localhost:5432/none`; `curl -s -i http://localhost:3000/health` върна `HTTP/1.1 503 Service Unavailable` и `{"status":"error","db":"down"}`; в браузъра излезе изречението от таблицата.
- CI като преграда: смених очаквана стойност в `test/config.test.js` (3000 → 3001), commit `959f044`: CI #18 червен и в Render → Events няма deploy за него. Върнах я, commit `a529b85`: CI #19 зелен и Render го публикува в 14:26.
- Счупен JSON и празно тяло: двата `curl -s -i -X POST` към `/api/login` и `/api/events` на живия сайт върнаха `HTTP/2 400` и `HTTP/2 401`.
- Rollback (2026-12-04): видима промяна в заглавието на `/login` (commit `70a0bce`, „Sign in to Club Organiser!“), после commit `f4e2798`, който я маха. В 14:52:56 в Render → Events → **Rollback** до deploy-а на `70a0bce`: Render отчете DURATION 10,4 s („Rolled back by you via Dashboard“), а живият `/login` показа удивителната в 14:53:11, около 15 s след натискането. Auto-Deploy беше станал **Off**; върнах го на **After CI Checks Pass** и с **Manual Deploy → Deploy latest commit** сайтът беше пак на `f4e2798` в 14:54:46. Действията в Render ги направи агентът във вградения браузър на моя компютър, с мое разрешение, след като аз влязох в Render.
- Gemini: на живия сайт моделът наистина отказа два пъти: `gemini-2.5-flash` отговори 404, а `gemini-3.5-flash-lite` отговори 400 на настройката `thinkingBudget: 0`. И двата пъти формата показа бележката и продължи да работи.

## 4. Four states of one screen
Екранът е `/my-events`.

- Зареждане: „Loading your sign-ups…“, в самия HTML, така че е на екрана преди всяка заявка.
- Съдържание: записванията на Мария, всяко с бутон Cancel.
- Празно: потребител без записвания (моят нов Google акаунт) вижда „You have not signed up for any upcoming events.“, какво ще има тук и връзка към събитията.
- Грешка: „Could not reach the server, try again“ и бутон Try again.

How I checked: не на живия сайт, а в локален преглед на агента (същият код, PGlite вместо Neon) с headless Chrome на 2026-12-03: `/api/…` задържан 3 s (зареждане), прекъснат (грешка), база без записвания (празно). Снимките са в `docs/ui/` (снимани на `/events`, който има същите четири състояния). На живия сайт съм виждал само съдържанието; зареждането, празното и грешката не съм ги снимал там.

## 5. Request waterfall
На живия сайт, като Мария, `/events`, 2026-12-04 в 14:58, услугата будна: **9 заявки, Finish 266 ms** (DOMContentLoaded 201 ms). Кешът не е изключен: скриптовете се проверяват отново и идват като 304 (по 300 байта), затова времето е без самото сваляне. Кои чакат:

| Заявка | Тръгва (ms) | Свършва (ms) | Чака |
|---|---|---|---|
| `/events` (HTML) | 0 | 73 | нищо |
| `styles.css`, `sign-out.js`, `events.js`, `nav.js` | 78 | 137–144 | HTML-а |
| `signup-result.mjs` | 140 | 199 | `events.js`, който го импортира |
| `/api/events`, `/api/my/registrations`, `/api/me/clubs` | 200–201 | 260–266 | `signup-result.mjs`: заявките тръгват чак когато скриптът е готов |

How I checked: агентът прочете `performance.getEntriesByType('navigation' / 'resource')` във вградения браузър, след като аз влязох като Мария. Най-дългата верига е 4 стъпки: HTML → `events.js` → `signup-result.mjs` → `/api/events`. Следваща стъпка, ако някога е бавно: `<link rel="modulepreload">` за `signup-result.mjs`, за да не чака `events.js`.

Локалното измерване на агента от 2026-12-03 даде същото: 9 заявки и същата верига. HTML → `styles.css`, `events.js`, `sign-out.js`, `nav.js` едновременно → `signup-result.mjs` чака `events.js`, защото той го импортира → `/api/events`, `/api/my/registrations` и `/api/me/clubs` тръгват едновременно, но чак след скриптовете. Най-дългата верига е 4 стъпки: HTML → `events.js` → `signup-result.mjs` → `/api/events`.

## 6. Security basics checked

- HTTPS навсякъде: Render дава https; бисквитките са `Secure`, защото приложението вижда https зад proxy-то (`trust proxy`).
- Бисквитката `sid`: `HttpOnly` (JavaScript на страницата не може да я прочете, така XSS не може да я открадне), `SameSite=Lax` (не се праща при POST от чужд сайт, което спира CSRF към API-то), `Secure` (само по https), `Path=/`, изтича след 7 дни, а Sign out я изтрива и на сървъра.
- Бисквитката `google_signin`: `HttpOnly`, `SameSite=Lax`, `Path=/api/auth/google`, 10 минути. Държи `state`, който спира login CSRF, и PKCE `verifier`, без който откраднат code не върши работа.

Всеки endpoint, който пише:

| Endpoint | Отказ без вход | Отказ на влязъл, който не е собственик |
| --- | --- | --- |
| `POST /api/events/:id/registrations` | `requireApiUser`, `src/routes/registrations.js` | няма чужд запис: потребителят идва от сесията, никога от тялото |
| `DELETE /api/registrations/:id` | `requireApiUser` | `row.user_id !== userId` → 403, `cancel` в `src/services/registrations.js` (AC-19) |
| `POST /api/events` | `requireApiUser`, `src/routes/organizer.js` | `assertOrganizer` в `createEvent` → 403 (AC-5) |
| `PATCH /api/events/:id` | `requireApiUser` | `assertOrganizer(userId, row.club_id)` в `updateEvent` → 403 (AC-7) |
| `POST /api/events/suggestion` | `requireApiUser`, `src/routes/suggestion.js` | член, който не организира клуб → 403 |
| `POST /api/logout` | без сесия не трие нищо | трие само сесията от собствената бисквитка |

How I checked:
- На живия сайт влязох като Георги и в DevTools → Console пуснах `fetch('/api/registrations/1', { method: 'DELETE' })` срещу записването на Мария: `403 {"error":"You can only cancel your own sign-up."}`, и то остана.
- Без вход `POST /api/events` върна 401 (раздел 3).
- Агентът претърси файловете и цялата история на git (27 commit-а) с двете команди от упражнението и с шаблони за ключове на Google, Neon и GitHub: само редове с код, нито една истинска стойност.

- Моето търсене, 2026-12-04: git log -p | grep -i -E "secret|password|token|api_key" показа само имена на променливи, празни и примерни стойности (GEMINI_API_KEY=, postgresql://user:password@ep-example…), фалшиви стойности в тестовете (clientSecret: 'shh'), демо паролата от README и шаблоните в checks/lib.mjs

## 7. Known gaps, ranked by risk

Поправени в упражнение 5 след рецензията на Радостин (`REVIEW.md`, раздел „Отговори“): лимит на входа (R4), записване за минало събитие (R2), лимит на предложенията (R8), изтеклите сесии (R9), заглавките срещу вграждане (R10), публикуваната демо парола (R1), редакция на минало събитие (R3) и заключването при промяна на лимита (R6).

1. **Google Safe Browsing маркира сайта като опасен** (R14). Chrome показва червен екран при входа с Google. Проверено на 2026-12-06 на transparencyreport.google.com: „Some pages on this site are unsafe“.
   Следваща стъпка: проверка на собствеността в Google Search Console с файла от `GOOGLE_SITE_VERIFICATION` и искане за преглед.
2. **`MCP_TOKEN` е цяла уеб сесия** (R7, приет като известен риск). Който вземе токена, може за 7 дни всичко, което собственикът му може в браузъра, включително действията на организатор, които MCP нарочно не предлага. Пази се само в Codespaces secret или в `.env`, никога в git или в чат.
   Следваща стъпка, ако MCP стане по-важен: отделен токен само за MCP, със собствен срок и права.
3. **Лимитите живеят в паметта на процеса.** Лимитът на входа (5 грешни пароли за 15 минути) и на предложенията (20 на час) се нулират при рестарт или deploy и не се споделят между няколко копия. В Render върви едно копие.
4. **Моделът може да изчезне под нас.** На 2026-12-03 `gemini-2.5-flash` започна да отговаря 404 на нов ключ, без промяна в кода. Приложението оцеля заради резервния вариант и защото моделът е в `MODEL_NAME`.
   Следваща стъпка: при смяна на ключ да пробвам предложението веднага; да следя `The model did not answer` в логовете.
5. **Безплатният Render заспива** след 15 минути без трафик, а Neon спира изчисленията: първата заявка след пауза отнема до около минута.
6. **MCP сървърът не е качен** (виж раздел 9).

## 8. Model feature
- **What leaves the app:** само текстът на обявата, който организаторът поставя, и днешната дата. Нищо за членовете (имена, адреси, записвания). На безплатния план Google използва заявките, за да подобрява продуктите си, затова в обявата не се слагат лични данни.
- **Cost per request:** AI Studio → Dashboard → Usage, проект club-organiser, 28 дни, видяно на 2026-12-04: 9 заявки, 653 входни и 67 изходни токена. От тях 8 са отказите от 3 декември (4 × 404 и 4 × 400 в логовете на Render) и 1 е успешното предложение. Най-много 653 входни и 67 изходни токена на предложение, тоест при цената на gemini-3.5-flash-lite от 2026-12-03 ($0.30 за 1M входни, $2.50 за 1M изходни) най-много около $0.00036 на предложение, около $0.36 за хиляда. На безплатния план е $0.
- **When the provider is down:** формата пише „Fill in the event yourself: the model could not help this time.“ и работи както обикновено. Нищо не се записва, докато организаторът не натисне „Create event“.

How I checked: на живия сайт обявата „Chess Club: rapid chess night on 20 December at 19:00 in Room 1234, 12 places. Bring a friend!“ попълни „rapid chess night“, 20.12.2026 19:00, Room 1234 и 12, всяко с етикет „suggested, check it“. Преди поправката моделът отказа (404, после 400) и видях бележката. Цената е от https://aistudio.google.com/docs/pricing на 2026-12-03.

## 9. MCP
- Инструменти: `list_upcoming_events`, `find_event`, `sign_up_for_event`, `list_registrations` и `find_lecture` и `list_clubs` от упражнение 1.
- Кой може да ги вика: който има `MCP_TOKEN`, тоест стойността на бисквитката `sid` на някой потребител. Токенът дава точно това, което този потребител може в браузъра, за 7 дни, защото всеки инструмент вика същата услуга като HTTP API-то. `list_registrations` отказва на член и на организатор на друг клуб.
- MCP сървърът **не е качен** в Render: той говори през stdio и е за агент на моя компютър или в codespace-а. Пуснат там с `DATABASE_URL` от Neon, той пише в същата база като сайта, през същите правила.

How I checked: `test/mcp.test.js` и `test/mcp-organizer.test.js` (инструмент, който вика услугата, и отказ на член), и CI задачата `mcp` на всеки push.
