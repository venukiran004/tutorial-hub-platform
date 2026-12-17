from mk import *
p = Patch("3.2")
p.code("What comes back", "What comes back (executed)", '''
import json
from typing import Annotated
from langchain_core.messages import HumanMessage, ToolMessage
from langchain_core.tools import InjectedToolArg, tool
from fake import FakeChatModel, ask, call, show

@tool
def multiply(a: int, b: int) -> int:
    """Multiply two numbers."""
    return a * b
@tool
def lookup_order(order_id: str) -> str:
    """Look up an order by its id."""
    return json.dumps({"id": order_id, "status": "shipped", "eta": "2026-10-12"})

model = FakeChatModel([ask(call("multiply", a=42, b=17)), "It is 714."])
bound = model.bind_tools([multiply, lookup_order])
r = bound.invoke([HumanMessage("what is 42 times 17?")])
print(type(r).__name__, "| content:", repr(r.content), "| tools offered:", model.tools)
print([{k: c[k] for k in ("name", "args", "type")} for c in r.tool_calls])
''', "Empty content, a populated tool_calls list. Not a special message type.")
p.code("One round trip", "One round trip (executed)", '''
tool_map = {t.name: t for t in (multiply, lookup_order)}
c = r.tool_calls[0]
answer = tool_map[c["name"]].invoke(c)                        # a complete tool call in, a ToolMessage with the right id out
messages = [HumanMessage("what is 42 times 17?"), r, answer]
messages.append(bound.invoke(messages)); show(messages)
print("ids match:", answer.tool_call_id == c["id"])
''', "The question, the request, the result, the answer. The model was called twice.")
p.code("Two calls, two answers", "Two calls, two answers (executed)", '''
both = ask(call("multiply", a=42, b=17), call("lookup_order", order_id="A-1"))
answers = [tool_map[c["name"]].invoke(c) for c in both.tool_calls]
for m in answers: print(m.name, m.content)

def check(messages):                                          # what a provider checks before it answers
    asked = [c["id"] for m in messages if m.type == "ai" for c in m.tool_calls]
    given = [m.tool_call_id for m in messages if m.type == "tool"]
    return "ok" if sorted(asked) == sorted(given) else f"missing answers: {len(set(asked) - set(given))}"
print(check([both, *answers]), "|", check([both, answers[0]]))
''', "One ToolMessage per call, each carrying the id it answers.")
p.code("Two arguments the model must", "An argument the model must never choose (executed)", '''
@tool
def refund(order_id: str, user_id: Annotated[str, InjectedToolArg]) -> str:
    """Refund an order."""
    return f"refunded {order_id} for {user_id}"
print("shown to the model:", list(refund.tool_call_schema.model_json_schema()["properties"]))
wanted = call("refund", order_id="A-1", user_id="somebody else")      # the model, or an injected text, tries it anyway
safe = {**wanted, "args": {**wanted["args"], "user_id": "u-17"}}       # the session always wins
print(refund.invoke(safe).content)
''', "The annotation **removes** the parameter from the schema the model sees. Your code must still overwrite the value.")
p.sol("solution.py", '''
# run all calls of one turn: in parallel, in order, with an answer for every single one
import time
from concurrent.futures import ThreadPoolExecutor

@tool
def slow(x: int) -> int:
    """Wait a little."""
    time.sleep(.1); return x
@tool
def broken(x: int) -> int:
    """Always fails."""
    raise ConnectionError("service is down")
TOOLS = {t.name: t for t in (multiply, slow, broken)}

def run_one(c):
    if c["name"] not in TOOLS: return ToolMessage(f"error: no tool {c['name']!r}. Available: {sorted(TOOLS)}", tool_call_id=c["id"], status="error")
    try: return TOOLS[c["name"]].invoke(c)
    except Exception as e: return ToolMessage(f"error: {type(e).__name__}: {str(e).splitlines()[0]}", tool_call_id=c["id"], status="error")
def run_all(ai):
    with ThreadPoolExecutor(8) as pool: return list(pool.map(run_one, ai.tool_calls))

ai = ask(call("slow", x=1), call("broken", x=1), call("teleport"), call("multiply", a="x", b=2), call("slow", x=2))
start = time.perf_counter(); out = run_all(ai)
for m in out: print(f"{m.status:8} {m.content[:75]}")
print(check([ai, *out]), "| faster than one after another:", time.perf_counter() - start < .19)
''', ["Every call has exactly one answer, also the unknown tool and the one that failed.", "`pool.map` keeps the order of the calls.", "The errors say what is available. The model can use that in its next turn.", "Run calls in parallel only if they are independent. Two payments in one turn should run one after the other."],
      body=["Execute all tool calls of one message: in parallel, with the results in the order of the calls, and with an answer for unknown tools, wrong arguments and failing tools."],
      requirements=["One `ToolMessage` for each call, always", "Parallel execution", "Errors have `status=\"error\"` and a useful text", "A check that all ids are answered"], hint="`tool.invoke(tool_call)` returns a `ToolMessage` with the right id.")
p.save()
