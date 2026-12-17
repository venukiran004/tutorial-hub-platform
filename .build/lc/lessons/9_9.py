from mk import *
p = Patch("9.9")
p.code("A three-node run", "A three-node run (executed)", '''
import operator
from typing import Annotated, TypedDict
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import START, StateGraph

calls = []
class S(TypedDict):
    n: int
    trace: Annotated[list[str], operator.add]

def node(name, f):
    def run(state):
        calls.append(name); n = f(state["n"])
        return {"n": n, "trace": [f"{name} -> {n}"]}
    return run

g = StateGraph(S).add_sequence([("double", node("double", lambda n: n * 2)), ("add_ten", node("add_ten", lambda n: n + 10)), ("final", node("final", lambda n: n))])
g.add_edge(START, "double")
app, t = g.compile(checkpointer=InMemorySaver()), {"configurable": {"thread_id": "tt"}}
print(app.invoke({"n": 5, "trace": []}, t)["trace"])

def history():
    for c in app.get_state_history(t):
        print(f"step={c.metadata['step']:>2} {c.metadata['source']:6} next={str(c.next):14} n={c.values.get('n')!s:4} id=..{c.config['configurable']['checkpoint_id'][-4:]}")
history()
''', "Each entry carries a `checkpoint_id` — an address.")
p.code("Pass the old checkpoint's config", "Pass the old checkpoint's config back to invoke (executed)", '''
step1 = next(c for c in app.get_state_history(t) if c.next == ("add_ten",))
calls.clear()
print(app.invoke(None, step1.config)["trace"])
print("nodes executed:", calls)
''', "`double` is history. The two nodes after the checkpoint ran again.")
p.code("update_state at an old checkpoint", "update_state at an old checkpoint (executed)", '''
fork = app.update_state(step1.config, {"n": 100})
print("edited:  ", app.invoke(None, fork)["trace"])
print("original:", step1.values, "(unchanged)")
print("newest state of the thread: n =", app.get_state(t).values["n"])
history()
''', "`add_ten -> 110` against the original run's `20`. Nothing was overwritten: the thread now holds three branches, and the newest one is its current state.")
p.trace("update_state at an old checkpoint", "Go back, change a value, run on", "First the original run, then the fork from step 1 with another `n`.", '''
app4, t4 = g.compile(checkpointer=InMemorySaver()), {"configurable": {"thread_id": "v"}}
orig = record(app4, {"n": 5, "trace": []}, "original", {1: "This checkpoint is the one we will come back to: `next = add_ten`."}, config=t4)
at = next(c for c in app4.get_state_history(t4) if c.next == ("add_ten",))
def forked(n):
    f = app4.update_state(at.config, {"n": n})
    r = record(app4, [None], f"fork with n = {n}", {1: f"`add_ten` runs with {n}."}, config=f)
    r["frames"][0]["label"] = "fork"; r["frames"][0]["active"] = []; r["frames"][0]["done"] = ["__start__", "double"]
    r["frames"][0]["note"] = f"The state at step 1, with `n` changed to {n} by `update_state`. `double` will not run again."
    return r
dump(app4, orig, forked(100), forked(-10))
''')
p.sol("solution.py", '''
# recovery and counterfactual, with a payment that must not happen twice
import uuid
charged = {}                                            # the payment provider: one charge per key

def provider_charge(key, amount):
    charged.setdefault(key, amount)                     # a repeated key is a no-op
    return f"charged {charged[key]}"

class Order(TypedDict, total=False):
    amount: int
    key: str
    log: Annotated[list[str], operator.add]

down = {"mail": True}
def prepare(state): return {"key": str(uuid.uuid4()), "log": ["prepared"]}
def pay(state):     return {"log": [provider_charge(state["key"], state["amount"])]}
def notify(state):
    if down["mail"]: raise ConnectionError("mail server is down")
    return {"log": ["mail sent"]}

g = StateGraph(Order).add_sequence([("prepare", prepare), ("pay", pay), ("notify", notify)])
g.add_edge(START, "prepare")
app, t = g.compile(checkpointer=InMemorySaver()), {"configurable": {"thread_id": "order-1"}}
try:
    app.invoke({"amount": 80, "log": []}, t)
except ConnectionError as e:
    print("failed:", e, "| waiting at", app.get_state(t).next)

down["mail"] = False
print("recovered:", app.invoke(None, t)["log"], "| charges:", len(charged))            # continues at notify

before_pay = next(c for c in app.get_state_history(t) if c.next == ("pay",))
app.invoke(None, before_pay.config)                                                    # a careless fork: pays again
print("fork before pay, same key:", len(charged), "charge(s)")
fork = app.update_state(before_pay.config, {"amount": 20, "key": "what-if"})
print("what if 20:", app.invoke(None, fork)["log"], "| charges:", len(charged))
''', ["After a crash, `invoke(None, thread)` continues at the node that failed. The finished nodes do not run again.", "A fork **does** run the nodes after the checkpoint again. The key in the state makes the repeated payment harmless.", "For a what-if you want another effect, so you must change the key as well. In a real system, do that against a test account.", "Debugging, recovery and what-if questions use the same history. Recovery is the one that pays for it."],
      body=["An order run fails at its last step, after the payment. First finish it without paying twice. Then fork from before the payment, once by mistake and once on purpose, and make sure that only the second one creates a new charge."],
      requirements=["Recover from the failure with `invoke(None, thread)`", "The payment is idempotent on a key from the state", "A careless fork creates no second charge", "A what-if run changes amount and key"], hint="`next(c for c in app.get_state_history(t) if c.next == ('pay',))` finds the checkpoint before the payment.")
p.save()
