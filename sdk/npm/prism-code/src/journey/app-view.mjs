/**
 * An app's own page (`prism.app-view/1`): the files an author keeps in the model root's `view/` folder, carried as the
 * holo's portable View in place of the generated text page (text-view.mjs). Any page is allowed, a game, a dashboard,
 * a form, a tool, because the page is the app's interface and not its behavior: the behavior is the model, and the
 * page reaches it only through `prism.js`, which the build writes beside the page and which posts each request as a
 * Hologram intent, as the generated page does.
 *
 * The page is authored, so nothing about it is proved. A holo says which page it carries (`pageKind`), and every
 * report says so; what Lean proved and what the acceptance vectors test is the model, exactly as for a text page.
 *
 * A model root without `view/index.html` gets the generated text page, so every app built before this builds the
 * same bytes. It imports nothing of Node, so a browser build reads the same page from the same files.
 */
import { PrismCodeError } from '../errors.mjs';
import { encodeHoloview } from '../view.mjs';
import { textViewFiles } from './text-view.mjs';
import { DESIGN_RUNTIME, DESIGN_SHEET, compileDesign, usesDesign } from '../design/compile.mjs';
import { THEME_FILE } from '../design/system.mjs';
import { kappa } from '../blake3.mjs';

/** The folder of the model root that holds the page. */
export const PAGE_FOLDER = 'view';
/** The file the build writes beside the page; an author's page may not hold one of its own. */
export const PAGE_CLIENT = 'prism.js';
/** Every file the build writes beside the page: its way to the model, and the design system's sheet and runtime (DK-54). */
export const PAGE_WRITTEN = Object.freeze([PAGE_CLIENT, DESIGN_SHEET, DESIGN_RUNTIME]);
/** HOLOVIEW v1's limits (SPEC section 3), less the one file the build adds. */
export const PAGE_LIMITS = Object.freeze({ files: 4095, pathBytes: 1024, fileBytes: 64 * 1024 * 1024, totalBytes: 256 * 1024 * 1024 });

const enc = new TextEncoder();
// A path every file system and every URL keeps as it is: no parent step, no backslash, no drive, no control character.
const PORTABLE = /^(?!.*(?:^|\/)\.{1,2}(?:\/|$))[^\\:*?"<>|\u0000-\u001f\u007f]+$/;

/**
 * The page's files from the project's files (a Map whose paths are relative to the model root, with or without a
 * leading `/`), each path relative to `view/`. Null when the root has no page. Refuses a page without `index.html`
 * (`page.entry`), one holding `prism.js` (`page.reserved`), a path that is not portable or two that differ only by
 * case (`page.path`), and one past HOLOVIEW's limits (`page.bounds`).
 */
export function pageFiles(files) {
  const prefix = `${PAGE_FOLDER}/`;
  const page = new Map();
  for (const [given, bytes] of files) {
    const path = given.startsWith('/') ? given.slice(1) : given;
    if (path.startsWith(prefix)) page.set(path.slice(prefix.length), bytes);
  }
  if (page.size === 0) return null;
  if (!page.has('index.html')) throw new PrismCodeError('page.entry', `${PAGE_FOLDER}/ holds ${page.size} file${page.size === 1 ? '' : 's'} and no index.html, the page's entry`);
  for (const name of PAGE_WRITTEN) if (page.has(name)) throw new PrismCodeError('page.reserved', `${PAGE_FOLDER}/${name} is written by the build (${name === PAGE_CLIENT ? "the page's way to the model" : "the design system's " + (name === DESIGN_SHEET ? 'sheet' : 'runtime')}); rename the page's own file`);
  if (page.size > PAGE_LIMITS.files) throw new PrismCodeError('page.bounds', `${PAGE_FOLDER}/ holds ${page.size} files, and a page holds at most ${PAGE_LIMITS.files}`);
  const folded = new Map();
  let total = 0;
  for (const [path, bytes] of page) {
    if (!PORTABLE.test(path) || enc.encode(path).length > PAGE_LIMITS.pathBytes) throw new PrismCodeError('page.path', `${PAGE_FOLDER}/${path} is not a portable path`);
    const key = path.toLowerCase();
    if (folded.has(key)) throw new PrismCodeError('page.path', `${PAGE_FOLDER}/${folded.get(key)} and ${PAGE_FOLDER}/${path} differ only by case`);
    folded.set(key, path);
    if (bytes.length > PAGE_LIMITS.fileBytes) throw new PrismCodeError('page.bounds', `${PAGE_FOLDER}/${path} is ${bytes.length} bytes, and a page's file is at most ${PAGE_LIMITS.fileBytes}`);
    total += bytes.length;
  }
  if (total > PAGE_LIMITS.totalBytes) throw new PrismCodeError('page.bounds', `${PAGE_FOLDER}/ holds ${total} bytes, and a page holds at most ${PAGE_LIMITS.totalBytes}`);
  return page;
}

/**
 * `prism.js`, the page's one way to the model: `invoke(text)` posts the text as an `application.invoke` intent and
 * resolves to the model's answer. A module, so a page imports it or reads `globalThis.prism` once it has loaded.
 * The bounds are the model's; a request past them is refused before it is sent.
 */
export function pageClient({ requestMaximum, responseMaximum }) {
  return `// Written by prism-code build: the page's one way to the app's model. Do not edit; the build writes it again.
const REQUEST_MAXIMUM = ${requestMaximum};
const RESPONSE_MAXIMUM = ${responseMaximum};
const encoder = new TextEncoder();

/** The model's answer to one request, as text. Rejects a request past the model's bound, or an answer that is not one. */
export async function invoke(request) {
  const text = String(request);
  if (encoder.encode(text).length > REQUEST_MAXIMUM) throw new RangeError(\`the request is more than the model's \${REQUEST_MAXIMUM} bytes\`);
  const response = await fetch('/_hologram/intent', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ version: 1, name: 'application.invoke', payload: text }),
  });
  if (!response.ok) throw new Error(\`the app refused the request (\${response.status})\`);
  const answer = await response.json();
  if (answer === null || answer.version !== 1 || !Array.isArray(answer.outputs) || answer.outputs.length !== 1) throw new Error('the app answered with no single output');
  const output = answer.outputs[0];
  if (typeof output !== 'string' || encoder.encode(output).length > RESPONSE_MAXIMUM) throw new Error('the app answered past its bound');
  return output;
}

export const prism = Object.freeze({ invoke, requestMaximum: REQUEST_MAXIMUM, responseMaximum: RESPONSE_MAXIMUM });
globalThis.prism = prism;
`;
}

/**
 * The holo's View: the app's own page with `prism.js` beside it when the files hold one, else the generated text
 * page. A page that links `prism.css` also gets the design system's sheet and runtime (design/compile.mjs), compiled
 * from the page and the app's theme (`design/theme.json`), so the same files give the same bytes. Resolves
 * `{ bytes, kind, design }`, `kind` `authored` or `generated`, `design` the components and runtime parts it carries
 * or null.
 */
export function appViewBundle(view, limits, files = null) {
  const page = files ? pageFiles(files) : null;
  if (!page) return { bytes: encodeHoloview({ entry: 'index.html', files: textViewFiles(view, limits) }), kind: 'generated', design: null };
  const all = new Map(page);
  all.set(PAGE_CLIENT, enc.encode(pageClient(limits)));
  let design = null;
  if (usesDesign(page)) {
    let theme = null;
    for (const [given, bytes] of files) if ((given.startsWith('/') ? given.slice(1) : given) === THEME_FILE) theme = bytes;
    const compiled = compileDesign(page, theme);
    const sheet = enc.encode(compiled.css);
    const runtime = enc.encode(compiled.js);
    all.set(DESIGN_SHEET, sheet);
    all.set(DESIGN_RUNTIME, runtime);
    // Each by its κ-label (BLAKE3): the same components and theme give the same sheet, in any app, on any machine.
    design = { components: compiled.slots, parts: compiled.parts, sheet: kappa(sheet), runtime: kappa(runtime) };
  }
  return { bytes: encodeHoloview({ entry: 'index.html', files: all }), kind: 'authored', design };
}

/**
 * Which page a holo's View is: `generated` when it is byte for byte the text page its model's view and bounds give,
 * `authored` otherwise. Computed from the bytes, never declared, so an old holo reads as it was built.
 */
export function pageKind(viewBytes, document) {
  try {
    const v = document?.view;
    if (!v) return 'authored';
    const generated = encodeHoloview({ entry: 'index.html', files: textViewFiles({ title: v.title, heading: v.heading, inputLabel: v.input_label, submitLabel: v.submit_label, outputLabel: v.output_label, inputError: v.input_error, responseError: v.response_error }, { requestMaximum: document.request_maximum, responseMaximum: document.response_maximum }) });
    return generated.length === viewBytes.length && generated.every((b, i) => b === viewBytes[i]) ? 'generated' : 'authored';
  } catch {
    return 'authored';
  }
}
