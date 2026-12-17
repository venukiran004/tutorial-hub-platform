from mk import *
p = Patch("12.3")
p.code("An agent that may hand off", "An agent that may hand off (executed)", '''
import operator
from typing import Annotated, Literal
from langchain.agents import create_agent
from langchain.tools import ToolRuntime, tool
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, MessagesState, StateGraph
from langgraph.types import Command
from fake import FakeChatModel, ask, call, show

class Swarm(MessagesState):
    hops: Annotated[int, operator.add]
    trace: Annotated[list[str], operator.add]

def agent(name, model, other, max_hops=None):
    def node(state) -> Command[Literal["billing", "tech", "__end__"]]:
        if max_hops is not None and state["hops"] >= max_hops:
            return Command(goto=END, update={"messages": [AIMessage("Escalating to a human.", name=name)], "trace": [f"{name}: {state['hops']} hops, escalating"]})
        reply = model.invoke(state["messages"]).content
        if reply.startswith("HANDOFF"):
            return Command(goto=other, update={"hops": 1, "trace": [f"{name} -> {other} ({reply.split(': ')[1]})"]})
        return Command(goto=END, update={"messages": [AIMessage(reply, name=name)], "trace": [f"{name} answered"]})
    return node

def build(billing, tech, max_hops=None):
    g = StateGraph(Swarm)
    g.add_node("billing", agent("billing", FakeChatModel(billing), "tech", max_hops))
    g.add_node("tech", agent("tech", FakeChatModel(tech), "billing", max_hops))
    g.add_edge(START, "billing")
    return g.compile()

q = {"messages": [HumanMessage("The API charged me twice")], "hops": 0}
out = build(["HANDOFF: an API problem"], ["It is a known bug, fixed today."]).invoke(q)
print(out["trace"], "hops:", out["hops"])
''', "The reason travelled with the destination — 8.8's case exactly.")
p.code("Each thinks the other", "Each thinks the other should handle it (executed)", '''
ping, pong = ["HANDOFF: an API problem"], ["HANDOFF: a question about money"]
try:
    build(ping, pong).invoke(q, {"recursion_limit": 8})
except Exception as e:
    print(type(e).__name__, "-", str(e).split(".")[0])
''', "The swarm's characteristic failure.")
p.code("A hop budget", "A hop budget in the shared state (executed)", '''
print(*build(ping, pong, max_hops=2).invoke(q)["trace"], sep="\\n")
''', "The budget is in the state, not in an agent.")
p.trace("An agent that may hand off", "A handoff, and a loop of handoffs", "Choose the situation and watch `hops`.", '''
a = build(["HANDOFF: an API problem"], ["It is a known bug, fixed today."], 2); b = build(ping, pong, 2)
dump(a, record(a, q, "one handoff", {1: "`Command` carries the next agent, the reason and the counter.", 2: "`tech` answers."}, hide=("trace",)),
     record(b, q, "nobody feels responsible", {2: "Neither agent is wrong about its own area.", 3: "The counter is in the shared state, so `billing` sees both hops and escalates."}, hide=("trace",)))
''')
p.code("The prebuilt swarm", "The prebuilt swarm (executed)", '''
from langgraph_swarm import create_handoff_tool, create_swarm

flights = create_agent(FakeChatModel([ask(call("transfer_to_hotels"))]), [create_handoff_tool(agent_name="hotels", description="For hotel bookings.")], name="flights")
hotels = create_agent(FakeChatModel(["Hotel booked.", "Breakfast is included."]), [create_handoff_tool(agent_name="flights", description="For flights.")], name="hotels")
app = create_swarm([flights, hotels], default_active_agent="flights").compile(checkpointer=InMemorySaver())
t = {"configurable": {"thread_id": "1"}}
for text in ("I need a hotel", "With breakfast?"):
    out = app.invoke({"messages": [HumanMessage(text)]}, t)
    print(f"{text!r:18} -> {out['messages'][-1].name}: {out['messages'][-1].content}  (active: {out['active_agent']})")
''', "The second message went straight to `hotels`: the swarm stores the active agent in the state, so it needs a checkpointer.")
p.prog("The prebuilt swarm", "The handoff tool, written by hand (executed)", '''
@tool
def to_hotels(reason: str, runtime: ToolRuntime) -> Command:
    """Hand the conversation to the hotels agent."""
    request = runtime.state["messages"][-1]                          # the AI message with this tool call
    return Command(goto="hotels", graph=Command.PARENT,              # a node of the graph around this agent
                   update={"messages": [request, ToolMessage(f"Transferred: {reason}", tool_call_id=runtime.tool_call_id)]})
print("the model sees only:", list(to_hotels.args))

flights = create_agent(FakeChatModel([ask(call("to_hotels", reason="wants a room"))]), [to_hotels], name="flights")
hotels = create_agent(FakeChatModel(["Hotel booked."]), [], name="hotels")
g = StateGraph(MessagesState)
g.add_node("flights", flights, destinations=("hotels",)); g.add_node("hotels", hotels); g.add_edge(START, "flights")
show(g.compile().invoke({"messages": [HumanMessage("I need a hotel")]})["messages"])
''', "Three things must be right. `runtime` is filled in by the library and hidden from the model. The **request and its answer** both go to the parent, or the history has a tool call without a result. And `graph=Command.PARENT`, because each agent is a graph of its own.")
p.sol("solution.py", '''
# a swarm that refuses to send a request back to an agent that has already declined it
class Safe(MessagesState):
    declined: Annotated[dict, operator.or_]                          # agent -> reason

AREAS = {"billing": {"invoice"}, "tech": {"api", "invoice-api"}, "sales": {"price"}}

def agent(name):
    def node(state) -> Command[Literal["billing", "tech", "sales", "human"]]:
        topic = state["messages"][0].content
        if topic in AREAS[name]:
            return Command(goto="__end__", update={"messages": [AIMessage(f"{name} answers {topic}", name=name)]})
        declined = {**state.get("declined", {}), name: f"{topic} is not my area"}
        left = [a for a in AREAS if a not in declined]
        return Command(goto=left[0] if left else "human", update={"declined": {name: declined[name]}})
    return node

g = StateGraph(Safe)
for a in AREAS: g.add_node(a, agent(a))
g.add_node("human", lambda s: {"messages": [AIMessage(f"Escalated. Declined by: {', '.join(s['declined'])}", name="human")]})
g.add_edge(START, "billing")
app = g.compile()
for topic in ("invoice", "invoice-api", "price", "weather"):
    print(f"{topic:12}", app.invoke({"messages": [HumanMessage(topic)]}, {"recursion_limit": 8})["messages"][-1].content)
''', ["The loop belongs to the pair, so the guard belongs to the state that both share.", "Remembering **who declined** is stronger than counting hops: no agent is asked twice, and the run ends after at most one visit each.", "The list of reasons goes to the person who gets the escalation.", "A swarm saves the coordination call. It has no central place for a permission check, which often decides against it."],
      body=["A hop counter ends a loop of handoffs, but only after wasted calls. Build a swarm of three agents that remembers who has declined a request, never asks an agent twice, and escalates with all the reasons."],
      requirements=["Every handoff stores a reason in the shared state", "No agent is visited twice", "A request that nobody takes reaches a person", "The escalation names the agents that declined"], hint="A dictionary with the reducer `operator.or_` merges the entries of all agents.")
p.save()
