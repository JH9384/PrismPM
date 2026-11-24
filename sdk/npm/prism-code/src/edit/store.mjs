/**
 * The versions of an app's page as it is changed on screen or in code (DK-53). Every version is the page's files,
 * each kept once under the BLAKE3 label of its bytes, and named by the label of the HOLOVIEW bundle those files make
 * (`page`) and, once sealed, by the address of the holo a build of them writes (`address`). Nothing is overwritten:
 * a version is added, and undo, redo and restore move which version is on disk.
 *
 * It lives in the model root's `.prism/edit/`, which no build reads (lexlean-wasm.mjs skips `.prism`), so keeping
 * versions never changes what is built.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { kappa } from '../blake3.mjs';
import { PrismCodeError } from '../errors.mjs';
import { pageFiles } from '../journey/app-view.mjs';

const SCHEMA = 'prism/edit-versions/1';
const KEEP_HOLOS = 32;
const HEX = /^blake3:([0-9a-f]{64})$/;

/** The files under `view/` of the model root `dir`: a Map of paths relative to `view/` to bytes, sorted by path. */
export function readPage(dir) {
  const root = join(dir, 'view');
  const files = new Map();
  if (!existsSync(root)) return files;
  const visit = (d, rel) => {
    for (const entry of readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const r = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) visit(join(d, entry.name), r);
      else if (entry.isFile()) files.set(r, new Uint8Array(readFileSync(join(d, entry.name))));
    }
  };
  visit(root, '');
  return files;
}

/** The label of a page: its files, each framed by its path and length, in path order. */
export function pageLabel(files) {
  const enc = new TextEncoder();
  const parts = [];
  let length = 0;
  for (const path of [...files.keys()].sort()) {
    const head = enc.encode(`${path}\0${files.get(path).length}\0`);
    parts.push(head, files.get(path));
    length += head.length + files.get(path).length;
  }
  const all = new Uint8Array(length);
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return kappa(all);
}

const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/** The paths whose bytes differ between two pages, either way. */
export function changedPaths(before, after) {
  const paths = new Set([...before.keys(), ...after.keys()]);
  return [...paths].filter((p) => !before.has(p) || !after.has(p) || !same(before.get(p), after.get(p))).sort();
}

/**
 * The version store of the model root `dir`. `open(files)` reads it, and adds the page as it is on disk as a version
 * when it is not the one the store last left there. Returns the store's methods; every one keeps the record on disk.
 */
export function versionStore(dir) {
  const root = join(dir, '.prism', 'edit');
  const blobs = join(root, 'blobs');
  const holos = join(root, 'holo');
  const logFile = join(root, 'versions.json');
  let log = { schema: SCHEMA, head: null, undo: [], redo: [], versions: [] };

  const blobPath = (label) => {
    const m = HEX.exec(label);
    if (!m) throw new PrismCodeError('edit.store', `${label} is not a BLAKE3 label`);
    return join(blobs, m[1].slice(0, 2), m[1].slice(2));
  };
  const put = (bytes) => {
    const label = kappa(bytes);
    const path = blobPath(label);
    if (!existsSync(path)) {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(`${path}.part`, bytes);
      renameSync(`${path}.part`, path);
    }
    return label;
  };
  const get = (label) => {
    const bytes = new Uint8Array(readFileSync(blobPath(label)));
    if (kappa(bytes) !== label) throw new PrismCodeError('edit.store', `the kept file ${label} does not derive to its label; it was changed behind the editor's back`);
    return bytes;
  };
  const save = () => {
    mkdirSync(root, { recursive: true });
    writeFileSync(`${logFile}.part`, `${JSON.stringify(log, null, 1)}\n`);
    renameSync(`${logFile}.part`, logFile);
  };

  const store = {
    root,
    /** Every version, oldest first: `{ n, at, what, by, page, address, files }`. */
    get versions() {
      return log.versions;
    },
    get head() {
      return log.head;
    },
    canUndo: () => log.undo.length > 0,
    canRedo: () => log.redo.length > 0,
    version: (n) => log.versions.find((v) => v.n === n) ?? null,
    /** The page's files of version `n`, each read back only if its bytes derive to their label. */
    files(n) {
      const v = store.version(n);
      if (!v) throw new PrismCodeError('edit.store', `there is no version ${n}`);
      return new Map(Object.entries(v.files).map(([path, label]) => [path, get(label)]));
    },
    open(files) {
      if (existsSync(logFile)) {
        try {
          const read = JSON.parse(readFileSync(logFile, 'utf8'));
          if (read?.schema === SCHEMA && Array.isArray(read.versions)) log = read;
        } catch {
          // A record that does not read is started again; the files it named stay under their labels.
        }
      }
      const head = store.version(log.head);
      if (!head || head.page !== pageLabel(files)) return store.add(files, { what: head ? 'Changed outside the editor' : 'The page as it was opened', by: 'disk', keepRedo: false });
      return head;
    },
    /** Adds the page `files` as a new version on disk now, unless it is the head already. */
    add(files, { what, by, keepRedo = false }) {
      const page = pageLabel(files);
      const head = store.version(log.head);
      if (head && head.page === page) return head;
      const v = { n: (log.versions.at(-1)?.n ?? 0) + 1, at: new Date().toISOString(), what: String(what).slice(0, 200), by, page, address: null, sealMs: null, files: Object.fromEntries([...files].map(([path, bytes]) => [path, put(bytes)])) };
      log.versions.push(v);
      if (head) log.undo.push(head.n);
      if (!keepRedo) log.redo = [];
      log.head = v.n;
      save();
      return v;
    },
    /** Records the holo address version `n` seals to, and keeps the holo's bytes (the last few versions'). */
    sealed(n, { address, bytes, ms }) {
      const v = store.version(n);
      if (!v) return;
      v.address = address;
      v.sealMs = ms;
      if (bytes) {
        const m = HEX.exec(address);
        mkdirSync(holos, { recursive: true });
        writeFileSync(join(holos, `${m[1]}.holo`), bytes);
        const kept = readdirSync(holos).map((name) => ({ name, at: statSync(join(holos, name)).mtimeMs })).sort((a, b) => b.at - a.at);
        for (const old of kept.slice(KEEP_HOLOS)) rmSync(join(holos, old.name), { force: true });
      }
      save();
    },
    /** Moves the head back one step and resolves the version now on disk, or null. The caller writes its files. */
    undo() {
      if (!log.undo.length) return null;
      log.redo.push(log.head);
      log.head = log.undo.pop();
      save();
      return store.version(log.head);
    },
    redo() {
      if (!log.redo.length) return null;
      log.undo.push(log.head);
      log.head = log.redo.pop();
      save();
      return store.version(log.head);
    },
  };
  return store;
}

/**
 * Writes `files` as the page under `dir/view/`, changing only the files that differ and removing those it no longer
 * holds. Refuses a page the build would refuse (app-view.mjs) before anything is written.
 */
export function writePage(dir, files) {
  pageFiles(new Map([...files].map(([path, bytes]) => [`view/${path}`, bytes])));
  const root = join(dir, 'view');
  // Each file is written beside the store and moved into place, so view/ never holds a half-written file or one
  // the editor names: a build that reads it while the editor writes sees the old page or the new one.
  const tmp = join(dir, '.prism', 'edit', 'tmp');
  mkdirSync(tmp, { recursive: true });
  const now = readPage(dir);
  for (const path of changedPaths(now, files)) {
    const target = join(root, ...path.split('/'));
    if (!files.has(path)) {
      rmSync(target, { force: true });
      continue;
    }
    mkdirSync(dirname(target), { recursive: true });
    const part = join(tmp, kappa(files.get(path)).slice(7, 23));
    writeFileSync(part, files.get(path));
    renameSync(part, target);
  }
}
