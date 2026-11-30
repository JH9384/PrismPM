/**
 * A file out of a CAR, as a trustless IPFS gateway answers `/ipfs/<cid>/<path>?format=car`: the blocks from the
 * directory `cid` down the path to the file, and the file's own. Every block is taken only when its bytes hash to its
 * CID, and the file is rebuilt from the blocks the pinned CID reaches, so a gateway can give nothing but the bytes
 * that CID names. The hash is BLAKE3, the UOR content address, for what prism-code pins (`ipfs add --hash=blake3`: a
 * raw block's CID digest is then its κ-label); sha2-256, IPFS's default, is read too. CIDv1 only, dag-pb directories
 * (not sharded) and raw or dag-pb file blocks: what `ipfs add --cid-version 1 --raw-leaves` writes. It runs in Node
 * and in a page alike.
 */
import { blake3 } from '../blake3.mjs';
const B32 = 'abcdefghijklmnopqrstuvwxyz234567';
const RAW = 0x55;
const DAG_PB = 0x70;
/** The multihash codes read: BLAKE3 (32 bytes), the UOR content address, and sha2-256. */
export const BLAKE3 = 0x1e;
export const SHA2_256 = 0x12;

const refuse = (message) => {
  throw new Error(`car: ${message}`);
};

function base32(text) {
  let bits = 0;
  let value = 0;
  const out = [];
  for (const c of text) {
    const i = B32.indexOf(c);
    if (i < 0) refuse(`${text} is not base32`);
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
    if (b === undefined) refuse('a varint runs past the end');
    n += (b & 127) * 2 ** shift;
    if (b < 128) return [n, at];
    shift += 7;
  }
}

const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/**
 * A binary CIDv1 at `at`: `{ codec, hash, digest, key, end }`, BLAKE3 or sha2-256, 32 bytes. `key` names the block
 * by both its hash and its digest, so a digest of one hash never stands for a block named by the other.
 */
function readCid(bytes, at) {
  let version, codec, hash, length;
  [version, at] = varint(bytes, at);
  if (version !== 1) refuse('only CIDv1 is read');
  [codec, at] = varint(bytes, at);
  [hash, at] = varint(bytes, at);
  [length, at] = varint(bytes, at);
  if ((hash !== BLAKE3 && hash !== SHA2_256) || length !== 32) refuse('only BLAKE3 and sha2-256 CIDs of 32 bytes are read');
  const digest = bytes.subarray(at, at + 32);
  return { codec, hash, digest, key: `${hash.toString(16)}:${hex(digest)}`, end: at + 32 };
}

/** The key (hash and digest) of a CIDv1 in base32. */
export const cidKey = (cid) => readCid(base32(String(cid).slice(1)), 0).key;

/** The hash a CIDv1 in base32 names its bytes by: `blake3` or `sha2-256`. */
export const cidHash = (cid) => (readCid(base32(String(cid).slice(1)), 0).hash === BLAKE3 ? 'blake3' : 'sha2-256');

/** Every block of a CAR, each admitted only when its bytes hash to its CID: key to `{ codec, block }`. */
export async function readCar(bytes, { sha256 = webSha256 } = {}) {
  let [headerLength, at] = varint(bytes, 0);
  at += headerLength;
  const blocks = new Map();
  while (at < bytes.length) {
    let length;
    [length, at] = varint(bytes, at);
    const end = at + length;
    const cid = readCid(bytes, at);
    const block = bytes.subarray(cid.end, end);
    const digest = cid.hash === BLAKE3 ? blake3(block) : await sha256(block);
    if (hex(digest) !== hex(cid.digest)) refuse('a block is not the bytes its CID names');
    blocks.set(cid.key, { codec: cid.codec, block });
    at = end;
  }
  return blocks;
}

/** A dag-pb node's links, in order: `{ name, key }`. */
function links(block) {
  const out = [];
  for (let at = 0; at < block.length; ) {
    let key, length;
    [key, at] = varint(block, at);
    if ((key & 7) !== 2) refuse('a dag-pb node has a field that is not bytes');
    [length, at] = varint(block, at);
    const body = block.subarray(at, at + length);
    at += length;
    if (key >> 3 !== 2) continue;
    const link = { name: '', key: null };
    for (let p = 0; p < body.length; ) {
      let k, v;
      [k, p] = varint(body, p);
      [v, p] = varint(body, p);
      if ((k & 7) === 0) continue;
      const value = body.subarray(p, p + v);
      p += v;
      if (k >> 3 === 1) link.key = readCid(value, 0).key;
      if (k >> 3 === 2) link.name = new TextDecoder().decode(value);
    }
    out.push(link);
  }
  return out;
}

/** The bytes of `path` under the CID whose key is `rootKey`, rebuilt from `blocks` alone. Throws when a block is missing. */
export function fileAt(blocks, rootKey, path) {
  const get = (key) => blocks.get(key) ?? refuse('the CAR lacks a block the pinned CID reaches');
  let key = rootKey;
  for (const name of String(path).split('/').filter(Boolean)) {
    const node = get(key);
    if (node.codec !== DAG_PB) refuse(`${name} is asked for under a file`);
    key = (links(node.block).find((l) => l.name === name) ?? refuse(`${name} is not in the directory`)).key;
  }
  const parts = [];
  const walk = (at) => {
    const { codec, block } = get(at);
    if (codec === RAW) parts.push(block);
    else if (codec === DAG_PB) for (const l of links(block)) walk(l.key);
    else refuse('a block is neither raw nor dag-pb');
  };
  walk(key);
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** The SHA-256 a CAR is checked with, here: WebCrypto, in Node and in a page alike. */
export const webSha256 = async (bytes) => new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
