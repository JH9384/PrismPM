// Where Prism IDE's webviews run (tools/webview-host.mjs writes webview-host.json). With an origin named, the three
// files of VS Code's webview frame are registered at <origin>/<label hex>/, served there as plain files: a webview's
// service worker then starts, which it cannot under /b/<label>/ (only this site's service worker serves those paths,
// and a service worker's own script is always fetched from the network). The origin is neither the IDE's nor any
// holospace's, so a webview keeps VS Code's isolation from the IDE. With none named, nothing changes.
import { registerAssets } from '@codingame/monaco-vscode-api/assets';
import pin from './webview-host.json';

const PRE = 'vs/workbench/contrib/webview/browser/pre/';

// A test build names a webview host of its own (VITE_PRISM_WEBVIEW_ORIGIN, on this machine); a published build takes
// the pinned origin.
const BUILT = { ...pin, origin: import.meta.env?.VITE_PRISM_WEBVIEW_ORIGIN || pin.origin };

/** The asset map for `pin`, or null when it names no origin. */
export function webviewAssets({ origin, label } = BUILT) {
  if (!origin || !/^blake3:[0-9a-f]{64}$/.test(label ?? '')) return null;
  const folder = `${origin.replace(/\/$/, '')}/${label.slice('blake3:'.length)}/`;
  return Object.fromEntries(['index.html', 'service-worker.js', 'fake.html'].map((name) => [PRE + name, folder + name]));
}

/** Registers the webview frame's files where `pin` says; called before the workbench starts. Gives the map, or null. */
export function useWebviewHost(given = BUILT) {
  const assets = webviewAssets(given);
  if (assets) registerAssets(assets);
  return assets;
}
