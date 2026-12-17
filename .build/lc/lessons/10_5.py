from mk import *
p = Patch("10.5")
p.put("blocks/17/body/0/text", "With separate edges, a join runs when **one** of its branches arrives, so there is nothing to hang on. The risk is partial input, and it is silent because a missing contribution is indistinguishable from one that was never coming. With a list edge, `add_edge([a, b], join)`, it is the other way round: the join waits for the skipped branch, never runs, and the graph ends early without an error (8.7).")
p.put("blocks/23/solution/notes/5/text", "**A skipped branch does not hang the graph.** With separate edges the join runs on partial input. With a list edge it never runs.")
p.put("takeaways/8", "**A skipped branch does not hang the graph**: the join runs on partial input, or, with a list edge, never.")
p.put("quiz/questions/1/stem", "A router skips branch b, and `join` has separate edges from a and b. What happens at the join?")
p.put("quiz/questions/1/options", ["It waits for b until the run times out", "It runs after a, with b's data missing", "compile() has already refused the graph", "It runs twice, the second time with no data"])
p.put("quiz/questions/1/answer", 1)
p.put("quiz/questions/1/why", "With separate edges the join runs in the step after any of them fires. That moves the hazard: the data of the skipped branch is missing, and nothing reports it. With `add_edge([a, b], join)` the join would wait for b, never run, and the graph would end without it.")
p.put("interview/questions/1/answer/1/text", "With separate edges a join runs as soon as one of its branches arrives, so a skipped branch leaves it with partial input and no error. With one edge from a list of sources it waits for all of them, so after a router it never runs and the graph simply ends. Neither is a hang, and both are silent, which is why I test the join with every route.")
p.code("An unconditional cycle", "An unconditional cycle, recursion_limit=20 (executed)", '''
import operator
from typing import Annotated, TypedDict
from langgraph.graph import END, START, StateGraph
from fake import FakeChatModel

class S(TypedDict, total=False):
    n: int
    draft: str
    previous: str
    score: int
    exit: str
    trace: Annotated[list[str], operator.add]

paid = []
def tick(state):
    paid.append(1)                                       # stands for a model call
    return {"n": state["n"] + 1, "trace": ["tick"]}

g = StateGraph(S).add_node("tick", tick).add_edge(START, "tick").add_edge("tick", "tick")
try:
    g.compile().invoke({"n": 0}, {"recursion_limit": 20})
except Exception as e:
    print(type(e).__name__, "after", len(paid), "calls")
''', "Every one of those steps would have been a paid call.")
p.code("A counter and an exit condition", "A counter and an exit condition (executed)", '''
g = StateGraph(S).add_node("tick", tick).add_edge(START, "tick")
g.add_conditional_edges("tick", lambda state: END if state["n"] >= 3 else "tick", ["tick", END])
print(g.compile().invoke({"n": 0}))
''', "The graph now **returns** rather than raising.")
p.code("A refiner that never changes", "A refiner that never changes the draft, with two guards (executed)", '''
def loop(script, watch_progress):
    model = FakeChatModel(script)
    def refine(state):
        return {"previous": state["draft"], "draft": model.invoke("improve: " + state["draft"]).content, "n": state["n"] + 1}
    def check(state):
        if watch_progress and state["draft"] == state["previous"]: return END
        return END if state["n"] >= 4 else "refine"
    g = StateGraph(S).add_node("refine", refine).add_edge(START, "refine")
    g.add_conditional_edges("refine", check, ["refine", END])
    return g.compile(), model

for watch in (False, True):
    app, model = loop(["same text"], watch)
    app.invoke({"n": 0, "draft": "same text"})
    print(f"progress check {watch!s:5} -> {len(model.seen)} model call(s)")
''', "With the counter alone it ran the full budget producing identical output.")
p.trace("A refiner that never changes", "Three ways out of one loop", "Choose how the model behaves. `previous` is what makes the progress check possible.", '''
def play(script, label, notes):
    app, _ = loop(script, True)
    return app, record(app, {"n": 0, "draft": "v0"}, label, notes)
a, r1 = play(["v1", "v2", "v2"], "improves, then stalls", {3: "`draft` equals `previous`: no progress. The router ends the loop one step before the budget."})
_, r2 = play(["v1", "v2", "v3", "v4", "v5"], "always a new text", {4: "Every draft was different, so only the budget of four stopped it. Different is not the same as better: a score would tell."})
_, r3 = play(["v0"], "never changes", {1: "Nothing changed in the first round, and the loop is over after one call."})
dump(a, r1, r2, r3)
''')
p.code("Router always picks", "The router always picks “a”; “join” has an edge from a and one from b (executed)", '''
class J(TypedDict, total=False):
    from_a: str
    from_b: str
    report: str

def join(state):
    missing = [k for k in ("from_a", "from_b") if k not in state]      # the guard belongs here
    return {"report": f"built without {missing}" if missing else "complete"}

g = StateGraph(J)
g.add_node("a", lambda s: {"from_a": "A"}); g.add_node("b", lambda s: {"from_b": "B"}); g.add_node("join", join)
g.add_conditional_edges(START, lambda s: "a", ["a", "b"])
g.add_edge("a", "join"); g.add_edge("b", "join")
print(g.compile().invoke({}))
''', "No hang. The join ran with half of its data, and says so, because it checks.")
p.sol("solution.py", '''
# a loop with three exits that says which one it took
import hashlib

def improver(drafts, scores, budget=5, good=4):
    writer, judge = FakeChatModel(drafts), FakeChatModel([str(s) for s in scores])
    def write(state):
        return {"previous": state.get("draft", ""), "draft": writer.invoke("write").content, "n": state["n"] + 1}
    def grade(state):
        score, best = int(judge.invoke(state["draft"]).content), state.get("score", 0)
        same = hashlib.sha256(state["draft"].encode()).digest() == hashlib.sha256(state["previous"].encode()).digest()
        why = "good enough" if score >= good else "no progress" if same or (state["n"] > 1 and score <= best) else "budget" if state["n"] >= budget else ""
        return {"score": max(score, best), "exit": why}
    g = StateGraph(S)
    g.add_node("write", write); g.add_node("grade", grade)
    g.add_edge(START, "write"); g.add_edge("write", "grade")
    g.add_conditional_edges("grade", lambda s: END if s["exit"] else "write", ["write", END])
    return g.compile()

for name, app in {"improves": improver(["a", "b", "c"], [2, 3, 4]), "stalls": improver(["a", "b", "c"], [2, 2, 2]),
                  "repeats": improver(["a"], [1]), "slow": improver(list("abcdef"), [1, 2, 3, 3, 3], budget=3)}.items():
    out = app.invoke({"n": 0})
    print(f"{name:9} rounds={out['n']} best={out['score']} exit={out['exit']}")
''', ["Store **which** exit was taken. If it is always *budget*, the quality exit is out of reach, and you pay the full budget every time.", "Progress means a better score, not only another text. A model can rephrase the same weak answer forever.", "The recursion limit stays as the last guard. In a healthy system it never fires."],
      body=["Guard a write-and-grade loop three ways: good enough, no progress, budget used up. The result must say **which** exit was taken. Test each exit with a scripted model."],
      requirements=["Three exits, and the state names the one that was taken", "Progress compares the score, not only the text", "The graph returns in every case and never raises", "Show the cost of a loop without a progress check"], hint="Let the grading node decide and write `exit`. The router then only asks whether it is set.")
p.save()
