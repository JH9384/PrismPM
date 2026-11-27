// The template workspace edited in the IDE: a file is saved back to the project on disk through `prism-code run`,
// only a text file the workspace carries and never a universal policy file; and the template contract the project is
// held to by `prism-code check` is judged in the browser, by the same rules, over the files the IDE holds.
import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { kappa } from '../src/blake3.mjs';
import { checkContract } from '../src/contract.mjs';
import { checkWorkspace } from '../src/contract-rules.mjs';
import { runInit } from '../src/init-cli.mjs';
import { SERVED_WORKSPACE_PATH, serve } from '../src/node.mjs';
import { templateWorkspace, workspaceOfHolo, writeTemplateFile } from '../src/template-workspace.mjs';

const quiet = { write() {} };
async function initialised(t) {
  const root = mkdtempSync(join(tmpdir(), 'prism-workspace-write-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  assert.equal(await runInit([root], { out: quiet, err: quiet, cwd: root }), 0);
  return root;
}
const held = (root) => { const w = templateWorkspace(root); return { files: Object.fromEntries(w.files.map((f) => [f.path, f.text])), skipped: w.skipped }; };
const codes = (diagnostics) => diagnostics.map((d) => d.code);

test('a template file is written back, and a path outside the template project, with .., or left out of the workspace is refused', async (t) => {
  const root = await initialised(t);
  const text = 'Feature: contract\n  An edit from the IDE.\n';
  assert.deepEqual(writeTemplateFile(root, 'features/suites/README.md', text), { path: 'features/suites/README.md', bytes: text.length, label: kappa(new TextEncoder().encode(text)) });
  assert.equal(readFileSync(join(root, 'features', 'suites', 'README.md'), 'utf8'), text);

  mkdirSync(join(root, 'node_modules', 'x'), { recursive: true });
  writeFileSync(join(root, 'node_modules', 'x', 'index.js'), 'kept\n');
  writeFileSync(join(root, 'app', 'session.json'), '{}\n');
  writeFileSync(join(root, 'docs', 'logo.bin'), Buffer.from([0xff, 0xfe, 0x00, 0x81]));
  const refused = [
    '../outside.md', 'features/../README.md', './README.md', '/README.md', 'C:/README.md', 'features\\suites\\README.md', '', 'features//README.md',
    'node_modules/x/index.js', '.git/config', '.claude/skills/prism/SKILL.md', 'prism.project', 'app/session.json',
    'docs/logo.bin', 'docs', 'no-such-file.md', 'app/.prism/build/app.holo',
  ];
  for (const path of refused) assert.throws(() => writeTemplateFile(root, path, 'x'), { code: 'workspace.write' }, path);
  assert.throws(() => writeTemplateFile(root, 'README.md', 42), { code: 'workspace.write' });
  assert.equal(readFileSync(join(root, 'node_modules', 'x', 'index.js'), 'utf8'), 'kept\n', 'nothing is written when refused');
  assert.equal(readFileSync(join(root, 'app', 'session.json'), 'utf8'), '{}\n');
});

test('a file template.lock binds as universal policy, and the lock itself, stay byte for byte as they are', async (t) => {
  const root = await initialised(t);
  const lock = JSON.parse(readFileSync(join(root, 'template.lock'), 'utf8'));
  assert.ok(lock.policy_files.length > 0);
  for (const path of ['template.lock', ...lock.policy_files.map((file) => file.path)]) {
    const before = readFileSync(join(root, ...path.split('/')));
    assert.throws(() => writeTemplateFile(root, path, 'an edit\n'), { code: 'workspace.policy' }, path);
    assert.deepEqual(readFileSync(join(root, ...path.split('/'))), before, `${path} is unchanged`);
  }
  // Another case of a policy file's name is refused too, as policy where the file system ignores case.
  assert.throws(() => writeTemplateFile(root, 'TEMPLATE.LOCK', 'x'), (error) => ['workspace.policy', 'workspace.write'].includes(error.code));
});

test('a file reached through a link out of the project is refused', async (t) => {
  const root = await initialised(t);
  const outside = mkdtempSync(join(tmpdir(), 'prism-outside-'));
  t.after(() => rmSync(outside, { recursive: true, force: true }));
  writeFileSync(join(outside, 'secret.md'), 'outside\n');
  try { symlinkSync(outside, join(root, 'docs', 'linked'), 'junction'); } catch { t.skip('this machine makes no links'); return; }
  assert.throws(() => writeTemplateFile(root, 'docs/linked/secret.md', 'x'), { code: 'workspace.write' });
  assert.equal(readFileSync(join(outside, 'secret.md'), 'utf8'), 'outside\n');
});

/** A request to the run server, with headers a test chooses (fetch sets Host and Origin itself). */
function post(url, body, headers) {
  return new Promise((done, failed) => {
    const asked = request(url, { method: 'POST', headers }, (answer) => {
      const chunks = [];
      answer.on('data', (chunk) => chunks.push(chunk));
      answer.on('end', () => { const text = Buffer.concat(chunks).toString('utf8'); done({ status: answer.statusCode, json: text ? JSON.parse(text) : null }); });
    });
    asked.on('error', failed);
    asked.end(body);
  });
}

test('run writes a file of the workspace from its own origin only, and refuses what writeTemplateFile refuses', async (t) => {
  const root = await initialised(t);
  const app = { view: { files: new Map(), entry: 'index.html' }, dispatch: async () => new Uint8Array() };
  const shell = { base: 'http://127.0.0.1:9/', dir: join(root, '.shell') };
  const project = workspaceOfHolo(join(root, 'app', '.prism', 'build', 'app.holo'));
  const served = await serve(app, { holo: new Uint8Array([1]), shell, workspace: project });
  const readOnly = await serve(app, { holo: new Uint8Array([1]), shell, workspace: project.read });
  t.after(async () => { await served.close(); await readOnly.close(); });
  const at = new URL(SERVED_WORKSPACE_PATH, served.url);
  const json = { 'content-type': 'application/json' };
  const body = (path, text) => JSON.stringify({ path, text });

  const written = await post(at, body('README.md', '# my app\n'), { ...json, origin: `http://${at.host}` });
  assert.equal(written.status, 200, JSON.stringify(written.json));
  assert.equal(written.json.written.path, 'README.md');
  assert.equal(readFileSync(join(root, 'README.md'), 'utf8'), '# my app\n');
  const read = await (await fetch(at)).json();
  assert.equal(read.files.find((file) => file.path === 'README.md').text, '# my app\n', 'the workspace served next is the file written');

  const policy = await post(at, body('AGENTS.md', 'x'), json);
  assert.deepEqual([policy.status, policy.json.code], [403, 'workspace.policy']);
  const outside = await post(at, body('../README.md', 'x'), json);
  assert.deepEqual([outside.status, outside.json.code], [403, 'workspace.write']);
  const foreign = await post(at, body('README.md', 'x'), { ...json, origin: 'https://elsewhere.test' });
  assert.deepEqual([foreign.status, foreign.json.code], [403, 'workspace.origin']);
  const renamed = await post(at, body('README.md', 'x'), { ...json, host: `rebound.test:${at.port}` });
  assert.deepEqual([renamed.status, renamed.json.code], [403, 'workspace.origin']);
  const crossSite = await post(at, body('README.md', 'x'), { ...json, 'sec-fetch-site': 'cross-site' });
  assert.deepEqual([crossSite.status, crossSite.json.code], [403, 'workspace.origin']);
  const form = await post(at, 'path=README.md&text=x', { 'content-type': 'application/x-www-form-urlencoded' });
  assert.deepEqual([form.status, form.json.code], [400, 'workspace.write']);
  assert.equal(readFileSync(join(root, 'README.md'), 'utf8'), '# my app\n', 'no refused write changed the file');
  assert.equal((await post(new URL(SERVED_WORKSPACE_PATH, readOnly.url), body('README.md', 'x'), json)).status, 405, 'a workspace given only to read is not written');
});

test('the template contract judged over the files the IDE holds is the one prism-code check judges on disk', async (t) => {
  const root = await initialised(t);
  const same = (label) => {
    const { files, skipped } = held(root);
    assert.deepEqual(codes(checkWorkspace(files, { skipped }).diagnostics), codes(checkContract(root).diagnostics), label);
  };
  same('as init wrote it');
  const { files, skipped } = held(root);
  const passing = checkWorkspace(files, { skipped });
  assert.deepEqual([passing.applies, passing.spec, passing.diagnostics.length], [true, 'template/2', 0], JSON.stringify(passing.diagnostics));
  assert.deepEqual(checkWorkspace({ 'README.md': '# not a template\n' }), { applies: false, spec: null, judged: { theorems: false, refusals: false }, diagnostics: [] });

  // Each edit is judged in memory as check judges it written to disk: R1, R2, R3, R5 and the universal policy. The
  // edits are made to whatever the template registers, its first ID and the suite that holds its scenario.
  const id = /^id = "([^"]+)"/m.exec(files['model/ids.toml'])[1];
  const suite = Object.keys(files).find((path) => path.startsWith('features/suites/') && path.endsWith('.feature') && files[path].includes(`@${id} `));
  assert.ok(suite, `a scenario of ${id}`);
  const row = (s, add) => s.replace(`id = "${id}"\n`, `id = "${id}"\n${add}`);
  const edits = [
    ['contract.conformance', 'CONFORMANCE.md', (s) => `${s}\nAn edit by hand.\n`],
    ['contract.level', 'model/ids.toml', (s) => s.replace(new RegExp(`(id = "${id}"\\n(?:[a-z_]+ = .*\\n)*?)level = "build"`), '$1level = "built"')],
    ['contract.unregistered', suite, (s) => s.replace(`@${id} `, '@ZZ-99 ')],
    ['contract.rejects-scenario', 'model/ids.toml', (s) => row(s, `failure = "refused"\nnegative = "${id}"\n`)],
    ['contract.policy-drift', 'AGENTS.md', (s) => `${s}\nAn edit.\n`],
  ];
  for (const [, path, change] of edits) assert.notEqual(change(files[path]), files[path], `the edit of ${path} changes it`);
  for (const [code, path, change] of edits) {
    const edited = { ...files, [path]: change(files[path]) };
    assert.ok(codes(checkWorkspace(edited, { skipped }).diagnostics).includes(code), `${code} in the browser`);
    const before = readFileSync(join(root, ...path.split('/')));
    writeFileSync(join(root, ...path.split('/')), edited[path]);
    same(`${code} on disk`);
    writeFileSync(join(root, ...path.split('/')), before);
  }
});

test('the browser judges the theorems and refusals the register names against what the kernel and the model said', async (t) => {
  const root = await initialised(t);
  const held_ = held(root);
  const { skipped } = held_;
  // A refusal of the template's first ID, registered and tagged as contract 2 asks, so R5 has a failure to judge.
  const id = /^id = "([^"]+)"/m.exec(held_.files['model/ids.toml'])[1];
  const suite = Object.keys(held_.files).find((path) => path.startsWith('features/suites/') && held_.files[path].includes(`@${id} `));
  const files = {
    ...held_.files,
    'model/ids.toml': held_.files['model/ids.toml'].replace(`id = "${id}"\n`, `id = "${id}"\nfailure = "refused"\nnegative = "${id}"\n`),
    [suite]: held_.files[suite].replace(`@${id} `, `@${id} @rejects `),
  };
  const ids = files['model/ids.toml'];
  const named = [...ids.matchAll(/theorems = \[([^\]]*)\]/g)].flatMap((m) => [...m[1].matchAll(/"([^"]+)"/g)].map((n) => n[1]));
  assert.ok(named.length > 0, 'the template names theorems');
  const judgedOnly = (verdict) => codes(verdict.diagnostics).filter((code) => code.startsWith('contract.theorem-') || code === 'contract.refusal-unreplayed');
  const proved = new Map(named.map((name) => [name, { status: 'proved' }]));
  const vectors = [{ request: new Uint8Array(), response: new TextEncoder().encode('refused') }];
  assert.deepEqual(judgedOnly(checkWorkspace(files, { skipped, proved, vectors })), []);
  assert.deepEqual(checkWorkspace(files, { skipped, proved, vectors }).judged, { theorems: true, refusals: true });
  assert.deepEqual(checkWorkspace(files, { skipped }).judged, { theorems: false, refusals: false });
  assert.deepEqual(judgedOnly(checkWorkspace(files, { skipped, proved: new Map(), vectors })), named.map(() => 'contract.theorem-unstated'));
  const unproved = new Map(named.map((name) => [name, { status: 'not proved' }]));
  assert.deepEqual(judgedOnly(checkWorkspace(files, { skipped, proved: unproved, vectors })), named.map(() => 'contract.theorem-unproved'));
  assert.deepEqual(judgedOnly(checkWorkspace(files, { skipped, proved, vectors: [] })), ['contract.refusal-unreplayed']);
  // As init wrote it, with every theorem proved, the whole contract holds.
  assert.deepEqual(checkWorkspace(held_.files, { skipped, proved, vectors: [] }).diagnostics, []);
});

test('the contract rules load where no built-in can: they import only modules that import none', () => {
  const seen = new Set();
  const visit = (url) => {
    if (seen.has(url.href)) return;
    seen.add(url.href);
    const text = readFileSync(url, 'utf8');
    for (const [, specifier] of text.matchAll(/^\s*(?:import|export)\s[^;'"]*?from\s*['"]([^'"]+)['"]/gm)) {
      assert.ok(specifier.startsWith('./') || specifier.startsWith('../'), `${url.pathname} imports ${specifier}`);
      visit(new URL(specifier, url));
    }
  };
  visit(new URL('../src/contract-rules.mjs', import.meta.url));
  assert.ok(seen.size >= 4);
});

test('a new text file is made inside the model\'s folder only, its folders with it, and never as policy, skipped or past a link', async (t) => {
  const root = await initialised(t);
  const module = '\begin{lexlean}{Extra}\n\end{lexlean}\n';
  assert.deepEqual(writeTemplateFile(root, 'app/src/Extra.lex.tex', module), { path: 'app/src/Extra.lex.tex', bytes: module.length, label: kappa(new TextEncoder().encode(module)) });
  assert.equal(readFileSync(join(root, 'app', 'src', 'Extra.lex.tex'), 'utf8'), module);
  writeTemplateFile(root, 'app/view/parts/card.css', '.card {}\n');
  assert.equal(readFileSync(join(root, 'app', 'view', 'parts', 'card.css'), 'utf8'), '.card {}\n', 'the folders it needs are made');
  assert.ok(held(root).files['app/src/Extra.lex.tex'], 'the workspace shows the new file');
  // Outside the model's folder, in a folder left out of the workspace, or with a file where a folder is needed: refused.
  for (const path of ['NEW.md', 'features/suites/new.feature', 'app/.prism/x.txt', 'app/src/Extra.lex.tex/inner.txt']) {
    assert.throws(() => writeTemplateFile(root, path, 'x'), { code: 'workspace.write' }, path);
  }
  assert.equal(existsSync(join(root, 'NEW.md')), false, 'nothing is made when refused');
});
