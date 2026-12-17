EC.receiveLesson({
  id: "12.6",
  lede: "`add_node` is a build-time call, so *“add a worker”* normally means editing the graph and redeploying. The registry pattern turns the worker **set** into data: one generic executor node plus a dict of worker specs, and adding `billing` to the dict then invoking the **same compiled graph** ran it. What that costs is the topology — 8.9's drawing now shows one node called `executor` whatever the registry contains, so the thing you would look at to understand the system tells you nothing about it. Which is 8.8's `Command` problem in a stronger form: there an annotation could recover the destinations, and here the worker set is **not in the code at all**.",
  objectives: [
    "Replace fixed worker nodes with a registry and a generic executor",
    "Add a worker at runtime with no recompile",
    "Say what the pattern costs and why it is worse than 8.8's case",
    "Make the registry read safe for in-flight runs",
    "Decide when the pattern is worth it"
  ],
  prerequisites: ["12.2", "8.9", "10.7"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "problem",
      text: "add_node is a build-time call",
      sub: "So the worker set is topology"
    },
    {
      kind: "flow",
      title: "The worker set stops being topology and becomes runtime state",
      caption: "`add_node` runs at build time, so *“add a worker”* normally means editing the graph and redeploying. One generic executor reading a dict of specs removes that — **and moves the worker set out of the code and into data, which is the entire point and also the entire cost.** Notice what the executor already does with an unknown or disabled name: it **degrades** and records why, rather than raising.",
      cols: 3,
      nodes: [
        {
          id: "a",
          label: "add_node is a build-time call",
          sub: "the worker set is topology",
          tone: "accent"
        },
        { id: "e", label: "One generic executor", sub: "it reads a spec and runs it", tone: "good" },
        { id: "d", label: "A dict of worker specs", sub: "prompt, flags, allowlisted tools", tone: "good" },
        {
          id: "r",
          label: "The worker set is now runtime state",
          sub: "data, not structure",
          tone: "violet"
        },
        {
          id: "u",
          label: "Unknown or disabled: it degrades",
          sub: "'executor: unavailable'",
          tone: "good"
        }
      ],
      edges: [["a", "e"], ["e", "d"], ["d", "r"], ["r", "u"]],
      t: "diagram",
      id: "dg-12_6-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "One generic executor, and a dict (executed)",
      code: `import operator
from typing import Annotated, TypedDict
from collections import Counter
from langgraph.graph import START, StateGraph
from fake import FakeChatModel

REGISTRY = {
    "docs": {"prompt": "You answer from the documentation.", "enabled": True},
    "account": {"prompt": "You answer about accounts.", "enabled": True},
}
model = FakeChatModel(
    [lambda m: f"[{m[0].content}]"] * 20
)  # answers with the prompt it was given

class S(TypedDict, total=False):
    worker: str
    results: Annotated[list[str], operator.add]

def executor(state):
    spec = REGISTRY.get(state["worker"])
    if spec is None or not spec["enabled"]:
        return {"results": [f"{state['worker']!r} is not available"]}
    return {
        "results": [
            model.invoke([("system", spec["prompt"]), ("human", "task")]).content
        ]
    }

app = StateGraph(S).add_node("executor", executor).add_edge(START, "executor").compile()
for w in ("docs", "account", "billing"):
    print(f"{w:8}", app.invoke({"worker": w})["results"][0])`,
      out: `docs     [You answer from the documentation.]
account  [You answer about accounts.]
billing  'billing' is not available`,
      caption: "The worker set is now runtime state rather than topology."
    },
    { t: "h2", n: "02", id: "runtime", text: "Adding one at runtime", sub: "No recompile" },
    {
      kind: "steps",
      title: "The registry turns the worker set into data",
      caption: "`add_node` is a build-time call, so *“add a worker”* normally means editing the graph and redeploying. One generic executor plus a dict of specs removes that — and the safety comes from what a row **cannot** say.",
      items: [
        {
          label: "one generic executor node",
          desc: "it reads a spec and runs it; the graph topology never changes",
          tone: "accent",
          code: "build time"
        },
        {
          label: "a dict of worker specs",
          desc: "a prompt, a tool list from an ALLOWLIST, and a few flags",
          tone: "good",
          code: "data"
        },
        {
          label: "nothing else may be expressed",
          desc: "no code, no new tool, no permission — or the registry grants capabilities without review",
          tone: "crit",
          code: "the limit"
        },
        {
          label: "enabled defaults to OFF",
          desc: "so adding a row and turning it on are two deliberate steps",
          tone: "good",
          code: "safety"
        }
      ],
      t: "diagram",
      id: "dg-12_6-02-0"
    },
    {
      t: "code",
      lang: "python",
      title: "The same compiled graph, one entry more (executed)",
      code: `REGISTRY["billing"] = {"prompt": "You answer billing questions.", "enabled": True}
print(app.invoke({"worker": "billing"})["results"][0])`,
      out: "[You answer billing questions.]",
      caption: "The graph never changed."
    },
    {
      t: "p",
      text: "The worker is a row of data the executor reads, so a new one needs no `add_node`, no `compile()` and no deploy — which is the entire point and also the entire cost."
    },
    {
      t: "h2",
      n: "03",
      id: "cost",
      text: "What this costs",
      sub: "The topology stops describing the system"
    },
    {
      kind: "flow",
      title: "One node in the drawing, whatever the registry contains",
      caption: "**This is worse than 8.8's `Command` problem: that hid the destinations inside node bodies, and an annotation could recover them for the renderer. Here the worker set is not in the code at all, so there is nothing to annotate** — the set is a runtime value. Which forces a deliberate replacement: **the registry has to become the documentation**, through a listing endpoint or by living in version control. Otherwise the only way to know what the system can do is to read a database.",
      cols: 3,
      nodes: [
        { id: "g", label: "draw_ascii() shows one node", sub: "three workers, one box", tone: "warn" },
        {
          id: "c",
          label: "8.8 hid destinations in node bodies",
          sub: "an annotation recovered them",
          tone: "accent"
        },
        {
          id: "n",
          label: "Here there is nothing to annotate",
          sub: "the set is a runtime value",
          tone: "crit"
        },
        {
          id: "l",
          label: "So: a listing endpoint",
          sub: "or the registry in version control",
          tone: "good"
        },
        {
          id: "d",
          label: "Or else: read a database to find out",
          sub: "what the system can do",
          tone: "crit"
        }
      ],
      edges: [["g", "c"], ["c", "n"], ["n", "l"], ["n", "d"]],
      t: "diagram",
      id: "dg-12_6-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "The drawing, whatever the registry contains (executed)",
      code: "print(\"nodes:\", list(app.get_graph().nodes), \"- workers:\", list(REGISTRY))",
      out: "nodes: ['__start__', 'executor', '__end__'] - workers: ['docs', 'account', 'billing']",
      caption: "One node, three workers."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Worse than 8.8's Command problem",
      body: [
        {
          t: "p",
          text: "8.8 hid the **destinations** inside node bodies, and an annotation could recover them for the renderer. Here the worker set is not in the code at all — there is nothing to annotate, because the set is a runtime value."
        },
        {
          t: "p",
          text: "So the registry has to **become** the documentation: a listing endpoint, or the registry itself in version control. Without one of those, the only way to know what the system can do is to read a database."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "inflight",
      text: "In-flight run safety",
      sub: "The read has to be atomic per run"
    },
    {
      kind: "trace",
      title: "One run must see one worker set",
      caption: "**A run that started before a worker was disabled may route to it afterwards, so the registry read has to be atomic per run — a snapshot carried in state or context (10.7), or a pinned registry version.** Read per node execution, a single run can see two worker sets, so **the trace records decisions made against configurations that never coexisted, and no amount of logging recovers which was in force when** — 10.9's version-pinning argument exactly.",
      left: "read strategy",
      codeW: 190,
      vars: ["worker sets one run can see", "trace interpretable?"],
      steps: [
        { code: "per node execution", state: ["2 or more", "no"], tone: "crit", note: "never coexisted" },
        { code: "snapshot at run start", state: ["1", "yes"], changed: [0, 1], tone: "good" },
        { code: "or pin a registry version", state: ["1", "yes"], tone: "good" },
        {
          code: "the kill switch, mid-flight",
          state: ["'account' unavailable", "degraded, not raised"],
          changed: [0, 1],
          tone: "violet",
          note: "one bad worker is not an outage"
        }
      ],
      t: "diagram",
      id: "dg-12_6-04-3"
    },
    {
      t: "p",
      text: "A run that started before a worker was disabled may route to it afterwards. So the registry read must be atomic **per run**, not per node execution:"
    },
    {
      t: "ul",
      items: [
        "read the registry once at the start of the run and carry the snapshot in the state (or the context, 10.7)",
        "or **version** the registry and pin a run to a version"
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "Reading it per node execution makes a trace uninterpretable",
      body: [
        {
          t: "p",
          text: "A single run can then see two different worker sets, so the trace records decisions made against configurations that never coexisted — and no amount of logging recovers which was in force when."
        },
        {
          t: "p",
          text: "Which is the same argument as pinning a dependency version (10.9): a thing that can change under you mid-operation turns a reproducible failure into an unreproducible one."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "The kill switch (executed)",
      code: `REGISTRY["account"]["enabled"] = False
print(app.invoke({"worker": "account"})["results"][0])
REGISTRY["account"]["enabled"] = True`,
      out: "'account' is not available",
      caption: "The executor **degraded** rather than raising."
    },
    {
      t: "p",
      text: "Which is the right default for a kill switch: the point is to stop a worker without failing every run that wanted it. A kill switch that raises turns one bad worker into a total outage."
    },
    { t: "h2", n: "05", id: "canary", text: "Canarying", sub: "A data change" },
    {
      kind: "flow",
      title: "A canary is a row, and a row is not a measurement",
      caption: "Genuinely easier than the compiled version, **where two variants of a worker means two nodes and a conditional edge weighted by a random number.** The caution is that **a canary needs per-variant measurement to mean anything, so the trace has to record which variant ran** — the same point as 10.5's *record which exit fired*. A 5% canary whose results are pooled with the other 95% has shipped a variant and measured nothing.",
      cols: 3,
      nodes: [
        { id: "r", label: "A variant is a row with traffic: 0.05", sub: "a data change", tone: "good" },
        {
          id: "c",
          label: "Compiled: two nodes and a weighted edge",
          sub: "a deploy, per variant",
          tone: "warn"
        },
        {
          id: "m",
          label: "But a row is not a measurement",
          sub: "10.5's 'record which exit fired'",
          tone: "crit"
        },
        {
          id: "t",
          label: "So the trace records which variant ran",
          sub: "per-variant, or nothing",
          tone: "good"
        },
        {
          id: "p",
          label: "Pooled results = shipped, not measured",
          sub: "the 5% disappears into the 95%",
          tone: "crit"
        }
      ],
      edges: [["r", "c"], ["r", "m"], ["m", "t"], ["m", "p"]],
      t: "diagram",
      id: "dg-12_6-05-4"
    },
    {
      t: "code",
      lang: "python",
      title: "A variant is a row (executed)",
      code: `import hashlib

VARIANTS = {"docs": [("docs", 0.95), ("docs_v2", 0.05)]}

def pick(worker, user):  # the same user always gets the same variant
    x = (
        int(hashlib.sha256(f"{worker}:{user}".encode()).hexdigest(), 16)
        % 10_000
        / 10_000
    )
    for name, share in VARIANTS.get(worker, [(worker, 1)]):
        if x < share:
            return name
        x -= share

counts = Counter(pick("docs", f"user-{i}") for i in range(10_000))
print(
    {k: f"{v / 10_000:.1%}" for k, v in counts.items()},
    "| stable per user:",
    len({pick("docs", "ann") for _ in range(20)}) == 1,
)`,
      out: "{'docs': '94.8%', 'docs_v2': '5.1%'} | stable per user: True",
      caption: "The routing decision reads the share. Use a hash of the user and not a random number, or a person gets another version with every message."
    },
    {
      t: "p",
      text: "Genuinely easier than the compiled-graph version, where two variants of a worker means two nodes and a conditional edge weighted by a random number. The caution is that a canary needs **per-variant measurement** to mean anything, so the trace has to record which variant ran — the same point as 10.5's *record which exit fired*."
    },
    { t: "h2", n: "06", id: "when", text: "When to use it", sub: "And the test" },
    {
      kind: "flow",
      title: "The test is whether the workers differ in configuration or in structure",
      caption: "**Workers differing only in configuration — a prompt, a tool list — are rows one executor serves. Workers differing structurally make the executor grow a branch per worker, at which point you have reinvented the graph badly.** The frequency test is the other half: **if the worker set changes a few times a year, a deploy is cheaper than a registry, a listing endpoint and a version-pinning scheme** — all three of which this lesson showed you need.",
      cols: 3,
      nodes: [
        { id: "c", label: "Differ only in configuration", sub: "prompt, tool list -> rows", tone: "good" },
        {
          id: "o",
          label: "Added often, by people without deploys",
          sub: "the case it is built for",
          tone: "good"
        },
        { id: "s", label: "Differ structurally", sub: "a branch per worker", tone: "crit" },
        {
          id: "g",
          label: "You have reinvented the graph badly",
          sub: "with no drawing of it",
          tone: "crit"
        },
        { id: "f", label: "Changes a few times a year?", sub: "a deploy is cheaper", tone: "warn" }
      ],
      edges: [["c", "o"], ["s", "g"], ["g", "f"]],
      t: "diagram",
      id: "dg-12_6-06-5"
    },
    {
      t: "table",
      head: ["worth it when", "not worth it when"],
      rows: [
        [
          "workers are genuinely added often, by people who should not need a deploy",
          "the worker set changes a few times a year — a deploy is cheaper than a registry, a listing endpoint and a version-pinning scheme"
        ],
        [
          "workers differ only in **configuration** — a prompt, a tool list — so one executor serves all of them",
          "workers differ **structurally**, because then the executor grows a branch per worker and you have reinvented the graph badly"
        ]
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "The test: can one generic executor really run every worker?",
      body: [
        {
          t: "p",
          text: "If it needs an `if`-statement per worker, the registry is giving up the topology and **not** buying the flexibility — you have the opacity of a data-driven system and the rigidity of a coded one."
        },
        {
          t: "p",
          text: "That test also tells you when to stop: the first worker that needs special handling in the executor is the signal that this worker belongs as a real node, not a registry row."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Add a worker without recompiling",
      difficulty: "advanced",
      minutes: 34,
      body: [
        {
          t: "p",
          text: "Make the registry safe: changes are published as **versions**, a run keeps the version it started with, entries are checked, and there is a listing of what the system can do."
        }
      ],
      requirements: [
        "A run sees one version from start to end",
        "The log names the version",
        "An entry without an owner is refused",
        "A list of workers with their owners"
      ],
      hint: "Pass the snapshot as runtime context (10.7).",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a run sees one version of the registry, from its first step to its last
from dataclasses import dataclass
from types import MappingProxyType
from langgraph.graph import END
from langgraph.runtime import Runtime

class Registry:
    def __init__(self):
        self.versions = []

    def publish(self, workers):
        for name, w in workers.items():
            if not w.get("prompt") or "owner" not in w:
                raise ValueError(f"{name}: a worker needs a prompt and an owner")
        self.versions.append(
            MappingProxyType(dict(workers))
        )  # read-only: changes need a new version
        return len(self.versions)

    def snapshot(self):
        return len(self.versions), self.versions[-1]

@dataclass
class Ctx:
    version: int
    workers: MappingProxyType

class R(TypedDict, total=False):
    route: list[str]
    log: Annotated[list[str], operator.add]

reg = Registry()
reg.publish({"docs": {"prompt": "v1", "owner": "support"}})

def step(state, runtime: Runtime[Ctx]):
    name = state["route"][0]
    w = runtime.context.workers.get(name)
    if len(reg.versions) == 1:  # somebody publishes while this run is busy
        reg.publish(
            {
                "docs": {"prompt": "v2", "owner": "support"},
                "billing": {"prompt": "new", "owner": "finance"},
            }
        )
    return {
        "route": state["route"][1:],
        "log": [
            f"registry v{runtime.context.version}: {name} -> {w['prompt'] if w else 'not available'}"
        ],
    }

g = StateGraph(R, context_schema=Ctx).add_node("step", step).add_edge(START, "step")
g.add_conditional_edges("step", lambda s: "step" if s["route"] else END, ["step", END])
app = g.compile()
for _ in range(2):
    version, workers = reg.snapshot()
    print(
        app.invoke({"route": ["docs", "billing"]}, context=Ctx(version, workers))["log"]
    )
try:
    reg.publish({"x": {"prompt": "y"}})
except ValueError as e:
    print("refused:", e)
print("what can the system do?", {n: w["owner"] for n, w in reg.snapshot()[1].items()})`,
        out: `['registry v1: docs -> v1', 'registry v1: billing -> not available']
['registry v2: docs -> v2', 'registry v2: billing -> new']
refused: x: a worker needs a prompt and an owner
what can the system do? {'docs': 'support', 'billing': 'finance'}`,
        notes: [
          {
            t: "p",
            text: "The first run keeps version 1 although version 2 appeared in the middle of it. The log names the version, so the run can be explained later."
          },
          {
            t: "p",
            text: "The snapshot travels in the context, so it is not written into every checkpoint."
          },
          {
            t: "p",
            text: "A new worker must have an owner. That is the cheapest protection against forty workers that nobody knows."
          },
          {
            t: "p",
            text: "If the executor needs an `if` for a single worker, that worker should be a node."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the registry nobody could read",
      body: [
        {
          t: "p",
          text: "A team adopts the registry pattern so that product managers can add workers without a deploy. Eighteen months later there are forty workers, the registry lives in a production database, and no engineer can say what the system does without querying it. The graph diagram shows three nodes."
        },
        {
          t: "p",
          text: "The pattern worked exactly as intended and the documentation never caught up. The topology stopped describing the system on day one, and nothing replaced it — so the system's capabilities became a runtime fact rather than a reviewable artefact."
        },
        {
          t: "p",
          text: "Two things would have prevented it, and both are cheap at the start and expensive later. Keep the registry in version control as the source of truth and sync it to the database, so a change is a reviewable diff. And expose a listing endpoint, so “what can this system do” has an answer that is not a SQL query. The general rule is that a pattern which removes a reviewable artefact has to supply a replacement, and “we will document it” is not one."
        }
      ]
    }
  ],
  takeaways: [
    "**`add_node` is a build-time call**, so the worker set is normally topology.",
    "**The registry pattern turns it into data**: one generic executor plus a dict of specs.",
    "**Adding a worker to the dict ran it on the same compiled graph** — no deploy.",
    "**And the drawing shows one node whatever the registry contains.**",
    "**Worse than 8.8's `Command` problem** — there an annotation could recover the destinations.",
    "**Here the worker set is not in the code at all**, so there is nothing to annotate.",
    "**So the registry must become the documentation** — a listing endpoint or version control.",
    "**The registry read must be atomic per run**: snapshot it, or pin a version.",
    "**Otherwise one run sees two worker sets** and the trace is uninterpretable.",
    "**Which is 10.9's version-pinning argument** — a thing that changes mid-operation destroys reproducibility.",
    "**A kill switch should degrade rather than raise**, or one bad worker is a total outage.",
    "**A canary becomes a data change**, and needs per-variant measurement to mean anything.",
    "**Worth it when workers are added often and differ only in configuration.**",
    "**Not worth it for a few changes a year** — a deploy is cheaper than the whole scheme.",
    "**The test: if the executor needs an `if` per worker, you have the opacity and the rigidity.**"
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "What does the registry pattern cost?",
        options: [
          "Extra latency from each registry lookup",
          "The drawn topology stops describing the system",
          "The ability to use checkpointers at all",
          "Type safety on the worker inputs"
        ],
        answer: 1,
        why: "The graph diagram is the fastest way into an unfamiliar system, and after this change it conveys nothing about which workers exist. It is worse than hiding Command destinations in node bodies, because there an annotation can restore the drawing — here the worker set is a runtime value, so there is nothing in the code to annotate. The registry must become the documentation."
      },
      {
        stem: "Why must the registry be read atomically per run?",
        options: [
          "Dictionary reads are not thread-safe",
          "One run could otherwise see two worker sets",
          "The checkpointer serialises the registry",
          "Workers cache their specs after first use"
        ],
        answer: 1,
        why: "A run that begins before a worker is disabled may route to it afterwards, and a per-execution read means different nodes in the same run observe different configurations. That makes a failure unreproducible, since no single registry state explains the trace. Snapshotting into the state or pinning a version fixes it — the same reasoning as pinning a dependency version."
      },
      {
        stem: "A kill switch disables a worker mid-flight. Should the executor raise?",
        options: [
          "Yes, so the caller learns the worker is gone",
          "No; it should degrade, not cause an outage",
          "Yes, so the retry policy can take over",
          "Only if no other worker can serve it"
        ],
        answer: 1,
        why: "The purpose of a kill switch is to stop one worker without failing every request that wanted it. Raising propagates the failure to the whole run, which converts a targeted mitigation into an outage — the opposite of what the switch was flipped for. Degrading lets the run continue, report the unavailability, and route elsewhere if it can."
      },
      {
        stem: "What is the test for whether the registry pattern is worth it?",
        options: [
          "Whether more than ten workers exist",
          "Whether one executor truly runs every worker",
          "Whether the team deploys more than weekly",
          "Whether different teams own the workers"
        ],
        answer: 1,
        why: "The pattern pays off when workers differ only in configuration — a prompt, a tool list — so one executor serves all of them. The moment a worker needs special handling in the executor, you have given up the inspectable topology and reintroduced per-worker code, which is the worst of both. That first special case is the signal the worker belongs as a real node."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Adding an agent after deployment",
    questions: [
      {
        level: "core",
        q: "How would you add a worker to a deployed multi-agent system without a redeploy?",
        strong: "A strong answer describes the registry and names its cost.",
        answer: [
          {
            t: "p",
            text: "A registry and a generic executor. One node that reads a dict of worker specs — a prompt, a tool list, an enabled flag — and runs whichever one the routing decision named. Adding a worker is then adding a row, and I verified that against the same compiled graph: no add_node, no compile, no deploy."
          },
          {
            t: "p",
            text: "What it costs is the topology. The drawn graph shows one node called executor whatever the registry contains, so the artefact you would read to understand the system tells you nothing about it."
          },
          {
            t: "p",
            text: "That is worse than hiding routing inside Command returns, because there an annotation restores the drawing. Here the worker set is a runtime value, so there is nothing in the code to annotate."
          },
          {
            t: "p",
            text: "So the registry has to become the documentation — kept in version control as the source of truth, with a listing endpoint so 'what can this system do' is answerable without a database query. A pattern that removes a reviewable artefact has to supply a replacement."
          }
        ]
      },
      {
        level: "advanced",
        q: "What are the operational hazards of a runtime worker registry?",
        strong: "A strong answer names the atomic read and the kill-switch behaviour.",
        answer: [
          { t: "p", text: "Three, and the first is the one that destroys debuggability." },
          {
            t: "p",
            text: "The registry read has to be atomic per run. If each node execution reads it fresh, a single run can observe two different worker sets — so the trace records decisions made against configurations that never coexisted, and no amount of logging recovers which was in force when. I would snapshot the registry into the state at the start of the run, or version it and pin the run to a version. Same argument as pinning a dependency."
          },
          {
            t: "p",
            text: "Second, the kill switch has to degrade rather than raise. The point of disabling a worker is to stop that worker, not to fail every request that wanted it — so an executor that raises on a disabled worker turns a targeted mitigation into an outage."
          },
          {
            t: "p",
            text: "Third, canarying is easy to add and easy to make meaningless. A variant is just another registry row with a traffic weight, which is genuinely simpler than two nodes and a weighted conditional edge — but it needs the trace to record which variant ran, or there is nothing to compare."
          },
          {
            t: "p",
            text: "And the test I would apply before adopting any of it: can one executor really run every worker? If it needs a branch per worker, I have given up the inspectable topology and kept the per-worker code, which is the worst of both."
          }
        ]
      },
      {
        level: "core",
        q: "How would you let non-engineers add agents safely?",
        strong: "A strong answer constrains what a registry row can express.",
        answer: [
          {
            t: "p",
            text: "By making the registry row express as little as possible — because the safety comes from what a row cannot say, not from reviewing what it does say."
          },
          {
            t: "p",
            text: "So a worker spec would be a prompt, a tool list drawn from an allowlist, and a few flags. Not arbitrary code, not a new tool definition, and not a permission — the tools a worker may use have to be chosen from a set an engineer approved, or the registry becomes a way to grant capabilities without review."
          },
          {
            t: "p",
            text: "That constraint is also what keeps the generic executor generic. The moment a row needs something the executor cannot express, the honest answer is that this worker is a real node and belongs in the graph."
          },
          {
            t: "p",
            text: "Operationally: the registry in version control as the source of truth so a change is a reviewable diff, a listing endpoint so the system's capabilities are answerable without a database query, a snapshot read per run so a trace is interpretable, and a kill switch that degrades rather than raises."
          },
          {
            t: "p",
            text: "And an enabled-by-default-off flag, so adding a row and turning it on are two steps. That makes the risky action the small, deliberate one rather than a side effect of creating the record."
          }
        ]
      }
    ]
  }
});
