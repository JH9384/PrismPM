# Proposal: edit a Prism app on screen, where it runs

| | |
| --- | --- |
| Capability | DK-53, `prism.on-screen-edit/1`, built on DK-52 (an app's own page under `view/`) |
| Status | Phase 2 slice built and tested on Klondike solitaire. Phases 3 and 4 are designed, not built |
| Code | `sdk/npm/prism-code/src/edit/`, `src/edit-cli.mjs`, `test/on-screen-edit.test.mjs` |
| Study | [on-screen-edit-study.md](on-screen-edit-study.md): Playground-2.0, ideas only |
| Wider plan | Phase D of the Lovable-grade experience plan |

## Summary

`npx prism-code@latest edit` runs the app and opens it in the browser. The person clicks Edit, then clicks anything:

- they type new words where the words are;
- they pick a colour, a size, spacing or corners in a small panel beside the element;
- or they say what they want: "bigger and bold", or "say 'Deal again'".

The change is on screen in about 60 ms. It is written into the page's own files under `app/view/`, kept as a version, and sealed in about 30 ms into the holo `build` would write. The holo's address is therefore known for every version. Undo, redo and going back are moves between versions, so the same page returns to the same address.

An edit in any other editor (VS Code, the in-browser IDE, an agent) reaches the running app the same way: a stylesheet is swapped in place and a text is set in place, so the game in progress is kept.

The editor never enters the app. A holo built with or without it is the same bytes, and a test holds this.

## The experience, screen by screen

```
 1. Open                                   2. Pick                                   3. Change
 ┌────────────────────────────────────┐    ┌────────────────────────────────────┐    ┌────────────────────────────────────┐
 │ ♠ Solitaire   [Rules proved]  [New]│    │ ♠ ┏Solitaire┓  [Rules proved] [New]│    │ ♠ ┏Klondike┓   [Rules proved] [New]│
 │                                    │    │ ┌ Heading ──────────────── × ┐     │    │ ┌ Heading ──────────────── × ┐     │
 │   the app, running, playable       │    │ │ Type on the page to change │     │    │ │ Text colour  ● ● ◉ ● ●     │     │
 │                                    │    │ │ Text colour  ● ● ◉ ● ● ⊘   │     │    │ │ Size   − 18 px +           │     │
 │      Click anything to change it.  │    │ │ Fill         ● ● ● ● ● ⊘   │     │    │ │ [bigger and bold      ] →  │     │
 │  ( ✎ Done  ↶ ↷  Versions 1  Code  │    │ │ Size − 18 px +             │     │    │ │ Doing: bigger, bold.       │     │
 │    v1 · 6a4027bf… )                │    │ │ Space − 0 px +             │     │    │ └ Part of the page: authored,┘     │
 │ 11 of 11 rules proved · 17 tested  │    │ │ Corners − 0 px +           │     │    │   not proved.                      │
 └────────────────────────────────────┘    │ │ [Or say it: bigger and bold]→│   │    │ ( ✎ Done ↶ ↷ Versions 3  Code      │
                                           │ └ Part of the page: authored ┘     │    │   Saved · v3 · e2281b… · 31 ms )   │
                                           └────────────────────────────────────┘    └────────────────────────────────────┘
```

1. **Enter.** `prism-code edit` opens the app with editing on. The hint "Click anything to change it." shows for three seconds. Anywhere else, the one Edit button at the bottom turns editing on, and the same button reads Done to turn it off. While editing, clicks do not reach the app: a click on New game picks the button instead of dealing.
2. **Point and pick.** Hovering outlines an element with a dashed line. A click picks it with a solid outline, and a panel opens beside it, named in plain words: Heading, Button, Text, Top bar. When the change will apply to several elements, the panel says "and 51 more like it".
3. **Words.** If the element's text is in `index.html`, the click puts the caret there. Typing changes it, Enter keeps it, Escape puts it back. Text drawn by the page's script, such as the move counter, says so: "Drawn by the page's script, so its words change in the code."
4. **Style.** The panel has the few controls that matter.
   - Text colour and Fill show the page's own colour tokens as swatches, the current one ringed, plus "as the page had it".
   - Size, Space and Corners step up and down a scale of tokens.
   - Each click is one version, shown at once.
5. **Plain words.** Typing "much bigger, bold and green" in the panel's field becomes the same edits the controls make, scoped to the picked element. A word the editor does not know is named back and never guessed.
6. **Undo and redo.** The two arrows, or Ctrl+Z and Ctrl+Shift+Z, from the app or the editor. While the words of an element are open for typing, Ctrl+Z undoes typing once something has been typed, and the last page change before that.
7. **Versions.** The Versions drawer lists every change, newest first, with when, what and its fingerprint (the start of the holo's address).
   - Show displays that version as it was, read-only.
   - "Go back to this" makes it the newest version. The address is the earlier one, because the page is the same.
8. **Code.** The Code drawer holds the page's files. After an on-screen edit, the changed text is selected in the file. Typing in the drawer updates the app as you type. The same files are in `app/view/` for any other editor.
9. **Leave.** Done, or Escape twice. There is nothing to save, because everything already is.

At phone width the panel becomes a sheet above the dock, the drawers fill the screen, and the trust line hides. Light and dark follow the system. From the keyboard:

- Tab moves into the app and picks what gets focus.
- The arrows move to the parent, the first child and the siblings.
- Enter opens an element's words for typing.

## The architecture

```
 person's machine, loopback only
 ┌─────────────────────────── editor origin 127.0.0.1:4110 ───────────────────────────┐
 │ shell (src/edit/shell/)  ──fetch──▶  editor server (server.mjs)                     │
 │   panel, dock, drawers                 writes view/, versions (store.mjs),         │
 │   words.mjs                            seals (seal.mjs = build's holoFromSnapshot) │
 │        ▲ │ postMessage, protocol.mjs only                ▲ fs.watch view/           │
 └────────┼─┼───────────────────────────────────────────────┼───────────────────────────┘
          │ ▼                                               │  any other editor writes
 ┌──── page origin 127.0.0.1:4111, framed, page policy ─────┼──┐   view/ (VS Code, IDE,
 │ app's own page from view/ on disk + prism.js from holo   │  │    an agent)
 │ agent.mjs, added to index.html only as it is served      │  │
 │ POST /_hologram/intent → the built holo's guest           │  │
 └───────────────────────────────────────────────────────────┘  │
```

### Where the edit layer runs
In `prism-code edit`: two servers on loopback and the editor page. The agent is written into the page as it is served, and nothing of the editor is ever on disk in `view/`.

The same agent and protocol are meant to be hosted by the holospace's frame and the IDE's preview tab, which own those surfaces. That step is theirs to take; see Coordination.

### From a picked element to its source
The page server reads `index.html` into a list of its elements, in document order (`source.mjs`, `pageElements`). It writes that list into the agent it serves.

The agent runs first, before the page's own scripts, and pairs each element in the DOM with its entry by tag, id and classes. Elements the script creates have no entry, and are named as drawn by the script.

- **A text edit** replaces exactly the text range of that element in the file, and nothing else.
- **A style edit** writes one rule per selector in one block at the end of the page's own stylesheet, every value a token.
  - The agent chooses the selector: the simplest of the element's own (`#new`, `button.primary`, then a parent chain) that a probe rule shows wins over the page's rules.
  - Content the model decides, such as a legal move or a total, reaches the page through `invoke`. Changing it is a rule change; see Phase 3.

### Reaching the running app without a rebuild
Each change goes to the running page in two steps. First the shell sends a style to show, or the typed text is already on screen. Then the server's answer names the smallest step from the old page to the new one (`stepBetween`):

- load a changed stylesheet again, in place;
- set changed texts in place;
- or, for anything else, load the page again.

The page swaps a stylesheet only once the new one has loaded, so nothing flickers.

### Sealing a version
A page change leaves the model, its snapshot, the kernel's verdict and the guest's agreement with the model unchanged. The sealer takes them once when it opens, about 1.7 s on solitaire, as `build` does. After that it writes each version's holo with the build's own function, `holoFromSnapshot`.

- The address of a version is the address `build` writes for the same files. On solitaire, v1 sealed to `blake3:6a4027bf…`, the address the build had just written.
- A test holds the editor's seal and `build`'s holo to the same bytes.
- The last 32 holos are kept in `.prism/edit/holo/`. Every version's files are kept under their labels in `.prism/edit/blobs/`. No build reads `.prism`.

### The IDE and the screen in step
- The editor watches `view/`. Any change on disk becomes a version, "Changed in the code", sealed and stepped into the running app.
- An on-screen edit is a file write, so any editor watching the folder sees it.
- The Code drawer is a small in-editor view of the same files. The full IDE (Monaco, open folder) is the IDE session's; it plugs in by writing the folder, or by speaking the same protocol.

## What crosses the sandbox

The page runs on its own origin, in a frame with `sandbox="allow-scripts allow-same-origin allow-forms"`, under the page policy every served page has:

- it loads only its own files;
- it connects only to its own origin;
- it can be framed only by the editor's origin (`frame-ancestors`).

`allow-same-origin` keeps the page's own origin, so its storage and `invoke` work as they do under `run`. Its origin is not the editor's, so it cannot reach the editor. Chrome prints its generic warning about the two flags together; that warning is about a frame of the same origin as its parent, which this is not.

Between the page and the editor only the messages of `protocol.mjs` pass. Each side checks:

- that the message comes from the other's window and origin;
- its type, from a closed list;
- every field and its bound;
- that it has no extra field.

| Direction | Messages | Why |
| --- | --- | --- |
| page → editor | `ready`, `hover`, `select` (index, tag, label, selector, count, text, editable, rect, a few computed styles), `deselect`, `text` (index, new text), `key` (undo, redo, escape) | What the person points at, and what they typed in place |
| editor → page | `mode`, `style` (CSS to show), `text`, `reload` (a stylesheet's path), `select` | Show a change before the file has it, and take the file's change |

Nothing that runs code crosses, and no network address does.

- Only the editor server writes files. It takes a write only from its own origin, as JSON, within 1 MiB.
- A write must name a file of the page. `prism.js` is refused, and so is every page the build would refuse.
- Both servers refuse a request for any other host, so a rebound DNS name reaches nothing.
- All of it is tested.

## Speed, measured

Measured on Klondike solitaire, 2026-11-24, Windows 11, Node 22, Chrome in the Claude desktop app.

"Shown" is the time from the click to the page reporting the new computed style, before the next paint.

| Edit | Target | Measured |
| --- | --- | --- |
| Text, in place | under 100 ms | 0 ms on screen (typed where it is); written 69 ms after Enter |
| Style (fill, size, weight, corners) | under 100 ms | shown in 19 to 70 ms; written in 10 to 70 ms |
| Page edit sealed as a new version | under 2 s | 25 to 47 ms per version after the sealer opens (1.7 s once: snapshot 283 ms, kernel's record 1,456 ms). A full `build` of the same app takes 3.5 s |
| Undo | | written in 12 ms; the address returns to the earlier version's (`59073b86…`) |
| Change in another editor | | in the running app, without a reload, after the 80 ms watch pause; sealed in 47 ms |
| Code drawer | | written in 13 ms after the 450 ms typing pause; sealed in 25 ms |
| Model edit | live progress | not built (Phase 3) |
| Text, style and undo, start to finish | 30 s for a first-time user | 1.4 s scripted. No first-time person has tried it yet |

## Honesty

The trust line in edit mode reads, for solitaire: "11 of 11 rules proved by Lean · 17 of 17 examples tested · page authored, not proved · app 59073b86…".

- The panel says of every element "Part of the page: authored, not proved", or that the page's script draws it.
- The words "proved" and "tested" come from the kernel's verdict and the examples the built holo replayed.
- Nothing about the page is called proved.

## Voice, the goal this serves

The owner's goal is Prism apps rendered in real time and driven by voice. The editor already has the channel voice needs: a sentence about the picked element becomes bounded, scoped edits, each one a version.

1. **Speech to text, on this machine.** The browser's speech API turns speech into text. In Chrome, by default, it sends the audio to Google's servers, which breaks "serverless, offline". Newer Chrome versions offer on-device recognition. It must be required, and its absence said plainly. An on-device speech model run in the tab (WebAssembly or WebGPU) is the fallback, and would be a dependency.
2. **Text to edits.** The plain-words reader takes a fixed vocabulary today. A free sentence ("make the cards bigger on phones and the felt darker") needs a language model.
   - Whatever the model is, its output is held to the same contract as the panel: edits from `words.mjs`'s set, scoped to the picked element, refused by name when out of bounds, each one a version that undo reverses.
   - The model proposes, the editor checks, the file and the seal record.
3. **Voice for rules.** "A king may go on an empty column only" is a rule change. It goes to the model and is proved again (Phase 3). Voice never changes a rule without the proof showing which guarantees held.

## Phase 3: rule edits on screen (designed, not built)

- **Finding the rule.** The agent marks elements whose content came from an `invoke` answer. The page client can tag the request; the page would then call `invoke` through a wrapper. Picking such an element offers "Change the rule".
- **Proving it again.** The rule's source in `app/src/` opens beside the app. A change goes through the IDE's existing loop, where LexLean checks in about 0.4 s and Lean's kernel proves in the tab. The live progress reads "Checking…", then "Proving 4 of 11…".
- **Showing the result.** The guarantees appear as three lists in plain words: still hold, changed, failed. A failed one names the request that breaks it.
- **Running it.** Only a model that proves is built and replaces the running app. The sealer warms again from the new snapshot.

## With the design system (DK-54; agreed, not built)

The design system, DK-54, is agreed with its session. Once it is on `main`, a page that links its `prism.css` is edited through it:

- **Components.** A picked element maps to its nearest ancestor-or-self with `data-slot`, the catalogue component. A variant or size change is an edit of `data-variant` or `data-size` in `index.html`, checked against `COMPONENTS[slot].variants`.
- **Utilities first.** Where the element's classes are in `index.html`, a style edit swaps a utility class (`p-4`, `text-sm`, `rounded-lg`, `text-muted-foreground`), checked with `known` and `nearest` from `src/design/utilities.mjs`. Hide toggles the `hidden` utility.
- **The stylesheet block.** It stays for pages that are not on the system and for script-drawn elements. Its selectors are ids and classes, never `[data-slot]`, and every value is `var(--token)` or a plain keyword, which the design gate accepts.
- **Reserved files.** `prism.css` and `prism-ui.js` are written by the build and never edited.

## Phase 4: every app (designed, partly true already)

- Nothing is added to the app, and nothing needs setting up. Any app from `init` has `view/index.html`, and `edit` works on it.
- **Tried:** the solitaire page, and the test fixture page.
- **Not yet tried:**
  - chess, whose page under `prismpm-dx/chess` has no `view/` yet;
  - a budget tracker;
  - slices of frontiers-and-foundations and holo-messenger.
- **Known limits:**
  - Pages that build their whole DOM from script get style edits but not text edits.
  - Pages with no stylesheet of their own are refused style edits (`edit.source`).
  - Moving and resizing are not built. They should be layout rules (grid or flex order and gap) written as tokens, not stored coordinates.

## Decisions for the owner

Each decision needs the owner's own words before it is acted on.

| Decision | Recommendation | Evidence |
| --- | --- | --- |
| Merge DK-53 (this branch, cut from #886) | Merge after #886 | 13 of 13 tests pass, including byte identity and `run` serving the page with no agent. The package check passes. The Rust gates (`validate-model`, the conformance case) could not run on this machine, which has no MSVC linker; CI must show them green |
| Reuse anything from Playground-2.0 | No | No licence, and nothing in it is needed: every idea worth having is reimplemented in a few hundred lines |
| Adopt a CRDT (Automerge) | Not now | One writer per project; versions and content addressing already give undo, compare, revert and the same address for the same page. Cost: a second runtime of about 1 MB and two sources of truth |
| Voice: speech-to-text path | On-device only; refuse cloud recognition | Chrome's default recognition sends audio to Google's servers |
| Voice: language model for free sentences | A local model, if any, behind the same bounded edit contract | Serverless rule; the edit contract makes any model's output checkable and undoable |
| Where the editor lives long-term | The same agent and protocol hosted by the holospace frame and the IDE preview; `prism-code edit` stays as the local one | The Holospace and IDE sessions own those surfaces |
| Should `prism-code edit` open the app inside the framed holospace (`space.html`) instead of a bare page | Yes, once the shell can take a local app and host the agent. Until then, the bare page, which is what `run` serves today | Every holospace now has the `<prism-frame>` bar (holospace-shell#4). Editing inside it is what a person will see when the app is shared. It needs the shell to load a holo from this machine and to relay the editor's messages, which is the Holospace session's work |
| Token names for the scales | Settled: the design system's catalogue (DK-54), `--text-xs..6xl`, `--space-0..16`, `--radius-none, sm, md, lg, xl, full`, `--weight-normal..bold`; colours by role name. Display `none` is the one keyword the editor writes | Agreed with the design-system session. A page that loads its `prism.css` gets no tokens declared by the editor; a page's own token of the same name always wins |
| Qortara governance | Owner action | This repository's AGENTS.md has no Qortara routing and no GOVERNANCE.md, so the policy is NOT_ESTABLISHED. This work follows AGENTS.md as written |

## Coordination

- **Authored pages (the parent session, #886).** Told before starting. This branch adds a module and a verb, and changes neither `app-view.mjs`, `prism.js`, the starter page nor DK-52's statement.
- **The IDE and Holospace sessions** were not found among running sessions. Hosting the agent in the holospace frame and the IDE preview is theirs, and is not touched here.
- **Every holospace now has a frame.** Hologram-Technologies/holospace-shell#4 (merged, ef722c2) shows UOR-Foundation/template's `<prism-frame>` bar in `space.html`. With `ide="here"`, its IDE control fires a `prism-ide` event and the page opens Prism IDE in the same holospace. Inside a holospace this changes the design:
  - The way into editing is a control in that bar, beside the IDE control, and not the editor's own Edit button. It would be a frame attribute such as `edit="here"`, firing an event such as `prism-edit`, which the holospace answers by turning the agent's `mode` on. The attribute and event names are the frame's and the Holospace session's to choose.
  - The editor's panel, hint and drawers sit below the bar, from `--prism-window-top`, and never over it.
  - The dock's Undo, Redo, Versions and Code belong with the bar's controls or in the IDE. The local `prism-code edit` keeps its own dock, because `run` and `edit` show no frame.

## Review: where it is magical, where it falls short

**Magical.**
- Click a heading and type. Click a swatch and see it at once.
- Undo from inside the game, and the address returns to the earlier one.
- Every version has a real holo address in about 30 ms, the one a 3.5 s build would give.
- A change saved in another editor restyles the running game without losing the deal.

**Falls short.**
- No real first-time person has tried it. The 30-second target is unmeasured.
- Text drawn by the page's script cannot be edited on screen, and the panel can only say so.
- Swatches list every colour token, including ones that are poor choices for text.
- The panel reports the hover colour of a button the pointer left while over it.
- Moving, resizing and rule edits are not built.
- The plain-words reader is a fixed vocabulary, not a model.
- Chrome warns about the frame's sandbox flags. The warning does not apply here, but it is printed.
- During testing, a stale editor process from an earlier start kept watching the folder. The fix binds the ports before watching, and a test now holds it.

**What remains.**
- Phases 3 and 4, and voice.
- Hosting in the holospace and the IDE.
- A real-person click-through.
- CI's Rust gates.
