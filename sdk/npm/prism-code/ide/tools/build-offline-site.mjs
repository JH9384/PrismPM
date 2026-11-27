// Make an assembled site work offline, by content. Run last, after build-audit-site.mjs and build-edit-site.mjs.
// Usage: node tools/build-offline-site.mjs <out dir> [commit]
//
//   <out>/offline.json   every file of the site with its BLAKE3 label and size: { schema, commit, files: { path: { kappa, bytes } },
//                        parts: { workbench: [path], theorems: [path] } }. `parts` says which files the model workbench
//                        loads when it opens, and which it loads only when a model states theorems of its own, so a
//                        loader that takes the site by its label can fetch those first and the rest when asked for.
//                        Every listed file can still be had; a part is an order, not a limit.
//   <out>/ide.json       the one label of the whole site: the BLAKE3 label of offline.json's bytes, with their size, the
//                        commit and the page the IDE starts at. An app, a frame or a shell names the IDE by this label:
//                        it reads offline.json, takes it only when its bytes derive to the label, and then takes each
//                        file only as the bytes the listing names. Nothing here checks itself.
//   <out>/sw.js          the service worker: prism-code's blake3.mjs, then ide/offline/sw-body.js
//   <out>/404.html       what the host answers for an address it has no file at. At /b/<label hex>/… (a build pinned
//                        by its label, holospace-ide/1) that is the first visit, before the worker serves this site:
//                        the page registers the worker and, once it is active, loads the same address again,
//                        which the worker then serves by label. Anywhere else it says the address is not found.
//
// The worker is one classic script, since not every browser starts a worker written as a module. prism-code's
// BLAKE3 is put in it by its own source, with its `export` words taken off: the label a page checks and the label
// the worker checks are the same code.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { kappa } from '../../src/blake3.mjs';
import { VERSION } from '../../src/version.mjs';

export const OFFLINE_SCHEMA = 'prism-ide/offline-site/1';
export const IDE_SCHEMA = 'prism-ide/label/1';

/**
 * The prism-code this site is: the release's version when it is built from the commit that set that version, and
 * otherwise the version with the commit after a `+`, as 0.11.8+a38d275b, so a build ahead of the release never
 * reports itself as the release. `release` is the commit that last changed src/version.mjs.
 */
export function siteVersion(commit, release) {
  return commit && release && commit === release ? VERSION : `${VERSION}+${String(commit ?? 'unknown').slice(0, 8)}`;
}
/** The page of the site the IDE starts at, as a path of the listing. */
export const IDE_ENTRY = 'edit/ide/index.html';

/** What names the whole site by one label: `listingBytes` are offline.json exactly as it is published. */
export function ideLabel(listingBytes, commit) {
  const listing = JSON.parse(new TextDecoder().decode(listingBytes));
  const sized = (part) => { const of = listing.parts?.[part] ?? []; return { files: of.length, bytes: of.reduce((sum, path) => sum + (listing.files[path]?.bytes ?? 0), 0) }; };
  // The sizes of the listing's parts are repeated here for a reader; the parts themselves are in the listing, which
  // is what the label covers.
  return { schema: IDE_SCHEMA, kappa: kappa(listingBytes), bytes: listingBytes.length, listing: 'offline.json', entry: listing.files?.[IDE_ENTRY] ? IDE_ENTRY : null, files: Object.keys(listing.files ?? {}).length,
    parts: { workbench: sized('workbench'), theorems: sized('theorems') }, commit, version: listing.version ?? null };
}
const ide = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The worker's source: blake3.mjs with nothing exported, then the worker's own body. */
export function workerSource() {
  const blake3 = readFileSync(join(ide, '..', 'src', 'blake3.mjs'), 'utf8');
  if (/^\s*import\s/m.test(blake3)) throw new Error('src/blake3.mjs imports another module, so it cannot be put in the worker as it is');
  const plain = blake3.replace(/^export\s+(?=(?:class|function|const|let|async)\b)/gm, '');
  if (/^export\s/m.test(plain)) throw new Error('src/blake3.mjs exports something in a form this script does not take off');
  // blake3.mjs keeps its own names to itself, inside a function, so none of them can meet a name of the worker's.
  return `// Written by tools/build-offline-site.mjs. Do not edit: change src/blake3.mjs or ide/offline/sw-body.js.\nconst kappa = (() => {\n${plain}\nreturn kappa;\n})();\n${readFileSync(join(ide, 'offline', 'sw-body.js'), 'utf8')}`;
}

/**
 * The site's 404 page. A host such as GitHub Pages answers it for any address it holds no file at, so it is what a
 * browser gets at /b/<label hex>/<path> before the worker serves the site. There it registers the worker at the
 * site's root and, once the worker is active, loads the same address once more (marked ?prism-boot=1, so a
 * worker that still does not serve it is said, not looped on). It loads nothing else and names no file by path.
 */
export function bootPage() {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Not found</title>
<style>body { font: 14px/1.5 system-ui, sans-serif; margin: 2rem; color: #222; background: #fff; } @media (prefers-color-scheme: dark) { body { color: #ddd; background: #1e1e1e; } }</style></head>
<body>
<p id="said">Nothing is published at this address.</p>
<script>
(() => {
  const said = document.getElementById('said');
  const at = new RegExp('^(.*/)b/([0-9a-f]{64})/').exec(location.pathname);
  if (!at) return;
  const [, root, hex] = at;
  const BOOT = 'prism-boot';
  const fail = (why) => { said.textContent = 'The IDE build blake3:' + hex + ' could not be opened: ' + why; };
  if (!('serviceWorker' in navigator)) return fail('this browser gives this page no service worker, and a build is served by its label only by the worker of this site.');
  if (new URLSearchParams(location.search).has(BOOT)) return fail('the worker of this site is active and still does not serve this address.');
  said.textContent = 'Opening the IDE build blake3:' + hex.slice(0, 12) + '…';
  // Once the worker is active for the site, a new load of this address is the worker's to answer.
  navigator.serviceWorker.register(root + 'sw.js', { scope: root })
    .then(() => Promise.race([navigator.serviceWorker.ready, new Promise((ok, no) => setTimeout(() => no(new Error('the worker of this site was not active within 20 s')), 20000))]))
    .then(() => { const again = new URL(location.href); again.searchParams.set(BOOT, '1'); location.replace(again.href); },
      (error) => fail(String((error && error.message) || error)));
})();
</script>
</body>
</html>
`;
}

/**
 * Which listed files the model workbench (edit/ide/index.html) loads when it opens, and which only for theorems.
 * The workbench's own files are found from its page: the scripts and styles it names, and what those import by
 * name, followed to the end. A file reached only by an import made while running is left to be asked for. Beside
 * them are the modules the page and its workers import from the edit folder, LexLean and the rule kernel.
 */
export function workbenchParts(out, paths) {
  const listed = new Set(paths);
  const start = IDE_ENTRY;
  if (!listed.has(start)) return { workbench: [], theorems: [] };
  const taken = new Set([start]);
  const under = (from, reference) => { const at = new URL(reference, 'https://site.invalid/' + from).pathname.slice(1); return listed.has(at) ? at : null; };
  const html = readFileSync(join(out, start), 'utf8');
  const queue = [...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)\s*=\s*"([^"]+)"/g)].map((m) => under(start, m[1])).filter(Boolean);
  while (queue.length > 0) {
    const path = queue.pop();
    if (taken.has(path)) continue;
    taken.add(path);
    if (!/\.(?:js|mjs)$/.test(path)) continue;
    const text = readFileSync(join(out, path), 'utf8');
    // `import ... from "./x.js"`, `import "./x.js"` and `export ... from "./x.js"`; never `import("./x.js")`.
    for (const m of text.matchAll(/(?:\bfrom|\bimport)\s*["'](\.{1,2}\/[^"']+)["']/g)) { const at = under(path, m[1]); if (at && !taken.has(at)) queue.push(at); }
  }
  const beside = (path) => /^edit\/(?:prism-code|kernel|terminal|vendor)\//.test(path)
    || /^edit\/(?:pin\.json|lexlean\.wasm\.gz|app-match\.mjs|holo-match\.mjs|drafts\.mjs|model-tar\.mjs|kappa-registry\.mjs|lexlean-worker\.mjs|prove-worker\.mjs|model-prove-worker\.mjs|model-holo-worker\.mjs)$/.test(path)
    // The template's lock and toolchain: the workbench moves a project made before the toolchain moved to the one
    // LexLean pins by these (model-editor.js, moveToolchain), so a holospace that takes only this part can too.
    || /^edit\/app\/model\/(?:lexlean\.lock|lean-toolchain)$/.test(path);
  const theorems = paths.filter((path) => path.startsWith('edit/model-kernel/'));
  return { workbench: paths.filter((path) => taken.has(path) || beside(path)), theorems };
}

/** The listing of a site folder: every file but the listing and the worker themselves, by path, in order. */
export function offlineListing(out, commit, version = null) {
  const files = {};
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const at = join(dir, name);
      if (statSync(at).isDirectory()) { walk(at); continue; }
      const path = relative(out, at).split('\\').join('/');
      // A static host publishes no dot-file, and the worker cannot be the one to check itself or its listing.
      // Nor can the listing hold the file that names the listing by its label.
      // Nor the store by label (tools/build-kappa-store.mjs): it holds this listing and earlier ones.
      if (path === 'offline.json' || path === 'ide.json' || path === 'sw.js' || path === '404.html' || path.startsWith('kappa/') || path.split('/').some((part) => part.startsWith('.'))) continue;
      const bytes = readFileSync(at);
      files[path] = { kappa: kappa(bytes), bytes: bytes.length };
    }
  };
  walk(out);
  return { schema: OFFLINE_SCHEMA, commit, ...(version ? { version } : {}), files, parts: workbenchParts(out, Object.keys(files)) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [outArg, commit = 'unknown', release = null] = process.argv.slice(2);
  if (!outArg) { console.error('usage: node tools/build-offline-site.mjs <out dir> [commit] [commit of the release]'); process.exit(64); }
  const out = resolve(outArg);
  const listing = offlineListing(out, commit, siteVersion(commit, release));
  const listingBytes = new TextEncoder().encode(JSON.stringify(listing) + '\n');
  writeFileSync(join(out, 'offline.json'), listingBytes);
  const label = ideLabel(listingBytes, commit);
  writeFileSync(join(out, 'ide.json'), JSON.stringify(label) + '\n');
  writeFileSync(join(out, 'sw.js'), workerSource());
  writeFileSync(join(out, '404.html'), bootPage());
  const total = Object.values(listing.files).reduce((sum, file) => sum + file.bytes, 0);
  console.log(`offline: ${Object.keys(listing.files).length} files, ${(total / 1048576).toFixed(1)} MiB, each named by its BLAKE3 label; commit ${commit}`);
  console.log(`ide: ${label.kappa} names the whole site (offline.json, ${label.bytes} bytes), prism-code ${listing.version}`);
}
