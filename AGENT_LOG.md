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
