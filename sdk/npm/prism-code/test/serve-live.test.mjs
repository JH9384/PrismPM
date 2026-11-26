// run --watch: what the server tells open pages when it serves a new holo (src/node.mjs, serve with live).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { kappa } from '../src/blake3.mjs';
import { LIVE_EVENTS_PATH, LIVE_SCRIPT_PATH, serve } from '../src/node.mjs';

const enc = (s) => new TextEncoder().encode(s);
const appWith = (page) => ({ view: { files: new Map([['index.html', enc(`<html><body>${page}</body></html>`)]]), entry: 'index.html' }, dispatch: async () => new Uint8Array() });

/** The `holo` events a live server sends, read from its event stream as they arrive. */
async function listen(url) {
  const controller = new AbortController();
  const response = await fetch(new URL(LIVE_EVENTS_PATH, url), { signal: controller.signal });
  const reader = response.body.getReader();
  const said = [];
  let text = '';
  const pump = (async () => {
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) return;
        text += new TextDecoder().decode(value);
        let at;
        while ((at = text.indexOf('\n\n')) >= 0) {
          const block = text.slice(0, at);
          text = text.slice(at + 2);
          const data = /^data: (.*)$/m.exec(block);
          if (data) said.push(JSON.parse(data[1]));
        }
      }
    } catch {
      // aborted
    }
  })();
  const next = async (count) => {
    for (let i = 0; i < 100 && said.length < count; i++) await new Promise((done) => setTimeout(done, 10));
    return said.slice(0, count);
  };
  return { next, stop: async () => { controller.abort(); await pump; } };
}

test('a live server says whether the page changed, so a change to the model alone keeps open pages and their state', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'prism-live-'));
  const first = enc('holo one');
  const served = await serve(appWith('one'), { holo: first, shell: { base: 'http://127.0.0.1:9/', dir: join(dir, 'shell') }, live: true });
  const events = await listen(served.url);
  t.after(async () => { await events.stop(); await served.close(); rmSync(dir, { recursive: true, force: true }); });

  assert.deepEqual(await events.next(1), [{ label: kappa(first), page: false }], 'the first event names the holo already open');

  // The model changed, the page did not: pages keep their state.
  const second = enc('holo two');
  assert.deepEqual(served.swap(appWith('one'), second), { label: kappa(second), changed: true, page: false });
  // The page changed: pages reload.
  const third = enc('holo three');
  assert.deepEqual(served.swap(appWith('two'), third), { label: kappa(third), changed: true, page: true });
  // The same holo again: nothing is said.
  assert.deepEqual(served.swap(appWith('two'), third), { label: kappa(third), changed: false, page: false });

  assert.deepEqual(await events.next(3), [
    { label: kappa(first), page: false },
    { label: kappa(second), page: false },
    { label: kappa(third), page: true },
  ]);
  // Each holo is served at its own label, for the holospace's replace() to fetch.
  const fetched = new Uint8Array(await (await fetch(new URL(`/_hologram/blake3/${kappa(second).slice(7)}`, served.url))).arrayBuffer());
  assert.deepEqual(fetched, second);
  // The script pages run hands a model-only change to the holospace's replace() and reloads only for a page change.
  const script = await (await fetch(new URL(LIVE_SCRIPT_PATH, served.url))).text();
  assert.match(script, /said\.page/);
  assert.match(script, /holospace\.replace/);
});
