# A design system that makes an ugly Prism app hard to write

Status: accepted, being built. Four directions were spiked and measured on 2026-11-24. Asked "Build the closed vocabulary (direction D) as proposed?", the owner answered on 2026-11-24: "Yes, build D". The recommendations in the decisions table below are taken as proposed. The spikes, the measuring script and the raw results are in `design-system/spikes/`.

## The answer

Recommend **a closed vocabulary**: the page stays plain HTML, but its look can only be said in words the catalogue defines.

- **Components** are named on ordinary elements with `data-slot` (and `data-variant`, `data-size`), the same attributes shadcn/ui renders today.
- **Utilities** use the Tailwind names every agent already writes, such as `gap-4` and `text-muted-foreground`, bounded to the brand tokens.
- **The build compiles one stylesheet** from only the components and utilities the page uses.
- Anything outside the vocabulary has no CSS to compile, so `check` refuses it by name, with the nearest token or component as the remedy.

An off-system colour, size or font cannot be expressed, and the agent writes what it already knows. On the spike budget screen it costs 19.9 KB per holo (5.4 KB gzipped), against 363 KB for real shadcn. With the same prompt and the same model, a fresh agent built a clean messenger in about 3 minutes that passed the gate first time and passed axe with no violations in all three themes.

## Why this question, from first principles

An ugly app comes from four things:
- off-system colours and sizes;
- missing states (hover, focus, invalid, empty, loading);
- poor composition;
- poor contrast.

Lovable's polish comes from removing the first two by construction, and from a vocabulary whose composition models have seen millions of times. Prism can go further than Lovable on two of them:
- **Values off the scale cannot be expressed at all.** Lovable flags them and retries.
- **Contrast is checked from the tokens before any browser runs.** Every colour is a role, so every foreground and background pair a theme defines can be computed statically.

## What Lovable does (additions to the first study)

Read from docs.lovable.dev/features/design-systems on 2026-11-24.

- **The schema.** `design-system.json` is "the canonical, machine-readable schema" holding tokens, a component catalogue (variants, props, examples) and stack constraints. `components.md`, `design-tokens.md` and `library-guidelines.md` are rendered from it on every release, and a hand-written `system.md` holds intent.
- **File-copy attach.** Components are copied to `src/design-system/<slug>/`, and the knowledge files to `.lovable/rules/libraries/<slug>/`. Local edits to copies are overwritten on update.
- **Adherence.** Every generation is scanned for:
  - raw colour literals;
  - "one-off values that bypass the design system's tokens or scale";
  - inline styles that override defaults;
  - local implementations of catalogue components.
  On a violation Lovable "automatically retries to correct them". The docs do not say it blocks.
- **Theme choice.** The design-system docs describe no look picker. The look-first card is in the generation flow, as the first study recorded.

Prism takes the schema, the four adherence rules and the look-first card, and makes adherence a hard gate rather than a retry.

## What the real host allows

The pages were mounted exactly as holospace-shell's `view.mjs` mounts a View (shell at `ef722c20`): one `srcdoc` document, sandboxed, under `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:`. Four facts follow, and each constrains every direction.

1. **No `import` between a View's files.** The shell inlines each script, so `import './x.js'` resolves to the shell's origin and is refused.
   - This breaks the starter page released in 0.11.2: in the holospace, pressing Enter does nothing (`spikes/hostcheck.mjs`, case `starter`). It works only under `run`.
   - The fix is tested (`starter2`): load `prism.js` as its own module script and read `globalThis.prism`.
   - The design system's runtime is therefore one classic script, and the gate refuses an `import` between page files.
2. **No fonts.** The policy has no `font-src`, and `viewFiles` drops any file that is neither text nor an image. Geist shows only where it is installed. Proposed to Holospace: allow `font-src data:` and pass `woff2` as data URLs.
3. **The View does not see the frame's theme.** The frame sets `dark` and `immersive` on the shell's `<html>`, while the View follows the operating system's `prefers-color-scheme`. Proposed to Holospace: post `{ holospaceTheme }` to the View on mount and on change. The design system's runtime applies it, and it falls back to `prefers-color-scheme` until then.
4. **No autofocus on load.** `focus()` without a user gesture logs a permissions-policy error, so the starter page's console is not clean in the holospace.

## The four directions, measured

All four directions draw the same budget screen: totals, a form with one validation error, a bar chart and a transactions table. Measurements were taken locally with Chrome 4x CPU throttling, as the median of 7 runs; axe ran with the WCAG 2.1 AA and best-practice rules.

| | A. Web components | B. Real shadcn, compiled | C. View as data | D. Closed vocabulary |
| --- | --- | --- | --- | --- |
| How it is written | `<ui-card heading>`, `<ui-field>`, plus the page's own CSS | JSX with shadcn components and Tailwind classes | One `view.json` tree of catalogue nodes | HTML with `data-slot` components and token-bounded Tailwind names |
| Bytes per holo | 16.9 KB (5.2 KB gz) | 363 KB (112 KB gz): react-dom 184 KB, Radix 56 KB | 21.4 KB (6.3 KB gz) | 19.9 KB (5.4 KB gz) |
| First contentful paint | 172–192 ms | 428–1152 ms (blank until React renders) | 188–192 ms | 172–176 ms |
| Draws in the real holospace | Yes | **No** as written (`defer` is lost when inlined), yes with the script moved to the end of `body` | Yes | Yes |
| Adherence | None on the page's own CSS; components are sealed | A lint over arbitrary Tailwind values and colours | By construction: only node types exist | By construction for values; the gate refuses unknown classes and slots |
| Added to the npm package | ~10 KB | ~25 MB: esbuild-wasm 12.7 MB and Tailwind's wasm engine 11.6 MB, plus React and Radix sources. The cap is 12,239 KiB with 54 KiB free | ~15 KB | ~60 KB (estimate: catalogue, components, compiler, gate) |
| Deterministic | Yes | Yes (two builds byte-identical) | Yes | Yes (pure function of the page and the theme) |
| Themes and dark mode | Tokens pierce the shadow root | Tokens via Tailwind's theme | Tokens | Tokens; a theme is a token file, contrast-checked |
| On-screen edit (#888) maps a pick to | The host element (shadow internals are hidden) | A rendered DOM node with no source location | A node path in `view.json` | The element's `data-slot`, its variant and the tokens it uses |
| axe, light / dark / phone | 1 / 0 / 1 (the kit's success badge) | 0 / 0 / 0 | 3 / 2 / 3 (the renderer omits `main`) | 1 / 0 / 1 (the kit's success badge) |

The one contrast failure in A, C and D is the brand kit's own pair. Light `success` (#1f7a4d) on `success-subtle` (#e0ece6) is 4.38:1, below the 4.5:1 AA needs for 12px text. B passed only because its badge used another variant. A static contrast check over token pairs catches this before a browser runs.

### The ergonomics test

Two fresh agents (Sonnet, no context from this work) were each given only one catalogue (`spikes/d-vocab/CATALOGUE.md` or `spikes/c-data/CATALOGUE.md`) and the same prompt: "Make me a messenger: a list of conversations on the left …, message bubbles from me and from the other person, and a box at the bottom to write and send a message. It should look clean and premium, and work on a phone."

| | C. View as data | D. Closed vocabulary |
| --- | --- | --- |
| Time | About 3 min | About 3 min |
| Gate refusals on the first build | Not applicable | 0 |
| axe, light / dark / phone | 4 / 3 / 4 violations | 0 / 0 / 0 |
| Result | A table of conversations and a stack of cards, one per message. The vocabulary cannot express a bubble, a list or alignment, and the agent could not work around it | A recognisable messenger: a selected conversation, bubbles on both sides, a composer. Gaps: equal columns, no pinned composer, no avatar |

Both agents named the same missing pieces: a list and its items, a message bubble, a scroll area, a textarea, an avatar and a sidebar layout. The catalogue below adds them. The lesson about C is structural: a data vocabulary must grow its renderer for every new kind of app, while D grows a stylesheet entry the agent can already compose around.

### The four reference apps under each direction

| | A | B | C | D |
| --- | --- | --- | --- | --- |
| Chess board | Custom element | Grid of buttons in JSX | Needs a `board` node and its renderer | `data-slot="board"` grid with roving focus in the runtime |
| Klondike, drag and drop | Custom element | dnd-kit (+40 KB) | Needs a `card-stack` node; drag state in the renderer | `data-slot="stack"` with the runtime's pointer and keyboard moves; every move is sent to the model |
| Budget, with a chart | As measured | As measured, recharts would add ~100 KB | As measured | As measured; the chart is drawn by the runtime from token colours |
| Messenger | Custom elements | shadcn | Failed the ergonomics test | Passed with gaps, fixed by the added slots |

## The recommended design

### The vocabulary
- **Tokens.** Generated from the brand kit's DTCG file (`brand/tokens/hologram-tokens.json`), never copied by hand:
  - colour roles in light and dark (`hologram-light`, `hologram-dark`), and immersive as dark with a transparent ground and translucent surfaces;
  - type scale, weights and tracking;
  - the spacing scale, radii, motion and focus ring.
  The kit has no `shadow-xs`, `shadow-sm`, z-layers or line heights yet. Prism adds them, marked as additions, and proposes them upstream.
- **Components** (catalogue `data-slot`s):
  - controls: button, input, textarea, select, checkbox, switch, slider;
  - surfaces and data: card, list and list-item, table, badge, avatar, skeleton;
  - overlays and navigation: tabs, dialog, sheet, popover, tooltip, toast;
  - states and forms: empty, error, field and field-error;
  - app patterns: chart, board, stack (draggable card pile), bubble, composer, scroll-area, sidebar layout.
  Native elements carry the semantics (`<dialog>`, the popover attribute, `<input type=range>`, `role=switch`). One classic-script runtime adds what HTML lacks: tabs, toasts, board focus, drag and drop, charts, and the theme message.
- **Utilities.** Tailwind's names for layout, space, type, colour roles and shape, with `sm:`, `md:` and `lg:`, each mapped to a token. Arbitrary values (`p-[13px]`) and palette colours (`bg-red-500`) do not exist.

### Where the bytes come from
- The build writes `ui.css` and `ui.js` beside the page, as it writes `prism.js`. The author never edits them, and a page holding its own copy is refused (`page.reserved`).
- `ui.css` is a pure function of the page's classes and slots, the theme file and the prism-code version. The same sources give the same bytes, and nothing about the folder or the machine enters them.
- Upgrading prism-code may change `ui.css`, and so the app's address, exactly as `prism.js` does today.

### Themes and the look-first step
- **No style named:** the Hologram brand, with no theme file.
- **A style named:** the skill offers three palettes, two type pairings and two densities, and records the choice in two places, both outside `view/` so neither ships as authored page:
  - `app/DESIGN.md`, the intent in words, which the agent re-reads every turn;
  - `app/design/theme.json`, a DTCG override of colour roles, radius and fonts.
- The build compiles the theme in. `check` refuses a theme whose foreground and background pairs fail AA contrast (`design.contrast`).

### The gate, in `prism-code check`
All diagnostics are typed `prism/report/1` entries with file, line and a remediation naming the token or component to use. They are registered in `model/sdk-diagnostics.toml` with conformance cases.

| Code | Refuses | Remediation names |
| --- | --- | --- |
| `design.class` | A class outside the vocabulary, arbitrary values included | The nearest utility, for example `p-[13px]` → `p-3` |
| `design.slot` | A `data-slot` or variant the catalogue lacks | The closest catalogue component |
| `design.color` | A colour literal (`#hex`, `rgb()`, `hsl()`, `oklch()`, a named colour) in the page's HTML, CSS or JS | The colour role whose value is nearest in the active theme |
| `design.value` | A raw length in the page's own CSS | The token on the scale nearest it |
| `design.font` | A font family outside the theme | `font-sans`, `font-display` or `font-mono` |
| `design.inline-style` | A `style` attribute, or `<style>`, that sets a value without a token | The utility that says it |
| `design.fork` | A stylesheet rule that targets a catalogue slot | Use the variant, or propose a slot |
| `design.import` | An `import` between page files (inert in the holospace) | `globalThis.prism` and `globalThis.ui` |
| `design.contrast` | A theme pair below WCAG AA | The token to change and the ratio needed |

The escape hatch is for real-time pages (canvas, WebGL). `app.js` may draw anything, but its colours come from `ui.token('primary')`, and the same colour rule applies to its source.

### The catalogue
- `prism-code design --json` prints `prism/design/1`: tokens with values per theme, components with slots, variants, states, accessibility notes and an example, utilities, and the rules above.
- The skill's `references/design.md` is generated from it.
- This is Prism's `design-system.json`.

### On-screen edit (#888)
- A pick maps to its nearest `[data-slot]` ancestor (the component) and its `data-variant` (the variant).
- Style edits write catalogue tokens. The edit session's provisional scale names (`--text-*`, `--space-*`, `--radius-*`) are kept as the catalogue's names.

### init, the skill, the reference apps
- **init** writes a starter page built only from the catalogue, with no hand CSS. It fixes the `import` and autofocus faults above.
- **The skill's page step:**
  - settle the look first;
  - build from the catalogue, imitating the nearest reference app;
  - run `check` until clean;
  - then a real-browser pass of every action including refusals, all three themes, phone width and a clean console.
- **Reference apps:** chess, Klondike, a budget tracker and a messenger, each from `npx prism-code@latest init`, with screenshots in every theme and at phone width, and an honest side-by-side with Lovable.

## Licences

| Taken | From | Licence | How |
| --- | --- | --- | --- |
| `hologram-tokens.json` | hologram-brand-kit `brand/tokens/` | MPL-2.0 (repository default) | Vendored verbatim with its notice. MPL is per file, so the MIT package may carry it unchanged. The generated CSS holds values only; owner to confirm |
| Component anatomy and metrics | shadcn/ui new-york-v4, vendored in the kit | MIT | Reimplemented as CSS, with attribution in the catalogue |
| Geist, Archivo | the kit's `brand/fonts` | SIL OFL 1.1 | Not shipped until Holospace allows fonts (fact 2) |

## Decisions for the owner

| Decision | Recommendation | Evidence |
| --- | --- | --- |
| Direction | D, the closed vocabulary | Smallest bytes with the full look (19.9 KB), fastest paint, adherence by construction, an agent's first build passed the gate and axe, and it fits the package cap |
| Where `ui.css` and `ui.js` live | Written by the build beside `prism.js` | No copies to fork; the same page gives the same bytes |
| The 0.11.2 starter page fault | Fix it in this work, in the new starter page and a `design.import` check | Measured inert in the holospace |
| The brand kit's tokens under MPL-2.0 in an MIT package | Vendor the file verbatim with its notice, or relicense `brand/tokens` | File-level copyleft; owner's repositories on both sides |
| Theme passing and fonts in the holospace | Propose both to holospace-shell | Facts 2 and 3 |
| Qortara governance | Owner action | This repository's AGENTS.md has no Qortara routing and there is no GOVERNANCE.md, so the policy is NOT_ESTABLISHED. This work follows AGENTS.md as written |

## Plan once the direction is chosen

1. **SPEC first.** Add DK-54, the design vocabulary and its gate, and register the diagnostics with conformance cases.
2. **Tokens.** Generate tokens from the vendored DTCG file, with a test that regeneration is byte-identical.
3. **Catalogue, components, runtime and compiler** in `src/design/`, and `prism-code design --json`.
4. **The gate in `check`,** with remediations tested to actually fix.
5. **The starter page, the look-first step and the skill.**
6. **The four reference apps,** each checked by the gate, axe, a browser click-through, `prism-code verify` and the brand e2e in `prism-design-frame/holospace-e2e`, with every number published.

## What was built, and where it differs from the plan

Built on `claude/design-system-d7f54f` as DK-54. The names changed from the proposal above: the build writes `prism.css` and `prism-ui.js` (not `ui.css` and `ui.js`).

### The owner's later instruction: reuse shadcn/ui's components

After the first build the owner said: "make sure we are using existing modules and components" from shadcn-ui/ui, and "lets aim to reuse existing shadcn modules and components". The first catalogue was written after shadcn's anatomy by hand. It is now taken from shadcn's source:

- **Source.** shadcn/ui's 61 component files (new-york-v4, MIT) are vendored in `sdk/npm/prism-code/design-source/shadcn-ui`, byte for byte at the commit the brand kit pins (`683a5a9b`).
- **Compile.** `scripts/design-shadcn.mjs` reads the classes each `data-slot` carries, and each `cva` variant, and has Tailwind 4.3.3 compile them per slot. Tailwind is that script's tool only; prism-code ships the CSS.
- **Use.** A page writes the markup shadcn's components render, with shadcn's own `data-slot`, `data-variant` and `data-size`. There is no React.
- **Prism's additions** are kept apart in `src/design/adopt.mjs`: brand and success variants, a native element where shadcn leans on Radix, and the corrections that hold text to 4.5:1 on the brand's colours (an idle tab at 60% ink is 3.66:1).

| shadcn/ui's 61 components | Count |
| --- | --- |
| Taken from source (104 parts) | 24 |
| Drawn by Prism on a native element (`<dialog>`, the popover attribute, `<input>`) | 19 |
| Not in the catalogue yet | 18 |

The second and third rows need the state Radix keeps in JavaScript. The next step is a small state layer in the runtime, so their styles can come from source too.

Direction B (React, Radix and shadcn compiled in process) stays rejected on its measured numbers: 363 KB per app, and about 25 MB added to a package with 54 KiB of room. shadcn's dashboard block rebuilt in the catalogue is 87 KB (17 KB gzipped), with no axe violation in light, dark or at phone width.

### Also built since the proposal

- **Icons:** 156 from lucide-static 1.66.0 (ISC); a page carries only those it names; `design.icon` refuses any other.
- **Presets:** `paper`, `noir`, `evergreen`, `terracotta` and `midnight`, each held to the contrast gate.
- **Prism's own components** for what shadcn has none of: the app shell, a hero, a wordmark, steps, choice cards, charts, a game board, card piles, a conversation thread.
- **The study of Lovable's output:** `lovable-alignment-study.md`.
- **Reference apps** under `examples/design/`, each rebuilt from `init` by `examples/design/build.mjs`.

### Measured

| What | Figure |
| --- | --- |
| Design compile, per build | 2 ms |
| Design gate, per check | 3 ms |
| A fresh `init` app: check, build | about 4 s |
| The starter page, with the design system | 33 KB (10 KB gzipped) |

The compile is too fast for a cache to help, so none was added. `build` reports the BLAKE3 label of `prism.css` and `prism-ui.js`, so a store keeps one copy of an identical sheet and a host can cache by label.

### The owner's decision on merging and publishing

On 2026-11-24, with the build in progress, the owner said: "when done publish and merge". Done was stated back to him as: the Rust gates pass, the reference apps verify on the final catalogue, the full test suite passes on the merged tree, and CI is green on the pull request. He then said "proceed" to the closing list, which ends "Push, open the PR, merge and publish".

### Not done

- A holospace cannot load fonts, and its View does not see the frame's theme. Both are proposals to holospace-shell (see `FINDINGS.md` in the session notes).
- The brand kit's four contrast failures are corrected in prism-code, not in the kit.
- Third-party shadcn libraries: none is vendored. Each needs its licence read first.
