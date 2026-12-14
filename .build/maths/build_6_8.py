"""Lesson 6.8 — Formula Reference and Mixed Revision."""
import math

from mk import (CALLOUT, EX, H2, IQ, P, PLOT, Q, S, TABLE, code, curve, emit, lesson, solution)


def phi(x):
    return math.exp(-x * x / 2) / math.sqrt(2 * math.pi)


def zplot():
    bell = curve(phi, -4, 4, 161)
    def band(a, b):
        pts = curve(phi, a, b, 81)
        return [[pts[0][0], 0]] + pts + [[pts[-1][0], 0]]
    fr = [
        {"label": "±1σ", "series": [S(bell, "accent")], "regions": [{"rings": [band(-1, 1)], "tone": "good", "opacity": 0.35}],
         "vlines": [{"x": -1, "tone": "good"}, {"x": 1, "tone": "good", "label": "68.27%"}],
         "note": "**The standard normal, with the reference areas every statistics calculation leans on.** 68.27% of the probability lies within one standard deviation of the mean."},
        {"label": "±1.96σ", "series": [S(bell, "accent")], "regions": [{"rings": [band(-1.96, 1.96)], "tone": "good", "opacity": 0.35}],
         "vlines": [{"x": -1.96, "tone": "warn"}, {"x": 1.96, "tone": "warn", "label": "95%"}],
         "note": "**±1.96 holds 95%**, leaving 2.5% in each tail: the critical value of a two-sided test at α = 0.05 and the multiplier in a 95% confidence interval. ±2 holds 95.45%."},
        {"label": "one-sided 1.645", "series": [S(bell, "accent")], "regions": [{"rings": [band(1.645, 4)], "tone": "crit", "opacity": 0.4}],
         "vlines": [{"x": 1.645, "tone": "crit", "label": "5% above"}],
         "note": "**1.645 puts 5% in one tail**: the critical value of a one-sided test at α = 0.05, and the two-sided value for 90% confidence. Mixing it up with 1.96 is a common error."},
        {"label": "±2.576 and ±3", "series": [S(bell, "accent")], "regions": [{"rings": [band(-2.576, 2.576)], "tone": "good", "opacity": 0.35}],
         "vlines": [{"x": -2.576, "tone": "warn"}, {"x": 2.576, "tone": "warn", "label": "99%"}, {"x": 3, "tone": "crit", "label": "99.73%"}],
         "note": "**±2.576 holds 99%; ±3 holds 99.73%**, leaving about 1 in 370 outside, the basis of three-sigma control charts. These values hold only for normal data; heavy tails put far more beyond 3σ (lesson 4.4)."},
    ]
    return PLOT("The standard normal reference values", "Each frame shades one of the areas behind the standard critical values. The code below recomputes every value.",
                fr, xlim=[-4, 4], ylim=[0, 0.45], xlabel="z", ylabel="density", hint="Four steps")


T = lambda head, rows, cap: TABLE(head, rows, caption=cap)

blocks = [
    P("This lesson collects the course's essential formulas in one place, each with its symbols, its conditions and the lesson that derives it. Use it for revision once you have worked through the derivations, not instead of them: a formula you cannot derive or check on a number is easy to misapply. The mixed problems at the end draw on every module."),
    H2("01", "found", "Foundations and calculus"),
    T(["Formula", "Meaning and conditions", "Lesson"],
      [["log(ab) = log a + log b;  log aᵏ = k log a", "turns products into sums: likelihoods are maximised on the log scale", "0.1"],
       ["log Σ eˣⁱ = m + log Σ eˣⁱ⁻ᵐ, m = max xᵢ", "log-sum-exp: avoids overflow and underflow", "0.1"],
       ["Σ(xᵢ − x̄) = 0;  Σ(xᵢ − x̄)² = Σxᵢ² − n x̄²", "the second form is unstable in floating point; compute deviations first", "0.3"],
       ["Σ_{k≥0} rᵏ = 1/(1 − r) for |r| < 1", "geometric series: discounting, the geometric distribution's mean", "0.5"],
       ["eˣ = Σ xᵏ/k!", "Taylor series; the basis of the MGF and the delta method", "0.5"],
       ["(fg)′ = f′g + fg′;  (f∘g)′ = f′(g)·g′", "product and chain rules: backpropagation is the chain rule", "2.1, 2.7"],
       ["σ′(z) = σ(z)(1 − σ(z))", "sigmoid derivative; gives the logistic gradient Xᵀ(y − p)", "2.7, 6.6"],
       ["∫ₐᵇ f(x) dx = F(b) − F(a)", "fundamental theorem: a CDF difference is a probability", "2.8"],
       ["f_Y(y) = f_X(g⁻¹(y)) · |d g⁻¹/dy|", "change of variables: densities pick up the Jacobian", "2.9"],
       ["θ ← θ − η ∇L(θ)", "gradient descent; converges for convex L with small enough η", "2.3, 2.4"]],
      "Calculus and algebra the rest of the course depends on."),
    H2("02", "linalg", "Linear algebra"),
    T(["Formula", "Meaning and conditions", "Lesson"],
      [["a·b = Σaᵢbᵢ = ‖a‖‖b‖cos θ", "cosine similarity is the normalised dot product", "1.1"],
       ["(AB)ᵀ = BᵀAᵀ;  (AB)⁻¹ = B⁻¹A⁻¹", "transpose and inverse reverse the order", "1.3"],
       ["Av = λv;  det(A − λI) = 0", "eigenvectors keep their direction; trace = Σλ, det = Πλ", "1.4"],
       ["A = UΣVᵀ", "SVD exists for every matrix; rank = number of non-zero singular values", "1.5"],
       ["κ(A) = σ_max / σ_min", "condition number: about log₁₀ κ digits are lost in solving Ax = b", "1.7"],
       ["PCA: eigenvectors of the covariance matrix", "variance explained by component k is λₖ / Σλ", "1.6"]],
      "Linear algebra used in regression, PCA and every model with a weight matrix."),
    H2("03", "prob", "Probability and distributions"),
    T(["Formula", "Meaning and conditions", "Lesson"],
      [["P(A ∪ B) = P(A) + P(B) − P(A ∩ B)", "inclusion–exclusion; mutually exclusive events have P(A ∩ B) = 0", "0.4, 3.1"],
       ["P(A | B) = P(A ∩ B) / P(B)", "conditional probability; independence means P(A | B) = P(A)", "3.6"],
       ["P(A | B) = P(B | A)P(A) / P(B)", "Bayes; expand P(B) with the law of total probability", "3.6"],
       ["E[aX + bY] = aE[X] + bE[Y]", "always true, even for dependent variables", "3.3"],
       ["Var(X) = E[X²] − (E[X])²;  Var(aX + b) = a²Var(X)", "variance ignores shifts and scales by the square", "3.3"],
       ["Var(X + Y) = Var X + Var Y + 2Cov(X, Y)", "the covariance term vanishes only if uncorrelated", "3.7"],
       ["M_X(t) = E[e^{tX}];  M⁽ᵏ⁾(0) = E[Xᵏ]", "moment generating function; M of a sum of independents is the product", "3.11"],
       ["H(p) = −Σ pᵢ log pᵢ;  KL(p‖q) = Σ pᵢ log(pᵢ/qᵢ)", "entropy and KL divergence; cross-entropy = H(p) + KL(p‖q)", "3.8"],
       ["P(|X − μ| ≥ kσ) ≤ 1/k²", "Chebyshev: holds for any distribution with finite variance", "3.9"]],
      "Rules of probability."),
    T(["Distribution", "Mean", "Variance", "Typical use"],
      [["Bernoulli(p)", "p", "p(1 − p)", "one yes/no outcome"],
       ["Binomial(n, p)", "np", "np(1 − p)", "successes in n independent trials"],
       ["Geometric(p), trials to first success", "1/p", "(1 − p)/p²", "waiting time in trials"],
       ["Poisson(λ)", "λ", "λ", "counts of rare events in a fixed window"],
       ["Uniform(a, b)", "(a + b)/2", "(b − a)²/12", "no information within a range; random number generation"],
       ["Normal(μ, σ²)", "μ", "σ²", "sums and averages (CLT), measurement error"],
       ["Exponential(λ)", "1/λ", "1/λ²", "waiting time with a constant rate; memoryless"],
       ["Gamma(k, θ)", "kθ", "kθ²", "sum of k exponential waits; positive skewed quantities"],
       ["Beta(α, β)", "α/(α + β)", "αβ / ((α + β)²(α + β + 1))", "a probability or proportion; conjugate prior for p"],
       ["χ²(k)", "k", "2k", "sum of k squared standard normals; variance tests"],
       ["t(ν)", "0 (ν > 1)", "ν/(ν − 2) (ν > 2)", "a mean standardised by an estimated SE"],
       ["Log-normal(μ, σ²)", "e^{μ + σ²/2}", "(e^{σ²} − 1)e^{2μ + σ²}", "products of many positive factors: incomes, durations"]],
      "Distribution facts. Lessons 3.4, 3.5 and 3.10 derive them; check the parameterisation in each library (scipy uses scale = 1/λ for the exponential)."),
    H2("04", "stats", "Descriptive statistics and inference"),
    T(["Formula", "Meaning and conditions", "Lesson"],
      [["s² = Σ(xᵢ − x̄)² / (n − 1)", "unbiased sample variance; n − 1 because x̄ was estimated", "4.2"],
       ["r = Σ(xᵢ − x̄)(yᵢ − ȳ) / √(Σ(xᵢ − x̄)² Σ(yᵢ − ȳ)²)", "Pearson correlation: linear association only, sensitive to outliers", "4.5"],
       ["SE(x̄) = σ/√n;  SE(p̂) = √(p(1 − p)/n)", "standard errors shrink as 1/√n", "5.1"],
       ["x̄ ≈ N(μ, σ²/n) for large n", "CLT; needs finite variance, and slower for skewed data", "5.1"],
       ["x̄ ± t_{n−1, 0.975} · s/√n", "95% confidence interval for a mean", "5.3"],
       ["x̂₀ ± t · s√(1 + 1/n + …)", "a prediction interval is always wider than the CI", "5.3, 6.5"],
       ["t = (x̄₁ − x̄₂) / √(s₁²/n₁ + s₂²/n₂)", "Welch t-test: the default for two independent means", "5.5"],
       ["χ² = Σ (O − E)² / E", "goodness of fit or independence; expected counts at least about 5", "5.6"],
       ["n per group ≈ 2(z_{α/2} + z_β)² σ² / δ²", "sample size for a two-sample test; 80% power at α = 0.05 gives ≈ 16σ²/δ²", "5.8"],
       ["Bonferroni: α/m;  BH: pₖ ≤ kα/m", "family-wise error against false discovery rate", "5.10"],
       ["posterior ∝ likelihood × prior", "Beta(a, b) prior + k successes in n gives Beta(a + k, b + n − k)", "5.12"]],
      "Inference."),
    H2("05", "reg", "Regression and multivariate"),
    T(["Formula", "Meaning and conditions", "Lesson"],
      [["β̂ = (XᵀX)⁻¹Xᵀy", "OLS; X must have full column rank. Compute with lstsq, not the inverse", "6.5"],
       ["Cov(β̂) = σ²(XᵀX)⁻¹;  s² = RSS/(n − p − 1)", "needs uncorrelated, constant-variance errors; otherwise use HC3", "6.5"],
       ["R² = 1 − RSS/TSS;  R̄² = 1 − (1 − R²)(n − 1)/(n − p − 1)", "R² never falls when predictors are added", "6.5"],
       ["VIF_j = 1/(1 − R_j²)", "variance inflation from collinearity; above about 10 is a warning", "6.3"],
       ["logit p = xᵀβ;  odds ratio = e^β", "logistic regression; gradient Xᵀ(y − p)", "6.6"],
       ["ridge: (XᵀX + λI)⁻¹Xᵀy", "always invertible for λ > 0; lasso has no closed form", "6.6"],
       ["d² = (x − μ)ᵀΣ⁻¹(x − μ) ~ χ²(p)", "Mahalanobis distance for normal data", "6.7"],
       ["E[X₁ | X₂] = μ₁ + Σ₁₂Σ₂₂⁻¹(x₂ − μ₂)", "multivariate normal conditional mean: regression", "6.7"]],
      "Regression and multivariate statistics."),
    zplot(),
    code("Recomputing the reference values instead of trusting a table", """
        from scipy import stats

        z = stats.norm
        print("P(|Z| < 1), P(|Z| < 1.96), P(|Z| < 2), P(|Z| < 3):",
              [round(float(z.cdf(k) - z.cdf(-k)), 4) for k in (1, 1.96, 2, 3)])
        print("two-sided z for 90/95/99%:", [round(float(z.ppf(1 - a / 2)), 3) for a in (0.10, 0.05, 0.01)])
        print("one-sided z for 95%:", round(z.ppf(0.95), 3))
        print("t 0.975 quantile for df 5, 10, 30, 100:", [round(float(stats.t.ppf(0.975, d)), 3) for d in (5, 10, 30, 100)])
        print("chi2 0.95 quantile for df 1, 2, 5, 10:", [round(float(stats.chi2.ppf(0.95, d)), 2) for d in (1, 2, 5, 10)])
        print("sample size per group, 80% power, alpha 0.05, effect 0.5 sd:",
              round(2 * (z.ppf(0.975) + z.ppf(0.80)) ** 2 / 0.5 ** 2, 1))
    """),
    CALLOUT("trap", "Using a formula outside its conditions",
            "Nearly every formula on this page has a condition attached, and most mistakes come from dropping it: σ/√n for data that is correlated over time; a normal-theory interval for n = 15 from a skewed distribution; Var(X + Y) = Var X + Var Y for two metrics that move together; a χ² test with expected counts of 2; OLS standard errors with obvious heteroscedasticity. When you use a formula, say its condition out loud, then check it on the data."),
    CALLOUT("insight", "Most formulas here come from a few ideas",
            "Many of these formulas are one idea applied in different places. **Linearity of expectation** and **Var(aᵀX) = aᵀΣa** give every standard error, from σ/√n to σ²(XᵀX)⁻¹. **The CLT** makes those standard errors usable with normal or t quantiles. **Maximum likelihood**, set gradient to zero, gives least squares, logistic regression and most estimators. **Bayes' rule** gives posteriors, LDA and the base-rate effect. If you can derive from these four, you can rebuild most of this page."),
    EX("Mixed revision set", "core", 45,
       ["Eight problems that each need a formula from a different module. Work each by hand, then check with Python."],
       ["A test for a condition with 1% prevalence has sensitivity 95% and specificity 90%. What is P(condition | positive)?",
        "Daily orders are Poisson with mean 4. What is the probability of more than 8 orders on a day?",
        "A sample of 25 has mean 102 and standard deviation 10. Give a 95% confidence interval for the mean.",
        "Find the minimum of f(x) = x² − 6x + 13 and the value of x where it occurs, using a derivative.",
        "X and Y have standard deviations 3 and 4 and correlation 0.5. What is the standard deviation of X + Y?",
        "How many users per group detect a lift from 10% to 11% conversion with 80% power at α = 0.05 (two-sided)?",
        "Compute the eigenvalues of [[2, 1], [1, 2]] and the share of variance on the first principal component.",
        "A Beta(2, 2) prior on a click rate is updated with 30 clicks in 100 views. What is the posterior mean?"],
       "1: Bayes with total probability. 2: 1 − Poisson CDF at 8. 3: t with 24 degrees of freedom. 5: Var(X + Y) = Var X + Var Y + 2ρσₓσᵧ. 6: use the proportions' variances p(1 − p) in the sample-size formula.",
       solution("revision_answers.py", """
           import numpy as np
           from scipy import stats

           prev, sens, spec = 0.01, 0.95, 0.90
           ppv = sens * prev / (sens * prev + (1 - spec) * (1 - prev))
           print(f"1. P(condition | positive) = {ppv:.4f}")

           print(f"2. P(orders > 8) = {stats.poisson.sf(8, 4):.4f}")

           half = stats.t.ppf(0.975, 24) * 10 / np.sqrt(25)
           print(f"3. 95% CI = ({102 - half:.2f}, {102 + half:.2f})")

           x = 6 / 2                                   # f'(x) = 2x - 6 = 0 ; f'' = 2 > 0, a minimum
           print(f"4. minimum f({x:.0f}) = {x * x - 6 * x + 13:.0f}")

           print(f"5. sd(X + Y) = {np.sqrt(9 + 16 + 2 * 0.5 * 3 * 4):.3f}")

           p1, p2 = 0.10, 0.11
           za, zb = stats.norm.ppf(0.975), stats.norm.ppf(0.80)
           n = (za + zb) ** 2 * (p1 * (1 - p1) + p2 * (1 - p2)) / (p2 - p1) ** 2
           print(f"6. users per group = {int(np.ceil(n))}")

           lam = np.linalg.eigvalsh(np.array([[2.0, 1.0], [1.0, 2.0]]))[::-1]
           print(f"7. eigenvalues {lam}, first PC share {lam[0] / lam.sum():.2f}")

           print(f"8. posterior Beta(32, 72), mean {32 / (32 + 72):.4f}")
       """, [P("**1.** Only about 8.8% of positives have the condition: the 9.9% false-positive rate among the 99% without it swamps the true positives. This is the base-rate effect of lesson 3.6."),
             P("**3.** With n = 25 the t quantile is 2.064, not 1.96, so the interval is slightly wider than the z interval. **5.** The correlation adds 12 to the variance, 25 + 12 = 37, so the sd is √37 ≈ 6.08 rather than 5."),
             P("**6.** A one-point lift on a 10% base needs close to 15,000 users per group, which is why small lifts on low conversion rates need large experiments (lesson 6.1). **7.** The eigenvalues are 3 and 1, so the first component carries 75% of the variance. **8.** The posterior is Beta(2 + 30, 2 + 70), mean 32/104 ≈ 0.31, pulled slightly from the raw 0.30 towards the prior mean 0.5.")])),
    CALLOUT("scenario", "How to use this page before an interview",
            "**Symptom.** Candidates often memorise formula sheets and then freeze on a follow-up such as \"why n − 1?\" or \"what if the data is correlated?\".",
            "**Mechanism.** Interviewers rarely ask for a formula alone. They ask for its conditions, a derivation sketch, a number, and what breaks when a condition fails, and a memorised sheet does not supply any of those.",
            "**Fix.** For each row of these tables, practise four things aloud: derive it in two or three lines from the four ideas above, state its condition, evaluate it on a small number, and describe one realistic way it fails. Then do the mixed revision set and the Interview track under time pressure, and return to the lesson listed for any row you cannot rebuild."),
]

L = lesson(
    "6.8",
    lede="This is the course's reference sheet: **the essential formulas from every module in one place, each with its symbols, its conditions and the lesson that derives it**, followed by the standard normal reference values recomputed in code and a mixed revision set that draws on every module. Use it for revision after the derivations, not instead of them.",
    objectives=["Recall the core formulas of algebra, calculus, linear algebra, probability, inference and regression",
                "State the condition attached to each formula, and recognise when it fails",
                "Recall the standard normal, t and χ² reference values and recompute them in code",
                "Identify the four ideas from which most of the formulas follow",
                "Solve mixed problems that need a formula from each module"],
    prerequisites=["6.5", "5.8", "3.10"],
    blocks=blocks,
    takeaways=["**Every formula has a condition**; most mistakes come from dropping it.",
               "**Four ideas** generate most of this page: linearity and Var(aᵀX) = aᵀΣa, the CLT, maximum likelihood, and Bayes' rule.",
               "**1.96** for two-sided 95%, **1.645** for one-sided 95% or two-sided 90%, **2.576** for 99%.",
               "Standard errors shrink as **1/√n**: four times the data halves the error.",
               "Use **n − 1** for a sample variance and **n − p − 1** for a regression's residual variance.",
               "Var(X + Y) needs **2Cov(X, Y)** unless the variables are uncorrelated.",
               "**β̂ = (XᵀX)⁻¹Xᵀy** for derivations; lstsq in code.",
               "Check library parameterisations, such as scipy's scale = 1/λ for the exponential and scikit-learn's alpha.",
               "Recompute reference values with scipy rather than trusting a printed table."],
    quiz=[Q("Which critical value belongs to a one-sided test at α = 0.05?",
            ["1.96", "1.645", "2.576", "1.282"],
            1, "A one-sided test puts all 5% in one tail, so the critical value is the 95th percentile, 1.645. 1.96 is two-sided at 5%; 2.576 is two-sided at 1%; 1.282 is one-sided at 10%."),
          Q("X and Y each have variance 4, and their correlation is −0.5. What is Var(X + Y)?",
            ["8", "4", "12", "0"],
            1, "Var(X + Y) = 4 + 4 + 2(−0.5)(2)(2) = 8 − 4 = 4. Negative correlation reduces the variance of the sum, the principle behind diversification."),
          Q("A study quadruples its sample size. What happens to the standard error of the mean?",
            ["It falls to a quarter", "It halves", "It is unchanged", "It falls by a factor of 16"],
            1, "SE = σ/√n, so multiplying n by 4 divides the SE by √4 = 2. Halving the error costs four times the data, which is why precision gets expensive quickly."),
          Q("Which formula holds even when X and Y are dependent?",
            ["Var(X + Y) = Var X + Var Y", "E[X + Y] = E[X] + E[Y]", "E[XY] = E[X]E[Y]", "P(A ∩ B) = P(A)P(B)"],
            1, "Linearity of expectation needs no independence. The other three hold only for independent (or, for the variance, uncorrelated) variables or events.")],
    interview=[IQ("core", "Why do we divide by n − 1 in the sample variance?",
                  "A strong answer explains the lost degree of freedom and shows the bias of dividing by n.",
                  "Because the deviations are measured from x̄, which is fitted to the same data, they are on average smaller than deviations from the true mean μ. Precisely, E[Σ(xᵢ − x̄)²] = (n − 1)σ², so dividing by n − 1 gives an unbiased estimate of σ², while dividing by n underestimates it by a factor (n − 1)/n. The same idea gives n − p − 1 in regression, where p + 1 parameters are fitted. The n version is the maximum-likelihood estimate under normality, biased but with lower mean squared error."),
               IQ("core", "Without a calculator: roughly how many users per group to detect a 2-point lift on a 20% conversion rate?",
                  "Interviewers look for the 16σ²/δ² shortcut, the binomial variance, and a sanity check.",
                  "For 80% power at two-sided α = 0.05, n per group ≈ 16σ²/δ². Here σ² ≈ p(1 − p) ≈ 0.2 × 0.8 = 0.16 and δ = 0.02, so n ≈ 16 × 0.16 / 0.0004 = 6,400 per group. The 16 comes from 2(1.96 + 0.84)² ≈ 15.7. I would then compute it exactly with both groups' variances, about 6,500, and check traffic: if that takes more than a few weeks, discuss a larger minimum detectable effect or variance reduction such as CUPED."),
               IQ("advanced", "Name a formula from this course that is commonly misused, and how you would catch it.",
                  "A strong answer picks a real case, states the violated condition and gives a diagnostic.",
                  "σ/√n applied to time-series or clustered data, such as daily metrics or several sessions per user. It assumes independent observations; positive autocorrelation or clustering makes the true standard error larger, so intervals are too narrow and tests too significant. I would catch it by checking the autocorrelation function or the intraclass correlation, by comparing with a block or cluster bootstrap, or with an A/A test whose false-positive rate should be 5%. The fix is to analyse at the unit of randomisation, or use cluster-robust or HAC standard errors.")],
)

emit(L, "courses/maths/lessons/06_applied/6.8.js", "Formula Reference and Mixed Revision")
