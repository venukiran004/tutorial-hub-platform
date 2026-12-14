"""Lesson 2.9 — Multiple Integrals and Change of Variables."""
import math
import random

from mk import (CALLOUT, DL, EX, H2, IQ, MATH, P, PLOT, Q, S, TABLE, UL, code, curve, emit, lesson, solution)

SQ = [[0, 0], [1, 0], [1, 1], [0, 1]]
TRI = [[0, 0], [1, 0], [0, 1]]


def region_plot():
    fr = [
        {"label": "the region", "series": [S(SQ + [SQ[0]], "muted", width=1.4), S([[0, 1], [1, 0]], "accent", label="x + y = 1")],
         "regions": [{"rings": [TRI], "tone": "accent", "opacity": 0.28}],
         "texts": [{"x": 0.3, "y": 0.3, "text": "x + y < 1", "tone": "accent"}],
         "note": "**A probability over a region.** (X, Y) has joint density f(x, y) = x + y on the unit square. P(X + Y < 1) is the integral of f over the shaded triangle: the volume under the density surface above that region."},
        {"label": "slice at x = 0.3", "series": [S(SQ + [SQ[0]], "muted", width=1.4), S([[0, 1], [1, 0]], "accent")],
         "regions": [{"rings": [TRI], "tone": "accent", "opacity": 0.12}],
         "segs": [{"x1": 0.3, "y1": 0, "x2": 0.3, "y2": 0.7, "tone": "good"}],
         "points": [{"x": 0.3, "y": 0.7, "tone": "good", "label": "y = 1 − x"}],
         "note": "**Integrate the inner variable first.** Fix x = 0.3. Inside the triangle, y runs from 0 up to the line, y = 1 − x = 0.7. The inner integral ∫₀^(1−x) (x + y) dy adds up the density along this vertical slice, giving x(1 − x) + (1 − x)²/2."},
        {"label": "sweep the slices", "series": [S(SQ + [SQ[0]], "muted", width=1.4), S([[0, 1], [1, 0]], "accent")],
         "regions": [{"rings": [TRI], "tone": "accent", "opacity": 0.12}],
         "segs": [{"x1": round(x, 2), "y1": 0, "x2": round(x, 2), "y2": round(1 - x, 2), "tone": "good"} for x in [i / 10 + 0.05 for i in range(10)]],
         "vars": "∫₀¹ [x(1 − x) + (1 − x)²/2] dx = 1/6 + 1/6 = 1/3",
         "note": "**Then integrate the slices over x.** Sweeping x from 0 to 1 covers the triangle exactly once. The outer integral of the slice totals is 1/3, so P(X + Y < 1) = 1/3. Fubini's theorem says slicing horizontally first gives the same answer."},
    ]
    random.seed(3)
    pts_in, pts_out = [], []
    # rejection sampling from f(x, y) = x + y (max 2) to show where the mass is
    while len(pts_in) + len(pts_out) < 400:
        x, y, u = random.random(), random.random(), random.random() * 2
        if u < x + y:
            (pts_in if x + y < 1 else pts_out).append((round(x, 3), round(y, 3)))
    fr.append({"label": "check by simulation", "series": [S(SQ + [SQ[0]], "muted", width=1.4), S([[0, 1], [1, 0]], "accent")],
               "points": [{"x": x, "y": y, "tone": "good", "r": 2.4} for x, y in pts_in] + [{"x": x, "y": y, "tone": "muted", "r": 2.4} for x, y in pts_out],
               "vars": f"{len(pts_in)} of 400 simulated points fall below the line: {len(pts_in) / 400:.3f}",
               "note": f"**400 draws from the joint density.** Points crowd towards the top-right corner, where x + y and so the density is largest. The green fraction below the line, {len(pts_in) / 400:.3f}, estimates the integral; with more draws it settles on 1/3."})
    return PLOT("A double integral as slices, then as a simulation", "P(X + Y < 1) for the joint density f(x, y) = x + y on the unit square, computed by iterated integration and then checked by sampling.",
                fr, xlim=[-0.05, 1.05], ylim=[-0.05, 1.05], width=420, height=420, xlabel="x", ylabel="y", hint="Four steps")


def jacobian_plot():
    phi = lambda z: math.exp(-z * z / 2) / math.sqrt(2 * math.pi)
    naive = curve(lambda y: phi(math.log(y)), 0.02, 6, 120)
    right = curve(lambda y: phi(math.log(y)) / y, 0.02, 6, 120)
    fr = [
        {"label": "naive: f_X(ln y)", "series": [S(naive, "crit", fill=True, label="φ(ln y)")],
         "vars": "area under the naive curve ≈ 1.65, not 1",
         "note": "**Y = eˣ with X standard normal.** The tempting answer substitutes x = ln y into the normal density. That curve is not a density: its area is about 1.65, because the transformation stretches some intervals and squeezes others, and the substitution ignores it."},
        {"label": "add the Jacobian 1/y", "series": [S(naive, "muted", dash=True, label="φ(ln y)"), S(right, "good", fill=True, label="φ(ln y) / y")],
         "vars": "f_Y(y) = f_X(ln y) · |d(ln y)/dy| = φ(ln y) / y",
         "note": "**Multiply by |dx/dy| = 1/y.** An interval of width dy near y corresponds to an interval of width dy/y in x, so the probability it holds is f_X(ln y) · dy/y. The corrected curve has area exactly 1: it is the **log-normal** density, with its peak at e⁻¹ = 0.37, not at e⁰ = 1."},
    ]
    return PLOT("Why a transformed density needs the Jacobian", "The density of Y = eˣ for standard normal X. Step through: the naive substitution, then the correction.",
                fr, xlim=[0, 6], ylim=[0, 0.75], xlabel="y", ylabel="density", hint="Two steps")


blocks = [
    H2("01", "double", "Double integrals and joint densities"),
    P("Two random variables measured together, such as height and weight or a user's sessions and spend, have a **joint density** f(x, y). Probabilities are volumes under its surface, so they need a **double integral** over a region of the plane:"),
    MATH(r"P\big((X,Y) \in A\big) = \iint_A f(x,y)\,dx\,dy, \qquad \iint_{\mathbb{R}^2} f(x,y)\,dx\,dy = 1"),
    P("A double integral is computed as an **iterated integral**: integrate over one variable with the other held fixed, then integrate the result over the other. **Fubini's theorem** says the order does not matter when f is non-negative or absolutely integrable, which covers every density. Only the limits change with the order, and getting them right means drawing the region first."),
    region_plot(),
    code("The same double integral, symbolically and numerically", """
        import sympy as sp
        from scipy import integrate

        x, y = sp.symbols("x y", nonnegative=True)
        f = x + y
        print("total mass:      ", sp.integrate(f, (y, 0, 1), (x, 0, 1)))
        print("P(X + Y < 1):    ", sp.integrate(f, (y, 0, 1 - x), (x, 0, 1)))
        print("y first, then x: ", sp.integrate(f, (x, 0, 1 - y), (y, 0, 1)))

        # scipy.dblquad integrates func(y, x): the inner variable comes first
        val, err = integrate.dblquad(lambda yy, xx: xx + yy, 0, 1, 0, lambda xx: 1 - xx)
        print(f"dblquad:          {val:.10f}")
    """),
    H2("02", "marginal", "Marginals, expectations and covariance"),
    P("Integrating a joint density over one variable leaves the **marginal** density of the other: f_X(x) = ∫ f(x, y) dy. It is the continuous version of adding across a row of a contingency table. Expectations of any function of both variables are double integrals, which is how covariance is defined (lesson 3.7):"),
    MATH(r"f_X(x) = \int f(x,y)\,dy \qquad E[g(X,Y)] = \iint g(x,y)\,f(x,y)\,dx\,dy \qquad \operatorname{Cov}(X,Y) = E[XY] - E[X]\,E[Y]"),
    code("Marginals and covariance from the joint density f(x, y) = x + y", """
        import sympy as sp

        x, y = sp.symbols("x y", nonnegative=True)
        f = x + y
        fX = sp.integrate(f, (y, 0, 1))
        EX = sp.integrate(x * fX, (x, 0, 1))
        EY = sp.integrate(y * sp.integrate(f, (x, 0, 1)), (y, 0, 1))
        EXY = sp.integrate(x * y * f, (x, 0, 1), (y, 0, 1))
        print("marginal f_X(x) =", fX)
        print("E[X] =", EX, " E[Y] =", EY, " E[XY] =", EXY)
        print("Cov(X, Y) =", EXY - EX * EY)
        print("independent?  f == f_X * f_Y:", sp.simplify(f - fX * fX.subs(x, y)) == 0)
    """),
    P("The covariance is −1/144: slightly negative. The density x + y is not the product of its marginals (x + ½)(y + ½), so X and Y are dependent. The conditional mean shows the direction: E[Y | X = x] = (x/2 + ⅓)/(x + ½), which falls from 0.667 at x = 0 to 0.556 at x = 1, so a larger X goes with a slightly smaller Y on average."),
    H2("03", "change", "Change of variables and the Jacobian"),
    P("Substitution in one dimension (lesson 2.8) has a multi-dimensional version, and it is how statistics derives the density of a transformed variable. When you change variables, a small region changes size, and the **Jacobian** is the factor that records by how much. In one dimension, if Y = g(X) with g monotone, then:"),
    MATH(r"f_Y(y) = f_X\big(g^{-1}(y)\big)\,\left|\frac{d g^{-1}(y)}{dy}\right|"),
    jacobian_plot(),
    P("In two dimensions the factor is the absolute **determinant of the Jacobian matrix** of partial derivatives, which is the factor by which the transformation scales area (lesson 1.2). The most famous use is the Gaussian integral. Its square is a double integral, and switching to polar coordinates, x = r cos θ and y = r sin θ with Jacobian determinant r, makes it solvable:"),
    MATH(r"\left(\int_{-\infty}^{\infty} e^{-x^2/2}dx\right)^2 = \iint e^{-(x^2+y^2)/2}\,dx\,dy = \int_0^{2\pi}\!\!\int_0^\infty e^{-r^2/2}\,r\,dr\,d\theta = 2\pi \cdot 1"),
    P("So the integral is √(2π), which is exactly the constant that makes the normal density integrate to 1. The extra r from the Jacobian is what makes the inner integral solvable by the substitution u = r²/2."),
    code("Checking both Jacobian results", """
        import numpy as np
        import sympy as sp
        from scipy import integrate, stats

        r, th = sp.symbols("r theta", positive=True)
        polar = sp.integrate(sp.exp(-r**2 / 2) * r, (r, 0, sp.oo), (th, 0, 2 * sp.pi))
        print("polar double integral:", polar, "  so the 1-D integral is sqrt(2*pi) =", sp.sqrt(polar))

        phi = stats.norm.pdf
        naive, _ = integrate.quad(lambda y: phi(np.log(y)), 0, np.inf)
        right, _ = integrate.quad(lambda y: phi(np.log(y)) / y, 0, np.inf)
        print(f"area of phi(ln y): {naive:.4f}   area of phi(ln y)/y: {right:.4f}")
        print("matches scipy lognorm:", np.allclose(phi(np.log(2.5)) / 2.5, stats.lognorm(s=1).pdf(2.5)))
    """),
    CALLOUT("trap", "Transforming a density is not substituting into it",
            "If X has density f_X and Y = g(X), then f_Y(y) is **not** f_X(g⁻¹(y)). You must multiply by |dg⁻¹/dy|, or the result does not integrate to 1 and every probability computed from it is wrong. The same error appears in two dimensions when a model is reparameterised, for example when a prior placed on σ is converted to a prior on log σ: without the Jacobian, the prior silently changes shape. Check any derived density by confirming its integral is 1, which the code above does in one line."),
    H2("04", "dims", "Integrating in many dimensions"),
    P("Statistical models often need integrals over dozens or thousands of variables: a posterior expectation, a likelihood with random effects, an expected loss over many inputs. Grid-based methods fail there because the number of grid points grows as kᵈ. Monte Carlo integration replaces the grid with random draws, and its error shrinks like 1/√n whatever the dimension (lesson 2.8)."),
    P("High-dimensional space is also strange in ways that matter for intuition. The fraction of a cube occupied by its inscribed ball shrinks towards zero as the dimension grows, so almost all of the volume of a high-dimensional cube lies in its corners, far from the centre. That is one face of the **curse of dimensionality**, and the reason nearest-neighbour methods degrade with many features."),
    code("The ball inside the cube, estimated by Monte Carlo", """
        import math
        import numpy as np

        rng = np.random.default_rng(7)
        n = 1_000_000
        print(f"{'d':>3} {'Monte Carlo':>12} {'exact':>12}")
        for d in (2, 3, 5, 10, 20):
            pts = rng.uniform(-1, 1, size=(n, d))
            frac = np.mean(np.sum(pts ** 2, axis=1) <= 1)
            exact = math.pi ** (d / 2) / math.gamma(d / 2 + 1) / 2 ** d
            print(f"{d:>3} {frac:>12.6f} {exact:>12.2e}")
    """),
    P("In 2 dimensions the disc covers π/4 ≈ 0.785 of the square, and the Monte Carlo estimate also gives π itself to about three digits. By 10 dimensions the ball covers 0.25% of the cube, and by 20 dimensions the exact fraction is 2.5 × 10⁻⁸: a million random points find no hits at all. Estimating a tiny probability this way needs a better method, such as importance sampling, which concentrates the draws where the integrand matters."),
    CALLOUT("insight", "Marginalising is integrating",
            "Whenever a formula has a variable you do not care about, the standard move is to integrate it out. A marginal density, a predictive distribution that averages over parameter uncertainty, and a model evidence in Bayesian statistics are all integrals over the nuisance variable. When the integral has no closed form, that is exactly where sampling methods such as MCMC come in."),
    EX("The density of a squared standard normal", "advanced", 25,
       ["Let X ~ N(0, 1) and Y = X². Derive the density of Y, identify the distribution, and confirm it numerically."],
       ["Write P(Y ≤ y) = P(−√y ≤ X ≤ √y) in terms of Φ, the standard normal CDF",
        "Differentiate with respect to y to get f_Y(y), using the chain rule",
        "Show the result integrates to 1, and identify it as a chi-square distribution with 1 degree of freedom",
        "Compare your formula with scipy.stats.chi2(1).pdf, and with a histogram of simulated squares"],
       "X² is not one-to-one, so work with the CDF instead of the one-dimensional formula: both x = √y and x = −√y map to y. d/dy √y = 1/(2√y).",
       solution("chi2_1.py", """
           import numpy as np
           from scipy import integrate, stats

           phi = stats.norm.pdf
           f_Y = lambda y: phi(np.sqrt(y)) / np.sqrt(y)          # derived below

           total, _ = integrate.quad(f_Y, 0, np.inf)
           ys = np.array([0.1, 0.5, 1.0, 2.0, 4.0])
           print(f"integral of f_Y: {total:.6f}")
           print("f_Y(y):      ", np.round(f_Y(ys), 6))
           print("chi2(1).pdf: ", np.round(stats.chi2(1).pdf(ys), 6))

           rng = np.random.default_rng(0)
           y = rng.standard_normal(2_000_000) ** 2
           counts, edges = np.histogram(y, bins=[0.9, 1.1])
           print(f"P(0.9 < Y < 1.1): simulated {counts[0] / y.size:.5f}   "
                 f"integral {integrate.quad(f_Y, 0.9, 1.1)[0]:.5f}")
       """, [P("**Derivation.** F_Y(y) = P(−√y ≤ X ≤ √y) = Φ(√y) − Φ(−√y) for y > 0. Differentiating with the chain rule: f_Y(y) = φ(√y) · 1/(2√y) + φ(−√y) · 1/(2√y) = φ(√y)/√y, using the symmetry φ(−z) = φ(z). Written out, f_Y(y) = e^(−y/2) / √(2πy)."),
             P("**Identification.** That is the chi-square density with 1 degree of freedom, and the values match SciPy's exactly. The two branches ±√y each contribute 1/(2√y), which is why the factor of 2 disappears; forgetting one branch gives a curve with area ½."),
             P("The density is infinite at y = 0 but still integrates to 1: the singularity 1/√y is integrable, as ∫₀¹ y^(−1/2) dy = 2 shows. Lesson 3.10 builds the rest of the chi-square family from sums of squared normals.")])),
    CALLOUT("scenario", "Incident: a reparameterised prior that changed the answer",
            "**Symptom.** A Bayesian model of server failure rates gave noticeably different posterior estimates after an engineer rewrote it to sample log λ instead of λ, a change meant only to help the sampler. Nothing else in the model had changed.",
            "**Mechanism.** The original model put a uniform prior on λ over (0, 10). The rewrite put a uniform prior on log λ, believing it to be the same prior expressed on a new scale. It is not: by the change-of-variables formula, a uniform prior on log λ corresponds to a density proportional to 1/λ on λ, which puts far more weight near zero.",
            "**Fix.** The model kept the log-scale parameter for sampling efficiency but added the log-Jacobian term, log λ, to the log density, so the implied prior on λ was the original uniform one. Many probabilistic programming languages add this term automatically for built-in transforms, but not for transforms written by hand."),
]

L = lesson(
    "2.9",
    lede="As soon as two variables are measured together, probabilities become volumes and expectations become double integrals. **This lesson computes double integrals as slices, uses them to get marginals and covariances from a joint density, and introduces the Jacobian, the correction that makes a transformed density integrate to 1.** It closes with why grids fail in high dimensions and simulation does not.",
    objectives=["Set up and evaluate a double integral over a region, in either order",
                "Compute marginal densities, expectations and covariance from a joint density",
                "Transform a density with the one-dimensional change-of-variables formula",
                "Use a Jacobian determinant, including the polar-coordinates proof of the Gaussian integral",
                "Explain why Monte Carlo integration scales to high dimensions and grids do not"],
    prerequisites=["2.8"],
    blocks=blocks,
    takeaways=["A joint density's probabilities are **volumes**: ∬_A f(x, y) dx dy.",
               "Evaluate as an iterated integral; **draw the region** to get the limits. Fubini: either order works for densities.",
               "Integrate out a variable to get a **marginal**: f_X(x) = ∫ f(x, y) dy.",
               "Cov(X, Y) = E[XY] − E[X]E[Y], with E[XY] a double integral. Independence means f = f_X · f_Y.",
               "Transforming a density needs the Jacobian: **f_Y(y) = f_X(g⁻¹(y)) |dg⁻¹/dy|**.",
               "In 2-D the factor is |det J|; polar coordinates give ∫ e^(−x²/2) dx = √(2π).",
               "Check any derived density by confirming it integrates to 1.",
               "Grids cost kᵈ points; Monte Carlo error is ∝ 1/√n in any dimension.",
               "In high dimensions a cube's volume lies in its corners: the inscribed ball's share falls to almost nothing."],
    quiz=[Q("For a joint density on the unit square, what are the limits for P(Y < X), integrating y first?",
            ["y from 0 to 1, x from 0 to 1", "y from 0 to x, x from 0 to 1", "y from x to 1, x from 0 to 1", "y from 0 to 1, x from 0 to y"],
            1, "The region Y < X lies below the diagonal. For a fixed x, y runs from 0 up to x; then x runs over [0, 1]. Option three describes Y > X; option four has the inner limit depending on the outer variable the wrong way round."),
          Q("X ~ Uniform(0, 1) and Y = 2X. What is the density of Y on (0, 2)?",
            ["2 on (0, 2)", "1 on (0, 2)", "½ on (0, 2)", "y on (0, 2)"],
            2, "g⁻¹(y) = y/2 with |dg⁻¹/dy| = ½, so f_Y(y) = 1 · ½ = ½ on (0, 2). Stretching the interval by 2 must halve the height to keep the area at 1. Answer 1 forgets the Jacobian, and 2 multiplies by dg/dx instead of dividing."),
          Q("What is the Jacobian determinant for the change to polar coordinates, x = r cos θ, y = r sin θ?",
            ["1", "r", "r²", "cos θ sin θ"],
            1, "det [[cos θ, −r sin θ], [sin θ, r cos θ]] = r cos²θ + r sin²θ = r. A small polar cell of size dr × dθ has area r dr dθ, larger further from the origin."),
          Q("Why does Monte Carlo integration suit a 100-dimensional integral better than a grid?",
            ["It is exact in high dimensions", "Its error does not depend on d", "It needs no random numbers", "It uses fewer function evaluations per point"],
            1, "A grid with k points per axis needs k¹⁰⁰ evaluations. Monte Carlo's standard error is σ/√n whatever the dimension, although σ, the spread of the integrand, can itself be large.")],
    interview=[IQ("core", "How do you find the density of Y = g(X) from the density of X?",
                  "A strong answer gives the Jacobian formula, its reason, and the CDF method for non-monotone g.",
                  "If g is monotone and differentiable, f_Y(y) = f_X(g⁻¹(y)) · |d g⁻¹(y)/dy|. The derivative term accounts for how g stretches or squeezes intervals, so that probability, not density height, is preserved. If g is not one-to-one, such as X², I go through the CDF: write P(Y ≤ y) as a probability about X, then differentiate, adding a contribution from each branch. I would check the result integrates to 1."),
               IQ("core", "Derive the normalising constant of the normal distribution.",
                  "Interviewers want the squaring trick and the polar Jacobian.",
                  "Let I = ∫ e^(−x²/2) dx. Then I² = ∬ e^(−(x² + y²)/2) dx dy over the plane. In polar coordinates x² + y² = r² and dx dy = r dr dθ, so I² = ∫₀^(2π) ∫₀^∞ e^(−r²/2) r dr dθ. The inner integral is 1 by the substitution u = r²/2, so I² = 2π and I = √(2π). Dividing by it, and by σ after rescaling, gives the density 1/(σ√(2π)) e^(−(x−μ)²/(2σ²))."),
               IQ("advanced", "When you reparameterise a parameter in a Bayesian model, what happens to its prior?",
                  "A strong answer says the prior's density changes by the Jacobian, and gives an example.",
                  "A prior is a density, so it transforms with the Jacobian like any other. A uniform prior on σ becomes, on log σ, a density proportional to e^(log σ) = σ, which is not uniform. Conversely, uniform on log σ is proportional to 1/σ on σ. If you sample an unconstrained version for efficiency, you must add the log-Jacobian to the log density to keep the intended prior. Stan and PyMC do this automatically for their built-in constraints.")],
)

emit(L, "courses/maths/lessons/02_calculus/2.9.js", "Multiple Integrals and Change of Variables")
