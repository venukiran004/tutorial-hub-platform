# %% 1 | Two newsgroups, tokenised (executed)
import re, time, math, numpy as np, torch, torch.nn as nn, torch.nn.functional as F
from collections import Counter
from sklearn.datasets import fetch_20newsgroups
cats = ["rec.sport.hockey", "sci.space"]
get = lambda part: fetch_20newsgroups(subset=part, categories=cats, remove=("headers", "footers", "quotes"), data_home="sk")
train, test = get("train"), get("test")
words = lambda doc: re.findall(r"[a-z']+", doc.lower())
counts = Counter(w for d in train.data for w in words(d))
vocab = {w: i for i, (w, _) in enumerate(counts.most_common(8000), 2)}                 # 0 = padding, 1 = unknown
def encode(docs, L=200):
    out = torch.zeros(len(docs), L, dtype=torch.long)
    for k, d in enumerate(docs):
        ids = [vocab.get(w, 1) for w in words(d)][:L]
        out[k, :len(ids)] = torch.tensor(ids, dtype=torch.long)
    return out
Xtr, Xte, ytr, yte = encode(train.data), encode(test.data), torch.tensor(train.target), torch.tensor(test.target)
print(f"classes {train.target_names}; train {len(Xtr)} documents, test {len(Xte)}")
print(f"vocabulary {len(vocab) + 2:,}; sequences padded or cut to 200; mean length {(Xtr != 0).sum(1).float().mean():.0f} tokens")

# %% 2 | Four encoders, eight epochs each (executed; a few minutes on a CPU)
class Recurrent(nn.Module):
    def __init__(self, cell, d=64, h=64):
        super().__init__()
        self.emb, self.rnn, self.fc = nn.Embedding(8002, d, padding_idx=0), cell(d, h, batch_first=True), nn.Linear(h, 2)
    def forward(self, x):
        n = (x != 0).sum(1).clamp(min=1)                         # packing refuses a length of zero
        packed = nn.utils.rnn.pack_padded_sequence(self.emb(x), n, batch_first=True, enforce_sorted=False)
        h = self.rnn(packed)[1]
        return self.fc((h[0] if isinstance(h, tuple) else h)[-1])
class Transformer(nn.Module):
    def __init__(self, d=64, safe=False, scale=True, final_norm=False):
        super().__init__()
        self.emb, self.safe, self.k = nn.Embedding(8002, d, padding_idx=0), safe, math.sqrt(d) if scale else 1.0
        pos, i = torch.arange(200)[:, None], torch.arange(0, d, 2)
        self.register_buffer("pe", torch.stack([torch.sin(pos / 10000**(i / d)), torch.cos(pos / 10000**(i / d))], -1).flatten(1))
        layer = nn.TransformerEncoderLayer(d, 4, 256, dropout=0.1, batch_first=True, norm_first=True)
        self.enc = nn.TransformerEncoder(layer, 2, norm=nn.LayerNorm(d) if final_norm else None, enable_nested_tensor=False)
        self.fc = nn.Linear(d, 2)
    def pool(self, x):
        h = self.enc(self.emb(x) * self.k + self.pe[:x.shape[1]], src_key_padding_mask=(x == 0))
        mask = (x != 0)[..., None].float()
        n = mask.sum(1).clamp(min=1.0) if self.safe else mask.sum(1)
        return (h * mask).sum(1) / n
    def forward(self, x): return self.fc(self.pool(x))
def run(make, lr=2e-3, epochs=8, warmup=0):
    torch.manual_seed(0)
    m = make(); opt = torch.optim.Adam(m.parameters(), lr=lr); start, step = time.perf_counter(), 0
    for _ in range(epochs):
        m.train()
        for b in torch.randperm(len(Xtr)).split(32):
            step += 1
            for g in opt.param_groups: g["lr"] = lr * min(1.0, step / warmup) if warmup else lr
            opt.zero_grad(); F.cross_entropy(m(Xtr[b]), ytr[b]).backward()
            nn.utils.clip_grad_norm_(m.parameters(), 1.0); opt.step()
    m.eval()
    with torch.no_grad(): p = torch.cat([m(x) for x in Xte.split(256)]).argmax(1)
    return (p == yte).float().mean().item(), (p == 0).float().mean().item(), sum(q.numel() for q in m.parameters()), time.perf_counter() - start
def table(models):
    for name, make in models:
        acc, _, n, secs = run(make)
        print(f"{name:12s} test accuracy {acc:6.1%}   {n:,} parameters   {secs:4.0f} s")
    print(f"always guessing the larger class: {yte.bincount().max() / len(yte):.1%}")
rnns = [("rnn", lambda: Recurrent(nn.RNN)), ("lstm", lambda: Recurrent(nn.LSTM)), ("gru", lambda: Recurrent(nn.GRU))]
table(rnns + [("transformer", lambda: Transformer())])

# %% 3 | Five hyperparameter settings for the transformer (executed)
for lr, epochs, warmup in ((2e-3, 8, 0), (3e-4, 8, 0), (3e-4, 30, 0), (3e-4, 30, 100), (1e-4, 40, 100)):
    acc, zero, _, _ = run(lambda: Transformer(), lr, epochs, warmup)
    print(f"lr={lr:.0e}, {epochs:2d} epochs, warm-up {warmup:3d} steps: accuracy {acc:.1%}, predicts class 0 for {zero:.1%} of the test set")

# %% 4 | Two architectural hypotheses, four combinations (executed)
for scale in (True, False):
    for norm in (False, True):
        acc, zero, _, _ = run(lambda: Transformer(scale=scale, final_norm=norm))
        print(f"embedding scaled by sqrt(d): {str(scale):5s}  final LayerNorm: {str(norm):5s}  accuracy {acc:.1%}, class 0 for {zero:.1%}")

# %% 5 | Look at the tensor instead: the pooled vector at initialisation (executed)
for scale in (True, False):
    torch.manual_seed(0); m = Transformer(scale=scale).eval()
    with torch.no_grad():
        tokens, pooled = m.emb(Xtr) * m.k, m.pool(Xtr)
    print(f"scaling {str(scale):5s}: embedding std {tokens[Xtr != 0].std():.3f}, pooled std across documents {pooled.std(0).mean():.3f}, rows that are not finite: {int((~pooled.isfinite()).any(1).sum())}")

# %% 6 | Which documents are they? (executed)
for name, X in (("train", Xtr), ("test ", Xte)):
    print(f"{name}: {int((X != 0).sum(1).eq(0).sum())} of {len(X)} documents have no tokens left after cleaning")
tiny = torch.tensor([[5, 6, 7], [5, 0, 0], [0, 0, 0]]); mask = (tiny != 0)[..., None].float()
print("mask sums:", mask.sum(1)[:, 0].tolist(), "  pooled:", (torch.ones(3, 3, 1) * mask).sum(1).div(mask.sum(1))[:, 0].tolist())

# %% 7 | The same four models with the guarded mean (executed)
table(rnns + [("transformer", lambda: Transformer(safe=True))])
