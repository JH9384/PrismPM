// DK-53: an app changed on screen (src/edit/). The editor maps what is picked on the page to the page's own files,
// writes only those files, keeps every change as a content-addressed version and seals it into the holo a build
// writes; the page and the editor run on two origins and pass only the messages of protocol.mjs; and the editor
// never reaches the holo: a holo built with the editor or without it is the same bytes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { kappa } from '../src/blake3.mjs';
import { appViewBundle } from '../src/journey/app-view.mjs';
import { EDITS_START, checkDeclaration, pageElements, plainText, replaceText, rootTokens, setDeclaration, stylesheetOf } from '../src/edit/source.mjs';
import { checked, message } from '../src/edit/protocol.mjs';
import { readWords, stepToken } from '../src/edit/words.mjs';
import { pageLabel, readPage, versionStore, writePage } from '../src/edit/store.mjs';
import { AGENT_TAG, pageMap, startEditor, stepBetween, withAgent } from '../src/edit/server.mjs';
import { createSealer } from '../src/edit/seal.mjs';
import { EDIT_SCRIPT_ID, editAgent, editScriptTag, withEditAgent } from '../src/edit/embed.mjs';

const enc = new TextEncoder();
const dec = new TextDecoder();
const refusedWith = (code) => (error) => error.code === code;
const HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Chess</title>
  <link rel="stylesheet" href="style.css">
  <script type="module" src="app.js"></script>
</head>
<body>
  <header class="bar"><h1 id="title">Chess</h1><span class="chip">Rules proved by Lean</span></header>
  <main id="board"><!-- drawn by app.js --></main>
  <p class="note">Tom &amp; Jerry</p>
  <button id="new" class="primary">New game</button>
</body>
</html>
`;
const CSS = `:root {
  --bg: #151312;
  --fg: #f6f5f4;
  --good: #3fb77f;
  --bad: #ff6467;
  --radius: .875rem;
}
h1 { font-size: 18px; }
`;
const page = () => new Map([['index.html', enc.encode(HTML)], ['style.css', enc.encode(CSS)], ['app.js', enc.encode("import { invoke } from './prism.js';\n")]]);
const VIEW = { title: 'T', heading: 'H', inputLabel: 'I', submitLabel: 'S', outputLabel: 'O', inputError: 'E', responseError: 'R' };
const LIMITS = { requestMaximum: 64, responseMaximum: 128 };
const viewBytes = (files) => appViewBundle(VIEW, LIMITS, new Map([...files].map(([p, b]) => [`view/${p}`, b]))).bytes;

function project(files = page()) {
  const dir = mkdtempSync(join(tmpdir(), 'prism-edit-'));
  for (const [path, bytes] of files) {
    mkdirSync(dirname(join(dir, 'view', path)), { recursive: true });
    writeFileSync(join(dir, 'view', path), bytes);
  }
  return dir;
}

test('the page is read as the browser builds it: elements in order, each with its own plain text in the file', () => {
  const els = pageElements(HTML);
  const tags = els.map((e) => e.tag);
  assert.deepEqual(tags, ['html', 'head', 'meta', 'title', 'link', 'script', 'body', 'header', 'h1', 'span', 'main', 'p', 'button']);
  const h1 = els[tags.indexOf('h1')];
  assert.equal(HTML.slice(h1.text.start, h1.text.end), 'Chess');
  assert.equal(h1.id, 'title');
  assert.equal(els[tags.indexOf('title')].text, null, 'a raw-text element is not edited in place');
  assert.equal(els[tags.indexOf('main')].text, null, 'an element that holds a comment or other markup is not edited in place');
  assert.equal(plainText(HTML.slice(els[tags.indexOf('p')].text.start, els[tags.indexOf('p')].text.end)), 'Tom & Jerry');
  assert.equal(stylesheetOf(HTML), 'style.css');
  assert.equal(stylesheetOf('<link rel="stylesheet" href="https://cdn.example/x.css">'), null, 'a stylesheet from elsewhere is not the page\'s own');
  assert.equal(stylesheetOf('<link rel="stylesheet" href="../x.css">'), null);
  assert.deepEqual(rootTokens(CSS).map((t) => t.name), ['--bg', '--fg', '--good', '--bad', '--radius']);
});

test('a text edit changes that element\'s text and no other byte; one the file does not hold as plain text is refused', () => {
  const index = pageElements(HTML).findIndex((e) => e.tag === 'h1');
  const changed = replaceText(HTML, index, 'Chess <live>');
  assert.equal(changed, HTML.replace('>Chess</h1>', '>Chess &lt;live&gt;</h1>'));
  assert.equal(pageElements(changed).length, pageElements(HTML).length);
  assert.equal(replaceText(changed, index, 'Chess'), HTML, 'changing it back gives the file back byte for byte');
  const main = pageElements(HTML).findIndex((e) => e.tag === 'main');
  assert.throws(() => replaceText(HTML, main, 'x'), refusedWith('edit.source'));
  assert.throws(() => replaceText(HTML, index, '   '), refusedWith('edit.source'));
  assert.throws(() => replaceText(HTML, 999, 'x'), refusedWith('edit.source'));
});

test('a style edit is one rule per selector in one block at the end of the stylesheet, each value a token; taking every change away gives the file back', () => {
  let css = setDeclaration(CSS, '#new', 'background-color', 'var(--good)');
  css = setDeclaration(css, '#new', 'font-size', 'var(--text-lg)');
  css = setDeclaration(css, 'header.bar > h1', 'border-radius', 'var(--radius)');
  assert.ok(css.startsWith(CSS), 'every byte before the block is kept');
  assert.equal(setDeclaration(CSS, '#new', 'font-size', 'var(--text-lg)', { catalogue: true }).slice(CSS.length), `\n${EDITS_START}\n#new { font-size: var(--text-lg); }\n`, "a page that loads the design system's prism.css declares no token of its own");
  assert.equal(css.slice(CSS.length), `\n${EDITS_START}\n:root { --text-lg: 1.125rem; }\n#new { background-color: var(--good); font-size: var(--text-lg); }\nheader.bar > h1 { border-radius: var(--radius); }\n`);
  assert.ok(!css.includes('--radius: .875rem; }\n#'), "a token the page defines keeps the page's own value");
  let back = setDeclaration(css, '#new', 'background-color', null);
  back = setDeclaration(back, '#new', 'font-size', null);
  back = setDeclaration(back, 'header.bar > h1', 'border-radius', null);
  assert.equal(back, CSS);
  for (const [selector, prop, value] of [['#new', 'background-color', 'red'], ['#new', 'color', 'var(--x); }body{color:red'], ['#new', 'position', 'var(--x)'], ['#new{}*', 'color', 'var(--x)'], ['#new', 'font-weight', '950']]) {
    assert.throws(() => checkDeclaration(selector, prop, value), refusedWith('edit.refused'), `${selector} ${prop} ${value}`);
  }
});

test('the messages between the page and the editor are a closed set: an unknown type or field, a wrong value or an oversize one is dropped', () => {
  const select = message('select', { index: 3, tag: 'h1', label: 'Heading', selector: '#title', count: 1, text: 'Chess', editable: true, drawn: 'page', rect: { x: 1, y: 2, w: 3, h: 4 }, styles: { 'font-size': '18px' } });
  assert.deepEqual(checked('toEditor', select), select);
  assert.equal(checked('toPage', select), null, 'a message is only good in its own direction');
  assert.equal(checked('toEditor', { ...select, extra: 1 }), null);
  assert.equal(checked('toEditor', { ...select, prism: 'edit/2' }), null);
  assert.equal(checked('toEditor', { ...select, rect: { x: 'a', y: 0, w: 0, h: 0 } }), null);
  assert.equal(checked('toEditor', { ...select, text: 'x'.repeat(20000) }), null);
  assert.deepEqual(checked('toPage', message('reload', { path: 'style.css' })), message('reload', { path: 'style.css' }));
  for (const path of ['../secret', '/etc/passwd', 'a\\b', 'https://x/y.css']) assert.equal(checked('toPage', message('reload', { path })), null, path);
  assert.equal(checked('toPage', message('eval', { code: '1' })), null);
  assert.equal(checked('toPage', null), null);
});

test('plain words become the edits the panel makes, scoped to the picked element; a word it does not know is named, never guessed', () => {
  const tokens = rootTokens(CSS);
  const context = { styles: { 'font-size': '15px', padding: '0px', 'border-radius': '0px', rem: '15px' }, editable: true, tokens, defined: new Map(tokens.map((t) => [t.name, t.value])) };
  const read = readWords('much bigger, bold and green', context);
  assert.deepEqual(read.edits, [
    { kind: 'style', prop: 'font-size', value: 'var(--text-xl)' },
    { kind: 'style', prop: 'font-weight', value: 'var(--weight-bold)' },
    { kind: 'style', prop: 'color', value: 'var(--good)' },
  ]);
  assert.deepEqual(read.unknown, []);
  assert.deepEqual(readWords('background bad', context).edits, [{ kind: 'style', prop: 'background-color', value: 'var(--bad)' }]);
  assert.deepEqual(readWords('say "Deal again"', context).edits, [{ kind: 'text', text: 'Deal again' }]);
  assert.match(readWords('say "x"', { ...context, editable: false }).refused, /script/);
  assert.deepEqual(readWords('sparkly unicorns', context), { edits: [], understood: [], unknown: ['sparkly', 'unicorns'] });
  assert.equal(stepToken('font-size', 15, 1, new Map(), 15), '--text-lg', "a step is from the page's own root size: 1rem is 15px on this page");
  assert.equal(stepToken('font-size', 48, 1), '--text-6xl');
  assert.equal(stepToken('font-size', 64, 1), null, 'the largest step of the catalogue is the end of the scale');
  assert.equal(stepToken('border-radius', 0, 1), '--radius-sm', "the radius scale is the catalogue's: none, sm, md, lg, xl, full");
});

test('every version is kept under BLAKE3 labels; undo, redo and going back move the page on disk; a kept file altered behind the store is refused', () => {
  const dir = project();
  try {
    const store = versionStore(dir);
    const v1 = store.open(readPage(dir));
    assert.equal(v1.page, pageLabel(page()));
    const changed = new Map(page());
    changed.set('style.css', enc.encode(setDeclaration(CSS, '#new', 'color', 'var(--good)')));
    writePage(dir, changed);
    const v2 = store.add(changed, { what: 'colour', by: 'screen' });
    assert.equal(store.add(changed, { what: 'same', by: 'screen' }).n, v2.n, 'the same page is not a new version');
    assert.equal(store.undo().n, v1.n);
    writePage(dir, store.files(v1.n));
    assert.equal(readFileSync(join(dir, 'view', 'style.css'), 'utf8'), CSS);
    assert.equal(store.redo().n, v2.n);
    assert.equal(versionStore(dir).open(store.files(v2.n)).n, v2.n, 'the record is read back as it was left');
    assert.throws(() => writePage(dir, new Map([...page(), ['prism.js', enc.encode('x')]])), refusedWith('page.reserved'));
    assert.throws(() => writePage(dir, new Map([['app.js', enc.encode('x')]])), refusedWith('page.entry'));
    const label = v2.files['style.css'].slice(7);
    writeFileSync(join(store.root, 'blobs', label.slice(0, 2), label.slice(2)), 'altered');
    assert.throws(() => store.files(v2.n), refusedWith('edit.store'));
    assert.ok(!readdirSync(join(dir, 'view')).some((name) => name.includes('prism-edit')), 'view/ never holds a file of the editor');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the running page takes a change in the smallest step: a stylesheet loaded again, a text set in place, or a reload', () => {
  const a = page();
  const css = new Map(a);
  css.set('style.css', enc.encode(`${CSS}p { color: red; }\n`));
  assert.deepEqual(stepBetween(a, css), { css: ['style.css'] });
  const index = pageElements(HTML).findIndex((e) => e.tag === 'button');
  const text = new Map(a);
  text.set('index.html', enc.encode(replaceText(HTML, index, 'Deal & go')));
  assert.deepEqual(stepBetween(a, text), { text: [{ index, text: 'Deal & go' }] });
  const shape = new Map(a);
  shape.set('index.html', enc.encode(HTML.replace('<p class="note">', '<p class="note" hidden>')));
  assert.deepEqual(stepBetween(a, shape), { reload: true });
  assert.deepEqual(stepBetween(a, a), { none: true });
});

function fakeSealer() {
  return { ready: Promise.resolve(), proved: () => ({ proved: 2, total: 2 }), stale: () => false, seal: async (files) => ({ address: kappa(viewBytes(files)), bytes: null, ms: 0 }) };
}
const fakeApp = { name: 'Chess', view: { files: new Map([['prism.js', enc.encode('export const invoke = async () => "ok";\n')]]) }, dispatch: async (bytes) => enc.encode(`answer:${dec.decode(bytes)}`) };

test('the editor serves the page with its agent on its own origin, takes edits only from its own page, and every edit is a sealed version', async () => {
  const dir = project();
  const editor = await startEditor({ dir, app: fakeApp, sealer: fakeSealer(), port: 0 });
  const origin = new URL(editor.editorUrl).origin;
  const post = (path, body, headers = { origin, 'content-type': 'application/json' }) => fetch(new URL(path, editor.editorUrl), { method: 'POST', headers, body: JSON.stringify(body) });
  try {
    assert.notEqual(new URL(editor.pageUrl).origin, origin, 'the page and the editor are two origins');
    const served = await fetch(editor.pageUrl);
    const html = await served.text();
    assert.equal(html, withAgent(HTML));
    assert.ok(html.includes(AGENT_TAG));
    assert.equal(readFileSync(join(dir, 'view', 'index.html'), 'utf8'), HTML, 'the agent is added as the page is served, never written');
    assert.match(served.headers.get('content-security-policy'), new RegExp(`connect-src 'self'.*frame-ancestors ${origin}$`));
    const agent = await (await fetch(new URL('/_prism/agent.mjs', editor.pageUrl))).text();
    assert.equal(agent, editAgent({ editor: origin, html: HTML }), 'the editor serves the agent every host adds');
    assert.equal(await (await fetch(new URL('/prism.js', editor.pageUrl))).text(), dec.decode(fakeApp.view.files.get('prism.js')));
    const intent = await fetch(new URL('/_hologram/intent', editor.pageUrl), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ version: 1, name: 'application.invoke', payload: 'e4' }) });
    assert.deepEqual((await intent.json()).outputs, ['answer:e4']);
    assert.equal((await fetch(new URL('/_prism/edit', editor.pageUrl), { method: 'POST' })).status, 405, 'the page server takes no edit');
    const otherHost = (url) => new Promise((done, fail) => request(url, { headers: { host: 'evil.example' } }, (res) => (res.resume(), done(res.statusCode))).on('error', fail).end());
    assert.equal(await otherHost(editor.editorUrl), 421, 'a request for another host is refused, so a rebound name reaches nothing');
    assert.equal(await otherHost(editor.pageUrl), 421);
    const editorHtml = await fetch(editor.editorUrl);
    assert.match(editorHtml.headers.get('content-security-policy'), /frame-ancestors 'none'/);

    const h1 = pageElements(HTML).findIndex((e) => e.tag === 'h1');
    assert.equal((await post('/_prism/edit', { op: 'text', index: h1, text: 'Live chess' }, { 'content-type': 'application/json' })).status, 403, 'an edit without the editor\'s origin is refused');
    assert.equal((await post('/_prism/edit', { op: 'text', index: h1, text: 'Live chess' }, { origin: 'http://evil.example', 'content-type': 'application/json' })).status, 403);
    const text = await (await post('/_prism/edit', { op: 'text', index: h1, text: 'Live chess' })).json();
    assert.deepEqual(text.step, { text: [{ index: h1, text: 'Live chess' }] });
    assert.ok(readFileSync(join(dir, 'view', 'index.html'), 'utf8').includes('<h1 id="title">Live chess</h1>'));
    const style = await (await post('/_prism/edit', { op: 'style', selector: '#new', prop: 'background-color', value: 'var(--good)' })).json();
    assert.deepEqual(style.step, { css: ['style.css'] });
    const unknown = await post('/_prism/edit', { op: 'style', selector: '#new', prop: 'color', value: 'var(--nowhere)' });
    assert.equal(unknown.status, 422);
    assert.equal((await unknown.json()).code, 'edit.refused');
    assert.equal((await post('/_prism/edit', { op: 'file', path: 'prism.js', text: 'x' })).status, 422, 'prism.js is the build\'s, never the editor\'s');
    assert.equal((await post('/_prism/edit', { op: 'file', path: '../escape.js', text: 'x' })).status, 422);
    await editor.settled();

    const state = await (await fetch(new URL('/_prism/state', editor.editorUrl))).json();
    assert.equal(state.versions.length, 3);
    for (const v of state.versions) assert.equal(v.address, kappa(viewBytes(editor.store.files(v.n))), `v${v.n} is sealed to its page`);
    await post('/_prism/undo', {});
    await post('/_prism/undo', {});
    assert.deepEqual(readPage(dir), page(), 'two undos give the page back byte for byte');
    const back = await (await post('/_prism/restore', { n: 3 })).json();
    assert.equal(back.version.n, 4);
    await editor.settled();
    assert.equal(editor.store.version(4).address, editor.store.version(3).address, 'the same page is the same address');
  } finally {
    await editor.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a change made in another editor is a version too, and the running page is told how to take it', async () => {
  const dir = project();
  const editor = await startEditor({ dir, app: fakeApp, sealer: fakeSealer(), port: 0 });
  try {
    const events = await fetch(new URL('/_prism/events', editor.editorUrl));
    const reader = events.body.getReader();
    writeFileSync(join(dir, 'view', 'style.css'), `${CSS}h1 { color: var(--bad); }\n`);
    let seen = '';
    const deadline = Date.now() + 5000;
    while (!seen.includes('"type":"changed"') && Date.now() < deadline) seen += dec.decode((await Promise.race([reader.read(), new Promise((r) => setTimeout(() => r({ value: new Uint8Array() }), 500))])).value ?? new Uint8Array());
    await reader.cancel();
    assert.match(seen, /"by":"disk"/);
    assert.match(seen, /"step":\{"css":\["style.css"\]\}/);
    assert.equal(editor.store.versions.at(-1).what, 'Changed in the code');
  } finally {
    await editor.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('an editor that cannot have its port leaves nothing running and nothing watched', async () => {
  const dir = project();
  const first = await startEditor({ dir, app: fakeApp, sealer: fakeSealer(), port: 0 });
  try {
    const taken = Number(new URL(first.editorUrl).port);
    await assert.rejects(startEditor({ dir, app: fakeApp, sealer: fakeSealer(), port: taken }), refusedWith('edit.port'));
  } finally {
    await first.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

// The editor's code is reached from no module of the build: walk every import of the modules a build runs.
test('nothing the build runs imports the editor', () => {
  const src = fileURLToPath(new URL('../src/', import.meta.url));
  const seen = new Set();
  const visit = (file) => {
    if (seen.has(file) || !existsSync(file)) return;
    seen.add(file);
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/(?:from\s+|import\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) visit(join(dirname(file), m[1]));
  };
  for (const entry of ['journey/engine.mjs', 'journey/build-core.mjs', 'journey/model-holo.mjs', 'journey/app-view.mjs', 'model-cli.mjs', 'index.mjs', 'browser.mjs']) visit(join(src, entry));
  assert.ok(seen.size > 20);
  const reached = [...seen].map((f) => f.slice(src.length).replaceAll('\\', '/'));
  assert.deepEqual(reached.filter((f) => f.startsWith('edit/') || f === 'edit-cli.mjs'), []);
});

const models = new URL('../../lean-prover/kernel-path/test/model/', import.meta.url);
const skip = !existsSync(fileURLToPath(new URL('loan-snapshot.json', models))) && 'no lean-prover package beside this one';

test('a holo built with the editor or without it is the same bytes, and a sealed version is the address build writes', { skip }, async () => {
  const { buildHolo } = await import('../src/journey/model-holo.mjs');
  const { EVALUATOR_GUEST } = await import('../src/journey/model-guest.mjs');
  const { projectFiles } = await import('../src/journey/lexlean-wasm.mjs');
  const snapshot = JSON.parse(readFileSync(new URL('loan-snapshot.json', models), 'utf8'));
  const evaluator = readFileSync(new URL(`../src/journey/${EVALUATOR_GUEST.file}`, import.meta.url));
  const dir = project();
  try {
    const without = await buildHolo(snapshot, { evaluator, page: projectFiles(dir) });
    const sealer = createSealer(dir, { inputs: { snapshot, snapshotBytes: null, proof: null, sources: null, evaluator } });
    const editor = await startEditor({ dir, app: fakeApp, sealer, port: 0 });
    const origin = new URL(editor.editorUrl).origin;
    const post = (path, body) => fetch(new URL(path, editor.editorUrl), { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
    try {
      await fetch(editor.pageUrl);
      await fetch(new URL('/_prism/agent.mjs', editor.pageUrl));
      const h1 = pageElements(HTML).findIndex((e) => e.tag === 'h1');
      await post('/_prism/edit', { op: 'text', index: h1, text: 'Live chess' });
      await editor.settled();
      const edited = await buildHolo(snapshot, { evaluator, page: projectFiles(dir) });
      assert.equal(editor.store.version(editor.store.head).address, edited.label, 'the sealed version has the address build writes for the same files');
      assert.notEqual(edited.label, without.label);
      await post('/_prism/undo', {});
      await editor.settled();
    } finally {
      await editor.close();
    }
    assert.ok(existsSync(join(dir, '.prism', 'edit', 'versions.json')), 'the editor kept its versions beside the build');
    const after = await buildHolo(snapshot, { evaluator, page: projectFiles(dir) });
    assert.equal(after.label, without.label);
    assert.deepEqual(after.bytes, without.bytes, 'a holo built after editing and undoing, with the editor\'s store beside it, is the holo built without the editor');
    const sealed = (await sealer.seal(readPage(dir))).bytes;
    assert.deepEqual(sealed, without.bytes, "the editor's seal of the page is build's holo, byte for byte");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('run, which has no editor, serves the page byte for byte: no agent, and the page policy as it was', async () => {
  const { serve, VIEW_CONTENT_SECURITY_POLICY } = await import('../src/node.mjs');
  const files = new Map([...page(), ['prism.js', fakeApp.view.files.get('prism.js')]]);
  const served = await serve({ view: { files, entry: 'index.html' }, dispatch: fakeApp.dispatch });
  try {
    const index = await fetch(served.url);
    assert.equal(index.headers.get('content-security-policy'), VIEW_CONTENT_SECURITY_POLICY);
    const body = new Uint8Array(await index.arrayBuffer());
    assert.deepEqual(body, files.get('index.html'));
    assert.ok(!dec.decode(body).includes(AGENT_TAG));
    assert.equal((await fetch(new URL('/_prism/agent.mjs', served.url))).status, 404, 'run serves no agent');
  } finally {
    await served.close();
  }
});

test('any host can carry the agent inline: one script that imports nothing, that page text cannot end early, added only to the page shown for editing', async () => {
  const { Script } = await import('node:vm');
  const hostile = HTML.replace('>Chess</h1>', '>Chess </script><script>alert(1)</script> <!-- \u2028</h1>');
  const source = editAgent({ editor: 'https://holospace.example', html: hostile });
  assert.doesNotThrow(() => new Script(source), 'the agent compiles on its own');
  assert.ok(!/^\s*(import|export)\b/m.test(source), 'the agent imports nothing, as a holospace View may not');
  assert.ok(!source.includes('</script'), 'no text of the page can close the agent\'s script');
  assert.ok(!source.includes('<!--'));
  const tag = editScriptTag({ editor: 'https://holospace.example', html: HTML });
  const shown = withEditAgent(HTML, tag);
  assert.equal(shown.replace(tag, ''), HTML, 'the page shown for editing is the page and one script, first in its head');
  assert.ok(shown.indexOf(EDIT_SCRIPT_ID) < shown.indexOf('src="app.js"'), "the agent runs before the page's own scripts");
  for (const editor of ['*', 'null', 'javascript:alert(1)', 'https://a.example/path', '']) assert.throws(() => editAgent({ editor, html: HTML }), TypeError, editor);
});
