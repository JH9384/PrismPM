import test from 'node:test';
import assert from 'node:assert/strict';
import { kappa } from '../src/blake3.mjs';
import { HOLOSPACE_PAGE } from '../src/holospace-link.mjs';
import { parseGithubTarget, pushToGithub, linkOf } from '../src/push-github.mjs';

const holo = new TextEncoder().encode('a holo, for the test');
const label = kappa(holo);
const hex = label.slice(7);

/** A fake GitHub: the repository `repo`, its files by path, and the raw host serving them. */
function github({ repo = { private: false, visibility: 'public', default_branch: 'main', permissions: { push: true } }, files = new Map(), raw = null } = {}) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    const u = new URL(url);
    calls.push(`${init.method ?? 'GET'} ${u.host}${u.pathname}`);
    const json = (status, body) => ({ ok: status < 300, status, json: async () => body, arrayBuffer: async () => new ArrayBuffer(0) });
    if (u.host === 'api.github.com') {
      if (u.pathname === '/repos/me/apps') return repo ? json(200, repo) : json(404, { message: 'Not Found' });
      const name = u.pathname.replace('/repos/me/apps/contents/', '');
      if (init.method === 'PUT') {
        files.set(name, new Uint8Array(Buffer.from(JSON.parse(init.body).content, 'base64')));
        return json(201, {});
      }
      return files.has(name) ? json(200, {}) : json(404, {});
    }
    const name = u.pathname.split('/').at(-1);
    const bytes = raw ?? files.get(name);
    return bytes ? { ok: true, status: 200, arrayBuffer: async () => bytes.slice().buffer } : { ok: false, status: 404 };
  };
  return { fetch, files, calls };
}

test('github:<owner>/<repo>[@branch] is a GitHub target, and anything else is not', () => {
  assert.deepEqual(parseGithubTarget('github:me/apps'), { owner: 'me', repo: 'apps', branch: null });
  assert.deepEqual(parseGithubTarget('github:me/apps@pages'), { owner: 'me', repo: 'apps', branch: 'pages' });
  assert.equal(parseGithubTarget('ghcr.io/me/apps:1'), null);
  assert.throws(() => parseGithubTarget('github:me/..'), { code: 'push.reference' });
});

test('a push writes the holo once, by its label, reads it back, and gives the link the holospace page opens', async () => {
  const gh = github();
  const result = await pushToGithub(holo, { owner: 'me', repo: 'apps', branch: null }, { token: 't', fetch: gh.fetch });
  assert.equal(result.label, label);
  assert.equal(result.written, true);
  assert.deepEqual(gh.files.get(hex), holo);
  assert.equal(result.store, 'https://raw.githubusercontent.com/me/apps/main/');
  assert.equal(result.link, `${HOLOSPACE_PAGE}#app=${label}&from=${encodeURIComponent(result.store)}`);
  // The page reads the link as the store and the label it was given.
  const asked = new URLSearchParams(new URL(result.link).hash.slice(1));
  assert.equal(asked.get('app'), label);
  assert.equal(new URL(label.slice(7), asked.get('from')).href, result.url);
  const again = await pushToGithub(holo, { owner: 'me', repo: 'apps', branch: null }, { token: 't', fetch: gh.fetch });
  assert.equal(again.written, false);
  assert.equal(gh.calls.filter((c) => c.startsWith('PUT')).length, 1);
});

test('a push is refused where a stranger could not open it, or where nothing can be written', async () => {
  const target = { owner: 'me', repo: 'apps', branch: null };
  await assert.rejects(pushToGithub(holo, target, { token: 't', fetch: github({ repo: null }).fetch }), { code: 'push.github-repo' });
  await assert.rejects(pushToGithub(holo, target, { token: 't', fetch: github({ repo: { private: true, visibility: 'private', default_branch: 'main' } }).fetch }), { code: 'push.github-private' });
  await assert.rejects(pushToGithub(holo, target, { token: 't', fetch: github({ repo: { private: false, visibility: 'public', default_branch: 'main', permissions: { push: false } } }).fetch }), { code: 'push.github-auth' });
});

test('no link is given while the address serves other bytes', async () => {
  const gh = github({ raw: new TextEncoder().encode('other bytes') });
  await assert.rejects(pushToGithub(holo, { owner: 'me', repo: 'apps', branch: null }, { token: 't', fetch: gh.fetch, wait: 600 }), { code: 'push.unconfirmed' });
});

test('linkOf names the app by its label and the store, nothing else', () => {
  assert.equal(linkOf(label, 'https://raw.githubusercontent.com/me/apps/main/'), `${HOLOSPACE_PAGE}#app=${label}&from=https%3A%2F%2Fraw.githubusercontent.com%2Fme%2Fapps%2Fmain%2F`);
});
