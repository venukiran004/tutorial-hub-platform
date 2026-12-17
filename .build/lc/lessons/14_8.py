from mk import *
p = Patch("14.8")
p.code("9 spans from two model calls", "The spans of one run (executed)", '''
import json, time
from collections import Counter
from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.messages import HumanMessage
from langchain_core.tools import tool
from langgraph.graph import END, START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode
from fake import FakeChatModel, ask, call

@tool
def get_order(order_id: str) -> str:
    """Look up an order."""
    return "shipped"

class Spans(BaseCallbackHandler):
    def __init__(self): self.spans, self.open = [], {}
    def _start(self, kind, name, run_id, parent_run_id, metadata=None, **extra):
        self.open[run_id] = time.perf_counter()
        self.spans.append({"id": run_id, "parent": parent_run_id, "kind": kind, "name": name, "meta": metadata or {}, **extra})
    def on_chain_start(self, serialized, inputs, *, run_id, parent_run_id=None, metadata=None, name=None, **kw): self._start("chain", name, run_id, parent_run_id, metadata)
    def on_chat_model_start(self, serialized, messages, *, run_id, parent_run_id=None, metadata=None, name=None, **kw): self._start("llm", name, run_id, parent_run_id, metadata, prompt=messages[0])
    def on_tool_start(self, serialized, input_str, *, run_id, parent_run_id=None, metadata=None, name=None, inputs=None, **kw): self._start("tool", name or serialized["name"], run_id, parent_run_id, metadata, args=inputs)
    def on_llm_end(self, response, *, run_id, **kw):
        next(s for s in self.spans if s["id"] == run_id)["usage"] = response.generations[0][0].message.usage_metadata
    def tree(self, parent=None, depth=0):
        for s in self.spans:
            if s["parent"] == parent: yield "  " * depth + f"{s['kind']:5} {s['name'] or 'model'}"; yield from self.tree(s["id"], depth + 1)

def build(script):
    model = FakeChatModel(script)
    g = StateGraph(MessagesState)
    g.add_node("agent", lambda s: {"messages": [model.invoke(s["messages"])]}); g.add_node("tools", ToolNode([get_order]))
    g.add_edge(START, "agent"); g.add_edge("tools", "agent")
    def route(s): return "tools" if s["messages"][-1].tool_calls else END
    g.add_conditional_edges("agent", route, ["tools", END]); return g.compile()

spans = Spans()
build([ask(call("get_order", order_id="1")), "It is on its way."]).invoke({"messages": [HumanMessage("Where is order 1?")]}, {"callbacks": [spans], "configurable": {"thread_id": "t-7"}, "metadata": {"release": "2026-12"}})
print(*spans.tree(), sep="\\n")
print("by kind:", Counter(s["kind"] for s in spans.spans).most_common())
''', "The tree comes from `run_id` and `parent_run_id`.")
p.prog("So the most important attribute", "The attributes that LangGraph adds (executed)", '''
llm = [s for s in spans.spans if s["kind"] == "llm"]
for s in llm:
    m = s["meta"]
    print({k: m.get(k) for k in ("thread_id", "langgraph_node", "langgraph_step", "release")}, "| tokens:", s["usage"]["input_tokens"], "in,", s["usage"]["output_tokens"], "out")
print("tool arguments:", [s["args"] for s in spans.spans if s["kind"] == "tool"])
''', "Thread, node and step are in the metadata of every span, and your own `metadata` is passed down. The **attempt number** is not among them. A node reads it from `runtime.execution_info.node_attempt`.")
p.prog("The attributes that LangGraph adds", "The attempt number from inside a node (executed)", '''
from langgraph.runtime import Runtime
from langgraph.types import RetryPolicy
log = []
def flaky(s, runtime: Runtime):
    info = runtime.execution_info
    log.append({"node": "flaky", "attempt": info.node_attempt, "thread": info.thread_id})
    if info.node_attempt < 3: raise ConnectionError("503")
    return {}
StateGraph(MessagesState).add_node("flaky", flaky, retry_policy=RetryPolicy(max_attempts=3, initial_interval=.01, retry_on=ConnectionError)).add_edge(START, "flaky").compile().invoke({"messages": []}, {"configurable": {"thread_id": "t-8"}})
for line in log: print(json.dumps(line))
''', "One successful run, three lines. Without `attempt` they look like a loop.")
p.code("A trajectory from a run that", "A trajectory from a run that SUCCEEDED (executed)", '''
pair = [("get_order", "1"), ("get_policy", "refund")]
def repeats(calls): return len(calls) - len(set(calls))
for name, calls in (("healthy", pair), ("looping", pair * 3)):
    print(f"{name}: {len(calls)} calls, {len(set(calls))} distinct, {repeats(calls)} repeats, ratio {len(set(calls)) / len(calls):.2f}")
''', "This run finished, answered, and never hit the recursion limit.")
p.norun(None, "Send the same spans to LangSmith", '''
# .env (the key belongs into a secret store, not into the repository)
LANGSMITH_TRACING=true
LANGSMITH_API_KEY=...
LANGSMITH_PROJECT=support-agent-prod
LANGSMITH_TRACING_SAMPLING_RATE=0.1      # 10% of the runs
LANGSMITH_HIDE_INPUTS=true               # do not upload what users typed
LANGSMITH_HIDE_OUTPUTS=true
''', "No code changes: LangChain and LangGraph report by themselves when tracing is on. For your own functions use the decorator `@traceable`. Not executed here, because it needs an account.", lang="bash", after="So: count distinct")
p.sol("solution.py", '''
# one log line per run that can answer "what happened at 14:30?", without the users' words
import hashlib

def summary(spans, question, answer):
    llm = [s for s in spans.spans if s["kind"] == "llm"]; tools = [s for s in spans.spans if s["kind"] == "tool"]
    keys = [(t["name"], json.dumps(t["args"], sort_keys=True)) for t in tools]
    prompt = "".join(m.content for m in llm[-1]["prompt"])
    return {"thread": llm[0]["meta"]["thread_id"], "release": llm[0]["meta"]["release"], "turns": len(llm),
            "tokens_in": sum(s["usage"]["input_tokens"] for s in llm), "tokens_out": sum(s["usage"]["output_tokens"] for s in llm),
            "tools": [f"{n} {a}" for n, a in keys], "repeats": len(keys) - len(set(keys)),
            "prompt_hash": hashlib.sha256(prompt.encode()).hexdigest()[:12], "question_chars": len(question), "answered": bool(answer)}

def run(script, question, thread):
    spans = Spans()
    out = build(script).invoke({"messages": [HumanMessage(question)]}, {"callbacks": [spans], "configurable": {"thread_id": thread}, "metadata": {"release": "2026-12"}})
    return summary(spans, question, out["messages"][-1].content)

lines = [run([ask(call("get_order", order_id="1")), "On its way."], "Where is order 1? My number is 555-0134", "t-1"),
         run([*[ask(call("get_order", order_id="2")) for _ in range(4)], "On its way."], "Where is order 2?", "t-2")]
for l in lines: print(json.dumps(l))
print("alert:", [l["thread"] for l in lines if l["repeats"] >= 2])
assert "555-0134" not in json.dumps(lines)
''', ["One line per run is enough to find the run. Details come from the trace with the same thread id.", "The hash shows whether two prompts were equal, without storing them. Store the full text for failures and for a sample.", "The second run answered correctly and still raises an alert.", "Tool arguments can contain personal data too. Filter them with the same care as the prompt."],
      body=["Write one structured log line per run: thread, release, turns, tokens, tools with arguments, repeats and a hash of the prompt. The user's own words must not appear. Raise an alert for a run that repeats its calls."],
      requirements=["All values come from the spans", "Repeats are counted by tool **and** arguments", "No text from the user in the log", "An alert for a run that succeeded but looped"], hint="Collect the spans with a callback handler, then reduce them once at the end of the run.")
p.save()
