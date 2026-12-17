from mk import *
p = Patch("12.8")
p.code("Shared state against a task payload", "Shared state against a task payload (executed)", '''
import operator
from typing import Annotated, TypedDict
from langchain_core.messages import AIMessage, HumanMessage
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.types import Send

class S(MessagesState):
    payload: str
    work_done: Annotated[list[str], operator.add]
    trace: Annotated[list[str], operator.add]

def front(s): return {"messages": [AIMessage("transferring", name="front")], "payload": "check duplicate charge"}
def by_list(s): return {"trace": [f"shared list: {[m.content for m in s['messages']]}"]}
def by_task(s): return {"trace": [f"payload:     {s['payload']!r}"]}
start = {"messages": [HumanMessage("I was charged twice, on 3 May")]}
for receiver in (by_list, by_task):
    g = StateGraph(S).add_sequence([("front", front), ("billing", receiver)]).add_edge(START, "front")
    print(g.compile().invoke(start)["trace"][0])
''', "Neither is wrong. But with the payload the date is gone.")
p.code("A work-done key", "A work-done key, in sequence and in parallel (executed)", '''
searches = []
def searching(name):
    def node(s):
        if "search" in s["work_done"]:
            return {"trace": [f"{name}: reusing the search"]}
        searches.append(name)
        return {"work_done": ["search"], "trace": [f"{name}: searched"]}
    return node

seq = StateGraph(S).add_sequence([("researcher", searching("researcher")), ("writer", searching("writer"))]).add_edge(START, "researcher")
print("in sequence:", seq.compile().invoke(start)["trace"], "->", len(searches), "search")
searches.clear()
par = StateGraph(S)
for n in ("researcher", "writer"): par.add_node(n, searching(n)); par.add_edge(START, n)
print("in parallel:", par.compile().invoke(start)["trace"], "->", len(searches), "searches")
''', "In sequence the check works. In the same superstep both read the old state, and both search.")
p.code("Attribution, with name set", "A record of every handoff (executed)", '''
class Handoff(TypedDict):
    frm: str
    to: str
    reason: str
    passed: str

log: list[Handoff] = [
    {"frm": "user", "to": "research", "reason": "needs facts", "passed": "What is the API limit?"},
    {"frm": "research", "to": "writer", "reason": "3 sources found", "passed": "S1: 100/min (current plan). S2: 60/min (plan ended 2024). S3: 100/min"},
    {"frm": "writer", "to": "user", "reason": "answer ready", "passed": "The limit is 60 requests per minute."}]

def carried(log, text):
    return [f"{h['frm']} -> {h['to']}" for h in log if text in h["passed"]]
print("'60' was passed on in:        ", carried(log, "60"))
print("'plan ended' was passed on in:", carried(log, "plan ended"))
''', "The record shows where it went wrong: the writer received the warning *plan ended* and did not pass it on.")
p.sol("solution.py", '''
# all guards in one small desk: known work, attribution, provenance, and a filter at the end
class Desk(TypedDict, total=False):
    question: str
    facts: Annotated[dict, operator.or_]                     # name -> {"text", "by", "status"}: provenance travels with the fact
    handoffs: Annotated[list[dict], operator.add]
    claims: Annotated[dict, operator.or_]                    # task -> owner, decided before the fan-out
    answer: str

def orchestrate(s):
    wanted = ["limits", "prices", "limits"]                  # a plan with a duplicate
    claims = {t: f"worker-{i}" for i, t in enumerate(dict.fromkeys(wanted))}
    return {"claims": claims, "handoffs": [{"frm": "orchestrator", "to": w, "reason": t} for t, w in claims.items()]}
def fan(s): return [Send("worker", {"task": t, "me": w}) for t, w in s["claims"].items()]

SOURCES = {"limits": [("100 per minute", "current"), ("60 per minute", "outdated")], "prices": [("9 euros", "current")]}
def worker(t):
    return {"facts": {f"{t['task']}-{i}": {"text": x, "status": st, "by": t["me"]} for i, (x, st) in enumerate(SOURCES[t["task"]])}}
def write(s):
    good = {k: f for k, f in s["facts"].items() if f["status"] == "current"}
    return {"answer": "; ".join(f"{f['text']} [{k}, {f['by']}]" for k, f in sorted(good.items()))}

g = StateGraph(Desk)
g.add_node("orchestrate", orchestrate); g.add_node("worker", worker); g.add_node("write", write)
g.add_edge(START, "orchestrate"); g.add_conditional_edges("orchestrate", fan, ["worker"]); g.add_edge("worker", "write")
out = g.compile().invoke({"question": "limits and prices?"})
print("handoffs:", [(h["to"], h["reason"]) for h in out["handoffs"]])
print("facts kept:", len(out["facts"]), "| answer:", out["answer"])
assert "60" not in out["answer"] and len(out["claims"]) == 2
''', ["The duplicate is removed **before** the fan-out. Workers in one superstep cannot see each other.", "The status is a field, not a phrase in a text. So the writer can filter outdated facts in code.", "Each part of the answer names its source and its worker. Now *who said that?* has an answer.", "All guards live in the shared state or in the orchestrator, none of them in a single agent."],
      body=["Build a small research desk that cannot fall into the failures of this lesson: no task is done twice, every fact carries its source and its status, outdated facts do not reach the answer, and every handoff is recorded."],
      requirements=["A duplicate task in the plan runs once", "Facts are structured: text, status, author", "An outdated fact does not appear in the answer", "Every handoff is stored with its reason"], hint="Remove duplicates in the orchestrator. In a fan-out no worker can see what its siblings do.")
p.save()
