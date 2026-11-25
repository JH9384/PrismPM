/**
 * What a build reuses, named by κ (BLAKE3 over the bytes it read), so nothing unchanged is checked, proved or
 * written again.
 *
 * Two keys, each a κ-label over this prism-code's version and every file of the project but what a build writes:
 *
 *   the build key   every input: model, lock, lexicons, registers, scenarios, manifest, page and theme. A build whose
 *                   key a past build of this project had, and whose holo is still the bytes that build named, is that
 *                   build: its report is answered again and nothing runs.
 *   the model key   every input but the page (view/) and the theme (design/, DESIGN.md). A build whose model key a past
 *                   build had takes that build's semantic snapshot, proof record and theorems, and only writes the holo
 *                   again with the new page, replays its vectors and runs the contract and design gates. Lean's kernel
 *                   is not asked again about a model whose bytes it already judged with this same prism-code.
 *
 * Nothing kept here is trusted on its own: a kept holo is used only when its bytes are still its label, and the holo a
 * reused model is written into carries the same proof record, so `prism-code verify` proves it again from the holo
 * alone, as it would any other. The cache is the project's (`.prism/cache/`), never shared, and deleting it costs one
 * full build.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { kappa } from '../blake3.mjs';
import { VERSION } from '../version.mjs';

export const CACHE_FOLDER = join('.prism', 'cache');

// What a build or a tool writes, at any depth: never an input.
const WRITTEN = new Set(['.prism', '.lexlean', '.lake', 'node_modules', '.git', '.claude', '.agents', '.qortara']);
// Written by a build: CONFORMANCE.md from the registers, which are inputs, and session.json, the journey's own record
// of what it did (journey/project.mjs). Reading either back would key a build on its own output.
// Files a build or prism-code writes from the others, which change no input: BRIEF.md is the registers as a page.
const GENERATED = new Set(['CONFORMANCE.md', 'session.json', 'BRIEF.md']);

/** Every input file under `root`, as forward-slash paths relative to it, in byte order. */
export function inputFiles(root) {
  const out = [];
  const walk = (at) => {
    let entries;
    try {
      entries = readdirSync(at, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (WRITTEN.has(e.name)) continue;
      const path = join(at, e.name);
      if (e.isDirectory()) walk(path);
      else if (e.isFile() && !GENERATED.has(e.name)) out.push(relative(root, path).split(sep).join('/'));
    }
  };
  walk(root);
  return out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/** κ over this prism-code's version, `salt`, and each kept file framed by its path and length. */
function keyOf(root, files, salt) {
  const parts = [Buffer.from(`prism-code/build-cache/1\0${VERSION}\0${salt}\0`)];
  for (const file of files) {
    const bytes = readFileSync(join(root, file));
    parts.push(Buffer.from(`${file}\0${bytes.length}\0`), bytes);
  }
  return kappa(new Uint8Array(Buffer.concat(parts)));
}

/**
 * The two keys of the project at `root` whose model is in `dir`. `salt` names what else changes the result (for a
 * build, whether it carries the sources). The page and the theme are the model folder's `view/`, `design/` and
 * `DESIGN.md`.
 */
export function buildKeys(root, dir, { salt = '' } = {}) {
  const files = inputFiles(root);
  const model = relative(root, dir).split(sep).join('/');
  const under = (p) => (model === '' ? p : `${model}/${p}`);
  const page = (f) => f.startsWith(under('view/')) || f.startsWith(under('design/')) || f === under('DESIGN.md');
  // The brief (model/brief.toml) is judged on every check, beside the kernel's verdicts, and changes none of them.
  const brief = (f) => f === 'model/brief.toml';
  return { build: keyOf(root, files, salt), model: keyOf(root, files.filter((f) => !page(f) && !brief(f)), salt) };
}

const hex = (label) => label.slice('blake3:'.length);
const folder = (dir) => join(dir, CACHE_FOLDER);

/** Keep what a build of this model judged: its snapshot's exact bytes, its proof record and its theorems. */
export function keepModel(dir, key, { snapshotBytes, proof, theorems }) {
  if (!snapshotBytes || !proof) return false;
  const at = join(folder(dir), `model-${hex(key)}`);
  mkdirSync(at, { recursive: true });
  writeFileSync(join(at, 'snapshot.json'), snapshotBytes);
  writeFileSync(join(at, 'proof.json'), JSON.stringify(proof));
  writeFileSync(join(at, 'theorems.json'), JSON.stringify(theorems ?? []));
  return true;
}

/** What `keepModel` kept for `key`, with the snapshot read back from its bytes; null when nothing was. */
export function keptModel(dir, key) {
  const at = join(folder(dir), `model-${hex(key)}`);
  if (!existsSync(join(at, 'theorems.json'))) return null;
  try {
    const snapshotBytes = new Uint8Array(readFileSync(join(at, 'snapshot.json')));
    return {
      snapshotBytes,
      snapshot: JSON.parse(new TextDecoder().decode(snapshotBytes)),
      proof: JSON.parse(readFileSync(join(at, 'proof.json'), 'utf8')),
      theorems: JSON.parse(readFileSync(join(at, 'theorems.json'), 'utf8')),
    };
  } catch {
    return null;
  }
}

/** Keep a passing build's report under its build key, with the holo it names and that holo's label. */
export function keepBuild(dir, key, { holo, address, summary, diagnostics }) {
  mkdirSync(folder(dir), { recursive: true });
  writeFileSync(join(folder(dir), `build-${hex(key)}.json`), JSON.stringify({ holo, address, summary, diagnostics }));
}

/**
 * The kept report of a build with this key, when the holo it names (an absolute path) is still the bytes of its
 * label; else null.
 */
export function keptBuild(dir, key) {
  const file = join(folder(dir), `build-${hex(key)}.json`);
  if (!existsSync(file)) return null;
  try {
    const kept = JSON.parse(readFileSync(file, 'utf8'));
    if (!existsSync(kept.holo) || kappa(new Uint8Array(readFileSync(kept.holo))) !== kept.address) return null;
    return kept;
  } catch {
    return null;
  }
}
