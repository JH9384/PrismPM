// Spike: brand kit DTCG -> one tokens.css with light, dark and immersive. Usage: node gen-tokens.mjs <tokens.json> <out.css>
import { readFileSync, writeFileSync } from 'node:fs';

const [src, out] = process.argv.slice(2);
const t = JSON.parse(readFileSync(src, 'utf8'));
const ref = (v) => {
  const m = /^\{(.+)\}$/.exec(v);
  if (!m) return v;
  let n = t;
  for (const p of m[1].split('.')) n = n?.[p];
  return ref(n.$value);
};
const px = (v) => (/^-?\d+(\.\d+)?$/.test(String(v)) ? (Number(v) === 0 ? '0' : `${v}px`) : v);
const shadow = (list) => list.map((s) => `${s.inset ? 'inset ' : ''}${px(s.offsetX)} ${px(s.offsetY)} ${px(s.blur)} ${px(s.spread)} ${s.color}`).join(', ');
const colors = (set) => Object.entries(t[set].color).map(([k, n]) => `  --${k}: ${ref(n.$value)};`).join('\n');
const g = t.global;
const rem = (p) => `${parseFloat(p) / 16}rem`;
const lines = [];
for (const [k, n] of Object.entries(g.spacing)) lines.push(`  --space-${k}: ${n.$value === '0px' ? '0' : rem(n.$value)};`);
for (const [k, n] of Object.entries(g.radius)) lines.push(`  --radius-${k}: ${rem(n.$value)};`);
lines.push('  --radius-full: 9999px;');
const leading = { xs: '1rem', sm: '1.25rem', base: '1.5rem', lg: '1.75rem', xl: '1.75rem', '2xl': '2rem', '3xl': '2.25rem', '4xl': '2.5rem', '5xl': '1', '6xl': '1' };
for (const [k, n] of Object.entries(g.font.size)) lines.push(`  --text-${k}: ${rem(n.$value)};`, `  --leading-${k}: ${leading[k]};`);
for (const [k, n] of Object.entries(g.font.weight)) lines.push(`  --weight-${k}: ${n.$value};`);
for (const [k, n] of Object.entries(g.font.family)) lines.push(`  --font-${k}: ${n.$value}, ui-sans-serif, system-ui, sans-serif;`.replace(/(monospace), ui-sans-serif, system-ui, sans-serif/, '$1'));
for (const [k, n] of Object.entries(g.font.tracking)) lines.push(`  --tracking-${k}: ${n.$value};`);
lines.push(`  --duration: ${g.motion.duration.$value};`, `  --ease: ${g.motion.ease.$value};`);
lines.push(`  --ring-width: ${g.focus['ring-width'].$value};`, `  --ring-offset: ${g.focus['ring-offset'].$value};`, `  --border-width: ${g.border.width.$value};`);
// Prism additions (not in the kit yet): z-layers.
lines.push('  --z-raised: 10;', '  --z-sticky: 20;', '  --z-overlay: 40;', '  --z-modal: 50;', '  --z-toast: 60;', '  --z-tooltip: 70;');

const css = `/* Generated from hologram-brand-kit brand/tokens/hologram-tokens.json. Do not edit. */
:root {
${lines.join('\n')}
}
:root, :root.light {
  color-scheme: light;
${colors('hologram-light')}
  --shadow-overlay: ${shadow(t['hologram-light'].shadow.overlay.$value)};
}
@media (prefers-color-scheme: dark) {
  :root:not(.light) {
    color-scheme: dark;
${colors('hologram-dark').replace(/^/gm, '  ')}
    --shadow-overlay: ${shadow(t['hologram-dark'].shadow.overlay.$value)};
  }
}
:root.dark {
  color-scheme: dark;
${colors('hologram-dark')}
  --shadow-overlay: ${shadow(t['hologram-dark'].shadow.overlay.$value)};
}
:root.immersive { --background: transparent; }
`;
writeFileSync(out, css);
console.log(out, Buffer.byteLength(css), 'bytes');
