/**
 * Seals a page as the holo a build writes (DK-53). A change to the page alone leaves the model, its snapshot, the
 * kernel's verdict and the guest's agreement with the model as they were, so the editor takes each of them once,
 * as `build` does (engine.mjs, buildModelApp), and then writes the holo of each new page with the same function the
 * build calls (build-core.mjs, holoFromSnapshot). The address of a sealed version is therefore the address `build`
 * writes for the same files; test/on-screen-edit.test.mjs holds the two to the same bytes.
 *
 * The model is taken from disk when the sealer opens. When the model's sources change after that, `seal` says so
 * and seals nothing: a rule change is proved again by a build, not by the editor.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isSourcePath } from '../archive.mjs';
import { PrismCodeError } from '../errors.mjs';
import { holoFromSnapshot } from '../journey/build-core.mjs';
import { projectFiles } from '../journey/lexlean-wasm.mjs';
import { sourceDigest } from '../journey/project.mjs';

/**
 * The guest agreements a build kept (engine.mjs, agreementStore), read and never written: a seal reuses a full
 * agreement the build reached, and keeps one it reaches itself in memory.
 */
function agreementsOf(dir) {
  const kept = new Map();
  try {
    const all = JSON.parse(readFileSync(join(dir, '.prism', 'cache', 'guest-agreement.json'), 'utf8'));
    for (const [key, v] of Object.entries(all ?? {})) if (v && Number.isSafeInteger(v.total) && v.total > 0 && v.agreed === v.total) kept.set(key, { total: v.total, agreed: v.agreed });
  } catch {
    // None kept yet: the first seal compares the guest with the model, as a first build does.
  }
  return { get: (key) => kept.get(key) ?? null, set: (key, value) => kept.set(key, value) };
}

/**
 * A sealer for the model root `dir`. `inputs` replaces what is taken from disk, for a test: `{ snapshot,
 * snapshotBytes, proof, sources, evaluator }`. Resolves `{ ready, seal(files), proved, stale() }`; `ready` resolves
 * once the model is taken (or rejects with why it cannot be), and `seal(files)`, the page as a Map of paths relative
 * to `view/`, resolves `{ address, bytes, ms }` or `{ stale: true }` when the model changed since.
 */
export function createSealer(dir, { inputs = null, env = process.env } = {}) {
  let taken = null;
  const digest = existsSync(join(dir, 'lexlean.toml')) ? sourceDigest(dir) : null;
  const ready = (async () => {
    if (inputs) {
      taken = { ...inputs, agreement: inputs.agreement ?? agreementsOf(dir) };
      return taken;
    }
    const { wasmSnapshot } = await import('../journey/lexlean-wasm.mjs');
    const { kernelRecord } = await import('../journey/prove-core.mjs');
    const { openModelKernel, proofsHere } = await import('../journey/model-prove.mjs');
    const { EVALUATOR_GUEST } = await import('../journey/model-guest.mjs');
    const snap = await wasmSnapshot(dir, { env });
    if (!snap.ok) throw new PrismCodeError('edit.model', 'LexLean refused the model, so a page cannot be sealed until it checks');
    const record = await kernelRecord(snap.snapshot, await openModelKernel({ env }), { proofs: proofsHere({ env }) });
    const proof = record.kernel && record.library && !record.refusal ? record : null;
    const sources = [...projectFiles(dir)].map(([path, bytes]) => ({ path: path.slice(1), bytes })).filter((file) => isSourcePath(file.path));
    const evaluator = readFileSync(new URL(`../journey/${EVALUATOR_GUEST.file}`, import.meta.url));
    taken = { snapshot: snap.snapshot, snapshotBytes: snap.bytes, proof, sources, evaluator, agreement: agreementsOf(dir) };
    return taken;
  })();
  ready.catch(() => {});
  return {
    ready,
    /** The kernel's verdict the sealer took: how many theorems it proved, of how many. Null until ready. */
    proved: () => (taken?.proof ? { proved: taken.proof.theorems.filter((t) => t.status === 'proved').length, total: taken.proof.theorems.length } : null),
    stale: () => digest !== null && sourceDigest(dir) !== digest,
    async seal(files) {
      const t = await ready;
      if (digest !== null && sourceDigest(dir) !== digest) return { stale: true };
      const started = performance.now();
      const page = new Map([...files].map(([path, bytes]) => [`/view/${path}`, bytes]));
      const made = await holoFromSnapshot(t.snapshot, { evaluator: t.evaluator, snapshotBytes: t.snapshotBytes, sources: t.sources, proof: t.proof, page, agreement: t.agreement });
      if (!made.ok) return { refused: true, code: made.code ?? null, message: made.message };
      return { address: made.built.label, bytes: made.built.bytes, ms: Math.round(performance.now() - started), page: made.built.page };
    },
  };
}
