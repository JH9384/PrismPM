// A LexLean model open in the VS Code workbench, checked and proved as it is edited.
//
// The editor, the Problems panel and the squiggles are the workbench's own (@codingame/monaco-vscode-api). What
// they show comes from the same two workers as the plain edit page (../edit): LexLean's pinned front end checks the
// model after every pause, and, when it checks and is a rule table, Lean's kernel judges each guarantee.
//
//   A LexLean diagnostic        -> an error marker at its place in the file
//   A guarantee a request breaks -> an error marker on the line that states the guarantees, naming the request
//   Everything proved            -> no marker; the strip above the workbench says how many
//
// Every file of the model is in the workbench's Explorer and can be opened and changed. A check reads all of them
// as they stand in the editor, and a diagnostic is marked in the file it is about.
//
// The page is served beside ../edit by tools/serve-edit.mjs, which gives it the project, the LexLean executable and
// the kernel. No extension runs here, so the capability gate of main.js has nothing to judge and is not loaded.

import { initialize, getService, ICommandService, IEditorService, IMarkerService, IWorkbenchThemeService, IViewDescriptorService, IPaneCompositePartService } from '@codingame/monaco-vscode-api/services';
import getExtensionsOverride from '@codingame/monaco-vscode-extensions-service-override';
import getFilesOverride, { RegisteredFileSystemProvider, RegisteredMemoryFile, registerFileSystemOverlay } from '@codingame/monaco-vscode-files-service-override';
import { URI } from '@codingame/monaco-vscode-api/vscode/vs/base/common/uri';
import { createFileSystemProviderError, FileSystemProviderErrorCode } from '@codingame/monaco-vscode-api/vscode/vs/platform/files/common/files';
import * as monaco from '@codingame/monaco-vscode-editor-api';
import getConfigurationOverride, { getUserConfiguration, initUserConfiguration, updateUserConfiguration } from '@codingame/monaco-vscode-configuration-service-override';
import getWorkbenchOverride from '@codingame/monaco-vscode-workbench-service-override';
import getModelOverride from '@codingame/monaco-vscode-model-service-override';
import getLanguagesOverride from '@codingame/monaco-vscode-languages-service-override';
import getThemeOverride from '@codingame/monaco-vscode-theme-service-override';
import getMarkersOverride from '@codingame/monaco-vscode-markers-service-override';
import getStorageOverride from '@codingame/monaco-vscode-storage-service-override';
import getLifecycleOverride from '@codingame/monaco-vscode-lifecycle-service-override';
import getNotificationsOverride from '@codingame/monaco-vscode-notifications-service-override';
import getDialogsOverride from '@codingame/monaco-vscode-dialogs-service-override';
import getExplorerOverride from '@codingame/monaco-vscode-explorer-service-override';
import getKeybindingsOverride from '@codingame/monaco-vscode-keybindings-service-override';
import getQuickAccessOverride from '@codingame/monaco-vscode-quickaccess-service-override';
// What a VS Code user reaches for in the first minute, each VS Code's own: Search across the model's files, the Settings
// and Keyboard Shortcuts editors, the Outline view, Output channels, snippets, and the accessibility help and screen
// reader mode. All of them work on the files in this tab; none asks a server for anything.
import getSearchOverride from '@codingame/monaco-vscode-search-service-override';
import getPreferencesOverride from '@codingame/monaco-vscode-preferences-service-override';
import getOutlineOverride from '@codingame/monaco-vscode-outline-service-override';
import getOutputOverride from '@codingame/monaco-vscode-output-service-override';
import getSnippetsOverride from '@codingame/monaco-vscode-snippets-service-override';
import getAccessibilityOverride from '@codingame/monaco-vscode-accessibility-service-override';
import '@codingame/monaco-vscode-theme-defaults-default-extension';
import { registerExtension, ExtensionHostKind } from '@codingame/monaco-vscode-api/extensions';
import { Action2, MenuId, MenuRegistry, registerAction2 } from '@codingame/monaco-vscode-api/vscode/vs/platform/actions/common/actions';
// What the Holospace Agent is put into the workbench with (holospace-agent-load.js), named here so its chunk imports none.
import { RPCProtocol } from '@codingame/monaco-vscode-api/vscode/vs/workbench/services/extensions/common/rpcProtocol';
import { CommandsRegistry } from '@codingame/monaco-vscode-api/vscode/vs/platform/commands/common/commands';
import { IStatusbarService } from '@codingame/monaco-vscode-api/vscode/vs/workbench/services/statusbar/browser/statusbar.service';
import { StatusbarAlignment } from '@codingame/monaco-vscode-api/vscode/vs/workbench/services/statusbar/browser/statusbar';
import { IWorkbenchLayoutService } from '@codingame/monaco-vscode-api/vscode/vs/workbench/services/layout/browser/layoutService.service';
import { Parts } from '@codingame/monaco-vscode-api/vscode/vs/workbench/services/layout/browser/layoutService';
import { ContextKeyExpr } from '@codingame/monaco-vscode-api/vscode/vs/platform/contextkey/common/contextkey';
import { IContextKeyService } from '@codingame/monaco-vscode-api/vscode/vs/platform/contextkey/common/contextkey.service';
import { Codicon } from '@codingame/monaco-vscode-api/vscode/vs/base/common/codicons';
import { SimpleEditorInput, SimpleEditorPane, registerEditorPane } from '@codingame/monaco-vscode-workbench-service-override';
// The workbench's own theme, from the Hologram brand kit (tools/build-theme.mjs, tools/brand-pins.json).
import hologramThemeUrl from './theme/hologram-dark.json?url';
import './theme/focus.css';
// Hologram's H, as gethologram.ai draws it (its favicon), in the colour of the text around it.
import holospaceMark from './holospace-mark.svg?raw';
import extHostWorkerUrl from '@codingame/monaco-vscode-api/workers/extensionHost.worker?worker&url';
import editorWorkerUrl from '@codingame/monaco-vscode-api/workers/editor.worker?worker&url';
import { LEXLEAN, registerLexLean, tokenTypes } from './lexlean-language.js';
import { limitsSaid, replaceSaid, stoppedSaid } from './host-words.mjs';
import { channelAsked, connectHost, sayDrawn } from './host-channel.mjs';
import { useWebviewHost } from './webview-host.mjs';
import { prismTerminal } from './model-terminal.js';
import { ITerminalService } from '@codingame/monaco-vscode-terminal-service-override';

// How long after a keystroke LexLean is asked. A check takes tens of milliseconds, so the pause is one frame or
// two, enough to take a burst of keys as one edit; and only one check is ever waiting, the newest, so typing faster
// than LexLean answers never builds a queue behind what is on screen.
const PAUSE_MS = 40;
const HOLOGRAM_THEME = 'Hologram Dark';
const ERROR = 8; // MarkerSeverity.Error
const strip = document.getElementById('strip');
const state = (window.prismModel = { ready: false, checks: 0, last: null, proof: null, error: null, markers: 0 });
const say = (text, kind) => { strip.textContent = text; strip.dataset.state = kind ?? ''; };
// LexLean pins one Lean toolchain. A project made before the toolchain moved names the earlier one, and LexLean says
// so (LLC0101, on lexlean.toml). The page then offers the move, which is the reader's to make (`moveToolchain` below).
const moveButton = document.getElementById('moveToolchain');
const offerMove = (to) => {
  state.toolchain = to ? { to } : null;
  moveButton.hidden = !to;
  if (to) moveButton.textContent = 'Move to ' + to.replace(/^leanprover\/lean4:v/, 'Lean ');
};
/** The toolchain LexLean asks for, from its diagnostics, or null when it asks for none. */
const toolchainAskedFor = (diagnostics) => diagnostics.map((d) => /lean_toolchain must be exactly `([^`]+)`/.exec(d.message ?? '')?.[1]).find(Boolean) ?? null;
// What an app's holospace keeps out of the Explorer (files.exclude below) is listed again when a diagnostic is about
// a file of it, so the reader can open what the diagnostic names. Only the reader's own settings change.
async function showHidden(paths) {
  let config;
  try { config = JSON.parse(await getUserConfiguration()); } catch { return; }
  const hidden = config?.['files.exclude'];
  if (!hidden) return;
  const shown = Object.keys(hidden).filter((key) => hidden[key] === true && key !== PROJECT_MARKER && paths.some((path) => path === key || path.startsWith(key + '/')));
  if (shown.length === 0) return;
  for (const key of shown) delete hidden[key];
  state.shown = [...(state.shown ?? []), ...shown].sort();
  await updateUserConfiguration(JSON.stringify(config));
}
// What stands of the model's guarantees after the last edit, one row each, whichever kind of model it is: a
// theorem by its name, a rule table's guarantee by its place. Null until Lean's kernel has answered in this tab.
window.prismModel.guarantees = () => {
  const proof = state.proof;
  if (!proof || proof.error) return null;
  if (proof.table) return (proof.statuses ?? []).map((status, index) => ({ name: `guarantee ${index + 1}`, status }));
  return (proof.theorems ?? []).map((theorem) => ({ name: theorem.theorem, status: theorem.status }));
};

// Inside an app's holospace. Holospace's page loads this IDE by its one label into a frame of its own page, on the
// same origin, and hands it that app's things and nothing else, on the page that holds the frame:
//
//   holospaceHost = { space: { id, address, workspace, storage, grants }, app: { address, name, holo },
//                     files: { workbench }, run: { open, runner }, view: { viewFiles, viewDocument, serveIntents },
//                     replace, store: { writable, onWritable, persisted, persist } }
//
// Under a host this page registers no service worker (the host's serves its files by label), loads no copy of
// Holospace's library, takes the model from the app's holospace, and asks the host to replace the running app after
// a build. The IDE is inside the trust of that origin: the host's gate decides for apps and extensions, not for
// this page's own code. Read once; a page with no host is the published site, unchanged.
//
// Across an origin (holospace-ide/1, host-channel.mjs): the holospace frames this page from the IDE's own site, pinned
// by its label at /b/<label>/, with #host=holospace-ide/1. The page cannot reach the holospace's page or storage; it
// says hello to its parent, takes the port the holospace connects with, and builds the same `holospaceHost` shape
// over it, every call gated by the holospace. The workbench's file system and the app's View are made here.
const CHANNEL = channelAsked(window);
// When this page was taken as a build pinned by its label (/b/<label>/edit/ide/): the site's root, and the label's hex.
const PINNED_AT = /^(.*\/)b\/([0-9a-f]{64})\//.exec(location.pathname);
if (CHANNEL) say('Waiting for the holospace that opened this IDE to connect…');
const HOST = CHANNEL
  ? await connectHost(window, { digest: async (bytes) => (await import(/* @vite-ignore */ new URL('../prism-code/blake3.mjs', location.href).href)).kappa(bytes) }).catch((error) => {
    state.hostError = { code: String(error?.code ?? ''), message: String(error?.message ?? error) };
    say(`The holospace that opened this IDE did not connect to it (${state.hostError.message}). It is opened as the published IDE, with nothing of the holospace.`, 'bad');
    return null;
  })
  : (() => {
    try { return window.holospaceHost ?? (window.parent !== window ? window.parent.holospaceHost : null) ?? null; } catch { return null; }
  })();
state.host = HOST !== null;
state.hostChannel = CHANNEL && HOST !== null;
// Who the visitor is, for every app run in a holospace, is the holospace's to say, so the workbench's Accounts control
// has nothing to offer there. A same-origin holospace hides it from its own page; across an origin this page does.
if (state.hostChannel) {
  const style = document.createElement('style');
  style.textContent = '.activitybar .action-item:has(> .codicon-accounts-view-bar-icon) { display: none !important; }';
  document.head.append(style);
}
// Opened from an app's holospace, the page says only what the person acts on: the app, its code, the proof, and what
// went wrong. Where the model came from and how the app is run are the holospace's to know, and are not said here.
document.documentElement.classList.toggle('hosted', HOST !== null);
// With no holospace connected, nothing will say the workbench is drawn for it: the page is shown as it is.
if (HOST === null) document.documentElement.classList.add('drawn');

// Offline, by content: the site's service worker, where the site was assembled with one (tools/build-offline-site.mjs).
// It serves each published file only as the bytes its BLAKE3 label names, from this browser once it has them. This
// page loaded before the worker could take over, so it tells the worker what it loaded.
// A pinned build is served by the worker at the site's root, which a first visit registered (404.html) before loading
// this page; a page that was served some other way registers it, so the next load is served by label.
if (PINNED_AT && 'serviceWorker' in navigator && !navigator.serviceWorker.controller) {
  navigator.serviceWorker.register(PINNED_AT[1] + 'sw.js', { scope: PINNED_AT[1] }).catch(() => { /* served as it was */ });
} else if (!HOST && !PINNED_AT && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('../../sw.js', location.href)).then(async () => {
    const worker = (await navigator.serviceWorker.ready).active;
    navigator.serviceWorker.addEventListener('message', ({ data }) => { if (data && 'warmed' in data) state.offline = data; });
    setTimeout(() => worker?.postMessage({ warm: [location.href, ...performance.getEntriesByType('resource').map((entry) => entry.name)] }), 4000);
  }).catch(() => { /* no worker here: the page works as before, from the network */ });
}

// The edit page's files, served beside this page. Plain URLs, so the bundler leaves the workers as they are.
// This page lives in the edit page's folder, at ide/, wherever that folder is published.
const EDIT = new URL('../', location.href).href;
// The Holospace Agent (Holospace's VS Code web extension for its AI, holospace-agent.mjs): only when a holospace has
// connected over holospace-ide/1. Its files are fetched and admitted by label now, while the model is read; the
// extension is registered just before the workbench starts and placed once it is open. Without a holospace nothing
// of it is loaded.
const agent = state.hostChannel
  ? await import('./holospace-agent-load.js').then((m) => m.prepare({ host: HOST, base: EDIT + 'holospace-agent/', kappa: async () => (await import(/* @vite-ignore */ EDIT + 'prism-code/blake3.mjs')).kappa,
    lib: { RPCProtocol, CommandsRegistry, registerExtension, ExtensionHostKind, getService, ICommandService, IViewDescriptorService, IPaneCompositePartService } })).catch((error) => {
    state.agent = { error: { code: String(error?.code ?? ''), message: String(error?.message ?? error) } };
    return null;
  })
  : null;
if (agent) { state.agent = agent.state; window.prismModel.agentProbe = () => agent.probe(); }
// A fresh copy when the network gives one; when that request fails, as it does in a browser switched to work offline,
// the same address asked plainly, which the site's worker answers from what it keeps.
const fresh = (url) => fetch(url, { cache: 'no-store' }).catch(() => fetch(url));
const json = async (url) => (await fresh(url)).json();
// ?project=<address of a folder> opens the model published there: its project.json lists its files, which are
// fetched from that folder. Without it, the model that came with the page is opened.
// Under a host the model is the app's own: the folder model/ beside the holo the host opened. A holo does not carry
// its sources yet, so they are read from where the app publishes them, which the host hands over as `app.from`: the
// address its link named, and nothing more. Nothing is trusted for coming from there; what is read is compared with
// the holo's own label (holo-match.mjs). What was edited before is in the app's holospace.
const hostedModel = () => {
  try { return typeof HOST.app.from === 'string' ? new URL('model/', HOST.app.from).href : null; } catch { return null; }
};
// ?folder=<key> opens a project folder a person opened here before with "Open folder". The key is not the project's
// ID and opens nothing by itself: it names, in this browser's own storage, the prism.project file that was read from
// the folder, and Holospace's library enters the project's holospace from that file and from nothing else. A link
// with a key this browser does not hold opens nothing.
const FOLDER = HOST ? null : new URLSearchParams(location.search).get('folder');
// With a folder, nothing else is taken from the link: no project, no model by label, no workspace. The key selects
// bytes this browser already keeps, so a link someone else wrote can at most reopen a project this browser opened,
// and never put another's files or build into it. (?theme= is read too; it changes only colours.)
const LINK = FOLDER !== null ? new URLSearchParams() : new URLSearchParams(location.search);
const FOLDER_KEPT = 'prism-ide-folder:';
const PROJECT_MARKER = 'prism.project';
// Holospace's library, opened once for the page: by the folder's own loading below when there is a folder, and by
// everything after it.
let opened = null;
// For a folder's project the library proves each build again with Lean's kernel before it runs it: the kernel's files
// are this site's own copy (edit/model-kernel/), each held by the library to the package's pinned label.
const openLibrary = () => (opened ??= import(/* @vite-ignore */ EDIT + 'holospace/holospace.bundle.mjs').then((m) => m.openHolospace(FOLDER !== null ? { reprove: 'pinned', kernelBase: EDIT + 'model-kernel/' } : undefined)));
// The holospace of the folder that is open, when one is.
let projectSpace = null;

// Open folder: a project on this computer, read once into its own holospace. The folder is read (never written),
// its model is found by the package's rule (folder-model.mjs), and the files go to Holospace's library with
// prism.project among them. The library reads the project's ID from that file and names the holospace; this page
// does neither. What this browser already holds for the project is kept unless the reader says to replace it.
const FOLDER_SKIPPED = new Set(['node_modules', 'target', '.git', '.prism']);
const FOLDER_MOST = { files: 4000, bytes: 64 * 1024 * 1024 };
async function readFolder() {
  const read = new Map();
  let total = 0;
  const take = (path, bytes) => {
    total += bytes.length;
    if (read.size >= FOLDER_MOST.files || total > FOLDER_MOST.bytes) throw new Error(`the folder holds more than ${FOLDER_MOST.files} files or ${FOLDER_MOST.bytes / 1048576} MB; open the project's own folder`);
    read.set(path, bytes);
  };
  if (typeof window.showDirectoryPicker === 'function') {
    const root = await window.showDirectoryPicker({ mode: 'read' });
    const visit = async (dir, rel) => {
      for await (const [name, handle] of dir.entries()) {
        if (handle.kind === 'directory') { if (!FOLDER_SKIPPED.has(name)) await visit(handle, rel + name + '/'); }
        else take(rel + name, new Uint8Array(await (await handle.getFile()).arrayBuffer()));
      }
    };
    await visit(root, '');
    return read;
  }
  // A browser with no folder picker of that kind: a folder chosen through a file input, which is read-only too.
  const picked = await new Promise((resolve) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', multiple: true });
    input.webkitdirectory = true;
    input.addEventListener('change', () => resolve([...input.files]));
    input.addEventListener('cancel', () => resolve([]));
    input.click();
  });
  for (const file of picked) {
    // The chosen folder's own name is the first part of each path; the rest is the path inside it.
    const parts = (file.webkitRelativePath || file.name).split('/').slice(1);
    if (parts.length === 0 || parts.slice(0, -1).some((part) => FOLDER_SKIPPED.has(part))) continue;
    take(parts.join('/'), new Uint8Array(await file.arrayBuffer()));
  }
  return read;
}
async function openFolder() {
  const [{ folderModel, sameFiles }, { kappa }] = await Promise.all([import(/* @vite-ignore */ EDIT + 'folder-model.mjs'), import(/* @vite-ignore */ EDIT + 'prism-code/blake3.mjs')]);
  const read = await readFolder();
  if (read.size === 0) return null;
  const model = folderModel(read);
  if (model.marker === null) throw Object.assign(new Error(`this folder has no ${PROJECT_MARKER}. Run npx prism-code@latest init in it, which writes one with the project's ID and changes nothing else, then open the folder again`), { code: 'project.id' });
  const h = await openLibrary();
  if (typeof h.project !== 'function') throw new Error("the Holospace library this site pins gives a project no holospace of its own yet");
  // Entered from the project's own file alone first, so what this browser already holds can be looked at.
  const entered = await h.project({ files: new Map([[PROJECT_MARKER, model.marker]]) });
  const held = new Map();
  for (const e of await walkProvider(entered.workspace)) if (!e.dir && e.path !== PROJECT_MARKER) held.set(e.path, await entered.workspace.readFile('/' + e.path));
  let write = held.size === 0;
  if (!write && !sameFiles(held, model.files)) write = window.confirm("This browser already holds this project, and its files differ from the folder's.\n\nOK replaces them with the folder's files. Cancel keeps what this browser holds.");
  if (write) await h.project({ files: new Map([[PROJECT_MARKER, model.marker], ...model.files]) });
  if (write || held.has(model.entry)) await entered.storage.writeFile(LISTING_KEPT, new TextEncoder().encode(JSON.stringify({ entry: model.entry, files: [...(write ? model.files : held).keys()] })));
  const key = kappa(model.marker).slice('blake3:'.length, 'blake3:'.length + 16);
  localStorage.setItem(FOLDER_KEPT + key, new TextDecoder().decode(model.marker));
  state.folder = { key, id: entered.id ?? null, root: model.root, files: model.files.size, entry: model.entry, wrote: write, held: held.size };
  return key;
}
const openFolderButton = document.getElementById('openFolder');
// Under a host the holospace is the host's to choose; this page opens no other from inside it.
if (HOST) openFolderButton.hidden = true;
window.prismModel.openFolder = openFolder;
openFolderButton.addEventListener('click', async () => {
  try {
    const key = await openFolder();
    if (key !== null) location.assign('?folder=' + key);
  } catch (error) {
    // A picker the reader closed is not an error.
    if (error?.name === 'AbortError') return;
    state.folder = { error: String(error?.code ?? ''), message: String(error?.message ?? error) };
    say('The folder was not opened: ' + state.folder.message + '.', 'bad');
  }
});

const asked = HOST ? hostedModel() : LINK.get('project');
const PROJECT = asked ? new URL(asked.replace(/\/?$/, '/'), location.href).href : null;
const files = {};
let listing, pin;
// Which file of a model is opened first is part of its listing, which the app publishes. Under a host it is kept in
// the app's own storage beside the model, so the model can be opened again with its site out of reach.
const LISTING_KEPT = '/prism-ide/project.json';
async function rememberListing(of, root = '') {
  try { await HOST.space.storage.writeFile(LISTING_KEPT, new TextEncoder().encode(JSON.stringify({ entry: of.entry, files: of.files, ...(root ? { root } : {}) }))); } catch { /* storage that refuses keeps nothing; the next visit asks the app's site again */ }
}
// A project in a folder of the workspace (workspaceProject), and a holospace with nothing in it yet.
let PROJECT_ROOT = null;
let EMPTY = false;
/** The model as the app's holospace holds it, `{ listing, files }`, or null when it holds none or its listing is not kept. */
async function heldModel() {
  try {
    const workspace = HOST.space.workspace;
    const there = (await walkProvider(workspace)).filter((entry) => !entry.dir).map((entry) => entry.path);
    if (there.length === 0) return null;
    const kept = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await HOST.space.storage.readFile(LISTING_KEPT)));
    // A listing kept for a project in a folder of the workspace is workspaceProject()'s.
    if (typeof kept?.entry !== 'string' || (typeof kept.root === 'string' && kept.root !== '') || !there.includes(kept.entry)) return null;
    const decoder = new TextDecoder('utf-8', { fatal: true });
    const held = {};
    for (const path of there) held['/' + path] = decoder.decode(await workspace.readFile('/' + path));
    return { listing: { entry: kept.entry, files: there.slice().sort() }, files: held };
  } catch { return null; }
}
/**
 * A project in a folder of the holospace's workspace, as `prism-code init <dir>` writes one in its terminal: the model
 * is the folder that holds a lexlean.toml (<dir>/app/), and the Explorer shows the whole workspace around it. Gives
 * `{ root, listing, files }`, `root` the model's folder ('my-app/app'), or null when the workspace holds no LexLean
 * project. Which files are the model, and which opens first, is the package's rule (folder-model.mjs). With several,
 * the one opened before is opened again, else the first by path.
 */
const SKIPPED_FOLDERS = new Set(['node_modules', 'target', 'tools']);
async function workspaceProject() {
  try {
    const workspace = HOST.space.workspace;
    const there = (await walkProvider(workspace)).filter((entry) => !entry.dir).map((entry) => entry.path);
    const roots = there.filter((path) => /(^|\/)lexlean\.toml$/.test(path) && !path.split('/').some((part) => part.startsWith('.') || SKIPPED_FOLDERS.has(part)))
      .map((path) => path.slice(0, -'lexlean.toml'.length).replace(/\/$/, '')).filter((root) => root !== '').sort();
    if (roots.length === 0) return null;
    let kept = null;
    try { kept = JSON.parse(new TextDecoder().decode(await HOST.space.storage.readFile(LISTING_KEPT))); } catch { /* none kept */ }
    const root = roots.includes(kept?.root) ? kept.root : roots[0];
    const inside = new Map();
    for (const path of there) if (path.startsWith(root + '/')) inside.set(path.slice(root.length + 1), await workspace.readFile('/' + path));
    const { folderModel } = await import(/* @vite-ignore */ EDIT + 'folder-model.mjs');
    const model = folderModel(inside);
    const decoder = new TextDecoder('utf-8', { fatal: true });
    const files = {};
    for (const [path, bytes] of model.files) files['/' + path] = decoder.decode(bytes);
    return { root, listing: { entry: model.entry, files: [...model.files.keys()].sort() }, files };
  } catch { return null; }
}
/**
 * The model the app's own holo carries, `{ listing, files }`, or null when it carries none. A holo v6 holds the files
 * that decide its model, its sources object (ADR-018), so under a host every app opens to be audited and edited from
 * the bytes the host verified and handed over, `app.holo`, whether or not a model is published beside it. The file
 * opened first is the one lexlean.toml names, else the module that states the application, else the first module,
 * as prism-code's own listing chooses it (src/journey/model-files.mjs).
 */
async function holoModel() {
  // The host's bytes are an array of its page, not of this frame, so `instanceof Uint8Array` is false here: they are
  // taken as any view of bytes and copied into this frame before they are read.
  const given = HOST?.app?.holo;
  if (!ArrayBuffer.isView(given)) return null;
  const holo = new Uint8Array(given.buffer.slice(given.byteOffset, given.byteOffset + given.byteLength));
  try {
    const { parseArchive, readSources } = await import(/* @vite-ignore */ EDIT + 'prism-code/archive.mjs');
    const sections = parseArchive(holo).sections ?? [];
    const sources = sections.find((section) => section.kind === 'sources')?.body ?? null;
    if (!sources) return null;
    const decoder = new TextDecoder('utf-8', { fatal: true });
    const held = {};
    const paths = [];
    for (const file of readSources(sources)) { held['/' + file.path] = decoder.decode(file.bytes); paths.push(file.path); }
    // The app's own page, when it has one (DK-52): its View holds prism.js, which the build writes beside an authored
    // page and never beside the text page a model's view generates. Its files come back as view/, without prism.js,
    // which the build writes again, so the page is edited here and the in-tab build carries it as prism-code build
    // does. A file that is not text (an image) is left out: the editor holds text.
    const view = sections.find((section) => section.kind === 'view')?.body ?? null;
    if (view) {
      // What the build writes into a page (prism.js, and the design system's sheet and runtime) is written again by
      // the build here, and a page that holds one of them of its own is refused, so none of them is taken back.
      const [{ decodeHoloview }, { PAGE_CLIENT, PAGE_WRITTEN }] = await Promise.all([import(/* @vite-ignore */ EDIT + 'prism-code/view.mjs'), import(/* @vite-ignore */ EDIT + 'prism-code/journey/app-view.mjs')]);
      const page = decodeHoloview(view).files;
      if (page.has(PAGE_CLIENT)) {
        for (const [name, value] of page) {
          if (PAGE_WRITTEN.includes(name)) continue;
          try { held['/view/' + name] = decoder.decode(value?.content ?? value); paths.push('view/' + name); } catch { state.pageSkipped = [...(state.pageSkipped ?? []), name]; }
        }
      }
    }
    const named = /entrypoints\s*=\s*\[\s*"([^"]+)"/.exec(held['/lexlean.toml'] ?? '')?.[1];
    const modules = paths.filter((path) => path.endsWith('.lex.tex')).sort();
    const entry = named && paths.includes(named) ? named : (modules.find((path) => /name:\s*application/.test(held['/' + path])) ?? modules[0]);
    if (!entry) return null;
    return { listing: { entry, files: paths.slice().sort() }, files: held };
  } catch { return null; }
}
// ?model=blake3:<label>&registry=<address>&namespace=<name> opens a model by its content: the archive "Download
// model" makes, fetched from a kappa-registry under its BLAKE3 label and taken only if its bytes are that label.
const wanted = LINK;
const BY_LABEL = wanted.get('model') ? { label: wanted.get('model'), registry: wanted.get('registry') ?? '', namespace: wanted.get('namespace') ?? '' } : null;
if (BY_LABEL) {
  try {
    const [{ fetchBlob }, { readModelTar }] = await Promise.all([import(/* @vite-ignore */ EDIT + 'kappa-registry.mjs'), import(/* @vite-ignore */ EDIT + 'model-tar.mjs')]);
    pin = await json(EDIT + 'pin.json');
    const blob = await fetchBlob(BY_LABEL.registry, BY_LABEL.namespace, BY_LABEL.label);
    const read = readModelTar(blob.bytes);
    for (const [path, text] of Object.entries(read.files)) files['/' + path] = text;
    listing = { files: Object.keys(read.files).sort(), entry: read.entry };
    state.source = { kind: 'registry', label: BY_LABEL.label, address: blob.address, bytes: blob.bytes.length, files: listing.files.length };
  } catch (error) {
    state.error = String(error?.message ?? error);
    state.source = { kind: 'registry', label: BY_LABEL.label, refused: error?.code ?? 'unreadable' };
    say(`The model ${BY_LABEL.label} could not be opened: ${state.error}`, 'bad');
    throw error;
  }
} else if (FOLDER !== null) {
  try {
    pin = await json(EDIT + 'pin.json');
    let marker = null;
    try { marker = localStorage.getItem(FOLDER_KEPT + FOLDER); } catch { /* no storage: nothing is held */ }
    if (marker === null) throw Object.assign(new Error('this browser does not hold that folder'), { code: 'folder.gone' });
    const h = await openLibrary();
    if (typeof h.project !== 'function') throw Object.assign(new Error('the Holospace library this site pins gives a project no holospace of its own yet'), { code: 'folder.library' });
    projectSpace = await h.project({ files: new Map([[PROJECT_MARKER, new TextEncoder().encode(marker)]]) });
    const there = (await walkProvider(projectSpace.workspace)).filter((e) => !e.dir && e.path !== PROJECT_MARKER).map((e) => e.path);
    const kept = JSON.parse(new TextDecoder().decode(await projectSpace.storage.readFile(LISTING_KEPT)));
    if (typeof kept?.entry !== 'string' || !there.includes(kept.entry)) throw Object.assign(new Error("the project's holospace holds no model"), { code: 'folder.gone' });
    const decoder = new TextDecoder();
    for (const path of there) files['/' + path] = decoder.decode(await projectSpace.workspace.readFile('/' + path));
    listing = { entry: kept.entry, files: there.slice().sort() };
    state.source = { kind: 'folder', id: projectSpace.id ?? null, files: listing.files.length };
  } catch (error) {
    state.error = String(error?.message ?? error);
    state.source = { kind: 'folder', refused: error?.code ?? 'unreadable' };
    say(`The folder could not be opened here (${state.error}). Use Open folder to open it again.`, 'bad');
    throw error;
  }
} else try {
  pin = await json(EDIT + 'pin.json');
  // Under a host the model is opened from the app's holospace when it is already there, with nothing fetched. On the
  // first visit it is the model the app's holo carries, so nothing is fetched then either; the app's own site is asked
  // only for a holo that carries no sources. So every visit to a holo v6 app needs no network.
  const held = HOST ? await heldModel() : null;
  const project = HOST && !held ? await workspaceProject() : null;
  const carried = HOST && !held && !project ? await holoModel() : null;
  if (held) {
    listing = held.listing;
    Object.assign(files, held.files);
    state.source = { kind: 'holospace', files: listing.files.length };
  } else if (project) {
    PROJECT_ROOT = project.root;
    listing = project.listing;
    Object.assign(files, project.files);
    state.source = { kind: 'workspace', root: project.root, files: listing.files.length };
    await rememberListing(listing, project.root);
  } else if (HOST?.project === 'new') {
    // A new project: the holospace handed over no app (`app: null`), and its workspace holds no model yet. The
    // workbench opens on the workspace as it is, with its terminal, as an editor opens an empty window; a model put
    // there (npx prism-code@latest init <name> in the terminal) is opened as soon as it is there.
    EMPTY = true;
    listing = { entry: null, files: [] };
    state.source = { kind: 'empty' };
  } else if (carried) {
    listing = carried.listing;
    Object.assign(files, carried.files);
    state.source = { kind: 'holo', files: listing.files.length };
    await rememberListing(listing);
  } else {
    listing = await json(PROJECT ? PROJECT + 'project.json' : EDIT + 'project.json');
    await Promise.all(listing.files.map(async (path) => {
      const response = await fresh((PROJECT ?? EDIT + 'project/') + path);
      if (!response.ok) throw new Error(path + ' answered ' + response.status);
      files['/' + path] = await response.text();
    }));
    if (HOST) await rememberListing(listing);
  }
} catch (error) {
  // A browser gives no reason when another site's files may not be read, so the likely ones are named.
  state.error = String(error?.message ?? error);
  say(`The model at ${PROJECT ?? EDIT + 'project/'} could not be opened (${state.error}). It needs a project.json listing its files, and its host must let other sites read them.`, 'bad');
  throw error;
}
const entry = '/' + listing.entry;
// The template project the app was built in, when it is served or published beside the holo (prism-code's
// template-workspace.mjs, as workspace.json): the Explorer shows that tree, the template's own, with the model in its
// own folder as the template keeps it (app/). The model is still `files`, rooted at its own folder, and is what is
// checked, built and run; the rest of the tree is shown and can be edited in this tab, and is built into nothing.
// Nothing is trusted for coming from there: it is text to read, from where the holo came.
const TEMPLATE_SCHEMA = 'prism/template-workspace/1';
const TEMPLATE_PATH = /^(?:[A-Za-z0-9._@+-]+\/)*[A-Za-z0-9._@+-]+$/;
async function templateBeside() {
  const from = HOST?.app?.from;
  if (typeof from !== 'string') return null;
  try {
    const answer = await fresh(new URL('workspace.json', from).href);
    if (!answer.ok) return null;
    const read = await answer.json();
    if (read?.schema !== TEMPLATE_SCHEMA || typeof read.model !== 'string' || !(read.model === '' || TEMPLATE_PATH.test(read.model)) || !Array.isArray(read.files)) return null;
    const held = {};
    for (const file of read.files) if (typeof file?.path === 'string' && typeof file.text === 'string' && TEMPLATE_PATH.test(file.path) && !file.path.split('/').includes('..')) held['/' + file.path] = file.text;
    const skipped = Array.isArray(read.skipped) ? read.skipped.filter((path) => typeof path === 'string') : [];
    return { model: read.model, files: held, skipped, at: new URL('workspace.json', from).href };
  } catch { return null; }
}
const TEMPLATE = HOST ? await templateBeside() : null;
/**
 * A provider of the model's files mounted at `root`, a folder of the template's tree. The workbench reads a path through
 * every provider in turn, and goes on to the next only on its own "not found"; a holospace provider refuses a path
 * outside its root with an error of its own kind, which would stop it there. So a path outside the model's folder is
 * answered "not found" here, in the workbench's terms, and the template's provider answers it.
 */
function mountedAt(bench, root) {
  const outside = (resource) => { const path = String(resource?.path ?? ''); return path !== root && !path.startsWith(root + '/'); };
  const BY_PATH = new Set(['stat', 'readFile', 'readFileStream', 'readdir', 'writeFile', 'delete', 'rename', 'mkdir', 'copy']);
  return new Proxy(bench, {
    get(target, key) {
      const value = Reflect.get(target, key, target);
      if (typeof value !== 'function') return value;
      if (!BY_PATH.has(key)) return value.bind(target);
      return (resource, ...rest) => (outside(resource) ? Promise.reject(createFileSystemProviderError(`${resource?.path} is not a file of the model`, FileSystemProviderErrorCode.FileNotFound)) : value.call(target, resource, ...rest));
    },
  });
}
// Where the model's own folder is in the Explorer: /workspace/app for a template project, /workspace otherwise.
// A project in a folder of the workspace is at that folder: /workspace/my-app/app.
const MODEL_AT = TEMPLATE && TEMPLATE.model !== '' ? '/' + TEMPLATE.model : PROJECT_ROOT ? '/' + PROJECT_ROOT : '';
state.template = TEMPLATE ? { model: TEMPLATE.model, files: Object.keys(TEMPLATE.files).length, saved: [], refused: [], contract: null } : null;
// What is said of the template project around the model, in the one line that stays in an app's holospace: the
// template contract's verdict on the project as it stands here, and whether an edit of it was saved to the project.
const templateLine = document.getElementById('template');
const sayTemplate = (text, kind) => { templateLine.textContent = text; templateLine.dataset.state = kind ?? ''; templateLine.hidden = false; };
// A holo opened on its own carries only its model: the project it was built in is not here, and the page says so
// rather than show the model as if it were the whole of it.
if (HOST && !TEMPLATE && !PROJECT_ROOT && !EMPTY) {
  state.templateNote = 'model-only';
  sayTemplate("Only this app's model is shown: the holo was opened on its own, so the template project it was built in is not here. Run prism-code run on a holo built in that project to show and edit the whole project.");
}
// The template contract's rules, the ones prism-code check runs, over the files held here (contract-rules.mjs); and
// the model's own evaluator, for the acceptance vectors a refusal is held to.
const contractRules = TEMPLATE ? await import(/* @vite-ignore */ EDIT + 'prism-code/contract-rules.mjs').catch(() => null) : null;
const modelEval = TEMPLATE ? await import(/* @vite-ignore */ EDIT + 'prism-code/journey/model-eval.mjs').catch(() => null) : null;
const { ruleTable, tableWords, tableShape, counterexample, OPS } = await import(/* @vite-ignore */ EDIT + 'prism-code/journey/rule-table.mjs');
// The app this model was published with, if any. A holo app's record names the label of its holo and the identity of
// the model it was built from; a rule app's says what the app runs.
const { holoAppRecord, holoVerdict } = await import(/* @vite-ignore */ EDIT + 'holo-match.mjs');
const holoBeside = await holoAppRecord(PROJECT);
const { appRecord, tableFacts, differences, verdict } = await import(/* @vite-ignore */ EDIT + 'app-match.mjs');
// Asked for only when the app has no holo record: a holo app has no rule app's record beside it, and asking for one
// is a request that can only fail, which with the network off is a request that should not be made at all.
const beside = holoBeside ? null : await appRecord(PROJECT);
const original = files[entry];
const matchLine = document.getElementById('match');
function compare(table, edited) {
  if (BY_LABEL) {
    // A model opened by its label is compared with no app; what is known is where it came from and that it is those bytes.
    state.app = null;
    matchLine.textContent = edited
      ? `Opened as ${BY_LABEL.label} from ${state.source.address}. You have changed it since: "Download model" gives the label of what is in the editor now.`
      : `This is the model ${BY_LABEL.label}: ${state.source.bytes} bytes fetched from ${state.source.address}, which derive to that label. It is compared with no app.`;
    matchLine.dataset.state = edited ? 'changed' : 'same';
    matchLine.hidden = false;
    return;
  }
  if (!PROJECT) { matchLine.hidden = true; state.app = null; return; }
  if (holoBeside) {
    const said = holoVerdict(holoBeside, state.last?.semanticId, edited);
    state.app = { found: true, kind: 'holo', state: said.state, holo: holoBeside.holo, ...APP_FACTS };
    matchLine.textContent = said.text;
    matchLine.dataset.state = said.state;
    matchLine.hidden = false;
    return;
  }
  const differs = beside && table ? differences(tableFacts(table, { tableWords, tableShape }), beside.record) : [];
  const said = !beside ? verdict(null, [], false) : !table ? { state: 'unread', text: `This model is not read as a rule table here, so it is not compared with the app at ${beside.app}.` } : verdict(beside, differs, edited);
  state.app = { found: !!beside, state: said.state, differs, ...(APP_FACTS ?? {}) };
  matchLine.textContent = said.text;
  matchLine.dataset.state = said.state;
  matchLine.hidden = false;
}

// Holospace's library, published beside this page and held to its labels when the site was built. It is opened
// once, by whichever needs it first: a workspace kept in its store, or the run panel.
let holospace = null;
/** Every file and folder under a provider's root, as Holospace's own \`walk\` gives them: \`{ path, dir }\`. */
async function walkProvider(provider, { limit = 5000 } = {}) {
  const out = [];
  const visit = async (folder) => {
    for (const entry of await provider.readDirectory(folder === '' ? '/' : '/' + folder)) {
      if (out.length >= limit) return;
      const at = folder === '' ? entry.name : `${folder}/${entry.name}`;
      out.push({ path: at, dir: entry.dir === true });
      if (entry.dir) await visit(at);
    }
  };
  await visit('');
  return out;
}
const holospaceModule = HOST
  ? async () => ({ ...HOST.view, walk: (provider, options) => walkProvider(provider, options) })
  : () => import(/* @vite-ignore */ EDIT + 'holospace/holospace.bundle.mjs');
// Under a host there is one app and its things; nothing else of the library is reachable from here.
const library = HOST
  ? async () => ({ open: (bytes) => HOST.run.open(bytes), run: (opened) => HOST.run.runner(opened), workbench: (provider, options) => HOST.files.workbench(provider, options), app: async () => HOST.space, store: HOST.store })
  : () => (holospace ??= openLibrary());

// ?workspace=<name> keeps the model's files in a workspace of Holospace's store, in this browser, and mounts them in
// the workbench through Holospace's own file provider. The first visit puts the model there as fetched, in one
// step; later visits open what was saved. Without it the files are held in memory and changes are kept as a draft.
const WORKSPACE = (() => { const name = LINK.get('workspace'); return name !== null && /^[a-z0-9][a-z0-9._-]{0,62}$/.test(name) ? name : null; })();
// An app opened from its own link (?project=<app>/model/) has a holospace of its own, named by Holospace from the
// BLAKE3 label of the holo the app publishes: the same on every visit and for every rebuild of that app, and apart
// from every other app's. The label is the one the app's record names, taken only because the published holo's
// bytes derive to it (holo-match.mjs). A library that gives an app no holospace leaves the page as it was.
const APP_ADDRESS = HOST ? HOST.space.address : !WORKSPACE && holoBeside?.holo === 'same' ? holoBeside.record.holo : null;
// What the page read of the app, kept with what is later said of the model against it (state.app).
const APP_FACTS = HOST ? { address: HOST.space.address, from: asked, id: HOST.space.id ?? null, space: null, hosted: true }
  : holoBeside ? { address: holoBeside.holo === 'same' ? holoBeside.record.holo : null, from: holoBeside.app, id: null, space: null }
  : beside ? { address: null, from: PROJECT ? new URL('../', PROJECT).href : null, id: null, space: null } : null;
let stored = null;
let storedBench = null;
let space = null;
// The store, for what it says of this tab: whether it may write, and when that changes.
let store = null;
const PLACE = () => (space ? (projectSpace ? "This project's own holospace" : "This app's own holospace") : `Workspace "${WORKSPACE}"`);
const READ_ONLY = 'This workspace is open for editing in another tab; this one is read-only until that tab closes. ';
// Measured in Chromium with the library at ea96397: when the writing tab closes, this tab is told it may write, but
// a save from the workbench already open here still does not reach the store. After a reload it does. So the page
// asks for the reload instead of saying it can save. A later library (holospace-shell 0e2d04e) tells the workbench
// to look at its open files again when the lock passes, and with it a save does reach the store, measured the same
// way; such a provider has `announceReadonly`, and then no reload is asked for.
const passesLock = () => typeof storedBench?.announceReadonly === 'function';
const RELOAD ='The tab that was editing this workspace has closed. Reload this tab to edit it here. ';
// Files of the model that a saved workspace no longer has: they were removed there on an earlier visit.
const goneFromWorkspace = [];
// The reader's changes from an earlier visit, kept in this browser under BLAKE3 labels for exactly this model.
const { baseLabel, openDrafts } = await import(/* @vite-ignore */ EDIT + 'drafts.mjs');
const drafts = await openDrafts();
const base = baseLabel(listing.entry, files);
let kept = { restored: {}, dropped: [] };
let restored = {};
if (WORKSPACE || APP_ADDRESS || projectSpace) {
  try {
    const [h, { walk }] = await Promise.all([library(), holospaceModule()]);
    if (!WORKSPACE && !projectSpace && typeof h.app !== 'function') throw Object.assign(new Error('the library this site pins gives an app no holospace of its own yet'), { quiet: true });
    // A folder's project has its holospace already, entered from its own prism.project; an app's is asked for by its label.
    if (!WORKSPACE) { space = projectSpace ?? await h.app({ address: APP_ADDRESS }); if (APP_FACTS) APP_FACTS.id = space.id ?? null; }
    stored = space ? space.workspace : h.workspace(WORKSPACE);
    store = h.store ?? null;
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const there = (await walk(stored, { path: '/', limit: 5000 })).filter((e) => !e.dir);
    if (EMPTY || PROJECT_ROOT) {
      // Nothing is written: an empty workspace stays empty, and a project in a folder was read from the workspace as
      // it is, so its files are the model's own.
    } else if (there.length === 0) {
      await stored.writeFiles(Object.fromEntries(Object.entries(files).map(([path, text]) => [path.slice(1), encoder.encode(text)])));
    } else {
      const names = new Set(there.map((e) => '/' + e.path));
      // The project's ID file sits at the workspace's root and is no file of the model.
      names.delete('/' + PROJECT_MARKER);
      for (const path of names) { const text = decoder.decode(await stored.readFile(path)); if (text !== files[path]) restored[path] = text; }
      for (const path of Object.keys(files)) if (!names.has(path)) goneFromWorkspace.push(path);
    }
    // In a template project the model's folder is app/ of the tree the Explorer shows, so the stored model is mounted there.
    // A project in a folder, or an empty workspace: the whole workspace is the Explorer's, the model one folder of it.
    storedBench = EMPTY || PROJECT_ROOT ? h.workbench(stored) : MODEL_AT ? mountedAt(h.workbench(stored, { root: '/workspace' + MODEL_AT }), '/workspace' + MODEL_AT) : h.workbench(stored);
    // Only one tab writes a store. Another is told so, reads what the first saves, and takes over when it closes.
    state.workspace = { name: WORKSPACE, project: projectSpace ? (space.id ?? null) : null, app: space ? APP_ADDRESS : null, made: there.length === 0, label: await stored.label(), changed: Object.keys(restored).sort(), gone: [...goneFromWorkspace], writable: store?.writable ?? 'unknown' };
  } catch (error) {
    // A browser that gives no store, or a library that did not open: the page says so and goes on in memory.
    if (error?.quiet && APP_FACTS) APP_FACTS.space = error.message; else state.workspace = { name: WORKSPACE, app: APP_ADDRESS, error: String(error?.message ?? error) };
    stored = null;
    storedBench = null;
    space = null;
    store = null;
    restored = {};
  }
}
if (!stored) {
  kept = await drafts.load(base);
  // A path the model no longer has is not restored: the draft is for this model, so there should be none.
  restored = Object.fromEntries(Object.entries(kept.restored).filter(([path]) => path in files));
}
const draftLine = document.getElementById('draft');
const draftText = document.getElementById('draftText');
state.draft = { base, off: drafts.off, restored: Object.keys(restored), dropped: kept.dropped, kept: Object.keys(restored) };
// When the tab that was writing closes, the line says so.
store?.onWritable?.((writable) => { if (state.workspace) { state.workspace.writable = writable && state.workspace.writable === false && !passesLock() ? 'after a reload' : writable; sayDraft(state.draft?.kept ?? []); } });
function sayDraft(paths) {
  if (stored) {
    // In a workspace the files are saved by the workbench into the store; there is no draft apart from them.
    state.draft.kept = paths;
    // In an app's holospace an unchanged model needs no line; a changed one is named, so the person knows what is theirs.
    draftLine.hidden = HOST !== null && paths.length === 0 && state.workspace?.writable !== false;
    draftText.textContent = (state.workspace?.writable === false ? READ_ONLY : state.workspace?.writable === 'after a reload' ? RELOAD : '') + `${PLACE()}, kept in this browser's store. ` + (paths.length === 0 ? 'Its files are the model as fetched.' : `Changed from the model as fetched: ${paths.map((path) => path.replace(/^\//, '')).join(', ')}.`);
    document.getElementById('draftDiscard').hidden = true;
    return;
  }
  state.draft.kept = paths;
  const names = paths.map((path) => path.replace(/^\//, '')).join(', ');
  const lost = kept.dropped.length ? ` ${kept.dropped.length} earlier change${kept.dropped.length === 1 ? ' was' : 's were'} not restored: the stored text is no longer what its label names.` : '';
  draftLine.hidden = paths.length === 0 && !lost;
  draftText.textContent = (paths.length === 0 ? '' : drafts.off
    ? `Changed: ${names}. This browser keeps nothing for this page, so a reload loses the change${paths.length === 1 ? '' : 's'}.`
    : `Changed and kept in this browser: ${names}.`) + lost;
  document.getElementById('draftDiscard').hidden = paths.length === 0;
}
document.getElementById('draftDiscard').addEventListener('click', async () => { await drafts.discard(base); location.reload(); });

// The model as one file the reader can take away: a tar archive named by the BLAKE3 label of its bytes.
const { modelTar } = await import(/* @vite-ignore */ EDIT + 'model-tar.mjs');

// One request at a time to each worker, matched by id.
function channel(url, onNote) {
  const worker = new Worker(url, { type: 'module' });
  const waiting = new Map();
  let next = 0;
  worker.onmessage = ({ data }) => {
    if (data.id === undefined) { onNote(data); if (data.failed) { for (const done of waiting.values()) done({ error: data.failed }); waiting.clear(); } return; }
    waiting.get(data.id)?.(data);
    waiting.delete(data.id);
  };
  return { post: (message) => worker.postMessage(message), ask: (message) => new Promise((resolve) => { const id = ++next; waiting.set(id, resolve); worker.postMessage({ id, ...message }); }) };
}
// What each executable turned out to be, once known: 'pinned', 'mismatch' or 'absent'. The terminal asks.
const settle = {};
const settled = { lexlean: new Promise((r) => { settle.lexlean = r; }), kernel: new Promise((r) => { settle.kernel = r; }) };
const noted = (which) => (note) => { state[which] = note; if (note.ready) settle[which]('pinned'); if (note.failed) settle[which](note.reason ?? 'absent'); };
const lexlean = channel(EDIT + 'lexlean-worker.mjs', noted('lexlean'));
lexlean.post({ start: { url: EDIT + 'lexlean.wasm.gz', pin: { kappa: pin.kappa, encoding: pin.encoding } } });
const kernel = channel(EDIT + 'prove-worker.mjs', noted('kernel'));
// The kernel for a model's own theorems, started only when a model that is not a rule table is met: its base
// library is 20 MB, and a page that opens rule tables never fetches it.
let theoremProver = null;
// What a running build says as each of its steps begins.
let onBuildStage = null;
let liveNow = null;
let buildNow = null; // the terminal's build: the page's own, so what it builds is what is shown and can be pushed
let verifyNow = null;
let liveJudge = null;
let liveShow = null;
let markBuilt = null; // says the model with this label is the one the running app was built from
const theorems = () => {
  if (!theoremProver) {
    theoremProver = channel(EDIT + 'model-prove-worker.mjs', (note) => { if (note.stage) { state.building = note.stage; onBuildStage?.(note.stage); } else state.modelKernel = note; });
    theoremProver.post({ start: { lexlean: { url: EDIT + 'lexlean.wasm.gz', pin: { kappa: pin.kappa, encoding: pin.encoding } }, kernel: EDIT + 'model-kernel/pins.json' } });
  }
  return theoremProver;
};

// What this IDE worked out before, kept in this browser by the BLAKE3 label of what it was worked out from, so the
// same work is never done twice. A verdict is kept only when the IDE was itself taken by its label (/ide/<label>/),
// so the label names every line of code that did the work: another IDE finds no verdict kept by this one. Which holo
// a model made is a fact about the holo, so every IDE finds it.
//   - verdict-<label>: Lean's kernel's verdict on a model's theorems, under the label of the model's exact files and
//     this IDE. Only a verdict that proved every theorem is kept.
//   - holo-<label>:    the label of the model (modelTar) the holo with that label was made from: a holo this IDE
//                      built, or the running app, when the model opened is the one that app carries, unedited.
//                      A holo is made from one model, so this is never written two ways.
// It is this origin's own record of its own work, trusted no further than the origin that serves this page's code.
const KEPT = 'prism-ide-kept/1';
const IDE_LABEL = /\/(?:ide|b)\/([0-9a-f]{64})\//.exec(location.pathname)?.[1] ?? null;
const shared = (name) => name.startsWith('holo-');
const keptAt = (name) => new URL(shared(name) ? `_kept/${name}` : `_kept/${IDE_LABEL}/${name}`, location.origin).href;
// The holo the holospace runs now: the one it opened, until it replaces it with a build from this page.
let appNow = null;
const ideKept = {
  async get(name) {
    if (!IDE_LABEL && !shared(name)) return null;
    try { const found = await (await caches.open(KEPT)).match(keptAt(name)); return found ? await found.json() : null; } catch { return null; }
  },
  async put(name, value) {
    if (!IDE_LABEL && !shared(name)) return;
    try { await (await caches.open(KEPT)).put(keptAt(name), new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } })); } catch { /* not kept: done again next time */ }
  },
};
let blake3 = null;
/** The label of a model's exact files: every path and its text, in path order. */
const filesLabel = async (project) => (await (blake3 ??= import(/* @vite-ignore */ EDIT + 'prism-code/blake3.mjs'))).kappa(new TextEncoder().encode(JSON.stringify(Object.keys(project).sort().map((path) => [path, project[path]])))).slice('blake3:'.length);
const modelLabelOf = (project) => { try { return modelTar(project).label; } catch { return null; } };

// The terminal panel's command line: the one the plain edit page uses, from the files published beside it.
// `projectNow` is the model as it is in the editor, once the editor has opened it.
let projectNow = () => files;
// The template contract's hooks, set once the workbench is open: a file of the project to watch, what the check gave
// it to judge, and a judgment of the project as it stands.
let watchTemplate = () => {};
let contractTheorems = () => {};
let contractVectors = () => {};
let contractUnjudged = () => {};
let contractNow = () => {};
// How a terminal command changes a file of the model, once the editor has opened it.
let changeNow = null;
const changing = (how) => (...args) => { if (!changeNow) throw new Error('the editor is still opening'); return changeNow[how](...args); };
const terminals = [];
async function commandLine(io) {
  const at = (path) => import(/* @vite-ignore */ EDIT + path);
  const [{ createCommandLine }, { createKeptIn, openStore }, { kappa }, { reuseAdmits }, rules, published, manifest] = await Promise.all([
    at('terminal/programs.mjs'), at('terminal/kappa-space.mjs'), at('prism-code/blake3.mjs'), at('prism-code/journey/kappa-rules.mjs'), at('prism-code/journey/rule-table.mjs'),
    json(EDIT + 'terminal/tables.json'), json(EDIT + 'kernel/manifest.json').catch(() => null),
  ]);
  return createCommandLine({
    tables: published.tables, luts: published.luts, rules, kappa, reuseAdmits, project: () => projectNow(),
    check: (project) => lexlean.ask({ files: project }), snapshotOf: (project) => lexlean.ask({ files: project, snapshot: true }),
    prove: (words, guarantees) => kernel.ask({ words, guarantees }),
    build: (project) => { if (!buildNow) throw new Error('the page is not ready to build yet'); return buildNow(project); },
    verify: () => { if (!verifyNow) throw new Error('the page is not ready to verify yet'); return verifyNow(); },
    held: async () => ({ lexlean: await settled.lexlean, kernel: await settled.kernel }),
    pin, manifest, kept: createKeptIn(await openStore({ kappa })), change: { write: changing('write'), remove: changing('remove') },
    // A paste of several lines is one block; the effects table says to ask before it is entered.
    askLines: async (lines) => window.confirm(`Run these ${lines.length} pasted lines?\n\n` + lines.join('\n').slice(0, 600)),
    ...io,
  });
}

// The page's own layout around the workbench (model.html): one-line notes, and the workbench told when its room changes.
{
  // A note opens to its whole text on a click, and folds back on the next; a click on its own button is the button's.
  for (const note of document.querySelectorAll('#notes > *')) note.addEventListener('click', (event) => { if (!event.target.closest('button, a')) note.classList.toggle('open'); });
  // VS Code lays its workbench out when the window is resized; the pane changes its room without that, so it is told.
  const bench = document.getElementById('workbench');
  let last = 0;
  new ResizeObserver(() => { const w = bench.clientWidth * 10000 + bench.clientHeight; if (w !== last) { last = w; window.dispatchEvent(new Event('resize')); } }).observe(bench);
  window.prismModel.layout = () => ({ workbench: [bench.clientWidth, bench.clientHeight], preview: previewShown });
}

// The app's preview, as VS Code shows a preview: an editor tab named "Preview <app>", opened to the side of the code
// with "Open Preview to the Side" (Ctrl+K V) or the preview button in the editor's title bar, and closed like any tab.
// It holds the app's own page (in its sandboxed frame), the requests sent to it, and push and pull. The workbench's
// own editor-pane registry gives it a place among the editors; nothing is added to the page's packages.
const PREVIEW = 'prism.appPreview';
let previewShown = false;
let previewName = 'Preview';
const previewParts = () => [document.getElementById('run'), document.getElementById('publish')];
class PreviewInput extends SimpleEditorInput {
  constructor() { super(URI.from({ scheme: 'prism-preview', path: '/app' })); this.setName(previewName); }
  get typeId() { return PREVIEW; }
  get editorId() { return PREVIEW; }
  matches(other) { return other instanceof PreviewInput; }
}
class PreviewPane extends SimpleEditorPane {
  constructor(group) { super(PREVIEW, group); }
  initialize() {
    this.host = document.createElement('div');
    this.host.className = 'prism-preview';
    return this.host;
  }
  async renderInput() {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = 'Nothing is built yet. The app this model builds is shown here once it is proved and built.';
    this.host.replaceChildren(empty, ...previewParts());
    previewShown = true;
    return { dispose: () => { document.getElementById('previewHolder').append(...previewParts()); previewShown = false; } };
  }
}
registerEditorPane(PREVIEW, 'Preview', PreviewPane, [PreviewInput]);
// A closed tab disposes its input, so a new one is made when the preview is opened again.
let previewInput = new PreviewInput();
const SIDE_GROUP = -2;
let editorServiceForPreview = null;
async function openPreview({ focus = false } = {}) {
  editorServiceForPreview ??= await getService(IEditorService);
  if (previewInput.isDisposed()) previewInput = new PreviewInput();
  await editorServiceForPreview.openEditor(previewInput, { pinned: true, preserveFocus: !focus }, SIDE_GROUP);
}
window.prismModel.openPreview = openPreview;
document.getElementById('sideToggle').addEventListener('click', () => openPreview({ focus: true }).catch(() => {}));
registerAction2(class extends Action2 {
  constructor() {
    super({
      id: 'prism.openPreviewToSide', title: { value: 'Open Preview to the Side', original: 'Open Preview to the Side' }, category: { value: 'Prism', original: 'Prism' },
      f1: true, icon: Codicon.openPreview,
      keybinding: { primary: monaco.KeyMod.chord(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyK, monaco.KeyCode.KeyV), weight: 200 },
      menu: { id: MenuId.EditorTitle, group: 'navigation', when: ContextKeyExpr.equals('resourceLangId', 'lexlean') },
    });
  }
  run() { return openPreview({ focus: false }); }
});

/**
 * The workbench of a new project, with nothing in it yet: the Explorer on the holospace's workspace, empty, and the
 * terminal open, where `npx prism-code@latest init <name>` starts an app. The workspace is looked at as it changes,
 * and once it holds a LexLean project the page opens again on it (workspaceProject). Nothing after this runs: there
 * is no model to edit, check or build. Ends by throwing OPENED_EMPTY, which the workbench's catch takes as done.
 */
/**
 * What Lean's kernel and the build said, where an editor's user looks for it: one item in the status bar (theorems
 * proved, examples passing; a click opens Problems), and over each theorem in the code, its own verdict. Both are
 * read from what this page already holds (state.proof, state.built) and change when it does (proofChanged); nothing
 * here proves or builds anything. The workbench's status bar and Monaco's code lenses, so no extension host is needed.
 */
let proofUi = null;
function proofChanged() { proofUi?.refresh(); }
async function showProof() {
  const statusbar = await getService(IStatusbarService);
  CommandsRegistry.registerCommand('holo.proof.proved', () => {});
  let entry = null;
  const lensesChanged = new monaco.Emitter();
  const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, (c) => '\\' + c);
  monaco.languages.registerCodeLensProvider('lexlean', {
    onDidChange: lensesChanged.event,
    provideCodeLenses(model) {
      const theorems = state.proof?.theorems ?? [];
      const lenses = [];
      const text = model.getValue();
      for (const t of theorems) {
        // Where the kernel placed it, when that line names it in this file; else its `name:` under a `theorem{`.
        let line = Number.isInteger(t.line) && t.line >= 1 && t.line <= model.getLineCount() && model.getLineContent(t.line).includes(t.theorem) ? t.line : 0;
        if (!line) {
          const at = new RegExp(`theorem\\{\\s*\\n\\s*name:\\s*${escape(t.theorem)}\\s*,`).exec(text);
          if (!at) continue;
          line = model.getPositionAt(at.index).lineNumber;
        }
        const proved = t.status === 'proved';
        lenses.push({
          range: { startLineNumber: line, startColumn: 1, endLineNumber: line, endColumn: 1 },
          command: proved
            ? { id: 'holo.proof.proved', title: `✓ Proved by Lean's kernel${Number.isFinite(t.ms) ? ` · ${Math.round(t.ms)} ms` : ''}`, tooltip: 'Lean\'s kernel checked this proof in this tab, within its declared axioms' }
            : { id: 'workbench.actions.view.problems', title: '✗ Not proved · see Problems', tooltip: 'Lean\'s kernel did not accept this proof' },
        });
      }
      return { lenses, dispose() {} };
    },
  });
  const refresh = () => {
    const p = state.proof;
    const b = state.built;
    if (!p || p.error) { entry?.dispose(); entry = null; lensesChanged.fire(); return; }
    const total = p.total ?? 0;
    const proved = p.proved ?? 0;
    const vectors = b?.vectors && Number.isInteger(b.vectors.total) ? ` · ${b.vectors.passed}/${b.vectors.total} examples` : '';
    const all = total === 0 || proved === total;
    const shown = {
      name: 'Proof',
      text: total === 0 ? '$(check) Model checks' : `${all ? '$(pass-filled)' : '$(error)'} ${proved}/${total} proved${vectors}`,
      ariaLabel: `${proved} of ${total} theorems proved by Lean's kernel`,
      tooltip: total === 0 ? 'LexLean checked the model; it states no theorem' : `${proved} of ${total} theorems proved by Lean's kernel in this tab${vectors ? `; ${b.vectors.passed} of ${b.vectors.total} acceptance examples pass` : ''}`,
      command: 'workbench.actions.view.problems',
      kind: all ? undefined : 'error',
    };
    if (entry) entry.update(shown); else entry = statusbar.addEntry(shown, 'holo.proof', StatusbarAlignment.LEFT, 100);
    lensesChanged.fire();
    state.proofUi = { text: shown.text };
  };
  proofUi = { refresh };
  refresh();
}
/**
 * Holo Build's title bar and Run menu, decided by a proved table. What each item does is not written here: the page
 * asks model/ide-titlebar (a LexLean rule table whose 15 guarantees Lean's kernel proved, published in
 * terminal/tables.json with the other tables the IDE asks) with the item, whether a project is open and whether an
 * agent is there, and carries out only the answer. "hide" is no item at all. The answers it carries out:
 *   newagent       the Holospace Agent's new chat         toggleagent  its panel, shown or hidden
 *   settings       the editor's settings                  togglesidebar the side bar, shown or hidden
 *   newapp         `npx prism-code@latest init my-app`    check, build, verify, run  that verb, in the project's folder
 */
/** The Holospace Agent's panel, placed once where agent.place() puts it (the secondary side bar). */
let agentPlaced = null;
// When something asks for the agent (`asked`), it is placed and the bar it was moved to closed once: a webview moved
// to another side bar while it is shown stays blank until it is shown again, so whatever asked then opens it drawn.
// A project's own opening places it and leaves it open beside the code.
const placeAgent = ({ asked = false } = {}) => (agentPlaced ??= (agent
  ? agent.place()
    .then(() => (asked ? getService(ICommandService).then((commands) => commands.executeCommand('workbench.action.closeAuxiliaryBar')) : undefined))
    .catch((error) => { state.agent.error ??= { code: 'agent.place', message: String(error?.message ?? error) }; })
  : Promise.resolve()));
async function typeInTerminal(line) {
  const terminalService = await getService(ITerminalService);
  await (await getService(ICommandService)).executeCommand('workbench.action.terminal.focus').catch(() => {});
  const terminal = terminalService.activeInstance ?? await terminalService.createTerminal();
  // A terminal opened just now has no shell behind it yet: a line typed before its prompt is lost.
  await terminal.processReady?.catch?.(() => {});
  const prompt = () => { const b = terminal.xterm?.raw?.buffer?.active; return b ? /\$ ?$/.test(b.getLine(b.cursorY)?.translateToString(true) ?? '') : false; };
  for (let i = 0; i < 40 && !prompt(); i++) await new Promise((resolve) => setTimeout(resolve, 50));
  terminal.sendText(line, true);
  terminal.focus();
}
async function wireTitlebar() {
  const [{ judgeTable }, tables] = await Promise.all([import(/* @vite-ignore */ EDIT + 'prism-code/journey/rule-table.mjs'), json(EDIT + 'terminal/tables.json')]);
  const table = tables?.tables?.titlebar;
  if (!table) throw new Error('terminal/tables.json carries no titlebar table');
  const index = (field, value) => table.fields[field].values.indexOf(value);
  const agentThere = () => CommandsRegistry.getCommand('holospace.newAgent') !== undefined;
  const ask = (item) => table.answers[judgeTable(table, [Math.max(0, index(0, item)), EMPTY ? 0 : 1, agentThere() ? 1 : 0]).answer];
  // The project's own folder, where its verbs run: the folder init wrote (my-app), around the model (my-app/app).
  const folder = () => (PROJECT_ROOT ? PROJECT_ROOT.replace(/\/app$/, '') : '');
  const carry = async (answer) => {
    state.titlebar = { ...(state.titlebar ?? {}), last: answer };
    const command = (id) => getService(ICommandService).then((s) => s.executeCommand(id));
    // The agent is placed where an AI editor keeps it, the secondary side bar on the right, when it is first asked
    // for: an empty project's start does not place it before then (openEmpty), so nothing opens unasked.
    if (answer === 'newagent') { await placeAgent({ asked: true }); return command('holospace.newAgent'); }
    if (answer === 'toggleagent') { await placeAgent({ asked: true }); return command('workbench.action.toggleAuxiliaryBar'); }
    if (answer === 'settings') return command('workbench.action.openSettings');
    if (answer === 'togglesidebar') return command('workbench.action.toggleSidebarVisibility');
    if (answer === 'togglepanel') return command('workbench.action.togglePanel');
    if (answer === 'newapp') return typeInTerminal('npx prism-code@latest init my-app');
    if (['check', 'build', 'verify', 'run'].includes(answer)) return typeInTerminal(`cd /${folder()} && ${answer}`);
    // hide: nothing to do.
  };
  // Each item is shown only where the table does not answer "hide" for it, kept as a context key the menus read.
  const keys = await getService(IContextKeyService);
  const shown = {};
  const ITEMS = [
    // The title bar's right, in an AI editor's order: a new agent, the panel, the agent's chat, settings.
    { item: 'newagent', title: 'New Agent', icon: Codicon.add, menu: { id: MenuId.TitleBar, group: 'navigation', order: 1 } },
    { item: 'panel', title: 'Toggle Panel', icon: Codicon.layoutPanel, menu: { id: MenuId.TitleBar, group: 'navigation', order: 2 } },
    { item: 'agentpanel', title: 'Toggle Agent', icon: Codicon.commentDiscussion, menu: { id: MenuId.TitleBar, group: 'navigation', order: 3 } },
    { item: 'settings', title: 'Settings', icon: Codicon.settingsGear, menu: { id: MenuId.TitleBar, group: 'navigation', order: 4 } },
    // The side bar, as a button just after the menus (drawn there by placeSidebarToggle); its action is the table's too.
    { item: 'sidebar', title: 'Toggle Side Bar', icon: Codicon.layoutSidebarLeft, menu: { id: MenuId.CommandPalette } },
    { item: 'check', title: 'Check', menu: { id: MenuId.MenubarDebugMenu, group: '1_prism', order: 1 } },
    { item: 'build', title: 'Build', menu: { id: MenuId.MenubarDebugMenu, group: '1_prism', order: 2 }, key: monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyB },
    { item: 'verify', title: 'Verify', menu: { id: MenuId.MenubarDebugMenu, group: '1_prism', order: 3 } },
    { item: 'run', title: 'Run App', menu: { id: MenuId.MenubarDebugMenu, group: '2_run', order: 1 }, key: monaco.KeyCode.F5 },
  ];
  for (const it of ITEMS) {
    shown[it.item] = keys.createKey(`holo.titlebar.${it.item}`, ask(it.item) !== 'hide');
    registerAction2(class extends Action2 {
      constructor() {
        super({
          id: `holo.titlebar.${it.item}`, title: { value: it.title, original: it.title }, category: { value: 'Holo Build', original: 'Holo Build' }, f1: true,
          ...(it.icon ? { icon: it.icon } : {}),
          menu: { ...it.menu, when: ContextKeyExpr.equals(`holo.titlebar.${it.item}`, true) },
          ...(it.key ? { keybinding: { primary: it.key, weight: 200 } } : {}),
        });
      }
      run() { return carry(ask(it.item)); }
    });
  }
  // The Run menu, between Go and Terminal, as an editor has it.
  MenuRegistry.appendMenuItem(MenuId.MenubarMainMenu, { submenu: MenuId.MenubarDebugMenu, title: { value: 'Run', original: 'Run', mnemonicTitle: '&&Run' }, order: 6 });
  // An agent registers its commands after the workbench starts: what the table says is asked again then.
  const again = () => { for (const it of ITEMS) shown[it.item].set(ask(it.item) !== 'hide'); };
  CommandsRegistry.onDidRegisterCommand?.((id) => { if (id === 'holospace.newAgent') again(); });
  setTimeout(again, 3000);
  state.titlebar = { items: Object.fromEntries(ITEMS.map((it) => [it.item, ask(it.item)])) };
  window.prismModel.titlebar = (item) => carry(ask(item));
  // The side bar's button sits just after the menus, as an AI editor's does. The workbench gives that place no menu
  // of its own, so it is drawn there, and kept there when the title bar draws itself again.
  const placeSidebarToggle = () => {
    const left = document.querySelector('.part.titlebar .titlebar-left');
    if (!left || left.querySelector('.holo-sidebar-toggle')) return;
    const button = Object.assign(document.createElement('button'), { type: 'button', className: 'holo-sidebar-toggle codicon codicon-layout-sidebar-left', title: 'Toggle Side Bar (Ctrl+B)' });
    button.setAttribute('aria-label', 'Toggle Side Bar');
    button.addEventListener('click', () => carry(ask('sidebar')));
    (left.querySelector('.menubar')?.after.bind(left.querySelector('.menubar')) ?? left.append.bind(left))(button);
  };
  placeSidebarToggle();
  new MutationObserver(placeSidebarToggle).observe(document.querySelector('.part.titlebar') ?? document.body, { childList: true, subtree: true });
  // The window in golden sections, as each part is shown (a part the person then drags keeps their size):
  //   the agent's panel against the rest of the width   1 : φ    (the panel 1/φ² of the window, 38%)
  //   the side bar against the editor beside it          1 : φ²
  //   the terminal's panel against the editor above it    1 : φ
  const PHI = (1 + Math.sqrt(5)) / 2;
  const layout = await getService(IWorkbenchLayoutService);
  const golden = {
    [Parts.AUXILIARYBAR_PART]: () => ({ width: Math.round(window.innerWidth / (PHI * PHI)) }),
    [Parts.SIDEBAR_PART]: () => {
      const left = window.innerWidth - (layout.isVisible(Parts.AUXILIARYBAR_PART) ? layout.getSize(Parts.AUXILIARYBAR_PART).width : 0);
      return { width: Math.round(left / (1 + PHI * PHI)) };
    },
    [Parts.PANEL_PART]: () => {
      const column = (document.querySelector('.part.editor')?.offsetHeight ?? 0) + (layout.isVisible(Parts.PANEL_PART) ? layout.getSize(Parts.PANEL_PART).height : 0);
      return { height: Math.round(column / (1 + PHI)) };
    },
  };
  const sized = {};
  const size = (part) => {
    if (!layout.isVisible(part)) return;
    const now = layout.getSize(part);
    const want = { ...now, ...golden[part]() };
    if (Math.abs(now.width - want.width) > 2 || Math.abs(now.height - want.height) > 2) layout.setSize(part, want);
    sized[part] = want;
    state.golden = { ...sized };
  };
  layout.onDidChangePartVisibility((event) => {
    if (!event?.visible || !golden[event.partId]) return;
    // The panel beside the side bar changes what the side bar's share is of: both are laid again.
    requestAnimationFrame(() => { size(event.partId); if (event.partId === Parts.AUXILIARYBAR_PART) size(Parts.SIDEBAR_PART); });
  });
  requestAnimationFrame(() => { for (const part of [Parts.AUXILIARYBAR_PART, Parts.SIDEBAR_PART, Parts.PANEL_PART]) size(part); });
  // The title bar is judged by a proved table (model/ide-titlebar-layout) from what it measures, once drawn and each
  // time the window changes size: state.layout holds the answer and the numbers, and a browser test requires "pass".
  const judge = tables?.tables?.layout;
  const judgeLayout = () => {
    if (!judge) { state.layout = { error: 'terminal/tables.json carries no layout table' }; return; }
    const bar = document.querySelector('.part.titlebar');
    if (!bar || !bar.offsetHeight) return;
    const box = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, mid: (r.top + r.bottom) / 2 }; };
    const shown = (el) => el && el.offsetWidth > 0 && el.offsetHeight > 0 && getComputedStyle(el).visibility !== 'hidden';
    const menus = [...bar.querySelectorAll('.menubar .menubar-menu-button')].filter(shown);
    const toggle = bar.querySelector('.holo-sidebar-toggle');
    const search = bar.querySelector('.command-center .action-item.command-center-center');
    const arrows = [...bar.querySelectorAll('.command-center .monaco-action-bar .action-item')].filter((el) => el !== search && !search?.contains(el) && shown(el));
    const icons = [...bar.querySelectorAll('.titlebar-right .action-item')].filter(shown);
    const last = (list) => list[list.length - 1];
    // Where the search box goes, worked out here, not left to the workbench (which does not know the side bar's
    // button is there): on the window's middle, 1/φ³ of its width up to 466 px, when that leaves 13 px to spare
    // beside the left (and the box's 52 px of arrows) and beside the right; else on the middle of the room between
    // them, narrowed to fit it. Nothing the box's place changes is measured to find it, so this settles at once.
    const W = window.innerWidth;
    const leftEnd = toggle && shown(toggle) ? box(toggle).right : menus.length ? box(last(menus)).right : 0;
    const rightStart = icons.length ? box(icons[0]).left : W;
    const from = leftEnd + 13 + 52;
    const to = rightStart - 13;
    const wanted = Math.min(466, Math.round(W / (PHI * PHI * PHI)));
    const onMiddle = W / 2 - wanted / 2 >= from && W / 2 + wanted / 2 <= to;
    const width = onMiddle ? wanted : Math.max(0, Math.min(wanted, Math.floor(to - from)));
    const target = onMiddle ? W / 2 : (from + to) / 2;
    const placed = `${width}/${Math.round(target - W / 2)}`;
    if (bar.dataset.holoPlaced !== placed || !bar.classList.contains('holo-centred')) {
      bar.classList.add('holo-centred');
      bar.style.setProperty('--holo-search-width', `${width}px`);
      bar.style.setProperty('--holo-search-shift', `${Math.round(target - W / 2)}px`);
      bar.dataset.holoPlaced = placed;
      requestAnimationFrame(judgeLayout);
      return;
    }
    const items = [...menus, toggle, ...arrows, search, ...icons].filter(shown);
    const line = box(bar).mid;
    const row = Math.round(Math.max(0, ...items.map((el) => Math.abs(box(el).mid - line))));
    let overlap = 'no';
    const rects = items.map(box).sort((x, y) => x.left - y.left);
    for (let i = 1; i < rects.length; i++) if (rects[i].left < rects[i - 1].right - 0.5) overlap = 'yes';
    const order = menus.length && toggle && search && icons.length
      && box(last(menus)).right <= box(toggle).left && box(toggle).right <= box(arrows[0] ?? search).left && box(search).right <= box(icons[0]).left ? 'right' : 'wrong';
    const centre = search ? Math.round(Math.abs((box(search).left + box(search).right) / 2 - target)) : 4096;
    // The space between adjacent labels' text, which a menu's own padding is part of; a button with no label (the
    // workbench's More) has no text to space.
    const texts = menus.map((el) => { const range = document.createRange(); range.selectNodeContents(el.querySelector('.menubar-menu-title') ?? el); return box(range); }).filter((t) => t.width > 0);
    const spaces = texts.slice(1).map((t, i) => t.left - texts[i].right);
    const gap = spaces.length ? Math.round(Math.max(...spaces) - Math.min(...spaces)) : 0;
    const request = [Math.min(row, 4096), overlap === 'yes' ? 1 : 0, order === 'wrong' ? 1 : 0, Math.min(centre, 4096), Math.min(gap, 4096)];
    state.layout = { answer: judge.answers[judgeTable(judge, request).answer], row, overlap, order, centre, gap, width: W, on: onMiddle ? 'window' : 'room', search: width };
  };
  setTimeout(judgeLayout, 500);
  window.addEventListener('resize', () => requestAnimationFrame(judgeLayout));
  window.prismModel.judgeLayout = () => { judgeLayout(); return state.layout; };
}
const OPENED_EMPTY = Symbol('opened empty');
// Kept in this tab's session storage across the reload that opens a project the empty workbench found.
const TERMINAL_KEPT = 'prism-ide-terminal-kept';
/**
 * The start of an empty project, as an editor's own start is: the window clear but for the mark, the name and four
 * things to begin with, in the middle of the editor area. Each does what it says, here and now:
 *   Open folder   a project from this computer, read (never written) into this holospace's workspace
 *   New app       `npx prism-code@latest init <name>` typed into the terminal, so what runs is what is seen to run
 *   Terminal      the terminal, open and focused
 *   Ask the agent the Holospace Agent's new chat (holospace.newAgent), shown only when that command is there
 * The workspace is looked at as it changes (openEmpty), and the first project found in it opens the editor on it.
 */
function showStart(terminalService) {
  const area = document.getElementById('workbench');
  const start = document.createElement('section');
  start.id = 'prismStart';
  start.setAttribute('aria-label', 'Start');
  const card = (id, icon, label, hint, primary = false) =>
    `<button type="button" class="prism-card${primary ? ' prism-card-primary' : ''}" id="${id}" title="${hint}"><span class="codicon codicon-${icon}" aria-hidden="true"></span><span class="prism-card-label">${label}</span></button>`;
  start.innerHTML = `
    <div class="prism-start-inner">
      <div class="prism-brand"><span class="prism-mark">${holospaceMark}</span><span class="prism-wordmark">HOLO BUILD</span></div>
      <p class="prism-start-sub"><span id="prismStartSdk">Prism SDK</span> <span class="prism-dot">·</span> proved in this tab</p>
      <div class="prism-cards">
        ${card('prismOpenFolder', 'folder-opened', 'Open folder', 'A project on this computer, read into this holospace')}
        ${card('prismNewApp', 'new-file', 'New app', 'npx prism-code@latest init my-app, in the terminal')}
        ${card('prismTerminal', 'terminal', 'Terminal', 'Ctrl+`')}
        ${card('prismAgent', 'sparkle', 'Ask the agent', 'Describe the app, and the agent writes it', true)}
        ${card('prismCommands', 'symbol-event', 'Commands', 'Ctrl+Shift+P')}
      </div>
    </div>`;
  area.append(start);
  // The release this IDE carries, as prism-code states it: what `npx prism-code@latest init` writes here.
  fresh(EDIT + 'prism-code/version.mjs').then((r) => r.text()).then((text) => { const v = /VERSION = '([^']+)'/.exec(text)?.[1]; if (v) start.querySelector('#prismStartSdk').textContent = `Prism SDK ${v}`; }).catch(() => {});
  const commands = getService(ICommandService);
  const run = (id, ...args) => commands.then((service) => service.executeCommand(id, ...args));
  const terminalNow = async () => {
    await run('workbench.action.terminal.focus').catch(() => {});
    const terminal = terminalService.activeInstance ?? await terminalService.createTerminal();
    // A terminal opened by the click has no shell behind it yet: a line typed before it is ready is lost.
    await terminal.processReady?.catch?.(() => {});
    for (let i = 0; i < 40 && !(terminal.xterm?.raw?.buffer?.active?.length > 0 && /\$ ?$/.test(terminal.xterm.raw.buffer.active.getLine(terminal.xterm.raw.buffer.active.cursorY)?.translateToString(true) ?? '')); i++) await new Promise((resolve) => setTimeout(resolve, 50));
    return terminal;
  };
  start.querySelector('#prismNewApp').addEventListener('click', async () => {
    const terminal = await terminalNow();
    start.hidden = true;
    terminal.sendText('npx prism-code@latest init my-app', true);
    terminal.focus();
    state.empty = { ...state.empty, created: 'my-app' };
  });
  start.querySelector('#prismTerminal').addEventListener('click', async () => { start.hidden = true; (await terminalNow()).focus(); });
  start.querySelector('#prismOpenFolder').addEventListener('click', async () => {
    try {
      const read = await readFolder();
      if (read.size === 0) return;
      await HOST.space.workspace.writeFiles([...read]);
      state.empty = { ...state.empty, imported: read.size };
    } catch (error) {
      if (error?.name === 'AbortError') return;
      state.empty = { ...state.empty, importError: String(error?.message ?? error) };
      say('The folder was not opened: ' + (error?.message ?? error), 'bad');
    }
  });
  // The agent's card is there only when its command is: the extension registers it once its host has started.
  const ask = start.querySelector('#prismAgent');
  ask.hidden = true;
  // With no agent, its place is the command palette, so the four cards stay four.
  const commandsCard = start.querySelector('#prismCommands');
  commandsCard.addEventListener('click', () => { run('workbench.action.showCommands').catch(() => {}); });
  const found = (tries) => {
    if (CommandsRegistry.getCommand('holospace.newAgent')) { ask.hidden = false; commandsCard.hidden = true; return; }
    if (agent && tries > 0) setTimeout(() => found(tries - 1), 500);
  };
  found(20);
  ask.addEventListener('click', async () => { start.hidden = true; await placeAgent({ asked: true }); return run('holospace.newAgent').catch((error) => {
    start.hidden = false;
    ask.hidden = true;
    state.empty = { ...state.empty, agentError: String(error?.message ?? error) };
  }); });
  // An editor opened takes its place, as an editor's own start does; Escape shows the workbench under it.
  getService(IEditorService).then((editors) => editors.onDidActiveEditorChange(() => { if (editors.activeEditor !== undefined) start.hidden = true; })).catch(() => {});
  start.addEventListener('keydown', (event) => { if (event.key === 'Escape') start.hidden = true; });
}
async function openEmpty() {
  window.prismModel.terminals = terminals;
  const terminalService = await getService(ITerminalService);
  window.prismModel.xterm = () => terminalService.activeInstance?.xterm?.raw ?? null;
  // The window is clear but for the start, which lies over the workbench between its title bar and its status bar
  // (closing the workbench's parts while it lays itself out the first time sends its layout round in a loop).
  showStart(terminalService);
  state.empty = { waiting: true };
  if (HOST) requestAnimationFrame(() => requestAnimationFrame(() => { state.drawnSaid = sayDrawn(); document.documentElement.classList.add('drawn'); }));
  // Looked at again while the person works in the terminal; the first project found opens the editor on it.
  const look = async () => {
    const found = await workspaceProject();
    if (found) {
      state.empty = { found: found.root };
      await rememberListing(found.listing, found.root);
      // The person is at the terminal they began the project in: the page opened again on it keeps it open.
      try { sessionStorage.setItem(TERMINAL_KEPT, found.root); } catch { /* opens as a project does */ }
      location.reload();
      return;
    }
    setTimeout(look, 800);
  };
  setTimeout(look, 800);
  state.ready = true;
  throw OPENED_EMPTY;
}

window.MonacoEnvironment = {
  getWorkerUrl: (_moduleId, label) => (label === 'extensionHostWorkerMain' ? extHostWorkerUrl : editorWorkerUrl),
  getWorkerOptions: () => ({ type: 'module' }),
};

try {
  // The project, as files the workbench can open. The model's entrypoint is the one that gets edited.
  const provider = new RegisteredFileSystemProvider(false);
  const uriOf = (path) => URI.file('/workspace' + MODEL_AT + path);
  // A model path of an Explorer path, or null for a file of the template around the model.
  const modelPathOf = (path) => (path.startsWith('/workspace' + MODEL_AT + '/') ? path.slice(('/workspace' + MODEL_AT).length) : null);
  // The template's own tree around the model, in memory under the model's provider: the model's files are the model's,
  // so a template file at the same place is not shown twice.
  if (TEMPLATE) {
    const around = new RegisteredFileSystemProvider(false);
    for (const [path, text] of Object.entries(TEMPLATE.files)) {
      const inModel = MODEL_AT === '' ? path : path.startsWith(MODEL_AT + '/') ? path.slice(MODEL_AT.length) : null;
      if (inModel !== null && (inModel in files || inModel in restored)) continue;
      around.registerFile(new RegisteredMemoryFile(URI.file('/workspace' + path), text));
    }
    registerFileSystemOverlay(0, around);
  }
  // A file the reader changed on an earlier visit opens as they left it; `files` stays the model as fetched.
  // Each file's registration, so a file a terminal command removes or replaces can be taken out again.
  const registered = {};
  const register = (path, text) => { registered[path]?.dispose(); registered[path] = provider.registerFile(new RegisteredMemoryFile(uriOf(path), text)); };
  if (storedBench) {
    // The workspace's files, through Holospace's provider: the workbench reads and saves there.
    registerFileSystemOverlay(1, storedBench);
  } else {
    for (const [path, text] of Object.entries(files)) register(path, restored[path] ?? text);
    // A file made on an earlier visit, by a terminal command, comes back with the rest of the draft.
    for (const [path, text] of Object.entries(restored)) if (!(path in files)) register(path, text);
    registerFileSystemOverlay(1, provider);
  }
  // LexLean's colours reach the editor as semantic tokens, so they are on whatever the theme would choose.
  // The Hologram theme, generated from the brand kit's tokens, is given to the workbench as a theme of its own, the
  // way an extension gives one, and is the one it opens in. ?theme=<a theme's name, as the command palette lists it>
  // opens the page in another, Default Dark+ for one.
  const hologram = registerExtension({ name: 'hologram-theme', publisher: 'prism', version: '1.0.0', engines: { vscode: '*' },
    contributes: { themes: [{ id: HOLOGRAM_THEME, label: HOLOGRAM_THEME, uiTheme: 'vs-dark', path: './hologram-dark.json' }] } }, ExtensionHostKind.LocalProcess, { system: true });
  hologram.registerFileUrl('./hologram-dark.json', hologramThemeUrl);
  if (!EMPTY) showProof().catch((error) => { state.proofUi = { error: String(error?.message ?? error) }; });
  wireTitlebar().catch((error) => { state.titlebar = { error: String(error?.message ?? error) }; });
  // File: Open Folder… in the File menu, the command palette and on VS Code's keys (Ctrl+K Ctrl+O), as in VS Code; it
  // does what the Open folder button does. Not under a host: there the holospace is the host's to choose.
  if (!HOST) {
    registerAction2(class extends Action2 {
      constructor() {
        super({
          id: 'prism.openFolder', title: { value: 'Open Folder…', original: 'Open Folder…' }, category: { value: 'File', original: 'File' }, f1: true,
          keybinding: { primary: monaco.KeyMod.chord(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyK, monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyO), weight: 200 },
          menu: { id: MenuId.MenubarFileMenu, group: '2_open', order: 2 },
        });
      }
      run() { document.getElementById('openFolder').click(); }
    });
  }
  const theme = new URLSearchParams(location.search).get('theme') || HOLOGRAM_THEME;
  // The editor's font and its size are VS Code's own, untouched: code reads as it does there.
  // No minimap: it is one more thing drawn on every keystroke, and the files here are short.
  await initUserConfiguration(JSON.stringify({ 'editor.semanticHighlighting.enabled': true, 'window.menuBarVisibility': 'classic', 'window.title': 'Holo Build', 'window.commandCenter': true, 'workbench.layoutControl.enabled': false, 'workbench.colorTheme': theme, 'editor.minimap.enabled': false,
    // The project's ID file is the holospace's, not the model's: kept in the workspace, not listed for editing.
    // Opened from an app's holospace, the explorer lists the app: its own modules and its page. What every app carries
    // from the canonical template (its foundation modules, its glossaries, the LexLean and Lean toolchain files) stays
    // in the workspace, where the build reads it, and out of the list, as VS Code's files.exclude keeps a folder's
    // plumbing out of sight. Search and the build still see every file.
    // With the template's tree shown, every file of it is listed, as the template's repository lists it.
    // A project in a folder, and an empty workspace, are listed whole, as an editor lists a folder it opened.
    'files.exclude': { [PROJECT_MARKER]: !(EMPTY || PROJECT_ROOT), ...(HOST && !TEMPLATE && !EMPTY && !PROJECT_ROOT ? Object.fromEntries(['src/Foundation', 'language', 'lake-manifest.json', 'lakefile.toml', 'lean-toolchain', 'lexlean.lock', 'lexlean.toml'].map((path) => [path, true])) : {}) },
    // The agent alone in an extension host of its own, so a call can be told to be its by the host it came on.
    ...(agent ? { 'extensions.experimental.affinity': { 'hologram-technologies.holospace-agent': 1 } } : {}) }));
  // Registered before the workbench starts, so the extension service places it in that host from the start.
  if (agent) await agent.register();
  // Webviews (the Holospace Agent panel) run on the webview host's own origin when one is named (webview-host.mjs).
  useWebviewHost();

  await initialize({
    ...getExtensionsOverride({ enableWorkerExtensionHost: true }), ...getFilesOverride(), ...getConfigurationOverride(),
    ...getWorkbenchOverride(), ...getModelOverride(), ...getLanguagesOverride(), ...getThemeOverride(), ...getMarkersOverride(),
    ...getStorageOverride(), ...getLifecycleOverride(), ...getNotificationsOverride(), ...getDialogsOverride(),
    ...prismTerminal(commandLine, terminals, HOST?.terminal ?? null),
    // The Explorer, so every file of the model can be opened; the keyboard shortcuts and the command palette.
    ...getExplorerOverride(), ...getKeybindingsOverride(), ...getQuickAccessOverride(),
    ...getSearchOverride(), ...getPreferencesOverride(), ...getOutlineOverride(), ...getOutputOverride(), ...getSnippetsOverride(), ...getAccessibilityOverride(),
  }, document.getElementById('workbench'), {
    // The model is the one folder of the workspace. It lives in this tab's memory: nothing is written anywhere.
    workspaceProvider: { trusted: true, workspace: { folderUri: URI.file('/workspace') }, open: async () => false },
  });

  // LexLean's name, brackets and colours, before the file is opened, so the editor takes it for LexLean.
  registerLexLean(monaco);
  if (EMPTY) await openEmpty();
  const resource = uriOf(entry);
  const editorService = await getService(IEditorService);
  await editorService.openEditor({ resource, options: { pinned: true } });
  // The workbench brings back the editors that were open the last time, and every model opens at the same folder, so
  // tabs of another project come back too. Only this model's files stay open; the rest are closed, unsaved or not
  // (an earlier project's unsaved text is not this project's to keep).
  {
    // The model's own files, as loaded, and any made on an earlier visit and restored with the draft.
    const ours = new Set([...Object.keys(files), ...Object.keys(restored)]);
    const SEQUENTIAL = 1;
    const others = editorService.getEditors(SEQUENTIAL).filter(({ editor }) => {
      if (!editor.resource || editor.resource.scheme !== 'file' || !editor.resource.path.startsWith('/workspace/')) return false;
      // A tab of the template around this model is this project's too; a tab of another model's file is not.
      const at = modelPathOf(editor.resource.path);
      if (at === null) return !(TEMPLATE && ('/' + editor.resource.path.slice('/workspace/'.length)) in TEMPLATE.files);
      return !ours.has(at);
    });
    if (others.length) await editorService.closeEditors(others, { preserveFocus: true }).catch(() => {});
    state.closedOtherTabs = others.length;
  }
  const markers = await getService(IMarkerService);
  const model = monaco.editor.getModels().find((m) => m.uri.toString() === resource.toString());
  if (!model) throw new Error('the workbench opened no model for ' + listing.entry);
  // The file ending should be enough; if the workbench chose otherwise, say which language this is.
  if (model.getLanguageId() !== LEXLEAN) monaco.editor.setModelLanguage(model, LEXLEAN);
  state.model = { lines: model.getLineCount(), language: model.getLanguageId() };
  // The window is drawn and the code is open in it: a holospace is told, after the frame that paints it.
  if (HOST) requestAnimationFrame(() => requestAnimationFrame(() => { state.drawnSaid = sayDrawn(); document.documentElement.classList.add('drawn'); }));
  // The agent where Cursor keeps it: the secondary side bar, open beside the code.
  placeAgent();
  // The terminal panel, open from the start. A test reaches its command lines through window.prismModel.terminals.
  window.prismModel.terminals = terminals;
  // The workbench's emulator for the terminal in front, so a test can read what was drawn and when.
  const terminalService = await getService(ITerminalService);
  window.prismModel.xterm = () => terminalService.activeInstance?.xterm?.raw ?? null;
  // In an app's holospace the panel starts closed, as VS Code's does: the code and the app are what is shown, and the
  // terminal is one shortcut away (Ctrl+`), with its words, when the person asks for it.
  // A project the empty workbench found, begun in its terminal, opens with that terminal still open (openEmpty).
  let terminalKept = false;
  try { terminalKept = PROJECT_ROOT !== null && sessionStorage.getItem(TERMINAL_KEPT) === PROJECT_ROOT; sessionStorage.removeItem(TERMINAL_KEPT); } catch { /* no storage: as a project opens */ }
  state.terminalKept = terminalKept;
  // The start of an empty project clears the window, and the workbench keeps its layout in this browser: a project
  // opened after it gets its Explorer back, and the code keeps the focus.
  if (HOST && !(document.querySelector('.part.sidebar')?.offsetWidth > 0)) {
    await (await getService(ICommandService)).executeCommand('workbench.view.explorer').catch(() => {});
    await editorService.openEditor({ resource, options: { pinned: true } }).catch(() => {});
  }
  if (HOST && !terminalKept) (await getService(ICommandService)).executeCommand('workbench.action.closePanel').catch((error) => { state.terminalError = String(error?.message ?? error); });
  else (await getService(ICommandService)).executeCommand('workbench.action.terminal.focus').catch((error) => { state.terminalError = String(error?.message ?? error); });
  const themes = await getService(IWorkbenchThemeService);
  // The editor gives each token a class, mtk<n>, where n indexes the theme's table of colours. In VS Code the
  // stylesheet that gives those classes their colours is written by the TextMate service, which this page does not
  // load, so it is written here from the same table. The table grows as the theme meets new kinds of token, so it is
  // written again after the theme changes and a moment after the editor asks for colours.
  const tokenStyle = document.head.appendChild(document.createElement('style'));
  const paint = () => {
    const table = themes.getColorTheme().tokenColorMap ?? [];
    tokenStyle.textContent = table.map((colour, n) => (colour ? '.mtk' + n + ' { color: ' + colour + '; }' : '')).join(' ');
    state.colours = table.filter(Boolean).length;
  };
  themes.onDidColorThemeChange(paint);
  paint();
  setInterval(paint, 1000);
  window.prismModel.themes = async () => (await themes.getColorThemes()).map((t) => t.settingsId ?? t.label);
  window.prismModel.colouring = () => { const t = themes.getColorTheme(); return { theme: t.label ?? t.id, rules: t.tokenColors?.length ?? null, semantic: t.semanticHighlighting ?? null, asked: registerLexLean.calls }; };
  window.prismModel.tokenize = (text) => tokenTypes(monaco, text);
  window.prismModel.setText = (text) => model.setValue(text); // for a test to type with
  window.prismModel.text = () => model.getValue();

  // The model as it stands in the editor: each file as fetched, or as the reader has changed it. A file that was
  // opened and changed keeps its change after its editor is closed, for as long as the tab is open.
  const current = { ...restored };
  // What the terminal's commands read: every file as the reader has it now.
  // Files a terminal command removed, until the page is loaded again.
  const removed = new Set(goneFromWorkspace);
  const whole = () => { const all = { ...files, ...current, [entry]: model.getValue() }; for (const path of removed) delete all[path]; return all; };
  projectNow = whole;
  // The template project around the model, as it stands in this tab: each file as served, or as edited here. A file
  // edited here is saved back to the project through the server that served it (prism-code run), which writes only a
  // text file the workspace carries and never a universal policy file; a site that only publishes it keeps it here.
  // Each edit, of the project or of the model, is held to the template contract as prism-code check holds it.
  const templateNow = TEMPLATE ? { ...TEMPLATE.files } : null;
  // What the kernel and the model said at the last check, for the rules that judge theorems and refusals.
  const contractInputs = { proved: null, vectors: null };
  let contractMarked = new Set();
  let saveNote = { text: '', kind: '' };
  let contractNote = { text: '', kind: '' };
  const sayTemplateNow = () => sayTemplate([contractNote.text, saveNote.text].filter(Boolean).join(' '), saveNote.kind === 'bad' || contractNote.kind === 'bad' ? 'bad' : contractNote.kind);
  const judgeContract = () => {
    if (!TEMPLATE) return;
    if (!contractRules) { contractNote = { text: 'The template contract is not judged here: its rules could not be loaded.', kind: 'bad' }; sayTemplateNow(); return; }
    const all = {};
    for (const [path, text] of Object.entries(templateNow)) all[path.slice(1)] = text;
    // The model's files are the model's as it stands in the editor, in its own folder of the project.
    const inModel = (path) => (TEMPLATE.model === '' ? '' : TEMPLATE.model + '/') + path.slice(1);
    for (const path of Object.keys(files)) delete all[inModel(path)];
    for (const [path, text] of Object.entries(whole())) all[inModel(path)] = text;
    let verdict;
    try { verdict = contractRules.checkWorkspace(all, { skipped: TEMPLATE.skipped, proved: contractInputs.proved, vectors: contractInputs.vectors }); } catch (error) {
      contractNote = { text: 'The template contract could not be judged here: ' + (error?.message ?? error), kind: 'bad' };
      sayTemplateNow();
      return;
    }
    // Each refusal is marked in the file it names, as a theorem the kernel did not prove is; a file with none is cleared.
    const marked = new Set();
    const byFile = new Map();
    for (const d of verdict.diagnostics) if (typeof d.file === 'string') byFile.set(d.file, [...(byFile.get(d.file) ?? []), d]);
    for (const [file, found] of byFile) {
      marked.add(file);
      markers.changeOne('prism-contract', URI.file('/workspace/' + file), found.map((d) => ({
        severity: ERROR, source: 'Template contract', code: d.code, message: d.message + (d.remediation ? ' ' + d.remediation : ''),
        startLineNumber: d.line ?? 1, startColumn: 1, endLineNumber: d.line ?? 1, endColumn: 1000,
      })));
    }
    for (const file of contractMarked) if (!marked.has(file)) markers.changeOne('prism-contract', URI.file('/workspace/' + file), []);
    contractMarked = marked;
    const count = verdict.diagnostics.length;
    const pending = [verdict.judged.theorems ? null : 'the theorems it names', verdict.judged.refusals ? null : 'the refusals it names'].filter(Boolean);
    state.template.contract = { applies: verdict.applies, spec: verdict.spec, judged: verdict.judged, codes: verdict.diagnostics.map((d) => d.code) };
    contractNote = !verdict.applies ? { text: 'The project holds no template register, model/ids.toml, so no template contract is judged.', kind: '' }
      : count === 0 ? { text: `The project keeps the template contract (${verdict.spec}).` + (pending.length ? ` Not yet judged: ${pending.join(' and ')}, until the model checks and its theorems are judged.` : ''), kind: pending.length ? '' : 'ok' }
      : { text: `${count} refusal${count === 1 ? '' : 's'} of the template contract (${verdict.spec}), listed under Problems. ${verdict.diagnostics[0].code}: ${verdict.diagnostics[0].message}`, kind: 'bad' };
    sayTemplateNow();
  };
  // Saves of the project, one at a time and in order, each of a file's text as it stands when its turn comes.
  const unsaved = new Set();
  let templateSaving = Promise.resolve();
  let templateTimer = null;
  const saveTemplate = () => {
    const paths = [...unsaved];
    unsaved.clear();
    templateSaving = templateSaving.then(async () => {
      for (const path of paths) {
        let answer;
        try {
          answer = await fetch(TEMPLATE.at, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: path.slice(1), text: templateNow[path] }), cache: 'no-store' });
        } catch (error) { answer = { status: 0, error }; }
        const said = answer.status ? await answer.json().catch(() => null) : null;
        if (answer.status === 200) {
          state.template.saved.push(path.slice(1));
          saveNote = { text: `Saved ${path.slice(1)} to the project.`, kind: '' };
        } else if (answer.status === 404 || answer.status === 405) {
          saveNote = { text: `${path.slice(1)} is changed in this tab only: the project is shown here to read, and is saved only where prism-code run serves it.`, kind: '' };
        } else {
          state.template.refused.push({ path: path.slice(1), code: said?.code ?? null });
          saveNote = { text: `${path.slice(1)} is not saved: ` + (said?.message ?? (answer.error ? String(answer.error.message ?? answer.error) : `the server answered ${answer.status}`)), kind: 'bad' };
        }
        sayTemplateNow();
      }
    });
  };
  // A file of the project around the model, open in an editor: an edit is judged and saved after a short pause.
  watchTemplate = (m) => {
    if (!TEMPLATE || m.uri.scheme !== 'file' || !m.uri.path.startsWith('/workspace/')) return;
    const path = '/' + m.uri.path.slice('/workspace/'.length);
    if (!(path in TEMPLATE.files)) return;
    m.onDidChangeContent(() => {
      templateNow[path] = m.getValue();
      unsaved.add(path);
      clearTimeout(templateTimer);
      templateTimer = setTimeout(() => { judgeContract(); saveTemplate(); }, PAUSE_MS * 5);
    });
  };
  window.prismModel.templateText = (path) => templateNow?.['/' + String(path).replace(/^\//, '')] ?? null;
  window.prismModel.templateSaved = () => templateSaving;
  // What the check gives the contract: the kernel's verdict by qualified name (Module.name, without the project's
  // module_prefix, as prism-code names a theorem), and the acceptance vectors the model states.
  contractTheorems = (theorems, project) => {
    const prefix = /^module_prefix\s*=\s*"([^"]+)"/m.exec(project['/lexlean.toml'] ?? '')?.[1] ?? null;
    const qualified = (name) => (prefix && name.startsWith(prefix + '.') ? name.slice(prefix.length + 1) : name);
    contractInputs.proved = Array.isArray(theorems) ? new Map(theorems.map((t) => [qualified(String(t.name ?? t.theorem)), t])) : null;
  };
  contractVectors = (snapshot) => {
    try { contractInputs.vectors = modelEval ? modelEval.modelProgram(JSON.parse(snapshot)).application.acceptanceVectors : null; } catch { contractInputs.vectors = null; }
  };
  contractUnjudged = () => { contractInputs.proved = null; contractInputs.vectors = null; };
  contractNow = judgeContract;
  sayDraft(Object.keys(current).filter((path) => current[path] !== files[path]).sort());
  // The model as it stands in the editor, as one archive. The same model gives the same bytes, so the label names it.
  window.prismModel.archive = () => { const all = { ...files, ...current }; for (const path of removed) delete all[path]; return modelTar(all); };
  const took = document.getElementById('took');
  // Run: the holo that was just built, opened and run by Holospace's library, published beside this page and held
  // to its labels when the site was built. The library judges the holo again (its seal, its members, its examples
  // replayed) before anything is run, and gives nothing to call unless its verdict is "verified". Each request is
  // one call on a fresh instance: an app that keeps state keeps it in the request, and this page holds the earlier
  // requests for it.
  const runBox = document.getElementById('run');
  const runVerdict = document.getElementById('runVerdict');
  const runForm = document.getElementById('runForm');
  const runInput = document.getElementById('runInput');
  const runKeep = document.getElementById('runKeep');
  const runLog = document.getElementById('runLog');
  let running = null;
  let previewOpenedOnce = false;
  let runningLabel = null; // the BLAKE3 label of the holo that is running
  let lastSent = null; // the last request typed in the box, sent again to the next build when Live is on
  // The app's own page, when its holo carries one: the View's files made into one document by Holospace's library
  // and shown in a frame that may run scripts and nothing else (no network, no storage, no way out of the frame; the
  // document carries the library's own content policy). What the page asks of its app is sent as the page gave it,
  // and listed below with its answer, marked "page". A page keeps its own session: nothing is added to its requests.
  const runView = document.getElementById('runView');
  let stopIntents = null;
  async function showView(opened) {
    stopIntents?.();
    stopIntents = null;
    runView.hidden = true;
    runView.removeAttribute('srcdoc');
    delete runBox.dataset.view;
    if (!opened) return null;
    const { viewFiles, viewDocument, serveIntents } = await holospaceModule();
    const view = viewFiles(opened.view);
    if (!view) return { shown: false, why: 'the holo carries no View' };
    runView.srcdoc = viewDocument(view);
    stopIntents = serveIntents(runView, async (request) => { const answers = await ask(request, 'page '); return answers[answers.length - 1]; });
    runView.hidden = false;
    // With its own page shown, the preview is the app: the request box, its log and the verdict's words step aside.
    runBox.dataset.view = 'shown';
    return { shown: true, entry: view.entry, files: Object.keys(view.files).length };
  }
  async function openRun(bytes) {
    running = null;
    runLog.textContent = '';
    runForm.hidden = true;
    state.run = null;
    await showView(null);
    if (!bytes) { runBox.hidden = true; return; }
    runBox.hidden = false;
    runBox.dataset.state = '';
    runVerdict.textContent = 'Opening the holo to run it…';
    try {
      const h = await library();
      const opened = await h.open(bytes.slice());
      const replayed = opened.replay ? `; ${opened.replay.passed} of ${opened.replay.total} of its examples replayed` : '';
      state.run = { verdict: opened.verdict, error: opened.error ?? null, kind: opened.kind ?? null, stateful: opened.stateful ?? null, replay: opened.replay ?? null, live: opened.live === true, sent: [], answers: [] };
      if (opened.verdict !== 'verified') {
        runBox.dataset.state = 'refused';
        runVerdict.textContent = `Not run: the holo was judged "${opened.verdict}"` + (opened.error ? ` (${opened.error})` : '') + '. Nothing of it was started.';
        return;
      }
      if (projectSpace && typeof projectSpace.replace === 'function') {
        // A folder's project: the build goes into the project's own holospace, which proves it again itself and starts
        // it, or swaps it for the one running. Its answer is what is said; nothing runs that it did not take.
        runVerdict.textContent = "Putting the build in this project's holospace, which proves it again itself…";
        const said = await projectSpace.replace(bytes.slice());
        const told = replaceSaid(said);
        state.replaced = told.state;
        if (!told.state.replaced) { runBox.dataset.state = 'refused'; runVerdict.textContent = told.text; return; }
        running = { runner: { step: (request) => projectSpace.step(request) }, steps: [] };
        const now = typeof projectSpace.running === 'function' ? await projectSpace.running() : null;
        state.run.holospace = { label: now?.label ?? told.state.label ?? null, stateful: now?.stateful ?? null, phase: now?.phase ?? null };
        state.run.limits = now?.limits ?? null;
        runBox.dataset.state = 'verified';
        runVerdict.textContent = `${told.text} ${opened.name ?? 'The app'} runs in this project's own holospace${replayed}.`;
      } else {
        running = { runner: h.run(opened), steps: [] };
        runBox.dataset.state = 'verified';
        runVerdict.textContent = `Ready to run ${opened.name ?? 'the app'}: its holo was judged verified in this tab${replayed}. Each request is one call on a fresh instance.`;
        if (opened.live === true) runVerdict.textContent = `${opened.name ?? 'The app'} is running in this holospace; what is asked here is asked of it.`;
      }
      runForm.hidden = false;
      // The preview tab takes the app's name, and opens to the side the first time an app runs on this page.
      previewName = `Preview ${opened.name ?? 'app'}`;
      previewInput.setName(previewName);
      if (!previewOpenedOnce) { previewOpenedOnce = true; openPreview().catch(() => {}); }
      // A View that cannot be shown does not stop the app being run by request.
      try { state.run.view = await showView(opened); } catch (error) { state.run.view = { shown: false, why: String(error?.message ?? error) }; }
      if (state.run.view?.shown) runVerdict.textContent += ' Its own page is shown below, in a frame that can reach nothing but the app.';
      // The limits its holospace holds it to, when this page is in one and it names them. None is assumed.
      state.run.limits = state.run.limits ?? HOST?.limits ?? null;
      const limits = limitsSaid(state.run.limits);
      if (limits) runVerdict.textContent += ' ' + limits;
    } catch (error) {
      state.run = { verdict: null, error: String(error?.message ?? error) };
      runBox.dataset.state = 'refused';
      runVerdict.textContent = `Not run: the holo could not be opened here (${state.run.error}).`;
    }
  }
  // `send`, not `run`: this object is also the page's state, and `run` there is what the last run was.
  // One request to the app, as given, listed with its answer. `from` says who asked when it was not the box above.
  async function ask(request, from = '') {
    if (!running) throw new Error('nothing is ready to run: build first');
    let answers;
    // A request the holospace stopped (over its memory, its time or its storage) is said to be that, by its reason.
    try { answers = await running.runner.step(request); } catch (error) { state.run.stopped = error?.code ?? null; answers = [`(${stoppedSaid(error)})`]; }
    state.run.sent.push(request);
    state.run.answers.push(answers);
    runLog.textContent += `${from}> ${request}\n${answers.map((a) => '  ' + a).join('\n')}\n`;
    runLog.scrollTop = runLog.scrollHeight;
    return answers;
  }
  window.prismModel.send = async (text) => {
    if (!running) throw new Error('nothing is ready to run: build first');
    const answers = await ask(runKeep.checked ? [...running.steps, text].join(';') : text);
    if (runKeep.checked) running.steps.push(text);
    lastSent = text;
    return answers;
  };
  runForm.addEventListener('submit', (event) => { event.preventDefault(); const text = runInput.value; if (text === '') return; runInput.value = ''; window.prismModel.send(text); });
  document.getElementById('runClear').addEventListener('click', () => { lastSent = null; if (running) running.steps = []; runLog.textContent = ''; if (state.run) { state.run.sent = []; state.run.answers = []; } });
  // Push: the holo that was just built goes to a registry by the package's own push (prism-code/push-core.mjs,
  // the steps `prism-code push` runs, with oci-registry.mjs as the client). Nothing of it is this page's: the page
  // gives the bytes, the reference and, when the registry asks, what the reader typed, which is held for that one
  // push and kept nowhere. A holo that does not verify reaches no registry. Nothing is signed here.
  const pushForm = document.getElementById('pushForm');
  const pushSaid = document.getElementById('pushSaid');
  window.prismModel.push = async (target, { username = '', password = '' } = {}) => {
    const bytes = window.prismModel.holo?.();
    if (!bytes) throw new Error('nothing is built to push: build first');
    const [{ pushHolo }, { createRegistryClient }, { parseReference }] = await Promise.all(
      ['push-core.mjs', 'oci-registry.mjs', 'oci-reference.mjs'].map((name) => import(/* @vite-ignore */ EDIT + 'prism-code/' + name)));
    const reference = parseReference(target);
    if (reference.kind !== 'registry') throw new Error('a page pushes to a registry: name it as registry.example/name:tag');
    const asked = username !== '' || password !== '';
    const client = createRegistryClient(reference, { resolveCredentials: asked ? () => ({ username, password }) : undefined });
    const result = await pushHolo(bytes.slice(), client, { reference });
    // The label a second machine asks for: the holo's own BLAKE3 label, with where it now is.
    state.pushed = { label: 'blake3:' + result.blake3, where: result.reference, digest: result.digest, tags: result.tags, uploaded: result.layer.uploaded, referrers: result.referrers.length };
    return state.pushed;
  };
  // Pull: the holo a reference names is fetched with the package's registry client, which takes the manifest and
  // the layer only as the bytes their digests name. If a BLAKE3 label was asked for, the bytes must derive to it.
  // Then it is judged here as any holo is before it runs: by Holospace's library, in this tab (its seal, its
  // members, its examples replayed). Nothing is proved again by a pull, and no proof term is produced: a holo does
  // not carry a proof record yet, so what is said of its theorems is nothing.
  window.prismModel.pull = async (target, { label = null, username = '', password = '' } = {}) => {
    const [{ createRegistryClient }, { parseReference }, { holoLayerOf }, { kappa }] = await Promise.all(
      ['oci-registry.mjs', 'oci-reference.mjs', 'oci-manifest.mjs', 'blake3.mjs'].map((name) => import(/* @vite-ignore */ EDIT + 'prism-code/' + name)));
    const reference = parseReference(target);
    if (reference.kind !== 'registry') throw new Error('a page pulls from a registry: name it as registry.example/name:tag');
    const asked = username !== '' || password !== '';
    const client = createRegistryClient(reference, { resolveCredentials: asked ? () => ({ username, password }) : undefined });
    const manifest = await client.getManifest(reference.digest ?? reference.tag);
    const layer = holoLayerOf(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(manifest.bytes)));
    if (!layer || typeof layer.digest !== 'string' || !Number.isSafeInteger(layer.size) || layer.size < 0) throw new Error('what is at that address is not a holo: its manifest does not have exactly one holo layer');
    if (layer.size > 64 * 1024 * 1024) throw new Error(`the holo there is ${layer.size} bytes, more than a page takes`);
    const bytes = await client.getBlob(layer.digest, layer.size);
    const got = kappa(bytes);
    if (label !== null && got !== label) throw new Error(`the holo there is ${got}, not the ${label} that was asked for`);
    window.prismModel.holo = () => bytes;
    await openRun(bytes);
    state.pulled = { label: got, from: target, digest: manifest.digest, bytes: bytes.length, judged: state.run?.verdict ?? null, reproved: null, termsProduced: 0 };
    return state.pulled;
  };
  document.getElementById('pullButton').addEventListener('click', async () => {
    const target = document.getElementById('pushTarget').value.trim();
    if (target === '') return;
    const secret = document.getElementById('pushSecret');
    pushSaid.textContent = 'Pulling…';
    try {
      const pulled = await window.prismModel.pull(target, { username: document.getElementById('pushUser').value, password: secret.value });
      pushSaid.textContent = `Pulled ${pulled.label}, ${pulled.bytes} bytes, and judged here: ${pulled.judged ?? 'not judged'}. Its theorems were not proved again; nothing says they hold but the build that made it.`;
      document.getElementById('pushButton').disabled = false;
    } catch (error) {
      state.pulled = { error: String(error?.code ?? ''), message: String(error?.message ?? error) };
      pushSaid.textContent = state.pulled.error === 'registry_auth_failed' ? 'Not pulled: the registry asks for a user name and a password or token.' : `Not pulled: ${state.pulled.message}`;
    } finally { secret.value = ''; }
  });
  pushForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const target = document.getElementById('pushTarget').value.trim();
    if (target === '') return;
    const secret = document.getElementById('pushSecret');
    pushSaid.textContent = 'Pushing…';
    try {
      const pushed = await window.prismModel.push(target, { username: document.getElementById('pushUser').value, password: secret.value });
      pushSaid.textContent = `Pushed ${pushed.label} to ${pushed.where}${pushed.uploaded ? '' : ' (the registry already held these bytes)'}. Not signed here.`;
    } catch (error) {
      state.pushed = { error: String(error?.code ?? ''), message: String(error?.message ?? error) };
      // The package's own words for this name a command a page does not have.
      pushSaid.textContent = state.pushed.error === 'registry_auth_failed' ? 'Not pushed: the registry asks for a user name and a password or token. Type them beside the address and push again.' : `Not pushed: ${state.pushed.message}`;
    } finally { secret.value = ''; }
  });
  // Build: the package's own build, in the worker that holds LexLean and Lean's kernel. The holo is offered only
  // when the build gives one: every theorem proved, the holo read back verified, every acceptance vector passing.
  const buildButton = document.getElementById('build');
  // Live: after each edit that checks and whose theorems are all proved, the model is built and the app that was
  // built is the one shown. Every such build is a whole build: checked, proved by Lean's kernel, read back verified,
  // its examples passing. So what is shown is always a proved app, and an edit that is not proved changes nothing that
  // is running. A build is named by the BLAKE3 label of the model it was made from and the app by the label of its
  // holo: the same model is not built twice, and the same holo is not opened twice.
  const liveBox = document.getElementById('live');
  try { const kept = localStorage.getItem('prism-ide-live'); if (kept !== null) liveBox.checked = kept === 'on'; } catch { /* no storage: the box as the page has it */ }
  // In an app's holospace there is no bar to switch it with: every edit that is proved runs, as a preview does.
  if (HOST) liveBox.checked = true;
  // In an app's holospace the app it holds is running already, so its preview is open beside the code from the
  // start, as a project's is in an editor in a browser; each proved build then takes its place. The holo is the
  // one the holospace handed over, judged again here like any other before anything of it is shown.
  if (HOST?.app?.holo) openRun(new Uint8Array(HOST.app.holo)).then(() => { if (running) runningLabel = APP_ADDRESS; }).catch(() => {});
  // And the build line says nothing while all is well: it is shown only for a build that did not happen ("Not built")
  // or that the holospace refused, so the code, the app and the editor's own marks are all there is.
  if (HOST) new MutationObserver(() => took.classList.toggle('problem', /^Not built/.test(took.textContent ?? '') || took.classList.contains('refused'))).observe(took, { childList: true, characterData: true, subtree: true });
  state.live = { on: liveBox.checked, builds: 0, shown: 0, ms: null, building: false };
  let builtModel = null; // the label of the model the last build was made from
  let liveAgain = false;
  let editedAt = null; // when the first edit not yet shown was made
  async function liveBuild() {
    if (!liveBox.checked) return;
    if (state.live.building) { liveAgain = true; return; }
    let label;
    try { label = modelTar(whole()).label; } catch { return; }
    if (label === builtModel) { editedAt = null; return; }
    state.live.building = true;
    try { await liveDone(await buildAsk(whole())); } catch (error) { took.textContent = 'Not built: ' + String(error?.message ?? error); took.hidden = false; buildButton.disabled = false; }
    state.live.building = false;
    if (liveAgain) { liveAgain = false; liveBuild(); }
  }
  /** A live build's answer, shown: the app it made is the one that runs. */
  async function liveDone(reply) {
    const since = editedAt;
    editedAt = null;
    const built = await finishBuild(reply, { live: true });
    state.live.builds++;
    if (built?.holo) {
      state.live.shown++;
      // From the first edit this build holds to the app it made being the one that runs.
      if (since !== null) state.live.ms = Math.round(performance.now() - since);
    }
  }
  // Live, for a model with theorems of its own: the build judges the theorems, so it is asked for in place of the
  // judging alone, and one pass of Lean's kernel gives both the marks in the editor and the app. Null when a build
  // is already out, and the theorems are then judged as they are without Live.
  liveJudge = async (project) => {
    if (!liveBox.checked || state.live.building) return null;
    state.live.building = true;
    try { return await buildAsk(project); } catch { return null; } finally { state.live.building = false; }
  };
  markBuilt = (label) => { builtModel = label; };
  liveShow = async (reply) => {
    try { await liveDone(reply); } catch (error) { took.textContent = 'Not built: ' + String(error?.message ?? error); took.hidden = false; }
    if (liveAgain) { liveAgain = false; liveBuild(); }
  };
  liveBox.addEventListener('change', () => {
    state.live.on = liveBox.checked;
    try { localStorage.setItem('prism-ide-live', liveBox.checked ? 'on' : 'off'); } catch { /* not remembered */ }
    if (liveBox.checked) liveNow?.();
  });
  window.prismModel.build = async ({ live = false } = {}) => finishBuild(await buildAsk(whole()), { live });
  // The terminal's two words. `build` is this page's build of the files the terminal holds, so the holo it makes is
  // the one shown, run and pushed. `verify` has Holospace's library judge that holo again, as it is judged before it
  // runs: its seal, its members, its examples replayed.
  buildNow = async (project) => finishBuild(await buildAsk(project), { live: liveBox.checked });
  verifyNow = async () => {
    const bytes = window.prismModel.holo?.();
    if (!bytes) return { why: 'Nothing is built to verify. Type build first.' };
    const [h, { kappa }] = await Promise.all([library(), import(/* @vite-ignore */ EDIT + 'prism-code/blake3.mjs')]);
    const opened = await h.open(bytes.slice());
    return { label: kappa(bytes), bytes: bytes.length, verdict: opened.verdict, error: opened.error ?? null, replay: opened.replay ?? null };
  };
  /** The build of a model, asked of the worker. Its answer carries the label of the model it was made from. */
  async function buildAsk(project) {
    let model = null;
    try { model = modelTar(project).label; } catch { /* not a model that can be named: built, and not remembered */ }
    buildButton.disabled = true;
    const steps = { check: 'LexLean is checking the model', prove: 'Lean\'s kernel is judging its theorems', build: 'the holo is being made' };
    onBuildStage = (stage) => { took.textContent = `Building in this tab: ${steps[stage] ?? stage}…`; };
    took.textContent = 'Building in this tab' + (state.modelKernel?.ready ? '…' : '; the kernel is opened once, which takes some seconds…');
    took.hidden = false;
    const reply = await theorems().ask({ build: true, files: project });
    onBuildStage = null;
    buildButton.disabled = false;
    return { ...reply, model };
  }
  async function finishBuild(reply, { live = false } = {}) {
    builtModel = reply.model ?? null;
    const built = reply.built;
    if (!built) {
      state.built = { ok: false, error: reply.error ?? 'no answer' };
      took.textContent = `Not built: the build could not run in this tab (${state.built.error}).`;
      return state.built;
    }
    const theoremsProved = built.theorems ? built.theorems.filter((t) => t.status === 'proved').length : null;
    state.built = { ok: built.ok, stage: built.stage, proved: built.proved, theorems: built.theorems ? { proved: theoremsProved, total: built.theorems.length } : null, vectors: built.vectors ?? null, ms: reply.ms, message: built.message,
      // Each theorem a build did not prove, with where the package says it is stated and what to do about it.
      unproved: (built.theorems ?? []).filter((t) => t.status !== 'proved').map((t) => ({ theorem: t.theorem, status: t.status, file: t.place?.file ?? null, line: t.place?.line ?? null, remedy: t.remedy ?? null })),
      diagnostics: (built.diagnostics ?? []).length, holo: built.holo ? { label: built.holo.label, name: built.holo.name, bytes: built.holo.bytes.length, semanticId: built.holo.semanticId } : null };
    proofChanged();
    // The bytes are kept for whoever runs or saves the holo next; a failed build keeps none.
    window.prismModel.holo = built.holo ? () => built.holo.bytes : null;
    document.getElementById('pushButton').disabled = !built.holo;
    pushSaid.textContent = '';
    if (!built.holo) {
      // Live: a build that gives no holo replaces nothing. The app that was running stays, and is said to be the
      // earlier one.
      if (live && running) { took.textContent = `Not built (stopped at ${built.stage}): ${built.message} The app shown is the last build that was proved.`; return state.built; }
      runningLabel = null;
      await openRun(null);
      took.textContent = `Not built (stopped at ${built.stage}): ${built.message}`;
      return state.built;
    }
    // Under a host the holospace is handed the build first. It judges the bytes itself and swaps them in while this
    // tab opens the same holo for its own preview, so the app shown changes as soon as the holospace has judged it,
    // not after the preview has opened too. It is given its own copy of the bytes.
    // The holospace may refuse, for a reason it names: a proof it cannot check, a build over its limits. It is waited
    // for a minute and no longer, so a holospace that does not answer shows as that and not as a hang.
    const hostAnswer = HOST ? (async () => {
      const unanswered = new Promise((resolve) => setTimeout(() => resolve({ replaced: false, reason: 'replace.unanswered' }), 60000));
      try { return await Promise.race([HOST.replace(built.holo.bytes.slice()), unanswered]); } catch (error) { return { replaced: false, reason: String(error?.code ?? error?.message ?? error) }; }
    })() : null;
    if (live && running && built.holo.label === runningLabel) {
      // The same holo, byte for byte, is already the one running: nothing is opened again.
    } else {
      const before = live && running ? { steps: [...running.steps], last: lastSent, keep: runKeep.checked } : null;
      await openRun(built.holo.bytes);
      runningLabel = running ? built.holo.label : null;
      // Live: the request last typed is asked of the new app, after the same earlier ones, so its answer is seen
      // to change with the model.
      if (before && before.last !== null && running) {
        running.steps = before.keep ? before.steps.slice(0, -1) : [];
        await window.prismModel.send(before.last).catch(() => {});
      }
    }
    // Kept, so a later visit knows the running app is this model's build and builds nothing.
    if (reply.model) ideKept.put('holo-' + built.holo.label.slice('blake3:'.length), { model: reply.model });
    const name = `${built.holo.name || 'app'}.holo`;
    took.classList.remove('refused');
    took.textContent = '';
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([built.holo.bytes], { type: 'application/octet-stream' })), download: name, textContent: `Save ${name}` });
    link.id = 'saveHolo';
    // In an app's holospace the line is short: built, proved, tested. Its address and size are the holospace's to say.
    took.append(HOST
      ? `Built in ${reply.ms} ms` + (built.theorems ? ` · ${built.theorems.length} of ${built.theorems.length} theorems proved` : '') + (built.vectors ? ` · ${built.vectors.passed} of ${built.vectors.total} examples pass` : '') + '. '
      : `Built in this tab in ${reply.ms} ms, with nothing compiled: ${name}, ${built.holo.bytes.length} bytes, ${built.holo.label}. `
        + (built.theorems ? `Proved: Lean's kernel accepted all ${built.theorems.length} of its theorems. ` : '')
        + (built.vectors ? `Tested: ${built.vectors.passed} of ${built.vectors.total} examples give their recorded answer through it. ` : ''), link);
    // Under a host, the running app is the holospace's to replace, asked above. It says what it did, or why it did
    // nothing; this page's own account of the build is not what decides.
    // A live build does not wait for that answer: the next edit is built while the holospace is still judging this
    // one, and what it says is added when it comes, if this build is still the one shown.
    const shown = state.built;
    const askHost = async () => {
      const said = await hostAnswer;
      if (state.built !== shown) return;
      // Said as the holospace gave it (host-words.mjs): replaced or not, why, and whether a session was carried.
      const told = replaceSaid(said);
      state.replaced = told.state;
      took.append(' ' + told.text);
      // In the app's holospace the build line is shown only when the person must act: here, a build it refused.
      if (told.state.replaced) appNow = built.holo.label;
      // The holospace now runs this build itself. The copy this page had it run, to show the change before the
      // holospace had judged it, is given up for the one that runs there: asked for by the same bytes, the holospace
      // hands back the app it runs (handle 0, `live`), and making its runner closes the copy. One app runs, once.
      if (told.state.replaced && running && runningLabel === built.holo.label) {
        try {
          const now = await HOST.run.open(built.holo.bytes.slice());
          if (now?.live === true && running && runningLabel === built.holo.label) { running.runner = HOST.run.runner(now); state.run.live = true; }
        } catch { /* a holospace that does not offer it: the copy keeps answering */ }
      }
      if (!told.state.replaced) { took.classList.add('refused', 'problem'); }
    };
    if (HOST) { if (live) askHost().catch(() => {}); else await askHost(); }
    return state.built;
  };
  buildButton.addEventListener('click', () => { window.prismModel.build().catch((error) => { buildButton.disabled = false; took.textContent = 'Not built: ' + String(error?.message ?? error); took.hidden = false; }); });
  document.getElementById('download').addEventListener('click', () => {
    try {
      const { bytes, label } = window.prismModel.archive();
      const name = `model-${label.slice('blake3:'.length, 'blake3:'.length + 12)}.tar`;
      const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([bytes], { type: 'application/x-tar' })), download: name });
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      const changed = Object.keys(current).filter((path) => current[path] !== files[path]).length;
      state.took = { name, label, bytes: bytes.length, changed };
      took.textContent = `Downloaded ${name}: the model ${changed ? `with your ${changed} changed file${changed === 1 ? '' : 's'}` : 'as fetched'}, ${bytes.length} bytes. Its address is ${label}. It unpacks into a folder named model.`;
    } catch (error) {
      state.took = { error: String(error?.message ?? error) };
      took.textContent = 'The model could not be put in an archive: ' + state.took.error;
    }
    took.hidden = false;
  });
  let saving = null;
  const keep = () => {
    clearTimeout(saving);
    saving = setTimeout(async () => {
      const changed = Object.fromEntries(Object.entries(current).filter(([path, text]) => text !== files[path]));
      // In a workspace the workbench has saved the change into the store; a draft would be a second copy.
      if (!stored) await drafts.save(base, changed);
      else {
        // The workbench saves, by its own command, so nothing is written behind it; this workbench does not save
        // on its own after a pause. Then the workspace has a new label.
        await (await getService(ICommandService)).executeCommand('workbench.action.files.saveAll').catch((error) => { state.workspace.error = String(error?.message ?? error); });
        state.workspace.label = await stored.label().catch(() => state.workspace.label);
        state.workspace.saves = (state.workspace.saves ?? 0) + 1;
      }
      sayDraft(Object.keys(changed).sort());
    }, 400);
  };
  // A model path for a file of the model; null for anything else, a file of the template around it among them.
  const pathOf = (uri) => (uri.scheme === 'file' ? modelPathOf(uri.path) : null);
  const rooted = (path) => '/' + path.replace(/^\//, '');
  window.prismModel.changed = () => Object.keys(current).filter((path) => current[path] !== files[path]);
  window.prismModel.open = async (path) => { await (await getService(IEditorService)).openEditor({ resource: uriOf(rooted(path)), options: { pinned: true } }); };
  window.prismModel.setFile = (path, text) => { const m = monaco.editor.getModel(uriOf(rooted(path))); if (!m) throw new Error(path + ' is not open'); m.setValue(text); };
  window.prismModel.fileText = (path) => current[rooted(path)] ?? files[rooted(path)];
  window.prismModel.marks = () => markers.read({}).map((m) => ({ file: pathOf(m.resource), line: m.startLineNumber, code: m.code, owner: m.owner }));

  let latest = 0;
  // One check with LexLean at a time. An edit made while one is out is checked as soon as it comes back, and what
  // was typed in between is checked once, as it then stands.
  let checking = false;
  let checkAgain = false;
  let provedFor = 0; // the check after which every theorem or guarantee of the model stood proved
  async function run() {
    await judge();
    contractNow();
    if (provedFor === latest && !checking) liveBuild();
  }
  liveNow = () => { if (provedFor === latest && !checking) liveBuild(); };
  async function judge() {
    if (checking) { checkAgain = true; return; }
    const mine = ++latest;
    const project = whole();
    const text = project[entry];
    const edited = Object.keys(project).some((path) => project[path] !== files[path]);
    say('Checking…');
    checking = true;
    const asked = performance.now();
    let reply;
    try { reply = await lexlean.ask({ files: project }); } finally { checking = false; }
    state.checkMs = Math.round(performance.now() - asked);
    if (checkAgain) { checkAgain = false; queueMicrotask(run); }
    if (mine !== latest) return;
    state.checks++;
    if (reply.error) { state.last = { error: reply.error }; say('LexLean did not answer: ' + reply.error, 'bad'); state.ready = true; return; }
    const result = reply.result;
    // Each diagnostic is marked in the file it is about; a file with none has its marks cleared.
    const fileOf = (d) => rooted(d.primary?.path ?? '');
    const placed = result.diagnostics.filter((d) => d.primary && fileOf(d) in project);
    for (const path of Object.keys(project)) {
      markers.changeOne('lexlean', uriOf(path), placed.filter((d) => fileOf(d) === path).map((d) => ({
        severity: ERROR, source: 'LexLean', code: d.code, message: d.message,
        startLineNumber: Math.max(1, d.primary.line_start), startColumn: Math.max(1, d.primary.column_start), endLineNumber: Math.max(1, d.primary.line_end), endColumn: Math.max(d.primary.column_end, d.primary.column_start + 1),
      })));
    }
    state.last = { success: result.success, ms: reply.ms, semanticId: result.semantic_id ?? null, diagnostics: result.diagnostics.map((d) => ({ code: d.code, line: d.primary?.line_start, message: d.message })) };
    showHidden(placed.map((d) => fileOf(d).slice(1))).catch(() => {});
    offerMove(result.success ? null : toolchainAskedFor(result.diagnostics));
    if (!result.success) {
      contractUnjudged();
      // A model that does not check has no meaning to prove anything about.
      markers.changeOne('prism-guarantees', resource, []);
      state.proof = null;
      matchLine.hidden = true;
      // A problem with no place in a file of the model is named in the strip, since no editor can show it.
      const elsewhere = result.diagnostics.find((d) => !placed.includes(d));
      say(`${result.diagnostics.length} problem${result.diagnostics.length === 1 ? '' : 's'} from LexLean, in ${reply.ms} ms, listed under Problems. Guarantees are not judged until the model checks.`
        + (elsewhere ? ` Not in a file of the model: ${elsewhere.code}: ${elsewhere.message}` : ''), 'bad');
      state.markers = markers.read({}).length;
      state.ready = true;
      return;
    }
    say(`The model checks, in ${reply.ms} ms. Judging its guarantees…`);
    const taken = await lexlean.ask({ files: project, snapshot: true });
    if (mine !== latest) return;
    contractVectors(taken.snapshot);
    let table;
    try { table = ruleTable(JSON.parse(taken.snapshot)); } catch (e) {
      // Not a rule table: its theorems are its own, and Lean's kernel judges them here, in a worker of their own.
      markers.changeOne('prism-guarantees', resource, []);
      state.proof = { table: false };
      compare(null, edited);
      // The running app is already this model's build when it is the holo the model came from, unedited, or the holo
      // this IDE built from a model with the same label. Then there is nothing for Live to build.
      const modelLabel = modelLabelOf(project);
      appNow ??= APP_ADDRESS;
      const holoName = appNow ? 'holo-' + appNow.slice('blake3:'.length) : null;
      let [verdictName, madeFrom] = await Promise.all([filesLabel(project).catch(() => null), holoName ? ideKept.get(holoName) : null]);
      // The app the holospace opened carries its model: what it was made from is read from it once, and kept.
      if (!madeFrom && HOST && appNow === APP_ADDRESS) {
        const carried = state.source?.kind === 'holo' && !edited ? { files: project } : await holoModel().catch(() => null);
        const label = carried ? modelLabelOf(carried.files) : null;
        if (label) { madeFrom = { model: label }; ideKept.put(holoName, madeFrom); }
      }
      const appIsThis = HOST !== null && appNow !== null && modelLabel !== null && madeFrom?.model === modelLabel;
      // What was compared, for whoever asks why Live built or did not.
      state.appModel = { app: appNow, madeFrom: madeFrom?.model ?? null, model: modelLabel, same: appIsThis };
      if (appIsThis) markBuilt?.(modelLabel);
      const keptVerdict = verdictName && (appIsThis || !state.live?.on) ? await ideKept.get('verdict-' + verdictName) : null;
      if (mine !== latest) return;
      let liveReply = null;
      let judgedByBuild = false;
      let put;
      if (keptVerdict) {
        put = { result: keptVerdict.result, ms: null, kept: true };
      } else {
        say(`The model checks, in ${reply.ms} ms. Lean's kernel is judging its theorems in this tab` + (state.modelKernel?.ready ? '…' : '; the kernel is opened once, which takes some seconds…'));
        liveReply = appIsThis ? null : await liveJudge?.(project) ?? null;
        judgedByBuild = Array.isArray(liveReply?.built?.theorems);
        put = judgedByBuild ? { result: { theorems: liveReply.built.theorems, via: 'the build', message: liveReply.built.message }, ms: null } : await theorems().ask({ files: project });
        const all = put.result?.theorems;
        if (verdictName && Array.isArray(all) && all.length > 0 && all.every((t) => t.status === 'proved')) ideKept.put('verdict-' + verdictName, { result: { theorems: all, via: put.result.via, message: put.result.message } });
      }
      if (mine !== latest) return;
      // With nothing judged now, the kernel is opened while the page is idle, so the first edit is judged without waiting for it.
      if (put.kept) setTimeout(() => (window.requestIdleCallback ?? ((f) => f()))(() => theorems(), { timeout: 4000 }), 1500);
      const proving = put.result;
      contractTheorems(proving?.theorems ?? null, project);
      if (!proving) {
        // The kernel could not be opened or did not answer: nothing is called proved, and the page says why.
        state.proof = { table: false, error: put.error ?? 'no answer' };
        say(`The model checks, in ${reply.ms} ms. Its theorems are not proved here: Lean's kernel could not judge them (${state.proof.error}).`, 'ok');
        state.markers = markers.read({}).length;
        state.ready = true;
        return;
      }
      // A theorem that is not proved is marked where the model states it, in whichever file that is.
      const stated = (name) => {
        for (const [path, body] of Object.entries(project)) {
          const line = path.endsWith('.lex.tex') ? body.split('\n').findIndex((l) => new RegExp('^\\s*name:\\s*' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*,?\\s*$').test(l)) : -1;
          if (line >= 0) return { path, line: line + 1 };
        }
        return { path: entry, line: 1 };
      };
      // The package says where a theorem that is not proved is stated (place) and what to do about it (remedy). Its
      // place is used when it names a file of the model; this page's own search stands in when it does not.
      const placed = (t) => (t.place && typeof t.place.file === 'string' && t.place.file in project && Number.isInteger(t.place.line) && t.place.line > 0 ? { path: t.place.file, line: t.place.line } : stated(t.theorem));
      const missed = proving.theorems.filter((t) => t.status !== 'proved').map((t) => ({ ...t, at: placed(t) }));
      for (const path of Object.keys(project)) {
        markers.changeOne('prism-guarantees', uriOf(path), missed.filter((t) => t.at.path === path).map((t) => ({
          severity: ERROR, source: 'Prism', code: t.status,
          message: t.status === 'not settled' ? `Theorem ${t.theorem} is not settled: Lean's kernel accepted no proof of it here. That says nothing about whether it is true. ${t.detail}`
            : `Theorem ${t.theorem} is not proved: ${t.detail.replace(/^not proved: /, '')}.` + (typeof t.remedy === 'string' && t.remedy !== '' ? ' ' + t.remedy : ''),
          startLineNumber: t.at.line, startColumn: 1, endLineNumber: t.at.line, endColumn: 1000,
        })));
      }
      const total = proving.theorems.length;
      const provedCount = total - missed.length;
      state.proof = { table: false, proved: provedCount, total, ms: put.ms ?? null, via: proving.via, kept: put.kept === true, theorems: proving.theorems.map((t) => ({ theorem: t.theorem, status: t.status, ms: t.ms, line: t.at?.line ?? null })), message: proving.message };
      proofChanged();
      say(total === 0 ? `The model checks, in ${reply.ms} ms. ${proving.message ?? 'It states no theorem the kernel was given.'}`
        : put.kept ? `${provedCount} of ${total} theorems proved by Lean's kernel in this browser, on these exact files.`
        : `${provedCount} of ${total} theorems proved by Lean's kernel in this tab` + (put.ms ? `, in ${put.ms} ms` : '') + (missed.length === 0 ? '.' : `; ${missed.length} not, listed under Problems.`), total > 0 && missed.length === 0 ? 'ok' : total === 0 ? 'ok' : 'bad');
      state.markers = markers.read({}).length;
      state.ready = true;
      if (missed.length === 0) provedFor = mine;
      if (judgedByBuild) await liveShow(liveReply);
      return;
    }
    const value = (f, v) => (f.values ? f.values[v] : v);
    const said = (g) => 'When ' + g.when.map(([f, op, v]) => table.fields[f].name + ' ' + OPS[op] + ' ' + value(table.fields[f], v)).join(' and ') + ', the answer is ' + (g.always ? 'always ' : 'never ') + table.answers[g.outcome];
    const found = table.guarantees.map((g) => counterexample(table, g));
    compare(table, edited);
    const shaped = tableWords(table);
    const judged = await kernel.ask({ words: shaped.words, guarantees: shaped.guarantees });
    if (mine !== latest) return;
    // Where the model states its guarantees: the place a broken one is reported.
    const at = text.split('\n').findIndex((line) => /^\s*name:\s*guarantees\s*,/.test(line)) + 1 || 1;
    const statuses = table.guarantees.map((g, i) => (judged.results?.[i]?.proved ? 'proved' : found[i].request !== null ? 'broken' : judged.error ? 'not proved here' : 'refused'));
    markers.changeOne('prism-guarantees', resource, table.guarantees.flatMap((g, i) => (statuses[i] === 'proved' ? [] : [{
      severity: ERROR, source: 'Prism', code: statuses[i],
      message: statuses[i] === 'broken' ? `Guarantee broken: ${said(g)}. The request "${found[i].request}" answers ${found[i].answer}.`
        : statuses[i] === 'refused' ? `Guarantee not accepted by Lean's kernel, though no request in the bounds breaks it: ${said(g)}.`
          : `Guarantee not proved here (Lean's kernel could not run: ${judged.error}): ${said(g)}.`,
      startLineNumber: at, startColumn: 1, endLineNumber: at, endColumn: 1000,
    }])));
    const proved = statuses.filter((s) => s === 'proved').length;
    state.proof = { table: true, proved, total: statuses.length, ms: judged.ms ?? null, statuses, breaking: found.map((f) => f.request), line: at };
    proofChanged();
    say(`${proved} of ${statuses.length} guarantees proved by Lean's kernel in this tab` + (judged.ms ? `, in ${judged.ms} ms` : '') + (proved === statuses.length ? '.' : `; ${statuses.length - proved} not, listed under Problems.`), proved === statuses.length ? 'ok' : 'bad');
    state.markers = markers.read({ resource }).length;
    state.ready = true;
    if (proved === statuses.length) provedFor = mine;
  }

  // Any file of the model that is open is watched: a change to any of them is a change to the model.
  let timer = null;
  const watch = (m) => {
    const path = pathOf(m.uri);
    if (path === null) { watchTemplate(m); return; }
    if (m.getLanguageId() !== LEXLEAN && path.endsWith('.lex.tex')) monaco.editor.setModelLanguage(m, LEXLEAN);
    m.onDidChangeContent(() => { current[path] = m.getValue(); editedAt ??= performance.now(); keep(); clearTimeout(timer); timer = setTimeout(run, PAUSE_MS); });
  };
  monaco.editor.getModels().forEach(watch);
  monaco.editor.onDidCreateModel(watch);
  // The terminal's six commands that change a file. An open file changes in its editor, so the change can be
  // undone there; a file that is not open changes where the workbench reads it from. Either way it is kept with
  // the draft and the model is checked again. A removed file is back when the page is loaded again.
  const changedByTerminal = () => { editedAt ??= performance.now(); keep(); clearTimeout(timer); timer = setTimeout(run, PAUSE_MS); };
  changeNow = {
    write(path, text) {
      removed.delete(path);
      const open = monaco.editor.getModel(uriOf(path));
      if (open && (stored || path in registered)) { if (open.getValue() !== text) open.setValue(text); current[path] = text; }
      else if (stored) { current[path] = text; stored.writeFile(path, new TextEncoder().encode(text)).catch((error) => { state.workspace.error = String(error?.message ?? error); }); }
      else { register(path, text); current[path] = text; }
      changedByTerminal();
    },
    remove(path) {
      if (path === entry) throw new Error(listing.entry + " is the model's entry; it stays");
      registered[path]?.dispose();
      delete registered[path];
      if (stored) stored.delete(path).catch((error) => { state.workspace.error = String(error?.message ?? error); });
      delete current[path];
      removed.add(path);
      changedByTerminal();
    },
  };
  // The move to the toolchain LexLean pins. The pinned toolchain's lock heads are LexLean's own values, so they are
  // taken from the template this page carries (edit/app/model/, the project prism-code init writes, locked by
  // LexLean); prism-code's own function (relock.mjs, moveToToolchain) writes lexlean.toml, lean-toolchain and the lock
  // again, and they are kept only when LexLean, checking the project with them, accepts it.
  async function moveToolchain() {
    const to = state.toolchain?.to;
    if (!to) throw new Error('LexLean asks for no other toolchain');
    const text = async (path) => {
      const response = await fresh(EDIT + path);
      if (!response.ok) throw new Error(`this page carries no ${path} to move to (${response.status})`);
      return response.text();
    };
    const [{ moveToToolchain: move }, lock, toolchain] = await Promise.all([import(/* @vite-ignore */ EDIT + 'prism-code/journey/relock.mjs'), text('app/model/lexlean.lock'), text('app/model/lean-toolchain')]);
    if (toolchain.trim() !== to) throw new Error(`LexLean here pins ${to}, and the template this page carries is on ${toolchain.trim()}`);
    const project = whole();
    const changed = move(project, { lock, toolchain });
    const moved = { ...project };
    for (const [path, body] of changed) moved['/' + path] = body;
    const reply = await lexlean.ask({ files: moved });
    const refused = reply.error ?? (reply.result?.success ? null : reply.result.diagnostics.map((d) => `${d.code}: ${d.message}`).join('; '));
    if (refused) throw new Error('LexLean does not accept the moved project: ' + refused);
    for (const [path, body] of changed) changeNow.write('/' + path, body);
    state.toolchain = { to, moved: [...changed.keys()].sort() };
    moveButton.hidden = true;
    say(`Moved to ${to}: ${state.toolchain.moved.join(', ')} written again, and LexLean accepts them. Checking…`);
    return state.toolchain.moved;
  }
  window.prismModel.moveToolchain = moveToolchain;
  moveButton.addEventListener('click', () => { moveButton.disabled = true; moveToolchain().catch((error) => say('The project was not moved: ' + (error?.message ?? error), 'bad')).finally(() => { moveButton.disabled = false; }); });
  await run();
} catch (e) {
  document.documentElement.classList.add('drawn');
  if (e !== OPENED_EMPTY) {
    state.error = String(e?.stack ?? e);
    say('The editor could not start: ' + (e?.message ?? e), 'bad');
  }
  state.ready = true;
}
