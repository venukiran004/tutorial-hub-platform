from mk import *
p = Patch("14.2")
p.code("60 clients retrying", "60 clients retrying, in 50 ms windows (executed)", '''
import random
from collections import Counter
random.seed(0)

def delay(strategy, attempt=0, base=.5):
    top = base * 2 ** attempt
    return {"no jitter": top, "full jitter": random.uniform(0, top), "equal jitter": top / 2 + random.uniform(0, top / 2)}[strategy]

print("strategy      busiest window  delay range")
for strategy in ("no jitter", "full jitter", "equal jitter"):
    delays = [delay(strategy) for _ in range(60)]
    busiest = max(Counter(int(d / .05) for d in delays).values())
    print(f"{strategy:13} {busiest:2} of 60        {min(delays):.2f}s - {max(delays):.2f}s")
''', "Backoff alone is **deterministic**, so it preserves the spike. The numbers in the text come from another random sample; the order of the three strategies is the same.")
p.code("default_retry_on, asked", "default_retry_on, asked directly (executed)", '''
from langgraph.types import RetryPolicy, default_retry_on
for e in (ValueError("x"), TimeoutError("x"), ConnectionError("x"), AttributeError("x"), KeyError("x"), RuntimeError("x")):
    print(f"{type(e).__name__:15} -> {default_retry_on(e)}")
d = RetryPolicy()
print(f"default: {d.max_attempts} attempts, first wait {d.initial_interval}s, jitter {d.jitter}")
''', "The default is also three attempts with jitter. Only the predicate needs your attention.")
p.code("100 requests, 3 attempts", "100 requests, 3 attempts each (executed)", '''
class Open(Exception): pass

class Breaker:
    def __init__(self, threshold=5, cool=10.0):
        self.threshold, self.cool, self.now = threshold, cool, 0.0        # now: a clock that the demo moves by hand
        self.state, self.failures, self.opened, self.log = "closed", 0, 0.0, []
        self.made = self.skipped = 0
    def go(self, state):
        self.log.append((self.state, state)); self.state = state
    def call(self, f):
        if self.state == "open":
            if self.now - self.opened < self.cool:
                self.skipped += 1; raise Open("not called")
            self.go("half-open")                                          # exactly one probe
        self.made += 1
        try:
            result = f()
        except Exception:
            self.failures += 1
            if self.state == "half-open" or self.failures >= self.threshold:
                self.opened = self.now; self.go("open")
            raise
        self.failures = 0
        if self.state == "half-open": self.go("closed")
        return result

def dead(): raise ConnectionError("down")
def attempt(b, f):
    try: return b.call(f)
    except (ConnectionError, Open) as e: return type(e).__name__

b = Breaker()
for _ in range(100 * 3): attempt(b, dead)
print("with breaker:", b.made, "attempted,", b.skipped, "skipped, transitions", b.log)
''', "**300 doomed calls became 5.**")
p.code("The full state machine", "The full state machine, exercised (executed)", '''
b = Breaker(threshold=2)
attempt(b, dead); attempt(b, dead);  print("after 2 failures:         ", b.state)
b.now = 11; attempt(b, dead);        print("one probe while still down:", b.state)
b.now = 15; print("too early again:          ", attempt(b, lambda: "ok"))
b.now = 22; print("dependency is back:       ", attempt(b, lambda: "ok"), b.state)
print(b.log)
''', "Half-open sends **one** request, not a wave. In a server with several threads the change to half-open needs a lock, and several processes need a shared state.")
p.prog("The practical rule: write `retry_on`", "The policy in a graph and in an agent (executed)", '''
from langchain.agents import create_agent
from langchain.agents.middleware import ModelFallbackMiddleware, ModelRetryMiddleware
from langgraph.graph import START, MessagesState, StateGraph
from fake import FakeChatModel

TRANSIENT = (ConnectionError, TimeoutError)
policy = RetryPolicy(max_attempts=3, initial_interval=.01, retry_on=TRANSIENT)
model = FakeChatModel([TimeoutError("slow"), "fine now"])
g = StateGraph(MessagesState).add_node("m", lambda s: {"messages": [model.invoke(s["messages"])]}, retry_policy=policy).add_edge(START, "m")
print("graph:   ", g.compile().invoke({"messages": ["hi"]})["messages"][-1].content, "after", len(model.seen), "calls")

def run(*middleware, script):
    m = FakeChatModel(script)
    try: text = create_agent(m, [], middleware=middleware).invoke({"messages": ["hi"]})["messages"][-1].content
    except Exception as e: text = f"raised {type(e).__name__}"
    return f"{len(m.seen)} calls -> {text}"
retry = dict(max_retries=2, retry_on=TRANSIENT, initial_delay=.01)
down = [TimeoutError("slow")]
print("default on_failure:", run(ModelRetryMiddleware(**retry), script=down))
print("on_failure='error':", run(ModelRetryMiddleware(**retry, on_failure="error"), script=down))
print("plus a fallback:   ", run(ModelFallbackMiddleware(FakeChatModel(["answer of the second model"])), ModelRetryMiddleware(**retry, on_failure="error"), script=down))
''', "Look at the first agent line: with the default `on_failure=\"continue\"` the error **becomes the answer** of the assistant. Use `\"error\"` if a fallback stands around the retry, or it never sees a failure.")
p.sol("solution.py", '''
# retries with a deadline, inside a breaker, with a fallback: in the right order
import time

def resilient(f, fallback, breaker, attempts=3, base=.01, deadline=1.0):
    start = time.monotonic()
    for n in range(attempts):
        try:
            return breaker.call(f), f"primary, attempt {n + 1}"
        except Open:
            break                                                          # waiting does not help now
        except TRANSIENT:
            pause = random.uniform(0, base * 2 ** n)
            if n == attempts - 1 or time.monotonic() - start + pause > deadline: break
            time.sleep(pause)
    return fallback(), "fallback"

class Flaky:
    def __init__(self, failures): self.left, self.calls = failures, 0
    def __call__(self):
        self.calls += 1
        if self.left: self.left -= 1; raise TimeoutError()
        return "big model"

for failures in (0, 1, 99):
    f, b = Flaky(failures), Breaker(threshold=5)
    results = Counter(resilient(f, lambda: "small model", b)[1] for _ in range(20))
    print(f"{failures:2} failures: {f.calls:2} calls, {dict(results)}")

def bug(): raise AttributeError("typo")
try: resilient(bug, lambda: "x", Breaker())
except AttributeError: print("a bug is not retried and not hidden by the fallback")
''', ["The breaker counts every attempt, so the retries of a dead dependency open it quickly.", "If the breaker is open, go to the fallback at once. Sleeping would only add latency.", "The deadline limits the sum of all attempts. Without it, three slow attempts are three times the timeout.", "Only transport errors are caught. A typo must be loud."],
      body=["Combine the three tools: retries with full jitter and a total deadline, a circuit breaker, and a fallback model. Test it with a healthy, a briefly failing and a dead dependency, and with a programming error."],
      requirements=["An explicit list of errors to retry", "An open breaker goes straight to the fallback", "A deadline over all attempts", "A programming error is raised and not hidden"], hint="Order from outside to inside: fallback, retry, breaker, call.")
p.save()
