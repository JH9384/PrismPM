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
