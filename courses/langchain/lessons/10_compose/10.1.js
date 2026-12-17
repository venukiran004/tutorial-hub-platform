EC.receiveLesson({
  id: "10.1",
  lede: "A compiled graph satisfies the node interface, so `add_node(\"inner\", compiled_graph)` is the whole of composition. The catch is in **how** state crosses the boundary: the parent passes the whole state in and merges the whole state out, **matching on key names** — so two graphs that look independent share a vocabulary, and renaming a key in one breaks the other with no compile-time signal. The alternative, a plain function that calls `subgraph.invoke()` with an explicit mapping, costs more code and lets the schemas evolve separately. And by default a subgraph is **one superstep** of the parent, so the parent's history does not show the inner nodes.",
  objectives: [
    "Use a compiled graph as a node",
    "Explain the shared-key coupling and what breaks without it",
    "Wrap a subgraph in a function when the schemas should stay separate",
    "Say how checkpoints and history behave across the boundary",
    "Decide when nesting is worth its cost"
  ],
  prerequisites: ["8.6", "8.4"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "node",
      text: "A compiled graph is a node",
      sub: "That is all composition is"
    },
    {
      kind: "flow",
      title: "A compiled graph satisfies the node contract, so it is a node",
      caption: "A node is **a callable taking state and returning a partial update** — and a compiled graph is exactly that. So `builder.add_node(\"clean\", inner_graph)` works with no adapter, no wrapper and nothing new to learn, and the inner graph's steps appear in the outer trace. **The same closure property as 1.1's Runnable, one level up**: the composition unit and the composed thing are the same kind of object.",
      cols: 3,
      nodes: [
        { id: "n", label: "A node: state in, partial update out", sub: "the contract", tone: "accent" },
        { id: "g", label: "A compiled graph does that", sub: "exactly", tone: "violet" },
        { id: "a", label: "So add_node(name, graph) works", sub: "no adapter", tone: "good" },
        {
          id: "t",
          label: "And its steps join the outer trace",
          sub: "prepare, clean, upper, finish",
          tone: "good"
        },
        {
          id: "c",
          label: "1.1's closure property, one level up",
          sub: "unit and composite are one kind",
          tone: "teal"
        }
      ],
      edges: [["n", "g"], ["g", "a"], ["a", "t"], ["t", "c"]],
      t: "diagram",
      id: "dg-10_1-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Nesting (executed)",
      code: `import operator
from typing import Annotated, TypedDict
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import START, StateGraph
from langgraph.types import Command, interrupt

class S(TypedDict):
    text: str
    steps: Annotated[list[str], operator.add]

def node(name, f=lambda s: s):
    return lambda state: {"text": f(state["text"]), "steps": [name]}

inner = (
    StateGraph(S)
    .add_sequence(
        [("clean", node("clean", str.strip)), ("upper", node("upper", str.upper))]
    )
    .add_edge(START, "clean")
    .compile()
)

outer = StateGraph(S)
outer.add_node("inner", inner)  # the compiled graph is the node
outer.add_node("finish", node("finish"))
outer.add_edge(START, "inner")
outer.add_edge("inner", "finish")
app = outer.compile(checkpointer=InMemorySaver())
t = {"configurable": {"thread_id": "1"}}
print(app.invoke({"text": " hello ", "steps": []}, t))`,
      out: "{'text': 'HELLO', 'steps': ['clean', 'upper', 'finish']}",
      caption: "The inner graph ran as one node, and its steps merged into the outer state."
    },
    {
      t: "trace",
      kind: "state",
      title: "What the parent sees",
      caption: "The inner graph has two nodes, and the parent shows one step.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 55, label: "START" },
          { id: "inner", x: 228, y: 55, label: "inner" },
          { id: "finish", x: 412, y: 55, label: "finish" },
          { id: "__end__", x: 595, y: 55, label: "END" }
        ],
        edges: [
          ["__start__", "inner", "", false],
          ["inner", "finish", "", false],
          ["finish", "__end__", "", false]
        ],
        width: 640,
        height: 110
      },
      runs: [
        {
          label: "run",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["text", null, " hello ", true], ["steps", null, "[]", true]],
              next: ["inner"],
              note: ""
            },
            {
              label: "inner",
              active: ["inner"],
              done: [],
              ups: [["inner", "{text: HELLO, steps: [clean, upper]}"]],
              rows: [["text", " hello ", "HELLO", true], ["steps", "[]", "[clean, upper]", true]],
              next: ["finish"],
              note: "Two inner nodes ran, and their updates arrived together. The parent has one checkpoint for both."
            },
            {
              label: "finish",
              active: ["finish"],
              done: ["inner"],
              ups: [["finish", "{text: HELLO, steps: [finish]}"]],
              rows: [["text", "HELLO", "HELLO", false], ["steps", "[clean, upper]", "[clean, upper, finish]", true]],
              next: ["__end__"],
              note: ""
            }
          ]
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "The reducer runs at the border as well (executed)",
      code: `outer2 = StateGraph(S)
outer2.add_node("prepare", node("prepare"))
outer2.add_node("inner", inner)
outer2.add_edge(START, "prepare")
outer2.add_edge("prepare", "inner")
print(outer2.compile().invoke({"text": " hello ", "steps": []})["steps"])`,
      out: "['prepare', 'prepare', 'clean', 'upper']",
      caption: "`prepare` appears twice. The inner graph **starts** with the parent's list and returns the whole list, and the parent's `operator.add` appends it to what is already there. `add_messages` does not have this problem, because it recognises messages by their id. For other lists, use the explicit wrapper below."
    },
    { t: "h2", n: "02", id: "keys", text: "The shared-key rule", sub: "And it is a real coupling" },
    {
      kind: "steps",
      title: "State crosses a subgraph boundary by key NAME",
      caption: "`add_node(“inner”, compiled_graph)` is the whole of composition, because a compiled graph satisfies the node interface. The catch is the boundary: matching keys merge, and a key the parent does not declare is **discarded without a word** (8.2).",
      items: [
        {
          label: "the parent passes the whole state in",
          desc: "not a selection — the subgraph sees everything the parent has",
          tone: "accent",
          code: "in"
        },
        {
          label: "the subgraph runs its own supersteps",
          desc: "its internal steps are ONE superstep of the parent",
          tone: "violet",
          code: "opaque"
        },
        {
          label: "matching keys merge upward",
          desc: "through the parent's reducer for that key, not the child's",
          tone: "good",
          code: "out"
        },
        {
          label: "unmatched keys are discarded",
          desc: "silently — which looks exactly like a worker producing nothing",
          tone: "crit",
          code: "the trap"
        }
      ],
      t: "diagram",
      id: "dg-10_1-02-0"
    },
    {
      t: "p",
      text: "That worked because both schemas declare `text` and `steps`. The parent passes the whole state in and merges the whole state out, matching on **key names** — there is no mapping layer."
    },
    {
      t: "code",
      lang: "python",
      title: "No shared data key (executed)",
      code: `class Inner(TypedDict):
    content: str  # the parent calls this key "text"
    steps: Annotated[list[str], operator.add]

def shout(state):
    return {
        "content": state.get("content", "<nothing arrived>").upper(),
        "steps": [f"inner saw {state.get('content')!r}"],
    }

inner_b = StateGraph(Inner).add_node("shout", shout).add_edge(START, "shout").compile()
g = StateGraph(S).add_node("inner", inner_b).add_edge(START, "inner").compile()
print(g.invoke({"text": "hi", "steps": []}))`,
      out: "{'text': 'hi', 'steps': ['inner saw None']}",
      caption: "The `steps` key merged; `content` and `text` never met."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Coupled by key name, with no compile-time signal",
      body: [
        {
          t: "p",
          text: "The inner graph ran and its `content` update went nowhere the parent could see, because the parent has no such key. Nothing raised — which is 8.2's silent drop operating across a graph boundary."
        },
        {
          t: "p",
          text: "So that is the real cost of subgraphs: two graphs that look independent share a vocabulary. Renaming a key in the inner graph silently stops data reaching the outer one, and the failure appears as a key that is mysteriously unchanged."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "wrap",
      text: "The explicit alternative",
      sub: "A function that calls the subgraph"
    },
    {
      kind: "flow",
      title: "The explicit wrapper makes the mapping a declared interface",
      caption: "Wrapping the inner graph in a function that maps keys in and out is **more code, and the two schemas can now evolve separately** — which is 8.4's input-and-output-schema argument applied to graph composition. **If the inner graph belongs to another team, this is the form you want, because the mapping is a declared interface rather than a coincidence of naming.** Direct nesting couples the two schemas through shared key names that nobody wrote down.",
      cols: 3,
      nodes: [
        { id: "d", label: "Direct nesting", sub: "shared key names", tone: "accent" },
        { id: "c", label: "Coupled by a naming coincidence", sub: "nothing declared it", tone: "warn" },
        { id: "w", label: "A wrapper that maps keys", sub: "more code", tone: "good" },
        { id: "s", label: "The schemas evolve separately", sub: "8.4, at graph scope", tone: "good" },
        {
          id: "t",
          label: "Which is what a team boundary needs",
          sub: "a declared interface",
          tone: "teal"
        }
      ],
      edges: [["d", "c"], ["c", "w"], ["w", "s"], ["s", "t"]],
      t: "diagram",
      id: "dg-10_1-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "When the schemas should not be coupled (executed)",
      code: `def call_inner(state: S):
    result = inner_b.invoke({"content": state["text"], "steps": []})
    return {"text": result["content"], "steps": ["inner done"]}

g = StateGraph(S)
g.add_node("prepare", node("prepare"))
g.add_node("inner", call_inner)
g.add_edge(START, "prepare")
g.add_edge("prepare", "inner")
print(g.compile().invoke({"text": "hi", "steps": []}))`,
      out: "{'text': 'HI', 'steps': ['prepare', 'inner done']}",
      caption: "The mapping is explicit and in one place. Nothing is doubled, and nothing is lost."
    },
    {
      t: "p",
      text: "More code, and the two schemas can now evolve separately — which is 8.4's input-and-output schema argument applied to graph composition. If the inner graph belongs to another team, this is the form you want, because the mapping is a declared interface rather than a coincidence of naming."
    },
    {
      t: "h2",
      n: "04",
      id: "history",
      text: "Across the checkpoint boundary",
      sub: "A subgraph is one superstep"
    },
    {
      kind: "trace",
      title: "Five outer checkpoints, and the inner graph's steps are inside one of them",
      caption: "The outer run leaves **five checkpoints** and the nested graph's work appears as **one superstep of the parent** — so the inner steps are in the parent's state rather than in their own checkpoint history. Which has a consequence for 9.9's time travel: **you can replay the outer graph from before the nested node, and you cannot resume from the middle of the inner one**, because the parent never recorded a boundary there.",
      left: "outer checkpoint",
      codeW: 160,
      vars: ["next", "steps so far"],
      steps: [
        { code: "step=1", state: ["('clean',)", "prepare"], tone: "accent" },
        {
          code: "step=2",
          state: ["('finish',)", "prepare, clean, upper"],
          changed: [1],
          tone: "violet",
          note: "the inner graph, in one step"
        },
        { code: "step=3", state: ["()", "all four"], tone: "good" },
        { code: "so time travel", state: ["before the node, yes", "into it, no"], tone: "warn" }
      ],
      t: "diagram",
      id: "dg-10_1-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "The parent's history (executed)",
      code: `for c in app.get_state_history(t):
    print(
        f"step={c.metadata['step']:>2}  next={str(c.next):15} steps={c.values.get('steps')}"
    )`,
      out: `step= 2  next=()              steps=['clean', 'upper', 'finish']
step= 1  next=('finish',)     steps=['clean', 'upper']
step= 0  next=('inner',)      steps=[]
step=-1  next=('__start__',)  steps=[]`,
      caption: "The inner nodes do not appear — `clean` and `upper` arrived together in one step."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Which matters exactly when you want to look inside",
      body: [
        {
          t: "p",
          text: "The subgraph's internal steps are one superstep of the parent, so by default it is **opaque** in the parent's trace. `get_state(cfg, subgraphs=True)` exposes the inner tasks."
        },
        {
          t: "p",
          text: "That is the debugging cost of nesting, and it compounds with 8.9's drawing: the parent's drawn graph has a box you cannot see into. So a subgraph trades a flatter diagram for a less inspectable one, which is the opposite of what “tidying up a long graph” is trying to achieve."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "Looking inside: subgraphs=True (executed)",
      code: `asking = StateGraph(S)
asking.add_node("clean", node("clean", str.strip))
asking.add_node("ask", lambda state: {"steps": [f"human said {interrupt('publish?')}"]})
asking.add_edge(START, "clean")
asking.add_edge("clean", "ask")
parent = (
    StateGraph(S)
    .add_node("review", asking.compile())
    .add_edge(START, "review")
    .compile(checkpointer=InMemorySaver())
)

for ns, update in parent.stream(
    {"text": " hi ", "steps": []}, t, stream_mode="updates", subgraphs=True
):
    print(ns[0].split(":")[0] if ns else "(parent)", update)
s = parent.get_state(t, subgraphs=True)
print("parent waits at", s.next, "- inside:", s.tasks[0].state.next)
print(parent.invoke(Command(resume="yes"), t)["steps"])`,
      out: `review {'clean': {'text': 'hi', 'steps': ['clean']}}
review {'__interrupt__': (Interrupt(value='publish?', id='a516ef7d86547f01548608dd326d3fc7', response_schema=None),)}
(parent) {'__interrupt__': (Interrupt(value='publish?', id='a516ef7d86547f01548608dd326d3fc7', response_schema=None),)}
parent waits at ('review',) - inside: ('ask',)
['clean', 'human said yes']`,
      caption: "The subgraph was compiled **without** a checkpointer and uses the parent's. An `interrupt()` inside it pauses the whole run, and the resume goes to the parent."
    },
    {
      t: "h2",
      n: "05",
      id: "when",
      text: "When nesting is worth it",
      sub: "And when it is just moving code"
    },
    {
      kind: "matrix",
      title: "Three reasons to nest, and two reasons that are not reasons",
      caption: "The right-hand column is where the value is. **\"This graph is getting long\" — a long graph is not a bug**, and nesting to shorten a file buys you a schema boundary you then have to maintain. And **grouping nodes that always run together is already said by a sequence of edges**, so the nesting adds a name and nothing else. Reuse, independent testing and a team boundary are the three that pay.",
      cols: ["Worth it", "Not worth it"],
      rows: ["Reuse", "Testing", "Ownership"],
      cells: [
        [
          { text: "genuinely reused by more than one parent", tone: "good" },
          { text: "'this graph is getting long'", tone: "crit" }
        ],
        [
          { text: "independently testable AND tested", tone: "good" },
          { text: "grouping nodes that always run together", tone: "crit" }
        ],
        [{ text: "someone else owns the inner graph", tone: "good" }, "-"]
      ],
      t: "diagram",
      id: "dg-10_1-05-4"
    },
    {
      t: "table",
      head: ["worth it", "not worth it"],
      rows: [
        [
          "the inner graph is genuinely reused by more than one parent",
          "“this graph is getting long” — a long graph is not a bug"
        ],
        [
          "the inner graph is independently testable **and tested**",
          "grouping nodes that always run together — a sequence of edges already says that"
        ],
        ["a team boundary: someone else owns the inner graph", ""]
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "The test: can it be invoked alone, and does anyone do so?",
      body: [
        {
          t: "p",
          text: "If the inner graph is never invoked on its own, the nesting costs legibility — the control flow is now spread across two definitions and the parent's drawing has an opaque box — and buys nothing."
        },
        {
          t: "p",
          text: "Splitting a long graph is particularly tempting and particularly unhelpful: it does not reduce the number of nodes, the key-name coupling remains, and the reader now has to hold two files in their head instead of one long one."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Nest a graph, then uncouple it",
      difficulty: "advanced",
      minutes: 32,
      body: [
        {
          t: "p",
          text: "Write `connect(subgraph, into, out)`, which returns a node that calls the subgraph with an explicit mapping. A key that the subgraph does not have must be found **when the graph is built**, not in production."
        }
      ],
      requirements: [
        "No key is shared by accident",
        "Entries of the parent's list are not doubled",
        "A renamed inner key raises while building"
      ],
      hint: "A compiled graph describes its own keys: `sub.get_input_jsonschema()['properties']`.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a contract between parent and subgraph that a rename breaks visibly
def connect(sub, into: dict, out: dict):
    """into: {inner key: parent key}; out: {parent key: inner key}. Checked when the graph is built."""
    unknown = (set(into) - set(sub.get_input_jsonschema()["properties"])) | (
        set(out.values()) - set(sub.get_output_jsonschema()["properties"])
    )
    if unknown:
        raise KeyError(f"the subgraph has no key {sorted(unknown)}")

    def node(state):
        result = sub.invoke({i: state[p] for i, p in into.items()})
        return {p: result[i] for p, i in out.items()}

    return node

g = StateGraph(S)
g.add_node("inner", connect(inner_b, {"content": "text"}, {"text": "content"}))
g.add_edge(START, "inner")
print(g.compile().invoke({"text": "hi", "steps": ["old"]}))

try:
    connect(inner_b, {"body": "text"}, {"text": "content"})  # somebody renamed the key
except KeyError as e:
    print("found when building:", e)`,
        out: `{'text': 'HI', 'steps': ['old']}
found when building: "the subgraph has no key ['body']"`,
        notes: [
          {
            t: "p",
            text: "A compiled graph is a node. It receives the parent's values for all keys with the same name."
          },
          { t: "p", text: "Without a shared key nothing arrives and nothing is reported." },
          {
            t: "p",
            text: "With a shared list and `operator.add`, the parent's entries come back a second time."
          },
          {
            t: "p",
            text: "The test for nesting: does somebody invoke the inner graph on its own? If not, a longer flat graph is easier to read."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the subgraph whose output disappeared",
      body: [
        {
          t: "p",
          text: "A team extracts a retrieval pipeline into a subgraph. During the extraction the inner graph's key is renamed from `documents` to `docs` for brevity. The parent still declares `documents`. Everything compiles, the subgraph's own tests pass, and the parent sees an empty document list."
        },
        {
          t: "p",
          text: "State crosses the boundary by key name, so the inner graph's `docs` update has nowhere to land in a parent that has no `docs` key — and nothing reports it, because an update to a key not in the schema is discarded silently. The subgraph is working perfectly in isolation."
        },
        {
          t: "p",
          text: "The diagnostic is to stream the parent with `mode=\"updates\"` and look at what the subgraph node contributed: the key is simply absent. The structural fix is to stop relying on name coincidence — wrap the subgraph in a function with an explicit mapping, so the two schemas are connected by code that a rename breaks visibly rather than by a shared spelling."
        }
      ]
    }
  ],
  takeaways: [
    "**A compiled graph satisfies the node interface** — `add_node(name, compiled_graph)`.",
    "**State crosses the boundary by key name**, with no mapping layer.",
    "**So two graphs that look independent share a vocabulary.**",
    "**With no shared key the inner update is discarded silently** — 8.2's drop, across a boundary.",
    "**A function calling `subgraph.invoke()` with an explicit mapping uncouples them.**",
    "**Which is 8.4's schema argument applied to composition**, and right across a team boundary.",
    "**A subgraph is one superstep of the parent**, so inner nodes are absent from its history.",
    "**`get_state(cfg, subgraphs=True)` exposes them.**",
    "**And the parent's drawing has a box you cannot see into** (8.9).",
    "**So nesting trades a flatter diagram for a less inspectable one.**",
    "**Worth it when the inner graph is reused, independently tested, or owned by another team.**",
    "**Not worth it for ‘this graph is getting long’** — a long graph is not a bug.",
    "**The test: can it be invoked alone, and does anyone do so?**"
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "How does state cross the boundary between a parent graph and a subgraph used as a node?",
        options: [
          "Through an explicit mapping set at add_node",
          "By key name: whole state in, whole state out",
          "Only via keys in the subgraph's input schema",
          "A copy goes in; the parent ignores the return"
        ],
        answer: 1,
        why: "There is no mapping layer: matching is by name. That makes nesting trivial to set up and creates a coupling that no compile step can see — renaming a key in one graph silently stops data reaching the other, and the update to a key the parent does not declare is discarded without a word, which is the same behaviour as a node returning an undeclared key."
      },
      {
        stem: "A subgraph's key is renamed and the parent now sees an empty value. Why does nothing raise?",
        options: [
          "The subgraph failed silently, returning defaults",
          "Undeclared keys are discarded, as for any node",
          "The parent's reducer reset the value",
          "compile() should catch it but only warns"
        ],
        answer: 1,
        why: "A subgraph is a node, so its return value is subject to the same rule: keys outside the parent's schema are dropped. The subgraph's own tests still pass because it is correct in isolation. Streaming the parent with mode='updates' shows the key absent from that node's contribution, which localises it in one step."
      },
      {
        stem: "Why do a subgraph's internal nodes not appear in the parent's checkpoint history?",
        options: [
          "Checkpointers never recurse into compiled graphs",
          "It runs as one parent superstep",
          "The inner graph needs its own checkpointer",
          "Only conditional edges create checkpoint entries"
        ],
        answer: 1,
        why: "The parent sees one node, so one superstep, so one checkpoint covering the whole inner run. get_state with subgraphs=True exposes the inner tasks. The practical consequence is that nesting makes a region of the graph opaque in exactly the circumstances — debugging — when you most want to see into it."
      },
      {
        stem: "What is the weakest reason to extract a subgraph?",
        options: [
          "Another team owns the inner workflow",
          "The graph is long and splitting tidies it",
          "Two different parents invoke it directly",
          "The inner graph has its own test suite"
        ],
        answer: 1,
        why: "Splitting does not reduce the node count, preserves the key-name coupling, and spreads the control flow across two definitions while making the parent's diagram contain an opaque box. The useful test is whether the inner graph is ever invoked on its own: if nothing does, the nesting costs legibility and buys no reuse."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Subgraphs",
    questions: [
      {
        level: "core",
        q: "How do subgraphs work in LangGraph, and what is the catch?",
        strong: "A strong answer names the key-name coupling.",
        answer: [
          {
            t: "p",
            text: "A compiled graph satisfies the node interface, so you pass it to add_node like any function. That part is genuinely simple."
          },
          {
            t: "p",
            text: "The catch is how state crosses the boundary: by key name, with no mapping layer. The parent passes its whole state in and merges the whole state out, matching on spelling."
          },
          {
            t: "p",
            text: "So two graphs that look independent actually share a vocabulary. I tested it with an inner graph declaring 'content' where the parent declared 'text' — the inner graph ran, its update went nowhere the parent could see, and nothing raised. That is the same silent drop you get from a node returning a key outside the schema, now operating across what looks like a module boundary."
          },
          {
            t: "p",
            text: "If I wanted the schemas to stay separate I would not nest directly — I would write a node function that calls subgraph.invoke with an explicit mapping. More code, and the mapping is then code that a rename breaks visibly rather than a coincidence of naming."
          }
        ]
      },
      {
        level: "advanced",
        q: "When would you extract part of a graph into a subgraph?",
        strong: "A strong answer resists it for length and names the debugging cost.",
        answer: [
          {
            t: "p",
            text: "When the inner graph is genuinely invoked on its own by more than one caller, or when it crosses a team boundary. Those are the cases where the interface earns its cost."
          },
          {
            t: "p",
            text: "What I would push back on is extracting because a graph is getting long. That does not reduce the node count, it keeps the key-name coupling, and the reader now has two definitions to hold instead of one long one. A long graph is not a bug."
          },
          {
            t: "p",
            text: "There is also a specific debugging cost that argues against casual nesting. A subgraph is one superstep of the parent, so its internal nodes do not appear in the parent's checkpoint history — I measured a five-step parent history where two inner nodes arrived in a single step. You can get at them with get_state and subgraphs=True, but the default is opacity."
          },
          {
            t: "p",
            text: "And the parent's drawn graph now has a box you cannot see into, which is the opposite of what 'tidying up' is trying to achieve. The diagram is the fastest way into an unfamiliar graph, so making part of it opaque is a real loss."
          },
          {
            t: "p",
            text: "So my test is: can the inner graph be invoked alone, and does anyone actually do it? If not, the nesting is moving code rather than structuring it."
          }
        ]
      },
      {
        level: "core",
        q: "How would you organise a graph that has grown to thirty nodes?",
        strong: "A strong answer resists subgraphs as the first answer.",
        answer: [
          {
            t: "p",
            text: "Not with subgraphs, at least not first — because extracting them does not reduce the node count and makes part of the graph opaque."
          },
          {
            t: "p",
            text: "What I would do first is look at whether it is thirty nodes or three workflows that happen to share a schema. If the latter, the right move is separate graphs with separate entrypoints, not nesting — and that is a different change from extracting a subgraph, because the schemas get to diverge."
          },
          {
            t: "p",
            text: "Then naming and grouping conventions, which cost nothing: node names that say which phase they belong to, the state schema split into input, internal and output so the public surface is small, and nodes destructuring the keys they read on the first line so dependencies are greppable."
          },
          {
            t: "p",
            text: "The structural improvement that actually helps at that size is reducing the schema. Thirty nodes sharing twenty keys is the real complexity, because every key is readable and writable by all of them and nothing declares which nodes touch what. Cutting the schema cuts the coupling."
          },
          {
            t: "p",
            text: "I would reach for a subgraph only where something is genuinely invoked on its own by more than one caller, or where a team boundary means the two halves should evolve separately — and in the team case I would use a wrapper function with an explicit mapping rather than direct nesting, so the interface is code rather than a shared spelling."
          }
        ]
      }
    ]
  }
});
