# UI checklist

<!-- Exercise 4 hands this in. Tick an item only when you have checked it, and replace
     the "how I checked" line with what you actually did. An unticked box is not a
     failure: it is a gap you then write into READINESS.md. A ticked box you cannot
     demonstrate at the defence is worse than an unticked one. -->

"Modern" is not a style. It is a short list of things a user notices when they are
missing: the screen tells you what is happening, you can get through it with a keyboard,
the text is readable, and nothing jumps around while it loads.

## Layout and typography

- [x] **One spacing scale and one type scale.** Sizes come from a small set of design tokens, not from numbers typed where they were needed.
  - how I checked: Агент (Claude), локален преглед на PGlite с headless Chrome, 2026-12-03: every margin, padding, gap and font size in `public/styles.css` is a `--space-*` or `--text-*` token. The exceptions are layout sizes, not spacing: `main` is 40rem wide, the lists keep 12rem, the outline is 3px and the skeleton lines are 1rem and 1.75rem tall.
- [x] **Responsive at 380, 768 and 1280 pixels wide.** No horizontal scrollbar, no text running under another element.
  - how I checked: Агент (Claude), локален преглед на PGlite с headless Chrome, 2026-12-03: opened `/events`, `/events/1`, `/organizer/events/new` and `/my-events` at each width; `document.documentElement.scrollWidth` was never wider than the window. Screenshot at 380: `ui/event-member-380.png`.
  - checked by hand: Иван, 2026-12-06, живият сайт, Chrome DevTools при ширина 380: `/login` и `/events` се събират без хоризонтална лента; менюто и Sign out минават на нов ред.
- [x] **Nothing jumps while the page loads.** Images and cards reserve their space before their content arrives.
  - how I checked: Агент (Claude), локален преглед на PGlite с headless Chrome, 2026-12-03: every `/api/` answer held back 1.5 s, the layout-shift total (CLS) from a PerformanceObserver was 0 on `/events`, `/events/1`, `/my-events` and `/organizer/events/new`. The event page shows a grey skeleton the size of the card.

## The four states, on every screen

A screen that only handles "it worked" is a screen that lies to the user on the day it matters.

- [x] **Loading.** Something tells the user the app is working, within about 100 ms.
  - how I checked: Агент (Claude), локален преглед на PGlite с headless Chrome, 2026-12-03: `/api/events` held back 3 s; "Loading events…" is in the HTML itself, so it is on screen before any request. `ui/events-loading.png`.
- [x] **Empty.** The screen says what this list is for and what to do next, instead of showing nothing.
  - how I checked: Агент (Claude), локален преглед на PGlite с headless Chrome, 2026-12-03: a database with no events: "No upcoming events yet" and what the list is for. `ui/events-empty.png`.
- [x] **Error.** A sentence a person can read. Never a raw JSON body, never a stack trace, never just "Error".
  - how I checked: Агент (Claude), локален преглед на PGlite с headless Chrome, 2026-12-03: `/api/events` cut off in the browser: "Could not reach the server, try again" and a Try again button. `ui/events-error.png`.
- [x] **Success.** The user can see that what they did took effect, without reloading the page to find out.
  - how I checked: Агент (Claude), локален преглед на PGlite с headless Chrome, 2026-12-03: Sign up on "Vitosha day hike": "You are signed up", the button turns into "Signed up" and the free places drop from 20 to 19 without a reload. `ui/events-success.png`.

## Keyboard and accessibility

- [x] **The main flow works with the keyboard alone.** Sign in, do the core action, sign out, without touching the mouse.
  - how I checked: Агент (Claude), локален преглед на PGlite с headless Chrome, 2026-12-03: only Tab, typing and Enter: signed in as Georgi, tabbed to "Sign up for Line-follower workshop", Enter showed "You are signed up", then Sign out with Enter landed on `/login`.
  - checked by hand: Иван, 2026-12-06, живият сайт: само с Tab, писане и Enter влязох като Георги, записах се за събитие („You are signed up“) и излязох със Sign out до `/login`. Рамката на фокуса се виждаше на всеки елемент.
- [x] **The focused element is visible.** A `:focus-visible` outline that is not switched off.
  - how I checked: Агент (Claude), локален преглед на PGlite с headless Chrome, 2026-12-03: the focused Sign up button had a computed outline of `solid 3px` (`:focus-visible` in `styles.css`, colour `--focus`).
- [x] **Text contrast is at least 4.5:1.** Name the tool you measured with.
  - how I checked: Агент (Claude), локален преглед на PGlite с headless Chrome, 2026-12-03: the WCAG 2 contrast formula in a small Python script over every text and background pair in `styles.css`, light and dark. The lowest is 6.32:1 (accent links on the page background, light); muted text is 6.83:1.
  - checked by hand: Иван, 2026-12-08, живият сайт `/login` в светлия режим, Chrome DevTools (Inspect, балончето Contrast): заглавието 15.86, „Email“ 17.01, бледият текст „Or use your Google account…“ (`p.muted`, #55565B) 7.32, бутонът „Sign in“ (бяло на #1F4FD1) 6.78, „Sign in with Google“ (#1F4FD1) 6.78. Всички над 4.5.
- [x] **Every input has a label** a screen reader reads, not just placeholder text.
  - how I checked: Агент (Claude), локален преглед на PGlite с headless Chrome, 2026-12-03: no `input`, `select` or `textarea` without `labels` on `/login`, `/my-events` and `/organizer/events/new` (checked with `element.labels` in the browser).
  - checked by hand: Иван, 2026-12-06, живият сайт: на `/login` клик върху „Email“ и „Password“ слага курсора в съответното поле.
- [x] **The page has a correct `<title>` and `lang`.**
  - how I checked: Агент (Claude), локален преглед на PGlite с headless Chrome, 2026-12-03: every page has `lang="en"`; the titles are "Sign in · Club Organiser", "Upcoming events · …", "<event title> · …" (set from the event), "New event · …", "My events · …".
- [x] **Touch targets are at least 44 pixels.**
  - how I checked: Агент (Claude), локален преглед на PGlite с headless Chrome, 2026-12-03: measured every visible link, button and field with `getBoundingClientRect()`. The event titles on `/events` were 24 px tall, so they got `min-height: var(--tap)`; after that nothing is under 44 px.

## The model feature

- [x] **It shows that it is thinking.** A model call is slow and a free service may have been asleep; a frozen button is the worst possible answer.
  - how I checked: Агент (Claude), локален преглед на PGlite с headless Chrome, 2026-12-03: a fake model that answers after 2.5 s: the button says "Reading the announcement…" and the line under it says it can take up to 10 seconds. `ui/model-thinking.png`.
- [x] **It shows when it failed,** and the rest of the screen still works.
  - how I checked: Агент (Claude), локален преглед на PGlite с headless Chrome, 2026-12-03: a fake model that answers 429: "Fill in the event yourself: the model could not help this time", and the form below stays usable. `ui/model-failed.png`.
- [x] **The user can tell the model's suggestion from a fact.** It is labelled as a suggestion, not presented as data the app knows.
  - how I checked: Агент (Claude), локален преглед на PGlite с headless Chrome, 2026-12-03: each filled field gets a "suggested, check it" tag, which disappears as soon as the organizer edits that field; nothing is saved until "Create event". `ui/model-suggestion.png`.

## Decisions

- [x] **Dark mode, or a written decision not to have one.**
  - what I decided and why: the app follows the system setting with `prefers-color-scheme: dark` and its own dark palette (in `styles.css` since Exercise 2), so nobody has to find a switch. Every dark pair passes 4.5:1 as well (lowest 8.06:1).

## Evidence

<!-- Screenshots of at least the four states of one screen, and of the model feature
     thinking and failing. A link to them is enough; they do not have to be in the repo. -->

The screenshots below were taken by the agent on 2026-12-03 in a local preview (PGlite, a fake model).
On the live site on the same day I saw the model feature fail for real (Gemini answered 404, then 400:
the form showed "Fill in the event yourself" and kept working), and then succeed after the fix
("rapid chess night", 20.12.2026 19:00, Room 1234, 12, every field tagged "suggested, check it").

The four states of `/events`:

![loading](ui/events-loading.png)
![content](ui/events-content.png)
![empty](ui/events-empty.png)
![error](ui/events-error.png)
![success: signed up without a reload](ui/events-success.png)

The model feature:

![thinking](ui/model-thinking.png)
![a suggestion, every field marked](ui/model-suggestion.png)
![failed: the note, and the form still works](ui/model-failed.png)

The event page, as the organizer (with the sign-ups) and as a member at 380 px (without them):

![organizer](ui/event-organizer.png)
![member at 380 px](ui/event-member-380.png)
