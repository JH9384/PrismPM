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
import { fail } from './errors.mjs';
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
/** Where the holospace page is served, beside the app: one origin for both, so the page reads the holo as its own. */
export const SERVED_SHELL_PATH = '/holospace/';
/** Where the template project the holo was built in is served, beside the holo (template-workspace.mjs). */
export const SERVED_WORKSPACE_PATH = '/_hologram/workspace.json';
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

/**
 * One file of the holospace page. A file of the release kept is read from disk at once, so the page opens as fast as
 * the disk answers and with no network. Any other (a file this release does not list, or every file before a release is
 * kept) is asked of where the page is published, kept beside the releases, and read from there when the site does not
 * answer. Null for a file that is not there.
 */
async function shellFile(shell, release, path) {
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
 */
export async function serve(app, { port = 0, host = '127.0.0.1', holo = null, shell = null, workspace = null } = {}) {
  const files = app.view.files;
  const entry = app.view.entry ?? 'index.html';
  const bodyLimit = 65536 + (app.limits?.request ?? 65536);
  const holoBytes = holo instanceof Uint8Array ? Buffer.from(holo) : null;
  const hosted = holoBytes !== null && typeof shell?.base === 'string' && typeof shell?.dir === 'string';
  // The release kept is served at once, for as long as this server runs, so a page never mixes two releases; the one
  // published is kept in the background, whole, and served from the next run on. A first run, with none kept, takes
  // it as soon as it is whole.
  let release = hosted ? await keptRelease(shell) : null;
  const shellSynced = hosted ? syncShell(shell).then((kept) => { release ??= kept; return kept; }, () => null) : Promise.resolve(null);
  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    if (hosted && url.pathname === SERVED_WORKSPACE_PATH) {
      if (request.method !== 'GET' && request.method !== 'HEAD') { response.writeHead(405).end(); return; }
      let body = null;
      try { body = typeof workspace === 'function' ? Buffer.from(JSON.stringify(workspace())) : null; } catch { body = null; }
      if (body === null) { response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('not found'); return; }
      response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'content-length': body.length, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      response.end(request.method === 'HEAD' ? undefined : body);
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
      const found = SHELL_PATH.test(path) && !path.split('/').includes('..') ? await shellFile(shell, release, path) : null;
      if (!found) {
        response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('not found');
        return;
      }
      response.writeHead(200, { 'content-type': CONTENT_TYPES[extname(path)] ?? found.type ?? 'application/octet-stream', 'content-length': found.bytes.length, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
      response.end(request.method === 'HEAD' ? undefined : found.bytes);
      return;
    }
    if (request.method === 'POST' && url.pathname === '/_hologram/intent') {
      let outputs;
      try {
        const body = JSON.parse((await readBody(request, bodyLimit)).toString('utf8'));
        if (body.version !== INTENT_VERSION || body.name !== INTENT_NAME || typeof body.payload !== 'string') {
          throw new Error('not an application.invoke intent');
        }
        const result = await app.dispatch(encoder.encode(body.payload));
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
    const content = files.get(name);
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
    close: () => new Promise((resolveClose) => server.close(() => resolveClose())),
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
