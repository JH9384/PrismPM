# What makes a Lovable app look premium, measured, and what Prism takes from it

Status: study, 2026-11-24. Six apps were generated in the owner's Lovable workspace, signed in, with the prompts of `prism-lovable-alignment-prompt.md` (section 3). The owner said "All six, start now". Screenshots are in the session notes folder, `design-system/shots/lovable-study-*.jpg`. This feeds the design system (DK-54, `design-system.md`).

## How it was run, and what went wrong

- Each prompt went in as typed, in Build mode, naming no style.
- **A mistake of this study.** Four prompts were first typed in four dashboard tabs at once. Lovable keeps one draft across tabs, so they merged, and four projects started from a mixed prompt:
  - one generation was stopped;
  - two stopped by themselves to ask which app was meant;
  - one built the budget tracker from the mix. That project is the budget example below; its prompt held the budget sentence in full, interleaved with fragments of the others.
- The messenger was built through Lovable's own choice card. The booking form came from a follow-up in a stopped project.
- The dashboard choice went wrong once and built a second Klondike, so the dashboard was run again as a clean project.
- Credits spent: eight builds and one stopped generation, against six planned.
- Nothing was published, shared or connected. Billing and settings were not touched.
- **How it was measured.** Every app was measured in its signed-in preview (`id-preview--<id>.lovable.app`, which answers 401 to anyone else):
  - bytes over the wire and decoded, from Resource Timing;
  - first contentful paint, on this machine's network, not throttled;
  - the theme's custom properties;
  - the fonts loaded;
  - lucide icons and shadcn v4 `data-slot` markers;
  - WCAG contrast of every visible text node against its solid background, by the formula axe uses. axe itself could not be injected into the preview.
- **What the probe cannot do.** Text over a gradient or an image is counted as undetermined, not passed. Unlike axe, the probe does not discount glyphs drawn with an outline.

## The six apps

| App | Lovable named it | Look | Fonts loaded | Bytes (decoded) | First paint | Text under AA | Icons |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Chess | "Two-Player Chess" | Dark walnut, wood board, serif heading | none (system serif) | 217 KB (724 KB) | 1,620 ms | 24 of 57: square labels 1.17:1, white glyphs 1.36:1 | none |
| Klondike | "Klondike" | Green felt, paper cards, display serif | Playfair Display | 202 KB (672 KB) | 1,132 ms | 0 of 24 (5 over the felt gradient undetermined) | none |
| Budget | "Ledger" | Warm paper, editorial serif, small-caps labels, one green | DM Serif Display, Work Sans | 204 KB (680 KB) | 5,028 ms | 8 of 24: muted text 4.38:1 | none |
| Messenger | "Parley" | Warm paper, serif wordmark, peach initials avatars, one green | Fraunces, DM Sans | 202 KB (677 KB) | 1,472 ms | 11 of 25: muted lines 3.53 to 3.98:1 | none |
| Dashboard | "Ledgerline" | Dark sidebar, warm paper, KPI cards, area chart, status pills | Fraunces, Manrope | 362 KB (1,286 KB) | 1,516 ms | 11 of 155: pills 3.10:1, deltas 3.68:1 | 9 lucide |
| Booking | "Atelier Rose" | Warm paper, serif wordmark under one icon, numbered steps, choice cards, terracotta | Fraunces, DM Sans | 309 KB (1,075 KB) | 1,904 ms | 0 of 41 | 1 lucide |

Time to a finished first version: 2 to 4 minutes each, read from the chat's timestamps. No app took more than one turn once its prompt was clean.

## What Lovable did, and did not do

- **No look-first card appeared**, in six of six runs, though no prompt named a style. Lovable chose a look itself every time, and said so in its summary. Its choice card appeared only when a prompt was ambiguous: "Which one should I build?", with options, "Write your own…", Skip and Submit.
- **It invents a product.** Every app got a name and a wordmark ("Ledger", "Parley", "Atelier Rose", "Ledgerline"), made-up but plausible data, and an honest note naming what is placeholder.
- **It says what it has not checked:**
  - "I haven't played a test game in the preview yet" (chess);
  - "on phone-sized screens only the conversation list shows" (messenger);
  - "The settings page shows a 'saved' message but doesn't actually keep your changes" (dashboard).
- **Its rules are libraries, not proofs.** Chess used chess.js. The dashboard's save is a fake success. The booking form promises that no two people book the same stylist at once, with no proof behind it.

## What makes it look premium, named

These hold across the six, in order of weight:

1. **A display serif next to a humanist sans**, loaded as web fonts: Fraunces, DM Serif Display or Playfair Display, with DM Sans, Work Sans or Manrope. The heading is 36 to 48 px at weight 400, never bold. This one choice does most of the work.
2. **Warm paper, not white.** The ground is `oklch(97% .008–.015 70–85)`, with cards one step lighter and borders at about 87–90%. The Hologram paper (`#f3f3ee`) is already this.
3. **One saturated accent**, used for the primary action, the active row, the chart and success: green or terracotta. Everything else is ink and paper.
4. **A product, not a page:** a named wordmark top left, then a page title, then content. A header with one action.
5. **Generous rhythm.** The page has a 32 to 48 px top margin, cards are 16 to 24 px apart, and controls are 40 to 44 px tall. Larger radii on surfaces (0.75 to 1 rem) than on controls.
6. **Choice as cards.** Services, stylists and conversations are bordered cards with a second line of detail, not radio buttons or bare lists. Steps are numbered in filled circles.
7. **Few icons, each meaningful:** one in the wordmark and one per KPI or nav item. None decorative.
8. **Small caps and tabular figures** for labels and money.

## lovable.dev's own site, and the owner's two reference images

The owner supplied a reverse-engineering report of lovable.dev's marketing site, drawn from public design audits (the site itself answered the report's author with a Cloudflare challenge), and two reference images: a near-black analytics dashboard with cream ink and a gold accent, and a cream landing page with a serif headline. Both are the bar.

What the report measures, and what Prism now has for each:

| lovable.dev | Value in the report | In prism-code |
| --- | --- | --- |
| Canvas | Paper cream `#FCFBF8`, never white | Preset `paper`: background `#fcfbf8`, cards white, secondary `#f4f1ea` |
| Ink | `#1C1C1C`; muted `#5F5F5D`; tertiary `#8C8C8A` | The same three, as `foreground`, `muted-foreground` and `muted-foreground-subtle` |
| Hairlines | `#ECEAE4` | `border` `#eceae4` |
| Colour | Scarce; one accent, the gradient kept for the logo | One `brand` role per preset; the gate refuses any colour off the roles |
| Type | One family, display 600 with tight tracking (−1.5px at 60px) | `hero` and `page-header`: `--weight-display` (600 for a sans, 400 for a serif), tracking −0.035em |
| Radius | 8px controls, 16px containers | `paper` and `noir`: md 0.5rem, xl 1rem |
| Buttons | Near-black, an inset highlight and a soft layered shadow, tactile | `--shadow-key` on every filled button, `--shadow-key-light` on outline; a half-pixel press |
| Rhythm | 8px base, sections 80px apart | Spaces to 64 (16rem); `hero` opens 4rem down |
| Motion | About 200ms, calm | `--duration` and `--ease` from the brand kit (120ms); reduced motion respected |
| Enforcement | Tokens, a catalogue and adherence checks | The closed vocabulary and the gate, as a hard refusal |

What the two images add, and the components made for them:

| In the image | Component |
| --- | --- |
| A KPI card: label, an icon in a bordered tile, a large figure, a coloured delta with an arrow, a sparkline | `stat` with `stat-icon`, `stat-label`, `stat-value`, `stat-delta` and a `chart` of type `spark` |
| A table with small uppercase heads and a dot beside each status | `table` heads in small caps; `status` |
| A search field with a leading icon and a key hint | `input-group` with `kbd` |
| A sidebar wordmark and icon navigation | `brand`; `list-item` with `icon` |
| A tip bar across the foot | `tip` |
| A chip above a two-line serif headline, a paragraph, a large dark button and an underlined second link | `badge` variant `chip`, `hero`, `button` size `xl` and variant `link` |
| A white card beside the hero with three figures | `card` with a `separator` |

Both were rebuilt as static pages from the catalogue alone, in presets `noir` and `paper`, to check the result by eye. Screenshots: `show-noir-dark.png`, `show-paper-light.png`, `show-paper-phone.png`.

| Page | Bytes (gzipped) | Gate refusals | axe, light / dark / phone |
| --- | --- | --- | --- |
| Dashboard, `noir` | 51 KB (12 KB) | 0 | 0 / 0 / 0 |
| Landing hero, `paper` | 23 KB (7 KB) | 0 | 0 / 0 / 0 |

What still differs from the images: the fonts. The images use a custom grotesque and a display serif; a holospace cannot load fonts yet, so Prism draws them in the system's sans and the serif every system has.

## Where Lovable is weaker than Prism today

- **Contrast.** 54 of 326 measured text nodes are under WCAG AA, in four of six apps, mostly muted grey on paper (3.5 to 4.4:1). Prism's gate computes these pairs from the tokens and refuses a theme that fails. The Prism starter page and the messenger reference app score no axe violations in light, dark and at phone width. The messenger's builder still found two pairs the gate missed (muted text on a chosen list item, 4.24:1, and the small print of a failed bubble, 3.58:1), which go into the catalogue's checks.
- **Bytes.** Each Lovable app transfers 202 to 362 KB (672 KB to 1.3 MB decoded). A Prism page with the design system is 25 to 44 KB.
- **Logic.** Rules come from libraries or are faked ("saved" without saving). Prism's rules are proved by Lean's kernel and replayed as vectors.
- **Phone.** Lovable's messenger hides the chat on a phone; Prism's `split` keeps both.

## The gap, and what Prism does about each

| Gap | Weight | What Prism does | Owner |
| --- | --- | --- | --- |
| Display serif and humanist sans | Highest | (a) Ask holospace-shell to allow `font-src data:` and pass `woff2` as data URLs, so a page can carry subsets of OFL fonts. (b) Until then, give themes system display stacks that read as chosen (`"Iowan Old Style", "Palatino Linotype", Palatino, Charter, Georgia, serif` for display). (c) Add `font-display` tokens per theme preset | holospace-shell, then prism-code |
| A product wordmark and page title | High | Built: `brand`, `page-header`, `eyebrow`, `hero` | prism-code |
| Choice cards and numbered steps | High | Built: `choice-group`, `choice`, `steps`, `step` | prism-code |
| Icons | Medium | Built: `icon`, 156 icons from lucide-static 1.66.0 (ISC), only those a page names; `design.icon` refuses the rest | prism-code |
| Theme presets that look designed | Medium | Built: `paper`, `noir`, `evergreen`, `terracotta`, `midnight`, each passing the contrast gate; the skill picks one when no style is named | prism-code |
| Rhythm | Medium | Larger default page top margin, card gaps and control heights in a "comfortable" density; surfaces at `radius-xl` | prism-code, brand kit |
| Small caps and tabular figures | Low | Built: `stat-label`, table heads and `eyebrow` in small caps; tabular figures in `stat`, `table` and `badge` | prism-code |
| Speed: 2 to 4 minutes a version | High | Measure Prism prompt to finished app with the skill; cut turns; blocks so an agent composes instead of designs | skill |

## What not to copy

- Muted text under 4.5:1.
- Fake success states.
- Hiding half the app at phone width.
- Fonts from a CDN. Prism carries what it uses, or nothing.
