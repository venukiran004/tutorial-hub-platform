"""Lesson 0.2 — Functions, Graphs and Inverses."""
import math

from mk import (CALLOUT, DL, EX, H2, IQ, MATH, P, PLOT, Q, S, TABLE, UL, code, curve, emit, lesson, solution)


def phi(x, mu=0.0, s=1.0):
    return math.exp(-0.5 * ((x - mu) / s) ** 2) / (s * math.sqrt(2 * math.pi))


def transform_plot():
    base = curve(phi, -5, 7, 72)
    shifted = curve(lambda x: phi(x, 2), -5, 7, 72)
    wide = curve(lambda x: phi(x, 2, 2), -5, 7, 72)
    fr = [
        {"label": "f(x)", "series": [S(base, "accent", fill=True, label="f(x)")],
         "points": [{"x": 0, "y": round(phi(0), 3), "label": f"peak {phi(0):.3f}"}],
         "note": "**The starting function**, the standard normal density f(x) = e^(−x²/2) / √(2π). Its peak is at x = 0 with height 0.399, and the area under it is 1."},
        {"label": "f(x − 2): shift right",
         "series": [S(base, "muted", dash=True, label="f(x)"), S(shifted, "accent", fill=True, label="f(x − 2)")],
         "vlines": [{"x": 2, "tone": "accent", "label": "x = 2"}],
         "note": "**Replacing x by x − 2 moves the graph 2 to the right.** It feels backwards, but the new function reaches the old peak's input, 0, only when x − 2 = 0, that is at x = 2. A mean μ enters every distribution this way, as x − μ."},
        {"label": "f((x − 2)/2)/2: stretch",
         "series": [S(shifted, "muted", dash=True, label="f(x − 2)"), S(wide, "accent", fill=True, label="½ f((x − 2)/2)")],
         "points": [{"x": 2, "y": round(phi(2, 2, 2), 3), "label": f"peak {phi(2, 2, 2):.3f}"}],
         "note": "**Dividing the input by 2 stretches the graph sideways by 2**; dividing the output by 2 halves its height. Doing both keeps the area at 1, which is why every density with scale σ has the form f((x − μ)/σ) / σ. The peak drops from 0.399 to 0.199."},
        {"label": "undo it: z = (x − μ)/σ",
         "series": [S(wide, "muted", dash=True, label="N(2, 2²)"), S(base, "good", fill=True, label="z-scale")],
         "note": "**Standardising is the inverse transformation.** z = (x − 2)/2 subtracts the shift and divides out the stretch, mapping N(2, 2²) back onto the standard normal. That is the whole reason one z-table serves every normal distribution."},
    ]
    return PLOT("Shifting and stretching a function", "Step through the two transformations that turn the standard normal into any normal, then the inverse transformation that turns it back.",
                fr, xlim=[-5, 7], ylim=[0, 0.45], xlabel="x", ylabel="density", hint="Four steps")


def loss_plot():
    sq = curve(lambda r: r * r, -3, 3, 60)
    ab = curve(abs, -3, 3, 60)
    d = 1.0
    hub = curve(lambda r: 0.5 * r * r if abs(r) <= d else d * (abs(r) - 0.5 * d), -3, 3, 60)
    fr = [
        {"label": "squared loss r²", "series": [S(sq, "accent", label="r²")],
         "note": "**A quadratic.** The penalty for a residual r = y − ŷ grows with its square: a residual of 3 costs 9, nine times a residual of 1. Large errors dominate, so one outlier can drag a fitted mean a long way."},
        {"label": "absolute loss |r|", "series": [S(sq, "muted", dash=True, label="r²"), S(ab, "warn", label="|r|")],
         "note": "**An absolute value**, a piecewise-linear function with a corner at 0. A residual of 3 costs only 3. The corner means it has no derivative at 0, which is why minimising it gives the median rather than a closed-form formula."},
        {"label": "Huber: a piecewise function", "series": [S(sq, "muted", dash=True, label="r²"), S(ab, "muted", dash=True, label="|r|"), S(hub, "good", label="Huber, δ = 1")],
         "vlines": [{"x": -1, "tone": "muted"}, {"x": 1, "tone": "muted", "label": "|r| = δ"}],
         "note": "**Huber loss is defined in two pieces**: ½r² inside |r| ≤ δ and δ(|r| − ½δ) outside. The pieces meet at |r| = δ with the same value and the same slope, so it is smooth like the square near 0 and grows only linearly like the absolute value far out."},
    ]
    return PLOT("Three loss functions, three function families", "Squared, absolute and Huber loss as functions of the residual. Step through to compare how hard each punishes a large error.",
                fr, xlim=[-3, 3], ylim=[0, 5], xlabel="residual r", ylabel="loss", hint="Three steps")


blocks = [
    H2("01", "function", "A function is a rule with a domain"),
    P("A **function** f takes each allowed input x and returns exactly one output f(x). The set of allowed inputs is the **domain**; the set of outputs it actually produces is the **range**. The same function can be written as a formula, a table, a graph or a piece of code, and in statistics you will use all four: a density is a formula, a frequency table is a table, a histogram is a graph, and `scipy.stats.norm.pdf` is code."),
    DL(("Domain", "The inputs the rule accepts. ln x needs x > 0; √x needs x ≥ 0; 1/x needs x ≠ 0; a probability-mass function accepts only the values the variable can take."),
       ("Range", "The outputs it produces. eˣ produces every positive number and nothing else; a CDF produces values in [0, 1]; a variance is always ≥ 0."),
       ("One output per input", "A rule that sends one x to two outputs is not a function. A circle x² + y² = 1 is not the graph of a function of x, because x = 0 gives y = 1 and y = −1.")),
    CALLOUT("trap", "Domain errors are silent in NumPy",
            "Plain Python raises a `ValueError` for `math.log(-1)` (Python 3.14 words it \"expected a positive input\"; older versions say \"math domain error\"). NumPy instead returns `nan`, prints a RuntimeWarning that is easy to miss, and carries on, so one bad value turns a whole mean into nan. When a statistic is suddenly nan, look for an input outside a function's domain: a log of 0 or a negative, a square root of a negative variance estimate, or a division by a zero count."),
    code("The same domain error, two behaviours", """
        import math
        import warnings
        import numpy as np

        try:
            math.log(-1)
        except ValueError as e:
            print("math.log(-1):", e)

        with warnings.catch_warnings(record=True) as w:
            warnings.simplefilter("always")
            v = np.log(np.array([1.0, 0.0, -1.0]))
        print("np.log([1, 0, -1]):", v)
        print("warnings raised:", [str(x.message) for x in w])
        print("mean of the result:", np.mean(v))
    """),
    H2("02", "families", "The function families statistics uses"),
    P("A handful of function families carry almost all of statistics. Recognising the family tells you the shape of the graph before you plot it."),
    TABLE(["Family", "Formula", "Shape", "Where it appears"],
          [["Linear", "a + bx", "straight line, slope b", "regression line, standardisation"],
           ["Quadratic", "ax² + bx + c", "parabola with one turning point", "squared-error loss, variance as a function of the centre"],
           ["Polynomial", "a₀ + a₁x + … + aₖxᵏ", "up to k − 1 turning points", "polynomial regression, Taylor approximations"],
           ["Rational", "p(x) / q(x)", "asymptotes where q(x) = 0", "odds p/(1 − p), the Cauchy density"],
           ["Exponential", "a · bˣ, e^(λx)", "always positive, constant growth ratio", "exponential decay, the normal density"],
           ["Logarithmic", "log x", "slow growth, x > 0 only", "log-likelihood, log transforms"],
           ["Absolute value", "|x|", "V shape, corner at 0", "absolute-error loss, the Laplace density"],
           ["Piecewise", "different rules on different intervals", "may have corners or jumps", "Huber loss, ReLU, CDFs of discrete variables"]],
          caption="The family fixes the shape. A quadratic with a > 0 always has exactly one minimum, which is why least squares always has a closed-form answer."),
    P("Quadratics deserve a closer look because **squared error is a quadratic in the prediction**. A quadratic ax² + bx + c with a > 0 has its minimum at the vertex x = −b/(2a), found by completing the square:"),
    MATH(r"ax^2 + bx + c = a\left(x + \frac{b}{2a}\right)^2 + c - \frac{b^2}{4a} \quad\Longrightarrow\quad x_{\min} = -\frac{b}{2a}"),
    P("Apply that to the total squared distance from data points xᵢ to a single number c. Expanding Σ(xᵢ − c)² gives n·c² − 2c·Σxᵢ + Σxᵢ², a quadratic in c with a = n and b = −2Σxᵢ, so its minimum is at c = 2Σxᵢ / (2n) = **the mean**. The mean is the number that minimises squared error; no calculus is needed to see it."),
    loss_plot(),
    code("The mean minimises squared loss, the median minimises absolute loss", """
        import numpy as np

        x = np.array([2.0, 3.0, 3.0, 4.0, 18.0])      # one outlier
        grid = np.linspace(0, 20, 20001)               # candidate centres c, step 0.001
        sq = ((x[:, None] - grid) ** 2).sum(axis=0)
        ab = np.abs(x[:, None] - grid).sum(axis=0)

        print(f"mean   {x.mean():.3f}   argmin of squared loss  {grid[sq.argmin()]:.3f}")
        print(f"median {np.median(x):.3f}   argmin of absolute loss {grid[ab.argmin()]:.3f}")
    """),
    P("The outlier 18 pulls the mean to 6.0, larger than four of the five points, while the median stays at 3.0. The two centres are not rival definitions of \"typical\"; they are the minimisers of two different loss functions, and choosing one is choosing how much a large error should cost."),
    H2("03", "transform", "Transformations: shift, stretch, reflect"),
    P("Four operations change a graph in predictable ways, and they are how every location-scale family of distributions is built from one standard shape:"),
    UL("**f(x − h)** shifts the graph h to the right. **f(x) + k** shifts it up by k.",
       "**f(x / s)** stretches it sideways by a factor s; **a · f(x)** stretches it vertically by a.",
       "**f(−x)** reflects it in the vertical axis; **−f(x)** reflects it in the horizontal axis."),
    transform_plot(),
    H2("04", "inverse", "Composition and inverse functions"),
    P("**Composition** chains functions: (g ∘ f)(x) = g(f(x)) applies f first, then g. A neural network is a long composition, and a z-score is the composition of \"subtract μ\" and \"divide by σ\"."),
    P("An **inverse** f⁻¹ undoes f: f⁻¹(f(x)) = x. It exists only when f is **one-to-one**, giving different outputs for different inputs; on a graph, every horizontal line crosses the curve at most once. x² is not one-to-one on all reals (2 and −2 both give 4), so √x is its inverse only on x ≥ 0. Two pairs of inverses run through all of statistics:"),
    DL(("Sigmoid and logit", "σ(z) = 1 / (1 + e⁻ᶻ) maps any real z to a probability in (0, 1); its inverse logit(p) = ln(p / (1 − p)) maps a probability back to the log-odds. Logistic regression models the logit as a linear function (lesson 6.6)."),
       ("CDF and quantile function", "A continuous CDF F(x) = P(X ≤ x) maps a value to a probability; its inverse F⁻¹(p) maps a probability back to a value. F⁻¹(0.975) = 1.96 for the standard normal is the critical value every 95% interval uses. SciPy calls F⁻¹ `ppf`.")),
    code("Inverse pairs, checked by round trip", """
        import numpy as np
        from scipy.stats import norm

        z = np.array([-4.0, -1.0, 0.0, 2.5])
        p = 1 / (1 + np.exp(-z))                 # sigmoid
        back = np.log(p / (1 - p))               # logit
        print("sigmoid:", np.round(p, 4))
        print("logit(sigmoid(z)) == z:", np.allclose(back, z))

        print(f"F(1.96) = {norm.cdf(1.96):.4f}")
        print(f"F^-1(0.975) = {norm.ppf(0.975):.4f}")
    """),
    P("The quantile function has a practical use: **inverse-transform sampling**. If U is uniform on (0, 1), then F⁻¹(U) has CDF F. For the exponential distribution, F(x) = 1 − e^(−λx), and solving p = 1 − e^(−λx) for x gives F⁻¹(p) = −ln(1 − p) / λ, so a uniform random number generator is all you need to sample it."),
    code("Sampling an exponential from uniforms", """
        import numpy as np

        rng = np.random.default_rng(0)
        lam = 0.5
        u = rng.uniform(size=200_000)
        x = -np.log(1 - u) / lam                 # the inverse CDF applied to U

        print(f"sample mean {x.mean():.4f}   theory 1/lambda = {1 / lam:.4f}")
        print(f"P(X <= 2): sample {np.mean(x <= 2):.4f}   theory {1 - np.exp(-lam * 2):.4f}")
    """),
    H2("05", "solve", "Equations and inequalities"),
    P("Solving for a quantity is the algebra behind every sample-size and critical-value calculation. Equations are solved by applying the same inverse operation to both sides. Inequalities work the same way with one extra rule: **multiplying or dividing by a negative number reverses the inequality**, and so does applying a decreasing function such as x ↦ 1/x on positive numbers."),
    P("Worked example: how many observations make the margin of error of a mean at most E = 0.5, if σ = 4 and you use z = 1.96? The margin is z·σ/√n, so:"),
    MATH(r"\frac{1.96 \times 4}{\sqrt{n}} \le 0.5 \;\Longleftrightarrow\; \sqrt{n} \ge \frac{1.96 \times 4}{0.5} = 15.68 \;\Longleftrightarrow\; n \ge 245.86"),
    P("Dividing by √n and multiplying by 1/0.5 turned ≤ into ≥, because taking reciprocals of positive numbers reverses order. Rounding **up** gives n = 246; rounding down would miss the target."),
    CALLOUT("insight", "Read the formula as a function of the thing you control",
            "The margin z·σ/√n is a function of n of the form c / √n. Its family tells you the trade-off without any calculation: halving the margin needs four times the data, and the 10th observation helps far more than the 1,000th. Recognising the family of a formula is often more useful than evaluating it."),
    EX("Huber loss, built and checked", "core", 20,
       ["Implement Huber loss as a piecewise function and use it to find a robust centre for data with an outlier."],
       ["Write `huber(r, delta)` for an array of residuals",
        "Check numerically that the two pieces agree in value and in slope at |r| = δ",
        "For x = [2, 3, 3, 4, 18], find the c that minimises Σ huber(xᵢ − c, 1) and compare it with the mean and the median",
        "Explain where the robust centre lands and why"],
       "For the slope check, compare (huber(δ + h) − huber(δ − h)) / 2h with δ, the slope of the outer piece. For the minimiser, scipy.optimize.minimize_scalar works on any one-dimensional function.",
       solution("huber.py", """
           import numpy as np
           from scipy.optimize import minimize_scalar

           def huber(r, delta=1.0):
               r = np.abs(np.asarray(r, dtype=float))
               return np.where(r <= delta, 0.5 * r ** 2, delta * (r - 0.5 * delta))

           d, h = 1.0, 1e-6
           print("value inside/outside at delta:", 0.5 * d ** 2, d * (d - 0.5 * d))
           slope = (huber(d + h, d) - huber(d - h, d)) / (2 * h)
           print(f"slope at delta: {slope:.6f}  (outer piece slope = delta = {d})")

           x = np.array([2.0, 3.0, 3.0, 4.0, 18.0])
           best = minimize_scalar(lambda c: huber(x - c, d).sum(), bounds=(0, 20), method="bounded")
           print(f"mean {x.mean():.3f}  median {np.median(x):.3f}  huber centre {best.x:.3f}")
       """, [P("Both pieces equal ½ at |r| = 1, and the numerical slope there is 1.000000, the slope of the outer piece. The function is continuous with a continuous first derivative, which is what makes gradient methods behave on it."),
             P("The Huber centre lands at 3.333, close to the median and far from the mean of 6.0. You can check it by hand. At c = 3.333 the points 3, 3 and 4 have residuals within δ = 1, so they pull on c in proportion to their distance, like squared loss. The points 2 and 18 lie beyond δ, so each pulls with a constant force of exactly δ = 1, however far away it is. Those two constant pulls point in opposite directions and cancel, which leaves c at the mean of the three inner points: (3 + 3 + 4)/3 = 3.333."),
             P("That is the robustness in one sentence: the outlier 18 counts as much as the point 2, not nine times as much as squared loss would make it.")])),
    CALLOUT("scenario", "Incident: the dashboard that reported nan for a week",
            "**Symptom.** A revenue dashboard showed the average log order value as `nan` for seven days. Nothing had errored and no alert fired, because the job finished successfully every night.",
            "**Mechanism.** A refunds feature began writing orders with value 0.0 and a few negative adjustments. `np.log` of those values returned −inf and nan with only a RuntimeWarning in a log nobody read, and the mean of an array containing nan is nan. The function was being applied outside its domain, and NumPy chose not to stop.",
            "**Fix.** The job filtered to value > 0 before the transform and reported the excluded count beside the metric. It also turned warnings into errors (`np.seterr(all=\"raise\")` for the transform step), so a domain violation now fails the job loudly instead of producing a plausible-looking blank."),
]

L = lesson(
    "0.2",
    lede="Every formula in statistics is a function: a loss, a density, a CDF, a link between probabilities and log-odds. **This lesson treats functions as objects you can recognise, transform and invert, so that a new formula arrives with a shape you already know.** You will see why the mean minimises one quadratic, how one standard normal curve becomes every normal curve, and why the quantile function turns uniform random numbers into any distribution.",
    objectives=["State the domain and range of a function and spot domain errors in code",
                "Recognise the main function families and the shapes they force",
                "Find the minimum of a quadratic, and use it to show the mean minimises squared error",
                "Apply shifts and stretches to a graph and explain standardisation as their inverse",
                "Use inverse functions: sigmoid and logit, CDF and quantile, and inverse-transform sampling"],
    prerequisites=["0.1"],
    blocks=blocks,
    takeaways=["A function gives **one output per input**; its domain is what it accepts, its range what it produces.",
               "`math.log(-1)` raises an error; `np.log(-1)` returns nan with a warning. **Unexpected nan usually means a domain violation.**",
               "The family fixes the shape: a quadratic with a > 0 has exactly one minimum, at x = −b/(2a).",
               "Σ(xᵢ − c)² is a quadratic in c minimised at **the mean**; Σ|xᵢ − c| is minimised at **the median**.",
               "f(x − h) shifts right by h; f(x/s)/s stretches by s and keeps the area. Every normal is the standard one shifted and stretched.",
               "Standardising, z = (x − μ)/σ, is the inverse of that shift-and-stretch.",
               "An inverse exists only for a one-to-one function. Sigmoid ↔ logit and CDF ↔ quantile are the inverse pairs statistics uses most.",
               "**Inverse-transform sampling:** F⁻¹(U) with U uniform has CDF F.",
               "Multiplying an inequality by a negative, or taking reciprocals, **reverses** it. Round sample sizes up."],
    quiz=[Q("The graph of y = f(x + 3) compared with y = f(x) is:",
            ["Shifted 3 units to the left", "Shifted 3 units to the right", "Shifted 3 units upwards", "Stretched by a factor of 3"],
            0, "The new function reaches f's old input 0 when x + 3 = 0, at x = −3, so every feature moves 3 to the left. Adding inside the function moves the graph against the sign; adding outside, f(x) + 3, would move it up."),
          Q("Which number minimises Σ(xᵢ − c)² over all real c?",
            ["The median of the xᵢ", "The mean of the xᵢ", "The mode of the xᵢ", "The midrange of the xᵢ"],
            1, "Σ(xᵢ − c)² = n·c² − 2cΣxᵢ + Σxᵢ² is a quadratic in c with vertex at Σxᵢ/n, the mean. The median minimises the sum of absolute deviations instead."),
          Q("Why does x² have no inverse on all of the real numbers?",
            ["It is not continuous", "It grows too quickly", "It is not one-to-one", "Its range is all reals"],
            2, "Both 2 and −2 map to 4, so an inverse could not know which to return. Restricting the domain to x ≥ 0 makes it one-to-one, and √x is then its inverse."),
          Q("You need 4/√n ≤ 0.2. What is the smallest whole n?",
            ["n = 20", "n = 400", "n = 401", "n = 80"],
            1, "4/√n ≤ 0.2 ⟺ √n ≥ 20 ⟺ n ≥ 400, and 400 itself satisfies it exactly. Answer 20 forgets to square; 80 divides instead of squaring; 401 rounds up a value that is already whole.")],
    interview=[IQ("foundation", "Why is the mean the best constant prediction under squared error, and the median under absolute error?",
                  "A strong answer derives the first from the quadratic and explains the second by balancing counts.",
                  "Total squared error Σ(xᵢ − c)² is a quadratic in c, nc² − 2cΣxᵢ + Σxᵢ², whose vertex is at Σxᵢ/n, the mean. For absolute error, moving c up by a small step changes the loss by (number of points below c) − (number above c) times the step, so the loss stops decreasing exactly when as many points lie on each side: the median. That is also why the median ignores how far away an outlier is."),
               IQ("core", "How would you draw samples from a distribution if you only had a uniform random number generator?",
                  "Interviewers look for inverse-transform sampling, its condition, and an alternative when F⁻¹ is not available.",
                  "If I can write the CDF F and invert it, I draw U ~ Uniform(0, 1) and return F⁻¹(U); P(F⁻¹(U) ≤ x) = P(U ≤ F(x)) = F(x), so the result has CDF F. For the exponential, F⁻¹(u) = −ln(1 − u)/λ. When F⁻¹ has no closed form, as for the normal, I would use a dedicated method such as Box–Muller, or rejection sampling from an easier proposal distribution."),
               IQ("core", "What does it mean that the logit is the inverse of the sigmoid, and why does logistic regression need it?",
                  "A strong answer explains the change of range that makes a linear model possible.",
                  "The sigmoid maps any real number to (0, 1), and the logit ln(p/(1 − p)) maps (0, 1) back onto all the reals. A linear predictor β₀ + β₁x can take any real value, so it cannot be a probability directly. Logistic regression models the logit of the probability as linear, then applies the sigmoid to get back to a valid probability. The coefficient β₁ is then a change in log-odds per unit of x.")],
)

emit(L, "courses/maths/lessons/00_foundations/0.2.js", "Functions, Graphs and Inverses")
