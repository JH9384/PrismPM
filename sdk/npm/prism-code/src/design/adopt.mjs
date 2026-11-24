/**
 * shadcn/ui in the catalogue (DK-54). The components below take their styles from shadcn's own source, compiled by
 * scripts/design-shadcn.mjs into shadcn.mjs: the same data-slot names, the same variants, the same rules. A page
 * writes the markup shadcn's components render (`<div data-slot="card">`), without React.
 *
 * What Prism adds to a shadcn component is kept apart, in EXTENSIONS, and is small: variants the brand needs
 * (success, brand), a native element where shadcn leans on Radix, and the corrections that hold text to 4.5:1.
 * Imports nothing of Node.
 */
import { SHADCN_CSS, SHADCN_SLOTS, SHADCN_SOURCE } from './shadcn.mjs';

export { ADOPTED_FILES } from './adopted.mjs';
import { ADOPTED_FILES } from './adopted.mjs';

/** Slots of those files the catalogue does not take: shadcn's collapsing sidebar shell, which needs its React state. */
const NOT_TAKEN = new Set(['sidebar', 'sidebar-container', 'sidebar-gap', 'sidebar-inner', 'sidebar-inset', 'sidebar-wrapper', 'sidebar-rail', 'sidebar-trigger', 'sidebar-menu-skeleton']);

const ERR = 'color-mix(in srgb, var(--destructive) 82%, var(--foreground))';
const BOX = 'box-shadow: var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow);';

/** What Prism adds to a shadcn slot, after shadcn's own rules. */
const EXTENSIONS = {
  button: `[data-slot=button] { text-decoration: none; cursor: pointer; user-select: none; }
[data-slot=button][data-size=md] { height: calc(var(--spacing) * 9); padding-inline: calc(var(--spacing) * 4); }
[data-slot=button][data-size=xl] { height: calc(var(--spacing) * 12); padding-inline: calc(var(--spacing) * 6); border-radius: var(--radius-lg); font-size: var(--text-base); }
[data-slot=button] > [data-slot=icon]:not([data-size]) { width: 1rem; height: 1rem; }
[data-slot=button]:where(:not([data-variant]), [data-variant=default], [data-variant=destructive], [data-variant=brand]) { --tw-inset-shadow: inset 0 1px 0 0 rgb(255 255 255 / 0.14); --tw-shadow: 0 1px 2px 0 rgb(0 0 0 / 0.14), 0 2px 6px -1px rgb(0 0 0 / 0.12); ${BOX} }
[data-slot=button][data-variant=brand] { background: color-mix(in srgb, var(--brand) 84%, var(--ink)); color: var(--brand-foreground); }
[data-slot=button][data-variant=brand]:hover { background: color-mix(in srgb, var(--brand) 72%, var(--ink)); }
[data-slot=button][aria-busy=true] { cursor: progress; opacity: 0.8; }
[data-slot=button]:active { translate: 0 0.5px; }`,
  badge: `[data-slot=badge][data-variant=success] { background: color-mix(in srgb, var(--success-subtle) 50%, var(--card)); color: var(--success); border-color: var(--success-border); }
[data-slot=badge][data-variant=destructive] { background: color-mix(in srgb, var(--destructive-subtle) 50%, var(--card)); color: ${ERR}; border-color: var(--destructive-border); }
[data-slot=badge][data-variant=brand] { background: color-mix(in srgb, var(--brand) 84%, var(--ink)); color: var(--brand-foreground); }
[data-slot=badge][data-variant=chip] { gap: var(--space-2); padding: var(--space-1) var(--space-3); border-radius: var(--radius-md); background: color-mix(in srgb, var(--brand) 8%, var(--card)); color: var(--foreground); font-size: var(--text-sm); font-weight: var(--weight-normal); }
[data-slot=badge][data-variant=chip] [data-slot=icon] { color: var(--brand); }
[data-slot=badge] { font-variant-numeric: tabular-nums; }
[data-slot=badge] > [data-slot=icon] { width: 0.75rem; height: 0.75rem; }`,
  card: `[data-slot=card][data-variant=muted] { background: var(--muted); --tw-shadow: 0 0 #0000; ${BOX} }
:root.immersive [data-slot=card] { background: color-mix(in srgb, var(--card) 80%, transparent); backdrop-filter: blur(16px); }`,
  'card-title': '[data-slot=card-title] { margin: 0; font-size: var(--text-base); font-family: var(--font-display); font-weight: var(--weight-display); }',
  'card-description': '[data-slot=card-description] { margin: 0; }',
  alert: `[data-slot=alert][data-variant=destructive] { color: ${ERR}; border-color: var(--destructive-border); }
[data-slot=alert][data-variant=destructive] > [data-slot=alert-description] { color: inherit; }
[data-slot=alert][data-variant=success] { color: var(--success); border-color: var(--success-border); background: color-mix(in srgb, var(--success-subtle) 50%, var(--card)); }
[data-slot=alert][data-variant=success] > [data-slot=alert-description] { color: inherit; }
[data-slot=alert] > [data-slot=icon] { width: 1rem; height: 1rem; translate: 0 0.125rem; }
[data-slot=alert]:has(> [data-slot=icon]) { grid-template-columns: calc(var(--spacing) * 4) 1fr; column-gap: calc(var(--spacing) * 3); }
[data-slot=alert] > :is([data-slot=alert-title], [data-slot=alert-description]) { margin: 0; }`,
  avatar: `[data-slot=avatar] { display: inline-flex; align-items: center; justify-content: center; background: var(--muted); color: var(--muted-foreground); font-size: var(--text-xs); font-weight: var(--weight-medium); line-height: 1; text-transform: uppercase; }
[data-slot=avatar][data-size=md] { width: calc(var(--spacing) * 8); height: calc(var(--spacing) * 8); }
[data-slot=avatar][data-tone=tint] { background: color-mix(in srgb, var(--brand) 16%, var(--card)); color: var(--foreground); }
[data-slot=avatar][data-tone=primary] { background: var(--primary); color: var(--primary-foreground); }
[data-slot=avatar] img { width: 100%; height: 100%; object-fit: cover; }`,
  empty: `[data-slot=empty] > :is(h2, h3, h4) { margin: 0; font-size: var(--text-lg); font-weight: var(--weight-medium); letter-spacing: -0.01em; }
[data-slot=empty] > p { margin: 0; max-width: var(--size-sm); color: var(--muted-foreground); font-size: var(--text-sm); }
[data-slot=empty] > [data-slot=icon] { width: 1.5rem; height: 1.5rem; color: var(--muted-foreground); }`,
  field: `[data-slot=field] { min-width: 0; margin: 0; padding: 0; border: 0; }
[data-slot=field]:where(:not([data-orientation])) > * { width: 100%; }
[data-slot=field][data-invalid]:not([data-invalid=false]) { color: ${ERR}; }
[data-slot=field][data-disabled] { opacity: 0.5; }`,
  'field-error': `[data-slot=field-error] { margin: 0; color: ${ERR}; }`,
  'field-description': '[data-slot=field-description] { margin: 0; }',
  label: `[data-invalid]:not([data-invalid=false]) > [data-slot=label] { color: ${ERR}; }`,
  separator: `[data-slot=separator] { margin: 0; border: 0; }
[data-slot=separator]:where(:not([data-orientation])) { height: 1px; width: auto; align-self: stretch; }
[data-slot=separator]:where([aria-orientation=vertical]) { width: 1px; height: auto; align-self: stretch; }`,
  skeleton: '[data-slot=skeleton] { display: block; min-height: calc(var(--spacing) * 4); }',
  textarea: '[data-slot=textarea][data-autosize] { resize: none; max-height: 12rem; }',
  kbd: '[data-slot=kbd] { font-family: var(--font-sans); }',
  item: `:is(button, a)[data-slot=item] { width: 100%; cursor: pointer; text-align: start; text-decoration: none; background-color: transparent; color: inherit; font: inherit; font-size: var(--text-sm); }
button[data-slot=item]:hover { background-color: color-mix(in oklab, var(--accent) 50%, transparent); }
[data-slot=item]:is([aria-current=true], [aria-current=page], [data-active=true]) { background-color: var(--accent); color: var(--accent-foreground); }
[data-slot=item-media] > [data-slot=icon] { width: 1rem; height: 1rem; }
[data-slot=item-description] { margin: 0; }`,
  'input-group-addon': '[data-slot=input-group-addon] > [data-slot=icon] { width: 1rem; height: 1rem; }',
  'sidebar-menu': '[data-slot=sidebar-menu] { margin: 0; padding: 0; list-style: none; }',
  'sidebar-menu-button': `[data-slot=sidebar-menu-button] { border: 0; background-color: transparent; color: inherit; font: inherit; font-size: var(--text-sm); text-decoration: none; cursor: pointer; }
[data-slot=sidebar-menu-button]:hover { background-color: var(--sidebar-accent); color: var(--sidebar-accent-foreground); }
[data-slot=sidebar-menu-button]:is([aria-current=page], [aria-current=true]) { background-color: var(--sidebar-accent); color: var(--sidebar-accent-foreground); font-weight: var(--weight-medium); }
[data-slot=sidebar-menu-button] > [data-slot=icon] { width: 1rem; height: 1rem; flex: none; }`,
  'sidebar-group-label': '[data-slot=sidebar-group-label] { margin: 0; }',
  'tabs-trigger': '[data-slot=tabs-trigger] { background-color: transparent; font-family: inherit; cursor: pointer; color: var(--muted-foreground); }\n[data-slot=tabs-trigger][data-state=active] { color: var(--foreground); }\n[data-slot=tabs-trigger] > [data-slot=badge] { height: calc(var(--spacing) * 5); min-width: calc(var(--spacing) * 5); padding-inline: var(--space-1); }',
  toggle: '[data-slot=toggle] { border: 0; font-family: inherit; cursor: pointer; }',
  'toggle-group-item': '[data-slot=toggle-group-item] { font-family: inherit; cursor: pointer; }',
  'breadcrumb-list': '[data-slot=breadcrumb-list] { margin: 0; padding: 0; list-style: none; }',
  'breadcrumb-separator': '[data-slot=breadcrumb-separator] > [data-slot=icon] { width: 0.875rem; height: 0.875rem; }',
  'native-select': '[data-slot=native-select] { font: inherit; font-size: var(--text-sm); color: inherit; }\n[data-slot=native-select-icon][data-slot=native-select-icon] { width: 1rem; height: 1rem; }',
};

/** shadcn's table rules, also given to the native elements inside a table, so a page writes plain rows and cells. */
const TABLE_PARTS = { 'table-header': 'thead', 'table-body': 'tbody', 'table-footer': 'tfoot', 'table-row': 'tr', 'table-head': 'th', 'table-cell': 'td', 'table-caption': 'caption' };
const tableNative = () => Object.entries(TABLE_PARTS).map(([slot, tag]) => (SHADCN_CSS[slot] ?? '').split(`[data-slot="${slot}"]`).join(`[data-slot=${slot}]`).split(`[data-slot=${slot}]`).join(`:where([data-slot=table]) ${tag}`)).join('\n');
EXTENSIONS.table = `${tableNative()}\n[data-slot=table] [data-align=end] { text-align: end; font-variant-numeric: tabular-nums; }`;

/** What to say of the shadcn slots the catalogue did not have: elements, a summary and an example. */
const INFO = {
  item: { elements: ['div', 'li', 'a', 'button'], summary: "A row of content: media, a title and a description, and actions at the end. shadcn's Item. As a button or a link it is a choice; aria-current marks the chosen one.", example: '<div data-slot="item" data-variant="outline"><div data-slot="item-media" data-variant="icon"><span data-slot="icon" data-icon="settings" aria-hidden="true"></span></div><div data-slot="item-content"><div data-slot="item-title">Change transfer limit</div><p data-slot="item-description">Adjust how much you can send.</p></div><div data-slot="item-actions"><span data-slot="icon" data-icon="chevron-right" aria-hidden="true"></span></div></div>' },
  'item-group': { elements: ['div', 'ul', 'ol'], summary: 'A list of items.', example: '<div data-slot="item-group" role="list"><div data-slot="item" role="listitem"><div data-slot="item-content"><div data-slot="item-title">Vanguard</div></div></div></div>' },
  'button-group': { elements: ['div'], summary: "Buttons joined into one control. shadcn's ButtonGroup.", example: '<div data-slot="button-group" role="group" aria-label="View"><button data-slot="button" data-variant="outline" type="button">Month</button><button data-slot="button" data-variant="outline" type="button">Year</button></div>' },
  'toggle-group': { elements: ['div'], summary: "A set of toggles where one, or several with data-type=\"multiple\", is on. shadcn's ToggleGroup; the runtime keeps data-state and aria-pressed and sends ui:toggle.", example: '<div data-slot="toggle-group" data-variant="outline" role="group" aria-label="Range"><button data-slot="toggle-group-item" data-variant="outline" data-state="on" aria-pressed="true" type="button" value="90">Last 3 months</button><button data-slot="toggle-group-item" data-variant="outline" type="button" value="30">Last 30 days</button></div>', runtime: 'toggle' },
  toggle: { elements: ['button'], summary: "A button that stays on or off. shadcn's Toggle; the runtime keeps data-state and aria-pressed.", example: '<button data-slot="toggle" data-variant="outline" type="button" aria-pressed="false" aria-label="Bold">B</button>', runtime: 'toggle' },
  breadcrumb: { elements: ['nav'], summary: "Where this page sits. shadcn's Breadcrumb.", example: '<nav aria-label="Breadcrumb" data-slot="breadcrumb"><ol data-slot="breadcrumb-list"><li data-slot="breadcrumb-item"><a data-slot="breadcrumb-link" href="#">Home</a></li><li data-slot="breadcrumb-separator" role="presentation" aria-hidden="true"><span data-slot="icon" data-icon="chevron-right"></span></li><li data-slot="breadcrumb-item"><span data-slot="breadcrumb-page" aria-current="page">Payments</span></li></ol></nav>' },
  'native-select-wrapper': { elements: ['div'], summary: "A select with shadcn's chevron: the wrapper holds the native select and its icon. shadcn's NativeSelect.", example: '<div data-slot="native-select-wrapper"><select data-slot="native-select" aria-label="Account"><option>Main Checking</option></select><span data-slot="native-select-icon" aria-hidden="true"><span data-slot="icon" data-icon="chevron-down"></span></span></div>' },
  'input-group': { elements: ['div'], summary: "An input with something at its start or end: an icon, a unit, a key hint, a button. shadcn's InputGroup: the control is data-slot=\"input-group-control\", each addition an input-group-addon with data-align.", example: '<div data-slot="input-group"><input data-slot="input-group-control" id="q" aria-label="Search" placeholder="Search…"><div data-slot="input-group-addon"><span data-slot="icon" data-icon="search" aria-hidden="true"></span></div><div data-slot="input-group-addon" data-align="inline-end"><kbd data-slot="kbd">⌘K</kbd></div></div>' },
  'field-group': { elements: ['div'], summary: "The fields of a form, spaced as shadcn spaces them. shadcn's FieldGroup.", example: '<div data-slot="field-group"><div data-slot="field"><label data-slot="field-label" for="n">Name</label><input data-slot="input" id="n"></div></div>' },
  'field-set': { elements: ['fieldset'], summary: 'A group of fields with a legend.', example: '<fieldset data-slot="field-set"><legend data-slot="field-legend">Profile</legend><div data-slot="field-group"></div></fieldset>' },
  'sidebar-menu': { elements: ['ul'], summary: "The navigation of a sidebar: sidebar-menu-item rows, each holding a sidebar-menu-button with an icon and a word. shadcn's Sidebar parts, inside Prism's own sidebar pane. Group them with sidebar-group and sidebar-group-label.", example: '<ul data-slot="sidebar-menu"><li data-slot="sidebar-menu-item"><a data-slot="sidebar-menu-button" data-active="true" aria-current="page" href="#"><span data-slot="icon" data-icon="layout-dashboard" aria-hidden="true"></span><span>Dashboard</span></a></li></ul>' },
  'avatar-group': { elements: ['div'], summary: 'Avatars overlapped in a row.', example: '<div data-slot="avatar-group"><span data-slot="avatar" data-name="Ada Lovelace" aria-hidden="true"></span><span data-slot="avatar" data-name="Alan Turing" aria-hidden="true"></span></div>' },
  'kbd-group': { elements: ['kbd', 'span'], summary: 'Keys pressed together.', example: '<kbd data-slot="kbd-group"><kbd data-slot="kbd">Ctrl</kbd><kbd data-slot="kbd">K</kbd></kbd>' },
  pagination: { elements: ['nav'], summary: "Pages of a list. shadcn's Pagination; its links are buttons of variant ghost or outline.", example: '<nav data-slot="pagination" aria-label="Pages"><ul data-slot="pagination-content" class="list-none"><li><a data-slot="button" data-variant="outline" data-size="icon" aria-current="page" href="#">1</a></li><li><a data-slot="button" data-variant="ghost" data-size="icon" href="#">2</a></li></ul></nav>' },
};

const HTML = new Set('a aside button caption div fieldset figure footer form h1 h2 h3 h4 header hr input kbd label legend li main nav ol option optgroup p section select span svg table tbody td textarea tfoot th thead tr ul'.split(' '));

/**
 * The catalogue with shadcn in it. `entries` are Prism's own definitions; for a slot shadcn has, the styles become
 * shadcn's with Prism's extension after them, and shadcn's variants join the entry's. Slots Prism did not define are
 * added. Each entry says where it comes from: `origin` 'shadcn' with its source file, or 'prism'.
 */
export function withShadcn(entries) {
  const taken = Object.entries(SHADCN_SLOTS).filter(([slot, meta]) => ADOPTED_FILES.includes(meta.file) && !NOT_TAKEN.has(slot));
  const bySlot = new Map(entries.map((e) => [e.slot, e]));
  const variantsOf = (meta) => Object.fromEntries(Object.entries(meta.variants).map(([key, values]) => [`data-${key}`, [meta.defaults[key], ...values.filter((v) => v !== meta.defaults[key])].filter((v) => v !== undefined)]));
  const out = [];
  const done = new Set();
  const css = (slot) => [SHADCN_CSS[slot], EXTENSIONS[slot]].filter(Boolean).join('\n');
  for (const entry of entries) {
    const meta = SHADCN_SLOTS[entry.slot];
    if (!meta || !ADOPTED_FILES.includes(meta.file) || NOT_TAKEN.has(entry.slot)) { out.push(Object.freeze({ ...entry, origin: 'prism', source: null })); continue; }
    const merged = { ...variantsOf(meta) };
    for (const [attr, values] of Object.entries(entry.variants)) merged[attr] = [...new Set([...(merged[attr] ?? []), ...values])];
    out.push(Object.freeze({ ...entry, variants: merged, css: css(entry.slot), origin: 'shadcn', source: meta.file }));
    done.add(entry.slot);
  }
  for (const [slot, meta] of taken) {
    if (done.has(slot) || bySlot.has(slot)) continue;
    const info = INFO[slot] ?? {};
    const tag = meta.tag.toLowerCase();
    const family = meta.file.replace('.tsx', '');
    out.push(Object.freeze({
      slot, group: 'shadcn', elements: info.elements ?? (HTML.has(tag) && tag === meta.tag ? [tag, '*'] : ['*']),
      summary: info.summary ?? `A part of shadcn/ui's ${family}.`, variants: variantsOf(meta), states: [], a11y: null, example: info.example ?? '', css: css(slot), runtime: info.runtime ?? null, pairs: [], origin: 'shadcn', source: meta.file,
    }));
  }
  return out;
}

/** How each shadcn/ui component stands in the catalogue: taken from source, drawn by Prism on a native element, or absent. */
export function shadcnParity() {
  const NATIVE = { 'alert-dialog': 'dialog', dialog: 'dialog', sheet: 'sheet', drawer: 'sheet', popover: 'popover', tooltip: 'tooltip', sonner: 'toast', select: 'select', checkbox: 'checkbox', switch: 'switch', slider: 'slider', progress: 'progress', 'radio-group': 'choice', 'scroll-area': 'scroll-area', chart: 'chart', bubble: 'bubble', message: 'thread', form: 'field', spinner: 'icon' };
  const files = SHADCN_SOURCE.vendored;
  return [...new Set(files)].sort().map((name) => ({ component: name, status: ADOPTED_FILES.includes(`${name}.tsx`) ? 'shadcn source' : NATIVE[name] ? `Prism, on a native element (${NATIVE[name]})` : 'not in the catalogue yet' }));
}
