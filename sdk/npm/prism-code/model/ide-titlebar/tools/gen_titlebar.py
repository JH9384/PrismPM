"""Write the title bar table into the rule-app App.lex.tex beside this folder. Usage: python -I gen_titlebar.py

What each item of Holo Build's title bar and Run menu does, given whether a project is open in the holospace and
whether an agent is there. The IDE asks this table (src/model-editor.js, titlebar) and carries out only the answer;
"hide" means the item is not shown and does nothing.
"""
import json, os

here = os.path.dirname(os.path.abspath(__file__))
path = os.path.join(here, "..", "src", "App.lex.tex")
src = open(path, encoding="utf-8").read()
head = src[: src.index("definition{name: title")]

ITEMS = ["other", "newagent", "agentpanel", "settings", "sidebar", "panel", "check", "build", "verify", "run"]
FIELDS = [("item", ITEMS), ("project", ["no", "yes"]), ("agent", ["no", "yes"])]
F = {n: i for i, (n, _) in enumerate(FIELDS)}
ANSWERS = ["hide", "newagent", "toggleagent", "settings", "togglesidebar", "togglepanel", "newapp", "check", "build", "verify", "run"]
A = {n: i for i, n in enumerate(ANSWERS)}
OTHERWISE = "hide"
LT, LE, GT, GE, EQ, NE = range(6)
VERBS = ["check", "build", "verify", "run"]


def c(field, op, value):
    vals = dict(FIELDS)[field]
    v = vals.index(value) if isinstance(value, str) else value
    return (F[field], op, v)


# First match decides.
RULES = [
    # The agent's two items only where an agent is.
    ([c("item", EQ, "newagent"), c("agent", EQ, "no")], "hide"),
    ([c("item", EQ, "agentpanel"), c("agent", EQ, "no")], "hide"),
    ([c("item", EQ, "newagent")], "newagent"),
    ([c("item", EQ, "agentpanel")], "toggleagent"),
    ([c("item", EQ, "settings")], "settings"),
    ([c("item", EQ, "sidebar")], "togglesidebar"),
    ([c("item", EQ, "panel")], "togglepanel"),
]
# The Run menu's verbs need a project; with none, each starts a new app instead.
RULES += [([c("item", EQ, v), c("project", EQ, "no")], "newapp") for v in VERBS]
RULES += [([c("item", EQ, v)], v) for v in VERBS]

# (always?, conditions, answer): always 1 says every such request answers it, 0 says none does.
GUARANTEES = [
    (1, [c("item", EQ, "other")], "hide"),
    (1, [c("item", EQ, "newagent"), c("agent", EQ, "no")], "hide"),
    (1, [c("item", EQ, "agentpanel"), c("agent", EQ, "no")], "hide"),
    (0, [c("agent", EQ, "no")], "newagent"),
    (0, [c("agent", EQ, "no")], "toggleagent"),
    (1, [c("item", EQ, "settings")], "settings"),
    (1, [c("item", EQ, "sidebar")], "togglesidebar"),
    (1, [c("item", EQ, "panel")], "togglepanel"),
]
GUARANTEES += [(0, [c("project", EQ, "no")], v) for v in VERBS]
GUARANTEES += [(1, [c("item", EQ, v), c("project", EQ, "yes")], v) for v in VERBS]

EXAMPLES = [
    ("other yes yes", "hide"),
    ("newagent yes no", "hide"),
    ("newagent no yes", "newagent"),
    ("agentpanel yes no", "hide"),
    ("agentpanel yes yes", "toggleagent"),
    ("settings no no", "settings"),
    ("sidebar no no", "togglesidebar"),
    ("panel yes no", "togglepanel"),
    ("build no yes", "newapp"),
    ("build yes no", "build"),
    ("check yes no", "check"),
    ("verify yes yes", "verify"),
    ("run yes no", "run"),
    ("run no no", "newapp"),
]


def lst(items, ty):
    out = f"(nil {ty})"
    for it in reversed(items):
        out = f"(cons {it} {out})"
    return out


s = lambda x: '"' + x + '"'
cond = lambda t: f"(record Condition {{field := {t[0]}, op := {t[1]}, value := {t[2]}}})"
conds = lambda cs: lst([cond(x) for x in cs], "Condition")
fields = lst([f"(record Field {{name := {s(n)}, least := 0, greatest := {len(v) - 1}, values := {lst([s(x) for x in v], 'String')}}})" for n, v in FIELDS], "Field")
rules = lst([f"(record Rule {{conditions := {conds(cs)}, answer := {A[a]}}})" for cs, a in RULES], "Rule")
guar = lst([f"(record Guarantee {{always := {al}, conditions := {conds(cs)}, answer := {A[a]}}})" for al, cs, a in GUARANTEES], "Guarantee")
exs = lst([f"(record Example {{request := {s(r)}, answer := {s(a)}}})" for r, a in EXAMPLES], "Example")


def d(name, ty, body):
    return f"definition{{\n  name: {name},\n  parameters: [],\n  result: {ty},\n  body: {body}\n}}\n\n"


body = 'definition{name: title, parameters: [], result: String, body: "Title bar table"}\n\n'
body += d("fields", "(List Field)", fields)
body += d("answers", "(List String)", lst([s(a) for a in ANSWERS], "String"))
body += f"definition{{name: otherwise, parameters: [], result: Nat, body: {A[OTHERWISE]}}}\n\n"
body += d("rules", "(List Rule)", rules)
body += d("guarantees", "(List Guarantee)", guar)
body += d("examples", "(List Example)", exs).rstrip("\n") + "\n\\end{semanticmodule}\n\\end{lexlean}\n"
open(path, "w", encoding="utf-8", newline="\n").write(head + body)
with open(os.path.join(here, "titlebar.json"), "w", encoding="utf-8", newline="\n") as out:
    json.dump({"items": ITEMS, "answers": ANSWERS}, out, indent=1)
print("written", len(RULES), "rules", len(GUARANTEES), "guarantees", len(EXAMPLES), "examples")
