/**
 * The BLAKE3 κ-label of the prism-code that is running, so it can be checked against one published away from npm.
 *
 * The label is of the package as installed: every file under the package's folder, outside any node_modules, as one
 * listing of `<path> <κ-label of its bytes>` lines in path order, and the label is the κ-label of that listing. npm
 * installs exactly the files of the tarball, so the same release gives the same label wherever it is installed and
 * whichever registry or mirror served it; a single byte changed in any file changes it.
 *
 *   prism-code version --json   {"version": "...", "blake3": "blake3:<hex>", "files": n}
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { kappa } from './blake3.mjs';

const PACKAGE_DIR = fileURLToPath(new URL('..', import.meta.url));

/** Every file of the package at `dir`, outside node_modules, as package-relative paths with `/`, in path order. */
function packageFiles(dir) {
  const out = [];
  const walk = (at) => {
    for (const entry of readdirSync(at, { withFileTypes: true })) {
      if (entry.name === 'node_modules') continue;
      const full = join(at, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) out.push(relative(dir, full).split(sep).join('/'));
    }
  };
  walk(dir);
  return out.sort();
}

/** The listing the label is of, and the label: `{ blake3, files, listing }` for the package at `dir`. */
export function packageLabel(dir = PACKAGE_DIR) {
  const files = packageFiles(dir);
  const listing = files.map((path) => `${path} ${kappa(new Uint8Array(readFileSync(join(dir, ...path.split('/')))))}\n`).join('');
  return { blake3: kappa(new TextEncoder().encode(listing)), files: files.length, listing };
}
