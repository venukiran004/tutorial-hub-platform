from mk import *
p = Patch("14.9")
p.code("Representative figures", "Representative figures, and what each optimisation is worth (executed)", '''
stages = {"the model call": 1200, "a tool call": 180, "reranking": 90, "retrieval": 45, "graph overhead": 3}      # milliseconds
total = sum(stages.values())
for name, ms in stages.items():
    print(f"{name:15} {ms:5} ms  {ms / total:6.1%}   twice as fast saves {ms / 2 / total:5.1%}")
''', "Graph overhead is **0.2%** of the turn. These are example figures. Put your own in, from the spans of 14.8.")
p.rec("Measured across the course", "Counted in modules 11 and 12.", "Model calls per pattern")
p.code("100 queries, Zipfian", "100 queries, a few of them popular (executed)", '''
import random
from langchain_core.embeddings import DeterministicFakeEmbedding

queries = ["how do I reset my password"] * 40 + ["what is the refund policy"] * 25 + [f"where is my order {i}" for i in range(35)]
random.Random(0).shuffle(queries)
cache, hits, embedder = {}, 0, DeterministicFakeEmbedding(size=8)        # vectors from a hash, no model
for q in queries:
    key = ("embed-v3", q)                                                # the model version is part of the key
    if key in cache: hits += 1
    else: cache[key] = embedder.embed_query(q)
print(len(queries), "queries,", len(set(queries)), "distinct,", hits, "hits")
''', "37 distinct questions need 37 calls, so 63% of the calls are saved. Real traffic is **Zipfian** — a few questions dominate.")
p.code("The embedding cache, as the library", "The embedding cache, as the library spells it (executed)", '''
from langchain_classic.embeddings import CacheBackedEmbeddings
from langchain_classic.storage import InMemoryByteStore

class Counting(DeterministicFakeEmbedding):
    asked: list = []
    def embed_documents(self, texts): self.asked.extend(texts); return super().embed_documents(texts)
    def embed_query(self, text): self.asked.append(text); return super().embed_query(text)

base = Counting(size=8)
for title, kw in (("default", {}), ("query cache on", {"query_embedding_cache": True})):
    base.asked.clear()
    cached = CacheBackedEmbeddings.from_bytes_store(base, InMemoryByteStore(), namespace="embed-v3", key_encoder="sha256", **kw)
    for _ in range(3): cached.embed_documents(["a", "b"]); cached.embed_query("q")
    print(f"{title:15} sent to the model: {base.asked}")
''', "`namespace=` is the model-version half of the key. Queries are cached only when you ask for it.")
p.prog("The embedding cache, as the library", "Cache a node of the graph (executed)", '''
import time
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
    runs.append(s["scope"]); return {"docs": [f"document for {s['scope']}"]}

def build(key): return StateGraph(S).add_node("retrieve", retrieve, cache_policy=CachePolicy(ttl=60, key_func=key)).add_edge(START, "retrieve").compile(cache=InMemoryCache())
for title, key in (("key: question", lambda s: s["question"]), ("key: scope and question", lambda s: f"{s['scope']}|{s['question']}")):
    app = build(key); runs.clear()
    got = [app.invoke({"question": "salaries?", "scope": who})["docs"][0] for who in ("hr", "hr", "guest")]
    print(f"{title:24} guest gets: {got[-1]!r:24} node ran {len(runs)} times")
''', "With the question alone as the key, the guest receives the document of the HR user. That is the breach from the list above, in three lines. The default key contains the whole input of the node and is safe.")
p.code("Where the limit goes when the", "Where the limit goes when the graph is behind HTTP (executed)", '''
import asyncio
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from fastapi.testclient import TestClient
from pydantic import BaseModel
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import MessagesState
from fake import FakeChatModel

MODEL_CALLS = asyncio.Semaphore(20)                                  # the provider's limit, not the HTTP one
model = FakeChatModel(["Your order is on its way."])
async def agent(s):
    async with MODEL_CALLS:                                          # around the model call and nothing else
        return {"messages": [await model.ainvoke(s["messages"])]}
graph = StateGraph(MessagesState).add_node("agent", agent).add_edge(START, "agent").compile(checkpointer=InMemorySaver())

class ChatRequest(BaseModel):
    thread_id: str
    text: str
app = FastAPI()
@app.post("/chat")
async def chat(req: ChatRequest):
    cfg = {"configurable": {"thread_id": req.thread_id}}
    async def events():
        async for token, _ in graph.astream({"messages": [("human", req.text)]}, cfg, stream_mode="messages"):
            if token.content: yield f"data: {token.content}\\n\\n"
        yield "data: [DONE]\\n\\n"
    return StreamingResponse(events(), media_type="text/event-stream")

r = TestClient(app).post("/chat", json={"thread_id": "t1", "text": "Where is my order?"})
print(r.status_code, r.headers["content-type"], r.text.split("\\n\\n")[:8])
''', "The semaphore is in front of the model call; the HTTP server has no idea it exists. It limits **one process**. With four workers the sum is four times as large, so divide the limit or use a shared limiter.")
p.sub("65 hits, 35 misses", "63 hits, 37 misses")
p.sub("65%", "63%")
p.sub("Sixty-five percent", "Sixty-three percent")
p.sol("solution.py", '''
# load test without a provider: the limit at the model, a bounded queue, and a refusal that comes early
class Overloaded(Exception): pass

class Gate:
    def __init__(self, limit, max_waiting): self.sem, self.max_waiting, self.waiting = asyncio.Semaphore(limit), max_waiting, 0
    async def __aenter__(self):
        if self.waiting >= self.max_waiting: raise Overloaded
        self.waiting += 1
        try: await self.sem.acquire()
        finally: self.waiting -= 1
    async def __aexit__(self, *_): self.sem.release()

async def simulate(users, gate, provider_limit=5):
    active, stats = 0, {"ok": 0, "429": 0, "refused early": 0, "retrievals": 0}
    async def provider():
        nonlocal active
        if active >= provider_limit: stats["429"] += 1; return
        active += 1; await asyncio.sleep(.02); active -= 1; stats["ok"] += 1
    async def request():
        if gate is None: stats["retrievals"] += 1; return await provider()
        try:
            async with gate: stats["retrievals"] += 1; await provider()
        except Overloaded: stats["refused early"] += 1
    await asyncio.gather(*(request() for _ in range(users)))
    return stats

print("no gate:   ", asyncio.run(simulate(40, None)))
async def with_gate(): return await simulate(40, Gate(limit=5, max_waiting=20))
print("with gate: ", asyncio.run(with_gate()))
''', ["Without a gate 35 of 40 requests pay for the retrieval and then get a 429.", "With a gate 25 succeed, and 15 are refused before any work is done.", "The waiting line has a limit. An endless line only turns errors into timeouts.", "Return 503 with `Retry-After` for an early refusal, so that a client can wait."],
      body=["Simulate 40 users and a provider that allows 5 calls at once. First let everybody call the provider. Then put a gate with a limited waiting line in front, and compare: answers, 429 errors, early refusals and wasted retrievals."],
      requirements=["The limit is around the model call", "The waiting line is bounded", "Refusals happen before any paid work", "Four numbers for both versions"], hint="`asyncio.Semaphore` limits the active calls. Count the waiting ones yourself.")
p.save()
