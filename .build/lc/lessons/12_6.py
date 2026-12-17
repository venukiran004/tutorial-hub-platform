from mk import *
p = Patch("12.6")
p.code("One generic executor, and a dict", "One generic executor, and a dict (executed)", '''
import operator
from typing import Annotated, TypedDict
from collections import Counter
from langgraph.graph import START, StateGraph
from fake import FakeChatModel

REGISTRY = {"docs":    {"prompt": "You answer from the documentation.", "enabled": True},
            "account": {"prompt": "You answer about accounts.", "enabled": True}}
model = FakeChatModel([lambda m: f"[{m[0].content}]"] * 20)    # answers with the prompt it was given

class S(TypedDict, total=False):
    worker: str
    results: Annotated[list[str], operator.add]

def executor(state):
    spec = REGISTRY.get(state["worker"])
    if spec is None or not spec["enabled"]:
        return {"results": [f"{state['worker']!r} is not available"]}
    return {"results": [model.invoke([("system", spec["prompt"]), ("human", "task")]).content]}

app = StateGraph(S).add_node("executor", executor).add_edge(START, "executor").compile()
for w in ("docs", "account", "billing"):
    print(f"{w:8}", app.invoke({"worker": w})["results"][0])
''', "The worker set is now runtime state rather than topology.")
p.code("The same compiled graph", "The same compiled graph, one entry more (executed)", '''
REGISTRY["billing"] = {"prompt": "You answer billing questions.", "enabled": True}
print(app.invoke({"worker": "billing"})["results"][0])
''', "The graph never changed.")
p.code("draw_ascii()", "The drawing, whatever the registry contains (executed)", '''
print("nodes:", list(app.get_graph().nodes), "- workers:", list(REGISTRY))
''', "One node, three workers.")
p.code("The kill switch", "The kill switch (executed)", '''
REGISTRY["account"]["enabled"] = False
print(app.invoke({"worker": "account"})["results"][0])
REGISTRY["account"]["enabled"] = True
''', "The executor **degraded** rather than raising.")
p.code("A variant is a row", "A variant is a row (executed)", '''
import hashlib
VARIANTS = {"docs": [("docs", .95), ("docs_v2", .05)]}

def pick(worker, user):                                        # the same user always gets the same variant
    x = int(hashlib.sha256(f"{worker}:{user}".encode()).hexdigest(), 16) % 10_000 / 10_000
    for name, share in VARIANTS.get(worker, [(worker, 1)]):
        if x < share: return name
        x -= share

counts = Counter(pick("docs", f"user-{i}") for i in range(10_000))
print({k: f"{v / 10_000:.1%}" for k, v in counts.items()}, "| stable per user:", len({pick("docs", "ann") for _ in range(20)}) == 1)
''', "The routing decision reads the share. Use a hash of the user and not a random number, or a person gets another version with every message.")
p.sol("solution.py", '''
# a run sees one version of the registry, from its first step to its last
from dataclasses import dataclass
from types import MappingProxyType
from langgraph.graph import END
from langgraph.runtime import Runtime

class Registry:
    def __init__(self): self.versions = []
    def publish(self, workers):
        for name, w in workers.items():
            if not w.get("prompt") or "owner" not in w:
                raise ValueError(f"{name}: a worker needs a prompt and an owner")
        self.versions.append(MappingProxyType(dict(workers)))     # read-only: changes need a new version
        return len(self.versions)
    def snapshot(self): return len(self.versions), self.versions[-1]

@dataclass
class Ctx:
    version: int
    workers: MappingProxyType

class R(TypedDict, total=False):
    route: list[str]
    log: Annotated[list[str], operator.add]

reg = Registry()
reg.publish({"docs": {"prompt": "v1", "owner": "support"}})

def step(state, runtime: Runtime[Ctx]):
    name = state["route"][0]
    w = runtime.context.workers.get(name)
    if len(reg.versions) == 1:                                    # somebody publishes while this run is busy
        reg.publish({"docs": {"prompt": "v2", "owner": "support"}, "billing": {"prompt": "new", "owner": "finance"}})
    return {"route": state["route"][1:], "log": [f"registry v{runtime.context.version}: {name} -> {w['prompt'] if w else 'not available'}"]}

g = StateGraph(R, context_schema=Ctx).add_node("step", step).add_edge(START, "step")
g.add_conditional_edges("step", lambda s: "step" if s["route"] else END, ["step", END])
app = g.compile()
for _ in range(2):
    version, workers = reg.snapshot()
    print(app.invoke({"route": ["docs", "billing"]}, context=Ctx(version, workers))["log"])
try:
    reg.publish({"x": {"prompt": "y"}})
except ValueError as e:
    print("refused:", e)
print("what can the system do?", {n: w["owner"] for n, w in reg.snapshot()[1].items()})
''', ["The first run keeps version 1 although version 2 appeared in the middle of it. The log names the version, so the run can be explained later.", "The snapshot travels in the context, so it is not written into every checkpoint.", "A new worker must have an owner. That is the cheapest protection against forty workers that nobody knows.", "If the executor needs an `if` for a single worker, that worker should be a node."],
      body=["Make the registry safe: changes are published as **versions**, a run keeps the version it started with, entries are checked, and there is a listing of what the system can do."],
      requirements=["A run sees one version from start to end", "The log names the version", "An entry without an owner is refused", "A list of workers with their owners"], hint="Pass the snapshot as runtime context (10.7).")
p.save()
