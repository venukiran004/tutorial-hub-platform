EC.receiveLesson({
  id: "4.2",
  lede: "A run is a **tree, not a list**, and the tree is what makes a slow run diagnosable. Built from callback events, the span tree for a nested chain shows the model call as the deepest row and the slowest — **51.5 ms of a 59.9 ms run, 86%** — with everything above it mostly bookkeeping. That is the usual shape, and it is why a flat log of “chain started” lines tells you nothing. The number that identifies where to optimise is **self time**: a span's own time minus its children. Total time on a parent only tells you it contains a slow child.",
  objectives: [
    "Build a span tree from callback events",
    "Distinguish total time from self time and say which one is actionable",
    "Read a trace to find the step that is actually slow",
    "Attach run names, tags and metadata before you need them",
    "Explain why trace attributes cannot be added retrospectively"
  ],
  prerequisites: ["4.1", "2.9"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "tree",
      text: "A run is a tree",
      sub: "Built from the nesting a flat log throws away"
    },
    {
      kind: "timeline",
      title: "A run is a tree, and the tree is what makes it diagnosable",
      caption: "Built from callback events: the model call is the deepest row **and** the slowest — 51.5 ms of a 59.9 ms run, **86%** — with everything above it mostly waiting on it. A flat list of timings cannot show you that the parent's cost *is* the child's.",
      span: 62,
      tick: 10,
      unit: "milliseconds",
      lanes: [
        { label: "the whole run", bars: [[0, 59.9, "59.9 ms total", "accent"]] },
        { label: "inner chain", bars: [[1.5, 56, "54.5 ms — waiting", "teal"]] },
        { label: "the model call", bars: [[3, 54.5, "51.5 ms — 86%", "crit"]] },
        { label: "the parser", bars: [[56, 59, "", "good"]] }
      ],
      t: "diagram",
      id: "dg-4_2-01-0"
    },
    {
      t: "code",
      lang: "text",
      title: "The span tree for a nested chain (recorded earlier)",
      code: `chain  chain          59.9 ms
  chain  chain           0.9 ms
  chain  chain          54.3 ms
    chain  ChatPromptTemplate    0.4 ms
    llm    model          51.5 ms
    chain  chain           0.4 ms
  chain  chain           2.4 ms`,
      caption: "The model call is the deepest row and the slowest. That is the usual shape. Recorded on one machine. The program below builds the same tree."
    },
    {
      t: "p",
      text: "Each `on_*_start` increases the depth and each `on_*_end` decreases it, which is all a tracer is: the callback events already carry the structure, and a tracer is the thing that does not throw it away."
    },
    {
      t: "h2",
      n: "02",
      id: "self",
      text: "Self time against total time",
      sub: "Only one of them tells you what to do"
    },
    {
      kind: "trace",
      title: "86% of the run is one model call, which decides where optimisation goes",
      caption: "Total 59.9 ms, model call 51.5 ms, **everything else 8.4 ms.** Which is the same finding the GenAI observability module reached from the other direction: the framework overhead everyone argues about is the small term, and **work that does not change the model call, the prompt or the number of calls is work on 14% of the request.** Self time is what makes that visible — a span's own cost with its children subtracted.",
      left: "component",
      codeW: 180,
      vars: ["time", "share"],
      steps: [
        { code: "total run", state: ["59.9 ms", "100%"], tone: "violet" },
        { code: "the model call", state: ["51.5 ms", "86%"], changed: [1], tone: "crit" },
        { code: "everything else", state: ["8.4 ms", "14%"], tone: "good", note: "all the framework" }
      ],
      t: "diagram",
      id: "dg-4_2-02-1"
    },
    {
      t: "code",
      lang: "text",
      title: "Where the time went (recorded earlier)",
      code: `total run        :   59.9 ms
model call       :   51.5 ms  (86% of the run)
everything else  :    8.4 ms`,
      caption: "86% in one span, eight milliseconds spread across the rest. Recorded on one machine."
    },
    {
      t: "code",
      lang: "python",
      title: "The tracer, and the tree it finds (executed)",
      code: `import time
from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnableLambda
from fake import FakeChatModel

class Tracer(BaseCallbackHandler):
    """Every event has a run_id and a parent_run_id. That is all a tree needs."""

    def __init__(self):
        self.spans = {}

    def start(self, kind, name, run_id, parent):
        self.spans[run_id] = {
            "kind": kind,
            "name": name,
            "parent": parent,
            "t0": time.perf_counter(),
            "ms": None,
        }

    def stop(self, run_id):
        self.spans[run_id]["ms"] = (
            time.perf_counter() - self.spans[run_id]["t0"]
        ) * 1000

    def on_chain_start(self, s, i, *, run_id, parent_run_id=None, name=None, **kw):
        self.start("chain", name, run_id, parent_run_id)

    def on_chat_model_start(self, s, m, *, run_id, parent_run_id=None, name=None, **kw):
        self.start("llm", name or "model", run_id, parent_run_id)

    def on_chain_end(self, o, *, run_id, **kw):
        self.stop(run_id)

    def on_llm_end(self, r, *, run_id, **kw):
        self.stop(run_id)

    def children(self, rid):
        return [k for k, v in self.spans.items() if v["parent"] == rid]

    def self_time(self, rid):
        return self.spans[rid]["ms"] - sum(
            self.spans[c]["ms"] for c in self.children(rid)
        )

    def show(self, rid=None, depth=0):
        for k in self.children(rid):
            s = self.spans[k]
            print(f"{'  ' * depth}{s['kind']:5} {s['name']}")
            self.show(k, depth + 1)

def slow(messages):
    time.sleep(0.05)
    return " an answer "

inner = (
    ChatPromptTemplate.from_template("{q}") | FakeChatModel([slow]) | StrOutputParser()
)
app = (
    RunnableLambda(lambda q: {"q": q.strip()}).with_config(run_name="prepare")
    | inner.with_config(run_name="answer")
    | RunnableLambda(str.strip).with_config(run_name="tidy")
).with_config(run_name="request")
tracer = Tracer()
app.invoke(" why? ", config={"callbacks": [tracer]})
tracer.show()
total = next(s["ms"] for s in tracer.spans.values() if s["parent"] is None)
worst = max(tracer.spans, key=tracer.self_time)
print(
    "largest self time:",
    tracer.spans[worst]["name"],
    "| more than 80% of the run:",
    tracer.self_time(worst) > 0.8 * total,
)`,
      out: `chain request
  chain prepare
  chain answer
    chain ChatPromptTemplate
    llm   model
    chain StrOutputParser
  chain tidy
largest self time: model | more than 80% of the run: True`,
      caption: "The program does not count a depth. It uses `parent_run_id`, which also works when branches run in parallel."
    },
    {
      t: "callout",
      kind: "insight",
      title: "A parent's total time is not a finding",
      body: [
        {
          t: "p",
          text: "The root span took 59.9 ms, and that tells you nothing except that something inside it was slow. **Self time** — a span's duration minus the sum of its children — is what localises a problem, because it attributes time to the span that actually spent it."
        },
        {
          t: "p",
          text: "In LLM applications the answer is usually the model call, which is both reassuring and a trap: it is true often enough that people stop looking, and the interesting incidents are the ones where it is not true. A retriever that occasionally takes 800 ms or a tool with a cold connection shows up only if you are reading self time rather than assuming."
        }
      ]
    },
    { t: "h2", n: "03", id: "attach", text: "What to attach", sub: "And why it must be done early" },
    {
      kind: "layers",
      title: "Four things to attach, and the one teams miss",
      caption: "**The request-id row is the one teams miss most often.** A trace store and an application log are two separate systems, and without a shared identifier, correlating *\"the user who complained at 14:32\"* with a specific run is manual and **usually impossible at volume**. It costs one entry in metadata, and it is only cheap before you need it.",
      items: [
        { label: "run_name", sub: "a readable span name instead of RunnableSequence" },
        { label: "tags", sub: "queryable: ['prod', 'v2', 'experiment-a']" },
        { label: "metadata", sub: "queryable: {'tenant': 'acme', 'user_tier': 'free'}" },
        {
          label: "a request id in metadata",
          sub: "ties a trace to your own logs - the row teams miss",
          tone: "violet"
        }
      ],
      t: "diagram",
      id: "dg-4_2-03-2"
    },
    {
      t: "table",
      head: ["Attach", "Buys"],
      rows: [
        ["`run_name`", "a readable span name instead of `RunnableSequence`"],
        ["`tags`", "queryable: `[\"prod\", \"v2\", \"experiment-a\"]`"],
        ["`metadata`", "queryable: `{\"tenant\": \"acme\", \"user_tier\": \"free\"}`"],
        ["a request id in metadata", "ties a trace to your own application logs"]
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "It cannot be added retrospectively",
      body: [
        {
          t: "p",
          text: "2.9 made this point and it is worth repeating where it bites: the moment you want to query traces by tenant is during an incident, and the traffic you need to query **has already happened**. You cannot tag last Tuesday."
        },
        {
          t: "p",
          text: "That asymmetry is why this belongs on the build checklist rather than the operations checklist. It costs one `with_config` per chain, changes no behaviour, and is unrecoverable if skipped."
        }
      ]
    },
    {
      t: "p",
      text: "The request-id row is the one teams miss most often. A trace store and an application log are two separate systems, and without a shared identifier, correlating “the user who complained at 14:32” with a specific run is manual and usually impossible at volume."
    },
    {
      t: "h2",
      n: "04",
      id: "readable",
      text: "Readable against queryable",
      sub: "Two different problems"
    },
    {
      kind: "flow",
      title: "Readable helps one person; queryable answers the first question",
      caption: "A `run_name` makes a span **readable** — you are not staring at forty rows called `RunnableSequence` matching step indices by hand. Tags and metadata make a trace **queryable**: *show me the failures for this tenant, this version, this experiment arm.* **Readable helps one person debugging one run. Queryable is what lets you ask whether a problem is general**, which is almost always the first question — and only the second degrades as traffic grows.",
      cols: 3,
      nodes: [
        { id: "r", label: "run_name: readable", sub: "a name instead of an index", tone: "good" },
        { id: "o", label: "Helps one person, one run", sub: "at 3am", tone: "accent" },
        { id: "q", label: "tags and metadata: queryable", sub: "filterable at volume", tone: "good" },
        {
          id: "g",
          label: "Answers 'is this general?'",
          sub: "almost always the first question",
          tone: "violet"
        },
        {
          id: "d",
          label: "And only readable degrades with traffic",
          sub: "forty rows becomes four thousand",
          tone: "teal"
        }
      ],
      edges: [["r", "o"], ["q", "g"], ["o", "d"], ["g", "d"]],
      t: "diagram",
      id: "dg-4_2-04-3"
    },
    {
      t: "p",
      text: "A `run_name` makes a span **readable** — you are not staring at forty rows called `RunnableSequence` trying to match step indices. Tags and metadata make a trace **queryable**, which is the thing that matters once there is volume: show me the failures for this tenant, this version, this experiment arm."
    },
    {
      t: "p",
      text: "Readable helps one person debugging one run. Queryable is what lets you ask whether a problem is general, which is almost always the first question. Both are one method call, and only the second degrades as traffic grows."
    },
    {
      t: "code",
      lang: "python",
      title: "What a hosted tracer adds over the handler above",
      code: `# tracing is two environment variables, and no code change:
#   LANGSMITH_TRACING=true
#   LANGSMITH_API_KEY=...
from langsmith import traceable
from langsmith.evaluation import evaluate

@traceable(name="retrieve")  # a non-LangChain function, in the tree
def retrieve(q): ...

evaluate(
    lambda inputs: app.invoke(inputs),
    data="support-questions-v3",
    evaluators=[correctness, has_citation],
    experiment_prefix="rerank-top5",
)`,
      caption: "The same span tree, queryable — and `experiment_prefix` is what makes two runs comparable. Not executed here, because it needs an account. Lesson 14.7 runs `evaluate` without one."
    },
    {
      t: "p",
      text: "Two things are worth separating here. The **tree** is the same one this lesson built by hand, which is why the handler is worth writing once: a hosted tracer gives you storage, search and a diff across runs, not a different data model. And `@traceable` is the part that matters for §01’s argument — a run is only a complete tree if the functions **between** the LangChain calls are in it, and those are exactly the ones no callback can see."
    },
    {
      t: "code",
      lang: "python",
      title: "The same spans in OpenTelemetry",
      code: `# pip install opentelemetry-sdk opentelemetry-exporter-otlp
from opentelemetry import trace
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter

provider = TracerProvider()
provider.add_span_processor(
    BatchSpanProcessor(
        OTLPSpanExporter(endpoint="http://collector:4317", insecure=True)
    )
)
trace.set_tracer_provider(provider)

tracer = trace.get_tracer(__name__)
with tracer.start_as_current_span(
    "chat gpt-6-luna"
) as span:  # inside the span of the HTTP request
    answer = model.invoke(messages)
    span.set_attribute("gen_ai.request.model", "gpt-6-luna")
    span.set_attribute(
        "gen_ai.usage.input_tokens", answer.usage_metadata["input_tokens"]
    )
    span.set_attribute(
        "gen_ai.usage.output_tokens", answer.usage_metadata["output_tokens"]
    )`,
      caption: "**The reason to export to OpenTelemetry is that the model calls land in the same trace as the HTTP request and the database queries** — a slow answer becomes one waterfall. Use `BatchSpanProcessor`; the simple one adds its latency to every answer. Not executed here."
    },
    {
      t: "p",
      text: "**Use the `gen_ai.*` semantic conventions rather than attribute names of your own**, because that is what makes the dashboards portable and lets a vendor's LLM view read traces your own code emitted. And `BatchSpanProcessor` rather than `SimpleSpanProcessor`: the simple one exports synchronously on the request path, so its network call is added to every answer's latency."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Build a tracer and read it",
      difficulty: "advanced",
      minutes: 26,
      body: [
        {
          t: "p",
          text: "Store the spans of twelve requests from two tenants, with tenant and request id as metadata. Find, with code, in which step each tenant spends its time."
        }
      ],
      requirements: [
        "Tree from `parent_run_id`",
        "Self time, not total time",
        "Metadata on every span",
        "The question “is it one customer?” is answered by the store"
      ],
      hint: "`config={\"metadata\": {...}}` is passed to every callback of the run.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a trace you can ask: store spans with tags and metadata, then find the slow tenant
# and the slow step
from collections import defaultdict

class Store(Tracer):
    def on_chain_start(self, s, i, *, run_id, metadata=None, tags=None, **kw):
        super().on_chain_start(s, i, run_id=run_id, **kw)
        self.spans[run_id] |= {"meta": metadata or {}, "tags": tags or []}

    def on_chat_model_start(self, s, m, *, run_id, metadata=None, tags=None, **kw):
        super().on_chat_model_start(s, m, run_id=run_id, **kw)
        self.spans[run_id] |= {"meta": metadata or {}, "tags": tags or []}

def build(retrieve_ms):
    def retrieve(q):
        time.sleep(retrieve_ms / 1000)
        return {"q": q}

    return (
        RunnableLambda(retrieve).with_config(run_name="retrieve")
        | ChatPromptTemplate.from_template("{q}")
        | FakeChatModel([lambda m: (time.sleep(0.01), "ok")[1]])
    )

store = Store()
for i in range(12):
    tenant = "acme" if i % 4 == 0 else "globex"
    build(60 if tenant == "acme" else 2).invoke(
        "x",
        config={
            "callbacks": [store],
            "metadata": {"tenant": tenant, "request_id": f"r{i}"},
            "tags": ["prod"],
        },
    )

by = defaultdict(float)
for rid, s in store.spans.items():
    by[s["meta"]["tenant"], s["name"]] += store.self_time(rid)
for tenant in ("acme", "globex"):
    print(
        f"{tenant:7} spends most of its time in",
        max((k for k in by if k[0] == tenant), key=by.get)[1],
    )
root = [s for s in store.spans.values() if s["parent"] is None]
print(
    "slowest request:",
    max(root, key=lambda s: s["ms"])["meta"]["tenant"],
    "| metadata reaches the children:",
    all(s["meta"].get("request_id") for s in store.spans.values()),
)`,
        out: `acme    spends most of its time in retrieve
globex  spends most of its time in model
slowest request: acme | metadata reaches the children: True`,
        notes: [
          {
            t: "p",
            text: "Metadata from the config is passed to every child, so each span knows its tenant and its request."
          },
          { t: "p", text: "Self time points to the step. The total time of a parent does not." },
          { t: "p", text: "The answer differs between the two tenants. An average over both would hide it." },
          { t: "p", text: "Put the metadata in before the incident. Nobody can add it to old traces." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the p95 nobody could attribute",
      body: [
        {
          t: "p",
          text: "An endpoint has a p95 three times its median. The model provider's dashboard shows stable latency. The application log records total request duration and nothing else, so every slow request looks like a slow request and there is nowhere further to look."
        },
        {
          t: "p",
          text: "A span tree would answer this in one trace, because the slow span would be visible by self time — and the likely answer is not the model. A retriever hitting a cold index, a tool opening a new connection, or a sub-chain that only runs on some inputs are all invisible in a total-duration metric and obvious in a tree."
        },
        {
          t: "p",
          text: "The uncomfortable part is that this cannot be fixed retrospectively. The traces for the slow requests either exist with enough structure to answer the question or they do not, and adding instrumentation now starts the clock from today. That is the argument for instrumenting before you have a problem, which is a hard argument to win and worth having early."
        }
      ]
    }
  ],
  takeaways: [
    "**A run is a tree, not a list**, and the callback events already carry the structure.",
    "**A tracer is a handler plus a depth counter** — depth up on start, down on end.",
    "**The model call was 86% of the measured run** (51.5 ms of 59.9), as the deepest span.",
    "**That is the usual shape and also a trap**, because it is true often enough that people stop looking.",
    "**Self time localises a problem**; a parent's total time only says it contains a slow child.",
    "**The interesting incidents are where the slow span is not the model** — a cold retriever, a tool opening a connection.",
    "**A `run_name` makes a span readable**; tags and metadata make a trace **queryable**.",
    "**Queryable is what matters at volume**, because the first incident question is whether the problem is general.",
    "**Put a request id in metadata** to tie traces to your own logs — the two are separate systems.",
    "**None of it can be added retrospectively**: when you need it, the traffic has already happened.",
    "**Which makes it a build-time checklist item**, not an operations one."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A root span took 59.9 ms. What does that tell you?",
        options: [
          "The chain is too slow and needs optimising",
          "Only that something inside was slow",
          "The model call itself took 59.9 ms",
          "Overhead is 59.9 ms minus model time"
        ],
        answer: 1,
        why: "A parent's total time includes all its children, so it identifies nothing. Self time — a span's duration minus the sum of its children — attributes time to the span that actually spent it. In the measured tree the model call was 51.5 ms of the 59.9, but the valuable cases are the ones where the slow span is a retriever or a tool, which a total-duration view cannot distinguish."
      },
      {
        stem: "Why is a run_name less valuable than tags and metadata at scale?",
        options: [
          "Run names are truncated in most backends",
          "Names label a span; tags make traces queryable",
          "Run names do not propagate to child spans",
          "Tags are indexed and names never are"
        ],
        answer: 1,
        why: "Reading helps one person debugging one run; querying is what lets you ask whether a problem is general, which is almost always the first question in an incident. Both cost one method call, but only the queryable half degrades as traffic grows — a readable span is equally readable at any volume, while finding the relevant spans among millions requires a filter."
      },
      {
        stem: "Why must trace attributes be attached at build time?",
        options: [
          "LangChain validates them at construction",
          "By the incident, that traffic has already happened",
          "Attaching them at runtime adds latency",
          "Trace backends reject late-bound metadata"
        ],
        answer: 1,
        why: "Tags and metadata describe runs as they occur, so they only exist on traffic that was instrumented when it ran. Adding them during an incident starts the clock from that moment and does nothing for the requests you are trying to explain. That asymmetry — free to add early, impossible to add late — is what makes it a build checklist item rather than an operations one."
      },
      {
        stem: "An endpoint's p95 is three times its median and the provider reports stable latency. What is missing?",
        options: [
          "A faster model tier for the endpoint",
          "A span tree, to find the slow span by self time",
          "More aggressive caching of responses",
          "A higher rate limit with the provider"
        ],
        answer: 1,
        why: "A total-duration metric makes every slow request look identical, with nowhere further to look. A tree shows which span spent the time, and when the provider is stable the answer is usually elsewhere — a cold retriever index, a tool opening a connection, a sub-chain that only runs for some inputs. The hard part is that this cannot be answered retrospectively if the traces lack the structure."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Tracing",
    questions: [
      {
        level: "core",
        q: "What does a trace give you that a log does not?",
        strong: "A strong answer is about structure and self time.",
        answer: [
          {
            t: "p",
            text: "Structure. A run is a tree, not a list, and a flat log of 'chain started' lines throws away exactly the information you need. The callback events already carry the nesting — a tracer is just the thing that does not discard it."
          },
          {
            t: "p",
            text: "What that buys you is self time: a span's duration minus the sum of its children. That is what localises a problem, because it attributes time to the span that actually spent it. A parent's total time tells you only that something inside it was slow."
          },
          {
            t: "p",
            text: "In the tree I built, the model call was 51.5 milliseconds of a 59.9 millisecond run — 86 per cent — and it was the deepest row. That is the usual shape in LLM applications."
          },
          {
            t: "p",
            text: "Which is also the trap. It is true often enough that people stop looking, and the interesting incidents are the ones where it is not true — a retriever hitting a cold index, a tool opening a new connection. Those are invisible in a total-duration metric and obvious in a tree."
          }
        ]
      },
      {
        level: "advanced",
        q: "What would you attach to every run, and when?",
        strong: "A strong answer insists on build time and explains the asymmetry.",
        answer: [
          {
            t: "p",
            text: "A run name on every meaningful sub-chain, tags for the environment and deployment version, and metadata carrying the tenant and a request id. All of it at build time, while writing the chain."
          },
          {
            t: "p",
            text: "The distinction I would draw is readable versus queryable. A run name means you are not staring at forty rows called RunnableSequence matching step indices by hand. Tags and metadata mean you can ask for the failures belonging to one tenant, one version, one experiment arm — and that second capability is what matters at volume, because the first question in any incident is whether the problem is general."
          },
          {
            t: "p",
            text: "The request id is the one teams miss. The trace store and the application log are two separate systems, so without a shared identifier, correlating the user who complained at half past two with a specific run is manual and effectively impossible at scale."
          },
          {
            t: "p",
            text: "And the reason it has to be build time is the asymmetry: none of it can be added retrospectively. When you want to query by tenant, the traffic you need to query has already happened. It costs one with_config per chain, changes no behaviour, and is unrecoverable if skipped — which makes it one of the cheapest items on a production checklist and one of the most commonly deferred."
          }
        ]
      },
      {
        level: "advanced",
        q: "p95 is three times p50 and the provider looks healthy. How do you investigate?",
        strong: "A strong answer goes to self time and admits the retrospective limit.",
        answer: [
          {
            t: "p",
            text: "Pull traces for the slow requests and look at self time per span. If the provider is stable, my prior is that the slow span is not the model — which a total-duration metric cannot distinguish, because every slow request looks like a slow request."
          },
          {
            t: "p",
            text: "The candidates I would expect are a retriever hitting a cold index, a tool opening a new connection on the first request after an idle period, or a sub-chain that only executes for some inputs and is therefore absent from the median path entirely. All three are invisible without structure and obvious with it."
          },
          {
            t: "p",
            text: "The uncomfortable part of this answer is that it may not be possible. If the traces do not have the structure, adding instrumentation now starts the clock from today and does nothing for the requests I am being asked to explain. I would say that plainly rather than pretend otherwise."
          },
          {
            t: "p",
            text: "So the recommendation that comes out of the incident is usually the same one: instrument before there is a problem. That is a hard argument to win in advance, which is why having the concrete example — this incident, unanswerable for want of a span tree — is worth more than the general principle."
          }
        ]
      }
    ]
  }
});
