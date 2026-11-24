# Reference apps of the design system

Each folder is one Prism app built on the design system (DK-54): a LexLean model whose rules Lean's kernel proves, and a page built only from the catalogue. They are what an agent imitates; `sdk/npm/prism-code/skill/references/apps/` is written from their pages.

A folder holds only what differs from a fresh `prism-code init`: the model under `app/src/`, the page under `app/view/`, the theme in `app/design/` when it has one, and the ledgers that name the model's theorems. `build.mjs` rebuilds an app from nothing:

```
node examples/design/build.mjs chess <out-dir>
```

It runs `init`, lays the folder over it, then `lock`, `check`, `build` and `verify`. With no third argument it uses this repository's prism-code.

| App | What it shows | Theorems | Vectors |
| --- | --- | --- | --- |
| `chess` | A board game with a theme of its own; check, mate, castling, en passant and promotion in the model | 26 | 40 |
| `klondike` | A card game: piles, drag and drop, keyboard play, undo | 16 | 43 |
| `budget` | A form, figures, a chart and rows, with every refusal shown in the model's words | 20 | 49 |
| `messenger` | Two panes, a conversation, a composer | 14 | 37 |

Measured on 2026-11-24, on this branch: each rebuilds with `check`, `build` and `verify` exiting 0, no design violation, and no axe violation (WCAG 2.1 AA and best practice) in light, dark, immersive or at phone width, served by `prism-code run`. Each app's README has its protocol, its numbers and what is imperfect.

The pages are authored, not proved. What Lean proved is each model's theorems; what is tested is its acceptance vectors.
