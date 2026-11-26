#!/usr/bin/env node
// Writes the skill's design references from their sources: references/design.md from the catalogue
// (src/design/describe.mjs), and references/apps/<app>.md from each reference app's page in examples/design/<app>/,
// so an agent in any project can read and imitate it offline. A skill folder holds only text (src/skills.mjs), so a
// page's files go inside Markdown. `--check` writes nothing and exits 1 when a committed file is not what this writes.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { designMarkdown } from '../src/design/describe.mjs';

const skill = fileURLToPath(new URL('../skill/references/', import.meta.url));
const examples = fileURLToPath(new URL('../../../../examples/design/', import.meta.url));

/** The reference for one app: what it shows, the head of its README, its model, and every file of its page and theme. */
export function appReference(name, dir) {
  const readme = existsSync(join(dir, 'README.md')) ? readFileSync(join(dir, 'README.md'), 'utf8').replace(/\r\n/g, '\n') : '';
  const intro = readme.split('\n## ')[0].replace(/^# .*\n+/, '').trim();
  const parts = [`# Reference app: ${name}`, '', 'Written by scripts/design-reference.mjs from examples/design/ in the PrismPM repository. Imitate its structure; take the model\'s protocol from your own model.', ''];
  if (intro) parts.push(intro, '');
  const files = [];
  // The model first: the rules, state and vectors an agent most needs to imitate for a stateful app, then its page.
  for (const sub of ['app/src', 'app/design', 'app/view']) {
    const at = join(dir, sub);
    if (!existsSync(at)) continue;
    for (const f of readdirSync(at).sort()) if (/\.(html|js|css|json|lex\.tex)$/.test(f)) files.push([`${sub}/${f}`, readFileSync(join(at, f), 'utf8').replace(/\r\n/g, '\n')]);
  }
  if (existsSync(join(dir, 'app', 'DESIGN.md'))) files.unshift(['app/DESIGN.md', readFileSync(join(dir, 'app', 'DESIGN.md'), 'utf8').replace(/\r\n/g, '\n')]);
  for (const [path, text] of files) {
    const lang = { html: 'html', js: 'js', css: 'css', json: 'json', md: 'markdown', tex: 'latex' }[path.split('.').pop()];
    const fence = text.includes('```') ? '````' : '```';
    parts.push(`## ${path}`, '', `${fence}${lang}`, text.trimEnd(), fence, '');
  }
  return parts.join('\n');
}

/** Every file this script owns, path under skill/references/ to text. */
export function designReferences() {
  const out = new Map([['design.md', designMarkdown()]]);
  if (existsSync(examples)) {
    for (const e of readdirSync(examples, { withFileTypes: true }).filter((x) => x.isDirectory()).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (existsSync(join(examples, e.name, 'app', 'view', 'index.html'))) out.set(`apps/${e.name}.md`, appReference(e.name, join(examples, e.name)));
    }
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const stale = [];
  for (const [path, text] of designReferences()) {
    const target = join(skill, path);
    if (process.argv.includes('--check')) {
      if (!existsSync(target) || readFileSync(target, 'utf8') !== text) stale.push(path);
    } else {
      mkdirSync(join(target, '..'), { recursive: true });
      writeFileSync(target, text);
      console.log(`wrote skill/references/${path} (${text.length} bytes)`);
    }
  }
  if (stale.length) {
    console.error(`not what scripts/design-reference.mjs writes: ${stale.join(', ')}; run the script.`);
    process.exit(1);
  }
}
