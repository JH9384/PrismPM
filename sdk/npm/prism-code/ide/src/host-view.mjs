// An app's View, rendered by the IDE itself when it is hosted over holospace-ide/1 (host-channel.mjs). Before, the
// holospace handed its own view functions to the IDE's frame; across an origin it hands over the View's files (the
// `view` of run.open) and the IDE makes the document here.
//
// A View is another publisher's code. It is made into one document and shown in the IDE's sandboxed frame (#runView:
// allow-scripts allow-forms, so an opaque origin), under the same content policy Holospace gives every View. Its
// requests to the app (POST _hologram/intent, { version: 1, name: "application.invoke", payload }) are posted to this
// page, which answers them through the holospace's run.dispatch. Its localStorage and sessionStorage last as long as
// the page: here no holospace keeps them for it.

export const VIEW_POLICY = "default-src 'none'; script-src 'unsafe-inline' data: blob: 'wasm-unsafe-eval'; style-src 'unsafe-inline' blob:; img-src data: blob: https:; media-src data: blob: https:; font-src data: https:; connect-src https: wss:; worker-src blob:; form-action 'none'; base-uri 'none'";
export const INTENT = 'application.invoke';
export const VIEW_MAXIMUM = 4 * 1024 * 1024;
export const IMAGE_TYPES = Object.freeze({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', svg: 'image/svg+xml', ico: 'image/x-icon' });

// Runs first inside the frame: the intent request goes to the page that frames it; every other request goes to the
// network as the policy allows. Storage is memory the frame holds: an opaque origin has none of its own.
const SHIM = `(() => {
  const waiting = new Map();
  let next = 0;
  const network = globalThis.fetch.bind(globalThis);
  const memory = (map) => {
    const api = {
      get length() { return map.size; },
      key: (index) => [...map.keys()][index] ?? null,
      getItem: (key) => (map.has(String(key)) ? map.get(String(key)) : null),
      setItem: (key, value) => { map.set(String(key), String(value)); },
      removeItem: (key) => { map.delete(String(key)); },
      clear: () => { map.clear(); },
    };
    return new Proxy(api, {
      get: (target, name) => (name in target ? target[name] : typeof name === "string" && map.has(name) ? map.get(name) : undefined),
      set: (target, name, value) => { if (typeof name !== "string" || name in target) return false; api.setItem(name, value); return true; },
      deleteProperty: (target, name) => { if (typeof name === "string") api.removeItem(name); return true; },
      has: (target, name) => name in target || map.has(String(name)),
      ownKeys: () => [...map.keys()],
      getOwnPropertyDescriptor: (target, name) => (typeof name === "string" && map.has(name) ? { value: map.get(name), enumerable: true, configurable: true, writable: true } : undefined),
    });
  };
  const own = (name, value) => { try { Object.defineProperty(globalThis, name, { value, configurable: true }); } catch {} };
  own("localStorage", memory(new Map()));
  own("sessionStorage", memory(new Map()));
  addEventListener("message", (event) => {
    if (event.source !== parent || typeof event.data !== "object" || event.data === null) return;
    const done = waiting.get(event.data.holospaceIntent);
    if (!done) return;
    waiting.delete(event.data.holospaceIntent);
    done(event.data);
  });
  globalThis.fetch = (input, init = {}) => {
    const url = String(typeof input === "string" ? input : input && input.url);
    if (!/(^|\\/)_hologram\\/intent$/.test(url.split(/[?#]/)[0]) || String(init.method).toUpperCase() !== "POST") return network(input, init);
    return new Promise((resolve) => {
      const id = ++next;
      waiting.set(id, (reply) => {
        const body = new TextEncoder().encode(JSON.stringify(reply.ok ? { version: 1, outputs: [reply.output] } : { version: 1, error: reply.error }));
        resolve(new Response(body, { status: reply.ok ? 200 : 400, headers: { "content-type": "application/json", "content-length": String(body.length) } }));
      });
      parent.postMessage({ holospaceIntent: id, body: typeof init.body === "string" ? init.body : "" }, "*");
    });
  };
})();`;

const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const base64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
const strictText = new TextDecoder('utf-8', { fatal: true });
const isBytes = (value) => Object.prototype.toString.call(value) === '[object Uint8Array]';

/**
 * A View's files in the form viewDocument takes: text as text, images as data: URLs; anything else is left out.
 * `view` is run.open's: { entry, files } with files a Map (or an object) of name -> bytes or text, as Holospace's own
 * viewFiles gives them (an image may already be { image: data URL }). Null for no View.
 */
export function viewFiles(view) {
  if (!view || typeof view.entry !== 'string' || view.files === null || typeof view.files !== 'object') return null;
  const files = {};
  let total = 0;
  for (const [name, value] of view.files instanceof Map ? view.files : Object.entries(view.files)) {
    if (typeof value === 'string') { total += value.length; if (total > VIEW_MAXIMUM) refuse('view.size', `the View is larger than ${VIEW_MAXIMUM} bytes`); files[name] = value; continue; }
    if (typeof value?.image === 'string' && value.image.startsWith('data:image/')) { files[name] = { image: value.image }; continue; }
    const bytes = value?.content ?? value;
    if (!isBytes(bytes)) continue;
    total += bytes.length;
    if (total > VIEW_MAXIMUM) refuse('view.size', `the View is larger than ${VIEW_MAXIMUM} bytes`);
    const type = IMAGE_TYPES[(/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? '').toLowerCase()];
    if (type !== undefined) { files[name] = { image: `data:${type};base64,${base64(bytes)}` }; continue; }
    try { files[name] = strictText.decode(bytes); } catch { /* neither text nor an image */ }
  }
  return { entry: view.entry, files };
}

// "./logo.png" and "logo.png" are one file; anything with a scheme, a query or a way out of the folder names nothing.
const localName = (reference) => {
  const name = String(reference ?? '').trim().replace(/^\.\//, '');
  return name === '' || /^[a-z][a-z0-9+.-]*:|^\/|[?#]|(^|\/)\.\.(\/|$)/i.test(name) ? null : name;
};
const escapeIn = (tag, text) => text.replace(new RegExp(`</(${tag})`, 'gi'), '<\\/$1');
const attribute = (tagText, name) => (new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tagText) ?? []).slice(1).find((v) => v !== undefined) ?? null;

/**
 * One self-contained document for a View: the stylesheets, images and scripts it names and carries inlined, its own
 * modules linked as data: modules, the policy and the shim first in its head. Throws view.entry when the entry is missing.
 */
export function viewDocument({ entry, files }) {
  const get = (name) => (files instanceof Map ? files.get(name) : Object.hasOwn(files, name) ? files[name] : undefined);
  const imageOf = (reference) => { const name = localName(reference); const file = name === null ? undefined : get(name); return typeof file?.image === 'string' ? file.image : null; };
  const withImages = (css) => css.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)'"\s]+))\s*\)/gi, (whole, a, b, c) => { const image = imageOf(a ?? b ?? c); return image === null ? whole : `url("${image}")`; });
  let html = get(entry);
  if (typeof html !== 'string') refuse('view.entry', `the View has no ${entry}`);
  html = html.replace(/<link\b[^>]*>/gi, (tag) => {
    if (!/\bstylesheet\b/i.test(attribute(tag, 'rel') ?? '')) return '';
    const sheet = get(localName(attribute(tag, 'href')) ?? '');
    return typeof sheet === 'string' ? `<style>${escapeIn('style', withImages(sheet))}</style>` : '';
  });
  html = html.replace(/<style\b([^>]*)>([\s\S]*?)<\/style\s*>/gi, (whole, attributes, css) => (css.includes('data:image/') ? whole : `<style${attributes}>${withImages(css)}</style>`));
  html = html.replace(/<img\b[^>]*>/gi, (tag) => {
    const image = imageOf(attribute(tag, 'src'));
    return image === null ? tag : tag.replace(/\bsrc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, `src="${image}"`);
  });
  const linked = new Map();
  const link = (code, from, path = []) => code.replace(/(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])([^"'\n]+)\2/g, (whole, lead, quote, specifier) => {
    const name = localName(specifier.startsWith('./') || specifier.startsWith('../') ? new URL(specifier, `https://view/${from}`).pathname.slice(1) : specifier);
    if (name === null || !/\.m?js$/i.test(name) || path.includes(name) || typeof get(name) !== 'string') return whole;
    if (!linked.has(name)) linked.set(name, `data:text/javascript;base64,${base64(new TextEncoder().encode(link(get(name), name, [...path, name])))}`);
    return `${lead}${quote}${linked.get(name)}${quote}`;
  });
  html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi, (whole, attributes, inline) => {
    const src = attribute(attributes, 'src');
    const type = attribute(attributes, 'type');
    if (src === null) return `<script${attributes}>${link(inline, entry)}</script>`;
    const name = localName(src) ?? '';
    const code = get(name);
    if (typeof code !== 'string') return '';
    return `<script${type ? ` type="${type}"` : ''}>${escapeIn('script', link(code, name, [name]))}</script>`;
  });
  const head = `<meta http-equiv="Content-Security-Policy" content="${VIEW_POLICY}"><script>${SHIM}</script>`;
  return /<head\b[^>]*>/i.test(html) ? html.replace(/<head\b[^>]*>/i, (tag) => tag + head) : head + html;
}

/**
 * This page's side of a View's intents: `invoke(payload)` answers through the app. Only messages from that frame's
 * window are read, and only a well-formed intent is passed on. Returns the remover.
 */
export function serveIntents(frame, invoke, { maximum = 4096 } = {}) {
  const onMessage = async (event) => {
    if (event.source !== frame.contentWindow || typeof event.data !== 'object' || event.data === null) return;
    const id = event.data.holospaceIntent;
    if (!Number.isSafeInteger(id)) return;
    const reply = (message) => frame.contentWindow?.postMessage({ holospaceIntent: id, ...message }, '*');
    try {
      const body = event.data.body;
      if (typeof body !== 'string' || body.length > maximum) throw new Error('intent size');
      const intent = JSON.parse(body);
      if (intent === null || intent.version !== 1 || intent.name !== INTENT || typeof intent.payload !== 'string') throw new Error('intent envelope');
      reply({ ok: true, output: await invoke(intent.payload) });
    } catch (error) {
      reply({ ok: false, error: error?.code ?? error?.message ?? 'refused' });
    }
  };
  const scope = frame?.ownerDocument?.defaultView ?? globalThis;
  scope.addEventListener('message', onMessage);
  return () => scope.removeEventListener('message', onMessage);
}
