/**
 * What a first open of a holo downloads, by what it is for: the whole archive is fetched before a holospace can judge
 * it, so its size is the first open's cost. The View (the app's page), the model's proof snapshot and its sources are
 * usually most of it; the program itself is small. `build` says this, so an author sees which part to make smaller.
 */
import { asBytes, parseArchive } from '../archive.mjs';

/** A first open is fastest under this many bytes: about 600 ms on a cold cache over 50 Mbps, with the holospace's own. */
export const FIRST_OPEN_BUDGET = 200 * 1024;

const PARTS = Object.freeze({ view: 'view', snapshot: 'proof snapshot', sources: 'sources', guest: 'program', model: 'model' });

/** `{ bytes, parts: [{ part, bytes }] }`, the largest part first, or null when the bytes are not a holo. */
export function holoWeight(bytes) {
  let archive;
  try { archive = parseArchive(asBytes(bytes)); } catch { return null; }
  const sizes = new Map();
  for (const section of archive.sections) {
    const part = PARTS[section.kind] ?? 'other';
    sizes.set(part, (sizes.get(part) ?? 0) + section.body.length);
  }
  const parts = [...sizes].map(([part, size]) => ({ part, bytes: size })).sort((a, b) => b.bytes - a.bytes || (a.part < b.part ? -1 : 1));
  return { bytes: bytes.length, parts };
}

const size = (n) => (n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** One line for a build's report: the size, its three largest parts, and what to do when it is over the budget. */
export function weightLine(weight) {
  const parts = weight.parts.slice(0, 3).map((p) => `${p.part} ${size(p.bytes)}`).join(', ');
  const over = weight.bytes > FIRST_OPEN_BUDGET;
  const view = weight.parts.find((p) => p.part === 'view')?.bytes ?? 0;
  const hint = !over ? 'under the first-open budget' : view > FIRST_OPEN_BUDGET / 2
    ? `over the first-open budget of ${size(FIRST_OPEN_BUDGET)}: keep large images and media out of view/ and load them from the page as it runs`
    : `over the first-open budget of ${size(FIRST_OPEN_BUDGET)}`;
  return `${size(weight.bytes)} to open (${parts}); ${hint}`;
}
