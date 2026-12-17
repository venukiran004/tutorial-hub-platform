EC.receiveLesson({
  id: "8.5",
  lede: "A node is a function from state to a partial update, which makes its unit test a dict in and a dict out — no runtime, no compile, no framework to mock. That is the main practical benefit and it comes with three mistakes that follow from treating a node as a method instead. **Returning the whole state** re-submits every key as an update, which is harmless under a replace reducer and **duplicates** everything under an append one: a log containing `['existing']` comes back as `['existing', 'existing']`. **Mutating the state in place** happened to work and bypassed the reducer entirely. And **returning `None`** was accepted as no update, which is the forgiving behaviour that makes an unfinished branch invisible.",
  objectives: [
    "State what a node is and why that makes it testable",
    "Show what returning the whole state does under an append reducer",
    "Explain why mutating state in place is not reliable",
    "Say why returning None is a problem despite being accepted",
    "Apply the discipline that makes a node's dependencies visible"
  ],
  prerequisites: ["8.3"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "function",
      text: "A node is a function",
      sub: "So it tests without a graph"
    },
    {
      kind: "matrix",
      title: "A node is a dict in and a dict out",
      caption: "Which makes its unit test exactly that — no runtime, no compile, nothing to mock. That is the main practical benefit of the node signature, and it comes with three mistakes that follow directly from it.",
      cols: ["the mistake", "what happens"],
      rows: ["return the whole state", "mutate the state in place", "return an unknown key"],
      cells: [
        [
          { text: "works, but fights the reducers", tone: "warn" },
          { text: "an append becomes a duplicate", tone: "crit" }
        ],
        [{ text: "no update is recorded", tone: "crit" }, { text: "the change vanishes", tone: "crit" }],
        [{ text: "accepted", tone: "crit" }, { text: "silently discarded (8.2)", tone: "crit" }]
      ],
      t: "diagram",
      id: "dg-8_5-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "No runtime required (executed)",
      code: `import operator
from typing import Annotated, TypedDict
from langgraph.graph import START, StateGraph

class S(TypedDict):
    n: int
    log: Annotated[list[str], operator.add]

def double(state: S) -> dict:
    return {"n": state["n"] * 2, "log": [f"doubled to {state['n'] * 2}"]}

print(double({"n": 5, "log": []}))  # an ordinary function call

def run(node, state):  # one node in a graph, for the tests below
    g = StateGraph(S)
    g.add_node("node", node)
    g.add_edge(START, "node")
    return g.compile().invoke(state)`,
      out: "{'n': 10, 'log': ['doubled to 10']}",
      caption: "A dict in, a dict out. That is the whole interface."
    },
    {
      t: "p",
      text: "This is the main practical benefit of the node abstraction. There is no graph to build, no `compile()`, no framework to mock — a node's test constructs a state dict, calls the function, and asserts on the returned dict. Which is worth contrasting with 8.2's silent drop: that test passes even when the key name is wrong, because the test is examining the right object and the **runtime** is the thing that discards it."
    },
    {
      t: "h2",
      n: "02",
      id: "whole",
      text: "Mistake 1: returning the whole state",
      sub: "And the reducer applies it again"
    },
    {
      kind: "trace",
      title: "Returning the whole state doubles every reduced key",
      caption: "The node copied the state, set one key, and returned the lot. **Every key with a reducer is then merged with its own current value** — so `log: ['existing']` comes back as **`['existing', 'existing']`**. Nothing raised; the state is simply wrong in a way that compounds with each node that does it. Which is the direct consequence of 8.2's rule: **return the keys you changed, because everything you return is treated as a change.**",
      left: "what the node returned",
      codeW: 200,
      vars: ["resulting state"],
      steps: [
        {
          code: "the whole state, one key edited",
          state: ["log: ['existing', 'existing']"],
          tone: "crit",
          note: "doubled"
        },
        { code: "just the changed key", state: ["log: ['existing']"], changed: [0], tone: "good" }
      ],
      t: "diagram",
      id: "dg-8_5-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Looks harmless (executed)",
      code: `def whole(state):
    s = dict(state)
    s["n"] = s["n"] * 2
    return s  # every key, also the unchanged ones

print(run(whole, {"n": 5, "log": ["existing"]}))`,
      out: "{'n': 10, 'log': ['existing', 'existing']}",
      caption: "The log entry is now duplicated."
    },
    {
      t: "trace",
      kind: "state",
      title: "Returning the whole state, step by step",
      caption: "Choose the node. Both double `n`; only one returns the log as well.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 55, label: "START" },
          { id: "double", x: 320, y: 55, label: "double" },
          { id: "__end__", x: 595, y: 55, label: "END" }
        ],
        edges: [["__start__", "double", "", false], ["double", "__end__", "", false]],
        width: 640,
        height: 110
      },
      runs: [
        {
          label: "returns everything",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["n", null, "5", true], ["log", null, "[existing]", true]],
              next: ["double"],
              note: ""
            },
            {
              label: "double",
              active: ["double"],
              done: [],
              ups: [["double", "{n: 10, log: [existing]}"]],
              rows: [["n", "5", "10", true], ["log", "[existing]", "[existing, existing]", true]],
              next: ["__end__"],
              note: "`log` was returned unchanged. The reducer adds it to itself."
            }
          ]
        },
        {
          label: "returns only n",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["n", null, "5", true], ["log", null, "[existing]", true]],
              next: ["double"],
              note: ""
            },
            {
              label: "double",
              active: ["double"],
              done: [],
              ups: [["double", "{n: 10}"]],
              rows: [["n", "5", "10", true], ["log", "[existing]", "[existing]", false]],
              next: ["__end__"],
              note: "Only `n` is an update. The log stays as it was."
            }
          ]
        }
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "Every returned key is an update",
      body: [
        {
          t: "p",
          text: "The node returned `log` unchanged, and the runtime put it **through the reducer** — so `operator.add` concatenated the existing list with itself. The node did not modify the log and the log was damaged anyway."
        },
        {
          t: "p",
          text: "Which makes this mistake conditional on the reducer: harmless under replacement, and doubling under an append. So the habit of returning the whole state works fine in a graph with no accumulating keys and corrupts the first one you add — the same delayed-failure shape as 8.3's missing reducer."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "mutate",
      text: "Mistake 2: mutating in place",
      sub: "It worked, and that is not the point"
    },
    {
      kind: "flow",
      title: "Mutating in place works, until something depends on it not working",
      caption: "The node mutated the state dict directly and the result came out **as if it had returned the update** — so the mistake is invisible in a single-node test. It breaks against **checkpointing**, where the persisted value is the one the runtime merged rather than the one you mutated, and against **concurrency**, where two nodes mutating the same object in one superstep race. Which makes this the worst kind of bug: correct in development and wrong under exactly the conditions the graph exists to handle.",
      cols: 3,
      nodes: [
        { id: "m", label: "Mutate state in place", sub: "state['log'].append(...)", tone: "crit" },
        { id: "w", label: "It appears to work", sub: "in a single-node test", tone: "crit" },
        {
          id: "c",
          label: "Breaks against checkpointing",
          sub: "the merged value is persisted",
          tone: "crit"
        },
        { id: "p", label: "And against concurrency", sub: "two nodes, one object, a race", tone: "crit" },
        { id: "e", label: "Correct in development", sub: "wrong where it matters", tone: "violet" }
      ],
      edges: [["m", "w"], ["w", "c"], ["w", "p"], ["c", "e"], ["p", "e"]],
      t: "diagram",
      id: "dg-8_5-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "Writing instead of returning (executed)",
      code: `from langgraph.checkpoint.memory import InMemorySaver

def mutate(state):
    state["log"].append("mutated")
    return {}

print(run(mutate, {"n": 1, "log": []}))

g = StateGraph(S)
g.add_node("node", mutate)
g.add_edge(START, "node")
app = g.compile(checkpointer=InMemorySaver())
print(
    [
        step
        for step in app.stream(
            {"n": 1, "log": []},
            {"configurable": {"thread_id": "1"}},
            stream_mode="updates",
        )
    ]
)`,
      out: `{'n': 1, 'log': ['mutated']}
[{'node': None}]`,
      caption: "The list changed, and the stream says the node did nothing. Every tool that shows you what a node did is now wrong."
    },
    {
      t: "callout",
      kind: "warn",
      title: "The update bypassed the reducer entirely",
      body: [
        {
          t: "p",
          text: "The value changed because Python lists are mutable and the node was handed a reference. But the runtime never saw an update. The reducer did not run, the `updates` stream reports nothing, and a node running in parallel may see the half-changed list."
        },
        {
          t: "p",
          text: "The contract is to **return** updates, not to write them. A node that mutates is relying on an implementation detail of how the state is passed, and 8.6's superstep model is exactly the thing that makes it unreliable — a superstep reads a snapshot and applies updates at the end, and an in-place write happens outside that cycle."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "none",
      text: "Mistake 3: returning None",
      sub: "Accepted, which is the problem"
    },
    {
      kind: "flow",
      title: "Returning None is accepted, which is the problem rather than a relief",
      caption: "A node that returns nothing produces no update and **does not raise.** Which sounds forgiving and is not: **a node that falls off the end of a branch without returning is indistinguishable from one that deliberately had nothing to say.** So return `{}` explicitly when you mean no update, and **treat a bare `return` as a smell** — it is what an unfinished branch looks like, and the runtime will not tell you which one you wrote.",
      cols: 3,
      nodes: [
        { id: "n", label: "A node returns None", sub: "or falls off the end", tone: "crit" },
        { id: "a", label: "Accepted, no update", sub: "no exception", tone: "crit" },
        { id: "i", label: "Indistinguishable from intent", sub: "unfinished, or deliberate", tone: "crit" },
        { id: "e", label: "Return {} when you mean it", sub: "explicitly", tone: "good" },
        {
          id: "s",
          label: "And treat a bare return as a smell",
          sub: "it is what a bug looks like",
          tone: "good"
        }
      ],
      edges: [["n", "a"], ["a", "i"], ["i", "e"], ["e", "s"]],
      t: "diagram",
      id: "dg-8_5-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "A node that falls off the end (executed)",
      code: `def nothing(state):
    pass

print(run(nothing, {"n": 1, "log": []}))
try:
    run(lambda state: 5, {"n": 1, "log": []})
except Exception as e:
    print(type(e).__name__, str(e).splitlines()[0])`,
      out: `{'n': 1, 'log': []}
InvalidUpdateError Expected dict, got 5`,
      caption: "`None` is accepted as *no update*. Any other value that is not a dict is an error."
    },
    {
      t: "p",
      text: "Which is the problem rather than a relief: a node that falls off the end of a branch without returning is **indistinguishable** from one that deliberately had nothing to say. So return `{}` explicitly when you mean no update, and treat a bare `return` as a smell — it is what an unfinished branch looks like, and the runtime will not tell you about it."
    },
    {
      t: "h2",
      n: "05",
      id: "wholestate",
      text: "A node sees the whole state",
      sub: "And nothing declares what it reads"
    },
    {
      kind: "flow",
      title: "Coupling is invisible, because there is no way to declare what a node reads",
      caption: "**There is no way to say that a node only reads two keys.** It receives everything — which means **a node can read a key it has no business reading and nothing in the signature says so**, and a node's real dependencies are discoverable **only by reading its body.** Which is the cost of 8.2's single-contract property: the schema tells you what is available to every node and nothing about which nodes actually depend on what.",
      cols: 3,
      nodes: [
        { id: "n", label: "A node receives the whole state", sub: "no way to narrow it", tone: "accent" },
        { id: "r", label: "It can read anything", sub: "including what it should not", tone: "crit" },
        { id: "s", label: "The signature says nothing", sub: "every node has the same one", tone: "crit" },
        { id: "b", label: "Dependencies live in the body", sub: "discoverable by reading", tone: "crit" },
        { id: "c", label: "The cost of one shared contract", sub: "available, not used", tone: "teal" }
      ],
      edges: [["n", "r"], ["r", "s"], ["s", "b"], ["b", "c"]],
      t: "diagram",
      id: "dg-8_5-05-4"
    },
    {
      t: "p",
      text: "There is no way to declare that a node only reads two keys. It receives everything, which means coupling is invisible — a node can read a key it has no business reading and nothing in the signature says so — and a node's real dependencies are discoverable only by reading its body."
    },
    {
      t: "callout",
      kind: "good",
      title: "Destructure what you use on the first line",
      body: [
        {
          t: "p",
          text: "The discipline that helps costs nothing: pull out the keys the node uses at the top of the function."
        },
        {
          t: "p",
          text: "`docs, question = state[\"docs\"], state[\"question\"]` makes the dependency list **greppable**, so “which nodes read `docs`” is a search rather than a code review. It also makes the node's test obvious, because the first line enumerates exactly what the test state needs to contain."
        }
      ]
    },
    {
      t: "h2",
      n: "06",
      id: "names",
      text: "The name is the identity",
      sub: "And it is public structure"
    },
    {
      kind: "flow",
      title: "A node's name is part of the graph's public structure",
      caption: "**It is what edges refer to, what a trace shows, and what `interrupt_before` takes in 9.x.** So **renaming a node changes the interrupt configuration and any persisted checkpoint's node references** — it is part of the graph's public structure rather than a local label. Which puts it alongside 8.4's internal keys as the second thing in this module that looks private and is not.",
      cols: 3,
      nodes: [
        { id: "n", label: "A node's name", sub: "looks like a local label", tone: "accent" },
        { id: "e", label: "Edges refer to it", sub: "by string", tone: "violet" },
        { id: "t", label: "Traces show it", sub: "and are filtered on it", tone: "violet" },
        { id: "i", label: "interrupt_before takes it", sub: "9.x's configuration", tone: "violet" },
        { id: "c", label: "And checkpoints reference it", sub: "persisted ones", tone: "crit" },
        { id: "p", label: "So it is public structure", sub: "like 8.4's keys", tone: "teal" }
      ],
      edges: [["n", "e"], ["n", "t"], ["n", "i"], ["n", "c"], ["c", "p"]],
      t: "diagram",
      id: "dg-8_5-06-5"
    },
    {
      t: "p",
      text: "A node's name is what edges refer to, what a trace shows, and what `interrupt_before` takes in 9.x. So renaming a node changes the interrupt configuration and any persisted checkpoint's node references — it is part of the graph's public structure rather than a local label."
    },
    {
      t: "code",
      lang: "python",
      title: "Node-level caching (executed)",
      code: `from langgraph.cache.memory import InMemoryCache
from langgraph.types import CachePolicy

class Q(TypedDict):
    question: str
    turn: int
    docs: list[str]

calls = []

def retrieve(state: Q) -> dict:
    calls.append(state["question"])  # stands for a slow search
    return {"docs": [f"result for {state['question']}"]}

def build(policy):
    g = StateGraph(Q)
    g.add_node("retrieve", retrieve, cache_policy=policy)
    g.add_edge(START, "retrieve")
    return g.compile(cache=InMemoryCache())

for name, policy in (
    ("default key", CachePolicy(ttl=300)),
    ("key_func", CachePolicy(ttl=300, key_func=lambda state: state["question"])),
):
    calls.clear()
    app = build(policy)
    for turn in range(3):
        app.invoke({"question": "refund rules", "turn": turn})
    print(f"{name:12} searches: {len(calls)} of 3")`,
      out: `default key  searches: 3 of 3
key_func     searches: 1 of 3`,
      caption: "**The default cache key is the whole input state**, so the changing `turn` makes every call a miss. `key_func` limits the key to what the node reads."
    },
    {
      t: "p",
      text: "**The rule that keeps this safe: never cache a node with side effects.** A cache hit skips the node body entirely while still applying its state update, so a node that writes a row or sends a message does neither on the second call and the state says it did. Caching is for pure, expensive computation — retrieval, embedding, a deterministic transform."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Make the three node mistakes on purpose",
      difficulty: "core",
      minutes: 28,
      body: [
        {
          t: "p",
          text: "Make the three mistakes on purpose: return the whole state, change the state in place, return `None`. Then write `strict(node)`, a wrapper that detects all three and names the node."
        }
      ],
      requirements: [
        "Correct nodes pass unchanged",
        "Each message names the node and the mistake",
        "Say where you would use the wrapper and where not"
      ],
      hint: "Compare the state with a deep copy from before the call.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# the same three mistakes, caught by a wrapper that every node can use
import copy, functools

def strict(node):
    @functools.wraps(node)
    def wrapper(state):
        before = copy.deepcopy(dict(state))
        update = node(state)
        if dict(state) != before:
            raise RuntimeError(f"{node.__name__} changed the state in place")
        if update is None:
            raise RuntimeError(
                f"{node.__name__} returned None; return {{}} if nothing changes"
            )
        same = [
            k
            for k in update
            if k in before
            and update[k] == before[k]
            and isinstance(update[k], list)
            and update[k]
        ]
        if same:
            raise RuntimeError(f"{node.__name__} returned unchanged lists: {same}")
        return update

    return wrapper

for node in (double, whole, mutate, nothing):
    try:
        print(f"{node.__name__:8}", run(strict(node), {"n": 5, "log": ["existing"]}))
    except RuntimeError as e:
        print(f"{node.__name__:8} caught: {e}")`,
        out: `double   {'n': 10, 'log': ['existing', 'doubled to 10']}
whole    caught: whole returned unchanged lists: ['log']
mutate   caught: mutate changed the state in place
nothing  caught: nothing returned None; return {} if nothing changes`,
        notes: [
          {
            t: "p",
            text: "Each mistake runs without an error in LangGraph. The wrapper makes all three visible in the first test run."
          },
          {
            t: "p",
            text: "The deep copy costs time, so use the wrapper in tests and in development, not in production."
          },
          {
            t: "p",
            text: "The check for unchanged lists can report a false alarm, if a node really wants to add the same entries again. Such a node can do without the wrapper."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the duplicated conversation history",
      body: [
        {
          t: "p",
          text: "A graph's message history starts showing every message twice, but only after a refactor that added a summarisation node. The summarisation node does not touch messages."
        },
        {
          t: "p",
          text: "It returns the whole state. Under the `add_messages` reducer on the message key, returning the unchanged message list re-submits it as an update and the reducer appends it to itself. The node that broke history is the one that never mentions it."
        },
        {
          t: "p",
          text: "The specific tell is that the duplication appears at the same point in the conversation every time — wherever that node runs. The structural fix is a convention that nodes return only the keys they changed, which is enforceable in review because it is visible in the return statement, and the general rule is that returning the whole state is only safe in a graph with no accumulating keys — which is not a property you want to depend on."
        }
      ]
    }
  ],
  takeaways: [
    "**A node is a function from state to a partial update** — a dict in, a dict out.",
    "**So its test needs no graph, no compile and no mocking.**",
    "**Returning the whole state re-submits every key as an update.**",
    "**Under an append reducer that duplicates**: `['existing']` became `['existing', 'existing']`.",
    "**So the mistake is conditional on the reducer** and works until the first accumulating key.",
    "**Mutating state in place worked and bypassed the reducer entirely.**",
    "**So a checkpointer may not record it and a parallel branch may not see it.**",
    "**The contract is to return updates, not to write them.**",
    "**Returning `None` was accepted as no update**, which makes an unfinished branch invisible.",
    "**Return `{}` explicitly** and treat a bare `return` as a smell.",
    "**A node sees the whole state and nothing declares what it reads.**",
    "**Destructure the keys you use on the first line** — it makes dependencies greppable.",
    "**A node's name is public structure** — edges, traces, `interrupt_before` and checkpoints all reference it."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A node returns the whole state with one key modified. The state has a key with an append reducer. What happens to that key?",
        options: [
          "It is unchanged, as the node did not touch it",
          "It doubles: the reducer appends it to itself",
          "The runtime spots the unchanged value and skips it",
          "An InvalidUpdateError is raised at once"
        ],
        answer: 1,
        why: "Every key in the returned dict is treated as an update, regardless of whether the node changed it. Under operator.add or add_messages, submitting the existing list appends it to itself. The mistake is therefore invisible in a graph with only replace reducers and corrupts the first accumulating key that gets added — and the node that breaks history is one that never mentions it."
      },
      {
        stem: "Mutating the state dict in place worked in a test. Why is it still wrong?",
        options: [
          "It will raise once the state is a Pydantic model",
          "It bypassed the reducer, checkpoint and siblings",
          "It is slower than returning an update",
          "The runtime copies state, so it is discarded"
        ],
        answer: 1,
        why: "The value changed because the node holds a reference to a mutable object, but the runtime never received an update: the reducer did not run and the change happened outside the superstep's read-then-apply cycle. So persistence and parallel branches may not reflect it. The contract is to return updates, and mutation relies on an implementation detail of how state is passed."
      },
      {
        stem: "A node body ends without a return statement. What does the runtime do?",
        options: [
          "Raises a TypeError for the missing return",
          "Treats it as no update, hiding unfinished code",
          "Repeats the previous state as the update",
          "Skips that node on the next superstep"
        ],
        answer: 1,
        why: "Returning None is tolerated and treated as an empty update. The forgiveness is the problem: a branch someone did not finish writing produces exactly the same behaviour as a node that correctly had nothing to contribute. Returning {} explicitly expresses the intent, and makes a bare return stand out as the unfinished case it usually is."
      },
      {
        stem: "Why is renaming a node not a local change?",
        options: [
          "Node names are compiled into the state schema",
          "Edges, traces, breakpoints and checkpoints use it",
          "The runtime caches nodes by name across processes",
          "Reducers are registered against node names"
        ],
        answer: 1,
        why: "A node's name is its identity in the graph's public structure. Edges refer to it, a trace displays it, human-in-the-loop configuration interrupts before it by name, and a persisted checkpoint records which node produced each update. So a rename is a change to the interrupt configuration and potentially to the readability of existing checkpoints, not just to a local label."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Nodes",
    questions: [
      {
        level: "core",
        q: "What does the node abstraction buy you?",
        strong: "A strong answer leads with testability and is specific about it.",
        answer: [
          {
            t: "p",
            text: "Testability, mainly. A node is a function from the state to a partial update, so its unit test is a dict in and a dict out — no graph to build, no compile step, nothing to mock."
          },
          {
            t: "p",
            text: "That is a genuinely unusual property for a framework component. Most of them require you to stand up some context before you can exercise the thing you wrote."
          },
          {
            t: "p",
            text: "There is one caveat worth knowing, because it bit me. The test asserts on the dict the node returned, and the runtime is the thing that decides what to do with it — so if the node returns a key that is not in the schema, the key is silently dropped, and the unit test still passes. The test is examining the right object; the discard happens afterwards."
          },
          {
            t: "p",
            text: "The other thing I would mention is what the abstraction does not give you: a node receives the entire state and nothing in its signature declares which keys it reads. So I destructure what I use on the first line, which makes the dependency list greppable and tells me exactly what a test state has to contain."
          }
        ]
      },
      {
        level: "advanced",
        q: "What node-level mistakes have you seen cause real bugs?",
        strong: "A strong answer has the whole-state return and explains the delay.",
        answer: [
          {
            t: "p",
            text: "Returning the whole state instead of a partial update, which is the one that produces the most confusing symptom."
          },
          {
            t: "p",
            text: "Every key in the returned dict is treated as an update, so a node that returns the state with one field changed re-submits all the others. Under a replace reducer that is harmless. Under an append reducer the unchanged list gets concatenated with itself, and I measured exactly that — a log containing one entry came back containing it twice."
          },
          {
            t: "p",
            text: "What makes it hard to find is the delay and the misdirection. The habit works perfectly in a graph with no accumulating keys, and breaks the first time someone adds one — so the node that corrupts the message history is often a node that never mentions messages. And the duplication appears at a consistent point in the conversation, which looks like a conversation-management bug rather than a node bug."
          },
          {
            t: "p",
            text: "The two smaller ones: mutating the state in place, which works because you hold a reference to a mutable object and bypasses the reducer entirely, so persistence and parallel branches may not see it. And falling off the end of a node without returning, which is accepted as no update — so an unfinished branch is indistinguishable from a deliberate no-op."
          },
          {
            t: "p",
            text: "All three come from treating a node as a method that owns the state rather than a pure function that describes a change to it, which is the mental model I would correct first."
          }
        ]
      },
      {
        level: "core",
        q: "How do you test a graph?",
        strong: "A strong answer tests nodes, routers and the graph separately.",
        answer: [
          { t: "p", text: "In three layers, because the pieces have very different testing costs." },
          {
            t: "p",
            text: "Nodes first, as plain functions. A node is state in, partial update out, so its test is a dict in and a dict out with no graph, no compile and nothing mocked. That covers most of the logic cheaply."
          },
          {
            t: "p",
            text: "Routers next, and these are the tests people skip because they look trivial. A router is also a pure function of state, so covering every outcome is a parametrised test with no graph in it — and the failure it prevents is a runtime error on one rare branch that compile() cannot catch."
          },
          {
            t: "p",
            text: "Then the graph itself, for the things only the runtime does. Two-write tests on every accumulating key, because a single write cannot distinguish a missing reducer from a correct one. Parallel branches, because that is where a missing reducer becomes a hard error. And a test that reads the final state rather than a node's return value, because a node returning a key not in the schema has it silently dropped while the node's own test passes."
          },
          {
            t: "p",
            text: "That last gap is the one worth designing around: node tests and state assertions catch different bugs, and the silent drop is only visible from the state side or by streaming updates."
          }
        ]
      }
    ]
  }
});
