/**
 * `push [<app.holo>] ipfs`: share a holo on IPFS, with no server and no GitHub.
 *
 * The holo goes into the user's own IPFS node (kubo, through its RPC API, by default on this machine) as a Prism
 * store: one directory (CIDv1, raw leaves) holding the holo named by the hex of its BLAKE3 κ-label, and beside it
 * the model's proofs, the bundle by its label and `derived/<key>` leading to it, as `push github:` writes them. The
 * directory's CID is where the app is kept; its label is what it is. The link names both:
 *
 *   holo://blake3:<hex>?from=ipfs:<cid>
 *
 * and whatever resolves it reads the directory from any gateway and takes the bytes only if they are that label.
 * Nothing else is sent anywhere: the node announces the content to the network itself, as it does for any file
 * added to it.
 *
 *   PRISM_IPFS_API   the node's RPC API; default http://127.0.0.1:5001
 */
import { readFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { canonicalJson } from './archive.mjs';
import { PrismCodeError, PrismError } from './errors.mjs';
import { kappa } from './blake3.mjs';
import { HOLOSPACE_PAGE } from './holospace-link.mjs';
import { VERSION } from './version.mjs';
import { holoLink, learnStore, storeUrl } from './journey/stores.mjs';
import { CID, gatewayOrigin, ipfsUrls, readGateway } from './journey/ipfs.mjs';
import { buildFetch } from './journey/hosts.mjs';

const fail = (code, message) => {
  throw new PrismCodeError(code, message);
};

/** The node's RPC API: PRISM_IPFS_API, else this machine's kubo. Only a loopback http or an https origin is taken. */
export function ipfsApi(env = process.env) {
  const named = env.PRISM_IPFS_API ? gatewayOrigin(env.PRISM_IPFS_API) : 'http://127.0.0.1:5001';
  if (!named) fail('push.reference', `PRISM_IPFS_API=${env.PRISM_IPFS_API} is not an origin: http://127.0.0.1:<port>, or https://<host>`);
  return named;
}

/** The files of the store a push writes, path to bytes: the holo by its label, and its proofs when there are any. */
export function storeFiles(bytes, proofs = null) {
  const files = new Map([[kappa(bytes).slice(7), bytes]]);
  if (proofs) {
    const bundle = kappa(proofs.bytes);
    files.set(bundle.slice(7), proofs.bytes);
    files.set(`derived/${proofs.key.slice(7)}`, new TextEncoder().encode(`${bundle}\n`));
  }
  return files;
}

/**
 * Add `files` to the node at `api` as one directory and resolve its CID. Each file is added with raw leaves and
 * CIDv1, wrapped in a directory, and pinned on that node. The node's answer is one JSON line per entry; the entry with
 * no name is the directory.
 */
export async function addDirectory(files, { api, fetch: f = globalThis.fetch } = {}) {
  const form = new FormData();
  const dirs = new Set();
  for (const path of files.keys()) {
    const parts = path.split('/');
    for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/'));
  }
  for (const dir of [...dirs].sort()) form.append('file', new Blob([], { type: 'application/x-directory' }), encodeURIComponent(dir));
  for (const [path, bytes] of [...files].sort(([a], [b]) => a.localeCompare(b))) form.append('file', new Blob([bytes], { type: 'application/octet-stream' }), encodeURIComponent(path));
  const query = new URLSearchParams({ 'cid-version': '1', 'raw-leaves': 'true', 'wrap-with-directory': 'true', pin: 'true', quieter: 'false' });
  const response = await f(`${api}/api/v0/add?${query}`, { method: 'POST', body: form })
    .catch((error) => fail('push.ipfs', `the IPFS node at ${api} could not be reached (${error?.cause?.code ?? error?.message ?? error}); start one (\`ipfs daemon\`) or name it in PRISM_IPFS_API. Nothing was shared`));
  const text = await response.text();
  if (!response.ok) fail('push.ipfs', `the IPFS node at ${api} refused the add (${response.status}): ${text.slice(0, 200)}`);
  const entries = text.split('\n').filter(Boolean).map((line) => JSON.parse(line));
  const dir = entries.find((e) => e.Name === '')?.Hash;
  if (!CID.test(dir ?? '')) fail('push.ipfs', `the IPFS node at ${api} named no directory for the store`);
  return dir;
}

/**
 * Share `bytes` (a holo) on the node at `api`, with `proofs` (push-github.mjs, `proofsOfHolo`) beside it. With
 * `confirm`, the holo is read back through the gateways (journey/ipfs.mjs) until one gives its label. Resolves the
 * store, its CID and the links.
 */
export async function pushToIpfs(bytes, { api, fetch: f = globalThis.fetch, proofs = null, confirm = true, env = process.env } = {}) {
  if (!(bytes instanceof Uint8Array)) fail('push.source', 'push needs the bytes of a holo');
  const label = kappa(bytes);
  const cid = await addDirectory(storeFiles(bytes, proofs), { api, fetch: f });
  const store = storeUrl(`ipfs:${cid}`);
  let read = null;
  if (confirm) {
    const get = buildFetch({ fetch: f, env });
    for (const url of ipfsUrls(cid, label.slice(7), env)) {
      const bytes = await readGateway(get, url).catch(() => null);
      if (bytes && kappa(bytes) === label) {
        read = url;
        break;
      }
    }
    if (!read) fail('push.unconfirmed', `no gateway gives ${label} under ${cid} yet; the link opens once one does`);
  }
  const published = proofs ? { key: proofs.key, label: kappa(proofs.bytes), theorems: proofs.theorems, size: proofs.bytes.byteLength } : null;
  // A page reads the store over plain HTTPS: Filebase serves any CID by path once it can find it.
  const page = `https://ipfs.filebase.io/ipfs/${cid}/`;
  return { label, cid, store, read, size: bytes.byteLength, holo: holoLink(label, [store]), link: `${HOLOSPACE_PAGE}#app=${label}&from=${encodeURIComponent(page)}`, proofs: published };
}

/**
 * The command line of `push [<app.holo>] ipfs`: share the holo and print the link that opens it. With no holo, in a
 * project: build it first and share what that build wrote. Returns the exit code.
 */
export async function runPushIpfs(positional, options, usage) {
  const unknown = Object.keys(options).find((name) => name !== 'json');
  if (unknown) return usage(`--${unknown} is not for a push to IPFS, which shares the holo as it is`);
  if (positional.length !== 1 && positional.length !== 2) return usage('push takes a holo and ipfs, or ipfs alone in a project');
  const json = options.json === true;
  try {
    let path;
    if (positional.length === 2) path = resolve(positional[0]);
    else {
      const model = await import('./model-cli.mjs');
      const built = await model.modelBuild('.', { project: null });
      if (built.code !== 0) {
        process.stderr.write(model.formatReport(built.report));
        process.stderr.write('push: the project does not build, so there is nothing to share\n');
        return built.code;
      }
      path = resolve(built.report.summary.artifact);
    }
    const bytes = new Uint8Array(await readFile(path));
    const { proofsOfHolo } = await import('./push-github.mjs');
    const proofs = await proofsOfHolo(bytes, { log: json ? () => {} : (line) => process.stderr.write(`${line}\n`) });
    const api = ipfsApi();
    if (!json) process.stdout.write(`The push adds to the IPFS node at ${api}\n`);
    const result = await pushToIpfs(bytes, { api, proofs });
    learnStore(result.store);
    if (json) process.stdout.write(`${canonicalJson({ schema: 'prism/push-result/ipfs/1', ...result })}\n`);
    else {
      process.stdout.write(`${basename(path)}: ${result.label} size: ${result.size}\n`);
      process.stdout.write(`store: ipfs:${result.cid}\n`);
      process.stdout.write(`read back from ${result.read}: the same bytes\n`);
      if (result.proofs) process.stdout.write(`proofs: ${result.proofs.theorems} theorems, ${result.proofs.label} by the model's key ${result.proofs.key}\n`);
      else process.stdout.write('proofs: none shared: the holo carries no model whose every theorem this prover proves\n');
      process.stdout.write(`holo: ${result.holo}\n`);
      process.stdout.write(`run:  npx prism-code@${VERSION} run "${result.holo}"\n`);
      process.stdout.write(`open: ${result.link}\n`);
    }
    return 0;
  } catch (error) {
    if (!(error instanceof PrismError)) throw error;
    process.stderr.write(`${error.code}: ${error.message}\n`);
    return error.code === 'push.reference' || error.code === 'push.source' ? 1 : 2;
  }
}
