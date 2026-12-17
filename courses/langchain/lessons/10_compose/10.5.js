EC.receiveLesson({
  id: "10.5",
  lede: "8.7 measured the thing most people expect to be a deadlock and found it is not: when a router skips one branch of a fan-in, the join **runs** with whatever was scheduled. So the hazards in a graph are not hangs — they are a loop with no exit, a loop that exits having achieved nothing, and a join running on partial input. The second is the one that gets missed: a refiner bounded at four attempts ran the **full budget producing identical output**, because a counter bounds iterations and notices nothing about progress. A cyclic graph wants **two** guards, and only one of the five guards in this lesson is something the framework provides.",
  objectives: [
    "Show the cost of a loop with no exit condition",
    "Put an iteration budget in the router",
    "Add a progress check and say what it catches that a budget does not",
    "Explain why a skipped fan-in branch is not a deadlock",
    "Collect the guards and say where each one lives"
  ],
  prerequisites: ["8.9", "8.7"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "noexit",
      text: "The loop with no exit",
      sub: "And every superstep ran the node"
    },
    {
      kind: "matrix",
      title: "The hazards are not hangs",
      caption: "8.7 measured the thing everyone expects to deadlock and found it does not: when a router skips one branch of a fan-in, the join **runs with whatever was scheduled** — and reads the unset key silently. So the real hazards are partial inputs and loops, not hangs.",
      cols: ["what you expect", "what happens"],
      rows: [
        "a router skips one branch",
        "a cycle with no exit",
        "a loop making progress",
        "a node that never returns"
      ],
      cells: [
        [{ text: "a deadlock", tone: "warn" }, { text: "the join runs on partial input", tone: "crit" }],
        [{ text: "a hang", tone: "warn" }, { text: "10007 supersteps, then raises", tone: "warn" }],
        [
          { text: "the recursion limit stops it", tone: "warn" },
          { text: "it never triggers — use a call budget", tone: "crit" }
        ],
        [{ text: "a hang", tone: "warn" }, { text: "a real hang — needs a timeout", tone: "crit" }]
      ],
      t: "diagram",
      id: "dg-10_5-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "An unconditional cycle, recursion_limit=20 (executed)",
      code: `import operator
from typing import Annotated, TypedDict
from langgraph.graph import END, START, StateGraph
from fake import FakeChatModel

class S(TypedDict, total=False):
    n: int
    draft: str
    previous: str
    score: int
    exit: str
    trace: Annotated[list[str], operator.add]

paid = []

def tick(state):
    paid.append(1)  # stands for a model call
    return {"n": state["n"] + 1, "trace": ["tick"]}

g = (
    StateGraph(S)
    .add_node("tick", tick)
    .add_edge(START, "tick")
    .add_edge("tick", "tick")
)
try:
    g.compile().invoke({"n": 0}, {"recursion_limit": 20})
except Exception as e:
    print(type(e).__name__, "after", len(paid), "calls")`,
      out: "GraphRecursionError after 20 calls",
      caption: "Every one of those steps would have been a paid call."
    },
    {
      t: "p",
      text: "8.9's point with the cost attached: every one of those supersteps ran the node body. At the measured default of 10007, with a node that calls a model, that is thousands of paid calls before anything stops it — and the 0.004 s here is only because this node is arithmetic."
    },
    {
      t: "h2",
      n: "02",
      id: "budget",
      text: "The budget belongs in the router",
      sub: "So the graph returns"
    },
    {
      kind: "flow",
      title: "Budget exhausted is a state you can route on",
      caption: "Counting in state and checking in the router gives the loop a bound **you own** — and that is 8.9's whole argument: **success and runaway become distinguishable, and \"budget exhausted\" is a state you can route on, record and return to the caller** rather than an exception that looks identical to an infinite loop. The `recursion_limit` raises the same error for a working graph that needed one more step and for a graph that will never stop.",
      cols: 3,
      nodes: [
        { id: "c", label: "A counter in state", sub: "incremented per iteration", tone: "accent" },
        { id: "r", label: "Checked in the router", sub: "where routing decisions live", tone: "violet" },
        { id: "s", label: "'Budget exhausted' is a state", sub: "routable, recordable", tone: "good" },
        { id: "d", label: "Distinguishable from success", sub: "and from a runaway", tone: "good" },
        {
          id: "l",
          label: "recursion_limit cannot tell them apart",
          sub: "the same error either way",
          tone: "crit"
        }
      ],
      edges: [["c", "r"], ["r", "s"], ["s", "d"], ["d", "l"]],
      t: "diagram",
      id: "dg-10_5-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "A counter and an exit condition (executed)",
      code: `g = StateGraph(S).add_node("tick", tick).add_edge(START, "tick")
g.add_conditional_edges(
    "tick", lambda state: END if state["n"] >= 3 else "tick", ["tick", END]
)
print(g.compile().invoke({"n": 0}))`,
      out: "{'n': 3, 'trace': ['tick', 'tick', 'tick']}",
      caption: "The graph now **returns** rather than raising."
    },
    {
      t: "p",
      text: "Which is 8.9's whole argument: success and runaway become distinguishable, and “budget exhausted” is a state you can route on, record and return to the caller rather than an exception that looks identical to an infinite loop."
    },
    { t: "h2", n: "03", id: "progress", text: "The progress guard", sub: "The one people miss" },
    {
      kind: "flow",
      title: "A counter bounds iterations; it does not notice a loop making no progress",
      caption: "The two guards catch different things. **A budget stops a loop that never exits. A progress check stops a loop that exits and achieves nothing** — iterating five times and producing the same value each time passes the budget and wastes all of it. Keeping the previous value **needs a state key, which is a legitimate use of state rather than the smell 8.8 warned about**: the comparison is genuinely a property of the run rather than something a node already knew.",
      cols: 3,
      nodes: [
        { id: "b", label: "A budget", sub: "bounds the iterations", tone: "good" },
        {
          id: "n",
          label: "Says nothing about progress",
          sub: "five identical iterations pass",
          tone: "crit"
        },
        { id: "p", label: "A progress check", sub: "compare to the previous value", tone: "good" },
        { id: "k", label: "Needs a state key", sub: "to hold the previous one", tone: "accent" },
        { id: "l", label: "A legitimate use of state", sub: "a property of the run", tone: "good" }
      ],
      edges: [["b", "n"], ["n", "p"], ["p", "k"], ["k", "l"]],
      t: "diagram",
      id: "dg-10_5-03-2"
    },
    {
      t: "p",
      text: "A counter bounds the **iterations**. It does not notice that the loop is making no progress."
    },
    {
      t: "code",
      lang: "python",
      title: "A refiner that never changes the draft, with two guards (executed)",
      code: `def loop(script, watch_progress):
    model = FakeChatModel(script)

    def refine(state):
        return {
            "previous": state["draft"],
            "draft": model.invoke("improve: " + state["draft"]).content,
            "n": state["n"] + 1,
        }

    def check(state):
        if watch_progress and state["draft"] == state["previous"]:
            return END
        return END if state["n"] >= 4 else "refine"

    g = StateGraph(S).add_node("refine", refine).add_edge(START, "refine")
    g.add_conditional_edges("refine", check, ["refine", END])
    return g.compile(), model

for watch in (False, True):
    app, model = loop(["same text"], watch)
    app.invoke({"n": 0, "draft": "same text"})
    print(f"progress check {watch!s:5} -> {len(model.seen)} model call(s)")`,
      out: `progress check False -> 4 model call(s)
progress check True  -> 1 model call(s)`,
      caption: "With the counter alone it ran the full budget producing identical output."
    },
    {
      t: "trace",
      kind: "state",
      title: "Three ways out of one loop",
      caption: "Choose how the model behaves. `previous` is what makes the progress check possible.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 55, label: "START" },
          { id: "refine", x: 320, y: 55, label: "refine" },
          { id: "__end__", x: 595, y: 55, label: "END" }
        ],
        edges: [
          ["__start__", "refine", "", false],
          ["refine", "__end__", "", true],
          ["refine", "refine", "", true]
        ],
        width: 640,
        height: 110
      },
      runs: [
        {
          label: "improves, then stalls",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["n", null, "0", true], ["draft", null, "v0", true], ["trace", null, "[]", true]],
              next: ["refine"],
              note: ""
            },
            {
              label: "refine",
              active: ["refine"],
              done: [],
              ups: [["refine", "{previous: v0, draft: v1, n: 1}"]],
              rows: [
                ["n", "0", "1", true],
                ["draft", "v0", "v1", true],
                ["trace", "[]", "[]", false],
                ["previous", null, "v0", true]
              ],
              next: ["refine"],
              note: ""
            },
            {
              label: "refine",
              active: ["refine"],
              done: ["refine"],
              ups: [["refine", "{previous: v1, draft: v2, n: 2}"]],
              rows: [
                ["n", "1", "2", true],
                ["draft", "v1", "v2", true],
                ["previous", "v0", "v1", true],
                ["trace", "[]", "[]", false]
              ],
              next: ["refine"],
              note: ""
            },
            {
              label: "refine",
              active: ["refine"],
              done: ["refine"],
              ups: [["refine", "{previous: v2, draft: v2, n: 3}"]],
              rows: [
                ["n", "2", "3", true],
                ["draft", "v2", "v2", false],
                ["previous", "v1", "v2", true],
                ["trace", "[]", "[]", false]
              ],
              next: ["__end__"],
              note: "`draft` equals `previous`: no progress. The router ends the loop one step before the budget."
            }
          ]
        },
        {
          label: "always a new text",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["n", null, "0", true], ["draft", null, "v0", true], ["trace", null, "[]", true]],
              next: ["refine"],
              note: ""
            },
            {
              label: "refine",
              active: ["refine"],
              done: [],
              ups: [["refine", "{previous: v0, draft: v1, n: 1}"]],
              rows: [
                ["n", "0", "1", true],
                ["draft", "v0", "v1", true],
                ["trace", "[]", "[]", false],
                ["previous", null, "v0", true]
              ],
              next: ["refine"],
              note: ""
            },
            {
              label: "refine",
              active: ["refine"],
              done: ["refine"],
              ups: [["refine", "{previous: v1, draft: v2, n: 2}"]],
              rows: [
                ["n", "1", "2", true],
                ["draft", "v1", "v2", true],
                ["previous", "v0", "v1", true],
                ["trace", "[]", "[]", false]
              ],
              next: ["refine"],
              note: ""
            },
            {
              label: "refine",
              active: ["refine"],
              done: ["refine"],
              ups: [["refine", "{previous: v2, draft: v3, n: 3}"]],
              rows: [
                ["n", "2", "3", true],
                ["draft", "v2", "v3", true],
                ["previous", "v1", "v2", true],
                ["trace", "[]", "[]", false]
              ],
              next: ["refine"],
              note: ""
            },
            {
              label: "refine",
              active: ["refine"],
              done: ["refine"],
              ups: [["refine", "{previous: v3, draft: v4, n: 4}"]],
              rows: [
                ["n", "3", "4", true],
                ["draft", "v3", "v4", true],
                ["previous", "v2", "v3", true],
                ["trace", "[]", "[]", false]
              ],
              next: ["__end__"],
              note: "Every draft was different, so only the budget of four stopped it. Different is not the same as better: a score would tell."
            }
          ]
        },
        {
          label: "never changes",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["n", null, "0", true], ["draft", null, "v0", true], ["trace", null, "[]", true]],
              next: ["refine"],
              note: ""
            },
            {
              label: "refine",
              active: ["refine"],
              done: [],
              ups: [["refine", "{previous: v0, draft: v0, n: 1}"]],
              rows: [
                ["n", "0", "1", true],
                ["draft", "v0", "v0", false],
                ["trace", "[]", "[]", false],
                ["previous", null, "v0", true]
              ],
              next: ["__end__"],
              note: "Nothing changed in the first round, and the loop is over after one call."
            }
          ]
        }
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "The counter did its job and wasted every attempt",
      body: [
        {
          t: "p",
          text: "So a cyclic graph wants **two** guards: a budget that stops after N iterations, and a progress check that stops if this iteration changed nothing."
        },
        {
          t: "p",
          text: "The progress check is cheap — compare the key the loop is supposed to improve against its previous value and exit if it is unchanged. On the measured loop that turns four wasted model calls into one, and in 9.3's evaluator-optimiser it is the difference between a quality loop and an expensive no-op."
        }
      ]
    },
    {
      t: "p",
      text: "Keeping the previous value needs a state key, which is a legitimate use of state rather than the smell 8.8 warned about — the comparison is genuinely a property of the run rather than something a node already knew."
    },
    {
      t: "h2",
      n: "04",
      id: "fanin",
      text: "The fan-in that is not a deadlock",
      sub: "8.7's measurement, reconfirmed"
    },
    {
      kind: "flow",
      title: "The fan-in that is not a deadlock",
      caption: "A conditional edge that takes one of two branches leaves the join node with **one incoming path satisfied and one never taken** — and the graph does **not** hang. 8.6's rule is about **paths the runtime will execute**, not edges drawn on the diagram, so a skipped branch is not a pending dependency. Which is why the guard here is a **partial-input check in the fan-in node**: the node runs, and it has to cope with a key no branch wrote.",
      cols: 3,
      nodes: [
        { id: "c", label: "A conditional picks one branch", sub: "the other never runs", tone: "accent" },
        { id: "j", label: "The join has two incoming edges", sub: "one satisfied", tone: "accent" },
        { id: "n", label: "It does NOT hang", sub: "a skipped branch is not pending", tone: "good" },
        { id: "r", label: "The node runs anyway", sub: "with a key nobody wrote", tone: "warn" },
        { id: "g", label: "So: a partial-input check", sub: "in the fan-in node", tone: "good" }
      ],
      edges: [["c", "j"], ["j", "n"], ["n", "r"], ["r", "g"]],
      t: "diagram",
      id: "dg-10_5-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "The router always picks “a”; “join” has an edge from a and one from b (executed)",
      code: `class J(TypedDict, total=False):
    from_a: str
    from_b: str
    report: str

def join(state):
    missing = [
        k for k in ("from_a", "from_b") if k not in state
    ]  # the guard belongs here
    return {"report": f"built without {missing}" if missing else "complete"}

g = StateGraph(J)
g.add_node("a", lambda s: {"from_a": "A"})
g.add_node("b", lambda s: {"from_b": "B"})
g.add_node("join", join)
g.add_conditional_edges(START, lambda s: "a", ["a", "b"])
g.add_edge("a", "join")
g.add_edge("b", "join")
print(g.compile().invoke({}))`,
      out: "{'from_a': 'A', 'report': \"built without ['from_b']\"}",
      caption: "No hang. The join ran with half of its data, and says so, because it checks."
    },
    {
      t: "callout",
      kind: "mental",
      title: "So the guard is in the node, not the graph",
      body: [
        {
          t: "p",
          text: "With separate edges, a join runs when **one** of its branches arrives, so there is nothing to hang on. The risk is partial input, and it is silent because a missing contribution is indistinguishable from one that was never coming. With a list edge, `add_edge([a, b], join)`, it is the other way round: the join waits for the skipped branch, never runs, and the graph ends early without an error (8.7)."
        },
        {
          t: "p",
          text: "Which means a fan-in after a conditional branch has to check which keys are set rather than assume every declared path ran. That is a node-level concern the topology does not express, so reviewing the diagram will not catch it."
        }
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "guards",
      text: "The guards, collected",
      sub: "And only one is a framework setting"
    },
    {
      kind: "matrix",
      title: "Five guards, and each belongs somewhere specific",
      caption: "The *where* column is the content. **Both loop guards belong in the router**, because that is where a routing decision can be made; a check inside a node can only raise. The **partial-input check belongs in the fan-in node**, because that is the only place that knows a branch was skipped. And `recursion_limit` is **a backstop rather than a guard** — it catches everything the other four missed, including what you did not predict.",
      cols: ["Where it goes", "Catches"],
      rows: ["Iteration budget", "Progress check", "recursion_limit", "Partial-input check", "Retry attempts"],
      cells: [
        [{ text: "the router", tone: "good" }, "a loop that never exits"],
        [{ text: "the router", tone: "good" }, "a loop that exits achieving nothing"],
        ["compile or invoke", { text: "everything else, as a backstop", tone: "violet" }],
        [{ text: "the fan-in node", tone: "good" }, "a skipped branch"],
        ["the node", "a flaky dependency"]
      ],
      t: "diagram",
      id: "dg-10_5-05-4"
    },
    {
      t: "table",
      head: ["guard", "where it goes", "catches"],
      rows: [
        ["iteration budget", "the router", "a loop that never exits"],
        ["progress check", "the router", "a loop that exits and achieves nothing"],
        ["`recursion_limit`", "compile or invoke", "everything else, as a backstop"],
        ["partial-input check", "the fan-in node", "a skipped branch"],
        ["retry attempts", "the node", "a flaky dependency"]
      ]
    },
    {
      t: "callout",
      kind: "good",
      title: "The framework provides exactly one",
      body: [
        {
          t: "p",
          text: "`recursion_limit` is the only guard the runtime gives you, and it is the one that should fire **least** often — because it firing means every other guard failed."
        },
        {
          t: "p",
          text: "That is the summary worth carrying: a safe cyclic graph is mostly guards you wrote, in routers and nodes. Reaching for a lower recursion limit as the primary control is treating the backstop as the mechanism."
        }
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "A loop guard that counts attempts but not progress",
      body: [
        {
          t: "p",
          text: "An iteration cap stops a loop eventually; it does not stop a loop that repeats the same failed attempt four times. The cap is reached having achieved nothing, and the cost of every attempt is paid."
        },
        {
          t: "p",
          text: "Store a progress signal in state — a score, a hash of the output — and exit when it stops improving, as well as when the cap is reached."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Guard a cyclic graph",
      difficulty: "advanced",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "Guard a write-and-grade loop three ways: good enough, no progress, budget used up. The result must say **which** exit was taken. Test each exit with a scripted model."
        }
      ],
      requirements: [
        "Three exits, and the state names the one that was taken",
        "Progress compares the score, not only the text",
        "The graph returns in every case and never raises",
        "Show the cost of a loop without a progress check"
      ],
      hint: "Let the grading node decide and write `exit`. The router then only asks whether it is set.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a loop with three exits that says which one it took
import hashlib

def improver(drafts, scores, budget=5, good=4):
    writer, judge = FakeChatModel(drafts), FakeChatModel([str(s) for s in scores])

    def write(state):
        return {
            "previous": state.get("draft", ""),
            "draft": writer.invoke("write").content,
            "n": state["n"] + 1,
        }

    def grade(state):
        score, best = int(judge.invoke(state["draft"]).content), state.get("score", 0)
        same = (
            hashlib.sha256(state["draft"].encode()).digest()
            == hashlib.sha256(state["previous"].encode()).digest()
        )
        why = (
            "good enough"
            if score >= good
            else (
                "no progress"
                if same or (state["n"] > 1 and score <= best)
                else "budget" if state["n"] >= budget else ""
            )
        )
        return {"score": max(score, best), "exit": why}

    g = StateGraph(S)
    g.add_node("write", write)
    g.add_node("grade", grade)
    g.add_edge(START, "write")
    g.add_edge("write", "grade")
    g.add_conditional_edges(
        "grade", lambda s: END if s["exit"] else "write", ["write", END]
    )
    return g.compile()

for name, app in {
    "improves": improver(["a", "b", "c"], [2, 3, 4]),
    "stalls": improver(["a", "b", "c"], [2, 2, 2]),
    "repeats": improver(["a"], [1]),
    "slow": improver(list("abcdef"), [1, 2, 3, 3, 3], budget=3),
}.items():
    out = app.invoke({"n": 0})
    print(f"{name:9} rounds={out['n']} best={out['score']} exit={out['exit']}")`,
        out: `improves  rounds=3 best=4 exit=good enough
stalls    rounds=2 best=2 exit=no progress
repeats   rounds=2 best=1 exit=no progress
slow      rounds=3 best=3 exit=budget`,
        notes: [
          {
            t: "p",
            text: "Store **which** exit was taken. If it is always *budget*, the quality exit is out of reach, and you pay the full budget every time."
          },
          {
            t: "p",
            text: "Progress means a better score, not only another text. A model can rephrase the same weak answer forever."
          },
          {
            t: "p",
            text: "The recursion limit stays as the last guard. In a healthy system it never fires."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the self-improving loop that improved nothing",
      body: [
        {
          t: "p",
          text: "A content pipeline has a generate-evaluate-refine loop bounded at five iterations. It always runs five. Costs are five times a single generation and the output quality is indistinguishable from the first attempt."
        },
        {
          t: "p",
          text: "The evaluator's threshold is set higher than the generator can reach, so the quality exit never fires and the loop always terminates on the budget. The counter is working perfectly — it is the only exit, and it is doing its job every single time."
        },
        {
          t: "p",
          text: "A progress check surfaces it immediately: compare the draft against the previous iteration's and exit when unchanged, and the loop collapses to one or two iterations with a clear signal that refinement is not working. The general rule is that a loop whose budget is always the exit is a loop with no real exit condition — so it is worth recording **which** exit fired, because ‘budget’ and ‘good enough’ being indistinguishable in the output is how this hides for months."
        }
      ]
    }
  ],
  takeaways: [
    "**An unconditional cycle runs the node body on every superstep** until the recursion limit.",
    "**With a model-calling node that is thousands of paid calls at the default limit.**",
    "**A budget in the router makes the graph return rather than raise.**",
    "**So success and runaway become distinguishable** (8.9).",
    "**A counter bounds iterations and notices nothing about progress.**",
    "**A refiner that never changed its draft ran the full budget of four identical iterations.**",
    "**So a cyclic graph wants two guards**: a budget and a progress check.",
    "**The progress check is cheap** — compare the key the loop should improve against its previous value.",
    "**A skipped branch does not hang the graph**: the join runs on partial input, or, with a list edge, never.",
    "**And read the skipped branch's key as its initial value, silently.**",
    "**So that guard is in the node**, which the topology does not express.",
    "**`recursion_limit` is the only guard the framework provides.**",
    "**And it should fire least often**, because it firing means every other guard failed.",
    "**Record which exit fired** — ‘budget’ and ‘good enough’ being indistinguishable is how a dead loop hides."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A refinement loop bounded at four attempts produces four identical outputs. What guard is missing?",
        options: [
          "A lower recursion limit on the graph",
          "A progress check that output changed",
          "A retry policy on the refining node",
          "A longer budget, so the loop converges"
        ],
        answer: 1,
        why: "The counter is working exactly as designed: it permitted four iterations and stopped. What it cannot see is that each iteration produced the same draft, so all four were wasted. Comparing the key the loop is supposed to improve against its previous value and exiting when unchanged turns four model calls into one, and surfaces that refinement is not working."
      },
      {
        stem: "A router skips branch b, and `join` has separate edges from a and b. What happens at the join?",
        options: [
          "It waits for b until the run times out",
          "It runs after a, with b's data missing",
          "compile() has already refused the graph",
          "It runs twice, the second time with no data"
        ],
        answer: 1,
        why: "With separate edges the join runs in the step after any of them fires. That moves the hazard: the data of the skipped branch is missing, and nothing reports it. With `add_edge([a, b], join)` the join would wait for b, never run, and the graph would end without it."
      },
      {
        stem: "Which of these guards does the framework provide?",
        options: ["The iteration budget", "recursion_limit", "The progress check", "The fan-in partial-input check"],
        answer: 1,
        why: "The budget and progress check live in routers you write, and the partial-input check lives in a node you write. recursion_limit is the runtime's only contribution, and it is a backstop: it firing means the budget, the progress check and the routing logic all failed to stop the loop first. Treating it as the primary control is using the backstop as the mechanism."
      },
      {
        stem: "A loop always terminates on its iteration budget. What does that indicate?",
        options: [
          "The budget is set too low for the work",
          "The intended exit never fires",
          "It is converging slowly and needs more tries",
          "The recursion limit is interfering"
        ],
        answer: 1,
        why: "If the quality or completion condition never triggers, the budget is the only exit and every run pays the full cost regardless of whether the work succeeded. It hides because the output looks the same either way — which is why recording which exit fired is worth the one field it costs, since 'good enough' and 'gave up' being indistinguishable is the actual problem."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Loop guards",
    questions: [
      {
        level: "core",
        q: "How do you make a cyclic graph safe?",
        strong: "A strong answer gives two guards and keeps the limit as a backstop.",
        answer: [
          {
            t: "p",
            text: "Two guards in the router, with the recursion limit as a backstop rather than the mechanism."
          },
          {
            t: "p",
            text: "The first is an iteration budget — a counter in the state and a router that returns END when it is reached. That matters because it makes the graph return rather than raise, so a successful run and a runaway are distinguishable. If the only exit is the recursion limit, the normal failure path is an exception and you cannot alert on one without the other."
          },
          {
            t: "p",
            text: "The second is a progress check, and it is the one people skip. A counter bounds the iterations and notices nothing about whether anything is improving. I measured a refiner that never changed its draft running its full budget of four identical iterations — the counter did its job and wasted every attempt."
          },
          {
            t: "p",
            text: "The check itself is cheap: keep the previous value of the key the loop is supposed to improve and exit if this iteration did not change it. That turned four model calls into one."
          }
        ]
      },
      {
        level: "advanced",
        q: "What hazards does a graph actually have, if not deadlocks?",
        strong: "A strong answer corrects the deadlock expectation and lists the real ones.",
        answer: [
          {
            t: "p",
            text: "Deadlock is the one people expect and it is mostly not there. I checked the obvious case — a router that skips one branch of a fan-in — expecting a hang, and the join just runs with whatever was scheduled."
          },
          {
            t: "p",
            text: "With separate edges a join runs as soon as one of its branches arrives, so a skipped branch leaves it with partial input and no error. With one edge from a list of sources it waits for all of them, so after a router it never runs and the graph simply ends. Neither is a hang, and both are silent, which is why I test the join with every route."
          },
          {
            t: "p",
            text: "The real hazards are three. A loop with no exit, which burns supersteps until the recursion limit — and every one of those supersteps runs the node body, so with a model call it is expensive before anything stops it. A loop that exits having achieved nothing, which the budget cannot see. And a join on partial input."
          },
          {
            t: "p",
            text: "What I find clarifying is where the guards live. The budget and the progress check are in routers; the partial-input check is in a node. Of the five guards worth having, the recursion limit is the only one the framework provides — and it is the one that should fire least often, because it firing means all the others failed."
          },
          {
            t: "p",
            text: "So a safe cyclic graph is mostly code you wrote, and reaching for a lower recursion limit as the primary control is treating the backstop as the mechanism."
          }
        ]
      },
      {
        level: "core",
        q: "What would you put on a dashboard for a graph-based agent?",
        strong: "A strong answer instruments the guards, not just latency.",
        answer: [
          {
            t: "p",
            text: "The things that tell me a guard fired, because those are the signals that distinguish a healthy run from an expensive one — and none of them is latency."
          },
          {
            t: "p",
            text: "Which exit fired, as a labelled counter: finished normally, budget exhausted, progress check tripped, recursion limit hit. That distinction is the whole reason to put a budget in the router rather than rely on the limit, and it is useless unless something records which one happened. A loop whose budget is always the exit is a loop with no real exit condition, and that is invisible from the output."
          },
          {
            t: "p",
            text: "Iterations per run as a distribution rather than a mean, because an agent's step count is not something you can bound by reading the code — the p99 is the number that tells me whether the guards are doing work."
          },
          {
            t: "p",
            text: "Model calls per request, for the same reason, and because that is what the bill is."
          },
          {
            t: "p",
            text: "Retry counts per node, split by whether they succeeded, since retries that always exhaust mean the error is not transient and the policy is just latency."
          },
          {
            t: "p",
            text: "And retrieval quality against a labelled set, continuously — because the usual response to a latency problem is cutting the expensive stages, and every one of those cuts is a quality decision that appears on no latency dashboard."
          }
        ]
      }
    ]
  }
});
