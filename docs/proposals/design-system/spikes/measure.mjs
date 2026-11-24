// Measures each spike's dist/: bytes, first paint (median of runs, 4x CPU throttle), axe, console errors, and whether
// it draws when mounted the way the real holospace mounts a View (holospace-shell view.mjs: one srcdoc document,
// sandboxed, default-src 'none'). Usage: node measure.mjs a-wc b-shadcn c-data d-vocab
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';

const here = import.meta.dirname;
const e2e = 'C:/Users/pavel/Desktop/HOLOGRAM/prism-design-frame/holospace-e2e/node_modules';
const { chromium } = await import(pathToFileURL(path.join(e2e, 'playwright', 'index.mjs')));
const axeSource = fs.readFileSync(path.join(e2e, 'axe-core', 'axe.min.js'), 'utf8');
const { viewDocument, viewFiles } = await import(pathToFileURL(path.join(here, '..', 'ext', 'shell', 'view.mjs')));
const RUNS = 7;
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:";
const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

function serve(dir) {
  const server = http.createServer((req, res) => {
    const name = decodeURIComponent(new URL(req.url, 'http://x').pathname.slice(1)) || 'index.html';
    if (name === 'holospace.html') {
      const files = new Map(fs.readdirSync(dir).map((f) => [f, new Uint8Array(fs.readFileSync(path.join(dir, f)))]));
      const doc = viewDocument(viewFiles({ entry: 'index.html', files }));
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end(`<!doctype html><html><body style="margin:0"><iframe id="view" sandbox="allow-scripts allow-forms" style="border:0;width:100vw;height:100vh"></iframe><script>document.getElementById('view').srcdoc=${JSON.stringify(doc).replace(/</g, '\\u003c')}</script></body></html>`);
    }
    const file = path.join(dir, name);
    if (!fs.existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': type[path.extname(file)] ?? 'application/octet-stream', 'content-security-policy': CSP });
    res.end(fs.readFileSync(file));
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

const median = (xs) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--headless=new'] });
const out = {};
for (const name of process.argv.slice(2)) {
  const dir = path.join(here, name, 'dist');
  const files = fs.readdirSync(dir);
  const raw = files.reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0);
  const gz = files.reduce((n, f) => n + zlib.gzipSync(fs.readFileSync(path.join(dir, f)), { level: 9 }).length, 0);
  const server = await serve(dir);
  const base = `http://127.0.0.1:${server.address().port}/`;
  const fcp = [], ready = [];
  for (let i = 0; i < RUNS; i++) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.goto(base, { waitUntil: 'load' });
    await page.waitForSelector('h1', { timeout: 5000 });
    const t = await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => ok({ fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null, ready: performance.now() }))));
    fcp.push(t.fcp); ready.push(t.ready);
    await ctx.close();
  }
  // Accessibility and console, each theme; screenshots.
  const shots = path.join(here, 'shots');
  fs.mkdirSync(shots, { recursive: true });
  const a11y = {};
  const errors = [];
  for (const [mode, scheme, width] of [['light', 'light', 1280], ['dark', 'dark', 1280], ['phone', 'light', 390]]) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme, bypassCSP: true });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${mode}: ${m.text()}`); });
    page.on('pageerror', (e) => errors.push(`${mode}: ${e.message}`));
    await page.goto(base, { waitUntil: 'load' });
    await page.waitForSelector('h1', { timeout: 5000 });
    await page.screenshot({ path: path.join(shots, `${name}-${mode}.png`), fullPage: true });
    await page.addScriptTag({ content: axeSource });
    const r = await page.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] }));
    a11y[mode] = r.violations.map((v) => `${v.id}(${v.nodes.length})`);
    await ctx.close();
  }
  // The real host: does it draw when mounted as holospace-shell mounts a View?
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const hostErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') hostErrors.push(m.text().slice(0, 160)); });
  await page.goto(`${base}holospace.html`, { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  const frame = page.frames().find((f) => f !== page.mainFrame());
  const drawn = frame ? await frame.evaluate(() => ({ h1: Boolean(document.querySelector('h1')), cards: document.querySelectorAll('[data-slot=card],ui-card,.rounded-xl').length })) : null;
  await page.screenshot({ path: path.join(shots, `${name}-holospace.png`) });
  await ctx.close();
  server.close();
  out[name] = { files: files.length, bytes: raw, gzip: gz, fcpMs: Math.round(median(fcp)), readyMs: Math.round(median(ready)), axe: a11y, consoleErrors: errors, holospace: { drawn, errors: [...new Set(hostErrors)].slice(0, 4) } };
  console.log(name, JSON.stringify(out[name]));
}
await browser.close();
fs.writeFileSync(path.join(here, 'results.json'), JSON.stringify(out, null, 2));
