from mk import *
p = Patch("12.4")
p.code("Two levels", "Two levels (executed)", '''
import operator
from typing import Annotated
from langchain_core.messages import AIMessage, HumanMessage
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, MessagesState, StateGraph
from fake import FakeChatModel

class Level(MessagesState):
    next: str
    trace: list[str]                                         # no reducer: each level would otherwise double the entries (10.1)

def level(name, boss, members):
    """A supervisor with members. A member is a node function or a compiled graph."""
    def supervisor(s):
        choice = boss.invoke(s["messages"]).content
        return {"next": choice, "trace": [*s.get("trace", []), f"{name} -> {choice}"]}
    g = StateGraph(Level)
    g.add_node(name, supervisor); g.add_edge(START, name)
    for m, node in members.items():
        g.add_node(m, node); g.add_edge(m, name)
    g.add_conditional_edges(name, lambda s: END if s["next"] == "FINISH" else s["next"], [*members, END])
    return g

def searcher(s):
    return {"messages": [AIMessage("found 3 sources", name="searcher")], "trace": [*s["trace"], "searcher"]}

team_boss, top_boss = FakeChatModel(["searcher", "FINISH"]), FakeChatModel(["research", "FINISH"])
research = level("team_sup", team_boss, {"searcher": searcher}).compile()             # a team is a compiled graph
app = level("top", top_boss, {"research": research}).compile(checkpointer=InMemorySaver())

t = {"configurable": {"thread_id": "1"}}
out = app.invoke({"messages": [HumanMessage("research refunds")]}, t)
print(*out["trace"], sep="\\n")
print("coordination calls: top", len(top_boss.seen), "+ team", len(team_boss.seen), "for 1 unit of work")
''', "**Two** supervisors, and each one is asked before and after the work.")
p.code("The team's messages merged upward", "The team's messages merged upward (executed)", '''
for m in out["messages"]: print(f"{m.name or '-':10} {m.content}")
''', "Both schemas declare `messages`, so the team's output reached the parent.")
p.code("The top-level checkpoints", "The top-level checkpoints, and the way inside (executed)", '''
for c in app.get_state_history(t):
    print(f"step={c.metadata['step']:>2} next={str(c.next):14} trace={c.values.get('trace', [])}")
print()
team_boss, top_boss = FakeChatModel(["searcher", "FINISH"]), FakeChatModel(["research", "FINISH"])
app = level("top", top_boss, {"research": level("team_sup", team_boss, {"searcher": searcher}).compile()}).compile()
for ns, update in app.stream({"messages": [HumanMessage("again")]}, stream_mode="updates", subgraphs=True):
    print("/".join(x.split(":")[0] for x in ns) or "(top)", "->", list(update)[0])
''', "The team's internal turns arrived together, in one superstep. `subgraphs=True` shows them, with the path of each.")
p.code("Which compounds", "Which compounds (executed)", '''
def nest(depth):
    """depth supervisors above one worker; returns the number of coordination calls."""
    node, bosses = searcher, []
    for d in range(depth):
        boss = FakeChatModel([f"m{d}", "FINISH"]); bosses.append(boss)
        node = level(f"sup{d}", boss, {f"m{d}": node}).compile()
    node.invoke({"messages": [HumanMessage("x")], "trace": []})
    return sum(len(b.seen) for b in bosses)
for depth in (1, 2, 3): print(depth, "level(s):", nest(depth), "coordination calls")
''', "On a task that needs one worker turn.")
p.sol("solution.py", '''
# a team behind an explicit interface: the parent gives a task and gets a result, nothing else
class TeamState(MessagesState):
    candidates: list[str]                                    # working notes: the parent has a key with the same name

class Top(MessagesState):
    candidates: list[str]                                    # here: people who applied for a job
    decisions: Annotated[list[str], operator.add]

def noisy(s):
    return {"messages": [AIMessage("3 sources", name="searcher")], "candidates": ["draft-1", "draft-2"]}

team = StateGraph(TeamState).add_node("search", noisy).add_edge(START, "search").compile()

def call_team(s):
    result = team.invoke({"messages": [s["messages"][0]]})
    return {"messages": [AIMessage(result["messages"][-1].content, name="research")],
            "decisions": [f"research: {len(result['messages'])} inner messages, returned 1"]}

start = {"messages": [HumanMessage("research")], "candidates": ["Ann", "Bob"]}
for title, node in (("as a node", team), ("behind a function", call_team)):
    out = StateGraph(Top).add_node("research", node).add_edge(START, "research").compile().invoke(start)
    print(f"{title:18} candidates={out['candidates']} decisions={out.get('decisions', [])}")
''', ["As a node the team overwrites the parent's `candidates`, only because the names are equal.", "The function decides what comes back, and records what happened inside. That makes the level less opaque.", "Each level costs coordination calls, one more border and one more hidden trace. Use one level of teams, and only for real differences in permission, owner or context."],
      body=["Put a team into a parent graph that happens to have a key with the same name. Show the damage, then hide the team behind a function that passes a task in, a result out, and a line for the log."],
      requirements=["Show a key that is overwritten by accident", "The explicit version leaves the parent's key alone", "The parent records how much happened inside", "Count the coordination calls for one, two and three levels"], hint="State crosses the border by key name. A function in between decides which keys cross.")
p.save()
