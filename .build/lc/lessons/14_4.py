from mk import *
p = Patch("14.4")
p.code("Four steps, failing at the third", "Four steps, failing at the third (executed)", '''
world = {"reserved": False, "charged": False, "shipped": False, "emailed": False}
def do(key):
    def act(): world[key] = True
    return act
def undo(key):
    def act(): world[key] = False
    return act
def ship(): raise ConnectionError("warehouse API down")

STEPS = {"reserve stock": (do("reserved"), undo("reserved")), "charge the card": (do("charged"), undo("charged")),
         "ship": (ship, None), "email the customer": (do("emailed"), None)}          # None: cannot be undone

def run(plan):
    done = []
    for name in plan:
        try: STEPS[name][0](); done.append(name)
        except ConnectionError as e: return done, f"{name} ({e})"
    return done, None

done, failed = run(list(STEPS))
print("completed:", done, "\\nfailed at:", failed, "\\nworld    :", world)
''', "The card is charged and nothing has shipped.")
p.code("Unwinding", "Unwinding (executed)", '''
def compensate(done):
    for name in reversed(done):
        back = STEPS[name][1]
        print(f"  {name:19}", "undone" if back else "CANNOT BE UNDONE")
        if back: back()
compensate(done); print(world)
''', "Last done, first undone.")
p.code("With the email moved", "With the email moved to step 1 (executed)", '''
done, failed = run(["email the customer", "reserve stock", "charge the card", "ship"])
print("failed at:", failed); compensate(done)
''', "The customer has been told their order is confirmed. It is not.")
p.prog("The check is mechanical", "The check, before the plan runs (executed)", '''
def check(plan):
    """A step that cannot be undone must not stand before one that can."""
    for i, name in enumerate(plan):
        later = [n for n in plan[i + 1:] if STEPS[n][1]]
        if STEPS[name][1] is None and later: return f"{name!r} runs before {later}"
    return "ok"
print(check(list(STEPS)), "|", check(["email the customer", "reserve stock", "charge the card", "ship"]))
''', "Run it on every plan that a model has written. It costs nothing and it needs no model.")
p.sol("solution.py", '''
# a saga as a graph: handles are stored when a step runs, and a failed undo goes to a person
import operator
from typing import Annotated, TypedDict
from langgraph.graph import END, START, StateGraph

class S(TypedDict, total=False):
    order: str
    handles: Annotated[list[dict], operator.add]              # what an undo will need, in the order of the steps
    failed: str
    undone: Annotated[list[str], operator.add]
    manual: Annotated[list[str], operator.add]

provider = {"refund_works": True}
def step(name, handle, ok=True):
    def node(s):
        if not ok: return {"failed": f"{name}: service down"}
        return {"handles": [{"step": name, "handle": f"{handle}_{s['order']}"}]}
    return node

def unwind(s):
    undone, manual = [], []
    for h in reversed(s["handles"]):
        if h["step"] == "charge" and not provider["refund_works"]: manual.append(f"refund {h['handle']} by hand")
        else: undone.append(f"{h['step']} {h['handle']}")
    return {"undone": undone, "manual": manual}

def build(ship_ok):
    g = StateGraph(S)
    steps = [("reserve", step("reserve", "res")), ("charge", step("charge", "txn")), ("ship", step("ship", "shp", ship_ok)), ("email", step("email", "msg"))]
    for name, node in steps: g.add_node(name, node)
    g.add_node("unwind", unwind); g.add_edge(START, "reserve"); g.add_edge("unwind", END)
    for (a, _), b in zip(steps, [n for n, _ in steps[1:]] + [END]):
        g.add_conditional_edges(a, lambda s, b=b: "unwind" if s.get("failed") else b, ["unwind", b])
    return g.compile()

for title, ship_ok, refund in (("all fine", True, True), ("ship fails", False, True), ("ship and refund fail", False, False)):
    provider["refund_works"] = refund
    out = build(ship_ok).invoke({"order": "17"})
    print(f"{title:21} undone={out.get('undone', [])} for a person={out.get('manual', [])}")
''', ["The handle is stored with the step. After the failure nobody has to search for the transaction.", "A step reports its failure as a value, so the graph can route to `unwind`.", "The email is the last step. If it fails, the order is still correct.", "In production each handle is also written to a table outside the graph, because an exception inside a node discards its update (14.3)."],
      body=["Build the saga as a graph. Each step stores the handle that its undo needs. A failure routes to a node that undoes the steps in reverse order. If an undo fails too, the case goes to a person with the exact handle."],
      requirements=["Handles are stored when the step runs", "Undo in reverse order", "The step that cannot be undone comes last", "A failed undo names the transaction for a person"], hint="Give every step a conditional edge: to the next step, or to `unwind` if `failed` is set.")
p.save()
