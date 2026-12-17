"""Lesson 10.7 — Project: A Transformer from Scratch, with Tests."""
from mk import CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson

C = Cells()
DATA = C.code("data.py: the date task from Lesson 3.10 (executed)", '''
import math, random, time, torch, torch.nn as nn, torch.nn.functional as F
from datetime import date, timedelta
random.seed(0); MONTHS = "january february march april may june july august september october november december".split()
def one():
    d = date(1950, 1, 1) + timedelta(days=random.randrange(27_000)); m = MONTHS[d.month - 1]
    return random.choice([f"{m} {d.day}, {d.year}", f"{d.day} {m[:3]} {d.year}", f"{m[:3]} {d.day} {d.year}", f"{d.day}.{d.month}.{d.year}"]), d.isoformat()
def pair(k): ps = [one() for _ in range(k)]; return "; ".join(p[0] for p in ps), " ".join(p[1] for p in ps)
chars = ["<pad>", "<s>", "</s>"] + sorted(set("abcdefghijklmnopqrstuvwxyz0123456789,.;- ")); cx = {c: i for i, c in enumerate(chars)}; enc = lambda s: [cx[c] for c in s] + [2]; dec = lambda ids: "".join(chars[i] for i in ids if i > 2)
train, test = ([pair(random.randint(1, 3)) for _ in range(n)] for n in (24_000, 600)); pad = lambda L: nn.utils.rnn.pad_sequence([torch.tensor(x) for x in L], batch_first=True)
def batch(ps): return pad([enc(a) for a, _ in ps]), pad([[1] + enc(b) for _, b in ps])
print(train[0], len(chars), "characters")
''')
ATT = C.code("attention.py (executed)", '''
class Attention(nn.Module):
    def __init__(self, d, h, scale=True): super().__init__(); self.h, self.scale = h, scale; self.q, self.k, self.v, self.o = (nn.Linear(d, d) for _ in range(4))
    def forward(self, x, mem=None, mask=None, cache=None):
        split = lambda t: t.unflatten(-1, (self.h, -1)).transpose(1, 2)                          # (batch, heads, length, size)
        q = split(self.q(x))
        if cache is not None and mem is not None and "k" in cache: k, v = cache["k"], cache["v"]  # cross-attention: the source never changes
        else:
            k, v = split(self.k(x if mem is None else mem)), split(self.v(x if mem is None else mem))
            if cache is not None:
                if mem is None and "k" in cache: k, v = torch.cat([cache["k"], k], 2), torch.cat([cache["v"], v], 2)
                cache["k"], cache["v"] = k, v
        s = q @ k.transpose(-2, -1) / (math.sqrt(k.shape[-1]) if self.scale else 1)
        if mask is not None: s = s.masked_fill(~mask, float("-inf"))
        self.w = s.softmax(-1); return self.o((self.w @ v).transpose(1, 2).flatten(2))
torch.manual_seed(0); a = Attention(32, 4); x = torch.randn(2, 7, 32); tri = torch.ones(7, 7, dtype=torch.bool).tril(); y = a(x, mask=tri); ref = nn.MultiheadAttention(32, 4, batch_first=True)
ref.in_proj_weight.data = torch.cat([a.q.weight, a.k.weight, a.v.weight]).detach(); ref.in_proj_bias.data = torch.cat([a.q.bias, a.k.bias, a.v.bias]).detach(); ref.out_proj.load_state_dict(a.o.state_dict())
print("shape", tuple(y.shape), "  weights", tuple(a.w.shape), f"  largest difference from PyTorch {(y - ref(x, x, x, attn_mask=~tri)[0]).abs().max():.1e}")
''')
MODEL = C.code("model.py: encoder, decoder, positions (executed)", '''
def sinusoid(n, d): p = torch.arange(n)[:, None] / 10_000 ** (torch.arange(0, d, 2) / d); return torch.stack([p.sin(), p.cos()], -1).flatten(1)
class Block(nn.Module):
    def __init__(self, d, h, cross, scale):
        super().__init__(); self.a = Attention(d, h, scale); self.c = Attention(d, h, scale) if cross else None; self.f = nn.Sequential(nn.Linear(d, 4 * d), nn.GELU(), nn.Linear(4 * d, d)); self.n = nn.ModuleList(nn.LayerNorm(d) for _ in range(3)); self.drop = nn.Dropout(.1)
    def forward(self, x, mask, mem=None, mm=None, cache=None):
        ca, cc = (cache.setdefault("a", {}), cache.setdefault("c", {})) if cache is not None else (None, None)
        x = x + self.drop(self.a(self.n[0](x), mask=mask, cache=ca))                              # pre-norm: normalise, transform, add
        if self.c: x = x + self.drop(self.c(self.n[1](x), mem, mm, cc))
        return x + self.drop(self.f(self.n[2](x)))
class Transformer(nn.Module):
    def __init__(self, V, d=96, h=4, n=2, pos=True, causal=True, scale=True):
        super().__init__(); self.e = nn.Embedding(V, d, padding_idx=0); self.enc = nn.ModuleList(Block(d, h, False, scale) for _ in range(n)); self.dec = nn.ModuleList(Block(d, h, True, scale) for _ in range(n)); self.ln = nn.ModuleList(nn.LayerNorm(d) for _ in range(2)); self.causal, self.d = causal, d
        self.register_buffer("p", sinusoid(256, d) * float(pos)); nn.init.normal_(self.e.weight, std=d ** -.5); self.e.weight.data[0] = 0
    def embed(self, x, at=0): return self.e(x) * math.sqrt(self.d) + self.p[at:at + x.shape[1]]
    def encode(self, x):
        m = (x != 0)[:, None, None]; h = self.embed(x)
        for b in self.enc: h = b(h, m)
        return self.ln[0](h), m
    def decode(self, y, mem, mm, caches=None, at=0):
        T = y.shape[1]; m = None if caches is not None else torch.ones(T, T, dtype=torch.bool, device=y.device).tril() if self.causal else torch.ones(T, T, dtype=torch.bool); h = self.embed(y, at)
        for i, b in enumerate(self.dec): h = b(h, m, mem, mm, None if caches is None else caches[i])
        return self.ln[1](h) @ self.e.weight.T                  # the output layer shares the embedding table
    def forward(self, x, y): return self.decode(y, *self.encode(x))
torch.manual_seed(0); net = Transformer(len(chars)); x, y = batch(train[:3]); print("source", tuple(x.shape), "target", tuple(y.shape), "logits", tuple(net(x, y).shape), f" parameters {sum(p.numel() for p in net.parameters()):,}")
''')
TEST = C.code("tests.py: check it before training it (executed)", '''
net.eval(); x, y = batch(test[:8])
def future():                                                   # changing a later target must not change an earlier output
    y2 = y.clone(); y2[:, 6:] = 5; return torch.allclose(net(x, y)[:, :6], net(x, y2)[:, :6], atol=1e-5) and not torch.allclose(net(x, y)[:, 6:], net(x, y2)[:, 6:], atol=1e-3)
def padding(): x2 = F.pad(x, (0, 9)); return torch.allclose(net(x, y), net(x2, y), atol=1e-5)
def order(): return not torch.allclose(net.encode(x[:, :5])[0].mean(1), net.encode(x[:, :5].flip(1))[0].mean(1), atol=1e-3)
def weights(): net(x, y); w = net.dec[0].a.w; return torch.allclose(w.sum(-1), torch.ones(w.shape[:-1])) and w.triu(1).abs().max() == 0
def overfit():
    torch.manual_seed(0); m = Transformer(len(chars)); o = torch.optim.Adam(m.parameters(), lr=1e-3)
    for _ in range(150): l = F.cross_entropy(m(x, y[:, :-1]).flatten(0, 1), y[:, 1:].flatten(), ignore_index=0); o.zero_grad(); l.backward(); o.step()
    return l.item() < .05
with torch.no_grad(): r = {f.__name__: bool(f()) for f in (future, padding, order, weights)}
r["overfit"] = overfit(); print(r); assert all(r.values())
''')
TRAIN = C.code("train.py (executed; your times will differ)", '''
@torch.no_grad()
def generate(m, ps, cached=True, limit=50):
    m.eval(); x, _ = batch(ps); mem, mm = m.encode(x); y = torch.ones(len(ps), 1, dtype=torch.long); c = [{} for _ in m.dec]
    for t in range(limit): o = m.decode(y[:, -1:], mem, mm, c, t) if cached else m.decode(y, mem, mm); y = torch.cat([y, o[:, -1].argmax(-1, keepdim=True)], 1)
    return [dec(r[:r.index(2)] if 2 in r else r) for r in y[:, 1:].tolist()]
def score(m, ps, **k): return sum(a == b for a, (_, b) in zip(generate(m, ps, **k), ps)) / len(ps)
def fit(epochs=5, data=train, lr=1e-3, **k):
    torch.manual_seed(0); random.seed(1); m = Transformer(len(chars), **k); o = torch.optim.AdamW(m.parameters(), lr=lr, betas=(.9, .98), weight_decay=.01); log, t0, T, i = [], time.time(), epochs * len(data) // 64, 0
    for _ in range(epochs):
        m.train(); order = sorted(range(len(data)), key=lambda j: len(data[j][0]) + random.random()); bs = [order[q:q + 64] for q in range(0, len(order), 64)]; random.shuffle(bs); tot = 0
        for b in bs:
            x, y = batch([data[j] for j in b]); l = F.cross_entropy(m(x, y[:, :-1]).flatten(0, 1), y[:, 1:].flatten(), ignore_index=0, label_smoothing=.05)
            for g in o.param_groups: g["lr"] = lr * min((i + 1) / 200, max(.02, (T - i) / T))
            o.zero_grad(); l.backward(); nn.utils.clip_grad_norm_(m.parameters(), 1.0); o.step(); i += 1; tot += l.item()
        log.append((tot / len(bs), score(m, test, cached=False)))
    return m, log, time.time() - t0
net, log, sec = fit(); [print(f"epoch {i}: loss {l:.3f}, whole string right {a:.3f}") for i, (l, a) in enumerate(log, 1)]; print(f"{sec:.0f} s")
t0 = time.time(); a = generate(net, test[:200], False); t1 = time.time(); b = generate(net, test[:200], True); t2 = time.time(); print(f"without cache {t1 - t0:.2f} s, with cache {t2 - t1:.2f} s, same output: {a == b}")
''')
ABL = C.code("ablations.py: remove one part at a time (executed)", '''
abl = {"complete": log}
for n, k in (("no positions", dict(pos=False)), ("no causal mask", dict(causal=False)), ("no division by sqrt(d)", dict(scale=False)), ("one head", dict(h=1)), ("one layer", dict(n=1))): abl[n] = fit(epochs=3, **k)[1]
abl["complete"] = fit(epochs=3)[1]
for n, l in abl.items(): print(f"{n:24} after 3 epochs: loss {l[-1][0]:.3f}   whole string right {l[-1][1]:.3f}")
''')
LOOK = C.code("look.py: what did cross-attention learn? (executed)", '''
src, gold = "march 5, 2024", "2024-03-05"; x, y = batch([(src, gold)])
with torch.no_grad(): net(x, y[:, :-1])
W = net.dec[-1].c.w[0]; s = src + "$"
for h in range(W.shape[0]): print(f"head {h}: " + "  ".join(f"{c}<-{s[int(W[h, i].argmax())]!r}" for i, c in enumerate(gold)))
avg = W.mean(0)
''')
C.data("w", "print(json.dumps({'src': src + '$', 'out': gold, 'w': [[round(v, 2) for v in r] for r in avg[:len(gold)].tolist()], 'abl': abl}))")
SOL = C.solution("solution.py", '''
four = [pair(4) for _ in range(200)]; print(f"4 dates, never seen in training: {score(net, four):.3f}")
lens = {k: [pair(k) for _ in range(200)] for k in (1, 2, 3)}; print({f"{k} dates": round(score(net, v), 3) for k, v in lens.items()})
mix = [pair(random.randint(1, 4)) for _ in range(24_000)]; m4, _, _ = fit(epochs=3, data=mix); print(f"after training with 4-date strings too: {score(m4, four):.3f}")
''', ["Strings with four dates are never right, and those with three already fall to 0.905 while one and two are perfect. The model has not learned *convert one date, then the next*. It has learned the task for the positions it saw. Sinusoidal codes do exist for later positions, but no weight was ever trained on them.", "Training with one to four dates brings four-date strings from 0.000 to 0.310 after three epochs. So the architecture can do it, and the data was the limit. Long strings are harder to get fully right, since 43 characters must all be correct; more epochs would help. Training data must cover the lengths you expect in use."])
C.run(timeout=14000)


K = C["w"]
out, src = K["out"], K["src"]; A = K["abl"]; ep = lambda k: [[i, v[1]] for i, v in enumerate(A[k], 1)]
ln = lambda k, tone: S(ep(k), tone, label=k, width=3, dots=True)
plot = PLOT("Remove one part at a time", "Share of 600 test strings that are right to the last character, after 1, 2 and 3 epochs.", [
    {"label": "complete", "series": [ln("complete", "good")], "note": f"**The complete model** has {A['complete'][-1][1]:.2f} of the strings right after three epochs, and is still rising."},
    {"label": "positions", "series": [ln("complete", "good"), ln("no positions", "warn")], "note": f"**Without positions** it reaches {A['no positions'][-1][1]:.2f}. The encoder sees a bag of characters, and *12* and *21* look the same."},
    {"label": "causal mask", "series": [ln("complete", "good"), ln("no positions", "warn"), ln("no causal mask", "violet")], "note": f"**Without the causal mask** not one string is right. The training loss, {A['no causal mask'][-1][0]:.3f}, is the *lowest* of all: the decoder copies the next character instead of working it out, and at generation time that character is not there."},
    {"label": "one layer", "series": [ln("complete", "good"), ln("no positions", "warn"), ln("no causal mask", "violet"), ln("one layer", "accent")], "note": f"**One layer instead of two** learns the task too, but slower: {A['one layer'][-1][1]:.2f} after three epochs."}],
    xlim=[.8, 3.2], ylim=[-.03, 1.25], xlabel="epoch", ylabel="strings right", hint="Four steps")
def att(hi, lab, note):
    W = K["w"]; n = range(len(W)); m = range(len(W[0]))
    return {"label": lab, "note": note, "rowLabels": list(out), "colLabels": [c.replace(" ", "␣") for c in src[:-1]] + ["end"], "cells": [[f"{v:.1f}" for v in r] for r in W], "good": [[a, b] for a in hi for b in m if W[a][b] >= .15], "dim": [[a, b] for a in n for b in m if W[a][b] < .05 or a not in hi]}
look = GRID("Where the decoder looks", "Rows: the output, top to bottom. Columns: the input *march 5, 2024* and the end marker. Mean over the four heads of the last layer, rounded to one decimal.", [
    att([0, 1, 2, 3], "the year", "**2024.** The decoder moves along the digits of the year at the end of the input, one step per character."),
    att([4, 5, 6, 7], "the month", "**-03-.** No digit 3 is in the input. The decoder reads the letters of *march* and turns the word into a number."),
    att([8, 9], "the day", "**05.** It looks at the space and the comma around the 5 to see that the day has one digit, writes a 0, and then copies the 5.")], hint="Three steps")
blocks = [
    H2("01", "brief", "The brief"),
    P("Build the encoder-decoder of *Attention Is All You Need* in plain PyTorch, small enough to train on a laptop in minutes. The task is date strings: `31.12.2017; aug 19 1953` must become `2017-12-31 1953-08-19`. It needs copying, reordering and a small translation, and every answer is exactly right or wrong."),
    TABLE(["File", "Job"], [["`data.py`", "one to three dates in four formats, 44 characters"], ["`attention.py`", "multi-head attention with masks and a cache, compared with PyTorch's"], ["`model.py`", "blocks, positions, encoder, decoder"], ["`tests.py`", "five tests that run **before** training"], ["`train.py`", "batches by length, warm-up, label smoothing, generation"], ["`ablations.py`", "take parts out and see what breaks"], ["`look.py`", "read the cross-attention"]]),
    DATA, H2("02", "attention", "Attention"),
    MATH("\\text{Attention}(Q, K, V) = \\text{softmax}\\left(\\frac{QK^\\top}{\\sqrt{d_k}} + M\\right) V", "M is 0 where reading is allowed and −∞ where it is not. Here d = 96 and there are 4 heads, so d_k = 24."),
    TABLE(["Tensor", "Shape", "Meaning"], [["`q`, `k`, `v`", "batch, heads, length, 24", "one small attention per head"], ["`s`", "batch, heads, target length, source length", "one score per pair"], ["`mask`", "broadcast to the shape of `s`", "True means *may read*"], ["output", "batch, length, 96", "heads joined, then one more linear layer"]]),
    ATT,
    P("With the same weights, our layer and `nn.MultiheadAttention` differ by about 10⁻⁷, which is rounding. Note that PyTorch's mask has the opposite meaning: there True means *may not read*, hence the `~tri`."),
    H2("03", "model", "The model"),
    DIAGRAM("flow", "Encoder and decoder", "Every block also has a feed-forward layer, two or three norms and a residual path around each part.", cols=4,
            nodes=[N("s", "source", "embedding × √d + position"), N("e", "encoder × 2", "self-attention, padding mask", tone="accent"), N("d", "decoder × 2", "causal self-attention, then cross-attention", tone="accent"), N("o", "logits", "times the embedding table, transposed", tone="good")], edges=[["s", "e"], ["e", "d"], ["d", "o"]]),
    MODEL,
    P("The norm comes **before** each part (*pre-norm*). The original paper put it after. Pre-norm trains more steadily and is the usual choice today. The output layer uses the embedding table again, which saves 44 × 96 weights here and many millions in a real model."),
    H2("04", "tests", "Test before you train"), TEST,
    TABLE(["Test", "The bug it catches"], [["`future`", "the causal mask is missing, reversed or shifted by one"], ["`padding`", "a longer neighbour in the batch changes the result"], ["`order`", "positions are not added, or added in the wrong place"], ["`weights`", "softmax over the wrong axis"], ["`overfit`", "any break between the input, the loss and the optimiser"]]),
    P("These tests take seconds. Without them, a wrong mask shows up as a strange result after training, or does not show up at all."),
    H2("05", "train", "Train"), TRAIN,
    P("The loss barely moves after epoch 3, from 0.425 to 0.390, while the share of fully correct strings goes from 0.83 to 0.975. Two reasons: label smoothing keeps the loss above zero even for a perfect model, and one wrong character spoils a whole string. Watch the metric you care about."),
    P("The **cache** stores keys and values of earlier steps, so each step computes one new row. Output is identical and generation is several times faster."),
    H2("06", "ablation", "What does each part do?"), ABL, plot,
    CALLOUT("trap", "The lowest loss, and a useless model", "The run without the causal mask has the best training loss of all six and gets nothing right. If a loss looks too good, suspect a leak first. The `future` test finds it in a second."),
    P("Two results go against the textbook. Without the division by √d_k the model is slightly **better** here, and one head does as well as four. With d_k = 24 the scores stay small, so the softmax does not saturate, and the task is simple. These parts pay off in larger models. A small experiment cannot prove that a part is useless, only that it is not needed here."),
    H2("07", "look", "What did it learn?"), LOOK,
    P("To write the year, the decoder looks at the year's digits, one after the other. To write the month *03*, it looks at the letters of *march*. Nobody gave it an alignment between source and target."),
    look,
    EX("Longer than anything it has seen", "advanced", 50, [
        "(a) Test the trained model on strings with **four** dates. It was trained on one to three. (b) Measure 1, 2 and 3 dates separately. (c) Train with four-date strings as well and test again."],
       ["Check that your output limit is long enough: four dates need 43 characters", "Report each length on its own line", "Explain the difference"],
       "Sinusoidal positions exist for any length. That does not mean the model has learned to use them.", SOL),
    CALLOUT("scenario", "The limit nobody looked at", "Our own first version of this exercise gave 0.000 for four dates, even after training on them. The cause was `generate`: it stopped at 36 characters and four dates need 43. With the right limit, the retrained model scores 0.310. The lesson applies to every sequence model you deploy. When a result is exactly zero, check the pipeline before you explain the model."),
]
L = lesson("10.7",
    lede="**Remove the causal mask and the training loss becomes the best of all, while not one output is right.** Build a Transformer from plain tensors, test it before training, and take it apart to see what each piece does.",
    objectives=["Write multi-head attention with masks and a cache", "Assemble an encoder-decoder", "Test masks and shapes before training", "Run and interpret ablations", "Find the limits of a trained model"],
    prerequisites=["4.7", "5.5"], blocks=blocks,
    takeaways=["Compare your layer with a trusted one, using the same weights.", "Write the mask tests first. They take seconds.", "A model that cannot overfit one batch has a bug.", "A loss that is too good often means a leak.", "Judge by the final metric. The loss can hide large differences.", "A key-value cache changes the speed, not the output.", "Ablations tell you about this model and this task only.", "Check output limits before you blame the model."],
    quiz=[Q("Without the causal mask, the training loss is the lowest of all runs. Why?", ["The model has fewer weights and trains faster", "The decoder can see the character it must predict", "The padding is counted as a correct prediction", "The learning rate suits this model better than the others"], 1, "The target, shifted by one, is the decoder's input. Without the mask each position can read the answer from its neighbour."),
          Q("What does the overfit test show?", ["That the model will do well on unseen strings", "That the training set contains no wrong labels", "That the model has too many weights for its task", "That data, loss and gradients are connected"], 3, "A correct model can memorise eight examples. If it cannot, something between the input and the weight update is broken."),
          Q("Why does the decoder keep the keys and values of earlier steps?", ["They do not change, so computing them again is wasted work", "They are needed to calculate the gradient in the next step", "They allow the decoder to see later characters in the output", "They replace the cross-attention to the source text entirely"], 0, "With a causal mask, earlier positions never depend on later ones. Their keys and values can be stored and reused."),
          Q("In this project one head works as well as four. What may you conclude?", ["Multi-head attention is not needed in Transformers", "The four heads have all learned exactly the same pattern", "Four heads bring no benefit for this model and task", "The implementation of the heads must contain a bug"], 2, "The result is about a small model on a simple task. Other tasks need to attend to several things at once.")],
    interview=[IQ("Beginner", "Why does a decoder need a causal mask?", "Links training in parallel with generation step by step.", "In training the whole target is given at once. Without the mask, each position could read the next word and would learn to copy it. At generation time the next word does not exist.", "**Likely follow-up:** *Does the encoder need one?* No, it may read the whole input. **Misconception:** that the mask is only for speed."),
               IQ("Intermediate", "How do you check your own Transformer before a long training run?", "Concrete tests, not *look at the loss*.", "I change a future token and check that earlier outputs stay the same, add padding and check that nothing changes, compare attention with a library layer, look at the loss at the start, which should be near the logarithm of the vocabulary size, and overfit a small batch.", "**Likely follow-up:** *What is that value for 44 characters?* About 3.8."),
               IQ("Advanced", "What are the trade-offs between pre-norm and post-norm?", "Gradient path, warm-up, final norm.", "In post-norm the residual sum passes through a norm in every layer, which makes deep models hard to start and needs careful warm-up. In pre-norm the residual path is free from input to output, so training is stable, and one final norm is added. Post-norm can be slightly better when it trains well.", "**Likely follow-up:** *What do current language models use?* Mostly pre-norm with RMSNorm."),
               IQ("Expert", "A model handles lengths seen in training and fails on longer ones. Where do you look?", "Pipeline first, then positions, then the algorithm learned.", "First the output limit and truncation. Then positions: learned tables have no entry, and sinusoidal ones exist but were never trained in combination with those contents. Relative schemes such as RoPE or ALiBi help to some degree. Last, the model may have learned a rule tied to the absolute place. Training with a mix of lengths, or with random offsets, is the most reliable cure.", "**Likely follow-up:** *How do you prove which it is?* Change one thing at a time, for instance shift all positions of a short input.")])
emit(L, "courses/nlp/lessons/10_projects/10.7.js", "Project: A Transformer from Scratch, with Tests")
