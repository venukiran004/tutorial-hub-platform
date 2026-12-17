from mk import *
p = Patch("3.8")
p.sol("solution.py", '''
# measure the difference: the same questions through a router and through an agent
import random, statistics
from langchain.agents import create_agent
from langchain.agents.middleware import ModelCallLimitMiddleware
from langchain_core.tools import tool
from fake import FakeChatModel, ask, call
rng = random.Random(1)

@tool
def search(q: str) -> str:
    """Search the documents."""
    return "a paragraph"

def agent_calls():                                            # this model searches one to six times before it answers
    rounds = rng.choice([1, 1, 1, 2, 2, 3, 6])
    model = FakeChatModel([*[ask(call("search", q=str(i))) for i in range(rounds)], "done"])
    create_agent(model, [search], middleware=[ModelCallLimitMiddleware(run_limit=10)]).invoke({"messages": ["x"]})
    return len(model.seen)
def router_calls(): return 2                                  # one classification, one answer
def p95(xs): return sorted(xs)[int(.95 * len(xs))]

print("approach  median  p95  calls for 200 requests")
for name, f in (("router", router_calls), ("agent", agent_calls)):
    xs = [f() for _ in range(200)]; print(f"{name:8} {statistics.median(xs):7.0f} {p95(xs):4} {sum(xs):8}")

def choose(steps_known, paths, may_fail):
    if steps_known: return "chain"
    if paths is not None: return "router and chains"
    return "agent" if may_fail else "agent with approval by a person"
for case in (("summarise, then translate", True, None, True), ("one of four departments", False, 4, True), ("find the cause of an outage", False, None, True), ("repair it", False, None, False)):
    print(f"{case[0]:27} -> {choose(*case[1:])}")
''', ["The median of the agent looks harmless. The p95 is what users complain about.", "The numbers come from a script that searches one to six times. Replace it with the trace data of your own agent.", "If you can list the paths, you need a router and not an agent.", "The call limit belongs to every agent, also in an experiment."],
      body=["Send 200 requests through a router and through an agent whose number of steps varies. Compare median, p95 and total. Then write down the decision as a function and apply it to four tasks."],
      requirements=["Median **and** p95", "A limit for the agent", "The decision depends on what you know before the run", "One task that needs a person"], hint="The important question is: can you write the steps down before you see the input?")
p.save()
