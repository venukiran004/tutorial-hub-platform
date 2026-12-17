from mk import *
p = Patch("6.7")
for t in ("Reranking 20 candidates", "Natural queries whose rank", "And more candidates do not", "Varying fetch"): p.rec(t, REC)
p.prog("Reranking 20 candidates", "The second stage, without a model (executed)", '''
from ragkit import BY_ID, EXACT, NATURAL, PairScore, ids, make_store, score
store, pair = make_store(), PairScore()
def dense(q, k=5): return ids(store.similarity_search(q, k=k))
def rerank(q, found, k=5):
    s = pair.score([(q, BY_ID[i].page_content) for i in found])
    return [i for _, i in sorted(zip(s, found), key=lambda x: -x[0])][:k]
q = "dead-letter queue"
print("first stage:", dense(q), "| right one at place", dense(q, 25).index("api-webhooks") + 1); print("reranked   :", rerank(q, dense(q, 20)))
for title, f in (("dense", dense), ("with stage two", lambda x: rerank(x, dense(x, 20)))): print(f"{title:15} exact {score(f, EXACT)}   ordinary {score(f, NATURAL)}")
''', "`PairScore` is a simple rule and no model. It repairs the exact terms and damages a few ordinary questions.")
p.prog("Natural queries whose rank", "Which questions got worse (executed)", '''
def place(found, good): return next((i for i, x in enumerate(found, 1) if x in good), None)
for q, good in NATURAL:
    a, b = place(dense(q, 20), good), place(rerank(q, dense(q, 20), 20), good)
    if a != b: print(f"{q:36} {a} -> {b}")
''', "Always print this list. The average does not show that a good answer was moved down.")
p.code("The same two stages as stock", "The same two stages as stock components (executed)", '''
from langchain_classic.retrievers import ContextualCompressionRetriever            # pip install langchain-classic
from langchain_classic.retrievers.document_compressors import CrossEncoderReranker
two_stage = ContextualCompressionRetriever(base_compressor=CrossEncoderReranker(model=PairScore(), top_n=3),
                                           base_retriever=store.as_retriever(search_kwargs={"k": 20}))
print(ids(two_stage.invoke("WebAuthn")))
# a real model:  HuggingFaceCrossEncoder(model_name="BAAI/bge-reranker-base") in place of PairScore()
# a service:     CohereRerank(model="...", top_n=3) from langchain_cohere in place of CrossEncoderReranker(...)
''', "`k=20` on the base retriever and `top_n=3` on the compressor — this section’s dial, as two arguments. `PairScore` fits because it implements `BaseCrossEncoder` from `langchain_core`.")
p.sol("solution.py", '''
# rerank only when it helps: a rule, a margin, and the check that nobody lost
from ragkit import PUBLIC, words
def rare(q): return any(0 < sum(w in words(d.page_content) for d in PUBLIC) <= 2 and (any(c in w for c in "-.0123456789") or len(words(q)) <= 3) for w in words(q))
def always(q): return rerank(q, dense(q, 20))
def routed(q): return rerank(q, dense(q, 20)) if rare(q) else dense(q)
def careful(q, margin=1.0):                                                      # the second stage must be clearly better to replace the first place
    found = dense(q, 20); s = dict(zip(found, pair.score([(q, BY_ID[i].page_content) for i in found]))); best = max(found, key=s.get)
    return [best, *[i for i in found if i != best]][:5] if s[best] - s[found[0]] >= margin else found[:5]

print(f"{'':10} exact MRR  ordinary MRR  worse than dense  pairs per question")
for name, f in (("dense", dense), ("always", always), ("routed", routed), ("careful", careful)):
    pair.pairs = 0; e, o = score(f, EXACT)[1], score(f, NATURAL)[1]; n = pair.pairs / 22
    worse = sum((place(f(q), g) or 99) > (place(dense(q), g) or 99) for q, g in EXACT + NATURAL)
    print(f"{name:10} {e:9.2f}  {o:12.2f}  {worse:16}  {n:18.1f}")
''', ["“Worse than dense” counts single questions. A change should have a small number there, even if the average rises.", "The route saves most of the cost, because ordinary questions never reach the second stage.", "The rule and the margin were written while looking at these questions, so confirm them with others."],
      body=["Compare four strategies: no second stage, always, only for questions with a rare term, and only with a clear margin. Report for each one the two groups, the cost, and how many questions became worse."],
      requirements=["Number of questions that got worse", "Cost in scored pairs", "Two rules for when to rerank"], hint="Compare the place of the right document before and after, question by question.")
p.save()
