/**
 * Where a built holo is opened: its own holospace, on the published Holospace page, in the browser, with no server.
 *
 *   https://uor.foundation/prism/holospace/space.html#app=blake3:<label>
 *
 * The link names the app by its κ-label only. A holo built on this machine is at no address that page can fetch,
 * so the page asks for the file and takes it only if its bytes are that label; the link chooses which app is
 * opened, never whether it is trusted. Nothing is sent anywhere by printing it.
 */
import { VERSION } from './version.mjs';

/** The holospace release this prism-code pins (holospace-release.json, which a test keeps equal to it): its IPFS directory. */
export const HOLOSPACE_RELEASE_CID = 'bafyb4ifrxhfi7d67hltfbkkyftnw5iahahano62qrp2gvw4ksuluuafzpq';

/**
 * The published Holospace page: the pinned release, which the Foundation's site carries at /prism/holospace/ and serves
 * from IPFS (its Prism IDE at www.uor.foundation, another origin, as holospace requires). The same release opens from
 * any IPFS gateway by HOLOSPACE_RELEASE_CID. Hologram also publishes the shell, now part of Hologram-Technologies/holospace,
 * at hologram-technologies.github.io/holospace; prism-code links to and reads nothing there, so it works with GitHub down.
 */
export const HOLOSPACE_PAGE = 'https://uor.foundation/prism/holospace/space.html';

/** The pinned release of the holospace page, as src/holospace-release.json states it. Node only: it reads a file. */
export async function holospaceRelease() {
  const { readFile } = await import('node:fs/promises');
  return JSON.parse(await readFile(new URL('./holospace-release.json', import.meta.url), 'utf8'));
}

const LABEL = /^blake3:[0-9a-f]{64}$/;

/** The holospace link for a holo named `address`, or null when `address` is not a BLAKE3 κ-label. */
export function holospaceLink(address) {
  return typeof address === 'string' && LABEL.test(address) ? `${HOLOSPACE_PAGE}#app=${address}` : null;
}

/**
 * The report member for a built holo: `run`, the one command that opens it in its own holospace on this machine (the
 * holospace page served beside the holo, from one origin, nothing to choose); and the published page's link with the
 * file it asks for, for a browser that has the file but no prism-code. Null when there is no link.
 */
export function holospaceOf(address, file) {
  const link = holospaceLink(address);
  return link && typeof file === 'string' && file.endsWith('.holo') ? { run: `npx prism-code@${VERSION} run`, link, choose: file } : null;
}
