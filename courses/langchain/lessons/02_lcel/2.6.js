EC.receiveLesson({
  id: "2.6",
  lede: "`with_retry` and `with_fallbacks` are two methods on every Runnable, and the order you compose them in changes the behaviour completely while reading almost identically in a diff. Measured on a primary that always fails: **retry inside fallback made 3 attempts at the primary then fell over once. Fallback inside retry made 1 attempt and gave up.** The second is almost never what you want, because the fallback succeeds, so the retry has nothing to retry. The rule that falls out is simple — **put the retry closest to the thing that is flaky** — and the other half of the lesson is what not to retry at all, because a blanket retry on a 400 is three times the latency for the same failure.",
  objectives: [
    "Apply with_retry and with_fallbacks to any Runnable",
    "Predict the behaviour of the two nesting orders and say which you want",
    "Explain why fallback-inside-retry gives up on the primary immediately",
    "Classify failures into transient and permanent",
    "Scope a retry with retry_if_exception_type"
  ],
  prerequisites: ["2.5"],
  blocks: [
    { t: "h2", n: "01", id: "two", text: "Two methods", sub: "On every Runnable, not just models" },
    {
      kind: "trace",
      title: "Both are base-class methods, so you choose what each one wraps",
      caption: "`with_retry` re-invokes the same thing; `with_fallbacks` invokes a different thing. **Both are defined on `Runnable`**, so they apply to a model, a parser, a retriever, a lambda or a whole chain — 2.1's closure property doing concrete work. **That freedom is also what makes the ordering question real**: retry-inside-fallback retries the primary before giving up on it, and fallback-inside-retry gives the backup a second chance too, and those are different policies.",
      left: "construction",
      codeW: 200,
      vars: ["result"],
      steps: [
        {
          code: "with_retry(stop_after_attempt=4)",
          state: ["ok on attempt 3"],
          tone: "good",
          note: "3 attempts used"
        },
        { code: "with_fallbacks([secondary])", state: ["answered by the backup"], tone: "good" },
        {
          code: "and both apply to anything",
          state: ["model, parser, chain"],
          tone: "violet",
          note: "so ordering is yours"
        }
      ],
      t: "diagram",
      id: "dg-2_6-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "Retry a flaky step (executed)",
      code: `from langchain_core.runnables import RunnableLambda

FAST = {"initial": 0.001, "max": 0.01}  # short waits for the examples

class Step:
    """Fails \`failures\` times, then answers."""

    def __init__(self, name, failures=0, error=ConnectionError):
        self.name, self.left, self.error, self.calls = name, failures, error, 0

    def __call__(self, x):
        self.calls += 1
        if self.left > 0:
            self.left -= 1
            raise self.error(f"{self.name} failed")
        return f"{self.name}, attempt {self.calls}"

def runnable(step):
    return RunnableLambda(lambda x: step(x))

flaky = Step("primary", failures=2)
print(
    runnable(flaky)
    .with_retry(stop_after_attempt=4, exponential_jitter_params=FAST)
    .invoke("x")
)`,
      out: "primary, attempt 3",
      caption: "Failed twice, succeeded on the third attempt, returned normally."
    },
    {
      t: "code",
      lang: "python",
      title: "Fall back to something else (executed)",
      code: `print(
    runnable(Step("primary", 99)).with_fallbacks([runnable(Step("backup"))]).invoke("x")
)`,
      out: "backup, attempt 1",
      caption: "The primary raised; the fallback ran with the same input."
    },
    {
      t: "code",
      lang: "python",
      title: "The same two calls in both orders (executed)",
      code: `for order in ("retry inside fallback", "fallback inside retry"):
    a, b = Step("primary", 99), Step("backup")
    primary, backup = runnable(a), runnable(b)
    r = (
        primary.with_retry(
            stop_after_attempt=3, exponential_jitter_params=FAST
        ).with_fallbacks([backup])
        if order.startswith("retry")
        else primary.with_fallbacks([backup]).with_retry(
            stop_after_attempt=3, exponential_jitter_params=FAST
        )
    )
    r.invoke("x")
    print(f"{order}: primary {a.calls} time(s), backup {b.calls} time(s)")`,
      out: `retry inside fallback: primary 3 time(s), backup 1 time(s)
fallback inside retry: primary 1 time(s), backup 1 time(s)`,
      caption: "Two lines that read almost the same, and only one of them retries the primary."
    },
    {
      t: "p",
      text: "Both are defined on `Runnable`, so they apply to a model, a parser, a retriever, a lambda or a whole chain — 2.1's closure property doing concrete work. That freedom is also what makes the ordering question real, because you get to choose what each one wraps."
    },
    {
      t: "h2",
      n: "02",
      id: "order",
      text: "The order, measured",
      sub: "Same two operations, very different behaviour"
    },
    {
      t: "viz",
      title: "Retry inside fallback, and the reverse",
      caption: "Measured against a primary that always fails: 3 primary attempts against 1.",
      svg: "<svg viewBox=\"0 0 760 290\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"Two nesting orders of retry and fallback\"><text x=\"12\" y=\"18\" class=\"s-label\">primary.with_retry().with_fallbacks([backup])   — retry INSIDE fallback</text><rect x=\"12\" y=\"28\" width=\"470\" height=\"48\" rx=\"5\" fill=\"none\" stroke=\"var(--good)\" stroke-dasharray=\"4 3\"/><text x=\"20\" y=\"44\" class=\"s-mono s-sub\" fill=\"var(--good)\">fallback</text><rect x=\"28\" y=\"48\" width=\"330\" height=\"22\" rx=\"3\" fill=\"none\" stroke=\"var(--warn)\"/><text x=\"36\" y=\"63\" class=\"s-mono s-sub\" fill=\"var(--warn)\">retry</text><rect x=\"80\" y=\"51\" width=\"70\" height=\"16\" fill=\"var(--crit)\" opacity=\"0.3\" stroke=\"var(--crit)\"/><text x=\"115\" y=\"63\" class=\"s-sub\" text-anchor=\"middle\">try 1</text><rect x=\"156\" y=\"51\" width=\"70\" height=\"16\" fill=\"var(--crit)\" opacity=\"0.3\" stroke=\"var(--crit)\"/><text x=\"191\" y=\"63\" class=\"s-sub\" text-anchor=\"middle\">try 2</text><rect x=\"232\" y=\"51\" width=\"70\" height=\"16\" fill=\"var(--crit)\" opacity=\"0.3\" stroke=\"var(--crit)\"/><text x=\"267\" y=\"63\" class=\"s-sub\" text-anchor=\"middle\">try 3</text><rect x=\"372\" y=\"51\" width=\"100\" height=\"16\" fill=\"var(--good)\" opacity=\"0.35\" stroke=\"var(--good)\"/><text x=\"422\" y=\"63\" class=\"s-sub\" text-anchor=\"middle\">backup</text><text x=\"500\" y=\"58\" class=\"s-mono\" fill=\"var(--good)\">3 primary attempts</text><text x=\"500\" y=\"74\" class=\"s-mono s-sub\">what you want</text><text x=\"12\" y=\"126\" class=\"s-label\">primary.with_fallbacks([backup]).with_retry()   — fallback INSIDE retry</text><rect x=\"12\" y=\"136\" width=\"470\" height=\"48\" rx=\"5\" fill=\"none\" stroke=\"var(--warn)\" stroke-dasharray=\"4 3\"/><text x=\"20\" y=\"152\" class=\"s-mono s-sub\" fill=\"var(--warn)\">retry</text><rect x=\"28\" y=\"156\" width=\"270\" height=\"22\" rx=\"3\" fill=\"none\" stroke=\"var(--good)\"/><text x=\"36\" y=\"171\" class=\"s-mono s-sub\" fill=\"var(--good)\">fallback</text><rect x=\"90\" y=\"159\" width=\"70\" height=\"16\" fill=\"var(--crit)\" opacity=\"0.3\" stroke=\"var(--crit)\"/><text x=\"125\" y=\"171\" class=\"s-sub\" text-anchor=\"middle\">try 1</text><rect x=\"180\" y=\"159\" width=\"100\" height=\"16\" fill=\"var(--good)\" opacity=\"0.35\" stroke=\"var(--good)\"/><text x=\"230\" y=\"171\" class=\"s-sub\" text-anchor=\"middle\">backup</text><text x=\"316\" y=\"171\" class=\"s-mono s-sub\" fill=\"var(--line)\">retry never fires</text><text x=\"500\" y=\"166\" class=\"s-mono\" fill=\"var(--crit)\">1 primary attempt</text><text x=\"500\" y=\"182\" class=\"s-mono s-sub\">almost never what you want</text><text x=\"12\" y=\"222\" class=\"s-sub\">the inner fallback SUCCEEDS, so the outer retry sees no exception and has</text><text x=\"12\" y=\"240\" class=\"s-sub\">nothing to retry. the primary gets one chance at a transient failure.</text><text x=\"12\" y=\"268\" class=\"s-sub\">RULE: put the retry closest to the thing that is flaky.</text></svg>"
    },
    {
      t: "callout",
      kind: "trap",
      title: "They read identically in a diff",
      body: [
        {
          t: "p",
          text: "`a.with_retry().with_fallbacks([b])` and `a.with_fallbacks([b]).with_retry()` are the same two method calls in a different order, on one line, in a pull request. Nothing about the second looks wrong."
        },
        {
          t: "p",
          text: "What it does is give a transiently failing primary exactly one chance before permanently preferring the backup — which means a provider having a two-second blip sends all your traffic to the more expensive fallback, and the retry you configured never runs."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "whatnot",
      text: "What not to retry",
      sub: "Retry is for transient failures only"
    },
    {
      kind: "layers",
      title: "Five failures where a retry is three times the cost for the same answer",
      caption: "A blanket retry on any of these is **three times the latency for the same failure, three times the cost if the call was billed before it failed, and a confusing trace.** The last row is the one that catches people, because it does not look like a network problem and `with_retry` catches it anyway: a validation error on parsed output is **a schema issue from 1.5**, and re-sending an identical request produces an identical violation. `with_retry` takes `retry_if_exception_type` — scope it.",
      items: [
        { label: "401 / 403", sub: "credentials will not fix themselves", tone: "crit" },
        { label: "400 bad request", sub: "malformed, and it will stay malformed", tone: "crit" },
        { label: "context length exceeded", sub: "deterministic - it recurs identically", tone: "crit" },
        { label: "content filter", sub: "the input is the problem", tone: "crit" },
        { label: "a validation error", sub: "a schema issue (1.5), not a network one", tone: "crit" }
      ],
      t: "diagram",
      id: "dg-2_6-03-1"
    },
    {
      t: "table",
      head: ["Failure", "Why retrying is wasted"],
      rows: [
        ["401 / 403", "credentials will not fix themselves"],
        ["400 bad request", "the request is malformed and will stay malformed"],
        ["context length exceeded", "deterministic — it will recur identically"],
        ["content filter", "the input is the problem"],
        ["a validation error on parsed output", "a schema issue (1.5), not a network one"]
      ]
    },
    {
      t: "p",
      text: "A blanket retry on any of these is three times the latency for the same failure, three times the cost if the call was billed before it failed, and a confusing trace. `with_retry` takes `retry_if_exception_type` — scope it to the exceptions that are actually transient."
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "The exception you cannot classify",
      body: [
        {
          t: "p",
          text: "Provider SDKs vary in how precisely they type their errors, and a generic `APIError` covering both a 429 and a 400 is common. When you cannot distinguish them by type, inspect the status code in a predicate rather than retrying everything."
        },
        {
          t: "p",
          text: "If even that is unavailable, prefer a small `stop_after_attempt` over a large one. Two attempts on a permanent failure is an acceptable tax; five is a timeout budget spent on an outcome that was decided at the first one."
        }
      ]
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Measure the nesting order",
      difficulty: "advanced",
      minutes: 26,
      body: [
        {
          t: "p",
          text: "Combine retry and two different fallbacks, chosen by the type of the error: a temporary error is retried, a prompt that is too long goes to another model at once, a dead service goes to the backup, and a bug is raised."
        }
      ],
      requirements: [
        "An explicit list of errors to retry",
        "`exceptions_to_handle` for each fallback",
        "The number of calls for every case",
        "A `KeyError` is not hidden"
      ],
      hint: "Retry belongs inside, next to the primary. The fallbacks stand around it.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# retry what may pass, fall back on what may not, and never hide a bug
class RateLimited(Exception):
    pass

class ContextTooLong(Exception):
    pass

def build(primary, long_context, backup):
    p = runnable(primary).with_retry(
        retry_if_exception_type=(RateLimited, ConnectionError),
        stop_after_attempt=3,
        exponential_jitter_params=FAST,
    )
    return p.with_fallbacks(
        [runnable(long_context)], exceptions_to_handle=(ContextTooLong,)
    ).with_fallbacks(
        [runnable(backup)], exceptions_to_handle=(RateLimited, ConnectionError)
    )

for error, failures in (
    (RateLimited, 1),
    (ConnectionError, 99),
    (ContextTooLong, 99),
    (KeyError, 99),
):
    main, long, backup = (
        Step("main", failures, error),
        Step("long context"),
        Step("backup"),
    )
    try:
        result = build(main, long, backup).invoke("x")
    except KeyError as e:
        result = f"raised KeyError"
    print(
        f"{error.__name__:15} {failures:2}x -> {result:25} main was called {main.calls} time(s)"
    )`,
        out: `RateLimited      1x -> main, attempt 2           main was called 2 time(s)
ConnectionError 99x -> backup, attempt 1         main was called 3 time(s)
ContextTooLong  99x -> long context, attempt 1   main was called 1 time(s)
KeyError        99x -> raised KeyError           main was called 1 time(s)`,
        notes: [
          { t: "p", text: "A rate limit is retried and passes." },
          { t: "p", text: "A dead service is tried three times, then the backup answers." },
          {
            t: "p",
            text: "A prompt that is too long fails in the same way every time. So it goes to the model with the larger window after one call."
          },
          { t: "p", text: "`KeyError` is a bug. Nothing catches it, and it was called once." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the fallback bill",
      body: [
        {
          t: "p",
          text: "A team adds a cheaper primary model with a premium fallback, and the fallback is configured correctly. A month later the premium model accounts for most of the spend, and the primary's error rate in the provider dashboard is under 1%."
        },
        {
          t: "p",
          text: "The composition order is inverted: `primary.with_fallbacks([premium]).with_retry()`. Every transient failure — a single 429, a momentary timeout — sends that request to the premium model immediately, because the fallback succeeds and the retry never engages. A 1% error rate on the primary becomes 1% of all traffic on the expensive model, plus every blip during a busy minute."
        },
        {
          t: "p",
          text: "The fix is swapping two method calls. The lesson for the codebase is that this is worth a test rather than a review comment: assert that a transiently failing primary is attempted more than once before the fallback is reached. It is three lines, and it is the only way the ordering gets checked, because the diff will always look fine."
        }
      ]
    }
  ],
  takeaways: [
    "**`with_retry` and `with_fallbacks` are defined on `Runnable`**, so they apply to a model, a parser, a retriever or a whole chain.",
    "**Retry inside fallback: 3 primary attempts then 1 fallback call** — measured, and almost always what you want.",
    "**Fallback inside retry: 1 primary attempt** — the inner fallback succeeds, so the outer retry never fires.",
    "**The two orders are the same method calls on one line** and read identically in a diff.",
    "**The rule: put the retry closest to the thing that is flaky.**",
    "**The cost of the wrong order is a blip routing all traffic to an expensive fallback**, with the configured retry as dead code.",
    "**Retry is for transient failures only** — 401, 400, context length, content filter and schema validation errors all recur identically.",
    "**A blanket retry on a permanent failure is 3x the latency for the same outcome.**",
    "**Scope retries with `retry_if_exception_type`**, or inspect the status code in a predicate when the provider's error types are too coarse.",
    "**Where you cannot classify, prefer a small `stop_after_attempt`** — two is an acceptable tax, five is a timeout budget spent on a decided outcome.",
    "**Test the ordering**, because the diff will always look fine."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "`primary.with_fallbacks([backup]).with_retry(stop_after_attempt=3)` against a failing primary. How many times is the primary attempted?",
        options: [
          "3, as the retry wraps everything",
          "1, as the inner fallback succeeds",
          "6, three retries of the fallback pair",
          "0, as the fallback is preferred at once"
        ],
        answer: 1,
        why: "The fallback is inside, so when the primary raises the fallback runs and returns successfully. The outer retry sees a successful call and has nothing to retry, making it dead code. Measured, this gives 1 primary attempt against 3 for the opposite nesting — and the practical effect is that a brief provider blip sends traffic permanently to the fallback, which is usually the expensive one."
      },
      {
        stem: "What is the rule for composing retry and fallback?",
        options: [
          "Always apply fallbacks first, so retries cover both paths",
          "Put the retry closest to the thing that is flaky",
          "Never combine them — pick one strategy",
          "Apply both at the chain level rather than the step level"
        ],
        answer: 1,
        why: "Retries exist to absorb transient failure in a specific component, so the retry belongs wrapped tightly around that component, with the fallback outside it to catch the case where retrying was not enough. Written as `primary.with_retry().with_fallbacks([backup])`, this gives the primary its full allowance of attempts before the backup is reached — measured at 3 attempts against 1 for the reverse."
      },
      {
        stem: "Which failure is worth retrying?",
        options: [
          "400 bad request",
          "A 429 rate-limit response",
          "Context length exceeded",
          "A Pydantic validation error on structured output"
        ],
        answer: 1,
        why: "A 429 is transient by definition — the same request later will likely succeed, which is what retry is for. The others are deterministic: a malformed request stays malformed, an over-long context recurs identically, and a schema validation failure is a modelling problem from 1.5 rather than a network one. Retrying any of them is three times the latency for exactly the same outcome."
      },
      {
        stem: "How do you prevent an ordering mistake between retry and fallback from reaching production?",
        options: [
          "A checklist item in code review",
          "A test that the primary is retried first",
          "Static analysis on method call order",
          "Configuring both at the chain level"
        ],
        answer: 1,
        why: "The two orders are the same method calls on a single line, so a diff gives a reviewer nothing to notice — which makes review an unreliable control here. A three-line test with a counting primary makes the behaviour explicit and catches the inversion, which otherwise shows up months later as an unexplained bill from the fallback provider."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Retries and fallbacks",
    questions: [
      {
        level: "advanced",
        q: "How do with_retry and with_fallbacks interact?",
        strong: "A strong answer gives the measured difference between the two orders.",
        answer: [
          {
            t: "p",
            text: "The order you compose them in changes the behaviour completely, and the two forms are visually identical — same two method calls, different sequence, one line."
          },
          {
            t: "p",
            text: "I measured it against a primary that always fails. Retry inside fallback gave 3 primary attempts and then 1 fallback call: the retry exhausts the primary, and only when it finally raises does the backup take over. Fallback inside retry gave 1 primary attempt. The inner fallback succeeds, so the outer retry sees no exception and never fires — the retry is dead code."
          },
          {
            t: "p",
            text: "So the rule is to put the retry closest to the thing that is flaky. Primary dot with_retry dot with_fallbacks of backup."
          },
          {
            t: "p",
            text: "The reason this matters commercially is specific: with the wrong order, a provider having a two-second blip sends that request to the fallback immediately, and the fallback is usually the more expensive model. A one per cent primary error rate becomes one per cent of all traffic on the premium provider, which turns up as an unexplained bill rather than as an incident."
          }
        ]
      },
      {
        level: "core",
        q: "What should you not retry?",
        strong: "A strong answer separates transient from deterministic failures.",
        answer: [
          {
            t: "p",
            text: "Anything deterministic. A 401 or 403 — credentials do not fix themselves. A 400 — a malformed request stays malformed. Context length exceeded — that recurs identically every time. A content filter rejection — the input is the problem. And a schema validation error on structured output, which is a modelling issue rather than a network one."
          },
          {
            t: "p",
            text: "Retrying any of those is three times the latency for exactly the same outcome, three times the cost if the provider billed the call before rejecting it, and a trace that makes the failure look intermittent when it is not."
          },
          {
            t: "p",
            text: "So I would scope it with retry_if_exception_type rather than retrying everything. The practical difficulty is that provider SDKs vary in how precisely they type errors — a generic APIError covering both a 429 and a 400 is common — and in that case I would inspect the status code in a predicate instead."
          },
          {
            t: "p",
            text: "Where even that is not available, I would prefer a small stop_after_attempt over a large one. Two attempts on a permanent failure is an acceptable tax. Five is a user-facing timeout budget spent on an outcome that was decided at the first attempt."
          }
        ]
      },
      {
        level: "advanced",
        q: "Your fallback provider is most of the bill and the primary's error rate is under 1%. Diagnose.",
        strong: "A strong answer reaches the inverted composition and proposes a test.",
        answer: [
          {
            t: "p",
            text: "I would look at the composition order first. If it is primary dot with_fallbacks dot with_retry, the fallback is inside, so every single transient failure routes immediately to the premium model and the configured retry never engages."
          },
          {
            t: "p",
            text: "That explains the shape of the numbers. A one per cent error rate on the primary becomes one per cent of all traffic on the expensive provider, plus everything that blips during a busy minute — and nothing is logged as an error anywhere, because the fallback succeeded. From the outside it looks like the system is healthy and the bill is wrong."
          },
          {
            t: "p",
            text: "The fix is swapping two method calls. The more useful outcome is a test, because this cannot be caught in review — the two orders are the same calls on one line and a reviewer has nothing to see."
          },
          {
            t: "p",
            text: "The test I would write is three lines: a primary that fails on its first two attempts and counts them, wrapped in the real retry and fallback configuration, asserting the primary was attempted more than once before the fallback was reached. That pins the behaviour rather than the syntax, so it keeps working if someone later changes the retry count or swaps the fallback provider."
          }
        ]
      }
    ]
  }
});
