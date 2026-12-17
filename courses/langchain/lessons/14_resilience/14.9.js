EC.receiveLesson({
  id: "14.9",
  lede: "Decomposing one agent turn: the **model call dominates by an order of magnitude** and graph overhead is a rounding error — about **0.2%** of the turn. So optimising the framework optimises nothing, and the only two levers are **fewer model calls** and **smaller prompts**, where 13.1 measured history at 86% of the prompt. Which makes an **architectural** choice a scaling choice: a supervisor spends 5 calls where one agent spends 3. On caching, a measured **63% hit rate** on query embeddings, because real traffic is Zipfian and an embedding is a **pure function** — it can never be wrong. And the one that must never be cached is anything **permissioned**, because 7.5's filter is undone by a key that omits the scope, which turns a performance improvement into a data breach.",
  objectives: [
    "Decompose where the time goes in one agent turn",
    "Connect call count to architectural choice",
    "Measure a cache hit rate and say what is safe to cache",
    "Identify what must never be cached and why",
    "Name the component that saturates first"
  ],
  prerequisites: ["14.8", "13.1", "7.5"],
  blocks: [
    { t: "h2", n: "01", id: "where", text: "Where the time goes", sub: "One agent turn" },
    {
      kind: "timeline",
      title: "Where the time goes in one agent turn",
      caption: "Representative figures — the **shape** is the finding and it does not depend on the exact values. Graph overhead is **0.2%** of the turn, so optimising the framework optimises nothing. The levers are fewer calls and smaller prompts.",
      span: 1250,
      tick: 250,
      unit: "milliseconds",
      lanes: [
        { label: "the model call", bars: [[0, 1200, "1200 ms — 79%", "crit"]] },
        { label: "a tool call", bars: [[0, 180, "180", "warn"]] },
        { label: "reranking", bars: [[0, 90, "90", "accent"]] },
        { label: "retrieval", bars: [[0, 45, "", "accent"]] },
        { label: "graph overhead", bars: [[0, 3, "", "good"]] }
      ],
      t: "diagram",
      id: "dg-14_9-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "Representative figures, and what each optimisation is worth (executed)",
      code: `stages = {
    "the model call": 1200,
    "a tool call": 180,
    "reranking": 90,
    "retrieval": 45,
    "graph overhead": 3,
}  # milliseconds
total = sum(stages.values())
for name, ms in stages.items():
    print(
        f"{name:15} {ms:5} ms  {ms / total:6.1%}   twice as fast saves {ms / 2 / total:5.1%}"
    )`,
      out: `the model call   1200 ms   79.1%   twice as fast saves 39.5%
a tool call       180 ms   11.9%   twice as fast saves  5.9%
reranking          90 ms    5.9%   twice as fast saves  3.0%
retrieval          45 ms    3.0%   twice as fast saves  1.5%
graph overhead      3 ms    0.2%   twice as fast saves  0.1%`,
      caption: "Graph overhead is **0.2%** of the turn. These are example figures. Put your own in, from the spans of 14.8."
    },
    {
      t: "callout",
      kind: "insight",
      title: "So optimising the framework optimises nothing",
      body: [
        {
          t: "p",
          text: "These are representative numbers rather than a benchmark, and the **shape** does not depend on the exact values: the model call dominates by an order of magnitude. Shaving the graph machinery addresses two tenths of a percent."
        },
        {
          t: "p",
          text: "The only two levers that matter are **fewer model calls** and **smaller prompts**. 13.1 measured the second: history was 86% of one turn's prompt, and it is the only part that grows."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "calls",
      text: "So the architecture is the scaling decision",
      sub: "Calls per unit of work"
    },
    {
      kind: "trace",
      title: "Calls per unit of work, which is the budget difference at volume",
      caption: "**A choice made for clarity — split this into a supervisor and two workers — is also a decision to spend 67% more model calls per unit of work. That is a defensible trade and it should be made knowingly.** And **plan-and-execute is the outlier worth remembering: its workers have a constant prompt (13.6), so 13.1's quadratic growth never reaches them** — the one pattern that scales to an arbitrarily long task with none of module 13's machinery.",
      left: "architecture",
      codeW: 200,
      vars: ["model calls", "prompt growth"],
      steps: [
        { code: "one agent, one turn", state: ["1", "grows"], tone: "good" },
        { code: "ReAct, 2 tool calls", state: ["3", "grows every turn"], changed: [0, 1], tone: "warn" },
        {
          code: "supervisor + 2 workers",
          state: ["5 (against 3)", "grows"],
          changed: [0],
          tone: "crit",
          note: "+67%"
        },
        {
          code: "plan-and-execute, 3 steps",
          state: ["4", "CONSTANT per worker"],
          changed: [0, 1],
          tone: "good"
        }
      ],
      t: "diagram",
      id: "dg-14_9-02-1"
    },
    {
      t: "code",
      lang: "text",
      title: "Model calls per pattern (recorded earlier)",
      code: `one agent, one turn            1 model call
ReAct with 2 tool calls        3 calls (11.3)
supervisor + 2 workers         5 calls vs 3 for one agent (12.x)
plan-and-execute, 3 steps      1 planner + 3 workers = 4, and the
                               workers have a CONSTANT prompt (11.6)`,
      caption: "The supervisor's extra two calls are the coordination overhead. Counted in modules 11 and 12."
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "At volume that is the whole budget difference",
      body: [
        {
          t: "p",
          text: "A choice made for clarity — split this into a supervisor and two workers — is also a decision to spend 67% more model calls per unit of work. That is a defensible trade and it should be made knowingly."
        },
        {
          t: "p",
          text: "And plan-and-execute is the outlier worth remembering: its workers have a **constant** prompt (13.6), so 13.1's quadratic growth never reaches them. It is the pattern that scales to an arbitrarily long task with none of module 13's machinery."
        }
      ]
    },
    { t: "h2", n: "03", id: "cache", text: "What to cache", sub: "Measured on realistic traffic" },
    {
      kind: "trace",
      title: "Sixty-three percent on a cache that can never be wrong",
      caption: "Real traffic is **Zipfian** — a few questions dominate, so 100 queries held only 37 distinct ones. **And an embedding is a pure function of its input, so this cache can never serve a wrong answer: cache it forever, keyed on (text, model, model version).** The version in the key is the only subtlety, **and omitting it means a model upgrade silently mixes two vector spaces** — which makes this the best cache in the stack: cheap to verify and impossible to serve incorrectly.",
      left: "measurement",
      codeW: 180,
      vars: ["value"],
      steps: [
        { code: "queries", state: ["100, of which 37 distinct"], tone: "accent" },
        { code: "embedding cache", state: ["63 hits, 37 misses"], changed: [0], tone: "good", note: "63%" },
        { code: "can it be wrong?", state: ["no - a pure function"], changed: [0], tone: "good" },
        {
          code: "the key",
          state: ["(text, model, MODEL VERSION)"],
          changed: [0],
          tone: "violet",
          note: "or two vector spaces mix"
        }
      ],
      t: "diagram",
      id: "dg-14_9-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "100 queries, a few of them popular (executed)",
      code: `import random
from langchain_core.embeddings import DeterministicFakeEmbedding

queries = (
    ["how do I reset my password"] * 40
    + ["what is the refund policy"] * 25
    + [f"where is my order {i}" for i in range(35)]
)
random.Random(0).shuffle(queries)
cache, hits, embedder = (
    {},
    0,
    DeterministicFakeEmbedding(size=8),
)  # vectors from a hash, no model
for q in queries:
    key = ("embed-v3", q)  # the model version is part of the key
    if key in cache:
        hits += 1
    else:
        cache[key] = embedder.embed_query(q)
print(len(queries), "queries,", len(set(queries)), "distinct,", hits, "hits")`,
      out: "100 queries, 37 distinct, 63 hits",
      caption: "37 distinct questions need 37 calls, so 63% of the calls are saved. Real traffic is **Zipfian** — a few questions dominate."
    },
    {
      t: "callout",
      kind: "good",
      title: "And an embedding is a pure function",
      body: [
        {
          t: "p",
          text: "Of its input. So this cache **can never be wrong** — cache it forever, keyed on `(text, model, model version)`. The version in the key is the only subtlety, and omitting it means a model upgrade silently mixes two vector spaces."
        },
        {
          t: "p",
          text: "That makes it the best cache available in the stack: a 63% hit rate on something that is cheap to verify and impossible to serve incorrectly."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "never",
      text: "And what must never be cached",
      sub: "One of them is a breach"
    },
    {
      kind: "trace",
      title: "Four things you might cache, and one of them is a breach",
      caption: "**A model response is cacheable only for identical prompts — and 13.1 means the prompt contains the whole history, so two users never share one: the hit rate is near zero outside tests.** The last row is not a performance question: **7.5's finding is that a cache keyed on the question alone will serve one user's filtered results to another**, which is a data breach produced by a performance optimisation, and it passes every single-user test.",
      left: "what you cache",
      codeW: 170,
      vars: ["verdict", "the key"],
      steps: [
        { code: "a query embedding", state: ["cache forever", "text + model version"], tone: "good" },
        {
          code: "a retrieval result",
          state: ["TTL only", "+ a corpus version"],
          changed: [0, 1],
          tone: "warn"
        },
        {
          code: "a model response",
          state: ["hit rate ~0", "the whole history"],
          changed: [0, 1],
          tone: "warn"
        },
        {
          code: "anything permissioned",
          state: ["NEVER", "7.5 - a breach"],
          changed: [0, 1],
          tone: "crit",
          note: "passes single-user tests"
        }
      ],
      t: "diagram",
      id: "dg-14_9-04-3"
    },
    {
      t: "dl",
      items: [
        ["a **query embedding**", "Pure. Cache forever, keyed on text and model version."],
        [
          "a **retrieval result**",
          "Cacheable, but invalidated by any change to the corpus — so give it a TTL, and key it on a corpus version if you have one."
        ],
        [
          "a **model response**",
          "Cacheable only for identical prompts — and 13.1 means the prompt contains the whole history, so two users never share one. The hit rate is near zero outside tests."
        ],
        [
          "anything **permissioned**",
          "**Never.** 7.5's finding: a cache keyed on the question alone will serve one user's filtered results to another."
        ],
        ["a **tool result with effects**", "Never. It is not a read."]
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "The permission case turns an optimisation into a breach",
      body: [
        {
          t: "p",
          text: "And it is easy to ship, because the bug is invisible until two users with **different access** ask the same question. Every test with one user passes."
        },
        {
          t: "p",
          text: "If you cache it anyway, the key must include the permission scope — and that usually destroys the hit rate that motivated the cache, which is the honest reason to not cache permissioned retrieval at all."
        }
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "saturates",
      text: "The component that saturates first",
      sub: "Not the framework, and not your service"
    },
    {
      kind: "flow",
      title: "The limit has to be where the scarce resource is",
      caption: "The provider rate limit saturates first, **because the model call is ~80% of the turn and the only part you do not control** — so **the concurrency limit that matters is on model calls and belongs in front of them, not at your HTTP layer. An HTTP limit of 200 against a provider limit of 20 means 180 requests racing to discover a 429, each after paying for retrieval and reranking.** What to watch, in order: queue depth, 429 rate, cost per run, p99 turn count, **and the retrieval index's memory — the only non-model component that genuinely saturates, and it does so suddenly.**",
      cols: 3,
      nodes: [
        {
          id: "s",
          label: "A semaphore around the model call",
          sub: "sized to the rate limit",
          tone: "good"
        },
        { id: "q", label: "A queue in front of it", sub: "a burst waits instead of failing", tone: "good" },
        {
          id: "b",
          label: "Backpressure when the queue is long",
          sub: "shed load deliberately",
          tone: "good"
        },
        {
          id: "h",
          label: "HTTP limit 200, provider limit 20",
          sub: "180 racing to find a 429",
          tone: "crit"
        },
        { id: "i", label: "Watch the index's memory too", sub: "it saturates suddenly", tone: "warn" }
      ],
      edges: [["s", "q"], ["q", "b"], ["h", "s"], ["b", "i"]],
      t: "diagram",
      id: "dg-14_9-05-4"
    },
    {
      t: "p",
      text: "It is the **provider rate limit**, because the model call is ~80% of the turn and the only part you do not control. So the concurrency limit that matters is the one on model calls, and it belongs **in front of them** rather than at your HTTP layer."
    },
    {
      t: "ul",
      items: [
        "A **semaphore** around the model call, sized to your rate limit.",
        "A **queue** in front of it, so a burst waits instead of failing.",
        "**Backpressure** to the caller when the queue is long, so you shed load deliberately rather than timing out.",
        "And the **breaker** from 14.2 for when the provider is actually down."
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "The limit has to be where the scarce resource is",
      body: [
        {
          t: "p",
          text: "An HTTP concurrency limit of 200 with a provider limit of 20 means 180 requests racing to discover a 429 — each after paying for retrieval, reranking and whatever else happens before the model call."
        },
        {
          t: "p",
          text: "What to watch, in order: model-call queue depth, 429 rate, cost per run (13.1), p99 turn count, and the retrieval index's memory. The last is the only non-model component that genuinely saturates, and it does so **suddenly**."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "The embedding cache, as the library spells it (executed)",
      code: `from langchain_classic.embeddings import CacheBackedEmbeddings
from langchain_classic.storage import InMemoryByteStore

class Counting(DeterministicFakeEmbedding):
    asked: list = []

    def embed_documents(self, texts):
        self.asked.extend(texts)
        return super().embed_documents(texts)

    def embed_query(self, text):
        self.asked.append(text)
        return super().embed_query(text)

base = Counting(size=8)
for title, kw in (("default", {}), ("query cache on", {"query_embedding_cache": True})):
    base.asked.clear()
    cached = CacheBackedEmbeddings.from_bytes_store(
        base, InMemoryByteStore(), namespace="embed-v3", key_encoder="sha256", **kw
    )
    for _ in range(3):
        cached.embed_documents(["a", "b"])
        cached.embed_query("q")
    print(f"{title:15} sent to the model: {base.asked}")`,
      out: `default         sent to the model: ['a', 'b', 'q', 'q', 'q']
query cache on  sent to the model: ['a', 'b', 'q']`,
      caption: "`namespace=` is the model-version half of the key. Queries are cached only when you ask for it."
    },
    {
      t: "code",
      lang: "python",
      title: "Cache a node of the graph (executed)",
      code: `import time
from typing import TypedDict
from langgraph.cache.memory import InMemoryCache
from langgraph.graph import START, StateGraph
from langgraph.types import CachePolicy

class S(TypedDict, total=False):
    question: str
    scope: str
    docs: list[str]

runs = []

def retrieve(s):
    runs.append(s["scope"])
    return {"docs": [f"document for {s['scope']}"]}

def build(key):
    return (
        StateGraph(S)
        .add_node("retrieve", retrieve, cache_policy=CachePolicy(ttl=60, key_func=key))
        .add_edge(START, "retrieve")
        .compile(cache=InMemoryCache())
    )

for title, key in (
    ("key: question", lambda s: s["question"]),
    ("key: scope and question", lambda s: f"{s['scope']}|{s['question']}"),
):
    app = build(key)
    runs.clear()
    got = [
        app.invoke({"question": "salaries?", "scope": who})["docs"][0]
        for who in ("hr", "hr", "guest")
    ]
    print(f"{title:24} guest gets: {got[-1]!r:24} node ran {len(runs)} times")`,
      out: `key: question            guest gets: 'document for hr'        node ran 1 times
key: scope and question  guest gets: 'document for guest'     node ran 2 times`,
      caption: "With the question alone as the key, the guest receives the document of the HR user. That is the breach from the list above, in three lines. The default key contains the whole input of the node and is safe."
    },
    {
      t: "p",
      text: "Two details decide whether this is the cache §03 measured. The `namespace` is where the model version goes, and it is a positional-looking argument that is easy to leave at its default — which is exactly how two vector spaces end up in one index. And `from_bytes_store` caches **document** embeddings by default: the 63% hit rate above is a **query** hit rate, so it needs `query_embedding_cache=True` to exist at all."
    },
    {
      t: "code",
      lang: "python",
      title: "Where the limit goes when the graph is behind HTTP (executed)",
      code: `import asyncio
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from fastapi.testclient import TestClient
from pydantic import BaseModel
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import MessagesState
from fake import FakeChatModel

MODEL_CALLS = asyncio.Semaphore(20)  # the provider's limit, not the HTTP one
model = FakeChatModel(["Your order is on its way."])

async def agent(s):
    async with MODEL_CALLS:  # around the model call and nothing else
        return {"messages": [await model.ainvoke(s["messages"])]}

graph = (
    StateGraph(MessagesState)
    .add_node("agent", agent)
    .add_edge(START, "agent")
    .compile(checkpointer=InMemorySaver())
)

class ChatRequest(BaseModel):
    thread_id: str
    text: str

app = FastAPI()

@app.post("/chat")
async def chat(req: ChatRequest):
    cfg = {"configurable": {"thread_id": req.thread_id}}

    async def events():
        async for token, _ in graph.astream(
            {"messages": [("human", req.text)]}, cfg, stream_mode="messages"
        ):
            if token.content:
                yield f"data: {token.content}\\n\\n"
        yield "data: [DONE]\\n\\n"

    return StreamingResponse(events(), media_type="text/event-stream")

r = TestClient(app).post(
    "/chat", json={"thread_id": "t1", "text": "Where is my order?"}
)
print(r.status_code, r.headers["content-type"], r.text.split("\\n\\n")[:8])`,
      out: "200 text/event-stream; charset=utf-8 ['data: Your ', 'data: order ', 'data: is ', 'data: on ', 'data: its ', 'data: way.', 'data: [DONE]', '']",
      caption: "The semaphore is in front of the model call; the HTTP server has no idea it exists. It limits **one process**. With four workers the sum is four times as large, so divide the limit or use a shared limiter."
    },
    {
      t: "p",
      text: "Two things this makes concrete. `thread_id` comes from the **request**, so the checkpointer does the session handling and the HTTP layer holds no state — which is what lets you run several replicas without sticky routing. And `StreamingResponse` over `stream_mode=\"messages\"` (10.3) is what keeps a long turn from looking like a hung request, which matters more under load than it does in development: a queued request that streams nothing is indistinguishable from a timeout. A managed deployment packages the same thing from a `langgraph.json`, with the server and the checkpointer already wired."
    },
    {
      t: "code",
      lang: "python",
      title: "Talking to a deployed graph instead of importing it",
      code: `from langgraph_sdk import get_client

client = get_client(url="http://localhost:2024")  # langgraph dev, or a deployment

# THE SHAPE IS THE SAME CONCEPTS OVER HTTP: assistants, threads, runs.
thread = await client.threads.create()  # a thread IS the checkpoint key
async for chunk in client.runs.stream(
    thread["thread_id"],
    assistant_id="agent",
    input={"messages": [{"role": "user", "content": "hello"}]},
    stream_mode="messages",
):
    print(chunk.event, chunk.data)

# WHAT CHANGES WHEN THE GRAPH BECOMES A SERVICE:
#   the checkpointer is the server's, not yours -- threads persist between
#     processes and across deploys, which is what you wanted anyway
#   a run is a background job with an id, so it survives the client
#     disconnecting; the client can reattach and keep streaming
#   human-in-the-loop stops needing a long-lived process: the run interrupts,
#     the state sits in the server, and approval arrives as a separate request
#     minutes or days later
await client.runs.create(
    thread["thread_id"], "agent", input=payload, multitask_strategy="enqueue"
)  # or interrupt, rollback, reject

# multitask_strategy is the argument with no local equivalent: it decides what
# happens when a second message arrives on a thread that is still running.
# Locally that case cannot occur, because there is one process and one call.`,
      caption: "**The interrupt case is the one that changes architecture rather than deployment:** with the graph as a service, a run that pauses for approval leaves its state on the server, so the approval can arrive days later as an ordinary HTTP request. Locally the same pattern needs a process alive for the whole wait."
    },
    {
      t: "p",
      text: "**`multitask_strategy` has no local equivalent, because locally the situation cannot arise** — one process, one call. As a service, a second message can land on a thread whose run is still going, and the four answers are genuinely different products: enqueue it, interrupt the current run, roll the current run back, or reject the new message. Choosing is a product decision about what a user sees when they send twice."
    },
    {
      t: "code",
      lang: "python",
      title: "The four Platform objects, and the one with no local equivalent",
      code: `# ASSISTANT -- a graph plus a configuration, versioned. The same graph served
# with two prompts or two models is two assistants, so a prompt change is a
# deployment of config rather than of code.
assistant = await client.assistants.create(
    graph_id="agent", config={"configurable": {"model": "gpt-6-luna"}},
    name="cheap-tier")
await client.assistants.set_latest(assistant["assistant_id"], version=3)

# THREAD -- the conversation, and the checkpoint key. Server-side, so it
# outlives every process.
# RUN -- one execution of an assistant on a thread. Background by default, with
# an id, so the client can disconnect and reattach.

# CRON -- a schedule. A run with no user waiting for it.
await client.crons.create_for_thread(
    thread["thread_id"], assistant_id="agent",
    schedule="0 9 * * 1",                       # 09:00 every Monday
    input={"messages": [{"role": "user", "content": "weekly digest"}]})

# WEBHOOK -- the server calls YOU when a run finishes, which is what makes a
# long run or an interrupted one workable without polling.
await client.runs.create(thread["thread_id"], "agent", input=payload,
                         webhook="https://my.app/hooks/run-done")

# DOUBLE-TEXTING is the name for the case with no local equivalent: a second
# message arrives on a thread whose run is still going. Four answers, and the
# choice is a product decision rather than a technical one:
#   reject     refuse the new message
#   enqueue    finish, then run again
#   interrupt  stop the current run, keep its partial state, start the new one
#   rollback   discard the current run entirely and start again`,
      caption: "**An assistant is a graph plus a versioned configuration, which turns a prompt change into a config deployment rather than a code deployment** — and makes two tiers of the same agent two assistants over one graph. Crons and webhooks are the two objects that exist because a run no longer has a user waiting for it."
    },
    {
      t: "p",
      text: "**Double-texting is the term to know, because it names a case that cannot occur locally** — one process, one call, no second message. As a service it happens constantly, and the four strategies are visibly different products: rejecting is honest, enqueueing feels slow, interrupting loses work the user may have wanted, and rolling back loses it deliberately. There is no safe default, which is why the argument is required reading rather than a tuning knob."
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Find where an agent breaks under load",
      difficulty: "advanced",
      minutes: 32,
      body: [
        {
          t: "p",
          text: "Simulate 40 users and a provider that allows 5 calls at once. First let everybody call the provider. Then put a gate with a limited waiting line in front, and compare: answers, 429 errors, early refusals and wasted retrievals."
        }
      ],
      requirements: [
        "The limit is around the model call",
        "The waiting line is bounded",
        "Refusals happen before any paid work",
        "Four numbers for both versions"
      ],
      hint: "`asyncio.Semaphore` limits the active calls. Count the waiting ones yourself.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# load test without a provider: the limit at the model, a bounded queue, and a refusal
# that comes early
class Overloaded(Exception):
    pass

class Gate:
    def __init__(self, limit, max_waiting):
        self.sem, self.max_waiting, self.waiting = (
            asyncio.Semaphore(limit),
            max_waiting,
            0,
        )

    async def __aenter__(self):
        if self.waiting >= self.max_waiting:
            raise Overloaded
        self.waiting += 1
        try:
            await self.sem.acquire()
        finally:
            self.waiting -= 1

    async def __aexit__(self, *_):
        self.sem.release()

async def simulate(users, gate, provider_limit=5):
    active, stats = 0, {"ok": 0, "429": 0, "refused early": 0, "retrievals": 0}

    async def provider():
        nonlocal active
        if active >= provider_limit:
            stats["429"] += 1
            return
        active += 1
        await asyncio.sleep(0.02)
        active -= 1
        stats["ok"] += 1

    async def request():
        if gate is None:
            stats["retrievals"] += 1
            return await provider()
        try:
            async with gate:
                stats["retrievals"] += 1
                await provider()
        except Overloaded:
            stats["refused early"] += 1

    await asyncio.gather(*(request() for _ in range(users)))
    return stats

print("no gate:   ", asyncio.run(simulate(40, None)))

async def with_gate():
    return await simulate(40, Gate(limit=5, max_waiting=20))

print("with gate: ", asyncio.run(with_gate()))`,
        out: `no gate:    {'ok': 5, '429': 35, 'refused early': 0, 'retrievals': 40}
with gate:  {'ok': 25, '429': 0, 'refused early': 15, 'retrievals': 25}`,
        notes: [
          { t: "p", text: "Without a gate 35 of 40 requests pay for the retrieval and then get a 429." },
          { t: "p", text: "With a gate 25 succeed, and 15 are refused before any work is done." },
          { t: "p", text: "The waiting line has a limit. An endless line only turns errors into timeouts." },
          { t: "p", text: "Return 503 with `Retry-After` for an early refusal, so that a client can wait." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the cache that leaked",
      body: [
        {
          t: "p",
          text: "A team adds a retrieval cache keyed on the question text. Latency improves and the hit rate is 60%. Weeks later a user reports seeing a document they should not have access to, and it is not reproducible from their account."
        },
        {
          t: "p",
          text: "The cache key omits the permission scope, so the first user to ask a question populates the entry with results filtered for them, and everyone who asks the same question afterwards receives that filtered set. The filter is still running correctly — it just stops being consulted. And every test with a single user passes, which is why this ships: the bug requires two users with different access asking the same question."
        },
        {
          t: "p",
          text: "The correct key includes the permission scope, and the honest consequence is that this usually destroys the hit rate that motivated the cache — which is the real reason not to cache permissioned retrieval. What is safe to cache instead is the query embedding, which is a pure function of its input and measured a 63% hit rate on realistic traffic; it can never serve a wrong result, as long as the key includes the model version."
        }
      ]
    }
  ],
  takeaways: [
    "**The model call dominates a turn by an order of magnitude.**",
    "**Graph overhead is about 0.2%**, so optimising the framework optimises nothing.",
    "**The only two levers are fewer model calls and smaller prompts.**",
    "**And history is 86% of a prompt** (13.1) — the lever with the most room.",
    "**So the architecture is a scaling decision**: a supervisor spends 5 calls where one agent spends 3.",
    "**Plan-and-execute workers have a constant prompt**, so quadratic growth never reaches them.",
    "**A 63% hit rate on query embeddings**, because real traffic is Zipfian.",
    "**An embedding is a pure function, so that cache can never be wrong.**",
    "**Key it on text AND model version** — omitting the version mixes two vector spaces.",
    "**A retrieval result is cacheable with a TTL**, invalidated by any corpus change.",
    "**A model response cache has a near-zero hit rate**, because the prompt holds the whole history.",
    "**Never cache anything permissioned** (7.5) — the filter stops being consulted.",
    "**And that bug is invisible until two users with different access ask the same question.**",
    "**The provider rate limit saturates first**, so the concurrency limit belongs in front of the model call."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Graph overhead is about 0.2% of an agent turn. What follows?",
        options: [
          "Optimise the framework anyway, for consistency",
          "Only fewer calls and smaller prompts matter",
          "Retrieval is the next place to optimise",
          "Latency is dominated by the tool layer"
        ],
        answer: 1,
        why: "The model call dominates by an order of magnitude, so framework-level optimisation addresses two tenths of a percent of the turn. Of the two real levers, prompt size has the most room in it: conversation history measures around 86% of a turn's prompt and is the only component that grows."
      },
      {
        stem: "Why is a query-embedding cache the best cache in an agent stack?",
        options: [
          "Embeddings are the most expensive operation",
          "It is pure, so never wrong, with high hit rates",
          "Embeddings are small enough to keep forever",
          "Vector stores cache embeddings anyway"
        ],
        answer: 1,
        why: "Purity means correctness is not a concern, and Zipfian traffic — a few questions dominating — supplies a high hit rate for free. The one subtlety is the key: it must include the model and its version, since omitting the version lets an upgrade silently mix two incompatible vector spaces."
      },
      {
        stem: "Why is caching permissioned retrieval results a security problem rather than a correctness one?",
        options: [
          "Cached results bypass the store's audit log",
          "Unscoped keys serve one user's results to all",
          "Permissions change too often for any TTL",
          "The cache stores documents in plaintext"
        ],
        answer: 1,
        why: "The filtering logic remains correct; it is simply no longer reached. And the defect is invisible until two users with different access ask the same question, so every single-user test passes. Including the scope in the key fixes it and usually destroys the hit rate that motivated the cache — which is the honest argument against caching it at all."
      },
      {
        stem: "Which component saturates first under load, and where does the limit belong?",
        options: [
          "Your HTTP server; limit at the ingress",
          "The provider; limit before the model call",
          "The checkpointer; limit its writes",
          "The executor; limit its supersteps"
        ],
        answer: 1,
        why: "The model call is around 80% of the turn and the only part you do not control. An HTTP concurrency limit of 200 against a provider limit of 20 means 180 requests racing to discover a 429, each after paying for retrieval and reranking first. The scarce resource needs the semaphore, with a queue and deliberate backpressure in front of it."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Scaling",
    questions: [
      {
        level: "advanced",
        q: "Where does an agentic system break under load?",
        strong: "A strong answer puts the limit at the provider, not the ingress.",
        answer: [
          {
            t: "p",
            text: "At the provider rate limit, because the model call is around 80% of the turn and the only part I do not control."
          },
          {
            t: "p",
            text: "That follows from decomposing a turn. The model call dominates by an order of magnitude, tool calls and reranking are the next tier, and graph overhead is about 0.2% — so optimising the framework optimises nothing, and the levers are fewer model calls and smaller prompts."
          },
          {
            t: "p",
            text: "Which means the concurrency limit belongs in front of the model call rather than at the HTTP layer. A limit of 200 at ingress against a provider limit of 20 gives you 180 requests racing to discover a 429, each after already paying for retrieval and reranking."
          },
          {
            t: "p",
            text: "So: a semaphore around the model call sized to the rate limit, a queue in front so a burst waits rather than fails, backpressure to the caller when the queue is long so load is shed deliberately, and a circuit breaker for when the provider is genuinely down."
          },
          {
            t: "p",
            text: "What I would watch, in order: model-call queue depth, 429 rate, cost per run, p99 turn count, and the retrieval index's memory — that last one being the only non-model component that genuinely saturates, and it does so suddenly rather than gradually."
          }
        ]
      },
      {
        level: "core",
        q: "What would you cache in a RAG agent?",
        strong: "A strong answer caches embeddings and refuses permissioned results.",
        answer: [
          {
            t: "p",
            text: "Query embeddings certainly, retrieval results conditionally, model responses almost never, and anything permissioned not at all."
          },
          {
            t: "p",
            text: "Embeddings are the best cache in the stack because an embedding is a pure function of its input, so it can never serve a wrong result. I measured a 63% hit rate on realistic traffic, which comes free because real query distributions are Zipfian — a few questions dominate. The one subtlety is keying on the model version as well as the text, since omitting it lets an upgrade silently mix two vector spaces."
          },
          {
            t: "p",
            text: "Retrieval results are cacheable with a TTL, because any change to the corpus invalidates them. If there is a corpus version available I would put it in the key."
          },
          {
            t: "p",
            text: "Model responses have a near-zero hit rate outside tests, because the prompt contains the whole conversation history, so two users never share one."
          },
          {
            t: "p",
            text: "And permissioned results I would refuse. A key on the question alone means the first user populates the entry with their filtered results and everyone else receives them — the filter still runs, it just stops being consulted. The bug is invisible until two users with different access ask the same question, so it passes every single-user test. Including the scope in the key fixes it and usually destroys the hit rate that motivated the cache, which is the honest reason not to."
          }
        ]
      },
      {
        level: "core",
        q: "Your agent's p95 latency is 8 seconds and the target is 3. Where do you start?",
        strong: "A strong answer attacks the call count before anything else.",
        answer: [
          {
            t: "p",
            text: "With the number of model calls per request, because at those numbers nothing else can account for the gap."
          },
          {
            t: "p",
            text: "A turn is dominated by the model call — roughly 80% of it — with tool calls and reranking next and framework overhead around 0.2%. So 8 seconds is most likely several sequential model calls rather than one slow one, and I would check the turn count distribution before touching anything."
          },
          {
            t: "p",
            text: "If the p95 runs are taking more turns than the p50, the question is why. A ReAct loop re-deriving its intent each turn does that, and the distinct-tool-call ratio would show it — which also means the fix is a context strategy rather than a latency optimisation."
          },
          {
            t: "p",
            text: "If the turn count is the same and the calls are just slow, then prompt size is the lever, and history is usually around 86% of the prompt. Compressing tool results before they enter the history is the cheapest move there: it has no information loss, it is a formatting function rather than a model call, and the saving is paid back on every subsequent turn."
          },
          {
            t: "p",
            text: "The architectural question comes next: if this is a supervisor arrangement, it is spending roughly five model calls where a single agent would spend three, and those two extra calls are sequential. That may be worth paying and it should be a known cost."
          },
          {
            t: "p",
            text: "And I would check the retry attempt number before trusting the p95 at all, because a node retried three times inside one successful run inflates it — so part of the gap may be retries working as configured rather than slowness."
          }
        ]
      }
    ]
  }
});
