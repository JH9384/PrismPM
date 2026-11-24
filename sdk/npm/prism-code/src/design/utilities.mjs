/**
 * The utilities (`prism.design/1`, DK-54): Tailwind's names, which every agent already writes, each bound to a token.
 * There are no arbitrary values (`p-[13px]`) and no palette colours (`bg-red-500`): such a class has no CSS, so the
 * gate refuses it and names the nearest one that exists. Imports nothing of Node.
 */
import { BRAND_SCALE } from './tokens.mjs';
import { COLOR_ROLES, PRISM_ADDITIONS } from './system.mjs';

const SPACE = [...Object.keys(BRAND_SCALE.space), ...Object.keys(PRISM_ADDITIONS.space)];
const TEXT = Object.keys(BRAND_SCALE.text);
const RADIUS = ['none', ...Object.keys(BRAND_SCALE.radius), 'full'];
const SIZES = Object.keys(PRISM_ADDITIONS.size);
const ALPHA = ['5', '10', '20', '30', '40', '50', '60', '70', '80', '90'];
/** The responsive and state prefixes a utility may carry, in the order their rules are written. */
export const PREFIXES = Object.freeze({ sm: '(min-width: 40rem)', md: '(min-width: 48rem)', lg: '(min-width: 64rem)', hover: ':hover', 'focus-visible': ':focus-visible', disabled: ':disabled' });

const table = new Map();
const add = (name, css) => table.set(name, css);
const space = (k) => `var(--space-${k})`;

for (const [n, v] of Object.entries({ block: 'block', inline: 'inline', 'inline-block': 'inline-block', flex: 'flex', 'inline-flex': 'inline-flex', grid: 'grid', 'inline-grid': 'inline-grid', contents: 'contents', hidden: 'none' })) add(n, `display: ${v}`);
add('sr-only', 'position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border-width: 0');
add('not-sr-only', 'position: static; width: auto; height: auto; margin: 0; overflow: visible; clip: auto; white-space: normal');
for (const [n, v] of Object.entries({ 'flex-row': 'flex-direction: row', 'flex-col': 'flex-direction: column', 'flex-row-reverse': 'flex-direction: row-reverse', 'flex-col-reverse': 'flex-direction: column-reverse', 'flex-wrap': 'flex-wrap: wrap', 'flex-nowrap': 'flex-wrap: nowrap', 'flex-1': 'flex: 1 1 0%', 'flex-auto': 'flex: 1 1 auto', 'flex-none': 'flex: none', grow: 'flex-grow: 1', 'shrink-0': 'flex-shrink: 0' })) add(n, v);
for (const [k, v] of Object.entries({ start: 'flex-start', center: 'center', end: 'flex-end', baseline: 'baseline', stretch: 'stretch' })) { add(`items-${k}`, `align-items: ${v}`); add(`self-${k}`, `align-self: ${v}`); }
for (const [k, v] of Object.entries({ start: 'flex-start', center: 'center', end: 'flex-end', between: 'space-between', around: 'space-around', evenly: 'space-evenly' })) add(`justify-${k}`, `justify-content: ${v}`);
for (const [k, v] of Object.entries({ start: 'start', center: 'center', end: 'end', between: 'space-between' })) add(`content-${k}`, `align-content: ${v}`);
add('place-items-center', 'place-items: center'); add('place-content-center', 'place-content: center'); add('justify-items-center', 'justify-items: center'); add('justify-self-end', 'justify-self: end'); add('justify-self-center', 'justify-self: center');
for (let n = 1; n <= 12; n++) { add(`grid-cols-${n}`, `grid-template-columns: repeat(${n}, minmax(0, 1fr))`); add(`col-span-${n}`, `grid-column: span ${n} / span ${n}`); }
for (let n = 1; n <= 6; n++) { add(`grid-rows-${n}`, `grid-template-rows: repeat(${n}, minmax(0, 1fr))`); add(`row-span-${n}`, `grid-row: span ${n} / span ${n}`); }
add('col-span-full', 'grid-column: 1 / -1'); add('grid-flow-col', 'grid-auto-flow: column'); add('auto-rows-min', 'grid-auto-rows: min-content');
for (const k of SPACE) {
  add(`gap-${k}`, `gap: ${space(k)}`); add(`gap-x-${k}`, `column-gap: ${space(k)}`); add(`gap-y-${k}`, `row-gap: ${space(k)}`);
  for (const [p, props] of Object.entries({ p: ['padding'], px: ['padding-inline'], py: ['padding-block'], pt: ['padding-top'], pr: ['padding-right'], pb: ['padding-bottom'], pl: ['padding-left'], m: ['margin'], mx: ['margin-inline'], my: ['margin-block'], mt: ['margin-top'], mr: ['margin-right'], mb: ['margin-bottom'], ml: ['margin-left'] })) add(`${p}-${k}`, props.map((x) => `${x}: ${space(k)}`).join('; '));
  for (const [p, prop] of Object.entries({ w: 'width', h: 'height', 'min-w': 'min-width', 'min-h': 'min-height' })) add(`${p}-${k}`, `${prop}: ${space(k)}`);
  add(`size-${k}`, `width: ${space(k)}; height: ${space(k)}`);
  add(`top-${k}`, `top: ${space(k)}`); add(`bottom-${k}`, `bottom: ${space(k)}`); add(`left-${k}`, `left: ${space(k)}`); add(`right-${k}`, `right: ${space(k)}`); add(`inset-${k}`, `inset: ${space(k)}`);
}
for (const s of ['mx', 'ml', 'mr', 'mt', 'mb', 'my', 'm']) add(`${s}-auto`, s === 'm' ? 'margin: auto' : `${{ mx: 'margin-inline', my: 'margin-block', ml: 'margin-left', mr: 'margin-right', mt: 'margin-top', mb: 'margin-bottom' }[s]}: auto`);
for (const [n, v] of Object.entries({ 'w-full': 'width: 100%', 'w-auto': 'width: auto', 'w-fit': 'width: fit-content', 'w-screen': 'width: 100vw', 'h-full': 'height: 100%', 'h-auto': 'height: auto', 'h-screen': 'height: 100dvh', 'min-h-screen': 'min-height: 100dvh', 'min-h-full': 'min-height: 100%', 'min-w-0': 'min-width: 0', 'min-h-0': 'min-height: 0', 'max-w-full': 'max-width: 100%', 'max-w-none': 'max-width: none', 'size-full': 'width: 100%; height: 100%' })) add(n, v);
for (const k of SIZES) { add(`max-w-${k}`, `max-width: var(--size-${k})`); add(`w-${k}`, `width: var(--size-${k})`); }
for (const [n, v] of Object.entries({ relative: 'position: relative', absolute: 'position: absolute', fixed: 'position: fixed', sticky: 'position: sticky', static: 'position: static', 'overflow-auto': 'overflow: auto', 'overflow-hidden': 'overflow: hidden', 'overflow-x-auto': 'overflow-x: auto', 'overflow-y-auto': 'overflow-y: auto', 'overflow-visible': 'overflow: visible' })) add(n, v);
for (const k of Object.keys(PRISM_ADDITIONS.z)) add(`z-${k}`, `z-index: var(--z-${k})`);
for (const k of TEXT) add(`text-${k}`, `font-size: var(--text-${k}); line-height: var(--leading-${k})`);
for (const k of Object.keys(BRAND_SCALE.weight)) add(`font-${k}`, `font-weight: var(--weight-${k})`);
add('font-sans', 'font-family: var(--font-sans)'); add('font-serif', 'font-family: var(--font-serif)'); add('font-mono', 'font-family: var(--font-mono)'); add('font-display', 'font-family: var(--font-display); letter-spacing: var(--tracking-display)');
for (const [n, v] of Object.entries({ 'tracking-tight': 'letter-spacing: -0.025em', 'tracking-tighter': 'letter-spacing: -0.05em', 'tracking-normal': 'letter-spacing: 0', 'tracking-wide': 'letter-spacing: 0.025em', 'tracking-display': 'letter-spacing: var(--tracking-display)', 'tracking-caps': 'letter-spacing: var(--tracking-caps)', 'leading-none': 'line-height: 1', 'leading-tight': 'line-height: 1.25', 'leading-snug': 'line-height: 1.375', 'leading-normal': 'line-height: 1.5', 'leading-relaxed': 'line-height: 1.625', 'text-left': 'text-align: left', 'text-center': 'text-align: center', 'text-right': 'text-align: right', 'text-start': 'text-align: start', 'text-end': 'text-align: end', uppercase: 'text-transform: uppercase', capitalize: 'text-transform: capitalize', 'normal-case': 'text-transform: none', italic: 'font-style: italic', underline: 'text-decoration-line: underline; text-underline-offset: 4px', 'no-underline': 'text-decoration-line: none', truncate: 'overflow: hidden; text-overflow: ellipsis; white-space: nowrap', 'whitespace-nowrap': 'white-space: nowrap', 'whitespace-pre-wrap': 'white-space: pre-wrap', 'break-words': 'overflow-wrap: anywhere', 'tabular-nums': 'font-variant-numeric: tabular-nums', 'text-balance': 'text-wrap: balance', 'text-pretty': 'text-wrap: pretty', 'line-clamp-2': 'overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2', 'line-clamp-3': 'overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3' })) add(n, v);
const tint = (role, a) => (a ? `color-mix(in srgb, var(--${role}) ${a}%, transparent)` : `var(--${role})`);
for (const role of COLOR_ROLES) {
  for (const a of [null, ...ALPHA]) {
    const suffix = a ? `/${a}` : '';
    add(`text-${role}${suffix}`, `color: ${tint(role, a)}`);
    add(`bg-${role}${suffix}`, `background-color: ${tint(role, a)}`);
    add(`border-${role}${suffix}`, `border-color: ${tint(role, a)}`);
  }
}
add('bg-transparent', 'background-color: transparent'); add('text-inherit', 'color: inherit');
for (const k of RADIUS) add(`rounded-${k}`, `border-radius: var(--radius-${k})`);
add('rounded', 'border-radius: var(--radius-md)');
for (const [n, v] of Object.entries({ border: 'border: var(--border-width) solid var(--border)', 'border-0': 'border-width: 0', 'border-t': 'border-top: var(--border-width) solid var(--border)', 'border-b': 'border-bottom: var(--border-width) solid var(--border)', 'border-l': 'border-left: var(--border-width) solid var(--border)', 'border-r': 'border-right: var(--border-width) solid var(--border)', 'border-dashed': 'border-style: dashed' })) add(n, v);
for (const k of Object.keys(PRISM_ADDITIONS.shadow)) add(`shadow-${k}`, `box-shadow: var(--shadow-${k})`);
add('shadow-none', 'box-shadow: none'); add('shadow-overlay', 'box-shadow: var(--shadow-overlay)');
for (const [n, v] of Object.entries({ 'aspect-square': 'aspect-ratio: 1', 'aspect-video': 'aspect-ratio: 16 / 9', 'cursor-pointer': 'cursor: pointer', 'select-none': 'user-select: none', 'pointer-events-none': 'pointer-events: none', 'opacity-0': 'opacity: 0', 'opacity-50': 'opacity: 0.5', 'opacity-70': 'opacity: 0.7', transition: 'transition: color var(--duration) var(--ease), background-color var(--duration) var(--ease), border-color var(--duration) var(--ease), opacity var(--duration) var(--ease), transform var(--duration) var(--ease)', 'backdrop-blur': 'backdrop-filter: blur(12px)', 'object-cover': 'object-fit: cover', 'list-none': 'list-style: none' })) add(n, v);

/** The declarations of a utility without its prefixes, or null when there is no such utility. */
export function utility(name) {
  return table.get(name) ?? null;
}

/** A class as it is written: `{ prefixes, name }`, or null when a prefix is not one of PREFIXES. */
export function parseClass(cls) {
  const parts = cls.split(':');
  const name = parts.pop();
  if (parts.some((p) => !(p in PREFIXES))) return null;
  return { prefixes: parts, name };
}

/** Whether a whole class, prefixes and all, is in the vocabulary. */
export function known(cls) {
  const parsed = parseClass(cls);
  return parsed !== null && table.has(parsed.name);
}

/** Every utility name, sorted. For the catalogue. */
export function utilityNames() {
  return [...table.keys()].sort();
}

const PX = (v) => (v.endsWith('rem') ? parseFloat(v) * 16 : parseFloat(v));
const SPACE_VALUES = { ...BRAND_SCALE.space, ...PRISM_ADDITIONS.space };
const nearestOf = (keys, px) => keys.reduce((best, k) => (Math.abs(PX(SPACE_VALUES[k]) - px) < Math.abs(PX(SPACE_VALUES[best]) - px) ? k : best), keys[0]);
const PALETTE = { red: 'destructive', rose: 'destructive', orange: 'brand', amber: 'warning', yellow: 'warning', green: 'success', emerald: 'success', lime: 'success', teal: 'success', blue: 'primary', sky: 'info', indigo: 'primary', violet: 'primary', purple: 'primary', gray: 'muted-foreground', slate: 'muted-foreground', zinc: 'muted-foreground', neutral: 'muted-foreground', stone: 'muted-foreground', white: 'background', black: 'foreground' };

/**
 * The class in the vocabulary nearest to one that is not: the same utility at the nearest step of its scale, a colour
 * role for a palette colour, or null when nothing is near. Used as the gate's remedy.
 */
export function nearest(cls) {
  const parsed = parseClass(cls);
  if (!parsed) return null;
  const prefix = parsed.prefixes.length ? `${parsed.prefixes.join(':')}:` : '';
  const n = parsed.name;
  let m = /^(-?)([a-z-]+?)-\[(-?\d+(?:\.\d+)?)(px|rem)\]$/.exec(n);
  if (m) {
    const px = m[4] === 'rem' ? Number(m[3]) * 16 : Number(m[3]);
    const base = m[2];
    if (base === 'text') return `${prefix}text-${TEXT.reduce((b, k) => (Math.abs(PX(BRAND_SCALE.text[k]) - px) < Math.abs(PX(BRAND_SCALE.text[b]) - px) ? k : b), TEXT[0])}`;
    if (base === 'rounded') return `${prefix}rounded-${Object.keys(BRAND_SCALE.radius).reduce((b, k) => (Math.abs(PX(BRAND_SCALE.radius[k]) - px) < Math.abs(PX(BRAND_SCALE.radius[b]) - px) ? k : b), 'md')}`;
    const candidate = `${base}-${nearestOf(SPACE, px)}`;
    return table.has(candidate) ? prefix + candidate : null;
  }
  m = /^(text|bg|border|fill|stroke|ring)-([a-z]+)-(\d{2,3})(?:\/\d+)?$/.exec(n);
  if (m && PALETTE[m[2]]) return `${prefix}${['fill', 'stroke', 'ring'].includes(m[1]) ? 'text' : m[1]}-${PALETTE[m[2]]}`;
  m = /^(text|bg|border)-(white|black)$/.exec(n);
  if (m) return `${prefix}${m[1]}-${{ 'text-white': 'primary-foreground', 'bg-white': 'card', 'border-white': 'border', 'text-black': 'foreground', 'bg-black': 'foreground', 'border-black': 'border' }[`${m[1]}-${m[2]}`]}`;
  m = /^([a-z-]+?)-(\d+(?:\.\d+)?)$/.exec(n);
  if (m) {
    const candidate = `${m[1]}-${nearestOf(SPACE, Number(m[2]) * 4)}`;
    if (table.has(candidate)) return prefix + candidate;
  }
  if (n === 'rounded-2xl' || n === 'rounded-3xl') return `${prefix}rounded-xl`;
  if (/^shadow-(lg|xl|2xl)$/.test(n)) return `${prefix}shadow-md`;
  if (/^text-(7xl|8xl|9xl)$/.test(n)) return `${prefix}text-6xl`;
  if (/^font-(light|thin|extralight|extrabold|black)$/.test(n)) return `${prefix}font-${/light|thin/.test(n) ? 'normal' : 'bold'}`;
  return null;
}
