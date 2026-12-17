from mk import *
p = Patch("12.2")
p.code("The loop", "The loop (executed)", '''
import operator
from typing import Annotated, Literal
from langchain.agents import create_agent
from langchain_core.messages import AIMessage, HumanMessage
from langchain_core.tools import tool
from langgraph.graph import END, START, MessagesState, StateGraph
from fake import FakeChatModel, ask, call, show

WORKERS = ["docs", "account"]

class Team(MessagesState):
    next: str
    turns: Annotated[int, operator.add]
    trace: Annotated[list[str], operator.add]

def build(boss, router, answers={"docs": "Refunds: 30 days.", "account": "2 open orders."}):
    def supervisor(s):
        choice = boss.invoke(s["messages"]).content
        return {"next": choice, "turns": 1, "trace": [f"supervisor -> {choice}"]}
    g = StateGraph(Team)
    g.add_node("supervisor", supervisor)
    for w in WORKERS:
        g.add_node(w, lambda s, w=w: {"messages": [AIMessage(answers[w], name=w)], "trace": [w]})
        g.add_edge(w, "supervisor")
    g.add_node("give_up", lambda s: {"messages": [AIMessage(f"Stopped after {s['turns']} turns; a colleague takes over.", name="system")], "trace": ["give_up"]})
    g.add_edge(START, "supervisor")
    g.add_conditional_edges("supervisor", router, [*WORKERS, "give_up", END])
    return g.compile()

def trusting(s): return END if s["next"] == "FINISH" else s["next"]

q = {"messages": [HumanMessage("Refund rule, and my open orders?")]}
boss = FakeChatModel(["docs", "account", "FINISH"])
out = build(boss, trusting).invoke(q)
print(*out["trace"], sep="\\n")
''', "A router inside a loop.")
p.code("One message list", "One message list (executed)", '''
for m in out["messages"]: print(f"{m.name or '-':8} {m.type:6} {m.content}")
print("messages the supervisor read on each turn:", [len(s) for s in boss.seen])
''', "Each worker wrote into the same list, so the supervisor and every later worker read it.")
p.code("A supervisor naming", "A supervisor naming a team that does not exist (executed)", '''
try:
    build(FakeChatModel(["legal_team"]), trusting).invoke(q)
except KeyError as e:
    print("trusting: KeyError", e)

def guarded(s):
    if s["next"] == "FINISH": return END
    return s["next"] if s["next"] in WORKERS and s["turns"] < 4 else "give_up"
print("guarded: ", build(FakeChatModel(["legal_team"]), guarded).invoke(q)["trace"])
''', "The list of targets works as a path map, so an unknown name is an error on that one turn. Without the list the run would end silently (8.7), which is worse. The check in the router makes it a handled case.")
p.code("A supervisor that never says FINISH", "A supervisor that never says FINISH (executed)", '''
print(build(FakeChatModel(["docs"]), guarded).invoke(q)["trace"])
''', "The graph returned a usable answer.")
p.trace("The loop", "A supervisor with good and bad days", "Choose what the supervisor's model answers.", '''
def play(script, label, notes):
    a = build(FakeChatModel(script), guarded)
    return a, record(a, q, label, notes, hide=("trace",))
a, r1 = play(["docs", "account", "FINISH"], "works", {1: "A name, nothing else.", 2: "The worker's message carries its name.", 5: "`FINISH` is mapped to the end."})
_, r2 = play(["legal_team"], "invents a worker", {1: "Not in the list of workers, so the router chooses `give_up`."})
_, r3 = play(["docs"], "never finishes", {7: "The fourth turn. The budget ends the loop, and the user gets a sentence instead of an exception."})
dump(a, r1, r2, r3)
''')
p.code("The prebuilt supervisor", "The prebuilt supervisor (executed)", '''
from langgraph_supervisor import create_supervisor

@tool
def search(query: str) -> str:
    """Search the web."""
    return "Refunds: 30 days."

research = create_agent(FakeChatModel([ask(call("search", query="refunds")), "The rule is 30 days."]), [search], name="research")
maths = create_agent(FakeChatModel(["30 - 12 = 18 days left."]), [], name="maths")
boss = FakeChatModel([ask(call("transfer_to_research")), ask(call("transfer_to_maths")), "You have 18 days left."])
app = create_supervisor([research, maths], model=boss, prompt="Delegate one task at a time.", output_mode="last_message").compile()

out = app.invoke({"messages": [HumanMessage("How many days are left for my refund?")]})
for m in out["messages"]:
    print(f"{m.name or '-':28} {m.content or [c['name'] for c in m.tool_calls]}")
print("tools of the supervisor:", boss.tools)
print("messages it read per turn:", [len(s) for s in boss.seen])
''', "One handoff tool per agent, named after it: **the name is what the model reads when it chooses.** `output_mode=\"full_history\"` would add every inner message of the workers. Even with `last_message`, five messages per handoff pile up.")
p.prog("The prebuilt supervisor", "The current recommendation: a worker is a tool (executed)", '''
def as_tool(agent, name, description):
    @tool(name, description=description)
    def run(task: str) -> str:
        return agent.invoke({"messages": [HumanMessage(task)]})["messages"][-1].content
    return run

research = create_agent(FakeChatModel([ask(call("search", query="refunds")), "The rule is 30 days."]), [search], name="research")
boss = FakeChatModel([ask(call("research", task="Find the refund rule.")), "You have 30 days."])
app = create_agent(boss, [as_tool(research, "research", "Finds facts in the documentation.")], system_prompt="Delegate research.")
out = app.invoke({"messages": [HumanMessage("What is the refund rule?")]})
show(out["messages"])
''', "No extra package. The worker gets only its task, its result comes back as one tool message, and the supervisor writes the final answer. Start with this form.")
p.sol("solution.py", '''
# a supervisor that earns its place: it checks permissions and a budget between the steps
PERMISSIONS = {"customer": {"docs"}, "agent": {"docs", "account"}}

class Desk(Team):
    role: str
    spent: Annotated[int, operator.add]

def desk(script, budget=6):
    boss = FakeChatModel(script)
    def supervisor(s):
        want = boss.invoke(s["messages"]).content
        reason = ("finished" if want == "FINISH" else "unknown worker" if want not in WORKERS
                  else "not allowed" if want not in PERMISSIONS[s["role"]] else "budget" if s["spent"] >= budget else "")
        return {"next": "end" if reason else want, "turns": 1, "spent": 1, "trace": [f"{want}: {reason or 'ok'}"]}
    g = StateGraph(Desk)
    g.add_node("supervisor", supervisor)
    for w in WORKERS:
        g.add_node(w, lambda s, w=w: {"messages": [AIMessage(f"{w} result", name=w)], "spent": 1}); g.add_edge(w, "supervisor")
    g.add_edge(START, "supervisor")
    g.add_conditional_edges("supervisor", lambda s: END if s["next"] == "end" else s["next"], [*WORKERS, END])
    return g.compile()

for role, script in (("agent", ["docs", "account", "FINISH"]), ("customer", ["docs", "account", "FINISH"]), ("agent", ["docs"]), ("agent", ["legal"])):
    print(f"{role:9}", desk(script).invoke({**q, "role": role, "spent": 0})["trace"])
''', ["Without a rule to check between the steps, a supervisor is an expensive router.", "The permission is checked in code. A supervisor's prompt that says *do not use account* is a request.", "Every end has a reason in the trace."],
      body=["Build a supervisor that does something only a central place can do: it checks before every step whether this **user** may use this worker, and whether the budget allows it. Each end of a run must have a reason."],
      requirements=["Permissions per role, checked in code", "A budget for all model calls together", "An unknown worker is handled", "The trace shows every decision with its reason"], hint="Let the supervisor node decide everything and write `next`. The router then only follows.")
p.save()
