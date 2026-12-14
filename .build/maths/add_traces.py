"""Step-through plots for the hand-written maths lessons.

Every frame's numbers are computed here (simulations run through mk.run on
the pinned Python), and each plot is inserted before a fixed anchor in its
lesson file, between marker comments, so re-running the script replaces the
block instead of adding a second copy. Run: python .build/maths/add_traces.py
"""
import json
import math
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from mk import PLOT, ROOT, S, _js, curve, run

LESSONS = ROOT / "courses" / "maths" / "lessons"


def npdf(x, m=0.0, s=1.0):
    return math.exp(-((x - m) / s) ** 2 / 2) / (s * math.sqrt(2 * math.pi))


def ncdf(x):
    return 0.5 * (1 + math.erf(x / math.sqrt(2)))


def area(f, a, b, n=81):
    pts = curve(f, a, b, n)
    return [[pts[0][0], 0]] + pts + [[pts[-1][0], 0]]


# ---------------------------------------------------------------- 2.3 step size
def gd_trace():
    f = lambda t: t * t
    par = curve(f, -3.2, 3.2, 129)
    fr = [{"label": "the loss", "series": [S(par, "muted")],
           "note": "**Minimise L(θ) = θ², starting at θ = 3.** The gradient is 2θ, so one step is θ ← θ − η·2θ = (1 − 2η)θ. Every step multiplies θ by the same factor 1 − 2η, so the learning rate η alone decides whether the iterates shrink, oscillate or blow up."}]
    cases = [(0.05, "too small", "**η = 0.05: each step multiplies θ by 0.9.** After 12 steps θ is still {last:.2f}. The descent is steady but slow; the loss curve looks like a long gentle slope, the \"learning rate too small\" shape in the figure below."),
             (0.3, "well chosen", "**η = 0.3: each step multiplies θ by 0.4.** θ falls below 0.01 within 7 steps. For this loss the ideal η is 0.5, which jumps to the minimum in one step; in practice the curvature is unknown and varies by direction."),
             (0.85, "oscillating", "**η = 0.85: each step multiplies θ by −0.7.** The sign flips every step, so θ bounces across the valley while slowly shrinking ({last:.2f} after 12 steps). A loss curve that zigzags downwards has this cause."),
             (1.05, "diverging", "**η = 1.05: each step multiplies θ by −1.1.** |1 − 2η| > 1, so every step overshoots by more than the last and θ grows without bound ({last:.1f} after 12 steps). For a quadratic with curvature c, gradient descent converges only if η < 2/c; here c = 2, so the limit is η < 1.")]
    for eta, lab, note in cases:
        th = [3.0]
        for _ in range(12):
            th.append(th[-1] - eta * 2 * th[-1])
        path = [[round(t, 4), round(min(t * t, 12), 4)] for t in th]
        pts = [{"x": round(max(min(t, 3.2), -3.2), 4), "y": round(min(t * t, 10.5), 4), "tone": "crit" if i == len(th) - 1 else "accent", "r": 4 if i else 5} for i, t in enumerate(th) if abs(t) <= 3.3]
        fr.append({"label": f"η = {eta}: {lab}", "series": [S(par, "muted"), S([p for p in path if abs(p[0]) <= 3.3], "accent", width=1.4)], "points": pts,
                   "vars": "θ: " + ", ".join(f"{t:.2f}" for t in th[:7]) + " …",
                   "note": note.format(last=th[-1])})
    return PLOT("Gradient descent on θ² with four learning rates", "Each frame runs 12 steps from θ = 3. Dots are iterates; the line joins them in order.",
                fr, xlim=[-3.2, 3.2], ylim=[0, 10.5], xlabel="θ", ylabel="loss θ²", hint="Five steps")


# ---------------------------------------------------------------- 3.5 normal parameters and tails
def normal_trace():
    t3 = lambda x: 2 / (math.pi * math.sqrt(3) * (1 + x * x / 3) ** 2)
    p_t3 = 2 * (1 - (0.5 + (1 / math.pi) * (math.atan(3 / math.sqrt(3)) + (3 / math.sqrt(3)) / (1 + 9 / 3))))
    p_n = 2 * (1 - ncdf(3))
    base = S(curve(npdf, -6, 6, 241), "muted", label="N(0, 1)")
    fr = [{"label": "N(0, 1)", "series": [S(curve(npdf, -6, 6, 241), "accent", label="N(0, 1)")],
           "regions": [{"rings": [area(npdf, -1, 1)], "tone": "good", "opacity": 0.3}],
           "note": "**The standard normal.** μ sets the centre and σ the spread; the shaded band, μ ± σ, holds 68.3% of the probability whatever the values of μ and σ."},
          {"label": "σ = 2", "series": [base, S(curve(lambda x: npdf(x, 0, 2), -6, 6, 241), "accent", label="N(0, 4)")],
           "regions": [{"rings": [area(lambda x: npdf(x, 0, 2), -2, 2)], "tone": "good", "opacity": 0.3}],
           "note": "**Doubling σ** widens the curve and halves its peak, from 0.399 to 0.199, because the total area must stay 1. μ ± σ is now ±2 and still holds 68.3%."},
          {"label": "μ = 2, σ = 0.5", "series": [base, S(curve(lambda x: npdf(x, 2, 0.5), -6, 6, 241), "accent", label="N(2, 0.25)")],
           "regions": [{"rings": [area(lambda x: npdf(x, 2, 0.5), 1.5, 2.5)], "tone": "good", "opacity": 0.3}],
           "note": "**Changing μ slides the curve; a small σ makes it tall and narrow.** The peak height 1/(σ√(2π)) is 0.798 here, and for σ below about 0.4 it would exceed 1. That is allowed: a density is not a probability, and only its areas must be at most 1."},
          {"label": "normal against t(3)", "series": [S(curve(npdf, -6, 6, 241), "accent", label="N(0, 1)"), S(curve(t3, -6, 6, 241), "crit", label="t with 3 df")],
           "regions": [{"rings": [area(t3, 3, 6)], "tone": "crit", "opacity": 0.35}, {"rings": [area(t3, -6, -3)], "tone": "crit", "opacity": 0.35}],
           "vars": f"P(|X| > 3): normal {p_n:.4f}   t(3) {p_t3:.4f}   ratio {p_t3 / p_n:.0f}×",
           "note": f"**A heavy tail looks almost normal in the middle.** The t distribution with 3 degrees of freedom has a slightly lower peak and much fatter tails: the chance of landing beyond ±3 is {p_t3:.3f}, against {p_n:.4f} for the normal, about {p_t3 / p_n:.0f} times as often. Risk models that assume normality underestimate exactly these events."}]
    return PLOT("How μ and σ shape the normal, and what a heavy tail changes", "Densities on a common scale. Shaded areas are probabilities.",
                fr, xlim=[-6, 6], ylim=[0, 0.85], xlabel="x", ylabel="density", hint="Four steps")


# ---------------------------------------------------------------- 5.1 CLT by simulation
CLT_SIM = """
import json
import numpy as np
rng = np.random.default_rng(0)
out = {}
edges = np.linspace(0, 4, 81)
for n in (1, 2, 5, 30):
    means = rng.exponential(1.0, (100_000, n)).mean(1)
    h, _ = np.histogram(means, edges, density=False)
    dens = h / (len(means) * (edges[1] - edges[0]))
    skew = float(((means - means.mean()) ** 3).mean() / means.std() ** 3)
    out[n] = {"h": dens.round(4).tolist(), "sd": float(means.std()), "skew": skew}
print(json.dumps(out))
"""


def clt_trace():
    d = json.loads(run(CLT_SIM))
    edges = [i * 0.05 for i in range(81)]
    fr = []
    text = {"1": "**n = 1: the population itself**, an exponential with mean 1 and sd 1. It is far from normal: skewed right with skewness {skew:.2f} (theory 2).",
            "2": "**n = 2: means of two draws.** The mode has moved away from zero, and the skewness has fallen to {skew:.2f} (theory 2/√2 = 1.41).",
            "5": "**n = 5.** The shape is visibly more symmetric, skewness {skew:.2f} (theory 0.89), and the spread has shrunk to sd {sd:.3f} (theory 1/√5 = 0.447). The normal curve with the same mean and sd is starting to fit.",
            "30": "**n = 30.** The histogram is close to the normal curve with sd {sd:.3f} (theory 1/√30 = 0.183), though a skewness of {skew:.2f} remains (theory 0.37): the CLT converges, but for skewed data it does so slowly, and the tails converge slowest of all."}
    for n in ("1", "2", "5", "30"):
        v = d[n]
        hist = []
        for i, h in enumerate(v["h"]):
            hist += [[round(edges[i], 3), h], [round(edges[i + 1], 3), h]]
        s = 1 / math.sqrt(int(n))
        fr.append({"label": f"n = {n}", "series": [S(hist, "accent", fill=True, width=1.2, label="simulated means"),
                                                   S(curve(lambda x: npdf(x, 1, s), 0, 4, 161), "crit", label="normal, same mean and sd")],
                   "vars": f"sd of the means {v['sd']:.3f}   skewness {v['skew']:.2f}",
                   "note": text[n].format(**v)})
    return PLOT("The central limit theorem, simulated", "Each frame shows the distribution of 100,000 sample means of n exponential draws, with the matching normal curve.",
                fr, xlim=[0, 4], ylim=[0, 2.4], xlabel="sample mean", ylabel="density", hint="Four steps")


# ---------------------------------------------------------------- 5.3 CI coverage
CI_SIM = """
import json
import numpy as np
from scipy import stats
rng = np.random.default_rng(11)
mu, sigma, n = 100.0, 15.0, 20
iv = []
for _ in range(50):
    x = rng.normal(mu, sigma, n)
    h = stats.t.ppf(0.975, n - 1) * x.std(ddof=1) / np.sqrt(n)
    iv.append([float(x.mean() - h), float(x.mean() + h)])
cover = []
for _ in range(10_000):
    x = rng.normal(mu, sigma, n)
    h = stats.t.ppf(0.975, n - 1) * x.std(ddof=1) / np.sqrt(n)
    cover.append(abs(x.mean() - mu) <= h)
print(json.dumps({"iv": iv, "cover": float(np.mean(cover))}))
"""


def ci_trace():
    d = json.loads(run(CI_SIM))
    iv = d["iv"]
    def frame(k, note, label):
        segs = []
        miss = 0
        for i, (lo, hi) in enumerate(iv[:k]):
            bad = not (lo <= 100 <= hi)
            miss += bad
            segs.append({"x1": round(lo, 3), "y1": i + 1, "x2": round(hi, 3), "y2": i + 1, "tone": "crit" if bad else "good"})
        return {"label": label, "segs": segs, "vlines": [{"x": 100, "tone": "accent", "label": "true μ = 100"}],
                "vars": f"{k} intervals, {miss} miss the true mean ({k - miss}/{k} = {(k - miss) / k:.0%} cover it)",
                "note": note.format(miss=miss, k=k, cover=d["cover"])}
    fr = [frame(1, "**One sample of 20 from a population with mean 100 and sd 15, and its 95% t-interval.** This interval either contains 100 or it does not; there is no 95% about this one interval once it is computed.", "1 sample"),
          frame(10, "**Ten repetitions of the whole study.** Each sample gives a different mean and a different width, so the intervals move around while the true mean stays fixed.", "10 samples"),
          frame(50, "**Fifty repetitions.** Red intervals miss the true mean: {miss} of {k} here. The 95% describes the **procedure**: over many repetitions, about 95% of the intervals it produces contain μ. In 10,000 repetitions the coverage was {cover:.3f}.", "50 samples")]
    return PLOT("What the 95% in a confidence interval refers to", "Each horizontal line is the 95% interval from one simulated sample of 20; the vertical line is the true mean.",
                fr, xlim=[84, 116], ylim=[0, 51], xlabel="value", ylabel="sample number", hint="Three steps")


# ---------------------------------------------------------------- 5.4 rejection region and p-value
def rejection_trace():
    bell = curve(npdf, -4, 4, 161)
    z_obs = 2.3
    fr = [{"label": "the null distribution", "series": [S(bell, "accent", label="test statistic under H₀")],
           "note": "**If the null hypothesis is true, the test statistic Z follows this distribution**, standard normal for a z-test. Every test is built the same way: a statistic, its distribution under H₀, and a rule for which values count as too surprising."},
          {"label": "two-sided, α = 0.05", "series": [S(bell, "accent")],
           "regions": [{"rings": [area(npdf, 1.96, 4)], "tone": "crit", "opacity": 0.4}, {"rings": [area(npdf, -4, -1.96)], "tone": "crit", "opacity": 0.4}],
           "vlines": [{"x": -1.96, "tone": "crit"}, {"x": 1.96, "tone": "crit", "label": "±1.96"}],
           "note": "**The rejection region is chosen before seeing the data**: the most extreme 5%, split 2.5% in each tail, beyond ±1.96. If H₀ is true, the test wrongly rejects 5% of the time. That is the type I error rate α, and it is a property of the rule, not of any one result."},
          {"label": f"observed z = {z_obs}", "series": [S(bell, "accent")],
           "regions": [{"rings": [area(npdf, z_obs, 4)], "tone": "warn", "opacity": 0.5}, {"rings": [area(npdf, -4, -z_obs)], "tone": "warn", "opacity": 0.5}],
           "vlines": [{"x": -1.96, "tone": "crit"}, {"x": 1.96, "tone": "crit"}, {"x": z_obs, "tone": "warn", "label": f"z = {z_obs}"}],
           "vars": f"two-sided p = 2·P(Z > {z_obs}) = {2 * (1 - ncdf(z_obs)):.4f}",
           "note": f"**The p-value is the probability, under H₀, of a statistic at least as extreme as the one observed**: the shaded area beyond ±{z_obs}, {2 * (1 - ncdf(z_obs)):.4f}. It is below 0.05 exactly when z falls in the rejection region. It is not the probability that H₀ is true (lesson 5.7)."},
          {"label": "one-sided, α = 0.05", "series": [S(bell, "accent")],
           "regions": [{"rings": [area(npdf, 1.645, 4)], "tone": "crit", "opacity": 0.4}],
           "vlines": [{"x": 1.645, "tone": "crit", "label": "1.645"}],
           "note": "**A one-sided test puts all 5% in one tail**, so its threshold drops to 1.645 and it detects effects in that direction more easily, at the cost of never detecting the opposite one. The direction must be fixed before the data is seen; choosing it afterwards doubles the real error rate."},
          {"label": "α = 0.01", "series": [S(bell, "accent")],
           "regions": [{"rings": [area(npdf, 2.576, 4)], "tone": "crit", "opacity": 0.4}, {"rings": [area(npdf, -4, -2.576)], "tone": "crit", "opacity": 0.4}],
           "vlines": [{"x": -2.576, "tone": "crit"}, {"x": 2.576, "tone": "crit", "label": "±2.576"}, {"x": z_obs, "tone": "warn", "label": f"z = {z_obs}"}],
           "note": f"**A stricter α shrinks the rejection region** to beyond ±2.576. The same z = {z_obs} is now not significant. Lowering α reduces false positives but, for a fixed sample size, lowers power: lesson 5.8 shows that trade-off."}]
    return PLOT("The rejection region and the p-value", "The standard normal null distribution of a z statistic. Red areas are rejection regions; orange is the p-value.",
                fr, xlim=[-4, 4], ylim=[0, 0.45], xlabel="test statistic z", ylabel="density", hint="Five steps")


# ---------------------------------------------------------------- 5.8 power
def power_trace():
    d = 0.2
    fr = []
    for n in (100, 200, 400, 800):
        shift = d / math.sqrt(2 / n)
        power = 1 - ncdf(1.96 - shift) + ncdf(-1.96 - shift)
        h0 = curve(npdf, -4, 8, 241)
        h1 = curve(lambda x: npdf(x, shift), -4, 8, 241)
        note = {100: "**Two groups of 100, true effect 0.2 standard deviations.** Under H₀ the z statistic is centred at 0 (blue); under this alternative it is centred at δ/SE = {shift:.2f} (red). Power is the red area beyond the critical value 1.96: only {power:.0%}. Most studies of this size would miss the effect.",
                200: "**n = 200 per group.** The standard error falls by √2, so the alternative moves right to {shift:.2f}, while the null and its critical value stay put. Power rises to {power:.0%}.",
                400: "**n = 400 per group: power {power:.0%}**, close to the conventional 80% target. The sample-size formula n ≈ 16σ²/δ² gives 16/0.04 = 400 for δ = 0.2σ.",
                800: "**n = 800 per group: power {power:.0%}.** Doubling n again buys less, because power is bounded by 1. Power depends on four things together: effect size, sample size, noise and α. Fixing any three determines the fourth."}[n]
        fr.append({"label": f"n = {n} per group", "series": [S(h0, "accent", label="H₀: no effect"), S(h1, "crit", label="H₁: δ = 0.2σ")],
                   "regions": [{"rings": [area(lambda x: npdf(x, shift), 1.96, 8)], "tone": "crit", "opacity": 0.35}],
                   "vlines": [{"x": 1.96, "tone": "warn", "label": "1.96"}],
                   "vars": f"δ/SE = {shift:.2f}   power = {power:.3f}",
                   "note": note.format(shift=shift, power=power)})
    return PLOT("Power as the overlap between two sampling distributions", "The z statistic of a two-sample test under no effect (blue) and under a true effect of 0.2 standard deviations (red), as the sample size grows.",
                fr, xlim=[-4, 8], ylim=[0, 0.45], xlabel="z statistic", ylabel="density", hint="Four steps")


# ---------------------------------------------------------------- 3.6 Bayes and the base rate
def bayes_trace():
    def ppv(prev, sens, spec):
        return sens * prev / (sens * prev + (1 - spec) * (1 - prev))
    xs = [-4 + i * 0.05 for i in range(81)]
    c99 = [[round(x, 3), round(ppv(10 ** x, 0.99, 0.99), 4)] for x in xs]
    c999 = [[round(x, 3), round(ppv(10 ** x, 0.99, 0.999), 4)] for x in xs]
    c90 = [[round(x, 3), round(ppv(10 ** x, 0.99, 0.90), 4)] for x in xs]
    pt = lambda prev, spec, tone: {"x": round(math.log10(prev), 3), "y": round(ppv(prev, 0.99, spec), 4), "tone": tone, "label": f"{ppv(prev, 0.99, spec):.0%}"}
    fr = [{"label": "prevalence 1%", "series": [S(c99, "accent", label="sensitivity and specificity 99%")], "points": [pt(0.01, 0.99, "crit")],
           "note": "**P(condition | positive) against prevalence, on a log scale**, for a test that is 99% sensitive and 99% specific. At 1% prevalence a positive result means a 50% chance: the 1% of false positives from the 99% who are healthy equal the true positives from the 1% who are ill. Note that this is still a 50-fold increase from the 1% prior; the test is informative, the prior is just low."},
          {"label": "prevalence 0.1%", "series": [S(c99, "accent")], "points": [pt(0.001, 0.99, "crit")],
           "note": f"**At 0.1% prevalence, as in population screening for a rare disease, the same test gives {ppv(0.001, 0.99, 0.99):.0%}.** Most positives are false, which is why screening programmes follow a positive with a second, independent test."},
          {"label": "prevalence 20%", "series": [S(c99, "accent")], "points": [pt(0.2, 0.99, "good")],
           "note": f"**In a clinic where 20% of those tested have the condition**, the identical test gives {ppv(0.2, 0.99, 0.99):.0%}. The test did not change; the prior did. The same reasoning applies to fraud alerts, spam filters and A/B tests, where the base rate of real effects is often low."},
          {"label": "specificity matters most", "series": [S(c90, "muted", label="specificity 90%"), S(c99, "accent", label="specificity 99%"), S(c999, "good", label="specificity 99.9%")],
           "points": [pt(0.01, 0.90, "muted"), pt(0.01, 0.99, "accent"), pt(0.01, 0.999, "good")],
           "note": f"**At low prevalence, the false-positive rate controls the answer.** At 1% prevalence, raising specificity from 90% to 99.9% moves P(condition | positive) from {ppv(0.01, 0.99, 0.90):.0%} to {ppv(0.01, 0.99, 0.999):.0%}, while sensitivity hardly matters. When the condition is rare, reduce false positives first."}]
    return PLOT("Bayes' theorem: how the base rate decides what a positive result means", "P(condition | positive) as a function of prevalence, sensitivity 99%. The x-axis is log₁₀ of prevalence: −2 is 1%, −3 is 0.1%.",
                fr, xlim=[-4, 0], ylim=[0, 1.05], xlabel="log₁₀ prevalence", ylabel="P(condition | positive)", hint="Four steps")


# ---------------------------------------------------------------- 4.5 correlation scatter
CORR_SIM = """
import json
import numpy as np
from scipy import stats
rng = np.random.default_rng(21)
n = 150
out = {}
for key, r in (("0", 0.0), ("5", 0.5), ("9", 0.9), ("-7", -0.7)):
    z = rng.multivariate_normal([0, 0], [[1, r], [r, 1]], n)
    out[key] = {"pts": z.round(3).tolist(), "r": float(np.corrcoef(z.T)[0, 1]), "rho": float(stats.spearmanr(z[:, 0], z[:, 1])[0])}
x = rng.uniform(-2.2, 2.2, n); y = x ** 2 - 1.6 + rng.normal(0, 0.25, n)
out["quad"] = {"pts": np.c_[x, y].round(3).tolist(), "r": float(np.corrcoef(x, y)[0, 1]), "rho": float(stats.spearmanr(x, y)[0])}
x = rng.normal(0, 0.4, 60); y = rng.normal(0, 0.4, 60); x[0], y[0] = 3.2, 3.2
out["out"] = {"pts": np.c_[x, y].round(3).tolist(), "r": float(np.corrcoef(x, y)[0, 1]), "rho": float(stats.spearmanr(x, y)[0])}
print(json.dumps(out))
"""


def corr_trace():
    d = json.loads(run(CORR_SIM))
    notes = {"0": "**No relationship in the population; this sample gives r = {r:.2f}.** The cloud is round, and a sample correlation of this size from 150 points is within chance: its standard error is about 1/√n ≈ 0.08.",
             "5": "**r = {r:.2f}, a moderate correlation.** The trend is visible but the scatter is wide: r² = {r2:.2f}, so a straight line explains only {r2:.0%} of the variance of y.",
             "9": "**r = {r:.2f}, a strong correlation.** The points hug a line, r² = {r2:.2f}. Even here {unexp:.0%} of the variance is unexplained, and r says nothing about the slope: it would be the same if y were measured in different units.",
             "-7": "**r = {r:.2f}: negative correlation.** y tends to fall as x rises. The sign gives the direction and |r| the strength of the linear association.",
             "quad": "**A perfect but non-linear relationship can have r near zero: here r = {r:.2f}** and Spearman's ρ = {rho:.2f}. y is almost a function of x, but rises on both sides, so the linear association cancels out. Always plot before quoting r.",
             "out": "**One outlier can create a correlation.** 59 points with no relationship plus a single extreme point give r = {r:.2f}. Spearman's ρ, which uses ranks, is {rho:.2f}, much closer to the truth. Compare Pearson and Spearman when outliers are possible."}
    fr = []
    for k, lab in (("0", "r ≈ 0"), ("5", "r ≈ 0.5"), ("9", "r ≈ 0.9"), ("-7", "r ≈ −0.7"), ("quad", "curved"), ("out", "one outlier")):
        v = d[k]
        v["r"], v["rho"] = round(v["r"], 2) + 0.0, round(v["rho"], 2) + 0.0   # avoid printing -0.00
        pts = [{"x": p[0], "y": p[1], "tone": "accent", "r": 2.5} for p in v["pts"]]
        if k == "out":
            pts[0] = {"x": v["pts"][0][0], "y": v["pts"][0][1], "tone": "crit", "r": 5, "label": "outlier"}
        fr.append({"label": lab, "points": pts, "vars": f"Pearson r = {v['r']:.2f}   Spearman ρ = {v['rho']:.2f}",
                   "note": notes[k].format(r=v["r"], r2=v["r"] ** 2, unexp=1 - v["r"] ** 2, rho=v["rho"])})
    return PLOT("What a correlation coefficient does and does not see", "150 simulated points per frame (60 in the last). The first four are bivariate normal with the stated population correlation.",
                fr, xlim=[-3.5, 3.5], ylim=[-3.5, 3.5], xlabel="x", ylabel="y", hint="Six steps")


TARGETS = [
    ("gd-step", "02_calculus/2.3.js", '    { t: "viz",\n      title: "Three ways a loss curve goes wrong"', gd_trace),
    ("normal-shape", "03_probability/3.5.js", '    { t: "viz",\n      title: "The same mean, a completely different tail"', normal_trace),
    ("bayes-base-rate", "03_probability/3.6.js", '    { t: "viz",\n      title: "Why a 99% accurate test is usually wrong"', bayes_trace),
    ("corr-scatter", "04_descriptive/4.5.js", '    { t: "viz",\n      title: "Four datasets, identical to two decimal places"', corr_trace),
    ("clt-sim", "05_inference/5.1.js", '    { t: "viz",\n      title: "The sampling distribution is a distribution of statistics"', clt_trace),
    ("ci-coverage", "05_inference/5.3.js", '    { t: "viz",\n      title: "The interval moves; the parameter does not"', ci_trace),
    ("rejection", "05_inference/5.4.js", '    { t: "viz",\n      title: "The machine every test runs on"', rejection_trace),
    ("power", "05_inference/5.8.js", '    { t: "viz",\n      title: "Power is the overlap you did not choose"', power_trace),
]


def main():
    only = set(sys.argv[1:])
    for key, rel, anchor, make in TARGETS:
        if only and key not in only:
            continue
        path = LESSONS / rel
        src = path.read_text(encoding="utf8")
        src = re.sub(r"    /\* trace:" + re.escape(key) + r" .*?/\* end trace:" + re.escape(key) + r" \*/\n", "", src, flags=re.S)
        if src.count(anchor) != 1:
            raise SystemExit(f"{rel}: anchor for {key} found {src.count(anchor)} times")
        block = make()
        text = (f"    /* trace:{key} — generated by .build/maths/add_traces.py; edit that script, not this block */\n"
                f"    {_js(block, 2)},\n"
                f"    /* end trace:{key} */\n")
        src = src.replace(anchor, text + anchor)
        path.write_text(src, encoding="utf8", newline="\n")
        print(f"{rel}: {key}, {len(block['frames'])} frames")


if __name__ == "__main__":
    main()
