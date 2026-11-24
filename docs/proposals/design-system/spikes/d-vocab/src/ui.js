// Spike D runtime: a classic script (the holospace inlines it; no imports), so it runs before the page's own.
(() => {
  const root = document.documentElement;
  // The frame's theme, when the host sends it: light, dark or immersive. Only these three classes change.
  addEventListener('message', (event) => {
    if (event.source !== parent) return;
    const mode = event.data && event.data.holospaceTheme;
    if (mode !== 'light' && mode !== 'dark' && mode !== 'immersive') return;
    root.classList.toggle('light', mode === 'light');
    root.classList.toggle('dark', mode !== 'light');
    root.classList.toggle('immersive', mode === 'immersive');
  });
  const svg = (tag, attrs) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  function bar(figure) {
    const data = figure.dataset.values.split(',').map((p) => { const [k, v] = p.split(':'); return [k, Number(v)]; });
    const max = Math.max(...data.map((d) => d[1]));
    const w = 320, h = 180, pad = 22, step = w / data.length, bw = step * 0.56;
    const s = svg('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-hidden': 'true' });
    data.forEach(([k, v], i) => {
      const bh = ((h - pad * 2) * v) / max, x = i * step + (step - bw) / 2;
      s.append(svg('rect', { class: v === max ? 'bar top' : 'bar', x, y: h - pad - bh, width: bw, height: bh, rx: 4 }));
      const t = svg('text', { x: x + bw / 2, y: h - 6, 'text-anchor': 'middle' }); t.textContent = k; s.append(t);
      const n = svg('text', { x: x + bw / 2, y: h - pad - bh - 6, 'text-anchor': 'middle' }); n.textContent = v; s.append(n);
    });
    figure.replaceChildren(s);
  }
  const draw = () => document.querySelectorAll('[data-slot=chart][data-type=bar]').forEach(bar);
  globalThis.ui = Object.freeze({ draw });
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', draw); else draw();
})();
