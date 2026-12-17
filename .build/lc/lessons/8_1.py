from mk import *
p = Patch("8.1")
p.code("A loop in Python around the chain", "A loop in Python around the chain (executed)", '''
from langchain_core.runnables import RunnableLambda

draft = RunnableLambda(lambda s: {**s, "draft": s["draft"] + "."})
check = RunnableLambda(lambda s: {**s, "ok": len(s["draft"]) >= 3})
chain = draft | check

state, turns = {"draft": "", "ok": False}, 0
while not state["ok"] and turns < 10:
    state = chain.invoke(state)
    turns += 1
print(f"ran {turns} times, final: {state}")
''')
p.prog("Shape against data", "The same loop as a graph (executed)", '''
from typing import TypedDict
from langgraph.graph import END, START, StateGraph

class State(TypedDict):
    draft: str
    turns: int

def write(state: State) -> dict:
    return {"draft": state["draft"] + ".", "turns": state["turns"] + 1}

def good_enough(state: State) -> str:
    return "done" if len(state["draft"]) >= 3 or state["turns"] >= 10 else "again"

builder = StateGraph(State)
builder.add_node("write", write)
builder.add_edge(START, "write")
builder.add_conditional_edges("write", good_enough, {"again": "write", "done": END})
app = builder.compile()
print(app.invoke({"draft": "", "turns": 0}))
''', "The loop, its condition and its limit are now part of the object. One trace shows one run with three steps.")
p.trace("The same loop as a graph", "Step through the cycle", "Recorded from the graph above. The edge back to `write` is taken until the router returns `done`.", '''
dump(app, record(app, {"draft": "", "turns": 0}, "empty draft", {0: "The input is written into the state. No node has run yet.", 1: "`write` returns both keys. The router then reads the **new** state: one character, so *again*.", 2: "Two characters. Again.", 3: "Three characters: the router returns *done*, which the map translates to END."}),
     record(app, {"draft": "..", "turns": 0}, "two characters already", {0: "The same graph, another input.", 1: "One step is enough. The number of steps is decided by the state, not by the shape of the graph."}))
''')
p.code("And the two spellings", "Two spellings for the first and last edge (executed)", '''
from langgraph.graph import MessagesState        # one key, messages, with the add_messages reducer

new = StateGraph(MessagesState)
new.add_node("agent", lambda state: {"messages": [("ai", "hello")]})
new.add_edge(START, "agent")
new.add_edge("agent", END)

old = StateGraph(MessagesState)
old.add_node("agent", lambda state: {"messages": [("ai", "hello")]})
old.set_entry_point("agent")                     # the older spelling
old.set_finish_point("agent")
print(sorted(new.edges) == sorted(old.edges))
''', "`MessagesState` is the schema most agents start from.")
p.sol("solution.py", '''
from langchain_core.runnables import RunnableLambda

# 1. a cycle: the chain needs Python around it
chain = RunnableLambda(lambda s: {**s, "draft": s["draft"] + "."}) | RunnableLambda(lambda s: {**s, "ok": len(s["draft"]) >= 3})
s, turns = {"draft": "", "ok": False}, 0
while not s["ok"]:
    s, turns = chain.invoke(s), turns + 1
print("chain plus while:", turns, "separate runs")

# 2. the graph does it in one run, and the state says how often
steps = list(app.stream({"draft": "", "turns": 0}, stream_mode="updates"))
print("graph: 1 run,", len(steps), "steps, last update", steps[-1])

# 3. a pause: with a checkpointer the state is saved by the framework
from langgraph.checkpoint.memory import InMemorySaver
pausing = builder.compile(checkpointer=InMemorySaver(), interrupt_after=["write"])
cfg = {"configurable": {"thread_id": "1"}}
print("stopped with", pausing.invoke({"draft": "", "turns": 0}, cfg), "next:", pausing.get_state(cfg).next)
print("continued   ", pausing.invoke(None, cfg))
''')
p.save()
