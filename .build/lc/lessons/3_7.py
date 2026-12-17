from mk import *
p = Patch("3.7")
p.code("What the guards look like", "What the guards look like (executed)", '''
from langchain_core.messages import HumanMessage, ToolMessage
from langchain_core.tools import tool
from fake import FakeChatModel, ask, call

@tool
def divide(a: float, b: float) -> float:
    """Divide a by b."""
    return a / b
@tool
def lookup_order(order_id: str) -> str:
    """Look up an order by its id."""
    return f"{order_id}: shipped"
tool_map = {t.name: t for t in (divide, lookup_order)}

def run(model, question, max_calls=6):
    messages, events, bound = [HumanMessage(question)], [], model.bind_tools(list(tool_map.values()))
    for _ in range(max_calls):                                                     # 1. a cap
        ai = bound.invoke(messages); messages.append(ai)
        if not ai.tool_calls: events.append(("answered", ai.content)); return messages, events
        for c in ai.tool_calls:
            if c["name"] not in tool_map:                                          # 2. an unknown tool
                events.append(("unknown tool", c["name"])); text = f"error: no tool named {c['name']!r}. available: {sorted(tool_map)}"
            else:
                try: text = str(tool_map[c["name"]].invoke(c["args"])); events.append(("called", c["name"]))
                except Exception as e: text = f"error: {e}"; events.append(("tool raised", type(e).__name__))    # 3. a tool that fails
            messages.append(ToolMessage(text, tool_call_id=c["id"]))
    events.append(("hit the cap", max_calls)); return messages, events
print(run(FakeChatModel([ask(call("lookup_order", order_id="A-1")), "It shipped."]), "where is A-1?")[1])
''', "Note that every branch still appends exactly one ToolMessage — 3.2's rule.")
p.code("A model that always asks", "A model that always asks for a tool (executed)", '''
messages, events = run(FakeChatModel([lambda m: ask(call("divide", a=1, b=2))]), "x")
print(events[0], "x", events.count(events[0]), "|", events[-1], "|", len(messages), "messages")
''', "Without the cap this runs until the context window fills.")
p.code("With and without the guard", "With and without the guard (executed)", '''
print(run(FakeChatModel([ask(call("check_inventory", sku="7")), "I could not check the inventory."]), "in stock?")[1])
try: tool_map["check_inventory"]
except KeyError as e: print("without it: KeyError", e)
''', "Told the tool does not exist, the model adapted and answered.")
p.code("Dividing by zero", "Dividing by zero (executed)", '''
print(run(FakeChatModel([ask(call("divide", a=1, b=0)), "That division is undefined."]), "1/0?")[1])
''', "The error went back as a ToolMessage and the model recovered in one step.")
p.code("Zero tools called", "Zero tools called (executed)", '''
messages, events = run(FakeChatModel(["I looked up order A-1 and it shipped on Tuesday."]), "where is order A-1?")
print(events, "| tool calls:", sum(len(m.tool_calls) for m in messages if m.type == "ai"))
''', "Fluent, specific, and entirely invented.")
p.sol("solution.py", '''
# the gap that no guard closes: demand evidence for questions that need a tool, and stop repeated calls
import json, re
NEEDS = {r"\\border\\b.*\\b[A-Z]-\\d+": "lookup_order"}

def evidence(question, messages):
    used = {c["name"] for m in messages if m.type == "ai" for c in m.tool_calls}
    missing = [t for pattern, t in NEEDS.items() if re.search(pattern, question) and t not in used]
    results = " ".join(m.content for m in messages if m.type == "tool")
    invented = [i for i in re.findall(r"\\b[A-Z]-\\d+\\b", messages[-1].content) if i not in results]
    return {"missing tools": missing, "ids without a source": invented}

def ask_again(model, question):
    messages, _ = run(model, question); problem = evidence(question, messages)
    if not any(problem.values()): return messages[-1].content, "first try"
    messages, _ = run(model, f"{question}\\nUse the tool {problem['missing tools'] or ''} and answer only from its result.")
    return (messages[-1].content, "second try") if not any(evidence(question, messages).values()) else ("I could not verify this, so I do not want to guess.", "refused")

lie, look = "I looked up order A-1, it shipped on Tuesday.", ask(call("lookup_order", order_id="A-1"))
for title, script in (("honest", [look, "Order A-1 has shipped."]), ("lies once", [lie, look, "Order A-1 has shipped."]), ("lies always", [lie])):
    print(f"{title:12}", *ask_again(FakeChatModel(script), "where is order A-1?"), sep=" | ")

def repeated(messages, limit=2):
    keys = [(c["name"], json.dumps(c["args"])) for m in messages if m.type == "ai" for c in m.tool_calls]
    return [k for k in set(keys) if keys.count(k) > limit]
print("repeated calls:", repeated(run(FakeChatModel([look]), "x")[0]))
''', ["The check looks at the messages and not at the wording of the answer.", "One more try with a clear instruction is cheap. After that a refusal is better than a guess.", "The rule table is small and simple. It catches the questions where an invented answer does harm.", "A model can still misread a correct tool result. Only an evaluation finds that (14.7)."],
      body=["The fourth failure passes every guard: the model answers without calling a tool. Write a check that demands a tool call for questions about orders, and that finds ids in the answer without a source. Try once more, then refuse."],
      requirements=["The rule depends on the question", "Ids in the answer must occur in a tool result", "One more try, then an honest refusal", "Repeated identical calls are reported"], hint="Collect the names of all tool calls from the messages and compare them with the rule for the question.")
p.save()
