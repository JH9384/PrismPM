# Klondike

Klondike solitaire, draw one, built on Prism's design system (DK-54) from the catalogue alone. The model in `app/src/Contract.lex.tex` decides every deal, draw and move; the page in `app/view/` only draws the table the model answers. It is a reference for any stateful app: the state travels in each request and the next state comes back in the answer.

Rebuild it from nothing but prism-code:

```bash
node examples/design/build.mjs klondike <out-dir>
```

That runs `init`, lays these files over the fresh template, then `lock`, `check`, `build` and `verify`. The files here are only those that differ from a fresh `init`: the model, the page, its look (`app/design/theme.json` and `app/DESIGN.md`), the two ledgers and `CONFORMANCE.md`. `CONFORMANCE.md` is what `build` writes from `model/ids.toml`; it is here because `build.mjs` runs `check` first, and `check` refuses a stale one.

## The protocol

| Request | Answer |
| --- | --- |
| `deal <seed>` (1 to 9 digits) | `ok <table>` |
| `draw <table>` | `ok <table>`, or a refusal |
| `move <from> <to> <count> <table>` | `ok <table>`, `won <table>`, or a refusal |

A pile is one character: `s` is the stock, `w` the waste, `a` to `d` the foundations and `1` to `7` the columns. As a target, `f` means whichever foundation takes the card; the model chooses it. `count` is how many cards leave the top of `from`.

A table is `<moves> <stock>/<waste>/<f1>/<f2>/<f3>/<f4>/<hidden1>.<shown1>/…/<hidden7>.<shown7>`. Each pile is written bottom card first, one letter a card: `A` to `M` are spades, `N` to `Z` hearts, `a` to `m` diamonds and `n` to `z` clubs, each ace to king. The table of `deal 1` is:

```
0 qvNXukKsWBYTFMCIxPUmjfJe//////.E/r.A/dL.S/Owc.Z/iRno.t/lQhgH.V/GDpayb.z
```

The request and answer maximums are 128 bytes each. The longest request is a 12-byte `move` header plus a 77-byte table, 89 bytes. The longest answer is a refusal of 89 bytes.

The refusals are typed answers, and each carries its own recovery text:

- `invalid request`: a malformed request, an unsound table, or more than 128 bytes.
- `illegal move: a foundation takes an ace, then the next card of its suit, one at a time`
- `illegal move: a column takes a king when empty, else a card one lower in the other colour`
- `illegal move: only face-up cards move, and only the top card of the waste or a foundation`
- `illegal move: the stock and the waste are empty`
- `illegal move: cards go to a foundation or a column`

Every request's table is checked before it is played. It must hold each of the 52 cards exactly once. Each foundation must ascend by one suit from its ace. Each column's face-up cards must descend in alternating colours. No column may hide cards with no face-up card on them. The move counter must be 1 to 5 digits.

The deal is a Fisher–Yates shuffle driven by a 31-bit linear congruential generator from the seed. Column k takes k cards with its top card face up, and the stock takes the other 24. Drawing turns one card. An empty stock takes the whole waste back in order, with no limit on passes. A move from a column turns up the card it exposes. A foundation card may move back to a column. The counter counts every played draw, recycle and move, and stops at 99999.

## Proved

Lean's kernel proved these 16 theorems in `check`, in about 3 s.

| ID | Theorem | Kind |
| --- | --- | --- |
| KL-01 | `every_seed_deals_the_klondike_layout`: for every seed, the pile sizes are 24 in the stock, 0 in the waste and each foundation, and k−1 face down under 1 face up in column k | reflexivity |
| KL-02 | `unsound_table_is_never_played`: the guard answers invalid request for an unsound table | reflexivity |
| KL-02 | `refuses_oversized_request`: nothing over 128 bytes is accepted | linear arithmetic |
| KL-03 | `foundation_grows_by_suit_and_rank`: a foundation takes only rank top+1, one card at a time, of its own suit unless it is empty, where it takes an ace | linear arithmetic |
| KL-04 | `column_takes_one_lower_in_the_other_colour` | linear arithmetic |
| KL-04 | `empty_column_takes_only_a_king` | linear arithmetic |
| KL-05 | `lifts_only_face_up_cards`: at least one card and no more than the pile shows; a run only from a column; never from the stock or face-down cards | linear arithmetic |
| KL-06 | `lands_only_on_a_foundation_or_a_column`: never on the stock, the waste, face-down cards or its own pile | linear arithmetic |
| KL-07 | `draw_turns_the_top_card`, `empty_stock_takes_the_waste_back` | reflexivity |
| KL-07 | `draw_refused_exactly_when_stock_and_waste_are_empty` | linear arithmetic |
| KL-08 | `refusal_keeps_the_table`: every non-zero verdict returns the table it was given | reflexivity |
| KL-08 | `legal_move_gives_the_next_table`, `exposed_card_turns_face_up` | reflexivity |
| KL-08 | `legal_move_counts_one` | linear arithmetic |
| KL-09 | `won_exactly_when_the_foundations_hold_every_card`: given foundations of at most 13, won holds exactly when they hold 52 | linear arithmetic |

## Tested

There are 43 acceptance vectors, and `build` and `verify` replay each one. Their answers were computed by an independent JavaScript reference of the same rules, so two implementations agree on all 43.

- **Deals:** seeds 0, 1, 2 and 999999999.
- **Played:** a draw, and a recycle of the waste. Moves from column to column (exposing a card), a run of two, a king to an empty column, column to foundation, waste to column, waste to foundation, and foundation to column. The `f` target, and two wins (`won …`).
- **Refused, one or more for each refusal:** a non-ace to an empty foundation, and a card a column does not take. A lift of face-down cards, from an empty waste, from the stock, or of zero cards. A move to the stock, to the waste or to the same pile. A draw with the stock and waste both empty.
- **Invalid:** an empty request, `hello`, `Deal 1`, `deal ` and `deal 1x`, and a 10-digit seed. A missing separator, a card held twice, a trailing space or no move counter. A pile `9`, a doubled space, or a 3-digit count. A foundation starting with a two, a 6-digit counter, and a 129-byte request.

## Numbers

These are measured, not proved, on this machine. Each column is measured with the catalogue of its own day. "First" is the first version, on the plain Hologram brand. "Polished" uses the Evergreen preset, the wordmark and icons, and drops the pile workarounds. "Now" is the same page on the catalogue whose components are compiled from shadcn/ui's source (0e2e8bc8), with `button-group`, `item` and `kbd-group` adopted.

| | First | Polished | Now |
| --- | --- | --- | --- |
| Holo | 651,796 bytes | 655,123 bytes | 672,569 bytes |
| `prism.css` | 25,838 | 30,538 | 47,241 |
| `prism-ui.js` | 11,030 | 11,074 | 11,450 |
| `app.js` | 13,329 | 12,606 | 12,600 |
| `index.html` | 7,680 | 6,986 | 7,359 |
| View, in all | 59,272 (17,138 gzipped) | 62,599 (17,894 gzipped) | 80,045 (20,466 gzipped) |
| `check` / `build` / `verify` | about 3 s / 5 to 10 s / 4 s | about 3 s / 5 to 11 s / 4 s | about 3 s / 8 s / 4 s |
| A request | 2 to 3 ms | 2 to 4 ms | 2 to 5 ms |
| First contentful paint (median of 7, CPU throttled 4×) | 236 ms | 344 ms | 484 ms |
| axe, WCAG 2.1 AA and best practice (light, dark, immersive, phone; mid-game and with the dialog open) | no violations | no violations | no violations |
| axe, WCAG 2.2 AA | no violations | `target-size` on fanned face-up cards at phone width (see below) | the same |

All 43 vectors replay in 0.2 s.

## The page

**Look:** the Evergreen preset (`app/design/theme.json`; the choice in words is in `app/DESIGN.md`). It gives warm paper, one green accent and a serif display. The toolbar holds a wordmark (`brand`, with a spade `icon` as its mark, and `brand-name` as the `<h1>`) and the game's two actions joined in a `button-group`. The win dialog shows its result as an `item`. Below it come a serif page title ("Deal 1") with one line under it, two stats, and the felt.

**Icons:** five, each meaning something: the spade in the wordmark, `undo-2`, `sparkles` on New game, `rotate-ccw` on an empty stock, and `trophy` in the win dialog.

**Components:** `app`, `toolbar`, `brand`, `brand-mark`, `brand-name`, `icon`, `button-group`, `button`, `stat`, `progress`, `alert`, `table-top`, `pile`, `playing-card`, `badge`, `kbd` and `kbd-group`, `dialog` (a win and a new-game confirmation), `item`, `toast` and `tooltip`. The page has no stylesheet, `<style>` or inline style of its own. Its `<head>` is the starter's plus `<link rel="icon" href="data:,">`.

**Play:** drag a card or a run; click a card, then where it goes; double-click a card to send it home. Click the stock to draw, and click the empty stock to turn the waste over.

**Keyboard:** Enter picks a card and drops it. The arrow keys walk the piles and a column's face-up cards. An empty pile becomes a control you can drop on. `F` sends the focused card home, `D` draws, `U` or Ctrl+Z undoes, and `N` deals.

**What the runtime does:** it names each card ("Q, Queen of hearts"), lifts and announces a pick, and drops the pick on `ui.unpick()` when the page redraws.

**Around the table:** undo keeps the earlier tables the model answered, so it never asks the model. A refusal appears as a toast and also stays in the status line. Nothing takes focus at load, and `#seed=42` in the address deals seed 42.

**Seen working:** a Playwright click-through against `prism-code run` covered all of the following with a clean console:

- a drag;
- a click move;
- an illegal move, refused with the table unchanged;
- 24 draws, a recycle and a redraw in the same order;
- undo by click and by key;
- keyboard picks and drops, including onto an empty column;
- a double-click home;
- the new-game confirmation;
- the same seed giving the same deal.

Mounted as holospace-shell mounts a View, with its intents answered by the built holo, it deals, draws and logs no error.

## Imperfect

- **Fanned face-up cards are too small a target on a phone.** `--fan` is `clamp(1.25rem, 3.2vw, 2rem)`, so on a phone each covered face-up card shows a 20 px strip. That is under WCAG 2.2's 24 px target size, and axe's `target-size` flags it. It also hides the suit in the corner. The earlier fixed 1.6rem passed.
- **A number card's name repeats its rank.** The runtime names it "6, 6 of hearts"; the rank prefix is only needed for A, J, Q and K.
- **The card backs fade in dark mode.** They are drawn in `--brand`, which in Evergreen's dark mode is a pale mint.
- **The stock is still a pile given `role="button"`.** The runtime names every face-down card "Face-down card", so a button card cannot say "Stock, 21 cards: draw one", and an empty stock has no card to press.
- **The mount test drops a click now and then.** In about one run in four of the holospace mount, the first click on the stock does not draw. A trace showed that click event never reached the frame's document, so the harness's input into the sandboxed frame is at fault, not the page. It was not seen in 8 tries against `prism-code run`.
- **A disabled Undo shows no tooltip.** shadcn's `button` sets `pointer-events: none` when disabled.
- **The static harness logs a 404.** `measure.mjs` answers no intents, so it logs a 404 for `/_hologram/intent` and shows the page's error alert.
- **One build failed once and did not fail again.** A build reported "7 of 43 acceptance vectors fail through it" once, while an older `prism-code run` was being stopped. Later builds passed.
- **Some guarantees are only tested.** Conservation of the 52 cards across a move's list operations is enforced on every request by the soundness check, and covered by the vectors, but it is not proved. The shuffle's fairness is not claimed.
- **The win dialog is not exercised in the browser.** The `won` answer is covered by two vectors, but no click-through plays a full game to the end.
- **The page is authored, not proved.**