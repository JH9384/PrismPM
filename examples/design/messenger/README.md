# Hearth, the messenger

A reference app for Prism's design system (DK-54). The product is called Hearth. It shows how to build a conversation app: three conversations with
unread counts, message validation, a slash command and a demo contact who replies, all decided by a LexLean model.
The page is built only from the catalogue, and the model works without a network.

Rebuild it from nothing but prism-code:

```bash
node examples/design/build.mjs messenger <out-dir>
```

This folder holds only the files that differ from a fresh `prism-code init`: the model (`app/src/Contract.lex.tex`), the
page (`app/view/`), its look (`app/design/theme.json` and the words in `app/DESIGN.md`), the register (`model/ids.toml`), its scenarios (`features/suites/contract.feature`) and the
`CONFORMANCE.md` that `build` generates from them. `lexlean.toml` and `lexlean.lock` are the template's, unchanged.

## The protocol

Each request is one line, and so is the first line of each answer. The page sends the state it was last given and
receives the next one, so every transition is the model's. The page stores only what the model answered.

| Request | Answer |
| --- | --- |
| `init` | `ok <state>`, then one line per contact name |
| `open <state> <k>` | `ok <state>` with conversation `k` open and its unread count at zero |
| `send <state> <text>` | `ok <state>` then `<k> <id> me <text>`, or a refusal: `empty message`, `message too long`, `conversation full` |
| `poll <state>` | `ok <state>`, then `<k> <id> them <text>` when a contact owed a reply |
| anything else | `invalid request` |

`<state>` is 16 digits. The first is the open conversation (0 to 2). Each conversation then gets five digits: its unread
count (one digit, at most 9), its last message id (two digits) and the id its contact is due to reach (two digits). The
first state is `2000020000100000`: Ada's conversation is open and empty, Maya owes two messages and Theo owes one. The
page's first polls deliver those three messages, so the other two conversations start with 2 and 1 unread.

The message text comes last in an answer and is kept whole, line breaks included. `/shrug` on its own is stored as
`¯\_(ツ)_/¯`. A send gives the contact one reply to owe. A poll delivers the owed reply of the first conversation that
has one. A reply into the open conversation stays read; a reply into any other conversation adds to its unread count.
The contact's words depend on the contact and the message id. The page waits 900 ms before each poll, but that only
paces the display. Whether a reply exists, whose it is and what it says are all the model's.

## What Lean's kernel proved

There are 14 theorems, each stated as a "breaks" definition that the kernel proves is never true:

| Theorem | Guarantee |
| --- | --- |
| `opening_marks_read` | Opening a conversation sets its unread count to zero and changes nothing else |
| `sent_message_is_appended_once` | An accepted send raises the last id by exactly one and keeps the unread count |
| `refused_send_changes_nothing` | A refused send leaves the conversation exactly as it was |
| `empty_is_refused` | No text, or only spaces, tabs and line breaks, is `empty message` |
| `too_long_is_refused` | More than 280 bytes, and not blank, is `message too long` |
| `full_is_refused` | A valid send to a conversation at id 98 or more is `conversation full` |
| `accepted_send_is_valid` | An accepted send is 1 to 280 bytes, not blank, and fits within 99 |
| `reply_follows_every_message` | A delivered reply gets the id after the last message |
| `reply_to_open_stays_read` | A reply into the open conversation does not make it unread |
| `initial_state_is_valid`, `send_keeps_invariant`, `reply_keeps_invariant`, `open_keeps_invariant` | Unread ≤ last id, unread ≤ 9, last id ≤ due id ≤ 99, from the first state and after every action |
| `refuses_oversized_request` | No request longer than 1024 bytes is accepted |

These guarantees are about one conversation's record. `sendState`, `openState` and `pollState` apply them to the open
conversation, or to the one the model chose; that mapping is tested by the vectors, not proved.

## The vectors

`build` and `verify` replay 37 acceptance vectors. They cover the three first polls and an idle poll; opening a
conversation (clearing two unread) and opening the one already open; a send and its reply; `/shrug` and `/shrug please`;
a 280-byte send; a multi-line first message to the empty conversation and its reply; a reply that arrives while another
conversation is open; the boundary at 97 and 98 and a reply at id 99; a tenth unread reply, which leaves the count at 9;
three empty sends (none, one space, whitespace with tab and line break); a 281-byte send; two `conversation full`
sends; and eleven malformed requests (unknown verb, upper case, trailing space, conversation 3, a missing argument,
unread above the last id, a last id above the due id, an open conversation of 3, a non-digit, a missing separator).

## Numbers

Measured on this machine on 2026-11-24. These are measurements, not proofs. There are three versions:
- **First:** the Hologram brand, an app toolbar and no icons.
- **Polish:** the `terracotta` preset, the wordmark, icons and search.
- **shadcn:** the same page on the catalogue whose components take shadcn/ui's own styles (0e2e8bc8). The rows are now
  `item`s, the search is an `input-group` and the empty state is shadcn's.

| | First | Polish | shadcn |
| --- | --- | --- | --- |
| `messenger.holo` | 497,177 bytes | 504,871 | 528,183 |
| View, five files (gzipped) | 44,166 (12,652) | 51,860 (14,099) | 75,172 (16,987) |
| `prism.css` | 23,676 | 30,454 | 53,093 |
| `prism-ui.js` | 5,630 | 5,630 | 6,006 |
| `app.js` / `index.html` | 8,394 / 5,070 | 8,523 / 5,857 | 8,568 / 6,109 |
| `build` in `build.mjs messenger` | 10.7 s | 13.4 s | 15.2 s (check 5.2 s, verify 6.9 s; 32 s for the whole script) |
| First contentful paint, model answering | 260 ms | 328 ms | 492 ms |
| axe (WCAG 2.1 AA and best practice) | none: light, dark, phone | none: light, dark, immersive, phone, phone dark | the same as Polish |
| Console in the click-through | one favicon 404 | clean | clean |

**How these were measured**
- First paint is the median of 7 runs at 1280×900 with 4× CPU slowdown.
- The axe runs for Polish and shadcn cover the populated page and the page with a failed bubble showing. Immersive is
  checked over a dark ground that stands in for the photo.
- One model answer takes about 10 ms in the reference evaluator.
- In the holospace mount (one sandboxed srcdoc frame, with intents relayed by the parent), the page draws populated: 3
  conversations, with unread counts of 2 and 1.

## Components used

| Part | Components |
| --- | --- |
| Shell | `app`, `split` and `sidebar`, with shadcn's `sidebar-header`, `sidebar-content` and `sidebar-footer` inside |
| Wordmark | `brand`, `brand-mark` and `brand-name`, with the name as the `h1` |
| Search | shadcn's `input-group`: `input-group-control` and `input-group-addon` with the search `icon` |
| Conversation list | `eyebrow`, then an `item-group` of shadcn `item` rows |
| Conversation header | `toolbar`, with the contact's name in the display serif and an outline `badge` as the proof mark |
| Thread | `scroll-area` with `data-stick="bottom"`, then `thread` and `bubble` |
| Empty conversation | shadcn's `empty`: `empty-header`, `empty-icon`, `empty-title`, `empty-description` and `empty-content` |
| Writing | `composer`, `textarea` with `data-autosize`, and an icon `button` with the send icon |
| Other states | `alert` when the model cannot be reached, `skeleton` while the first answer loads |

**Inside a conversation row**
- The row is an `item` with `data-size="sm"`. It is a `button`, with `aria-current` on the open conversation.
- `item-media` holds an `avatar` with `data-tone="tint`.
- `item-content` holds the `item-title` and the last line as the `item-description`.
- `item-actions` holds the unread `badge` pill, with words for screen readers.

**Bubbles.** A `bubble` carries `data-from`, `data-pending`, or `data-failed` with the refusal in its small print.

**What is not here.** The page uses no `page-header`, because the contact's name heads the pane. It has no CSS of its
own and no colour of its own. The theme is the `terracotta` preset as it stands. The reasons are in `app/DESIGN.md`.

## Imperfections

- Even with `data-size="sm"`, shadcn's `item` rows are about 76 px tall. At phone width the three conversations and
  the search take nearly half the screen above the thread.
- The shadcn styles add 22.6 KB to `prism.css` and 23 KB to the holo. First paint went from 328 ms to 492 ms, though
  this machine's timings vary from run to run.
- The search box narrows only the list the page draws. It belongs to the page, not to the model, and with three
  conversations it is mostly for show.
- In a page served without the model, such as a static server, `invoke` fails, so the page shows its alert and Chrome
  logs the failed POST. A harness that serves files only will count that as a console error. Its outer page's
  `/favicon.ico` 404 is the harness's.
- A message over about 1000 bytes is refused by `prism.js` (`the request is more than the model's 1024 bytes`), not by
  the model by name.
- Messages and failed bubbles belong to the page, because the state holds only counts and ids. They are gone on reload.
- `decrement` (a `match`) is out of reach of `linear_arithmetic`. So the model never counts down: a conversation records
  the id its contact is due to reach.
- The overlay cannot delete a template file, so the scenarios live in the template's `contract.feature` under the suite
  `contract`.
