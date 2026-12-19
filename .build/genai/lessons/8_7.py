from mk import *
p = Patch("8.7")
p.put("blocks/14/steps/0/state/0", "815")
p.put("blocks/14/steps/0/state/1", "0.551")
p.put("blocks/14/steps/0/state/2", "0.352")
p.put("blocks/14/steps/0/state/3", "-0.199")
p.put("blocks/14/steps/1/state/0", "807")
p.put("blocks/14/steps/1/state/1", "0.652")
p.put("blocks/14/steps/1/state/2", "0.440")
p.put("blocks/14/steps/1/state/3", "-0.212")
p.put("blocks/14/steps/2/state/0", "743")
p.put("blocks/14/steps/2/state/1", "0.750")
p.put("blocks/14/steps/2/state/2", "0.561")
p.put("blocks/14/steps/2/state/3", "-0.189")
p.put("blocks/14/steps/3/state/0", "802")
p.put("blocks/14/steps/3/state/1", "0.850")
p.put("blocks/14/steps/3/state/2", "0.632")
p.put("blocks/14/steps/3/state/3", "-0.218")
p.put("blocks/14/steps/4/state/0", "833")
p.put("blocks/14/steps/4/state/1", "0.950")
p.put("blocks/14/steps/4/state/2", "0.745")
p.put("blocks/14/steps/4/state/3", "-0.204")
p.code("g85.py §D — a calibrated model", "A calibrated model and one overconfident by 0.20 (executed)", '''
import numpy as np

def ece(conf, correct, n_bins=10):
    edges, out, rows = np.linspace(0, 1, n_bins + 1), 0.0, []
    for lo, hi in zip(edges, edges[1:]):
        m = (conf > lo) & (conf <= hi)
        if m.sum():
            out += m.sum() / len(conf) * abs(conf[m].mean() - correct[m].mean())
            rows.append((lo, hi, int(m.sum()), conf[m].mean(), correct[m].mean()))
    return out, rows

rng = np.random.default_rng(7)
n = 4000
conf = rng.uniform(0.5, 1.0, n)                       # calibrated: right as often as it claims
cal = (rng.random(n) < conf).astype(float)
p_true = rng.uniform(0.3, 0.8, n)                     # overconfident: claims 0.20 more than it achieves
over_conf = p_true + 0.2
over = (rng.random(n) < p_true).astype(float)
e1, _ = ece(conf, cal)
e2, rows = ece(over_conf, over)
print(f"  well calibrated      : ECE = {e1:.4f}, accuracy = {cal.mean():.3f}, mean confidence = {conf.mean():.3f}")
print(f"  overconfident by 0.20: ECE = {e2:.4f}, accuracy = {over.mean():.3f}, mean confidence = {over_conf.mean():.3f}")
''', "Both models state the same average confidence, 0.750 against 0.751. Only one of them is entitled to it.")
p.code("g85.py §D — the reliability table", "The reliability table for the overconfident model (executed)", '''
print(f"  {'bin':16} {'n':>6} {'confidence':>12} {'accuracy':>12} {'gap':>10}")
for lo, hi, cnt, c, a in rows:
    print(f"  {lo:.1f}-{hi:.1f}{'':9} {cnt:6} {c:12.3f} {a:12.3f} {a - c:10.3f}")
''', "Every gap is negative: accuracy below confidence in all five bins. That consistency is the signature.")
p.sol("ECE, the reliability table, and four free eval sets (executed)", '''
import random

def ece_table(conf, correct, n_bins=10):
    edges, e, rows = np.linspace(0, 1, n_bins + 1), 0.0, []
    for lo, hi in zip(edges, edges[1:]):
        m = (conf > lo) & (conf <= hi)
        if m.any():
            c, a = conf[m].mean(), correct[m].mean()
            e += m.sum() / len(conf) * abs(c - a)
            rows.append((f"{lo:.1f}-{hi:.1f}", int(m.sum()), c, a, a - c))
    return e, rows

def diagnose(rows):
    gaps = [r[4] for r in rows]
    if all(g < -0.03 for g in gaps):
        return "systematic overconfidence -- temperature scaling should fix it"
    if all(g > 0.03 for g in gaps):
        return "systematic underconfidence -- same one-parameter fix, other direction"
    return "no consistent pattern -- collect more data"

e, rows = ece_table(over_conf, over)                       # the overconfident model from this lesson
print(f"ECE {e:.4f} -- {diagnose(rows)}")
for b, n, c, a, g in rows:
    print(f"  {b}  n={n:<4} conf {c:.3f}  acc {a:.3f}  gap {g:+.3f}")

# four perturbed sets from one, no new labelling; a keyword reader stands in for the model
rng2 = random.Random(0)
FACTS = [(f"what is the code for item {i}", f"item {i} has code C{i:03d}") for i in range(200)]
def reader(question, context, window=3):
    key = question.split()[-1]
    for chunk in context[:window]:                         # it reads only the first chunks, like a model that skims
        if f"item {key} " in chunk + " ":
            return chunk.split()[-1]
    return None
def typos(q):
    w = q.split()
    w[-1] = w[-1] + "x" if rng2.random() < 0.3 else w[-1]
    return " ".join(w)
SETS = {"original": lambda q, c: (q, c), "typos": lambda q, c: (typos(q), c),
        "distractor": lambda q, c: (q, [f"note {rng2.random():.3f}" for _ in range(rng2.randint(0, 4))] + c),
        "needle_mid": lambda q, c: (q, [f"filler {k}" for k in range(3)] + c)}
scores = {}
for name, f in SETS.items():
    ok = 0
    for i, (q, fact) in enumerate(FACTS):
        q2, ctx = f(q, [fact])
        ok += reader(q2, ctx) == f"C{i:03d}"
    scores[name] = ok / len(FACTS)
for name, s in sorted(scores.items(), key=lambda kv: kv[1]):
    print(f"{name:12} {s:.3f}{'   <- WORST' if s == min(scores.values()) else ''}")
''')
for a, b in (("0.0136", "0.0111"), ("0.2075", "0.2045"), ("0.758", "0.739"), ("0.544", "0.547"), ("0.749", "0.750"), ("0.752", "0.751"), ("between 0.175 and 0.245", "between 0.189 and 0.218")):
    p.sub(a, b)
p.save()
