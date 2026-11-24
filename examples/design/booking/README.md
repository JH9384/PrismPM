# Booking

Verbena, a salon's bookings for one week. It is the design system's reference for a form-led app with a landing screen: a hero, then the booking as four numbered steps of choice cards. The model decides everything: the services and their lengths, the opening hours, which times are free, and every refusal. The page sends a command with the bookings the model last answered, then draws what comes back.

```bash
node examples/design/build.mjs booking <out-dir>   # init, lay these files over it, lock, check, build, verify
```

This folder holds only the files that differ from a fresh `prism-code init`: the model (`app/src/Contract.lex.tex`), the page (`app/view/`), the look (`app/design/theme.json`, `app/DESIGN.md`), the ledgers (`model/ids.toml`, `features/suites/contract.feature`), the `CONFORMANCE.md` the build generates from them, and `prism.toml`.

## The protocol

A request is a command line, then a newline, then the bookings. A request with no bookings starts from an empty book.

```text
request    <command>\n<bookings>
command    menu | list | free <service> <stylist> <day> | book <service> <stylist> <day> <HH:MM> <name> | cancel <n>
bookings   one line each: <stylist><day><HHMM><service> <name>, the four digits naming rows of the menu
answer     ok menu, then a line per service, stylist and day                 (menu)
           ok bookings=<n> booked=<half-hours>[ at=<n>]\n<bookings>          (list, book, cancel)
           ok free <HH:MM> ...   or   ok closed                              (free)
           or one refusal sentence; the bookings are then unchanged and the page keeps the ones it holds
```

```text
menu
-> ok menu
   service cut 60 52 Cut and finish        (word, minutes, pounds, title; also colour, blowdry, restyle)
   stylist ada Ada Whitlock: Senior stylist (also noor, theo)
   day mon 09:00 17:00 Monday              (Thursday to 19:00, Saturday to 15:00)
   day sun closed Sunday

book cut ada tue 10:00 Maya Lind
-> ok bookings=1 booked=2 at=1\n0110000 Maya Lind

free cut ada tue\n0110000 Maya Lind
-> ok free 09:00 11:00 11:30 12:00 12:30 13:00 13:30 14:00 14:30 15:00 15:30 16:00
```

- **Order.** The bookings are kept in order of stylist, day and time, each ending before the next begins. A booking goes in at its place, and `at` says where, so the page confirms the line the model wrote, not what it sent.
- **A state is checked on every request.** Each line must be a booking the model would accept into an empty book, and must follow the line before it. A state the model did not write is answered `invalid request`.
- **Sizes.** A request and an answer are at most 2,048 bytes. The book holds at most 48 bookings, and a name at most 24 bytes, so the largest state is 48 lines of 32 bytes, 1,583 bytes with its newlines, and the largest request and answer are under 1,640 bytes.

The model refuses with these sentences. Each is a registered failure with its own vectors, and the page shows it, word for word, under the step it concerns.

| ID | Refusal | Where the page shows it |
| --- | --- | --- |
| BK-10 | Unknown service. | Step 1 |
| BK-11 | Unknown stylist. | Step 2 |
| BK-20 | Unknown day. | Step 3, the days |
| BK-12 | The salon is closed that day. | Step 3, the days |
| BK-21 | Choose a time on the half-hour, like 10:30. | Step 3, the times |
| BK-13 | That time is outside opening hours. | Step 3, the times |
| BK-14 | That service would run past closing. | Step 3, the times |
| BK-15 | That stylist is already booked then. | Step 3, the times |
| BK-16 | A booking needs a name. | Name field |
| BK-17 | The name is too long. | Name field |
| BK-18 | The book is full: cancel a booking first. | Alert in the form |
| BK-19 | No such booking. | Toast (the page cannot normally send it) |
| BK-22 | invalid request | An unknown command, an oversized request, or a state the model did not write |

The page sends what is chosen as it is. With nothing chosen, the request is `book     ` and the model answers `Unknown service.`; the page never decides what is missing.

## Proved (31 theorems, Lean's kernel, `linear_arithmetic`, axioms `Quot.sound` and `propext`)

| ID | Guarantee | Theorems |
| --- | --- | --- |
| BK-01 | No two bookings of one stylist share a half-hour. Two bookings in order share none, for every stylist, day and half-hour. The order is transitive, so lines in order one after another are in order pair by pair. A booking that clashes with no line is before or after each one, and a clash count of zero means no line clashed. | `ordered_bookings_share_no_slot`, `order_is_transitive`, `accepted_booking_is_ordered`, `clash_count_never_forgets` |
| BK-02 | A state counts as valid only if every line is valid and follows the line before it; a valid line is a known service and stylist, inside opening hours, with a name of 1 to 24 bytes. | `checked_line_follows_the_last`, `checked_line_becomes_the_last`, `state_line_is_a_valid_booking` |
| BK-03 | An accepted booking is for a known service and stylist, on an open day, from opening, ending by closing, with no clash, in a book with room, under a name of 1 to 24 bytes. Each service takes 1 to 4 half-hours, each day's hours are within the day, and a time that reads as a clock time is a half-hour of the day. | `accepted_booking_is_well_formed`, `every_service_takes_time`, `hours_are_within_the_day`, `clock_time_is_a_half_hour` |
| BK-04 | A free time listed is one that books, and a time that books is listed. | `listed_time_books` |
| BK-05 | A refused booking or cancel leaves the count and the half-hours booked unchanged. | `refused_book_leaves_bookings`, `refused_cancel_leaves_bookings` |
| BK-06 | A booking adds exactly its half-hours and one to the count. A cancel takes exactly its half-hours and one from the count, and every time inside the cancelled booking is in order with both its neighbours again, so it is free. | `book_adds_exactly_its_slots`, `cancel_frees_exactly_its_slots`, `cancelled_slots_are_free_again` |
| BK-10 to BK-22 | Each refusal is answered exactly when its condition holds. A clash is refused, and a clash is always a real shared half-hour. | `unknown_service_refused`, `unknown_stylist_refused`, `closed_day_refused`, `outside_hours_refused`, `past_closing_refused`, `taken_time_refused`, `taken_only_when_a_slot_is_shared`, `missing_name_refused`, `long_name_refused`, `full_book_refused`, `cancel_only_existing`, `unknown_day_refused`, `malformed_time_refused`, `oversized_request_refused` |

The theorems are about the functions the answer is computed with: `before`, `covers`, `clash`, `overlap`, `slotVerdict`, `judgeBook`, `listed`, `judgeCancel`, `walkStep`, `lineOk`, `pick` and the tally. What they do not reach is said under "What is imperfect".

## Tested (127 acceptance vectors)

`build` and `verify` replay them on a fresh instance. They cover:

- the menu, an empty book, and a book of four;
- free times on an empty day, around bookings, for each service length, on the short Saturday, on the late Thursday and on the closed Sunday;
- bookings before, between, after and touching others; the last time that fits, on three different closings; a name of exactly 24 bytes and a UTF-8 name;
- every refusal above, several ways each: a time before opening, at closing and at midnight; each service running past closing; a clash at the same time, from either side, inside and across a booking; no name, an empty name and names of 25 and 29 bytes;
- what the page sends when a choice is missing: an empty service, stylist, day or time;
- a full book of 48: the 48th booking, the refused 49th, its free times and a cancel of the last;
- cancelling the first, a middle, the last and the only booking; cancelling number 0 and a number past the end;
- malformed requests: an empty request, unknown commands, too few words, times such as `10:15`, `9:30`, `24:00` and `10.30`;
- states the model did not write: out of order, overlapping, a repeated line, a trailing newline, no name, an unknown stylist, day or service, a time off the half-hour, before opening or past closing, 49 lines;
- a 2,049-byte request.

A JavaScript mirror of the model computed every expected answer, and the build replayed each against the model. They agreed on every vector of every build. The mirror is part of the script that wrote the model, which is not in this folder.

## The page

It uses only the catalogue, with no CSS of its own and no inline style. The look is the `paper` preset, unchanged (`app/DESIGN.md`). Components used:

- app, toolbar, brand, brand-mark and brand-name;
- hero, with a badge of variant chip and a button of size xl; page;
- card, card-header, card-title, card-description, card-content and card-footer; separator; table;
- steps, step and step-title; choice-group and choice;
- field-group, field, field-label, field-description and field-error; input;
- empty, empty-header, empty-icon, empty-title, empty-description and empty-content;
- alert, alert-title and alert-description (success and destructive);
- item-group, item, item-media, item-content, item-title, item-description and item-actions; avatar; badge;
- dialog, dialog-header, dialog-title, dialog-description and dialog-footer;
- button (default, ghost, link, outline and destructive), icon (six), skeleton, tip, tooltip and toast.

States the page handles:

- **Loading:** skeletons and `aria-busy`.
- **Empty:** no bookings yet; a closed day; a day with no free time.
- **Refusals:** the model's words under the step or field they concern, cleared on the next choice.
- **Error:** a destructive alert if the model cannot be reached.

It keeps the bookings in `localStorage` (optional, guarded), so a reload keeps the week. The model re-checks that state on load, and the page starts from an empty book if the model refuses it.

A Playwright click-through against `prism-code run` passes all 60 of its checks. It:

- confirms with nothing chosen, then with each choice missing in turn, and reads each refusal where it is shown;
- books a time, reads the confirmation, and sees that time and the two that would overlap it leave the free list;
- tries to double-book by a direct `prism.invoke`, three ways, and sees the bookings unchanged;
- tries a colour that would run past closing, and times before opening and at closing;
- moves through a choice group with the arrow keys;
- cancels behind the dialog, after Keep it and Escape, and sees the time come back;
- fills a stylist's Saturday and sees the empty state; reloads; plants an overlapping state and sees it dropped;
- runs axe in five states and at a phone's width, and finds no console errors.

## Numbers

| | |
| --- | --- |
| Model | `Contract.lex.tex`, 128,340 bytes; 31 theorems; 127 vectors |
| `booking.holo` | 1,488,626 bytes |
| Page as built | 97,249 bytes in 5 files (20,459 gzipped): `prism.css` 65,201, `app.js` 12,503, `index.html` 11,577, `prism-ui.js` 6,571, `prism.js` 1,397 |
| `check` | 38 s |
| `build` | 155 s (126 to 184 s across runs on a loaded machine) |
| `verify` | 118 s |
| `build.mjs booking` from nothing | 307 s (init, lock, check, build and verify); the same holo address as the authored build |
| First contentful paint | 348 ms (median of 7, 4x CPU throttle, static page) |
| First model answers drawn | 1,048 ms with the same throttle, while other builds ran: the menu, then the bookings |
| One request | At most 13 ms on a full book of 48, under 1 ms for most (Node, on the built holo) |
| axe | No violations in light, dark, immersive or phone, populated, with refusals, with an empty state, or with the dialog open (axe-core 4.14) |
| Holospace mount | Draws, reads the menu and books a time when mounted as holospace-shell mounts a View, with the test host relaying intents |

## What is imperfect

- **The whole book is not one theorem.** `linear_arithmetic` reasons about numbers and records of them, not about a list of lines. What is proved is each link: two bookings in order share no half-hour; the order is transitive; a state is valid only if each line follows the last; an accepted booking is in order with every line it was checked against. That these links cover every pair of lines in a book of any length is an induction the kernel was not asked for. The vectors test it, with overlapping and out-of-order states refused.
- **Unproved parsing and rendering.** Reading the request and the state, finding where a line goes, and writing the answer are tested, not proved. `listed_time_books` says a listed time books given the same count and the same clash count; that `free` and `book` compute those the same way is by construction, since both call `busyOn` and `clashesIn`, and tested.
- **Slow to build.** `check` takes 38 s and `build` two to three minutes, against 15 s for the budget app. The cost is 31 theorems over a verdict with nine branches, and 127 vectors with states of up to 49 lines. A change to the page alone pays it again, because `run` rebuilds.
- **Refusals matched by text.** The page places each refusal under its step by matching the exact sentence. The sentences are registered failures, so a change to one fails `check`, but the page and the model are still coupled by text.
- **Blunt words for a missing choice.** With nothing chosen the model says `Unknown service.`, which is true and not kind.
- **Refusals the form cannot reach.** The page offers only the times the model lists, so a time outside opening hours, past closing or already taken cannot come from a click. The click-through forces one and makes the rest by direct request; the vectors cover them all.
- **A full book has no words of its own on the form.** With 48 bookings every day shows "No free times", and only a confirm says the book is full.
- **Names.** A name is at most 24 bytes, not 24 letters, so a name with accents is cut off sooner. The model keeps only a name: no phone, email or note, so the form has one field.
- **Cancel by position.** `cancel <n>` names a line by its place in the order, at most two digits; `cancel 100` is answered `invalid request`, not `No such booking.`
- **No calendar.** The week is seven named days with no dates.
- **Fonts.** The serif is the system's (the preset's stack); a holospace cannot load fonts yet.
- **Immersive.** The cards go translucent, but the choice cards and the tip stay opaque: the catalogue gives them no immersive rule.
- **An icon written by the script.** The build did not find `'data-icon': 'x'` passed to `ui.h`, and the gate did not refuse it, so the icon would have drawn nothing. The page sets it with `dataset.icon = 'x'`, which the build does find.
- **A separator with side margins overflows its card.** `<hr data-slot="separator" class="mx-6">` made the page scroll sideways by 7 px on a phone. The page wraps the separator in a padded `div` instead.
- **Storage.** Without `localStorage`, for example in a sandboxed holospace, the week lasts until a reload.
- **Not verified.** The page was not opened in the real holospace shell, only in a mount like it. axe was not run while a toast was showing. Only Chrome was used. No screen reader was used.
