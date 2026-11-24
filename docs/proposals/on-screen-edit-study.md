# Study: what Playground-2.0 teaches about editing an app on screen

| | |
| --- | --- |
| Subject | https://github.com/PlaygroundNow/Playground-2.0, read on 2026-11-24 (50 commits, last pushed 2026-10-02) |
| Licence | None. All rights reserved. Ideas only: no code, markup or asset of it is in this repository |
| Method | Shallow clone, read in full; nothing of it was run |
| Companion | [on-screen-edit.md](on-screen-edit.md), the design this study feeds |

## The facts, checked

| Claim in the brief | Found |
| --- | --- |
| A web environment on connected Automerge documents | True. A "world" document lists "package" documents; each package holds the sources of its blocks as text, synced over a WebSocket and kept in IndexedDB. |
| Every block is one HTML file: one root, one script, styles | True, with nuance. The loader requires one script and one root element and allows any number of style tags. The `blocks/` folder is a snapshot; the live sources are strings inside Automerge documents. File-name suffixes decide the kind: a block or cell becomes a custom element, a mixin is behaviour only, an app is a fragment placed in the world. |
| Behaviour from mixins | True. Draggable, coordinates, world scroll, world sync, theme, upload and code-peers exist, plus several more. The double-click mixin is switched off. Code-peers only shows other people's cursors; text merging lives in the code block. |
| Library editor, spreadsheet cell, table, minimap, spotlight, windows, cursors, pointers | Mostly. The cell's own source is not in the repository, only the mixin that creates cells. The spotlight calls a route the server no longer has. The "pointer" block moves blocks into a device's list; it is not a pointer cursor. |
| Served by Deno; v1.0 ran front-end-authored Deno scripts | Deno and Hono serve it, with Supabase sign-in. The v1.0 claim is in the README only. |
| "Built from a myriad of complex tools" | The README's last paragraph says so, and that the result is "not-so-useful". |
| No licence | True: no LICENSE file, and GitHub reports none. |

## 1. Which ideas make on-screen editing feel immediate

- **The element is a stable shell and its source a swappable template.** Saving a block's source re-runs the template inside the same element. The element keeps its attributes, so its position and settings survive; only its inner state is rebuilt.
- **The live result and the code share one surface.** The library editor is a window on the same canvas as the running blocks, so a change and its effect are seen together.
- **Two lanes for a change.** A drag sends positions to others as it moves (a lane that is never stored) and writes the final position once, on release (the durable lane). Text is merged keystroke by keystroke, while the running block changes only on save.
- **One flat list describes the world.** Every placed element is an entry with its tag, attributes and parent, so the whole screen is one serialisable value that is easy to compare and restore.

## 2. Which of them survive Prism's constraints

| Idea | In Prism | Why |
| --- | --- | --- |
| Swap the source, keep the element | Yes, in a narrower form | The editor changes a stylesheet by loading it again in place and changes a text in place, so the game's state survives. Anything else reloads the page. Re-running arbitrary page code in place would need the page to be written for it. |
| Code next to the result | Yes | The editor's Code panel is beside the running app, and the same files are on disk for any other editor. |
| Two lanes | Yes | What is shown comes first, from a message to the page, in about 60 ms. What is kept comes second: written, versioned, sealed. |
| One serialisable description of the screen | Already true, differently | A Prism page is its files, and the files are content addressed. The version store is that list. |
| Shared live documents as the source of truth | Not now | See question 3. |
| Code from a shared document running with the page's full powers | No | See question 4. |

## 3. What a CRDT adds over content-addressed versions, and what it costs

A CRDT is a data structure whose copies merge concurrent edits without a central server.

**It adds three things.**
- Two people typing in the same file at the same time, merged character by character with no lost keystroke.
- Offline edits on two machines that merge when they meet, with no conflict to resolve by hand.
- A complete history of every operation.

**Prism already has most of what one person needs.**
- Every version is a set of files named by BLAKE3 labels.
- Undo, redo and going back are moves between versions.
- The same page always has the same address, which a CRDT does not give: its document carries its history.

**What a CRDT costs.**
- Automerge is MIT licensed but adds a WebAssembly runtime of about a megabyte. That is a second dependency, against "only `npx prism-code@latest`", unless it is vendored and pinned.
- Its document is not the page. The page and its address would have to be produced from it, so there are two sources of truth to keep equal.
- Playground's own use shows the risks:
  - whole values are reassigned, which loses most of the merge granularity;
  - every remote change replaces the whole document;
  - a peer that was offline at save time stays stale.
- A merge that is syntactically clean can still be a broken page. A merge has to be checked again, as any edit is.

**Recommendation.** No CRDT now. One writer per project, with versions, is enough for one person and an agent. If live co-editing becomes a goal, store CRDT changes as content-addressed blobs beside the versions, and still seal every merged result as a page version. That is the owner's decision.

## 4. What to leave out, and why

- **Running code from shared documents with the page's full powers.** Playground runs any package document's script in every viewer's page with no frame or sandbox. A document's identifier is its only capability. For a verified app this is disqualifying. Prism keeps the page in its own origin and frame, and passes a closed set of checked messages.
- **The forked UI library and global mutable state.** These are the "myriad of complex tools". Prism's editor is plain modules with no framework.
- **A server that owns sign-in and document routing.** Prism stays serverless: two loopback servers on the person's machine, and nothing remote.
- **Free-form dragging into stored coordinates.** Playground stores x and y as attributes. A Prism page lays itself out, and a moved element should be a layout change, written as a rule the page owns. The proposal defers moving and resizing for this reason.
- **No undo.** Playground has Automerge's history but uses none of it. Undo is first-class in Prism's editor.
