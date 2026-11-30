/**
 * Prism stores, and the one link that names a holo in any of them: `holo://blake3:<hex>`.
 *
 * A Prism store is a folder of objects named by the hex of their BLAKE3 κ-label, served as static files: what
 * `prism-code push github:<owner>/<repo>` writes to a public repository, read from raw.githubusercontent.com. A
 * derivation, such as a model's proofs by their key (proof-cache.mjs), is kept beside the objects as
 * `derived/<hex of the key>`, a file that holds the label it leads to.
 *
 * A link names the holo by its label alone. What resolves it follows Hologram's KappaSync (hologram-space,
 * substrate.rs): the stores are asked in order and the first bytes that re-derive to the label are taken; bytes
 * that do not are skipped, never trusted. The stores asked are those the link names (`?from=<store>`, any number),
 * then those this machine knows: each store `push` wrote to or a link was opened from (`$PRISM_HOME/stores.json`)
 * and those `PRISM_STORES` names. Where the bytes came from decides nothing: the label in the link decides, and the
 * holo is then judged as every holo is.
 *
 *   holo://blake3:<64 hex>[?from=ipfs:<cid>][&from=github:<owner>/<repo>[@<branch>]][&from=https://<store>/]
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismCodeError } from '../errors.mjs';
import { kappa } from '../blake3.mjs';
import { prismHome } from '../home.mjs';
import { buildFetch } from './hosts.mjs';
import { CID, ipfsUrls, readGateway } from './ipfs.mjs';
import { writeAtomic } from './kappa-store.mjs';

const RAW = 'https://raw.githubusercontent.com/';
const LABEL = /^blake3:[0-9a-f]{64}$/;
const GITHUB = /^github:([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100})(?:@([A-Za-z0-9._/-]{1,200}))?$/;
const enc = new TextEncoder();
const dec = new TextDecoder();

const fail = (code, message) => {
  throw new PrismCodeError(code, message);
};

/**
 * The address of a store, ending in `/`: `ipfs:<cid>` is that IPFS directory, `ipfs://<cid>/`, read through the
 * gateways; `github:<owner>/<repo>[@<branch>]` is that repository on raw.githubusercontent.com (its default branch,
 * `HEAD`, with no branch); and an https address is itself. Null for anything else.
 */
export function storeUrl(reference) {
  const text = String(reference ?? '').trim();
  // `ipfs:<cid>` is an IPFS directory: kept as `ipfs://<cid>/` and read through the gateways (journey/ipfs.mjs).
  const i = /^ipfs:(?:\/\/)?([^/?#]+)\/?$/.exec(text);
  if (i) return CID.test(i[1]) ? `ipfs://${i[1]}/` : null;
  const g = GITHUB.exec(text);
  if (g) return g[2] === '.' || g[2] === '..' ? null : `${RAW}${g[1]}/${g[2]}/${g[3] ?? 'HEAD'}/`;
  let u;
  try {
    u = new URL(text);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash) return null;
  return u.href.endsWith('/') ? u.href : `${u.href}/`;
}

/** The shortest name of a store: `github:<owner>/<repo>[@<branch>]` for a repository on raw.githubusercontent.com, else its address. */
export function storeName(url) {
  const i = /^ipfs:\/\/([^/]+)\/$/.exec(url);
  if (i) return `ipfs:${i[1]}`;
  const m = /^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/(.+)\/$/.exec(url);
  if (!m) return url;
  const name = `github:${m[1]}/${m[2]}${m[3] === 'HEAD' ? '' : `@${m[3]}`}`;
  return storeUrl(name) === url ? name : url;
}

/** Whether `text` is written as a holo link: it begins `holo://`. */
export const isHoloLink = (text) => typeof text === 'string' && text.startsWith('holo://');

/**
 * A holo link read: `{ label, stores }`, the stores as addresses (`storeUrl`). Throws `holo.link` for a link that is
 * not `holo://blake3:<64 hex>` with only `from` stores after it.
 */
export function parseHoloLink(text) {
  const m = /^holo:\/\/(blake3:[0-9a-f]{64})\/?(?:\?(.*))?$/.exec(String(text ?? ''));
  if (!m) fail('holo.link', `${text} is not a holo link: holo://blake3:<64 hex digits>, with ?from=<store> to name where it is kept`);
  const stores = [];
  for (const [name, value] of new URLSearchParams(m[2] ?? '')) {
    if (name !== 'from') fail('holo.link', `a holo link takes only from=<store>, not ${name}`);
    const url = storeUrl(value);
    if (!url) fail('holo.link', `${value} is not a store: ipfs:<cid>, github:<owner>/<repo>[@<branch>], or an https address`);
    if (!stores.includes(url)) stores.push(url);
  }
  return { label: m[1], stores };
}

/** The link that names the holo `label`, with the stores it is kept in. */
export function holoLink(label, stores = []) {
  if (!LABEL.test(label)) fail('holo.link', `${label} is not a BLAKE3 label`);
  const from = stores.map((store) => `from=${encodeURIComponent(storeName(store)).replace(/%3A/g, ':').replace(/%2F/g, '/').replace(/%40/g, '@')}`);
  return `holo://${label}${from.length ? `?${from.join('&')}` : ''}`;
}

/** Where a file of a store is read: an `ipfs://<cid>/<path>` on each gateway in turn, any other address as it is. */
export function gatewayUrls(url, env = process.env) {
  const i = /^ipfs:\/\/([^/]+)\/(.*)$/.exec(url);
  return i ? ipfsUrls(i[1], i[2], env) : [url];
}

const storesFile = (env) => join(prismHome(env), 'stores.json');

/** The stores this machine knows, in order: those `PRISM_STORES` names (by space or comma), then those it learned. */
export function knownStores({ env = process.env } = {}) {
  const named = String(env.PRISM_STORES ?? '').split(/[\s,]+/).filter(Boolean).map(storeUrl).filter(Boolean);
  let learned = [];
  try {
    const file = storesFile(env);
    if (existsSync(file)) learned = JSON.parse(readFileSync(file, 'utf8')).stores.map(storeUrl).filter(Boolean);
  } catch {
    // A file that does not read is no store known.
  }
  return [...new Set([...named, ...learned])];
}

/** Remember `url` as a store this machine knows, most recent first. A store already known moves to the front. */
export function learnStore(url, { env = process.env } = {}) {
  if (!storeUrl(url) || env.PRISM_KAPPA === '0') return;
  const learned = knownStores({ env: { ...env, PRISM_STORES: '' } }).filter((known) => known !== url);
  try {
    writeAtomic(storesFile(env), enc.encode(`${JSON.stringify({ schema: 'prism/stores/1', stores: [url, ...learned].slice(0, 64) }, null, 2)}\n`));
  } catch {
    // Not remembered: the link still names the store.
  }
}

/**
 * KappaSync over Prism stores (Hologram's `fetch`, as `HttpKappaSync` does it over gateways): `fetch(label)` asks
 * each store in order and resolves `{ bytes, store }` for the first bytes that re-derive to `label`, or null when no
 * store holds them. `bound(key)` resolves the label a derivation key leads to in the first store that has one, with
 * that store, or null. A store that does not answer, or answers with other bytes, is skipped. Every read is a plain
 * HTTPS GET within the serverless boundary (hosts.mjs).
 */
export function storeSync(stores, { fetch = globalThis.fetch, timeout = 15000, env = process.env } = {}) {
  const get = buildFetch({ fetch, env });
  const read = async (url) => {
    // An IPFS store is read as a CAR through each gateway in turn (ipfs.mjs, readGateway); any other as a plain GET.
    if (url.startsWith('ipfs://')) {
      for (const at of gatewayUrls(url, env)) {
        const bytes = await readGateway(get, at, { timeout }).catch(() => null);
        if (bytes) return bytes;
      }
      return null;
    }
    try {
      const response = await get(url, { signal: AbortSignal.timeout(timeout) });
      return response.ok ? new Uint8Array(await response.arrayBuffer()) : null;
    } catch {
      return null;
    }
  };
  return {
    stores: [...stores],
    async fetch(label) {
      if (!LABEL.test(label)) return null;
      for (const store of stores) {
        const bytes = await read(new URL(label.slice(7), store).href);
        if (bytes && kappa(bytes) === label) return { bytes, store };
      }
      return null;
    },
    async bound(key) {
      if (!LABEL.test(key)) return null;
      for (const store of stores) {
        const bytes = await read(new URL(`derived/${key.slice(7)}`, store).href);
        const label = bytes ? dec.decode(bytes).trim() : '';
        if (LABEL.test(label)) return { label, store };
      }
      return null;
    },
  };
}

/**
 * The holo a link names, from the stores it names and then those this machine knows. Resolves `{ label, bytes,
 * store }`; throws `holo.unresolved` when no store holds bytes that are its label. The store it came from is learned.
 */
export async function resolveHoloLink(link, { env = process.env, fetch = globalThis.fetch } = {}) {
  const { label, stores } = parseHoloLink(link);
  const asked = [...new Set([...stores, ...knownStores({ env })])];
  if (asked.length === 0) fail('holo.unresolved', `no store is known here for ${label}: open a link that names one (holo://${label}?from=github:<owner>/<repo>), or name it in PRISM_STORES`);
  const found = await storeSync(asked, { fetch, env }).fetch(label);
  if (!found) fail('holo.unresolved', `none of the ${asked.length} stores asked holds ${label} (${asked.map(storeName).join(', ')}); bytes that are not that label are never taken`);
  learnStore(found.store, { env });
  return { label, ...found };
}

/** The holo a link names, as a file on this machine (`$PRISM_HOME/holos/<hex>.holo`), resolved as `resolveHoloLink` does. */
export async function holoFile(link, { env = process.env, fetch = globalThis.fetch } = {}) {
  const { label, bytes, store } = await resolveHoloLink(link, { env, fetch });
  const file = join(prismHome(env), 'holos', `${label.slice(7)}.holo`);
  writeAtomic(file, bytes);
  return { file, label, store };
}

/** Where the Prism registry publishes the app each name resolves to: `names/<owner>/<repo>.json` (prism/name/1). */
export const REGISTRY_NAMES = 'https://uor-foundation.github.io/prism-registry/names/';
const NAME = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/;

/** Whether `text` has the shape of an app's name, `<owner>/<repository>`, as GitHub writes one. */
export const isAppName = (text) => typeof text === 'string' && NAME.test(text);

/**
 * The holo an app's name resolves to, as a file on this machine (`$PRISM_HOME/holos/<hex>.holo`). The registry's
 * record for the name says which app has it (the registry's kernel decides that, and proves how) and where its holo
 * is served; the bytes are taken only if they are the label the record names, and the holo is then judged as every
 * holo is. Two static files over HTTPS, and nothing is decided here. Throws `holo.unresolved` when the registry lists
 * no app under the name or the bytes served are not that label.
 */
export async function namedHoloFile(name, { env = process.env, fetch = globalThis.fetch, registry = REGISTRY_NAMES, timeout = 15000 } = {}) {
  if (!isAppName(name)) fail('holo.link', `${name} is not an app's name: write <owner>/<repository>`);
  const get = buildFetch({ fetch });
  const read = async (url) => {
    try {
      const response = await get(url, { signal: AbortSignal.timeout(timeout) });
      return response.ok ? new Uint8Array(await response.arrayBuffer()) : null;
    } catch (error) {
      if (error?.code === 'build.host-not-allowed') throw error;
      return null;
    }
  };
  const lower = name.toLowerCase();
  let record = null;
  try { record = JSON.parse(dec.decode(await read(new URL(`${lower}.json`, registry).href))); } catch { /* no record: said below */ }
  if (record?.spec !== 'prism/name/1' || record.name !== lower || !LABEL.test(record.address ?? '') || typeof record.holo?.url !== 'string') {
    fail('holo.unresolved', `the Prism registry lists no app under ${name}: it lists a public repository whose app builds and verifies, within about fifteen minutes of a push`);
  }
  const bytes = await read(record.holo.url);
  if (!bytes || kappa(bytes) !== record.address) fail('holo.unresolved', `${record.holo.url} does not serve ${record.address}, the app ${name} resolves to; bytes that are not that label are never taken`);
  const file = join(prismHome(env), 'holos', `${record.address.slice(7)}.holo`);
  writeAtomic(file, bytes);
  return { file, label: record.address, name: lower };
}
