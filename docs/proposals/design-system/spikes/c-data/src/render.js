// Spike C: the one audited renderer. A view is [type, props, children]; only catalogue types exist, so an
// off-system colour or size cannot be written. State comes from the model; actions go back to it.
(() => {
  const SPACE = new Set(['0', '1', '2', '3', '4', '5', '6', '8', '10', '12', '16']);
  const sp = (v) => { if (!SPACE.has(String(v))) throw new Error(`space ${v} is not a token`); return `var(--space-${v})`; };
  const get = (state, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), state);
  let uid = 0;
  const el = (tag, attrs = {}, kids = []) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== false) e.setAttribute(k, v === true ? '' : v);
    for (const c of [].concat(kids)) if (c != null) e.append(c);
    return e;
  };
  const svg = (tag, attrs) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const T = {
    page: (p, k, r) => el('div', { 'data-slot': 'page' }, k.map(r)),
    stack: (p, k, r) => { const e = el('div', {}, k.map(r)); e.style.cssText = `display:grid;gap:${sp(p.gap ?? 4)}`; return e; },
    row: (p, k, r) => { const e = el('div', {}, k.map(r)); e.style.cssText = `display:flex;align-items:center;gap:${sp(p.gap ?? 2)};justify-content:${p.justify === 'between' ? 'space-between' : 'flex-start'};padding-block:${sp(p.pad ?? 0)}`; return e; },
    grid: (p, k, r) => { const e = el('section', { 'aria-label': p.label, 'data-cols-md': p.cols?.md }, k.map(r)); e.style.cssText = `display:grid;gap:${sp(p.gap ?? 4)}`; return e; },
    heading: (p, text) => el(`h${p.level ?? 2}`, { 'data-size': p.size }, text),
    badge: (p, text) => el('span', { 'data-slot': 'badge', 'data-variant': p.variant }, text),
    button: (p, text) => el('button', { 'data-slot': 'button', 'data-variant': p.variant, 'data-size': p.size, type: p.submit ? 'submit' : 'button', 'data-action': p.action }, text),
    stat: (p, k, r, s) => el('div', { 'data-slot': 'card' }, el('div', { 'data-slot': 'card-header' }, [el('p', { 'data-tone': 'muted' }, p.label), el('p', { 'data-size': 'stat', 'data-tone': p.tone }, get(s, p.bind))])),
    card: (p, k, r) => { const id = `c${++uid}`; return el('section', { 'data-slot': 'card', 'aria-labelledby': id }, [el('div', { 'data-slot': 'card-header' }, [el('h2', { id, 'data-slot': 'card-title' }, p.title), p.description ? el('p', { 'data-slot': 'card-description' }, p.description) : null]), el('div', { 'data-slot': 'card-content' }, k.map(r))]); },
    form: (p, k, r) => { const e = el('form', { novalidate: true, 'data-action': p.action }, k.map(r)); e.style.cssText = `display:grid;gap:${sp(4)}`; return e; },
    field: (p, k, r, s) => { const id = `f${++uid}`, err = p.error && get(s, p.error); return el('div', { 'data-slot': 'field', 'data-invalid': Boolean(err) }, [el('label', { 'data-slot': 'label', for: id }, p.label), Object.assign(el('input', { 'data-slot': 'input', id, name: p.name, 'aria-invalid': err ? 'true' : undefined, 'aria-describedby': err ? `${id}e` : undefined }), { value: get(s, p.bind) ?? '' }), err ? el('p', { 'data-slot': 'field-error', id: `${id}e` }, err) : null]); },
    select: (p) => { const id = `f${++uid}`; return el('div', { 'data-slot': 'field' }, [el('label', { 'data-slot': 'label', for: id }, p.label), el('select', { 'data-slot': 'select', id, name: p.name }, p.options.map((o) => el('option', {}, o)))]); },
    table: (p, k, r, s) => el('table', { 'data-slot': 'table' }, [el('thead', {}, el('tr', {}, p.columns.map((c) => el('th', { scope: 'col', 'data-align': c.align }, c.label)))), el('tbody', {}, get(s, p.bind).map((row) => el('tr', {}, p.columns.map((c) => el('td', { 'data-align': c.align }, c.as === 'badge' ? el('span', { 'data-slot': 'badge', 'data-variant': 'secondary' }, row[c.key]) : row[c.key])))))]),
    chart: (p, k, r, s) => {
      const data = get(s, p.bind), max = Math.max(...data.map((d) => d[1])), w = 320, h = 180, pad = 22, step = w / data.length, bw = step * 0.56;
      const g = svg('svg', { viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true' });
      data.forEach(([key, v], i) => { const bh = ((h - pad * 2) * v) / max, x = i * step + (step - bw) / 2; g.append(svg('rect', { class: v === max ? 'bar top' : 'bar', x, y: h - pad - bh, width: bw, height: bh, rx: 4 })); const t = svg('text', { x: x + bw / 2, y: h - 6, 'text-anchor': 'middle' }); t.textContent = key; g.append(t); });
      return el('figure', { 'data-slot': 'chart', role: 'img', 'aria-label': `${p.label}: ${data.map((d) => `${d[0]} ${d[1]}`).join(', ')}` }, g);
    },
  };
  function render(view, state, mount) {
    const r = (node) => { if (typeof node === 'string') return node; const [type, props = {}, kids = []] = node; const f = T[type]; if (!f) throw new Error(`${type} is not a catalogue component`); return f(props, typeof kids === 'string' ? kids : kids, r, state); };
    document.title = view.title;
    mount.replaceChildren(r(view.body));
  }
  globalThis.prismView = { render };
})();
