from mk import *
p = Patch("8.7")
p.code("Conditional edges", "Conditional edges (executed)", '''
import operator
from typing import Annotated, Literal, TypedDict
from langgraph.graph import END, START, StateGraph

class S(TypedDict):
    n: int
    log: Annotated[list[str], operator.add]

def say(name):
    return lambda state: {"log": [name]}

def build(route, path_map=None):
    g = StateGraph(S)
    g.add_node("classify", lambda state: {"log": [f"classified {state['n']}"]})
    g.add_node("small", say("small")); g.add_node("large", say("large"))
    g.add_edge(START, "classify")
    g.add_conditional_edges("classify", route, path_map)
    return g.compile()

def route(state) -> str:
    return "low" if state["n"] < 10 else "high"

app = build(route, {"low": "small", "high": "large"})
for n in (5, 50):
    print(f"n={n:<3}", app.invoke({"n": n, "log": []})["log"])
''', "The router returns a key; the map turns it into a node name.")
p.trace("Conditional edges", "Which edge, and why", "Choose a value of `n` and watch the dashed edges: only one becomes active.", '''
dump(app, record(app, {"n": 5, "log": []}, "n = 5", {1: "`classify` has run. The router reads `n = 5`, returns *low*, and the map sends it to `small`.", 2: "`small` has no next node, so the run ends here."}),
     record(app, {"n": 50, "log": []}, "n = 50", {1: "The same node, another state. The router returns *high*.", 2: "`large` runs, `small` never does."}))
''')
p.sub("The failure worth measuring is a router that can return a key the map lacks: `compile()` **succeeds**, because a function's return values are not knowable statically, and it fails at runtime on one branch only — so a router with four outcomes and a three-entry map works perfectly until the fourth outcome occurs, which may be rare and may be in production. And the deadlock I expected when a router skips a fan-in branch **does not happen**: the join node ran with one branch complete. The risk moves somewhere quieter — it then read a key only the skipped branch writes and got `'<unset>'`, with no error.",
      "The failure to know is a router that returns something nobody planned for. With a path map the run stops with a `KeyError`, on that one branch only. Without a map it is worse: the graph **ends silently**, as if it were finished. The remedy is one line, a `Literal` return type, which `compile()` checks. The second topic is a join after a router: depending on how it is connected, it runs with half of its data or does not run at all.")
p.code("A router that can return", "A router that returns an unknown key (executed)", '''
def surprising(state):
    return "medium" if 10 <= state["n"] < 100 else "low"

with_map = build(surprising, {"low": "small", "high": "large"})
print("n=5  with map   ", with_map.invoke({"n": 5, "log": []})["log"])
try:
    with_map.invoke({"n": 50, "log": []})
except KeyError as e:
    print("n=50 with map    KeyError", e)

without_map = build(lambda state: "medium")                        # no node has this name
print("n=50 without map", without_map.invoke({"n": 50, "log": []})["log"])
''', "With a map: an error on one branch only. Without a map: a warning in the log, no exception, and a run that looks complete.")
p.sub("`compile()` cannot help, and that is not a gap in the implementation: the set of values a Python function can return is not computable. The check has to come from how you write the router.",
      "`compile()` cannot see what an ordinary function may return. But you can tell it: if the router has a `Literal` return type, the possible targets are read from the annotation and checked.")
p.prog("`compile()` cannot see", "A Literal return type is checked by compile() (executed)", '''
def typed(state) -> Literal["small", "medium"]:
    return "small" if state["n"] < 10 else "medium"

try:
    build(typed)
except ValueError as e:
    print("compile():", e)
''', "The mistake is found before the first request. The annotation also gives the drawing its edges.")
p.sub("compile() cannot check the map, because the return values are not knowable statically", "An unknown key fails at run time, unless the router has a Literal type")
p.code("If the router returns node names", "If the router returns node names (executed)", '''
def by_name(state) -> Literal["small", "large"]:
    return "small" if state["n"] < 10 else "large"

print(build(by_name).invoke({"n": 5, "log": []})["log"])           # no map needed
''', "Works, and now the router knows node names.")
p.code("END as a destination", "END as a destination (executed)", '''
print(build(lambda state: END if state["n"] < 10 else "large").invoke({"n": 5, "log": []})["log"])
''', "A router can finish the run.")
p.code("A list fans out", "A list fans out (executed)", '''
print(build(lambda state: ["small", "large"]).invoke({"n": 5, "log": []})["log"])
''', "Both run in the next superstep.")
p.sub("8.6 said a fan-in node waits for every incoming path. Combine that with a router that only ever selects one branch, and the obvious worry is a hang — the join waiting forever for a branch that will never run.",
      "Lesson 8.6 showed two ways to connect a join. After a router they behave very differently, because one of the branches will never run.")
p.code("Router always picks", "The router always picks “a”; “join” comes after a and b (executed)", '''
class J(TypedDict):
    log: Annotated[list[str], operator.add]
    from_b: str

def join_after_router(kind):
    g = StateGraph(J)
    g.add_node("start", say("start")); g.add_node("a", say("a"))
    g.add_node("b", lambda state: {"log": ["b"], "from_b": "data"})
    g.add_node("join", lambda state: {"log": [f"join, from_b={state.get('from_b', 'missing')}"]}, defer=(kind == "defer"))
    g.add_edge(START, "start")
    g.add_conditional_edges("start", lambda state: "a", ["a", "b"])
    if kind == "list":
        g.add_edge(["a", "b"], "join")
    else:
        g.add_edge("a", "join"); g.add_edge("b", "join")
    return g.compile()

for kind in ("separate", "list", "defer"):
    print(f"{kind:9}", join_after_router(kind).invoke({"log": []})["log"])
''', "With the list form the join **never ran**. There is no error and no hang; the run just ends early.")
p.trace("The router always picks", "A join after a router", "Choose how the join is connected. The router always takes `a`.", '''
x, y = join_after_router("separate"), join_after_router("list")
dump(x, record(x, {"log": []}, "separate edges", {2: "The edge from `a` fires.", 3: "`join` runs although `b` never did. `from_b` is missing, and nothing warned about it."}),
     record(y, {"log": []}, "one edge with a list", {2: "`a` has arrived. The edge also needs `b`, which will never come. The run ends here, without the join."}))
''')
p.sub("Scheduled, not declared", "Two quiet failures")
p.sub("So 8.6's rule needs stating more precisely: a fan-in node waits for every incoming path that was **scheduled**, not every path that was declared. A branch the router skipped is not pending, so there is nothing to wait for.",
      "Separate edges: the join runs, and must cope with missing data. One edge with a list: the join waits for a source that was skipped, nothing is left to run, and the graph ends without the join.")
p.sub("That is the right behaviour — the alternative is a hang — and it moves the risk somewhere less obvious.", "After a router, use separate edges if exactly one branch runs, or `defer=True` if several may run. Never use the list form there. And let the join check which keys are set.")
p.drop("What the join node then reads")
p.sub("**No deadlock when a router skips a fan-in branch** — `join` ran with one branch complete.", "**A router skips a branch: a join with separate edges runs with missing data, a join with a list edge never runs.**")
p.sub("**A fan-in waits for every SCHEDULED incoming path, not every declared one.**", "**After a router, connect a join with separate edges or `defer=True`**, not with a list.")
p.sub("So the rule is more precise than 'a fan-in waits for all its incoming paths': it waits for every path that was scheduled, not every path that was declared. A branch the router never selected is not pending, so there is nothing to wait for.",
      "It depends on how the join is connected. With separate edges it runs when one branch arrives, with the data of the other missing. With `add_edge([a, b], join)` it waits for both, so after a router it never runs, and the graph ends without an error.")
p.sol("solution.py", '''
from enum import StrEnum

class Route(StrEnum):
    BILLING = "billing"
    TECH = "tech"
    HUMAN = "human"                                  # the default for everything unexpected

KEYWORDS = {"invoice": Route.BILLING, "refund": Route.BILLING, "crash": Route.TECH}

class Ticket(TypedDict):
    text: str
    log: Annotated[list[str], operator.add]

def route_ticket(state: Ticket) -> Route:
    return next((r for word, r in KEYWORDS.items() if word in state["text"].lower()), Route.HUMAN)

g = StateGraph(Ticket)
for r in Route:
    g.add_node(r.value, say(r.value))
g.add_conditional_edges(START, route_ticket, {r: r.value for r in Route})      # total by construction
desk = g.compile()

# the router is a pure function: test it without a graph
cases = {"Where is my refund?": Route.BILLING, "It crashes": Route.TECH, "Hello??": Route.HUMAN, "": Route.HUMAN}
assert all(route_ticket({"text": t, "log": []}) == want for t, want in cases.items())
assert {route_ticket({"text": t, "log": []}) for t in cases} == set(Route), "a route without a test"
for t in cases:
    print(f"{t!r:24}", desk.invoke({"text": t, "log": []})["log"])
''', ["The map is built from the enum, so a new member without a node fails at once: `add_node` and the map use the same list.", "`HUMAN` is the default. A router without a default is a bug that waits for its input.", "The second assertion fails when somebody adds a route and forgets to test it."],
      body=["Route support tickets to billing, tech or a human. Make a missing destination **impossible**: define the outcomes once, build the nodes and the map from them, and add a default. Then test the router without a graph."],
      requirements=["Outcomes are defined in one place", "Unexpected text goes to a human", "A test fails if a route has no test case"], hint="A `StrEnum` can be iterated, and its members are strings.")
p.save()
