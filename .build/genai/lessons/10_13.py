from mk import *
p = Patch("10.13")
p.code("Verified — the decomposition", "The decomposition, one order (executed)", '''
def overall(mix_a, acc_a, acc_b):
    return mix_a * acc_a + (1 - mix_a) * acc_b

steps = [("baseline", 0.90, 96, 86), ("traffic mix 90/10 -> 60/40, accuracy unchanged", 0.60, 96, 86),
         ("cohort A accuracy 96% -> 86%", 0.60, 86, 86), ("cohort B accuracy 86% -> 21%", 0.60, 86, 21)]
prev = None
for name, mix, a, b in steps:
    v = overall(mix, a, b)
    print(f"  {name:48} {v:5.1f}%" + (f"  ({v - prev:+.1f} pts)" if prev is not None else ""))
    prev = v
print(f"  {'total':48} {prev - overall(0.90, 96, 86):+.1f} pts")
''', "Reproduces exactly. The usual reading concludes “3 points are not a regression at all”.")
p.save()
