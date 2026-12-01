/**
 * The reference evaluator: a model's semantic snapshot (`lexlean snapshot`,
 * `lexlean/semantic-snapshot/2`) run as it stands, with no Lean, Rust or
 * WebAssembly compiled. It answers a request with the model's own `dispatch`
 * and replays the model's own acceptance vectors.
 *
 * It is the meaning a built guest is compared with, and what answers before
 * anything is built. It is tested, not proved: the terms are LexLean's, and
 * each primitive below follows the Lean definition LexLean's runtime gives it
 * (`LexLeanRuntime`, lexlean `language/runtime-1.2`), named beside it.
 *
 * A construct not covered here is refused by name before anything runs
 * (`uncovered`), never guessed. This file imports nothing, so a browser and a
 * worker run it as Node does.
 */

export const SNAPSHOT_SPEC = 'lexlean/semantic-snapshot/2';
/** The steps one request may take before it is refused: a model's recursion is bounded by its own fuel, this bounds a defect. */
export const STEP_LIMIT = 50_000_000;

/** A snapshot this evaluator does not run, or a request it stopped. `code` names why. */
export class ModelEvalRefused extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ModelEvalRefused';
    this.code = code;
  }
}
const refuse = (code, message) => { throw new ModelEvalRefused(code, message); };

// ---- Values. Nat and Int are BigInt; a fixed-width integer is a BigInt in its range; Bytes is a Uint8Array;
// ---- a String is a string; a Bool is a boolean; a record is { fields }; every constructor is { c, a }.

const none = Object.freeze({ c: 'Option.none', a: [] });
const some = (v) => ({ c: 'Option.some', a: [v] });
const NIL = Object.freeze({ c: 'List.nil', a: [] });
const cons = (h, t) => ({ c: 'List.cons', a: [h, t] });
const toArray = (list) => { const out = []; for (let l = list; l.c === 'List.cons'; l = l.a[1]) out.push(l.a[0]); return out; };
const fromArray = (items) => items.reduceRight((tail, head) => cons(head, tail), NIL);
const isBytes = (v) => v instanceof Uint8Array;
const isList = (v) => v !== null && typeof v === 'object' && (v.c === 'List.nil' || v.c === 'List.cons');

/** Structural equality: Lean's `==` on the types a model computes with. */
export function equal(a, b) {
  if (isBytes(a)) return isBytes(b) && a.length === b.length && a.every((x, i) => x === b[i]);
  if (a !== null && typeof a === 'object') {
    if (b === null || typeof b !== 'object') return false;
    if (a.c !== undefined) return a.c === b.c && a.a.length === b.a.length && a.a.every((x, i) => equal(x, b.a[i]));
    const keys = Object.keys(a.fields);
    return b.fields !== undefined && keys.length === Object.keys(b.fields).length && keys.every((k) => equal(a.fields[k], b.fields[k]));
  }
  return a === b;
}

const FIXED = Object.freeze({
  uint8: [0n, 255n], uint16: [0n, 65535n], uint32: [0n, 4294967295n], uint64: [0n, 18446744073709551615n],
  int8: [-128n, 127n], int16: [-32768n, 32767n], int32: [-2147483648n, 2147483647n], int64: [-9223372036854775808n, 9223372036854775807n],
});
const bits = (kind) => BigInt(kind.replace(/\D/g, ''));
/** `Fixed.fromInt`: the value modulo the width, in the type's range. */
const wrap = (kind, value) => (kind.startsWith('u') ? BigInt.asUintN(Number(bits(kind)), value) : BigInt.asIntN(Number(bits(kind)), value));
/** `checkedFromInt`: the value when the type holds it. */
const checked = (kind, value) => (value >= FIXED[kind][0] && value <= FIXED[kind][1] ? some(value) : none);
const hexBytes = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (b) => parseInt(b, 16));

// ---- The primitives. Each takes the evaluated arguments and the result type the snapshot states.

const optionOf = (result) => result.element ?? result.value ?? result.argument;
const arithmetic = (name, exact) => (a, result) => {
  if (result.kind === 'nat') return name === 'subtract' ? (a[0] > a[1] ? a[0] - a[1] : 0n) : exact(a); // Nat.sub truncates at zero
  if (result.kind === 'int') return exact(a);
  if (FIXED[result.kind]) return wrap(result.kind, exact(a)); // `-` and `*` on a fixed width wrap
  return refuse('eval.uncovered', `primitive ${name} at ${result.kind} is not covered`);
};
const checkedOp = (name, exact) => (a, result) => {
  const kind = optionOf(result)?.kind;
  if (!FIXED[kind]) return refuse('eval.uncovered', `primitive ${name} at ${kind} is not covered`);
  const value = exact(a, kind);
  return value === null ? none : checked(kind, value);
};
/** `Int.tdiv`: rounds toward zero, as BigInt division does. */
const divide = (a, result, op) => {
  if (result.kind !== 'nat' && result.kind !== 'int') return refuse('eval.uncovered', `primitive quotient at ${result.kind} is not covered`);
  return a[1] === 0n ? a[2] : op(a[0], a[1]); // a zero divisor answers the stated zero case
};
const bitwise = (name, op) => (a, result) => (FIXED[result.kind] ? wrap(result.kind, op(a)) : refuse('eval.uncovered', `primitive ${name} at ${result.kind} is not covered`));
const shift = (name, op) => (a, result) => {
  const kind = optionOf(result)?.kind;
  if (!FIXED[kind]) return refuse('eval.uncovered', `primitive ${name} at ${kind} is not covered`);
  return a[1] < bits(kind) ? some(wrap(kind, op(a[0], a[1]))) : none; // a shift of the width or more is refused
};

// ---- FIPS 180-4 (August 2015): SHA-256 (6.2) and SHA-512 (6.4), as LexLeanRuntime.sha256 and .sha512 define them.

const K256 = Uint32Array.from([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
const K512 = BigUint64Array.from([
  '428a2f98d728ae22', '7137449123ef65cd', 'b5c0fbcfec4d3b2f', 'e9b5dba58189dbbc', '3956c25bf348b538', '59f111f1b605d019', '923f82a4af194f9b', 'ab1c5ed5da6d8118', 'd807aa98a3030242', '12835b0145706fbe',
  '243185be4ee4b28c', '550c7dc3d5ffb4e2', '72be5d74f27b896f', '80deb1fe3b1696b1', '9bdc06a725c71235', 'c19bf174cf692694', 'e49b69c19ef14ad2', 'efbe4786384f25e3', '0fc19dc68b8cd5b5', '240ca1cc77ac9c65',
  '2de92c6f592b0275', '4a7484aa6ea6e483', '5cb0a9dcbd41fbd4', '76f988da831153b5', '983e5152ee66dfab', 'a831c66d2db43210', 'b00327c898fb213f', 'bf597fc7beef0ee4', 'c6e00bf33da88fc2', 'd5a79147930aa725',
  '06ca6351e003826f', '142929670a0e6e70', '27b70a8546d22ffc', '2e1b21385c26c926', '4d2c6dfc5ac42aed', '53380d139d95b3df', '650a73548baf63de', '766a0abb3c77b2a8', '81c2c92e47edaee6', '92722c851482353b',
  'a2bfe8a14cf10364', 'a81a664bbc423001', 'c24b8b70d0f89791', 'c76c51a30654be30', 'd192e819d6ef5218', 'd69906245565a910', 'f40e35855771202a', '106aa07032bbd1b8', '19a4c116b8d2d0c8', '1e376c085141ab53',
  '2748774cdf8eeb99', '34b0bcb5e19b48a8', '391c0cb3c5c95a63', '4ed8aa4ae3418acb', '5b9cca4f7763e373', '682e6ff3d6b2b8a3', '748f82ee5defb2fc', '78a5636f43172f60', '84c87814a1f0ab72', '8cc702081a6439ec',
  '90befffa23631e28', 'a4506cebde82bde9', 'bef9a3f7b2c67915', 'c67178f2e372532b', 'ca273eceea26619c', 'd186b8c721c0c207', 'eada7dd6cde0eb1e', 'f57d4f7fee6ed178', '06f067aa72176fba', '0a637dc5a2c898a6',
  '113f9804bef90dae', '1b710b35131c471b', '28db77f523047d84', '32caab7b40c72493', '3c9ebe0a15c9bebc', '431d67c49c100d4c', '4cc5d4becb3e42b6', '597f299cfc657e2a', '5fcb6fab3ad6faec', '6c44198c4a475817',
].map((x) => BigInt('0x' + x)));
/** The message padded (5.1.1, 5.1.2): one 1 bit, zeros, then its length in bits, big-endian, in the last `tail` bytes. */
const padded = (m, block, tail) => {
  const out = new Uint8Array(Math.ceil((m.length + 1 + tail) / block) * block);
  out.set(m); out[m.length] = 0x80;
  let bits = BigInt(m.length) * 8n;
  for (let i = out.length - 1; bits > 0n; i -= 1, bits >>= 8n) out[i] = Number(bits & 0xffn);
  return out;
};
const sha256 = (m) => {
  const h = Uint32Array.from([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const p = padded(m, 64, 8), view = new DataView(p.buffer), w = new Uint32Array(64);
  const r = (x, n) => (x >>> n) | (x << (32 - n));
  for (let at = 0; at < p.length; at += 64) {
    for (let t = 0; t < 16; t += 1) w[t] = view.getUint32(at + 4 * t);
    for (let t = 16; t < 64; t += 1) w[t] = (r(w[t - 2], 17) ^ r(w[t - 2], 19) ^ (w[t - 2] >>> 10)) + w[t - 7] + (r(w[t - 15], 7) ^ r(w[t - 15], 18) ^ (w[t - 15] >>> 3)) + w[t - 16];
    let [a, b, c, d, e, f, g, k] = h;
    for (let t = 0; t < 64; t += 1) {
      const t1 = (k + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K256[t] + w[t]) >>> 0;
      const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      k = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    [a, b, c, d, e, f, g, k].forEach((x, i) => { h[i] += x; });
  }
  const out = new Uint8Array(32), o = new DataView(out.buffer);
  h.forEach((x, i) => o.setUint32(4 * i, x));
  return out;
};
const sha512 = (m) => {
  const h = BigUint64Array.from(['6a09e667f3bcc908', 'bb67ae8584caa73b', '3c6ef372fe94f82b', 'a54ff53a5f1d36f1', '510e527fade682d1', '9b05688c2b3e6c1f', '1f83d9abfb41bd6b', '5be0cd19137e2179'].map((x) => BigInt('0x' + x)));
  const p = padded(m, 128, 16), view = new DataView(p.buffer), w = new BigUint64Array(80);
  const M = (1n << 64n) - 1n, r = (x, n) => ((x >> n) | (x << (64n - n))) & M;
  for (let at = 0; at < p.length; at += 128) {
    for (let t = 0; t < 16; t += 1) w[t] = view.getBigUint64(at + 8 * t);
    for (let t = 16; t < 80; t += 1) w[t] = (r(w[t - 2], 19n) ^ r(w[t - 2], 61n) ^ (w[t - 2] >> 6n)) + w[t - 7] + (r(w[t - 15], 1n) ^ r(w[t - 15], 8n) ^ (w[t - 15] >> 7n)) + w[t - 16];
    let [a, b, c, d, e, f, g, k] = h;
    for (let t = 0; t < 80; t += 1) {
      const t1 = (k + (r(e, 14n) ^ r(e, 18n) ^ r(e, 41n)) + ((e & f) ^ (~e & M & g)) + K512[t] + w[t]) & M;
      const t2 = ((r(a, 28n) ^ r(a, 34n) ^ r(a, 39n)) + ((a & b) ^ (a & c) ^ (b & c))) & M;
      k = g; g = f; f = e; e = (d + t1) & M; d = c; c = b; b = a; a = (t1 + t2) & M;
    }
    [a, b, c, d, e, f, g, k].forEach((x, i) => { h[i] += x; });
  }
  const out = new Uint8Array(64), o = new DataView(out.buffer);
  h.forEach((x, i) => o.setBigUint64(8 * i, x));
  return out;
};

export const PRIMITIVES = Object.freeze({
  subtract: arithmetic('subtract', (a) => a[0] - a[1]),
  multiply: arithmetic('multiply', (a) => a[0] * a[1]),
  negate: arithmetic('negate', (a) => -a[0]),
  quotient: (a, result) => divide(a, result, (x, y) => x / y),
  remainder: (a, result) => divide(a, result, (x, y) => x % y),
  checked_add: checkedOp('checked_add', (a) => a[0] + a[1]),
  checked_subtract: checkedOp('checked_subtract', (a) => a[0] - a[1]),
  checked_multiply: checkedOp('checked_multiply', (a) => a[0] * a[1]),
  checked_negate: checkedOp('checked_negate', (a) => -a[0]),
  checked_quotient: checkedOp('checked_quotient', (a) => (a[1] === 0n ? null : a[0] / a[1])),
  checked_convert: checkedOp('checked_convert', (a) => a[0]),
  bit_and: bitwise('bit_and', (a) => a[0] & a[1]),
  bit_or: bitwise('bit_or', (a) => a[0] | a[1]),
  bit_xor: bitwise('bit_xor', (a) => a[0] ^ a[1]),
  bit_not: bitwise('bit_not', (a) => ~a[0]),
  shift_left: shift('shift_left', (x, n) => x << n),
  shift_right: shift('shift_right', (x, n) => x >> n),
  to_nat: (a) => a[0],
  to_int: (a) => a[0],
  equal: (a) => equal(a[0], a[1]),
  append: (a) => {
    if (isBytes(a[0])) { const out = new Uint8Array(a[0].length + a[1].length); out.set(a[0]); out.set(a[1], a[0].length); return out; }
    if (isList(a[0])) return fromArray([...toArray(a[0]), ...toArray(a[1])]);
    return refuse('eval.uncovered', 'primitive append on this type is not covered');
  },
  length: (a) => {
    if (isBytes(a[0])) return BigInt(a[0].length);
    if (isList(a[0])) return BigInt(toArray(a[0]).length);
    if (typeof a[0] === 'string') return BigInt([...a[0]].length); // String.length counts characters
    return refuse('eval.uncovered', 'primitive length on this type is not covered');
  },
  index: (a) => {
    const items = isBytes(a[0]) ? a[0] : isList(a[0]) ? toArray(a[0]) : refuse('eval.uncovered', 'primitive index on this type is not covered');
    if (a[1] >= BigInt(items.length)) return none;
    const item = items[Number(a[1])];
    return some(isBytes(a[0]) ? BigInt(item) : item);
  },
  slice: (a) => {
    const items = isBytes(a[0]) ? a[0] : isList(a[0]) ? toArray(a[0]) : refuse('eval.uncovered', 'primitive slice on this type is not covered');
    if (a[1] + a[2] > BigInt(items.length)) return none; // start + count <= size, else none
    const part = items.slice(Number(a[1]), Number(a[1] + a[2]));
    return some(isBytes(a[0]) ? part : fromArray(part));
  },
  compare_bytes: (a) => { // `compare left.toList right.toList`: the first byte that differs, then the shorter first
    const n = Math.min(a[0].length, a[1].length);
    for (let i = 0; i < n; i += 1) if (a[0][i] !== a[1][i]) return { c: a[0][i] < a[1][i] ? 'Ordering.lt' : 'Ordering.gt', a: [] };
    return { c: a[0].length === a[1].length ? 'Ordering.eq' : a[0].length < a[1].length ? 'Ordering.lt' : 'Ordering.gt', a: [] };
  },
  utf8_encode: (a) => new TextEncoder().encode(a[0]),
  utf8_decode: (a) => { try { return some(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(a[0])); } catch { return none; } },
  sha256: (a) => sha256(a[0]),
  sha512: (a) => sha512(a[0]),
});

/** The term kinds this evaluator runs. A proposition (`eq`, `le`, `forall`, ...) states, it does not compute. */
export const TERMS = Object.freeze(['var', 'nat', 'integer', 'string', 'bytes', 'bool', 'unit', 'nil', 'cons', 'record', 'constructor', 'project', 'call', 'if', 'match', 'add', 'beq', 'ble', 'blt', 'and', 'or', 'not', 'let', 'pair', 'first', 'second', 'primitive']);
const BUILTIN = /^(List|Nat|Option|Bool|Ordering|Result)\./;
const CHILDREN = ['arguments', 'fields', 'branches'];
const SINGLE = ['head', 'tail', 'value', 'condition', 'then_value', 'else_value', 'scrutinee', 'left', 'right', 'body'];

/**
 * Read a snapshot as a program. Returns `{ semanticId, application, entry, uncovered, dispatch, acceptance, reach }`.
 * `application` is the model's `TextApplication` record as plain values. `uncovered` lists, by name, what the
 * entry reaches that is not run here; `dispatch` and `acceptance` refuse (`eval.uncovered`) while it is not empty.
 * `primitives` replaces the table above: a test plants a defect with it.
 */
export function modelProgram(snapshot, { primitives = PRIMITIVES, stepLimit = STEP_LIMIT } = {}) {
  if (snapshot?.spec !== SNAPSHOT_SPEC) refuse('eval.snapshot', `not a ${SNAPSHOT_SPEC}: ${snapshot?.spec}`);
  const modules = new Map(snapshot.modules.map((m) => [m.name, m]));
  const declared = new Map();
  for (const m of snapshot.modules) {
    for (const d of m.semantic.declarations) {
      declared.set(`${m.name}::${d.name}`, { d, module: m.name });
      for (const c of d.constructors ?? []) declared.set(`${m.name}::${d.name}.${c.name}`, { constructor: c, module: m.name });
    }
  }
  // An unqualified name is the module's own, else the first module its imports reach that declares it: lower.mjs reads names the same way.
  const resolve = (here, member) => {
    if (member.module) return `${member.module}::${member.name}`;
    const seen = new Set();
    const queue = [here];
    while (queue.length) {
      const m = queue.shift();
      if (seen.has(m) || !modules.has(m)) continue;
      seen.add(m);
      if (declared.has(`${m}::${member.name}`)) return `${m}::${member.name}`;
      queue.push(...(modules.get(m).imports ?? []));
    }
    return refuse('eval.snapshot', `${member.name} is not declared in ${here} or what it imports`);
  };
  const constructorName = (here, member) => (!member.module && BUILTIN.test(member.name) ? member.name : resolve(here, member));

  // The machine: a loop over an explicit stack, so a model's recursion depth is bounded by memory, not by the
  // host's call stack (a 1,024-byte session recurses a thousand deep, and a browser's stack is smaller than Node's).
  // STRICT terms evaluate their parts left to right, then `finish`; the rest decide which part runs after the first.
  const STRICT = {
    cons: (t) => [t.head, t.tail], pair: (t) => [t.left, t.right], first: (t) => [t.value], second: (t) => [t.value],
    record: (t) => t.fields.map((x) => x.value), project: (t) => [t.value], constructor: (t) => t.arguments,
    add: (t) => [t.left, t.right], beq: (t) => [t.left, t.right], ble: (t) => [t.left, t.right], blt: (t) => [t.left, t.right],
    not: (t) => [t.value], primitive: (t) => t.arguments, call: (t) => t.arguments,
  };
  const finish = (t, v, here) => {
    switch (t.kind) {
      case 'cons': return cons(v[0], v[1]);
      case 'pair': return { c: 'Prod.mk', a: v };
      case 'first': return v[0].a[0];
      case 'second': return v[0].a[1];
      case 'record': return { fields: Object.fromEntries(t.fields.map((x, i) => [x.field, v[i]])) };
      case 'project': return v[0].fields[t.field];
      case 'constructor': return { c: constructorName(here, t.constructor), a: v };
      case 'add': return v[0] + v[1];
      case 'beq': return equal(v[0], v[1]);
      case 'ble': return v[0] <= v[1];
      case 'blt': return v[0] < v[1];
      case 'not': return !v[0];
      default: return primitives[t.operation](v, t.result); // primitive
    }
  };
  const branchOf = (t, value, env, here) => {
    for (const branch of t.branches) {
      const name = constructorName(here, branch.constructor);
      const bind = (values) => branch.binders.reduce((scope, binder, i) => scope.set(binder, values[i]), new Map(env));
      if (typeof value === 'bigint') {
        if (name === 'Nat.zero' && value === 0n) return [branch.body, env];
        if (name === 'Nat.succ' && value > 0n) return [branch.body, bind([value - 1n])];
      } else if (typeof value === 'boolean') {
        if (name === (value ? 'Bool.true' : 'Bool.false')) return [branch.body, env];
      } else if (value.c === name) return [branch.body, bind(value.a)];
    }
    return refuse('eval.match', `no branch of a match in ${here} takes the value`);
  };

  let steps = 0;
  function run(term, environment, module) {
    const stack = [];
    let t = term, env = environment, here = module, value, down = true;
    for (;;) {
      if (down) {
        steps += 1;
        if (steps > stepLimit) refuse('eval.steps', `the request took more than ${stepLimit} steps`);
        down = false;
        switch (t.kind) {
          case 'var': value = env.get(t.name); break;
          case 'nat': case 'integer': value = BigInt(t.value); break;
          case 'string': value = t.value; break;
          case 'bytes': value = hexBytes(t.hex); break;
          case 'bool': value = t.value; break;
          case 'unit': value = null; break;
          case 'nil': value = NIL; break;
          case 'and': case 'or': stack.push({ t, env, here }); t = t.left; down = true; break;
          case 'if': stack.push({ t, env, here }); t = t.condition; down = true; break;
          case 'let': stack.push({ t, env, here }); t = t.value; down = true; break;
          case 'match': stack.push({ t, env, here }); t = t.scrutinee; down = true; break;
          default: {
            const parts = STRICT[t.kind] ? STRICT[t.kind](t) : refuse('eval.uncovered', `term ${t.kind} is not covered`);
            if (parts.length > 0) { stack.push({ t, env, here, parts, values: [] }); t = parts[0]; down = true; break; }
            // Nothing to evaluate first: a call of no arguments runs its body, anything else is finished as it stands.
            if (t.kind !== 'call') { value = finish(t, [], here); break; }
            const target = declared.get(resolve(here, t.function));
            t = target.d.body; env = new Map(); here = target.module; down = true;
          }
        }
        if (down) continue;
      }
      if (stack.length === 0) return value;
      const frame = stack[stack.length - 1];
      if (frame.parts) {
        frame.values.push(value);
        if (frame.values.length < frame.parts.length) { t = frame.parts[frame.values.length]; env = frame.env; here = frame.here; down = true; continue; }
        stack.pop();
        if (frame.t.kind === 'call') {
          // A call runs the definition's body in its own scope; nothing of the caller's is kept on the stack.
          const target = declared.get(resolve(frame.here, frame.t.function));
          t = target.d.body; env = new Map(target.d.parameters.map((p, i) => [p.name, frame.values[i]])); here = target.module; down = true;
          continue;
        }
        value = finish(frame.t, frame.values, frame.here);
        continue;
      }
      stack.pop();
      env = frame.env; here = frame.here; down = true;
      switch (frame.t.kind) {
        case 'and': if (value) t = frame.t.right; else down = false; break;
        case 'or': if (value) down = false; else t = frame.t.right; break;
        case 'if': t = value ? frame.t.then_value : frame.t.else_value; break;
        case 'let': env = new Map(frame.env).set(frame.t.binder.name, value); t = frame.t.body; break;
        default: [t, env] = branchOf(frame.t, value, frame.env, frame.here); // match
      }
    }
  }

  // What a definition reaches that is not run here, by name. Walked once, before any request.
  function uncoveredFrom(root) {
    const found = new Set();
    const seen = new Set();
    const walk = (t, here) => {
      if (Array.isArray(t)) { for (const x of t) walk(x, here); return; }
      if (t === null || typeof t !== 'object') return;
      if (typeof t.kind === 'string' && 'kind' in t) {
        if (t.kind === 'primitive') { if (!primitives[t.operation]) found.add(`primitive ${t.operation}`); } else if (!TERMS.includes(t.kind)) found.add(`term ${t.kind}`);
        if (t.kind === 'call') visit(resolve(here, t.function));
      }
      for (const key of CHILDREN) if (t[key]) walk(t[key], here);
      for (const key of SINGLE) if (t[key] && typeof t[key] === 'object') walk(t[key], here);
    };
    const visit = (name) => {
      if (seen.has(name)) return;
      seen.add(name);
      const target = declared.get(name);
      if (!target?.d || target.d.kind !== 'definition') { found.add(`${name} is not a definition`); return; }
      walk(target.d.body, target.module);
    };
    visit(root);
    return [...found].sort();
  }

  const guarded = (work) => {
    steps = 0;
    return work();
  };

  // The application: the one definition whose result is the text profile's record.
  const applications = [...declared].filter(([, v]) => v.d?.kind === 'definition' && v.d.result?.kind === 'named' && v.d.result.member.name === 'TextApplication');
  if (applications.length !== 1) refuse('eval.application', `the model declares ${applications.length} text applications, and one is run`);
  const [applicationName, applicationAt] = applications[0];
  const described = uncoveredFrom(applicationName);
  if (described.length) refuse('eval.uncovered', `the application record uses ${described.join(', ')}`);
  const record = guarded(() => run(applicationAt.d.body, new Map(), applicationAt.module)).fields;
  const application = { ...record, libraryRoots: toArray(record.libraryRoots), acceptanceVectors: toArray(record.acceptanceVectors).map((v) => ({ request: v.fields.request, response: v.fields.response })), view: record.view?.fields ?? null };

  // `entryRoot` is the entry's Lean name: a module's Lean name, a dot, the definition's name.
  // A project's Lean prefix is its own to choose, and a starter's record may state another than its lock does, so
  // when no module's Lean name leads the entry, the one module whose own name ends it is taken.
  const longest = (found, size) => found.sort((a, b) => size(b) - size(a))[0];
  const byLean = longest(snapshot.modules.filter((m) => application.entryRoot.startsWith(`${m.lean_module}.`)), (m) => m.lean_module.length);
  const bySource = snapshot.modules.filter((m) => { const at = application.entryRoot.lastIndexOf(`.${m.name}.`); return at >= 0 && declared.has(`${m.name}::${application.entryRoot.slice(at + m.name.length + 2)}`); });
  const entry = byLean ? `${byLean.name}::${application.entryRoot.slice(byLean.lean_module.length + 1)}`
    : bySource.length === 1 ? `${bySource[0].name}::${application.entryRoot.slice(application.entryRoot.lastIndexOf(`.${bySource[0].name}.`) + bySource[0].name.length + 2)}` : null;
  const target = entry ? declared.get(entry) : null;
  if (!target?.d || target.d.kind !== 'definition' || target.d.parameters.length !== 1) refuse('eval.application', `the entry ${application.entryRoot} is not a definition of one argument in this model`);
  const uncovered = uncoveredFrom(entry);

  /** Bytes in, bytes out: the model's entry on one request. */
  function dispatch(request) {
    if (uncovered.length) refuse('eval.uncovered', `the model uses ${uncovered.join(', ')}, which the reference evaluator does not run yet`);
    const out = guarded(() => run(target.d.body, new Map([[target.d.parameters[0].name, new Uint8Array(request)]]), target.module));
    if (!isBytes(out)) refuse('eval.application', 'the entry did not answer with bytes');
    return out;
  }

  /** Replay the model's own acceptance vectors. A fault is a failure, with its reason. */
  function acceptance() {
    const failed = [];
    application.acceptanceVectors.forEach((v, index) => {
      let got;
      try {
        got = dispatch(v.request);
      } catch (error) {
        if (error.code === 'eval.uncovered') throw error;
        failed.push({ index, fault: error.message });
        return;
      }
      if (!equal(got, v.response)) failed.push({ index, got, expected: v.response });
    });
    return { total: application.acceptanceVectors.length, passed: application.acceptanceVectors.length - failed.length, failed };
  }

  // `reach` is how this program reads names, for the one other reader of a snapshot's terms: the guest's encoder (model-guest.mjs).
  return { semanticId: snapshot.semantic_id ?? null, application, entry, uncovered, dispatch, acceptance, reach: { declared, resolve, constructorName } };
}
