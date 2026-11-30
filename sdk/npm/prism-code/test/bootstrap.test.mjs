// bootstrap/prism-init.mjs: prism-code from IPFS with no npm, run only when every block of it is the bytes its CID
// names and the tarball is the pinned npm integrity.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { blake3, kappa } from '../src/blake3.mjs';
import { stamp } from '../scripts/pin-bootstrap.mjs';

const B32 = 'abcdefghijklmnopqrstuvwxyz234567';
const base32 = (bytes) => {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    value &= 0xff;
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
};
const varint = (n) => {
  const out = [];
  while (n >= 128) {
    out.push((n & 127) | 128);
    n = Math.floor(n / 128);
  }
  out.push(n);
  return Buffer.from(out);
};
const sha256 = (b) => createHash('sha256').update(b).digest();
// A CIDv1 of `block` by BLAKE3 (0x1e, the UOR content address, as prism-code pins) or sha2-256 (0x12).
const cidOf = (codec, block, hash = 0x1e) => Buffer.concat([varint(1), varint(codec), varint(hash), varint(32), hash === 0x1e ? Buffer.from(blake3(block)) : sha256(block)]);
const field = (n, bytes) => Buffer.concat([varint((n << 3) | 2), varint(bytes.length), bytes]);

/** A gzipped ustar holding `files` (path to text). */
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

/** A directory holding `name` (one raw leaf), as a CAR, with the directory's CID. `forge` alters the leaf after its CID is taken. */
function carOf(name, bytes, { forge = false, hash = 0x1e } = {}) {
  const leafCid = cidOf(0x55, bytes, hash);
  const link = Buffer.concat([field(1, leafCid), field(2, Buffer.from(name)), varint(3 << 3), varint(bytes.length)]);
  const dir = Buffer.concat([field(2, link), field(1, Buffer.from([8, 1]))]);
  const dirCid = cidOf(0x70, dir, hash);
  const section = (cid, block) => Buffer.concat([varint(cid.length + block.length), cid, block]);
  const header = Buffer.from('header');
  const leaf = forge ? Buffer.concat([bytes.subarray(0, -1), Buffer.from([bytes.at(-1) ^ 1])]) : bytes;
  return { cid: `b${base32(dirCid)}`, car: Buffer.concat([varint(header.length), header, section(dirCid, dir), section(leafCid, leaf)]) };
}

async function gateway(cars) {
  const asked = [];
  const server = createServer((request, response) => {
    asked.push(request.url);
    const m = /^\/ipfs\/([a-z2-7]+)\/[^?]+\?format=car$/.exec(request.url);
    if (!m || !cars[m[1]]) return response.writeHead(404).end();
    response.writeHead(200, { 'content-type': 'application/vnd.ipld.car' }).end(cars[m[1]]);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return { origin: `http://127.0.0.1:${server.address().port}`, asked, close: () => new Promise((done) => server.close(done)) };
}

const FILE = 'prism-code-9.9.9.tgz';
const PACKAGE = tgz({ 'package/bin/prism-code.mjs': "process.stdout.write('ran ' + process.argv.slice(2).join(' ') + ' via ' + process.env.PRISM_CODE_RUNNER.split(' ')[0]);\n" });
const integrity = `sha512-${createHash('sha512').update(PACKAGE).digest('base64')}`;

function stamped(cid, { pinnedIntegrity = integrity, pinnedLabel = kappa(new Uint8Array(PACKAGE)) } = {}) {
  const at = join(mkdtempSync(join(tmpdir(), 'prism-boot-')), 'prism-init.mjs');
  writeFileSync(at, stamp({ version: '9.9.9', cid, file: FILE, integrity: pinnedIntegrity, blake3: pinnedLabel }));
  return at;
}

/** Run the bootstrap in its own process (the stand-in gateway answers from this one). Resolves `{ status, stdout, stderr }`. */
function boot(script, origin) {
  const home = mkdtempSync(join(tmpdir(), 'prism-boot-home-'));
  return new Promise((done) => {
    const child = spawn(process.execPath, [script, 'init', 'app'], { env: { ...process.env, HOME: home, USERPROFILE: home, PRISM_IPFS_GATEWAYS: origin } });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('close', (status) => done({ status, stdout, stderr }));
  });
}

test('the bootstrap rebuilds prism-code from blocks that are their CIDs, checks its integrity, and runs it without npm', async () => {
  const honest = carOf(FILE, PACKAGE);
  const ipfs = await gateway({ [honest.cid]: honest.car });
  try {
    const ran = await boot(stamped(honest.cid), ipfs.origin);
    assert.equal(ran.status, 0, ran.stderr);
    assert.equal(ran.stdout, 'ran init app via node');
    assert.deepEqual(ipfs.asked, [`/ipfs/${honest.cid}/${FILE}?format=car`]);
  } finally {
    await ipfs.close();
  }
});

test('a block that is not the bytes its CID names, or a tarball that is not the pinned integrity, is never run', async () => {
  const honest = carOf(FILE, PACKAGE);
  const forged = carOf(FILE, PACKAGE, { forge: true });
  assert.equal(forged.cid, honest.cid);
  const liar = await gateway({ [forged.cid]: forged.car });
  try {
    const ran = await boot(stamped(forged.cid), liar.origin);
    assert.equal(ran.status, 2);
    assert.match(ran.stderr, /a block is not the bytes its CID names/);
    assert.equal(ran.stdout, '');
  } finally {
    await liar.close();
  }
  const ipfs = await gateway({ [honest.cid]: honest.car });
  try {
    const ran = await boot(stamped(honest.cid, { pinnedIntegrity: `sha512-${'A'.repeat(86)}==` }), ipfs.origin);
    assert.equal(ran.status, 2);
    assert.match(ran.stderr, /not the pinned npm integrity/);
    assert.equal(ran.stdout, '');
  } finally {
    await ipfs.close();
  }
});

test('the pin is BLAKE3 first: a tarball whose κ-label is not the pinned one is never run, and sha2-256 CIDs still read', async () => {
  const honest = carOf(FILE, PACKAGE);
  const ipfs = await gateway({ [honest.cid]: honest.car });
  try {
    const ran = await boot(stamped(honest.cid, { pinnedLabel: `blake3:${'0'.repeat(64)}` }), ipfs.origin);
    assert.equal(ran.status, 2);
    assert.match(ran.stderr, /not the pinned BLAKE3/);
    assert.equal(ran.stdout, '');
  } finally {
    await ipfs.close();
  }
  const sha = carOf(FILE, PACKAGE, { hash: 0x12 });
  const old = await gateway({ [sha.cid]: sha.car });
  try {
    const ran = await boot(stamped(sha.cid), old.origin);
    assert.equal(ran.status, 0, ran.stderr);
    assert.equal(ran.stdout, 'ran init app via node');
  } finally {
    await old.close();
  }
});
