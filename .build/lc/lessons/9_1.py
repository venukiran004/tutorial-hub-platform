from mk import *
p = Patch("9.1")
p.code("The loop, written out", "The loop, written out (executed)", '''
from typing import Annotated, TypedDict
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langchain_core.tools import tool
from langgraph.graph import END, START, StateGraph, add_messages
from fake import FakeChatModel, ask, call, show             # the scripted model of lesson 0.2

@tool
def lookup_policy(topic: str) -> str:
    """Look up a company policy."""
    return "Refunds are available within 30 days of purchase."

by_name = {"lookup_policy": lookup_policy}

class AgentState(TypedDict):
    messages: Annotated[list, add_messages]

def build(model, schema=AgentState):
    bound = model.bind_tools(list(by_name.values()))

    def agent(state):
        return {"messages": [bound.invoke(state["messages"])]}

    def tools(state):
        return {"messages": [ToolMessage(str(by_name[c["name"]].invoke(c["args"])), tool_call_id=c["id"])
                             for c in state["messages"][-1].tool_calls]}

    def should_continue(state):
        return "tools" if getattr(state["messages"][-1], "tool_calls", None) else END

    g = StateGraph(schema)
    g.add_node("agent", agent); g.add_node("tools", tools)
    g.add_edge(START, "agent")
    g.add_conditional_edges("agent", should_continue, ["tools", END])
    g.add_edge("tools", "agent")                            # the cycle
    return g.compile()

SCRIPT = [ask(call("lookup_policy", topic="refunds")), "You can return it within 30 days."]
model = FakeChatModel(SCRIPT)
app = build(model)
question = {"messages": [HumanMessage("what is the refund policy")]}
show(app.invoke(question)["messages"])
''', "The `tools → agent` edge is the thing 8.1 showed a chain cannot express. The model is a script, so the run is the same every time; the graph around it is the real library.")
p.trace("The loop, written out", "Walk through the agent loop", "Step through the run and watch the message list grow. The third choice asks for two tools at once.", '''
app1 = build(FakeChatModel(SCRIPT))
app2 = build(FakeChatModel(["Hello! How can I help?"]))
app3 = build(FakeChatModel([ask(call("lookup_policy", topic="refunds"), call("lookup_policy", topic="shipping")), "Both are covered."]))
dump(app1, record(app1, question, "one tool call", {1: "The model did not answer. It returned a message that **asks** for a tool. The router sees `tool_calls` and goes to `tools`.", 2: "The node runs the function and appends the result with the id of the request.", 3: "The model now reads three messages, and answers. No `tool_calls`, so the router ends the run."}),
     record(app2, {"messages": [HumanMessage("hi")]}, "no tool needed", {1: "No `tool_calls` in the answer: the graph ends after one step."}),
     record(app3, {"messages": [HumanMessage("refunds and shipping?")]}, "two calls at once", {2: "Two requests, two results. Each result carries the id of its request."}))
''')
p.code("What the model received", "What the model received (executed)", '''
for i, seen in enumerate(model.seen, 1):
    print(f"call {i} received {len(seen)} message(s)")
    show(seen)
''', "The tool result arrived as a message in the history.")
p.prog("8.3's warning applies directly", "The same agent without a reducer (executed)", '''
class NoReducer(TypedDict):
    messages: list

broken = FakeChatModel(SCRIPT)
build(broken, NoReducer).invoke(question)
print("second call received:")
show(broken.seen[1])
''', "The second call sees only the tool result. The question is gone.")
p.code("A model that always asks", "A model that always asks for a tool (executed)", '''
greedy = FakeChatModel([lambda messages: ask(call("lookup_policy", topic="refunds"))])
try:
    build(greedy).invoke(question, {"recursion_limit": 8})
except Exception as e:
    print(type(e).__name__, "-", str(e).split(".")[0])
print("model calls paid for:", len(greedy.seen))
''', "With the default limit of 10007 that would be thousands of model calls first.")
p.sol("solution.py", '''
# the same agent with a step budget in the state, so that giving up is a result and not an exception
import operator

class Budgeted(TypedDict):
    messages: Annotated[list, add_messages]
    calls: Annotated[int, operator.add]

def build_budgeted(model, limit):
    bound = model.bind_tools(list(by_name.values()))
    def agent(state):
        return {"messages": [bound.invoke(state["messages"])], "calls": 1}
    def tools(state):
        return {"messages": [ToolMessage(str(by_name[c["name"]].invoke(c["args"])), tool_call_id=c["id"]) for c in state["messages"][-1].tool_calls]}
    def give_up(state):                                      # answer the open requests, then the user
        open_calls = state["messages"][-1].tool_calls
        return {"messages": [ToolMessage("not run: budget used up", tool_call_id=c["id"]) for c in open_calls]
                            + [AIMessage("I could not finish this. A colleague will look at it.")]}
    def route(state):
        if not state["messages"][-1].tool_calls:
            return END
        return "give_up" if state["calls"] >= limit else "tools"
    g = StateGraph(Budgeted)
    g.add_node("agent", agent); g.add_node("tools", tools); g.add_node("give_up", give_up)
    g.add_edge(START, "agent"); g.add_edge("tools", "agent")
    g.add_conditional_edges("agent", route, ["tools", "give_up", END])
    return g.compile()

normal, greedy = FakeChatModel(SCRIPT), FakeChatModel([lambda m: ask(call("lookup_policy", topic="refunds"))])
for name, m in (("normal", normal), ("greedy", greedy)):
    out = build_budgeted(m, 3).invoke(question)
    print(f"{name}: {out['calls']} model calls, last message: {out['messages'][-1].content}")
    for i, seen in enumerate(m.seen, 1):
        print("   call", i, "received", len(seen), "messages")
''', ["The tool result reaches the model as a `ToolMessage` in the list. Nothing is passed as an argument.", "The end of the loop is the router: no `tool_calls`, so `END`. A second exit, the budget, covers the model that never stops.", "`give_up` also answers the open tool calls. A request without a result makes most providers reject the next turn of the conversation.", "The prompt and trimming belong in the agent node, error handling in the tool node, the budget in the router, approval before the tool node."])
p.save()
