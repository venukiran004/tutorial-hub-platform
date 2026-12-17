"""Lesson 9.5 — Serving an NLP Model."""
from mk import CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson

C = Cells()
C.hidden('''
import os; os.environ["HF_HUB_DISABLE_PROGRESS_BARS"] = "1"
import transformers; transformers.logging.set_verbosity_error()
import logging; logging.getLogger("httpx").setLevel(logging.ERROR); logging.disable(logging.WARNING)
''')
PKG = C.code("One folder that holds everything the service needs (executed)", '''
import hashlib, json, pathlib, tempfile, time, numpy as np, torch
from transformers import AutoModelForSequenceClassification, AutoTokenizer
src = "distilbert-base-uncased-finetuned-sst-2-english"; art = pathlib.Path(tempfile.mkdtemp()) / "sentiment-v1"
tok, model = AutoTokenizer.from_pretrained(src), AutoModelForSequenceClassification.from_pretrained(src).eval()
tok.save_pretrained(art); model.save_pretrained(art)
golden = ["I loved it.", "I hated it.", "Not bad at all.", "The battery died after two days."]
@torch.no_grad()
def predict(m, texts): return m(**tok(texts, padding=True, truncation=True, max_length=128, return_tensors="pt")).logits.softmax(-1)[:, 1].numpy()
manifest = {"name": "sentiment", "version": "1.0.0", "max_length": 128, "labels": model.config.id2label, "golden": dict(zip(golden, predict(model, golden).round(4).tolist())),
            "sha256": hashlib.sha256((art / "model.safetensors").read_bytes()).hexdigest()[:16]}
(art / "manifest.json").write_text(json.dumps(manifest, indent=1)); print(sorted(p.name for p in art.iterdir())); print(manifest["golden"])
''')
APP = C.code("service.py: validate, predict, report (executed)", '''
from contextlib import asynccontextmanager
from typing import Annotated
from fastapi import FastAPI, HTTPException, Request
from pydantic import BaseModel, Field, StringConstraints
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=5000)]
class In(BaseModel): texts: Annotated[list[Text], Field(min_length=1, max_length=32)]
class Out(BaseModel): version: str; results: list[dict]
state = {}
@asynccontextmanager
async def life(app):
    m = json.loads((art / "manifest.json").read_text()); state.update(manifest=m, ready=False)
    got = predict(model, list(m["golden"]))                     # refuse to start if the artefact does not behave as it did
    if np.abs(got - np.array(list(m["golden"].values()))).max() > 1e-3: raise RuntimeError("golden examples changed")
    state["ready"] = True; yield; state["ready"] = False
app = FastAPI(lifespan=life)
@app.get("/health")
def health(): return {"alive": True}
@app.get("/ready")
def ready():
    if not state.get("ready"): raise HTTPException(503, "not ready")
    return {"version": state["manifest"]["version"]}
@app.post("/predict", response_model=Out)
def run(body: In):
    n = [len(x) for x in tok(body.texts)["input_ids"]]; p = predict(model, body.texts)
    return {"version": state["manifest"]["version"], "results": [{"label": "POSITIVE" if v > .5 else "NEGATIVE", "score": round(float(max(v, 1 - v)), 4), "truncated": k > 128} for v, k in zip(p, n)]}
''')
CALL = C.code("Call it as a client would (executed)", '''
from fastapi.testclient import TestClient
with TestClient(app) as c:
    print(c.get("/ready").json()); r = c.post("/predict", json={"texts": ["Great phone.", "word " * 400]}); print(r.status_code, r.json()["results"])
    for bad in ({"texts": []}, {"texts": ["   "]}, {"texts": ["x" * 6000]}, {"text": "hello"}): r = c.post("/predict", json=bad); print(r.status_code, r.json()["detail"][0]["type"], "at", r.json()["detail"][0]["loc"][1:])
''')
QUANT = C.code("Smaller and faster with 8-bit weights (executed; your times will differ)", '''
import warnings, onnx, onnxruntime as ort
from datasets import load_dataset
from onnxruntime.quantization import QuantType, quantize_dynamic
from transformers.masking_utils import create_bidirectional_mask
val = load_dataset("stanfordnlp/sst2", split="validation"); texts, y = list(val["sentence"]), np.array(val["label"])
class Plain(torch.nn.Module):
    def __init__(self, m): super().__init__(); self.m = m
    def forward(self, input_ids, attention_mask): return self.m(input_ids=input_ids, attention_mask=attention_mask).logits
m2 = AutoModelForSequenceClassification.from_pretrained(art, attn_implementation="eager").eval(); ex = tok(["a", "a b c"], padding=True, return_tensors="pt")
import contextlib, io
with warnings.catch_warnings(), contextlib.redirect_stdout(io.StringIO()):
    warnings.simplefilter("ignore"); b, s = torch.export.Dim("batch", min=1, max=64), torch.export.Dim("length", min=2, max=512)
    torch.onnx.export(Plain(m2), (ex["input_ids"], ex["attention_mask"]), str(art / "model.onnx"), dynamo=True, external_data=False, input_names=["input_ids", "attention_mask"], output_names=["logits"], dynamic_shapes={"input_ids": {0: b, 1: s}, "attention_mask": {0: b, 1: s}})
quantize_dynamic(str(art / "model.onnx"), str(art / "model-int8.onnx"), weight_type=QuantType.QInt8, op_types_to_quantize=["MatMul"], extra_options={"DefaultTensorType": onnx.TensorProto.FLOAT})
def onnx_fn(f):
    s = ort.InferenceSession(str(art / f), providers=["CPUExecutionProvider"])
    def g(ts): e = tok(ts, padding=True, truncation=True, max_length=128, return_tensors="np"); z = s.run(None, {k: e[k].astype(np.int64) for k in ("input_ids", "attention_mask")})[0]; z = np.exp(z - z.max(1, keepdims=True)); return z[:, 1] / z.sum(1)
    return g
fns = {"PyTorch, 32-bit": (lambda t: predict(model, t), "model.safetensors"), "ONNX Runtime, 32-bit": (onnx_fn("model.onnx"), "model.onnx"), "ONNX Runtime, 8-bit": (onnx_fn("model-int8.onnx"), "model-int8.onnx")}
order = np.argsort([len(t) for t in texts]); ref = None
for k, (f, file) in fns.items():
    for t in texts[:20]: f([t])
    lat = []
    for t in texts[:200]: t0 = time.perf_counter(); f([t]); lat.append(1000 * (time.perf_counter() - t0))
    p = np.empty(len(texts)); 
    for i in range(0, len(texts), 32): ix = order[i:i + 32]; p[ix] = f([texts[j] for j in ix])
    ref = p if ref is None else ref
    print(f"{k:21} {(art / file).stat().st_size / 1e6:6.1f} MB   P50 {np.percentile(lat, 50):5.1f} ms  P95 {np.percentile(lat, 95):5.1f} ms   accuracy {np.mean((p > .5) == y):.3f}   labels changed {np.mean((p > .5) != (ref > .5)):.2%}")
''')
BATCH = C.code("Collecting requests into batches (executed; your times will differ)", '''
import asyncio
fast = fns["ONNX Runtime, 8-bit"][0]
class Batcher:
    def __init__(self, f, size=16, wait=.005): self.f, self.size, self.wait, self.q, self.sizes = f, size, wait, asyncio.Queue(), []
    async def loop(self):
        while True:
            items = [await self.q.get()]; end = asyncio.get_running_loop().time() + self.wait
            while len(items) < self.size and (left := end - asyncio.get_running_loop().time()) > 0:
                try: items.append(await asyncio.wait_for(self.q.get(), left))
                except asyncio.TimeoutError: break
            out = await asyncio.to_thread(self.f, [t for t, _ in items]); self.sizes.append(len(items))
            for (_, fut), v in zip(items, out): fut.set_result(v)
    async def ask(self, t): fut = asyncio.get_running_loop().create_future(); await self.q.put((t, fut)); return await fut
async def load(size, n=400, clients=32):
    b = Batcher(fast, size); task = asyncio.create_task(b.loop()); it = iter(range(n)); lat = []
    async def client():
        for i in it: t0 = time.perf_counter(); await b.ask(texts[i]); lat.append(1000 * (time.perf_counter() - t0))
    t0 = time.perf_counter(); await asyncio.gather(*[client() for _ in range(clients)]); dt = time.perf_counter() - t0; task.cancel()
    print(f"batches up to {size:2d}: {n / dt:5.0f} requests/s   P50 {np.percentile(lat, 50):4.0f} ms  P95 {np.percentile(lat, 95):4.0f} ms   mean batch {np.mean(b.sizes):.1f}")
async def main():
    for s in (1, 4, 16, 32): await load(s)
asyncio.run(main())
''')
DRIFT = C.code("Watching the input when there are no labels (executed)", '''
def psi(a, b, edges): p, q = (np.histogram(v, edges)[0] / len(v) + 1e-4 for v in (a, b)); return float(((p - q) * np.log(p / q)).sum())
def profile(ts): e = tok(list(ts))["input_ids"]; return {"tokens": np.array([len(i) for i in e]), "pieces per word": np.array([(len(i) - 2) / max(1, len(t.split())) for i, t in zip(e, ts)]), "score": fast_all(ts)}
def fast_all(ts): return np.concatenate([fast(list(ts[i:i + 32])) for i in range(0, len(ts), 32)])
half = np.random.default_rng(0).permutation(len(texts)); base = profile([texts[i] for i in half[:436]])
news = load_dataset("fancyzhx/ag_news", split="test")["text"][:400]
live = {"same source": [texts[i] for i in half[436:]], "news items": news, "reviews in capitals": [texts[i].upper() for i in half[436:]], "German": ["Der Akku ist nach zwei Tagen leer.", "Das Essen war hervorragend und der Service sehr freundlich."] * 100}
edges = {k: np.unique(np.quantile(v, np.linspace(0, 1, 9))) for k, v in base.items()}; edges = {k: np.concatenate([[-np.inf], v[1:-1], [np.inf]]) for k, v in edges.items()}
for name, ts in live.items(): q = profile(ts); print(f"{name:20}" + "   ".join(f"{k} {psi(base[k], q[k], edges[k]):5.2f}" for k in base))
''')
C.hidden('logging.disable(logging.NOTSET)')
DOCK = {"t": "code", "lang": "dockerfile", "title": "Dockerfile (not built here)", "code": '''FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY service.py .
COPY sentiment-v1/ sentiment-v1/
ENV HF_HUB_OFFLINE=1 TOKENIZERS_PARALLELISM=false OMP_NUM_THREADS=4
RUN useradd --create-home app && chown -R app /app
USER app
EXPOSE 8000
HEALTHCHECK CMD python -c "import urllib.request as u; u.urlopen('http://localhost:8000/ready')"
CMD ["uvicorn", "service:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]'''}
SOL = C.solution("solution.py", '''
from collections import OrderedDict
class Cached:
    def __init__(self, f, version, size=1000): self.f, self.v, self.size, self.d, self.hit, self.n = f, version, size, OrderedDict(), 0, 0
    def __call__(self, ts):
        keys = [(self.v, " ".join(t.split())) for t in ts]; self.n += len(ts); self.hit += sum(k in self.d for k in keys)
        new = list(dict.fromkeys(k for k in keys if k not in self.d))
        fresh = dict(zip(new, self.f([t for _, t in new]))) if new else {}
        out = [self.d.get(k, fresh.get(k)) for k in keys]
        self.d.update(fresh)
        while len(self.d) > self.size: self.d.popitem(last=False)
        return out
rng = np.random.default_rng(0); ids = rng.zipf(1.3, 3000); traffic = [texts[i % len(texts)] for i in ids]
for name, f in (("no cache", fast), ("cache", Cached(fast, "1.0.0"))):
    t0 = time.perf_counter(); out = np.concatenate([np.array(f(traffic[i:i + 8])) for i in range(0, 3000, 8)]); dt = time.perf_counter() - t0
    print(f"{name:9} {dt:5.1f} s for 3,000 requests" + (f", hit rate {f.hit / f.n:.0%}" if isinstance(f, Cached) else "")); ref = out if name == "no cache" else ref
print(f"largest difference between the two {np.abs(out - ref).max():.3f}; labels changed {np.mean((out > .5) != (ref > .5)):.2%}")
''', ["The cache answers 84% of the requests from memory, and 3,000 requests take 3.3 s instead of 20.5 s. The traffic is artificial: a few texts are repeated very often, as with search boxes and short replies. Measure the hit rate on your own logs. The version is part of the key, so a new model never returns old answers.", "The last line is the surprise: 2.10% of the labels differ from the run without a cache. The cache is not at fault. It changes which texts are computed **together**, and the 8-bit model's answer depends on that, as measured in section 4. With the 32-bit model the two runs should agree up to rounding. If your product promises the same answer for the same text, test for it."])
C.run()
thr = [(1, 138), (4, 143), (16, 117), (32, 105)]; p50 = [(1, 232), (4, 221), (16, 271), (32, 308)]
plot = PLOT("Batching on this CPU", "32 clients, 400 requests. Both lines come from the table above.", [
    {"label": "throughput", "series": [S(thr, "accent", label="requests per second", dots=True)], "note": "**Larger batches are slower here.** From 4 to 32 the throughput falls from 143 to 105 requests per second."},
    {"label": "and waiting time", "series": [S(thr, "accent", label="requests per second", dots=True), S(p50, "warn", label="P50 in ms", dots=True)], "note": "**The waiting time rises with it**, from 221 to 308 ms. Nothing was gained in exchange, so on this machine small batches are right."}],
    xlim=[0, 34], ylim=[0, 420], xlabel="largest batch allowed", ylabel="requests per second, or ms", hint="Two steps")
blocks = [
    H2("01", "package", "One folder, one version"),
    P("A model in production is more than its weights. The tokeniser, the maximum length and the names of the labels must belong to exactly these weights. So put everything into one folder with a version, and add a few **golden examples**: inputs with the answers that were right when you released it."), PKG,
    P("The manifest holds the checksum of the weights, the length limit, the label names and four golden answers. The service will check them before it accepts any traffic."),
    H2("02", "service", "The service"), APP,
    TABLE(["Part", "What it prevents"], [
        ["`StringConstraints`", "empty and very long texts reach the model"],
        ["`max_length=32` for the list", "one client sends 100,000 texts in one request"],
        ["golden examples in `life`", "a service starts with the wrong weights or tokeniser"],
        ["`/health` and `/ready`", "traffic arrives while the model is still loading"],
        ["`version` in each answer", "nobody can say later which model gave an answer"],
        ["`truncated`", "a long text is cut and nobody notices"]]), CALL,
    P("The four bad requests get status 422 with the exact place of the error, and the model never sees them. Look at the second valid answer: *word word word …* is NEGATIVE with 0.957. A classifier always answers, and a high score is no sign that the input made sense. Section 6 deals with that."),
    H2("03", "quant", "8-bit weights"), QUANT,
    P("ONNX Runtime alone halves the time, from 31.2 to 14.6 ms, with identical labels. Eight bits bring it to 6.5 ms and the file to 139 MB. It is not a quarter of 268 MB, because only the matrix products were converted and the embedding table stayed in 32 bits."),
    P("The price: accuracy falls from 0.911 to 0.898, and 2.64% of the labels change. Whether that is acceptable is a product decision. Make it with this table, and not with a rule of thumb that 8 bits cost nothing."),
    H2("04", "neighbours", "Does the answer depend on the neighbours?"),
    P("It should not. In a **separate run** we sent 320 sentences one at a time, and then again in batches of eight:"),
    TABLE(["Version", "Largest change in the score", "Labels changed"], [["PyTorch, 32-bit", "0.000004", "0.00%"], ["ONNX Runtime, 32-bit", "0", "0.00%"], ["ONNX Runtime, 8-bit", "0.69", "1.56%"]], "Measured separately with the same model files; the program is not shown."),
    P("The reason is in the word *dynamic*. The 8-bit version measures the range of the activations while it runs and chooses **one scale for the whole batch**. A neighbour with large values makes the scale coarser for everybody. So the same text can get another answer tomorrow, only because other people were writing at the same time."),
    CALLOUT("trap", "Testing one text at a time hides it", "A test that sends single sentences will never see this effect, and neither will one that always uses the same batches. Compare *alone* with *in a batch* before each release. If it matters, use static quantisation, where the scales are fixed in advance, or stay with 32 bits."),
    H2("05", "batch", "Batching"), BATCH, plot,
    P("*Batching makes serving faster* is true on a GPU, which is mostly idle with one text. On this CPU it is not. One request already uses all cores, so there is no free capacity to fill. A batch also pads every text to the longest one, and the padding has to be computed as well."),
    P("The `Batcher` is still worth understanding. It waits at most 5 ms for company, then sends what it has. On a GPU, choose the size by the same experiment, and read P95 together with the throughput."),
    H2("06", "drift", "Watching without labels"),
    P("In production nobody tells you the right answer. But you can compare today's inputs with those from the release. The **population stability index** sorts values into bins and compares the shares."),
    MATH(r"\text{PSI} = \sum_{b} (p_b - q_b)\,\ln\frac{p_b}{q_b}", "p is the share of a bin at release time and q is its share today. A common rule of thumb: below 0.1 is quiet, above 0.25 needs a look. It is a convention, not a test."), DRIFT,
    P("Reviews from the same source stay at 0.06 or below. News and German text are far above every limit, in length, in pieces per word and in the score. The third line is instructive: text in **capitals** shows nothing at all. That is correct. This tokeniser lower-cases everything, so for the model the input is the same. With a *cased* model the same test could look very different."),
    H2("07", "docker", "Into a container"), DOCK,
    P("This file was **not built for this lesson**. Four lines in it deserve attention. `HF_HUB_OFFLINE=1` stops the service from downloading anything at start. `OMP_NUM_THREADS` should match the cores that the container gets, or the threads get in each other's way. `USER app` avoids running as root. One worker means one copy of the model in memory; scale with more containers."),
    EX("Add a cache", "advanced", 30, [
        "Many requests repeat. Write a cache that keeps the last 1,000 answers, with the model version in the key. Measure the time and the hit rate on 3,000 requests. Then compare all answers with those of the service without a cache."],
       ["A new version must never return old answers", "Duplicates inside one request are computed once", "Explain any difference between the two runs"],
       "An `OrderedDict` drops its oldest entry with `popitem(last=False)`. Expect a difference in the answers, and look for its cause in section 4.", SOL),
    CALLOUT("scenario", "The complaint that nobody could repeat", "A customer reports that the same review was *positive* in the morning and *negative* in the afternoon. Support tries it five times and always gets *positive*. The log has a version in each answer, and it is the same for both. Then an engineer replays the whole afternoon batch and gets *negative*. The 8-bit model shares one scale per batch. The team moves to fixed scales, and the release test now sends every text alone and with neighbours."),
]
L = lesson("9.5",
    lede="**The model is the small part of a service.** Package it, check the input, make it faster and measure the price, then find out why the same text can get two different answers.",
    objectives=["Package a model with everything it needs", "Validate requests and report readiness", "Measure what 8-bit weights gain and cost", "Test whether batching helps on your hardware", "Detect changed input without labels"],
    prerequisites=["3.5", "9.2"], blocks=blocks,
    takeaways=["Weights, tokeniser, limits and labels belong in one versioned folder.", "Golden examples stop a wrong model from starting.", "Reject bad input before it reaches the model.", "ONNX Runtime was faster with identical labels; 8 bits were not free.", "Dynamic 8-bit answers can depend on the rest of the batch.", "Batching can slow down a CPU. Measure it.", "PSI finds changed input, and says nothing about accuracy.", "Put the model version into every answer and cache key."],
    quiz=[Q("The same text gets 0.8 alone and 0.3 in a batch, only with the 8-bit model. What is the cause?", ["One scale for the activations is chosen per batch", "The batch was cut to a shorter length than before", "The tokeniser gives other ids when texts are padded", "Dropout was still switched on in the exported model"], 0, "Dynamic quantisation reads the range from the current batch. One neighbour with large values changes the rounding for all."),
          Q("On this CPU, batches of 32 gave 105 requests per second and batches of 4 gave 143. Why?", ["The queue lost some of the requests on its way", "The tokeniser can only handle four texts at once", "One request already uses all cores, and padding adds work", "The 5 ms of waiting is longer than the model's own run time"], 2, "Batching pays when hardware is idle. Here it is not, and the longest text sets the length for the whole batch."),
          Q("Reviews in capital letters show a PSI of 0.06. What does that tell you?", ["The monitoring is broken, because the text has changed", "The model sees the same input, since it lower-cases it", "Capital letters never make a difference to any model", "The reviews were left out of the comparison by mistake"], 1, "The tokeniser of this model removes the case. Monitoring after tokenisation measures what the model really sees."),
          Q("Why does the service check golden examples before it reports *ready*?", ["To warm up the cache for the most frequent requests", "To measure how fast the model answers on this server", "To train the last layer again on the newest examples", "To stop if the known answers do not come out"], 3, "A wrong tokeniser raises no error; it only gives poor answers. Known inputs with known outputs find it before the first customer does.")],
    interview=[IQ("Beginner", "What is the difference between a health check and a readiness check?", "Restart against no traffic yet.", "The health check says that the process is alive; if it fails, the container is restarted. The readiness check says that it can answer; until then it gets no traffic. A model needs time to load, so the two differ at the start.", "**Likely follow-up:** *What do you test for ready?* The golden examples."),
               IQ("Intermediate", "How would you speed up a BERT classifier on a CPU?", "Order of steps, each measured.", "First the simple things: a maximum length that fits the data and a cache. Then another runtime such as ONNX Runtime, which here halved the time with the same labels. Then 8-bit weights, with accuracy and changed labels measured. Then a smaller distilled model. I look at P95, not only at the mean.", "**Likely follow-up:** *And batching?* On a CPU I test it first; it may lower the throughput. **Misconception:** that 8 bits are free."),
               IQ("Advanced", "What do you monitor when labels arrive months later or never?", "Input, output, sample labelling.", "Input: length, pieces per word, language, share of unknown or cut texts. Output: the distribution of classes and scores. I compare with the release data by PSI and set limits from normal weeks. Every week a small random sample is labelled by hand, because drift numbers say that something changed and not that quality fell.", "**Likely follow-up:** *Can accuracy fall without drift?* Yes, when the meaning of the labels changes."),
               IQ("Expert", "Plan the release of a new model version for a service with heavy traffic.", "Shadow, canary, rollback, comparability.", "Offline tests on the fixed set and on recent samples, with the groups that matter shown separately. Then the new model runs in shadow on live traffic and I read the disagreements. Then it gets 1%, 10% and 50% of the users, with limits for latency, errors and class shares that trigger a rollback. The version is in logs and cache keys. The old container stays ready until the new one has seen a full week.", "**Likely follow-up:** *What breaks a rollback?* A changed output format or stored scores that were computed by the new version.")])
emit(L, "courses/nlp/lessons/09_training/9.5.js", "Serving an NLP Model")
