/**
 * Editing on screen inside any host (DK-53): the holospace that shows an app, the IDE's app pane, or `prism-code
 * edit`. A host that shows a page for editing adds one inline script to it, the agent, and talks to it with the
 * messages of the protocol; a host that shows the page to use it adds nothing. The agent is never written to a file,
 * so no build reads it and no holo carries it.
 *
 * A host:
 *   1. takes the page's index.html, adds `editScriptTag({ editor, html })` as the first script with `withEditAgent`,
 *      and mounts the page in its frame as it always does;
 *   2. listens for messages whose `source` is that frame's window, reads each with `checked('toEditor', …)`, and
 *      answers with `message(…)` posted to that window;
 *   3. writes an edit into the page's files and keeps it as a version (source.mjs, store.mjs), or hands it to
 *      `prism-code edit`, which does both and seals it.
 *
 * `editor` is the host page's own origin, the one the agent posts to and takes messages from. A page mounted from
 * `srcdoc` in a sandbox without `allow-same-origin` posts from the origin "null", so the host checks the frame's
 * window, never the origin alone.
 *
 * Plain JavaScript with nothing of Node: a browser host imports it as it is.
 */
import { agent } from './agent.mjs';
import { protocol, checked, message, PROTOCOL } from './protocol.mjs';
import { pageElements } from './source.mjs';

export { checked, message, PROTOCOL };

/** The map the agent aligns the page with: each element of index.html as `{ tag, id, classes, text }`. */
export function pageMap(html) {
  return pageElements(html).map((el) => ({ tag: el.tag, id: el.id, classes: el.classes.filter((c) => /^[A-Za-z_-][A-Za-z0-9_-]*$/.test(c)), text: el.text ? html.slice(el.text.start, el.text.end) : null }));
}

// JSON that can sit inside a <script> element: no `<` survives, so no `</script>` or `<!--` can end it early.
const inline = (value) => JSON.stringify(value).replaceAll('<', '\\u003c').replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029');

/**
 * The agent for a page whose index.html is `html`, to post to and hear from the origin `editor`, as the source of
 * one module script. Refuses an editor that is not an origin.
 */
export function editAgent({ editor, html }) {
  if (typeof editor !== 'string' || !/^https?:\/\/[^/\s]+$/.test(editor)) throw new TypeError(`the editor is an origin such as http://127.0.0.1:4110, not ${JSON.stringify(String(editor).slice(0, 80))}`);
  return `(${agent.toString()})(${inline(editor)}, ${inline(pageMap(html))}, (${protocol.toString()})());\n`;
}

/** The marker of the agent's script, so a host or a test can tell a page shown for editing from one shown to use. */
export const EDIT_SCRIPT_ID = 'prism-edit-agent-script';

/** The agent as an inline module script element. */
export const editScriptTag = ({ editor, html }) => `<script type="module" id="${EDIT_SCRIPT_ID}">${editAgent({ editor, html })}</script>`;

/** `html` with `tag` as the first script of its head, so the agent runs before the page's own scripts. */
export function withEditAgent(html, tag) {
  const head = /<head(\s[^>]*)?>/i.exec(html);
  if (head) return html.slice(0, head.index + head[0].length) + tag + html.slice(head.index + head[0].length);
  const doctype = /^\s*<!doctype[^>]*>/i.exec(html);
  return doctype ? doctype[0] + tag + html.slice(doctype[0].length) : tag + html;
}
