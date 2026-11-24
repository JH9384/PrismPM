# Tally, the budget app

A month's budget with expenses in four categories. It is the design system's reference for a dashboard or form app. The model decides every figure and every refusal. The page sends a command with the state the model last answered, then draws what comes back.

```bash
node examples/design/build.mjs budget <out-dir>   # init, lay these files over it, lock, check, build, verify
```

This folder holds only the files that differ from a fresh `prism-code init`:

- the model, `app/src/Contract.lex.tex`;
- the page, `app/view/`;
- its look: `app/design/theme.json`, the `evergreen` preset, explained in `app/DESIGN.md`;
- the ledgers, `model/ids.toml` and `features/suites/contract.feature`;
- the `CONFORMANCE.md` the build generates from them;
- `prism.toml`.

## The protocol

A request is a command line, then a newline, then the state. The answer is one of two things:

- a summary line, a newline, and the next state;
- one refusal sentence. The state is then unchanged and the page keeps the one it holds.

```text
request   <command>\n<state>
command   show | add <euros> <category> [<description>] | remove <n> | budget <euros>
state     <budget in cents>, then one line per expense: <cents> <category>[ <description>]
answer    ok <within|over> budget=<c> spent=<c> left=<c> over=<c> food=<c> home=<c> travel=<c> fun=<c>\n<state>
```

A request with no state starts from the model's first month, a budget of €2,000.00. Amounts in commands are euros, such as `12.50`, `12.5` or `12`. The model stores them as cents. Each request is at most 2,048 bytes, and so is each answer. A month holds at most 24 expenses, and a description at most 40 bytes, so the largest state fits with room to spare.

```text
add 12.50 food Groceries\n200000
-> ok within budget=200000 spent=1250 left=198750 over=0 food=1250 home=0 travel=0 fun=0\n200000\n1250 food Groceries
```

The model refuses with these sentences, and each is a registered failure with its own vector. The page shows each one, word for word, under the control it concerns.

| ID | Refusal | Where the page shows it |
| --- | --- | --- |
| BG-10 | An expense is more than zero. | Amount field |
| BG-11 | Unknown category: choose food, home, travel or fun. | Category choices |
| BG-12 | Write it in euros, like 12.50. | Amount or Budget field |
| BG-13 | Keep it under a million euros. | Amount or Budget field |
| BG-14 | The description is too long. | Description field |
| BG-15 | The month is full: remove an expense first. | Alert in the form card |
| BG-16 | No such expense. | Toast (the page cannot normally send it) |
| BG-17 | A budget is more than zero. | Budget field |
| BG-18 | invalid request | Unknown command, oversized request, or a state the model did not write |

## Proved (20 theorems, Lean's kernel, `linear_arithmetic`, axioms `Quot.sound` and `propext`)

| ID | Guarantee | Theorems |
| --- | --- | --- |
| BG-01 | Spent is the sum of the four category totals | `spent_is_sum_of_categories` |
| BG-02 | Within budget, left + spent = budget, and the month is not over | `left_is_budget_minus_spent` |
| BG-03 | Over exactly when spent > budget, and then over-by + budget = spent and left = 0 | `over_by_is_spent_minus_budget`, `over_exactly_when_spent_exceeds_budget` |
| BG-04 | Adding raises spent and its category by exactly its amount, and the count by one | `add_adds_exactly_its_amount` |
| BG-05 | Removing lowers spent by exactly its amount, and the count by one | `remove_takes_exactly_its_amount` |
| BG-06 | A refused add, remove or budget leaves every field of the ledger unchanged | `refused_add_leaves_ledger`, `refused_remove_leaves_ledger`, `refused_budget_leaves_ledger` |
| BG-07 | An accepted expense is a positive number, in a known category, with a description of at most 40 bytes, in a month holding fewer than 24 | `accepted_expense_is_well_formed` |
| BG-08 | An amount read as a number has no stray character, no minus sign, 1 to 6 whole digits and at most 2 decimals | `amount_reads_as_euros` |
| BG-10 to BG-18 | Each refusal is answered exactly when its condition holds | `non_positive_amount_refused`, `unknown_category_refused`, `not_a_number_refused`, `too_large_refused`, `long_description_refused`, `full_month_refused`, `remove_only_existing`, `non_positive_budget_refused`, `oversized_request_refused` |

The theorems are about the functions the answer is computed with: `summarize`, `addTo`, `takeFrom`, `pick` and the `judge*` verdicts. Parsing the request text, folding the state's lines into a ledger, and rendering the answer are tested by the vectors, not proved.

## Tested (49 acceptance vectors)

The vectors are replayed by `build` and `verify` on a fresh instance, and they cover:

- the first month;
- an at-limit month;
- adds with and without a description, a one-decimal amount, a UTF-8 description and a description starting with a space;
- removing the first, middle and last expense;
- a budget lowered below spent, and a budget raised;
- the largest amount;
- the 24th expense, and a full month of 40-byte descriptions;
- every refusal above, several ways each. For example, `0`, `-5`, `0.00` and `-0.5`; `twelve`, `12.505`, `12.`, `.5` and `1,50`; `Food` with a capital; a 25th expense; `remove 0` and `remove 3` of 1;
- malformed requests: an empty request, no state, an unknown command, a missing category, a non-numeric index, and states with letters, a zero budget, a trailing newline, an unknown category, a zero amount, a missing category, or 25 lines;
- a 2,049-byte request.

A JavaScript mirror of the model computed every expected answer, and the build replayed each one against the model. They agreed on all 49.

## The page

Tally uses the `evergreen` preset: warm paper, one deep green accent, and a serif display face beside a sans. It uses only the catalogue, with no CSS of its own and no inline style. Where shadcn/ui has the part, the page writes shadcn's markup. From top to bottom:

- **Toolbar:** the wordmark and a "Proved model" badge. The wordmark is `brand`, with `brand-mark` showing a wallet icon and `brand-name` in the display face.
- **Page header:** the month as an `eyebrow`, the title in the display face, and one line under it. The Set budget button sits beside it, placed with utilities.
- **Figures:** three shadcn section cards. Each `card-header` holds a `card-description` with an icon, a large `card-title` in tabular figures, and a `card-action` badge (Monthly, the expense count, and Within or Over budget). A `card-footer` sits underneath; Spent's carries a `progress` bar. Over budget, the third figure becomes "Over by" in the destructive colour.
- **Add form:** a card whose fields sit in a `field-group` with `field-label`s. The amount is an `input-group` with a € addon. The category is four `choice` cards, each with an icon and a quiet line. Then the description, and an Add button with a plus icon.
- **Chart:** a bar `chart` in euros (`data-currency="EUR"`).
- **Expenses:** an `item-group` of shadcn `item` rows. Each row shows the category's icon (`item-media`), what the expense was and its category, then the amount and an icon button that removes it behind a confirm `dialog`.
- **Budget:** set in a `dialog`.

On a wide screen, the form sits on the left, with the chart and the expenses stacked on the right. At phone width everything is one column.

Components used:

- app, toolbar, brand, brand-mark, brand-name, page-header and eyebrow;
- icon (13 names), badge, button and tooltip;
- card, card-header, card-title, card-description, card-action, card-content and card-footer;
- progress and skeleton;
- field-group, field, field-label, field-legend, input, input-group, input-group-addon, input-group-control, choice-group, choice, field-description and field-error;
- alert, alert-title and alert-description;
- chart (bar) and empty;
- item-group, item, item-media, item-content, item-title, item-description and item-actions;
- dialog, dialog-header, dialog-title, dialog-description and dialog-footer;
- toast.

States the page handles:

- **Loading:** skeletons and `aria-busy`.
- **Empty:** empty states, each with an icon, in the chart card and the table.
- **Error:** a destructive alert if the model cannot be reached, field errors and the form alert for refusals.
- **Over budget:** described above.

It also keeps the state in `localStorage` (optional, guarded), so a reload keeps the month. The model re-checks that state on load, and refuses one it did not write.

A Playwright click-through against `prism-code run` passes all 52 of its checks. It:

- adds expenses and triggers every add refusal and every budget refusal, then reads the words in the field error;
- removes one, after Cancel and Escape;
- goes over the budget and fills the month;
- reloads;
- runs axe in each state and in light, dark, immersive and phone;
- finds no console errors from the page.

## Numbers

The model did not change across the three versions of the page:

- **First:** the Hologram brand, a select for the category, and no wordmark or icons.
- **Evergreen:** the preset, the wordmark, the page header, icons and choice cards.
- **shadcn:** this version. The catalogue's components are now compiled from shadcn/ui's source, and the page uses section cards, a `field-group`, the € `input-group` and `item` rows.

| | First | Evergreen | shadcn |
| --- | --- | --- | --- |
| Model | 20 theorems, 49 vectors | the same | the same |
| `budget.holo` | 981,308 bytes | 996,848 bytes | 1,021,096 bytes |
| Page as built | 58,409 bytes (15,901 gzipped) | 73,949 bytes (18,654 gzipped) | 98,197 bytes (21,864 gzipped) |
| `prism.css` | 28,946 | 40,181 | 62,918 |
| `prism-ui.js` | 10,185 | 11,768 | 12,144 |
| `app.js` | 9,052 | 9,241 | 9,558 |
| `index.html` | 8,829 | 11,362 | 12,180 |
| `check` and `build` | 4.6 s and 15.4 s | about 6 s and 14 to 29 s | about 8 s and 24 to 27 s |
| `build.mjs budget` from nothing | 40 s | 51 s | 55 s |
| First contentful paint (median of 7, 4x CPU throttle, static page) | 248 to 412 ms | 444 ms | 664 ms |
| First model answer drawn | about 100 ms | about 120 ms | about 200 ms |
| axe in every state and mode | none on the page; 2 rules failed on the runtime's toaster | none anywhere | none anywhere |
| Click-through | 52 of 52 | 52 of 52 | 52 of 52 |

In every version, `build.mjs budget` gives the same holo address as the authored build.

Across runs, the paint figures varied by about as much as the differences between versions, because other builds shared the machine, so read them as rough. `prism.css` is the real growth: shadcn's compiled rules take more room than the earlier hand-written ones.

The shadcn version's axe and click-through runs used Playwright 1.56.1 and axe-core 4.14.0 from the global npm install. The earlier versions used the holospace e2e copies, which were removed from disk during this pass.

## What is imperfect

- **Amounts with a space.** Fields are separated by spaces. `12 50` is read as the amount 12 and the category `50`, so the refusal appears under Category.
- **Refusals the form cannot reach.** The choice cards offer only the four categories, so the click-through adds a fifth card to see BG-11. `No such expense.` and `invalid request` cannot come from the form: the vectors and a direct `prism.invoke` test them.
- **Refusals matched by text.** The page places each refusal under its control by matching the exact sentence. The sentences are registered failures, so a change to one fails `check`, but the page and the model are still coupled by text.
- **The category error.** It is named by the fieldset's `aria-describedby` and announced. The radios themselves are not marked `aria-invalid`.
- **Unproved parsing.** Parsing and the fold of the state are tested, not proved. `remove_takes_exactly_its_amount` assumes the category total is at least the amount. The fold makes that true, but no theorem says so.
- **The chart's compact labels.** With `data-currency="EUR"`, the runtime still writes euros compactly with no decimals, so a total of €1,240 reads "€1K", which loses information.
- **Page-header actions.** `page-header` has no action slot. The Set budget button sits beside it in a flex row the page lays out with utilities.
- **The inputs' text size.** shadcn's input sets `md:text-sm`, but the compiled sheet has no rule for it, so inputs showed 16px text on desktop. The page puts `md:text-sm` on each input itself.
- **Table dividers.** shadcn's table rows draw no dividers here, because the base sheet lacks Tailwind's `border-collapse: collapse` for tables, and no utility offers it. The page lists expenses as `item` rows, so it does not use the table.
- **Storage.** Without `localStorage`, for example in a sandboxed holospace, the month lasts only until a reload.
- **The holospace mount.** The page draws in a mount like holospace-shell's, but that harness has no model bridge, so it was only seen in its loading state. Invoking the model inside a real holospace was not verified.
