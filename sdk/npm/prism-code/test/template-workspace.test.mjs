// The template workspace: a project made by init is served and published beside its holo as the template's own tree,
// so the IDE shows that tree with the model in app/, while the holo carries only what decides the model.
import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInit } from '../src/init-cli.mjs';
import { canonicalTemplate } from '../src/journey/template.mjs';
import { writeHoloSite } from '../src/journey/model-site.mjs';
import { SERVED_WORKSPACE_PATH, serve } from '../src/node.mjs';
import { WORKSPACE_SCHEMA, modelFolderOf, templateRootOf, templateWorkspace, workspaceOfHolo } from '../src/template-workspace.mjs';

const quiet = { write() {} };
async function initialised(t) {
  const root = mkdtempSync(join(tmpdir(), 'prism-workspace-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  assert.equal(await runInit([root], { out: quiet, err: quiet, cwd: root }), 0);
  return root;
}

test('a project init made is its template workspace: every file of the template, the model in app/', async (t) => {
  const root = await initialised(t);
  const workspace = templateWorkspace(root);
  assert.equal(workspace.schema, WORKSPACE_SCHEMA);
  assert.equal(workspace.model, 'app');
  const paths = workspace.files.map((file) => file.path);
  for (const path of Object.keys(canonicalTemplate().files)) assert.ok(paths.includes(path), `${path} of the template is shown`);
  // What init adds for the app itself is the project's too: its manifest and its starter page.
  assert.ok(paths.includes('prism.toml'));
  assert.ok(paths.some((path) => path.startsWith('app/view/')));
  // The skill init copies for an agent and the project's ID file are not the template's.
  assert.ok(!paths.some((path) => path.startsWith('.claude/skills/prism/') || path.startsWith('.agents/skills/prism/')));
  assert.ok(!paths.includes('prism.project'));
  assert.deepEqual(paths, [...paths].sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b))), 'in byte order');
});

test('build output and tool folders are not shown, a file that is not text is named and left out', async (t) => {
  const root = await initialised(t);
  mkdirSync(join(root, 'app', '.prism', 'build'), { recursive: true });
  writeFileSync(join(root, 'app', '.prism', 'build', 'app.holo'), 'built');
  mkdirSync(join(root, 'node_modules', 'x'), { recursive: true });
  writeFileSync(join(root, 'node_modules', 'x', 'index.js'), '');
  writeFileSync(join(root, 'docs', 'logo.bin'), Buffer.from([0xff, 0xfe, 0x00, 0x81]));
  writeFileSync(join(root, 'app', 'session.json'), '{}\n');
  const workspace = templateWorkspace(root);
  const paths = workspace.files.map((file) => file.path);
  assert.ok(!paths.some((path) => path.includes('.prism/') || path.startsWith('node_modules/')));
  assert.ok(!paths.includes('app/session.json'), "the build's own record is not shown");
  assert.deepEqual(workspace.skipped, ['docs/logo.bin']);
  assert.throws(() => templateWorkspace(root, { limits: { files: 3, bytes: 1 << 30 } }), { code: 'workspace.size' });
});

test('the project is found from where its holo is built, and nowhere else', async (t) => {
  const root = await initialised(t);
  assert.equal(templateRootOf(join(root, 'app', '.prism', 'build')), root);
  assert.equal(modelFolderOf(root), 'app');
  assert.equal(workspaceOfHolo(join(root, 'app', '.prism', 'build', 'app.holo')).root, root);
  const elsewhere = mkdtempSync(join(tmpdir(), 'prism-not-a-template-'));
  t.after(() => rmSync(elsewhere, { recursive: true, force: true }));
  assert.equal(workspaceOfHolo(join(elsewhere, 'app.holo')), null);
});

test('run serves the workspace beside the holo, read again on each request, and nothing when there is none', async (t) => {
  const root = await initialised(t);
  const app = { view: { files: new Map(), entry: 'index.html' }, dispatch: async () => new Uint8Array() };
  const shell = { base: 'http://127.0.0.1:9/', dir: join(root, '.shell') };
  const served = await serve(app, { holo: new Uint8Array([1]), shell, workspace: () => templateWorkspace(root) });
  const bare = await serve(app, { holo: new Uint8Array([1]), shell });
  t.after(async () => { await served.close(); await bare.close(); });
  const first = await (await fetch(new URL(SERVED_WORKSPACE_PATH, served.url))).json();
  assert.equal(first.model, 'app');
  writeFileSync(join(root, 'features', 'suites', 'new.feature'), 'Feature: new\n');
  const again = await (await fetch(new URL(SERVED_WORKSPACE_PATH, served.url))).json();
  assert.ok(again.files.some((file) => file.path === 'features/suites/new.feature'), 'a file added on disk is served');
  assert.equal((await fetch(new URL(SERVED_WORKSPACE_PATH, bare.url))).status, 404);
});

test('the published site carries the workspace beside the holo when it is given one', (t) => {
  const site = mkdtempSync(join(tmpdir(), 'prism-site-'));
  t.after(() => rmSync(site, { recursive: true, force: true }));
  const workspace = { schema: WORKSPACE_SCHEMA, model: 'app', files: [{ path: 'README.md', text: '# app\n' }], skipped: [] };
  assert.ok(writeHoloSite(site, new Uint8Array([1, 2]), { name: 'App', semanticId: 'sha256:00', workspace }).files.includes('workspace.json'));
  assert.ok(!writeHoloSite(site, new Uint8Array([1, 2]), { name: 'App', semanticId: 'sha256:00' }).files.includes('workspace.json'));
});
