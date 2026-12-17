from mk import *
p = Patch("11.6")
p.put("blocks/12/title", "A second plan, and a bug that only exists on this path")
p.code("The trace", "One plan, three workers (executed)", '''
import operator, re
from typing import Annotated, TypedDict
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, Send, interrupt
from fake import FakeChatModel, show

class S(TypedDict, total=False):
    task: str
    plan: list[str]
    done: list[str]                                          # results of the current plan, so no reducer
    replans: Annotated[int, operator.add]
    log: Annotated[list[str], operator.add]

def build(planner, worker, budget=2):
    def plan(s):
        why = f" The last plan failed at: {s['done'][-1]}" if s.get("done") else ""
        steps = re.findall(r"^\\d+\\. (.+)$", planner.invoke(s["task"] + why).content, re.M)
        return {"plan": steps, "done": [], "replans": 1, "log": [f"plan: {steps}"]}      # a new plan starts with no results
    def execute(s):
        step = s["plan"][len(s["done"])]
        out = worker.invoke(step).content
        return {"done": [*s["done"], out], "log": [f"{step} -> {out}"]}
    def route(s):
        if s["done"][-1].startswith("FAILED"):
            return "plan" if s["replans"] <= budget else END
        return "execute" if len(s["done"]) < len(s["plan"]) else END
    g = StateGraph(S)
    g.add_node("plan", plan); g.add_node("execute", execute)
    g.add_edge(START, "plan"); g.add_edge("plan", "execute")
    g.add_conditional_edges("execute", route, ["plan", "execute", END])
    return g.compile()

planner = FakeChatModel(["1. look up the refund window\\n2. look up the payment destination\\n3. write the answer"])
worker = FakeChatModel(["30 days", "original card", "30 days, to the original card"])
out = build(planner, worker).invoke({"task": "Explain refunds"})
print(*out["log"], sep="\\n")
print("planner calls:", len(planner.seen), " worker calls:", len(worker.seen))
''', "One planning call, then one call per step.")
p.code("Each worker's input", "Each worker's input (executed)", '''
for i, seen in enumerate(worker.seen, 1):
    print("worker call", i, end=": "); show(seen)
''', "No history. The prompt is small and constant. And the third worker does not know the results of the first two: to write the answer it would need them in its prompt.")
p.code("A failed step triggers a new plan", "A failed step triggers a new plan (executed)", '''
planner = FakeChatModel(["1. ask the old API\\n2. write the answer", "1. ask the new API\\n2. write the answer"])
worker = FakeChatModel(["FAILED: the old API is gone", "30 days", "You have 30 days."])
print(*build(planner, worker).invoke({"task": "Explain refunds"})["log"], sep="\\n")
print("the second planning call was told:", planner.seen[1][0].content)

stubborn = build(FakeChatModel(["1. ask the old API"]), FakeChatModel(["FAILED: gone"]))
print("never solvable:", stubborn.invoke({"task": "x"})["replans"], "plans, then it stops")
''', "A plan made before seeing any results will sometimes be wrong. The planner must hear **why** it failed, or it writes the same plan again.")
p.trace("A failed step triggers", "Plan, execute, plan again", "Watch `plan` and `done`: a new plan empties `done`.", '''
ok = build(FakeChatModel(["1. find the rule\\n2. write it"]), FakeChatModel(["30 days", "You have 30 days."]))
re_ = build(FakeChatModel(["1. ask the old API\\n2. write it", "1. ask the new API\\n2. write it"]), FakeChatModel(["FAILED: gone", "30 days", "You have 30 days."]))
dump(ok, record(ok, {"task": "Explain refunds"}, "the plan works", {1: "The only planning call.", 2: "The next step is `plan[len(done)]`."}, hide=("log",)),
     record(re_, {"task": "Explain refunds"}, "step 1 fails", {2: "The router sees `FAILED` and goes back to the planner.", 3: "New plan, and `done` is empty again. If it kept the failed entry, the index would point to step 2."}, hide=("log",)))
''')
p.sol("solution.py", '''
# a plan that a human approves, whose independent steps run in parallel
class P(TypedDict, total=False):
    plan: list[dict]                                         # {"id", "do", "needs": [ids]}
    results: Annotated[dict, operator.or_]
    status: str

PLAN = [{"id": "a", "do": "read policy", "needs": []}, {"id": "b", "do": "read order", "needs": []},
        {"id": "c", "do": "write answer", "needs": ["a", "b"]}]

def approve(s) -> Command:
    answer = interrupt({"plan": [f"{x['id']}: {x['do']}" for x in s["plan"]]})
    return Command(goto="dispatch" if answer == "yes" else END, update={"status": "approved" if answer == "yes" else "rejected"})

def ready(s):
    done = s.get("results", {})
    todo = [x for x in s["plan"] if x["id"] not in done and all(n in done for n in x["needs"])]
    return [Send("work", {"step": x, "inputs": {n: done[n] for n in x["needs"]}}) for x in todo] or END

def work(task):                                              # gets its step and the results it needs, nothing else
    return {"results": {task["step"]["id"]: f"{task['step']['do']} using {sorted(task['inputs'])}"}}

g = StateGraph(P)
g.add_node("approve", approve, destinations=("dispatch", END)); g.add_node("dispatch", lambda s: {}); g.add_node("work", work)
g.add_edge(START, "approve"); g.add_conditional_edges("dispatch", ready, ["work", END]); g.add_edge("work", "dispatch")
app = g.compile(checkpointer=InMemorySaver())

t = {"configurable": {"thread_id": "1"}}
print("asks:", app.invoke({"plan": PLAN}, t)["__interrupt__"][0].value)
for chunk in app.stream(Command(resume="yes"), t, stream_mode="updates"):
    if "work" in chunk: print(chunk["work"]["results"])
t = {"configurable": {"thread_id": "2"}}
app.invoke({"plan": PLAN}, t)
print("rejected:", app.invoke(Command(resume="no"), t).get("results") or "nothing ran")
''', ["A plan is data, so a person can read it before anything happens. ReAct has nothing to show.", "Steps name what they need. Steps without open needs run together.", "Each worker receives the results it depends on. That repairs the weakness of the simple version, where the last worker knew nothing.", "Results are stored by id, so a new plan cannot shift an index."],
      body=["Improve plan-and-execute in three ways: a human approves the plan, independent steps run **in parallel**, and each worker gets the results it depends on. A rejected plan must not run anything."],
      requirements=["The plan is shown in an interrupt", "Every step lists the ids it needs", "Independent steps run in the same superstep", "A worker sees only its step and its inputs", "Results are stored by id, not by position"], hint="After each round ask: which steps are not done, and have all their needs? Return one `Send` for each.")
p.save()
