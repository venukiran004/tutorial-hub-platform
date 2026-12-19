from mk import *
p = Patch("9.14")
p.code("8.7 §D — two models", "Two models with nearly identical mean confidence (executed)", '''
import numpy as np

def ece(conf, correct, n_bins=10):
    edges, out, rows = np.linspace(0, 1, n_bins + 1), 0.0, []
    for lo, hi in zip(edges, edges[1:]):
        m = (conf > lo) & (conf <= hi)
        if m.sum():
            out += m.sum() / len(conf) * abs(conf[m].mean() - correct[m].mean())
            rows.append((lo, hi, int(m.sum()), conf[m].mean(), correct[m].mean()))
    return out, rows

rng = np.random.default_rng(7)                         # the same simulation as 8.7
n = 4000
conf = rng.uniform(0.5, 1.0, n)
cal = (rng.random(n) < conf).astype(float)
p_true = rng.uniform(0.3, 0.8, n)
over_conf = p_true + 0.2
over = (rng.random(n) < p_true).astype(float)
e1, _ = ece(conf, cal)
e2, rows = ece(over_conf, over)
print(f"  well calibrated      : ECE = {e1:.4f}, accuracy = {cal.mean():.3f}, mean confidence = {conf.mean():.3f}")
print(f"  overconfident by 0.20: ECE = {e2:.4f}, accuracy = {over.mean():.3f}, mean confidence = {over_conf.mean():.3f}")
''', "Mean confidence 0.750 against 0.751: indistinguishable. Accuracy 0.739 against 0.547.")
p.code("8.7 §D — the reliability table", "The reliability table for the overconfident model (executed)", '''
print(f"  {'bin':16} {'n':>6} {'confidence':>12} {'accuracy':>12} {'gap':>10}")
for lo, hi, cnt, c, a in rows:
    print(f"  {lo:.1f}-{hi:.1f}{'':9} {cnt:6} {c:12.3f} {a:12.3f} {a - c:10.3f}")
''', "All five gaps negative and of similar size. That consistency is the diagnostic signal.")
for a, b in (("0.0136", "0.0111"), ("0.2075", "0.2045"), ("0.758", "0.739"), ("0.544", "0.547"), ("0.749", "0.750"), ("0.752", "0.751")):
    p.sub(a, b)
p.save()
