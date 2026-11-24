/**
 * The runtime of the design system (`prism-ui.js`, DK-54): what HTML alone does not do for the catalogue, written as
 * one classic script the build puts beside the page. A View runs inside one inlined document with no network
 * (holospace-shell view.mjs), so the script imports nothing and is loaded with <script src="prism-ui.js">.
 *
 * It holds no rule of the app (R1). It draws what the page gives it, moves focus, and turns a drag into one `ui:move`
 * event the page sends to the model. Each part below is a function whose source text is the script's text
 * (Function.prototype.toString returns it exactly), and a page carries only the parts its slots use.
 */

/** Always: the theme the frame chooses, tokens, elements and the shared helpers the other parts use. */
function core(ui) {
  const root = document.documentElement;
  // The frame's theme when its holospace sends it; until then the system's light or dark preference applies.
  addEventListener('message', (event) => {
    if (event.source !== parent || event.source === window) return;
    const mode = event.data && event.data.holospaceTheme;
    if (mode !== 'light' && mode !== 'dark' && mode !== 'immersive') return;
    root.dataset.themed = 'frame';
    root.classList.toggle('light', mode === 'light');
    root.classList.toggle('dark', mode !== 'light');
    root.classList.toggle('immersive', mode === 'immersive');
    dispatchEvent(new CustomEvent('ui:theme', { detail: mode }));
  });
  if (!root.classList.contains('light') && !root.classList.contains('dark')) {
    const dark = matchMedia('(prefers-color-scheme: dark)');
    const follow = () => { if (!root.classList.contains('light') && !root.dataset.themed) root.classList.toggle('dark', dark.matches); };
    follow();
    dark.addEventListener('change', follow);
  }
  ui.token = (name) => getComputedStyle(root).getPropertyValue(`--${String(name).replace(/^--/, '')}`).trim();
  ui.h = (tag, attrs, ...children) => {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
      if (value === false || value === null || value === undefined) continue;
      if (key === 'class') el.className = value;
      else if (key === 'text') el.textContent = value;
      else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value);
      else if (key === 'slot' || key === 'variant' || key === 'size' || key === 'from' || key === 'face' || key === 'rank' || key === 'suit' || key === 'tone') el.setAttribute(`data-${key}`, value === true ? '' : String(value));
      else el.setAttribute(key, value === true ? '' : String(value));
    }
    for (const child of children.flat()) if (child !== null && child !== undefined && child !== false) el.append(child instanceof Node ? child : String(child));
    return el;
  };
  // Elements are set up once the document is parsed, and then as they are added; ui itself exists at once, so the
  // page's own script can use ui.h and ui.toast as it starts.
  const inits = [];
  const seen = new WeakSet();
  let parsed = document.readyState !== 'loading';
  const setUp = (scope) => {
    for (const [selector, init] of inits) {
      const found = scope instanceof Element && scope.matches(selector) ? [scope] : [];
      for (const el of [...found, ...scope.querySelectorAll(selector)]) if (!seen.has(el)) { seen.add(el); init(el); }
    }
  };
  ui.each = (selector, init) => { inits.push([selector, init]); if (parsed) setUp(document); };
  const watch = () => {
    parsed = true;
    setUp(document);
    new MutationObserver((records) => { for (const r of records) for (const n of r.addedNodes) if (n instanceof Element) setUp(n); }).observe(root, { childList: true, subtree: true });
  };
  if (parsed) queueMicrotask(watch); else document.addEventListener('DOMContentLoaded', watch, { once: true });
  ui.reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function avatar(ui) {
  ui.each('[data-slot=avatar][data-name]', (el) => {
    if (el.childElementCount || el.textContent.trim()) return;
    const words = el.dataset.name.trim().split(/\s+/).filter(Boolean);
    el.textContent = words.slice(0, 2).map((w) => w[0]).join('');
  });
}

function dialog(ui) {
  document.addEventListener('click', (event) => {
    const opener = event.target.closest('[data-open]');
    if (opener) {
      const target = document.getElementById(opener.dataset.open);
      if (target && typeof target.showModal === 'function' && !target.open) { event.preventDefault(); target.showModal(); }
      return;
    }
    const closer = event.target.closest('[data-close]');
    if (closer) { const d = closer.closest('dialog'); if (d) { event.preventDefault(); d.close(closer.dataset.close || closer.value || ''); } return; }
    // A click on the backdrop, outside the dialog's box, closes it.
    const d = event.target;
    if (d instanceof HTMLDialogElement && d.open && (d.dataset.slot === 'dialog' || d.dataset.slot === 'sheet')) {
      const r = d.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) d.close();
    }
  });
}

function tabs(ui) {
  ui.each('[data-slot=tabs]', (box) => {
    const list = box.querySelector('[data-slot=tabs-list]');
    if (!list) return;
    list.setAttribute('role', 'tablist');
    if (!box.dataset.orientation) box.dataset.orientation = 'horizontal';
    const triggers = () => [...list.querySelectorAll('[data-slot=tabs-trigger]')];
    const select = (trigger, focus) => {
      for (const t of triggers()) {
        const on = t === trigger;
        t.setAttribute('aria-selected', String(on));
        t.dataset.state = on ? 'active' : 'inactive';
        t.tabIndex = on ? 0 : -1;
        const panel = document.getElementById(t.getAttribute('aria-controls'));
        if (panel) { panel.hidden = !on; panel.setAttribute('role', 'tabpanel'); panel.tabIndex = 0; if (t.id) panel.setAttribute('aria-labelledby', t.id); }
      }
      if (focus) trigger.focus();
      box.dispatchEvent(new CustomEvent('ui:tab', { bubbles: true, detail: trigger.getAttribute('aria-controls') }));
    };
    for (const t of triggers()) { t.setAttribute('role', 'tab'); t.type = 'button'; }
    select(triggers().find((t) => t.getAttribute('aria-selected') === 'true') || triggers()[0], false);
    list.addEventListener('click', (e) => { const t = e.target.closest('[data-slot=tabs-trigger]'); if (t) select(t, false); });
    list.addEventListener('keydown', (e) => {
      const all = triggers();
      const i = all.indexOf(document.activeElement);
      if (i < 0) return;
      const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      select(all[(next + all.length) % all.length], true);
    });
  });
}

function toggle(ui) {
  const set = (el, on) => { el.dataset.state = on ? 'on' : 'off'; el.setAttribute('aria-pressed', String(on)); };
  ui.each('[data-slot=toggle], [data-slot=toggle-group-item]', (el) => set(el, el.dataset.state === 'on' || el.getAttribute('aria-pressed') === 'true'));
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-slot=toggle], [data-slot=toggle-group-item]');
    if (!el || el.disabled) return;
    const group = el.closest('[data-slot=toggle-group]');
    if (group && group.dataset.type !== 'multiple') {
      for (const other of group.querySelectorAll('[data-slot=toggle-group-item]')) set(other, other === el);
    } else set(el, el.dataset.state !== 'on');
    (group || el).dispatchEvent(new CustomEvent('ui:toggle', { bubbles: true, detail: { value: el.value || el.dataset.value || null, on: el.dataset.state === 'on' } }));
  });
}

function tooltip(ui) {
  let tip = null;
  let owner = null;
  const hide = () => { if (tip) { tip.remove(); tip = null; } if (owner) { owner.removeAttribute('aria-describedby'); owner = null; } };
  const show = (el) => {
    hide();
    owner = el;
    tip = ui.h('div', { slot: 'tooltip', role: 'tooltip', id: 'prism-tooltip', text: el.dataset.tooltip });
    document.body.append(tip);
    el.setAttribute('aria-describedby', 'prism-tooltip');
    const a = el.getBoundingClientRect();
    const b = tip.getBoundingClientRect();
    const top = a.top - b.height - 6 < 4 ? a.bottom + 6 : a.top - b.height - 6;
    tip.style.top = `${Math.round(top)}px`;
    tip.style.left = `${Math.round(Math.min(Math.max(4, a.left + a.width / 2 - b.width / 2), innerWidth - b.width - 4))}px`;
  };
  const near = (e) => e.target instanceof Element && e.target.closest('[data-tooltip]');
  document.addEventListener('pointerover', (e) => { const el = near(e); if (el && el !== owner) show(el); else if (!el && owner) hide(); });
  document.addEventListener('focusin', (e) => { const el = near(e); if (el) show(el); });
  document.addEventListener('focusout', hide);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  addEventListener('scroll', hide, true);
}

function toast(ui) {
  let box = null;
  ui.toast = (message, options) => {
    const { variant = 'default', duration = 4000 } = options || {};
    if (!box) { box = ui.h('div', { slot: 'toaster', role: 'region', 'aria-live': 'polite', 'aria-label': 'Notifications' }); document.body.append(box); }
    const item = ui.h('div', { slot: 'toast', variant, text: String(message) });
    box.append(item);
    setTimeout(() => item.remove(), duration);
    return item;
  };
}

function chart(ui) {
  const NS = 'http://www.w3.org/2000/svg';
  const s = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text !== undefined) e.textContent = text; return e; };
  const parse = (text) => String(text || '').split(',').map((p) => { const i = p.lastIndexOf(':'); return [p.slice(0, i).trim(), Number(p.slice(i + 1))]; }).filter(([k, v]) => k && Number.isFinite(v));
  const draw = (fig) => {
    const data = parse(fig.dataset.values);
    // Numbers as the page asks: data-currency="EUR" for money, data-suffix for a unit; compact past 10,000.
    const lang = document.documentElement.lang || undefined;
    const money = fig.dataset.currency ? { full: new Intl.NumberFormat(lang, { style: 'currency', currency: fig.dataset.currency, maximumFractionDigits: 0 }), compact: new Intl.NumberFormat(lang, { style: 'currency', currency: fig.dataset.currency, maximumFractionDigits: 1, notation: 'compact' }) } : null;
    const short = (v) => (money ? (Math.abs(v) >= 10000 ? money.compact : money.full).format(v) : (Math.abs(v) >= 10000 ? `${Math.round(v / 1000)}k` : String(Math.round(v * 100) / 100))) + (fig.dataset.suffix || '');
    fig.setAttribute('role', 'img');
    const out = [];
    if (data.length === 0) { fig.replaceChildren(); return; }
    const type = fig.dataset.type || 'bar';
    if (type === 'spark') {
      const w = Math.max(80, Math.round(fig.clientWidth || 240)), h = 48;
      const vals = data.map((d) => d[1]);
      const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
      const pts = vals.map((v, i) => [(w * i) / Math.max(1, vals.length - 1), 4 + (h - 8) * (1 - (v - lo) / span)]);
      const svg = s('svg', { viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true', preserveAspectRatio: 'none' });
      const defs = s('defs', {});
      const grad = s('linearGradient', { id: 'prism-spark-fade', x1: 0, y1: 0, x2: 0, y2: 1 });
      grad.append(s('stop', { offset: '0', class: 'fade-top' }), s('stop', { offset: '1', class: 'fade-bottom' }));
      defs.append(grad);
      svg.append(defs, s('path', { class: 'area', d: `M 0 ${h} ${pts.map((p) => `L ${p[0]} ${p[1]}`).join(' ')} L ${w} ${h} Z` }), s('path', { class: 'line', d: pts.map((p, i) => `${i ? 'L' : 'M'} ${p[0]} ${p[1]}`).join(' ') }));
      out.push(svg);
    } else if (type === 'donut') {
      const total = data.reduce((n, d) => n + Math.max(0, d[1]), 0) || 1;
      const svg = s('svg', { viewBox: '0 0 120 120', 'aria-hidden': 'true' });
      let angle = -Math.PI / 2;
      data.forEach(([, v], i) => {
        const a = (Math.max(0, v) / total) * Math.PI * 2;
        const large = a > Math.PI ? 1 : 0;
        const p = (r, t) => `${60 + r * Math.cos(t)} ${60 + r * Math.sin(t)}`;
        const end = angle + Math.min(a, Math.PI * 2 - 0.0001);
        svg.append(s('path', { class: `s${i % 5}`, d: `M ${p(54, angle)} A 54 54 0 ${large} 1 ${p(54, end)} L ${p(34, end)} A 34 34 0 ${large} 0 ${p(34, angle)} Z` }));
        angle = end;
      });
      svg.append(s('text', { x: 60, y: 64, 'text-anchor': 'middle', style: 'font-size:14px;font-weight:600' }, short(total)));
      const legend = document.createElement('div');
      legend.className = 'legend';
      legend.setAttribute('aria-hidden', 'true');
      data.forEach(([k, v], i) => { const item = document.createElement('span'); const dot = document.createElement('i'); dot.className = `s${i % 5}`; dot.style.background = `var(--chart-${(i % 5) + 1})`; item.append(dot, `${k} ${short(v)}`); legend.append(item); });
      out.push(svg, legend);
    } else {
      // One unit of the drawing is one pixel of the figure, so labels keep their size at every width.
      const w = Math.max(160, Math.round(fig.clientWidth || 360)), h = Math.round(Math.min(260, Math.max(160, w * 0.5))), padX = 8, padTop = 20, padBottom = 24;
      const max = Math.max(...data.map((d) => d[1]), 0) || 1;
      const svg = s('svg', { viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true' });
      const y = (v) => padTop + (h - padTop - padBottom) * (1 - v / max);
      for (let g = 0; g <= 3; g++) svg.append(s('line', { class: 'grid', x1: 0, x2: w, y1: y((max * g) / 3), y2: y((max * g) / 3), 'stroke-dasharray': '3 4' }));
      const step = (w - padX * 2) / data.length;
      if (type === 'line') {
        const pts = data.map(([, v], i) => [padX + step * i + step / 2, y(v)]);
        svg.append(s('path', { class: 'area', d: `M ${pts[0][0]} ${y(0)} ${pts.map((p) => `L ${p[0]} ${p[1]}`).join(' ')} L ${pts[pts.length - 1][0]} ${y(0)} Z` }));
        svg.append(s('path', { class: 'line', d: pts.map((p, i) => `${i ? 'L' : 'M'} ${p[0]} ${p[1]}`).join(' ') }));
        const every = Math.max(1, Math.ceil((Math.max(...data.map((d) => d[0].length)) * 7) / step));
        pts.forEach((p, i) => { svg.append(s('circle', { class: 'mark top', cx: p[0], cy: p[1], r: 3 })); if (i % every === 0) svg.append(s('text', { x: p[0], y: h - 6, 'text-anchor': 'middle' }, data[i][0])); });
      } else {
        const bw = Math.min(48, step * 0.6);
        data.forEach(([k, v], i) => {
          const x = padX + step * i + (step - bw) / 2;
          svg.append(s('rect', { class: v === max ? 'mark top' : 'mark', x, y: y(Math.max(0, v)), width: bw, height: Math.max(0, y(0) - y(Math.max(0, v))), rx: 4 }));
          svg.append(s('text', { x: x + bw / 2, y: y(Math.max(0, v)) - 6, 'text-anchor': 'middle' }, short(v)));
          svg.append(s('text', { x: x + bw / 2, y: h - 6, 'text-anchor': 'middle' }, k));
        });
      }
      out.push(svg);
    }
    fig.replaceChildren(...out);
  };
  ui.each('[data-slot=chart]', (fig) => {
    draw(fig);
    new MutationObserver(() => draw(fig)).observe(fig, { attributes: true, attributeFilter: ['data-values', 'data-type', 'data-currency'] });
    let width = fig.clientWidth;
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (Math.abs(fig.clientWidth - width) > 4) { width = fig.clientWidth; draw(fig); } }).observe(fig);
  });
}

function board(ui) {
  ui.each('[data-slot=board]', (grid) => {
    if (!grid.hasAttribute('role')) grid.setAttribute('role', 'group');
    const size = Number(grid.dataset.size) || 8;
    const cells = () => [...grid.querySelectorAll('[data-slot=board-cell]')];
    const shade = () => {
      if (grid.dataset.pattern !== 'checker') return;
      cells().forEach((c, i) => { const r = Math.floor(i / size); const f = i % size; if ((r + f) % 2 === 1) c.dataset.shade = 'dark'; else delete c.dataset.shade; });
    };
    const rove = () => {
      const all = cells();
      if (all.length === 0) return;
      if (!all.some((c) => c.tabIndex === 0)) all.forEach((c, i) => { c.tabIndex = i === 0 ? 0 : -1; });
    };
    shade();
    rove();
    new MutationObserver(() => { shade(); rove(); }).observe(grid, { childList: true });
    grid.addEventListener('focusin', (e) => { if (e.target.dataset.slot === 'board-cell') for (const c of cells()) c.tabIndex = c === e.target ? 0 : -1; });
    grid.addEventListener('keydown', (e) => {
      const all = cells();
      const i = all.indexOf(document.activeElement);
      if (i < 0) return;
      const move = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: size, ArrowUp: -size }[e.key];
      if (move === undefined) return;
      const j = i + move;
      if (j < 0 || j >= all.length || (Math.abs(move) === 1 && Math.floor(j / size) !== Math.floor(i / size))) return;
      e.preventDefault();
      all[j].focus();
    });
  });
}

function pile(ui) {
  const SUITS = { spades: '♠', hearts: '♥', diamonds: '♦', clubs: '♣' };
  const NAMES = { A: 'Ace', J: 'Jack', Q: 'Queen', K: 'King' };
  const face = (card) => {
    if (card.dataset.face !== 'up') {
      card.replaceChildren();
      if (!card.hasAttribute('aria-label') || card.dataset.named === 'ui') { card.setAttribute('aria-label', 'Face-down card'); card.dataset.named = 'ui'; }
      return;
    }
    const suit = SUITS[card.dataset.suit] || '';
    const rank = card.dataset.rank || '';
    const corner = ui.h('span', { class: 'corner', 'aria-hidden': 'true' }, ui.h('span', null, rank), ui.h('span', null, suit));
    card.replaceChildren(corner, ui.h('span', { class: 'pip', 'aria-hidden': 'true' }, suit));
    // The name starts with what the corner shows, so the visible text is in it (WCAG 2.5.3).
    if (!card.hasAttribute('aria-label') || card.dataset.named === 'ui') { card.setAttribute('aria-label', NAMES[rank] ? `${rank}, ${NAMES[rank]} of ${card.dataset.suit}` : `${rank} of ${card.dataset.suit}`); card.dataset.named = 'ui'; }
  };
  ui.each('[data-slot=playing-card]', (card) => {
    face(card);
    new MutationObserver(() => face(card)).observe(card, { attributes: true, attributeFilter: ['data-face', 'data-rank', 'data-suit'] });
  });
  const pileOf = (el) => el && el.closest('[data-slot=pile]');
  const indexIn = (card) => [...pileOf(card).querySelectorAll(':scope > [data-slot=playing-card]')].indexOf(card);
  const send = (fromCard, toPile) => {
    const from = pileOf(fromCard);
    if (!from || !toPile || from === toPile) return;
    const cards = [...from.querySelectorAll(':scope > [data-slot=playing-card]')].slice(indexIn(fromCard));
    document.dispatchEvent(new CustomEvent('ui:move', { detail: { from: from.id, to: toPile.id, index: indexIn(fromCard), count: cards.length } }));
  };
  // Keyboard and click: Enter or a click picks a face-up card (and the cards on it); the next on another pile drops them.
  let picked = null;
  let say = null;
  const announce = (text) => { if (!say) { say = ui.h('div', { class: 'sr-only', 'aria-live': 'polite' }); say.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap'; document.body.append(say); } say.textContent = text; };
  const unpick = () => { if (picked) delete picked.dataset.picked; picked = null; };
  ui.unpick = unpick;
  document.addEventListener('click', (e) => {
    if (dragged) return;
    const card = e.target.closest('[data-slot=playing-card]');
    const target = pileOf(e.target);
    if (picked && target && target !== pileOf(picked)) { const p = picked; unpick(); send(p, target); return; }
    if (card && card.dataset.face === 'up') {
      if (picked === card) { unpick(); return; }
      unpick();
      picked = card;
      card.dataset.picked = '';
      announce(`${card.getAttribute('aria-label')} picked. Choose where it goes, or press Escape.`);
      document.dispatchEvent(new CustomEvent('ui:pick', { detail: { from: pileOf(card).id, index: indexIn(card) } }));
    } else if (!target) unpick();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') unpick(); });
  // Drag with a pointer: the card and those on it follow as a ghost; dropping on a pile sends the move.
  let dragged = null;
  let ghost = null;
  let start = null;
  let over = null;
  document.addEventListener('pointerdown', (e) => {
    const card = e.target.closest('[data-slot=playing-card]');
    if (!card || card.dataset.face !== 'up' || e.button !== 0) return;
    start = { card, x: e.clientX, y: e.clientY, id: e.pointerId };
  });
  document.addEventListener('pointermove', (e) => {
    if (!start || e.pointerId !== start.id) return;
    if (!dragged) {
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return;
      dragged = start.card;
      unpick();
      const from = pileOf(dragged);
      const cards = [...from.querySelectorAll(':scope > [data-slot=playing-card]')].slice(indexIn(dragged));
      const r = dragged.getBoundingClientRect();
      ghost = ui.h('div', { slot: 'card-ghost', 'aria-hidden': 'true' });
      ghost.style.width = `${r.width}px`;
      for (const c of cards) { const copy = c.cloneNode(true); copy.removeAttribute('id'); ghost.append(copy); c.dataset.dragging = ''; }
      start.dx = e.clientX - r.left;
      start.dy = e.clientY - r.top;
      document.body.append(ghost);
    }
    ghost.style.transform = `translate(${Math.round(e.clientX - start.dx)}px, ${Math.round(e.clientY - start.dy)}px)`;
    const under = pileOf(document.elementsFromPoint(e.clientX, e.clientY).find((el) => !ghost.contains(el) && pileOf(el)));
    if (under !== over) { if (over) delete over.dataset.drop; over = under && under !== pileOf(dragged) ? under : null; if (over) over.dataset.drop = ''; }
  });
  const end = (e) => {
    if (!start || e.pointerId !== start.id) return;
    if (dragged) {
      for (const c of document.querySelectorAll('[data-dragging]')) delete c.dataset.dragging;
      if (ghost) ghost.remove();
      if (over) { delete over.dataset.drop; send(dragged, over); }
      const was = dragged;
      setTimeout(() => { if (dragged === was) dragged = null; }, 0);
    }
    start = null; ghost = null; over = null;
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);
}

function scroll(ui) {
  ui.each('[data-slot=scroll-area][data-stick=bottom]', (area) => {
    const stick = () => { area.scrollTop = area.scrollHeight; };
    stick();
    new MutationObserver(stick).observe(area, { childList: true, subtree: true, characterData: true });
  });
}

function autosize(ui) {
  ui.each('textarea[data-autosize]', (area) => {
    if (CSS.supports('field-sizing', 'content')) return;
    const grow = () => { area.style.height = 'auto'; area.style.height = `${area.scrollHeight}px`; };
    area.addEventListener('input', grow);
    grow();
  });
}

function composer(ui) {
  ui.each('[data-slot=composer]', (form) => {
    form.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.target.tagName !== 'TEXTAREA') return;
      e.preventDefault();
      form.requestSubmit();
    });
  });
}

function popover(ui) {
  document.addEventListener('toggle', (e) => {
    const pop = e.target;
    if (!(pop instanceof HTMLElement) || pop.dataset.slot !== 'popover' || e.newState !== 'open') return;
    const invoker = document.querySelector(`[popovertarget="${CSS.escape(pop.id)}"]`);
    if (!invoker) return;
    const a = invoker.getBoundingClientRect();
    const b = pop.getBoundingClientRect();
    const top = a.bottom + 6 + b.height > innerHeight ? a.top - b.height - 6 : a.bottom + 6;
    pop.style.top = `${Math.round(Math.max(4, top))}px`;
    pop.style.left = `${Math.round(Math.min(Math.max(4, a.left), innerWidth - b.width - 4))}px`;
  }, true);
}

/** Every part, by name; `core` is in every page's script. */
export const RUNTIME_PARTS = Object.freeze({ core, avatar, dialog, tabs, toggle, tooltip, toast, chart, board, pile, scroll, autosize, composer, popover });

/**
 * The text of `prism-ui.js` for the named parts: core first, then the rest in RUNTIME_PARTS order, so the same set
 * gives the same bytes. `ui` is frozen as `globalThis.ui` once every part has added to it.
 */
export function runtimeScript(names) {
  const want = new Set(['core', ...names]);
  const parts = Object.entries(RUNTIME_PARTS).filter(([name]) => want.has(name));
  return `// Written by prism-code build: the design system's runtime (prism.design/1). Do not edit; the build writes it again.
// It draws what the page gives it and sends what the person does to the page; every rule is the model's.
(() => {
  'use strict';
  const ui = {};
  const parts = [
${parts.map(([, f]) => `    ${f.toString()}`).join(',\n')}
  ];
  for (const part of parts) part(ui);
  globalThis.ui = Object.freeze(ui);
})();
`;
}
