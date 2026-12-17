from mk import *
p = Patch("8.3")
p.code("Two nodes, one key, no reducer", "Two nodes, one key, no reducer (executed)", '''
import operator
from typing import Annotated, TypedDict
from langgraph.graph import END, START, StateGraph

class NoReducer(TypedDict):
    messages: list[str]

def a(state): return {"messages": ["from a"]}
def b(state): return {"messages": ["from b"]}

def in_sequence(schema):
    g = StateGraph(schema)
    g.add_node("a", a); g.add_node("b", b)
    g.add_edge(START, "a"); g.add_edge("a", "b"); g.add_edge("b", END)
    return g.compile()

print(in_sequence(NoReducer).invoke({"messages": []}))
''', "`'from a'` is gone.")
p.code("Annotated metadata is the reducer", "Annotated metadata is the reducer (executed)", '''
class WithReducer(TypedDict):
    messages: Annotated[list[str], operator.add]

print(in_sequence(WithReducer).invoke({"messages": []}))
''', "The runtime now calls `operator.add(existing, update)` for that key.")
p.trace("Annotated metadata is the reducer", "The same two nodes, with and without a reducer", "Choose the schema. Both nodes return exactly the same updates.", '''
x, y = in_sequence(NoReducer), in_sequence(WithReducer)
dump(x, record(x, {"messages": []}, "no reducer", {1: "`a` writes its list.", 2: "`b` returns `['from b']`, and the runtime **replaces** the value. The first entry is lost."}),
     record(y, {"messages": []}, "operator.add", {1: "`a` writes its list.", 2: "`b` returns the same `['from b']`. This time the runtime calls `operator.add(old, new)`."}))
''')
p.code("Two parallel nodes writing the same key", "Two parallel nodes writing the same key (executed)", '''
def in_parallel(schema, nodes):
    g = StateGraph(schema)
    for name, node in nodes.items():
        g.add_node(name, node); g.add_edge(START, name)
    return g.compile()

for schema in (NoReducer, WithReducer):
    try:
        print(schema.__name__, in_parallel(schema, {"a": a, "b": b}).invoke({"messages": []}))
    except Exception as e:
        print(schema.__name__, type(e).__name__, str(e).splitlines()[0])
''', "Loud, specific, and it names the fix.")
p.sub("Updates within a superstep are applied in an order you do not control, so a reducer whose result depends on order produces nondeterministic state. `operator.add` on lists is associative and **not** commutative — `[a] + [b]` is not `[b] + [a]`.",
      "Which of two parallel updates is applied first? Not the one that finishes first. LangGraph **sorts the tasks by node name** before it applies their updates, so the result is the same in every run. The program gives the first node the shortest wait and shows it.")
p.prog("Which of two parallel updates", "The order of parallel updates (executed)", '''
import time
def node(name, wait):
    def run(state):
        time.sleep(wait)
        return {"messages": [name]}
    return run

fast_first = {"zeta": node("zeta", 0), "alpha": node("alpha", .2), "mid": node("mid", .1)}
print("finished:  zeta, mid, alpha")
print("applied:  ", ", ".join(in_parallel(WithReducer, fast_first).invoke({"messages": []})["messages"]))
''', "Alphabetical, whatever the speed. Branches created with `Send` (lesson 10.2) are applied in the order in which they were created.")
p.sub("Updates within a superstep arrive in an order you do not control", "Reducers whose result does not depend on the order")
p.sub("list concatenation — order reflects scheduling", "list concatenation — the order follows the node names")
p.sub("“last write wins” — which write is last?", "“last write wins” — the last *name* wins, so renaming a node changes the result")
p.sub("Parallel appends produce a scheduling order", "The order is stable, and it means nothing")
p.sub("Two parallel nodes appending to one list produce an order that reflects node scheduling rather than anything meaningful. That is usually fine — for a set of retrieved documents, order does not matter — and it is not fine when the list is read as a sequence.",
      "The list comes out in the order of the node names. For a set of retrieved documents that does not matter. It does matter when the list is read as a sequence, because renaming a node then changes the result.")
p.sub("If the order matters, the options are a reducer that sorts deterministically, or a separate key per node so there is no merge to order. Reaching for “whichever arrives first wins” is the one answer that cannot work, because *first* is not defined.",
      "If the order matters, store a sort key with each entry (a time, a position, a score) and sort in the reader or in the reducer, or give each node its own key.")
p.sub("**Updates are applied in an order you do not control.**", "**Parallel updates are applied in the order of the node names**, not in the order of finishing.")
p.sub("**Numbers, set union and max/min are safe under reordering; list concatenation is not.**", "**Numbers, set union and max/min give the same result in any order; list concatenation does not.**")
p.sub("**If order matters, sort deterministically or use a key per node** — ‘first wins’ is undefined.", "**If the order has a meaning, store a sort key** — a node name is not a meaning.")
p.code("Deduplicating a fan-in", "Deduplicating a fan-in (executed)", '''
def merge_unique(current: list[str], update: list[str]) -> list[str]:
    return list(dict.fromkeys(current + update))             # keeps the first of each, in order

class Docs(TypedDict):
    docs: Annotated[list[str], merge_unique]

fetchers = {"fetch_web": lambda s: {"docs": ["doc1", "doc2"]}, "fetch_wiki": lambda s: {"docs": ["doc2", "doc3"]}}
print(in_parallel(Docs, fetchers).invoke({"docs": []}))
''', "`doc2` was returned by both fetchers and appears once.")
p.code("The third behaviour, measured", "add_messages replaces by id (executed)", '''
from langchain_core.messages import AIMessage, HumanMessage, RemoveMessage
from langgraph.graph.message import add_messages

history = [HumanMessage("hello", id="m1")]
line = lambda ms: [(m.type, m.content, m.id) for m in ms]
print("append ", line(add_messages(history, [AIMessage("hi", id="m2")])))
print("same id", line(add_messages(history, [HumanMessage("HELLO EDITED", id="m1")])))
print("remove ", line(add_messages(history, [RemoveMessage(id="m1")])))
print("tuple  ", [(m.type, m.content) for m in add_messages(history, [("ai", "from a tuple")])])
''', "The same-id update **replaced** rather than appended, and `RemoveMessage` deletes.")
p.add("add_messages replaces by id", H2("07", "overwrite", "Getting past a reducer"),
      P("An append-only key can only grow. Sometimes you must replace it: after summarising, or to reset a list before a new round. Wrap the value in `Overwrite` and the reducer is skipped for that update."))
p.prog("An append-only key can only grow", "Overwrite skips the reducer once (executed)", '''
from langgraph.types import Overwrite

def compact(state):
    return {"messages": Overwrite([f"summary of {len(state['messages'])} messages"])}

g = StateGraph(WithReducer)
g.add_node("a", a); g.add_node("compact", compact); g.add_node("b", b)
g.add_edge(START, "a"); g.add_edge("a", "compact"); g.add_edge("compact", "b")
print(g.compile().invoke({"messages": ["old 1", "old 2"]}))
''', "Two parallel nodes that both send an `Overwrite` for one key raise `InvalidUpdateError`.")
p.sol("solution.py", '''
# a reducer with a rule: keep the newest entry per customer, whatever arrives first
def newest(current: dict, update: dict) -> dict:
    out = dict(current)
    for key, (stamp, value) in update.items():
        if key not in out or stamp > out[key][0]:
            out[key] = (stamp, value)
    return out

class Orders(TypedDict):
    status: Annotated[dict, newest]

crm  = lambda s: {"status": {"ann": (2, "shipped"), "bob": (1, "open")}}
shop = lambda s: {"status": {"ann": (1, "open"), "cleo": (3, "paid")}}
one = in_parallel(Orders, {"crm": crm, "shop": shop}).invoke({"status": {}})
two = in_parallel(Orders, {"a_shop": shop, "z_crm": crm}).invoke({"status": {}})
print(one["status"]); print("same result after renaming the nodes:", one == two)

# and the three failures of the lesson, as assertions
assert in_sequence(NoReducer).invoke({"messages": []})["messages"] == ["from b"]
assert in_sequence(WithReducer).invoke({"messages": []})["messages"] == ["from a", "from b"]
''', ["Without a reducer a later update replaces an earlier one. On parallel paths the same omission is an error.", "The reducer has the signature `(current, update) -> merged`. It must not change its arguments.", "`newest` decides by the time stamp in the data. Its result does not depend on node names, which is the property to aim for."],
      body=["(a) Show the two failures of a missing reducer: in sequence and in parallel. (b) Two systems report the status of the same orders, each entry with a time stamp. Write a reducer that keeps the **newest** entry per customer, and prove that renaming the nodes does not change the result."],
      requirements=["Both failures are shown as assertions or printed errors", "The reducer does not change its arguments", "The result is the same for any node names"],
      hint="Store each value as `(time stamp, value)` and compare the stamps.")
p.sub("Updates in a superstep are applied in an order you do not control, so list concatenation under a fan-in produces an order that reflects node scheduling. That is harmless for a set of retrieved documents and a real bug if the list is read as a sequence. Addition on numbers, set union and max are all commutative and safe; 'last write wins' is not even well defined, because there is no last.",
      "Updates in a superstep are applied in the order of the node names, not in the order of finishing. So the result is the same in every run, and it has no meaning: renaming a node changes the order of a concatenated list. That is harmless for a set of retrieved documents and a bug if the list is read as a sequence. Addition on numbers, set union and max do not depend on the order.")
p.sub("Updates in a superstep are applied in an order I do not control, so I want a reducer that is commutative where possible — addition on numbers, set union, max. List concatenation is not, so a parallel fan-in into a list produces scheduling order.",
      "Updates in a superstep are applied sorted by node name, so I want a reducer whose result does not depend on the order — addition on numbers, set union, max. List concatenation does, so a parallel fan-in into a list comes out in the order of the names.")
p.save()
