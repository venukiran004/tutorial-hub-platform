from mk import *
p = Patch("8.8")
p.code("A node that routes itself", "A node that routes itself (executed)", '''
import operator
from typing import Annotated, Literal, TypedDict
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command

class S(TypedDict):
    n: int
    log: Annotated[list[str], operator.add]

def say(name):
    return lambda state: {"log": [name]}

def step(state: S) -> Command[Literal["big", "small"]]:
    n = state["n"] * 2
    return Command(update={"n": n, "log": [f"doubled to {n}"]}, goto="big" if n > 10 else "small")

def build(node):
    g = StateGraph(S)
    g.add_node("step", node); g.add_node("big", say("big")); g.add_node("small", say("small"))
    g.add_edge(START, "step")
    return g

app = build(step).compile()
for n in (2, 20):
    print(f"n={n:<3}", app.invoke({"n": n, "log": []})["log"])
''', "There is no `add_conditional_edges` call — the destination came from the return value.")
p.trace("A node that routes itself", "Update and destination in one step", "The dashed edges come from the `Literal` annotation.", '''
dump(app, record(app, {"n": 2, "log": []}, "n = 2", {1: "One return value carries both: the new `n` and the next node."}), record(app, {"n": 20, "log": []}, "n = 20", {1: "The node computed 40 and decided with it. No other function has to repeat the sum."}))
''')
p.add("Command or a conditional edge?", ) if False else None
p.code("Transferring control", "Transferring control, with the reason attached (executed)", '''
class T(TypedDict):
    topic: str
    log: Annotated[list[str], operator.add]

def triage(state: T) -> Command[Literal["billing", "tech"]]:
    target = "billing" if state["topic"] == "refund" else "tech"
    return Command(update={"log": [f"triage -> {target}"]}, goto=target)

g = StateGraph(T)
g.add_node("triage", triage); g.add_node("billing", say("billing handled it")); g.add_node("tech", say("tech handled it"))
g.add_edge(START, "triage")
desk = g.compile()
for topic in ("refund", "api error"):
    print(f"{topic:10}", desk.invoke({"topic": topic, "log": []})["log"])
''', "One return statement, and the reason travels with the destination.")
p.sub("The cost", "Three traps")
p.code("The fix: declare the possible destinations", "Declare the destinations: the drawing and compile() both use them (executed)", '''
def undeclared(state):                                             # the same node without the annotation
    return step(state)

print("without:", [e[:2] for e in build(undeclared).compile().get_graph().edges])
print("with:   ", [e[:2] for e in app.get_graph().edges])

def wrong(state) -> Command[Literal["big", "smal"]]:               # a typo in the annotation
    return Command(goto="big")
try:
    build(wrong).compile()
except ValueError as e:
    print("compile():", e)
''', "The annotation is read by the renderer and checked by `compile()`.")
p.prog("Declare the destinations", "Two ways a goto surprises you (executed)", '''
def lost(state):
    return Command(update={"log": ["lost"]}, goto="nowhere")       # no such node

print("unknown target:", build(lost).compile().invoke({"n": 1, "log": []})["log"])

g = build(lambda state: Command(update={"log": ["step"]}, goto="big"))
g.add_edge("step", "small")                                        # and a normal edge as well
print("goto plus edge:", g.compile().invoke({"n": 1, "log": []})["log"])
''', "An unknown target ends the run without an exception. And `goto` does not replace a normal edge: **both** targets run.")
p.sol("solution.py", '''
# a handoff that cannot go wrong quietly
NODES = {"billing", "tech"}

def handoff(target: str, reason: str) -> Command:
    if target not in NODES:
        raise ValueError(f"no such desk: {target!r}; choose from {sorted(NODES)}")
    return Command(update={"log": [f"-> {target}: {reason}"]}, goto=target)

def triage2(state: T) -> Command[Literal["billing", "tech"]]:
    if state["topic"] == "refund":
        return handoff("billing", "money")
    return handoff("tech" if "api" in state["topic"] else "tehc", "technical")

g = StateGraph(T)
g.add_node("triage", triage2)
for n in NODES:
    g.add_node(n, say(f"{n} done"))
g.add_edge(START, "triage")
app2 = g.compile()
assert {e.target for e in app2.get_graph().edges if e.source == "triage"} == NODES      # the drawing is complete
for topic in ("refund", "api error", "login"):
    try:
        print(f"{topic:10}", app2.invoke({"topic": topic, "log": []})["log"])
    except ValueError as e:
        print(f"{topic:10}", "ValueError:", e)
''', ["Without the check the typo would have ended the run silently for every ticket that is neither a refund nor about the API.", "The assertion compares the drawing with the set of desks. It fails when somebody forgets the annotation.", "The reason is stored together with the move, so the log explains the route."],
      body=["Write `handoff(target, reason)` for a triage node. It must refuse an unknown target with a clear error, and store the reason. Add an assertion that the drawn graph shows every possible handoff."],
      requirements=["A typo in a target raises instead of ending the run", "The node is annotated with its destinations", "The log shows target and reason"], hint="`app.get_graph().edges` lists the edges that the drawing knows.")
p.save()
