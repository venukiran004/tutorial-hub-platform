EC.receiveLesson({
  id: "8.6",
  lede: "Two nodes running in parallel both saw `counter=0`. Neither saw the other's update, and the node after them saw `counter=2` — both increments applied together. That is the **superstep**: read a consistent snapshot, run every node scheduled for that step against it, apply all the updates at the end. It explains why reducers exist, why a parallel node cannot depend on a sibling's output, and why the sequence of a graph is **data** rather than shape — `add_edge('a', 'b')` is a row in a list, which is the entire reason you can add one that points backwards.",
  objectives: [
    "Describe START and END and what an edge means",
    "Demonstrate that parallel nodes see the same input state",
    "State the superstep model in one sentence",
    "Make a join run exactly once, whatever the length of its branches",
    "Connect the edge-as-data representation to what a graph can do"
  ],
  prerequisites: ["8.3", "8.5"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "sentinels",
      text: "START, END and a normal edge",
      sub: "Sentinels, not nodes"
    },
    {
      kind: "flow",
      title: "START and END are sentinels, and only one of them is required",
      caption: "**Nothing executes for either** — they mark where the runtime begins and where a path terminates. And the asymmetry is worth knowing: 8.9 shows that **a graph without an edge from `START` fails to compile**, because the runtime needs to know where to begin, **and a node without a path to `END` compiles fine.** So an unreachable dead end is a construction you can build and run, and the only thing that will tell you is the drawing.",
      cols: 3,
      nodes: [
        { id: "s", label: "START", sub: "a sentinel, not a node", tone: "violet" },
        { id: "e", label: "END", sub: "also a sentinel", tone: "violet" },
        {
          id: "r",
          label: "No edge from START: will not compile",
          sub: "the runtime needs a beginning",
          tone: "good"
        },
        { id: "n", label: "No path to END: compiles fine", sub: "a dead end you can run", tone: "crit" },
        { id: "d", label: "Only the drawing will tell you", sub: "8.9's renderer", tone: "teal" }
      ],
      edges: [["s", "r"], ["e", "n"], ["n", "d"]],
      t: "diagram",
      id: "dg-8_6-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "A linear graph (executed)",
      code: `import operator
from typing import Annotated, TypedDict
from langgraph.graph import END, START, StateGraph

class S(TypedDict):
    counter: Annotated[int, operator.add]
    log: Annotated[list[str], operator.add]

def say(name):
    return lambda state: {"log": [name]}

g = StateGraph(S)
for name in "abc":
    g.add_node(name, say(name))
g.add_edge(START, "a")
g.add_edge("a", "b")
g.add_edge("b", "c")
g.add_edge("c", END)
print(g.compile().invoke({"log": []})["log"])`,
      out: "['a', 'b', 'c']",
      caption: "An edge from `START` says *this runs first*. The edge to `END` is optional: a path without a next node simply stops."
    },
    {
      t: "p",
      text: "`START` and `END` are sentinels rather than nodes — nothing executes for them. 8.9 shows that a graph without an edge from `START` fails to compile, because the runtime needs to know where to begin, and that a node without a path to `END` compiles fine."
    },
    {
      t: "h2",
      n: "02",
      id: "superstep",
      text: "The superstep",
      sub: "Two parallel nodes see the same input state"
    },
    {
      kind: "timeline",
      title: "The superstep: a consistent snapshot, then one commit",
      caption: "Two parallel nodes **both saw `counter=0`**. Neither saw the other's update, and the node after them saw **`counter=2`** — both increments applied together by the reducer. Read a snapshot, run everything scheduled, commit once.",
      span: 3,
      tick: 1,
      unit: "supersteps",
      lanes: [
        { label: "node_a", bars: [[1, 2, "reads 0, writes +1", "good"]] },
        { label: "node_b", bars: [[1, 2, "reads 0, writes +1", "good"]] },
        { label: "the reducer", bars: [[2, 2.4, "merges", "violet"]] },
        { label: "node_c", bars: [[2.4, 3, "reads counter=2", "accent"]] }
      ],
      t: "diagram",
      id: "dg-8_6-02-0"
    },
    {
      t: "code",
      lang: "python",
      title: "Both increment, and both report what they saw (executed)",
      code: `def count(name):
    return lambda state: {
        "counter": 1,
        "log": [f"{name} saw counter={state['counter']}"],
    }

g = StateGraph(S)
g.add_node("left", count("left"))
g.add_node("right", count("right"))
g.add_node("after", lambda state: {"log": [f"after saw counter={state['counter']}"]})
g.add_edge(START, "left")
g.add_edge(START, "right")
g.add_edge("left", "after")
g.add_edge("right", "after")
app = g.compile()
print(*app.invoke({"counter": 0, "log": []})["log"], sep="\\n")`,
      out: `left saw counter=0
right saw counter=0
after saw counter=2`,
      caption: "Neither parallel node saw the other's update. The next node saw both."
    },
    {
      t: "trace",
      kind: "state",
      title: "One superstep, two nodes",
      caption: "Both nodes get the same snapshot. Their updates are merged together, after both have finished.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 72, label: "START" },
          { id: "left", x: 228, y: 48, label: "left" },
          { id: "right", x: 228, y: 96, label: "right" },
          { id: "after", x: 412, y: 72, label: "after" },
          { id: "__end__", x: 595, y: 72, label: "END" }
        ],
        edges: [
          ["__start__", "left", "", false],
          ["__start__", "right", "", false],
          ["left", "after", "", false],
          ["right", "after", "", false],
          ["after", "__end__", "", false]
        ],
        width: 640,
        height: 144
      },
      runs: [
        {
          label: "",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["counter", null, "0", true], ["log", null, "[]", true]],
              next: ["left", "right"],
              note: ""
            },
            {
              label: "left + right",
              active: ["left", "right"],
              done: [],
              ups: [
                ["left", "{counter: 1, log: [left saw counter=0]}"],
                ["right", "{counter: 1, log: [right saw counter=0]}"]
              ],
              rows: [["counter", "0", "2", true], ["log", "[]", "[left saw counter=0, right saw counter=0]", true]],
              next: ["after"],
              note: "**Superstep 1.** Both read `counter = 0`. Each returns 1, and the reducer adds both."
            },
            {
              label: "after",
              active: ["after"],
              done: ["left", "right"],
              ups: [["after", "{log: [after saw counter=2]}"]],
              rows: [
                ["counter", "2", "2", false],
                [
                  "log",
                  "[left saw counter=0, right saw counter=0]",
                  "[left saw counter=0, right saw counter=0, after saw counter=2]",
                  true
                ]
              ],
              next: ["__end__"],
              note: "**Superstep 2.** `after` sees the merged state: `counter = 2`."
            }
          ]
        }
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "Read-all, compute-all, write-all",
      body: [
        {
          t: "p",
          text: "A superstep reads a consistent snapshot of the state, runs every node scheduled for that step against **that snapshot**, and applies all the resulting updates at the end of the step."
        },
        {
          t: "p",
          text: "That is the model to hold, and three earlier facts follow from it. It is why reducers exist (8.3) — two updates to one key arrive together and need a merge rule. It is why a parallel node cannot depend on a sibling's output. And it is why mutating the state in place is unreliable (8.5) — an in-place write happens outside the read-then-apply cycle."
        }
      ]
    },
    {
      t: "p",
      text: "It is also a borrowed idea rather than a LangGraph invention: the superstep comes from the Pregel model for large-scale graph processing, which is why LangGraph's runtime class is called `Pregel`. The property it buys is determinism — a node's view of the state does not depend on how fast its siblings ran."
    },
    { t: "h2", n: "03", id: "fanin", text: "Fan-in: wait for all, or run again", sub: "And runs once" },
    {
      kind: "flow",
      title: "Two branches of equal length: the join runs once",
      caption: "**The runtime waits for all of a node's incoming paths before running it, then runs it a single time against the merged state.** Which is the behaviour that makes 8.3's reducers necessary rather than optional — the merge happens before the node sees anything, so two branches writing the same key have already had to agree on how. And it is also why a fan-in is the construct that **forces** you to notice a missing reducer: the error arrives at the join, not at either branch.",
      cols: 3,
      nodes: [
        { id: "a", label: "Branch a completes", sub: "writes its keys", tone: "accent" },
        { id: "b", label: "Branch b completes", sub: "writes its keys", tone: "accent" },
        { id: "w", label: "The runtime waits for both", sub: "then merges", tone: "violet" },
        { id: "o", label: "The join runs ONCE", sub: "not twice", tone: "good" },
        { id: "r", label: "So the reducer ran first", sub: "which is why 8.3 is mandatory", tone: "teal" }
      ],
      edges: [["a", "w"], ["b", "w"], ["w", "o"], ["o", "r"]],
      t: "diagram",
      id: "dg-8_6-03-2"
    },
    {
      t: "p",
      text: "In the example, `after` ran once. That is because both branches ended in the **same superstep**. A node runs in the next step whenever *any* of its incoming edges fires. If one branch is longer, the edges fire in different steps, and the join runs **twice**."
    },
    {
      t: "code",
      lang: "python",
      title: "Branches of different length (executed)",
      code: `def diamond(join):
    g = StateGraph(S)
    for name in ("short", "long1", "long2"):
        g.add_node(name, say(name))
    g.add_edge(START, "short")
    g.add_edge(START, "long1")
    g.add_edge("long1", "long2")
    if join == "defer":
        g.add_node(
            "join", say("join"), defer=True
        )  # 3. runs when nothing else is left to do
    else:
        g.add_node("join", say("join"))
    if join == "list":
        g.add_edge(
            ["short", "long2"], "join"
        )  # 2. one edge with two sources: wait for both
    else:
        g.add_edge("short", "join")
        g.add_edge("long2", "join")  # 1. two separate edges
    return g.compile()

for join in ("two edges", "list", "defer"):
    print(f"{join:10}", diamond(join).invoke({"counter": 0, "log": []})["log"])`,
      out: `two edges  ['long1', 'short', 'join', 'long2', 'join']
list       ['long1', 'short', 'long2', 'join']
defer      ['long1', 'short', 'long2', 'join']`,
      caption: "With two separate edges the join ran twice. In a real graph that is two answers, two emails or two payments."
    },
    {
      t: "trace",
      kind: "state",
      title: "Why the join runs twice",
      caption: "Choose how the join is connected. The three nodes before it are the same.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 72, label: "START" },
          { id: "short", x: 228, y: 48, label: "short" },
          { id: "long1", x: 228, y: 96, label: "long1" },
          { id: "long2", x: 412, y: 48, label: "long2" },
          { id: "join", x: 412, y: 96, label: "join" },
          { id: "__end__", x: 595, y: 72, label: "END" }
        ],
        edges: [
          ["__start__", "long1", "", false],
          ["__start__", "short", "", false],
          ["long1", "long2", "", false],
          ["long2", "join", "", false],
          ["short", "join", "", false],
          ["join", "__end__", "", false]
        ],
        width: 640,
        height: 144
      },
      runs: [
        {
          label: "two separate edges",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["counter", null, "0", true], ["log", null, "[]", true]],
              next: ["long1", "short"],
              note: ""
            },
            {
              label: "long1 + short",
              active: ["long1", "short"],
              done: [],
              ups: [["long1", "{log: [long1]}"], ["short", "{log: [short]}"]],
              rows: [["counter", "0", "0", false], ["log", "[]", "[long1, short]", true]],
              next: ["join", "long2"],
              note: "`short` is done, and its edge already points to `join`."
            },
            {
              label: "join + long2",
              active: ["join", "long2"],
              done: ["long1", "short"],
              ups: [["join", "{log: [join]}"], ["long2", "{log: [long2]}"]],
              rows: [["counter", "0", "0", false], ["log", "[long1, short]", "[long1, short, join, long2]", true]],
              next: ["join"],
              note: "`join` runs for the first time, **next to** `long2`."
            },
            {
              label: "join",
              active: ["join"],
              done: ["long1", "short", "join", "long2"],
              ups: [["join", "{log: [join]}"]],
              rows: [
                ["counter", "0", "0", false],
                ["log", "[long1, short, join, long2]", "[long1, short, join, long2, join]", true]
              ],
              next: ["__end__"],
              note: "Now `long2` has finished, and its edge fires as well. `join` runs a second time."
            }
          ]
        },
        {
          label: "one edge with a list",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["counter", null, "0", true], ["log", null, "[]", true]],
              next: ["long1", "short"],
              note: ""
            },
            {
              label: "long1 + short",
              active: ["long1", "short"],
              done: [],
              ups: [["long1", "{log: [long1]}"], ["short", "{log: [short]}"]],
              rows: [["counter", "0", "0", false], ["log", "[]", "[long1, short]", true]],
              next: ["long2"],
              note: ""
            },
            {
              label: "long2",
              active: ["long2"],
              done: ["long1", "short"],
              ups: [["long2", "{log: [long2]}"]],
              rows: [["counter", "0", "0", false], ["log", "[long1, short]", "[long1, short, long2]", true]],
              next: ["join"],
              note: "`short` is done, but the edge has two sources. `join` keeps waiting."
            },
            {
              label: "join",
              active: ["join"],
              done: ["long1", "short", "long2"],
              ups: [["join", "{log: [join]}"]],
              rows: [
                ["counter", "0", "0", false],
                ["log", "[long1, short, long2]", "[long1, short, long2, join]", true]
              ],
              next: ["__end__"],
              note: "Both sources have finished. `join` runs once."
            }
          ]
        }
      ]
    },
    {
      t: "callout",
      kind: "warn",
      title: "Choose the kind of join",
      body: [
        {
          t: "p",
          text: "Use `add_edge([a, b], join)` when **both** branches always run. Use `defer=True` when some of them may be skipped, or when the number of branches is decided at run time. Two separate edges are right only if running the join once per arrival is what you want."
        },
        {
          t: "p",
          text: "The list form has its own trap: if a router skips one of the sources, the join waits for an arrival that never comes, and the run ends **without** it. Lesson 8.7 shows that."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "data",
      text: "The sequence is data, not shape",
      sub: "Which is the point of the whole module"
    },
    {
      kind: "flow",
      title: "Four add_edge calls against one expression, for a sequence with no branches",
      caption: "**The honest cost is visible in that comparison**: the graph version of a linear sequence is four `add_edge` calls plus a schema, against one `|` expression. **Which is why 8.1's rule stands** — the sequence being data rather than shape buys you the ability to inspect and modify it, and on a chain with no cycle, no branch and no pause there is nothing to inspect that you did not just write.",
      cols: 3,
      nodes: [
        { id: "c", label: "a | b | c", sub: "one expression", tone: "good" },
        { id: "g", label: "Four add_edge calls plus a schema", sub: "the same sequence", tone: "warn" },
        { id: "d", label: "The sequence becomes data", sub: "inspectable, modifiable", tone: "violet" },
        { id: "n", label: "With nothing to inspect", sub: "on a linear chain", tone: "crit" },
        { id: "r", label: "So 8.1's rule stands", sub: "pay for one of the three", tone: "teal" }
      ],
      edges: [["c", "g"], ["g", "d"], ["d", "n"], ["n", "r"]],
      t: "diagram",
      id: "dg-8_6-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "Two ways to express a pipeline (executed)",
      code: `from langchain_core.runnables import RunnableLambda

chain = RunnableLambda(lambda x: x + 1) | (
    lambda x: x * 2
)  # the sequence IS the expression
print(chain.invoke(3))

print(sorted(app.builder.edges))  # the sequence is data`,
      out: `8
[('__start__', 'left'), ('__start__', 'right'), ('left', 'after'), ('right', 'after')]`,
      caption: "The edges are data that the runtime reads at each step."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Which is 8.1's difference, made concrete",
      body: [
        {
          t: "p",
          text: "In the chain, the sequence is the structure of the expression — fixed when the `|` operators are evaluated. In the graph, the sequence is a collection of `(from, to)` pairs the runtime consults as it goes."
        },
        {
          t: "p",
          text: "So you can add a pair that points backwards, giving a cycle. You can compute the next pair from state, giving a conditional branch (8.7). And you can stop between steps and write the state down, giving a pause (9.x). All three of 8.1's requirements are consequences of representing control flow as data."
        }
      ]
    },
    {
      t: "p",
      text: "The honest cost is also visible in that comparison: four lines of `add_edge` against one expression, plus a schema. Which is why 8.1's rule stands — pay that only when you need at least one of the three."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Expecting a parallel node to see its sibling's update",
      body: [
        {
          t: "p",
          text: "Two nodes scheduled in the same superstep both read the same snapshot of state. A node written as if it could read what its parallel sibling just wrote receives the old value, and the bug appears only when the graph runs those nodes together."
        },
        {
          t: "p",
          text: "If a node needs another node's output, put an edge between them so they run in different supersteps; use a reducer for values several parallel nodes contribute to."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Measure the superstep",
      difficulty: "core",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "Build a graph with three sources that need one, two and three steps, and a `report` node that must run **exactly once**. Compare separate edges, one edge with a list, and `defer=True`."
        }
      ],
      requirements: [
        "Count the runs of `report` for each version",
        "Count the supersteps",
        "Say which version survives a skipped source"
      ],
      hint: "`stream_mode=\"values\"` gives one item per superstep, plus one for the input.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# three sources of different length, and a join that must run exactly once
def build(join):
    g = StateGraph(S)
    paths = {"web": 1, "wiki": 2, "files": 3}
    ends = []
    for name, length in paths.items():
        prev = START
        for i in range(length):
            node = f"{name}{i + 1}"
            g.add_node(node, say(node))
            g.add_edge(prev, node)
            prev = node
        ends.append(prev)
    g.add_node("report", say("report"), defer=(join == "defer"))
    if join == "list":
        g.add_edge(ends, "report")
    else:
        for e in ends:
            g.add_edge(e, "report")
    return g.compile()

for join in ("separate", "list", "defer"):
    log = build(join).invoke({"counter": 0, "log": []})["log"]
    steps = (
        sum(
            1
            for _ in build(join).stream({"counter": 0, "log": []}, stream_mode="values")
        )
        - 1
    )
    print(f"{join:9} report ran {log.count('report')} times, {steps} supersteps")`,
        out: `separate  report ran 3 times, 4 supersteps
list      report ran 1 times, 4 supersteps
defer     report ran 1 times, 4 supersteps`,
        notes: [
          { t: "p", text: "With separate edges the report ran once per arrival: three times." },
          {
            t: "p",
            text: "The list form and `defer=True` both give one run. They differ when a source is skipped: the list form then never runs, the deferred node still does."
          },
          {
            t: "p",
            text: "Count how often a join runs in a test. A join that runs twice gives no error, only a wrong result or a double side effect."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the parallel node that needed its sibling's answer",
      body: [
        {
          t: "p",
          text: "A graph fans out to two nodes: one fetches documents, the other summarises them. The summariser consistently sees an empty document list. Both nodes are correct in isolation and both have passing unit tests."
        },
        {
          t: "p",
          text: "They are in the same superstep, so the summariser ran against a snapshot taken before the fetcher's update was applied. There is no race and no timing dependency to tune — the behaviour is deterministic and will never work, which is better than a flaky version of the same bug."
        },
        {
          t: "p",
          text: "The fix is to make the dependency explicit in the topology: an edge from fetch to summarise, so they occupy consecutive supersteps. The general rule is that parallel edges express independence, and two nodes where one reads what the other writes are not independent — so a fan-out is a claim about your nodes that the runtime will take literally."
        }
      ]
    }
  ],
  takeaways: [
    "**`START` and `END` are sentinels, not nodes.**",
    "**Both parallel nodes saw `counter=0`** — neither saw the other's update.",
    "**The following node saw `counter=2`**, both increments applied together.",
    "**The superstep: read a snapshot, run every scheduled node against it, apply all updates at the end.**",
    "**Read-all, compute-all, write-all.**",
    "**Which is why reducers exist** — two updates to one key arrive together and need a merge rule.",
    "**And why a parallel node cannot depend on a sibling's output.**",
    "**And why in-place mutation is unreliable** — it happens outside the cycle (8.5).",
    "**The model is Pregel's**, which is why LangGraph's runtime class has that name.",
    "**It buys determinism**: a node's view does not depend on how fast its siblings ran.",
    "**A join with separate edges runs once per superstep in which an edge arrives.** For exactly one run use `add_edge([a, b], join)` or `defer=True`.",
    "**A chain's sequence is an expression's structure; a graph's is a list of `(from, to)` pairs.**",
    "**So a pair can point backwards, be computed from state, or be paused between** — 8.1's three requirements.",
    "**Parallel edges are a claim of independence** that the runtime takes literally."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Two parallel nodes each increment a counter that starts at 0 and each report the value they read. What do they report?",
        options: [
          "0 and 1, in scheduling order",
          "Both 0: one shared snapshot",
          "Both 1, as updates apply at once",
          "Nondeterministic, set by timing"
        ],
        answer: 1,
        why: "A superstep reads a consistent snapshot, runs all the nodes scheduled for that step against it, and applies the updates at the end. Neither node can observe the other's write, and the behaviour is deterministic rather than timing-dependent — which is better than a flaky version of the same constraint, because a node that depends on a sibling's output will never work rather than working intermittently."
      },
      {
        stem: "Why can a node not depend on a parallel sibling's output?",
        options: [
          "Nodes run in separate processes with no shared memory",
          "Both read one snapshot; the sibling's update is absent",
          "The reducer has not yet been applied to the key",
          "It can, provided the key has a reducer declared"
        ],
        answer: 1,
        why: "Parallel edges place both nodes in one superstep, and the superstep's read happens before either node's write is applied. Making the dependency work requires making it explicit in the topology — an edge from one to the other, so they occupy consecutive supersteps. A fan-out is a claim that the nodes are independent, which the runtime takes literally."
      },
      {
        stem: "Two parallel branches start at START. One has one node, the other two. Both have their own edge to `join`. How many times does `join` run?",
        options: [
          "Twice, once per incoming edge",
          "Once, on the merged state",
          "Twice, unless the key has a reducer",
          "It depends on which finishes first"
        ],
        answer: 1,
        why: "A node runs in the step after any of its edges fires. The short branch arrives one step earlier, so `join` runs, and runs again when the long branch arrives. One edge with a list of sources waits for both, and `defer=True` waits until nothing else is left to run."
      },
      {
        stem: "What does it mean that a graph's sequence is “data rather than shape”?",
        options: [
          "Edges are stored inside the state object",
          "Edges are pairs read each step, so they can loop",
          "The graph can be serialised to JSON",
          "Node order is fixed at compile time from the schema"
        ],
        answer: 1,
        why: "In a chain the sequence is the structure of the expression, fixed when the pipe operators are evaluated. In a graph it is a collection the runtime consults as it goes, which is why an edge can point backwards (a cycle), be produced by a function reading state (a conditional branch), or be paused between (persistence). All three of a chain's limitations dissolve for the same reason."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "The superstep",
    questions: [
      {
        level: "core",
        q: "Explain LangGraph's superstep model.",
        strong: "A strong answer is one sentence plus its consequences.",
        answer: [
          {
            t: "p",
            text: "Read-all, compute-all, write-all. The runtime reads a consistent snapshot of the state, runs every node scheduled for that step against that snapshot, and applies all the resulting updates at the end of the step."
          },
          {
            t: "p",
            text: "The demonstration that makes it concrete: I put two nodes in parallel, both incrementing a counter from zero, and had each report the value it read. Both reported zero. The node after them saw two — both increments applied together."
          },
          {
            t: "p",
            text: "Three things follow from it. It is why reducers exist, because two updates to one key arrive together and the runtime needs a rule to merge them. It is why a parallel node cannot depend on a sibling's output. And it is why mutating state in place is unreliable, because an in-place write happens outside the read-then-apply cycle."
          },
          {
            t: "p",
            text: "The model is borrowed from Pregel, the large-scale graph processing system — which is why LangGraph's runtime class is called Pregel. What it buys is determinism: a node's view of the state does not depend on how fast its siblings ran."
          }
        ]
      },
      {
        level: "advanced",
        q: "A node in a parallel branch sees stale data. How do you fix it?",
        strong: "A strong answer makes the dependency explicit rather than tuning timing.",
        answer: [
          {
            t: "p",
            text: "By adding an edge, because the data is not stale — it does not exist yet from that node's perspective."
          },
          {
            t: "p",
            text: "If two nodes are in the same superstep, both run against a snapshot taken before either one's update is applied. So a summariser running in parallel with a fetcher will see an empty document list every single time. There is no race and no timing to tune."
          },
          {
            t: "p",
            text: "That determinism is actually the good news. The node will never work rather than working intermittently, which is much easier to diagnose than a flaky version of the same bug — and it means a passing test is a real signal."
          },
          {
            t: "p",
            text: "The fix is to put the dependency in the topology: an edge from fetch to summarise, so they occupy consecutive supersteps. What I would push back on is any attempt to make it work within the superstep — reading a shared object, mutating state in place, or ordering the nodes — because all of those are fighting the execution model."
          },
          {
            t: "p",
            text: "The framing I find useful is that a fan-out is a claim that the branches are independent, and the runtime takes that claim literally. Two nodes where one reads what the other writes are not independent, so expressing them as parallel is a modelling error rather than a configuration one."
          }
        ]
      },
      {
        level: "core",
        q: "When would you use parallel branches in a graph?",
        strong: "A strong answer treats parallelism as a claim about independence.",
        answer: [
          {
            t: "p",
            text: "When the branches are genuinely independent, because a fan-out is a claim of independence that the runtime takes literally."
          },
          {
            t: "p",
            text: "The clear cases are fetching from several sources at once — a dense retriever and a keyword retriever, or three APIs — where nothing one branch does affects another. Those collapse several supersteps into one and the latency is the slowest branch rather than the sum."
          },
          {
            t: "p",
            text: "What does not work is anything where one branch reads what another writes. Both run against the same snapshot, so the reader sees the pre-update value every time — deterministically, which is at least better than intermittently. That dependency has to be expressed as an edge so the nodes occupy consecutive supersteps."
          },
          {
            t: "p",
            text: "The other thing parallelism forces is a reducer decision on every key two branches might write. Without one the fan-in raises, which is the runtime refusing to guess — and it is a good prompt to think about whether list concatenation's scheduling-dependent order actually matters for that key."
          },
          {
            t: "p",
            text: "And I would be honest that the gain is usually latency rather than throughput. If each branch is a model call, running two in parallel halves the wall time and costs the same money."
          }
        ]
      }
    ]
  }
});
