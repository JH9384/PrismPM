/**
 * The prism-code a project was made with, and the hand-off to it.
 *
 * `init` writes `prism-code = "<version>"` into `prism.project`, beside the project's ID. A prism-code older than that,
 * started anywhere inside the project, is a stale install answering a bare `npx prism-code` (another one higher up the
 * folders, or a global one): it hands the whole command to the version the project names, through npx, with one line
 * on stderr, and exits with that run's code. A newer prism-code runs as itself, so `@latest` is never held back.
 * PRISM_CODE_ANY_VERSION=1 turns the hand-off off; a handed-off run never hands off again.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export const PIN_FILE = 'prism.project';
const STATED = /^prism-code = "(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)"$/m;
const HANDED = 'PRISM_CODE_HANDED_OFF';

/** The version a `prism.project` text names, or null. */
export function pinnedVersionOf(text) {
  return STATED.exec(String(text ?? '').replace(/\r\n/g, '\n'))?.[1] ?? null;
}

/** The line `init` writes into `prism.project`. */
export const pinLine = (version) => `prism-code = "${version}"`;

/** `{ version, file }` of the nearest `prism.project` at or above `from` that names a version, or null. */
export function findPin(from = process.cwd()) {
  for (let dir = resolve(from); ; dir = dirname(dir)) {
    const file = join(dir, PIN_FILE);
    if (existsSync(file)) {
      const version = pinnedVersionOf(readFileSync(file, 'utf8'));
      // The nearest project decides, whether or not it names a version.
      return version ? { version, file } : null;
    }
    if (dirname(dir) === dir) return null;
  }
}

/** -1, 0 or 1 as `a` is older than, the same as, or newer than `b`. A prerelease is older than its release. */
export function compareVersions(a, b) {
  const split = (v) => {
    const [core, pre = null] = v.split('-', 2);
    return { nums: core.split('.').map(Number), pre };
  };
  const x = split(a);
  const y = split(b);
  for (let i = 0; i < 3; i++) if (x.nums[i] !== y.nums[i]) return x.nums[i] < y.nums[i] ? -1 : 1;
  if (x.pre === y.pre) return 0;
  if (x.pre === null) return 1;
  if (y.pre === null) return -1;
  return x.pre < y.pre ? -1 : 1;
}

/** The version this run should hand off to, or null to run here. */
export function handOffTarget(running, { cwd = process.cwd(), env = process.env, argv = [] } = {}) {
  if (env[HANDED] || env.PRISM_CODE_ANY_VERSION === '1') return null;
  // init makes a project; --version says what is running. Neither is the project's command to hand off.
  if (['init', '--version', '-v', 'version'].includes(argv[0])) return null;
  const pin = findPin(cwd);
  return pin && compareVersions(running, pin.version) < 0 ? pin : null;
}

/** How to run `npx -y prism-code@<version> ...argv` without a shell, which would read the arguments' characters. */
function npxCommand(version, argv, env) {
  // The package and the command it runs are named apart, so npx never guesses which binary of the package is meant.
  const spec = ['--yes', `--package=prism-code@${version}`, '--', 'prism-code', ...argv];
  if (env.npm_execpath && /npm-cli\.js$/.test(env.npm_execpath)) return [process.execPath, [env.npm_execpath, 'exec', ...spec]];
  const nodeDir = dirname(process.execPath);
  for (const cli of [join(nodeDir, 'node_modules', 'npm', 'bin', 'npx-cli.js'), join(nodeDir, '..', 'lib', 'node_modules', 'npm', 'bin', 'npx-cli.js')]) {
    if (existsSync(cli)) return [process.execPath, [cli, ...spec]];
  }
  return ['npx', spec];
}

/** Run the command with the pinned prism-code and resolve its exit code; says so first, on stderr. */
export function handOff(running, pin, argv, { env = process.env, stderr = process.stderr } = {}) {
  stderr.write(`prism-code ${running} is older than the ${pin.version} this project was made with (${pin.file}); running ${pin.version}. PRISM_CODE_ANY_VERSION=1 runs ${running} instead.\n`);
  const [command, args] = npxCommand(pin.version, argv, env);
  const run = spawnSync(command, args, { stdio: 'inherit', env: { ...env, [HANDED]: '1' }, windowsHide: true });
  if (run.error) {
    stderr.write(`prism-code: could not start prism-code ${pin.version} (${run.error.message}); run npx prism-code@${pin.version} yourself\n`);
    return 69;
  }
  return run.status ?? 1;
}
