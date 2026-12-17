from mk import *
p = Patch("6.5")
p.rec("The whole implementation", REC); p.rec("And measured on this corpus", REC); p.rec("Natural queries, MRR", REC)
p.prog("The whole implementation", "The same function at work (executed)", '''
from rank_bm25 import BM25Okapi
from ragkit import EXACT, NATURAL, PUBLIC, ids, make_store, score, words
store, bm = make_store(), BM25Okapi([words(d.page_content) for d in PUBLIC])
def dense(q, k=10): return ids(store.similarity_search(q, k=k))
def keyword(q, k=10, honest=False):
    s = bm.get_scores(words(q)); order = sorted(range(len(s)), key=lambda i: -s[i])[:k]
    return [PUBLIC[i].id for i in order if s[i] > 0 or not honest]
def rrf(lists, k=60, weights=None):
    total = {}
    for w, ranked in zip(weights or [1] * len(lists), lists):
        for place, i in enumerate(ranked, 1): total[i] = total.get(i, 0) + w / (k + place)
    return sorted(total, key=lambda i: -total[i])
q = "Idempotency-Key header"
print("dense  ", dense(q, 3)); print("keyword", keyword(q, 3)); print("fused  ", rrf([dense(q), keyword(q)])[:3])
''', "No score appears in `rrf`, only places.")
p.code("The ratio between rank 1", "The ratio between rank 1 and rank 2 (executed)", '''
for k in (0, 1, 10, 60, 600): print(f"k={k:<4} first {1 / (k + 1):.6f}   second {1 / (k + 2):.6f}   ratio {(k + 2) / (k + 1):.3f}")
''', "Small k makes one retriever's top pick decisive; large k flattens toward a vote count.")
p.prog("Natural queries, MRR", "Fusion against its parts (executed)", '''
table = {"dense": dense, "keyword": keyword, "fused": lambda q: rrf([dense(q), keyword(q)]), "fused 5:1": lambda q: rrf([dense(q), keyword(q)], weights=[5, 1]),
         "fused, no zeros": lambda q: rrf([dense(q), keyword(q, honest=True)])}
print(f"{'':16} ordinary MRR   exact MRR")
for name, f in table.items(): print(f"{name:16} {score(f, NATURAL)[1]:12.3f}   {score(f, EXACT)[1]:9.3f}")
''', "The last row drops documents without a matching word before the fusion. That removes one cause and not all of them: “do” and “you” still match.")
p.sol("solution.py", '''
# choose the fusion on one half of the questions, and test the choice on the other half
import random
pool = [(q, g, "ordinary") for q, g in NATURAL] + [(q, g, "exact") for q, g in EXACT]
options = {(k, w, h): (lambda q, k=k, w=w, h=h: rrf([dense(q), keyword(q, honest=h)], k, [w, 1])) for k in (1, 10, 60) for w in (1, 3, 10) for h in (False, True)}
def weakest(f, cases): return min(score(f, [(q, g) for q, g, c in cases if c == group])[1] for group in ("ordinary", "exact"))     # the weaker group counts
gaps, chosen = [], []
for seed in range(20):
    rng = random.Random(seed); cases = pool[:]; rng.shuffle(cases)
    a = [c for g in ("ordinary", "exact") for c in [x for x in cases if x[2] == g][::2]]; b = [c for c in cases if c not in a]
    best = max(options, key=lambda o: weakest(options[o], a)); chosen.append(best); gaps.append(weakest(options[best], a) - weakest(options[best], b))
print("most frequent choice (k, weight, no zeros):", max(set(chosen), key=chosen.count), "| different choices in 20 splits:", len(set(chosen)))
print(f"score on the half that chose it minus score on the other half: {sum(gaps) / len(gaps):+.3f} on average")
best = max(set(chosen), key=chosen.count)
print("against the parts:", {n: round(weakest(f, pool), 2) for n, f in (("dense", dense), ("keyword", keyword), ("chosen", options[best]))})
''', ["The weaker group decides. An average would let a good group hide a bad one.", "The choice is tested on questions that it has not seen. The difference between the halves is what tuning on your own test set hides from you.", "Compare with both parts. A fusion that is below the better part on every group is not worth its cost."],
      body=["Choose `k`, the weight and the treatment of zeros on one half of the questions, and test the choice on the other half. Repeat it for 20 random splits. Use the weaker group as the score."],
      requirements=["Choice and test on different questions", "The weaker of the two groups counts", "A comparison with each part alone"], hint="`min` over the two groups is the score.")
p.save()
