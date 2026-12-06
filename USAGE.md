# Usage

One row per agent session. In Gemini CLI, type `/stats` before you quit and copy the input and output tokens. Copilot shows credits instead of tokens: write those in the credits column. The free tier charges nothing, so record what the session **would cost at the provider's published list price**, and note once below the table which price list you used. Leave the cost empty for rows that only show credits.

 Date | Tool | Input tokens | Output tokens | Credits (if no tokens) | List-price cost |
|---|---|---|---|---|---|
| 2026-11-29 | Claude (chat, claude.ai) | | | Subscription, no token counter | |
| 2026-11-29 | Claude Code | 2 200 | 651 | | $0.17 |
| 2026-11-29 | Claude Code (description experiment) | 1 700 | 275 | | $0.15 |
| 2026-11-29 | Claude (chat, claude.ai): spec and AGENTS.md | | | Subscription, no token counter | |
| 2026-11-29 | Claude Code: reads AGENTS.md | 1 300 | 706 | | $0.14 |
| 2026-11-29 | Claude Code: plan and slice 1 | 3 600 | 39 300 | | $1.87 |
| 2026-11-30 | Claude Code: dayjs test in auto mode | | | Not recorded: I quit before /usage | |
| 2026-11-30 | Claude Code: plan and slice 2 | 9 200 | 85 800 | | $4.48 |
| 2026-11-30 | Claude Code: slice 3, steps 1–2 | 3 800 | 20 800 | | $1.20 |
| 2026-11-30 | Claude (chat, claude.ai): exercise 3 | | | Subscription, no token counter | |
| 2026-11-30 | Claude (chat, cloud session): finishing exercise 3 on its own | | | Subscription, no token counter | |
| 2026-12-03 | Claude (chat, cloud session): exercise 4 code and drafts | | | Subscription, no token counter | |
| 2026-12-03 | Claude (chat, cloud session): exercise 4 deploy, live checks, two fixes, the drafts | | | Subscription, no token counter | |

Prices: Anthropic API list prices, as computed by `/usage` in Claude Code. The cost also includes cached tokens, which `/usage` lists separately: 353.5k cache read and 10.6k cache write in the first Claude Code session, 134.8k cache read and 14.9k cache write in the experiment.

Exercise 2 cached tokens: 22.7k read and 15.7k write (reads AGENTS.md), 2.4M read and 74.3k write (plan and slice 1).
Exercise 3 cached tokens: 8.0M read and 144.0k write (plan and slice 2), 1.5M read and 61.5k write (slice 3, steps 1–2).

| 2026-12-04 | Claude (chat, cloud session): exercise 4 rollback, waterfall, docs | | | Subscription, no token counter | || 2026-12-05 | Claude (chat, cloud session): exercise 5 review A of Radostin's project, REVIEW.md draft | | | Subscription, no token counter | |
| 2026-12-06 | Copilot Chat in Radostin's codespace (Copilot Free, Copilot Fusion → GPT-6 Luna): review B | | | 1.2 | |
| 2026-12-06 | Claude (chat, cloud session): exercise 5 review B on my computer, fixes for R1–R14 | | | Subscription, no token counter | |
