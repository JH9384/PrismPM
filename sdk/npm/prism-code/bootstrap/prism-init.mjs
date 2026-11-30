#!/usr/bin/env node
/**
 * prism-code from IPFS, checked before it runs. No npm, no GitHub, no dependency.
 *
 *   node prism-init.mjs init <app>          then, in <app>, the commands init prints
 *
 * It asks IPFS gateways for the prism-code tarball as a CAR (the trustless gateway format), checks every block against
 * the BLAKE3 its CID names (the UOR content address; sha2-256 CIDs are read too), rebuilds the file from the blocks the
 * pinned CID reaches, and takes it only when its BLAKE3 κ-label and its npm integrity (SHA-512) are the pinned ones. It
 * unpacks it under ~/.prism/bootstrap/<cid>/ and runs its bin with this node. A gateway is never trusted: bytes that
 * are not the pinned ones are refused, and the next gateway is asked. This file is one raw block on IPFS, added with
 * BLAKE3, so its CID's digest is the BLAKE3 of its bytes: whoever has the CID can check this file with `b3sum`.
 *
 *   PRISM_IPFS_GATEWAYS   gateways to ask, in order (default: this machine's kubo, then public ones)
 */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

// Written by scripts/pin-bootstrap.mjs for each release.
const PIN = { version: '@VERSION@', cid: '@CID@', file: '@FILE@', integrity: '@INTEGRITY@', blake3: '@BLAKE3@' };
const GATEWAYS = (process.env.PRISM_IPFS_GATEWAYS ?? 'http://127.0.0.1:8080 https://trustless-gateway.link https://ipfs.filebase.io').split(/[\s,]+/).filter(Boolean);
const NL = String.fromCharCode(10);

const die = (message) => {
  process.stderr.write(`prism-init: ${message}${NL}`);
  process.exit(2);
};

// ----- CIDs, varints and multihashes -----
const B32 = 'abcdefghijklmnopqrstuvwxyz234567';
function base32(text) {
  let bits = 0;
  let value = 0;
  const out = [];
  for (const c of text) {
    const i = B32.indexOf(c);
    if (i < 0) die(`${text} is not base32`);
    value = ((value << 5) | i) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Uint8Array.from(out);
}
function varint(bytes, at) {
  let n = 0;
  let shift = 0;
  for (;;) {
    const b = bytes[at++];
    if (b === undefined) die('a varint runs past the end');
    n += (b & 127) * 2 ** shift;
    if (b < 128) return [n, at];
    shift += 7;
  }
}
/** A binary CIDv1 at `at`: `{ codec, hash, digest, key, end }`, BLAKE3 (0x1e) or sha2-256 (0x12), 32 bytes. */
function readCid(bytes, at) {
  let version, codec, hash, length;
  [version, at] = varint(bytes, at);
  if (version !== 1) die('only CIDv1 is pinned');
  [codec, at] = varint(bytes, at);
  [hash, at] = varint(bytes, at);
  [length, at] = varint(bytes, at);
  if ((hash !== 0x1e && hash !== 0x12) || length !== 32) die('only BLAKE3 and sha2-256 CIDs of 32 bytes are pinned');
  const digest = bytes.subarray(at, at + 32);
  return { codec, hash, digest, key: `${hash.toString(16)}:${Buffer.from(digest).toString('hex')}`, end: at + 32 };
}
const sha256 = (bytes) => createHash('sha256').update(bytes).digest();

// ----- BLAKE3, the UOR content address: prism-code's own src/blake3.mjs, inlined when this file is stamped -----
// @BLAKE3_SOURCE@

// ----- CAR: every block, admitted only when its bytes hash to its CID -----
function readCar(bytes) {
  let [headerLength, at] = varint(bytes, 0);
  at += headerLength;
  const blocks = new Map();
  while (at < bytes.length) {
    let length;
    [length, at] = varint(bytes, at);
    const end = at + length;
    const cid = readCid(bytes, at);
    const block = bytes.subarray(cid.end, end);
    const digest = cid.hash === 0x1e ? blake3(block) : sha256(block);
    if (!Buffer.from(digest).equals(Buffer.from(cid.digest))) throw new Error('a block is not the bytes its CID names');
    blocks.set(cid.key, { codec: cid.codec, block });
    at = end;
  }
  return blocks;
}

// ----- dag-pb: a node's links, in order -----
function links(block) {
  const out = [];
  for (let at = 0; at < block.length; ) {
    let key, length;
    [key, at] = varint(block, at);
    if ((key & 7) !== 2) die('a dag-pb node has a field that is not bytes');
    [length, at] = varint(block, at);
    const body = block.subarray(at, at + length);
    at += length;
    if (key >> 3 !== 2) continue;
    const link = { name: '', cid: null };
    for (let p = 0; p < body.length; ) {
      let k, v;
      [k, p] = varint(body, p);
      [v, p] = varint(body, p);
      if ((k & 7) === 0) continue;
      const value = body.subarray(p, p + v);
      p += v;
      if (k >> 3 === 1) link.cid = readCid(value, 0);
      if (k >> 3 === 2) link.name = Buffer.from(value).toString('utf8');
    }
    out.push(link);
  }
  return out;
}

/** The file `name` in the directory `rootKey`, rebuilt from admitted blocks alone. */
function fileOf(blocks, rootKey, name) {
  const get = (key) => blocks.get(key) ?? die('the CAR lacks a block the pinned CID reaches');
  const entry = links(get(rootKey).block).find((l) => l.name === name) ?? die(`${name} is not in the pinned directory`);
  const parts = [];
  const walk = (key) => {
    const { codec, block } = get(key);
    if (codec === 0x55) parts.push(block);
    else if (codec === 0x70) for (const l of links(block)) walk(l.cid.key);
    else die('a block is neither raw nor dag-pb');
  };
  walk(entry.cid.key);
  return Buffer.concat(parts);
}

const integrityOf = (bytes) => `sha512-${createHash('sha512').update(bytes).digest('base64')}`;

async function fetchVerified() {
  const root = readCid(base32(PIN.cid.slice(1)), 0);
  const tried = [];
  for (const gateway of GATEWAYS) {
    // The trustless gateway format: the blocks of the path from the directory to the file, and of the file.
    const url = `${gateway.replace(/\/$/, '')}/ipfs/${PIN.cid}/${PIN.file}?format=car`;
    try {
      const response = await fetch(url, { headers: { accept: 'application/vnd.ipld.car' }, signal: AbortSignal.timeout(300000) });
      if (!response.ok) {
        tried.push(`${gateway}: HTTP ${response.status}`);
        continue;
      }
      const body = new Uint8Array(await response.arrayBuffer());
      // A trustless gateway sends a CAR, checked block by block; another sends the file, held to the integrity alone.
      const car = /application\/vnd\.ipld\.car/.test(response.headers.get('content-type') ?? '');
      const bytes = car ? fileOf(readCar(body), root.key, PIN.file) : Buffer.from(body);
      if (kappa(bytes) !== PIN.blake3) throw new Error('the file is not the pinned BLAKE3 κ-label');
      if (integrityOf(bytes) !== PIN.integrity) throw new Error('the file is not the pinned npm integrity');
      return bytes;
    } catch (error) {
      tried.push(`${gateway}: ${error.cause?.code ?? error.message}`);
    }
  }
  return die(`no gateway gave ${PIN.file} as the pinned bytes:${NL}  ${tried.join(`${NL}  `)}`);
}

/** Unpack a gzipped tar (ustar, with pax paths) into `out`; only regular files inside it are written. */
function untar(gz, out) {
  const tar = gunzipSync(gz);
  const text = (b) => {
    const s = Buffer.from(b).toString('utf8');
    const end = s.indexOf(String.fromCharCode(0));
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
      const record = text(body).split(NL).find((line) => / path=/.test(line));
      pax = record ? record.slice(record.indexOf(' path=') + 6) : null;
      continue;
    }
    const prefix = text(header.subarray(345, 500));
    const name = pax ?? (prefix ? `${prefix}/${text(header.subarray(0, 100))}` : text(header.subarray(0, 100)));
    pax = null;
    if (type !== '0') continue;
    const target = resolve(out, ...name.split('/'));
    if (!target.startsWith(resolve(out) + sep)) die(`the tarball names a path outside it: ${name}`);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, body);
  }
}

const dir = join(homedir(), '.prism', 'bootstrap', PIN.cid);
const file = join(dir, PIN.file);
const bin = join(dir, 'package', 'bin', 'prism-code.mjs');
// The kept tarball is checked again on every run, and what runs is unpacked from it each time: a file on disk that
// was changed after it was unpacked is never what runs.
let bytes = existsSync(file) ? readFileSync(file) : null;
if (!bytes || kappa(bytes) !== PIN.blake3 || integrityOf(bytes) !== PIN.integrity) {
  process.stderr.write(`prism-init: fetching prism-code ${PIN.version} from IPFS (${PIN.cid}); every block is checked against its CID${NL}`);
  bytes = await fetchVerified();
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${file}.part`, bytes);
  renameSync(`${file}.part`, file);
}
rmSync(join(dir, 'package'), { recursive: true, force: true });
untar(bytes, dir);
// The commands init prints run prism-code again the way it was started here.
const self = fileURLToPath(import.meta.url);
const env = { ...process.env, PRISM_CODE_RUNNER: `node ${/\s/.test(self) ? JSON.stringify(self) : self}` };
const run = spawnSync(process.execPath, [bin, ...process.argv.slice(2)], { stdio: 'inherit', env });
process.exit(run.status ?? 1);
