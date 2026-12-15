"""Lesson 0.1 — The Maths Every Model Uses."""
from mk import (CALLOUT, Chain, EX, H2, IQ, MATH, P, PLOT, Q, TABLE, emit, lesson)

C = Chain(data=False)
M = "../maths/lesson.html?id="

DATA = '''
import numpy as np
rng = np.random.default_rng(0)
n = 200
X = np.column_stack([np.ones(n), rng.normal(size=n), rng.normal(size=n)])   # a column of ones for the intercept
w_true = np.array([0.5, 2.0, -1.0])
y = X @ w_true + rng.normal(scale=0.5, size=n)                               # a regression target
print("X is", X.shape, " first rows:\\n", X[:3].round(3))
print("y[:3] =", y[:3].round(3))
'''

LINALG = '''
from sklearn.linear_model import LinearRegression
w_normal = np.linalg.solve(X.T @ X, X.T @ y)          # the normal equations  (XᵀX) w = Xᵀy
w_lstsq = np.linalg.lstsq(X, y, rcond=None)[0]       # the numerically safer route (QR/SVD)
sk = LinearRegression(fit_intercept=False).fit(X, y)
print("normal equations:", w_normal.round(4))
print("lstsq:           ", w_lstsq.round(4))
print("scikit-learn:    ", sk.coef_.round(4))
print("prediction for row 0: X[0] @ w =", round(X[0] @ w_normal, 4), " (y[0] =", round(y[0], 4), ")")
'''

PCA_ = '''
from sklearn.decomposition import PCA
Z = X[:, 1:] @ np.array([[1.0, 0.0], [0.8, 0.6]])     # two correlated features
Zc = Z - Z.mean(axis=0)
cov = Zc.T @ Zc / (len(Z) - 1)                         # the covariance matrix
vals, vecs = np.linalg.eigh(cov)
order = vals.argsort()[::-1]
print("covariance:\\n", cov.round(3))
print("eigenvalues:", vals[order].round(3), " share of variance:", (vals[order] / vals.sum()).round(3))
pc1 = vecs[:, order[0]]
skpc = PCA(2).fit(Z).components_[0]
print("first eigenvector:", pc1.round(4), "  sklearn PCA component:", skpc.round(4),
      "  same direction:", np.isclose(abs(pc1 @ skpc), 1.0))
'''

GRAD = '''
def mse(w):
    r = X @ w - y
    return r @ r / len(y)

def mse_grad(w):                                      # derived:  ∇ = (2/n) Xᵀ(Xw − y)
    return 2 / len(y) * X.T @ (X @ w - y)

w0 = np.zeros(3)
eps = 1e-6
numeric = np.array([(mse(w0 + eps * e) - mse(w0 - eps * e)) / (2 * eps) for e in np.eye(3)])
print("analytic gradient at w=0:", mse_grad(w0).round(5))
print("finite differences:      ", numeric.round(5))
print("gradient at the solution:", mse_grad(w_normal).round(8), "  <- zero, as a minimum requires")
'''

LOGIT = '''
from sklearn.linear_model import LogisticRegression
yb = (X @ np.array([-0.3, 1.5, -1.0]) + rng.logistic(size=n) > 0).astype(int)   # a binary target
sig = lambda z: 1 / (1 + np.exp(-z))

def log_loss(w):                                      # = negative log-likelihood / n
    p = sig(X @ w)
    return -np.mean(yb * np.log(p) + (1 - yb) * np.log(1 - p))

def log_loss_grad(w):                                 # chain rule:  ∇ = Xᵀ(σ(Xw) − y) / n
    return X.T @ (sig(X @ w) - yb) / len(yb)

w = np.zeros(3)
history = []
for step in range(3001):
    if step in (0, 10, 100, 1000, 3000):
        history.append((step, round(log_loss(w), 5), w.round(3).tolist()))
    w -= 1.0 * log_loss_grad(w)                       # gradient descent, learning rate 1.0
for h in history:
    print(f"step {h[0]:>4}: loss {h[1]:.5f}  w = {h[2]}")
ref = LogisticRegression(alpha=0, fit_intercept=False, max_iter=5000).fit(X, yb)   # alpha=0: no penalty
print("scikit-learn (no penalty):", ref.coef_[0].round(3), "  loss", round(log_loss(ref.coef_[0]), 5))
'''

BAYES = '''
# A fraud model flags 95% of frauds and wrongly flags 2% of honest transactions. Fraud is 0.5% of traffic.
p_fraud, recall, fpr = 0.005, 0.95, 0.02
p_flag = recall * p_fraud + fpr * (1 - p_fraud)          # law of total probability
precision = recall * p_fraud / p_flag                    # Bayes' theorem: P(fraud | flagged)
print(f"P(flagged) = {p_flag:.4f}   P(fraud | flagged) = {precision:.3f}")
# check by simulation
rng2 = np.random.default_rng(1)
fraud = rng2.random(1_000_000) < p_fraud
flag = np.where(fraud, rng2.random(fraud.size) < recall, rng2.random(fraud.size) < fpr)
print(f"simulated precision on a million transactions: {fraud[flag].mean():.3f}")
'''

STATS = '''
# A classifier that is right 85% of the time, scored on test sets of different sizes
true_acc = 0.85
rng3 = np.random.default_rng(2)
for m in (50, 200, 1000):
    accs = rng3.binomial(m, true_acc, size=10_000) / m
    se = np.sqrt(true_acc * (1 - true_acc) / m)
    print(f"test size {m:>4}: middle 95% of measured accuracies {np.percentile(accs, 2.5):.3f}–{np.percentile(accs, 97.5):.3f}"
          f"   formula ±1.96·SE = ±{1.96 * se:.3f}")
'''

b_data = C.code("One small dataset for the whole lesson (executed)", DATA)
b_lin = C.code("Fitting a linear model is solving a linear system (executed)", LINALG)
b_pca = C.code("PCA is an eigenvector of the covariance matrix (executed)", PCA_)
b_grad = C.code("A derived gradient, checked numerically (executed)", GRAD)
b_logit = C.code("Logistic regression: chain rule, likelihood and gradient descent together (executed)", LOGIT)
b_bayes = C.code("Bayes' theorem decides what an alert means (executed)", BAYES)
b_stats = C.code("A test score is an estimate with sampling error (executed)", STATS)

HIST = '''
true_acc = 0.85
rng4 = np.random.default_rng(3)
out = {}
for m in (50, 200, 1000):
    accs = rng4.binomial(m, true_acc, size=20_000) / m
    w = max(1 / m, 0.005)                                  # one bar per possible score (or per 0.005)
    e = np.arange(0.6, 1.0 + w, w) - w / 2
    h, e = np.histogram(accs, bins=e)
    out[m] = {"h": (h / h.sum() / w).tolist(), "e": e.tolist(), "lo": float(np.percentile(accs, 2.5)), "hi": float(np.percentile(accs, 97.5))}
print(json.dumps(out))
'''
hist = C.json(HIST)
frames = []
ymax = max(max(v["h"]) for v in hist.values()) * 1.15
for m, note in (("50", "**50 test examples.** The same model, whose true accuracy is 85%, measures anywhere from {lo:.0%} to {hi:.0%} in 95% of test sets. Two models whose scores differ by five points on 50 examples may well be equally good."),
                ("200", "**200 test examples.** The middle 95% narrows to {lo:.1%}–{hi:.1%}. The width shrinks with the square root of the test size: four times the data halves the spread."),
                ("1000", "**1,000 test examples.** Now {lo:.1%}–{hi:.1%}. This is why a held-out score is reported with an interval, and why cross-validation's fold-to-fold spread matters: statistics tells you how much of a difference is noise.")):
    v = hist[m]
    bars = [{"x0": v["e"][i], "x1": v["e"][i + 1], "y": h, "tone": "accent" if v["lo"] <= (v["e"][i] + v["e"][i + 1]) / 2 <= v["hi"] else "muted"}
            for i, h in enumerate(v["h"]) if h > 0 and v["e"][i] >= 0.66]
    frames.append({"label": f"n = {m}", "bars": bars, "vlines": [{"x": 0.85, "tone": "good", "label": "true 85%"}],
                   "vars": f"test size {m}: 95% of measured accuracies between {v['lo']:.3f} and {v['hi']:.3f}",
                   "note": note.format(lo=v["lo"], hi=v["hi"])})
trace = PLOT("How much a test accuracy moves by chance",
             "20,000 simulated test sets for a classifier whose true accuracy is 85%. Bar area is the share of test sets; blue bars hold the middle 95% of measured accuracies.",
             frames, xlim=[0.66, 1.0], ylim=[0, ymax], xlabel="measured accuracy", ylabel="density", hint="Three test sizes")

EXSOL = '''
import numpy as np
from sklearn.linear_model import Ridge

rng = np.random.default_rng(0)
n = 200
X = np.column_stack([rng.normal(size=n), rng.normal(size=n), rng.normal(size=n)])
X[:, 2] = X[:, 1] + rng.normal(scale=0.05, size=n)     # two nearly identical features
y = X @ np.array([2.0, -1.0, 0.0]) + rng.normal(scale=0.5, size=n)

def ridge_closed_form(X, y, lam):
    # minimise ||y - Xw||^2 + lam ||w||^2: gradient -2Xᵀ(y - Xw) + 2 lam w = 0  =>  (XᵀX + lam I) w = Xᵀy
    return np.linalg.solve(X.T @ X + lam * np.eye(X.shape[1]), X.T @ y)

for lam in (0.0, 1.0, 10.0, 100.0):
    w = ridge_closed_form(X, y, lam)
    sk = Ridge(alpha=lam, fit_intercept=False, solver="cholesky").fit(X, y).coef_ if lam > 0 else w
    print(f"lambda {lam:>5}: w = {w.round(3)}   matches sklearn: {np.allclose(w, sk)}   "
          f"condition number of XᵀX + lam·I: {np.linalg.cond(X.T @ X + lam * np.eye(3)):,.0f}")
'''

blocks = [
    H2("01", "map", "Four kinds of maths, one model"),
    P("**Every model in this course is built from four kinds of mathematics.** Linear algebra stores the data and computes predictions. Calculus says which way to change the parameters to reduce the error. Probability turns scores into beliefs and defines what 'error' means. Statistics says how much a measured score can be trusted. This lesson shows each one doing its job on the same small dataset, with every result checked against scikit-learn, and points to the lesson in the Maths course that teaches it properly."),
    TABLE(["Maths", "What it does in ML", "Where it appears in this course", "Learn it in the Maths course"],
          [["Vectors and matrices", "Data is a matrix X; a linear prediction is Xw", "Linear and logistic regression, k-NN distances, PCA", f"[1.1 Vectors]({M}1.1), [1.3 Rank and invertibility]({M}1.3)"],
           ["Eigenvectors, SVD", "Directions of greatest variance; stable least squares", "PCA (7.4), recommenders (11.4)", f"[1.4 Eigenvalues]({M}1.4), [1.5 SVD]({M}1.5)"],
           ["Derivatives, gradients, chain rule", "Which way to move each parameter to reduce the loss", "Gradient descent (1.8), boosting (6.3), neural nets (11.6)", f"[2.1 Chain rule]({M}2.1), [2.2 Gradients]({M}2.2)"],
           ["Optimisation, convexity", "Whether training finds the best parameters", "Every fit; regularisation (4.3); SVMs (5.3)", f"[2.3 Gradient descent]({M}2.3), [2.4 Convexity]({M}2.4)"],
           ["Probability, Bayes", "Predicted probabilities, likelihood, base rates", "Logistic regression (4.5), Naive Bayes, calibration, fraud (12.5)", f"[3.6 Bayes]({M}3.6), [5.2 Maximum likelihood]({M}5.2)"],
           ["Expectation, variance", "Bias–variance decomposition; expected loss", "Bias and variance (1.3), ensembles (6.2)", f"[3.3 Expectation and variance]({M}3.3)"],
           ["Sampling, standard error, tests", "How far a score can move by chance", "Validation (1.6), metrics (2.x), A/B tests for models", f"[5.1 Standard error and the CLT]({M}5.1), [5.3 Confidence intervals]({M}5.3)"],
           ["Entropy, KL divergence", "Log-loss and tree splits", "Trees (6.1), log-loss (2.3)", f"[3.8 Information theory]({M}3.8)"]],
          caption="If a row is unfamiliar, the linked Maths lesson teaches it from the beginning, with worked numbers and code. You do not need all of it before starting: each ML lesson re-derives what it uses."),
    b_data,
    H2("02", "linalg", "Linear algebra: data, predictions and fits"),
    P("**A dataset is a matrix**: one row per example, one column per feature, plus a column of ones so the intercept is just another weight. A linear model's predictions for every row at once are the matrix–vector product Xw."),
    MATH(r"\hat{\mathbf y}=X\mathbf w,\qquad \min_{\mathbf w}\lVert \mathbf y-X\mathbf w\rVert^2\;\Longrightarrow\;X^\top X\,\mathbf w=X^\top\mathbf y",
         "X is n × d (examples × features), w has d weights, ŷ has n predictions. Setting the gradient of the squared error to zero gives the normal equations, a d × d linear system."),
    b_lin,
    P("**Three routes, one answer**: solving the normal equations, `lstsq` (which avoids forming XᵀX and is safer when features are nearly collinear), and scikit-learn. The recovered weights are close to the true 0.5, 2.0 and −1.0; the gap is the noise in y. Fitting a linear regression *is* solving a linear system."),
    b_pca,
    P("**PCA's first component is the top eigenvector of the covariance matrix** — the direction along which the data varies most — and its eigenvalue is the variance along it. scikit-learn computes it through the SVD instead, and gets the same direction (possibly with the opposite sign, which means the same line)."),
    H2("03", "calculus", "Calculus: which way to move"),
    MATH(r"L(\mathbf w)=\tfrac1n\lVert X\mathbf w-\mathbf y\rVert^2,\qquad \nabla L=\tfrac{2}{n}X^\top(X\mathbf w-\mathbf y)",
         "The gradient ∇L is a vector with one entry per weight: how fast the loss rises as that weight increases. Moving against it lowers the loss."),
    b_grad,
    P("**Checking a derived gradient against finite differences** — nudging each weight a tiny amount and watching the loss — is the standard way to catch a mistake in a derivation or in code. At the least-squares solution the gradient is zero: that is the condition the normal equations express."),
    CALLOUT("trap", "A gradient bug can still train",
            "A wrong gradient that points roughly downhill will still lower the loss, just to the wrong place or slowly — so a training curve that goes down proves nothing. Compare the analytic gradient with finite differences once, on a small problem, before trusting it."),
    H2("04", "probability", "Probability: likelihood and base rates"),
    MATH(r"p_i=\sigma(\mathbf x_i^\top\mathbf w)=\frac{1}{1+e^{-\mathbf x_i^\top\mathbf w}},\qquad L(\mathbf w)=-\frac1n\sum_i\big[y_i\log p_i+(1-y_i)\log(1-p_i)\big],\qquad \nabla L=\tfrac1n X^\top(\mathbf p-\mathbf y)",
         "Log-loss is the negative log-likelihood of the labels under the model, so minimising it is maximum likelihood. Its gradient comes from the chain rule: the sigmoid's derivative p(1 − p) cancels neatly, leaving the prediction error times the features."),
    b_logit,
    P("**All four kinds of maths in one fit**: a matrix product makes the scores, the sigmoid turns them into probabilities, the chain rule gives the gradient of the likelihood, and gradient descent follows it. By step 100 the loss has stopped falling, and the weights agree with scikit-learn's unpenalised fit to within 0.001. Because log-loss for logistic regression is convex, there is one minimum, and gradient descent finds it."),
    b_bayes,
    P("**A model that catches 95% of fraud with a 2% false-positive rate sounds excellent; fewer than one alert in five is fraud.** Bayes' theorem combines the model's error rates with the base rate, and the simulation confirms it. This is why precision depends on prevalence, and why the same model can be useful in one population and useless in another."),
    H2("05", "statistics", "Statistics: how much to trust a score"),
    b_stats,
    trace,
    P("**A test score is a sample statistic.** Its standard error is about √(p(1 − p)/m) for accuracy p on m examples, and the simulated spreads match the formula. Comparing two models on a small test set without this in mind is how teams ship 'improvements' that were noise. Cross-validation, confidence intervals and paired comparisons (Lesson 1.6 and Module 2) are the tools."),
    CALLOUT("insight", "How much maths you need, and when",
            "To *use* the models well you need the ideas in this lesson: a fit solves an optimisation problem, gradients point uphill, probabilities interact with base rates, and scores have sampling error. To *debug* models and read papers you need the derivations, which every lesson in this course works through. To *invent* methods you need the full Maths course. Start the ML course now; return to the linked Maths lessons when a derivation feels like a leap."),
    EX("Derive and verify ridge regression", "core", 25,
       ["Ridge regression minimises ‖y − Xw‖² + λ‖w‖². Set the gradient to zero to get a closed-form solution, implement it with `np.linalg.solve`, and check it against scikit-learn's `Ridge(fit_intercept=False)` for λ = 1, 10 and 100. Use data with two nearly identical features, and print the condition number of the matrix you solve for each λ."],
       ["Derive the solution by setting the gradient to zero", "Implement it without forming a matrix inverse",
        "Check agreement with scikit-learn for each λ", "Report how λ changes the weights and the condition number"],
       "The gradient of λ‖w‖² is 2λw; collect the terms in w on one side.",
       C.solution("ridge_closed_form.py", EXSOL, [
           P("**The derivation gives (XᵀX + λI)w = Xᵀy**, and the code agrees with scikit-learn exactly for every λ. Solving the system rather than computing an inverse is both faster and more accurate."),
           P("**With λ = 0 the model cannot tell the two near-identical features apart.** The true weights are −1 and 0, but it splits the effect as −0.71 and −0.25 — another sample would split it differently — and the condition number of XᵀX is about 1,700, so small changes in the data move the weights a lot. Adding λI lifts every eigenvalue by λ: at λ = 10 the condition number is 43 and the two features share the weight almost equally (−0.48 and −0.46)."),
           P("**Too much regularisation shrinks the real signal too**: at λ = 100 the first feature's weight falls from 2.02 to 1.32. Choosing λ is a bias–variance trade-off, tuned by cross-validation in Lesson 4.3."),
       ])),
    CALLOUT("scenario", "Where the maths shows up in real work",
            "**Linear algebra**: a feature pipeline producing a nearly singular matrix, so coefficients swing from one retrain to the next. **Calculus**: a custom loss whose gradient was derived wrongly, training to a poor model without any error. **Probability**: a fraud model moved to a market with a tenth of the fraud rate, where its precision collapses exactly as Bayes predicts. **Statistics**: a 0.4-point AUC 'win' on a small test set that disappears in the A/B test. Each is a maths question first."),
]

L = lesson(
    "0.1",
    lede="**Four kinds of mathematics run inside every model: linear algebra, calculus, probability and statistics.** On one small dataset, this lesson fits a regression by solving a linear system, finds PCA as an eigenvector, derives and checks a gradient, trains logistic regression by gradient descent on its likelihood, uses Bayes' theorem to read an alert, and measures how far a test score moves by chance — each step checked against scikit-learn and linked to the Maths course.",
    objectives=[
        "Express a dataset, a linear prediction and a least-squares fit in matrix form",
        "Derive a gradient, verify it with finite differences, and explain why it is zero at a minimum",
        "Connect log-loss, likelihood and the chain rule in logistic regression",
        "Use Bayes' theorem to relate recall, false-positive rate, base rate and precision",
        "Quantify the sampling error of a test score and know where each topic is taught in depth",
    ],
    prerequisites=[],
    blocks=blocks,
    takeaways=[
        "**Data is a matrix and a linear model's predictions are Xw.**",
        "**Least squares is a linear system**: XᵀXw = Xᵀy; solve it, do not invert.",
        "**PCA directions are eigenvectors of the covariance matrix.**",
        "**A gradient says how to change every parameter at once**; check derived gradients numerically.",
        "**Log-loss is negative log-likelihood**; its gradient is Xᵀ(p − y)/n by the chain rule.",
        "**Precision depends on the base rate**, by Bayes' theorem.",
        "**A test score has a standard error** of about √(p(1 − p)/m); small test sets cannot separate close models.",
        "**Each ML lesson re-derives what it uses**; the Maths course teaches the foundations in full.",
    ],
    quiz=[
        Q("Setting the gradient of ‖y − Xw‖² to zero gives which equation?",
          ["w = Xy, a direct product of the data and the target", "XᵀX w = Xᵀy, the normal equations for least squares",
           "Xw = 0, so the predictions must all be equal to zero", "w = y / X, dividing the target by the feature matrix"], 1,
          "The gradient is −2Xᵀ(y − Xw); setting it to zero gives XᵀXw = Xᵀy, a d × d linear system solved for w."),
        Q("Why compare an analytic gradient with finite differences?",
          ["Finite differences are faster to compute in training", "To catch errors in the derivation or the code",
           "Analytic gradients are only approximately correct", "scikit-learn requires both before fitting a model"], 1,
          "A wrong gradient can still reduce the loss, so training curves do not reveal it. A numerical check on a small problem does."),
        Q("A test catches 95% of cases with a 2% false-positive rate, and prevalence is 0.5%. Roughly what share of positives are real?",
          ["About 95%, the same as the recall of the test", "About 19%, because honest cases vastly outnumber",
           "About 98%, one minus the false-positive rate", "About 50%, since a positive is either real or not"], 1,
          "P(real | positive) = 0.95 × 0.005 / (0.95 × 0.005 + 0.02 × 0.995) ≈ 0.19. The many honest cases produce most of the alerts."),
        Q("A model scores 85% accuracy on 50 test examples. Roughly how wide is the range its score could take by chance?",
          ["About ±1 point, as 50 examples is plenty for a test", "About ±10 points, since the standard error is about 5",
           "Exactly zero, because the accuracy was measured directly", "About ±50 points, since almost anything is possible here"], 1,
          "SE = √(0.85 × 0.15 / 50) ≈ 0.05, so a 95% range is about ±10 points: two models 5 points apart on 50 examples cannot be told apart."),
    ],
    interview=[
        IQ("core", "Derive the gradient of the logistic regression loss.",
           "With p = σ(Xw) and loss −(1/n)Σ[y log p + (1 − y) log(1 − p)], the chain rule gives ∂L/∂p times ∂p/∂z times ∂z/∂w. Since σ′(z) = p(1 − p), the terms simplify to (p − y) for each example, so ∇L = Xᵀ(p − y)/n. It is convex, so gradient descent or Newton's method finds the global minimum when the classes are not perfectly separable.",
           "Showing the σ′ = p(1 − p) cancellation is what interviewers look for."),
        IQ("core", "Why is the normal-equation solution rarely computed with a matrix inverse?",
           "Inverting XᵀX is slower and less accurate than solving the system, and squaring X's condition number makes near-collinear features much worse. Libraries use QR or SVD decompositions of X directly (as lstsq does), or iterative solvers for large or sparse data; ridge regularisation adds λI, which also improves conditioning.",
           "Mentioning conditioning and QR/SVD shows numerical maturity."),
        IQ("advanced", "Your model's precision dropped from 60% to 15% after launch in a new country, with the same recall and false-positive rate. Explain.",
           "Precision depends on prevalence. If the positive class is much rarer in the new country, the same false-positive rate applied to many more negatives produces many more false alarms per true positive. With Bayes' theorem I can check whether the observed precision matches the new base rate; if it does, the model is behaving as expected and the threshold or the use case needs revisiting, not the model.",
           "Recognising a base-rate effect rather than a model failure is the point."),
    ],
)

emit(L, "courses/ml/lessons/00_start/0.1.js", "The Maths Every Model Uses")
