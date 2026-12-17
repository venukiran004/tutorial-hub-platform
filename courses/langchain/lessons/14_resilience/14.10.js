EC.receiveLesson({
  id: "14.10",
  lede: "Twenty-two items in five sections, each with the **measurement** behind it rather than a rationale — because an item you can check is worth more than a principle you can agree with. Four of them take under an hour between them and each caught a real failure somewhere in this course: does retrieval filter **before** similarity; is the idempotency key in graph state, where it **cannot** work; what is the retry predicate, given the default retries an `AttributeError` and declines a `TimeoutError`; and apply your context strategy to one real conversation and **count the surviving facts**. The last is three lines of code and nobody runs it. And the zeroth item, which 11.1 and 12.1 reached from different directions: **does this need an agent at all** — because every item on the list is a cost of having chosen one.",
  objectives: [
    "Run a readiness checklist with the measurement behind each line",
    "Identify the four cheapest high-yield checks",
    "Say what the checklist deliberately omits and why",
    "Explain why a checklist catches what a test suite cannot",
    "State the question that comes before all of it"
  ],
  prerequisites: ["14.9", "14.1"],
  blocks: [
    { t: "h2", n: "01", id: "correct", text: "Correctness", sub: "Four items" },
    {
      kind: "layers",
      title: "Twenty-two items in five sections",
      caption: "Each carries the **measurement** behind it rather than a rationale, because an item you can check is worth more than a principle you can agree with. The side column is the cheapest check in each section.",
      items: [
        {
          label: "CORRECTNESS — 4 items",
          sub: "fallback branches, your own queries, fact survival, trajectory",
          tone: "accent",
          side: "count the facts"
        },
        {
          label: "SAFETY — 4 items",
          sub: "filter before similarity, scoped caches, gated effects, untrusted text",
          tone: "crit",
          side: "read the query"
        },
        {
          label: "RESILIENCE — 6 items",
          sub: "retry predicate, idempotency, ordering, k-of-N, labels, dead letters",
          tone: "warn",
          side: "the key"
        },
        {
          label: "COST — 4 items",
          sub: "cumulative pricing, a call budget, compression, coordination overhead",
          tone: "good",
          side: "prefixes"
        },
        {
          label: "OBSERVABILITY — 5 items",
          sub: "span attributes, tool arguments, distinct pairs, sampling, fallback rate",
          tone: "violet",
          side: "attempt number"
        }
      ],
      t: "diagram",
      id: "dg-14_10-01-0"
    },
    {
      t: "code",
      lang: "text",
      title: "With the measurement behind each",
      code: `[ ] every structured output has a fallback branch
      a Literal field is validated, but an unmapped value still
      needs a destination (12.2)
[ ] retrieval is evaluated on YOUR queries, not a benchmark
      6.4 measured 'I forgot my password' keeping zero tokens and
      BM25 still returning a confident top-3
[ ] the context strategy is checked for fact survival
      13.3 measured a sliding window destroying 5 of 5 facts at a
      healthy token count
[ ] agents are evaluated on trajectory as well as outcome
      a right answer from the wrong source scores 1.0 on every
      output metric (14.7)`,
      caption: "Each line names what would have caught it."
    },
    { t: "h2", n: "02", id: "safety", text: "Safety", sub: "Four items" },
    {
      kind: "flow",
      title: "Four items that are breaches rather than bugs",
      caption: "**All four fail silently and pass single-user testing**, which is what puts them in their own section. The measurements behind them: **filtering after similarity meant the restricted document displaced a public one (7.5); a cache keyed without its scope serves one user's results to another (14.9); `invoke(input, cfg)` starts a new run rather than resuming, so an effect behind an approval can re-fire (10.8); and the injected payload cost 0.0126 in similarity — inside ordinary variation (7.6).**",
      cols: 3,
      nodes: [
        {
          id: "f",
          label: "Filter on permission BEFORE similarity",
          sub: "7.5 - or a restricted doc displaces",
          tone: "crit"
        },
        {
          id: "c",
          label: "No cache keyed without its scope",
          sub: "14.9 - two users, one key",
          tone: "crit"
        },
        {
          id: "e",
          label: "Effects behind an interrupt or allowlist",
          sub: "10.8 - invoke(input) is a new run",
          tone: "crit"
        },
        {
          id: "t",
          label: "Retrieved text is not instructions",
          sub: "7.6 - 0.0126 similarity cost",
          tone: "crit"
        },
        { id: "s", label: "All four pass single-user testing", sub: "and fail silently", tone: "violet" }
      ],
      edges: [["f", "s"], ["c", "s"], ["e", "s"], ["t", "s"]],
      t: "diagram",
      id: "dg-14_10-02-1"
    },
    {
      t: "code",
      lang: "text",
      title: "The four that are breaches rather than bugs",
      code: `[ ] retrieval filters on permission BEFORE similarity
      7.5 -- filtering after meant the restricted document displaced
      a public one
[ ] no cache is keyed without its permission scope
      14.9 -- the same question from two users with different access
[ ] every tool with an effect is behind an interrupt or an allowlist
      and 10.8 measured that invoke(input, cfg) starts a NEW run
      rather than resuming
[ ] retrieved text is not treated as instructions
      7.6 -- the injected payload cost 0.0126 in similarity, inside
      ordinary variation`,
      caption: "All four fail silently and pass single-user testing."
    },
    { t: "h2", n: "03", id: "resilience", text: "Resilience", sub: "Six items" },
    {
      kind: "trace",
      title: "Six checks, six measurements",
      caption: "Each item is a check rather than a principle, **and each names the measurement that would have caught it.** Note the second: **a failed attempt's state writes are discarded, so an in-state idempotency key is always `None`** — which is why the check is not *“is there a key”* but *“where does it live”*. And the fifth is a one-line product decision: **the same text without the caveat is a wrong answer.**",
      left: "the check",
      codeW: 190,
      vars: ["the measurement behind it"],
      steps: [
        { code: "the retry predicate is written", state: ["14.2 - a DENY list by default"], tone: "good" },
        {
          code: "idempotency key outside graph state",
          state: ["14.3 - in state it is always None"],
          changed: [0],
          tone: "crit"
        },
        {
          code: "non-compensable steps last",
          state: ["14.4 - after them, not recoverable"],
          changed: [0],
          tone: "crit"
        },
        {
          code: "catch inside the node for partials",
          state: ["14.5 - one raise fails the superstep"],
          changed: [0],
          tone: "warn"
        },
        {
          code: "a degraded answer is LABELLED",
          state: ["14.5 - unlabelled is just wrong"],
          changed: [0],
          tone: "warn"
        },
        {
          code: "a dead letter path with an owner",
          state: ["14.6 - alert on AGE, not depth"],
          changed: [0],
          tone: "good"
        }
      ],
      t: "diagram",
      id: "dg-14_10-03-2"
    },
    {
      t: "code",
      lang: "text",
      title: "This module, as checks",
      code: `[ ] the retry predicate is written, not defaulted
      14.2 -- the default is a DENY list: AttributeError is retried,
      TimeoutError is not
[ ] every retried side effect has an idempotency key outside graph
    state
      14.3 -- a failed attempt's state writes are discarded, so an
      in-state key is always None
[ ] non-compensable steps are last in the plan
      14.4 -- a failure before them is recoverable and after them is
      not
[ ] partial results are produced by catching inside the node
      14.5 -- one exception in a parallel branch fails the whole
      superstep
[ ] a degraded answer is LABELLED as degraded
      14.5 -- the same text without the caveat is a wrong answer
[ ] there is a dead letter path with an owner
      14.6 -- alert on the AGE of the oldest entry, not the depth`,
      caption: "Six items, six measurements."
    },
    { t: "h2", n: "04", id: "cost", text: "Cost and observability", sub: "Nine items" },
    {
      kind: "compare",
      title: "Nine items, and every one of them a number you can go and look up",
      caption: "The cost column is about arithmetic nobody does: **40 turns sent 45,060 tokens against a 2,082-token final prompt**, and **the recursion limit defaults to 10007 supersteps**, which is not a budget. The observability column is about data quality before insight: **without the attempt number retries read as separate runs and corrupt p99, and distinct `(tool, args)` pairs against the total is the only signal for a loop that is succeeding.**",
      columns: [
        {
          title: "COST — 4 items",
          tone: "good",
          items: [
            "cost measured cumulatively per conversation (13.1)",
            "a call budget as well as a recursion limit",
            "tool results compressed before the history (13.5)",
            "the architecture's coordination overhead known (12.x)"
          ]
        },
        {
          title: "OBSERVABILITY — 5 items",
          tone: "violet",
          items: [
            "spans carry thread_id, checkpoint_id, node, attempt",
            "tool arguments are logged (the only duplicate signal)",
            "distinct (tool, args) pairs compared to the total",
            "the full prompt is sampled, not logged every span",
            "the fallback branch's firing rate is a metric"
          ]
        }
      ],
      t: "diagram",
      id: "dg-14_10-04-3"
    },
    {
      t: "code",
      lang: "text",
      title: "COST",
      code: `[ ] cost is measured cumulatively per conversation
      13.1 -- 40 turns sent 45,060 tokens against a 2,082-token
      final prompt
[ ] there is a call budget as well as a recursion limit
      the recursion limit defaults to 10007 supersteps
[ ] tool results are compressed before they enter the history
      13.5 -- 80 tokens to 21, saved on every subsequent turn
[ ] the coordination overhead of the architecture is known
      12.x -- a supervisor made 5 calls where one agent made 3`,
      caption: "Four cost items."
    },
    {
      t: "code",
      lang: "text",
      title: "OBSERVABILITY",
      code: `[ ] spans carry thread_id, checkpoint_id, node and attempt number
      14.8 -- without the attempt number, retries read as separate
      runs and corrupt p99
[ ] tool arguments are logged
      14.8 -- the only way to detect a duplicate call
[ ] distinct (tool, args) pairs per run are compared to the total
      14.8 -- the only signal for a loop that is succeeding
[ ] the full prompt is sampled, not logged on every span
      13.1 -- it grows quadratically and contains user input
[ ] the fallback branch's firing rate is a metric
      a default branch firing 8% of the time is 8% misrouting`,
      caption: "Five observability items. **22 in total.**"
    },
    {
      t: "h2",
      n: "05",
      id: "cheapest",
      text: "The four cheapest, highest-yield checks",
      sub: "Under an hour between them"
    },
    {
      kind: "steps",
      title: "Four checks, under an hour between them",
      caption: "**Three of the four are a single reading of existing code. The fourth is the one that requires writing anything, and it is the shortest thing in this module — and the only check that distinguishes a 68% token saving from a 68% information loss, because the token metric looks identical either way.**",
      items: [
        {
          label: "Does retrieval filter before or after similarity?",
          code: "7.5",
          desc: "One look at the query construction.",
          tone: "good"
        },
        {
          label: "Is there an idempotency key, and is it in state?",
          code: "14.3",
          desc: "If it is in graph state, it does not work.",
          tone: "good"
        },
        {
          label: "What is the retry predicate?",
          code: "14.2",
          desc: "If nobody wrote one, AttributeError is retried three times and TimeoutError is not retried at all.",
          tone: "good"
        },
        {
          label: "Count the facts that survive your context strategy",
          code: "13.3",
          desc: "List the facts in one real conversation, apply the strategy, count the survivors. Three lines, and nobody runs it.",
          tone: "violet"
        }
      ],
      t: "diagram",
      id: "dg-14_10-05-4"
    },
    {
      t: "ol",
      items: [
        "**Does retrieval filter before similarity, or after?** One look at the query construction (7.5).",
        "**Is there an idempotency key, and is it in graph state?** If it is in state, it does not work (14.3).",
        "**What is the retry predicate?** If nobody wrote one, `AttributeError` is being retried three times and `TimeoutError` is not being retried at all (14.2).",
        "**List the facts one real conversation contains, apply your context strategy, and count the survivors** (13.3)."
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "The fourth is three lines of code and nobody runs it",
      body: [
        {
          t: "p",
          text: "It is the only check that distinguishes a 68% token saving from a 68% information loss, and the token metric looks identical either way. Three of the four are a single reading of existing code; the fourth is the one that requires writing anything, and it is the shortest thing in this module."
        }
      ]
    },
    { t: "h2", n: "06", id: "omits", text: "What the list deliberately omits", sub: "And why" },
    {
      kind: "flow",
      title: "A checklist is the only instrument that catches a missing detector",
      caption: "No version pins, no deployment topology, no model choice — **those change faster than the failure modes do, and every item above survived the 1.x rewrite that moved `config_schema` to `context_schema` and relocated `default_retry_on`.** Every item has the form *“a mechanism exists for X”*, **because this course's findings are nearly all of the form “X fails silently and nothing tells you” — 14.1 counted five of nine surfaces as silent. A test suite verifies the behaviour you thought of; a checklist asks whether you thought of it.**",
      cols: 3,
      nodes: [
        {
          id: "o",
          label: "No pins, topology or model choice",
          sub: "they change faster than failures",
          tone: "accent"
        },
        {
          id: "s",
          label: "Every item survived the 1.x rewrite",
          sub: "config_schema -> context_schema",
          tone: "good"
        },
        {
          id: "f",
          label: "Each item: 'a mechanism exists for X'",
          sub: "because X fails silently",
          tone: "violet"
        },
        {
          id: "t",
          label: "A test verifies what you thought of",
          sub: "and cannot fail for an unwritten check",
          tone: "warn"
        },
        {
          id: "c",
          label: "A checklist asks whether you thought of it",
          sub: "the missing detector",
          tone: "violet"
        }
      ],
      edges: [["o", "s"], ["f", "t"], ["t", "c"]],
      t: "diagram",
      id: "dg-14_10-06-5"
    },
    {
      t: "p",
      text: "No framework version pins, no deployment topology, no model choice. Those change faster than the failure modes do — every item above survived the 1.x rewrite that moved `config_schema` to `context_schema` and relocated `default_retry_on` between modules."
    },
    {
      t: "callout",
      kind: "mental",
      title: "A test cannot fail for a check you never wrote",
      body: [
        {
          t: "p",
          text: "Every item is of the form *“a mechanism exists for X”*, because this course's findings are nearly all of the form *“X fails silently and nothing tells you”*. 14.1 counted **five of nine** surfaces as silent."
        },
        {
          t: "p",
          text: "And a checklist is the only instrument that catches a **missing detector**. A test suite verifies the behaviour you thought of; a checklist asks whether you thought of it."
        }
      ]
    },
    { t: "h2", n: "07", id: "zeroth", text: "The zeroth item", sub: "Before any of the rest" },
    {
      kind: "flow",
      title: "The zeroth item, and every other item is a cost of answering it yes",
      caption: "**11.1 and 12.1 reached the same answer from different directions: a chain is cheaper, faster and debuggable, and a multi-agent system costs coordination calls per unit of work. So the real first question is whether the control flow is genuinely data-dependent at runtime — and if the steps are known in advance, a chain does it with one model call and none of the five sections apply.** Which is not an argument against agents: **the list is long because the capability is genuinely powerful and genuinely expensive to operate.**",
      cols: 3,
      nodes: [
        { id: "q", label: "Does this need an agent?", sub: "the zeroth item", tone: "violet" },
        {
          id: "d",
          label: "Is the control flow data-dependent?",
          sub: "at runtime, genuinely",
          tone: "violet"
        },
        { id: "n", label: "No: a chain, one model call", sub: "none of the 22 items apply", tone: "good" },
        { id: "y", label: "Yes: all 22 are the price", sub: "not aspirational", tone: "warn" },
        {
          id: "e",
          label: "Each exists because something failed silently",
          sub: "measured, in this course",
          tone: "crit"
        }
      ],
      edges: [["q", "d"], ["d", "n"], ["d", "y"], ["y", "e"]],
      t: "diagram",
      id: "dg-14_10-07-6"
    },
    { t: "p", text: "*“Does this need an agent?”*" },
    {
      t: "p",
      text: "11.1 and 12.1 reached the same answer from different directions: a chain is cheaper, faster and debuggable, and a multi-agent system costs coordination calls per unit of work. So the real first question is whether the control flow is genuinely **data-dependent at runtime**. If the steps are known in advance, a chain does it with one model call and none of the five sections above apply."
    },
    {
      t: "callout",
      kind: "good",
      title: "Every item on this list is a cost of choosing an agent",
      body: [
        {
          t: "p",
          text: "Which is not an argument against agents — it is the argument for reaching for one only when the problem requires it. The list is long because the capability is genuinely powerful and genuinely expensive to operate."
        },
        {
          t: "p",
          text: "And if you do need one: the twenty-two items are not aspirational. Each of them exists because something measured in this course failed in a way that nothing reported."
        }
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "Treating the checklist as a launch formality",
      body: [
        {
          t: "p",
          text: "A checklist filled in once before launch records the system as it was then. Most items — retry predicates, idempotency keys, cache keys, filters — change as features are added, and a later change can quietly undo an item that was ticked."
        },
        {
          t: "p",
          text: "Turn each checkable item into a test or a monitor where possible, and revisit the list whenever a node, tool or cache is added."
        }
      ]
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Run the production checklist",
      difficulty: "core",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "Turn the checklist into a program. Find the items that can be checked on the compiled graph, the state schema and the tool list, and print each one with the names of the offenders. List the rest as work for a person."
        }
      ],
      requirements: [
        "At least five checks that read the real graph",
        "Each check names the offenders",
        "One check for tools with effects",
        "A list of items that stay with a person"
      ],
      hint: "`app.builder.nodes[name].retry_policy` and `State.__annotations__` contain most of it.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# the part of the checklist that a program can check: every item is a function that
# looks at the real graph
import operator
from typing import Annotated, TypedDict
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import START, StateGraph
from langgraph.types import RetryPolicy, default_retry_on

class S(TypedDict, total=False):
    question: str
    errors: Annotated[list[str], operator.add]
    sent_key: str  # an idempotency key in the state: a mistake (14.3)
    answer: str

TOOLS = {
    "get_order": {"effect": False},
    "refund": {"effect": True, "approval": True},
    "send_email": {"effect": True, "approval": False},
}
LIMITS = {"recursion_limit": 25, "max_model_calls": None}

g = StateGraph(S)
g.add_node("search", lambda s: {}, retry_policy=RetryPolicy(retry_on=ConnectionError))
g.add_node("answer", lambda s: {"answer": "x"}, retry_policy=RetryPolicy())
g.add_edge(START, "search")
g.add_edge("search", "answer")
app = g.compile(checkpointer=InMemorySaver())

def as_list(p):
    return [p] if isinstance(p, RetryPolicy) else list(p or [])

CHECKS = {
    "retry predicate is written": lambda: [
        n
        for n, node in app.builder.nodes.items()
        if any(r.retry_on is default_retry_on for r in as_list(node.retry_policy))
    ],
    "no idempotency key in state": lambda: [
        k for k in S.__annotations__ if k.endswith("_key")
    ],
    "effects need approval": lambda: [
        t for t, x in TOOLS.items() if x["effect"] and not x.get("approval")
    ],
    "there is a call budget": lambda: (
        [] if LIMITS["max_model_calls"] else ["max_model_calls"]
    ),
    "runs can be resumed": lambda: [] if app.checkpointer else ["no checkpointer"],
    "failures are values": lambda: (
        [] if "errors" in S.__annotations__ else ["no errors key"]
    ),
}

open_items = {}
for name, check in CHECKS.items():
    bad = check()
    open_items[name] = bad
    print(f"[{'x' if not bad else ' '}] {name:29} {', '.join(bad)}")
print(
    sum(map(bool, open_items.values())),
    "open. For a person to check: fact survival, evaluation set, owner of the dead letter queue, traces.",
)`,
        out: `[ ] retry predicate is written    answer
[ ] no idempotency key in state   sent_key
[ ] effects need approval         send_email
[ ] there is a call budget        max_model_calls
[x] runs can be resumed           
[x] failures are values           
4 open. For a person to check: fact survival, evaluation set, owner of the dead letter queue, traces.`,
        notes: [
          {
            t: "p",
            text: "Six items of the list can be read from the program. These belong in CI, because they can break with any change."
          },
          { t: "p", text: "Each check returns the **names** of the offenders. *Failed* alone helps nobody." },
          {
            t: "p",
            text: "The last line lists what a program cannot decide. These items need a date and a name."
          },
          { t: "p", text: "The checks read the compiled graph, not a document about it." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the review that took forty minutes",
      body: [
        {
          t: "p",
          text: "A team is two weeks from launching a support agent. They ask for a readiness review and expect a load test and a security audit."
        },
        {
          t: "p",
          text: "Four questions come first, because each one is a single reading of existing code and each has a known failure behind it. Does the retrieval query filter on permission before the similarity search or after — after means a restricted document can displace a public one. Is there an idempotency key on anything with an effect, and is it in graph state — if it is, it is always empty on retry and the effect repeats. Is the retry predicate written or defaulted — the default retries an AttributeError three times and declines a TimeoutError. And three lines: list the facts one real conversation contains, apply the context strategy, count the survivors."
        },
        {
          t: "p",
          text: "Three of those are reading, one is writing three lines, and together they cover a data-exposure bug, a duplicate-effect bug, a wasted-retry bug and a silent information-loss bug that no token metric would show. The load test is still worth doing, and it will tell them about the provider rate limit, which is the thing that saturates first. But the four checks are the ones that find defects already present rather than defects that appear under load."
        }
      ]
    }
  ],
  takeaways: [
    "**22 items in five sections**, each carrying its measurement rather than a rationale.",
    "**An item you can check beats a principle you can agree with.**",
    "**Four checks take under an hour** and each caught a real failure in this course.",
    "**Does retrieval filter before similarity?** One reading of the query construction (7.5).",
    "**Is the idempotency key in graph state?** If so it does not work (14.3).",
    "**What is the retry predicate?** The default retries AttributeError and declines TimeoutError (14.2).",
    "**Count the surviving facts after your context strategy** — three lines, and nobody runs it (13.3).",
    "**The list omits version pins, topology and model choice** — they change faster than failure modes.",
    "**Every item survived the 1.x rewrite**, which is the evidence for that choice.",
    "**Every item is ‘a mechanism exists for X’**, because the findings are ‘X fails silently’.",
    "**Five of nine failure surfaces are silent** (14.1).",
    "**A checklist is the only instrument that catches a missing detector.**",
    "**A test verifies what you thought of; a checklist asks whether you thought of it.**",
    "**And the zeroth item is ‘does this need an agent?’** — every item on the list is a cost of saying yes."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Why does each checklist item carry a measurement rather than a rationale?",
        options: [
          "Measurements are shorter to write down",
          "A checkable item beats an agreeable principle",
          "Rationales date faster than numbers do",
          "It makes the list auditable for compliance"
        ],
        answer: 1,
        why: "A rationale invites agreement and no action. 'The context strategy is checked for fact survival' paired with 'a sliding window destroyed 5 of 5 facts at a healthy token count' tells you both what to do and what happens if you do not — and makes it obvious the check is three lines of code rather than a design discussion."
      },
      {
        stem: "Of the four cheapest high-yield checks, how many require writing code?",
        options: [
          "All four, each under ten lines",
          "One: a three-line fact-survival check",
          "None; all are configuration reviews",
          "Two, and both involve retries"
        ],
        answer: 1,
        why: "Whether retrieval filters before similarity, whether an idempotency key sits in graph state, and what the retry predicate is are all answered by reading what is already there. Only counting which facts survive the context strategy requires writing anything, and it is the shortest piece of code in the module — and the one nobody runs."
      },
      {
        stem: "Why does the checklist omit framework version pins, deployment topology and model choice?",
        options: [
          "They belong on an infrastructure checklist",
          "They change faster than the failure modes",
          "The load test already covers them",
          "They cannot be expressed as checkable items"
        ],
        answer: 1,
        why: "The rewrite moved config_schema to context_schema and relocated default_retry_on between modules, and not one item on the list was invalidated. Items phrased as 'a mechanism exists for X' outlive the API that implements the mechanism, which is what makes a checklist worth maintaining at all."
      },
      {
        stem: "What can a checklist catch that a test suite cannot?",
        options: [
          "Intermittent failures under load",
          "A detector you never thought of",
          "Regressions in third-party code",
          "Cost increases over time"
        ],
        answer: 1,
        why: "Five of the nine failure surfaces are silent, so the work they need is detection written deliberately. An instrument that was never built does not fail a test — it is simply absent, and nothing in a passing suite indicates the gap. That asymmetry is why the findings in this course are phrased as checks rather than tests."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Production readiness",
    questions: [
      {
        level: "core",
        q: "You have an hour to review an agent before launch. What do you check?",
        strong: "A strong answer names four specific checks with their failures.",
        answer: [
          { t: "p", text: "Four things, and three of them are just reading the code that is already there." },
          {
            t: "p",
            text: "First, does the retrieval query filter on permission before the similarity search or after. After means a restricted document can displace a public one in the top-k, and I have measured that happening."
          },
          {
            t: "p",
            text: "Second, is there an idempotency key on anything with an effect, and where does it live. If it is in graph state it does not work — a failed attempt's state writes are discarded, so the key is None on every retry and the effect repeats."
          },
          {
            t: "p",
            text: "Third, what is the retry predicate. If nobody wrote one, the default is a deny list that retries an AttributeError three times and declines a TimeoutError, because TimeoutError subclasses OSError."
          },
          {
            t: "p",
            text: "Fourth, and the only one that needs code: list the facts one real conversation contains, apply the context strategy, and count the survivors. Three lines, and it is the only check that distinguishes a 68% token saving from a 68% information loss — the token metric looks identical either way."
          },
          {
            t: "p",
            text: "Those four cover a data-exposure bug, a duplicate-effect bug, a wasted-retry bug and a silent information-loss bug. A load test is still worth doing and will find the provider rate limit, but these find defects that are already present."
          }
        ]
      },
      {
        level: "advanced",
        q: "Why a checklist rather than a test suite?",
        strong: "A strong answer ties it to the silent failure surfaces.",
        answer: [
          {
            t: "p",
            text: "Because a test cannot fail for a check nobody wrote, and most agentic failure is silent."
          },
          {
            t: "p",
            text: "I counted the failure surfaces and five of nine produce a wrong answer rather than an error — the state boundary, a sub-agent, retrieval, the context strategy, and cost. For those, the work is a detector you build deliberately. And an instrument that was never built does not show up as a failing test; it is simply absent, and a green suite says nothing about it."
          },
          {
            t: "p",
            text: "So every item on my list is of the form 'a mechanism exists for X', because the findings are nearly all of the form 'X fails silently and nothing tells you'. A test suite verifies the behaviour I thought of. A checklist asks whether I thought of it."
          },
          {
            t: "p",
            text: "I would also keep version pins, deployment topology and model choice off it, because those change faster than the failure modes. Every item on mine survived the 1.x rewrite that moved config_schema to context_schema and relocated the default retry predicate between modules — which is the evidence that phrasing items as mechanisms rather than APIs is the right call."
          },
          {
            t: "p",
            text: "And I would put one question before all of it: does this need an agent. A chain is cheaper, faster and debuggable, and a multi-agent system spends coordination calls per unit of work. Every item on the list is a cost of having chosen an agent, so the list is also an argument for only reaching for one when the control flow is genuinely data-dependent at runtime."
          }
        ]
      },
      {
        level: "advanced",
        q: "Which single item would you add to this checklist if you could only have one?",
        strong: "A strong answer picks a detector for a silent surface and justifies it.",
        answer: [
          {
            t: "p",
            text: "The fact-survival check on the context strategy — list the facts a real conversation contains, apply the strategy, count the survivors."
          },
          {
            t: "p",
            text: "It wins on the ratio of cost to what it catches. It is three lines of code, it needs no labels, no gold answers and no model call, and it is the only check that distinguishes a 68% token saving from a 68% information loss. I measured a sliding window destroying all five identifying facts of a conversation while reporting a healthy token count, and nothing else in the stack would have told me."
          },
          {
            t: "p",
            text: "It also sits on the surface that is hardest to notice from the outside. The symptom is an assistant asking for the order number the user gave in their first message, which reads to a user as not listening and reads to a dashboard as a perfectly healthy run."
          },
          {
            t: "p",
            text: "If I could have a second, it would be whether retrieval filters on permission before or after the similarity search — because that one is a single reading of the query construction and the failure is a data exposure rather than a quality problem."
          },
          {
            t: "p",
            text: "But I would want to be honest that picking one is the wrong framing. Five of nine failure surfaces are silent, and each needs its own detector; there is no single instrument that covers them, which is precisely why the answer is a checklist rather than a metric. A test suite verifies what I thought of, and a checklist asks whether I thought of it."
          }
        ]
      }
    ]
  }
});
