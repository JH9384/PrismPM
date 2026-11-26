#!/usr/bin/env node
// Rebuilds a reference app of the design system from nothing but prism-code: `init` a fresh project, lay this
// folder's files over it (the model, the page, the theme and the ledgers that name the model's theorems), then check,
// build and verify. Usage: node examples/design/build.mjs <chess|klondike|budget|messenger> <out-dir> [<prism-code.mjs>]
// With no third argument it runs this repository's prism-code; `npx prism-code@latest` gives the published one.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const [name, outDir, cli = fileURLToPath(new URL('../../sdk/npm/prism-code/bin/prism-code.mjs', import.meta.url))] = process.argv.slice(2);
const apps = readdirSync(here, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
if (!apps.includes(name) || !outDir) {
  console.error(`usage: node examples/design/build.mjs <${apps.join('|')}> <out-dir> [<prism-code.mjs>]`);
  process.exit(64);
}
const out = resolve(outDir);
if (existsSync(out)) rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const run = (args, cwd) => {
  const r = spawnSync(process.execPath, [cli, ...args], { cwd, stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
// Named for the reference app, so the module prefix its model's entry root names is the one init writes.
run(['init', out, '--no-skill', '--name', name], process.cwd());
// The starter page goes: the reference app's page replaces it whole.
rmSync(join(out, 'app', 'view'), { recursive: true, force: true });
for (const entry of readdirSync(join(here, name), { withFileTypes: true })) {
  if (entry.name === 'README.md') continue;
  cpSync(join(here, name, entry.name), join(out, entry.name), { recursive: true, force: true });
}
run(['lock'], out);
run(['check', '--json'], out);
run(['build', '--json'], out);
run(['verify', '--json'], out);
