from mk import *
p = Patch("8.4")
p.code("Five keys, one schema", "Five keys, one schema (executed)", '''
from typing import TypedDict
from langgraph.graph import END, START, StateGraph

class Leaky(TypedDict):
    question: str
    answer: str
    _raw_api_response: str
    _retry_count: int
    _debug_timings: list[str]

def work(state):
    return {"answer": "42", "_raw_api_response": "{...8 KB of JSON...}", "_retry_count": 2, "_debug_timings": ["fetch: 12ms"]}

g = StateGraph(Leaky)
g.add_node("work", work); g.add_edge(START, "work"); g.add_edge("work", END)
for key, value in g.compile().invoke({"question": "what is it"}).items():
    print(f"{key:20} {value!r}")
''', "The underscore prefix is a Python convention the runtime does not read.")
p.code("Separate input, internal and output", "Separate input, internal and output (executed)", '''
class Question(TypedDict):
    question: str

class Answer(TypedDict):
    answer: str

class Internal(TypedDict):
    question: str
    answer: str
    raw: str
    retries: int

def fetch(state: Question) -> dict:                  # sees only the question
    print("  fetch sees", sorted(state))
    return {"raw": "{...}", "retries": 2}

def extract(state: Internal) -> dict:
    return {"answer": "42"}

g = StateGraph(Internal, input_schema=Question, output_schema=Answer)
g.add_node("fetch", fetch); g.add_node("extract", extract)
g.add_edge(START, "fetch"); g.add_edge("fetch", "extract"); g.add_edge("extract", END)
app = g.compile()
print(app.invoke({"question": "what is it"}))
print(app.invoke({"question": "what is it", "retries": 99}))
''', "The internal keys exist during the run and are filtered out of the result. The caller's `retries` is ignored.")
p.add("Separate input, internal and output", P("Look at `fetch`. Its parameter is annotated with `Question`, and LangGraph reads that annotation: the node **receives only those keys**. So a node can have its own small view of the state. You can also pass it as `add_node(..., input_schema=Question)`."))
p.prog("Look at `fetch`", "A private key between two nodes (executed)", '''
class Private(TypedDict):
    token: str                                       # in no public schema

def login(state: Question) -> Private:
    return {"token": "s3cret"}

def call_api(state: Private) -> dict:
    return {"answer": f"used a token of {len(state['token'])} characters"}

g = StateGraph(Internal, input_schema=Question, output_schema=Answer)
g.add_node("login", login); g.add_node("call_api", call_api)
g.add_edge(START, "login"); g.add_edge("login", "call_api")

from langgraph.checkpoint.memory import InMemorySaver
app2 = g.compile(checkpointer=InMemorySaver())
cfg = {"configurable": {"thread_id": "1"}}
print("result:    ", app2.invoke({"question": "q"}, cfg))
print("checkpoint:", app2.get_state(cfg).values)
saved = next(iter(app2.checkpointer.list(cfg))).checkpoint["channel_values"]
print("in storage:", "token" in saved)
''', "Hidden from the caller, and still written to the checkpoint storage. Private is not the same as secret: keep credentials out of the state.")
p.sol("solution.py", '''
# a contract test: the public surface may change only on purpose
def surface(app):
    return {"input": sorted(app.get_input_jsonschema()["properties"]), "output": sorted(app.get_output_jsonschema()["properties"])}

print(surface(app))
assert surface(app) == {"input": ["question"], "output": ["answer"]}

# and an entry point that rejects what the graph would silently ignore
from pydantic import BaseModel, ConfigDict, ValidationError
class Request(BaseModel):
    model_config = ConfigDict(extra="forbid")
    question: str

def ask(data: dict) -> dict:
    return app.invoke(Request(**data).model_dump())

print(ask({"question": "what is it"}))
try:
    ask({"question": "q", "retries": 99})
except ValidationError as e:
    print("rejected:", e.errors()[0]["loc"], e.errors()[0]["msg"])
''', ["`get_input_jsonschema()` and `get_output_jsonschema()` describe what callers see. A test on them turns an accidental change of the interface into a failing build.", "The input schema is a filter. If unknown keys should be an error, validate in front of the graph, as `ask` does.", "The output schema hides keys from the caller. It does not make the checkpoints smaller."],
      body=["Give a graph a public surface. (a) Write a contract test that fails when the input or output keys change. (b) Put a function in front of the graph that **rejects** unknown keys instead of ignoring them."],
      requirements=["The test reads the schemas from the compiled graph", "An internal key in the request gives a clear error", "Say what the output schema does not help with"], hint="A compiled graph can describe itself: `app.get_input_jsonschema()`.")
p.save()
