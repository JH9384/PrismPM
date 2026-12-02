// The Holospace Agent in the workbench, in headless Chrome: Prism IDE framed from another origin by a stubbed
// holospace that speaks holospace-ide/1, as Holospace's shell/ide-bridge.mjs does.
//
// What it shows, against the extension's loading contract (Holospace's shell/ide-extension/README.md):
//   1. the extension's panel loads in the secondary side bar, from files admitted by their pinned labels;
//   2. holospace.call('ai.review', [{}]), made by the extension itself (Holospace: Review Changes, from the command
//      palette), reaches the holospace as one channel message, and its answer reaches the extension (which then
//      reads the branch's copy of the file the review names);
//   3. the same call from another extension, in another extension host, is refused and never reaches the holospace;
//   4. the holospace's { event: "ai" } is forwarded;
// and that the IDE opened with no holospace asks for none of it.
//
// Usage: node tools/holospace-agent-browser-test.mjs [--screenshot <file.png>]
// It needs the workbench built (npx vite build -c vite.model.config.js), puppeteer-core (npm install --no-save
// puppeteer-core@23.11.1) and Chrome (CHROME_PATH, or where the system keeps it). The extension's files are read from
// PRISM_HOLOSPACE_AGENT_DIR when it is set, else fetched from the commit tools/holospace-agent-pins.json names; either
// way they are checked against the pins here and again by the page.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { kappa } from '../../src/blake3.mjs';

const ide = join(dirname(fileURLToPath(import.meta.url)), '..');
if (!existsSync(join(ide, 'dist-model', 'model.html'))) { console.error('The workbench is not built: npx vite build -c vite.model.config.js'); process.exit(64); }
const chrome = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium-browser', '/usr/bin/chromium',
  'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((path) => path && existsSync(path));
if (!chrome) { console.error('No Chrome was found. Set CHROME_PATH to its executable.'); process.exit(64); }
let puppeteer;
try { puppeteer = (await import('puppeteer-core')).default; } catch { console.error('puppeteer-core is not installed: npm install --no-save puppeteer-core@23.11.1'); process.exit(64); }

// The extension's files, held to the pins before anything is served.
const pins = JSON.parse(readFileSync(join(ide, 'tools', 'holospace-agent-pins.json'), 'utf8'));
const agentDir = mkdtempSync(join(tmpdir(), 'holospace-agent-'));
for (const pin of pins.files) {
  const bytes = process.env.PRISM_HOLOSPACE_AGENT_DIR
    ? new Uint8Array(readFileSync(join(process.env.PRISM_HOLOSPACE_AGENT_DIR, pin.path)))
    : new Uint8Array(await (await fetch(new URL(pin.path, pins.from))).arrayBuffer());
  assert.equal(kappa(bytes), pin.kappa, `${pin.path} is not the pinned bytes`);
  mkdirSync(dirname(join(agentDir, pin.path)), { recursive: true });
  writeFileSync(join(agentDir, pin.path), bytes);
}

// The IDE's site on one origin, the holospace's page on another: the IDE is walled, as holospace-ide/1 has it.
const IDE_PORT = 4191;
const SHELL_PORT = 4192;
// The webview host (tools/webview-host.mjs), when the build names one: its folder served as plain files on its own
// origin, and the IDE's own copy of the webview's service worker not served, as on the published site.
// The build under test names its webview host as the test does: VITE_PRISM_WEBVIEW_ORIGIN at build and here, else the pin.
const webviewPin = { ...JSON.parse(readFileSync(join(ide, 'src', 'webview-host.json'), 'utf8')), ...(process.env.VITE_PRISM_WEBVIEW_ORIGIN ? { origin: process.env.VITE_PRISM_WEBVIEW_ORIGIN } : {}) };
let webviewServer = null;
if (webviewPin.origin) {
  const at = new URL(webviewPin.origin);
  // PRISM_WEBVIEW_LIVE=1: the published webview host itself, reached over the network (a build with no test origin).
  if (process.env.PRISM_WEBVIEW_LIVE !== '1') assert.ok(at.hostname === 'localhost', `the build names ${webviewPin.origin}: build and run this test with VITE_PRISM_WEBVIEW_ORIGIN=http://localhost:4193, a webview host on this machine and another origin than the IDE at 127.0.0.1`);
}
if (webviewPin.origin && process.env.PRISM_WEBVIEW_LIVE !== '1') {
  const at = new URL(webviewPin.origin);
  // The webview host's folder, made here from the installed monaco-vscode as tools/webview-host.mjs makes it (it is not
  // committed), each file held to its pinned label: a monaco-vscode that is not the pinned one fails here, not later.
  const folder = mkdtempSync(join(tmpdir(), 'webview-host-'));
  const PRE = join(ide, 'node_modules/@codingame/monaco-vscode-view-common-service-override/service-override/viewCommon/vs/workbench/contrib/webview/browser/pre');
  for (const [name, label] of Object.entries(webviewPin.files)) {
    const bytes = new Uint8Array(readFileSync(join(PRE, name)));
    assert.equal(kappa(bytes), label, `${name} of the installed monaco-vscode is not the pinned webview file: run node tools/webview-host.mjs`);
    writeFileSync(join(folder, name), bytes);
  }
  const types = { '.html': 'text/html', '.js': 'text/javascript' };
  webviewServer = createServer((request, response) => {
    const name = new URL(request.url, 'http://x').pathname.split('/').pop();
    const file = join(folder, name);
    if (!request.url.startsWith(`/${webviewPin.label.slice(7)}/`) || !existsSync(file)) { response.writeHead(404).end(); return; }
    const bytes = new Uint8Array(readFileSync(file));
    if (name !== 'listing.json') assert.equal(kappa(bytes), webviewPin.files[name], `${name} is not the pinned webview file`);
    response.writeHead(200, { 'content-type': types[name.slice(name.lastIndexOf('.'))] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(bytes);
  }).listen(Number(at.port));
}
const server = spawn(process.execPath, [join(ide, 'tools', 'serve-edit.mjs'), join(ide, '..', 'model', 'ide-capability-gate'), String(IDE_PORT)], { env: { ...process.env, PRISM_HOLOSPACE_AGENT_DIR: agentDir, ...(webviewPin.origin ? { PRISM_NO_IDE_WEBVIEW_SW: '1' } : {}) }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((resolve, reject) => { server.stdout.on('data', (chunk) => { if (String(chunk).includes('edit page:')) resolve(); }); server.on('exit', (code) => reject(new Error(`serve-edit stopped with ${code}`))); });
const IDE = `http://127.0.0.1:${IDE_PORT}/edit/ide/`;

// The stubbed holospace: an empty workspace, no terminal and no runner, and the agent's ai.* calls answered.
const REVIEW = [{ path: 'src/App.lex.tex', hunks: [{ id: 'h1', from: 3, to: 4, removed: ['old line'], added: ['new line'] }], added: 1, removed: 1 }];
const shell = `<!doctype html><html><head><meta charset="utf-8"><title>stub holospace</title>
<style>html, body { margin: 0; height: 100%; } iframe { border: 0; width: 100%; height: 100%; }</style></head>
<body><iframe id="ide" src="${IDE}#host=holospace-ide/1"></iframe>
<script>
const REVIEW = ${JSON.stringify(REVIEW)};
const asked = window.asked = [];
const frame = document.getElementById('ide');
let port = null;
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
function answer(call, args) {
  const [first] = args;
  switch (call) {
    case 'workspace.readDirectory': return [];
    case 'workspace.label': return 'blake3:' + '0'.repeat(64);
    case 'workspace.stat': return first === '' || first === '/' ? { type: 2, size: 0, mtime: 0, ctime: 0 } : refuse('fs.absent', first + ' is not in the workspace');
    case 'workspace.readFile': case 'storage.readFile': return refuse('fs.absent', String(first) + ' is not there');
    case 'workspace.writeFile': case 'workspace.writeFiles': case 'workspace.createDirectory': case 'workspace.delete': case 'workspace.rename': case 'storage.writeFile': return null;
    case 'ai.review': return REVIEW;
    case 'ai.read': return 'the branch copy of ' + first.path + '\\n';
    case 'ai.transcript': case 'ai.checkpoints': return [];
    default: return call.startsWith('ai.') ? null : refuse('ide.refused', call + ' is not offered by this stub');
  }
}
window.addEventListener('message', (event) => {
  if (event.source !== frame.contentWindow || event.data?.holospaceIde !== 'hello') return;
  port?.close();
  const channel = new MessageChannel();
  port = channel.port1;
  port.onmessage = async ({ data }) => {
    const { id, call, args } = data ?? {};
    asked.push({ call, args });
    try { port.postMessage({ id, ok: true, value: await answer(call, Array.isArray(args) ? args : []) }); }
    catch (error) { port.postMessage({ id, ok: false, error: { code: error.code ?? 'ide.failed', message: String(error.message) } }); }
  };
  frame.contentWindow.postMessage({ holospaceIde: 'connect', protocol: 'holospace-ide/1', space: { id: 'holospace:test', address: null }, app: { address: null, name: 'Test', from: null, holo: null }, limits: null, store: { writable: true } }, new URL(frame.src).origin, [channel.port2]);
});
window.progress = (value) => port.postMessage({ event: 'ai', value });
</script></body></html>`;
const shellServer = createServer((request, response) => response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(shell));
await new Promise((resolve) => shellServer.listen(SHELL_PORT, 'localhost', resolve));

const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-first-run', '--window-size=1600,1000', ...(process.env.PRISM_CHROME_ARGS ? JSON.parse(process.env.PRISM_CHROME_ARGS) : [])], defaultViewport: { width: 1600, height: 1000 } });
const until = async (what, test, ms = 120000) => { const end = Date.now() + ms; for (;;) { const got = await test().catch(() => undefined); if (got) return got; if (Date.now() > end) throw new Error(`timed out waiting for ${what}`); await new Promise((r) => setTimeout(r, 250)); } };
const failures = [];
try {
  // With no holospace, nothing of the agent is asked for.
  {
    const page = await browser.newPage();
    const requested = [];
    page.on('request', (request) => requested.push(request.url()));
    await page.goto(IDE, { waitUntil: 'load' });
    await until('the workbench with no holospace', () => page.evaluate(() => window.prismModel?.model?.lines > 0));
    await new Promise((r) => setTimeout(r, 1500));
    assert.deepEqual(requested.filter((url) => /holospace-agent/.test(url)), [], 'the IDE with no holospace fetched part of the agent');
    assert.equal(await page.evaluate(() => window.prismModel.agent ?? null), null);
    await page.close();
  }

  const page = await browser.newPage();
  const errors = [];
  globalThis.said = [];
  page.on('pageerror', (error) => errors.push(String(error?.message ?? error)));
  const said = globalThis.said;
  page.on('console', (message) => { if (message.type() === 'error' || message.type() === 'warn' || /extension/i.test(message.text())) said.push(`${message.type()}: ${message.text()}`.slice(0, 400)); });
  // What reached the webview host, and what did not: said on a failure, so a run on another machine says why.
  if (webviewPin.origin) {
    page.on('requestfailed', (request) => { if (request.url().startsWith(webviewPin.origin)) said.push(`webview host: failed ${request.url().slice(0, 200)} (${request.failure()?.errorText})`); });
    page.on('response', (response) => { if (response.url().startsWith(webviewPin.origin)) said.push(`webview host: ${response.status()} ${response.url().slice(0, 200)}`); });
  }
  await page.goto(`http://localhost:${SHELL_PORT}/`, { waitUntil: 'load' });
  const ideFrame = await until('the IDE frame', async () => page.frames().find((frame) => frame.url().startsWith(IDE)));
  const agent = () => ideFrame.evaluate(() => JSON.parse(JSON.stringify(window.prismModel?.agent ?? null)));
  const placed = await until('the agent placed', async () => { const a = await agent(); if (a?.error) throw Object.assign(new Error(JSON.stringify(a.error)), { fatal: true }); return a?.placed ? a : null; });

  // 1. In the secondary side bar, from admitted files, its panel drawn.
  assert.equal(placed.admitted, true);
  assert.equal(placed.registered, true);
  assert.equal(placed.placed, 'secondary side bar');
  const bar = await until('the secondary side bar showing the Agent', () => ideFrame.evaluate(() => {
    const part = document.querySelector('.part.auxiliarybar');
    if (!part || part.offsetWidth === 0) return null;
    const text = part.innerText ?? '';
    // The workbench draws a webview view as an overlay above the view's place, not inside it: it is found by where it is.
    const box = part.getBoundingClientRect();
    const webview = [...document.querySelectorAll('iframe.webview')].find((frame) => {
      const at = frame.getBoundingClientRect();
      return at.width > 50 && at.height > 50 && at.left >= box.left - 1 && at.right <= box.right + 1 && at.top >= box.top - 1 && at.bottom <= box.bottom + 1;
    });
    return /agent/i.test(text) && webview ? { width: Math.round(box.width), left: Math.round(box.left), title: text.split('\n')[0], webview: [Math.round(webview.getBoundingClientRect().width), Math.round(webview.getBoundingClientRect().height)] } : null;
  }));
  // Holo Build's title bar is judged by its proved layout table (model/ide-titlebar-layout): one row, nothing
  // overlapping, its parts in order, its search box on the middle, its menus evenly spaced. Asked again at four widths, the last too narrow for the search box on the window's middle.
  for (const width of [1440, 1280, 1024, 800]) {
    await page.setViewport({ width, height: 900 });
    const layout = await until(`the title bar judged at ${width} px`, () => ideFrame.evaluate(() => (window.prismModel.judgeLayout?.()?.answer ? window.prismModel.layout : null)));
    assert.equal(layout.answer, 'pass', `the title bar at ${width} px: ${JSON.stringify(layout)}`);
  }
  await page.setViewport({ width: 1440, height: 900 });
  // The Agent's container is not in the primary side bar or the activity bar.
  assert.equal(await ideFrame.evaluate(() => !!document.querySelector('.part.sidebar .composite.title')?.innerText?.match(/^agent$/i)), false);
  const panel = await until('the panel drawn in its webview', async () => {
    for (const frame of page.frames()) {
      const drawn = await frame.evaluate(() => { const app = document.getElementById('app'); return app && app.childElementCount > 0 ? { nodes: app.querySelectorAll('*').length, css: [...document.styleSheets].length } : null; }).catch(() => null);
      if (drawn) return drawn;
    }
    return null;
  }, 60000);
  assert.ok(panel.nodes > 5, 'the panel built its nodes');
  if (webviewPin.origin) {
    const hosts = await ideFrame.evaluate(() => [...document.querySelectorAll('iframe.webview')].map((frame) => new URL(frame.src).origin));
    assert.ok(hosts.length && hosts.every((origin) => origin === new URL(webviewPin.origin).origin), `the webviews run on the webview host: ${hosts}`);
    console.log(`webview host: the panel drew from ${webviewPin.origin}/${webviewPin.label.slice(7, 19)}…, the IDE's own webview service worker refused`);
  }

  // 2. The extension's own holospace.call('ai.review', [{}]), from the person's command palette.
  const askedOf = (call) => page.evaluate((name) => window.asked.filter((m) => m.call === name), call);
  const reviewsBefore = (await askedOf('ai.review')).length;
  // Into the editor first (the agent's panel may hold the focus), then F1 until the palette opens.
  const paletteOpen = () => ideFrame.evaluate(() => { const box = document.querySelector('.quick-input-widget'); return !!box && box.style.display !== 'none' && box.offsetHeight > 0; });
  await until('the command palette', async () => {
    await ideFrame.click('.monaco-editor .view-lines');
    await page.keyboard.press('F1');
    await new Promise((r) => setTimeout(r, 500));
    return paletteOpen();
  }, 20000);
  await page.keyboard.type('Holospace: Review Changes', { delay: 5 });
  await new Promise((r) => setTimeout(r, 400));
  await page.keyboard.press('Enter');
  const reviews = await until('ai.review at the holospace', async () => { const got = await askedOf('ai.review'); return got.length > reviewsBefore ? got : null; }, 20000);
  assert.deepEqual(reviews.at(-1), { call: 'ai.review', args: [{}] }, 'one holospace-ide/1 message: ai.review and [{}]');
  // Its answer reached the extension: it opens the review and reads the branch's copy of the file the answer names.
  const read = await until('the review answered, and acted on', async () => { const got = await askedOf('ai.read'); return got.length ? got : null; }, 20000);
  assert.deepEqual(read.at(-1).args, [{ path: 'src/App.lex.tex' }]);

  // 3. Another extension, in another extension host, asks the same and is refused; the holospace hears nothing.
  const before = (await askedOf('ai.review')).length;
  const probe = await ideFrame.evaluate(() => window.prismModel.agentProbe());
  assert.equal(probe.ok, false, `another extension got ${JSON.stringify(probe)}`);
  assert.equal(probe.name, 'ide.refused', 'the refusal reaches the extension typed, its code as its name');
  assert.match(probe.message, /offered to hologram-technologies\.holospace-agent only/);
  assert.equal((await askedOf('ai.review')).length, before, 'the refused call never reached the holospace');

  // 4. Progress from the holospace is run as the extension's holospace.event.
  const eventsBefore = (await agent()).events;
  await page.evaluate(() => window.progress({ stream: 1, kind: 'text', text: 'Reading the model' }));
  await until('the progress event forwarded', async () => (await agent()).events > eventsBefore, 5000);

  const shot = process.argv.indexOf('--screenshot');
  if (shot > 0) await page.screenshot({ path: process.argv[shot + 1] });
  const final = await agent();
  assert.ok(final.calls.answered >= 1 && final.calls.refused >= 1, JSON.stringify(final.calls));
  if (errors.length) console.log('page errors (not failures):', errors.slice(0, 5));
  console.log(JSON.stringify({ placed: final.placed, sideBar: bar, panel, calls: final.calls, events: final.events, pinned: final.pinned }));
} catch (error) {
  failures.push(error);
  if (globalThis.said) console.error(globalThis.said.slice(-40).join('\n'));
  for (const each of await browser.pages().catch(() => [])) console.error(`frames: ${each.frames().map((frame) => frame.url().slice(0, 120)).join(' | ')}`);
  // What the workbench showed when it failed, to say why.
  for (const frame of (await browser.pages()).flatMap((p) => p.frames()).filter((f) => f.url().startsWith(IDE))) {
    console.error(await frame.evaluate(() => JSON.stringify({ agent: window.prismModel?.agent, error: window.prismModel?.error, auxiliary: [...document.querySelectorAll('.part.auxiliarybar')].map((p) => ({ width: p.offsetWidth, text: p.innerText.slice(0, 200), frames: p.querySelectorAll('iframe').length, html: p.outerHTML.slice(0, 600) })), sidebar: document.querySelector('.part.sidebar')?.innerText.slice(0, 200), activity: [...document.querySelectorAll('.activitybar .action-label')].map((a) => a.getAttribute('aria-label')) }, null, 1)).catch((e) => String(e)));
  }
} finally {
  await browser.close();
  server.kill();
  webviewServer?.close();
  shellServer.close();
  rmSync(agentDir, { recursive: true, force: true });
}
if (failures.length) { console.error(failures[0]); process.exit(1); }
console.log('holospace-agent (browser): the panel loads in the secondary side bar from files admitted by label; the extension\'s holospace.call(\'ai.review\', [{}]) round-trips over holospace-ide/1; another extension\'s is refused; progress is forwarded; with no holospace none of it loads');
