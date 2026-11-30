/**
 * Where prism-code fetches what it pins: IPFS. Each pinned thing is a path under a CIDv1 directory (raw leaves), and
 * is read from IPFS gateways, a local kubo first, then public ones. Each is asked for a CAR (the trustless gateway
 * format), whose every block is checked against its CID before the file is rebuilt from them (car.mjs); a gateway
 * that answers with the file's bytes instead is read as it is. Either way a gateway is never trusted: bytes are taken
 * only when the caller's `admit` says they are the pinned ones (their BLAKE3 κ-label), so where they came from
 * decides nothing. Nothing is fetched from GitHub.
 *
 *   PRISM_IPFS_GATEWAYS   the gateways to ask, in order, by space or comma; each an origin such as
 *                         http://127.0.0.1:8080 or https://trustless-gateway.link. Replaces the default list.
 */
import { buildFetch } from './hosts.mjs';
import { cidKey, fileAt, readCar, webSha256 } from './car.mjs';

/**
 * The directory of every file prism-code pins by label (`wasm/pinned/`): `<hex 0..2>/<hex 2..>` of each label. Added
 * with `ipfs add -r --cid-version 1 --raw-leaves --hash=blake3`, so the CID, and every block under it, is named by BLAKE3.
 */
export const PINNED_OBJECTS_CID = 'bafyb4ia2hkj6ku6a5tzwpxi3spuibxrg6otoe7fjkwff3zefc5af2ntqr4';

/**
 * The gateways asked when PRISM_IPFS_GATEWAYS names none: this machine's kubo, then public ones that answer a program:
 * a trustless gateway (CARs) and Filebase, which holds the Foundation's pins. (dweb.link and ipfs.io answer browsers
 * only, through a service worker, since 2026.)
 */
export const DEFAULT_GATEWAYS = Object.freeze(['http://127.0.0.1:8080', 'https://trustless-gateway.link', 'https://ipfs.filebase.io']);

/** A CIDv1 in base32, the only form pinned. */
export const CID = /^b[a-z2-7]{58,}$/;

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** An origin a gateway may be: https anywhere, or http on this machine (a local kubo). Null for anything else. */
export function gatewayOrigin(text) {
  let u;
  try {
    u = new URL(String(text).trim());
  } catch {
    return null;
  }
  if (u.username || u.password || u.search || u.hash || (u.pathname !== '/' && u.pathname !== '')) return null;
  if (u.protocol === 'https:' || (u.protocol === 'http:' && LOOPBACK.has(u.hostname))) return u.origin;
  return null;
}

/** The gateways to ask, in order: those PRISM_IPFS_GATEWAYS names, else the default list. */
export function gateways(env = process.env) {
  const named = String(env.PRISM_IPFS_GATEWAYS ?? '').split(/[\s,]+/).filter(Boolean).map(gatewayOrigin).filter(Boolean);
  return [...new Set(named.length ? named : DEFAULT_GATEWAYS)];
}

/** Whether `url` is a read of IPFS content on one of the gateways: `<gateway>/ipfs/<cid>[/<path>]`. */
export function isGatewayRead(url, env = process.env) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  return gateways(env).includes(u.origin) && /^\/ipfs\/b[a-z2-7]{58,}(?:\/|$)/.test(u.pathname) && !u.username && !u.password;
}

/** The URLs `path` under `cid` is asked at, one per gateway, in order. */
export function ipfsUrls(cid, path = '', env = process.env) {
  if (!CID.test(cid)) throw new Error(`${cid} is not a CIDv1 in base32`);
  const tail = String(path).split('/').filter(Boolean).map(encodeURIComponent).join('/');
  return gateways(env).map((g) => `${g}/ipfs/${cid}${tail ? `/${tail}` : ''}`);
}

/** The path of a pinned file under PINNED_OBJECTS_CID, by its label. */
export const pinnedObjectPath = (label) => `${label.slice(7, 9)}/${label.slice(9)}`;

/** Where a page reads a pinned file itself (it holds the bytes to the label too): the Foundation's site, which serves the pinned objects from IPFS. */
export const pinnedObjectUrl = (label) => `https://uor.foundation/prism/objects/${pinnedObjectPath(label)}`;

/**
 * The bytes a gateway gives for `url` (`<gateway>/ipfs/<cid>[/<path>]`), through `get` (a fetch behind the serverless
 * boundary): a CAR, checked block by block and rebuilt into the file, or the file's bytes when the gateway sends
 * those. Throws when the gateway does not answer or answers with an error or a CAR that is not the CID's.
 */
export async function readGateway(get, url, { timeout = 120000 } = {}) {
  const u = new URL(url);
  const m = /^\/ipfs\/(b[a-z2-7]{58,})(?:\/(.*))?$/.exec(u.pathname);
  if (!m) throw new Error(`${url} is not an IPFS path`);
  u.search = '?format=car';
  const response = await askGateway(get, u.href, timeout);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!/application\/vnd\.ipld\.car/.test(response.headers?.get?.('content-type') ?? '')) return bytes;
  return fileAt(await readCar(bytes, { sha256: webSha256 }), cidKey(m[1]), decodeURIComponent(m[2] ?? ''));
}

/**
 * One GET of a gateway, asked again after a pause when it is busy: up to three more times for 429 (a public gateway
 * throttling one address), after its Retry-After or 2, 4 and 8 seconds, and once more for a 5xx (still finding the
 * content). Resolves the response when it is OK; throws with `status` otherwise.
 */
async function askGateway(get, url, timeout) {
  for (let attempt = 0; ; attempt++) {
    const response = await get(url, { headers: { accept: 'application/vnd.ipld.car' }, signal: AbortSignal.timeout(timeout) });
    if (response.ok) return response;
    const throttled = response.status === 429 && attempt < 3;
    if (throttled || (response.status >= 500 && attempt === 0)) {
      const after = Number(response.headers?.get?.('retry-after'));
      const pause = Number.isFinite(after) && after > 0 ? Math.min(after, 30) * 1000 : 2000 * 2 ** attempt;
      await new Promise((done) => setTimeout(done, pause));
      continue;
    }
    throw Object.assign(new Error(`answered HTTP ${response.status}`), { status: response.status });
  }
}

/**
 * The whole directory `cid` as one CAR, from the first gateway that gives one: `{ blocks, rootKey, url }`, every block
 * already checked against its CID (car.mjs), from which `fileAt` rebuilds any file under it. One request in place of one
 * per file, so a public gateway is asked once. Null when no gateway gives a CAR; the caller then asks file by file.
 */
export async function fetchTree(cid, { env = process.env, fetch = globalThis.fetch, timeout = 600000 } = {}) {
  const get = buildFetch({ fetch, env });
  for (const url of ipfsUrls(cid, '', env)) {
    try {
      const response = await askGateway(get, `${url}?format=car`, timeout);
      if (!/application\/vnd\.ipld\.car/.test(response.headers?.get?.('content-type') ?? '')) continue;
      return { blocks: await readCar(new Uint8Array(await response.arrayBuffer()), { sha256: webSha256 }), rootKey: cidKey(cid), url };
    } catch (error) {
      if (error?.code === 'build.host-not-allowed') throw error;
    }
  }
  return null;
}

/**
 * The bytes of `path` under `cid` that `admit` takes, from the first gateway that gives them. Each gateway is asked
 * in turn, through the serverless boundary; one that does not answer, answers with an error, or gives other bytes is
 * skipped. Resolves `{ bytes, url, tried }`; `bytes` is null when no gateway gave the pinned bytes, and `tried` says
 * what each answered.
 */
export async function fetchFromIpfs(cid, path, { admit, env = process.env, fetch = globalThis.fetch, timeout = 120000 } = {}) {
  const get = buildFetch({ fetch, env });
  const tried = [];
  for (const url of ipfsUrls(cid, path, env)) {
    try {
      const bytes = await readGateway(get, url, { timeout });
      if (admit(bytes)) return { bytes, url, tried };
      tried.push(`${url} gave bytes that are not the pinned ones`);
    } catch (error) {
      if (error?.code === 'build.host-not-allowed') throw error;
      tried.push(error.status ? `${url} answered HTTP ${error.status}` : `${url} did not answer: ${error.cause?.code ?? error.message}`);
    }
  }
  return { bytes: null, url: null, tried };
}
