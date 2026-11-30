/**
 * `prism-code init` (issue #281): scaffold a project prism-code can check,
 * build and verify in this process.
 *
 * A project is a template plus a generated `prism.toml`. A template is a
 * reviewed PrismPM fixture copied byte for byte (see `TEMPLATES`): its
 * `lexlean.lock` binds the digests of its Lean workspace files and its
 * `lexlean.toml`, so renaming anything inside it would make the lock stale.
 * The application's own name lives in `prism.toml` (#280).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fail } from './errors.mjs';
import { parseManifest, MANIFEST_FILE } from './manifest.mjs';
import { VERSION } from './version.mjs';

const TEMPLATES_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'templates');

/**
 * The templates. Each is a copy of a reviewed fixture; a test keeps the copy
 * byte for byte equal to its origin, and `scripts/sync-templates.mjs`
 * refreshes it.
 */
export const TEMPLATES = Object.freeze({
  'text-request': Object.freeze({
    origin: 'tests/fixtures/holo/ho-11-text-application/project',
    description: 'A text application: a UTF-8 request in, a response out, six acceptance vectors (language 1.2).',
    model: 'src',
    watch: Object.freeze(['src/**/*.lex.tex', 'language/**/*.toml', 'lexlean.toml']),
  }),
});
export const DEFAULT_TEMPLATE = 'text-request';

function walk(root, dir = root, out = []) {
  for (const entry of readdirSync(dir).sort()) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(root, full, out);
    else out.push(relative(root, full).split(sep).join('/'));
  }
  return out;
}

/** The files of a template, path to bytes, with line endings as LF whatever the checkout did. */
export function templateFiles(template = DEFAULT_TEMPLATE) {
  if (!Object.hasOwn(TEMPLATES, template)) {
    fail('init.template', `no template ${JSON.stringify(template)}; the templates are ${Object.keys(TEMPLATES).join(', ')}`);
  }
  const root = join(TEMPLATES_DIR, template);
  const files = new Map();
  for (const path of walk(root)) {
    // A Windows checkout may have turned LF into CRLF; the locks hash LF bytes.
    const text = readFileSync(join(root, path), 'utf8').replaceAll('\r\n', '\n');
    files.set(path, new TextEncoder().encode(text));
  }
  return files;
}

/** The `prism.toml` a new project starts with. It grants nothing: the capability table is present and empty. */
export function manifestText(name, template = DEFAULT_TEMPLATE) {
  const t = TEMPLATES[template];
  const text = [
    '[application]',
    `name = ${JSON.stringify(name)}`,
    'version = "0.1.0"',
    `description = ${JSON.stringify(t.description)}`,
    '',
    '[model]',
    `source = ${JSON.stringify(t.model)}`,
    `watch = [${t.watch.map((w) => JSON.stringify(w)).join(', ')}]`,
    '',
    '# Deny by default: an empty set grants the holo nothing. See docs/proposals/279-capability-sets.md.',
    '[capabilities]',
    '',
  ].join('\n');
  // The manifest reader is the authority on what a valid name is.
  parseManifest(text);
  return text;
}

/** A project name from a directory name: lower case, `-` for anything else, starting with a letter. */
export function nameFromDirectory(directory) {
  const base = directory.split(/[\\/]/).filter(Boolean).pop() ?? '';
  const name = base.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^[^a-z]+/, '').replace(/-+$/, '').slice(0, 63);
  return name || 'app';
}

/**
 * A new project's `.gitattributes`. LexLean refuses a source with CRLF
 * (`LLC0101`), and Git on Windows writes CRLF unless told not to, so every
 * project keeps its text LF from its first commit.
 */
export const GITATTRIBUTES = '* text eol=lf\n';

/**
 * Everything `init` writes before binding an SDK: the template's files,
 * `prism.toml` and `.gitattributes`, as path to bytes. Throws
 * `manifest.invalid` for a name the manifest refuses.
 */
export function planInit({ name, template = DEFAULT_TEMPLATE }) {
  const files = templateFiles(template);
  for (const generated of [MANIFEST_FILE, '.gitattributes']) {
    if (files.has(generated)) fail('init.template', `template ${template} already has a ${generated}`);
  }
  files.set(MANIFEST_FILE, new TextEncoder().encode(manifestText(name, template)));
  files.set('.gitattributes', new TextEncoder().encode(GITATTRIBUTES));
  return files;
}

/**
 * The gates a new project's author runs next, cheapest first, as `init` prints them. Each names the version that
 * wrote the project: a bare `npx prism-code` in a folder that installs nothing runs whichever version npx last
 * kept, which may be an older one whose verbs differ.
 */
/** `node <path>`, the path quoted when it holds a space, and no character a shell reads as another command. */
const SAFE_RUNNER = /^node (?:"[^"\r\n;&|`$]+"|[^\s"\r\n;&|`$]+)$/;

export function nextSteps(directory,{ shadow = null, from = installedFrom() } = {}) {
  // Started by the IPFS bootstrap (bootstrap/prism-init.mjs), the gates run it again; a prism-code npx fetched from
  // somewhere other than the registry (an IPFS gateway) is run again from there, so the
  // gates below work with the registry unreachable; else the registry's version by number.
  const runner = process.env.PRISM_CODE_RUNNER;
  // A runner is used only when it is `node <path>` and nothing a shell would read as another command.
  const run = typeof runner === 'string' && SAFE_RUNNER.test(runner) ? runner : from ? `npx ${from}` : `npx prism-code@${VERSION}`;
  const step = (verb, what) => `  ${`${run} ${verb}`.padEnd(run.length + 26)}${what}`;
  // npx runs the first prism-code it finds in a node_modules at or above the folder before it fetches one asked for
  // by name alone, and that one may be older, with other verbs. Say which, so the pinned spelling is not a matter of taste.
  const warning = shadow ? [`Note: prism-code ${shadow.version} is installed in ${shadow.folder}: a bare \`npx prism-code\` here runs it, not ${VERSION}. Use the commands below, which name ${VERSION}, or remove that install.`, ''] : [];
  // One command starts everything, so it comes first and alone; the gates it runs are named after it, for the author
  // or agent who wants each on its own.
  return [
    ...warning,
    'Next:',
    `  cd ${/^[\w./\:-]+$/.test(directory) ? directory : JSON.stringify(directory)}`,
    step('run', 'checks, proves and builds the app, then opens it in its own holospace, with its editor'),
    '',
    'The gates run does, each on its own, every step in this process:',
    step('check --json', 'the model checks and every theorem is proved'),
    step('build --json', 'check, then write the app'),
    step('verify --json', 'judge what was built and replay every acceptance vector'),
    step('run --input <text>', 'one request, answered and printed'),
    '',
    'To share it:',
    step('push ipfs', 'shares the app on IPFS through your IPFS node and prints the link anyone runs or opens'),
    '',
  ].join('\n');
}

/**
 * Where `npx` fetched this prism-code from, when that was not a registry: the tarball URL its own install records
 * (`.package-lock.json` beside it, as `npm exec` writes one into its cache). Null when it came from npm's registry or
 * a mirror of it (a registry's tarball path), or was not installed by npm at all, as in a checkout.
 */
export function installedFrom({ packageDir = fileURLToPath(new URL('..', import.meta.url)), readText = (path) => readFileSync(path, 'utf8') } = {}) {
  try {
    const lock = JSON.parse(readText(join(packageDir, '..', '.package-lock.json')));
    const resolved = lock?.packages?.['node_modules/prism-code']?.resolved;
    if (typeof resolved !== 'string' || !/^https?:\/\//.test(resolved)) return null;
    // A registry, npm's or a mirror, keeps a version at /prism-code/-/prism-code-<version>.tgz: npx asks it by name.
    if (/\/prism-code\/-\/prism-code-[^/]+\.tgz$/.test(new URL(resolved).pathname)) return null;
    return /^[\w./:%@+~-]+$/.test(resolved) ? resolved : null;
  } catch {
    return null;
  }
}

/**
 * The prism-code a bare `npx prism-code` would run in `directory` instead of this one: the nearest
 * node_modules/prism-code at or above it, when its version is not this package's; otherwise null. Reads package.json
 * files only, and never fails: a folder it cannot read is a folder with no install.
 */
export function shadowingInstall(directory, { readText = (path) => readFileSync(path, 'utf8'), version = VERSION } = {}) {
  for (let at = resolve(directory); ; at = dirname(at)) {
    let text = null;
    try {
      text = readText(join(at, 'node_modules', 'prism-code', 'package.json'));
    } catch {
      text = null;
    }
    if (text !== null) {
      let found = null;
      try {
        found = JSON.parse(text).version ?? null;
      } catch {
        found = null;
      }
      return found && found !== version ? { version: found, folder: join(at, 'node_modules') } : null;
    }
    if (dirname(at) === at) return null;
  }
}
