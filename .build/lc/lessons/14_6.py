from mk import *
p = Patch("14.6")
p.code("Read from the checkpointer", "Read from the checkpointer after the failure (executed)", '''
import operator
from typing import Annotated, TypedDict
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import START, StateGraph
from langgraph.types import RetryPolicy

class S(TypedDict, total=False):
    order: str
    steps: Annotated[list[str], operator.add]
    handles: Annotated[dict, operator.or_]

ran, down = [], {"ship"}
def step(name, handle=None):
    def node(s):
        ran.append(name)
        if name in down: raise ConnectionError("warehouse API returned 503")
        return {"steps": [name], "handles": {name: handle} if handle else {}}
    return node

g = StateGraph(S)
for n, h in (("validate", None), ("charge", "txn_8841"), ("ship", None)):
    g.add_node(n, step(n, h), retry_policy=RetryPolicy(max_attempts=3, initial_interval=.01, retry_on=ConnectionError))
g.add_edge(START, "validate"); g.add_edge("validate", "charge"); g.add_edge("charge", "ship")
app = g.compile(checkpointer=InMemorySaver())
cfg = {"configurable": {"thread_id": "ORD-4471"}}

try: app.invoke({"order": "ORD-4471"}, cfg)
except ConnectionError as e: print("the caller saw:", type(e).__name__, "-", e)
snap = app.get_state(cfg)
print("next     :", snap.next)
print("completed:", snap.values["steps"])
print("tasks    :", [(t.name, t.error) for t in snap.tasks])
print("has a checkpoint id:", bool(snap.config["configurable"]["checkpoint_id"]), "| attempts of ship:", ran.count("ship"))
''', "The state is **not** lost.")
p.code("What goes in", "What goes in (executed)", '''
EFFECTS = {"charge", "ship"}                                  # steps that change something outside

def dead_letter(app, cfg, error):
    s = app.get_state(cfg); t = next(t for t in s.tasks if t.error)
    done = s.values.get("steps", [])
    return {"thread_id": cfg["configurable"]["thread_id"], "checkpoint_id": s.config["configurable"]["checkpoint_id"],
            "failed_node": t.name, "error_type": type(error).__name__, "error": str(error), "completed_steps": done,
            "effects_already_applied": [x for x in done if x in EFFECTS], "compensation_handles": s.values.get("handles", {})}
letter = dead_letter(app, cfg, ConnectionError("warehouse API returned 503"))
for k, v in letter.items(): print(f"{k:24} {'(set)' if k == 'checkpoint_id' else v}")
''', "`effects_already_applied` and the handles are what a person needs first. Add the time, the number of attempts and whether the customer has noticed.")
p.code("invoke(None, cfg) after", "invoke(None, cfg) after fixing the dependency (executed)", '''
down.clear(); ran.clear()
out = app.invoke(None, cfg)
print("steps:", out["steps"], "| ran now:", ran)
ran.clear(); app.invoke({"order": "ORD-4471"}, cfg)
print("the wrong call, with an input, ran:", ran)
''', "**Only the failed step** executed. The second call passes an input, so it starts again and charges the card twice.")
p.prog("invoke(None, cfg) after", "The last attempt as a node: error_handler (executed)", '''
from langgraph.errors import NodeError
queue = []
def to_queue(state, error: NodeError):
    queue.append({"order": state["order"], "node": error.node, "error": str(error.error)})
    return {"steps": ["parked"]}
def broken(s): raise ConnectionError("503")
h = StateGraph(S).add_node("ship", broken, error_handler=to_queue, retry_policy=RetryPolicy(max_attempts=2, initial_interval=.01, retry_on=ConnectionError)).add_edge(START, "ship").compile()
print(h.invoke({"order": "ORD-9"})["steps"], queue)
''', "The handler runs after the last attempt. The run ends normally, so the caller can say *we are working on it*.")
p.sol("solution.py", '''
# a queue that can be drained: grouped, with age, an owner, and a resume instead of a new run
from collections import Counter
from datetime import datetime, timedelta, timezone
now = datetime(2026, 3, 15, tzinfo=timezone.utc)
OWNER = {"ship": "logistics", "charge": "payments"}

down.add("ship"); letters = []
for i, days in enumerate((4, 1, 0)):
    c = {"configurable": {"thread_id": f"ORD-{i}"}}
    try: app.invoke({"order": f"ORD-{i}"}, c)
    except ConnectionError as e: letters.append({**dead_letter(app, c, e), "first_seen": now - timedelta(days=days), "tries": 0})

def dashboard(letters):
    groups = Counter((l["failed_node"], l["error_type"]) for l in letters)
    oldest = max((now - l["first_seen"]).days for l in letters) if letters else 0
    print(f"{len(letters)} open, groups {dict(groups)}, oldest {oldest} days", "-> page " + OWNER[letters[0]["failed_node"]] if oldest > 2 else "")

def drain(letters, max_tries=2):
    left = []
    for l in letters:
        if l["tries"] >= max_tries: left.append(l); continue                   # a person has to look
        try: app.invoke(None, {"configurable": {"thread_id": l["thread_id"]}})
        except ConnectionError: left.append({**l, "tries": l["tries"] + 1})
    return left

dashboard(letters)
letters = drain(letters); print("still down, tries:", [l["tries"] for l in letters])
down.clear(); ran.clear()
letters = drain(letters); print("drained, left:", len(letters), "| steps that ran:", ran)
''', ["Three entries with one cause are one problem. The groups show that.", "The alert uses the **age** of the oldest entry. The number of entries only shows how many arrive.", "The drain resumes. `validate` and `charge` did not run again.", "The number of tries is limited, so a letter that can never work does not stay in a loop."],
      body=["Build a dead letter queue for the order graph: group the entries, alert the owner when the oldest entry is too old, and drain the queue by **resuming** each run. Prove that no card is charged twice."],
      requirements=["One record per failed run, built from the checkpoint", "Groups by node and error type", "The alert depends on age", "The drain runs only the failed step"], hint="`app.invoke(None, {'configurable': {'thread_id': ...}})` continues a run.")
p.save()
