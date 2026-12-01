// The Holospace Agent in Prism IDE: the loading contract of Holospace's shell/ide-extension (its README), met here.
//
//   1. Load it as a built-in web extension, each file admitted by its BLAKE3 label (tools/holospace-agent-pins.json),
//      and show its view container in the secondary side bar.            -> admitAgent, and holospace-agent-load.js
//   2. One command, holospace.call(call, args), answered over holospace-ide/1. -> guardCommands
//   3. That command for this extension only.                              -> guardCommands, agentHost
//   4. The holospace's { event: "ai", value } run as the extension's holospace.event. -> holospace-agent-load.js
//
// Who calls. An extension asks for a command with vscode.commands.executeCommand, which reaches the page as
// MainThreadCommands.$executeCommand on its extension host's own RPC protocol, and the call names no extension. So
// the agent runs alone in an extension host of its own (extensions.experimental.affinity), and a caller is told
// apart by the host its call arrived on: holospace.call is answered only on the protocol of the host the extension
// service placed the agent in, and only while that host holds no other extension. Both are read from the page's own
// extension service, never from what a worker says of itself.
//
// holospace.call is never put in the workbench's command registry, so no path but that one reaches it (a command link
// in another extension's markdown, a keybinding, the palette). And no other host may register or run a command named
// holospace.*: one that registered holospace.event would be sent the agent's progress, and one that ran the agent's
// own commands (Keep, Undo) would act as the person through it. A command the agent contributes still runs from the
// person's keys and menus, which do not cross an extension host.
//
// This module holds no part of the workbench, so its rules are tested in Node (tools/holospace-agent-test.mjs).

export const AGENT_ID = 'hologram-technologies.holospace-agent';
/** The view container the manifest contributes, as the workbench names it, and its one view. */
export const AGENT_CONTAINER = 'workbench.view.extension.holospace-agent';
export const AGENT_VIEW = 'holospace.agent';
export const CALL = 'holospace.call';
export const EVENT = 'holospace.event';
/** Commands under this name are the agent's: no other extension host may register or run one. */
export const RESERVED = 'holospace.';

const fail = (code, message) => Object.assign(new Error(message), { code });
/**
 * An error as it is to reach the extension. The extension host's RPC carries an error's name, message and stack and
 * nothing else, so the holospace's code (ide.refused, hunk.refused, ...) is carried as its name too.
 */
export const typed = (error) => {
  const code = String(error?.code ?? 'ide.failed');
  return Object.assign(new Error(String(error?.message ?? error)), { name: code, code });
};
const TYPES = { js: 'text/javascript', json: 'application/json', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', html: 'text/html' };
/** The type a file is served as, by its ending. */
export const typeOf = (path) => TYPES[(/\.([a-z0-9]+)$/i.exec(path)?.[1] ?? '').toLowerCase()] ?? 'application/octet-stream';
/** A file as a data: address that holds its bytes, typed by its ending. */
export function dataUrl(path, bytes) {
  let text = '';
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return `data:${typeOf(path)};base64,${btoa(text)}`;
}

/**
 * The extension's files, each taken only when its bytes derive to the label `pins` names for it.
 * `base` is where they are published (edit/holospace-agent/), `kappa(bytes)` prism-code's BLAKE3 label.
 * Resolves with { manifest, files: Map(path -> bytes) }; rejects with agent.label, agent.fetch or agent.manifest.
 */
export async function admitAgent({ pins, base, fetch = globalThis.fetch, kappa }) {
  if (pins?.schema !== 'prism-ide/holospace-agent-pins/1' || !Array.isArray(pins.files) || pins.files.length === 0) throw fail('agent.pins', 'no Holospace Agent is pinned');
  const files = new Map(await Promise.all(pins.files.map(async (pin) => {
    let response;
    try { response = await fetch(new URL(pin.path, base).href); } catch (error) { throw fail('agent.fetch', `${pin.path}: ${error?.message ?? error}`); }
    if (!response.ok) throw fail('agent.fetch', `${pin.path}: HTTP ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    const got = kappa(bytes);
    if (got !== pin.kappa || bytes.length !== pin.bytes) throw fail('agent.label', `${pin.path} is ${got}, ${bytes.length} bytes, not the pinned ${pin.kappa}, ${pin.bytes} bytes`);
    return [pin.path, bytes];
  })));
  let manifest;
  try { manifest = JSON.parse(new TextDecoder().decode(files.get('package.json'))); } catch { throw fail('agent.manifest', 'the pinned package.json is not a manifest'); }
  if (`${manifest?.publisher}.${manifest?.name}`.toLowerCase() !== AGENT_ID || pins.id !== AGENT_ID) throw fail('agent.manifest', `the pinned extension is ${manifest?.publisher}.${manifest?.name}, not ${AGENT_ID}`);
  if (typeof manifest.browser !== 'string' || !files.has(manifest.browser.replace(/^\.\//, ''))) throw fail('agent.manifest', 'the pinned manifest names no browser entry among the pinned files');
  return { manifest, files };
}

/**
 * Whether `protocol` (an RPCProtocol) is the one of the extension host that holds the agent and nothing else, as the
 * page's extension service (`service`) placed it. Anything it cannot read is a no: a library that moved these
 * internals refuses every call rather than guess.
 */
export function agentHost(protocol, service, id = AGENT_ID) {
  try {
    const locations = service?._runningLocations;
    const where = locations?.getRunningLocation(id);
    if (!where) return false;
    const manager = service._extensionHostManagers?.getByRunningLocation(where);
    const own = manager?._rpcProtocol ?? manager?._actual?._rpcProtocol ?? null;
    if (own === null || own !== protocol) return false;
    // Every extension placed there that runs code: a theme or grammar with none can call nothing.
    const there = locations.filterByRunningLocation(service.extensions ?? [], where).filter((extension) => extension?.browser || extension?.main);
    return there.length === 1 && String(there[0]?.identifier?.value ?? '').toLowerCase() === id;
  } catch { return false; }
}

/**
 * Put the guard in front of every extension host's MainThreadCommands, as each host is started. `RPCProtocol` is
 * the library's class; `call(name, args)` sends one call over holospace-ide/1. `isAgent(protocol, commands)` says
 * whether a host is the agent's (agentHost, with the extension service the commands object holds). `seen` counts
 * what was answered and refused. Returns the remover.
 */
export function guardCommands({ RPCProtocol, call, isAgent = (protocol, commands) => agentHost(protocol, commands?._extensionService), seen = { answered: 0, refused: 0, dropped: 0, last: null } }) {
  const set = RPCProtocol.prototype.set;
  RPCProtocol.prototype.set = function (identifier, instance) {
    if ((identifier?.sid ?? String(identifier)) === 'MainThreadCommands' && instance && typeof instance.$executeCommand === 'function') guard(this, instance);
    return set.call(this, identifier, instance);
  };
  function guard(protocol, commands) {
    const execute = commands.$executeCommand;
    const register = commands.$registerCommand;
    commands.$executeCommand = async function (id, args, retry) {
      if (typeof id !== 'string' || !id.startsWith(RESERVED)) return execute.call(commands, id, args, retry);
      if (!isAgent(protocol, commands)) {
        seen.refused++;
        seen.last = { id, refused: true };
        throw typed(fail('ide.refused', `${id} is offered to ${AGENT_ID} only, and this call came from another extension host`));
      }
      if (id !== CALL) return execute.call(commands, id, args, retry);
      // The arguments as the extension gave them: executeCommand("holospace.call", name, [args]).
      const list = Array.isArray(args) ? args : Array.isArray(args?.value) ? args.value : [];
      const [name, callArgs = []] = list;
      if (typeof name !== 'string' || !name.startsWith('ai.')) { seen.refused++; seen.last = { id, call: name, refused: true }; throw typed(fail('ide.refused', `holospace.call carries the agent's ai.* calls, not ${JSON.stringify(name)}`)); }
      seen.answered++;
      seen.last = { id, call: name };
      try { return await call(name, Array.isArray(callArgs) ? callArgs : [callArgs]); } catch (error) { throw typed(error); }
    };
    commands.$registerCommand = function (id) {
      // A registration the worker does not wait on: one that is not this host's to make is dropped, not thrown.
      if (typeof id === 'string' && id.startsWith(RESERVED) && !isAgent(protocol, commands)) { seen.dropped++; return undefined; }
      return register.call(commands, id);
    };
  }
  return () => { RPCProtocol.prototype.set = set; };
}
