/**
 * Writes `tests/data/holo-v4-upgrade.json`: canonical v4 upgrade vectors (ADR-019 step 2) that both `upgradeToV4`
 * in `src/archive.mjs` and `upgrade_application_v4` in `crates/prismpm/src/holo/archive.rs` are held to. Each case
 * names a holo v5 or v6 (`strip` when its attestations are removed first), the κ of the canonical v4 holo it upgrades
 * to, so the two writers emit the same bytes, and its application κ, which the upgrade keeps. A case whose holo was
 * signed also names `signed_v4_kappa`: its bundles attached again to the canonical v4 holo, in key order (ADR-016 §4.2).
 *
 *   node scripts/holo-v4-upgrade-vectors.mjs           write the file
 *   node scripts/holo-v4-upgrade-vectors.mjs --check   fail if the file is not what this script writes
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { applicationIdentity, upgradeToV4 } from '../src/archive.mjs';
import { appendAttestations, attestationSection, stripAttestations } from '../src/attestations.mjs';
import { parseArchive } from '../src/archive.mjs';
import { kappa } from '../src/blake3.mjs';

const repo = (path) => new URL(`../../../../${path}`, import.meta.url);
const target = repo('tests/data/holo-v4-upgrade.json');

const inputs = [
  { name: 'Calculator v6', holo: 'sdk/npm/conformance/corpus/Calculator.v6.holo' },
  { name: 'Calculator v5', holo: 'sdk/npm/conformance/corpus/Calculator.v5.holo' },
  { name: 'PaymentApproval v5', holo: 'sdk/npm/prism-code/fixtures/PaymentApproval.v5.holo' },
  { name: 'evaluator proof record, with its snapshot and sources', holo: 'crates/prismpm/testdata/evaluator-proof-record.v6.holo', strip: true },
];

const cases = inputs.map((input) => {
  const read = readFileSync(repo(input.holo));
  const source = input.strip ? stripAttestations(read) : read;
  const v4 = upgradeToV4(source);
  const signed = {};
  if (input.strip) {
    const lines = new TextDecoder().decode(attestationSection(parseArchive(read)).payload).split('\n').filter(Boolean);
    signed.signed_v4_kappa = kappa(appendAttestations(v4, lines));
  }
  return { ...input, v4_kappa: kappa(v4), v4_length: v4.length, application_kappa: applicationIdentity(v4).kappa, ...signed };
});

const document = {
  schema: 'prismpm/holo-v4-upgrade-vectors/1',
  note: 'A holo v5 or v6 re-emitted as canonical v4 (ADR-019 step 2): the same bytes from JavaScript and Rust, and the same application κ. Written by sdk/npm/prism-code/scripts/holo-v4-upgrade-vectors.mjs.',
  cases,
};
const text = `${JSON.stringify(document, null, 1)}\n`;

if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8').replace(/\r\n/g, '\n') !== text) {
    console.error('tests/data/holo-v4-upgrade.json is not what this script writes. Run: node scripts/holo-v4-upgrade-vectors.mjs');
    process.exit(1);
  }
} else {
  writeFileSync(target, text);
  console.log(`wrote ${cases.length} cases`);
}
