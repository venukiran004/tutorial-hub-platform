EC.receiveLesson({
  id: "8.3",
  lede: "The default reducer is **replacement**, and that single fact is the most common source of LangGraph bugs. Two nodes appending to a `List[str]` in sequence leaves you with `['from b']` — the first update is gone, the types are correct, nothing raises. Then the same missing reducer on a *parallel* path is a hard error: `InvalidUpdateError: Can receive only one value per step`. So one mistake is silent data loss on a sequential path and a loud failure on a fan-in, which means a graph can work for months, grow one parallel branch, and fail immediately — with the error pointing at a mistake that was already there.",
  objectives: [
    "Show that the default reducer is replacement",
    "Declare a reducer with Annotated and explain its signature",
    "Explain why a reducer is required for concurrent writes",
    "Say which reducers are safe under reordering",
    "Distinguish add_messages from operator.add"
  ],
  prerequisites: ["8.2"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "default",
      text: "The default overwrites",
      sub: "Silently, with the right types"
    },
    {
      kind: "trace",
      title: "The default reducer is replacement",
      caption: "The most common source of LangGraph bugs. Two nodes appending to a `List[str]` in sequence leaves you with **`['from b']`** — the first update is gone, the types are correct and nothing raises.",
      left: "what runs",
      codeW: 300,
      vars: ["without a reducer", "with add"],
      steps: [
        { code: "initial state", state: ["[]", "[]"] },
        {
          code: "node_a returns {“log”: [“from a”]}",
          state: ["['from a']", "['from a']"],
          changed: [0, 1]
        },
        {
          code: "node_b returns {“log”: [“from b”]}",
          state: ["['from b']", "['from a', 'from b']"],
          changed: [0, 1],
          note: "a’s update is gone",
          tone: "crit"
        }
      ],
      t: "diagram",
      id: "dg-8_3-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "Two nodes, one key, no reducer (executed)",
      code: `import operator
from typing import Annotated, TypedDict
from langgraph.graph import END, START, StateGraph

class NoReducer(TypedDict):
    messages: list[str]

def a(state):
    return {"messages": ["from a"]}

def b(state):
    return {"messages": ["from b"]}

def in_sequence(schema):
    g = StateGraph(schema)
    g.add_node("a", a)
    g.add_node("b", b)
    g.add_edge(START, "a")
    g.add_edge("a", "b")
    g.add_edge("b", END)
    return g.compile()

print(in_sequence(NoReducer).invoke({"messages": []}))`,
      out: "{'messages': ['from b']}",
      caption: "`'from a'` is gone."
    },
    {
      t: "callout",
      kind: "trap",
      title: "The type says List and the runtime has no idea you meant append",
      body: [
        {
          t: "p",
          text: "The default reducer is replacement, so each node's update overwrites the key entirely. `List[str]` describes the *shape* of the value, not how two values combine — there is nothing in a type annotation that could express “concatenate”."
        },
        {
          t: "p",
          text: "This is the single most common LangGraph bug and it is silent: the types are right, nothing raises, and history quietly does not accumulate. The symptom appears much later as a conversation that has forgotten everything but the last turn."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "annotated",
      text: "A reducer is the merge function",
      sub: "Declared in the annotation"
    },
    {
      kind: "flow",
      title: "Annotated's second argument is read by the runtime",
      caption: "The signature is **`reducer(current_value, node_update) -> new_value`**, and `operator.add` on two lists is concatenation. The point worth being precise about: **the annotation is not documentation here — it is the mechanism.** `Annotated[list, operator.add]` is read by the runtime to decide how to merge that key, so a type hint is doing load-bearing work, which is unusual enough to catch people.",
      cols: 3,
      nodes: [
        { id: "a", label: "Annotated[list, operator.add]", sub: "a type hint", tone: "accent" },
        { id: "r", label: "The second argument is read", sub: "by the runtime", tone: "violet" },
        { id: "s", label: "reducer(current, update) -> new", sub: "the signature", tone: "violet" },
        { id: "c", label: "So a hint is load-bearing", sub: "not documentation", tone: "good" },
        {
          id: "u",
          label: "Which is unusual enough to catch people",
          sub: "remove it and behaviour changes",
          tone: "teal"
        }
      ],
      edges: [["a", "r"], ["r", "s"], ["s", "c"], ["c", "u"]],
      t: "diagram",
      id: "dg-8_3-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Annotated metadata is the reducer (executed)",
      code: `class WithReducer(TypedDict):
    messages: Annotated[list[str], operator.add]

print(in_sequence(WithReducer).invoke({"messages": []}))`,
      out: "{'messages': ['from a', 'from b']}",
      caption: "The runtime now calls `operator.add(existing, update)` for that key."
    },
    {
      t: "trace",
      kind: "state",
      title: "The same two nodes, with and without a reducer",
      caption: "Choose the schema. Both nodes return exactly the same updates.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 55, label: "START" },
          { id: "a", x: 228, y: 55, label: "a" },
          { id: "b", x: 412, y: 55, label: "b" },
          { id: "__end__", x: 595, y: 55, label: "END" }
        ],
        edges: [["__start__", "a", "", false], ["a", "b", "", false], ["b", "__end__", "", false]],
        width: 640,
        height: 110
      },
      runs: [
        {
          label: "no reducer",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["messages", null, "[]", true]],
              next: ["a"],
              note: ""
            },
            {
              label: "a",
              active: ["a"],
              done: [],
              ups: [["a", "{messages: [from a]}"]],
              rows: [["messages", "[]", "[from a]", true]],
              next: ["b"],
              note: "`a` writes its list."
            },
            {
              label: "b",
              active: ["b"],
              done: ["a"],
              ups: [["b", "{messages: [from b]}"]],
              rows: [["messages", "[from a]", "[from b]", true]],
              next: ["__end__"],
              note: "`b` returns `['from b']`, and the runtime **replaces** the value. The first entry is lost."
            }
          ]
        },
        {
          label: "operator.add",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["messages", null, "[]", true]],
              next: ["a"],
              note: ""
            },
            {
              label: "a",
              active: ["a"],
              done: [],
              ups: [["a", "{messages: [from a]}"]],
              rows: [["messages", "[]", "[from a]", true]],
              next: ["b"],
              note: "`a` writes its list."
            },
            {
              label: "b",
              active: ["b"],
              done: ["a"],
              ups: [["b", "{messages: [from b]}"]],
              rows: [["messages", "[from a]", "[from a, from b]", true]],
              next: ["__end__"],
              note: "`b` returns the same `['from b']`. This time the runtime calls `operator.add(old, new)`."
            }
          ]
        }
      ]
    },
    {
      t: "p",
      text: "So the signature is `reducer(current_value, node_update) -> new_value`, and `operator.add` on two lists is concatenation. The annotation is not documentation here — it is the mechanism, and `Annotated`'s second argument is read by the runtime."
    },
    {
      t: "h2",
      n: "03",
      id: "parallel",
      text: "Where it actually matters",
      sub: "And the failure changes character"
    },
    {
      kind: "trace",
      title: "Without a reducer, a concurrent write is an error",
      caption: "Two nodes writing the same key in one superstep **raises `InvalidUpdateError: can receive only one value per step`** — it does not pick one, and it does not silently drop one. Which **reframes what a reducer is for: it is not an optimisation for accumulating history, it is what makes concurrent writes to a key possible at all.** A key that two nodes can **ever** write needs one, and the fan-in is what forces you to notice.",
      left: "configuration",
      codeW: 170,
      vars: ["result of a fan-in"],
      steps: [
        { code: "no reducer", state: ["InvalidUpdateError"], tone: "crit", note: "one value per step" },
        { code: "operator.add", state: ["{'found': ['left', 'right']}"], changed: [0], tone: "good" },
        { code: "so a reducer", state: ["makes the write possible at all"], tone: "violet" }
      ],
      t: "diagram",
      id: "dg-8_3-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "Two parallel nodes writing the same key (executed)",
      code: `def in_parallel(schema, nodes):
    g = StateGraph(schema)
    for name, node in nodes.items():
        g.add_node(name, node)
        g.add_edge(START, name)
    return g.compile()

for schema in (NoReducer, WithReducer):
    try:
        print(
            schema.__name__,
            in_parallel(schema, {"a": a, "b": b}).invoke({"messages": []}),
        )
    except Exception as e:
        print(schema.__name__, type(e).__name__, str(e).splitlines()[0])`,
      out: `NoReducer InvalidUpdateError At key 'messages': Can receive only one value per step. Use an Annotated key to handle multiple values.
WithReducer {'messages': ['from a', 'from b']}`,
      caption: "Loud, specific, and it names the fix."
    },
    {
      t: "callout",
      kind: "insight",
      title: "The same mistake, two completely different failures",
      body: [
        {
          t: "p",
          text: "Without a reducer the runtime has two updates for one key in one superstep and no rule to combine them, so it refuses — loudly, with the remedy in the message. That is good design."
        },
        {
          t: "p",
          text: "Contrast it with part 1: the **same** missing reducer is silent data loss on a sequential path. So a graph can work for months, grow one parallel branch, and fail immediately — and the error will be pointing at a mistake that was already there, corrupting history the whole time."
        }
      ]
    },
    {
      t: "p",
      text: "That reframes what a reducer is for. It is not an optimisation for accumulating history; it is what makes concurrent writes to a key **possible at all**. A key that two nodes can ever write needs one, and the fan-in is what forces you to notice."
    },
    {
      t: "h2",
      n: "04",
      id: "order",
      text: "Reducers and ordering",
      sub: "The runtime chooses the order, not you"
    },
    {
      kind: "matrix",
      title: "Reducers whose result does not depend on the order",
      caption: "So **a reducer whose result depends on order produces nondeterministic state.** The distinction that matters is not associativity: **`operator.add` on lists is associative and *not* commutative** — `[a] + [b]` is not `[b] + [a]` — so list concatenation at a fan-in records the **scheduling order**, not a meaningful one. Numbers, set union, max and min are all safe; \"last write wins\" is the worst case, because **which write is last is not a question with an answer.**",
      cols: ["Safe under reordering", "Not safe"],
      rows: ["Arithmetic", "Sets", "Extremes", "Lists", "Overwrite"],
      cells: [
        [{ text: "operator.add on numbers", tone: "good" }, "-"],
        [{ text: "set union", tone: "good" }, "-"],
        [{ text: "max / min", tone: "good" }, "-"],
        ["-", { text: "list concatenation - order is scheduling", tone: "crit" }],
        ["-", { text: "'last write wins' - which write is last?", tone: "crit" }]
      ],
      t: "diagram",
      id: "dg-8_3-04-3"
    },
    {
      t: "p",
      text: "Which of two parallel updates is applied first? Not the one that finishes first. LangGraph **sorts the tasks by node name** before it applies their updates, so the result is the same in every run. The program gives the first node the shortest wait and shows it."
    },
    {
      t: "code",
      lang: "python",
      title: "The order of parallel updates (executed)",
      code: `import time

def node(name, wait):
    def run(state):
        time.sleep(wait)
        return {"messages": [name]}

    return run

fast_first = {
    "zeta": node("zeta", 0),
    "alpha": node("alpha", 0.2),
    "mid": node("mid", 0.1),
}
print("finished:  zeta, mid, alpha")
print(
    "applied:  ",
    ", ".join(
        in_parallel(WithReducer, fast_first).invoke({"messages": []})["messages"]
    ),
)`,
      out: `finished:  zeta, mid, alpha
applied:   alpha, mid, zeta`,
      caption: "Alphabetical, whatever the speed. Branches created with `Send` (lesson 10.2) are applied in the order in which they were created."
    },
    {
      t: "table",
      head: ["safe under reordering", "not safe"],
      rows: [
        ["`operator.add` on numbers", "list concatenation — the order follows the node names"],
        ["set union", "“last write wins” — the last *name* wins, so renaming a node changes the result"],
        ["max / min", ""]
      ]
    },
    {
      t: "callout",
      kind: "warn",
      title: "The order is stable, and it means nothing",
      body: [
        {
          t: "p",
          text: "The list comes out in the order of the node names. For a set of retrieved documents that does not matter. It does matter when the list is read as a sequence, because renaming a node then changes the result."
        },
        {
          t: "p",
          text: "If the order matters, store a sort key with each entry (a time, a position, a score) and sort in the reader or in the reducer, or give each node its own key."
        }
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "custom",
      text: "A custom reducer",
      sub: "Any callable of (current, update)"
    },
    {
      t: "code",
      lang: "python",
      title: "Deduplicating a fan-in (executed)",
      code: `def merge_unique(current: list[str], update: list[str]) -> list[str]:
    return list(dict.fromkeys(current + update))  # keeps the first of each, in order

class Docs(TypedDict):
    docs: Annotated[list[str], merge_unique]

fetchers = {
    "fetch_web": lambda s: {"docs": ["doc1", "doc2"]},
    "fetch_wiki": lambda s: {"docs": ["doc2", "doc3"]},
}
print(in_parallel(Docs, fetchers).invoke({"docs": []}))`,
      out: "{'docs': ['doc1', 'doc2', 'doc3']}",
      caption: "`doc2` was returned by both fetchers and appears once."
    },
    {
      t: "code",
      lang: "python",
      title: "Deduplicating a fan-in",
      code: `def merge_unique(current, update):
    out = list(current)
    for x in update:
        if x not in out:
            out.append(x)
    return out

class S4(TypedDict):
    docs: Annotated[List[str], merge_unique]`,
      out: `  two parallel fetchers returning overlapping docs:
    {'docs': ['doc1', 'doc2', 'doc3']}`,
      caption: "`doc2` was returned by both fetchers and appears once."
    },
    {
      t: "p",
      text: "Which is 7.2's multi-query union expressed as a reducer. Deduplicating a fan-in is a **state-merge** concern, so putting it in the reducer means no node has to know that a sibling might return the same document — and that is exactly the coupling a reducer exists to remove."
    },
    {
      t: "h2",
      n: "06",
      id: "addmessages",
      text: "add_messages is not operator.add",
      sub: "And the difference is load-bearing"
    },
    {
      kind: "layers",
      title: "Three things add_messages does that operator.add does not",
      caption: "It is not a convenience alias. **It coerces dicts and strings into `Message` objects**, so a node can return a plain string. **It assigns an id to messages that lack one.** And **it replaces a message whose id matches an existing one** — which is the behaviour that makes an edit-in-place possible at all, and the one that will surprise you if you assumed append-only semantics.",
      items: [
        { label: "Coercion", sub: "turns dicts and strings into Message objects" },
        { label: "Identity", sub: "assigns an id to messages that lack one" },
        {
          label: "Replacement",
          sub: "REPLACES a message whose id already exists - not append-only",
          tone: "violet"
        }
      ],
      t: "diagram",
      id: "dg-8_3-06-5"
    },
    {
      t: "p",
      text: "LangGraph ships `add_messages` for message lists. It does three things `operator.add` does not: coerces dicts and strings into `Message` objects, assigns an id to messages that lack one, and **replaces** a message whose id matches an existing one."
    },
    {
      t: "code",
      lang: "python",
      title: "add_messages replaces by id (executed)",
      code: `from langchain_core.messages import AIMessage, HumanMessage, RemoveMessage
from langgraph.graph.message import add_messages

history = [HumanMessage("hello", id="m1")]
line = lambda ms: [(m.type, m.content, m.id) for m in ms]
print("append ", line(add_messages(history, [AIMessage("hi", id="m2")])))
print("same id", line(add_messages(history, [HumanMessage("HELLO EDITED", id="m1")])))
print("remove ", line(add_messages(history, [RemoveMessage(id="m1")])))
print(
    "tuple  ",
    [(m.type, m.content) for m in add_messages(history, [("ai", "from a tuple")])],
)`,
      out: `append  [('human', 'hello', 'm1'), ('ai', 'hi', 'm2')]
same id [('human', 'HELLO EDITED', 'm1')]
remove  []
tuple   [('human', 'hello'), ('ai', 'from a tuple')]`,
      caption: "The same-id update **replaced** rather than appended, and `RemoveMessage` deletes."
    },
    { t: "h2", n: "07", id: "overwrite", text: "Getting past a reducer" },
    {
      t: "p",
      text: "An append-only key can only grow. Sometimes you must replace it: after summarising, or to reset a list before a new round. Wrap the value in `Overwrite` and the reducer is skipped for that update."
    },
    {
      t: "code",
      lang: "python",
      title: "Overwrite skips the reducer once (executed)",
      code: `from langgraph.types import Overwrite

def compact(state):
    return {"messages": Overwrite([f"summary of {len(state['messages'])} messages"])}

g = StateGraph(WithReducer)
g.add_node("a", a)
g.add_node("compact", compact)
g.add_node("b", b)
g.add_edge(START, "a")
g.add_edge("a", "compact")
g.add_edge("compact", "b")
print(g.compile().invoke({"messages": ["old 1", "old 2"]}))`,
      out: "{'messages': ['summary of 3 messages', 'from b']}",
      caption: "Two parallel nodes that both send an `Overwrite` for one key raise `InvalidUpdateError`."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Replacement by id is how you edit history",
      body: [
        {
          t: "p",
          text: "Appending is the common case; updating a message in place is how you correct one. That is what human-in-the-loop editing needs in 9.x — a reviewer changes a message and the state reflects the edit rather than accumulating both versions."
        },
        {
          t: "p",
          text: "So using `operator.add` on a message list gives you appending only, and silently removes the ability to correct a message later. It will look correct for as long as nothing tries to edit history."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Make a reducer necessary, then write one",
      difficulty: "advanced",
      minutes: 34,
      body: [
        {
          t: "p",
          text: "(a) Show the two failures of a missing reducer: in sequence and in parallel. (b) Two systems report the status of the same orders, each entry with a time stamp. Write a reducer that keeps the **newest** entry per customer, and prove that renaming the nodes does not change the result."
        }
      ],
      requirements: [
        "Both failures are shown as assertions or printed errors",
        "The reducer does not change its arguments",
        "The result is the same for any node names"
      ],
      hint: "Store each value as `(time stamp, value)` and compare the stamps.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a reducer with a rule: keep the newest entry per customer, whatever arrives first
def newest(current: dict, update: dict) -> dict:
    out = dict(current)
    for key, (stamp, value) in update.items():
        if key not in out or stamp > out[key][0]:
            out[key] = (stamp, value)
    return out

class Orders(TypedDict):
    status: Annotated[dict, newest]

crm = lambda s: {"status": {"ann": (2, "shipped"), "bob": (1, "open")}}
shop = lambda s: {"status": {"ann": (1, "open"), "cleo": (3, "paid")}}
one = in_parallel(Orders, {"crm": crm, "shop": shop}).invoke({"status": {}})
two = in_parallel(Orders, {"a_shop": shop, "z_crm": crm}).invoke({"status": {}})
print(one["status"])
print("same result after renaming the nodes:", one == two)

# and the three failures of the lesson, as assertions
assert in_sequence(NoReducer).invoke({"messages": []})["messages"] == ["from b"]
assert in_sequence(WithReducer).invoke({"messages": []})["messages"] == [
    "from a",
    "from b",
]`,
        out: `{'ann': (2, 'shipped'), 'bob': (1, 'open'), 'cleo': (3, 'paid')}
same result after renaming the nodes: True`,
        notes: [
          {
            t: "p",
            text: "Without a reducer a later update replaces an earlier one. On parallel paths the same omission is an error."
          },
          {
            t: "p",
            text: "The reducer has the signature `(current, update) -> merged`. It must not change its arguments."
          },
          {
            t: "p",
            text: "`newest` decides by the time stamp in the data. Its result does not depend on node names, which is the property to aim for."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the chatbot that remembered only the last turn",
      body: [
        {
          t: "p",
          text: "A conversational graph declares `messages: List[BaseMessage]`. It passes every test, because each test sends one message. In production users complain the assistant has no memory of anything earlier in the conversation."
        },
        {
          t: "p",
          text: "There is no reducer, so each node's update replaces the list. The state holds exactly the most recent write at all times. Nothing raises, the types are right, and every single-turn test passes — which is why the bug reached production."
        },
        {
          t: "p",
          text: "The fix is `Annotated[List[BaseMessage], add_messages]`, and the test that would have caught it is a two-turn conversation asserting that the first message is still present. That generalises: for any accumulating key, the test has to exercise **two** writes, because a single write is the one case where a missing reducer is indistinguishable from a correct one."
        }
      ]
    }
  ],
  takeaways: [
    "**The default reducer is replacement** — two sequential nodes writing one list leave only the second.",
    "**A type annotation cannot express ‘concatenate’**: `List[str]` is a shape, not a merge rule.",
    "**This is the most common LangGraph bug and it is silent** — right types, no error, history gone.",
    "**`Annotated`'s second argument is the reducer**, with signature `(current, update) -> merged`.",
    "**On a parallel path the same omission raises `InvalidUpdateError`**, naming the fix.",
    "**So one mistake is silent sequentially and loud in parallel.**",
    "**A graph can work for months, grow a parallel branch, and fail on a mistake already present.**",
    "**A reducer makes concurrent writes possible at all**, rather than merely accumulating history.",
    "**Parallel updates are applied in the order of the node names**, not in the order of finishing.",
    "**Numbers, set union and max/min give the same result in any order; list concatenation does not.**",
    "**If the order has a meaning, store a sort key** — a node name is not a meaning.",
    "**A custom reducer is any callable of (current, update)** — deduplicating a fan-in belongs there.",
    "**`add_messages` coerces, assigns ids, and replaces a message whose id matches.**",
    "**Replacement by id is how human-in-the-loop edits history** — `operator.add` silently removes it.",
    "**Test accumulating keys with two writes**, since one write cannot distinguish a missing reducer."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Two sequential nodes each return `{\"messages\": [...]}` on a key declared `List[str]`. What is in the state?",
        options: [
          "Both updates, concatenated together",
          "Only the second: the default replaces",
          "An error, as two nodes wrote one key",
          "Only the first; later writes are rejected"
        ],
        answer: 1,
        why: "Without a reducer each update overwrites the key entirely, so the state holds the most recent write. The annotation List[str] describes the shape of the value and says nothing about how two values combine — there is no type-level way to express concatenation. Nothing raises, which is why this is the most common and most silent LangGraph bug."
      },
      {
        stem: "The same missing reducer raises InvalidUpdateError when two nodes run in parallel. Why does the failure differ?",
        options: [
          "Parallel execution validates schemas more strictly",
          "Two updates in one superstep, and no rule to merge",
          "Parallel nodes bypass the default reducer",
          "It is a race condition, not a design check"
        ],
        answer: 1,
        why: "Sequentially, replacement is well defined — the later write wins — so the runtime proceeds and loses data silently. In a single superstep there is no later, so it refuses and names the fix. The consequence is that a graph can work for months and fail the moment a parallel branch is added, with the error pointing at a mistake that was already corrupting history."
      },
      {
        stem: "Which reducer is unsafe when the runtime reorders updates?",
        options: ["operator.add on integers", "List concatenation", "Set union of values", "max over the values"],
        answer: 1,
        why: "Addition on numbers, set union and max are all commutative, so the result is the same whatever order the updates arrive in. List concatenation is associative but not commutative, so two parallel nodes appending produce an order determined by scheduling. That is usually acceptable — a set of retrieved documents has no meaningful order — and it is a bug if the list is read as a sequence."
      },
      {
        stem: "What does add_messages do that operator.add does not?",
        options: [
          "It deduplicates messages with identical content",
          "It coerces, assigns ids and replaces by id",
          "It trims the list to a maximum length",
          "It checks that messages alternate roles"
        ],
        answer: 1,
        why: "The replacement-by-id behaviour is the load-bearing one: appending covers the normal conversational case, and updating in place is how a message gets corrected — which is what human-in-the-loop editing requires. Using operator.add on a message list gives appending only and silently removes the ability to edit history, which looks correct until something tries to."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Reducers",
    questions: [
      {
        level: "core",
        q: "What is a reducer in LangGraph and when do you need one?",
        strong: "A strong answer knows the default is replacement and why that is silent.",
        answer: [
          {
            t: "p",
            text: "It is the function that decides how a node's update merges with the existing value of a key — declared as the second argument to Annotated, with the signature current value and node update in, merged value out."
          },
          {
            t: "p",
            text: "You need one for any key that accumulates, and the reason it matters is that the default is replacement. Two sequential nodes appending to a list leaves you with only the second one's contribution. The types are correct, nothing raises, and history quietly does not accumulate — which makes it the most common LangGraph bug and one of the hardest to notice."
          },
          {
            t: "p",
            text: "A type annotation cannot help here. List[str] describes the shape of the value, not how two values combine, so there is nothing a type checker could flag."
          },
          {
            t: "p",
            text: "The test that catches it is a two-write test. A single write is the one case where a missing reducer is indistinguishable from a correct one, so a suite of single-turn tests passes completely while the bug is live."
          }
        ]
      },
      {
        level: "advanced",
        q: "What is the subtlest reducer problem you know of?",
        strong: "A strong answer picks the sequential-vs-parallel asymmetry or ordering.",
        answer: [
          {
            t: "p",
            text: "That the same missing reducer fails in two completely different ways depending on the topology, so the error arrives long after the mistake."
          },
          {
            t: "p",
            text: "Sequentially it is silent: replacement is well defined, the later write wins, and you lose history without any signal. In parallel the runtime has two updates for one key in a single superstep and no rule to combine them, so it raises InvalidUpdateError and names the fix in the message."
          },
          {
            t: "p",
            text: "So a graph can run correctly for months, someone adds one parallel branch, and it fails immediately — with an error pointing at a mistake that was already there, quietly dropping data the whole time. The instinct is to look at the new branch, and the new branch is fine."
          },
          {
            t: "p",
            text: "The other one I would flag is ordering. Updates in a superstep are applied in the order of the node names, not in the order of finishing. So the result is the same in every run, and it has no meaning: renaming a node changes the order of a concatenated list. That is harmless for a set of retrieved documents and a bug if the list is read as a sequence. Addition on numbers, set union and max do not depend on the order."
          },
          {
            t: "p",
            text: "If the order genuinely matters I would sort deterministically in the reducer, or give each node its own key so there is no merge to order."
          }
        ]
      },
      {
        level: "core",
        q: "How would you choose a reducer for a given key?",
        strong: "A strong answer reasons from concurrency and ordering.",
        answer: [
          {
            t: "p",
            text: "Two questions: can more than one node ever write this key, and does the order of the writes matter."
          },
          {
            t: "p",
            text: "If only one node writes it and it is a current value rather than a history — a status, a classification, a count that is recomputed — the default replacement is correct and I would leave it alone. Adding a reducer there is how you get duplicated values when some node returns the whole state."
          },
          {
            t: "p",
            text: "If it accumulates, it needs one, and for messages specifically I would use add_messages rather than operator.add. It coerces inputs, assigns ids, and replaces a message whose id matches — which is what lets a reviewer edit history later. operator.add gives appending only and removes that quietly."
          },
          {
            t: "p",
            text: "If two nodes can write it concurrently, a reducer is mandatory rather than optional — without one the fan-in raises InvalidUpdateError, because the runtime has two values and no rule."
          },
          {
            t: "p",
            text: "Then the ordering question. Updates in a superstep are applied sorted by node name, so I want a reducer whose result does not depend on the order — addition on numbers, set union, max. List concatenation does, so a parallel fan-in into a list comes out in the order of the names. Harmless for a set of documents, a bug if anything reads it as a sequence, and then I would sort in the reducer or give each node its own key."
          }
        ]
      }
    ]
  }
});
