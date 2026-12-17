EC.receiveLesson({
  id: "1.8",
  lede: "The module closes by arguing the other side properly, because a course that only makes the case for its subject is not much use when you have to defend a dependency. `langchain-core` pulls **33 packages** into an install closure and `langgraph` 38 — not enormous, not zero, and a thing a security review will ask about. For a single prompt-model-parse task the raw SDK version is about the same size and has one fewer concept in it, so you should not import the framework. The curve is what decides: across seven accumulating requirements the raw version grows roughly **11x** and the LCEL version **1.4x**, because each requirement is a method that already exists. The decision is not how big the code is. It is whether you need the composition.",
  objectives: [
    "State the measured dependency footprint of the core packages",
    "Compare the two implementations of a single-call task honestly",
    "Describe how each curve grows as requirements accumulate",
    "Name the costs a line count does not capture",
    "Apply a five-question test to a real system"
  ],
  prerequisites: ["1.1", "1.7"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "cost",
      text: "The dependency, measured",
      sub: "Start with the number someone will ask for"
    },
    {
      kind: "trace",
      title: "The dependency, stated rather than defended",
      caption: "**33 packages in `langchain-core`'s install closure and 38 in `langgraph`'s.** That is the honest cost line and it is worth leading with: not a large dependency by modern Python standards, and not free — **33 packages is 33 things with release cadences, CVE feeds and transitive pins**, and \"we added a framework\" is a sentence that gets asked about in a review. Quoting the number is a better answer than arguing that it is small.",
      left: "package",
      codeW: 170,
      vars: ["version", "install closure"],
      steps: [
        { code: "langchain-core", state: ["1.9.5", "33 packages"], tone: "accent" },
        { code: "langgraph", state: ["1.3.4", "38 packages"], tone: "accent" },
        {
          code: "what that means",
          state: ["release cadences", "CVE feeds, transitive pins"],
          tone: "violet"
        }
      ],
      t: "diagram",
      id: "dg-1_8-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "Install closure (executed)",
      code: `from importlib.metadata import PackageNotFoundError, distribution, version
from packaging.requirements import Requirement

def closure(name, seen=None):
    seen = set() if seen is None else seen
    for line in distribution(name).requires or []:
        r = Requirement(line)
        if r.marker and not r.marker.evaluate({"extra": ""}):
            continue  # optional parts do not count
        if r.name.lower() not in seen:
            try:
                distribution(r.name)
            except PackageNotFoundError:
                continue
            seen.add(r.name.lower())
            closure(r.name, seen)
    return seen

for name in ("langchain-core", "langgraph", "langchain"):
    print(f"{name:15} {version(name):7} {len(closure(name))} packages")`,
      out: `langchain-core  1.9.5   33 packages
langgraph       1.3.4   38 packages
langchain       1.7.0   39 packages`,
      caption: "Resolved from installed metadata, excluding optional extras. The number grows slowly: an earlier release of the same year had 29 and 34. Run it in your own environment."
    },
    {
      t: "p",
      text: "That is the honest cost line, and it is worth leading with rather than defending. It is not a large dependency by modern Python standards and it is not free — 33 packages is 33 things with release cadences, CVE feeds and transitive pins, and “we added a framework” is a sentence that gets asked about in a review."
    },
    {
      t: "h2",
      n: "02",
      id: "wash",
      text: "The single-call task",
      sub: "Where the framework genuinely does not earn its place"
    },
    {
      kind: "flow",
      title: "On a single call, the uniformity is paid for and not used",
      caption: "Both versions of a one-shot question-and-answer are about the same size, and **the raw SDK version is clearer to someone who has not used LangChain** — which on most teams is most people. The reason is not that the framework is heavy here; it is that **there is no composition being exploited.** One call has nothing to compose with, so the uniformity that 1.1 argued for is a cost with no corresponding benefit on this task.",
      cols: 3,
      nodes: [
        { id: "s", label: "The raw SDK version", sub: "one create() call", tone: "good" },
        { id: "l", label: "The LangChain version", sub: "prompt | model | parser", tone: "accent" },
        { id: "w", label: "Roughly a wash on size", sub: "neither is shorter", tone: "violet" },
        {
          id: "c",
          label: "But nothing is being composed",
          sub: "one call has no neighbours",
          tone: "crit"
        },
        {
          id: "p",
          label: "So the uniformity is paid for, unused",
          sub: "which is the whole argument",
          tone: "teal"
        }
      ],
      edges: [["s", "w"], ["l", "w"], ["w", "c"], ["c", "p"]],
      t: "diagram",
      id: "dg-1_8-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Without a framework",
      code: `def answer(question):
    resp = client.chat.completions.create(
        model=MODEL,
        messages=[{"role": "system", "content": "You are terse."},
                  {"role": "user",   "content": question}])
    return resp.choices[0].message.content.strip()`,
      caption: "Six lines, one concept, and the traceback goes straight through your own code."
    },
    {
      t: "code",
      lang: "python",
      title: "With one (executed)",
      code: `from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from fake import FakeChatModel

model = FakeChatModel(["42."])
chain = (
    ChatPromptTemplate.from_messages(
        [("system", "You are terse."), ("human", "{question}")]
    )
    | model
    | StrOutputParser()
)

def answer(q):
    return chain.invoke({"question": q})

print(answer("What is 6 times 7?"))`,
      out: "42.",
      caption: "Three lines, and three concepts a reader has to know first."
    },
    {
      t: "callout",
      kind: "good",
      title: "If this is the whole requirement, do not import it",
      body: [
        {
          t: "p",
          text: "Roughly a wash on size, and the raw version is clearer to someone who has not used LangChain, which on most teams is most people. There is no composition being exploited here, so the uniformity is being paid for and not used."
        },
        {
          t: "p",
          text: "This is a real position and worth stating plainly: a service that makes one model call, in one shape, against one provider, is better off with the SDK. The rest of this course is for the case where that is not the shape of the problem."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "curve",
      text: "Where it stops being a wash",
      sub: "The shape of the two curves is the whole argument"
    },
    {
      t: "p",
      text: "Add requirements one at a time to the same task. The line counts below are **estimates from sketching both versions**, not measurements — they are here for the shape, which is the part that holds."
    },
    {
      t: "table",
      head: ["Requirement", "Raw", "LCEL", "What the raw version needs"],
      rows: [
        ["the base task", "6", "5", "a wash"],
        ["+ stream to the caller", "11", "5", "rewrite the call, handle chunks"],
        ["+ retry on 5xx with backoff", "20", "5", "a loop, sleep, jitter, error classes"],
        ["+ fall back to a second provider", "34", "5", "a second client, a second message format"],
        ["+ run three prompts concurrently", "45", "6", "a thread pool and result ordering"],
        ["+ swap model per customer", "52", "7", "config plumbed to the call site"],
        ["+ trace every call with timings", "68", "7", "wrap every path you just wrote"]
      ]
    },
    {
      t: "viz",
      title: "Two curves",
      caption: "The right-hand column barely moves because each requirement is a method that already exists.",
      svg: "<svg viewBox=\"0 0 760 300\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"Lines of code against accumulating requirements\"><line x1=\"70\" y1=\"250\" x2=\"730\" y2=\"250\" class=\"s-stroke\"/><line x1=\"70\" y1=\"30\" x2=\"70\" y2=\"250\" class=\"s-stroke\"/><text x=\"400\" y=\"278\" class=\"s-sub\" text-anchor=\"middle\">requirements added</text><text x=\"26\" y=\"140\" class=\"s-sub\" transform=\"rotate(-90 26 140)\" text-anchor=\"middle\">lines of code</text><text x=\"62\" y=\"36\" class=\"s-mono\" text-anchor=\"end\">70</text><text x=\"62\" y=\"250\" class=\"s-mono\" text-anchor=\"end\">0</text><polyline fill=\"none\" stroke=\"var(--crit)\" stroke-width=\"2.5\" points=\"70,231 180,216 290,189 400,146 510,112 620,91 730,42\"/><polyline fill=\"none\" stroke=\"var(--good)\" stroke-width=\"2.5\" points=\"70,235 180,235 290,235 400,235 510,231 620,228 730,228\"/><circle cx=\"730\" cy=\"42\" r=\"4\" fill=\"var(--crit)\"/><circle cx=\"730\" cy=\"228\" r=\"4\" fill=\"var(--good)\"/><text x=\"724\" y=\"32\" class=\"s-mono\" text-anchor=\"end\" fill=\"var(--crit)\">raw, 68 lines (11x)</text><text x=\"724\" y=\"246\" class=\"s-mono\" text-anchor=\"end\" fill=\"var(--good)\">LCEL, 7 lines (1.4x)</text><text x=\"86\" y=\"224\" class=\"s-sub\">a wash here</text><line x1=\"290\" y1=\"30\" x2=\"290\" y2=\"250\" stroke=\"var(--line)\" stroke-dasharray=\"4 4\"/><text x=\"296\" y=\"46\" class=\"s-mono s-sub\">twice the size by the third row</text><text x=\"12\" y=\"296\" class=\"s-sub\">line counts are estimates from sketching both; the shape is what holds.</text></svg>"
    },
    {
      t: "p",
      text: "The LCEL column barely moves because every one of those requirements is a method that already exists: `.stream()`, `.with_retry()`, `.with_fallbacks()`, `.batch()`, `.configurable_fields()`, callbacks. Each works on any component because the components are uniform — which is 1.1's argument with a price attached."
    },
    {
      t: "h2",
      n: "04",
      id: "uncounted",
      text: "What a line count does not capture",
      sub: "And it is not a short list"
    },
    {
      kind: "layers",
      title: "Three costs a line count cannot show",
      caption: "A line-count comparison is the argument everyone reaches for and it measures the least important axis. **The abstraction your team has to learn** before they can read the chain at all is the largest of the three on most teams. **A dependency whose release cadence you now track** brings breaking changes you did not schedule. And **indirection in the traceback** — a failure inside a step inside a sequence — is the one that is invisible until the first production incident.",
      items: [
        {
          label: "The abstraction to learn",
          sub: "paid once per person, by most of the team",
          tone: "crit"
        },
        { label: "A cadence you now track", sub: "breaking changes you did not schedule", tone: "warn" },
        {
          label: "Traceback indirection",
          sub: "invisible until the first production incident",
          tone: "crit"
        }
      ],
      t: "diagram",
      id: "dg-1_8-04-2"
    },
    {
      t: "ul",
      items: [
        "**The abstraction your team has to learn** before they can read the chain at all, which on most teams is most of the team.",
        "**A dependency whose release cadence you now track**, with breaking changes you did not schedule.",
        "**Indirection in the traceback** — a failure is inside a step inside a sequence, which is genuinely harder to read than your own stack.",
        "**No type checking between steps** — 1.7 produced a silently wrong answer because a list met a function expecting a string, and nothing raised.",
        "**Behaviour you did not choose**, like a JSON parser that repairs truncated output into a different number (1.4) or a structured-output call that returns `None` without an error (1.5)."
      ]
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "The last one is the sharpest",
      body: [
        {
          t: "p",
          text: "Three of this module's five lessons found a silent failure in default behaviour: truncation repaired into a wrong value, structured output returning `None` with `parsing_error` also `None`, and a type mismatch between steps producing a stringified list. None of those exist in forty lines of your own code, because forty lines of your own code does not do anything you did not write."
        },
        {
          t: "p",
          text: "That is the honest counterweight to the curve. The framework's defaults are mostly good and they are **defaults**, which means you inherit decisions you did not make and will not discover until something is wrong. The mitigation is knowing them, which is what this course is."
        }
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "test",
      text: "The test",
      sub: "Five questions about the system you are actually building"
    },
    {
      kind: "matrix",
      title: "The test, and what to do when it comes out ambiguous",
      caption: "The decision rule is a count rather than a judgement, which is what makes it usable. **None yes: use the SDK**, because you are paying for uniformity you will not use. **Two or more yes: use the framework**, because each of those features is cheap with uniform components and expensive without. And the middle row is the honest one — **exactly one yes is a judgement call**, and the suggestion is concrete: write the raw version plus the one feature, and revisit at the second.",
      cols: ["Decision", "Why"],
      rows: ["None yes", "Exactly one yes", "Two or more yes"],
      cells: [
        [{ text: "use the SDK", tone: "good" }, "you are paying for unused uniformity"],
        [{ text: "judgement call", tone: "warn" }, "write the raw version plus that one feature"],
        [{ text: "use the framework", tone: "good" }, "each is cheap with uniform components"]
      ],
      t: "diagram",
      id: "dg-1_8-05-3"
    },
    {
      t: "ol",
      items: [
        "Will you ever need a second provider, for failover or for cost?",
        "Will output be streamed to a user?",
        "Will two or more model calls run concurrently?",
        "Will any single step need its own retry policy?",
        "Will the model or prompt vary per customer, tenant or experiment?"
      ]
    },
    {
      t: "table",
      head: ["Answers", "Decision", "Why"],
      rows: [
        ["none yes", "use the SDK", "you are paying for uniformity you will not use"],
        [
          "two or more yes",
          "use the framework",
          "each is cheap with uniform components and expensive without"
        ],
        [
          "exactly one yes",
          "judgement call",
          "write the raw version and the one feature; revisit at the second"
        ]
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "The failure mode is neither column",
      body: [
        {
          t: "p",
          text: "It is writing the raw version, then adding failover, then streaming, then a retry on one step — and rebuilding the uniformity yourself, badly, one requirement at a time. By the third addition you have an in-house abstraction with none of the testing, no documentation, and exactly one person who understands it."
        },
        {
          t: "p",
          text: "That is the outcome the five questions are designed to avoid, which is why they ask about the system you are **going to** build rather than the one you are writing this week."
        }
      ]
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Price the dependency and the curve",
      difficulty: "core",
      minutes: 24,
      body: [
        {
          t: "p",
          text: "Build retry and fallback twice: by hand around a plain client, and with the protocol. Then ask both versions for batching and streaming. Decide with a rule when the dependency is worth it."
        }
      ],
      requirements: [
        "Both versions survive a dead primary",
        "Batch and stream with the second version",
        "A rule with a number",
        "Measured package counts, not guessed ones"
      ],
      hint: "`with_retry` and `with_fallbacks` return a Runnable, so every other method still works.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# the same four requirements, by hand and with the protocol
import time
from langchain_core.messages import HumanMessage

class RawClient:  # stands in for a provider SDK
    def __init__(self, failures):
        self.left = failures

    def complete(self, text):
        if self.left:
            self.left -= 1
            raise ConnectionError("503")
        return f"answer to {text}"

def by_hand(
    primary, backup, text, tries=3
):  # retry and fallback, and still no streaming, batching or tracing
    for client in (primary, backup):
        for n in range(tries):
            try:
                return client.complete(text)
            except ConnectionError:
                time.sleep(0.001 * 2**n)
    raise ConnectionError("both are down")

print("by hand:      ", by_hand(RawClient(99), RawClient(1), "q"))

down, up = FakeChatModel([ConnectionError("503")]), FakeChatModel(["answer to q"])

def retry(m):
    return m.with_retry(
        stop_after_attempt=3,
        retry_if_exception_type=(ConnectionError,),
        exponential_jitter_params={"initial": 0.001, "max": 0.01},
    )

robust = retry(down).with_fallbacks([retry(up)]) | StrOutputParser()
print(
    "with protocol:",
    robust.invoke("q"),
    "| batch:",
    robust.batch(["a", "b"]),
    "| stream:",
    len(list(robust.stream("q"))),
    "chunks",
)

def need_framework(requirements, limit=3):
    return "use it" if len(requirements) >= limit else "call the SDK"

for r in (["one call"], ["retry", "fallback", "streaming", "tracing"]):
    print(need_framework(r), r)`,
        out: `by hand:       answer to q
with protocol: answer to q | batch: ['answer to q', 'answer to q'] | stream: 3 chunks
call the SDK ['one call']
use it ['retry', 'fallback', 'streaming', 'tracing']`,
        notes: [
          {
            t: "p",
            text: "By hand, two requirements need eight lines. Each new one touches the same function."
          },
          {
            t: "p",
            text: "With the protocol the fifth and the sixth requirement are already there: `batch` and `stream`."
          },
          {
            t: "p",
            text: "The limit of three is a rule of thumb. Write down your own number **before** the discussion."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the review that asks you to justify it",
      body: [
        {
          t: "p",
          text: "A platform review asks why a service is adding 33 packages to run what looks like three API calls. The question is reasonable and the wrong answer is a general claim about productivity."
        },
        {
          t: "p",
          text: "The answer that works is specific and forward-looking: name which of the five things you need. “We need failover to a second provider for the compliance requirement, we stream to the UI, and the model varies per tenant” is three yeses and a decision. “It is what the examples use” is not an argument and will not survive the second question."
        },
        {
          t: "p",
          text: "And if the honest count is zero or one, the right move is to say so and write the SDK version. That is a better outcome for the review, for the service, and for your credibility the next time you ask for a dependency — which is the real reason to be able to argue this side at all."
        }
      ]
    }
  ],
  takeaways: [
    "**`langchain-core` resolves to 33 packages and `langgraph` to 38** — lead with that number rather than defending it.",
    "**On a single prompt-model-parse task the two are a wash**, six lines against five, and the raw version has one fewer concept.",
    "**So for one call, in one shape, against one provider, use the SDK.**",
    "**Across seven accumulating requirements raw grows ~11x and LCEL ~1.4x**, because each requirement is a method that already exists.",
    "**The crossover is around retries** — raw is still competitive with streaming added and double the size once backoff and error classification are in.",
    "**The line count is the wrong thing to optimise** and misses five real costs.",
    "**Those costs are**: the abstraction to learn, the dependency cadence, traceback indirection, no type checking between steps, and inherited behaviour.",
    "**The last is the sharpest, and this module measured three instances** — truncation repaired into a wrong number, structured output returning None silently, and a stringified list.",
    "**Forty lines of your own code has none of those**, because it does nothing you did not write.",
    "**The test is five questions**: second provider, streaming, concurrency, per-step retry, per-tenant variation.",
    "**None yes, use the SDK; two or more, use the framework; exactly one is a judgement call.**",
    "**The failure mode is neither** — writing the raw version and then rebuilding the uniformity yourself, one requirement at a time, with no tests and one owner."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A service makes one model call, in one shape, against one provider. What is the right choice?",
        options: [
          "LangChain, as composition will be needed later",
          "The provider SDK: same size, fewer concepts",
          "LangChain, for the parser and template alone",
          "Either; there are no measurable consequences"
        ],
        answer: 1,
        why: "Six lines against five is a wash, and the SDK version is clearer to anyone who has not used LangChain. With no composition being exploited, the uniformity is being paid for and not used — so the dependency, its 33 packages, the abstraction to learn and the traceback indirection all buy nothing. The framework's case starts when the requirements start accumulating."
      },
      {
        stem: "Why does the LCEL line count barely move as requirements accumulate?",
        options: [
          "The requirements were chosen to favour it",
          "Each one is an existing method on any component",
          "LangChain generates the code at runtime",
          "The comparison leaves out needed config"
        ],
        answer: 1,
        why: "Streaming, retries, fallbacks, batching and runtime configuration are already defined on the base class, and they work on a model, a parser, a retriever or a whole chain without being rewritten for each. That is the direct payoff of every component satisfying one interface — 1.1's argument with a price attached. The raw version has to implement each one against its specific call site, which is why it grows about 11x over the same seven rows."
      },
      {
        stem: "Which cost of the framework does a line-count comparison not capture?",
        options: [
          "Install size, which dominates the real cost",
          "Inherited behaviour, such as repairing defaults",
          "Runtime overhead from the abstraction layers",
          "Nothing; line count is a fair proxy for cost"
        ],
        answer: 1,
        why: "This module measured three instances: truncated JSON repaired into a wrong value, a structured-output call returning None with parsing_error also None, and a type mismatch between steps producing a stringified list. Code you write yourself has none of those, because it does nothing you did not write. Along with the abstraction to learn, the dependency cadence, traceback indirection and the absence of type checking, that is what the line count omits."
      },
      {
        stem: "Which outcome is the five-question test designed to prevent?",
        options: [
          "Adopting it for a task too small to need it",
          "Going raw, then rebuilding uniformity in-house",
          "Choosing a provider before requirements are known",
          "Over-engineering a prototype's first version"
        ],
        answer: 1,
        why: "Both columns are defensible outcomes — the SDK for a simple task, the framework for a composed one. The bad outcome is the drift between them: raw code, then failover, then streaming, then a per-step retry, each reasonable in isolation and collectively an in-house abstraction with no tests, no documentation and one person who understands it. The questions ask about the system you are going to build precisely to catch that early."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "When not to use a framework",
    questions: [
      {
        level: "core",
        q: "A reviewer asks why you are adding 33 packages for three API calls. Answer them.",
        strong: "A strong answer is specific and forward-looking, not a productivity claim.",
        answer: [
          {
            t: "p",
            text: "I would answer with which specific things we need, not with a general claim about productivity, because the general claim does not survive the second question."
          },
          {
            t: "p",
            text: "There are five that matter: a second provider for failover or cost, streaming to a user, concurrent model calls, a retry policy on an individual step, and a model or prompt that varies per customer or experiment. Each of those is cheap when every component satisfies one interface and expensive when they do not. So the answer is something like: we need failover for the compliance requirement, we stream to the UI, and the model varies per tenant. That is three, and it is a decision."
          },
          {
            t: "p",
            text: "If the honest count were zero or one, I would say so and write the SDK version. On a single prompt-model-parse task the two are about the same size — I compared them, six lines against five — and the raw version has one fewer concept in it, which matters because most of the team has not used LangChain."
          },
          {
            t: "p",
            text: "And I would bring the cost number rather than wait to be asked for it. langchain-core resolves to 33 packages in its install closure, langgraph to 38. That is not enormous and it is not nothing, and volunteering it is what makes the rest of the answer credible."
          }
        ]
      },
      {
        level: "advanced",
        q: "Make the strongest case against using LangChain.",
        strong: "A strong answer names inherited behaviour, not just dependency weight.",
        answer: [
          {
            t: "p",
            text: "The strongest case is not the dependency count, it is that you inherit behaviour you did not choose and will not discover until something is wrong."
          },
          {
            t: "p",
            text: "I can give three measured examples from the basics alone. JsonOutputParser uses a partial parser, so a response truncated by max_tokens is repaired rather than reported — a rating of eight-point-eight cut mid-decimal parses as eight, a different number, with no error. with_structured_output returns None when the model answers in prose instead of calling the tool, and include_raw reports parsing_error as None as well, so the diagnostic channel agrees nothing went wrong. And LCEL does not type-check between steps, so a list meeting a function that expects a string gets stringified into a Python repr and the chain completes successfully."
          },
          {
            t: "p",
            text: "None of those exist in forty lines of your own code, because forty lines of your own code does not do anything you did not write. That is a real argument and I would not wave it away."
          },
          {
            t: "p",
            text: "The rest of the case is the ordinary stuff: an abstraction the team has to learn before they can read a chain, a release cadence you now track, and a traceback that goes through a step inside a sequence rather than your own stack."
          },
          {
            t: "p",
            text: "Where I come out is that the mitigation is knowledge rather than avoidance — every one of those defaults is fine once you know it, and the failure mode of avoiding the framework is usually worse, which is rebuilding the uniformity in-house one requirement at a time with no tests and one owner. But I would not pretend the case against is weak, because it is not."
          }
        ]
      },
      {
        level: "core",
        q: "When is it genuinely a close call?",
        strong: "A strong answer identifies the single-requirement case and what to do.",
        answer: [
          {
            t: "p",
            text: "When exactly one of the five things is true. If you need streaming and nothing else, or one retry and nothing else, the framework is not obviously winning — implementing that one feature against your own call is maybe five to fifteen lines, and you avoid the dependency and the abstraction entirely."
          },
          {
            t: "p",
            text: "What I would actually do in that case is write the raw version plus the one feature, and set a tripwire: the moment a second requirement arrives, migrate rather than add. That is the specific point at which the in-house version starts becoming an abstraction, and it is much cheaper to move before you have written the second one than after."
          },
          {
            t: "p",
            text: "Where the call stops being close in the other direction is around the third requirement. By the time you have streaming, retries with backoff and a fallback provider, the raw version is roughly twice the size and most of what you have written is plumbing that already exists as methods."
          },
          {
            t: "p",
            text: "The thing I would push back on in either direction is deciding from the code you have today. The questions are about the system you are going to build, because the expensive mistake is not picking wrong once — it is drifting, where every individual addition is reasonable and the sum is an undocumented framework with one maintainer."
          }
        ]
      }
    ]
  }
});
