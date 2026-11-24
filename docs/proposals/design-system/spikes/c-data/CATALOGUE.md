# Prism view catalogue (the view as data)

A page is one JSON file, `view.json`: `{ "title": "...", "body": <node>, "state": { ... } }`. One fixed renderer draws it. A node is `[type, props, children]`; children is an array of nodes, or a string for text. Only the types below exist; any other type, or a spacing value off the scale, is refused. There is no CSS, HTML or script to write.

`bind` props name a path into `state` (dot separated, for example `draft.amount`). The model fills `state`; the page shows it. `action` names what a button or form sends to the model.

Spacing scale for `gap` and `pad`: 0 1 2 3 4 5 6 8 10 12 16.

## Types
| Type | Props | Children |
| --- | --- | --- |
| page | none | nodes |
| stack | gap | nodes, laid out vertically |
| row | gap, justify ("between" or "start"), pad | nodes, laid out horizontally, centred vertically |
| grid | cols ({ "md": 2 or 3 }), gap, label | nodes |
| heading | level (1 to 3), size ("xl") | text |
| badge | variant (default, secondary, outline, success, destructive) | text |
| button | variant (default, outline, secondary, ghost, destructive), size (sm, lg), action, submit (true) | text |
| stat | label, bind, tone ("success") | none |
| card | title, description | nodes |
| form | action | nodes |
| field | label, name, bind, error (a bind path to the error text) | none |
| select | label, name, options (array of strings) | none |
| table | bind (an array of row objects), columns ([{ key, label, align: "end", as: "badge" }]) | none |
| chart | type ("bar"), bind (array of [label, number]), label | none |

## Example
`["card", { "title": "Totals" }, [["stat", { "label": "Left", "bind": "left", "tone": "success" }]]]`
