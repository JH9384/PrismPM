/**
 * The design system as data (`prism.design/1`, DK-54): what `prism-code design --json` prints and the skill's
 * references/design.md is written from. Prism's design-system.json: the tokens of the app's theme, every component
 * with its elements, variants, states, accessibility and an example, the utilities, and the rules the gate holds a page
 * to. Imports nothing of Node.
 */
import { COMPONENTS } from './catalogue.mjs';
import { shadcnParity } from './adopt.mjs';
import { SHADCN_SOURCE } from './shadcn.mjs';
import { DESIGN_RUNTIME, DESIGN_SCHEMA, DESIGN_SHEET } from './compile.mjs';
import { CONTRAST_MINIMUM } from './gate.mjs';
import { BRAND_SCALE } from './tokens.mjs';
import { ICON_SOURCE, ICONS } from './icons.mjs';
import { BRAND_SOURCE, COLOR_ROLES, MODES, PRESETS, PRISM_ADDITIONS, THEME_FILE, THEME_SCHEMA, resolveTheme } from './system.mjs';
import { PREFIXES, utilityNames } from './utilities.mjs';

/** The rules of the gate, by code: what each refuses. The same words as model/sdk-diagnostics.toml. */
export const DESIGN_RULES = Object.freeze({
  'design.system': `The page's index.html does not link ${DESIGN_SHEET}, or uses a component that needs ${DESIGN_RUNTIME} without loading it.`,
  'design.class': 'A class that is not in the vocabulary: an arbitrary value such as p-[13px], a palette colour such as bg-red-500, or a name that does not exist.',
  'design.icon': 'A data-icon that is not one of the catalogue\'s icons.',
  'design.slot': 'A data-slot that is not a catalogue component, one put on an element it is not made for, or a variant it does not have.',
  'design.color': "A colour written as a value (hex, rgb(), hsl(), oklch(), a named colour) in the page's HTML, CSS or script.",
  'design.value': "A size, space, radius or duration written as a value in the page's own CSS, or var() of something that is not a token.",
  'design.font': 'A font family outside the theme, an @font-face or @import, or a stylesheet from elsewhere.',
  'design.inline-style': 'A style attribute, a <style> element, or a script that sets a style to a raw value.',
  'design.fork': "A rule of the page's own stylesheet that targets a component's data-slot: a local copy of a component.",
  'design.import': "An import between the page's files, which a holospace cannot follow.",
  'design.contrast': `A pair of text and surface in the theme under ${CONTRAST_MINIMUM}:1 (WCAG 2.2 AA).`,
  'design.theme': `${THEME_FILE} is not a ${THEME_SCHEMA} theme.`,
});

/** Utilities as families: each a pattern and its steps, so an agent reads the vocabulary rather than 2,000 names. */
const UTILITY_FAMILIES = Object.freeze([
  { family: 'layout', names: 'block inline inline-block flex inline-flex grid inline-grid contents hidden sr-only flex-row flex-col flex-wrap flex-1 flex-auto flex-none grow shrink-0 items-{start,center,end,baseline,stretch} self-{…} justify-{start,center,end,between,around,evenly} place-items-center grid-cols-{1..12} col-span-{1..12,full} grid-rows-{1..6} row-span-{1..6}' },
  { family: 'space', names: 'gap gap-x gap-y p px py pt pr pb pl m mx my mt mr mb ml, each -{space}; m*-auto', steps: Object.keys(BRAND_SCALE.space) },
  { family: 'size', names: 'w h min-w min-h size, each -{space}; w-full w-auto w-fit h-full h-screen min-h-screen min-w-0 min-h-0 max-w-{size} w-{size} aspect-square aspect-video', steps: Object.keys(PRISM_ADDITIONS.size) },
  { family: 'position', names: 'relative absolute fixed sticky static inset top right bottom left -{space}; z-{raised,sticky,overlay,modal,toast,tooltip}; overflow-{auto,hidden,visible} overflow-x-auto overflow-y-auto' },
  { family: 'type', names: 'text-{size} font-{normal,medium,semibold,bold} font-sans font-display font-mono tracking-{tight,tighter,normal,wide,display,caps} leading-{none,tight,snug,normal,relaxed} text-{left,center,right,start,end} uppercase capitalize italic underline truncate line-clamp-{2,3} whitespace-nowrap whitespace-pre-wrap break-words tabular-nums text-balance text-pretty', steps: Object.keys(BRAND_SCALE.text) },
  { family: 'colour', names: 'text- bg- border- followed by a colour role, optionally /5 /10 /20 … /90 for a share of it: text-muted-foreground, bg-primary/10', steps: COLOR_ROLES },
  { family: 'shape', names: 'rounded rounded-{none,sm,md,lg,xl,full} border border-0 border-t border-b border-l border-r border-dashed shadow-{xs,sm,md,overlay,none}' },
  { family: 'other', names: 'cursor-pointer select-none pointer-events-none opacity-{0,50,70} transition backdrop-blur object-cover list-none' },
]);

/** The design system for an app, from its theme's bytes (or the brand's). */
export function designCatalogue(themeBytes = null) {
  const theme = resolveTheme(themeBytes);
  const components = Object.values(COMPONENTS).map((c) => ({ slot: c.slot, group: c.group, elements: c.elements, summary: c.summary, variants: c.variants, states: c.states, a11y: c.a11y ?? null, example: c.example, runtime: c.runtime, origin: c.origin, source: c.source }));
  return {
    schema: DESIGN_SCHEMA,
    source: { brand: BRAND_SOURCE, components: { repository: SHADCN_SOURCE.repository, commit: SHADCN_SOURCE.commit, style: SHADCN_SOURCE.style, license: SHADCN_SOURCE.license, tailwind: SHADCN_SOURCE.tailwind, how: "shadcn/ui's own classes, compiled per data-slot by Tailwind; Prism's additions are kept apart" } },
    shadcn: shadcnParity(),
    theme: { name: theme.name, file: THEME_FILE, schema: THEME_SCHEMA, modes: theme.modes, colors: { light: theme.light, dark: theme.dark }, radius: theme.radius, font: theme.font },
    tokens: { space: BRAND_SCALE.space, radius: theme.radius, text: BRAND_SCALE.text, leading: PRISM_ADDITIONS.leading, weight: BRAND_SCALE.weight, tracking: BRAND_SCALE.tracking, motion: { duration: BRAND_SCALE.duration, ease: BRAND_SCALE.ease }, shadow: PRISM_ADDITIONS.shadow, z: PRISM_ADDITIONS.z, size: PRISM_ADDITIONS.size, control: PRISM_ADDITIONS.control, breakpoint: PRISM_ADDITIONS.breakpoint, print: PRISM_ADDITIONS.print, colorRoles: COLOR_ROLES, modes: MODES },
    presets: Object.fromEntries(Object.entries(PRESETS).map(([k, p]) => [k, { name: p.name, modes: p.modes ?? ['light', 'dark'], display: p.font?.display === 'serif' ? 'serif' : 'brand', primary: { light: resolveTheme(new TextEncoder().encode(JSON.stringify({ schema: THEME_SCHEMA, preset: k }))).light.primary, dark: resolveTheme(new TextEncoder().encode(JSON.stringify({ schema: THEME_SCHEMA, preset: k }))).dark.primary } }])),
    icons: { source: ICON_SOURCE, names: Object.keys(ICONS) },
    components,
    utilities: { prefixes: Object.keys(PREFIXES), families: UTILITY_FAMILIES, count: utilityNames().length },
    page: {
      head: `<link rel="stylesheet" href="${DESIGN_SHEET}">\n<script src="${DESIGN_RUNTIME}"></script>\n<script type="module" src="prism.js"></script>\n<script type="module" src="app.js"></script>`,
      written: ['prism.js', DESIGN_SHEET, DESIGN_RUNTIME],
      runtime: { 'ui.h(tag, attrs, ...children)': 'make an element; attrs slot, variant, size, from, face, rank, suit and tone become data-*', 'ui.toast(message, { variant })': 'a short message at the corner', 'ui.token(name)': "a token's value, for drawing on a canvas", events: { 'ui:move': 'a card or cards dragged or dropped onto another pile: { from, to, index, count }', 'ui:pick': 'a card picked with a click or Enter: { from, index }', 'ui:tab': 'a tab chosen: its panel id', 'ui:theme': 'the frame changed the theme' } },
      model: 'Ask the model with `const { invoke } = globalThis.prism; const answer = await invoke(text);`. The model decides every answer; the page shows it and never holds a rule (R1).',
    },
    rules: DESIGN_RULES,
  };
}

/** The design system as Markdown, for people and agents: the skill's references/design.md. */
export function designMarkdown(themeBytes = null) {
  const d = designCatalogue(themeBytes);
  const lines = [
    '# The Prism design system',
    '',
    `Generated by prism-code from its catalogue (\`${d.schema}\`); \`prism-code design --json\` prints the same as data, with your app's theme.`,
    '',
    "A page is plain HTML in `app/view/`. Its look is said only in the catalogue's words: components on ordinary elements with `data-slot`, and utilities with Tailwind's names bound to the brand's tokens. The build compiles `prism.css` from what the page uses, and `prism-code check` refuses anything outside it, naming what to use instead. The page is authored, not proved: the model decides, the page shows.",
    '',
    '## The head of every page',
    '',
    '```html',
    d.page.head,
    '```',
    '',
    `The build writes ${d.page.written.map((f) => `\`${f}\``).join(', ')}; a page may not hold its own. Scripts never \`import\` each other: a holospace inlines every file. ${d.page.model}`,
    '',
    '## Components',
    '',
  ];
  let group = null;
  for (const c of d.components) {
    if (c.group !== group) { group = c.group; lines.push(`### ${group[0].toUpperCase()}${group.slice(1)}`, ''); }
    const variants = Object.entries(c.variants).map(([k, v]) => `${k}: ${v.filter(Boolean).join(', ') || 'set'}`).join('; ');
    // A part of a shadcn component with nothing of its own to say is listed with its family, in prism.design/1.
    if (c.origin === 'shadcn' && !c.example.startsWith('<') && c.summary.startsWith('A part of')) continue;
    lines.push(`- **${c.slot}**${c.origin === 'shadcn' ? ' (shadcn/ui)' : ''} on ${c.elements.map((e) => (e === '*' ? 'any element' : `\`<${e}>\``)).join(' or ')}.${c.summary}${variants ? ` Variants: ${variants}.` : ''}${c.a11y ? ` ${c.a11y}` : ''}`);
    lines.push(`  \`${c.example.replace(/`/g, "'")}\``);
  }
  lines.push('', '## shadcn/ui', '', `The components marked (shadcn/ui) take their styles from shadcn's own source (${d.source.components.repository} at ${d.source.components.commit.slice(0, 12)}, ${d.source.components.style}, ${d.source.components.license}), compiled per data-slot. Write the markup its components render: the same data-slot names, data-variant and data-size. Every part of a shadcn component is a slot too (card-header, item-media, field-label, sidebar-menu-button…); prism-code design --json lists them all.`, '');
  for (const row of d.shadcn) lines.push(`- ${row.component}: ${row.status}.`);
  lines.push('', '## Icons', '', `${d.icons.names.length} icons from ${d.icons.source.package} ${d.icons.source.version} (${d.icons.source.license}), named by \`data-icon\` on \`<span data-slot="icon">\`: ${d.icons.names.join(', ')}.`);
  lines.push('', '## Utilities', '', `Prefixes: ${d.utilities.prefixes.map((p) => `\`${p}:\``).join(', ')}. ${d.utilities.count} names in all.`, '');
  for (const f of d.utilities.families) lines.push(`- **${f.family}**: ${f.names}${f.steps ? `. Steps: ${f.steps.join(', ')}` : ''}.`);
  lines.push('', '## Tokens', '', `Colour roles (light and dark, set per theme): ${d.tokens.colorRoles.join(', ')}.`, '', `Space: ${Object.entries(d.tokens.space).map(([k, v]) => `${k}=${v}`).join(', ')}. Radius: ${Object.entries(d.tokens.radius).map(([k, v]) => `${k}=${v}`).join(', ')}. Text: ${Object.entries(d.tokens.text).map(([k, v]) => `${k}=${v}`).join(', ')}.`, '', 'In a stylesheet of the page\'s own, every value is `var(--token)`: `--space-4`, `--radius-lg`, `--text-sm`, `--primary`, `--muted-foreground`, `--duration`, `--size-md`.', '');
  lines.push('## Presets', '', 'A look to start from, named by "preset" in the theme; change any role beside it. Each passes the contrast gate.', '');
  for (const [k, p] of Object.entries(d.presets)) lines.push(`- \`${k}\`: ${p.name}, ${p.modes.join(' and ')}, ${p.display === 'serif' ? 'serif display' : 'the brand\'s display'}, primary ${p.primary.light} light and ${p.primary.dark} dark.`);
  lines.push('');
  lines.push('## A theme of the app\'s own', '', `When a person names a look, write it as tokens in \`app/${THEME_FILE}\` (outside \`view/\`; the build compiles it in) and the words of the choice in \`app/DESIGN.md\`:`, '', '```json', JSON.stringify({ schema: THEME_SCHEMA, name: 'Starfleet', modes: ['dark'], dark: { background: '#05070d', foreground: '#e6f1ff', primary: '#ff9d00', 'primary-foreground': '#05070d', brand: '#ff9d00' }, radius: { md: '0.25rem', lg: '0.375rem', xl: '0.5rem' }, font: { display: 'Orbitron, Archivo' } }, null, 2), '```', '', `\`check\` refuses a theme whose text is under ${CONTRAST_MINIMUM}:1 on its surface.`, '', '## What the gate refuses', '');
  for (const [code, rule] of Object.entries(d.rules)) lines.push(`- \`${code}\`: ${rule}`);
  lines.push('');
  return lines.join('\n');
}
