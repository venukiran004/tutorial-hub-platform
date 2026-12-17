from mk import *
p = Patch("12.1")
p.code("One agent with both tools", "One agent with both tools (executed)", '''
import operator
from typing import Annotated
from langchain.agents import create_agent
from langchain_core.messages import AIMessage, HumanMessage
from langchain_core.tools import tool
from langgraph.graph import END, START, MessagesState, StateGraph
from fake import FakeChatModel, ask, call, show

@tool
def search_docs(query: str) -> str:
    """Search the documentation."""
    return "Refunds: 30 days."

@tool
def check_account(user: str) -> str:
    """Read the account of a user."""
    return "2 open orders."

question = {"messages": [HumanMessage("What is the refund rule, and what is open on my account?")]}
one = FakeChatModel([ask(call("search_docs", query="refunds")), ask(call("check_account", user="ann")), "30 days; 2 orders are open."])
out = create_agent(one, [search_docs, check_account]).invoke(question)
show(out["messages"])
print("model calls:", len(one.seen))
''', "Two tool calls and a final answer. `create_agent` builds the two-node loop of 9.1.")
p.code("A supervisor plus two specialists", "A supervisor plus two specialists (executed)", '''
class Team(MessagesState):
    next: str
    trace: Annotated[list[str], operator.add]

boss, docs, account = FakeChatModel(["docs", "account", "FINISH"]), FakeChatModel(["Refunds: 30 days."]), FakeChatModel(["2 open orders."])

def supervisor(state):
    choice = boss.invoke(state["messages"]).content
    return {"next": choice, "trace": [f"supervisor -> {choice}"]}
def worker(name, model):
    return lambda state: {"messages": [AIMessage(model.invoke(state["messages"]).content, name=name)], "trace": [name]}

g = StateGraph(Team)
g.add_node("supervisor", supervisor); g.add_node("docs", worker("docs", docs)); g.add_node("account", worker("account", account))
g.add_edge(START, "supervisor"); g.add_edge("docs", "supervisor"); g.add_edge("account", "supervisor")
g.add_conditional_edges("supervisor", lambda s: END if s["next"] == "FINISH" else s["next"], ["docs", "account", END])
team = g.compile()
print(team.invoke(question)["trace"])
print("model calls: supervisor", len(boss.seen), "+ workers", len(docs.seen) + len(account.seen))
''', "**2 extra model calls** for the same work. And the last message is the account worker's, not an answer to the whole question: writing that would be one more call.")
p.trace("A supervisor plus two specialists", "Who does the work?", "Count the frames in which `supervisor` is active. None of them adds a fact.", '''
for m in (boss, docs, account): m.seen.clear()
dump(team, record(team, question, "two specialists", {1: "A model call that only chooses a name.", 2: "The first fact.", 3: "The supervisor reads everything again, and chooses again.", 5: "One more call to say that the work is finished."}, hide=("trace",)))
''')
p.sol("solution.py", '''
# the third option: one agent, and the specialist is a prompt and a list of tools
SPECIALISTS = {"docs": ("You answer from the documentation.", [search_docs]), "account": ("You answer about accounts.", [check_account])}

def routed(router, worker, text):
    kind = router.invoke(f"docs or account? {text}").content
    prompt, tools = SPECIALISTS.get(kind, SPECIALISTS["docs"])
    create_agent(worker, tools, system_prompt=prompt).invoke({"messages": [HumanMessage(text)]})
    return worker.tools, len(router.seen) + len(worker.seen)

def single(text, script):
    m = FakeChatModel(script); create_agent(m, [search_docs, check_account]).invoke({"messages": [HumanMessage(text)]})
    return len(m.seen)

LOOK, DONE = ask(call("check_account", user="ann")), "2 orders."
tools, calls = routed(FakeChatModel(["account"]), FakeChatModel([LOOK, DONE]), "What is open?")
print("one kind of request:  single agent", single("What is open?", [LOOK, DONE]), "| router + prompt", calls, "| supervisor", 2 + 2)
print("tools the worker saw:", tools)
print("two kinds in one:     single agent", len(one.seen), "| supervisor + 2 workers", 5)

def needs_several_agents(permissions_differ, context_too_large, owners_differ):
    return permissions_differ or context_too_large or owners_differ
print("split?", needs_several_agents(False, False, False), needs_several_agents(True, False, False))
''', ["Supervisor turns choose, they do not work. That is one call per handoff, and one to finish.", "A router with a prompt per kind gives the same specialisation, and the worker sees only its own tools.", "*Specialists are better* is a reason for a prompt. Permissions, context size and ownership are reasons for agents."],
      body=["Measure three designs for the same task: a single agent, a router that picks a prompt and its tools, and a supervisor with workers. Then write down, as a function, when you would split an agent."],
      requirements=["Count the model calls of each design", "The routed worker sees only the tools of its kind", "Name the three reasons that justify several agents", "One reason that does not"], hint="`model.tools` shows which tools the last call offered.")
p.save()
