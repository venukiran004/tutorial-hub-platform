# %% 1 | One hundred requests (executed)
import time, numpy as np, torch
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
print(f"mean {ms.mean():.2f} ms   " + "   ".join(f"P{q} {np.percentile(ms, q):.2f}" for q in (50, 95, 99)))

# %% 2 | Cost per item as the batch grows (executed)
for b in (1, 2, 4, 8, 16, 32, 64):
    t = np.median(latencies(model, one * b, 10))
    print(f"batch {b:2d}: {t:7.1f} ms, {t / b:6.2f} ms per item, {1000 * b / t:6.1f} items per second")

# %% 3 | One long document in a batch of 32 (executed)
short, long = "Great.", "The delivery was late and nobody answered my emails. " * 14
for label, texts in (("32 short", [short] * 32), ("31 short + 1 long", [short] * 31 + [long])):
    shape = tuple(tok(texts, padding=True, return_tensors="pt")["input_ids"].shape)
    print(f"{label:18s} {str(shape):10s} {np.median(latencies(model, texts, 5)):8.1f} ms")

# %% use
dynamic quantisation
# %% after:dynamic quantisation | Size, speed and what moved (executed)
import io
def size(m): f = io.BytesIO(); torch.save(m.state_dict(), f); return f.tell() / 1e6
for label, m in (("fp32", model), ("int8", quantized)):
    t = latencies(m, one)
    print(f"{label}: median {np.median(t):5.2f} ms, P95 {np.percentile(t, 95):5.2f} ms, {size(m):5.1f} MB, logits {[round(x, 4) for x in run(m, one)[0].tolist()]}")

# %% 4 | 2,000 requests with a skewed distribution (executed)
from functools import lru_cache
queries = [f"query number {i} about a delivery" for i in range(500)]
weights = 1 / np.arange(1, 501) ** 1.1; weights /= weights.sum()
stream = np.random.default_rng(0).choice(500, 2000, p=weights)
@lru_cache(maxsize=1024)
def predict(text): return int(run(model, [text]).argmax())
start = time.perf_counter()
for i in stream: predict(queries[i])
took = time.perf_counter() - start; info = predict.cache_info()
print(f"{info.hits} hits, {info.misses} misses, hit rate {info.hits / 2000:.1%}; {took:.1f} s instead of about {took / info.misses * 2000:.0f} s")

# %% use
The bug
# %% after:The bug | One probe, two checkpoints (executed)
for ckpt in ("bert-base-uncased", "bert-base-cased"):
    t = AutoTokenizer.from_pretrained(ckpt)
    for label, f in (("train", preprocess_train), ("serve", preprocess_serve)):
        print(f"{ckpt:18s} {label}: {' '.join(t.tokenize(f('EXCELLENT Service')))}")
