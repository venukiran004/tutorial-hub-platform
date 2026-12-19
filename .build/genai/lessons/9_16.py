from mk import *
p = Patch("9.16")
p.code("g91.py §G", "p = 0.82 on N = 200 (executed)", '''
import math
p_hat, n = 0.82, 200
se = math.sqrt(p_hat * (1 - p_hat) / n)
lo, hi = p_hat - 1.96 * se, p_hat + 1.96 * se
print(f"SE = sqrt({p_hat} x {1 - p_hat:.2f} / {n}) = {se:.4f}")
print(f"95% CI = {p_hat} +/- 1.96 x {se:.4f} = {p_hat} +/- {1.96 * se:.3f} = [{lo:.3f}, {hi:.3f}]")
''', "So 0.82 means “somewhere between 77% and 87%”, and a rival at 0.85 is inside it.")
p.save()
