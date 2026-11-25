/**
 * The template workspace: the files of a project made from the canonical template (`npx prism-code init`), as they are
 * on disk, for an IDE to show around the model. It is served beside the holo, never carried in it: the holo's sources
 * are the files that decide its model (archive.mjs, isSourcePath), and its address does not depend on the folder it was
 * built in. This is the rest of the project, the template's own tree (its register in model/, its scenarios in
 * features/, its governance and generated files at the top) with the model in its own folder, as the template keeps it.
 *
 * What is left out is what no person wrote: build and tool output, the build's record of its session in the model
 * folder, the copies of the Prism skill that `init` puts beside the project for an agent, and the project's ID file,
 * which names the holospace and is no file of the template.
 * A file that is not UTF-8 text is named but not carried: an editor holds text.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { SKILL_FOLDERS } from './init-cli.mjs';
import { PROJECT_FILE } from './journey/project-id.mjs';
import { SESSION_FILE } from './journey/project.mjs';

export const WORKSPACE_SCHEMA = 'prism/template-workspace/1';
/** The file name it is served and published under, beside the holo. */
export const WORKSPACE_FILE = 'workspace.json';
/** At most this many files and bytes of text: a project larger than that is not a template project to show whole. */
export const WORKSPACE_LIMITS = Object.freeze({ files: 4000, bytes: 16 * 1024 * 1024 });

const SKIPPED_FOLDERS = new Set(['.git', '.prism', '.lexlean', '.lake', 'node_modules', 'target']);
// Where `init` writes the Prism skill for an agent: a copy of the package's own, not the project's.
const SKILLS = new Set(SKILL_FOLDERS);

/**
 * The template project's root at or above `start`: the first folder that holds the template's register,
 * model/ids.toml, as `prism-code check` finds it (contract.mjs, contractRoot). Null when there is none within `up`.
 */
export function templateRootOf(start, { up = 6 } = {}) {
  let at = resolve(start);
  for (let step = 0; step <= up; step += 1) {
    if (existsSync(join(at, 'model', 'ids.toml'))) return at;
    const parent = dirname(at);
    if (parent === at) return null;
    at = parent;
  }
  return null;
}

/**
 * The folder of `root` that holds the model (the one with lexlean.toml), relative to `root` with forward slashes:
 * '' when it is the root itself, else app when the template's app/ holds it, else the one folder that does. The rule
 * of the IDE's Open folder (ide/edit/folder-model.mjs). Null when none does, or more than one.
 */
export function modelFolderOf(root) {
  if (existsSync(join(root, 'lexlean.toml'))) return '';
  if (existsSync(join(root, 'app', 'lexlean.toml'))) return 'app';
  const found = readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory() && existsSync(join(root, entry.name, 'lexlean.toml')));
  return found.length === 1 ? found[0].name : null;
}

const byBytes = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b));

/**
 * The workspace of the template project at `root`: `{ schema, model, files: [{ path, text }], skipped }`, every path
 * relative to `root` with forward slashes, in byte order. `model` is the model's folder (modelFolderOf). Throws when
 * the project is larger than WORKSPACE_LIMITS.
 */
export function templateWorkspace(root, { limits = WORKSPACE_LIMITS } = {}) {
  const top = resolve(root);
  const model = modelFolderOf(top);
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const files = [];
  const skipped = [];
  let total = 0;
  const visit = (folder, rel) => {
    const entries = readdirSync(folder, { withFileTypes: true }).sort((a, b) => byBytes(a.name, b.name));
    for (const entry of entries) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      const at = join(folder, entry.name);
      if (entry.isDirectory()) {
        if (!SKIPPED_FOLDERS.has(entry.name) && !SKILLS.has(path)) visit(at, path);
        continue;
      }
      // The project's ID file at the top, and the build's own record in the model folder, are no files a person wrote.
      if (!entry.isFile() || (rel === '' && entry.name === PROJECT_FILE) || (model !== null && rel === model && entry.name === SESSION_FILE)) continue;
      const bytes = readFileSync(at);
      let text;
      try { text = decoder.decode(bytes); } catch { skipped.push(path); continue; }
      total += bytes.length;
      if (files.length + 1 > limits.files || total > limits.bytes) {
        throw Object.assign(new Error(`the project at ${top} holds more than ${limits.files} files or ${limits.bytes} bytes of text`), { code: 'workspace.size' });
      }
      files.push({ path, text });
    }
  };
  visit(top, '');
  // Byte order of the whole path, as every listing of the package is: a folder's walk alone puts a/b before a-b.
  files.sort((a, b) => byBytes(a.path, b.path));
  skipped.sort(byBytes);
  return { schema: WORKSPACE_SCHEMA, model, files, skipped };
}

/**
 * The workspace for a holo built at `holoPath`, or null when it was not built in a template project: one whose model
 * folder holds the holo (as <project>/app/.prism/build/<name>.holo), found no more than three folders up from it.
 */
export function workspaceOfHolo(holoPath) {
  const holo = resolve(holoPath);
  const root = templateRootOf(dirname(holo), { up: 3 });
  const model = root === null ? null : modelFolderOf(root);
  if (model === null || !statSync(root).isDirectory()) return null;
  const folder = model === '' ? root : join(root, model);
  if (!(holo.startsWith(folder + sep))) return null;
  return { root, read: () => templateWorkspace(root) };
}
