// The Holospace Agent put into the workbench (the rules are holospace-agent.mjs). Imported by model-editor.js only
// when a holospace has connected over holospace-ide/1, so a page with no holospace loads none of this.
//
//   prepare(host)  before the workbench starts: the guard in front of every extension host's commands, and the
//                  extension's files fetched and admitted by label (started, not waited on)
//   register()     before the workbench starts, once admitted: the extension, built in, each file served as the
//                  bytes that were admitted
//   place()        once the workbench is open: its view container moved to the secondary side bar and shown, and
//                  the holospace's progress events run as the extension's holospace.event
//
// The workbench's own pieces are handed in by the page (`lib`), not imported here: an import of them from this chunk
// would make the bundler split the page's one chunk to share them, and every page would load more, holospace or not.
import PINS from '../tools/holospace-agent-pins.json';
import { AGENT_CONTAINER, CALL, EVENT, admitAgent, dataUrl, guardCommands } from './holospace-agent.mjs';

const AUXILIARY_BAR = 2; // ViewContainerLocation.AuxiliaryBar: the secondary side bar

/**
 * `host` is the connected holospace (host-channel.mjs); `base` where the extension's files are published; `kappa`
 * resolves to prism-code's BLAKE3 label; `lib` the workbench's pieces named below. Gives the agent's state, which
 * the page shows as window.prismModel.agent.
 */
export function prepare({ host, base, kappa, lib }) {
  const { RPCProtocol, CommandsRegistry, registerExtension, ExtensionHostKind, getService, ICommandService, IViewDescriptorService, IPaneCompositePartService } = lib;
  const state = { pinned: { commit: PINS.commit, version: PINS.version, files: PINS.files.length }, admitted: false, registered: false, placed: null, calls: { answered: 0, refused: 0, dropped: 0, last: null }, events: 0, error: null };
  guardCommands({ RPCProtocol, call: (name, args) => host.channel.call(name, ...args), seen: state.calls });
  const admitted = (async () => admitAgent({ pins: PINS, base, kappa: await kappa(), fetch: (url) => fetch(url) }))();
  admitted.then(() => { state.admitted = true; }, (error) => { state.error = { code: String(error?.code ?? ''), message: String(error?.message ?? error) }; });

  /** Register the extension, if its files were admitted within `wait` ms. Resolves with whether it was. */
  async function register({ wait = 3000 } = {}) {
    const late = new Promise((resolve) => setTimeout(() => resolve(null), wait));
    const got = await Promise.race([admitted.catch(() => null), late]);
    if (got === null) { state.error ??= { code: 'agent.late', message: `the agent's files were not admitted within ${wait} ms` }; return false; }
    const { manifest, files } = got;
    const extension = registerExtension(manifest, ExtensionHostKind.LocalWebWorker, { system: true });
    // Each file as a data: address holding the admitted bytes themselves: the extension host's worker, which reads
    // them, cannot fetch this page's blob: addresses, and a fetch of the published path could be answered otherwise.
    for (const [path, bytes] of files) extension.registerFileUrl('./' + path, dataUrl(path, bytes));
    state.registered = true;
    return true;
  }

  /** Once the workbench is open: the agent in the secondary side bar, shown; the holospace's progress forwarded. */
  async function place({ timeout = 10000 } = {}) {
    if (!state.registered) return state;
    const commands = await getService(ICommandService);
    host.channel.on('ai', (value) => { state.events++; commands.executeCommand(EVENT, value).catch(() => {}); });
    const views = await getService(IViewDescriptorService);
    const container = views.getViewContainerById(AGENT_CONTAINER) ?? await new Promise((resolve) => {
      const stop = setTimeout(() => { listening.dispose(); resolve(null); }, timeout);
      const listening = views.onDidChangeViewContainers(() => {
        const found = views.getViewContainerById(AGENT_CONTAINER);
        if (found) { clearTimeout(stop); listening.dispose(); resolve(found); }
      });
    });
    if (!container) { state.error ??= { code: 'agent.container', message: `the workbench has no ${AGENT_CONTAINER}` }; return state; }
    if (views.getViewContainerLocation(container) !== AUXILIARY_BAR) views.moveViewContainerToLocation(container, AUXILIARY_BAR, undefined, 'prism.holospaceAgent');
    await (await getService(IPaneCompositePartService)).openPaneComposite(container.id, AUXILIARY_BAR, false);
    state.placed = views.getViewContainerLocation(container) === AUXILIARY_BAR ? 'secondary side bar' : String(views.getViewContainerLocation(container));
    return state;
  }

  /**
   * A self-check: another extension, in another host, asks for holospace.call('ai.review', [{}]) and reports what it
   * got. The guard is right when it is refused. Its outcome is resolved; the extension stays registered.
   */
  function probe({ timeout = 15000 } = {}) {
    return new Promise((resolve, reject) => {
      const stop = setTimeout(() => { reported.dispose(); reject(new Error('the probe extension did not report')); }, timeout);
      const reported = CommandsRegistry.registerCommand('prism.holospaceProbe.report', (_accessor, json) => { clearTimeout(stop); reported.dispose(); resolve(JSON.parse(json)); });
      const code = `exports.activate = async () => { const vscode = require('vscode'); let out; try { out = { ok: true, value: await vscode.commands.executeCommand(${JSON.stringify(CALL)}, 'ai.review', [{}]) }; } catch (error) { out = { ok: false, name: error && error.name || null, message: String(error && error.message) }; } await vscode.commands.executeCommand('prism.holospaceProbe.report', JSON.stringify(out)); };`;
      const extension = registerExtension({ name: 'holospace-probe', publisher: 'prism', version: '1.0.0', engines: { vscode: '*' }, browser: './probe.js', activationEvents: ['*'] }, ExtensionHostKind.LocalWebWorker);
      extension.registerFileUrl('./probe.js', dataUrl('probe.js', new TextEncoder().encode(code)));
    });
  }

  return { state, register, place, probe };
}
