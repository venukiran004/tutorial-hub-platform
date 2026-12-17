EC.receiveLesson({
  id: "11.2",
  lede: "A router is one classification and one branch — the cheapest pattern that is still letting the model decide something, and it keeps every property an agent gives up. The ceiling is set by one failure: the model returned a category not in the path map and the graph raised **`KeyError: 'nonsense'`**. That is 8.7's missing-map-entry failure now reachable from **model output** rather than from a coding mistake, which is worse — the set of strings a model can emit is not enumerable. So a router over model output needs a **default branch, always**, and the validation belongs in the router rather than in the prompt: asking the model to return one of three words is 4.7's request, and checking membership is the guarantee.",
  objectives: [
    "Build a router over a model's classification",
    "Show the failure when the model returns an unmapped category",
    "Add a default branch and explain where validation belongs",
    "Use structured output to constrain the classification",
    "State what a router cannot do and what that buys"
  ],
  prerequisites: ["11.1", "8.7"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "router",
      text: "One classification, one branch",
      sub: "One model call per request"
    },
    {
      kind: "tree",
      title: "The cheapest pattern that still lets the model decide",
      caption: "One classification and one branch — and it keeps every property an agent gives up: a fixed call count, a readable path, a testable decision. The ceiling is **one** failure, and it is the one you must design for.",
      root: {
        label: "classify once",
        sub: "a Literal over known labels",
        tone: "accent",
        children: [
          { label: "billing", sub: "a specialist prompt", tone: "good", edge: "matched" },
          { label: "technical", sub: "a specialist prompt", tone: "good", edge: "matched" },
          {
            label: "default",
            sub: "the model returned something unmapped",
            tone: "crit",
            edge: "MUST exist"
          }
        ]
      },
      t: "diagram",
      id: "dg-11_2-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "Three requests (executed)",
      code: `from typing import Literal, TypedDict
from pydantic import BaseModel, ValidationError
from langgraph.graph import START, StateGraph
from fake import FakeChatModel, ask, call

CATS = ["billing", "technical", "account"]

class S(TypedDict, total=False):
    text: str
    category: str
    answer: str

def build(model, route, extra=()):
    g = StateGraph(S)
    g.add_node(
        "classify",
        lambda s: {
            "category": model.invoke(
                f"Answer with one of {CATS}: {s['text']}"
            ).content.strip()
        },
    )
    for c in [*CATS, *extra]:
        g.add_node(c, lambda s, c=c: {"answer": f"{c} handled {s['category']!r}"})
    g.add_edge(START, "classify")
    g.add_conditional_edges("classify", route, {c: c for c in [*CATS, *extra]})
    return g.compile()

def trusting(state):
    return state["category"]

for text, reply in (
    ("I want a refund", "billing"),
    ("the API returns 500", "technical"),
):
    print(
        f"{text!r:24}",
        build(FakeChatModel([reply]), trusting).invoke({"text": text})["answer"],
    )`,
      out: `'I want a refund'        billing handled 'billing'
'the API returns 500'    technical handled 'technical'`,
      caption: "The branch did no model work, so the cost is one classification plus the handler."
    },
    {
      t: "h2",
      n: "02",
      id: "ceiling",
      text: "The classification failure",
      sub: "And it defines the ceiling"
    },
    {
      kind: "trace",
      title: "No amount of care in the router's code closes this",
      caption: "8.7's version was a router whose **own code** could return an unmapped key, fixable by enumerating the outcomes with an `Enum` and building the map from them. **Here the value comes from a model, and the set of strings a model can emit is not enumerable** — each row below is a different unmapped key, and a refusal is a fifth. Which is why the ceiling of the pattern is set by this one failure.",
      left: "what the model returned",
      codeW: 190,
      vars: ["the route lookup"],
      steps: [
        { code: "'billing'", state: ["matched"], tone: "good" },
        { code: "'Billing'", state: ["KeyError"], changed: [0], tone: "crit" },
        { code: "'billing.'", state: ["KeyError"], tone: "crit" },
        { code: "'I think billing'", state: ["KeyError"], tone: "crit" },
        { code: "a refusal", state: ["KeyError"], tone: "crit", note: "not enumerable" }
      ],
      t: "diagram",
      id: "dg-11_2-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "What models really answer (executed)",
      code: `replies = ["Billing", "billing.", "I think it is billing", "nonsense"]
for r in replies:
    try:
        print(
            f"{r!r:24}",
            build(FakeChatModel([r]), trusting).invoke({"text": "x"})["answer"],
        )
    except KeyError as e:
        print(f"{r!r:24} KeyError {e}")`,
      out: `'Billing'                KeyError 'Billing'
'billing.'               KeyError 'billing.'
'I think it is billing'  KeyError 'I think it is billing'
'nonsense'               KeyError 'nonsense'`,
      caption: "8.7's failure, reached from model output."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Which is worse than the coding-mistake version",
      body: [
        {
          t: "p",
          text: "8.7's version was a router whose own code could return an unmapped key — fixable by enumerating the outcomes with an `Enum` and building the map from it. Here the value comes from a **model**, and the set of strings a model can emit is not enumerable."
        },
        {
          t: "p",
          text: "So no amount of care in the router's code closes it. The model can return `\"Billing\"`, `\"billing.\"`, `\"I think billing\"`, or a refusal — and each of those is a different unmapped key."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "So: a default branch, always (executed)",
      code: `def safe(state):
    c = state["category"].lower().strip(" .")  # forgive the form, not the content
    return c if c in CATS else "fallback"

for r in replies:
    print(
        f"{r!r:24}",
        build(FakeChatModel([r]), safe, ["fallback"]).invoke({"text": "x"})["answer"],
    )`,
      out: `'Billing'                billing handled 'Billing'
'billing.'               billing handled 'billing.'
'I think it is billing'  fallback handled 'I think it is billing'
'nonsense'               fallback handled 'nonsense'`,
      caption: "Membership checked in the router."
    },
    {
      t: "trace",
      kind: "state",
      title: "The same router with four replies",
      caption: "Choose what the model answers.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 134, label: "START" },
          { id: "classify", x: 228, y: 134, label: "classify" },
          { id: "billing", x: 412, y: 54, label: "billing" },
          { id: "technical", x: 412, y: 107, label: "technical" },
          { id: "account", x: 412, y: 161, label: "account" },
          { id: "fallback", x: 412, y: 214, label: "fallback" },
          { id: "__end__", x: 595, y: 134, label: "END" }
        ],
        edges: [
          ["__start__", "classify", "", false],
          ["classify", "account", "", true],
          ["classify", "billing", "", true],
          ["classify", "fallback", "", true],
          ["classify", "technical", "", true],
          ["account", "__end__", "", false],
          ["billing", "__end__", "", false],
          ["fallback", "__end__", "", false],
          ["technical", "__end__", "", false]
        ],
        width: 640,
        height: 268
      },
      runs: [
        {
          label: "billing",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["text", null, "refund please", true]],
              next: ["classify"],
              note: ""
            },
            {
              label: "classify",
              active: ["classify"],
              done: [],
              ups: [["classify", "{category: billing}"]],
              rows: [["text", "refund please", "refund please", false], ["category", null, "billing", true]],
              next: ["billing"],
              note: "The model wrote `billing`. It is in the list, so the branch is taken."
            },
            {
              label: "billing",
              active: ["billing"],
              done: ["classify"],
              ups: [["billing", "{answer: billing handled 'billing'}"]],
              rows: [
                ["text", "refund please", "refund please", false],
                ["category", "billing", "billing", false],
                ["answer", null, "billing handled 'billing'", true]
              ],
              next: ["__end__"],
              note: ""
            }
          ]
        },
        {
          label: "technical",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["text", null, "refund please", true]],
              next: ["classify"],
              note: ""
            },
            {
              label: "classify",
              active: ["classify"],
              done: [],
              ups: [["classify", "{category: technical}"]],
              rows: [["text", "refund please", "refund please", false], ["category", null, "technical", true]],
              next: ["technical"],
              note: "The model wrote `technical`. It is in the list, so the branch is taken."
            },
            {
              label: "technical",
              active: ["technical"],
              done: ["classify"],
              ups: [["technical", "{answer: technical handled 'technical'}"]],
              rows: [
                ["text", "refund please", "refund please", false],
                ["category", "technical", "technical", false],
                ["answer", null, "technical handled 'technical'", true]
              ],
              next: ["__end__"],
              note: ""
            }
          ]
        },
        {
          label: "I think it is billing",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["text", null, "refund please", true]],
              next: ["classify"],
              note: ""
            },
            {
              label: "classify",
              active: ["classify"],
              done: [],
              ups: [["classify", "{category: I think it is billing}"]],
              rows: [
                ["text", "refund please", "refund please", false],
                ["category", null, "I think it is billing", true]
              ],
              next: ["fallback"],
              note: "The model wrote `I think it is billing`. That is not one of the three words. The router sends it to `fallback`."
            },
            {
              label: "fallback",
              active: ["fallback"],
              done: ["classify"],
              ups: [["fallback", "{answer: fallback handled 'I think it is billing'}"]],
              rows: [
                ["text", "refund please", "refund please", false],
                ["category", "I think it is billing", "I think it is billing", false],
                ["answer", null, "fallback handled 'I think it is billing'", true]
              ],
              next: ["__end__"],
              note: ""
            }
          ]
        }
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "The validation belongs in the router, not the prompt",
      body: [
        {
          t: "p",
          text: "Asking the model nicely to return only one of three words is 4.7's **request**. Checking membership before routing is the **guarantee**."
        },
        {
          t: "p",
          text: "That distinction has appeared throughout the course — 5.5's metadata filter against a prompt instruction, 5.7's grounding instructions, 7.6's injection defences. The pattern is always the same: a constraint enforced by code is a property, and a constraint asked for in a prompt is a tendency."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "structured",
      text: "The better version",
      sub: "Do not parse free text at all"
    },
    {
      kind: "flow",
      title: "Structured output moves the failure to a better place, and does not remove it",
      caption: "Constraining the generation changes the failure from *“the model said something else”* to *“the provider rejected the generation”* — **loud, and at the boundary**, which is a far better failure than a `KeyError` three nodes later. **The default branch still earns its place**, because provider-level constraint is not available everywhere and 4.7's distinction holds: a schema is a request to the provider, not a guarantee from the model.",
      cols: 3,
      nodes: [
        { id: "p", label: "Constrain the generation", sub: "a Literal over known labels", tone: "good" },
        {
          id: "f",
          label: "'the provider rejected it'",
          sub: "not 'the model said something else'",
          tone: "good"
        },
        {
          id: "b",
          label: "Loud, and at the boundary",
          sub: "not a KeyError three nodes later",
          tone: "violet"
        },
        { id: "n", label: "Not available everywhere", sub: "so not a universal fix", tone: "warn" },
        {
          id: "d",
          label: "The default branch still earns its place",
          sub: "4.7: request, not guarantee",
          tone: "accent"
        }
      ],
      edges: [["p", "f"], ["f", "b"], ["b", "n"], ["n", "d"]],
      t: "diagram",
      id: "dg-11_2-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "A constrained classification (executed)",
      code: `class Classification(BaseModel):
    """The kind of support request."""

    category: Literal["billing", "technical", "account", "unclear"]

def classify(model, text):
    reply = model.bind_tools([Classification]).invoke(
        text
    )  # what with_structured_output does (1.5)
    return Classification.model_validate(reply.tool_calls[0]["args"]).category

print(
    classify(FakeChatModel([ask(call("Classification", category="billing"))]), "refund")
)
try:
    classify(FakeChatModel([ask(call("Classification", category="legal"))]), "sue you")
except ValidationError as e:
    print("ValidationError:", e.errors()[0]["msg"])`,
      out: `billing
ValidationError: Input should be 'billing', 'technical', 'account' or 'unclear'`,
      caption: "Give the model an honest way out: `unclear` is a category too. Without it every request that fits nowhere is pushed into a wrong one."
    },
    {
      t: "p",
      text: "This moves the failure from *“the model said something else”* to *“the provider rejected the generation”*, which is a much better failure: it is loud, and it is at the boundary. The default branch still earns its place, because provider-level constraint is not available everywhere and 4.7's guarantee-against-request distinction applies to providers too."
    },
    { t: "h2", n: "04", id: "cannot", text: "What a router cannot do", sub: "And what that is worth" },
    {
      kind: "flow",
      title: "Each thing it cannot do buys a property you can state",
      caption: "The limits are the features. **It cannot call two handlers, so the number of paths equals the number of categories. It cannot loop or revisit a decision, so the model-call count is 1. It cannot sequence several operations, so maximum latency is classification plus the slowest handler** — a number you can write in a design document. And *can it run away?* **No, structurally** — not “unlikely”, not “bounded by a limit”.",
      cols: 3,
      nodes: [
        { id: "h", label: "Cannot call two handlers", sub: "-> paths = categories", tone: "good" },
        { id: "l", label: "Cannot loop or revisit", sub: "-> model calls = 1", tone: "good" },
        {
          id: "s",
          label: "Cannot sequence operations",
          sub: "-> latency = classify + slowest",
          tone: "good"
        },
        {
          id: "w",
          label: "A number for a design document",
          sub: "all three are countable",
          tone: "violet"
        },
        { id: "r", label: "Can it run away? No, structurally", sub: "not 'unlikely'", tone: "teal" }
      ],
      edges: [["h", "w"], ["l", "w"], ["s", "w"], ["w", "r"]],
      t: "diagram",
      id: "dg-11_2-04-3"
    },
    {
      t: "table",
      head: ["cannot", "which buys"],
      rows: [
        ["call two handlers for one request", "paths = the number of categories"],
        ["loop, or revisit a decision after a result", "model calls = **1**"],
        ["decide the sequence of several operations", "max latency = classification + slowest handler"],
        ["", "**can it run away? no, structurally**"]
      ]
    },
    {
      t: "callout",
      kind: "good",
      title: "The cheapest pattern that still lets the model decide",
      body: [
        {
          t: "p",
          text: "Every limitation in the left column is the reason for a guarantee in the right. A router cannot loop, so it cannot run away — that is not a mitigation, it is the absence of the mechanism."
        },
        {
          t: "p",
          text: "Which is 9.3's rule in its most useful instance: use the least agentic pattern that works. A router gives the model a decision and keeps every property an agent gives up."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Build a router and break its classification",
      difficulty: "core",
      minutes: 28,
      body: [
        {
          t: "p",
          text: "Build a router that survives every answer of the model. Then simulate an upgrade to a chattier model, and make the system **notice** that more requests than usual land in the fallback."
        }
      ],
      requirements: [
        "An unknown category goes to the fallback",
        "Small differences in spelling are accepted",
        "The share of the fallback is measured, with a limit",
        "Every outcome is tested without a graph"
      ],
      hint: "Return the raw answer together with the target. You will want it in the log when the alarm goes off.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a router with a default branch, and a log that shows when the default is used too
# often
from collections import Counter

class Router:
    def __init__(self, model):
        self.model, self.counts = model, Counter()

    def route(self, text):
        raw = self.model.invoke(f"Answer with one of {CATS}: {text}").content
        c = raw.lower().strip(" .")
        target = c if c in CATS else "fallback"
        self.counts[target] += 1
        return target, raw

    def alarm(self, limit=0.2):
        share = self.counts["fallback"] / max(1, self.counts.total())
        return (
            f"ALARM: {share:.0%} of the requests use the fallback"
            if share > limit
            else f"ok, fallback {share:.0%}"
        )

old = Router(FakeChatModel(["billing", "technical", "Account", "billing", "nonsense"]))
new = Router(
    FakeChatModel(
        [
            "This appears to be a billing question.",
            "technical",
            "The category is account.",
            "billing",
            "billing",
        ]
    )
)
for name, r in (("old model", old), ("new model", new)):
    for i in range(5):
        r.route(f"request {i}")
    print(name, dict(r.counts), "-", r.alarm())

# every outcome, without a graph or a model call
assert {
    Router(FakeChatModel([x])).route("t")[0]
    for x in ("billing", "technical", "account", "?")
} == {*CATS, "fallback"}`,
        out: `old model {'billing': 2, 'technical': 1, 'account': 1, 'fallback': 1} - ok, fallback 20%
new model {'fallback': 2, 'technical': 1, 'billing': 2} - ALARM: 40% of the requests use the fallback`,
        notes: [
          {
            t: "p",
            text: "The check belongs in the router. A sentence in the prompt is a request, a check in code is a guarantee."
          },
          {
            t: "p",
            text: "The fallback turns an error into a handled case. The counter turns a silent drop in quality into an alarm."
          },
          {
            t: "p",
            text: "In a real system use structured output as well. The fallback stays, because the category can still be the wrong one."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the router that worked until the model was upgraded",
      body: [
        {
          t: "p",
          text: "A triage router has run for a year with three categories and no default branch. The team upgrades to a newer model with better benchmarks. Within hours, a fraction of requests fail with a `KeyError` — the new model sometimes answers *“This appears to be a billing question.”* instead of `billing`."
        },
        {
          t: "p",
          text: "Nothing in the router changed. The old model happened to comply with the prompt's instruction to answer with a single word, and compliance with a prompt instruction is a property of a model version, not of the system. The upgrade changed a tendency that the router was treating as a guarantee."
        },
        {
          t: "p",
          text: "Two fixes, and both are worth having. A default branch makes the failure a handled case rather than an exception. And constraining the output with a schema makes the model unable to produce prose in that field, which moves the enforcement from the prompt to the provider. The transferable point is that any system whose correctness depends on a model following a formatting instruction has an undeclared dependency on the model version — and model upgrades are exactly when it surfaces."
        }
      ]
    }
  ],
  takeaways: [
    "**A router is one classification and one branch** — one model call per request.",
    "**An unmapped category raised `KeyError`** — 8.7's failure, from model output.",
    "**Which is worse**, because the set of strings a model can emit is not enumerable.",
    "**So a router over model output needs a default branch, always.**",
    "**The validation belongs in the router, not the prompt.**",
    "**Asking for one of three words is a request; checking membership is a guarantee** (4.7).",
    "**Structured output constrains the generation** and moves the failure to the provider.",
    "**Which is a better failure** — loud, and at the boundary.",
    "**The default branch still earns its place**, since provider constraint is not universal.",
    "**A router cannot call two handlers, loop, or sequence operations.**",
    "**And each limitation buys a guarantee**: enumerable paths, one call, bounded latency.",
    "**It cannot run away — structurally**, which is the absence of the mechanism rather than a mitigation.",
    "**A system depending on a model following a formatting instruction depends on the model version.**"
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A router's model returns a category not in the path map. What happens, and why is it worse than the same bug from a hand-written router?",
        options: [
          "compile() rejects it, just as for code",
          "KeyError at runtime; model outputs are unbounded",
          "It routes to the first branch by default",
          "The conditional edge retries the classification"
        ],
        answer: 1,
        why: "A hand-written router's outcomes can be enumerated with an Enum and the path map built from it, making the gap impossible. A model can return 'Billing', 'billing.', a sentence, or a refusal — each a distinct unmapped key. So the only workable defence is a membership check with a default branch, applied to whatever the model produced."
      },
      {
        stem: "Where does the validation of a model's classification belong?",
        options: [
          "In the prompt, instructing the model to answer with one word",
          "In the router, checking membership before returning a destination",
          "In the state schema, as a Literal type",
          "In the handler, which can reject an unexpected category"
        ],
        answer: 1,
        why: "A prompt instruction is a request that a model may or may not honour, and compliance is a property of the model version rather than of the system. A membership check in the router is code that holds regardless. This is the same guarantee-against-request distinction as a metadata filter versus asking the model to ignore restricted documents."
      },
      {
        stem: "What does constraining the classification with a schema change?",
        options: [
          "It removes the need for a default branch",
          "Failure moves to a loud provider rejection",
          "It guarantees the category is semantically right",
          "It eliminates the classification model call"
        ],
        answer: 1,
        why: "A provider enforcing a Literal field cannot emit prose in it, so the failure mode changes character rather than disappearing. The default branch still earns its place because provider-level constraint is not available everywhere, and because a guarantee offered by a provider is still a guarantee you did not implement."
      },
      {
        stem: "A year-old router starts raising KeyError after a model upgrade. What is the underlying cause?",
        options: [
          "The new model's output schema changed",
          "Prompt compliance belonged to the old model",
          "The path map was corrupted during deployment",
          "The newer model is worse at classification"
        ],
        answer: 1,
        why: "Nothing in the router changed; a tendency the system had been treating as a guarantee stopped holding. Any system whose correctness depends on a model following a formatting instruction has an undeclared dependency on the model version, and an upgrade is exactly when that surfaces. A default branch plus a constrained output removes the dependency."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Router",
    questions: [
      {
        level: "core",
        q: "What is the failure mode of a router pattern?",
        strong: "A strong answer names the unmapped category and puts the fix in code.",
        answer: [
          {
            t: "p",
            text: "The model returning a category that is not in the path map, which raises at runtime on that request."
          },
          {
            t: "p",
            text: "What makes it harder than the same bug in a hand-written router is that the value comes from a model. If I write the router myself I can enumerate the outcomes with an Enum and build the path map from the same enumeration, so an unmapped value is impossible. A model can return 'Billing' with a capital, 'billing.' with a full stop, a whole sentence, or a refusal — and each is a distinct unmapped key."
          },
          {
            t: "p",
            text: "So the defence is a membership check with a default branch, in the router. Not in the prompt — asking the model to reply with one of three words is a request, and checking membership is a guarantee."
          },
          {
            t: "p",
            text: "The better version is to constrain the output with a schema so the field is a Literal. That moves the failure to the provider rejecting the generation, which is loud and at the boundary. I would still keep the default branch, because provider-level constraint is not available everywhere."
          }
        ]
      },
      {
        level: "advanced",
        q: "Why is a router worth preferring even when an agent would work?",
        strong: "A strong answer ties each limitation to a guarantee.",
        answer: [
          {
            t: "p",
            text: "Because every limitation of a router buys a guarantee, and those guarantees are the things an agent cannot give you back."
          },
          {
            t: "p",
            text: "It cannot loop, so it cannot run away — and that is not a mitigation I configured, it is the absence of the mechanism. It cannot call two handlers, so the number of execution paths equals the number of categories and I can enumerate them. The cost is one model call plus the handler, so I can state a latency budget before shipping."
          },
          {
            t: "p",
            text: "Compare that with an agent, where the step count is model output. I cannot bound the cost by reading the code, which is why frameworks ship a recursion limit at all — on the version I measured the default allowed over ten thousand supersteps, all of which execute."
          },
          {
            t: "p",
            text: "There is also an operational argument. A router's failures are localised: a category it handles badly is one branch to improve, and a category it does not recognise falls to a default I can inspect. An agent's failures are distributed across several interacting decisions."
          },
          {
            t: "p",
            text: "So I would only move up when the sequence of operations genuinely varies by request. If only the choice varies, a conditional edge expresses it exactly and keeps everything."
          }
        ]
      },
      {
        level: "core",
        q: "How would you choose the categories for a router?",
        strong: "A strong answer derives them from traffic and keeps the set small.",
        answer: [
          {
            t: "p",
            text: "From real traffic rather than from the org chart, and as few as possible — because every category is a branch to build, test and maintain, and a category the model confuses with another is worse than not having it."
          },
          {
            t: "p",
            text: "So I would take a few hundred real requests, cluster them by what the system would have to DO rather than by subject matter, and see how few buckets cover most of the volume. Two requests about billing that need different operations are two categories; two about different subjects that need the same lookup are one."
          },
          {
            t: "p",
            text: "Then I would check for confusability before committing. If two categories are hard for a person to separate from the request text alone, the model will not do better, and the cost of the confusion lands on whichever branch is more expensive to get wrong."
          },
          {
            t: "p",
            text: "A fallback category always, which is not a real category — it is the default branch that catches anything unmapped, since model output is not enumerable."
          },
          {
            t: "p",
            text: "And I would keep the categories as a single enum used both by the classifier's schema and to build the path map, so adding one cannot leave a branch missing."
          }
        ]
      }
    ]
  }
});
