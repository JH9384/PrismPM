#!/usr/bin/env node
// Writes skill/references/design.md, the design system as the skill reads it, from the catalogue (src/design/describe.mjs).
// `--check` writes nothing and exits 1 when the committed file is not what this script writes.
import { readFileSync, writeFileSync } from 'node:fs';
import { designMarkdown } from '../src/design/describe.mjs';

const target = new URL('../skill/references/design.md', import.meta.url);
const text = designMarkdown();
if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8') !== text) {
    console.error('skill/references/design.md is not what scripts/design-reference.mjs writes; run the script.');
    process.exit(1);
  }
} else {
  writeFileSync(target, text);
  console.log(`wrote skill/references/design.md (${text.length} bytes)`);
}
