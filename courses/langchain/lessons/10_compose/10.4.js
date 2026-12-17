EC.receiveLesson({
  id: "10.4",
  lede: "A node given `retry_policy=RetryPolicy(max_attempts=3)` raised a `RuntimeError` and **did not retry** — the body ran once. Reading `default_retry_on` explains it: the default is a **deny-list** of deterministic programming errors, and `RuntimeError` is on it. Two edges of that list matter more than the rest. **`TimeoutError` is not retried**, because in Python 3 it subclasses `OSError` which is denied — so the canonical transient failure is excluded by default. And **`AttributeError` is retried**, because it is not on the list — so the canonical programming error gets three attempts with backoff. The default is sensible in shape and wrong at both edges that matter.",
  objectives: [
    "Attach a retry policy and find out whether it fires",
    "Read what the default retry_on actually permits",
    "Explain why TimeoutError is excluded and AttributeError is not",
    "Say what a retry policy does and does not do",
    "Set a timeout where it can stop the work, and compute the per-node worst case"
  ],
  prerequisites: ["8.9"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "doesnot",
      text: "The default does not retry",
      sub: "Which is worth finding out first"
    },
    {
      kind: "matrix",
      title: "Why max_attempts=3 ran the body once",
      caption: "A node with `RetryPolicy(max_attempts=3)` raised a `RuntimeError` and **did not retry**. `default_retry_on` is a **deny list** of deterministic programming errors — so the names mislead in both directions, and the predicate is worth writing rather than taking.",
      cols: ["retried by default?", "should it be?"],
      rows: ["ConnectionError", "TimeoutError", "RuntimeError", "AttributeError", "ValueError"],
      cells: [
        [{ text: "yes", tone: "good" }, { text: "yes", tone: "good" }],
        [{ text: "NO — it is an OSError", tone: "crit" }, { text: "yes — very", tone: "crit" }],
        [{ text: "no", tone: "warn" }, { text: "depends", tone: "warn" }],
        [{ text: "YES", tone: "crit" }, { text: "no — it is a typo", tone: "crit" }],
        [{ text: "no", tone: "good" }, { text: "no", tone: "good" }]
      ],
      t: "diagram",
      id: "dg-10_4-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "A node that fails twice then succeeds (executed)",
      code: `import asyncio, operator, time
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

attempt(
    flaky(RuntimeError, 2),
    retry_policy=RetryPolicy(max_attempts=3, initial_interval=0.01),
)`,
      out: "RAISED RuntimeError: failure 1 | the node ran 1 time(s)",
      caption: "It did not retry."
    },
    {
      t: "p",
      text: "Nothing about the configuration suggests it would be ignored — `max_attempts=3` is present and the policy is attached to the right node. So this is the first thing to verify rather than assume."
    },
    {
      t: "h2",
      n: "02",
      id: "default",
      text: "What the default actually retries",
      sub: "Read the source"
    },
    {
      kind: "flow",
      title: "The default retries connection errors and 5xx, and it is a function you can read",
      caption: "`default_retry_on` is ordinary code: **`ConnectionError` yes, an HTTP status error only when 500 ≤ status < 600**, and so on. Which is worth reading rather than assuming, because it settles the question 2.6 raised from the other side: **the default does not retry a 400, a 401 or a validation error** — so the dangerous case is not the default being too broad, it is **a custom `retry_on` written more broadly than the default.**",
      cols: 3,
      nodes: [
        { id: "d", label: "default_retry_on is readable code", sub: "not a hidden policy", tone: "violet" },
        { id: "c", label: "ConnectionError: yes", sub: "transient by nature", tone: "good" },
        { id: "h", label: "HTTP 5xx only", sub: "500 <= status < 600", tone: "good" },
        {
          id: "n",
          label: "So not 400, 401 or a validation error",
          sub: "2.6's list, respected",
          tone: "good"
        },
        { id: "w", label: "The risk is a broader custom policy", sub: "not the default", tone: "warn" }
      ],
      edges: [["d", "c"], ["d", "h"], ["h", "n"], ["n", "w"]],
      t: "diagram",
      id: "dg-10_4-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "default_retry_on",
      code: `def default_retry_on(exc):
    if isinstance(exc, ConnectionError):
        return True
    if isinstance(exc, httpx.HTTPStatusError):
        return 500 <= exc.response.status_code < 600
    if isinstance(exc, requests.HTTPError):
        return 500 <= ... < 600 if exc.response else True
    if isinstance(
        exc,
        (
            ValueError,
            TypeError,
            ArithmeticError,
            ImportError,
            LookupError,
            NameError,
            SyntaxError,
            RuntimeError,
            ReferenceError,
            StopIteration,
            StopAsyncIteration,
            OSError,
        ),
    ):
        return False
    return True`,
      caption: "A **deny-list** of deterministic errors, with everything else retried."
    },
    {
      t: "code",
      lang: "python",
      title: "Ask the policy itself (executed)",
      code: `class MyApiError(Exception): ...

class MyValueError(ValueError): ...

retried = RetryPolicy().retry_on
for e in (
    ConnectionError,
    ConnectionResetError,
    MyApiError,
    AttributeError,
    TimeoutError,
    OSError,
    RuntimeError,
    ValueError,
    MyValueError,
    KeyError,
):
    print(f"{e.__name__:21} {retried(e('x'))}")`,
      out: `ConnectionError       True
ConnectionResetError  True
MyApiError            True
AttributeError        True
TimeoutError          False
OSError               False
RuntimeError          False
ValueError            False
MyValueError          False
KeyError              False`,
      caption: "`TimeoutError` is an `OSError`, so it is denied. `AttributeError` is on no list, so it is retried."
    },
    {
      t: "h2",
      n: "03",
      id: "edges",
      text: "The two edges that matter",
      sub: "And they point opposite ways"
    },
    {
      kind: "trace",
      title: "Writing the retryable set down makes the decision reviewable",
      caption: "`retry_on=(RuntimeError,)` and the node succeeds on **attempt 3**, having run its body **three times.** Which is usually what you want — **the set of retryable errors for your dependencies is knowable and short, and writing it down makes the decision reviewable instead of inherited.** An inherited default is a decision nobody made; a tuple in the source is one somebody can disagree with in a pull request.",
      left: "observation",
      codeW: 190,
      vars: ["value"],
      steps: [
        { code: "result", state: ["succeeded on attempt 3"], tone: "good" },
        {
          code: "the node body ran",
          state: ["3 times"],
          changed: [0],
          tone: "violet",
          note: "which section 05 is about"
        },
        { code: "retry_on, written down", state: ["reviewable, not inherited"], tone: "good" }
      ],
      t: "diagram",
      id: "dg-10_4-03-2"
    },
    {
      t: "callout",
      kind: "trap",
      title: "TimeoutError is not retried",
      body: [
        {
          t: "p",
          text: "In Python 3 `TimeoutError` is a subclass of `OSError`, and `OSError` is in the deny-list. So the single most retryable thing a network call does is excluded by default."
        },
        {
          t: "p",
          text: "That is almost certainly not what you want, and the policy looks configured while silently doing nothing for the case it was most likely added for."
        }
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "AttributeError is retried",
      body: [
        {
          t: "p",
          text: "It is not on the list, so it falls through to the default `True`. Calling a method that does not exist — the canonical deterministic programming error — gets three attempts with exponential backoff before surfacing."
        },
        {
          t: "p",
          text: "Which costs latency for no possible benefit and buries the real error behind a retry-exhaustion message. The same applies to any custom exception your client library raises: it falls through to `True` whether or not it is transient."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "So be explicit (executed)",
      code: `attempt(
    flaky(RuntimeError, 2),
    retry_policy=RetryPolicy(
        max_attempts=3, initial_interval=0.01, retry_on=(RuntimeError, TimeoutError)
    ),
)`,
      out: "['succeeded on attempt 3'] | the node ran 3 time(s)",
      caption: "Passing a tuple replaces the predicate entirely."
    },
    {
      t: "p",
      text: "Which is usually what you want: the set of retryable errors for **your** dependencies is knowable and short, and writing it down makes the decision reviewable instead of inherited."
    },
    {
      t: "h2",
      n: "04",
      id: "postpones",
      text: "A retry postpones a failure",
      sub: "It does not swallow one"
    },
    {
      kind: "flow",
      title: "A retry policy is not an error-handling strategy on its own",
      caption: "**It only buys you another chance at the same thing.** Something still has to decide **what exhaustion means** — route to a fallback, hand the failure to the model to react to (which 9.2's `ToolNode` does), or fail the request. A graph with retries and no answer to that question **has moved the failure later rather than handled it**, and the symptom is a request that takes three times as long before failing identically.",
      cols: 3,
      nodes: [
        { id: "r", label: "A retry policy", sub: "another chance at the same thing", tone: "accent" },
        { id: "e", label: "Attempts exhausted", sub: "and then what?", tone: "crit" },
        { id: "f", label: "Route to a fallback", sub: "one answer", tone: "good" },
        { id: "m", label: "Or hand it to the model", sub: "9.2's ToolNode does this", tone: "good" },
        { id: "n", label: "Or fail, deliberately", sub: "also an answer", tone: "good" },
        {
          id: "l",
          label: "No answer: 3x the latency, same failure",
          sub: "postponed, not handled",
          tone: "crit"
        }
      ],
      edges: [["r", "e"], ["e", "f"], ["e", "m"], ["e", "n"], ["e", "l"]],
      t: "diagram",
      id: "dg-10_4-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "A node that always fails (executed)",
      code: `fast = RetryPolicy(max_attempts=3, initial_interval=0.01, retry_on=TimeoutError)
attempt(flaky(TimeoutError, 99), retry_policy=fast)

def give_up(state, error: NodeError) -> Command:  # runs after the last attempt
    return Command(
        update={"trace": [f"{error.node}: {error.error}, using the cached answer"]},
        goto="__end__",
    )

attempt(flaky(TimeoutError, 99), retry_policy=fast, error_handler=give_up)`,
      out: `RAISED TimeoutError: failure 3 | the node ran 3 time(s)
['n: failure 3, using the cached answer'] | the node ran 3 time(s)`,
      caption: "After the attempts are exhausted, the graph raises — unless the node has an `error_handler`, which turns the failure into an update and a destination."
    },
    {
      t: "p",
      text: "So a retry policy is **not an error-handling strategy on its own**. Something still has to decide what exhaustion means — route to a fallback, hand the failure to the model to react to (9.2's `ToolNode` does this), or fail the request. The policy only buys you another chance at the same thing. The decision itself belongs in the `error_handler` of the node."
    },
    {
      t: "h2",
      n: "05",
      id: "reexec",
      text: "The retried node re-runs from the top",
      sub: "The third time this rule appears"
    },
    {
      kind: "trace",
      title: "Two side effects for one successful run",
      caption: "**The retried node re-runs from the top**, so a node whose first statement has a side effect performs it on every attempt: **the run succeeded once and recorded two side effects.** Which is 9.7's re-execution constraint arriving for the third time in this course — interrupt, fork, and now retry — and the same remedy applies: **put the effect after whatever can fail, or make it idempotent.**",
      left: "observation",
      codeW: 190,
      vars: ["value"],
      steps: [
        { code: "result", state: ["{'trace': ['done']}"], tone: "good" },
        {
          code: "side effects recorded",
          state: ["2"],
          changed: [0],
          tone: "crit",
          note: "for one success"
        },
        { code: "the third time in this course", state: ["interrupt, fork, retry"], tone: "violet" }
      ],
      t: "diagram",
      id: "dg-10_4-05-4"
    },
    {
      t: "code",
      lang: "python",
      title: "A node that records a side effect, then fails once (executed)",
      code: `rows = []

def writes_first(state):
    runs.append(1)
    rows.append("audit row")
    if len(rows) == 1:
        raise ConnectionError("reset")
    return {"trace": ["done"]}

attempt(writes_first, retry_policy=RetryPolicy(max_attempts=3, initial_interval=0.01))
print("side effects recorded:", len(rows))`,
      out: `['done'] | the node ran 2 time(s)
side effects recorded: 2`,
      caption: "The side effect happened twice for one logical execution."
    },
    {
      t: "callout",
      kind: "mental",
      title: "Interrupts, forks and retries all replay the node",
      body: [
        {
          t: "p",
          text: "9.7 measured it for `interrupt()`, 9.9 for forking, and here for retries. In all three the node body re-executes from its first statement, so everything before the failure or pause point happens again."
        },
        {
          t: "p",
          text: "Which makes retryable nodes want to be **idempotent**, and the cleanest way is a node that is a single call with no preamble. That is the same architecture 9.7 and 9.9 both argued for from their own direction — three different features pointing at one design rule."
        }
      ]
    },
    {
      t: "h2",
      n: "06",
      id: "timeout",
      text: "Where a timeout belongs",
      sub: "And the worst case is a product"
    },
    {
      kind: "flow",
      title: "Three places for a timeout",
      caption: "**The client's own timeout** ends one call, and works in sync and async code. **`add_node(timeout=...)`** ends one attempt of a node; it needs an **async** node, because Python cannot stop a running thread. **A timeout around `invoke()`** gives up waiting for the whole run. The first two raise inside the graph, so the retry policy and the error handler see them. The last one does not.",
      cols: 3,
      nodes: [
        { id: "n", label: "add_node(timeout=...), async only", sub: "it does not exist", tone: "accent" },
        { id: "c", label: "The client's own timeout", sub: "inside the node", tone: "good" },
        { id: "r", label: "Fails one call; retry sees it", sub: "composable", tone: "good" },
        { id: "i", label: "A timeout around invoke()", sub: "the caller's", tone: "warn" },
        {
          id: "k",
          label: "Kills the run, checkpoint write included",
          sub: "no record of progress",
          tone: "crit"
        }
      ],
      edges: [["n", "c"], ["c", "r"], ["n", "i"], ["i", "k"]],
      t: "diagram",
      id: "dg-10_4-06-5"
    },
    {
      t: "p",
      text: "Set the client's timeout always, because it also closes the connection. Add the node timeout as a limit for everything the node does together: three calls of 20 seconds are a minute. `TimeoutPolicy(idle_timeout=...)` is the variant for long work that keeps reporting progress."
    },
    {
      t: "code",
      lang: "python",
      title: "Node timeouts (executed)",
      code: `def sync_node(state):
    time.sleep(1)

try:
    StateGraph(S).add_node("n", sync_node, timeout=0.1).add_edge(
        START, "n"
    ).compile().invoke({"url": "x"})
except ValueError as e:
    print("sync: ", str(e).split(".")[0])

tries = []

async def slow_twice(state):
    tries.append(1)
    await asyncio.sleep(1 if len(tries) < 3 else 0)
    return {"trace": [f"ok on attempt {len(tries)}"]}

async def progress(state, runtime: Runtime):
    for _ in range(6):
        await asyncio.sleep(0.1)
        runtime.heartbeat()  # "still working": restarts the idle clock
    return {"trace": ["long, but never silent"]}

async def main():
    policy = RetryPolicy(max_attempts=3, initial_interval=0.01)
    app = (
        StateGraph(S)
        .add_node("n", slow_twice, timeout=0.1, retry_policy=policy)
        .add_edge(START, "n")
        .compile()
    )
    print("async:", (await app.ainvoke({"url": "x"}))["trace"])
    app = (
        StateGraph(S)
        .add_node("n", progress, timeout=TimeoutPolicy(idle_timeout=0.3))
        .add_edge(START, "n")
        .compile()
    )
    print("idle: ", (await app.ainvoke({"url": "x"}))["trace"])

asyncio.run(main())`,
      out: `sync:  Node timeouts are only supported for async nodes because sync Python execution cannot be safely cancelled in-process
async: ['ok on attempt 3']
idle:  ['long, but never silent']`,
      caption: "The default policy does retry a `NodeTimeoutError`. The last program works for 0.6 seconds with an idle limit of 0.3, and is not stopped, because it keeps reporting."
    },
    {
      t: "callout",
      kind: "warn",
      title: "The caller's timeout is the weakest",
      body: [
        {
          t: "p",
          text: "It abandons the result without stopping the work, so an abandoned run keeps consuming the provider quota it was spending. The timeout belongs as close to the call as possible — configured on the HTTP client or SDK you pass to the model or the tool."
        },
        {
          t: "p",
          text: "And note the interaction with retries: a 30-second client timeout with `max_attempts=3` is a **90-second** worst case before the node fails, plus backoff. The per-node bound is the product, not the timeout — which is easy to miss when the two are configured in different places by different people."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Find out what a retry policy retries",
      difficulty: "core",
      minutes: 30,
      body: "Attach a RetryPolicy to a node that fails twice then succeeds, and report whether it retried. Then determine what the default retry_on permits by probing a range of exception types, and explain the two surprising cases. Replace the predicate with an explicit tuple and confirm the retry fires. Show that an exhausted policy still raises. Demonstrate that a retried node re-runs from the top. Finally say where a timeout belongs and compute the per-node worst case.",
      requirements: [
        "Attach a retry policy and report whether it fired",
        "Probe the default retry_on across at least six exception types",
        "Explain why TimeoutError is excluded",
        "Explain why AttributeError and custom exceptions are included",
        "Replace the predicate with an explicit tuple and confirm the retry",
        "Show that an exhausted policy still propagates the exception",
        "Demonstrate that a retried node re-runs from the top",
        "Say where a timeout belongs and compute the per-node worst case"
      ],
      hint: "Before anything else, check whether the retry actually fires. The default's deny-list is not what you would guess.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a fetch node with all four parts: timeout per attempt, explicit retries,
# idempotency, and a plan for giving up
served = []

async def fetch(state):
    served.append(state["url"])
    if "slow" in state["url"]:
        await asyncio.sleep(1)
    if "bad" in state["url"]:
        raise ValueError("404")
    if len(served) < 2:
        raise ConnectionError("reset")
    return {"trace": ["from the network"]}

def fallback(state, error: NodeError):
    return {"trace": [f"from the cache, because of {type(error.error).__name__}"]}

POLICY = RetryPolicy(
    max_attempts=3,
    initial_interval=0.01,
    backoff_factor=2,
    jitter=False,
    retry_on=(ConnectionError, NodeTimeoutError),
)
TIMEOUT = 0.1
app = (
    StateGraph(S)
    .add_node(
        "fetch", fetch, timeout=TIMEOUT, retry_policy=POLICY, error_handler=fallback
    )
    .add_edge(START, "fetch")
    .compile()
)

async def demo():
    for url in ("https://ok", "https://slow", "https://bad"):
        served.clear()
        out = await app.ainvoke({"url": url})
        print(f"{url:13} {len(served)} attempt(s)  {out['trace'][0]}")

asyncio.run(demo())

waits = [
    POLICY.initial_interval * POLICY.backoff_factor**i
    for i in range(POLICY.max_attempts - 1)
]
print(
    f"worst case: {POLICY.max_attempts} x {TIMEOUT} + {sum(waits):.2f} = {POLICY.max_attempts * TIMEOUT + sum(waits):.2f} s"
)`,
        out: `https://ok    2 attempt(s)  from the network
https://slow  3 attempt(s)  from the cache, because of NodeTimeoutError
https://bad   1 attempt(s)  from the cache, because of ValueError
worst case: 3 x 0.1 + 0.03 = 0.33 s`,
        notes: [
          { t: "p", text: "`ValueError` is not in the tuple: a 404 will be a 404 the second time too." },
          { t: "p", text: "The handler says **why** the cache was used. A silent fallback hides an outage." },
          {
            t: "p",
            text: "The worst case is computed from the same objects that configure the node, so it cannot drift apart."
          },
          {
            t: "p",
            text: "`fetch` only reads, so running it three times is harmless. A node that writes needs a key (9.9)."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the retry policy that never fired",
      body: [
        {
          t: "p",
          text: "A team adds `RetryPolicy(max_attempts=3)` to every node that calls an external API, after a week of intermittent failures. The failures continue at exactly the same rate. The policy is attached correctly to the right nodes."
        },
        {
          t: "p",
          text: "Their client raises `TimeoutError` on a slow response, and `TimeoutError` subclasses `OSError`, which is on the default deny-list. So the policy is present, correct-looking, and declines to retry the only error it was added for — with no indication anywhere that a retry was considered and rejected."
        },
        {
          t: "p",
          text: "The fix is one argument: `retry_on=(ConnectionError, TimeoutError)` plus whatever their client library raises. The habit worth forming is to pass `retry_on` explicitly always, because the default's shape — deny the deterministic, allow the rest — is reasonable in general and wrong at precisely the two edges that matter: timeouts excluded, programming errors included."
        }
      ]
    }
  ],
  takeaways: [
    "**A `RetryPolicy(max_attempts=3)` did not retry a `RuntimeError`** — the body ran once.",
    "**The default is a deny-list of deterministic programming errors**, with everything else retried.",
    "**`ConnectionError` and 5xx HTTP errors are explicitly allowed; 4xx is not**, which is correct.",
    "**`TimeoutError` is NOT retried** — it subclasses `OSError`, which is denied.",
    "**So the canonical transient failure is excluded by default.**",
    "**`AttributeError` IS retried**, as is any custom exception — falling through to `True`.",
    "**So the canonical programming error gets three attempts with backoff.**",
    "**Pass `retry_on` explicitly** — your dependencies' retryable errors are knowable and short.",
    "**A retry postpones a failure, it does not swallow one** — exhaustion still raises.",
    "**So a retry policy is not an error-handling strategy on its own.**",
    "**A retried node re-runs from the top** — the side effect happened twice.",
    "**Interrupts, forks and retries all replay the node**, so retryable nodes want to be idempotent.",
    "**`add_node(timeout=...)` limits one attempt of an async node**; a sync node is refused. The client's own timeout works in both.",
    "**The caller's timeout abandons the result without stopping the work.**",
    "**The per-node worst case is the product**: 30 s × 3 attempts, plus backoff."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A node with RetryPolicy(max_attempts=3) raises TimeoutError and does not retry. Why?",
        options: [
          "Timeouts are handled by a separate timeout policy",
          "TimeoutError is an OSError, denied by default",
          "max_attempts counts only successful attempts",
          "The initial_interval had not elapsed yet"
        ],
        answer: 1,
        why: "The default predicate denies a list of deterministic error types including OSError, and in Python 3 TimeoutError inherits from it. So the policy looks configured and declines to retry the single most retryable failure a network call produces, with nothing indicating that a retry was considered and rejected. An explicit retry_on tuple is the fix."
      },
      {
        stem: "Which exception does the default policy retry that it probably should not?",
        options: ["ConnectionError", "AttributeError", "ValueError", "KeyError"],
        answer: 1,
        why: "Calling a method that does not exist is deterministic, so retrying costs three attempts with exponential backoff for no possible benefit and buries the real error behind a retry-exhaustion message. The same applies to any custom exception a client library defines: it falls through to True regardless of whether it is transient."
      },
      {
        stem: "What does an exhausted retry policy do?",
        options: [
          "Returns an empty update so the graph continues",
          "Re-raises the exception: failure postponed",
          "Routes the run straight to END",
          "Retries forever with a longer backoff"
        ],
        answer: 1,
        why: "After the attempts are used the graph raises, so something else must decide what that means: a fallback route, handing the failure to the model as a message, or failing the request. A retry policy buys additional chances at the same operation and makes no decision about what to do when none of them work."
      },
      {
        stem: "A node's client has a 30-second timeout and the node has max_attempts=3. What is the per-node worst case?",
        options: [
          "30 seconds, as the timeout bounds it",
          "About 90 s plus backoff: the product",
          "10 seconds, split across the attempts",
          "Unbounded, with no node-level timeout"
        ],
        answer: 1,
        why: "Each attempt gets the full client timeout, so three attempts is three times the wait, plus the backoff intervals between them. The two settings are usually configured in different places — the client in one module, the retry policy at the graph — which makes the multiplication easy to overlook when reasoning about a latency budget."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Retries and timeouts",
    questions: [
      {
        level: "core",
        q: "How would you configure retries on a graph node?",
        strong: "A strong answer passes retry_on explicitly and says why.",
        answer: [
          {
            t: "p",
            text: "With an explicit retry_on tuple, always — because the default is wrong at the two edges that matter most."
          },
          {
            t: "p",
            text: "I found this by attaching a policy with max_attempts=3 to a node raising RuntimeError and watching it not retry at all. Reading the default predicate explained it: it is a deny-list of deterministic error types, with everything else retried."
          },
          {
            t: "p",
            text: "The shape of that is reasonable. The problem is the edges. TimeoutError subclasses OSError, which is denied — so the canonical transient failure is excluded by default. And AttributeError is not on the list, so the canonical programming error gets three attempts with exponential backoff before surfacing."
          },
          {
            t: "p",
            text: "So I would name the errors my dependencies actually raise, which is a short and knowable list. That also makes the decision reviewable rather than inherited — someone reading the node can see which failures are considered transient here."
          }
        ]
      },
      {
        level: "advanced",
        q: "What else does a retry policy need alongside it?",
        strong: "A strong answer names idempotency, exhaustion handling and timeouts.",
        answer: [
          { t: "p", text: "Three things, and none of them is part of the policy." },
          {
            t: "p",
            text: "Idempotency, because a retried node re-runs from the top. I measured a node that recorded a side effect then failed once, and the side effect was recorded twice. That is the same replay rule as resuming from an interrupt and as forking from a checkpoint — three features pointing at one design rule, which is to keep a retryable node down to a single call with no preamble."
          },
          {
            t: "p",
            text: "A decision about exhaustion, because a retry postpones a failure rather than swallowing it. After the attempts are used the exception propagates, so something has to route to a fallback, hand the failure to the model to react to, or fail the request. A policy on its own is not an error-handling strategy."
          },
          {
            t: "p",
            text: "And a timeout, in the right place. The client's timeout ends a single call. LangGraph can also limit a node with add_node(timeout=...), but only an async one, because a running thread cannot be stopped. The caller's timeout around invoke is the weakest option — it abandons the result without stopping the work, so an abandoned run keeps spending the provider quota."
          },
          {
            t: "p",
            text: "And timeouts interact with the retry count: a 30-second limit with three attempts is a 90-second per-node worst case plus backoff. Those two numbers usually live in different files, which makes the multiplication easy to miss when someone is reasoning about a latency budget."
          }
        ]
      },
      {
        level: "core",
        q: "Where would you put retries in a RAG or agent pipeline?",
        strong: "A strong answer puts them at the external calls and nowhere else.",
        answer: [
          {
            t: "p",
            text: "On the nodes that make external calls, and nowhere else — because a retry on a deterministic node is three times the latency for the same outcome."
          },
          {
            t: "p",
            text: "So: the model call, the retrieval call if the vector store is over a network, and each tool that talks to something. Not the formatting node, not the router, not the reducer-heavy gather node."
          },
          {
            t: "p",
            text: "With retry_on named explicitly every time. The default denies a list of deterministic errors and allows the rest, which sounds right and is wrong at both edges: TimeoutError is excluded because it subclasses OSError, and AttributeError is included because it is not on the list. So the canonical transient failure is skipped and the canonical programming error gets three attempts with backoff."
          },
          {
            t: "p",
            text: "I would also check the arithmetic of the per-node bound, because the timeout lives on the client and the attempt count lives on the graph. A 30-second client timeout with three attempts is ninety seconds plus backoff for one node, and those two numbers are usually set in different files by different people."
          },
          {
            t: "p",
            text: "And since a retried node re-runs from the top, each retryable node wants to be a single call with no preamble — which is the same shape interrupts and forks both argued for."
          }
        ]
      }
    ]
  }
});
