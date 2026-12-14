"""Lesson 6.6 — Logistic Regression and Regularisation."""
import json

from mk import (CALLOUT, DL, EX, H2, IQ, MATH, P, PLOT, Q, S, TABLE, code, emit, lesson, run, solution)

NEWTON = """
import json
import numpy as np
rng = np.random.default_rng(12)
n = 60
x = np.sort(rng.uniform(0, 10, n))                 # hours of product use in the first week
p_true = 1 / (1 + np.exp(-(-4.0 + 0.8 * x)))
y = (rng.random(n) < p_true).astype(float)          # 1 = still subscribed after 90 days
X = np.column_stack([np.ones(n), x])
beta = np.zeros(2)
steps = []
for it in range(7):
    p = 1 / (1 + np.exp(-X @ beta))
    ll = np.sum(y * np.log(p) + (1 - y) * np.log(1 - p))
    grad = X.T @ (y - p)
    steps.append({"beta": beta.tolist(), "ll": float(ll), "grad": float(np.linalg.norm(grad))})
    H = X.T @ (X * (p * (1 - p))[:, None])
    beta = beta + np.linalg.solve(H, grad)
print(json.dumps({"x": x.round(3).tolist(), "y": y.tolist(), "steps": steps}))
"""

PATH = """
import json
import numpy as np
from sklearn.datasets import load_diabetes
from sklearn.linear_model import Lasso, Ridge
from sklearn.model_selection import cross_val_score, KFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
X, y = load_diabetes(return_X_y=True)
names = load_diabetes().feature_names
Xs = StandardScaler().fit_transform(X)
alphas = np.logspace(-2, 4, 49)
ridge = [Ridge(alpha=a).fit(Xs, y).coef_.tolist() for a in alphas]
lam = np.logspace(-2, 2, 49)
lasso = [Lasso(alpha=a, max_iter=100000).fit(Xs, y).coef_.tolist() for a in lam]
cv = KFold(10, shuffle=True, random_state=0)
cvl = [-cross_val_score(make_pipeline(StandardScaler(), Lasso(alpha=a, max_iter=100000)), X, y, cv=cv,
                        scoring="neg_mean_squared_error").mean() for a in lam]
print(json.dumps({"names": names, "ra": np.log10(alphas).tolist(), "ridge": ridge,
                  "la": np.log10(lam).tolist(), "lasso": lasso, "cv": cvl}))
"""


def newton_plot():
    d = json.loads(run(NEWTON))
    xs, ys = d["x"], d["y"]
    pts = [{"x": xs[i], "y": ys[i], "tone": "accent", "r": 3.5} for i in range(len(xs))]
    import math
    grid = [i / 10 for i in range(0, 101)]
    def curve(b):
        return [[g, round(1 / (1 + math.exp(-(b[0] + b[1] * g))), 4)] for g in grid]
    fr = [{"label": "the data", "points": pts,
           "note": f"**{len(xs)} customers.** x is hours of use in the first week; y is 1 if they were still subscribed after 90 days. A straight line through these points would predict probabilities below 0 and above 1. Logistic regression instead models the log-odds as linear, ln(p/(1−p)) = β₀ + β₁x, so p = σ(β₀ + β₁x) stays between 0 and 1."}]
    for k in (0, 1, 2, 3, 6):
        st = d["steps"][k]
        b = st["beta"]
        fr.append({"label": f"Newton step {k}", "points": pts, "series": [S(curve(b), "good", label=f"p = σ({b[0]:.2f} + {b[1]:.2f}x)")],
                   "vars": f"β = [{b[0]:.4f}, {b[1]:.4f}]   log-likelihood {st['ll']:.4f}   |gradient| {st['grad']:.2e}",
                   "note": {0: "**Start at β = 0**, which predicts p = 0.5 for everyone. The log-likelihood is n·ln 0.5. The gradient Xᵀ(y − p) points towards a better fit.",
                            1: "**One Newton step**: β ← β + (XᵀWX)⁻¹Xᵀ(y − p), with W = diag(pᵢ(1 − pᵢ)). The curve already has the right direction and roughly the right location.",
                            2: "**Step 2.** The log-likelihood is concave, so Newton's method climbs steadily, and near the top it converges quadratically: the number of correct digits roughly doubles each step.",
                            3: "**Step 3.** The gradient has fallen from 89 to about 1, and the curve now moves only slightly between steps.",
                            6: "**Step 6: converged.** The gradient is at the level of rounding error. These are the maximum-likelihood estimates, and they match statsmodels to every printed digit (see the code below). Each step is a weighted least-squares fit, which is why the method is also called iteratively reweighted least squares (IRLS)."}[k]})
    return PLOT("Fitting logistic regression by Newton's method (IRLS)", "Simulated data from a true model with β₀ = −4, β₁ = 0.8. Step through the iterations.",
                fr, xlim=[0, 10], ylim=[-0.05, 1.05], xlabel="hours of use in week 1", ylabel="P(still subscribed)", hint="Six steps")


def path_plot():
    d = json.loads(run(PATH))
    names = d["names"]
    tones = ["accent", "good", "warn", "crit", "muted"]
    show = {"bmi": "accent", "s5": "good", "bp": "warn", "s1": "crit", "s2": "crit"}
    def lines(xv, coefs, labelled=True):
        out = []
        for j, nm in enumerate(names):
            tone = show.get(nm, "muted")
            kw = {"label": nm} if (labelled and nm in show) else {}
            if nm == "s2":
                kw["dash"] = "4 3"
            out.append(S([[round(xv[i], 3), round(coefs[i][j], 3)] for i in range(len(xv))], tone, **kw))
        return out
    cv = d["cv"]
    i_best = min(range(len(cv)), key=lambda i: cv[i])
    la = d["la"]
    best = la[i_best]
    nz = sum(1 for c in d["lasso"][i_best] if abs(c) > 1e-9)
    lo, hi = min(cv), max(cv)
    cvn = [[round(la[i], 3), round(-40 + 80 * (cv[i] - lo) / (hi - lo), 3)] for i in range(len(la))]
    s1_0, s2_0 = d["lasso"][0][names.index("s1")], d["lasso"][0][names.index("s2")]
    fr = [
        {"label": "ridge path", "series": lines(d["ra"], d["ridge"]),
         "note": f"**Ridge coefficients on the diabetes data (10 standardised predictors, 442 patients) as the penalty α grows**, left to right on a log scale. Every coefficient shrinks smoothly towards zero, and none reaches it exactly. Note s1 and s2 (two correlated blood measurements): unpenalised they are large and of opposite sign ({s1_0:.0f} and {s2_0:.0f}), the multicollinearity symptom from lesson 6.3, and ridge pulls them together first."},
        {"label": "lasso path", "series": lines(la, d["lasso"]),
         "note": "**Lasso coefficients as its penalty λ grows.** Coefficients hit exactly zero one after another, so lasso selects variables: at λ = 30 only bmi and s5 remain, and by λ = 100 every coefficient is zero. Lesson 2.5 explains why: the L1 constraint region is a diamond whose corners lie on the axes. Note that the scales of α and λ differ between the two libraries' objectives, so the x-axes are not comparable."},
        {"label": "choosing λ by cross-validation", "series": lines(la, d["lasso"], labelled=False) + [S(cvn, "accent", width=3, label="10-fold CV error (rescaled)")],
         "vlines": [{"x": round(best, 3), "tone": "good", "label": f"best λ = {10 ** best:.2f}"}],
         "note": f"**The penalty is chosen on held-out data, not on the training fit.** The thick line is the 10-fold cross-validated mean squared error (rescaled to fit this plot): {lo:.0f} at its minimum, against {cv[0]:.0f} with almost no penalty and {cv[-1]:.0f} with the heaviest. At the best λ = {10 ** best:.2f}, {nz} of 10 coefficients are non-zero. The training error always prefers λ = 0; only held-out error reveals the trade-off between variance and bias."},
    ]
    return PLOT("Ridge and lasso coefficient paths, and choosing the penalty", "Linear regression on scikit-learn's bundled diabetes dataset, with standardised predictors.",
                fr, xlim=[-2, 4], ylim=[-45, 45], xlabel="log₁₀ penalty", ylabel="coefficient", hint="Three steps")


blocks = [
    H2("01", "model", "Modelling a probability with a linear predictor"),
    P("When the outcome is yes or no (churned, clicked, defaulted), we want P(y = 1 | x). A linear model for p itself fails because p must stay in [0, 1]. Logistic regression applies the linear model to the **log-odds** (lessons 0.1 and 0.2), the one transform that maps (0, 1) onto the whole real line:"),
    MATH(r"\log\frac{p_i}{1 - p_i} = \mathbf{x}_i^\top\boldsymbol\beta \quad\Longleftrightarrow\quad p_i = \sigma(\mathbf{x}_i^\top\boldsymbol\beta) = \frac{1}{1 + e^{-\mathbf{x}_i^\top\boldsymbol\beta}}"),
    DL(("pᵢ", "probability that observation i has y = 1, given its predictors"),
       ("xᵢ", "row i of the design matrix, with a leading 1 for the intercept"),
       ("β", "coefficients: βⱼ is the change in log-odds per unit of xⱼ, holding the others fixed"),
       ("σ", "the sigmoid, the inverse of the logit")),
    P("**Interpreting a coefficient.** A one-unit increase in xⱼ adds βⱼ to the log-odds, which multiplies the odds by e^βⱼ, the **odds ratio**. With β₁ = 0.8 per hour, each extra hour multiplies the odds of staying by e^0.8 ≈ 2.23. The effect on the probability itself is not constant: it is largest where p is near 0.5 (the slope of σ there is β/4, the \"divide by 4\" rule) and small near 0 or 1."),
    H2("02", "mle", "The likelihood, its gradient and its Hessian"),
    P("There is no closed form like the normal equations, so β is estimated by maximum likelihood (lesson 5.2). Each yᵢ is Bernoulli(pᵢ), so the log-likelihood and its derivatives are:"),
    MATH(r"\ell(\boldsymbol\beta) = \sum_i \big[y_i \log p_i + (1 - y_i)\log(1 - p_i)\big] \qquad \nabla\ell = X^\top(\mathbf{y} - \mathbf{p}) \qquad \nabla^2\ell = -X^\top W X,\; W = \operatorname{diag}\big(p_i(1 - p_i)\big)"),
    P("The derivation uses one fact from lesson 2.7: σ′(z) = σ(z)(1 − σ(z)). Then ∂ℓ/∂β = Σ (yᵢ − pᵢ)xᵢ, prediction error times input, the same form as least squares. The Hessian −XᵀWX is negative definite when X has full rank, so ℓ is **concave** and has at most one maximum (lesson 2.4). The negative log-likelihood is exactly the **binary cross-entropy** loss used to train classifiers (lesson 3.8)."),
    P("**Newton's method** uses both derivatives: β ← β + (XᵀWX)⁻¹Xᵀ(y − p). Rearranged, each step is a weighted least-squares regression, the origin of the name IRLS. The inverse of the information matrix XᵀWX at the optimum is also the estimated covariance of β̂, which gives the standard errors."),
    newton_plot(),
    code("Newton's method by hand, against statsmodels and scikit-learn", """
        import numpy as np
        import statsmodels.api as sm
        from sklearn.linear_model import LogisticRegression

        rng = np.random.default_rng(12)
        n = 60
        x = np.sort(rng.uniform(0, 10, n))
        y = (rng.random(n) < 1 / (1 + np.exp(-(-4.0 + 0.8 * x)))).astype(float)
        X = np.column_stack([np.ones(n), x])

        beta = np.zeros(2)
        for _ in range(25):
            p = 1 / (1 + np.exp(-X @ beta))
            W = p * (1 - p)
            step = np.linalg.solve(X.T @ (X * W[:, None]), X.T @ (y - p))
            beta += step
            if np.max(np.abs(step)) < 1e-10:
                break
        p = 1 / (1 + np.exp(-X @ beta))
        se = np.sqrt(np.diag(np.linalg.inv(X.T @ (X * (p * (1 - p))[:, None]))))
        print("by hand:      beta", beta.round(4), " se", se.round(4), " odds ratio per hour", np.exp(beta[1]).round(3))

        m = sm.Logit(y, X).fit(disp=0)
        print("statsmodels:  beta", m.params.round(4), " se", m.bse.round(4))
        sk = LogisticRegression(alpha=0.0).fit(x.reshape(-1, 1), y)    # alpha=0: no penalty
        print("scikit-learn: beta", np.round([sk.intercept_[0], sk.coef_[0, 0]], 4))
        print(f"P(stay) at 2, 5 and 8 hours: {m.predict(np.array([[1, 2], [1, 5], [1, 8]])).round(3)}")
    """),
    CALLOUT("trap", "Perfect separation: the MLE does not exist",
            "If some combination of predictors separates the 1s from the 0s perfectly, the likelihood keeps increasing as the coefficients grow, and the maximum is at infinity. Software then reports huge coefficients with huge standard errors, a convergence warning, or, in scikit-learn, quietly returns a finite answer only because its default applies a penalty. The trap is a rare category that happens to have only one outcome in your sample, such as a feature that is 1 for three customers who all churned. Lesson 5.2 shows the unpenalised fit running away. Remedies: merge or drop the category, collect more data, or deliberately add a penalty (ridge, or Firth's correction), and say that you did."),
    H2("03", "reg", "Regularisation: ridge and lasso as penalised likelihood"),
    P("With many predictors, or correlated ones, maximum likelihood and least squares overfit: coefficients become large and unstable, and predictions on new data suffer. Regularisation adds a penalty on the size of β to the loss being minimised. The intercept is not penalised, and predictors must be standardised first, or the penalty treats a coefficient measured in grams differently from one measured in kilograms."),
    MATH(r"\text{ridge: } \min_{\boldsymbol\beta}\; \text{loss}(\boldsymbol\beta) + \lambda\sum_j \beta_j^2 \qquad\qquad \text{lasso: } \min_{\boldsymbol\beta}\; \text{loss}(\boldsymbol\beta) + \lambda\sum_j |\beta_j|"),
    P("For least squares, ridge has a closed form, β̂ = (XᵀX + λI)⁻¹Xᵀy. Adding λ to every eigenvalue of XᵀX makes it invertible even with collinear columns (lessons 1.3 and 6.3), at the cost of bias towards zero. Lasso has no closed form, but its corners make some coefficients exactly zero (lesson 2.5). Both have a Bayesian reading (lesson 5.12): ridge is the posterior mode under a normal prior on β, and lasso under a Laplace prior."),
    path_plot(),
    TABLE(["", "Ridge (L2)", "Lasso (L1)", "Elastic net"],
          [["Penalty", "λΣβⱼ²", "λΣ|βⱼ|", "mix of both"],
           ["Exact zeros", "never", "yes: selects variables", "yes"],
           ["Correlated predictors", "shares weight among them", "picks one, somewhat arbitrarily", "keeps groups together"],
           ["Closed form (least squares)", "(XᵀX + λI)⁻¹Xᵀy", "none: coordinate descent", "none"],
           ["Bayesian prior", "normal", "Laplace", "a mixture"],
           ["scikit-learn", "Ridge(alpha), LogisticRegression(alpha)", "Lasso(alpha)", "ElasticNet, or LogisticRegression(alpha, l1_ratio)"]],
          caption="Choose λ by cross-validation in every case. Penalty scales differ between classes and libraries, so compare λ values only within one implementation."),
    CALLOUT("insight", "Check what a library's penalty parameter means",
            "Libraries define the penalty differently. In scikit-learn 1.10, `Ridge(alpha)` minimises ‖y − Xβ‖² + α‖β‖²; `Lasso(alpha)` minimises ‖y − Xβ‖²/(2n) + α‖β‖₁; and `LogisticRegression(alpha)` minimises the summed log-loss plus α‖β‖²/2. Older code passed `C`, the inverse of the penalty strength, and a `penalty=` argument; 1.10 replaced these with `alpha` (= 1/C) and `l1_ratio`, and `alpha=0` means no penalty. Before comparing results across tools or versions, read the objective in the documentation."),
    TABLE(["Quantity", "Linear regression", "Logistic regression"],
          [["Model", "E[y | x] = xᵀβ", "logit P(y = 1 | x) = xᵀβ"],
           ["Loss", "squared error", "cross-entropy (negative log-likelihood)"],
           ["Gradient", "−Xᵀ(y − Xβ)", "−Xᵀ(y − p)"],
           ["Solution", "closed form: normal equations", "iterative: Newton / IRLS, or gradient descent"],
           ["Coefficient meaning", "change in y per unit x", "change in log-odds; e^β is an odds ratio"],
           ["Standard errors", "s²(XᵀX)⁻¹", "(XᵀWX)⁻¹ at the MLE"],
           ["Fit measure", "R², RMSE", "log-loss, AUC, calibration"]],
          caption="The two models share one structure: a linear predictor, a loss from a likelihood, and a gradient of the form Xᵀ(error)."),
    EX("Logistic regression with an L2 penalty, from scratch", "advanced", 40,
       ["Implement penalised logistic regression by Newton's method, check it against scikit-learn, and show how the penalty rescues a separated dataset."],
       ["Write `fit_logistic(X, y, alpha)` that minimises the summed log-loss plus (alpha/2)‖β‖², without penalising the intercept, using Newton steps",
        "Check against `LogisticRegression(alpha=alpha)` for alpha = 0, 1 and 10 on simulated data with three predictors",
        "Build a perfectly separated dataset and show what happens to the unpenalised coefficients as iterations continue, and that alpha = 1 gives a finite answer",
        "Report odds ratios with 95% confidence intervals from the unpenalised fit on the non-separated data"],
       "The penalised gradient is Xᵀ(y − p) − alpha·β with the intercept entry of the penalty term set to zero, and the Hessian gains alpha on the diagonal except for the intercept.",
       solution("penalised_logistic.py", """
           import numpy as np
           from scipy import stats
           from sklearn.linear_model import LogisticRegression

           def fit_logistic(X, y, alpha=0.0, iters=50):
               Xd = np.column_stack([np.ones(len(y)), X])
               k = Xd.shape[1]
               pen = np.full(k, alpha); pen[0] = 0.0          # do not penalise the intercept
               beta = np.zeros(k)
               for it in range(iters):
                   p = 1 / (1 + np.exp(-Xd @ beta))
                   grad = Xd.T @ (y - p) - pen * beta
                   H = Xd.T @ (Xd * (p * (1 - p))[:, None]) + np.diag(pen)
                   step = np.linalg.solve(H, grad)
                   beta += step
                   if np.max(np.abs(step)) < 1e-10:
                       break
               return beta, np.linalg.inv(H), it + 1

           rng = np.random.default_rng(0)
           n = 300
           X = rng.normal(size=(n, 3))
           y = (rng.random(n) < 1 / (1 + np.exp(-(0.5 + X @ [1.5, -1.0, 0.0])))).astype(float)
           for a in (0.0, 1.0, 10.0):
               b, _, _ = fit_logistic(X, y, a)
               sk = LogisticRegression(alpha=a, tol=1e-10, max_iter=1000).fit(X, y)
               print(f"alpha {a:>4}: mine {b.round(4)}  sklearn {np.r_[sk.intercept_, sk.coef_[0]].round(4)}")

           b, cov, _ = fit_logistic(X, y, 0.0)
           se = np.sqrt(np.diag(cov))
           z = stats.norm.ppf(0.975)
           for j in range(1, 4):
               print(f"x{j}: odds ratio {np.exp(b[j]):.3f}  95% CI ({np.exp(b[j] - z * se[j]):.3f}, {np.exp(b[j] + z * se[j]):.3f})")

           xs = np.array([[-2.0], [-1.0], [-0.5], [0.5], [1.0], [2.0]])
           ys = np.array([0, 0, 0, 1, 1, 1.0])                 # perfectly separated at 0
           for iters in (5, 10, 20):
               b, _, _ = fit_logistic(xs, ys, 0.0, iters)
               print(f"separated, no penalty, {iters:>2} iterations: slope {b[1]:.2f}")
           b, _, used = fit_logistic(xs, ys, 1.0)
           print(f"separated, alpha = 1: slope {b[1]:.4f} after {used} iterations")
       """, [P("**Agreement.** The Newton fit matches scikit-learn's to the printed precision for every alpha, which confirms the objective it minimises: summed log-loss plus (alpha/2)‖β‖², with the intercept unpenalised. The coefficients shrink towards zero as alpha grows."),
             P("**Odds ratios.** The confidence intervals are formed on the log-odds scale, β̂ ± 1.96·SE, and then exponentiated, so they are not symmetric around the odds ratio. The interval for x₃, whose true coefficient is 0, includes 1."),
             P("**Separation.** Without a penalty the slope keeps growing with every iteration, because the likelihood has no maximum. With alpha = 1 the penalised objective is strictly concave with a finite maximum, and Newton's method converges in a few iterations.")])),
    CALLOUT("scenario", "Incident: a credit model whose strongest feature was a data leak",
            "**Symptom.** A default-prediction model reported an odds ratio of over 10⁶ for a feature called `collections_flag`, with a standard error larger than the coefficient, and near-perfect validation AUC. In production its performance was ordinary.",
            "**Mechanism.** The flag was set **after** an account defaulted, so in the training data it separated defaulters perfectly. The likelihood had no maximum, the coefficient ran off towards infinity, and a library default L2 penalty stopped it at a large finite value, which hid the problem. In production the flag was never set at prediction time.",
            "**Fix.** The team removed features recorded after the prediction date and added two automatic checks to training: an alert when any coefficient's standard error exceeds its value by a large factor, and a refit without the default penalty to detect separation. A huge odds ratio with a huge standard error is a signature of separation, and separation in real data is usually a leak or a tiny category, not a real effect."),
]

L = lesson(
    "6.6",
    lede="Logistic regression models a probability by making the log-odds linear in the predictors, and it is the base of most classification models. **This lesson derives its likelihood, gradient and Hessian, fits it by Newton's method and checks the result against statsmodels and scikit-learn, interprets coefficients as odds ratios, and then adds ridge and lasso penalties, with coefficient paths and a cross-validated choice of penalty.** It also covers perfect separation, the failure that makes coefficients run off to infinity.",
    objectives=["Write the logistic model in log-odds form and interpret a coefficient as an odds ratio",
                "Derive the log-likelihood, its gradient Xᵀ(y − p) and its Hessian −XᵀWX",
                "Fit logistic regression by Newton's method (IRLS) and compute standard errors",
                "Explain ridge and lasso as penalised likelihoods and read their coefficient paths",
                "Recognise perfect separation and choose a penalty strength by cross-validation"],
    prerequisites=["6.5", "5.2", "2.5"],
    blocks=blocks,
    takeaways=["Logistic regression makes the **log-odds linear**: logit p = xᵀβ, so p = σ(xᵀβ).",
               "e^βⱼ is an **odds ratio**; the effect on p is largest near p = 0.5, about βⱼ/4.",
               "Gradient **Xᵀ(y − p)**, Hessian **−XᵀWX** with W = diag(p(1 − p)); the log-likelihood is concave.",
               "Newton's method is **IRLS**; (XᵀWX)⁻¹ at the optimum gives the standard errors.",
               "Negative log-likelihood = **binary cross-entropy**, the standard classification loss.",
               "**Perfect separation** sends the MLE to infinity: huge β with huge SE usually means a leak or a tiny category.",
               "Ridge adds λΣβ², shrinks smoothly, and fixes collinearity; **lasso** adds λΣ|β| and sets coefficients to exactly zero.",
               "Standardise predictors, do not penalise the intercept, and **choose λ by cross-validation**.",
               "Penalty parameters differ between libraries; in scikit-learn 1.10 `LogisticRegression(alpha)` replaced `C` and `penalty`."],
    quiz=[Q("A logistic regression has β = 0.4 for a predictor. What does a one-unit increase do?",
            ["Adds 0.4 to the probability", "Multiplies the odds by about 1.49", "Multiplies the probability by 1.49", "Adds 40% to the probability"],
            1, "β is on the log-odds scale, so the odds are multiplied by e^0.4 ≈ 1.49. The change in probability depends on where you start; near p = 0.5 it is about 0.4/4 = 0.1."),
          Q("Why does logistic regression need an iterative fit when linear regression does not?",
            ["Its loss function is not convex", "Its score equations are non-linear", "It has more parameters to estimate", "Its predictors must be standardised"],
            1, "Setting Xᵀ(y − p) = 0 gives equations that are non-linear in β, because p = σ(Xβ). They have no closed-form solution, but the log-likelihood is concave, so Newton's method converges to the unique maximum."),
          Q("A fitted model reports a coefficient of 18.2 with a standard error of 1,450. What is the most likely cause?",
            ["A very strong real effect", "Perfect separation", "Too much regularisation", "Heavy-tailed errors"],
            1, "A huge coefficient with an even larger standard error is the signature of separation: the likelihood keeps increasing as the coefficient grows. Strong regularisation would shrink the coefficient, not inflate it."),
          Q("Which statement about lasso and ridge is correct?",
            ["Ridge sets some coefficients to zero", "Lasso can set coefficients to zero", "Both need no standardisation", "Both penalise the intercept"],
            1, "The L1 penalty's corners produce exact zeros, so lasso selects variables. Ridge shrinks but never reaches zero. Both need standardised predictors, and the intercept is normally left unpenalised.")],
    interview=[IQ("core", "Derive the gradient of the logistic regression log-likelihood.",
                  "A strong answer uses σ′ = σ(1 − σ) and arrives at Xᵀ(y − p), then notes concavity.",
                  "For one observation ℓᵢ = yᵢ log pᵢ + (1 − yᵢ) log(1 − pᵢ) with pᵢ = σ(zᵢ), zᵢ = xᵢᵀβ. Since σ′(z) = σ(z)(1 − σ(z)), dℓᵢ/dzᵢ = yᵢ(1 − pᵢ) − (1 − yᵢ)pᵢ = yᵢ − pᵢ, and dzᵢ/dβ = xᵢ. Summing, ∇ℓ = Σ(yᵢ − pᵢ)xᵢ = Xᵀ(y − p). Differentiating again gives −Σpᵢ(1 − pᵢ)xᵢxᵢᵀ = −XᵀWX, negative definite for full-rank X, so the log-likelihood is concave and any maximum is unique."),
               IQ("core", "How do you interpret a logistic regression coefficient for a non-technical stakeholder?",
                  "Interviewers look for odds ratios, the difference between odds and probability, and a concrete example.",
                  "I convert it to an odds ratio: β = 0.7 means each unit multiplies the odds by e^0.7 ≈ 2. Then, because people think in probabilities, I give concrete cases: for a customer at a 10% baseline, doubling the odds gives about 18%; at 50% it gives about 67%. I also say what was held constant and that it is an association unless the design supports a causal claim."),
               IQ("advanced", "When would you prefer lasso over ridge, and what are the risks?",
                  "A strong answer covers sparsity, correlated predictors, instability of selection and post-selection inference.",
                  "Lasso when I believe only a few predictors matter or need a sparse, cheap model, since it sets coefficients exactly to zero. Ridge when many small effects are plausible or predictors are strongly correlated: lasso then picks one of a correlated group almost arbitrarily, and the selection changes between resamples, while ridge shares the weight. Elastic net is a compromise. The risks: selected variables are not proof of importance, and p-values computed after lasso selection are invalid unless a post-selection method is used. In both cases I standardise and choose λ by cross-validation, often taking the largest λ within one standard error of the minimum for a simpler model.")],
)

emit(L, "courses/maths/lessons/06_applied/6.6.js", "Logistic Regression and Regularisation")
