// The chess page. It holds no rule: it keeps the position the model last answered, sends it back with a square or a
// move, and draws the answer. The model (app/src/Contract.lex.tex) decides every legal move, check, mate, castling,
// en passant and promotion. prism.js gives globalThis.prism and prism-ui.js gives globalThis.ui; no file imports another.
//
// The protocol, all plain text:
//   new                      -> <position> play .
//   <position> e2            -> moves e2e4 e2e3          (the legal moves from a square; e7e8q e7e8r ... for a promotion)
//   <position> e2e4 | e7e8q  -> <position> <status> <taken>   or   illegal move | leaves king in check | invalid request
// A position is the board rank 8 first, the side to move, the castling rights and the en passant file:
//   rnbqkbnr/pppppppp/......../......../......../......../PPPPPPPP/RNBQKBNR w KQkq -
const { invoke } = globalThis.prism;
// ui.toast is called by that name: the build ships the toast part only when the page's text says ui.toast(.
const ui = globalThis.ui;
const { h } = ui;

const $ = (id) => document.getElementById(id);
const boardEl = $('board');
const FILES = 'abcdefgh';
const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
// Filled glyphs for both sides, drawn as text (U+FE0E) so no platform turns a pawn into an emoji.
const GLYPH = { p: '\u265F', n: '\u265E', b: '\u265D', r: '\u265C', q: '\u265B', k: '\u265A' };
const glyph = (letter) => `${GLYPH[letter.toLowerCase()]}\uFE0E`;
const sideOf = (letter) => (letter === letter.toUpperCase() ? 'white' : 'black');
const STATUS = {
  play: { badge: 'In play', variant: 'secondary' },
  check: { badge: 'Check', variant: 'destructive' },
  mate: { badge: 'Checkmate', variant: 'destructive' },
  stalemate: { badge: 'Stalemate', variant: 'outline' },
};
const REFUSALS = {
  'illegal move': ['The model refused the move', 'That piece cannot move there under the rules of chess.'],
  'leaves king in check': ['Your king would be in check', 'That move would leave your own king attacked, so the model refused it.'],
  'invalid request': ['The model could not read the request', 'The page sent something that is not a position and a move.'],
};

// What the page holds: the model's last answer and everything drawn from the answers before it.
let game = null; // { position, status, last: [from, to] | null, moves: [text], taken: { white: [], black: [] } }
const history = []; // earlier games, for undo
let selected = null; // a square, like 'e2'
let offers = []; // the moves the model listed for the selected square, like ['e2e4', 'e2e3']
let busy = false;

const squareName = (row, col) => `${FILES[col]}${8 - row}`;
const boardOf = (position) => position.split(' ')[0].split('/').map((row) => [...row]);
const turnOf = (position) => (position.split(' ')[1] === 'w' ? 'white' : 'black');
const pieceOn = (position, square) => boardOf(position)[8 - Number(square[1])][FILES.indexOf(square[0])];

// ---- Drawing

const cells = [];
for (let row = 0; row < 8; row++) {
  for (let col = 0; col < 8; col++) {
    const name = squareName(row, col);
    const cell = h('button', { slot: 'board-cell', type: 'button', 'data-square': name, 'aria-label': `${name}, empty` });
    cell.addEventListener('click', () => choose(name));
    cells.push(cell);
  }
}
boardEl.append(...cells);
boardEl.addEventListener('keydown', (event) => { if (event.key === 'Escape') { letGo(); draw(); } });

function draw() {
  const board = boardOf(game.position);
  const turn = turnOf(game.position);
  const targets = new Set(offers.map((m) => m.slice(2, 4)));
  const danger = game.status === 'check' || game.status === 'mate' ? (turn === 'white' ? 'K' : 'k') : null;
  cells.forEach((cell, i) => {
    const row = Math.floor(i / 8);
    const col = i % 8;
    const name = squareName(row, col);
    const letter = board[row][col];
    const words = [name];
    cell.replaceChildren();
    if (letter !== '.') {
      cell.dataset.piece = sideOf(letter);
      cell.append(glyph(letter));
      words.push(`${sideOf(letter)} ${NAMES[letter.toLowerCase()]}`);
    } else {
      delete cell.dataset.piece;
      words.push('empty');
    }
    cell.toggleAttribute('data-selected', name === selected);
    cell.toggleAttribute('data-target', targets.has(name));
    cell.toggleAttribute('data-last', Boolean(game.last && game.last.includes(name)));
    cell.toggleAttribute('data-danger', letter === danger);
    if (name === selected) words.push('selected');
    if (targets.has(name)) words.push('a legal move');
    if (letter === danger) words.push(game.status === 'mate' ? 'checkmated' : 'in check');
    cell.setAttribute('aria-label', words.join(', '));
  });

  const status = STATUS[game.status];
  const badge = $('status-badge');
  badge.textContent = status.badge;
  badge.dataset.variant = status.variant;
  const over = game.status === 'mate' || game.status === 'stalemate';
  const side = turn === 'white' ? 'White' : 'Black';
  const other = turn === 'white' ? 'Black' : 'White';
  $('status-line').textContent = over ? (game.status === 'mate' ? `${other} wins` : 'Draw') : `${side} to move${game.status === 'check' ? ', in check' : ''}`;
  $('hint').textContent = over ? 'The game is over. Start a new one, or take back a move.' : selected ? `${selected} is chosen: pick a marked square, or another piece.` : 'Choose a piece to see where it can go.';
  $('eyebrow').textContent = over ? `Game over after ${game.moves.length} moves` : `Move ${Math.floor(game.moves.length / 2) + 1}`;
  $('outcome').hidden = !over;
  alerts();
  if (over) {
    $('outcome-title').textContent = game.status === 'mate' ? `Checkmate. ${other} wins.` : 'Stalemate. The game is drawn.';
    $('outcome-text').textContent = game.status === 'mate' ? `${side}'s king is in check and has no legal move.` : `${side} is not in check and has no legal move.`;
  }
  for (const who of ['white', 'black']) {
    const mark = $(`${who}-turn`);
    mark.hidden = over || turn !== who;
    mark.textContent = game.status === 'check' ? 'In check' : 'To move';
    mark.dataset.tone = game.status === 'check' ? 'destructive' : 'success';
  }
  for (const who of ['white', 'black']) {
    const taken = game.taken[who];
    $(`${who}-taken`).textContent = taken.map(glyph).join('');
    $(`${who}-taken-text`).textContent = taken.length ? `Took ${taken.length}: ${taken.map((l) => NAMES[l.toLowerCase()]).join(', ')}` : 'Nothing taken';
  }

  const rows = [];
  for (let i = 0; i < game.moves.length; i += 2) {
    rows.push(h('tr', null, h('td', { class: 'text-muted-foreground' }, String(i / 2 + 1)), h('td', null, game.moves[i]), h('td', null, game.moves[i + 1] ?? '')));
  }
  $('moves').replaceChildren(...rows);
  $('moves-empty').hidden = game.moves.length > 0;
  $('moves-scroll').hidden = game.moves.length === 0;
  $('moves-count').textContent = game.moves.length ? `${game.moves.length} ${game.moves.length === 1 ? 'move' : 'moves'}, long algebraic` : 'None yet';
  $('undo').disabled = history.length === 0 || busy;
}

function showRefusal(answer) {
  const [title, text] = REFUSALS[answer] ?? ['The model answered something unexpected', answer];
  $('refusal-title').textContent = title;
  $('refusal-text').textContent = text;
  $('refusal').hidden = false;
  alerts();
  ui.toast(title, { variant: 'destructive' });
}

function alerts() { $('status-alerts').hidden = $('refusal').hidden && $('outcome').hidden; }

function hideRefusal() { $('refusal').hidden = true; alerts(); }

function failed(error) {
  $('refusal-title').textContent = 'The model could not answer';
  $('refusal-text').textContent = String(error && error.message ? error.message : error);
  $('refusal').hidden = false;
  alerts();
}

// ---- Asking the model

async function ask(text) {
  busy = true;
  boardEl.setAttribute('aria-busy', 'true');
  try {
    return await invoke(text);
  } finally {
    busy = false;
    boardEl.removeAttribute('aria-busy');
  }
}

function letGo() { selected = null; offers = []; }

async function choose(square) {
  if (!game || busy) return;
  hideRefusal();
  if (square === selected) { letGo(); draw(); return; }
  const chosen = offers.filter((m) => m.slice(2, 4) === square);
  if (chosen.length > 1) { await promote(chosen); return; }
  if (chosen.length === 1) { await play(chosen[0]); return; }
  let listing;
  try { listing = await ask(`${game.position} ${square}`); } catch (error) { failed(error); return; }
  const moves = listing.startsWith('moves') ? listing.split(' ').slice(1) : [];
  if (moves.length) {
    selected = square;
    offers = moves;
  } else if (selected) {
    // Not a square the model listed: send the move anyway, so the model says why it is refused.
    const move = `${selected}${square}`;
    letGo();
    await play(move);
    return;
  } else {
    letGo();
    const letter = pieceOn(game.position, square);
    if (letter !== '.' && sideOf(letter) === turnOf(game.position) && game.status !== 'mate' && game.status !== 'stalemate') {
      draw();
      $('hint').textContent = `The ${NAMES[letter.toLowerCase()]} on ${square} has no legal move.`;
      return;
    }
  }
  draw();
}

function promote(choices) {
  const dialog = $('promotion');
  const box = $('promotion-choices');
  const white = turnOf(game.position) === 'white';
  box.replaceChildren(...choices.map((move) => {
    const letter = move[4];
    return h('button', { slot: 'button', variant: 'outline', type: 'submit', value: move, class: `h-16 text-4xl ${white ? 'text-foreground' : 'text-muted-foreground'}`, 'aria-label': `Promote to a ${NAMES[letter]}` }, glyph(white ? letter.toUpperCase() : letter));
  }));
  $('promotion-text').textContent = `The pawn reaches ${choices[0].slice(2, 4)}. Choose the piece it becomes.`;
  return new Promise((resolve) => {
    dialog.addEventListener('close', async () => {
      const move = dialog.returnValue;
      dialog.returnValue = '';
      if (move) await play(move); else { letGo(); draw(); }
      resolve();
    }, { once: true });
    dialog.showModal();
  });
}

function describe(before, move, answer) {
  const from = move.slice(0, 2);
  const to = move.slice(2, 4);
  const letter = pieceOn(before, from);
  const [, , , , status, taken] = answer.split(' ');
  const suffix = status === 'mate' ? '#' : status === 'check' ? '+' : '';
  if (letter.toLowerCase() === 'k' && Math.abs(FILES.indexOf(from[0]) - FILES.indexOf(to[0])) === 2) return `${to[0] === 'g' ? 'O-O' : 'O-O-O'}${suffix}`;
  const piece = letter.toLowerCase() === 'p' ? '' : glyph(letter);
  const promoted = move[4] ? `=${glyph(move[4])}` : '';
  return `${piece}${from}${taken !== '.' ? '\u00D7' : '\u2013'}${to}${promoted}${suffix}`;
}

async function play(move) {
  const before = game.position;
  let answer;
  try { answer = await ask(`${before} ${move}`); } catch (error) { failed(error); return; }
  letGo();
  const parts = answer.split(' ');
  if (parts.length !== 6) { showRefusal(answer); draw(); return; }
  const mover = turnOf(before);
  const taken = parts[5];
  history.push(game);
  game = {
    position: parts.slice(0, 4).join(' '),
    status: parts[4],
    last: [move.slice(0, 2), move.slice(2, 4)],
    moves: [...game.moves, describe(before, move, answer)],
    taken: { ...game.taken, [mover]: taken === '.' ? game.taken[mover] : [...game.taken[mover], taken] },
  };
  const letter = pieceOn(before, move.slice(0, 2));
  $('announce').textContent = `${mover} ${NAMES[letter.toLowerCase()]} ${move.slice(0, 2)} to ${move.slice(2, 4)}${taken !== '.' ? `, takes ${NAMES[taken.toLowerCase()]}` : ''}. ${STATUS[game.status].badge}.`;
  if (game.status === 'mate') ui.toast(`Checkmate. ${mover === 'white' ? 'White' : 'Black'} wins.`, { variant: 'success' });
  else if (game.status === 'stalemate') ui.toast('Stalemate. The game is drawn.');
  draw();
}

async function newGame() {
  if (busy) return;
  hideRefusal();
  let answer;
  try { answer = await ask('new'); } catch (error) { failed(error); return; }
  const parts = answer.split(' ');
  history.length = 0;
  letGo();
  game = { position: parts.slice(0, 4).join(' '), status: parts[4], last: null, moves: [], taken: { white: [], black: [] } };
  $('board-frame').removeAttribute('aria-busy');
  draw();
}

function undo() {
  if (busy || history.length === 0) return;
  hideRefusal();
  letGo();
  game = history.pop();
  $('announce').textContent = 'Move taken back.';
  draw();
}

$('new-game').addEventListener('click', newGame);
$('undo').addEventListener('click', undo);
newGame();
