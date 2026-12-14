"""Lesson 3.10 — The Distribution Family: Beta, Chi-Square, t, F, Weibull."""
import math

from mk import (CALLOUT, DL, EX, H2, IQ, MATH, P, PLOT, Q, S, TABLE, TRACE, UL, code, curve, emit, lesson, solution)

# ------------------------------------------------------------ relationship map
NODES = [("Bern", 50, 50), ("Bin", 170, 50), ("Pois", 290, 50), ("Exp", 410, 50), ("Gam", 530, 50), ("Unif", 640, 50),
         ("Geom", 50, 150), ("NB", 170, 150), ("Weib", 410, 150), ("Beta", 640, 160),
         ("N", 170, 270), ("LogN", 50, 270), ("t", 320, 205), ("χ²", 450, 285), ("F", 610, 300)]
EDGES = [("Bern", "Bin", "Σ of n"), ("Bin", "Pois", "n→∞"), ("Pois", "Exp", "gaps"), ("Exp", "Gam", "Σ of k"),
         ("Bern", "Geom", "wait"), ("Geom", "NB", "Σ of r"), ("Exp", "Weib", "X^(1/k)"),
         ("Gam", "χ²", "k/2, θ=2"), ("Gam", "Beta", "X/(X+Y)"), ("Unif", "Beta", "(1,1)"),
         ("N", "LogN", "eˣ"), ("N", "χ²", "Σ Z²"), ("N", "t", "Z/√(V/k)"), ("χ²", "t", ""), ("χ²", "F", "ratio")]


def map_trace():
    allids = [n for n, _, _ in NODES]

    def frame(label, nodes, edges, note):
        nt = {n: "dim" for n in allids}
        nt.update({n: "accent" for n in nodes})
        et = {f"{a}-{b}": "dim" for a, b, _ in EDGES}
        et.update({e: "accent" for e in edges})
        return {"nodes": nt, "edges": et, "note": note, "vars": label}

    fr = [
        {"nodes": {}, "edges": {}, "vars": "the whole family",
         "note": "**Fifteen distributions, one family tree.** Each arrow is a construction: summing, taking a limit, transforming or dividing. Knowing the arrows means you can derive a distribution's mean, its shape and when to use it, instead of memorising fifteen unrelated formulas."},
        frame("counting successes", ["Bern", "Bin", "Pois", "Geom", "NB"], ["Bern-Bin", "Bin-Pois", "Bern-Geom", "Geom-NB"],
              "**Discrete: everything starts from one Bernoulli trial** (lesson 3.4). Add n of them and you get a binomial count. Let n grow with np = λ fixed and you get the Poisson. Count trials until the first success for the geometric, and add r geometrics for the negative binomial."),
        frame("waiting times", ["Pois", "Exp", "Gam", "Weib"], ["Pois-Exp", "Exp-Gam", "Exp-Weib"],
              "**Continuous waiting times come from the Poisson process.** The gaps between Poisson events are exponential; the wait for the k-th event is a sum of k exponentials, a gamma. Raising an exponential to the power 1/k gives the Weibull, whose hazard can rise or fall with time."),
        frame("sampling distributions", ["N", "χ²", "t", "F"], ["N-χ²", "N-t", "χ²-t", "χ²-F"],
              "**The normal family that inference runs on.** Sum k squared standard normals: χ²(k), the distribution of a sample variance. Divide a standard normal by the square root of an independent χ²/k: Student's t, used whenever σ is estimated. Divide two independent χ²s, each over its df: F, used to compare variances and in ANOVA. Also t(k)² is F(1, k)."),
        frame("proportions", ["Gam", "χ²", "Unif", "Beta"], ["Gam-χ²", "Gam-Beta", "Unif-Beta"],
              "**Gamma ties the two halves together.** χ²(k) is a gamma with shape k/2 and scale 2. Take two independent gammas X and Y with the same scale; X/(X + Y) is a beta, a distribution on (0, 1) for proportions and probabilities. Beta(1, 1) is the uniform."),
        frame("multiplicative", ["N", "LogN"], ["N-LogN"],
              "**The log-normal is a transformed normal**: if log Y is normal, Y is log-normal (lesson 2.9 derived its density with the Jacobian). Use it for quantities built from many multiplicative effects: incomes, latencies, file sizes (lesson 3.5)."),
    ]
    return TRACE("graph", "How the distributions are built from each other",
                 "Step through the family tree one branch at a time. An arrow from A to B means B is constructed from A, by the operation on its label.",
                 fr, directed=True, width=680, height=330, radius=21,
                 nodes=[{"id": n, "x": x, "y": y} for n, x, y in NODES],
                 edges=[[a, b, lab] for a, b, lab in EDGES])


# ------------------------------------------------------------ shapes
def beta_pdf(x, a, b):
    return math.exp((a - 1) * math.log(x) + (b - 1) * math.log(1 - x) + math.lgamma(a + b) - math.lgamma(a) - math.lgamma(b))


def beta_plot():
    fr = []
    cases = [((1, 1), "**Beta(1, 1) is the uniform.** Every proportion between 0 and 1 is equally likely: a prior that says nothing except that the value is a proportion."),
             ((2, 5), "**Beta(2, 5): mean 2/7 = 0.286.** Think of a and b as pseudo-counts of successes and failures. Two successes and five failures put most belief on small proportions."),
             ((20, 50), "**Beta(20, 50): the same mean 0.286, far narrower.** Ten times the pseudo-counts give the same centre with much more certainty. The variance ab/((a + b)²(a + b + 1)) falls roughly like 1/(a + b)."),
             ((0.5, 0.5), "**Beta(½, ½): U-shaped.** Parameters below 1 push mass to the ends, for a proportion that is probably near 0 or near 1. It is the Jeffreys prior for a Bernoulli probability.")]
    for (a, b), note in cases:
        pts = curve(lambda x: beta_pdf(x, a, b), 0.004, 0.996, 120)
        mean = a / (a + b)
        fr.append({"label": f"Beta({a:g}, {b:g})", "series": [S(pts, "accent", fill=True, label=f"Beta({a:g}, {b:g})")],
                   "vlines": [{"x": round(mean, 4), "tone": "good", "label": f"mean {mean:.3f}"}], "note": note})
    return PLOT("The beta distribution's shapes", "The beta lives on (0, 1), which makes it the natural model for a proportion or a probability. Step through four parameter settings.",
                fr, xlim=[0, 1], ylim=[0, 8], xlabel="x", ylabel="density", hint="Four steps")


def t_plot():
    phi = lambda x: math.exp(-x * x / 2) / math.sqrt(2 * math.pi)
    tpdf = lambda x, k: math.exp(math.lgamma((k + 1) / 2) - math.lgamma(k / 2)) / math.sqrt(k * math.pi) * (1 + x * x / k) ** (-(k + 1) / 2)
    N = curve(phi, -5, 5, 100)
    fr = []
    for k, note in ((1, "**t with 1 degree of freedom is the Cauchy distribution.** With one observation's worth of information about σ, the tails are so heavy that the mean does not exist."),
                    (3, "**t(3): still visibly heavier tails.** P(|T| > 3) is 0.058 for t(3) against 0.0027 for the normal, more than twenty times as large. A small sample has an uncertain σ, and the t accounts for it."),
                    (30, "**t(30) is almost the normal.** The 97.5% quantile is 2.04 against 1.96. With 30 degrees of freedom the estimated σ is close enough to the true one that the correction barely matters.")):
        T = curve(lambda x, k=k: tpdf(x, k), -5, 5, 100)
        q = {1: 12.71, 3: 3.18, 30: 2.04}[k]
        fr.append({"label": f"t({k})", "series": [S(N, "muted", dash=True, label="N(0, 1)"), S(T, "accent", fill=True, label=f"t({k})")],
                   "vars": f"97.5% quantile: t({k}) {q}   normal 1.96", "note": note})
    return PLOT("Student's t approaching the normal", "The t density for 1, 3 and 30 degrees of freedom against the standard normal (dashed).",
                fr, xlim=[-5, 5], ylim=[0, 0.42], xlabel="x", ylabel="density", hint="Three steps")


blocks = [
    H2("01", "map", "One family, not fifteen formulas"),
    P("Lessons 3.4 and 3.5 introduced the distributions you meet daily. This lesson completes the set with the ones statistical inference depends on, the chi-square, t and F, and two that model proportions and lifetimes, the beta and the Weibull. More importantly it shows how they **connect**: almost every named distribution is built from a simpler one by summing, dividing, transforming or taking a limit."),
    map_trace(),
    H2("02", "beta", "Beta: a distribution for proportions"),
    P("A conversion rate, a click-through rate or a probability is a number in (0, 1), and the **beta distribution** is the standard model for uncertainty about one. Its two shape parameters a, b > 0 act like counts of successes and failures:"),
    MATH(r"f(x) = \frac{x^{a-1}(1-x)^{b-1}}{B(a,b)}, \quad 0<x<1 \qquad E[X] = \frac{a}{a+b} \qquad \operatorname{Var}(X) = \frac{ab}{(a+b)^2(a+b+1)}"),
    P("B(a, b) is the beta function, the constant that makes the area 1. The beta's main use is as the **conjugate prior** for a Bernoulli or binomial probability: start with Beta(a, b), observe k successes in n trials, and the posterior is Beta(a + k, b + n − k), so updating means adding counts (lesson 5.12)."),
    beta_plot(),
    code("A beta prior updated by data", """
        from scipy import stats

        a, b = 2, 8                    # prior: about 20% expected, weakly held
        k, n = 45, 150                 # data: 45 conversions in 150 visits
        post = stats.beta(a + k, b + n - k)
        lo, hi = post.ppf([0.025, 0.975])
        print(f"prior mean {a / (a + b):.3f}   data rate {k / n:.3f}   posterior mean {post.mean():.3f}")
        print(f"95% credible interval: ({lo:.3f}, {hi:.3f})")
        print(f"P(rate > 0.25 | data) = {post.sf(0.25):.3f}")
    """),
    P("The posterior mean 0.294 sits between the prior's 0.2 and the data's 0.3, much closer to the data because 150 observations outweigh the prior's 10 pseudo-counts. The posterior also answers a direct question a frequentist interval cannot: the probability that the true rate exceeds 25% is 0.89."),
    H2("03", "chi2", "Chi-square: the distribution of squared normals"),
    P("If Z₁, …, Zₖ are independent standard normals, then the sum of their squares has a **chi-square distribution with k degrees of freedom**. Lesson 2.9 derived the density for k = 1. The general case is a gamma with shape k/2 and scale 2, so its mean and variance follow from the gamma's:"),
    MATH(r"Q = \sum_{i=1}^{k} Z_i^2 \sim \chi^2(k) \qquad E[Q] = k \qquad \operatorname{Var}(Q) = 2k"),
    P("It matters because a **sample variance is a sum of squared, approximately normal deviations**. For normal data, (n − 1)s²/σ² ~ χ²(n − 1). One degree of freedom is lost because the deviations are taken from x̄ rather than μ, and they must sum to zero (lesson 0.3), so only n − 1 of them are free. The chi-square also gives the null distribution of the goodness-of-fit and independence tests (lesson 5.6), whose statistics are sums of squared standardised differences."),
    H2("04", "t", "Student's t: a normal with an estimated σ"),
    P("A z-statistic (x̄ − μ)/(σ/√n) is standard normal, but in practice σ is unknown and replaced by s. That substitution adds uncertainty, and the resulting ratio has a **t distribution with n − 1 degrees of freedom**. Formally, if Z is standard normal and V ~ χ²(k) is independent of it, then:"),
    MATH(r"T = \frac{Z}{\sqrt{V/k}} \sim t(k) \qquad E[T] = 0 \;(k>1) \qquad \operatorname{Var}(T) = \frac{k}{k-2} \;(k>2)"),
    t_plot(),
    P("The t's heavier tails are exactly the price of estimating σ. With few degrees of freedom, s is often well below σ by chance, which inflates the ratio, so extreme values are more common. As k grows, s converges to σ and t(k) converges to the normal. Lesson 5.5 uses it in every t-test."),
    H2("05", "f", "F: a ratio of variances"),
    P("Divide two independent chi-squares, each by its degrees of freedom, and the ratio has an **F distribution** with (d₁, d₂) degrees of freedom. Since each χ²/d is a variance estimate scaled by its true variance, F is the natural distribution for comparing two variances. It is also the distribution of the ANOVA statistic, which compares the variance between group means with the variance within groups (lesson 5.6)."),
    MATH(r"F = \frac{U/d_1}{V/d_2} \sim F(d_1, d_2) \qquad E[F] = \frac{d_2}{d_2 - 2} \;(d_2 > 2) \qquad t(k)^2 \sim F(1, k)"),
    code("Build chi-square, t, F and beta from their ingredients, then compare with SciPy", """
        import numpy as np
        from scipy import stats

        rng = np.random.default_rng(0)
        n, k, d1, d2 = 400_000, 5, 4, 12
        Z = rng.standard_normal((n, k))
        chi2 = (Z ** 2).sum(axis=1)
        t = rng.standard_normal(n) / np.sqrt(chi2 / k)
        F = (rng.chisquare(d1, n) / d1) / (rng.chisquare(d2, n) / d2)
        g1, g2 = rng.gamma(2.0, 1.0, n), rng.gamma(5.0, 1.0, n)
        beta = g1 / (g1 + g2)

        built = {"chi2(5)": (chi2, stats.chi2(k)), "t(5)": (t, stats.t(k)),
                 "F(4, 12)": (F, stats.f(d1, d2)), "Beta(2, 5)": (beta, stats.beta(2, 5))}
        for name, (x, dist) in built.items():
            ks = stats.kstest(x, dist.cdf).statistic
            print(f"{name:<10} simulated mean {x.mean():.4f} var {x.var():.4f} | "
                  f"theory mean {dist.mean():.4f} var {dist.var():.4f} | KS distance {ks:.4f}")
    """),
    P("Each simulated construction matches SciPy's distribution in mean and variance, and the Kolmogorov–Smirnov distance, the largest gap between the two CDFs (lesson 5.9), is below 0.002 in every case. The constructions are not just mnemonics; they are the definitions."),
    H2("06", "weibull", "Weibull: lifetimes whose risk changes with age"),
    P("The exponential has a constant **hazard**: the chance of failing in the next instant is the same however long the item has survived (lesson 3.5). Real components wear out, and new ones sometimes fail early. The **Weibull** generalises the exponential with a shape k that lets the hazard change with time:"),
    MATH(r"S(x) = P(X > x) = e^{-(x/\lambda)^k} \qquad h(x) = \frac{f(x)}{S(x)} = \frac{k}{\lambda}\left(\frac{x}{\lambda}\right)^{k-1}"),
    DL(("k < 1", "Decreasing hazard: early failures. Items that survive the start are the robust ones, typical of manufacturing defects."),
       ("k = 1", "Constant hazard: the exponential, exactly. Failures are random in time."),
       ("k > 1", "Increasing hazard: wear-out. The longer an item has run, the more likely it is to fail soon. k ≈ 3.6 makes the shape close to a normal.")),
    code("Weibull hazards for three shapes", """
        import numpy as np
        from scipy import stats

        lam = 1000.0                                   # scale, in hours
        ages = np.array([100, 500, 1000, 2000])
        print("age (h):          ", ages)
        for k in (0.5, 1.0, 3.0):
            d = stats.weibull_min(k, scale=lam)
            hazard = d.pdf(ages) / d.sf(ages)
            print(f"k = {k}: hazard per 1000 h {np.round(1000 * hazard, 3)}   mean life {d.mean():.0f} h")
    """),
    H2("07", "table", "The reference table"),
    TABLE(["Distribution", "Support", "Mean", "Variance", "SciPy", "Use it for"],
          [["Discrete uniform{a..b}", "a, …, b", "(a + b)/2", "((b − a + 1)² − 1)/12", "randint(a, b + 1)", "a fair die, a random index"],
           ["Bernoulli(p)", "0, 1", "p", "p(1 − p)", "bernoulli(p)", "one yes/no trial"],
           ["Binomial(n, p)", "0, …, n", "np", "np(1 − p)", "binom(n, p)", "successes in n trials"],
           ["Geometric(p)", "1, 2, …", "1/p", "(1 − p)/p²", "geom(p)", "trials to the first success"],
           ["Neg. binomial(r, p)", "0, 1, … failures", "r(1 − p)/p", "r(1 − p)/p²", "nbinom(r, p)", "overdispersed counts"],
           ["Poisson(λ)", "0, 1, …", "λ", "λ", "poisson(λ)", "events in an interval"],
           ["Uniform(a, b)", "(a, b)", "(a + b)/2", "(b − a)²/12", "uniform(a, b − a)", "no information but bounds"],
           ["Normal(μ, σ²)", "ℝ", "μ", "σ²", "norm(μ, σ)", "sums of many small effects"],
           ["Exponential(λ)", "(0, ∞)", "1/λ", "1/λ²", "expon(scale=1/λ)", "memoryless waiting times"],
           ["Gamma(k, θ)", "(0, ∞)", "kθ", "kθ²", "gamma(k, scale=θ)", "waiting for k events; positive skewed data"],
           ["Beta(a, b)", "(0, 1)", "a/(a + b)", "ab/((a + b)²(a + b + 1))", "beta(a, b)", "proportions, priors on p"],
           ["χ²(k)", "(0, ∞)", "k", "2k", "chi2(k)", "variances, goodness of fit"],
           ["t(k)", "ℝ", "0 (k > 1)", "k/(k − 2) (k > 2)", "t(k)", "means with estimated σ"],
           ["F(d₁, d₂)", "(0, ∞)", "d₂/(d₂ − 2)", "(see SciPy)", "f(d₁, d₂)", "variance ratios, ANOVA"],
           ["Weibull(k, λ)", "(0, ∞)", "λΓ(1 + 1/k)", "λ²[Γ(1 + 2/k) − Γ(1 + 1/k)²]", "weibull_min(k, scale=λ)", "lifetimes with changing hazard"],
           ["Log-normal(μ, σ²)", "(0, ∞)", "e^(μ + σ²/2)", "(e^(σ²) − 1)e^(2μ + σ²)", "lognorm(σ, scale=e^μ)", "multiplicative effects"]],
          caption="SciPy's parameterisations differ from textbook ones in several rows: check scale against rate, and whether a count starts at 0 or 1."),
    CALLOUT("trap", "The same name, a different parameterisation",
            "SciPy's `expon` takes a **scale** 1/λ, not the rate λ; its `nbinom` counts **failures** before the r-th success, not trials; `geom` counts trials starting at 1, but NumPy's and some other libraries' versions differ; `lognorm` takes σ as its shape and e^μ as its scale; `gamma` takes a scale θ where many texts use a rate β = 1/θ. Fitting with the wrong convention gives parameters that look plausible and are wrong by a reciprocal or a shift. Always check one known moment, such as `dist.mean()`, against the formula you expect."),
    code("Checking every mean and variance in the table against SciPy", """
        import math
        from scipy import stats

        lam, k, th, a, b, r, p, s, mu = 0.5, 3.0, 2.0, 2.0, 5.0, 4, 0.3, 0.6, 1.0
        rows = [
            ("expon rate 0.5",   stats.expon(scale=1 / lam),        (1 / lam, 1 / lam ** 2)),
            ("gamma k=3 th=2",   stats.gamma(k, scale=th),          (k * th, k * th ** 2)),
            ("beta(2, 5)",       stats.beta(a, b),                  (a / (a + b), a * b / ((a + b) ** 2 * (a + b + 1)))),
            ("nbinom r=4 p=0.3", stats.nbinom(r, p),                (r * (1 - p) / p, r * (1 - p) / p ** 2)),
            ("geom p=0.3",       stats.geom(p),                     (1 / p, (1 - p) / p ** 2)),
            ("weibull k=3",      stats.weibull_min(k, scale=th),    (th * math.gamma(1 + 1 / k),
                                                                     th ** 2 * (math.gamma(1 + 2 / k) - math.gamma(1 + 1 / k) ** 2))),
            ("lognorm s=0.6",    stats.lognorm(s, scale=math.exp(mu)), (math.exp(mu + s * s / 2),
                                                                     (math.exp(s * s) - 1) * math.exp(2 * mu + s * s))),
        ]
        for name, d, (m, v) in rows:
            ok = math.isclose(d.mean(), m) and math.isclose(d.var(), v)
            print(f"{name:<17} mean {d.mean():8.4f}  var {d.var():8.4f}  matches formula: {ok}")
    """),
    CALLOUT("insight", "Choose a distribution from the process, then check the data",
            "Ask what generated the numbers before looking at a histogram. Counts in an interval suggest Poisson, and negative binomial if the variance exceeds the mean. Proportions suggest beta; lifetimes suggest Weibull or gamma; products of many factors suggest log-normal. Then check the choice against the data with a Q–Q plot or a goodness-of-fit test. A distribution chosen this way extrapolates sensibly into the tail; one chosen only for its fit to the middle of a histogram often does not."),
    EX("Which distribution, and is it right?", "core", 25,
       ["Match each scenario to a distribution and justify the choice from the process. Then fit the last one and test the choice."],
       ["(a) The number of support tickets opened per hour",
        "(b) The fraction of a page that users scroll before leaving",
        "(c) The test statistic Σ(Oᵢ − Eᵢ)²/Eᵢ across 6 categories under the null",
        "(d) The number of sales calls until the third sale",
        "(e) Hours until a hard drive fails, where older drives fail more often",
        "Fit a Weibull to simulated drive lifetimes with shape 2.2 and scale 30,000 h, report k̂, and say what it implies about the hazard"],
       "For (e), fit with `stats.weibull_min.fit(data, floc=0)` so that SciPy does not also fit a shift.",
       solution("which_distribution.py", """
           import numpy as np
           from scipy import stats

           rng = np.random.default_rng(11)
           life = stats.weibull_min(2.2, scale=30_000).rvs(size=800, random_state=rng)
           k_hat, loc, scale_hat = stats.weibull_min.fit(life, floc=0)
           print(f"fitted shape k = {k_hat:.3f}, scale = {scale_hat:,.0f} h")

           exp_ll = stats.expon(scale=life.mean()).logpdf(life).sum()
           wei_ll = stats.weibull_min(k_hat, scale=scale_hat).logpdf(life).sum()
           print(f"log-likelihood: exponential {exp_ll:.1f}   Weibull {wei_ll:.1f}")
           print(f"KS p-value for the fitted Weibull: {stats.kstest(life, 'weibull_min', args=(k_hat, 0, scale_hat)).pvalue:.3f}")
       """, [P("**(a) Poisson**, events in a fixed interval at a roughly constant rate; switch to negative binomial if the variance across hours is well above the mean. **(b) Beta**, a proportion on (0, 1). **(c) χ²(5)**: six squared standardised differences with one constraint, because the counts must sum to the total. **(d) Negative binomial**, the number of trials until the r-th success with r = 3 (in SciPy, `nbinom` counts the failures, so add 3). **(e) Weibull with k > 1**, because the hazard increases with age."),
             P("**The fit.** k̂ is close to the true 2.2, well above 1, so the hazard rises with age: a drive that has run 20,000 hours is more likely to fail in the next week than a new one. The Weibull's log-likelihood is far higher than the exponential's, and the KS test finds no evidence against it."),
             P("Note that the KS p-value is optimistic when the parameters were estimated from the same data; a parametric bootstrap gives a calibrated version (lesson 5.11). The likelihood comparison is the more informative check here.")])),
    CALLOUT("scenario", "Incident: a replacement schedule built on the wrong hazard",
            "**Symptom.** A fleet operator replaced pumps on a fixed 2-year schedule. Unplanned failures fell by far less than the reliability model had predicted, and many pumps removed on schedule were found to be in good condition.",
            "**Mechanism.** The model was an exponential fit to time-to-failure. An exponential has a constant hazard, so under it a scheduled replacement cannot help at all, yet the team had used the fitted mean to set the interval anyway. A Weibull fit gave k̂ = 0.7: a decreasing hazard dominated by early failures after installation. Replacing a working pump with a new one actually **raised** the near-term failure risk.",
            "**Fix.** The operator dropped age-based replacement, added a burn-in test for new pumps to catch the early failures, and moved to condition monitoring. Unplanned failures fell 40% in the following year. The model review now reports the fitted Weibull shape and its confidence interval before any schedule is set."),
]

L = lesson(
    "3.10",
    lede="Most named distributions are not independent inventions: they are built from each other by summing, dividing, transforming and taking limits. **This lesson completes the family with the beta, chi-square, t, F and Weibull, shows the construction behind each one, and checks every construction by simulation against SciPy.** It ends with a single reference table of supports, moments and SciPy parameterisations, the last of which causes more fitting errors than the mathematics does.",
    objectives=["Trace how the main distributions are constructed from the Bernoulli, the normal and the exponential",
                "Use the beta distribution for a proportion, including its conjugate update",
                "Explain where the chi-square, t and F distributions come from, and what each is used for in inference",
                "Use the Weibull distribution and interpret its shape as a changing hazard",
                "Look up a distribution's moments and SciPy parameterisation, and avoid convention errors"],
    prerequisites=["3.4", "3.5", "2.9"],
    blocks=blocks,
    takeaways=["Distributions form **one family**: sums (binomial, gamma, χ²), limits (Poisson), transforms (log-normal, Weibull), ratios (t, F, beta).",
               "**Beta(a, b)** models a proportion; a and b act like counts. Beta prior + binomial data → Beta(a + k, b + n − k).",
               "**χ²(k)** is a sum of k squared standard normals: mean k, variance 2k. (n − 1)s²/σ² ~ χ²(n − 1).",
               "**t(k)** = Z/√(χ²/k): the normal with heavier tails for an estimated σ; it approaches the normal as k grows.",
               "**F(d₁, d₂)** is a ratio of scaled χ²s: variance comparisons and ANOVA. t(k)² ~ F(1, k).",
               "**Weibull** shape k: k < 1 early failures, k = 1 exponential, k > 1 wear-out.",
               "χ²(k) is Gamma(k/2, scale 2); Beta(1, 1) is the uniform; t(1) is the Cauchy.",
               "SciPy uses **scale not rate**, counts **failures** in nbinom, and σ as lognorm's shape. Check a known moment.",
               "Pick a distribution from the **process that generated the data**, then test it against the data."],
    quiz=[Q("If Z₁, Z₂, Z₃ are independent standard normals, what is the distribution of Z₁² + Z₂² + Z₃², and its mean?",
            ["χ²(3), with mean 3", "N(0, 3), with mean 0", "χ²(3), with mean 6", "t(3), with mean 0"],
            0, "A sum of k independent squared standard normals is χ²(k), with mean k = 3 and variance 2k = 6. It cannot be normal because it is never negative."),
          Q("A beta prior Beta(3, 7) is updated with 12 successes in 40 trials. What is the posterior?",
            ["Beta(12, 28)", "Beta(15, 35)", "Beta(15, 47)", "Beta(3.3, 7.7)"],
            1, "Add successes to a and failures to b: Beta(3 + 12, 7 + 28) = Beta(15, 35), with mean 0.30. Beta(15, 47) adds the trials rather than the failures to b."),
          Q("Why does a t-test use the t distribution rather than the normal?",
            ["The data are not normal", "σ is estimated by s", "The sample is always small", "The mean is unknown"],
            1, "Replacing σ by its estimate s adds uncertainty, and the ratio (x̄ − μ)/(s/√n) follows t(n − 1) for normal data. The unknown mean is what is being tested, not the reason for the t."),
          Q("A fitted Weibull has shape k = 2.5. What does that say about the failure risk?",
            ["It is constant over time", "It rises with age", "It falls with age", "It depends only on scale"],
            1, "The hazard h(x) ∝ x^(k − 1) = x^1.5 increases with age: wear-out. k = 1 would be constant (the exponential), and k < 1 decreasing.")],
    interview=[IQ("core", "Where does the t distribution come from, and why does it have heavier tails than the normal?",
                  "A strong answer gives the construction and the intuition about estimating σ.",
                  "If Z is standard normal and V ~ χ²(k) is independent of it, Z/√(V/k) has a t distribution with k degrees of freedom. In a one-sample test, Z is the standardised mean using the true σ and V/k is s²/σ², so the ratio is (x̄ − μ)/(s/√n). The tails are heavier because s is itself random: when it comes out small by chance, the statistic is inflated. With more data s is more reliable, so as k grows the t converges to the normal; by about 30 degrees of freedom the quantiles differ by about 4%."),
               IQ("core", "You are modelling the click-through rate of an ad. Which distribution would you use for your uncertainty about it, and why?",
                  "Interviewers look for the beta, its support, and the conjugate update.",
                  "A beta, because the rate is a proportion in (0, 1) and the beta's two parameters act as prior counts of clicks and non-clicks. With a Beta(a, b) prior and k clicks in n impressions, the posterior is Beta(a + k, b + n − k), so updating is just adding counts. I would pick a weak prior, for example centred on the historical CTR with a + b around 10–50 so that the data dominate quickly, and report a credible interval and P(CTR > target) from the posterior."),
               IQ("advanced", "Your team fitted an exponential to time-to-failure data. What would you check, and what might you switch to?",
                  "A strong answer names the constant-hazard assumption and a way to test it.",
                  "The exponential assumes a constant hazard, so the first check is whether failure risk changes with age. I would fit a Weibull, whose shape k = 1 recovers the exponential, and look at k̂ with a confidence interval, or compare log-likelihoods with a likelihood-ratio test. k̂ > 1 means wear-out and supports age-based replacement; k̂ < 1 means early failures, where replacement makes things worse. I would also check for censoring, since units still running are not failures and must enter the likelihood through the survival function.")],
)

emit(L, "courses/maths/lessons/03_probability/3.10.js", "The Distribution Family: Beta, Chi-Square, t, F, Weibull")
