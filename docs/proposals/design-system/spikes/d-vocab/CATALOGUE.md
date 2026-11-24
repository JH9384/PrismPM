# Prism UI catalogue (closed vocabulary)

A page is plain HTML in `index.html`. Its look comes only from this catalogue. The build compiles `ui.css` from what the page uses; anything not listed here does not exist and the build refuses it.

## Rules
- Link `ui.css` and load `ui.js` with `<script src="ui.js"></script>` in `<head>`. Put the page's own behaviour in `app.js`, loaded as `<script type="module" src="app.js"></script>`.
- No `style` attributes, no `<style>` elements, no other stylesheets, no colour or size values anywhere.
- No `import` between files. Ask the app's model with `const { invoke } = globalThis.prism; const answer = await invoke(text);` (prism.js is written by the build; load it with `<script type="module" src="prism.js"></script>` before app.js).
- Accessible: real `<button>`, `<label for>`, headings in order, one `<main>`.

## Components (`data-slot`)
| Slot | Element | Variants and notes |
| --- | --- | --- |
| page | div | Page container: centred, max width, side padding |
| button | button | `data-variant`: default, outline, secondary, ghost, destructive. `data-size`: sm, lg, icon |
| badge | span | `data-variant`: default, secondary, outline, success, destructive |
| card | div or section | Surface. Children: card-header, card-content |
| card-header | div | Holds card-title and card-description |
| card-title | h2 or h3 | |
| card-description | p | Muted text |
| card-content | div or form | |
| field | div | Wraps label, input or select, and field-error. Add `data-invalid` when invalid |
| label | label | |
| input | input | Set `aria-invalid="true"` and `aria-describedby` when invalid |
| select | select | |
| field-error | p | Error text |
| table | table | `data-align="end"` on numeric cells |
| chart | figure | `data-type="bar"` `data-values="A:1,B:2"` and an `aria-label` |

## Utilities (Tailwind names, bounded to tokens)
- Layout: flex, grid, block, hidden, inline-flex, flex-col, flex-wrap, flex-1, w-full, mx-auto, items-{start,center,end,baseline,stretch}, justify-{start,center,end,between}, grid-cols-{1,2,3,4,6,12}.
- Space (scale 0 1 2 3 4 5 6 8 10 12 16): gap-N, p-N, px-N, py-N, pt-N, pb-N, m-N, mt-N, mb-N.
- Type: text-{xs,sm,base,lg,xl,2xl,3xl,4xl,5xl,6xl}, font-{normal,medium,semibold,bold}, font-display, font-mono, tracking-tight, tabular-nums, truncate.
- Colour roles: text-, bg-, border- followed by one of background, foreground, card, card-foreground, primary, primary-foreground, secondary, secondary-foreground, muted, muted-foreground, accent, accent-foreground, destructive, success, warning, info, border, brand, brand-foreground.
- Shape: rounded-{sm,md,lg,xl,full}, border, border-b.
- Responsive prefixes: sm:, md:, lg: on any utility (for example md:grid-cols-3).
