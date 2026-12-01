"""Write the title bar's layout judge into the rule-app App.lex.tex beside this folder. Usage: python -I gen_layout.py

Whether Holo Build's title bar is laid out as it must be. The IDE measures its own bar once it is drawn, and again
when the window changes size (src/model-editor.js, judgeLayout), and asks this table; a browser test requires the
answer "pass". What is measured, in whole CSS pixels:
  row      the farthest any item's vertical middle is from the bar's middle line (the mark, every menu, the side
           bar's button, the search box and every icon at the right)
  overlap  whether any two items overlap
  order    whether the left holds the menus then the side bar's button, the search box is between the left and the
           right, and the icons are at the right ("right" or "wrong")
  centre   how far the search box's middle is from the window's middle
  gap      how far the space between two adjacent menu labels is from the space between any other two
"""
import json, os

here = os.path.dirname(os.path.abspath(__file__))
path = os.path.join(here, "..", "src", "App.lex.tex")
src = open(path, encoding="utf-8").read()
head = src[: src.index("definition{name: title")]

MAX = 4096
FIELDS = [("row", (0, MAX)), ("overlap", ["no", "yes"]), ("order", ["right", "wrong"]), ("centre", (0, MAX)), ("gap", (0, MAX))]
F = {n: i for i, (n, _) in enumerate(FIELDS)}
ANSWERS = ["pass", "fail"]
A = {n: i for i, n in enumerate(ANSWERS)}
OTHERWISE = "pass"
LT, LE, GT, GE, EQ, NE = range(6)
# What a bar that passes may be off by: one pixel off the middle line (a 22 px item in a 35 px bar cannot be closer),
# two from the window's middle, and one between label spaces (text is laid on whole pixels).
ROW, CENTRE, GAP = 1, 2, 1


def c(field, op, value):
    vals = dict(FIELDS)[field]
    v = vals.index(value) if isinstance(value, str) else value
    return (F[field], op, v)


# First match decides.
RULES = [
    ([c("overlap", EQ, "yes")], "fail"),
    ([c("order", EQ, "wrong")], "fail"),
    ([c("row", GT, ROW)], "fail"),
    ([c("centre", GT, CENTRE)], "fail"),
    ([c("gap", GT, GAP)], "fail"),
]
# (always?, conditions, answer): always 1 says every such request answers it, 0 says none does.
GUARANTEES = [
    (1, [c("overlap", EQ, "yes")], "fail"),
    (0, [c("overlap", EQ, "yes")], "pass"),
    (1, [c("order", EQ, "wrong")], "fail"),
    (1, [c("row", GT, ROW)], "fail"),
    (1, [c("centre", GT, CENTRE)], "fail"),
    (1, [c("gap", GT, GAP)], "fail"),
    (1, [c("overlap", EQ, "no"), c("order", EQ, "right"), c("row", LE, ROW), c("centre", LE, CENTRE), c("gap", LE, GAP)], "pass"),
]
EXAMPLES = [
    ("0 no right 0 0", "pass"),
    ("1 no right 2 1", "pass"),
    ("2 no right 0 0", "fail"),      # the menus 2.5 px above the line, as they were
    ("0 no right 26 0", "fail"),     # the search box 26 px off the middle, as it was
    ("0 yes right 0 0", "fail"),     # the search box over the menus, as it was
    ("0 no wrong 0 0", "fail"),
    ("0 no right 0 14", "fail"),     # labels 26 px apart beside others 12 px apart
    ("0 no right 3 0", "fail"),
]


def lst(items, ty):
    out = f"(nil {ty})"
    for it in reversed(items):
        out = f"(cons {it} {out})"
    return out


s = lambda x: '"' + x + '"'
cond = lambda t: f"(record Condition {{field := {t[0]}, op := {t[1]}, value := {t[2]}}})"
conds = lambda cs: lst([cond(x) for x in cs], "Condition")


def field(n, v):
    if isinstance(v, tuple):
        return f"(record Field {{name := {s(n)}, least := {v[0]}, greatest := {v[1]}, values := (nil String)}})"
    return f"(record Field {{name := {s(n)}, least := 0, greatest := {len(v) - 1}, values := {lst([s(x) for x in v], 'String')}}})"


fields = lst([field(n, v) for n, v in FIELDS], "Field")
rules = lst([f"(record Rule {{conditions := {conds(cs)}, answer := {A[a]}}})" for cs, a in RULES], "Rule")
guar = lst([f"(record Guarantee {{always := {al}, conditions := {conds(cs)}, answer := {A[a]}}})" for al, cs, a in GUARANTEES], "Guarantee")
exs = lst([f"(record Example {{request := {s(r)}, answer := {s(a)}}})" for r, a in EXAMPLES], "Example")


def d(name, ty, body):
    return f"definition{{\n  name: {name},\n  parameters: [],\n  result: {ty},\n  body: {body}\n}}\n\n"


body = 'definition{name: title, parameters: [], result: String, body: "Title bar layout judge"}\n\n'
body += d("fields", "(List Field)", fields)
body += d("answers", "(List String)", lst([s(a) for a in ANSWERS], "String"))
body += f"definition{{name: otherwise, parameters: [], result: Nat, body: {A[OTHERWISE]}}}\n\n"
body += d("rules", "(List Rule)", rules)
body += d("guarantees", "(List Guarantee)", guar)
body += d("examples", "(List Example)", exs).rstrip("\n") + "\n\\end{semanticmodule}\n\\end{lexlean}\n"
open(path, "w", encoding="utf-8", newline="\n").write(head + body)
with open(os.path.join(here, "layout.json"), "w", encoding="utf-8", newline="\n") as out:
    json.dump({"fields": [n for n, _ in FIELDS], "row": ROW, "centre": CENTRE, "gap": GAP}, out, indent=1)
print("written", len(RULES), "rules", len(GUARANTEES), "guarantees", len(EXAMPLES), "examples")
