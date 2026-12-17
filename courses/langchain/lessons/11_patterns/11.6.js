EC.receiveLesson({
  id: "11.6",
  lede: "Plan once, execute many: one planner call produced three steps, three worker calls executed them, **4 model calls total**. The difference from ReAct is in what the workers saw — each got **one step and nothing else**, so the prompt is small and constant rather than growing every turn. Which is the trade in both directions: a worker cannot adapt, because it does the step it was given whether or not that step still makes sense. The task's **predictability** decides, and the pattern needs a replan path with a budget — plus one state bug that only appears on that path, where `done` still holds the failed step's output so the plan's indices no longer line up.",
  objectives: [
    "Build a plan-and-execute graph and count its calls",
    "Show what a worker receives and why that matters",
    "Compare the trade against ReAct",
    "Add replanning with a budget",
    "Identify the state bug on the replan path"
  ],
  prerequisites: ["11.3", "10.2"],
  blocks: [
    { t: "h2", n: "01", id: "plan", text: "Plan once, execute many", sub: "Four model calls" },
    {
      kind: "flow",
      title: "Plan once, execute many",
      cols: 4,
      caption: "One planner call produced three steps and three worker calls executed them — **4 model calls**. The difference from ReAct is what the workers **saw**: each got one step and nothing else, so their prompt is constant and 13.1's quadratic growth never reaches them.",
      nodes: [
        { id: "p", label: "planner", sub: "1 call — the whole plan", tone: "accent" },
        { id: "w", label: "worker", sub: "one step, NO history", tone: "good" },
        { id: "w2", label: "worker", sub: "constant prompt", tone: "good" },
        { id: "g", label: "gather", sub: "4 calls in total", tone: "violet" }
      ],
      edges: [["p", "w"], ["w", "w2"], ["w2", "g"]],
      t: "diagram",
      id: "dg-11_6-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "One plan, three workers (executed)",
      code: `import operator, re
from typing import Annotated, TypedDict
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, Send, interrupt
from fake import FakeChatModel, show

class S(TypedDict, total=False):
    task: str
    plan: list[str]
    done: list[str]  # results of the current plan, so no reducer
    replans: Annotated[int, operator.add]
    log: Annotated[list[str], operator.add]

def build(planner, worker, budget=2):
    def plan(s):
        why = f" The last plan failed at: {s['done'][-1]}" if s.get("done") else ""
        steps = re.findall(
            r"^\\d+\\. (.+)$", planner.invoke(s["task"] + why).content, re.M
        )
        return {
            "plan": steps,
            "done": [],
            "replans": 1,
            "log": [f"plan: {steps}"],
        }  # a new plan starts with no results

    def execute(s):
        step = s["plan"][len(s["done"])]
        out = worker.invoke(step).content
        return {"done": [*s["done"], out], "log": [f"{step} -> {out}"]}

    def route(s):
        if s["done"][-1].startswith("FAILED"):
            return "plan" if s["replans"] <= budget else END
        return "execute" if len(s["done"]) < len(s["plan"]) else END

    g = StateGraph(S)
    g.add_node("plan", plan)
    g.add_node("execute", execute)
    g.add_edge(START, "plan")
    g.add_edge("plan", "execute")
    g.add_conditional_edges("execute", route, ["plan", "execute", END])
    return g.compile()

planner = FakeChatModel(
    [
        "1. look up the refund window\\n2. look up the payment destination\\n3. write the answer"
    ]
)
worker = FakeChatModel(["30 days", "original card", "30 days, to the original card"])
out = build(planner, worker).invoke({"task": "Explain refunds"})
print(*out["log"], sep="\\n")
print("planner calls:", len(planner.seen), " worker calls:", len(worker.seen))`,
      out: `plan: ['look up the refund window', 'look up the payment destination', 'write the answer']
look up the refund window -> 30 days
look up the payment destination -> original card
write the answer -> 30 days, to the original card
planner calls: 1  worker calls: 3`,
      caption: "One planning call, then one call per step."
    },
    {
      t: "h2",
      n: "02",
      id: "workers",
      text: "What the workers saw",
      sub: "One step, and nothing else"
    },
    {
      kind: "trace",
      title: "One step per worker, and no history at all",
      caption: "Each worker's input is a **single** `HumanMessage`. So the prompt does not grow with the task's length — against 11.3's ReAct, where every turn carries every previous thought and result. **And it cuts both ways: a worker cannot adapt, because it does the step it was given whether or not that step still makes sense after the previous one returned something unexpected.** The commitment that makes cost predictable is the commitment that makes it rigid.",
      left: "worker call",
      codeW: 130,
      vars: ["what it received", "messages"],
      steps: [
        { code: "1", state: ["'look up the refund window'", "1"], tone: "good" },
        { code: "2", state: ["'look up the payment destination'", "1"], changed: [0], tone: "good" },
        {
          code: "3",
          state: ["'write the answer'", "1"],
          changed: [0],
          tone: "good",
          note: "constant, not growing"
        },
        { code: "so it cannot adapt", state: ["it never saw step 1's result", "1"], tone: "warn" }
      ],
      t: "diagram",
      id: "dg-11_6-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Each worker's input (executed)",
      code: `for i, seen in enumerate(worker.seen, 1):
    print("worker call", i, end=": ")
    show(seen)`,
      out: `worker call 1: human   look up the refund window
worker call 2: human   look up the payment destination
worker call 3: human   write the answer`,
      caption: "No history. The prompt is small and constant. And the third worker does not know the results of the first two: to write the answer it would need them in its prompt."
    },
    {
      t: "callout",
      kind: "insight",
      title: "That is the key difference from ReAct",
      body: [
        {
          t: "p",
          text: "11.3's ReAct carries a growing message list, so each turn's prompt includes every previous thought and result. Here each worker gets one step, so the prompt size does not grow with the task's length."
        },
        {
          t: "p",
          text: "And it cuts both ways: a worker **cannot adapt**. It does the step it was given, whether or not that step still makes sense after the previous one returned something unexpected. The commitment that makes the cost predictable is the same commitment that makes it rigid."
        }
      ]
    },
    { t: "h2", n: "03", id: "trade", text: "The trade against ReAct", sub: "Predictability decides" },
    {
      kind: "compare",
      title: "The same trade, read from both ends",
      caption: "**If the steps are knowable before starting, planning once is cheaper and more reliable. If the next step depends on what the last one returned, a plan is a guess that will be wrong** — which is 11.1's sequence-against-choice test applied one level up. Note the row that matters for budgeting: `1 + len(plan)` is a number you can put in a design document, and `2..N` is not.",
      columns: [
        {
          title: "ReAct",
          tone: "warn",
          items: [
            "decides the sequence every turn",
            "the prompt grows every turn",
            "no commitment — it re-decides from scratch",
            "adapts to results immediately",
            "2..N model calls, unbounded",
            "cost not predictable"
          ]
        },
        {
          title: "plan-and-execute",
          tone: "good",
          items: [
            "decides the sequence once, up front",
            "the prompt is constant per worker",
            "high commitment — it follows the plan",
            "adapts only on a replan",
            "1 + len(plan) model calls",
            "cost predictable after planning"
          ]
        }
      ],
      t: "diagram",
      id: "dg-11_6-03-2"
    },
    {
      t: "table",
      head: ["", "ReAct", "plan-and-execute"],
      rows: [
        ["decides the sequence", "every turn", "once, up front"],
        ["prompt size", "grows every turn", "**constant per worker**"],
        ["commitment", "none — re-decides", "high — follows the plan"],
        ["adapts to results", "yes, immediately", "only on replan"],
        ["model calls", "2..N, unbounded", "**1 + len(plan)**"],
        ["cost predictable", "no", "**yes, after planning**"]
      ]
    },
    {
      t: "p",
      text: "So if the steps are knowable before starting, planning once is cheaper and more reliable. If the next step depends on what the last one returned, a plan is a guess that will be wrong — which is 11.1's sequence-against-choice test applied one level up."
    },
    { t: "h2", n: "04", id: "replan", text: "Replanning", sub: "Which is what makes it usable" },
    {
      kind: "trace",
      title: "A second plan, and a bug that only exists on this path",
      caption: "A plan made before seeing any results will sometimes be wrong, so the replan path is what makes the pattern usable — **and it needs a budget, because a task the planner cannot solve replans forever, now with a planning call per iteration on top of the wasted worker calls.** The trap: **on replan `done` already holds the failed step's output, so the new plan's indices no longer line up with `len(done)`** and the executor picks the wrong step.",
      left: "event",
      codeW: 160,
      vars: ["plan", "len(done)", "index lines up?"],
      steps: [
        { code: "plan #1", state: ["['step one', 'step two']", "0", "yes"], tone: "accent" },
        {
          code: "exec",
          state: ["same", "1", "yes"],
          changed: [1],
          tone: "crit",
          note: "FAILED: cannot do step one"
        },
        {
          code: "plan #2",
          state: ["['revised step', 'step two']", "1", "NO"],
          changed: [0, 2],
          tone: "crit",
          note: "unless you clear done"
        },
        { code: "so", state: ["passes every happy-path test", "-", "-"], tone: "warn" }
      ],
      t: "diagram",
      id: "dg-11_6-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "A failed step triggers a new plan (executed)",
      code: `planner = FakeChatModel(
    [
        "1. ask the old API\\n2. write the answer",
        "1. ask the new API\\n2. write the answer",
    ]
)
worker = FakeChatModel(["FAILED: the old API is gone", "30 days", "You have 30 days."])
print(*build(planner, worker).invoke({"task": "Explain refunds"})["log"], sep="\\n")
print("the second planning call was told:", planner.seen[1][0].content)

stubborn = build(FakeChatModel(["1. ask the old API"]), FakeChatModel(["FAILED: gone"]))
print(
    "never solvable:", stubborn.invoke({"task": "x"})["replans"], "plans, then it stops"
)`,
      out: `plan: ['ask the old API', 'write the answer']
ask the old API -> FAILED: the old API is gone
plan: ['ask the new API', 'write the answer']
ask the new API -> 30 days
write the answer -> You have 30 days.
the second planning call was told: Explain refunds The last plan failed at: FAILED: the old API is gone
never solvable: 3 plans, then it stops`,
      caption: "A plan made before seeing any results will sometimes be wrong. The planner must hear **why** it failed, or it writes the same plan again."
    },
    {
      t: "trace",
      kind: "state",
      title: "Plan, execute, plan again",
      caption: "Watch `plan` and `done`: a new plan empties `done`.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 55, label: "START" },
          { id: "plan", x: 228, y: 55, label: "plan" },
          { id: "execute", x: 412, y: 55, label: "execute" },
          { id: "__end__", x: 595, y: 55, label: "END" }
        ],
        edges: [
          ["__start__", "plan", "", false],
          ["execute", "__end__", "", true],
          ["execute", "execute", "", true],
          ["execute", "plan", "", true],
          ["plan", "execute", "", false]
        ],
        width: 640,
        height: 110
      },
      runs: [
        {
          label: "the plan works",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["task", null, "Explain refunds", true], ["replans", null, "0", true]],
              next: ["plan"],
              note: ""
            },
            {
              label: "plan",
              active: ["plan"],
              done: [],
              ups: [
                [
                  "plan",
                  "{plan: [find the rule, write it], done: [], replans: 1, log: [plan: ['find the rule', 'write it']]}"
                ]
              ],
              rows: [
                ["task", "Explain refunds", "Explain refunds", false],
                ["replans", "0", "1", true],
                ["plan", null, "[find the rule, write it]", true],
                ["done", null, "[]", true]
              ],
              next: ["execute"],
              note: "The only planning call."
            },
            {
              label: "execute",
              active: ["execute"],
              done: ["plan"],
              ups: [["execute", "{done: [30 days], log: [find the rule -> 30 days]}"]],
              rows: [
                ["task", "Explain refunds", "Explain refunds", false],
                ["plan", "[find the rule, write it]", "[find the rule, write it]", false],
                ["done", "[]", "[30 days]", true],
                ["replans", "1", "1", false]
              ],
              next: ["execute"],
              note: "The next step is `plan[len(done)]`."
            },
            {
              label: "execute",
              active: ["execute"],
              done: ["plan", "execute"],
              ups: [["execute", "{done: [30 days, You have 30 days.], log: [write it -> You have 30 days.]}"]],
              rows: [
                ["task", "Explain refunds", "Explain refunds", false],
                ["plan", "[find the rule, write it]", "[find the rule, write it]", false],
                ["done", "[30 days]", "[30 days, You have 30 days.]", true],
                ["replans", "1", "1", false]
              ],
              next: ["__end__"],
              note: ""
            }
          ]
        },
        {
          label: "step 1 fails",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["task", null, "Explain refunds", true], ["replans", null, "0", true]],
              next: ["plan"],
              note: ""
            },
            {
              label: "plan",
              active: ["plan"],
              done: [],
              ups: [
                [
                  "plan",
                  "{plan: [ask the old API, write it], done: [], replans: 1, log: [plan: ['ask the old API', 'write it']]}"
                ]
              ],
              rows: [
                ["task", "Explain refunds", "Explain refunds", false],
                ["replans", "0", "1", true],
                ["plan", null, "[ask the old API, write it]", true],
                ["done", null, "[]", true]
              ],
              next: ["execute"],
              note: ""
            },
            {
              label: "execute",
              active: ["execute"],
              done: ["plan"],
              ups: [["execute", "{done: [FAILED: gone], log: [ask the old API -> FAILED: gone]}"]],
              rows: [
                ["task", "Explain refunds", "Explain refunds", false],
                ["plan", "[ask the old API, write it]", "[ask the old API, write it]", false],
                ["done", "[]", "[FAILED: gone]", true],
                ["replans", "1", "1", false]
              ],
              next: ["plan"],
              note: "The router sees `FAILED` and goes back to the planner."
            },
            {
              label: "plan",
              active: ["plan"],
              done: ["plan", "execute"],
              ups: [
                [
                  "plan",
                  "{plan: [ask the new API, write it], done: [], replans: 1, log: [plan: ['ask the new API', 'write it']]}"
                ]
              ],
              rows: [
                ["task", "Explain refunds", "Explain refunds", false],
                ["plan", "[ask the old API, write it]", "[ask the new API, write it]", true],
                ["done", "[FAILED: gone]", "[]", true],
                ["replans", "1", "2", true]
              ],
              next: ["execute"],
              note: "New plan, and `done` is empty again. If it kept the failed entry, the index would point to step 2."
            },
            {
              label: "execute",
              active: ["execute"],
              done: ["plan", "execute"],
              ups: [["execute", "{done: [30 days], log: [ask the new API -> 30 days]}"]],
              rows: [
                ["task", "Explain refunds", "Explain refunds", false],
                ["plan", "[ask the new API, write it]", "[ask the new API, write it]", false],
                ["done", "[]", "[30 days]", true],
                ["replans", "2", "2", false]
              ],
              next: ["execute"],
              note: ""
            },
            {
              label: "execute",
              active: ["execute"],
              done: ["plan", "execute"],
              ups: [["execute", "{done: [30 days, You have 30 days.], log: [write it -> You have 30 days.]}"]],
              rows: [
                ["task", "Explain refunds", "Explain refunds", false],
                ["plan", "[ask the new API, write it]", "[ask the new API, write it]", false],
                ["done", "[30 days]", "[30 days, You have 30 days.]", true],
                ["replans", "2", "2", false]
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
      kind: "warn",
      title: "And the replan needs a budget",
      body: [
        {
          t: "p",
          text: "Without it, a task the planner cannot solve replans forever — which is 10.5's loop with no exit, now with a **planning call** per iteration on top of the wasted worker calls."
        },
        {
          t: "p",
          text: "So the router needs the same two guards: a replan budget, and ideally a progress check — because a planner that produces the same plan twice is not going to produce a different one on the third attempt."
        }
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "The state bug that only appears on the replan path",
      body: [
        {
          t: "p",
          text: "On replan, `done` already contains the failed step's output. So the new plan's step indices no longer line up with `len(done)` unless you clear it — and the executor picks the wrong step."
        },
        {
          t: "p",
          text: "That is the kind of bug that passes every happy-path test, because the happy path never replans. It is also an argument for keeping the plan and the results in a single structure rather than two parallel lists whose alignment is implicit."
        }
      ]
    },
    { t: "h2", n: "05", id: "when", text: "When it is wrong", sub: "And where it genuinely wins" },
    {
      kind: "flow",
      title: "Predictable decomposition on one side, a short or dependent task on the other",
      caption: "It wins where the task decomposes predictably — a report with known sections — where the **steps are independent so they can run in parallel** via 10.2's `Send`, and where **you want a plan a human can approve before execution** (9.8), which only a declared plan makes possible. It is wrong when the first step's result changes the second, when **planning two steps is a model call spent to avoid a model call**, and when every run replans anyway.",
      cols: 3,
      nodes: [
        { id: "p", label: "Predictable decomposition", sub: "a report with known sections", tone: "good" },
        { id: "i", label: "Independent steps run in parallel", sub: "10.2's Send", tone: "good" },
        {
          id: "h",
          label: "A human can approve the plan",
          sub: "9.8 - only if it is declared",
          tone: "good"
        },
        {
          id: "d",
          label: "Step 1 changes what step 2 should be",
          sub: "the plan is a guess",
          tone: "crit"
        },
        { id: "s", label: "A two-step task", sub: "a call spent to avoid a call", tone: "crit" },
        { id: "r", label: "Every run replans", sub: "the planner cannot know the tools", tone: "crit" }
      ],
      edges: [["p", "i"], ["i", "h"], ["d", "s"], ["s", "r"]],
      t: "diagram",
      id: "dg-11_6-05-4"
    },
    {
      t: "table",
      head: ["wrong when", "right when"],
      rows: [
        [
          "the first step's result changes what the second should be",
          "the task decomposes predictably — a report with known sections"
        ],
        [
          "the task is short — planning two steps is a model call to avoid a model call",
          "the steps are **independent**, so they can run in parallel (10.2's `Send`)"
        ],
        [
          "the planner cannot know the tools well enough to write a feasible plan, so every run replans",
          "you want a plan a **human can approve** before execution (9.8)"
        ]
      ]
    },
    {
      t: "callout",
      kind: "good",
      title: "The approval case is a genuine advantage",
      body: [
        {
          t: "p",
          text: "ReAct cannot offer it, because ReAct has no plan to show anyone — it decides the next action one turn at a time. A plan is an artefact, and 9.8's approval gate can pause on it."
        },
        {
          t: "p",
          text: "The parallelism case is the other real win: independent steps become a `Send` fan-out (10.2), so a five-step plan is one superstep rather than five. That is where plan-and-execute beats ReAct on latency rather than just on predictability."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Plan, execute, and replan",
      difficulty: "advanced",
      minutes: 34,
      body: [
        {
          t: "p",
          text: "Improve plan-and-execute in three ways: a human approves the plan, independent steps run **in parallel**, and each worker gets the results it depends on. A rejected plan must not run anything."
        }
      ],
      requirements: [
        "The plan is shown in an interrupt",
        "Every step lists the ids it needs",
        "Independent steps run in the same superstep",
        "A worker sees only its step and its inputs",
        "Results are stored by id, not by position"
      ],
      hint: "After each round ask: which steps are not done, and have all their needs? Return one `Send` for each.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a plan that a human approves, whose independent steps run in parallel
class P(TypedDict, total=False):
    plan: list[dict]  # {"id", "do", "needs": [ids]}
    results: Annotated[dict, operator.or_]
    status: str

PLAN = [
    {"id": "a", "do": "read policy", "needs": []},
    {"id": "b", "do": "read order", "needs": []},
    {"id": "c", "do": "write answer", "needs": ["a", "b"]},
]

def approve(s) -> Command:
    answer = interrupt({"plan": [f"{x['id']}: {x['do']}" for x in s["plan"]]})
    return Command(
        goto="dispatch" if answer == "yes" else END,
        update={"status": "approved" if answer == "yes" else "rejected"},
    )

def ready(s):
    done = s.get("results", {})
    todo = [
        x
        for x in s["plan"]
        if x["id"] not in done and all(n in done for n in x["needs"])
    ]
    return [
        Send("work", {"step": x, "inputs": {n: done[n] for n in x["needs"]}})
        for x in todo
    ] or END

def work(task):  # gets its step and the results it needs, nothing else
    return {
        "results": {
            task["step"]["id"]: f"{task['step']['do']} using {sorted(task['inputs'])}"
        }
    }

g = StateGraph(P)
g.add_node("approve", approve, destinations=("dispatch", END))
g.add_node("dispatch", lambda s: {})
g.add_node("work", work)
g.add_edge(START, "approve")
g.add_conditional_edges("dispatch", ready, ["work", END])
g.add_edge("work", "dispatch")
app = g.compile(checkpointer=InMemorySaver())

t = {"configurable": {"thread_id": "1"}}
print("asks:", app.invoke({"plan": PLAN}, t)["__interrupt__"][0].value)
for chunk in app.stream(Command(resume="yes"), t, stream_mode="updates"):
    if "work" in chunk:
        print(chunk["work"]["results"])
t = {"configurable": {"thread_id": "2"}}
app.invoke({"plan": PLAN}, t)
print("rejected:", app.invoke(Command(resume="no"), t).get("results") or "nothing ran")`,
        out: `asks: {'plan': ['a: read policy', 'b: read order', 'c: write answer']}
{'a': 'read policy using []'}
{'b': 'read order using []'}
{'c': "write answer using ['a', 'b']"}
rejected: nothing ran`,
        notes: [
          {
            t: "p",
            text: "A plan is data, so a person can read it before anything happens. ReAct has nothing to show."
          },
          { t: "p", text: "Steps name what they need. Steps without open needs run together." },
          {
            t: "p",
            text: "Each worker receives the results it depends on. That repairs the weakness of the simple version, where the last worker knew nothing."
          },
          { t: "p", text: "Results are stored by id, so a new plan cannot shift an index." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the planner that replanned every time",
      body: [
        {
          t: "p",
          text: "A plan-and-execute agent is deployed for a data-analysis task. Every single run replans at least twice, so the cost is three planning calls plus the workers, and latency is worse than the ReAct version it replaced."
        },
        {
          t: "p",
          text: "The planner does not know what the tools can actually do, so its first plan always contains a step no tool supports. It is producing plausible-looking plans against an imagined toolset, discovering the mismatch at execution, and revising — which is ReAct's loop with an expensive planning call bolted to the front of each iteration."
        },
        {
          t: "p",
          text: "The diagnosis worth generalising is that **a pattern always taking its recovery path has chosen the wrong pattern.** Either give the planner the tools' actual capabilities and constraints in its prompt so the first plan is feasible, or accept that this task's steps are not knowable up front and use ReAct — which at least does not pay for a plan it will discard. Instrumenting the replan count is what makes this visible, and it is the same argument as recording which exit a loop took."
        }
      ]
    }
  ],
  takeaways: [
    "**One planner call plus one call per step** — 4 total for a three-step task.",
    "**Each worker received one step and nothing else**, so the prompt is constant rather than growing.",
    "**And a worker cannot adapt** — it does the step it was given regardless.",
    "**The commitment that makes cost predictable is the same one that makes it rigid.**",
    "**ReAct decides every turn; plan-and-execute decides once.**",
    "**Model calls are 1 + len(plan)**, so cost is predictable after planning.",
    "**The task's predictability decides** — 11.1's test, one level up.",
    "**Replanning is what makes it usable**, and it needs a budget.",
    "**Otherwise an unsolvable task replans forever**, with a planning call per iteration.",
    "**The replan-path bug**: `done` holds the failed output, so plan indices no longer align.",
    "**Which passes every happy-path test**, because the happy path never replans.",
    "**Wrong when the first result changes the second step, or the task is short.**",
    "**The real wins are parallelism** (`Send`, 10.2) **and human approval of the plan** (9.8).",
    "**ReAct cannot offer approval**, because it has no plan to show anyone.",
    "**A pattern always taking its recovery path has chosen the wrong pattern.**"
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "What did each worker in a plan-and-execute graph receive?",
        options: [
          "The full plan and the results so far",
          "One step only, so the prompt stays constant",
          "The original task plus its assigned step",
          "The growing message history, as in ReAct"
        ],
        answer: 1,
        why: "That is the structural difference from ReAct, where the message list grows every turn. A constant per-worker prompt makes cost predictable and means a long task does not pay for its own earlier output repeatedly. The cost is that a worker cannot adapt — it executes the step it was given even if the previous result made that step wrong."
      },
      {
        stem: "Why does a replan path need a budget?",
        options: [
          "Planning calls cost more than worker calls",
          "An unsolvable task would replan forever",
          "The checkpointer cannot store many plans",
          "The plan list grows on every replan"
        ],
        answer: 1,
        why: "It is a loop with no exit condition, and a particularly expensive one: each iteration costs a planning call plus however many workers ran before failing. A progress check helps too, since a planner that produces the same plan twice is unlikely to produce a different one on the third attempt."
      },
      {
        stem: "What is the state bug that appears only when replanning happens?",
        options: [
          "The replan counter is not incremented atomically",
          "done keeps the failed output, misaligning indices",
          "The planner's output overwrites executor results",
          "The checkpointer replays the failed step"
        ],
        answer: 1,
        why: "The executor derives the current step from len(done), which is correct until a failure leaves an entry in done that does not correspond to a completed step in the new plan. Every happy-path test passes because the happy path never replans. Keeping the plan and its results in one structure removes the implicit alignment that causes it."
      },
      {
        stem: "What can plan-and-execute offer that ReAct structurally cannot?",
        options: [
          "Recovery from a failed tool call",
          "A pre-approved plan and parallel steps",
          "Lower cost on short tasks",
          "Adaptation to unexpected results"
        ],
        answer: 1,
        why: "ReAct decides one action at a time, so there is no plan to show anyone — approval would have to gate each individual action. A plan is an artefact a breakpoint can pause on. And independent steps become a dynamic fan-out, turning a five-step plan into one superstep, which is where the pattern beats ReAct on latency rather than only on predictability."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Plan-and-execute",
    questions: [
      {
        level: "core",
        q: "When would you choose plan-and-execute over ReAct?",
        strong: "A strong answer decides on the task's predictability.",
        answer: [
          {
            t: "p",
            text: "When the steps are knowable before starting — which is 11.1's sequence test applied to a whole task rather than one decision."
          },
          {
            t: "p",
            text: "The concrete differences I would weigh: planning decides the sequence once, so the model-call count is one plus the plan length and the cost is predictable after planning. And each worker gets one step with no history, so the prompt is constant rather than growing every turn as ReAct's does."
          },
          {
            t: "p",
            text: "The same commitment makes it rigid, though. A worker does the step it was given whether or not the previous result made that step wrong — it has no history to notice with. So if the first step's result changes what the second should be, a plan is a guess that will be wrong."
          },
          {
            t: "p",
            text: "Two cases where I would choose it even when ReAct would work. Independent steps can become a parallel fan-out, so a five-step plan is one superstep — that is a latency win ReAct cannot match. And a plan is an artefact a human can approve before anything executes, which ReAct structurally cannot offer because it has no plan."
          }
        ]
      },
      {
        level: "advanced",
        q: "What goes wrong with plan-and-execute in practice?",
        strong: "A strong answer names the replan loop and the index bug.",
        answer: [
          { t: "p", text: "Two things, and one of them is a bug that passes every test." },
          {
            t: "p",
            text: "The first is replanning without a budget. A plan made before seeing any results will sometimes be wrong, so the pattern needs a replan path — and without a bound, a task the planner cannot solve replans forever, with a planning call per iteration on top of the wasted worker calls. I would add a progress check too, since a planner producing the same plan twice will not produce a different one on the third attempt."
          },
          {
            t: "p",
            text: "The second is a state bug on the replan path. The executor usually derives the current step index from how many results it has, and after a failure the results list still contains the failed step's output — so the new plan's indices no longer line up. Every happy-path test passes, because the happy path never replans. Keeping the plan and its results in one structure removes the implicit alignment."
          },
          {
            t: "p",
            text: "The failure I would watch for in production is a planner that replans on every run. That usually means it does not know what the tools can actually do, so it writes plausible plans against an imagined toolset and discovers the mismatch at execution."
          },
          {
            t: "p",
            text: "That is ReAct's loop with an expensive planning call bolted to the front of each iteration — so the diagnosis generalises: a pattern always taking its recovery path has chosen the wrong pattern. Instrumenting the replan count is what makes it visible."
          }
        ]
      },
      {
        level: "core",
        q: "How would you use human approval with plan-and-execute?",
        strong: "A strong answer gates the plan, which is the pattern's advantage.",
        answer: [
          {
            t: "p",
            text: "Gate the plan rather than each action, which is the thing this pattern can do and ReAct cannot — ReAct has no plan to show anyone."
          },
          {
            t: "p",
            text: "So: an interrupt after planning and before the first worker, with the plan as the payload. A reviewer sees the whole proposed sequence at once and approves, rejects, or edits it — which is three resume values through one interrupt rather than three mechanisms."
          },
          {
            t: "p",
            text: "Editing is the interesting one, and it is why the gate belongs here. A reviewer who can delete a step or reorder two is cheaper and more accurate than one approving five actions individually with no view of the whole."
          },
          {
            t: "p",
            text: "Two implementation details matter. The interrupt must be the first thing in its node, because resuming re-runs the node from the top — so anything above it happens twice. And editing the plan goes through the reducers, so replacing a list rather than appending to it needs the right reducer or the edit becomes an addition."
          },
          {
            t: "p",
            text: "I would also gate replanning, or at least record it. A plan a human approved and then a failure silently replanned is no longer the approved plan, which defeats the gate — so a replan should either return to the reviewer or be bounded and flagged."
          }
        ]
      }
    ]
  }
});
