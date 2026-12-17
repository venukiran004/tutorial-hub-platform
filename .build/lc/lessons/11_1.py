from mk import *
p = Patch("11.1")
p.code("A single tool-calling turn", "A single tool-calling turn (executed)", '''
import operator
from typing import Annotated, Literal, TypedDict
from langchain_core.messages import HumanMessage
from langchain_core.tools import tool
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition
from fake import FakeChatModel, ask, call, show

@tool
def lookup_policy(topic: str) -> str:
    """Look up a company policy."""
    return "Refunds are available within 30 days of purchase, except for gift cards."

def rung2(question, script):
    model = FakeChatModel(script)
    reply = model.bind_tools([lookup_policy]).invoke([HumanMessage(question)])
    out = lookup_policy.invoke(reply.tool_calls[0]["args"]) if reply.tool_calls else reply.content
    return out, len(model.seen)

print(rung2("What is the refund policy?", [ask(call("lookup_policy", topic="refunds"))]))
''', "One call, and the tool output **is** the answer.")
p.code("A router", "A router (executed)", '''
def rung3(question, script):
    model = FakeChatModel(script)
    g = StateGraph(MessagesState)
    g.add_node("classify", lambda s: {"messages": [model.invoke(s["messages"])]})
    def route(s) -> Literal["billing", "other"]:
        return "billing" if s["messages"][-1].content == "billing" else "other"
    g.add_node("billing", lambda s: {"messages": [("ai", lookup_policy.invoke({"topic": "refunds"}))]})
    g.add_node("other", lambda s: {"messages": [("ai", "A colleague will answer you.")]})
    g.add_edge(START, "classify"); g.add_conditional_edges("classify", route)
    return g.compile().invoke({"messages": [HumanMessage(question)]})["messages"][-1].content, len(model.seen)

print(rung3("What is the refund policy?", ["billing"]))
''', "Paths enumerable, looping structurally impossible. A reply nobody planned for goes to `other`.")
p.code("The same question through an agent loop", "The same question through an agent loop (executed)", '''
def rung4(question, script):
    model = FakeChatModel(script)
    bound = model.bind_tools([lookup_policy])
    g = StateGraph(MessagesState)
    g.add_node("agent", lambda s: {"messages": [bound.invoke(s["messages"])]}); g.add_node("tools", ToolNode([lookup_policy]))
    g.add_edge(START, "agent"); g.add_conditional_edges("agent", tools_condition); g.add_edge("tools", "agent")
    return g.compile().invoke({"messages": [HumanMessage(question)]})["messages"], len(model.seen)

messages, calls = rung4("What is the refund policy?", [ask(call("lookup_policy", topic="refunds")), "You have 30 days to return it."])
show(messages)
print("model calls:", calls)
''', "The second call turns the tool result into prose. Compare the two texts: the script dropped the exception for gift cards, which is what a real paraphrase can do too.")
p.sol("solution.py", '''
# the same three requests on three rungs: which rung is the lowest that answers all of them?
LOOK = ask(call("lookup_policy", topic="refunds"))
requests = {"refund policy?": "one lookup", "reset my password": "no tool fits", "refund policy, and is order 7 inside it?": "needs two steps"}

print("rung 2:", {q: rung2(q, [LOOK] if "refund" in q else ["I cannot help."])[1] for q in requests}, "calls; the last one gets only the policy")
print("rung 3:", {q: rung3(q, ["billing" if "refund" in q else "account"])[1] for q in requests}, "calls; unknown kinds reach a person")
print("rung 4:", {q: rung4(q, [LOOK, LOOK, "done"] if "order 7" in q else [LOOK, "done"])[1] for q in requests}, "calls; only this one can go on after a result")

def choose(sequence_varies, choice_varies, needs_tool):
    """11.1 as a function."""
    if sequence_varies: return "agent loop"
    if choice_varies:   return "router"
    return "one call with a tool" if needs_tool else "one call"
for case in ((False, False, True), (False, True, True), (True, True, True)):
    print(case, "->", choose(*case))
''', ["A single tool-calling turn is not an agent: nothing happens after the tool.", "The second model call of the loop buys phrasing, and phrasing can lose a detail.", "Climb one rung when a real request fails on the one below. Here only the request with two steps needs the loop."],
      body=["Answer the same three requests on rung 2, 3 and 4 with a scripted model, and count the model calls. Then name the **lowest** rung that answers all three, and write your rule down as a function."],
      requirements=["Count the model calls on each rung", "One request that no tool answers", "One request that needs the result of a first step", "The rule as a function of what varies"], hint="Ask for each request: does the **sequence** vary, or only the choice?")
p.save()
