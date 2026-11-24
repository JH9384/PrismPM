# Dashboard

Aster, a sales pipeline dashboard. It is the design system's reference for a dashboard: a sidebar, section cards, a chart, tables and forms, on a model that keeps state. The model decides every figure, every move and every refusal. The page sends a command with the state the model last answered, then draws what comes back.

```bash
node examples/design/build.mjs dashboard <out-dir>   # init, lay these files over it, lock, check, build, verify
```

This folder holds only the files that differ from a fresh `prism-code init`: the model (`app/src/Contract.lex.tex`), the page (`app/view/`), the look (`app/design/theme.json`, `app/DESIGN.md`), the ledgers (`model/ids.toml`, `features/suites/contract.feature`), the `CONFORMANCE.md` the build generates from them, and `prism.toml`.

## The protocol

A request is a command line, then a newline, then the state. The state is the monthly target, then one line per deal, oldest first. A deal has a stage (`lead`, `qualified`, `proposal`, `won`, `lost`), an owner (`ana`, `ben`, `cleo`, `dev`), a value in whole currency units and a name.

```text
request   <command>\n<state>
command   show | add <owner> <value> <name> | move <n> <stage> | target <value>
          | filter <stage|all> <owner|all> | trend
state     <target>, then one line per deal: <stage> <owner> <value> <name>
```

`show`, `add`, `move` and `target` answer the figures, how each changed from the state the request carried, and the next state:

```text
move 2 won\n50000\nlead ana 12000 Acme\nproposal ben 30000 Borealis\nwon cleo 20000 Corvid\nlost dev 5000 Dune
-> ok met target=50000 pipeline=12000 revenue=50000 rate=66 gap=0 open=1 closed=3 lead=1:12000 qualified=0:0 proposal=0:0 won=2:50000 lost=1:5000
   change pipeline=down:30000 revenue=up:30000 rate=up:16 gap=down:30000
   50000\nlead ana 12000 Acme\nwon ben 30000 Borealis\nwon cleo 20000 Corvid\nlost dev 5000 Dune
```

- `filter` answers `ok filter count=<n> value=<v>`, then one `1` or `0` per deal: which rows to show.
- `trend` answers `ok trend`, then `<pipeline> <revenue> <rate> <gap>` for the empty pipeline and after each deal. The sparklines and the chart are drawn from it.
- A refusal is one sentence. The state is then unchanged, and the page keeps the one it holds.

The sample pipeline is data in the page (`SEED` in `app.js`), sent as the first state. The model holds no seed: a request with no state starts from an empty pipeline with a target of 100,000.

Sizes: a request and an answer are at most 2,048 bytes each. A pipeline holds at most 24 deals, a name at most 24 bytes, and a value or target at most nine digits. The largest state is about 1,210 bytes, and the longest answer among the vectors is 1,438.

A legal move takes an open deal one stage on (lead, qualified, proposal, won) or to lost. The model refuses with these sentences, each a registered failure with its own vector. The page shows each one word for word.

| ID | Refusal | Where the page shows it |
| --- | --- | --- |
| SD-20 | A deal is worth more than zero. | Value field |
| SD-21 | Write a whole number, like 12000. | Value or Target field |
| SD-22 | Keep it under a billion. | Value or Target field |
| SD-23 | Unknown owner: choose ana, ben, cleo or dev. | Owner field |
| SD-24 | A deal needs a name. | Name field |
| SD-25 | The name is too long: keep it to 24 bytes. | Name field |
| SD-26 | The pipeline is full: it holds 24 deals. | Alert in the dialog |
| SD-27 | No such deal. | Alert above the table (the page cannot normally send it) |
| SD-28 | Unknown stage: choose lead, qualified, proposal, won or lost. | Alert above the table (the page cannot normally send it) |
| SD-29 | A won deal is closed: it cannot move. | Alert above the table |
| SD-30 | A lost deal is closed: it cannot move. | Alert above the table |
| SD-31 | The deal is already at that stage. | Alert above the table |
| SD-32 | A deal does not move back a stage. | Alert above the table |
| SD-33 | A deal moves one stage at a time. | Alert above the table |
| SD-34 | A target is more than zero. | Target field |
| SD-35 | invalid request | Unknown command, oversized request, or a state the model did not write |

## Proved (48 theorems, Lean's kernel, `linear_arithmetic`, axioms `Quot.sound` and `propext`)

| ID | Guarantee | Theorems |
| --- | --- | --- |
| SD-01 | The open pipeline is the sum of the lead, qualified and proposal values; revenue is the won value | `pipeline_is_sum_of_open_stages` |
| SD-02 | The deal count is the sum of the five stage counts: at the start, and after an add, a move and a target. A move keeps the total value | `empty_pipeline_counts_nothing`, `add_keeps_count`, `advance_keeps_count`, `advance_keeps_worth`, `loss_keeps_count`, `loss_keeps_worth`, `target_keeps_count` |
| SD-03 | A new deal raises the pipeline by exactly its value, and leaves revenue and the target | `new_deal_joins_the_pipeline` |
| SD-04 | Advancing an open deal leaves the pipeline and revenue unchanged | `advance_keeps_pipeline` |
| SD-05 | Winning moves exactly the deal's value from the pipeline to revenue | `win_moves_value_to_revenue` |
| SD-06 | Losing takes exactly the deal's value out of the pipeline, and leaves revenue | `loss_leaves_revenue` |
| SD-07 | Won revenue never falls, and grows only when a proposal is won | `revenue_grows_only_on_a_win`, `add_leaves_revenue`, `target_leaves_revenue` |
| SD-08 | A refused request leaves every field of the ledger unchanged | `refused_add_leaves_ledger`, `refused_change_leaves_ledger`, `refused_target_leaves_ledger` |
| SD-09 | The win rate is at most 100; it is 0 with no closed deal, 100 when every closed deal is won, 0 when none is | `win_rate_at_most_100`, `win_rate_without_closed_deals`, `win_rate_all_won`, `win_rate_none_won` |
| SD-10 | The target is met exactly when revenue reaches it; short, the gap plus revenue is the target | `target_met_exactly`, `gap_is_target_minus_revenue` |
| SD-11 | The change reported beside a figure is exact: up, down or flat by the difference | `change_is_exact` |
| SD-12 | An accepted deal, and every deal line read as valid, has a positive whole value of at most nine digits, a known owner and a name of 1 to 24 bytes | `accepted_deal_is_well_formed`, `value_reads_as_whole_number`, `stored_deal_is_well_formed` |
| SD-13 | A move is accepted exactly when the deal exists, is open, and goes one stage on or to lost | `accepted_move_is_legal`, `legal_move_is_accepted` |
| SD-14 | A filter shows a deal exactly when its stage and owner are the ones asked for, or all, and counts only those | `filter_matches_exactly`, `tally_counts_only_matches` |
| SD-20 to SD-35 | Each refusal is answered exactly when its condition holds | one theorem each, named in `model/ids.toml` |

The theorems are about the functions the answer is computed with: `summarize`, `addAt`, `moveIn`, `pick`, `winRate`, `matches`, `tallyStep` and the `judge*` verdicts. Parsing the request, folding the state's lines into a ledger and writing the answer are tested by the vectors, not proved.

## Tested (92 acceptance vectors)

`build` and `verify` replay the vectors on a fresh instance. They cover:

- `show` and `trend` with no state, a small pipeline, the sample, and a full pipeline of 24;
- adds with the largest value, a UTF-8 name, leading zeros, a name starting with a space, and the 24th deal of the widest state;
- every legal move, including the win that meets a target, and a move of the last of 24 deals;
- targets at, just above and far above revenue;
- filters by stage, by owner, by both, matching nothing, and on an empty pipeline;
- every refusal above, several ways each: for example `0`, `-5`, `12.5`, `twelve`, `1,200` and ten digits; `zed` and `Ana`; no name, a trailing space, 25 bytes; a 25th deal; `move 0`, a deal past the end, an unknown stage, out of won, out of lost, the same stage, backwards, and each skip;
- malformed requests and states: an empty request, an unknown command, missing parts, a zero target, letters, a trailing newline, an unknown owner or stage in the state, 25 deals, and a request of 2,049 bytes.

A JavaScript mirror of the model computed every expected answer, and the build replayed each against the model. They agreed on all 92 at the first build.

## The page

It uses only the catalogue, with no CSS of its own and no inline style. The layout is shadcn/ui's dashboard block. Components used:

- app, split and sidebar, with sidebar-header, sidebar-content, sidebar-group, sidebar-group-content, sidebar-menu, sidebar-menu-item and sidebar-menu-button;
- brand, brand-mark, brand-name, page-header, eyebrow, icon and tip;
- card, card-header, card-description, card-title, card-action, card-content and card-footer (the four section cards, the chart card and the settings cards);
- badge, tooltip, skeleton, chart (spark and line) and toggle-group with toggle-group-item;
- table in a table-container, status and avatar;
- input-group with input-group-control and input-group-addon, kbd, native-select-wrapper with native-select and native-select-icon;
- field, label, input, field-description and field-error;
- alert, alert-title and alert-description; empty with empty-header, empty-icon, empty-title, empty-description and empty-content;
- dialog, dialog-header, dialog-title, dialog-description and dialog-footer; button; toast.

What it does:

- **Three views**, Overview, Deals and Settings, switched in the page from the sidebar menu.
- **Overview:** four section cards (open pipeline, won revenue, win rate, left to the target). Each has the model's figure, a badge with the change the model reported, a sparkline of the model's series and the model's counts. A chart card draws revenue, pipeline or win rate, deal by deal. A table gives the count and value in each stage.
- **Deals:** the table of deals, a stage filter and an owner filter (both answered by the model), a search by name, and a stage change on every row. A refused move shows the model's sentence in an alert, and nothing changes.
- **Add deal:** a dialog. Each refusal shows under the field it concerns.
- **Settings:** the target, saved through the model, and a restore of the sample.
- **States:** skeletons while loading, an empty state when nothing matches, a destructive alert if the model cannot be reached, a toast on each success.
- It keeps the state in `localStorage` (optional, guarded), so a reload keeps the pipeline. The model checks that state again on load.

A Playwright click-through against `prism-code run` passes all 64 of its checks. It adds a deal after five refusals, moves it to won stage by stage and reads the figures, tries five illegal moves and confirms the state is unchanged, filters, searches, reaches the empty state, saves the target after two refusals, switches the chart, reloads, restores the sample, and runs axe in each state. The console stays clean.

## Numbers

| | |
| --- | --- |
| Model | `Contract.lex.tex`, 145,776 bytes; 48 theorems; 92 vectors |
| `dashboard.holo` | 1,534,880 bytes |
| Page as built | 132,078 bytes in 5 files (26,738 gzipped): `prism.css` 79,315, `index.html` 19,145, `app.js` 18,682, `prism-ui.js` 13,539, `prism.js` 1,397 |
| `check` | 12 to 17 s |
| `build` | 48 to 107 s, on a machine running other builds |
| `verify` | 42 to 48 s |
| `build.mjs dashboard` from nothing | 177 s |
| One request to the holo | 2 to 6 ms; all 92 vectors in 150 ms |
| First contentful paint | 628 ms (median of 7, 4x CPU throttle, with the model answering) |
| First model answer drawn | about 490 ms, after three requests (`show`, `trend`, `filter`) |
| axe | No violations in dark, immersive, at phone width or with a light preference; with field errors, a refused move, the empty state or a dialog open |

## What is imperfect

- **Search is the page's.** The stage and owner filters are the model's answer. The search box narrows those rows by name in the page.
- **Section cards, not `stat`.** The figures use shadcn's card parts with a badge and a sparkline, in place of the catalogue's own `stat`, `stat-icon` and `stat-delta`.
- **The gap's badge.** A falling gap is good news, but its badge shows the same down arrow as a falling pipeline.
- **The change is against the request's state.** After a reload or a `show`, every badge says Steady.
- **Three requests for each change:** the change, then `trend`, then `filter`.
- **Unproved parsing.** Parsing, the fold and the writing of answers are tested, not proved. The move theorems assume the deal's stage holds its count and value. The fold makes that true, but no theorem says so. The win rate's division is tested; only its bounds and its three named cases are proved.
- **One theorem is about `pick`.** `refused_change_leaves_ledger` says a refused verdict keeps the ledger whatever the change would have been. A refused move is that case by definition, not by a theorem that names `moveIn`.
- **Refusals matched by text.** The page places each refusal under its control by its exact sentence. The sentences are registered failures, so changing one fails `check`.
- **Values with spaces.** The page removes spaces from the value before sending it, so `26 000` is 26000. `26,000` is refused by the model.
- **Bytes, not characters.** A name is at most 24 bytes, and the refusal says so.
- **No remove and no edit.** A deal can only be added and moved.
- **Refusals the page cannot reach.** `No such deal.`, the unknown stage and owner, the full pipeline and `invalid request` are covered by vectors, not by the click-through.
- **The chosen toggle.** The catalogue's `toggle-group-item` draws no ground when it is on. The page adds `bg-primary/10` to the chosen one.
- **The input group's focus.** A focused `input-group-control` shows its own outline inside the group's ring.
- **The table on a phone.** The deals table scrolls sideways inside its container, so the Move column starts off screen.
- **Proof search time.** Stated over all ten stage fields at once, a move theorem took over 40 seconds. Each is split into counts and values, and `check` takes 12 seconds.
- **Build time.** `build` takes most of a minute. The time is not in the page or in the proofs, and was not traced further.
- **The holospace mount.** The page draws, with the model's figures, in a mount like holospace-shell's with the intents relayed to the built holo. A real holospace was not tried.
