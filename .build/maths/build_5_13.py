"""Lesson 5.13 — Sampling Designs and Sampling Distributions."""
import json
import math
import textwrap

from mk import (CALLOUT, DL, EX, H2, IQ, MATH, P, PLOT, Q, S, TABLE, UL, code, curve, emit, lesson, run, solution)

# The population and the three designs, simulated once; the figure and the
# printed table both come from this code.
POP = """
import numpy as np
rng = np.random.default_rng(2024)
# 100,000 customers in 4 regions with different mean spend, and 2,000 stores
# of 50 customers each, where customers in one store resemble each other.
region_means = np.array([40.0, 60.0, 80.0, 120.0])
region = np.repeat(np.arange(4), [40_000, 30_000, 20_000, 10_000])
store = np.arange(100_000) // 50
store_effect = rng.normal(0, 25, 2_000)[store]
spend = region_means[region] + store_effect + rng.normal(0, 30, 100_000)
mu = spend.mean()

def srs(n):
    return spend[rng.choice(100_000, n, replace=False)].mean()

def stratified(n):
    # proportional allocation: each region gets its share of the n draws
    est = 0.0
    for r, size in enumerate([40_000, 30_000, 20_000, 10_000]):
        idx = np.flatnonzero(region == r)
        k = round(n * size / 100_000)
        est += size / 100_000 * spend[rng.choice(idx, k, replace=False)].mean()
    return est

def cluster(n):
    stores = rng.choice(2_000, n // 50, replace=False)
    return spend[(stores[:, None] * 50 + np.arange(50)).ravel()].mean()
"""

SIM = POP + """
import json
n, reps = 400, 4000
res = {name: [f(n) for _ in range(reps)] for name, f in
       [("srs", srs), ("stratified", stratified), ("cluster", cluster)]}
out = {"mu": float(mu)}
edges = np.linspace(mu - 32, mu + 32, 65)
for k, v in res.items():
    v = np.array(v)
    h, _ = np.histogram(v, bins=edges)
    h = h / (len(v) * (edges[1] - edges[0]))        # density over ALL draws, not just those in range
    out[k] = {"sd": float(v.std()), "bias": float(v.mean() - mu), "hist": [round(float(x), 5) for x in h]}
out["edges"] = [round(float(e), 3) for e in edges]
print(json.dumps(out))
"""


def design_plot():
    d = json.loads(run(SIM))
    e = d["edges"]
    mu = d["mu"]

    def bars(key, tone):
        return [{"x0": e[i], "x1": e[i + 1], "y": d[key]["hist"][i], "tone": tone} for i in range(len(e) - 1)]

    def normal(sd):
        return curve(lambda x: math.exp(-0.5 * ((x - mu) / sd) ** 2) / (sd * math.sqrt(2 * math.pi)), e[0], e[-1], 80)

    s_srs, s_str, s_cl = d["srs"]["sd"], d["stratified"]["sd"], d["cluster"]["sd"]
    fr = [
        {"label": "simple random sample", "bars": bars("srs", "accent"), "series": [S(normal(s_srs), "accent")],
         "vlines": [{"x": round(mu, 3), "tone": "good", "label": f"μ = {mu:.1f}"}],
         "vars": f"standard error {s_srs:.2f}",
         "note": f"**4,000 simple random samples of 400 customers**, each reduced to its mean. The histogram is the sampling distribution of x̄: centred on the true mean {mu:.1f}, with standard error {s_srs:.2f}. Every design below uses the same budget of 400 customers."},
        {"label": "stratified by region", "bars": bars("stratified", "good"), "series": [S(normal(s_srs), "muted", dash=True), S(normal(s_str), "good")],
         "vlines": [{"x": round(mu, 3), "tone": "good"}],
         "vars": f"standard error {s_str:.2f}   design effect {(s_str / s_srs) ** 2:.2f}",
         "note": f"**Stratified: sample each region in proportion to its size.** The between-region differences, which are large here, can no longer add random variation, because every sample has the right mix of regions. The standard error falls to {s_str:.2f}: a design effect of {(s_str / s_srs) ** 2:.2f}, worth {100 * (1 - (s_str / s_srs) ** 2):.0f}% fewer customers for the same precision."},
        {"label": "cluster: 8 whole stores", "bars": bars("cluster", "crit"), "series": [S(normal(s_srs), "muted", dash=True), S(normal(s_cl), "crit")],
         "vlines": [{"x": round(mu, 3), "tone": "good"}],
         "vars": f"standard error {s_cl:.2f}   design effect {(s_cl / s_srs) ** 2:.2f}",
         "note": f"**Cluster: pick 8 stores at random and take all 50 customers in each.** It is cheap, but customers in one store resemble each other, so 400 customers carry far less information than 400 independent ones. The standard error rises to {s_cl:.2f}, a design effect of {(s_cl / s_srs) ** 2:.1f}: the sample is worth about {400 / (s_cl / s_srs) ** 2:.0f} independent customers."},
    ]
    return PLOT("Same budget, three designs, three sampling distributions", "Sampling distributions of the mean spend from 4,000 repeated samples of 400 customers under each design. The dashed curve is the simple random sample's, for comparison.",
                fr, xlim=[e[0], e[-1]], ylim=[0, 0.22], xlabel="sample mean spend", ylabel="density", hint="Three steps"), d


PLOT_BLOCK, SIMD = design_plot()

blocks = [
    H2("01", "design", "The formula σ/√n assumes a design"),
    P("Lesson 5.1 introduced the standard error σ/√n. That formula is correct for one design only: a **simple random sample**, in which every subset of n units is equally likely, so the observations are independent and identically distributed. Real surveys, experiments and data pipelines often sample differently, sometimes deliberately and sometimes by accident, and the design changes the standard error, occasionally by a factor of three or more."),
    DL(("Simple random sample (SRS)", "Every unit equally likely, drawn independently. The baseline that textbook formulas assume."),
       ("Systematic sample", "Every k-th unit from a list, after a random start. Behaves like an SRS unless the list has a period that matches k, such as every 7th day of daily data."),
       ("Stratified sample", "Split the population into groups (strata) that differ, such as regions, and draw a random sample from **each**. Guarantees each stratum is represented, and is more precise whenever the strata means differ."),
       ("Cluster sample", "Randomly choose whole groups, such as schools, stores or servers, and measure everyone in them. Cheap, but less precise when units within a cluster are alike.")),
    PLOT_BLOCK,
    P("The comparison is measured by the **design effect**, the ratio of a design's variance to that of an SRS of the same size: deff = Var_design / Var_SRS. Dividing the sample size by it gives the **effective sample size**, the number of independent observations the sample is worth."),
    code("The three designs on the same population", POP + textwrap.dedent("""
        import numpy as np
        reps, n = 2000, 400
        sd = {name: np.std([f(n) for _ in range(reps)]) for name, f in
              [("simple random", srs), ("stratified", stratified), ("cluster (8 stores)", cluster)]}
        base = sd["simple random"]
        print(f"population mean {mu:.2f}, population sd {spend.std():.2f}, sigma/sqrt(400) = {spend.std() / 20:.2f}")
        for name, s in sd.items():
            print(f"{name:<19} SE {s:5.2f}   design effect {(s / base) ** 2:5.2f}   effective n {n / (s / base) ** 2:6.0f}")
    """), caption="The population code is the same as the figure's, so the numbers agree up to simulation noise."),
    P("For clusters there is a formula that explains the size of the loss: **deff ≈ 1 + (m − 1)ρ**, where m is the cluster size and ρ is the **intra-class correlation**, the correlation between two units in the same cluster. Here m = 50, so even a modest ρ of 0.3 gives a design effect near 16. The lesson is not that clustering is wrong; it is that the analysis must use the right standard error, which cluster-robust methods compute (lesson 6.2)."),
    CALLOUT("trap", "Clustered data analysed as independent",
            "Logs, A/B tests and surveys are often clustered without anyone choosing it: many sessions per user, many requests per server, many pupils per class. Analysing sessions as independent uses n = sessions when the information is closer to n = users, so standard errors are too small, intervals too narrow and p-values too optimistic. The simulation above shows the size of the error: 400 customers from 8 stores carry the information of about a dozen independent ones. Randomise and analyse at the level of the cluster, or use cluster-robust standard errors."),
    H2("02", "prop", "The sampling distribution of a proportion"),
    P("A proportion is the mean of 0/1 values, so the CLT applies to it directly. With n independent trials and true proportion p, the sample proportion p̂ has mean p and standard error √(p(1 − p)/n), and is approximately normal when n is large enough:"),
    MATH(r"\hat{p} \;\dot\sim\; N\!\left(p,\; \frac{p(1-p)}{n}\right) \qquad \text{reasonable when } np \ge 10 \text{ and } n(1-p) \ge 10"),
    P("The rule of thumb matters for rare events. With p = 0.01 and n = 200, np = 2, and the sampling distribution is a lopsided binomial piled against zero. A normal-based interval can then extend below 0, and its coverage falls short. The Wilson interval (lesson 5.3) behaves well in exactly this case."),
    code("When the normal approximation for p̂ fails", """
        import numpy as np
        from scipy import stats

        rng = np.random.default_rng(1)
        for p, n in [(0.30, 200), (0.01, 200), (0.01, 5000)]:
            phat = rng.binomial(n, p, 100_000) / n
            se = np.sqrt(p * (1 - p) / n)
            lo, hi = phat - 1.96 * np.sqrt(phat * (1 - phat) / n), phat + 1.96 * np.sqrt(phat * (1 - phat) / n)
            cover = np.mean((lo <= p) & (p <= hi))
            print(f"p = {p:<5} n = {n:<5} np = {n * p:6.1f}   skewness of p-hat {stats.skew(phat):5.2f}   "
                  f"normal-interval coverage {cover:.3f}")
    """),
    H2("03", "var", "The sampling distribution of a variance"),
    P("A sample variance is also a statistic with a sampling distribution. For **normal** data it is known exactly: (n − 1)s²/σ² ~ χ²(n − 1) (lesson 3.10), so s² is unbiased with standard deviation σ²√(2/(n − 1)). That is the basis of confidence intervals for σ and of the F-test for comparing variances."),
    P("The result leans heavily on normality, much more than results about means do. The variance of s² depends on the **kurtosis** of the data: for heavy-tailed data it is far larger than the χ² formula says, and the formula does not improve with n. A chi-square interval for a variance from non-normal data can be badly wrong at any sample size."),
    code("The chi-square result, and how kurtosis breaks it", """
        import numpy as np
        from scipy import stats

        rng = np.random.default_rng(2)
        n, reps = 30, 100_000
        for name, draw in [("normal", lambda: rng.normal(0, 1, (reps, n))),
                           ("t(5), heavy tails", lambda: rng.standard_t(5, (reps, n)) / np.sqrt(5 / 3))]:
            s2 = draw().var(axis=1, ddof=1)                    # true variance is 1 in both
            q = (n - 1) * s2
            lo, hi = stats.chi2.ppf([0.025, 0.975], n - 1)
            print(f"{name:<18} mean of s^2 {s2.mean():.3f}   sd of s^2 {s2.std():.3f} "
                  f"(chi-square theory {np.sqrt(2 / (n - 1)):.3f})   95% chi-square interval covers {np.mean((q > lo) & (q < hi)):.3f}")
    """),
    P("Both versions of s² are unbiased, with means close to 1, but the heavy-tailed one varies much more, and the chi-square interval meant to cover 95% of the time covers far less. For non-normal data, use the bootstrap (lesson 5.11) for a variance or standard deviation."),
    H2("04", "lln", "The law of large numbers, and finite populations"),
    P("Two limit theorems describe what happens as n grows, and they answer different questions. The **law of large numbers** says x̄ converges to μ: the estimate becomes right. The **central limit theorem** says the error x̄ − μ, scaled by √n, becomes normal: it tells you how big the error is for a given n. The LLN needs only a finite mean; the CLT also needs a finite variance."),
    P("Both assume sampling **with replacement** or from an effectively infinite population. When the sample is a sizeable fraction of a finite population of size N, the standard error shrinks by the **finite population correction**:"),
    MATH(r"SE(\bar{x}) = \frac{\sigma}{\sqrt{n}}\sqrt{\frac{N-n}{N-1}}"),
    P("Sampling 100 of 10,000 accounts, the factor is 0.995 and can be ignored. Sampling 4,000 of 5,000 employees, it is 0.447: the estimate is more than twice as precise as the textbook formula says, and if n = N the standard error is 0, because you have measured everyone. The rule of thumb is to apply it when n is more than about 5% of N."),
    TABLE(["Source of error", "What it is", "Does more data fix it?"],
          [["Sampling error", "Chance variation between samples", "Yes, like 1/√n; this is what SE measures"],
           ["Selection bias", "The sampling frame or process excludes part of the population", "No"],
           ["Non-response bias", "Those who answer differ from those who do not", "No"],
           ["Survivorship bias", "Only units that survived some filter are observed", "No"],
           ["Measurement error", "The recorded value differs from the true one", "Only if the error is random, not systematic"]],
          caption="A standard error covers only the first row. The other rows need design, not sample size (lesson 5.1)."),
    CALLOUT("insight", "Choose the design for the variation you want to remove",
            "Stratify on the variable that explains the most variation in the outcome: region for spend, device for latency, segment for churn. Every unit of variation explained by the strata is removed from the standard error. Cluster only when the cost saving outweighs the design effect, and then budget for more clusters, not more units per cluster: with m units per cluster, adding units raises deff = 1 + (m − 1)ρ, while adding clusters does not."),
    EX("The design effect of a cluster sample", "advanced", 25,
       ["A school survey measures a test score for every pupil in 40 randomly chosen classes of 25. Estimate the intra-class correlation, the design effect and the effective sample size, and check the design effect by simulation."],
       ["Simulate a population of 2,000 classes of 25 pupils, where score = 70 + class effect (sd 6) + pupil noise (sd 12)",
        "Compute the theoretical ICC ρ = 6² / (6² + 12²) and the design effect 1 + (m − 1)ρ",
        "Estimate the design effect by simulation: the variance of the cluster-sample mean divided by that of an SRS of 1,000 pupils",
        "Report the effective sample size, and how many classes of 25 would match the precision of an SRS of 1,000"],
       "Var(cluster mean) = (σ_class² + σ_pupil²/m)/k for k classes of m pupils. An SRS of n has variance (σ_class² + σ_pupil²)/n.",
       solution("design_effect.py", """
           import numpy as np

           rng = np.random.default_rng(9)
           C, m, k = 2_000, 25, 40
           score = 70 + np.repeat(rng.normal(0, 6, C), m) + rng.normal(0, 12, C * m)

           rho = 6 ** 2 / (6 ** 2 + 12 ** 2)
           deff_theory = 1 + (m - 1) * rho
           reps = 4000
           cl = [score[(rng.choice(C, k, replace=False)[:, None] * m + np.arange(m)).ravel()].mean() for _ in range(reps)]
           sr = [score[rng.choice(C * m, k * m, replace=False)].mean() for _ in range(reps)]
           deff_sim = np.var(cl) / np.var(sr)
           print(f"ICC {rho:.3f}   design effect: theory {deff_theory:.2f}, simulated {deff_sim:.2f}")
           print(f"effective sample size {k * m / deff_sim:.0f} of {k * m} pupils")
           print(f"classes needed to match an SRS of 1,000: {1000 * deff_theory / m:.0f}")
       """, [P("**ICC and design effect.** ρ = 36/180 = 0.2, so deff = 1 + 24 × 0.2 = 5.8. The simulation agrees within noise. The 1,000 pupils are worth about 175 independently sampled pupils."),
             P("**To match an SRS of 1,000** the survey needs 1,000 × 5.8 = 5,800 pupils, or about 232 classes. Adding more pupils per class would not help: with whole classes already measured, more precision can only come from more classes."),
             P("An ICC of 0.2 is typical of test scores; for many business metrics within a store, a user or a server, it is similar or larger. Always estimate it before trusting a standard error from clustered data.")])),
    CALLOUT("scenario", "Incident: an A/B test randomised by store, analysed by customer",
            "**Symptom.** A retailer tested a new shelf layout in 20 stores against 20 control stores and reported a 4% lift in basket size with p = 0.0001, from 180,000 baskets. A rollout to 400 stores showed no lift at all.",
            "**Mechanism.** Randomisation was by store, but the t-test treated each basket as independent. Baskets in one store share its location, staff and customers, with an ICC near 0.05 and about 4,500 baskets per store, so the design effect was roughly 1 + 4,499 × 0.05 ≈ 226. The effective sample size was under 800, not 180,000, and the correct standard error was about 15 times larger.",
            "**Fix.** Re-analysed at the store level, with each store's mean basket size as one observation, the lift had p = 0.41. The experimentation platform now refuses a test whose analysis unit differs from its randomisation unit unless cluster-robust standard errors are selected, and reports the design effect beside every result."),
]

L = lesson(
    "5.13",
    lede="Every standard error formula assumes a sampling design, usually the simple random sample. **This lesson compares the designs real data come from, simple random, systematic, stratified and cluster, by simulating each on the same population, and measures the difference with the design effect.** It then derives the sampling distributions of a proportion and of a variance, shows where their approximations fail, and adds the finite population correction.",
    objectives=["Describe simple random, systematic, stratified and cluster sampling, and when each is used",
                "Compute a design effect and an effective sample size, including deff ≈ 1 + (m − 1)ρ for clusters",
                "State the sampling distribution of a proportion and when its normal approximation fails",
                "State the sampling distribution of a variance and explain why it depends on kurtosis",
                "Distinguish the law of large numbers from the CLT, and apply the finite population correction"],
    prerequisites=["5.1", "3.10"],
    blocks=blocks,
    takeaways=["σ/√n assumes a **simple random sample**; the design changes the standard error.",
               "**Stratification** removes between-strata variation and lowers the SE; proportional allocation is the safe default.",
               "**Clustering** raises the SE: deff ≈ 1 + (m − 1)ρ, and effective n = n/deff.",
               "Randomise and analyse at the **same unit**; otherwise use cluster-robust standard errors.",
               "p̂ is approximately N(p, p(1 − p)/n) when np and n(1 − p) are both at least about 10.",
               "For normal data (n − 1)s²/σ² ~ χ²(n − 1); for heavy-tailed data s² varies far more, at any n.",
               "LLN: x̄ → μ. CLT: the error, scaled by √n, becomes normal. They answer different questions.",
               "Finite population correction √((N − n)/(N − 1)) matters once n exceeds about 5% of N.",
               "A standard error measures sampling error only; selection, non-response and survivorship bias need design."],
    quiz=[Q("A survey samples 30 schools and tests all 20 pupils in each. The intra-class correlation is 0.1. What is the approximate design effect?",
            ["1.0", "2.9", "3.0", "20"],
            1, "deff ≈ 1 + (m − 1)ρ = 1 + 19 × 0.1 = 2.9, so the 600 pupils carry the information of about 207 independent ones. 20 would be the design effect if pupils in a school were identical (ρ = 1)."),
          Q("Why does a stratified sample usually have a smaller standard error than a simple random sample of the same size?",
            ["It uses a larger sample", "It removes between-strata variation", "It makes the data more normal", "It removes all of the sampling bias"],
            1, "Every stratified sample has the right mix of strata, so the variation caused by an unlucky mix, which an SRS suffers from, disappears. The gain is largest when strata means differ a lot."),
          Q("Which statement about the χ² interval for a variance is correct?",
            ["It is exact for any data at large n", "It is exact for normal data only", "It fails only for small samples", "It needs a known population mean"],
            1, "(n − 1)s²/σ² ~ χ²(n − 1) holds exactly for normal data. For heavy-tailed data the variance of s² depends on the kurtosis, and the interval's coverage stays wrong however large n is."),
          Q("You sample 900 of a company's 1,000 employees. How does the finite population correction change the standard error?",
            ["It about doubles the SE", "It leaves the SE unchanged", "It scales the SE by 0.32", "It sets the SE to zero"],
            2, "√((N − n)/(N − 1)) = √(100/999) ≈ 0.32, so the standard error is about a third of the textbook value. It would be zero only if all 1,000 were sampled.")],
    interview=[IQ("core", "Your A/B test randomised users, but your analysis uses sessions as the unit. What is wrong, and how would you fix it?",
                  "A strong answer names clustering, the design effect, and two fixes.",
                  "Sessions from the same user are correlated, so they are not independent observations. Treating them as independent overstates the sample size by roughly the design effect 1 + (m − 1)ρ, where m is sessions per user and ρ the within-user correlation, giving standard errors that are too small and false positives. I would analyse at the randomisation unit, for example each user's mean or a ratio metric with the delta method, or keep session-level data and use cluster-robust standard errors clustered by user."),
               IQ("core", "When would you use stratified sampling, and how would you allocate the sample?",
                  "Interviewers want the variance argument and proportional versus Neyman allocation.",
                  "When I know a variable that strongly predicts the outcome and can sample within its levels, such as region for spend. Stratifying removes the between-strata variance from the estimate's error. Proportional allocation, n_h ∝ N_h, never does worse than an SRS. If strata variances differ, Neyman allocation, n_h ∝ N_h σ_h, puts more of the sample where the outcome varies most and is optimal for a fixed total size. Strata must be defined before sampling, and the estimate must weight each stratum by its population share."),
               IQ("advanced", "A colleague builds a 95% confidence interval for the standard deviation of daily revenue using the chi-square formula. What would you check?",
                  "A strong answer focuses on normality and kurtosis, and offers an alternative.",
                  "The chi-square interval relies on the data being normal, and it is sensitive to the tails: its true coverage depends on the kurtosis, and does not improve with n. Daily revenue is usually right-skewed and heavy-tailed, with promotional spikes, so I would expect the interval to be too narrow. I would check a Q–Q plot and the sample kurtosis, and use a bootstrap interval, or a robust scale estimate such as the MAD if the goal is monitoring. I would also check the days are independent; weekly seasonality breaks that too.")],
)

emit(L, "courses/maths/lessons/05_inference/5.13.js", "Sampling Designs and Sampling Distributions")
