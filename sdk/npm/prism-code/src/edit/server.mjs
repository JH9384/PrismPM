/**
 * `prism-code edit` (DK-53): the app runs, and the person changes it where it is. Two servers on this machine's
 * loopback, each its own origin:
 *
 * - The page server serves the app's page from `view/` as it is on disk, with `prism.js` from the built holo and its
 *   requests answered by the built holo's guest, under the page policy (node.mjs) and framed only by the editor. As
 *   it serves `index.html` it adds one script, the agent (agent.mjs), which is never written to disk.
 * - The editor server serves the editor (shell/), takes edits, writes them into `view/` as the page's own files,
 *   keeps every version (store.mjs) and seals each into the holo a build writes (seal.mjs).
 *
 * What crosses between the two is the messages of protocol.mjs, in the browser; the page server takes nothing from
 * the editor server. Every write comes to the editor server from its own origin, as JSON, within a bound, and
 * names a file of the page; the page server refuses a request for any other host, as the editor server does.
 */
import { watch } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismCodeError } from '../errors.mjs';
import { PAGE_CLIENT } from '../journey/app-view.mjs';
import { VIEW_CONTENT_SECURITY_POLICY } from '../node.mjs';
import { pageElements, plainText, replaceText, rootTokens, setDeclaration, stylesheetOf } from './source.mjs';
import { SCALES } from './scales.mjs';
import { changedPaths, pageLabel, readPage, versionStore, writePage } from './store.mjs';

/** The editor's port; the page is served on the next. A port in use is an error, never a silent move. */
export const EDIT_PORT = 4110;
const HOST = '127.0.0.1';
const BODY_LIMIT = 1024 * 1024;
const enc = new TextEncoder();
const dec = new TextDecoder();
const here = (path) => fileURLToPath(new URL(path, import.meta.url));

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};
const typeOf = (path) => TYPES[path.slice(path.lastIndexOf('.')).toLowerCase()] ?? 'application/octet-stream';

/** The editor's own files: a closed table, so no request path reaches the file system. */
export const EDITOR_ASSETS = Object.freeze({
  '/': { file: here('./shell/index.html'), type: TYPES['.html'] },
  '/shell.css': { file: here('./shell/shell.css'), type: TYPES['.css'] },
  '/shell.mjs': { file: here('./shell/shell.mjs'), type: TYPES['.mjs'] },
  '/protocol.mjs': { file: here('./protocol.mjs'), type: TYPES['.mjs'] },
  '/words.mjs': { file: here('./words.mjs'), type: TYPES['.mjs'] },
  '/scales.mjs': { file: here('./scales.mjs'), type: TYPES['.mjs'] },
});

/** The editor may load its own files and frame the page's origin, and reach nothing else. */
export const editorPolicy = (pageOrigin) => `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-src ${pageOrigin}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
/** The page's policy while it is edited: the page policy every served page runs under, framed only by the editor. */
export const pagePolicy = (editorOrigin) => `${VIEW_CONTENT_SECURITY_POLICY}; frame-ancestors ${editorOrigin}`;

/** The tag the page server adds to `index.html` as it serves it for editing: first in `<head>`, so it runs first. */
export const AGENT_TAG = '<script type="module" id="prism-edit-agent-script" src="/_prism/agent.mjs"></script>';

/** `index.html` with the agent's tag, for serving only; the file on disk is never changed by it. */
export function withAgent(html) {
  const head = /<head(\s[^>]*)?>/i.exec(html);
  if (head) return html.slice(0, head.index + head[0].length) + AGENT_TAG + html.slice(head.index + head[0].length);
  const doctype = /^\s*<!doctype[^>]*>/i.exec(html);
  return doctype ? doctype[0] + AGENT_TAG + html.slice(doctype[0].length) : AGENT_TAG + html;
}

/** The map the agent aligns the page with: each element of index.html as `{ tag, id, classes, text }`. */
export function pageMap(html) {
  return pageElements(html).map((el) => ({ tag: el.tag, id: el.id, classes: el.classes.filter((c) => /^[A-Za-z_-][A-Za-z0-9_-]*$/.test(c)), text: el.text ? html.slice(el.text.start, el.text.end) : null }));
}

/**
 * How the running page takes the step from one page to another, without losing its state where it can:
 * `{ css: [paths] }` loads changed stylesheets again, `{ text: [{ index, text }] }` changes texts of index.html in
 * place, and `{ reload: true }` loads the page again, for anything else.
 */
export function stepBetween(before, after) {
  const changed = changedPaths(before, after);
  if (changed.length === 0) return { none: true };
  if (changed.every((p) => p.endsWith('.css') && before.has(p) && after.has(p))) return { css: changed };
  if (changed.length === 1 && changed[0] === 'index.html' && before.has('index.html') && after.has('index.html')) {
    const a = dec.decode(before.get('index.html'));
    const b = dec.decode(after.get('index.html'));
    const ea = pageElements(a);
    const eb = pageElements(b);
    const blank = (html, els) => {
      let out = '';
      let at = 0;
      for (const el of els.filter((e) => e.text).sort((x, y) => x.text.start - y.text.start)) {
        out += html.slice(at, el.text.start);
        at = el.text.end;
      }
      return out + html.slice(at);
    };
    if (ea.length === eb.length && ea.every((e, i) => e.tag === eb[i].tag && Boolean(e.text) === Boolean(eb[i].text)) && blank(a, ea) === blank(b, eb)) {
      const text = [];
      ea.forEach((e, i) => {
        if (e.text && a.slice(e.text.start, e.text.end) !== b.slice(eb[i].text.start, eb[i].text.end)) text.push({ index: i, text: plainText(b.slice(eb[i].text.start, eb[i].text.end)) });
      });
      return { text };
    }
  }
  return { reload: true };
}

function readBody(request) {
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    let size = 0;
    request.on('data', (chunk) => {
      size += chunk.length;
      if (size > BODY_LIMIT) {
        reject(new PrismCodeError('edit.refused', `a request to the editor is at most ${BODY_LIMIT} bytes`));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => resolveBody(Buffer.concat(chunks)));
    request.on('error', reject);
  });
}

const listen = (server, port, host) => new Promise((done, reject) => {
  server.once('error', (error) => reject(error.code === 'EADDRINUSE' ? new PrismCodeError('edit.port', `port ${port} is in use; name another with --port`) : error));
  server.listen(port, host, () => done(server.address().port));
});

/**
 * Starts the editor for the model root `dir`. `app` is the built holo as `fromFile` loads it (its `view.files` give
 * `prism.js`; `dispatch` answers the page's requests). `sealer` is `createSealer(dir)`. `trust` is
 * `{ proved, theorems, passed, vectors }` for the line that says what is proved and what is tested.
 * Resolves `{ editorUrl, pageUrl, store, close }`.
 */
export async function startEditor({ dir, app, sealer, trust = null, port = EDIT_PORT, pagePort = null, host = HOST, log = () => {} }) {
  const files0 = readPage(dir);
  if (!files0.has('index.html')) throw new PrismCodeError('edit.no-page', "the app has no page of its own: view/index.html is not there. Run prism-code init in the project to give it the starter page, or write view/index.html");
  const store = versionStore(dir);
  let current = files0;
  store.open(current);
  let sealing = 'warming';
  let sealProblem = null;
  const clients = new Set();
  const broadcast = (event) => {
    const line = `data: ${JSON.stringify(event)}\n\n`;
    for (const res of clients) res.write(line);
  };

  // ---- sealing ---------------------------------------------------------------------------------------------------
  let sealChain = Promise.resolve();
  const seal = (v, files) => {
    sealChain = sealChain.then(async () => {
      if (store.version(v.n)?.address) return;
      try {
        const made = await sealer.seal(files);
        if (made.stale) {
          sealing = 'stale';
          broadcast({ type: 'state', sealing, message: "The app's rules changed on disk. Run prism-code build to prove them again; page edits are kept as versions meanwhile." });
          return;
        }
        if (made.refused) {
          broadcast({ type: 'sealed', n: v.n, address: null, ms: null, message: made.message });
          return;
        }
        store.sealed(v.n, made);
        broadcast({ type: 'sealed', n: v.n, address: made.address, ms: made.ms });
      } catch (error) {
        broadcast({ type: 'sealed', n: v.n, address: null, ms: null, message: String(error.message ?? error) });
      }
    });
    return sealChain;
  };
  sealer.ready.then(
    () => {
      sealing = 'ready';
      broadcast({ type: 'state', sealing });
      for (const v of store.versions.slice(-1)) if (!v.address) seal(v, store.files(v.n));
    },
    (error) => {
      sealing = 'error';
      sealProblem = String(error.message ?? error);
      broadcast({ type: 'state', sealing, message: sealProblem });
    },
  );

  // ---- changes, one at a time ------------------------------------------------------------------------------------
  let chain = Promise.resolve();
  const serial = (work) => {
    const next = chain.then(work, work);
    chain = next.catch(() => {});
    return next;
  };
  const summary = (v) => (v ? { n: v.n, at: v.at, what: v.what, by: v.by, page: v.page, address: v.address, sealMs: v.sealMs } : null);
  const moved = (v, step, by) => {
    broadcast({ type: 'changed', head: v.n, step, by, version: summary(v), canUndo: store.canUndo(), canRedo: store.canRedo() });
    return { head: v.n, step, version: summary(v), canUndo: store.canUndo(), canRedo: store.canRedo() };
  };
  const commit = (files, what, by) => {
    const before = current;
    writePage(dir, files);
    current = files;
    const v = store.add(files, { what, by });
    seal(v, files);
    return moved(v, stepBetween(before, files), by);
  };
  const stepTo = (v, by) => {
    if (!v) return null;
    const files = store.files(v.n);
    const before = current;
    writePage(dir, files);
    current = files;
    if (!v.address) seal(v, files);
    return moved(v, stepBetween(before, files), by);
  };

  const definedTokens = () => {
    const sheet = stylesheetOf(dec.decode(current.get('index.html')));
    const css = sheet && current.has(sheet) ? dec.decode(current.get(sheet)) : '';
    return { sheet, css, tokens: rootTokens(css) };
  };

  function edit(op) {
    if (op === null || typeof op !== 'object') throw new PrismCodeError('edit.refused', 'an edit is a JSON object');
    const html = dec.decode(current.get('index.html'));
    if (op.op === 'text') {
      if (!Number.isSafeInteger(op.index) || typeof op.text !== 'string' || op.text.length > 16384) throw new PrismCodeError('edit.refused', 'a text edit names an element by its number and gives the new text');
      const el = pageElements(html)[op.index];
      const changed = replaceText(html, op.index, op.text);
      const files = new Map(current);
      files.set('index.html', enc.encode(changed));
      return commit(files, `${String(op.label ?? el?.tag ?? 'Text').slice(0, 40)} text: “${op.text.trim().slice(0, 60)}”`, 'screen');
    }
    if (op.op === 'style') {
      const { sheet, css, tokens } = definedTokens();
      if (!sheet || !current.has(sheet)) throw new PrismCodeError('edit.source', "the page links no stylesheet of its own, so a style edit has nowhere to go; link one from index.html");
      const known = new Set([...tokens.map((t) => t.name), ...Object.values(SCALES).flat().map(([name]) => name)]);
      const token = /^var\((--[A-Za-z0-9_-]+)\)$/.exec(op.value ?? '');
      if (token && !known.has(token[1])) throw new PrismCodeError('edit.refused', `the page defines no token ${token[1]}`);
      const catalogue = pageElements(html).some((el) => el.tag === 'link' && /(?:^|\/)prism\.css$/.test(el.href ?? ''));
      const changed = setDeclaration(css, op.selector, op.prop, op.value ?? null, { catalogue });
      const files = new Map(current);
      files.set(sheet, enc.encode(changed));
      return commit(files, `${String(op.label ?? op.selector).slice(0, 40)}: ${op.prop} ${op.value === null ? 'as before' : String(op.value).replace(/^var\(--(.+)\)$/, '$1')}`, op.by === 'words' ? 'words' : 'screen');
    }
    if (op.op === 'file') {
      if (typeof op.path !== 'string' || !current.has(op.path) || op.path === PAGE_CLIENT || typeof op.text !== 'string') throw new PrismCodeError('edit.refused', 'a code edit names a file of the page and gives its text');
      const files = new Map(current);
      files.set(op.path, enc.encode(op.text));
      return commit(files, `${op.path} changed in the code panel`, 'code');
    }
    throw new PrismCodeError('edit.refused', `${JSON.stringify(String(op.op).slice(0, 20))} is not an edit the editor makes`);
  }

  // ---- the page's files on disk, changed by any other editor -----------------------------------------------------
  let timer = null;
  let watcher = null;
  const startWatching = () => watch(join(dir, 'view'), { recursive: true }, () => {
      clearTimeout(timer);
      timer = setTimeout(() => serial(() => {
        let files;
        try {
          files = readPage(dir);
        } catch {
          return;
        }
        if (pageLabel(files) === pageLabel(current)) return;
        try {
          const before = current;
          current = files;
          const v = store.add(files, { what: 'Changed in the code', by: 'disk' });
          seal(v, files);
          moved(v, stepBetween(before, files), 'disk');
        } catch (error) {
          broadcast({ type: 'problem', message: String(error.message ?? error) });
        }
      }), 80);
    });

  // ---- the page server --------------------------------------------------------------------------------------------
  let editorOrigin = null;
  let pageOrigin = null;
  const client = app.view?.files?.get(PAGE_CLIENT) ?? null;
  const pageHeaders = (type, length) => ({ 'content-type': type, 'content-length': length, 'cache-control': 'no-store', 'content-security-policy': pagePolicy(editorOrigin), 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' });
  const hostOk = (request, port) => request.headers.host === `${host}:${port}` || request.headers.host === `localhost:${port}`;
  const pageServer = createServer(async (request, response) => {
    if (!hostOk(request, pageServer.address().port)) return response.writeHead(421).end();
    const url = new URL(request.url ?? '/', 'http://page');
    if (request.method === 'POST' && url.pathname === '/_hologram/intent') {
      try {
        const body = JSON.parse((await readBody(request)).toString('utf8'));
        if (body.version !== 1 || body.name !== 'application.invoke' || typeof body.payload !== 'string') throw new Error('not an application.invoke intent');
        const result = await app.dispatch(enc.encode(body.payload));
        response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' }).end(JSON.stringify({ version: 1, outputs: [dec.decode(result)] }));
      } catch (error) {
        response.writeHead(400, { 'content-type': 'application/json; charset=utf-8' }).end(JSON.stringify({ version: 1, error: String(error.message ?? error) }));
      }
      return;
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') return response.writeHead(405).end();
    let path;
    try {
      path = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
    } catch {
      return response.writeHead(400).end();
    }
    let body = null;
    let type = typeOf(path);
    const files = current;
    if (path === '_prism/agent.mjs') {
      body = enc.encode((await readFile(here('./agent.mjs'), 'utf8')).replace('__PRISM_EDITOR_ORIGIN__', editorOrigin).replace('/*__PRISM_PAGE_MAP__*/ []', JSON.stringify(pageMap(dec.decode(files.get('index.html'))))));
    } else if (path === '_prism/protocol.mjs') {
      body = await readFile(here('./protocol.mjs'));
    } else if (path.startsWith('_prism/v/')) {
      // A version shown as it was, read only: its files, without the agent.
      const m = /^_prism\/v\/(\d{1,9})\/(.*)$/.exec(path);
      const v = m ? store.version(Number(m[1])) : null;
      const rest = m?.[2] === '' ? 'index.html' : m?.[2];
      if (v && rest === PAGE_CLIENT) body = client;
      else if (v && Object.hasOwn(v.files, rest)) body = store.files(v.n).get(rest);
      type = typeOf(rest ?? '');
    } else if (path === PAGE_CLIENT) {
      body = client;
    } else if (files.has(path)) {
      body = path === 'index.html' ? enc.encode(withAgent(dec.decode(files.get(path)))) : files.get(path);
    }
    if (!body) return response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('not found');
    response.writeHead(200, pageHeaders(type, body.length));
    response.end(request.method === 'HEAD' ? undefined : Buffer.from(body));
  });

  // ---- the editor server ------------------------------------------------------------------------------------------
  const editorServer = createServer(async (request, response) => {
    const own = editorServer.address().port;
    if (!hostOk(request, own)) return response.writeHead(421).end();
    const url = new URL(request.url ?? '/', 'http://editor');
    const headers = { 'cache-control': 'no-store', 'content-security-policy': editorPolicy(pageOrigin), 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
    const json = (status, value) => response.writeHead(status, { ...headers, 'content-type': 'application/json; charset=utf-8' }).end(JSON.stringify(value));
    if (request.method === 'GET') {
      if (Object.hasOwn(EDITOR_ASSETS, url.pathname)) {
        const asset = EDITOR_ASSETS[url.pathname];
        const body = await readFile(asset.file);
        return response.writeHead(200, { ...headers, 'content-type': asset.type, 'content-length': body.length }).end(body);
      }
      if (url.pathname === '/_prism/state') {
        const { sheet, tokens } = definedTokens();
        return json(200, {
          name: app.name ?? null,
          page: `${pageOrigin}/`,
          head: store.head,
          canUndo: store.canUndo(),
          canRedo: store.canRedo(),
          versions: store.versions.map(summary),
          files: [...current.keys()],
          stylesheet: sheet,
          tokens,
          sealing,
          message: sealProblem,
          trust: { ...(trust ?? {}), ...(sealer.proved() ?? {}) },
        });
      }
      if (url.pathname === '/_prism/file') {
        const path = url.searchParams.get('path');
        if (!current.has(path)) return json(404, { code: 'edit.refused', message: 'no such file of the page' });
        return json(200, { path, text: dec.decode(current.get(path)) });
      }
      if (url.pathname === '/_prism/events') {
        response.writeHead(200, { ...headers, 'content-type': 'text/event-stream; charset=utf-8', connection: 'keep-alive' });
        response.write(': editing\n\n');
        clients.add(response);
        request.on('close', () => clients.delete(response));
        return;
      }
      return response.writeHead(404, headers).end();
    }
    if (request.method !== 'POST') return response.writeHead(405, headers).end();
    // A write comes only from the editor's own page: a page of any other site the browser has open is refused.
    if (request.headers.origin !== editorOrigin || !/^application\/json\b/.test(request.headers['content-type'] ?? '')) return json(403, { code: 'edit.refused', message: "the editor takes edits only from its own page" });
    let body;
    try {
      body = JSON.parse((await readBody(request)).toString('utf8'));
    } catch (error) {
      return json(400, { code: error.code ?? 'edit.refused', message: String(error.message ?? 'not JSON') });
    }
    const started = performance.now();
    try {
      let answer;
      if (url.pathname === '/_prism/edit') answer = await serial(() => edit(body));
      else if (url.pathname === '/_prism/undo') answer = await serial(() => stepTo(store.undo(), 'undo'));
      else if (url.pathname === '/_prism/redo') answer = await serial(() => stepTo(store.redo(), 'redo'));
      else if (url.pathname === '/_prism/restore') {
        answer = await serial(() => {
          const v = store.version(body?.n);
          if (!v) throw new PrismCodeError('edit.refused', `there is no version ${body?.n}`);
          return commit(store.files(v.n), `Back to version ${v.n}`, 'restore');
        });
      } else return json(404, { code: 'edit.refused', message: 'no such action' });
      return json(200, { ...(answer ?? { head: store.head, step: { none: true } }), ms: Math.round(performance.now() - started) });
    } catch (error) {
      // A refusal of the edit is the edit's; anything else is the editor's, and the version before stays the head.
      const known = error instanceof PrismCodeError ? error : new PrismCodeError('edit.failed', String(error.message ?? error));
      return json(error instanceof PrismCodeError ? 422 : 500, { code: known.code, message: known.message });
    }
  });

  // Both ports first: an editor that cannot listen leaves nothing behind it, no watcher and no server.
  const editorPort = await listen(editorServer, port, host);
  editorOrigin = `http://${host}:${editorPort}`;
  let pagePortBound;
  try {
    pagePortBound = await listen(pageServer, pagePort ?? (port === 0 ? 0 : editorPort + 1), host);
  } catch (error) {
    await new Promise((d) => editorServer.close(d));
    throw error;
  }
  pageOrigin = `http://${host}:${pagePortBound}`;
  try {
    watcher = startWatching();
  } catch {
    log('The page folder cannot be watched here, so a change made in another editor shows after the next edit.');
  }
  const heartbeat = setInterval(() => broadcast({ type: 'beat' }), 15000);
  heartbeat.unref?.();
  return {
    editorUrl: `${editorOrigin}/`,
    pageUrl: `${pageOrigin}/`,
    store,
    settled: () => Promise.all([chain, sealChain]),
    close: async () => {
      clearInterval(heartbeat);
      clearTimeout(timer);
      watcher?.close();
      for (const res of clients) res.end();
      await Promise.all([new Promise((d) => editorServer.close(d)), new Promise((d) => pageServer.close(d))]);
    },
  };
}
