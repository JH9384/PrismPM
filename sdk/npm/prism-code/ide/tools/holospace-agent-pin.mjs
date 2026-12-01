// Pin the Holospace Agent, the VS Code web extension a holospace's AI is drawn with in Prism IDE (Holospace's
// shell/ide-extension, owner decision D12), by the BLAKE3 label of each file at one commit of Holospace.
// Usage: node tools/holospace-agent-pin.mjs <a Holospace checkout> <commit>
//
// Each file is read from the commit itself (git show <commit>:<path>), never from the working tree, so what is
// pinned is what that commit holds. tools/holospace-agent-pins.json is written; tools/build-edit-site.mjs publishes
// the files beside the page only when their bytes are these labels, and the page admits them by the same labels
// (src/holospace-agent.mjs). A newer extension is taken by a pull request that runs this again.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { kappa } from '../../src/blake3.mjs';

const [checkout, commit] = process.argv.slice(2);
if (!checkout || !/^[0-9a-f]{40}$/.test(commit ?? '')) { console.error('usage: node tools/holospace-agent-pin.mjs <a Holospace checkout> <full commit>'); process.exit(64); }
const FOLDER = 'shell/ide-extension';
// What the extension runs with: its manifest, its code and its panel's files. Its README is for people.
const RUNTIME = (path) => path === 'package.json' || path === 'extension.js' || path.startsWith('media/');
const git = (...args) => execFileSync('git', ['-C', checkout, ...args], { maxBuffer: 1 << 26 });
const listed = git('ls-tree', '-r', '--name-only', commit, FOLDER + '/').toString('utf8').split('\n').filter(Boolean).map((path) => path.slice(FOLDER.length + 1)).filter(RUNTIME).sort();
const files = listed.map((path) => { const bytes = new Uint8Array(git('show', `${commit}:${FOLDER}/${path}`)); return { path, kappa: kappa(bytes), bytes: bytes.length }; });
const manifest = JSON.parse(git('show', `${commit}:${FOLDER}/package.json`).toString('utf8'));
const pins = {
  schema: 'prism-ide/holospace-agent-pins/1',
  note: "The Holospace Agent (Holospace's shell/ide-extension), loaded as a built-in web extension when Prism IDE is opened from a holospace over holospace-ide/1. Each file is published beside the page only when its bytes derive to the BLAKE3 label here, and the page admits each by the same label before the workbench reads it. Written by tools/holospace-agent-pin.mjs from the commit named; a newer extension is taken by a pull request that runs it again.",
  from: `https://raw.githubusercontent.com/Hologram-Technologies/holospace/${commit}/${FOLDER}/`,
  repository: 'https://github.com/Hologram-Technologies/holospace',
  commit,
  id: `${manifest.publisher}.${manifest.name}`.toLowerCase(),
  version: manifest.version,
  files,
};
const out = join(dirname(fileURLToPath(import.meta.url)), 'holospace-agent-pins.json');
writeFileSync(out, JSON.stringify(pins, null, 1) + '\n');
console.log(`${pins.id} ${pins.version}: ${files.length} files, ${files.reduce((n, f) => n + f.bytes, 0)} bytes, from ${commit.slice(0, 12)}`);
