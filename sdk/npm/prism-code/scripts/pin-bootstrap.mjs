#!/usr/bin/env node
/**
 * Stamp bootstrap/prism-init.mjs with one release: the IPFS directory that holds the packed tarball, the tarball's
 * name, and its npm integrity (SHA-512). Writes the stamped file to <out>; nothing is fetched or published.
 *
 *   node scripts/pin-bootstrap.mjs <prism-code-x.y.z.tgz> --cid <CIDv1 of a directory holding it> --out <file>
 *
 * The directory is the tarball added with its name kept:
 *   ipfs add -Q -w --cid-version 1 --raw-leaves prism-code-x.y.z.tgz
 * The stamped file is one raw block when added the same way (it is far under 1 MiB), so its CID is the SHA-256 of its
 * bytes; that CID is what a user is given.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { CID } from '../src/journey/ipfs.mjs';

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
const bytes = readFileSync(tarball);
const integrity = `sha512-${createHash('sha512').update(bytes).digest('base64')}`;
const template = readFileSync(new URL('../bootstrap/prism-init.mjs', import.meta.url), 'utf8');
const stamped = template.replace('@VERSION@', m[1]).replace('@CID@', cid).replace('@FILE@', basename(tarball)).replace('@INTEGRITY@', integrity);
if (stamped.includes("'@")) throw new Error('a placeholder was left unstamped');
writeFileSync(out, stamped);
process.stdout.write(`${out}: prism-code ${m[1]}, ${cid}, ${integrity.slice(0, 20)}..., sha256 ${createHash('sha256').update(stamped).digest('hex')}\n`);
