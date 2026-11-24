// The on-screen editor's agent in the app's page (DK-53). A host adds it to the page as it shows the page for
// editing (embed.mjs, editAgent), and never writes it to a file; `build` never sees it, so no holo carries it.
// It has the page's own powers and no more: it reaches the editor only by postMessage to the frame's parent, at
// EDITOR, and acts only on a message from that window, at that origin, that the protocol accepts. While editing is
// off it does nothing but say it is here. It is one function that refers to nothing outside it, so a host can carry
// it inline, as a holospace carries a View's scripts.
//
// EDITOR is the parent's origin. MAP is the page's elements as index.html holds them, in document order:
// { tag, id, classes, text }, `text` the element's own plain text in the file when it has one (source.mjs).
export function agent(EDITOR, MAP, { checked, message }) {
  const SELF = 'prism-edit-agent';
  const host = window.parent !== window ? window.parent : null;
  const send = (type, fields) => host?.postMessage(message(type, fields), EDITOR);

  // ---- which element of the file each element of the page is --------------------------------------------------
  const indexOf = new WeakMap();
  const byIndex = [];
  const decode = (s) => {
    const t = document.createElement('textarea');
    t.innerHTML = s;
    return t.value;
  };
  // The file's text after a change the editor writes: escaped as source.mjs escapes it.
  const fileText = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const fits = (el, entry) => el.tagName.toLowerCase() === entry.tag && (el.id || null) === entry.id && entry.classes.every((c) => el.classList.contains(c));
  (function align() {
    let j = 0;
    for (const el of document.querySelectorAll('*')) {
      if (el.id === SELF || j >= MAP.length) continue;
      let k = j;
      while (k < MAP.length && k < j + 6 && !fits(el, MAP[k])) k++;
      if (k < MAP.length && fits(el, MAP[k])) {
        indexOf.set(el, k);
        byIndex[k] = el;
        j = k + 1;
      }
    }
  })();

  // ---- what an element is, in words a person uses --------------------------------------------------------------
  const NAMES = { h1: 'Heading', h2: 'Heading', h3: 'Heading', h4: 'Heading', p: 'Text', span: 'Text', b: 'Text', strong: 'Text', em: 'Text', small: 'Text', label: 'Label', button: 'Button', a: 'Link', img: 'Image', input: 'Field', textarea: 'Field', select: 'Choice', ul: 'List', ol: 'List', li: 'List item', header: 'Top bar', footer: 'Bottom bar', nav: 'Menu', main: 'Main area', section: 'Section', aside: 'Side panel', form: 'Form', svg: 'Icon', table: 'Table', div: 'Box' };
  const nameOf = (el) => NAMES[el.tagName.toLowerCase()] ?? 'Element';
  const CLASS = /^[A-Za-z_-][A-Za-z0-9_-]*$/;
  const own = (el) => (el.id && CLASS.test(el.id) ? `#${el.id}` : el.tagName.toLowerCase() + [...el.classList].filter((c) => CLASS.test(c)).map((c) => `.${c}`).join(''));
  const PROBE = { color: 'rgb(1, 2, 3)', 'background-color': 'rgb(4, 5, 6)', 'font-size': '13.37px', 'padding-top': '3.21px', 'border-top-left-radius': '4.32px', 'font-weight': '900' };

  const chosen = new WeakMap();
  /**
   * The selector a style rule for `el` should use: the simplest of its own that wins over the page's rules, found
   * once per element by trying each with a probe rule. Transitions are off while probing and until the page's own
   * style is back, so the probe never shows: no value of it is ever a start of a transition.
   */
  function selectorFor(el) {
    if (!chosen.has(el)) chosen.set(el, probeSelector(el));
    return chosen.get(el);
  }
  function probeSelector(el) {
    const candidates = [own(el)];
    let parent = el.parentElement;
    let chain = own(el);
    for (let depth = 0; parent && parent !== document.documentElement && depth < 3; depth++, parent = parent.parentElement) {
      chain = `${own(parent)} > ${chain}`;
      candidates.push(chain);
    }
    const probe = new CSSStyleSheet();
    // A copy: adoptedStyleSheets is a live array, and the probe must leave nothing behind.
    const before = [...document.adoptedStyleSheets];
    try {
      for (const candidate of candidates) {
        // Transitions off while probing, so a computed value is the rule's and not a step on the way to it.
        probe.replaceSync(`* { transition: none !important; } ${candidate.replaceAll(' > ', '>')} { color: ${PROBE.color}; background-color: ${PROBE['background-color']}; font-size: ${PROBE['font-size']}; padding: ${PROBE['padding-top']}; border-radius: ${PROBE['border-top-left-radius']}; font-weight: 900; }`);
        document.adoptedStyleSheets = [...before, probe];
        const cs = getComputedStyle(el);
        const wins = Object.entries(PROBE).every(([p, v]) => cs.getPropertyValue(p) === v);
        if (wins) return candidate;
      }
    } finally {
      probe.replaceSync('* { transition: none !important; }');
      document.adoptedStyleSheets = [...before, probe];
      getComputedStyle(el).backgroundColor;
      document.adoptedStyleSheets = before;
    }
    return candidates.at(-1);
  }

  const rectOf = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  };

  /** True when the element's text is the text index.html gives it: then a change in place is a change to the file. */
  function editableText(el) {
    const k = indexOf.get(el);
    if (k === undefined || MAP[k].text === null || el.childElementCount > 0) return false;
    return el.textContent.trim() === decode(MAP[k].text).trim();
  }

  // ---- the outlines, drawn in a closed shadow root so the page's styles cannot reach them -----------------------
  let layer = null;
  let hoverBox = null;
  let pickBox = null;
  function draw() {
    if (layer) return;
    layer = document.createElement('div');
    layer.id = SELF;
    const root = layer.attachShadow({ mode: 'closed' });
    const style = new CSSStyleSheet();
    style.replaceSync(`:host { all: initial; } .box { position: fixed; pointer-events: none; z-index: 2147483647; border-radius: 3px; transition: all 60ms ease-out; display: none; } .hover { outline: 1.5px dashed #7c8cff; outline-offset: 1px; } .pick { outline: 2px solid #5b6cff; outline-offset: 2px; box-shadow: 0 0 0 9999px rgb(10 12 40 / .06); } @media (prefers-reduced-motion: reduce) { .box { transition: none; } }`);
    root.adoptedStyleSheets = [style];
    hoverBox = Object.assign(document.createElement('div'), { className: 'box hover' });
    pickBox = Object.assign(document.createElement('div'), { className: 'box pick' });
    root.append(hoverBox, pickBox);
    document.documentElement.append(layer);
  }
  const place = (box, el) => {
    if (!box) return;
    if (!el) {
      box.style.display = 'none';
      return;
    }
    const r = el.getBoundingClientRect();
    Object.assign(box.style, { display: 'block', left: `${r.x}px`, top: `${r.y}px`, width: `${r.width}px`, height: `${r.height}px` });
  };

  // ---- editing ---------------------------------------------------------------------------------------------------
  let on = false;
  let picked = null;
  let editing = null;
  const overlay = new CSSStyleSheet();
  let reloading = Promise.resolve();

  function report(el) {
    const k = indexOf.get(el) ?? -1;
    const selector = selectorFor(el);
    // Read the values the rules give, not a step of a transition on the way to them.
    const still = new CSSStyleSheet();
    still.replaceSync('* { transition: none !important; }');
    const sheets = [...document.adoptedStyleSheets];
    document.adoptedStyleSheets = [...sheets, still];
    const cs = { ...Object.fromEntries(['fontSize', 'paddingTop', 'borderTopLeftRadius', 'color', 'backgroundColor', 'fontWeight', 'display'].map((k) => [k, getComputedStyle(el)[k]])) };
    document.adoptedStyleSheets = sheets;
    const editable = editableText(el);
    last = {
      index: k,
      tag: el.tagName.toLowerCase(),
      label: nameOf(el),
      selector,
      count: document.querySelectorAll(selector.replaceAll(' > ', '>')).length,
      text: editable ? el.textContent.trim() : null,
      editable,
      drawn: k !== -1 && (editable || MAP[k].text === null) ? 'page' : 'script',
      rect: rectOf(el),
      styles: { 'font-size': cs.fontSize, padding: cs.paddingTop, 'border-radius': cs.borderTopLeftRadius, color: cs.color, 'background-color': cs.backgroundColor, 'font-weight': cs.fontWeight, display: cs.display, rem: getComputedStyle(document.documentElement).fontSize },
    };
    send('select', last);
  }

  // A click opens the words of a text element for typing at once; a pick from the keyboard waits for Enter, so the
  // arrow keys move between elements.
  function pick(el, { caret = null, type = true } = {}) {
    stopEditing(true);
    picked = el;
    place(pickBox, el);
    place(hoverBox, null);
    if (!el) {
      send('deselect', {});
      return;
    }
    report(el);
    if (type && editableText(el)) startEditing(el, caret);
  }

  function startEditing(el, caret) {
    editing = { el, before: el.textContent };
    el.contentEditable = 'plaintext-only';
    if (el.contentEditable !== 'plaintext-only') el.contentEditable = 'true';
    el.spellcheck = false;
    el.focus({ preventScroll: true });
    const range = caret ?? (() => {
      const r = document.createRange();
      r.selectNodeContents(el);
      r.collapse(false);
      return r;
    })();
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }

  function stopEditing(commit) {
    if (!editing) return;
    const { el, before } = editing;
    editing = null;
    el.removeAttribute('contenteditable');
    el.removeAttribute('spellcheck');
    const text = el.textContent.replace(/\s+/g, ' ').trim();
    if (!commit || text === '' || text === before.trim()) {
      el.textContent = before;
      return;
    }
    el.textContent = before.replace(before.trim(), text);
    const k = indexOf.get(el);
    if (k !== undefined) {
      MAP[k].text = fileText(text);
      send('text', { index: k, text });
    }
  }

  const inside = (target) => target instanceof Element && target.id !== SELF;
  const block = (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  addEventListener('pointermove', (event) => {
    if (!on || editing?.el.contains(event.target)) return;
    const el = inside(event.target) ? event.target : null;
    if (el === picked) return place(hoverBox, null);
    place(hoverBox, el);
  }, { capture: true, passive: true });

  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick', 'contextmenu', 'dragstart', 'touchstart']) {
    addEventListener(type, (event) => {
      if (!on) return;
      if (editing && editing.el.contains(event.target)) {
        event.stopImmediatePropagation();
        return;
      }
      block(event);
      if (type === 'click' && inside(event.target)) {
        const caret = document.caretRangeFromPoint?.(event.clientX, event.clientY) ?? null;
        pick(event.target, { caret });
      }
    }, { capture: true, passive: false });
  }

  addEventListener('keydown', (event) => {
    if (!on) return;
    place(hoverBox, null);
    if (editing) {
      event.stopImmediatePropagation();
      // Undo and redo are the page's while nothing has been typed here, and the text's once something has.
      const undoKey = (event.ctrlKey || event.metaKey) && ['z', 'Z', 'y'].includes(event.key);
      if (undoKey && editing.el.textContent === editing.before) {
        event.preventDefault();
        send('key', { key: event.key.toLowerCase(), mod: true, shift: event.shiftKey });
        return;
      }
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        stopEditing(true);
        if (picked) report(picked);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        stopEditing(false);
      }
      return;
    }
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key;
    if (mod && (key === 'z' || key === 'Z' || key === 'y')) {
      block(event);
      send('key', { key: key.toLowerCase(), mod: true, shift: event.shiftKey });
      return;
    }
    if (key === 'Escape') {
      block(event);
      if (picked) pick(null);
      else send('key', { key: 'Escape', mod: false, shift: false });
      return;
    }
    if (key === 'Tab') {
      // Focus moves as the page gives it; what gets focus is picked.
      event.stopImmediatePropagation();
      return;
    }
    if (picked && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter'].includes(key)) {
      block(event);
      const next = key === 'ArrowUp' ? picked.parentElement : key === 'ArrowDown' ? picked.firstElementChild : key === 'ArrowLeft' ? picked.previousElementSibling : key === 'ArrowRight' ? picked.nextElementSibling : null;
      if (key === 'Enter' && editableText(picked)) startEditing(picked, null);
      else if (next && next !== document.documentElement && next.id !== SELF) pick(next, { type: false });
      return;
    }
    event.stopImmediatePropagation();
  }, { capture: true });

  addEventListener('focusin', (event) => {
    if (on && !editing && inside(event.target) && event.target !== picked && event.target !== document.body) pick(event.target, { type: false });
  }, { capture: true });

  let queued = false;
  let last = null;
  // A scroll or a resize moves the editor's panel with the picked element.
  const follow = () => {
    if (queued || !on) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      if (picked?.isConnected && last) {
        place(pickBox, picked);
        send('select', { ...last, rect: rectOf(picked) });
      }
    });
  };
  addEventListener('scroll', follow, { capture: true, passive: true });
  addEventListener('resize', follow, { passive: true });

  // ---- what the editor asks ----------------------------------------------------------------------------------------
  function reloadStylesheet(path) {
    const links = [...document.querySelectorAll('link[rel~="stylesheet"]')].filter((l) => new URL(l.href).pathname.replace(/^\//, '') === path);
    reloading = Promise.all(links.map((old) => new Promise((done) => {
      const fresh = old.cloneNode();
      fresh.href = `${path}?v=${Date.now()}`;
      fresh.addEventListener('load', () => {
        old.remove();
        done();
      }, { once: true });
      fresh.addEventListener('error', () => {
        fresh.remove();
        done();
      }, { once: true });
      old.after(fresh);
    })));
    return reloading;
  }

  addEventListener('message', async (event) => {
    if (event.source !== host || event.origin !== EDITOR) return;
    const m = checked('toPage', event.data);
    if (!m) return;
    if (m.type === 'mode') {
      on = m.on;
      if (on) {
        draw();
        if (!document.adoptedStyleSheets.includes(overlay)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, overlay];
      } else {
        pick(null);
        layer?.remove();
        layer = hoverBox = pickBox = null;
      }
    } else if (m.type === 'style') {
      await reloading;
      overlay.replaceSync(m.css);
      if (!document.adoptedStyleSheets.includes(overlay)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, overlay];
      if (picked) {
        place(pickBox, picked);
        report(picked);
      }
    } else if (m.type === 'text') {
      const el = byIndex[m.index];
      if (MAP[m.index] && MAP[m.index].text !== null) MAP[m.index].text = fileText(m.text);
      // An element open for typing takes the new text when nothing was typed in it yet; else what is typed wins.
      if (el && el === editing?.el && el.textContent === editing.before) stopEditing(false);
      if (el && el !== editing?.el) {
        el.textContent = el.textContent.replace(el.textContent.trim(), m.text);
        if (el === picked) report(el);
      }
    } else if (m.type === 'reload') {
      await reloadStylesheet(m.path);
      if (picked) {
        place(pickBox, picked);
        report(picked);
      }
    } else if (m.type === 'select') {
      if (on && byIndex[m.index]) pick(byIndex[m.index]);
    }
  });

  send('ready', { elements: byIndex.filter(Boolean).length, url: location.pathname });
}
