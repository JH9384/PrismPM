// A build pinned by its label (holospace-ide/1): the site's worker serves /b/<listing hex>/<path> from kappa/ by label
// alone, run here exactly as published against a network and stores held in memory.
// Usage: node ide/tools/pinned-build-test.mjs
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { kappa } from '../../src/blake3.mjs';
import { bootPage, offlineListing, workerSource } from './build-offline-site.mjs';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const enc = new TextEncoder();
const ROOT = 'https://site.example/prismpm/';
const hexOf = (label) => label.slice('blake3:'.length);

/** A build: its files, its listing's bytes and label, and the kappa/ store that holds both by label. */
function build(files, commit = 'c1') {
  const listing = { schema: 'prism-ide/offline-site/1', commit, files: Object.fromEntries(Object.entries(files).map(([path, body]) => [path, { kappa: kappa(enc.encode(body)), bytes: enc.encode(body).length }])) };
  const bytes = enc.encode(JSON.stringify(listing) + '\n');
  const label = kappa(bytes);
  const store = { ['kappa/' + hexOf(label)]: bytes };
  for (const body of Object.values(files)) store['kappa/' + hexOf(kappa(enc.encode(body)))] = enc.encode(body);
  return { label, hex: hexOf(label), listing, bytes, store };
}

/** The worker, on a site that serves `site` ({ path: bytes }) and nothing by any other path. Caches are kept apart by name. */
function start(site) {
  const world = { site: { ...site }, online: true, asked: [], caches: new Map(), handlers: {} };
  const storeOf = (name) => {
    if (!world.caches.has(name)) world.caches.set(name, new Map());
    const held = world.caches.get(name);
    return {
      async match(key) { const kept = held.get(String(key.url ?? key)); return kept ? new Response(kept.bytes.slice(), { headers: kept.headers }) : undefined; },
      async put(key, response) { held.set(String(key), { bytes: new Uint8Array(await response.arrayBuffer()), headers: Object.fromEntries(response.headers) }); },
      async delete(key) { return held.delete(String(key.url ?? key)); },
      async keys() { return [...held.keys()].map((url) => ({ url })); },
    };
  };
  const fetchFake = async (request) => {
    const url = new URL(typeof request === 'string' ? request : request.url);
    world.asked.push(url.href);
    if (!world.online) throw new TypeError('Failed to fetch');
    const path = decodeURIComponent(url.pathname.slice(new URL(ROOT).pathname.length));
    if (!(path in world.site)) return new Response('<p>GitHub Pages 404</p>', { status: 404, headers: { 'content-type': 'text/html' } });
    // A static host serves a file with no ending as bytes of no known type.
    return new Response(world.site[path].slice(), { headers: { 'content-type': 'application/octet-stream' } });
  };
  const self = { location: { href: ROOT + 'sw.js' }, addEventListener: (type, handler) => { world.handlers[type] = handler; }, skipWaiting() {}, clients: { claim: async () => {} } };
  vm.runInNewContext(workerSource(), { self, caches: { open: async (name) => storeOf(name) }, fetch: fetchFake, Response, URL, TextEncoder, TextDecoder, Uint8Array, Uint32Array, AbortController, setTimeout, clearTimeout, JSON, Set, Map, Object, Array, Number, decodeURIComponent, console });
  world.get = (path, { navigate = false } = {}) => new Promise((resolve, reject) => {
    let answered = false;
    world.handlers.fetch({ request: { url: ROOT + path, method: 'GET', mode: navigate ? 'navigate' : 'cors' }, respondWith: (promise) => { answered = true; promise.then(resolve, reject); } });
    if (!answered) reject(new Error('the worker did not answer'));
  });
  world.pinned = () => world.caches.get('prism-ide-pinned-1') ?? new Map();
  return world;
}

const files = {
  'edit/ide/index.html': '<!doctype html><script type="module" src="./assets/main.js"></script>',
  'edit/ide/assets/main.js': 'import "./chunk.js"; new Worker(new URL("../../lexlean-worker.mjs", import.meta.url), { type: "module" });',
  'edit/ide/assets/chunk.js': 'export const chunk = 1;',
  'edit/lexlean-worker.mjs': 'export const worker = 1;',
  'edit/lexlean.wasm.gz': 'not really gzip',
};
const one = build(files);
const flip = (bytes, at = 0) => { const copy = bytes.slice(); copy[at] ^= 1; return copy; };

// A pinned build's page and files are served by label, each with the type its listed path names, and nothing under
// /b/ is asked of the network by path. Asked again, they come from the browser's store.
{
  const w = start(one.store);
  const page = await w.get(`b/${one.hex}/edit/ide/index.html#host=holospace-ide/1`, { navigate: true });
  assert.equal(page.status, 200);
  assert.equal(await page.text(), files['edit/ide/index.html']);
  assert.equal(page.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.equal(page.headers.get('x-prism-kappa'), 'fetched');
  // A folder stands for its index.html; a query is no part of the path.
  assert.equal(await (await w.get(`b/${one.hex}/edit/ide/?prism-boot=1`, { navigate: true })).text(), files['edit/ide/index.html']);
  const script = await w.get(`b/${one.hex}/edit/ide/assets/main.js`);
  assert.equal(script.headers.get('content-type'), 'text/javascript; charset=utf-8', 'a module is served as JavaScript, whatever kappa/ says');
  assert.equal((await w.get(`b/${one.hex}/edit/lexlean-worker.mjs`)).headers.get('content-type'), 'text/javascript; charset=utf-8');
  assert.equal((await w.get(`b/${one.hex}/edit/lexlean.wasm.gz`)).headers.get('content-type'), 'application/gzip');
  assert.ok(w.asked.every((address) => address.startsWith(ROOT + 'kappa/')), `only kappa/ was asked: ${w.asked.join(', ')}`);
  w.asked.length = 0;
  const again = await w.get(`b/${one.hex}/edit/ide/assets/main.js`);
  assert.equal(again.headers.get('x-prism-kappa'), 'kept');
  assert.equal(await again.text(), files['edit/ide/assets/main.js']);
  assert.deepEqual(w.asked, [], 'a kept file asks the network for nothing');
  // With the network off, what was taken still opens.
  w.online = false;
  assert.equal((await w.get(`b/${one.hex}/edit/ide/index.html`, { navigate: true })).status, 200);
}

// A page under /b/<hex>/ resolves what it names relatively to the same build: its scripts, its workers, and the
// edit folder the page reaches as ../ (model-editor.js, EDIT).
{
  const page = new URL(`b/${one.hex}/edit/ide/index.html#host=holospace-ide/1`, ROOT);
  assert.equal(new URL('./assets/main.js', page).href, `${ROOT}b/${one.hex}/edit/ide/assets/main.js`);
  assert.equal(new URL('../', page).href, `${ROOT}b/${one.hex}/edit/`);
  assert.equal(new URL('../../lexlean-worker.mjs', new URL('./assets/main.js', page)).href, `${ROOT}b/${one.hex}/edit/lexlean-worker.mjs`);
}

// A path the listing does not name is 404, and so is a build the site does not keep. Neither goes to the network by path.
{
  const w = start({ ...one.store, [`b/${one.hex}/edit/extra.js`]: enc.encode('unchecked') });
  const missing = await w.get(`b/${one.hex}/edit/extra.js`);
  assert.equal(missing.status, 404);
  assert.equal(missing.headers.get('x-prism-kappa'), 'unlisted');
  assert.doesNotMatch(await missing.text(), /unchecked/);
  assert.equal((await w.get(`b/${one.hex}/edit%2F..%2Fedit/ide/index.html`)).status, 404, 'a path that leaves its folder is no file of the build');
  const other = await w.get(`b/${'0'.repeat(64)}/edit/ide/index.html`, { navigate: true });
  assert.equal(other.status, 404);
  assert.match(await other.text(), /keeps no build blake3:0{64}/);
  assert.ok(w.asked.every((address) => address.startsWith(ROOT + 'kappa/')));
}

// Planted defect: the site holds the listing with one byte flipped at its label. It is refused: no file of the build
// is served, and nothing of it is kept.
{
  const w = start({ ...one.store, ['kappa/' + one.hex]: flip(one.bytes, 20) });
  const page = await w.get(`b/${one.hex}/edit/ide/index.html`, { navigate: true });
  assert.equal(page.status, 502);
  assert.equal(page.headers.get('x-prism-kappa'), 'refused');
  const said = await page.text();
  assert.match(said, new RegExp(`^The listing of the build ${one.label}: the bytes received are blake3:[0-9a-f]{64}, not ${one.label}\\. Nothing was served\\.\\n$`));
  assert.equal((await w.get(`b/${one.hex}/edit/ide/assets/main.js`)).status, 502);
  assert.equal(w.pinned().size, 0, 'a refused listing is not kept');
  // Asked for twice, the second time past any cache in between, and never by path.
  assert.equal(w.asked.filter((address) => address.startsWith(`${ROOT}kappa/${one.hex}`)).length, 4);
}

// Planted defect: one file at its label is other bytes, one byte flipped. That file is refused, not kept; the
// build's other files are still served.
{
  const target = 'edit/ide/assets/main.js';
  const at = 'kappa/' + hexOf(one.listing.files[target].kappa);
  const w = start({ ...one.store, [at]: flip(one.store[at], 3) });
  const refused = await w.get(`b/${one.hex}/${target}`);
  assert.equal(refused.status, 502);
  assert.equal(refused.headers.get('x-prism-kappa'), 'refused');
  const said = await refused.text();
  assert.match(said, new RegExp(`^edit/ide/assets/main\\.js: the bytes received are blake3:[0-9a-f]{64}, not the ${one.listing.files[target].kappa} the build ${one.label.replace('blake3:', 'blake3:')} names\\. Nothing was served\\.\\n$`));
  assert.doesNotMatch(said, /Worker/, 'none of the refused bytes reach the page');
  assert.ok(![...w.pinned().keys()].some((key) => key.endsWith(hexOf(one.listing.files[target].kappa))), 'refused bytes are not kept');
  assert.equal((await w.get(`b/${one.hex}/edit/ide/index.html`, { navigate: true })).status, 200);
  assert.equal((await w.get(`b/${one.hex}/edit/ide/assets/chunk.js`)).status, 200);
}

// Planted defect: a kept file altered in the browser's store by one byte is not served from it. Online it is taken
// again by label; offline the page is told it is not kept.
{
  const w = start(one.store);
  const target = 'edit/ide/assets/chunk.js';
  await w.get(`b/${one.hex}/${target}`);
  const key = `${ROOT}__pinned__/${hexOf(one.listing.files[target].kappa)}`;
  w.pinned().get(key).bytes[0] ^= 1;
  const again = await w.get(`b/${one.hex}/${target}`);
  assert.equal(again.headers.get('x-prism-kappa'), 'fetched');
  assert.equal(await again.text(), files[target]);
  w.pinned().get(key).bytes[0] ^= 1;
  w.online = false;
  const gone = await w.get(`b/${one.hex}/${target}`);
  assert.equal(gone.status, 504);
  assert.equal(gone.headers.get('x-prism-kappa'), 'absent');
}

// Two builds side by side: each address is its own build's, and a new deployment of the site (the worker taking up a
// newer listing for the paths it serves by path) drops nothing of a pinned build.
{
  const two = build({ ...files, 'edit/ide/assets/chunk.js': 'export const chunk = 2;' }, 'c2');
  const w = start({ ...one.store, ...two.store, 'offline.json': two.bytes });
  assert.equal(await (await w.get(`b/${one.hex}/edit/ide/assets/chunk.js`)).text(), 'export const chunk = 1;');
  assert.equal(await (await w.get(`b/${two.hex}/edit/ide/assets/chunk.js`)).text(), 'export const chunk = 2;');
  const held = w.pinned().size;
  for (const [path, body] of Object.entries(files)) w.site[path] = enc.encode(body);
  await w.get('edit/ide/index.html', { navigate: true });
  await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal(w.pinned().size, held, 'the site\'s own listing being taken up does not touch the pinned store');
}

// The first visit, before the worker serves the site: the host answers 404.html, which registers the worker at the
// site's root and loads the same address again once it is active. It is not itself listed.
{
  const page = bootPage();
  const script = page.split('<script>')[1].split('</script>')[0];
  const run = (href, { serviceWorker = true, active = true } = {}) => {
    const url = new URL(href);
    const seen = { registered: null, replaced: null, said: null };
    const said = { set textContent(text) { seen.said = text; } };
    const navigator = serviceWorker ? { serviceWorker: { register: async (at, options) => { seen.registered = { at, scope: options.scope }; }, ready: active ? Promise.resolve({}) : new Promise(() => {}), controller: null } } : {};
    const location = { pathname: url.pathname, search: url.search, href: url.href, replace: (to) => { seen.replaced = to; } };
    vm.runInNewContext(script, { document: { getElementById: () => said }, navigator, location, URL, URLSearchParams, Promise, setTimeout, String, Error });
    return seen;
  };
  const first = run(`${ROOT}b/${one.hex}/edit/ide/index.html#host=holospace-ide/1`);
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.deepEqual(first.registered, { at: '/prismpm/sw.js', scope: '/prismpm/' });
  assert.equal(first.replaced, `${ROOT}b/${one.hex}/edit/ide/index.html?prism-boot=1#host=holospace-ide/1`, 'the same address, its hash kept');
  // Loaded once more and still not served: said, not looped on.
  const second = run(`${ROOT}b/${one.hex}/edit/ide/index.html?prism-boot=1#host=holospace-ide/1`);
  assert.equal(second.registered, null);
  assert.equal(second.replaced, null);
  assert.match(second.said, /could not be opened/);
  // Elsewhere it is a plain 404, and with no service worker it says why.
  assert.equal(run(`${ROOT}nothing/here`).registered, null);
  assert.match(run(`${ROOT}b/${one.hex}/edit/ide/`, { serviceWorker: false }).said, /no service worker/);
  const dir = mkdtempSync(join(tmpdir(), 'pinned-'));
  try {
    writeFileSync(join(dir, '404.html'), page);
    writeFileSync(join(dir, 'index.html'), 'x');
    assert.deepEqual(Object.keys(offlineListing(dir, 'c').files), ['index.html'], '404.html is not a listed file');
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

console.log('pinned-build: /b/<label>/ serves only the listing that is its label and only files that are the labels it names; a flipped byte in either is refused, and the first visit boots through 404.html');
