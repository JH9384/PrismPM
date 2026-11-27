// FIPS 180-4 SHA-256 and SHA-512 as primitives (sha256, sha512: Bytes to Bytes): the reference evaluator
// (src/journey/model-eval.mjs) and the evaluator guest each answer the standard's own examples and the NIST CAVP
// byte-oriented vectors (test/fixtures/sha2/cavp-byte.json), and the guest answers as the reference evaluator does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PRIMITIVES, modelProgram } from '../src/journey/model-eval.mjs';
import { EVALUATOR_GUEST, admitEvaluator, encodeProgram, linkGuest } from '../src/journey/model-guest.mjs';

const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const bytes = (h) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));
const text = (s) => new TextEncoder().encode(s);
const cavp = JSON.parse(readFileSync(new URL('fixtures/sha2/cavp-byte.json', import.meta.url), 'utf8'));

// FIPS 180-4's examples (NIST, "Examples with intermediate values"): one block, two blocks, and the empty message.
const EXAMPLES = {
  sha256: [
    ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
    ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
    ['abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq', '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'],
  ],
  sha512: [
    ['', 'cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e'],
    ['abc', 'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f'],
    ['abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu', '8e959b75dae313da8cf4f72814fc143f8f7779c6eb9f7fa17299aeadb6889018501d289e4900f7e4331b99dec4b5433ac7d329eeb6dd26545e96e55b874be909'],
  ],
};

for (const op of ['sha256', 'sha512']) {
  test(`${op}: the reference evaluator answers FIPS 180-4's examples, and a million a's`, () => {
    for (const [message, digest] of EXAMPLES[op]) assert.equal(hex(PRIMITIVES[op]([text(message)])), digest, JSON.stringify(message));
    const million = new Uint8Array(1_000_000).fill(0x61);
    const expected = op === 'sha256' ? 'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0' : 'e718483d0ce769644e2e42c7bc15b4638e1f98b13b2044285632a803afa973ebde0ff244877ea60a4cb0432ce577c31beb009c5c2c49aa2e4eadb217ad8cc09b';
    assert.equal(hex(PRIMITIVES[op]([million])), expected);
  });

  test(`${op}: the reference evaluator answers every CAVP byte-oriented vector it is given`, () => {
    assert.ok(cavp[op].length > 60);
    for (const [length, message, digest] of cavp[op]) {
      const m = bytes(message);
      assert.equal(m.length, length);
      assert.equal(hex(PRIMITIVES[op]([m])), digest, `Len = ${8 * length}`);
    }
  });
}

// A model whose dispatch is the digest of its request: the loan model with its dispatch body replaced.
const models = new URL('../../lean-prover/kernel-path/test/model/', import.meta.url);
const skip = !existsSync(fileURLToPath(new URL('loan-snapshot.json', models))) && 'no lean-prover package beside this one';
const digestModel = (op) => {
  const snap = JSON.parse(readFileSync(new URL('loan-snapshot.json', models), 'utf8'));
  const entry = snap.modules.find((m) => m.name === 'LoanApproval').semantic.declarations.find((d) => d.name === 'dispatch');
  entry.body = { kind: 'primitive', operation: op, arguments: [{ kind: 'var', name: 'value' }], result: { kind: 'bytes' } };
  return snap;
};

for (const op of ['sha256', 'sha512']) {
  test(`${op}: the evaluator guest answers FIPS 180-4's examples and every CAVP vector, as the reference evaluator does`, { skip }, async () => {
    const snap = digestModel(op);
    const evaluator = admitEvaluator(readFileSync(new URL(`../src/journey/${EVALUATOR_GUEST.file}`, import.meta.url)));
    const module = await WebAssembly.compile(linkGuest(evaluator, encodeProgram(snap).bytes));
    const reference = modelProgram(snap);
    const run = async (request) => {
      const { exports } = await WebAssembly.instantiate(module, {});
      const at = exports.holo_alloc(request.length);
      new Uint8Array(exports.memory.buffer, at, request.length).set(request);
      const answer = BigInt.asUintN(64, exports.holo_run(at, request.length));
      return new Uint8Array(exports.memory.buffer, Number(answer >> 32n), Number(answer & 0xffffffffn)).slice();
    };
    const cases = [...EXAMPLES[op].map(([m, d]) => [text(m), d]), ...cavp[op].map(([, m, d]) => [bytes(m), d])];
    for (const [message, digest] of cases) {
      const got = hex(await run(message));
      assert.equal(got, digest, `${message.length} bytes`);
      assert.equal(hex(reference.dispatch(message)), got);
    }
  });
}

// Jets: a definition whose closure has a jet's digest runs as the primitive in the guest, and as written in the
// reference evaluator, so guestAgrees compares the native code with the definition.
const withDefinition = (body) => {
  const snap = JSON.parse(readFileSync(new URL('loan-snapshot.json', models), 'utf8'));
  const module = snap.modules.find((m) => m.name === 'LoanApproval');
  const declarations = module.semantic.declarations;
  declarations.push({ kind: 'definition', name: 'digestOf', parameters: [{ name: 'value', type: { kind: 'bytes' } }], result: { kind: 'bytes' }, axioms: [], body });
  declarations.find((d) => d.name === 'dispatch').body = { kind: 'call', function: { module: 'LoanApproval', name: 'digestOf' }, arguments: [{ kind: 'var', name: 'value' }] };
  return snap;
};
const guestOf = async (snap, jets) => {
  const evaluator = admitEvaluator(readFileSync(new URL(`../src/journey/${EVALUATOR_GUEST.file}`, import.meta.url)));
  const module = await WebAssembly.compile(linkGuest(evaluator, encodeProgram(snap, { jets }).bytes));
  return async (request) => {
    const { exports } = await WebAssembly.instantiate(module, {});
    const at = exports.holo_alloc(request.length);
    new Uint8Array(exports.memory.buffer, at, request.length).set(request);
    const answer = BigInt.asUintN(64, exports.holo_run(at, request.length));
    return new Uint8Array(exports.memory.buffer, Number(answer >> 32n), Number(answer & 0xffffffffn)).slice();
  };
};
const requests = [text(''), text('abc'), bytes(cavp.sha256.at(-1)[1])];

test('a jet keyed by its closure digest runs natively, agrees with a definition that computes the same, and is seen when it does not', { skip }, async () => {
  const { closureDigest, guestAgrees } = await import('../src/journey/model-guest.mjs');
  // A definition that computes SHA-256 (here by the primitive itself): jetted, the guest still agrees.
  const right = withDefinition({ kind: 'primitive', operation: 'sha256', arguments: [{ kind: 'var', name: 'value' }], result: { kind: 'bytes' } });
  const rightDigest = closureDigest(modelProgram(right).reach, 'LoanApproval::digestOf');
  const agreed = await guestAgrees(right, await guestOf(right, { [rightDigest]: 'sha256' }), { requests });
  assert.deepEqual(agreed.differ, []);
  // A definition that is not SHA-256, jetted as if it were: the guest answers the digest, and guestAgrees sees it.
  const wrong = withDefinition({ kind: 'var', name: 'value' });
  const wrongDigest = closureDigest(modelProgram(wrong).reach, 'LoanApproval::digestOf');
  assert.notEqual(wrongDigest, rightDigest);
  const run = await guestOf(wrong, { [wrongDigest]: 'sha256' });
  assert.equal(hex(await run(text('abc'))), EXAMPLES.sha256[1][1]);
  const seen = await guestAgrees(wrong, run, { requests });
  assert.equal(seen.differ.length, requests.length);
  // The same jet table, keyed by the right digest only: the other definition is run as written, by name or not.
  const asWritten = await guestOf(wrong, { [rightDigest]: 'sha256' });
  assert.deepEqual(await asWritten(text('abc')), text('abc'));
});
