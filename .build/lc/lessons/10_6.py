from mk import *
p = Patch("10.6")
p.put("blocks/4/caption", "**The failure it prevents is 8.7's**: a router that returns something nobody planned for. With a `Literal` return type `compile()` checks the possible targets. It cannot check whether your function **chooses** the right one. Since the router is a pure function of state, covering every outcome costs almost nothing — and it is skipped precisely because it looks too trivial to write.")
p.put("blocks/4/nodes/1/label", "A wrong choice compiles")
p.put("blocks/6/text", "The failure it prevents is 8.7's: a router that picks the wrong branch, or returns a key the path map lacks. The second one is an error at run time, on one branch only. Since the router is a pure function of state, covering every outcome costs almost nothing — and it is skipped precisely because it looks too trivial to write.")
p.put("interview/questions/0/answer/1/text", "Nodes and routers first, as plain functions — a dict in, a dict out, no graph to build and nothing to mock. That covers most of the logic cheaply. The router test is the one people skip because it looks trivial, and it prevents a real failure: a router returning a value the path map lacks raises at runtime on one branch only, and a router with a Literal type can still pick the wrong branch.")
p.code("No graph required", "No graph required (executed)", '''
import operator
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

def double(state): return {"n": state["n"] * 2, "trace": ["double"]}
def route(state) -> Literal["small", "big"]: return "small" if state["n"] < 20 else "big"

assert double({"n": 5}) == {"n": 10, "trace": ["double"]}
print("node test passed, no graph needed")
''', "8.5's rule: state in, partial update out.")
p.code("Every outcome, in three lines", "Every outcome, and the border itself (executed)", '''
for n, expected in [(0, "small"), (19, "small"), (20, "big"), (500, "big")]:      # with pytest: @pytest.mark.parametrize
    assert route({"n": n}) == expected, n
print("router test passed")
''', "Test the values next to the border. `<` against `<=` is the typical mistake.")
p.code("A node with a typo", "A node with a typo in its returned key (executed)", '''
def typo(state): return {"m": 99}

assert typo({"n": 0}) == {"m": 99}                                  # the test of the node passes
g = StateGraph(S).add_node("typo", typo).add_edge(START, "typo").compile()
print("the graph says:", g.invoke({"n": 0}))

def check_updates(app, inputs, **kw):                               # a helper for every graph test
    """Run the app and fail if a node writes a key the state does not have."""
    keys = set(app.get_output_jsonschema()["properties"])
    for name, spec in app.builder.nodes.items():
        original = spec.runnable.func
        def watched(state, original=original, name=name):
            out = original(state)
            assert not isinstance(out, dict) or set(out) <= keys, f"{name} writes unknown keys {sorted(set(out) - keys)}"
            return out
        spec.runnable.func = watched
    return app.builder.compile().invoke(inputs, **kw)
try:
    check_updates(g, {"n": 0})
except AssertionError as e:
    print("helper says:   ", e)
''', "The runtime dropped the update. The helper wraps each node and compares what it returns with the schema.")
p.code("Two sequential writes", "Two sequential writes to a key with no reducer (executed)", '''
class NoReducer(TypedDict, total=False):
    log: list[str]
g = StateGraph(NoReducer).add_sequence([("a", lambda s: {"log": ["first"]}), ("b", lambda s: {"log": ["second"]})]).add_edge(START, "a")
print(g.compile().invoke({"log": []}))
''', "`'first'` is gone. A test with a single write would pass.")
p.code("Both branches through", "Both branches through the compiled graph (executed)", '''
def build(saver=None):
    g = StateGraph(S)
    g.add_node("double", double)
    for n in ("small", "big"): g.add_node(n, lambda state, n=n: {"trace": [n]})
    g.add_edge(START, "double"); g.add_conditional_edges("double", route)
    return g.compile(checkpointer=saver)

for n in (3, 30):
    print(f"n={n:<3}", build().invoke({"n": n})["trace"])
''', "Which confirms the connection as well as the router.")
p.code("Two tests, then re-running", "Two tests that share a thread (executed)", '''
shared = build(InMemorySaver())                                      # at module level: the mistake
def test_small(app, thread):
    return app.invoke({"n": 3}, {"configurable": {"thread_id": thread}})["trace"] == ["double", "small"]
print("shared saver:", test_small(shared, "test"), test_small(shared, "test"))
print("fresh saver: ", test_small(build(InMemorySaver()), "test"), test_small(build(InMemorySaver()), "test"))
''', "The same test, twice. With a shared saver the second run **appends** to the first.")
p.code("Deterministic output, real machinery", "Deterministic output, real machinery (executed)", '''
@tool
def lookup(order_id: str) -> str:
    """Look up an order."""
    return f"{order_id}: shipped"

def agent(model, system="You are a support agent."):
    bound = model.bind_tools([lookup])
    g = StateGraph(MessagesState)
    g.add_node("agent", lambda s: {"messages": [bound.invoke([("system", system), *s["messages"]])]})
    g.add_node("tools", ToolNode([lookup]))
    g.add_edge(START, "agent"); g.add_conditional_edges("agent", tools_condition); g.add_edge("tools", "agent")
    return g.compile()

model = FakeChatModel([ask(call("lookup", order_id="A-7")), "It has shipped."])
out = agent(model).invoke({"messages": [HumanMessage("where is A-7?")]})["messages"]
assert out[-1].content == "It has shipped."
assert len(model.seen) == 2                                           # no extra calls
assert model.tools == ["lookup"]                                      # what the model was offered
assert model.seen[0][0].content.startswith("You are")                 # the system prompt is there
assert isinstance(model.seen[1][-1], ToolMessage) and "shipped" in model.seen[1][-1].content
print("five assertions passed")
''', "Only token generation is faked. The last two look at what the model **received**.")
p.code("And the scripted model that ships", "The scripted models that ship with the library (executed)", '''
from langchain_core.language_models.fake_chat_models import FakeListChatModel, FakeMessagesListChatModel
print(FakeListChatModel(responses=["billing", "FINISH"]).invoke("x").content)
m = FakeMessagesListChatModel(responses=[ask(call("lookup", order_id="A-7")), AIMessage("done")])
print(m.invoke("x").tool_calls[0]["args"])
for cls in (FakeListChatModel, FakeMessagesListChatModel):
    try:
        cls(responses=["x"] if cls is FakeListChatModel else [AIMessage("x")]).bind_tools([lookup])
    except NotImplementedError:
        print(cls.__name__, "has no bind_tools")
''', "Neither supports `bind_tools`, so neither works in code that binds tools. And neither records what it received. That is why this course uses its own `fake.py`.")
p.sub("`FakeListChatModel` returns strings, so it is enough for a router or a classifier and cannot drive an agent loop at all — the loop needs `tool_calls` on the message, and a string has none.", "`FakeListChatModel` returns strings, so it is enough for a router or a classifier and cannot drive an agent loop, because a string has no `tool_calls`. `FakeMessagesListChatModel` returns whole messages, but `bind_tools` is not implemented.")
p.sol("test_agent.py", '''
# pytest style; here the functions are called by a small loop at the end
def make_gate(saver):
    g = StateGraph(S)
    g.add_node("double", double)
    g.add_node("gate", lambda s: {"trace": ["ok" if interrupt({"n": s["n"]}) == "yes" else "refused"]})
    g.add_edge(START, "double"); g.add_edge("double", "gate")
    return g.compile(checkpointer=saver)

def thread(name): return {"configurable": {"thread_id": name}}

def test_pauses_before_the_action():
    app, t = make_gate(InMemorySaver()), thread("pause")
    app.invoke({"n": 1}, t)
    assert app.get_state(t).next == ("gate",) and app.get_state(t).values["trace"] == ["double"]

def test_each_answer():
    for answer, expected in (("yes", "ok"), ("no", "refused"), ("YES", "refused")):
        app, t = make_gate(InMemorySaver()), thread(answer)
        app.invoke({"n": 1}, t)
        assert app.invoke(Command(resume=answer), t)["trace"][-1] == expected

def test_history_grows():
    model = FakeChatModel([ask(call("lookup", order_id="A-7")), "done"])
    agent(model).invoke({"messages": ["x"]})
    assert [len(s) for s in model.seen] == [2, 4]                       # system + 1, system + 3

def test_gives_up_on_unknown_tool():
    model = FakeChatModel([ask(call("delete_all")), "sorry"])
    out = agent(model).invoke({"messages": ["x"]})["messages"]
    assert out[2].status == "error" and out[-1].content == "sorry"

for name, f in list(globals().items()):
    if name.startswith("test_") and name != "test_small":
        f(); print("passed", name)
''', ["Every test builds its own graph with its own saver. No test can see another one's thread.", "The pause is asserted with `get_state(t).next`, the history with `model.seen`.", "What these tests cannot tell you is whether a **real** model asks for the right tool. That needs an evaluation (lesson 14.7)."],
      body=["Write the test file for an agent with one tool and for a graph with an approval gate. Cover the pause, every answer, the history that reaches the model, and an unknown tool."],
      requirements=["No network and no key", "A fresh saver for each test", "One test asserts `get_state().next`", "One test asserts what the model received", "State what these tests cannot show"], hint="`[len(s) for s in model.seen]` shows how the history grew.")
p.save()
