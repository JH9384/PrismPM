// The step of a build that runs the app's guest, in a worker of its own that lives for one build.
//
// Making a holo compares the evaluator guest with the model on every request its examples make, and reads the holo
// back through each acceptance vector: each run is a fresh WebAssembly instance, hundreds per build, and an instance's
// memory is reserved until a collector frees it. Where a browser keeps the IDE in the holospace page's own process,
// those reservations can leave the page none for its own instances. model-prove-worker.mjs, which keeps Lean's kernel
// open between builds, starts this worker for the step and ends it after: every instance ends with it, and the kernel
// is never opened again for it.
//
// Message in:  { snapshot, options } as makeHolo (build-core.mjs) takes them.
// Message out: what makeHolo resolves, the holo's bytes transferred; or { error } when it throws.
import { makeHolo } from './prism-code/journey/build-core.mjs';

onmessage = async ({ data }) => {
  try {
    const result = await makeHolo(data.snapshot, data.options);
    postMessage(result, result.made?.built?.bytes ? [result.made.built.bytes.buffer] : []);
  } catch (error) {
    postMessage({ error: { code: error?.code ?? null, message: String(error?.message ?? error) } });
  }
};
