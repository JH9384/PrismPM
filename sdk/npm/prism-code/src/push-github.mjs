/**
 * `push <app.holo> github:<owner>/<repo>`: publish a holo where anyone can open it, with no server.
 *
 * The holo is one file in a public GitHub repository, named by the hex of its BLAKE3 κ-label: a folder of objects
 * named by label, the Prism store the holospace page reads (`#app=blake3:<label>&from=<store>`). GitHub serves it as
 * a static file from raw.githubusercontent.com, which any browser may read. The link names the app by its label
 * only; the page that opens it fetches the bytes and takes them only if they are that label, then judges them as it
 * judges every holo. Where the bytes are kept chooses nothing about whether they are trusted.
 *
 * Writing uses the caller's GitHub token (GH_TOKEN, GITHUB_TOKEN, or `gh auth token`), sent to api.github.com
 * alone. A label already in the repository is not written again: the same bytes are the same file.
 */
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { canonicalJson } from './archive.mjs';
import { PrismCodeError, PrismError } from './errors.mjs';
import { kappa } from './blake3.mjs';
import { HOLOSPACE_PAGE } from './holospace-link.mjs';

const API = 'https://api.github.com';
const RAW = 'https://raw.githubusercontent.com';
/** The largest file GitHub's contents API takes. */
export const MAX_GITHUB_BYTES = 100 * 1024 * 1024;
const NAME = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO = /^[A-Za-z0-9._-]{1,100}$/;

const fail = (code, message) => {
  throw new PrismCodeError(code, message);
};

/** `github:<owner>/<repo>[@<branch>]` as `{ owner, repo, branch }` (branch null: the default), or null for any other reference. */
export function parseGithubTarget(reference) {
  const m = /^github:([^/@]+)\/([^/@]+)(?:@(.+))?$/.exec(reference ?? '');
  if (!m) return null;
  if (!NAME.test(m[1]) || !REPO.test(m[2]) || m[2] === '.' || m[2] === '..') fail('push.reference', `${reference} is not github:<owner>/<repo>`);
  if (m[3] !== undefined && !/^[A-Za-z0-9._/-]{1,200}$/.test(m[3])) fail('push.reference', `${m[3]} is not a branch name`);
  return { owner: m[1], repo: m[2], branch: m[3] ?? null };
}

/** The store a published holo is read from: the repository's branch on raw.githubusercontent.com, ending in `/`. */
export const storeOf = ({ owner, repo, branch }) => `${RAW}/${owner}/${repo}/${branch}/`;

/** The one link that opens the holo labelled `label` from `store`, in its own holospace, in any browser. */
export const linkOf = (label, store) => `${HOLOSPACE_PAGE}#app=${label}&from=${encodeURIComponent(store)}`;

/** The caller's GitHub token, or a refusal that says how to give one. */
export function githubToken(env = process.env) {
  const given = env.GH_TOKEN || env.GITHUB_TOKEN;
  if (given) return given;
  try {
    const token = execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }).trim();
    if (token) return token;
  } catch {
    // No gh, or not signed in: the refusal below says what to do.
  }
  return fail('push.github-auth', 'pushing to GitHub needs a token: sign in with `gh auth login`, or set GH_TOKEN');
}

/**
 * Publish `bytes` (a holo) to `target`. Resolves `{ label, store, link, url, written, size }`: `written` is false when
 * the repository already held these bytes. Unless `confirm` is false, the bytes are read back from where the link
 * reads them and held to their label before the link is given, so a link printed is a link that opens.
 */
export async function pushToGithub(bytes, target, { token, fetch: f = globalThis.fetch, confirm = true, wait = 60000, onProgress = () => {} } = {}) {
  if (!(bytes instanceof Uint8Array)) fail('push.source', 'push needs the bytes of a holo');
  if (bytes.byteLength > MAX_GITHUB_BYTES) fail('push.too-large', `the holo is ${bytes.byteLength} bytes; GitHub takes files up to ${MAX_GITHUB_BYTES}`);
  const label = kappa(bytes);
  const name = label.slice('blake3:'.length);
  const headers = { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'prism-code' };
  const api = async (method, path, body) => {
    const response = await f(`${API}${path}`, { method, headers: body ? { ...headers, 'content-type': 'application/json' } : headers, body: body ? JSON.stringify(body) : undefined })
      .catch((error) => fail('push.github', `GitHub could not be reached (${error?.cause?.code ?? error?.message ?? error}); nothing was published, and a push again is safe`));
    return { status: response.status, body: await response.json().catch(() => null) };
  };
  const where = `${target.owner}/${target.repo}`;
  const repo = await api('GET', `/repos/${where}`);
  if (repo.status === 404) fail('push.github-repo', `there is no repository ${where} this token can see; make it, public, with \`gh repo create ${where} --public --add-readme\``);
  if (repo.status !== 200) fail('push.github', `GitHub answered ${repo.status} for ${where}: ${repo.body?.message ?? ''}`.trim());
  if (repo.body.private || repo.body.visibility !== 'public') fail('push.github-private', `${where} is not public, so a browser that is not yours cannot read it; push to a public repository`);
  if (repo.body.permissions && !repo.body.permissions.push) fail('push.github-auth', `this token cannot write to ${where}`);
  const branch = target.branch ?? repo.body.default_branch;
  const ref = encodeURIComponent(branch);
  const store = storeOf({ ...target, branch });
  const held = await api('GET', `/repos/${where}/contents/${name}?ref=${ref}`);
  let written = false;
  if (held.status === 200) {
    onProgress({ action: 'Layer already exists', label });
  } else if (held.status === 404) {
    onProgress({ action: 'Pushing', label });
    const put = await api('PUT', `/repos/${where}/contents/${name}`, { message: `prism-code push ${label}`, content: Buffer.from(bytes).toString('base64'), branch });
    // 422 is a file of that name written meanwhile: by its name, the same bytes.
    if (put.status !== 201 && put.status !== 200 && put.status !== 422) fail('push.github', `GitHub refused the write (${put.status}): ${put.body?.message ?? ''}`.trim());
    written = put.status !== 422;
    onProgress({ action: 'Pushed', label });
  } else {
    fail('push.github', `GitHub answered ${held.status} for ${where}/${name}: ${held.body?.message ?? ''}`.trim());
  }
  const url = new URL(name, store).href;
  if (confirm) await readBack(url, label, { f, wait });
  return { label, store, link: linkOf(label, store), url, written, size: bytes.byteLength };
}

/** Read `url` as a stranger's browser will, until it is the bytes labelled `label`; GitHub serves a new file within seconds. */
async function readBack(url, label, { f, wait }) {
  const until = Date.now() + wait;
  let last = 'nothing';
  for (let delay = 500; ; delay = Math.min(delay * 2, 4000)) {
    const response = await f(`${url}?${Date.now()}`, { cache: 'no-store' }).catch((error) => ({ ok: false, status: error?.message ?? 'no answer' }));
    if (response.ok) {
      const got = kappa(new Uint8Array(await response.arrayBuffer()));
      if (got === label) return;
      last = `bytes labelled ${got}`;
    } else last = `${response.status}`;
    if (Date.now() + delay > until) fail('push.unconfirmed', `${url} is not yet the pushed holo (last read: ${last}); the link may open once GitHub serves it`);
    await new Promise((done) => setTimeout(done, delay));
  }
}

const PUSH_GITHUB_OPTIONS = ['json'];

/**
 * The command line of `push [<app.holo>] github:<owner>/<repo>[@<branch>]`: publish the holo and print the one link
 * that opens it in any browser. With no holo, in a project: build it (what did not change is reused) and publish what
 * that build wrote, so only a holo that passed its build is published this way. Returns the exit code.
 */
export async function runPushGithub(positional, options, usage) {
  const unknown = Object.keys(options).find((name) => !PUSH_GITHUB_OPTIONS.includes(name));
  if (unknown) return usage(`--${unknown} is not for a push to GitHub, which publishes the holo as it is`);
  if (positional.length !== 1 && positional.length !== 2) return usage('push takes a holo and github:<owner>/<repo>, or github:<owner>/<repo> alone in a project');
  const json = options.json === true;
  try {
    const target = parseGithubTarget(positional.at(-1));
    let path;
    if (positional.length === 2) path = resolve(positional[0]);
    else {
      const model = await import('./model-cli.mjs');
      const built = await model.modelBuild('.', { project: null });
      if (built.code !== 0) {
        process.stderr.write(model.formatReport(built.report));
        process.stderr.write('push: the project does not build, so there is nothing to publish\n');
        return built.code;
      }
      path = resolve(built.report.summary.artifact);
    }
    const bytes = new Uint8Array(await readFile(path));
    if (!json) process.stdout.write(`The push refers to repository [github.com/${target.owner}/${target.repo}]\n`);
    const result = await pushToGithub(bytes, target, {
      token: githubToken(),
      onProgress: json ? undefined : ({ action, label }) => process.stdout.write(`${label.slice(7, 19)}: ${action}\n`),
    });
    if (json) process.stdout.write(`${canonicalJson({ schema: 'prism/push-result/github/1', ...result })}\n`);
    else {
      process.stdout.write(`${basename(path)}: ${result.label} size: ${result.size}\n`);
      process.stdout.write(`read back from ${result.url}: the same bytes\n`);
      process.stdout.write(`open: ${result.link}\n`);
    }
    return 0;
  } catch (error) {
    if (!(error instanceof PrismError)) throw error;
    process.stderr.write(`${error.code}: ${error.message}\n`);
    return error.code === 'push.reference' || error.code === 'push.source' ? 1 : 2;
  }
}
