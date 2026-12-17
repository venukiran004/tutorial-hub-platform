from mk import *
p = Patch("8.6")
p.code("A linear graph", "A linear graph (executed)", '''
import operator
from typing import Annotated, TypedDict
from langgraph.graph import END, START, StateGraph

class S(TypedDict):
    counter: Annotated[int, operator.add]
    log: Annotated[list[str], operator.add]

def say(name):
    return lambda state: {"log": [name]}

g = StateGraph(S)
for name in "abc":
    g.add_node(name, say(name))
g.add_edge(START, "a"); g.add_edge("a", "b"); g.add_edge("b", "c"); g.add_edge("c", END)
print(g.compile().invoke({"log": []})["log"])
''', "An edge from `START` says *this runs first*. The edge to `END` is optional: a path without a next node simply stops.")
p.code("Both increment, and both report", "Both increment, and both report what they saw (executed)", '''
def count(name):
    return lambda state: {"counter": 1, "log": [f"{name} saw counter={state['counter']}"]}

g = StateGraph(S)
g.add_node("left", count("left")); g.add_node("right", count("right"))
g.add_node("after", lambda state: {"log": [f"after saw counter={state['counter']}"]})
g.add_edge(START, "left"); g.add_edge(START, "right")
g.add_edge("left", "after"); g.add_edge("right", "after")
app = g.compile()
print(*app.invoke({"counter": 0, "log": []})["log"], sep="\\n")
''', "Neither parallel node saw the other's update. The next node saw both.")
p.trace("Both increment, and both report", "One superstep, two nodes", "Both nodes get the same snapshot. Their updates are merged together, after both have finished.", '''
dump(app, record(app, {"counter": 0, "log": []}, "", {1: "**Superstep 1.** Both read `counter = 0`. Each returns 1, and the reducer adds both.", 2: "**Superstep 2.** `after` sees the merged state: `counter = 2`."}))
''')
p.sub("Fan-in waits", "Fan-in: wait for all, or run again")
p.sub("The node after the two parallel branches has **two incoming edges** and ran once, not twice. The runtime waits for all of a node's incoming paths before running it, then runs it a single time against the merged state.",
      "In the example, `after` ran once. That is because both branches ended in the **same superstep**. A node runs in the next step whenever *any* of its incoming edges fires. If one branch is longer, the edges fire in different steps, and the join runs **twice**.")
p.sub("Two incoming edges, and the node runs once", "Two branches of equal length: the join runs once")
p.prog("In the example, `after` ran once", "Branches of different length (executed)", '''
def diamond(join):
    g = StateGraph(S)
    for name in ("short", "long1", "long2"):
        g.add_node(name, say(name))
    g.add_edge(START, "short"); g.add_edge(START, "long1"); g.add_edge("long1", "long2")
    if join == "defer":
        g.add_node("join", say("join"), defer=True)          # 3. runs when nothing else is left to do
    else:
        g.add_node("join", say("join"))
    if join == "list":
        g.add_edge(["short", "long2"], "join")               # 2. one edge with two sources: wait for both
    else:
        g.add_edge("short", "join"); g.add_edge("long2", "join")     # 1. two separate edges
    return g.compile()

for join in ("two edges", "list", "defer"):
    print(f"{join:10}", diamond(join).invoke({"counter": 0, "log": []})["log"])
''', "With two separate edges the join ran twice. In a real graph that is two answers, two emails or two payments.")
p.trace("Branches of different length", "Why the join runs twice", "Choose how the join is connected. The three nodes before it are the same.", '''
a, b = diamond("two edges"), diamond("list")
dump(a, record(a, {"counter": 0, "log": []}, "two separate edges", {1: "`short` is done, and its edge already points to `join`.", 2: "`join` runs for the first time, **next to** `long2`.", 3: "Now `long2` has finished, and its edge fires as well. `join` runs a second time."}),
     record(b, {"counter": 0, "log": []}, "one edge with a list", {2: "`short` is done, but the edge has two sources. `join` keeps waiting.", 3: "Both sources have finished. `join` runs once."}))
''')
p.sub("With a precise qualification", "Choose the kind of join")
p.sub("It waits for every incoming path that was **scheduled**, not every path that was declared. 8.7 measures the case that distinguishes those: when a router skips one branch of a fan-in, the join node still runs — there is no deadlock.",
      "Use `add_edge([a, b], join)` when **both** branches always run. Use `defer=True` when some of them may be skipped, or when the number of branches is decided at run time. Two separate edges are right only if running the join once per arrival is what you want.")
p.sub("Which is the right behaviour, and it moves the risk somewhere less obvious: the join node then runs with one branch's contribution absent. That is a node-level concern the topology does not express, and 8.7 has the measurement.",
      "The list form has its own trap: if a router skips one of the sources, the join waits for an arrival that never comes, and the run ends **without** it. Lesson 8.7 shows that.")
p.code("Two ways to express a pipeline", "Two ways to express a pipeline (executed)", '''
from langchain_core.runnables import RunnableLambda

chain = RunnableLambda(lambda x: x + 1) | (lambda x: x * 2)        # the sequence IS the expression
print(chain.invoke(3))

print(sorted(app.builder.edges))                                   # the sequence is data
''', "The edges are data that the runtime reads at each step.")
p.sol("solution.py", '''
# three sources of different length, and a join that must run exactly once
def build(join):
    g = StateGraph(S)
    paths = {"web": 1, "wiki": 2, "files": 3}
    ends = []
    for name, length in paths.items():
        prev = START
        for i in range(length):
            node = f"{name}{i + 1}"; g.add_node(node, say(node)); g.add_edge(prev, node); prev = node
        ends.append(prev)
    g.add_node("report", say("report"), defer=(join == "defer"))
    if join == "list":
        g.add_edge(ends, "report")
    else:
        for e in ends:
            g.add_edge(e, "report")
    return g.compile()

for join in ("separate", "list", "defer"):
    log = build(join).invoke({"counter": 0, "log": []})["log"]
    steps = sum(1 for _ in build(join).stream({"counter": 0, "log": []}, stream_mode="values")) - 1
    print(f"{join:9} report ran {log.count('report')} times, {steps} supersteps")
''', ["With separate edges the report ran once per arrival: three times.", "The list form and `defer=True` both give one run. They differ when a source is skipped: the list form then never runs, the deferred node still does.", "Count how often a join runs in a test. A join that runs twice gives no error, only a wrong result or a double side effect."],
      body=["Build a graph with three sources that need one, two and three steps, and a `report` node that must run **exactly once**. Compare separate edges, one edge with a list, and `defer=True`."],
      requirements=["Count the runs of `report` for each version", "Count the supersteps", "Say which version survives a skipped source"], hint="`stream_mode=\"values\"` gives one item per superstep, plus one for the input.")
p.sub("Explain why a fan-in node runs once rather than twice", "Make a join run exactly once, whatever the length of its branches")
p.sub("**A fan-in node runs once**, against the merged state, after its incoming paths complete.", "**A join with separate edges runs once per superstep in which an edge arrives.** For exactly one run use `add_edge([a, b], join)` or `defer=True`.")
p.sub("A node has two incoming edges from parallel branches. How many times does it run?", "Two parallel branches start at START. One has one node, the other two. Both have their own edge to `join`. How many times does `join` run?")
p.sub("The runtime waits for the node's incoming paths and then executes it a single time with both updates merged. The qualification worth knowing is that it waits for paths that were scheduled rather than declared — if a router skipped one branch, the join still runs, with that branch's contribution absent and no error raised.",
      "A node runs in the step after any of its edges fires. The short branch arrives one step earlier, so `join` runs, and runs again when the long branch arrives. One edge with a list of sources waits for both, and `defer=True` waits until nothing else is left to run.")
p.save()
