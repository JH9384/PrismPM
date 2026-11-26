// DK-54: the design system (src/design/). Tokens generated from the brand kit's DTCG file; a catalogue of components;
// prism.css and prism-ui.js compiled from only what a page uses, the same bytes for the same files; a gate that refuses
// what is off the system with a remedy that fixes it; a theme of the app's own, held to contrast.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tokensModule } from '../scripts/design-tokens.mjs';
import { iconsModule } from '../scripts/design-icons.mjs';
import { ICONS } from '../src/design/icons.mjs';
import { ADOPTED_FILES, shadcnParity } from '../src/design/adopt.mjs';
import { SHADCN_CSS, SHADCN_SLOTS, SHADCN_SOURCE } from '../src/design/shadcn.mjs';
import { kappa } from '../src/blake3.mjs';
import { COMPONENTS, CONTRAST_PAIRS } from '../src/design/catalogue.mjs';
import { DESIGN_RUNTIME, DESIGN_SHEET, compileDesign, usesDesign } from '../src/design/compile.mjs';
import { designCatalogue, designMarkdown, DESIGN_RULES } from '../src/design/describe.mjs';
import { CONTRAST_MINIMUM, checkDesign } from '../src/design/gate.mjs';
import { RUNTIME_PARTS, runtimeScript } from '../src/design/runtime.mjs';
import { COLOR_ROLES, PRESETS, contrastOf, resolveTheme, tokenSheet } from '../src/design/system.mjs';
import { known, nearest } from '../src/design/utilities.mjs';
import { PAGE_CLIENT, appViewBundle, pageFiles } from '../src/journey/app-view.mjs';
import { pageDigest } from '../src/journey/project.mjs';
import { decodeHoloview } from '../src/view.mjs';

const enc = new TextEncoder();
const dec = new TextDecoder();
const HEAD = '<link rel="stylesheet" href="prism.css"><script src="prism-ui.js"></script>';
const app = (files) => new Map(Object.entries(files).map(([p, t]) => [`/${p}`, enc.encode(t)]));
const page = (html, more = {}) => app({ 'view/index.html': `${HEAD}${html}`, ...more });
const codes = (files) => checkDesign(files).map((d) => d.code);
const VIEW = { title: 'T', heading: 'H', inputLabel: 'I', submitLabel: 'S', outputLabel: 'O', inputError: 'E', responseError: 'R' };
const LIMITS = { requestMaximum: 64, responseMaximum: 128 };

test('the tokens prism-code ships are what scripts/design-tokens.mjs writes from the brand kit file, byte for byte', () => {
  const source = readFileSync(new URL('../design-source/hologram-tokens.json', import.meta.url));
  assert.equal(readFileSync(new URL('../src/design/tokens.mjs', import.meta.url), 'utf8'), tokensModule(source));
});

test("the brand's theme: every colour role in light and dark, and every text pair the catalogue sets is legible", () => {
  const brand = resolveTheme();
  assert.equal(brand.name, 'Hologram');
  assert.ok(COLOR_ROLES.length >= 50);
  for (const role of COLOR_ROLES) assert.match(brand.light[role], /^#/);
  for (const mode of ['light', 'dark']) for (const [fg, bg] of CONTRAST_PAIRS) assert.ok(contrastOf(brand[mode], fg, bg) >= CONTRAST_MINIMUM, `${mode} ${JSON.stringify(fg)} on ${JSON.stringify(bg)}`);
  assert.deepEqual(checkDesign(page('<main></main>')), []);
  const css = tokenSheet(brand);
  assert.match(css, /:root\.dark \{/);
  assert.match(css, /prefers-color-scheme: dark/);
  // Immersive lets only the ground go; --background stays a colour for whatever is set in it.
  assert.doesNotMatch(css, /--background: transparent/);
});

test("an app's own theme sets roles, radii, families and modes, and a file that is not a theme is refused by name", () => {
  const theme = resolveTheme(enc.encode(JSON.stringify({ schema: 'prism/theme/1', name: 'Starfleet', modes: ['dark'], dark: { primary: '#ff9d00', 'primary-foreground': '#05070d' }, radius: { md: '0.25rem' }, font: { display: 'Orbitron, Archivo' } })));
  assert.equal(theme.dark.primary, '#ff9d00');
  assert.equal(theme.radius.md, '0.25rem');
  assert.deepEqual(theme.modes, ['dark', 'immersive']);
  assert.doesNotMatch(tokenSheet(theme), /prefers-color-scheme/);
  for (const bad of ['nope', '{}', '{"schema":"prism/theme/1","light":{"primry":"#000"}}', '{"schema":"prism/theme/1","light":{"primary":"red"}}', '{"schema":"prism/theme/1","radius":{"md":"13px"}}', '{"schema":"prism/theme/1","shadow":1}']) {
    assert.throws(() => resolveTheme(enc.encode(bad)), (e) => e.code === 'design.theme' && /theme\.json/.test(e.remediation), bad);
  }
  assert.deepEqual(codes(page('<main></main>', { 'design/theme.json': 'nope' })), ['design.theme']);
});

test('planted defects: each is refused with its own code, its file and line, and a remedy', () => {
  const html = [
    '<main class="p-[13px] bg-red-500 flex" style="color: red">',
    '<span data-slot="buton"></span><div data-slot="button">x</div><button data-slot="button" data-variant="huge">x</button>',
    '<svg><path fill="#ff0000"/></svg><style>p {}</style>',
    '</main>',
  ].join('\n');
  const found = checkDesign(page(html, {
    'view/app.js': "import { x } from './y.js';\nel.style.padding = '13px';\nctx.fillStyle = '#ff0000';\ndocument.querySelector('#add');",
    'view/own.css': '.a { color: #fff; padding: 13px; font-family: Arial; transition: opacity 200ms; }\n[data-slot=button] { gap: var(--nope); }\n@font-face { font-family: X; }',
  }));
  const by = (code) => found.filter((d) => d.code === code);
  assert.deepEqual(by('design.class').map((d) => [d.file, d.line, d.remediation]), [['view/index.html', 1, 'Use "p-3".'], ['view/index.html', 1, 'Use "bg-destructive".']]);
  assert.equal(by('design.slot').length, 3);
  assert.match(by('design.slot')[1].remediation, /<button>/);
  assert.match(by('design.slot')[2].remediation, /"outline"/);
  assert.deepEqual(by('design.inline-style').map((d) => d.file), ['view/index.html', 'view/index.html', 'view/app.js']);
  assert.deepEqual(by('design.color').map((d) => `${d.file}:${d.line}`), ['view/index.html:3', 'view/app.js:3', 'view/own.css:1']);
  assert.deepEqual(by('design.import').map((d) => `${d.file}:${d.line}`), ['view/app.js:1']);
  assert.deepEqual(by('design.value').map((d) => d.remediation.split(',')[0]), ['Use var(--space-3)', 'Use var(--duration) and var(--ease)', 'Name a token (prism-code design --json lists them)']);
  assert.equal(by('design.font').length, 2);
  assert.deepEqual(by('design.fork').map((d) => `${d.file}:${d.line}`), ['view/own.css:2']);
  for (const d of found) { assert.ok(DESIGN_RULES[d.code], d.code); assert.match(d.remediation, /^(Use|Name|Put|Add|Load|Read|Change|Write)\b/, d.code); }
  // The remedy fixes it: the class the gate names is in the vocabulary, and the page with it passes.
  assert.deepEqual(codes(page('<main class="p-3 bg-destructive flex"></main>')), []);
  // A page that does not link the system's sheet is its author's own design: the gate holds nothing of it.
  assert.deepEqual(codes(app({ 'view/index.html': '<main class="my-own" style="color:#123"><style>p{color:red}</style><script type="module">import "./x.mjs";</script></main>' })), []);
  assert.deepEqual(codes(page('<div data-slot="tabs"></div>').set('/view/index.html', enc.encode('<link rel="stylesheet" href="prism.css"><div data-slot="tabs"></div>'))), ['design.system']);
});

test('a theme whose text is not legible is refused with the pair, the ratio and the role to change', () => {
  const found = checkDesign(page('<main></main>', { 'design/theme.json': JSON.stringify({ schema: 'prism/theme/1', light: { primary: '#eeeeee' } }) }));
  assert.ok(found.length >= 1);
  assert.ok(found.every((d) => d.code === 'design.contrast' && d.file === 'design/theme.json'));
  assert.match(found[0].message, /primary-foreground on primary is 1\.\d\d:1/);
  assert.match(found[0].remediation, /"light\.primary-foreground" or "light\.primary"/);
});

test('the vocabulary: Tailwind names bound to tokens, with prefixes; the nearest name for one that is not', () => {
  for (const c of ['flex', 'md:grid-cols-3', 'hover:bg-accent', 'bg-primary/10', 'text-muted-foreground', 'gap-4', 'max-w-3xl', 'sr-only', 'lg:col-span-2']) assert.ok(known(c), c);
  for (const c of ['p-[13px]', 'bg-red-500', 'text-white', 'gap-7', 'xl:flex', 'grid-cols-[1fr_2fr]']) assert.ok(!known(c), c);
  assert.equal(nearest('md:p-[30px]'), 'md:p-8');
  assert.equal(nearest('text-[15px]'), 'text-sm');
  assert.equal(nearest('text-white'), 'text-primary-foreground');
  assert.equal(nearest('rounded-2xl'), 'rounded-xl');
});

test('prism.css and prism-ui.js hold only what the page uses, and the same files give the same bytes', () => {
  const files = new Map([['index.html', enc.encode(`${HEAD}<main class="flex md:grid-cols-3"><button data-slot="button">Go</button><div data-slot="tabs"></div></main>`)], ['app.js', enc.encode("ui.toast('x'); el.className = 'gap-2';")]]);
  const a = compileDesign(files);
  const b = compileDesign(new Map(files));
  assert.equal(a.css, b.css);
  assert.equal(a.js, b.js);
  assert.deepEqual(a.slots, ['button', 'tabs', 'toast']);
  assert.deepEqual(a.utilities, ['flex', 'gap-2', 'md:grid-cols-3']);
  assert.deepEqual(a.parts, ['core', 'tabs', 'toast']);
  assert.doesNotMatch(a.css, /data-slot=card\]/);
  assert.match(a.css, /@media \(min-width: 48rem\) \{\n {2}\.md\\:grid-cols-3/);
  const themed = compileDesign(files, enc.encode(JSON.stringify({ schema: 'prism/theme/1', name: 'Mine', light: { primary: '#123456' } })));
  assert.match(themed.css, /--primary: #123456;/);
  assert.match(themed.css, /theme "Mine"/);
});

test('every runtime part, alone and together, is one classic script with no import', () => {
  for (const names of [[], ...Object.keys(RUNTIME_PARTS).map((n) => [n]), Object.keys(RUNTIME_PARTS)]) {
    const js = runtimeScript(names);
    assert.doesNotThrow(() => new Function(js), names.join());
    assert.doesNotMatch(js, /\bimport\b|\bexport\b/);
  }
});

test('the build adds prism.css and prism-ui.js only to a page that links prism.css, and refuses a page holding its own', () => {
  const plain = app({ 'view/index.html': '<h1>App</h1>' });
  const before = appViewBundle(VIEW, LIMITS, plain);
  assert.equal(before.design, null);
  assert.deepEqual([...decodeHoloview(before.bytes).files.keys()], ['index.html', PAGE_CLIENT]);
  const designed = page('<main class="p-4"><button data-slot="button">Go</button></main>');
  const made = appViewBundle(VIEW, LIMITS, designed);
  const files = decodeHoloview(made.bytes).files;
  assert.deepEqual([...files.keys()], ['index.html', DESIGN_RUNTIME, DESIGN_SHEET, PAGE_CLIENT]);
  assert.deepEqual(made.design.components, ['button']);
  assert.deepEqual(appViewBundle(VIEW, LIMITS, designed).bytes, made.bytes);
  const themed = appViewBundle(VIEW, LIMITS, new Map([...designed, ['/design/theme.json', enc.encode('{"schema":"prism/theme/1","light":{"primary":"#123456"}}')]]));
  assert.notDeepEqual(themed.bytes, made.bytes);
  for (const name of [DESIGN_SHEET, DESIGN_RUNTIME]) assert.throws(() => pageFiles(page('', { [`view/${name}`]: 'x' })), (e) => e.code === 'page.reserved');
  assert.ok(usesDesign(new Map([['index.html', enc.encode('<link href="./prism.css" rel="stylesheet">')]])));
});

test("a change to the app's theme changes its page's identity, so verify sees the build is stale", () => {
  const dir = mkdtempSync(join(tmpdir(), 'prism-design-'));
  try {
    mkdirSync(join(dir, 'view'));
    writeFileSync(join(dir, 'view', 'index.html'), HEAD);
    const plain = pageDigest(dir);
    mkdirSync(join(dir, 'design'));
    writeFileSync(join(dir, 'design', 'theme.json'), '{"schema":"prism/theme/1"}');
    assert.notEqual(pageDigest(dir), plain);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("init's starter page is built from the system: it passes the gate, loads the runtime and imports nothing", () => {
  const dir = new URL('../templates/view/', import.meta.url);
  const files = new Map(readdirSync(dir).map((f) => [`/view/${f}`, new Uint8Array(readFileSync(new URL(f, dir)))]));
  assert.deepEqual([...files.keys()].sort(), ['/view/app.js', '/view/index.html']);
  assert.deepEqual(checkDesign(files), []);
  // No import (a holospace inlines each file) and no focus taken at load (a View may not without a gesture).
  assert.doesNotMatch(dec.decode(files.get('/view/app.js')), /^\s*import\b|^\S[^\n]*\.focus\(\)/m);
});

test('the catalogue: every component has its elements, a summary and an example that passes the gate, and prism.design/1 says it all', () => {
  const html = [];
  for (const c of Object.values(COMPONENTS)) {
    assert.ok(c.elements.length > 0 && c.summary.length > 5, c.slot);
    if (c.example.startsWith('<')) html.push(c.example);
  }
  assert.deepEqual(checkDesign(page(`<main>${html.join('\n')}</main>`)), []);
  const d = designCatalogue();
  assert.equal(d.schema, 'prism.design/1');
  assert.equal(d.components.length, Object.keys(COMPONENTS).length);
  for (const slot of ['button', 'input', 'textarea', 'select', 'checkbox', 'switch', 'slider', 'card', 'list', 'table', 'tabs', 'dialog', 'sheet', 'popover', 'tooltip', 'toast', 'badge', 'avatar', 'skeleton', 'empty', 'alert', 'field', 'field-error', 'chart', 'board', 'pile', 'playing-card']) assert.ok(COMPONENTS[slot], slot);
  assert.match(designMarkdown(), /^# The Prism design system/);
  assert.equal(readFileSync(new URL('../skill/references/design.md', import.meta.url), 'utf8'), designMarkdown());
});

test('the icons are a pinned lucide subset, written by scripts/design-icons.mjs byte for byte, and a page carries only those it names', () => {
  const subset = readFileSync(new URL('../design-source/lucide-icons.json', import.meta.url));
  assert.equal(readFileSync(new URL('../src/design/icons.mjs', import.meta.url), 'utf8'), iconsModule(subset));
  assert.ok(Object.keys(ICONS).length >= 150);
  const made = compileDesign(new Map([['index.html', enc.encode(`${HEAD}<span data-slot="icon" data-icon="trash-2" aria-hidden="true"></span>`)]]));
  assert.deepEqual(made.icons, ['trash-2']);
  assert.ok(made.css.includes('[data-icon="trash-2"] { --icon: url("data:image/svg+xml,'));
  assert.doesNotMatch(made.css, /data-icon="scissors"/);
  const refused = checkDesign(page('<span data-slot="icon" data-icon="trash"></span>'));
  assert.deepEqual(refused.map((d) => d.code), ['design.icon']);
  assert.match(refused[0].remediation, /"trash-2"/);
});

test('every preset is a theme that passes the contrast gate in each of its modes, and a theme may start from one', () => {
  for (const name of Object.keys(PRESETS)) {
    const theme = enc.encode(JSON.stringify({ schema: 'prism/theme/1', preset: name }));
    assert.deepEqual(checkDesign(page('<main></main>', { 'design/theme.json': new TextDecoder().decode(theme) })), [], name);
  }
  const mine = resolveTheme(enc.encode(JSON.stringify({ schema: 'prism/theme/1', preset: 'terracotta', light: { primary: '#8a3a22' } })));
  assert.equal(mine.name, 'Terracotta');
  assert.equal(mine.light.primary, '#8a3a22');
  assert.match(mine.font.display, /Iowan Old Style/);
  assert.throws(() => resolveTheme(enc.encode('{"schema":"prism/theme/1","preset":"neon"}')), (e) => e.code === 'design.theme');
});

test('a class kept in a script string is compiled, and toasts are found however they are called', () => {
  const made = compileDesign(new Map([['index.html', enc.encode(HEAD)], ['app.js', enc.encode("const { toast } = ui; const wide = 'gap-24 md:grid-cols-5'; ui.h('div', { class: wide }); toast('Saved');")]]));
  assert.ok(made.utilities.includes('gap-24') && made.utilities.includes('md:grid-cols-5'));
  assert.ok(made.parts.includes('toast'));
});

test("the shadcn/ui components are shadcn's own: compiled from its pinned source, each file held to its label, with Prism's additions apart", () => {
  assert.equal(SHADCN_SOURCE.repository, 'shadcn-ui/ui');
  assert.equal(SHADCN_SOURCE.license, 'MIT');
  assert.match(SHADCN_SOURCE.commit, /^[0-9a-f]{40}$/);
  assert.deepEqual(Object.keys(SHADCN_SOURCE.files).sort(), [...ADOPTED_FILES].sort());
  for (const file of ADOPTED_FILES) {
    const bytes = new Uint8Array(readFileSync(new URL(`../design-source/shadcn-ui/ui/${file}`, import.meta.url)));
    assert.equal(SHADCN_SOURCE.files[file], kappa(bytes), `${file} is not the source shadcn.mjs was written from; run scripts/design-shadcn.mjs`);
  }
  // Every slot the source marks is in the catalogue under shadcn's own name, with shadcn's rules first.
  const taken = Object.values(COMPONENTS).filter((c) => c.origin === 'shadcn');
  assert.ok(taken.length >= 100, String(taken.length));
  for (const c of taken) {
    assert.ok(SHADCN_SLOTS[c.slot] && c.source === SHADCN_SLOTS[c.slot].file, c.slot);
    assert.ok(c.css.startsWith(SHADCN_CSS[c.slot]), c.slot);
  }
  for (const slot of ['card', 'card-header', 'card-action', 'button', 'badge', 'item', 'item-media', 'field', 'field-label', 'empty', 'input-group', 'input-group-addon', 'sidebar-menu-button', 'tabs-trigger', 'toggle-group-item', 'breadcrumb', 'native-select', 'kbd', 'table']) assert.equal(COMPONENTS[slot]?.origin, 'shadcn', slot);
  assert.deepEqual(COMPONENTS.button.variants['data-variant'].slice(0, 6), ['default', 'destructive', 'outline', 'secondary', 'ghost', 'link']);
  // No variable of the sheet names itself, and the parity table says where every shadcn component stands.
  assert.doesNotMatch(tokenSheet(), /(--[\w-]+):\s*var\(\1\)/);
  const parity = shadcnParity();
  assert.equal(parity.filter((p) => p.status === 'shadcn source').length, ADOPTED_FILES.length);
  assert.ok(parity.some((p) => p.component === 'dialog' && p.status.startsWith('Prism, on a native element')));
});

test("a page's sheet and runtime are named by their κ-labels, the same for the same page", () => {
  const files = page('<main class="p-4"><button data-slot="button">Go</button></main>');
  const a = appViewBundle(VIEW, LIMITS, files).design;
  const b = appViewBundle(VIEW, LIMITS, new Map(files)).design;
  assert.match(a.sheet, /^blake3:[0-9a-f]{64}$/);
  assert.match(a.runtime, /^blake3:[0-9a-f]{64}$/);
  assert.deepEqual(a, b);
});
