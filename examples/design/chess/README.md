# Starboard: the reference board game of the design system

Starboard is chess by the full rules, in the Deep Space theme. The model in `app/src/Contract.lex.tex` decides every rule: legal moves, check, checkmate, stalemate, castling, en passant and promotion. Lean's kernel proves its 26 theorems, and the build replays its 40 acceptance vectors. The page in `app/view/` is built only from the catalogue. It holds the position the model last answered, sends it back with a square or a move, and draws the answer. The page is authored, not proved.

This folder holds only what differs from `prism-code init`. To rebuild it from nothing:

```bash
node examples/design/build.mjs chess <out-dir>
```

That runs `init`, lays these files over the result, then runs `lock`, `check`, `build` and `verify`.

## The protocol

Every request and answer is plain text, at most 1024 bytes in and 256 bytes out.

| Request | Answer |
| --- | --- |
| `new` | `<position> play .` |
| `<position> e2` | `moves e2e4 e2e3`: the legal moves from that square (`moves` alone when there are none). A promotion is listed once per piece: `a7a8q a7a8r a7a8b a7a8n` |
| `<position> e2e4` or `<position> e7e8q` | `<position> <status> <taken>`, or a refusal |

A position is 80 bytes: the board with rank 8 first, the side to move, the castling rights and the en passant file. For example:

`rnbqkbnr/pppppppp/......../......../......../......../PPPPPPPP/RNBQKBNR w KQkq -`

`<status>` is one of `play`, `check`, `mate` or `stalemate`, always judged for the side now to move. `<taken>` is the letter of the piece captured, or `.` when nothing was taken.

The three refusals are:

- `illegal move`: the piece cannot move there.
- `leaves king in check`: the move would leave the mover's own king attacked.
- `invalid request`: the request is not new, a position and a square, or a position and a move.

The page keeps every earlier position for undo. Because the position travels with each request, every request is one judgement, and no game is too long to play.

## What is proved and what is tested

| ID | Claim | Theorems (`Contract.`) |
| --- | --- | --- |
| CH-01 | A move is played only when it is on the board, changes square, moves the mover's own piece, does not capture an own piece and fits the piece's rule; otherwise the answer is `illegal move` | `legal_applies_every_rule`, `stays_on_board`, `never_stands_still`, `moves_only_own_piece`, `never_captures_own_piece`, `obeys_piece_rule` |
| CH-02 | The king's step never reaches more than one square | `king_moves_one_square` |
| CH-03 | The turn passes after every move | `turn_passes` |
| CH-04 | A request over 1024 bytes is `invalid request` | `refuses_oversized_request` |
| CH-05 | A move never leaves the mover's king attacked; otherwise the answer is `leaves king in check` | `never_exposes_king` |
| CH-06 | Castling needs the right, the rook, empty squares, no check and no attacked square in passing | `castles_only_with_right`, `castles_only_with_rook`, `castles_only_across_empty_squares`, `never_castles_out_of_check`, `never_castles_through_attack` |
| CH-07 | En passant happens only on the named file, to the landing rank, and takes only an enemy pawn | `en_passant_only_on_named_file`, `en_passant_only_to_landing_rank`, `en_passant_takes_only_enemy_pawn` |
| CH-08 | Promotion is required on the last rank, is to N, B, R or Q, is to the mover's own side, and happens nowhere else | `promotes_when_required`, `promotes_to_four_pieces`, `promotes_only_on_last_rank`, `promoted_piece_is_own` |
| CH-09 | `mate` and `stalemate` are reported only when they hold, and a check is never reported as `play` | `mate_only_in_check_without_moves`, `stalemate_only_without_check_or_moves`, `check_is_always_reported` |
| CH-10 | The listed moves are judged by the same rule that a played move must meet | `listed_moves_are_legal` |

The 40 acceptance vectors are tested, not proved. They cover:

- the start position, single moves and target listings for a pawn, a knight and a piece of the wrong side;
- four `illegal move` refusals;
- a pinned bishop, refused with `leaves king in check`, whose square lists no move;
- both castles, a castle through an attacked square and a castle out of check;
- the rights lost when a rook moves;
- en passant, both allowed and refused;
- promotion to a queen (giving check) and to a knight, the four choices listed, and a promotion without a choice refused;
- fool's mate, scholar's mate, a back-rank mate and a stalemate;
- seven `invalid request` cases, including an oversized request.

## Numbers

Measured on this machine at three points:
- **First:** the first page.
- **Polish:** the polish pass (wordmark, icons, `status`, `eyebrow`, `data-piece`, one accent, coordinates beside the board).
- **shadcn:** the rebuild on the shadcn/ui-sourced catalogue (0e2e8bc8), with a `button-group` for the actions and the game panel as a `card` with a status `badge`.

| What | First | Polish | shadcn |
| --- | --- | --- | --- |
| `chess.holo`, as `build.mjs` writes it | 952,973 B | 979,034 B | 974,870 B |
| `prism.css` (only what the page uses) | 24,485 B | 30,173 B | 44,339 B |
| `prism-ui.js` | 8,001 B | 7,965 B | 8,341 B |
| The whole View (5 files) | 53,689 B, 15,537 gzipped | 60,716 B, 16,697 gzipped | 75,660 B, 19,018 gzipped |
| `build.mjs chess` end to end | 33 s | 34 s | 45 s (`check` 4.2, `build` 29.8, `verify` 9.3) |
| First contentful paint (median of 7 runs, 4x CPU throttle) | 296 to 504 ms | 356 to 556 ms | 592 to 652 ms |
| axe, measure harness (light, dark, phone; no model attached) | none | none | none |
| axe on the live board (dark, immersive, phone, promotion dialog) | not run | none | none |
| Click-through | 26 of 27 (a favicon 404) | 31 of 31 | 31 of 31 |

Each first-paint range is three harness runs on a busy machine. Paint is about 200 ms slower in the shadcn column, which matches `prism.css` growing by 14 KB.

The model did not change in this pass. In the guest:
- one move takes about 3 ms;
- a square's listing about 20 ms;
- a move that ends in mate, with its full search for an escape, about 95 ms.

The page draws in the holospace mount.

## Components

- **Shell:** `app`; `toolbar` with `brand`, `brand-mark` and `brand-name` (the Starboard wordmark).
- **Board:** `board`, `board-cell` (with `data-piece`, `data-selected`, `data-target`, `data-last` and `data-danger`).
- **Status:** a `card` with `card-header`: an `eyebrow` (the move number), a display-face `card-title`, a `card-description` and a `badge` in `card-action` (play, check, checkmate or stalemate). `status` shows whose turn it is.
- **Content:** `card` with `card-header`, `card-title`, `card-description`, `card-action` and `card-content`; `table` in a `scroll-area`; `avatar`; `badge`; `kbd`.
- **Icons:** `icon`, four of them: `crown`, `undo-2`, `rotate-ccw` and `trophy`.
- **States:** `alert` (refusals and outcomes), `empty` (no moves yet), `skeleton` (loading).
- **Overlays and actions:** `dialog` (promotion); `button-group` of two outline `button`s (Undo, New game); `ui.toast`; `data-tooltip`.

Utilities lay everything out. The page has no CSS of its own.

## What is imperfect

- **Draws are not modelled.** There is no threefold repetition, no fifty-move rule and no draw by insufficient material. There are no clocks, no resignation and no draw offers.
- **The theorems are structural, as in the model this one grew from.** Each rule is proved to be a condition that legality, castling, en passant, promotion or the status requires. Whether the attack search or the board update is correct is shown by the vectors, not by a theorem. CH-10 is proved by reflexivity: the listing calls `legal` itself.
- **The mate search uses an unproved shortcut.** It skips squares a piece cannot reach by arithmetic, through `reaches`, before it asks `legal`. This makes the search about three times faster. That `reaches` never skips a legal move is tested by the mate and stalemate vectors, not proved.
- **The model judges whatever position it is given.** It accepts any well-formed position, including an impossible one (no king, say), and answers it totally but meaninglessly. The page only ever sends positions the model answered.
- **The board's own coordinate labels fail contrast here, so the coordinates sit outside it.** The catalogue's coordinate label (a `small` in the cell, foreground at 70%) reaches only 3.2:1 on this theme's dark squares. Darkening `muted-foreground` far enough to fix it would break other pairs, so the ranks and files sit beside the board instead. The theme gate does not check this pair, and the measure harness cannot see it, because without a model it draws no squares.
- **The last move is tinted heavily on dark squares.** The catalogue mixes 32% of `--brand` into a dark square, which in this theme gives a pale cyan block on a dark square.
- **The "Moves" count is of plies.** It counts each side's turn, not full moves.
- **The scenarios are in `features/suites/contract.feature` with `suite = "contract"`.** `build.mjs` can lay files over a fresh init but cannot remove the template's `contract.feature`, whose TC-01 and TC-02 tags would otherwise fail `check`. The model module is still named `Contract`, as the template names it.
- **`CONFORMANCE.md` is shipped.** It is a copy of what `build` generated, not hand-edited. `build.mjs` runs `check` before `build`, and `check` refuses the template's own copy.
- **The head holds `<link rel="icon" href="data:,">`.** Without it, `prism-code run` answers the browser's `/favicon.ico` with 404.
- **The measure harness still logs a 404.** It is the page's request to `/_hologram/intent` on a static server that has no model. While waiting, the page shows its loading state.
- **Orbitron is named first but cannot be shipped.** A View loads no fonts, so the display face is whichever of Orbitron, Bahnschrift, Eurostile, DIN Alternate or Segoe UI the machine has.
- **The board stays opaque in immersive mode,** as the catalogue draws it.
- **Some features are missing:** no board flip, no drag and drop, and no stepping back through earlier positions other than undo.
- **`app/src/Contract.lex.tex` was written by a generator script kept outside this folder.** The `.lex.tex` file is the source of truth; edit it directly.
