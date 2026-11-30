// The link a build gives to the app's own holospace (src/holospace-link.mjs), and how the report shows it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HOLOSPACE_PAGE, HOLOSPACE_RELEASE_CID, holospaceLink, holospaceOf, holospaceRelease } from '../src/holospace-link.mjs';
import { formatReport } from '../src/model-cli.mjs';
import { VERSION } from '../src/version.mjs';

const label = `blake3:${'0123456789abcdef'.repeat(4)}`;

test('the link names the app by its κ-label on the published Holospace page, and nothing else', () => {
  // The pinned release, as the Foundation's site serves it from IPFS.
  assert.equal(HOLOSPACE_PAGE, 'https://uor.foundation/prism/holospace/space.html');
  assert.ok(!/github/.test(HOLOSPACE_PAGE));
  assert.equal(holospaceLink(label), `${HOLOSPACE_PAGE}#app=${label}`);
  const url = new URL(holospaceLink(label));
  assert.equal(url.protocol, 'https:');
  assert.equal(url.search, '');
  assert.deepEqual([...new URLSearchParams(url.hash.slice(1)).keys()], ['app']);
});

test('no link for anything that is not a BLAKE3 κ-label', () => {
  for (const address of [undefined, null, '', 'sha256:' + 'a'.repeat(64), 'blake3:' + 'A'.repeat(64), 'blake3:' + 'a'.repeat(63), `${label}&holo=https://example.com/x.holo`]) {
    assert.equal(holospaceLink(address), null, String(address));
  }
});

test('the report member names the file the page asks for, and only for a holo', () => {
  assert.deepEqual(holospaceOf(label, 'app/.prism/build/demo.holo'), { run: `npx prism-code@${VERSION} run`, link: `${HOLOSPACE_PAGE}#app=${label}`, choose: 'app/.prism/build/demo.holo' });
  assert.equal(holospaceOf(label, 'app/.prism/build/rule-app.json'), null);
  assert.equal(holospaceOf('sha256:' + 'a'.repeat(64), 'demo.holo'), null);
});

test('a person reading the build report is told where the app runs', () => {
  const text = formatReport({ ok: true, command: 'build', durationMs: 1, diagnostics: [], summary: { artifact: 'app/.prism/build/demo.holo', address: label, vectorsPassed: 9, vectorsTotal: 9, holospace: holospaceOf(label, 'app/.prism/build/demo.holo') } });
  // The one command first: it opens the app in its own holospace here, with nothing to choose (stress test, 2026-11-25).
  assert.match(text, new RegExp(`  holospace  npx prism-code@${VERSION.replace(/[.]/g, '\\.')} run: builds when the model changed, then opens the app in its own holospace on this machine\\n {13}or open ${HOLOSPACE_PAGE.replace(/[.]/g, '\\.')}#app=${label}\\n`));
  assert.match(text, /\n {13}and choose app\/\.prism\/build\/demo\.holo: the app runs there, in its own holospace, in your browser\n/);
  assert.doesNotMatch(formatReport({ ok: true, command: 'build', durationMs: 1, diagnostics: [], summary: { artifact: 'x.json' } }), /holospace/);
});

test('the pinned holospace release is the CID the link names, and pins every file its precache lists by BLAKE3', async () => {
  const pin = await holospaceRelease();
  assert.equal(pin.schema, 'prism-code/holospace-release-pin/1');
  assert.equal(pin.cid, HOLOSPACE_RELEASE_CID);
  assert.match(pin.commit, /^[0-9a-f]{40}$/);
  const paths = new Set(pin.files.map((f) => f.path));
  for (const f of pin.files) {
    assert.match(f.blake3, /^blake3:[0-9a-f]{64}$/, f.path);
    assert.ok(Number.isInteger(f.bytes) && f.bytes >= 0, f.path);
    assert.ok(!f.path.split('/').includes('..') && !f.path.startsWith('/'), f.path);
  }
  for (const needed of ['space.html', 'precache.json', 'index.html', 'kernels/kernel.json']) assert.ok(paths.has(needed), needed);
});
