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

// ---- Drawing the table. The runtime draws each card's corner and names it from that ("Q, Queen of hearts").

const faceDown = () => ui.h('div', { slot: 'playing-card', face: 'down', 'aria-hidden': 'true' });
const faceUp = (letter, covered) => {
  const c = cardOf(letter);
  return covered
    ? ui.h('div', { slot: 'playing-card', face: 'up', rank: c.rank, suit: c.suit, 'aria-hidden': 'true' })
    : ui.h('button', { slot: 'playing-card', face: 'up', rank: c.rank, suit: c.suit, type: 'button', 'data-letter': letter });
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
    const label = shown.length ? `Column ${k}${hidden.length ? `, ${hidden.length} face down` : ''}` : `Column ${k}, empty`;
    target(pile, label, shown.length === 0);
  }

  const home = FOUNDATIONS.reduce((n, f) => n + piles[f].length, 0);
  $('moves').textContent = String(moves);
  $('home').textContent = `${home}/52`;
  $('progress').value = home;
  $('title').textContent = `Deal ${seed}`;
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
const unpick = () => ui.unpick();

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
  if (await ask(`deal ${seed}`, { keep: false })) say(`Deal ${seed} is on the table. Drag a card, or pick one and then where it goes.`);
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
    $('won-text').textContent = `In ${read(table).moves} moves, deal ${seed}.`;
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
// The runtime lifts a picked card and announces the pick; the page has nothing to add.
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
