from mk import *
p = Patch("7.7")
for t in ("Different questions that score high", "Same questions that score low", "Eight paraphrase pairs"): p.rec(t, REC)
p.prog("Eight paraphrase pairs", "The same trap without a model (executed)", '''
import math
from ragkit import Meaning
e = Meaning()
def sim(a, b): return sum(x * y for x, y in zip(e.embed_query(a), e.embed_query(b)))
SAME = [("where is my money", "when do I get a refund"), ("stop charging me", "cancel my subscription"), ("too many requests error", "rate limit exceeded"), ("my card was declined", "payment failed")]
DIFF = [("is retention 30 days", "is retention 90 days"), ("how do I cancel my annual plan", "how do I cancel my monthly plan"), ("can I store data in the EU region", "can I store data in the US region"), ("price of the Starter plan", "price of the Growth plan")]
for title, pairs in (("same question", SAME), ("other question", DIFF)): print(f"{title:15}", [round(sim(a, b), 2) for a, b in pairs])
print("limit  right hits  wrong answers")
for t in (.5, .7, .85, .95): print(f"{t:5}  {sum(sim(a, b) >= t for a, b in SAME):10}  {sum(sim(a, b) >= t for a, b in DIFF):13}")
''', "The pairs with the wrong answer score higher than the pairs with the right one. No limit can separate them.")
p.sol("solution.py", '''
# a semantic cache with a veto: numbers, names and scope must be equal, and a changed source clears the entry
import re, time
NAMES = {"starter", "growth", "enterprise", "eu", "us", "annual", "monthly"}
def details(q): w = re.findall(r"[a-z0-9.]+", q.lower()); return frozenset(x for x in w if x in NAMES or any(c.isdigit() for c in x)), bool({"not", "never", "without"} & set(w))
class Cache:
    def __init__(self, limit=.6, ttl=3600): self.limit, self.ttl, self.rows = limit, ttl, []
    def get(self, q, tenant, now):
        hits = [(sim(q, r["q"]), r) for r in self.rows if r["tenant"] == tenant and now - r["at"] < self.ttl and details(q) == details(r["q"])]
        s, r = max(hits, key=lambda x: x[0], default=(0, None)); return r["answer"] if s >= self.limit else None
    def put(self, q, answer, sources, tenant, now): self.rows.append({"q": q, "answer": answer, "sources": set(sources), "tenant": tenant, "at": now})
    def source_changed(self, i): n = len(self.rows); self.rows = [r for r in self.rows if i not in r["sources"]]; return n - len(self.rows)

def test(veto):
    right = wrong = 0
    for pairs, same in ((SAME, True), (DIFF, False)):
        for a, b in pairs:
            hit = sim(a, b) >= .6 and (not veto or details(a) == details(b)); right += hit and same; wrong += hit and not same
    return {"right hits": right, "wrong answers": wrong}
print("similarity only:", test(False)); print("with the veto  :", test(True))
c = Cache(); c.put("is retention 90 days", "Yes.", ["data-retention"], "acme", now=0)
for title, q, t, now in (("same question", "is the retention 90 days?", "acme", 10), ("other number", "is retention 30 days", "acme", 10), ("other tenant", "is retention 90 days", "globex", 10), ("too old", "is retention 90 days", "acme", 4000)):
    print(f"{title:14} {c.get(q, t, now)}")
print("source changed, entries removed:", c.source_changed("data-retention"))
''', ["The veto compares what similarity cannot see: numbers, plan names, regions and negations.", "The list of names belongs to the product. A new plan that is not in it brings the error back, so test the list.", "Tenant, age and source are checked as well. They cost nothing.", "If one wrong answer is expensive, use the exact cache (4.3) and leave this one out."],
      body=["Add a veto to a semantic cache: the numbers, the names of plans and regions, and negations must be equal. Compare the hits with and without it. Entries expire, belong to one tenant, and disappear if their source changes."],
      requirements=["Right hits and wrong answers, with and without the veto", "Tenant and age", "Deletion by source"], hint="Compare the set of decisive words before you compare the meaning.")
p.save()
