from mk import *
p = Patch("6.9")
p.code("One query, worked through", "One query, worked through (executed)", '''
import math
def metrics(found, good, k=5):
    hit = [int(i in good) for i in found[:k]]
    dcg = sum(h / math.log2(i + 2) for i, h in enumerate(hit)); best = sum(1 / math.log2(i + 2) for i in range(min(k, len(good))))
    return {"recall": sum(hit) / len(good), "precision": sum(hit) / k, "rr": next((1 / (i + 1) for i, h in enumerate(hit) if h), 0), "ndcg": dcg / best}
found = ["data-retention", "data-deletion", "auth-session", "ops-backup", "data-audit"]; good = {"data-deletion", "data-retention"}
print("hits:", [int(i in good) for i in found]); print({k: round(v, 3) for k, v in metrics(found, good).items()})
''', "NDCG is 1.000 because both relevant documents are already in the best possible positions.")
p.code("Two rankings, two relevant", "Two rankings, two relevant documents (executed)", '''
for title, ranked in (("first and fifth", ["A", "x", "y", "z", "B"]), ("first only", ["A", "x", "y", "z", "w"])):
    print(f"{title:16}", {k: round(v, 3) for k, v in metrics(ranked, {"A", "B"}).items()})
''', "**MRR is identical** for both. Only recall and NDCG saw the difference.")
p.code("Computing what is achievable", "Computing what is achievable (executed)", '''
from ragkit import EXACT, NATURAL, ids, make_store
labels = [len(g) for _, g in NATURAL]; store = make_store()
ceiling = sum(min(n, 5) / 5 for n in labels) / len(labels)
measured = sum(metrics(ids(store.similarity_search(q, k=5)), g)["precision"] for q, g in NATURAL) / len(NATURAL)
print("right documents per question:", {n: labels.count(n) for n in sorted(set(labels))}); print(f"highest possible precision@5: {ceiling:.3f}   measured: {measured:.3f}")
''', "The measured value **is** the ceiling.")
p.norun("And the four names these have", "And the four names these have in a RAG-evaluation library", '''
# pip install ragas                       the names and the import path change between versions: check the one you install
from ragas import evaluate
from ragas.metrics import answer_relevancy, context_precision, context_recall, faithfulness

evaluate(dataset, metrics=[context_recall, context_precision, faithfulness, answer_relevancy])
''', "The first two are this lesson’s metrics renamed; the last two score the **answer**, with a model as the judge. Not executed here.")
p.sol("solution.py", '''
# is the difference real? a paired bootstrap over the questions, and the ceiling of every metric
import random
from ragkit import BY_ID, PairScore
pair = PairScore(); CASES = NATURAL + EXACT
def dense(q): return ids(store.similarity_search(q, k=5))
def two(q):
    f = ids(store.similarity_search(q, k=20)); return [i for _, i in sorted(zip(pair.score([(q, BY_ID[i].page_content) for i in f]), f), key=lambda x: -x[0])][:5]
def rows(f, cases): return [metrics(f(q), g) for q, g in cases]
def interval(a, b, key, rounds=2000, rng=random.Random(0)):
    d = [y[key] - x[key] for x, y in zip(a, b)]; means = sorted(sum(rng.choice(d) for _ in d) / len(d) for _ in range(rounds))
    return sum(d) / len(d), means[int(.025 * rounds)], means[int(.975 * rounds)]
for title, cases in (("all questions", CASES), ("ordinary", NATURAL), ("exact terms", EXACT)):
    m, lo, hi = interval(rows(dense, cases), rows(two, cases), "rr")
    print(f"{title:14} MRR {m:+.3f}   95% between {lo:+.3f} and {hi:+.3f}   {'clear' if lo * hi > 0 else 'not clear'}")
print("ceilings:", {k: round(sum(metrics(sorted(g) + ["x"] * 5, g)[k] for _, g in CASES) / len(CASES), 3) for k in ("recall", "precision", "rr", "ndcg")})
''', ["The questions are drawn again with both results together. That is what “paired” means, and it makes the interval narrower.", "The average over all questions hides that one group gains and the other one loses.", "A perfect ranking gives the ceiling of each metric. Only precision is far below 1."],
      body=["Compare two retrievers with a paired bootstrap: the mean difference in MRR with a 95% interval, for all questions and for each group. Then compute the ceiling of every metric with a perfect ranking."],
      requirements=["Paired differences", "An interval and a verdict", "Each group on its own", "Ceilings from a perfect ranking"], hint="Draw questions with replacement, and average the differences.")
p.save()
