// A Prism app is made, proved, built, verified, opened in its holospace and shared with GitHub and the npm registry
// unreachable: everything prism-code pins comes from IPFS, through a gateway that is never trusted, and is taken only
// when its bytes have the BLAKE3 label pinned.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { kappa } from '../src/blake3.mjs';
import { PINNED_OBJECTS_CID } from '../src/journey/ipfs.mjs';
import { resolveHoloLink, storeUrl } from '../src/journey/stores.mjs';
import { serve } from '../src/node.mjs';
import { storeFiles } from '../src/push-ipfs.mjs';

const CLI = fileURLToPath(new URL('../bin/prism-code.mjs', import.meta.url));
const GUARD = pathToFileURL(fileURLToPath(new URL('./support/no-central-hosts.mjs', import.meta.url))).href;
const PINNED = fileURLToPath(new URL('../wasm/pinned/', import.meta.url));

/**
 * A stand-in for an IPFS gateway on this machine: `/ipfs/<cid>/<path>` answers from the folder `roots` names for that
 * CID, and every request is kept. `lie` answers a path with other bytes, as a gateway that is not to be trusted may.
 */
async function gateway(roots, { lie = new Set() } = {}) {
  const asked = [];
  const server = createServer((request, response) => {
    asked.push(request.url);
    // The file's bytes, whatever format was asked for: a gateway that is not a trustless one answers so.
    const m = /^\/ipfs\/([a-z2-7]+)\/([^?]*)/.exec(request.url);
    const root = m && roots[m[1]];
    const file = root && join(root, ...decodeURIComponent(m[2]).split('/'));
    if (!file || m[2].split('/').includes('..') || !existsSync(file)) return response.writeHead(404).end();
    response.writeHead(200, { 'content-type': 'application/octet-stream' }).end(lie.has(m[2]) ? Buffer.from('not the pinned bytes') : readFileSync(file));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return { origin: `http://127.0.0.1:${server.address().port}`, asked, close: () => new Promise((done) => server.close(done)) };
}

/** Run the CLI with GitHub and npm unreachable. Resolves `{ code, stdout, stderr, network }`, `network` what it asked. */
function cli(args, { cwd, env }) {
  const log = join(env.PRISM_HOME, `network-${Date.now()}-${Math.random().toString(16).slice(2)}.jsonl`);
  return new Promise((done) => {
    const child = spawn(process.execPath, ['--import', GUARD, CLI, ...args], { cwd, env: { ...env, NO_CENTRAL_HOSTS_LOG: log } });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('close', (code) => {
      const network = existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
      done({ code, stdout, stderr, network });
    });
  });
}

test('init, check, build and verify fetch Lean and LexLean from IPFS alone, with GitHub and npm unreachable', { timeout: 600000 }, async () => {
  const ipfs = await gateway({ [PINNED_OBJECTS_CID]: PINNED });
  try {
    const where = mkdtempSync(join(tmpdir(), 'prism-ipfs-offline-'));
    // A machine that holds nothing: an empty store, and the package's own copies set aside, so every pinned file is
    // fetched; and the one gateway this machine's kubo would be.
    const env = { ...process.env, PRISM_HOME: join(where, 'home'), PRISM_CODE_BUNDLED: '0', PRISM_IPFS_GATEWAYS: ipfs.origin };
    delete env.PRISM_KERNEL_DIR;
    delete env.PRISM_MODEL_KERNEL_DIR;
    delete env.PRISM_LEXLEAN_WASM;
    mkdirSync(env.PRISM_HOME, { recursive: true });
    const init = await cli(['init', 'offline-app'], { cwd: where, env });
    assert.equal(init.code, 0, init.stderr);
    assert.match(init.stdout, /the canonical template \d+ files of UOR-Foundation\/template, blake3:[0-9a-f]{64}/);
    assert.match(init.stdout, /push ipfs/);
    assert.deepEqual(init.network.filter((n) => n.fetch), [], 'init writes the template the package carries and fetches nothing');
    const app = join(where, 'offline-app');
    const runs = [];
    for (const verb of ['check', 'build', 'verify']) {
      const ran = await cli([verb, '--json'], { cwd: app, env });
      runs.push(ran);
      assert.equal(ran.code, 0, `${verb}: ${ran.stdout.slice(-2000)}${ran.stderr.slice(-2000)}`);
      assert.equal(JSON.parse(ran.stdout).ok, true, verb);
    }
    const network = [init, ...runs].flatMap((r) => r.network);
    assert.deepEqual(network.filter((n) => n.blocked), [], 'nothing asked GitHub or npm');
    const hosts = new Set(network.filter((n) => n.fetch).map((n) => new URL(n.fetch).origin));
    assert.deepEqual([...hosts], [ipfs.origin], 'every fetch went to the IPFS gateway');
    // Each pinned file was asked for once, by its label under the pinned objects, and kept by that label.
    const objects = ipfs.asked.map((u) => u.slice(`/ipfs/${PINNED_OBJECTS_CID}/`.length).replace(/\?.*$/, ''));
    assert.ok(objects.length > 0);
    assert.equal(new Set(objects).size, objects.length, 'nothing was fetched twice');
    for (const path of objects) assert.ok(existsSync(join(env.PRISM_HOME, 'kappa', 'pinned', ...path.split('/'))), path);
    assert.ok(existsSync(join(app, 'app', '.prism', 'build', 'offline-app.holo')));
  } finally {
    await ipfs.close();
  }
});

test('a gateway that gives other bytes is skipped for the next one, and a pinned file is never kept from it', { timeout: 600000 }, async () => {
  const liar = await gateway({ [PINNED_OBJECTS_CID]: PINNED }, { lie: new Set(readdirSync(PINNED).flatMap((d) => readdirSync(join(PINNED, d)).map((f) => `${d}/${f}`))) });
  const honest = await gateway({ [PINNED_OBJECTS_CID]: PINNED });
  try {
    const { ensureKernel, hasKernel } = await import('../src/journey/kernel-store.mjs');
    const env = { PRISM_HOME: mkdtempSync(join(tmpdir(), 'prism-ipfs-liar-')), PRISM_CODE_BUNDLED: '0', PRISM_IPFS_GATEWAYS: `${liar.origin} ${honest.origin}` };
    await ensureKernel({ env });
    assert.equal(hasKernel({ env }), true);
    assert.equal(liar.asked.length, 4);
    assert.equal(honest.asked.length, 4);
    // With the liar alone, nothing is kept.
    const alone = { PRISM_HOME: mkdtempSync(join(tmpdir(), 'prism-ipfs-liar-only-')), PRISM_CODE_BUNDLED: '0', PRISM_IPFS_GATEWAYS: liar.origin };
    await assert.rejects(ensureKernel({ env: alone }), (e) => e.code === 'kernel.unavailable' && /not the pinned ones/.test(e.message));
    assert.equal(hasKernel({ env: alone }), false);
  } finally {
    await liar.close();
    await honest.close();
  }
});

/** A release of a holospace page, pinned as src/holospace-release.json pins one, in `dir`. */
function release(dir) {
  const files = { 'space.html': '<!doctype html><title>space</title>', 'precache.json': '{"version":"r1","files":["./space.html"]}', 'kernels/kernel.json': `{"blake3":"blake3:${'1'.repeat(64)}"}` };
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(dir, ...path.split('/').slice(0, -1)), { recursive: true });
    writeFileSync(join(dir, ...path.split('/')), text);
  }
  const cid = 'bafybeigwybh27dowhjgt3gezvzicfs5lkpf2mdqxq27uu5rz4z2gwpyiqu';
  return { schema: 'prism-code/holospace-release-pin/1', version: 'r1', cid, files: Object.entries(files).map(([path, text]) => ({ path, bytes: Buffer.byteLength(text), blake3: kappa(new TextEncoder().encode(text)) })) };
}

test('run opens the app in the pinned holospace release from IPFS, each file admitted by its label, and nothing unpinned', { timeout: 120000 }, async () => {
  const where = mkdtempSync(join(tmpdir(), 'prism-ipfs-shell-'));
  const pin = release(join(where, 'release'));
  writeFileSync(join(where, 'release', 'extra.js'), 'not pinned');
  const ipfs = await gateway({ [pin.cid]: join(where, 'release') }, { lie: new Set(['kernels/kernel.json']) });
  const env = { PRISM_IPFS_GATEWAYS: ipfs.origin };
  const app = { name: 'shell', kind: 'holo', view: { files: new Map([['index.html', new TextEncoder().encode('<p>app</p>')]]), entry: 'index.html' }, capabilities: { set: null }, dispatch: async (b) => b, limits: {} };
  const holo = new TextEncoder().encode('a holo');
  const served = await serve(app, { holo, shell: { pin, dir: join(where, 'kept'), env, fetch: globalThis.fetch }, shellFreshMs: 0 });
  try {
    const base = new URL('/holospace/', served.url);
    const page = await fetch(new URL('space.html', base));
    assert.equal(page.status, 200);
    assert.equal(await page.text(), '<!doctype html><title>space</title>');
    // A file the gateway gives with other bytes is not served; a file the pin does not name is not asked for at all.
    assert.equal((await fetch(new URL('kernels/kernel.json', base))).status, 404);
    assert.equal((await fetch(new URL('extra.js', base))).status, 404);
    assert.ok(!ipfs.asked.some((u) => /\/extra\.js(\?|$)/.test(u)));
    // Only the pinned CID is asked for: the release whole, as one CAR, then a file of it on its own.
    assert.ok(ipfs.asked.every((u) => u.startsWith(`/ipfs/${pin.cid}/`) || u.startsWith(`/ipfs/${pin.cid}?`)), ipfs.asked.join(' '));
    // The whole release is not kept, since one file of it never came with its pinned bytes.
    await served.shellSynced;
    assert.equal(existsSync(join(where, 'kept', 'release.json')), false);
  } finally {
    await served.close();
    await ipfs.close();
  }
});

test('a holo shared on IPFS resolves from a holo link naming its store, taken only as its label', async () => {
  const where = mkdtempSync(join(tmpdir(), 'prism-ipfs-share-'));
  const holo = new TextEncoder().encode('the bytes of a holo');
  const label = kappa(holo);
  for (const [path, bytes] of storeFiles(holo)) {
    mkdirSync(join(where, 'store', ...path.split('/').slice(0, -1)), { recursive: true });
    writeFileSync(join(where, 'store', ...path.split('/')), bytes);
  }
  const cid = PINNED_OBJECTS_CID; // Any CIDv1: the stand-in gateway serves the folder under it.
  const ipfs = await gateway({ [cid]: join(where, 'store') });
  try {
    const env = { PRISM_HOME: join(where, 'home'), PRISM_IPFS_GATEWAYS: ipfs.origin };
    const found = await resolveHoloLink(`holo://${label}?from=ipfs:${cid}`, { env });
    assert.equal(found.label, label);
    assert.deepEqual(Buffer.from(found.bytes), Buffer.from(holo));
    assert.equal(found.store, storeUrl(`ipfs:${cid}`));
    await assert.rejects(resolveHoloLink(`holo://blake3:${'2'.repeat(64)}?from=ipfs:${cid}`, { env }), { code: 'holo.unresolved' });
  } finally {
    await ipfs.close();
  }
});

test('run serves the pinned release\'s IDE from IPFS beside the page, each file only as its BLAKE3 label', { timeout: 120000 }, async () => {
  const where = mkdtempSync(join(tmpdir(), 'prism-ipfs-ide-'));
  const pin = release(join(where, 'release'));
  const good = new TextEncoder().encode('an IDE file');
  const label = kappa(good);
  const forged = `blake3:${'3'.repeat(64)}`;
  mkdirSync(join(where, 'ide', 'kappa'), { recursive: true });
  writeFileSync(join(where, 'ide', 'kappa', label.slice(7)), good);
  writeFileSync(join(where, 'ide', 'kappa', forged.slice(7)), 'not the bytes of that label');
  const ideCid = 'bafybeiebrb53uttgzq6twewhebhs4r6yhiqi4knknnogsvqutnvcaiab5y';
  pin.ide = { label, cid: ideCid };
  const ipfs = await gateway({ [pin.cid]: join(where, 'release'), [ideCid]: join(where, 'ide') });
  const app = { name: 'ide', kind: 'holo', view: { files: new Map([['index.html', new TextEncoder().encode('<p>app</p>')]]), entry: 'index.html' }, capabilities: { set: null }, dispatch: async (b) => b, limits: {} };
  const served = await serve(app, { holo: new TextEncoder().encode('a holo'), shell: { pin, dir: join(where, 'kept'), env: { PRISM_IPFS_GATEWAYS: ipfs.origin } }, shellFreshMs: 0 });
  try {
    const base = new URL('/holospace/', served.url);
    const named = await (await fetch(new URL('ide.json', base))).json();
    // Another origin than the page's: holospace opens an IDE only from one.
    assert.deepEqual(named, { label, source: new URL('_ide/', base).href.replace('127.0.0.1', 'localhost'), store: 'kappa/' });
    const file = await fetch(new URL(`_ide/kappa/${label.slice(7)}`, base));
    assert.equal(file.status, 200);
    assert.equal(await file.text(), 'an IDE file');
    assert.equal((await fetch(new URL(`_ide/kappa/${forged.slice(7)}`, base))).status, 404);
    assert.ok(existsSync(join(where, 'kept', 'ide', label.slice(7))));
    assert.ok(!existsSync(join(where, 'kept', 'ide', forged.slice(7))));
  } finally {
    await served.close();
    await ipfs.close();
  }
});

test('a gateway that throttles (429) is asked again after its Retry-After, up to three times, before the next', { timeout: 60000 }, async () => {
  const { fetchFromIpfs } = await import('../src/journey/ipfs.mjs');
  const bytes = new TextEncoder().encode('pinned bytes');
  const label = kappa(bytes);
  const answer = (status) => new Response(status === 200 ? bytes : null, { status, headers: { 'retry-after': '1' } });
  const fake = (statuses) => {
    const asked = [];
    return { asked, fetch: async (url) => (asked.push(String(url)), answer(statuses[Math.min(asked.length - 1, statuses.length - 1)])) };
  };
  const env = { PRISM_IPFS_GATEWAYS: 'http://127.0.0.1:1' };
  const busy = fake([429, 429, 200]);
  const got = await fetchFromIpfs(PINNED_OBJECTS_CID, 'x', { env, fetch: busy.fetch, admit: (b) => kappa(b) === label });
  assert.deepEqual(Buffer.from(got.bytes), Buffer.from(bytes));
  assert.equal(busy.asked.length, 3);
  const never = fake([429]);
  const none = await fetchFromIpfs(PINNED_OBJECTS_CID, 'x', { env, fetch: never.fetch, admit: (b) => kappa(b) === label });
  assert.equal(none.bytes, null);
  assert.equal(never.asked.length, 4, 'one request and three more, then the next gateway');
});
