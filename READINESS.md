# Readiness report: Club Organiser

> **Чернова от агента (Claude), 2026-12-03.** Курсът иска този доклад да е написан и проверен от мен (Иван).
> Агентът попълни фактите, които се виждат от кода и от локалните му проверки, и ги отбеляза с „Агентът:“.
> Всяко „TODO (Иван)“ е проверка, която правя сам на живия сайт; след това пренаписвам раздела със свои думи
> и махам тази бележка.

## 1. Live URL and how to verify it
TODO (Иван): `https://webdev-121326003.onrender.com` (сложи истинския адрес от Render, без наклонена черта накрая).

- Отвори `/health`: трябва да отговори `{"status":"ok","db":"ok"}`.
- Влез като `maria@example.com` с паролата от README.md (тестов акаунт, без истински данни), отвори „Vitosha day hike“ и натисни Sign up.
- Влез с „Sign in with Google“ в прозорец без запазени данни.

How I checked: TODO (Иван): отвори адреса в прозорец без запазени данни, мини трите стъпки и запиши колко отне първата заявка (Render спи след 15 минути) и колко втората.

## 2. Environment variables

| Име | За какво служи | Откъде идва стойността | Тайна |
|---|---|---|---|
| `DATABASE_URL` | адрес на базата в Neon; без него приложението не тръгва | Neon → проектът → Connect | да |
| `PORT` | портът, на който слуша | задава го Render; локално 3000 | не |
| `PUBLIC_BASE_URL` | адресът, към който Google връща потребителя (`…/api/auth/google/callback`) | адресът на услугата в Render | не |
| `GOOGLE_CLIENT_ID` | OAuth клиентът за „Sign in with Google“ | Google Cloud Console → Credentials | не (но не е за раздаване) |
| `GOOGLE_CLIENT_SECRET` | тайната на същия клиент | Google Cloud Console → Credentials | да |
| `GEMINI_API_KEY` | ключ за предложението от обява; без него формата казва „Fill in the event yourself“ | aistudio.google.com | да |
| `MODEL_NAME` | кой модел; по подразбиране `gemini-3.5-flash-lite` (`gemini-2.5-flash` дава 404 на нови ключове) | избран от мен | не |
| `MCP_TOKEN` | само за MCP сървъра: стойността на бисквитката `sid` | влизане в приложението | да |

Няма `SESSION_SECRET`: бисквитката `sid` не е подписана, а е случаен токен от 32 байта, и в базата се пази само неговият SHA-256 хеш.

How I checked: Агентът: `src/config.js` е единственото място, което чете тези променливи (с изключение на `MCP_TOKEN` в `mcp-server/server.js` и ключа за модела в `src/services/announcement.js`); тестът `npm start with an empty DATABASE_URL stops at once…` в `test/config.test.js` пуска сървъра без `DATABASE_URL` и вижда `missing DATABASE_URL: see .env.example` и код 1.
TODO (Иван): `DATABASE_URL= npm start` в codespace-а, и същото в Render: махни `DATABASE_URL`, deploy, виж реда в лога, върни я.

## 3. What happens when things fail

| Какво се чупи | Какво вижда потребителят | Какво прави приложението |
| --- | --- | --- |
| Базата не отговаря | TODO (Иван): какво показва страницата | `/health` дава 503 `{"status":"error","db":"down"}`; заявките, които четат сесията, дават 500 „Something went wrong on our side. Try again in a moment.“; миграциите се опитват пак на 30 s |
| Лош deploy | TODO (Иван) | Rollback в Render → Events; TODO (Иван): колко секунди отне |
| Счупен JSON | „The request could not be read. Check what was sent and try again.“ и 400 | грешката отива в лога, никога в отговора |
| Валидно тяло без вход | „Sign in to continue.“ и 401 | услугата изобщо не се вика |
| Gemini е спрял, бави се или дава 429 | „Fill in the event yourself“ до бутона; формата работи | след 10 s заявката се прекъсва |
| Услугата спи (безплатен Render) | до ~50 s нищо, после страницата | Render пуска контейнера наново |

How I checked: Агентът: `test/health.test.js` (база, която хвърля грешка → 503; счупен JSON → 400 без stack trace; неочаквана грешка → 500 и подробностите само в лога).
TODO (Иван): `docker run … -e DATABASE_URL=postgresql://user:wrong@localhost:5432/none myapp` и `curl -s -i http://localhost:3000/health`; rollback с хронометър; двете `curl` заявки към живия сайт от стъпка 10.

## 4. Four states of one screen
Екранът е `/events`.

- Зареждане: „Loading events…“ е в самия HTML, така че се вижда преди всяка заявка.
- Съдържание: картите със събитията.
- Празно: „No upcoming events yet.“ и за какво е списъкът.
- Грешка: „Could not reach the server, try again“ и бутон Try again.

How I checked: Агентът: локално, с headless Chrome: `/api/events` задържан 3 s, после прекъснат, и база без събития; снимките са в `docs/ui/`.
TODO (Иван): същото на живия сайт с DevTools → Network → Slow 4G, нов акаунт и Offline; смени снимките.

## 5. Request waterfall
Агентът, локално (кешът изключен): 9 заявки. `/events` (HTML) → `styles.css`, `events.js`, `sign-out.js`, `nav.js` едновременно → `signup-result.mjs` чака `events.js`, защото той го импортира → `/api/events`, `/api/my/registrations` и `/api/me/clubs` тръгват едновременно, но едва след като скриптовете са дошли. Най-дългата верига е 4 стъпки: HTML → `events.js` → `signup-result.mjs` → `/api/events`.

How I checked: TODO (Иван): на живия сайт, DevTools → Network → Disable cache, презареди `/events` и запиши броя заявки и Finish от долния ред.

## 6. Security basics checked

- HTTPS навсякъде: Render дава https; бисквитките са `Secure`, защото приложението вижда https зад proxy-то (`trust proxy`).
- Бисквитката `sid`: `HttpOnly` (JavaScript на страницата не може да я прочете, значи XSS не може да я открадне), `SameSite=Lax` (не се праща при POST от чужд сайт, което спира CSRF към API-то), `Secure` (само по https), `Path=/`, изтича след 7 дни, а изходът я изтрива и на сървъра.
- Бисквитката `google_signin`: `HttpOnly`, `SameSite=Lax`, `Path=/api/auth/google`, 10 минути; държи `state` (спира login CSRF) и PKCE `verifier` (откраднат code не става без него).

Всеки endpoint, който пише:

| Endpoint | Отказ без вход | Отказ на влязъл, който не е собственик |
| --- | --- | --- |
| `POST /api/events/:id/registrations` | `requireApiUser`, `src/routes/registrations.js` | няма чужд запис: потребителят идва от сесията, никога от тялото |
| `DELETE /api/registrations/:id` | `requireApiUser` | `row.user_id !== userId` → 403, `cancel` в `src/services/registrations.js` (AC-19) |
| `POST /api/events` | `requireApiUser`, `src/routes/organizer.js` | `assertOrganizer` в `createEvent` → 403 (AC-5) |
| `PATCH /api/events/:id` | `requireApiUser` | `assertOrganizer(userId, row.club_id)` в `updateEvent` → 403 (AC-7) |
| `POST /api/events/suggestion` | `requireApiUser`, `src/routes/suggestion.js` | член, който не организира клуб → 403 |
| `POST /api/logout` | няма какво да откаже: без сесия не трие нищо | трие само сесията от собствената бисквитка |

How I checked: Агентът: търсене на тайни във файловете и в цялата история на git (27 commit-а) с двете команди от упражнението и с шаблони за ключове на Google, Neon и GitHub: намерени са само редове с код (`password: form.password.value`, `const token = crypto…`), нито една истинска стойност. Тестовете за AC-5, AC-7, AC-16 и AC-19 пробват всеки отказ.
TODO (Иван): пусни сам `git log -p | grep -i -E "secret|password|token|api_key"`; на живия сайт влез като Georgi и опитай да изтриеш записването на Maria (`DELETE /api/registrations/<id>`); запиши какво се случи.

## 7. Known gaps, ranked by risk
TODO (Иван): подредбата е мое решение. Това е предложението на агента; провери всяко и го пренареди.

1. **Входът няма ограничение на опитите.** `POST /api/login` приема грешни пароли толкова бързо, колкото пристигат.
   Следваща стъпка: отказ за 15 минути след 10 грешни опита за един адрес, с тест.
   How I checked: TODO (Иван): цикъл с `curl` към живия сайт, брой 401 и време.
2. **Записване за събитие, което вече е започнало.** `/events` скрива миналите събития, но `POST /api/events/5/registrations` (събитие отпреди 10 дни) не се отказва от услугата.
   Следваща стъпка: правило в `signUp` и тест.
   How I checked: TODO (Иван): `curl` с бисквитката си към събитие 5.
3. **Предложението от модела няма ограничение.** Всеки организатор може да вика `POST /api/events/suggestion` без лимит, а безплатната квота на Gemini е обща.
   Следваща стъпка: най-много N заявки на минута на потребител.
4. **Безплатният Render заспива** след 15 минути без трафик, а Neon спира изчисленията: първата заявка след пауза отнема до около минута.
5. **Изтеклите сесии не се трият** от таблицата `sessions`; тя само расте.
6. **Няма заглавки за сигурност** като `Content-Security-Policy`.
7. **MCP сървърът не е качен** (виж раздел 9).

## 8. Model feature
- **What leaves the app:** само текстът на обявата, който организаторът е поставил, и днешната дата. Нищо за членовете (имена, адреси, записвания) не се изпраща. На безплатния план Google използва заявките, за да подобрява продуктите си, затова организаторът не бива да поставя лични данни в обявата.
- **Cost per request:** около 300 входни и 60 изходни токена (обява от ~5 реда), плюс малко „thinking“ токени: Gemini 3.5 Flash-Lite винаги мисли поне на ниво `minimal`, а тези токени се плащат като изходни. По цената на `gemini-3.5-flash-lite` на 2026-12-03 ($0.30 за 1M входни и $2.50 за 1M изходни токена, thinking включен, на платения план) това е около $0.0003 на предложение; на безплатния план е $0. TODO (Иван): в AI Studio → Usage виж колко токена е отнела една истинска заявка и смени числата.
- **When the provider is down:** формата пише „Fill in the event yourself: the model could not help this time.“ и работи както обикновено. Нищо не се записва, докато организаторът не натисне „Create event“.

How I checked: Агентът: тестовете в `test/announcement.service.test.js` (без ключ, timeout, 429, безсмислен отговор); локален преглед с фалшив модел, снимки `docs/ui/model-*.png`; цената е от https://aistudio.google.com/docs/pricing на 2026-12-03.
TODO (Иван): на живия сайт с ключ, без ключ (махни `GEMINI_API_KEY` в Render) и запиши какво видя.

## 9. MCP
- Инструменти: `list_upcoming_events`, `find_event`, `sign_up_for_event`, `list_registrations` (и `find_lecture`, `list_clubs` от упражнение 1).
- Кой може да ги вика: който има `MCP_TOKEN`, тоест стойността на бисквитката `sid` на някой потребител. Токенът дава точно това, което този потребител може в браузъра, за 7 дни, защото всеки инструмент вика същата услуга като HTTP API-то. `list_registrations` отказва на член и на организатор на друг клуб.
- MCP сървърът **не е качен** в Render: той говори през stdio и е за агент на собствения ми компютър или в codespace-а. Пуснат там срещу Neon, той пише в същата база.

How I checked: Агентът: `test/mcp.test.js` и `test/mcp-organizer.test.js`; CI задачата `mcp`.
TODO (Иван): пусни `npm run --silent mcp` в codespace-а с `MCP_TOKEN` и `DATABASE_URL` от secrets и извикай `list_upcoming_events` от Gemini CLI.
