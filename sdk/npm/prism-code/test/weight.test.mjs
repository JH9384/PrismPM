// What a first open of a holo downloads (src/journey/weight.mjs), as build reports it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FIRST_OPEN_BUDGET, holoWeight, weightLine } from '../src/journey/weight.mjs';

const holo = readFileSync(new URL('../fixtures/Calculator.holo', import.meta.url));

test('a holo is weighed by what each part is for, every byte of every section counted, the largest first', () => {
  const weight = holoWeight(holo);
  assert.equal(weight.bytes, holo.length);
  assert.ok(weight.parts.length > 0);
  for (let i = 1; i < weight.parts.length; i++) assert.ok(weight.parts[i - 1].bytes >= weight.parts[i].bytes, 'largest first');
  assert.ok(weight.parts.reduce((sum, p) => sum + p.bytes, 0) <= holo.length, 'sections are within the archive');
  assert.equal(holoWeight(new Uint8Array([1, 2, 3])), null, 'bytes that are not a holo have no weight');
});

test('the report line says the size and, over the budget, what to make smaller', () => {
  const small = weightLine({ bytes: 140 * 1024, parts: [{ part: 'view', bytes: 50 * 1024 }, { part: 'proof snapshot', bytes: 39 * 1024 }] });
  assert.equal(small, '140 KB to open (view 50 KB, proof snapshot 39 KB); under the first-open budget');
  const heavyView = weightLine({ bytes: 1.7 * 1024 * 1024, parts: [{ part: 'view', bytes: 955 * 1024 }, { part: 'proof snapshot', bytes: 600 * 1024 }, { part: 'sources', bytes: 99 * 1024 }, { part: 'program', bytes: 37 * 1024 }] });
  assert.match(heavyView, /^1\.7 MB to open \(view 955 KB, proof snapshot 600 KB, sources 99 KB\); over the first-open budget of 200 KB: keep large images and media out of view\//);
  const heavyModel = weightLine({ bytes: FIRST_OPEN_BUDGET + 1, parts: [{ part: 'proof snapshot', bytes: FIRST_OPEN_BUDGET }] });
  assert.match(heavyModel, /over the first-open budget of 200 KB$/, 'no View advice when the View is not what is large');
});
