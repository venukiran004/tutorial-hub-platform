from mk import *
p = Patch("14.5")
p.put("lede", p.L["lede"].replace("lost their writes with it", "never reached the caller").replace("That is correct transactional behaviour and the exact opposite of what k-of-N needs.", "With a checkpointer their results are saved for a resume, but the run still has no answer, which is the opposite of what k-of-N needs."))
p.put("objectives/0", "Show that one failing branch ends the run, and what happens to the branches that succeeded")
p.put("blocks/1/steps/0/state/1", "run ends")
p.put("blocks/5/caption", "Letting the branches raise ended the run, and the three results that were **already there** reached nobody. A checkpointer keeps them for a resume, but there is still no partial answer. Guarded, 3 of 5 arrived and the run completed.")
p.put("blocks/21/solution/notes/0/text", "**One failing branch ended the run**, and the three branches that had succeeded gave the caller nothing.")
p.put("blocks/22/body/1/text", "The branches raise, and one exception in a parallel node ends the run before the answer step. A checkpointer would keep the finished results for a resume, but the user is waiting now. So the catch has to move inside each node, and the failure becomes a value rather than an exception.")
p.put("blocks/3/body/0/text", "The state moves from one superstep to the next only when all its branches have finished, because a partial step would leave state that no node had agreed on. Three branches finished, and the run stopped with the failing one. A checkpointer stores their writes as *pending*, so that a resume does not repeat them.")
p.put("quiz/questions/0/options/1", "The run ends without them; only a checkpointer keeps them")
p.put("quiz/questions/0/options/0", "They are committed, and the run goes on with the partial state")
p.put("quiz/questions/0/options/2", "They are retried one by one, until all five have returned")
p.put("quiz/questions/0/options/3", "They are written, but the state marks them as incomplete")
p.put("quiz/questions/0/why", "One exception ends the run before the next superstep, so the caller gets an error and no partial state. With a checkpointer the finished results are saved, and a resume runs only the failed branches. Neither of them gives the user a partial answer. For that the catch must move inside each node.")
p.put("interview/questions/0/answer/1/text", "The obvious design is to fan out and let the broken branches fail, and I measured that it does not work. One exception in one parallel node ended the run, and the caller got nothing from the three branches that had already finished. A checkpointer saves their results for a resume, which helps a background job but not a user who is waiting.")
p.code("Five sources, two of them down", "Five sources, two of them down (executed)", '''
import operator
from typing import Annotated, TypedDict
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph

class S(TypedDict, total=False):
    found: Annotated[list[str], operator.add]
    errors: Annotated[list[str], operator.add]
    answer: str

DOWN = {"crm", "billing"}
def raising(name):
    def node(s):
        if name in DOWN: raise ConnectionError(f"{name} is down")
        return {"found": [name]}
    return node
def build(make, gather=lambda s: {}, saver=None):
    g = StateGraph(S); g.add_node("gather", gather)
    for n in ("docs", "crm", "tickets", "billing", "wiki"): g.add_node(n, make(n)); g.add_edge(START, n); g.add_edge(n, "gather")
    return g.compile(checkpointer=saver)

try: build(raising).invoke({})
except ConnectionError as e: print("the whole run raised:", e, "| the caller has: nothing")

app, cfg = build(raising, saver=InMemorySaver()), {"configurable": {"thread_id": "1"}}
try: app.invoke({}, cfg)
except ConnectionError: pass
DOWN.clear()                                                   # later, both systems are back
print("resumed with a checkpointer:", sorted(app.invoke(None, cfg)["found"]))
DOWN.update({"crm", "billing"})
''', "One exception in one parallel node ends the run. A checkpointer makes it possible to continue **later**. It does not give you an answer now.")
p.code("The same five sources, guarded", "The same five sources, guarded (executed)", '''
def guarded(name):
    node = raising(name)
    def safe(s):
        try: return node(s)
        except ConnectionError as e: return {"errors": [str(e)]}
    return safe
out = build(guarded).invoke({})
print("succeeded:", out["found"], "\\nfailed   :", out["errors"])
''', "The run **completed**.")
p.trace("The same five sources, guarded", "Five sources: fail loudly or degrade", "The same two systems are down in both runs.", '''
def answer(s): return {"answer": f"from {len(s.get('found', []))} of 5, missing: {', '.join(e.split()[0] for e in s.get('errors', [])) or 'nothing'}"}
a = build(guarded, answer)
DOWN.clear(); ok = record(a, {}, "all systems up", {1: "Five branches, one superstep."})
DOWN.update({"crm", "billing"})
dump(a, record(a, {}, "two are down, guarded", {1: "The failures arrive as values in `errors`.", 2: "`gather` can count, and the answer names what is missing."}), ok)
''')
p.code("3 of 5 arrived", "3 of 5 arrived (executed)", '''
for k in (1, 3, 4, 5):
    print(f"threshold k={k} of 5 ->", "proceed" if len(out["found"]) >= k else "FAIL the run")
''', "It has to be a **threshold**, not “whatever arrived”.")
p.code("$0.05 at $0.012 a call", "$0.05 at $0.012 a call (executed)", '''
class B(TypedDict, total=False):
    calls: Annotated[int, operator.add]
    answer: str
PRICE, BUDGET = .012, .05
def can_pay(s): return "work" if (s.get("calls", 0) + 1) * PRICE <= BUDGET else "finish"
g = StateGraph(B)
g.add_node("work", lambda s: {"calls": 1})
g.add_node("finish", lambda s: {"answer": f"partial answer, budget used up after {s['calls']} calls"})
g.add_conditional_edges(START, can_pay, ["work", "finish"]); g.add_conditional_edges("work", can_pay, ["work", "finish"])
r = g.compile().invoke({})
print("calls made:", r["calls"], f"| spent: ${r['calls'] * PRICE:.3f} |", r["answer"])
''', "Checked **before** the next call, not after it.")
p.sol("solution.py", '''
# required and optional sources, a time limit per source, and an answer that names what is missing
import asyncio, time
SOURCES = {"account": {"required": True, "seconds": .01}, "orders": {"required": False, "seconds": .01}, "offers": {"required": False, "seconds": 5}}

def fetch(name, spec):
    async def node(s):
        try:
            async with asyncio.timeout(.1):
                await asyncio.sleep(spec["seconds"])
                if name in broken: raise ConnectionError("down")
                return {"found": [name]}
        except (TimeoutError, ConnectionError) as e:
            return {"errors": [f"{name}: {'too slow' if isinstance(e, TimeoutError) else e}"]}
    return node

def answer(s):
    missing = {e.split(":")[0] for e in s.get("errors", [])}
    if any(SOURCES[m]["required"] for m in missing):
        return {"answer": "I cannot answer this now, because your account data is not available."}
    note = f" Not included: {', '.join(sorted(missing))}." if missing else ""
    return {"answer": f"Based on {', '.join(sorted(s['found']))}.{note}"}

g = StateGraph(S); g.add_node("answer", answer)
for n, spec in SOURCES.items(): g.add_node(n, fetch(n, spec)); g.add_edge(START, n)
g.add_edge(list(SOURCES), "answer")
app = g.compile()
for broken in (set(), {"orders"}, {"account"}):
    start = time.perf_counter(); out = asyncio.run(app.ainvoke({}))
    print(sorted(broken) or "nothing broken", "->", out["answer"], "| under one second:", time.perf_counter() - start < 1)
''', ["The slow source costs a tenth of a second and not five seconds.", "A threshold that only counts would treat the account data like the offers. Required sources are named.", "The answer says what is missing. Without that sentence a partial answer is a wrong one.", "All sources always return, so the join runs exactly once."],
      body=["Fetch from one required and two optional sources in parallel. One optional source is very slow. Give each source a time limit, refuse to answer without the required one, and name the missing ones in the answer."],
      requirements=["A time limit inside each node", "Required sources are more than a number", "The slow source does not delay the answer", "The answer names what is not included"], hint="`asyncio.timeout()` raises `TimeoutError`, which you catch in the same node.")
p.save()
