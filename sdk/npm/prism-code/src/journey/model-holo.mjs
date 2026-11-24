/**
 * A text application's holo, built from its model's semantic snapshot with nothing compiled: the evaluator guest
 * with the model's program (model-guest.mjs), the page (text-view.mjs), the model document, and the seal.
 *
 * The result is a holo v6 (ADR-018, `src/uorc.mjs`): the seven objects PrismPM's own build writes, in its order,
 * sealed by BLAKE3 and named by `blake3:` κ-labels, so the address the build reports is the holo's own κ. Two things differ from a holo the SDK image
 * builds, and the provenance object says both: the guest is the evaluator guest and the model's program, not Rust
 * compiled from Lean's export, so there is no Cargo crate and no browser adapter to name; and `builder` names
 * what built it, by the evaluator guest's κ-label. So the provenance is a document of its own,
 * `prismpm/evaluator-provenance/1`, and the source manifest names the two inputs such a build has; each has its
 * schema in @prism-code/spec, and a verifier checks each against it.
 *
 * A build is refused unless the guest answers every one of the model's own acceptance vectors, and every request
 * made from them, as the reference evaluator does (`holo.guest-differs`), and unless the model has vectors at all
 * (`holo.no-vectors`). That is tested, not proved. What Lean proved about the model is a separate question, which
 * this file does not answer or record.
 *
 * It is a pure function of the snapshot and the evaluator guest: the same model gives the same bytes anywhere.
 * It imports nothing of Node, so a browser and a worker run it.
 */
import { EVALUATOR_PROVENANCE_SCHEMA, canonicalJson, isSourcePath, withModelFiles } from '../archive.mjs';

/** The project's manifest, which a build does not carry: it is the project's, not the model's. */
const PROJECT_MANIFEST = 'prism.toml';
import { compileGuest, runGuest } from '../core.mjs';
import { sha256HexSync } from '../sha256.mjs';
import { readObjects, writeObjects } from '../uorc.mjs';
import { withProofRecord } from './proof-record.mjs';
// A holo v6 (ADR-018) names every object, and the file, by BLAKE3: its κ and its label are one string.
import { kappa as label } from '../blake3.mjs';
const kappa = label;
import { ModelEvalRefused, modelProgram } from './model-eval.mjs';
import { EVALUATOR_GUEST, admitEvaluator, encodeProgram, guestAgrees, linkGuest } from './model-guest.mjs';
import { appViewBundle } from './app-view.mjs';

/**
 * The name of one comparison of a guest with its model: the guest's κ-label, the model's semantic id and this
 * builder's revision. A store given to `buildHolo` as `agreement` keeps, under it, only a comparison in which every
 * request agreed.
 */
export const agreementKey = (guest, snapshot) => `${label(guest)} ${snapshot.semantic_id} ${HOLO_BUILDER}`;

/** What built the holo: this path, and its revision. */
export const HOLO_BUILDER = 'prism-code/evaluator-guest/1';
export const TEXT_PROFILE = 'prismpm/text-application/1';
const CORE_CONTRACT = 'hologram:guest/core-wasm@1';
const MODEL_DOCUMENT_SCHEMA = 'prismpm/model-document/2';
const PROVENANCE_SCHEMA = EVALUATOR_PROVENANCE_SCHEMA;
const MANIFEST_SCHEMA = 'prism/holo/6';
/**
 * What projected the model document, as its provenance names it: this builder's projection of the snapshot's
 * `TextApplication` (`modelDocument`), not PrismPM's projector, whose id an SDK build writes in the same member.
 */
export const EMITTER_SEMANTICS_ID = sha256HexSync(new TextEncoder().encode(`${HOLO_BUILDER}/model-document`));

/** The empty capability set, as a holo carries it: Hologram's capability-set realization with nothing granted. */
export const NO_CAPABILITIES_OBJECT = (() => {
  const out = new Uint8Array(104);
  out.set(new TextEncoder().encode('https://hologram.foundation/realization/capability-set'));
  out[59] = 0x29;
  return out;
})();

const refuse = (code, message) => { throw new ModelEvalRefused(code, message); };
const enc = new TextEncoder();
const snake = (name) => name.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const whole = (n, what) => (n <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : refuse('holo.model', `${what} is too large`));
const EMPTY = Object.freeze({
  architecture: ['component_kinds', 'components', 'concerns', 'edge_kinds', 'edges', 'model_kinds', 'stakeholders', 'viewpoints', 'views'],
  quality: ['characteristics', 'measures', 'requirements', 'subcharacteristics'],
  security: ['activities', 'assets', 'controls', 'impacts', 'likelihoods', 'measurements', 'risks', 'threats'],
});

/**
 * The model document of a text application: its `TextApplication` record as the SDK's own document names it.
 * A model that states architecture, quality or security facets is refused: this builder does not carry them yet.
 */
export function modelDocument(snapshot, application, { snapshotId = null } = {}) {
  if (snapshot.modules.some((m) => (m.linked_ir?.blocks ?? []).length > 0)) refuse('holo.facets', 'the model states blocks beside its definitions, which this builder does not carry yet');
  const doc = {};
  for (const [name, value] of Object.entries(application)) {
    if (name === 'acceptanceVectors') doc.acceptance_vectors = value.map((v) => ({ request: [...v.request], response: [...v.response] }));
    else if (name === 'view') doc.view = Object.fromEntries(Object.entries(value).map(([k, v]) => [snake(k), v]));
    else doc[snake(name)] = typeof value === 'bigint' ? whole(value, name) : value;
  }
  const empty = (keys) => Object.fromEntries(keys.map((k) => [k, []]));
  return {
    application: doc,
    architecture: empty(EMPTY.architecture),
    provenance: { compiler_semantics_id: snapshot.compiler_semantics_id, emitter_semantics_id: EMITTER_SEMANTICS_ID, facet_packages: [], semantic_id: snapshot.semantic_id, ...(snapshotId ? { snapshot_id: snapshotId } : {}), source_id: snapshot.source_id },
    quality: empty(EMPTY.quality),
    schema: MODEL_DOCUMENT_SCHEMA,
    security: empty(EMPTY.security),
    standards_profile: [],
  };
}

/**
 * Build the holo. `evaluator` is the evaluator guest's bytes, admitted only when they are the pinned ones.
 *
 * `snapshotBytes`, LexLean's exact output, is carried as the holo's snapshot object and named in its records.
 * `sources`, `[{ path, bytes }]`, are the files LexLean read; those that decide the model are carried as the
 * sources object, and none is carried when the list is empty or absent. `proof` is Lean's kernel's verdict on every
 * theorem of the snapshot, as `kernelRecord` resolves it (prove-core.mjs); it is written as the holo's unsigned
 * kernel-proof statement, which needs the snapshot it names. Each of the three is optional (ADR-018): a holo
 * without one says so in its manifest's rows, and a reader reports what is absent.
 *
 * `agreement`, `{ get(key), set(key, { total, agreed }) }`, keeps the comparison of the guest with the model between
 * builds (`agreementKey`); `get` answers `{ total, agreed }` or null.
 *
 * `page`, the project's files (paths relative to the model root), gives the holo the app's own page when they hold
 * `view/index.html` (app-view.mjs); without one the holo carries the generated text page.
 *
 * Returns `{ bytes, label, kappa, name, semanticId, guest, vectors, compared, objects, carries, page }`, `page` being
 * `authored` or `generated`. `label` is the
 * holo's address, the UOR κ-label of its bytes (BLAKE3). `kappa` is the identity the holo v5 format gives itself and its
 * members, which is SHA-256 (ADR-017); it is kept because every reader of a holo checks it. `carries` is
 * `{ snapshot, sources, proof }`, each whether the holo holds it.
 */
export async function buildHolo(snapshot, { evaluator, snapshotBytes = null, sources = null, proof = null, page = null, agreement = null } = {}) {
  const program = modelProgram(snapshot);
  const app = program.application;
  if (app.profile !== TEXT_PROFILE) refuse('holo.profile', `the model's profile is ${JSON.stringify(app.profile)}, and this builder builds ${TEXT_PROFILE}`);
  if (app.coreContract !== CORE_CONTRACT) refuse('holo.profile', `the model's guest contract is ${JSON.stringify(app.coreContract)}, and the evaluator guest is ${CORE_CONTRACT}`);
  if (app.capabilitiesEmpty !== true) refuse('holo.capabilities', 'the model asks for capabilities, and this builder builds an app that has none');
  if (app.acceptanceVectors.length === 0) refuse('holo.no-vectors', 'the model has no acceptance vectors, so nothing shows the built app answers as the model does');

  // The reference evaluator first: a model whose own examples it does not answer is not built.
  const reference = program.acceptance();
  if (reference.failed.length) refuse('holo.vectors', `${reference.failed.length} of ${reference.total} acceptance vectors are not what the model's own rules answer`);

  const guest = linkGuest(admitEvaluator(evaluator), encodeProgram(snapshot).bytes);
  const module = await compileGuest(guest);
  // Comparing the guest with the model is a function of the guest's bytes and the model alone, and the slowest step
  // of a build; an agreement already reached for the same pair is reused, so a change to the page alone does not
  // compare them again. Only a full agreement is ever kept.
  const key = agreementKey(guest, snapshot);
  const stored = agreement?.get(key) ?? null;
  const earlier = stored && Number.isSafeInteger(stored.total) && stored.total > 0 && stored.agreed === stored.total ? stored : null;
  const compared = earlier ? { total: earlier.total, agreed: earlier.agreed, differ: [], reused: true } : await guestAgrees(snapshot, (request) => runGuest(module, request));
  if (compared.differ.length) refuse('holo.guest-differs', `the guest answers ${compared.differ.length} of ${compared.total} requests otherwise than the model does`);
  if (!earlier && agreement) agreement.set(key, { total: compared.total, agreed: compared.agreed });

  // The app's own page when the project holds one (app-view.mjs), else the text page its view's labels give.
  const { bytes: view, kind: pageKind, design } = appViewBundle(app.view, { requestMaximum: whole(app.requestMaximum, 'requestMaximum'), responseMaximum: whole(app.responseMaximum, 'responseMaximum') }, page);
  const snapshotId = snapshotBytes ? sha256HexSync(new Uint8Array(snapshotBytes)) : null;
  const model = enc.encode(canonicalJson(modelDocument(snapshot, app, { snapshotId })));
  const modelId = sha256HexSync(model);
  const source = enc.encode(canonicalJson({
    // The snapshot's row is added with its object, after this one, where the schema has it (`withModelFiles`).
    files: [{ kind: 'model-document', sha256: modelId }],
    semantic_id: snapshot.semantic_id,
    source_id: snapshot.source_id,
    version: 4,
  }));
  const capabilities = NO_CAPABILITIES_OBJECT;
  const row = (role, bytes) => ({ kappa: kappa(bytes), length: bytes.length, role });
  const manifest = enc.encode(canonicalJson({
    layers: [
      { contract: CORE_CONTRACT, entry: 'holo_run', kappa: kappa(guest), kind: 'wasm' },
      { entry: 'index.html', kappa: kappa(view), kind: 'view', surface: 'portable' },
    ],
    name: app.name,
    objects: [row('source-manifest', source), row('capabilities', capabilities), row('guest', guest), row('view', view), row('model', model)],
    requires: kappa(capabilities),
    schema: MANIFEST_SCHEMA,
  }));
  const provenance = enc.encode(canonicalJson({
    application_kappa: kappa(manifest),
    builder: { evaluator_guest: EVALUATOR_GUEST.kappa, guest: label(guest), model: label(model), name: HOLO_BUILDER, ...(snapshotBytes ? { snapshot: label(new Uint8Array(snapshotBytes)) } : {}), view: label(view), vectors: { compared: compared.total, replayed: reference.total } },
    cargo_name: app.cargoName,
    cargo_version: app.cargoVersion,
    compiler_semantics_id: snapshot.compiler_semantics_id,
    core_wasm_contract: CORE_CONTRACT,
    guest_content_kappa: kappa(guest),
    model_content_kappa: kappa(model),
    model_id: modelId,
    schema: PROVENANCE_SCHEMA,
    semantic_id: snapshot.semantic_id,
    source_id: snapshot.source_id,
    view_binding: { tag: 'present', view_content_kappa: kappa(view) },
  }));
  // The seven objects every holo holds; then what this one carries of its model, and the record of its proof.
  // What is carried is what LexLean read to write the snapshot, and so what `relex` reads again. prism.toml is not:
  // it names the project and its tools' settings, the folder it was started in among them, and LexLean never opens
  // it. Carried, it made one model three addresses, in Node, in CI and in a page. A reader still accepts a holo that
  // carries one (`isSourcePath`), so a holo built before this verifies as it did.
  const kept = (sources ?? []).filter((file) => isSourcePath(file.path) && file.path !== PROJECT_MANIFEST);
  const carries = { snapshot: snapshotBytes !== null, sources: kept.length > 0, proof: proof !== null && snapshotBytes !== null };
  let bytes = writeObjects([manifest, source, provenance, capabilities, guest, view, model], 6);
  if (carries.snapshot || carries.sources) bytes = withModelFiles(bytes, { ...(carries.snapshot ? { snapshot: new Uint8Array(snapshotBytes) } : {}), ...(carries.sources ? { sources: kept } : {}) });
  if (carries.proof) bytes = withProofRecord(bytes, proof);
  return { bytes, label: label(bytes), kappa: kappa(bytes), name: app.name, semanticId: snapshot.semantic_id, guest, vectors: { total: reference.total, passed: reference.passed }, compared: { total: compared.total, agreed: compared.agreed, reused: compared.reused === true }, objects: readObjects(bytes).map((o) => o.length), carries, page: pageKind, design: design ?? null };
}
