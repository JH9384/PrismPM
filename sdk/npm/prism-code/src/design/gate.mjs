/**
 * The design gate (`prism.design/1`, DK-54), run by `prism-code check`, `build` and `verify` on an app's page. It
 * refuses what would make a page off the system: a class or slot outside the catalogue, a colour, size, duration or
 * font written as a value instead of a token, an inline style, a stylesheet rule that re-styles a component, an import
 * between the page's files (inert in a holospace, which inlines each file), and a theme whose text fails contrast.
 *
 * Each refusal is `{ code, file, line, message, remediation }`; the remedy names the token, utility or component to
 * use. The page is authored, not proved: this gate holds its look to the system, and says nothing about its behaviour.
 * Imports nothing of Node.
 */
import { COMPONENTS, CONTRAST_PAIRS } from './catalogue.mjs';
import { DESIGN_RUNTIME, DESIGN_SHEET, htmlTags, pageUse, scriptNames, usesDesign, withoutCssComments, withoutJsComments } from './compile.mjs';
import { ICONS } from './icons.mjs';
import { BRAND_SCALE } from './tokens.mjs';
import { PRISM_ADDITIONS, THEME_FILE, contrastOf, resolveTheme } from './system.mjs';
import { known, nearest } from './utilities.mjs';

/** The least contrast of text on its surface: WCAG 2.2 AA for normal text. */
export const CONTRAST_MINIMUM = 4.5;

const dec = new TextDecoder();
const VIEW = 'view/';
const lineAt = (text, index) => text.slice(0, index).split('\n').length;
/** A refusal. Written as a call with the code as a literal, so every code is registered (errors-registered.test.mjs). */
const fail = (code, file, line, message, remediation) => ({ code, file, line, message, remediation });

const NAMED = new Set('aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen'.split(' '));
const COLOR_FN = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i;
const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/i;

/** The tokens a value may name: every custom property the token sheet defines. */
const TOKENS = (() => {
  const names = new Set();
  const theme = resolveTheme();
  for (const k of Object.keys(theme.light)) names.add(k);
  for (const k of Object.keys(BRAND_SCALE.space)) names.add(`space-${k}`);
  for (const k of [...Object.keys(BRAND_SCALE.radius), 'none', 'full']) names.add(`radius-${k}`);
  for (const k of Object.keys(BRAND_SCALE.text)) { names.add(`text-${k}`); names.add(`leading-${k}`); }
  for (const k of Object.keys(BRAND_SCALE.weight)) names.add(`weight-${k}`);
  for (const k of Object.keys(BRAND_SCALE.font)) names.add(`font-${k}`);
  for (const k of Object.keys(BRAND_SCALE.tracking)) names.add(`tracking-${k}`);
  for (const k of ['duration', 'ease', 'ring-width', 'ring-offset', 'border-width']) names.add(k);
  for (const [group, prefix] of [['shadow', 'shadow'], ['z', 'z'], ['size', 'size'], ['control', 'control']]) for (const k of Object.keys(PRISM_ADDITIONS[group])) names.add(`${prefix}-${k}`);
  for (const k of Object.keys(PRISM_ADDITIONS.print)) names.add(k);
  for (const k of Object.keys(PRISM_ADDITIONS.space)) names.add(`space-${k}`);
  names.add('font-serif');
  names.add('radius');
  names.add('spacing');
  names.add('weight-display');
  return names;
})();

const px = (n, unit) => (unit === 'rem' || unit === 'em' ? n * 16 : unit === 'pt' ? (n * 4) / 3 : n);
const closest = (entries, target) => entries.reduce((best, e) => (Math.abs(e[1] - target) < Math.abs(best[1] - target) ? e : best));
const scalePx = (group) => Object.entries(group).map(([k, v]) => [k, v.endsWith('rem') ? parseFloat(v) * 16 : parseFloat(v)]);
/** The token nearest a raw length, chosen by what the property sizes. */
function nearestToken(prop, n, unit) {
  const value = px(n, unit);
  if (/font-size/.test(prop)) return `var(--text-${closest(scalePx(BRAND_SCALE.text), value)[0]})`;
  if (/radius/.test(prop)) return `var(--radius-${closest(scalePx(BRAND_SCALE.radius), value)[0]})`;
  if (/(^|-)(width|height)$/.test(prop) && value > 64) return `var(--size-${closest(scalePx(Object.fromEntries(Object.entries(PRISM_ADDITIONS.size).filter(([, v]) => v.endsWith('rem')))), value)[0]})`;
  if (/^border(-\w+)?-width$|^outline-width$/.test(prop) || (/^border/.test(prop) && value <= 2)) return 'var(--border-width)';
  return `var(--space-${closest(scalePx({ ...BRAND_SCALE.space, ...PRISM_ADDITIONS.space }), value)[0]})`;
}

const LENGTH = /(?<![\w#.-])(-?\d*\.?\d+)(px|rem|em|pt|pc|cm|mm|in|q|ex|ch|vh|vw|vmin|vmax|dvh|svh|lvh|dvw|svw|lvw|s|ms)\b/gi;
const VIEWPORT = new Set(['vh', 'vw', 'dvh', 'svh', 'lvh', 'dvw', 'svw', 'lvw']);

/** A stylesheet of the page's own: its values must be tokens, its families the theme's, its selectors not components. */
function checkSheet(file, text, defined, out) {
  const t = withoutCssComments(text);
  for (const m of t.matchAll(/@(import|font-face)\b/gi)) out.push(fail('design.font', file, lineAt(t, m.index), `@${m[1]} brings in what the page cannot carry: a View loads no font or sheet from elsewhere`, 'Use the theme\'s families: var(--font-sans), var(--font-display) or var(--font-mono), or set them in design/theme.json.'));
  for (const m of t.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = m[1].trim();
    const at = m.index + (m[1].length - m[1].trimStart().length);
    if (/^@/.test(selector)) continue;
    if (/\[\s*data-slot\b|\[\s*data-variant\b/.test(selector)) {
      out.push(fail('design.fork', file, lineAt(t, at), `"${selector}" re-styles a catalogue component, a local copy of it`, 'Use the component\'s variant or size (prism-code design --json lists them), set a token in design/theme.json, or put utilities on the element.'));
    }
    const body = m[2];
    const bodyAt = at + m[0].indexOf('{') + 1;
    for (const d of body.matchAll(/([\w-]+)\s*:\s*([^;]+)/g)) {
      const prop = d[1].toLowerCase();
      const value = d[2].trim();
      const line = lineAt(t, bodyAt + d.index);
      const unvar = value.replace(/var\(\s*--([\w-]+)\s*(?:,[^)]*)?\)/g, (whole, name) => {
        if (!TOKENS.has(name) && !defined.has(name)) out.push(fail('design.value', file, line, `var(--${name}) is not a token of the design system`, `Name a token (prism-code design --json lists them), or define --${name} in the page's own sheet from tokens.`));
        return ' ';
      });
      if (prop === 'font-family' || (prop === 'font' && /[a-z]{3,}\s*(,|$)/i.test(unvar.replace(/\b(?:italic|bold|normal|oblique|small-caps|inherit|initial)\b/gi, '')))) {
        if (unvar.trim() && !/^(?:inherit|initial|unset)$/i.test(unvar.trim())) out.push(fail('design.font', file, line, `${prop}: ${value} names a family outside the theme`, 'Use var(--font-sans), var(--font-display) or var(--font-mono); a theme sets its own in design/theme.json.'));
        continue;
      }
      if (HEX.test(unvar) || COLOR_FN.test(unvar) || unvar.toLowerCase().split(/[^a-z]+/).some((w) => NAMED.has(w))) {
        out.push(fail('design.color', file, line, `${prop}: ${value} writes a colour`, 'Use a colour role: var(--primary), var(--muted-foreground), var(--border)…, or color-mix() of roles; a theme changes the roles in design/theme.json.'));
        continue;
      }
      for (const l of unvar.matchAll(LENGTH)) {
        const n = Number(l[1]);
        const unit = l[2].toLowerCase();
        if (n === 0) continue;
        if (VIEWPORT.has(unit) && Math.abs(n) === 100) continue;
        if (unit === 's' || unit === 'ms') {
          out.push(fail('design.value', file, line, `${prop}: ${value} is a one-off duration`, 'Use var(--duration) and var(--ease), or calc(var(--duration) * 2).'));
          break;
        }
        out.push(fail('design.value', file, line, `${prop}: ${value} is a one-off size`, `Use ${nearestToken(prop, n, unit)}, or calc() of tokens.`));
        break;
      }
    }
  }
}

/** The custom properties a page's own sheets define. */
const definedProps = (texts) => new Set(texts.flatMap((t) => [...withoutCssComments(t).matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1].slice(2))));

/** A script of the page: no import between files, no colour values, no inline style values that bypass tokens. */
function checkScript(file, text, offset, whole, out) {
  const t = withoutJsComments(text);
  const at = (i) => lineAt(whole, offset + i);
  for (const m of t.matchAll(/(?:^|[;\s}])(?:import\s+(?:[\w*{}\s,]+\s+from\s+)?|import\s*\(\s*|export\s+[\w*{}\s,]*\s+from\s+)(["'`])(\.{0,2}\/[^"'`]*|[^"'`]+\.m?js)\1/g)) {
    out.push(fail('design.import', file, at(m.index), `${m[2]} is imported, and a holospace inlines each of the page's files, so the import finds nothing there`, 'Load each script with its own <script> in index.html and share through globals: globalThis.prism for the model, globalThis.ui for the design system.'));
  }
  for (const m of t.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)) {
    const s = m[2];
    const before = t.slice(Math.max(0, m.index - 48), m.index);
    const inStyle = /(?:\.style(?:\.[\w]+)?|fillStyle|strokeStyle|shadowColor|setProperty\([^)]*|cssText|setAttribute\(\s*["'](?:style|fill|stroke|color|stop-color)["']\s*,)\s*[=,(]?\s*$/.test(before);
    if (COLOR_FN.test(s) || (inStyle && (HEX.test(s) || NAMED.has(s.trim().toLowerCase()))) || /(?:color|background|fill|stroke|border)\s*:\s*[^;]*(?:#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\()/i.test(s)) {
      out.push(fail('design.color', file, at(m.index), `"${s.slice(0, 60)}" writes a colour`, "Read a colour role from the theme: ui.token('primary'), or set a data-* state the component styles."));
      continue;
    }
    if (inStyle && /^(?:cssText|setAttribute)/.test(before.trim().split(/[.\s]/).pop() ?? '') && /\d(?:px|rem|em)\b/.test(s)) {
      out.push(fail('design.inline-style', file, at(m.index), `"${s.slice(0, 60)}" sets a style with a raw value`, 'Put utilities in the element\'s class, or a data-* state the component styles.'));
      continue;
    }
    if (/\.style\.[\w]+\s*=\s*$/.test(before) && /^-?\d*\.?\d+(?:px|rem|em)$/.test(s.trim())) {
      out.push(fail('design.inline-style', file, at(m.index), `style is set to ${s}, a one-off size`, 'Use a utility class from the vocabulary; a position computed while dragging or drawing may be written as a template literal.'));
    }
  }
}

/**
 * The gate's refusals for an app's files (a Map of path to bytes, relative to the model root, with or without a
 * leading slash). Empty when the app has no page. Paths in refusals are relative to the model root.
 */
export function checkDesign(projectFiles) {
  const page = new Map();
  let themeBytes = null;
  for (const [given, bytes] of projectFiles) {
    const path = given.startsWith('/') ? given.slice(1) : given;
    if (path.startsWith(VIEW)) page.set(path.slice(VIEW.length), bytes);
    if (path === THEME_FILE) themeBytes = bytes;
  }
  if (!page.has('index.html')) return [];
  const out = [];
  // The theme: a theme file must be one, and every pair of text and surface must be legible in each of its modes.
  let theme;
  try {
    theme = resolveTheme(themeBytes);
  } catch (error) {
    out.push(fail('design.theme', THEME_FILE, null, error.message, error.remediation));
    theme = resolveTheme();
  }
  for (const mode of ['light', 'dark'].filter((m) => theme.modes.includes(m))) {
    for (const [fg, bg] of CONTRAST_PAIRS) {
      const ratio = contrastOf(theme[mode], fg, bg);
      if (ratio < CONTRAST_MINIMUM) {
        const name = (c) => (typeof c === 'string' ? c : `${c.mix[0]} mixed with ${c.mix[2]}`);
        out.push(fail('design.contrast', themeBytes ? THEME_FILE : 'view/index.html', null, `In ${mode}, ${name(fg)} on ${name(bg)} is ${ratio.toFixed(2)}:1, under the ${CONTRAST_MINIMUM}:1 text needs`, `Change "${mode}.${typeof fg === 'string' ? fg : fg.mix[0]}" or "${mode}.${typeof bg === 'string' ? bg : bg.mix[0]}" in ${THEME_FILE} until the pair reaches ${CONTRAST_MINIMUM}:1.`));
      }
    }
  }
  const at = (p) => VIEW + p;
  if (!usesDesign(page)) {
    out.push(fail('design.system', at('index.html'), null, `index.html does not link ${DESIGN_SHEET}, the design system's sheet, so its look is off the system`, `Add <link rel="stylesheet" href="${DESIGN_SHEET}"> and <script src="${DESIGN_RUNTIME}"></script> to its <head>, and build the page from the catalogue (prism-code design --json); npx prism-code@latest init writes a starter page that does.`));
  }
  const use = pageUse(page);
  for (const c of use.classes) {
    if (known(c.name)) continue;
    const near = nearest(c.name);
    out.push(fail('design.class', at(c.file), c.line, `class "${c.name}" is not in the design system's vocabulary`, near ? `Use "${near}".` : 'Use a utility from prism-code design --json (Tailwind names bound to the tokens), or a component.'));
  }
  const iconNames = Object.keys(ICONS);
  const distance = (a, b) => { const d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let prev = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; } } return d[b.length]; };
  for (const i of use.icons) {
    if (Object.hasOwn(ICONS, i.name)) continue;
    const near = iconNames.filter((n) => n.includes(i.name) || i.name.includes(n)).concat(iconNames.slice().sort((a, b) => distance(i.name, a) - distance(i.name, b))).slice(0, 3);
    out.push(fail('design.icon', at(i.file), i.line, `data-icon="${i.name}" is not an icon of the catalogue`, `Use ${[...new Set(near)].slice(0, 3).map((n) => `"${n}"`).join(' or ')}; prism-code design --json lists all ${iconNames.length}.`));
  }
  const runtimeNeeded = [];
  for (const s of use.slots) {
    const component = COMPONENTS[s.name];
    if (!component) {
      out.push(fail('design.slot', at(s.file), s.line, `data-slot="${s.name}" is not a component of the catalogue`, 'Use a catalogue component (prism-code design --json lists them all), or compose it from components and utilities.'));
      continue;
    }
    if (component.runtime) runtimeNeeded.push(s.name);
    if (s.tag && !component.elements.includes('*') && !component.elements.includes(s.tag)) {
      out.push(fail('design.slot', at(s.file), s.line, `${s.name} is put on <${s.tag}>`, `Put it on <${component.elements[0]}>${component.elements.length > 1 ? ` (or ${component.elements.slice(1).map((e) => `<${e}>`).join(', ')})` : ''}, which gives it the right role and keyboard behaviour.`));
    }
    if (s.attrs) {
      for (const [attr, allowed] of Object.entries(component.variants)) {
        if (!s.attrs.has(attr)) continue;
        const value = s.attrs.get(attr);
        if (!allowed.includes(value) && !(allowed.includes('') && value === '')) out.push(fail('design.slot', at(s.file), s.line, `${s.name} has ${attr}="${value}"`, `Use ${attr} with one of ${allowed.filter(Boolean).map((v) => `"${v}"`).join(', ')}.`));
      }
    }
  }
  // Every HTML file: no inline styles, no style elements, no colour attributes, no sheet or font from elsewhere.
  const sheets = [...page].filter(([p]) => /\.css$/i.test(p));
  const defined = definedProps(sheets.map(([, b]) => dec.decode(b)));
  for (const [path, bytes] of page) {
    if (path === 'prism.js') continue;
    const text = dec.decode(bytes);
    if (/\.html?$/i.test(path)) {
      let linksRuntime = false;
      for (const tag of htmlTags(text)) {
        const line = lineAt(text, tag.index);
        if (tag.attrs.has('style')) out.push(fail('design.inline-style', at(path), line, `<${tag.tag} style="${tag.attrs.get('style').slice(0, 60)}"> sets its look inline`, 'Use utilities in its class, or a component\'s variant.'));
        if (tag.tag === 'style') out.push(fail('design.inline-style', at(path), line, 'a <style> element styles the page outside the system', 'Use utilities and components; anything left goes in a stylesheet of the page\'s own, written in tokens.'));
        for (const attr of ['fill', 'stroke', 'color', 'bgcolor', 'stop-color']) {
          const v = (tag.attrs.get(attr) ?? '').trim().toLowerCase();
          if (v && (HEX.test(v) || COLOR_FN.test(v) || NAMED.has(v))) out.push(fail('design.color', at(path), line, `${attr}="${v}" writes a colour`, 'Use currentColor and a text-* utility on the element, or a colour role.'));
        }
        if (tag.tag === 'link' && /\bstylesheet\b/i.test(tag.attrs.get('rel') ?? '') && /^[a-z]+:|^\/\//i.test(tag.attrs.get('href') ?? '')) out.push(fail('design.font', at(path), line, `${tag.attrs.get('href')} is a sheet from elsewhere, which a View cannot load`, 'Use the theme\'s families and the design system\'s sheet.'));
        if (tag.tag === 'script' && (tag.attrs.get('src') ?? '').replace(/^\.\//, '') === DESIGN_RUNTIME) linksRuntime = true;
        if (tag.tag === 'script' && tag.body && !tag.attrs.has('src')) checkScript(at(path), tag.body, tag.bodyIndex, text, out);
      }
      if (path === 'index.html' && runtimeNeeded.length && !linksRuntime) out.push(fail('design.system', at(path), null, `${[...new Set(runtimeNeeded)].join(', ')} need${runtimeNeeded.length === 1 ? 's' : ''} ${DESIGN_RUNTIME}, which index.html does not load`, `Add <script src="${DESIGN_RUNTIME}"></script> to its <head>.`));
    } else if (/\.css$/i.test(path)) {
      checkSheet(at(path), text, defined, out);
    } else if (/\.m?js$/i.test(path)) {
      checkScript(at(path), text, 0, text, out);
    }
  }
  return out;
}

export { scriptNames };
