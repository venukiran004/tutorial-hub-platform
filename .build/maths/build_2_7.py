"""Lesson 2.7 — Differentiation Rules and Curve Analysis."""
import math

from mk import (CALLOUT, DL, EX, H2, IQ, MATH, P, PLOT, Q, S, TABLE, UL, code, curve, emit, lesson, solution)


def secant_plot():
    f = lambda x: x * x
    base = curve(f, -0.5, 3.2, 60)
    fr = []
    for h in (2.0, 1.0, 0.5, 0.1):
        m = (f(1 + h) - f(1)) / h
        line = [[-0.5, round(f(1) + m * (-1.5), 4)], [3.2, round(f(1) + m * 2.2, 4)]]
        fr.append({"label": f"h = {h:g}", "series": [S(base, "accent", label="f(x) = x²"), S(line, "warn", label=f"secant, slope {m:g}")],
                   "points": [{"x": 1, "y": 1, "tone": "good", "label": "(1, 1)"}, {"x": 1 + h, "y": round(f(1 + h), 4), "tone": "warn", "label": f"(1 + h, {f(1 + h):g})"}],
                   "vars": f"[f(1 + h) − f(1)] / h = ({f(1 + h):g} − 1) / {h:g} = {m:g}",
                   "note": {2.0: "**The secant through x = 1 and x = 1 + h.** Its slope is the average rate of change over the interval: (9 − 1)/2 = 4. That is too steep, because the curve bends upward between the two points.",
                            1.0: "**Halve h.** The second point slides towards the first and the slope falls to 3. Algebra shows why: [(1 + h)² − 1]/h = (2h + h²)/h = 2 + h.",
                            0.5: "**h = 0.5 gives slope 2.5.** The formula 2 + h says the slope is always h above 2, so the gap shrinks exactly as fast as h does.",
                            0.1: "**h = 0.1 gives 2.1, and the limit as h → 0 is 2.** The secant has become the tangent. That limit is the derivative, f′(1) = 2, and the power rule gives the same thing: f′(x) = 2x."}[h]})
    return PLOT("From secant to tangent: the derivative from first principles", "Step through as h shrinks. The secant's slope is the average rate of change; its limit is the derivative.",
                fr, xlim=[-0.5, 3.2], ylim=[-1, 10], xlabel="x", ylabel="f(x)", hint="Four steps")


def normal_shape_plot():
    phi = lambda x: math.exp(-x * x / 2) / math.sqrt(2 * math.pi)
    d1 = lambda x: -x * phi(x)
    d2 = lambda x: (x * x - 1) * phi(x)
    F, D1, D2 = curve(phi, -3.5, 3.5, 90), curve(d1, -3.5, 3.5, 90), curve(d2, -3.5, 3.5, 90)
    fr = [
        {"label": "f(x)", "series": [S(F, "accent", label="f(x)")],
         "note": "**The standard normal density** f(x) = e^(−x²/2)/√(2π). Curve analysis finds its features from derivatives alone: where it peaks, and where it changes from bending down to bending up."},
        {"label": "f′(x): the slope", "series": [S(F, "muted", label="f(x)"), S(D1, "warn", label="f′(x) = −x f(x)")],
         "points": [{"x": 0, "y": 0, "tone": "good", "label": "f′(0) = 0"}],
         "note": "**The first derivative**, by the chain rule: f′(x) = −x f(x). It is positive for x < 0 (rising), negative for x > 0 (falling) and zero only at x = 0. One critical point, where the slope changes from + to −: a **maximum**, at the mean."},
        {"label": "f″(x): the bending", "series": [S(F, "muted", label="f(x)"), S(D2, "violet", label="f″(x) = (x² − 1) f(x)")],
         "vlines": [{"x": -1, "tone": "violet", "label": "x = −1"}, {"x": 1, "tone": "violet", "label": "x = 1"}],
         "note": "**The second derivative**, by the product rule: f″(x) = (x² − 1) f(x). It is negative between −1 and 1 (concave, bending down) and positive outside (convex, bending up). It changes sign at x = ±1: the **inflection points**."},
        {"label": "read the shape", "series": [S(F, "accent", label="f(x)")],
         "points": [{"x": 0, "y": round(phi(0), 4), "tone": "good", "label": "max at μ"}, {"x": -1, "y": round(phi(1), 4), "tone": "violet", "label": "μ − σ"}, {"x": 1, "y": round(phi(1), 4), "tone": "violet", "label": "μ + σ"}],
         "note": "**The standard deviation is where the bell changes curvature.** For N(μ, σ²) the same calculation puts the inflection points at μ ± σ, which is a way to read σ off any bell-shaped plot: it is the distance from the peak to where the shoulders stop curving down."},
    ]
    return PLOT("Curve analysis of the normal density", "Step through f, its slope f′ and its curvature f″. Each feature of the bell is a sign change in one derivative.",
                fr, xlim=[-3.5, 3.5], ylim=[-0.3, 0.45], xlabel="x", ylabel="value", hint="Four steps")


def loglik_plot():
    n, k = 20, 7
    ll = lambda p: k * math.log(p) + (n - k) * math.log(1 - p)
    L = curve(ll, 0.03, 0.85, 90)
    tang = [[0.2, round(ll(0.35), 4)], [0.5, round(ll(0.35), 4)]]
    fr = [
        {"label": "log-likelihood", "series": [S(L, "accent", label="ℓ(p)")],
         "note": f"**ℓ(p) = 7 ln p + 13 ln(1 − p)**, the log-likelihood of seeing 7 successes in 20 independent trials if the success probability is p. Each value of p gets a score; the best-supported p is where ℓ is highest."},
        {"label": "set ℓ′(p) = 0", "series": [S(L, "accent", label="ℓ(p)"), S(tang, "good", label="slope 0")],
         "points": [{"x": 0.35, "y": round(ll(0.35), 4), "tone": "good", "label": "p̂ = 0.35"}],
         "vars": "ℓ′(p) = 7/p − 13/(1 − p) = 0  ⇒  p̂ = 7/20",
         "note": "**At the maximum the tangent is flat.** Differentiating with the log rule gives ℓ′(p) = 7/p − 13/(1 − p). Setting it to zero and solving: 7(1 − p) = 13p, so p̂ = 7/20 = 0.35, the observed proportion. This is maximum likelihood estimation (lesson 5.2)."},
        {"label": "check ℓ″ < 0", "series": [S(L, "accent", label="ℓ(p)")],
         "points": [{"x": 0.35, "y": round(ll(0.35), 4), "tone": "good", "label": "ℓ″(0.35) = −87.9"}],
         "note": "**The second-derivative test confirms a maximum.** ℓ″(p) = −7/p² − 13/(1 − p)², negative for every p, so ℓ is concave and the critical point is the global maximum. The size of ℓ″ also matters: its reciprocal gives the variance of p̂, so sharper curvature means a more precise estimate."},
    ]
    return PLOT("A likelihood maximised by calculus", "The same rules, applied to the log-likelihood of 7 successes in 20 trials.",
                fr, xlim=[0, 0.9], ylim=[-30, -12], xlabel="p", ylabel="ℓ(p)", hint="Three steps")


blocks = [
    H2("01", "first", "The derivative from first principles"),
    P("Lesson 2.1 introduced the derivative as the slope of the best local straight line. This lesson derives the rules that compute it, so that you can differentiate any formula in this course by hand, then uses derivatives to read the shape of a curve and to find maxima. Start with the definition, the limit of the slope of a secant line as its two points merge:"),
    MATH(r"f'(x) = \lim_{h \to 0} \frac{f(x+h) - f(x)}{h}"),
    secant_plot(),
    P("A function must be **continuous** at x to be differentiable there: no jumps or gaps, so that f(x + h) → f(x) as h → 0. Continuity is not enough on its own. |x| is continuous at 0 but has a corner, and the limit gives −1 from the left and +1 from the right, so no single derivative exists (lesson 2.1 discusses what frameworks do there)."),
    H2("02", "rules", "The rules, each derived once"),
    P("Every rule comes from the definition. Deriving each one once means you never have to trust a memorised formula, and you can rebuild any rule you forget."),
    TABLE(["Rule", "Statement", "Where it comes from"],
          [["Power", "d/dx xⁿ = n xⁿ⁻¹", "Expand (x + h)ⁿ = xⁿ + n xⁿ⁻¹ h + (terms in h²); divide by h and let h → 0"],
           ["Constant multiple and sum", "(c f + g)′ = c f′ + g′", "Limits split over sums and constants factor out, like Σ in lesson 0.3"],
           ["Product", "(f g)′ = f′ g + f g′", "Add and subtract f(x + h)g(x) in the numerator, then split it into two limits"],
           ["Quotient", "(f/g)′ = (f′ g − f g′)/g²", "Write f/g = f · g⁻¹ and use the product and chain rules"],
           ["Chain", "(f ∘ g)′ = f′(g(x)) · g′(x)", "Sensitivities multiply through a composition (lesson 2.1)"],
           ["Exponential", "d/dx eˣ = eˣ", "eˣ⁺ʰ − eˣ = eˣ(eʰ − 1), and (eʰ − 1)/h → 1 (lesson 0.5)"],
           ["Logarithm", "d/dx ln x = 1/x", "ln is the inverse of exp: differentiate e^(ln x) = x with the chain rule"]],
          caption="Seven rules cover every function in this course. With the chain rule, eᵍ⁽ˣ⁾ differentiates to g′(x) eᵍ⁽ˣ⁾ and ln g(x) to g′(x)/g(x)."),
    P("**Worked example, the normal density.** f(x) = c · e^(−x²/2) with c = 1/√(2π). The chain rule with g(x) = −x²/2 and g′(x) = −x gives f′(x) = c · e^(−x²/2) · (−x) = −x f(x). Differentiating again with the product rule: f″(x) = −f(x) − x f′(x) = −f(x) + x² f(x) = (x² − 1) f(x)."),
    code("Checking the rules with SymPy and with a numerical derivative", """
        import sympy as sp

        x = sp.symbols("x", real=True)
        f = sp.exp(-x**2 / 2) / sp.sqrt(2 * sp.pi)
        print("f'  =", sp.simplify(sp.diff(f, x) / f), "* f")
        print("f'' =", sp.factor(sp.simplify(sp.diff(f, x, 2) / f)), "* f")

        g = x**3 * sp.log(x)
        print("product rule:", sp.diff(g, x), " ->", sp.factor(sp.diff(g, x)))
        q = sp.exp(x) / (1 + sp.exp(x))
        print("quotient rule (sigmoid):", sp.simplify(sp.diff(q, x) - q * (1 - q)) == 0)

        import math
        fn = lambda t: t**3 * math.log(t)
        h, t0 = 1e-5, 2.0
        numeric = (fn(t0 + h) - fn(t0 - h)) / (2 * h)
        exact = 3 * t0**2 * math.log(t0) + t0**2
        print(f"central difference at 2: {numeric:.8f}   exact 3x^2 ln x + x^2: {exact:.8f}")
    """),
    P("SymPy confirms the hand derivation: f′ = −x f and f″ = (x − 1)(x + 1) f. The central difference [f(x + h) − f(x − h)]/2h agrees with the exact product-rule derivative to about eight digits. It is the standard way to **check** a hand-derived gradient, and lesson 2.6 explains why it is more accurate than the one-sided version."),
    H2("03", "partial", "Partial and higher-order derivatives"),
    P("A function of several variables has a **partial derivative** for each one: differentiate with respect to that variable and treat the others as constants. For the squared error of a line, L(a, b) = Σ(yᵢ − a − bxᵢ)², the partial derivatives are ∂L/∂a = −2Σ(yᵢ − a − bxᵢ) and ∂L/∂b = −2Σxᵢ(yᵢ − a − bxᵢ). Setting both to zero gives the least-squares equations of lesson 6.5. Collecting all the partials gives the **gradient**, the subject of lesson 2.2."),
    P("Differentiating again gives **higher-order derivatives**. The second derivative f″ measures how the slope changes, which is the **curvature**: f″ > 0 means the curve bends up (convex), f″ < 0 means it bends down (concave). Higher derivatives appear in Taylor series (lesson 0.5) and, through the second derivative of a log-likelihood, in every standard error."),
    P("**Implicit differentiation** handles curves not written as y = f(x). Differentiate both sides of the equation with respect to x, treating y as a function of x, then solve for dy/dx. For the circle x² + y² = 1: 2x + 2y · dy/dx = 0, so dy/dx = −x/y. The same move differentiates a constraint in Lagrange-multiplier problems (lesson 2.5)."),
    H2("04", "shape", "Reading a curve's shape from its derivatives"),
    P("Two derivatives tell you almost everything about the shape of a smooth function, which is how you find the mode of a density, the maximum of a likelihood, or the minimum of a loss without plotting anything."),
    DL(("Critical point", "A point where f′(x) = 0 (or does not exist). Every interior maximum or minimum is a critical point, but not every critical point is one: x³ has f′(0) = 0 and keeps rising."),
       ("First-derivative test", "If f′ changes from + to − at a critical point, it is a local maximum; from − to +, a local minimum; no sign change, neither."),
       ("Second-derivative test", "At a critical point, f″ < 0 means a local maximum, f″ > 0 a local minimum. f″ = 0 is inconclusive."),
       ("Inflection point", "Where f″ changes sign, so the curve switches between bending up and bending down."),
       ("Global vs local", "On a closed interval, compare the critical points with the endpoints. A function that is concave everywhere has at most one maximum, and it is global (lesson 2.4).")),
    normal_shape_plot(),
    CALLOUT("trap", "f′(x) = 0 does not mean you found a maximum",
            "Setting a derivative to zero finds critical points: maxima, minima and flat points alike. A likelihood equation can have several solutions, and a numerical optimiser stops at whichever it meets first. Always check the second derivative (or the concavity of the whole function), and on a bounded parameter such as a probability, check the endpoints too: with 0 successes in 20 trials, ℓ(p) = 20 ln(1 − p) has no critical point inside (0, 1), and the maximum is at the boundary, p̂ = 0."),
    H2("05", "mle", "Calculus at work: maximising a likelihood"),
    P("Maximum likelihood estimation (lesson 5.2) is curve analysis applied to the log-likelihood. With 7 successes in 20 independent trials, the log-likelihood of success probability p is ℓ(p) = 7 ln p + 13 ln(1 − p). The log rule and the chain rule do all the work:"),
    MATH(r"\ell'(p) = \frac{7}{p} - \frac{13}{1-p} = 0 \;\Longrightarrow\; 7(1-p) = 13p \;\Longrightarrow\; \hat{p} = \frac{7}{20} = 0.35 \qquad \ell''(p) = -\frac{7}{p^2} - \frac{13}{(1-p)^2} < 0"),
    loglik_plot(),
    code("The same maximum, found three ways", """
        import numpy as np
        import sympy as sp
        from scipy.optimize import minimize_scalar

        n, k = 20, 7
        p = sp.symbols("p", positive=True)
        ell = k * sp.log(p) + (n - k) * sp.log(1 - p)
        crit = sp.solve(sp.diff(ell, p), p)
        curv = sp.diff(ell, p, 2).subs(p, crit[0])
        print("calculus: p_hat =", crit, " second derivative =", sp.nsimplify(curv), "=", round(float(curv), 2))

        res = minimize_scalar(lambda q: -(k * np.log(q) + (n - k) * np.log(1 - q)),
                              bounds=(1e-9, 1 - 1e-9), method="bounded")
        print(f"numerical optimiser: {res.x:.6f}")

        grid = np.linspace(0.001, 0.999, 999)
        print(f"grid search: {grid[np.argmax(k * np.log(grid) + (n - k) * np.log(1 - grid))]:.3f}")
        print(f"standard error from curvature, 1/sqrt(-l''): {1 / np.sqrt(-float(curv)):.4f}"
              f"   formula sqrt(p(1-p)/n): {np.sqrt(0.35 * 0.65 / 20):.4f}")
    """),
    P("All three agree on 0.35, and the curvature gives something extra. The reciprocal of −ℓ″ at the maximum is the variance of the estimate, so 1/√87.9 = 0.1067 is its standard error, exactly the familiar √(p̂(1 − p̂)/n). **A sharply curved likelihood is a precise estimate**; a flat one is not. Lesson 5.2 develops this into Fisher information."),
    CALLOUT("insight", "Take the log before differentiating",
            "The likelihood p⁷(1 − p)¹³ can be differentiated directly with the product rule, but the result is messy. Its log turns the product into a sum, and the sum differentiates term by term. Because ln is increasing, the maximiser is the same. Every MLE derivation in practice starts with \"take logs\"."),
    EX("The maximum likelihood estimate of an exponential rate", "core", 20,
       ["Waiting times x₁, …, xₙ are modelled as independent exponentials with density λe^(−λx). Derive the MLE of λ by calculus, confirm it is a maximum, and check it numerically."],
       ["Write the log-likelihood ℓ(λ) = n ln λ − λ Σxᵢ, starting from the product of densities",
        "Differentiate, set ℓ′(λ) = 0, and solve for λ̂",
        "Show ℓ″(λ) < 0 for all λ > 0, and say what that guarantees",
        "Check λ̂ against scipy.stats.expon.fit on simulated data with λ = 0.25, and compute the standard error from the curvature"],
       "ln of λe^(−λxᵢ) is ln λ − λxᵢ; summing over i gives n ln λ − λΣxᵢ. The curvature at λ̂ is −n/λ̂².",
       solution("exp_mle.py", """
           import numpy as np
           from scipy import stats

           rng = np.random.default_rng(42)
           lam_true, n = 0.25, 500
           x = rng.exponential(scale=1 / lam_true, size=n)

           lam_hat = n / x.sum()                       # = 1 / mean(x)
           curvature = -n / lam_hat ** 2               # l''(lam_hat)
           se = 1 / np.sqrt(-curvature)                # = lam_hat / sqrt(n)

           loc, scale = stats.expon.fit(x, floc=0)     # scipy fits the scale 1/lambda
           print(f"calculus: lambda_hat = {lam_hat:.4f}   scipy: {1 / scale:.4f}   true: {lam_true}")
           print(f"standard error from curvature: {se:.4f}")
       """, [P("**Derivation.** The likelihood is Πλe^(−λxᵢ) = λⁿ e^(−λΣxᵢ), so ℓ(λ) = n ln λ − λΣxᵢ. Then ℓ′(λ) = n/λ − Σxᵢ = 0 gives **λ̂ = n/Σxᵢ = 1/x̄**: the rate is the reciprocal of the mean waiting time."),
             P("**It is a maximum.** ℓ″(λ) = −n/λ² < 0 for every λ > 0, so ℓ is concave on the whole domain and the critical point is the unique global maximum. No other solution can exist."),
             P("**Check.** The calculus and SciPy agree, and both are close to the true 0.25 given the standard error. Note that SciPy parameterises the exponential by its scale 1/λ, and `floc=0` stops it from also fitting a shift: a convention difference that silently changes the answer if you forget it.")])),
    CALLOUT("scenario", "Incident: the optimiser that found the minimum",
            "**Symptom.** A custom fitting routine for a mixture model returned parameters with a log-likelihood far below that of a simple one-component model, which should be impossible because the mixture contains the simple model as a special case.",
            "**Mechanism.** The routine solved ℓ′(θ) = 0 with a root finder rather than maximising ℓ. The likelihood surface had several critical points, and from the default starting value the root finder converged to a saddle point between two components. The derivative was zero there, so the routine reported success.",
            "**Fix.** The team switched to a maximiser with several random starts, kept the best log-likelihood, and checked the Hessian at the answer: all eigenvalues negative, confirming a local maximum (lesson 2.2). They also added an assertion that the mixture's log-likelihood is at least that of the one-component fit."),
]

L = lesson(
    "2.7",
    lede="Lesson 2.1 explained what a derivative means. **This lesson supplies the rules that compute one, derives each from the limit definition, and puts them to work: reading the shape of a density from its first and second derivatives, and maximising a likelihood by setting a derivative to zero and checking the curvature.** Every derivative is confirmed symbolically with SymPy and numerically with a central difference.",
    objectives=["Compute a derivative from first principles as the limit of a secant slope",
                "Apply the power, product, quotient, chain, exponential and log rules, and derive each",
                "Compute partial, second-order and implicit derivatives",
                "Find critical points, classify them, and locate inflection points",
                "Derive a maximum likelihood estimate and its standard error by calculus"],
    prerequisites=["2.1", "0.5"],
    blocks=blocks,
    takeaways=["f′(x) is the limit of the secant slope [f(x + h) − f(x)]/h as h → 0.",
               "Differentiable implies continuous, not the reverse: |x| is continuous at 0 but has no derivative there.",
               "Seven rules cover everything: power, sum, **product**, **quotient**, **chain**, eˣ → eˣ, ln x → 1/x.",
               "Check a hand derivative with SymPy or a **central difference** [f(x + h) − f(x − h)]/2h.",
               "A partial derivative treats the other variables as constants; the gradient collects them.",
               "f′ = 0 finds **critical points**; f″ < 0 there means a maximum, f″ > 0 a minimum. Check endpoints too.",
               "Inflection points are where f″ changes sign; the normal density's are at **μ ± σ**.",
               "MLE: take logs, differentiate, set to zero, check ℓ″ < 0. The Bernoulli MLE is the sample proportion.",
               "**Curvature is precision**: 1/√(−ℓ″) at the maximum is the standard error of the estimate."],
    quiz=[Q("What is the derivative of x² eˣ?",
            ["2x · eˣ", "(x² + 1) eˣ", "(2x + x²) eˣ", "(2x + 1)² eˣ"],
            2, "By the product rule, (x²)′eˣ + x²(eˣ)′ = 2x eˣ + x² eˣ = (2x + x²)eˣ. Answer 2x · eˣ differentiates only the first factor; (2x + 1)² eˣ squares a wrong sum and still forgets the x² multiplying the derivative of eˣ; (x² + 1)eˣ differentiates only the second."),
          Q("At a critical point, f″(x₀) = 0. What can you conclude?",
            ["x₀ is a local maximum", "x₀ is a local minimum", "Nothing, on its own", "x₀ is an inflection point"],
            2, "The second-derivative test is inconclusive when f″ = 0. x⁴ (a minimum), −x⁴ (a maximum) and x³ (neither) all have f′(0) = f″(0) = 0. Use the first-derivative sign test or higher derivatives instead."),
          Q("For 12 successes in 40 trials, what is the maximum likelihood estimate of p?",
            ["0.25", "0.30", "0.40", "0.43"],
            1, "ℓ(p) = 12 ln p + 28 ln(1 − p); ℓ′ = 12/p − 28/(1 − p) = 0 gives p̂ = 12/40 = 0.30, the sample proportion. 0.43 is 12/28, the odds rather than the probability."),
          Q("Where are the inflection points of the N(5, 2²) density?",
            ["At 5 only", "At 3 and 7", "At 1 and 9", "At 4 and 6"],
            1, "The inflection points of a normal density are at μ ± σ = 5 ± 2. The peak at 5 is where f′ = 0, not where f″ changes sign; 1 and 9 are μ ± 2σ.")],
    interview=[IQ("foundation", "Derive the MLE of a Bernoulli parameter from k successes in n trials.",
                  "A strong answer takes logs, differentiates, solves, and checks the second derivative.",
                  "The likelihood is pᵏ(1 − p)ⁿ⁻ᵏ, so ℓ(p) = k ln p + (n − k) ln(1 − p). Then ℓ′(p) = k/p − (n − k)/(1 − p). Setting it to zero gives k(1 − p) = (n − k)p, so p̂ = k/n. ℓ″(p) = −k/p² − (n − k)/(1 − p)² is negative everywhere, so this is the global maximum. If k = 0 or k = n there is no interior critical point and the maximum is at the boundary, 0 or 1."),
               IQ("core", "How would you check that a hand-derived gradient is correct?",
                  "Interviewers want a central-difference gradient check, with sensible step size and tolerance.",
                  "Compare it with a numerical derivative: for each parameter, perturb it by ±h and compute [f(θ + h eᵢ) − f(θ − h eᵢ)]/2h. The central difference has error proportional to h², against h for the one-sided version. In float64, h around 10⁻⁵ to 10⁻⁶ balances truncation against rounding error. I would compare with a relative error |g − ĝ| / max(|g|, |ĝ|) and expect about 10⁻⁷ or better, test at random points, and avoid kinks such as ReLU at exactly 0."),
               IQ("core", "Why is the variance of an MLE related to the second derivative of the log-likelihood?",
                  "A strong answer connects curvature to how sharply the data pin down the parameter.",
                  "Near its maximum the log-likelihood is approximately a parabola, ℓ(θ̂) + ½ℓ″(θ̂)(θ − θ̂)², by a second-order Taylor expansion. A large negative ℓ″ means the likelihood falls off quickly as θ moves away from θ̂: the data rule out nearby values, so the estimate is precise. Asymptotically, Var(θ̂) ≈ 1/(−ℓ″(θ̂)), the inverse observed information. For a Bernoulli parameter that gives p̂(1 − p̂)/n.")],
)

emit(L, "courses/maths/lessons/02_calculus/2.7.js", "Differentiation Rules and Curve Analysis")
