// The messenger's page. The model (app/src/Contract.lex.tex) decides every answer: whether a message is sent, its id,
// the unread counts, which conversation is read and what each contact replies. This file holds what the model
// answered and draws it. prism.js gives globalThis.prism and prism-ui.js gives globalThis.ui; scripts never import.
//
// The protocol, one line each way:
//   init                       -> ok <state>\n<name>\n<name>\n<name>
//   open <state> <k>           -> ok <state>
//   send <state> <text>        -> ok <state>\n<k> <id> me <text>     or a refusal: empty message, message too long, ...
//   poll <state>               -> ok <state>[\n<k> <id> them <text>]
// <state> is 16 digits: the open conversation, then for each conversation its unread count (one digit), its last
// message id (two) and the id its contact is due to reach (two). A conversation whose last id is below its due id is
// waiting for the contact's reply, which a poll delivers.
const { invoke } = globalThis.prism;
const { h } = globalThis.ui;

// How long the page waits before it asks for a reply: pacing for people to read, never a rule.
const PACE = 900;

const $ = (id) => document.getElementById(id);
const list = $('conversations');
const thread = $('thread');
const form = $('composer');
const input = $('message');
const send = $('send');

let state = null; // the model's last state: { raw, open, conversations: [{ unread, count, due }] }
let names = [];
const messages = []; // per conversation: [{ id, from, text, pending, failed }], as the model answered them

/** The state the model answered, read at the fixed places the protocol gives each number. */
function readState(raw) {
  const conversations = [0, 1, 2].map((k) => {
    const at = 1 + k * 5;
    return { unread: Number(raw[at]), count: Number(raw.slice(at + 1, at + 3)), due: Number(raw.slice(at + 3, at + 5)) };
  });
  return { raw, open: Number(raw[0]), conversations };
}

/** One answer: ok with the next state and what follows it, or the model's refusal in its own words. */
function readAnswer(answer) {
  if (!answer.startsWith('ok ')) return { ok: false, refusal: answer };
  const line = answer.indexOf('\n');
  const head = line < 0 ? answer : answer.slice(0, line);
  return { ok: true, state: readState(head.slice(3)), rest: line < 0 ? '' : answer.slice(line + 1) };
}

/** A message line: `<k> <id> <me|them> <text>`, the text last and whole, line breaks and all. */
function readMessage(rest) {
  const [k, id, from] = rest.split(' ', 3);
  const text = rest.slice(k.length + id.length + from.length + 3);
  return { k: Number(k), id: Number(id), from, text };
}

// Every request waits for the one before it and carries the state that one answered, so no answer is lost.
let queue = Promise.resolve();
function ask(request) {
  const run = queue.then(async () => {
    const answer = readAnswer(await invoke(request(state && state.raw)));
    if (answer.ok) state = answer.state;
    return answer;
  });
  queue = run.catch(() => {});
  return run;
}

const waiting = (k) => state.conversations[k].count < state.conversations[k].due;
const firstName = (k) => names[k].split(' ')[0];

function lastLine(k) {
  if (waiting(k)) return `${firstName(k)} is typing…`;
  const last = messages[k].filter((m) => !m.failed && !m.pending).at(-1);
  if (!last) return 'No messages yet';
  return last.from === 'me' ? `You: ${last.text}` : last.text;
}

// The search box narrows the list the page draws; it changes nothing in the model.
const search = $('search');
const matches = (name) => name.toLowerCase().includes(search.value.trim().toLowerCase());

function drawList() {
  const shown = names.map((name, k) => [name, k]).filter(([name]) => matches(name));
  $('no-match').hidden = shown.length > 0;
  list.replaceChildren(...shown.map(([name, k]) => {
    const { unread } = state.conversations[k];
    const open = state.open === k;
    return h('li', null, h('button', {
      slot: 'item', size: 'sm', type: 'button', 'aria-current': open ? 'true' : false, onclick: () => choose(k),
    },
    h('span', { slot: 'item-media' }, h('span', { slot: 'avatar', size: 'lg', tone: 'tint', 'data-name': name, 'aria-hidden': 'true' })),
    h('span', { slot: 'item-content', class: 'min-w-0' },
      h('span', { slot: 'item-title', class: unread ? 'font-semibold' : '' }, name),
      h('span', { slot: 'item-description', class: waiting(k) ? 'italic truncate' : 'truncate' }, lastLine(k))),
    unread ? h('span', { slot: 'item-actions' }, h('span', { slot: 'badge' }, h('span', { 'aria-hidden': 'true' }, String(unread)), h('span', { class: 'sr-only' }, `${unread} unread`))) : null));
  }));
}

function bubble(m, k) {
  const who = h('span', { class: 'sr-only' }, m.from === 'me' ? 'You: ' : `${names[k]}: `);
  // The refusal, in the model's words.
  const note = m.failed ? h('small', null, `Not sent: ${m.failed}`) : m.pending ? h('span', { class: 'sr-only' }, 'Sending') : null;
  return h('li', { slot: 'bubble', from: m.from, 'data-pending': Boolean(m.pending), 'data-failed': Boolean(m.failed) }, who, m.text, note);
}

function drawThread() {
  const k = state.open;
  const shown = messages[k].map((m) => bubble(m, k));
  if (waiting(k)) shown.push(h('li', { slot: 'bubble', from: 'them', 'data-pending': true }, h('span', { class: 'sr-only' }, `${names[k]} is typing`), h('span', { 'aria-hidden': 'true' }, '•••')));
  thread.replaceChildren(...shown);
  thread.setAttribute('aria-label', `Messages with ${names[k]}`);
  $('messages').setAttribute('aria-label', `Conversation with ${names[k]}`);
  const empty = messages[k].length === 0 && !waiting(k);
  $('empty').hidden = !empty;
  thread.hidden = empty;
  if (empty) {
    $('empty-title').textContent = `No messages with ${firstName(k)} yet`;
  }
}

function drawHeader() {
  const k = state.open;
  $('pane-title').textContent = names[k];
  $('pane-avatar').textContent = names[k].split(' ').map((w) => w[0]).join('');
  $('pane-status').textContent = waiting(k) ? 'typing…' : 'Demo contact · replies come from the model';
  input.placeholder = `Message ${firstName(k)}`;
}

function draw() {
  drawList();
  drawHeader();
  drawThread();
}

function fail(error) {
  $('error-text').textContent = error.message;
  $('error').hidden = false;
}

async function choose(k) {
  if (!state || state.open === k) return;
  try {
    const answer = await ask((raw) => `open ${raw} ${k}`);
    if (!answer.ok) throw new Error(answer.refusal);
    draw();
  } catch (error) { fail(error); }
}

// Ask for replies while the model's state says a contact owes one; the model picks whose and what.
let polling = false;
async function drain() {
  if (polling) return;
  polling = true;
  try {
    while (state.conversations.some((c) => c.count < c.due)) {
      await new Promise((done) => setTimeout(done, PACE));
      const answer = await ask((raw) => `poll ${raw}`);
      if (!answer.ok) throw new Error(answer.refusal);
      if (answer.rest) {
        const m = readMessage(answer.rest);
        messages[m.k].push({ id: m.id, from: m.from, text: m.text });
      }
      draw();
    }
  } catch (error) { fail(error); } finally { polling = false; }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!state || send.disabled) return;
  const text = input.value;
  const k = state.open;
  const mine = { from: 'me', text, pending: true };
  messages[k].push(mine);
  input.value = '';
  input.dispatchEvent(new Event('input'));
  send.disabled = true;
  draw();
  try {
    const answer = await ask((raw) => `send ${raw} ${text}`);
    if (answer.ok) {
      const m = readMessage(answer.rest);
      Object.assign(mine, { id: m.id, text: m.text });
    } else mine.failed = answer.refusal;
  } catch (error) {
    mine.failed = error.message;
  }
  mine.pending = false;
  send.disabled = false;
  draw();
  drain();
});

$('empty-action').addEventListener('click', () => input.focus());

async function start() {
  try {
    const answer = readAnswer(await invoke('init'));
    if (!answer.ok) throw new Error(answer.refusal);
    state = answer.state;
    names = answer.rest.split('\n');
    names.forEach(() => messages.push([]));
    $('sidebar').removeAttribute('aria-busy');
    $('loading').remove();
    input.disabled = false;
    search.disabled = false;
    search.addEventListener('input', drawList);
    send.disabled = false;
    draw();
    drain();
  } catch (error) {
    $('pane-status').textContent = 'Not connected';
    fail(error);
  }
}

start();
