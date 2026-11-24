/**
 * The page's design sheet and runtime (`prism.design/1`, DK-54): `prism.css` holds the theme's tokens, the base, and
 * only the components and utilities the page uses; `prism-ui.js` holds only the runtime parts those components need.
 * Both are pure functions of the page's files, the theme and this module, so the same sources give the same bytes, and
 * nothing of the folder or the machine enters them. Imports nothing of Node.
 */
import { COMPONENTS } from './catalogue.mjs';
import { runtimeScript } from './runtime.mjs';
import { ICONS } from './icons.mjs';
import { BRAND_SOURCE, resolveTheme, tokenSheet } from './system.mjs';
import { PREFIXES, parseClass, utility } from './utilities.mjs';

/** The sheet and the runtime the build writes beside the page, as prism.js is. A page may not hold its own. */
export const DESIGN_SHEET = 'prism.css';
export const DESIGN_RUNTIME = 'prism-ui.js';
export const DESIGN_SCHEMA = 'prism.design/1';

const dec = new TextDecoder();
const TEXT = /\.(?:html?|css|m?js)$/i;
const lineAt = (text, index) => {
  let line = 1;
  for (let i = 0; i < index; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
};
/** The text with comments blanked, keeping every offset and newline, so lines still match. */
const blank = (text, pattern) => text.replace(pattern, (m) => m.replace(/[^\n]/g, ' '));
export const withoutHtmlComments = (t) => blank(t, /<!--[\s\S]*?-->/g);
export const withoutCssComments = (t) => blank(t, /\/\*[\s\S]*?\*\//g);
export const withoutJsComments = (t) => blank(t, /\/\*[\s\S]*?\*\/|(?<![:'"`\\])\/\/[^\n]*/g);

const ATTR = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
/** The tags of an HTML text, `{ tag, attrs: Map, index, end }`, skipping the content of script and style. */
export function htmlTags(text) {
  const t = withoutHtmlComments(text);
  const out = [];
  const tag = /<([a-zA-Z][\w-]*)(\s[^<>]*?)?(\/?)>/g;
  let m;
  while ((m = tag.exec(t))) {
    const attrs = new Map();
    for (const a of (m[2] ?? '').matchAll(ATTR)) attrs.set(a[1].toLowerCase(), a[2] ?? a[3] ?? a[4] ?? '');
    const name = m[1].toLowerCase();
    out.push({ tag: name, attrs, index: m.index, end: tag.lastIndex });
    if (name === 'script' || name === 'style') {
      const close = t.toLowerCase().indexOf(`</${name}`, tag.lastIndex);
      out[out.length - 1].body = close < 0 ? '' : t.slice(tag.lastIndex, close);
      out[out.length - 1].bodyIndex = tag.lastIndex;
      if (close >= 0) tag.lastIndex = close;
    }
  }
  return out;
}

const words = (s) => String(s).split(/\s+/).filter(Boolean);
/** The class names and slot names a script writes, `{ classes: [[name, index]], slots: [[name, index]] }`. */
export function scriptNames(text) {
  const t = withoutJsComments(text);
  const classes = [];
  const slots = [];
  const push = (list, value, index) => { for (const w of words(value)) list.push([w, index]); };
  for (const m of t.matchAll(/\bclass(?:Name)?\s*[=:]\s*(["'`])([^"'`$]*)\1/g)) push(classes, m[2], m.index);
  for (const m of t.matchAll(/\bclass="([^"$]*)"/g)) push(classes, m[1], m.index);
  for (const m of t.matchAll(/\bclassList\.(?:add|remove|toggle|replace)\(([^)]*)\)/g)) for (const s of m[1].matchAll(/(["'`])([^"'`$]+)\1/g)) push(classes, s[2], m.index);
  for (const m of t.matchAll(/\bdata-slot=["']([\w-]+)["']/g)) slots.push([m[1], m.index]);
  for (const m of t.matchAll(/(?:\bslot\s*:\s*|dataset\.slot\s*=\s*|setAttribute\(\s*["']data-slot["']\s*,\s*)(["'`])([\w-]+)\1/g)) slots.push([m[2], m.index]);
  for (const m of t.matchAll(/["']data-slot["']\s*:\s*["'`]([\w-]+)/g)) slots.push([m[1], m.index]);
  const icons = [];
  for (const m of t.matchAll(/["']data-icon["']\s*:\s*["'`]([\w-]+)/g)) icons.push([m[1], m.index]);
  for (const m of t.matchAll(/(?:\bdata-icon=["']|\bicon\s*:\s*["'`]|dataset\.icon\s*=\s*["'`]|setAttribute\(\s*["']data-icon["']\s*,\s*["'`])([\w-]+)/g)) icons.push([m[1], m.index]);
  // Every word of every string, so a class kept in a variable or passed to ui.h is compiled too (as Tailwind reads
  // sources); only the class contexts above are held to the vocabulary.
  const strings = [];
  for (const m of t.matchAll(/(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/g)) for (const w of words(m[2].replace(/\$\{[^}]*\}/g, ' '))) strings.push(w);
  return { classes, slots, icons, strings };
}

/**
 * What the page uses, from its files (a Map of path to bytes, paths relative to view/): every class with where it is
 * written, every slot with its element, whether it puts tooltips on controls and whether it shows toasts.
 */
export function pageUse(files) {
  const classes = [];
  const slots = [];
  const icons = [];
  const candidates = new Set();
  let tooltips = false;
  let toasts = false;
  const TOAST = /\btoast\s*\(/;
  for (const [path, bytes] of [...files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    if (!TEXT.test(path) || path === DESIGN_SHEET || path === DESIGN_RUNTIME || path === 'prism.js') continue;
    const text = dec.decode(bytes);
    if (/\.html?$/i.test(path)) {
      for (const tag of htmlTags(text)) {
        const line = lineAt(text, tag.index);
        for (const c of words(tag.attrs.get('class') ?? '')) classes.push({ name: c, file: path, line });
        if (tag.attrs.has('data-slot')) slots.push({ name: tag.attrs.get('data-slot'), tag: tag.tag, attrs: tag.attrs, file: path, line });
        if (tag.attrs.has('data-tooltip')) tooltips = true;
        if (tag.attrs.has('data-icon')) icons.push({ name: tag.attrs.get('data-icon'), file: path, line });
        if (tag.tag === 'script' && tag.body) {
          const found = scriptNames(tag.body);
          for (const [n, i] of found.classes) classes.push({ name: n, file: path, line: lineAt(text, tag.bodyIndex + i) });
          for (const [n, i] of found.slots) slots.push({ name: n, tag: null, attrs: null, file: path, line: lineAt(text, tag.bodyIndex + i) });
          for (const [n, i] of found.icons) icons.push({ name: n, file: path, line: lineAt(text, tag.bodyIndex + i) });
          for (const w of found.strings) candidates.add(w);
          if (TOAST.test(tag.body)) toasts = true;
          if (/data-tooltip/.test(tag.body)) tooltips = true;
        }
      }
    } else if (/\.m?js$/i.test(path)) {
      const found = scriptNames(text);
      for (const [n, i] of found.classes) classes.push({ name: n, file: path, line: lineAt(text, i) });
      for (const [n, i] of found.slots) slots.push({ name: n, tag: null, attrs: null, file: path, line: lineAt(text, i) });
      for (const [n, i] of found.icons) icons.push({ name: n, file: path, line: lineAt(text, i) });
      for (const w of found.strings) candidates.add(w);
      if (TOAST.test(text)) toasts = true;
      if (/data-tooltip/.test(text)) tooltips = true;
    }
  }
  return { classes, slots, icons, candidates, tooltips, toasts };
}

const BASE = `*, ::before, ::after { box-sizing: border-box; border: 0 solid var(--border); }
html { font-family: var(--font-sans); line-height: 1.5; -webkit-text-size-adjust: 100%; -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; text-rendering: optimizeLegibility; }
body { margin: 0; min-height: 100%; background: var(--background); color: var(--foreground); font-size: var(--text-sm); line-height: var(--leading-sm); }
:root.immersive, :root.immersive body { background: transparent; }
h1, h2, h3, h4, h5, h6, p, figure, blockquote, dl, dd, pre { margin: 0; }
h1, h2, h3, h4, h5, h6 { font-size: inherit; font-weight: inherit; text-wrap: balance; }
h1 { font-family: var(--font-display); letter-spacing: var(--tracking-display); }
ol, ul { margin: 0; padding: 0; }
table { border-collapse: collapse; border-color: inherit; text-indent: 0; }
img, svg, video, canvas { display: block; max-width: 100%; }
button, input, select, textarea { font: inherit; color: inherit; letter-spacing: inherit; }
button { cursor: pointer; background: transparent; padding: 0; }
a { color: var(--link); text-underline-offset: 4px; }
::selection { background: color-mix(in srgb, var(--brand) 25%, transparent); }
:focus-visible { outline: var(--ring-width) solid var(--ring); outline-offset: var(--ring-offset); }
[hidden] { display: none !important; }
@media (prefers-reduced-motion: reduce) { *, ::before, ::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; } }`;

/** An icon as a data: URL of its SVG, for a CSS mask: drawn in black, coloured by the element's currentColor. */
export const iconUrl = (name) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`)}`;

const escapeClass = (c) => c.replace(/[^a-zA-Z0-9_-]/g, (ch) => `\\${ch}`);

/** The utilities' rules for the classes given, each once: plain ones, then state prefixes, then breakpoints in order. */
function utilityRules(names) {
  const plain = [];
  const media = Object.fromEntries(Object.keys(PREFIXES).filter((p) => PREFIXES[p].startsWith('(')).map((p) => [p, []]));
  for (const cls of [...new Set(names)].sort()) {
    const parsed = parseClass(cls);
    const decl = parsed && utility(parsed.name);
    if (!decl) continue;
    const states = parsed.prefixes.filter((p) => PREFIXES[p].startsWith(':')).map((p) => PREFIXES[p]).join('');
    const bps = parsed.prefixes.filter((p) => PREFIXES[p].startsWith('('));
    const rule = `.${escapeClass(cls)}${states} { ${decl}; }`;
    if (bps.length === 0) plain.push(rule);
    else media[bps[bps.length - 1]].push(rule);
  }
  return [...plain, ...Object.entries(media).filter(([, r]) => r.length).map(([p, r]) => `@media ${PREFIXES[p]} {\n${r.map((x) => `  ${x}`).join('\n')}\n}`)].join('\n');
}

/**
 * `{ css, js, slots, utilities, parts }` for a page's files and its theme's bytes (or null for the brand). Slots and
 * classes outside the catalogue are left out here; the gate refuses them before a build gets this far.
 */
export function compileDesign(files, themeBytes = null) {
  const use = pageUse(files);
  const theme = resolveTheme(themeBytes);
  const used = new Set(use.slots.map((s) => s.name).filter((s) => s in COMPONENTS));
  if (use.tooltips) used.add('tooltip');
  if (use.toasts) used.add('toast');
  // A slot that holds another's parts brings them: a composer's textarea, a pile's cards.
  if (used.has('composer')) used.add('textarea');
  // The text controls share one set of rules (focus, placeholder, invalid, disabled), kept with input.
  if (used.has('textarea') || used.has('select')) used.add('input');
  if (used.has('pile') || used.has('playing-card')) { used.add('pile'); used.add('playing-card'); }
  const slots = Object.keys(COMPONENTS).filter((s) => used.has(s));
  const parts = [...new Set(slots.map((s) => COMPONENTS[s].runtime).filter(Boolean))];
  if (used.has('textarea')) parts.push('autosize');
  if (used.has('dialog') || used.has('sheet')) parts.push('dialog');
  const utilities = [...new Set([...use.classes.map((c) => c.name), ...use.candidates].filter((c) => { const p = parseClass(c); return p && utility(p.name); }))].sort();
  const icons = [...new Set(use.icons.map((i) => i.name).filter((n) => Object.hasOwn(ICONS, n)))].sort();
  if (icons.length) used.add('icon');
  // Icons a component draws itself (a stat-delta's arrows), as --icon-<name> on :root.
  const drawn = [...new Set([...used].flatMap((s) => COMPONENTS[s]?.icons ?? []))].sort();
  const header = `/* Written by prism-code build: the design system (${DESIGN_SCHEMA}) for this page, theme "${theme.name}". Do not edit; the build writes it again.
   Tokens from ${BRAND_SOURCE.repository} at ${BRAND_SOURCE.commit.slice(0, 12)} (${BRAND_SOURCE.license}); component anatomy after shadcn/ui new-york-v4 (MIT). */`;
  const css = [
    header,
    '@layer tokens, base, components, utilities;',
    `@layer tokens {\n${tokenSheet(theme)}}`,
    `@layer base {\n${BASE}\n}`,
    `@layer components {\n${Object.keys(COMPONENTS).filter((s) => used.has(s)).map((s) => COMPONENTS[s].css).filter(Boolean).join('\n')}${icons.length ? `\n${icons.map((n) => `[data-icon="${n}"] { --icon: url("${iconUrl(n)}"); }`).join('\n')}` : ''}${drawn.length ? `\n:root { ${drawn.map((n) => `--icon-${n}: url("${iconUrl(n)}");`).join(' ')} }` : ''}\n}`,
    `@layer utilities {\n${utilityRules(utilities)}\n}`,
  ].join('\n') + '\n';
  return { css, js: runtimeScript([...new Set(parts)].sort()), slots: Object.keys(COMPONENTS).filter((s) => used.has(s)), utilities, icons, parts: ['core', ...new Set(parts)].sort() };
}

/** Whether a page uses the design system: its entry links prism.css. A page that does not keeps its bytes exactly. */
export function usesDesign(files) {
  const entry = files.get('index.html');
  if (!entry) return false;
  return htmlTags(dec.decode(entry)).some((t) => t.tag === 'link' && /\bstylesheet\b/i.test(t.attrs.get('rel') ?? '') && (t.attrs.get('href') ?? '').replace(/^\.\//, '') === DESIGN_SHEET);
}
