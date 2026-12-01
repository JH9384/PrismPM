// The Holospace Agent's loading contract in Prism IDE (src/holospace-agent.mjs), in Node: its files admitted only by
// their pinned labels, holospace.call answered over a stubbed holospace-ide/1 channel for the agent's extension host
// only, and every holospace.* command refused to any other host. The same in the workbench, in a browser:
// tools/holospace-agent-browser-test.mjs.
// Usage: node ide/tools/holospace-agent-test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { kappa } from '../../src/blake3.mjs';
import { PROTOCOL, hostOverPort } from '../src/host-channel.mjs';
import { AGENT_ID, CALL, EVENT, admitAgent, agentHost, dataUrl, guardCommands, typeOf } from '../src/holospace-agent.mjs';

const enc = new TextEncoder();
const here = dirname(fileURLToPath(import.meta.url));

// The pins themselves: every file the extension runs with, each with a label and a size, from one full commit.
{
  const pins = JSON.parse(readFileSync(join(here, 'holospace-agent-pins.json'), 'utf8'));
  assert.equal(pins.schema, 'prism-ide/holospace-agent-pins/1');
  assert.equal(pins.id, AGENT_ID);
  assert.match(pins.commit, /^[0-9a-f]{40}$/);
  assert.ok(pins.from.includes(pins.commit), 'the files are fetched from the commit pinned, an address whose bytes do not change');
  const paths = pins.files.map((pin) => pin.path);
  for (const needed of ['package.json', 'extension.js', 'media/panel-html.js', 'media/panel.js', 'media/panel.css', 'media/agent.svg']) assert.ok(paths.includes(needed), needed);
  for (const pin of pins.files) { assert.match(pin.kappa, /^blake3:[0-9a-f]{64}$/); assert.ok(pin.bytes > 0); }
}

// Admission: each file only as the bytes its label names, the manifest the agent's own.
const manifest = { name: 'holospace-agent', publisher: 'hologram-technologies', version: '0.1.0', browser: './extension.js', contributes: { viewsContainers: { activitybar: [{ id: 'holospace-agent' }] } } };
const published = { 'package.json': enc.encode(JSON.stringify(manifest)), 'extension.js': enc.encode('exports.activate = () => {};'), 'media/panel.css': enc.encode('body {}') };
const pinsOf = (files, id = AGENT_ID) => ({ schema: 'prism-ide/holospace-agent-pins/1', id, files: Object.entries(files).map(([path, bytes]) => ({ path, kappa: kappa(bytes), bytes: bytes.length })) });
const serve = (files) => async (url) => { const path = url.slice('https://site.example/edit/holospace-agent/'.length); return path in files ? new Response(files[path].slice()) : new Response('', { status: 404 }); };
const base = 'https://site.example/edit/holospace-agent/';
{
  const got = await admitAgent({ pins: pinsOf(published), base, fetch: serve(published), kappa });
  assert.equal(got.manifest.publisher, 'hologram-technologies');
  assert.deepEqual([...got.files.keys()].sort(), ['extension.js', 'media/panel.css', 'package.json']);
  // One byte changed after pinning: nothing is admitted.
  const flipped = { ...published, 'media/panel.css': enc.encode('body {}!') };
  await assert.rejects(admitAgent({ pins: pinsOf(published), base, fetch: serve(flipped), kappa }), { code: 'agent.label' });
  // A file the site does not have: nothing is admitted.
  await assert.rejects(admitAgent({ pins: pinsOf(published), base, fetch: serve({ 'package.json': published['package.json'] }), kappa }), { code: 'agent.fetch' });
  // Another extension, however well pinned, is not the agent.
  const other = { ...published, 'package.json': enc.encode(JSON.stringify({ ...manifest, publisher: 'someone-else' })) };
  await assert.rejects(admitAgent({ pins: pinsOf(other), base, fetch: serve(other), kappa }), { code: 'agent.manifest' });
  await assert.rejects(admitAgent({ pins: { schema: 'x', files: [] }, base, fetch: serve(published), kappa }), { code: 'agent.pins' });
  assert.equal(typeOf('media/panel.js'), 'text/javascript');
  assert.equal(typeOf('media/agent.svg'), 'image/svg+xml');
  // What the worker is given is the admitted bytes themselves.
  const url = dataUrl('extension.js', published['extension.js']);
  assert.ok(url.startsWith('data:text/javascript;base64,'));
  assert.deepEqual(new Uint8Array(await (await fetch(url)).arrayBuffer()), published['extension.js']);
}

// The page's extension service as the guard reads it: where each extension runs, and each host's RPC protocol.
class RPCProtocol {
  constructor(name) { this.name = name; this.actors = new Map(); }
  set(identifier, instance) { this.actors.set(identifier.sid, instance); return instance; }
}
const location = (affinity) => ({ affinity, equals: (other) => other?.affinity === affinity });
function extensionService({ placed, protocols, lazy = false }) {
  const where = new Map(Object.entries(placed).map(([id, affinity]) => [id, location(affinity)]));
  return {
    extensions: Object.keys(placed).map((id) => ({ identifier: { value: id }, browser: id.includes('theme') ? undefined : './extension.js' })),
    _runningLocations: {
      getRunningLocation: (id) => where.get(String(id).toLowerCase()) ?? null,
      filterByRunningLocation: (extensions, at) => extensions.filter((e) => where.get(e.identifier.value)?.equals(at)),
    },
    _extensionHostManagers: { getByRunningLocation: (at) => { const protocol = protocols[at.affinity]; return lazy ? { _actual: { _rpcProtocol: protocol } } : { _rpcProtocol: protocol }; } },
  };
}
{
  const hosts = [new RPCProtocol('host 0'), new RPCProtocol('host 1')];
  const alone = extensionService({ placed: { [AGENT_ID]: 1, 'someone.else': 0, 'prism.hologram-theme': 1 }, protocols: hosts });
  assert.equal(agentHost(hosts[1], alone), true, 'the agent alone in its host (a theme there runs no code)');
  assert.equal(agentHost(hosts[0], alone), false, 'another host');
  assert.equal(agentHost(hosts[1], extensionService({ placed: { [AGENT_ID]: 1 }, protocols: hosts, lazy: true })), true, 'a host made lazily');
  assert.equal(agentHost(hosts[1], extensionService({ placed: { [AGENT_ID]: 1, 'someone.else': 1 }, protocols: hosts })), false, 'a host the agent shares with code of another');
  assert.equal(agentHost(hosts[1], extensionService({ placed: { 'someone.else': 1 }, protocols: hosts })), false, 'no agent placed');
  assert.equal(agentHost(hosts[1], {}), false, 'a service whose internals moved: refused, not guessed');
  assert.equal(agentHost(hosts[1], null), false);
}

// The guard over a real MessageChannel, with a stubbed holospace at its other end that answers as ide-bridge.mjs does.
const channel = new MessageChannel();
const asked = [];
channel.port2.onmessage = ({ data }) => {
  if (data?.call === undefined) return;
  asked.push(data);
  if (data.call === 'ai.review') channel.port2.postMessage({ id: data.id, ok: true, value: [{ path: 'src/App.lex.tex', hunks: [{ id: 'h1', from: 3, to: 4, removed: ['old'], added: ['new'] }], added: 1, removed: 1 }] });
  else channel.port2.postMessage({ id: data.id, ok: false, error: { code: 'hunk.refused', message: 'only the person keeps or undoes a hunk' } });
};
const host = hostOverPort(channel.port1, { holospaceIde: 'connect', protocol: PROTOCOL, space: { id: 'holospace:test' }, app: {}, store: { writable: true } });
assert.equal(typeof host.channel.on, 'function', 'the channel offers its events, for the agent\'s progress');

class MainThreadCommands {
  constructor(service) { this._extensionService = service; this.ran = []; this.registered = []; }
  async $executeCommand(id, args) { this.ran.push([id, args]); return `ran ${id}`; }
  $registerCommand(id) { this.registered.push(id); }
}
{
  const hosts = [new RPCProtocol('host 0'), new RPCProtocol('host 1')];
  const service = extensionService({ placed: { [AGENT_ID]: 1, 'someone.else': 0 }, protocols: hosts });
  const seen = { answered: 0, refused: 0, dropped: 0, last: null };
  const remove = guardCommands({ RPCProtocol, call: (name, args) => host.channel.call(name, ...args), seen });
  const other = hosts[0].set({ sid: 'MainThreadCommands' }, new MainThreadCommands(service));
  const mine = hosts[1].set({ sid: 'MainThreadCommands' }, new MainThreadCommands(service));
  // Another API object on the same protocol is left as it is.
  const documents = { $tryOpenDocument: () => 'opened' };
  hosts[0].set({ sid: 'MainThreadDocuments' }, documents);
  assert.equal(documents.$tryOpenDocument(), 'opened');

  // The agent's call, exactly as extension.js makes it: executeCommand("holospace.call", "ai.review", [{}]).
  const review = await mine.$executeCommand(CALL, [`ai.review`, [{}]], true);
  assert.deepEqual(review, [{ path: 'src/App.lex.tex', hunks: [{ id: 'h1', from: 3, to: 4, removed: ['old'], added: ['new'] }], added: 1, removed: 1 }]);
  assert.deepEqual(asked.at(-1), { id: asked.at(-1).id, call: 'ai.review', args: [{}] }, 'one holospace-ide/1 message: the call and its arguments, nothing more');
  // Arguments the host's RPC wrapped for their buffers are taken the same.
  assert.ok(Array.isArray(await mine.$executeCommand(CALL, { value: ['ai.review', [{}]] }, false)));
  // The holospace's refusal comes back as the error it typed.
  await assert.rejects(mine.$executeCommand(CALL, ['ai.hunk', [{ path: 'a', id: 'h1', action: 'accept' }]], true), { code: 'hunk.refused', name: 'hunk.refused', message: 'only the person keeps or undoes a hunk' });
  // Only the agent's ai.* calls cross; a workspace call is not the agent's to make through it.
  await assert.rejects(mine.$executeCommand(CALL, ['workspace.delete', ['']], true), { code: 'ide.refused' });
  assert.equal(asked.filter((m) => m.call === 'workspace.delete').length, 0);
  // holospace.call is never in the command registry: it was answered here, not passed on.
  assert.equal(mine.ran.length, 0);

  // Another extension host: the same call is refused before anything is sent.
  const before = asked.length;
  await assert.rejects(other.$executeCommand(CALL, ['ai.review', [{}]], true), { code: 'ide.refused', name: 'ide.refused', message: /offered to hologram-technologies\.holospace-agent only/ });
  assert.equal(asked.length, before, 'nothing reached the holospace');
  // And so is any of the agent's own commands, which would act as the person through it.
  await assert.rejects(other.$executeCommand('holospace.keepFile', [], true), { code: 'ide.refused' });
  assert.equal(other.ran.length, 0);
  // Its other commands are its own business.
  assert.equal(await other.$executeCommand('editor.action.formatDocument', [], true), 'ran editor.action.formatDocument');
  // It may not register a holospace.* command (it would be sent the agent's progress); the agent may.
  other.$registerCommand(EVENT);
  other.$registerCommand('someone.hello');
  mine.$registerCommand(EVENT);
  assert.deepEqual(other.registered, ['someone.hello']);
  assert.deepEqual(mine.registered, [EVENT]);
  // The agent's own commands other than holospace.call run as they would.
  assert.equal(await mine.$executeCommand('holospace.agent.focus', [], true), 'ran holospace.agent.focus');
  assert.deepEqual({ answered: seen.answered, refused: seen.refused, dropped: seen.dropped }, { answered: 3, refused: 3, dropped: 1 });

  // A host that comes to hold another extension's code beside the agent is refused too.
  const shared = extensionService({ placed: { [AGENT_ID]: 1, 'someone.else': 1 }, protocols: hosts });
  const crowded = new RPCProtocol('host 1 again');
  hosts[1] = crowded;
  const theirs = crowded.set({ sid: 'MainThreadCommands' }, new MainThreadCommands(shared));
  await assert.rejects(theirs.$executeCommand(CALL, ['ai.review', [{}]], true), { code: 'ide.refused' });
  remove();
  assert.equal(new RPCProtocol('after').set({ sid: 'MainThreadCommands' }, new MainThreadCommands(service)).$executeCommand, MainThreadCommands.prototype.$executeCommand, 'removed: the class is as it was');
}

// Progress events reach whoever listens on the channel.
{
  const got = [];
  host.channel.on('ai', (value) => got.push(value));
  channel.port2.postMessage({ event: 'ai', value: { stream: 7, kind: 'text', text: 'hel' } });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(got, [{ stream: 7, kind: 'text', text: 'hel' }]);
}
channel.port1.close();
console.log('holospace-agent: each file admitted by its label; holospace.call(\'ai.review\', [{}]) round-trips over holospace-ide/1 for the agent\'s host; another host\'s call and its holospace.* registrations are refused');
