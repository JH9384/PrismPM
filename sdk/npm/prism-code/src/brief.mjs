/**
 * The app's brief, `model/brief.toml` (`prism/brief/1`): what makes a proved app worth trusting, held as gates.
 *
 * The registers say what an app guarantees. The brief adds what makes those guarantees bite, from how the best Prism
 * apps were briefed: one thesis, every threshold tested on both sides, the facts the page must never hold, and for
 * each guarantee a plausible bug the model must catch. It is optional; a project without it is judged as before.
 *
 *   thesis, audience  one sentence each: what the app proves and for whom. Read by people, never judged.
 *   [[limit]]         name, value, and the requests `below`, `at` and `above` it. Each request must be an acceptance
 *                     vector the model states (brief.limit-untested), so an earlier guard never hides a later one.
 *   [[constant]]      name and value: a fact of the model (a payout, a set of numbers) the page must not hold.
 *   [[defect]]        guarantee (a registered ID), defect (the bug in words), and the edit that plants it: file
 *                     (from the workspace root), find (text that occurs exactly once) and replace. `prism-code defects`
 *                     plants each in a copy and requires the model to refuse it (brief.defect-missed).
 *
 * The page check (brief.page-decides): a limit's or constant's value written as a literal in the app's page scripts
 * means the page decides what the model should. `page_may_show = "<why>"` on a row waives it, with the reason kept.
 *
 * No network, no Node beyond reading files: `checkBrief` judges files and the vectors it is handed.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismCodeError } from './errors.mjs';
import { parseRegister } from './contract.mjs';

const coded = (error) => ({ code: error.code, message: error.message });

export const BRIEF_SCHEMA = 'prism/brief/1';
export const BRIEF_FILE = 'model/brief.toml';

const issue = (error, extra) => ({ ...coded(error), file: BRIEF_FILE, line: null, ...extra });

/** `{ brief, diagnostics }`: the brief of the workspace at `root`, null when it has none or it cannot be read. */
export function readBrief(root) {
  const path = join(root, BRIEF_FILE);
  if (!existsSync(path)) return { brief: null, diagnostics: [] };
  let brief;
  try {
    brief = parseRegister(readFileSync(path, 'utf8'));
  } catch (error) {
    return { brief: null, diagnostics: [issue(new PrismCodeError('brief.schema', `${BRIEF_FILE} cannot be read: ${error.message}`), { remediation: 'Repair it; it is TOML.' })] };
  }
  const diagnostics = [];
  const bad = (message) => diagnostics.push(issue(new PrismCodeError('brief.schema', message), { remediation: `Write ${BRIEF_FILE} as ${BRIEF_SCHEMA}: thesis, audience, then [[limit]], [[constant]] and [[defect]] rows.` }));
  if (brief.schema !== BRIEF_SCHEMA) bad(`${BRIEF_FILE} has schema ${JSON.stringify(brief.schema)}, not ${BRIEF_SCHEMA}.`);
  const rows = (key) => (brief[key] === undefined ? [] : Array.isArray(brief[key]) ? brief[key] : (bad(`${key} must be a list of [[${key}]] rows.`), []));
  const limits = rows('limit');
  const constants = rows('constant');
  const defects = rows('defect');
  for (const [i, l] of limits.entries()) {
    if (typeof l.name !== 'string' || !l.name) bad(`limit ${i + 1} has no name.`);
    if (!Number.isInteger(l.value) && typeof l.value !== 'string') bad(`limit ${l.name ?? i + 1} has no value.`);
    for (const side of ['below', 'at', 'above']) if (typeof l[side] !== 'string') bad(`limit ${l.name ?? i + 1} has no \`${side}\` request.`);
  }
  for (const [i, c] of constants.entries()) {
    if (typeof c.name !== 'string' || !c.name) bad(`constant ${i + 1} has no name.`);
    if (!Number.isInteger(c.value) && typeof c.value !== 'string') bad(`constant ${c.name ?? i + 1} has no value.`);
  }
  for (const [i, d] of defects.entries()) {
    for (const key of ['guarantee', 'defect', 'file', 'find', 'replace']) if (typeof d[key] !== 'string') bad(`defect ${i + 1} has no \`${key}\`.`);
  }
  return { brief: { thesis: brief.thesis ?? null, audience: brief.audience ?? null, limits, constants, defects }, diagnostics };
}

/** A page script's code, comments removed, so a number in a comment is not a decision. */
const code = (text) => text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:"'`\\])\/\/[^\n]*/g, '$1');

/** Whether `value` is written as a literal in `source`: a number as a whole token, a string as a quoted text. */
export function holdsLiteral(source, value) {
  if (Number.isInteger(value)) return new RegExp(`(?<![\\w.$])${value}(?![\\w.])`).test(source);
  const escaped = String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(["'\`])${escaped}\\1`).test(source);
}

/**
 * The diagnostics of a brief against the model's stated vectors (`requests`, the request texts) and the page in
 * `viewDir`: limits with an untested side, values the page holds, defects that cannot be planted.
 */
export function checkBrief(root, brief, { requests = [], viewDir = null } = {}) {
  const diagnostics = [];
  const stated = new Set(requests);
  for (const l of brief.limits) {
    const missing = ['below', 'at', 'above'].filter((side) => typeof l[side] === 'string' && !stated.has(l[side]));
    if (missing.length) diagnostics.push(issue(new PrismCodeError('brief.limit-untested', `The limit "${l.name}" (${l.value}) has no acceptance vector for its request ${missing.map((s) => `\`${s}\``).join(', ')}: ${missing.map((s) => JSON.stringify(l[s]).slice(0, 60)).join(', ')}.`), { remediation: 'State an acceptance vector for each: one below, one at and one above every threshold, so an earlier guard never hides a later one. prism-code eval --as-vector "<request>" writes it.' }));
  }
  const scripts = viewDir && existsSync(viewDir) ? readdirSync(viewDir).filter((f) => /\.m?js$/.test(f)).map((f) => [f, code(readFileSync(join(viewDir, f), 'utf8'))]) : [];
  for (const row of [...brief.limits.map((r) => ({ ...r, kind: 'limit' })), ...brief.constants.map((r) => ({ ...r, kind: 'constant' }))]) {
    if (typeof row.page_may_show === 'string' && row.page_may_show.trim()) continue;
    for (const [file, source] of scripts) {
      if (holdsLiteral(source, row.value)) diagnostics.push(issue(new PrismCodeError('brief.page-decides', `The page's ${file} holds the ${row.kind} "${row.name}" (${row.value}) as a literal: the page would decide what the model decides.`), { file: `app/view/${file}`, remediation: `Draw it from the model's answer instead. If the page only shows it and never decides with it, say why in page_may_show on the ${row.kind}.` }));
    }
  }
  for (const d of brief.defects) {
    const path = join(root, d.file ?? '');
    const text = d.file && existsSync(path) ? readFileSync(path, 'utf8') : null;
    const count = text === null ? 0 : text.split(d.find).length - 1;
    if (count !== 1) diagnostics.push(issue(new PrismCodeError('brief.defect-unplantable', `The defect "${d.defect}" cannot be planted: ${text === null ? `${d.file} is not a file of the workspace` : `its \`find\` text occurs ${count} times in ${d.file}, not once`}.`), { remediation: 'Make `find` a text that occurs exactly once in the file, so the defect is planted where it is meant.' }));
  }
  return diagnostics;
}

/** The text of the brief, as `prism-code brief` writes it: what is proved, stated, tested and open, row by row. */
export function renderBrief({ name, brief, ids = [], claims = [], proved = null, defectsRun = null }) {
  const lines = [`# ${name ?? 'The app'}: its brief`, '', 'Written by `prism-code brief` from the registers in `model/`. Edit those, not this file.', ''];
  if (brief?.thesis) lines.push(`**Thesis.** ${brief.thesis}`, '');
  if (brief?.audience) lines.push(`**For.** ${brief.audience}`, '');
  const statusOf = (row) => {
    if (row.level === 'open') return 'open';
    if (row.level === 'some-true') return 'cited';
    const theorems = Array.isArray(row.theorems) ? row.theorems : [];
    if (!theorems.length) return 'stated, no theorem';
    if (proved === null) return 'stated, not checked yet';
    return theorems.every((t) => proved.has(t)) ? 'proved' : 'stated, not proved';
  };
  const guarantees = ids.filter((r) => !r.failure);
  const refusals = ids.filter((r) => r.failure);
  if (guarantees.length) {
    lines.push('## Guarantees', '', '| ID | Status | Statement | Theorems |', '|---|---|---|---|');
    for (const r of guarantees) lines.push(`| ${r.id} | ${statusOf(r)} | ${String(r.statement ?? '').replace(/\|/g, '\\|')} | ${(r.theorems ?? []).join(', ')} |`);
    lines.push('');
  }
  if (refusals.length) {
    lines.push('## Refusals', '', '| ID | Status | Refused with |', '|---|---|---|');
    for (const r of refusals) lines.push(`| ${r.id} | ${statusOf(r)} | ${String(r.failure).replace(/\|/g, '\\|')} |`);
    lines.push('');
  }
  if (brief?.limits.length) {
    lines.push('## Limits, tested on both sides', '', '| Limit | Value | Below | At | Above |', '|---|---|---|---|---|');
    for (const l of brief.limits) lines.push(`| ${l.name} | ${l.value} | \`${String(l.below).slice(0, 40)}\` | \`${String(l.at).slice(0, 40)}\` | \`${String(l.above).slice(0, 40)}\` |`);
    lines.push('');
  }
  if (brief?.constants.length) {
    lines.push('## Facts the page never decides', '', ...brief.constants.map((c) => `- ${c.name}: ${c.value}${c.page_may_show ? ` (shown only: ${c.page_may_show})` : ''}`), '');
  }
  if (brief?.defects.length) {
    const result = new Map((defectsRun?.results ?? []).map((r) => [r.defect, r]));
    lines.push('## Defects the model must catch', '', '| Guarantee | Defect | Last run |', '|---|---|---|');
    for (const d of brief.defects) {
      const r = result.get(d.defect);
      lines.push(`| ${d.guarantee} | ${d.defect} | ${r ? (r.caught ? `caught by ${r.by.join(', ').slice(0, 80)}` : '**missed**') : 'not run: prism-code defects'} |`);
    }
    lines.push('');
  }
  const open = [...ids.filter((r) => r.level === 'open'), ...claims.filter((c) => c.level === 'open')];
  if (open.length) lines.push('## Open: measured or assumed, never proved', '', ...open.map((c) => `- ${c.id}: ${c.statement ?? c.claim ?? ''}`), '');
  return `${lines.join('\n').trimEnd()}\n`;
}
