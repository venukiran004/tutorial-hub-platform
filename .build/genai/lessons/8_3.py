from mk import *
p = Patch("8.3")
p.code("g82.py §E — the setup", "The setup and the scores (executed)", '''
from nltk.translate.bleu_score import SmoothingFunction, sentence_bleu
from rouge_score import rouge_scorer

REF = ("The retrieval stage costs about eleven milliseconds and the "
       "cross-encoder costs about two thousand four hundred milliseconds.")
CANDS = [
    ("exact copy", REF),
    ("CORRECT paraphrase", "Retrieval takes roughly 11 ms while the cross-encoder takes roughly 2405 ms."),
    ("CORRECT, different wording", "Fetching documents is fast at around eleven milliseconds; re-ranking them is slow at around two thousand four hundred."),
    ("FLUENT BUT WRONG", "The retrieval stage costs about two thousand four hundred milliseconds and the cross-encoder costs about eleven milliseconds."),
    ("WRONG, high overlap", "The retrieval stage costs about eleven milliseconds and the cross-encoder costs about eleven milliseconds."),
]
sm = SmoothingFunction().method1
rs = rouge_scorer.RougeScorer(["rouge1", "rouge2", "rougeL"], use_stemmer=True)
print(f"  {'candidate':30} {'BLEU':>8} {'ROUGE1':>8} {'ROUGE2':>8} {'ROUGEL':>8}")
for name, c in CANDS:
    b = sentence_bleu([REF.lower().split()], c.lower().split(), smoothing_function=sm)
    r = rs.score(REF, c)
    print(f"  {name:30} {b:8.4f} {r['rouge1'].fmeasure:8.4f} {r['rouge2'].fmeasure:8.4f} {r['rougeL'].fmeasure:8.4f}")
''', "The fourth candidate swaps the two figures, so it states the opposite of the truth in the reference's phrasing. Rows 4 and 5 are factually wrong and outscore rows 2 and 3, which are correct, on every metric.", also=("g82.py §E — the scores",))
p.code("g82.py §D", "The pass@k estimator, tabulated (executed)", '''
from math import comb

def pass_at_k(n, c, k):
    if n - c < k:
        return 1.0
    return 1.0 - comb(n - c, k) / comb(n, k)

print(f"  {'n':8} {'c':8} {'pass@1':>9} {'pass@5':>10} {'pass@10':>10} {'naive c/n':>10}")
for n, c in ((10, 0), (10, 1), (10, 3), (10, 5), (10, 9), (10, 10), (100, 5)):
    print(f"  {n:<8} {c:<8} {pass_at_k(n, c, 1):9.4f} {pass_at_k(n, c, 5):10.4f} {pass_at_k(n, c, 10):10.4f} {c / n:10.4f}")
''', "pass@1 equals the naive success rate exactly. The pass@10 column at n = 10 is degenerate: with ten samples, any single success makes pass@10 equal 1.")
p.save()
