// Spike C: view.json + the one renderer. The look is D's component sheet (all components, since the renderer can
// draw any of them), plus the renderer's own few layout rules. The view travels as a script: a View cannot fetch.
import fs from 'node:fs';
import path from 'node:path';

const here = import.meta.dirname;
const d = fs.readFileSync(path.join(here, '..', 'd-vocab', 'dist', 'ui.css'), 'utf8');
const extra = `[data-tone=muted]{color:var(--muted-foreground);font-size:var(--text-sm)}[data-tone=success]{color:var(--success)}
[data-size=stat]{font-size:var(--text-2xl);line-height:var(--leading-2xl);font-weight:var(--weight-semibold)}
h1[data-size=xl]{font-size:var(--text-xl);font-weight:var(--weight-semibold);letter-spacing:-0.025em}
@media (min-width:48rem){[data-cols-md="2"]{grid-template-columns:repeat(2,minmax(0,1fr))}[data-cols-md="3"]{grid-template-columns:repeat(3,minmax(0,1fr))}}`;
const view = JSON.parse(fs.readFileSync(path.join(here, 'src', 'view.json'), 'utf8'));
const dist = path.join(here, 'dist');
fs.mkdirSync(dist, { recursive: true });
fs.writeFileSync(path.join(dist, 'ui.css'), d + extra);
fs.writeFileSync(path.join(dist, 'render.js'), fs.readFileSync(path.join(here, 'src', 'render.js')));
fs.writeFileSync(path.join(dist, 'view.js'), `globalThis.prismViewData=${JSON.stringify(view)};prismView.render(prismViewData,prismViewData.state,document.getElementById('app'));`);
fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Budget</title><link rel="stylesheet" href="ui.css"><script src="render.js"></script></head><body><div id="app"></div><script src="view.js"></script></body></html>');
for (const f of fs.readdirSync(dist)) console.log(f, fs.statSync(path.join(dist, f)).size);
