"""Lesson 3.11 — Moments and Moment Generating Functions."""
import math

from mk import (CALLOUT, DL, EX, H2, IQ, MATH, P, PLOT, Q, S, TABLE, UL, code, curve, emit, lesson, solution)


def mgf_plot():
    M = curve(lambda t: 1 / (1 - t), -1.5, 0.8, 90)
    tang = [[-1.5, round(1 - 1.5, 4)], [0.8, round(1 + 0.8, 4)]]
    quad = curve(lambda t: 1 + t + t * t, -1.5, 0.8, 60)
    fr = [
        {"label": "M(t) = 1/(1 − t)", "series": [S(M, "accent", label="M(t), Exponential(1)")],
         "points": [{"x": 0, "y": 1, "tone": "good", "label": "M(0) = 1"}],
         "vlines": [{"x": 1, "tone": "crit", "label": "t = 1: M undefined"}],
         "note": "**The MGF of an Exponential(1) variable**, M(t) = E[e^(tX)] = 1/(1 − t). It exists only for t < 1: beyond that, e^(tX) grows faster than the density e^(−x) decays, and the expectation is infinite. M(0) = E[e⁰] = 1 for every distribution."},
        {"label": "slope at 0 = mean", "series": [S(M, "accent", label="M(t)"), S(tang, "good", label="tangent, slope 1")],
         "points": [{"x": 0, "y": 1, "tone": "good"}],
         "vars": "M′(0) = 1/(1 − 0)² = 1 = E[X]",
         "note": "**The slope at t = 0 is the mean.** Differentiating inside the expectation, M′(t) = E[X e^(tX)], so M′(0) = E[X]. Here M′(0) = 1, the mean of an Exponential(1)."},
        {"label": "curvature at 0 = E[X²]", "series": [S(M, "accent", label="M(t)"), S(quad, "violet", dash=True, label="1 + t + t²")],
         "points": [{"x": 0, "y": 1, "tone": "good"}],
         "vars": "M″(0) = 2/(1 − 0)³ = 2 = E[X²]   ⇒   Var(X) = 2 − 1² = 1",
         "note": "**The second derivative at 0 is E[X²]**, so the parabola 1 + E[X]t + E[X²]t²/2 = 1 + t + t² hugs M near 0. Var(X) = E[X²] − (E[X])² = 2 − 1 = 1. In general the k-th derivative at 0 is the k-th moment, which is where the name comes from."},
    ]
    return PLOT("Reading moments off a moment generating function", "Step through the MGF of an Exponential(1) variable: where it exists, its slope at 0, and its curvature at 0.",
                fr, xlim=[-1.5, 0.8], ylim=[0, 5], xlabel="t", ylabel="M(t)", hint="Three steps")


def clt_plot():
    p = 0.2
    target = curve(lambda t: t * t / 2, -3, 3, 60)
    fr = []
    for n in (1, 5, 30, 300):
        mu, sd = n * p, math.sqrt(n * p * (1 - p))
        K = lambda t: n * math.log(1 - p + p * math.exp(t / sd)) - t * mu / sd
        pts = curve(K, -3, 3, 60)
        k3 = (1 - 2 * p) / math.sqrt(n * p * (1 - p))
        fr.append({"label": f"n = {n}", "series": [S(target, "muted", dash=True, label="t²/2, the normal"), S(pts, "accent", label=f"K(t), n = {n}")],
                   "vars": f"skewness of the sum = {k3:.3f}",
                   "note": {1: "**One Bernoulli(0.2), standardised.** Its log-MGF (the cumulant generating function K) is lopsided: it is far from the normal's t²/2, which is the log of the normal MGF e^(t²/2). The skewness is 1.5.",
                            5: "**A sum of 5, standardised.** By the product rule for MGFs, the MGF of the sum is the fifth power of one MGF, so K is 5 times one K, rescaled. The asymmetry is already smaller.",
                            30: "**A sum of 30.** K(t) is close to t²/2 over the whole window. The skewness has fallen to 0.27, like 1/√n.",
                            300: "**A sum of 300: indistinguishable from t²/2.** The MGF of the standardised sum converges to e^(t²/2), the MGF of N(0, 1), and since MGFs determine distributions, the distribution converges too. That is the central limit theorem (lesson 5.1), proved by MGFs."}[n]})
    return PLOT("The central limit theorem, seen through MGFs", "The log-MGF of a standardised sum of n Bernoulli(0.2) variables against t²/2, the log-MGF of the standard normal.",
                fr, xlim=[-3, 3], ylim=[-0.5, 5], xlabel="t", ylabel="log M(t)", hint="Four steps")


blocks = [
    H2("01", "moments", "Moments, from mean to kurtosis"),
    P("The **k-th moment** of a random variable is E[Xᵏ]. The first is the mean. Centring first gives the **central moments** E[(X − μ)ᵏ]: the second is the variance, and the third and fourth, divided by σ³ and σ⁴, are the skewness and the kurtosis (lesson 4.4). Moments summarise a distribution's location, spread, asymmetry and tail weight."),
    MATH(r"\mu_k' = E[X^k] \qquad \mu_k = E[(X-\mu)^k] \qquad \operatorname{Var}(X) = E[X^2] - (E[X])^2 \qquad \text{skew} = \frac{\mu_3}{\sigma^3} \qquad \text{kurt} = \frac{\mu_4}{\sigma^4}"),
    P("Computing each moment by a separate sum or integral is laborious. The **moment generating function** packages all of them into one function, from which any moment can be extracted by differentiation."),
    H2("02", "mgf", "The moment generating function"),
    MATH(r"M_X(t) = E\left[e^{tX}\right] = \sum_{k=0}^{\infty} E[X^k]\,\frac{t^k}{k!} \qquad\Longrightarrow\qquad M_X^{(k)}(0) = E[X^k]"),
    P("The second form comes from the Taylor series eᵗˣ = Σ (tX)ᵏ/k! (lesson 0.5), with the expectation taken term by term. Each moment is a coefficient of the series, so differentiating k times and setting t = 0 picks out E[Xᵏ]. The MGF exists when E[e^(tX)] is finite for all t in some interval around 0."),
    mgf_plot(),
    TABLE(["Distribution", "MGF M(t)", "Where it exists"],
          [["Bernoulli(p)", "1 − p + p eᵗ", "all t"], ["Binomial(n, p)", "(1 − p + p eᵗ)ⁿ", "all t"],
           ["Poisson(λ)", "exp(λ(eᵗ − 1))", "all t"], ["Exponential(λ)", "λ / (λ − t)", "t < λ"],
           ["Gamma(k, θ)", "(1 − θt)⁻ᵏ", "t < 1/θ"], ["Normal(μ, σ²)", "exp(μt + σ²t²/2)", "all t"],
           ["χ²(k)", "(1 − 2t)^(−k/2)", "t < ½"]],
          caption="Each entry is one sum or integral, done once. The patterns, such as the binomial being a power of the Bernoulli, are the point of the next section."),
    code("Every moment of three distributions, by differentiating their MGFs", """
        import sympy as sp

        t = sp.symbols("t")
        lam, mu, s, p = sp.symbols("lambda mu sigma p", positive=True)
        mgfs = {"Poisson(lambda)": sp.exp(lam * (sp.exp(t) - 1)),
                "Normal(mu, sigma^2)": sp.exp(mu * t + s**2 * t**2 / 2),
                "Bernoulli(p)": 1 - p + p * sp.exp(t)}
        for name, M in mgfs.items():
            m1 = sp.diff(M, t).subs(t, 0)
            m2 = sp.diff(M, t, 2).subs(t, 0)
            m3 = sp.diff(M, t, 3).subs(t, 0)
            var = sp.simplify(m2 - m1**2)
            mu3 = sp.simplify(m3 - 3 * m1 * m2 + 2 * m1**3)      # third central moment
            print(f"{name:<20} mean {sp.simplify(m1)}   variance {sp.factor(var)}   third central {sp.factor(mu3)}")
    """),
    P("The third central moment confirms what the shapes suggest: zero for the normal, which is symmetric; λ for the Poisson, so its skewness λ/λ^(3/2) = 1/√λ shrinks as λ grows; and p(1 − p)(1 − 2p) for the Bernoulli, which is zero only at p = ½."),
    H2("03", "sums", "Why MGFs are worth having: sums of independent variables"),
    P("The density of a sum of independent variables is a **convolution**, an integral that is often hard to compute. The MGF of a sum is just a product, because independence lets the expectation split:"),
    MATH(r"M_{X+Y}(t) = E\left[e^{tX}e^{tY}\right] = E\left[e^{tX}\right]E\left[e^{tY}\right] = M_X(t)\,M_Y(t) \qquad \text{for independent } X, Y"),
    P("Combined with the **uniqueness theorem**, which says that two distributions whose MGFs agree on an interval around 0 are the same distribution, this gives one-line proofs of facts that are otherwise tedious:"),
    DL(("Binomial is a sum of Bernoullis", "n independent Bernoulli(p) MGFs multiply to (1 − p + peᵗ)ⁿ, the binomial MGF."),
       ("Poissons add", "exp(λ₁(eᵗ − 1)) · exp(λ₂(eᵗ − 1)) = exp((λ₁ + λ₂)(eᵗ − 1)), so Poisson(λ₁) + Poisson(λ₂) = Poisson(λ₁ + λ₂)."),
       ("Normals add", "exp(μ₁t + σ₁²t²/2) · exp(μ₂t + σ₂²t²/2) is a normal MGF with mean μ₁ + μ₂ and variance σ₁² + σ₂²."),
       ("Gammas with a shared scale add", "(1 − θt)⁻ᵃ(1 − θt)⁻ᵇ = (1 − θt)^(−(a + b)), so a sum of k exponentials is Gamma(k, θ), and χ²s add their degrees of freedom.")),
    code("The product rule, checked by simulation", """
        import numpy as np
        from scipy import stats

        rng = np.random.default_rng(3)
        x = rng.poisson(2.0, 1_000_000)
        y = rng.poisson(3.5, 1_000_000)
        for t in (0.1, 0.3):
            lhs = np.mean(np.exp(t * (x + y)))
            rhs = np.mean(np.exp(t * x)) * np.mean(np.exp(t * y))
            exact = np.exp(5.5 * (np.exp(t) - 1))
            print(f"t = {t}: E[e^t(X+Y)] = {lhs:.4f}   product of MGFs = {rhs:.4f}   Poisson(5.5) MGF = {exact:.4f}")

        s = x + y
        k = np.arange(0, 12)
        emp = np.array([np.mean(s == j) for j in k])
        print("max |empirical pmf of X + Y - Poisson(5.5) pmf| =", round(float(np.abs(emp - stats.poisson(5.5).pmf(k)).max()), 4))
    """),
    H2("04", "clt", "Cumulants, and the central limit theorem"),
    P("The log of the MGF, K(t) = log M(t), is the **cumulant generating function**. Its derivatives at 0 are the cumulants: K′(0) is the mean, K″(0) the variance, and K‴(0) the third central moment. Cumulants are the natural coordinates for sums, because the product rule for MGFs becomes a **sum** rule: the cumulants of independent variables add."),
    P("That gives a short argument for the central limit theorem. Standardise a sum of n independent copies: the mean and variance cumulants become 0 and 1, while the third cumulant shrinks like 1/√n and the higher ones even faster. In the limit only the variance term survives, K(t) → t²/2, which is the cumulant generating function of N(0, 1)."),
    clt_plot(),
    CALLOUT("trap", "Not every distribution has an MGF",
            "The MGF needs E[e^(tX)] to be finite near 0, and heavy-tailed distributions fail that. The log-normal has all its moments but no MGF, because e^(tx) beats its tail for any t > 0. Student's t has only some moments, and the Cauchy has none. For those, the **characteristic function** φ(t) = E[e^(itX)] always exists, because |e^(itX)| = 1, and it plays the same role: it determines the distribution and turns sums into products. The Cauchy's is e^(−|t|), which is not differentiable at 0, the signature of a missing mean."),
    code("An MGF that does not exist, estimated anyway", """
        import numpy as np

        rng = np.random.default_rng(5)
        t = 0.5
        print("estimates of E[exp(0.5 X)] from 5 independent samples of 10^6 draws")
        for name, draw, exact in [("Exponential(1), exists:", lambda: rng.exponential(1.0, 1_000_000), 1 / (1 - t)),
                                  ("Log-normal(0, 1), does not:", lambda: rng.lognormal(0, 1, 1_000_000), float("inf"))]:
            est = [float(np.mean(np.exp(t * draw()))) for _ in range(5)]
            print(f"{name:<28} {[f'{e:.4g}' for e in est]}   exact {exact}")
    """),
    P("The exponential's estimates agree with each other and with the exact value 2. The log-normal's disagree wildly from sample to sample, because each estimate is dominated by its single largest draw: a Monte Carlo estimate of an infinite quantity. The same warning sign, wildly unstable estimates that grow with sample size, appeared for divergent series and integrals in lessons 0.5 and 2.8."),
    CALLOUT("insight", "MGFs are for proofs; simulations are for checks",
            "In practice you rarely compute an MGF to get a number: SciPy will give you any moment directly with `dist.moment(k)` or `dist.stats(moments='mvsk')`. MGFs earn their place when you need to know the **distribution** of a sum or a limit, such as whether a total of Poisson counts is still Poisson, or why a standardised sum becomes normal. The derivation tells you what is true; the simulation confirms you derived it correctly."),
    EX("Poisson moments and sums, from the MGF", "core", 20,
       ["Use M(t) = exp(λ(eᵗ − 1)) to derive the Poisson mean and variance, and prove that independent Poissons add. Then check both numerically."],
       ["Differentiate M twice and evaluate at 0 to get E[X] and E[X²], then Var(X)",
        "Repeat with the cumulant generating function K(t) = λ(eᵗ − 1) and explain why every cumulant equals λ",
        "Prove Poisson(λ₁) + Poisson(λ₂) ~ Poisson(λ₁ + λ₂) for independent variables",
        "Check the mean, variance and third central moment of a simulated Poisson(4) against your answers"],
       "Every derivative of eᵗ is eᵗ, so every derivative of K at 0 is λ.",
       solution("poisson_mgf.py", """
           import numpy as np
           import sympy as sp

           t, lam = sp.symbols("t lambda", positive=True)
           M = sp.exp(lam * (sp.exp(t) - 1))
           EX = sp.diff(M, t).subs(t, 0)
           EX2 = sp.simplify(sp.diff(M, t, 2).subs(t, 0))
           print("E[X] =", EX, "  E[X^2] =", sp.expand(EX2), "  Var =", sp.simplify(EX2 - EX**2))
           K = sp.log(M)
           print("cumulants 1-4:", [sp.simplify(sp.diff(K, t, k).subs(t, 0)) for k in range(1, 5)])

           rng = np.random.default_rng(8)
           x = rng.poisson(4.0, 2_000_000)
           c3 = np.mean((x - x.mean()) ** 3)
           print(f"simulated Poisson(4): mean {x.mean():.4f}  variance {x.var():.4f}  third central moment {c3:.4f}")
       """, [P("**Moments.** M′(t) = λeᵗ M(t), so E[X] = M′(0) = λ. M″(t) = λeᵗM(t) + (λeᵗ)²M(t), so E[X²] = λ + λ². Then Var(X) = λ + λ² − λ² = **λ**: the mean equals the variance, the property lesson 3.4 uses to diagnose overdispersion."),
             P("**Cumulants.** K(t) = λ(eᵗ − 1) and every derivative of eᵗ is eᵗ, so every cumulant is λ. In particular the third central moment is λ, matching the simulation's value close to 4."),
             P("**Sums.** For independent X and Y, M_{X+Y}(t) = exp(λ₁(eᵗ − 1)) exp(λ₂(eᵗ − 1)) = exp((λ₁ + λ₂)(eᵗ − 1)). That is the Poisson(λ₁ + λ₂) MGF, and by uniqueness X + Y has that distribution. Counts from independent sources, such as errors from two independent services, can be pooled into one Poisson.")])),
    CALLOUT("scenario", "Incident: a capacity plan that assumed the normal too early",
            "**Symptom.** A team sized a queue for the total number of large orders per minute, using a normal approximation with mean 3.2 and the matching standard deviation. The queue overflowed several times a week, about six times as often as the plan allowed: the count exceeded 8 in 0.57% of minutes, against the 0.1% the plan assumed.",
            "**Mechanism.** The count was Poisson with λ = 3.2, a sum of many small independent probabilities, so the CLT does apply, but slowly: the skewness is 1/√3.2 = 0.56, far from 0. The normal's right tail is much thinner than the Poisson's at this λ, so the planned 99.9th percentile was too low. The cumulants make this visible at once: the third cumulant equals λ, not 0.",
            "**Fix.** The team computed the percentile from the Poisson directly with `stats.poisson(3.2).ppf(0.999)`, which gave 10 orders against the normal's 8.7, and resized the queue. Their review checklist now asks for the skewness before any normal approximation to a count."),
]

L = lesson(
    "3.11",
    lede="Moments summarise a distribution, and the moment generating function holds all of them in one function. **This lesson derives the MGF from the series for eˣ, uses it to read off moments by differentiation, and shows its real power: the MGF of a sum of independent variables is a product, which proves in one line that Poissons add, that the binomial is a sum of Bernoullis, and that standardised sums become normal.** It also shows where MGFs fail, and what replaces them.",
    objectives=["Define raw and central moments, and connect them to mean, variance, skewness and kurtosis",
                "Derive an MGF from its definition and extract moments by differentiating at 0",
                "Use the product rule for MGFs and the uniqueness theorem to find the distribution of a sum",
                "Use cumulants to explain why standardised sums approach the normal",
                "Recognise distributions without an MGF, and use the characteristic function instead"],
    prerequisites=["3.3", "0.5", "2.8"],
    blocks=blocks,
    takeaways=["The k-th moment is E[Xᵏ]; central moments give variance, and scaled, skewness and kurtosis.",
               "**M(t) = E[e^(tX)]**; its Taylor coefficients are the moments, so **M⁽ᵏ⁾(0) = E[Xᵏ]**.",
               "An MGF exists only if E[e^(tX)] is finite near 0; the exponential's MGF needs t < λ.",
               "For independent X and Y, **M_{X+Y} = M_X · M_Y**; with uniqueness, that identifies sums.",
               "Binomial = sum of Bernoullis; Poissons add; normals add; gammas with a shared scale add.",
               "The **cumulant generating function** log M(t) gives mean, variance, third central moment; cumulants of independent sums add.",
               "Standardised sums have K(t) → t²/2, the normal's: the CLT, with skewness shrinking like 1/√n.",
               "Log-normal, t and Cauchy lack MGFs; the **characteristic function** E[e^(itX)] always exists.",
               "Unstable Monte Carlo estimates that grow with n are the signature of a moment that does not exist."],
    quiz=[Q("If M(t) = exp(3t + 2t²), what are the mean and variance?",
            ["Mean 3, variance 2", "Mean 3, variance 4", "Mean 2, variance 3", "Mean 3, variance 16"],
            1, "This is the normal MGF exp(μt + σ²t²/2) with μ = 3 and σ²/2 = 2, so σ² = 4. Reading the coefficient of t² as the variance forgets the ½."),
          Q("X ~ Poisson(2) and Y ~ Poisson(5) are independent. What is the distribution of X + Y?",
            ["Poisson(7)", "Poisson(10)", "Binomial(7, ½)", "Not Poisson"],
            0, "The MGFs multiply: exp(2(eᵗ − 1)) · exp(5(eᵗ − 1)) = exp(7(eᵗ − 1)), the Poisson(7) MGF, and an MGF determines its distribution. Rates add; they do not multiply."),
          Q("Why does the log-normal distribution have no MGF, even though all its moments are finite?",
            ["Its density is discontinuous", "Its tail is too heavy for e^(tx)", "Its mean is not defined", "Its support includes negative values"],
            1, "The log-normal tail decays like exp(−(ln x)²/2σ²), slower than e^(−tx) for any t > 0, so E[e^(tX)] is infinite for every positive t. Each moment E[Xᵏ] is still finite, but the MGF needs an interval around 0."),
          Q("What does K″(0) equal, where K(t) = log M(t)?",
            ["The mean E[X]", "The variance", "The moment E[X²]", "The skewness"],
            1, "K′ = M′/M and K″ = M″/M − (M′/M)²; at 0, M(0) = 1, so K″(0) = E[X²] − (E[X])² = Var(X). E[X²] is M″(0), the raw second moment.")],
    interview=[IQ("core", "What is a moment generating function, and what is it useful for?",
                  "A strong answer gives the definition, the derivative property, and the sums application.",
                  "M(t) = E[e^(tX)]. Expanding e^(tX) as a power series shows that the k-th derivative at 0 is the k-th moment E[Xᵏ], so all moments come from one function. Its main use is with sums: for independent variables the MGF of the sum is the product of the MGFs, and since an MGF that exists near 0 determines the distribution, you can identify the distribution of a sum without a convolution. That is how you show Poissons add, that a binomial is a sum of Bernoullis, and it gives the standard proof of the central limit theorem."),
               IQ("core", "Show that a sum of independent normals is normal.",
                  "Interviewers want the MGF product and the uniqueness step.",
                  "The normal MGF is exp(μt + σ²t²/2). For independent X ~ N(μ₁, σ₁²) and Y ~ N(μ₂, σ₂²), M_{X+Y}(t) = M_X(t)M_Y(t) = exp((μ₁ + μ₂)t + (σ₁² + σ₂²)t²/2). That is the MGF of N(μ₁ + μ₂, σ₁² + σ₂²), and because MGFs determine distributions, X + Y has that distribution. Independence is essential: for dependent normals the sum need not be normal at all."),
               IQ("advanced", "Sketch why the central limit theorem holds, using cumulants.",
                  "A strong answer explains how each cumulant scales under standardisation.",
                  "Let Sₙ be a sum of n iid variables with mean μ and variance σ², and Zₙ = (Sₙ − nμ)/(σ√n). Cumulants of independent sums add, so the k-th cumulant of Sₙ is n κₖ, and standardising divides it by (σ√n)ᵏ. That leaves 0 for the mean, 1 for the variance, and n κₖ/(σᵏ n^(k/2)) for k ≥ 3, which goes to 0 as n grows. So the cumulant generating function of Zₙ tends to t²/2, the standard normal's, and the distribution converges. The third cumulant term, shrinking like 1/√n, tells you how slowly: skewed data need larger n.")],
)

emit(L, "courses/maths/lessons/03_probability/3.11.js", "Moments and Moment Generating Functions")
