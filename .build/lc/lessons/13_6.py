from mk import *
p = Patch("13.6")
p.prog("And 12.8 named duplicated work", "The window that causes a loop (executed)", '''
import json
from langchain_core.messages import AIMessage, HumanMessage
from langchain_core.messages.utils import count_tokens_approximately
from langchain.agents import create_agent
from langchain.agents.middleware import ClearToolUsesEdit, ContextEditingMiddleware, ModelCallLimitMiddleware, wrap_model_call
from langchain_core.tools import tool
from fake import FakeChatModel, ask, call

calls = []
@tool
def lookup(what: str) -> str:
    """Look up order, customer, policy or stock."""
    calls.append(what); return json.dumps({"what": what, "rows": ["x" * 60] * 5})

PLAN = ["order", "customer", "policy", "stock"]
def agent_brain(messages):
    """A scripted model that decides only from what it can see, like a real one."""
    seen = {c["args"]["what"] for m in messages if m.type == "ai" for c in m.tool_calls}
    todo = [w for w in PLAN if w not in seen]
    return ask(call("lookup", what=todo[0]), text=f"I still need: {', '.join(todo)}.") if todo else "Refund approved."

@wrap_model_call
def window(request, handler):                                # the task and the last four messages
    m = request.messages
    return handler(request.override(messages=m if len(m) <= 5 else [m[0], *m[-4:]]))

def run(title, *middleware):
    calls.clear(); model = FakeChatModel([agent_brain])
    agent = create_agent(model, [lookup], middleware=[*middleware, ModelCallLimitMiddleware(run_limit=10, exit_behavior="end")])
    out = agent.invoke({"messages": [HumanMessage("Can order ORD-1 be refunded?")]})
    print(f"{title:22} {len(calls)} lookups, largest prompt {max(map(count_tokens_approximately, model.seen)):4} tokens, answer: {out['messages'][-1].content[:40]}")
    print("  ", calls)
run("everything")
run("window of 4 messages", window)
run("clear old results", ContextEditingMiddleware(edits=[ClearToolUsesEdit(trigger=200, keep=1)]))
''', "The window forgets that the order was already looked up, so the agent starts again, and only the call limit stops it. Clearing old **results** keeps the record of the calls. It needs fewer tokens than the full history, and the agent finishes.")
p.sol("solution.py", '''
# duplicated work as a metric, and one context policy per pattern
from collections import Counter

def duplicates(messages):
    seen = Counter((c["name"], json.dumps(c["args"], sort_keys=True)) for m in messages if m.type == "ai" for c in m.tool_calls)
    return {f"{name}{args}": n for (name, args), n in seen.items() if n > 1}

def react(messages):                                         # keep all calls, shorten old results
    last = [m for m in messages if m.type == "tool"][-1:]
    return [m.model_copy(update={"content": "[read earlier]"}) if m.type == "tool" and m not in last else m for m in messages]
def supervisor(messages):                                    # outputs with their author, without tool traffic
    return [m for m in messages if m.type == "human" or (m.type == "ai" and m.content and not m.tool_calls)]
def worker(messages, step):                                  # plan and execute: only the step
    return [HumanMessage(step)]

def history(limit=None):
    model = FakeChatModel([agent_brain])
    mw = [window] if limit else []
    return create_agent(model, [lookup], middleware=[*mw, ModelCallLimitMiddleware(run_limit=10, exit_behavior="end")]).invoke({"messages": [HumanMessage("Can order ORD-1 be refunded?")]})["messages"]

full, cut = history(), history(limit=4)
print("duplicates, full history:", duplicates(full))
print("duplicates, with window: ", duplicates(cut))
named = [*full[:-1], AIMessage("Refund approved.", name="research"), AIMessage("Draft ready.", name="writer")]
for name, context in (("everything", named), ("react", react(named)), ("supervisor", supervisor(named)), ("worker", worker(named, "Check the stock."))):
    print(f"{name:11} {len(context):2} messages, {count_tokens_approximately(context):4} tokens, authors kept: {sorted({m.name for m in context if m.type == 'ai' and m.name})}")
''', ["A repeated call with equal arguments is a symptom that needs no labels. Alert on it.", "ReAct keeps its calls and its reasoning, and gives up old results.", "The supervisor needs outputs with their author, and no tool traffic.", "The worker of a plan needs one sentence. That pattern has no context problem."],
      body=["Write a metric for duplicated tool calls and run it on an agent with and without a sliding window. Then write one context function per pattern, and compare their sizes."],
      requirements=["Equal name **and** equal arguments count as a duplicate", "ReAct: calls stay, old results go", "Supervisor: the author of each output stays", "Worker: only the current step"], hint="`json.dumps(args, sort_keys=True)` makes two equal sets of arguments comparable.")
p.save()
