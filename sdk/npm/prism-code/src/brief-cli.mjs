/**
 * `prism-code brief` and `prism-code defects`: the brief (brief.mjs) as a page people read and as defects the model
 * must catch.
 *
 *   brief     writes BRIEF.md at the workspace root from model/ids.toml, model/ledger.toml and model/brief.toml: each
 *             guarantee marked proved (by the last build's kernel), stated or open, each refusal, each limit with its
 *             three examples, the facts the page never holds, and each defect with what caught it when last run.
 *   defects   plants each [[defect]] in a copy of the workspace, runs check and every stated example there, and
 *             requires the model to refuse it. A defect the model does not refuse is brief.defect-missed: the
 *             guarantee it names does not bite. The results are kept for brief, under the model's .prism/cache.
 *
 * Both read files and run the same check and eval as the commands of those names; neither changes the model.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { PrismCodeError } from './errors.mjs';
import { contractRoot, parseRegister } from './contract.mjs';
import { BRIEF_FILE, readBrief, renderBrief } from './brief.mjs';

const describe = (error) => ({ code: error.code, message: error.message });

const SKIP = new Set(['.prism', '.lexlean', '.lake', 'node_modules', '.git', '.claude', '.agents']);
const DEFECTS_FILE = join('.prism', 'cache', 'defects.json');

/** `{ root, model }`: the template workspace at or above `path`, and its LexLean project folder. */
function workspaceOf(path) {
  const at = resolve(path ?? '.');
  const root = contractRoot(at, dirname(at));
  if (!root) throw new PrismCodeError('brief.workspace', `${at} is not inside a Prism workspace: there is no model/ids.toml here or above.`);
  const model = existsSync(join(root, 'app', 'lexlean.toml')) ? join(root, 'app') : root;
  return { root, model };
}

const register = (root, file) => {
  const path = join(root, 'model', file);
  return existsSync(path) ? parseRegister(readFileSync(path, 'utf8')) : {};
};

/** The theorems the last build's kernel proved for the model as it is now, or null when no build judged it. */
async function provedNow(root, model) {
  const cache = await import('./journey/build-cache.mjs');
  for (const salt of ['sources=true', 'sources=false']) {
    const kept = cache.keptModel(model, cache.buildKeys(root, model, { salt }).model);
    if (kept) return new Set((kept.theorems ?? []).filter((t) => String(t.status ?? 'proved').startsWith('proved')).map((t) => t.qualified ?? t.name));
  }
  return null;
}

/** `brief`: write BRIEF.md and resolve `{ code, report }` as the other model commands do. */
export async function modelBrief(path, { print = false } = {}) {
  const started = Date.now();
  const { root, model } = workspaceOf(path);
  const ids = register(root, 'ids.toml');
  const ledger = register(root, 'ledger.toml');
  const read = readBrief(root);
  const defectsPath = join(model, DEFECTS_FILE);
  const defectsRun = existsSync(defectsPath) ? JSON.parse(readFileSync(defectsPath, 'utf8')) : null;
  const name = /^\s*name\s*=\s*"([^"]*)"/m.exec(existsSync(join(root, 'prism.toml')) ? readFileSync(join(root, 'prism.toml'), 'utf8') : '')?.[1] ?? null;
  const proved = await provedNow(root, model);
  const text = renderBrief({ name, brief: read.brief, ids: ids.id ?? [], claims: ledger.claim ?? [], proved, defectsRun });
  const file = join(root, 'BRIEF.md');
  if (!print) writeFileSync(file, text);
  const rows = ids.id ?? [];
  const summary = {
    brief: relative(process.cwd(), file).split('\\').join('/') || 'BRIEF.md',
    hasBrief: read.brief !== null,
    guarantees: rows.filter((r) => !r.failure).length,
    refusals: rows.filter((r) => r.failure).length,
    proved: proved === null ? null : rows.filter((r) => Array.isArray(r.theorems) && r.theorems.length && r.theorems.every((t) => proved.has(t))).length,
    limits: read.brief?.limits.length ?? 0,
    defects: read.brief?.defects.length ?? 0,
    defectsCaught: defectsRun ? defectsRun.results.filter((r) => r.caught).length : null,
    text: print ? text : undefined,
  };
  return { code: read.diagnostics.length ? 1 : 0, report: { schema: 'prism/report/1', ok: !read.diagnostics.length, command: 'brief', durationMs: Date.now() - started, summary, diagnostics: read.diagnostics } };
}

/** `defects`: plant each defect in a copy, judge it there, and keep what caught each. */
export async function modelDefects(path, { log = () => {} } = {}) {
  const started = Date.now();
  const { root, model } = workspaceOf(path);
  const read = readBrief(root);
  if (!read.brief) throw new PrismCodeError('brief.missing', `There is no ${BRIEF_FILE} to read defects from; write one with [[defect]] rows (prism-code brief explains it).`);
  const { modelCheck, modelEval } = await import('./model-cli.mjs');
  // What the unchanged model says, so a defect is caught only by what it changes: the brief's own findings and a
  // diagnostic already there are no catch.
  const named = (x) => (x.id ? `${x.code} ${x.id}` : x.code);
  const judged = async (at) => {
    const checked = await modelCheck(at, {});
    const evaluated = await modelEval(at, { vectors: true });
    return {
      said: new Set(checked.report.diagnostics.filter((x) => !String(x.code).startsWith('brief.')).map(named)),
      differ: new Set(evaluated.report.diagnostics.filter((x) => x.code === 'eval.vector').map((x) => x.message)),
      faults: evaluated.code,
    };
  };
  const baseline = await judged(model);
  const results = [];
  for (const d of read.brief.defects) {
    const copy = mkdtempSync(join(tmpdir(), 'prism-defect-'));
    try {
      cpSync(root, copy, { recursive: true, filter: (src) => !SKIP.has(src.split(/[\\/]/).pop()) });
      const file = join(copy, d.file);
      const text = existsSync(file) ? readFileSync(file, 'utf8') : null;
      if (text === null || text.split(d.find).length !== 2) {
        results.push({ guarantee: d.guarantee, defect: d.defect, caught: false, planted: false, by: ['not planted: find must occur once in file'] });
        continue;
      }
      writeFileSync(file, text.replace(d.find, () => d.replace));
      log(`Planted "${d.defect}" (${d.guarantee}); checking the model with it.`);
      const now = await judged(join(copy, relative(root, model)));
      const by = [...now.said].filter((x) => !baseline.said.has(x)).slice(0, 6);
      const differ = [...now.differ].filter((x) => !baseline.differ.has(x)).length;
      if (differ) by.push(`${differ} acceptance vector${differ === 1 ? '' : 's'}`);
      results.push({ guarantee: d.guarantee, defect: d.defect, caught: by.length > 0, planted: true, by });
    } finally {
      rmSync(copy, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
  const kept = join(model, DEFECTS_FILE);
  mkdirSync(dirname(kept), { recursive: true });
  writeFileSync(kept, JSON.stringify({ schema: 'prism/defects-run/1', at: new Date().toISOString(), results }, null, 2));
  const missed = results.filter((r) => !r.caught);
  const diagnostics = missed.map((r) => ({ ...describe(r.planted ? new PrismCodeError('brief.defect-missed', `The defect "${r.defect}" was planted and the model still checks and answers every stated example as before: ${r.guarantee} does not catch it.`) : new PrismCodeError('brief.defect-unplantable', `The defect "${r.defect}" could not be planted: its find text does not occur exactly once.`)), file: BRIEF_FILE, line: null, severity: 'error', remediation: r.planted ? 'State the theorem or the example that this bug breaks, so the model refuses it; a guarantee that no plausible bug can break proves nothing.' : 'Make find a text that occurs exactly once in the file.' }));
  return { code: missed.length ? 1 : 0, report: { schema: 'prism/report/1', ok: !missed.length, command: 'defects', durationMs: Date.now() - started, summary: { defects: results.length, caught: results.length - missed.length, results }, diagnostics } };
}
