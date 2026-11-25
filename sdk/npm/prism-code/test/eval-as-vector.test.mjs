// eval --as-vector: each answer as the acceptance vector the model's notation writes (src/model-cli.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { vectorText } from '../src/model-cli.mjs';

const enc = (s) => new TextEncoder().encode(s);

test('a vector is written in the model notation, escaping what the notation escapes', () => {
  assert.equal(
    vectorText('new', enc('ok')),
    '(record Foundation.View.Text.V1.Model::AcceptanceVector {request := (prim utf8_encode "new" : Bytes), response := (prim utf8_encode "ok" : Bytes)})',
  );
  assert.match(vectorText('a "q" \ é', enc('line\nnext')), /utf8_encode "a \\"q\\" \\ \u00e9" : Bytes\), response := \(prim utf8_encode "line\u000anext"/);
});

test('an answer the notation cannot write gives no vector', () => {
  assert.equal(vectorText('emoji 😀', enc('ok')), null, 'a character above U+FFFF has no \uXXXX spelling');
  assert.equal(vectorText('bytes', new Uint8Array([0xff, 0xfe])), null, 'an answer that is not UTF-8 is not text');
});
