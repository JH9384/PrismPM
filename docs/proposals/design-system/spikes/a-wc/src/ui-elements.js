// Spike A: shadcn's look as custom elements with shadow DOM. Tokens pierce the shadow boundary as CSS variables;
// everything else is sealed inside each element.
(() => {
  const ring = 'outline:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--ring) 50%,transparent);border-color:var(--ring)';
  const sheet = (css) => { const s = new CSSStyleSheet(); s.replaceSync(css); return s; };
  const BUTTON = sheet(`:host{display:inline-flex}button{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:var(--space-2);height:2.25rem;padding:0 var(--space-4);border-radius:var(--radius-md);font-family:var(--font-sans);font-size:var(--text-sm);font-weight:var(--weight-medium);background:var(--primary);color:var(--primary-foreground);box-shadow:var(--shadow-xs);cursor:pointer;transition:background-color var(--duration) var(--ease)}
button:hover{background:var(--primary-hover)}button:focus-visible{${ring}}
:host([variant=outline]) button{background:var(--background);color:var(--foreground);border:1px solid var(--border)}:host([variant=outline]) button:hover{background:var(--accent)}
:host([size=sm]) button{height:2rem;padding:0 var(--space-3)}`);
  const BADGE = sheet(`:host{display:inline-flex;align-items:center;border:1px solid transparent;border-radius:var(--radius-md);padding:2px var(--space-2);font-size:var(--text-xs);font-weight:var(--weight-medium);line-height:var(--leading-xs);background:var(--secondary);color:var(--secondary-foreground)}
:host([variant=success]){background:var(--success-subtle);color:var(--success);border-color:var(--success-border)}`);
  const CARD = sheet(`:host{display:flex;flex-direction:column;gap:var(--space-6);padding:var(--space-6) 0;background:var(--card);color:var(--card-foreground);border:1px solid var(--border);border-radius:var(--radius-xl);box-shadow:var(--shadow-sm)}
header{display:grid;gap:6px;padding:0 var(--space-6)}h2{margin:0;font-size:inherit;font-weight:var(--weight-semibold);line-height:1}p{margin:0;color:var(--muted-foreground);font-size:var(--text-sm)}.content{padding:0 var(--space-6)}header:empty{display:none}`);
  const FIELD = sheet(`:host{display:grid;gap:var(--space-2)}label{font-size:var(--text-sm);font-weight:var(--weight-medium);line-height:1}
input,select{box-sizing:border-box;width:100%;height:2.25rem;padding:var(--space-1) var(--space-3);border:1px solid var(--input);border-radius:var(--radius-md);background:transparent;color:inherit;font:inherit;font-size:var(--text-sm);box-shadow:var(--shadow-xs)}
input:focus-visible,select:focus-visible{${ring}}option{background:var(--popover);color:var(--popover-foreground)}
:host([error]) label,.error{color:var(--destructive)}:host([error]) input{border-color:var(--destructive)}.error{font-size:var(--text-sm);margin:0}`);
  const CHART = sheet(`:host{display:block}svg{display:block;width:100%;height:auto}.bar{fill:var(--chart-2)}.top{fill:var(--chart-1)}text{fill:var(--muted-foreground);font-size:12px;font-family:var(--font-sans)}`);

  class Base extends HTMLElement { root(s) { const r = this.attachShadow({ mode: 'open' }); r.adoptedStyleSheets = [s]; return r; } }
  customElements.define('ui-button', class extends Base {
    static formAssociated = true;
    connectedCallback() { if (this.shadowRoot) return; const i = this.attachInternals(); const r = this.root(BUTTON); const b = document.createElement('button'); b.type = 'button'; b.append(document.createElement('slot')); r.append(b); b.addEventListener('click', () => { if (this.getAttribute('type') === 'submit') i.form?.requestSubmit(); }); }
  });
  customElements.define('ui-badge', class extends Base { connectedCallback() { if (!this.shadowRoot) this.root(BADGE).append(document.createElement('slot')); } });
  customElements.define('ui-card', class extends Base {
    connectedCallback() {
      if (this.shadowRoot) return; const r = this.root(CARD); const h = document.createElement('header');
      if (this.hasAttribute('heading')) { const t = document.createElement('h2'); t.textContent = this.getAttribute('heading'); h.append(t); }
      if (this.hasAttribute('description')) { const d = document.createElement('p'); d.textContent = this.getAttribute('description'); h.append(d); }
      const c = document.createElement('div'); c.className = 'content'; c.append(document.createElement('slot')); r.append(h, c);
    }
  });
  customElements.define('ui-field', class extends Base {
    static formAssociated = true;
    connectedCallback() {
      if (this.shadowRoot) return; const i = this.attachInternals(); const r = this.root(FIELD);
      const l = document.createElement('label'); l.textContent = this.getAttribute('label'); l.htmlFor = 'x';
      const options = this.getAttribute('options');
      const input = document.createElement(options ? 'select' : 'input'); input.id = 'x';
      if (options) for (const o of options.split(',')) input.append(new Option(o)); else input.value = this.getAttribute('value') ?? '';
      r.append(l, input);
      const err = this.getAttribute('error');
      if (err) { const e = document.createElement('p'); e.className = 'error'; e.id = 'e'; e.textContent = err; input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', 'e'); r.append(e); }
      const sync = () => i.setFormValue(input.value); input.addEventListener('input', sync); sync();
    }
  });
  customElements.define('ui-chart', class extends Base {
    connectedCallback() {
      if (this.shadowRoot) return; const r = this.root(CHART); const ns = 'http://www.w3.org/2000/svg'; const mk = (t, a) => { const e = document.createElementNS(ns, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
      const data = this.getAttribute('values').split(',').map((p) => { const [k, v] = p.split(':'); return [k, +v]; }); const max = Math.max(...data.map((d) => d[1])); const w = 320, h = 180, pad = 22, step = w / data.length, bw = step * 0.56;
      const s = mk('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': this.getAttribute('label') });
      data.forEach(([k, v], i) => { const bh = ((h - pad * 2) * v) / max, x = i * step + (step - bw) / 2; s.append(mk('rect', { class: v === max ? 'bar top' : 'bar', x, y: h - pad - bh, width: bw, height: bh, rx: 4 })); const t = mk('text', { x: x + bw / 2, y: h - 6, 'text-anchor': 'middle' }); t.textContent = k; s.append(t); });
      r.append(s);
    }
  });
})();
