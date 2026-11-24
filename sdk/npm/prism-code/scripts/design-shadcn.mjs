#!/usr/bin/env node
// The catalogue's shadcn/ui components (DK-54): their styles are shadcn's own, compiled from its source.
//
// shadcn/ui's components (design-source/shadcn-ui/ui/*.tsx, MIT, copied from the brand kit's vendored registry at the
// commit design-source/shadcn-ui/VENDOR.md names) say their look as Tailwind classes on elements marked data-slot.
// This script reads each data-slot's classes, and each variant of its cva() table, and has Tailwind itself compile
// them (through @apply) into plain CSS keyed by slot: [data-slot="card"] { … }. No class is rewritten by hand.
//
//   node scripts/design-shadcn.mjs --tailwind <node_modules holding tailwindcss and @tailwindcss/cli>
//   node scripts/design-shadcn.mjs --check     the sources are the ones src/design/shadcn.mjs was written from
//
// Tailwind is a tool of this script only: prism-code ships the CSS it wrote, never Tailwind.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { kappa } from '../src/blake3.mjs';
import { ADOPTED_FILES } from '../src/design/adopted.mjs';

const SOURCE = fileURLToPath(new URL('../design-source/shadcn-ui/ui/', import.meta.url));
const TARGET = new URL('../src/design/shadcn.mjs', import.meta.url);
export const SHADCN = Object.freeze({ repository: 'shadcn-ui/ui', commit: '683a5a9b370acdb7785a0529434e6a3b8c7e0441', style: 'new-york-v4', license: 'MIT', via: 'Hologram-Technologies/hologram-brand-kit brand/vendor/shadcn-ui at f14a9d8cfe6bce14fc8a6ff09ac0f99b01e300be' });

/** The text from `open` (the index of an opening bracket) to its matching close, strings and templates skipped. */
function balanced(text, open) {
  const pairs = { '(': ')', '{': '}', '[': ']' };
  const stack = [];
  for (let i = open; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      for (i++; i < text.length && text[i] !== ch; i++) if (text[i] === '\\') i++;
      continue;
    }
    if (pairs[ch]) stack.push(pairs[ch]);
    else if (ch === stack[stack.length - 1]) {
      stack.pop();
      if (stack.length === 0) return text.slice(open, i + 1);
    }
  }
  return null;
}

/** The top-level arguments of a call's text `( a, b, c )`. */
function args(call) {
  const inner = call.slice(1, -1);
  const out = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      for (i++; i < inner.length && inner[i] !== ch; i++) if (inner[i] === '\\') i++;
    } else if ('({['.includes(ch)) depth++;
    else if (')}]'.includes(ch)) depth--;
    else if (ch === ',' && depth === 0) { out.push(inner.slice(from, i).trim()); from = i + 1; }
  }
  const last = inner.slice(from).trim();
  if (last) out.push(last);
  return out;
}

const literal = (text) => { const m = /^(["'`])([^$]*?)\1$/s.exec(text.trim()); return m ? m[2].replace(/\s+/g, ' ').trim() : null; };

/** One file's slots: `[{ slot, tag, base: [classes], variants: { key: { value: classes } }, defaults }]`. */
/** A file's cva tables, read by evaluating each call's own text with a stand-in cva. */
export function tablesOf(source, tables = new Map()) {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  for (const m of text.matchAll(/const\s+(\w+)\s*=\s*cva\s*\(/g)) {
    const call = balanced(text, m.index + m[0].length - 1);
    try {
      const [base, config = {}] = new Function('cva', `return cva${call}`)((...a) => a);
      tables.set(m[1], { base: [].concat(base).join(' '), variants: config.variants ?? {}, defaults: config.defaultVariants ?? {} });
    } catch {
      // A table built from something this script cannot evaluate is left out, and its slot keeps only its own classes.
    }
  }
  return tables;
}

export function slotsOf(source, tables = tablesOf(source)) {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const out = [];
  for (const m of text.matchAll(/data-slot="([\w-]+)"/g)) {
    // The opening tag this attribute is in: back to its "<Name", forward to the ">" that closes it.
    let start = m.index;
    for (let depth = 0; start >= 0; start--) {
      if (text[start] === '}') depth++;
      else if (text[start] === '{') depth--;
      else if (text[start] === '<' && depth === 0 && /[A-Za-z]/.test(text[start + 1])) break;
    }
    let end = m.index;
    for (let depth = 0; end < text.length; end++) {
      if (text[end] === '{') depth++;
      else if (text[end] === '}') depth--;
      else if (text[end] === '>' && depth === 0 && text[end - 1] !== '=') break;
    }
    const tagText = text.slice(start, end + 1);
    const tag = /^<([\w.]+)/.exec(tagText)?.[1] ?? '';
    const entry = { slot: m[1], tag, base: [], variants: {}, defaults: {} };
    const plain = /className="([^"]*)"/.exec(tagText);
    if (plain) entry.base.push(plain[1]);
    const at = tagText.indexOf('className={');
    if (at >= 0) {
      const expr = balanced(tagText, at + 'className='.length).slice(1, -1).trim();
      const take = (piece) => {
        const text0 = piece.trim();
        const s = literal(text0);
        if (s !== null) { entry.base.push(s); return; }
        const call = /^(\w+)\s*\(/.exec(text0);
        if (call && tables.has(call[1])) {
          const t = tables.get(call[1]);
          entry.base.push(t.base);
          for (const [key, values] of Object.entries(t.variants)) entry.variants[key] = { ...(entry.variants[key] ?? {}), ...values };
          Object.assign(entry.defaults, t.defaults);
        } else if (call && call[1] === 'cn') {
          for (const a of args(balanced(text0, text0.indexOf('(')))) take(a);
        }
        // A conditional (`inset && "pl-8"`) or a prop (`className`) is not the slot's own look.
      };
      take(expr);
    }
    out.push(entry);
  }
  return out;
}

/** Marker classes Tailwind has no rule for: they only name an ancestor for `group-*` and `peer-*` variants. */
const MARKER = /^(?:group|peer)(?:\/[\w-]+)?$/;

/** Every slot of every source file, merged by slot name (a slot written twice keeps its first classes). */
export function allSlots() {
  const slots = new Map();
  const all = readdirSync(SOURCE).filter((f) => f.endsWith('.tsx')).sort();
  const files = all.filter((f) => ADOPTED_FILES.includes(f));
  // A table is shared between files (toggle-group dresses its items from toggle's), so every file's are read first.
  const tables = new Map();
  for (const file of all) tablesOf(readFileSync(join(SOURCE, file), 'utf8'), tables);
  const every = new Map();
  for (const file of all) for (const s of slotsOf(readFileSync(join(SOURCE, file), 'utf8'), tables)) if (!every.has(s.slot)) every.set(s.slot, s);
  const kebab = (name) => name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
  for (const file of files) {
    for (const s of slotsOf(readFileSync(join(SOURCE, file), 'utf8'), tables)) {
      if (slots.has(s.slot)) continue;
      // <Input data-slot="input-group-control" …> is an Input: it has the input's classes, then its own.
      const parent = /^[A-Z]\w*$/.test(s.tag) ? every.get(kebab(s.tag)) : null;
      const inherited = parent && parent.slot !== s.slot && Object.keys(parent.variants).length === 0 ? parent.base : [];
      slots.set(s.slot, { ...s, base: [...inherited, ...s.base], file });
    }
  }
  return { slots, files, all };
}

const THEME = `@custom-variant dark (&:is(.dark *));
@theme inline {
  --color-background: var(--background); --color-foreground: var(--foreground);
  --color-card: var(--card); --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover); --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary); --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary); --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted); --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent); --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive); --color-border: var(--border); --color-input: var(--input); --color-ring: var(--ring);
  --color-chart-1: var(--chart-1); --color-chart-2: var(--chart-2); --color-chart-3: var(--chart-3); --color-chart-4: var(--chart-4); --color-chart-5: var(--chart-5);
  --color-sidebar: var(--sidebar); --color-sidebar-foreground: var(--sidebar-foreground); --color-sidebar-primary: var(--sidebar-primary); --color-sidebar-primary-foreground: var(--sidebar-primary-foreground);
  --color-sidebar-accent: var(--sidebar-accent); --color-sidebar-accent-foreground: var(--sidebar-accent-foreground); --color-sidebar-border: var(--sidebar-border); --color-sidebar-ring: var(--sidebar-ring);
  --radius-sm: var(--radius-sm); --radius-md: var(--radius-md); --radius-lg: var(--radius-lg); --radius-xl: var(--radius-xl);
  --font-sans: var(--font-sans); --font-mono: var(--font-mono);
}
`;

/** The @apply sheet for the slots: each slot's classes, then each variant under its data-<key> attribute. */
function applySheet(slots, dropped) {
  const groups = new Map();
  const classes = (text, slot) => text.split(/\s+/).filter(Boolean).filter((c) => {
    if (MARKER.test(c)) { groups.set(c, [...(groups.get(c) ?? []), slot]); return false; }
    return !dropped.has(c);
  });
  // A class is prefixed when a variant stands before it (hover:, data-[state=on]:, md:), outside any brackets.
  const prefixed = (c) => { let depth = 0; for (const ch of c) { if (ch === '[' || ch === '(') depth++; else if (ch === ']' || ch === ')') depth--; else if (ch === ':' && depth === 0) return true; } return false; };
  const lines = [];
  for (const s of slots.values()) {
    const sel = `[data-slot="${s.slot}"]`;
    const base = classes(s.base.join(' '), s.slot);
    const variants = [];
    for (const [key, values] of Object.entries(s.variants)) {
      for (const [value, text] of Object.entries(values)) {
        const list = classes([].concat(text ?? '').join(' '), s.slot);
        if (!list.length) continue;
        // The default variant also dresses an element that names no variant.
        variants.push([s.defaults[key] === value ? `${sel}:is(:not([data-${key}]), [data-${key}="${value}"])` : `${sel}[data-${key}="${value}"]`, list]);
      }
    }
    // Tailwind's own order, which a component's look depends on: plain utilities first, prefixed ones after. So a
    // state the base sets (data-[state=on]:bg-accent) beats a plain colour a variant sets (bg-transparent), and a
    // variant's own state beats the base's. The base's prefixed rules are written at a variant's weight for that.
    const plain = base.filter((c) => !prefixed(c));
    const states = base.filter(prefixed);
    if (plain.length) lines.push(`${sel} { @apply ${plain.join(' ')}; }`);
    for (const [at, list] of variants) { const l = list.filter((c) => !prefixed(c)); if (l.length) lines.push(`${at} { @apply ${l.join(' ')}; }`); }
    if (states.length) lines.push(`${variants.length ? `${sel}${sel}` : sel} { @apply ${states.join(' ')}; }`);
    for (const [at, list] of variants) { const l = list.filter(prefixed); if (l.length) lines.push(`${at} { @apply ${l.join(' ')}; }`); }
  }
  return { css: lines.join('\n'), groups };
}

/** Top-level blocks of a stylesheet: `[{ prelude, body, text }]`, comments dropped. */
export function blocks(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf('{', i);
    const semi = text.indexOf(';', i);
    if (open < 0) break;
    if (semi >= 0 && semi < open) { i = semi + 1; continue; }
    const body = balanced(text, open);
    out.push({ prelude: text.slice(i, open).trim(), body, text: `${text.slice(i, open).trim()} ${body}` });
    i = open + body.length;
  }
  return out;
}

function generate(tailwindModules) {
  const { slots, files, all } = allSlots();
  const cli = join(tailwindModules, '@tailwindcss', 'cli', 'dist', 'index.mjs');
  const work = mkdtempSync(join(tmpdir(), 'prism-shadcn-'));
  const rel = (p) => p.replace(/\\/g, '/');
  const dropped = new Set();
  let output = null;
  let groups = null;
  try {
    for (let attempt = 0; attempt < 80 && output === null; attempt++) {
      const sheet = applySheet(slots, dropped);
      groups = sheet.groups;
      writeFileSync(join(work, 'in.css'), `@import "${rel(join(tailwindModules, 'tailwindcss', 'theme.css'))}" layer(theme);\n@import "${rel(join(tailwindModules, 'tailwindcss', 'utilities.css'))}" layer(utilities) source(none);\n@import "${rel(join(tailwindModules, 'tw-animate-css', 'dist', 'tw-animate.css'))}";\n${THEME}\n${sheet.css}\n`);
      try {
        execFileSync(process.execPath, [cli, '-i', join(work, 'in.css'), '-o', join(work, 'out.css'), '--minify'], { cwd: tailwindModules, stdio: ['ignore', 'ignore', 'pipe'] });
        output = readFileSync(join(work, 'out.css'), 'utf8');
      } catch (error) {
        // A class Tailwind has no utility for (a marker of shadcn's own, such as "toaster") is dropped, and said.
        const said = String(error.stderr ?? error.message);
        const unknown = /Cannot apply unknown utility class [`'"]([^`'"]+)[`'"]/.exec(said)?.[1];
        if (!unknown) throw new Error(`Tailwind refused the sheet: ${said.slice(0, 600)}`);
        dropped.add(unknown);
      }
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  if (output === null) throw new Error('Tailwind did not accept the sheet');
  const version = JSON.parse(readFileSync(join(tailwindModules, 'tailwindcss', 'package.json'), 'utf8')).version;
  // group/NAME and peer/NAME name the slot that carried the marker.
  let css = output;
  for (const [marker, owners] of groups) {
    const cls = `.${marker.replace('/', '\\/')}`;
    const owner = [...new Set(owners)].map((s) => `[data-slot="${s}"]`);
    css = css.split(cls).join(owner.length === 1 ? owner[0] : `:is(${owner.join(', ')})`);
  }
  // Whitespace only: the rules stay as Tailwind wrote them.
  const min = (t) => t.replace(/\s*\n\s*/g, ' ').replace(/\s*([{};])\s*/g, '$1').replace(/;}/g, '}').replace(/:\s+/g, ': ').trim();
  const bySlot = {};
  const base = [];
  // The minifier writes [data-slot=card] without quotes, and joins slots that share a rule into one selector
  // list; each selector goes back to its own slot, so a page carries only the slots it uses. It also lifts
  // breakpoint and feature rules out into shared @media, @supports and @container blocks (an input's md:text-sm);
  // each rule inside goes back to its slot, inside the same at-rule.
  const assign = (block, wrap) => {
    if (/^\[data-slot=/.test(block.prelude)) {
      for (const selector of args(`(${block.prelude})`)) {
        const slot = /^\[data-slot="?([\w-]+)"?\]/.exec(selector)?.[1];
        if (slot) bySlot[slot] = `${bySlot[slot] ? `${bySlot[slot]}\n` : ''}${min(wrap(`${selector}${block.body}`))}`;
      }
      return true;
    }
    if (/^@(media|supports|container)\b/.test(block.prelude)) {
      for (const inner of blocks(block.body.slice(1, -1))) assign(inner, (text) => wrap(`${block.prelude}{${text}}`));
      return true;
    }
    return false;
  };
  for (const block of blocks(css)) {
    if (assign(block, (text) => text)) {
      // Taken by its slot, or by the slots inside it.
    }
    // A theme variable routed to a Prism token of the same name (--radius-md: var(--radius-md)) would name itself.
    else if (/^@layer\s+(theme|properties)\b/.test(block.prelude)) base.push(min(block.body.slice(1, -1).replace(/(--[\w-]+):\s*var\(\1\);?/g, '')));
    else if (/^@(property|keyframes)\b/.test(block.prelude)) base.push(min(block.text));
  }
  const labels = Object.fromEntries(files.map((f) => [f, kappa(new Uint8Array(readFileSync(join(SOURCE, f))))]));
  // Every slot the adopted files mark, with or without rules of its own (breadcrumb is a bare <nav>).
  const names = [...slots.keys()].filter((n) => ADOPTED_FILES.includes(slots.get(n).file)).sort();
  const meta = Object.fromEntries(names.map((n) => { const s = slots.get(n); return [n, { file: s.file, tag: s.tag, variants: Object.fromEntries(Object.entries(s.variants).map(([k, v]) => [k, Object.keys(v)])), defaults: s.defaults }]; }));
  return `// Generated by scripts/design-shadcn.mjs from design-source/shadcn-ui/ui/*.tsx with Tailwind ${version}. Do not edit; run the script.
// The styles are shadcn/ui's own (${SHADCN.repository} at ${SHADCN.commit}, style ${SHADCN.style}, ${SHADCN.license}, (c) shadcn),
// compiled from the classes its components carry; no rule here is written by hand.

/** Where the components come from, the Tailwind that compiled them, and the κ-label of each source file. */
export const SHADCN_SOURCE = Object.freeze(${JSON.stringify({ ...SHADCN, tailwind: version, dropped: [...dropped].sort(), vendored: all.filter((f) => f !== "_registry.ts").map((f) => f.replace(".tsx", "")), files: labels }, null, 2)});

/** What every shadcn rule needs beside the tokens: Tailwind's theme variables and property registrations. */
export const SHADCN_BASE = ${JSON.stringify(base.join('\n'))};

/** Each slot's source file, the element it is written on, and its variants. */
export const SHADCN_SLOTS = Object.freeze(${JSON.stringify(meta, null, 1)});

/** Each slot's CSS, as Tailwind compiled it. */
export const SHADCN_CSS = Object.freeze({
${names.map((n) => `  ${JSON.stringify(n)}: ${JSON.stringify(bySlot[n] ?? "")},`).join('\n')}
});
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--check')) {
    const { SHADCN_SOURCE } = await import(TARGET.href);
    const stale = ADOPTED_FILES.filter((f) => SHADCN_SOURCE.files[f] !== kappa(new Uint8Array(readFileSync(join(SOURCE, f)))));
    if (stale.length || Object.keys(SHADCN_SOURCE.files).some((f) => !existsSync(join(SOURCE, f)))) {
      console.error(`src/design/shadcn.mjs was not written from these sources (${stale.join(', ') || 'a file is gone'}); run scripts/design-shadcn.mjs --tailwind <node_modules>.`);
      process.exit(1);
    }
  } else {
    const at = process.argv.indexOf('--tailwind');
    if (at < 0) { console.error('usage: node scripts/design-shadcn.mjs --tailwind <node_modules holding tailwindcss, @tailwindcss/cli and tw-animate-css>'); process.exit(64); }
    const text = generate(process.argv[at + 1]);
    writeFileSync(TARGET, text);
    console.log(`wrote src/design/shadcn.mjs (${text.length} bytes)`);
  }
}
