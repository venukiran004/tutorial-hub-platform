"""Lesson 6.5 — Multiple Regression in Matrix Form."""
import json
import math

from mk import (CALLOUT, DL, EX, H2, IQ, MATH, P, PLOT, Q, S, TABLE, UL, code, emit, lesson, run, solution)

FIT = """
import json
import numpy as np
from scipy import stats
rng = np.random.default_rng(31)
n = 30
x = np.sort(rng.uniform(0, 10, n))
y = 3.0 + 1.6 * x + rng.normal(0, 2.5, n)
X = np.column_stack([np.ones(n), x])
XtX_inv = np.linalg.inv(X.T @ X)
beta = XtX_inv @ X.T @ y
resid = y - X @ beta
s2 = resid @ resid / (n - 2)
tq = stats.t.ppf(0.975, n - 2)
grid = np.linspace(0, 10, 41)
G = np.column_stack([np.ones_like(grid), grid])
se_mean = np.sqrt(s2 * np.einsum("ij,jk,ik->i", G, XtX_inv, G))
se_pred = np.sqrt(s2 + se_mean ** 2)
fit = G @ beta
print(json.dumps({"x": x.round(3).tolist(), "y": y.round(3).tolist(), "beta": beta.tolist(), "s": float(np.sqrt(s2)),
                  "grid": grid.tolist(), "fit": fit.tolist(), "ci": (tq * se_mean).tolist(), "pi": (tq * se_pred).tolist(),
                  "yhat": (X @ beta).round(3).tolist(), "r2": float(1 - resid @ resid / np.sum((y - y.mean()) ** 2))}))
"""

R2SIM = """
import json
import numpy as np
rng = np.random.default_rng(5)
n, K, R = 40, 30, 400
R2 = np.zeros((R, K + 1)); ADJ = np.zeros((R, K + 1)); TEST = np.zeros((R, K + 1))
for r in range(R):
    x = rng.normal(size=n); y = 2 + 0.8 * x + rng.normal(size=n); Z = rng.normal(size=(n, K))
    xt = rng.normal(size=2000); yt = 2 + 0.8 * xt + rng.normal(size=2000); Zt = rng.normal(size=(2000, K))
    tss = np.sum((y - y.mean()) ** 2); tsst = np.sum((yt - yt.mean()) ** 2)
    for k in range(K + 1):
        X = np.column_stack([np.ones(n), x, Z[:, :k]]); Xt = np.column_stack([np.ones(2000), xt, Zt[:, :k]])
        b, *_ = np.linalg.lstsq(X, y, rcond=None)
        rss = np.sum((y - X @ b) ** 2); p = k + 1
        R2[r, k] = 1 - rss / tss; ADJ[r, k] = 1 - (rss / (n - p - 1)) / (tss / (n - 1))
        TEST[r, k] = 1 - np.sum((yt - Xt @ b) ** 2) / tsst
print(json.dumps({"r2": R2[0].tolist(), "adj": ADJ[0].tolist(), "mr2": R2.mean(0).tolist(), "madj": ADJ.mean(0).tolist(),
                  "sadj": ADJ.std(0).tolist(), "test": TEST.mean(0).tolist()}))
"""


def fit_plot():
    d = json.loads(run(FIT))
    xs, ys, yh = d["x"], d["y"], d["yhat"]
    g, f = d["grid"], d["fit"]
    line = [[g[i], round(f[i], 4)] for i in range(len(g))]
    ring = lambda w: [[g[i], round(f[i] + w[i], 4)] for i in range(len(g))] + [[g[i], round(f[i] - w[i], 4)] for i in reversed(range(len(g)))]
    pts = [{"x": xs[i], "y": ys[i], "tone": "accent", "r": 3.5} for i in range(len(xs))]
    b0, b1 = d["beta"]
    fr = [
        {"label": "the data", "points": pts,
         "note": f"**{len(xs)} observations of one predictor.** The model is y = β₀ + β₁x + ε. In matrix form, X has a column of ones and a column of x values, and least squares chooses β to make Xβ as close to y as possible."},
        {"label": "least-squares line", "points": pts, "series": [S(line, "good", label=f"ŷ = {b0:.2f} + {b1:.2f}x")],
         "segs": [{"x1": xs[i], "y1": ys[i], "x2": xs[i], "y2": yh[i], "tone": "crit"} for i in range(len(xs))],
         "vars": f"β̂ = (XᵀX)⁻¹Xᵀy = [{b0:.3f}, {b1:.3f}]   R² = {d['r2']:.3f}",
         "note": "**The fitted line and its residuals.** The red segments are the residuals eᵢ = yᵢ − ŷᵢ. Least squares minimises the sum of their squares, and the solution is the normal-equations formula β̂ = (XᵀX)⁻¹Xᵀy. The residuals sum to zero and are uncorrelated with x, the two conditions the normal equations impose."},
        {"label": "95% band for the mean", "points": pts, "series": [S(line, "good")],
         "regions": [{"rings": [ring(d["ci"])], "tone": "good", "opacity": 0.3}],
         "vars": f"half-width at x̄: {min(d['ci']):.2f}   at x = 0: {d['ci'][0]:.2f}",
         "note": "**The confidence band for the mean response E[y | x].** Its width comes from the uncertainty in β̂, Var(x₀ᵀβ̂) = s² x₀ᵀ(XᵀX)⁻¹x₀. It is narrowest at the mean of x and flares out at the ends, where a small error in the slope moves the line most."},
        {"label": "95% band for a new y", "points": pts, "series": [S(line, "good")],
         "regions": [{"rings": [ring(d["pi"])], "tone": "warn", "opacity": 0.18}, {"rings": [ring(d["ci"])], "tone": "good", "opacity": 0.3}],
         "vars": f"prediction half-width at x̄: {min(d['pi']):.2f}   residual sd s = {d['s']:.2f}",
         "note": "**The prediction band for one new observation** adds the noise of that observation: Var = s²(1 + x₀ᵀ(XᵀX)⁻¹x₀). It is much wider, does not shrink to zero as n grows, and should contain about 95% of new points. Quoting the confidence band when someone asks \"what will the next value be?\" is a common, serious mistake."},
    ]
    return PLOT("Least squares, the confidence band and the prediction band", "One predictor, so everything can be drawn. Every quantity here comes from the matrix formulas in this lesson.",
                fr, xlim=[0, 10], ylim=[-4, 26], xlabel="x", ylabel="y", hint="Four steps")


def r2_plot():
    d = json.loads(run(R2SIM))
    ser = lambda v: [[k, round(x, 4)] for k, x in enumerate(v)]
    test = [[k, round(x, 4)] for k, x in enumerate(d["test"]) if x >= -1]
    true = 0.64 / 1.64
    fr = [
        {"label": "one dataset: R²", "series": [S(ser(d["r2"]), "crit", label="R²")],
         "note": f"**Start with one dataset of 40 observations and one real predictor (true R² = {true:.2f}), then add pure-noise predictors one at a time.** R² never falls, because least squares can always set a useless coefficient to zero, and usually finds some chance correlation to exploit. With 30 noise columns R² reaches {d['r2'][-1]:.2f}."},
        {"label": "one dataset: adjusted R²", "series": [S(ser(d["r2"]), "muted", label="R²"), S(ser(d["adj"]), "good", label="adjusted R²")],
         "hlines": [{"y": round(true, 4), "tone": "muted", "label": f"true {true:.2f}"}],
         "note": f"**Adjusted R² charges for each parameter**, 1 − [RSS/(n − p − 1)] / [TSS/(n − 1)], but in this dataset it is fooled too: it dips, then climbs to {d['adj'][-1]:.2f} with 31 predictors. As p approaches n the divisor n − p − 1 becomes tiny and the statistic becomes very noisy. One dataset is not enough to see what it does."},
        {"label": "400 datasets: the averages", "series": [S(ser(d["mr2"]), "crit", label="mean R²"), S(ser(d["madj"]), "good", label="mean adjusted R²")],
         "hlines": [{"y": round(true, 4), "tone": "muted", "label": f"true {true:.2f}"}],
         "note": f"**Averaged over 400 datasets** the pattern is clear. Mean R² climbs steadily from {d['mr2'][0]:.2f} to {d['mr2'][-1]:.2f}. Mean adjusted R² stays flat, {d['madj'][0]:.2f} to {d['madj'][-1]:.2f}, close to the true value: it corrects R²'s upward bias **on average**. Its spread across datasets, though, grows from a standard deviation of {d['sadj'][0]:.2f} to {d['sadj'][-1]:.2f}, which is why the single dataset could reach 0.68."},
        {"label": "what actually matters: new data", "series": [S(ser(d["mr2"]), "muted", label="mean R²"), S(ser(d["madj"]), "good", label="mean adjusted R²"), S(test, "warn", label="mean R² on new data")],
         "note": f"**R² on 2,000 fresh observations** tells the real story. Each useless predictor makes predictions worse: held-out R² falls from {d['test'][0]:.2f} to below zero after about 14 noise columns, meaning worse than predicting the mean, and reaches {d['test'][-1]:.2f} with 30 (off the bottom of the plot). Adjusted R² estimates how much the true model explains; only held-out data or cross-validation measures how well the **fitted** model predicts."},
    ]
    return PLOT("R², adjusted R² and held-out R² as useless predictors are added", "40 observations, one real predictor, then 1 to 30 columns of pure noise. Frames 1 and 2 use one dataset; frames 3 and 4 average 400.",
                fr, xlim=[0, 30], ylim=[-1.0, 1.0], xlabel="number of noise predictors added", ylabel="value", hint="Four steps")


blocks = [
    H2("01", "matrix", "The model as one matrix equation"),
    P("With n observations and p predictors, writing a separate equation for each observation quickly becomes unmanageable. Matrix notation writes all of them at once. Stack the outcomes into a vector y, put a column of ones (for the intercept) and the predictors into an n × (p + 1) **design matrix** X, and the model is:"),
    MATH(r"\mathbf{y} = X\boldsymbol{\beta} + \boldsymbol{\varepsilon}, \qquad \begin{bmatrix} y_1 \\ \vdots \\ y_n \end{bmatrix} = \begin{bmatrix} 1 & x_{11} & \cdots & x_{1p} \\ \vdots & & & \vdots \\ 1 & x_{n1} & \cdots & x_{np} \end{bmatrix} \begin{bmatrix} \beta_0 \\ \vdots \\ \beta_p \end{bmatrix} + \begin{bmatrix} \varepsilon_1 \\ \vdots \\ \varepsilon_n \end{bmatrix}"),
    P("Row i of Xβ is β₀ + β₁xᵢ₁ + … + βₚxᵢₚ, the prediction for observation i. Everything below follows from this one equation, using the linear algebra of module 1 and the derivatives of module 2."),
    H2("02", "normal", "Deriving β̂: the normal equations"),
    P("Least squares minimises the residual sum of squares, a quadratic function of β. Expanding it and taking the gradient (lesson 2.2) gives:"),
    MATH(r"\text{RSS}(\boldsymbol\beta) = (\mathbf{y} - X\boldsymbol\beta)^\top(\mathbf{y} - X\boldsymbol\beta) \qquad \nabla_{\boldsymbol\beta}\,\text{RSS} = -2X^\top(\mathbf{y} - X\boldsymbol\beta) = \mathbf{0} \;\Longrightarrow\; X^\top X\,\hat{\boldsymbol\beta} = X^\top\mathbf{y}"),
    P("These are the **normal equations**. If the columns of X are linearly independent (lesson 1.3), XᵀX is invertible and β̂ = (XᵀX)⁻¹Xᵀy. The Hessian is 2XᵀX, which is positive definite under the same condition, so this critical point is the unique minimum (lesson 2.4). The normal equations also say Xᵀe = 0: the residual vector is orthogonal to every column of X. Geometrically, ŷ = Xβ̂ is the **projection** of y onto the column space of X, and H = X(XᵀX)⁻¹Xᵀ is the projection, or hat, matrix (lesson 6.3)."),
    fit_plot(),
    H2("03", "se", "Standard errors from the same matrix"),
    P("β̂ is a linear function of y, so its covariance follows from the rule Cov(Ay) = A Cov(y) Aᵀ. With A = (XᵀX)⁻¹Xᵀ and errors that are independent with constant variance σ², Cov(y) = σ²I, and:"),
    MATH(r"\operatorname{Cov}(\hat{\boldsymbol\beta}) = (X^\top X)^{-1}X^\top(\sigma^2 I)X(X^\top X)^{-1} = \sigma^2 (X^\top X)^{-1}, \qquad s^2 = \frac{\text{RSS}}{n - p - 1}"),
    P("The standard error of β̂ⱼ is the square root of the j-th diagonal entry, with σ² replaced by its unbiased estimate s². Dividing by n − p − 1 rather than n accounts for the p + 1 parameters fitted, the same degrees-of-freedom idea as the n − 1 in a sample variance. Each tⱼ = β̂ⱼ / SE(β̂ⱼ) then has a t distribution with n − p − 1 degrees of freedom under H₀: βⱼ = 0."),
    code("Every number in a regression table, computed from the matrices", """
        import numpy as np
        import statsmodels.api as sm
        from scipy import stats

        rng = np.random.default_rng(8)
        n = 200
        X1 = rng.normal(50, 10, n)                     # e.g. ad spend
        X2 = rng.normal(0, 1, n)                       # e.g. a price index
        y = 20 + 0.9 * X1 - 4.0 * X2 + rng.normal(0, 8, n)
        X = np.column_stack([np.ones(n), X1, X2])
        p = X.shape[1] - 1

        beta = np.linalg.solve(X.T @ X, X.T @ y)       # solve, never invert, to get beta (lesson 1.7)
        resid = y - X @ beta
        s2 = resid @ resid / (n - p - 1)
        se = np.sqrt(np.diag(s2 * np.linalg.inv(X.T @ X)))
        t = beta / se
        pval = 2 * stats.t.sf(np.abs(t), n - p - 1)
        tss = np.sum((y - y.mean()) ** 2)
        r2 = 1 - resid @ resid / tss
        adj = 1 - (1 - r2) * (n - 1) / (n - p - 1)
        F = ((tss - resid @ resid) / p) / s2

        print("by hand:     beta", beta.round(4), " se", se.round(4), " t", t.round(2))
        print(f"             R2 {r2:.4f}  adj R2 {adj:.4f}  F {F:.2f}  p-values {', '.join(f'{v:.1e}' for v in pval)}")
        m = sm.OLS(y, X).fit()
        print("statsmodels: beta", m.params.round(4), " se", m.bse.round(4), " t", m.tvalues.round(2))
        print(f"             R2 {m.rsquared:.4f}  adj R2 {m.rsquared_adj:.4f}  F {m.fvalue:.2f}")
    """),
    H2("04", "r2", "R², adjusted R² and the F-test"),
    P("Total variation splits into a part the model explains and a residual part, TSS = ESS + RSS, an identity that holds because the residuals are orthogonal to the fitted values. **R² = 1 − RSS/TSS** is the fraction explained. It has two well-known weaknesses: it never decreases when a predictor is added, and a high value says nothing about whether the model is correct or causal."),
    MATH(r"R^2 = 1 - \frac{\text{RSS}}{\text{TSS}} \qquad \bar{R}^2 = 1 - \frac{\text{RSS}/(n-p-1)}{\text{TSS}/(n-1)} \qquad F = \frac{(\text{TSS} - \text{RSS})/p}{\text{RSS}/(n-p-1)}"),
    r2_plot(),
    P("The **F-test** asks whether the predictors jointly explain anything: H₀ is that every slope is zero. Its statistic compares the explained variance per parameter with the residual variance per degree of freedom, and has an F(p, n − p − 1) distribution under H₀ (lesson 3.10). With one predictor, F = t² for the slope."),
    H2("05", "pred", "Confidence intervals versus prediction intervals"),
    P("For a new point with predictor row x₀, two different questions have two different intervals. **Where is the mean response?** The uncertainty is only in β̂: SE = s√(x₀ᵀ(XᵀX)⁻¹x₀). **Where will a new observation fall?** Add the new observation's own noise: SE = s√(1 + x₀ᵀ(XᵀX)⁻¹x₀). As n grows the first shrinks to zero; the second shrinks only to s."),
    code("Both intervals at one new point, by hand and from statsmodels", """
        import numpy as np
        import statsmodels.api as sm
        from scipy import stats

        rng = np.random.default_rng(8)
        n = 200
        X1, X2 = rng.normal(50, 10, n), rng.normal(0, 1, n)
        y = 20 + 0.9 * X1 - 4.0 * X2 + rng.normal(0, 8, n)
        X = np.column_stack([np.ones(n), X1, X2])
        m = sm.OLS(y, X).fit()

        x0 = np.array([1.0, 60.0, 0.5])
        h = x0 @ np.linalg.inv(X.T @ X) @ x0
        s = np.sqrt(m.scale)
        tq = stats.t.ppf(0.975, m.df_resid)
        yhat = x0 @ m.params
        print(f"prediction {yhat:.2f}")
        print(f"by hand:     mean CI +/- {tq * s * np.sqrt(h):.2f}   prediction PI +/- {tq * s * np.sqrt(1 + h):.2f}")
        frame = m.get_prediction(x0.reshape(1, -1)).summary_frame(alpha=0.05)
        print("statsmodels:", frame[["mean_ci_lower", "mean_ci_upper", "obs_ci_lower", "obs_ci_upper"]].round(2).to_string(index=False))
    """),
    CALLOUT("trap", "Quoting the confidence interval as the range for the next value",
            "The confidence interval for the mean response can be very narrow with lots of data, and it is tempting to present it as \"the forecast range\". It is not: individual values scatter around the mean with standard deviation s, however much data was used to fit the line. In the example above the prediction interval is several times wider than the confidence interval. A capacity plan, a price quote or an SLA must use the prediction interval, and should check that the errors are roughly normal and homoscedastic, because the PI depends on both much more than the CI does."),
    H2("06", "beyond", "Linear in the parameters, not in x"),
    P("\"Linear\" regression means linear in β, not in the predictors, so the same formulas fit many curved and categorical relationships by choosing the columns of X:"),
    DL(("Polynomial terms", "Columns x, x², x³ fit a curve. Centre x first, or the columns are nearly collinear (lesson 6.3)."),
       ("Dummy variables", "A categorical predictor with k levels becomes k − 1 columns of 0/1. Including all k plus an intercept makes X rank-deficient, the dummy-variable trap."),
       ("Interactions", "A column x₁x₂ lets the slope of x₁ depend on x₂. The main-effect coefficients then mean the slope when the other variable is zero, so centre the variables."),
       ("Transformed outcomes", "Fitting log y makes coefficients multiplicative: β = 0.05 means about a 5% change in y per unit of x (lesson 0.1).")),
    P("When the error variance is not constant (**heteroscedasticity**), β̂ remains unbiased but σ²(XᵀX)⁻¹ is the wrong covariance. The **sandwich** estimator (XᵀX)⁻¹Xᵀ diag(eᵢ²) X(XᵀX)⁻¹ replaces σ²I with the observed squared residuals, and statsmodels gives it with `fit(cov_type=\"HC3\")`. Lesson 6.2 covers this and the clustered version."),
    CALLOUT("insight", "Solve, do not invert",
            "The formula β̂ = (XᵀX)⁻¹Xᵀy is for derivations. In code, use `np.linalg.solve(X.T @ X, X.T @ y)`, or better `np.linalg.lstsq(X, y)`, which works from a QR or SVD factorisation of X itself. Forming XᵀX squares the condition number of X (lesson 1.7), so a moderately collinear design can lose half its significant digits. Libraries such as statsmodels use QR or the pseudo-inverse for this reason."),
    EX("Ordinary least squares from scratch", "core", 30,
       ["Implement OLS with standard errors, R², adjusted R² and a prediction interval, using only NumPy and SciPy, and check every number against statsmodels."],
       ["Write `ols(X, y)` returning β̂, standard errors, t statistics, p-values, R² and adjusted R²; add the intercept column inside the function",
        "Write `predict_interval(fit, x0, level)` returning both the confidence interval for the mean and the prediction interval",
        "Test on simulated data y = 1 + 2x₁ − 3x₂ + ε with n = 100, comparing with `sm.OLS(...).fit()` and `get_prediction`",
        "Check the coverage of your 95% prediction interval by simulating 2,000 new observations at x₀"],
       "Use np.linalg.lstsq for β̂ and np.linalg.inv(X.T @ X) only for the covariance. The p-values use the t distribution with n − p − 1 degrees of freedom.",
       solution("ols_from_scratch.py", """
           import numpy as np
           import statsmodels.api as sm
           from scipy import stats

           def ols(X, y):
               X = np.column_stack([np.ones(len(y)), X])
               n, k = X.shape
               beta, *_ = np.linalg.lstsq(X, y, rcond=None)
               resid = y - X @ beta
               s2 = resid @ resid / (n - k)
               cov = s2 * np.linalg.inv(X.T @ X)
               se = np.sqrt(np.diag(cov))
               t = beta / se
               r2 = 1 - resid @ resid / np.sum((y - y.mean()) ** 2)
               return {"beta": beta, "se": se, "t": t, "p": 2 * stats.t.sf(np.abs(t), n - k),
                       "r2": r2, "adj": 1 - (1 - r2) * (n - 1) / (n - k), "cov": cov, "s2": s2, "df": n - k}

           def predict_interval(fit, x0, level=0.95):
               x0 = np.concatenate([[1.0], x0])
               yhat = x0 @ fit["beta"]
               v_mean = x0 @ fit["cov"] @ x0
               q = stats.t.ppf(0.5 + level / 2, fit["df"])
               return yhat, (yhat - q * np.sqrt(v_mean), yhat + q * np.sqrt(v_mean)), \\
                      (yhat - q * np.sqrt(fit["s2"] + v_mean), yhat + q * np.sqrt(fit["s2"] + v_mean))

           rng = np.random.default_rng(0)
           n = 100
           Xr = rng.normal(size=(n, 2))
           y = 1 + 2 * Xr[:, 0] - 3 * Xr[:, 1] + rng.normal(0, 1.5, n)
           f = ols(Xr, y)
           m = sm.OLS(y, sm.add_constant(Xr)).fit()
           print("beta, se, R2, adj R2 match statsmodels:",
                 np.allclose(f["beta"], m.params), np.allclose(f["se"], m.bse),
                 np.isclose(f["r2"], m.rsquared), np.isclose(f["adj"], m.rsquared_adj))

           x0 = np.array([0.5, -1.0])
           yhat, ci, pi = predict_interval(f, x0)
           sf = m.get_prediction(sm.add_constant(x0.reshape(1, -1), has_constant="add")).summary_frame()
           print(f"yhat {yhat:.3f}  CI ({ci[0]:.3f}, {ci[1]:.3f})  PI ({pi[0]:.3f}, {pi[1]:.3f})")
           print("intervals match statsmodels:", np.allclose([ci[0], ci[1], pi[0], pi[1]],
                 sf[["mean_ci_lower", "mean_ci_upper", "obs_ci_lower", "obs_ci_upper"]].to_numpy().ravel()))

           true_mean = 1 + 2 * 0.5 - 3 * -1.0
           new = true_mean + rng.normal(0, 1.5, 2000)
           print(f"PI coverage of 2,000 new observations: {np.mean((new > pi[0]) & (new < pi[1])):.3f}")
       """, [P("**What the checks show.** Every quantity matches statsmodels to floating-point precision, which confirms the formulas: β̂ from least squares, Cov(β̂) = s²(XᵀX)⁻¹ with s² = RSS/(n − p − 1), and the two interval variances s²·x₀ᵀ(XᵀX)⁻¹x₀ and s²(1 + x₀ᵀ(XᵀX)⁻¹x₀)."),
             P("**Coverage.** The prediction interval contains close to 95% of new observations at x₀. Repeat the check with heavy-tailed or heteroscedastic errors and the coverage drifts, because the PI relies directly on the error distribution, while the CI for the mean is protected by the CLT.")])),
    CALLOUT("scenario", "Incident: a delivery promise built on the confidence band",
            "**Symptom.** A logistics team regressed delivery time on distance using 50,000 past orders and promised customers the upper end of a 95% interval. About 40% of deliveries arrived after the promised time.",
            "**Mechanism.** They used the model's confidence interval for the **mean** delivery time at each distance, which with 50,000 orders was only a few minutes wide. Individual deliveries vary around that mean with a residual standard deviation of about 35 minutes, and that variation is in the prediction interval, not the confidence interval. The residuals were also right-skewed, so even a normal-theory PI would under-cover the late tail.",
            "**Fix.** The promise was rebuilt from the 95th percentile of residuals added to the fitted mean, a prediction interval that does not assume normality, and checked monthly against realised lateness. Late deliveries against the promise fell to 5.6%. The model's documentation now states which interval each downstream use requires."),
]

L = lesson(
    "6.5",
    lede="Multiple regression is one matrix equation, y = Xβ + ε, and every number in a regression table follows from it. **This lesson derives the least-squares solution from the normal equations, the standard errors from σ²(XᵀX)⁻¹, and R², adjusted R² and the F statistic from the decomposition of variance, then computes each one by hand and checks it against statsmodels.** It ends with the distinction that matters most in practice: the interval for the mean response against the interval for the next observation.",
    objectives=["Write a multiple regression as y = Xβ + ε and build the design matrix",
                "Derive the normal equations and β̂ = (XᵀX)⁻¹Xᵀy, and interpret them as a projection",
                "Derive Cov(β̂) = σ²(XᵀX)⁻¹ and compute standard errors, t statistics and p-values",
                "Compute and interpret R², adjusted R² and the overall F-test",
                "Distinguish a confidence interval for the mean response from a prediction interval"],
    prerequisites=["6.2", "1.3", "2.2"],
    blocks=blocks,
    takeaways=["**y = Xβ + ε**, with a column of ones in X for the intercept.",
               "Setting the gradient of RSS to zero gives the **normal equations XᵀXβ̂ = Xᵀy**; residuals are orthogonal to X.",
               "ŷ is the projection of y onto the column space of X; H = X(XᵀX)⁻¹Xᵀ.",
               "**Cov(β̂) = σ²(XᵀX)⁻¹**; estimate σ² by RSS/(n − p − 1).",
               "R² never falls when a predictor is added; **adjusted R²** removes that bias on average but is noisy when p is near n. Judge prediction on held-out data.",
               "The F-test compares explained variance per parameter with residual variance per degree of freedom.",
               "**CI for the mean**: s√(x₀ᵀ(XᵀX)⁻¹x₀). **PI for a new y**: s√(1 + x₀ᵀ(XᵀX)⁻¹x₀), much wider.",
               "\"Linear\" means linear in β: polynomials, dummies and interactions are all columns of X.",
               "In code, **solve or use lstsq**; never form (XᵀX)⁻¹ to get β̂."],
    quiz=[Q("What condition guarantees that β̂ = (XᵀX)⁻¹Xᵀy exists and is unique?",
            ["The errors are normally distributed", "X has independent columns", "The sample size exceeds 30", "y contains no outliers"],
            1, "XᵀX is invertible exactly when the columns of X are linearly independent, which needs n ≥ p + 1 and no exact collinearity, such as all k dummy columns plus an intercept. Normality matters for inference, not for the estimate to exist."),
          Q("A model's R² rises from 0.62 to 0.63 when a predictor is added, while adjusted R² falls. What is the best reading?",
            ["The new predictor is very useful", "The gain is less than chance alone", "The model is now overfitted badly", "R² must have been computed wrongly"],
            1, "R² can only rise when a column is added. Adjusted R² falls when the improvement is smaller than what an irrelevant predictor would typically add, so the predictor is probably not useful. One useless predictor is not, on its own, serious overfitting; held-out error would settle it."),
          Q("At a new point, which interval is wider, and why?",
            ["The CI, since it covers the line", "The PI, since it adds new noise", "Both are equal for large n", "The CI, since it uses the t-table"],
            1, "The prediction interval's variance is s²(1 + x₀ᵀ(XᵀX)⁻¹x₀): the confidence interval's variance plus the new observation's own error variance s². As n grows the CI shrinks towards zero, but the PI shrinks only to about ±1.96s."),
          Q("With n = 50 observations and 4 predictors plus an intercept, what divides RSS to estimate σ²?",
            ["50", "49", "46", "45"],
            3, "n − p − 1 = 50 − 4 − 1 = 45: one degree of freedom is used by each of the five fitted parameters. 46 forgets the intercept; 49 is the n − 1 of a simple variance.")],
    interview=[IQ("core", "Derive the OLS estimator in matrix form.",
                  "A strong answer writes RSS, takes the gradient, and states the invertibility condition and that it is a minimum.",
                  "RSS(β) = (y − Xβ)ᵀ(y − Xβ) = yᵀy − 2βᵀXᵀy + βᵀXᵀXβ. Its gradient is −2Xᵀy + 2XᵀXβ; setting it to zero gives the normal equations XᵀXβ̂ = Xᵀy. If X has full column rank, XᵀX is invertible and β̂ = (XᵀX)⁻¹Xᵀy. The Hessian 2XᵀX is then positive definite, so this is the unique global minimum. Geometrically, Xᵀ(y − Xβ̂) = 0 says the residuals are orthogonal to the column space, so Xβ̂ is the projection of y onto it."),
               IQ("core", "What is the variance of the OLS estimator, and what assumptions does that formula need?",
                  "Interviewers look for σ²(XᵀX)⁻¹, its derivation, and the homoscedasticity and independence assumptions.",
                  "β̂ = (XᵀX)⁻¹Xᵀy is linear in y, so Cov(β̂) = (XᵀX)⁻¹Xᵀ Cov(y) X(XᵀX)⁻¹. If the errors are uncorrelated with constant variance, Cov(y) = σ²I and this simplifies to σ²(XᵀX)⁻¹, estimated with s² = RSS/(n − p − 1). If the variance is not constant I would use the heteroscedasticity-robust sandwich estimator (HC3); if errors are correlated within groups, cluster-robust standard errors. Normality is needed only for exact t and F distributions in small samples."),
               IQ("core", "A stakeholder wants a range for next month's sales from your regression. Which interval do you give?",
                  "A strong answer chooses the prediction interval and explains why the confidence interval is too narrow.",
                  "A prediction interval, because they want the range for one future value, not for the average of many hypothetical months. Its variance includes the residual variance s² as well as the uncertainty in the fitted mean, so it stays wide however much history I have. I would check the residuals for skew, heteroscedasticity and autocorrelation, since the PI depends on them directly, and if they are not well behaved use an empirical or bootstrap prediction interval, then validate its coverage on held-out months.")],
)

emit(L, "courses/maths/lessons/06_applied/6.5.js", "Multiple Regression in Matrix Form")
