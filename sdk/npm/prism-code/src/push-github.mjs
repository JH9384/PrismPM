/**
 * `push <app.holo> github:<owner>/<repo>`: publish a holo where anyone can open it, with no server.
 *
 * The holo is one file in a public GitHub repository, named by the hex of its BLAKE3 κ-label: a folder of objects
 * named by label, the Prism store the holospace page reads (`#app=blake3:<label>&from=<store>`). GitHub serves it as
 * a static file from raw.githubusercontent.com, which any browser may read. The link names the app by its label
 * only; the page that opens it fetches the bytes and takes them only if they are that label, then judges them as it
 * judges every holo. Where the bytes are kept chooses nothing about whether they are trusted.
 *
 * The same holo is named anywhere by one link, `holo://blake3:<hex>?from=github:<owner>/<repo>` (journey/stores.mjs):
 * whatever resolves it asks the stores it names and those it knows, and takes only bytes that are the label. The
 * store is remembered on this machine, so a link with the label alone resolves here too.
 *
 * Beside the holo go the model's proofs (journey/proof-cache.mjs): one bundle, by its label, and `derived/<key>`, the
 * model's key leading to it. A build or a holospace elsewhere that meets the same model asks for them by that key and
 * has Lean's kernel check them, instead of finding them again; a proof the kernel does not accept is never used.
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
import { VERSION } from './version.mjs';
import { holoLink, learnStore, storeUrl } from './journey/stores.mjs';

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
 * Publish `bytes` (a holo) to `target`, and `proofs` (`proofsOfHolo`) beside it. Resolves `{ label, store, link, holo,
 * url, written, size, proofs }`: `link` opens the holo in the holospace page and `holo` is its holo link; `written` is
 * false when the repository already held these bytes; `proofs` is `{ key, label, theorems, size, written }` or null.
 * Unless `confirm` is false, the holo is read back from where the link reads it and held to its label before the
 * link is given, so a link printed is a link that opens.
 */
export async function pushToGithub(bytes, target, { token, fetch: f = globalThis.fetch, confirm = true, wait = 60000, onProgress = () => {}, proofs = null } = {}) {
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
  // One file at `path`. An object is named by its label, so a file of that name already holds it; a derivation (`derived/`)
  // is written again when it leads elsewhere. Resolves whether it was written.
  const putFile = async (path, content, { object, what }) => {
    const held = await api('GET', `/repos/${where}/contents/${path}?ref=${ref}`);
    if (held.status === 200 && (object || Buffer.from(held.body?.content ?? '', 'base64').equals(Buffer.from(content)))) {
      onProgress({ action: 'Layer already exists', label: what });
      return false;
    }
    if (held.status !== 200 && held.status !== 404) fail('push.github', `GitHub answered ${held.status} for ${where}/${path}: ${held.body?.message ?? ''}`.trim());
    onProgress({ action: 'Pushing', label: what });
    const sha = held.status === 200 ? { sha: held.body?.sha } : {};
    const put = await api('PUT', `/repos/${where}/contents/${path}`, { message: `prism-code push ${what}`, content: Buffer.from(content).toString('base64'), branch, ...sha });
    // 422 is a file of that name written meanwhile: for an object, by its name, the same bytes.
    if (put.status !== 201 && put.status !== 200 && !(object && put.status === 422)) fail('push.github', `GitHub refused the write (${put.status}): ${put.body?.message ?? ''}`.trim());
    onProgress({ action: 'Pushed', label: what });
    return put.status !== 422;
  };
  const written = await putFile(name, bytes, { object: true, what: label });
  // The model's proofs, beside the holo: the bundle by its label, and the model's key leading to it (proof-cache.mjs).
  let published = null;
  if (proofs) {
    const bundle = kappa(proofs.bytes);
    const wroteBundle = await putFile(bundle.slice(7), proofs.bytes, { object: true, what: bundle });
    const wroteKey = await putFile(`derived/${proofs.key.slice(7)}`, new TextEncoder().encode(`${bundle}\n`), { object: false, what: proofs.key });
    published = { key: proofs.key, label: bundle, theorems: proofs.theorems, size: proofs.bytes.byteLength, written: wroteBundle || wroteKey };
  }
  const url = new URL(name, store).href;
  if (confirm) await readBack(url, label, { f, wait });
  // The holo link names the repository's default branch as `github:<owner>/<repo>`, and any other by name.
  const named = storeUrl(`github:${target.owner}/${target.repo}${target.branch ? `@${target.branch}` : ''}`);
  return { label, store, link: linkOf(label, store), holo: holoLink(label, [named]), url, written, size: bytes.byteLength, proofs: published };
}

/**
 * The proofs of the model a holo carries, as this machine keeps them by the model's key (model-prove.mjs,
 * `proofsHere`), to publish beside it: `{ key, bytes, theorems }`, or null for a holo that carries no snapshot. A
 * model whose proofs are not kept here, as when it was built elsewhere or proved from remembered verdicts, has them
 * found now, by Lean's kernel in this process, from the snapshot the holo carries; only proofs the kernel accepted
 * are kept, and only a model whose every theorem is proved has a bundle to publish.
 */
export async function proofsOfHolo(bytes, { env = process.env, log = () => {} } = {}) {
  const { asBytes, parseArchive } = await import('./archive.mjs');
  let snapshot;
  try {
    const body = parseArchive(asBytes(bytes)).sections.find((section) => section.kind === 'snapshot')?.body;
    if (!body) return null;
    snapshot = JSON.parse(new TextDecoder().decode(body));
  } catch {
    return null;
  }
  const { MODEL_KERNEL_FILES } = await import('./journey/model-kernel-pins.mjs');
  const { LOWERING_LABEL, kernelRecord } = await import('./journey/prove-core.mjs');
  const { proofsKey, readBundle } = await import('./journey/proof-cache.mjs');
  const key = proofsKey({ semanticId: snapshot.semantic_id, kernel: MODEL_KERNEL_FILES['lean-kernel.wasm.gz'].kappa, library: MODEL_KERNEL_FILES['base.ndjson.gz'].kappa, lowering: LOWERING_LABEL });
  if (!key) return null;
  const { ensureModelKernel, openModelKernel, proofsHere } = await import('./journey/model-prove.mjs');
  // Only what this machine keeps or finds: a push publishes proofs, it does not fetch them.
  const here = proofsHere({ env, stores: [] });
  if (!here.kept(key)) {
    log('Finding the proofs of the model the holo carries, to publish beside it.');
    await ensureModelKernel({ env, log });
    await kernelRecord(snapshot, await openModelKernel({ env }), { proofs: here });
  }
  const kept = here.kept(key);
  const bundle = kept ? readBundle(kept.bytes, key) : null;
  return bundle ? { key, bytes: kept.bytes, theorems: bundle.theorems.length } : null;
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
    const token = githubToken();
    const proofs = await proofsOfHolo(bytes, { log: json ? () => {} : (line) => process.stderr.write(`${line}\n`) });
    if (!json) process.stdout.write(`The push refers to repository [github.com/${target.owner}/${target.repo}]\n`);
    const result = await pushToGithub(bytes, target, {
      token,
      proofs,
      onProgress: json ? undefined : ({ action, label }) => process.stdout.write(`${label.slice(7, 19)}: ${action}\n`),
    });
    // The store is remembered here, so a holo link with the label alone resolves on this machine too.
    learnStore(storeUrl(`github:${target.owner}/${target.repo}${target.branch ? `@${target.branch}` : ''}`));
    if (json) process.stdout.write(`${canonicalJson({ schema: 'prism/push-result/github/1', ...result })}\n`);
    else {
      process.stdout.write(`${basename(path)}: ${result.label} size: ${result.size}\n`);
      process.stdout.write(`read back from ${result.url}: the same bytes\n`);
      if (result.proofs) process.stdout.write(`proofs: ${result.proofs.theorems} theorems, ${result.proofs.label} by the model's key ${result.proofs.key}: a build elsewhere has Lean's kernel check them instead of finding them\n`);
      else process.stdout.write('proofs: none published: the holo carries no model whose every theorem this prover proves\n');
      process.stdout.write(`holo: ${result.holo}\n`);
      process.stdout.write(`run:  npx prism-code@${VERSION} run "${result.holo}"\n`);
      process.stdout.write(`open: ${result.link}\n`);
    }
    return 0;
  } catch (error) {
    if (!(error instanceof PrismError)) throw error;
    process.stderr.write(`${error.code}: ${error.message}\n`);
    return error.code === 'push.reference' || error.code === 'push.source' ? 1 : 2;
  }
}
