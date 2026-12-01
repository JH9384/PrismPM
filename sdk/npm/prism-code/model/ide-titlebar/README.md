# Title bar table, version 1

2026-12-01. Model: `src/App.lex.tex`, written by `tools/gen_titlebar.py`. Proved with this checkout's prism-code by `../ide-prove-rule-app.mjs model/ide-titlebar 15`, rule-app starter, `PRISM_CODE_TIER=offline`. Nothing was sent to any server.

## What it decides

What each item of Holo Build's title bar and Run menu does. The IDE asks this table and carries out only the answer (`src/model-editor.js`, `wireTitlebar`). It is published with the other tables the IDE asks, in `terminal/tables.json` (`ide/tools/terminal-site.mjs`).

A request is three words: the item, whether a project is open, and whether an agent is there.

| Field | Values |
|---|---|
| item | other, newagent, agentpanel, settings, sidebar, panel, check, build, verify, run |
| project | no, yes |
| agent | no, yes |

| Answer | What the IDE does |
|---|---|
| hide | the item is not shown, and does nothing |
| newagent | the Holospace Agent's new chat (`holospace.newAgent`) |
| toggleagent | the agent's panel, shown or hidden |
| settings | the editor's settings |
| togglesidebar | the side bar, shown or hidden |
| togglepanel | the terminal's panel, shown or hidden |
| newapp | `npx prism-code@latest init my-app`, typed into the terminal |
| check, build, verify, run | that verb, typed into the terminal in the project's folder |

Rules, the first that holds answers:

1. `newagent` or `agentpanel` with no agent → `hide`.
2. `newagent` → `newagent`. `agentpanel` → `toggleagent`.
3. `settings` → `settings`. `sidebar` → `togglesidebar`. `panel` → `togglepanel`.
4. `check`, `build`, `verify` or `run` with no project → `newapp`.
5. `check`, `build`, `verify` or `run` → that verb.
6. Otherwise → `hide`.

## Proved

Lean's kernel accepted all sixteen, for every request.

1. An unlisted item is always `hide`.
2. and 3. With no agent, `newagent` and `agentpanel` are always `hide`.
4. and 5. With no agent, nothing answers `newagent` or `toggleagent`.
6. `settings` is always `settings`.
7. `sidebar` is always `togglesidebar`.
8. to 11. With no project, nothing answers `check`, `build`, `verify` or `run`.
12. to 15. With a project, each of those four items answers its own verb.
16. `panel` is always `togglepanel`.

Built app: `blake3:5e36a016f94e9631532e93c64a536543ccf4bdd767e18b5dbe90f2ee4990e3ee`. Model: `sha256:f1d911df41eeccccc67c3f0f741264b16c319636f1b1edaa8a142ad4dc97c596`.

## Tested, not proved

All 15 acceptance vectors pass through the built judge. In Chromium, with the IDE built from this checkout, the Run menu and the title bar's three items were drawn. Run > Build, asked of this table, built `my-app/app/.prism/build/my-app.holo`.
