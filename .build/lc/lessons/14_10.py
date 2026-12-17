from mk import *
p = Patch("14.10")
p.sol("solution.py", '''
# the part of the checklist that a program can check: every item is a function that looks at the real graph
import operator
from typing import Annotated, TypedDict
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import START, StateGraph
from langgraph.types import RetryPolicy, default_retry_on

class S(TypedDict, total=False):
    question: str
    errors: Annotated[list[str], operator.add]
    sent_key: str                                            # an idempotency key in the state: a mistake (14.3)
    answer: str

TOOLS = {"get_order": {"effect": False}, "refund": {"effect": True, "approval": True}, "send_email": {"effect": True, "approval": False}}
LIMITS = {"recursion_limit": 25, "max_model_calls": None}

g = StateGraph(S)
g.add_node("search", lambda s: {}, retry_policy=RetryPolicy(retry_on=ConnectionError))
g.add_node("answer", lambda s: {"answer": "x"}, retry_policy=RetryPolicy())
g.add_edge(START, "search"); g.add_edge("search", "answer")
app = g.compile(checkpointer=InMemorySaver())

def as_list(p): return [p] if isinstance(p, RetryPolicy) else list(p or [])

CHECKS = {
    "retry predicate is written":     lambda: [n for n, node in app.builder.nodes.items() if any(r.retry_on is default_retry_on for r in as_list(node.retry_policy))],
    "no idempotency key in state":    lambda: [k for k in S.__annotations__ if k.endswith("_key")],
    "effects need approval":          lambda: [t for t, x in TOOLS.items() if x["effect"] and not x.get("approval")],
    "there is a call budget":         lambda: [] if LIMITS["max_model_calls"] else ["max_model_calls"],
    "runs can be resumed":            lambda: [] if app.checkpointer else ["no checkpointer"],
    "failures are values":            lambda: [] if "errors" in S.__annotations__ else ["no errors key"]}

open_items = {}
for name, check in CHECKS.items():
    bad = check(); open_items[name] = bad
    print(f"[{'x' if not bad else ' '}] {name:29} {', '.join(bad)}")
print(sum(map(bool, open_items.values())), "open. For a person to check: fact survival, evaluation set, owner of the dead letter queue, traces.")
''', ["Six items of the list can be read from the program. These belong in CI, because they can break with any change.", "Each check returns the **names** of the offenders. *Failed* alone helps nobody.", "The last line lists what a program cannot decide. These items need a date and a name.", "The checks read the compiled graph, not a document about it."],
      body=["Turn the checklist into a program. Find the items that can be checked on the compiled graph, the state schema and the tool list, and print each one with the names of the offenders. List the rest as work for a person."],
      requirements=["At least five checks that read the real graph", "Each check names the offenders", "One check for tools with effects", "A list of items that stay with a person"], hint="`app.builder.nodes[name].retry_policy` and `State.__annotations__` contain most of it.")
p.save()
