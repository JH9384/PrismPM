/**
 * Every Prism app starts from one canonical template, UOR-Foundation/template (`uor/template-contract/2`, the
 * standalone frame): its LexLean app in `app/`, its registers in `model/`, its scenarios in `features/suites/`, the
 * universal policy and the lock that binds it. This package carries it, so starting an app reads nothing from the
 * network: templates/canonical/index.json names every file by its path and the BLAKE3 label of its bytes, and
 * templates/canonical/objects/ holds each distinct file once under that label (scripts/pin-template.mjs writes both).
 *
 * `writeTemplate` admits every file by its label before it writes any, so a package whose bytes were altered writes
 * nothing; it keeps a file already there with the same bytes, and refuses before writing anything when a file holds
 * other bytes. Given a name, it writes the template's app under that name (`nameApp`).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismCodeError } from '../errors.mjs';
import { kappa } from '../blake3.mjs';
import { sha256HexSync } from '../sha256.mjs';

const BUNDLE = fileURLToPath(new URL('../../templates/canonical/', import.meta.url));
export const BUNDLE_SCHEMA = 'prism/template-bundle/1';

/** The template this package carries: `{ repository, commit, label, files: { path: label } }`. */
export function canonicalTemplate({ bundle = BUNDLE } = {}) {
  const index = JSON.parse(readFileSync(join(bundle, 'index.json'), 'utf8'));
  if (index.schema !== BUNDLE_SCHEMA) throw new PrismCodeError('template.altered', `templates/canonical/index.json is not ${BUNDLE_SCHEMA}`);
  if (kappa(new TextEncoder().encode(JSON.stringify(index.files))) !== index.label) throw new PrismCodeError('template.altered', `the template's index is not the one its label ${index.label} names`);
  return Object.freeze({ repository: index.repository, commit: index.commit, label: index.label, files: Object.freeze({ ...index.files }) });
}

/** Where the template's app is: its LexLean project, model under `app/src/`. */
export const APP_FOLDER = 'app';

/**
 * The template's app is named `template`, in the files and the three forms its TEMPLATE-CONTRACT.md lists ("The app's
 * name"), so a new app is its own from the first build instead of the template's renamed later by hand.
 */
export const TEMPLATE_APP_NAME = 'template';
const NAMED_FILES = Object.freeze(['app/lexlean.toml', 'app/lakefile.toml', 'app/lake-manifest.json', 'app/prismpm.toml', 'app/src/App.lex.tex']);
const LOCK = 'app/lexlean.lock';

/** The forms of an app's name (lower case letters, digits and -, as prism.toml takes it): `my-app` gives `PrismMyApp`, `prism-my-app`. */
export function appNames(name) {
  const upper = name.split('-').filter(Boolean).map((part) => part[0].toUpperCase() + part.slice(1)).join('');
  return { name, module: `Prism${upper}`, crate: `prism-${name}` };
}

/**
 * The template's files, `path -> bytes`, with its app named `name`: each form of `template` replaced in the named
 * files, then the hashes app/lexlean.lock records of them written again, as `restampLock` does on disk. A template that
 * does not name its app `template` in each form is refused (`template.altered`), so a rename never half applies.
 */
export function nameApp(files, name) {
  const from = appNames(TEMPLATE_APP_NAME);
  const to = appNames(name);
  const forms = [[from.crate, to.crate], [from.module, to.module], [JSON.stringify(from.name), JSON.stringify(to.name)]];
  const decode = (bytes) => new TextDecoder().decode(bytes);
  const out = new Map(files);
  const found = new Set();
  for (const path of NAMED_FILES) {
    if (!out.has(path)) throw new PrismCodeError('template.altered', `the template has no ${path}, which names its app`);
    let text = decode(out.get(path));
    for (const [old, now] of forms) {
      if (text.includes(old)) found.add(old);
      text = text.split(old).join(now);
    }
    out.set(path, new TextEncoder().encode(text));
  }
  const missing = forms.map(([old]) => old).filter((old) => !found.has(old));
  if (missing.length > 0) throw new PrismCodeError('template.altered', `the template's app is not named ${missing.join(', ')} where its TEMPLATE-CONTRACT.md says: nothing was written`);
  if (!out.has(LOCK)) throw new PrismCodeError('template.altered', `the template has no ${LOCK}`);
  const digest = (file) => sha256HexSync(out.get(`app/${file}`));
  let lock = decode(out.get(LOCK));
  lock = lock.replace(/^project_config_sha256 = "[0-9a-f]{64}"$/m, () => `project_config_sha256 = "${digest('lexlean.toml')}"`);
  lock = lock.replace(/(\[\[workspace_file\]\]\npath = "([^"\n]+)"\nsha256 = ")[0-9a-f]{64}"/g, (all, head, file) => (out.has(`app/${file}`) ? `${head}${digest(file)}"` : all));
  out.set(LOCK, new TextEncoder().encode(lock));
  return out;
}

/**
 * Write the canonical template into `dir`. Every file is read from the package and admitted by its BLAKE3 label
 * first (`template.altered`); a file already in `dir` with other bytes refuses the whole write (`template.exists`)
 * unless `force`. With `name`, the app is written under that name (`nameApp`). Resolves to `{ written, kept, label }`,
 * the paths written and kept, and the template's label.
 */
/**
 * The Lean toolchain the carried template is locked for, as `moveToToolchain` (relock.mjs) takes a reference:
 * `{ lock, toolchain }`, the text of its app's `lexlean.lock` and `lean-toolchain`, each admitted by its label.
 */
export function templateToolchain({ bundle = BUNDLE } = {}) {
  const template = canonicalTemplate({ bundle });
  const read = (path) => {
    const label = template.files[`${APP_FOLDER}/${path}`] ?? altered(`the template carries no ${APP_FOLDER}/${path}`);
    const b = new Uint8Array(readFileSync(join(bundle, 'objects', label.replace(/^blake3:/, ''))));
    if (kappa(b) !== label) altered(`the template's ${APP_FOLDER}/${path} is not the bytes its label ${label} names`);
    return new TextDecoder().decode(b);
  };
  return { lock: read('lexlean.lock'), toolchain: read('lean-toolchain').trim() };
}
const altered = (message) => { throw new PrismCodeError('template.altered', message); };

export function writeTemplate(dir, { force = false, bundle = BUNDLE, name = null } = {}) {
  const template = canonicalTemplate({ bundle });
  let bytes = new Map();
  for (const [path, label] of Object.entries(template.files)) {
    const b = new Uint8Array(readFileSync(join(bundle, 'objects', label.replace(/^blake3:/, ''))));
    if (kappa(b) !== label) throw new PrismCodeError('template.altered', `the template's ${path} is not the bytes its label ${label} names: nothing was written`);
    bytes.set(path, b);
  }
  if (name !== null) bytes = nameApp(bytes, name);
  const at = (path) => join(dir, ...path.split('/'));
  const same = (path) => existsSync(at(path)) && Buffer.compare(readFileSync(at(path)), Buffer.from(bytes.get(path))) === 0;
  const clash = [...bytes.keys()].filter((path) => existsSync(at(path)) && !same(path));
  if (clash.length > 0 && !force) {
    throw new PrismCodeError('template.exists', `${clash.slice(0, 5).join(', ')}${clash.length > 5 ? ` and ${clash.length - 5} more` : ''} already exist in ${dir} with other bytes; pass --force to overwrite`);
  }
  const written = [];
  const kept = [];
  for (const [path, b] of bytes) {
    if (same(path)) {
      kept.push(path);
      continue;
    }
    mkdirSync(dirname(at(path)), { recursive: true });
    writeFileSync(at(path), b);
    written.push(path);
  }
  return { written, kept, label: template.label };
}
