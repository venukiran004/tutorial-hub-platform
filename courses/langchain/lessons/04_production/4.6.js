EC.receiveLesson({
  id: "4.6",
  lede: "Five resilience mechanisms — retry, fallback, rate limit, cache, circuit breaker — and the order they wrap in determines what the system does. 2.6 measured the inner two: retry inside fallback gives the primary three attempts, fallback inside retry gives it one. This lesson composes the whole stack and finds the ordering error that is both subtle and common: **a cache inside the rate limiter means cache hits consume rate-limit tokens**, so your effective throughput gets *worse* the better your cache performs — the exact opposite of the intent, with nothing failing to indicate it.",
  objectives: [
    "Compose retry, fallback, rate limiting and caching in the correct order",
    "Explain what each wrong ordering does",
    "Identify the ordering error that degrades throughput silently",
    "Verify that a retry absorbs transient failures without the fallback firing",
    "State what each mechanism is not for"
  ],
  prerequisites: ["2.6", "4.3", "4.5"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "stack",
      text: "The stack, outward from the model",
      sub: "Each layer wraps the one inside it"
    },
    {
      kind: "layers",
      title: "Five mechanisms, and the order is the behaviour",
      caption: "Read outward from the call. Each wrapper changes what the layers inside it see — 2.6 measured the inner two: retry inside fallback gives the primary three attempts, and reversing them gives it one.",
      items: [
        { label: "cache", sub: "outermost — a hit skips everything below", tone: "good", side: "no call" },
        {
          label: "circuit breaker",
          sub: "refuses locally once the dependency is down",
          tone: "teal",
          side: "refuses"
        },
        { label: "fallback", sub: "chooses WHICH provider is attempted", tone: "violet", side: "chooses" },
        { label: "retry", sub: "attempts the one it was given again", tone: "warn", side: "attempts" },
        {
          label: "rate limit",
          sub: "innermost — every request takes a token, also a retry",
          tone: "accent",
          side: "counts"
        }
      ],
      t: "diagram",
      id: "dg-4_6-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "The order that works (executed)",
      code: `import warnings
from langchain_core.caches import InMemoryCache
from langchain_core.messages import AIMessage
from langchain_core.rate_limiters import InMemoryRateLimiter
from langchain_core.runnables import RunnableLambda
from fake import FakeChatModel

class CountingLimiter(InMemoryRateLimiter):
    """Counts the tokens that were taken."""

    def __init__(self):
        super().__init__(requests_per_second=1000, check_every_n_seconds=0.001)
        self.taken = 0

    def acquire(self, *, blocking=True):
        self.taken += 1
        return super().acquire(blocking=blocking)

limiter = CountingLimiter()
primary = FakeChatModel(
    [ConnectionError("503"), ConnectionError("503"), "from the primary"],
    rate_limiter=limiter,
    cache=InMemoryCache(),
)
backup = FakeChatModel(["from the backup"])
app = primary.with_retry(
    stop_after_attempt=3, exponential_jitter_params={"initial": 0.01}
).with_fallbacks([backup])
print(
    app.invoke("hello").content,
    "| requests",
    len(primary.seen),
    "| tokens taken",
    limiter.taken,
    "| backup",
    len(backup.seen),
)
print(
    app.invoke("hello").content,
    "| requests",
    len(primary.seen),
    "| tokens taken",
    limiter.taken,
    "| the second one came from the cache",
)`,
      out: `from the primary | requests 3 | tokens taken 3 | backup 0
from the primary | requests 3 | tokens taken 3 | the second one came from the cache`,
      caption: "Outward from the model: the limiter counts every request, the retry repeats, the fallback chooses. A chat model looks into its cache **before** it asks its limiter, so a hit costs nothing."
    },
    {
      t: "table",
      head: ["Layer", "Why there"],
      rows: [
        [
          "rate limit",
          "around each request, because the provider counts each request, also a retry. Each provider has its own quota, so each model has its own limiter"
        ],
        ["retry", "around the request and its limiter, close to the flaky thing (2.6)"],
        ["fallback", "outside retry, so the primary is exhausted first"],
        ["cache", "outermost, so a hit costs nothing at all"]
      ]
    },
    {
      t: "p",
      text: "Each placement has a reason that can be stated, which is the test for whether an ordering is designed or inherited. “The provider counts retries, so my limiter must count them too” is such a reason. A limiter that stands outside the retry sees one request where the provider sees three."
    },
    {
      t: "h2",
      n: "02",
      id: "wrong",
      text: "What each wrong ordering does",
      sub: "Four, and the last is the subtle one"
    },
    {
      kind: "layers",
      title: "Four wrong orderings, and what each one silently does",
      caption: "The last row is the one that costs most and is hardest to see: **cache hits consume rate-limit tokens**, so the cache stops being free exactly when traffic is high enough for it to matter. **The cache belongs outermost for the same reason it exists: a hit should cost nothing** — not a model call, not a token from the limiter, not a retry budget. And the first row is 2.6's measured inversion: fallback inside retry gives the primary **one** attempt.",
      items: [
        {
          label: "Fallback inside retry",
          sub: "the primary gets ONE attempt (2.6, measured)",
          tone: "crit"
        },
        {
          label: "Rate limit outside retry",
          sub: "retries bypass the limiter: up to three requests for one token",
          tone: "warn"
        },
        {
          label: "Cache inside the retry",
          sub: "harmless for hits, but the key must not depend on the attempt",
          tone: "warn"
        },
        { label: "Cache inside the limiter", sub: "cache hits consume rate-limit tokens", tone: "crit" }
      ],
      t: "diagram",
      id: "dg-4_6-02-1"
    },
    {
      t: "table",
      head: ["Wrong ordering", "Consequence"],
      rows: [
        ["fallback inside retry", "the primary gets **one** attempt (2.6, measured)"],
        [
          "rate limit outside retry",
          "one token is taken and up to three requests are sent, in the moment when the provider is already overloaded"
        ],
        [
          "cache inside the retry",
          "harmless: a hit never fails, so it is never retried. It is how a chat model with `cache=` inside `with_retry` works"
        ],
        ["cache inside the rate limiter", "**cache hits consume rate-limit tokens**"]
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "The last one gets worse the better your cache is",
      body: [
        {
          t: "p",
          text: "If the cache sits inside the limiter, every request acquires a token before the cache is checked — including the ones that never reach the provider. So a 40% hit rate means 40% of your rate-limit budget is spent on requests that cost the provider nothing."
        },
        {
          t: "p",
          text: "The perverse part is the direction: **improving the cache makes throughput worse**, because more hits means more tokens spent on non-requests. Nothing fails, no error is raised, and the symptom is a service that throttles itself harder the better it performs."
        }
      ]
    },
    {
      t: "p",
      text: "The cache belongs outermost for the same reason it exists: a hit should cost nothing. Not a model call, not a token from the limiter, not a retry budget — nothing."
    },
    {
      t: "h2",
      n: "03",
      id: "verify",
      text: "Verifying the composition",
      sub: "The fallback should not fire on a transient failure"
    },
    {
      kind: "flow",
      title: "The fallback is for when retrying is not enough, not for the first hiccup",
      caption: "The composition is worth **asserting on rather than assuming**, because the inverted version does not raise — it works, and costs more. **A fallback that fires on every transient failure shows up as an unexplained bill from the secondary provider rather than as an error**, which is the hardest kind of misconfiguration to find: nothing is broken, the answers are fine, and the invoice is wrong in a way that looks like traffic growth.",
      cols: 3,
      nodes: [
        { id: "c", label: "Retry inside fallback", sub: "the correct nesting", tone: "good" },
        { id: "a", label: "Assert on it", sub: "the inverted version does not raise", tone: "violet" },
        {
          id: "i",
          label: "Inverted: fallback on the first hiccup",
          sub: "every transient failure",
          tone: "crit"
        },
        { id: "b", label: "An unexplained secondary bill", sub: "not an error", tone: "crit" },
        {
          id: "g",
          label: "Which reads as traffic growth",
          sub: "and so is never investigated",
          tone: "crit"
        }
      ],
      edges: [["c", "a"], ["a", "i"], ["i", "b"], ["b", "g"]],
      t: "diagram",
      id: "dg-4_6-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "A step that fails twice then succeeds (executed)",
      code: `for run in (1, 2):
    main, backup = FakeChatModel(
        [ConnectionError("503"), ConnectionError("503"), "ok after 3"]
    ), FakeChatModel(["backup"])
    right = main.with_retry(
        stop_after_attempt=3, exponential_jitter_params={"initial": 0.01}
    ).with_fallbacks([backup])
    print(
        f"run {run}, retry inside fallback ->",
        right.invoke("x").content,
        "| backup used",
        len(backup.seen),
    )
main, backup = FakeChatModel(
    [ConnectionError("503"), ConnectionError("503"), "ok after 3"]
), FakeChatModel(["backup"])
print(
    "inverted ->",
    main.with_fallbacks([backup]).with_retry(stop_after_attempt=3).invoke("x").content,
    "| attempts of the primary",
    len(main.seen),
)

limiter, main = CountingLimiter(), FakeChatModel(
    [ConnectionError("503"), ConnectionError("503"), "ok"]
)
outside = RunnableLambda(lambda x: (limiter.acquire(), x)[1]) | main.with_retry(
    stop_after_attempt=3, exponential_jitter_params={"initial": 0.01}
)
outside.invoke("x")
print("limiter outside the retry: tokens", limiter.taken, "| requests", len(main.seen))`,
      out: `run 1, retry inside fallback -> ok after 3 | backup used 0
run 2, retry inside fallback -> ok after 3 | backup used 0
inverted -> backup | attempts of the primary 1
limiter outside the retry: tokens 1 | requests 3`,
      caption: "The retry absorbed both failures. The fallback never ran. The last line is the wrong order: one token, three requests."
    },
    {
      t: "p",
      text: "That is the configuration you want, and it is worth asserting on rather than assuming: **the fallback is for when retrying is not enough, not for the first hiccup**. A fallback that fires on every transient failure is the inverted ordering from 2.6, and it shows up as an unexplained bill from the secondary provider rather than as an error."
    },
    {
      t: "h2",
      n: "04",
      id: "notfor",
      text: "What each mechanism is not for",
      sub: "Because each gets misused in a characteristic way"
    },
    {
      kind: "layers",
      title: "What each mechanism is not for",
      caption: "Stated as negatives because that is where the misuse lives. **A rate limiter controls requests, not cost** — one request with a 100k-token prompt passes a limiter that would reject ten small ones. **A fallback masking a primary you have not measured** means you never learn the primary's real failure rate, so the fallback becomes load-bearing by accident. And the last row applies to all five: **none of them is a substitute for knowing why something fails.**",
      items: [
        { label: "Retry", sub: "permanent failures - 401, 400, context length (2.6)" },
        { label: "Fallback", sub: "masking a primary you have not measured", tone: "crit" },
        { label: "Rate limit", sub: "controlling cost - it controls REQUESTS", tone: "crit" },
        { label: "Cache", sub: "anything personalised or time-sensitive (4.3)" },
        { label: "All of them", sub: "a substitute for knowing why something fails", tone: "violet" }
      ],
      t: "diagram",
      id: "dg-4_6-04-3"
    },
    {
      t: "table",
      head: ["Mechanism", "Not for"],
      rows: [
        ["retry", "permanent failures — 401, 400, context length (2.6)"],
        ["fallback", "masking a primary you have not measured"],
        ["rate limit", "controlling cost; it controls **requests**"],
        ["cache", "anything personalised or time-sensitive (4.3)"],
        ["all of them", "a substitute for knowing why something fails"]
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "The rate-limit row is a common confusion",
      body: [
        {
          t: "p",
          text: "A rate limiter bounds requests per second, not spend. A single request with a 100,000-token context costs far more than fifty short ones and consumes one token from the bucket. If the problem is cost, the controls are 4.4's token budget and 4.3's cache — not the limiter."
        },
        {
          t: "p",
          text: "The two get conflated because both are described as “limiting”, and a team that adds a rate limiter to control spend will find spend roughly unchanged and latency worse."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "Which errors to retry, tested with a real client and no network (executed)",
      code: `import httpx
from langchain_openai import ChatOpenAI
from openai import (
    APIConnectionError,
    APITimeoutError,
    AuthenticationError,
    InternalServerError,
    RateLimitError,
)

RETRYABLE = (RateLimitError, APITimeoutError, APIConnectionError, InternalServerError)

def client(*answers):  # an HTTP client that answers from a list
    seen = []

    def respond(request):
        status = answers[min(len(seen), len(answers) - 1)]
        seen.append(status)
        if status == "timeout":
            raise httpx.ReadTimeout("too slow", request=request)
        ok = {
            "id": "1",
            "object": "chat.completion",
            "created": 0,
            "model": "m",
            "choices": [
                {
                    "index": 0,
                    "finish_reason": "stop",
                    "message": {"role": "assistant", "content": "ok"},
                }
            ],
        }
        return httpx.Response(
            status, json=ok if status == 200 else {"error": {"message": "no"}}
        )

    return httpx.Client(transport=httpx.MockTransport(respond)), seen

for answers in ((429, 200), ("timeout", 503, 200), (401,)):
    http, seen = client(*answers)
    model = ChatOpenAI(
        model="m", api_key="unused", http_client=http, max_retries=0
    )  # one place that retries, not two
    safe = model.with_retry(
        retry_if_exception_type=RETRYABLE,
        stop_after_attempt=3,
        exponential_jitter_params={"initial": 0.01},
    )
    try:
        print(answers, "->", safe.invoke("hi").content, "| requests", len(seen))
    except AuthenticationError as e:
        print(answers, "->", type(e).__name__, "| requests", len(seen))`,
      out: `(429, 200) -> ok | requests 2
('timeout', 503, 200) -> ok | requests 3
(401,) -> OpenAIAuthenticationError | requests 1`,
      caption: "**`max_retries=0` matters:** the OpenAI client retries twice by itself. With three attempts outside, one call can become nine requests."
    },
    {
      t: "p",
      text: "A `RateLimitError` is the retryable case the whole mechanism exists for, and it is also the one where retrying badly makes things worse: every client that hit the limit gets the same backoff schedule, so they all come back together. 14.2 measures what jitter is worth — **60 of 60 clients in one 50 ms window without it, 9 of 60 with it** — which is why the argument is not a refinement. The OpenAI client turns a timeout of the transport into its own `APITimeoutError`, as the program shows. Check this for every provider, because other clients let the `httpx` error through."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Compose the stack and find the silent ordering bug",
      difficulty: "advanced",
      minutes: 26,
      body: [
        {
          t: "p",
          text: "Write `build(main, backup, breaker)` that puts limiter, retry, breaker, fallback and cache into the right order. Then show five properties with a scripted model: transient error, provider down, cache hit, permanent error, and an open breaker."
        }
      ],
      requirements: [
        "A retry takes a token of the limiter",
        "A cache hit takes none",
        "A permanent error is not retried",
        "An open breaker sends nothing to the primary",
        "Time is controlled by the test"
      ],
      hint: "Give the limiter and the cache to the model. Wrap the rest around it.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# one function that builds the stack, with a breaker, and a test for every property
import time

class Breaker:
    def __init__(self, limit=3, pause=30, clock=time.monotonic):
        self.limit, self.pause, self.clock, self.fails, self.until = (
            limit,
            pause,
            clock,
            0,
            0,
        )

    def wrap(self, runnable):
        def call(x):
            if self.clock() < self.until:
                raise ConnectionError("breaker open")
            try:
                out = runnable.invoke(x)
            except Exception:
                self.fails += 1
                if self.fails >= self.limit:
                    self.until, self.fails = self.clock() + self.pause, 0
                raise
            self.fails = 0
            return out

        return RunnableLambda(call)

def build(main, backup, breaker, attempts=3):
    return breaker.wrap(
        main.with_retry(
            retry_if_exception_type=(ConnectionError,),
            stop_after_attempt=attempts,
            exponential_jitter_params={"initial": 0.001},
        )
    ).with_fallbacks([backup])

def models(script, **kw):
    l = CountingLimiter()
    return FakeChatModel(script, rate_limiter=l, **kw), FakeChatModel(["backup"]), l

down = ConnectionError("503")
m, b, l = models([down, "ok"])
print(
    "transient error :",
    build(m, b, Breaker()).invoke("x").content,
    "| backup",
    len(b.seen),
)
m, b, l = models([down])
print(
    "provider down   :",
    build(m, b, Breaker()).invoke("x").content,
    "| attempts",
    len(m.seen),
    "| tokens",
    l.taken,
)
m, b, l = models(["ok"], cache=InMemoryCache())
s = build(m, b, Breaker())
[s.invoke("x") for _ in range(5)]
print("cache           : 5 questions, tokens", l.taken)
m, b, l = models([ValueError("400 bad request"), "ok"])
s = build(m, b, Breaker())
print("permanent error :", s.invoke("x").content, "| attempts", len(m.seen))
now = [0.0]
m, b, l = models([down])
s = build(m, b, Breaker(clock=lambda: now[0]))
for _ in range(10):
    s.invoke("x")
print("breaker         : 10 requests, attempts of the primary", len(m.seen), end="")
now[0] = 31
s.invoke("x")
print(", after the pause", len(m.seen))`,
        out: `transient error : ok | backup 0
provider down   : backup | attempts 3 | tokens 3
cache           : 5 questions, tokens 1
permanent error : backup | attempts 1
breaker         : 10 requests, attempts of the primary 9, after the pause 12`,
        notes: [
          {
            t: "p",
            text: "Each printed line is one property of the stack. Turn the lines into assertions and the order cannot change unnoticed."
          },
          {
            t: "p",
            text: "Without the breaker the dead provider would get 30 attempts, and every user would wait for them."
          },
          {
            t: "p",
            text: "The permanent error is not retried. It goes to the backup here; decide for yourself whether a bad request should."
          },
          {
            t: "p",
            text: "The breaker is outside the retry, so it counts failed calls and not failed attempts."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the cache that made the service slower",
      body: [
        {
          t: "p",
          text: "A team adds caching to reduce load and latency. The cache works — hit rate climbs to 45% over a few weeks as entries accumulate — and p95 latency gets steadily **worse** over the same period. No errors, no provider-side change."
        },
        {
          t: "p",
          text: "The cache was added inside the rate limiter, so every request acquires a token before the cache is consulted. As the hit rate rose, a larger share of the rate-limit budget went to requests that never reached the provider, leaving less headroom for the ones that did — so real requests queued longer behind cached ones."
        },
        {
          t: "p",
          text: "The correlation is what makes it hard to spot: latency got worse as the cache improved, which is the opposite of the expected relationship, so the cache is the last thing anyone suspects. Moving the cache outside the limiter is a one-line change. The general guard is to be able to say, for each layer, what a cache hit consumes — and the correct answer is nothing."
        }
      ]
    }
  ],
  takeaways: [
    "**The stack, outward from the model**: rate limit, retry, fallback, cache.",
    "**Each placement has a stateable reason**, which distinguishes a designed ordering from an inherited one.",
    "**Fallback inside retry gives the primary one attempt** instead of three (2.6, measured).",
    "**A rate limit outside the retry is blind**: it counts one request where the provider counts three.",
    "**A cache inside the retry is harmless**, because a hit never fails.",
    "**Cache inside the rate limiter means cache hits consume rate-limit tokens.**",
    "**And that one gets worse as the cache improves** — more hits, more budget spent on non-requests.",
    "**Nothing fails in that configuration**: the symptom is a service that throttles itself harder the better it performs.",
    "**A correctly composed retry absorbs transient failures and the fallback never fires** — assert on that.",
    "**A fallback firing on the first hiccup surfaces as an unexplained bill**, not an error.",
    "**A rate limiter controls requests, not spend** — one huge-context request takes one token.",
    "**For each layer, you should be able to say what a cache hit consumes.** The answer is nothing."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A cache sits inside the rate limiter. What happens as the hit rate improves?",
        options: [
          "Throughput improves proportionally with it",
          "It worsens: hits spend rate-limit tokens",
          "The limiter detects cached hits and skips them",
          "Nothing; the limiter only counts real calls"
        ],
        answer: 1,
        why: "Every request acquires a token before the cache is consulted, so hits spend budget on calls that never reach the provider — leaving less headroom for real ones. The direction is what makes it hard to spot: latency degrades as the cache improves, which inverts the expected relationship, so the cache is the last thing suspected. And nothing fails, so there is no error to investigate."
      },
      {
        stem: "What is the correct nesting order, reading outward from the model?",
        options: [
          "cache, retry, fallback, rate limit",
          "rate limit, retry, fallback, cache",
          "retry, rate limit, cache, fallback",
          "fallback, retry, cache, rate limit"
        ],
        answer: 1,
        why: "The limiter stands around each single request, because the provider counts every request and a retry is one. The retry goes around it, close to the flaky thing. The fallback sits outside the retry, so the primary is exhausted before the backup is reached, and each provider has its own limiter. The cache is outermost so a hit costs nothing at all: no model call, no token, no retry budget."
      },
      {
        stem: "A retry is correctly composed and a step fails twice before succeeding. What should you observe?",
        options: [
          "The fallback answers, as the first try failed",
          "The retry absorbs both; no fallback fires",
          "The rate limiter blocks the retries",
          "The cache serves an earlier success"
        ],
        answer: 1,
        why: "The fallback exists for when retrying is not enough, not for the first hiccup — so with three attempts available and success on the third, the backup should never be reached. It is worth asserting on, because the inverted ordering produces the opposite behaviour and surfaces only as an unexplained bill from the secondary provider rather than as any kind of error."
      },
      {
        stem: "A team adds a rate limiter to control spend. What happens?",
        options: [
          "Spend falls in proportion to the rate cut",
          "Spend barely moves and latency gets worse",
          "It rejects expensive requests automatically",
          "Spend falls, but only for streaming calls"
        ],
        answer: 1,
        why: "A token bucket counts requests, and one request with a 100,000-token context costs far more than fifty short ones while consuming one token. So throttling smooths the request rate without reducing the amount of work sent. The cost controls are a token budget computed before sending and a cache — the confusion arises because both mechanisms are described as “limiting”."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Composing resilience",
    questions: [
      {
        level: "advanced",
        q: "How do you compose retries, fallbacks, rate limiting and caching?",
        strong: "A strong answer gives the order and a reason per layer.",
        answer: [
          {
            t: "p",
            text: "Outward from the model: rate limit, then retry, then fallback, then cache. The test for whether an ordering is designed rather than inherited is whether you can state a reason for each placement."
          },
          {
            t: "p",
            text: "The limiter goes around every single request, because the provider counts retries too, and each provider has its own quota. Retry goes around that, because that is where transient failures occur. Fallback outside it, so the primary is exhausted before the backup is reached — the inverted version gives the primary exactly one attempt, which I have measured. And cache outermost, because a hit should cost nothing at all."
          },
          {
            t: "p",
            text: "That last phrase is the one I would use as the general check. For each layer, ask what a cache hit consumes, and the answer should be nothing — not a model call, not a rate-limit token, not retry budget."
          },
          {
            t: "p",
            text: "The ordering I would watch for in review is the cache inside the rate limiter, because it is subtle and the damage grows with how well the cache works."
          }
        ]
      },
      {
        level: "advanced",
        q: "Latency has been getting worse as a cache's hit rate improved. Explain.",
        strong: "A strong answer identifies the inverted relationship as the clue.",
        answer: [
          {
            t: "p",
            text: "The cache is almost certainly inside the rate limiter, so every request acquires a token before the cache is consulted — including the ones that never reach the provider."
          },
          {
            t: "p",
            text: "So as the hit rate climbs, a larger share of the rate-limit budget is spent on requests that cost the provider nothing, leaving less headroom for the real ones. Those queue longer, and p95 degrades."
          },
          {
            t: "p",
            text: "What makes it genuinely hard to diagnose is the direction of the correlation. Latency got worse as the cache got better, which is the opposite of the expected relationship, so the cache is the last component anyone suspects. And nothing fails — there is no error, no exception, no provider-side change — so there is no incident to investigate, just a metric drifting."
          },
          {
            t: "p",
            text: "The fix is moving the cache outside the limiter, which is a one-line change. The guard I would add afterwards is the question I use for any resilience stack: for each layer, what does a cache hit consume? If the answer is anything other than nothing, the ordering is wrong."
          }
        ]
      },
      {
        level: "core",
        q: "A team wants to add a rate limiter to control costs. What do you say?",
        strong: "A strong answer separates requests from spend and redirects.",
        answer: [
          {
            t: "p",
            text: "That a rate limiter controls requests, not spend, so it will not do what they want. A token bucket counts calls — one request with a hundred-thousand-token context consumes exactly one token, the same as a one-line question."
          },
          {
            t: "p",
            text: "So throttling smooths the request rate without reducing the amount of work being sent. The likely outcome is roughly unchanged spend and worse latency, which is a bad trade made for a reasonable-sounding reason."
          },
          {
            t: "p",
            text: "The two mechanisms get conflated because both get described as limiting. The actual cost controls are a token budget computed before sending — count the prompt, decide how many retrieved chunks fit, refuse or trim if it is over — and a cache, which removes calls entirely rather than spacing them out."
          },
          {
            t: "p",
            text: "I would still want the rate limiter, just for the thing it is for. Rate-limit failures are correlated, so exceeding a quota fails every request in a burst and the retries then arrive together. That is worth preventing regardless of the cost question."
          }
        ]
      }
    ]
  }
});
