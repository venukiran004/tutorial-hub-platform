from mk import *
p = Patch("10.8")
p.put("blocks/4/caption", "The first call fails inside `step_b`; resuming with `invoke(None, cfg)` returns **20** with **`step_a` still at one execution.** Its result was read from the checkpoint, and **only the failed task ran again**. The graph API gives the same guarantee for finished **nodes**. The difference is the size of the unit: inside a node everything runs again from the top, and tasks cut that work into pieces that are saved one by one.")
p.put("blocks/6/text", "Its result was read from the checkpoint rather than recomputed, and only the failed task re-ran. In the graph API a finished **node** is treated the same way. What runs again from the top is the one node that failed or paused (9.7, 10.4). So the gain is a smaller unit: several saved steps inside one function. Tasks can also be used inside a node.")
p.put("blocks/13/rows/0/2", "in finished nodes: not repeated; in the failed or paused node: repeated")
p.put("blocks/14/body/0/text", "Wrap the effectful call in a task and a resume will not repeat it once it has finished. One gap remains in both APIs: if the process dies **after** the payment and **before** the result is saved, the resume pays again. So a task reduces the repeats, and only an idempotency key (9.9) removes them.")
p.put("blocks/24/solution/notes/2/text", "**The graph API does the same for finished nodes.** The unit is what differs: a whole node there, a single task here.")
p.put("takeaways/2", "**In the graph API the unit is the node, here it is the task**: finished units are never repeated on a resume.")
p.put("quiz/questions/0/why", "A task's result is checkpointed, so on resume the completed task is not recomputed and only the failed one runs again. The graph API treats finished nodes in the same way, but inside the failed node everything runs again. Tasks make the saved unit smaller. An idempotency key is still needed for a crash between the effect and the save.")
p.put("interview/questions/0/answer/1/text", "The finer unit of replay is the real draw. In the graph API finished nodes are not repeated, but the node that failed or paused runs again from the top, so anything before the failure point happens again. In the functional API each task is saved on its own, and a completed task is replayed from its checkpoint rather than recomputed. Neither gives exactly-once if the process dies between the effect and the save, so payments still get an idempotency key.")
p.put("interview/questions/2/answer/2/text", "A sequential pipeline with several effectful steps is where I would reach for the functional API — an ingestion job, an order workflow. The control flow is ordinary Python and each task is saved on its own, so a completed task is not recomputed on resume. With the graph API I would need one node per effect to get the same.")
p.code("@task and @entrypoint", "@task and @entrypoint (executed)", '''
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.func import entrypoint, task
from langgraph.types import Command, interrupt

@task
def double(n: int) -> int:
    return n * 2

@task
def add_ten(n: int) -> int:
    return n + 10

@entrypoint(checkpointer=InMemorySaver())
def pipeline(n: int) -> int:
    a = double(n).result()                              # calling a task returns a future
    return add_ten(a).result()

def thread(id): return {"configurable": {"thread_id": id}}
print(pipeline.invoke(5, thread("1")))
''', "The control flow is the Python.")
p.code("step_b fails, then the thread", "step_b fails, then the thread is resumed (executed)", '''
def make():
    ran = {"a": 0, "b": 0}
    @task
    def step_a(n):
        ran["a"] += 1; return n * 2
    @task
    def step_b(n):
        ran["b"] += 1
        if ran["b"] == 1: raise ConnectionError("fail once")
        return n + 10
    @entrypoint(checkpointer=InMemorySaver())
    def flow(n):
        return step_b(step_a(n).result()).result()
    return flow, ran

def fail_then(second_input):
    flow, ran = make()
    try:
        flow.invoke(5, thread("x"))
    except ConnectionError as e:
        print("first call:", e, ran)
    print(f"invoke({second_input}):", flow.invoke(second_input, thread("x")), ran)

fail_then(None)
''', "`step_a` ran **once** across both calls.")
p.code("The same failure, second call", "The same failure, second call passes input again (executed)", '''
fail_then(5)
''', "`step_a` ran **twice**.")
p.prog("Passing input starts a new run", "Parallel tasks, and a pause (executed)", '''
import time

@task
def fetch(name):
    time.sleep(.2); return f"{name}: ok"

@entrypoint(checkpointer=InMemorySaver())
def report(names):
    futures = [fetch(n) for n in names]                 # started together
    results = [f.result() for f in futures]             # collected in this order
    decision = interrupt({"publish?": results})
    return f"{decision}: {results}"

start = time.perf_counter()
out = report.invoke(["a", "b", "c"], thread("r"))
print(f"three fetches of 0.2 s took {'less' if time.perf_counter() - start < .5 else 'more'} than 0.5 s")
print("question:", out["__interrupt__"][0].value)
start = time.perf_counter()
print(report.invoke(Command(resume="published"), thread("r")))
print("resume repeated the fetches:", time.perf_counter() - start > .15)
''', "The entrypoint runs again from its first line after the pause, and the finished tasks return their saved results at once.")
p.sol("solution.py", '''
# the same job both ways, with the number of times each side effect happened
import operator
from typing import Annotated, TypedDict
from langgraph.graph import START, StateGraph

def scenario(name, build):
    log, fail = [], [True]
    def charge(x): log.append("charge"); return x
    def mail(x):
        if fail.pop() if fail else False: raise ConnectionError("mail is down")
        log.append("mail"); return x
    app = build(charge, mail)
    try: app.invoke(5 if name != "graph" else {"n": 5}, thread("s"))
    except ConnectionError: pass
    app.invoke(None, thread("s"))
    print(f"{name:22} {log}")

def functional(charge, mail):
    c, m = task(charge), task(mail)
    @entrypoint(checkpointer=InMemorySaver())
    def flow(n): return m(c(n).result()).result()
    return flow

def careless(charge, mail):                              # effects directly in the entrypoint
    @entrypoint(checkpointer=InMemorySaver())
    def flow(n): return mail(charge(n))
    return flow

class S(TypedDict): n: int
def graph(charge, mail):
    g = StateGraph(S).add_sequence([("charge", lambda s: {"n": charge(s["n"])}), ("mail", lambda s: {"n": mail(s["n"])})])
    return g.add_edge(START, "charge").compile(checkpointer=InMemorySaver())

for name, build in {"functional, tasks": functional, "functional, no tasks": careless, "graph": graph}.items():
    scenario(name, build)
''', ["With tasks, and with one node per effect, the charge happens once.", "Without `@task` the code in the entrypoint runs again from the top, and the customer pays twice.", "Passing the input again instead of `None` starts a new run in all three versions.", "Results of tasks must be serialisable, because they are saved. A database connection cannot be one."],
      body=["Write a job with two effects, a charge and a mail, where the mail fails once. Build it with tasks, with an entrypoint **without** tasks, and as a graph. Resume each one with `invoke(None)` and count the charges."],
      requirements=["Count how often each effect happened", "Show one version that charges twice, and say why", "Compare the unit of replay in both APIs", "Say when you would use which API"], hint="Only results of `@task` functions are saved. Plain calls in the entrypoint are ordinary code.")
p.save()
