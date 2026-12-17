from mk import *
p = Patch("6.2")
p.rec("The whole of a vector search", REC); p.rec("The same retriever, measured twice", REC); p.rec("Three queries, one of them", REC)
p.prog("The whole of a vector search", "The same by hand, against the library (executed)", '''
import math
from ragkit import EXACT, NATURAL, PUBLIC, UNANSWERABLE, Meaning, ids, make_store, score
e, store, q = Meaning(), make_store(), "how many calls can I make before being throttled"
v = e.embed_query(q)
def cosine(x, y): return sum(a * b for a, b in zip(x, y)) / (math.sqrt(sum(a * a for a in x)) * math.sqrt(sum(b * b for b in y)))
mine = sorted(((cosine(v, e.embed_query(d.page_content)), d.id) for d in PUBLIC), reverse=True)
theirs = store.similarity_search_with_score(q, k=len(PUBLIC))
for s, i in mine[:3]: print(f"{i:16} {s:.4f}")
print("largest difference from the library:", f"{max(abs(a - b) for (a, _), (_, b) in zip(mine, theirs)):.0e}", "| same first three:", [i for _, i in mine[:3]] == [d.id for d, _ in theirs[:3]])
''', "A loop, a division and a sort. There is nothing else inside.")
p.prog("Three queries, one of them", "It always returns k (executed)", '''
for q in ("how many calls can I make before being throttled", "Idempotency-Key", "what is the airspeed of a swallow"):
    d, s = store.similarity_search_with_score(q, k=1)[0]; print(f"{s:.2f}  {d.id:16} {q}")
print("documents returned for five unanswerable questions:", [len(store.similarity_search(q, k=5)) for q in UNANSWERABLE])
''', "The second line is a wrong result and the third a question without any answer. Neither score says so.")
p.sol("solution.py", '''
# sort failures into classes, because each class needs another cure
from ragkit import words
words_of = {d.id: set(words(d.page_content)) for d in PUBLIC}
def rank(q, good, k=25): return next((i for i, x in enumerate(ids(store.similarity_search(q, k=k)), 1) if x in good), None)
def diagnose(q, good):
    if not good: return "no answer in the corpus -> a guard that can say no (7.1)"
    r = rank(q, good)
    if r == 1: return "fine"
    exact = all(any(w in words_of[g] for g in good) for w in words(q))
    if exact: return f"rank {r}: the exact word is in the text -> keyword search (6.3)"
    if r and r <= 20: return f"rank {r}: found but too low -> rerank (6.7)"
    return f"rank {r}: not found -> rewrite the question or improve the text (7.2)"
cases = [*NATURAL[:3], *EXACT[:4], EXACT[5], ("I want out", {"bill-cancel-sub"}), ("make the mails stop", {"api-webhooks"}), (UNANSWERABLE[0], set())]
for q, good in cases: print(f"{q:36} {diagnose(q, good)}")
''', ["The class decides the cure. A reranker cannot help a document that was not found, and keyword search cannot help a question in other words.", "The check for exact words needs no model. It is a cheap first step for every failed question in your log."],
      body=["Write `diagnose(question, right_documents)` that sorts a question into a class: fine, exact word, too low, not found, no answer in the corpus. Name the cure for each class."],
      requirements=["Five classes", "The rank is part of the message", "No model call"], hint="First check whether there is an answer at all, then the rank, then the words.")
p.save()
