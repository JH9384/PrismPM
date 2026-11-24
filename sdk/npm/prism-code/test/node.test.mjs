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
