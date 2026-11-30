#!/usr/bin/env node
/**
 * Pin one release of the holospace page for `prism-code run`: writes src/holospace-release.json, naming the release's
 * IPFS directory and every file in it by size and BLAKE3 κ-label. `run` keeps that release from IPFS and serves a file
 * only when its bytes have the label pinned here.
 *
 *   node scripts/pin-holospace-release.mjs <release-dir> --cid <CIDv1> --commit <holospace-shell commit> [--ide <CIDv1>]
 *
 * --ide is the IPFS directory of the Prism IDE the release's ide.json names (its by-label store under kappa/): `run`
 * serves that IDE beside the page, from IPFS, each file only as its label.
 *
 * <release-dir> is the site the holospace-shell pages workflow assembles: precache.json and every file it lists, and
 * ide.json. <CIDv1> is that folder added to IPFS as is:
 *   ipfs add -r -Q --cid-version 1 --raw-leaves --hash=blake3 <release-dir>
 * (BLAKE3, the UOR content address: every block of it is then named by its BLAKE3, and a raw block's CID is its κ-label)
 * This script reads files and writes one; it fetches nothing and publishes nothing.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { kappa } from '../src/blake3.mjs';
import { CID } from '../src/journey/ipfs.mjs';

const args = process.argv.slice(2);
const value = (name) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : undefined;
};
const dir = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
const cid = value('cid');
const commit = value('commit');
const ideCid = value('ide');
if (!dir || !cid || !CID.test(cid) || !/^[0-9a-f]{7,40}$/.test(commit ?? '') || (ideCid !== undefined && !CID.test(ideCid))) {
  process.stderr.write('usage: pin-holospace-release.mjs <release-dir> --cid <CIDv1 base32> --commit <hex> [--ide <CIDv1 base32> --ide-dir <dir>]\n');
  process.exit(64);
}
const walk = (at, out = []) => {
  for (const entry of readdirSync(at, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = join(at, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile()) out.push(relative(dir, full).split(sep).join('/'));
  }
  return out;
};
const precache = JSON.parse(readFileSync(join(dir, 'precache.json'), 'utf8'));
const files = walk(dir).sort().map((path) => {
  const bytes = readFileSync(join(dir, ...path.split('/')));
  return { path, bytes: bytes.length, blake3: kappa(new Uint8Array(bytes)) };
});
const pin = {
  schema: 'prism-code/holospace-release-pin/1',
  repository: 'Hologram-Technologies/holospace-shell',
  commit,
  version: precache.version,
  cid,
  files,
};
if (ideCid) {
  const named = JSON.parse(readFileSync(join(dir, 'ide.json'), 'utf8'));
  pin.ide = { label: named.label, cid: ideCid, ...(named.commit ? { commit: named.commit } : {}) };
  // The IDE site's files its listing (offline.json, the IDE's label) does not name: its service worker, the page that
  // starts it, and the store's indexes. Each is pinned here by its label, as everything else is by the listing.
  const ideDir = value('ide-dir');
  if (ideDir) {
    const listing = readFileSync(join(ideDir, 'offline.json'));
    if (kappa(new Uint8Array(listing)) !== named.label) throw new Error(`${ideDir}/offline.json is not the IDE ${named.label}`);
    const listed = JSON.parse(listing).files;
    const files = {};
    const all = (at, base = '') => {
      for (const entry of readdirSync(at, { withFileTypes: true })) {
        const path = base ? `${base}/${entry.name}` : entry.name;
        if (entry.isDirectory()) all(join(at, entry.name), path);
        else if (!listed[path] && path !== 'offline.json' && !/^kappa\/[0-9a-f]{64}$/.test(path)) files[path] = kappa(new Uint8Array(readFileSync(join(at, entry.name))));
      }
    };
    all(ideDir);
    pin.ide.files = Object.fromEntries(Object.entries(files).sort(([a], [b]) => a.localeCompare(b)));
  }
}
const out = fileURLToPath(new URL('../src/holospace-release.json', import.meta.url));
writeFileSync(out, `${JSON.stringify(pin, null, 1)}\n`);
process.stdout.write(`${out}: release ${pin.version}, ${files.length} files, ${cid}\n`);
