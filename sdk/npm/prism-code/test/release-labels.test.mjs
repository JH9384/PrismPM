// scripts/release-labels.mjs: a published tarball's BLAKE3 labels, as the release notes carry them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { kappa } from '../src/blake3.mjs';
import { packageLabel } from '../src/self-label.mjs';
import { labelsSection, releaseLabels } from '../scripts/release-labels.mjs';

/** A gzipped ustar holding `files` (path to text), as npm packs one. */
function tgz(files) {
  const blocks = [];
  for (const [name, text] of Object.entries(files)) {
    const body = Buffer.from(text);
    const header = Buffer.alloc(512);
    header.write(name, 0);
    header.write('0000644\0', 100);
    header.write(`${body.length.toString(8).padStart(11, '0')}\0`, 124);
    header.write('        ', 148);
    header[156] = 48;
    header.write('ustar\0', 257);
    header.write(`${[...header].reduce((s, b) => s + b, 0).toString(8).padStart(6, '0')}\0 `, 148);
    blocks.push(header, body, Buffer.alloc((512 - (body.length % 512)) % 512));
  }
  return gzipSync(Buffer.concat([...blocks, Buffer.alloc(1024)]));
}

const FILES = { 'package/package.json': '{"name":"prism-code","version":"9.9.9"}', 'package/src/a.mjs': 'export const a = 1;\n' };

test('the labels are the unpacked package\'s, as version --json gives it, and the tarball\'s own', () => {
  const dir = mkdtempSync(join(tmpdir(), 'prism-release-labels-test-'));
  const bytes = tgz(FILES);
  const file = join(dir, 'prism-code-9.9.9.tgz');
  writeFileSync(file, bytes);
  const unpacked = join(dir, 'unpacked');
  for (const [path, text] of Object.entries(FILES)) {
    mkdirSync(join(unpacked, ...path.split('/').slice(0, -1)), { recursive: true });
    writeFileSync(join(unpacked, ...path.split('/')), text);
  }
  const labels = releaseLabels(file);
  assert.deepEqual(labels, {
    version: '9.9.9',
    file: 'prism-code-9.9.9.tgz',
    package: packageLabel(join(unpacked, 'package')).blake3,
    tarball: kappa(new Uint8Array(bytes)),
    integrity: `sha512-${createHash('sha512').update(bytes).digest('base64')}`,
  });
  const section = labelsSection(labels);
  assert.match(section, /^### BLAKE3 labels\n/);
  assert.ok(section.includes(`- package: \`${labels.package}\``));
  assert.ok(section.includes(`- tarball \`prism-code-9.9.9.tgz\`: \`${labels.tarball}\``));
  assert.ok(section.includes(`- npm integrity: \`${labels.integrity}\``));
});

test('a tarball that is not the integrity npm states is refused, and nothing is printed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'prism-release-labels-test-'));
  const file = join(dir, 'prism-code-9.9.9.tgz');
  writeFileSync(file, tgz(FILES));
  const script = fileURLToPath(new URL('../scripts/release-labels.mjs', import.meta.url));
  const ran = spawnSync(process.execPath, [script, file, '--integrity', 'sha512-not-this-one'], { encoding: 'utf8' });
  assert.equal(ran.status, 1);
  assert.equal(ran.stdout, '');
  assert.match(ran.stderr, /not the integrity npm states/);
});
