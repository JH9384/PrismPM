// ADR-019 step 2: a holo v5 or v6 is re-emitted as canonical v4, keeping every content object and its application κ.
// `crates/prismpm/src/holo/archive_tests.rs` holds the Rust upgrade to the same bytes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  applicationIdentity,
  canonicalJson,
  encodeArchive,
  HOLO_MANIFEST_EXTENSION,
  KIND,
  MODEL_EXTENSION,
  parseArchive,
  resolveArchive,
  upgradeToV4,
} from '../src/archive.mjs';
import { stripAttestations } from '../src/attestations.mjs';
import { readObjects, writeObjects, labelOf } from '../src/uorc.mjs';
import { kappa } from '../src/blake3.mjs';

const root = new URL('../../../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root));
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const twins = [
  ['Calculator v6', 'sdk/npm/conformance/corpus/Calculator.v6.holo'],
  ['Calculator v5', 'sdk/npm/conformance/corpus/Calculator.v5.holo'],
  ['PaymentApproval v5', 'sdk/npm/prism-code/fixtures/PaymentApproval.v5.holo'],
  ['the evaluator proof record, with its snapshot and sources', 'crates/prismpm/testdata/evaluator-proof-record.v6.holo'],
];

/** Every content object by the blake3 κ of its bytes, whatever label its container gives it. */
const labelsOf = (parsed) => parsed.blobs.map((blob) => kappa(blob.content)).sort();

for (const [name, path] of twins) {
  test(`${name} is re-emitted as canonical v4 with the same application and objects`, () => {
    const before = stripAttestations(read(path));
    const v4 = upgradeToV4(before);
    assert.deepEqual(upgradeToV4(before), v4, 'two runs are byte-identical');
    const parsed = parseArchive(v4);
    const resolved = resolveArchive(parsed);
    assert.equal(resolved.identities.verified, true, resolved.problem ?? '');
    assert.equal(resolved.identities.applicationKappa, applicationIdentity(before).kappa);
    assert.equal(applicationIdentity(v4).kappa, applicationIdentity(before).kappa);
    assert.deepEqual(labelsOf(parsed), labelsOf(parseArchive(before)), 'every content object keeps its κ');

    // ADR-016 §2.5: the AppManifest first, then kinds ascending; extensions by key; blobs by κ; flags 0.
    assert.equal(parsed.flags, 0);
    const kinds = parsed.sections.map((s) => s.kind);
    assert.equal(kinds[0], KIND.APP_MANIFEST);
    assert.deepEqual(kinds.slice(1), [...kinds.slice(1)].sort((a, b) => a - b));
    const keys = parsed.extensions.map((e) => e.name);
    assert.deepEqual(keys, [...keys].sort());
    assert.ok(keys.includes(HOLO_MANIFEST_EXTENSION));
    const blobLabels = parsed.blobs.map((b) => b.label);
    assert.deepEqual(blobLabels, [...blobLabels].sort());
  });
}

test('a holo v5 and its v6 twin give the same canonical v4 bytes', () => {
  assert.deepEqual(upgradeToV4(read('sdk/npm/conformance/corpus/Calculator.v5.holo')), upgradeToV4(read('sdk/npm/conformance/corpus/Calculator.v6.holo')));
});

/** Calculator's canonical v4 with one extension's payload replaced by `edit` of its text, re-encoded. */
function withExtension(name, edit) {
  const parsed = parseArchive(upgradeToV4(read('sdk/npm/conformance/corpus/Calculator.v6.holo')));
  const sections = parsed.sections.map(({ kind, body }, index) => {
    const extension = parsed.extensions.find((e) => e.section === index);
    if (!extension || extension.name !== name) return { kind, body };
    const key = encoder.encode(name);
    const payload = encoder.encode(edit(extension.text));
    const out = new Uint8Array(2 + key.length + payload.length);
    out[0] = key.length & 0xff;
    out[1] = key.length >> 8;
    out.set(key, 2);
    out.set(payload, 2 + key.length);
    return { kind, body: out };
  });
  return encodeArchive(sections);
}

const refused = (bytes, pattern) => {
  const resolved = resolveArchive(parseArchive(bytes));
  assert.equal(resolved.identities.verified, false);
  assert.match(resolved.problem ?? '', pattern);
};

test('an embedded manifest that disagrees with the holo leaves it unverified, and says why', () => {
  const json = (edit) => (text) => canonicalJson(edit(JSON.parse(text)));
  refused(withExtension(HOLO_MANIFEST_EXTENSION, json((m) => ({ ...m, requires: `blake3:${'0'.repeat(64)}` }))), /derived from the embedded manifest is not the AppManifest section/);
  refused(withExtension(HOLO_MANIFEST_EXTENSION, json((m) => ({ ...m, objects: m.objects.slice(1) }))), /lists \d+ objects; the holo holds \d+/);
  refused(withExtension(HOLO_MANIFEST_EXTENSION, (text) => `${text} `), /not canonical JSON/);
  refused(withExtension(MODEL_EXTENSION, json((p) => ({ ...p, application_kappa: `blake3:${'0'.repeat(64)}` }))), /application_kappa is not the AppManifest's κ/);
});

test('a session-world guest has no AppManifest form yet, so it stays v6', () => {
  const objects = readObjects(read('sdk/npm/conformance/corpus/Calculator.v6.holo')).map((bytes) => bytes.slice());
  const manifest = JSON.parse(decoder.decode(objects[0]));
  manifest.layers[0].contract = 'hologram:guest/core-wasm@2';
  manifest.layers[0].entry = 'holo_step';
  objects[0] = encoder.encode(canonicalJson(manifest));
  const provenance = JSON.parse(decoder.decode(objects[2]));
  objects[2] = encoder.encode(canonicalJson({ ...provenance, application_kappa: labelOf(6, objects[0]) }));
  assert.throws(() => upgradeToV4(writeObjects(objects, 6)), (error) => error.code === 'archive.identity');
});

test('a signed holo is not upgraded: its statements name the old container', () => {
  assert.throws(() => upgradeToV4(read('crates/prismpm/testdata/evaluator-proof-record.v6.holo')), (error) => error.code === 'attestation.format');
});

test('a legacy v4 holo reads as before: no embedded manifest, its provenance names the application', () => {
  const bytes = read('sdk/npm/conformance/corpus/Calculator.holo');
  const resolved = resolveArchive(parseArchive(bytes));
  assert.equal(resolved.identities.verified, true);
  assert.equal(resolved.manifest, undefined);
  assert.equal(resolved.identities.applicationKappa, applicationIdentity(bytes).kappa);
  assert.throws(() => upgradeToV4(bytes), (error) => error.code === 'archive.version');
});

test('the upgrade vectors are what their script writes, and JavaScript writes each one', async () => {
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/holo-v4-upgrade-vectors.mjs', import.meta.url)), '--check']);
  const vectors = JSON.parse(readFileSync(new URL('tests/data/holo-v4-upgrade.json', root), 'utf8'));
  assert.equal(vectors.cases.length, 4);
  for (const entry of vectors.cases) {
    const source = entry.strip ? stripAttestations(read(entry.holo)) : read(entry.holo);
    const v4 = upgradeToV4(source);
    assert.equal(kappa(v4), entry.v4_kappa, entry.name);
    assert.equal(applicationIdentity(v4).kappa, entry.application_kappa, entry.name);
  }
});

test('a canonical v4 holo is signed in key order, reads back, and strips to the unsigned bytes', async () => {
  const { appendAttestations, attestationSection, readAttestations } = await import('../src/attestations.mjs');
  const signedV6 = read('crates/prismpm/testdata/evaluator-proof-record.v6.holo');
  const lines = decoder.decode(attestationSection(parseArchive(signedV6)).payload).split('\n').filter(Boolean);
  const v4 = upgradeToV4(stripAttestations(signedV6));
  const signed = appendAttestations(v4, lines);
  const parsed = parseArchive(signed);
  const keys = parsed.extensions.map((e) => e.name);
  assert.deepEqual(keys, [...keys].sort(), 'the attestation sits in key order, not last (ADR-016 §4.2)');
  assert.ok(parsed.sections.at(-1).kind === KIND.CONTENT_BLOB);
  assert.equal(resolveArchive(parsed).identities.verified, true);
  assert.equal(readAttestations(signed).length, lines.length);
  assert.deepEqual(stripAttestations(signed), v4);
  assert.throws(() => appendAttestations(signed, lines), (error) => error.code === 'attestation.duplicate');
});

test('a legacy v4 holo stays read-only: signing it is refused, not rewritten as v5', async () => {
  const { appendAttestations } = await import('../src/attestations.mjs');
  assert.throws(() => appendAttestations(read('sdk/npm/conformance/corpus/Calculator.holo'), ['{}']), (error) => error.code === 'attestation.format');
});

test('a canonical v4 holo whose rows are out of canonical order is not verified', () => {
  const parsed = parseArchive(upgradeToV4(read('sdk/npm/conformance/corpus/Calculator.v6.holo')));
  const rows = parsed.sections.map(({ kind, body }) => ({ kind, body }));
  const swapped = [...rows.slice(0, -2), rows.at(-1), rows.at(-2)];
  refused(encodeArchive(swapped), /not in canonical order/);
});
