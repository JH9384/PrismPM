// Preloaded with `node --import` by ipfs-offline.test.mjs: GitHub and the npm registry are unreachable in this
// process. Every fetch and every DNS lookup is written to NO_CENTRAL_HOSTS_LOG, one JSON line each, and one to a
// GitHub or npm host fails as a machine with no route to it would.
import dns from 'node:dns';
import { appendFileSync } from 'node:fs';

const LOG = process.env.NO_CENTRAL_HOSTS_LOG;
const CENTRAL = /(^|\.)(github\.com|githubusercontent\.com|github\.io|npmjs\.org|npmjs\.com)$/i;
const note = (entry) => LOG && appendFileSync(LOG, `${JSON.stringify(entry)}\n`);
const refused = (host) => Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error(`getaddrinfo ENOTFOUND ${host}`), { code: 'ENOTFOUND' }) });

const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : (input?.url ?? String(input));
  let host = '';
  try {
    host = new URL(url).hostname;
  } catch {
    // Not a URL: the real fetch says so.
  }
  const blocked = CENTRAL.test(host);
  note({ fetch: url, blocked });
  if (blocked) throw refused(host);
  return realFetch(input, init);
};

const realLookup = dns.lookup;
dns.lookup = function lookup(host, ...rest) {
  const blocked = CENTRAL.test(String(host));
  note({ dns: host, blocked });
  if (blocked) {
    const callback = rest.at(-1);
    const error = Object.assign(new Error(`getaddrinfo ENOTFOUND ${host}`), { code: 'ENOTFOUND', hostname: host });
    process.nextTick(() => callback(error));
    return {};
  }
  return realLookup.call(this, host, ...rest);
};
