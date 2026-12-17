from mk import *
p = Patch("10.4")
p.put("objectives/4", "Set a timeout where it can stop the work, and compute the per-node worst case")
p.put("blocks/22/text", "Where a timeout belongs")
p.put("blocks/23/title", "Three places for a timeout")
p.put("blocks/23/caption", "**The client's own timeout** ends one call, and works in sync and async code. **`add_node(timeout=...)`** ends one attempt of a node; it needs an **async** node, because Python cannot stop a running thread. **A timeout around `invoke()`** gives up waiting for the whole run. The first two raise inside the graph, so the retry policy and the error handler see them. The last one does not.")
p.put("blocks/23/nodes/0/label", "add_node(timeout=...), async only")
p.put("blocks/24/text", "Set the client's timeout always, because it also closes the connection. Add the node timeout as a limit for everything the node does together: three calls of 20 seconds are a minute. `TimeoutPolicy(idle_timeout=...)` is the variant for long work that keeps reporting progress.")
p.put("blocks/26/solution/notes/8/text", "**A node timeout needs an async node.** For sync nodes use the timeout of the client. Either way the worst case is a product: 30 seconds and three attempts are 90 seconds plus backoff.")
p.put("takeaways/12", "**`add_node(timeout=...)` limits one attempt of an async node**; a sync node is refused. The client's own timeout works in both.")
p.put("interview/questions/1/answer/3/text", "And a timeout, in the right place. The client's timeout ends a single call. LangGraph can also limit a node with add_node(timeout=...), but only an async one, because a running thread cannot be stopped. The caller's timeout around invoke is the weakest option — it abandons the result without stopping the work, so an abandoned run keeps spending the provider quota.")
p.put("interview/questions/1/answer/4/text", "And timeouts interact with the retry count: a 30-second limit with three attempts is a 90-second per-node worst case plus backoff. Those two numbers usually live in different files, which makes the multiplication easy to miss when someone is reasoning about a latency budget.")
p.code("A node that fails twice then succeeds", "A node that fails twice then succeeds (executed)", '''
import asyncio, operator, time
from typing import Annotated, TypedDict
from langgraph.errors import NodeError, NodeTimeoutError
from langgraph.graph import START, StateGraph
from langgraph.runtime import Runtime
from langgraph.types import Command, RetryPolicy, TimeoutPolicy

class S(TypedDict, total=False):
    url: str
    trace: Annotated[list[str], operator.add]

runs = []
def flaky(error, times):
    def node(state):
        runs.append(1)
        if len(runs) <= times:
            raise error(f"failure {len(runs)}")
        return {"trace": [f"succeeded on attempt {len(runs)}"]}
    return node

def attempt(node, **options):
    runs.clear()
    app = StateGraph(S).add_node("n", node, **options).add_edge(START, "n").compile()
    try:
        out = app.invoke({"url": "x"})["trace"]
    except Exception as e:
        out = f"RAISED {type(e).__name__}: {e}"
    print(out, f"| the node ran {len(runs)} time(s)")

attempt(flaky(RuntimeError, 2), retry_policy=RetryPolicy(max_attempts=3, initial_interval=.01))
''', "It did not retry.")
p.code("Measured", "Ask the policy itself (executed)", '''
class MyApiError(Exception): ...
class MyValueError(ValueError): ...

retried = RetryPolicy().retry_on
for e in (ConnectionError, ConnectionResetError, MyApiError, AttributeError, TimeoutError, OSError, RuntimeError, ValueError, MyValueError, KeyError):
    print(f"{e.__name__:21} {retried(e('x'))}")
''', "`TimeoutError` is an `OSError`, so it is denied. `AttributeError` is on no list, so it is retried.")
p.code("So be explicit", "So be explicit (executed)", '''
attempt(flaky(RuntimeError, 2), retry_policy=RetryPolicy(max_attempts=3, initial_interval=.01, retry_on=(RuntimeError, TimeoutError)))
''', "Passing a tuple replaces the predicate entirely.")
p.code("A node that always fails", "A node that always fails (executed)", '''
fast = RetryPolicy(max_attempts=3, initial_interval=.01, retry_on=TimeoutError)
attempt(flaky(TimeoutError, 99), retry_policy=fast)

def give_up(state, error: NodeError) -> Command:             # runs after the last attempt
    return Command(update={"trace": [f"{error.node}: {error.error}, using the cached answer"]}, goto="__end__")
attempt(flaky(TimeoutError, 99), retry_policy=fast, error_handler=give_up)
''', "After the attempts are exhausted, the graph raises — unless the node has an `error_handler`, which turns the failure into an update and a destination.")
p.sub("The policy only buys you another chance at the same thing.", "The policy only buys you another chance at the same thing. The decision itself belongs in the `error_handler` of the node.")
p.code("A node that records a side effect", "A node that records a side effect, then fails once (executed)", '''
rows = []
def writes_first(state):
    runs.append(1); rows.append("audit row")
    if len(rows) == 1:
        raise ConnectionError("reset")
    return {"trace": ["done"]}
attempt(writes_first, retry_policy=RetryPolicy(max_attempts=3, initial_interval=.01))
print("side effects recorded:", len(rows))
''', "The side effect happened twice for one logical execution.")
p.prog("Set the client's timeout always", "Node timeouts (executed)", '''
def sync_node(state):
    time.sleep(1)
try:
    StateGraph(S).add_node("n", sync_node, timeout=.1).add_edge(START, "n").compile().invoke({"url": "x"})
except ValueError as e:
    print("sync: ", str(e).split(".")[0])

tries = []
async def slow_twice(state):
    tries.append(1)
    await asyncio.sleep(1 if len(tries) < 3 else 0)
    return {"trace": [f"ok on attempt {len(tries)}"]}

async def progress(state, runtime: Runtime):
    for _ in range(6):
        await asyncio.sleep(.1)
        runtime.heartbeat()                                  # "still working": restarts the idle clock
    return {"trace": ["long, but never silent"]}

async def main():
    policy = RetryPolicy(max_attempts=3, initial_interval=.01)
    app = StateGraph(S).add_node("n", slow_twice, timeout=.1, retry_policy=policy).add_edge(START, "n").compile()
    print("async:", (await app.ainvoke({"url": "x"}))["trace"])
    app = StateGraph(S).add_node("n", progress, timeout=TimeoutPolicy(idle_timeout=.3)).add_edge(START, "n").compile()
    print("idle: ", (await app.ainvoke({"url": "x"}))["trace"])
asyncio.run(main())
''', "The default policy does retry a `NodeTimeoutError`. The last program works for 0.6 seconds with an idle limit of 0.3, and is not stopped, because it keeps reporting.")
p.sol("solution.py", '''
# a fetch node with all four parts: timeout per attempt, explicit retries, idempotency, and a plan for giving up
served = []
async def fetch(state):
    served.append(state["url"])
    if "slow" in state["url"]: await asyncio.sleep(1)
    if "bad" in state["url"]:  raise ValueError("404")
    if len(served) < 2:        raise ConnectionError("reset")
    return {"trace": ["from the network"]}

def fallback(state, error: NodeError):
    return {"trace": [f"from the cache, because of {type(error.error).__name__}"]}

POLICY = RetryPolicy(max_attempts=3, initial_interval=.01, backoff_factor=2, jitter=False, retry_on=(ConnectionError, NodeTimeoutError))
TIMEOUT = .1
app = StateGraph(S).add_node("fetch", fetch, timeout=TIMEOUT, retry_policy=POLICY, error_handler=fallback).add_edge(START, "fetch").compile()

async def demo():
    for url in ("https://ok", "https://slow", "https://bad"):
        served.clear()
        out = await app.ainvoke({"url": url})
        print(f"{url:13} {len(served)} attempt(s)  {out['trace'][0]}")
asyncio.run(demo())

waits = [POLICY.initial_interval * POLICY.backoff_factor ** i for i in range(POLICY.max_attempts - 1)]
print(f"worst case: {POLICY.max_attempts} x {TIMEOUT} + {sum(waits):.2f} = {POLICY.max_attempts * TIMEOUT + sum(waits):.2f} s")
''', ["`ValueError` is not in the tuple: a 404 will be a 404 the second time too.", "The handler says **why** the cache was used. A silent fallback hides an outage.", "The worst case is computed from the same objects that configure the node, so it cannot drift apart.", "`fetch` only reads, so running it three times is harmless. A node that writes needs a key (9.9)."])
p.save()
