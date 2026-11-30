// self-label.mjs: the BLAKE3 κ-label of the prism-code that is running, and what prism-code pins on IPFS by BLAKE3.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { kappa } from '../src/blake3.mjs';
import { cidHash } from '../src/journey/car.mjs';
import { PINNED_OBJECTS_CID } from '../src/journey/ipfs.mjs';
import { HOLOSPACE_RELEASE_CID, holospaceRelease } from '../src/holospace-link.mjs';
import { packageLabel } from '../src/self-label.mjs';

/** A package folder holding `files` (path to text). */
function folder(files) {
  const dir = mkdtempSync(join(tmpdir(), 'prism-self-label-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(dir, ...path.split('/').slice(0, -1)), { recursive: true });
    writeFileSync(join(dir, ...path.split('/')), text);
  }
  return dir;
}

test('the label is of every file by its own label, in path order, and node_modules is not the package', () => {
  const dir = folder({ 'package.json': '{}', 'src/a.mjs': 'a', 'bin/b.mjs': 'b', 'node_modules/x/index.js': 'not ours' });
  const { blake3, files, listing } = packageLabel(dir);
  const line = (path, text) => `${path} ${kappa(new TextEncoder().encode(text))}\n`;
  assert.equal(listing, line('bin/b.mjs', 'b') + line('package.json', '{}') + line('src/a.mjs', 'a'));
  assert.equal(blake3, kappa(new TextEncoder().encode(listing)));
  assert.equal(files, 3);
});

test('one byte changed in any file, or a file added, gives another label', () => {
  const base = packageLabel(folder({ 'src/a.mjs': 'a', 'src/b.mjs': 'b' })).blake3;
  assert.equal(packageLabel(folder({ 'src/a.mjs': 'a', 'src/b.mjs': 'b' })).blake3, base, 'the same files give the same label');
  assert.notEqual(packageLabel(folder({ 'src/a.mjs': 'A', 'src/b.mjs': 'b' })).blake3, base);
  assert.notEqual(packageLabel(folder({ 'src/a.mjs': 'a', 'src/b.mjs': 'b', 'src/c.mjs': '' })).blake3, base);
  assert.notEqual(packageLabel(folder({ 'src/a.mjs': 'a', 'src/c.mjs': 'b' })).blake3, base, 'a renamed file is another package');
});

test('prism-code version --json says the version and the label of the package that is running', () => {
  const cli = fileURLToPath(new URL('../bin/prism-code.mjs', import.meta.url));
  const ran = spawnSync(process.execPath, [cli, 'version', '--json'], { encoding: 'utf8' });
  assert.equal(ran.status, 0, ran.stderr);
  const said = JSON.parse(ran.stdout);
  assert.equal(said.schema, 'prism-code/version/1');
  assert.match(said.version, /^\d+\.\d+\.\d+/);
  assert.equal(said.blake3, packageLabel().blake3);
  assert.equal(spawnSync(process.execPath, [cli, 'version'], { encoding: 'utf8' }).stdout.trim(), said.version);
});

test('everything prism-code pins on IPFS is named by BLAKE3 CIDs', async () => {
  const pin = await holospaceRelease();
  for (const [what, cid] of [['pinned objects', PINNED_OBJECTS_CID], ['holospace release', HOLOSPACE_RELEASE_CID], ['release pin', pin.cid], ['Prism IDE', pin.ide.cid]]) {
    assert.equal(cidHash(cid), 'blake3', what);
  }
});
