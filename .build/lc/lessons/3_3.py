from mk import *
p = Patch("3.3")
p.code("The agent loop in full", "The agent loop in full, and one run (executed)", '''
from langchain_core.messages import HumanMessage
from langchain_core.tools import tool
from fake import FakeChatModel, ask, call, show

@tool
def lookup_order(order_id: str) -> str:
    """Look up an order by its id."""
    return f"{order_id}: shipped, arrives on 12 October"
@tool
def multiply(a: float, b: float) -> float:
    """Multiply two numbers."""
    return round(a * b, 2)

tools = [lookup_order, multiply]
tool_map = {t.name: t for t in tools}
model = FakeChatModel([ask(call("lookup_order", order_id="A-1")), ask(call("multiply", a=3, b=19.99)), "Order A-1 arrives on the 12th. Three of them cost 59.97."])
bound = model.bind_tools(tools)

messages = [HumanMessage("Where is order A-1, and what do three at 19.99 cost?")]
while True:
    ai = bound.invoke(messages)
    messages.append(ai)
    if not ai.tool_calls: break                               # no tools wanted: done
    for c in ai.tool_calls: messages.append(tool_map[c["name"]].invoke(c))
show(messages)
''', "The termination condition is the line with `break`: the model stopped asking for tools.")
p.code("A trace", "2n + 2 messages, n + 1 calls (executed)", '''
rounds = sum(1 for m in messages if m.type == "ai" and m.tool_calls)
print("rounds:", rounds, "| messages:", len(messages), "=", 2 * rounds + 2, "| model calls:", len(model.seen), "=", rounds + 1)
''', "Human, AI+call, Tool, AI+call, Tool, AI. Two rounds plus the answer.")
p.code("The input grows by two", "The input grows by two each call (executed)", '''
for i, seen in enumerate(model.seen, 1): print(f"call {i}: {len(seen)} messages -> {', '.join(m.type for m in seen)}")
''', "Each call re-sends everything before it.")
p.sol("solution.py", '''
# the same loop as a generator: every step is visible, and its price is known
from dataclasses import dataclass
@dataclass
class Step:
    kind: str
    text: str
    tokens_in: int = 0

def run(question, model, tools, max_calls=6):
    table, messages, b = {t.name: t for t in tools}, [HumanMessage(question)], model.bind_tools(tools)
    for _ in range(max_calls):
        ai = b.invoke(messages); messages.append(ai)
        used = ai.usage_metadata["input_tokens"]
        if not ai.tool_calls: yield Step("answer", ai.content, used); return
        yield Step("model", ", ".join(f"{c['name']}({c['args']})" for c in ai.tool_calls), used)
        for c in ai.tool_calls:
            result = table[c["name"]].invoke(c); messages.append(result); yield Step("tool", result.content)
    yield Step("stopped", f"after {max_calls} calls")

steps = list(run("Where is A-1?", FakeChatModel(model.script), tools))
for s in steps: print(f"{s.kind:7} {s.tokens_in or '':3} {s.text}")
first, total = steps[0].tokens_in, sum(s.tokens_in for s in steps)
print(f"input tokens: first call {first}, all calls {total}, factor {total / first:.1f}")
print(list(run("x", FakeChatModel([ask(call("multiply", a=1, b=1))]), tools, max_calls=3))[-1])
''', ["A generator lets the caller show progress, stop, or measure, without a change in the loop.", "The factor between the first call and the sum is what a cost estimate from one call forgets.", "The limit ends a model that never stops. `stopped` is a result and not an exception, so the caller can explain it."],
      body=["Turn the loop into a generator that yields each step, with the input tokens of every model call. Add a limit for the number of calls. Compare the tokens of the first call with the sum of all calls."],
      requirements=["Model steps, tool steps and the answer are different kinds", "Tokens come from `usage_metadata`", "A limit that ends with a result", "The factor between first call and total"], hint="`yield` inside the loop. The caller decides what to do with each step.")
p.save()
