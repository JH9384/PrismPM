/**
 * Writes `tests/data/holo-app-identity.json`: application-identity vectors (ADR-019 §1) that both
 * `applicationIdentity` in `src/archive.mjs` and `application_identity` in `crates/prismpm/src/holo/archive.rs`
 * are held to. Each group is one application in several containers. Where the group has a legacy v4 twin, its
 * κ is read straight from that twin's AppManifest section, not derived, so a derivation that agrees is checked
 * against bytes it did not write. A member with `upgrade` is the named holo re-emitted in that format first.
 *
 *   node scripts/holo-app-identity-vectors.mjs           write the file
 *   node scripts/holo-app-identity-vectors.mjs --check   fail if the file is not what this script writes
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { applicationIdentity, parseArchive } from '../src/archive.mjs';
import { kappa } from '../src/blake3.mjs';

const repo = (path) => new URL(`../../../../${path}`, import.meta.url);
const target = repo('tests/data/holo-app-identity.json');

/** The κ of a v4 holo's AppManifest section, read from its bytes. */
const manifestKappa = (path) => {
  const parsed = parseArchive(readFileSync(repo(path)));
  if (parsed.format >= 5) throw new Error(`${path} is not a legacy v4 holo`);
  return kappa(parsed.sections[parsed.manifest.section].body);
};

const groups = [
  {
    name: 'Calculator',
    source: 'the AppManifest section of the v4 twin',
    application_kappa: manifestKappa('sdk/npm/conformance/corpus/Calculator.holo'),
    members: [
      { holo: 'sdk/npm/conformance/corpus/Calculator.holo' },
      { holo: 'sdk/npm/conformance/corpus/Calculator.v5.holo' },
      { holo: 'sdk/npm/conformance/corpus/Calculator.v6.holo' },
    ],
  },
  {
    name: 'PaymentApproval',
    source: 'the AppManifest section of the v4 twin',
    application_kappa: manifestKappa('sdk/npm/prism-code/fixtures/PaymentApproval.holo'),
    members: [
      { holo: 'sdk/npm/prism-code/fixtures/PaymentApproval.holo' },
      { holo: 'sdk/npm/prism-code/fixtures/PaymentApproval.v5.holo' },
      { holo: 'sdk/npm/prism-code/fixtures/PaymentApproval.v5.holo', upgrade: 'v6' },
    ],
  },
  {
    name: 'evaluator proof record',
    source: 'derived by applicationIdentity: no v4 twin exists, so Rust is held to JavaScript',
    application_kappa: applicationIdentity(readFileSync(repo('crates/prismpm/testdata/evaluator-proof-record.v6.holo'))).kappa,
    members: [{ holo: 'crates/prismpm/testdata/evaluator-proof-record.v6.holo' }],
  },
];

const document = {
  schema: 'prismpm/holo-app-identity-vectors/1',
  note: 'An application is named by the κ of its canonical AppManifest realization in every container (ADR-019 §1). Written by sdk/npm/prism-code/scripts/holo-app-identity-vectors.mjs.',
  groups,
};
const text = `${JSON.stringify(document, null, 1)}\n`;

if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8').replace(/\r\n/g, '\n') !== text) {
    console.error('tests/data/holo-app-identity.json is not what this script writes. Run: node scripts/holo-app-identity-vectors.mjs');
    process.exit(1);
  }
} else {
  writeFileSync(target, text);
  console.log(`wrote ${groups.length} groups`);
}
