from mk import *
p = Patch("9.7")
p.put("blocks/14/title", "Without a checkpointer the pause cannot be continued")
p.put("blocks/14/caption", "Without a checkpointer the graph still stops and returns the question. But the state is stored nowhere, so the answer has nothing to go back to: the **resume** is what fails. Older versions refused already at the `interrupt()`. Either way the rule is the same: no pause without a saver, and a saver that survives a restart if the answer may take longer than the process lives.")
p.put("blocks/14/nodes/1/sub", "stops, and cannot be resumed")
p.put("blocks/16/title", "The error comes late")
p.put("blocks/16/body/0/text", "The first call looks fine: it returns the question. Only when the human has answered does the resume fail, perhaps hours later. Together with 9.4's ignored `thread_id` that is a second reason for a start-up check that the graph has a checkpointer.")
p.put("blocks/16/body/1/text", "And think about the saver itself. `InMemorySaver` satisfies the check, and the next deploy deletes every pending approval.")
p.put("blocks/18/steps/1/state/0", "cannot resume")
p.put("blocks/21/solution/notes/6/text", "**Without a checkpointer the resume fails.** The first call still returns the question, so the mistake shows up only when somebody answers.")
p.put("takeaways/10", "**Without a checkpointer `interrupt()` stops the run, and the resume raises an error.**")
p.put("takeaways/11", "**Two pauses in the same step need a resume per interrupt id**: `Command(resume={id: answer})`.")
p.put("quiz/questions/2/stem", "A graph without a checkpointer calls interrupt(). What happens?")
p.put("quiz/questions/2/options", ["compile() refuses a graph that contains interrupt()", "It returns the question, but resuming raises an error", "The node continues at once, with None as the answer", "The process blocks until somebody sends an answer"])
p.put("quiz/questions/2/answer", 1)
p.put("quiz/questions/2/why", "The run stops and hands over the question, but its state is stored nowhere. The error comes when the answer arrives: \"Cannot use Command(resume=...) without checkpointer\". A check at start-up finds the mistake before a customer does.")
p.put("interview/questions/0/answer/3/text", "Consistent with that, a graph without a checkpointer can stop at interrupt() but never continue: the resume raises an error. So I check at start-up that the graph has a saver, and that it is one that survives a restart.")
p.code("A node that asks", "A node that asks (executed)", '''
import operator
from typing import Annotated, TypedDict
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import START, StateGraph
from langgraph.types import Command, interrupt

class S(TypedDict):
    value: str
    trace: Annotated[list[str], operator.add]

runs = []                                                  # counts how often the body of the node runs

def ask(state):
    runs.append(1)
    answer = interrupt({"question": f"approve {state['value']!r}?"})
    return {"value": answer, "trace": [f"ask ran (pass {len(runs)})"]}

def build(node, checkpointer=True):
    g = StateGraph(S)
    g.add_node("ask", node); g.add_node("after", lambda state: {"trace": [f"after saw {state['value']!r}"]})
    g.add_edge(START, "ask"); g.add_edge("ask", "after")
    return g.compile(checkpointer=InMemorySaver() if checkpointer else None)

app, t = build(ask), {"configurable": {"thread_id": "h1"}}
out = app.invoke({"value": "draft", "trace": []}, t)
print("returned: ", out["__interrupt__"][0].value)
print("next:     ", app.get_state(t).next)
''', "The thread is paused, and the question is in the state.")
p.code("Resuming", "Resuming (executed)", '''
print(app.invoke(Command(resume="approved"), t))
''', "The value `interrupt()` returns is what you passed as `resume`.")
p.trace("Resuming", "Pause and resume", "Choose the human's answer. The frame after `resume` shows the same node a second time.", '''
demo = build(lambda state: {"value": interrupt({"question": f"approve {state['value']!r}?"}), "trace": ["ask finished"]})
def one(label, answer, id):
    return record(demo, [{"value": "draft", "trace": []}, Command(resume=answer)], label, {1: "The node stopped at `interrupt()`. Its update is not applied, because it has not returned. `next` is still `ask`, and the process may end now.", 2: "The answer arrives. The checkpoint is loaded.", 3: "`ask` ran **again from its first line**. This time `interrupt()` returned the answer.", 4: "The run continues as if nothing had happened."}, config={"configurable": {"thread_id": id}})
dump(demo, one("approved", "approved", "a"), one("a corrected text", "draft, version 2", "b"))
''')
p.code("A counter incremented", "A side effect before the interrupt (executed)", '''
emails = []

def careless(state):
    emails.append("please approve")                        # before the pause: happens on every pass
    answer = interrupt("ok?")
    return {"value": answer}

app2 = build(careless)
app2.invoke({"value": "x", "trace": []}, t)
app2.invoke(Command(resume="yes"), t)
print("passes of ask:", len(runs), " emails sent by careless:", len(emails))
''', "Resuming re-runs the node from the top.")
p.prog("The pattern is to make the interrupt", "Two questions in one node (executed)", '''
asked = []
def two(state):
    name = interrupt("name?")
    asked.append(name)                                     # after the first pause, before the second
    age = interrupt("age?")
    return {"value": f"{name}, {age}"}

app3 = build(two)
for step in ({"value": "", "trace": []}, Command(resume="Ann"), Command(resume="31")):
    out = app3.invoke(step, t)
    print(out["__interrupt__"][0].value if "__interrupt__" in out else out["value"], "| code between the questions ran", len(asked), "time(s)")
''', "Answers are matched to the `interrupt()` calls **by their order**. So never put one inside a condition that may change between the passes.")
p.code("interrupt() with no checkpointer", "interrupt() with no checkpointer (executed)", '''
no_saver = build(ask, checkpointer=False)
print("first call:", no_saver.invoke({"value": "draft", "trace": []})["__interrupt__"][0].value)
try:
    no_saver.invoke(Command(resume="approved"))
except Exception as e:
    print("resume:    ", type(e).__name__ + ":", e)
''', "The pause works, the resume does not.")
p.code("Approve, reject and edit", "Approve, reject and edit (executed)", '''
from typing import Literal
from pydantic import BaseModel, ValidationError

class Decision(BaseModel):                                 # what the review screen may send
    action: Literal["approve", "reject", "edit"]
    value: str | None = None

def review(state):
    d = Decision.model_validate(interrupt({"draft": state["value"], "allowed": ["approve", "reject", "edit"]}))
    return {"value": d.value if d.action == "edit" else state["value"], "trace": [d.action]}

reviewer = build(review)
for i, answer in enumerate(({"action": "approve"}, {"action": "reject"}, {"action": "edit", "value": "corrected"}, {"action": "aprove"})):
    t2 = {"configurable": {"thread_id": f"r{i}"}}
    reviewer.invoke({"value": "draft", "trace": []}, t2)
    try:
        print(answer, "->", reviewer.invoke(Command(resume=answer), t2)["trace"])
    except ValidationError as e:
        print(answer, "-> ValidationError; still waiting at", reviewer.get_state(t2).next)
''', "One interrupt, three resume values. A bad answer raises, and the thread keeps waiting for a good one.")
p.prog("The node inspects whatever it was handed", "Two approvals pending at the same time (executed)", '''
g = StateGraph(S)
for dept in ("legal", "finance"):
    g.add_node(dept, lambda state, dept=dept: {"trace": [f"{dept}: {interrupt(dept + ' ok?')}"]})
    g.add_edge(START, dept)
both = g.compile(checkpointer=InMemorySaver())
pending = both.invoke({"value": "contract", "trace": []}, t)["__interrupt__"]
try:
    both.invoke(Command(resume="yes"), t)
except RuntimeError as e:
    print("RuntimeError:", str(e).split(". ")[0])
finance = next(i for i in pending if i.value.startswith("finance"))
out = both.invoke(Command(resume={finance.id: "yes"}), t)
print("after one answer, waiting for:", [i.value for i in out["__interrupt__"]])
print(both.invoke(Command(resume="yes"), t)["trace"])
''', "With several pending questions, answer by id. The questions can be answered one by one, in any order.")
p.sol("solution.py", '''
# a refund that is asked once, issued once, and logged once
audit, payments = [], []

class R(TypedDict):
    amount: int
    status: str

def approve(state):                                        # only asks: nothing before the interrupt
    d = interrupt({"refund": state["amount"], "allowed": ["approve", "reject", "edit"]})
    if d["action"] == "reject":
        return {"status": "rejected"}
    return {"status": "approved", "amount": d.get("amount", state["amount"])}

def record_it(state):  audit.append((state["status"], state["amount"])); return {}
def pay(state):        payments.append(state["amount"]); return {"status": "paid"}

g = StateGraph(R)
g.add_node("approve", approve); g.add_node("audit", record_it); g.add_node("pay", pay)
g.add_edge(START, "approve"); g.add_edge("approve", "audit")
g.add_conditional_edges("audit", lambda s: "pay" if s["status"] == "approved" else "__end__", ["pay", "__end__"])
app = g.compile(checkpointer=InMemorySaver())

for i, answer in enumerate(({"action": "approve"}, {"action": "reject"}, {"action": "edit", "amount": 40})):
    t = {"configurable": {"thread_id": f"refund-{i}"}}
    app.invoke({"amount": 90, "status": "new"}, t)
    assert app.get_state(t).next == ("approve",) and len(audit) == i      # paused, nothing written yet
    print(answer, "->", app.invoke(Command(resume=answer), t))
print("audit:", audit, " payments:", payments)
assert len(audit) == 3 and payments == [90, 40]
''', ["The asking node does nothing else, so running it twice does no harm.", "`next == ('approve',)` is the recorded position. Any process with the same saver can continue from it.", "The audit row and the payment are in nodes after the pause. Each runs once.", "The answer is data. Validate it like any other input from outside."])
p.save()
