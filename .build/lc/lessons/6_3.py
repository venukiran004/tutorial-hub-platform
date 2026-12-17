from mk import *
p = Patch("6.3")
p.rec("The implementation", REC); p.rec("The same three terms under both", REC); p.rec("Six settings, six identical", REC); p.rec("Both query classes", REC)
p.prog("The implementation", "The complete class, and its check against rank_bm25 (executed)", '''
import math
import numpy as np
from rank_bm25 import BM25Okapi
from ragkit import EXACT, NATURAL, PUBLIC, ids, score, words

class BM25:
    def __init__(self, texts, k1=1.5, b=.75, tok=words):
        self.docs, self.k1, self.b, self.tok = [tok(t) for t in texts], k1, b, tok
        self.N, self.avgdl = len(texts), sum(map(len, self.docs)) / len(texts)
        self.df = {}
        for d in self.docs:
            for t in set(d): self.df[t] = self.df.get(t, 0) + 1
    def idf(self, t): n = self.df.get(t, 0); return math.log((self.N - n + .5) / (n + .5) + 1)
    def score(self, query, i):
        d, total = self.docs[i], 0.0
        for t in self.tok(query):
            f = d.count(t)
            total += self.idf(t) * f * (self.k1 + 1) / (f + self.k1 * (1 - self.b + self.b * len(d) / self.avgdl)) if f else 0
        return total
    def scores(self, query): return [self.score(query, i) for i in range(self.N)]

texts = [d.page_content for d in PUBLIC]; bm, lib = BM25(texts), BM25Okapi([words(t) for t in texts])
for t in ("idempotency-key", "header", "the"): print(f"{t:16} df {bm.df[t]:2}   idf here {bm.idf(t):.3f}   in rank_bm25 {lib.idf[t]:.3f}")
q = "Idempotency-Key header"; a, b = bm.scores(q), lib.get_scores(words(q))
print("best:", PUBLIC[int(np.argmax(a))].id, "| documents above zero:", sum(x > 0 for x in a), "of", bm.N, "| correlation", round(float(np.corrcoef(a, b)[0, 1]), 4))
''', "The rare word is worth more than the common one. The two formulas for IDF agree on rare words and differ on common ones.")
p.code("Two documents, one query term", "Two documents, one query term (executed)", '''
for title, two in (("term in 1 of 2", ["the cat sat", "the dog ran"]), ("term in 2 of 2", ["the cat sat", "the dog sat"])):
    lib2, mine = BM25Okapi([t.split() for t in two]), BM25(two, tok=str.split)
    n = mine.df["sat"]; raw = math.log((2 - n + .5) / (n + .5))
    print(f"{title}: raw Okapi idf {raw:.4f} | rank_bm25 uses {lib2.idf['sat']:.4f}, scores {[round(float(x), 4) for x in lib2.get_scores(['sat'])]} | idf here {mine.idf('sat'):.4f}")
''', "In the first case one document plainly contains the word and both score zero.")
p.code("A constructed corpus where k1", "A constructed corpus where k1 does reorder (executed)", '''
for k1 in (0.0, 1.5, 100.0):
    s = BM25(["alpha b c d e", "alpha alpha alpha alpha alpha"], k1=k1, b=0, tok=str.split).scores("alpha")
    print(f"k1={k1:<6} once {s[0]:.4f}   five times {s[1]:.4f}   ratio {s[1] / s[0]:.2f}")
''', "At `k1=0` repetition is worth nothing; as `k1` grows it saturates toward 5×.")
p.code("BM25Retriever, and where it stops", "BM25Retriever, and the default that hurts (executed)", '''
from langchain_community.retrievers import BM25Retriever
default = BM25Retriever.from_documents(PUBLIC, k=3)                              # splits at spaces and nothing else
better = BM25Retriever.from_documents(PUBLIC, k=3, preprocess_func=words)        # lower case, no punctuation, keeps api-version together
for q in ("saml 2.0", "webauthn", "Retry-After"): print(f"{q:12} default {ids(default.invoke(q))[:2]}   own words {ids(better.invoke(q))[:2]}")
for title, r in (("default", default), ("own words", better)): print(f"{title:10} exact {score(lambda q: ids(r.invoke(q)), EXACT, 3)}  ordinary {score(lambda q: ids(r.invoke(q)), NATURAL, 3)}")
''', "**The default tokeniser splits on spaces only**, so “refund,” and “Refund” are other words than “refund”. `BM25Retriever` also keeps all documents in memory. For millions of documents use the keyword search of OpenSearch or PostgreSQL.")
p.sol("solution.py", '''
# an inverted index: score only the documents that contain a word, refuse to rank a tie of zeros, and allow updates
from collections import Counter, defaultdict
class Index:
    def __init__(self, k1=1.5, b=.75): self.k1, self.b, self.post, self.len = k1, b, defaultdict(dict), {}
    def add(self, i, text):
        self.remove(i); c = Counter(words(text)); self.len[i] = sum(c.values())
        for t, f in c.items(): self.post[t][i] = f
    def remove(self, i):
        if self.len.pop(i, None) is not None:
            for t in [t for t, d in self.post.items() if i in d]: del self.post[t][i]
    def search(self, q, k=5):
        n, avg, s = len(self.len), sum(self.len.values()) / len(self.len), defaultdict(float); self.touched = 0
        for t in words(q):
            found = self.post.get(t, {}); idf = math.log((n - len(found) + .5) / (len(found) + .5) + 1)
            for i, f in found.items():
                self.touched += 1; s[i] += idf * f * (self.k1 + 1) / (f + self.k1 * (1 - self.b + self.b * self.len[i] / avg))
        return sorted(((v, i) for i, v in s.items()), key=lambda x: (-x[0], x[1]))[:k]

ix = Index()
for d in PUBLIC: ix.add(d.id, d.page_content)
same = all(abs(v - bm.score(q, [d.id for d in PUBLIC].index(i))) < 1e-9 for q, _ in EXACT for v, i in ix.search(q))
print("same scores as the simple class:", same)
for q in ("Retry-After", "I forgot my password"): r = ix.search(q); print(f"{q:22} {[i for _, i in r]}  documents touched: {ix.touched} of {len(PUBLIC)}")
ix.add("new", "Salesforce connector."); print("after an update:", [i for _, i in ix.search("salesforce")], end=" "); ix.remove("new"); print("after a delete:", ix.search("salesforce"))
''', ["The index touches only documents with a word of the question. That is why keyword search is fast for millions of texts.", "Without a common word the result is empty. An honest empty list is better than a ranking of zeros, and fusion needs that (6.5).", "Ties are broken by the id, so the result is the same in every run."],
      body=["Build BM25 with an inverted index. It scores only documents that contain a word, returns an empty list if no word matches, and allows adding and removing. Check the scores against the simple class."],
      requirements=["Same scores as the simple version", "Empty result instead of a tie of zeros", "Add, replace and remove", "Count how many documents were touched"], hint="For each word store `{document: frequency}`.")
p.save()
