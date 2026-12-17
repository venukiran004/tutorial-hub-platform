from mk import *
p = Patch("14.1")
p.code("What each one actually does", "What each one actually does (executed)", '''
import operator
from typing import Annotated, TypedDict
from langchain_core.messages import AIMessage
from langchain_core.tools import tool
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode
from fake import FakeChatModel, ask, call

def probe(surface, f):
    try: print(f"{surface:24} silent  {f()}")
    except Exception as e: print(f"{surface:24} RAISES  {type(e).__name__}: {str(e).splitlines()[0][:50]}")

class S(TypedDict, total=False):
    known: str
    done: Annotated[list[str], operator.add]

@tool
def lookup(order_id: str) -> str:
    """Look up an order."""
    raise ValueError("order service unavailable")

def tool_run(**args):                                         # one ToolNode in a small graph
    g = StateGraph(MessagesState).add_node("tools", ToolNode([lookup])).add_edge(START, "tools").compile()
    m = g.invoke({"messages": [ask(call("lookup", **args))]})["messages"][-1]
    return f"ToolMessage with status={m.status!r}"

def extra_key():
    g = StateGraph(S).add_node("n", lambda s: {"known": "x", "unknown": "lost"}).add_edge(START, "n").compile()
    return f"returned keys: {list(g.invoke({'known': ''}))}"

def looping():
    g = StateGraph(S).add_node("a", lambda s: {"done": ["a"]}).add_edge(START, "a")
    return g.add_conditional_edges("a", lambda s: "a", ["a", END]).compile().invoke({"done": []}, {"recursion_limit": 5})

def crash(s): raise ConnectionError("connection reset")
saver, cfg = InMemorySaver(), {"configurable": {"thread_id": "1"}}
two = StateGraph(S).add_sequence([("a", lambda s: {"done": ["a"]}), ("b", crash)]).add_edge(START, "a").compile(checkpointer=saver)

probe("the model call", lambda: FakeChatModel([RuntimeError("503 overloaded")]).invoke("hi"))
probe("a tool raising", lambda: tool_run(order_id="ORD-1"))
probe("a tool called wrongly", lambda: tool_run(wrong_arg="x"))
probe("an undeclared state key", extra_key)
probe("the graph looping", looping)
probe("a node failing", lambda: two.invoke({"done": []}, cfg))
print("what the checkpoint still knows: done =", two.get_state(cfg).values["done"], "next =", two.get_state(cfg).next)
''', "The tool row **splits in two**, which is the finding.")
p.code("LangGraph's default, read", "The message the model gets, and what True changes (executed)", '''
def message(handle, **args):
    kw = {} if handle is None else {"handle_tool_errors": handle}
    g = StateGraph(MessagesState).add_node("tools", ToolNode([lookup], **kw)).add_edge(START, "tools").compile()
    return g.invoke({"messages": [ask(call("lookup", **args))]})["messages"][-1].content

print("wrong arguments:", message(None, wrong_arg="x"))
print("outage, True   :", message(True, order_id="ORD-1"))
print("outage, handler:", message(lambda e: "The order system is down. Do not call it again. Tell the user.", order_id="ORD-1"))
''', "With `True` an outage ends with *please fix your mistakes*, although the model made none. A handler can say what is really true.")
p.sol("solution.py", '''
# a detector for each silent surface; every check is a function that returns the problem or None
import json
ALLOWED = set(S.__annotations__)
def undeclared(update):
    extra = set(update) - ALLOWED
    return f"undeclared keys {sorted(extra)}" if extra else None
def irrelevant(scores, minimum=.3):
    return f"best score {max(scores):.2f} is below {minimum}" if max(scores) < minimum else None
def lost_facts(before, after, facts):
    lost = [f for f in facts if f in before and f not in after]
    return f"context lost {lost}" if lost else None
def repeated(calls):
    keys = [json.dumps(c, sort_keys=True) for c in calls]
    return f"{len(keys) - len(set(keys))} repeated tool calls" if len(keys) != len(set(keys)) else None
def over_budget(cost, limit):
    return f"cost {cost:.2f} of {limit:.2f}" if cost > limit else None

checks = {"state boundary": undeclared({"known": "x", "unkown": "typo"}),
          "retrieval":      irrelevant([.12, .11, .09]),
          "context":        lost_facts("refund ORD-4471", "the customer asks for a refund", ["ORD-4471"]),
          "sub-agent":      repeated([{"q": "refund"}, {"q": "refund"}, {"q": "policy"}]),
          "cost":           over_budget(.31, .05)}
for surface, problem in checks.items(): print(f"{surface:15} {problem or 'ok'}")

def strict(node):                                             # the first detector as a wrapper around any node
    def wrapped(s):
        update = node(s)
        if problem := undeclared(update): raise KeyError(problem)
        return update
    return wrapped
try: StateGraph(S).add_node("n", strict(lambda s: {"unkown": "x"})).add_edge(START, "n").compile().invoke({"known": ""})
except KeyError as e: print("now it raises:", e)
''', ["Every silent surface gets a check that returns a sentence. That sentence can go to a log, an alert or a test.", "`strict` turns a silent loss into an exception. Use it in development and in tests.", "The limits are examples. Measure the score limit on your own documents.", "A check that was never written does not fail. So keep the list of checks next to the list of surfaces."],
      body=["Write one detector for each silent surface: undeclared state keys, irrelevant retrieval, lost facts, repeated calls and cost. Then turn the first one into a wrapper that makes the failure loud."],
      requirements=["Each detector returns the problem or `None`", "Five surfaces are covered", "The wrapper works for any node", "Show that a misspelled key now raises"], hint="The declared keys are in `S.__annotations__`.")
p.save()
