"""Lesson 12.6 — Project: From Notebook to Service, and Watching It Afterwards."""
from mk import (CALLOUT, Chain, DATA_BLOCK, DIAGRAM, EX, H2, IQ, N, P, PLOT, Q, S, TABLE, emit, lesson)

C = Chain()

TRAIN = '''
import numpy as np, pandas as pd, sklearn
from sklearn.model_selection import train_test_split, cross_val_score, StratifiedKFold
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler, FunctionTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import HistGradientBoostingClassifier

df = make_churn()
y = df.churned
X = df.drop(columns=["customer_id", "cancel_reason", "churned"])
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)
FEATURES = list(X.columns)

def add_interaction(d):                      # the feature found in Lesson 12.2, now inside the pipeline
    d = d.copy()
    d["basic_x_fee_rise"] = (d.plan == "basic") * d.fee_rise
    return d

num = ["monthly_fee", "tenure_months", "logins_30d", "login_trend", "tickets_90d", "fee_rise", "age"]
def build(model, interaction=True):
    cols = num + (["basic_x_fee_rise"] if interaction else [])
    pre = ColumnTransformer([
        ("num", make_pipeline(SimpleImputer(strategy="median", add_indicator=True), StandardScaler()), cols),
        ("cat", OneHotEncoder(handle_unknown="ignore"), ["plan", "contract", "payment"])])
    return make_pipeline(FunctionTransformer(add_interaction), pre, model)

candidates = {
    "logistic": (build(LogisticRegression(max_iter=2000), interaction=False), {"model": "logistic", "interaction": False}),
    "logistic+interaction": (build(LogisticRegression(max_iter=2000)), {"model": "logistic", "interaction": True}),
    "hist_gbm": (build(HistGradientBoostingClassifier(max_depth=3, learning_rate=0.05, max_iter=200, random_state=0)),
                 {"model": "hist_gbm", "max_depth": 3, "learning_rate": 0.05}),
}
print(f"{len(X_tr):,} training rows, {len(X_te):,} held out; {len(FEATURES)} raw input fields")
'''

TRACK = '''
import mlflow, mlflow.sklearn
mlflow.set_tracking_uri("sqlite:///mlruns.db")          # a local file; a team would point at a shared server
mlflow.set_experiment("churn")
cv = StratifiedKFold(5, shuffle=True, random_state=0)
for name, (pipe, params) in candidates.items():
    with mlflow.start_run(run_name=name):
        mlflow.log_params(params)
        auc = cross_val_score(pipe, X_tr, y_tr, cv=cv, scoring="roc_auc")
        mlflow.log_metrics({"cv_auc_mean": auc.mean(), "cv_auc_std": auc.std()})
        mlflow.set_tag("data", "make_churn(seed=11), stratified 75/25 split, random_state=0")

runs = mlflow.search_runs(order_by=["metrics.cv_auc_mean DESC"])
print(runs[["tags.mlflow.runName", "metrics.cv_auc_mean", "metrics.cv_auc_std"]].round(4).to_string(index=False))
'''

REGISTER = '''
from sklearn.metrics import roc_auc_score
best_name = runs.iloc[0]["tags.mlflow.runName"]
final = candidates[best_name][0].fit(X_tr, y_tr)
test_auc = roc_auc_score(y_te, final.predict_proba(X_te)[:, 1])
with mlflow.start_run(run_name=best_name + " (final)"):
    mlflow.log_params(candidates[best_name][1])
    mlflow.log_metric("test_auc", test_auc)
    # MLflow saves scikit-learn models with skops, which will only load types on an allow-list.
    # List what it would refuse, read the list, and trust only what you recognise.
    import skops.io
    untrusted = skops.io.get_untrusted_types(data=skops.io.dumps(final))
    print("skops asks about:", untrusted)
    info = mlflow.sklearn.log_model(final, name="model", input_example=X_tr.head(2),
                                    registered_model_name="churn-scorer", skops_trusted_types=untrusted)
print(f"chose {best_name}; held-out AUC {test_auc:.3f}")
v = mlflow.MlflowClient().get_latest_versions("churn-scorer")[0]
print(f"registered 'churn-scorer' version {v.version}")
reloaded = mlflow.sklearn.load_model(f"models:/churn-scorer/{v.version}")
print("reloaded model gives identical scores:", np.allclose(reloaded.predict_proba(X_te), final.predict_proba(X_te)))
'''

BUNDLE = '''
import joblib, hashlib, json
bundle = {
    "model": final,
    "version": "1.0.0",
    "threshold": 0.32,                                   # from the profit curve in Lesson 12.2
    "features": FEATURES,
    "sklearn_version": sklearn.__version__,
    "trained_on": hashlib.sha256(pd.concat([X_tr, y_tr], axis=1).to_csv().encode()).hexdigest()[:12],
    "test_auc": round(test_auc, 4),
}
joblib.dump(bundle, "churn_model.joblib")
loaded = joblib.load("churn_model.joblib")
print(json.dumps({k: v for k, v in loaded.items() if k != "model"}, indent=1))
print("scores identical after reload:", np.array_equal(loaded["model"].predict_proba(X_te), final.predict_proba(X_te)))
'''

API = '''
from typing import Literal
from fastapi import FastAPI
from pydantic import BaseModel, Field

class Customer(BaseModel):
    """One customer, exactly as the CRM sends it. Ranges reject impossible values at the door."""
    plan: Literal["basic", "standard", "premium"]
    monthly_fee: float = Field(gt=0, lt=200)
    contract: Literal["monthly", "annual"]
    tenure_months: int = Field(ge=0, le=600)
    logins_30d: int = Field(ge=0, le=1000)
    login_trend: float | None = Field(default=None, ge=-1, le=1)     # missing is allowed: the pipeline imputes it
    tickets_90d: int = Field(ge=0, le=100)
    fee_rise: Literal[0, 1]
    payment: Literal["card", "direct_debit", "paypal"]
    age: int = Field(ge=16, le=110)

model_bundle = joblib.load("churn_model.joblib")                 # loaded once, at start-up, not per request
app = FastAPI(title="churn-scorer", version=model_bundle["version"])

@app.get("/health")
def health():
    return {"status": "ok", "model_version": model_bundle["version"]}

@app.post("/predict")
def predict(customers: list[Customer]):
    X = pd.DataFrame([c.model_dump() for c in customers], columns=model_bundle["features"])
    X["login_trend"] = X["login_trend"].astype(float)              # None -> NaN, as in training
    p = model_bundle["model"].predict_proba(X)[:, 1]
    t = model_bundle["threshold"]
    return {"model_version": model_bundle["version"], "threshold": t,
            "predictions": [{"churn_probability": round(float(x), 4), "contact": bool(x >= t)} for x in p]}
print("routes:", [r.path for r in app.routes if r.path in ("/health", "/predict")])
'''

TESTS = '''
from fastapi.testclient import TestClient
client = TestClient(app)

print("GET /health ->", client.get("/health").json())

two = X_te.head(2).replace({np.nan: None}).to_dict(orient="records")
r = client.post("/predict", json=two)
print("POST /predict ->", r.status_code, r.json())

# the service must give exactly what the notebook gives: no training/serving skew
offline = final.predict_proba(X_te.head(200))[:, 1].round(4)
online = [p["churn_probability"] for p in client.post("/predict", json=X_te.head(200).replace({np.nan: None}).to_dict(orient="records")).json()["predictions"]]
print("200 customers, service == notebook:", np.array_equal(offline, np.array(online)))

bad = dict(two[0], plan="gold", age=7)
r = client.post("/predict", json=[bad])
print("bad input ->", r.status_code, [(e["loc"][-1], e["msg"]) for e in r.json()["detail"]])
'''

b_train = C.code("Candidates, with the feature engineering inside the pipeline (executed)", TRAIN)
b_track = C.code("Track every candidate in MLflow (executed)", TRACK)
b_reg = C.code("Fit the winner, register it, and load it back by name (executed)", REGISTER)
b_bundle = C.code("A self-describing model file (executed)", BUNDLE)
b_api = C.code("serve.py: a FastAPI service with input validation (executed)", API)
b_tests = C.code("Test the service in-process, before any container (executed)", TESTS)

PINS = '''
import importlib.metadata as md
for pkg in ("scikit-learn", "pandas", "numpy", "joblib", "fastapi", "pydantic", "uvicorn"):
    try:
        print(f"{pkg}=={md.version(pkg)}")
    except md.PackageNotFoundError:
        print(f"# {pkg}: not installed here")
'''
b_pins = C.code("requirements.txt: pin what the model was trained with (executed)", PINS, keep=False)

DOCKER = {"t": "code", "lang": "dockerfile", "title": "Dockerfile (shown, not run on this page)", "code": """FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY serve.py churn_model.joblib ./
RUN useradd --create-home app
USER app
EXPOSE 8000
HEALTHCHECK CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')"
CMD ["uvicorn", "serve:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2"]"""}

SHELL = {"t": "code", "lang": "bash", "title": "Build, run and call it (shown, not run on this page)", "code": """docker build -t churn-scorer:1.0.0 .
docker run --rm -p 8000:8000 churn-scorer:1.0.0
curl -s localhost:8000/health
curl -s -X POST localhost:8000/predict -H 'content-type: application/json' \\
     -d '[{"plan":"basic","monthly_fee":9.5,"contract":"monthly","tenure_months":4,"logins_30d":6,
           "login_trend":-0.4,"tickets_90d":2,"fee_rise":1,"payment":"card","age":31}]'"""}

DRIFT = '''
def psi(ref, new, bins=10):
    """Population stability index: how far a feature's distribution has moved from the reference."""
    ref, new = np.asarray(ref, float), np.asarray(new, float)
    ref, new = ref[~np.isnan(ref)], new[~np.isnan(new)]
    if len(np.unique(ref)) <= 10:                               # discrete: compare category shares
        cats = np.union1d(np.unique(ref), np.unique(new))
        r = np.array([(ref == c).mean() for c in cats]); n = np.array([(new == c).mean() for c in cats])
    else:                                                       # continuous: deciles of the reference
        edges = np.unique(np.quantile(ref, np.linspace(0, 1, bins + 1)))
        edges[0], edges[-1] = -np.inf, np.inf
        r = np.histogram(ref, edges)[0] / len(ref); n = np.histogram(new, edges)[0] / len(new)
    r, n = np.clip(r, 1e-4, None), np.clip(n, 1e-4, None)
    return float(np.sum((n - r) * np.log(n / r)))

# Eight weeks of production traffic. From week 3 a price rise reaches more customers each week,
# and those customers log in less: the mix of customers shifts, but how churn works does not.
pool = make_churn(n=40000, seed=99)
rng = np.random.default_rng(5)
ref_scores = final.predict_proba(X_tr)[:, 1]
weeks = []
for w in range(1, 9):
    g = max(0, w - 2) * 0.45
    weight = np.exp(g * pool.fee_rise - 0.08 * g * (pool.logins_30d - 13))
    batch = pool.loc[rng.choice(len(pool), 900, replace=False, p=weight / weight.sum())]
    s = final.predict_proba(batch[FEATURES])[:, 1]
    weeks.append({"week": w, "psi_fee_rise": psi(X_tr.fee_rise, batch.fee_rise), "psi_logins": psi(X_tr.logins_30d, batch.logins_30d),
                  "psi_age": psi(X_tr.age, batch.age), "psi_score": psi(ref_scores, s),
                  "flagged": (s >= 0.32).mean(), "churn": batch.churned.mean(), "auc": roc_auc_score(batch.churned, s)})
mon = pd.DataFrame(weeks).set_index("week")
print(mon.round(3).to_string())
'''
b_drift = C.code("A weekly monitoring report on simulated production traffic (executed)", DRIFT)
mon = C.json('print(mon.reset_index().to_json(orient="records"))')

wk = [m["week"] for m in mon]
ser = [S([[m["week"], m["psi_score"]] for m in mon], "accent", label="model score"),
       S([[m["week"], m["psi_fee_rise"]] for m in mon], "warn", label="fee_rise"),
       S([[m["week"], m["psi_logins"]] for m in mon], "violet", label="logins_30d"),
       S([[m["week"], m["psi_age"]] for m in mon], "muted", label="age (unaffected)")]
hl = [{"y": 0.1, "tone": "muted", "label": "0.1 watch"}, {"y": 0.25, "tone": "crit", "label": "0.25 act"}]
ymax = max(max(m["psi_score"], m["psi_fee_rise"], m["psi_logins"]) for m in mon) * 1.6
def fr(w, note):
    m = mon[w - 1]
    return {"label": f"week {w}", "series": ser, "hlines": hl, "vlines": [{"x": w, "tone": "accent"}],
            "vars": f"PSI: score {m['psi_score']:.3f}  fee_rise {m['psi_fee_rise']:.3f}  logins {m['psi_logins']:.3f}  age {m['psi_age']:.3f} · AUC {m['auc']:.3f}",
            "note": note.format(**m)}
first_watch = next(m["week"] for m in mon if m["psi_fee_rise"] > 0.1 and m["psi_logins"] > 0.1)
first_act = next(m["week"] for m in mon if m["psi_fee_rise"] > 0.25)
frames = [fr(2, "**Weeks 1–2: traffic looks like the training data.** Every PSI is below 0.1, the model flags {flagged:.1%} of customers and {churn:.1%} actually churn. Nothing to do."),
          fr(first_watch, "**Week {week}: the price rise starts to show.** `fee_rise` (PSI {psi_fee_rise:.3f}) and `logins_30d` ({psi_logins:.3f}) have passed the 0.1 'watch' line; the model's score has moved less ({psi_score:.3f}), because each input is only part of the score. The `age` line stays flat: a check that the monitor is not just noisy."),
          fr(first_act, "**Week {week}: `fee_rise` passes 0.25, the 'act' line**, and the score reaches the watch line ({psi_score:.3f}). But the AUC on this week's (eventually known) labels is {auc:.3f}: the model still ranks customers well, and it flags more of them ({flagged:.1%}) because more of them really churn ({churn:.1%})."),
          fr(8, "**Week 8: large drift, working model.** This is covariate shift — the mix of customers changed, not the relationship between features and churn — so the right response is to tell the retention team the contact list will be longer and check the budget, not to retrain in a panic. Drift is a reason to look, not proof of failure.")]
trace = PLOT("Weekly drift report: population stability index by week",
             "Eight simulated weeks of 900 customers each. Lines: PSI of the model's score and of three inputs against the training data; horizontal lines are common rules of thumb.",
             frames, xlim=[0.6, 8.4], ylim=[0, ymax], xlabel="week in production", ylabel="PSI vs training data", hint="Four steps")

EXSOL = '''
import numpy as np, pandas as pd

def psi(ref, new, bins=10):
    ref, new = np.asarray(ref, float), np.asarray(new, float)
    ref, new = ref[~np.isnan(ref)], new[~np.isnan(new)]
    if len(np.unique(ref)) <= 10:
        cats = np.union1d(np.unique(ref), np.unique(new))
        r = np.array([(ref == c).mean() for c in cats]); n = np.array([(new == c).mean() for c in cats])
    else:
        edges = np.unique(np.quantile(ref, np.linspace(0, 1, bins + 1)))
        edges[0], edges[-1] = -np.inf, np.inf
        r = np.histogram(ref, edges)[0] / len(ref); n = np.histogram(new, edges)[0] / len(new)
    r, n = np.clip(r, 1e-4, None), np.clip(n, 1e-4, None)
    return float(np.sum((n - r) * np.log(n / r)))

def drift_report(reference: pd.DataFrame, batch: pd.DataFrame, watch=0.1, act=0.25) -> pd.DataFrame:
    rows = []
    for col in reference.columns:
        if col not in batch:
            rows.append((col, np.nan, 0.0, "MISSING COLUMN")); continue
        ref, new = reference[col], batch[col]
        null_jump = new.isna().mean() - ref.isna().mean()
        if ref.dtype == object or str(ref.dtype) in ("category", "str", "string"):
            unseen = set(new.dropna()) - set(ref.dropna())
            codes = {c: i for i, c in enumerate(sorted(set(ref.dropna()) | set(new.dropna())))}
            value = psi(ref.map(codes), new.map(codes))
            if unseen:
                rows.append((col, value, null_jump, f"UNSEEN {sorted(unseen)}")); continue
        else:
            value = psi(ref, new)
        status = "act" if value > act or null_jump > 0.1 else "watch" if value > watch or null_jump > 0.05 else "ok"
        rows.append((col, value, null_jump, status))
    return pd.DataFrame(rows, columns=["feature", "psi", "null_increase", "status"]).set_index("feature").round(3)

ref = make_churn().drop(columns=["customer_id", "cancel_reason", "churned"])
same = make_churn(n=2000, seed=12).drop(columns=["customer_id", "cancel_reason", "churned"])
broken = same.copy()
broken["monthly_fee"] = broken.monthly_fee * 100                     # an upstream change: pence, not pounds
broken.loc[broken.sample(frac=0.3, random_state=0).index, "logins_30d"] = np.nan   # a logging outage
broken.loc[broken.index[:50], "plan"] = "student"                    # a new plan nobody told the model about
broken = broken.drop(columns=["payment"])                            # a column dropped by a schema change

print("fresh data from the same process:")
print(drift_report(ref, same).to_string())
print()
r = drift_report(ref, broken)
print(r[r.status != "ok"].to_string())

assert (drift_report(ref, same).status == "ok").all()
assert set(r[r.status != "ok"].index) == {"monthly_fee", "logins_30d", "plan", "payment"}
print("tests pass")
'''

blocks = [
    H2("01", "brief", "The brief"),
    P("**The churn model from Lesson 12.2 has to leave the notebook.** The retention team's CRM will call it for each customer every night, and the data team must be able to say, months from now, which model is running, how it was trained and whether it still works. This project turns the model into a tracked, versioned, validated, containerised service — and then watches it in (simulated) production."),
    DIAGRAM("flow", "From experiment to monitored service",
            "Each box is a section of this lesson. The loop back from monitoring to training only closes when the evidence says retraining will help.",
            nodes=[N("data", "Training data", "hashed, versioned"), N("exp", "Experiments", "MLflow runs"),
                   N("reg", "Registry", "named version"), N("pkg", "Package", "model + metadata"),
                   N("api", "Service", "FastAPI + validation"), N("ctr", "Container", "Docker image"),
                   N("mon", "Monitoring", "drift + outcomes", "warn")],
            edges=[["data", "exp"], ["exp", "reg"], ["reg", "pkg"], ["pkg", "api"], ["api", "ctr"], ["ctr", "mon"], ["mon", "data", "retrain on evidence", "dashed"]], cols=4),
    DATA_BLOCK("make_churn", what="the churn data"),
    H2("02", "experiments", "Experiments you can find again"),
    b_train,
    P("**The engineered feature lives inside the pipeline**, as a `FunctionTransformer`. If it were computed in the notebook before `fit`, the service would have to repeat that code exactly, and a silent difference between the two is the classic training/serving skew. With it inside, the service sends raw CRM fields and the pipeline does the rest."),
    b_track,
    P("**Each candidate is a tracked run**: parameters, cross-validated AUC and its spread, and a tag saying which data it saw. A notebook's printout disappears; a tracking server lets anyone compare runs months later. Here the logistic model with the interaction wins, as it did in 12.2."),
    b_reg,
    P("**MLflow stores scikit-learn models with `skops`, which refuses to load anything not on an allow-list.** It asks about two types here: our own `add_interaction` function (in a real project it would live in a module such as `features.py`, and be named `features.add_interaction`) and `numpy.dtype`, which `SimpleImputer` keeps. Both are ours or harmless, so we trust exactly those. A model file that asked about `os.system` would be refused — the safety a plain pickle does not give."),
    P("**The registry gives the model a name and a version number**, so deployment refers to `churn-scorer` version 1 rather than to a file someone emailed. Loading it back by name and checking the scores are identical is the smallest possible test that the stored artefact is the model you evaluated."),
    H2("03", "package", "A model file that describes itself"),
    b_bundle,
    P("**A pickle alone is not enough.** The bundle records the threshold (a business decision that belongs with the model), the expected input fields, the scikit-learn version it was pickled with — loading under a different version can fail or, worse, silently change behaviour — and a hash of the training data, so 'which data was this trained on?' has an exact answer."),
    CALLOUT("trap", "Pickle files run code when loaded",
            "`joblib.load` and `pickle.load` can execute arbitrary code embedded in the file. Load only model files you produced or that come from a trusted registry, never from an upload or an email. For sharing scikit-learn models more safely, look at formats designed for it, such as `skops`, or ONNX for serving."),
    H2("04", "serve", "A service, tested before it is deployed"),
    b_api,
    P("**Validation happens before the model sees anything.** The schema rejects a plan the model never saw, a negative fee or an age of 7 with a clear error, instead of returning a confident probability for nonsense. `login_trend` may be missing because the pipeline was trained to impute it; every other field is required. The model is loaded once at start-up, not on every request."),
    b_tests,
    P("**Three tests matter most**: the health check answers; the service's predictions equal the notebook's for the same customers (here, all 200 to four decimal places); and invalid input is refused with a 422 and a message naming the bad fields. `TestClient` runs the app in-process, so these tests run in seconds in CI, long before any container exists."),
    H2("05", "ship", "Container and deployment"),
    b_pins,
    DOCKER,
    SHELL,
    P("**The image pins the library versions the model was trained with**, copies only what the service needs, runs as a non-root user and declares a health check that an orchestrator can use to restart a broken container. The same image runs on a laptop, in CI and in production — which is the whole point."),
    TABLE(["Pattern", "When", "This project"],
          [["Batch scoring", "Decisions made on a schedule; scores can be hours old", "Nightly contact list: a scheduled job could call the model directly, no API needed"],
           ["Real-time API", "A decision during a user interaction; latency matters", "The CRM shows a churn risk when an agent opens a customer"],
           ["Streaming", "Events arrive continuously and must be scored as they come", "Not needed here; fraud scoring (12.5) is the classic case"]],
          caption="Choose the serving pattern from when the decision is made. Many teams build an API when a nightly batch job would be simpler and cheaper."),
    H2("06", "monitor", "Watching it afterwards"),
    b_drift,
    trace,
    P("**Drift monitoring compares what the model sees now with what it was trained on.** PSI is a common, simple measure; 0.1 and 0.25 are conventions, not laws. The simulation shows the essential lesson: by week 8 `fee_rise` has a PSI of 1.59 and the score itself passed 0.25 in week 7, yet the AUC on each week's labels stayed between 0.72 and 0.79, around the cross-validated 0.749, because the *customers* changed, not the *relationship*. Retraining would not have helped. What changed is the business consequence — many more contacts — which is what the report should say."),
    CALLOUT("insight", "What to monitor, in order of how quickly it tells you something",
            "**Service health** (errors, latency) — immediately. **Input validity** (nulls, unseen categories, schema changes) — immediately. **Input and score drift** — daily, without labels. **Business outcomes and model performance** — only when labels mature: for churn, 60 days after scoring. Because the most reliable signal is the slowest, the fast ones are early warnings to investigate, not triggers to retrain automatically."),
    EX("Write the drift report that catches broken pipelines", "advanced", 30,
       ["Real incidents are more often broken data than gradual drift. Write `drift_report(reference, batch)` that returns, for every training column: its PSI, the increase in missing values, and a status of ok / watch / act — plus explicit flags for a missing column and for categories the model never saw. Test it on fresh data from the same process (everything ok) and on a batch with four planted faults."],
       ["Handle numeric and categorical columns", "Flag a column that disappeared and categories unseen in training",
        "Treat a jump in missing values as drift even if the PSI of the remaining values is small",
        "Assert that clean data is all ok and that exactly the four faulty columns are flagged"],
       "For categoricals, map each category to an integer code shared by both frames and reuse `psi`; compare the sets of categories directly for 'unseen'.",
       C.solution("drift_report.py", EXSOL, [
           P("**Each planted fault is one that happens in real systems**: a unit change upstream (pence instead of pounds), a logging outage that leaves values missing, a new product category, and a dropped column. The fee fault gives a huge PSI; the outage is caught by the missing-value check rather than by PSI; the new plan and the dropped column are caught by explicit checks."),
           P("**The clean batch passing is just as important**: a monitor that cries wolf on fresh data from the same process will be muted within a week."),
       ])),
    CALLOUT("scenario", "What a reviewer looks for in a deployment project",
            "**Reproducibility**: tracked runs, a registered version, the training-data hash and pinned libraries. **No training/serving skew**: feature code inside the pipeline and a test that the service matches the notebook. **Validation at the boundary.** **A container that runs the same everywhere.** **Monitoring with a plan**: what each alert means, who is told, and what evidence would justify retraining — rather than a dashboard nobody reads."),
]

L = lesson(
    "12.6",
    lede="**The churn model leaves the notebook.** It is tracked in MLflow, registered under a version, saved with the metadata needed to trust it later, served by a FastAPI app that validates every request, tested in-process, packaged in a Docker image — and then monitored through eight weeks of simulated production traffic in which the inputs drift sharply and the model, correctly, keeps working.",
    objectives=[
        "Track experiments and register a model version so that any deployed model can be traced to its run and data",
        "Package a model with the metadata needed to load and use it safely",
        "Serve a scikit-learn pipeline behind a FastAPI endpoint with input validation, and test it in-process",
        "Write a Dockerfile and choose between batch, real-time and streaming serving",
        "Monitor drift and outcomes, and distinguish covariate shift from a failing model",
    ],
    prerequisites=["10.1", "10.2", "10.4", "11.1", "12.2"],
    blocks=blocks,
    takeaways=[
        "**Put feature engineering inside the pipeline**, so training and serving cannot disagree.",
        "**Track every run and register the chosen model**: deployment refers to a name and a version.",
        "**Save the threshold, input fields, library version and data hash with the model.**",
        "**Never load a pickle you did not produce or cannot trust.**",
        "**Validate inputs at the service boundary**, and test that the service matches the notebook.",
        "**Containers make the environment part of the release**; pin the training versions.",
        "**Choose batch, API or streaming from when the decision is made.**",
        "**Drift is a reason to look, not proof of failure**: covariate shift can leave the model working.",
        "**Monitor fast signals as warnings and slow outcomes as the verdict**; retrain on evidence.",
    ],
    quiz=[
        Q("Why is the interaction feature built inside the pipeline with a FunctionTransformer?",
          ["It makes the logistic regression train noticeably faster", "So the service applies exactly the same code as training",
           "MLflow cannot log a model whose features were made outside", "A FunctionTransformer automatically selects the best features"], 1,
          "If the notebook computed the feature and the service recomputed it separately, any difference would silently change predictions. Inside the pipeline, one piece of code serves both."),
        Q("A request arrives with `plan: \"gold\"` and `age: 7`. What should the service do?",
          ["Return a probability, as the encoder ignores unknown plans", "Reject it with a 422 error naming the invalid fields",
           "Replace both fields with training medians and then predict", "Log a warning and return the base churn rate of 22%"], 1,
          "Values outside what the model was trained on should be refused at the boundary with a clear error. Silently scoring nonsense produces confident, meaningless outputs."),
        Q("PSI on the model's score passed 0.25, but weekly AUC stayed near its training value. What is the best reading?",
          ["The model has failed and must now be retrained at once", "The customer mix shifted; the relationship still holds",
           "PSI must be broken whenever the AUC remains about the same", "The labels used to compute the AUC must have been leaked"], 1,
          "Covariate shift changes which customers arrive, not how features relate to churn. The model still ranks well; the business impact (more contacts) is what needs attention."),
        Q("Which monitoring signal is the most reliable but the slowest for a 60-day churn model?",
          ["Request latency and error rate of the service", "Model performance on labels once they mature",
           "PSI of the input features on each daily batch", "The share of requests failing schema validation"], 1,
          "Whether customers actually churned is known only 60 days after scoring. Faster signals act as early warnings; matured outcomes are the verdict."),
    ],
    interview=[
        IQ("core", "Walk me through deploying a scikit-learn model.",
           "Put all preprocessing and feature engineering in one pipeline and track the experiments; register the chosen model with its metrics and data version. Save it with metadata — threshold, input schema, library versions — and serve it behind an API that validates inputs, loads the model once and returns a versioned response. Test that the service matches offline predictions and rejects bad input, package it in a container with pinned dependencies, and deploy with health checks. Then monitor service health, input validity, drift and, when labels arrive, real performance.",
           "Mentioning training/serving skew and validation at the boundary is what makes the answer senior."),
        IQ("core", "Your drift dashboard turns red. What do you do?",
           "First check whether it is broken data — a schema change, a unit change, missing values, a new category — because that is the most common cause and needs a pipeline fix, not a new model. If the data is genuine, check whether performance actually dropped on whatever labels are available and whether the score distribution moved in a way that matters for the decision. Retrain only if the evidence says the relationship changed, and validate the retrained model against the current one before switching.",
           "Separating broken data from real drift, and drift from degradation, is the point."),
        IQ("advanced", "How would you roll out a new version of the model safely?",
           "Shadow it first: run it on live traffic without acting on its output and compare its scores and decisions with the current model's. Then a canary or an A/B test on a small share of traffic, measuring the business outcome, with automatic rollback if errors or key metrics breach a limit. Every response carries the model version so outcomes can be attributed later.",
           "Shadow mode, canary with rollback, and versioned responses are the three terms to use."),
    ],
)

emit(L, "courses/ml/lessons/12_projects/12.6.js", "Project: From Notebook to Service, and Watching It Afterwards")
