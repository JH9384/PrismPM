// DK-51: every Prism app starts from one canonical template, UOR-Foundation/template, which this package carries and
// admits by BLAKE3 label, and a template/2 workspace is held to contract 2 by check: R3 by named theorems, R5 by
// registered refusals, and the universal policy by template.lock. Nothing here reaches the network or the kernel; the
// kernel's part is the standalone journeys (standalone.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { sha256HexSync } from '../src/sha256.mjs';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { kappa } from '../src/blake3.mjs';
import { appNames, canonicalTemplate, nameApp, writeTemplate } from '../src/journey/template.mjs';
import { runInit } from '../src/init-cli.mjs';
import { checkContract, checkRefusals, checkTheorems, conformanceDocument } from '../src/contract.mjs';

const BUNDLE = fileURLToPath(new URL('../templates/canonical/', import.meta.url));
const fresh = () => mkdtempSync(join(tmpdir(), 'prism-template-'));
const sink = () => {
  const chunks = [];
  return { write: (s) => chunks.push(String(s)), text: () => chunks.join('') };
};
const written = () => {
  const dir = fresh();
  writeTemplate(dir);
  return dir;
};
const edit = (dir, path, fn) => writeFileSync(join(dir, path), fn(readFileSync(join(dir, path), 'utf8')));
// The template's app registers no failure, so R5 is armed here as an app does: a failure row, its @rejects scenario.
const refusing = (dir, negative = 'APP-01') => {
  edit(dir, 'model/ids.toml', (s) => `${s}failure = "invalid request"\nnegative = "${negative}"\n`);
  edit(dir, 'features/suites/app.feature', (s) => s.replace('@APP-01 @build', '@APP-01 @build @rejects'));
  return dir;
};
const codes = (r) => r.diagnostics.map((d) => d.code);

test('the package carries the canonical template, every file by its BLAKE3 label, and the template by the label of its index', () => {
  const t = canonicalTemplate();
  assert.equal(t.repository, 'UOR-Foundation/template');
  assert.match(t.commit, /^[0-9a-f]{40}$/);
  assert.equal(t.label, kappa(new TextEncoder().encode(JSON.stringify(t.files))));
  for (const must of ['app/lexlean.toml', 'app/src/App.lex.tex', 'model/ids.toml', 'features/suites/app.feature', 'AGENTS.md', 'VERIFICATION.md', 'template-contract.json', 'template.lock', 'CONFORMANCE.md']) assert.ok(Object.hasOwn(t.files, must), must);
  for (const gone of ['prismpm.lock', '.devcontainer/devcontainer.json', '.github/workflows/bootstrap.yml', 'Cargo.toml', 'Justfile']) assert.ok(!Object.hasOwn(t.files, gone), `${gone} is not in the standalone frame`);
  for (const [path, label] of Object.entries(t.files)) assert.equal(kappa(new Uint8Array(readFileSync(join(BUNDLE, 'objects', label.slice('blake3:'.length))))), label, path);
});

test('writeTemplate writes every file byte for byte, keeps a file that has its bytes, and refuses other bytes before writing anything', () => {
  const t = canonicalTemplate();
  const dir = fresh();
  writeFileSync(join(dir, 'AGENTS.md'), readFileSync(join(BUNDLE, 'objects', t.files['AGENTS.md'].slice(7))));
  const made = writeTemplate(dir);
  assert.deepEqual([made.kept, made.written.length, made.label], [['AGENTS.md'], Object.keys(t.files).length - 1, t.label]);
  for (const [path, label] of Object.entries(t.files)) assert.equal(kappa(new Uint8Array(readFileSync(join(dir, ...path.split('/'))))), label, path);
  const other = fresh();
  writeFileSync(join(other, 'README.md'), '# my own readme\n');
  assert.throws(() => writeTemplate(other), (e) => e.code === 'template.exists' && /README\.md/.test(e.message));
  assert.deepEqual(readdirSync(other), ['README.md'], 'nothing was written');
  assert.equal(writeTemplate(other, { force: true }).written.includes('README.md'), true);
});

test('a bundle whose bytes are altered writes nothing', () => {
  const bundle = fresh();
  cpSync(BUNDLE, bundle, { recursive: true });
  const t = canonicalTemplate();
  writeFileSync(join(bundle, 'objects', t.files['AGENTS.md'].slice(7)), 'altered\n');
  const dir = fresh();
  assert.throws(() => writeTemplate(dir, { bundle }), (e) => e.code === 'template.altered' && /AGENTS\.md/.test(e.message));
  assert.deepEqual(readdirSync(dir), [], 'nothing was written');
  edit(bundle, 'index.json', (s) => s.replace('"AGENTS.md"', '"AGENTS2.md"'));
  assert.throws(() => canonicalTemplate({ bundle }), (e) => e.code === 'template.altered');
});

test('init writes the canonical template with no choice of another, names the app, and refuses --template', async () => {
  const dir = join(fresh(), 'my-app');
  const out = sink();
  assert.equal(await runInit([dir, '--no-skill'], { out, err: sink() }), 0);
  assert.match(out.text(), /the canonical template/);
  assert.match(readFileSync(join(dir, 'prism.toml'), 'utf8'), /^name = "my-app"$/m);
  assert.match(readFileSync(join(dir, 'prism.toml'), 'utf8'), /^source = "app\/src"$/m);
  assert.ok(existsSync(join(dir, 'app', 'src', 'App.lex.tex')));
  assert.match(out.text(), /module PrismMyApp/);
  assert.match(out.text(), /my-app\.holo/);
  const err = sink();
  assert.equal(await runInit([fresh(), '--template', 'rule-app'], { out: sink(), err }), 64);
  assert.match(err.text(), /no longer takes --template/);
  const again = sink();
  assert.equal(await runInit([dir, '--no-skill'], { out: again, err: sink() }), 0, 'a folder that holds a model keeps it');
  assert.match(again.text(), /left as it is/);
});

test('init <name> writes the template\'s app under that name, and its lock records the renamed files', async () => {
  assert.deepEqual(appNames('my-app'), { name: 'my-app', module: 'PrismMyApp', crate: 'prism-my-app' });
  const dir = join(fresh(), 'demo');
  assert.equal(await runInit([dir, '--no-skill'], { out: sink(), err: sink() }), 0);
  const read = (path) => readFileSync(join(dir, ...path.split('/')), 'utf8');
  assert.match(read('app/lexlean.toml'), /^name = "prism-demo"\nlanguage = "1\.2"\nmodule_prefix = "PrismDemo"$/m);
  assert.match(read('app/lakefile.toml'), /^name = "PrismDemo"$/m);
  assert.match(read('app/lake-manifest.json'), /"name":"PrismDemo"/);
  assert.match(read('app/prismpm.toml'), /^project = "PrismDemo"$/m);
  const model = read('app/src/App.lex.tex');
  for (const want of ['name := "demo"', 'cargoName := "prism-demo"', 'entryRoot := "PrismDemo.App.dispatch"', 'title := "demo"']) assert.ok(model.includes(want), want);
  for (const path of ['app/lexlean.toml', 'app/lakefile.toml', 'app/lake-manifest.json', 'app/prismpm.toml', 'app/src/App.lex.tex']) assert.doesNotMatch(read(path), /PrismTemplate|prism-template|"template"/, path);
  const lock = read('app/lexlean.lock');
  const sha = (path) => sha256HexSync(readFileSync(join(dir, 'app', path)));
  assert.ok(lock.includes(`project_config_sha256 = "${sha('lexlean.toml')}"`));
  for (const file of ['lake-manifest.json', 'lakefile.toml', 'lean-toolchain']) assert.ok(lock.includes(`path = "${file}"\nsha256 = "${sha(file)}"`), file);
  // Every universal policy file is the template's own bytes: the name is project content.
  const t = canonicalTemplate();
  for (const path of ['AGENTS.md', 'VERIFICATION.md', 'template-contract.json', 'template.lock']) assert.equal(kappa(new Uint8Array(readFileSync(join(dir, path)))), t.files[path], path);
  assert.deepEqual(checkContract(dir).diagnostics, []);
});

test('a template whose app is not named template where its contract says is refused before anything is written', () => {
  const t = canonicalTemplate();
  const files = new Map(Object.entries(t.files).map(([path, label]) => [path, new Uint8Array(readFileSync(join(BUNDLE, 'objects', label.slice(7))))]));
  assert.equal(new TextDecoder().decode(nameApp(files, 'template').get('app/lexlean.lock')), new TextDecoder().decode(files.get('app/lexlean.lock')), 'the template\'s own name changes nothing');
  const renamed = new Map(files);
  renamed.set('app/lakefile.toml', new TextEncoder().encode('name = "Other"\n'));
  renamed.set('app/lexlean.toml', new TextEncoder().encode('name = "other"\n'));
  renamed.set('app/prismpm.toml', new TextEncoder().encode(''));
  renamed.set('app/lake-manifest.json', new TextEncoder().encode('{}'));
  renamed.set('app/src/App.lex.tex', new TextEncoder().encode(''));
  assert.throws(() => nameApp(renamed, 'demo'), (e) => e.code === 'template.altered' && /PrismTemplate/.test(e.message));
  const gone = new Map(files);
  gone.delete('app/src/App.lex.tex');
  assert.throws(() => nameApp(gone, 'demo'), (e) => e.code === 'template.altered' && /App\.lex\.tex/.test(e.message));
});

test('the template keeps contract 2 as it is written, and its CONFORMANCE.md is its register\'s generation', () => {
  const dir = written();
  const r = checkContract(dir);
  assert.deepEqual([r.applies, r.summary.spec, r.summary.idsRegistered, r.summary.contractViolations], [true, 'template/2', 1, 0], JSON.stringify(r.diagnostics));
  assert.equal(readFileSync(join(dir, 'CONFORMANCE.md'), 'utf8'), conformanceDocument(dir));
});

test('contract 2 refuses each planted defect of R1, R2, R3, R5 and the universal policy with its own code', () => {
  const planted = [
    ['contract.conformance', (d) => edit(d, 'CONFORMANCE.md', (s) => `${s}\nAn edit by hand.\n`)],
    ['contract.level', (d) => edit(d, 'model/ids.toml', (s) => s.replace('id = "APP-01"\nlevel = "build"', 'id = "APP-01"\nlevel = "built"'))],
    ['contract.untested', (d) => edit(d, 'model/ids.toml', (s) => s.replace('theorems = ["App.answers_with_the_request"]\n', ''))],
    ['contract.unregistered', (d) => edit(d, 'features/suites/app.feature', (s) => s.replace('@APP-01 @build', '@APP-09 @build'))],
    ['contract.rejects-scenario', (d) => edit(refusing(d), 'features/suites/app.feature', (s) => s.replace('@APP-01 @build @rejects', '@APP-01 @build'))],
    ['contract.negative', (d) => refusing(d, 'APP-09')],
    ['contract.policy-drift', (d) => edit(d, 'AGENTS.md', (s) => `${s}\nAn edit.\n`)],
    ['contract.spec', (d) => edit(d, 'model/ids.toml', (s) => s.replace('spec = "template/2"', 'spec = "template/3"'))],
  ];
  for (const [code, apply] of planted) {
    const dir = written();
    apply(dir);
    const r = checkContract(dir);
    assert.ok(codes(r).includes(code), `${code}: ${JSON.stringify(codes(r))}`);
    assert.equal(r.summary.contractViolations, r.diagnostics.length);
  }
});

test('a universal policy file a checkout rewrote to CRLF is refused, and the refusal says it is the line endings', () => {
  const dir = written();
  writeFileSync(join(dir, 'AGENTS.md'), readFileSync(join(dir, 'AGENTS.md'), 'utf8').replace(/\n/g, '\r\n'));
  const drift = checkContract(dir).diagnostics.filter((d) => d.code === 'contract.policy-drift');
  assert.equal(drift.length, 1);
  assert.match(drift[0].message, /AGENTS\.md has CRLF line endings, and template\.lock binds its LF bytes/);
  assert.equal(readFileSync(join(dir, '.gitattributes'), 'utf8').trim().split('\n').at(-1), '* -text', 'the template keeps every file as committed');
});

test('R6: an authority\'s committed artifact is recomputed, a file by its bytes and a directory by its manifest', () => {
  const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
  const dir = written();
  const authority = (artifact, checksum) => edit(dir, 'model/authorities.toml', (s) => s.replace(/\nauthority = \[\]\n?$/, '\n') + `\n[[authority]]\nid = "AU-01"\ncitation = "A cited corpus."\nartifact = "${artifact}"\nchecksum = "${checksum}"\nrealized_by = []\n`);
  const artifactCodes = () => checkContract(dir).diagnostics.filter((d) => d.code === 'contract.artifact').map((d) => d.message);
  // The corpus the template's contract-1 checker was tested on: three files, one in a folder.
  mkdirSync(join(dir, 'data', 'corpus', 'sub'), { recursive: true });
  const corpus = [['a.json', '[]'], ['n_b.json', '[1,'], ['sub/c.json', '{}']];
  for (const [path, text] of corpus) writeFileSync(join(dir, 'data', 'corpus', ...path.split('/')), text);
  const manifest = corpus.map(([path, text]) => `${sha(text)}  ${path}\n`).join('');
  authority('data/corpus', sha(manifest));
  assert.deepEqual(artifactCodes(), [], 'the directory gives the checksum its row records');
  writeFileSync(join(dir, 'data', 'corpus', 'n_b.json'), '[1,]');
  assert.match(artifactCodes()[0] ?? '', /records the checksum .* and its committed bytes give/);
  writeFileSync(join(dir, 'data', 'corpus', 'n_b.json'), '[1,');
  assert.deepEqual(artifactCodes(), [], 'restored');
  // A file artifact, and a row whose checksum is not one.
  const file = written();
  writeFileSync(join(file, 'standard.txt'), 'The text of a standard.\n');
  edit(file, 'model/authorities.toml', (s) => s.replace(/\nauthority = \[\]\n?$/, '\n') + `\n[[authority]]\nid = "AU-01"\ncitation = "A standard."\nartifact = "standard.txt"\nchecksum = "${sha('The text of a standard.\n')}"\nrealized_by = []\n`);
  assert.deepEqual(checkContract(file).diagnostics.filter((d) => d.code === 'contract.artifact'), []);
  edit(file, 'model/authorities.toml', (s) => s.replace(/checksum = "[0-9a-f]{64}"/, 'checksum = "sha256:abc"'));
  assert.match(checkContract(file).diagnostics.find((d) => d.code === 'contract.artifact')?.message ?? '', /is not a SHA-256 of 64 lowercase hex digits/);
  edit(file, 'model/authorities.toml', (s) => s.replace('artifact = "standard.txt"', 'artifact = "missing.txt"'));
  assert.match(checkContract(file).diagnostics.find((d) => d.code === 'contract.artifact')?.message ?? '', /is not committed/);
});

test('R3: a named theorem the model does not state, or the kernel did not prove, is refused', () => {
  const dir = written();
  const proved = (status = 'proved') => new Map([['App.answers_with_the_request', { theorem: 'answers_with_the_request', status }]]);
  assert.deepEqual(codes(checkTheorems(dir, proved())), []);
  assert.deepEqual(codes(checkTheorems(dir, proved('not proved: no proof found'))), ['contract.theorem-unproved']);
  assert.deepEqual(codes(checkTheorems(dir, new Map())), ['contract.theorem-unstated']);
  assert.deepEqual(codes(checkTheorems(dir, new Map([['answers_with_the_request', { status: 'proved' }]]))), ['contract.theorem-unstated'], 'a short name is not a qualified one');
});

test('R5: a registered failure needs a vector whose response is exactly its refusal', () => {
  const dir = refusing(written());
  const bytes = (s) => new TextEncoder().encode(s);
  assert.deepEqual(codes(checkRefusals(dir, [{ request: bytes(''), response: bytes('invalid request') }])), []);
  assert.deepEqual(codes(checkRefusals(dir, [{ request: bytes(''), response: bytes('invalid request.') }, { request: bytes('x'), response: bytes('x') }])), ['contract.refusal-unreplayed']);
  assert.deepEqual(codes(checkRefusals(dir, [])), ['contract.refusal-unreplayed']);
});

test('a template/1 register keeps contract 1: a test named for each ID, and nothing of contract 2 is asked', () => {
  const dir = written();
  edit(dir, 'model/ids.toml', (s) => s.replace('spec = "template/2"', 'spec = "template/1"'));
  const r = checkContract(dir);
  assert.ok(codes(r).includes('contract.untested'), 'no test is named for APP-01');
  for (const code of ['contract.policy-drift', 'contract.rejects-scenario', 'contract.negative']) assert.ok(!codes(r).includes(code), code);
  assert.deepEqual(codes(checkTheorems(dir, new Map())), [], 'checkTheorems asks nothing of contract 1');
});
