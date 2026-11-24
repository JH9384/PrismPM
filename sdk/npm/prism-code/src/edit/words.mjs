/**
 * A change to one element in plain words (DK-53), read by fixed rules and nothing else: "bigger", "bold",
 * "rounder", "more space", "green", "background primary", "hide", or `say "Deal again"`. Each word becomes the same
 * edit a control of the style panel makes, scoped to the element that is picked, so a sentence can do no more than
 * the panel can. A word it does not know is named back, never guessed. Plain JavaScript, shared by the editor and
 * the tests.
 *
 * It is not a language model. Taking a sentence the rules do not cover to a model, on this machine or elsewhere, is
 * a decision for the owner (docs/proposals/on-screen-edit.md).
 */
import { SCALES } from './scales.mjs';

/** A length in CSS (`.75rem`, `12px`, `0`) in pixels, `rem` being the page's root font size in pixels; or null. */
export function pixels(value, rem = 16) {
  const v = String(value).trim();
  if (v === '0') return 0;
  const m = /^(-?\d*\.?\d+)(px|rem|em)$/.exec(v);
  if (!m) return null;
  return Number(m[1]) * (m[2] === 'px' ? 1 : rem);
}

/**
 * The scale of `prop` as `[{ token, px }]`, smallest first: the editor's scale with any token of the same name the
 * page defines at the page's own value (`defined`, a Map of name to value), and the page's other tokens of that kind.
 */
export function scaleOf(prop, defined = new Map(), rem = 16) {
  const rows = (SCALES[prop] ?? []).map(([token, value]) => ({ token, px: pixels(defined.get(token) ?? value, rem) }));
  if (prop === 'border-radius') for (const [name, value] of defined) if (/radius/i.test(name) && !rows.some((r) => r.token === name) && pixels(value, rem) !== null) rows.push({ token: name, px: pixels(value, rem) });
  return rows.filter((r) => r.px !== null).sort((a, b) => a.px - b.px || (a.token < b.token ? -1 : 1));
}

/** The token one step up (`dir` 1) or down (-1) the scale from `currentPx`, or null at the end of the scale. */
export function stepToken(prop, currentPx, dir, defined = new Map(), rem = 16) {
  const scale = scaleOf(prop, defined, rem);
  const now = Number.isFinite(currentPx) ? currentPx : 0;
  const next = dir > 0 ? scale.find((r) => r.px > now + 0.5) : scale.findLast((r) => r.px < now - 0.5);
  return next ? next.token : null;
}

/** A colour as `[r, g, b]` from `#rgb`, `#rrggbb`, `#rrggbbaa` or `rgb()`; null for anything else. */
export function rgbOf(value) {
  const v = String(value).trim().toLowerCase();
  let m = /^#([0-9a-f]{3,4})$/.exec(v);
  if (m) return [...m[1].slice(0, 3)].map((c) => parseInt(c + c, 16));
  m = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/.exec(v);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(v);
  if (m) return [1, 2, 3].map((i) => Number(m[i]));
  if (v === 'white' || v === '#fff') return [255, 255, 255];
  if (v === 'black') return [0, 0, 0];
  return null;
}

/** The page's colour tokens: `[{ name, value, rgb }]`, from its `:root` tokens (source.mjs, rootTokens). */
export function colourTokens(tokens) {
  return tokens.map((t) => ({ ...t, rgb: rgbOf(t.value) })).filter((t) => t.rgb !== null);
}

function hsl([r, g, b]) {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

const HUES = { red: 0, orange: 30, yellow: 55, green: 140, teal: 175, blue: 220, purple: 275, pink: 330 };
const SHADES = { white: 1, light: 0.85, grey: 0.5, gray: 0.5, dark: 0.15, black: 0 };

/** The colour token nearest a colour word (`green`, `white`), or null when the page has none near it. */
export function tokenForColourWord(word, tokens) {
  const colours = colourTokens(tokens);
  if (Object.hasOwn(HUES, word)) {
    const want = HUES[word];
    const near = colours.map((t) => ({ t, c: hsl(t.rgb) })).filter(({ c }) => c.s > 0.25 && c.l > 0.15 && c.l < 0.9).map(({ t, c }) => ({ t, d: Math.min(Math.abs(c.h - want), 360 - Math.abs(c.h - want)) })).sort((a, b) => a.d - b.d)[0];
    return near && near.d <= 40 ? near.t.name : null;
  }
  if (Object.hasOwn(SHADES, word)) {
    const want = SHADES[word];
    const near = colours.map((t) => ({ t, c: hsl(t.rgb) })).filter(({ c }) => c.s < 0.3).map(({ t, c }) => ({ t, d: Math.abs(c.l - want) })).sort((a, b) => a.d - b.d)[0];
    return near && near.d <= 0.3 ? near.t.name : null;
  }
  return null;
}

const SIZE_UP = /\b(bigger|larger|huge|increase|enlarge|grow)\b/;
const SIZE_DOWN = /\b(smaller|tiny|decrease|shrink)\b/;
const MUCH = /\b(much|lot|way|very)\b/;

/**
 * What a sentence asks of the picked element: `{ edits, understood, unknown }`. `edits` are
 * `{ kind: 'style', prop, value }`, `value` a `var(--token)`, a keyword or null to clear, and `{ kind: 'text', text }`.
 * `context` is `{ styles: { 'font-size', padding, 'border-radius' } in px, editable, tokens, defined }`.
 */
export function readWords(sentence, context) {
  const edits = [];
  const understood = [];
  const raw = String(sentence).trim();
  const quoted = /["“”'‘’](.+?)["“”'‘’]\s*$/.exec(raw) ?? /^(?:say|rename(?: it)? to|call it|text|label|change (?:the )?text to|read)\s*:?\s+(.+)$/i.exec(raw);
  if (quoted) {
    if (!context.editable) return { edits: [], understood: [], unknown: [], refused: "This text is drawn by the page's script, so it changes in the code, not here." };
    return { edits: [{ kind: 'text', text: quoted[1].trim() }], understood: [`text “${quoted[1].trim()}”`], unknown: [] };
  }
  const s = ` ${raw.toLowerCase().replace(/[,.;!]+/g, ' ')} `;
  const used = new Set();
  const take = (re) => {
    const m = re.exec(s);
    if (m) for (const w of m[0].trim().split(/\s+/)) used.add(w);
    return m;
  };
  const defined = context.defined ?? new Map();
  const px = context.styles ?? {};
  const rem = pixels(px.rem ?? '') || 16;
  const step = (prop, dir) => {
    const times = take(MUCH) ? 2 : 1;
    let current = pixels(px[prop] ?? '') ?? 0;
    let token = null;
    for (let i = 0; i < times; i++) {
      const next = stepToken(prop, current, dir, defined, rem);
      if (!next) break;
      token = next;
      current = scaleOf(prop, defined, rem).find((r) => r.token === next).px;
    }
    return token;
  };
  if (take(SIZE_UP)) {
    const t = step('font-size', 1);
    if (t) edits.push({ kind: 'style', prop: 'font-size', value: `var(${t})` }), understood.push('bigger');
  } else if (take(SIZE_DOWN)) {
    const t = step('font-size', -1);
    if (t) edits.push({ kind: 'style', prop: 'font-size', value: `var(${t})` }), understood.push('smaller');
  }
  if (take(/\b(not bold|normal weight|regular|unbold)\b/)) edits.push({ kind: 'style', prop: 'font-weight', value: 'var(--weight-normal)' }), understood.push('regular weight');
  else if (take(/\b(semi-?bold)\b/)) edits.push({ kind: 'style', prop: 'font-weight', value: 'var(--weight-semibold)' }), understood.push('semi-bold');
  else if (take(/\b(bold|bolder|heavier|strong)\b/)) edits.push({ kind: 'style', prop: 'font-weight', value: 'var(--weight-bold)' }), understood.push('bold');
  if (take(/\b(pill|fully round(?:ed)?|circle|circular)\b/)) edits.push({ kind: 'style', prop: 'border-radius', value: 'var(--radius-full)' }), understood.push('pill corners');
  else if (take(/\b(square|sharp|no (?:round(?:ing)?|radius|corners))\b/)) edits.push({ kind: 'style', prop: 'border-radius', value: 'var(--radius-none)' }), understood.push('square corners');
  else if (take(/\b(round(?:er|ed)?|softer|curv(?:y|ier))\b/)) {
    const t = step('border-radius', 1);
    if (t) edits.push({ kind: 'style', prop: 'border-radius', value: `var(${t})` }), understood.push('rounder');
  }
  if (take(/\b(more (?:space|room|padding)|roomier|spacious|airier|padded)\b/)) {
    const t = step('padding', 1);
    if (t) edits.push({ kind: 'style', prop: 'padding', value: `var(${t})` }), understood.push('more space');
  } else if (take(/\b(less (?:space|room|padding)|tighter|compact|denser)\b/)) {
    const t = step('padding', -1);
    if (t) edits.push({ kind: 'style', prop: 'padding', value: `var(${t})` }), understood.push('less space');
  }
  if (take(/\b(hide|hidden|remove|invisible)\b/)) edits.push({ kind: 'style', prop: 'display', value: 'none' }), understood.push('hide');
  else if (take(/\b(show|visible|unhide)\b/)) edits.push({ kind: 'style', prop: 'display', value: null }), understood.push('show');
  const background = take(/\b(background|fill|behind|bg)\b/) !== null;
  for (const w of s.trim().split(/\s+/)) if (/^(text|font|colou?r|in|it|make|the|a|and|to|with|of|this|be|is|on|please|set|change|turn|bit|little|slightly|much|lot|way|very)$/.test(w)) used.add(w);
  const tokens = context.tokens ?? [];
  const names = new Set(tokens.map((t) => t.name.slice(2)));
  for (const w of s.trim().split(/\s+/)) {
    if (used.has(w)) continue;
    const name = names.has(w) && rgbOf(tokens.find((t) => t.name === `--${w}`).value) ? `--${w}` : tokenForColourWord(w, tokens);
    if (name) {
      edits.push({ kind: 'style', prop: background ? 'background-color' : 'color', value: `var(${name})` });
      understood.push(`${background ? 'background' : 'colour'} ${name.slice(2)}`);
      used.add(w);
    }
  }
  const unknown = s.trim().split(/\s+/).filter((w) => w && !used.has(w));
  return { edits, understood, unknown };
}
