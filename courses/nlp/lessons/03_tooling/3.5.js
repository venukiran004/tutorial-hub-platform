/* ============================================================================
   LESSON 3.5 — Production NLP Pipelines
   Latency percentiles, batching, ragged padding, dynamic quantisation,
   caching and train-serve skew are all measured on distilbert
   (n35.py).
   ========================================================================= */
EC.receiveLesson({
  id: "3.5",

  lede: "**One long document in a batch of 32 took inference from 77 ms to 2,227 ms, 29 times longer, with no error and no warning.** Padding is per batch, so the longest row sets the width for every other row, and 31 four-token documents got padded to 142. This lesson measures the things that decide whether an NLP service holds up: the latency distribution rather than its mean, where the batching curve flattens, what quantisation really buys, and the preprocessing mismatch that no unit test catches.",

  objectives: [
    "Report latency as P50, P95 and P99 and explain why the mean is the wrong number",
    "Find the batch size where per-item cost stops improving",
    "Diagnose ragged-batch padding waste and fix it with length bucketing",
    "Measure what dynamic quantisation costs in accuracy and buys in speed and size",
    "Detect train-serve skew before it reaches production"
  ],

  prerequisites: ["3.3", "3.4"],

  blocks: [

    { t: "h2", n: "01", text: "Three architecture patterns", id: "patterns" },

    { t: "diagram", kind: "layers", title: "Pick the cheapest tier that meets the requirement",
      items: [
        { title: "Lightweight: TF-IDF + logistic regression", text: "Under 5 ms per request. High throughput, trivial to serve, no GPU. Correct answer far more often than people expect.", tone: "good" },
        { title: "Transformer: DistilBERT or BERT + task head", text: "20-100 ms per request. Much better accuracy on hard tasks. Needs ONNX, quantisation or a GPU to hold a tight SLO.", tone: "accent" },
        { title: "LLM: API or self-hosted", text: "500 ms to 5 s. Few-shot flexibility and reasoning, at the highest cost and the loosest latency. Needs caching and rate limiting around it.", tone: "violet" }
      ] },

    { t: "callout", kind: "tradeoff", title: "Start at the bottom and only climb when measured",
      body: [{ t: "p", text: "The instinct is to reach for the transformer first. The discipline is to build the TF-IDF baseline first, because it takes an hour, it tells you how hard the problem actually is, and it is sometimes simply good enough — in which case you have avoided a GPU bill, a model registry and an entire class of latency problem. When it is not good enough, you now have a number to beat and a fallback for the cascade. Every tier you climb costs roughly an order of magnitude in latency." }] },

    { t: "h2", n: "02", text: "Latency is a distribution", id: "latency" },

    {"kind": "trace", "title": "Twenty-two milliseconds, and one request in a hundred took 24.9", "caption": "**Reporting “about 22 ms” hides the shape: P99 is 1.14× the median even on an idle machine with nothing else running.** On a loaded server, with garbage collection, thread contention and noisy neighbours, that tail stretches much further. **Which is why SLOs are written against P95 or P99: it is what users experience, and a service whose mean is fine and whose tail is not will read as “sometimes slow” rather than as a latency problem.**", "left": "statistic", "codeW": 150, "vars": ["ms", "relative to P50"], "steps": [{"code": "mean", "state": ["21.70", "-"], "tone": "accent"}, {"code": "P50", "state": ["21.77", "1.00x"], "changed": [0, 1], "tone": "good"}, {"code": "P95", "state": ["23.69", "1.09x"], "changed": [0, 1], "tone": "warn"}, {"code": "P99", "state": ["24.90", "1.14x"], "changed": [0, 1], "tone": "crit", "note": "and this is an idle machine"}], "t": "diagram", "id": "dg-3_5-02-0"},










    /* program:1 */ { t: "code", lang: "python", title: "One hundred requests (executed)", code: `import time, numpy as np, torch
from transformers import AutoTokenizer, AutoModelForSequenceClassification
torch.set_num_threads(4)
name = "distilbert-base-uncased"
tok = AutoTokenizer.from_pretrained(name); model = AutoModelForSequenceClassification.from_pretrained(name).eval()
def run(model, texts):
    with torch.no_grad(): return model(**tok(texts, padding=True, return_tensors="pt")).logits
def latencies(model, texts, n=100):
    for _ in range(10): run(model, texts)                       # warm-up, not measured
    out = []
    for _ in range(n):
        start = time.perf_counter(); run(model, texts); out.append((time.perf_counter() - start) * 1000)
    return np.array(out)
one = ["The delivery was late and nobody answered my emails"]
ms = latencies(model, one)
print(f"mean {ms.mean():.2f} ms   " + "   ".join(f"P{q} {np.percentile(ms, q):.2f}" for q in (50, 95, 99)))`,
      out: `mean 21.70 ms   P50 21.77   P95 23.69   P99 24.90` } /* end program:1 */,

    { t: "p", text: "Reporting \"about 22 ms\" hides the shape. One request in a hundred took 24.9 ms here, and on a loaded server with garbage collection, thread contention and noisy neighbours that tail stretches much further. SLOs are written against P95 or P99 because that is what users experience: a service whose mean is fine and whose P99 is four seconds feels broken to the one request in a hundred that hits it." },

    { t: "callout", kind: "trap", title: "Benchmark after warm-up, or measure nothing",
      body: [{ t: "p", text: "The first few forward passes of any PyTorch model are dramatically slower — lazy initialisation, memory allocator warm-up, and on GPU, kernel autotuning. Include them and your mean is meaningless. Every number in this lesson discards ten warm-up iterations before timing. The production equivalent is loading the model and running a dummy inference **at startup**, not on the first real request, so that the first user does not pay for it." }] },

    { t: "h2", n: "03", text: "Where batching stops helping", id: "batching" },

    {"kind": "trace", "title": "Nothing is gained beyond a batch of 32", "caption": "Per-item cost falls from **22.2 ms to 5.6 ms at a batch of 32, a 4× gain in throughput, and then it stops.** Most of the gain is already there at 8. A batch of 64 serves no more items per second than 32, so **the knee is the batch size to ship, because everything past it adds queueing latency for no throughput**: a batch of 64 takes 363 ms to come back, at the same per-item rate as a batch of 32.", "left": "batch", "codeW": 120, "vars": ["total ms", "ms per item", "items/sec"], "steps": [{"code": "1", "state": ["22.2", "22.23", "45.0"], "tone": "crit"}, {"code": "4", "state": ["37.3", "9.33", "107.2"], "changed": [0, 1, 2], "tone": "warn"}, {"code": "8", "state": ["60.2", "7.53", "132.8"], "changed": [0, 1, 2], "tone": "good", "note": "most of the gain"}, {"code": "32", "state": ["179.8", "5.62", "177.9"], "changed": [0, 1, 2], "tone": "good", "note": "the knee - 4.0x"}, {"code": "64", "state": ["362.9", "5.67", "176.4"], "changed": [0, 1, 2], "tone": "crit", "note": "no gain, twice the wait"}], "t": "diagram", "id": "dg-3_5-03-1"},










    /* program:2 */ { t: "code", lang: "python", title: "Cost per item as the batch grows (executed)", code: `for b in (1, 2, 4, 8, 16, 32, 64):
    t = np.median(latencies(model, one * b, 10))
    print(f"batch {b:2d}: {t:7.1f} ms, {t / b:6.2f} ms per item, {1000 * b / t:6.1f} items per second")`,
      out: `batch  1:    22.2 ms,  22.23 ms per item,   45.0 items per second
batch  2:    29.2 ms,  14.61 ms per item,   68.5 items per second
batch  4:    37.3 ms,   9.33 ms per item,  107.2 items per second
batch  8:    60.2 ms,   7.53 ms per item,  132.8 items per second
batch 16:   120.4 ms,   7.52 ms per item,  132.9 items per second
batch 32:   179.8 ms,   5.62 ms per item,  177.9 items per second
batch 64:   362.9 ms,   5.67 ms per item,  176.4 items per second` } /* end program:2 */,

    { t: "p", text: "Per-item cost falls from 22.2 ms to 5.6 ms, a 4× gain in throughput, and then stops. Past 32 there is nothing left. Timings like these move by several percent between runs, so treat the knee as a region (8 to 32 here) and not as one exact number. Choose the smallest batch that gives you the throughput you need, because everything past it adds queueing latency." },

    { t: "callout", kind: "insight", title: "Batching trades latency for throughput, and the trade is not free",
      body: [{ t: "p", text: "A batch of 64 completes in 363 ms. Every request in it waits for the slowest, so the *first* request to arrive has its latency inflated from 22 ms to more than a third of a second, plus however long it waited for the batch to fill. That is the cost people forget. Dynamic batching with a timeout is the usual answer: collect requests for a few milliseconds or until the batch is full, whichever comes first, so a quiet period does not leave a single request waiting for companions that never arrive." }] },

    { t: "h2", n: "04", text: "Ragged batches", id: "ragged" },

    {"kind": "trace", "title": "One long document made the batch 29 times slower", "caption": "Thirty-two documents, `padding=True`: **all short pads to (32, 4) at 77.0 ms, and 31 short plus one long pads to (32, 142) at 2,226.6 ms.** The 31 short documents are now 138 columns of padding each, **so the cost of a batch is set by its longest member and nothing else.** Which is why **`padding=\"max_length\"` is usually wrong in training, since it pads everything to the model maximum regardless of content**, and why `DataCollatorWithPadding` plus a length-grouped sampler is the standard setup.", "left": "batch contents", "codeW": 190, "vars": ["padded shape", "time"], "steps": [{"code": "32 short documents", "state": ["(32, 4)", "77.0 ms"], "tone": "good"}, {"code": "31 short + 1 long", "state": ["(32, 142)", "2226.6 ms"], "changed": [0, 1], "tone": "crit", "note": "29x slower"}, {"code": "the cause", "state": ["138 columns of padding x 31", "the longest member sets the cost"], "changed": [0, 1], "tone": "violet"}], "t": "diagram", "id": "dg-3_5-04-2"},










    /* program:3 */ { t: "code", lang: "python", title: "One long document in a batch of 32 (executed)", code: `short, long = "Great.", "The delivery was late and nobody answered my emails. " * 14
for label, texts in (("32 short", [short] * 32), ("31 short + 1 long", [short] * 31 + [long])):
    shape = tuple(tok(texts, padding=True, return_tensors="pt")["input_ids"].shape)
    print(f"{label:18s} {str(shape):10s} {np.median(latencies(model, texts, 5)):8.1f} ms")`,
      out: `32 short           (32, 4)        77.0 ms
31 short + 1 long  (32, 142)    2226.6 ms` } /* end program:3 */,

    { t: "callout", kind: "crit", title: "One document set the width for all thirty-two",
      body: [{ t: "p", text: "Padding is computed per batch, so a single 142-token document forces 31 four-token documents to be padded to 142 as well. The model then does full attention over 142 positions for every row, and attention is quadratic, so the wasted work is enormous. Nothing errors, the outputs are all correct thanks to the attention mask, and the batch takes **29 times** as long. The fix is length bucketing: sort by token count and batch similar lengths together, so padding waste stays near zero. It costs a sort and it is often the highest-return change in transformer serving code." }] },

    { t: "p", text: "The same logic explains why `padding=\"max_length\"` is usually wrong in training: it pads everything to the model maximum regardless of content. `DataCollatorWithPadding` pads per batch instead, which combined with a length-grouped sampler is the standard setup." },

    { t: "h2", n: "05", text: "Quantisation", id: "quantisation" },

    {"kind": "trace", "title": "Half the time, 48% smaller, and the logits moved", "caption": "int8 dynamic quantisation on CPU: **19.14 ms to 9.86 ms, 267.9 MB to 138.7 MB, and the second logit moved from -0.0948 to -0.0758.** A difference of **0.019** is usually harmless and is not nothing: **it is enough to flip a prediction sitting near a decision threshold, which is exactly the population a calibrated classifier cares about.** Other routes combine with this one: an exported graph with fused operators, and distillation to a smaller model.", "left": "precision", "codeW": 150, "vars": ["median latency", "P95", "size", "logits"], "steps": [{"code": "fp32", "state": ["19.14 ms", "21.48 ms", "267.9 MB", "[0.0135, -0.0948]"], "tone": "accent"}, {"code": "int8", "state": ["9.86 ms", "12.02 ms", "138.7 MB", "[0.0240, -0.0758]"], "changed": [0, 1, 2, 3], "tone": "good", "note": "1.94x, 48% smaller"}, {"code": "difference", "state": ["-9.3 ms", "-9.5 ms", "-129 MB", "largest 0.019"], "changed": [0, 1, 2, 3], "tone": "warn", "note": "enough to flip a borderline case"}], "t": "diagram", "id": "dg-3_5-05-3"},










    { t: "code", lang: "python", title: "dynamic quantisation", code:
"import torch\n\nquantized = torch.quantization.quantize_dynamic(\n    model, {torch.nn.Linear}, dtype=torch.qint8)\nquantized.eval()",
      caption: "Dynamic quantisation stores Linear weights as int8 and quantises activations on the fly. One line, no calibration data, CPU only. PyTorch 2.15 still runs this call but marks it as deprecated and points to the separate `torchao` package, so use `torchao` in new projects." },

    /* program:after:dynamic quantisation */ { t: "code", lang: "python", title: "Size, speed and what moved (executed)", code: `import io
def size(m): f = io.BytesIO(); torch.save(m.state_dict(), f); return f.tell() / 1e6
for label, m in (("fp32", model), ("int8", quantized)):
    t = latencies(m, one)
    print(f"{label}: median {np.median(t):5.2f} ms, P95 {np.percentile(t, 95):5.2f} ms, {size(m):5.1f} MB, logits {[round(x, 4) for x in run(m, one)[0].tolist()]}")`,
      out: `fp32: median 19.14 ms, P95 21.48 ms, 267.9 MB, logits [0.0135, -0.0948]
int8: median  9.86 ms, P95 12.02 ms, 138.7 MB, logits [0.024, -0.0758]` } /* end program:after:dynamic quantisation */,

    { t: "callout", kind: "warn", title: "A speed-up figure belongs to its hardware",
      body: [{ t: "p", text: "Size is predictable: int8 stores a quarter of the bytes of fp32 for the Linear layers, and the model went from 267.9 MB to 138.7 MB, **48%** smaller, because the embedding table stays in fp32. Speed is not. It came in at **1.94x** here, on a CPU and with a 67M-parameter model. It depends heavily on the CPU's int8 support, the thread count and the model's shape, so a range quoted without hardware is not a prediction. Measure it on your serving hardware." }] },

    { t: "callout", kind: "trap", title: "Quantisation is lossy — re-measure accuracy, never assume",
      body: [{ t: "p", text: "The logits moved: **-0.0948 became -0.0758**, a difference of 0.019 on a single example. That is small, and on most inputs it will not flip a prediction, but *most* is not *none*, and the inputs nearest the decision boundary are exactly the ones it flips. Never ship a quantised model on the unquantised model's evaluation numbers. Run the full evaluation set through the quantised artefact, and pay particular attention to the rare classes, where a handful of flipped predictions moves per-class F1 substantially while accuracy barely changes." }] },

    { t: "p", text: "The other optimisation routes are ONNX Runtime, which exports the graph and applies operator fusion for typically 2-5x, and distillation — BERT-large at 340M down through BERT-base at 110M, DistilBERT at 66M, TinyBERT at 14M. These compose: an ONNX-exported, quantised distilled model is a different animal from the checkpoint you fine-tuned." },

    { t: "h2", n: "06", text: "Caching", id: "caching" },

    {"kind": "trace", "title": "Four lines of code absorbed 84% of the traffic", "caption": "**Real query traffic is heavily skewed, with a small number of queries accounting for most requests, which makes caching the cheapest optimisation available and the one most often skipped.** A 1,024-entry `lru_cache` over 2,000 simulated requests: **1,681 hits, an 84.0% hit rate, and 5.5 s against about 34 s, six times faster with no model change and no hardware.** In a real service use Redis, so the cache survives restarts and is shared across replicas, keyed on the **normalised** input.", "left": "measurement", "codeW": 180, "vars": ["value"], "steps": [{"code": "requests", "state": ["2000, a few queries dominate"], "tone": "accent"}, {"code": "hits / misses", "state": ["1681 / 319"], "changed": [0], "tone": "good", "note": "84.0%"}, {"code": "wall clock", "state": ["5.5 s"], "changed": [0], "tone": "good"}, {"code": "without the cache", "state": ["about 34 s"], "changed": [0], "tone": "crit", "note": "6x, from four lines"}], "t": "diagram", "id": "dg-3_5-06-4"},










    { t: "p", text: "Real query traffic is not uniform — it is heavily skewed, with a small number of queries accounting for most requests. That makes caching the cheapest optimisation available, and the one most often skipped." },

    /* program:4 */ { t: "code", lang: "python", title: "2,000 requests with a skewed distribution (executed)", code: `from functools import lru_cache
queries = [f"query number {i} about a delivery" for i in range(500)]
weights = 1 / np.arange(1, 501) ** 1.1; weights /= weights.sum()
stream = np.random.default_rng(0).choice(500, 2000, p=weights)
@lru_cache(maxsize=1024)
def predict(text): return int(run(model, [text]).argmax())
start = time.perf_counter()
for i in stream: predict(queries[i])
took = time.perf_counter() - start; info = predict.cache_info()
print(f"{info.hits} hits, {info.misses} misses, hit rate {info.hits / 2000:.1%}; {took:.1f} s instead of about {took / info.misses * 2000:.0f} s")`,
      out: `1681 hits, 319 misses, hit rate 84.0%; 5.5 s instead of about 34 s` } /* end program:4 */,

    { t: "p", text: "An `lru_cache` of 1,024 entries absorbed 84% of this simulated traffic and cut the time about sixfold. No model change, no hardware, four lines of code. In a real service you would use Redis so the cache survives restarts and is shared across replicas, key on the *normalised* input so trivial whitespace differences still hit, and set a TTL tied to how often the model is retrained: a cache that outlives the model it was filled from serves stale predictions indefinitely." },

    { t: "h2", n: "07", text: "Train-serve skew", id: "skew" },

    {"kind": "trace", "title": "The bug was invisible until someone swapped the checkpoint", "caption": "The probe is `\"EXCELLENT Service\"`, and on `bert-base-uncased` **both paths agree — because the tokeniser lowercases anyway, so a serving path that forgets to lowercase is indistinguishable from one that does.** Then the checkpoint changes to `bert-base-cased` and **the serve path produces `['E', '##X', '##CE', '##LL', '##EN', '##T', 'Service']`: seven subword tokens where training produced two words.** Accuracy degrades, **and every test still passes, because both paths work perfectly in isolation.**", "left": "checkpoint and path", "codeW": 200, "vars": ["tokens"], "steps": [{"code": "uncased, train path", "state": ["[CLS] excellent service [SEP]"], "tone": "good"}, {"code": "uncased, serve path", "state": ["[CLS] excellent service [SEP]"], "changed": [0], "tone": "good", "note": "identical - bug invisible"}, {"code": "cased, train path", "state": ["[CLS] excellent service [SEP]"], "tone": "good"}, {"code": "cased, serve path", "state": ["[CLS] E ##X ##CE ##LL ##EN ##T Service [SEP]"], "changed": [0], "tone": "crit", "note": "no error anywhere"}], "t": "diagram", "id": "dg-3_5-07-5"},










    { t: "p", text: "The preprocessing at training time and at serving time must be identical. When they drift apart, the model receives inputs unlike anything it was trained on, accuracy degrades, and every test still passes — because both paths work perfectly in isolation." },

    { t: "code", lang: "python", title: "The bug", code:
"def preprocess_train(s):  return s.lower().strip()\ndef preprocess_serve(s):  return s.strip()        # someone dropped .lower()",
      caption: "This diff survives code review easily. It is one method call on a line that looks fine." },

    /* program:after:The bug */ { t: "code", lang: "python", title: "One probe, two checkpoints (executed)", code: `for ckpt in ("bert-base-uncased", "bert-base-cased"):
    t = AutoTokenizer.from_pretrained(ckpt)
    for label, f in (("train", preprocess_train), ("serve", preprocess_serve)):
        print(f"{ckpt:18s} {label}: {' '.join(t.tokenize(f('EXCELLENT Service')))}")`,
      out: `bert-base-uncased  train: excellent service
bert-base-uncased  serve: excellent service
bert-base-cased    train: excellent service
bert-base-cased    serve: E ##X ##CE ##LL ##EN ##T Service` } /* end program:after:The bug */,

    { t: "callout", kind: "crit", title: "Dormant until a checkpoint change wakes it",
      body: [{ t: "p", text: "On the uncased checkpoint the missing `.lower()` does nothing, because the tokeniser lowercases regardless. The bug sits there passing every test. Then someone switches to a cased model for a legitimate accuracy reason, and the same input goes from **2 tokens to 7** — shattered into character fragments the model has essentially never seen in that configuration. Accuracy falls, and the commit that appears to have caused it is the checkpoint change, not the preprocessing bug from months earlier. The defence is structural: define preprocessing **once**, import it into both paths, and add a test that asserts the training and serving functions produce identical token ids on a fixed probe set." }] },

    { t: "h2", n: "08", text: "The checklist", id: "checklist" },

    {"kind": "layers", "title": "Four stages, and the last row is the one that changes the cost model", "caption": "Most of this is the lesson's own measurements turned into instructions — **benchmark after warm-up, enforce a max input length, bucket by length, and track percentiles rather than means.** The scaling row has the item worth noticing: **a cascade, where a cheap model runs first and the expensive one runs only when it abstains**, which turns the P99 problem into a routing problem. And **logging the prediction distribution is what catches drift**, because accuracy needs labels and the distribution does not.", "items": [{"label": "Pre-deployment", "sub": "P50/P95/P99 after warm-up; empty, long and odd-unicode inputs; a max length; load at startup", "tone": "good", "side": "measure"}, {"label": "Serving", "sub": "async, dynamic batching with a timeout, length buckets, model.eval() and no_grad()", "tone": "good", "side": "the knee"}, {"label": "Monitoring", "sub": "log the prediction distribution; percentiles not means; errors by input type", "tone": "violet", "side": "no labels"}, {"label": "Scaling", "sub": "replicas, Redis on normalised inputs, queue slow work", "tone": "good", "side": "cache"}, {"label": "...and a cascade", "sub": "cheap model first, expensive only on abstention", "tone": "teal", "side": "routing"}], "t": "diagram", "id": "dg-3_5-08-6"},










    { t: "table",
      head: ["Stage", "What to do"],
      rows: [
        ["Pre-deployment", "Benchmark P50/P95/P99 after warm-up. Test empty input, very long text, unusual unicode. Set and enforce a max input length. Load the model at startup."],
        ["Serving", "Async endpoints, dynamic batching with a timeout, length bucketing, request timeouts, `model.eval()` and `torch.no_grad()` everywhere."],
        ["Monitoring", "Log the prediction distribution to catch drift, track latency percentiles not means, break error rates down by input type, alert on anomalous confidence."],
        ["Scaling", "Horizontal replicas behind a load balancer, Redis cache on normalised inputs, queue slow work, and a cascade — cheap model first, expensive model only when it abstains."]
      ] },

    { t: "callout", kind: "insight", title: "Monitor the inputs, not just the outputs",
      body: [{ t: "p", text: "Accuracy monitoring needs labels, which arrive late or never. Input monitoring needs nothing: track tokens per document, out-of-vocabulary rate, language distribution, and the share of inputs hitting the truncation limit. When those shift, your accuracy has already shifted and you will find out weeks before the labels confirm it. The ragged-batch problem shows up here too — a sudden rise in the tail of the length distribution explains a latency regression that looks inexplicable from the model's side." }] },

    { t: "exercise", kind: "Challenge", title: "Measure your own service", difficulty: "core", minutes: 45,
      requirements: [
        "Benchmark your model after warm-up and report P50, P95 and P99. Compare the P99 with the mean you were previously quoting.",
        "Sweep batch size and find the knee. Then compute the added latency for the first request in a batch of that size.",
        "Construct a ragged batch from your own traffic distribution and measure the padding waste. Implement length bucketing and re-measure.",
        "Quantise your model and run the full evaluation set through it. Report per-class F1, not just accuracy.",
        "Write a test asserting that the training and serving preprocessing produce identical token ids on twenty probe strings, including uppercase, unicode and empty input."
      ],
      hint: "Warm the model up before timing, then take percentiles of many single-request timings. For the ragged-batch test, time the mixed batch and the length-bucketed batches with the same median-of-three loop, so the comparison is fair.",
      solution: {
        lang: "python", title: "service_bench.py",
        code: `import os, time
import numpy as np, torch
from sklearn.metrics import f1_score
from transformers import AutoTokenizer, AutoModelForSequenceClassification
torch.set_num_threads(4)
name = "distilbert-base-uncased-finetuned-sst-2-english"
tok = AutoTokenizer.from_pretrained(name); model = AutoModelForSequenceClassification.from_pretrained(name).eval()
def run(m, texts):
    with torch.no_grad(): return m(**tok(texts, padding=True, truncation=True, return_tensors="pt")).logits
def ms(f):
    t = time.perf_counter(); f(); return 1000 * (time.perf_counter() - t)

# 1. Percentiles after warm-up, against the mean.
q = "The battery lasts all day and charges quickly."
for _ in range(5): run(model, [q])
lat = np.array([ms(lambda: run(model, [q])) for _ in range(100)])
print(f"single request: mean {lat.mean():.2f}  P50 {np.percentile(lat, 50):.2f}  "
      f"P95 {np.percentile(lat, 95):.2f}  P99 {np.percentile(lat, 99):.2f} ms")

# 2. Batch-size sweep: per-item cost and whole-batch wait.
for bs in (1, 4, 16, 32, 64):
    b = [q] * bs; t = np.median([ms(lambda: run(model, b)) for _ in range(3)])
    print(f"batch {bs:3}: {t:8.2f} ms total  {t / bs:6.2f} ms/item")

# 3. Ragged batch: one long document pads 31 short ones; bucketing fixes it.
short = ["Great product."] * 31; long = [" ".join(["The delivery was late and"] * 30)]
t_mixed = np.median([ms(lambda: run(model, short + long)) for _ in range(3)])
t_bucket = np.median([ms(lambda: (run(model, short), run(model, long))) for _ in range(3)])
print(f"\\nragged batch {t_mixed:.1f} ms; bucketed by length {t_bucket:.1f} ms ({t_mixed / t_bucket:.1f}x)")

# 4. Dynamic quantisation: speed, and per-class F1 on a labelled set.
data = [("I love it", 1), ("Works perfectly", 1), ("Absolutely brilliant service", 1), ("Fast and reliable", 1),
        ("Exceeded my expectations", 1), ("Would buy again", 1), ("Not bad at all", 1), ("Surprisingly good value", 1),
        ("Terrible experience", 0), ("It broke after a day", 0), ("Waste of money", 0), ("The support never replied", 0),
        ("Not worth the price", 0), ("Arrived damaged", 0), ("I want a refund", 0), ("Could have been better", 0)]
X, y = [d[0] for d in data], np.array([d[1] for d in data])
qmodel = torch.quantization.quantize_dynamic(model, {torch.nn.Linear}, dtype=torch.qint8)
for label, m in (("fp32", model), ("int8", qmodel)):
    pred = run(m, X).argmax(-1).numpy(); t = np.median([ms(lambda: run(m, X)) for _ in range(10)])
    print(f"{label}: {t:6.1f} ms per batch of 16, per-class F1 {np.round(f1_score(y, pred, average=None), 3)}")

# 5. Train/serve skew test: serving code that strips non-ASCII, unlike training.
train_pre = lambda s: s
serve_pre = lambda s: s.encode("ascii", "ignore").decode()
probes = ["Café au lait", "NAÏVE", "", "Ünïcödé", "plain text", "MIXED Case", "emoji 👍", "tab\\there"]
bad = [p for p in probes if tok(train_pre(p))["input_ids"] != tok(serve_pre(p))["input_ids"]]
print(f"\\nskew test: {len(bad)} of {len(probes)} probes tokenise differently: {bad}")
`,
        out: `single request: mean 20.85  P50 21.07  P95 22.87  P99 32.25 ms
batch   1:    20.07 ms total   20.07 ms/item
batch   4:    38.02 ms total    9.50 ms/item
batch  16:    98.11 ms total    6.13 ms/item
batch  32:   177.00 ms total    5.53 ms/item
batch  64:   386.47 ms total    6.04 ms/item

ragged batch 3145.8 ms; bucketed by length 243.7 ms (12.9x)
fp32:   87.0 ms per batch of 16, per-class F1 [1. 1.]
int8:   41.7 ms per batch of 16, per-class F1 [1. 1.]

skew test: 4 of 8 probes tokenise differently: ['Café au lait', 'NAÏVE', 'Ünïcödé', 'emoji 👍']`,
        notes: [
          { t: "p", text: "After warm-up, P99 (32 ms) was 1.5 times the mean (21 ms). An SLO written against the mean would be breached on the slowest requests without the dashboard showing it." },
          { t: "p", text: "Per-item cost fell from 20 ms at batch 1 to 5.5 ms at batch 32, then rose slightly at 64. The knee is around 16–32 here. Past it, larger batches only add latency: the first request in a batch of 64 waits for the whole 386 ms batch." },
          { t: "p", text: "One 150-token document in a batch of 31 two-token reviews took the batch to 3.1 s. Splitting by length took 0.24 s, 12.9 times faster for the same work. Sort or bucket by length before batching, especially on CPU." },
          { t: "p", text: "Dynamic int8 quantisation halved the batch time and kept every label on this 16-sentence set. Sixteen sentences is too few to show a small accuracy loss. Run the full evaluation set, per class, before shipping. The skew test caught four of eight probes where a serving-side ASCII strip changed the token ids. Keep that test in the suite; it costs milliseconds and catches a bug that otherwise only shows as accuracy drift." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: one long document slowed every request",
      body: [
        { t: "p", text: "**Symptom.** A classification service's p99 latency jumped from tens of milliseconds to seconds at random." },
        { t: "p", text: "**Mechanism.** Requests were batched, and padding is per batch. A single long document forced every row in its batch to its length, so thirty-one short requests waited for one long one." },
        { t: "p", text: "**Fix.** Requests are bucketed by length before batching, inputs are truncated to a set maximum, and latency is monitored as a distribution." }
      ] }
  ],

  takeaways: [
    "Report P50, P95 and P99 after warm-up; the mean hides the tail your SLO is written against.",
    "Per-item cost fell from 22.2 ms to 5.6 ms by batch 32 and then stopped falling; a batch past the knee only adds latency.",
    "A batch of 64 takes 363 ms, and every request in it waits for the slowest; use dynamic batching with a timeout.",
    "One 142-token document in a batch of 32 short ones took inference from 77 ms to 2,227 ms, 29 times longer. Sort by length.",
    "Dynamic quantisation gave 1.94x speed and a 48% smaller model on this CPU; the speed depends on the hardware, so measure it.",
    "Quantisation moved a logit by 0.019: it is lossy, so re-run the full evaluation on the quantised artefact.",
    "An LRU cache absorbed 84% of a skewed request stream and cut the time about sixfold, in four lines.",
    "A missing `.lower()` was invisible on an uncased checkpoint and split one input into 7 tokens instead of 2 on a cased one — share preprocessing code and assert on token ids."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why did one long document make a batch of 32 take 29 times longer?",
      options: ["The model was reloaded from disk for that batch", "One long row pads every row; attention is n²", "The long document failed once and was retried", "The machine started swapping memory to disk"],
      answer: 1,
      why: "The padded shape went from (32, 4) to (32, 142). Every short document was padded to the longest one's length, and the model ran full attention over 142 positions for all 32 rows. The attention mask keeps the outputs correct, so nothing errors and you only see it in the latency. Length bucketing fixes it." },
    { stem: "Per-item latency stops improving at batch 32. Why not use batch 64 anyway?",
      options: ["Memory limits stop it", "No throughput gain, worse latency", "Larger batches reduce accuracy", "The tokeniser cannot handle it"],
      answer: 1,
      why: "Throughput was 177.9 items per second at 32 and 176.4 at 64, so nothing was gained. But the batch takes 363 ms to complete instead of 180, so every request in it waits that long plus the time spent waiting for the batch to fill. Past the knee you are trading real latency for nothing." },
    { stem: "What is the right response to quantisation moving a logit by 0.019?",
      options: ["Ignore it, since it is small", "Re-run the full evaluation", "Revert the model to fp32", "Increase the batch size"],
      answer: 1,
      why: "Small shifts do not change most predictions, but they flip the ones nearest the decision boundary — and those are disproportionately the rare-class examples. Per-class F1 can move noticeably while accuracy barely changes. The evaluation must run on the artefact you actually deploy, not the one you fine-tuned." },
    { stem: "Why was the missing `.lower()` invisible until someone changed the checkpoint?",
      options: ["It was never a real bug at all", "The uncased tokeniser lowercased", "The test suite was not running", "A cache masked the difference"],
      answer: 1,
      why: "On bert-base-uncased both paths gave ['[CLS]','excellent','service','[SEP]']. On bert-base-cased the serving path gave ['[CLS]','E','##X','##CE','##LL','##EN','##T','Service','[SEP]'] — 7 tokens instead of 2. The latent bug activates on an unrelated change, so the commit that appears responsible is not the one that introduced it." }
  ] },

  interview: { title: "Interview", sub: "Production NLP", questions: [
    { level: "Core", q: "How do you reduce transformer inference latency in production?",
      strong: "Batch to the knee, bucket by length, quantise, cache, and only then reach for bigger hardware.",
      answer: [{ t: "p", text: "In rough order of return per effort. Caching first — real query traffic is heavily skewed, and an LRU cache absorbed 84% of a skewed request stream in my measurements and cut the time about sixfold, in four lines of code. Then batching, but only up to the knee: per-item cost fell from 22.2 ms to 5.6 ms by batch 32 and then stopped falling, so batching past that adds queueing latency for nothing. Then length bucketing, which is the one people miss — I measured a batch of 32 going from 77 ms to 2,227 ms because one 142-token document forced every four-token document to be padded to 142. That's a 29x regression with no error, and sorting by length eliminates it. Then quantisation and ONNX: dynamic quantisation gave me 1.94x and 48% size reduction on CPU, though it's lossy so the evaluation has to be re-run on the quantised artefact. And underneath all of it, a smaller model — DistilBERT at 66M instead of BERT-base at 110M — is often the cheapest win and the first thing to try if accuracy permits." }] },
    { level: "Core", q: "Why report P99 latency rather than mean?",
      strong: "Because the mean hides the tail, and the tail is what users experience and what SLOs are written against.",
      answer: [{ t: "p", text: "Because latency is a distribution with a long right tail and the mean is not representative of it. In my benchmark the mean was 21.7 ms and P99 was 24.9 ms — modest on an idle machine, but on a loaded server with garbage collection, thread contention and noisy neighbours that tail stretches much further, while the mean barely moves. If one request in a hundred takes four seconds, the service feels broken to those users regardless of what the average says, and at scale one in a hundred is a lot of people. So SLOs get written against P95 or P99. The other half of the answer is that you have to measure it correctly: the first several forward passes of a PyTorch model are dramatically slower because of lazy initialisation and allocator warm-up, so a benchmark that includes them is measuring startup rather than steady state. I discard warm-up iterations when benchmarking, and in production I load the model and run a dummy inference at startup so no real user pays that cost." }] },
    { level: "Senior", q: "Your model's accuracy drops in production but all tests pass. How do you investigate?",
      strong: "Suspect train-serve skew and input drift before suspecting the model.",
      answer: [{ t: "p", text: "Tests passing while production degrades points at something the tests can't see, and that's usually one of two things. First, train-serve skew: preprocessing that differs between the training path and the serving path. Both paths work in isolation so unit tests pass, but the model receives inputs unlike its training distribution. I've seen the shape of this concretely — a missing `.lower()` in the serving path is completely invisible on an uncased checkpoint, then someone swaps in a cased model for good reasons and the same input goes from 2 tokens to 7, shattered into character fragments. The regression appears to be caused by the checkpoint change, but the actual bug predates it by months. So the first thing I'd do is take real production inputs, push them through both paths, and diff the token ids — not the strings, the ids. Second, input drift: the data has changed even though the code hasn't. That's why I'd want input monitoring in place beforehand — tokens per document, OOV rate, language mix, the share of inputs hitting the truncation limit — because those move before labels arrive to confirm an accuracy drop, and they're free to collect. I'd also check whether anything in the serving stack changed silently: a tokenizer version bump, a spaCy model version, a cache serving predictions from a model that's since been retrained. Then, only after those, I'd look at the model itself." }] }
  ] }
});
