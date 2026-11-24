// Spike D: closed vocabulary. Reads src/index.html, emits dist/ with ui.css holding tokens, only the components
// the page uses and only the utilities it uses; refuses any class or slot outside the vocabulary.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const here = import.meta.dirname;
const tokens = readFileSync(join(here, '..', 'common', 'tokens.css'), 'utf8');
const SRC = process.argv[2] ?? join(here, 'src'); const OUT = process.argv[3] ?? join(here, 'dist');
const html = readFileSync(join(SRC, 'index.html'), 'utf8');

const SHADOW = ':root{--shadow-xs:0 1px 2px 0 rgb(0 0 0 / .05);--shadow-sm:0 1px 3px 0 rgb(0 0 0 / .1),0 1px 2px -1px rgb(0 0 0 / .1)}';
const BASE = `*,::before,::after{box-sizing:border-box;border:0 solid var(--border)}
html{font-family:var(--font-sans);-webkit-font-smoothing:antialiased;line-height:1.5}
body{margin:0;background:var(--background);color:var(--foreground);font-size:var(--text-sm)}
h1,h2,h3,p,figure{margin:0}h1,h2,h3{font-size:inherit;font-weight:inherit}
:focus-visible{outline:var(--ring-width) solid var(--ring);outline-offset:var(--ring-offset)}
@media (prefers-reduced-motion:reduce){*,::before,::after{animation:none!important;transition:none!important}}`;

const ring = 'outline:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--ring) 50%,transparent);border-color:var(--ring)';
const COMPONENTS = {
  page: `[data-slot=page]{max-width:72rem;margin-inline:auto;padding:0 var(--space-4) var(--space-10)}@media (min-width:48rem){[data-slot=page]{padding-inline:var(--space-8)}}`,
  button: `[data-slot=button]{display:inline-flex;align-items:center;justify-content:center;gap:var(--space-2);white-space:nowrap;height:2.25rem;padding:0 var(--space-4);border-radius:var(--radius-md);font:inherit;font-size:var(--text-sm);font-weight:var(--weight-medium);background:var(--primary);color:var(--primary-foreground);box-shadow:var(--shadow-xs);cursor:pointer;transition:background-color var(--duration) var(--ease),color var(--duration) var(--ease)}
[data-slot=button]:hover{background:var(--primary-hover)}
[data-slot=button]:focus-visible{${ring}}
[data-slot=button]:disabled{opacity:.5;pointer-events:none}
[data-slot=button][data-variant=outline]{background:var(--background);color:var(--foreground);border:var(--border-width) solid var(--border)}
[data-slot=button][data-variant=outline]:hover,[data-slot=button][data-variant=ghost]:hover{background:var(--accent);color:var(--accent-foreground)}
[data-slot=button][data-variant=secondary]{background:var(--secondary);color:var(--secondary-foreground)}
[data-slot=button][data-variant=ghost]{background:transparent;color:var(--foreground);box-shadow:none}
[data-slot=button][data-variant=destructive]{background:var(--destructive);color:var(--destructive-foreground)}
[data-slot=button][data-size=sm]{height:2rem;padding:0 var(--space-3);gap:calc(var(--space-1) * 1.5)}
[data-slot=button][data-size=lg]{height:2.5rem;padding:0 var(--space-6)}
[data-slot=button][data-size=icon]{width:2.25rem;padding:0}`,
  badge: `[data-slot=badge]{display:inline-flex;align-items:center;gap:var(--space-1);border:var(--border-width) solid transparent;border-radius:var(--radius-md);padding:calc(var(--space-1) / 2) var(--space-2);font-size:var(--text-xs);font-weight:var(--weight-medium);line-height:var(--leading-xs);white-space:nowrap;background:var(--primary);color:var(--primary-foreground)}
[data-slot=badge][data-variant=secondary]{background:var(--secondary);color:var(--secondary-foreground)}
[data-slot=badge][data-variant=outline]{background:transparent;color:var(--foreground);border-color:var(--border)}
[data-slot=badge][data-variant=success]{background:var(--success-subtle);color:var(--success);border-color:var(--success-border)}
[data-slot=badge][data-variant=destructive]{background:var(--destructive-subtle);color:var(--destructive);border-color:var(--destructive-border)}`,
  card: `[data-slot=card]{display:flex;flex-direction:column;gap:var(--space-6);padding:var(--space-6) 0;background:var(--card);color:var(--card-foreground);border:var(--border-width) solid var(--border);border-radius:var(--radius-xl);box-shadow:var(--shadow-sm)}
:root.immersive [data-slot=card]{background:color-mix(in srgb,var(--card) 82%,transparent);backdrop-filter:blur(16px)}`,
  'card-header': `[data-slot=card-header]{display:grid;gap:calc(var(--space-1) * 1.5);padding:0 var(--space-6)}`,
  'card-title': `[data-slot=card-title]{font-weight:var(--weight-semibold);line-height:1}`,
  'card-description': `[data-slot=card-description]{color:var(--muted-foreground);font-size:var(--text-sm)}`,
  'card-content': `[data-slot=card-content]{padding:0 var(--space-6)}`,
  field: `[data-slot=field]{display:grid;gap:var(--space-2)}`,
  label: `[data-slot=label]{font-size:var(--text-sm);font-weight:var(--weight-medium);line-height:1}
[data-invalid] [data-slot=label]{color:var(--destructive)}`,
  input: `[data-slot=input],[data-slot=select]{width:100%;min-width:0;height:2.25rem;padding:var(--space-1) var(--space-3);border:var(--border-width) solid var(--input);border-radius:var(--radius-md);background:transparent;color:inherit;font:inherit;font-size:var(--text-base);box-shadow:var(--shadow-xs);transition:border-color var(--duration) var(--ease),box-shadow var(--duration) var(--ease)}
@media (min-width:48rem){[data-slot=input],[data-slot=select]{font-size:var(--text-sm)}}
[data-slot=input]::placeholder{color:var(--muted-foreground)}
[data-slot=input]:focus-visible,[data-slot=select]:focus-visible{${ring}}
[data-slot=input][aria-invalid=true]{border-color:var(--destructive);box-shadow:0 0 0 3px color-mix(in srgb,var(--destructive) 20%,transparent)}
[data-slot=select] option{background:var(--popover);color:var(--popover-foreground)}`,
  select: '',
  'field-error': `[data-slot=field-error]{color:var(--destructive);font-size:var(--text-sm)}`,
  table: `[data-slot=table]{width:100%;border-collapse:collapse;font-size:var(--text-sm);caption-side:bottom}
[data-slot=table] th{height:2.5rem;padding:0 var(--space-2);text-align:start;font-weight:var(--weight-medium);color:var(--foreground);white-space:nowrap}
[data-slot=table] td{padding:var(--space-2);white-space:nowrap}
[data-slot=table] tr{border-bottom:var(--border-width) solid var(--border);transition:background-color var(--duration) var(--ease)}
[data-slot=table] tbody tr:last-child{border-bottom:0}
[data-slot=table] tbody tr:hover{background:color-mix(in srgb,var(--muted) 50%,transparent)}
[data-slot=table] [data-align=end]{text-align:end;font-variant-numeric:tabular-nums}`,
  chart: `[data-slot=chart] svg{display:block;width:100%;height:auto;overflow:visible}
[data-slot=chart] .bar{fill:var(--chart-2)}[data-slot=chart] .bar.top{fill:var(--chart-1)}
[data-slot=chart] text{fill:var(--muted-foreground);font-size:12px;font-family:var(--font-sans)}`,
};

// Utilities: the Tailwind names an agent already knows, bounded to the tokens. Anything else does not exist.
const SPACE = ['0', '1', '2', '3', '4', '5', '6', '8', '10', '12', '16'];
const COLORS = ['background', 'foreground', 'card', 'card-foreground', 'primary', 'primary-foreground', 'secondary', 'secondary-foreground', 'muted', 'muted-foreground', 'accent', 'accent-foreground', 'destructive', 'success', 'warning', 'info', 'border', 'brand', 'brand-foreground'];
const U = new Map();
const add = (n, d) => U.set(n, d);
for (const v of ['flex', 'grid', 'block', 'hidden', 'inline-flex']) add(v, `display:${v === 'hidden' ? 'none' : v}`);
for (const [k, v] of Object.entries({ start: 'flex-start', center: 'center', end: 'flex-end', baseline: 'baseline', stretch: 'stretch' })) add(`items-${k}`, `align-items:${v}`);
for (const [k, v] of Object.entries({ start: 'flex-start', center: 'center', end: 'flex-end', between: 'space-between' })) add(`justify-${k}`, `justify-content:${v}`);
add('flex-col', 'flex-direction:column'); add('flex-wrap', 'flex-wrap:wrap'); add('flex-1', 'flex:1 1 0%'); add('w-full', 'width:100%'); add('mx-auto', 'margin-inline:auto');
for (const n of [1, 2, 3, 4, 6, 12]) add(`grid-cols-${n}`, `grid-template-columns:repeat(${n},minmax(0,1fr))`);
for (const s of SPACE) {
  add(`gap-${s}`, `gap:var(--space-${s})`);
  for (const [p, props] of Object.entries({ p: ['padding'], px: ['padding-inline'], py: ['padding-block'], pt: ['padding-top'], pb: ['padding-bottom'], m: ['margin'], mt: ['margin-top'], mb: ['margin-bottom'] })) add(`${p}-${s}`, props.map((x) => `${x}:var(--space-${s})`).join(';'));
}
for (const k of ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl']) add(`text-${k}`, `font-size:var(--text-${k});line-height:var(--leading-${k})`);
for (const k of ['normal', 'medium', 'semibold', 'bold']) add(`font-${k}`, `font-weight:var(--weight-${k})`);
add('font-display', 'font-family:var(--font-display);letter-spacing:var(--tracking-display)'); add('font-mono', 'font-family:var(--font-mono)');
add('tracking-tight', 'letter-spacing:-0.025em'); add('tabular-nums', 'font-variant-numeric:tabular-nums'); add('truncate', 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap');
for (const c of COLORS) { add(`text-${c}`, `color:var(--${c})`); add(`bg-${c}`, `background-color:var(--${c})`); add(`border-${c}`, `border-color:var(--${c})`); }
for (const k of ['sm', 'md', 'lg', 'xl', 'full']) add(`rounded-${k}`, `border-radius:var(--radius-${k})`);
add('border', 'border-width:var(--border-width)'); add('border-b', 'border-bottom-width:var(--border-width)');
const BREAK = { sm: '40rem', md: '48rem', lg: '64rem' };

const escape = (c) => c.replace(/[:]/g, '\\$&');
const used = new Set([...html.matchAll(/\bclass="([^"]*)"/g)].flatMap((m) => m[1].split(/\s+/).filter(Boolean)));
const slots = new Set([...html.matchAll(/\bdata-slot="([^"]*)"/g)].map((m) => m[1]));
const errors = [];
const rules = { base: [], sm: [], md: [], lg: [] };
for (const cls of [...used].sort()) {
  const [bp, name] = cls.includes(':') ? cls.split(':') : ['base', cls];
  if (!(bp in rules) || !U.has(name)) { errors.push(`design.class: "${cls}" is not in the vocabulary`); continue; }
  rules[bp].push(`.${escape(cls)}{${U.get(name)}}`);
}
const comps = [];
for (const s of [...slots].sort()) {
  if (!(s in COMPONENTS)) { errors.push(`design.slot: data-slot="${s}" is not a catalogue component`); continue; }
  comps.push(COMPONENTS[s]);
}
if (errors.length) { console.error(errors.join('\n')); process.exit(2); }
const utilities = rules.base.join('') + Object.entries(BREAK).map(([b, w]) => (rules[b].length ? `@media (min-width:${w}){${rules[b].join('')}}` : '')).join('');
const css = `${tokens}${SHADOW}\n@layer base,components,utilities;\n@layer base{${BASE}}\n@layer components{${comps.join('\n')}}\n@layer utilities{${utilities}}\n`;
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'ui.css'), css);
writeFileSync(join(OUT, 'index.html'), html);
writeFileSync(join(OUT, 'ui.js'), readFileSync(join(here, 'src', 'ui.js')));
console.log(`ui.css ${Buffer.byteLength(css)} bytes: ${comps.length} components, ${used.size} utilities`);
