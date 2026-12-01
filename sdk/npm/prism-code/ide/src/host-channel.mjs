// The IDE's side of holospace-ide/1: Prism IDE framed by a holospace from the IDE's own origin, reaching that
// holospace only over one MessageChannel, which the holospace gates call by call (its IDE boundary, HK-09).
//
//   1. The page, opened with #host=holospace-ide/1 inside a frame, posts { holospaceIde: "hello", protocol } to its
//      parent (targetOrigin "*": it carries nothing). It says hello again until it is answered, so a holospace that
//      starts listening late still hears it.
//   2. The parent posts { holospaceIde: "connect", protocol, space, app, limits, store } with a port. Only a message
//      whose source is this frame's parent window is taken.
//   3. Everything after is on the port: { id, call, args } answered { id, ok, value } or { id, ok: false, error },
//      and { event: "writable", value } when the store's lock moves, and { event: "changed", value: [paths] } when the
//      holospace wrote files into the workspace from elsewhere (a local project's disk, under &dev).
//
// `hostOverPort` builds an object in the shape the same-origin `holospaceHost` has, so the rest of the IDE is unchanged:
// space.{ id, address, workspace, storage }, app.{ address, name, from, holo }, project ("new" when the holospace connected with app: null), limits, store, replace, run, files, view.
// What the holospace no longer hands over as code is done here: the workbench's file system provider is built from
// the workspace calls (workbenchProvider), and a View is rendered here (host-view.mjs).
import { serveIntents, viewDocument, viewFiles } from './host-view.mjs';

export const PROTOCOL = 'holospace-ide/1';

/** Whether this page was opened to be hosted over the channel: the hash names the protocol and the page is framed. */
export function channelAsked(win = globalThis) {
  try {
    const hash = new URLSearchParams(String(win.location?.hash ?? '').replace(/^#/, ''));
    return hash.get('host') === PROTOCOL && win.parent != null && win.parent !== win;
  } catch { return false; }
}

const fail = (code, message) => Object.assign(new Error(message), { code });

/**
 * The handshake. Resolves with { port, connect } once the parent connects; rejects with code ide.connect when it does
 * not within `timeout` ms. `every` is how often hello is said again.
 */
/** What this editor draws itself, said with each hello, so a holospace need not draw the same thing beside it. */
export const SHOWS = Object.freeze(['preview', 'terminal']);

export function handshake(win = globalThis, { timeout = 60000, every = 500 } = {}) {
  return new Promise((resolve, reject) => {
    const hello = () => { try { win.parent.postMessage({ holospaceIde: 'hello', protocol: PROTOCOL, shows: SHOWS }, '*'); } catch { /* said again */ } };
    let again = null;
    let late = null;
    const stop = () => { win.removeEventListener('message', onMessage); clearInterval(again); clearTimeout(late); };
    function onMessage(event) {
      const data = event.data;
      if (event.source !== win.parent || data === null || typeof data !== 'object' || data.holospaceIde !== 'connect') return;
      if (data.protocol !== PROTOCOL) { stop(); reject(fail('ide.protocol', `the holospace speaks ${JSON.stringify(data.protocol)}, not ${PROTOCOL}`)); return; }
      const port = event.ports?.[0];
      if (!port) return;
      stop();
      resolve({ port, origin: event.origin, connect: data });
    }
    win.addEventListener('message', onMessage);
    hello();
    again = setInterval(hello, every);
    late = setTimeout(() => { stop(); reject(fail('ide.connect', `the holospace did not connect within ${Math.round(timeout / 1000)} s`)); }, timeout);
  });
}

/** Calls over a port: call(name, ...args) -> value, an error with the holospace's code when it refuses. */
export function portCaller(port) {
  const waiting = new Map();
  const listeners = new Map(); // event -> Set
  let next = 0;
  port.onmessage = ({ data }) => {
    if (data === null || typeof data !== 'object') return;
    if (typeof data.event === 'string') { for (const listener of [...(listeners.get(data.event) ?? [])]) { try { listener(data.value); } catch { /* one listener does not stop the rest */ } } return; }
    const done = waiting.get(data.id);
    if (!done) return;
    waiting.delete(data.id);
    if (data.ok === true) done.resolve(data.value);
    else done.reject(fail(String(data.error?.code ?? 'ide.error'), String(data.error?.message ?? data.error?.code ?? 'the holospace refused')));
  };
  port.start?.();
  return {
    call(call, ...args) {
      const id = ++next;
      return new Promise((resolve, reject) => {
        waiting.set(id, { resolve, reject });
        try { port.postMessage({ id, call, args }); } catch (error) { waiting.delete(id); reject(fail('ide.send', String(error?.message ?? error))); }
      });
    },
    on(event, listener) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(listener);
      return () => listeners.get(event)?.delete(listener);
    },
  };
}

// The text form the holospace's own runner gives requests and answers (holospace-shell session.mjs): text as text;
// other bytes, and text with control characters in it, as "hex:" and hex digits. A request typed "hex:…" is those bytes.
const strict = new TextDecoder('utf-8', { fatal: true });
const hexOf = (bytes) => 'hex:' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
export const asText = (bytes) => { try { const text = strict.decode(bytes); return /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text) ? hexOf(bytes) : text; } catch { return hexOf(bytes); } };
export const asBytes = (text) => (/^hex:(?:[0-9a-f]{2})*$/.test(text) ? Uint8Array.from(text.slice(4).match(/../g) ?? [], (h) => parseInt(h, 16)) : new TextEncoder().encode(text));
const bytesOf = (value) => (value instanceof Uint8Array ? value : ArrayBuffer.isView(value) ? new Uint8Array(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength)) : value instanceof ArrayBuffer ? new Uint8Array(value) : value);

/** The workspace as the IDE reads it, over the workspace.* calls. readDirectory gives { name, dir }, as Holospace's provider does. */
export function workspaceOver(call) {
  return Object.freeze({
    stat: (path) => call('workspace.stat', path),
    readDirectory: async (path) => (await call('workspace.readDirectory', path)).map(([name, type]) => ({ name, dir: (type & 2) !== 0 })),
    readFile: async (path) => bytesOf(await call('workspace.readFile', path)),
    writeFile: (path, bytes, options = {}) => call('workspace.writeFile', path, bytesOf(bytes), { create: options.create !== false, overwrite: options.overwrite !== false }),
    // Taken as a Map, [[path, bytes]] or { path: bytes }; sent as [[path, bytes]].
    writeFiles: (files) => call('workspace.writeFiles', (files instanceof Map ? [...files] : Array.isArray(files) ? files : Object.entries(files)).map(([path, bytes]) => [path, bytesOf(bytes)])),
    createDirectory: (path) => call('workspace.createDirectory', path),
    delete: (path, options = {}) => call('workspace.delete', path, { recursive: options.recursive === true }),
    rename: (from, to, options = {}) => call('workspace.rename', from, to, { overwrite: options.overwrite === true }),
    label: () => call('workspace.label'),
  });
}

// The workbench's numbers (vs/platform/files/common/files), restated: they are part of its interface.
export const FileType = Object.freeze({ Unknown: 0, File: 1, Directory: 2 });
export const FileChangeType = Object.freeze({ UPDATED: 0, ADDED: 1, DELETED: 2 });
// FileReadWrite | PathCaseSensitive; Readonly when another tab holds the store.
export const CAPABILITIES = 2 | 1024;
export const READONLY = 2048;
// What the holospace's refusals are called in the workbench, which reads the name of the error.
const NAMES = Object.freeze({ 'fs.absent': 'EntryNotFound', 'fs.exists': 'EntryExists', 'fs.is-folder': 'EntryIsADirectory', 'fs.not-folder': 'EntryNotADirectory', 'fs.path': 'NoPermissions', 'fs.denied': 'NoPermissions', 'host.gate.deny': 'NoPermissions', 'ide.refused': 'NoPermissions', 'fs.quota': 'EntryExceedsStorageQuota', 'fs.conflict': 'Unavailable', 'store.locked': 'Unavailable', 'store.busy': 'Unavailable', 'machine.not-running': 'Unavailable' });
export function asWorkbenchError(error) {
  const code = NAMES[error?.code] ?? 'Unknown';
  const out = new Error(error?.message ?? String(error));
  out.name = `${code} (FileSystemError)`;
  out.code = code;
  out.cause = error;
  return out;
}
const PATH_MAXIMUM = 1024;
/** A workspace path from the workbench's: no leading or trailing slash, nothing that leaves the folder. */
export function checkPath(path) {
  if (typeof path !== 'string') throw fail('fs.path', 'a path is text');
  const trimmed = path.replace(/^\/+|\/+$/g, '');
  if (trimmed === '') return '';
  if (trimmed.length > PATH_MAXIMUM) throw fail('fs.path', `a path is at most ${PATH_MAXIMUM} characters`);
  for (const segment of trimmed.split('/')) {
    if (segment === '' || segment === '.' || segment === '..') throw fail('fs.path', `${JSON.stringify(path)} is not a path inside the workspace`);
    if (/[\u0000-\u001f\u007f\\]/.test(segment)) throw fail('fs.path', `${JSON.stringify(path)} has a character a file name here may not have`);
  }
  return trimmed;
}

/** Every file and folder of a workspace as { path, dir }, stopping at `limit`. */
async function walk(workspace, limit) {
  const out = [];
  const visit = async (folder) => {
    for (const entry of await workspace.readDirectory(folder)) {
      if (out.length >= limit) return;
      const at = folder === '' ? entry.name : `${folder}/${entry.name}`;
      out.push({ path: at, dir: entry.dir });
      if (entry.dir) await visit(at);
    }
  };
  await visit('');
  return out;
}

/**
 * The workbench's file system provider over a channel workspace (workspaceOver), as Holospace's own
 * (holospace-shell workbench.mjs) behaves: the same methods, error names and change events, and the folder read-only
 * while another tab holds the store. A change made behind the IDE is found while the workbench watches: the folder's
 * label is asked every `every` ms, and only when it moved is the folder walked and compared, by size and by
 * `digest(bytes)` (or the holospace's mtime where no digest is given or a file is large).
 */
export function workbenchProvider(workspace, { root = '/workspace', clock = () => Date.now(), every = 1000, digest = null, digestMaximum = 262144, limit = 500, timer = { set: (work, ms) => setInterval(work, ms), clear: (id) => clearInterval(id) }, readonly = null, onReadonly = null } = {}) {
  const listeners = new Set();
  const born = clock();
  const touched = new Map(); // path -> when this provider saw it change
  const seen = new Map(); // path -> what stat last answered: "dir" or size and mtime
  let pattern = null;
  let baseline = null;
  let lastLabel;
  let watchers = 0;
  let ticking = null;
  let turn = Promise.resolve();
  const snapshot = async () => {
    const state = new Map();
    for (const entry of await walk(workspace, limit)) {
      if (entry.dir) { state.set(entry.path, 'dir'); continue; }
      const found = await workspace.stat(entry.path);
      state.set(entry.path, digest && found.size <= digestMaximum ? `${found.size}:${await digest(await workspace.readFile(entry.path))}` : `${found.size}:${found.mtime ?? ''}`);
    }
    return state;
  };
  const check = (own = []) => {
    const mine = (path) => own.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
    turn = turn.then(async () => {
      if (watchers === 0) return [];
      // The folder's label first: when it has not moved, nothing in it has, and nothing more is asked.
      const label = await workspace.label().catch(() => null);
      if (baseline !== null && label !== null && label === lastLabel) return [];
      const now = await snapshot();
      lastLabel = label;
      if (baseline === null) { baseline = now; return []; }
      const changes = [];
      for (const [path, version] of now) { if (!baseline.has(path)) changes.push({ type: FileChangeType.ADDED, path }); else if (baseline.get(path) !== version) changes.push({ type: FileChangeType.UPDATED, path }); }
      for (const path of baseline.keys()) if (!now.has(path)) changes.push({ type: FileChangeType.DELETED, path });
      baseline = now;
      const theirs = changes.filter((change) => !mine(change.path)).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
      for (const change of theirs) touched.set(change.path, clock());
      if (theirs.length > 0 && pattern) emit(theirs.map((change) => ({ type: change.type, resource: uriOf(pattern, change.path) })));
      return theirs;
    }).catch(() => []); // a folder that cannot be read now is compared next time
    return turn;
  };
  const inside = (resource) => {
    pattern ??= resource;
    const path = String(resource?.path ?? '');
    if (path !== root && !path.startsWith(`${root}/`)) throw asWorkbenchError(fail('fs.absent', `${path} is outside ${root}`));
    return checkPath(path.slice(root.length));
  };
  const uriOf = (resource, path) => (typeof resource?.with === 'function' ? resource.with({ path: path === '' ? root : `${root}/${path}` }) : { ...resource, path: path === '' ? root : `${root}/${path}` });
  const emit = (changes) => { for (const listener of [...listeners]) listener(changes); };
  const guard = (work) => async (...args) => { try { return await work(...args); } catch (error) { throw error?.name?.endsWith('(FileSystemError)') ? error : asWorkbenchError(error); } };

  return {
    get capabilities() { return CAPABILITIES | (readonly?.() ? READONLY : 0); },
    onDidChangeCapabilities(listener) {
      const remove = onReadonly ? onReadonly(() => listener()) : () => {};
      return { dispose: () => remove() };
    },
    // The workbench keeps the read-only mark of the stat a file was opened with, so when the lock moves every file it
    // has asked about is announced as changed: it asks again and takes the new mark. Unsaved edits are not touched.
    announceReadonly() {
      if (pattern === null) return 0;
      const files = [...seen].filter(([, version]) => version !== 'dir').map(([path]) => path);
      if (files.length > 0) emit(files.map((path) => ({ type: FileChangeType.UPDATED, resource: uriOf(pattern, path) })));
      return files.length;
    },
    onDidChangeFile(listener) {
      listeners.add(listener);
      return { dispose: () => listeners.delete(listener) };
    },
    watch(resource) {
      pattern ??= resource;
      watchers += 1;
      if (watchers === 1) { check(); ticking = timer.set(() => { check(); }, every); }
      let live = true;
      return { dispose() {
        if (!live) return;
        live = false;
        watchers -= 1;
        if (watchers === 0) { timer.clear(ticking); ticking = null; baseline = null; lastLabel = undefined; }
      } };
    },
    /** Compare the watched folder now, without waiting for the timer. Gives the changes it announced. */
    poll: () => check(),
    stat: guard(async (resource) => {
      const path = inside(resource);
      const found = await workspace.stat(path);
      const dir = (found.type & FileType.Directory) !== 0;
      const version = dir ? 'dir' : `${found.size}:${found.mtime ?? ''}`;
      if (seen.has(path) && seen.get(path) !== version) touched.set(path, clock());
      seen.set(path, version);
      const mtime = Math.max(Number(found.mtime) || 0, touched.get(path) ?? 0) || born;
      return { type: dir ? FileType.Directory : FileType.File, ctime: Number(found.ctime) || born, mtime, size: found.size ?? 0, ...(readonly?.() ? { permissions: 1 } : {}) };
    }),
    readdir: guard(async (resource) => (await workspace.readDirectory(inside(resource))).map((entry) => [entry.name, entry.dir ? FileType.Directory : FileType.File])),
    readFile: guard(async (resource) => workspace.readFile(inside(resource))),
    writeFile: guard(async (resource, content, options = {}) => {
      const path = inside(resource);
      const existed = await workspace.stat(path).then(() => true, () => false);
      await workspace.writeFile(path, content, { create: options.create !== false, overwrite: options.overwrite !== false });
      touched.set(path, clock());
      emit([{ type: existed ? FileChangeType.UPDATED : FileChangeType.ADDED, resource }]);
      check([path]);
    }),
    mkdir: guard(async (resource) => {
      const path = inside(resource);
      await workspace.createDirectory(path);
      emit([{ type: FileChangeType.ADDED, resource }]);
      check([path]);
    }),
    delete: guard(async (resource, options = {}) => {
      const path = inside(resource);
      await workspace.delete(path, { recursive: options.recursive === true });
      for (const map of [touched, seen]) for (const key of [...map.keys()]) if (key === path || key.startsWith(`${path}/`)) map.delete(key);
      emit([{ type: FileChangeType.DELETED, resource }]);
      check([path]);
    }),
    rename: guard(async (from, to, options = {}) => {
      const source = inside(from);
      const target = inside(to);
      await workspace.rename(source, target, { overwrite: options.overwrite === true });
      touched.set(target, clock());
      emit([{ type: FileChangeType.DELETED, resource: from }, { type: FileChangeType.ADDED, resource: to }]);
      check([source, target]);
    }),
    /** Tell the workbench that a file changed underneath it, for a caller that knows without waiting for the watch. */
    refresh(resource, path, type = FileChangeType.UPDATED) {
      const at = checkPath(path);
      touched.set(at, clock());
      emit([{ type, resource: uriOf(resource, at) }]);
    },
  };
}

/**
 * The host object over a connected port, in the shape of the same-origin holospaceHost. `connect` is the parent's
 * connect message. `digest` names a file's bytes for the workbench's watch (BLAKE3 in the page). `scope` is the window
 * whose pagehide closes what is still open.
 */
export function hostOverPort(port, connect, { digest = null, scope = null } = {}) {
  const { call, on } = portCaller(port);
  const workspace = workspaceOver(call);
  const storage = Object.freeze({
    readFile: async (path) => bytesOf(await call('storage.readFile', path)),
    writeFile: (path, bytes) => call('storage.writeFile', path, bytesOf(bytes)),
  });
  let writable = connect?.store?.writable ?? 'unknown';
  const writableListeners = new Set();
  on('writable', (value) => { writable = value; for (const listener of [...writableListeners]) listener(value); });
  const store = Object.freeze({
    get writable() { return writable; },
    onWritable(listener) { writableListeners.add(listener); return () => writableListeners.delete(listener); },
  });
  // Handles the holospace holds for this page. One app runs at a time here: making a runner closes every other handle,
  // the one that ran before and any opened only to be judged; leaving the page closes them all.
  const handles = new Set();
  const close = (handle) => { handles.delete(handle); call('run.close', handle).catch(() => {}); };
  scope?.addEventListener?.('pagehide', () => { for (const handle of [...handles]) close(handle); });
  const run = Object.freeze({
    async open(bytes) {
      const opened = await call('run.open', bytesOf(bytes));
      if (opened?.handle !== undefined && opened?.handle !== null) handles.add(opened.handle);
      return opened;
    },
    runner(opened) {
      if (opened?.verdict !== 'verified' || opened?.handle === undefined || opened?.handle === null) throw fail('shell.not-verified', 'only a verified app runs');
      for (const handle of [...handles]) if (handle !== opened.handle) close(handle);
      return Object.freeze({
        stateful: opened.stateful ?? null,
        // One request, one answer: the holospace's run.dispatch gives one answer's bytes.
        async step(request) { return [asText(bytesOf(await call('run.dispatch', opened.handle, asBytes(request))))]; },
        close() { if (handles.has(opened.handle)) close(opened.handle); },
      });
    },
  });
  // The holospace's own shell, drawn in this page's terminal panel. The shell, its prompt and its line editing are the
  // holospace's; this page sends what is typed and draws what comes back ({ event: "terminal", value: { id, text } },
  // text null once the shell has ended). A holospace that offers none refuses the call, and the caller keeps its own.
  const terminal = Object.freeze({
    async open({ cols = 80, rows = 24, write, ended = () => {} }) {
      // The shell's first words (its prompt) are sent before the answer that names the terminal: held until it is known.
      let id = null;
      const early = [];
      const take = (value) => { if (value.text === null) { off(); ended(); } else if (typeof value.text === 'string') write(value.text); };
      const off = on('terminal', (value) => { if (value === null || typeof value !== 'object') return; if (id === null) early.push(value); else if (value.id === id) take(value); });
      let opened;
      try { opened = await call('terminal.open', cols, rows); } catch (error) { off(); throw error; }
      id = opened.id;
      for (const value of early) if (value.id === id) take(value);
      return Object.freeze({
        id, name: typeof opened.name === 'string' ? opened.name : 'holospace',
        input: (text) => call('terminal.input', id, String(text)).catch(() => {}),
        resize: (toCols, toRows) => call('terminal.resize', id, toCols, toRows).catch(() => {}),
        close: () => { off(); call('terminal.close', id).catch(() => {}); },
      });
    },
  });
  const space = Object.freeze({ id: connect?.space?.id ?? null, address: connect?.space?.address ?? null, workspace, storage });
  return Object.freeze({
    space,
    // The app's bytes as the holospace verified them, from the connect message: the model a holo carries is opened from
    // them (model-editor.js, holoModel). Anything that is not bytes is no holo.
    app: Object.freeze({ address: connect?.app?.address ?? null, name: connect?.app?.name ?? null, from: connect?.app?.from ?? null, holo: ArrayBuffer.isView(connect?.app?.holo) ? bytesOf(connect.app.holo) : null }),
    // A new project: the holospace said `app: null`, so there is no app to take a model from, and the IDE opens on the
    // workspace as it is (model-editor.js, openEmpty). An app with nothing known of it is not this.
    project: connect?.app === null ? 'new' : null,
    limits: connect?.limits ?? null,
    store,
    replace: (bytes) => call('replace', bytesOf(bytes)),
    run,
    terminal,
    // The space's workspace is the store's, read-only while another tab holds its lock; when the lock moves, the files
    // the workbench has open are told, so their mark follows.
    files: Object.freeze({
      workbench(provider, options = {}) {
        const stored = provider === workspace;
        const bench = workbenchProvider(provider, { digest, ...(stored ? { readonly: () => store.writable === false, onReadonly: (listener) => store.onWritable(() => listener()) } : {}), ...options });
        if (stored) store.onWritable(() => bench.announceReadonly());
        // Files the holospace wrote from elsewhere are compared at once, not at the next tick of the watch, so an open
        // editor with no unsaved edits shows the new text as soon as it lands. Only a watched workspace is compared.
        if (stored) on('changed', () => { bench.poll(); });
        return bench;
      },
    }),
    view: Object.freeze({ viewFiles, viewDocument, serveIntents }),
    // The channel itself, for what the IDE forwards as it is: a call by name, and the holospace's events by name
    // (holospace-agent.mjs: `ai.*` calls and the `ai` progress events of the Holospace Agent).
    channel: Object.freeze({ protocol: PROTOCOL, call, on }),
  });
}

/** Handshake, then the host. Rejects with the handshake's error. */
/**
 * Says to the holospace that this editor has drawn its window: the code is open in it. A holospace that showed
 * something in the editor's place while it loaded can take it away now. It is a statement, like hello: it asks
 * for nothing, and a holospace that does not know it hears nothing.
 */
export function sayDrawn(win = globalThis) {
  try { win.parent.postMessage({ holospaceIde: 'drawn', protocol: PROTOCOL }, '*'); return true; } catch { return false; }
}

export async function connectHost(win = globalThis, options = {}) {
  const { port, connect, origin } = await handshake(win, options);
  const host = hostOverPort(port, connect, { ...options, scope: win });
  return Object.freeze({ ...host, origin });
}
