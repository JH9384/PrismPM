# Reference app: klondike

Written by scripts/design-reference.mjs from examples/design/ in the PrismPM repository. Imitate its structure; take the model's protocol from your own model.

Klondike solitaire, draw one, built on Prism's design system (DK-54) from the catalogue alone. The model in `app/src/Contract.lex.tex` decides every deal, draw and move; the page in `app/view/` only draws the table the model answers. It is a reference for any stateful app: the state travels in each request and the next state comes back in the answer.

Rebuild it from nothing but prism-code:

```bash
node examples/design/build.mjs klondike <out-dir>
```

That runs `init`, lays these files over the fresh template, then `lock`, `check`, `build` and `verify`. The files here are only those that differ from a fresh `init`: the model, the page, the two ledgers and `CONFORMANCE.md`. `CONFORMANCE.md` is what `build` writes from `model/ids.toml`; it is here because `build.mjs` runs `check` first, and `check` refuses a stale one.

## app/view/app.js

```js
// Klondike's page. The model in app/src deals every table from a seed and judges every draw and move; this page only
// draws the table the model answers, keeps earlier tables for undo, and turns what the person does into requests:
//
//   deal <seed>                    ok <table>
//   draw <table>                   ok <table>, or the refusal
//   move <from> <to> <n> <table>   ok <table>, won <table>, or the refusal
//
// A table is "<moves> <stock>/<waste>/<f1>/<f2>/<f3>/<f4>/<hidden1>.<shown1>/…/<hidden7>.<shown7>", each pile written
// bottom card first, one letter a card: A–M spades, N–Z hearts, a–m diamonds, n–z clubs, each ace to king. A pile is
// named by one character: s stock, w waste, a–d the foundations, 1–7 the columns, and f "whichever foundation takes it".
// prism.js gives globalThis.prism and prism-ui.js gives globalThis.ui; the scripts never import each other.
const { invoke } = globalThis.prism;
const ui = globalThis.ui;

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const WORDS = { A: 'Ace', J: 'Jack', Q: 'Queen', K: 'King' };
const FOUNDATIONS = ['a', 'b', 'c', 'd'];
const COLUMNS = ['1', '2', '3', '4', '5', '6', '7'];
// The table as it is laid out, row by row, for the arrow keys; null is the gap between the waste and the foundations.
const ROWS = [['s', 'w', null, 'a', 'b', 'c', 'd'], COLUMNS];

const $ = (id) => document.getElementById(id);
const pileEl = (code) => $(`pile-${code}`);
const codeOf = (pile) => pile.id.slice(5);
const tableEl = $('table');
const statusEl = $('status');

const cardOf = (letter) => { const n = LETTERS.indexOf(letter); return { rank: RANKS[n % 13], suit: SUITS[Math.floor(n / 13)] }; };
const nameOf = (letter) => { const c = cardOf(letter); return `${WORDS[c.rank] || c.rank} of ${c.suit}`; };
// A card's accessible name starts with the rank its corner shows (WCAG 2.5.3, label in name): "K, King of hearts".
const labelOf = (letter) => { const c = cardOf(letter); return WORDS[c.rank] ? `${c.rank}, ${nameOf(letter)}` : nameOf(letter); };
const pileName = (code) => (code === 's' ? 'the stock' : code === 'w' ? 'the waste' : FOUNDATIONS.includes(code) ? `foundation ${FOUNDATIONS.indexOf(code) + 1}` : `column ${code}`);
const cardsIn = (pile) => [...pile.querySelectorAll(':scope > [data-slot=playing-card]')];

/** The model's table, read into piles of letters; nothing here judges it. */
function read(text) {
  const [moves, body] = text.split(' ');
  const parts = body.split('/');
  const piles = { s: parts[0], w: parts[1], a: parts[2], b: parts[3], c: parts[4], d: parts[5] };
  COLUMNS.forEach((k, i) => { const [hidden, shown] = parts[6 + i].split('.'); piles[k] = { hidden, shown }; });
  return { moves: Number(moves), piles };
}

let table = null; // the current table, exactly as the model answered it
let seed = null;
let busy = false;
const history = []; // the tables before it, for undo

// ---- Drawing the table

const faceDown = () => ui.h('div', { slot: 'playing-card', face: 'down', 'aria-hidden': 'true' });
const faceUp = (letter, covered) => {
  const c = cardOf(letter);
  return covered
    ? ui.h('div', { slot: 'playing-card', face: 'up', rank: c.rank, suit: c.suit, 'aria-hidden': 'true' })
    : ui.h('button', { slot: 'playing-card', face: 'up', rank: c.rank, suit: c.suit, type: 'button', 'aria-label': labelOf(letter), 'data-letter': letter });
};
/** An empty pile a picked card can be dropped on is itself a control, so the keyboard can reach it. */
const target = (pile, label, droppable) => {
  pile.setAttribute('aria-label', label);
  if (droppable) { pile.setAttribute('role', 'button'); pile.tabIndex = 0; } else { pile.setAttribute('role', 'group'); pile.removeAttribute('tabindex'); }
};

function draw() {
  const { moves, piles } = read(table);
  const stock = pileEl('s');
  stock.replaceChildren(...(piles.s.length ? [faceDown()] : []));
  stock.setAttribute('aria-label', piles.s.length ? `Stock, ${piles.s.length} cards: draw one` : piles.w.length ? 'Stock is empty: turn the waste over' : 'Stock and waste are empty');
  $('stock-count').textContent = String(piles.s.length);
  $('stock-count').hidden = piles.s.length === 0;
  $('recycle').toggleAttribute('hidden', !(piles.s.length === 0 && piles.w.length > 0));

  for (const code of ['w', ...FOUNDATIONS]) {
    const letters = piles[code];
    const pile = pileEl(code);
    const shown = [];
    if (letters.length > 1) shown.push(faceUp(letters.at(-2), true)); // the card beneath shows while the top is dragged
    if (letters.length) shown.push(faceUp(letters.at(-1), false));
    pile.replaceChildren(...shown);
    const name = code === 'w' ? 'Waste' : `Foundation ${FOUNDATIONS.indexOf(code) + 1}`;
    target(pile, letters.length ? `${name}, ${letters.length} ${letters.length === 1 ? 'card' : 'cards'}` : `${name}, empty`, code !== 'w' && letters.length === 0);
  }

  for (const k of COLUMNS) {
    const { hidden, shown } = piles[k];
    const pile = pileEl(k);
    pile.replaceChildren(...[...hidden].map(faceDown), ...[...shown].map((l) => faceUp(l, false)));
    // A fanned pile's rows are 1.6rem, so its last card overhangs it; spanning rows keeps that card on the felt.
    cardsIn(pile).at(-1)?.classList.add('row-span-4', 'sm:row-span-5', 'lg:row-span-6');
    const label = shown.length ? `Column ${k}${hidden.length ? `, ${hidden.length} face down` : ''}` : `Column ${k}, empty`;
    target(pile, label, shown.length === 0);
  }

  const home = FOUNDATIONS.reduce((n, f) => n + piles[f].length, 0);
  $('moves').textContent = String(moves);
  $('home').textContent = `${home}/52`;
  $('progress').value = home;
  $('seed').textContent = `#${seed}`;
  $('undo').disabled = history.length === 0;
  tableEl.removeAttribute('aria-busy');
}

// ---- Asking the model

const say = (text) => { statusEl.textContent = text; };
/** A refusal in the model's words, said where it stays (the status line) and as a toast. */
function refuse(answer) {
  const words = answer.startsWith('illegal move: ') ? answer.slice(14) : 'The model refused the request';
  const sentence = `${words[0].toUpperCase()}${words.slice(1)}.`;
  say(sentence);
  ui.toast(sentence, { variant: 'destructive' });
}
function failed(error) {
  $('failure-text').textContent = String(error && error.message ? error.message : error);
  $('failure').hidden = false;
  say('The model did not answer.');
}
/** The runtime's pick, dropped: the page redraws the cards it pointed at. */
const unpick = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

/** Ask the model; on ok or won, keep the table it answers (and the one before, for undo) and draw it. */
async function ask(line, { keep = true } = {}) {
  if (busy) return null;
  busy = true;
  tableEl.setAttribute('aria-busy', 'true');
  let answer;
  try {
    answer = await invoke(line);
  } catch (error) {
    busy = false;
    tableEl.removeAttribute('aria-busy');
    failed(error);
    return null;
  }
  busy = false;
  tableEl.removeAttribute('aria-busy');
  $('failure').hidden = true;
  const word = answer.slice(0, answer.indexOf(' '));
  if (word !== 'ok' && word !== 'won') { refuse(answer); return null; }
  unpick();
  if (keep && table !== null) history.push(table);
  table = answer.slice(word.length + 1);
  draw();
  return word;
}

async function deal(next) {
  seed = next;
  history.length = 0;
  table = null;
  if (await ask(`deal ${seed}`, { keep: false })) say(`Deal #${seed}. Drag a card, or pick one and then where it goes.`);
}
const newSeed = () => Math.floor(Math.random() * 1e9);

async function drawCard() {
  if (table === null) return;
  const hadFocus = tableEl.contains(document.activeElement);
  const before = read(table).piles;
  if (await ask(`draw ${table}`)) {
    const after = read(table).piles;
    say(before.s.length ? `Drew the ${nameOf(after.w.at(-1))}.` : 'Turned the waste over onto the stock.');
    if (hadFocus) pileEl('s').focus();
  }
}

async function move(from, to, count) {
  if (table === null) return;
  const hadFocus = tableEl.contains(document.activeElement);
  const before = read(table).piles;
  const letters = typeof before[from] === 'string' ? before[from] : before[from].shown;
  const moving = letters.at(-count);
  const word = await ask(`move ${from} ${to} ${count} ${table}`);
  if (!word) return;
  const after = read(table).piles;
  const landed = to === 'f' ? FOUNDATIONS.find((f) => after[f].at(-1) === moving) : to;
  say(`Moved the ${nameOf(moving)}${count > 1 ? ` and ${count - 1} more` : ''} to ${pileName(landed)}.`);
  if (hadFocus) { const card = cardsIn(pileEl(landed)).find((c) => c.dataset.letter === moving); (card || pileEl(landed)).focus(); }
  if (word === 'won') {
    $('won-text').textContent = `Every card is home, in ${read(table).moves} moves.`;
    $('won').showModal();
  }
}

/** Send a face-up card, and the cards on it, to whichever foundation takes it: the model chooses. */
function sendHome(card) {
  const pile = card.closest('[data-slot=pile]');
  const cards = cardsIn(pile);
  move(codeOf(pile), 'f', cards.length - cards.indexOf(card));
}

function undo() {
  if (busy || history.length === 0) return;
  unpick();
  table = history.pop();
  draw();
  say('Took back the last move.');
}

function askNewGame() {
  if (table !== null && read(table).moves > 0 && !$('won').open) $('confirm-new').showModal();
  else deal(newSeed());
}

// ---- What the person does

// The runtime turns a drag, or a pick and a drop, into one ui:move; the model judges it.
document.addEventListener('ui:move', (event) => {
  const { from, to, count } = event.detail;
  move(from.slice(5), to.slice(5), count);
});
document.addEventListener('ui:pick', (event) => {
  const pile = $(event.detail.from);
  const cards = cardsIn(pile);
  const card = cards[event.detail.index];
  const more = cards.length - event.detail.index - 1;
  say(`Picked the ${nameOf(card.dataset.letter)}${more ? ` and ${more} more` : ''} from ${pileName(codeOf(pile))}. Choose where it goes, or press Escape.`);
});
document.addEventListener('dblclick', (event) => {
  const card = event.target.closest('[data-slot=playing-card][data-face=up]');
  if (card && card.tagName === 'BUTTON') sendHome(card);
});

const stockEl = pileEl('s');
stockEl.addEventListener('click', (event) => { event.stopPropagation(); unpick(); drawCard(); });

// Enter or Space on an empty pile drops what is picked there, as a click would; on the stock it draws.
tableEl.addEventListener('keydown', (event) => {
  const el = event.target;
  if ((event.key === 'Enter' || event.key === ' ') && el.matches('[data-slot=pile][role=button]')) {
    event.preventDefault();
    el.click();
    return;
  }
  const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[event.key];
  if (!step) return;
  const pile = el.closest('[data-slot=pile]');
  if (!pile) return;
  event.preventDefault();
  arrow(pile, el, step);
});

/** Where focus goes in a pile: its top face-up card, else the pile when it is a control. */
const stopOf = (code) => {
  if (code === null) return null;
  const pile = pileEl(code);
  const cards = cardsIn(pile).filter((c) => c.tagName === 'BUTTON');
  return cards.at(-1) || (pile.tabIndex === 0 ? pile : null);
};
function arrow(pile, el, [dr, dc]) {
  const code = codeOf(pile);
  const r = ROWS[0].includes(code) ? 0 : 1;
  const c = ROWS[r].indexOf(code);
  if (dr && r === 1) { // up and down walk a column's face-up cards before leaving it
    const cards = cardsIn(pile).filter((x) => x.tagName === 'BUTTON');
    const i = cards.indexOf(el);
    const j = i + dr;
    if (i >= 0 && j >= 0 && j < cards.length) { cards[j].focus(); return; }
    if (dr > 0) return;
  }
  if (dr) {
    const row = ROWS[r + dr];
    if (!row) return;
    for (const d of [0, -1, 1, -2, 2, -3, 3]) { const s = stopOf(row[c + d] ?? null); if (s) { s.focus(); return; } }
    return;
  }
  for (let k = c + dc; k >= 0 && k < ROWS[r].length; k += dc) { const s = stopOf(ROWS[r][k]); if (s) { s.focus(); return; } }
}

document.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.altKey || event.metaKey || document.querySelector('dialog[open]')) return;
  if (event.target instanceof HTMLElement && event.target.matches('input, textarea, select')) return;
  const key = event.key.toLowerCase();
  if (event.ctrlKey) { if (key === 'z') { event.preventDefault(); undo(); } return; }
  if (key === 'd') drawCard();
  else if (key === 'u') undo();
  else if (key === 'n') askNewGame();
  else if (key === 'f') { const card = document.activeElement?.closest?.('button[data-slot=playing-card]'); if (card) sendHome(card); }
});

$('undo').addEventListener('click', undo);
$('new').addEventListener('click', askNewGame);
$('confirm-deal').addEventListener('click', () => { $('confirm-new').close(); deal(newSeed()); });
$('again').addEventListener('click', () => { $('won').close(); deal(newSeed()); });

// A deal to start: the one the address names (#seed=42), else a new one. Nothing takes focus.
const named = /seed=(\d{1,9})/.exec(location.hash);
deal(named ? Number(named[1]) : newSeed());
```

## app/view/index.html

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Klondike</title>
  <!--
    Klondike, draw one. The model (app/src) deals every table from a seed and judges every draw and move; this page
    only draws the table it answers. Built from the Prism design system alone: table-top, pile and playing-card for
    the game, with the runtime's drag and drop (ui:move), and stat, dialog, toast and tooltip around it.
  -->
  <link rel="stylesheet" href="prism.css">
  <script src="prism-ui.js"></script>
  <script type="module" src="prism.js"></script>
  <script type="module" src="app.js"></script>
</head>
<body>
  <div data-slot="app">
    <header data-slot="toolbar">
      <div class="flex items-center gap-3 min-w-0">
        <span data-slot="avatar" data-size="sm" class="bg-primary text-primary-foreground" aria-hidden="true">♠</span>
        <h1 class="text-base font-semibold truncate">Klondike</h1>
        <span data-slot="badge" data-variant="secondary" class="hidden sm:inline-flex" tabindex="0" data-tooltip="Every deal, draw and move is decided by the app's model, whose rules Lean's kernel proved">Proved rules</span>
      </div>
      <div class="flex items-center gap-2">
        <button data-slot="button" data-variant="ghost" data-size="sm" id="undo" type="button" aria-keyshortcuts="U" data-tooltip="Undo the last move (U)" disabled>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          Undo
        </button>
        <button data-slot="button" data-size="sm" id="new" type="button" aria-keyshortcuts="N" data-tooltip="Deal a new game (N)">New game</button>
      </div>
    </header>

    <main class="flex flex-col flex-1 gap-4 w-full max-w-3xl lg:max-w-4xl mx-auto px-4 py-4 md:py-6">
      <dl class="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div data-slot="stat" class="px-4 py-3"><dt data-slot="stat-label">Moves</dt><dd data-slot="stat-value" class="text-xl" id="moves">0</dd></div>
        <div data-slot="stat" class="px-4 py-3">
          <dt data-slot="stat-label">Cards home</dt>
          <dd data-slot="stat-value" class="grid gap-2 text-xl"><span id="home">0/52</span><progress data-slot="progress" id="progress" value="0" max="52" aria-label="Cards on the foundations"></progress></dd>
        </div>
        <div data-slot="stat" class="hidden sm:grid px-4 py-3"><dt data-slot="stat-label">Deal</dt><dd data-slot="stat-value" class="text-xl truncate" id="seed">–</dd></div>
      </dl>

      <div data-slot="alert" data-variant="destructive" role="alert" id="failure" hidden>
        <p data-slot="alert-title">The model did not answer</p>
        <p data-slot="alert-description" id="failure-text">Try dealing again.</p>
      </div>

      <section data-slot="table-top" id="table" class="grid gap-4 md:gap-6 p-2 md:p-4 select-none" aria-label="Klondike table" aria-busy="true">
        <div class="grid grid-cols-7 gap-2 md:gap-4">
          <div class="relative grid">
            <div data-slot="pile" id="pile-s" class="grid-cols-1 min-h-12" role="button" tabindex="0" aria-keyshortcuts="D" aria-label="Stock"></div>
            <span data-slot="badge" data-variant="secondary" class="hidden sm:inline-flex absolute bottom-1 right-1 tabular-nums pointer-events-none" id="stock-count" aria-hidden="true" hidden></span>
            <svg id="recycle" class="absolute inset-0 m-auto w-6 h-6 text-muted-foreground pointer-events-none" viewBox="0 0 24 24" aria-hidden="true" hidden><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8m0-5v5h5m-5 5a8 8 0 0 0 14.3 4.9L20 16m0 5v-5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </div>
          <div data-slot="pile" id="pile-w" role="group" class="grid-cols-1 min-h-12" aria-label="Waste"></div>
          <div aria-hidden="true"></div>
          <div data-slot="pile" id="pile-a" role="group" class="grid-cols-1 min-h-12" aria-label="Foundation 1"></div>
          <div data-slot="pile" id="pile-b" role="group" class="grid-cols-1 min-h-12" aria-label="Foundation 2"></div>
          <div data-slot="pile" id="pile-c" role="group" class="grid-cols-1 min-h-12" aria-label="Foundation 3"></div>
          <div data-slot="pile" id="pile-d" role="group" class="grid-cols-1 min-h-12" aria-label="Foundation 4"></div>
        </div>
        <div class="grid grid-cols-7 gap-2 md:gap-4 items-start">
          <div data-slot="pile" id="pile-1" role="group" class="grid-cols-1" data-fan="down" aria-label="Column 1"><div data-slot="skeleton" class="h-full w-full" aria-hidden="true"></div></div>
          <div data-slot="pile" id="pile-2" role="group" class="grid-cols-1" data-fan="down" aria-label="Column 2"><div data-slot="skeleton" class="h-full w-full" aria-hidden="true"></div></div>
          <div data-slot="pile" id="pile-3" role="group" class="grid-cols-1" data-fan="down" aria-label="Column 3"><div data-slot="skeleton" class="h-full w-full" aria-hidden="true"></div></div>
          <div data-slot="pile" id="pile-4" role="group" class="grid-cols-1" data-fan="down" aria-label="Column 4"><div data-slot="skeleton" class="h-full w-full" aria-hidden="true"></div></div>
          <div data-slot="pile" id="pile-5" role="group" class="grid-cols-1" data-fan="down" aria-label="Column 5"><div data-slot="skeleton" class="h-full w-full" aria-hidden="true"></div></div>
          <div data-slot="pile" id="pile-6" role="group" class="grid-cols-1" data-fan="down" aria-label="Column 6"><div data-slot="skeleton" class="h-full w-full" aria-hidden="true"></div></div>
          <div data-slot="pile" id="pile-7" role="group" class="grid-cols-1" data-fan="down" aria-label="Column 7"><div data-slot="skeleton" class="h-full w-full" aria-hidden="true"></div></div>
        </div>
      </section>

      <p class="text-sm text-muted-foreground min-h-5" id="status" role="status" aria-live="polite">Dealing…</p>
      <p class="hidden md:block text-xs text-muted-foreground">
        Drag a card, or click it and then where it goes. Double-click sends a card home.
        Keys: <kbd data-slot="kbd">Enter</kbd> picks and drops, <kbd data-slot="kbd">←</kbd> <kbd data-slot="kbd">→</kbd> move between piles,
        <kbd data-slot="kbd">F</kbd> sends home, <kbd data-slot="kbd">D</kbd> draws, <kbd data-slot="kbd">U</kbd> undoes, <kbd data-slot="kbd">N</kbd> deals.
      </p>
    </main>
  </div>

  <dialog data-slot="dialog" id="won" aria-labelledby="won-title">
    <div data-slot="dialog-header">
      <h2 data-slot="dialog-title" id="won-title">You won</h2>
      <p data-slot="dialog-description" id="won-text">Every card is home.</p>
    </div>
    <div data-slot="dialog-footer">
      <button data-slot="button" data-variant="outline" type="button" data-close>Look at the table</button>
      <button data-slot="button" type="button" id="again">Deal again</button>
    </div>
  </dialog>

  <dialog data-slot="dialog" id="confirm-new" aria-labelledby="confirm-title">
    <div data-slot="dialog-header">
      <h2 data-slot="dialog-title" id="confirm-title">Deal a new game?</h2>
      <p data-slot="dialog-description">This game ends, and its moves cannot be undone after.</p>
    </div>
    <div data-slot="dialog-footer">
      <button data-slot="button" data-variant="outline" type="button" data-close>Keep playing</button>
      <button data-slot="button" type="button" id="confirm-deal">New game</button>
    </div>
  </dialog>
</body>
</html>
```
