/**
 * What crosses between the app's page and the editor (DK-53): a closed set of messages, each with fixed fields of
 * bounded size, passed by `postMessage` between two origins. The page runs on its own origin, in a frame, under the
 * page policy; the editor runs on another. Neither can read the other's DOM, storage or network, and each side
 * drops a message that is not from the other's window and origin, or not of a shape below. Plain JavaScript with
 * nothing of Node or the DOM, in one function that refers to nothing outside it, so the agent, the editor, any host
 * and the tests read the same rules, and the agent carries them inline (embed.mjs).
 *
 * To the editor, from the page: what the person points at and picks, and the text they typed in place.
 * To the page, from the editor: switch editing on or off, a style to show now, a text to show now, which element to
 * pick, and which stylesheet to load again. Nothing that runs code, and no network address. The map from the page's
 * elements to its file is written into the agent by the page's own server, so it never crosses.
 */

/** The rules, as one self-contained function: `protocol()` gives `{ PROTOCOL, checked, message }`. */
export function protocol() {
  const MAX_TEXT = 16 * 1024;
  const MAX_CSS = 256 * 1024;
  const MAX_ITEMS = 8192;

  const isText = (v, max = MAX_TEXT) => typeof v === 'string' && v.length <= max;
  const isInt = (v, min = -1, max = 1e7) => Number.isSafeInteger(v) && v >= min && v <= max;
  const isNum = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e7;
  const isBool = (v) => typeof v === 'boolean';
  const isRect = (r) => r !== null && typeof r === 'object' && ['x', 'y', 'w', 'h'].every((k) => isNum(r[k]));
  const isPath = (v) => isText(v, 1024) && /^(?!\/)(?!.*(?:^|\/)\.{1,2}(?:\/|$))[^\\:*?"<>|\u0000-\u001f]+$/.test(v);
  const isStyles = (s) => s !== null && typeof s === 'object' && Object.keys(s).length <= 16 && Object.entries(s).every(([k, v]) => isText(k, 40) && isText(v, 200));

  /** The fields of each message, by direction. Every message also has `type` and `prism: 'edit/1'`. */
  const SHAPES = {
    toEditor: {
      ready: { elements: (v) => isInt(v, 0, MAX_ITEMS), url: (v) => isText(v, 2048) },
      hover: { rect: (v) => v === null || isRect(v), label: (v) => isText(v, 80) },
      select: {
        index: (v) => isInt(v, -1, MAX_ITEMS),
        tag: (v) => isText(v, 40),
        label: (v) => isText(v, 80),
        selector: (v) => isText(v, 512),
        count: (v) => isInt(v, 0, 1e6),
        text: (v) => v === null || isText(v),
        editable: isBool,
        drawn: (v) => v === 'page' || v === 'script',
        rect: isRect,
        styles: isStyles,
      },
      deselect: {},
      text: { index: (v) => isInt(v, 0, MAX_ITEMS), text: (v) => isText(v) },
      key: { key: (v) => isText(v, 24), mod: isBool, shift: isBool },
    },
    toPage: {
      mode: { on: isBool },
      style: { css: (v) => isText(v, MAX_CSS) },
      text: { index: (v) => isInt(v, 0, MAX_ITEMS), text: (v) => isText(v) },
      reload: { path: isPath },
      select: { index: (v) => isInt(v, 0, MAX_ITEMS) },
    },
  };

  const PROTOCOL = 'edit/1';

  /**
   * The message when it is one `direction` ('toEditor' or 'toPage') allows, else null. Unknown fields are a refusal,
   * not something ignored, so a field cannot be smuggled through.
   */
  function checked(direction, message) {
    if (message === null || typeof message !== 'object' || Array.isArray(message)) return null;
    if (message.prism !== PROTOCOL) return null;
    const shape = SHAPES[direction]?.[message.type];
    if (!shape) return null;
    const keys = Object.keys(message).filter((k) => k !== 'type' && k !== 'prism');
    if (keys.length !== Object.keys(shape).length) return null;
    for (const k of keys) if (!Object.hasOwn(shape, k) || !shape[k](message[k])) return null;
    return message;
  }

  /** A message of `type` with `fields`, as `checked` reads it. */
  const message = (type, fields = {}) => ({ prism: PROTOCOL, type, ...fields });

  return { PROTOCOL, checked, message };
}

export const { PROTOCOL, checked, message } = protocol();
