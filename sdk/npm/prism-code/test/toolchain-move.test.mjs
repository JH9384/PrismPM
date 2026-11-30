// Moving a LexLean project to the Lean toolchain another project is locked for (relock.mjs, moveToToolchain): the
// move Prism IDE offers when LexLean says a project's lean_toolchain is not the one it pins (LLC0101).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hasLexleanWasm, projectFiles, wasmCheck } from '../src/journey/lexlean-wasm.mjs';
import { lockCandidate, moveToToolchain } from '../src/journey/relock.mjs';
import { appDir, startApp } from '../src/journey/project.mjs';

const noLexlean = !hasLexleanWasm({}) && 'LexLean as WebAssembly is not on this machine';

// The heads of a lock LexLean wrote for leanprover/lean4:v4.32.1, as apps built before the toolchain moved carry them.
const OLD = { lean_toolchain: 'leanprover/lean4:v4.32.1', compiler_semantics: '5262e5b4c8b5668ae7066ad686757a6bb7f80c941d515fb9d586894fbc7de69a' };

const read = (dir, path) => readFileSync(join(dir, path), 'utf8');
const codes = (result) => result.diagnostics.map((d) => d.code);

/** A fresh starter, then a copy of it moved back to the old toolchain, its lock written again for that. */
function starterAndOld() {
  const fresh = appDir(mkdtempSync(join(tmpdir(), 'prism-toolchain-move-')));
  startApp(fresh, 'rule-app');
  // The model's folder: the starter's own, or app/ in a template workspace.
  const root = existsSync(join(fresh, 'lexlean.toml')) ? fresh : join(fresh, 'app');
  const old = mkdtempSync(join(tmpdir(), 'prism-toolchain-old-'));
  cpSync(root, old, { recursive: true });
  writeFileSync(join(old, 'lexlean.toml'), read(old, 'lexlean.toml').replace(/^lean_toolchain = "[^"\n]*"$/m, `lean_toolchain = "${OLD.lean_toolchain}"`));
  writeFileSync(join(old, 'lean-toolchain'), `${OLD.lean_toolchain}\n`);
  let lock = read(old, 'lexlean.lock');
  for (const [name, value] of Object.entries(OLD)) lock = lock.replace(new RegExp(`^${name} = "[^"\\n]*"$`, 'm'), `${name} = "${value}"`);
  writeFileSync(join(old, 'lexlean.lock'), lock);
  writeFileSync(join(old, 'lexlean.lock'), lockCandidate(projectFiles(old)).text);
  return { root, old };
}

test('a project on the old toolchain is moved to the pinned one, exactly as LexLean would lock it', { skip: noLexlean }, async () => {
  const { root, old } = starterAndOld();
  const before = await wasmCheck(old);
  assert.ok(codes(before).includes('LLC0101'), `LexLean refuses the old toolchain: ${JSON.stringify(before.diagnostics)}`);

  const changed = moveToToolchain(projectFiles(old), { lock: read(root, 'lexlean.lock'), toolchain: read(root, 'lean-toolchain') });
  assert.deepEqual([...changed.keys()].sort(), ['lean-toolchain', 'lexlean.lock', 'lexlean.toml']);
  for (const [path, body] of changed) writeFileSync(join(old, path), body);
  assert.deepEqual((await wasmCheck(old)).diagnostics, []);
  // The same project, so the same bytes as the fresh one: nothing but the toolchain moved.
  for (const path of changed.keys()) assert.equal(read(old, path), read(root, path), path);
});

test('a move with no usable reference is refused, never guessed', () => {
  const { root, old } = starterAndOld();
  const files = projectFiles(old);
  const lock = read(root, 'lexlean.lock');
  const refused = (reference, pattern) => assert.throws(() => moveToToolchain(files, reference), (error) => error.code === 'lock.unresolved' && pattern.test(error.message));
  refused({ lock, toolchain: '' }, /names no Lean toolchain/);
  refused({ lock, toolchain: 'leanprover/lean4:v9.9.9' }, /not locked for leanprover\/lean4:v9\.9\.9/);
  refused({ lock: lock.replace(/^language = "[^"\n]*"$/m, 'language = "9.9"'), toolchain: read(root, 'lean-toolchain') }, /language/);
  assert.throws(() => moveToToolchain(new Map(), { lock, toolchain: read(root, 'lean-toolchain') }), (error) => error.code === 'lock.unresolved');
});

test('prism-code lock --toolchain moves a project to the carried template\'s toolchain, and LexLean accepts it', { skip: noLexlean }, async () => {
  const { modelLock } = await import('../src/model-cli.mjs');
  const { templateToolchain } = await import('../src/journey/template.mjs');
  const { old } = starterAndOld();
  const to = templateToolchain().toolchain;
  const moved = await modelLock(old, { toolchain: true });
  assert.equal(moved.code, 0, JSON.stringify(moved.report.diagnostics));
  assert.deepEqual(moved.report.summary, { toolchain: to, moved: ['lean-toolchain', 'lexlean.lock', 'lexlean.toml'], written: true });
  assert.equal(read(old, 'lean-toolchain').trim(), to);
  assert.deepEqual((await wasmCheck(old)).diagnostics, []);
  // Moved once, the lock is current: plain lock --check agrees.
  assert.equal((await modelLock(old, { check: true })).code, 0);
});
