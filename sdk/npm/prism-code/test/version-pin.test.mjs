// A project names the prism-code that made it; an older one started inside it hands off (src/version-pin.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compareVersions, findPin, handOffTarget, pinLine, pinnedVersionOf } from '../src/version-pin.mjs';
import { ensureProjectId } from '../src/init-cli.mjs';
import { VERSION } from '../src/version.mjs';
import { projectIdOf } from '../src/journey/project-id.mjs';

test('versions order as releases do, a prerelease before its release', () => {
  assert.equal(compareVersions('0.11.3', '0.11.4'), -1);
  assert.equal(compareVersions('0.12.0', '0.11.9'), 1);
  assert.equal(compareVersions('1.0.0', '1.0.0'), 0);
  assert.equal(compareVersions('1.0.0-rc.1', '1.0.0'), -1);
  assert.equal(compareVersions('0.10.1', '0.9.20'), 1);
});

test('init writes the version beside the ID, and the ID still reads as before', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'prism-pin-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const { id, made } = ensureProjectId(dir);
  assert.equal(made, true);
  const text = readFileSync(join(dir, 'prism.project'), 'utf8');
  assert.equal(projectIdOf(text), id);
  assert.equal(pinnedVersionOf(text), VERSION);
  assert.match(text, new RegExp(`^${pinLine(VERSION).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm'));
});

test('an older prism-code hands off inside the project; a newer one, init, --version and the opt-out run here', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'prism-pin-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'prism.project'), `id = "${'a'.repeat(64)}"\n${pinLine('0.12.0')}\n`);
  const deep = join(dir, 'app', 'src');
  mkdirSync(deep, { recursive: true });
  assert.deepEqual(findPin(deep), { version: '0.12.0', file: join(dir, 'prism.project') });
  assert.equal(handOffTarget('0.11.4', { cwd: deep, env: {}, argv: ['build'] }).version, '0.12.0');
  assert.equal(handOffTarget('0.12.0', { cwd: deep, env: {}, argv: ['build'] }), null, 'the same version runs here');
  assert.equal(handOffTarget('0.13.0', { cwd: deep, env: {}, argv: ['build'] }), null, 'a newer one is never held back');
  assert.equal(handOffTarget('0.11.4', { cwd: deep, env: {}, argv: ['init'] }), null);
  assert.equal(handOffTarget('0.11.4', { cwd: deep, env: {}, argv: ['--version'] }), null);
  assert.equal(handOffTarget('0.11.4', { cwd: deep, env: { PRISM_CODE_ANY_VERSION: '1' }, argv: ['build'] }), null);
  assert.equal(handOffTarget('0.11.4', { cwd: deep, env: { PRISM_CODE_HANDED_OFF: '1' }, argv: ['build'] }), null, 'a handed-off run never hands off again');
  // A project that names no version, or no project at all, runs here.
  writeFileSync(join(dir, 'prism.project'), `id = "${'a'.repeat(64)}"\n`);
  assert.equal(handOffTarget('0.11.4', { cwd: deep, env: {}, argv: ['build'] }), null);
});
