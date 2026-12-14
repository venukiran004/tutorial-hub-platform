/* ============================================================================
   LESSON 4.5 — Correlation: What It Does Not Say
   ========================================================================= */
EC.receiveLesson({
  id: "4.5",

  lede: "\"Correlation does not imply causation\" is repeated so often it has stopped carrying information. **The useful version names what else it could be** — confounding, selection, reverse causation, or coincidence — and says which one you can rule out. A correlation is the beginning of an investigation, and Anscombe's quartet shows it is not even a reliable description.",

  objectives: [
    "Compute Pearson and Spearman and choose between them",
    "Reproduce Anscombe's quartet and say what it demonstrates",
    "Name the four alternatives to causation and test for each",
    "Recognise selection effects that create correlations",
    "Say what evidence would upgrade a correlation to a causal claim"
  ],

  prerequisites: ["4.4"],

  blocks: [

    { t: "h2", n: "01", text: "Pearson, Spearman and what each sees", id: "pearson-spearman" },

    {"kind": "trace", "title": "Five relationships, and the two coefficients disagree on three of them", "caption": "**Pearson asks “how close to a straight line” and Spearman asks “does it consistently increase”** — so on the exponential, Pearson's 0.847 against Spearman's 1.000 is not Pearson failing. It is the correct answer to a different question: the relationship is perfectly ordered and not at all straight. **The last row is the warning: a parabola scores about zero on both**, because it rises and then falls, so neither coefficient sees one of the strongest relationships in the list. Only mutual information catches a non-monotonic dependence.", "left": "the true relationship", "codeW": 170, "vars": ["Pearson", "Spearman", "reading"], "steps": [{"code": "linear", "state": ["+0.993", "+0.993", "both agree"], "tone": "good"}, {"code": "exponential", "state": ["+0.847", "+1.000", "perfectly ordered, not straight"], "changed": [0, 1, 2], "tone": "violet"}, {"code": "logarithmic", "state": ["+0.947", "+0.999", "same story, milder"], "changed": [0, 1, 2], "tone": "violet"}, {"code": "a step function", "state": ["+0.866", "+0.866", "monotonic, so both see it"], "changed": [0, 1, 2], "tone": "accent"}, {"code": "a parabola", "state": ["+0.027", "+0.031", "BOTH BLIND - use mutual information"], "changed": [0, 1, 2], "tone": "crit"}], "t": "diagram", "id": "dg-4_5-01-1"},

    { t: "p", text: "**Pearson measures how close a relationship is to a straight line; Spearman measures whether it is consistently increasing or decreasing.** They answer different questions, so Pearson reporting a lower value on a curved relationship is not a failure — it is the correct answer to its own question." },

    { t: "dl", items: [
      ["Pearson correlation", "`r = Cov(X,Y)/(σₓσᵧ)`. Detects **linear** association only, and one extreme point can flip its sign."],
      ["Spearman correlation", "Pearson computed on the ranks. Detects any **monotonic** relationship, and is unaffected by monotonic transforms or outliers."],
      ["Kendall's tau", "The probability that two randomly chosen pairs agree in order, minus the probability they disagree. More interpretable, slower to compute."],
      ["What none of them catch", "Non-monotonic relationships. A parabola scores zero on all three, and mutual information is what detects it."],
      ["Non-linear relationship", "One that no straight line describes. Pearson understates it, Spearman catches it if it is monotonic, and only mutual information catches it in general."]
    ]},

    { t: "code", lang: "python", title: "two coefficients, two questions", code: `
import numpy as np
from scipy import stats

rng = np.random.default_rng(0)

# PEARSON  -- linear association. Covariance divided by the product of
#             the standard deviations.
# SPEARMAN -- Pearson applied to the RANKS. So it detects any monotonic
#             relationship, and is unaffected by any monotonic transform.

x = np.sort(rng.uniform(1, 10, 500))

for name, y in [
    ("linear",       3*x + rng.normal(0, 1, 500)),
    ("exponential",  np.exp(x/2) + rng.normal(0, 1, 500)),
    ("logarithmic",  np.log(x) + rng.normal(0, 0.05, 500)),
    ("step",         (x > 5).astype(float) + rng.normal(0, 0.05, 500)),
    ("parabola",     (x - 5.5)**2 + rng.normal(0, 1, 500)),
]:
    print(f"{name:13s} pearson {stats.pearsonr(x, y).statistic:+.3f}   "
          f"spearman {stats.spearmanr(x, y).statistic:+.3f}")

# linear        pearson +0.993   spearman +0.993
# exponential   pearson +0.847   spearman +1.000
# logarithmic   pearson +0.947   spearman +0.999
# step          pearson +0.866   spearman +0.866
# parabola      pearson +0.027   spearman +0.031
#
# SPEARMAN SEES THE EXPONENTIAL AND LOGARITHMIC RELATIONSHIPS PERFECTLY
# because they are monotonic. Pearson understates both, because it is
# asking how close to a STRAIGHT LINE they are -- which is a different
# question, not a worse measurement.
#
# BOTH MISS THE PARABOLA, because it is not monotonic. Neither
# coefficient is a general dependence detector; mutual information is
# (lesson 3.8).

# SPEARMAN IS ALSO ROBUST, since ranks bound the influence of any
# single point:
xc, yc = x.copy(), (3*x + rng.normal(0, 1, 500))
xc[0], yc[0] = 1000.0, -1000.0                  # one absurd point

stats.pearsonr(xc, yc).statistic                # -0.97  sign FLIPPED
stats.spearmanr(xc, yc).statistic               # +0.98  unmoved
#
# ONE POINT IN FIVE HUNDRED REVERSED THE SIGN OF PEARSON'S r. That is
# the breakdown point of 1/n from lesson 4.1, appearing in a
# correlation.

# WHEN TO USE WHICH:
#
#   PEARSON   the relationship is expected to be linear, and you want
#             a coefficient that feeds a linear model
#   SPEARMAN  monotonic but not linear, ordinal data, outliers present,
#             or you have not looked at a plot yet
#   KENDALL   small samples, many ties -- more interpretable as a
#             probability of concordance, and slower to compute
stats.kendalltau(x, np.exp(x/2)).statistic      # 1.0
`,
      hl: [23, 30, 41],
      caption: "**One point in five hundred flipped the sign of Pearson's `r`.** Spearman was unmoved, because ranks bound the influence of any single observation — the breakdown point from lesson 4.1, in a correlation."
    },

    { t: "h2", n: "02", text: "Anscombe's quartet", id: "anscombe" },

    { t: "p", text: "**Anscombe's quartet is four datasets with identical means, variances, correlations and regression lines** — and four completely different shapes. It is the standard demonstration that summary statistics cannot substitute for looking at the data." },

    { t: "dl", items: [
      ["The quartet", "One genuinely linear relationship, one perfect parabola, one line with a single outlier, and one where a lone point determines the entire slope."],
      ["Leverage", "How far an observation sits from the mean of the predictors, `hᵢᵢ`. A value near 1 means the fitted line passes through that point regardless of everything else."],
      ["Datasaurus", "The modern extension — a dozen wildly different shapes sharing summary statistics to two decimal places."],
      ["The automatable part", "Leverage and a Pearson-versus-Spearman disagreement catch three of the four without a human looking at anything."],
      ["Anscombe's quartet", "Four datasets constructed by Francis Anscombe in 1973 to share every common summary statistic while looking entirely different. The standard argument for plotting your data."]
    ]},

    /* trace:corr-scatter — generated by .build/maths/add_traces.py; edit that script, not this block */
    {
      t: "trace",
      kind: "plot",
      title: "What a correlation coefficient does and does not see",
      caption: "150 simulated points per frame (60 in the last). The first four are bivariate normal with the stated population correlation.",
      xlim: [-3.5, 3.5],
      ylim: [-3.5, 3.5],
      xlabel: "x",
      ylabel: "y",
      hint: "Six steps",
      frames: [
        {
          label: "r ≈ 0",
          points: [
            { x: 0.359, y: 1.511, tone: "accent", r: 2.5 },
            { x: -1.786, y: 1.687, tone: "accent", r: 2.5 },
            { x: -0.047, y: -0.8, tone: "accent", r: 2.5 },
            { x: -0.803, y: -1.083, tone: "accent", r: 2.5 },
            { x: -0.224, y: 0.834, tone: "accent", r: 2.5 },
            { x: 0.584, y: 0.638, tone: "accent", r: 2.5 },
            { x: -1.695, y: -1.571, tone: "accent", r: 2.5 },
            { x: 1.554, y: 0.969, tone: "accent", r: 2.5 },
            { x: 2.183, y: 1.21, tone: "accent", r: 2.5 },
            { x: -1.024, y: 1.285, tone: "accent", r: 2.5 },
            { x: 0.628, y: 0.215, tone: "accent", r: 2.5 },
            { x: -0.82, y: 0.003, tone: "accent", r: 2.5 },
            { x: -0.147, y: 0.893, tone: "accent", r: 2.5 },
            { x: 0.124, y: 1.585, tone: "accent", r: 2.5 },
            { x: -0.774, y: 0.471, tone: "accent", r: 2.5 },
            { x: 0.499, y: -0.864, tone: "accent", r: 2.5 },
            { x: -1.181, y: 1.014, tone: "accent", r: 2.5 },
            { x: 0.517, y: -0.163, tone: "accent", r: 2.5 },
            { x: 0.394, y: -0.675, tone: "accent", r: 2.5 },
            { x: 0.238, y: -0.605, tone: "accent", r: 2.5 },
            { x: 0.189, y: 0.986, tone: "accent", r: 2.5 },
            { x: -0.34, y: 0.85, tone: "accent", r: 2.5 },
            { x: -1.034, y: -0.288, tone: "accent", r: 2.5 },
            { x: -1.365, y: -0.101, tone: "accent", r: 2.5 },
            { x: 0.079, y: -0.197, tone: "accent", r: 2.5 },
            { x: -0.268, y: 1.34, tone: "accent", r: 2.5 },
            { x: 1.424, y: -1.216, tone: "accent", r: 2.5 },
            { x: 1.174, y: -1.723, tone: "accent", r: 2.5 },
            { x: -0.734, y: -0.173, tone: "accent", r: 2.5 },
            { x: 0.111, y: -1.047, tone: "accent", r: 2.5 },
            { x: -0.722, y: 0.077, tone: "accent", r: 2.5 },
            { x: -0.693, y: -0.641, tone: "accent", r: 2.5 },
            { x: 0.666, y: 0.932, tone: "accent", r: 2.5 },
            { x: -0.06, y: 0.018, tone: "accent", r: 2.5 },
            { x: -0.02, y: -0.454, tone: "accent", r: 2.5 },
            { x: -0.511, y: -1.038, tone: "accent", r: 2.5 },
            { x: 0.648, y: -0.084, tone: "accent", r: 2.5 },
            { x: -0.137, y: 0.201, tone: "accent", r: 2.5 },
            { x: 0.531, y: 1.421, tone: "accent", r: 2.5 },
            { x: -0.274, y: -0.401, tone: "accent", r: 2.5 },
            { x: 0.201, y: -0.846, tone: "accent", r: 2.5 },
            { x: 1.272, y: 0.926, tone: "accent", r: 2.5 },
            { x: 0.694, y: -0.12, tone: "accent", r: 2.5 },
            { x: 0.74, y: 1.05, tone: "accent", r: 2.5 },
            { x: 0.5, y: -0.28, tone: "accent", r: 2.5 },
            { x: -1.685, y: 0.947, tone: "accent", r: 2.5 },
            { x: -0.353, y: -0.843, tone: "accent", r: 2.5 },
            { x: 0.891, y: 0.338, tone: "accent", r: 2.5 },
            { x: -1.419, y: -0.099, tone: "accent", r: 2.5 },
            { x: -0.269, y: 0.993, tone: "accent", r: 2.5 },
            { x: -1.895, y: -0.386, tone: "accent", r: 2.5 },
            { x: -0.138, y: 1.419, tone: "accent", r: 2.5 },
            { x: -1.083, y: -2.94, tone: "accent", r: 2.5 },
            { x: -1.384, y: 0.263, tone: "accent", r: 2.5 },
            { x: 0.81, y: 1.734, tone: "accent", r: 2.5 },
            { x: 0.401, y: -0.802, tone: "accent", r: 2.5 },
            { x: 0.884, y: -0.011, tone: "accent", r: 2.5 },
            { x: -0.201, y: 0.018, tone: "accent", r: 2.5 },
            { x: 1.275, y: -0.901, tone: "accent", r: 2.5 },
            { x: -1.024, y: -0.067, tone: "accent", r: 2.5 },
            { x: -0.067, y: -0.814, tone: "accent", r: 2.5 },
            { x: -0.879, y: 0.378, tone: "accent", r: 2.5 },
            { x: 1.338, y: 0.713, tone: "accent", r: 2.5 },
            { x: 0.685, y: 1.246, tone: "accent", r: 2.5 },
            { x: -1.991, y: -1.51, tone: "accent", r: 2.5 },
            { x: -0.705, y: -1.195, tone: "accent", r: 2.5 },
            { x: -0.989, y: 0.07, tone: "accent", r: 2.5 },
            { x: -1.284, y: -0.443, tone: "accent", r: 2.5 },
            { x: -2.043, y: -0.974, tone: "accent", r: 2.5 },
            { x: 1.346, y: -0.543, tone: "accent", r: 2.5 },
            { x: 0.324, y: 0.708, tone: "accent", r: 2.5 },
            { x: -0.491, y: 0.579, tone: "accent", r: 2.5 },
            { x: 0.215, y: 0.697, tone: "accent", r: 2.5 },
            { x: -0.636, y: -1.44, tone: "accent", r: 2.5 },
            { x: -1.022, y: -0.555, tone: "accent", r: 2.5 },
            { x: 0.536, y: -0.204, tone: "accent", r: 2.5 },
            { x: -0.399, y: -0.18, tone: "accent", r: 2.5 },
            { x: 1.1, y: -0.575, tone: "accent", r: 2.5 },
            { x: 1.511, y: -1.228, tone: "accent", r: 2.5 },
            { x: -0.592, y: 0.855, tone: "accent", r: 2.5 },
            { x: 0.518, y: -0.856, tone: "accent", r: 2.5 },
            { x: -0.109, y: -0.709, tone: "accent", r: 2.5 },
            { x: 0.851, y: 0.54, tone: "accent", r: 2.5 },
            { x: -0.713, y: 0.397, tone: "accent", r: 2.5 },
            { x: -0.367, y: -0.072, tone: "accent", r: 2.5 },
            { x: 0.065, y: -0.564, tone: "accent", r: 2.5 },
            { x: 0.425, y: 0.46, tone: "accent", r: 2.5 },
            { x: 0.426, y: 1.105, tone: "accent", r: 2.5 },
            { x: -0.272, y: -1.483, tone: "accent", r: 2.5 },
            { x: -0.489, y: 0.201, tone: "accent", r: 2.5 },
            { x: 0.022, y: 0.579, tone: "accent", r: 2.5 },
            { x: 0.806, y: -0.118, tone: "accent", r: 2.5 },
            { x: -0.11, y: -0.987, tone: "accent", r: 2.5 },
            { x: 1.033, y: -0.264, tone: "accent", r: 2.5 },
            { x: -1.083, y: -1.114, tone: "accent", r: 2.5 },
            { x: -0.415, y: 1.555, tone: "accent", r: 2.5 },
            { x: 0.773, y: -1.694, tone: "accent", r: 2.5 },
            { x: -0.124, y: 0.264, tone: "accent", r: 2.5 },
            { x: 0.627, y: 0.344, tone: "accent", r: 2.5 },
            { x: -0.641, y: 0.412, tone: "accent", r: 2.5 },
            { x: -0.554, y: -2.241, tone: "accent", r: 2.5 },
            { x: -0.709, y: -0.686, tone: "accent", r: 2.5 },
            { x: 0.954, y: 1.056, tone: "accent", r: 2.5 },
            { x: -1.045, y: 0.174, tone: "accent", r: 2.5 },
            { x: 0.09, y: -1.436, tone: "accent", r: 2.5 },
            { x: -2.053, y: -0.093, tone: "accent", r: 2.5 },
            { x: 0.136, y: -0.595, tone: "accent", r: 2.5 },
            { x: -2.711, y: -0.029, tone: "accent", r: 2.5 },
            { x: -0.579, y: -0.889, tone: "accent", r: 2.5 },
            { x: -0.324, y: -1.129, tone: "accent", r: 2.5 },
            { x: 0.56, y: 0.011, tone: "accent", r: 2.5 },
            { x: -0.559, y: 0.282, tone: "accent", r: 2.5 },
            { x: -0.032, y: -1.518, tone: "accent", r: 2.5 },
            { x: -0.144, y: -0.457, tone: "accent", r: 2.5 },
            { x: -1.741, y: -0.652, tone: "accent", r: 2.5 },
            { x: 0.426, y: -0.619, tone: "accent", r: 2.5 },
            { x: 1.408, y: 1.698, tone: "accent", r: 2.5 },
            { x: -0.306, y: 0.553, tone: "accent", r: 2.5 },
            { x: 1.993, y: -0.332, tone: "accent", r: 2.5 },
            { x: -0.899, y: -0.422, tone: "accent", r: 2.5 },
            { x: -1.374, y: -1.349, tone: "accent", r: 2.5 },
            { x: 0.209, y: -0.417, tone: "accent", r: 2.5 },
            { x: 0.246, y: 0.488, tone: "accent", r: 2.5 },
            { x: -0.764, y: -0.194, tone: "accent", r: 2.5 },
            { x: -0.269, y: -0.669, tone: "accent", r: 2.5 },
            { x: -0.836, y: 0.316, tone: "accent", r: 2.5 },
            { x: -0.14, y: 0.332, tone: "accent", r: 2.5 },
            { x: 1.001, y: 1.014, tone: "accent", r: 2.5 },
            { x: -1.112, y: -0.856, tone: "accent", r: 2.5 },
            { x: -0.256, y: 0.124, tone: "accent", r: 2.5 },
            { x: 0.938, y: -0.962, tone: "accent", r: 2.5 },
            { x: -0.437, y: 0.247, tone: "accent", r: 2.5 },
            { x: 1.229, y: 1.379, tone: "accent", r: 2.5 },
            { x: -1.006, y: -0.212, tone: "accent", r: 2.5 },
            { x: -0.808, y: 0.847, tone: "accent", r: 2.5 },
            { x: 0.447, y: -0.358, tone: "accent", r: 2.5 },
            { x: -0.611, y: 0.295, tone: "accent", r: 2.5 },
            { x: 0.98, y: -0.767, tone: "accent", r: 2.5 },
            { x: -0.324, y: 0.113, tone: "accent", r: 2.5 },
            { x: 0.018, y: 0.338, tone: "accent", r: 2.5 },
            { x: -1.0, y: -0.595, tone: "accent", r: 2.5 },
            { x: -2.1, y: 0.056, tone: "accent", r: 2.5 },
            { x: 1.07, y: -2.057, tone: "accent", r: 2.5 },
            { x: -0.632, y: 0.899, tone: "accent", r: 2.5 },
            { x: -0.143, y: -1.895, tone: "accent", r: 2.5 },
            { x: 1.169, y: -1.426, tone: "accent", r: 2.5 },
            { x: 1.371, y: -0.585, tone: "accent", r: 2.5 },
            { x: -0.707, y: 0.027, tone: "accent", r: 2.5 },
            { x: -0.022, y: 0.6, tone: "accent", r: 2.5 },
            { x: 0.503, y: -0.148, tone: "accent", r: 2.5 }
          ],
          vars: "Pearson r = 0.10   Spearman ρ = 0.09",
          note: "**No relationship in the population; this sample gives r = 0.10.** The cloud is round, and a sample correlation of this size from 150 points is within chance: its standard error is about 1/√n ≈ 0.08."
        },
        {
          label: "r ≈ 0.5",
          points: [
            { x: -1.502, y: -0.789, tone: "accent", r: 2.5 },
            { x: -0.305, y: -0.17, tone: "accent", r: 2.5 },
            { x: 0.121, y: 0.044, tone: "accent", r: 2.5 },
            { x: -0.813, y: -0.339, tone: "accent", r: 2.5 },
            { x: -0.542, y: 0.473, tone: "accent", r: 2.5 },
            { x: 0.009, y: 0.445, tone: "accent", r: 2.5 },
            { x: -0.187, y: -1.302, tone: "accent", r: 2.5 },
            { x: -0.606, y: 1.063, tone: "accent", r: 2.5 },
            { x: 0.253, y: 1.405, tone: "accent", r: 2.5 },
            { x: 0.715, y: 1.121, tone: "accent", r: 2.5 },
            { x: 1.23, y: 0.613, tone: "accent", r: 2.5 },
            { x: 0.599, y: 0.051, tone: "accent", r: 2.5 },
            { x: -1.29, y: -0.457, tone: "accent", r: 2.5 },
            { x: -0.85, y: -0.657, tone: "accent", r: 2.5 },
            { x: -1.932, y: -0.903, tone: "accent", r: 2.5 },
            { x: 0.243, y: -0.806, tone: "accent", r: 2.5 },
            { x: -0.92, y: -0.268, tone: "accent", r: 2.5 },
            { x: -0.438, y: 0.275, tone: "accent", r: 2.5 },
            { x: -0.518, y: -0.816, tone: "accent", r: 2.5 },
            { x: -0.663, y: -0.316, tone: "accent", r: 2.5 },
            { x: -0.1, y: -0.442, tone: "accent", r: 2.5 },
            { x: 0.342, y: 0.46, tone: "accent", r: 2.5 },
            { x: -2.403, y: -0.077, tone: "accent", r: 2.5 },
            { x: 0.847, y: -0.207, tone: "accent", r: 2.5 },
            { x: 0.713, y: -0.122, tone: "accent", r: 2.5 },
            { x: 0.163, y: 0.56, tone: "accent", r: 2.5 },
            { x: 0.487, y: 1.096, tone: "accent", r: 2.5 },
            { x: -1.444, y: 0.073, tone: "accent", r: 2.5 },
            { x: -2.074, y: -1.077, tone: "accent", r: 2.5 },
            { x: -1.714, y: -2.213, tone: "accent", r: 2.5 },
            { x: -0.325, y: -0.153, tone: "accent", r: 2.5 },
            { x: -0.893, y: 0.132, tone: "accent", r: 2.5 },
            { x: -0.577, y: 1.137, tone: "accent", r: 2.5 },
            { x: -1.282, y: -0.928, tone: "accent", r: 2.5 },
            { x: 0.073, y: -0.89, tone: "accent", r: 2.5 },
            { x: 2.185, y: 2.104, tone: "accent", r: 2.5 },
            { x: -0.398, y: -0.163, tone: "accent", r: 2.5 },
            { x: 1.165, y: 0.723, tone: "accent", r: 2.5 },
            { x: -1.892, y: -1.155, tone: "accent", r: 2.5 },
            { x: -0.391, y: -0.69, tone: "accent", r: 2.5 },
            { x: -1.293, y: -0.001, tone: "accent", r: 2.5 },
            { x: -0.467, y: -0.86, tone: "accent", r: 2.5 },
            { x: 0.176, y: -0.688, tone: "accent", r: 2.5 },
            { x: -0.048, y: 0.553, tone: "accent", r: 2.5 },
            { x: 0.559, y: 0.341, tone: "accent", r: 2.5 },
            { x: -1.17, y: -1.324, tone: "accent", r: 2.5 },
            { x: -0.529, y: -0.814, tone: "accent", r: 2.5 },
            { x: 0.958, y: 0.976, tone: "accent", r: 2.5 },
            { x: 1.289, y: -0.695, tone: "accent", r: 2.5 },
            { x: 1.224, y: 0.82, tone: "accent", r: 2.5 },
            { x: -1.004, y: -1.56, tone: "accent", r: 2.5 },
            { x: -0.305, y: 0.335, tone: "accent", r: 2.5 },
            { x: -0.103, y: -0.424, tone: "accent", r: 2.5 },
            { x: -2.147, y: -0.803, tone: "accent", r: 2.5 },
            { x: 1.6, y: 2.568, tone: "accent", r: 2.5 },
            { x: -0.974, y: 0.013, tone: "accent", r: 2.5 },
            { x: -0.506, y: 0.327, tone: "accent", r: 2.5 },
            { x: -2.525, y: -0.812, tone: "accent", r: 2.5 },
            { x: -2.08, y: -1.02, tone: "accent", r: 2.5 },
            { x: -1.281, y: -0.331, tone: "accent", r: 2.5 },
            { x: -0.187, y: 2.083, tone: "accent", r: 2.5 },
            { x: -0.386, y: -0.049, tone: "accent", r: 2.5 },
            { x: -0.359, y: 0.126, tone: "accent", r: 2.5 },
            { x: 1.687, y: 1.93, tone: "accent", r: 2.5 },
            { x: 1.556, y: 0.593, tone: "accent", r: 2.5 },
            { x: 2.429, y: 0.74, tone: "accent", r: 2.5 },
            { x: -0.28, y: -0.752, tone: "accent", r: 2.5 },
            { x: 0.156, y: -0.001, tone: "accent", r: 2.5 },
            { x: 1.332, y: 0.641, tone: "accent", r: 2.5 },
            { x: 1.222, y: 0.924, tone: "accent", r: 2.5 },
            { x: 2.091, y: 1.71, tone: "accent", r: 2.5 },
            { x: -1.394, y: -0.187, tone: "accent", r: 2.5 },
            { x: -1.24, y: -0.741, tone: "accent", r: 2.5 },
            { x: 0.407, y: 1.313, tone: "accent", r: 2.5 },
            { x: -0.585, y: -0.317, tone: "accent", r: 2.5 },
            { x: 0.844, y: 1.236, tone: "accent", r: 2.5 },
            { x: -1.588, y: -0.847, tone: "accent", r: 2.5 },
            { x: -0.078, y: 0.467, tone: "accent", r: 2.5 },
            { x: -0.095, y: 0.084, tone: "accent", r: 2.5 },
            { x: -0.901, y: -0.558, tone: "accent", r: 2.5 },
            { x: -0.257, y: 0.128, tone: "accent", r: 2.5 },
            { x: 1.198, y: 0.21, tone: "accent", r: 2.5 },
            { x: -0.125, y: -0.712, tone: "accent", r: 2.5 },
            { x: 0.431, y: -1.396, tone: "accent", r: 2.5 },
            { x: -0.983, y: -1.081, tone: "accent", r: 2.5 },
            { x: -0.205, y: -2.664, tone: "accent", r: 2.5 },
            { x: 0.748, y: 2.145, tone: "accent", r: 2.5 },
            { x: -0.289, y: 0.016, tone: "accent", r: 2.5 },
            { x: -0.191, y: -0.029, tone: "accent", r: 2.5 },
            { x: 0.033, y: -0.966, tone: "accent", r: 2.5 },
            { x: -0.509, y: 0.788, tone: "accent", r: 2.5 },
            { x: 0.146, y: -0.466, tone: "accent", r: 2.5 },
            { x: -0.609, y: 0.435, tone: "accent", r: 2.5 },
            { x: 0.252, y: 0.081, tone: "accent", r: 2.5 },
            { x: -0.854, y: -0.002, tone: "accent", r: 2.5 },
            { x: -1.215, y: -1.337, tone: "accent", r: 2.5 },
            { x: -0.829, y: 0.217, tone: "accent", r: 2.5 },
            { x: 1.554, y: 1.706, tone: "accent", r: 2.5 },
            { x: -0.371, y: -0.442, tone: "accent", r: 2.5 },
            { x: 0.426, y: 1.021, tone: "accent", r: 2.5 },
            { x: -1.045, y: -1.119, tone: "accent", r: 2.5 },
            { x: 0.502, y: 0.304, tone: "accent", r: 2.5 },
            { x: -1.982, y: -0.728, tone: "accent", r: 2.5 },
            { x: 0.482, y: -0.589, tone: "accent", r: 2.5 },
            { x: 1.223, y: 0.923, tone: "accent", r: 2.5 },
            { x: 0.11, y: 0.397, tone: "accent", r: 2.5 },
            { x: 1.005, y: 0.904, tone: "accent", r: 2.5 },
            { x: 0.348, y: -1.308, tone: "accent", r: 2.5 },
            { x: -2.301, y: -1.702, tone: "accent", r: 2.5 },
            { x: 0.158, y: -1.112, tone: "accent", r: 2.5 },
            { x: 0.34, y: 1.382, tone: "accent", r: 2.5 },
            { x: 0.407, y: -1.989, tone: "accent", r: 2.5 },
            { x: -1.402, y: -0.645, tone: "accent", r: 2.5 },
            { x: -0.029, y: -1.103, tone: "accent", r: 2.5 },
            { x: 0.033, y: -0.537, tone: "accent", r: 2.5 },
            { x: -1.451, y: 0.42, tone: "accent", r: 2.5 },
            { x: -1.111, y: -0.06, tone: "accent", r: 2.5 },
            { x: 0.727, y: -0.254, tone: "accent", r: 2.5 },
            { x: -0.585, y: 0.491, tone: "accent", r: 2.5 },
            { x: -1.297, y: -1.314, tone: "accent", r: 2.5 },
            { x: -0.079, y: -0.434, tone: "accent", r: 2.5 },
            { x: 1.382, y: 1.512, tone: "accent", r: 2.5 },
            { x: -0.155, y: -0.524, tone: "accent", r: 2.5 },
            { x: 0.986, y: -0.766, tone: "accent", r: 2.5 },
            { x: -0.802, y: 0.624, tone: "accent", r: 2.5 },
            { x: -0.341, y: 0.3, tone: "accent", r: 2.5 },
            { x: -0.069, y: -0.779, tone: "accent", r: 2.5 },
            { x: 0.164, y: -0.607, tone: "accent", r: 2.5 },
            { x: -2.688, y: -2.436, tone: "accent", r: 2.5 },
            { x: 1.644, y: 0.158, tone: "accent", r: 2.5 },
            { x: -1.66, y: -1.0, tone: "accent", r: 2.5 },
            { x: 0.273, y: -1.04, tone: "accent", r: 2.5 },
            { x: 1.029, y: -0.137, tone: "accent", r: 2.5 },
            { x: -0.751, y: -1.228, tone: "accent", r: 2.5 },
            { x: -1.987, y: -1.423, tone: "accent", r: 2.5 },
            { x: -0.453, y: 0.931, tone: "accent", r: 2.5 },
            { x: 2.167, y: 1.382, tone: "accent", r: 2.5 },
            { x: -0.248, y: 0.864, tone: "accent", r: 2.5 },
            { x: -1.17, y: -0.769, tone: "accent", r: 2.5 },
            { x: 1.738, y: 1.255, tone: "accent", r: 2.5 },
            { x: 0.269, y: 1.561, tone: "accent", r: 2.5 },
            { x: 0.026, y: 0.659, tone: "accent", r: 2.5 },
            { x: -1.629, y: -1.659, tone: "accent", r: 2.5 },
            { x: -0.474, y: -0.812, tone: "accent", r: 2.5 },
            { x: -0.123, y: -0.036, tone: "accent", r: 2.5 },
            { x: -0.109, y: 0.005, tone: "accent", r: 2.5 },
            { x: -0.654, y: 1.257, tone: "accent", r: 2.5 },
            { x: 0.377, y: 0.668, tone: "accent", r: 2.5 },
            { x: 1.326, y: -0.889, tone: "accent", r: 2.5 },
            { x: -1.015, y: -0.742, tone: "accent", r: 2.5 }
          ],
          vars: "Pearson r = 0.57   Spearman ρ = 0.53",
          note: "**r = 0.57, a moderate correlation.** The trend is visible but the scatter is wide: r² = 0.32, so a straight line explains only 32% of the variance of y."
        },
        {
          label: "r ≈ 0.9",
          points: [
            { x: 1.451, y: 1.144, tone: "accent", r: 2.5 },
            { x: 1.459, y: 1.604, tone: "accent", r: 2.5 },
            { x: -1.839, y: -1.278, tone: "accent", r: 2.5 },
            { x: 1.601, y: 0.847, tone: "accent", r: 2.5 },
            { x: -0.933, y: -0.165, tone: "accent", r: 2.5 },
            { x: -0.324, y: 0.16, tone: "accent", r: 2.5 },
            { x: 1.345, y: 1.309, tone: "accent", r: 2.5 },
            { x: -0.374, y: -0.545, tone: "accent", r: 2.5 },
            { x: 0.034, y: 0.352, tone: "accent", r: 2.5 },
            { x: 0.798, y: 0.366, tone: "accent", r: 2.5 },
            { x: -0.813, y: -0.693, tone: "accent", r: 2.5 },
            { x: 0.845, y: 1.049, tone: "accent", r: 2.5 },
            { x: 0.376, y: 0.672, tone: "accent", r: 2.5 },
            { x: 0.045, y: -0.073, tone: "accent", r: 2.5 },
            { x: 0.682, y: 0.782, tone: "accent", r: 2.5 },
            { x: -0.404, y: 0.452, tone: "accent", r: 2.5 },
            { x: 0.319, y: -0.274, tone: "accent", r: 2.5 },
            { x: -1.586, y: -2.488, tone: "accent", r: 2.5 },
            { x: -1.44, y: -1.817, tone: "accent", r: 2.5 },
            { x: -1.335, y: -1.409, tone: "accent", r: 2.5 },
            { x: -0.557, y: -0.536, tone: "accent", r: 2.5 },
            { x: -0.029, y: 0.211, tone: "accent", r: 2.5 },
            { x: 0.5, y: 0.721, tone: "accent", r: 2.5 },
            { x: 1.199, y: 0.878, tone: "accent", r: 2.5 },
            { x: 0.501, y: 0.463, tone: "accent", r: 2.5 },
            { x: -1.013, y: -1.381, tone: "accent", r: 2.5 },
            { x: 1.076, y: 0.578, tone: "accent", r: 2.5 },
            { x: 0.258, y: 0.514, tone: "accent", r: 2.5 },
            { x: 0.782, y: 0.655, tone: "accent", r: 2.5 },
            { x: 0.545, y: 0.586, tone: "accent", r: 2.5 },
            { x: 1.822, y: 2.091, tone: "accent", r: 2.5 },
            { x: -0.722, y: -1.093, tone: "accent", r: 2.5 },
            { x: 0.264, y: -0.14, tone: "accent", r: 2.5 },
            { x: -1.125, y: -0.839, tone: "accent", r: 2.5 },
            { x: -2.787, y: -2.876, tone: "accent", r: 2.5 },
            { x: 0.951, y: 0.74, tone: "accent", r: 2.5 },
            { x: 1.167, y: 1.265, tone: "accent", r: 2.5 },
            { x: -0.522, y: -0.104, tone: "accent", r: 2.5 },
            { x: -0.318, y: -0.496, tone: "accent", r: 2.5 },
            { x: -1.409, y: -1.142, tone: "accent", r: 2.5 },
            { x: -0.57, y: -1.085, tone: "accent", r: 2.5 },
            { x: 0.933, y: 0.656, tone: "accent", r: 2.5 },
            { x: 0.845, y: -0.123, tone: "accent", r: 2.5 },
            { x: -1.153, y: -1.236, tone: "accent", r: 2.5 },
            { x: -1.032, y: -0.673, tone: "accent", r: 2.5 },
            { x: -1.622, y: -1.351, tone: "accent", r: 2.5 },
            { x: -0.243, y: -0.558, tone: "accent", r: 2.5 },
            { x: -0.561, y: 0.243, tone: "accent", r: 2.5 },
            { x: 1.822, y: 1.527, tone: "accent", r: 2.5 },
            { x: -0.688, y: 0.057, tone: "accent", r: 2.5 },
            { x: 1.106, y: 0.93, tone: "accent", r: 2.5 },
            { x: -0.914, y: 0.502, tone: "accent", r: 2.5 },
            { x: 0.803, y: 0.762, tone: "accent", r: 2.5 },
            { x: -0.65, y: -0.934, tone: "accent", r: 2.5 },
            { x: -0.555, y: -0.337, tone: "accent", r: 2.5 },
            { x: 0.181, y: 0.373, tone: "accent", r: 2.5 },
            { x: -1.803, y: -1.71, tone: "accent", r: 2.5 },
            { x: 0.482, y: 0.186, tone: "accent", r: 2.5 },
            { x: -0.561, y: -0.057, tone: "accent", r: 2.5 },
            { x: -0.319, y: -0.14, tone: "accent", r: 2.5 },
            { x: -2.519, y: -2.82, tone: "accent", r: 2.5 },
            { x: 0.88, y: 1.043, tone: "accent", r: 2.5 },
            { x: -0.03, y: 0.268, tone: "accent", r: 2.5 },
            { x: -1.398, y: -1.197, tone: "accent", r: 2.5 },
            { x: -0.037, y: 0.237, tone: "accent", r: 2.5 },
            { x: -0.563, y: -0.562, tone: "accent", r: 2.5 },
            { x: 0.299, y: 0.639, tone: "accent", r: 2.5 },
            { x: 0.341, y: -0.13, tone: "accent", r: 2.5 },
            { x: -0.657, y: -0.849, tone: "accent", r: 2.5 },
            { x: 0.272, y: 0.602, tone: "accent", r: 2.5 },
            { x: 0.697, y: 0.657, tone: "accent", r: 2.5 },
            { x: 1.194, y: 0.55, tone: "accent", r: 2.5 },
            { x: -0.733, y: -0.001, tone: "accent", r: 2.5 },
            { x: 0.493, y: 1.048, tone: "accent", r: 2.5 },
            { x: -1.471, y: -0.763, tone: "accent", r: 2.5 },
            { x: 1.091, y: 0.835, tone: "accent", r: 2.5 },
            { x: -1.687, y: -1.674, tone: "accent", r: 2.5 },
            { x: -0.25, y: 0.104, tone: "accent", r: 2.5 },
            { x: -0.576, y: -0.782, tone: "accent", r: 2.5 },
            { x: -0.043, y: 0.282, tone: "accent", r: 2.5 },
            { x: -0.208, y: -0.492, tone: "accent", r: 2.5 },
            { x: -1.545, y: -1.123, tone: "accent", r: 2.5 },
            { x: 0.317, y: 0.114, tone: "accent", r: 2.5 },
            { x: -0.476, y: -1.508, tone: "accent", r: 2.5 },
            { x: -0.091, y: -0.311, tone: "accent", r: 2.5 },
            { x: 0.338, y: 0.778, tone: "accent", r: 2.5 },
            { x: -1.104, y: 0.307, tone: "accent", r: 2.5 },
            { x: -0.003, y: 0.21, tone: "accent", r: 2.5 },
            { x: 1.0, y: 1.501, tone: "accent", r: 2.5 },
            { x: 0.389, y: 0.54, tone: "accent", r: 2.5 },
            { x: -1.667, y: -1.086, tone: "accent", r: 2.5 },
            { x: -0.91, y: -0.284, tone: "accent", r: 2.5 },
            { x: 0.491, y: 0.131, tone: "accent", r: 2.5 },
            { x: 1.206, y: 1.51, tone: "accent", r: 2.5 },
            { x: -1.986, y: -2.076, tone: "accent", r: 2.5 },
            { x: -0.087, y: -0.173, tone: "accent", r: 2.5 },
            { x: -0.211, y: -0.971, tone: "accent", r: 2.5 },
            { x: -1.217, y: -0.681, tone: "accent", r: 2.5 },
            { x: 0.743, y: 0.347, tone: "accent", r: 2.5 },
            { x: 0.591, y: 0.89, tone: "accent", r: 2.5 },
            { x: -1.326, y: -1.717, tone: "accent", r: 2.5 },
            { x: 1.34, y: 1.437, tone: "accent", r: 2.5 },
            { x: -0.555, y: -0.188, tone: "accent", r: 2.5 },
            { x: 0.376, y: 0.753, tone: "accent", r: 2.5 },
            { x: -0.836, y: -1.518, tone: "accent", r: 2.5 },
            { x: 0.026, y: 0.346, tone: "accent", r: 2.5 },
            { x: -0.745, y: -0.947, tone: "accent", r: 2.5 },
            { x: 1.948, y: 1.642, tone: "accent", r: 2.5 },
            { x: 1.391, y: 1.198, tone: "accent", r: 2.5 },
            { x: -0.965, y: -1.209, tone: "accent", r: 2.5 },
            { x: 0.087, y: -0.416, tone: "accent", r: 2.5 },
            { x: -0.862, y: -1.106, tone: "accent", r: 2.5 },
            { x: 0.505, y: 1.374, tone: "accent", r: 2.5 },
            { x: -0.572, y: -0.232, tone: "accent", r: 2.5 },
            { x: 1.533, y: 2.203, tone: "accent", r: 2.5 },
            { x: -1.731, y: -1.759, tone: "accent", r: 2.5 },
            { x: 0.334, y: 0.107, tone: "accent", r: 2.5 },
            { x: -0.783, y: -1.452, tone: "accent", r: 2.5 },
            { x: -0.847, y: 0.076, tone: "accent", r: 2.5 },
            { x: -0.656, y: 0.255, tone: "accent", r: 2.5 },
            { x: -0.037, y: -0.143, tone: "accent", r: 2.5 },
            { x: -0.953, y: -0.956, tone: "accent", r: 2.5 },
            { x: -0.088, y: -0.238, tone: "accent", r: 2.5 },
            { x: 1.163, y: 1.056, tone: "accent", r: 2.5 },
            { x: -1.009, y: -0.497, tone: "accent", r: 2.5 },
            { x: -0.08, y: 0.088, tone: "accent", r: 2.5 },
            { x: 0.863, y: 0.814, tone: "accent", r: 2.5 },
            { x: 0.1, y: 0.07, tone: "accent", r: 2.5 },
            { x: -0.22, y: -0.032, tone: "accent", r: 2.5 },
            { x: -1.443, y: -1.068, tone: "accent", r: 2.5 },
            { x: -0.314, y: -0.826, tone: "accent", r: 2.5 },
            { x: 0.688, y: 0.741, tone: "accent", r: 2.5 },
            { x: -0.349, y: 0.01, tone: "accent", r: 2.5 },
            { x: 1.582, y: 1.695, tone: "accent", r: 2.5 },
            { x: -0.135, y: -0.252, tone: "accent", r: 2.5 },
            { x: 0.629, y: 0.763, tone: "accent", r: 2.5 },
            { x: -0.041, y: 0.203, tone: "accent", r: 2.5 },
            { x: 2.06, y: 1.691, tone: "accent", r: 2.5 },
            { x: -1.625, y: -1.489, tone: "accent", r: 2.5 },
            { x: 0.727, y: 0.62, tone: "accent", r: 2.5 },
            { x: 0.844, y: 1.514, tone: "accent", r: 2.5 },
            { x: -1.684, y: -1.254, tone: "accent", r: 2.5 },
            { x: -1.374, y: -1.127, tone: "accent", r: 2.5 },
            { x: -1.523, y: -1.201, tone: "accent", r: 2.5 },
            { x: -1.473, y: -1.442, tone: "accent", r: 2.5 },
            { x: 0.096, y: -0.111, tone: "accent", r: 2.5 },
            { x: 0.69, y: 0.032, tone: "accent", r: 2.5 },
            { x: -1.715, y: -1.048, tone: "accent", r: 2.5 },
            { x: -1.049, y: -0.561, tone: "accent", r: 2.5 },
            { x: -0.449, y: -0.186, tone: "accent", r: 2.5 }
          ],
          vars: "Pearson r = 0.91   Spearman ρ = 0.90",
          note: "**r = 0.91, a strong correlation.** The points hug a line, r² = 0.83. Even here 17% of the variance is unexplained, and r says nothing about the slope: it would be the same if y were measured in different units."
        },
        {
          label: "r ≈ −0.7",
          points: [
            { x: 1.151, y: -1.13, tone: "accent", r: 2.5 },
            { x: 1.341, y: -1.784, tone: "accent", r: 2.5 },
            { x: 0.088, y: -0.251, tone: "accent", r: 2.5 },
            { x: 1.411, y: -0.347, tone: "accent", r: 2.5 },
            { x: -1.16, y: 0.833, tone: "accent", r: 2.5 },
            { x: 0.882, y: -1.182, tone: "accent", r: 2.5 },
            { x: -1.641, y: 0.251, tone: "accent", r: 2.5 },
            { x: -0.836, y: 0.809, tone: "accent", r: 2.5 },
            { x: 0.703, y: 0.152, tone: "accent", r: 2.5 },
            { x: -0.204, y: 0.006, tone: "accent", r: 2.5 },
            { x: -1.792, y: 0.645, tone: "accent", r: 2.5 },
            { x: -1.848, y: 1.273, tone: "accent", r: 2.5 },
            { x: 1.321, y: -0.03, tone: "accent", r: 2.5 },
            { x: -2.614, y: 3.634, tone: "accent", r: 2.5 },
            { x: -0.122, y: -1.475, tone: "accent", r: 2.5 },
            { x: -0.272, y: 0.35, tone: "accent", r: 2.5 },
            { x: 0.432, y: -0.455, tone: "accent", r: 2.5 },
            { x: 0.889, y: -0.168, tone: "accent", r: 2.5 },
            { x: -0.054, y: -0.032, tone: "accent", r: 2.5 },
            { x: 2.052, y: -1.785, tone: "accent", r: 2.5 },
            { x: 1.559, y: -0.923, tone: "accent", r: 2.5 },
            { x: -0.796, y: -0.689, tone: "accent", r: 2.5 },
            { x: -0.2, y: -0.646, tone: "accent", r: 2.5 },
            { x: -0.383, y: 0.795, tone: "accent", r: 2.5 },
            { x: -1.307, y: 0.781, tone: "accent", r: 2.5 },
            { x: -1.023, y: 0.034, tone: "accent", r: 2.5 },
            { x: -0.43, y: 0.316, tone: "accent", r: 2.5 },
            { x: -0.263, y: 0.316, tone: "accent", r: 2.5 },
            { x: -1.107, y: 0.903, tone: "accent", r: 2.5 },
            { x: 0.662, y: 0.471, tone: "accent", r: 2.5 },
            { x: -0.182, y: -0.166, tone: "accent", r: 2.5 },
            { x: 0.788, y: -0.718, tone: "accent", r: 2.5 },
            { x: 0.238, y: 0.314, tone: "accent", r: 2.5 },
            { x: 0.378, y: 0.207, tone: "accent", r: 2.5 },
            { x: 0.813, y: 0.468, tone: "accent", r: 2.5 },
            { x: 0.265, y: 0.314, tone: "accent", r: 2.5 },
            { x: -0.897, y: -0.055, tone: "accent", r: 2.5 },
            { x: -1.144, y: 0.879, tone: "accent", r: 2.5 },
            { x: -1.647, y: 0.17, tone: "accent", r: 2.5 },
            { x: 0.885, y: -2.365, tone: "accent", r: 2.5 },
            { x: 1.453, y: -1.703, tone: "accent", r: 2.5 },
            { x: -0.378, y: -0.329, tone: "accent", r: 2.5 },
            { x: 0.02, y: -0.5, tone: "accent", r: 2.5 },
            { x: -0.431, y: 1.019, tone: "accent", r: 2.5 },
            { x: -0.054, y: 0.592, tone: "accent", r: 2.5 },
            { x: -1.345, y: 1.883, tone: "accent", r: 2.5 },
            { x: 1.279, y: -1.401, tone: "accent", r: 2.5 },
            { x: 0.558, y: 0.107, tone: "accent", r: 2.5 },
            { x: -0.132, y: 0.832, tone: "accent", r: 2.5 },
            { x: 1.918, y: -0.809, tone: "accent", r: 2.5 },
            { x: 0.479, y: 0.295, tone: "accent", r: 2.5 },
            { x: -0.802, y: 0.162, tone: "accent", r: 2.5 },
            { x: 0.953, y: -0.46, tone: "accent", r: 2.5 },
            { x: -1.412, y: 0.744, tone: "accent", r: 2.5 },
            { x: 0.234, y: -1.783, tone: "accent", r: 2.5 },
            { x: 0.549, y: -1.1, tone: "accent", r: 2.5 },
            { x: 0.487, y: -0.009, tone: "accent", r: 2.5 },
            { x: 0.01, y: -0.854, tone: "accent", r: 2.5 },
            { x: 0.311, y: -0.363, tone: "accent", r: 2.5 },
            { x: -0.088, y: 0.194, tone: "accent", r: 2.5 },
            { x: 0.368, y: 0.054, tone: "accent", r: 2.5 },
            { x: -0.134, y: -0.665, tone: "accent", r: 2.5 },
            { x: 0.869, y: 0.55, tone: "accent", r: 2.5 },
            { x: 1.685, y: 0.189, tone: "accent", r: 2.5 },
            { x: 0.734, y: -0.188, tone: "accent", r: 2.5 },
            { x: 1.428, y: -1.506, tone: "accent", r: 2.5 },
            { x: -1.756, y: 0.859, tone: "accent", r: 2.5 },
            { x: 0.781, y: -0.54, tone: "accent", r: 2.5 },
            { x: -0.886, y: -0.247, tone: "accent", r: 2.5 },
            { x: 1.254, y: -1.035, tone: "accent", r: 2.5 },
            { x: 0.012, y: 0.549, tone: "accent", r: 2.5 },
            { x: 0.39, y: 0.089, tone: "accent", r: 2.5 },
            { x: -1.563, y: 0.632, tone: "accent", r: 2.5 },
            { x: -0.636, y: 1.213, tone: "accent", r: 2.5 },
            { x: -1.311, y: 1.019, tone: "accent", r: 2.5 },
            { x: 0.059, y: 0.004, tone: "accent", r: 2.5 },
            { x: 0.818, y: -0.045, tone: "accent", r: 2.5 },
            { x: -0.587, y: -0.167, tone: "accent", r: 2.5 },
            { x: -0.644, y: -0.162, tone: "accent", r: 2.5 },
            { x: 1.018, y: -1.804, tone: "accent", r: 2.5 },
            { x: 0.023, y: 0.069, tone: "accent", r: 2.5 },
            { x: 0.301, y: 0.114, tone: "accent", r: 2.5 },
            { x: -2.169, y: 1.316, tone: "accent", r: 2.5 },
            { x: -0.284, y: 0.497, tone: "accent", r: 2.5 },
            { x: 0.882, y: -1.26, tone: "accent", r: 2.5 },
            { x: -0.174, y: 0.201, tone: "accent", r: 2.5 },
            { x: 1.039, y: -0.455, tone: "accent", r: 2.5 },
            { x: 0.024, y: 0.464, tone: "accent", r: 2.5 },
            { x: -1.914, y: 0.957, tone: "accent", r: 2.5 },
            { x: -0.711, y: 1.074, tone: "accent", r: 2.5 },
            { x: 0.761, y: -0.802, tone: "accent", r: 2.5 },
            { x: -0.07, y: -0.812, tone: "accent", r: 2.5 },
            { x: -1.019, y: 0.437, tone: "accent", r: 2.5 },
            { x: 2.137, y: -1.514, tone: "accent", r: 2.5 },
            { x: 0.576, y: -0.295, tone: "accent", r: 2.5 },
            { x: -0.301, y: 0.071, tone: "accent", r: 2.5 },
            { x: -0.613, y: -1.296, tone: "accent", r: 2.5 },
            { x: -0.062, y: -0.796, tone: "accent", r: 2.5 },
            { x: -0.748, y: 0.159, tone: "accent", r: 2.5 },
            { x: 0.624, y: -0.551, tone: "accent", r: 2.5 },
            { x: 0.765, y: -1.302, tone: "accent", r: 2.5 },
            { x: 0.589, y: -0.287, tone: "accent", r: 2.5 },
            { x: 1.591, y: -1.016, tone: "accent", r: 2.5 },
            { x: -0.06, y: -0.321, tone: "accent", r: 2.5 },
            { x: 0.075, y: 0.685, tone: "accent", r: 2.5 },
            { x: -1.424, y: 0.636, tone: "accent", r: 2.5 },
            { x: -1.19, y: 1.214, tone: "accent", r: 2.5 },
            { x: -1.571, y: 0.77, tone: "accent", r: 2.5 },
            { x: 0.113, y: -0.2, tone: "accent", r: 2.5 },
            { x: 0.969, y: -1.315, tone: "accent", r: 2.5 },
            { x: -0.388, y: 1.223, tone: "accent", r: 2.5 },
            { x: -0.481, y: 0.688, tone: "accent", r: 2.5 },
            { x: 1.176, y: 0.37, tone: "accent", r: 2.5 },
            { x: 0.756, y: -1.669, tone: "accent", r: 2.5 },
            { x: 0.762, y: -0.636, tone: "accent", r: 2.5 },
            { x: 0.708, y: -0.135, tone: "accent", r: 2.5 },
            { x: 1.726, y: -1.109, tone: "accent", r: 2.5 },
            { x: -1.243, y: 1.891, tone: "accent", r: 2.5 },
            { x: 0.047, y: -0.511, tone: "accent", r: 2.5 },
            { x: -1.61, y: 0.317, tone: "accent", r: 2.5 },
            { x: 0.088, y: -1.364, tone: "accent", r: 2.5 },
            { x: 0.83, y: 0.543, tone: "accent", r: 2.5 },
            { x: 0.799, y: -0.004, tone: "accent", r: 2.5 },
            { x: 0.77, y: -1.197, tone: "accent", r: 2.5 },
            { x: 0.919, y: -0.139, tone: "accent", r: 2.5 },
            { x: 0.542, y: -1.062, tone: "accent", r: 2.5 },
            { x: 0.586, y: 0.566, tone: "accent", r: 2.5 },
            { x: 0.624, y: 0.702, tone: "accent", r: 2.5 },
            { x: -0.442, y: 0.238, tone: "accent", r: 2.5 },
            { x: -1.239, y: 0.789, tone: "accent", r: 2.5 },
            { x: 0.866, y: -0.799, tone: "accent", r: 2.5 },
            { x: 0.943, y: -1.852, tone: "accent", r: 2.5 },
            { x: 0.744, y: -0.731, tone: "accent", r: 2.5 },
            { x: -0.491, y: 1.341, tone: "accent", r: 2.5 },
            { x: 0.271, y: -0.107, tone: "accent", r: 2.5 },
            { x: -0.248, y: -0.831, tone: "accent", r: 2.5 },
            { x: -0.631, y: 0.068, tone: "accent", r: 2.5 },
            { x: -0.869, y: 0.448, tone: "accent", r: 2.5 },
            { x: 1.037, y: -0.8, tone: "accent", r: 2.5 },
            { x: 0.006, y: -1.007, tone: "accent", r: 2.5 },
            { x: -0.798, y: 1.024, tone: "accent", r: 2.5 },
            { x: -0.243, y: 0.289, tone: "accent", r: 2.5 },
            { x: -0.544, y: -1.579, tone: "accent", r: 2.5 },
            { x: 0.346, y: -0.693, tone: "accent", r: 2.5 },
            { x: -0.86, y: -0.138, tone: "accent", r: 2.5 },
            { x: -0.404, y: 0.414, tone: "accent", r: 2.5 },
            { x: -1.58, y: 1.022, tone: "accent", r: 2.5 },
            { x: 0.09, y: 0.084, tone: "accent", r: 2.5 },
            { x: -0.033, y: 0.995, tone: "accent", r: 2.5 },
            { x: -0.948, y: -0.117, tone: "accent", r: 2.5 }
          ],
          vars: "Pearson r = -0.66   Spearman ρ = -0.64",
          note: "**r = -0.66: negative correlation.** y tends to fall as x rises. The sign gives the direction and |r| the strength of the linear association."
        },
        {
          label: "curved",
          points: [
            { x: 1.036, y: -0.343, tone: "accent", r: 2.5 },
            { x: 2.087, y: 2.572, tone: "accent", r: 2.5 },
            { x: 0.315, y: -1.483, tone: "accent", r: 2.5 },
            { x: -1.723, y: 1.4, tone: "accent", r: 2.5 },
            { x: -0.729, y: -0.786, tone: "accent", r: 2.5 },
            { x: -0.531, y: -1.242, tone: "accent", r: 2.5 },
            { x: 1.667, y: 1.009, tone: "accent", r: 2.5 },
            { x: 0.789, y: -0.791, tone: "accent", r: 2.5 },
            { x: -0.214, y: -1.686, tone: "accent", r: 2.5 },
            { x: -0.792, y: -0.84, tone: "accent", r: 2.5 },
            { x: 1.453, y: 0.369, tone: "accent", r: 2.5 },
            { x: -0.424, y: -2.17, tone: "accent", r: 2.5 },
            { x: 1.29, y: 0.444, tone: "accent", r: 2.5 },
            { x: -0.23, y: -1.771, tone: "accent", r: 2.5 },
            { x: 0.701, y: -0.873, tone: "accent", r: 2.5 },
            { x: 1.784, y: 1.73, tone: "accent", r: 2.5 },
            { x: 0.604, y: -1.362, tone: "accent", r: 2.5 },
            { x: 1.689, y: 0.975, tone: "accent", r: 2.5 },
            { x: -0.012, y: -1.144, tone: "accent", r: 2.5 },
            { x: -1.382, y: 0.365, tone: "accent", r: 2.5 },
            { x: -1.47, y: 0.867, tone: "accent", r: 2.5 },
            { x: -1.646, y: 1.193, tone: "accent", r: 2.5 },
            { x: -0.779, y: -0.766, tone: "accent", r: 2.5 },
            { x: -1.952, y: 2.269, tone: "accent", r: 2.5 },
            { x: -1.473, y: 0.266, tone: "accent", r: 2.5 },
            { x: -0.468, y: -1.561, tone: "accent", r: 2.5 },
            { x: 1.447, y: 0.587, tone: "accent", r: 2.5 },
            { x: -0.161, y: -1.853, tone: "accent", r: 2.5 },
            { x: 1.891, y: 1.897, tone: "accent", r: 2.5 },
            { x: -0.612, y: -1.247, tone: "accent", r: 2.5 },
            { x: 2.009, y: 2.705, tone: "accent", r: 2.5 },
            { x: 1.954, y: 2.608, tone: "accent", r: 2.5 },
            { x: 1.612, y: 0.512, tone: "accent", r: 2.5 },
            { x: 0.506, y: -1.24, tone: "accent", r: 2.5 },
            { x: -1.175, y: 0.215, tone: "accent", r: 2.5 },
            { x: 0.077, y: -1.913, tone: "accent", r: 2.5 },
            { x: 0.402, y: -1.691, tone: "accent", r: 2.5 },
            { x: -0.145, y: -1.295, tone: "accent", r: 2.5 },
            { x: 1.669, y: 1.23, tone: "accent", r: 2.5 },
            { x: -0.385, y: -1.579, tone: "accent", r: 2.5 },
            { x: -2.049, y: 2.651, tone: "accent", r: 2.5 },
            { x: -2.051, y: 2.783, tone: "accent", r: 2.5 },
            { x: -0.142, y: -1.551, tone: "accent", r: 2.5 },
            { x: 2.105, y: 2.928, tone: "accent", r: 2.5 },
            { x: 0.279, y: -1.463, tone: "accent", r: 2.5 },
            { x: -0.38, y: -1.35, tone: "accent", r: 2.5 },
            { x: 0.518, y: -1.27, tone: "accent", r: 2.5 },
            { x: 1.571, y: 0.982, tone: "accent", r: 2.5 },
            { x: -0.677, y: -1.164, tone: "accent", r: 2.5 },
            { x: 1.298, y: 0.366, tone: "accent", r: 2.5 },
            { x: -1.896, y: 1.942, tone: "accent", r: 2.5 },
            { x: -0.503, y: -1.449, tone: "accent", r: 2.5 },
            { x: -0.522, y: -1.65, tone: "accent", r: 2.5 },
            { x: -0.068, y: -1.753, tone: "accent", r: 2.5 },
            { x: 0.127, y: -1.528, tone: "accent", r: 2.5 },
            { x: -0.881, y: -0.847, tone: "accent", r: 2.5 },
            { x: -1.53, y: 0.903, tone: "accent", r: 2.5 },
            { x: 1.783, y: 1.323, tone: "accent", r: 2.5 },
            { x: 0.53, y: -1.45, tone: "accent", r: 2.5 },
            { x: -1.871, y: 1.452, tone: "accent", r: 2.5 },
            { x: 0.698, y: -1.158, tone: "accent", r: 2.5 },
            { x: -1.814, y: 1.937, tone: "accent", r: 2.5 },
            { x: -0.285, y: -1.39, tone: "accent", r: 2.5 },
            { x: -1.872, y: 1.828, tone: "accent", r: 2.5 },
            { x: 2.105, y: 2.963, tone: "accent", r: 2.5 },
            { x: -0.356, y: -1.391, tone: "accent", r: 2.5 },
            { x: 0.602, y: -1.432, tone: "accent", r: 2.5 },
            { x: 0.825, y: -1.145, tone: "accent", r: 2.5 },
            { x: -2.104, y: 2.625, tone: "accent", r: 2.5 },
            { x: 2.072, y: 2.815, tone: "accent", r: 2.5 },
            { x: -1.491, y: 0.776, tone: "accent", r: 2.5 },
            { x: -2.074, y: 2.809, tone: "accent", r: 2.5 },
            { x: -0.16, y: -1.622, tone: "accent", r: 2.5 },
            { x: -0.025, y: -1.136, tone: "accent", r: 2.5 },
            { x: 1.884, y: 1.915, tone: "accent", r: 2.5 },
            { x: 0.437, y: -1.278, tone: "accent", r: 2.5 },
            { x: 1.496, y: 0.695, tone: "accent", r: 2.5 },
            { x: -0.647, y: -0.919, tone: "accent", r: 2.5 },
            { x: 0.086, y: -1.976, tone: "accent", r: 2.5 },
            { x: 0.063, y: -1.458, tone: "accent", r: 2.5 },
            { x: -0.912, y: -0.8, tone: "accent", r: 2.5 },
            { x: 0.122, y: -1.592, tone: "accent", r: 2.5 },
            { x: -1.898, y: 1.768, tone: "accent", r: 2.5 },
            { x: 0.386, y: -1.61, tone: "accent", r: 2.5 },
            { x: -2.076, y: 3.01, tone: "accent", r: 2.5 },
            { x: -1.4, y: 0.582, tone: "accent", r: 2.5 },
            { x: 1.822, y: 1.396, tone: "accent", r: 2.5 },
            { x: 1.236, y: -0.0, tone: "accent", r: 2.5 },
            { x: -0.886, y: -0.917, tone: "accent", r: 2.5 },
            { x: 0.657, y: -0.9, tone: "accent", r: 2.5 },
            { x: -0.884, y: -0.698, tone: "accent", r: 2.5 },
            { x: -1.449, y: 0.696, tone: "accent", r: 2.5 },
            { x: -0.561, y: -1.285, tone: "accent", r: 2.5 },
            { x: -2.028, y: 2.54, tone: "accent", r: 2.5 },
            { x: -0.276, y: -1.664, tone: "accent", r: 2.5 },
            { x: -1.596, y: 0.605, tone: "accent", r: 2.5 },
            { x: 0.154, y: -1.697, tone: "accent", r: 2.5 },
            { x: 0.381, y: -1.15, tone: "accent", r: 2.5 },
            { x: 1.264, y: 0.331, tone: "accent", r: 2.5 },
            { x: 2.039, y: 2.362, tone: "accent", r: 2.5 },
            { x: 0.809, y: -1.136, tone: "accent", r: 2.5 },
            { x: 1.264, y: -0.167, tone: "accent", r: 2.5 },
            { x: 1.217, y: -0.293, tone: "accent", r: 2.5 },
            { x: 1.433, y: 0.184, tone: "accent", r: 2.5 },
            { x: 0.744, y: -1.201, tone: "accent", r: 2.5 },
            { x: 0.577, y: -1.105, tone: "accent", r: 2.5 },
            { x: 1.749, y: 1.638, tone: "accent", r: 2.5 },
            { x: 0.861, y: -0.451, tone: "accent", r: 2.5 },
            { x: 1.676, y: 1.175, tone: "accent", r: 2.5 },
            { x: 1.108, y: -0.876, tone: "accent", r: 2.5 },
            { x: -1.698, y: 1.153, tone: "accent", r: 2.5 },
            { x: 1.386, y: 0.072, tone: "accent", r: 2.5 },
            { x: 1.289, y: -0.018, tone: "accent", r: 2.5 },
            { x: -0.459, y: -1.563, tone: "accent", r: 2.5 },
            { x: 0.464, y: -1.154, tone: "accent", r: 2.5 },
            { x: -0.466, y: -1.581, tone: "accent", r: 2.5 },
            { x: 2.164, y: 3.083, tone: "accent", r: 2.5 },
            { x: -0.428, y: -0.991, tone: "accent", r: 2.5 },
            { x: 0.83, y: -0.914, tone: "accent", r: 2.5 },
            { x: -0.125, y: -1.977, tone: "accent", r: 2.5 },
            { x: 0.512, y: -1.126, tone: "accent", r: 2.5 },
            { x: -1.637, y: 1.19, tone: "accent", r: 2.5 },
            { x: -1.602, y: 1.095, tone: "accent", r: 2.5 },
            { x: -0.901, y: -0.625, tone: "accent", r: 2.5 },
            { x: -0.918, y: -0.982, tone: "accent", r: 2.5 },
            { x: 0.766, y: -1.248, tone: "accent", r: 2.5 },
            { x: -0.529, y: -1.285, tone: "accent", r: 2.5 },
            { x: 1.235, y: -0.477, tone: "accent", r: 2.5 },
            { x: -0.546, y: -1.501, tone: "accent", r: 2.5 },
            { x: 1.026, y: -0.276, tone: "accent", r: 2.5 },
            { x: -0.07, y: -1.897, tone: "accent", r: 2.5 },
            { x: -0.688, y: -1.046, tone: "accent", r: 2.5 },
            { x: -1.547, y: 1.041, tone: "accent", r: 2.5 },
            { x: -0.422, y: -1.438, tone: "accent", r: 2.5 },
            { x: -0.539, y: -1.417, tone: "accent", r: 2.5 },
            { x: -1.984, y: 2.646, tone: "accent", r: 2.5 },
            { x: 0.543, y: -1.631, tone: "accent", r: 2.5 },
            { x: -1.817, y: 2.093, tone: "accent", r: 2.5 },
            { x: -1.008, y: -0.797, tone: "accent", r: 2.5 },
            { x: -0.827, y: -0.91, tone: "accent", r: 2.5 },
            { x: 1.512, y: 0.425, tone: "accent", r: 2.5 },
            { x: -0.618, y: -1.474, tone: "accent", r: 2.5 },
            { x: -2.147, y: 3.241, tone: "accent", r: 2.5 },
            { x: -0.013, y: -1.585, tone: "accent", r: 2.5 },
            { x: -1.234, y: 0.042, tone: "accent", r: 2.5 },
            { x: -1.548, y: 0.487, tone: "accent", r: 2.5 },
            { x: 1.822, y: 1.632, tone: "accent", r: 2.5 },
            { x: -1.824, y: 1.431, tone: "accent", r: 2.5 },
            { x: -1.303, y: 0.089, tone: "accent", r: 2.5 },
            { x: -1.75, y: 1.57, tone: "accent", r: 2.5 }
          ],
          vars: "Pearson r = -0.04   Spearman ρ = -0.04",
          note: "**A perfect but non-linear relationship can have r near zero: here r = -0.04** and Spearman's ρ = -0.04. y is almost a function of x, but rises on both sides, so the linear association cancels out. Always plot before quoting r."
        },
        {
          label: "one outlier",
          points: [
            { x: 3.2, y: 3.2, tone: "crit", r: 5, label: "outlier" },
            { x: 0.192, y: -0.113, tone: "accent", r: 2.5 },
            { x: -0.252, y: 0.587, tone: "accent", r: 2.5 },
            { x: 0.214, y: -0.141, tone: "accent", r: 2.5 },
            { x: -0.169, y: 0.184, tone: "accent", r: 2.5 },
            { x: 0.508, y: 0.431, tone: "accent", r: 2.5 },
            { x: -0.068, y: 0.656, tone: "accent", r: 2.5 },
            { x: 0.449, y: 0.122, tone: "accent", r: 2.5 },
            { x: -0.139, y: 0.11, tone: "accent", r: 2.5 },
            { x: 0.247, y: 0.212, tone: "accent", r: 2.5 },
            { x: 0.084, y: 0.096, tone: "accent", r: 2.5 },
            { x: -0.559, y: 0.436, tone: "accent", r: 2.5 },
            { x: 0.25, y: 0.42, tone: "accent", r: 2.5 },
            { x: -0.35, y: 0.67, tone: "accent", r: 2.5 },
            { x: -0.68, y: -0.003, tone: "accent", r: 2.5 },
            { x: 0.05, y: 0.3, tone: "accent", r: 2.5 },
            { x: 0.426, y: -0.25, tone: "accent", r: 2.5 },
            { x: 0.276, y: -0.135, tone: "accent", r: 2.5 },
            { x: -0.324, y: 0.561, tone: "accent", r: 2.5 },
            { x: -0.652, y: -0.081, tone: "accent", r: 2.5 },
            { x: -1.02, y: -0.697, tone: "accent", r: 2.5 },
            { x: -0.248, y: -0.185, tone: "accent", r: 2.5 },
            { x: -0.203, y: -0.178, tone: "accent", r: 2.5 },
            { x: -0.066, y: -0.673, tone: "accent", r: 2.5 },
            { x: 0.464, y: 0.094, tone: "accent", r: 2.5 },
            { x: -0.08, y: 0.338, tone: "accent", r: 2.5 },
            { x: -0.416, y: -0.177, tone: "accent", r: 2.5 },
            { x: -0.43, y: 0.389, tone: "accent", r: 2.5 },
            { x: -0.367, y: -0.764, tone: "accent", r: 2.5 },
            { x: -0.26, y: 0.303, tone: "accent", r: 2.5 },
            { x: 0.118, y: 0.014, tone: "accent", r: 2.5 },
            { x: -0.126, y: 0.874, tone: "accent", r: 2.5 },
            { x: -0.034, y: 0.027, tone: "accent", r: 2.5 },
            { x: 0.034, y: 0.009, tone: "accent", r: 2.5 },
            { x: 0.074, y: 0.01, tone: "accent", r: 2.5 },
            { x: 0.242, y: -0.112, tone: "accent", r: 2.5 },
            { x: 0.44, y: -0.125, tone: "accent", r: 2.5 },
            { x: -0.382, y: 0.281, tone: "accent", r: 2.5 },
            { x: -0.116, y: 0.122, tone: "accent", r: 2.5 },
            { x: -0.048, y: 0.133, tone: "accent", r: 2.5 },
            { x: -0.063, y: 0.125, tone: "accent", r: 2.5 },
            { x: 0.307, y: -0.238, tone: "accent", r: 2.5 },
            { x: 0.272, y: 0.735, tone: "accent", r: 2.5 },
            { x: -0.242, y: -0.358, tone: "accent", r: 2.5 },
            { x: 0.632, y: 0.373, tone: "accent", r: 2.5 },
            { x: 0.196, y: -0.043, tone: "accent", r: 2.5 },
            { x: 0.262, y: 0.414, tone: "accent", r: 2.5 },
            { x: -0.229, y: -0.063, tone: "accent", r: 2.5 },
            { x: 0.299, y: 0.434, tone: "accent", r: 2.5 },
            { x: -0.122, y: 0.21, tone: "accent", r: 2.5 },
            { x: -0.36, y: 0.466, tone: "accent", r: 2.5 },
            { x: 0.047, y: 0.774, tone: "accent", r: 2.5 },
            { x: -0.387, y: 0.107, tone: "accent", r: 2.5 },
            { x: -0.412, y: 0.085, tone: "accent", r: 2.5 },
            { x: 0.172, y: -0.875, tone: "accent", r: 2.5 },
            { x: 0.302, y: 0.035, tone: "accent", r: 2.5 },
            { x: -0.26, y: 0.365, tone: "accent", r: 2.5 },
            { x: 0.365, y: -0.066, tone: "accent", r: 2.5 },
            { x: 0.446, y: 0.052, tone: "accent", r: 2.5 },
            { x: 0.438, y: -0.032, tone: "accent", r: 2.5 }
          ],
          vars: "Pearson r = 0.60   Spearman ρ = 0.00",
          note: "**One outlier can create a correlation.** 59 points with no relationship plus a single extreme point give r = 0.60. Spearman's ρ, which uses ranks, is 0.00, much closer to the truth. Compare Pearson and Spearman when outliers are possible."
        }
      ]
    },
    /* end trace:corr-scatter */
    { t: "viz",
      title: "Four datasets, identical to two decimal places",
      caption: "Same mean, same variance, same correlation, same regression line, same R². Only one of them is a linear relationship, and no summary statistic distinguishes them.",
      svg: `<svg viewBox="0 0 880 250" role="img" aria-label="Anscombe's four scatter plots: linear, curved, one outlier in y, and one leverage point">
  <g>
    <rect x="24" y="30" width="180" height="160" style="fill:none;stroke:var(--line)" stroke-width="1.5"/>
    <line x1="34" y1="176" x2="194" y2="56" style="stroke:var(--accent);stroke-dasharray:4 3" stroke-width="1.5"/>
    <g style="fill:var(--ink-3)">
      <circle cx="56" cy="160" r="3.5"/><circle cx="76" cy="150" r="3.5"/><circle cx="96" cy="128" r="3.5"/>
      <circle cx="116" cy="140" r="3.5"/><circle cx="136" cy="104" r="3.5"/><circle cx="156" cy="88" r="3.5"/>
      <circle cx="176" cy="70" r="3.5"/><circle cx="66" cy="170" r="3.5"/><circle cx="146" cy="118" r="3.5"/>
    </g>
    <text x="24" y="214" class="s-sub" style="fill:var(--good)">I -- genuinely linear</text>
  </g>

  <g transform="translate(220,0)">
    <rect x="24" y="30" width="180" height="160" style="fill:none;stroke:var(--line)" stroke-width="1.5"/>
    <line x1="34" y1="176" x2="194" y2="56" style="stroke:var(--accent);stroke-dasharray:4 3" stroke-width="1.5"/>
    <path d="M50 174 Q 114 46, 186 128" style="fill:none;stroke:var(--crit)" stroke-width="2"/>
    <text x="24" y="214" class="s-sub" style="fill:var(--crit)">II -- a curve</text>
  </g>

  <g transform="translate(440,0)">
    <rect x="24" y="30" width="180" height="160" style="fill:none;stroke:var(--line)" stroke-width="1.5"/>
    <line x1="34" y1="176" x2="194" y2="56" style="stroke:var(--accent);stroke-dasharray:4 3" stroke-width="1.5"/>
    <line x1="46" y1="170" x2="180" y2="80" style="stroke:var(--ink-3)" stroke-width="2"/>
    <circle cx="140" cy="44" r="5" style="fill:var(--crit)"/>
    <text x="24" y="214" class="s-sub" style="fill:var(--crit)">III -- one outlier in y</text>
  </g>

  <g transform="translate(660,0)">
    <rect x="24" y="30" width="180" height="160" style="fill:none;stroke:var(--line)" stroke-width="1.5"/>
    <line x1="34" y1="176" x2="194" y2="56" style="stroke:var(--accent);stroke-dasharray:4 3" stroke-width="1.5"/>
    <g style="fill:var(--ink-3)">
      <circle cx="66" cy="90" r="3.5"/><circle cx="66" cy="110" r="3.5"/><circle cx="66" cy="130" r="3.5"/>
      <circle cx="66" cy="150" r="3.5"/><circle cx="66" cy="170" r="3.5"/><circle cx="66" cy="70" r="3.5"/>
    </g>
    <circle cx="180" cy="52" r="5" style="fill:var(--crit)"/>
    <text x="24" y="214" class="s-sub" style="fill:var(--crit)">IV -- one leverage point</text>
  </g>
</svg>`
    },

    { t: "code", lang: "python", title: "the quartet, and the statistics that cannot tell them apart", code: `
x1 = np.array([10,8,13,9,11,14,6,4,12,7,5], dtype=float)
x4 = np.array([8,8,8,8,8,8,8,19,8,8,8], dtype=float)

quartet = {
    "I":   (x1, np.array([8.04,6.95,7.58,8.81,8.33,9.96,7.24,4.26,10.84,4.82,5.68])),
    "II":  (x1, np.array([9.14,8.14,8.74,8.77,9.26,8.10,6.13,3.10,9.13,7.26,4.74])),
    "III": (x1, np.array([7.46,6.77,12.74,7.11,7.81,8.84,6.08,5.39,8.15,6.42,5.73])),
    "IV":  (x4, np.array([6.58,5.76,7.71,8.84,8.47,7.04,5.25,12.50,5.56,7.91,6.89])),
}

for name, (x, y) in quartet.items():
    slope, intercept = np.polyfit(x, y, 1)
    r = stats.pearsonr(x, y).statistic
    print(f"{name}:  mean(x) {x.mean():.2f}  var(x) {x.var(ddof=1):.2f}  "
          f"mean(y) {y.mean():.2f}  var(y) {y.var(ddof=1):.3f}  "
          f"r {r:.3f}  y = {intercept:.2f} + {slope:.3f}x")

# I:    mean(x) 9.00  var(x) 11.00  mean(y) 7.50  var(y) 4.127  r 0.816  y = 3.00 + 0.500x
# II:   mean(x) 9.00  var(x) 11.00  mean(y) 7.50  var(y) 4.128  r 0.816  y = 3.00 + 0.500x
# III:  mean(x) 9.00  var(x) 11.00  mean(y) 7.50  var(y) 4.123  r 0.816  y = 3.00 + 0.500x
# IV:   mean(x) 9.00  var(x) 11.00  mean(y) 7.50  var(y) 4.123  r 0.817  y = 3.00 + 0.500x
#
# IDENTICAL TO THREE DECIMAL PLACES ON EVERY STATISTIC, and the four
# datasets are qualitatively different:
#
#   I    a real linear relationship
#   II   a perfect parabola -- linear regression is simply the wrong
#        model, and r = 0.816 is measuring the linear part of a curve
#   III  a perfect line plus ONE outlier, which drags the fitted slope
#        away from the truth
#   IV   ten points at x=8 and one at x=19. The slope is determined
#        ENTIRELY by that one point; there is no evidence of a
#        relationship at all
#
# SPEARMAN SEPARATES THEM PARTIALLY, which is worth knowing:
for name, (x, y) in quartet.items():
    print(f"{name}: pearson {stats.pearsonr(x,y).statistic:.3f}  "
          f"spearman {stats.spearmanr(x,y).statistic:.3f}")
# I:   pearson 0.816  spearman 0.818
# II:  pearson 0.816  spearman 0.691
# III: pearson 0.816  spearman 0.991    <- ranks ignore the outlier
# IV:  pearson 0.817  spearman 0.500

# AND LEVERAGE CATCHES DATASET IV WITHOUT A PLOT:
def max_leverage(x):
    """h_ii for simple regression. A point with high leverage can
    determine the slope on its own."""
    x = np.asarray(x, dtype=float)
    n = len(x)
    h = 1/n + (x - x.mean())**2 / ((x - x.mean())**2).sum()
    return float(h.max())

{name: round(max_leverage(x), 3) for name, (x, _) in quartet.items()}
# {'I': 0.318, 'II': 0.318, 'III': 0.318, 'IV': 1.000}
#
# LEVERAGE 1.0 MEANS THE FITTED LINE PASSES EXACTLY THROUGH THAT POINT
# regardless of everything else. The rule of thumb is 2(p+1)/n; here
# that is 0.36, and dataset IV is at the theoretical maximum.
#
# SO YOU CAN AUTOMATE PART OF THIS: leverage, Spearman-versus-Pearson
# disagreement, and a residual plot catch three of the four without a
# human looking at anything.
`,
      hl: [22, 39, 51, 58],
      caption: "**Leverage catches dataset IV automatically.** A value of 1.0 means the fitted line passes exactly through that point regardless of every other observation — the slope has no support from the data at all."
    },

    { t: "h2", n: "03", text: "The four alternatives to causation", id: "alternatives" },

    {"kind": "matrix", "title": "The four alternatives to causation", "caption": "Before claiming X causes Y, four other explanations have to be ruled out, and only the last is addressed by a bigger sample. This is the checklist that separates an analyst from a dashboard.", "cols": ["the alternative", "what fixes it"], "rows": ["reverse causation", "a confounder", "selection effect", "chance"], "cells": [[{"text": "Y causes X", "tone": "warn"}, "timing, or an intervention"], [{"text": "Z causes both", "tone": "crit"}, {"text": "randomise, or control for Z", "tone": "good"}], [{"text": "the sample was not neutral", "tone": "crit"}, "ask how the data was collected"], [{"text": "it is noise", "tone": "accent"}, {"text": "more data — the ONLY one it fixes", "tone": "good"}]], "t": "diagram", "id": "dg-4_5-03-0"},










    { t: "p", text: "\"Correlation does not imply causation\" is only useful if you **name which alternative applies**. There are four, each with a different structure and a different test — and ruling one out says nothing about the others." },

    { t: "dl", items: [
      ["Confounding", "A third variable `Z` causes both. Test by conditioning on `Z`; the association should vanish."],
      ["Reverse causation", "`Y` causes `X` rather than the other way round. Check the timing, or intervene."],
      ["Selection", "How the sample was chosen depends on both variables. Ask **who is missing**, and whether both variables affected their absence."],
      ["Coincidence", "Nothing at all. Addressed by pre-registration, replication, or correcting for the size of the search."],
      ["E-value", "How strong an unmeasured confounder would need to be, with both exposure and outcome, to explain the association away. It turns the slogan into a number."]
    ]},

    { t: "table",
      head: ["Explanation", "Structure", "How to test it"],
      rows: [
        ["**Confounding**", "`Z → X` and `Z → Y`", "Condition on `Z`; the association should vanish"],
        ["**Reverse causation**", "`Y → X`", "Check timing; instrument or intervene"],
        ["**Selection**", "Sampling depends on `X` and `Y`", "Look at who is *missing* from the sample"],
        ["**Coincidence**", "Nothing", "Pre-register, replicate, or correct for the search size"],
        ["*Causation*", "*`X → Y`*", "*Randomise, or exploit a natural experiment*"]
      ],
      caption: "**\"Correlation does not imply causation\" is only useful if you name which alternative applies.** Each has a different structure and a different test, and ruling one out says nothing about the others."
    },

    { t: "code", lang: "python", title: "selection effects create correlations from nothing", code: `
# SELECTION IS THE ALTERNATIVE PEOPLE FORGET, and it is the collider
# from lesson 3.6 wearing a sampling costume.

n = 200_000

# TWO GENUINELY INDEPENDENT QUALITIES.
technical = rng.normal(0, 1, n)
communication = rng.normal(0, 1, n)

np.corrcoef(technical, communication)[0, 1]        # -0.002

# A HIRING PROCESS accepts candidates who are good enough OVERALL.
hired = (technical + communication) > 2.0
hired.mean()                                       # 0.079

np.corrcoef(technical[hired], communication[hired])[0, 1]   # -0.72
#
# AMONG PEOPLE YOU HIRED, THE TWO SKILLS ARE STRONGLY NEGATIVELY
# CORRELATED -- and they are independent in the population. Nothing
# causes anything; the sample is the cause.
#
# THE INTUITION: to get hired with weak communication you needed
# exceptional technical skill, and vice versa. The only people with
# both weak are absent, so the top-right and bottom-left corners of
# the scatter are missing.

# THE EFFECT STRENGTHENS AS SELECTION TIGHTENS:
for cutoff in (0.0, 1.0, 2.0, 3.0):
    m = (technical + communication) > cutoff
    print(f"cutoff {cutoff}: {m.mean():5.1%} selected, "
          f"r = {np.corrcoef(technical[m], communication[m])[0,1]:+.3f}")

# cutoff 0.0:  50.1% selected, r = -0.363
# cutoff 1.0:  23.9% selected, r = -0.548
# cutoff 2.0:   7.9% selected, r = -0.712
# cutoff 3.0:   1.7% selected, r = -0.827
#
# THE MORE SELECTIVE THE SAMPLE, THE STRONGER THE SPURIOUS
# CORRELATION. Elite samples produce the most misleading correlations,
# which is the opposite of the usual intuition that better data gives
# better answers.

# WHERE THIS BITES IN PRACTICE, all the same structure:
#
#   "Our best engineers are worse communicators"     -- hiring filter
#   "Expensive restaurants have worse service"       -- survival: a
#       cheap restaurant with bad service closes
#   "Attractive people are less kind"                -- dating pool
#   "Successful startups had less funding"           -- survivorship
#   "Users who complete onboarding churn less"       -- selection on
#       the outcome itself
#
# THE DIAGNOSTIC QUESTION IS ALWAYS THE SAME: WHO IS MISSING FROM THIS
# SAMPLE, AND DID BOTH VARIABLES AFFECT WHETHER THEY ARE HERE?

def selection_risk(selected_fraction, r_observed):
    """A rough sanity check: how strong would a selection effect have
    to be to produce this correlation from nothing?"""
    if selected_fraction >= 0.9:
        return "selection unlikely to explain much"
    if abs(r_observed) < 0.3:
        return "weak enough that selection could easily produce it"
    return (f"{selected_fraction:.0%} selected: a selection effect can "
            f"produce |r| up to ~{min(0.9, 1.2*(1-selected_fraction)):.2f}")

selection_risk(0.08, -0.71)
# '8% selected: a selection effect can produce |r| up to ~0.90'
`,
      hl: [16, 24, 40, 56],
      caption: "**The more selective the sample, the stronger the spurious correlation.** Elite samples produce the most misleading ones — the opposite of the usual intuition that better data gives better answers."
    },

    { t: "callout", kind: "insight", title: "What would upgrade a correlation to a causal claim", body: [
      { t: "p", text: "**Randomisation, above everything else.** Assigning `X` at random severs every arrow into it, which eliminates confounding, reverse causation and selection in one move. Nothing else does all three." },
      { t: "code", lang: "python", numbered: false, title: "and the ladder below it", code: `
# IN DESCENDING ORDER OF STRENGTH:
#
# 1. RANDOMISED EXPERIMENT. X is assigned by a coin flip, so nothing
#    can cause X. Confounding, reverse causation and selection all go
#    at once. This is why A/B tests dominate.
#
# 2. NATURAL EXPERIMENT. Something random-ish assigned X for you -- a
#    policy threshold, a lottery, a staged rollout. Weaker only
#    because you must argue the assignment really was arbitrary.
#
# 3. INSTRUMENTAL VARIABLE. Something that affects X, does not affect
#    Y except through X, and is unrelated to the confounders. The
#    second condition is untestable, which is why IV claims are argued
#    rather than demonstrated.
#
# 4. CONTROLLING FOR CONFOUNDERS. Only works for confounders you
#    MEASURED, and controlling for a collider actively makes things
#    worse (lesson 3.6). This is the most common approach and the
#    weakest of the four.
#
# 5. TEMPORAL PRECEDENCE ALONE. Rules out reverse causation and
#    nothing else.

# SUPPORTING EVIDENCE, none sufficient alone:
#   - DOSE-RESPONSE: more X, more Y, monotonically
#   - MECHANISM: a plausible pathway you can articulate
#   - REPLICATION across populations where the confounders differ
#   - CONSISTENCY with a prediction made BEFORE seeing the data

# THE SENSITIVITY QUESTION, which is the practical one when you cannot
# randomise: how strong would an unmeasured confounder have to be to
# explain this away?
def confounder_strength_needed(observed_rr):
    """E-value: the minimum association a confounder would need with
    BOTH treatment and outcome to fully explain an observed risk
    ratio."""
    rr = max(observed_rr, 1/observed_rr)
    return rr + np.sqrt(rr * (rr - 1))

confounder_strength_needed(1.2)     # 1.69
confounder_strength_needed(2.0)     # 3.41
confounder_strength_needed(5.0)     # 9.47
#
# AN OBSERVED RISK RATIO OF 1.2 NEEDS ONLY A 1.69x CONFOUNDER to
# vanish -- easily plausible, so weak associations from observational
# data deserve little confidence. A risk ratio of 5 would need a
# 9.5x confounder, which is much harder to imagine going unnoticed.
#
# THAT IS THE QUANTITATIVE VERSION OF "correlation is not causation",
# and it is far more useful than the slogan.`},
      { t: "p", text: "**The E-value turns the slogan into a number.** An observed risk ratio of 1.2 needs only a 1.69× unmeasured confounder to explain away — easily plausible — while a ratio of 5 would need 9.5×, which is much harder to imagine going unnoticed." }
    ]},

    { t: "h2", n: "04", text: "Practice", id: "practice" },

    { t: "callout", kind: "trap", title: "Trusting a correlation coefficient without the plot",

      body: [

        { t: "p", text: "Anscombe's quartet has four datasets with the same correlation and very different shapes, including one driven entirely by a single point. A reported correlation alone can describe none of them correctly." },

        { t: "p", text: "Plot the data before reporting a correlation, and report Spearman alongside Pearson when outliers or non-linearity are possible." }

      ] },


    { t: "exercise",
      kind: "Challenge",
      title: "Referee a causal claim from observational data",
      difficulty: "advanced",
      minutes: 30,
      body: [
        { t: "p", text: "A growth team reports that users who enable notifications retain 3.2× better, and proposes making notifications default-on for everyone. Assess the claim." },
        { t: "code", lang: "python", numbered: false, title: "the evidence presented", code: `
# Users who enabled notifications:      31% retained at 90 days
# Users who did not:                     9.7% retained at 90 days
# Ratio: 3.2x,  n = 480,000,  p < 1e-300
#
# Notifications are opt-in, enabled during onboarding.
# 22% of users enable them.
# The team also notes: retention rises with the NUMBER of
# notification types enabled (1 type: 24%, 2: 31%, 3+: 38%).`},
        { t: "p", text: "Say what the evidence supports, name every alternative explanation, and specify what you would run instead." }
      ],
      requirements: [
        "Explain why the p-value adds nothing here.",
        "Name each alternative explanation with its specific mechanism.",
        "Address the dose-response argument directly.",
        "Compute how strong a confounder would need to be.",
        "Specify the experiment you would run, with a sample size.",
        "Include tests."
      ],
      hint: "Ask what kind of user opts in to notifications during onboarding, and what else that predicts.",
      solution: {
        lang: "python",
        title: "referee.py",
        code: `import numpy as np
from scipy import stats

N = 480_000
ENABLE_RATE = 0.22
RET_ENABLED, RET_NOT = 0.31, 0.097


# =========================================================================
# THE p-VALUE ADDS NOTHING
# =========================================================================
#
# p < 1e-300 says the difference is not sampling noise. Nobody thought
# it was: with 480,000 users, a difference of 0.1 percentage points
# would also be significant.

n1, n2 = int(N*ENABLE_RATE), int(N*(1-ENABLE_RATE))
se = np.sqrt(RET_ENABLED*(1-RET_ENABLED)/n1 + RET_NOT*(1-RET_NOT)/n2)
se                                      # 0.00119
#
# The standard error is 0.12 percentage points, so the study can detect
# a 0.3pp difference. IT IS OVERPOWERED FOR THE QUESTION BEING ASKED.
#
# A p-VALUE ADDRESSES ONE ALTERNATIVE -- COINCIDENCE -- AND THAT IS THE
# LEAST LIKELY OF THE FOUR HERE. The other three are untouched by any
# amount of data, because more observations of a confounded comparison
# give a more precise estimate of a confounded quantity.


# =========================================================================
# THE ALTERNATIVES, WITH MECHANISMS
# =========================================================================
#
# 1. CONFOUNDING -- overwhelmingly the most likely.
#
#    Enabling notifications during onboarding requires the user to
#    complete onboarding, read a prompt, and make a deliberate choice
#    to hear more from the product. That is a direct measure of
#    INTENT, and intent predicts retention regardless of what the
#    prompt was about.
#
#    The confounder is not subtle or unmeasurable -- it is "how much
#    does this person want the product". Any opt-in during onboarding
#    would show a similar effect, including opting into a newsletter
#    or setting an avatar.
#
#    TESTABLE PREDICTION: other unrelated opt-ins should show a
#    similar retention lift. If enabling dark mode also gives 2-3x,
#    the effect is intent, not notifications.
#
# 2. REVERSE CAUSATION -- partially, and it compounds over time.
#
#    Users who are engaged at day 7 are more likely to still have
#    notifications on at day 90 than users who churned, because
#    churning users often disable them on the way out. If enablement
#    is measured at any point rather than only at onboarding, the
#    outcome is partly causing the exposure.
#
#    CHECK: is enablement measured at onboarding only, or ever?
#
# 3. SELECTION -- both variables affect who is in the sample.
#
#    Users who abandon onboarding never reach the notification prompt,
#    so they are recorded as "did not enable" AND are the least likely
#    to retain. That mechanically inflates the gap without any causal
#    effect at all.
#
#    CHECK: restrict to users who COMPLETED onboarding and therefore
#    actually saw the prompt. That single restriction usually removes
#    a large part of the effect.
#
# 4. COINCIDENCE -- ruled out by the sample size, and it was never the
#    concern.


# =========================================================================
# THE DOSE-RESPONSE ARGUMENT
# =========================================================================
#
# "Retention rises with the number of types enabled: 24%, 31%, 38%."
#
# Dose-response is genuine supporting evidence for causation -- but it
# is EQUALLY CONSISTENT with the confounding story, and that is the
# point. If intent drives both, then more intent means more types
# enabled AND higher retention, producing exactly this gradient.
#
# A CONFOUNDER THAT VARIES CONTINUOUSLY PRODUCES A DOSE-RESPONSE
# CURVE. It does not distinguish the hypotheses at all.
#
# WHAT WOULD DISTINGUISH THEM: dose-response in a RANDOMISED dose. If
# you randomly assign users to 1, 2 or 3 notification types and see
# the gradient, that is causal evidence. Observed gradients in
# self-selected doses are not.

doses = np.array([1, 2, 3])
retention = np.array([0.24, 0.31, 0.38])
np.polyfit(doses, retention, 1)[0]      # 0.07 per type -- a clean gradient
#
# A clean gradient, and it tells you nothing.


# =========================================================================
# HOW STRONG A CONFOUNDER WOULD BE NEEDED
# =========================================================================

def e_value(rr):
    """Minimum association an unmeasured confounder needs with BOTH the
    exposure and the outcome to fully explain an observed risk ratio."""
    rr = max(rr, 1/rr)
    return rr + np.sqrt(rr * (rr - 1))

rr = RET_ENABLED / RET_NOT              # 3.196
e_value(rr)                             # 5.85
#
# A confounder would need to be associated 5.85x with BOTH enabling
# notifications AND retaining. That sounds demanding -- and for a
# subtle confounder it would be.
#
# BUT "USER INTENT" PLAUSIBLY CLEARS IT. Users who complete onboarding
# and deliberately opt in are not 5.85x more motivated than average --
# they are a self-selected top quintile, and the gap between a
# motivated and an indifferent user's 90-day retention is routinely an
# order of magnitude.
#
# THE E-VALUE IS MOST USEFUL WHEN IT IS SMALL, because it then proves
# an effect is fragile. A large E-value does not establish causation
# when a large, obvious confounder is available -- and here it is not
# merely available, it is the definition of the exposure.


# =========================================================================
# THE EXPERIMENT
# =========================================================================
#
# RANDOMISE THE DEFAULT, not the setting. You cannot force users to
# enable notifications, but you can randomise which default they see,
# which is exactly an intention-to-treat design.
#
#   ARM A (control):   notifications default OFF, opt-in prompt
#   ARM B (treatment): notifications default ON, opt-out prompt
#
# ANALYSE BY ASSIGNMENT, NOT BY WHAT THEY CHOSE. Comparing "enabled"
# to "not enabled" within the experiment reintroduces exactly the
# confounding the randomisation removed -- and it is the most common
# way a good experiment gets ruined in analysis.

def sample_size(p_baseline, mde_relative, alpha=0.05, power=0.8):
    """Per arm, two-proportion test."""
    p1 = p_baseline
    p2 = p_baseline * (1 + mde_relative)
    p_bar = (p1 + p2) / 2
    z_a = stats.norm.ppf(1 - alpha/2)
    z_b = stats.norm.ppf(power)
    num = (z_a*np.sqrt(2*p_bar*(1-p_bar)) + z_b*np.sqrt(p1*(1-p1)+p2*(1-p2)))**2
    return int(np.ceil(num / (p2 - p1)**2))

# Overall baseline retention:
baseline = ENABLE_RATE*RET_ENABLED + (1-ENABLE_RATE)*RET_NOT
baseline                                # 0.1439

sample_size(baseline, 0.05)             # 24,533 per arm -- a 5% lift
sample_size(baseline, 0.10)             # 6,155 per arm  -- a 10% lift
sample_size(baseline, 0.03)             # 68,435 per arm -- a 3% lift
#
# 6,155 PER ARM DETECTS A 10% RELATIVE LIFT. At the observed traffic
# that is days, not weeks -- so there is no reason to ship on
# observational evidence.
#
# WHAT TO EXPECT: the true effect will be far below 3.2x. My prior
# would be a 5-15% relative lift, and a real possibility of a NEGATIVE
# effect, since default-on notifications annoy users who would not have
# chosen them. That downside is invisible in the observational data by
# construction -- those users are all in the "did not enable" group.
#
# MEASURE THE HARM TOO: notification disable rate, app uninstalls, and
# support contacts. An intervention that lifts retention 8% while
# raising uninstalls 15% is a loss, and only the experiment can see it.


# =========================================================================
# TESTS
# =========================================================================

def test_study_is_overpowered_for_the_question():
    n1, n2 = int(N*ENABLE_RATE), int(N*(1-ENABLE_RATE))
    se = np.sqrt(RET_ENABLED*(1-RET_ENABLED)/n1 + RET_NOT*(1-RET_NOT)/n2)

    assert se < 0.002              # detects 0.3pp; the claim is 21pp


def test_dose_response_is_consistent_with_confounding():
    """A continuously varying confounder produces a gradient too, so
    the gradient cannot distinguish the hypotheses."""
    intent = np.random.default_rng(0).normal(0, 1, 200_000)
    types = np.clip(np.round(intent + 2), 0, 3)          # intent -> dose
    retained = np.random.default_rng(1).random(200_000) < 1/(1+np.exp(-intent))

    grad = [retained[types == d].mean() for d in (1, 2, 3)]
    assert grad[0] < grad[1] < grad[2]      # clean dose-response
    # ...produced entirely by the confounder, with no causal effect.


def test_e_value_is_smaller_than_it_looks():
    """5.85 is large for a subtle confounder and modest for intent."""
    rr = RET_ENABLED / RET_NOT
    assert 5.0 < e_value(rr) < 7.0
    assert e_value(1.2) < 1.7               # weak claims are fragile


def test_experiment_is_affordable():
    baseline = ENABLE_RATE*RET_ENABLED + (1-ENABLE_RATE)*RET_NOT

    assert sample_size(baseline, 0.10) < 10_000
    assert sample_size(baseline, 0.10) * 2 < N / 20      # days of traffic


def test_sample_size_scales_inversely_with_effect_squared():
    baseline = 0.1439
    assert sample_size(baseline, 0.05) / sample_size(baseline, 0.10) > 3.5`,
        notes: [
          { t: "p", text: "**The p-value addresses coincidence, which is the least likely of the four alternatives here.** With 480,000 users the study detects a 0.3pp difference — more observations of a confounded comparison give a more precise estimate of a confounded quantity." },
          { t: "callout", kind: "insight", title: "The dose-response argument is the interesting one, and it does not work", body: [
            { t: "p", text: "Dose-response is genuine supporting evidence for causation — but a *continuously varying confounder produces exactly the same gradient*. If intent drives both, more intent means more types enabled and higher retention." },
            { t: "p", text: "What would distinguish them is dose-response in a **randomised** dose. Observed gradients in self-selected doses tell you nothing." }
          ]},
          { t: "p", text: "**The selection mechanism is the cheapest thing to check.** Users who abandon onboarding never see the prompt, so they are recorded as \"did not enable\" *and* are least likely to retain. Restricting to users who completed onboarding usually removes a large part of the effect for free." },
          { t: "p", text: "**The E-value of 5.85 sounds demanding and is not.** User intent is not a subtle confounder — it is the definition of the exposure, since opting in during onboarding *is* a measure of wanting the product. E-values are most useful when small, because they prove fragility." },
          { t: "p", text: "**Randomise the default, not the setting**, and analyse by assignment. Comparing enabled to not-enabled *within* the experiment reintroduces the confounding randomisation removed — the most common way a good experiment is ruined in analysis." },
          { t: "p", text: "**6,155 per arm detects a 10% lift**, which is days of traffic — so there is no reason to ship on observational evidence. Expect far below 3.2×, with a real possibility of harm: default-on notifications annoy users who would not have chosen them, and those users are invisible in the observational data by construction." }
        ]
      }
    },

    { t: "callout", kind: "scenario", title: "Real-world scenario", body: [
      { t: "p", text: "A hospital found that asthma patients admitted with pneumonia had *lower* mortality than non-asthmatics, and a model trained on the data learned to treat asthma as protective." },
      { t: "p", text: "**Asthmatic patients were routed directly to intensive care as a matter of policy**, so the aggressive treatment they received caused their better outcomes. The correlation was real and the causal direction was inverted." },
      { t: "p", text: "**Deployed as a triage tool, the model would have sent asthmatic patients home** — the group the policy existed to protect, harmed by a model that learned the policy's effect and inverted its cause." },
      { t: "p", text: "**Ask what decisions produced the data before modelling it.** Observational data records the outcome of past decisions, and a model that does not know about those decisions will attribute their effects to whatever correlates with them." }
    ]}
  ],

  takeaways: [
    "**Pearson measures linearity; Spearman measures monotonicity** — Pearson understating an exponential relationship is a different question, not a worse measurement.",
    "**One point in 500 can flip the sign of Pearson's `r`.** Spearman is unmoved, because ranks bound each observation's influence.",
    "**Neither coefficient detects a non-monotonic relationship** — mutual information does.",
    "**Anscombe's quartet has identical means, variances, correlations and regression lines** and four qualitatively different shapes.",
    "**Leverage catches the worst case automatically**: a value near 1.0 means the fitted line passes through that point regardless of the rest.",
    "**\"Correlation is not causation\" is only useful when you name which alternative applies** — confounding, reverse causation, selection or coincidence.",
    "**A p-value addresses only coincidence**, which is usually the least likely alternative in a large observational study.",
    "**Selection creates correlations from independent variables** — and the more selective the sample, the stronger the spurious correlation.",
    "**Ask who is missing from the sample**, and whether both variables affected their absence.",
    "**Dose-response is consistent with confounding**, because a continuously varying confounder produces the same gradient.",
    "**The E-value quantifies fragility**: a risk ratio of 1.2 needs only a 1.69× confounder to vanish.",
    "**Randomisation severs every arrow into the exposure**, eliminating confounding, reverse causation and selection in one move — and nothing else does all three."
  ],

  quiz: {
    title: "Knowledge check",
    questions: [
      {
        stem: "Two independent skills appear strongly negatively correlated among your hires. What is the most likely explanation?",
        options: ["One skill genuinely detracts from the other", "Selection: both-weak candidates were never hired", "The sample of hires is too small", "Measurement error in the skill scores"],
        answer: 1,
        why: "This is a collider from lesson 3.6 in a sampling costume. The effect strengthens as selection tightens — at an 8% acceptance rate the induced correlation reaches −0.71 — so elite samples produce the most misleading correlations."
      },
      {
        stem: "Four datasets have identical means, variances, correlations and regression lines. What does this show?",
        options: ["They are the same underlying data, relabelled", "Summary statistics can hide different shapes", "The statistics were computed incorrectly", "Correlation is unreliable when n is small"],
        answer: 1,
        why: "Plotting separates them instantly, and so do two automatic checks: leverage catches dataset IV at exactly 1.0, and Pearson-versus-Spearman disagreement flags the outlier case."
      },
      {
        stem: "An observational study reports `p < 1e-300` for a retention difference. What has it established?",
        options: ["A very strong causal effect", "Only that it is not chance", "That the sample is representative", "That the effect size is large"],
        answer: 1,
        why: "More observations of a confounded comparison give a more precise estimate of a confounded quantity. A p-value addresses exactly one of the four alternatives, and usually the least likely one."
      },
      {
        stem: "An observed risk ratio of 1.2 comes from observational data. How much should you trust it?",
        options: ["A small but reliable effect", "Very little: E-value is only 1.69", "It depends only on the p-value", "Trust it if the sample is large"],
        answer: 1,
        why: "The E-value turns the slogan into a number, and it is most useful when small because it proves fragility. A risk ratio of 5 would need a 9.5× confounder, which is much harder to imagine going unnoticed."
      }
    ]
  },

  interview: {
    title: "Interview lens",
    sub: "Answer out loud before opening",
    questions: [
      {
        level: "core",
        q: "When would you use Spearman instead of Pearson?",
        strong: "When the relationship is monotonic but not linear, when there are outliers, or when the data is ordinal. Ranks bound each point's influence — in one example a single point in 500 flipped Pearson's sign while Spearman was unchanged.",
        answer: [
          { t: "p", text: "Framing Pearson's lower value on an exponential relationship as a different question, not a worse measurement, shows you understand both." },
          { t: "p", text: "Adding that neither detects a non-monotonic relationship pre-empts the obvious follow-up." }
        ]
      },
      {
        level: "advanced",
        q: "A colleague says users who do X retain better, so we should make everyone do X. How do you respond?",
        strong: "Ask what kind of user does X. If it is opt-in, doing X is a measure of intent, and intent predicts retention regardless. I would check whether other unrelated opt-ins show a similar lift, then randomise the default and analyse by assignment.",
        answer: [
          { t: "p", text: "Naming the specific confounder rather than reciting the slogan is what makes this useful in a real meeting." },
          { t: "p", text: "The falsifiable check — do other opt-ins show the same lift? — turns the objection into an experiment someone can run tomorrow." },
          { t: "p", text: "Insisting on intention-to-treat analysis shows you know how a good experiment gets ruined afterwards." }
        ]
      },
      {
        level: "advanced",
        q: "What evidence would convince you an observational correlation is causal?",
        strong: "Randomisation, or something close to it — a natural experiment or a credible instrument. Failing that, I would compute how strong an unmeasured confounder would need to be to explain it away, and ask whether one that strong is plausible.",
        answer: [
          { t: "p", text: "Explaining *why* randomisation is special — it severs every arrow into the exposure, handling all three alternatives at once — shows understanding rather than deference." },
          { t: "p", text: "The E-value gives a quantitative answer where most people give a slogan, and noting it is most useful when small is the subtle part." }
        ]
      }
    ]
  }
});
