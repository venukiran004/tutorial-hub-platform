from mk import *
p = Patch("10.1")
p.code("Nesting", "Nesting (executed)", '''
import operator
from typing import Annotated, TypedDict
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import START, StateGraph
from langgraph.types import Command, interrupt

class S(TypedDict):
    text: str
    steps: Annotated[list[str], operator.add]

def node(name, f=lambda s: s):
    return lambda state: {"text": f(state["text"]), "steps": [name]}

inner = StateGraph(S).add_sequence([("clean", node("clean", str.strip)), ("upper", node("upper", str.upper))]).add_edge(START, "clean").compile()

outer = StateGraph(S)
outer.add_node("inner", inner)                          # the compiled graph is the node
outer.add_node("finish", node("finish"))
outer.add_edge(START, "inner"); outer.add_edge("inner", "finish")
app = outer.compile(checkpointer=InMemorySaver())
t = {"configurable": {"thread_id": "1"}}
print(app.invoke({"text": " hello ", "steps": []}, t))
''', "The inner graph ran as one node, and its steps merged into the outer state.")
p.prog("Nesting", "The reducer runs at the border as well (executed)", '''
outer2 = StateGraph(S)
outer2.add_node("prepare", node("prepare")); outer2.add_node("inner", inner)
outer2.add_edge(START, "prepare"); outer2.add_edge("prepare", "inner")
print(outer2.compile().invoke({"text": " hello ", "steps": []})["steps"])
''', "`prepare` appears twice. The inner graph **starts** with the parent's list and returns the whole list, and the parent's `operator.add` appends it to what is already there. `add_messages` does not have this problem, because it recognises messages by their id. For other lists, use the explicit wrapper below.")
p.code("No shared data key", "No shared data key (executed)", '''
class Inner(TypedDict):
    content: str                                        # the parent calls this key "text"
    steps: Annotated[list[str], operator.add]

def shout(state):
    return {"content": state.get("content", "<nothing arrived>").upper(), "steps": [f"inner saw {state.get('content')!r}"]}

inner_b = StateGraph(Inner).add_node("shout", shout).add_edge(START, "shout").compile()
g = StateGraph(S).add_node("inner", inner_b).add_edge(START, "inner").compile()
print(g.invoke({"text": "hi", "steps": []}))
''', "The `steps` key merged; `content` and `text` never met.")
p.code("When the schemas should not", "When the schemas should not be coupled (executed)", '''
def call_inner(state: S):
    result = inner_b.invoke({"content": state["text"], "steps": []})
    return {"text": result["content"], "steps": ["inner done"]}

g = StateGraph(S)
g.add_node("prepare", node("prepare")); g.add_node("inner", call_inner)
g.add_edge(START, "prepare"); g.add_edge("prepare", "inner")
print(g.compile().invoke({"text": "hi", "steps": []}))
''', "The mapping is explicit and in one place. Nothing is doubled, and nothing is lost.")
p.code("The parent's history", "The parent's history (executed)", '''
for c in app.get_state_history(t):
    print(f"step={c.metadata['step']:>2}  next={str(c.next):15} steps={c.values.get('steps')}")
''', "The inner nodes do not appear — `clean` and `upper` arrived together in one step.")
p.prog("Which matters exactly when you want", "Looking inside: subgraphs=True (executed)", '''
asking = StateGraph(S)
asking.add_node("clean", node("clean", str.strip))
asking.add_node("ask", lambda state: {"steps": [f"human said {interrupt('publish?')}"]})
asking.add_edge(START, "clean"); asking.add_edge("clean", "ask")
parent = StateGraph(S).add_node("review", asking.compile()).add_edge(START, "review").compile(checkpointer=InMemorySaver())

for ns, update in parent.stream({"text": " hi ", "steps": []}, t, stream_mode="updates", subgraphs=True):
    print(ns[0].split(":")[0] if ns else "(parent)", update)
s = parent.get_state(t, subgraphs=True)
print("parent waits at", s.next, "- inside:", s.tasks[0].state.next)
print(parent.invoke(Command(resume="yes"), t)["steps"])
''', "The subgraph was compiled **without** a checkpointer and uses the parent's. An `interrupt()` inside it pauses the whole run, and the resume goes to the parent.")
p.trace("Nesting", "What the parent sees", "The inner graph has two nodes, and the parent shows one step.", '''
a2 = outer.compile()
dump(a2, record(a2, {"text": " hello ", "steps": []}, "run", {1: "Two inner nodes ran, and their updates arrived together. The parent has one checkpoint for both."}))
''')
p.sol("solution.py", '''
# a contract between parent and subgraph that a rename breaks visibly
def connect(sub, into: dict, out: dict):
    """into: {inner key: parent key}; out: {parent key: inner key}. Checked when the graph is built."""
    unknown = (set(into) - set(sub.get_input_jsonschema()["properties"])) | (set(out.values()) - set(sub.get_output_jsonschema()["properties"]))
    if unknown:
        raise KeyError(f"the subgraph has no key {sorted(unknown)}")
    def node(state):
        result = sub.invoke({i: state[p] for i, p in into.items()})
        return {p: result[i] for p, i in out.items()}
    return node

g = StateGraph(S)
g.add_node("inner", connect(inner_b, {"content": "text"}, {"text": "content"}))
g.add_edge(START, "inner")
print(g.compile().invoke({"text": "hi", "steps": ["old"]}))

try:
    connect(inner_b, {"body": "text"}, {"text": "content"})          # somebody renamed the key
except KeyError as e:
    print("found when building:", e)
''', ["A compiled graph is a node. It receives the parent's values for all keys with the same name.", "Without a shared key nothing arrives and nothing is reported.", "With a shared list and `operator.add`, the parent's entries come back a second time.", "The test for nesting: does somebody invoke the inner graph on its own? If not, a longer flat graph is easier to read."],
      body=["Write `connect(subgraph, into, out)`, which returns a node that calls the subgraph with an explicit mapping. A key that the subgraph does not have must be found **when the graph is built**, not in production."],
      requirements=["No key is shared by accident", "Entries of the parent's list are not doubled", "A renamed inner key raises while building"], hint="A compiled graph describes its own keys: `sub.get_input_jsonschema()['properties']`.")
p.save()
