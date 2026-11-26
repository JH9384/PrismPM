/**
 * The template contract's ratchet, `uor/template-contract/1`, as far as a workspace's own files decide it.
 *
 * A workspace made from the template keeps three registers and its scenarios:
 *
 *   model/ids.toml            every conformance ID it holds, each with a level and a statement
 *   model/authorities.toml    what it cites instead of proving
 *   model/ledger.toml         the claims that are not conformance IDs, each with its level
 *   features/suites/*.feature one scenario for each ID, tagged `@ID @level`
 *
 * `check` reads them when `model/ids.toml` is there, and refuses:
 *
 *   R1  contract.conformance   an ID that CONFORMANCE.md, generated from the register, does not list
 *   R2  contract.level         a level that is not some-true, build or open; a scenario tagged another level
 *       contract.authority     a some-true claim that cites no authority the workspace names; an authority
 *                              realized by an ID that is not registered
 *       contract.duplicate     one ID registered twice, in one register or across them
 *   R3  contract.unspecified   a registered ID with no scenario
 *       contract.unregistered  a scenario tagged with an ID the register does not hold
 *       contract.untested      a registered ID with no test named for it
 *       contract.register      a register that cannot be read
 *
 * R4 (no stub, no undeclared axiom) and R6 (locked imports) are LexLean's and the kernel's, in `check` itself. A
 * workspace with no `model/ids.toml` is not a template workspace, and nothing here runs.
 *
 * The register's `spec` decides the rest. `template/1` is contract 1: R3 asks for a test named for each ID, and R1
 * for CONFORMANCE.md to list every ID. `template/2` is contract 2, the standalone frame (TEMPLATE-CONTRACT.md):
 *
 *   R1  contract.conformance    CONFORMANCE.md that is not conformanceDocument(root), byte for byte
 *   R3  contract.untested       a build row that names no theorem in `theorems`
 *       contract.theorem-unstated  (checkTheorems) a named theorem the model does not state
 *       contract.theorem-unproved  (checkTheorems) a named theorem Lean's kernel did not prove within its axioms
 *   R5  contract.rejects-scenario  a row with `failure` whose scenario is not tagged @rejects
 *       contract.negative       a row with `failure` whose `negative` is not a registered build row
 *       contract.refusal-unreplayed (checkRefusals) a row with `failure` no replayed vector is refused with
 *   R6  contract.artifact       (template/1 and template/2) an authority's committed artifact whose bytes are not its checksum
 *       contract.policy-drift   a universal policy file whose bytes are not the BLAKE3 label template.lock binds
 *       contract.spec           a register spec that is neither template/1 nor template/2
 *
 * The rules themselves are contract-rules.mjs, over a tree of files, so the IDE runs the same ones in a browser; this
 * module gives them the workspace's folder. checkContract reads files and nothing else. checkTheorems and checkRefusals judge what check and build hand them:
 * the kernel's verdicts and the replayed vectors. Each returns `{ diagnostics }`, checkContract also
 * `{ applies, summary }`.
 */
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';
import {
  LEVELS, SPECS, TEST_FILE, checkContractOf, checkRefusalsOf, checkTheoremsOf, conformanceDocumentOf, isContract2Of, parseRegister, policyDriftOf, scenariosOf, testNameOf,
} from './contract-rules.mjs';

export { LEVELS, SPECS, parseRegister, testNameOf };

const forward = (path) => path.split(sep).join('/');

/** Folders a test is never kept in, and that are too large to read on every check. */
const SKIPPED = new Set(['node_modules', 'target', '.git', '.prism', '.lake', '.lexlean', '.claude', '.agents', 'dist', 'build', 'vendor']);
const MAX_TEST_BYTES = 2 * 1024 * 1024;

/** Every file under `dir` that may hold a test, by path. Bounded: skipped folders and large files are not read. */
function testFiles(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!SKIPPED.has(entry.name)) testFiles(join(dir, entry.name), out);
    } else if (entry.isFile() && TEST_FILE.test(entry.name) && !entry.name.endsWith('.feature')) {
      out.push(join(dir, entry.name));
    }
  }
  return out;
}

/** The workspace at `root` as a tree of files, as contract-rules.mjs reads one. */
export function folderTree(root) {
  const at = (path) => join(root, ...path.split('/'));
  return {
    text: (path) => (existsSync(at(path)) ? readFileSync(at(path), 'utf8') : null),
    bytes: (path) => (existsSync(at(path)) ? new Uint8Array(readFileSync(at(path))) : null),
    list: (dir) => {
      try {
        return readdirSync(at(dir), { withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => entry.name);
      } catch {
        return [];
      }
    },
    *tests() {
      for (const file of testFiles(root)) {
        try {
          if (statSync(file).size > MAX_TEST_BYTES) continue;
          yield readFileSync(file, 'utf8');
        } catch {
          continue;
        }
      }
    },
    artifact: (id, artifact) => artifactChecksum(root, id, artifact),
  };
}

/** The scenarios of every suite: `[{ file, line, ids: [...], levels: [...] }]`. A tag is an ID when it is `@LETTERS-digits...`. */
export const scenarios = (root) => scenariosOf(folderTree(root));

/**
 * The checksum of an authority's committed artifact, as model/authorities.toml defines it: SHA-256 as 64 lowercase
 * hex digits, of a file's bytes, or of a directory's manifest, one `<sha256 of file>  <path>` line per regular file,
 * `path` relative to the directory with `/` separators, in byte order of the paths, each line ending in a newline.
 * The same bytes as the template's contract-1 checker gave. Returns `{ checksum }` or `{ error }`.
 */
export function artifactChecksum(root, id, artifact) {
  const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
  if (artifact === '' || isAbsolute(artifact) || artifact.split(/[\\/]/).some((part) => part === '..' || part === '.' || part === '')) {
    return { error: `${id}: artifact ${JSON.stringify(artifact)} is not a relative path inside the repository (R6).` };
  }
  const path = join(root, ...artifact.split('/'));
  let info;
  try {
    info = lstatSync(path);
  } catch {
    return { error: `${id}: artifact ${artifact} is not committed: the row names a path that holds no file (R6).` };
  }
  // A folder above the artifact may be a link: the artifact's real place must still be inside the repository.
  const inside = relative(realpathSync(root), realpathSync(path));
  if (inside === '' || inside.startsWith('..') || isAbsolute(inside)) return { error: `${id}: artifact ${artifact} resolves outside the repository through a link (R6).` };
  if (info.isFile()) return { checksum: sha(readFileSync(path)) };
  if (!info.isDirectory()) return { error: `${id}: artifact ${artifact} is not a regular file or directory (R6).` };
  const names = [];
  const walk = (dir, rel) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const name = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        const nested = walk(join(dir, entry.name), name);
        if (nested) return nested;
      } else if (entry.isFile()) names.push(name);
      // A link can point outside the repository, and then the checksum would cover bytes it does not contain.
      else return `${id}: ${artifact}/${name} is not a regular file or directory; an artifact holds files only (R6).`;
    }
    return null;
  };
  const refused = walk(path, '');
  if (refused) return { error: refused };
  if (names.length === 0) return { error: `${id}: artifact ${artifact} holds no files, so there is nothing to checksum (R6).` };
  names.sort((a, b) => Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8')));
  const manifest = names.map((name) => `${sha(readFileSync(join(path, ...name.split('/'))))}  ${name}\n`).join('');
  return { checksum: sha(Buffer.from(manifest, 'utf8')) };
}

/** The template workspace a project belongs to: `dir` or the folder above it, whichever holds `model/ids.toml`. */
export function contractRoot(...candidates) {
  for (const dir of candidates) if (dir && existsSync(join(dir, 'model', 'ids.toml'))) return dir;
  return null;
}

/** Run the ratchet over the workspace at `root`. */
export function checkContract(root) {
  if (!root || !existsSync(join(root, 'model', 'ids.toml'))) return { applies: false, summary: {}, diagnostics: [] };
  const { applies, summary, diagnostics } = checkContractOf(folderTree(root));
  return { applies, summary: { contractRoot: forward(relative(process.cwd(), root) || '.'), ...summary }, diagnostics };
}

/**
 * CONFORMANCE.md as the register generates it (template/2, R1): the IDs by suite, in the order the register first
 * names each suite, each with its level, its statement and its evidence; then the cited authorities and the ledger.
 * The same register gives the same bytes on every machine.
 */
export const conformanceDocument = (root) => conformanceDocumentOf(folderTree(root));

/** Whether the workspace at `root` keeps contract 2: its register says `spec = "template/2"`. */
export const isContract2 = (root) => isContract2Of(folderTree(root));

/** Write CONFORMANCE.md from the register (`build`, under contract 2). Returns the path written. */
export function writeConformance(root) {
  const path = join(root, 'CONFORMANCE.md');
  writeFileSync(path, conformanceDocument(root));
  return path;
}

/**
 * The universal policy files whose bytes are not the BLAKE3 label `template.lock` binds them to (template/2):
 * `[{ file, message }]`. A missing or unreadable lock is itself a drift: a template workspace carries one.
 */
export const policyDrift = (root) => policyDriftOf(folderTree(root));

/**
 * R3 under template/2, after the kernel has judged the model: every theorem a build row names must be stated by the
 * model and proved within its declared axioms. `proved` maps each theorem's qualified name (Module.name) to the
 * kernel's row `{ theorem, status, axioms }`; a status that starts with "proved" is proved. Returns `{ diagnostics }`.
 */
export const checkTheorems = (root, proved) => checkTheoremsOf(root ? folderTree(root) : null, proved);

/**
 * R5 under template/2, after the build has replayed the acceptance vectors: every row with `failure` needs at least
 * one replayed vector whose response is exactly the failure's text. `vectors` is `[{ request, response }]` as bytes.
 * Returns `{ diagnostics }`.
 */
export const checkRefusals = (root, vectors) => checkRefusalsOf(root ? folderTree(root) : null, vectors);

/** How many lexicon entries a project binds: the entry files under `language/<lexicon>/entries/`. */
export function lexiconEntries(projectDir) {
  const language = join(projectDir, 'language');
  if (!existsSync(language)) return 0;
  let count = 0;
  for (const lexicon of readdirSync(language, { withFileTypes: true })) {
    if (!lexicon.isDirectory()) continue;
    const entries = join(language, lexicon.name, 'entries');
    if (existsSync(entries)) count += readdirSync(entries).filter((n) => n.endsWith('.toml')).length;
  }
  return count;
}
