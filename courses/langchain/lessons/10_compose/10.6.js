EC.receiveLesson({
  id: "10.6",
  lede: "Testing a graph is three layers, and the division is decided by **what only the runtime does**. Nodes and routers are plain functions, so they test as a dict in and a dict out — cheap, and covering most of the logic. What a node test cannot catch is the set of failures this course has been accumulating: a **silently dropped key** (the node's own test passes, because it asserts on the returned dict and the runtime is what discards it), and a **missing reducer**, which needs *two* writes because one write cannot distinguish it from correct. Then statefulness: a shared saver plus a shared `thread_id` gives order-dependent tests, and the second run **appended** to the first.",
  objectives: [
    "Test nodes and routers without a graph",
    "Name the failures only a graph test catches",
    "Explain why a reducer test needs two writes",
    "Isolate stateful tests correctly",
    "Choose what to assert, including what the model received"
  ],
  prerequisites: ["8.5", "8.3", "9.2"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "nodes",
      text: "Level 1: nodes are functions",
      sub: "The cheapest, highest-coverage test"
    },
    {
      kind: "flow",
      title: "A node is a function, so the first level of testing needs no graph",
      caption: "A node takes a dict and returns a dict. **So testing one is calling it with a dict and asserting on the dict that comes back** — no graph, no compile, no checkpointer, no model. Which makes the cheapest tests in this module the ones people skip, because the function looks too simple to be worth a test. It is also the level that catches 8.2's silent drop and 8.5's whole-state return, both of which are visible in the returned dict alone.",
      cols: 3,
      nodes: [
        { id: "n", label: "A node is dict -> dict", sub: "nothing more", tone: "accent" },
        { id: "t", label: "So call it with a dict", sub: "no graph, no model", tone: "good" },
        { id: "d", label: "Catches 8.2's silent drop", sub: "visible in the return", tone: "good" },
        { id: "w", label: "And 8.5's whole-state return", sub: "also visible", tone: "good" },
        {
          id: "s",
          label: "Skipped because it looks too simple",
          sub: "which is why these bugs ship",
          tone: "teal"
        }
      ],
      edges: [["n", "t"], ["t", "d"], ["t", "w"], ["d", "s"]],
      t: "diagram",
      id: "dg-10_6-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "No graph required (executed)",
      code: `import operator
from typing import Annotated, Literal, TypedDict
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langchain_core.tools import tool
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition
from langgraph.types import Command, interrupt
from fake import FakeChatModel, ask, call

class S(TypedDict, total=False):
    n: int
    trace: Annotated[list[str], operator.add]

def double(state):
    return {"n": state["n"] * 2, "trace": ["double"]}

def route(state) -> Literal["small", "big"]:
    return "small" if state["n"] < 20 else "big"

assert double({"n": 5}) == {"n": 10, "trace": ["double"]}
print("node test passed, no graph needed")`,
      out: "node test passed, no graph needed",
      caption: "8.5's rule: state in, partial update out."
    },
    {
      t: "h2",
      n: "02",
      id: "routers",
      text: "Level 2: routers are functions too",
      sub: "And this is the test people skip"
    },
    {
      kind: "flow",
      title: "The router is a pure function, and covering every outcome costs almost nothing",
      caption: "**The failure it prevents is 8.7's**: a router that returns something nobody planned for. With a `Literal` return type `compile()` checks the possible targets. It cannot check whether your function **chooses** the right one. Since the router is a pure function of state, covering every outcome costs almost nothing — and it is skipped precisely because it looks too trivial to write.",
      cols: 3,
      nodes: [
        { id: "r", label: "The router: state -> a key", sub: "a pure function", tone: "accent" },
        { id: "m", label: "A wrong choice compiles", sub: "8.7 measured it", tone: "crit" },
        { id: "o", label: "And fails on one branch only", sub: "possibly months later", tone: "crit" },
        { id: "c", label: "Covering every outcome is trivial", sub: "no graph needed", tone: "good" },
        {
          id: "s",
          label: "And skipped for looking trivial",
          sub: "the same reason as section 01",
          tone: "teal"
        }
      ],
      edges: [["r", "m"], ["m", "o"], ["o", "c"], ["c", "s"]],
      t: "diagram",
      id: "dg-10_6-02-2"
    },
    {
      t: "code",
      lang: "python",
      title: "Every outcome, and the border itself (executed)",
      code: `for n, expected in [
    (0, "small"),
    (19, "small"),
    (20, "big"),
    (500, "big"),
]:  # with pytest: @pytest.mark.parametrize
    assert route({"n": n}) == expected, n
print("router test passed")`,
      out: "router test passed",
      caption: "Test the values next to the border. `<` against `<=` is the typical mistake."
    },
    {
      t: "p",
      text: "The failure it prevents is 8.7's: a router that picks the wrong branch, or returns a key the path map lacks. The second one is an error at run time, on one branch only. Since the router is a pure function of state, covering every outcome costs almost nothing — and it is skipped precisely because it looks too trivial to write."
    },
    {
      t: "h2",
      n: "03",
      id: "graph",
      text: "Level 3: the graph, for what only the runtime does",
      sub: "Three failures a node test cannot see"
    },
    {
      kind: "layers",
      title: "Three layers, divided by what only the runtime does",
      caption: "Nodes and routers are plain functions, so they test as a dict in and a dict out — cheap, and covering most of the logic. Reserve the expensive layers for what **only** the runtime can show you: reducers merging, and interrupts resuming.",
      items: [
        {
          label: "nodes and routers",
          sub: "a dict in, a dict out — no runtime, nothing to mock",
          tone: "good",
          side: "most tests"
        },
        {
          label: "a compiled graph",
          sub: "reducers, supersteps, routing — what only the runtime does",
          tone: "warn",
          side: "some"
        },
        {
          label: "with a checkpointer",
          sub: "interrupts, resume, time travel",
          tone: "crit",
          side: "a few"
        }
      ],
      t: "diagram",
      id: "dg-10_6-03-0"
    },
    { t: "h3", text: "1. The silently dropped key" },
    {
      t: "code",
      lang: "python",
      title: "A node with a typo in its returned key (executed)",
      code: `def typo(state):
    return {"m": 99}

assert typo({"n": 0}) == {"m": 99}  # the test of the node passes
g = StateGraph(S).add_node("typo", typo).add_edge(START, "typo").compile()
print("the graph says:", g.invoke({"n": 0}))

def check_updates(app, inputs, **kw):  # a helper for every graph test
    """Run the app and fail if a node writes a key the state does not have."""
    keys = set(app.get_output_jsonschema()["properties"])
    for name, spec in app.builder.nodes.items():
        original = spec.runnable.func

        def watched(state, original=original, name=name):
            out = original(state)
            assert (
                not isinstance(out, dict) or set(out) <= keys
            ), f"{name} writes unknown keys {sorted(set(out) - keys)}"
            return out

        spec.runnable.func = watched
    return app.builder.compile().invoke(inputs, **kw)

try:
    check_updates(g, {"n": 0})
except AssertionError as e:
    print("helper says:   ", e)`,
      out: `the graph says: {'n': 0, 'trace': []}
helper says:    typo writes unknown keys ['m']`,
      caption: "The runtime dropped the update. The helper wraps each node and compares what it returns with the schema."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Assert on the final state, not the node's return value",
      body: [
        {
          t: "p",
          text: "The node test is examining the right object — the dict the node returned — and that dict is exactly what the author intended. The discard happens afterwards, in the runtime, against the schema."
        },
        {
          t: "p",
          text: "So node tests and state assertions catch different bugs, and this one is only visible from the state side (or by streaming `updates`, per 10.3). A suite made entirely of node tests has a blind spot shaped like every key name."
        }
      ]
    },
    { t: "h3", text: "2. The missing reducer, which needs two writes" },
    {
      t: "code",
      lang: "python",
      title: "Two sequential writes to a key with no reducer (executed)",
      code: `class NoReducer(TypedDict, total=False):
    log: list[str]

g = (
    StateGraph(NoReducer)
    .add_sequence(
        [("a", lambda s: {"log": ["first"]}), ("b", lambda s: {"log": ["second"]})]
    )
    .add_edge(START, "a")
)
print(g.compile().invoke({"log": []}))`,
      out: "{'log': ['second']}",
      caption: "`'first'` is gone. A test with a single write would pass."
    },
    {
      t: "p",
      text: "A **one-write** test cannot distinguish this from correct behaviour, which is why 9.1's agent-forgets-the-question bug reaches production: every single-turn test passes. So any accumulating key needs a test that writes it twice."
    },
    { t: "h3", text: "3. Routing, end to end" },
    {
      t: "code",
      lang: "python",
      title: "Both branches through the compiled graph (executed)",
      code: `def build(saver=None):
    g = StateGraph(S)
    g.add_node("double", double)
    for n in ("small", "big"):
        g.add_node(n, lambda state, n=n: {"trace": [n]})
    g.add_edge(START, "double")
    g.add_conditional_edges("double", route)
    return g.compile(checkpointer=saver)

for n in (3, 30):
    print(f"n={n:<3}", build().invoke({"n": n})["trace"])`,
      out: `n=3   ['double', 'small']
n=30  ['double', 'big']`,
      caption: "Which confirms the connection as well as the router."
    },
    {
      t: "h2",
      n: "04",
      id: "stateful",
      text: "Testing something stateful",
      sub: "And the leak between tests"
    },
    {
      kind: "trace",
      title: "Two tests passed and re-invoking one thread shows why that was luck",
      caption: "`test_a` and `test_b` both produce `['double', 'small']` — and **re-invoking test_a's thread gives `['double', 'small', 'double', 'small']`**, because 9.4's checkpointer continued from the persisted state. Which is the trap in testing anything stateful: **a per-test `thread_id` is not optional.** Two tests sharing one thread pass individually and interfere when the suite order changes, which is the hardest class of flaky test to diagnose.",
      left: "run",
      codeW: 190,
      vars: ["trace"],
      steps: [
        { code: "test_a", state: ["double, small"], tone: "good" },
        { code: "test_b", state: ["double, small"], tone: "good" },
        {
          code: "re-invoking test_a's thread",
          state: ["double, small, double, small"],
          changed: [0],
          tone: "crit",
          note: "a per-test thread_id is not optional"
        }
      ],
      t: "diagram",
      id: "dg-10_6-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "Two tests that share a thread (executed)",
      code: `shared = build(InMemorySaver())  # at module level: the mistake

def test_small(app, thread):
    return app.invoke({"n": 3}, {"configurable": {"thread_id": thread}})["trace"] == [
        "double",
        "small",
    ]

print("shared saver:", test_small(shared, "test"), test_small(shared, "test"))
print(
    "fresh saver: ",
    test_small(build(InMemorySaver()), "test"),
    test_small(build(InMemorySaver()), "test"),
)`,
      out: `shared saver: True False
fresh saver:  True True`,
      caption: "The same test, twice. With a shared saver the second run **appends** to the first."
    },
    {
      t: "callout",
      kind: "trap",
      title: "A shared saver plus a shared thread_id gives order-dependent tests",
      body: [
        {
          t: "p",
          text: "9.4's mechanism is the cause: the reducer appends to the persisted state, so re-invoking a thread continues it. In a test suite that means one test's state reaches another, and the failure is invisible until someone reorders or parallelises the suite."
        },
        {
          t: "p",
          text: "The rules are mechanical: a **fresh** `InMemorySaver` per test rather than a module-level one, a unique `thread_id` per test — ideally the test's own name — and assertions on `get_state()` rather than only on the `invoke()` return."
        }
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "scripted",
      text: "The scripted model",
      sub: "What makes agent tests possible"
    },
    {
      kind: "flow",
      title: "Mocking the graph tests the mock",
      caption: "Script the model and **everything else stays real — the graph, the reducers, the tool node, the checkpointer.** The alternative is the point: **mocking the graph or patching node functions tests the mock. It would have passed in every one of the three failures above, because the mock has no schema to drop a key against and no reducer to be missing.** Which is 4.8's argument in a graph setting: replace the one non-deterministic component and the rest becomes assertable.",
      cols: 3,
      nodes: [
        { id: "s", label: "Script the model only", sub: "FakeChatModel", tone: "violet" },
        { id: "r", label: "Graph, reducers, tool node, checkpointer", sub: "all real", tone: "good" },
        { id: "m", label: "Mock the graph instead", sub: "or patch the nodes", tone: "crit" },
        {
          id: "n",
          label: "No schema to drop a key against",
          sub: "and no reducer to be missing",
          tone: "crit"
        },
        { id: "p", label: "So it passes all three failures", sub: "it tests the mock", tone: "crit" }
      ],
      edges: [["s", "r"], ["m", "n"], ["n", "p"]],
      t: "diagram",
      id: "dg-10_6-05-4"
    },
    {
      t: "code",
      lang: "python",
      title: "Deterministic output, real machinery (executed)",
      code: `@tool
def lookup(order_id: str) -> str:
    """Look up an order."""
    return f"{order_id}: shipped"

def agent(model, system="You are a support agent."):
    bound = model.bind_tools([lookup])
    g = StateGraph(MessagesState)
    g.add_node(
        "agent",
        lambda s: {"messages": [bound.invoke([("system", system), *s["messages"]])]},
    )
    g.add_node("tools", ToolNode([lookup]))
    g.add_edge(START, "agent")
    g.add_conditional_edges("agent", tools_condition)
    g.add_edge("tools", "agent")
    return g.compile()

model = FakeChatModel([ask(call("lookup", order_id="A-7")), "It has shipped."])
out = agent(model).invoke({"messages": [HumanMessage("where is A-7?")]})["messages"]
assert out[-1].content == "It has shipped."
assert len(model.seen) == 2  # no extra calls
assert model.tools == ["lookup"]  # what the model was offered
assert model.seen[0][0].content.startswith("You are")  # the system prompt is there
assert (
    isinstance(model.seen[1][-1], ToolMessage)
    and "shipped" in model.seen[1][-1].content
)
print("five assertions passed")`,
      out: "five assertions passed",
      caption: "Only token generation is faked. The last two look at what the model **received**."
    },
    {
      t: "p",
      text: "Everything else stays real — the graph, the reducers, the tool node, the checkpointer. The alternative, mocking the graph or patching node functions, tests the mock: it would have passed in every one of the three failures above, because the mock has no schema to drop a key against and no reducer to be missing."
    },
    { t: "h2", n: "06", id: "assert", text: "What to assert", sub: "Including the underused one" },
    {
      kind: "layers",
      title: "Five assertions, and the one that catches prompt bugs",
      caption: "**`model.seen` — asserting on what the model actually received — is the one that catches prompt and history bugs**, which is 4.8's finding that testing the input is where the cheap bugs are. The other four cover the graph's own failure modes: dropped keys and bad reducers in the final state, routing bugs in the visited sequence, loops in the call count, and the pause itself in `get_state().next`.",
      items: [
        { label: "Final state keys and values", sub: "dropped keys, bad reducers" },
        { label: "The visited-node sequence", sub: "routing bugs" },
        { label: "The number of model calls", sub: "loops, redundant calls" },
        {
          label: "What the model received",
          sub: "prompt and history bugs - testing the input",
          tone: "violet"
        },
        { label: "get_state().next on pause", sub: "that the pause actually happened" }
      ],
      t: "diagram",
      id: "dg-10_6-06-5"
    },
    {
      t: "table",
      head: ["assertion", "catches"],
      rows: [
        ["the final state's keys and values", "dropped keys, bad reducers"],
        ["the sequence of visited nodes", "routing bugs"],
        ["the number of model calls", "loops, redundant calls"],
        ["**what the model received** (`model.seen`)", "prompt and history bugs"],
        ["`get_state().next` after an interrupt", "the pause happened"]
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "Assert on what the model was sent",
      body: [
        {
          t: "p",
          text: "This is the underused one. It catches trimming bugs, missing system prompts and lost tool results — none of which change the final answer in a scripted test, **because the script does not read its input**."
        },
        {
          t: "p",
          text: "Which is the one weakness of the scripted-model approach, and the assertion that closes it. 9.1 used exactly this to show the message list growing from 1 to 3 messages; the same inspection in a test asserts that the history reaching the model is what you intended."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "The scripted models that ship with the library (executed)",
      code: `from langchain_core.language_models.fake_chat_models import (
    FakeListChatModel,
    FakeMessagesListChatModel,
)

print(FakeListChatModel(responses=["billing", "FINISH"]).invoke("x").content)
m = FakeMessagesListChatModel(
    responses=[ask(call("lookup", order_id="A-7")), AIMessage("done")]
)
print(m.invoke("x").tool_calls[0]["args"])
for cls in (FakeListChatModel, FakeMessagesListChatModel):
    try:
        cls(
            responses=["x"] if cls is FakeListChatModel else [AIMessage("x")]
        ).bind_tools([lookup])
    except NotImplementedError:
        print(cls.__name__, "has no bind_tools")`,
      out: `billing
{'order_id': 'A-7'}
FakeListChatModel has no bind_tools
FakeMessagesListChatModel has no bind_tools`,
      caption: "Neither supports `bind_tools`, so neither works in code that binds tools. And neither records what it received. That is why this course uses its own `fake.py`."
    },
    {
      t: "p",
      text: "Which is the distinction to get right before writing the test. `FakeListChatModel` returns strings, so it is enough for a router or a classifier and cannot drive an agent loop, because a string has no `tool_calls`. `FakeMessagesListChatModel` returns whole messages, but `bind_tools` is not implemented. The hand-written model in this lesson exists for the other half of §05: recording what it **received**, which neither canned model does, and which 4.8 identified as where the cheap bugs are."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Build the three test layers",
      difficulty: "core",
      minutes: 32,
      body: [
        {
          t: "p",
          text: "Write the test file for an agent with one tool and for a graph with an approval gate. Cover the pause, every answer, the history that reaches the model, and an unknown tool."
        }
      ],
      requirements: [
        "No network and no key",
        "A fresh saver for each test",
        "One test asserts `get_state().next`",
        "One test asserts what the model received",
        "State what these tests cannot show"
      ],
      hint: "`[len(s) for s in model.seen]` shows how the history grew.",
      solution: {
        lang: "python",
        title: "test_agent.py",
        code: `# pytest style; here the functions are called by a small loop at the end
def make_gate(saver):
    g = StateGraph(S)
    g.add_node("double", double)
    g.add_node(
        "gate",
        lambda s: {"trace": ["ok" if interrupt({"n": s["n"]}) == "yes" else "refused"]},
    )
    g.add_edge(START, "double")
    g.add_edge("double", "gate")
    return g.compile(checkpointer=saver)

def thread(name):
    return {"configurable": {"thread_id": name}}

def test_pauses_before_the_action():
    app, t = make_gate(InMemorySaver()), thread("pause")
    app.invoke({"n": 1}, t)
    assert app.get_state(t).next == ("gate",) and app.get_state(t).values["trace"] == [
        "double"
    ]

def test_each_answer():
    for answer, expected in (("yes", "ok"), ("no", "refused"), ("YES", "refused")):
        app, t = make_gate(InMemorySaver()), thread(answer)
        app.invoke({"n": 1}, t)
        assert app.invoke(Command(resume=answer), t)["trace"][-1] == expected

def test_history_grows():
    model = FakeChatModel([ask(call("lookup", order_id="A-7")), "done"])
    agent(model).invoke({"messages": ["x"]})
    assert [len(s) for s in model.seen] == [2, 4]  # system + 1, system + 3

def test_gives_up_on_unknown_tool():
    model = FakeChatModel([ask(call("delete_all")), "sorry"])
    out = agent(model).invoke({"messages": ["x"]})["messages"]
    assert out[2].status == "error" and out[-1].content == "sorry"

for name, f in list(globals().items()):
    if name.startswith("test_") and name != "test_small":
        f()
        print("passed", name)`,
        out: `passed test_pauses_before_the_action
passed test_each_answer
passed test_history_grows
passed test_gives_up_on_unknown_tool`,
        notes: [
          {
            t: "p",
            text: "Every test builds its own graph with its own saver. No test can see another one's thread."
          },
          { t: "p", text: "The pause is asserted with `get_state(t).next`, the history with `model.seen`." },
          {
            t: "p",
            text: "What these tests cannot tell you is whether a **real** model asks for the right tool. That needs an evaluation (lesson 14.7)."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the suite that passed until it was parallelised",
      body: [
        {
          t: "p",
          text: "A test suite for a conversational graph passes reliably. CI is sped up by running tests in parallel, and three tests begin failing intermittently with assertion errors about unexpected message counts."
        },
        {
          t: "p",
          text: "The saver is created once at module level and several tests use `thread_id=\"test\"`. Sequentially the tests happened to run in an order where the accumulated state did not break any assertion; in parallel they interleave on one conversation. Nothing about the graph changed."
        },
        {
          t: "p",
          text: "The fix is mechanical — a fresh `InMemorySaver` per test and a `thread_id` derived from the test name — and the lesson is that a checkpointer makes a test suite stateful in exactly the way a shared database does. The tell worth watching for is a module-level saver, because it is the thing that makes tests share state without any test mentioning another."
        }
      ]
    }
  ],
  takeaways: [
    "**Nodes and routers are plain functions** — a dict in, a dict out, no runtime.",
    "**The router test is the one people skip**, and it prevents a runtime failure on one branch.",
    "**A node with a typo in its returned key passes its own test** while the graph discards the update.",
    "**So node tests and state assertions catch different bugs.**",
    "**Assert on the final state, not only the node's return value.**",
    "**A missing reducer needs two writes to detect** — one write cannot distinguish it from correct.",
    "**Which is why 9.1's agent-forgets-the-question bug reaches production.**",
    "**A shared saver plus a shared `thread_id` gives order-dependent tests.**",
    "**The second run appended to the first** — 9.4's mechanism, in a test suite.",
    "**A fresh saver per test, a unique `thread_id` per test, assertions on `get_state()`.**",
    "**A scripted model makes agent tests possible** with everything else real.",
    "**Mocking the graph tests the mock** — it would pass all three runtime failures.",
    "**Assert on what the model received**, which a scripted test otherwise cannot see.",
    "**Because the script does not read its input**, so prompt and trimming bugs change no answer."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A node returns a key with a typo. Its unit test passes. Why?",
        options: [
          "The test mocks out the schema validation",
          "It checks the returned dict; the runtime drops it",
          "TypedDict validates keys, so it ought to fail",
          "The reducer quietly corrects the typo"
        ],
        answer: 1,
        why: "The node did exactly what its author wrote and the test examines exactly that object. The update is discarded later, by the runtime, against the schema. So node tests and state assertions catch different classes of bug, and a suite composed only of node tests has a blind spot the size of every key name in the schema."
      },
      {
        stem: "Why must a test for an accumulating key write it twice?",
        options: [
          "Reducers only run from the second update on",
          "One write cannot tell replace from append",
          "The first write only initialises the key",
          "Checkpointers persist after two supersteps"
        ],
        answer: 1,
        why: "With one update, a replace reducer and an append reducer give identical final state, so the test passes either way. Only a second write reveals whether the first survived. That is precisely why a conversational agent with no reducer on its message key passes every single-turn test and loses the conversation in production."
      },
      {
        stem: "A test suite passes sequentially and fails when parallelised. What is the likely cause?",
        options: [
          "A race condition inside the graph runtime",
          "A shared checkpointer and reused thread_ids",
          "The scripted model is not thread-safe",
          "Reducers apply out of order under concurrency"
        ],
        answer: 1,
        why: "A checkpointer makes the suite stateful in the way a shared database would. Sequentially the tests happened to run in an order where accumulated state broke no assertion; in parallel they write the same thread. A fresh saver per test and a thread_id derived from the test name removes it, and a module-level saver is the tell to look for."
      },
      {
        stem: "Which assertion catches a history-trimming bug in a scripted agent test?",
        options: [
          "The final answer's text content",
          "What the model received on each call",
          "The number of checkpoints written",
          "The sequence of nodes visited"
        ],
        answer: 1,
        why: "A scripted model returns its next message regardless of what it was sent, so a missing system prompt, an over-aggressive trim or a lost tool result changes nothing about the final answer. Inspecting the message lists the model was handed is the only way to see it, and it is the assertion most suites omit — the same inspection that showed the agent loop's list growing from one message to three."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Testing a graph",
    questions: [
      {
        level: "core",
        q: "How do you test a LangGraph application?",
        strong: "A strong answer splits by what only the runtime does.",
        answer: [
          { t: "p", text: "Three layers, divided by what only the runtime does." },
          {
            t: "p",
            text: "Nodes and routers first, as plain functions — a dict in, a dict out, no graph to build and nothing to mock. That covers most of the logic cheaply. The router test is the one people skip because it looks trivial, and it prevents a real failure: a router returning a value the path map lacks raises at runtime on one branch only, and a router with a Literal type can still pick the wrong branch."
          },
          {
            t: "p",
            text: "Then the graph, for the three things a node test cannot see. A node returning a key outside the schema has it silently dropped — and the node's own test passes, because it asserts on the dict the node returned, which is correct. A missing reducer needs two writes to detect, since one write looks identical either way. And routing end to end, which exercises the path map as well as the router."
          },
          {
            t: "p",
            text: "For agents, a scripted model: a fixed list of AIMessages, with the graph, reducers, tool node and checkpointer all real. Mocking the graph instead would have passed every one of those three failures, because a mock has no schema to drop a key against."
          }
        ]
      },
      {
        level: "advanced",
        q: "What do you assert on, and what gets missed?",
        strong: "A strong answer names model.seen and the stateful-test leak.",
        answer: [
          {
            t: "p",
            text: "The final state rather than only the invoke return, the sequence of visited nodes, the number of model calls — and the one most suites omit, which is what the model actually received."
          },
          {
            t: "p",
            text: "That last one matters because of how scripted tests work. The script returns its next message regardless of what it was handed, so a missing system prompt, an over-aggressive history trim or a lost tool result changes nothing about the final answer. The test passes and the prompt is wrong. Inspecting the message lists the model was given is the only way to see it."
          },
          {
            t: "p",
            text: "The other thing that gets missed is isolation, because a checkpointer makes the suite stateful in the way a shared database does. I measured re-invoking a thread appending to the earlier run — which in a test suite means one test's state reaching another."
          },
          {
            t: "p",
            text: "So: a fresh saver per test rather than a module-level one, and a thread_id derived from the test name. I have seen a suite pass sequentially and fail once CI parallelised it, purely because tests shared a thread id — nothing about the graph had changed."
          },
          {
            t: "p",
            text: "A module-level checkpointer is the specific smell, since it is the thing that lets tests share state without any test mentioning another."
          }
        ]
      },
      {
        level: "core",
        q: "What would you put in CI for a graph-based application?",
        strong: "A strong answer picks tests that are fast and catch the silent failures.",
        answer: [
          {
            t: "p",
            text: "Fast deterministic tests that specifically target the failures the framework does not report, since those are the ones that reach production."
          },
          {
            t: "p",
            text: "Node and router tests as plain functions, with the routers parametrised over every outcome — cheap, and they catch the runtime failure where a router returns a value the path map lacks."
          },
          {
            t: "p",
            text: "Then graph tests for the three silent ones. A two-write test on every accumulating key, because one write cannot distinguish a missing reducer from a correct one. Assertions on the final state rather than node return values, because a node returning a key outside the schema has it dropped while its own test passes. And both branches of every conditional edge end to end."
          },
          {
            t: "p",
            text: "Agent tests with a scripted model, asserting on what the model received as well as on the answer — because a script does not read its input, so a missing system prompt or an over-aggressive trim changes nothing about the output."
          },
          {
            t: "p",
            text: "A startup assertion rather than a test for two things: that a conversational graph has a checkpointer attached, and that every name in interrupt_before is actually a node in the graph. Both of those fail silently and both are three lines to check."
          },
          {
            t: "p",
            text: "What I would keep out of CI is anything calling a real provider. Non-deterministic, slow, and it tests their availability rather than my code."
          }
        ]
      }
    ]
  }
});
