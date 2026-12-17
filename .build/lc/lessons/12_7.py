from mk import *
p = Patch("12.7")
p.code("What B saw", "What B saw (executed)", '''
import json, operator
from typing import Annotated, TypedDict
from langchain_core.messages import AIMessage, HumanMessage, messages_from_dict, messages_to_dict
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.types import Send
from fake import FakeChatModel

a_model, b_model = FakeChatModel(["found 3 sources"]), FakeChatModel(["summarised"])
def node(name, model):
    return lambda s: {"messages": [AIMessage(model.invoke(s["messages"]).content, name=name)]}
g = StateGraph(MessagesState).add_sequence([("a", node("a", a_model)), ("b", node("b", b_model))]).add_edge(START, "a")
out = g.compile().invoke({"messages": [HumanMessage("task")]})
print("b received:", [(m.name or m.type, m.content) for m in b_model.seen[0]])
''', "B received the human's message **and** A's output.")
p.code("What the worker received", "What the worker received (executed)", '''
class S(TypedDict, total=False):
    secret: str
    seen: Annotated[list[str], operator.add]
g = StateGraph(S).add_node("worker", lambda t: {"seen": [str(sorted(t))]})
g.add_conditional_edges(START, lambda s: [Send("worker", {"piece": "p1"})], ["worker"])
print(g.compile().invoke({"secret": "x"})["seen"])
''', "**Not** `secret`, which was in the parent state.")
p.code("With and without the name field", "With and without the name field (executed)", '''
for m in out["messages"]: print(f"name={m.name!s:5} {m.type:6} {m.content}")
def for_model(messages):                                      # not every provider forwards the name, so write it into the text
    return [m.model_copy(update={"content": f"[{m.name}] {m.content}"}) if m.type == "ai" and m.name else m for m in messages]
print([m.content for m in for_model(out["messages"])])
''', "Without `name`, those two AI messages are indistinguishable. The name is for your logs; to be sure that the **model** sees it, put it into the text.")
p.prog("With and without the name field", "A task payload that crosses the wire (executed)", '''
from pydantic import BaseModel, ConfigDict, ValidationError

class Task(BaseModel):
    model_config = ConfigDict(extra="forbid")
    conversation_id: str                                      # the way back to the full history
    goal: str
    quotes: list[str] = []                                    # the user's own words, not a summary
    reason: str                                               # why this agent was chosen

wire = Task(conversation_id="c-17", goal="check for a duplicate charge", quotes=["I was charged twice"], reason="billing question").model_dump_json()
print(wire)
print("read back:", Task.model_validate_json(wire).goal)
try:
    Task.model_validate_json('{"goal": "x"}')
except ValidationError as e:
    print("refused, missing:", [x["loc"][0] for x in e.errors()])

history = json.dumps(messages_to_dict(out["messages"]))       # messages can travel as well
print("whole history:", len(history), "characters, against", len(wire), "| restored:", len(messages_from_dict(json.loads(history))), "messages")
''', "A schema at the border: a missing field is an error on the receiving side and not a strange answer later.")
p.sol("solution.py", '''
# the same handoff through four channels: what arrives, what it costs, what is lost
HISTORY = [HumanMessage("I was charged twice on 3 May, card ending 4711"), AIMessage("Let me look.", name="front"), AIMessage("internal: customer looks annoyed", name="front")]

def shared(h):   return h
def filtered(h): return [m for m in h if not m.content.startswith("internal")]
def payload(h):  return [HumanMessage(json.dumps({"goal": "check for a duplicate charge", "conversation_id": "c-17"}))]
def quoted(h):   return [HumanMessage(json.dumps({"goal": "check for a duplicate charge", "quotes": [h[0].content], "conversation_id": "c-17"}))]

print(f"{'channel':9} characters  date known  internal note leaked")
for f in (shared, filtered, payload, quoted):
    text = " ".join(m.content for m in f(HISTORY))
    print(f"{f.__name__:9} {len(text):10}  {str('3 May' in text):10}  {'annoyed' in text}")

store = {"c-17": HISTORY}                                     # what the conversation id is good for
def fetch(conversation_id, pattern): return [m.content for m in store[conversation_id] if pattern in m.content]
print("fetched on demand:", fetch("c-17", "May"))
''', ["Shared state gives everything, also what should not leave the front desk.", "A short payload loses the date. Nobody decided that; it was simply not mentioned.", "Quoting the user's words keeps the facts at a small price, and the id makes the rest available.", "Inside one graph, start with shared state. Between services, use a schema."],
      body=["Send the same handoff through four channels: the shared list, a filtered list, a short payload, and a payload with quotes. For each one, find out what the receiver knows, what it should not know, and how long it is."],
      requirements=["Compare four channels in one table", "One fact that a short payload loses", "One internal note that must not be passed on", "The conversation id lets the receiver fetch more"], hint="Search the text that arrives for the fact and for the note.")
p.save()
