EC.receiveLesson({
  id: "8.8",
  lede: "A node can return a `Command` instead of a dict, carrying an update **and** a destination together — and then there is no `add_conditional_edges` call at all, because the routing came from the node's return value. The useful question is when that is clearer than a conditional edge, and there is a sharp tell: **a key in the schema that exists only so a routing function can read it back is a `Command` waiting to happen.** Three traps is that the destinations now live inside node bodies, so the drawn graph is incomplete — which matters because that drawing is the only picture anyone looks at when debugging a graph they did not write.",
  objectives: [
    "Return a Command and route without a conditional edge",
    "Decide between Command and a conditional edge on a clear criterion",
    "Implement the handoff pattern",
    "Explain what Command costs the graph's drawn structure",
    "Annotate a node so the drawing is complete again"
  ],
  prerequisites: ["8.7"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "command",
      text: "Update and destination together",
      sub: "And no conditional edge"
    },
    {
      kind: "flow",
      title: "Command returns the update and the destination together",
      caption: "A node returning a `Command` carries **both the state update and where to go next in one return statement** — where the conditional-edge version needs a state write plus a router that reads it. Which is a real simplification for the handoff case in §03, and §04 is the price: **the destination now lives inside a node body, so the drawn graph cannot show it.**",
      cols: 3,
      nodes: [
        { id: "c", label: "return Command(update=..., goto=...)", sub: "one statement", tone: "violet" },
        { id: "u", label: "The state update", sub: "as usual", tone: "accent" },
        { id: "g", label: "And the destination", sub: "chosen in the node", tone: "accent" },
        { id: "a", label: "The alternative: a write plus a router", sub: "two places", tone: "warn" },
        { id: "p", label: "And the drawing can no longer see it", sub: "section 04's price", tone: "crit" }
      ],
      edges: [["c", "u"], ["c", "g"], ["u", "a"], ["g", "p"]],
      t: "diagram",
      id: "dg-8_8-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "A node that routes itself (executed)",
      code: `import operator
from typing import Annotated, Literal, TypedDict
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command

class S(TypedDict):
    n: int
    log: Annotated[list[str], operator.add]

def say(name):
    return lambda state: {"log": [name]}

def step(state: S) -> Command[Literal["big", "small"]]:
    n = state["n"] * 2
    return Command(
        update={"n": n, "log": [f"doubled to {n}"]}, goto="big" if n > 10 else "small"
    )

def build(node):
    g = StateGraph(S)
    g.add_node("step", node)
    g.add_node("big", say("big"))
    g.add_node("small", say("small"))
    g.add_edge(START, "step")
    return g

app = build(step).compile()
for n in (2, 20):
    print(f"n={n:<3}", app.invoke({"n": n, "log": []})["log"])`,
      out: `n=2   ['doubled to 4', 'small']
n=20  ['doubled to 40', 'big']`,
      caption: "There is no `add_conditional_edges` call — the destination came from the return value."
    },
    {
      t: "trace",
      kind: "state",
      title: "Update and destination in one step",
      caption: "The dashed edges come from the `Literal` annotation.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 72, label: "START" },
          { id: "step", x: 228, y: 72, label: "step" },
          { id: "big", x: 412, y: 48, label: "big" },
          { id: "small", x: 412, y: 96, label: "small" },
          { id: "__end__", x: 595, y: 72, label: "END" }
        ],
        edges: [
          ["__start__", "step", "", false],
          ["step", "big", "", true],
          ["step", "small", "", true],
          ["big", "__end__", "", false],
          ["small", "__end__", "", false]
        ],
        width: 640,
        height: 144
      },
      runs: [
        {
          label: "n = 2",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["n", null, "2", true], ["log", null, "[]", true]],
              next: ["step"],
              note: ""
            },
            {
              label: "step",
              active: ["step"],
              done: [],
              ups: [["step", "{n: 4, log: [doubled to 4]}"]],
              rows: [["n", "2", "4", true], ["log", "[]", "[doubled to 4]", true]],
              next: ["small"],
              note: "One return value carries both: the new `n` and the next node."
            },
            {
              label: "small",
              active: ["small"],
              done: ["step"],
              ups: [["small", "{log: [small]}"]],
              rows: [["n", "4", "4", false], ["log", "[doubled to 4]", "[doubled to 4, small]", true]],
              next: ["__end__"],
              note: ""
            }
          ]
        },
        {
          label: "n = 20",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["n", null, "20", true], ["log", null, "[]", true]],
              next: ["step"],
              note: ""
            },
            {
              label: "step",
              active: ["step"],
              done: [],
              ups: [["step", "{n: 40, log: [doubled to 40]}"]],
              rows: [["n", "20", "40", true], ["log", "[]", "[doubled to 40]", true]],
              next: ["big"],
              note: "The node computed 40 and decided with it. No other function has to repeat the sum."
            },
            {
              label: "big",
              active: ["big"],
              done: ["step"],
              ups: [["big", "{log: [big]}"]],
              rows: [["n", "40", "40", false], ["log", "[doubled to 40]", "[doubled to 40, big]", true]],
              next: ["__end__"],
              note: ""
            }
          ]
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "which",
      text: "Command or a conditional edge?",
      sub: "They express the same thing, split differently"
    },
    {
      kind: "compare",
      title: "Command, or a conditional edge",
      caption: "A node returning a `Command` carries an update and a destination together — and then there is no `add_conditional_edges` call at all, because the routing came from the return value. The useful question is what each one makes visible.",
      columns: [
        {
          title: "add_conditional_edges",
          tone: "good",
          items: [
            "the routing is declared in the graph",
            "so the drawn graph shows every possible path",
            "the update and the decision are separate steps",
            "a path map gives you a place for a default"
          ]
        },
        {
          title: "a node returning Command",
          tone: "warn",
          items: [
            "update and destination in one return",
            "the routing is INSIDE the node, so the drawn graph shows nothing",
            "fewer moving parts for a genuine state-machine transition",
            "annotate the destinations or you lose the diagram"
          ]
        }
      ],
      t: "diagram",
      id: "dg-8_8-02-0"
    },
    {
      t: "table",
      head: ["", "conditional edge", "`Command`"],
      rows: [
        ["who decides", "node computes, router decides", "node computes **and** decides"],
        ["visibility", "the decision is in the graph's structure", "the decision is inside the node"],
        ["re-derivation", "the router recomputes what the node knew", "none"],
        ["functions to keep in sync", "two", "one"]
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "The criterion, and the tell",
      body: [
        {
          t: "p",
          text: "Use a **conditional edge** when the decision is a property of the state that any reader could compute. Use **`Command`** when the decision depends on something the node learned while running and would otherwise have to be stashed in state purely for a router to read it back."
        },
        {
          t: "p",
          text: "That last case is the tell: **a key in the schema that exists only so a routing function can read it is a `Command` waiting to happen.** It is also a 8.4 problem, since that key is part of the state's public surface for no reason anyone outside the graph would recognise."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "handoff",
      text: "The handoff pattern",
      sub: "Which is Command's real use"
    },
    {
      kind: "trace",
      title: "The handoff is one return statement, which is what makes the trace readable",
      caption: "A triage node decides it is the wrong agent and **transfers control, carrying a reason**. This is what module 12's multi-agent work is built on — and **the handoff being one return statement, rather than a state write plus a router that reads it, is what makes a trace of a multi-agent run readable**, because the transfer and its justification appear together in one place rather than split across two nodes and a key.",
      left: "topic",
      codeW: 160,
      vars: ["trace"],
      steps: [
        { code: "'refund'", state: ["triage -> billing, billing handled it"], tone: "good" },
        {
          code: "'api error'",
          state: ["triage -> tech, tech handled it"],
          changed: [0],
          tone: "good",
          note: "transfer and reason, together"
        }
      ],
      t: "diagram",
      id: "dg-8_8-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "Transferring control, with the reason attached (executed)",
      code: `class T(TypedDict):
    topic: str
    log: Annotated[list[str], operator.add]

def triage(state: T) -> Command[Literal["billing", "tech"]]:
    target = "billing" if state["topic"] == "refund" else "tech"
    return Command(update={"log": [f"triage -> {target}"]}, goto=target)

g = StateGraph(T)
g.add_node("triage", triage)
g.add_node("billing", say("billing handled it"))
g.add_node("tech", say("tech handled it"))
g.add_edge(START, "triage")
desk = g.compile()
for topic in ("refund", "api error"):
    print(f"{topic:10}", desk.invoke({"topic": topic, "log": []})["log"])`,
      out: `refund     ['triage -> billing', 'billing handled it']
api error  ['triage -> tech', 'tech handled it']`,
      caption: "One return statement, and the reason travels with the destination."
    },
    {
      t: "p",
      text: "This is what M12's multi-agent work is built on: an agent decides it is the wrong agent and transfers control, carrying a reason. The handoff being one return statement — rather than a state write plus a router that reads it — is what makes a trace of a multi-agent run readable, because the transfer and its justification are one event."
    },
    {
      t: "h2",
      n: "04",
      id: "cost",
      text: "Three traps",
      sub: "The topology is no longer in the topology"
    },
    {
      kind: "flow",
      title: "The drawn graph becomes incomplete, and the annotation is not enforced",
      caption: "**With conditional edges you can draw the graph and see every path. With `Command` the destinations live inside node bodies, so the drawn graph is incomplete** — the renderer has no way to know where a node might send execution. The `Command[Literal[...]]` annotation restores it, **it is optional, and skipping it costs you the only diagram anyone looks at.** Which makes it one of those annotations worth treating as **mandatory by convention**: not enforced, cheap, and what it protects is legibility for someone who is not you.",
      cols: 3,
      nodes: [
        { id: "e", label: "Conditional edges", sub: "every path is drawable", tone: "good" },
        {
          id: "c",
          label: "Command: destinations in node bodies",
          sub: "invisible to the renderer",
          tone: "crit"
        },
        { id: "i", label: "So the drawing is incomplete", sub: "and silently so", tone: "crit" },
        { id: "a", label: "Command[Literal[...]] restores it", sub: "optional", tone: "good" },
        {
          id: "m",
          label: "Mandatory by convention",
          sub: "cheap, and it protects legibility",
          tone: "teal"
        }
      ],
      edges: [["e", "c"], ["c", "i"], ["i", "a"], ["a", "m"]],
      t: "diagram",
      id: "dg-8_8-04-3"
    },
    {
      t: "p",
      text: "With conditional edges you can draw the graph and see every path. With `Command` the destinations live inside node bodies, so the drawn graph is **incomplete** — the renderer has no way to know where a node might send execution."
    },
    {
      t: "callout",
      kind: "trap",
      title: "That drawing is the only picture anyone looks at",
      body: [
        {
          t: "p",
          text: "8.9 shows a graph drawing itself, and it is the fastest way to understand a graph you did not write — and the check that catches an unreachable branch or a node never connected to `END`."
        },
        {
          t: "p",
          text: "A graph whose routing is all `Command` renders as a set of disconnected nodes, which is worse than verbose edges. So the cost is paid by whoever reads the graph next, which is the kind of cost that does not show up in the measurement you take while writing it."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "Declare the destinations: the drawing and compile() both use them (executed)",
      code: `def undeclared(state):  # the same node without the annotation
    return step(state)

print("without:", [e[:2] for e in build(undeclared).compile().get_graph().edges])
print("with:   ", [e[:2] for e in app.get_graph().edges])

def wrong(state) -> Command[Literal["big", "smal"]]:  # a typo in the annotation
    return Command(goto="big")

try:
    build(wrong).compile()
except ValueError as e:
    print("compile():", e)`,
      out: `without: [('__start__', 'step'), ('step', '__end__')]
with:    [('__start__', 'step'), ('step', 'big'), ('step', 'small'), ('big', '__end__'), ('small', '__end__')]
compile(): Found edge ending at unknown node \`smal\``,
      caption: "The annotation is read by the renderer and checked by `compile()`."
    },
    {
      t: "code",
      lang: "python",
      title: "Two ways a goto surprises you (executed)",
      code: `def lost(state):
    return Command(update={"log": ["lost"]}, goto="nowhere")  # no such node

print("unknown target:", build(lost).compile().invoke({"n": 1, "log": []})["log"])

g = build(lambda state: Command(update={"log": ["step"]}, goto="big"))
g.add_edge("step", "small")  # and a normal edge as well
print("goto plus edge:", g.compile().invoke({"n": 1, "log": []})["log"])`,
      out: `unknown target: ['lost']
goto plus edge: ['step', 'big', 'small']`,
      caption: "An unknown target ends the run without an exception. And `goto` does not replace a normal edge: **both** targets run."
    },
    {
      t: "p",
      text: "It is optional, and skipping it costs you the only diagram anyone looks at. Which makes it one of those annotations worth treating as mandatory by convention — it is not enforced, it is cheap, and the thing it protects is legibility for someone who is not you."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Route from inside a node",
      difficulty: "advanced",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "Write `handoff(target, reason)` for a triage node. It must refuse an unknown target with a clear error, and store the reason. Add an assertion that the drawn graph shows every possible handoff."
        }
      ],
      requirements: [
        "A typo in a target raises instead of ending the run",
        "The node is annotated with its destinations",
        "The log shows target and reason"
      ],
      hint: "`app.get_graph().edges` lists the edges that the drawing knows.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a handoff that cannot go wrong quietly
NODES = {"billing", "tech"}

def handoff(target: str, reason: str) -> Command:
    if target not in NODES:
        raise ValueError(f"no such desk: {target!r}; choose from {sorted(NODES)}")
    return Command(update={"log": [f"-> {target}: {reason}"]}, goto=target)

def triage2(state: T) -> Command[Literal["billing", "tech"]]:
    if state["topic"] == "refund":
        return handoff("billing", "money")
    return handoff("tech" if "api" in state["topic"] else "tehc", "technical")

g = StateGraph(T)
g.add_node("triage", triage2)
for n in NODES:
    g.add_node(n, say(f"{n} done"))
g.add_edge(START, "triage")
app2 = g.compile()
assert {
    e.target for e in app2.get_graph().edges if e.source == "triage"
} == NODES  # the drawing is complete
for topic in ("refund", "api error", "login"):
    try:
        print(f"{topic:10}", app2.invoke({"topic": topic, "log": []})["log"])
    except ValueError as e:
        print(f"{topic:10}", "ValueError:", e)`,
        out: `refund     ['-> billing: money', 'billing done']
api error  ['-> tech: technical', 'tech done']
login      ValueError: no such desk: 'tehc'; choose from ['billing', 'tech']`,
        notes: [
          {
            t: "p",
            text: "Without the check the typo would have ended the run silently for every ticket that is neither a refund nor about the API."
          },
          {
            t: "p",
            text: "The assertion compares the drawing with the set of desks. It fails when somebody forgets the annotation."
          },
          { t: "p", text: "The reason is stored together with the move, so the log explains the route." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the graph that could not be drawn",
      body: [
        {
          t: "p",
          text: "A multi-agent graph uses `Command` for every handoff, with no destination annotations. A new engineer runs `draw_ascii()` to understand it and gets a set of nodes with almost no edges between them."
        },
        {
          t: "p",
          text: "Every route is a `goto` inside a node body, so the renderer has nothing to draw. The actual control flow is discoverable only by reading all eight node functions and collecting their `goto` targets by hand — which is the task the diagram exists to avoid."
        },
        {
          t: "p",
          text: "The fix is one annotation per node, and it is worth adopting as a convention rather than a judgement call, precisely because the person who pays for its absence is never the person who wrote the node. The broader point is that `Command` trades a structural property — the topology being inspectable — for conciseness, and annotations are how you get the property back without giving up the conciseness."
        }
      ]
    }
  ],
  takeaways: [
    "**`Command` returns an update and a destination together**, so no conditional edge is needed.",
    "**A conditional edge puts the decision in the topology**; `Command` puts it in the node.",
    "**A conditional edge makes the router re-derive what the node already knew** — two functions to keep in sync.",
    "**Use a conditional edge when the decision is a property of state any reader could compute.**",
    "**Use `Command` when it depends on something the node learned while running.**",
    "**The tell: a schema key that exists only for a router to read back is a `Command` waiting to happen.**",
    "**And that key is an 8.4 problem too**, being public for no external reason.",
    "**The handoff pattern is `Command`'s real use** — transferring control with the reason attached.",
    "**Which makes a multi-agent trace readable**: the transfer and its justification are one event.",
    "**Three traps is that the drawn graph becomes incomplete**, since destinations live in node bodies.",
    "**And that drawing is the only picture anyone looks at** for a graph they did not write.",
    "**Annotate with `-> Command[Literal[...]]`** so the renderer can see the destinations.",
    "**Treat that annotation as mandatory by convention** — its absence is paid for by someone else."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "What signals that a routing decision belongs in a Command rather than a conditional edge?",
        options: [
          "The graph has more than three branches",
          "A key exists only to pass a node's choice on",
          "The decision depends on the previous output",
          "The node is asynchronous"
        ],
        answer: 1,
        why: "That key is pure re-derivation plumbing: the node computed the decision, wrote it down so a separate function could read it, and the router then recomputes nothing useful. Command removes both the key and the second function. It is also a schema-surface problem, since the key is part of the state's public interface for a reason no external caller would recognise."
      },
      {
        stem: "What does using Command cost?",
        options: [
          "Reducers no longer apply to the update",
          "The drawn graph misses destinations",
          "The node can no longer be unit tested",
          "Conditional edges stop working elsewhere"
        ],
        answer: 1,
        why: "The topology is no longer fully expressed in the topology. A graph routing entirely through Command renders as near-disconnected nodes, so understanding its control flow means reading every node body and collecting goto targets by hand — which is the task the diagram exists to avoid. Annotating each node with its possible destinations restores the drawing."
      },
      {
        stem: "Why is the handoff pattern Command's natural use?",
        options: [
          "Conditional edges cannot route between agents",
          "Transfer and reason travel as one event",
          "Command is faster than a conditional edge",
          "Agents cannot write to shared state"
        ],
        answer: 1,
        why: "An agent deciding it is the wrong agent knows both the destination and why. With a conditional edge that becomes a state write followed by a router that reads it, so the trace shows two events and the reasoning is separated from the transfer. Command keeps them together in one return statement, which is why multi-agent architectures are built on it."
      },
      {
        stem: "What does `-> Command[Literal[\"big\", \"small\"]]` do?",
        options: [
          "Restricts which destinations it may return",
          "Declares destinations for the renderer",
          "Validates the update dict against the schema",
          "Registers the node for conditional routing"
        ],
        answer: 1,
        why: "It is read by the renderer rather than enforced by the runtime, and it exists to restore the drawn structure that Command otherwise hides. Being optional and purely for legibility, it is easy to skip — and the person who pays for its absence is whoever next has to understand the graph, which is an argument for treating it as a convention rather than a choice."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Command",
    questions: [
      {
        level: "core",
        q: "When would you use Command instead of a conditional edge?",
        strong: "A strong answer gives a criterion and the concrete tell.",
        answer: [
          {
            t: "p",
            text: "When the routing decision depends on something the node learned while running, rather than on a property of the state that any reader could compute."
          },
          {
            t: "p",
            text: "The concrete tell I look for is a key in the schema that exists only so a routing function can read it back. That is pure plumbing: the node computed the decision, wrote it to state, and a separate function reads it to recompute nothing useful. Command removes both the key and the second function."
          },
          {
            t: "p",
            text: "It is also a schema problem, because that key is part of the state's public surface for a reason no caller would recognise — so it shows up twice as a smell."
          },
          {
            t: "p",
            text: "Conversely I would keep a conditional edge when the decision really is derivable from state, because then the decision is visible in the graph's structure and someone can see the branch without reading the node. That visibility is worth the second function."
          }
        ]
      },
      {
        level: "advanced",
        q: "What is the downside of routing with Command?",
        strong: "A strong answer names the lost drawing and who pays for it.",
        answer: [
          {
            t: "p",
            text: "The topology stops being in the topology. Destinations live inside node bodies, so the graph renderer has nothing to draw."
          },
          {
            t: "p",
            text: "That sounds minor until you inherit one. A multi-agent graph routing entirely through Command draws as a set of nodes with almost no edges, so understanding the control flow means reading every node function and collecting the goto targets by hand — which is exactly the work the diagram exists to save."
          },
          {
            t: "p",
            text: "And drawing the graph is genuinely the fastest way into an unfamiliar one. It is also the check that catches a node nobody connected to END, or a branch that is unreachable because a router never returns its key."
          },
          {
            t: "p",
            text: "The fix is to annotate each node with its possible destinations, which the renderer reads. It costs one line and it is optional, which is the problem — nothing enforces it and the person who pays for its absence is never the person who wrote the node."
          },
          {
            t: "p",
            text: "So I would treat that annotation as mandatory by convention rather than as a judgement call. The general shape is that Command trades an inspectable structural property for conciseness, and the annotation is how you keep both."
          }
        ]
      },
      {
        level: "core",
        q: "How would you keep a large graph understandable?",
        strong: "A strong answer names concrete, cheap conventions.",
        answer: [
          {
            t: "p",
            text: "Mostly through conventions that keep the structure inspectable, because the thing that degrades first in a large graph is anyone's ability to see the control flow."
          },
          {
            t: "p",
            text: "The drawing is the main artefact, so I would protect it. That means annotating every Command-returning node with its possible destinations, since without that the renderer draws disconnected nodes and the only way to learn the control flow is reading every node body and collecting goto targets by hand."
          },
          {
            t: "p",
            text: "Routing decisions as named enum members rather than node names, with the path map built from the enumeration. That keeps the decision vocabulary in the problem domain and makes the set of outcomes something a test can enumerate."
          },
          {
            t: "p",
            text: "Nodes destructuring the keys they read on their first line, so 'which nodes depend on this key' is a grep rather than a review. There is nothing in a node signature that declares its dependencies, and that is the cheapest available substitute."
          },
          {
            t: "p",
            text: "And a deliberately small state schema with an output schema at any external boundary, because every key is shared by every node and visible to every caller — so schema growth is coupling growth."
          },
          {
            t: "p",
            text: "None of those is enforced by the framework, which is why I would write them down as conventions rather than hope."
          }
        ]
      }
    ]
  }
});
