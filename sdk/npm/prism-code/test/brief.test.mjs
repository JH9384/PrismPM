// The brief, model/brief.toml (src/brief.mjs): limits tested on both sides, a page that decides nothing, defects that
// can be planted, and the page people read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkBrief, holdsLiteral, readBrief, renderBrief } from '../src/brief.mjs';

function workspace(t, brief, files = {}) {
  const root = mkdtempSync(join(tmpdir(), 'prism-brief-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'model'), { recursive: true });
  if (brief !== null) writeFileSync(join(root, 'model', 'brief.toml'), brief);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

const BRIEF = `schema = "prism/brief/1"
thesis = "Check the proof."
audience = "Players"

[[limit]]
name = "inside maximum"
value = 100
below = "place 99"
at = "place 100"
above = "place 101"

[[constant]]
name = "red set"
value = "1,3,5,7"

[[defect]]
guarantee = "RT-01"
defect = "a split pays 18"
file = "app/src/Bets.lex.tex"
find = "body: 17"
replace = "body: 18"
`;

test('a workspace with no brief is judged as before', (t) => {
  assert.deepEqual(readBrief(workspace(t, null)), { brief: null, diagnostics: [] });
});

test('a brief that is not prism/brief/1, or a row without its fields, is brief.schema', (t) => {
  const read = readBrief(workspace(t, 'schema = "other"\n\n[[limit]]\nname = "x"\n'));
  assert.ok(read.diagnostics.every((d) => d.code === 'brief.schema'));
  assert.ok(read.diagnostics.some((d) => /not prism\/brief\/1/.test(d.message)));
  assert.ok(read.diagnostics.some((d) => /no `below` request/.test(d.message)));
});

test('every side of a limit must be a stated example; the page may hold no limit or constant; a defect must plant once', (t) => {
  const root = workspace(t, BRIEF, {
    'app/src/Bets.lex.tex': 'definition{\n  name: splitPays,\n  body: 17\n}\n',
    'app/view/app.js': '// the inside maximum is 100 in a comment only\nconst max = 100;\nconst reds = "1,3,5,7";\n',
  });
  const { brief, diagnostics } = readBrief(root);
  assert.deepEqual(diagnostics, []);
  const found = checkBrief(root, brief, { requests: ['place 99', 'place 100'], viewDir: join(root, 'app', 'view') });
  assert.deepEqual(found.map((d) => d.code).sort(), ['brief.limit-untested', 'brief.page-decides', 'brief.page-decides']);
  assert.match(found.find((d) => d.code === 'brief.limit-untested').message, /`above`.*place 101/);
  // All three sides stated, the page drawing from answers, the defect plantable: nothing to say.
  writeFileSync(join(root, 'app', 'view', 'app.js'), 'const max = answer.limit;\n');
  assert.deepEqual(checkBrief(root, brief, { requests: ['place 99', 'place 100', 'place 101'], viewDir: join(root, 'app', 'view') }), []);
  // A find text that occurs twice plants nowhere for sure.
  writeFileSync(join(root, 'app', 'src', 'Bets.lex.tex'), 'body: 17\nbody: 17\n');
  assert.deepEqual(checkBrief(root, brief, { requests: ['place 99', 'place 100', 'place 101'] }).map((d) => d.code), ['brief.defect-unplantable']);
});

test('page_may_show waives a fact the page only reads, with its reason kept', (t) => {
  const root = workspace(t, BRIEF.replace('value = "1,3,5,7"', 'value = "1,3,5,7"\npage_may_show = "the legend lists them, the model decides"'), { 'app/view/app.js': 'const reds = "1,3,5,7";\n' });
  const { brief } = readBrief(root);
  assert.deepEqual(checkBrief(root, brief, { requests: ['place 99', 'place 100', 'place 101'], viewDir: join(root, 'app', 'view') }).filter((d) => d.code === 'brief.page-decides'), []);
});

test('a literal is a whole number token or a quoted text, not a digit inside another', () => {
  assert.equal(holdsLiteral('x = 100;', 100), true);
  assert.equal(holdsLiteral('x = 1000; y = 0.100; z = a100;', 100), false);
  assert.equal(holdsLiteral('const s = "1,3,5";', '1,3,5'), true);
  assert.equal(holdsLiteral('const s = "1,3,5,7";', '1,3,5'), false);
});

test('the brief page marks each guarantee proved, stated or open, and each defect by its last run', () => {
  const { brief } = { brief: { thesis: 'Check the proof.', audience: 'Players', limits: [], constants: [], defects: [{ guarantee: 'RT-01', defect: 'a split pays 18' }, { guarantee: 'RT-02', defect: 'a bet after close' }] } };
  const ids = [
    { id: 'RT-01', level: 'build', statement: 'The edge is 1/37', theorems: ['Bets.edge'] },
    { id: 'RT-02', level: 'build', statement: 'No bet after close', theorems: ['Table.closed'] },
    { id: 'RT-03', level: 'open', statement: 'The entropy is fair' },
    { id: 'RT-04', level: 'build', statement: 'Refused', theorems: ['Bets.edge'], failure: 'over the limit' },
  ];
  const text = renderBrief({ name: 'Roulette', brief, ids, proved: new Set(['Bets.edge']), defectsRun: { results: [{ defect: 'a split pays 18', caught: true, by: ['contract.theorem-unproved RT-01'] }, { defect: 'a bet after close', caught: false, by: [] }] } });
  assert.match(text, /^# Roulette: its brief/);
  assert.match(text, /\*\*Thesis\.\*\* Check the proof\./);
  assert.match(text, /\| RT-01 \| proved \|/);
  assert.match(text, /\| RT-02 \| stated, not proved \|/);
  assert.match(text, /\| RT-03 \| open \|/);
  assert.match(text, /## Refusals[\s\S]*\| RT-04 \| proved \| over the limit \|/);
  assert.match(text, /a split pays 18 \| caught by contract\.theorem-unproved RT-01/);
  assert.match(text, /a bet after close \| \*\*missed\*\*/);
  assert.match(renderBrief({ ids, proved: null }), /\| RT-01 \| stated, not checked yet \|/);
});
