from mk import *
p = Patch("14.7")
p.code("The same question, four", "The same question, four trajectories (executed)", '''
from langchain_core.messages import HumanMessage
from langchain_core.tools import tool
from langchain.agents import create_agent
from fake import FakeChatModel, ask, call

@tool
def get_order(order_id: str) -> str:
    """Look up an order."""
    return "delivered on 2 May"
@tool
def get_policy(topic: str) -> str:
    """Read a policy."""
    return "refunds take 5 days"
@tool
def search_web(query: str) -> str:
    """Search the web."""
    return "shops usually refund within 5 days"

order, policy, web = call("get_order", order_id="ORD-1"), call("get_policy", topic="refund"), call("search_web", query="refund time")
good, bad = "It will be refunded within 5 days.", "It will be refunded within 5 weeks."
def step(c): return ask({**c, "id": call("x")["id"]})
scripts = {"run 1": [step(order), step(policy), good], "run 2": [step(web), good],
           "run 3": [step(order), step(order), step(order), step(policy), good], "run 4": [step(order), step(policy), bad]}

def trajectory(messages): return [(c["name"], str(c["args"])) for m in messages if m.type == "ai" for c in m.tool_calls]
runs = {}
for name, script in scripts.items():
    out = create_agent(FakeChatModel(script), [get_order, get_policy, search_web]).invoke({"messages": [HumanMessage("When do I get my money for ORD-1?")]})
    runs[name] = {"answer": out["messages"][-1].content, "calls": trajectory(out["messages"])}

GOLD_ANSWER, GOLD = "refunded within 5 days", ["get_order", "get_policy"]
def outcome(r): return float(GOLD_ANSWER in r["answer"])
def exact(r):   return float([n for n, _ in r["calls"]] == GOLD)
def subset(r):  return float(set(GOLD) <= {n for n, _ in r["calls"]})
print("run    outcome  exact  subset  trajectory")
for name, r in runs.items():
    print(f"{name}  {outcome(r):7}  {exact(r):5}  {subset(r):6}  {' -> '.join(n for n, _ in r['calls'])}")
''', "Only run 1 is unambiguous. The agents are real, their model replays a script.")
p.code("Aggregated over the four", "Aggregated over the four runs (executed)", '''
for f in (outcome, exact, subset): print(f"{f.__name__:8} {sum(map(f, runs.values())) / len(runs):.2f}")
''', "0.75 for a system where one run guessed and one did triple the work.")
p.code("Outcome, required tools", "Outcome, required tools, duplicates (executed)", '''
def verdict(r):
    right, sources, repeated = outcome(r), subset(r), len(r["calls"]) != len(set(r["calls"]))
    if right and not sources: return "SUSPECT: right answer, wrong source"
    if not right: return "FAIL at generation" if sources else "FAIL at tool choice"
    return "pass, inefficient" if repeated else "PASS"
for name, r in runs.items(): print(name, verdict(r))
''', "Each verdict maps to a **different fix**.")
p.prog("They also come from traces", "The same check with LangSmith, without an upload (executed)", '''
import uuid
from datetime import datetime, timezone
from langsmith import Client, evaluate
from langsmith.schemas import Example

dataset = uuid.uuid4()
examples = [Example(id=uuid.uuid4(), dataset_id=dataset, created_at=datetime.now(timezone.utc), inputs={"run": n}, outputs={"answer": GOLD_ANSWER, "tools": GOLD}) for n in runs]
def target(inputs): return runs[inputs["run"]]                        # normally: run the agent here
def answer_ok(outputs, reference_outputs): return reference_outputs["answer"] in outputs["answer"]
def sources_ok(outputs, reference_outputs): return set(reference_outputs["tools"]) <= {n for n, _ in outputs["calls"]}

results = evaluate(target, data=examples, evaluators=[answer_ok, sources_ok], upload_runs=False,
                   client=Client(api_key="unused", api_url="http://localhost:1"))
for r in results:
    print(r["example"].inputs["run"], {e.key: e.score for e in r["evaluation_results"]["results"]})
''', "Evaluators are plain functions, so the same ones run in a test, in CI and in LangSmith. Remove `upload_runs=False` and pass the name of a dataset to store the experiment on the server.")
p.sol("solution.py", '''
# a gate for CI: rules per case, label-free metrics, and a comparison with the last release
CASES = {"run 1": {"must": ["get_order"], "must_not": ["search_web"]}, "run 2": {"must": ["get_order"], "must_not": ["search_web"]},
         "run 3": {"must": ["get_order"], "must_not": []}, "run 4": {"must": ["get_order"], "must_not": []}}

def broken_rules(r, case):
    used = {n for n, _ in r["calls"]}
    return [f"missing {t}" for t in case["must"] if t not in used] + [f"forbidden {t}" for t in case["must_not"] if t in used]

def metrics(runs):
    n = len(runs)
    return {"right": sum(map(outcome, runs.values())) / n,
            "rules kept": sum(not broken_rules(r, CASES[k]) for k, r in runs.items()) / n,
            "no repeats": sum(len(r["calls"]) == len(set(r["calls"])) for r in runs.values()) / n}

def gate(new, old, tolerance=.02):
    return [f"{k}: {old[k]:.2f} -> {new[k]:.2f}" for k in new if new[k] < old[k] - tolerance]

new = metrics(runs); print(new)
print("violations:", {k: v for k, r in runs.items() if (v := broken_rules(r, CASES[k]))})
print("against the last release:", gate(new, {"right": .75, "rules kept": 1.0, "no repeats": .75}) or "ok")
''', ["`right` did not change, and the gate still fails, because one answer came from a forbidden source.", "*must* and *must not* are one line per case. Nobody has to write a complete path.", "The gate compares each metric with the last release. One average would hide the difference.", "With a real model repeat every case several times, and compare rates and not single runs."],
      body=["Write a gate for CI. Each case names tools that **must** and **must not** be used. Calculate three metrics, compare them with the last release, and fail with the names of the metrics that got worse."],
      requirements=["Rules instead of complete paths", "One metric that needs no labels", "A tolerance for the comparison", "The report names the case and the broken rule"], hint="Reduce each run to its answer and its list of `(tool, arguments)`. All metrics are functions of these two.")
p.save()
