/**
 * The design system's tokens (`prism.design/1`, DK-54): the brand kit's scales and colour roles (tokens.mjs,
 * generated), the few Prism adds that the kit does not have yet, an app's own theme over them, and the CSS custom
 * properties every page's stylesheet starts with. Imports nothing of Node, so a browser build compiles the same sheet.
 *
 * Every value a page can use is here. A page names a value by its token (`var(--space-4)`, `text-muted-foreground`),
 * and anything else is refused by the gate (gate.mjs), so the scale is the only scale.
 */
import { BRAND_SCALE, BRAND_SOURCE, BRAND_THEMES } from './tokens.mjs';

export { BRAND_SOURCE };

/**
 * What Prism adds to the brand kit until the kit carries it (proposed upstream): small elevations, the layers,
 * the line height that goes with each text size, the widths of containers and the heights of controls.
 */
export const PRISM_ADDITIONS = Object.freeze({
  shadow: { xs: '0 1px 2px 0 rgb(0 0 0 / 0.05)', sm: '0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)', md: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)' },
  z: { raised: '10', sticky: '20', overlay: '40', modal: '50', toast: '60', tooltip: '70' },
  leading: { xs: '1rem', sm: '1.25rem', base: '1.5rem', lg: '1.75rem', xl: '1.75rem', '2xl': '2rem', '3xl': '2.25rem', '4xl': '2.5rem', '5xl': '1', '6xl': '1' },
  size: { xs: '20rem', sm: '24rem', md: '28rem', lg: '32rem', xl: '36rem', '2xl': '42rem', '3xl': '48rem', '4xl': '56rem', '5xl': '64rem', '6xl': '72rem', '7xl': '80rem', prose: '65ch', sidebar: '18rem' },
  control: { sm: '2rem', md: '2.25rem', lg: '2.5rem' },
  breakpoint: { sm: '40rem', md: '48rem', lg: '64rem' },
  // Paper and ink are the same in every theme, as a printed card is: playing cards, and the deep end of the brand accent.
  print: { paper: '#fffdf8', ink: '#1c1917', 'ink-red': '#b91c1c' },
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
  for (const key of Object.keys(theme)) if (!['schema', 'name', 'light', 'dark', 'radius', 'font', 'modes'].includes(key)) bad(`${THEME_FILE} has "${key}", which a theme does not set`);
  const out = { ...brand, name: typeof theme.name === 'string' && theme.name.trim() ? theme.name.trim().slice(0, 80) : 'Custom' };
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
    out.font[key] = value;
  }
  if (theme.modes !== undefined) {
    if (!Array.isArray(theme.modes) || theme.modes.length === 0 || theme.modes.some((m) => !['light', 'dark'].includes(m))) bad('"modes" is a list of "light" and "dark", the modes the app has');
    out.modes = theme.modes.includes('light') && theme.modes.includes('dark') ? [...MODES] : theme.modes.includes('dark') ? ['dark', 'immersive'] : ['light'];
  }
  return out;
}

const props = (entries, indent = '  ') => entries.map(([k, v]) => `${indent}--${k}: ${v};`).join('\n');
const fallback = (family, kind) => `${family}, ${kind === 'mono' ? 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' : 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif'}`;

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
    ...Object.entries(theme.radius).map(([k, v]) => [`radius-${k}`, v]),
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
  const parts = [`:root {\n${props(shared)}\n}`];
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
