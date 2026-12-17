from mk import *
p = Patch("10.3")
p.code("values — the full state", "values — the full state after each superstep (executed)", '''
import operator
from typing import Annotated, TypedDict
from langgraph.config import get_stream_writer
from langgraph.graph import START, StateGraph
from fake import FakeChatModel

class S(TypedDict, total=False):
    n: int
    trace: Annotated[list[str], operator.add]

g = StateGraph(S).add_sequence([("a", lambda s: {"n": s["n"] * 2, "trace": ["a"]}), ("b", lambda s: {"n": s["n"] * 10, "trace": ["b"]})])
app, start = g.add_edge(START, "a").compile(), {"n": 1, "trace": []}
for chunk in app.stream(start, stream_mode="values"):
    print(chunk)
''', "Three chunks for two nodes — the first is the **input** state.")
p.code("updates — what each node returned", "updates — what each node returned (executed)", '''
for chunk in app.stream(start, stream_mode="updates"):
    print(chunk)

typo = StateGraph(S).add_node("typo", lambda s: {"m": 5, "trace": ["typo"]}).add_edge(START, "typo").compile()
print("typo:", list(typo.stream(start, stream_mode="updates")))
''', "Keyed by node name. The second graph returns `m`, which is not in the schema: in the stream the key is simply absent.")
p.code("stream_mode=[", "Several modes: each chunk says which one it is (executed)", '''
for mode, chunk in app.stream(start, stream_mode=["values", "updates"]):
    print(mode, chunk)
print()
for part in app.stream(start, stream_mode=["updates"], version="v2"):     # the newer form: the same dict for every mode
    print(part)
''', "Each chunk is tagged with the mode that produced it. `version=\"v2\"` also adds `ns`, the subgraph a chunk comes from.")
p.code("A node that emits progress", "A node that emits progress (executed)", '''
def read_document(name):                                 # an ordinary function, deep inside the node
    get_stream_writer()({"progress": f"reading {name}"})

def slow(state):
    for name in ("a.pdf", "b.pdf", "c.pdf"):
        read_document(name)
    return {"trace": ["slow"]}

working = StateGraph(S).add_node("slow", slow).add_edge(START, "slow").compile()
for chunk in working.stream(start, stream_mode=["custom", "updates"]):
    print(chunk)
''', "Three updates from one node, before it returned.")
p.prog("A node that emits progress", "messages — the tokens of a model (executed)", '''
model = FakeChatModel(["Refunds take 30 days.", "internal note"])

def answer(state):
    model.invoke("question")                             # plain invoke: the runtime streams it anyway
    return {"trace": ["answer"]}
def note(state):
    model.invoke("summarise for the log")
    return {"trace": ["note"]}

g = StateGraph(S).add_sequence([("answer", answer), ("note", note)]).add_edge(START, "answer")
chat = g.compile()
for token, meta in chat.stream(start, stream_mode="messages"):
    print(f"{meta['langgraph_node']:7} {token.content!r}")
''', "Every model call in the graph appears here, also the internal note. A chat UI must filter by `langgraph_node` (or by tags), or the user reads things that were not meant for them.")
p.code("The writer, as a node argument", "The writer from the runtime (executed)", '''
from langgraph.runtime import Runtime

def node(state, runtime: Runtime):
    runtime.stream_writer({"progress": "halfway"})
    return {}
print(list(StateGraph(S).add_node("n", node).add_edge(START, "n").compile().stream(start, stream_mode="custom")))
''', "The same channel as `get_stream_writer()`, reached through the typed `runtime` argument (10.7).")
p.sol("solution.py", '''
# one stream for a chat page: tokens of the answer, progress, and finished steps, as server-sent events
import json

def events(app, inputs, visible=("answer",)):
    for part in app.stream(inputs, stream_mode=["messages", "custom", "updates"], version="v2"):
        kind, data = part["type"], part["data"]
        if kind == "messages":
            token, meta = data
            if meta["langgraph_node"] in visible and token.content:
                yield "token", token.content
        elif kind == "custom":
            yield "progress", data["progress"]
        else:
            yield "step", list(data)[0]

def sse(event, data):                                     # the text format that browsers read with EventSource
    return f"event: {event}\\ndata: {json.dumps(data)}\\n\\n"

model = FakeChatModel(["It takes 30 days.", "secret internal note"])
g = StateGraph(S).add_sequence([("search", slow), ("answer", answer), ("note", note)]).add_edge(START, "search")
page = list(events(g.compile(), start))
for e in page:
    print(e)
print(sse(*page[0]), end="")
assert "secret" not in "".join(d for k, d in page if k == "token")
''', ["`values` shows the progress of the state, `updates` who wrote what, `messages` tokens, `custom` your own events, and `debug` everything.", "One call delivers all of them. A second run for a second mode would repeat every side effect.", "The filter by node keeps internal model calls away from the user."],
      body=["Build the event stream for a chat page from **one** graph run: progress messages, the tokens of the answer, and the finished steps. An internal model call in the same graph must not reach the page."],
      requirements=["One call to `stream` with several modes", "Progress comes from inside a slow node", "Only tokens of the node `answer` are sent", "Events are formatted as server-sent events"], hint="With `version='v2'` every part is a dict with `type` and `data`. For messages, `data` is a pair of token and metadata.")
p.save()
