// The IDE's side of holospace-ide/1 (src/host-channel.mjs), against a fake parent window and a fake port.
// Usage: node ide/tools/host-channel-test.mjs
import assert from 'node:assert/strict';
import { PROTOCOL, SHOWS, sayDrawn, FileChangeType, FileType, asBytes, asText, channelAsked, connectHost, handshake, hostOverPort } from '../src/host-channel.mjs';
import { serveIntents, viewDocument, viewFiles, VIEW_POLICY } from '../src/host-view.mjs';

const enc = new TextEncoder();
const dec = new TextDecoder();
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/** A window framed by `parent`, with listeners that can be fired. */
function frameWindow({ hash = '#host=holospace-ide/1', framed = true } = {}) {
  const listeners = new Set();
  const parent = { said: [], postMessage(message, target) { this.said.push({ message, target }); } };
  const win = {
    location: { hash },
    addEventListener: (type, listener) => { if (type === 'message') listeners.add(listener); },
    removeEventListener: (type, listener) => { if (type === 'message') listeners.delete(listener); },
    fire: (event) => { for (const listener of [...listeners]) listener(event); },
    listening: () => listeners.size,
  };
  win.parent = framed ? parent : win;
  return { win, parent };
}

/** A port whose other end is `answer(message) -> reply data` (or undefined for no reply). Every message is logged. */
function fakePort(answer) {
  const port = {
    sent: [], onmessage: null, started: false,
    start() { this.started = true; },
    postMessage(message) {
      this.sent.push(message);
      Promise.resolve().then(async () => { const reply = await answer(message); if (reply !== undefined) port.onmessage({ data: reply }); });
    },
    emit(data) { port.onmessage({ data }); },
  };
  return port;
}
const connectMessage = { holospaceIde: 'connect', protocol: PROTOCOL, space: { id: 'holospace:abc', address: 'blake3:' + 'a'.repeat(64) }, app: { address: 'blake3:' + 'b'.repeat(64), name: 'Counter', from: 'https://apps.example/counter/', holo: Uint8Array.of(0x48, 0x4f, 0x4c, 0x4f) }, limits: { memory: 64 }, store: { writable: true } };

// Asked for only by the hash, and only in a frame.
{
  assert.equal(channelAsked(frameWindow().win), true);
  assert.equal(channelAsked(frameWindow({ framed: false }).win), false, 'not framed: no channel');
  assert.equal(channelAsked(frameWindow({ hash: '#host=holospace-ide/2' }).win), false);
  assert.equal(channelAsked(frameWindow({ hash: '' }).win), false);
}

// The handshake: hello to the parent with "*", carrying nothing else; a connect from any other window is ignored;
// the parent's connect gives the port and the message.
{
  const { win, parent } = frameWindow();
  const port = fakePort(() => undefined);
  const done = handshake(win, { every: 5, timeout: 1000 });
  // The hello says the protocol and what this editor draws itself (its preview), and nothing of the page it is in.
  assert.deepEqual(parent.said[0], { message: { holospaceIde: 'hello', protocol: PROTOCOL, shows: ['preview', 'terminal'] }, target: '*' });
  assert.deepEqual([...SHOWS], ['preview', 'terminal']);
  assert.ok(Object.isFrozen(SHOWS));
  win.fire({ source: { other: true }, origin: 'https://evil.example', data: connectMessage, ports: [fakePort(() => undefined)] });
  win.fire({ source: parent, origin: 'https://holo.example', data: { holospaceIde: 'hello' }, ports: [port] });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.ok(parent.said.length >= 2, 'hello is said again until answered');
  win.fire({ source: parent, origin: 'https://holo.example', data: connectMessage, ports: [port] });
  const got = await done;
  assert.equal(got.port, port);
  assert.equal(got.origin, 'https://holo.example');
  assert.equal(got.connect.space.id, 'holospace:abc');
  assert.equal(win.listening(), 0, 'the listener is removed once connected');
  const count = parent.said.length;
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(parent.said.length, count, 'no hello after the connect');
}
// Another protocol is refused by its code; no connect at all is refused as ide.connect.
{
  const { win, parent } = frameWindow();
  const done = handshake(win, { every: 5, timeout: 1000 });
  win.fire({ source: parent, origin: 'https://holo.example', data: { ...connectMessage, protocol: 'holospace-ide/9' }, ports: [fakePort(() => undefined)] });
  await assert.rejects(done, { code: 'ide.protocol' });
  await assert.rejects(handshake(frameWindow().win, { every: 5, timeout: 30 }), { code: 'ide.connect' });
}

// connectHost: the whole object, in the shape the same-origin host has, from the connect message.
{
  const { win, parent } = frameWindow();
  win.addEventListener('pagehide', () => {});
  const port = fakePort(() => undefined);
  const pending = connectHost(win, { every: 5, timeout: 1000 });
  win.fire({ source: parent, origin: 'https://holo.example', data: connectMessage, ports: [port] });
  const host = await pending;
  assert.equal(port.started, true, 'the port is started');
  assert.deepEqual({ id: host.space.id, address: host.space.address }, connectMessage.space);
  assert.deepEqual({ address: host.app.address, name: host.app.name, from: host.app.from }, { address: connectMessage.app.address, name: connectMessage.app.name, from: connectMessage.app.from });
  assert.deepEqual(host.app.holo, Uint8Array.of(0x48, 0x4f, 0x4c, 0x4f), 'the bytes of the app come with the connect message');
  assert.equal(host.app.holo instanceof Uint8Array, true);
  assert.equal(hostOverPort(fakePort(() => undefined), { ...connectMessage, app: { ...connectMessage.app, holo: 'not bytes' } }).app.holo, null, 'anything but bytes is no holo');
  // A new project is said by `app: null` alone: an app with nothing known of it is still an app.
  assert.equal(host.project, null);
  assert.equal(hostOverPort(fakePort(() => undefined), { ...connectMessage, app: null }).project, 'new', 'app: null is a new project');
  assert.equal(hostOverPort(fakePort(() => undefined), { ...connectMessage, app: { address: null, name: null, from: null, holo: null } }).project, null);
  assert.deepEqual({ ...hostOverPort(fakePort(() => undefined), { ...connectMessage, app: null }).app }, { address: null, name: null, from: null, holo: null }, 'with no app, every member of app is null');
  assert.deepEqual(host.limits, { memory: 64 });
  assert.equal(host.store.writable, true);
  for (const name of ['stat', 'readDirectory', 'readFile', 'writeFile', 'writeFiles', 'createDirectory', 'delete', 'rename', 'label']) assert.equal(typeof host.space.workspace[name], 'function', name);
  for (const name of ['readFile', 'writeFile']) assert.equal(typeof host.space.storage[name], 'function', name);
  for (const name of ['viewFiles', 'viewDocument', 'serveIntents']) assert.equal(typeof host.view[name], 'function', name);
  assert.equal(typeof host.files.workbench, 'function');
  assert.equal(typeof host.replace, 'function');
  assert.equal(typeof host.run.open, 'function');
  assert.equal(typeof host.run.runner, 'function');
}

// Each call is the message the contract names, with its arguments; each reply is taken as the value.
{
  const bytes = enc.encode('hello');
  const replies = {
    'workspace.stat': { type: 1, size: 5, mtime: 7, ctime: 3 },
    'workspace.readDirectory': [['App.lex.tex', 1], ['src', 2]],
    'workspace.readFile': bytes,
    'workspace.label': 'blake3:' + 'c'.repeat(64),
    'storage.readFile': enc.encode('{}'),
    replace: { replaced: true, label: 'blake3:' + 'd'.repeat(64) },
    'run.open': { handle: 7, verdict: 'verified', address: 'blake3:' + 'e'.repeat(64), name: 'Counter' },
    'run.dispatch': enc.encode('3'),
  };
  const port = fakePort((message) => ({ id: message.id, ok: true, value: replies[message.call] ?? null }));
  const host = hostOverPort(port, connectMessage);
  const last = () => { const { call, args } = port.sent.at(-1); return { call, args }; };
  const w = host.space.workspace;
  // run.open's view, { entry, files } with files a Map of path to bytes or text, is rendered here.
  replies['run.open'] = { ...replies['run.open'], view: { entry: 'index.html', files: new Map([['index.html', '<p>text</p>'], ['app.js', enc.encode('export {}')]]) } };
  const shown = viewFiles((await host.run.open(Uint8Array.of(1))).view);
  assert.deepEqual(shown, { entry: 'index.html', files: { 'index.html': '<p>text</p>', 'app.js': 'export {}' } });
  delete replies['run.open'].view;
  port.sent.length = 0;
  assert.deepEqual(await w.stat('/App.lex.tex'), replies['workspace.stat']);
  assert.deepEqual(last(), { call: 'workspace.stat', args: ['/App.lex.tex'] });
  assert.deepEqual(await w.readDirectory('/'), [{ name: 'App.lex.tex', dir: false }, { name: 'src', dir: true }]);
  assert.deepEqual(last(), { call: 'workspace.readDirectory', args: ['/'] });
  assert.equal(dec.decode(await w.readFile('/App.lex.tex')), 'hello');
  assert.deepEqual(last(), { call: 'workspace.readFile', args: ['/App.lex.tex'] });
  assert.equal(await w.writeFile('a.txt', bytes), null);
  assert.deepEqual(last(), { call: 'workspace.writeFile', args: ['a.txt', bytes, { create: true, overwrite: true }] });
  await w.writeFiles({ 'a.txt': bytes, 'src/b.txt': bytes });
  assert.deepEqual(last(), { call: 'workspace.writeFiles', args: [[['a.txt', bytes], ['src/b.txt', bytes]]] });
  await w.writeFiles(new Map([['c.txt', bytes]]));
  assert.deepEqual(last(), { call: 'workspace.writeFiles', args: [[['c.txt', bytes]]] });
  await w.createDirectory('src');
  assert.deepEqual(last(), { call: 'workspace.createDirectory', args: ['src'] });
  await w.delete('src', { recursive: true });
  assert.deepEqual(last(), { call: 'workspace.delete', args: ['src', { recursive: true }] });
  await w.rename('a.txt', 'b.txt');
  assert.deepEqual(last(), { call: 'workspace.rename', args: ['a.txt', 'b.txt', { overwrite: false }] });
  assert.equal(await w.label(), replies['workspace.label']);
  assert.deepEqual(last(), { call: 'workspace.label', args: [] });
  assert.equal(dec.decode(await host.space.storage.readFile('/prism-ide/project.json')), '{}');
  assert.deepEqual(last(), { call: 'storage.readFile', args: ['/prism-ide/project.json'] });
  await host.space.storage.writeFile('/prism-ide/project.json', bytes);
  assert.deepEqual(last(), { call: 'storage.writeFile', args: ['/prism-ide/project.json', bytes] });
  const holo = Uint8Array.of(1, 2, 3);
  assert.deepEqual(await host.replace(holo), replies.replace);
  assert.deepEqual(last(), { call: 'replace', args: [holo] });
  // run.runner(opened) is run.dispatch(handle, request bytes); the answer's bytes come back as text, as Holospace's runner says them.
  const opened = await host.run.open(holo);
  assert.deepEqual(last(), { call: 'run.open', args: [holo] });
  const runner = host.run.runner(opened);
  assert.deepEqual(await runner.step('inc'), ['3']);
  assert.deepEqual(last(), { call: 'run.dispatch', args: [7, enc.encode('inc')] });
  await runner.step('hex:00ff');
  assert.deepEqual(last().args[1], Uint8Array.of(0, 255));
  // A new runner closes the handle that ran before; a handle opened only to be judged is closed too.
  replies['run.open'] = { handle: 8, verdict: 'verified', name: 'Counter' };
  await host.run.open(holo);
  replies['run.open'] = { handle: 9, verdict: 'verified', name: 'Counter' };
  const nine = await host.run.open(holo);
  host.run.runner(nine);
  await tick();
  assert.deepEqual(port.sent.filter((m) => m.call === 'run.close').map((m) => m.args).sort(), [[7], [8]]);
  assert.throws(() => host.run.runner({ handle: 10, verdict: 'refused' }), { code: 'shell.not-verified' });
  // The app the holospace itself runs is handle 0: it is asked like any other, and a runner made for it closes the rest.
  replies['run.open'] = { handle: 0, live: true, verdict: 'verified', name: 'Counter' };
  const running = await host.run.open(holo);
  assert.equal(running.live, true);
  const liveRunner = host.run.runner(running);
  assert.deepEqual(await liveRunner.step('inc'), ['3']);
  assert.deepEqual(last(), { call: 'run.dispatch', args: [0, enc.encode('inc')] });
  await tick();
  assert.ok(port.sent.some((m) => m.call === 'run.close' && m.args[0] === 9), 'the copy that ran before is closed');
  // The holospace's shell in this page's terminal: what it writes is drawn, the prompt sent before the answer included;
  // what is typed and the panel's size are sent; another terminal's words are not drawn here.
  replies['terminal.open'] = { id: 4, name: 'holospace' };
  const drawn = [];
  let ended = 0;
  const opening = host.terminal.open({ cols: 90, rows: 20, write: (text) => drawn.push(text), ended: () => { ended += 1; } });
  port.emit({ event: 'terminal', value: { id: 4, text: '/$ ' } });
  const term = await opening;
  assert.deepEqual(port.sent.find((m) => m.call === 'terminal.open').args, [90, 20]);
  assert.deepEqual([term.id, term.name, drawn], [4, 'holospace', ['/$ ']]);
  port.emit({ event: 'terminal', value: { id: 5, text: 'another' } });
  port.emit({ event: 'terminal', value: { id: 4, text: 'ls' } });
  assert.deepEqual(drawn, ['/$ ', 'ls']);
  await term.input('ls' + String.fromCharCode(13));
  assert.deepEqual(last(), { call: 'terminal.input', args: [4, 'ls' + String.fromCharCode(13)] });
  await term.resize(100, 30);
  assert.deepEqual(last(), { call: 'terminal.resize', args: [4, 100, 30] });
  port.emit({ event: 'terminal', value: { id: 4, text: null } });
  port.emit({ event: 'terminal', value: { id: 4, text: 'late' } });
  assert.deepEqual([ended, drawn.length], [1, 2], 'an ended shell draws nothing more');
  // Requests are told apart by id.
  assert.equal(new Set(port.sent.map((m) => m.id)).size, port.sent.length);
}

// An error reply is an error with the holospace's code and message, on the call that made it; the workbench names it
// as VS Code does.
{
  const port = fakePort((message) => ({ id: message.id, ok: false, error: { code: message.call === 'workspace.stat' ? 'fs.absent' : 'host.gate.deny', message: 'refused by the boundary' } }));
  const host = hostOverPort(port, connectMessage);
  await assert.rejects(host.space.storage.readFile('/elsewhere'), (error) => error instanceof Error && error.code === 'host.gate.deny' && error.message === 'refused by the boundary');
  await assert.rejects(host.replace(Uint8Array.of(1)), { code: 'host.gate.deny' });
  const bench = host.files.workbench(host.space.workspace);
  await assert.rejects(bench.stat({ path: '/workspace/App.lex.tex' }), { name: 'EntryNotFound (FileSystemError)', code: 'EntryNotFound' });
  await assert.rejects(bench.readFile({ path: '/workspace/App.lex.tex' }), { name: 'NoPermissions (FileSystemError)' });
  await assert.rejects(bench.stat({ path: '/elsewhere/x' }), { name: 'EntryNotFound (FileSystemError)' }, 'outside the root is not found, and nothing is asked');
  assert.ok(port.sent.every((m) => m.args[0] !== '/elsewhere/x' && m.args[0] !== 'elsewhere/x'));
}

// The workbench provider over the channel: stat and readdir in the workbench's numbers, change events for its own
// writes, a change made behind it found by the watch, and read-only while another tab holds the store.
{
  const files = new Map([['App.lex.tex', enc.encode('model')], ['src/a.txt', enc.encode('a')]]);
  let label = 1;
  const dirsOf = () => new Set([...files.keys()].flatMap((path) => path.split('/').slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join('/'))));
  const answer = (message) => {
    const [path] = message.args;
    const at = typeof path === 'string' ? path.replace(/^\/+|\/+$/g, '') : path;
    const ok = (value) => ({ id: message.id, ok: true, value });
    const no = (code) => ({ id: message.id, ok: false, error: { code, message: code } });
    switch (message.call) {
      case 'workspace.stat': return files.has(at) ? ok({ type: 1, size: files.get(at).length, mtime: 1, ctime: 1 }) : at === '' || dirsOf().has(at) ? ok({ type: 2, size: 0, mtime: 1, ctime: 1 }) : no('fs.absent');
      case 'workspace.readDirectory': {
        const prefix = at === '' ? '' : at + '/';
        const names = new Map();
        for (const p of [...files.keys(), ...dirsOf()]) if (p.startsWith(prefix) && !p.slice(prefix.length).includes('/')) names.set(p.slice(prefix.length), files.has(p) ? 1 : 2);
        return ok([...names]);
      }
      case 'workspace.readFile': return files.has(at) ? ok(files.get(at)) : no('fs.absent');
      case 'workspace.writeFile': files.set(at, message.args[1]); label += 1; return ok(null);
      case 'workspace.label': return ok('blake3:' + String(label).padStart(64, '0'));
      default: return no('ide.refused');
    }
  };
  const port = fakePort(answer);
  const host = hostOverPort(port, { ...connectMessage, store: { writable: false } });
  const timer = { set: () => 1, clear: () => {} };
  const bench = host.files.workbench(host.space.workspace, { digest: (bytes) => dec.decode(bytes), timer });
  const uri = (path) => ({ scheme: 'file', path });
  assert.deepEqual(await bench.readdir(uri('/workspace')), [['App.lex.tex', FileType.File], ['src', FileType.Directory]]);
  const stat = await bench.stat(uri('/workspace/App.lex.tex'));
  assert.equal(stat.type, FileType.File);
  assert.equal(stat.size, 5);
  assert.equal(stat.permissions, 1, 'read-only while another tab holds the store');
  assert.equal(bench.capabilities & 2048, 2048);
  const events = [];
  bench.onDidChangeFile((changes) => events.push(...changes.map((c) => [c.type, c.resource.path])));
  // The lock passes to this tab: the store's event, and the files the workbench asked about are announced.
  let capabilityTold = 0;
  bench.onDidChangeCapabilities(() => { capabilityTold += 1; });
  port.emit({ event: 'writable', value: true });
  assert.equal(host.store.writable, true);
  assert.equal(capabilityTold, 1);
  assert.equal(bench.capabilities & 2048, 0);
  assert.deepEqual(events, [[FileChangeType.UPDATED, '/workspace/App.lex.tex']]);
  events.length = 0;
  await bench.writeFile(uri('/workspace/new.txt'), enc.encode('n'), { create: true, overwrite: true });
  assert.deepEqual(events, [[FileChangeType.ADDED, '/workspace/new.txt']]);
  assert.deepEqual(port.sent.find((m) => m.call === 'workspace.writeFile').args, ['new.txt', enc.encode('n'), { create: true, overwrite: true }]);
  events.length = 0;
  // Watching: the first look is the baseline; a change made behind the workbench is announced; an unmoved label asks nothing more.
  const watching = bench.watch(uri('/workspace'));
  await bench.poll();
  files.set('src/a.txt', enc.encode('changed'));
  files.set('src/b.txt', enc.encode('b'));
  files.delete('new.txt');
  label += 1;
  await bench.poll();
  assert.deepEqual(events, [[FileChangeType.DELETED, '/workspace/new.txt'], [FileChangeType.UPDATED, '/workspace/src/a.txt'], [FileChangeType.ADDED, '/workspace/src/b.txt']].sort((a, b) => (a[1] < b[1] ? -1 : 1)));
  const asked = port.sent.length;
  await bench.poll();
  assert.deepEqual(port.sent.slice(asked).map((m) => m.call), ['workspace.label'], 'an unmoved label is all that is asked');
  // The holospace wrote a file from the project's disk: told so, the workbench compares at once, with no tick of its own.
  events.length = 0;
  files.set('src/a.txt', enc.encode('from disk'));
  label += 1;
  port.emit({ event: 'changed', value: ['src/a.txt'] });
  await new Promise((done) => setTimeout(done, 50));
  assert.deepEqual(events, [[FileChangeType.UPDATED, '/workspace/src/a.txt']], 'the change is announced once');
  watching.dispose();
}

// A View is rendered here: its files as text and images, one document under Holospace's policy, and its intents
// answered through the app.
{
  const view = { entry: 'index.html', files: new Map([['index.html', enc.encode('<html><head></head><body><img src="./logo.png"><script type="module" src="./app.js"></script></body></html>')], ['app.js', enc.encode('import { x } from "./prism.js"; fetch("_hologram/intent", { method: "POST" });')], ['prism.js', enc.encode('export const x = 1;')], ['logo.png', Uint8Array.of(137, 80, 78, 71)]]) };
  const files = viewFiles(view);
  assert.equal(files.entry, 'index.html');
  assert.match(files.files['logo.png'].image, /^data:image\/png;base64,/);
  assert.equal(viewFiles(null), null);
  assert.deepEqual(Object.keys(viewFiles({ entry: 'index.html', files: { 'index.html': enc.encode('<p>x</p>') } }).files), ['index.html'], 'files as an object of bytes are taken too');
  const doc = viewDocument(files);
  assert.ok(doc.includes(`content="${VIEW_POLICY}"`));
  assert.ok(doc.indexOf('Content-Security-Policy') < doc.indexOf('<body>'), 'the policy is in the head, first');
  assert.match(doc, /<img src="data:image\/png;base64,/);
  assert.match(doc, /import \{ x \} from "data:text\/javascript;base64,/);
  assert.doesNotMatch(doc, /src="\.\/app\.js"/);
  assert.throws(() => viewDocument({ entry: 'missing.html', files: {} }), { code: 'view.entry' });
  const scope = { listeners: new Set(), addEventListener(type, l) { this.listeners.add(l); }, removeEventListener(type, l) { this.listeners.delete(l); } };
  const told = [];
  const frame = { contentWindow: { postMessage: (m) => told.push(m) }, ownerDocument: { defaultView: scope } };
  const stop = serveIntents(frame, async (payload) => `answer to ${payload}`);
  for (const l of scope.listeners) await l({ source: frame.contentWindow, data: { holospaceIntent: 1, body: JSON.stringify({ version: 1, name: 'application.invoke', payload: 'inc' }) } });
  for (const l of scope.listeners) await l({ source: frame.contentWindow, data: { holospaceIntent: 2, body: '{"version":2}' } });
  for (const l of scope.listeners) await l({ source: { other: true }, data: { holospaceIntent: 3, body: '' } });
  assert.deepEqual(told, [{ holospaceIntent: 1, ok: true, output: 'answer to inc' }, { holospaceIntent: 2, ok: false, error: 'intent envelope' }]);
  stop();
  assert.equal(scope.listeners.size, 0);
}

// The text form of requests and answers is Holospace's runner's.
{
  assert.equal(asText(enc.encode('ok')), 'ok');
  assert.equal(asText(Uint8Array.of(0, 1)), 'hex:0001');
  assert.equal(asText(Uint8Array.of(0xff)), 'hex:ff');
  assert.deepEqual(asBytes('hex:0aff'), Uint8Array.of(10, 255));
  assert.deepEqual(asBytes('hi'), enc.encode('hi'));
}

// Drawn: one statement to the parent, with the protocol and nothing else; a window with no parent to tell says nothing.
{
  const { win, parent } = frameWindow();
  assert.equal(sayDrawn(win), true);
  assert.deepEqual(parent.said, [{ message: { holospaceIde: 'drawn', protocol: PROTOCOL }, target: '*' }]);
  assert.equal(sayDrawn({ parent: { postMessage() { throw new Error('gone'); } } }), false);
}

console.log('host-channel: the handshake is hello then connect from the parent; each call is its holospace-ide/1 message; a refusal is an error with its code; the workbench and Views are made in the IDE');
