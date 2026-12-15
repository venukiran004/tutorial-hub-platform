"""Plotted step-throughs for the hand-written ML lessons.

The ML lessons already carry table step-throughs (diagram blocks of kind
"trace"); these add the geometry: centroids moving, decision regions growing,
margins widening, a boosted fit absorbing its residuals. Every number in every
frame is computed by running scikit-learn / NumPy through mk.run on the pinned
Python, and notes are formatted from those numbers, never typed.

Each plot is inserted before a fixed anchor in its lesson, between marker
comments, so re-running replaces the block. Run:
    ML_PY=... LESSONKIT_TMP=... python .build/ml/add_traces.py [key ...]
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from mk import PLOT, ROOT, S, _js, run

LESSONS = ROOT / "courses" / "ml" / "lessons"
CLASS_TONES = ["accent", "crit", "good", "violet"]


def sim(code: str) -> dict:
    return json.loads(run("import json, warnings, numpy as np\nwarnings.simplefilter('ignore')\n" + code))


def grid_regions(g: dict, opacity=0.16) -> list[dict]:
    """A predicted-class grid -> one region per class, each a set of merged row rectangles."""
    xs, ys, Z = g["xs"], g["ys"], g["Z"]
    dx, dy = (xs[1] - xs[0]) / 2, (ys[1] - ys[0]) / 2
    rings = {}
    for j, row in enumerate(Z):
        i = 0
        while i < len(row):
            k = i
            while k + 1 < len(row) and row[k + 1] == row[i]:
                k += 1
            x0, x1, y0, y1 = xs[i] - dx, xs[k] + dx, ys[j] - dy, ys[j] + dy
            rings.setdefault(row[i], []).append([[round(x0, 3), round(y0, 3)], [round(x1, 3), round(y0, 3)],
                                                 [round(x1, 3), round(y1, 3)], [round(x0, 3), round(y1, 3)]])
            i = k + 1
    return [{"rings": r, "tone": CLASS_TONES[c], "opacity": opacity} for c, r in sorted(rings.items())]


def runs(pts, xlim, ylim):
    """Split a polyline into the pieces inside the plot box (the renderer clamps, it does not clip)."""
    out, cur = [], []
    for x, y in pts:
        if xlim[0] <= x <= xlim[1] and ylim[0] <= y <= ylim[1]:
            cur.append([x, y])
        elif cur:
            out.append(cur); cur = []
    if cur:
        out.append(cur)
    return [r for r in out if len(r) > 1]


def pts_of(X, y, r=3.2, **kw):
    return [{"x": round(a, 3), "y": round(b, 3), "tone": CLASS_TONES[c], "r": r, **kw} for (a, b), c in zip(X, y)]


GRID_FN = """
def grid(model, lo, hi, nx=64, ny=40):
    xs = np.linspace(lo[0], hi[0], nx); ys = np.linspace(lo[1], hi[1], ny)
    XX, YY = np.meshgrid(xs, ys)
    Z = model.predict(np.c_[XX.ravel(), YY.ravel()]).reshape(ny, nx)
    return {"xs": xs.round(4).tolist(), "ys": ys.round(4).tolist(), "Z": Z.astype(int).tolist()}
"""


# ---------------------------------------------------------------- 1.3 bias and variance, drawn
POLY_SIM = """
rng = np.random.default_rng(0)
f = lambda x: np.sin(2 * np.pi * x)
xg = np.linspace(0, 1, 51)
out = {"true": np.c_[xg, f(xg)].round(4).tolist(), "deg": {}}
x = np.linspace(0, 1, 15)
for d in (1, 3, 12):
    fits = []
    preds = []
    for s in range(200):
        y = f(x) + rng.normal(0, 0.3, 15)
        c = np.polyfit(x, y, d)
        p = np.polyval(c, xg); preds.append(p)
        if s < 14: fits.append(np.c_[xg, np.clip(p, -2.4, 2.4)].round(2).tolist())
    P = np.array(preds)
    bias2 = float(((P.mean(0) - f(xg)) ** 2).mean()); var = float(P.var(0).mean())
    out["deg"][str(d)] = {"fits": fits, "mean": np.c_[xg, np.clip(P.mean(0), -2.4, 2.4)].round(4).tolist(),
                          "bias2": bias2, "var": var}
print(json.dumps(out))
"""


def poly_trace():
    d = sim(POLY_SIM)
    true = S(d["true"], "good", label="true f(x)", width=2.6)
    fr = [{"label": "the truth", "series": [true],
           "note": "**The target is f(x) = sin(2πx), observed with noise σ = 0.3 at 15 evenly spaced x.** Each frame draws 200 training sets, each with fresh noise, fits a polynomial to each, and shows the first 14 fitted curves. Bias is how far their *average* sits from the green truth; variance is how far individual fits scatter around that average."}]
    notes = {"1": "**Degree 1: every line is wrong in the same way.** The 14 fits barely differ (variance {var:.3f}), but their average (dashed) cannot bend, so it misses the sine everywhere: bias² = {bias2:.3f}. More data would not help; the model family is too poor.",
             "3": "**Degree 3: the average hugs the truth.** bias² falls to {bias2:.3f} and variance is still modest at {var:.3f}. This is the bottom of the U: the family is rich enough to follow the sine, and 15 points are enough to pin it down.",
             "12": "**Degree 12: right on average, wrong every time.** The average curve is still close to the truth (bias² {bias2:.3f}), yet individual fits swing wildly between and beyond the data points: variance {var:.2f}, about {ratio:.0f}× the degree-3 value. With 13 coefficients and 15 points, each fit chases its own noise. Any single model you train is one of these grey curves, not the dashed average."}
    v3 = d["deg"]["3"]["var"]
    for k in ("1", "3", "12"):
        v = d["deg"][k]
        fr.append({"label": f"degree {k}",
                   "series": [S(c, "muted", width=0.9) for c in v["fits"]] + [true, S(v["mean"], "accent", dash=True, label="average fit", width=2.4)],
                   "vars": f"bias² = {v['bias2']:.3f}   variance = {v['var']:.3f}   (averaged over x)",
                   "note": notes[k].format(bias2=v["bias2"], var=v["var"], ratio=v["var"] / v3)})
    return PLOT("Fourteen fits per degree: bias is the average missing, variance is the scatter",
                "Grey: fits on 14 of 200 training sets (the same 15 x values, fresh noise each time). Curves are clipped to ±2.4. bias² and variance are measured over all 200 fits.",
                fr, xlim=[0, 1], ylim=[-2.4, 2.4], xlabel="x", ylabel="y", hint="Four steps")


# ---------------------------------------------------------------- 1.8 descent on the contours
GD_SIM = """
x = np.array([1, 2, 3, 4, 5.]); t = np.array([2.1, 3.9, 6.2, 7.8, 10.1]); X = np.c_[x, np.ones(5)]
opt = np.linalg.lstsq(X, t, rcond=None)[0]
def loss(th, X=X): return float(((X @ th - t) ** 2).mean())
def path(lr, n, X=X):
    th = np.zeros(2); out = [th.copy()]
    for _ in range(n):
        th = th - lr * 2 * X.T @ (X @ th - t) / 5; out.append(th.copy())
    return np.array(out)
H = 2 * X.T @ X / 5; ev, V = np.linalg.eigh(H)
# contours of the quadratic loss: L(opt + d) = L(opt) + d' (H/2) d
Lmin = loss(opt); levels = [0.05, 0.5, 2, 8, 30]
cont = []
for lv in levels:
    a = np.linspace(0, 2 * np.pi, 72)
    r = np.sqrt(2 * lv / ev)
    pts = opt[None, :] + (np.c_[np.cos(a) * r[0], np.sin(a) * r[1]] @ V.T)
    cont.append(pts.round(3).tolist())
p02 = path(0.02, 200); p08 = path(0.08, 40); p10 = path(0.10, 6)
# standardised feature: same problem, w' on z = (x - 3) / sd
xs = (x - x.mean()) / x.std(); Xs = np.c_[xs, np.ones(5)]
Hs = 2 * Xs.T @ Xs / 5; evs = np.linalg.eigvalsh(Hs)
ps = path(0.4, 12, Xs)
w_s = ps[:, 0] / x.std(); b_s = ps[:, 1] - ps[:, 0] * x.mean() / x.std()   # map back to (w, b)
print(json.dumps({"opt": opt.tolist(), "Lmin": Lmin, "ev": ev.tolist(), "evs": evs.tolist(), "cont": cont, "levels": levels,
  "p02": p02.round(4).tolist(), "L02": [loss(p) for p in p02], "p08": p08.round(4).tolist(), "L08": [loss(p) for p in p08],
  "p10": p10.round(4).tolist(), "L10": [loss(p) for p in p10],
  "ps": np.c_[w_s, b_s].round(4).tolist(), "Ls": [loss(p, Xs) for p in ps]}))
"""


def gd_trace():
    d = sim(GD_SIM)
    XL, YL = [-0.4, 3.4], [-3.5, 3.5]
    cont = [S(r, "muted", width=1) for c in d["cont"] for r in runs(c, XL, YL)]
    opt = {"x": round(d["opt"][0], 3), "y": round(d["opt"][1], 3), "tone": "good", "r": 5, "label": "minimum"}
    box = lambda p: [q for q in p if -0.4 <= q[0] <= 3.4 and -3.5 <= q[1] <= 3.5]

    def frame(label, key, tone, note, every=1, vars_=None):
        p = d[key]
        pts = [{"x": q[0], "y": q[1], "tone": tone, "r": 3} for q in box(p[::every])]
        return {"label": label, "series": cont + [S(r, tone, width=1.4) for r in runs(p, XL, YL)], "points": [opt] + pts,
                "vars": vars_, "note": note}

    L02 = d["L02"]
    cond = d["ev"][1] / d["ev"][0]
    fr = [{"label": "the bowl", "series": cont, "points": [opt],
           "vars": f"eigenvalues of the Hessian: {d['ev'][0]:.3f} and {d['ev'][1]:.2f}   condition number {cond:.0f}",
           "note": f"**The loss of the five-point problem as a landscape over (w, b).** Each ellipse is a level set (MSE = {', '.join(str(l + 0) for l in d['levels'])} above the minimum). The ellipses are long and thin because the curvature differs {cond:.0f}-fold between directions: steep across, almost flat along. The minimum is w = {d['opt'][0]:.2f}, b = {d['opt'][1]:.2f}."},
          frame("η = 0.02", "p02", "accent",
                f"**η = 0.02, 200 steps from (0, 0).** The first few steps drop straight down the steep wall (MSE {L02[1]:.1f} after one step, {L02[10]:.3f} after ten), then the path turns and crawls along the valley floor. After 200 steps it is at w = {d['p02'][-1][0]:.2f}, b = {d['p02'][-1][1]:.2f}, still short of b = {d['opt'][1]:.2f}: the flat direction has curvature {d['ev'][0]:.2f}, so each step moves along it by a factor of only {1 - 0.02 * d['ev'][0]:.4f}.",
                every=5, vars_=f"MSE after 1, 10, 200 steps: {L02[1]:.2f}, {L02[10]:.3f}, {L02[200]:.4f}"),
          frame("η = 0.08", "p08", "warn",
                f"**η = 0.08, just under the limit 2/{d['ev'][1]:.2f} = {2 / d['ev'][1]:.4f}.** Across the valley each step multiplies the error by 1 − 0.08 × {d['ev'][1]:.2f} = {1 - 0.08 * d['ev'][1]:.2f}: the sign flips and the path zigzags from wall to wall while the oscillation slowly dies. After 40 steps the MSE is {d['L08'][-1]:.3f}.",
                vars_=f"MSE after 1, 5, 40 steps: {d['L08'][1]:.1f}, {d['L08'][5]:.2f}, {d['L08'][40]:.3f}"),
          frame("η = 0.10", "p10", "crit",
                f"**η = 0.10, above the limit.** The factor across the valley is 1 − 0.10 × {d['ev'][1]:.2f} = {1 - 0.1 * d['ev'][1]:.2f}, larger than 1 in size, so each overshoot is bigger than the last. Only the points that stay inside the plotted window are drawn; by step 6 the MSE is {d['L10'][6]:,.0f}.",
                vars_="MSE after 1 to 6 steps: " + ", ".join(f"{v:,.0f}" for v in d["L10"][1:7])),
          frame("standardised x", "ps", "good",
                f"**Standardise x and the bowl becomes round.** With z = (x − 3)/{1.414:.3f} the Hessian's eigenvalues are {d['evs'][0]:.2f} and {d['evs'][1]:.2f}, so one learning rate suits both directions. At η = 0.4 the path (mapped back to w and b) reaches MSE {d['Ls'][12]:.4f} in 12 steps, against 200 steps that still had not converged before. This is why gradient-based models need scaled features.",
                vars_=f"MSE after 1, 3, 12 steps: {d['Ls'][1]:.3f}, {d['Ls'][3]:.4f}, {d['Ls'][12]:.4f}")]
    return PLOT("The same descent, drawn on the loss surface",
                "Level sets of the five-point MSE over (w, b); dots are iterates (every 5th for the 200-step run). Points outside the window are not drawn.",
                fr, xlim=[-0.4, 3.4], ylim=[-3.5, 3.5], xlabel="w (slope)", ylabel="b (intercept)", hint="Five steps")


# ---------------------------------------------------------------- 4.3 regularisation paths
PATH_SIM = """
from sklearn.datasets import load_diabetes
from sklearn.linear_model import lasso_path, Ridge, LassoCV
from sklearn.preprocessing import StandardScaler
X, y = load_diabetes(return_X_y=True); X = StandardScaler().fit_transform(X); y = y - y.mean()
names = load_diabetes().feature_names
alphas = np.logspace(-2, 3, 60)
ridge = np.array([Ridge(alpha=a * len(y)).fit(X, y).coef_ for a in alphas])   # same scale as lasso's alpha
la, lc, _ = lasso_path(X, y, alphas=alphas[::-1])
lc = lc.T[::-1]
cv = LassoCV(alphas=alphas, cv=5).fit(X, y)
nz = [int((np.abs(c) > 1e-9).sum()) for c in lc]
survive = [int(np.nonzero(np.abs(lc[:, j]) > 1e-9)[0].max()) if (np.abs(lc[:, j]) > 1e-9).any() else -1 for j in range(X.shape[1])]
print(json.dumps({"la": np.log10(alphas).round(4).tolist(), "ridge": ridge.round(3).tolist(), "lasso": lc.round(3).tolist(),
                  "names": names, "cv": float(np.log10(cv.alpha_)), "cv_nz": int((cv.coef_ != 0).sum()), "nz": nz,
                  "last": [names[j] for j in np.argsort(survive)[::-1][:3]], "ridge_nz_end": int((np.abs(ridge[-1]) > 1e-9).sum()),
                  "range": [float(min(ridge.min(), lc.min())), float(max(ridge.max(), lc.max()))],
                  "ols": np.linalg.lstsq(X, y, rcond=None)[0].round(2).tolist()}))
"""


def path_trace():
    d = sim(PATH_SIM)
    la = d["la"]
    tones = ["accent", "crit", "good", "violet", "teal", "warn"]

    def paths(M):
        out = []
        for j in range(len(d["names"])):
            out.append(S([[la[i], M[i][j]] for i in range(len(la))], tones[j % 6] if j < 6 else "muted", width=1.6,
                         **({"label": d["names"][j]} if j < 4 else {})))
        return out
    nz = d["nz"]
    i1 = next(i for i in range(len(la)) if la[i] >= 0)
    fr = [{"label": "ridge", "series": paths(d["ridge"]),
           "note": f"**Ridge: every coefficient shrinks smoothly towards zero, none reaches it.** Ten standardised diabetes features; the x-axis is log₁₀ of the penalty strength α. At the left the coefficients are the least-squares values; as α grows each one is pulled in proportionally, and even at α = 1,000 {'all ten are' if d['ridge_nz_end'] == 10 else str(d['ridge_nz_end']) + ' of the ten are'} still non-zero."},
          {"label": "lasso", "series": paths(d["lasso"]),
           "vars": f"non-zero coefficients at log₁₀α = −2, 0, 1: {nz[0]}, {nz[i1]}, {nz[next(i for i in range(len(la)) if la[i] >= 1)]}",
           "note": f"**Lasso: coefficients hit zero one after another and stay there.** The L1 penalty's corner makes exact zeros. Reading from right to left, the path is an ordering of the features by how much the model wants them; the three that survive the largest penalty are {', '.join(d['last'])}."},
          {"label": "chosen by CV", "series": paths(d["lasso"]), "vlines": [{"x": round(d["cv"], 3), "tone": "warn", "label": "LassoCV"}],
           "vars": f"5-fold CV picks log₁₀α = {d['cv']:.2f}, keeping {d['cv_nz']} of 10 features",
           "note": f"**Cross-validation picks a point on the path.** LassoCV chooses α = {10 ** d['cv']:.3g}, where {d['cv_nz']} features remain. The penalty is a dial between the full least-squares fit (left) and the empty model (right); the data, through held-out error, sets it, not the analyst."}]
    return PLOT("Regularisation paths: ridge shrinks, lasso selects",
                "Coefficients of a linear model on the scikit-learn diabetes data (442 rows, features standardised) as the penalty grows. The first four features are labelled.",
                fr, xlim=[la[0], la[-1]], ylim=[round(d["range"][0] - 3), round(d["range"][1] + 3)], xlabel="log₁₀ α", ylabel="coefficient", hint="Three steps")


# ---------------------------------------------------------------- 4.5 fitting a sigmoid
LOGIT_SIM = """
rng = np.random.default_rng(3)
x = np.r_[rng.normal(-1, 1, 30), rng.normal(1.5, 1, 30)]; y = np.r_[np.zeros(30), np.ones(30)]
X = np.c_[x, np.ones(60)]
th = np.zeros(2); snaps = {}
sig = lambda z: 1 / (1 + np.exp(-z))
def ll(th):
    p = np.clip(sig(X @ th), 1e-12, 1 - 1e-12); return float(-(y * np.log(p) + (1 - y) * np.log(1 - p)).mean())
for it in range(2001):
    if it in (0, 5, 25, 100, 2000): snaps[it] = (th.copy(), ll(th), float(((sig(X @ th) > .5) == y).mean()))
    th = th - 0.5 * X.T @ (sig(X @ th) - y) / 60
from sklearn.linear_model import LogisticRegression
sk = LogisticRegression(alpha=1e-6, max_iter=1000).fit(x[:, None], y)
xg = np.linspace(-4, 5, 121)
print(json.dumps({"x": x.round(3).tolist(), "y": y.tolist(),
  "snaps": {k: {"w": float(v[0][0]), "b": float(v[0][1]), "ll": v[1], "acc": v[2], "curve": np.c_[xg, sig(v[0][0] * xg + v[0][1])].round(4).tolist()} for k, v in snaps.items()},
  "sk": [float(sk.coef_[0][0]), float(sk.intercept_[0])]}))
"""


def logit_trace():
    d = sim(LOGIT_SIM)
    pts = [{"x": a, "y": (0.03 if c == 0 else 0.97) + ((i % 5) - 2) * 0.008, "tone": CLASS_TONES[int(c)], "r": 3}
           for i, (a, c) in enumerate(zip(d["x"], d["y"]))]
    fr = []
    notes = {"0": "**Start at w = 0, b = 0: the model says 0.5 for everyone.** Log-loss is ln 2 = {ll:.3f}, the loss of a coin flip. Class-0 points are drawn along the bottom and class-1 points along the top, each at its x. Gradient descent with η = 0.5 now nudges w and b to lower the loss.",
             "5": "**After 5 steps the curve has tilted.** w = {w:.2f}: higher x now means higher probability. Log-loss has fallen to {ll:.3f}, and thresholding at 0.5 already classifies {acc:.0%} of the points correctly.",
             "25": "**After 25 steps the S-shape is clear.** The steepness w = {w:.2f} sets how quickly the probability moves from 0 to 1; the midpoint, where p = 0.5, sits at x = −b/w = {mid:.2f}. Log-loss {ll:.3f}.",
             "100": "**After 100 steps, little is changing.** Log-loss {ll:.3f}; accuracy {acc:.0%}. The decision boundary is a single point on this axis, x = {mid:.2f}; in two dimensions it would be a line, which is why logistic regression is a linear classifier even though its output curve is not straight.",
             "2000": "**Converged after 2,000 steps: w = {w:.3f}, b = {b:.3f}.** scikit-learn's LogisticRegression with negligible penalty gives w = {skw:.3f}, b = {skb:.3f}: the same optimum, reached by a smarter solver. The classes overlap, so no steeper curve can do better; that is what keeps w finite."}
    for k in ("0", "5", "25", "100", "2000"):
        s = d["snaps"][k]
        mid = -s["b"] / s["w"] if s["w"] else 0
        fr.append({"label": "start" if k == "0" else f"step {k}", "series": [S(s["curve"], "accent", label="p(class 1)")],
                   "points": pts, "hlines": [{"y": 0.5, "tone": "muted"}],
                   **({"vlines": [{"x": round(mid, 3), "tone": "warn", "label": "p = 0.5"}]} if k != "0" else {}),
                   "vars": f"w = {s['w']:.3f}   b = {s['b']:.3f}   log-loss = {s['ll']:.3f}   accuracy = {s['acc']:.0%}",
                   "note": notes[k].format(w=s["w"], b=s["b"], ll=s["ll"], acc=s["acc"], mid=mid, skw=d["sk"][0], skb=d["sk"][1])})
    return PLOT("Gradient descent fitting a logistic regression, one snapshot at a time",
                "60 points on one feature, two overlapping classes. The curve is the predicted probability of class 1 at each stage of batch gradient descent (η = 0.5).",
                fr, xlim=[-4, 5], ylim=[-0.05, 1.05], xlabel="x", ylabel="P(y = 1)", hint="Five steps")


# ---------------------------------------------------------------- 5.1 k and the decision regions
KNN_SIM = GRID_FN + """
from sklearn.datasets import make_moons
from sklearn.neighbors import KNeighborsClassifier
from sklearn.model_selection import train_test_split
X, y = make_moons(400, noise=0.32, random_state=1)
Xtr, Xte, ytr, yte = train_test_split(X, y, train_size=120, random_state=0, stratify=y)
out = {"X": Xtr.round(3).tolist(), "y": ytr.tolist(), "k": {}}
for k in (1, 5, 15, 61):
    m = KNeighborsClassifier(k).fit(Xtr, ytr)
    out["k"][str(k)] = {"g": grid(m, (-1.6, -1.2), (2.6, 1.7)), "tr": m.score(Xtr, ytr), "te": m.score(Xte, yte)}
print(json.dumps(out))
"""


def knn_trace():
    d = sim(KNN_SIM)
    pts = pts_of(d["X"], d["y"])
    notes = {"1": "**k = 1: every training point owns a cell.** The boundary bends around each point, including the noisy ones sitting deep in the other class, which carve out islands. Training accuracy is {tr:.0%} by construction (each point is its own nearest neighbour); on 280 held-out points it is {te:.1%}.",
             "5": "**k = 5: the islands start to vanish.** A lone point now needs two allies nearby to hold its ground. Training accuracy drops to {tr:.1%} while held-out accuracy rises to {te:.1%}: the model has stopped memorising noise.",
             "15": "**k = 15: a smooth boundary that follows the two moons.** Held-out accuracy {te:.1%}, training {tr:.1%}. The gap between them is small, the sign of a model that generalises.",
             "61": "**k = 61, half the training set: too smooth.** Every vote now reaches across into the other moon, so the boundary straightens and cuts off the tips of each crescent. Training {tr:.1%}, held-out {te:.1%}. Large k is high bias, just as k = 1 was high variance; the right k comes from cross-validation, not from a rule."}
    fr = [{"label": f"k = {k}", "regions": grid_regions(d["k"][k]["g"]), "points": pts,
           "vars": f"train accuracy {d['k'][k]['tr']:.1%}   held-out accuracy {d['k'][k]['te']:.1%}",
           "note": notes[k].format(tr=d["k"][k]["tr"], te=d["k"][k]["te"])} for k in ("1", "5", "15", "61")]
    return PLOT("The same 120 points, four values of k",
                "Two noisy half-moons (make_moons, noise 0.32). Shading is the class k-NN predicts at each location; dots are the 120 training points. Held-out accuracy is on 280 further points.",
                fr, xlim=[-1.6, 2.6], ylim=[-1.2, 1.7], xlabel="x₁", ylabel="x₂", hint="Four steps")


# ---------------------------------------------------------------- 5.3 the margin and C
SVM_SIM = """
from sklearn.svm import SVC
rng = np.random.default_rng(7)
X = np.r_[rng.normal([-1, -0.6], 0.75, (40, 2)), rng.normal([1, 0.8], 0.75, (40, 2))]; y = np.r_[np.zeros(40), np.ones(40)].astype(int)
out = {"X": X.round(3).tolist(), "y": y.tolist(), "C": {}}
for C in (0.01, 0.1, 1, 100):
    m = SVC(kernel="linear", C=C).fit(X, y)
    w = m.coef_[0]; b = m.intercept_[0]
    out["C"][str(C)] = {"w": w.tolist(), "b": float(b), "sv": m.support_.tolist(), "width": float(2 / np.linalg.norm(w)),
                        "acc": m.score(X, y)}
print(json.dumps(out))
"""


def svm_trace():
    d = sim(SVM_SIM)
    lo, hi = -3.2, 3.2

    def line(w, b, off):
        # w0 x + w1 y + b = off  ->  y = (off - b - w0 x) / w1
        # clip to the plotting box: the renderer clamps out-of-range y, which would bend the line
        xs = [lo + (hi - lo) * i / 400 for i in range(401)]
        return [[round(x, 4), round((off - b - w[0] * x) / w[1], 4)] for x in xs if lo <= (off - b - w[0] * x) / w[1] <= hi][::40] + \
               [[round(x, 4), round((off - b - w[0] * x) / w[1], 4)] for x in xs if lo <= (off - b - w[0] * x) / w[1] <= hi][-1:]
    notes = {"0.01": "**C = 0.01: margin violations are almost free.** The optimiser buys a very wide street (width {width:.2f}) and accepts that {nsv} of the 80 points sit on its edge, inside it or on the wrong side. Every one of them is a support vector (drawn large), so the boundary is an average over most of the data: stable, but it ignores the fine detail.",
             "0.1": "**C = 0.1: the street narrows to {width:.2f}.** Violations now cost more, so fewer points are allowed inside; {nsv} support vectors remain. Training accuracy is {acc:.1%}.",
             "1": "**C = 1, the default.** Width {width:.2f}, {nsv} support vectors, training accuracy {acc:.1%}. The boundary is now set by the points near the overlap; points far from it could move anywhere on their own side without changing the model at all.",
             "100": "**C = 100: violations are expensive, so the street is squeezed to {width:.2f}.** Only {nsv} points now determine the boundary. Because the classes overlap, no line separates them, and the model keeps trading width for a few fewer violations: training accuracy {acc:.1%}. Large C means low bias and high variance; move one support vector and the line moves with it."}
    fr = []
    for C in ("0.01", "0.1", "1", "100"):
        v = d["C"][C]
        sv = set(v["sv"])
        pts = [{"x": a, "y": b_, "tone": CLASS_TONES[c], "r": 5.5 if i in sv else 3} for i, ((a, b_), c) in enumerate(zip(d["X"], d["y"]))]
        fr.append({"label": f"C = {C}", "series": [S(line(v["w"], v["b"], 0), "ink", width=2.2), S(line(v["w"], v["b"], 1), "muted", dash=True),
                                                    S(line(v["w"], v["b"], -1), "muted", dash=True)],
                   "points": pts,
                   "vars": f"margin width {v['width']:.2f}   support vectors {len(sv)} of 80   training accuracy {v['acc']:.1%}",
                   "note": notes[C].format(width=v["width"], nsv=len(sv), acc=v["acc"])})
    return PLOT("Soft-margin SVM: what C buys and what it costs",
                "80 points, two overlapping classes, a linear SVC fitted at four values of C. Solid line: decision boundary; dashed: the margin, where w·x + b = ±1. Large dots are support vectors.",
                fr, xlim=[lo, hi], ylim=[lo, hi], xlabel="x₁", ylabel="x₂", hint="Four steps")


# ---------------------------------------------------------------- 6.1 a tree partitions the plane
TREE_SIM = GRID_FN + """
from sklearn.datasets import make_moons
from sklearn.tree import DecisionTreeClassifier
from sklearn.model_selection import train_test_split
X, y = make_moons(400, noise=0.3, random_state=4)
Xtr, Xte, ytr, yte = train_test_split(X, y, train_size=150, random_state=0, stratify=y)
out = {"X": Xtr.round(3).tolist(), "y": ytr.tolist(), "d": {}}
for depth in (1, 2, 4, None):
    m = DecisionTreeClassifier(max_depth=depth, random_state=0).fit(Xtr, ytr)
    t = m.tree_
    root = {"f": int(t.feature[0]), "thr": float(t.threshold[0])}
    out["d"][str(depth)] = {"g": grid(m, (-1.6, -1.2), (2.6, 1.7), 84, 58), "tr": m.score(Xtr, ytr), "te": m.score(Xte, yte),
                            "leaves": int(m.get_n_leaves()), "depth": int(m.get_depth()), "root": root}
print(json.dumps(out))
"""


def tree_trace():
    d = sim(TREE_SIM)
    pts = pts_of(d["X"], d["y"])
    r = d["d"]["1"]["root"]
    fname = ["x₁", "x₂"][r["f"]]
    notes = {"1": f"**Depth 1: one question, one cut.** The tree searches every feature and every threshold and keeps the split that most reduces Gini impurity: {fname} ≤ {r['thr']:.2f}. Every split a tree makes is parallel to an axis, so its regions are always rectangles. Train {{tr:.1%}}, held-out {{te:.1%}}.",
             "2": "**Depth 2: each half is split again,** giving {leaves} rectangles. The tree is already following the rough shape of the moons. Train {tr:.1%}, held-out {te:.1%}.",
             "4": "**Depth 4: {leaves} leaves.** The staircase now traces the curved boundary. Train {tr:.1%}, held-out {te:.1%}; this is close to the best this single tree will do.",
             "None": "**Unlimited depth: the tree splits until every leaf is pure.** It needs {leaves} leaves and depth {depth} to reach {tr:.0%} training accuracy, carving slivers around individual noisy points. Held-out accuracy is {te:.1%}: {cmp} This is the variance that pruning, minimum leaf sizes, and above all forests exist to remove."}
    d4, dn = d["d"]["4"], d["d"]["None"]
    cmp = (f"lower than the {d4['te']:.1%} of the depth-4 tree." if dn["te"] < d4["te"] - 1e-9 else
           f"no better than the depth-4 tree, which used {d4['leaves']} leaves instead of {dn['leaves']}. The extra splits bought nothing on new data, and they make the tree unstable: retrain on a slightly different sample and they all move.")
    fr = []
    for k, lab in (("1", "depth 1"), ("2", "depth 2"), ("4", "depth 4"), ("None", "fully grown")):
        v = d["d"][k]
        fr.append({"label": lab, "regions": grid_regions(v["g"]), "points": pts,
                   "vars": f"leaves {v['leaves']}   train accuracy {v['tr']:.1%}   held-out accuracy {v['te']:.1%}",
                   "note": notes[k].format(tr=v["tr"], te=v["te"], leaves=v["leaves"], depth=v["depth"], cmp=cmp)})
    return PLOT("A decision tree cuts the plane into rectangles",
                "150 training points from two noisy half-moons; shading is the predicted class. Held-out accuracy is on 250 further points.",
                fr, xlim=[-1.6, 2.6], ylim=[-1.2, 1.7], xlabel="x₁", ylabel="x₂", hint="Four steps")


# ---------------------------------------------------------------- 6.3 boosting absorbs residuals
BOOST_SIM = """
from sklearn.tree import DecisionTreeRegressor
rng = np.random.default_rng(2)
x = np.sort(rng.uniform(0, 6, 80)); y = np.sin(x) + 0.3 * x + rng.normal(0, 0.25, 80)
xt = np.sort(rng.uniform(0, 6, 400)); yt = np.sin(xt) + 0.3 * xt + rng.normal(0, 0.25, 400)
xg = np.linspace(0, 6, 241)
F = np.full(80, y.mean()); Fg = np.full(241, y.mean()); Ft = np.full(400, y.mean())
snaps = {}
for m in range(0, 301):
    if m in (0, 1, 3, 10, 50, 300):
        snaps[m] = {"fit": np.c_[xg, Fg].round(4).tolist(), "tr": float(((y - F) ** 2).mean()), "te": float(((yt - Ft) ** 2).mean()),
                    "res": (y - F).round(4).tolist()}
    r = y - F
    t = DecisionTreeRegressor(max_depth=2, random_state=0).fit(x[:, None], r)
    if m == 0: first = np.c_[xg, t.predict(xg[:, None])].round(4).tolist()
    F += 0.3 * t.predict(x[:, None]); Fg += 0.3 * t.predict(xg[:, None]); Ft += 0.3 * t.predict(xt[:, None])
print(json.dumps({"x": x.round(3).tolist(), "y": y.round(3).tolist(), "snaps": snaps, "first": first, "mean": float(y.mean())}))
"""


def boost_trace():
    d = sim(BOOST_SIM)
    pts = [{"x": a, "y": b, "tone": "muted", "r": 2.6} for a, b in zip(d["x"], d["y"])]
    sn = d["snaps"]
    notes = {"0": "**Stage 0: predict the mean, {mean:.2f}, for everyone.** Training MSE {tr:.3f}. Every boosting round from here fits a small tree (depth 2, so at most 4 steps) to the *residuals* of the current model, then adds 0.3 times it: the learning rate ν = 0.3.",
             "1": "**Stage 1: one depth-2 tree, fitted to the residuals, added at 30% strength.** The tree itself (dashed) is a staircase of four levels; the model moves 30% of the way towards it. Training MSE {tr:.3f}. Gradient boosting with squared loss is exactly this: the residual is the negative gradient.",
             "3": "**Stage 3: three trees.** Each one targets what the previous ones still get wrong, so the staircase refines where the error was largest. Training MSE {tr:.3f}, held-out {te:.3f}.",
             "10": "**Stage 10: the model now follows the wave.** Ten crude trees, each nearly useless alone, add up to a good fit: training MSE {tr:.3f}, held-out {te:.3f}, close to the noise variance 0.25² = 0.0625.",
             "50": "**Stage 50: training error keeps falling ({tr:.3f}),** but held-out error is {te:.3f}. The extra trees are starting to fit noise: notice the small notches that follow individual points.",
             "300": "**Stage 300: memorising.** Training MSE {tr:.3f}, held-out {te:.3f}, worse than at stage 10. Boosting reduces bias round by round but does overfit if run long enough; the number of rounds is a hyperparameter, set by early stopping on held-out data, and smaller ν needs more rounds but usually generalises better."}
    fr = []
    for k in ("0", "1", "3", "10", "50", "300"):
        s = sn[k]
        series = [S(s["fit"], "accent", label="model", width=2.4)]
        if k == "1":
            series.append(S([[p[0], p[1] + d["mean"]] for p in d["first"]], "warn", dash=True, label="tree 1 (+ mean)", width=1.4))
        fr.append({"label": f"stage {k}", "series": series, "points": pts,
                   "vars": f"training MSE {s['tr']:.4f}   held-out MSE {s['te']:.4f}",
                   "note": notes[k].format(tr=s["tr"], te=s["te"], mean=d["mean"])})
    return PLOT("Gradient boosting, stage by stage: each tree fits what is left",
                "80 points from y = sin x + 0.3x + noise (σ = 0.25). Depth-2 regression trees, learning rate 0.3. Held-out MSE is on 400 further points from the same curve.",
                fr, xlim=[0, 6], ylim=[-0.8, 3.2], xlabel="x", ylabel="y", hint="Six steps")


# ---------------------------------------------------------------- 7.1 Lloyd's algorithm, iterated
KM_SIM = """
from sklearn.datasets import make_blobs
X, y = make_blobs(240, centers=[(-2, -1), (2, -1.5), (0, 2.2)], cluster_std=0.85, random_state=5)
C = np.array([[-3.2, 3.6], [-1.8, 3.6], [3.4, -3.6]])           # a deliberately poor start
frames = []
for it in range(20):
    lab = ((X[:, None] - C[None]) ** 2).sum(2).argmin(1)
    inertia = float(((X - C[lab]) ** 2).sum())
    frames.append({"C": C.round(3).tolist(), "lab": lab.tolist(), "J": inertia})
    newC = np.array([X[lab == k].mean(0) for k in range(3)])
    assert all((lab == k).any() for k in range(3)), "empty cluster"
    if np.allclose(newC, C): break
    frames.append({"C": newC.round(3).tolist(), "lab": lab.tolist(), "J": float(((X - newC[lab]) ** 2).sum()), "moved": C.round(3).tolist()})
    C = newC
from sklearn.cluster import KMeans
km = KMeans(3, n_init=10, random_state=0).fit(X)
print(json.dumps({"X": X.round(3).tolist(), "frames": frames, "best": float(km.inertia_)}))
"""


def kmeans_trace():
    d = sim(KM_SIM)
    X, F = d["X"], d["frames"]
    star = lambda C, tone_by=True: [{"x": c[0], "y": c[1], "tone": CLASS_TONES[k] if tone_by else "ink", "r": 8, "label": f"μ{k + 1}"} for k, c in enumerate(C)]
    fr = [{"label": "start", "points": [{"x": p[0], "y": p[1], "tone": "muted", "r": 2.6} for p in X] + star(F[0]["C"]),
           "note": "**240 unlabelled points and three starting centroids, placed badly on purpose:** two crowd the top-left corner and the third sits far off in the bottom-right; none is inside a cluster. Lloyd's algorithm now alternates two steps until nothing changes: assign every point to its nearest centroid, then move every centroid to the mean of its points."}]
    n_it = 0
    for i, f in enumerate(F):
        pts = [{"x": p[0], "y": p[1], "tone": CLASS_TONES[l], "r": 2.6} for p, l in zip(X, f["lab"])]
        if "moved" not in f:
            n_it += 1
            if n_it > 4 and i < len(F) - 1:
                continue
            last = i == len(F) - 1
            note = (f"**Assignment step {n_it}.** Each point takes the colour of its nearest centroid, which splits the plane into straight-edged cells. Inertia, the sum of squared distances to the assigned centroid, is {f['J']:.1f}." if not last else
                    f"**Converged after {n_it} assignment steps: no point changes cluster, so no centroid moves.** Inertia {f['J']:.1f}. Every step could only lower it, which is why Lloyd's algorithm always stops, but only at a *local* minimum: KMeans with 10 restarts (n_init=10) finds {d['best']:.1f} on the same data, {'so this run reached the best answer anyway' if abs(d['best'] - f['J']) < 0.5 else 'a better answer'}.")
            fr.append({"label": f"assign {n_it}" if not last else "converged", "points": pts + star(f["C"]),
                       "vars": f"inertia {f['J']:.1f}", "note": note})
        else:
            if n_it > 4:
                continue
            segs = [{"x1": a[0], "y1": a[1], "x2": b[0], "y2": b[1], "tone": "ink", "arrow": True} for a, b in zip(f["moved"], f["C"])]
            fr.append({"label": f"update {n_it}", "points": pts + star(f["C"]), "segs": segs, "vars": f"inertia {f['J']:.1f}",
                       "note": f"**Update step {n_it}.** Each centroid jumps to the mean of the points now assigned to it (arrows show the move). With the same assignments, the mean is the point that minimises the squared distances, so inertia can only fall: it is now {f['J']:.1f}."})
    return PLOT("Lloyd's algorithm from a bad start", "Three blobs generated with make_blobs. Colours are the current assignment; large labelled dots are centroids. After four rounds the remaining rounds are skipped to the converged state.",
                fr, xlim=[-4.5, 4.5], ylim=[-4, 4.5], xlabel="x₁", ylabel="x₂", hint="Step through")


# ---------------------------------------------------------------- 7.4 PCA as projection
PCA_SIM = """
rng = np.random.default_rng(11)
X = rng.multivariate_normal([0, 0], [[3.0, 1.9], [1.9, 1.6]], 60)
Xc = X - X.mean(0)
C = np.cov(Xc.T); ev, V = np.linalg.eigh(C); ev, V = ev[::-1], V[:, ::-1]
if V[0, 0] < 0: V[:, 0] *= -1
z = Xc @ V[:, 0]; proj = np.outer(z, V[:, 0])
other = []
for ang in (0.0, 1.0):   # projections onto a worse direction for comparison
    u = np.array([np.cos(ang), np.sin(ang)]); other.append(float((Xc @ u).var(ddof=1)))
print(json.dumps({"X": Xc.round(3).tolist(), "ev": ev.tolist(), "V": V.round(4).tolist(), "proj": proj.round(3).tolist(),
                  "z": z.round(3).tolist(), "cov": C.round(3).tolist(), "other": other, "share": float(ev[0] / ev.sum())}))
"""


def pca_trace():
    d = sim(PCA_SIM)
    X, V, ev = d["X"], d["V"], d["ev"]
    raw = [{"x": p[0], "y": p[1], "tone": "accent", "r": 3} for p in X]
    L = 4.4
    axis = lambda k, tone, label: S([[-L * V[0][k], -L * V[1][k]], [L * V[0][k], L * V[1][k]]], tone, label=label, width=2)
    fr = [{"label": "centred data", "points": raw,
           "vars": f"covariance matrix [[{d['cov'][0][0]:.2f}, {d['cov'][0][1]:.2f}], [{d['cov'][1][0]:.2f}, {d['cov'][1][1]:.2f}]]",
           "note": f"**60 points with two correlated features, centred at the origin.** Their variances are {d['cov'][0][0]:.2f} and {d['cov'][1][1]:.2f}, and the covariance {d['cov'][0][1]:.2f} says they rise together. PCA asks: along which single direction do the points vary the most?"},
          {"label": "a poor direction", "points": raw, "series": [S([[-L, 0], [L, 0]], "muted", width=1.6, label="the x₁ axis")],
           "vars": f"variance of the projection onto x₁: {d['other'][0]:.2f}",
           "note": f"**Any direction can be scored by the variance of the points projected onto it.** Projecting onto the x₁ axis keeps variance {d['other'][0]:.2f}; onto a direction at 57°, {d['other'][1]:.2f}. The best direction is the eigenvector of the covariance matrix with the largest eigenvalue."},
          {"label": "PC1 and PC2", "points": raw, "series": [axis(0, "crit", "PC1"), axis(1, "good", "PC2")],
           "vars": f"eigenvalues {ev[0]:.2f} and {ev[1]:.2f}   PC1 = ({V[0][0]:.3f}, {V[1][0]:.3f})",
           "note": f"**PC1 points along the cloud; PC2 is perpendicular to it.** Their eigenvalues, {ev[0]:.2f} and {ev[1]:.2f}, are the variances along each, and they sum to the total variance {ev[0] + ev[1]:.2f} = {d['cov'][0][0]:.2f} + {d['cov'][1][1]:.2f}. PC1 alone carries {d['share']:.1%} of it."},
          {"label": "project onto PC1", "points": raw + [{"x": p[0], "y": p[1], "tone": "crit", "r": 2.6} for p in d["proj"]],
           "series": [axis(0, "crit", "PC1")],
           "segs": [{"x1": a[0], "y1": a[1], "x2": b[0], "y2": b[1], "tone": "muted"} for a, b in zip(X, d["proj"])],
           "note": f"**Reducing to one dimension drops each point straight onto PC1.** The grey segments are what is thrown away; PCA chooses the line that makes their total squared length as small as possible, which is the same as keeping the most variance. Here the discarded share is {1 - d['share']:.1%}."},
          {"label": "the 1-D result", "points": [{"x": z, "y": 0, "tone": "crit", "r": 3} for z in d["z"]],
           "series": [S([[-L, 0], [L, 0]], "crit", width=1.4, label="PC1 score")],
           "note": f"**The new feature is each point's position along PC1:** one number instead of two, with {d['share']:.1%} of the variance kept. In scikit-learn this is PCA(n_components=1).fit_transform(X). The axes are lost in the process: a PC1 score is a mixture, {V[0][0]:.2f}·x₁ + {V[1][0]:.2f}·x₂, so name components only after reading their loadings."}]
    return PLOT("PCA as projection: find the direction of most variance, then drop onto it",
                "60 simulated points from a correlated 2-D normal, centred. Eigen-decomposition of their sample covariance.",
                fr, xlim=[-4.5, 4.5], ylim=[-3.4, 3.4], xlabel="x₁ (centred)", ylabel="x₂ (centred)", hint="Five steps")


TARGETS = [
    ("bias-variance-fits", "01_foundations/1.3.js", '    { t: "viz",\n      title: "The U-shape, from the table"', poly_trace),
    ("gd-contours", "01_foundations/1.8.js", '    { t: "h2", n: "02", text: "Batch, mini-batch, stochastic"', gd_trace),
    ("reg-paths", "04_linear/4.3.js", '    { t: "h2", n: "04", text: "Correlated features: the three penalties diverge"', path_trace),
    ("logit-fit", "04_linear/4.5.js", '    { t: "h2", n: "03", text: "Reading the coefficients"', logit_trace),
    ("knn-regions", "05_neighbours/5.1.js", '    { t: "h2", n: "02", text: "Scaling, k and the neighbourhood on the churn data"', knn_trace),
    ("svm-margin", "05_neighbours/5.3.js", '    { t: "h2", n: "03", text: "The kernel trick"', svm_trace),
    ("tree-regions", "06_trees/6.1.js", '    { t: "h2", n: "03", text: "The failure that defines trees: variance"', tree_trace),
    ("boost-stages", "06_trees/6.3.js", '    { t: "h2", n: "03", text: "The dials, executed"', boost_trace),
    ("kmeans-lloyd", "07_unsupervised/7.1.js", '    { t: "h2", n: "02", text: "Choosing k: five rules on data where the answer is known"', kmeans_trace),
    ("pca-projection", "07_unsupervised/7.4.js", '    { t: "h2", n: "02", text: "Scaling, loadings and choosing the number of components"', pca_trace),
]


def main():
    only = set(sys.argv[1:])
    for key, rel, anchor, make in TARGETS:
        if only and key not in only:
            continue
        path = LESSONS / rel
        src = path.read_text(encoding="utf8")
        src = re.sub(r"    /\* trace:" + re.escape(key) + r" .*?/\* end trace:" + re.escape(key) + r" \*/\n", "", src, flags=re.S)
        if src.count(anchor) != 1:
            raise SystemExit(f"{rel}: anchor for {key} found {src.count(anchor)} times")
        block = make()
        text = (f"    /* trace:{key} — generated by .build/ml/add_traces.py; edit that script, not this block */\n"
                f"    {_js(block, 2)},\n"
                f"    /* end trace:{key} */\n\n")
        src = src.replace(anchor, text + anchor)
        path.write_text(src, encoding="utf8", newline="\n")
        print(f"{rel}: {key}, {len(block['frames'])} frames, {len(text) // 1024} KB")


if __name__ == "__main__":
    main()
