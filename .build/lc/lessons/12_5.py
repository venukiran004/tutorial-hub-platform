from mk import *
p = Patch("12.5")
p.put("blocks/9/caption", "A supervisor's recovery is a **normal turn** — it sees the failure in shared state and retries, switches worker or gives up, for one more coordination call and nothing special. An orchestrator has already fanned out. If a worker **raises**, the run stops before `gather`, and the caller gets an exception instead of the two good results. With a checkpointer the finished results are saved, and a resume repeats only the failed worker. But an item that can **never** succeed blocks the batch forever, so workers should report expected failures as results.")
p.put("blocks/9/nodes/3/sub", "gather never runs")
p.put("blocks/13/body/0/text", "If it had **raised**, the run would have stopped before `gather`. Without a checkpointer the finished results are lost. With one they are saved, and `invoke(None, thread)` runs only the failed worker again. So let a worker raise for failures that may pass, such as a broken connection, and return a marker for failures that will not, such as a broken file.")
p.put("blocks/13/body/1/text", "Either way the rule for the workers is part of the design: without a checkpointer and without markers, one bad document in twenty throws away nineteen successful model calls.")
p.put("blocks/24/body/1/text", "The graph had no checkpointer, and an exception in one worker ends the run. The nineteen successful model calls were paid for and discarded. With a checkpointer they would have been saved, but the malformed document would have failed again on every resume.")
p.put("takeaways/8", "**A raise stops the run before the gather node.** The finished results survive only with a checkpointer.")
p.put("quiz/questions/2/why", "An exception in one worker ends the run before the gather node. With a checkpointer the finished results are kept for a resume, without one they are lost. A failure marker works in both cases: the batch completes, and the gather node decides whether nineteen out of twenty is enough.")
p.put("interview/questions/1/answer/2/text", "If it had raised, the run would have stopped before the gather step. With a checkpointer the finished siblings are saved and a resume runs only the failed one, which is right for a broken connection. For an input that can never work, resuming fails again every time, so there the worker returns a marker and the gather node decides.")
p.code("Plan, fan out, gather", "Plan, fan out, gather (executed)", '''
import operator, time
from typing import Annotated, TypedDict
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Send
from fake import FakeChatModel

class S(TypedDict, total=False):
    task: str
    pieces: list[str]
    results: Annotated[list[str], operator.add]
    report: str

def build(worker, saver=None):
    planner = FakeChatModel(["refund policy; account status; open orders"])
    g = StateGraph(S)
    g.add_node("orchestrate", lambda s: {"pieces": planner.invoke(s["task"]).content.split("; ")})
    g.add_node("worker", worker)
    g.add_node("gather", lambda s: {"report": f"{len(s['results'])} results, {sum(r.startswith('FAILED') for r in s['results'])} failed"})
    g.add_edge(START, "orchestrate")
    g.add_conditional_edges("orchestrate", lambda s: [Send("worker", {"piece": p}) for p in s["pieces"]], ["worker"])
    g.add_edge("worker", "gather")
    return g.compile(checkpointer=saver)

def slow(t):
    time.sleep(.2); return {"results": [f"did: {t['piece']}"]}
start = time.perf_counter()
out = build(slow).invoke({"task": "help the customer"})
print(out["results"], "|", out["report"])
print("three workers of 0.2 s finished together:", time.perf_counter() - start < .5)
''', "Three workers in **one** superstep (10.2).")
p.trace("Plan, fan out, gather", "All workers in one step", "One planning step, one wide step, one gathering step.", '''
a = build(lambda t: {"results": [f"did: {t['piece']}"]}); b = build(lambda t: {"results": [("FAILED: " if "account" in t["piece"] else "did: ") + t["piece"]]})
dump(a, record(a, {"task": "help"}, "all succeed", {1: "The whole decomposition is decided here.", 2: "Three workers, one superstep.", 3: "The only node that can count."}), record(b, {"task": "help"}, "one fails", {2: "The failed worker returned a marker, so the others are kept.", 3: "`gather` sees two of three and decides whether that is enough."}))
''')
p.code("One of three fails", "One of three fails: marker against exception (executed)", '''
ran, broken = [], {"account status"}
def raising(t):
    ran.append(t["piece"])
    if t["piece"] in broken: raise ConnectionError("account service is down")
    return {"results": [f"did: {t['piece']}"]}
def marking(t):
    try: return raising(t)
    except ConnectionError as e: return {"results": [f"FAILED: {t['piece']} ({e})"]}

print("marker:   ", build(marking).invoke({"task": "x"})["report"])

app, t = build(raising, saver=InMemorySaver()), {"configurable": {"thread_id": "1"}}
try:
    app.invoke({"task": "x"}, t)
except ConnectionError as e:
    print("exception:", e)
ran.clear(); broken.clear()                                  # the service is back
print("resume:   ", app.invoke(None, t)["report"], "| ran again:", ran)
''', "With a checkpointer the two finished results were kept, and the resume repeated only the failed worker.")
p.sol("solution.py", '''
# gather decides: enough results, retry the failed pieces once, or report failure
class Batch(TypedDict, total=False):
    pieces: list[str]
    results: Annotated[dict, operator.or_]                   # by piece, so a retry replaces the failure
    rounds: Annotated[int, operator.add]
    report: str

flaky = {"b": 1, "c": 99}                                    # b fails once, c always
def worker(t):
    p = t["piece"]
    if flaky.get(p, 0) > 0:
        flaky[p] -= 1; return {"results": {p: {"ok": False, "text": "timeout"}}}
    return {"results": {p: {"ok": True, "text": p.upper()}}}

def failed(s): return [p for p, r in s["results"].items() if not r["ok"]]
def gather(s):
    total = len(s["pieces"]); ok = total - len(failed(s))
    verdict = "complete" if ok == total else "partial" if ok / total >= .7 else "failed"
    return {"rounds": 1, "report": f"{verdict}: {ok} of {total}, missing {failed(s)}"}
def again(s):
    return [Send("worker", {"piece": p}) for p in failed(s)] if failed(s) and s["rounds"] < 2 else END

g = StateGraph(Batch)
g.add_node("worker", worker); g.add_node("gather", gather)
g.add_conditional_edges(START, lambda s: [Send("worker", {"piece": p}) for p in s["pieces"]], ["worker"])
g.add_edge("worker", "gather"); g.add_conditional_edges("gather", again, ["worker", END])
for chunk in g.compile().stream({"pieces": list("abcd")}, stream_mode="updates"):
    print(chunk)
''', ["A worker cannot know how many siblings failed. `gather` can, so the decision lives there.", "Results by piece: a successful retry replaces the failure. A list would contain both.", "Only the failed pieces run again, and only once.", "An orchestrator fits independent pieces that are known in advance. If the second piece depends on the first result, use a supervisor."],
      body=["Build an orchestrator whose gather node decides: if pieces failed, retry **only those**, once. Then report complete, partial or failed, depending on the share of successes."],
      requirements=["Workers report failures as results", "Only failed pieces are repeated, at most once", "A limit for *partial* against *failed*", "The report names the missing pieces"], hint="Store results in a dictionary by piece, with `operator.or_` as reducer. A retry then overwrites the failure.")
p.save()
