#!/usr/bin/env node
/**
 * Stamp bootstrap/prism-init.mjs with one release: the IPFS directory that holds the packed tarball, the tarball's
 * name, its BLAKE3 κ-label and its npm integrity (SHA-512), with prism-code's own src/blake3.mjs inlined so the file
 * needs nothing beside it. Writes the stamped file to <out>; nothing is fetched or published.
 *
 *   node scripts/pin-bootstrap.mjs <prism-code-x.y.z.tgz> --cid <CIDv1 of a directory holding it> --out <file>
 *
 * The directory is the tarball added with its name kept, by BLAKE3:
 *   ipfs add -Q -w --cid-version 1 --raw-leaves --hash=blake3 prism-code-x.y.z.tgz
 * The stamped file is one raw block when added the same way (it is far under 256 KiB), so its CID's digest is the
 * BLAKE3 of its bytes; that CID is what a user is given, and `b3sum` checks the file against it.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { blake3Hex, kappa } from '../src/blake3.mjs';
import { CID } from '../src/journey/ipfs.mjs';

/** prism-code's BLAKE3, as declarations the bootstrap can hold: its own source with `export` taken off. */
export function inlinedBlake3() {
  const source = readFileSync(new URL('../src/blake3.mjs', import.meta.url), 'utf8');
  return source.replace(/^export /gm, '');
}

/** The bootstrap stamped for one release: `{ version, cid, file, integrity, blake3 }` written into its pin. */
export function stamp({ version, cid, file, integrity, blake3 }) {
  const template = readFileSync(new URL('../bootstrap/prism-init.mjs', import.meta.url), 'utf8');
  const stamped = template
    .replace('// @BLAKE3_SOURCE@', inlinedBlake3())
    .replace('@VERSION@', version)
    .replace('@CID@', cid)
    .replace('@FILE@', file)
    .replace('@INTEGRITY@', integrity)
    .replace('@BLAKE3@', blake3);
  if (/'@[A-Z0-9_]+@'|@BLAKE3_SOURCE@/.test(stamped)) throw new Error('a placeholder was left unstamped');
  return stamped;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const value = (name) => {
    const at = args.indexOf(`--${name}`);
    return at >= 0 ? args[at + 1] : undefined;
  };
  const tarball = args[0];
  const cid = value('cid');
  const out = value('out');
  const m = /^prism-code-(\d+\.\d+\.\d+(?:[-+][\w.]+)?)\.tgz$/.exec(basename(tarball ?? ''));
  if (!m || !CID.test(cid ?? '') || !out) {
    process.stderr.write('usage: pin-bootstrap.mjs <prism-code-x.y.z.tgz> --cid <CIDv1 base32> --out <file>\n');
    process.exit(64);
  }
  const bytes = new Uint8Array(readFileSync(tarball));
  const integrity = `sha512-${createHash('sha512').update(bytes).digest('base64')}`;
  const stamped = stamp({ version: m[1], cid, file: basename(tarball), integrity, blake3: kappa(bytes) });
  writeFileSync(out, stamped);
  process.stdout.write(`${out}: prism-code ${m[1]}, ${cid}, tarball ${kappa(bytes)}, file blake3:${blake3Hex(new TextEncoder().encode(stamped))}\n`);
}
