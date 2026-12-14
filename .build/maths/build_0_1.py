"""Lesson 0.1 — Numbers, Powers and Logarithms."""
import math

from mk import (CALLOUT, DL, EX, H2, IQ, MATH, P, PLOT, Q, S, TABLE, UL, code, curve, emit, lesson, solution)

# ------------------------------------------------------------------ the plot
def growth_plot():
    exp2 = curve(lambda x: 2 ** x, -3, 3.17, 60)
    lin = curve(lambda x: x, -3, 9, 2)
    log2 = curve(lambda x: math.log2(x), 0.125, 9, 70)
    frames = [
        {"label": "y = 2ˣ",
         "series": [S(exp2, "accent", label="y = 2ˣ")],
         "points": [{"x": 0, "y": 1, "label": "(0, 1)"}, {"x": 1, "y": 2, "label": "(1, 2)"}, {"x": 3, "y": 8, "label": "(3, 8)"}],
         "note": "**Exponential growth.** Each step of 1 to the right **doubles** y: 1, 2, 4, 8. Going left halves it, so the curve approaches 0 but never reaches it, and 2ˣ is positive for every x. That is why a probability written as an exponential, e^(−λx), can never be negative."},
        {"label": "add y = x",
         "series": [S(exp2, "accent", label="y = 2ˣ"), S(lin, "muted", dash=True, label="y = x")],
         "note": "**The mirror line y = x.** A function and its inverse are reflections of each other in this line, because the inverse swaps the roles of input and output: the point (3, 8) on one becomes (8, 3) on the other."},
        {"label": "reflect: y = log₂ x",
         "series": [S(exp2, "accent", label="y = 2ˣ"), S(lin, "muted", dash=True, label="y = x"), S(log2, "good", label="y = log₂ x")],
         "points": [{"x": 1, "y": 0, "label": "(1, 0)", "tone": "good"}, {"x": 2, "y": 1, "label": "(2, 1)", "tone": "good"}, {"x": 8, "y": 3, "label": "(8, 3)", "tone": "good"}],
         "note": "**The logarithm is the reflection.** log₂ 8 = 3 asks \"which power of 2 gives 8?\". Doubling x adds just 1 to y: 1 → 0, 2 → 1, 8 → 3. It is defined only for x > 0, because 2ˣ never produces 0 or a negative number."},
        {"label": "why statistics wants it",
         "series": [S(log2, "good", label="y = log₂ x")],
         "segs": [{"x1": 2, "y1": 1, "x2": 8, "y2": 1, "tone": "warn"}, {"x1": 8, "y1": 1, "x2": 8, "y2": 3, "tone": "warn"}],
         "points": [{"x": 2, "y": 1, "tone": "good"}, {"x": 8, "y": 3, "tone": "good"}],
         "note": "**Multiplying x adds to y.** Going from 2 to 8 multiplies x by 4 and adds log₂ 4 = 2 to y. This is the rule log(ab) = log a + log b, and it is the reason likelihoods, which are products, become sums when you take logs."},
    ]
    return PLOT("Exponential and logarithm: one curve, reflected", "Step through: build 2ˣ, draw the mirror line, reflect to get log₂ x, then read the product rule off the curve.",
                frames, xlim=[-3, 9], ylim=[-3, 9], xlabel="x", ylabel="y", hint="Four steps")


blocks = [
    H2("01", "numbers", "Numbers, and the numbers a computer actually stores"),
    P("Statistics uses four kinds of number. The **integers** count things: 3 defects, −2 goals. The **rationals** are ratios of integers: 3/8 of users clicked. The **reals** fill in the gaps between, including numbers such as √2 and π that are not ratios. Probabilities, means and standard deviations are reals."),
    P("A computer cannot store most reals exactly. Python's `float` is a 64-bit binary fraction with about **15 to 17 significant decimal digits**, so 0.1, which is a repeating fraction in binary, is stored as the nearest representable value. Usually the difference is invisible. It becomes visible when you test floats for equality or add many of them."),
    code("Floats are close to the reals, not equal to them", """
        import math

        print(0.1 + 0.2)
        print(0.1 + 0.2 == 0.3)
        print(math.isclose(0.1 + 0.2, 0.3))
        print(f"{0.1:.20f}")

        probs = [0.1] * 10
        total = 0.0
        for p in probs:
            total += p
        print("loop total:", total, " sum():", sum(probs), " fsum():", math.fsum(probs))
    """),
    P("Two lessons come out of this output. First, **never test a computed float with `==`**: use `math.isclose` or a tolerance, which is what every statistics library does when it checks that probabilities sum to 1. Second, the order and method of addition matter. Adding 0.1 ten times in a loop gives 0.9999999999999999; since Python 3.12 the built-in `sum()` compensates for rounding error and returns 1.0, as does `math.fsum`, which is exact to the last bit."),
    H2("02", "notation", "Scientific notation and orders of magnitude"),
    P("Statistics moves between very large and very small numbers: a population of 8 × 10⁹ people, a p-value of 3 × 10⁻⁷. **Scientific notation** writes a number as a value between 1 and 10 times a power of ten, so that the exponent alone tells you its **order of magnitude**. Python writes 3 × 10⁻⁷ as `3e-07`."),
    P("A float can hold values from about 2.2 × 10⁻³⁰⁸ up to 1.8 × 10³⁰⁸. Beyond the top it overflows to `inf`; below the bottom it **underflows** towards 0. The bottom is the one that bites in statistics, as section 4 shows."),
    H2("03", "powers", "Exponents, roots and percentages"),
    P("An exponent counts repeated multiplication: aⁿ is n copies of a multiplied together. Every rule follows from that definition, which is why it is worth deriving them rather than memorising them."),
    MATH(r"a^m \cdot a^n = a^{m+n} \qquad \frac{a^m}{a^n} = a^{m-n} \qquad (a^m)^n = a^{mn} \qquad a^{-n} = \frac{1}{a^n} \qquad a^{1/n} = \sqrt[n]{a}"),
    DL(("a^m · a^n = a^(m+n)", "m copies times n copies is m + n copies: 2³ · 2² = 8 · 4 = 32 = 2⁵."),
       ("a^(−n) = 1/aⁿ", "Forced by the division rule: a²/a⁵ must equal a^(2−5) = a⁻³, and it also equals 1/a³. So 10⁻³ = 0.001."),
       ("a^(1/n) = ⁿ√a", "Forced by the power rule: (a^(1/2))² = a¹ = a, so a^(1/2) is the number whose square is a. A standard deviation is a variance to the power ½."),
       ("a⁰ = 1", "a^n / a^n = a^(n−n) = a⁰, and anything over itself is 1.")),
    P("**Percentages are ratios scaled by 100**, and two everyday mistakes come from forgetting that changes multiply. A change of +r is a multiplication by (1 + r), so a 50% fall (× 0.5) followed by a 50% rise (× 1.5) leaves you at 0.75 of the start, not back at 1. And a rise from 4% to 5% is **1 percentage point** but a **25% relative** increase; reports that mix the two are misleading."),
    code("Changes multiply: compounding and percentage points", """
        start = 100.0
        after = start * (1 - 0.50) * (1 + 0.50)
        print(f"-50% then +50%: {after:.1f}")

        # growth of 7% a year for 10 years: multiply by 1.07 ten times
        print(f"1.07**10 = {1.07 ** 10:.4f}")

        old, new = 0.04, 0.05
        print(f"{old:.0%} -> {new:.0%}: {100 * (new - old):.0f} percentage point,"
              f" {(new - old) / old:.0%} relative increase")
    """),
    H2("04", "logs", "Logarithms: the inverse of a power"),
    P("A logarithm answers \"which power?\". **log_b(x) = y means bʸ = x**, so log₁₀ 1000 = 3 and log₂ 8 = 3. Statistics mostly uses the **natural log**, ln x = log_e x with e ≈ 2.71828, because its derivative is the simplest, 1/x (lesson 2.7). In Python, `math.log(x)` is the natural log."),
    growth_plot(),
    P("The figure shows why the log exists: it **undoes** the exponential, so its graph is the exponential reflected in the line y = x. Its rules are the exponent rules read backwards. Since bᵐ · bⁿ = b^(m+n), the log of a product is the sum of the logs:"),
    MATH(r"\log(ab) = \log a + \log b \qquad \log\frac{a}{b} = \log a - \log b \qquad \log(a^k) = k \log a \qquad \log_b x = \frac{\ln x}{\ln b}"),
    P("The last rule, **change of base**, means one log function is enough: log₂ 8 = ln 8 / ln 2 = 2.0794 / 0.6931 = 3."),
    CALLOUT("trap", "A product of probabilities underflows to zero",
            "The likelihood of independent data is a product of probabilities, one per observation (lesson 5.2). Multiply 400 probabilities of 0.01 and the true answer is 10⁻⁸⁰⁰, far below the smallest float, so the computer returns exactly 0.0. Every model then has likelihood 0 and cannot be compared. **Work with the sum of the logs instead.** log(0.01) = −4.605, and 400 of them sum to −1842.07, a perfectly ordinary number."),
    code("Why every statistics library works in log space", """
        import math

        probs = [0.01] * 400
        product = 1.0
        for p in probs:
            product *= p
        print("product of 400 probabilities:", product)

        log_lik = sum(math.log(p) for p in probs)
        print(f"sum of their logs:            {log_lik:.2f}")
        print(f"check, 400 * ln(0.01):        {400 * math.log(0.01):.2f}")
        print(f"same value in base 10:        {log_lik / math.log(10):.1f}  (so 10^-800)")
    """),
    P("Logs also turn a sum of exponentials into something safe to compute. A softmax or a mixture model needs log(e^a + e^b + …), and e^1000 overflows. The **log-sum-exp trick** factors out the largest term m first, so every exponent is 0 or negative:"),
    MATH(r"\log \sum_i e^{a_i} = m + \log \sum_i e^{a_i - m}, \qquad m = \max_i a_i"),
    code("Log-sum-exp by hand, checked against SciPy", """
        import math
        from scipy.special import logsumexp

        a = [1000.0, 999.0, 998.0]
        try:
            naive = math.log(sum(math.exp(x) for x in a))
        except OverflowError as e:
            naive = f"OverflowError: {e}"
        print("naive:", naive)

        m = max(a)
        stable = m + math.log(sum(math.exp(x - m) for x in a))
        print(f"stable by hand: {stable:.6f}")
        print(f"scipy logsumexp: {logsumexp(a):.6f}")
    """),
    H2("05", "logscale", "Log scales in data"),
    P("Many quantities in data are **multiplicative**: incomes, prices, populations, response times. They are right-skewed, and their spread grows with their size. Taking logs turns ratios into differences, so a log scale shows a 10% change as the same distance wherever it happens. Three places you will meet this:"),
    UL("**Log returns.** ln(P₁/P₀) adds across periods where simple returns multiply, so a −50% then +50% path is ln 0.5 + ln 1.5 = −0.288 overall, matching the 0.75 above.",
       "**Log transforms** before regression or a t-test, when the data are skewed and the effect is plausibly proportional (lesson 6.2).",
       "**Log-odds**, ln(p/(1−p)), map a probability in (0, 1) to the whole real line, which is the step at the heart of logistic regression (lesson 6.6)."),
    TABLE(["Form", "Example", "Rule it follows"],
          [["Product of probabilities", "likelihood ∏ pᵢ", "log → sum of log pᵢ"],
           ["Repeated growth", "(1.07)¹⁰", "log → 10 · ln 1.07"],
           ["Ratio of two values", "price₁ / price₀", "log → difference ln p₁ − ln p₀"],
           ["Root", "σ = √variance", "log → ½ · ln variance"]],
          caption="Logs turn each multiplicative form on the left into an additive one, which is easier to optimise and safer to compute."),
    CALLOUT("insight", "The geometric mean is the mean in log space",
            "Average 7% and −3% growth rates by taking the arithmetic mean of ln(1.07) and ln(0.97), then exponentiating: that is the geometric mean of the growth factors, √(1.07 × 0.97) = 1.0188, or 1.88% a year. The arithmetic mean of the percentages, 2%, overstates what you actually earned. Lesson 4.1 returns to this."),
    EX("Doubling time and the rule of 70", "foundation", 15,
       ["An investment, a user base or an epidemic grows by r per period. Derive how many periods it takes to double, then test the common shortcut that the doubling time is about 70 / (100 r)."],
       ["Solve (1 + r)ᵗ = 2 for t using logs, and write the exact formula",
        "Compute the exact doubling time and the rule-of-70 estimate for r = 1%, 7%, 20% and 50%",
        "Report the error of the shortcut as a percentage and say where it breaks down",
        "Explain where the 70 comes from"],
       "Take ln of both sides: t · ln(1 + r) = ln 2. For small r, ln(1 + r) ≈ r.",
       solution("doubling.py", """
           import math

           print(f"{'r':>5} {'exact t':>9} {'70/(100r)':>10} {'error':>7}")
           for r in (0.01, 0.07, 0.20, 0.50):
               exact = math.log(2) / math.log(1 + r)
               rule = 70 / (100 * r)
               print(f"{r:>5.0%} {exact:>9.2f} {rule:>10.2f} {(rule - exact) / exact:>7.1%}")
           print(f"ln 2 = {math.log(2):.4f}")
       """, [P("**Derivation.** (1 + r)ᵗ = 2 ⇒ t · ln(1 + r) = ln 2 ⇒ t = ln 2 / ln(1 + r). That is exact for any r."),
             P("**Where 70 comes from.** For small r, ln(1 + r) ≈ r (the first term of its Taylor series, lesson 0.5), so t ≈ ln 2 / r = 0.693 / r = 69.3 / (100 r). Rounding 69.3 to 70 makes it easy to do in your head."),
             P("**Where it breaks.** The approximation ln(1 + r) ≈ r is excellent at 1% (0.5% off) and still good at 7% (2.4% off). At 20% the rule underestimates the doubling time by about 8%, and at 50% by 18%, because ln(1.5) = 0.405 is well below 0.5. Above about 10% a period, use the exact formula.")])),
    CALLOUT("scenario", "Incident: the model whose likelihood was always zero",
            "**Symptom.** A fraud-scoring team compared two models on 5,000 transactions by multiplying each transaction's predicted probability together. Both models scored exactly 0.0, so the comparison script picked the first one alphabetically, and the worse model shipped.",
            "**Mechanism.** With 5,000 probabilities averaging about 0.6, the product is about 0.6⁵⁰⁰⁰ ≈ 10⁻¹¹⁰⁹, far below the smallest float. Both products underflowed to 0.0, and 0.0 == 0.0, so the script saw a tie.",
            "**Fix.** The script was changed to compare the sum of log-probabilities (the log-likelihood). The models scored −2,510 and −2,690, a clear difference. The team also added an assertion that a log-likelihood is finite and below 0, which would have caught the bug on the first run."),
]

L = lesson(
    "0.1",
    lede="Statistics is written in a small vocabulary of numbers, powers and logarithms. **This lesson builds that vocabulary from definitions, and shows the two places it decides whether your code is correct: floats are not real numbers, and products of probabilities must be computed as sums of logs.** Every rule is derived from the definition of a power, and every number is printed by code you can run.",
    objectives=["Explain why a float is not a real number, and compare floats safely",
                "Derive the exponent rules from the definition of a power",
                "Distinguish a percentage-point change from a relative change, and compound changes correctly",
                "Use the log rules to turn products into sums and to change base",
                "Compute a log-likelihood and a log-sum-exp without underflow or overflow"],
    prerequisites=[],
    blocks=blocks,
    takeaways=["A float stores about 15–17 significant digits; **compare floats with a tolerance**, never with `==`.",
               "Since Python 3.12 `sum()` compensates for rounding; `math.fsum` is exact. A plain loop is not.",
               "Every exponent rule follows from \"aⁿ is n copies of a multiplied\"; a^(1/2) is the square root.",
               "Changes **multiply**: −50% then +50% leaves 0.75. Percentage points are not percentages.",
               "**log_b x = y means bʸ = x.** The log is the exponential reflected in y = x, defined only for x > 0.",
               "log(ab) = log a + log b turns a likelihood (a product) into a log-likelihood (a sum).",
               "A product of many probabilities **underflows to 0.0**; always compare models by summed log-probabilities.",
               "Log-sum-exp subtracts the maximum first, so softmax and mixture models never overflow.",
               "Multiplicative data (prices, incomes, times) usually behave better on a log scale."],
    quiz=[Q("In Python 3.14, what does `0.1 + 0.2 == 0.3` evaluate to, and why?",
            ["True, because floats are exact", "False, because 0.1 is stored inexactly", "True, because Python rounds to 15 digits", "An error, because floats cannot be compared"],
            1, "0.1 and 0.2 are repeating fractions in binary, so they are stored as the nearest 64-bit values, and their sum is 0.30000000000000004. Python does not round before comparing. Use math.isclose instead."),
          Q("A conversion rate rises from 4% to 5%. Which description is correct?",
            ["1 point, and a 1% relative rise", "25 points, and a 25% relative rise", "1 point, and a 25% relative rise", "1 point, and a 20% relative rise"],
            2, "The difference 5 − 4 = 1 is measured in percentage points. The relative change is (5 − 4)/4 = 25%. 20% would be (5 − 4)/5, which divides by the new value instead of the old one."),
          Q("Why does log-sum-exp subtract the largest term before exponentiating?",
            ["It makes the result exact", "So that no exponential overflows", "Because logs need positive inputs", "It is required by the log rules"],
            1, "e^1000 overflows a float. Subtracting the maximum m makes every exponent 0 or negative, so each term lies in (0, 1], and adding m back afterwards gives the same answer by the rule log(e^m · s) = m + log s."),
          Q("What is log₂ 64 − log₂ 4?",
            ["4", "16", "60", "log₂ 60"],
            0, "Subtracting logs divides the arguments: log₂(64/4) = log₂ 16 = 4. Answer 16 forgets to take the log; 60 and log₂ 60 subtract the arguments, which is not a log rule.")],
    interview=[IQ("foundation", "Why do we maximise the log-likelihood instead of the likelihood?",
                  "A strong answer gives both reasons: the same maximiser, and numerical safety.",
                  "Two reasons. First, the log is strictly increasing, so whatever parameter maximises the likelihood also maximises its log: nothing changes about the answer. Second, the likelihood of independent data is a product of n probabilities, which underflows to 0.0 for even moderate n, while the log turns it into a sum of n ordinary numbers. A third, practical bonus is that sums are easier to differentiate than products, which matters for gradient-based fitting."),
               IQ("core", "A stock falls 20% one year and rises 20% the next. Is the investor back where they started?",
                  "Interviewers want to hear that changes multiply, and the number.",
                  "No. The value is multiplied by 0.8 and then by 1.2, which is 0.96, a 4% loss. In general (1 − r)(1 + r) = 1 − r², which is below 1 for any non-zero r. The right average growth rate is the geometric mean, √(0.8 × 1.2) − 1 ≈ −2.0% a year, not the arithmetic mean of 0%."),
               IQ("core", "How would you compute the softmax of [1000, 1001, 1002] in code?",
                  "A strong answer names overflow and the shift-invariance that fixes it.",
                  "exp(1000) overflows a 64-bit float, so the naive formula returns inf/inf = nan. Softmax is unchanged by subtracting a constant from every input, because the e^(−c) factor cancels between numerator and denominator. So subtract the maximum first: softmax([−2, −1, 0]) = [0.090, 0.245, 0.665]. In log space the same idea is log-sum-exp, which is what scipy.special.logsumexp and torch.logsumexp implement.")],
)

emit(L, "courses/maths/lessons/00_foundations/0.1.js", "Numbers, Powers and Logarithms")
