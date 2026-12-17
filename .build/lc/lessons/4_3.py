from mk import *
p = Patch("4.3")
p.code("Setting a cache and hitting it", "Setting a cache and hitting it (executed)", '''
import os, re, tempfile
from langchain_core.caches import InMemoryCache
from langchain_core.globals import set_llm_cache
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from fake import FakeChatModel

model = FakeChatModel(["an answer"])
chain = ChatPromptTemplate.from_messages([("system", "You are terse."), ("human", "{q}")]) | model | StrOutputParser()
set_llm_cache(InMemoryCache())
for q in ("what is LCEL?", "what is LCEL?", "what is LCEL? "):
    chain.invoke({"q": q}); print(f"{q!r:18} model calls so far: {len(model.seen)}")
''', "The key is the full prompt together with the model and its parameters, so anything that changes them changes the key.")
p.code("The same question, ten ways", "The same question, ten ways (executed)", '''
QUERIES = ["how do I reset my password", "how do I reset my password", "How do I reset my password?", "how do i reset my password ", "How do I reset my password?",
           "HOW DO I RESET MY PASSWORD", "how do I reset my old password", "how can I reset my password please", "how to reset my password", "I forgot my login details"]
def words(s): return set(re.findall(r"[a-z]+", s.lower()))
def similar(a, b): return len(words(a) & words(b)) / len(words(a) | words(b))
def hits(same):
    seen, n = [], 0
    for q in QUERIES:
        if any(same(q, s) for s in seen): n += 1
        else: seen.append(q)
    return n
print("exact match  :", f"{hits(lambda a, b: a == b) / len(QUERIES):.0%}")
for t in (.9, .7, .5): print("threshold", t, ":", f"{hits(lambda a, b: similar(a, b) >= t) / len(QUERIES):.0%}")
''', "Looser matching buys hits, monotonically. That is the attractive half. The similarity here is word overlap; a semantic cache uses embeddings and has the same problem.")
p.code("The cache backends", "One cache for this process, one for this machine, and no cache at all (executed)", '''
from langchain_core.caches import BaseCache
from langchain_community.cache import SQLiteCache
path = os.path.join(tempfile.mkdtemp(), "cache.db")
a, b = FakeChatModel(["an answer"]), FakeChatModel(["an answer"])
set_llm_cache(SQLiteCache(database_path=path)); a.invoke("hello")
set_llm_cache(SQLiteCache(database_path=path)); b.invoke("hello")                # a second process would see the same file
print("SQLite:", len(a.seen), "call, then", len(b.seen))

private = FakeChatModel(["an answer"], cache=False)                              # never cached, whatever the global says
own = FakeChatModel(["an answer"], cache=InMemoryCache())                        # its own cache, not the global one
for m in (private, own): m.invoke("hello"); m.invoke("hello")
print("cache=False:", len(private.seen), "calls | its own cache:", len(own.seen))
set_llm_cache(None)
# several machines: langchain_redis.RedisCache (exact) and RedisSemanticCache (by similarity)
''', "**The global cache applies to every model in the process.** Set `cache=` on the model instead, so that a personal or a creative call is never cached by accident.")
p.sol("solution.py", '''
# a cache for answers that is safe by construction: the scope is part of the key, entries expire, wrong hits are measured
import hashlib, json, time
class AnswerCache:
    def __init__(self, ttl): self.ttl, self.data, self.stats = ttl, {}, {"hit": 0, "miss": 0}
    def key(self, question, *, tenant, user=None, index_version, prompt_version):
        parts = {"q": " ".join(question.lower().split()).rstrip("?!. "), "t": tenant, "u": user, "i": index_version, "p": prompt_version}
        return hashlib.sha256(json.dumps(parts, sort_keys=True).encode()).hexdigest()
    def get(self, make, question, now=None, **scope):
        now, k = now if now is not None else time.time(), self.key(question, **scope)
        if k in self.data and now - self.data[k][0] < self.ttl: self.stats["hit"] += 1; return self.data[k][1]
        self.stats["miss"] += 1; self.data[k] = (now, make()); return self.data[k][1]

cache, made = AnswerCache(ttl=3600), []
def ask(q, now=0, **scope): return cache.get(lambda: made.append(q) or f"answer {len(made)}", q, now, **{"tenant": "acme", "index_version": 7, "prompt_version": 3, **scope})
for title, kw in (("first", {}), ("other spelling", {"q": "Refund  policy"}), ("other tenant", {"tenant": "globex"}), ("new documents", {"index_version": 8}), ("after two hours", {"now": 7200})):
    print(f"{title:16}", ask(kw.pop("q", "refund policy?"), **kw))
print(cache.stats, f"| normalised hit rate on the ten queries: {hits(lambda a, b: cache.key(a, tenant='', index_version=0, prompt_version=0) == cache.key(b, tenant='', index_version=0, prompt_version=0)):}0%")

PAIRS = [("reset my password", "reset my username", False), ("cancel my order", "cancel my account", False), ("how do I add a user", "how do I add a payment method", False),
         ("refund policy", "what is the refund policy", True), ("reset my password", "how do I reset my password", True)]
for t in (.4, .5, .7): print(f"threshold {t}: wrong hits {sum(similar(a, b) >= t and not same for a, b, same in PAIRS)} of 3, right hits {sum(similar(a, b) >= t and same for a, b, same in PAIRS)} of 2")
''', ["Tenant, index version and prompt version are part of the key. A new version of the documents needs no deletion.", "Normalising upper case, spaces and the final question mark is safe, and it already finds the five repeats of the ten.", "At 0.5 all three dangerous pairs match and only one of the two good ones. No threshold separates them.", "Measure wrong hits with labelled pairs before you turn on a semantic cache."],
      body=["Write an answer cache that cannot give one tenant the answer of another, that forgets old answers when the documents change, and that expires. Then measure the wrong hits of a similarity cache on labelled pairs."],
      requirements=["Scope and versions are in the key", "Safe normalisation only", "An expiry time that you can test without waiting", "Wrong hits **and** right hits for three thresholds"], hint="Pass `now` as an argument. Then the test needs no clock.")
p.save()
