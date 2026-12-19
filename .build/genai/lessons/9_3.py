from mk import *
p = Patch("9.3")
p.code("g91.py §B — step 1", "Step 1: clipped precision at each order (executed)", '''
import math
from collections import Counter

ref = "the cat sat on the mat".split()
cand = "the cat sat on mat".split()

def ngrams(toks, n):
    return Counter(tuple(toks[i:i + n]) for i in range(len(toks) - n + 1))

ps = []
print(f"  {'n':4} {'cand':>8} {'clipped':>10} {'p_n':>12}")
for n in range(1, 5):
    c, r = ngrams(cand, n), ngrams(ref, n)
    clipped = sum(min(v, r[g]) for g, v in c.items())
    ps.append(clipped / sum(c.values()))
    print(f"  {n:<4} {sum(c.values()):8} {clipped:10} {ps[-1]:12.4f}")
''', "`min(v, r[g])` is the clipping: a candidate cannot get credit for an n-gram more often than the reference contains it.")
p.code("g91.py §B — steps 2 to 4", "Steps 2 to 4: brevity penalty, geometric mean, BLEU (executed)", '''
c_len, r_len = len(cand), len(ref)
bp = 1.0 if c_len > r_len else math.exp(1 - r_len / c_len)
geo = math.exp(sum(math.log(p) for p in ps) / 4)
print(f"  BP             = exp(1 - {r_len}/{c_len}) = {bp:.6f}")
print(f"  product of p_n = {math.prod(ps):.6f}")
print(f"  geometric mean = {geo:.6f}")
print(f"  BLEU-4         = {bp * geo:.6f}")
''', "The candidate is shorter, so the brevity penalty applies: exp(1 − 6/5) = exp(−0.2) = 0.8187.")
p.save()
