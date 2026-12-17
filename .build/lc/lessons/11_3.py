from mk import *
p = Patch("11.3")
SETUP = '''
import operator
from typing import Annotated, TypedDict
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langchain_core.tools import tool
from langgraph.graph import END, START, StateGraph, add_messages
from langgraph.prebuilt import ToolNode, tools_condition
from fake import FakeChatModel, ask, call, show

@tool
def lookup_policy(topic: str) -> str:
    """Look up a company policy."""
    return "Refunds are available within 30 days of purchase."

@tool
def order_date(order_id: str) -> str:
    """The purchase date of an order, and its age in days."""
    return "2026-11-02, 45 days ago"

TOOLS = [lookup_policy, order_date]

class ReActState(TypedDict):
    messages: Annotated[list, add_messages]
    steps: Annotated[int, operator.add]
'''
p.code("One cycle", "Reason, act, observe, twice (executed)", SETUP + '''
def build(model, router=tools_condition, more=None):
    bound = model.bind_tools(TOOLS)
    g = StateGraph(ReActState)
    g.add_node("agent", lambda s: {"messages": [bound.invoke(s["messages"])], "steps": 1})
    g.add_node("tools", ToolNode(TOOLS))
    if more: g.add_node("give_up", more)
    g.add_edge(START, "agent"); g.add_edge("tools", "agent")
    g.add_conditional_edges("agent", router, ["tools", END] + (["give_up"] if more else []))
    return g.compile()

SCRIPT = [ask(call("lookup_policy", topic="refunds"), text="I need the rule first."),
          ask(call("order_date", order_id="7"), text="30 days. Now I need the age of the order."),
          "Order 7 is 45 days old, so the 30 days are over."]
question = {"messages": [HumanMessage("Can I still return order 7?")], "steps": 0}
model = FakeChatModel(SCRIPT)
out = build(model).invoke(question)
show(out["messages"])
print("steps:", out["steps"])
''', "The first two `ai` messages have **both** text and a tool call. The second action exists only because of the first result.")
p.trace("Reason, act, observe, twice", "A ReAct run, step by step", "Read the `messages` row: each turn adds a thought, an action and an observation.", '''
def budgeted(state):
    go = tools_condition(state)
    return "give_up" if go == "tools" and state["steps"] >= 2 else go
def stop(state):
    return {"messages": [*[ToolMessage("not run: budget used up", tool_call_id=c["id"]) for c in state["messages"][-1].tool_calls], AIMessage("I could not finish this in 2 steps.")]}
a1, a2 = build(FakeChatModel(SCRIPT), budgeted, stop), build(FakeChatModel(SCRIPT[:1] + SCRIPT[2:]), budgeted, stop)
dump(a1, record(a2, question, "one tool is enough", {1: "Thought and action in one message.", 2: "The observation.", 3: "The model reads everything above, and answers."}, width=420),
     record(a1, question, "needs two, budget is 2", {3: "The second action depends on the first result. This is what the loop is for.", 4: "The budget is used up. `give_up` answers the open tool call and then the user."}, width=420))
''')
p.code("What the model saw on each call", "What the model saw on each call (executed)", '''
for i, seen in enumerate(model.seen, 1):
    print(f"call {i}: {len(seen)} messages, {sum(len(str(m.content)) for m in seen)} characters of text")
''', "9.1's growing list, now carrying reasoning as well as results. Every later call pays for the earlier thoughts.")
p.norun("Two keys", "Two keys", '''
class ReActState(TypedDict):
    messages: Annotated[list, add_messages]
    steps: Annotated[int, operator.add]
''', "Messages because the loop is the list; a counter because the router needs it.")
p.code("A budget in the router", "A budget in the router (executed)", '''
BUDGET = 3
def guarded(state):                                           # wraps the prebuilt condition and adds one thing
    go = tools_condition(state)
    return "give_up" if go == "tools" and state["steps"] >= BUDGET else go

def give_up(state):
    unanswered = [ToolMessage("not run: step budget used up", tool_call_id=c["id"]) for c in state["messages"][-1].tool_calls]
    return {"messages": [*unanswered, AIMessage(f"I could not complete this in {BUDGET} steps.")]}

restless = FakeChatModel([lambda m: ask(call("lookup_policy", topic="refunds"))])
out = build(restless, guarded, give_up).invoke(question)
print("steps:", out["steps"], "| last message:", out["messages"][-1].content)
''', "The graph **returned** rather than raising.")
p.sol("solution.py", '''
# trimming a ReAct history without losing the thread: shorten old observations, keep thoughts and pairs
LONG = "Refunds are available within 30 days of purchase. " + "Further terms apply. " * 40

def compact(messages, keep_last=2, limit=60):
    tools = [m for m in messages if m.type == "tool"]
    old = {m.id for m in tools[:-keep_last]}
    return [m.model_copy(update={"content": m.content[:limit] + " [shortened]"}) if m.id in old and len(m.content) > limit else m
            for m in messages]

history = [HumanMessage("Can I return order 7?", id="q")]
for i in range(5):
    c = call("lookup_policy", topic=f"t{i}")
    history += [AIMessage(f"Thought {i}", tool_calls=[c], id=f"a{i}"), ToolMessage(LONG, tool_call_id=c["id"], id=f"t{i}")]

size = lambda ms: sum(len(m.content) for m in ms)
naive, good = history[-4:], compact(history)
print("full:   ", len(history), "messages,", size(history), "characters")
print("last 4: ", len(naive), "messages,", size(naive), "characters; question kept:", any(m.id == "q" for m in naive))
print("compact:", len(good), "messages,", size(good), "characters; question kept:", any(m.id == "q" for m in good))
assert [m.content for m in good if m.type == "ai"] == [f"Thought {i}" for i in range(5)]
''', ["The reasoning lives in the text of the AI messages. Cut them and ReAct becomes a loop without a memory of its intentions.", "Tool results are the large part and the part that ages fastest. Shorten those.", "No message is removed, so every tool call still has its answer.", "Call `compact` in the agent node, before the model. The state keeps the full texts."],
      body=["Long ReAct runs fill the context window. Write `compact(messages)`, which makes the history much smaller but keeps the question, all thoughts, and every pair of tool call and result. Compare it with simply keeping the last four messages."],
      requirements=["The question and all thoughts are kept", "No tool call loses its result", "Only old tool results are shortened", "Show what keeping the last four messages would lose"], hint="`message.model_copy(update={'content': ...})` gives you a changed copy with the same id.")
p.save()
