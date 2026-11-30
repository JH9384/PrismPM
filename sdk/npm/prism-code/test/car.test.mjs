// journey/car.mjs: a file out of a trustless gateway's CAR, taken only from blocks that are the bytes their CIDs name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cidKey, fileAt, readCar, webSha256 } from '../src/journey/car.mjs';

const B32 = 'abcdefghijklmnopqrstuvwxyz234567';
const base32 = (bytes) => {
  let bits = 0, value = 0, out = '';
  for (const b of bytes) {
    value = ((value << 8) | b) & 0xffff;
    bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  return bits > 0 ? out + B32[(value << (5 - bits)) & 31] : out;
};
const varint = (n) => { const out = []; while (n >= 128) { out.push((n & 127) | 128); n = Math.floor(n / 128); } out.push(n); return Buffer.from(out); };
const cidOf = (codec, block) => Buffer.concat([varint(1), varint(codec), varint(0x12), varint(32), createHash('sha256').update(block).digest()]);
const field = (n, bytes) => Buffer.concat([varint((n << 3) | 2), varint(bytes.length), bytes]);
const node = (entries) => Buffer.concat([...entries.map(([name, cid, size]) => field(2, Buffer.concat([field(1, cid), field(2, Buffer.from(name)), varint(3 << 3), varint(size)]))), field(1, Buffer.from([8, 1]))]);
const section = (cid, block) => Buffer.concat([varint(cid.length + block.length), cid, block]);

// a/b.txt in two raw chunks under a file node, as `ipfs add --raw-leaves` lays out a file of more than one chunk.
const one = Buffer.from('first chunk, ');
const two = Buffer.from('second chunk');
const fileNode = node([['', cidOf(0x55, one), one.length], ['', cidOf(0x55, two), two.length]]);
const sub = node([['b.txt', cidOf(0x70, fileNode), 25]]);
const root = node([['a', cidOf(0x70, sub), 100]]);
const car = (blocks) => Buffer.concat([varint(6), Buffer.from('header'), ...blocks.map(([codec, block]) => section(cidOf(codec, block), block))]);
const cid = `b${base32(cidOf(0x70, root))}`;

test('a file is rebuilt down its path from blocks each checked against its CID', async () => {
  const blocks = await readCar(car([[0x70, root], [0x70, sub], [0x70, fileNode], [0x55, one], [0x55, two]]), { sha256: webSha256 });
  assert.equal(Buffer.from(fileAt(blocks, cidKey(cid), 'a/b.txt')).toString(), 'first chunk, second chunk');
  assert.throws(() => fileAt(blocks, cidKey(cid), 'a/c.txt'), /c\.txt is not in the directory/);
});

test('a block that is not its CID\'s bytes is refused, and a missing one stops the file', async () => {
  const forged = car([[0x70, root], [0x70, sub], [0x70, fileNode], [0x55, one]]);
  const at = forged.lastIndexOf(one);
  forged[at] ^= 1;
  await assert.rejects(readCar(forged, { sha256: webSha256 }), /a block is not the bytes its CID names/);
  const partial = await readCar(car([[0x70, root], [0x70, sub], [0x70, fileNode], [0x55, one]]), { sha256: webSha256 });
  assert.throws(() => fileAt(partial, cidKey(cid), 'a/b.txt'), /lacks a block/);
});

test('BLAKE3 CIDs, the UOR content address: blocks checked by BLAKE3, and a raw block\'s CID digest is its κ-label', async () => {
  const { blake3, kappa } = await import('../src/blake3.mjs');
  const { cidHash } = await import('../src/journey/car.mjs');
  const b3cid = (codec, block) => Buffer.concat([varint(1), varint(codec), varint(0x1e), varint(32), Buffer.from(blake3(block))]);
  const leaf = Buffer.from('a file named by its BLAKE3');
  const dir = node([['f.txt', b3cid(0x55, leaf), leaf.length]]);
  const rootCid = `b${base32(b3cid(0x70, dir))}`;
  const section3 = (codec, block) => { const c = b3cid(codec, block); return Buffer.concat([varint(c.length + block.length), c, block]); };
  const car3 = Buffer.concat([varint(6), Buffer.from('header'), section3(0x70, dir), section3(0x55, leaf)]);
  assert.equal(cidHash(rootCid), 'blake3');
  assert.equal(cidHash(cid), 'sha2-256');
  const blocks = await readCar(car3);
  assert.equal(Buffer.from(fileAt(blocks, cidKey(rootCid), 'f.txt')).toString(), 'a file named by its BLAKE3');
  // The leaf's CID digest is the file's κ-label.
  assert.equal(`blake3:${Buffer.from(b3cid(0x55, leaf).subarray(4)).toString('hex')}`, kappa(new Uint8Array(leaf)));
  // A forged block under a BLAKE3 CID is refused.
  const forged = Buffer.from(car3);
  forged[forged.lastIndexOf(leaf)] ^= 1;
  await assert.rejects(readCar(forged), /a block is not the bytes its CID names/);
  // A sha2-256 digest does not stand for a block named by BLAKE3: the keys differ by hash.
  assert.notEqual(cidKey(rootCid).split(':')[0], cidKey(cid).split(':')[0]);
});
