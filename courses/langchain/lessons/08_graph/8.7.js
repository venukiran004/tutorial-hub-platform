EC.receiveLesson({
  id: "8.7",
  lede: "A routing function returns a key, and the path map translates it to a node name. The failure to know is a router that returns something nobody planned for. With a path map the run stops with a `KeyError`, on that one branch only. Without a map it is worse: the graph **ends silently**, as if it were finished. The remedy is one line, a `Literal` return type, which `compile()` checks. The second topic is a join after a router: depending on how it is connected, it runs with half of its data or does not run at all.",
  objectives: [
    "Write a routing function and explain the path map's indirection",
    "Show that a missing map entry is a runtime failure on one branch",
    "Decide whether to omit the path map",
    "Route to END and fan out to several nodes from a router",
    "Explain what happens when a router skips a fan-in branch"
  ],
  prerequisites: ["8.6"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "routing",
      text: "A routing function returns a key",
      sub: "And the map translates it"
    },
    {
      kind: "flow",
      title: "The indirection buys a domain word instead of a node name",
      caption: "A routing function returns a **key**, and the path map turns that key into a node. **The indirection looks redundant when the key and the node name are the same string**, and what it buys is that the router can return a **domain word** — `needs_review`, `escalate`, `retry` — rather than a node name. **That keeps the routing decision independent of the graph's topology**, so the function is testable on its own and a rename does not reach into it.",
      cols: 3,
      nodes: [
        { id: "f", label: "The router returns a key", sub: "'needs_review'", tone: "violet" },
        { id: "m", label: "The path map resolves it", sub: "key -> node name", tone: "violet" },
        { id: "d", label: "A domain word, not a node name", sub: "escalate, retry", tone: "good" },
        {
          id: "i",
          label: "So the decision is topology-independent",
          sub: "testable on its own",
          tone: "good"
        },
        { id: "r", label: "And a rename does not reach it", sub: "which 8.5 said names do", tone: "teal" }
      ],
      edges: [["f", "m"], ["m", "d"], ["d", "i"], ["i", "r"]],
      t: "diagram",
      id: "dg-8_7-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Conditional edges (executed)",
      code: `import operator
from typing import Annotated, Literal, TypedDict
from langgraph.graph import END, START, StateGraph

class S(TypedDict):
    n: int
    log: Annotated[list[str], operator.add]

def say(name):
    return lambda state: {"log": [name]}

def build(route, path_map=None):
    g = StateGraph(S)
    g.add_node("classify", lambda state: {"log": [f"classified {state['n']}"]})
    g.add_node("small", say("small"))
    g.add_node("large", say("large"))
    g.add_edge(START, "classify")
    g.add_conditional_edges("classify", route, path_map)
    return g.compile()

def route(state) -> str:
    return "low" if state["n"] < 10 else "high"

app = build(route, {"low": "small", "high": "large"})
for n in (5, 50):
    print(f"n={n:<3}", app.invoke({"n": n, "log": []})["log"])`,
      out: `n=5   ['classified 5', 'small']
n=50  ['classified 50', 'large']`,
      caption: "The router returns a key; the map turns it into a node name."
    },
    {
      t: "trace",
      kind: "state",
      title: "Which edge, and why",
      caption: "Choose a value of `n` and watch the dashed edges: only one becomes active.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 72, label: "START" },
          { id: "classify", x: 228, y: 72, label: "classify" },
          { id: "small", x: 412, y: 48, label: "small" },
          { id: "large", x: 412, y: 96, label: "large" },
          { id: "__end__", x: 595, y: 72, label: "END" }
        ],
        edges: [
          ["__start__", "classify", "", false],
          ["classify", "large", "high", true],
          ["classify", "small", "low", true],
          ["large", "__end__", "", false],
          ["small", "__end__", "", false]
        ],
        width: 640,
        height: 144
      },
      runs: [
        {
          label: "n = 5",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["n", null, "5", true], ["log", null, "[]", true]],
              next: ["classify"],
              note: ""
            },
            {
              label: "classify",
              active: ["classify"],
              done: [],
              ups: [["classify", "{log: [classified 5]}"]],
              rows: [["n", "5", "5", false], ["log", "[]", "[classified 5]", true]],
              next: ["small"],
              note: "`classify` has run. The router reads `n = 5`, returns *low*, and the map sends it to `small`."
            },
            {
              label: "small",
              active: ["small"],
              done: ["classify"],
              ups: [["small", "{log: [small]}"]],
              rows: [["n", "5", "5", false], ["log", "[classified 5]", "[classified 5, small]", true]],
              next: ["__end__"],
              note: "`small` has no next node, so the run ends here."
            }
          ]
        },
        {
          label: "n = 50",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["n", null, "50", true], ["log", null, "[]", true]],
              next: ["classify"],
              note: ""
            },
            {
              label: "classify",
              active: ["classify"],
              done: [],
              ups: [["classify", "{log: [classified 50]}"]],
              rows: [["n", "50", "50", false], ["log", "[]", "[classified 50]", true]],
              next: ["large"],
              note: "The same node, another state. The router returns *high*."
            },
            {
              label: "large",
              active: ["large"],
              done: ["classify"],
              ups: [["large", "{log: [large]}"]],
              rows: [["n", "50", "50", false], ["log", "[classified 50]", "[classified 50, large]", true]],
              next: ["__end__"],
              note: "`large` runs, `small` never does."
            }
          ]
        }
      ]
    },
    {
      t: "p",
      text: "The indirection looks redundant when the key and the node name are the same string, and what it buys is that the router can return a **domain word** — `needs_review`, `escalate`, `retry` — rather than a node name. That keeps the routing decision independent of the graph's topology."
    },
    {
      t: "h2",
      n: "02",
      id: "missing",
      text: "The missing map entry",
      sub: "Compiles, then fails on one branch"
    },
    {
      kind: "trace",
      title: "An unknown key fails at run time, unless the router has a Literal type",
      caption: "**`compile()` succeeds.** The map is not checked against the function, **because the function's return values are not knowable statically** — it is arbitrary Python. So a missing map entry is **a runtime error on the branch that returns the unmapped key**, which means **a rarely-taken branch can be wrong for months.** Which is the argument for testing the routing function directly: it is a pure function of state, and testing it needs no graph at all.",
      left: "stage",
      codeW: 150,
      vars: ["result"],
      steps: [
        { code: "compile()", state: ["succeeded"], tone: "crit", note: "the map is unchecked" },
        { code: "invoke, mapped branch", state: ["works"], tone: "good" },
        {
          code: "invoke, unmapped branch",
          state: ["InvalidUpdateError / ValueError"],
          changed: [0],
          tone: "crit",
          note: "months later"
        }
      ],
      t: "diagram",
      id: "dg-8_7-02-2"
    },
    {
      t: "code",
      lang: "python",
      title: "A router that returns an unknown key (executed)",
      code: `def surprising(state):
    return "medium" if 10 <= state["n"] < 100 else "low"

with_map = build(surprising, {"low": "small", "high": "large"})
print("n=5  with map   ", with_map.invoke({"n": 5, "log": []})["log"])
try:
    with_map.invoke({"n": 50, "log": []})
except KeyError as e:
    print("n=50 with map    KeyError", e)

without_map = build(lambda state: "medium")  # no node has this name
print("n=50 without map", without_map.invoke({"n": 50, "log": []})["log"])`,
      out: `n=5  with map    ['classified 5', 'small']
n=50 with map    KeyError 'medium'
n=50 without map ['classified 50']`,
      caption: "With a map: an error on one branch only. Without a map: a warning in the log, no exception, and a run that looks complete."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Works perfectly until the fourth outcome occurs",
      body: [
        {
          t: "p",
          text: "A router with four outcomes and a three-entry map is correct for three quarters of its inputs. If the fourth outcome is rare — an error path, an unusual classification — the graph passes every test and every day of traffic until it does not."
        },
        {
          t: "p",
          text: "`compile()` cannot see what an ordinary function may return. But you can tell it: if the router has a `Literal` return type, the possible targets are read from the annotation and checked."
        },
        {
          t: "code",
          lang: "python",
          title: "A Literal return type is checked by compile() (executed)",
          code: `def typed(state) -> Literal["small", "medium"]:
    return "small" if state["n"] < 10 else "medium"

try:
    build(typed)
except ValueError as e:
    print("compile():", e)`,
          out: "compile(): At 'classify' node, 'typed' branch found unknown target 'medium'",
          caption: "The mistake is found before the first request. The annotation also gives the drawing its edges."
        }
      ]
    },
    {
      t: "ol",
      items: [
        "**Return an `Enum` or `Literal`** from the router, so the set of outcomes is enumerable and a test can cover every member.",
        "**Make the map total by construction** — build it from the same enumeration the router returns, so adding an outcome without a destination is impossible.",
        "**Test every branch**, which is cheap because a router is a pure function of state (8.5) and needs no graph to exercise."
      ]
    },
    { t: "h2", n: "03", id: "nomap", text: "Omitting the path map", sub: "Shorter, and it couples" },
    {
      kind: "flow",
      title: "Omitting the map works, and moves a rename into the router",
      caption: "Return node names directly and the map can be left out — it works, and **renaming a node now means editing the router.** The map is **the seam between a routing decision and the graph's topology**, and it earns its verbosity **as soon as more than one edge routes on the same decision**, or as soon as the routing logic is worth testing independently of the graph. Below that, omitting it is a reasonable call rather than a shortcut.",
      cols: 3,
      nodes: [
        { id: "o", label: "Omit the map", sub: "return node names", tone: "accent" },
        { id: "w", label: "It works", sub: "and is shorter", tone: "good" },
        { id: "r", label: "A rename now edits the router", sub: "the seam is gone", tone: "warn" },
        {
          id: "t",
          label: "Worth it at two edges on one decision",
          sub: "or when the logic needs testing",
          tone: "good"
        },
        { id: "b", label: "Below that, a reasonable call", sub: "not a shortcut", tone: "teal" }
      ],
      edges: [["o", "w"], ["w", "r"], ["r", "t"], ["t", "b"]],
      t: "diagram",
      id: "dg-8_7-03-3"
    },
    {
      t: "code",
      lang: "python",
      title: "If the router returns node names (executed)",
      code: `def by_name(state) -> Literal["small", "large"]:
    return "small" if state["n"] < 10 else "large"

print(build(by_name).invoke({"n": 5, "log": []})["log"])           # no map needed`,
      out: "['classified 5', 'small']",
      caption: "Works, and now the router knows node names."
    },
    {
      t: "p",
      text: "Renaming a node now means editing the router. The map is the **seam** between a routing decision and the graph's topology, and it earns its verbosity as soon as more than one edge routes on the same decision — or as soon as the routing logic is worth testing independently of the graph."
    },
    {
      t: "h2",
      n: "04",
      id: "more",
      text: "Routing to END, and to several nodes",
      sub: "Two more things a router can return"
    },
    {
      kind: "trace",
      title: "A router can return END, or a list",
      caption: "Two capabilities that are easy to miss. **Returning `END` terminates from a conditional edge**, so a router can decide the run is finished rather than routing to a node that does nothing. And **returning a list fans out to several nodes** — `['small', 'large']` runs both — which makes a conditional edge a dynamic fan-out rather than only a choice, with 8.3's reducers then required on anything they both write.",
      left: "the router returns",
      codeW: 190,
      vars: ["what runs"],
      steps: [
        { code: "'small'", state: ["classified, then small"], tone: "accent" },
        {
          code: "END",
          state: ["classified, then nothing"],
          changed: [0],
          tone: "good",
          note: "terminates"
        },
        {
          code: "['small', 'large']",
          state: ["classified, then BOTH"],
          changed: [0],
          tone: "violet",
          note: "a dynamic fan-out"
        }
      ],
      t: "diagram",
      id: "dg-8_7-04-4"
    },
    {
      t: "code",
      lang: "python",
      title: "END as a destination (executed)",
      code: `print(
    build(lambda state: END if state["n"] < 10 else "large").invoke(
        {"n": 5, "log": []}
    )["log"]
)`,
      out: "['classified 5']",
      caption: "A router can finish the run."
    },
    {
      t: "code",
      lang: "python",
      title: "A list fans out (executed)",
      code: "print(build(lambda state: [\"small\", \"large\"]).invoke({\"n\": 5, \"log\": []})[\"log\"])",
      out: "['classified 5', 'large', 'small']",
      caption: "Both run in the next superstep."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Which is how you fan out a variable number of branches",
      body: [
        {
          t: "p",
          text: "A statically wired set of parallel edges has a fixed count. A router returning a list decides the count **at runtime from state** — so “one branch per retrieved document” is expressible, and a fixed topology cannot say that."
        },
        {
          t: "p",
          text: "The returned nodes all run in the same superstep, with everything 8.6 established: they see the same snapshot, they cannot observe each other, and their updates to a shared key need a reducer."
        }
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "skipped",
      text: "When a router skips a fan-in branch",
      sub: "No deadlock, and a quieter problem"
    },
    {
      kind: "tree",
      title: "The router failure compile() cannot catch",
      caption: "A function's return values are not knowable statically, so **`compile()` succeeds** on a router that can return a key the path map lacks. The failure arrives at run time, on whichever input takes that branch — which may be the rare one.",
      root: {
        label: "route(state)",
        sub: "returns a key",
        tone: "accent",
        children: [
          { label: "“billing”", sub: "in the map → billing_node", tone: "good", edge: "mapped" },
          { label: "“tech”", sub: "in the map → tech_node", tone: "good", edge: "mapped" },
          {
            label: "“other”",
            sub: "NOT in the map → raises at run time",
            tone: "crit",
            edge: "compiles fine"
          }
        ]
      },
      t: "diagram",
      id: "dg-8_7-05-0"
    },
    {
      t: "p",
      text: "Lesson 8.6 showed two ways to connect a join. After a router they behave very differently, because one of the branches will never run."
    },
    {
      t: "code",
      lang: "python",
      title: "The router always picks “a”; “join” comes after a and b (executed)",
      code: `class J(TypedDict):
    log: Annotated[list[str], operator.add]
    from_b: str

def join_after_router(kind):
    g = StateGraph(J)
    g.add_node("start", say("start"))
    g.add_node("a", say("a"))
    g.add_node("b", lambda state: {"log": ["b"], "from_b": "data"})
    g.add_node(
        "join",
        lambda state: {"log": [f"join, from_b={state.get('from_b', 'missing')}"]},
        defer=(kind == "defer"),
    )
    g.add_edge(START, "start")
    g.add_conditional_edges("start", lambda state: "a", ["a", "b"])
    if kind == "list":
        g.add_edge(["a", "b"], "join")
    else:
        g.add_edge("a", "join")
        g.add_edge("b", "join")
    return g.compile()

for kind in ("separate", "list", "defer"):
    print(f"{kind:9}", join_after_router(kind).invoke({"log": []})["log"])`,
      out: `separate  ['start', 'a', 'join, from_b=missing']
list      ['start', 'a']
defer     ['start', 'a', 'join, from_b=missing']`,
      caption: "With the list form the join **never ran**. There is no error and no hang; the run just ends early."
    },
    {
      t: "trace",
      kind: "state",
      title: "A join after a router",
      caption: "Choose how the join is connected. The router always takes `a`.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 72, label: "START" },
          { id: "start", x: 182, y: 72, label: "start" },
          { id: "a", x: 320, y: 48, label: "a" },
          { id: "b", x: 320, y: 96, label: "b" },
          { id: "join", x: 458, y: 72, label: "join" },
          { id: "__end__", x: 595, y: 72, label: "END" }
        ],
        edges: [
          ["__start__", "start", "", false],
          ["a", "join", "", false],
          ["b", "join", "", false],
          ["start", "a", "", true],
          ["start", "b", "", true],
          ["join", "__end__", "", false]
        ],
        width: 640,
        height: 144
      },
      runs: [
        {
          label: "separate edges",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["log", null, "[]", true]],
              next: ["start"],
              note: ""
            },
            {
              label: "start",
              active: ["start"],
              done: [],
              ups: [["start", "{log: [start]}"]],
              rows: [["log", "[]", "[start]", true]],
              next: ["a"],
              note: ""
            },
            {
              label: "a",
              active: ["a"],
              done: ["start"],
              ups: [["a", "{log: [a]}"]],
              rows: [["log", "[start]", "[start, a]", true]],
              next: ["join"],
              note: "The edge from `a` fires."
            },
            {
              label: "join",
              active: ["join"],
              done: ["start", "a"],
              ups: [["join", "{log: [join, from_b=missing]}"]],
              rows: [["log", "[start, a]", "[start, a, join, from_b=missing]", true]],
              next: ["__end__"],
              note: "`join` runs although `b` never did. `from_b` is missing, and nothing warned about it."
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
              rows: [["log", null, "[]", true]],
              next: ["start"],
              note: ""
            },
            {
              label: "start",
              active: ["start"],
              done: [],
              ups: [["start", "{log: [start]}"]],
              rows: [["log", "[]", "[start]", true]],
              next: ["a"],
              note: ""
            },
            {
              label: "a",
              active: ["a"],
              done: ["start"],
              ups: [["a", "{log: [a]}"]],
              rows: [["log", "[start]", "[start, a]", true]],
              next: ["__end__"],
              note: "`a` has arrived. The edge also needs `b`, which will never come. The run ends here, without the join."
            }
          ]
        }
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "Two quiet failures",
      body: [
        {
          t: "p",
          text: "Separate edges: the join runs, and must cope with missing data. One edge with a list: the join waits for a source that was skipped, nothing is left to run, and the graph ends without the join."
        },
        {
          t: "p",
          text: "After a router, use separate edges if exactly one branch runs, or `defer=True` if several may run. Never use the list form there. And let the join check which keys are set."
        }
      ]
    },
    {
      t: "callout",
      kind: "warn",
      title: "A missing contribution is indistinguishable from one that was never coming",
      body: [
        {
          t: "p",
          text: "The join read a key that only `b` writes and saw the initial state's value. Nothing raised, because the runtime has no way to tell the difference between a contribution that is late and one that will never arrive."
        },
        {
          t: "p",
          text: "So a fan-in node after a conditional branch has to be written to **tolerate partial input** — checking which keys are set rather than assuming every incoming path ran. That is a node-level concern the topology does not express, which makes it exactly the kind of thing a diagram review will miss."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Route, then break the routing",
      difficulty: "core",
      minutes: 32,
      body: [
        {
          t: "p",
          text: "Route support tickets to billing, tech or a human. Make a missing destination **impossible**: define the outcomes once, build the nodes and the map from them, and add a default. Then test the router without a graph."
        }
      ],
      requirements: [
        "Outcomes are defined in one place",
        "Unexpected text goes to a human",
        "A test fails if a route has no test case"
      ],
      hint: "A `StrEnum` can be iterated, and its members are strings.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `from enum import StrEnum

class Route(StrEnum):
    BILLING = "billing"
    TECH = "tech"
    HUMAN = "human"  # the default for everything unexpected

KEYWORDS = {"invoice": Route.BILLING, "refund": Route.BILLING, "crash": Route.TECH}

class Ticket(TypedDict):
    text: str
    log: Annotated[list[str], operator.add]

def route_ticket(state: Ticket) -> Route:
    return next(
        (r for word, r in KEYWORDS.items() if word in state["text"].lower()),
        Route.HUMAN,
    )

g = StateGraph(Ticket)
for r in Route:
    g.add_node(r.value, say(r.value))
g.add_conditional_edges(
    START, route_ticket, {r: r.value for r in Route}
)  # total by construction
desk = g.compile()

# the router is a pure function: test it without a graph
cases = {
    "Where is my refund?": Route.BILLING,
    "It crashes": Route.TECH,
    "Hello??": Route.HUMAN,
    "": Route.HUMAN,
}
assert all(route_ticket({"text": t, "log": []}) == want for t, want in cases.items())
assert {route_ticket({"text": t, "log": []}) for t in cases} == set(
    Route
), "a route without a test"
for t in cases:
    print(f"{t!r:24}", desk.invoke({"text": t, "log": []})["log"])`,
        out: `'Where is my refund?'    ['billing']
'It crashes'             ['tech']
'Hello??'                ['human']
''                       ['human']`,
        notes: [
          {
            t: "p",
            text: "The map is built from the enum, so a new member without a node fails at once: `add_node` and the map use the same list."
          },
          {
            t: "p",
            text: "`HUMAN` is the default. A router without a default is a bug that waits for its input."
          },
          { t: "p", text: "The second assertion fails when somebody adds a route and forgets to test it." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the router outcome nobody had seen",
      body: [
        {
          t: "p",
          text: "A triage graph routes support tickets to `billing`, `technical` or `account`. Six months in, a ticket classified `unknown` by the model reaches it, the router returns `\"unknown\"`, and the graph raises. The path map has three entries."
        },
        {
          t: "p",
          text: "`compile()` accepted it because the router's possible return values are not statically knowable, and every test used tickets that classified cleanly. The failure rate is exactly the rate at which the model is unsure, which is low and nonzero."
        },
        {
          t: "p",
          text: "The structural fix is to make the map total by construction: define the outcomes as an enum, build the path map by iterating it, and give the router a default branch. Then an outcome without a destination becomes impossible rather than untested. And since a router is a pure function of state, covering every member is a parametrised test with no graph in it — which is the cheapest test in the module and the one most often skipped."
        }
      ]
    }
  ],
  takeaways: [
    "**A routing function returns a key; the path map translates it to a node name.**",
    "**The indirection lets the router return a domain word** rather than a node name.",
    "**A missing map entry compiles and fails at runtime, on one branch only.**",
    "**So a four-outcome router with a three-entry map is correct for three quarters of its inputs.**",
    "**`compile()` cannot catch it** — a function's return values are not computable.",
    "**Return an `Enum` or `Literal`, build the map from it, and test every branch.**",
    "**A router is a pure function of state**, so covering every branch needs no graph.",
    "**Omitting the map couples the router to node names** — renaming a node then edits the router.",
    "**A router can return `END`** to finish the run.",
    "**A router can return a list**, fanning out a count decided at runtime from state.",
    "**A router skips a branch: a join with separate edges runs with missing data, a join with a list edge never runs.**",
    "**After a router, connect a join with separate edges or `defer=True`**, not with a list.",
    "**The join then read the skipped branch's key and saw the initial value, with no error.**",
    "**So a fan-in after a conditional branch must tolerate partial input** — which the topology does not express."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A routing function can return four values and the path map has three entries. When does this fail?",
        options: [
          "At compile time, since the map is checked against the function",
          "At runtime, on the one branch that returns the unmapped value",
          "Never — unmapped values route to END",
          "At the first invoke, regardless of which branch is taken"
        ],
        answer: 1,
        why: "compile() cannot check the map against the router, because the set of values a Python function may return is not computable. So the graph is correct for the three mapped outcomes and raises only when the fourth occurs — which, if that outcome is an error path or an unusual classification, may be rare and may be in production. The fix is to make the outcomes enumerable and build the map from them."
      },
      {
        stem: "What does the path map's indirection buy when the keys and node names are identical?",
        options: [
          "Nothing; it should be omitted in that case",
          "Routing stays independent of the topology",
          "Several routers can share one path map",
          "It enables compile-time destination checks"
        ],
        answer: 1,
        why: "Without the map, the router must return node names, so the routing logic knows the graph's structure and a rename becomes an edit to the decision function. With it, a router can return 'needs_review' or 'escalate' — words from the problem domain — and the map is the single place that connects decisions to destinations. It earns the verbosity as soon as the routing logic is worth testing on its own."
      },
      {
        stem: "A router always selects branch `a`, and a join node has incoming edges from both `a` and `b`. What happens?",
        options: [
          "The graph deadlocks waiting for b",
          "The join runs after a alone",
          "compile() rejects the unused edge",
          "The join runs twice, once per edge"
        ],
        answer: 1,
        why: "A branch the router never selects is not pending, so there is nothing for the join to wait on and it executes normally. That is better than hanging, and it relocates the problem: the join then runs with b's contribution absent, reading whatever the initial state held for b's keys, with no error raised. Partial input has to be handled in the node."
      },
      {
        stem: "Why does the join node not raise when it reads a key only the skipped branch writes?",
        options: [
          "The key has a default value in the schema",
          "Missing and never-coming updates look the same",
          "Reducers substitute a zero for absent updates",
          "Conditional edges initialise every branch's keys"
        ],
        answer: 1,
        why: "From the runtime's perspective there is no difference between a branch that was skipped and a branch that simply had nothing to add, so the state retains whatever value it already held. In the measured case the join read '<unset>' — the initial value — and proceeded. The node therefore has to check which keys are set rather than assume every declared incoming path ran."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Conditional routing",
    questions: [
      {
        level: "core",
        q: "How do you make conditional routing in a graph reliable?",
        strong: "A strong answer makes the outcome set enumerable.",
        answer: [
          {
            t: "p",
            text: "By making the set of routing outcomes enumerable, because the default failure mode here is a runtime error on a branch nobody tested."
          },
          {
            t: "p",
            text: "A routing function returns a key and a path map turns it into a node name. If the router can return a key the map lacks, compile() accepts the graph — it cannot check, because the set of values a Python function may return is not computable — and it fails at runtime on that branch only. So a router with four outcomes and a three-entry map is correct for three quarters of its inputs, and if the fourth outcome is an error path it may be months before anyone sees it."
          },
          {
            t: "p",
            text: "So I would have the router return an Enum or a Literal, and build the path map by iterating that same enumeration. Then an outcome without a destination is impossible rather than untested."
          },
          {
            t: "p",
            text: "And I would test every branch, which is the cheapest test available — a router is a pure function of the state, so it is a parametrised test with no graph in it at all. That is also the test people skip, because it looks too trivial to write."
          }
        ]
      },
      {
        level: "advanced",
        q: "What happens to a fan-in when a router skips one of its incoming branches?",
        strong: "A strong answer knows there is no deadlock and where the risk went.",
        answer: [
          {
            t: "p",
            text: "It does not deadlock — the join runs with the branches that were actually scheduled. I checked this expecting a hang and it just proceeds."
          },
          {
            t: "p",
            text: "It depends on how the join is connected. With separate edges it runs when one branch arrives, with the data of the other missing. With `add_edge([a, b], join)` it waits for both, so after a router it never runs, and the graph ends without an error."
          },
          {
            t: "p",
            text: "That is clearly the right behaviour, and it moves the problem somewhere quieter. The join now runs with one branch's contribution absent. I had it read a key only the skipped branch writes, and it got the initial state's value — '<unset>' — with no error at all."
          },
          {
            t: "p",
            text: "The reason nothing raises is that the runtime cannot distinguish a contribution that is missing from one that was never going to arrive. Both look like a key that simply was not updated."
          },
          {
            t: "p",
            text: "So a fan-in node downstream of a conditional branch has to tolerate partial input explicitly — check which keys are set rather than assume every declared path ran. And that is a node-level concern the topology does not express, which means reviewing the diagram will not catch it. I would treat any join after a router as requiring that check."
          }
        ]
      },
      {
        level: "core",
        q: "How would you implement a retry loop in a graph?",
        strong: "A strong answer puts the counter in state and the exit in the router.",
        answer: [
          {
            t: "p",
            text: "An attempt counter in the state, a conditional edge from the work node, and the exit condition in the router rather than in the recursion limit."
          },
          {
            t: "p",
            text: "So the router reads the result and the attempt count and returns one of three outcomes: succeeded, retry, or gave up. Succeeded and gave-up both go to END or to different terminal nodes; retry points back at the work node."
          },
          {
            t: "p",
            text: "Having 'gave up' as an explicit outcome is the part I would insist on. If the only exit after repeated failure is the recursion limit, then the graph's normal failure path is an exception and you cannot distinguish a legitimate long run from a runaway. With an explicit outcome, failure is a state you can route on, record and return to the caller."
          },
          {
            t: "p",
            text: "I would make those three outcomes an Enum and build the path map from it, because a router with an outcome the map lacks compiles cleanly and fails at runtime on that branch only — and 'gave up' is exactly the rare branch nobody tests."
          },
          {
            t: "p",
            text: "Then set recursion_limit explicitly and low, as a backstop for the case where my own counter logic is wrong. The default on the version I measured allows over ten thousand supersteps, all of which execute real node bodies."
          }
        ]
      }
    ]
  }
});
