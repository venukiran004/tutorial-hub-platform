from mk import *
p = Patch("10.7")
p.put("blocks/13/caption", "**\"Would a node ever want to change this?\"** — yes means state, no means context. The cost points the same way: **state is stored with every thread, and by some savers in every checkpoint (9.4), so a feature flag kept there is written again and again for no reason.** Secrets belong in neither; a per-request object ends up in logs and traces.")
p.put("blocks/13/nodes/3/label", "9.4: state is written to storage")
p.put("blocks/15/body/1/text", "The cost points the same way: state is stored with every thread (9.4). A feature flag kept there is written for no reason, and an old thread keeps the old value after you changed it.")
p.put("blocks/28/solution/notes/5/text", "**Context is what the caller sets and nodes only read; state is what nodes write** — and only state is persisted.")
p.put("takeaways/8", "**Only state is persisted**: a flag in the state is stored with every thread, and old threads keep the old value.")
p.put("interview/questions/1/answer/1/text", "There is a storage argument pointing the same way. State is persisted with every thread, so a feature flag kept there is written for no reason, and old threads keep the old value after it was changed.")
p.put("blocks/23/text", "A wrong name is refused, a wrong value only with Pydantic")
p.put("blocks/24/title", "What the schema checks depends on its type")
p.put("blocks/24/caption", "A **dataclass** refuses a name it does not know, because its constructor does, but it accepts any value. A **Pydantic model** checks the values, and ignores unknown names unless you set `extra=\"forbid\"`. A **TypedDict** checks nothing. So for context that comes from outside, use a Pydantic model with `extra=\"forbid\"`.")
p.put("blocks/24/nodes/0/label", "A misspelled context key")
p.put("blocks/24/nodes/1/label", "A dataclass refuses it")
p.put("blocks/28/requirements/7", "Check which context schemas reject an unknown key and a wrong value")
p.put("blocks/28/solution/notes/8/text", "**A dataclass rejects an unknown key, but no wrong value.** A Pydantic model with `extra='forbid'` rejects both.")
p.put("takeaways/13", "**A dataclass context rejects unknown names; a Pydantic context with `extra='forbid'` also rejects wrong values.**")
p.code("A node taking a RunnableConfig", "A node taking a RunnableConfig (executed)", '''
import operator, warnings
from dataclasses import dataclass
from typing import Annotated, Literal, TypedDict
from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import START, StateGraph
from langgraph.runtime import Runtime
from pydantic import BaseModel, ConfigDict

class S(TypedDict):
    out: Annotated[list[str], operator.add]

def one(node, schema=None, saver=None):
    return StateGraph(S, context_schema=schema).add_node("n", node).add_edge(START, "n").compile(checkpointer=saver)

def old_node(state, config: RunnableConfig):
    c = config["configurable"]
    return {"out": [f"model={c.get('model', 'default')}"]}

for c in ({}, {"model": "fast"}, {"modle": "careful"}):
    print(c, one(old_node).invoke({"out": []}, {"configurable": c})["out"])

with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always")
    StateGraph(S, config_schema=dict)
print(w[0].category.__name__)
''', "The third call misspells the key and gets the default, without a word. Declaring the keys with `config_schema=` is deprecated.")
p.code("A dataclass and runtime.context", "A dataclass and runtime.context (executed)", '''
@dataclass
class Ctx:
    model: str = "default"
    tone: str = "neutral"

def node(state, runtime: Runtime[Ctx]):
    c = runtime.context
    return {"out": [f"model={c.model} tone={c.tone}"]}

app = one(node, Ctx)
print(app.invoke({"out": []}, context={})["out"])
print(app.invoke({"out": []}, context={"model": "fast"})["out"])
print(app.invoke({"out": []}, context=Ctx(tone="brief"))["out"])
''', "`invoke(state, context={…})` — its own argument.")
p.code("Omitted, empty, and populated", "Omitted, empty, and populated (executed)", '''
def probe_node(state, runtime: Runtime[Ctx]):
    return {"out": [repr(runtime.context)]}
probe = one(probe_node, Ctx)
print("omitted:  ", probe.invoke({"out": []})["out"])
print("empty:    ", probe.invoke({"out": []}, context={})["out"])
print("populated:", probe.invoke({"out": []}, context={"model": "x"})["out"])
''', "Omitting it is **not** the same as passing an empty dict.")
p.code("So a node reading an attribute", "So a node reading an attribute (executed)", '''
chat, t = one(node, Ctx, InMemorySaver()), {"configurable": {"thread_id": "1"}}
print("turn 1:", chat.invoke({"out": []}, t, context={"model": "fast"})["out"])
try:
    chat.invoke({"out": []}, t)                              # turn 2 on the same thread, context forgotten
except AttributeError as e:
    print("turn 2:", e)
''', "Loud, not silent. The context is not part of the thread.")
p.code("An undeclared context key", "Wrong names and wrong values, three schemas (executed)", '''
class Loose(TypedDict, total=False):
    model: str

class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")
    model: Literal["fast", "careful"] = "fast"

def show(state, runtime: Runtime):
    return {"out": [str(runtime.context)]}

for schema in (Loose, Ctx, Strict):
    for context in ({"modle": "careful"}, {"model": "carefull"}):
        try:
            result = "accepted " + one(show, schema).invoke({"out": []}, context=context)["out"][0]
        except Exception as e:
            result = "REFUSED  " + type(e).__name__
        print(f"{schema.__name__:7} {context!s:22} {result}")
''', "Only the Pydantic model with `extra=\"forbid\"` finds both mistakes.")
p.sol("solution.py", '''
# a multi-tenant node: everything ambient comes from the runtime, and nothing has a silent default
from langgraph.store.memory import InMemoryStore

class Request(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)
    tenant: str                                               # required: no default
    user: str
    model: Literal["fast", "careful"] = "fast"

def reply(state, runtime: Runtime[Request]):
    c = runtime.context
    if c is None:
        raise ValueError("this graph needs a context: Request(tenant=..., user=...)")
    pref = runtime.store.get((c.tenant, c.user), "tone")
    return {"out": [f"{c.tenant}/{c.user} model={c.model} tone={pref.value['v'] if pref else 'neutral'}"]}

store = InMemoryStore()
store.put(("acme", "ann"), "tone", {"v": "brief"})
app = StateGraph(S, context_schema=Request).add_node("reply", reply).add_edge(START, "reply").compile(store=store)

for context in (Request(tenant="acme", user="ann", model="careful"), {"tenant": "other", "user": "ann"}, {"user": "ann"}, None):
    try:
        print(app.invoke({"out": []}, context=context)["out"][0])
    except ValueError as e:                                   # a pydantic ValidationError is a ValueError
        print("refused:", str(e).splitlines()[0])
''', ["The dict form with `.get()` returns the default for a misspelled key. The typed form raises.", "`runtime` also carries `store`, `stream_writer`, `previous` and `execution_info`.", "Same user name, other tenant: no preference, because the namespace contains both.", "Required fields have no default. A missing tenant must never become somebody's data."],
      body=["Write a node for a service with several customers. Tenant, user and model come in as **context**, preferences from the store. A missing tenant, an unknown key and an unknown model must be refused."],
      requirements=["A Pydantic context with `extra='forbid'`", "The store namespace contains tenant and user", "No context at all gives a clear error", "Say why the model name is context and not state"], hint="A field without a default is required. `runtime.context` is `None` if the caller passed nothing.")
p.save()
