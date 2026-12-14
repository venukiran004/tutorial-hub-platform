"""Lesson 0.5 — Sequences, Limits and Series."""
import math

from mk import (CALLOUT, DL, EX, H2, IQ, MATH, P, PLOT, Q, S, TABLE, UL, code, curve, emit, lesson, solution)

GAMMA = 0.5772156649


def partial_sums_plot():
    N = 40
    geo, inv2, harm = [], [], []
    g = s2 = h = 0.0
    for n in range(1, N + 1):
        g += 0.5 ** n; s2 += 1 / n ** 2; h += 1 / n
        geo.append([n, round(g, 5)]); inv2.append([n, round(s2, 5)]); harm.append([n, round(h, 5)])
    lnfit = curve(lambda x: math.log(x) + GAMMA, 1, N, 60)
    fr = [
        {"label": "Σ (½)ᵏ", "series": [S(geo, "accent", label="Σ (½)ᵏ")],
         "hlines": [{"y": 1, "tone": "accent", "label": "limit 1"}],
         "vars": f"S₁₀ = {geo[9][1]:.5f}   S₄₀ = {geo[-1][1]:.5f}",
         "note": "**A geometric series converges.** Each partial sum Sₙ = ½ + ¼ + … + (½)ⁿ closes half the remaining gap to 1, so Sₙ = 1 − (½)ⁿ. By n = 10 it is within 0.001 of the limit."},
        {"label": "Σ 1/k²", "series": [S(geo, "muted", label="Σ (½)ᵏ"), S(inv2, "good", label="Σ 1/k²")],
         "hlines": [{"y": math.pi ** 2 / 6, "tone": "good", "label": "π²/6 = 1.645"}],
         "vars": f"S₁₀ = {inv2[9][1]:.4f}   S₄₀ = {inv2[-1][1]:.4f}",
         "note": "**Σ 1/k² also converges, but slowly.** Its limit is π²/6 ≈ 1.6449. After 40 terms the partial sum is still 0.024 short, because the tail beyond n is about 1/n: terms that shrink like 1/k² converge, but not quickly."},
        {"label": "Σ 1/k", "series": [S(geo, "muted", label="Σ (½)ᵏ"), S(inv2, "muted", label="Σ 1/k²"), S(harm, "crit", label="Σ 1/k"), S(lnfit, "warn", dash=True, label="ln n + γ")],
         "vars": f"S₁₀ = {harm[9][1]:.4f}   S₄₀ = {harm[-1][1]:.4f}",
         "note": "**The harmonic series Σ 1/k diverges**, even though its terms go to 0. Its partial sums follow ln n + 0.577 (dashed) and grow without bound, just very slowly: it takes about 12,400 terms to pass 10. Terms tending to zero is **necessary** for convergence but not sufficient."},
    ]
    return PLOT("Three series, partial sum by partial sum", "Each point is a partial sum Sₙ, the total of the first n terms. Step through: a geometric series, a slowly converging series, and a divergent one.",
                fr, xlim=[0, 40], ylim=[0, 4.5], xlabel="number of terms n", ylabel="partial sum Sₙ", hint="Three steps")


def taylor_plot():
    ex = curve(math.exp, -3, 3, 80)
    fr = []
    terms = {0: "1", 1: "1 + x", 2: "1 + x + x²/2", 3: "1 + x + x²/2 + x³/6", 5: "… + x⁵/120"}
    for deg in (0, 1, 2, 3, 5):
        tp = curve(lambda x, d=deg: sum(x ** k / math.factorial(k) for k in range(d + 1)), -3, 3, 80)
        err1 = abs(math.exp(1) - sum(1 / math.factorial(k) for k in range(deg + 1)))
        fr.append({"label": f"degree {deg}", "series": [S(ex, "muted", label="eˣ"), S(tp, "accent", label=f"degree {deg}")],
                   "points": [{"x": 0, "y": 1, "tone": "good", "label": "x = 0"}],
                   "vars": f"Tₙ(x) = {terms[deg]}    error at x = 1: {err1:.4f}",
                   "note": {0: "**Degree 0: a constant.** It matches eˣ only in value at x = 0. Each added term matches one more derivative there, so the polynomial hugs the curve over a wider range.",
                            1: "**Degree 1: the tangent line**, 1 + x. This is the linear approximation behind ln(1 + r) ≈ r and the rule of 70 (lesson 0.1): near 0, e^r ≈ 1 + r.",
                            2: "**Degree 2 adds curvature**, x²/2. Near 0 the fit is now very good; far from 0 it still misses, because the left tail of a polynomial bends up while eˣ flattens towards 0.",
                            3: "**Degree 3.** The error at x = 1 is now 0.05. Each extra term divides by a larger factorial, so the improvement accelerates.",
                            5: "**Degree 5.** The error at x = 1 is 0.0016 and the curves overlap across most of the window. The full series Σ xᵏ/k! equals eˣ for every x."}[deg]})
    return PLOT("Taylor polynomials closing in on eˣ", "Each step adds one term of the Taylor series of eˣ around 0. Watch the region of good fit widen outwards from x = 0.",
                fr, xlim=[-3, 3], ylim=[-2, 12], xlabel="x", ylabel="y", hint="Five steps")


blocks = [
    H2("01", "sequences", "Sequences"),
    P("A **sequence** is an ordered list a₁, a₂, a₃, … produced by a rule. Two families appear constantly. An **arithmetic** sequence adds a fixed difference d each step, aₙ = a₁ + (n − 1)d, like a salary rising by 2,000 a year. A **geometric** sequence multiplies by a fixed ratio r each step, aₙ = a₁ rⁿ⁻¹, like a balance growing 5% a year or a probability of surviving n independent trials."),
    P("In statistics the most important sequence is the one you build by collecting data: the running sample mean x̄₁, x̄₂, x̄₃, …. Whether it settles down, and how fast, is what the law of large numbers and the central limit theorem are about (lesson 5.1)."),
    H2("02", "limits", "Limits: where a sequence is heading"),
    P("A sequence has **limit L** if its terms get, and stay, as close to L as you like once n is large enough. Formally: for every tolerance ε > 0 there is an N such that |aₙ − L| < ε for all n > N. The definition matters because it is the template for every \"converges\" in statistics: an estimator is **consistent** if it converges to the true value as n grows."),
    MATH(r"\lim_{n\to\infty} \frac{1}{n} = 0 \qquad \lim_{n\to\infty} \left(1 + \frac{1}{n}\right)^n = e \approx 2.71828 \qquad \lim_{h\to 0} \frac{e^h - 1}{h} = 1"),
    P("The middle limit defines e as the result of compounding growth of 100% more and more often. The last is the derivative of eˣ at 0 (lesson 2.1), and it is why eˣ is its own derivative."),
    code("Watching three limits converge", """
        import math

        for n in (1, 10, 100, 10_000, 1_000_000):
            print(f"n = {n:>9,}   1/n = {1 / n:<10.6f} (1 + 1/n)^n = {(1 + 1 / n) ** n:.6f}")
        print(f"e = {math.e:.6f}")
        for h in (0.1, 0.001, 1e-6):
            print(f"h = {h:<6}  (e^h - 1)/h = {(math.exp(h) - 1) / h:.7f}")
    """),
    P("Limits at infinity also **rank growth rates**, which is how you compare algorithms, tail probabilities and penalty terms. For large n, each of these is eventually dwarfed by the next: log n ≪ √n ≪ n ≪ n log n ≪ n² ≪ 2ⁿ ≪ n!. A ratio such as n² / 2ⁿ tends to 0, which is why an exponentially decaying tail beats any polynomial growth."),
    H2("03", "series", "Series: adding infinitely many terms"),
    P("A **series** Σaₖ is the limit of its **partial sums** Sₙ = a₁ + … + aₙ. If the partial sums approach a finite number, the series **converges** to it; otherwise it **diverges**. The geometric series is the one to know by heart, because its sum has a closed form. Multiply S = a + ar + ar² + … by r and subtract: S − rS = a, so:"),
    MATH(r"\sum_{k=0}^{\infty} a r^k = \frac{a}{1-r} \quad\text{for } |r| < 1 \qquad\qquad \sum_{k=0}^{n-1} a r^k = a\,\frac{1-r^n}{1-r}"),
    partial_sums_plot(),
    CALLOUT("trap", "Terms going to zero does not make a series converge",
            "Every convergent series has terms that tend to 0, but the converse is false. The harmonic series 1 + ½ + ⅓ + … has terms tending to 0 and still diverges: group the terms as ½ + (⅓ + ¼) + (⅕ + … + ⅛) + …, and each group is at least ½, so the total exceeds any bound. In statistics this decides whether a mean exists: the Cauchy distribution's mean is an integral that diverges in the same way, which is why sample means of Cauchy data never settle down (lesson 3.5)."),
    code("Partial sums, and the slow divergence of the harmonic series", """
        import math

        for n in (10, 1_000, 100_000):
            geo = sum(0.5 ** k for k in range(1, n + 1))
            inv2 = sum(1 / k ** 2 for k in range(1, n + 1))
            harm = sum(1 / k for k in range(1, n + 1))
            print(f"n = {n:>7,}  sum(1/2)^k = {geo:.6f}  sum 1/k^2 = {inv2:.6f}  "
                  f"sum 1/k = {harm:.4f}  ln n + 0.5772 = {math.log(n) + 0.5772:.4f}")
        print(f"pi^2/6 = {math.pi ** 2 / 6:.6f}")
    """),
    H2("04", "stats", "Series inside probability"),
    P("Discrete probability is full of series, because a distribution over 0, 1, 2, … assigns infinitely many probabilities that must add to 1. Three examples, each of which you can now verify:"),
    DL(("Geometric distribution", "The number of trials until the first success has P(X = k) = (1 − p)ᵏ⁻¹p. These sum to p · 1/(1 − (1 − p)) = 1, by the geometric series with r = 1 − p."),
       ("Poisson distribution", "P(X = k) = e^(−λ) λᵏ / k!. These sum to e^(−λ) · Σλᵏ/k! = e^(−λ) · e^λ = 1, using the series for eˣ in the next section."),
       ("Expected values", "E[X] = Σ k · P(X = k) is itself a series, and it may diverge. A distribution with P(X = k) proportional to 1/k² has probabilities that sum (to 1, after scaling by 6/π²), but its mean is proportional to Σ 1/k, the harmonic series, so it has no finite mean.")),
    code("Checking the sums numerically", """
        import math

        p, lam = 0.2, 3.0
        geo_total = sum((1 - p) ** (k - 1) * p for k in range(1, 200))
        geo_mean = sum(k * (1 - p) ** (k - 1) * p for k in range(1, 400))
        pois_total = sum(math.exp(-lam) * lam ** k / math.factorial(k) for k in range(60))
        print(f"geometric: total {geo_total:.10f}   mean {geo_mean:.6f}   1/p = {1 / p}")
        print(f"poisson:   total {pois_total:.10f}")
    """),
    H2("05", "taylor", "Taylor series: functions as infinite polynomials"),
    P("A smooth function can be approximated near a point a by a polynomial that matches its value and its first few derivatives there. Matching all of them gives the **Taylor series**:"),
    MATH(r"f(x) = \sum_{k=0}^{\infty} \frac{f^{(k)}(a)}{k!}(x-a)^k = f(a) + f'(a)(x-a) + \frac{f''(a)}{2}(x-a)^2 + \cdots"),
    P("Each term adds one derivative of agreement. You need derivatives for the general formula (lesson 2.1), but the series that statistics uses most can be stated now:"),
    MATH(r"e^x = \sum_{k=0}^{\infty} \frac{x^k}{k!} \qquad \ln(1+x) = x - \frac{x^2}{2} + \frac{x^3}{3} - \cdots \;(|x|<1) \qquad \sqrt{1+x} \approx 1 + \frac{x}{2} - \frac{x^2}{8}"),
    taylor_plot(),
    TABLE(["Approximation", "From", "Used for"],
          [["ln(1 + r) ≈ r", "first term of ln(1 + x)", "log returns ≈ simple returns for small r; the rule of 70"],
           ["eʳ ≈ 1 + r", "first two terms of eˣ", "continuous vs discrete compounding; small hazard rates"],
           ["(1 − p)ⁿ ≈ e^(−np)", "ln(1 − p) ≈ −p", "the Poisson approximation to the binomial (lesson 3.4)"],
           ["g(X̄) ≈ g(μ) + g′(μ)(X̄ − μ)", "first-order Taylor in X̄", "the **delta method** for the standard error of a transformed estimate"]],
          caption="First-order Taylor approximations are behind many \"≈\" signs in statistics. The second-order term tells you how large the error is."),
    code("How fast the approximations degrade", """
        import math

        print(f"{'x':>6} {'ln(1+x)':>10} {'x':>8} {'x - x^2/2':>10} {'error of x':>11}")
        for x in (0.01, 0.05, 0.10, 0.30, 0.60):
            exact = math.log1p(x)
            print(f"{x:>6} {exact:>10.5f} {x:>8.5f} {x - x * x / 2:>10.5f} {x - exact:>11.5f}")
        n, p = 1000, 0.003
        print(f"(1-p)^n = {(1 - p) ** n:.5f}   e^(-np) = {math.exp(-n * p):.5f}")
    """),
    P("The error of the one-term approximation x is close to x²/2, the first omitted term: 0.00005 at x = 0.01, but 0.13 at x = 0.6. The general rule is that a truncated Taylor series is accurate when the first term you dropped is small."),
    CALLOUT("insight", "Every \"≈\" is a truncated series",
            "When a statistics text writes ≈, it has almost always kept the first one or two terms of a Taylor series and dropped the rest. Asking \"what is the first term that was dropped, and how big is it here?\" tells you whether the approximation holds for your numbers, which is the question the text rarely answers for you."),
    EX("The mean of the geometric distribution, by differentiating a series", "core", 20,
       ["The number of trials until the first success has P(X = k) = (1 − p)ᵏ⁻¹p for k = 1, 2, …. Derive E[X] in closed form and check it."],
       ["Start from Σₖ₌₀^∞ rᵏ = 1/(1 − r) and differentiate both sides with respect to r to get Σ k rᵏ⁻¹",
        "Use that to write E[X] = Σ k (1 − p)ᵏ⁻¹ p in closed form",
        "Check the closed form against a truncated sum and a simulation for p = 0.05 and p = 0.5",
        "Explain how many terms the truncated sum needs and why it depends on p"],
       "d/dr of rᵏ is k rᵏ⁻¹, and d/dr of 1/(1 − r) is 1/(1 − r)². Substitute r = 1 − p.",
       solution("geometric_mean.py", """
           import numpy as np

           rng = np.random.default_rng(0)
           for p in (0.05, 0.5):
               closed = 1 / p
               total, k = 0.0, 1
               while True:
                   term = k * (1 - p) ** (k - 1) * p
                   total += term
                   if term < 1e-12:
                       break
                   k += 1
               sim = rng.geometric(p, size=1_000_000).mean()
               print(f"p = {p}: closed form {closed:.4f}   truncated sum {total:.4f} ({k} terms)   simulation {sim:.4f}")
       """, [P("**Derivation.** Differentiating Σ rᵏ = 1/(1 − r) term by term gives Σ k rᵏ⁻¹ = 1/(1 − r)², valid for |r| < 1. With r = 1 − p, E[X] = p · Σ k(1 − p)ᵏ⁻¹ = p · 1/p² = **1/p**. A 5% success rate needs 20 trials on average."),
             P("**Truncation.** The terms shrink like (1 − p)ᵏ, so a rare success (p = 0.05) needs many more terms before they are negligible than p = 0.5 does. A sum cut off after a fixed number of terms would be badly wrong for small p, which is the same reason rare events need long simulations."),
             P("NumPy's `rng.geometric` counts trials including the success, matching this definition. Some libraries count only the failures before it, whose mean is (1 − p)/p; always check which convention a function uses.")])),
    CALLOUT("scenario", "Incident: a simulation that never converged",
            "**Symptom.** An analyst estimated the mean of a heavy-tailed claim-size distribution by simulation. Each run of 10 million draws gave a different answer, varying by a factor of three between runs, and adding more draws did not narrow it.",
            "**Mechanism.** The fitted distribution had a tail with P(X > x) proportional to 1/x, so the series (here an integral) defining the mean diverged, like the harmonic series. There was no mean for the simulation to converge to; each run was dominated by its single largest draw.",
            "**Fix.** The team checked the tail exponent first, which showed that the mean did not exist under the fitted model. They reported the median and high quantiles, which do exist, and capped claims at the policy limit, which makes the expectation a finite sum. The rule they added: before simulating a moment, confirm the series or integral that defines it converges."),
]

L = lesson(
    "0.5",
    lede="Statistics constantly asks what happens as something grows: as the sample gets larger, as more terms are added, as a step gets smaller. **This lesson gives that question its precise form, the limit, and uses it to decide when an infinite sum has a value, when a mean exists, and how the familiar \"≈\" approximations are made and how wrong they can be.** The geometric series and the Taylor series of eˣ carry most of the weight, and both are checked numerically.",
    objectives=["Write arithmetic and geometric sequences and find their limits",
                "State what convergence means, and rank common growth rates",
                "Sum a geometric series and decide whether a series converges",
                "Use series to show that a discrete distribution sums to 1, and to compute its mean",
                "Use first-order Taylor approximations and estimate their error"],
    prerequisites=["0.3"],
    blocks=blocks,
    takeaways=["Arithmetic sequences add a fixed d; geometric sequences multiply by a fixed r.",
               "A limit is where the terms get **and stay** arbitrarily close; consistency of an estimator is a limit statement.",
               "(1 + 1/n)ⁿ → e. Growth ranks: log n ≪ nᵏ ≪ 2ⁿ ≪ n! for large n.",
               "**Σ arᵏ = a/(1 − r) when |r| < 1**, derived by multiplying by r and subtracting.",
               "Terms → 0 is necessary, not sufficient: the **harmonic series diverges**, growing like ln n.",
               "Probabilities of a discrete distribution form a convergent series that sums to 1; a mean is a series that **may diverge**.",
               "eˣ = Σ xᵏ/k!. Taylor series match a function's derivatives at a point.",
               "ln(1 + x) ≈ x has error about x²/2. Every \"≈\" is a truncated series: check the first dropped term.",
               "The geometric distribution has mean 1/p, found by differentiating the geometric series."],
    quiz=[Q("What is 1 + ⅓ + ⅑ + 1/27 + …?",
            ["1.33", "1.5", "2", "It diverges"],
            1, "A geometric series with a = 1 and r = ⅓ sums to 1/(1 − ⅓) = 3/2. It converges because |r| < 1. 1.33 is 1 + ⅓ only; 2 would need r = ½."),
          Q("The terms of a series tend to 0. What can you conclude?",
            ["The series must converge", "The series must diverge", "Nothing about it yet", "Its sum must equal zero"],
            2, "Terms tending to zero is necessary for convergence, but not sufficient: Σ 1/k² converges while Σ 1/k diverges, and both have terms tending to 0. A series with terms tending to 0 can still have any non-zero sum, so \"converges to 0\" is also wrong."),
          Q("Using ln(1 + x) ≈ x, roughly how large is the error at x = 0.2?",
            ["0.0002", "0.002", "0.02", "0.2"],
            2, "The first omitted term is x²/2 = 0.04/2 = 0.02, and ln(1.2) = 0.1823 indeed differs from 0.2 by 0.0177. The error grows with the square of x, so it is negligible at 0.01 but noticeable at 0.2."),
          Q("A success has probability 0.1 on each independent trial. What is the expected number of trials up to and including the first success?",
            ["9", "10", "11", "0.1"],
            1, "For the geometric distribution counting trials, E[X] = 1/p = 10, derived by differentiating the geometric series. 9 is the expected number of failures before the success, (1 − p)/p, a different convention.")],
    interview=[IQ("foundation", "Why does Σ 1/n diverge while Σ 1/n² converges?",
                  "A strong answer gives the grouping argument and a sense of the rates.",
                  "For Σ 1/n, group the terms in blocks of doubling length: ½, then ⅓ + ¼ ≥ ½, then ⅕ + … + ⅛ ≥ ½, and so on. Each block adds at least ½, so the sum exceeds any bound, growing like ln n. For Σ 1/n², the terms shrink fast enough that the tail beyond n is about 1/n, which goes to 0, so the partial sums have a limit, π²/6. The general rule is that Σ 1/nᵖ converges exactly when p > 1."),
               IQ("core", "Where does the rule ln(1 + r) ≈ r come from, and when should you not use it?",
                  "Interviewers look for the Taylor series and a quantitative error statement.",
                  "It is the first term of the Taylor series ln(1 + r) = r − r²/2 + r³/3 − …. The first dropped term is r²/2, which estimates the error: 0.00005 for a 1% return, negligible, but 0.045 for a 30% return, where the actual log return is 0.262, 0.038 below 0.30. I would use it for small daily returns and growth rates, and compute the exact log for anything beyond about 10%."),
               IQ("core", "Show that the Poisson probabilities sum to 1.",
                  "A strong answer recognises the exponential series in one line.",
                  "Σₖ e^(−λ) λᵏ/k! = e^(−λ) Σₖ λᵏ/k!. The remaining sum is the Taylor series of e^λ, so the total is e^(−λ) e^λ = 1. The same series gives the mean: Σ k e^(−λ) λᵏ/k! = λ e^(−λ) Σ λᵏ⁻¹/(k − 1)! = λ.")],
)

emit(L, "courses/maths/lessons/00_foundations/0.5.js", "Sequences, Limits and Series")
