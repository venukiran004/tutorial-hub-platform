from mk import *
p = Patch("5.8")
for t in ("14 natural queries", "8 rare exact terms", "Four documents about"): p.rec(t, REC)
p.prog("8 rare exact terms", "The same comparison without a model (executed)", '''
from ragkit import EXACT, NATURAL, PUBLIC, ids, make_store, score
store = make_store()
def dense(q, k=5): return ids(store.similarity_search(q, k=k))
for title, queries in (("ordinary questions", NATURAL), ("exact terms", EXACT)):
    r, m = score(dense, queries); print(f"{title:20} recall@5 {r:.3f}   MRR {m:.3f}")
for q, good in EXACT:
    got = dense(q); rank = next((i for i, x in enumerate(got, 1) if x in good), None)
    print(f"  {q:18} rank {rank or '-':2}  {got[:3]}")
''', "The same picture: good for ordinary questions, unreliable for exact terms. The stand-in was built to behave like this, so it confirms nothing about a real model.")
p.prog("Four documents about", "Near-duplicates (executed)", '''
for q in ("I ordered the wrong thing and want to stop it", "stop my plan renewing"): print(q, "->", dense(q, 4))
''', "The right document is first, and three more about cancelling or billing follow.")
p.sol("solution.py", '''
# a baseline report that shows the weak group, not only the average, and that can fail a build
from collections import defaultdict
CASES = [(q, good, "ordinary") for q, good in NATURAL] + [(q, good, "exact term") for q, good in EXACT]
def evaluate(search, k=5):
    rows = defaultdict(list)
    for q, good, group in CASES:
        got = search(q)[:k]; rr = next((1 / i for i, x in enumerate(got, 1) if x in good), 0)
        rows[group].append({"q": q, "recall": len(good & set(got)) / len(good), "rr": rr})
    return rows
def mean(rows, key): return sum(r[key] for r in rows) / len(rows)

base = evaluate(dense); everything = [r for rows in base.values() for r in rows]
print(f"{'all':11} recall {mean(everything, 'recall'):.2f}  MRR {mean(everything, 'rr'):.2f}")
for g, rows in base.items():
    print(f"{g:11} recall {mean(rows, 'recall'):.2f}  MRR {mean(rows, 'rr'):.2f}  worst: {[r['q'] for r in sorted(rows, key=lambda r: r['rr'])[:2] if r['rr'] < 1]}")

def gate(new, old, allowed=.02):
    return [f"{g}: {mean(old[g], 'rr'):.2f} -> {mean(new[g], 'rr'):.2f}" for g in old if mean(new[g], "rr") < mean(old[g], "rr") - allowed]
def reverse(q): return dense(q)[::-1]
print("same retriever   :", gate(evaluate(dense), base) or "passes"); print("broken retriever :", gate(evaluate(reverse), base))
p_max = sum(min(len(good), 5) / 5 for _, good, _ in CASES) / len(CASES)
print(f"precision@5 can reach {p_max:.2f} at most on these labels")
''', ["The average hides the weak group. Report each group and name the worst questions.", "The gate compares groups. A change that helps one group and hurts another does not pass unnoticed.", "The last line is the ceiling of 6.9: do not work on a number that cannot rise."],
      body=["Write a report for the baseline: recall and MRR for each group of questions, the worst questions by name, and a gate that fails if one group becomes worse. Show that the gate notices a broken retriever."],
      requirements=["Groups, not only the average", "The worst questions by name", "A gate for each group", "The highest possible precision@5"], hint="Store one row per question. All numbers come from the rows.")
p.save()
