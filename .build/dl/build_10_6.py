"""Lesson 10.6 — Project: From Notebook to Service."""
from mk import (CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson)

C = Cells()
TRAIN = C.code("train.py: a tracked training run (executed)", '''
import hashlib, logging, os, time
from pathlib import Path
os.environ["GIT_PYTHON_REFRESH"] = "quiet"; logging.disable(logging.WARNING)
import mlflow, numpy as np, torch, torch.nn as nn, torch.nn.functional as F
from torchvision import datasets
CLASSES = ["t-shirt", "trouser", "pullover", "dress", "coat", "sandal", "shirt", "sneaker", "bag", "boot"]
tr, te = (datasets.FashionMNIST("data", train=t, download=True) for t in (True, False))
raw = lambda d, a, b: (d.data[a:b, None].float(), d.targets[a:b])
(X, y), (Xv, yv), (Xt, yt) = raw(tr, 0, 15000), raw(tr, 50000, 55000), raw(te, 0, 5000)

class Net(nn.Module):
    """Takes raw pixels from 0 to 255: the scaling is part of the model, so no client can get it wrong."""
    def __init__(self, width):
        super().__init__(); self.register_buffer("mean", torch.tensor(72.9)); self.register_buffer("std", torch.tensor(90.0)); layers, c = [], 1
        for w in (width, 2 * width): layers += [nn.Conv2d(c, w, 3, padding=1), nn.BatchNorm2d(w), nn.ReLU(), nn.MaxPool2d(2)]; c = w
        self.body = nn.Sequential(*layers, nn.Flatten(), nn.Dropout(0.3), nn.Linear(c * 49, 10))
    def forward(self, x): return self.body((x - self.mean) / self.std)
@torch.no_grad()
def evaluate(m, x, t):
    m.eval(); z = torch.cat([m(b) for b in x.split(1000)]); return {"accuracy": (z.argmax(1) == t).float().mean().item(), "log_loss": F.cross_entropy(z, t).item()}

Path("shop.db").unlink(missing_ok=True); mlflow.set_tracking_uri("sqlite:///shop.db")
mlflow.create_experiment("clothes", artifact_location=Path("shop_artifacts").resolve().as_uri()); mlflow.set_experiment("clothes")
best = None
for cfg in (dict(width=8, lr=3e-3), dict(width=24, lr=3e-3), dict(width=24, lr=3e-2)):
    with mlflow.start_run(run_name=f"width {cfg['width']}, lr {cfg['lr']}") as run:
        mlflow.log_params({**cfg, "epochs": 5, "seed": 0, "data_sha": hashlib.sha256(X.numpy().tobytes()).hexdigest()[:12], "torch": torch.__version__.split("+")[0]})
        torch.manual_seed(0); m = Net(cfg["width"]); opt = torch.optim.AdamW(m.parameters(), lr=cfg["lr"])
        for epoch in range(5):
            m.train()
            for b in torch.randperm(len(X)).split(64): opt.zero_grad(); F.cross_entropy(m(X[b]), y[b]).backward(); opt.step()
            s = evaluate(m, Xv, yv); mlflow.log_metrics({f"val_{k}": v for k, v in s.items()}, step=epoch)
        if best is None or s["log_loss"] < best[0]: best = (s["log_loss"], run.info.run_id, m, cfg)
for _, r in mlflow.search_runs(experiment_names=["clothes"], order_by=["metrics.val_log_loss"]).iterrows():
    print(f"{r['tags.mlflow.runName']:20s} validation log loss {r['metrics.val_log_loss']:.3f}, accuracy {r['metrics.val_accuracy']:.1%}")
model = best[2].eval(); print("chosen:", best[3])
''')
EXPORT = C.code("export.py: to ONNX, with a release gate (executed)", '''
import onnxruntime as ort
torch.onnx.export(model, (Xt[:2],), "clothes.onnx", input_names=["pixels"], output_names=["logits"],
                  dynamic_shapes=({0: torch.export.Dim("batch")},), dynamo=True, external_data=False, verbose=False)
options = ort.SessionOptions(); options.intra_op_num_threads = 1
session = ort.InferenceSession("clothes.onnx", options, providers=["CPUExecutionProvider"])
with torch.no_grad(): ref = model(Xt[:500]).numpy()
out = session.run(None, {"pixels": Xt[:500].numpy()})[0]; test = evaluate(model, Xt, yt)
print(f"file {os.path.getsize('clothes.onnx') / 1e3:.0f} kB; largest logit difference {np.abs(ref - out).max():.1e}; same class on {(ref.argmax(1) == out.argmax(1)).mean():.1%}")
print(f"test accuracy {test['accuracy']:.1%}")
assert np.abs(ref - out).max() < 1e-3 and test["accuracy"] > 0.85      # stop the release here, not after a complaint
''')
SERVE = C.code("serve.py: the API (executed through FastAPI's test client)", '''
from typing import Annotated
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field
Row = Annotated[list[Annotated[int, Field(ge=0, le=255)]], Field(min_length=28, max_length=28)]
class Image(BaseModel): pixels: Annotated[list[Row], Field(min_length=28, max_length=28)]
class Answer(BaseModel): label: str | None; confidence: float; version: str
app = FastAPI(title="clothes"); VERSION = "1.0.0"

@app.get("/health")
def health(): return {"status": "ok", "version": VERSION}
@app.post("/predict")
def predict(image: Image) -> Answer:                             # a plain def: FastAPI runs it in a worker thread
    z = session.run(None, {"pixels": np.asarray(image.pixels, np.float32)[None, None]})[0][0]
    p = np.exp(z - z.max()); p /= p.sum(); i = int(p.argmax())
    return Answer(label=CLASSES[i] if p[i] >= 0.6 else None, confidence=round(float(p[i]), 4), version=VERSION)      # None: ask a person

client = TestClient(app); body = {"pixels": Xt[0, 0].int().tolist()}
print(client.get("/health").json()); print(client.post("/predict", json=body).json(), " truth:", CLASSES[yt[0]])
for name, wrong in (("27 rows", {"pixels": body["pixels"][:27]}), ("a pixel of 300", {"pixels": [[300] + body["pixels"][0][1:]] + body["pixels"][1:]}), ("no pixels", {})):
    r = client.post("/predict", json=wrong); print(f"{name:14s} -> {r.status_code} {r.json()['detail'][0]['msg']}")
''')
LAT = C.code("Latency: report the slow requests, not the mean (executed; your times will differ)", '''
def times(f, n=300):
    for _ in range(20): f()                                      # warm up
    t = []
    for _ in range(n): s = time.perf_counter(); f(); t.append((time.perf_counter() - s) * 1000)
    return np.quantile(t, [0.5, 0.95, 0.99])
one = Xt[:1]; threads = torch.get_num_threads(); torch.set_num_threads(1)
def eager():
    with torch.inference_mode(): model(one)
print("milliseconds            p50    p95    p99")
for name, f in (("PyTorch", eager), ("ONNX Runtime", lambda: session.run(None, {"pixels": one.numpy()})), ("whole request", lambda: client.post("/predict", json=body))):
    print(f"{name:20s} " + " ".join(f"{v:6.2f}" for v in times(f)))
for n in (1, 8, 64):
    q = times(lambda: session.run(None, {"pixels": Xt[:n].numpy()}), 60)[0]; print(f"batch {n:2d}: {q:6.2f} ms, {n / q * 1000:7,.0f} images per second")
torch.set_num_threads(threads)
''')
DRIFT = C.code("monitor.py: has the input changed? (executed)", '''
def psi(ref, new, bins=10):
    """Population stability index: 0 means the same distribution."""
    e = np.quantile(ref, np.linspace(0, 1, bins + 1)[1:-1]); share = lambda v: np.bincount(np.searchsorted(e, v), minlength=bins) / len(v) + 1e-4
    a, b = share(ref), share(new); return float(((b - a) * np.log(b / a)).sum())
def signals(x):
    z = session.run(None, {"pixels": x.numpy()})[0]; p = np.exp(z - z.max(1, keepdims=True)); p /= p.sum(1, keepdims=True)
    return x.mean((1, 2, 3)).numpy(), p.max(1), p.argmax(1)
bright, conf, _ = signals(Xv); a, ya = Xt[:1500], yt[:1500]; shoes = torch.isin(yt, torch.tensor([5, 7, 9]))
noise = torch.randn(a.shape, generator=torch.Generator().manual_seed(0)) * 40
weeks = {"normal week": (a, ya), "dim light": (a * 0.5, ya), "noisy camera": ((a + noise).clamp(0, 255), ya), "camera upside down": (a.flip(2), ya), "only shoes arrive": (Xt[shoes], yt[shoes])}
print("                     PSI brightness   PSI confidence   accuracy (needs labels)")
for name, (x, t) in weeks.items():
    b, c, p = signals(x); print(f"{name:20s} {psi(bright, b):14.2f} {psi(conf, c):16.2f} {(p == t.numpy()).mean():14.1%}")
''')
SOL = C.solution("solution.py", '''
def gate(candidate, current, x, t, max_drop=0.02):
    """Promote only if the candidate is better overall and no class gets clearly worse."""
    t = t.numpy()
    with torch.no_grad(): new, old = (m.eval()(x).argmax(1).numpy() for m in (candidate, current))
    recall = lambda p: np.array([(p[t == c] == c).mean() for c in range(10)]); d = recall(new) - recall(old); worst = int(d.argmin())
    ok = (new == t).mean() > (old == t).mean() and d.min() >= -max_drop
    return ("promote" if ok else "keep the current model"), f"accuracy {(old == t).mean():.1%} -> {(new == t).mean():.1%}, largest drop: {CLASSES[worst]} {d.min() * 100:+.1f} points"
torch.manual_seed(1); cand = Net(24); opt = torch.optim.AdamW(cand.parameters(), lr=1e-3)
for epoch in range(8):
    cand.train()
    for b in torch.randperm(len(X)).split(64): opt.zero_grad(); F.cross_entropy(cand(X[b]), y[b]).backward(); opt.step()
print(*gate(cand, model, Xv, yv), sep=" - ")
''', ["Use the validation split for the gate. If every candidate is judged on the test set, it slowly becomes a validation set.",
      "With about 500 images per class, a change of two points in one class can be chance. Widen the limit, or collect more labels for small classes."])
C.run()
DOCKER = {"t": "code", "lang": "dockerfile", "title": "Dockerfile (not built on this page: there was no Docker here)", "code": """FROM python:3.13-slim
WORKDIR /app
# only what serving needs: no torch, no mlflow
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY serve.py clothes.onnx ./
RUN useradd --create-home app
USER app
EXPOSE 8000
HEALTHCHECK CMD python -c "import urllib.request as u; u.urlopen('http://localhost:8000/health')"
CMD ["uvicorn", "serve:app", "--host", "0.0.0.0", "--port", "8000"]"""}
trace = GRID("PSI by hand, with three bins", "How the drift score compares this week's images with the validation images. Shares of images per brightness bin; the numbers are made up for the example.", [
    {"label": "reference", "colLabels": ["dark", "medium", "bright"], "rowLabels": ["reference"], "cells": [[0.33, 0.34, 0.33]], "note": "**Cut the reference data into bins of equal size.** Each holds about a third of the validation images."},
    {"label": "this week", "colLabels": ["dark", "medium", "bright"], "rowLabels": ["reference", "this week"], "cells": [[0.33, 0.34, 0.33], [0.60, 0.30, 0.10]], "note": "**Put this week's images in the same bins.** Many more are dark."},
    {"label": "per bin", "colLabels": ["dark", "medium", "bright"], "rowLabels": ["reference", "this week", "(b-a)·ln(b/a)"], "cells": [[0.33, 0.34, 0.33], [0.60, 0.30, 0.10], [0.161, 0.005, 0.275]], "note": "**For each bin: difference times log ratio.** Every term is positive or zero, whichever way the share moved."},
    {"label": "sum", "colLabels": ["dark", "medium", "bright"], "rowLabels": ["reference", "this week", "(b-a)·ln(b/a)"], "cells": [[0.33, 0.34, 0.33], [0.60, 0.30, 0.10], [0.161, 0.005, 0.275]], "vars": "PSI = 0.161 + 0.005 + 0.275 = 0.44", "note": "**Add them up: 0.44.** A common rule of thumb reads values under 0.1 as stable and over 0.25 as a clear shift. Check it against your own normal weeks."}], hint="Four steps")
blocks = [
    H2("01", "brief", "The brief"),
    P("An online shop wants each uploaded product photo sorted into one of ten clothing types. A wrong label costs a little. A service that is slow, down, or quietly wrong for a month costs a lot. This project builds the whole path: tracked training, export, an API, latency tests and monitoring."),
    DIAGRAM("flow", "What you will build", "Each arrow is a file or a check, so each part can be tested alone.", cols=3,
            nodes=[N("t", "train.py", "MLflow run", "violet"), N("e", "export.py", "ONNX + parity check", "accent"), N("g", "release gate", "better, and no class worse", "warn"), N("s", "serve.py", "FastAPI in a container", "good"), N("m", "monitor.py", "input and confidence drift", "teal"), N("l", "labels", "a sample checked by people", None)],
            edges=[["t", "e"], ["e", "g"], ["g", "s"], ["s", "m"], ["m", "l"], ["l", "t", "retrain"]]),
    H2("02", "train", "Track every run"),
    P("Six months from now somebody will ask which data and settings produced the live model. MLflow stores parameters, metrics and a fingerprint of the data for every run:"),
    TRAIN,
    P("Two design choices matter more than the network. The **scaling is inside the model**, so it cannot differ between training and serving. And the winner is picked by validation **log loss**, because the service will use the confidence and not only the label."),
    H2("03", "export", "Export and check parity"),
    EXPORT,
    P("ONNX is a file format that many runtimes can execute. The server then does not need PyTorch at all, and the container stays small. Always compare the exported model with the original on real inputs, and let the release fail if they differ."),
    H2("04", "serve", "Serve it"),
    SERVE,
    P("Bad requests are turned away with a 422 and a message that says what is wrong, before they reach the model. Below 60 % confidence the API returns no label, and the product goes to a person."),
    DOCKER,
    H2("05", "latency", "Measure latency"),
    LAT,
    P("The model takes a fraction of a millisecond. The whole request takes far longer, because it parses 784 numbers of JSON and validates every one. So a faster model would change almost nothing here: accepting a PNG file would. The test client runs in the same process, so these numbers contain no network time."),
    CALLOUT("trap", "Batching is not free speed", "On one CPU thread, sending 64 images at a time raised throughput by less than a third. On a GPU the gain is usually much larger. But the first request in a batch waits for the last one, so batching always costs latency. Measure both."),
    H2("06", "monitor", "Monitor without labels"),
    P("In production the true labels arrive late or never. The inputs and the model's confidence are available at once, so watch those:"),
    trace, DRIFT,
    {"t": "ul", "items": [
        "**Dim light** moves the brightness score most, yet accuracy falls by only about seven points.",
        "**Upside down** leaves brightness untouched, while accuracy collapses to 25 %. Only the confidence score sees it.",
        "**Only shoes** raises both scores although accuracy goes *up*. The mix changed, not the quality."]},
    P("So drift is a reason to look, not proof that the model is worse. Watch several signals, and label a small random sample each week to learn the real accuracy."),
    CALLOUT("insight", "What is production-ready here and what is not", "The validation, the parity check, the release gate and the fallback to a person are real practice. A real service also needs authentication, rate limits, request logging without personal data, load tests over a network, a staged rollout, and a way to return to the previous version in one step."),
    EX("A gate that reads every class", "advanced", 35, ["Write a function that compares a candidate with the current model. Promote it only if overall accuracy improves *and* no class loses more than two points of recall. Test it on a newly trained candidate."],
       ["Uses the validation split", "Reports the class with the largest drop", "Refuses a model with the same accuracy"], "Recall per class is the mean of `prediction == class` over the images of that class.", SOL),
    CALLOUT("scenario", "A month of wrong labels", "The warehouse turns its camera by 180 degrees. Requests still succeed, latency is normal, every dashboard is green, and three out of four labels are wrong. Nobody notices until customers complain. A daily score on model confidence would have raised an alarm the next morning. The lasting fix has two parts: that alarm, and a weekly sample of 100 images checked by a person."),
]
L = lesson("10.6",
    lede="**A model is useful only when somebody else can call it.** This project takes an image classifier from a tracked training run to an API with tests, latency numbers and drift alarms. Everything except the container was run to produce this page.",
    objectives=["Track runs with MLflow and choose one by a stated rule", "Export to ONNX and prove the export is equal", "Serve with FastAPI and reject bad input", "Report p50, p95 and p99 latency", "Detect drift without labels and know its limits"],
    prerequisites=["2.12", "9.1"], blocks=blocks,
    takeaways=["Put preprocessing inside the model so training and serving cannot differ.", "Log parameters, metrics and a data fingerprint for every run.", "Compare the exported model with the original before release.", "Validate input at the edge and return a useful error.", "Measure the whole request: here the model was a tiny part of it.", "Drift scores say that something changed, not that accuracy fell.", "A release gate should look at every class, not only the average."],
    quiz=[Q("Your model runs in 0.3 ms and the API answers in 10 ms. What should you speed up first?", ["The model, by quantising it to 8 bits", "Parsing and validating the request", "The final softmax over ten classes", "The number of layers in the network"], 1, "Nearly all the time is outside the model. Profiling the whole request comes before any optimisation of the network."),
          Q("Why is the pixel scaling part of the exported model?", ["It makes the model file much smaller", "Clients cannot apply a different one", "ONNX does not accept integer inputs", "It improves the accuracy on test data"], 1, "Different preprocessing in training and serving is a common silent bug. If the model takes raw pixels, there is only one version of the code."),
          Q("The drift score is high but the weekly labelled sample shows normal accuracy. What now?", ["Retrain at once on the new images", "Find out what changed, and keep watching", "Switch the service off until it is low again", "Delete the drift score, since it is wrong"], 1, "The product mix may have changed while the model still works, as in the shoes example. Investigate first, then decide whether to update the reference data."),
          Q("What does p95 latency tell you?", ["95 % of requests are faster than this", "The average of the slowest 95 requests", "The time when the server is 95 % busy", "The latency with 95 users at a time"], 0, "It is the 95th percentile. Averages hide slow requests, and one user who makes many requests will meet the slow ones often.")],
    interview=[IQ("Junior", "How would you put a trained PyTorch model behind an API?", "Export, load once, validate, health check, container.", "I save the model with its preprocessing, or export it to ONNX and check that the outputs match. A FastAPI app loads it once at start, not on every request. A Pydantic schema validates the input, and there is a health endpoint. I package it in a small container, test it with good and bad requests, and measure latency.", "**Likely follow-up:** *Why a plain `def` endpoint?* Inference blocks. FastAPI runs a plain function in a thread pool, while a blocking call in an `async def` would stop the whole event loop."),
               IQ("Mid", "How do you monitor a model when labels arrive weeks later?", "Service health, input drift, output drift, small labelled sample.", "Three layers. Service health: errors, latency, traffic. Data: drift in a few input statistics and in the model's confidence and predicted classes, compared with a fixed reference. Truth: a small random sample labelled each week. I set alarm limits from normal weeks, because fixed rules like 0.25 fire too often or too late. And I treat drift as a question: in one test of mine, the shift that moved brightness most cost seven points of accuracy, while an upside-down camera left brightness unchanged and destroyed the model.", "**Likely follow-up:** *When do you retrain?* When the labelled sample shows a real drop, or when a lasting input change is known."),
               IQ("Senior", "Design the release process for a model that updates every week.", "Reproducible builds, gates, staged rollout, rollback, ownership.", "Each run is reproducible from a data snapshot, code version and config. A candidate passes automatic gates: parity after export, better overall, no important class or customer group clearly worse, latency in budget. Then it runs in shadow on live traffic, and after that serves a few percent of requests with automatic rollback on errors, latency or confidence shift. The previous model stays loaded, so a rollback takes seconds. I log model version with every prediction so that later labels can be joined to it. The gate thresholds belong to the product owner, since they decide which mistakes are acceptable.", "**Likely follow-up:** *What would you leave out at first?* Automatic retraining. I would keep a person in that step until the gates have proved themselves.")])
emit(L, "courses/dl/lessons/10_projects/10.6.js", "Project: From Notebook to Service")
