"""Lesson 0.3 — Notation: Sums, Products and Summation Algebra."""
from fractions import Fraction

from mk import (CALLOUT, DL, EX, H2, IQ, MATH, P, Q, TABLE, TRACE, UL, code, emit, lesson, solution)


def sum_trace():
    x = [4, 7, 5, 10, 9]
    n = len(x)
    mean = Fraction(sum(x), n)
    fr = [{"cells": x, "rows": [{"label": "xᵢ − x̄", "items": ["·"] * n, "align": True},
                                {"label": "(xᵢ − x̄)²", "items": ["·"] * n, "align": True}],
           "vars": "n = 5",
           "note": "Five observations. The goal is the **sum of squared deviations**, Σ(xᵢ − x̄)², the numerator of the variance. Reading the notation from the inside out tells you the order of work: first x̄, then each deviation, then square, then add."}]
    run = 0
    for i in range(n):
        run += x[i]
        fr.append({"cells": x, "ptr": {"i": i}, "tone": {"accent": [i], "good": list(range(i))},
                   "rows": [{"label": "xᵢ − x̄", "items": ["·"] * n, "align": True},
                            {"label": "(xᵢ − x̄)²", "items": ["·"] * n, "align": True}],
                   "vars": f"Σxᵢ so far = {run}",
                   "note": f"**Σ is a loop.** i = {i + 1}: add x_{i + 1} = {x[i]} to the running total, giving {run}." + (" After the last term, divide by n = 5: x̄ = " + f"{run} / 5 = {float(mean):g}." if i == n - 1 else "")})
    dev = [xi - mean for xi in x]
    fr.append({"cells": x, "tone": {"good": list(range(n))},
               "rows": [{"label": "xᵢ − x̄", "items": [f"{float(d):+g}" for d in dev], "align": True},
                        {"label": "(xᵢ − x̄)²", "items": ["·"] * n, "align": True}],
               "vars": f"x̄ = {float(mean):g}   Σ(xᵢ − x̄) = {float(sum(dev)):g}",
               "note": f"**Deviations from the mean always sum to zero**: {' '.join(f'{float(d):+g}' for d in dev)} = 0. That is not a coincidence of this data; the section below proves it for any data. It is why the variance squares the deviations: their plain sum carries no information."})
    sq = [d * d for d in dev]
    fr.append({"cells": x, "tone": {"good": list(range(n))},
               "rows": [{"label": "xᵢ − x̄", "items": [f"{float(d):+g}" for d in dev], "align": True},
                        {"label": "(xᵢ − x̄)²", "items": [f"{float(s):g}" for s in sq], "align": True, "tone": {"accent": list(range(n))}}],
               "vars": f"Σ(xᵢ − x̄)² = {float(sum(sq)):g}",
               "note": f"**Square, then sum**: {' + '.join(f'{float(s):g}' for s in sq)} = {float(sum(sq)):g}. Divided by n − 1 = 4 this gives the sample variance {float(sum(sq) / 4):g} (lesson 4.2 explains the n − 1)."})
    shortcut = sum(xi * xi for xi in x) - n * mean * mean
    assert shortcut == sum(sq)
    fr.append({"cells": [xi * xi for xi in x], "tone": {"warn": list(range(n))},
               "rows": [{"label": "check", "items": [f"Σxᵢ² = {sum(xi * xi for xi in x)}", f"n·x̄² = {float(n * mean * mean):g}", f"difference = {float(shortcut):g}"]}],
               "vars": "Σ(xᵢ − x̄)² = Σxᵢ² − n·x̄²",
               "note": f"**The shortcut formula** gives the same answer from the squares of the raw values: {sum(xi * xi for xi in x)} − 5 × {float(mean):g}² = {float(shortcut):g}. It needs only one pass over the data, but section 3 shows why it can be numerically dangerous."})
    return TRACE("array", "Σ(xᵢ − x̄)², evaluated one term at a time",
                 "Each step is one iteration of the loop the notation describes. Green cells have been added in; the rows below the data hold the intermediate quantities.", fr)


blocks = [
    H2("01", "sigma", "Σ is a loop written in one symbol"),
    P("Statistics formulas are written with a few symbols that compress a loop into a line. **Σ (capital sigma) means \"add up\"**, and it has four parts: the index variable, its starting value, its last value, and the expression to add for each value."),
    MATH(r"\sum_{i=1}^{n} x_i = x_1 + x_2 + \cdots + x_n \qquad\qquad \bar{x} = \frac{1}{n}\sum_{i=1}^{n} x_i"),
    DL(("i", "The index. It is a dummy name, and Σᵢ xᵢ means exactly the same as Σⱼ xⱼ."),
       ("i = 1 (below)", "Where the index starts. Statistics counts from 1; Python counts from 0, so `x[0]` is x₁."),
       ("n (above)", "Where it stops, inclusive. When the bounds are obvious they are often dropped: Σᵢ xᵢ or just Σx."),
       ("xᵢ (the body)", "The expression evaluated for each i and added. It can be anything: xᵢ², (xᵢ − x̄)², log pᵢ.")),
    P("**Π (capital pi) is the same idea for multiplication.** The likelihood of independent observations is a product, and n factorial is the product of the first n integers:"),
    MATH(r"\prod_{i=1}^{n} p_i = p_1 \cdot p_2 \cdots p_n \qquad\qquad n! = \prod_{k=1}^{n} k \qquad\qquad \log \prod_{i} p_i = \sum_{i} \log p_i"),
    P("The last identity is the log rule from lesson 0.1, written in this notation: the log of a product is the sum of the logs."),
    code("Each symbol, as the loop it stands for", """
        import math
        import numpy as np

        x = [4, 7, 5, 10, 9]
        p = [0.9, 0.8, 0.95, 0.7]

        total = 0
        for xi in x:                      # sum over i of x_i
            total += xi
        print("loop sum:", total, " sum():", sum(x), " np.sum:", np.sum(x))
        print("mean:", total / len(x))

        prod = 1.0
        for pi in p:                      # product over i of p_i
            prod *= pi
        print(f"product: {prod:.4f}   math.prod: {math.prod(p):.4f}")
        print(f"log of product {math.log(prod):.4f} = sum of logs {sum(math.log(v) for v in p):.4f}")
        print("5! =", math.prod(range(1, 6)), "=", math.factorial(5))
    """),
    H2("02", "rules", "The algebra of sums"),
    P("Almost every derivation in statistics is three rules applied repeatedly. Each one follows from writing the sum out in full and regrouping the terms:"),
    MATH(r"\sum_{i=1}^{n} c\,x_i = c\sum_{i=1}^{n} x_i \qquad \sum_{i=1}^{n} (x_i + y_i) = \sum_{i=1}^{n} x_i + \sum_{i=1}^{n} y_i \qquad \sum_{i=1}^{n} c = n\,c"),
    DL(("Constants factor out", "c·x₁ + c·x₂ + … + c·xₙ = c(x₁ + … + xₙ). A constant is anything that does not depend on the index, including x̄ inside a sum over i."),
       ("Sums split over +", "(x₁ + y₁) + (x₂ + y₂) + … regroups as (x₁ + x₂ + …) + (y₁ + y₂ + …)."),
       ("A constant summed n times is n times it", "Σᵢ c has n terms, each equal to c. This is the rule most often forgotten: Σᵢ x̄ = n·x̄, not x̄.")),
    P("**Worked derivation 1: deviations from the mean sum to zero.** Split the sum, then use the third rule on the constant x̄:"),
    MATH(r"\sum_{i=1}^{n} (x_i - \bar{x}) = \sum_{i=1}^{n} x_i - \sum_{i=1}^{n} \bar{x} = n\bar{x} - n\bar{x} = 0"),
    P("The first step uses Σxᵢ = n·x̄, which is just the definition of the mean multiplied by n. **Worked derivation 2: the shortcut for the sum of squares.** Expand the square, split the sum and factor out the constants:"),
    MATH(r"\sum_{i}(x_i-\bar{x})^2 = \sum_i x_i^2 - 2\bar{x}\sum_i x_i + \sum_i \bar{x}^2 = \sum_i x_i^2 - 2n\bar{x}^2 + n\bar{x}^2 = \sum_i x_i^2 - n\bar{x}^2"),
    sum_trace(),
    CALLOUT("trap", "Sums do not distribute over products or powers",
            "Σxᵢyᵢ is not (Σxᵢ)(Σyᵢ), and Σxᵢ² is not (Σxᵢ)². With x = (1, 2): Σxᵢ² = 1 + 4 = 5, but (Σxᵢ)² = 3² = 9. The difference between those two quantities is exactly what a variance measures, so confusing them silently produces a variance of the wrong size. Only the three rules above are safe; anything else must be checked by writing out the terms."),
    H2("03", "numeric", "Same algebra, different arithmetic"),
    P("The two formulas for the sum of squares are equal as algebra, but not as floating-point arithmetic. The shortcut Σxᵢ² − n·x̄² subtracts two huge, nearly equal numbers when the data sit far from zero, and the leading digits cancel, leaving only rounding error. This is **catastrophic cancellation**, and it is why libraries compute variance in two passes (or with Welford's online algorithm) rather than with the textbook shortcut."),
    code("The shortcut fails on data far from zero", """
        import numpy as np

        rng = np.random.default_rng(1)
        x = 1e9 + rng.normal(0, 1, 10_000)        # values near one billion, true sd 1

        n, m = len(x), x.mean()
        two_pass = np.sum((x - m) ** 2) / (n - 1)
        shortcut = (np.sum(x ** 2) - n * m ** 2) / (n - 1)
        print(f"two-pass variance: {two_pass:.6f}")
        print(f"shortcut variance: {shortcut:.6f}")
        print(f"np.var(ddof=1):    {np.var(x, ddof=1):.6f}")
    """),
    P("The two-pass result is close to the true variance of 1, and matches NumPy. The shortcut returns about −210, a negative variance, which is impossible: each xᵢ² is about 10¹⁸, and a float carries only about 16 significant digits, so the information about a spread of 1 is lost before the subtraction happens. Lesson 1.7 covers conditioning in general."),
    H2("04", "double", "Double sums"),
    P("A **double sum** Σᵢ Σⱼ aᵢⱼ adds every entry of a table: for each row i, add across the columns j. When the bounds do not depend on each other, the order of summation can be swapped. Double sums appear whenever two things vary at once: pairs of observations, cells of a contingency table, entries of a covariance matrix."),
    MATH(r"\left(\sum_{i=1}^{n} x_i\right)^2 = \sum_{i=1}^{n}\sum_{j=1}^{n} x_i x_j = \sum_{i} x_i^2 + \sum_{i \ne j} x_i x_j"),
    P("This identity is the reason the variance of a sum contains covariance terms: Var(ΣXᵢ) = ΣᵢΣⱼ Cov(Xᵢ, Xⱼ), which equals ΣVar(Xᵢ) only when every covariance with i ≠ j is zero (lesson 3.7)."),
    code("A double sum as nested loops, as a matrix sum, and as einsum", """
        import numpy as np

        x = np.array([1.0, 2.0, 3.0])
        loops = sum(x[i] * x[j] for i in range(3) for j in range(3))
        outer = np.outer(x, x)                   # table with entries x_i * x_j
        print("nested loops:", loops, "  table sum:", outer.sum(), "  (sum x)^2:", x.sum() ** 2)
        print("diagonal part, sum x_i^2:", np.trace(outer), "  off-diagonal part:", outer.sum() - np.trace(outer))

        A = np.arange(6).reshape(2, 3)
        print("rows first:", A.sum(axis=1).sum(), " columns first:", A.sum(axis=0).sum(),
              " einsum('ij->', A):", np.einsum("ij->", A))
    """),
    H2("05", "closed", "Closed forms worth knowing"),
    P("A few sums have formulas, and each one can be derived rather than memorised."),
    TABLE(["Sum", "Closed form", "Derivation in one line", "Where it appears"],
          [["1 + 2 + … + n", "n(n + 1)/2", "Write it forwards and backwards; each column adds to n + 1, and there are n columns, counted twice", "counting pairs, rank-sum tests"],
           ["1² + 2² + … + n²", "n(n + 1)(2n + 1)/6", "Telescope (k + 1)³ − k³ = 3k² + 3k + 1", "variance of a discrete uniform"],
           ["1 + r + r² + … + rⁿ⁻¹", "(1 − rⁿ)/(1 − r)", "Multiply by r and subtract; all but two terms cancel", "geometric distribution, discounting (lesson 0.5)"],
           ["Σₖ C(n, k)", "2ⁿ", "Each of n items is in or out of a subset", "counting events (lesson 3.1)"]],
          caption="Every closed form here is checked numerically in the exercise below."),
    H2("06", "symbols", "Reading the rest of the notation"),
    P("Formulas in papers and documentation use a shared shorthand. You will meet every symbol in this table in later lessons."),
    TABLE(["Symbol", "Read as", "Example"],
          [["x̄, p̂, θ̂", "sample mean; an estimate (\"hat\")", "p̂ = 0.31 is the observed rate estimating the true p"],
           ["E[X], Var(X)", "expected value, variance of a random variable", "E[X] = 3.5 for a fair die"],
           ["X ~ N(μ, σ²)", "X is distributed as a normal with mean μ, variance σ²", "the second parameter is the variance, not σ"],
           ["iid", "independent and identically distributed", "X₁, …, Xₙ iid ~ Bernoulli(p)"],
           ["∝", "proportional to", "posterior ∝ likelihood × prior"],
           ["≈", "approximately equal", "√2 ≈ 1.414"],
           ["argmax_θ f(θ)", "the θ at which f is largest (not the largest value)", "the MLE is argmax_θ log L(θ)"],
           ["∈, ⊂, |A|", "is an element of, is a subset of, size of A", "x ∈ {1, 2, 3}; |{1, 2, 3}| = 3"],
           ["∀, ∃", "for all, there exists", "∀x: x² ≥ 0"],
           ["P(A | B)", "probability of A given B", "P(positive | disease) = 0.95"]],
          caption="When a formula is unclear, rewrite it with these words, then as a loop."),
    CALLOUT("insight", "Translate a formula into code before trusting it",
            "Rewriting a formula as a loop forces every implicit decision into the open: where the index starts, whether n or n − 1 divides, whether x̄ is computed once or inside the loop. Most errors in hand-written statistics code are a formula that was translated in the head, not on the page."),
    EX("Verify the closed forms, then derive one", "foundation", 15,
       ["Check each closed form in the table numerically for n = 1 to 50, then use the summation rules to derive a formula for Σᵢ(2i − 1), the sum of the first n odd numbers."],
       ["Write a function that compares a direct sum with each closed form for n = 1…50, using exact integer or fraction arithmetic",
        "Derive Σᵢ₌₁ⁿ (2i − 1) using the linearity rules and the formula for Σi",
        "Check your derived formula numerically"],
       "Σ(2i − 1) = 2Σi − Σ1. Use Fraction for the geometric series so the comparison is exact.",
       solution("closed_forms.py", """
           from fractions import Fraction
           from math import comb

           r = Fraction(1, 3)
           checks = {
               "sum i":        lambda n: (sum(range(1, n + 1)), n * (n + 1) // 2),
               "sum i^2":      lambda n: (sum(i * i for i in range(1, n + 1)), n * (n + 1) * (2 * n + 1) // 6),
               "geometric":    lambda n: (sum(r ** k for k in range(n)), (1 - r ** n) / (1 - r)),
               "sum C(n,k)":   lambda n: (sum(comb(n, k) for k in range(n + 1)), 2 ** n),
               "sum of odds":  lambda n: (sum(2 * i - 1 for i in range(1, n + 1)), n * n),
           }
           for name, f in checks.items():
               ok = all(a == b for a, b in (f(n) for n in range(1, 51)))
               print(f"{name:<12} holds for n = 1..50: {ok}")
       """, [P("**Derivation.** Σᵢ(2i − 1) = 2Σi − Σ1 = 2 · n(n + 1)/2 − n = n² + n − n = **n²**. The first n odd numbers always add to a perfect square: 1, 1 + 3 = 4, 1 + 3 + 5 = 9."),
             P("Exact arithmetic matters for the check: with floats, the geometric series would differ from its closed form in the last bit, and an `==` test would report a failure that is only rounding (lesson 0.1).")])),
    CALLOUT("scenario", "Incident: the variance that went negative",
            "**Symptom.** A monitoring service computed the standard deviation of request timestamps, stored as Unix epoch seconds, over sliding windows. Several times a day it crashed with a math domain error from `sqrt`, and on other windows it reported a spread of zero for clearly varying data.",
            "**Mechanism.** It used the one-pass shortcut Σxᵢ² − n·x̄². Epoch seconds are about 1.7 × 10⁹, so each xᵢ² is about 3 × 10¹⁸, beyond the 16 significant digits a float holds. The subtraction cancelled to rounding noise, which was sometimes negative, and √ of a negative number is outside its domain.",
            "**Fix.** The service switched to Welford's online algorithm, which updates the mean and the sum of squared deviations incrementally and never subtracts two large squares. A cheaper interim fix was to subtract a reference timestamp before squaring: variance does not change when every value is shifted by a constant."),
]

L = lesson(
    "0.3",
    lede="Σ and Π compress a loop into a symbol, and most of statistics is written with them. **This lesson reads the notation as code, derives the three summation rules that every later proof uses, and shows that two formulas equal on paper can give very different answers in floating point.** By the end you can expand a sum, prove that deviations from the mean cancel, and read the shorthand that papers and documentation assume.",
    objectives=["Read Σ and Π notation and translate it into a loop",
                "Apply the three summation rules to derive identities such as Σ(xᵢ − x̄) = 0",
                "Derive the shortcut formula for the sum of squares, and explain when it fails numerically",
                "Evaluate double sums and explain (Σxᵢ)² = ΣᵢΣⱼ xᵢxⱼ",
                "Read the common statistical shorthand: hats, bars, ~, iid, ∝ and argmax"],
    prerequisites=["0.1"],
    blocks=blocks,
    takeaways=["**Σ is a loop that adds, Π is a loop that multiplies.** Statistics indexes from 1; Python from 0.",
               "Three rules do almost all the work: constants factor out, sums split over +, and Σᵢ c = n·c.",
               "Deviations from the mean always sum to **zero**, which is why variance squares them.",
               "Σ(xᵢ − x̄)² = Σxᵢ² − n·x̄² algebraically, but the shortcut suffers **catastrophic cancellation** on data far from 0.",
               "Σxᵢ² ≠ (Σxᵢ)² and Σxᵢyᵢ ≠ ΣxᵢΣyᵢ. Check anything beyond the three rules by writing out terms.",
               "(Σxᵢ)² = ΣᵢΣⱼ xᵢxⱼ, which is why the variance of a sum includes every covariance.",
               "Closed forms: Σi = n(n + 1)/2, Σi² = n(n + 1)(2n + 1)/6, Σrᵏ = (1 − rⁿ)/(1 − r).",
               "argmax returns **where** the maximum is, not the maximum value. N(μ, σ²) names the variance."],
    quiz=[Q("What is Σᵢ₌₁⁴ 3, the constant 3 summed from i = 1 to 4?",
            ["3", "12", "10", "81"],
            1, "There are four terms, each equal to 3, so the sum is 4 × 3 = 12. Answer 3 forgets that a constant is added once per index value; 10 adds the indices 1 + 2 + 3 + 4; 81 multiplies, which is Π, not Σ."),
          Q("For data x = (2, 4, 9), what is Σ(xᵢ − x̄)?",
            ["0", "5", "15", "It depends on n"],
            0, "Deviations from the mean always sum to zero: Σxᵢ − n·x̄ = 15 − 3 × 5 = 0. Here the deviations are −3, −1 and +4. It does not depend on the data or on n."),
          Q("Why can Σxᵢ² − n·x̄² return a negative number in code when the true value is positive?",
            ["Squaring a float can give a negative", "Rounding erases the small difference", "The divisor should be n − 1, not n", "NumPy adds the terms in the wrong order"],
            1, "When values are large and close together, Σxᵢ² and n·x̄² agree in all the digits a float keeps, so their difference is rounding noise that can have either sign. The algebra is correct; the arithmetic is not. Using n − 1 changes the scale but not the sign."),
          Q("In θ̂ = argmax_θ log L(θ), what does θ̂ denote?",
            ["The largest value that log L reaches", "The θ at which log L is the largest", "The slope of log L at the true θ", "The average of log L over all θ"],
            1, "argmax returns the location of the maximum, the parameter value, not the maximum value itself. The maximum value would be written max_θ log L(θ).")],
    interview=[IQ("foundation", "Show that the sum of deviations from the mean is always zero.",
                  "A strong answer uses the summation rules in two lines and names the rule about constants.",
                  "Σ(xᵢ − x̄) = Σxᵢ − Σx̄. The first term is n·x̄ by the definition of the mean. The second is a constant summed n times, which is n·x̄. They cancel to zero for any data set. That is why a spread measure needs squared or absolute deviations: the signed ones always cancel."),
               IQ("core", "Two formulas for the sample variance are algebraically equal. Why might your code prefer one?",
                  "Interviewers want to hear catastrophic cancellation, when it happens, and the standard remedy.",
                  "The one-pass formula (Σxᵢ² − n·x̄²)/(n − 1) subtracts two large, nearly equal quantities when the mean is large relative to the spread, so the significant digits cancel and the result is rounding error, possibly negative. The two-pass formula Σ(xᵢ − x̄)²/(n − 1) subtracts the mean first, so the numbers squared are small. For streaming data I would use Welford's algorithm, which is one-pass and stable. Shifting all values by a constant near the mean also helps, because variance is unchanged by shifts."),
               IQ("core", "Expand Var(X + Y) using sums, and say when it equals Var(X) + Var(Y).",
                  "A strong answer connects the double-sum expansion to the covariance term.",
                  "Var(X + Y) = E[(X − μx + Y − μy)²] = Var(X) + Var(Y) + 2Cov(X, Y), from squaring a sum of two terms: the cross term appears twice. For n variables, Var(ΣXᵢ) = ΣᵢΣⱼ Cov(Xᵢ, Xⱼ), the n diagonal variances plus every off-diagonal covariance. It reduces to the sum of variances only when all the covariances are zero, for example under independence. Positively correlated errors therefore add up to more variance than an independence calculation predicts.")],
)

emit(L, "courses/maths/lessons/00_foundations/0.3.js", "Notation: Sums, Products and Summation Algebra")
