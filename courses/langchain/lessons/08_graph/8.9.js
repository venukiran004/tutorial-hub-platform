EC.receiveLesson({
  id: "8.9",
  lede: "`compile()` checks the **topology and nothing else**: it insists on an edge from `START` and rejects an edge pointing at a name that does not exist, and it happily compiles a node with no path to `END`, or a node that nothing leads to. Then the recursion limit, which is worth measuring rather than remembering — the default in this version reports **10007**, and all 10007 supersteps actually executed. In a graph whose nodes call a model, that is thousands of API calls before anything stops it. And `stream(mode=\"updates\")` is the view that shows what each node contributed, which is the only way to see 8.2's silently dropped key.",
  objectives: [
    "Determine what compile() checks and what it does not",
    "Measure the recursion limit rather than assuming it",
    "Explain why the limit is a backstop and not a loop condition",
    "Choose between invoke, stream updates and stream values",
    "Use the graph's own drawing as a review tool"
  ],
  prerequisites: ["8.7", "8.8"],
  blocks: [
    { t: "h2", n: "01", id: "compile", text: "What compile() checks", sub: "Topology only" },
    {
      kind: "matrix",
      title: "compile() checks the topology and nothing else",
      caption: "It insists on an edge from `START` and rejects an edge pointing at a name that does not exist. It happily compiles a node with **no path to `END`** — and the recursion limit that would eventually stop that run defaults to **10007** supersteps, measured.",
      cols: ["compile()", "run time"],
      rows: [
        "no edge from START",
        "an edge to a missing node",
        "a node with no path to END",
        "no nodes at all"
      ],
      cells: [
        [{ text: "RAISES", tone: "good" }, "—"],
        [{ text: "RAISES", tone: "good" }, "—"],
        [{ text: "compiles fine", tone: "crit" }, { text: "10007 supersteps, then raises", tone: "crit" }],
        [{ text: "compiles fine", tone: "crit" }, { text: "returns the input", tone: "warn" }]
      ],
      t: "diagram",
      id: "dg-8_9-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "Five malformed graphs (executed)",
      code: `import operator
from typing import Annotated, TypedDict
from langgraph.graph import END, START, StateGraph

class S(TypedDict):
    n: int
    log: Annotated[list[str], operator.add]

def say(name):
    return lambda state: {"log": [name]}

def check(title, nodes, edges):
    g = StateGraph(S)
    try:
        for n in nodes:
            g.add_node(n, say(n))
        for e in edges:
            g.add_edge(*e)
        g.compile()
        print(f"{title:28} compiles")
    except ValueError as e:
        print(f"{title:28} ValueError: {e}")

check("no edge from START", ["a"], [])
check("an edge to an unknown node", ["a"], [(START, "a"), ("a", "nope")])
check("the same name twice", ["a", "a"], [(START, "a")])
check("no edge to END", ["a"], [(START, "a")])
check("a node nobody can reach", ["a", "island"], [(START, "a")])`,
      out: `no edge from START           ValueError: Graph must have an entrypoint: add at least one edge from START to another node
an edge to an unknown node   ValueError: Found edge ending at unknown node \`nope\`
the same name twice          ValueError: Node \`a\` already present.
no edge to END               compiles
a node nobody can reach      compiles`,
      caption: "Three structural mistakes it finds. The last two compile: the first is fine, the second is a bug."
    },
    {
      t: "callout",
      kind: "insight",
      title: "What it cannot check is anything behavioural",
      body: [
        {
          t: "p",
          text: "A node with no path to `END` compiles, and so does a routing function that can return a key the path map lacks (8.7), unless its return type is a `Literal`."
        },
        {
          t: "p",
          text: "So `compile()` is a useful early check and not a verification step. The things it misses are exactly the things that fail on one branch, in production, months later — which is why 8.7's enumerable-outcome discipline matters more than it looks."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "limit",
      text: "The recursion limit",
      sub: "Measure it; do not remember it"
    },
    {
      kind: "trace",
      title: "The default limit is tuned for not interrupting legitimate work",
      caption: "An unbounded cycle ran **10,007 supersteps** before `GraphRecursionError` — and the limit this version reports is the same 10,007, so the default is **high enough that a bug burns ten thousand steps before anything stops it.** Setting it explicitly is one line of config, and **for any graph with a cycle, setting it deliberately and low is the cheap protection** — because the default is tuned for not interrupting legitimate work rather than for catching your bug quickly.",
      left: "measurement",
      codeW: 200,
      vars: ["value"],
      steps: [
        { code: "supersteps executed", state: ["10,007"], tone: "crit" },
        { code: "the limit reported", state: ["10,007"], tone: "crit" },
        {
          code: "recursion_limit=5",
          state: ["one line of config"],
          changed: [0],
          tone: "good",
          note: "for any cyclic graph"
        }
      ],
      t: "diagram",
      id: "dg-8_9-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "An unconditional cycle (executed)",
      code: `g = StateGraph(S)
g.add_node("loop", lambda state: {"n": state["n"] + 1})
g.add_edge(START, "loop")
g.add_edge("loop", "loop")
endless = g.compile()

def run(config=None):
    last = None
    try:
        for state in endless.stream({"n": 0, "log": []}, config, stream_mode="values"):
            last = state["n"]
    except Exception as e:
        return f"{type(e).__name__} after {last} steps"

print("default limit  ", run())
print("limit of 5     ", run({"recursion_limit": 5}))`,
      out: `default limit   GraphRecursionError after 10007 steps
limit of 5      GraphRecursionError after 5 steps`,
      caption: "Measured on LangGraph 1.3. Older versions stopped at 25, and much published advice still assumes that."
    },
    {
      t: "callout",
      kind: "warn",
      title: "Every one of those supersteps ran real node bodies",
      body: [
        {
          t: "p",
          text: "The figure matters because it is not an abstract ceiling — 10007 supersteps executed. In a graph whose nodes call a model, that is thousands of API calls and the corresponding bill before anything stops it."
        },
        {
          t: "p",
          text: "And the limit counts **supersteps**, not visits to one node. A graph with a five-node cycle gets a fifth as many iterations as a one-node cycle at the same limit — which is the sort of thing that looks like a logic bug when you refactor one node into three."
        }
      ]
    },
    {
      t: "p",
      text: "Setting it explicitly is a one-line config: `app.invoke(state, {\"recursion_limit\": 5})`. For any graph with a cycle, setting it deliberately and low is the cheap protection, because the default is tuned for not interrupting legitimate work rather than for catching your bug quickly."
    },
    {
      t: "callout",
      kind: "trap",
      title: "It is a backstop, not a loop condition",
      body: [
        {
          t: "p",
          text: "A graph that relies on the recursion limit to terminate raises an exception as its **normal exit path**, which means a legitimate long run is indistinguishable from an infinite loop."
        },
        {
          t: "p",
          text: "Put the termination condition in the router: count iterations in the state and route to `END` when the count is reached. Then the limit catches only the case where your own condition failed, which is what a backstop is for."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "Stop in time, with an answer (executed)",
      code: `from langgraph.managed import RemainingSteps

class R(TypedDict):
    n: int
    remaining_steps: RemainingSteps  # filled in by the runtime

def work(state: R):
    return {"n": state["n"] + 1}

def more(state: R) -> str:
    return "finish" if state["remaining_steps"] <= 2 else "work"

g = StateGraph(R)
g.add_node("work", work)
g.add_node("finish", lambda state: {"n": -state["n"]})
g.add_edge(START, "work")
g.add_conditional_edges("work", more, ["work", "finish"])
print(g.compile().invoke({"n": 0}, {"recursion_limit": 8}))`,
      out: "{'n': -6}",
      caption: "`RemainingSteps` tells a node how close the limit is, so the graph can end with a partial result instead of an exception."
    },
    { t: "h2", n: "03", id: "stream", text: "invoke against stream", sub: "Three views of one run" },
    {
      kind: "matrix",
      title: "Two stream modes for two different questions",
      caption: "**`updates` is the debugging view**: it shows exactly what each node contributed, **keyed by node name** — which is what you want when a key has the wrong value and you need to know which node put it there. **`values` is the progress view**, useful for showing a user how far along a run is — and note the off-by-one: **it emits the input state before any node has run**, so the first event is not a result.",
      cols: ["Shows", "Use for"],
      rows: ["updates", "values"],
      cells: [
        [
          { text: "each node's contribution, keyed by name", tone: "good" },
          "debugging: which node wrote this?"
        ],
        [
          { text: "the whole state after each step", tone: "accent" },
          { text: "progress - and it emits the input first", tone: "warn" }
        ]
      ],
      t: "diagram",
      id: "dg-8_9-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "The same two-node graph, three ways (executed)",
      code: `g = StateGraph(S)
g.add_node("s1", lambda state: {"n": state["n"] * 2, "log": ["s1"]})
g.add_node("s2", lambda state: {"n": state["n"] * 10, "log": ["s2"]})
g.add_edge(START, "s1")
g.add_edge("s1", "s2")
app = g.compile()
start = {"n": 1, "log": []}

print("invoke ", app.invoke(start))
for chunk in app.stream(start, stream_mode="updates"):
    print("updates", chunk)
for chunk in app.stream(start, stream_mode="values"):
    print("values ", chunk)`,
      out: `invoke  {'n': 20, 'log': ['s1', 's2']}
updates {'s1': {'n': 2, 'log': ['s1']}}
updates {'s2': {'n': 20, 'log': ['s2']}}
values  {'n': 1, 'log': []}
values  {'n': 2, 'log': ['s1']}
values  {'n': 20, 'log': ['s1', 's2']}`,
      caption: "`values` emits the **input** state first, so a two-node graph yields three chunks."
    },
    {
      t: "dl",
      items: [
        [
          "`updates`",
          "The debugging view. It shows exactly what each node contributed, keyed by node name — which is what you want when a key has the wrong value and you need to know which node wrote it. It is also the only way to see 8.2's silently dropped key, because the key is simply absent from the node's contribution."
        ],
        [
          "`values`",
          "The progress view. Useful for showing a user how far along a run is, and note the off-by-one: it emits the input state before any node has run."
        ]
      ]
    },
    { t: "h2", n: "04", id: "draw", text: "The graph can draw itself", sub: "And it is a review tool" },
    {
      kind: "flow",
      title: "The graph can draw itself, which is the cheapest review artefact available",
      caption: "`get_graph().draw_ascii()` prints the topology with no dependencies and nothing to configure — `__start__`, then each node, then the edges. **Worth running on every graph you write**, because it is the only artefact that catches 8.6's dead end (a node with no path to `END` compiles fine) and it is the thing 8.8 warned `Command` makes incomplete. **One line, and it is the only diagram anyone looks at.**",
      cols: 3,
      nodes: [
        { id: "d", label: "get_graph().draw_ascii()", sub: "no dependencies", tone: "violet" },
        { id: "t", label: "The topology, printed", sub: "start, nodes, edges", tone: "good" },
        { id: "e", label: "Catches 8.6's dead end", sub: "which compiles fine", tone: "good" },
        { id: "c", label: "And shows what Command hides", sub: "by its absence", tone: "warn" },
        {
          id: "o",
          label: "Run it on every graph",
          sub: "it is the only diagram anyone reads",
          tone: "teal"
        }
      ],
      edges: [["d", "t"], ["t", "e"], ["t", "c"], ["e", "o"]],
      t: "diagram",
      id: "dg-8_9-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "The drawing as Mermaid text (executed)",
      code: "print(app.get_graph().draw_mermaid())",
      out: `---
config:
  flowchart:
    curve: linear
---
graph TD;
	__start__([<p>__start__</p>]):::first
	s1(s1)
	s2(s2)
	__end__([<p>__end__</p>]):::last
	__start__ --> s1;
	s1 --> s2;
	s2 --> __end__;
	classDef default fill:#f2f0ff,line-height:1.2
	classDef first fill-opacity:0
	classDef last fill:#bfb6fc`,
      caption: "Paste it into a README: GitHub renders it. `draw_ascii()` needs the extra package `grandalf`."
    },
    {
      t: "callout",
      kind: "good",
      title: "It catches what compile() does not",
      body: [
        {
          t: "p",
          text: "The drawing shows a node you wired up and forgot to connect to `END`, and a branch that is unreachable because a router never returns its key — both of which compile cleanly. It is the fastest way into an unfamiliar graph."
        },
        {
          t: "p",
          text: "8.8's caveat applies: destinations set by `Command` do not appear unless the node is annotated with its possible targets. So a graph that draws as disconnected nodes is usually not broken — it is routing through `Command` without annotations."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "The other drawing methods (not run here)",
      code: `print(app.get_graph().draw_ascii())  # for a terminal; pip install grandalf
png = (
    app.get_graph().draw_mermaid_png()
)  # a picture; sends the graph to the mermaid.ink web service
print(app.get_graph(xray=True).draw_mermaid())  # with the inside of nested graphs`
    },
    {
      t: "p",
      text: "`draw_mermaid()` is the one worth wiring into a repository, because its output is text that a README renders and a diff shows — so a topology change arrives in a pull request as a changed picture rather than as a changed list of `add_edge` calls. And `xray=True` is what makes it honest about a nested graph (10.1): without it, a subgraph is one box, which is exactly the opacity that lesson measures."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Find out what compile checks, and what the limit really is",
      difficulty: "core",
      minutes: 28,
      body: [
        {
          t: "p",
          text: "`compile()` accepts a node that nothing leads to. Write `review(app)`, which reads the drawn graph and reports unreachable nodes and nodes that loop to themselves. Use it as a test."
        }
      ],
      requirements: [
        "Walk the edges from `__start__`",
        "Report the island in a graph that compiles",
        "Say what the review cannot see"
      ],
      hint: "`app.get_graph()` has `nodes` and `edges`; each edge has `source` and `target`.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# find unreachable nodes and dead ends that compile() accepts
def review(app):
    g = app.get_graph()
    out = {n: [e.target for e in g.edges if e.source == n] for n in g.nodes}
    seen, todo = set(), ["__start__"]
    while todo:
        n = todo.pop()
        if n not in seen:
            seen.add(n)
            todo += out[n]
    return {
        "unreachable": sorted(set(g.nodes) - seen - {"__end__"}),
        "cycles need a limit": any(n in out[n] for n in g.nodes),
    }

g = StateGraph(S)
for n in ("a", "b", "island"):
    g.add_node(n, say(n))
g.add_edge(START, "a")
g.add_edge("a", "b")
print(review(g.compile()))
print(review(endless))
assert review(app) == {"unreachable": [], "cycles need a limit": False}`,
        out: `{'unreachable': ['island'], 'cycles need a limit': False}
{'unreachable': [], 'cycles need a limit': True}`,
        notes: [
          {
            t: "p",
            text: "The graph can be read as data, so a review can be a test. Run it for every graph in your project."
          },
          {
            t: "p",
            text: "It finds only cycles of one node. For longer ones, look for a node that can reach itself."
          },
          {
            t: "p",
            text: "Destinations of a `Command` without an annotation are missing in the drawing. Such a graph looks broken here, which is a good reason to add the annotation."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the agent that cost four figures overnight",
      body: [
        {
          t: "p",
          text: "An agent graph is deployed with a cycle whose exit condition depends on a model deciding it is finished. One run starts looping and nobody notices until the morning. The default recursion limit did eventually stop it."
        },
        {
          t: "p",
          text: "The limit is a backstop, and on this version it allows over ten thousand supersteps — each one running real node bodies, each one a model call. The termination was in the right place architecturally and set to the wrong order of magnitude for a graph that spends money per step."
        },
        {
          t: "p",
          text: "Two changes. Set `recursion_limit` explicitly and low for any graph with a cycle, because the default is tuned for not interrupting legitimate long work rather than for catching a bug cheaply. And put a real termination condition in the router — an iteration counter in the state, routed to `END` at a threshold — so the limit catches only the case where that counter logic itself failed. A graph whose normal exit is an exception has no way to distinguish success from runaway."
        }
      ]
    }
  ],
  takeaways: [
    "**`compile()` checks topology only**: an entrypoint is required and an edge to an unknown name is rejected.",
    "**A node with no path to `END` compiles**, and so does a graph with no nodes.",
    "**It cannot check anything behavioural** — an unmapped router outcome compiles fine (8.7).",
    "**The default recursion limit reported 10007, and all 10007 supersteps executed.**",
    "**So measure it rather than remembering a default.**",
    "**In a graph whose nodes call a model, that is thousands of API calls before anything stops it.**",
    "**The limit counts supersteps, not visits to one node.**",
    "**So refactoring one node into three cuts the available iterations by two thirds.**",
    "**It is a backstop, not a loop condition** — a graph relying on it raises as its normal exit.",
    "**Put the termination condition in the router**, with an iteration counter in the state.",
    "**`mode=\"updates\"` is the debugging view** — what each node contributed, keyed by node name.",
    "**And the only way to see 8.2's silently dropped key.**",
    "**`mode=\"values\"` emits the input state first**, so a two-node graph yields three chunks.",
    "**Draw any graph you did not write** — it catches a node never connected to `END` and unreachable branches.",
    "**Destinations set by `Command` do not appear unless annotated** (8.8)."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Which of these does compile() reject?",
        options: [
          "A node with no path to END",
          "An edge to a node that does not exist",
          "A router returning a key the map lacks",
          "A graph with no nodes at all"
        ],
        answer: 1,
        why: "compile() verifies structural facts it can see: there must be an entrypoint, and every edge's destination must name a real node. The other three all compile. The routing case is the dangerous one, because the set of values a Python function may return is not computable, so that check has to come from making the outcomes enumerable instead."
      },
      {
        stem: "A graph with an unconditional cycle raised GraphRecursionError after 10007 supersteps. What is the practical implication?",
        options: [
          "The limit should be raised so the graph can finish",
          "Every step ran real nodes: thousands of API calls",
          "The cycle should be replaced with a chain",
          "The limit is per node, so a longer cycle is safer"
        ],
        answer: 1,
        why: "The limit is not an abstract ceiling — every superstep up to it does real work. For a graph whose nodes call a model, the default allows a runaway to spend a great deal before terminating. Setting recursion_limit explicitly and low for any cyclic graph is the cheap protection, since the default is tuned for not interrupting legitimate long runs."
      },
      {
        stem: "Why is relying on the recursion limit to terminate a cycle wrong?",
        options: [
          "The limit varies between LangGraph versions",
          "Long runs and infinite loops then look the same",
          "Exceptions are slower than returning normally",
          "The limit cannot be set per invocation"
        ],
        answer: 1,
        why: "If termination means hitting the backstop, success and runaway produce the same signal, and there is no way to alert on one without alerting on both. The termination condition belongs in the router — an iteration count in the state, routed to END at a threshold — so the limit then catches only the case where that logic itself failed, which is what a backstop is for."
      },
      {
        stem: "Which stream mode shows that a node's update was silently dropped?",
        options: [
          "values, as the state will lack the key",
          "updates, where the key is simply absent",
          "Neither; only the final state shows it",
          "debug, which logs schema mismatches"
        ],
        answer: 1,
        why: "updates mode emits each node's contribution keyed by node name, so a key the node believed it returned is visibly missing from what reached the state. values mode shows the whole state after each step, where an absent key looks the same as one that was never written. This is the fast diagnostic for a node whose update appears not to apply."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Compiling and running",
    questions: [
      {
        level: "core",
        q: "What does compile() actually validate?",
        strong: "A strong answer is precise about the boundary.",
        answer: [
          {
            t: "p",
            text: "The topology, and nothing else. It requires at least one edge from START, and it rejects an edge whose destination names a node that does not exist."
          },
          {
            t: "p",
            text: "What it does not check is anything behavioural. A node with no path to END compiles fine. A graph with no nodes at all compiles. And most importantly, a routing function that can return a key the path map lacks compiles cleanly and fails at runtime on that one branch."
          },
          {
            t: "p",
            text: "That last one is not a gap in the implementation — the set of values a Python function can return is not computable, so no compile step could catch it. Which means the check has to come from how you write the router: return an Enum or Literal and build the path map from the same enumeration."
          },
          {
            t: "p",
            text: "So I treat compile() as a useful early structural check rather than a verification step. The things it misses are exactly the things that fail on one rare branch, in production."
          }
        ]
      },
      {
        level: "advanced",
        q: "How do you keep a cyclic graph from running away?",
        strong: "A strong answer puts termination in the router and measures the limit.",
        answer: [
          {
            t: "p",
            text: "Put the termination condition in the router, and set the recursion limit explicitly as a backstop rather than relying on it."
          },
          {
            t: "p",
            text: "Concretely: keep an iteration count in the state, increment it in the loop, and have the router send execution to END when it reaches a threshold. Then the graph's normal exit is a return, not an exception."
          },
          {
            t: "p",
            text: "That distinction matters because a graph that terminates by hitting the recursion limit raises as its normal exit path, so a legitimate long run and an infinite loop produce the same signal. You cannot alert on one without alerting on both."
          },
          {
            t: "p",
            text: "On the limit itself, I would measure it rather than carry a remembered default. On the version I checked, it reported 10007 — and I confirmed that all 10007 supersteps actually executed. In a graph whose nodes call a model, that is thousands of API calls and the matching bill before anything stops it. The default is tuned for not interrupting legitimate work, which is the opposite of what you want while finding a bug."
          },
          {
            t: "p",
            text: "One subtlety worth knowing: the limit counts supersteps, not visits to a particular node. So refactoring one node into three cuts your available iterations by two thirds at the same setting, which presents as a logic bug rather than a configuration one."
          }
        ]
      },
      {
        level: "core",
        q: "A graph behaves unexpectedly in production. How do you debug it?",
        strong: "A strong answer streams updates and reads the drawing first.",
        answer: [
          {
            t: "p",
            text: "Two things before touching any code: stream the run with mode='updates', and draw the graph."
          },
          {
            t: "p",
            text: "Updates mode shows exactly what each node contributed, keyed by node name. That answers the most common question directly — which node wrote this wrong value — and it is the only way to see a node whose update was silently dropped because the returned key was not in the schema. That one is invisible from the final state, since a key that was never written looks identical to one that was never meant to be."
          },
          {
            t: "p",
            text: "The drawing catches structural problems compile() does not: a node wired up and never connected to END, or a branch that is unreachable because the router never returns its key. It is also the fastest way into a graph I did not write."
          },
          {
            t: "p",
            text: "If the symptom is missing history rather than a wrong value, I would look at reducers first — a missing one is silent on a sequential path and the single most common cause. And if the symptom is a value that is doubled, I would look for a node returning the whole state, because every returned key goes through the reducer."
          },
          {
            t: "p",
            text: "If it is a hang or a runaway, the recursion limit tells me which: a GraphRecursionError means the router never returned a terminal outcome, and the right fix is an explicit exit condition rather than a higher limit."
          }
        ]
      }
    ]
  }
});
