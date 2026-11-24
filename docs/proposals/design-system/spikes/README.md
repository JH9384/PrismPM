# Design system spikes

Evidence for `../../design-system.md`. These are throwaway spikes, not shipped code, kept so every number can be checked.

| Folder | Direction | Build |
| --- | --- | --- |
| `a-wc` | A. Web components with shadow DOM | The page plus `ui-elements.js`, with tokens prepended to a hand stylesheet |
| `b-shadcn` | B. Real shadcn/ui new-york-v4, React 19.2.8, Radix 1.6.7 | `build.mjs`: esbuild 0.25.5 and Tailwind 4.3.3, at the brand kit showcase's pins |
| `c-data` | C. The view as data | `build.mjs`: `view.json` plus one renderer |
| `d-vocab` | D. The closed vocabulary | `compile.mjs`: tokens, used components and used utilities only. Refuses anything else |
| `agent-messenger` | The ergonomics test | What a fresh agent wrote from each catalogue alone |
| `common/gen-tokens.mjs` | Tokens | Brand kit DTCG to CSS in light, dark and immersive |

## Inputs and where they came from

- Brand kit: Hologram-Technologies/hologram-brand-kit at `f14a9d8cfe6bce14fc8a6ff09ac0f99b01e300be`.
- Holospace shell: Hologram-Technologies/holospace-shell at `ef722c2025481295ccf3ddab63ae952a361a8c4d`. Its `view.mjs` mounts each page as the real holospace does.
- B's npm packages: an existing install pinned to the kit showcase's lockfile.
- Playwright and axe-core 4.x: from the brand e2e harness's install.
- Paths in the scripts are this machine's.

## What was measured

`measure.mjs` measures, for each `dist/`:
- bytes, raw and gzipped;
- first contentful paint, as the median of 7 runs at 4x CPU throttling;
- axe (WCAG 2.1 AA and best practice) in light, dark and at 390px;
- console errors;
- whether the page draws when mounted through the shell's `viewDocument`.

`hostcheck.mjs` mounts a page the same way and presses Enter. It is how the 0.11.2 starter page (`starter`) was found inert, and its fix (`starter2`) confirmed.

Screenshots are kept outside the repository, in the session's notes folder.
