from mk import *
p = Patch("9.7")
p.code("g91.py §D", "n = 10, c = 7 (executed)", '''
from math import comb

def pass_at_k(n, c, k):
    if n - c < k:
        return 1.0
    return 1.0 - comb(n - c, k) / comb(n, k)

for k in (1, 2, 5, 10):
    print(f"  pass@{k:<3} = {pass_at_k(10, 7, k):.4f}")
''', "pass@2 is 1 − C(3,2)/C(10,2) = 1 − 3/45 = 0.9333.")
p.code("the informative regime", "The informative regime (executed)", '''
notes = {(10, 1): "<- boundary at k=10", (100, 5): "<- a real estimate", (200, 10): ""}
for (n, c), note in notes.items():
    vals = "  ".join(f"pass@{k} {pass_at_k(n, c, k):.4f}" for k in (1, 5, 10))
    print(f"  n={n:<4} c={c:<4} {vals}   {note}")
''', "The same 5% success rate at n = 100 and n = 200 gives nearly identical estimates: that is the estimator working.")
p.sub("0.4150", "0.4085")
p.sub("0.2300", "0.2283")
p.save()
