from mk import *
p = Patch("4.2")
p.rec("The span tree for a nested chain", "Recorded on one machine. The program below builds the same tree.")
p.rec("Where the time went", "Recorded on one machine.")
p.prog("Where the time went", "The tracer, and the tree it finds (executed)", '''
import time
from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnableLambda
from fake import FakeChatModel

class Tracer(BaseCallbackHandler):
    """Every event has a run_id and a parent_run_id. That is all a tree needs."""
    def __init__(self): self.spans = {}
    def start(self, kind, name, run_id, parent): self.spans[run_id] = {"kind": kind, "name": name, "parent": parent, "t0": time.perf_counter(), "ms": None}
    def stop(self, run_id): self.spans[run_id]["ms"] = (time.perf_counter() - self.spans[run_id]["t0"]) * 1000
    def on_chain_start(self, s, i, *, run_id, parent_run_id=None, name=None, **kw): self.start("chain", name, run_id, parent_run_id)
    def on_chat_model_start(self, s, m, *, run_id, parent_run_id=None, name=None, **kw): self.start("llm", name or "model", run_id, parent_run_id)
    def on_chain_end(self, o, *, run_id, **kw): self.stop(run_id)
    def on_llm_end(self, r, *, run_id, **kw): self.stop(run_id)
    def children(self, rid): return [k for k, v in self.spans.items() if v["parent"] == rid]
    def self_time(self, rid): return self.spans[rid]["ms"] - sum(self.spans[c]["ms"] for c in self.children(rid))
    def show(self, rid=None, depth=0):
        for k in self.children(rid):
            s = self.spans[k]; print(f"{'  ' * depth}{s['kind']:5} {s['name']}"); self.show(k, depth + 1)

def slow(messages): time.sleep(.05); return " an answer "
inner = ChatPromptTemplate.from_template("{q}") | FakeChatModel([slow]) | StrOutputParser()
app = (RunnableLambda(lambda q: {"q": q.strip()}).with_config(run_name="prepare") | inner.with_config(run_name="answer")
       | RunnableLambda(str.strip).with_config(run_name="tidy")).with_config(run_name="request")
tracer = Tracer(); app.invoke(" why? ", config={"callbacks": [tracer]}); tracer.show()
total = next(s["ms"] for s in tracer.spans.values() if s["parent"] is None)
worst = max(tracer.spans, key=tracer.self_time)
print("largest self time:", tracer.spans[worst]["name"], "| more than 80% of the run:", tracer.self_time(worst) > .8 * total)
''', "The program does not count a depth. It uses `parent_run_id`, which also works when branches run in parallel.")
p.norun("What a hosted tracer adds", "What a hosted tracer adds over the handler above", '''
# tracing is two environment variables, and no code change:
#   LANGSMITH_TRACING=true
#   LANGSMITH_API_KEY=...
from langsmith import traceable
from langsmith.evaluation import evaluate

@traceable(name="retrieve")          # a non-LangChain function, in the tree
def retrieve(q): ...

evaluate(lambda inputs: app.invoke(inputs), data="support-questions-v3",
         evaluators=[correctness, has_citation], experiment_prefix="rerank-top5")
''', "The same span tree, queryable — and `experiment_prefix` is what makes two runs comparable. Not executed here, because it needs an account. Lesson 14.7 runs `evaluate` without one.")
p.norun("Exporting the same traces to OpenTelemetry", "The same spans in OpenTelemetry", '''
# pip install opentelemetry-sdk opentelemetry-exporter-otlp
from opentelemetry import trace
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter

provider = TracerProvider()
provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter(endpoint="http://collector:4317", insecure=True)))
trace.set_tracer_provider(provider)

tracer = trace.get_tracer(__name__)
with tracer.start_as_current_span("chat gpt-6-luna") as span:        # inside the span of the HTTP request
    answer = model.invoke(messages)
    span.set_attribute("gen_ai.request.model", "gpt-6-luna")
    span.set_attribute("gen_ai.usage.input_tokens", answer.usage_metadata["input_tokens"])
    span.set_attribute("gen_ai.usage.output_tokens", answer.usage_metadata["output_tokens"])
''', "**The reason to export to OpenTelemetry is that the model calls land in the same trace as the HTTP request and the database queries** — a slow answer becomes one waterfall. Use `BatchSpanProcessor`; the simple one adds its latency to every answer. Not executed here.")
p.sol("solution.py", '''
# a trace you can ask: store spans with tags and metadata, then find the slow tenant and the slow step
from collections import defaultdict
class Store(Tracer):
    def on_chain_start(self, s, i, *, run_id, metadata=None, tags=None, **kw):
        super().on_chain_start(s, i, run_id=run_id, **kw); self.spans[run_id] |= {"meta": metadata or {}, "tags": tags or []}
    def on_chat_model_start(self, s, m, *, run_id, metadata=None, tags=None, **kw):
        super().on_chat_model_start(s, m, run_id=run_id, **kw); self.spans[run_id] |= {"meta": metadata or {}, "tags": tags or []}

def build(retrieve_ms):
    def retrieve(q): time.sleep(retrieve_ms / 1000); return {"q": q}
    return RunnableLambda(retrieve).with_config(run_name="retrieve") | ChatPromptTemplate.from_template("{q}") | FakeChatModel([lambda m: (time.sleep(.01), "ok")[1]])
store = Store()
for i in range(12):
    tenant = "acme" if i % 4 == 0 else "globex"
    build(60 if tenant == "acme" else 2).invoke("x", config={"callbacks": [store], "metadata": {"tenant": tenant, "request_id": f"r{i}"}, "tags": ["prod"]})

by = defaultdict(float)
for rid, s in store.spans.items(): by[s["meta"]["tenant"], s["name"]] += store.self_time(rid)
for tenant in ("acme", "globex"): print(f"{tenant:7} spends most of its time in", max((k for k in by if k[0] == tenant), key=by.get)[1])
root = [s for s in store.spans.values() if s["parent"] is None]
print("slowest request:", max(root, key=lambda s: s["ms"])["meta"]["tenant"], "| metadata reaches the children:", all(s["meta"].get("request_id") for s in store.spans.values()))
''', ["Metadata from the config is passed to every child, so each span knows its tenant and its request.", "Self time points to the step. The total time of a parent does not.", "The answer differs between the two tenants. An average over both would hide it.", "Put the metadata in before the incident. Nobody can add it to old traces."],
      body=["Store the spans of twelve requests from two tenants, with tenant and request id as metadata. Find, with code, in which step each tenant spends its time."],
      requirements=["Tree from `parent_run_id`", "Self time, not total time", "Metadata on every span", "The question “is it one customer?” is answered by the store"], hint="`config={\"metadata\": {...}}` is passed to every callback of the run.")
p.save()
