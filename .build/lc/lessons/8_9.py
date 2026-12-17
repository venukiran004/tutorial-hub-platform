from mk import *
p = Patch("8.9")
p.code("Four malformed graphs", "Five malformed graphs (executed)", '''
import operator
from typing import Annotated, TypedDict
from langgraph.graph import END, START, StateGraph

class S(TypedDict):
    n: int
    log: Annotated[list[str], operator.add]

def say(name):
    return lambda state: {"log": [name]}

def check(title, nodes, edges):
    g = StateGraph(S)
    try:
        for n in nodes: g.add_node(n, say(n))
        for e in edges: g.add_edge(*e)
        g.compile(); print(f"{title:28} compiles")
    except ValueError as e:
        print(f"{title:28} ValueError: {e}")

check("no edge from START", ["a"], [])
check("an edge to an unknown node", ["a"], [(START, "a"), ("a", "nope")])
check("the same name twice", ["a", "a"], [(START, "a")])
check("no edge to END", ["a"], [(START, "a")])
check("a node nobody can reach", ["a", "island"], [(START, "a")])
''', "Three structural mistakes it finds. The last two compile: the first is fine, the second is a bug.")
p.sub("or a graph with no nodes at all", "or a node that nothing leads to")
p.sub("and so does a routing function that can return a key the path map lacks (8.7). The second is the one that bites, because the set of values a Python function can return is not knowable without running it.", "and so does a routing function that can return a key the path map lacks (8.7), unless its return type is a `Literal`.")
p.code("An unconditional cycle", "An unconditional cycle (executed)", '''
g = StateGraph(S)
g.add_node("loop", lambda state: {"n": state["n"] + 1})
g.add_edge(START, "loop"); g.add_edge("loop", "loop")
endless = g.compile()

def run(config=None):
    last = None
    try:
        for state in endless.stream({"n": 0, "log": []}, config, stream_mode="values"):
            last = state["n"]
    except Exception as e:
        return f"{type(e).__name__} after {last} steps"

print("default limit  ", run())
print("limit of 5     ", run({"recursion_limit": 5}))
''', "Measured on LangGraph 1.3. Older versions stopped at 25, and much published advice still assumes that.")
p.prog("It is a backstop, not a loop condition", "Stop in time, with an answer (executed)", '''
from langgraph.managed import RemainingSteps

class R(TypedDict):
    n: int
    remaining_steps: RemainingSteps                  # filled in by the runtime

def work(state: R):
    return {"n": state["n"] + 1}

def more(state: R) -> str:
    return "finish" if state["remaining_steps"] <= 2 else "work"

g = StateGraph(R)
g.add_node("work", work); g.add_node("finish", lambda state: {"n": -state["n"]})
g.add_edge(START, "work"); g.add_conditional_edges("work", more, ["work", "finish"])
print(g.compile().invoke({"n": 0}, {"recursion_limit": 8}))
''', "`RemainingSteps` tells a node how close the limit is, so the graph can end with a partial result instead of an exception.")
p.code("The same two-node graph, three ways", "The same two-node graph, three ways (executed)", '''
g = StateGraph(S)
g.add_node("s1", lambda state: {"n": state["n"] * 2, "log": ["s1"]})
g.add_node("s2", lambda state: {"n": state["n"] * 10, "log": ["s2"]})
g.add_edge(START, "s1"); g.add_edge("s1", "s2")
app = g.compile()
start = {"n": 1, "log": []}

print("invoke ", app.invoke(start))
for chunk in app.stream(start, stream_mode="updates"): print("updates", chunk)
for chunk in app.stream(start, stream_mode="values"):  print("values ", chunk)
''', "`values` emits the **input** state first, so a two-node graph yields three chunks.")
p.code("draw_ascii()", "The drawing as Mermaid text (executed)", '''
print(app.get_graph().draw_mermaid())
''', "Paste it into a README: GitHub renders it. `draw_ascii()` needs the extra package `grandalf`.")
p.norun("The three drawing methods", "The other drawing methods (not run here)", '''
print(app.get_graph().draw_ascii())                  # for a terminal; pip install grandalf
png = app.get_graph().draw_mermaid_png()             # a picture; sends the graph to the mermaid.ink web service
print(app.get_graph(xray=True).draw_mermaid())       # with the inside of nested graphs
''')
p.sol("solution.py", '''
# find unreachable nodes and dead ends that compile() accepts
def review(app):
    g = app.get_graph()
    out = {n: [e.target for e in g.edges if e.source == n] for n in g.nodes}
    seen, todo = set(), ["__start__"]
    while todo:
        n = todo.pop()
        if n not in seen:
            seen.add(n); todo += out[n]
    return {"unreachable": sorted(set(g.nodes) - seen - {"__end__"}), "cycles need a limit": any(n in out[n] for n in g.nodes)}

g = StateGraph(S)
for n in ("a", "b", "island"):
    g.add_node(n, say(n))
g.add_edge(START, "a"); g.add_edge("a", "b")
print(review(g.compile()))
print(review(endless))
assert review(app) == {"unreachable": [], "cycles need a limit": False}
''', ["The graph can be read as data, so a review can be a test. Run it for every graph in your project.", "It finds only cycles of one node. For longer ones, look for a node that can reach itself.", "Destinations of a `Command` without an annotation are missing in the drawing. Such a graph looks broken here, which is a good reason to add the annotation."],
      body=["`compile()` accepts a node that nothing leads to. Write `review(app)`, which reads the drawn graph and reports unreachable nodes and nodes that loop to themselves. Use it as a test."],
      requirements=["Walk the edges from `__start__`", "Report the island in a graph that compiles", "Say what the review cannot see"], hint="`app.get_graph()` has `nodes` and `edges`; each edge has `source` and `target`.")
p.save()
