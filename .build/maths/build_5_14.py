"""Lesson 5.14 — Choosing a Test, and the Paired and Repeated Designs."""
import json

from mk import (CALLOUT, DL, EX, H2, IQ, MATH, P, PLOT, Q, S, TABLE, UL, code, emit, lesson, run, solution)


def leaf(edge, label, sub=None, tone="accent"):
    d = {"edge": edge, "label": label, "tone": tone}
    if sub:
        d["sub"] = sub
    return d


TREE_NUM = {"t": "diagram", "kind": "tree", "title": "Comparing groups on a numeric outcome",
            "root": {"label": "Numeric outcome", "sub": "compare groups",
                     "children": [
                         {"edge": "2 groups", "label": "Independent or paired?", "children": [
                             {"edge": "independent", "label": "Means roughly normal?", "children": [
                                 leaf("yes", "Welch t-test", "ttest_ind(equal_var=False)"),
                                 leaf("no", "Mann–Whitney U", "mannwhitneyu", "violet")]},
                             {"edge": "paired", "label": "Differences normal?", "children": [
                                 leaf("yes", "Paired t-test", "ttest_rel"),
                                 leaf("no", "Wilcoxon signed-rank", "wilcoxon", "violet")]}]},
                         {"edge": "3+ groups", "label": "Independent or repeated?", "children": [
                             {"edge": "independent", "label": "Residuals normal?", "children": [
                                 leaf("yes", "One-way ANOVA", "f_oneway / Welch"),
                                 leaf("no", "Kruskal–Wallis", "kruskal", "violet")]},
                             {"edge": "repeated", "label": "Normal, sphericity?", "children": [
                                 leaf("yes", "Repeated-measures ANOVA", "AnovaRM"),
                                 leaf("no", "Friedman", "friedmanchisquare", "violet")]}]}]}}

TREE_CAT = {"t": "diagram", "kind": "tree", "title": "Counts, proportions and whole distributions",
            "root": {"label": "What is being compared?",
                     "children": [
                         leaf("counts vs expected", "χ² goodness of fit", "chisquare"),
                         leaf("2 categorical, independent", "χ² independence", "Fisher if counts < 5"),
                         leaf("2 yes/no, same units", "McNemar", "contingency_tables.mcnemar", "warn"),
                         leaf("whole distributions", "Kolmogorov–Smirnov", "kstest / ks_2samp", "violet"),
                         leaf("spreads", "Levene", "levene(center='median')", "good")]}}

PAIR_DATA = """
import numpy as np
from scipy import stats
rng = np.random.default_rng(12)
n = 14
skill = rng.normal(50, 12, n)                 # each runner's own level
before = skill + rng.normal(0, 2, n)
after = skill - 3.0 + rng.normal(0, 2, n)     # a real 3-second improvement (faster)
d = after - before
"""
PAIR_SIM = PAIR_DATA + """
import json
print(json.dumps({"before": before.round(2).tolist(), "after": after.round(2).tolist(),
                  "p_ind": stats.ttest_ind(after, before).pvalue, "p_rel": stats.ttest_rel(after, before).pvalue,
                  "sd_b": before.std(ddof=1), "sd_d": d.std(ddof=1), "mean_d": d.mean(),
                  "r": np.corrcoef(before, after)[0, 1]}))
"""


def pair_plot():
    d = json.loads(run(PAIR_SIM))
    b, a = d["before"], d["after"]
    n = len(b)
    jitter = [0.92 + 0.012 * (i % 5) for i in range(n)]
    pts_b = [{"x": round(jitter[i], 3), "y": b[i], "tone": "accent", "r": 4} for i in range(n)]
    pts_a = [{"x": round(jitter[i] + 1, 3), "y": a[i], "tone": "good", "r": 4} for i in range(n)]
    segs = [{"x1": round(jitter[i], 3), "y1": b[i], "x2": round(jitter[i] + 1, 3), "y2": a[i], "tone": "good" if a[i] < b[i] else "crit"} for i in range(n)]
    up = sum(1 for i in range(n) if a[i] < b[i])
    fr = [
        {"label": "as two groups", "points": pts_b + pts_a,
         "texts": [{"x": 1.0, "y": 25, "text": "before"}, {"x": 2.0, "y": 25, "text": "after"}],
         "vars": f"independent t-test: p = {d['p_ind']:.2f}",
         "note": f"**{n} runners timed before and after a training plan**, drawn as two separate groups. The spread between runners (sd {d['sd_b']:.1f} s) swamps a three-second improvement, and an independent-samples t-test finds nothing: p = {d['p_ind']:.2f}."},
        {"label": "connect each runner", "points": pts_b + pts_a, "segs": segs,
         "texts": [{"x": 1.0, "y": 25, "text": "before"}, {"x": 2.0, "y": 25, "text": "after"}],
         "vars": f"{up} of {n} runners got faster   correlation before/after r = {d['r']:.2f}",
         "note": f"**Now join each runner's two times.** {up} of the {n} lines fall: those runners got faster. The before and after times are strongly correlated (r = {d['r']:.2f}) because each runner's own level appears in both. That shared part is noise for the comparison, and pairing removes it."},
        {"label": "analyse the differences", "points": [{"x": 1.5 + 0.02 * (i % 7) - 0.06, "y": round(a[i] - b[i] + 50, 2), "tone": "good" if a[i] < b[i] else "crit", "r": 4} for i in range(n)],
         "hlines": [{"y": 50, "tone": "muted", "label": "no change"}, {"y": round(50 + d["mean_d"], 2), "tone": "good", "label": f"mean difference {d['mean_d']:+.2f} s"}],
         "vars": f"paired t-test on the differences: p = {d['p_rel']:.4f}",
         "note": f"**A paired test analyses the differences**, which have sd {d['sd_d']:.1f} s instead of {d['sd_b']:.1f} s. The same data now give p = {d['p_rel']:.4f}. Nothing about the runners changed; the analysis stopped treating between-runner variation as if it were measurement noise. (Differences are drawn around 50 so they share the axis.)"},
    ]
    return PLOT("The same data, unpaired and paired", "Race times for the same runners before and after a training plan. Step through: analysed as two groups, then linked runner by runner, then reduced to differences.",
                fr, xlim=[0.5, 2.5], ylim=[20, 80], xticks=[1, 2], xlabel="", ylabel="time (s)", hint="Three steps"), d


PAIR_BLOCK, PD = pair_plot()

blocks = [
    H2("01", "questions", "Four questions pick the test"),
    P("Lessons 5.5, 5.6 and 5.9 taught the individual tests. In practice the hard part is choosing one, and the choice follows from four questions about the data, asked in order. Answer them from the **design of the study**, before looking at the results, so that the choice cannot drift towards whichever test gives the smallest p-value."),
    UL("**What type is the outcome?** Numeric (time, revenue), categorical (converted or not, plan chosen) or a whole distribution.",
       "**How many groups?** Two, or three and more. With three or more, run one omnibus test, then post-hoc comparisons (lesson 5.6), not every pairwise test.",
       "**Independent or related?** Different units in each group, or the same units measured more than once (before and after, two models on the same test set, the same users in several conditions).",
       "**Do the parametric assumptions hold well enough?** Roughly normal means or differences (the CLT helps a lot at moderate n), and similar spreads, or use Welch's version that does not need them."),
    TREE_NUM,
    TREE_CAT,
    P("Two defaults remove most of the risk in the assumptions question. Use **Welch's t-test** rather than Student's for two independent groups: it loses almost nothing when variances are equal and protects you when they are not (lesson 5.5). And remember that a rank test such as Mann–Whitney tests a **different hypothesis**, roughly whether one group tends to produce larger values, not whether the means differ (lesson 5.9). Choose it because that is your question, or because outliers make the mean meaningless, not merely because a normality test rejected."),
    H2("02", "paired", "Why pairing is worth so much"),
    P("When the same units are measured twice, each unit's own level appears in both measurements. A paired analysis works on the differences, which cancels that level out. The variance of a difference shows how much is gained:"),
    MATH(r"\operatorname{Var}(X_{\text{after}} - X_{\text{before}}) = \sigma_a^2 + \sigma_b^2 - 2\rho\,\sigma_a\sigma_b \;=\; 2\sigma^2(1-\rho) \text{ when } \sigma_a = \sigma_b = \sigma"),
    P(f"With a correlation of ρ = 0.9 between the two measurements, the variance of the difference is 2σ²(0.1), a fifth of what two independent groups would have, so a paired design needs far fewer units. The example below has ρ = {PD['r']:.2f}."),
    PAIR_BLOCK,
    code("The same data analysed three ways", PAIR_DATA + """
print(f"independent t-test (wrong for this design): p = {stats.ttest_ind(after, before).pvalue:.4f}")
print(f"paired t-test:                             p = {stats.ttest_rel(after, before).pvalue:.4f}")
print(f"Wilcoxon signed-rank on the differences:   p = {stats.wilcoxon(after, before).pvalue:.4f}")
print(f"one-sample t-test on d = after - before:   p = {stats.ttest_1samp(d, 0).pvalue:.4f}  (identical to paired)")
"""),
    CALLOUT("trap", "Analysing paired data as independent, or the reverse",
            "Paired data analysed with an independent-samples test usually loses power, as above, because between-unit variation is counted as noise. The reverse error is worse: pairing units that are not really matched, or analysing two independent groups as if they were paired by row order, produces a meaningless set of differences. The design decides: the same units measured twice, or units deliberately matched before treatment, are paired; anything else is not."),
    H2("03", "rm", "Three or more related measurements"),
    P("The paired t-test extends to three or more conditions on the same units. **Repeated-measures ANOVA** splits the variation into a part between subjects, which it removes, a part between conditions, which it tests, and the residual. It assumes approximately normal residuals and **sphericity**, that the variances of all pairwise differences between conditions are equal; when that fails, the Greenhouse–Geisser correction reduces the degrees of freedom. The **Friedman test** is its rank-based counterpart, ranking the conditions within each subject."),
    code("Repeated-measures ANOVA and Friedman on the same data", """
        import numpy as np
        import pandas as pd
        from scipy import stats
        from statsmodels.stats.anova import AnovaRM

        rng = np.random.default_rng(4)
        users, conds = 30, ["A", "B", "C"]
        base = rng.normal(300, 60, users)                      # each user's own task time
        effect = {"A": 0.0, "B": -12.0, "C": -15.0}            # B and C are faster
        rows = [(u, c, base[u] + effect[c] + rng.normal(0, 10)) for u in range(users) for c in conds]
        df = pd.DataFrame(rows, columns=["user", "layout", "seconds"])

        print(AnovaRM(df, depvar="seconds", subject="user", within=["layout"]).fit().anova_table.round(4))
        wide = df.pivot(index="user", columns="layout", values="seconds")
        print(f"Friedman: p = {stats.friedmanchisquare(wide['A'], wide['B'], wide['C']).pvalue:.4f}")
        print(f"one-way ANOVA ignoring the pairing (wrong): p = {stats.f_oneway(wide['A'], wide['B'], wide['C']).pvalue:.4f}")
    """),
    P("The between-user spread (sd 60 s) is four times the condition effects. The repeated-measures analyses remove it and detect the effect clearly; a one-way ANOVA that treats the 90 measurements as independent misses it."),
    H2("04", "mcnemar", "Paired proportions: McNemar's test"),
    P("Paired yes/no outcomes need their own test. The commonest case in machine learning is comparing two classifiers on **the same** test set. A two-proportion test treats the two accuracy figures as independent samples, but the same examples were used for both, and most examples are classified correctly (or incorrectly) by both models. Only the **discordant** examples, where the models disagree, carry information about which model is better. McNemar's test uses exactly those:"),
    MATH(r"\chi^2 = \frac{(b - c)^2}{b + c}, \quad b = \#\{\text{A right, B wrong}\}, \; c = \#\{\text{A wrong, B right}\}"),
    code("Two models on the same 1,000 examples", """
        import numpy as np
        from statsmodels.stats.contingency_tables import mcnemar
        from statsmodels.stats.proportion import proportions_ztest

        rng = np.random.default_rng(21)
        n = 1000
        hard = rng.random(n) < 0.15                       # examples both models tend to miss
        a_right = np.where(hard, rng.random(n) < 0.30, rng.random(n) < 0.95)
        u = rng.random(n)
        b_right = np.where(a_right, u > 0.01, u < 0.15)   # B breaks 1% of A's successes, fixes 15% of its errors

        table = np.array([[np.sum(a_right & b_right), np.sum(a_right & ~b_right)],
                          [np.sum(~a_right & b_right), np.sum(~a_right & ~b_right)]])
        print("rows: A right / wrong, columns: B right / wrong\\n", table)
        print(f"accuracy A {a_right.mean():.3f}   B {b_right.mean():.3f}")
        print(f"two-proportion z-test (ignores pairing): p = {proportions_ztest([b_right.sum(), a_right.sum()], [n, n])[1]:.3f}")
        print(f"McNemar exact test:                       p = {mcnemar(table, exact=True).pvalue:.4f}")
    """),
    P("The accuracies differ by under two points. The unpaired test, which compares two whole samples of 1,000, cannot separate that from noise. McNemar's test sees that the models disagree on only a few dozen examples and that model B wins most of those disagreements, which is strong evidence. Pairing again turns the same data into a much sharper comparison."),
    H2("05", "table", "Every test in this module, in one table"),
    TABLE(["Question", "Test", "Key assumptions", "Python"],
          [["One mean vs a value", "one-sample t", "mean roughly normal", "stats.ttest_1samp"],
           ["Two independent means", "Welch t", "means roughly normal", "stats.ttest_ind(equal_var=False)"],
           ["Two related means", "paired t", "differences roughly normal", "stats.ttest_rel"],
           ["Two independent groups, ranks", "Mann–Whitney U", "independent; tests stochastic order", "stats.mannwhitneyu"],
           ["Two related groups, ranks", "Wilcoxon signed-rank", "symmetric differences", "stats.wilcoxon"],
           ["3+ independent means", "one-way ANOVA", "normal residuals, equal variances", "stats.f_oneway"],
           ["3+ independent groups, ranks", "Kruskal–Wallis", "independent groups", "stats.kruskal"],
           ["3+ related means", "repeated-measures ANOVA", "normal residuals, sphericity", "statsmodels AnovaRM"],
           ["3+ related groups, ranks", "Friedman", "blocks independent", "stats.friedmanchisquare"],
           ["Counts vs expected", "χ² goodness of fit", "expected counts ≥ 5", "stats.chisquare"],
           ["Two categorical variables", "χ² independence / Fisher", "expected ≥ 5, else Fisher", "stats.chi2_contingency, fisher_exact"],
           ["Two paired yes/no outcomes", "McNemar", "pairs independent", "statsmodels mcnemar"],
           ["Two proportions, independent", "two-proportion z", "np ≥ 10 in each cell", "statsmodels proportions_ztest"],
           ["Whole distributions", "Kolmogorov–Smirnov", "continuous data; parameters not estimated", "stats.kstest, ks_2samp"],
           ["Equal spreads", "Levene / Brown–Forsythe", "robust to non-normality", "stats.levene(center='median')"]],
          caption="Every test also needs independent units (or independent pairs or blocks). That assumption fails silently and matters more than normality."),
    CALLOUT("insight", "Report the effect and its interval, whatever the test",
            "The test decides whether the data are compatible with no effect. The decision a reader actually needs is how large the effect is and how uncertain that is: a mean difference with a confidence interval, an odds ratio, a difference in accuracy with its interval. Every test in the table has an effect size to go with it (lesson 5.8). A report that gives only a p-value has answered the less useful question."),
    EX("Is the new model really better?", "core", 20,
       ["Two fraud models are scored on the same 2,000 labelled transactions. Model A is right on 1,861, model B on 1,884. Of the 2,000, both are right on 1,840, A alone on 21, B alone on 44, and both wrong on 95."],
       ["Explain why a two-proportion test on 1,861/2,000 against 1,884/2,000 is the wrong analysis",
        "Run McNemar's exact test and the unpaired z-test, and compare the p-values",
        "Report the difference in accuracy with a 95% confidence interval suitable for paired data",
        "State what you would conclude, and what else you would check before switching models"],
       "The paired difference in accuracy is (c − b)/n using the discordant counts. Its standard error is √(b + c − (b − c)²/n)/n.",
       solution("mcnemar_models.py", """
           import numpy as np
           from statsmodels.stats.contingency_tables import mcnemar
           from statsmodels.stats.proportion import proportions_ztest

           n, both, a_only, b_only, neither = 2000, 1840, 21, 44, 95
           table = np.array([[both, a_only], [b_only, neither]])
           acc_a, acc_b = (both + a_only) / n, (both + b_only) / n
           print(f"accuracy A {acc_a:.4f}  B {acc_b:.4f}  difference {acc_b - acc_a:+.4f}")
           print(f"unpaired z-test p = {proportions_ztest([both + b_only, both + a_only], [n, n])[1]:.4f}")
           print(f"McNemar exact   p = {mcnemar(table, exact=True).pvalue:.4f}")

           diff = (b_only - a_only) / n
           se = np.sqrt(b_only + a_only - (b_only - a_only) ** 2 / n) / n
           print(f"paired difference {diff:+.4f}, 95% CI ({diff - 1.96 * se:+.4f}, {diff + 1.96 * se:+.4f})")
       """, [P("**Why not the unpaired test.** Both accuracy figures come from the same 2,000 transactions, so they are strongly correlated: 1,935 of the 2,000 are scored the same way by both models. The unpaired test assumes two independent samples, overstates the noise, and gives p = 0.14."),
             P("**McNemar** uses only the 65 discordant transactions: B wins 44 and A wins 21. Under the null each disagreement is a coin flip, and 44 or more heads in 65 flips has a two-sided probability of about 0.006. The paired 95% interval for the improvement is about +0.4 to +1.9 percentage points."),
             P("**Conclusion and checks.** B is better on this test set, by about 1.2 points. Before switching I would check the costs of the two error types, since fraud models are judged on precision and recall rather than accuracy; that the test set reflects current traffic; and that B's gain is not concentrated in one segment where it might reflect leakage.")])),
    CALLOUT("scenario", "Incident: a model upgrade blocked by the wrong test",
            "**Symptom.** A team's review process required a statistically significant accuracy gain before deploying a new model. Three successive candidate models, each about one point more accurate on the 5,000-example benchmark, were rejected with p-values between 0.08 and 0.2.",
            "**Mechanism.** The review script used a two-proportion z-test, as if each model had been scored on a separate set of 5,000 examples. Because both models were scored on the same examples and agreed on about 96% of them, almost all of the variation the unpaired test counted was shared, and cancelled in reality.",
            "**Fix.** The script switched to McNemar's exact test and reported a paired confidence interval for the accuracy difference. Re-run, all three candidates had p below 0.01. The team also added a check that blocks any comparison between two models evaluated on different test sets, the situation where an unpaired test would have been right but the comparison itself is unsound."),
]

L = lesson(
    "5.14",
    lede="Knowing many tests is less useful than knowing which one a study needs. **This lesson turns test selection into four questions answered from the study design, captures them in two decision trees, and fills the gaps in the earlier lessons: paired designs, repeated measures and McNemar's test for paired proportions.** Each is shown on data where the wrong choice changes the conclusion.",
    objectives=["Choose a test from the outcome type, the number of groups, independence and the assumptions",
                "Explain why pairing increases power, using the variance of a difference",
                "Run and interpret a paired t-test, a Wilcoxon signed-rank test, repeated-measures ANOVA and Friedman's test",
                "Compare two classifiers on the same test set with McNemar's test",
                "Match each common question to its test, assumptions and Python function"],
    prerequisites=["5.5", "5.6", "5.9"],
    blocks=blocks,
    takeaways=["Pick the test from the **design**, before seeing results: outcome type, number of groups, independent or related, assumptions.",
               "Default to **Welch's t-test** for two independent means.",
               "Rank tests answer a different question (stochastic order), not \"the same test without normality\".",
               "Pairing cancels each unit's own level: Var(difference) = 2σ²(1 − ρ).",
               "A paired t-test is a one-sample t-test on the differences.",
               "3+ related conditions: **repeated-measures ANOVA** (sphericity) or **Friedman** (ranks).",
               "Two classifiers on the same test set: **McNemar's test** on the discordant pairs, not a two-proportion test.",
               "Independence of units is the assumption that fails silently and matters most.",
               "Report an effect size and interval with every test."],
    quiz=[Q("The same 25 patients have blood pressure measured before and after a drug. Which test fits, if the differences look roughly normal?",
            ["Welch two-sample t-test", "Paired t-test", "Mann–Whitney U test", "χ² test of independence"],
            1, "The same units are measured twice, so the data are paired; with roughly normal differences, the paired t-test (a one-sample t-test on the differences) is right. Welch and Mann–Whitney assume two independent groups."),
          Q("Two models are evaluated on the same 3,000 images. Which test compares their accuracy correctly?",
            ["Two-proportion z-test", "McNemar's test", "χ² goodness of fit", "One-way ANOVA"],
            1, "Both accuracies come from the same images, so the outcomes are paired yes/no values. McNemar's test uses the discordant pairs, where the models disagree. A two-proportion test assumes independent samples and loses most of the power."),
          Q("Measurements taken before and after have correlation 0.75 and equal variances σ². What is the variance of the difference?",
            ["2σ²", "0.5σ²", "0.25σ²", "1.5σ²"],
            1, "Var(A − B) = 2σ²(1 − ρ) = 2σ² × 0.25 = 0.5σ², a quarter of the 2σ² two independent groups would give. That is why pairing raises power."),
          Q("Four website layouts are each tried by the same 30 users, and task times are skewed with outliers. Which test fits?",
            ["Kruskal–Wallis test", "Friedman test", "One-way ANOVA", "Paired t-test"],
            1, "Repeated measures on the same users with more than two conditions, and data unsuitable for normal-theory methods: the Friedman test ranks conditions within each user. Kruskal–Wallis assumes independent groups.")],
    interview=[IQ("core", "How do you decide which statistical test to use?",
                  "A strong answer walks through the design questions in order and names defaults.",
                  "From the design, before seeing results. First the outcome type: numeric, categorical or a whole distribution. Then the number of groups: two, or three or more, where I use one omnibus test plus corrected post-hoc comparisons. Then whether the observations are independent or related: the same units measured repeatedly need a paired or repeated-measures test. Finally the assumptions: for means I default to Welch, rely on the CLT at moderate n, and use rank tests when the question is about typical values or outliers dominate. Throughout I check that the unit of analysis matches the unit of randomisation."),
               IQ("core", "Why is a paired design more powerful than comparing two independent groups?",
                  "Interviewers want the variance-of-a-difference argument.",
                  "Each unit contributes to both measurements, so its own level cancels in the difference. Var(X − Y) = σ_X² + σ_Y² − 2Cov(X, Y), and with positive correlation the covariance term removes a large share of the variance: with equal variances it is 2σ²(1 − ρ). If between-unit variation is large relative to the effect, as in before/after measurements on people, pairing can cut the required sample size several-fold. The price is that the pairing must be real and decided before treatment."),
               IQ("core", "You compared two classifiers with a two-proportion z-test and got p = 0.09. A colleague says to use McNemar. Who is right?",
                  "A strong answer explains discordant pairs and why the z-test is wrong here.",
                  "If both classifiers were scored on the same test set, the colleague is right. The two accuracy estimates are paired and highly correlated, so the z-test's independence assumption fails and it overstates the uncertainty. McNemar's test conditions on the examples where the models disagree and asks whether one wins those disagreements more often than a coin flip would. It is usually far more powerful in this setting. I would also report the paired confidence interval for the accuracy difference, not just the p-value.")],
)

emit(L, "courses/maths/lessons/05_inference/5.14.js", "Choosing a Test, and the Paired and Repeated Designs")
