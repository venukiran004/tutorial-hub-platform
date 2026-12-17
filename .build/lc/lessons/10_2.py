from mk import *
p = Patch("10.2")
p.put("interview/questions/2/answer/0/text", "By catching inside the worker and returning a result that records the failure, rather than letting it propagate. One worker that raises ends the run before the gather node. Without a checkpointer the other nineteen results are lost, and with one they only come back after a resume.")
p.put("objectives/3", "Say in which order the results arrive, and when you should not rely on it")
p.put("blocks/13/text", "The order of the results")
p.put("blocks/14/title", "The results arrive in the order of the Sends")
p.put("blocks/14/caption", "Four workers, and the first one is the slowest. The gathered list still reads `0:a, 1:b, 2:c, 3:d`: LangGraph applies the updates of one step **in a fixed order**, by the position of the `Send` in the list, not by finishing time. So the order is repeatable. But nothing in your code says so, and a list cannot show that an entry is missing.")
p.put("blocks/14/steps/1/state/0", "by the position of the Send")
p.put("blocks/16/title", "An order you did not write down")
p.put("blocks/16/body/0/text", "The order belongs to the runtime, and your reader cannot see it in the code. If the position means something, for example the chapters of a report, the program should say so.")
p.put("blocks/16/body/1/text", "Pass an index with each `Send` and sort on the way out. That costs one line. It also lets the join notice that number 3 is missing, which a plain list cannot show.")
p.put("blocks/23/solution/notes/6/text", "**The results come back in the order of the `Send` list**, whatever the speed of the workers. An index makes the order explicit, and shows gaps.")
p.put("takeaways/8", "**The results arrive in the order of the `Send` list**, not in the order of finishing.")
p.put("takeaways/9", "**Pass an index with each `Send` if the position has a meaning**: it also shows a missing result.")
p.put("quiz/questions/2/stem", "Four Send workers finish in the order 3, 1, 0, 2. In which order does operator.add join their results?")
p.put("quiz/questions/2/options", ["3, 1, 0, 2, because each result is added when it arrives", "0, 1, 2, 3, the order of the list of Sends", "It differs from run to run", "Alphabetically, sorted by the text of the results"])
p.put("quiz/questions/2/answer", 1)
p.put("quiz/questions/2/why", "The updates of a step are collected first and then applied in a fixed order. For Send tasks that is their position in the list. If the position has a meaning, still pass an index: it makes the order visible in the code and shows when a result is missing.")
p.put("interview/questions/1/strong", "A strong answer bounds the fan-out and knows the order.")
p.put("interview/questions/1/answer/3/text", "The second thing is the result order. The updates of a step are applied in the order of the Send list, not of finishing, so the result is repeatable. If the position means something I still pass an index, because then the join can also see that one result is missing.")
p.code("A router returning Sends", "A router returning Sends (executed)", '''
import operator, time
from typing import Annotated, TypedDict
from langgraph.graph import START, StateGraph
from langgraph.types import Send

class S(TypedDict, total=False):
    topic: str
    secret: str
    sections: list[str]
    drafts: Annotated[list[str], operator.add]

def plan(state):                                            # a model would write this list
    return {"sections": [f"section-{i}" for i in range(len(state["topic"]) % 6)]}

def fan(state):
    return [Send("write", {"section": s}) for s in state["sections"]]

g = StateGraph(S)
g.add_node("plan", plan); g.add_node("write", lambda task: {"drafts": [f"draft of {task['section']}"]})
g.add_edge(START, "plan"); g.add_conditional_edges("plan", fan, ["write"])
app = g.compile()
for topic in ("ab", "abcde", "abcdef"):
    out = app.invoke({"topic": topic})
    print(f"{topic!r:9} {len(out['sections'])} sections -> {out.get('drafts', [])}")
''', "The worker count came from the state. With an empty list there is no worker at all, and the run ends after `plan`.")
p.trace("A router returning Sends", "One node in the drawing, many in the run", "Choose how many sections the plan has.", '''
dump(app, *[record(app, {"topic": t}, f"{len(t) % 6} section(s)", {1: "The router makes one `Send` per section.", 2: "All workers ran in the same step."} if len(t) % 6 else {1: "An empty plan: no `Send`, no worker, and no error. A join after `write` would not run either."}) for t in ("abc", "a", "abcdef")])
''')
p.code("Fanning out from a state", "Fanning out from a state containing a secret (executed)", '''
g = StateGraph(S)
g.add_node("look", lambda task: {"drafts": [f"worker saw {sorted(task)}"]})
g.add_conditional_edges(START, lambda state: [Send("look", {"item": x}) for x in "ab"], ["look"])
print(g.compile().invoke({"secret": "s3cr3t", "topic": "x"})["drafts"])
''', "The worker did **not** receive `secret`.")
p.code("Three workers, one key, no reducer", "Three workers, one key, no reducer (executed)", '''
class NoReducer(TypedDict, total=False):
    results: list[str]

g = StateGraph(NoReducer)
g.add_node("work", lambda task: {"results": [task["item"]]})
g.add_conditional_edges(START, lambda state: [Send("work", {"item": x}) for x in "abc"], ["work"])
try:
    g.compile().invoke({"results": []})
except Exception as e:
    print(type(e).__name__, "-", str(e).splitlines()[0])
''', "8.3's rule, in the place it cannot be avoided.")
p.code("Four workers with indices", "Four workers, the first one is the slowest (executed)", '''
finished = []
def work(task):
    time.sleep(.05 * (4 - task["i"])); finished.append(task["i"])
    return {"drafts": [f"{task['i']}:{task['item']}"]}

g = StateGraph(S)
g.add_node("work", work)
g.add_conditional_edges(START, lambda state: [Send("work", {"i": i, "item": x}) for i, x in enumerate("abcd")], ["work"])
print("result:  ", g.compile().invoke({"topic": ""})["drafts"])
print("finished:", finished)
''', "Finished last to first, joined first to last.")
p.code("A longer plan", "Width is one thing, concurrency another (executed)", '''
running = peak = 0
def busy(task):
    global running, peak
    running += 1; peak = max(peak, running); time.sleep(.02); running -= 1
    return {"drafts": ["x"]}

g = StateGraph(S)
g.add_node("busy", busy)
g.add_conditional_edges(START, lambda state: [Send("busy", {}) for _ in range(40)], ["busy"])
wide = g.compile()
print("workers without a limit:", len(wide.invoke({"topic": ""})["drafts"]))
peak = 0
print("workers with max_concurrency=5:", len(wide.invoke({"topic": ""}, {"max_concurrency": 5})["drafts"]), "- at most", peak, "at a time")
''', "`max_concurrency` limits how many run **at the same time**, which protects a rate limit. It does not limit how many run in total, or what they cost.")
p.code("The cap belongs in the node", "The cap belongs in the node that builds the list (executed)", '''
MAX_WORKERS = 4
def capped(state):
    wanted = state["sections"]
    if len(wanted) > MAX_WORKERS:
        print(f"plan has {len(wanted)} sections, using {MAX_WORKERS}")
    return [Send("write", {"section": s}) for s in wanted[:MAX_WORKERS]]
print(len(capped({"sections": [f"s{i}" for i in range(203)]})), "workers")
''', "One line, and the difference between a bounded cost and an unbounded one. Say that you cut something.")
p.sol("solution.py", '''
# map-reduce that survives a broken worker: every item gets an answer, also "failed"
class M(TypedDict, total=False):
    items: list[str]
    results: Annotated[list[dict], operator.add]
    report: str

def summarise(task):
    try:
        if "broken" in task["item"]:
            raise ValueError("cannot read the file")
        return {"results": [{"i": task["i"], "ok": True, "text": task["item"].upper()}]}
    except ValueError as e:                              # this item is lost, the others are not
        return {"results": [{"i": task["i"], "ok": False, "text": str(e)}]}

def fan_out(state):
    return [Send("summarise", {"i": i, "item": x}) for i, x in enumerate(state["items"][:MAX_WORKERS])] or "join"

def join(state):
    rows = sorted(state.get("results", []), key=lambda r: r["i"])
    failed = [r["i"] for r in rows if not r["ok"]]
    skipped = len(state["items"]) - len(rows)
    return {"report": f"{len(rows) - len(failed)} done, failed: {failed}, not started: {skipped}"}

g = StateGraph(M)
g.add_node("summarise", summarise); g.add_node("join", join)
g.add_conditional_edges(START, fan_out, ["summarise", "join"]); g.add_edge("summarise", "join")
app = g.compile()
for items in (["a", "b", "c"], ["a", "broken b", "c"], list("abcdefg"), []):
    print(items, "->", app.invoke({"items": items})["report"])
''', ["A worker that raises ends the whole run. So expected errors become results.", "An empty list would end the graph without a report. The router returns `join` in that case.", "The report says what was cut. A cap that nobody hears about is missing data."],
      body=["Summarise a list of documents with one worker each. One document may be broken, the list may be empty, and it may be too long. The final report must always appear, and say what is missing."],
      requirements=["One worker per item, at most `MAX_WORKERS`", "A broken item does not lose the results of the others", "An empty list still gives a report", "The report names failed and skipped items"], hint="A router may return a list of `Send`s or a node name. `[...] or 'join'` covers the empty list.")
p.save()
