EC.receiveLesson({
  id: "14.2",
  lede: "Exponential backoff without jitter is **deterministic**, so every client that failed together retries together — measured, 60 clients all landed in **one 50 ms window**, which is the same spike that caused the failure arriving again half a second later. Full jitter cut the peak to **9**; equal jitter to 14, trading an even spread for a guaranteed minimum wait. Then the breaker: 100 requests at 3 attempts each made **300 doomed calls** to a dead dependency, and the breaker turned that into **5**. And LangGraph's default retry predicate is a **deny list**, so an `AttributeError` from a typo *is* retried and a `TimeoutError` is **not**, because it subclasses `OSError`.",
  objectives: [
    "Measure why backoff needs jitter",
    "Compare full and equal jitter",
    "Read what LangGraph's default retry predicate actually does",
    "Implement a circuit breaker and measure what it saves",
    "Say what should never be retried"
  ],
  prerequisites: ["14.1", "10.4"],
  blocks: [
    { t: "h2", n: "01", id: "jitter", text: "Why backoff needs jitter", sub: "The synchronised retry" },
    {
      kind: "trace",
      title: "Backoff alone is deterministic, so it preserves the spike",
      caption: "**If 60 clients failed because a dependency was overloaded, backoff without jitter sends all 60 back at the same instant — so the dependency gets the same spike that knocked it over, 500 ms later, and again at 1 s, 2 s, 4 s.** Full jitter cuts the peak by about 85%. **Equal jitter's peak is roughly twice full jitter's: the trade is a guaranteed minimum wait for a less even spread**, worth it when each retry is expensive and you want none arriving immediately.",
      left: "strategy",
      codeW: 160,
      vars: ["busiest 50ms window", "delay range"],
      steps: [
        {
          code: "no jitter",
          state: ["60 of 60", "0.50s - 0.50s"],
          tone: "crit",
          note: "the outage, repeated"
        },
        {
          code: "full jitter",
          state: ["9 of 60", "0.02s - 0.49s"],
          changed: [0, 1],
          tone: "good",
          note: "peak cut ~85%"
        },
        {
          code: "equal jitter",
          state: ["14 of 60", "0.25s - 0.50s"],
          changed: [0, 1],
          tone: "good",
          note: "a guaranteed wait"
        }
      ],
      t: "diagram",
      id: "dg-14_2-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "60 clients retrying, in 50 ms windows (executed)",
      code: `import random
from collections import Counter

random.seed(0)

def delay(strategy, attempt=0, base=0.5):
    top = base * 2**attempt
    return {
        "no jitter": top,
        "full jitter": random.uniform(0, top),
        "equal jitter": top / 2 + random.uniform(0, top / 2),
    }[strategy]

print("strategy      busiest window  delay range")
for strategy in ("no jitter", "full jitter", "equal jitter"):
    delays = [delay(strategy) for _ in range(60)]
    busiest = max(Counter(int(d / 0.05) for d in delays).values())
    print(
        f"{strategy:13} {busiest:2} of 60        {min(delays):.2f}s - {max(delays):.2f}s"
    )`,
      out: `strategy      busiest window  delay range
no jitter     60 of 60        0.50s - 0.50s
full jitter    9 of 60        0.00s - 0.48s
equal jitter  15 of 60        0.26s - 0.50s`,
      caption: "Backoff alone is **deterministic**, so it preserves the spike. The numbers in the text come from another random sample; the order of the three strategies is the same."
    },
    {
      t: "callout",
      kind: "insight",
      title: "The retry wave is the original outage, repeated",
      body: [
        {
          t: "p",
          text: "If 60 clients failed because a dependency was overloaded, backoff without jitter sends all 60 back at the same instant — so the dependency gets the same spike that knocked it over, 500 ms later, and again at 1 s, 2 s, 4 s."
        },
        {
          t: "p",
          text: "**Full jitter** spreads them across the whole interval, cutting the peak by about 85%. **Equal jitter** spreads them across the second half, so its peak is roughly twice full jitter's — the trade is a guaranteed minimum wait for a less even spread, which is worth it when each retry is expensive and you want none arriving immediately."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "predicate",
      text: "What LangGraph actually retries",
      sub: "A deny list, not an allow list"
    },
    {
      kind: "trace",
      title: "A deny list, so the most retryable failure is the one it declines",
      caption: "**`TimeoutError` is not retried, because it subclasses `OSError`, which is on the deny list — and a timeout is the single most retryable failure there is. `AttributeError` is retried three times, because it is not on the list, so a typo in a node costs three attempts and three times the latency before failing identically.** The default's shape is defensible for a library that cannot know your dependencies, **and it is not a policy for a system that can.**",
      left: "exception",
      codeW: 160,
      vars: ["default_retry_on", "what you would want"],
      steps: [
        { code: "ConnectionError", state: ["True", "True"], tone: "good" },
        {
          code: "TimeoutError",
          state: ["False", "True"],
          changed: [0, 1],
          tone: "crit",
          note: "it subclasses OSError"
        },
        {
          code: "AttributeError",
          state: ["True", "False"],
          changed: [0, 1],
          tone: "crit",
          note: "a typo, three times"
        },
        { code: "ValueError, KeyError", state: ["False", "False"], changed: [0, 1], tone: "good" }
      ],
      t: "diagram",
      id: "dg-14_2-02-2"
    },
    {
      t: "code",
      lang: "python",
      title: "default_retry_on, asked directly (executed)",
      code: `from langgraph.types import RetryPolicy, default_retry_on

for e in (
    ValueError("x"),
    TimeoutError("x"),
    ConnectionError("x"),
    AttributeError("x"),
    KeyError("x"),
    RuntimeError("x"),
):
    print(f"{type(e).__name__:15} -> {default_retry_on(e)}")
d = RetryPolicy()
print(
    f"default: {d.max_attempts} attempts, first wait {d.initial_interval}s, jitter {d.jitter}"
)`,
      out: `ValueError      -> False
TimeoutError    -> False
ConnectionError -> True
AttributeError  -> True
KeyError        -> False
RuntimeError    -> False
default: 3 attempts, first wait 0.5s, jitter True`,
      caption: "The default is also three attempts with jitter. Only the predicate needs your attention."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Which is the opposite of what the names suggest",
      body: [
        {
          t: "p",
          text: "`TimeoutError` is **not** retried, because it subclasses `OSError`, which is on the deny list. A timeout is the single most retryable failure there is, and the default declines it."
        },
        {
          t: "p",
          text: "`AttributeError` **is** retried, three times, because it is not on the list. A typo in a node now costs three attempts and three times the latency before it fails identically."
        },
        {
          t: "p",
          text: "So the predicate is worth writing explicitly rather than taking. The default's shape — deny the things we recognise, retry the rest — is defensible for a library that cannot know your dependencies, and it is not a policy for a system that can."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "breaker",
      text: "The circuit breaker",
      sub: "Measured against a dead dependency"
    },
    {
      kind: "cycle",
      title: "The breaker’s state machine",
      centre: "measured",
      caption: "100 requests at 3 attempts each made **300** doomed calls to a dead dependency; the breaker made **5** and skipped 295. Half-open sends **one** probe, and a single failure there re-opens immediately rather than spending the threshold again.",
      nodes: [
        { label: "closed", sub: "calls pass through", tone: "good", edge: "5 failures" },
        { label: "open", sub: "295 refused locally", tone: "crit", edge: "cooldown expires" },
        { label: "half-open", sub: "exactly ONE probe", tone: "warn", edge: "probe succeeds" }
      ],
      t: "diagram",
      id: "dg-14_2-03-0"
    },
    {
      t: "code",
      lang: "python",
      title: "100 requests, 3 attempts each (executed)",
      code: `class Open(Exception):
    pass

class Breaker:
    def __init__(self, threshold=5, cool=10.0):
        self.threshold, self.cool, self.now = (
            threshold,
            cool,
            0.0,
        )  # now: a clock that the demo moves by hand
        self.state, self.failures, self.opened, self.log = "closed", 0, 0.0, []
        self.made = self.skipped = 0

    def go(self, state):
        self.log.append((self.state, state))
        self.state = state

    def call(self, f):
        if self.state == "open":
            if self.now - self.opened < self.cool:
                self.skipped += 1
                raise Open("not called")
            self.go("half-open")  # exactly one probe
        self.made += 1
        try:
            result = f()
        except Exception:
            self.failures += 1
            if self.state == "half-open" or self.failures >= self.threshold:
                self.opened = self.now
                self.go("open")
            raise
        self.failures = 0
        if self.state == "half-open":
            self.go("closed")
        return result

def dead():
    raise ConnectionError("down")

def attempt(b, f):
    try:
        return b.call(f)
    except (ConnectionError, Open) as e:
        return type(e).__name__

b = Breaker()
for _ in range(100 * 3):
    attempt(b, dead)
print("with breaker:", b.made, "attempted,", b.skipped, "skipped, transitions", b.log)`,
      out: "with breaker: 5 attempted, 295 skipped, transitions [('closed', 'open')]",
      caption: "**300 doomed calls became 5.**"
    },
    {
      t: "p",
      text: "And the 5 it made were the ones that **discovered** the problem. Everything after was refused locally, in microseconds, with no network round trip — which is the difference between a degraded dependency and a degraded dependency plus 295 requests waiting on timeouts."
    },
    {
      t: "h2",
      n: "04",
      id: "halfopen",
      text: "Half-open is the part people omit",
      sub: "And the measured transitions"
    },
    {
      kind: "trace",
      title: "Five transitions, and the probe is singular",
      caption: "**A failure in half-open re-opens immediately rather than spending the threshold again.** Without that, recovery means every waiting client hitting a dependency that has just come back up — **which knocks it over again, and now you have an outage that oscillates.** So **a breaker without half-open is not a breaker, it is a timer**: the two properties that make it work are that the probe is **singular** and that a failed probe is **immediately** disqualifying.",
      left: "event",
      codeW: 190,
      vars: ["state", "calls it let through"],
      steps: [
        { code: "2 failures", state: ["open", "2"], tone: "crit" },
        { code: "cooldown expires", state: ["half-open", "2"], changed: [0], tone: "warn" },
        {
          code: "one probe, still down",
          state: ["open", "3"],
          changed: [0, 1],
          tone: "crit",
          note: "one failure, not a threshold"
        },
        { code: "cooldown, probe again", state: ["half-open", "3"], changed: [0], tone: "warn" },
        { code: "the probe succeeds", state: ["closed", "4"], changed: [0, 1], tone: "good" }
      ],
      t: "diagram",
      id: "dg-14_2-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "The full state machine, exercised (executed)",
      code: `b = Breaker(threshold=2)
attempt(b, dead)
attempt(b, dead)
print("after 2 failures:         ", b.state)
b.now = 11
attempt(b, dead)
print("one probe while still down:", b.state)
b.now = 15
print("too early again:          ", attempt(b, lambda: "ok"))
b.now = 22
print("dependency is back:       ", attempt(b, lambda: "ok"), b.state)
print(b.log)`,
      out: `after 2 failures:          open
one probe while still down: open
too early again:           Open
dependency is back:        ok closed
[('closed', 'open'), ('open', 'half-open'), ('half-open', 'open'), ('open', 'half-open'), ('half-open', 'closed')]`,
      caption: "Half-open sends **one** request, not a wave. In a server with several threads the change to half-open needs a lock, and several processes need a shared state."
    },
    {
      t: "callout",
      kind: "warn",
      title: "And one failure in half-open re-opens immediately",
      body: [
        {
          t: "p",
          text: "It does not spend the failure threshold again. Without that, recovery means every waiting client hitting a dependency that has just come back up — which knocks it over again, and now you have an outage that oscillates."
        },
        {
          t: "p",
          text: "So a breaker without half-open is not a breaker, it is a timer. The two properties that make it work are that the probe is **singular** and that a failed probe is **immediately** disqualifying."
        }
      ]
    },
    { t: "h2", n: "05", id: "never", text: "What should not be retried", sub: "Three categories" },
    {
      kind: "flow",
      title: "Safe, unsafe, and pointless are three different judgements",
      caption: "**Safe** is a read, a lookup, or a model call that failed before generating. **Unsafe** is anything that already had an effect — which is 14.3, **where the measurement is that LangGraph re-runs the whole node, so a node that acts and then fails acts twice.** And **pointless** is its own category: a 400, a schema validation failure, a malformed prompt. **Retrying a deterministic failure three times costs three times as much and fails three times.**",
      cols: 3,
      nodes: [
        { id: "s", label: "Safe: a read, a lookup", sub: "or a call that never generated", tone: "good" },
        {
          id: "u",
          label: "Unsafe: it already had an effect",
          sub: "14.3 - the node re-runs entire",
          tone: "crit"
        },
        { id: "p", label: "Pointless: a 400, a bad schema", sub: "deterministic", tone: "warn" },
        { id: "c", label: "3x the cost, 3x the latency", sub: "and the identical failure", tone: "warn" },
        {
          id: "w",
          label: "So the predicate is a judgement per dependency",
          sub: "not one you can inherit",
          tone: "violet"
        }
      ],
      edges: [["p", "c"], ["s", "w"], ["u", "w"], ["c", "w"]],
      t: "diagram",
      id: "dg-14_2-05-4"
    },
    {
      t: "dl",
      items: [
        ["**safe**", "A read. A model call that failed before generating. A tool lookup."],
        [
          "**unsafe**",
          "Anything that already had an effect — which is 14.3, where the measurement is that LangGraph re-runs the **whole node**, so a node that acts and then fails acts twice."
        ],
        [
          "**pointless**",
          "A 400-class error. A schema validation failure. A malformed prompt. Retrying a deterministic failure three times costs three times as much and fails three times."
        ]
      ]
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "And the default policy retries several pointless cases",
      body: [
        {
          t: "p",
          text: "An `AttributeError`, a bare `Exception` subclass you defined, anything not on the deny list. Each of those is deterministic, so the retry is pure cost — and with backoff it is cost plus latency."
        },
        {
          t: "p",
          text: "The practical rule: write `retry_on` as an explicit allow list of the transport failures your dependencies actually produce. That is usually three or four exception types, and it is shorter than the deny list it replaces."
        },
        {
          t: "code",
          lang: "python",
          title: "The policy in a graph and in an agent (executed)",
          code: `from langchain.agents import create_agent
from langchain.agents.middleware import ModelFallbackMiddleware, ModelRetryMiddleware
from langgraph.graph import START, MessagesState, StateGraph
from fake import FakeChatModel

TRANSIENT = (ConnectionError, TimeoutError)
policy = RetryPolicy(max_attempts=3, initial_interval=0.01, retry_on=TRANSIENT)
model = FakeChatModel([TimeoutError("slow"), "fine now"])
g = (
    StateGraph(MessagesState)
    .add_node(
        "m", lambda s: {"messages": [model.invoke(s["messages"])]}, retry_policy=policy
    )
    .add_edge(START, "m")
)
print(
    "graph:   ",
    g.compile().invoke({"messages": ["hi"]})["messages"][-1].content,
    "after",
    len(model.seen),
    "calls",
)

def run(*middleware, script):
    m = FakeChatModel(script)
    try:
        text = (
            create_agent(m, [], middleware=middleware)
            .invoke({"messages": ["hi"]})["messages"][-1]
            .content
        )
    except Exception as e:
        text = f"raised {type(e).__name__}"
    return f"{len(m.seen)} calls -> {text}"

retry = dict(max_retries=2, retry_on=TRANSIENT, initial_delay=0.01)
down = [TimeoutError("slow")]
print("default on_failure:", run(ModelRetryMiddleware(**retry), script=down))
print(
    "on_failure='error':",
    run(ModelRetryMiddleware(**retry, on_failure="error"), script=down),
)
print(
    "plus a fallback:   ",
    run(
        ModelFallbackMiddleware(FakeChatModel(["answer of the second model"])),
        ModelRetryMiddleware(**retry, on_failure="error"),
        script=down,
    ),
)`,
          out: `graph:    fine now after 2 calls
default on_failure: 3 calls -> Model call failed after 3 attempts with TimeoutError: slow
on_failure='error': 3 calls -> raised TimeoutError
plus a fallback:    3 calls -> answer of the second model`,
          caption: "Look at the first agent line: with the default `on_failure=\"continue\"` the error **becomes the answer** of the assistant. Use `\"error\"` if a fallback stands around the retry, or it never sees a failure."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Retry correctly",
      difficulty: "core",
      minutes: 32,
      body: [
        {
          t: "p",
          text: "Combine the three tools: retries with full jitter and a total deadline, a circuit breaker, and a fallback model. Test it with a healthy, a briefly failing and a dead dependency, and with a programming error."
        }
      ],
      requirements: [
        "An explicit list of errors to retry",
        "An open breaker goes straight to the fallback",
        "A deadline over all attempts",
        "A programming error is raised and not hidden"
      ],
      hint: "Order from outside to inside: fallback, retry, breaker, call.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# retries with a deadline, inside a breaker, with a fallback: in the right order
import time

def resilient(f, fallback, breaker, attempts=3, base=0.01, deadline=1.0):
    start = time.monotonic()
    for n in range(attempts):
        try:
            return breaker.call(f), f"primary, attempt {n + 1}"
        except Open:
            break  # waiting does not help now
        except TRANSIENT:
            pause = random.uniform(0, base * 2**n)
            if n == attempts - 1 or time.monotonic() - start + pause > deadline:
                break
            time.sleep(pause)
    return fallback(), "fallback"

class Flaky:
    def __init__(self, failures):
        self.left, self.calls = failures, 0

    def __call__(self):
        self.calls += 1
        if self.left:
            self.left -= 1
            raise TimeoutError()
        return "big model"

for failures in (0, 1, 99):
    f, b = Flaky(failures), Breaker(threshold=5)
    results = Counter(resilient(f, lambda: "small model", b)[1] for _ in range(20))
    print(f"{failures:2} failures: {f.calls:2} calls, {dict(results)}")

def bug():
    raise AttributeError("typo")

try:
    resilient(bug, lambda: "x", Breaker())
except AttributeError:
    print("a bug is not retried and not hidden by the fallback")`,
        out: ` 0 failures: 20 calls, {'primary, attempt 1': 20}
 1 failures: 21 calls, {'primary, attempt 2': 1, 'primary, attempt 1': 19}
99 failures:  5 calls, {'fallback': 20}
a bug is not retried and not hidden by the fallback`,
        notes: [
          {
            t: "p",
            text: "The breaker counts every attempt, so the retries of a dead dependency open it quickly."
          },
          {
            t: "p",
            text: "If the breaker is open, go to the fallback at once. Sleeping would only add latency."
          },
          {
            t: "p",
            text: "The deadline limits the sum of all attempts. Without it, three slow attempts are three times the timeout."
          },
          { t: "p", text: "Only transport errors are caught. A typo must be loud." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the retry storm that was the outage",
      body: [
        {
          t: "p",
          text: "A dependency degrades for ten seconds. The agent retries three times with exponential backoff. The dependency then stays down for four minutes, and the graphs show a clean sawtooth of load spikes at 0.5, 1 and 2 seconds after each wave."
        },
        {
          t: "p",
          text: "The backoff has no jitter, so every client that failed in the same moment retries in the same moment. The ten-second blip generated a synchronised wave that re-created the overload, which generated another wave — measured, 60 clients with no jitter all land in a single 50 millisecond window, where full jitter puts at most 9 there."
        },
        {
          t: "p",
          text: "Two changes fix it. Jitter on the backoff, so the wave becomes a spread. And a circuit breaker, so after the fifth failure the calls stop being attempted at all — in the measured case that turned 300 doomed calls into 5, with the remaining 295 refused locally in microseconds. The breaker also has to have a half-open state that sends exactly one probe, because otherwise recovery is itself a synchronised wave against a dependency that has just come back."
        }
      ]
    }
  ],
  takeaways: [
    "**Backoff without jitter is deterministic**, so clients that failed together retry together.",
    "**60 clients with no jitter landed in one 50 ms window** — the original spike, repeated.",
    "**Full jitter cut the peak to 9 of 60**; equal jitter to 14.",
    "**Equal jitter trades an even spread for a guaranteed minimum wait**, which matters when retries are expensive.",
    "**LangGraph's default retry predicate is a deny list**, not an allow list.",
    "**TimeoutError is NOT retried** — it subclasses OSError, which is excluded.",
    "**AttributeError IS retried**, three times, so a typo costs three attempts.",
    "**So write retry_on explicitly** as an allow list of real transport failures.",
    "**A breaker turned 300 doomed calls into 5**, and those 5 discovered the problem.",
    "**The rest were refused locally in microseconds**, with no round trip.",
    "**Half-open sends ONE probe, not a wave.**",
    "**And one failure in half-open re-opens immediately**, without spending the threshold again.",
    "**So a breaker without half-open is a timer**, and recovery oscillates.",
    "**Three categories**: safe (reads), unsafe (anything with an effect — 14.3), pointless (deterministic failures)."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Why does exponential backoff need jitter?",
        options: [
          "To avoid rate limits on the first attempt",
          "Clients that fail together otherwise retry together",
          "Providers penalise regular retry intervals",
          "To make retry timing reproducible in tests"
        ],
        answer: 1,
        why: "The retry wave is the original spike arriving again. Measured, no jitter puts all 60 clients in a single 50 millisecond window where full jitter puts at most 9, so an outage that caused the failures gets re-created by the recovery attempt — and again at every subsequent backoff interval."
      },
      {
        stem: "What does LangGraph's default retry predicate do with a TimeoutError?",
        options: [
          "Retries it, as timeouts are transient",
          "Skips it: TimeoutError is an OSError",
          "Retries only if max_interval is set",
          "Raises a TypeError on the exception"
        ],
        answer: 1,
        why: "The default is a deny list: recognised deterministic errors return False and everything else returns True. Because TimeoutError inherits from OSError, the most retryable failure there is gets declined, while an AttributeError from a typo is retried three times. That inversion is the reason to write the predicate explicitly."
      },
      {
        stem: "What does the half-open state contribute to a circuit breaker?",
        options: [
          "It halves the retry interval during recovery",
          "One probe, and one failure re-opens it",
          "It lets reads through while blocking writes",
          "It stays closed for idempotent operations"
        ],
        answer: 1,
        why: "Without it, the cooldown expiring releases every waiting client at once against a dependency that has just come back, which knocks it over again and makes the outage oscillate. The two load-bearing properties are that the probe is singular and that a failed probe is immediately disqualifying rather than spending the failure threshold again."
      },
      {
        stem: "Which retry is 'pointless' rather than merely unsafe?",
        options: [
          "Re-sending a payment request",
          "Retrying a deterministic schema failure",
          "Retrying a read after a connection reset",
          "Retrying a model call that failed early"
        ],
        answer: 1,
        why: "A deterministic failure produces the same result every attempt, so retrying costs three times as much, adds the backoff latency, and fails the same way. Unsafe is different — that is an operation with an effect, where the retry succeeds and does the thing twice. The default deny-list predicate permits several pointless cases."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Retries and breakers",
    questions: [
      {
        level: "core",
        q: "How would you configure retries for an agent's tool calls?",
        strong: "A strong answer writes the predicate rather than taking the default.",
        answer: [
          {
            t: "p",
            text: "With an explicit allow list of exception types and jittered backoff — and the explicit part matters because the default surprised me."
          },
          {
            t: "p",
            text: "I read LangGraph's default predicate and it is a deny list: it names deterministic errors and retries everything else. The consequence is that a TimeoutError is not retried, because it subclasses OSError, while an AttributeError from a typo is retried three times. That is backwards for both cases."
          },
          {
            t: "p",
            text: "So I would write retry_on as the three or four transport failures my dependencies actually produce — connection errors, 5xx responses, explicit timeouts. It ends up shorter than the deny list it replaces."
          },
          {
            t: "p",
            text: "Jitter is the other half. Backoff alone is deterministic, so every client that failed in the same moment retries in the same moment — I measured 60 clients landing in a single 50 millisecond window with no jitter, against 9 with full jitter. The retry wave is the original spike."
          },
          {
            t: "p",
            text: "And I would not retry anything with an effect without an idempotency key, because the node is the unit of retry — LangGraph re-runs the whole node, so a node that acts and then fails acts again."
          }
        ]
      },
      {
        level: "advanced",
        q: "When is a circuit breaker worth adding?",
        strong: "A strong answer quantifies the saving and insists on half-open.",
        answer: [
          {
            t: "p",
            text: "As soon as a dependency can be down rather than merely slow, because the saving is large and easy to measure."
          },
          {
            t: "p",
            text: "I ran 100 requests at three attempts each against a dead dependency. Without a breaker that is 300 calls, every one of them doomed, each paying a connection timeout. With a breaker it was 5 attempted and 295 skipped — and the 5 were the ones that discovered the problem."
          },
          {
            t: "p",
            text: "The 295 matter for a reason beyond the dependency: they were refused locally in microseconds, so the requests failed fast instead of occupying a worker for a timeout each. A breaker protects the caller as much as the callee."
          },
          {
            t: "p",
            text: "What I would insist on is a proper half-open state. It sends exactly one probe when the cooldown expires, and a single failure re-opens immediately rather than spending the failure threshold again. Without that, recovery releases every waiting client at once against something that has just come back up, and the outage oscillates."
          },
          {
            t: "p",
            text: "In an agent specifically I would put the breaker around the model call too, not just the tools — that is 80% of the turn and the part I do not control, so it is the most likely thing to be down and the most expensive thing to be waiting on."
          }
        ]
      },
      {
        level: "core",
        q: "Where would you put the retry logic — in the node, in the graph, or in the client?",
        strong: "A strong answer places it by what the retry's unit is.",
        answer: [
          {
            t: "p",
            text: "It depends on what the unit of work is, and I would usually want it at more than one level — but with different jobs."
          },
          {
            t: "p",
            text: "At the node level, via a retry policy, for transient failures of a step. That is the natural place and it has one property worth knowing: LangGraph re-runs the whole node, so anything before the failing line runs again. Which means node-level retries are only safe when the node has no effects or has an idempotency key outside graph state."
          },
          {
            t: "p",
            text: "Inside the node, around the specific call, when the node does several things and only one of them is flaky. That is more code and it gives you a much smaller retry scope — which is sometimes the right answer precisely because the whole-node re-run is unacceptable."
          },
          {
            t: "p",
            text: "At the client level only for the whole request, and really that is a resume rather than a retry: if the run was checkpointed, re-invoking with None continues from the failed step instead of repeating the completed ones."
          },
          {
            t: "p",
            text: "What I would not do is layer them without thinking about the multiplication. Three attempts at the node inside three at the client is nine, with the backoff compounding — and if the predicate is the default deny list, several of those attempts are on deterministic failures that will never succeed."
          }
        ]
      }
    ]
  }
});
