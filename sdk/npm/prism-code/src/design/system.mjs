/**
 * The design system's tokens (`prism.design/1`, DK-54): the brand kit's scales and colour roles (tokens.mjs,
 * generated), the few Prism adds that the kit does not have yet, an app's own theme over them, and the CSS custom
 * properties every page's stylesheet starts with. Imports nothing of Node, so a browser build compiles the same sheet.
 *
 * Every value a page can use is here. A page names a value by its token (`var(--space-4)`, `text-muted-foreground`),
 * and anything else is refused by the gate (gate.mjs), so the scale is the only scale.
 */
import { BRAND_SCALE, BRAND_SOURCE, BRAND_THEMES } from './tokens.mjs';
import { SHADCN_BASE } from './shadcn.mjs';

export { BRAND_SOURCE };

/**
 * What Prism adds to the brand kit until the kit carries it (proposed upstream): small elevations, the layers,
 * the line height that goes with each text size, the widths of containers and the heights of controls.
 */
export const PRISM_ADDITIONS = Object.freeze({
  shadow: { key: 'inset 0 1px 0 0 rgb(255 255 255 / 0.14), 0 1px 2px 0 rgb(0 0 0 / 0.14), 0 2px 6px -1px rgb(0 0 0 / 0.12)', 'key-light': 'inset 0 1px 0 0 rgb(255 255 255 / 0.6), 0 1px 2px 0 rgb(0 0 0 / 0.06)', xs: '0 1px 2px 0 rgb(0 0 0 / 0.05)', sm: '0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)', md: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)' },
  z: { raised: '10', sticky: '20', overlay: '40', modal: '50', toast: '60', tooltip: '70' },
  leading: { xs: '1rem', sm: '1.25rem', base: '1.5rem', lg: '1.75rem', xl: '1.75rem', '2xl': '2rem', '3xl': '2.25rem', '4xl': '2.5rem', '5xl': '1', '6xl': '1' },
  size: { xs: '20rem', sm: '24rem', md: '28rem', lg: '32rem', xl: '36rem', '2xl': '42rem', '3xl': '48rem', '4xl': '56rem', '5xl': '64rem', '6xl': '72rem', '7xl': '80rem', prose: '65ch', sidebar: '18rem' },
  control: { sm: '2rem', md: '2.25rem', lg: '2.5rem' },
  // The steps past the brand's 16, for sizes and the space between sections (Tailwind's values).
  space: { 20: '5rem', 24: '6rem', 32: '8rem', 40: '10rem', 48: '12rem', 64: '16rem' },
  // A serif every system has, for display type until a View can carry fonts.
  serif: '"Iowan Old Style", "Palatino Linotype", Palatino, "URW Palladio L", P052, "Book Antiqua", Georgia, serif',
  breakpoint: { sm: '40rem', md: '48rem', lg: '64rem' },
  // Paper and ink are the same in every theme, as a printed card is: playing cards, and the deep end of the brand accent.
  print: { paper: '#fffdf8', ink: '#1c1917', 'ink-red': '#b91c1c' },
});

/**
 * Looks an app can start from, each a theme over the brand that passes the contrast gate: warm paper with one accent,
 * set in a serif display, as the study of Lovable's output found premium (docs/proposals/lovable-alignment-study.md).
 * A theme names one with "preset" and changes what it wants beside it.
 */
export const PRESETS = Object.freeze({
  hologram: { name: 'Hologram' },
  evergreen: { name: 'Evergreen', font: { display: 'serif' }, radius: { lg: '0.75rem', xl: '1rem' }, light: { background: '#f7f4ec', card: '#fdfbf6', popover: '#fdfbf6', primary: '#1f5e44', 'primary-foreground': '#f7f4ec', 'primary-hover': '#184a36', brand: '#1f5e44', 'brand-foreground': '#ffffff', accent: '#ece7da', secondary: '#ece7da', muted: '#efebe1', 'muted-foreground': '#5f5a52', border: '#e2dccd', input: '#d9d2c1', ring: '#1f5e44', 'chart-1': '#1f5e44', 'chart-2': '#7fa891', 'chart-3': '#c9b88f', 'chart-4': '#8a8478', 'chart-5': '#d9d2c1' }, dark: { background: '#121614', card: '#181d1a', popover: '#181d1a', primary: '#8fd0ae', 'primary-foreground': '#0e1411', 'primary-hover': '#a6dcbf', brand: '#8fd0ae', 'brand-foreground': '#0e1411', 'chart-1': '#8fd0ae', ring: '#8fd0ae' } },
  terracotta: { name: 'Terracotta', font: { display: 'serif' }, radius: { lg: '0.75rem', xl: '1rem' }, light: { background: '#faf4ee', card: '#fffbf7', popover: '#fffbf7', primary: '#a2462a', 'primary-foreground': '#fffbf7', 'primary-hover': '#8a3a22', brand: '#a2462a', 'brand-foreground': '#ffffff', accent: '#f1e6dc', secondary: '#f1e6dc', muted: '#f3ebe3', 'muted-foreground': '#6b5a50', border: '#eaddd1', input: '#e0d0c2', ring: '#a2462a', 'chart-1': '#a2462a', 'chart-2': '#d79a7e', 'chart-3': '#c9b18f', 'chart-4': '#8f7f74', 'chart-5': '#e0d0c2' }, dark: { background: '#171211', card: '#1f1816', popover: '#1f1816', primary: '#f0a487', 'primary-foreground': '#1a110e', 'primary-hover': '#f5b9a2', brand: '#f0a487', 'brand-foreground': '#1a110e', 'chart-1': '#f0a487', ring: '#f0a487' } },
  paper: { name: 'Paper', radius: { md: '0.5rem', lg: '0.75rem', xl: '1rem' }, font: { display: 'serif' }, light: { background: '#fcfbf8', card: '#ffffff', popover: '#ffffff', foreground: '#1c1c1c', 'card-foreground': '#1c1c1c', 'popover-foreground': '#1c1c1c', primary: '#1c1c1c', 'primary-foreground': '#fcfbf8', 'primary-hover': '#333230', secondary: '#f4f1ea', 'secondary-foreground': '#1c1c1c', muted: '#f4f1ea', 'muted-foreground': '#5f5f5d', 'muted-foreground-subtle': '#8c8c8a', accent: '#f4f1ea', 'accent-foreground': '#1c1c1c', border: '#eceae4', input: '#e2dfd6', ring: '#8c8c8a', brand: '#a8763e', 'brand-foreground': '#ffffff', link: '#1c1c1c', 'chart-1': '#a8763e', 'chart-2': '#1c1c1c', 'chart-3': '#8c8c8a', 'chart-4': '#c9b79a', 'chart-5': '#e2dfd6' }, dark: { background: '#0d0d0c', card: '#151514', popover: '#151514', foreground: '#f2efe8', 'card-foreground': '#f2efe8', 'popover-foreground': '#f2efe8', primary: '#f2efe8', 'primary-foreground': '#151514', 'primary-hover': '#d9d5cc', accent: '#1f1e1c', 'accent-foreground': '#f2efe8', secondary: '#1f1e1c', 'secondary-foreground': '#f2efe8', muted: '#1a1918', 'muted-foreground': '#a8a49c', border: '#ffffff17', input: '#ffffff24', brand: '#e3b77a', 'brand-foreground': '#151514', 'chart-1': '#e3b77a', 'chart-2': '#f2efe8', 'chart-3': '#a8a49c' } },
  noir: { name: 'Noir', modes: ['dark'], radius: { md: '0.5rem', lg: '0.75rem', xl: '1rem' }, dark: { background: '#0b0b0a', card: '#131312', popover: '#131312', foreground: '#f1ede4', 'card-foreground': '#f1ede4', 'popover-foreground': '#f1ede4', primary: '#f1ede4', 'primary-foreground': '#131312', 'primary-hover': '#d8d3c8', accent: '#1d1c1a', 'accent-foreground': '#f1ede4', secondary: '#1d1c1a', 'secondary-foreground': '#f1ede4', muted: '#181716', 'muted-foreground': '#a9a497', border: '#ffffff1a', input: '#ffffff26', ring: '#e3b77a', brand: '#e3b77a', 'brand-foreground': '#131312', success: '#8fd19e', warning: '#e8c46a', link: '#f1ede4', 'chart-1': '#e3b77a', 'chart-2': '#f1ede4', 'chart-3': '#a9a497', 'chart-4': '#5c584f', 'chart-5': '#2b2a27' } },
  midnight: { name: 'Midnight', modes: ['dark'], font: { display: 'serif' }, radius: { md: '0.375rem', lg: '0.5rem', xl: '0.75rem' }, dark: { background: '#0b0f1a', card: '#111727', popover: '#111727', foreground: '#e8ecf6', 'card-foreground': '#e8ecf6', 'popover-foreground': '#e8ecf6', primary: '#e8b04b', 'primary-foreground': '#0b0f1a', 'primary-hover': '#f0c470', brand: '#e8b04b', 'brand-foreground': '#0b0f1a', accent: '#1a2236', 'accent-foreground': '#e8ecf6', secondary: '#1a2236', 'secondary-foreground': '#e8ecf6', muted: '#161d2e', 'muted-foreground': '#9aa6c2', border: '#ffffff1f', input: '#ffffff2b', ring: '#e8b04b', 'chart-1': '#e8b04b', 'chart-2': '#6ea8ff', 'chart-3': '#9aa6c2', 'chart-4': '#4a5878', 'chart-5': '#2a3550' } },
});

/** The colour roles a theme may set: exactly the brand's. */
export const COLOR_ROLES = Object.freeze(Object.keys(BRAND_THEMES.light).filter((name) => name !== 'shadow-overlay'));
/** The three looks the frame offers. Immersive is dark over the frame's photo: the ground goes, surfaces stay. */
export const MODES = Object.freeze(['light', 'dark', 'immersive']);
/** The file of an app's own theme, relative to the model root: outside view/, so it is compiled in, never shipped as page. */
export const THEME_FILE = 'design/theme.json';
export const THEME_SCHEMA = 'prism/theme/1';

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FAMILY = /^[A-Za-z0-9 ,"'-]{1,200}$/;
const REM = /^(?:0|\d{1,2}(?:\.\d{1,4})?rem)$/;

/**
 * An app's theme from the bytes of `design/theme.json`, or the brand's when there are none. Throws `{ code:
 * 'design.theme', message, remediation }` for a file that is not a theme. Returns `{ name, light, dark, radius,
 * font, modes }`: the full colour roles of both modes with the theme's over the brand's.
 */
export function resolveTheme(bytes = null) {
  const brand = { name: 'Hologram', light: { ...BRAND_THEMES.light }, dark: { ...BRAND_THEMES.dark }, radius: { ...BRAND_SCALE.radius }, font: { ...BRAND_SCALE.font }, modes: [...MODES] };
  if (bytes === null) return brand;
  const bad = (message) => {
    throw Object.assign(new Error(message), { code: 'design.theme', remediation: `Write ${THEME_FILE} as { "schema": "${THEME_SCHEMA}", "name", "light": { role: "#hex" }, "dark": { role: "#hex" }, "radius": { sm|md|lg|xl: "<n>rem" }, "font": { sans|display|mono: "Family, fallback" }, "modes": ["dark"] }, naming only the roles it changes (prism-code design --json lists them).` });
  };
  let theme;
  try {
    theme = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    bad(`${THEME_FILE} is not JSON`);
  }
  if (theme === null || typeof theme !== 'object' || Array.isArray(theme)) bad(`${THEME_FILE} is not an object`);
  if (theme.schema !== THEME_SCHEMA) bad(`${THEME_FILE} names schema ${JSON.stringify(theme.schema)}, not ${THEME_SCHEMA}`);
  for (const key of Object.keys(theme)) if (!['schema', 'name', 'preset', 'light', 'dark', 'radius', 'font', 'modes'].includes(key)) bad(`${THEME_FILE} has "${key}", which a theme does not set`);
  if (theme.preset !== undefined && !Object.hasOwn(PRESETS, theme.preset)) bad(`"preset" is ${JSON.stringify(theme.preset)}; the presets are ${Object.keys(PRESETS).join(', ')}`);
  // A preset first, then the theme's own values over it.
  const layers = theme.preset ? [PRESETS[theme.preset], theme] : [theme];
  const out = { ...brand, light: { ...brand.light }, dark: { ...brand.dark }, radius: { ...brand.radius }, font: { ...brand.font }, name: typeof theme.name === 'string' && theme.name.trim() ? theme.name.trim().slice(0, 80) : theme.preset ? PRESETS[theme.preset].name : 'Custom' };
  for (const layer of layers) applyLayer(layer, out, bad);
  const SIDEBAR = { sidebar: 'background', 'sidebar-foreground': 'foreground', 'sidebar-border': 'border', 'sidebar-accent': 'accent', 'sidebar-accent-foreground': 'accent-foreground', 'sidebar-primary': 'primary', 'sidebar-primary-foreground': 'primary-foreground', 'sidebar-ring': 'ring' };
  for (const mode of ['light', 'dark']) {
    const set = new Set(layers.flatMap((layer) => Object.keys(layer[mode] ?? {})));
    if (!set.has('background') && !set.has('card')) continue;
    for (const [role, from] of Object.entries(SIDEBAR)) if (!set.has(role)) out[mode][role] = out[mode][from];
  }
  return out;
}

/** One theme layer over `out`: its roles, radii, families and modes, each checked. */
function applyLayer(theme, out, bad) {
  for (const mode of ['light', 'dark']) {
    const given = theme[mode] ?? {};
    if (typeof given !== 'object' || Array.isArray(given)) bad(`"${mode}" is not an object of colour roles`);
    for (const [role, value] of Object.entries(given)) {
      if (!COLOR_ROLES.includes(role)) bad(`"${mode}.${role}" is not a colour role; the roles are ${COLOR_ROLES.join(', ')}`);
      if (typeof value !== 'string' || !HEX.test(value)) bad(`"${mode}.${role}" is ${JSON.stringify(value)}; a role's colour is #rgb, #rrggbb or #rrggbbaa`);
      out[mode][role] = value.toLowerCase();
    }
  }
  for (const [key, value] of Object.entries(theme.radius ?? {})) {
    if (!(key in BRAND_SCALE.radius)) bad(`"radius.${key}" is not a radius; they are ${Object.keys(BRAND_SCALE.radius).join(', ')}`);
    if (typeof value !== 'string' || !REM.test(value)) bad(`"radius.${key}" is ${JSON.stringify(value)}; a radius is 0 or a number of rem`);
    out.radius[key] = value;
  }
  for (const [key, value] of Object.entries(theme.font ?? {})) {
    if (!(key in BRAND_SCALE.font)) bad(`"font.${key}" is not a family; they are ${Object.keys(BRAND_SCALE.font).join(', ')}`);
    if (typeof value !== 'string' || !FAMILY.test(value)) bad(`"font.${key}" is not a font family list`);
    // "serif" names the serif every system has (PRISM_ADDITIONS.serif).
    out.font[key] = value === 'serif' ? PRISM_ADDITIONS.serif : value;
  }
  if (theme.modes !== undefined) {
    if (!Array.isArray(theme.modes) || theme.modes.length === 0 || theme.modes.some((m) => !['light', 'dark'].includes(m))) bad('"modes" is a list of "light" and "dark", the modes the app has');
    out.modes = theme.modes.includes('light') && theme.modes.includes('dark') ? [...MODES] : theme.modes.includes('dark') ? ['dark', 'immersive'] : ['light'];
  }
}

const props = (entries, indent = '  ') => entries.map(([k, v]) => `${indent}--${k}: ${v};`).join('\n');
const fallback = (family, kind) => (/\b(?:serif|sans-serif|monospace)\s*$/.test(family) ? family : `${family}, ${kind === 'mono' ? 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' : 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif'}`);

/**
 * The custom properties of a theme, as CSS. Light on `:root`, dark under the frame's `dark` class and, until a frame
 * says, the system's dark preference; immersive is dark with a transparent ground. A dark-only theme is dark in
 * every mode; a light-only theme ignores the dark preference.
 */
export function tokenSheet(theme = resolveTheme()) {
  const s = BRAND_SCALE;
  const a = PRISM_ADDITIONS;
  const shared = [
    ...Object.entries(s.space).map(([k, v]) => [`space-${k}`, v]),
    ...Object.entries(a.space).map(([k, v]) => [`space-${k}`, v]),
    ['font-serif', a.serif],
    ['weight-display', /(^|[^-])\bserif\s*$/.test(theme.font.display) ? '400' : '600'],
    ...Object.entries(theme.radius).map(([k, v]) => [`radius-${k}`, v]),
    ['radius', theme.radius.lg],
    ['radius-none', '0'], ['radius-full', '9999px'],
    ...Object.entries(s.text).map(([k, v]) => [`text-${k}`, v]),
    ...Object.entries(a.leading).map(([k, v]) => [`leading-${k}`, v]),
    ...Object.entries(s.weight).map(([k, v]) => [`weight-${k}`, v]),
    ...Object.entries(theme.font).map(([k, v]) => [`font-${k}`, fallback(v, k)]),
    ...Object.entries(s.tracking).map(([k, v]) => [`tracking-${k}`, v]),
    ['duration', s.duration], ['ease', s.ease], ['ring-width', s['ring-width']], ['ring-offset', s['ring-offset']], ['border-width', s['border-width']],
    ...Object.entries(a.shadow).map(([k, v]) => [`shadow-${k}`, v]),
    ...Object.entries(a.z).map(([k, v]) => [`z-${k}`, v]),
    ...Object.entries(a.size).map(([k, v]) => [`size-${k}`, v]),
    ...Object.entries(a.control).map(([k, v]) => [`control-${k}`, v]),
    ...Object.entries(a.print),
  ];
  const light = Object.entries(theme.light);
  const dark = Object.entries(theme.dark);
  const lightOnly = !theme.modes.includes('dark');
  const darkOnly = !theme.modes.includes('light');
  const parts = [SHADCN_BASE, `:root {\n${props(shared)}\n}`];
  if (darkOnly) {
    parts.push(`:root {\n  color-scheme: dark;\n${props(dark)}\n}`);
  } else {
    parts.push(`:root, :root.light {\n  color-scheme: light;\n${props(light)}\n}`);
    if (!lightOnly) {
      parts.push(`@media (prefers-color-scheme: dark) {\n  :root:not(.light) {\n    color-scheme: dark;\n${props(dark, '    ')}\n  }\n}`);
      parts.push(`:root.dark {\n  color-scheme: dark;\n${props(dark)}\n}`);
    }
  }
  if (!lightOnly) parts.push(':root.immersive {\n  --background: transparent;\n}');
  return `${parts.join('\n')}\n`;
}

// ---- Contrast (WCAG 2.2, 1.4.3), computed from the tokens before any browser runs.

const channels = (hex) => {
  let h = hex.slice(1);
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  const n = (i) => parseInt(h.slice(i, i + 2), 16) / 255;
  return [n(0), n(2), n(4), h.length === 8 ? n(6) : 1];
};
const over = ([r, g, b, a], [R, G, B]) => [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a), 1];
const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = ([r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

/** A colour of a mode: a role, or `{ mix: [role, percent, role] }` as `color-mix(in srgb, …)` writes it, laid over the ground. */
function colourOf(roles, spec, ground) {
  if (typeof spec === 'string') {
    const value = roles[spec];
    return over(channels(value), ground);
  }
  const [a, p, b] = spec.mix;
  const x = colourOf(roles, a, ground);
  const y = colourOf(roles, b, ground);
  const t = p / 100;
  return [x[0] * t + y[0] * (1 - t), x[1] * t + y[1] * (1 - t), x[2] * t + y[2] * (1 - t), 1];
}

/** The contrast ratio of `fg` on `bg` in a mode's roles, each a role or a mix; surfaces are laid over the background. */
export function contrastOf(roles, fg, bg) {
  roles = { ...PRISM_ADDITIONS.print, ...roles };
  const ground = channels(roles.background === 'transparent' ? '#000000' : roles.background);
  const back = colourOf(roles, bg, ground);
  const front = colourOf(roles, fg, back);
  const [l1, l2] = [luminance(front), luminance(back)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}
