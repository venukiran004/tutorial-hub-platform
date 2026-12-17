from mk import *
p = Patch("13.5")
p.code("The same content, fewer tokens", "The same content, fewer tokens (executed)", '''
import json
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langchain_core.messages.utils import count_tokens_approximately
def count(text): return count_tokens_approximately([HumanMessage(text)], extra_tokens_per_message=0, count_name=False)

verbose = "Still investigating with the payments team. I will confirm as soon as the duplicate is identified and the reversal is scheduled."
terse = "Investigating; will confirm once the reversal is scheduled."
print(count(verbose), "->", count(terse), f"tokens, saved {1 - count(terse) / count(verbose):.0%}")
''', "And nothing a later turn needs was lost. (Counted as characters divided by four; the tokenizer used in the text gives 23 and 12.)")
p.rec("Three cases", "Counted with a provider's tokenizer.")
p.code("A tool returning JSON", "A tool returning JSON (executed)", '''
order = {"order_id": "ORD-4471", "status": "charged", "created_at": "2026-03-11T09:14:02Z", "updated_at": "2026-03-12T10:00:00Z", "internal_flags": {"fraud_check": False, "manual_review": None},
         "payment": {"amount": "148.50", "currency": "EUR", "card_last4": "9921"}, "links": {"self": "/api/v2/orders/ORD-4471", "refunds": "/api/v2/orders/ORD-4471/refunds"}}

def compact(o):                                              # a function, not a model call: exact, free, testable
    return f"order {o['order_id']}: {o['status']}, {o['payment']['amount']} {o['payment']['currency']}, {o['created_at'][:10]}, card {o['payment']['card_last4']}"

raw = json.dumps(order, indent=2)
print(compact(order))
print("indented:", count(raw), "| one line:", count(json.dumps(order)), "| formatted:", count(compact(order)), "tokens")
print("saved over 10 later turns:", 10 * (count(raw) - count(compact(order))))
''', "Because the result sits in the history for **every** later turn (11.3). The formatter also drops fields that the model does not need. That is a decision, so it should be a conscious one.")
p.prog("This one is also **free and exact**", "Full result for the program, short one for the model (executed)", '''
from langchain_core.tools import tool

@tool(response_format="content_and_artifact")
def get_order(order_id: str):
    """Look up one order."""
    return compact(order), order                              # the model reads the first, your code the second

message = get_order.invoke({"name": "get_order", "args": {"order_id": "ORD-4471"}, "id": "c1", "type": "tool_call"})
print("content :", message.content)
print("artifact:", type(message.artifact).__name__, "with", len(message.artifact), "fields")
''', "The artifact stays in the state and is never sent to the model. So nothing is lost by being brief.")
p.prog("Full result for the program", "Clear old tool results as middleware (executed)", '''
from langchain.agents import create_agent
from langchain.agents.middleware import ClearToolUsesEdit, ContextEditingMiddleware
from fake import FakeChatModel, ask, call

@tool
def get_log(page: int) -> str:
    """Read one page of the log."""
    return f"page {page}: " + "ERROR gateway timeout; " * 20

model = FakeChatModel([*[ask(call("get_log", page=i)) for i in range(1, 6)], "The gateway is the cause."])
agent = create_agent(model, [get_log], middleware=[ContextEditingMiddleware(edits=[ClearToolUsesEdit(trigger=300, keep=2, placeholder="[old result removed]")])])
out = agent.invoke({"messages": [HumanMessage("Why does the checkout fail?")]})
print("prompt sizes:", [count_tokens_approximately(m) for m in model.seen])
print("the model saw:   ", [m.content[:20] for m in model.seen[-1] if m.type == "tool"])
print("the state stores:", [m.content[:20] for m in out["messages"] if m.type == "tool"])
''', "Old results become a placeholder, and the two newest stay. The calls themselves stay too, so the agent still knows what it has already read.")
p.sol("solution.py", '''
# one policy per kind of message, and a guard that refuses a lossy step
user = "I was charged twice for ORD-4471, 148.50 on 11 March, card 9921."
history = [HumanMessage(user),
           AIMessage("Of course, I would be more than happy to help you with that today! Let me look.", tool_calls=[{"name": "get_order", "args": {"order_id": "ORD-4471"}, "id": "c1", "type": "tool_call"}]),
           ToolMessage(raw, tool_call_id="c1", name="get_order"),
           AIMessage("Thank you so much for waiting! The reversal of 148.50 is booked.")]
FACTS = ["ORD-4471", "148.50", "9921", "11 March", "reversal"]
FILLER = ["Of course, I would be more than happy to help you with that today! ", "Thank you so much for waiting! "]

def shorten(m):
    if m.type == "tool" and m.name == "get_order": return m.model_copy(update={"content": compact(json.loads(m.content))})
    if m.type == "ai":
        text = m.content
        for f in FILLER: text = text.replace(f, "")
        return m.model_copy(update={"content": text})
    return m                                                  # the user's words stay as they are

def compress(messages, f):
    new = [f(m) for m in messages]
    old_text, new_text = (" ".join(m.content for m in x) for x in (messages, new))
    lost = [x for x in FACTS if x in old_text and x not in new_text]
    return (messages, f"refused, would lose {lost}") if lost else (new, "ok")

for name, f in (("by kind", shorten), ("everything", lambda m: m.model_copy(update={"content": m.content[:25]}))):
    new, verdict = compress(history, f)
    print(f"{name:11} {count_tokens_approximately(history)} -> {count_tokens_approximately(new)} tokens, {verdict}")
print("tool calls still there:", bool(new[1].tool_calls), "| ids still match:", new[1].tool_calls[0]["id"] == new[2].tool_call_id)
''', ["Each kind of message has its own rule, and the user's words have none.", "The guard compares facts and not tokens. A step with a better ratio was refused.", "`model_copy` keeps the tool calls and their ids. If one of them is lost, the provider refuses the request.", "The filler list is a stand-in. For real prose the short version needs a model, and then it is a summary."],
      body=["Write a compressor with one rule per kind of message: tool results are formatted, filler in answers is removed, the user's words stay. Add a guard that refuses a compression that loses a fact."],
      requirements=["A different rule for tool results, answers and user messages", "Tool calls and their ids still match", "The guard names the facts that would be lost", "A cut at 25 characters is refused"], hint="Use `message.model_copy(update={'content': ...})`, so everything except the text stays.")
p.save()
