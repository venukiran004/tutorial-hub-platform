from mk import *
p = Patch("11.8")
p.sol("solution.py", '''
# six patterns on one task, counted, with the question each one answers
from langchain_core.messages import HumanMessage, ToolMessage
from langchain_core.tools import tool
from fake import FakeChatModel, ask, call

@tool
def lookup(topic: str) -> str:
    """Look up a policy."""
    return "Refunds within 30 days of purchase."

Q, ASK = [HumanMessage("What is the refund policy?")], ask(call("lookup", topic="refunds"))

def single():
    m = FakeChatModel(["Usually 14 days."]);                                  return m.invoke(Q).content, [m]
def with_tool():
    m = FakeChatModel([ASK]); r = m.bind_tools([lookup]).invoke(Q);           return lookup.invoke(r.tool_calls[0]["args"]), [m]
def router():
    m = FakeChatModel(["refunds"]);                                           return lookup.invoke({"topic": m.invoke(Q).content}), [m]
def react():
    m, msgs = FakeChatModel([ASK, "You have 30 days."]), list(Q)
    while (r := m.bind_tools([lookup]).invoke(msgs)).tool_calls:
        msgs += [r, *[lookup.invoke(c) for c in r.tool_calls]]
    return r.content, [m]
def plan_execute():
    p, w = FakeChatModel(["look up\\nwrite"]), FakeChatModel([ASK, "You have 30 days."])
    for step in p.invoke(Q).content.split("\\n"): r = w.invoke(step)
    return r.content, [p, w]
def reflection():
    w, c = FakeChatModel(["30 days", "You have 30 days from purchase."]), FakeChatModel(["too short", "GOOD"])
    draft = w.invoke(Q).content
    while not (note := c.invoke(draft).content).startswith("GOOD"): draft = w.invoke(draft + note).content
    return draft, [w, c]

print(f"{'pattern':14} calls  from a source  answer")
for f in (single, with_tool, router, react, plan_execute, reflection):
    answer, models = f()
    grounded = f in (with_tool, router, react, plan_execute)
    print(f"{f.__name__:14} {sum(len(m.seen) for m in models):5}  {'yes' if grounded else 'NO':13}  {answer}")
''', ["The cheapest correct answer is one call with a tool. Everything above it buys phrasing, or the ability to handle questions that this one is not.", "Reflection made the text nicer and never looked at a source.", "ReAct and the planner are right when the next step depends on the last result, or when a person must see the plan. Neither is the case here.", "Every loop in this file is safe only because the script ends it. In real code each one needs a budget, a check for progress and a way to give up."],
      body=["Answer one question with six patterns, using scripted models, and count the model calls. Mark which answers come from a source. Then say which pattern you would ship for this question, and which kind of question would change your mind."],
      requirements=["All six patterns run", "Count the model calls", "Mark the answers without a source", "Name the cheapest correct pattern", "Name a question for which ReAct is the right choice"], hint="A pattern is a few lines here. The counting works with `len(model.seen)`.")
p.save()
