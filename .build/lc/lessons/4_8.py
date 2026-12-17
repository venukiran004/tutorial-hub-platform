from mk import *
p = Patch("4.8")
p.code("Three invocations", "Three invocations (executed)", '''
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, trim_messages
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from fake import FakeChatModel, ask, call
PROMPT = ChatPromptTemplate.from_messages([("system", "You are terse."), ("human", "{q}")])
answers = [(PROMPT | FakeChatModel(["a fixed answer"]) | StrOutputParser()).invoke({"q": "x"}) for _ in range(3)]
print(answers, "| all identical:", len(set(answers)) == 1)
''', "With a real model the only safe assertion is about shape, not content.")
p.code("Asserting on what was sent", "Asserting on what was sent (executed)", '''
m = FakeChatModel(["ok"])
(PROMPT | m | StrOutputParser()).invoke({"q": "the question"})
sent = m.seen[0]
assert len(sent) == 2
assert sent[0].content == "You are terse."          # system message intact
assert "the question" in sent[1].content            # variable interpolated
print("3 assertions about the request passed")
''', "Three assertions about the request, not the response.")
p.code("A property test for 3.6", "A property test for 3.6's failure (executed)", '''
for n in range(1, 40):
    history = [SystemMessage("You are terse."), *[x for i in range(n) for x in (HumanMessage(f"q{i}"), AIMessage(f"a{i}"))]]
    kept = trim_messages(history, max_tokens=6, strategy="last", token_counter=len, include_system=True)
    assert any(isinstance(x, SystemMessage) for x in kept), n
print("39 lengths checked, the system message survives in all")
''', "A property for many lengths, and it catches the “gets worse the longer you talk” failure.")
p.sol("test_support.py", '''
# a complete test file for an agent: run it with  pytest -q test_support.py
import json
from langchain.agents import create_agent
from langchain_core.tools import tool
PRICES = {"A-1": 19.99}

@tool
def price(order_id: str) -> str:
    """Get the price of an order."""
    return json.dumps({"id": order_id, "price": PRICES[order_id]}) if order_id in PRICES else "error: unknown order"
def build(model): return create_agent(model, [price], system_prompt="Never guess a price.")

def run(script, text):
    model = FakeChatModel(script); return model, build(model).invoke({"messages": [("human", text)]})["messages"]
def test_the_request():
    model, _ = run(["hi"], "hello")
    assert [x.type for x in model.seen[0]] == ["system", "human"] and model.tools == ["price"]
def test_the_tool_result_reaches_the_model():
    model, _ = run([ask(call("price", order_id="A-1")), "19.99"], "price of A-1?")
    assert "19.99" in model.seen[1][-1].content
def test_every_call_is_answered():
    _, ms = run([ask(call("price", order_id="A-1"), call("price", order_id="?"), call("nothing")), "ok"], "x")
    assert {c["id"] for x in ms if x.type == "ai" for c in x.tool_calls} == {x.tool_call_id for x in ms if x.type == "tool"}
def test_an_unknown_order_is_not_an_exception():
    model, ms = run([ask(call("price", order_id="Z-9")), "I do not know this order."], "price of Z-9?")
    assert "unknown order" in model.seen[1][-1].content

tests = [f for n, f in list(globals().items()) if n.startswith("test_")]
for t in tests: t(); print("passed", t.__name__)
# does the suite notice a broken program? change the program, not the tests
good_price, caught = build, []
def broken(model): return create_agent(model, [])
build = broken
for t in tests:
    try: t()
    except (AssertionError, IndexError): caught.append(t.__name__)
build = good_price; print(f"with the tool removed, {len(caught)} of {len(tests)} tests fail")
''', ["All tests look at the request, the tool results and the structure. None of them looks at the wording.", "The last part breaks the program on purpose. A suite that stays green would be worthless.", "The run takes a moment and no money, so it can run for every commit.", "Whether the answer is *good* is a question for an evaluation set (14.7) and not for this file."],
      body=["Write a test file for a small agent: the request, the way of the tool result to the model, one answer for each call, and an unknown order. Then break the program and check that the tests notice it."],
      requirements=["No assertion about the wording", "Four independent tests", "Break the program and count the failing tests", "No network and no key"], hint="`model.seen[1][-1]` is the last message of the second request.")
p.save()
