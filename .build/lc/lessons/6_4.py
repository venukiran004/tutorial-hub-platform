from mk import *
p = Patch("6.4")
for t in ("Two retrievers, two query classes", "Surviving terms, per query", "Both distributions, one query"): p.rec(t, REC)
p.prog("Surviving terms, per query", "The magnitude says nothing (executed)", '''
from rank_bm25 import BM25Okapi
from ragkit import EXACT, NATURAL, PUBLIC, ids, make_store, score, words
store, bm = make_store(), BM25Okapi([words(d.page_content) for d in PUBLIC])
known = {w for d in PUBLIC for w in words(d.page_content)}
right = dict(NATURAL + EXACT)
print(f"{'question':36} best score  above 0  right?  words that matched")
for q in ("Retry-After", "mTLS", "stop my plan renewing", "how long do you keep my information", "I forgot my password"):
    s = bm.get_scores(words(q)); top = PUBLIC[max(range(len(s)), key=lambda i: s[i])].id
    print(f"{q:36} {max(s):10.2f}  {sum(x > 0 for x in s):7}  {'yes' if top in right[q] else 'no':6}  {[w for w in words(q) if w in known]}")
''', "The last question matched nothing, and the argmax still names a document.")
p.prog("Both distributions, one query", "What a weighted sum does (executed)", '''
def dense_scores(q): return {d.id: s for d, s in store.similarity_search_with_score(q, k=len(PUBLIC))}
def weighted(q, w, normalise=False):
    a, b = dense_scores(q), dict(zip(ids(PUBLIC), bm.get_scores(words(q))))
    if normalise: a, b = ({i: (v - min(x.values())) / ((max(x.values()) - min(x.values())) or 1) for i, v in x.items()} for x in (a, b))
    return sorted(a, key=lambda i: -(w * a[i] + (1 - w) * b[i]))
print("weight of dense   exact MRR   ordinary MRR   (scores added as they are | scaled to 0..1)")
for w in (0, .3, .5, .7, 1):
    r = [score(lambda q: weighted(q, w, n), qs)[1] for qs in (EXACT, NATURAL) for n in (False, True)]
    print(f"{w:15}   {r[0]:.2f} | {r[1]:.2f}   {r[2]:.2f} | {r[3]:.2f}")
''', "The best weight depends on the kind of question. It is also tuned on the questions that it is measured with, so the table is too friendly.")
p.code("The hybrid retriever", "The hybrid retriever (executed)", '''
from langchain_classic.retrievers import EnsembleRetriever                        # pip install langchain-classic
from langchain_community.retrievers import BM25Retriever
keyword = BM25Retriever.from_documents(PUBLIC, k=5, preprocess_func=words)
hybrid = EnsembleRetriever(retrievers=[store.as_retriever(search_kwargs={"k": 5}), keyword], weights=[.5, .5])
for title, r in (("dense", store.as_retriever(search_kwargs={"k": 5})), ("keyword", keyword), ("hybrid", hybrid)):
    print(f"{title:8} exact {score(lambda q: ids(r.invoke(q)), EXACT)}   ordinary {score(lambda q: ids(r.invoke(q)), NATURAL)}")
''', "Those weights apply to reciprocal-rank contributions, not to the raw scores. The pairs are recall@5 and MRR.")
p.sol("solution.py", '''
# a hybrid that asks each retriever whether it has anything to say
from langchain_core.retrievers import BaseRetriever
import re
class Honest(BaseRetriever):
    """Keyword results count only for rare words. Without one, the vector search answers alone."""
    docs: list; dense: object; code_like: bool = False; k: int = 5
    @staticmethod
    def is_code(w, query): original = re.search(re.escape(w), query, re.I)[0]; return bool(re.search(r"[-_\\d]|[a-z][A-Z]|[A-Z]{2}", original))    # API-Version, 2.0, WebAuthn, SAML
    def _get_relevant_documents(self, query, *, run_manager):
        have = {d.id: set(words(d.page_content)) for d in self.docs}
        hits = [w for w in set(words(query)) if 0 < sum(w in h for h in have.values()) <= 2 and (not self.code_like or self.is_code(w, query))]
        by_word = sorted((d for d in self.docs if any(w in have[d.id] for w in hits)), key=lambda d: -sum(w in have[d.id] for w in hits))
        return list({d.id: d for d in [*by_word, *self.dense.invoke(query)]}.values())[:self.k]

d5 = store.as_retriever(search_kwargs={"k": 5})
honest, strict = Honest(docs=PUBLIC, dense=d5), Honest(docs=PUBLIC, dense=d5, code_like=True)
for title, r in (("hybrid, always both", hybrid), ("rare words", honest), ("rare and code-like", strict)):
    print(f"{title:20} exact {score(lambda q: ids(r.invoke(q)), EXACT)}   ordinary {score(lambda q: ids(r.invoke(q)), NATURAL)}")
worse = [q for q, good in NATURAL if ids(honest.invoke(q))[0] not in good]
print("worse with rare words:", worse[:3], "and", len(worse) - 3, "more")
''', ["The keyword side is asked only if the question contains a word that occurs in one or two documents. That is not enough: “long” and “card” are rare in a small corpus, and unimportant.", "The second rule also asks how the word looks: a hyphen, a digit, or capital letters inside. People write identifiers like this, and dense search cannot read them.", "Both rules were written while looking at these questions. Use other questions to confirm them."],
      body=["Write a hybrid retriever in which the keyword side may answer only if it has a rare word to offer. Compare it with the fusion that always uses both, and name the questions that got worse."],
      requirements=["A rule without any score comparison", "Both groups of questions", "The names of the questions that got worse"], hint="Count in how many documents a word occurs.")
p.save()
