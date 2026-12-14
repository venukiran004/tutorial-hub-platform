"""Lesson 6.7 — The Multivariate Normal, Mahalanobis Distance and LDA."""
import json

from mk import (CALLOUT, DL, EX, H2, IQ, MATH, P, PLOT, Q, S, TABLE, code, emit, lesson, run, solution)

ELL = """
import json
import numpy as np
from scipy import stats
rng = np.random.default_rng(4)
def ellipse(S, r, m=(0, 0)):
    w, V = np.linalg.eigh(S)
    t = np.linspace(0, 2 * np.pi, 121)
    pts = (V @ np.diag(np.sqrt(w)) @ np.vstack([np.cos(t), np.sin(t)])).T * r + np.array(m)
    return pts.round(4).tolist()
out = {}
for name, rho in (("zero", 0.0), ("pos", 0.7), ("neg", -0.85)):
    S = np.array([[1.0, rho * 1.5], [rho * 1.5, 2.25]])
    X = rng.multivariate_normal([0, 0], S, 300)
    d2 = np.einsum("ij,jk,ik->i", X, np.linalg.inv(S), X)
    w, V = np.linalg.eigh(S)
    out[name] = {"pts": X.round(3).tolist(), "e": [ellipse(S, r) for r in (1, 2, 3)],
                 "inside": [float(np.mean(d2 <= r * r)) for r in (1, 2, 3)],
                 "theory": [float(stats.chi2.cdf(r * r, 2)) for r in (1, 2, 3)],
                 "eig": w.tolist(), "vec": V[:, 1].tolist()}
print(json.dumps(out))
"""

LDA = """
import json
import numpy as np
from sklearn.discriminant_analysis import LinearDiscriminantAnalysis
rng = np.random.default_rng(9)
S = np.array([[1.0, 0.9], [0.9, 1.0]])
m0, m1 = np.array([0.0, 0.0]), np.array([1.0, -0.4])
A = rng.multivariate_normal(m0, S, 200); B = rng.multivariate_normal(m1, S, 200)
X = np.vstack([A, B]); y = np.r_[np.zeros(200), np.ones(200)]
Sp = (np.cov(A.T) * 199 + np.cov(B.T) * 199) / 398
mu0, mu1 = A.mean(0), B.mean(0)
w = np.linalg.solve(Sp, mu1 - mu0); c = w @ (mu0 + mu1) / 2
wn = mu1 - mu0; cn = wn @ (mu0 + mu1) / 2
acc_lda = float(np.mean((X @ w > c) == y)); acc_near = float(np.mean((X @ wn > cn) == y))
sk = LinearDiscriminantAnalysis().fit(X, y)
Xt = np.vstack([rng.multivariate_normal(m0, S, 5000), rng.multivariate_normal(m1, S, 5000)]); yt = np.r_[np.zeros(5000), np.ones(5000)]
print(json.dumps({"A": A.round(3).tolist(), "B": B.round(3).tolist(), "w": w.tolist(), "c": float(c), "wn": wn.tolist(), "cn": float(cn),
                  "mu0": mu0.tolist(), "mu1": mu1.tolist(), "acc_lda": acc_lda, "acc_near": acc_near,
                  "test_lda": float(np.mean((Xt @ w > c) == yt)), "test_near": float(np.mean((Xt @ wn > cn) == yt)),
                  "sk_agree": float(np.mean(sk.predict(X) == (X @ w > c)))}))
"""


def ell_plot():
    d = json.loads(run(ELL))
    fr = []
    text = {
        "zero": ("ρ = 0", "**Two independent normals**, standard deviations 1 and 1.5. The density's contours are ellipses aligned with the axes. The three ellipses are Mahalanobis distance 1, 2 and 3 from the mean, the multivariate version of \"1, 2 and 3 standard deviations\"."),
        "pos": ("ρ = 0.7", "**Positive correlation tilts the ellipses.** Their axes point along the eigenvectors of Σ, and the half-lengths are √λ times the distance. Here the long axis points along ({:.2f}, {:.2f}), with eigenvalues {:.2f} and {:.2f}."),
        "neg": ("ρ = −0.85", "**Strong negative correlation squeezes the cloud onto a line.** The point (1.5, 1.5) sits within the axes' usual ranges, but lies far outside the 3-distance ellipse: for this distribution it is very unusual, which an axis-by-axis check would miss."),
    }
    for k in ("zero", "pos", "neg"):
        v = d[k]
        lab, note = text[k]
        if k == "pos":
            note = note.format(v["vec"][0], v["vec"][1], v["eig"][1], v["eig"][0])
        pts = [{"x": p[0], "y": p[1], "tone": "muted", "r": 2} for p in v["pts"]]
        if k == "neg":
            pts.append({"x": 1.5, "y": 1.5, "tone": "crit", "r": 5, "label": "(1.5, 1.5)"})
        fr.append({"label": lab, "points": pts,
                   "series": [S(v["e"][0], "good", label="d = 1"), S(v["e"][1], "accent", label="d = 2"), S(v["e"][2], "warn", label="d = 3")],
                   "vars": "share of 300 points inside d = 1, 2, 3: " + ", ".join(f"{a:.2f}" for a in v["inside"]) + "   χ²(2) theory: " + ", ".join(f"{t:.3f}" for t in v["theory"]),
                   "note": note})
    fr[0]["note"] += " The printed shares compare with theory: d² has a χ² distribution with 2 degrees of freedom, so only 39% of points fall within distance 1, not the 68% of one dimension."
    return PLOT("Contours of the bivariate normal at Mahalanobis distance 1, 2 and 3", "300 simulated points in each frame; Σ has variances 1 and 2.25 and the stated correlation.",
                fr, xlim=[-5, 5], ylim=[-5, 5], xlabel="x₁", ylabel="x₂", hint="Three steps")


def lda_plot():
    d = json.loads(run(LDA))
    A = [{"x": p[0], "y": p[1], "tone": "accent", "r": 2.5} for p in d["A"]]
    B = [{"x": p[0], "y": p[1], "tone": "warn", "r": 2.5} for p in d["B"]]
    def boundary(w, c):
        # w0 x + w1 y = c  ->  y = (c - w0 x)/w1
        return [[x, round((c - w[0] * x) / w[1], 4)] for x in (-4, 4)]
    means = [{"x": round(d["mu0"][0], 3), "y": round(d["mu0"][1], 3), "tone": "accent", "r": 6, "label": "mean A"},
             {"x": round(d["mu1"][0], 3), "y": round(d["mu1"][1], 3), "tone": "warn", "r": 6, "label": "mean B"}]
    fr = [
        {"label": "two classes", "points": A + B + means,
         "note": "**Two classes with the same covariance**, strongly correlated (ρ = 0.9), and means only about one unit apart. Classify a new point as A (blue) or B (orange)."},
        {"label": "nearest mean", "points": A + B + means, "series": [S(boundary(d["wn"], d["cn"]), "crit", label="nearest-mean boundary")],
         "vars": f"training accuracy {d['acc_near']:.3f}   on 10,000 new points {d['test_near']:.3f}",
         "note": "**Assign each point to the nearer mean in Euclidean distance.** The boundary is the perpendicular bisector of the two means. It ignores the shape of the clouds, so it cuts straight through both."},
        {"label": "LDA", "points": A + B + means, "series": [S(boundary(d["wn"], d["cn"]), "muted", label="nearest mean"), S(boundary(d["w"], d["c"]), "good", label="LDA boundary")],
         "vars": f"training accuracy {d['acc_lda']:.3f}   on 10,000 new points {d['test_lda']:.3f}   agrees with scikit-learn on {d['sk_agree']:.0%} of points",
         "note": "**LDA assigns each point to the nearer mean in Mahalanobis distance**, using the pooled covariance. The resulting boundary is still a straight line, with normal vector w = Σ⁻¹(μ_B − μ_A), and it runs along the clouds' long axis, separating them far better. It is the Bayes-optimal rule when both classes are normal with a shared covariance."},
    ]
    return PLOT("Nearest mean against linear discriminant analysis", "200 simulated points per class from normals with a shared covariance.",
                fr, xlim=[-4, 4], ylim=[-4, 4], xlabel="x₁", ylabel="x₂", hint="Three steps")


blocks = [
    H2("01", "vec", "Random vectors, mean vectors and covariance matrices"),
    P("Most data has several measurements per observation. A **random vector** X = (X₁, …, Xₚ) has a mean vector μ = E[X] and a **covariance matrix** Σ whose (i, j) entry is Cov(Xᵢ, Xⱼ); the diagonal holds the variances. Lesson 3.7 introduced covariance for pairs; the matrix collects every pair at once."),
    MATH(r"\Sigma = \mathbb{E}\big[(\mathbf{X} - \boldsymbol\mu)(\mathbf{X} - \boldsymbol\mu)^\top\big], \qquad \operatorname{Cov}(A\mathbf{X} + \mathbf{b}) = A\,\Sigma\,A^\top, \qquad \operatorname{Var}(\mathbf{a}^\top\mathbf{X}) = \mathbf{a}^\top\Sigma\,\mathbf{a} \ge 0"),
    P("The last identity shows that Σ is **positive semi-definite**: the variance of any linear combination is non-negative. Σ is positive definite, and therefore invertible, unless some combination of the variables is constant, for example when one column is the sum of two others. The **correlation matrix** is Σ rescaled by the standard deviations: R = D⁻¹ΣD⁻¹ with D = diag(σᵢ)."),
    H2("02", "mvn", "The multivariate normal"),
    MATH(r"f(\mathbf{x}) = \frac{1}{(2\pi)^{p/2}\,|\Sigma|^{1/2}} \exp\!\Big(-\tfrac12(\mathbf{x} - \boldsymbol\mu)^\top\Sigma^{-1}(\mathbf{x} - \boldsymbol\mu)\Big)"),
    DL(("p", "the number of variables"),
       ("|Σ|", "the determinant of Σ, the squared volume scale of the distribution; it normalises the density"),
       ("(x − μ)ᵀΣ⁻¹(x − μ)", "the squared Mahalanobis distance d² of x from the mean; the density depends on x only through it")),
    P("With p = 1 this is the familiar normal density, with Σ = σ². Because the density depends on x only through d², its contours are ellipses (ellipsoids in higher dimensions) centred at μ, with axes along the eigenvectors of Σ (lesson 1.4)."),
    ell_plot(),
    P("Four properties make the multivariate normal central to statistics. **Linear combinations are normal**: AX + b ~ N(Aμ + b, AΣAᵀ). **Marginals are normal**: any subset of the variables is normal, with the corresponding parts of μ and Σ. **Uncorrelated means independent**, which is true for jointly normal variables and false in general (lesson 3.7). **Conditionals are normal**, with a mean that is linear in the conditioning variables:"),
    MATH(r"\mathbf{X}_1 \mid \mathbf{X}_2 = \mathbf{x}_2 \;\sim\; N\!\big(\boldsymbol\mu_1 + \Sigma_{12}\Sigma_{22}^{-1}(\mathbf{x}_2 - \boldsymbol\mu_2),\;\; \Sigma_{11} - \Sigma_{12}\Sigma_{22}^{-1}\Sigma_{21}\big)"),
    P("This is regression, derived rather than assumed: the conditional mean is a linear function of x₂ with coefficients Σ₁₂Σ₂₂⁻¹, and the conditional variance does not depend on x₂, which is homoscedasticity. For two variables the slope is ρσ₁/σ₂ and the residual variance is σ₁²(1 − ρ²). Gaussian processes, Kalman filters and multiple imputation all rest on this formula."),
    code("Sampling with a Cholesky factor; the conditional mean is a regression", """
        import numpy as np

        rng = np.random.default_rng(1)
        mu = np.array([170.0, 70.0, 40.0])                # height cm, weight kg, age
        Sigma = np.array([[ 81.0,  54.0,  -5.0],
                          [ 54.0, 144.0,  20.0],
                          [ -5.0,  20.0, 100.0]])
        L = np.linalg.cholesky(Sigma)                     # Sigma = L L^T
        Z = rng.standard_normal((200_000, 3))
        X = mu + Z @ L.T                                  # Cov(L z) = L I L^T = Sigma
        print("sample covariance:\\n", np.cov(X.T).round(1))

        # conditional distribution of weight given height = 180 and age = 30
        i, j = [1], [0, 2]
        S12 = Sigma[np.ix_(i, j)]; S22 = Sigma[np.ix_(j, j)]
        x2 = np.array([180.0, 30.0])
        cmean = mu[i] + S12 @ np.linalg.solve(S22, x2 - mu[j])
        cvar = Sigma[np.ix_(i, i)] - S12 @ np.linalg.solve(S22, S12.T)
        print(f"formula:    E[weight | height 180, age 30] = {cmean[0]:.2f}   sd {np.sqrt(cvar[0, 0]):.2f}")
        print(f"            slopes Sigma12 Sigma22^-1 = {np.linalg.solve(S22, S12.T).ravel().round(4)}")

        # the same numbers from an ordinary regression of weight on height and age, fitted to the draws
        D = np.column_stack([np.ones(len(X)), X[:, 0], X[:, 2]])
        b, *_ = np.linalg.lstsq(D, X[:, 1], rcond=None)
        resid_sd = np.std(X[:, 1] - D @ b)
        print(f"regression: prediction {b @ [1, 180, 30]:.2f}   residual sd {resid_sd:.2f}")
        print(f"            slopes {b[1:].round(4)}")
    """),
    H2("03", "maha", "Mahalanobis distance"),
    P("Euclidean distance treats every direction alike. **Mahalanobis distance** measures distance in units of the distribution's own spread, direction by direction: d² = (x − μ)ᵀΣ⁻¹(x − μ). Geometrically, it whitens the data, rotating to the eigenvectors of Σ and dividing each coordinate by its standard deviation, and then takes ordinary Euclidean distance. It is unit-free, so heights in centimetres and weights in kilograms can be combined."),
    P("For a multivariate normal, d² is a sum of p squared independent standard normals after whitening, so **d² ~ χ²(p)** (lesson 3.10). That gives a principled outlier threshold: flag points with d² above the 99th or 99.9th percentile of χ²(p). The thresholds grow with p: the 99% point is 6.63 for p = 1, 9.21 for p = 2 and 23.2 for p = 10, so a fixed cut-off such as \"distance above 3\" means different things in different dimensions."),
    code("Mahalanobis against per-variable z-scores, on simulated sensor data", """
        import numpy as np
        from scipy import stats
        from scipy.spatial.distance import mahalanobis

        rng = np.random.default_rng(3)
        Sigma = np.array([[1.0, 0.95], [0.95, 1.0]])     # two sensors that normally move together
        X = rng.multivariate_normal([0, 0], Sigma, 5000)
        mu, S = X.mean(0), np.cov(X.T)
        Sinv = np.linalg.inv(S)

        odd = np.array([1.5, -1.5])                      # each value ordinary, the combination is not
        print(f"z-scores of the odd reading: {((odd - mu) / np.sqrt(np.diag(S))).round(2)}")
        d = mahalanobis(odd, mu, Sinv)
        print(f"Mahalanobis distance {d:.2f}, d^2 = {d * d:.1f}, chi2(2) 99.9% point = {stats.chi2.ppf(0.999, 2):.2f}")

        d2 = np.einsum("ij,jk,ik->i", X - mu, Sinv, X - mu)
        print(f"share of normal readings beyond the 99% threshold: {np.mean(d2 > stats.chi2.ppf(0.99, 2)):.4f}")
    """),
    CALLOUT("trap", "Estimating Σ from data that contains the outliers",
            "The classical mean and covariance are themselves pulled by outliers. A cluster of anomalies inflates Σ in its own direction, which shrinks their Mahalanobis distances so they no longer stand out. This is **masking**, and it is worst exactly when there are many anomalies. Use a robust estimate such as the minimum covariance determinant (`sklearn.covariance.MinCovDet`), which fits the mean and covariance to the most concentrated subset of the data, then compute distances from that. In high dimensions with few observations, Σ may not even be invertible; use a shrinkage estimator such as Ledoit–Wolf (`sklearn.covariance.LedoitWolf`)."),
    H2("04", "lda", "Linear discriminant analysis"),
    P("Suppose each class k is normal with its own mean μₖ but a **shared covariance** Σ, and has prior probability πₖ. Bayes' theorem (lesson 3.6) gives the class with the highest posterior. Taking logs of πₖf(x | k), the quadratic term xᵀΣ⁻¹x is the same for every class and cancels, which leaves a function **linear** in x:"),
    MATH(r"\delta_k(\mathbf{x}) = \mathbf{x}^\top\Sigma^{-1}\boldsymbol\mu_k - \tfrac12\boldsymbol\mu_k^\top\Sigma^{-1}\boldsymbol\mu_k + \log\pi_k, \qquad \text{two classes: boundary normal } \mathbf{w} = \Sigma^{-1}(\boldsymbol\mu_1 - \boldsymbol\mu_0)"),
    P("Classify x to the class with the largest δₖ. With equal priors this is exactly \"nearest mean in Mahalanobis distance\". If the classes have different covariances the quadratic terms no longer cancel, and the rule is **quadratic discriminant analysis** (QDA), with curved boundaries. Fisher derived the same direction w without any normality assumption, as the projection that maximises the ratio of between-class to within-class variance, which is why LDA also serves as supervised dimension reduction."),
    lda_plot(),
    TABLE(["", "LDA", "Logistic regression (lesson 6.6)"],
          [["Models", "the joint distribution: P(x | class) normal, shared Σ", "only P(class | x)"],
           ["Boundary", "linear", "linear"],
           ["Fitting", "closed form: means and pooled covariance", "iterative maximum likelihood"],
           ["When assumptions hold", "more efficient, needs less data", "slightly less efficient"],
           ["When they fail", "can be badly biased by non-normal x", "more robust; makes no assumption about x"],
           ["Separable classes", "still well defined", "MLE does not exist without a penalty"]],
          caption="Both produce linear boundaries of the same form; they differ in how they estimate it."),
    H2("05", "fa", "Factor analysis, briefly"),
    P("Factor analysis explains the correlations among many observed variables by a few unobserved **factors**. Each variable is a weighted sum of the factors plus its own noise: x = μ + Λf + ε, with f ~ N(0, I) of dimension k much less than p, and ε ~ N(0, Ψ) with Ψ diagonal. Then the covariance has a special structure, Σ = ΛΛᵀ + Ψ: a low-rank part shared between variables plus a diagonal part unique to each. Survey items measuring a few traits, and asset returns driven by a few market factors, are typical uses."),
    P("**Factor analysis versus PCA (lesson 1.6).** PCA finds directions of maximum total variance and has no noise model; its components are exact linear functions of the data. Factor analysis models only the **shared** variance and gives each variable its own noise. The loadings Λ are identified only up to a rotation, since ΛQ for any orthogonal Q gives the same ΛΛᵀ, which is why analysts apply rotations such as varimax to make them interpretable."),
    code("Recovering a two-factor structure with scikit-learn", """
        import numpy as np
        from sklearn.decomposition import FactorAnalysis

        rng = np.random.default_rng(2)
        n = 2000
        Lam = np.array([[0.9, 0.0], [0.8, 0.0], [0.7, 0.0],       # three items load on factor 1
                        [0.0, 0.9], [0.0, 0.8], [0.0, 0.7]])      # three on factor 2
        psi = np.array([0.2, 0.3, 0.4, 0.2, 0.3, 0.4])
        F = rng.standard_normal((n, 2))
        X = F @ Lam.T + rng.standard_normal((n, 6)) * np.sqrt(psi)

        fa = FactorAnalysis(n_components=2, rotation="varimax").fit(X)
        print("estimated loadings (rows = items):\\n", np.abs(fa.components_.T).round(2))
        print("estimated unique variances:", fa.noise_variance_.round(2))
        Sigma_model = fa.components_.T @ fa.components_ + np.diag(fa.noise_variance_)
        print(f"largest gap between model and sample covariance: {np.abs(Sigma_model - np.cov(X.T)).max():.3f}")
    """),
    CALLOUT("insight", "Three uses of one matrix",
            "The same inverse covariance Σ⁻¹ appears in Mahalanobis distance, in the LDA direction and in the conditional distributions of the multivariate normal. In each case it does the same job: it measures differences in units of the data's own correlated spread. Its off-diagonal entries have a direct meaning too: a zero in Σ⁻¹ means the two variables are conditionally independent given all the others, the basis of Gaussian graphical models."),
    EX("Robust multivariate outlier detection", "advanced", 35,
       ["Detect a planted cluster of anomalies with classical and robust Mahalanobis distances, and measure the masking effect."],
       ["Simulate 950 normal points in 3 dimensions with a correlated covariance, plus a cluster of 50 anomalies shifted along a direction that breaks the correlation",
        "Compute squared Mahalanobis distances using the sample mean and covariance, and flag points above the 99.9% point of χ²(3)",
        "Repeat using `MinCovDet` for the mean and covariance",
        "Report how many anomalies and how many normal points each method flags, and explain the difference"],
       "MinCovDet(random_state=0).fit(X) exposes location_ and covariance_, and its mahalanobis(X) method returns squared distances.",
       solution("robust_mahalanobis.py", """
           import numpy as np
           from scipy import stats
           from sklearn.covariance import MinCovDet

           rng = np.random.default_rng(7)
           Sigma = np.array([[1.0, 0.8, 0.6], [0.8, 1.0, 0.7], [0.6, 0.7, 1.0]])
           normal = rng.multivariate_normal([0, 0, 0], Sigma, 950)
           anomalies = rng.multivariate_normal([2.0, -2.0, 0.0], 0.1 * np.eye(3), 50)
           X = np.vstack([normal, anomalies])
           is_anom = np.r_[np.zeros(950, bool), np.ones(50, bool)]
           cut = stats.chi2.ppf(0.999, 3)

           mu, S = X.mean(0), np.cov(X.T)
           d2_classic = np.einsum("ij,jk,ik->i", X - mu, np.linalg.inv(S), X - mu)
           mcd = MinCovDet(random_state=0).fit(X)
           d2_robust = mcd.mahalanobis(X)

           for name, d2 in (("classical", d2_classic), ("robust MCD", d2_robust)):
               flag = d2 > cut
               print(f"{name:>10}: anomalies flagged {flag[is_anom].sum():>2}/50   normal points flagged {flag[~is_anom].sum()}/950"
                     f"   median anomaly d^2 {np.median(d2[is_anom]):.1f}")
           print("classical covariance:\\n", S.round(2))
           print("robust covariance:\\n", mcd.covariance_.round(2))
       """, [P("**Masking.** The 50 anomalies are 5% of the data and lie along the direction (1, −1, 0) that the normal points avoid. In the classical estimate they inflate the variance in exactly that direction and weaken the correlation between the first two variables, so their own distances shrink. Some are still flagged, but their median d² is far lower than under the robust fit."),
             P("**The robust fit** estimates the mean and covariance from the most concentrated subset of the data, which excludes the anomalies. Its covariance is close to the true Σ, every anomaly is flagged, and the false-positive count among normal points stays near the 0.1% the threshold implies. Check the exact counts in the output: they are the evidence, not the explanation.")])),
    CALLOUT("scenario", "Incident: per-metric alerts that never fired",
            "**Symptom.** A payment service's fraud monitoring alerted when any metric, such as order value or items per order, passed 4 standard deviations. A coordinated attack ran for nine days without one alert, using many small orders each with an unusually high value per item.",
            "**Mechanism.** Each metric stayed within its normal range. What was abnormal was the **combination**: order value and item count are strongly correlated, and these orders had high value with few items, a direction in which genuine traffic has almost no variance. Axis-by-axis thresholds test a box; the real distribution is a narrow tilted ellipse, and the attack sat inside the box but far outside the ellipse.",
            "**Fix.** The team added a Mahalanobis-distance alert using a robust covariance estimated weekly on known-good traffic, with the threshold set from the χ² distribution and then calibrated on historical data, since the metrics are not exactly normal. Replayed over the attack period, the new alert fired within the first day."),
]

L = lesson(
    "6.7",
    lede="Real data has many correlated variables, and the covariance matrix is what describes them together. **This lesson builds the multivariate normal from its covariance matrix, shows that its contours are ellipses set by the eigenvectors of Σ, derives its conditional distributions (which turn out to be linear regression), and uses Σ⁻¹ three ways: for Mahalanobis distance, for outlier detection with a χ² threshold, and for linear discriminant analysis.** It ends with factor analysis and how it differs from PCA.",
    objectives=["Compute and interpret a mean vector and covariance matrix, and apply Cov(AX) = AΣAᵀ",
                "Read the multivariate normal density and relate its contours to the eigenvectors of Σ",
                "Derive conditional distributions of the multivariate normal and connect them to regression",
                "Use Mahalanobis distance with a χ² threshold for outlier detection, robustly",
                "Derive LDA from Bayes' rule and compare it with logistic regression and factor analysis with PCA"],
    prerequisites=["3.7", "1.4", "6.5"],
    blocks=blocks,
    takeaways=["Σ collects every variance and covariance; it is **positive semi-definite**, and **Cov(AX + b) = AΣAᵀ**.",
               "The multivariate normal density depends on x only through **d² = (x − μ)ᵀΣ⁻¹(x − μ)**; its contours are ellipses along the eigenvectors of Σ.",
               "Linear combinations, marginals and conditionals of a multivariate normal are normal; **uncorrelated implies independent** only here.",
               "The conditional mean μ₁ + Σ₁₂Σ₂₂⁻¹(x₂ − μ₂) **is linear regression**, with constant conditional variance.",
               "Sample a multivariate normal with a **Cholesky factor**: x = μ + Lz.",
               "For normal data **d² ~ χ²(p)**; thresholds grow with p, and only 39% of 2-D points lie within distance 1.",
               "Outliers inflate the classical Σ and **mask** themselves; use MinCovDet, or Ledoit–Wolf when p is large.",
               "**LDA** = Bayes with normal classes and a shared Σ: a linear boundary with w = Σ⁻¹(μ₁ − μ₀). Different covariances give QDA.",
               "**Factor analysis** models Σ = ΛΛᵀ + Ψ, shared plus unique variance; PCA has no noise model."],
    quiz=[Q("For a 2-D normal, what share of points lies within Mahalanobis distance 1 of the mean?",
            ["About 68%", "About 39%", "About 95%", "About 50%"],
            1, "d² has a χ²(2) distribution, and P(χ²(2) ≤ 1) = 1 − e^(−1/2) ≈ 0.39. The 68% rule is for one dimension; in more dimensions, more of the probability lies further out."),
          Q("X₁ and X₂ are jointly normal with correlation 0. What follows?",
            ["Nothing beyond zero covariance", "They are independent", "Each must be standard normal", "Their sum has zero variance"],
            1, "For jointly normal variables, zero correlation makes Σ diagonal, the density factorises, and the variables are independent. For non-normal variables zero correlation does not imply independence."),
          Q("When does LDA's decision boundary become curved?",
            ["When the classes have unequal priors", "When the class covariances differ", "When the features are standardised", "When there are three or more classes"],
            1, "With a shared covariance the quadratic term cancels and boundaries are linear, even with unequal priors (which only shift them) or many classes. Different covariances leave the quadratic term in: that is QDA."),
          Q("Why can a cluster of outliers escape detection by classical Mahalanobis distance?",
            ["Mahalanobis ignores correlations", "They inflate the estimated Σ", "The χ² threshold is too low", "Their Euclidean distance is small"],
            1, "The outliers are included when estimating μ and Σ, which stretches Σ in their direction and so shrinks their own distances. This masking is why robust estimators such as the minimum covariance determinant are used.")],
    interview=[IQ("core", "What is Mahalanobis distance and when would you use it instead of Euclidean distance?",
                  "A strong answer gives the formula, the whitening interpretation, and a concrete use with correlated features.",
                  "d² = (x − μ)ᵀΣ⁻¹(x − μ). It is Euclidean distance after whitening the data: rotating to the principal axes and scaling each by its standard deviation. It is scale-free and accounts for correlation, so a point can be unremarkable on each variable yet far from the data in combination. I would use it for multivariate outlier detection, with a χ²(p) threshold if the data is roughly normal and a robust covariance estimate so the outliers do not mask themselves, and for nearest-centroid classification, which is LDA."),
               IQ("advanced", "Derive the conditional distribution of X₁ given X₂ for a bivariate normal.",
                  "Interviewers look for the conditional mean and variance, and the link to the regression slope and R².",
                  "With means μ₁, μ₂, standard deviations σ₁, σ₂ and correlation ρ, X₁ | X₂ = x₂ is normal with mean μ₁ + ρ(σ₁/σ₂)(x₂ − μ₂) and variance σ₁²(1 − ρ²). One derivation: write X₁ = μ₁ + b(X₂ − μ₂) + e with b chosen so Cov(e, X₂) = 0, giving b = ρσ₁/σ₂; jointly normal and uncorrelated means e is independent of X₂, with variance σ₁²(1 − ρ²). So the regression line is the conditional mean, ρ² is the R², and the residual variance is constant."),
               IQ("core", "Compare LDA and logistic regression.",
                  "A strong answer contrasts generative and discriminative models, assumptions, efficiency and robustness.",
                  "Both give linear boundaries. LDA is generative: it assumes each class is normal with a shared covariance, estimates means and pooled covariance in closed form, and applies Bayes' rule. Logistic regression is discriminative: it models P(class | x) directly by maximum likelihood and assumes nothing about the distribution of x. When LDA's assumptions hold it is more efficient and needs less data; with skewed, binary or heavy-tailed features, or outliers, logistic regression is usually safer. LDA also stays defined when classes are separable, where the unpenalised logistic MLE does not exist.")],
)

emit(L, "courses/maths/lessons/06_applied/6.7.js", "The Multivariate Normal, Mahalanobis Distance and LDA")
