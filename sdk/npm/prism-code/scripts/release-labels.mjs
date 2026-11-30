#!/usr/bin/env node
/**
 * The BLAKE3 labels of a published prism-code, from its tarball as npm serves it, as the section the release notes
 * carry. Run by npm-prism-code.yml after a publish; nothing is fetched or published here.
 *
 *   node scripts/release-labels.mjs <prism-code-x.y.z.tgz> --integrity <sha512-...>   prints the Markdown section
 *   ... --json                                                                         prints the labels as JSON
 *
 * - package: the label `prism-code version --json` and `init` print for that release, wherever it is installed from:
 *   each file of the unpacked package by its own label, listed in path order, labelled (src/self-label.mjs).
 * - tarball: the BLAKE3 κ-label of the file npm serves.
 * - integrity: npm's SHA-512 of that file, which must be the one given.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { kappa } from '../src/blake3.mjs';
import { packageLabel } from '../src/self-label.mjs';

/** Unpack a gzipped tar (ustar, with pax paths) under `out`; only regular files inside it are written. */
function untar(gz, out) {
  const tar = gunzipSync(gz);
  const text = (b) => {
    const s = Buffer.from(b).toString('utf8');
    const end = s.indexOf('\0');
    return end < 0 ? s : s.slice(0, end);
  };
  let pax = null;
  for (let at = 0; at + 512 <= tar.length; ) {
    const header = tar.subarray(at, at + 512);
    if (header.every((b) => b === 0)) break;
    const size = parseInt(text(header.subarray(124, 136)).trim() || '0', 8);
    const type = header[156] === 0 ? '0' : String.fromCharCode(header[156]);
    const body = tar.subarray(at + 512, at + 512 + size);
    at += 512 + Math.ceil(size / 512) * 512;
    if (type === 'x') {
      const record = text(body).split('\n').find((line) => / path=/.test(line));
      pax = record ? record.slice(record.indexOf(' path=') + 6) : null;
      continue;
    }
    const prefix = text(header.subarray(345, 500));
    const name = pax ?? (prefix ? `${prefix}/${text(header.subarray(0, 100))}` : text(header.subarray(0, 100)));
    pax = null;
    if (type !== '0') continue;
    const target = resolve(out, ...name.split('/'));
    if (!target.startsWith(resolve(out))) throw new Error(`the tarball names a path outside it: ${name}`);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, body);
  }
}

/** `{ version, file, package, tarball, integrity }` for the tarball at `path`. */
export function releaseLabels(path) {
  const bytes = new Uint8Array(readFileSync(path));
  const out = mkdtempSync(join(tmpdir(), 'prism-release-labels-'));
  untar(bytes, out);
  const version = JSON.parse(readFileSync(join(out, 'package', 'package.json'), 'utf8')).version;
  return { version, file: basename(path), package: packageLabel(join(out, 'package')).blake3, tarball: kappa(bytes), integrity: `sha512-${createHash('sha512').update(bytes).digest('base64')}` };
}

/** The release notes' section for `labels`. */
export function labelsSection(labels) {
  return [
    '### BLAKE3 labels',
    '',
    `Check the prism-code you run against these, which are published away from npm: \`npx prism-code@${labels.version} version --json\` prints the package label, and so does \`init\`.`,
    '',
    `- package: \`${labels.package}\``,
    `- tarball \`${labels.file}\`: \`${labels.tarball}\``,
    `- npm integrity: \`${labels.integrity}\``,
    '',
  ].join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--integrity');
  const expected = at >= 0 ? args[at + 1] : null;
  const tarball = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--integrity');
  if (!tarball) {
    process.stderr.write('usage: release-labels.mjs <prism-code-x.y.z.tgz> [--integrity <sha512-...>] [--json]\n');
    process.exit(64);
  }
  const labels = releaseLabels(tarball);
  if (expected && labels.integrity !== expected) {
    process.stderr.write(`${tarball} is ${labels.integrity}, not the integrity npm states, ${expected}\n`);
    process.exit(1);
  }
  process.stdout.write(args.includes('--json') ? `${JSON.stringify(labels)}\n` : labelsSection(labels));
}
