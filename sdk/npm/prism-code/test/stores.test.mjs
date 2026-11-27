// Prism stores and holo links (src/journey/stores.mjs): holo://blake3:<hex> resolves over the stores the link names and
// those this machine knows, and only bytes that are the label are ever taken.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { kappa } from '../src/blake3.mjs';
import { holoFile, holoLink, knownStores, learnStore, parseHoloLink, resolveHoloLink, storeName, storeSync, storeUrl } from '../src/journey/stores.mjs';

const holo = new TextEncoder().encode('a holo, for the test');
const label = kappa(holo);
const hex = label.slice(7);
const home = () => ({ PRISM_HOME: mkdtempSync(join(tmpdir(), 'home-')) });

/** Stores on raw.githubusercontent.com, each a map of path to bytes; every request is recorded. */
function stores(files) {
  const asked = [];
  const fetch = async (url) => {
    asked.push(url);
    const u = new URL(url);
    for (const [base, held] of Object.entries(files)) {
      if (!url.startsWith(base)) continue;
      const bytes = held[u.pathname.slice(new URL(base).pathname.length)];
      return bytes ? { ok: true, status: 200, headers: new Headers(), arrayBuffer: async () => bytes.slice().buffer } : { ok: false, status: 404, headers: new Headers() };
    }
    return { ok: false, status: 404, headers: new Headers() };
  };
  return { fetch, asked };
}

test('a store is github:<owner>/<repo>[@<branch>] or an https address, and is named back the short way', () => {
  assert.equal(storeUrl('github:me/apps'), 'https://raw.githubusercontent.com/me/apps/HEAD/');
  assert.equal(storeUrl('github:me/apps@pages'), 'https://raw.githubusercontent.com/me/apps/pages/');
  assert.equal(storeUrl('https://example.org/store'), 'https://example.org/store/');
  assert.equal(storeUrl('http://example.org/store/'), null, 'not https');
  assert.equal(storeUrl('github:me/..'), null);
  assert.equal(storeName(storeUrl('github:me/apps')), 'github:me/apps');
  assert.equal(storeName(storeUrl('github:me/apps@pages')), 'github:me/apps@pages');
  assert.equal(storeName('https://example.org/store/'), 'https://example.org/store/');
});

test('a holo link is holo://blake3:<hex>, with the stores it is kept in, and reads back as written', () => {
  const link = holoLink(label, [storeUrl('github:me/apps')]);
  assert.equal(link, `holo://${label}?from=github:me/apps`);
  assert.deepEqual(parseHoloLink(link), { label, stores: [storeUrl('github:me/apps')] });
  assert.deepEqual(parseHoloLink(`holo://${label}`), { label, stores: [] });
  assert.equal(holoLink(label), `holo://${label}`);
  for (const bad of [`holo://sha256:${hex}`, `holo://${label.slice(0, 20)}`, `holo://${label}?to=github:me/apps`, `holo://${label}?from=http://example.org/`, `https://${label}`]) {
    assert.throws(() => parseHoloLink(bad), { code: 'holo.link' }, bad);
  }
});

test('a link resolves to the first bytes that are its label: a store that serves other bytes is skipped', async () => {
  const env = home();
  const forged = storeUrl('github:forger/apps');
  const good = storeUrl('github:me/apps');
  const s = stores({ [forged]: { [hex]: new TextEncoder().encode('other bytes') }, [good]: { [hex]: holo } });
  const found = await resolveHoloLink(`holo://${label}?from=github:forger/apps&from=github:me/apps`, { env, fetch: s.fetch });
  assert.deepEqual(found.bytes, holo);
  assert.equal(found.store, good);
  assert.deepEqual(s.asked, [`${forged}${hex}`, `${good}${hex}`]);
  // The store it came from is known now: the label alone resolves on this machine.
  assert.deepEqual(knownStores({ env }), [good]);
  const again = await resolveHoloLink(`holo://${label}`, { env, fetch: s.fetch });
  assert.equal(again.store, good);
  const { file } = await holoFile(`holo://${label}`, { env, fetch: s.fetch });
  assert.deepEqual(new Uint8Array(readFileSync(file)), holo);
});

test('a link no store holds is refused by name, and a link with no store anywhere asks nothing', async () => {
  const env = home();
  const s = stores({ [storeUrl('github:me/apps')]: {} });
  await assert.rejects(resolveHoloLink(`holo://${label}?from=github:me/apps`, { env, fetch: s.fetch }), { code: 'holo.unresolved' });
  const none = stores({});
  await assert.rejects(resolveHoloLink(`holo://${label}`, { env, fetch: none.fetch }), { code: 'holo.unresolved' });
  assert.deepEqual(none.asked, []);
  assert.equal(existsSync(join(env.PRISM_HOME, 'stores.json')), false, 'nothing learned from nothing found');
});

test('a store outside the serverless boundary is never asked', async () => {
  const asked = [];
  const sync = storeSync(['https://example.org/store/'], { fetch: async (url) => { asked.push(url); return { ok: true, status: 200, headers: new Headers(), arrayBuffer: async () => holo.slice().buffer }; } });
  assert.equal(await sync.fetch(label), null);
  assert.deepEqual(asked, []);
});

test('the stores this machine knows: PRISM_STORES, then those it learned, most recent first', () => {
  const env = home();
  learnStore(storeUrl('github:a/one'), { env });
  learnStore(storeUrl('github:b/two'), { env });
  learnStore(storeUrl('github:a/one'), { env });
  assert.deepEqual(knownStores({ env }), [storeUrl('github:a/one'), storeUrl('github:b/two')]);
  assert.deepEqual(knownStores({ env: { ...env, PRISM_STORES: 'github:c/three, github:b/two' } }), [storeUrl('github:c/three'), storeUrl('github:b/two'), storeUrl('github:a/one')]);
  learnStore(storeUrl('github:d/four'), { env: { ...env, PRISM_KAPPA: '0' } });
  assert.equal(knownStores({ env }).length, 2, 'PRISM_KAPPA=0 keeps nothing');
});

test("a derivation in a store leads to a label: derived/<hex of the key>", async () => {
  const store = storeUrl('github:me/apps');
  const key = kappa(new TextEncoder().encode('a key'));
  const s = stores({ [store]: { [`derived/${key.slice(7)}`]: new TextEncoder().encode(`${label}\n`), [hex]: holo } });
  const sync = storeSync([store], { fetch: s.fetch });
  assert.deepEqual(await sync.bound(key), { label, store });
  assert.equal(await sync.bound(kappa(new TextEncoder().encode('another key'))), null);
});

test('an app\'s name resolves through the registry\'s record, and only to the bytes of the label it names', async () => {
  const { namedHoloFile, isAppName } = await import('../src/journey/stores.mjs');
  const { kappa } = await import('../src/blake3.mjs');
  const { mkdtempSync, readFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  assert.deepEqual(['me/app', 'Me/My.App_1', 'me', 'me/app/more', './me/app', 'me/..', '-me/app'].map(isAppName), [true, true, false, false, false, false, false]);
  const bytes = new TextEncoder().encode('a holo');
  const label = kappa(bytes);
  const registry = 'https://uor-foundation.github.io/prism-registry/names/';
  const holo = `https://uor-foundation.github.io/prism-registry/holo/${label.slice(7)}.holo`;
  const record = { spec: 'prism/name/1', name: 'me/app', address: label, holo: { url: holo } };
  let served;
  const asked = [];
  const fetch = async (url) => { asked.push(String(url)); const body = served.get(String(url)); return body ? new Response(body) : new Response('', { status: 404 }); };
  const home = mkdtempSync(join(tmpdir(), 'prism-name-'));
  const env = { PRISM_HOME: home };
  try {
    served = new Map([[`${registry}me/app.json`, JSON.stringify(record)], [holo, bytes]]);
    // A name is asked in lower case, as the registry writes it: one record, then the holo it names.
    const found = await namedHoloFile('Me/App', { env, fetch });
    assert.equal(found.label, label);
    assert.deepEqual(new Uint8Array(readFileSync(found.file)), bytes);
    assert.deepEqual(asked, [`${registry}me/app.json`, holo]);
    // Planted defects: other bytes under the label, a record for another name, no record, and a name that is not one.
    served = new Map([[`${registry}me/app.json`, JSON.stringify(record)], [holo, new TextEncoder().encode('other bytes')]]);
    await assert.rejects(namedHoloFile('me/app', { env, fetch }), { code: 'holo.unresolved' });
    served = new Map([[`${registry}me/app.json`, JSON.stringify({ ...record, name: 'you/app' })], [holo, bytes]]);
    await assert.rejects(namedHoloFile('me/app', { env, fetch }), { code: 'holo.unresolved' });
    served = new Map();
    await assert.rejects(namedHoloFile('me/app', { env, fetch }), { code: 'holo.unresolved' });
    await assert.rejects(namedHoloFile('me', { env, fetch }), { code: 'holo.link' });
    // A record that points outside the serverless boundary is refused before a byte is asked of that host.
    served = new Map([[`${registry}me/app.json`, JSON.stringify({ ...record, holo: { url: 'https://example.com/a.holo' } })]]);
    await assert.rejects(namedHoloFile('me/app', { env, fetch }), { code: 'build.host-not-allowed' });
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});
