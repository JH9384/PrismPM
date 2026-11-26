// ADR-019 §1: an application is named by the κ of its canonical AppManifest realization, in every container.
// `crates/prismpm/src/holo/archive_tests.rs` holds the Rust reader to the same vectors.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { applicationIdentity, canonicalJson, upgradeToV6 } from '../src/archive.mjs';
import { labelOf, readObjects, writeObjects } from '../src/uorc.mjs';

const root = new URL('../../../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root));
const vectors = JSON.parse(readFileSync(new URL('tests/data/holo-app-identity.json', root), 'utf8'));
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const member = ({ holo, upgrade }) => (upgrade === 'v6' ? upgradeToV6(read(holo)) : read(holo));

test('the vector file is what its script writes', () => {
  execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/holo-app-identity-vectors.mjs', import.meta.url)), '--check']);
});

for (const group of vectors.groups) {
  test(`every container of ${group.name} has the one application κ`, () => {
    assert.ok(group.members.length > 0);
    for (const entry of group.members) {
      const { manifest, kappa } = applicationIdentity(member(entry));
      assert.equal(kappa, group.application_kappa, `${entry.holo}${entry.upgrade ? ` upgraded to ${entry.upgrade}` : ''}`);
      assert.equal(manifest.length, 356);
    }
  });
}

/** Calculator v6 with its manifest edited by `edit`, its provenance re-pointed at the new manifest, and resealed. */
function calculatorV6With(edit) {
  const objects = readObjects(read('sdk/npm/conformance/corpus/Calculator.v6.holo')).map((bytes) => bytes.slice());
  const manifest = JSON.parse(decoder.decode(objects[0]));
  edit(manifest);
  objects[0] = encoder.encode(canonicalJson(manifest));
  const provenance = JSON.parse(decoder.decode(objects[2]));
  objects[2] = encoder.encode(canonicalJson({ ...provenance, application_kappa: labelOf(6, objects[0]) }));
  return writeObjects(objects, 6);
}

test('a changed byte leaves a holo with no application identity', () => {
  const bytes = read('sdk/npm/conformance/corpus/Calculator.v6.holo').slice();
  bytes[bytes.length - 40] ^= 1;
  assert.throws(() => applicationIdentity(bytes));
});

test('a manifest whose requires disagrees with the capability object is refused', () => {
  const bytes = calculatorV6With((manifest) => {
    manifest.requires = `blake3:${'0'.repeat(64)}`;
  });
  assert.throws(() => applicationIdentity(bytes), (error) => error.code === 'archive.identity');
});

test('a session-world guest has no AppManifest form yet, and says so', () => {
  const bytes = calculatorV6With((manifest) => {
    manifest.layers[0].contract = 'hologram:guest/core-wasm@2';
    manifest.layers[0].entry = 'holo_step';
  });
  assert.throws(
    () => applicationIdentity(bytes),
    (error) => error.code === 'archive.identity' && /core-wasm@2 guest entered at holo_step has no AppManifest form yet/.test(error.message),
  );
});
