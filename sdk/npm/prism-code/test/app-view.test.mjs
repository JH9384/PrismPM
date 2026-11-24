// DK-52: an app's own page (src/journey/app-view.mjs). The files under the model root's view/ are the holo's View,
// with prism.js beside them as the page's one way to the model; without them the holo keeps the generated text page,
// byte for byte. init writes a starter page, build refuses a page it cannot carry, and verify and run see a page that
// changed since the build. The page is served under a policy that keeps it on its own files and its own app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadArchive } from '../src/index.mjs';
import { VIEW_CONTENT_SECURITY_POLICY, serve } from '../src/node.mjs';
import { decodeHoloview } from '../src/view.mjs';
import { PAGE_CLIENT, PAGE_LIMITS, appViewBundle, pageClient, pageFiles, pageKind } from '../src/journey/app-view.mjs';
import { holoFromSnapshot } from '../src/journey/build-core.mjs';
import { EVALUATOR_GUEST } from '../src/journey/model-guest.mjs';
import { agreementKey, buildHolo } from '../src/journey/model-holo.mjs';
import { pageDigest } from '../src/journey/project.mjs';
import { textViewBundle } from '../src/journey/text-view.mjs';
import { writeStarterPage } from '../src/init-cli.mjs';

const enc = new TextEncoder();
const dec = new TextDecoder();
const models = new URL('../../lean-prover/kernel-path/test/model/', import.meta.url);
const skip = !existsSync(fileURLToPath(new URL('loan-snapshot.json', models))) && 'no lean-prover package beside this one';
const snapshot = () => JSON.parse(readFileSync(new URL('loan-snapshot.json', models), 'utf8'));
const evaluator = () => readFileSync(new URL(`../src/journey/${EVALUATOR_GUEST.file}`, import.meta.url));
const VIEW = { title: 'T', heading: 'H', inputLabel: 'I', submitLabel: 'S', outputLabel: 'O', inputError: 'E', responseError: 'R' };
const LIMITS = { requestMaximum: 64, responseMaximum: 128 };
const page = (entries) => new Map(Object.entries(entries).map(([path, text]) => [path, enc.encode(text)]));
const refusedWith = (code) => (error) => error.code === code;

test('a project without view/ has no page, and its holo keeps the generated text page byte for byte', () => {
  assert.equal(pageFiles(page({ '/src/App.lex.tex': 'x', 'lexlean.toml': 'y' })), null);
  const made = appViewBundle(VIEW, LIMITS, page({ '/src/App.lex.tex': 'x' }));
  assert.equal(made.kind, 'generated');
  assert.deepEqual(made.bytes, textViewBundle(VIEW, LIMITS));
  assert.equal(appViewBundle(VIEW, LIMITS, null).kind, 'generated');
});

test("the page is the files under view/, with or without a leading slash, and prism.js beside them", () => {
  const files = page({ '/view/index.html': '<h1>App</h1>', 'view/assets/app.js': 'x', '/src/App.lex.tex': 'm' });
  assert.deepEqual([...pageFiles(files).keys()].sort(), ['assets/app.js', 'index.html']);
  const made = appViewBundle(VIEW, LIMITS, files);
  assert.equal(made.kind, 'authored');
  const view = decodeHoloview(made.bytes);
  assert.equal(view.entry, 'index.html');
  assert.deepEqual([...view.files.keys()], ['assets/app.js', 'index.html', PAGE_CLIENT]);
  assert.equal(dec.decode(view.files.get('index.html')), '<h1>App</h1>');
  assert.equal(dec.decode(view.files.get(PAGE_CLIENT)), pageClient(LIMITS));
});

test('planted defects: a page without its entry, with its own prism.js, a path that is not portable, two that differ by case, or past the limits is refused by name', () => {
  assert.throws(() => pageFiles(page({ 'view/app.js': 'x' })), refusedWith('page.entry'));
  assert.throws(() => pageFiles(page({ 'view/index.html': '', 'view/prism.js': '' })), refusedWith('page.reserved'));
  for (const bad of ['view/../secret', 'view/a\\b.js', 'view/c:x', 'view/./a', 'view/a\u0001b']) {
    assert.throws(() => pageFiles(page({ 'view/index.html': '', [bad]: '' })), refusedWith('page.path'), bad);
  }
  assert.throws(() => pageFiles(page({ 'view/index.html': '', 'view/A.js': '', 'view/a.js': '' })), refusedWith('page.path'));
  const many = new Map([['view/index.html', new Uint8Array()]]);
  for (let i = 0; i < PAGE_LIMITS.files; i++) many.set(`view/f${i}`, new Uint8Array());
  assert.throws(() => pageFiles(many), refusedWith('page.bounds'));
});

test('which page a View is, is computed from its bytes: the generated page, or the app\'s own', () => {
  const document = { view: { title: 'T', heading: 'H', input_label: 'I', submit_label: 'S', output_label: 'O', input_error: 'E', response_error: 'R' }, request_maximum: 64, response_maximum: 128 };
  assert.equal(pageKind(textViewBundle(VIEW, LIMITS), document), 'generated');
  assert.equal(pageKind(appViewBundle(VIEW, LIMITS, page({ 'view/index.html': 'x' })).bytes, document), 'authored');
  assert.equal(pageKind(textViewBundle({ ...VIEW, title: 'Other' }, LIMITS), document), 'authored');
});

test("prism.js posts one application.invoke intent and answers its one output, within the model's bounds", async () => {
  const dir = mkdtempSync(join(tmpdir(), 'prism-page-'));
  const realFetch = globalThis.fetch;
  try {
    const file = join(dir, 'prism.mjs');
    writeFileSync(file, pageClient({ requestMaximum: 8, responseMaximum: 4 }));
    const sent = [];
    const answer = (body, ok = true) => async (url, init) => { sent.push({ url, body: JSON.parse(init.body) }); return { ok, status: ok ? 200 : 400, json: async () => body }; };
    globalThis.fetch = answer({ version: 1, outputs: ['ok'] });
    const { invoke, prism } = await import(`file://${file.replaceAll('\\', '/')}`);
    assert.equal(await invoke('move 1'), 'ok');
    assert.deepEqual(sent[0], { url: '/_hologram/intent', body: { version: 1, name: 'application.invoke', payload: 'move 1' } });
    assert.equal(globalThis.prism, prism);
    await assert.rejects(invoke('nine byte'), RangeError);
    assert.equal(sent.length, 1, 'a request past the bound is never sent');
    globalThis.fetch = answer({ version: 1, outputs: ['too long'] });
    await assert.rejects(invoke('x'), /past its bound/);
    globalThis.fetch = answer({ version: 1, outputs: [] });
    await assert.rejects(invoke('x'), /no single output/);
    globalThis.fetch = answer({ version: 1, error: 'no' }, false);
    await assert.rejects(invoke('x'), /refused/);
  } finally {
    globalThis.fetch = realFetch;
    delete globalThis.prism;
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a holo built with the app's page carries it, answers its vectors, and is served under the page policy with prism.js reaching the model", { skip }, async () => {
  const files = page({ 'view/index.html': '<!doctype html><title>Loan</title><script type="module" src="app.js"></script>', 'view/app.js': "import { invoke } from './prism.js';" });
  const built = await buildHolo(snapshot(), { evaluator: evaluator(), page: files });
  assert.equal(built.page, 'authored');
  const app = await loadArchive(built.bytes, {});
  assert.equal(app.identities.verified, true);
  const acceptance = await app.acceptance();
  assert.equal(acceptance.failed.length, 0);
  assert.deepEqual([...app.view.files.keys()], ['app.js', 'index.html', PAGE_CLIENT]);
  const plain = await buildHolo(snapshot(), { evaluator: evaluator() });
  assert.equal(plain.page, 'generated');
  assert.notEqual(plain.label, built.label);
  const served = await serve(app);
  try {
    const index = await fetch(served.url);
    assert.equal(index.headers.get('content-security-policy'), VIEW_CONTENT_SECURITY_POLICY);
    assert.match(VIEW_CONTENT_SECURITY_POLICY, /connect-src 'self'/);
    assert.match(VIEW_CONTENT_SECURITY_POLICY, /script-src 'self';/);
    const client = await fetch(new URL(PAGE_CLIENT, served.url));
    assert.match(client.headers.get('content-type'), /javascript/);
    const vector = app.vectors[0];
    const intent = await fetch(new URL('/_hologram/intent', served.url), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ version: 1, name: 'application.invoke', payload: dec.decode(vector.request) }) });
    assert.deepEqual((await intent.json()).outputs, [dec.decode(vector.response)]);
  } finally {
    await served.close();
  }
});

test('a rebuild of the same guest and model reuses their agreement and writes the same bytes; only a full agreement is reused', { skip }, async () => {
  const kept = new Map();
  const store = { get: (key) => kept.get(key) ?? null, set: (key, value) => kept.set(key, value) };
  const fresh = await buildHolo(snapshot(), { evaluator: evaluator(), agreement: store });
  assert.equal(fresh.compared.reused, false);
  assert.equal(kept.size, 1);
  const [key, value] = [...kept][0];
  assert.equal(key, agreementKey(fresh.guest, snapshot()));
  assert.ok(key.includes(snapshot().semantic_id));
  assert.deepEqual(value, { total: fresh.compared.total, agreed: fresh.compared.total });
  const edited = page({ 'view/index.html': 'edited' });
  const again = await buildHolo(snapshot(), { evaluator: evaluator(), agreement: store, page: edited });
  assert.equal(again.compared.reused, true);
  const compared = await buildHolo(snapshot(), { evaluator: evaluator(), page: edited });
  assert.deepEqual(again.bytes, compared.bytes, 'a reused agreement writes the bytes a fresh comparison does');
  for (const partial of [{ total: value.total, agreed: value.total - 1 }, { total: 0, agreed: 0 }, { total: 'x', agreed: 'x' }]) {
    const built = await buildHolo(snapshot(), { evaluator: evaluator(), agreement: { get: () => partial, set: () => {} } });
    assert.equal(built.compared.reused, false, JSON.stringify(partial));
  }
});

test('a page build refuses, as build-core reports it, with the page code and no holo', { skip }, async () => {
  const made = await holoFromSnapshot(snapshot(), { evaluator: evaluator(), page: page({ 'view/app.js': 'x' }) });
  assert.equal(made.ok, false);
  assert.equal(made.code, 'page.entry');
});

test("init's starter page is the same for every app, kept when the app has a page, and changes the page's identity when edited", () => {
  const dir = mkdtempSync(join(tmpdir(), 'prism-starter-'));
  const other = mkdtempSync(join(tmpdir(), 'prism-starter-other-'));
  try {
    assert.equal(pageDigest(dir), null);
    const written = writeStarterPage(dir);
    assert.deepEqual(written, ['view/app.js', 'view/index.html']);
    writeStarterPage(other);
    assert.equal(pageDigest(other), pageDigest(dir), 'the page ships in the holo, so the folder an app starts in must not change it');
    const html = readFileSync(join(dir, 'view', 'index.html'), 'utf8');
    assert.match(html, /<title>Prism app<\/title>/);
    assert.doesNotMatch(html, /https?:\/\//, 'the starter page loads nothing from outside the app');
    // A holospace inlines each file, so the page reaches the model through the global prism.js sets, never an import.
    assert.match(readFileSync(join(dir, 'view', 'app.js'), 'utf8'), /globalThis\.prism\b/);
    assert.match(html, /<link rel="stylesheet" href="prism\.css">/);
    const project = new Map(readdirSync(join(dir, 'view')).map((f) => [`view/${f}`, readFileSync(join(dir, 'view', f))]));
    assert.equal(pageFiles(project).size, 2);
    const before = pageDigest(dir);
    assert.match(before, /^blake3:[0-9a-f]{64}$/);
    assert.deepEqual(writeStarterPage(dir), [], 'a page already there is kept');
    writeFileSync(join(dir, 'view', 'own.css'), 'body{}');
    assert.notEqual(pageDigest(dir), before);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(other, { recursive: true, force: true });
  }
});
