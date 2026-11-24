/**
 * The `edit` verb (DK-53): run the app and change it where it is, on screen or in its files.
 *
 *   edit [<dir>] [--port <n>] [--no-open] [--project <dir>]
 *
 * The model is built first when what is built is not the build of the model on disk, as `run` does; the page is
 * then served from view/ as it is on disk, and every change is kept as a version and sealed into the holo a build
 * of it writes. Exit codes: 0 stopped with Ctrl-C, 1 the model did not build, 2 refused (no page, port in use),
 * 64 usage.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { PrismCodeError, PrismError } from './errors.mjs';
import { readSession, sourceDigest } from './journey/project.mjs';
import { lexleanProjectDir } from './tiers.mjs';

export const EDIT_USAGE = `Usage: edit [<dir>] [--port <n>] [--no-open] [--project <dir>]

  <dir>             the project; default the current directory
  --port <n>        the editor's port; default 4110, the app's page is served on the next one. A port in use is an
                    error, not a move
  --no-open         do not open the editor in a browser
  --project <dir>   the LexLean project, when the folder holds more than one
`;

// A wrong argument: runEdit prints it with the usage and exits 64. It is never raised past the verb, so it has no code.
class UsageError extends Error {}

function parse(argv) {
  const positional = [];
  const options = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--no-open' || a === '--help' || a === '-h') options[a.replace(/^-+/, '') === 'h' ? 'help' : a.replace(/^-+/, '')] = true;
    else if (a === '--port' || a === '--project') {
      const value = argv[++i];
      if (value === undefined || value.startsWith('--')) throw new UsageError(`${a} takes a value`);
      options[a.slice(2)] = value;
    } else if (a.startsWith('--port=') || a.startsWith('--project=')) options[a.slice(2, a.indexOf('='))] = a.slice(a.indexOf('=') + 1);
    else if (a.startsWith('-')) throw new UsageError(`edit does not take ${a}`);
    else positional.push(a);
  }
  if (positional.length > 1) throw new UsageError('edit takes one project folder');
  if (options.port !== undefined && !(/^\d{1,5}$/.test(options.port) && Number(options.port) < 65535)) throw new UsageError('--port takes a port number');
  return { dir: positional[0] ?? '.', options };
}

function openBrowser(url) {
  const [command, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  const child = spawn(command, args, { stdio: 'ignore', detached: true });
  child.on('error', () => {});
  child.unref();
}

/** The model root of the project at `path`: where lexlean.toml and view/ are. */
async function modelRoot(path, explicit) {
  const root = resolve(path);
  let source = null;
  if (existsSync(join(root, 'prism.toml'))) {
    const { readManifest } = await import('./node.mjs');
    source = (await readManifest(root)).manifest?.model?.source ?? null;
  }
  return resolve(root, lexleanProjectDir(root, source, explicit ?? null));
}

/** The holo `build` last wrote for the model as it is on disk (its page may be older: the editor serves view/ itself). */
function builtFor(dir) {
  const built = readSession(dir).status?.built;
  return built?.path && existsSync(built.path) && built.source === sourceDigest(dir) ? built.path : null;
}

export async function runEdit(argv, { out = process.stdout, err = process.stderr } = {}) {
  let parsed;
  try {
    parsed = parse(argv);
  } catch (error) {
    err.write(`${error.message}\n\n${EDIT_USAGE}`);
    return 64;
  }
  if (parsed.options.help) {
    out.write(EDIT_USAGE);
    return 0;
  }
  const { options } = parsed;
  let dir;
  try {
    dir = await modelRoot(parsed.dir, options.project);
  } catch (error) {
    if (!(error instanceof PrismError || error instanceof PrismCodeError)) throw error;
    err.write(`${error.code}: ${error.message}\n`);
    return 2;
  }
  if (!existsSync(join(dir, 'view', 'index.html'))) {
    err.write(`edit.no-page: the app has no page of its own: ${relative(process.cwd(), join(dir, 'view', 'index.html')) || 'view/index.html'} is not there. prism-code init gives every new app one; write view/index.html to give this app its own.\n`);
    return 2;
  }
  let holo = builtFor(dir);
  if (!holo) {
    err.write('The model changed since it was last built, or was never built: building it first, as run does.\n');
    const model = await import('./model-cli.mjs');
    const built = await model.modelBuild(dir);
    if (built.code !== 0) {
      err.write(model.formatReport(built.report));
      err.write('edit refused: the model did not build. Fix what the report names, then edit again.\n');
      return 1;
    }
    holo = builtFor(dir);
    if (!holo) {
      err.write('edit refused: the build wrote no holo for this model.\n');
      return 1;
    }
  }
  const { fromFile } = await import('./node.mjs');
  const app = await fromFile(holo);
  const acceptance = await app.acceptance();
  const { createSealer } = await import('./edit/seal.mjs');
  const { startEditor, EDIT_PORT } = await import('./edit/server.mjs');
  const sealer = createSealer(dir);
  let editor;
  try {
    editor = await startEditor({ dir, app: { name: app.name ?? app.manifest?.name ?? null, view: app.view, dispatch: (bytes) => app.dispatch(bytes) }, sealer, trust: { passed: acceptance.passed, vectors: acceptance.total }, port: options.port === undefined ? EDIT_PORT : Number(options.port), log: (line) => err.write(`${line}\n`) });
  } catch (error) {
    if (!(error instanceof PrismCodeError)) throw error;
    err.write(`${error.code}: ${error.message}\n`);
    return 2;
  }
  out.write(`Editing ${relative(process.cwd(), dir) || '.'} at ${editor.editorUrl}\n`);
  out.write('Click Edit, then click anything in the app to change it. Every change is saved as a version of the page in view/,\n');
  out.write('and sealed into the holo a build of it writes. The rules are the model\'s: proved by Lean, unchanged by the page.\n');
  out.write('Ctrl-C stops the editor.\n');
  sealer.ready.then(
    () => {
      const p = sealer.proved();
      out.write(`Ready to seal: ${p ? `${p.proved} of ${p.total} theorems proved by Lean's kernel, ` : ''}${acceptance.passed} of ${acceptance.total} examples tested.\n`);
    },
    (error) => err.write(`Edits are kept as versions but not sealed: ${error.message}\n`),
  );
  if (!options['no-open'] && !process.env.CI) openBrowser(`${editor.editorUrl}?edit`);
  await new Promise((done) => {
    const stop = () => done();
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  });
  await editor.close();
  return 0;
}
