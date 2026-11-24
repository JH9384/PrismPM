/**
 * Where an on-screen edit lands in the page's own files (`prism.on-screen-edit/1`, DK-53). Pure functions over text,
 * with nothing of Node, so the editor's server and a browser read a page the same way.
 *
 * - `pageElements` lists the elements of `index.html` in document order, each with where its start tag, its content
 *   and its end tag are in the file. An element whose content is plain text has a `text` range: that text can be
 *   changed in place, and nothing else in the file moves.
 * - `replaceText` changes one element's text and nothing else.
 * - `setDeclaration` keeps the page's style changes as one block at the end of its stylesheet, a rule per line, each
 *   value a design token (`var(--name)`). A scale token the page does not define is declared once in that block.
 *
 * The editor never writes anything else: no attribute, no marker, no file of its own. What it writes is the page,
 * and a holo built from those files is the holo any build of them gives (app-view.mjs).
 */
import { PrismCodeError } from '../errors.mjs';

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
// Elements whose content is text up to their own end tag, never markup.
const RAW = new Set(['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes', 'noscript']);
const NAME = /[A-Za-z][A-Za-z0-9-]*/y;

function attributesOf(source, from) {
  // Reads `name="v" name='v' name=v name` up to `>` or `/>`; resolves { attrs, end } where end is after `>`.
  const attrs = {};
  let i = from;
  for (;;) {
    while (i < source.length && /\s/.test(source[i])) i++;
    if (i >= source.length) return { attrs, end: source.length };
    if (source[i] === '>') return { attrs, end: i + 1 };
    if (source[i] === '/' && source[i + 1] === '>') return { attrs, end: i + 2, selfClosing: true };
    let j = i;
    while (j < source.length && !/[\s=>]/.test(source[j]) && !(source[j] === '/' && source[j + 1] === '>')) j++;
    const name = source.slice(i, j).toLowerCase();
    i = j;
    while (i < source.length && /\s/.test(source[i])) i++;
    let value = '';
    if (source[i] === '=') {
      i++;
      while (i < source.length && /\s/.test(source[i])) i++;
      const quote = source[i];
      if (quote === '"' || quote === "'") {
        const close = source.indexOf(quote, i + 1);
        const stop = close === -1 ? source.length : close;
        value = source.slice(i + 1, stop);
        i = stop + 1;
      } else {
        let k = i;
        while (k < source.length && !/[\s>]/.test(source[k])) k++;
        value = source.slice(i, k);
        i = k;
      }
    }
    if (name && !(name in attrs)) attrs[name] = value;
    if (j === i && name === '') i++;
  }
}

/**
 * The elements of an HTML page in document order: `{ tag, id, classes, start, openEnd, closeStart, end, text }`.
 * `text` is `{ start, end }`, the element's content trimmed of the space around it, when that content holds no
 * markup and no character reference but the five `escapeText` and `plainText` know; else null. A page that is not well formed
 * still reads: an end tag that closes nothing is passed over, and one that closes an outer element closes the
 * inner ones with it.
 */
export function pageElements(source) {
  const out = [];
  const open = [];
  let i = 0;
  const close = (index, at, after) => {
    const el = out[index];
    el.closeStart = at;
    el.end = after;
    const inner = source.slice(el.openEnd, at);
    if (!el.void && !RAW.has(el.tag) && !inner.includes('<') && !/&(?!(?:amp|lt|gt|quot|#39);)/.test(inner) && inner.trim() !== '') {
      const lead = inner.length - inner.trimStart().length;
      el.text = { start: el.openEnd + lead, end: el.openEnd + inner.trimEnd().length };
    }
  };
  while (i < source.length) {
    const lt = source.indexOf('<', i);
    if (lt === -1) break;
    if (source.startsWith('<!--', lt)) {
      const end = source.indexOf('-->', lt + 4);
      i = end === -1 ? source.length : end + 3;
      continue;
    }
    if (source[lt + 1] === '!' || source[lt + 1] === '?') {
      const end = source.indexOf('>', lt);
      i = end === -1 ? source.length : end + 1;
      continue;
    }
    if (source[lt + 1] === '/') {
      NAME.lastIndex = lt + 2;
      const m = NAME.exec(source);
      const gt = source.indexOf('>', lt);
      const after = gt === -1 ? source.length : gt + 1;
      if (m) {
        const tag = m[0].toLowerCase();
        const at = open.findLastIndex((index) => out[index].tag === tag);
        if (at !== -1) {
          while (open.length > at + 1) {
            const index = open.pop();
            close(index, lt, lt);
          }
          close(open.pop(), lt, after);
        }
      }
      i = after;
      continue;
    }
    NAME.lastIndex = lt + 1;
    const m = NAME.exec(source);
    if (!m) {
      i = lt + 1;
      continue;
    }
    const tag = m[0].toLowerCase();
    const { attrs, end, selfClosing } = attributesOf(source, lt + 1 + m[0].length);
    const el = { tag, id: attrs.id ?? null, classes: (attrs.class ?? '').split(/\s+/).filter(Boolean), href: tag === 'link' ? attrs.href ?? null : null, rel: tag === 'link' ? (attrs.rel ?? '').toLowerCase() : null, start: lt, openEnd: end, closeStart: end, end, text: null, void: VOID.has(tag) || selfClosing === true };
    out.push(el);
    if (el.void) {
      i = end;
      continue;
    }
    if (RAW.has(tag)) {
      const stop = source.toLowerCase().indexOf(`</${tag}`, end);
      const closeAt = stop === -1 ? source.length : stop;
      const gt = stop === -1 ? source.length : source.indexOf('>', stop);
      el.closeStart = closeAt;
      el.end = gt === -1 ? source.length : gt + 1;
      i = el.end;
      continue;
    }
    open.push(out.length - 1);
    i = end;
  }
  while (open.length) close(open.pop(), source.length, source.length);
  return out.map(({ void: _void, ...el }) => el);
}

/** An element's text as a person reads it, from the file's text range: the five references `escapeText` writes or a page may hold. */
export const plainText = (html) => html.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&');

/** Text as HTML holds it: `&`, `<` and `>` escaped, and nothing else changed. */
export const escapeText = (text) => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/**
 * The page with the text of its element number `index` (pageElements' order) changed to `text`, and every other byte
 * as it was. Refuses (`edit.source`) an element that has no plain text of its own in the file.
 */
export function replaceText(source, index, text) {
  const el = pageElements(source)[index];
  if (!el) throw new PrismCodeError('edit.source', `the page has no element number ${index}`);
  if (!el.text) throw new PrismCodeError('edit.source', `the <${el.tag}> element's text is not plain text in index.html: it is drawn by the page's script or holds other elements`);
  const clean = String(text).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
  if (clean === '') throw new PrismCodeError('edit.source', 'an element\'s text cannot be made empty on screen; remove the element in the code instead');
  return source.slice(0, el.text.start) + escapeText(clean) + source.slice(el.text.end);
}

/** The page's own stylesheet: the first `<link rel="stylesheet">` whose address is a file of the page. Null when none. */
export function stylesheetOf(source) {
  for (const el of pageElements(source)) {
    if (el.tag !== 'link' || !el.rel?.split(/\s+/).includes('stylesheet') || !el.href) continue;
    const href = el.href.replace(/^\.\//, '');
    if (/^[a-z][a-z0-9+.-]*:|^\/|^\\|(^|\/)\.\.(\/|$)|[?#]/i.test(href)) continue;
    return href;
  }
  return null;
}

/** The custom properties a stylesheet defines on `:root`, outside the editor's own block: `[{ name, value }]`, first definition kept. */
export function rootTokens(css) {
  const own = css.indexOf(EDITS_START);
  const text = (own === -1 ? css : css.slice(0, own)).replace(/\/\*[\s\S]*?\*\//g, '');
  const seen = new Map();
  for (const block of text.matchAll(/:root\s*\{([^}]*)\}/g)) {
    for (const d of block[1].matchAll(/(--[A-Za-z0-9_-]+)\s*:\s*([^;]+);?/g)) if (!seen.has(d[1])) seen.set(d[1], d[2].trim());
  }
  return [...seen].map(([name, value]) => ({ name, value }));
}

/** The first line of the block of changes made on screen, at the end of the stylesheet. */
export const EDITS_START = '/* Changed on screen. Each rule below is yours: keep it, change it or remove it. */';

export { SCALES } from './scales.mjs';
import { SCALES } from './scales.mjs';

/** The properties an on-screen edit may set, each to `var(--token)`. */
export const STYLE_PROPERTIES = Object.freeze(['color', 'background-color', 'font-size', 'font-weight', 'padding', 'border-radius', 'display']);
const KEYWORDS = Object.freeze({ display: ['none'] });
const TOKEN = /^var\(--[A-Za-z0-9_-]{1,64}\)$/;
// A selector of the shapes the editor writes: tags, #ids, .classes, :nth-of-type, combined by space or `>`.
const SELECTOR = /^(?:[a-z][a-z0-9-]*|[#.][A-Za-z_-][A-Za-z0-9_-]*|:nth-of-type\(\d{1,4}\)|\s>\s|\s)+$/;

/** True when `selector` is one the editor writes, and `prop: value` one it may set. Refuses nothing else silently. */
export function checkDeclaration(selector, prop, value) {
  if (typeof selector !== 'string' || selector.length > 512 || !SELECTOR.test(selector) || /^\s|\s$/.test(selector)) throw new PrismCodeError('edit.refused', `the selector ${JSON.stringify(String(selector).slice(0, 80))} is not one the editor writes`);
  if (!STYLE_PROPERTIES.includes(prop)) throw new PrismCodeError('edit.refused', `${JSON.stringify(String(prop).slice(0, 40))} is not a property an on-screen edit sets`);
  if (value === null) return;
  if (typeof value !== 'string' || !(TOKEN.test(value) || (KEYWORDS[prop] ?? []).includes(value))) throw new PrismCodeError('edit.refused', `an on-screen edit sets ${prop} to a token, and ${JSON.stringify(String(value).slice(0, 40))} is not one`);
}

const RULE = /^(.+?) \{ (.*) \}$/;

function readBlock(css) {
  const at = css.indexOf(EDITS_START);
  if (at === -1) return { head: css, rules: [] };
  const rules = [];
  for (const line of css.slice(at + EDITS_START.length).split('\n')) {
    const m = RULE.exec(line.trim());
    if (!m || m[1] === ':root') continue;
    const decls = new Map();
    for (const part of m[2].split(';')) {
      const c = part.indexOf(':');
      if (c > 0) decls.set(part.slice(0, c).trim(), part.slice(c + 1).trim());
    }
    rules.push({ selector: m[1], decls });
  }
  return { head: css.slice(0, at).replace(/\n*$/, '\n'), rules };
}

function writeBlock(head, rules, defined) {
  const live = rules.filter((r) => r.decls.size > 0);
  if (live.length === 0) return head;
  const used = new Set();
  for (const r of live) for (const v of r.decls.values()) for (const m of v.matchAll(/var\((--[A-Za-z0-9_-]+)\)/g)) used.add(m[1]);
  const scale = Object.values(SCALES).flat().filter(([name]) => used.has(name) && !defined.has(name));
  const lines = [EDITS_START];
  if (scale.length) lines.push(`:root { ${scale.map(([n, v]) => `${n}: ${v};`).join(' ')} }`);
  for (const r of live) lines.push(`${r.selector} { ${[...r.decls].map(([p, v]) => `${p}: ${v};`).join(' ')} }`);
  return `${head}\n${lines.join('\n')}\n`;
}

/**
 * The stylesheet with `prop` of the rule for `selector` in the editor's block set to `value`, a token, or removed
 * when `value` is null. Every byte before the block is kept; the block holds a rule per line, in the order each
 * selector was first changed. A block left empty is removed with the blank line before it.
 */
export function setDeclaration(css, selector, prop, value, { catalogue = false } = {}) {
  checkDeclaration(selector, prop, value);
  const { head, rules } = readBlock(css);
  let rule = rules.find((r) => r.selector === selector);
  if (!rule) rules.push((rule = { selector, decls: new Map() }));
  if (value === null) rule.decls.delete(prop);
  else rule.decls.set(prop, value);
  // A page that loads the design system's prism.css has every catalogue token, so the block declares none.
  const defined = new Set([...rootTokens(head).map((t) => t.name), ...(catalogue ? Object.values(SCALES).flat().map(([name]) => name) : [])]);
  const out = writeBlock(head, rules, defined);
  return rules.some((r) => r.decls.size) || css.includes(EDITS_START) ? out : css;
}

/** The value of `prop` the editor's block gives `selector`, or null. */
export function declarationOf(css, selector, prop) {
  return readBlock(css).rules.find((r) => r.selector === selector)?.decls.get(prop) ?? null;
}
