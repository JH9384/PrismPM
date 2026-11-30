/**
 * prism-code/node — Node-only conveniences: open an application from a path and
 * serve its view with the `/_hologram/intent` endpoint a HOLOVIEW page posts to
 * (hologram-live `hologram-view-surface`: `application.invoke`, at most 16
 * outputs).
 */
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { resolve, join, extname, dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createPrism, loadArchive, loadClosure } from './index.mjs';
import { createAuth } from './auth.mjs';
import { PrismCodeError, fail } from './errors.mjs';
import { kappa } from './blake3.mjs';
import { fetchFromIpfs, fetchTree } from './journey/ipfs.mjs';
import { fileAt } from './journey/car.mjs';
import { fileImageStore, imagesDirectory } from './image-store.mjs';

/** Whether anything is at this path; the client opens a stored image only when nothing is (#347). */
export const pathExists = (path) => stat(path).then(() => true, () => false);
import { parseManifest, manifestCapabilities, MANIFEST_FILE } from './manifest.mjs';
import { parseCapabilities } from './capabilities.mjs';

export { resolveProviders, releaseProviders, PROVIDER_MESSAGES, PROVIDER_MESSAGES_ENV, PROVIDER_TIMEOUT_MS } from './providers.mjs';

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.holo': 'application/octet-stream',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

/**
 * The policy every served page runs under: it loads only its own files and reaches only this server, so a page,
 * generated or the app's own, cannot send what it is given anywhere else. Inline styles are allowed, as most UI
 * code writes them; inline and remote scripts are not.
 */
export const VIEW_CONTENT_SECURITY_POLICY = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";

/** `run --watch`: the events that say a new holo is served, and the script that listens to them. */
export const LIVE_EVENTS_PATH = '/_hologram/live';
export const LIVE_SCRIPT_PATH = '/_hologram/live.js';

/** One label for a page's files, path by path, so a swap can tell a changed page from a changed model. */
function viewDigest(files) {
  const entries = files instanceof Map ? [...files.entries()] : Object.entries(files ?? {});
  const parts = entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([path, bytes]) => `${path}\0${kappa(new Uint8Array(bytes))}`);
  return kappa(new TextEncoder().encode(parts.join('\n')));
}

// Each event is { label, page }: the holo now served, and whether its page changed. A change to the model alone keeps
// every open page as it is, so a game in progress keeps its state: the app's own page already asks this server, which
// answers from the new holo; the holospace hands the new holo to its own replace(), which proves it again here and
// carries the running session over. A changed page reloads, as it must. The first event names the holo already open.
const LIVE_SCRIPT = `(() => {
  let open = null;
  const space = location.pathname.endsWith('/space.html');
  const named = (label) => {
    const asked = new URLSearchParams(location.hash.slice(1));
    asked.set('app', label);
    asked.set('holo', '/_hologram/blake3/' + label.slice(7));
    history.replaceState(null, '', '#' + asked.toString());
  };
  const reopen = (label) => { if (space) named(label); location.reload(); };
  const events = new EventSource('/_hologram/live');
  events.addEventListener('holo', async (event) => {
    let said;
    try { said = JSON.parse(event.data); } catch { said = { label: event.data, page: true }; }
    const label = said.label;
    if (open === null) { open = label; return; }
    if (!label || label === open) return;
    open = label;
    if (said.page) { reopen(label); return; }
    if (!space) return;
    const replace = window.holospace && window.holospace.replace;
    if (typeof replace !== 'function') { reopen(label); return; }
    try {
      const bytes = new Uint8Array(await (await fetch('/_hologram/blake3/' + label.slice(7), { cache: 'no-store' })).arrayBuffer());
      const result = await replace(bytes);
      if (result && result.replaced) named(label); else reopen(label);
    } catch { reopen(label); }
  });
})();
`;

function toPath(source) {
  if (source instanceof URL) return fileURLToPath(source);
  if (typeof source === 'string' && source.startsWith('file:')) return fileURLToPath(source);
  return resolve(source);
}

/** Read a closure directory into a file map (regular files at the top level only). */
export async function readClosureDirectory(directory) {
  const files = new Map();
  for (const name of await readdir(directory)) {
    const path = join(directory, name);
    if ((await stat(path)).isFile()) files.set(name, new Uint8Array(await readFile(path)));
  }
  return files;
}

/**
 * Open a `.holo` file or a closure directory. `options.capabilities` is a
 * capability file, as a path or a parsed value, and `options.capabilitySet`
 * the set to apply (#279); with no file the application is granted nothing.
 */
export async function fromFile(source, options = {}) {
  const path = toPath(source);
  const info = await stat(path).catch(() => fail('load.path', `${path} does not exist`));
  let capabilities = options.capabilities ?? null;
  if (typeof capabilities === 'string' || capabilities instanceof URL) {
    const file = toPath(capabilities);
    capabilities = new Uint8Array(await readFile(file).catch(() => fail('capabilities.path', `${file} does not exist`)));
  }
  const grant = { capabilities, capabilitySet: options.capabilitySet, allowUnverified: options.allowUnverified === true };
  if (info.isDirectory()) {
    const files = await readClosureDirectory(path);
    let model = options.model ?? null;
    if (typeof model === 'string') model = JSON.parse(await readFile(toPath(model), 'utf8'));
    return loadClosure(files, (name) => import(pathToFileURL(join(path, name)).href), { model, ...grant });
  }
  return loadArchive(new Uint8Array(await readFile(path)), grant);
}

/**
 * Read `prism.toml` from a project directory (#280), with the overlay
 * `prism.<target>.toml` merged when `options.target` is given and that file
 * exists. A capability file the manifest names is read relative to the
 * directory. Resolves to the result of `parseManifest` plus `directory`,
 * `files` (the manifest files read, in merge order) and `grant`, the
 * `{ capabilities, capabilitySet }` options `fromFile` and `load` take.
 */
export async function readManifest(directory = '.', options = {}) {
  const root = toPath(directory);
  const target = options.target ?? null;
  const main = join(root, MANIFEST_FILE);
  const text = await readFile(main).catch(() => fail('manifest.path', `${main} does not exist`));
  const files = [MANIFEST_FILE];
  let overlay = null;
  if (target !== null) {
    const name = `prism.${target}.toml`;
    overlay = await readFile(join(root, name)).then(
      (bytes) => {
        files.push(name);
        return new Uint8Array(bytes);
      },
      () => null,
    );
  }
  const parsed = parseManifest(new Uint8Array(text), { target, overlay });
  const { capabilities, capabilitySet, file } = manifestCapabilities(parsed.manifest);
  let grant = { capabilities, capabilitySet };
  if (file !== null) {
    const path = join(root, file);
    const bytes = await readFile(path).catch(() => fail('capabilities.path', `${path} does not exist; capabilities.file in ${MANIFEST_FILE} names it`));
    grant = { capabilities: parseCapabilities(new Uint8Array(bytes)), capabilitySet };
  }
  return Object.freeze({ ...parsed, directory: root, files: Object.freeze(files), grant: Object.freeze(grant) });
}

/** The directory `prism-code run` keeps containers in: `$PRISM_HOME/containers`, by default `~/.prism/containers`. */
export function containersDirectory(env = process.env) {
  return join(env.PRISM_HOME || join(homedir(), '.prism'), 'containers');
}

export { fileImageStore, imagesDirectory, memoryImageStore } from './image-store.mjs';

/**
 * Rename `from` over `to`. On Windows a rename over a file that another reader
 * has open at that instant fails with EPERM, EACCES or EBUSY, so those are
 * retried for up to about a second; any other error is thrown at once.
 */
export async function renameReplacing(from, to, { rename: move = rename, wait = (ms) => new Promise((done) => setTimeout(done, ms)) } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await move(from, to);
    } catch (error) {
      if (attempt >= 8 || !['EPERM', 'EACCES', 'EBUSY'].includes(error?.code)) throw error;
      await wait(10 * 2 ** Math.min(attempt, 5));
    }
  }
}

/**
 * Records as one JSON file per container, readable only by this user. The
 * record holds the output and never the input (docs/proposals/348-container-lifecycle.md).
 */
export function fileContainerStore(directory = containersDirectory()) {
  const fileOf = (id) => join(directory, `${id}.json`);
  const guarded = async (what, action) => {
    try {
      return await action();
    } catch (cause) {
      return fail('container.store', `${what} ${directory}: ${cause.message}; set PRISM_HOME to a directory you can write`, { cause: cause.code });
    }
  };
  return Object.freeze({
    put: (record) =>
      guarded('cannot write a container to', async () => {
        await mkdir(directory, { recursive: true, mode: 0o700 });
        // Write beside the target and rename, so an interrupted run never leaves half a record. `system events` reads
        // these files while they are written, which on Windows can briefly refuse the rename.
        const scratch = `${fileOf(record.id)}.${process.pid}.tmp`;
        await writeFile(scratch, JSON.stringify(record), { mode: 0o600 });
        await renameReplacing(scratch, fileOf(record.id));
      }),
    get: (id) => guarded('cannot read a container from', async () => JSON.parse(await readFile(fileOf(id), 'utf8'))),
    find: (prefix) =>
      guarded('cannot list containers in', async () => {
        const names = await readdir(directory).catch((error) => {
          if (error.code === 'ENOENT') return [];
          throw error;
        });
        return names.filter((name) => /^[0-9a-f]{64}\.json$/.test(name) && name.startsWith(prefix)).map((name) => name.slice(0, 64));
      }),
    remove: (id) => guarded('cannot remove a container from', () => rm(fileOf(id), { force: true })),
  });
}

const INTENT_VERSION = 1;
const INTENT_NAME = 'application.invoke';
const MAX_INTENT_OUTPUTS = 16;
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const encoder = new TextEncoder();

function readBody(request, limit) {
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    let size = 0;
    request.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('body too large'));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => resolveBody(Buffer.concat(chunks)));
    request.on('error', reject);
  });
}

/** Where a served holo is, beside its page: under the reserved `_hologram/` path, so no page file can take it. */
export const SERVED_HOLO_PATH = '/_hologram/app.holo';
/** Where a served holo is also found by its κ-label: `/_hologram/blake3/<64 hex>`. */
export const SERVED_LABEL_PATH = '/_hologram/blake3/';
/** Where the holospace page is served, beside the app: one origin for both, so the page reads the holo as its own. */
export const SERVED_SHELL_PATH = '/holospace/';
/** Where the template project the holo was built in is served, beside the holo (template-workspace.mjs). */
export const SERVED_WORKSPACE_PATH = '/_hologram/workspace.json';
/** The most bytes of text one write of the workspace carries (template-workspace.mjs, WORKSPACE_LIMITS). */
const WORKSPACE_WRITE_LIMIT = 16 * 1024 * 1024;
const SHELL_PATH = /^(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]+$/;

/** The holospace page's own file name for a path its release lists (`./` is the page a visitor navigates to). */
const releasePath = (listed) => (listed === './' ? 'index.html' : String(listed).replace(/^\.\//, ''));

/**
 * The holospace page as this machine keeps it: one whole release, `{ version, dir, files }`, or null when none is kept.
 * A release is the set the page's own service worker keeps (its precache.json: a version and every file), so the
 * files served together are always from one release, as the page expects.
 */
async function keptRelease(shell) {
  try {
    const kept = JSON.parse(await readFile(join(shell.dir, 'release.json'), 'utf8'));
    if (typeof kept?.version !== 'string' || !Array.isArray(kept.files)) return null;
    return { version: kept.version, dir: join(shell.dir, 'releases', kept.version), files: new Set(kept.files) };
  } catch { return null; }
}

/**
 * Keep the release the holospace page is published as, when it is not the one kept: every file it lists is fetched
 * into a folder of its own, and only when all of them came is release.json moved to name it, so a release is taken
 * whole or not at all. Earlier releases are removed. Resolves to the release kept, or null when there is none and the
 * site does not answer. Nothing is trusted for coming from there: the page holds the app, its kernels and its IDE to
 * their labels before it runs them.
 */
async function syncShell(shell) {
  if (shell.pin) return syncPinned(shell);
  const kept = await keptRelease(shell);
  let published;
  try {
    const answer = await fetch(new URL('precache.json', shell.base), { signal: AbortSignal.timeout(20000), cache: 'no-store' });
    if (!answer.ok) return kept;
    published = await answer.json();
  } catch { return kept; }
  if (typeof published?.version !== 'string' || !/^[A-Za-z0-9._-]+$/.test(published.version) || !Array.isArray(published.files)) return kept;
  if (kept?.version === published.version) return kept;
  const files = [...new Set(['precache.json', ...published.files.map(releasePath)])].filter((path) => SHELL_PATH.test(path) && !path.split('/').includes('..'));
  const part = join(shell.dir, 'releases', `${published.version}.part`);
  await rm(part, { recursive: true, force: true });
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && next < files.length) {
      const path = files[next++];
      try {
        const answer = await fetch(new URL(path, shell.base), { signal: AbortSignal.timeout(120000) });
        if (!answer.ok) { failed = true; return; }
        const target = join(part, ...path.split('/'));
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, Buffer.from(await answer.arrayBuffer()));
      } catch { failed = true; }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  if (failed) { await rm(part, { recursive: true, force: true }); return kept; }
  const dir = join(shell.dir, 'releases', published.version);
  await rm(dir, { recursive: true, force: true });
  await rename(part, dir);
  const record = join(shell.dir, 'release.json.part');
  await writeFile(record, JSON.stringify({ version: published.version, files }));
  await rename(record, join(shell.dir, 'release.json'));
  // The release just kept and the one before it stay: a run that started on the one before goes on serving it whole.
  // Older ones are removed.
  for (const entry of await readdir(join(shell.dir, 'releases')).catch(() => [])) {
    if (entry !== published.version && entry !== kept?.version) await rm(join(shell.dir, 'releases', entry), { recursive: true, force: true });
  }
  return { version: published.version, dir, files: new Set(files) };
}

/** The files a pinned release names, by path: `{ bytes, blake3 }`. */
const pinnedFiles = (pin) => new Map(pin.files.map((f) => [f.path, f]));

/** `bytes` when they are the file `want` pins, else null. */
const admitted = (bytes, want) => (bytes && bytes.length === want.bytes && kappa(new Uint8Array(bytes)) === want.blake3 ? bytes : null);

/** One file of a pinned release from IPFS, admitted by its label, or null when no gateway gave it. */
async function pinnedFromIpfs(shell, want) {
  const { bytes } = await fetchFromIpfs(shell.pin.cid, want.path, { env: shell.env ?? process.env, fetch: shell.fetch ?? globalThis.fetch, admit: (b) => admitted(b, want) !== null });
  return bytes ? Buffer.from(bytes) : null;
}

/**
 * Keep the pinned release of the holospace page (`shell.pin`, src/holospace-release.json): every file it names is
 * fetched from IPFS into a folder of its own and admitted by its BLAKE3 label, and only when all of them came is
 * release.json moved to name it. Nothing else is asked for: the release is the pin, not whatever a site serves now.
 */
async function syncPinned(shell) {
  const { pin } = shell;
  const kept = await keptRelease(shell);
  if (kept?.version === pin.version) return kept;
  const part = join(shell.dir, 'releases', `${pin.version}.part`);
  await rm(part, { recursive: true, force: true });
  const files = [...pin.files];
  // The whole release as one CAR, checked block by block, when a gateway gives one; each file is still admitted by its
  // BLAKE3 label. A file it does not yield is asked for on its own below.
  const tree = await fetchTree(pin.cid, { env: shell.env ?? process.env, fetch: shell.fetch ?? globalThis.fetch }).catch(() => null);
  const fromTree = (want) => {
    try {
      return tree ? admitted(Buffer.from(fileAt(tree.blocks, tree.rootKey, want.path)), want) : null;
    } catch {
      return null;
    }
  };
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && next < files.length) {
      const want = files[next++];
      const bytes = fromTree(want) ?? (await pinnedFromIpfs(shell, want).catch(() => null));
      if (!bytes) { failed = true; return; }
      const target = join(part, ...want.path.split('/'));
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, bytes);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  if (failed) { await rm(part, { recursive: true, force: true }); return kept?.version === pin.version ? kept : null; }
  const dir = join(shell.dir, 'releases', pin.version);
  await rm(dir, { recursive: true, force: true });
  await rename(part, dir);
  const record = join(shell.dir, 'release.json.part');
  await writeFile(record, JSON.stringify({ version: pin.version, cid: pin.cid, files: files.map((f) => f.path) }));
  await rename(record, join(shell.dir, 'release.json'));
  for (const entry of await readdir(join(shell.dir, 'releases')).catch(() => [])) {
    if (entry !== pin.version) await rm(join(shell.dir, 'releases', entry), { recursive: true, force: true });
  }
  return { version: pin.version, dir, files: new Set(files.map((f) => f.path)) };
}

/**
 * One file of a pinned release: from the release kept when it is that release, else from what an earlier run kept of
 * it, else from IPFS. Every copy is admitted by the label the pin names, from disk as from the network; a path the pin
 * does not name is not served. Null when it is not had.
 */
async function pinnedShellFile(shell, release, path) {
  const want = (shell.pinned ??= pinnedFiles(shell.pin)).get(path);
  if (!want) return null;
  const places = [release?.version === shell.pin.version && release.files.has(path) ? join(release.dir, ...path.split('/')) : null, join(shell.dir, 'loose', shell.pin.version, ...path.split('/'))].filter(Boolean);
  for (const file of places) {
    const bytes = admitted(await readFile(file).catch(() => null), want);
    if (bytes) return { bytes, type: null };
  }
  const bytes = await pinnedFromIpfs(shell, want).catch(() => null);
  if (!bytes) return null;
  const kept = places.at(-1);
  await mkdir(dirname(kept), { recursive: true });
  await writeFile(kept, bytes);
  return { bytes, type: null };
}

const IDE_OBJECT = /^_ide\/kappa\/([0-9a-f]{64})$/;
const HOST = /^(?:127\.0\.0\.1|localhost|\[::1\]|[A-Za-z0-9.-]+):\d{1,5}$/;

/**
 * The IDE of a pinned release (`shell.pin.ide`: `{ label, cid, commit }`), served beside the page. `ide.json` names
 * the same label as the release's own, and this server as where its files are, by label (`_ide/kappa/<hex>`); each
 * of those is read from IPFS (`<cid>/kappa/<hex>`), from what an earlier run kept, and is given only when its BLAKE3
 * label is its name. The page holds the IDE to its label again. Undefined for any other path; null when not had.
 */
async function ideFile(shell, path, host) {
  const { ide } = shell.pin;
  if (path === 'ide.json') {
    if (!HOST.test(String(host ?? ''))) return null;
    // Holospace opens an IDE only from another origin than its own, so the IDE is named at this server's other
    // loopback name: 127.0.0.1 and localhost are two origins to a browser, and the same server here.
    const [, name, port] = /^(.*):(\d+)$/.exec(host);
    const other = name === 'localhost' ? '127.0.0.1' : 'localhost';
    const named = { label: ide.label, source: `http://${other}:${port}${SERVED_SHELL_PATH}_ide/`, store: 'kappa/', ...(ide.commit ? { commit: ide.commit } : {}) };
    return { bytes: Buffer.from(`${JSON.stringify(named)}\n`), type: 'application/json' };
  }
  if (!path.startsWith('_ide/')) return undefined;
  const rest = path.slice('_ide/'.length) || 'index.html';
  // The label each file of the IDE's site must have: by its name in the by-label store, as the listing (the IDE's own
  // label) names it, or as the pin names the few files outside the listing (its worker and the page that starts it).
  let label = null;
  const m = IDE_OBJECT.exec(path);
  if (m) label = `blake3:${m[1]}`;
  else if (rest === 'offline.json') label = ide.label;
  else if (ide.files?.[rest]) label = ide.files[rest];
  else {
    const listing = await ideListing(shell);
    label = listing?.files?.[rest]?.kappa ?? null;
  }
  // A path the site does not have is answered as the site answers it: its 404 page, which starts its worker.
  if (!label) {
    const missing = ide.files?.['404.html'] ? await ideObject(shell, '404.html', ide.files['404.html']) : null;
    return missing ? { ...missing, type: 'text/html; charset=utf-8', status: 404 } : null;
  }
  return ideObject(shell, m ? `kappa/${m[1]}` : rest, label);
}

/** The IDE's listing (offline.json), admitted by the IDE's own label, once per server. */
async function ideListing(shell) {
  if (shell.ideListing === undefined) {
    const found = await ideObject(shell, 'offline.json', shell.pin.ide.label);
    shell.ideListing = found ? JSON.parse(Buffer.from(found.bytes).toString('utf8')) : null;
  }
  return shell.ideListing;
}

/** One file of the IDE at `rest` under its CID, kept on this machine by its label; given only as the bytes of `label`. */
async function ideObject(shell, rest, label) {
  if (!/^blake3:[0-9a-f]{64}$/.test(label)) return null;
  const kept = join(shell.dir, 'ide', label.slice(7));
  const held = await readFile(kept).catch(() => null);
  if (held && kappa(new Uint8Array(held)) === label) return { bytes: held, type: null };
  // The IDE's whole site as one CAR, fetched once per server and checked block by block; a file is taken from it only
  // as the bytes of its label, else asked for on its own.
  shell.ideTree ??= fetchTree(shell.pin.ide.cid, { env: shell.env ?? process.env, fetch: shell.fetch ?? globalThis.fetch }).catch(() => null);
  const tree = await shell.ideTree;
  let taken = null;
  try {
    const bytes = tree ? fileAt(tree.blocks, tree.rootKey, rest) : null;
    if (bytes && kappa(bytes) === label) taken = bytes;
  } catch {
    taken = null;
  }
  if (taken) {
    await mkdir(dirname(kept), { recursive: true });
    await writeFile(kept, taken);
    return { bytes: Buffer.from(taken), type: null };
  }
  const { bytes } = await fetchFromIpfs(shell.pin.ide.cid, rest, { env: shell.env ?? process.env, fetch: shell.fetch ?? globalThis.fetch, admit: (b) => kappa(b) === label }).catch(() => ({ bytes: null }));
  if (!bytes) return null;
  await mkdir(dirname(kept), { recursive: true });
  await writeFile(kept, bytes);
  return { bytes: Buffer.from(bytes), type: null };
}

/**
 * One file of the holospace page. A file of the release kept is read from disk at once, so the page opens as fast as
 * the disk answers and with no network. Any other (a file this release does not list, or every file before a release is
 * kept) is asked of where the page is published, kept beside the releases, and read from there when the site does not
 * answer. Null for a file that is not there.
 */
async function shellFile(shell, release, path) {
  if (shell.pin) return pinnedShellFile(shell, release, path);
  if (release?.files.has(path)) {
    try { return { bytes: await readFile(join(release.dir, ...path.split('/'))), type: null }; } catch { /* gone from disk: asked again below */ }
  }
  const kept = join(shell.dir, 'loose', ...path.split('/'));
  try {
    const answer = await fetch(new URL(path, shell.base), { signal: AbortSignal.timeout(20000) });
    if (answer.ok) {
      const bytes = Buffer.from(await answer.arrayBuffer());
      await mkdir(dirname(kept), { recursive: true });
      await writeFile(kept, bytes);
      return { bytes, type: answer.headers.get('content-type') };
    }
    if (answer.status === 404) return null;
  } catch { /* no network: the copy kept from an earlier run */ }
  try { return { bytes: await readFile(kept), type: null }; } catch { return null; }
}

/**
 * The holospace this machine keeps for `run`, read from disk alone: `{ release, kernel, ide }` as `holospaceRuntime`
 * gives them, or null when no release is kept (the first run fetches one). Nothing is fetched: `ide` is the one a run
 * last asked the site for, and null before any has.
 */
export async function keptHolospace(dir) {
  const release = await keptRelease({ dir });
  if (release === null) return null;
  const member = async (file, name) => {
    try {
      const value = JSON.parse(await readFile(file, 'utf8'))[name];
      return typeof value === 'string' && /^blake3:[0-9a-f]{64}$/.test(value) ? value : null;
    } catch { return null; }
  };
  return { release: release.version, kernel: await member(join(release.dir, 'kernels', 'kernel.json'), 'blake3'), ide: await member(join(dir, 'loose', 'ide.json'), 'label') };
}

/**
 * Which holospace a run opens the app in: `{ release, kernel, ide }`, the release's version (its precache.json), the
 * kernel it pins (kernels/kernel.json, a BLAKE3 label) and the IDE it names (ide.json, a BLAKE3 label). Read from the
 * very files the server gives the page, so what is said is what runs; a member is null where its file is not there or
 * does not say. Nothing is decided by it: the page holds its kernel and its IDE to these labels itself.
 */
export async function holospaceRuntime(shell, release) {
  const member = async (path, name) => {
    try {
      const found = await shellFile(shell, release, path);
      const value = found ? JSON.parse(Buffer.from(found.bytes).toString('utf8'))[name] : null;
      return typeof value === 'string' && /^blake3:[0-9a-f]{64}$/.test(value) ? value : null;
    } catch { return null; }
  };
  const [kernel, ide] = await Promise.all([member('kernels/kernel.json', 'blake3'), member('ide.json', 'label')]);
  return { release: release?.version ?? null, kernel, ide };
}

/**
 * Serve `app.view` as static files and answer `POST /_hologram/intent` by
 * dispatching the payload. Resolves to `{ server, url, holospaceUrl, shellSynced, close }`; `shellSynced` resolves once the published release of the holospace page is kept (or could not be).
 *
 * With `holo` (the holo's bytes) and `shell` (`{ base, dir }`: where the holospace page is published, and the folder
 * its files are kept in), the server also serves the holo at `SERVED_HOLO_PATH` and the holospace page under
 * `SERVED_SHELL_PATH`, so the app opens in its own holospace, framed, with its IDE, from this one origin: the browser
 * asks nothing about reaching this machine, and a run with no network opens from what was kept. `holospaceUrl` opens
 * it; it is null when no holo or no shell is given.
 *
 * With `workspace` too (a function giving the template project's workspace, template-workspace.mjs), it is served at
 * `SERVED_WORKSPACE_PATH`, read again on each request, so the IDE shows the project's own tree as it is on disk now.
 * Given as `{ read, write }` (template-workspace.mjs, workspaceOfHolo), the IDE also saves a file of it back:
 * `POST SERVED_WORKSPACE_PATH` with `{ path, text }` as JSON writes that file through `write`, which writes only a text
 * file the workspace carries and never a universal policy file. A write is taken only from this server's own origin,
 * named by a loopback host: no other site, and no name made to point here, writes a file of the project.
 */
export async function serve(app, { port = 0, host = '127.0.0.1', holo = null, shell = null, workspace = null, live = false, shellFreshMs = 3000 } = {}) {
  // With `live` (`run --watch`), `swap` replaces the app and its holo while the server runs, and every page this
  // server gives, the app's own and the holospace's, is told the new holo's label and opens it again. The script that
  // listens is added to the page as it is served, never to the holo, and only while live.
  let current = app;
  let files = app.view.files;
  let entry = app.view.entry ?? 'index.html';
  const bodyLimit = 65536 + (app.limits?.request ?? 65536);
  let holoBytes = holo instanceof Uint8Array ? Buffer.from(holo) : null;
  let label = holoBytes ? kappa(new Uint8Array(holoBytes)) : null;
  // Every holo this server has given, by label: the one running and, while live, the ones before it this run.
  const served = new Map(label ? [[label, holoBytes]] : []);
  const listeners = new Set();
  const withLive = (name, bytes) => {
    if (!live || !/\.html$/.test(name)) return bytes;
    const text = Buffer.from(bytes).toString('utf8');
    const tag = `<script src="${LIVE_SCRIPT_PATH}"></script>`;
    return Buffer.from(text.includes('</body>') ? text.replace('</body>', () => `${tag}</body>`) : `${text}${tag}`);
  };
  const hosted = holoBytes !== null && (typeof shell?.base === 'string' || typeof shell?.pin?.cid === 'string') && typeof shell?.dir === 'string';
  // One release is served for as long as this server runs, so a page never mixes two. Until the page's first file is
  // served, the release published takes the place of the one kept as soon as it is whole, and the server waits for it
  // up to `shellFreshMs` before it answers, so a run just after a release opens on that release, not the one before;
  // a slower download is served from the next run on. A first run, with none kept, takes it as soon as it is whole.
  let release = hosted ? await keptRelease(shell) : null;
  let shellServed = false;
  const shellSynced = hosted ? syncShell(shell).then((kept) => { if (!shellServed || release === null) release = kept ?? release; return kept; }, () => null) : Promise.resolve(null);
  if (hosted && release !== null && shellFreshMs > 0) await Promise.race([shellSynced, new Promise((done) => setTimeout(done, shellFreshMs).unref?.())]);
  // A pinned release not kept yet is kept before the page is served: one download, then every file from disk, rather
  // than each file asked of a public gateway as the page asks for it.
  // The IDE's site is fetched alongside, not when the page first asks for it, so it is there or nearly by then. A file of
  // it an earlier run kept is read from disk by its label, so a later run asks the network for nothing.
  const ideKept = hosted && shell.pin?.ide ? await stat(join(shell.dir, 'ide', shell.pin.ide.label.slice(7))).then(() => true, () => false) : true;
  if (hosted && !ideKept) shell.ideTree ??= fetchTree(shell.pin.ide.cid, { env: shell.env ?? process.env, fetch: shell.fetch ?? globalThis.fetch }).catch(() => null);
  if (hosted && shell.pin && release?.version !== shell.pin.version) await shellSynced;
  // A write of the workspace: from this server's own origin only (see above), then as `workspace.write` judges it.
  const writeWorkspace = async (request, response) => {
    const answer = (status, value) => {
      const body = Buffer.from(JSON.stringify(value));
      response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': body.length, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      response.end(body);
    };
    const refused = (status, error) => answer(status, { code: error.code, message: error.message });
    const own = new Set(['127.0.0.1', 'localhost', '[::1]', host].map((name) => `${name.includes(':') && !name.startsWith('[') ? `[${name}]` : name}:${server.address().port}`));
    const origin = request.headers.origin;
    const site = request.headers['sec-fetch-site'];
    if (!own.has(String(request.headers.host)) || (origin !== undefined && origin !== `http://${request.headers.host}`) || (site !== undefined && site !== 'same-origin' && site !== 'none')) {
      refused(403, new PrismCodeError('workspace.origin', 'A file of the workspace is written only from the origin that serves it, on this machine.'));
      return;
    }
    let asked;
    try {
      if (!/^application\/json/.test(String(request.headers['content-type'] ?? ''))) throw new Error('the body is not application/json');
      asked = JSON.parse((await readBody(request, 1024 + 2 * WORKSPACE_WRITE_LIMIT)).toString('utf8'));
      if (typeof asked?.path !== 'string' || typeof asked.text !== 'string') throw new Error('the body is not { path, text }');
    } catch (error) {
      refused(400, new PrismCodeError('workspace.write', `The write was not read: ${error.message}.`));
      return;
    }
    try {
      answer(200, { written: await workspace.write(asked.path, asked.text) });
    } catch (error) {
      if (!(error instanceof PrismCodeError)) throw error;
      refused(403, error);
    }
  };
  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    if (hosted && url.pathname === SERVED_WORKSPACE_PATH) {
      if (request.method === 'POST' && typeof workspace?.write === 'function') { await writeWorkspace(request, response); return; }
      if (request.method !== 'GET' && request.method !== 'HEAD') { response.writeHead(405).end(); return; }
      const read = typeof workspace === 'function' ? workspace : workspace?.read;
      let body = null;
      try { body = typeof read === 'function' ? Buffer.from(JSON.stringify(read())) : null; } catch { body = null; }
      if (body === null) { response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('not found'); return; }
      response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'content-length': body.length, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      response.end(request.method === 'HEAD' ? undefined : body);
      return;
    }
    if (live && url.pathname === LIVE_EVENTS_PATH) {
      response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
      response.write(`event: holo\ndata: ${JSON.stringify({ label, page: false })}\n\n`);
      listeners.add(response);
      request.on('close', () => listeners.delete(response));
      return;
    }
    if (live && url.pathname === LIVE_SCRIPT_PATH) {
      response.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      response.end(LIVE_SCRIPT);
      return;
    }
    // A holo this server gives, by its κ-label: one address per holo, so no cache between a page and this server can
    // hand back an earlier holo for a later one. Bytes are only ever the label's own.
    const named = url.pathname.startsWith(SERVED_LABEL_PATH) ? served.get(`blake3:${url.pathname.slice(SERVED_LABEL_PATH.length)}`) : undefined;
    if (hosted && named !== undefined) {
      response.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': named.length, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' });
      response.end(request.method === 'HEAD' ? undefined : named);
      return;
    }
    if (hosted && (url.pathname === SERVED_HOLO_PATH || url.pathname.startsWith(SERVED_SHELL_PATH))) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405).end();
        return;
      }
      if (url.pathname === SERVED_HOLO_PATH) {
        response.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': holoBytes.length, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
        response.end(request.method === 'HEAD' ? undefined : holoBytes);
        return;
      }
      const path = decodeURIComponent(url.pathname.slice(SERVED_SHELL_PATH.length)) || 'index.html';
      shellServed = true;
      // The IDE the pinned release names, from IPFS through this server: the page is told to read it here, by label.
      const ide = shell.pin?.ide ? await ideFile(shell, path, request.headers.host) : undefined;
      const found = ide !== undefined ? ide : SHELL_PATH.test(path) && !path.split('/').includes('..') ? await shellFile(shell, release, path) : null;
      if (!found) {
        response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('not found');
        return;
      }
      const served = path === 'space.html' ? withLive(path, found.bytes) : found.bytes;
      response.writeHead(found.status ?? 200, { 'content-type': CONTENT_TYPES[extname(path)] ?? found.type ?? 'application/octet-stream', 'content-length': served.length, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
      response.end(request.method === 'HEAD' ? undefined : served);
      return;
    }
    if (request.method === 'POST' && url.pathname === '/_hologram/intent') {
      let outputs;
      try {
        const body = JSON.parse((await readBody(request, bodyLimit)).toString('utf8'));
        if (body.version !== INTENT_VERSION || body.name !== INTENT_NAME || typeof body.payload !== 'string') {
          throw new Error('not an application.invoke intent');
        }
        const result = await current.dispatch(encoder.encode(body.payload));
        outputs = [decoder.decode(result)].slice(0, MAX_INTENT_OUTPUTS);
      } catch (error) {
        response.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ version: INTENT_VERSION, error: String(error.message ?? error) }));
        return;
      }
      response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({ version: INTENT_VERSION, outputs }));
      return;
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405).end();
      return;
    }
    const name = url.pathname === '/' ? entry : decodeURIComponent(url.pathname.slice(1));
    const content = files.get(name) ? withLive(name, files.get(name)) : null;
    if (!content) {
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('not found');
      return;
    }
    response.writeHead(200, {
      'content-type': CONTENT_TYPES[extname(name)] ?? 'application/octet-stream',
      'content-length': content.length,
      'cache-control': 'no-store',
      'content-security-policy': VIEW_CONTENT_SECURITY_POLICY,
      'x-content-type-options': 'nosniff',
    });
    response.end(request.method === 'HEAD' ? undefined : Buffer.from(content));
  });
  await new Promise((resolveListen, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolveListen);
  });
  const address = server.address();
  const urlOf = `http://${host}:${address.port}/`;
  return {
    server,
    url: urlOf,
    holospaceUrl: hosted ? new URL(`${SERVED_SHELL_PATH}space.html`, urlOf).href : null,
    shellSynced,
    /** The holospace this run serves (`holospaceRuntime`), or null when it serves none. */
    runtime: () => (hosted ? holospaceRuntime(shell, release) : Promise.resolve(null)),
    /**
     * `live` only: serve `next` and its holo from now on, and tell every page listening the new holo's label. A holo
     * with the label already running reloads no page, so a save that changes nothing keeps every page's state.
     * Returns `{ label, changed }`.
     */
    swap: (next, nextHolo) => {
      if (!live) throw new TypeError('swap needs a server started with live');
      const before = label;
      const pageBefore = viewDigest(files);
      current = next;
      files = next.view.files;
      entry = next.view.entry ?? 'index.html';
      if (nextHolo instanceof Uint8Array) holoBytes = Buffer.from(nextHolo);
      label = holoBytes ? kappa(new Uint8Array(holoBytes)) : null;
      if (label) served.set(label, holoBytes);
      const changed = label === null || label !== before;
      // Whether the page itself changed decides if open pages reload, or keep their state and take the new model.
      const page = viewDigest(files) !== pageBefore;
      if (changed) for (const listener of listeners) listener.write(`event: holo\ndata: ${JSON.stringify({ label, page })}\n\n`);
      return { label, changed, page };
    },
    close: () => new Promise((resolveClose) => {
      for (const listener of listeners) listener.end();
      server.close(() => resolveClose());
    }),
  };
}

/**
 * `Prism.fromEnv()`, docker-py's `docker.from_env()` (issue #441): the client of
 * `createPrism` with this machine's configuration and no daemon.
 *
 * - `containers` keep their records in `$PRISM_HOME/containers` (`fileContainerStore`).
 * - `images` keeps built and pulled images in `$PRISM_IMAGES`, else `$PRISM_HOME/images` (`fileImageStore`).
 * - `images.build` starts no builder of its own: prism-code runs none. A caller that has one passes `docker`;
 *   the CLI's `build` builds in this process instead (journey/engine.mjs).
 * - `system.info({ path })` and `system.version({ path })` read `<path>/prismpm.lock`.
 * - `auth` logs in and out through Docker's credential stores and holds signing identities.
 *
 * `options.env` replaces `process.env`. Any other option is `createPrism`'s and wins
 * over these defaults, so a test can pass its own `store` or `docker`.
 */
function fromEnv(options = {}) {
  const { env = process.env, ...rest } = options;
  return createPrism({
    store: fileContainerStore(containersDirectory(env)),
    imageStore: fileImageStore(imagesDirectory(env)),
    readLock: (directory) =>
      readFile(join(toPath(directory), 'prismpm.lock'), 'utf8').catch((error) => {
        if (error.code === 'ENOENT') return null;
        return fail('system.lock', `cannot read ${join(toPath(directory), 'prismpm.lock')}: ${error.message}`);
      }),
    auth: createAuth({ env }),
    ...rest,
  });
}

/** The client entry point: `Prism.fromEnv()`. `Prism.create` is `createPrism`, for a client configured by hand. */
export const Prism = Object.freeze({ fromEnv, create: createPrism });

// Signing and checking attestations (#272). The sigstore packages they need are optional and load on first use.
export { experimental_verifyAttestations, experimental_verifyBundle, GITHUB_ACTIONS_ISSUER } from './attest.mjs';
export { experimental_attest, experimental_signStatements } from './attest-write.mjs';

// Moving holos to and from a registry or a local store (#292).
export { experimental_push, experimental_pull, openEndpoint, MAX_HOLO_BYTES, PUSH_SCHEMA, PULL_SCHEMA } from './push-pull.mjs';
export { parseReference, formatReference } from './oci-reference.mjs';
export { createRegistryClient, parseChallenge, isLoopback } from './oci-registry.mjs';
export { dockerCredentials } from './oci-auth.mjs';
export { openStore } from './oci-store.mjs';
export {
  holoManifest,
  referrerManifest,
  registryStatement,
  registryStatements,
  fingerprintTag,
  referrersTag,
  HOLO_MEDIA_TYPE,
  MANIFEST_MEDIA_TYPE,
  INDEX_MEDIA_TYPE,
  EMPTY_DESCRIPTOR,
  ANNOTATION,
  CREATED,
} from './oci-manifest.mjs';
export { exportBrowser as experimental_exportBrowser, checkExport as experimental_checkExport } from './export.mjs';

// The proof record of a holo, checked again on this machine (journey/reprove-here.mjs). The functions themselves,
// which a page binds to its own kernel and LexLean, are `prism-code/reprove`.
/**
 * Experimental. The `reprove` function `check` and `experimental_verify` take, bound to Lean's kernel as this
 * package ships it: `experimental_verify(holo, { reprove: experimental_reproveHere() })`. Nothing is opened until
 * a holo that carries a proof record is given.
 */
export function experimental_reproveHere(options = {}) {
  return async (holo) => (await import('./journey/reprove-here.mjs')).reproveHere(options)(holo);
}
/** Experimental. The `relex` function they take, bound to LexLean's front end as this package ships it. */
export function experimental_relexHere(options = {}) {
  return async (holo) => (await import('./journey/reprove-here.mjs')).relexHere(options)(holo);
}
