/**
 * Lean's kernel on a thread of its own, with a stack large enough for what it evaluates. The kernel is WebAssembly,
 * and its recursion runs on the stack of the thread that calls it: a `decide` over a few hundred bytes of a
 * structurally recursive definition (CRC-32 over 256 bytes) needs more than Node's main thread has, and traps with
 * "Maximum call stack size exceeded". On a worker thread the stack is what `stackSizeMb` asks for.
 *
 * The caller's side is synchronous, as `openKernel`'s `check` is: the request is posted to the thread, and the
 * caller waits on a shared word until the answer is written beside it. Node only: a page's workers have the
 * browser's stack.
 */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { loadLibrary } from '../vendor/kernel-path/emit.mjs';

/** The stack the kernel's thread runs on, in MiB: CRC-32 over 400 bytes needs about 4. */
export const KERNEL_STACK_MB = 256;
/** The most bytes one answer of the kernel may take: its axioms by theorem and the last of its output. */
const ANSWER_BYTES = 64 * 1024 * 1024;

/**
 * Open the kernel on its own thread. `loader` is the path of the kernel's admitted loader module, `wasm` and
 * `baseText` its bytes and library, `image` and `keepImage` as `openKernel` takes them. Resolves what `openKernel`
 * does, without `reset` and `memory`: `{ library, baseText, check, resettable: false, resumed, labels?, setAside?, close }`.
 */
export async function openKernelThread({ loader, wasm, baseText, image = null, keepImage = null, labels = null, stackSizeMb = KERNEL_STACK_MB }) {
  const control = new Int32Array(new SharedArrayBuffer(8));
  const answer = new Uint8Array(new SharedArrayBuffer(ANSWER_BYTES));
  const worker = new Worker(new URL(import.meta.url), {
    workerData: { loader, wasm, baseText, image, labels, control, answer, keep: !!keepImage },
    resourceLimits: { stackSizeMb },
    // The thread runs this module, never the parent's entry flags (`--input-type` with `-e` refuses a module file).
    execArgv: [],
  });
  const opened = await new Promise((resolve, reject) => {
    worker.on('message', (m) => {
      if (m.image && keepImage) keepImage(m.image);
      else if (m.ready) resolve(m);
      else if (m.error) reject(new Error(m.error));
    });
    worker.once('error', reject);
  });
  worker.unref();
  const check = (text) => {
    Atomics.store(control, 0, 0);
    worker.postMessage({ text });
    Atomics.wait(control, 0, 0);
    const length = control[1];
    if (length < 0) return { exit: 3, axioms: {}, output: 'the kernel\'s answer does not fit the thread\'s answer buffer' };
    return JSON.parse(new TextDecoder().decode(answer.slice(0, length)));
  };
  return {
    library: loadLibrary(baseText), baseText, check, resettable: false, resumed: opened.resumed,
    ...(labels ? { labels } : {}), ...(opened.setAside ? { setAside: opened.setAside } : {}),
    close: () => worker.terminate(),
  };
}

if (!isMainThread && workerData?.control) {
  const { loader, wasm, baseText, image, labels, control, answer, keep } = workerData;
  const enc = new TextEncoder();
  try {
    const { openKernel } = await import('./prove-core.mjs');
    const { pathToFileURL } = await import('node:url');
    const factory = (await import(pathToFileURL(loader).href)).default;
    let k = await openKernel({ factory, wasm, baseText, image, labels, keepImage: keep ? (bytes) => parentPort.postMessage({ image: bytes }) : null });
    // The kernel over its library, as it stood before any check: a check that traps leaves the instance where the
    // trap stopped it (its stack pointer among it), so the next check runs on a kernel opened again from this.
    const held = k.memory();
    let opening = null;
    parentPort.on('message', async ({ text }) => {
      if (opening) await opening;
      let r;
      try { r = k.check(text); } catch (error) { r = { exit: 3, axioms: {}, output: `trap: ${error?.message ?? error}` }; }
      if (r.exit === 3 || /^trap: |INTERNAL PANIC/m.test(r.output)) {
        opening = openKernel({ factory, wasm, baseText, image: held, labels }).then((fresh) => { k = fresh; opening = null; });
        await opening;
      }
      const bytes = enc.encode(JSON.stringify(r));
      if (bytes.length <= answer.length) { answer.set(bytes); control[1] = bytes.length; } else control[1] = -1;
      Atomics.store(control, 0, 1);
      Atomics.notify(control, 0);
    });
    parentPort.postMessage({ ready: true, resumed: k.resumed, setAside: k.setAside ?? null });
  } catch (error) {
    parentPort.postMessage({ error: String(error?.message ?? error) });
  }
}
