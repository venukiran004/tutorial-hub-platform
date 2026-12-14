"""Lesson 2.8 — Integration: Area, Accumulation and the FTC."""
import math

from mk import (CALLOUT, DL, EX, H2, IQ, MATH, P, PLOT, Q, S, TABLE, UL, code, curve, emit, lesson, solution)

phi = lambda x: math.exp(-x * x / 2) / math.sqrt(2 * math.pi)
Phi = lambda x: 0.5 * (1 + math.erf(x / math.sqrt(2)))
EXACT = Phi(1) - Phi(-1)


def riemann_plot():
    pdf = curve(phi, -3, 3, 90)
    fr = []
    for n in (2, 4, 8, 32):
        w = 2 / n
        bars, tot = [], 0.0
        for i in range(n):
            a = -1 + i * w
            hgt = phi(a + w / 2)
            tot += hgt * w
            bars.append({"x0": round(a, 4), "x1": round(a + w, 4), "y": round(hgt, 5), "tone": "accent"})
        fr.append({"label": f"n = {n}", "series": [S(pdf, "muted", label="φ(x)")], "bars": bars,
                   "vars": f"midpoint sum = {tot:.6f}   exact = {EXACT:.6f}   error = {tot - EXACT:+.6f}",
                   "note": {2: f"**Two rectangles.** Split [−1, 1] into n = 2 strips, and make each rectangle as tall as the curve at the strip's midpoint. Total area {tot:.4f}, already near the true 0.6827, because the overshoot and undershoot within each strip partly cancel.",
                            4: f"**Four rectangles.** The sum is {tot:.4f}. Halving the width cut the error by about 4, the signature of the midpoint rule, whose error shrinks like 1/n².",
                            8: f"**Eight rectangles**, error {tot - EXACT:+.5f}. The area under a curve is defined as the limit of these sums as the strips become infinitely thin.",
                            32: f"**Thirty-two rectangles**, error {tot - EXACT:+.6f}. The limit is the definite integral ∫₋₁¹ φ(x) dx = 0.682689, the probability that a standard normal lands within one standard deviation of its mean."}[n]})
    return PLOT("Area as a limit of rectangles", "A Riemann sum approximates the area under the standard normal density between −1 and 1. Step through as the rectangles get thinner.",
                fr, xlim=[-3, 3], ylim=[0, 0.45], xlabel="x", ylabel="density", hint="Four steps")


def accumulate_plot():
    pdf = curve(phi, -3.5, 3.5, 90)
    fr = []
    for x in (-1.5, 0.0, 1.0, 1.96):
        shade = curve(phi, -3.5, x, 50)
        shade = [[-3.5, 0.0]] + shade + [[x, 0.0]]
        cdf = curve(Phi, -3.5, x, 60)
        fr.append({"label": f"x = {x:g}", "series": [S(pdf, "accent", label="φ(t), the density"), S(cdf, "good", label="Φ(x) = area so far")],
                   "regions": [{"rings": [shade], "tone": "accent", "opacity": 0.25}],
                   "points": [{"x": x, "y": round(Phi(x), 4), "tone": "good", "label": f"Φ({x:g}) = {Phi(x):.4f}"}],
                   "note": {-1.5: f"**Accumulate area from the left.** The shaded area under the density up to x = −1.5 is {Phi(-1.5):.4f}. Plotting that area as a function of x traces out the green curve, the cumulative distribution function Φ.",
                            0.0: "**Half the area lies left of the mean**, so Φ(0) = 0.5. Notice where Φ is steepest: here, exactly where the density is tallest. That is not a coincidence.",
                            1.0: f"**The slope of the accumulated area is the height of the curve.** Moving x a little to the right adds a thin strip of width dx and height φ(x), so Φ grows at rate φ(x). That is the fundamental theorem of calculus: Φ′(x) = φ(x).",
                            1.96: f"**Φ(1.96) = {Phi(1.96):.4f}**, so 2.5% of the area lies beyond 1.96, and by symmetry another 2.5% below −1.96. This is where the 1.96 in every 95% confidence interval comes from."}[x]})
    return PLOT("Accumulating area builds the CDF", "The shaded area is ∫ φ(t) dt from the far left up to x. Step x to the right and watch the area, plotted in green, become the CDF.",
                fr, xlim=[-3.5, 3.5], ylim=[0, 1.05], xlabel="x", ylabel="value", hint="Four steps")


blocks = [
    H2("01", "area", "The integral as area"),
    P("Differentiation asks how fast a quantity changes; integration asks how much of it has accumulated. The definite integral ∫ₐᵇ f(x) dx is the **signed area** between the curve and the x-axis from a to b, counting area below the axis as negative. In statistics it is a probability: for a continuous random variable with density f, P(a < X < b) = ∫ₐᵇ f(x) dx."),
    P("The area is defined as a limit. Split [a, b] into n strips of width Δx, build a rectangle on each, and add them up. As n → ∞ the sum converges to the integral, whichever height you choose inside each strip, provided f is continuous:"),
    MATH(r"\int_a^b f(x)\,dx = \lim_{n\to\infty} \sum_{i=1}^{n} f(x_i^*)\,\Delta x, \qquad \Delta x = \frac{b-a}{n}"),
    riemann_plot(),
    code("Riemann sums converge to the integral", """
        import math

        phi = lambda x: math.exp(-x * x / 2) / math.sqrt(2 * math.pi)
        exact = math.erf(1 / math.sqrt(2))        # P(-1 < Z < 1)

        for n in (2, 4, 8, 16, 32, 64):
            w = 2 / n
            left = sum(phi(-1 + i * w) for i in range(n)) * w
            mid = sum(phi(-1 + (i + 0.5) * w) for i in range(n)) * w
            print(f"n = {n:>2}  left-endpoint error {left - exact:+.2e}   midpoint error {mid - exact:+.2e}")
        print(f"exact = {exact:.6f}")
    """),
    P("Both errors fall by about 4 each time n doubles, and the midpoint error is half the size of the left-endpoint one. The left-endpoint sum does unusually well here: because φ(−1) = φ(1), it happens to equal the trapezoid rule. On a general curve a left-endpoint sum's error shrinks only like 1/n, while the midpoint rule's shrinks like 1/n² on any smooth curve. Library integrators such as `scipy.integrate.quad` use much higher-order rules and adapt the strip widths to the curve."),
    H2("02", "ftc", "The fundamental theorem of calculus"),
    P("Computing every integral as a limit of sums would be impractical. The **fundamental theorem of calculus** connects integration to differentiation, so that most integrals reduce to finding a function whose derivative you know. It has two halves:"),
    MATH(r"\frac{d}{dx}\int_a^x f(t)\,dt = f(x) \qquad\qquad \int_a^b f(x)\,dx = F(b) - F(a) \;\text{ whenever } F' = f"),
    DL(("Part 1: accumulation", "The area up to x, as a function of x, has derivative f(x). Adding a sliver of width dx adds area f(x)·dx, so the rate of accumulation is f(x)."),
       ("Part 2: evaluation", "To integrate f from a to b, find any **antiderivative** F with F′ = f, and subtract. ∫₀² 3x² dx = [x³]₀² = 8 − 0 = 8."),
       ("Indefinite integral", "∫ f(x) dx = F(x) + C names the whole family of antiderivatives; the constant C vanishes when you subtract F(b) − F(a).")),
    accumulate_plot(),
    P("For probability this gives the relationship between a density and its CDF: **F(x) = ∫₋∞ˣ f(t) dt, and F′(x) = f(x)**. A density is the derivative of a CDF, a CDF is the accumulated density, and P(a < X ≤ b) = F(b) − F(a). The standard normal Φ has no formula in elementary functions, which is why it is tabulated and computed numerically, but every property above still holds."),
    TABLE(["Function f(x)", "Antiderivative F(x)", "Check by differentiating"],
          [["xⁿ (n ≠ −1)", "xⁿ⁺¹/(n + 1)", "power rule"], ["1/x", "ln |x|", "d/dx ln x = 1/x"],
           ["eᵏˣ", "eᵏˣ/k", "chain rule"], ["λe^(−λx)", "−e^(−λx)", "chain rule: −(−λ)e^(−λx)"],
           ["x e^(−x²/2)", "−e^(−x²/2)", "chain rule, the reverse of substitution"]],
          caption="Every antiderivative is checked by differentiating it, which is far easier than finding it."),
    H2("03", "techniques", "Two techniques: substitution and parts"),
    P("Most integrals in probability need one of two techniques, each the reverse of a differentiation rule."),
    P("**Substitution reverses the chain rule.** If the integrand has the form g′(x) · f(g(x)), set u = g(x) and du = g′(x) dx. Example: ∫₀^∞ x e^(−x²/2) dx. With u = x²/2, du = x dx, it becomes ∫₀^∞ e^(−u) du = 1. That integral is the expected value of the positive half of a standard normal, up to a constant."),
    P("**Integration by parts reverses the product rule.** Since (uv)′ = u′v + uv′, integrating gives ∫ u dv = uv − ∫ v du. It is how you compute expectations of the exponential distribution. With u = x and dv = λe^(−λx) dx, so v = −e^(−λx):"),
    MATH(r"E[X] = \int_0^\infty x\,\lambda e^{-\lambda x}\,dx = \Big[-x e^{-\lambda x}\Big]_0^\infty + \int_0^\infty e^{-\lambda x}\,dx = 0 + \frac{1}{\lambda} = \frac{1}{\lambda}"),
    code("Symbolic integration confirms both techniques", """
        import sympy as sp

        x, lam = sp.symbols("x lambda", positive=True)
        print("substitution:  ", sp.integrate(x * sp.exp(-x**2 / 2), (x, 0, sp.oo)))
        f = lam * sp.exp(-lam * x)
        print("total mass:    ", sp.integrate(f, (x, 0, sp.oo)))
        print("E[X] by parts: ", sp.integrate(x * f, (x, 0, sp.oo)))
        print("E[X^2]:        ", sp.integrate(x**2 * f, (x, 0, sp.oo)))
        EX, EX2 = sp.integrate(x * f, (x, 0, sp.oo)), sp.integrate(x**2 * f, (x, 0, sp.oo))
        print("Var(X):        ", sp.simplify(EX2 - EX**2))
        print("CDF:           ", sp.integrate(f.subs(x, sp.Symbol("t", positive=True)), (sp.Symbol("t", positive=True), 0, x)))
    """),
    H2("04", "improper", "Improper integrals: when the range is infinite"),
    P("A density on (0, ∞) or (−∞, ∞) needs an integral over an infinite range, defined as a limit: ∫ₐ^∞ f(x) dx = lim_{b→∞} ∫ₐᵇ f(x) dx. Like a series (lesson 0.5), it either converges to a number or diverges, and which one happens decides whether a probability or a moment exists."),
    DL(("Converges", "∫₁^∞ 1/x² dx = lim (1 − 1/b) = 1. ∫₀^∞ λe^(−λx) dx = 1. ∫₋∞^∞ e^(−x²/2) dx = √(2π), the constant in the normal density."),
       ("Diverges", "∫₁^∞ 1/x dx = lim ln b = ∞: the continuous version of the harmonic series."),
       ("Decides a moment", "The Cauchy density 1/(π(1 + x²)) integrates to 1, but ∫ |x|/(π(1 + x²)) dx diverges, because the integrand behaves like 1/(π|x|) far out. So the Cauchy distribution has no mean.")),
    CALLOUT("trap", "A numerical integrator can return a number for a divergent integral",
            "Ask `scipy.integrate.quad` for ∫₁^∞ 1/x dx and it does not raise an error. It returns a finite-looking value and an `IntegrationWarning` that the integral is probably divergent, which is easy to miss in a log. The same happens when you integrate a heavy-tailed density times x to get a mean that does not exist. Decide convergence analytically first, by comparing the tail with 1/xᵖ (converges for p > 1), and treat any warning from an integrator as a failure."),
    code("Numerical integration, including a divergent case", """
        import math
        import warnings
        import numpy as np
        from scipy import integrate, stats

        val, err = integrate.quad(lambda x: math.exp(-x * x / 2), -np.inf, np.inf)
        print(f"integral of exp(-x^2/2) = {val:.10f}   sqrt(2 pi) = {math.sqrt(2 * math.pi):.10f}")

        p, _ = integrate.quad(stats.norm.pdf, -1.96, 1.96)
        print(f"P(-1.96 < Z < 1.96) = {p:.6f}")

        with warnings.catch_warnings(record=True) as w:
            warnings.simplefilter("always")
            bad, _ = integrate.quad(lambda x: 1 / x, 1, np.inf)
        print(f"quad on 1/x from 1 to inf returned {bad:.3f}; warning: {w[0].category.__name__ if w else None}")
    """),
    H2("05", "prob", "Integrals in probability, in one table"),
    TABLE(["Quantity", "Integral", "Discrete counterpart"],
          [["Total probability", "∫ f(x) dx = 1", "Σ p(x) = 1"], ["P(a < X < b)", "∫ₐᵇ f(x) dx = F(b) − F(a)", "Σ over a < x < b"],
           ["CDF F(x)", "∫₋∞ˣ f(t) dt", "Σ over t ≤ x"], ["Mean E[X]", "∫ x f(x) dx", "Σ x p(x)"],
           ["E[g(X)]", "∫ g(x) f(x) dx", "Σ g(x) p(x)"], ["Variance", "∫ (x − μ)² f(x) dx", "Σ (x − μ)² p(x)"],
           ["Median m", "solve F(m) = ½", "smallest m with F(m) ≥ ½"]],
          caption="Every continuous formula is the discrete one with Σ replaced by ∫ and p(x) by f(x) dx."),
    P("When no antiderivative exists in closed form, two numerical routes remain: deterministic quadrature such as `quad`, which is very accurate in one or two dimensions, and **Monte Carlo integration**, which writes the integral as an expectation and averages random draws. Monte Carlo error shrinks like 1/√n whatever the dimension, which is why it wins in high dimensions (lesson 2.9)."),
    code("An expectation three ways: symbolic, quadrature, Monte Carlo", """
        import numpy as np
        from scipy import integrate

        # E[X^2] for X ~ Exponential(lambda = 0.5), exact value 2 / lambda^2 = 8
        lam = 0.5
        f = lambda x: lam * np.exp(-lam * x)
        quad_val, _ = integrate.quad(lambda x: x ** 2 * f(x), 0, np.inf)

        rng = np.random.default_rng(0)
        for n in (1_000, 100_000, 10_000_000):
            draws = rng.exponential(1 / lam, size=n)
            print(f"Monte Carlo n = {n:>10,}: {np.mean(draws ** 2):.4f}")
        print(f"quad: {quad_val:.6f}   exact: {2 / lam ** 2}")
    """),
    CALLOUT("insight", "A density value is not a probability",
            "f(x) is a rate: probability per unit of x. Only its integral over an interval is a probability, which is why a density can exceed 1 (Uniform(0, 0.5) has density 2) and why P(X = x) = 0 for any single value of a continuous variable. When someone quotes \"the probability of x\" for a continuous variable, they usually mean the density, or the probability of a small interval around x, which is f(x)·Δx."),
    EX("A density, worked end to end", "core", 25,
       ["X has density f(x) = 3x² on [0, 1] and 0 elsewhere. Compute everything by hand, then confirm with code."],
       ["Show that f is a valid density",
        "Find the CDF F(x), and use it to compute P(X > 0.5)",
        "Compute E[X], E[X²] and Var(X)",
        "Find the median by solving F(m) = ½",
        "Confirm all four with a simulation, sampling X by inverse transform (lesson 0.2)"],
       "F(x) = ∫₀ˣ 3t² dt = x³. Inverting u = x³ gives the sampler X = U^(1/3).",
       solution("density.py", """
           import numpy as np
           from scipy import integrate

           f = lambda x: 3 * x ** 2
           total, _ = integrate.quad(f, 0, 1)
           mean, _ = integrate.quad(lambda x: x * f(x), 0, 1)
           ex2, _ = integrate.quad(lambda x: x * x * f(x), 0, 1)
           print(f"total {total:.6f}  P(X > 0.5) {1 - 0.5 ** 3:.6f}  mean {mean:.6f}  "
                 f"var {ex2 - mean ** 2:.6f}  median {0.5 ** (1 / 3):.6f}")

           rng = np.random.default_rng(1)
           x = rng.uniform(size=1_000_000) ** (1 / 3)
           print(f"simulated:   P(X > 0.5) {np.mean(x > 0.5):.6f}  mean {x.mean():.6f}  "
                 f"var {x.var():.6f}  median {np.median(x):.6f}")
       """, [P("**Valid density:** 3x² ≥ 0 on [0, 1], and ∫₀¹ 3x² dx = [x³]₀¹ = 1."),
             P("**CDF:** F(x) = x³ on [0, 1], so P(X > 0.5) = 1 − 0.125 = **0.875**. Most of the mass sits near 1, where the density is tallest."),
             P("**Moments:** E[X] = ∫₀¹ 3x³ dx = ¾; E[X²] = ∫₀¹ 3x⁴ dx = ⅗; Var(X) = ⅗ − (¾)² = 0.6 − 0.5625 = **0.0375**."),
             P("**Median:** m³ = ½ gives m = 0.5^(1/3) ≈ **0.7937**, a little above the mean of 0.75, because the distribution is skewed to the left, with a long tail towards 0. The simulation agrees with each value to about three decimal places, which is what 10⁶ draws can resolve.")])),
    CALLOUT("scenario", "Incident: a service-level target set from the density",
            "**Symptom.** A team promised that 99% of requests would complete within 400 ms. Monitoring then showed only 96% did, even though their fitted latency model had been reviewed and looked right.",
            "**Mechanism.** They had read the 400 ms off a plot of the fitted log-normal **density**, choosing the point where the curve had fallen to 1% of its peak height. The height of a density is not a probability; the fraction of requests below a threshold is the **area** to its left, F(400). For their fit, F(400) was 0.962.",
            "**Fix.** The target was recomputed from the quantile function, F⁻¹(0.99) = 610 ms, using `scipy.stats.lognorm.ppf`, and was then checked against the empirical 99th percentile of last month's traffic, which agreed within 15 ms."),
]

L = lesson(
    "2.8",
    lede="Every probability for a continuous variable is an area, and every expected value is an integral. **This lesson builds the integral as a limit of rectangles, uses the fundamental theorem of calculus to connect it to derivatives, and shows how a density and its CDF are one function seen two ways.** You will compute integrals by substitution and by parts, decide whether an infinite integral converges, and check every result symbolically, by quadrature and by simulation.",
    objectives=["Approximate an integral with a Riemann sum and explain how the error shrinks",
                "State both parts of the fundamental theorem of calculus and use them to evaluate integrals",
                "Integrate by substitution and by parts, and check an antiderivative by differentiating",
                "Decide whether an improper integral converges, and what that means for a moment",
                "Compute probabilities, CDFs, means, variances and medians from a density"],
    prerequisites=["2.7"],
    blocks=blocks,
    takeaways=["∫ₐᵇ f(x) dx is the **limit of Riemann sums**; the midpoint rule's error falls like 1/n².",
               "**FTC:** d/dx ∫ₐˣ f = f, and ∫ₐᵇ f = F(b) − F(a) for any antiderivative F.",
               "A CDF is the accumulated density; a density is the derivative of the CDF. P(a < X ≤ b) = F(b) − F(a).",
               "Substitution reverses the chain rule; **integration by parts** reverses the product rule.",
               "Check an antiderivative by differentiating it.",
               "Improper integrals converge or diverge like series: tails like 1/xᵖ converge only for p > 1.",
               "`quad` can return a number for a divergent integral; **a warning is a failure**.",
               "E[g(X)] = ∫ g(x) f(x) dx. Monte Carlo estimates it with error ∝ 1/√n in any dimension.",
               "A **density is not a probability**: it can exceed 1, and P(X = x) = 0 for a continuous X."],
    quiz=[Q("X has density f(x) = 2x on [0, 1]. What is P(X ≤ 0.5)?",
            ["0.50", "0.25", "1.00", "0.75"],
            1, "F(x) = ∫₀ˣ 2t dt = x², so F(0.5) = 0.25. Answer 1.00 is the density's value f(0.5), not an area; 0.50 assumes a uniform distribution."),
          Q("If F is the CDF of a continuous random variable, what is F′(x)?",
            ["The probability P(X = x)", "The density f(x)", "The mean of X up to x", "The survival 1 − F(x)"],
            1, "By the fundamental theorem of calculus, the derivative of the accumulated density is the density. P(X = x) is 0 for a continuous variable."),
          Q("Which improper integral converges?",
            ["∫₁^∞ 1/x dx", "∫₁^∞ 1/√x dx", "∫₁^∞ 1/x² dx", "∫₁^∞ 1 dx"],
            2, "∫₁^b x⁻² dx = 1 − 1/b → 1. Tails like 1/xᵖ converge only for p > 1; 1/x (p = 1) and 1/√x (p = ½) diverge, the continuous analogue of the harmonic series."),
          Q("For X ~ Exponential(λ), integration by parts gives E[X] = ?",
            ["λ", "1/λ", "1/λ²", "λ²"],
            1, "∫₀^∞ xλe^(−λx) dx = [−xe^(−λx)]₀^∞ + ∫₀^∞ e^(−λx) dx = 0 + 1/λ. 1/λ² is the variance, and λ is the rate, the reciprocal of the mean.")],
    interview=[IQ("foundation", "What is the relationship between a PDF and a CDF?",
                  "A strong answer gives both directions and the probability of an interval.",
                  "The CDF is the accumulated density, F(x) = ∫₋∞ˣ f(t) dt, and by the fundamental theorem of calculus the density is its derivative, f(x) = F′(x), wherever F is differentiable. Probabilities of intervals are differences of the CDF: P(a < X ≤ b) = F(b) − F(a). The density itself is not a probability; it is probability per unit of x and can exceed 1."),
               IQ("core", "Compute the mean of an exponential distribution, and explain the technique.",
                  "Interviewers expect integration by parts, set up correctly, plus a sanity check.",
                  "E[X] = ∫₀^∞ xλe^(−λx) dx. Integrate by parts with u = x and dv = λe^(−λx) dx, so v = −e^(−λx). The boundary term [−xe^(−λx)]₀^∞ is 0 at both ends, and what remains is ∫₀^∞ e^(−λx) dx = 1/λ. Sanity check: λ is a rate in events per unit time, so the mean waiting time should be its reciprocal, and a simulation mean of `rng.exponential(1/λ)` matches."),
               IQ("core", "How would you compute an expectation that has no closed form, say E[g(X)] in 50 dimensions?",
                  "A strong answer contrasts quadrature with Monte Carlo and gives the error rate.",
                  "Grid-based quadrature needs a number of points that grows exponentially with dimension: 10 points per axis in 50 dimensions is 10⁵⁰ evaluations. Monte Carlo writes E[g(X)] as an average over draws from X, and its standard error is σ_g/√n regardless of dimension, so 10⁶ draws give about three significant digits. I would report the Monte Carlo standard error alongside the estimate, and use variance reduction such as importance sampling or control variates if it is too large.")],
)

emit(L, "courses/maths/lessons/02_calculus/2.8.js", "Integration: Area, Accumulation and the FTC")
