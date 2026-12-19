from mk import *
p = Patch("9.2")
p.code("g91.py §A", "The worked example (executed)", '''
import math
probs = [0.5, 0.25, 0.5, 0.125]                 # powers of two, so the logs are whole numbers
lp2 = [math.log2(p) for p in probs]
for i, (p, l) in enumerate(zip(probs, lp2), 1):
    print(f"token {i}: p = {p:<6}  log2({p}) = {l:.0f}")
mean = sum(lp2) / len(lp2)
print(f"\\nmean log2 p = {mean:.4f}")
print(f"PPL = 2^{-mean:.2f} = {2 ** -mean:.4f}")
''', "The probabilities were chosen as powers of two so the logs are integers: that is pedagogy, not coincidence.")
p.save()
