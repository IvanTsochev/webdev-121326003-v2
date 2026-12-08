# Defence notes

<!-- Exercise 5 writes this, before the defence, while the project is fresh.
     These are your own answers, in your own words. The question bank is on the course
     site under Resources → The defence. The committee will not ask whether an agent
     wrote the code; everyone in the room knows it did, and the course required it.
     It will ask whether the system is yours. -->

## What it does

<!-- Two sentences, then the demo. Who uses it, and for what. -->

Приложението се ползва от студенти, които искат да се запишат за събития на различни клубове: виждат предстоящите събития и свободните места, записват се и се отписват. Организаторите създават и редактират събития на своя клуб с лимит на местата и виждат кой се е записал.

## The three files I will open

<!-- Pick them now, not on the day. One should show a rule being enforced,
     one should show a boundary between layers, one is yours to choose. -->

1. `src/services/registrations.js`, защото там се виждат правилата, които съм описал, и проверките при записване. Интересно е и как се проверява, че двама не могат да заемат последното място едновременно.
2. `src/data/events.js`, защото тук е SQL-ът за събитията: само този слой знае как се пита Postgres.
3. `src/services/demo-accounts.js`, защото тук е поправката за R1 от рецензията на Радостин.

## Decisions I can defend

<!-- One paragraph each: what I chose, what I rejected, and what would change my mind.
     "The agent chose it" is not an answer. -->

- Stack: Node 22 с Express и обикновен HTML, CSS и JavaScript, без React. Не съм използвал React, защото при малък проект мисля, че не е ефективен и само ще ме затрудни. Бих го въвел, ако разширя проекта и имам нужда да преизползвам много компоненти.
- Where the rules live: в `src/services/`. Route-ът само чете заявката и връща статус. Правилата са в service-а, защото и HTTP route-овете, и MCP сървърът викат един и същ service, така че едно правило важи и за двете врати. Базата пази част от тях втори път (`UNIQUE (event_id, user_id)` и тригерът за капацитета), ако две заявки дойдат едновременно или в кода има грешка.
- Authentication and authorization: парола (bcrypt хеш) или вход с Google; сесията е `httpOnly` бисквитка, а дали си организатор се чете от таблицата `club_organizers`. Най-важно според мен е, че Google акаунт се свързва със съществуващ само ако Google е потвърдил имейла, иначе чужд човек би влязъл в моя акаунт. Ако приложението беше за повече хора, бих добавил two-factor authentication.
- The model, and why that one: `gemini-3.5-flash-lite`, защото мисля, че е идеален като безплатен вариант за бюджетен проект (около $0.00036 на заявка). Бих го сменил, ако приложението започне да се използва по-професионално.
- What the MCP server exposes, and what it deliberately does not: дава четене на събития, записване и списък на записаните (само за организатора на клуба). Не дава създаване и редакция на събития, за да ограничи какво може да направи агент: `MCP_TOKEN` е цялата ми сесия (R7), така че агент с токена действа от мое име, но не може да променя събития, само да чете и да ме записва.
- The database shape: таблиците `clubs`, `users`, `sessions`, `events`, `registrations` и `club_organizers`. Организаторите са в отделна таблица, а не колона `role` в `users`, защото един човек може да организира повече от един клуб.

## How I know it works

<!-- Evidence, not claims. Which tests prove which acceptance criteria, what the
     coverage numbers are and what they do not tell you, what you checked by hand. -->

Най-много ме убеждава, че всяко от 22-те изисквания (AC) в `SPEC.md` има тест с номера си в името, и че CI пуска всичко при всеки push. 100% coverage не ми казва много: това, че всеки ред е изпълнен, не значи, че тестът проверява правилното нещо.

- 209 теста, всеки със своя празна база (PGlite), така че никой тест не пипа Neon.
- Coverage на 2026-12-08: `src/services/` 100% редове, разклонения и функции; `src/` 96.5% редове.
- CI (`.github/workflows/`) пуска тестовете, coverage, MCP проверката и `SPEC.md` проверката при всеки push.
- На ръка, на живия сайт на 2026-12-06: старата демо парола се отказва, записване за минало събитие дава 409, а заглавките срещу вграждане са там (`REVIEW.md`). Проверих и три точки от `docs/UI.md`: клавиатура, 380 px и етикетите.

## What is wrong with it

<!-- List your gaps before the committee does. Ranked by risk, from READINESS.md. -->

Най-сериозно според мен е, че моделът може да изчезне: на 2026-12-03 `gemini-2.5-flash` спря да отговаря за нови ключове, без промяна в кода. Приложението оцеля заради резервния вариант и защото моделът е в `MODEL_NAME`.

Всички пропуски от `READINESS.md`, раздел 7:
1. Google Safe Browsing маркира сайта като опасен (R14). Поисках преглед в Search Console на 2026-12-06 и чакам отговор.
2. `MCP_TOKEN` е цялата ми уеб сесия (R7, приет риск).
3. Лимитите на входа и на модела са в паметта на процеса и се нулират при deploy.
4. Моделът може да изчезне (виж по-горе).
5. Безплатният Render заспива и първата заявка след пауза отнема до около минута.
6. MCP сървърът не е качен онлайн.

## The thing in this repository I did not write and cannot explain

<!-- Answer this one honestly, in writing, before the defence. Everybody has one.
     Finding it now means you either learn it or say so plainly on the day, and both
     of those go better than being shown it by somebody else. -->

`src/services/google-signin.js`: PKCE и проверката на токена от Google. Агентът го написа в упражнение 4 и днес не мога да обясня ред по ред какво прави. Ще го науча преди защитата.
