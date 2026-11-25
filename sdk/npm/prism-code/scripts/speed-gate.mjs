// The arcade starter, end to end, timed against the plan's budget (docs: one prompt to a running Prism app).
//
//   node scripts/speed-gate.mjs [--markdown]
//
// init, then the arcade starter (Lumen) under its own module names, then each step an author repeats: check, eval,
// build cold, build with nothing changed, check with nothing changed, build after a page edit, and run until it
// serves. A step that fails fails the gate (exit 1). A time over its budget is reported, never asserted: timings are
// open claims, measured on the machine that ran this, and only the steps' outcomes are judged.
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/prism-code.mjs', import.meta.url));
const STARTER = new URL('../test/fixtures/starters/arcade-app/src/', import.meta.url);
const markdown = process.argv.includes('--markdown');
// The budget the plan sets for each step an author repeats, in milliseconds; null where none is set.
const BUDGET = { init: 4000, eval: 1000, 'build, cold': null, 'build, nothing changed': 1000, 'check, nothing changed': 500, 'build, page edit': 1000, 'run, until it serves': 1000 };

const root = mkdtempSync(join(tmpdir(), 'prism-speed-'));
const env = { ...process.env, PRISM_CODE_ANY_VERSION: '1' };
const rows = [];
let failed = false;

function step(name, args, { cwd = root } = {}) {
  const started = performance.now();
  const ran = spawnSync(process.execPath, [BIN, ...args], { cwd, env, encoding: 'utf8', timeout: 600000 });
  const ms = Math.round(performance.now() - started);
  const ok = ran.status === 0;
  if (!ok) failed = true;
  const said = `${ran.stdout}\n${ran.stderr}`.split('\n').filter((line) => /error|refused|failed/i.test(line));
  rows.push({ name, ms, ok, why: ok ? '' : said.slice(0, 3).join(' | ').trim() });
  return ran;
}

/** `run` until its server answers, then stop it: the time an author waits for the app. */
async function runUntilServing(cwd) {
  const started = performance.now();
  const child = spawn(process.execPath, [BIN, 'run', '--no-open', '--port', '0'], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  const url = await new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 120000);
    child.stdout.on('data', (d) => {
      out += d;
      const found = /at (http:\/\/[^\s]+)/.exec(out);
      if (found) { clearTimeout(timer); resolve(found[1]); }
    });
    child.on('exit', () => { clearTimeout(timer); resolve(null); });
  });
  let ok = false;
  if (url) ok = (await fetch(url).then((r) => r.ok).catch(() => false));
  const ms = Math.round(performance.now() - started);
  const exited = new Promise((done) => (child.exitCode !== null ? done() : child.once('exit', done)));
  child.kill();
  await exited;
  if (!ok) failed = true;
  rows.push({ name: 'run, until it serves', ms, ok, why: ok ? '' : out.trim().split('\n').slice(-2).join(' | ') });
}

try {
  step('init', ['init', root]);
  // The arcade starter in place of the template's contract checker, as the standalone tests set it up.
  const src = join(root, 'app', 'src');
  rmSync(join(src, 'Contract.lex.tex'));
  for (const file of readdirSync(STARTER)) writeFileSync(join(src, file), readFileSync(new URL(file, STARTER)));
  const ids = readFileSync(join(root, 'model', 'ids.toml'), 'utf8');
  writeFileSync(join(root, 'model', 'ids.toml'), `${ids.slice(0, ids.indexOf('[[id]]'))}[[id]]\nid = "AP-01"\nlevel = "build"\nsuite = "app"\nstatement = "The first guarantee holds"\ntheorems = ["Game.tunnel_keeps_board"]\n`);
  rmSync(join(root, 'features', 'suites', 'contract.feature'));
  writeFileSync(join(root, 'features', 'suites', 'app.feature'), 'Feature: app\n\n  @AP-01 @build\n  Scenario: The first guarantee holds\n    Given the model in app/src\n    When prism-code check has the kernel prove it\n    Then it holds\n');
  // The register changed, so the first build writes CONFORMANCE.md from it; check compares and writes nothing.
  step('eval', ['eval', 'new']);
  step('build, cold', ['build']);
  step('build, nothing changed', ['build']);
  step('check, nothing changed', ['check']);
  const page = join(root, 'app', 'view', 'index.html');
  writeFileSync(page, `${readFileSync(page, 'utf8')}<!-- an edit -->\n`);
  step('build, page edit', ['build']);
  await runUntilServing(root);
} finally {
  // A process that just exited can hold its folder a moment longer on Windows; the gate's verdict does not wait on it.
  try {
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch (error) {
    console.error(`speed gate: ${root} is left behind (${error.code})`);
  }
}

const seconds = (ms) => `${(ms / 1000).toFixed(2)} s`;
const lines = ['| Step | Time | Budget | |', '|---|---|---|---|'];
for (const r of rows) {
  const budget = BUDGET[r.name] ?? null;
  const verdict = !r.ok ? `FAILED: ${r.why}` : budget === null ? '' : r.ms <= budget ? 'within' : 'over budget';
  lines.push(`| ${r.name} | ${seconds(r.ms)} | ${budget === null ? '' : seconds(budget)} | ${verdict} |`);
  if (r.ok && budget !== null && r.ms > budget && process.env.GITHUB_ACTIONS) console.error(`::warning title=speed gate::${r.name} took ${seconds(r.ms)}, over its budget of ${seconds(budget)}`);
}
const text = `${markdown ? '### Speed gate: the arcade starter, end to end\n\nTimes are measured on this runner and are open claims; only the outcomes are judged.\n\n' : ''}${lines.join('\n')}\n`;
process.stdout.write(text);
if (markdown && process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
process.exitCode = failed ? 1 : 0;
