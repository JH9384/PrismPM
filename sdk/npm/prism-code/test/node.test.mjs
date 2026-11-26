import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromFile, serve } from '../src/node.mjs';

const fixture = new URL('../fixtures/Calculator.holo', import.meta.url);

test('serve() publishes the HOLOVIEW files and answers application.invoke intents', async () => {
  const app = await fromFile(fixture);
  const { url, close } = await serve(app, { port: 0 });
  try {
    const index = await fetch(url);
    assert.equal(index.status, 200);
    assert.match(index.headers.get('content-type'), /text\/html/);
    assert.match(await index.text(), /<html/);
    const css = await fetch(new URL('app.css', url));
    assert.match(css.headers.get('content-type'), /text\/css/);
    const missing = await fetch(new URL('nope.txt', url));
    assert.equal(missing.status, 404);

    const intent = await fetch(new URL('_hologram/intent', url), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ version: 1, name: 'application.invoke', payload: '1\tmultiply\t-6\t7' }),
    });
    assert.equal(intent.status, 200);
    assert.deepEqual(await intent.json(), { version: 1, outputs: ['1\tok\t-42'] });

    const bad = await fetch(new URL('_hologram/intent', url), { method: 'POST', body: '{"version":2}' });
    assert.equal(bad.status, 400);
  } finally {
    await close();
  }
});

test('fromFile() refuses a missing path by name', async () => {
  await assert.rejects(fromFile('does-not-exist.holo'), (error) => error.code === 'load.path');
});

test('with a holo and a shell, serve() opens the app in its holospace from one origin, and keeps the page for a run with no network', async () => {
  const { createServer } = await import('node:http');
  const { mkdtempSync, rmSync, readFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { SERVED_HOLO_PATH, SERVED_SHELL_PATH } = await import('../src/node.mjs');
  // Where the holospace page is published: two files, then nothing (as with no network).
  const published = { 'space.html': '<!doctype html><title>holospace</title>', 'frame/mount.mjs': 'export const x = 1;' };
  let up = true;
  const site = createServer((request, response) => {
    if (!up) { request.socket.destroy(); return; }
    const body = published[request.url.slice(1)];
    if (body === undefined) response.writeHead(404).end(); else response.writeHead(200, { 'content-type': 'text/plain' }).end(body);
  });
  await new Promise((done) => site.listen(0, '127.0.0.1', done));
  const dir = mkdtempSync(join(tmpdir(), 'prism-shell-'));
  const holo = new Uint8Array(readFileSync(fixture));
  const app = await fromFile(fixture);
  const { url, holospaceUrl, close } = await serve(app, { port: 0, holo, shell: { base: `http://127.0.0.1:${site.address().port}/`, dir } });
  try {
    assert.equal(holospaceUrl, new URL(`${SERVED_SHELL_PATH}space.html`, url).href);
    // The holo, beside its page, on this origin.
    const served = await fetch(new URL(SERVED_HOLO_PATH, url));
    assert.equal(served.status, 200);
    assert.deepEqual(new Uint8Array(await served.arrayBuffer()), holo);
    // The holospace page, from where it is published, typed by its name and not by the site's word.
    const page = await fetch(holospaceUrl);
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-type'), /text\/html/);
    assert.equal(await page.text(), published['space.html']);
    assert.match((await fetch(new URL('frame/mount.mjs', holospaceUrl))).headers.get('content-type'), /text\/javascript/);
    // Nothing outside the page's own paths, and nothing the site does not have.
    assert.equal((await fetch(new URL(`${SERVED_SHELL_PATH}%2E%2E/%2E%2E/etc/passwd`, url))).status, 404);
    assert.equal((await fetch(new URL('nope.mjs', holospaceUrl))).status, 404);
    assert.equal((await fetch(holospaceUrl, { method: 'POST' })).status, 405);
    // With no network the page opens from what was kept.
    up = false;
    const again = await fetch(holospaceUrl);
    assert.equal(again.status, 200);
    assert.equal(await again.text(), published['space.html']);
  } finally {
    await close();
    await new Promise((done) => site.close(done));
    rmSync(dir, { recursive: true, force: true });
  }
  // Without a shell, nothing beyond the app's page is served.
  const bare = await serve(app, { port: 0, holo });
  try {
    assert.equal(bare.holospaceUrl, null);
    assert.equal((await fetch(new URL(SERVED_HOLO_PATH, bare.url))).status, 404);
  } finally { await bare.close(); }
});

test('the holospace page is kept as one whole release: served from disk at once, taken whole when it changes, kept when a new one fails, and a run opens on the newest one it has whole', async () => {
  const { createServer } = await import('node:http');
  const { mkdtempSync, rmSync, readFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  let site = { version: 'one', files: { 'index.html': 'home 1', 'space.html': 'space 1', 'space.mjs': 'export const one = 1;' } };
  let up = true;
  let broken = null;
  let slow = false;
  const asked = [];
  const host = createServer((request, response) => {
    const path = request.url.slice(1);
    asked.push(path);
    if (!up) { request.socket.destroy(); return; }
    if (path === broken) { response.writeHead(500).end(); return; }
    if (path === 'precache.json') { response.writeHead(200).end(JSON.stringify({ version: site.version, files: ['./', ...Object.keys(site.files).filter((f) => f !== 'index.html').map((f) => `./${f}`)] })); return; }
    const body = site.files[path];
    const answer = () => (body === undefined ? response.writeHead(404).end() : response.writeHead(200).end(body));
    if (slow) setTimeout(answer, 300); else answer();
  });
  await new Promise((done) => host.listen(0, '127.0.0.1', done));
  const shell = { base: `http://127.0.0.1:${host.address().port}/`, dir: mkdtempSync(join(tmpdir(), 'prism-release-')) };
  const holo = new Uint8Array(readFileSync(fixture));
  const app = await fromFile(fixture);
  const open = async () => { const s = await serve(app, { port: 0, holo, shell }); await s.shellSynced; return s; };
  const text = async (s, path) => { const r = await fetch(new URL(path, s.holospaceUrl)); return r.status === 200 ? r.text() : r.status; };
  try {
    // The first run keeps release one, whole.
    let s = await open();
    assert.equal(JSON.parse(readFileSync(join(shell.dir, 'release.json'), 'utf8')).version, 'one');
    await s.close();
    // The next run serves it from disk: with the site down, every file of the release still opens.
    up = false;
    s = await open();
    asked.length = 0;
    assert.deepEqual([await text(s, 'space.html'), await text(s, 'space.mjs'), await text(s, './')], ['space 1', 'export const one = 1;', 'home 1']);
    assert.deepEqual(asked.filter((p) => p !== 'precache.json'), [], 'a file of the release kept is not asked of the site');
    await s.close();
    // A new release that cannot be fetched whole leaves the one kept in place.
    up = true;
    site = { version: 'two', files: { 'index.html': 'home 2', 'space.html': 'space 2', 'space.mjs': 'export const two = 2;' } };
    broken = 'space.mjs';
    s = await open();
    assert.equal(await text(s, 'space.html'), 'space 1', 'half a release is never served');
    await s.close();
    // Fetched whole before the page asks for anything, it is kept and served by the run that fetched it: a run just
    // after a release opens on that release, not the one before.
    broken = null;
    s = await open();
    assert.equal(JSON.parse(readFileSync(join(shell.dir, 'release.json'), 'utf8')).version, 'two');
    assert.deepEqual([await text(s, 'space.html'), await text(s, 'space.mjs')], ['space 2', 'export const two = 2;']);
    await s.close();
    // A release that comes whole only after the page's first file was served is kept for the next run: the run that
    // fetched it goes on serving the release it began with, so its page never mixes the two.
    site = { version: 'three', files: { 'index.html': 'home 3', 'space.html': 'space 3', 'space.mjs': 'export const three = 3;' } };
    slow = true;
    s = await serve(app, { port: 0, holo, shell, shellFreshMs: 0 });
    assert.equal(await text(s, 'space.html'), 'space 2');
    await s.shellSynced;
    assert.equal(JSON.parse(readFileSync(join(shell.dir, 'release.json'), 'utf8')).version, 'three');
    assert.equal(await text(s, 'space.mjs'), 'export const two = 2;', 'one run, one release');
    await s.close();
    // The next run serves it, whole, from disk.
    slow = false;
    s = await open();
    assert.deepEqual([await text(s, 'space.html'), await text(s, 'space.mjs')], ['space 3', 'export const three = 3;']);
    await s.close();
    // The run says which holospace it serves: the release, and the kernel and IDE that release names, by label. The
    // kernel's pin is a file of the release; ide.json is not, so it is asked of the site and kept.
    const label = (c) => `blake3:${c.repeat(64)}`;
    site = { version: 'four', files: { 'index.html': 'home 4', 'space.html': 'space 4', 'kernels/kernel.json': JSON.stringify({ blake3: label('a') }) } };
    site.files['ide.json'] = JSON.stringify({ label: label('b') });
    s = await open();
    assert.deepEqual(await s.runtime(), { release: 'four', kernel: label('a'), ide: label('b') });
    await s.close();
    // A release that names neither says so, rather than guessing.
    site = { version: 'five', files: { 'index.html': 'home 5', 'space.html': 'space 5' } };
    s = await open();
    assert.deepEqual(await s.runtime(), { release: 'five', kernel: null, ide: null });
    await s.close();
  } finally {
    await new Promise((done) => host.close(done));
    rmSync(shell.dir, { recursive: true, force: true });
  }
});
