EC.receiveLesson({
  id: "10.3",
  lede: "Five streaming modes, and the useful framing is what each one is **for** rather than what it emits. `values` is the progress view and emits the input state first, so a two-node graph yields three chunks. `updates` is the **debugging** view — what each node contributed, keyed by node name — and it is the only way to see 8.2's silently dropped key, because the key is simply absent from that node's contribution. `messages` streams tokens, which is what makes a chat UI feel responsive. And `custom` is the only way a node can report from **inside** itself: in every other mode a node that takes thirty seconds is atomic — it starts and it finishes.",
  objectives: [
    "Name the five modes and what each is for",
    "Use updates mode to find which node wrote a value",
    "Explain the off-by-one in values mode",
    "Emit progress from inside a long node",
    "Combine several modes in one call"
  ],
  prerequisites: ["8.9"],
  blocks: [
    { t: "h2", n: "01", id: "modes", text: "The modes, on one graph", sub: "Two nodes, three views" },
    {
      kind: "layers",
      title: "Five streaming modes, by what each is FOR",
      caption: "More useful than what each emits. `values` is the progress view and emits the input state **first**, so a two-node graph yields **three** chunks — a detail that becomes an off-by-one in a progress bar if you assume one chunk per node.",
      items: [
        {
          label: "values",
          sub: "the progress view — the whole state each superstep",
          tone: "accent",
          side: "3 chunks"
        },
        { label: "updates", sub: "only what each node changed", tone: "good", side: "2 chunks" },
        { label: "messages", sub: "token by token, for a UI", tone: "violet", side: "per token" },
        {
          label: "custom",
          sub: "your own progress events from inside a node",
          tone: "teal",
          side: "yours"
        },
        { label: "debug", sub: "tasks and checkpoints — verbose", tone: "warn", side: "verbose" }
      ],
      t: "diagram",
      id: "dg-10_3-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "values — the full state after each superstep (executed)",
      code: `import operator
from typing import Annotated, TypedDict
from langgraph.config import get_stream_writer
from langgraph.graph import START, StateGraph
from fake import FakeChatModel

class S(TypedDict, total=False):
    n: int
    trace: Annotated[list[str], operator.add]

g = StateGraph(S).add_sequence(
    [
        ("a", lambda s: {"n": s["n"] * 2, "trace": ["a"]}),
        ("b", lambda s: {"n": s["n"] * 10, "trace": ["b"]}),
    ]
)
app, start = g.add_edge(START, "a").compile(), {"n": 1, "trace": []}
for chunk in app.stream(start, stream_mode="values"):
    print(chunk)`,
      out: `{'n': 1, 'trace': []}
{'n': 2, 'trace': ['a']}
{'n': 20, 'trace': ['a', 'b']}`,
      caption: "Three chunks for two nodes — the first is the **input** state."
    },
    {
      t: "code",
      lang: "python",
      title: "updates — what each node returned (executed)",
      code: `for chunk in app.stream(start, stream_mode="updates"):
    print(chunk)

typo = (
    StateGraph(S)
    .add_node("typo", lambda s: {"m": 5, "trace": ["typo"]})
    .add_edge(START, "typo")
    .compile()
)
print("typo:", list(typo.stream(start, stream_mode="updates")))`,
      out: `{'a': {'n': 2, 'trace': ['a']}}
{'b': {'n': 20, 'trace': ['b']}}
typo: [{'typo': {'trace': ['typo']}}]`,
      caption: "Keyed by node name. The second graph returns `m`, which is not in the schema: in the stream the key is simply absent."
    },
    {
      t: "callout",
      kind: "insight",
      title: "`updates` is the debugging view",
      body: [
        {
          t: "p",
          text: "It answers the most common debugging question directly — *which node wrote this wrong value* — because every chunk is keyed by the node that produced it."
        },
        {
          t: "p",
          text: "And it is the only way to see 8.2's silently dropped key. A node that returns a key outside the schema has it discarded, so in `values` mode the key looks like one that was never written. In `updates` mode you see exactly what that node contributed, and the key is absent."
        }
      ]
    },
    { t: "h2", n: "02", id: "whatfor", text: "What each one is for", sub: "Five modes" },
    {
      kind: "matrix",
      title: "Five stream modes, and the one to internalise",
      caption: "**`updates` is the one worth internalising.** It shows what each node returned keyed by node name, so **when a key has the wrong value it names the node that wrote it in one step, and when a key is missing it shows the absence directly** — which between them cover the two commonest graph bugs in this course. `messages` is per **token** rather than per node, which is what makes a chat UI feel responsive. And `values` has 8.9's off-by-one: it emits the input before any node has run.",
      cols: ["Shows", "The view"],
      rows: ["values", "updates", "messages", "custom", "debug"],
      cells: [
        [
          "the full state after each superstep",
          { text: "progress - and it emits the input first", tone: "warn" }
        ],
        [
          { text: "what each node returned, by name", tone: "good" },
          { text: "debugging - the only way to see a dropped key", tone: "good" }
        ],
        ["LLM tokens as generated", { text: "user-facing: per token, not per node", tone: "good" }],
        ["whatever a node writes", "progress from inside a long node"],
        [
          "checkpoints, tasks, results",
          { text: "the runtime itself - rarely what you want", tone: "accent" }
        ]
      ],
      t: "diagram",
      id: "dg-10_3-02-1"
    },
    {
      t: "dl",
      items: [
        [
          "`values`",
          "The full state after each superstep — a **progress** view. Note the off-by-one: it emits the input state before any node has run."
        ],
        [
          "`updates`",
          "What each node returned, keyed by node name — the **debugging** view, and the only way to see a dropped key."
        ],
        [
          "`messages`",
          "LLM tokens as they are generated, with metadata — **user-facing** streaming. Per token, not per node, which is what makes a chat UI feel responsive."
        ],
        [
          "`custom`",
          "Whatever a node writes through the stream writer — **progress from inside** a long node."
        ],
        [
          "`debug`",
          "Checkpoints, tasks and their results — for understanding the **runtime itself**, rarely what an application wants."
        ]
      ]
    },
    { t: "h2", n: "03", id: "several", text: "Several modes at once", sub: "Tagged tuples" },
    {
      kind: "flow",
      title: "Two modes from one call, because running it twice is not equivalent",
      caption: "A UI can take `messages` for the text and `updates` for a progress indicator from **one** call. Which matters for a sharper reason than efficiency: **running the graph twice is not merely wasteful — a graph with side effects or a checkpointer cannot be run twice equivalently.** The second run resumes from the first's checkpoint, so it is not a repeat, it is a continuation.",
      cols: 3,
      nodes: [
        { id: "o", label: "One call, two modes", sub: "messages and updates", tone: "violet" },
        { id: "t", label: "Text for the user", sub: "per token", tone: "good" },
        { id: "p", label: "Progress from node names", sub: "per superstep", tone: "good" },
        {
          id: "w",
          label: "Running twice is not equivalent",
          sub: "with side effects or a checkpointer",
          tone: "crit"
        },
        { id: "c", label: "The second run continues the first", sub: "it is not a repeat", tone: "crit" }
      ],
      edges: [["o", "t"], ["o", "p"], ["w", "c"], ["t", "w"]],
      t: "diagram",
      id: "dg-10_3-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "Several modes: each chunk says which one it is (executed)",
      code: `for mode, chunk in app.stream(start, stream_mode=["values", "updates"]):
    print(mode, chunk)
print()
for part in app.stream(
    start, stream_mode=["updates"], version="v2"
):  # the newer form: the same dict for every mode
    print(part)`,
      out: `values {'n': 1, 'trace': []}
updates {'a': {'n': 2, 'trace': ['a']}}
values {'n': 2, 'trace': ['a']}
updates {'b': {'n': 20, 'trace': ['b']}}
values {'n': 20, 'trace': ['a', 'b']}

{'type': 'updates', 'ns': (), 'data': {'a': {'n': 2, 'trace': ['a']}}}
{'type': 'updates', 'ns': (), 'data': {'b': {'n': 20, 'trace': ['b']}}}`,
      caption: "Each chunk is tagged with the mode that produced it. `version=\"v2\"` also adds `ns`, the subgraph a chunk comes from."
    },
    {
      t: "p",
      text: "So a UI can take `messages` for the text and `updates` for a progress indicator from **one** call, without running the graph twice. Which matters because running it twice is not merely wasteful — a graph with side effects or a checkpointer cannot be run twice equivalently."
    },
    {
      t: "h2",
      n: "04",
      id: "custom",
      text: "custom: reporting from inside a node",
      sub: "The only way"
    },
    {
      kind: "trace",
      title: "custom is the only way a long node reports anything",
      caption: "Every other mode emits **at a node boundary**, so a node that takes thirty seconds is silent for thirty seconds — `updates` fires once, when it finishes. The stream writer emits from **inside**, so `step 1 of 3`, `step 2 of 3`, `step 3 of 3` arrive while the node is still running. Which is the gap in the other four modes rather than a convenience: **node granularity is the wrong granularity for a slow node.**",
      left: "emitted from inside the node",
      codeW: 230,
      vars: ["payload"],
      steps: [
        { code: "writer({'progress': ...})", state: ["step 1 of 3"], tone: "good" },
        { code: "writer({'progress': ...})", state: ["step 2 of 3"], tone: "good" },
        { code: "writer({'progress': ...})", state: ["step 3 of 3"], tone: "good" },
        { code: "updates would have emitted", state: ["once, at the end"], changed: [0], tone: "crit" }
      ],
      t: "diagram",
      id: "dg-10_3-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "A node that emits progress (executed)",
      code: `def read_document(name):  # an ordinary function, deep inside the node
    get_stream_writer()({"progress": f"reading {name}"})

def slow(state):
    for name in ("a.pdf", "b.pdf", "c.pdf"):
        read_document(name)
    return {"trace": ["slow"]}

working = StateGraph(S).add_node("slow", slow).add_edge(START, "slow").compile()
for chunk in working.stream(start, stream_mode=["custom", "updates"]):
    print(chunk)`,
      out: `('custom', {'progress': 'reading a.pdf'})
('custom', {'progress': 'reading b.pdf'})
('custom', {'progress': 'reading c.pdf'})
('updates', {'slow': {'trace': ['slow']}})`,
      caption: "Three updates from one node, before it returned."
    },
    {
      t: "code",
      lang: "python",
      title: "messages — the tokens of a model (executed)",
      code: `model = FakeChatModel(["Refunds take 30 days.", "internal note"])

def answer(state):
    model.invoke("question")  # plain invoke: the runtime streams it anyway
    return {"trace": ["answer"]}

def note(state):
    model.invoke("summarise for the log")
    return {"trace": ["note"]}

g = (
    StateGraph(S)
    .add_sequence([("answer", answer), ("note", note)])
    .add_edge(START, "answer")
)
chat = g.compile()
for token, meta in chat.stream(start, stream_mode="messages"):
    print(f"{meta['langgraph_node']:7} {token.content!r}")`,
      out: `answer  'Refunds '
answer  'take '
answer  '30 '
answer  'days.'
note    'internal '
note    'note'`,
      caption: "Every model call in the graph appears here, also the internal note. A chat UI must filter by `langgraph_node` (or by tags), or the user reads things that were not meant for them."
    },
    {
      t: "callout",
      kind: "mental",
      title: "Without it, a node is atomic from the outside",
      body: [
        {
          t: "p",
          text: "In every other mode a node starts and finishes — there is no intermediate observation. For a node doing a thirty-second retrieval over a large corpus, or iterating a list of documents, `custom` is the difference between a progress bar and a spinner."
        },
        {
          t: "p",
          text: "It is also the right place for domain progress rather than framework progress. *“Processing document 4 of 12”* is something only the node knows, and no amount of graph-level streaming can infer it."
        }
      ]
    },
    { t: "h2", n: "05", id: "choosing", text: "Choosing", sub: "Practical defaults" },
    {
      kind: "layers",
      title: "Five situations, and the mode each one wants",
      caption: "Read as a lookup. The first row is two modes rather than one, which §03 showed costs nothing. The fourth carries its own warning — **`values` for a progress bar, remembering the off-by-one**, or the bar starts at one step of progress that has not happened. And the last row is honest about `debug`: it exists for understanding the runtime, **which is rarely what an application wants.**",
      items: [
        { label: "A chat UI", sub: "messages, plus updates for progress", tone: "good" },
        { label: "A long workflow", sub: "custom, from inside the slow nodes", tone: "good" },
        { label: "Debugging", sub: "updates - what each node contributed", tone: "violet" },
        { label: "A progress bar", sub: "values - remembering the off-by-one", tone: "warn" },
        {
          label: "Understanding the runtime",
          sub: "debug - rarely what an application wants",
          tone: "accent"
        }
      ],
      t: "diagram",
      id: "dg-10_3-05-4"
    },
    {
      t: "table",
      head: ["situation", "mode"],
      rows: [
        ["a chat UI", "`messages`, plus `updates` for progress"],
        ["a long workflow", "`custom` from inside the slow nodes"],
        ["debugging", "`updates` — what each node contributed"],
        ["a progress bar", "`values` — remembering the off-by-one"],
        ["understanding the runtime", "`debug` — rarely what an application wants"]
      ]
    },
    {
      t: "p",
      text: "The one to internalise is `updates`. When a key has the wrong value it names the node that wrote it in one step, and when a key is missing it shows the absence directly — which between them cover the two commonest graph bugs in this course."
    },
    {
      t: "code",
      lang: "python",
      title: "The writer from the runtime (executed)",
      code: `from langgraph.runtime import Runtime

def node(state, runtime: Runtime):
    runtime.stream_writer({"progress": "halfway"})
    return {}

print(
    list(
        StateGraph(S)
        .add_node("n", node)
        .add_edge(START, "n")
        .compile()
        .stream(start, stream_mode="custom")
    )
)`,
      out: "[{'progress': 'halfway'}]",
      caption: "The same channel as `get_stream_writer()`, reached through the typed `runtime` argument (10.7)."
    },
    {
      t: "p",
      text: "The fetched form is the one that matters for §04’s argument, because the slow thing is often not the node — it is a function three frames down that the node called. `get_stream_writer()` works there without threading a parameter through every layer, which is the difference between reporting progress from inside a long operation and reporting it from around one."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Streaming values when you needed updates",
      body: [
        {
          t: "p",
          text: "The `values` mode emits the whole state after each step, so a client that renders it shows the full transcript repeatedly and a key that a node failed to write is invisible — it simply keeps its old value. Debugging a graph in this mode hides exactly the bugs you are looking for."
        },
        {
          t: "p",
          text: "Use `updates` while debugging, because it shows what each node contributed and makes a missing write obvious; use `messages` or `custom` for user-facing progress."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Stream a graph five ways",
      difficulty: "core",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "Build the event stream for a chat page from **one** graph run: progress messages, the tokens of the answer, and the finished steps. An internal model call in the same graph must not reach the page."
        }
      ],
      requirements: [
        "One call to `stream` with several modes",
        "Progress comes from inside a slow node",
        "Only tokens of the node `answer` are sent",
        "Events are formatted as server-sent events"
      ],
      hint: "With `version='v2'` every part is a dict with `type` and `data`. For messages, `data` is a pair of token and metadata.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# one stream for a chat page: tokens of the answer, progress, and finished steps, as
# server-sent events
import json

def events(app, inputs, visible=("answer",)):
    for part in app.stream(
        inputs, stream_mode=["messages", "custom", "updates"], version="v2"
    ):
        kind, data = part["type"], part["data"]
        if kind == "messages":
            token, meta = data
            if meta["langgraph_node"] in visible and token.content:
                yield "token", token.content
        elif kind == "custom":
            yield "progress", data["progress"]
        else:
            yield "step", list(data)[0]

def sse(event, data):  # the text format that browsers read with EventSource
    return f"event: {event}\\ndata: {json.dumps(data)}\\n\\n"

model = FakeChatModel(["It takes 30 days.", "secret internal note"])
g = (
    StateGraph(S)
    .add_sequence([("search", slow), ("answer", answer), ("note", note)])
    .add_edge(START, "search")
)
page = list(events(g.compile(), start))
for e in page:
    print(e)
print(sse(*page[0]), end="")
assert "secret" not in "".join(d for k, d in page if k == "token")`,
        out: `('progress', 'reading a.pdf')
('progress', 'reading b.pdf')
('progress', 'reading c.pdf')
('step', 'search')
('token', 'It ')
('token', 'takes ')
('token', '30 ')
('token', 'days.')
('step', 'answer')
('step', 'note')
event: progress
data: "reading a.pdf"`,
        notes: [
          {
            t: "p",
            text: "`values` shows the progress of the state, `updates` who wrote what, `messages` tokens, `custom` your own events, and `debug` everything."
          },
          {
            t: "p",
            text: "One call delivers all of them. A second run for a second mode would repeat every side effect."
          },
          { t: "p", text: "The filter by node keeps internal model calls away from the user." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the thirty-second silence",
      body: [
        {
          t: "p",
          text: "A research agent takes between twenty and forty seconds per request. The UI streams in `values` mode and shows a progress indicator that updates once per superstep — but most of the time is inside a single retrieval-and-rerank node, so the user sees one update and then nothing for half a minute."
        },
        {
          t: "p",
          text: "Every other mode treats a node as atomic, so there is no graph-level way to observe progress within it. The node is doing twelve document fetches and a reranking pass, and all of that is invisible by construction."
        },
        {
          t: "p",
          text: "`custom` with a stream writer is the mechanism, and the design point is what to emit: domain progress rather than technical steps. *“Searching 12 sources”*, *“Read 7 of 12”*, *“Ranking results”* are things only the node knows and exactly what a user wants to see. Adding a second mode to the existing stream call costs nothing — chunks arrive tagged — so this is a change inside one node plus one argument, not a restructuring."
        }
      ]
    }
  ],
  takeaways: [
    "**`values` emits the input state first** — a two-node graph yields three chunks.",
    "**`updates` is keyed by node name**, so it names the node that wrote a value.",
    "**And it is the only way to see 8.2's silently dropped key.**",
    "**`messages` streams tokens**, per token rather than per node.",
    "**`custom` is the only way a node reports from inside itself.**",
    "**In every other mode a node is atomic** — it starts and it finishes.",
    "**So for a long node, `custom` is the difference between a progress bar and a spinner.**",
    "**And it carries domain progress the graph cannot infer** — ‘document 4 of 12’.",
    "**`debug` emits checkpoints and tasks**, for the runtime rather than an application.",
    "**Several modes in one call yield tagged tuples.**",
    "**So a UI gets tokens and progress without running the graph twice** — which it could not do equivalently.",
    "**Defaults**: `messages` plus `updates` for chat, `custom` for long nodes, `updates` for debugging.",
    "**The one to internalise is `updates`** — it covers the two commonest graph bugs in this course."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Why does a two-node graph produce three chunks in values mode?",
        options: [
          "The final state is emitted twice, once per node",
          "It emits the input state, then each superstep",
          "Each node emits both its input and its output",
          "The END sentinel produces a chunk of its own"
        ],
        answer: 1,
        why: "The first chunk is the state as passed in, which is useful for a UI that wants to render the starting point but produces an off-by-one if you are counting supersteps. For a progress bar driven by chunk count, that first emission makes the denominator nodes-plus-one rather than nodes."
      },
      {
        stem: "A node's update does not appear in the final state. Which mode diagnoses it fastest?",
        options: [
          "values, as the state lacks the key",
          "updates, where the key is absent",
          "debug, which logs schema mismatches",
          "custom, if the node streams its update"
        ],
        answer: 1,
        why: "In values mode a key that was discarded is indistinguishable from one that was never written. updates mode emits each node's contribution keyed by node name, so a key the author believed was returned is visibly missing from that node's chunk — which narrows a silently dropped key to one node in a single observation."
      },
      {
        stem: "What can custom mode do that no other mode can?",
        options: [
          "Stream individual LLM tokens",
          "Report progress from inside a node",
          "Emit the checkpoint after each superstep",
          "Tag chunks with their originating mode"
        ],
        answer: 1,
        why: "Every other mode observes a node only at its boundaries: it starts and it finishes. A node performing twelve fetches and a reranking pass is one opaque event. The stream writer lets the node emit domain progress — 'read 7 of 12' — which is information only the node has and which no graph-level mechanism could infer."
      },
      {
        stem: "Why stream with several modes in one call rather than streaming twice?",
        options: [
          "It is marginally faster than two calls",
          "Runs are not repeatable; chunks come tagged",
          "Several modes share one serialisation pass",
          "Only the first call receives messages mode"
        ],
        answer: 1,
        why: "Beyond the wasted work, a second run of a stateful graph is not the same run: side effects repeat and a checkpointer records a second execution on the thread. Passing a list of modes yields tuples tagged with the originating mode, so a UI can take tokens for the text and updates for progress from one execution."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Streaming",
    questions: [
      {
        level: "core",
        q: "Which streaming mode would you use for a chat UI?",
        strong: "A strong answer combines messages with updates.",
        answer: [
          {
            t: "p",
            text: "messages for the text, and updates alongside it for progress — passed as a list in one call, so the chunks arrive tagged with their mode."
          },
          {
            t: "p",
            text: "messages is per token rather than per node, which is what makes the response feel responsive. updates tells me which node is running, so the UI can say 'searching' and then 'writing' instead of showing an undifferentiated spinner."
          },
          {
            t: "p",
            text: "The reason to combine rather than stream twice is not just efficiency: a second run of a stateful graph is a different run. Side effects repeat and the checkpointer records another execution on that thread."
          },
          {
            t: "p",
            text: "If any node is slow internally I would add custom as well, with the node emitting domain progress through the stream writer. Otherwise a node doing twelve fetches is one opaque event, and the user sees nothing for however long it takes."
          }
        ]
      },
      {
        level: "advanced",
        q: "How do you debug a graph where a value is wrong?",
        strong: "A strong answer reaches for updates mode and knows why.",
        answer: [
          {
            t: "p",
            text: "Stream it with stream_mode='updates', which is the view that answers the question directly."
          },
          {
            t: "p",
            text: "Each chunk is keyed by node name and contains what that node contributed, so 'which node wrote this' is one observation rather than an inference. In values mode I would see the state changing and have to work backwards to the node responsible."
          },
          {
            t: "p",
            text: "It also catches the failure that is otherwise close to invisible. A node returning a key that is not in the schema has that key discarded silently — so in values mode it looks like a key that was never written, and the node's own unit test passes because the test asserts on the returned dict. In updates mode you see exactly what reached the state from that node, and the key is simply absent."
          },
          {
            t: "p",
            text: "Those two cases — a wrong value and a missing one — are between them most of the graph bugs I have hit, and updates mode addresses both."
          },
          {
            t: "p",
            text: "After that I would draw the graph, which catches the structural problems compile does not: a node never connected to END, or a branch unreachable because a router never returns its key."
          }
        ]
      },
      {
        level: "core",
        q: "A user complains your agent feels slow. What do you change?",
        strong: "A strong answer separates perceived from actual latency.",
        answer: [
          {
            t: "p",
            text: "First I would work out whether it is slow or feels slow, because the fixes are completely different and the second is usually cheaper."
          },
          {
            t: "p",
            text: "For perceived latency, streaming is the lever. Tokens as they are generated rather than a complete response at the end, plus node-level progress so the UI can say what is happening instead of showing an undifferentiated spinner. Both from one stream call with a list of modes, so the chunks arrive tagged."
          },
          {
            t: "p",
            text: "The gap that catches people is a single slow node. Every mode except custom treats a node as atomic — it starts and it finishes — so a node doing twelve retrievals and a reranking pass is one opaque event lasting half a minute. The stream writer is the only way to report from inside it, and what I would emit is domain progress: 'searching 12 sources', 'read 7 of 12'. That is information only the node has."
          },
          {
            t: "p",
            text: "For actual latency I would build the per-query budget before changing anything, because the answer is usually not where people look — a cross-encoder reranker dominating, or a query embedding that is a larger fixed cost than the whole vector search."
          },
          {
            t: "p",
            text: "And I would check the stage ordering before adding capacity, since putting a cheap narrowing pass before an expensive stage can halve total latency while improving quality."
          }
        ]
      }
    ]
  }
});
