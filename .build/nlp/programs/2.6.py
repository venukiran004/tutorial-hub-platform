# %% 1 | ROUGE by hand, checked against the library (executed)
from collections import Counter
from rouge_score import rouge_scorer
ref, hyp = "the cat sat on the mat", "the cat was on the mat"
r, h = ref.split(), hyp.split()
def lcs(a, b):
    t = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i, x in enumerate(a):
        for j, y in enumerate(b): t[i + 1][j + 1] = t[i][j] + 1 if x == y else max(t[i][j + 1], t[i + 1][j])
    return t[-1][-1]
def show(name, overlap, n_ref, n_hyp): print(f"{name}: overlap {overlap}, recall {overlap}/{n_ref} = {overlap / n_ref:.4f}, precision {overlap}/{n_hyp} = {overlap / n_hyp:.4f}")
for n in (1, 2):
    a, b = (Counter(zip(*(t[i:] for i in range(n)))) for t in (r, h))
    show(f"ROUGE-{n}", (a & b).total(), a.total(), b.total())
show("ROUGE-L", lcs(r, h), len(r), len(h))
library = rouge_scorer.RougeScorer(["rouge1", "rouge2", "rougeL"]).score(ref, hyp)
print("rouge_score F1:", {k: round(v.fmeasure, 4) for k, v in library.items()})
