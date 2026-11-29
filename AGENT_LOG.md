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
