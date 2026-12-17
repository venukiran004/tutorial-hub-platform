from mk import *
p = Patch("9.8")
p.put("blocks/3/body/1/text", "Because it is configuration, it can be added to a graph you did not write. It takes the node **name**, and `compile()` checks that the node exists. Passed to `invoke()` instead, the name is **not** checked, and a typo there means no pause and no message.")
p.put("blocks/18/cells/4/0/text", "a name: checked by compile()")
p.put("blocks/19/rows/4/1", "refers to a name: checked by `compile()`, not by `invoke()`")
p.put("blocks/22/solution/notes/2/text", "**It takes the node name.** `compile()` refuses an unknown one, `invoke(interrupt_before=...)` ignores it.")
p.put("blocks/23/body/0/text", "A graph gates a payment node. The breakpoint is passed per call, `invoke(..., interrupt_before=[\"send_payment\"])`, so that tests can run without it. Months later the node is renamed to `execute_payment`. The graph compiles, every test passes, and payments now execute unattended.")
p.put("blocks/23/body/1/text", "The list names a node that no longer exists, and `invoke()` does not check it. There is no error and no pause, and the only symptom is an absence. The same list in `compile()` would have raised `Interrupt node ... not found` at start-up.")
p.put("blocks/23/body/2/text", "Two defences. Put static breakpoints into `compile()`, where the name is checked. Better, use a dynamic gate: a node that calls `interrupt()` cannot be disabled by renaming anything, because the pause is code in front of the action. And write one test that asserts the pause: after `invoke`, `get_state(thread).next` must be the payment node. A gate is exactly the kind of thing you want failing loudly.")
p.put("takeaways/2", "**It takes the node name.** `compile()` checks the name, `invoke()` does not.")
p.put("quiz/questions/3/stem", "A gated node is renamed, but `invoke(..., interrupt_before=[old name])` is not changed. What happens?")
p.put("quiz/questions/3/options", ["invoke() raises an error for the unknown node", "The run no longer pauses, without any message", "The run pauses before every node instead", "LangGraph follows the rename by itself"])
p.put("quiz/questions/3/answer", 1)
p.put("quiz/questions/3/why", "Only `compile(interrupt_before=...)` validates the names. The argument of `invoke` is compared with the nodes as they come up, and a name that never comes up never pauses anything. Put the gate into compile(), or better into a node.")
p.put("interview/questions/1/answer/1/text", "interrupt_before refers to a node by name. compile() checks the name, so a rename is found at start-up. But the same argument also exists on invoke(), and there an unknown name is ignored: the graph runs, the tests pass, and the approval gate has stopped existing. For a payment or a deletion that is a serious silent regression.")
p.put("interview/questions/1/answer/2/text", "So I would set static gates only in compile(), and have a test that asserts the pause itself. Or prefer a dynamic gate, where the pause is code in front of the action and cannot be disabled by renaming anything.")
p.put("interview/questions/2/answer/4/text", "And I would prefer a dynamic gate for anything load-bearing. A static one refers to a node by name, and passed per call the name is not checked. Whatever I use, there is a test that the run stops before the action.")
p.code("interrupt_before", "interrupt_before (executed)", '''
import operator
from typing import Annotated, TypedDict
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt

class S(TypedDict):
    amount: float
    trace: Annotated[list[str], operator.add]

g = StateGraph(S)
g.add_node("prepare", lambda state: {"trace": ["prepared"]})
g.add_node("execute", lambda state: {"trace": [f"EXECUTED refund of {state['amount']:.2f}"]})
g.add_edge(START, "prepare"); g.add_edge("prepare", "execute")
app = g.compile(checkpointer=InMemorySaver(), interrupt_before=["execute"])

t = {"configurable": {"thread_id": "b1"}}
out = app.invoke({"amount": 50, "trace": []}, t)
print("paused: ", out["trace"], "next:", app.get_state(t).next)
print("resumed:", app.invoke(None, t)["trace"])

try:
    g.compile(checkpointer=InMemorySaver(), interrupt_before=["exekute"])
except ValueError as e:
    print("compile():", e)
typo = g.compile(checkpointer=InMemorySaver()).invoke({"amount": 50, "trace": []}, t, interrupt_before=["exekute"])
print("invoke(): ", typo["trace"])
''', "`invoke(None)`, not `Command(resume=...)`. And the same typo, checked once and ignored once.")
p.code("Correcting a refund", "Correcting a refund before it runs (executed)", '''
t = {"configurable": {"thread_id": "b2"}}
app.invoke({"amount": 9999, "trace": []}, t)
app.update_state(t, {"amount": 50, "trace": ["amount corrected"]})
print(app.invoke(None, t)["trace"])
''', "A human changed the state and the action used the corrected value.")
p.code("One node, three behaviours", "One node, three behaviours (executed)", '''
from typing import Literal

def gate(state) -> Command[Literal["execute", "__end__"]]:
    if state["amount"] <= 100:
        return Command(goto="execute", update={"trace": ["auto-approved"]})
    decision = interrupt({"approve_refund": state["amount"]})
    if decision == "approve":
        return Command(goto="execute", update={"trace": ["approved by human"]})
    return Command(goto=END, update={"trace": ["refused by human"]})

g2 = StateGraph(S)
g2.add_node("gate", gate)
g2.add_node("execute", lambda state: {"trace": [f"EXECUTED refund of {state['amount']:.2f}"]})
g2.add_edge(START, "gate")
gated = g2.compile(checkpointer=InMemorySaver())

for i, (amount, answer) in enumerate([(50, None), (500, "approve"), (500, "deny")]):
    t = {"configurable": {"thread_id": f"d{i}"}}
    out = gated.invoke({"amount": amount, "trace": []}, t)
    if "__interrupt__" in out:
        out = gated.invoke(Command(resume=answer), t)
    print(f"amount={amount:<4} answer={answer!s:8} -> {out['trace']}")
''', "Skip the gate, approve, or refuse — one node. Both destinations come from the node: 8.8 showed that a normal edge to `execute` would run **in addition** to `goto=END`, and the refused refund would be paid.")
p.trace("One node, three behaviours", "The gate in three situations", "Choose the amount and the decision.", '''
def show_gate(label, amount, answer, id, notes):
    inputs = [{"amount": amount, "trace": []}] + ([Command(resume=answer)] if answer else [])
    return record(gated, inputs, label, notes, config={"configurable": {"thread_id": id}})
dump(gated, show_gate("50", 50, None, "x1", {1: "Below the limit: the node decides alone, nobody is asked."}),
     show_gate("500, approved", 500, "approve", "x2", {1: "Above the limit: the run stops, and the amount is in the question.", 3: "The gate ran again, got the answer and chose `execute`."}),
     show_gate("500, refused", 500, "deny", "x3", {3: "`goto=END`: the refund node never runs."}))
''')
p.prog("One node, three behaviours", "The trap of a gate with a normal edge (executed)", '''
def leaky(state):
    if interrupt("approve?") != "approve":
        return Command(goto=END, update={"trace": ["refused by human"]})
    return {"trace": ["approved by human"]}

g3 = StateGraph(S)
g3.add_node("gate", leaky)
g3.add_node("execute", lambda state: {"trace": [f"EXECUTED refund of {state['amount']:.2f}"]})
g3.add_edge(START, "gate"); g3.add_edge("gate", "execute")              # always active, also after goto=END
app3 = g3.compile(checkpointer=InMemorySaver())
app3.invoke({"amount": 500, "trace": []}, t | {"configurable": {"thread_id": "leak"}})
print(app3.invoke(Command(resume="deny"), {"configurable": {"thread_id": "leak"}})["trace"])
''', "The human refused, and the refund was paid. `Command(goto=END)` does not switch off a normal edge.")
p.sol("solution.py", '''
# one gate for several actions, with a policy as data, and tests that check the pause itself
POLICY = {"refund": lambda a: a["amount"] > 100, "delete_user": lambda a: True, "lookup": lambda a: False}
executed = []

class A(TypedDict):
    action: str
    args: dict
    result: str

def gate(state) -> Command[Literal["act", "__end__"]]:
    risky = POLICY.get(state["action"], lambda a: True)          # an unknown action always asks
    if not risky(state["args"]):
        return Command(goto="act")
    d = interrupt({"action": state["action"], "args": state["args"]})
    if d["type"] == "reject":
        return Command(goto=END, update={"result": "refused: " + d.get("reason", "")})
    return Command(goto="act", update={"args": d.get("args", state["args"])})

def act(state):
    executed.append((state["action"], state["args"])); return {"result": "done"}

g = StateGraph(A)
g.add_node("gate", gate); g.add_node("act", act); g.add_edge(START, "gate")
app = g.compile(checkpointer=InMemorySaver())

def start(thread, action, **args):
    t = {"configurable": {"thread_id": thread}}
    out = app.invoke({"action": action, "args": args, "result": ""}, t)
    return t, out

t, out = start("1", "lookup", id=7);            assert out["result"] == "done"
t, out = start("2", "refund", amount=50);       assert out["result"] == "done"
t, out = start("3", "refund", amount=500);      assert app.get_state(t).next == ("gate",)      # the pause is asserted
n = len(executed)
app.invoke(Command(resume={"type": "approve", "args": {"amount": 100}}), t); assert executed[-1] == ("refund", {"amount": 100})
t, out = start("4", "delete_user", id=7);       print("asks:", out["__interrupt__"][0].value)
print(app.invoke(Command(resume={"type": "reject", "reason": "wrong user"}), t)["result"])
t, out = start("5", "drop_table");              assert app.get_state(t).next == ("gate",)      # unknown: asks
print("executed:", executed)
''', ["The policy is data, so it can be reviewed and tested without reading the graph.", "An action that is missing in the policy asks. The other default would make every new tool run unattended.", "The gate is the only way into `act`. There is no normal edge that could run after a refusal.", "Each test asserts where the run stopped, not only the final result."],
      body=["Build one gate for several actions. A policy says which of them need a human, and under which condition. The reviewer can approve, reject with a reason, or change the arguments. Write tests that would notice if the gate disappeared."],
      requirements=["Small refunds pass, large ones ask, deletions always ask", "An unknown action asks", "A refusal never reaches the acting node", "Edited arguments are the ones that are used", "The tests assert `get_state(thread).next`"], hint="Let the gate return `Command(goto=...)` for every outcome, and add no normal edge to the acting node.")
p.save()
