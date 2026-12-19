from mk import *
p = Patch("9.17")
p.code("g91.py §F", "One ranking, two NDCG conventions (executed)", '''
import math

def dcg(gains, exponential=False):
    return sum(((2 ** g - 1) if exponential else g) / math.log2(i + 2) for i, g in enumerate(gains))

rels = [3, 2, 3, 0, 1]                      # the ranking of 9.8, graded 0-3
ideal = sorted(rels, reverse=True)
print(f"relevance {rels}       ideal {ideal}\\n")
for exp in (False, True):
    d, i = dcg(rels, exp), dcg(ideal, exp)
    print(f"{'exponential gain   (2^g - 1) / log2(i+1)' if exp else 'linear gain        g / log2(i+1)':42} DCG {d:8.4f}   IDCG {i:8.4f}   NDCG {d / i:.4f}")
''', "Neither is wrong; the difference is 1.5 points and the convention is almost never stated.")
p.save()
