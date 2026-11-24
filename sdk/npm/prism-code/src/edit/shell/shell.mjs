// The on-screen editor (DK-53). It frames the app's page, which runs on its own origin, and talks to it only by
// the messages of protocol.mjs. It shows a change at once by telling the page what to show, then writes it into the
// page's own files through the editor's server, which keeps it as a version and seals it into the app's holo.
import { checked, message } from '/protocol.mjs';
import { readWords, stepToken, scaleOf, pixels } from '/words.mjs';
import { SCALES } from '/scales.mjs';

const $ = (id) => document.getElementById(id);
const frame = $('app');
const panel = $('panel');
const timings = [];
globalThis.prismEditTimings = timings;

let state = null;
let pageOrigin = null;
let on = false;
let picked = null;
let previewing = null;
let busy = 0;
const overlay = new Map(); // selector -> Map(prop -> value): what is shown before the file has it

// ---- talking to the page -----------------------------------------------------------------------------------------
const toPage = (type, fields) => frame.contentWindow?.postMessage(message(type, fields), pageOrigin);
const defined = () => new Map((state?.tokens ?? []).map((t) => [t.name, t.value]));
function overlayCss() {
  const page = defined();
  const scale = new Map(Object.values(SCALES).flat());
  const used = new Set();
  const rules = [];
  for (const [selector, decls] of overlay) {
    if (decls.size === 0) continue;
    rules.push(`${selector} { ${[...decls].map(([p, v]) => `${p}: ${v};`).join(' ')} }`);
    for (const v of decls.values()) for (const m of String(v).matchAll(/var\((--[A-Za-z0-9_-]+)\)/g)) used.add(m[1]);
  }
  const tokens = [...used].filter((n) => !page.has(n) && scale.has(n)).map((n) => `${n}: ${scale.get(n)};`);
  return (tokens.length ? `:root { ${tokens.join(' ')} }\n` : '') + rules.join('\n');
}
const showOverlay = () => toPage('style', { css: overlayCss() });

// ---- the server ----------------------------------------------------------------------------------------------------
async function post(path, body) {
  const response = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) });
  const answer = await response.json();
  if (!response.ok) throw Object.assign(new Error(answer.message ?? 'refused'), { code: answer.code });
  return answer;
}
const say = (text, bad = false) => {
  const saved = $('saved');
  saved.textContent = text;
  saved.classList.toggle('busy', !bad && busy > 0);
  saved.style.color = bad ? 'var(--bad)' : '';
};
const short = (address) => (address ? `${address.slice(7, 15)}…` : 'sealing…');

/** Applies a step the server took (server.mjs, stepBetween) to the running page, keeping its state where it can. */
function applyStep(step) {
  if (!step || step.none) return;
  if (step.reload) {
    frame.src = state.page;
    return;
  }
  for (const path of step.css ?? []) toPage('reload', { path });
  for (const t of step.text ?? []) toPage('text', t);
}

async function act(path, body, what) {
  busy++;
  say('Saving…');
  const t0 = performance.now();
  try {
    const answer = await post(path, body);
    applyStep(answer.step);
    afterChange(answer);
    timings.push({ what, kind: 'written', ms: Math.round(performance.now() - t0), n: answer.head });
    return answer;
  } catch (error) {
    say(error.message, true);
    $('heard').textContent = error.message;
    $('heard').classList.add('bad');
    throw error;
  } finally {
    busy--;
  }
}

function afterChange(answer) {
  if (!answer?.version) return;
  state.head = answer.head;
  state.canUndo = answer.canUndo;
  state.canRedo = answer.canRedo;
  const at = state.versions.findIndex((v) => v.n === answer.version.n);
  if (at === -1) state.versions.push(answer.version);
  else state.versions[at] = { ...state.versions[at], ...answer.version };
  refreshTools();
  const v = answer.version;
  say(v.address ? `Saved · v${v.n} · ${short(v.address)}` : `Saved · v${v.n} · sealing…`);
  refreshCode();
}

// ---- edit mode -------------------------------------------------------------------------------------------------------
function setMode(next) {
  on = next;
  $('dock').classList.toggle('on', on);
  $('edit').setAttribute('aria-pressed', String(on));
  $('editLabel').textContent = on ? 'Done' : 'Edit';
  $('tools').hidden = !on;
  $('trust').hidden = !on;
  $('hint').hidden = !on || picked !== null;
  if (!on) {
    closePanel();
    $('versions').hidden = true;
    $('code').hidden = true;
    $('openVersions').setAttribute('aria-expanded', 'false');
    $('openCode').setAttribute('aria-expanded', 'false');
  }
  toPage('mode', { on });
  if (on) setTimeout(() => ($('hint').hidden = true), 3200);
}

function refreshTools() {
  $('undo').disabled = !state.canUndo;
  $('redo').disabled = !state.canRedo;
  $('count').textContent = String(state.versions.length);
  renderVersions();
  renderTrust();
}

function renderTrust() {
  const t = state.trust ?? {};
  const head = state.versions.find((v) => v.n === state.head);
  const parts = [];
  if (Number.isInteger(t.proved)) parts.push(`<b>${t.proved} of ${t.total} rules proved by Lean</b>`);
  if (Number.isInteger(t.vectors)) parts.push(`${t.passed} of ${t.vectors} examples tested`);
  parts.push('page authored, not proved');
  if (head?.address) parts.push(`app ${short(head.address)}`);
  $('trust').innerHTML = parts.join(' · ');
}

// ---- the panel ---------------------------------------------------------------------------------------------------------
function colourOf(value) {
  const probe = document.createElement('i');
  probe.style.color = value;
  if (probe.style.color === '') return null;
  document.body.append(probe);
  const rgb = getComputedStyle(probe).color;
  probe.remove();
  return rgb;
}
const colourTokens = () => (state.tokens ?? []).map((t) => ({ ...t, rgb: colourOf(t.value) })).filter((t) => t.rgb !== null);

function swatches(host, prop) {
  host.replaceChildren();
  const current = picked?.styles?.[prop] ?? '';
  const mine = overlay.get(picked?.selector)?.get(prop);
  for (const t of colourTokens()) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.style.background = t.value;
    b.title = t.name.slice(2);
    b.setAttribute('aria-label', t.name.slice(2));
    b.setAttribute('aria-pressed', String(mine ? mine === `var(${t.name})` : t.rgb === current));
    b.addEventListener('click', () => styleEdit(prop, `var(${t.name})`, t.name.slice(2)));
    host.append(b);
  }
  const clear = document.createElement('button');
  clear.type = 'button';
  clear.className = 'swatch clear';
  clear.title = 'As the page had it';
  clear.setAttribute('aria-label', 'As the page had it');
  clear.addEventListener('click', () => styleEdit(prop, null, 'as before'));
  host.append(clear);
}

function renderPanel() {
  if (!picked) return;
  $('what').textContent = picked.label;
  $('scope').textContent = picked.count > 1 ? `and ${picked.count - 1} more like it` : '';
  $('textHint').hidden = !picked.editable;
  swatches($('colour'), 'color');
  swatches($('fill'), 'background-color');
  for (const prop of ['font-size', 'padding', 'border-radius']) {
    const px = pixels(picked.styles[prop] ?? '');
    $(`size-${prop}`).textContent = px === null ? '' : `${Math.round(px * 10) / 10} px`;
  }
  $('honest').textContent = picked.drawn === 'page'
    ? 'Part of the page: authored, not proved. The rules it shows are the model’s.'
    : 'Drawn by the page’s script, so its words change in the code. Authored, not proved.';
  place();
}

function place() {
  if (!picked || panel.hidden) return;
  const r = picked.rect;
  const w = panel.offsetWidth;
  const h = panel.offsetHeight;
  const gap = 10;
  let top = r.y + r.h + gap;
  if (top + h > innerHeight - 80) top = r.y - h - gap;
  if (top < 8) top = Math.min(innerHeight - h - 80, Math.max(8, r.y + 12));
  // Clear of an open drawer: the panel sits to its left, or below the element when there is no room.
  const drawer = [...document.querySelectorAll('.drawer')].find((d) => !d.hidden);
  const right = drawer && innerWidth > 640 ? drawer.getBoundingClientRect().left - 8 : innerWidth - 8;
  let left = r.x;
  left = Math.max(8, Math.min(left, right - w));
  panel.style.top = `${Math.round(top)}px`;
  panel.style.left = `${Math.round(left)}px`;
}

function closePanel() {
  picked = null;
  panel.hidden = true;
  $('heard').textContent = '';
}

/** One style edit: shown in the page now, then written, kept and sealed. */
async function styleEdit(prop, value, words, by = 'screen') {
  if (!picked) return;
  const t0 = performance.now();
  const selector = picked.selector;
  if (!overlay.has(selector)) overlay.set(selector, new Map());
  // A value is shown at once; taking one away shows when the stylesheet without it is loaded.
  if (value !== null) {
    overlay.get(selector).set(prop, value);
    pendingShown = { t0, what: `${prop} ${words}` };
    showOverlay();
  }
  try {
    await act('/_prism/edit', { op: 'style', selector, prop, value, label: picked.label, by }, `${prop} ${words}`);
  } catch {
    overlay.get(selector)?.delete(prop);
    showOverlay();
    return;
  }
  // The file has it now: the page loaded the stylesheet again before this clears what was only shown.
  overlay.get(selector)?.delete(prop);
  showOverlay();
}
let pendingShown = null;

function step(prop, dir) {
  if (!picked) return;
  const px = pixels(picked.styles[prop] ?? '') ?? 0;
  const rem = pixels(picked.styles.rem ?? '') || 16;
  const token = stepToken(prop, px, dir, defined(), rem);
  if (!token) {
    $('heard').textContent = dir > 0 ? 'That is the largest step.' : 'That is the smallest step.';
    return;
  }
  const to = scaleOf(prop, defined(), rem).find((r) => r.token === token);
  styleEdit(prop, `var(${token})`, `${Math.round(to.px * 10) / 10} px`);
}

async function askWords(event) {
  event.preventDefault();
  const input = $('words');
  const heard = $('heard');
  heard.classList.remove('bad');
  if (!picked || input.value.trim() === '') return;
  const read = readWords(input.value, { styles: picked.styles, editable: picked.editable, tokens: state.tokens ?? [], defined: defined() });
  if (read.refused) {
    heard.textContent = read.refused;
    heard.classList.add('bad');
    return;
  }
  if (read.edits.length === 0) {
    heard.textContent = `I did not understand “${read.unknown.join(' ')}”. Try: bigger, bold, rounder, more space, a colour such as ${colourTokens().slice(0, 3).map((t) => t.name.slice(2)).join(', ')}, hide, or say "new words".`;
    heard.classList.add('bad');
    return;
  }
  heard.textContent = `Doing: ${read.understood.join(', ')}${read.unknown.length ? `. Not understood: ${read.unknown.join(' ')}` : ''}.`;
  input.value = '';
  for (const e of read.edits) {
    if (e.kind === 'text') {
      toPage('text', { index: picked.index, text: e.text });
      await act('/_prism/edit', { op: 'text', index: picked.index, text: e.text, label: picked.label }, 'words text');
    } else await styleEdit(e.prop, e.value, e.value ?? 'as before', 'words');
  }
}

// ---- undo, redo, versions -----------------------------------------------------------------------------------------------
const undo = () => state?.canUndo && act('/_prism/undo', {}, 'undo');
const redo = () => state?.canRedo && act('/_prism/redo', {}, 'redo');

const ago = (at) => {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(at)) / 1000));
  return s < 45 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : new Date(at).toLocaleDateString();
};
function renderVersions() {
  const list = $('versionList');
  list.replaceChildren();
  for (const v of [...state.versions].reverse()) {
    const li = document.createElement('li');
    li.classList.toggle('now', v.n === state.head);
    const what = Object.assign(document.createElement('div'), { className: 'what', textContent: v.what });
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.append(Object.assign(document.createElement('span'), { textContent: `v${v.n}${v.n === state.head ? ' · now' : ''}` }), Object.assign(document.createElement('span'), { textContent: ago(v.at) }), Object.assign(document.createElement('span'), { className: 'addr', textContent: v.address ? short(v.address) : 'sealing…', title: v.address ?? '' }));
    const acts = document.createElement('div');
    acts.className = 'acts';
    if (v.n !== state.head) {
      const show = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Show' });
      show.addEventListener('click', () => preview(v));
      const back = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Go back to this' });
      back.addEventListener('click', () => restore(v.n));
      acts.append(show, back);
    }
    li.append(what, meta, acts);
    list.append(li);
  }
}
function preview(v) {
  previewing = v;
  closePanel();
  $('previewName').textContent = `v${v.n}`;
  $('previewBar').hidden = false;
  frame.src = `${state.page}_prism/v/${v.n}/`;
}
function leavePreview() {
  previewing = null;
  $('previewBar').hidden = true;
  frame.src = state.page;
}
async function restore(n) {
  const wasPreview = previewing !== null;
  previewing = null;
  $('previewBar').hidden = true;
  const answer = await act('/_prism/restore', { n }, 'restore');
  if (wasPreview && !answer.step?.reload) frame.src = state.page;
}

// ---- the code -----------------------------------------------------------------------------------------------------------
let codePath = null;
let codeText = '';
let codeTimer = null;
async function openFile(path, { select = null } = {}) {
  codePath = path;
  for (const b of $('tabs').children) b.setAttribute('aria-selected', String(b.dataset.path === path));
  const answer = await (await fetch(`/_prism/file?path=${encodeURIComponent(path)}`)).json();
  const before = codeText;
  codeText = answer.text ?? '';
  const src = $('source');
  if (document.activeElement === src && codeTimer) return;
  src.value = codeText;
  if (select === 'diff' && before) {
    let a = 0;
    while (a < before.length && a < codeText.length && before[a] === codeText[a]) a++;
    let b = 0;
    while (b < before.length - a && b < codeText.length - a && before[before.length - 1 - b] === codeText[codeText.length - 1 - b]) b++;
    if (a < codeText.length - b || a === codeText.length - b) {
      src.setSelectionRange(a, Math.max(a, codeText.length - b));
      const line = codeText.slice(0, a).split('\n').length;
      src.scrollTop = Math.max(0, (line - 4) * 19.4);
    }
  }
}
function renderTabs() {
  const tabs = $('tabs');
  tabs.replaceChildren();
  for (const path of state.files) {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: path });
    b.dataset.path = path;
    b.setAttribute('role', 'tab');
    b.addEventListener('click', () => openFile(path));
    tabs.append(b);
  }
}
let lastChangedFile = null;
function refreshCode() {
  if ($('code').hidden || !codePath) return;
  openFile(lastChangedFile ?? codePath, { select: 'diff' });
}
$('source').addEventListener('input', () => {
  clearTimeout(codeTimer);
  codeTimer = setTimeout(async () => {
    codeTimer = null;
    const text = $('source').value;
    if (text === codeText) return;
    codeText = text;
    await act('/_prism/edit', { op: 'file', path: codePath, text }, 'code');
  }, 450);
});

// ---- messages from the page -----------------------------------------------------------------------------------------
addEventListener('message', async (event) => {
  if (event.source !== frame.contentWindow || event.origin !== pageOrigin) return;
  const m = checked('toEditor', event.data);
  if (!m) return;
  if (m.type === 'ready') {
    if (previewing) return;
    if (on) {
      toPage('mode', { on: true });
      if (overlay.size) showOverlay();
    }
  } else if (m.type === 'select') {
    const first = picked?.selector !== m.selector;
    picked = m;
    $('hint').hidden = true;
    panel.hidden = false;
    if (pendingShown) {
      timings.push({ what: pendingShown.what, kind: 'shown', ms: Math.round(performance.now() - pendingShown.t0) });
      pendingShown = null;
    }
    if (first) {
      $('heard').textContent = '';
      $('heard').classList.remove('bad');
    }
    renderPanel();
    if (!$('code').hidden && m.drawn === 'page') lastChangedFile = null;
  } else if (m.type === 'deselect') {
    closePanel();
  } else if (m.type === 'text') {
    const t0 = performance.now();
    lastChangedFile = 'index.html';
    await act('/_prism/edit', { op: 'text', index: m.index, text: m.text, label: picked?.label ?? 'Text' }, 'text');
    timings.push({ what: 'text', kind: 'sealed-request', ms: Math.round(performance.now() - t0) });
  } else if (m.type === 'key') {
    if (m.key === 'Escape') setMode(false);
    else if (m.mod && (m.key === 'y' || (m.key === 'z' && m.shift))) redo();
    else if (m.mod && m.key === 'z') undo();
  }
});

// ---- the events of the server ------------------------------------------------------------------------------------------
function listen() {
  const events = new EventSource('/_prism/events');
  events.addEventListener('message', (event) => {
    let e;
    try {
      e = JSON.parse(event.data);
    } catch {
      return;
    }
    if (e.type === 'sealed') {
      const v = state.versions.find((x) => x.n === e.n);
      if (v) {
        v.address = e.address;
        v.sealMs = e.ms;
      }
      if (e.n === state.head) say(e.address ? `Saved · v${e.n} · ${short(e.address)} · sealed in ${e.ms} ms` : `Saved · v${e.n} · not sealed: ${e.message}`, !e.address);
      timings.push({ what: `v${e.n}`, kind: 'sealed', ms: e.ms });
      refreshTools();
    } else if (e.type === 'changed') {
      if (e.by === 'disk') {
        applyStep(e.step);
        lastChangedFile = null;
        afterChange({ ...e, version: e.version });
      }
    } else if (e.type === 'state') {
      state.sealing = e.sealing;
      if (e.sealing === 'ready') fetch('/_prism/state').then((r) => r.json()).then((s) => ((state.trust = s.trust), renderTrust()));
      if (e.message) say(e.message, e.sealing !== 'ready');
    } else if (e.type === 'problem') say(e.message, true);
  });
}

// ---- wiring ----------------------------------------------------------------------------------------------------------------
$('edit').addEventListener('click', () => setMode(!on));
$('undo').addEventListener('click', undo);
$('redo').addEventListener('click', redo);
$('closePanel').addEventListener('click', () => {
  closePanel();
  toPage('mode', { on: true });
});
$('ask').addEventListener('submit', askWords);
for (const stepper of document.querySelectorAll('.stepper')) {
  for (const b of stepper.querySelectorAll('button')) b.addEventListener('click', () => step(stepper.dataset.prop, Number(b.dataset.dir)));
}
const toggleDrawer = (id, button) => {
  const d = $(id);
  d.hidden = !d.hidden;
  button.setAttribute('aria-expanded', String(!d.hidden));
  place();
  return !d.hidden;
};
$('openVersions').addEventListener('click', () => toggleDrawer('versions', $('openVersions')));
$('closeVersions').addEventListener('click', () => toggleDrawer('versions', $('openVersions')));
$('openCode').addEventListener('click', () => {
  if (toggleDrawer('code', $('openCode'))) openFile(codePath ?? (picked?.drawn === 'page' && picked.editable ? 'index.html' : state.stylesheet ?? 'index.html'));
});
$('closeCode').addEventListener('click', () => toggleDrawer('code', $('openCode')));
$('restore').addEventListener('click', () => previewing && restore(previewing.n));
$('leavePreview').addEventListener('click', leavePreview);
addEventListener('resize', place);
addEventListener('keydown', (event) => {
  const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;
  if (event.key === 'Escape') {
    if (!panel.hidden) closePanel();
    else if (on) setMode(false);
    return;
  }
  if (!on || typing) return;
  const mod = event.ctrlKey || event.metaKey;
  if (mod && (event.key === 'y' || ((event.key === 'z' || event.key === 'Z') && event.shiftKey))) {
    event.preventDefault();
    redo();
  } else if (mod && (event.key === 'z' || event.key === 'Z')) {
    event.preventDefault();
    undo();
  }
});

state = await (await fetch('/_prism/state')).json();
pageOrigin = new URL(state.page).origin;
document.title = `Edit ${state.name ?? 'your app'}`;
frame.src = state.page;
renderTabs();
refreshTools();
const head = state.versions.find((v) => v.n === state.head);
say(state.sealing === 'error' ? `Not sealing: ${state.message}` : head?.address ? `v${head.n} · ${short(head.address)}` : 'Getting ready…', state.sealing === 'error');
listen();
// `?edit` opens the editor in edit mode.
if (new URLSearchParams(location.search).has('edit')) frame.addEventListener('load', () => setMode(true), { once: true });
