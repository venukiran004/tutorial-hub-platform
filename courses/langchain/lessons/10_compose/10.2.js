EC.receiveLesson({
  id: "10.2",
  lede: "`Send` fans out a worker count decided **at runtime from state** — which 8.6's statically wired parallel edges cannot do, since their count is fixed when you write the graph. Two properties make it more than a dynamic fan-out. `Send(\"write\", {\"section\": s})` gives the worker **its own state**, not the parent's: a worker fanned out from a state containing `secret` saw only the keys it was passed, so `Send` is an **isolation boundary**. And the gathered key needs a reducer — map-reduce is precisely where 8.3's rule is unavoidable, because the whole point is N concurrent writes to one key. What is missing is a bound: nothing caps the fan-out, and the list often comes from a model's plan.",
  objectives: [
    "Fan out a runtime-decided number of workers with Send",
    "Show that a worker receives only the state it was sent",
    "Explain why the gathered key must have a reducer",
    "Say in which order the results arrive, and when you should not rely on it",
    "Put a bound on the fan-out and say where it belongs"
  ],
  prerequisites: ["8.7", "8.3"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "fanout",
      text: "A count decided at runtime",
      sub: "Which a static fan-out cannot do"
    },
    {
      kind: "flow",
      title: "Send decides the worker count at run time",
      cols: 4,
      caption: "8.6's statically wired parallel edges have a count fixed when you write the graph. `Send` reads it from **state**, which is what makes map-reduce possible — and each worker receives its own payload rather than the whole state.",
      nodes: [
        { id: "p", label: "plan", sub: "state decides N", tone: "accent" },
        { id: "w1", label: "worker", sub: "its own payload", tone: "good" },
        { id: "w2", label: "worker", sub: "… N of them", tone: "good" },
        { id: "g", label: "gather", sub: "a reducer collects them", tone: "violet" }
      ],
      edges: [["p", "w1", "Send"], ["w1", "w2"], ["w2", "g"], ["p", "g", "", "dashed"]],
      t: "diagram",
      id: "dg-10_2-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "A router returning Sends (executed)",
      code: `import operator, time
from typing import Annotated, TypedDict
from langgraph.graph import START, StateGraph
from langgraph.types import Send

class S(TypedDict, total=False):
    topic: str
    secret: str
    sections: list[str]
    drafts: Annotated[list[str], operator.add]

def plan(state):  # a model would write this list
    return {"sections": [f"section-{i}" for i in range(len(state["topic"]) % 6)]}

def fan(state):
    return [Send("write", {"section": s}) for s in state["sections"]]

g = StateGraph(S)
g.add_node("plan", plan)
g.add_node("write", lambda task: {"drafts": [f"draft of {task['section']}"]})
g.add_edge(START, "plan")
g.add_conditional_edges("plan", fan, ["write"])
app = g.compile()
for topic in ("ab", "abcde", "abcdef"):
    out = app.invoke({"topic": topic})
    print(f"{topic!r:9} {len(out['sections'])} sections -> {out.get('drafts', [])}")`,
      out: `'ab'      2 sections -> ['draft of section-0', 'draft of section-1']
'abcde'   5 sections -> ['draft of section-0', 'draft of section-1', 'draft of section-2', 'draft of section-3', 'draft of section-4']
'abcdef'  0 sections -> []`,
      caption: "The worker count came from the state. With an empty list there is no worker at all, and the run ends after `plan`."
    },
    {
      t: "trace",
      kind: "state",
      title: "One node in the drawing, many in the run",
      caption: "Choose how many sections the plan has.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 55, label: "START" },
          { id: "plan", x: 228, y: 55, label: "plan" },
          { id: "write", x: 412, y: 55, label: "write" },
          { id: "__end__", x: 595, y: 55, label: "END" }
        ],
        edges: [["__start__", "plan", "", false], ["plan", "write", "", true], ["write", "__end__", "", false]],
        width: 640,
        height: 110
      },
      runs: [
        {
          label: "3 section(s)",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["topic", null, "abc", true], ["drafts", null, "[]", true]],
              next: ["plan"],
              note: ""
            },
            {
              label: "plan",
              active: ["plan"],
              done: [],
              ups: [["plan", "{sections: [section-0, section-1, section-2]}"]],
              rows: [
                ["topic", "abc", "abc", false],
                ["drafts", "[]", "[]", false],
                ["sections", null, "[section-0, section-1, section-2]", true]
              ],
              next: ["write"],
              note: "The router makes one `Send` per section."
            },
            {
              label: "write",
              active: ["write"],
              done: ["plan"],
              ups: [
                ["write", "{drafts: [draft of section-0]}"],
                ["write", "{drafts: [draft of section-1]}"],
                ["write", "{drafts: [draft of section-2]}"]
              ],
              rows: [
                ["topic", "abc", "abc", false],
                ["sections", "[section-0, section-1, section-2]", "[section-0, section-1, section-2]", false],
                ["drafts", "[]", "[draft of section-0, draft of section-1, draft of section-2]", true]
              ],
              next: ["__end__"],
              note: "All workers ran in the same step."
            }
          ]
        },
        {
          label: "1 section(s)",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["topic", null, "a", true], ["drafts", null, "[]", true]],
              next: ["plan"],
              note: ""
            },
            {
              label: "plan",
              active: ["plan"],
              done: [],
              ups: [["plan", "{sections: [section-0]}"]],
              rows: [
                ["topic", "a", "a", false],
                ["drafts", "[]", "[]", false],
                ["sections", null, "[section-0]", true]
              ],
              next: ["write"],
              note: "The router makes one `Send` per section."
            },
            {
              label: "write",
              active: ["write"],
              done: ["plan"],
              ups: [["write", "{drafts: [draft of section-0]}"]],
              rows: [
                ["topic", "a", "a", false],
                ["sections", "[section-0]", "[section-0]", false],
                ["drafts", "[]", "[draft of section-0]", true]
              ],
              next: ["__end__"],
              note: "All workers ran in the same step."
            }
          ]
        },
        {
          label: "0 section(s)",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["topic", null, "abcdef", true], ["drafts", null, "[]", true]],
              next: ["plan"],
              note: ""
            },
            {
              label: "plan",
              active: ["plan"],
              done: [],
              ups: [["plan", "{sections: []}"]],
              rows: [
                ["topic", "abcdef", "abcdef", false],
                ["drafts", "[]", "[]", false],
                ["sections", null, "[]", true]
              ],
              next: ["__end__"],
              note: "An empty plan: no `Send`, no worker, and no error. A join after `write` would not run either."
            }
          ]
        }
      ]
    },
    {
      t: "p",
      text: "8.6's parallel edges have a count fixed when you write the graph, and no configuration changes it. This is the mechanism behind 9.3's orchestrator-worker pattern — and the reason that pattern's execution graph cannot be enumerated by reading the code."
    },
    { t: "h2", n: "02", id: "isolation", text: "A worker gets its own state", sub: "Not the parent's" },
    {
      kind: "flow",
      title: "The isolation is one-directional: constrained going in, normal coming out",
      caption: "A `Send` gives the worker **its own state**, so it cannot see the parent's other keys or its siblings' work — which is what makes the fan-out safe to reason about. **The worker's return value is merged into the parent state through the parent's reducers**, so the isolation stops at the boundary: **constrained going in, normal coming out.** Which is why §03's reducer requirement is the parent's problem rather than the worker's.",
      cols: 3,
      nodes: [
        { id: "s", label: "Send(node, its own state)", sub: "one per item", tone: "violet" },
        { id: "i", label: "The worker sees only that", sub: "not siblings, not the parent", tone: "good" },
        {
          id: "r",
          label: "Its return merges normally",
          sub: "through the parent's reducers",
          tone: "accent"
        },
        { id: "o", label: "Constrained in, normal out", sub: "one-directional isolation", tone: "violet" },
        { id: "p", label: "So the reducer is the parent's problem", sub: "section 03", tone: "teal" }
      ],
      edges: [["s", "i"], ["i", "r"], ["r", "o"], ["o", "p"]],
      t: "diagram",
      id: "dg-10_2-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Fanning out from a state containing a secret (executed)",
      code: `g = StateGraph(S)
g.add_node("look", lambda task: {"drafts": [f"worker saw {sorted(task)}"]})
g.add_conditional_edges(
    START, lambda state: [Send("look", {"item": x}) for x in "ab"], ["look"]
)
print(g.compile().invoke({"secret": "s3cr3t", "topic": "x"})["drafts"])`,
      out: "[\"worker saw ['item']\", \"worker saw ['item']\"]",
      caption: "The worker did **not** receive `secret`."
    },
    {
      t: "callout",
      kind: "insight",
      title: "So Send is an isolation boundary",
      body: [
        {
          t: "p",
          text: "The second argument to `Send` is the state the worker receives — it is not the parent state with extras. Each worker gets exactly what you passed, which makes workers independently testable and keeps the parent's state out of N parallel copies."
        },
        {
          t: "p",
          text: "That is a real difference from a normal edge, where 8.5's rule holds: a node sees the whole state. A `Send` worker sees a state you constructed, which means its input is a declared interface rather than everything that happens to be in scope."
        }
      ]
    },
    {
      t: "p",
      text: "The worker's **return** value is merged into the parent state through the parent's reducers, so the isolation is one-directional: constrained going in, normal coming out."
    },
    { t: "h2", n: "03", id: "reducer", text: "The gathered key needs a reducer", sub: "Unavoidably" },
    {
      kind: "flow",
      title: "The one pattern where 8.3's commonest bug announces itself immediately",
      caption: "**Map-reduce *is* N concurrent writes to one key**, so **there is no sequential version of this graph where a missing reducer stays silent.** Everywhere else a missing reducer is latent until a fan-in happens; here the first run raises. Which makes map-reduce the pattern worth building early if you want to understand reducers, because **the framework will not let you misunderstand them.**",
      cols: 3,
      nodes: [
        { id: "m", label: "Map-reduce is N writes to one key", sub: "by construction", tone: "violet" },
        { id: "n", label: "No sequential version exists", sub: "so nothing hides it", tone: "violet" },
        { id: "r", label: "The first run raises", sub: "InvalidUpdateError", tone: "good" },
        { id: "e", label: "Elsewhere it is latent", sub: "until a fan-in happens", tone: "warn" },
        {
          id: "l",
          label: "So it is the pattern to learn on",
          sub: "you cannot misunderstand it",
          tone: "teal"
        }
      ],
      edges: [["m", "n"], ["n", "r"], ["r", "e"], ["e", "l"]],
      t: "diagram",
      id: "dg-10_2-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "Three workers, one key, no reducer (executed)",
      code: `class NoReducer(TypedDict, total=False):
    results: list[str]

g = StateGraph(NoReducer)
g.add_node("work", lambda task: {"results": [task["item"]]})
g.add_conditional_edges(
    START, lambda state: [Send("work", {"item": x}) for x in "abc"], ["work"]
)
try:
    g.compile().invoke({"results": []})
except Exception as e:
    print(type(e).__name__, "-", str(e).splitlines()[0])`,
      out: "InvalidUpdateError - At key 'results': Can receive only one value per step. Use an Annotated key to handle multiple values.",
      caption: "8.3's rule, in the place it cannot be avoided."
    },
    {
      t: "p",
      text: "Map-reduce **is** N concurrent writes to one key, so there is no sequential version of this graph where a missing reducer stays silent. Which makes it the one pattern where 8.3's commonest bug announces itself immediately."
    },
    {
      t: "h2",
      n: "04",
      id: "order",
      text: "The order of the results",
      sub: "Even when it looks right"
    },
    {
      kind: "trace",
      title: "The results arrive in the order of the Sends",
      caption: "Four workers, and the first one is the slowest. The gathered list still reads `0:a, 1:b, 2:c, 3:d`: LangGraph applies the updates of one step **in a fixed order**, by the position of the `Send` in the list, not by finishing time. So the order is repeatable. But nothing in your code says so, and a list cannot show that an entry is missing.",
      left: "observation",
      codeW: 190,
      vars: ["value"],
      steps: [
        { code: "gathered", state: ["['0:a', '1:b', '2:c', '3:d']"], tone: "good" },
        { code: "guaranteed?", state: ["by the position of the Send"], changed: [0], tone: "crit" },
        {
          code: "so",
          state: ["put the index in the value"],
          tone: "good",
          note: "which this example does"
        }
      ],
      t: "diagram",
      id: "dg-10_2-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "Four workers, the first one is the slowest (executed)",
      code: `finished = []

def work(task):
    time.sleep(0.05 * (4 - task["i"]))
    finished.append(task["i"])
    return {"drafts": [f"{task['i']}:{task['item']}"]}

g = StateGraph(S)
g.add_node("work", work)
g.add_conditional_edges(
    START,
    lambda state: [Send("work", {"i": i, "item": x}) for i, x in enumerate("abcd")],
    ["work"],
)
print("result:  ", g.compile().invoke({"topic": ""})["drafts"])
print("finished:", finished)`,
      out: `result:   ['0:a', '1:b', '2:c', '3:d']
finished: [3, 2, 1, 0]`,
      caption: "Finished last to first, joined first to last."
    },
    {
      t: "callout",
      kind: "trap",
      title: "An order you did not write down",
      body: [
        {
          t: "p",
          text: "The order belongs to the runtime, and your reader cannot see it in the code. If the position means something, for example the chapters of a report, the program should say so."
        },
        {
          t: "p",
          text: "Pass an index with each `Send` and sort on the way out. That costs one line. It also lets the join notice that number 3 is missing, which a plain list cannot show."
        }
      ]
    },
    { t: "h2", n: "05", id: "bound", text: "The bound that is missing", sub: "And where it belongs" },
    {
      kind: "flow",
      title: "The worker has no idea how many siblings it has",
      caption: "Nothing bounds the fan-out: a plan with four hundred items produces four hundred workers. **9.3 made the same point from the pattern side — the cap belongs in the orchestrator rather than in the worker, because the worker has no idea how many siblings it has.** Truncating the plan is the crude version; **the considered version rejects the plan and asks for a shorter one, which costs a model call and keeps the failure visible** rather than silently dropping work.",
      cols: 3,
      nodes: [
        { id: "p", label: "A plan with 400 items", sub: "from the model", tone: "crit" },
        { id: "w", label: "400 workers", sub: "nothing bounds it", tone: "crit" },
        { id: "n", label: "The worker cannot cap it", sub: "it has no sibling count", tone: "warn" },
        { id: "t", label: "Truncate: crude, and silent", sub: "work disappears", tone: "warn" },
        { id: "r", label: "Reject and ask for fewer", sub: "a model call, and visible", tone: "good" }
      ],
      edges: [["p", "w"], ["w", "n"], ["n", "t"], ["n", "r"]],
      t: "diagram",
      id: "dg-10_2-05-4"
    },
    {
      t: "code",
      lang: "python",
      title: "Width is one thing, concurrency another (executed)",
      code: `running = peak = 0

def busy(task):
    global running, peak
    running += 1
    peak = max(peak, running)
    time.sleep(0.02)
    running -= 1
    return {"drafts": ["x"]}

g = StateGraph(S)
g.add_node("busy", busy)
g.add_conditional_edges(
    START, lambda state: [Send("busy", {}) for _ in range(40)], ["busy"]
)
wide = g.compile()
print("workers without a limit:", len(wide.invoke({"topic": ""})["drafts"]))
peak = 0
print(
    "workers with max_concurrency=5:",
    len(wide.invoke({"topic": ""}, {"max_concurrency": 5})["drafts"]),
    "- at most",
    peak,
    "at a time",
)`,
      out: `workers without a limit: 40
workers with max_concurrency=5: 40 - at most 5 at a time`,
      caption: "`max_concurrency` limits how many run **at the same time**, which protects a rate limit. It does not limit how many run in total, or what they cost."
    },
    {
      t: "callout",
      kind: "warn",
      title: "The list often comes from a model",
      body: [
        {
          t: "p",
          text: "In 9.3's orchestrator-worker the section list is model output, so the worker count is model output. An orchestrator that decides on two hundred sections is a **correct implementation of a bad plan**, and each worker may be a model call."
        },
        {
          t: "p",
          text: "Nothing downstream will question it. The recursion limit does not help either — this is one superstep, however wide."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "The cap belongs in the node that builds the list (executed)",
      code: `MAX_WORKERS = 4
def capped(state):
    wanted = state["sections"]
    if len(wanted) > MAX_WORKERS:
        print(f"plan has {len(wanted)} sections, using {MAX_WORKERS}")
    return [Send("write", {"section": s}) for s in wanted[:MAX_WORKERS]]
print(len(capped({"sections": [f"s{i}" for i in range(203)]})), "workers")`,
      out: `plan has 203 sections, using 4
4 workers`,
      caption: "One line, and the difference between a bounded cost and an unbounded one. Say that you cut something."
    },
    {
      t: "p",
      text: "9.3 made the same point from the pattern side: the cap belongs in the orchestrator rather than in the worker, because the worker has no idea how many siblings it has. Truncating is the crude version; the considered version rejects the plan and asks for a shorter one, which costs a model call and keeps the failure visible."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Map-reduce with Send",
      difficulty: "advanced",
      minutes: 34,
      body: [
        {
          t: "p",
          text: "Summarise a list of documents with one worker each. One document may be broken, the list may be empty, and it may be too long. The final report must always appear, and say what is missing."
        }
      ],
      requirements: [
        "One worker per item, at most `MAX_WORKERS`",
        "A broken item does not lose the results of the others",
        "An empty list still gives a report",
        "The report names failed and skipped items"
      ],
      hint: "A router may return a list of `Send`s or a node name. `[...] or 'join'` covers the empty list.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# map-reduce that survives a broken worker: every item gets an answer, also "failed"
class M(TypedDict, total=False):
    items: list[str]
    results: Annotated[list[dict], operator.add]
    report: str

def summarise(task):
    try:
        if "broken" in task["item"]:
            raise ValueError("cannot read the file")
        return {"results": [{"i": task["i"], "ok": True, "text": task["item"].upper()}]}
    except ValueError as e:  # this item is lost, the others are not
        return {"results": [{"i": task["i"], "ok": False, "text": str(e)}]}

def fan_out(state):
    return [
        Send("summarise", {"i": i, "item": x})
        for i, x in enumerate(state["items"][:MAX_WORKERS])
    ] or "join"

def join(state):
    rows = sorted(state.get("results", []), key=lambda r: r["i"])
    failed = [r["i"] for r in rows if not r["ok"]]
    skipped = len(state["items"]) - len(rows)
    return {
        "report": f"{len(rows) - len(failed)} done, failed: {failed}, not started: {skipped}"
    }

g = StateGraph(M)
g.add_node("summarise", summarise)
g.add_node("join", join)
g.add_conditional_edges(START, fan_out, ["summarise", "join"])
g.add_edge("summarise", "join")
app = g.compile()
for items in (["a", "b", "c"], ["a", "broken b", "c"], list("abcdefg"), []):
    print(items, "->", app.invoke({"items": items})["report"])`,
        out: `['a', 'b', 'c'] -> 3 done, failed: [], not started: 0
['a', 'broken b', 'c'] -> 2 done, failed: [1], not started: 0
['a', 'b', 'c', 'd', 'e', 'f', 'g'] -> 4 done, failed: [], not started: 3
[] -> 0 done, failed: [], not started: 0`,
        notes: [
          { t: "p", text: "A worker that raises ends the whole run. So expected errors become results." },
          {
            t: "p",
            text: "An empty list would end the graph without a report. The router returns `join` in that case."
          },
          { t: "p", text: "The report says what was cut. A cap that nobody hears about is missing data." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the plan that spawned two hundred workers",
      body: [
        {
          t: "p",
          text: "A document-generation agent plans sections and fans out one worker per section with `Send`. For most inputs it produces four or five. For one unusual input the planner returns two hundred and three sections, and the system makes two hundred and three model calls in a single superstep."
        },
        {
          t: "p",
          text: "Nothing malfunctioned: the planner produced a list, the router turned each entry into a `Send`, and the runtime ran them. The recursion limit is no help because this is **one** superstep however wide, and no component between the plan and the workers has an opinion about the count."
        },
        {
          t: "p",
          text: "The immediate fix is a slice where the list is built. The better version rejects the plan and asks the orchestrator for a shorter one, because truncating silently drops work the planner thought was necessary — and a plan with two hundred sections is usually a sign the planner misunderstood the task rather than that the task is large. Either way the bound belongs with whoever decides the count, since a worker cannot know how many siblings it has."
        }
      ]
    }
  ],
  takeaways: [
    "**`Send` fans out a count decided at runtime from state.**",
    "**A static parallel fan-out has a count fixed when you write the graph.**",
    "**A worker receives its own state, not the parent's** — it saw only the keys it was sent.",
    "**So `Send` is an isolation boundary**, and a worker's input is a declared interface.",
    "**The isolation is one-directional** — the return value merges through the parent's reducers.",
    "**The gathered key must have a reducer** or the fan-in raises `InvalidUpdateError`.",
    "**Map-reduce is where 8.3's rule is unavoidable**, since the point is N concurrent writes.",
    "**So the commonest silent reducer bug announces itself here.**",
    "**The results arrive in the order of the `Send` list**, not in the order of finishing.",
    "**Pass an index with each `Send` if the position has a meaning**: it also shows a missing result.",
    "**Nothing bounds the fan-out**, and in an orchestrator-worker the list is model output.",
    "**The recursion limit does not help** — this is one superstep, however wide.",
    "**The cap belongs in the node that builds the `Send` list**, as a slice or a rejected plan.",
    "**A worker cannot know how many siblings it has**, so the bound must live with whoever decides."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "What does a worker fanned out with Send(\"write\", {\"section\": s}) receive as its state?",
        options: [
          "The parent state with 'section' added",
          "Only {'section': s}, its whole state",
          "The parent state filtered by its schema",
          "Empty state; the payload is an argument"
        ],
        answer: 1,
        why: "Measured by having a worker report its keys: fanning out from a state containing a secret, the worker saw only the key it was sent. That makes Send an isolation boundary as well as a fan-out — each worker's input is a declared interface rather than everything in scope, which is a real difference from a normal edge where a node receives the whole state."
      },
      {
        stem: "Why is a missing reducer impossible to overlook in a map-reduce graph?",
        options: [
          "Send validates the target schema at compile time",
          "N concurrent writes to one key raise at once",
          "Workers cannot write to shared keys at all",
          "The runtime adds a list reducer for Send targets"
        ],
        answer: 1,
        why: "Elsewhere a missing reducer is silent on a sequential path and only fails once a parallel branch exists. Map-reduce has no sequential version: the whole point is several workers writing the gathered key in one superstep, so the runtime immediately has multiple values and no merge rule, and it says so with the remedy in the message."
      },
      {
        stem: "Four Send workers finish in the order 3, 1, 0, 2. In which order does operator.add join their results?",
        options: [
          "3, 1, 0, 2, because each result is added when it arrives",
          "0, 1, 2, 3, the order of the list of Sends",
          "It differs from run to run",
          "Alphabetically, sorted by the text of the results"
        ],
        answer: 1,
        why: "The updates of a step are collected first and then applied in a fixed order. For Send tasks that is their position in the list. If the position has a meaning, still pass an index: it makes the order visible in the code and shows when a result is missing."
      },
      {
        stem: "An orchestrator's plan produces 203 sections and the graph makes 203 model calls in one superstep. What prevents this?",
        options: [
          "The recursion limit, once set lower",
          "Nothing built in; cap the Send list",
          "A concurrency setting on the worker",
          "The checkpointer's size limit"
        ],
        answer: 1,
        why: "A wide fan-out is still one superstep, so the recursion limit never sees it, and no component between the plan and the workers has an opinion about the count. Since the list is model output in an orchestrator-worker pattern, the bound has to be applied where the list is constructed — by slicing, or better by rejecting an implausible plan, since a 203-section plan usually means the planner misunderstood the task."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Map-reduce with Send",
    questions: [
      {
        level: "core",
        q: "What does Send give you that a parallel edge does not?",
        strong: "A strong answer names both the dynamic count and the isolation.",
        answer: [
          { t: "p", text: "Two things. A count decided at runtime, and an isolated input per worker." },
          {
            t: "p",
            text: "The count is the obvious one: a statically wired fan-out has as many branches as you typed, and Send produces one worker per entry in a list that comes from the state. That is what makes an orchestrator-worker pattern possible at all — the orchestrator decides how many workers after it has seen the input."
          },
          {
            t: "p",
            text: "The isolation is the one people miss. The second argument to Send is the worker's whole state, not the parent's state with extras. I verified that by having a worker report its keys while fanning out from a state containing a secret — the worker saw only the key it was passed."
          },
          {
            t: "p",
            text: "So each worker's input is a declared interface rather than everything that happens to be in scope, which makes workers testable in isolation and keeps the parent's state out of N parallel copies. The return path is normal, though — the worker's update merges through the parent's reducers."
          }
        ]
      },
      {
        level: "advanced",
        q: "What would you be careful about in a map-reduce graph?",
        strong: "A strong answer bounds the fan-out and knows the order.",
        answer: [
          {
            t: "p",
            text: "The fan-out size, mainly, because nothing in the framework bounds it and the list is often model output."
          },
          {
            t: "p",
            text: "In an orchestrator-worker pattern the worker count is whatever the planner returned. A plan with two hundred sections produces two hundred workers, each potentially a model call, in a single superstep. The recursion limit does not help, because however wide it is, it is one step."
          },
          {
            t: "p",
            text: "So the cap goes in the node that builds the Send list — a slice at minimum. Better is to reject an implausible plan and ask for a shorter one, because truncating silently drops work the planner thought was needed, and a two-hundred-section plan usually means the planner misread the task rather than that the task is large."
          },
          {
            t: "p",
            text: "The second thing is the result order. The updates of a step are applied in the order of the Send list, not of finishing, so the result is repeatable. If the position means something I still pass an index, because then the join can also see that one result is missing."
          },
          {
            t: "p",
            text: "The reducer is the one thing map-reduce gets right for free, in a sense: a missing one fails immediately rather than silently, because the pattern has no sequential version where it could hide."
          }
        ]
      },
      {
        level: "core",
        q: "How would you handle a worker failing in a map-reduce graph?",
        strong: "A strong answer keeps partial results rather than failing the batch.",
        answer: [
          {
            t: "p",
            text: "By catching inside the worker and returning a result that records the failure, rather than letting it propagate. One worker that raises ends the run before the gather node. Without a checkpointer the other nineteen results are lost, and with one they only come back after a resume."
          },
          {
            t: "p",
            text: "So the worker returns something shaped like a result either way: the output, or a marker with the error and the item that failed. That goes through the parent's reducer like any other update, and the gather node then sees nineteen successes and one failure and can decide."
          },
          {
            t: "p",
            text: "The decision belongs in the gather node because that is the only place that knows the ratio. One failure out of twenty might be acceptable and ten out of twenty almost certainly is not, and a worker cannot see either number — it does not even know how many siblings it has."
          },
          {
            t: "p",
            text: "A retry policy on the worker node helps for transient failures, with the caveat that the default deny-list excludes TimeoutError, so it needs an explicit retry_on. And because a retried node re-runs from the top, the worker wants to be a single call with no preamble."
          },
          {
            t: "p",
            text: "What I would avoid is retrying the whole fan-out. Re-running twenty workers because one failed repeats nineteen successful model calls, and with Send the re-fan is as cheap to get wrong as it is to write."
          }
        ]
      }
    ]
  }
});
