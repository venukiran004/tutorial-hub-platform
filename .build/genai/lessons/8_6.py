from mk import *
p = Patch("8.6")
p.code("g85.py §C", "Four labelled sets, the same metric (executed)", '''
import numpy as np

def kappa(a, b):
    po = (a == b).mean()
    pe = sum((a == l).mean() * (b == l).mean() for l in set(a) | set(b))
    return po, pe, (po - pe) / (1 - pe)

def labels(n, human_bad, judge_bad, both_bad):
    """1,000 human and judge labels built from the four counts of a 2x2 table ('bad' = 1)."""
    h = np.array([1] * both_bad + [1] * (human_bad - both_bad) + [0] * (judge_bad - both_bad) + [0] * (n - human_bad - judge_bad + both_bad))
    j = np.array([1] * both_bad + [0] * (human_bad - both_bad) + [1] * (judge_bad - both_bad) + [0] * (n - human_bad - judge_bad + both_bad))
    return h, j

SETS = {"balanced 50/50, 90% agreement": (492, 402, 402), "skewed 95/5, 90% agreement": (49, 134, 45),
        "skewed 95/5, judge always 'good'": (49, 0, 0), "skewed 99/1, 95% agreement": (12, 62, 12)}
print(f"  {'scenario':34} {'raw agree':>9} {'P(chance)':>10} {'kappa':>10}")
for name, counts in SETS.items():
    po, pe, k = kappa(*labels(1000, *counts))
    print(f"  {name:34} {po:9.3f} {pe:10.3f} {k:10.3f}")
''', "Each set has 1,000 judgements; the counts are human 'bad', judge 'bad', both 'bad'. Rows 1 and 2 have the same raw agreement and κ of 0.819 against 0.453. Row 3 is the one to fear.")
p.save()
