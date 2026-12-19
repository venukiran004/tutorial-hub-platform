from mk import *
p = Patch("9.8")
p.code("Q1 walked down the ranking", "Q1 walked down the ranking: recall denominator fixed at 3 (executed)", '''
import math

RUNS = {  # relevant chunks, and the top 10 the retriever returned
    "Q1": ({"D03", "D07", "D09"}, ["D05", "D03", "D11", "D07", "D02", "D08", "D09", "D01", "D12", "D04"]),
    "Q2": ({"D02", "D06"}, ["D02", "D06", "D04", "D10", "D01", "D03", "D05", "D08", "D11", "D12"]),
    "Q3": ({"D12"}, ["D04", "D01", "D08", "D02", "D06", "D10", "D03", "D05", "D12", "D11"]),
    "Q4": ({"D01", "D04", "D08", "D10"}, ["D01", "D05", "D04", "D02", "D11", "D08", "D03", "D06", "D12", "D07"]),
    "Q5": ({"D05", "D11"}, ["D03", "D11", "D02", "D08", "D05", "D01", "D06", "D10", "D12", "D04"]),
}
rel, ranked = RUNS["Q1"]
print(f"{'rank':4}  {'chunk':6} {'rel?':4}  {'hits':4}  {'precision@k':16} {'recall@k'}")
hits = 0
for k, d in enumerate(ranked, 1):
    hits += d in rel
    print(f"{k:>3}   {('[' + d + ']') if d in rel else ' ' + d + ' ':6} {'YES' if d in rel else 'no':4}  {hits:>3}   {hits}/{k} = {hits / k:.4f}{'':4} {hits}/{len(rel)} = {hits / len(rel):.4f}")
''', "Watch the two columns move differently: precision rises and falls with each hit and miss, recall only rises.", also=("ground truth and what the retriever returned",))
p.code("the four values anyone reports", "The four values anyone reports for Q1, with F1 (executed)", '''
def p_r(rel, ranked, k):
    hits = len(set(ranked[:k]) & rel)
    return hits / k, hits / len(rel)

for k in (1, 3, 5, 10):
    pr, rc = p_r(rel, ranked, k)
    f1 = 2 * pr * rc / (pr + rc) if pr + rc else 0.0
    print(f"k={k:<4} P {pr:.4f}   R {rc:.4f}   F1 {f1:.4f}")
''', "k=5 to k=10 bought 0.3333 of recall and cost 0.1000 of precision: the trade in one line.")
p.code("g91.py §E — MRR", "MRR over the five questions (executed)", '''
rr = {}
for q, (rel_q, ranked_q) in RUNS.items():
    first = next(i for i, d in enumerate(ranked_q, 1) if d in rel_q)
    rr[q] = 1 / first
    print(f"{q} first hit at rank {first}: 1/{first} = {rr[q]:.4f}")
print(f"\\nMRR = {sum(rr.values()):.4f} / {len(rr)} = {sum(rr.values()) / len(rr):.4f}")
''', "MRR punishes Q3's rank-9 rescue hard, 0.1111 against Q2's 1.0000, a distinction P@5 throws away.")
p.code("g91.py §E — average precision", "Average precision, and the denominator that matters (executed)", '''
def average_precision(rel_q, ranked_q):
    hits, total = 0, 0.0
    for k, d in enumerate(ranked_q, 1):
        if d in rel_q:
            hits += 1
            total += hits / k
    return total / len(rel_q)                       # divide by ALL relevant chunks, not by the hits

aps = {q: average_precision(*RUNS[q]) for q in RUNS}
for q, ap in aps.items():
    print(f"AP({q}) = {ap:.4f}")
print(f"\\nMAP = {sum(aps.values()) / len(aps):.4f}")
''', "Dividing by all relevant chunks is how a permanent miss is punished: Q4's D10 never appears, adds nothing to the numerator and still counts in the denominator.")
p.code("g91.py §F — graded relevance", "Graded relevance [3, 2, 3, 0, 1], two gain conventions (executed)", '''
def dcg(gains, exponential=False):
    return sum(((2 ** g - 1) if exponential else g) / math.log2(i + 2) for i, g in enumerate(gains))

rels = [3, 2, 3, 0, 1]
ideal = sorted(rels, reverse=True)
for exp in (False, True):
    d, i = dcg(rels, exp), dcg(ideal, exp)
    print(f"{'EXPONENTIAL' if exp else 'LINEAR':12} gain: DCG {d:.4f}  IDCG {i:.4f}  NDCG {d / i:.4f}")
''', "Same ranking, same labels, two standard conventions. Both forms appear in textbooks and libraries.", also=("g91.py §F — the same data",))
p.save()
