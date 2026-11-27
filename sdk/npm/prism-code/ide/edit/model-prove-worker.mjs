// Lean's kernel, in a worker, judging a model's own theorems after an edit.
//
// A rule table's guarantees are judged by prove-worker.mjs. This is for a model that states theorems of its own,
// such as the decision and stateful starters. It is the package's prover and nothing of its own: prove-core.mjs opens
// the model kernel from its three files, each admitted by its BLAKE3 label (toolchain.mjs), and `kernelProver` puts
// the model to it, the same functions the package's own build runs. A theorem is proved only when this kernel accepted a proof
// of it, within the axioms it declares: in this run, or in an earlier run in this browser of the very same declaration.
//
// It is started only when a page meets a model that is not a rule table: the kernel's base library is 20 MB, and a
// page that never needs it never fetches it. The kernel is laid back to its just-loaded state before every run, so
// what one edit declared cannot stand in for the next.
//
// Two things are kept in this origin's content-addressed store (kappa-opfs.mjs), as `prism-code` keeps them on disk
// (model-prove.mjs), so no work is done twice:
//   - the kernel with its library loaded, as an image of its memory, found by the labels of the loader, the kernel and
//     the library. The kernel resumes from it instead of reading the library; an image that does not resume to a
//     kernel that answers is set aside and the library read (`openKernel`), so an image only ever saves time.
//   - the kernel's verdict on each theorem, by the Merkle key of its declaration and everything it rests on
//     (`proveSnapshot`). An edit is judged again only where it changed what a theorem says or rests on.
// Judging alone makes no kernel-proof record, a second whole pass of the kernel; a build makes one, from nothing kept.
//
// It also builds: `{ build: true }` runs the package's whole build (build-core.mjs, `buildFromFiles`), the functions
// `prism-code build` runs: LexLean checks the model, this kernel judges its theorems, and the holo is made with nothing
// compiled, from the evaluator guest this package pins. A holo is given only when every theorem was proved, the
// holo reads back verified and every acceptance vector passes through it.
//
// Messages in:  { start: { lexlean: { url, pin: { kappa, encoding } }, kernel: '<address of model-kernel/pins.json>' } }
//               { id, files: { '/path': 'text', ... } }
//               { id, build: true, files }
// Messages out: { ready: true, ms, openMs, resumed, remembered, setAside? } once, or { failed: 'why', reason: 'mismatch' | 'absent' };
//               { id, result: { ok, theorems: [{ theorem, name, status, detail, axioms, remembered, ms }], via, message, judged, remembered }, ms }
//               or { id, error }. `status` is `proved`, `not proved` or `not settled`.
//               For a build: { stage: 'check' | 'prove' | 'build', of: id } as each begins, then
//               { id, built: <the result of buildFromFiles, its theorems as above>, ms }, the holo's bytes transferred.

import { compileAdmitted } from './prism-code/journey/toolchain.mjs';
import { lexleanSnapshot } from './prism-code/journey/lexlean-core.mjs';
import { kernelProver, openKernelFrom } from './prism-code/journey/prove-core.mjs';
import { buildFromFiles } from './prism-code/journey/build-core.mjs';
import { withProofHints } from './prism-code/journey/proof-hints.mjs';
import { EVALUATOR_GUEST, admitEvaluator } from './prism-code/journey/model-guest.mjs';
import { opfsStore } from './prism-code/journey/kappa-opfs.mjs';
import { decodeImage, encodeImage } from './prism-code/journey/kernel-image.mjs';
import { sha256Hex } from './prism-code/sha256.mjs';

const enc = new TextEncoder();
const dec = new TextDecoder();

// What is kept, under a key derived from what it is a function of: the kernel's three files, by their labels.
const KEPT_IMAGE = 'prism/model-kernel-image/1';
const KEPT_VERDICTS = 'prism/model-kernel-verdicts/1';
const keyOf = async (schema, pins) => 'sha256:' + await sha256Hex(enc.encode([schema, pins.loader.kappa, pins.kernel.kappa, pins.library.kappa].join('\n')));
// The whole memory an image stands for, its blocks laid in and zero elsewhere, as `openKernel` takes an image.
const memoryOf = (bytes) => {
  const image = decodeImage(bytes);
  if (!image) return null;
  const memory = new Uint8Array(image.length);
  for (const [index, block] of image.blocks) memory.set(block, index * block.length);
  return memory;
};
async function keptJson(store, key) {
  try { const name = await store.bound(key); const bytes = name ? await store.get(name) : null; return bytes ? JSON.parse(dec.decode(bytes)) : null; } catch { return null; }
}
async function keepBytes(store, key, bytes) {
  try { await store.bind(key, await store.put(bytes)); } catch { /* not kept: the next visit does the work again */ }
}

// The holo-making step of a build, run in a worker that ends after it (model-holo-worker.mjs), so the hundreds of guest
// instances it makes end with that worker and not with this one, which keeps the kernel open. Where workers cannot
// start workers, it runs here, as before.
const makeElsewhere = typeof Worker === 'function'
  ? (snapshot, options) => new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./model-holo-worker.mjs', import.meta.url), { type: 'module' });
    const done = (settle, value) => { worker.terminate(); settle(value); };
    worker.onmessage = ({ data }) => (data.error ? done(reject, Object.assign(new Error(data.error.message), { code: data.error.code })) : done(resolve, data));
    worker.onerror = (event) => { event.preventDefault?.(); done(reject, new Error(`the holo worker failed: ${event.message ?? 'it did not start'}`)); };
    worker.postMessage({ snapshot, options });
  })
  : undefined;

let opened = null;
// The evaluator guest, fetched once and admitted by the label the package pins: bytes that are not it build nothing.
let evaluator = null;
const guest = () => (evaluator ??= (async () => {
  const response = await fetch(new URL(`./prism-code/journey/${EVALUATOR_GUEST.file}`, import.meta.url));
  if (!response.ok) throw new Error(`the evaluator guest is not published beside this page (${response.status})`);
  return admitEvaluator(new Uint8Array(await response.arrayBuffer()));
})());
async function open({ lexlean, kernel }) {
  const started = performance.now();
  // A fresh copy when the network gives one; asked plainly when that request fails, as in a browser working offline.
  const pins = await (await fetch(kernel, { cache: 'no-store' }).catch(() => fetch(kernel))).json();
  // A pin names its file beside the pins; the label it must have is in the pin, never taken from the file.
  const at = (pin) => ({ ...pin, url: new URL(pin.url, kernel).href });
  const admitted = (async () => {
    const response = await fetch(lexlean.url);
    if (!response.ok) throw new Error(`the LexLean executable is not at ${lexlean.url} (${response.status})`);
    return compileAdmitted(response, { label: lexlean.pin.kappa, encoding: lexlean.pin.encoding, what: 'the LexLean executable' });
  })();
  const store = await opfsStore();
  const [imageKey, verdictsKey] = await Promise.all([keyOf(KEPT_IMAGE, pins), keyOf(KEPT_VERDICTS, pins)]);
  const keptImage = store.off ? null : await (async () => { try { const name = await store.bound(imageKey); return name ? await store.get(name) : null; } catch { return null; } })();
  const known = new Map(Object.entries((store.off ? null : await keptJson(store, verdictsKey)) ?? {}));
  let fresh = null;
  const t = performance.now();
  const k = await openKernelFrom({ loader: at(pins.loader), kernel: at(pins.kernel), library: at(pins.library) }, {
    fetch: (url) => fetch(url), resettable: true,
    image: keptImage ? memoryOf(keptImage) : null,
    keepImage: store.off ? null : (memory) => { fresh = memory; },
  });
  const openMs = Math.round(performance.now() - t);
  const { module } = await admitted;
  postMessage({ ready: true, ms: Math.round(performance.now() - started), openMs, resumed: k.resumed === true, remembered: known.size, ...(k.setAside ? { setAside: k.setAside } : {}) });
  // Kept once the kernel is ready, so keeping it never delays the first answer.
  if (fresh) { const image = encodeImage(fresh); fresh = null; keepBytes(store, imageKey, image); }
  const keep = store.off ? null : (verdicts) => keepBytes(store, verdictsKey, enc.encode(JSON.stringify(Object.fromEntries(verdicts))));
  // Judging alone makes no record; a build does, so it has a prover of its own over the same kernel and verdicts.
  return { module, k, prove: kernelProver(k, { known, keep, record: false }), build: kernelProver(k, { known, keep }) };
}

onmessage = async ({ data }) => {
  if (data.start) {
    opened = open(data.start);
    opened.catch((e) => postMessage({ failed: String(e?.message ?? e), reason: /not the pinned|decodes to/.test(String(e?.message)) ? 'mismatch' : 'absent' }));
    return;
  }
  try {
    const { module, k, prove, build } = await opened;
    const started = performance.now();
    const files = new Map(Object.entries(data.files).map(([path, text]) => [path, typeof text === 'string' ? enc.encode(text) : text]));
    if (data.build) {
      k.reset();
      const built = await buildFromFiles({ files, lexlean: module, evaluator: await guest(), prove: build, make: makeElsewhere, onStage: (stage) => postMessage({ stage, of: data.id }) });
      postMessage({ id: data.id, built, ms: Math.round(performance.now() - started) }, built.holo ? [built.holo.bytes.buffer] : []);
      return;
    }
    const taken = await lexleanSnapshot(module, files);
    if (!taken.ok) {
      postMessage({ id: data.id, result: { ok: false, theorems: [], via: null, message: 'LexLean refused the model, so there is nothing to put to the kernel.' }, ms: Math.round(performance.now() - started) });
      return;
    }
    k.reset();
    const result = await prove({ files, snapshot: taken.snapshot, lexlean: module });
    // Where each theorem that is not proved is stated, and what to do about it: the package's own (proof-hints.mjs),
    // the same a build gives, so the editor marks the same line whether it judged or built.
    postMessage({ id: data.id, result: { ok: result.ok, theorems: withProofHints(result.theorems, files), via: result.via, message: result.message, judged: result.judged ?? null, remembered: result.remembered ?? null }, ms: Math.round(performance.now() - started) });
  } catch (e) {
    postMessage({ id: data.id, error: String(e?.message ?? e) });
  }
};
