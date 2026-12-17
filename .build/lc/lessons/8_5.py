from mk import *
p = Patch("8.5")
p.code("No runtime required", "No runtime required (executed)", '''
import operator
from typing import Annotated, TypedDict
from langgraph.graph import START, StateGraph

class S(TypedDict):
    n: int
    log: Annotated[list[str], operator.add]

def double(state: S) -> dict:
    return {"n": state["n"] * 2, "log": [f"doubled to {state['n'] * 2}"]}

print(double({"n": 5, "log": []}))                   # an ordinary function call

def run(node, state):                                # one node in a graph, for the tests below
    g = StateGraph(S)
    g.add_node("node", node); g.add_edge(START, "node")
    return g.compile().invoke(state)
''', "A dict in, a dict out. That is the whole interface.")
p.code("Looks harmless", "Looks harmless (executed)", '''
def whole(state):
    s = dict(state)
    s["n"] = s["n"] * 2
    return s                                         # every key, also the unchanged ones

print(run(whole, {"n": 5, "log": ["existing"]}))
''', "The log entry is now duplicated.")
p.trace("Looks harmless", "Returning the whole state, step by step", "Choose the node. Both double `n`; only one returns the log as well.", '''
def app_of(node):
    g = StateGraph(S); g.add_node("double", node); g.add_edge(START, "double"); return g.compile()
x, y = app_of(whole), app_of(lambda s: {"n": s["n"] * 2})
dump(x, record(x, {"n": 5, "log": ["existing"]}, "returns everything", {1: "`log` was returned unchanged. The reducer adds it to itself."}),
     record(y, {"n": 5, "log": ["existing"]}, "returns only n", {1: "Only `n` is an update. The log stays as it was."}))
''')
p.code("Writing instead of returning", "Writing instead of returning (executed)", '''
from langgraph.checkpoint.memory import InMemorySaver

def mutate(state):
    state["log"].append("mutated")
    return {}

print(run(mutate, {"n": 1, "log": []}))

g = StateGraph(S)
g.add_node("node", mutate); g.add_edge(START, "node")
app = g.compile(checkpointer=InMemorySaver())
print([step for step in app.stream({"n": 1, "log": []}, {"configurable": {"thread_id": "1"}}, stream_mode="updates")])
''', "The list changed, and the stream says the node did nothing. Every tool that shows you what a node did is now wrong.")
p.sub("But the runtime never saw an update: the reducer did not run, so a checkpointer may not record it and a parallel branch working from the same snapshot may not see it.", "But the runtime never saw an update. The reducer did not run, the `updates` stream reports nothing, and a node running in parallel may see the half-changed list.")
p.code("A node that falls off the end", "A node that falls off the end (executed)", '''
def nothing(state):
    pass

print(run(nothing, {"n": 1, "log": []}))
try:
    run(lambda state: 5, {"n": 1, "log": []})
except Exception as e:
    print(type(e).__name__, str(e).splitlines()[0])
''', "`None` is accepted as *no update*. Any other value that is not a dict is an error.")
p.code("Node-level caching", "Node-level caching (executed)", '''
from langgraph.cache.memory import InMemoryCache
from langgraph.types import CachePolicy

class Q(TypedDict):
    question: str
    turn: int
    docs: list[str]

calls = []
def retrieve(state: Q) -> dict:
    calls.append(state["question"])                  # stands for a slow search
    return {"docs": [f"result for {state['question']}"]}

def build(policy):
    g = StateGraph(Q)
    g.add_node("retrieve", retrieve, cache_policy=policy)
    g.add_edge(START, "retrieve")
    return g.compile(cache=InMemoryCache())

for name, policy in (("default key", CachePolicy(ttl=300)), ("key_func", CachePolicy(ttl=300, key_func=lambda state: state["question"]))):
    calls.clear(); app = build(policy)
    for turn in range(3):
        app.invoke({"question": "refund rules", "turn": turn})
    print(f"{name:12} searches: {len(calls)} of 3")
''', "**The default cache key is the whole input state**, so the changing `turn` makes every call a miss. `key_func` limits the key to what the node reads.")
p.sol("solution.py", '''
# the same three mistakes, caught by a wrapper that every node can use
import copy, functools

def strict(node):
    @functools.wraps(node)
    def wrapper(state):
        before = copy.deepcopy(dict(state))
        update = node(state)
        if dict(state) != before:
            raise RuntimeError(f"{node.__name__} changed the state in place")
        if update is None:
            raise RuntimeError(f"{node.__name__} returned None; return {{}} if nothing changes")
        same = [k for k in update if k in before and update[k] == before[k] and isinstance(update[k], list) and update[k]]
        if same:
            raise RuntimeError(f"{node.__name__} returned unchanged lists: {same}")
        return update
    return wrapper

for node in (double, whole, mutate, nothing):
    try:
        print(f"{node.__name__:8}", run(strict(node), {"n": 5, "log": ["existing"]}))
    except RuntimeError as e:
        print(f"{node.__name__:8} caught: {e}")
''', ["Each mistake runs without an error in LangGraph. The wrapper makes all three visible in the first test run.", "The deep copy costs time, so use the wrapper in tests and in development, not in production.", "The check for unchanged lists can report a false alarm, if a node really wants to add the same entries again. Such a node can do without the wrapper."],
      body=["Make the three mistakes on purpose: return the whole state, change the state in place, return `None`. Then write `strict(node)`, a wrapper that detects all three and names the node."],
      requirements=["Correct nodes pass unchanged", "Each message names the node and the mistake", "Say where you would use the wrapper and where not"], hint="Compare the state with a deep copy from before the call.")
p.save()
