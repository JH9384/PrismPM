// The webview host: the three files of VS Code's webview frame (pre/index.html, service-worker.js, fake.html), as the
// pinned monaco-vscode ships them, written as one folder named by the BLAKE3 label of their listing, for publishing on
// an origin of its own (neither the IDE's nor any holospace's). Why: the IDE runs from /b/<label>/, which only the
// site's service worker serves, and a browser always fetches a service worker's own script from the network, so a
// webview whose service worker is under /b/ never starts ("Error loading webview"). Served as plain files elsewhere,
// it does, and the webview keeps VS Code's isolation from the IDE.
//
//   node tools/webview-host.mjs [<origin>]   writes dist-webview/<label hex>/ and src/webview-host.json
//
// With an origin, src/webview-host.json names it, and the built IDE registers the three files there
// (src/webview-host.mjs). Without one, the origin already named is kept.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { blake3Hex } from '../../src/blake3.mjs';

const ide = join(dirname(fileURLToPath(import.meta.url)), '..');
const PRE = 'node_modules/@codingame/monaco-vscode-view-common-service-override/service-override/viewCommon/vs/workbench/contrib/webview/browser/pre';
const FILES = ['index.html', 'service-worker.js', 'fake.html'];
const label = (bytes) => `blake3:${blake3Hex(bytes)}`;
const canonical = (value) => JSON.stringify(value, Object.keys(value).sort());

const version = JSON.parse(await readFile(join(ide, 'node_modules/@codingame/monaco-vscode-view-common-service-override/package.json'), 'utf8')).version;
const files = {};
const bytes = {};
for (const name of FILES) { bytes[name] = new Uint8Array(await readFile(join(ide, PRE, name))); files[name] = label(bytes[name]); }
const listing = new TextEncoder().encode(canonical(files));
const folder = label(listing);
const out = join(ide, 'dist-webview', folder.slice(7));
await mkdir(out, { recursive: true });
for (const name of FILES) await writeFile(join(out, name), bytes[name]);
await writeFile(join(out, 'listing.json'), listing);

const pinPath = join(ide, 'src', 'webview-host.json');
let kept = {};
try { kept = JSON.parse(await readFile(pinPath, 'utf8')); } catch { /* none yet */ }
const origin = process.argv[2] ?? kept.origin ?? '';
if (origin && !/^https:\/\/[a-z0-9.-]+(:\d+)?$|^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) throw new Error(`${origin} is not an origin: https://<host>, or http://127.0.0.1:<port> for a test`);
const pin = { schema: 'prism/webview-host/1', origin, label: folder, monacoVscode: version, files };
await writeFile(pinPath, `${JSON.stringify(pin, null, 2)}\n`);
console.log(`webview host ${folder} (monaco-vscode ${version}) -> dist-webview/${folder.slice(7)}/; ${origin ? `served from ${origin}/${folder.slice(7)}/` : 'no origin named: the IDE keeps its own webview files'}`);
