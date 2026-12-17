from mk import *
p = Patch("8.2")
p.code("Schema, node, edges, compile", "Schema, node, edges, compile (executed)", '''
from typing import TypedDict
from langgraph.graph import END, START, StateGraph

class S(TypedDict):
    value: int

def add_one(state: S) -> dict:
    return {"value": state["value"] + 1}          # only the key that changes

builder = StateGraph(S)
builder.add_node("add_one", add_one)
builder.add_edge(START, "add_one")
builder.add_edge("add_one", END)
app = builder.compile()
print(app.invoke({"value": 1}))
''', "The node returned a **partial update**, not a new state.")
p.code("Three malformed inputs", "Three malformed inputs (executed)", '''
def attempt(app, data):
    try:
        return app.invoke(data)
    except Exception as e:
        return f"{type(e).__name__}: {str(e).splitlines()[0]}"

print("extra key    ", attempt(app, {"value": 1, "extra": 9}))
print("wrong type   ", attempt(app, {"value": "not an int"}))
print("missing key  ", attempt(app, {}))
''', "Only the first is the runtime speaking.")
p.code("A node returning an undeclared key", "A node returning an undeclared key (executed)", '''
def one_node(schema, node):
    g = StateGraph(schema)
    g.add_node("node", node)
    g.add_edge(START, "node")
    return g.compile()

typo = one_node(S, lambda state: {"value": 1, "vlaue": 99})
print(typo.invoke({"value": 0}))
print(list(typo.stream({"value": 0}, stream_mode="updates")))
''', "`vlaue` is gone. Nothing was reported, not even in the `updates` stream of the second line.")
p.code("The node body changes", "Pydantic state: what is checked, and when (executed)", '''
from pydantic import BaseModel, ConfigDict

class SP(BaseModel):
    model_config = ConfigDict(extra="forbid")
    value: int

good = one_node(SP, lambda state: {"value": state.value + 1})      # state.value, not state["value"]
print("valid input       ", attempt(good, {"value": 1}))
print("text with a number", attempt(good, {"value": "41"}))
print("wrong type        ", attempt(good, {"value": "x"}))
print("missing key       ", attempt(good, {}))
print("node output       ", attempt(one_node(SP, lambda state: {"value": "not an int"}), {"value": 1}))
print("undeclared output ", attempt(one_node(SP, lambda state: {"vlaue": 99}), {"value": 1}))
''', "The last two lines are the surprise: what a node **returns** is not validated, even with `extra=\"forbid\"`.")
p.sub("Pydantic validates on every update, with clear errors at the boundary rather than deep in a node body.", "With Pydantic the state is validated each time a node **receives** it, so a bad input is stopped at the door with a clear message. What a node returns is not checked. A wrong value is caught only when the next node starts, and the output of the last node is never checked at all.")
p.sub("or use a Pydantic schema so an unknown field is rejected rather than ignored", "or let each node build its update from a small Pydantic model with `extra=\"forbid\"` and return `model_dump()`. A Pydantic *state* does not help: the program above shows that it drops the unknown key as well")
p.trace("This is how a node's update", "The typo, step by step", "A correct node and one with a typo, recorded from real runs.", '''
def two(second):
    g = StateGraph(S); g.add_node("load", lambda s: {"value": 10}); g.add_node("double", second)
    g.add_edge(START, "load"); g.add_edge("load", "double"); g.add_edge("double", END); return g.compile()
ok, bad = two(lambda s: {"value": s["value"] * 2}), two(lambda s: {"vlaue": s["value"] * 2})
dump(ok, record(ok, {"value": 1}, "returns value", {2: "The returned key exists in the schema, so the state changes."}),
     record(bad, {"value": 1}, "returns vlaue", {2: "The node ran and raised nothing. Its key is not in the schema, so the state after is the state before."}))
''')
p.sol("solution.py", '''
# a helper that makes a typo loud: each node declares what it may write
def checked(schema, node):
    allowed = set(schema.__annotations__)
    def wrapper(state):
        update = node(state) or {}
        if unknown := set(update) - allowed:
            raise KeyError(f"{node.__name__} returned unknown keys {sorted(unknown)}")
        return update
    wrapper.__name__ = node.__name__
    return wrapper

def summarise(state):
    return {"vlaue": 5}

print("plain  ", attempt(one_node(S, summarise), {"value": 1}))
print("checked", attempt(one_node(S, checked(S, summarise)), {"value": 1}))
''', ["A TypedDict tells the runtime which keys exist and how to merge them. It checks no types.", "Pydantic checks the state when a node receives it. The output of the last node is not checked, so validate the final result yourself if it leaves your system.", "An unknown key in an update is dropped with both kinds of schema. The wrapper turns that silence into an error, and costs one line per node."],
      body=["(a) Give a graph an extra input key, a wrong type and a missing key, with a TypedDict and with a Pydantic state, and note which layer raises. (b) Write `checked(schema, node)`, a wrapper that raises as soon as a node returns a key that the schema does not have."],
      requirements=["Say which of the errors come from the runtime and which from the node body", "Show that an unknown output key is dropped with both kinds of schema", "The wrapper keeps the node's name, so traces stay readable"],
      hint="Check the keys of the update against `schema.__annotations__`.")
p.save()
