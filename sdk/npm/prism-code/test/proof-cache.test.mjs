// A model's proofs kept and shared by κ (src/journey/proof-cache.mjs): a bundle found once is judged by Lean's kernel
// in place of finding the proofs again, and a bundle that is not the model's proofs is set aside, never believed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bindLines, inadmissible, numbering, proofsBundle, proofsKey, readBundle } from '../src/journey/proof-cache.mjs';
import { LOWERING_LABEL, kernelRecord, proveSnapshot } from '../src/journey/prove-core.mjs';
import { openModelKernel, proofsHere } from '../src/journey/model-prove.mjs';

const kernelPath = fileURLToPath(new URL('../../lean-prover/kernel-path/', import.meta.url));
const here = existsSync(join(kernelPath, 'library', 'base.ndjson.gz'));
const skip = !here && 'no lean-prover package beside this one';
const snapshot = (name) => JSON.parse(readFileSync(join(kernelPath, 'test', 'model', `${name}-snapshot.json`), 'utf8'));
const enc = new TextEncoder();
const dec = new TextDecoder();
const A = `blake3:${'a'.repeat(64)}`;
const B = `blake3:${'b'.repeat(64)}`;
const C = `blake3:${'c'.repeat(64)}`;

let opened = null;
const kernel = () => {
  opened ??= (() => {
    const dir = mkdtempSync(join(tmpdir(), 'model-kernel-'));
    copyFileSync(join(kernelPath, 'kernel', 'lean-kernel.mjs'), join(dir, 'lean-kernel.mjs'));
    copyFileSync(join(kernelPath, 'kernel', 'lean-kernel.wasm.gz'), join(dir, 'lean-kernel.wasm.gz'));
    copyFileSync(join(kernelPath, 'library', 'base.ndjson.gz'), join(dir, 'base.ndjson.gz'));
    return openModelKernel({ env: { PRISM_MODEL_KERNEL_DIR: dir, PRISM_KAPPA_DIR: mkdtempSync(join(tmpdir(), 'kappa-')) } });
  })();
  return opened;
};
/** Proofs kept in memory, as a store keeps them by key. */
const memory = () => {
  const kept = new Map();
  return { kept, get: (key) => kept.get(key) ?? null, put: (key, bytes) => { kept.set(key, bytes); } };
};
/** One bundle, its lines changed by `edit`. */
const altered = (bytes, edit) => {
  const bundle = JSON.parse(dec.decode(bytes));
  bundle.lines = edit(bundle.lines);
  return enc.encode(JSON.stringify(bundle));
};

test("a model's proofs are kept under one key: its semantic_id, the kernel, its library and the lowering", () => {
  const key = proofsKey({ semanticId: 'f'.repeat(64), kernel: A, library: B, lowering: C });
  assert.match(key, /^blake3:[0-9a-f]{64}$/);
  assert.equal(proofsKey({ semanticId: 'f'.repeat(64), kernel: A, library: B, lowering: C }), key);
  assert.notEqual(proofsKey({ semanticId: 'e'.repeat(64), kernel: A, library: B, lowering: C }), key);
  assert.notEqual(proofsKey({ semanticId: 'f'.repeat(64), kernel: B, library: A, lowering: C }), key);
  assert.equal(proofsKey({ semanticId: 'not an id', kernel: A, library: B, lowering: C }), null);
  const bytes = proofsBundle({ key, semanticId: 'f'.repeat(64), kernel: A, library: B, lowering: C, theorems: ['M.b', 'M.a'], lines: '' });
  assert.deepEqual(readBundle(bytes, key), { theorems: ['M.a', 'M.b'], lines: '' });
  assert.equal(readBundle(bytes, proofsKey({ semanticId: 'e'.repeat(64), kernel: A, library: B, lowering: C })), null, 'a bundle of another key is none');
  assert.equal(readBundle(enc.encode('not json'), key), null);
});

test('a proof may add names, levels, expressions and theorems after the declarations, and nothing else', () => {
  const top = { in: 10, il: 2, ie: 20 };
  assert.equal(inadmissible('{"in":11,"str":{"pre":0,"str":"x"}}\n{"ie":21,"bvar":0}\n{"thm":{"all":[11],"levelParams":[],"name":11,"type":21,"value":21}}\n', top), null);
  assert.match(inadmissible('{"def":{"all":[1],"hints":"abbrev","levelParams":[],"name":1,"safety":"safe","type":1,"value":1}}', top), /declares def/);
  assert.match(inadmissible('{"axiom":{"levelParams":[],"name":1,"type":1,"isUnsafe":false}}', top), /declares axiom/);
  assert.match(inadmissible('{"ie":20,"bvar":0}', top), /not new/, 'an index the declarations hold is not taken again');
  assert.match(inadmissible('{"ie":22,"bvar":0}\n{"ie":21,"bvar":1}', top), /not new/, 'indices only rise');
  assert.match(inadmissible('{"thm":{"all":[1],"levelParams":[2],"name":1,"type":1,"value":1}}', top), /not one the emitter writes/);
  assert.match(inadmissible('[1]', top), /not an object/);
});

test('each theorem given is bound to the statement the lowering declared for it', () => {
  const library = { names: ['', 'M', 'M.t', 'LexStmt', 'LexStmt.M', 'LexStmt.M.t'], maxIn: 5, maxIl: 0, maxIe: 9 };
  const text = bindLines(['M.t'], numbering(library, ''));
  const lines = text.trim().split('\n').map((line) => JSON.parse(line));
  const thm = lines.at(-1).thm;
  const names = numbering(library, text).names;
  assert.equal(names.get(thm.name), 'LexBind.M.t');
  const expr = (ix) => lines.find((line) => line.ie === ix).const;
  assert.equal(names.get(expr(thm.type).name), 'LexStmt.M.t');
  assert.equal(names.get(expr(thm.value).name), 'M.t');
});

test("proofs found once are kept by the model's key, then judged by the kernel instead of found again", { skip }, async () => {
  const k = await kernel();
  for (const name of ['loan', 'seat', 'template-contract']) {
    const s = snapshot(name);
    const proofs = memory();
    const found = await proveSnapshot(s, k, { proofs });
    assert.equal(found.ok, true, name);
    assert.equal(found.given, 0);
    assert.equal(proofs.kept.size, 1, 'one bundle for the model');
    const [key] = proofs.kept.keys();
    assert.equal(key, proofsKey({ semanticId: s.semantic_id, kernel: k.labels.kernel, library: k.labels.library, lowering: LOWERING_LABEL }));
    const given = await proveSnapshot(s, k, { proofs });
    assert.equal(given.ok, true);
    assert.equal(given.given, found.theorems.length, `${name}: every theorem proved by the proofs kept`);
    assert.deepEqual(given.theorems.map((t) => [t.name, t.status, t.axioms]), found.theorems.map((t) => [t.name, t.status, t.axioms]), 'the same verdicts');
    // The record a holo carries is the same bytes either way: a bundle holds only proofs this prover finds.
    assert.deepEqual(await kernelRecord(s, k, { proofs }), await kernelRecord(s, k));
  }
});

test('a bundle that is not the model\'s proofs is set aside and the proofs are found again', { skip }, async () => {
  const k = await kernel();
  const s = snapshot('seat');
  const proofs = memory();
  await proveSnapshot(s, k, { proofs });
  const [[, bytes]] = proofs.kept;
  const given = (b) => ({ get: () => b });
  const lines = JSON.parse(dec.decode(bytes)).lines.trim().split('\n');
  const entries = lines.filter((line) => !line.includes('"thm"'));
  const thms = lines.filter((line) => line.includes('"thm"')).map((line) => JSON.parse(line));
  // The theorems, moved after every entry so each still names what is declared, with two statements and proofs swapped:
  // each is a true theorem, of another statement than the one its name stands for.
  const swapped = altered(bytes, () => {
    const t = thms.map((x) => structuredClone(x));
    const last = t.length - 1;
    [t[0].thm.type, t[last].thm.type, t[0].thm.value, t[last].thm.value] = [t[last].thm.type, t[0].thm.type, t[last].thm.value, t[0].thm.value];
    return `${[...entries, ...t.map((x) => JSON.stringify(x))].join('\n')}\n`;
  });
  const moved = altered(bytes, () => `${[...entries, ...thms.map((x) => JSON.stringify(x))].join('\n')}\n`);
  const cases = [
    ['an axiom', altered(bytes, (l) => l.replace('"thm"', '"axiom"')), /may not/],
    ['another statement under its name', swapped, /refused/],
    ['a theorem left out', altered(bytes, (l) => l.split('\n').filter((line, i, all) => line !== all.filter((x) => x.includes('"thm"')).at(-1)).join('\n')), /refused|reported nothing/],
    ['not a bundle', enc.encode('{}'), /not a bundle/],
  ];
  for (const [what, b, why] of cases) {
    const r = await proveSnapshot(s, k, { proofs: given(b) });
    assert.equal(r.ok, true, `${what}: found again, and proved`);
    assert.equal(r.given, 0, what);
    assert.match(r.setAside, why, what);
  }
  // The same theorems, only moved: still each its own statement, and taken.
  const r = await proveSnapshot(s, k, { proofs: given(moved) });
  assert.equal(r.given, r.theorems.length);
  assert.equal(r.setAside, undefined);
});

test("this machine keeps a model's proofs as a Prism store lays them out, and re-derives every read", { skip }, async () => {
  const k = await kernel();
  const env = { PRISM_KAPPA_DIR: mkdtempSync(join(tmpdir(), 'kappa-')), PRISM_HOME: mkdtempSync(join(tmpdir(), 'home-')) };
  const noFetch = async (url) => { throw new Error(`a request was made: ${url}`); };
  const proofs = proofsHere({ env, fetch: noFetch });
  assert.deepEqual(proofs.stores, [], 'no store is known, so nothing is asked');
  const s = snapshot('loan');
  await proveSnapshot(s, k, { proofs });
  const key = proofsKey({ semanticId: s.semantic_id, kernel: k.labels.kernel, library: k.labels.library, lowering: LOWERING_LABEL });
  const kept = proofs.kept(key);
  assert.ok(kept);
  assert.equal(readFileSync(join(env.PRISM_KAPPA_DIR, 'proofs', 'derived', key.slice(7)), 'utf8'), kept.label);
  const again = await proveSnapshot(s, k, { proofs: proofsHere({ env, fetch: noFetch }) });
  assert.equal(again.given, again.theorems.length);
  assert.equal(proofs.asked, 0);
});
