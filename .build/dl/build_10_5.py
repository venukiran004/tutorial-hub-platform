"""Lesson 10.5 — Project: A Small Language Model."""
from mk import (CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson)

C = Cells()
DATA = C.code("A corpus, split by document (executed)", '''
import math, re, numpy as np, torch, torch.nn as nn, torch.nn.functional as F
from collections import Counter
from sklearn.datasets import fetch_20newsgroups
groups = ["sci.space", "sci.med", "rec.autos", "sci.electronics"]
get = lambda part: fetch_20newsgroups(subset=part, categories=groups, remove=("headers", "footers", "quotes"), data_home="sk").data
def clean(d): return re.sub(r"[^a-z0-9 .,;:?!'()-]", "", re.sub(r"\\s+", " ", d.lower())).strip()
train_docs, test_docs = ([c for c in map(clean, get(p)) if len(c) > 200] for p in ("train", "test"))
cut = len(train_docs) // 10; val_docs, train_docs = train_docs[:cut], train_docs[cut:]
END = "|"; text = {k: END.join(v) + END for k, v in (("train", train_docs), ("val", val_docs), ("test", test_docs))}
chars = sorted(set("".join(text.values()))); stoi = {c: i for i, c in enumerate(chars)}; V = len(chars)
data = {k: torch.tensor([stoi[c] for c in v]) for k, v in text.items()}
for k, v in text.items(): print(f"{k:5s} {len(v):9,} characters")
print("vocabulary:", V, "characters")
''')
NGRAM = C.code("Baselines: counting (executed)", '''
def ngram_bits(n):
    """Bits per character of an n-gram model that falls back on shorter contexts."""
    tr, te = text["train"], text["test"][:100000]; counts = [Counter(tr[i:i + k] for i in range(len(tr) - k + 1)) for k in range(1, n + 1)]
    bits = 0.0
    for i in range(n, len(te)):
        p = 1 / V
        for k in range(1, n + 1):
            ctx = te[i - k + 1:i]; seen = counts[k - 2][ctx] if k > 1 else len(tr)
            p = (counts[k - 1][ctx + te[i]] + 5 * p) / (seen + 5)
        bits -= math.log2(p)
    return bits / (len(te) - n)
print(f"uniform guess: {math.log2(V):.2f} bits per character")
for n in (1, 2, 3, 5, 6, 9): print(f"{n}-gram:        {ngram_bits(n):.2f} bits per character")
''')
MODEL = C.code("A decoder-only transformer (executed)", '''
class Block(nn.Module):
    def __init__(self, d, heads, drop):
        super().__init__(); self.h, self.drop = heads, drop
        self.n1, self.n2, self.qkv, self.proj = nn.LayerNorm(d), nn.LayerNorm(d), nn.Linear(d, 3 * d), nn.Linear(d, d)
        self.mlp = nn.Sequential(nn.Linear(d, 4 * d), nn.GELU(), nn.Linear(4 * d, d), nn.Dropout(drop))
    def forward(self, x, cache=None):
        B, T, D = x.shape
        q, k, v = (t.view(B, T, self.h, D // self.h).transpose(1, 2) for t in self.qkv(self.n1(x)).chunk(3, -1))      # (B, heads, T, D / heads)
        if cache is not None:                                    # reuse the keys and values of earlier positions
            if "k" in cache: k, v = torch.cat([cache["k"], k], 2), torch.cat([cache["v"], v], 2)
            cache["k"], cache["v"] = k, v
        a = F.scaled_dot_product_attention(q, k, v, is_causal=T > 1, dropout_p=self.drop if self.training else 0.0)
        x = x + self.proj(a.transpose(1, 2).reshape(B, T, D)); return x + self.mlp(self.n2(x))
class GPT(nn.Module):
    def __init__(self, d=128, depth=3, heads=4, ctx=96, drop=0.1):
        super().__init__(); self.ctx = ctx
        self.tok, self.pos = nn.Embedding(V, d), nn.Embedding(ctx, d); self.blocks = nn.ModuleList(Block(d, heads, drop) for _ in range(depth))
        self.norm, self.head = nn.LayerNorm(d), nn.Linear(d, V, bias=False); self.apply(self.start)
        self.head.weight = self.tok.weight                       # one table, used for reading and for writing
    def start(self, m):
        if isinstance(m, (nn.Linear, nn.Embedding)): nn.init.normal_(m.weight, 0, 0.02)
        if isinstance(m, nn.Linear) and m.bias is not None: nn.init.zeros_(m.bias)
    def forward(self, i, caches=None, start=0):
        x = self.tok(i) + self.pos(torch.arange(start, start + i.shape[1]))
        for n, b in enumerate(self.blocks): x = b(x, caches[n] if caches else None)
        return self.head(self.norm(x))
torch.manual_seed(0); gpt = GPT().eval(); x = data["train"][:97][None]
print(f"{sum(p.numel() for p in gpt.parameters()):,} parameters; input {tuple(x[:, :-1].shape)} -> logits {tuple(gpt(x[:, :-1]).shape)}")
print(f"first loss {F.cross_entropy(gpt(x[:, :-1])[0], x[0, 1:]).item():.2f}; a uniform guess gives ln({V}) = {math.log(V):.2f}")
z = x.clone(); z[0, 60] = (z[0, 60] + 1) % V; d = (gpt(x[:, :-1]) - gpt(z[:, :-1])).abs().amax(2)[0]
print(f"change character 60: logits 0-59 move by {d[:60].max().item():.1e}, logit 60 by {d[60].item():.2f}")
''')
TRAIN = C.code("Training (executed; several minutes on a CPU)", '''
def batch(split, n=32):
    d = data[split]; w = torch.stack([d[k:k + 97] for k in torch.randint(0, len(d) - 97, (n,))]); return w[:, :-1], w[:, 1:]
@torch.no_grad()
def bits(split, size=100000):
    gpt.eval(); d = data[split][:size + 1]; n = (len(d) - 1) // 96; x, y = d[:n * 96].view(n, 96), d[1:n * 96 + 1].view(n, 96)
    return sum(F.cross_entropy(gpt(a).flatten(0, 1), b.flatten(), reduction="sum").item() for a, b in zip(x.split(64), y.split(64))) / y.numel() / math.log(2)
steps = 3000; opt = torch.optim.AdamW(gpt.parameters(), lr=2e-3, betas=(0.9, 0.95), weight_decay=0.05); log = []
sched = torch.optim.lr_scheduler.OneCycleLR(opt, 2e-3, total_steps=steps + 1, pct_start=0.05); torch.manual_seed(0)
for s in range(steps + 1):
    if s % 500 == 0: log.append([s, bits("train", 50000), bits("val", 50000)]); print(f"step {s:4d}: train {log[-1][1]:.2f}, validation {log[-1][2]:.2f} bits per character")
    gpt.train(); a, b = batch("train"); loss = F.cross_entropy(gpt(a).flatten(0, 1), b.flatten())
    opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_(gpt.parameters(), 1.0); opt.step(); sched.step()
final = bits("test"); print(f"test: {final:.2f} bits per character, perplexity {2 ** final:.1f}")
''')
C.data("log", "print(json.dumps([[r[0], round(r[1], 3), round(r[2], 3)] for r in log]))")
GEN = C.code("Generating text (executed)", '''
@torch.no_grad()
def generate(prompt, n=150, temperature=0.8, k=20, seed=0):
    gpt.eval(); g = torch.Generator().manual_seed(seed); i = torch.tensor([[stoi[c] for c in prompt]])
    for _ in range(n):
        z = gpt(i[:, -gpt.ctx:])[0, -1] / temperature; z[z < z.topk(k)[0][-1]] = -torch.inf
        i = torch.cat([i, torch.multinomial(z.softmax(0), 1, generator=g)[None]], 1)
    return "".join(chars[c] for c in i[0])
for t in (0.05, 0.8, 1.5): print(f"temperature {t}: {generate('the engine ', temperature=t)}")
''')
KV = C.code("A key-value cache: same answer, less work (executed)", '''
@torch.no_grad()
def greedy(prompt, n, cached):
    i = torch.tensor([[stoi[c] for c in prompt]]); caches = [{} for _ in gpt.blocks]; new, at, work = i, 0, 0
    for _ in range(n):
        if cached: z = gpt(new, caches, at); at += new.shape[1]; work += new.shape[1]
        else: z = gpt(i); work += i.shape[1]
        new = z[:, -1:].argmax(-1); i = torch.cat([i, new], 1)
    return i, work
(a, na), (b, nb) = greedy("the engine ", 80, False), greedy("the engine ", 80, True)
print("same text:", torch.equal(a, b)); print(f"positions computed: {na:,} without a cache, {nb} with one")
''')
SOL = C.solution("solution.py", '''
@torch.no_grad()
def bits_at(ctx):
    d = data["test"][:40001]; ends = torch.arange(96, len(d) - 1, 5); tot = 0.0       # the same targets for every context length
    for e in ends.split(256): tot += F.cross_entropy(gpt(torch.stack([d[k - ctx:k] for k in e]))[:, -1], d[e], reduction="sum").item()
    return tot / len(ends) / math.log(2)
for c in (1, 2, 4, 8, 16, 32, 64, 96): print(f"context {c:2d}: {bits_at(c):.2f} bits for the next character")
''', ["Only the last position has the whole context, so each window gives exactly one prediction.",
      "The targets are the same in every row, so the rows can be compared directly."])
C.run()
log = C["log"]
ng = 2.29
assert f"6-gram:        {ng}" in NGRAM["out"]
def lf(k, label, note, base=True):
    part = log[:k + 1]
    ser = [S([[a, b] for a, b, _ in part], "accent", label="train", width=2.2), S([[a, c] for a, _, c in part], "warn", label="validation", width=2.2)]
    if base:
        ser.append(S([[0, ng], [3000, ng]], "crit", label="6-gram on test text", dash=True, width=1.6))
    return {"label": label, "series": ser, "points": [{"x": a, "y": c, "tone": "warn", "r": 3} for a, _, c in part], "vars": f"step {part[-1][0]}: train {part[-1][1]:.2f}, validation {part[-1][2]:.2f}", "note": note}
trace = PLOT("The language model learning", "Bits per character, measured every 500 steps. Lower is better.", [
    lf(1, "first 500 steps", "**The quick wins.** It starts at the level of a uniform guess, about 5.6 bits. In 500 steps it learns which letters are common and which follow each other, and passes the 2-gram and 3-gram models or comes level with them.", base=False),
    lf(3, "1,500 steps", "**Slower progress.** Frequent words and endings appear. The dashed line is the target: a 6-gram model that only counts."),
    lf(6, "3,000 steps", "**Close, but not there.** Validation ends just above the 6-gram line. The gap to the training loss is small, so the model is limited by its size and training time, not by overfitting.")],
    xlim=[0, 3000], ylim=[1.8, 7], xlabel="training step", ylabel="bits per character", hint="Three steps")
blocks = [
    H2("01", "brief", "The brief"),
    P("GPT-style models do one thing: predict the next token, given everything before it. Here you build one that predicts the next **character**, train it on two million characters of real discussion posts, and test it against a method that only counts. The code has the same parts as a large model. The size is about a hundred thousand times smaller."),
    DATA,
    P("The split is by document, and the test documents come from a later period than the training ones. Characters keep the vocabulary at 48. Real models use subword tokens (covered in the NLP course), which make sequences several times shorter."),
    H2("02", "baseline", "The baseline: counting"),
    MATH("\\text{bits per character} = -\\frac{1}{N}\\sum_{t} \\log_2 p(x_t \\mid x_{<t}), \\qquad \\text{perplexity} = 2^{\\text{bits}}", "Average surprise. At 2 bits, the model is as unsure as if it chose between four equally likely characters."),
    NGRAM,
    P("An n-gram model looks at the last n − 1 characters and uses how often each character followed them in training. With five characters of context (n = 6) it needs only 2.29 bits. Longer contexts make it worse, since most of them never occurred in training. Remember that number."),
    H2("03", "model", "The model"),
    DIAGRAM("flow", "One prediction for every position", "B sequences of T characters, width 128.", cols=4,
            nodes=[N("i", "characters", "(B, T)", "violet"), N("e", "token + position", "(B, T, 128)", "accent"), N("b", "3 masked blocks", "(B, T, 128)", "good"), N("o", "logits", "(B, T, 48)", "teal")],
            edges=[["i", "e"], ["e", "b"], ["b", "o"], ["o", "i", "append one, repeat", "dashed"]]),
    MODEL,
    P("Two checks before training. The first loss is near ln 48, as it should be for a model that knows nothing. And changing character 60 leaves all earlier predictions exactly the same, so the **causal mask** works. Without that check a leak from the future looks like a wonderfully low loss."),
    H2("04", "train", "Training"), TRAIN, trace,
    P("On the same test text the transformer needs 2.36 bits, level with the 5-gram model and behind the 6-gram model's 2.29. **After all this work, counting still wins.** That is the honest result for 600,000 parameters and 3,000 training steps. The difference is in what happens next. Going from 6 to 9 characters made the counting model worse. The transformer's validation loss was still falling at the last step, and large models show how far that can go. At this size and budget, though, counting is better."),
    H2("05", "generate", "Generating text"), GEN,
    P("The **temperature** divides the logits. Near zero the model repeats its safest phrase again and again. At 0.8 it produces word-like text with some grammar and no meaning. At 1.5 the words fall apart. **Top-k** sampling keeps only the 20 most likely characters, which removes rare nonsense."),
    H2("06", "cache", "The key-value cache"), KV,
    P("Without a cache, each new character recomputes all the earlier positions. Their keys and values never change, because the mask stops them from seeing anything later. So store them and compute only the new position: 90 instead of 4,040 here, with the same text. Every serving system for language models does this. The price is memory, which grows with the length of the text."),
    CALLOUT("trap", "Learned positions end", "This model has 96 position vectors, so it cannot read position 97. `generate` therefore cuts the context to the last 96 characters. After that cut every position changes, so the cache would have to be rebuilt. Rotary position embeddings, used by most current models, encode *relative* distance and make this easier to handle."),
    EX("How much context does it use?", "advanced", 35, ["Give the model only the last 1, 2, 4, 8, … 96 characters before each target, and measure bits per character on the same targets every time. Where does the curve go flat?"],
       ["Use identical targets for every context length", "Score only the last position", "Say what the result means for the model"], "Build one window per target and take `logits[:, -1]`.", SOL),
    P("Going from 1 to 4 characters helps enormously. After 16 there is nothing more to gain. The model *can* look back 96 characters, but in this short training it has not learned to use them. A long context window does not mean that a model makes use of it."),
    CALLOUT("scenario", "The model that quoted its customers", "A company trains a small language model on support tickets and lets it suggest replies. One day it suggests a real customer's phone number. The ticket had been copied into the training data 40 times, and text that is repeated often is memorised. The team now removes duplicates, masks personal data before training, and searches generated text for long exact matches with the training set."),
]
L = lesson("10.5",
    lede="**Build a small GPT, train it on real text, and then compare it with a program that only counts letters.** Counting wins by a little, and understanding why teaches more about language models than an impressive sample would.",
    objectives=["Build a decoder-only transformer from its parts", "Prove that the causal mask does not leak", "Measure a language model in bits per character", "Control generation with temperature and top-k", "Explain and verify a key-value cache"],
    prerequisites=["4.5", "4.6"], blocks=blocks,
    takeaways=["A language model predicts the next token at every position at once.", "Bits per character and perplexity measure the same thing on different scales.", "Always include an n-gram baseline: here a 6-gram model was slightly better than the transformer.", "Test the mask by changing a later token and checking earlier outputs.", "Low temperature repeats itself, high temperature falls apart.", "A key-value cache gives the same output with far less computation.", "This model gained nothing from more than 16 characters of context."],
    quiz=[Q("A model scores 3 bits per character. What is its perplexity?", ["3", "8", "9", "1.5"], 1, "Perplexity is 2 to the power of the bits: 2³ = 8. The model is as unsure as if it chose between eight equally likely characters."),
          Q("You change the last input token and an earlier logit changes as well. What is wrong?", ["The learning rate has been set too high", "The causal mask lets the future through", "The embedding table is shared with the head", "Dropout is switched off during evaluation"], 1, "Earlier positions must not depend on later ones. With such a leak the training loss looks excellent and generation fails, because the future is not there."),
          Q("What does a key-value cache store?", ["The text that was generated before", "Keys and values of earlier positions", "The most frequent replies of the model", "The gradients of the attention layers"], 1, "Earlier positions cannot see later ones, so their keys and values stay fixed. Only the new token needs a forward pass, and it attends to the stored ones."),
          Q("The transformer loses narrowly to a 6-gram model. What is the fair conclusion?", ["Transformers do not work on characters", "At this size and training time, counting is better", "The n-gram model must have seen the test documents", "The evaluation should use generated samples in place of bits"], 1, "The result holds for this model, data and budget. A larger model or longer training may move ahead, and you would have to run that to claim it.")],
    interview=[IQ("Junior", "How does a GPT-style model generate text?", "Next-token distribution, sample, append, repeat.", "It reads the tokens so far and outputs a probability for every possible next token. One is chosen, by taking the most likely or by sampling, and appended to the input. Then it repeats. Temperature and top-k or top-p control how adventurous the choice is.", "**Likely follow-up:** *Why is training faster than generation?* In training all positions are predicted in parallel, because the correct previous tokens are known."),
               IQ("Mid", "Why does generation slow down without a KV cache?", "Recomputation, total cost, memory trade.", "Each new token would run the whole sequence through the model again, so the number of processed positions grows with the square of the length. The keys and values of old tokens never change under a causal mask, so I keep them and process only the new token. In my small model that was 90 positions in place of 4,040. The cost is memory for every layer, head and token, which is why serving systems use fewer key-value heads and manage that memory carefully.", "**Likely follow-up:** *Is the output identical?* Yes up to rounding. I test it with greedy decoding."),
               IQ("Senior", "You are asked to train a language model on company data. What do you ask and do first?", "Need, existing models, baselines, data governance, evaluation.", "I ask what task it should solve, since prompting or retrieval with an existing model often does it. If there is a real case, I compare in this order: existing model with prompting, retrieval, LoRA fine-tuning, and only then training from scratch, which rarely makes sense. Before any training I deal with the data: permission, personal data, duplicates and a split by time or customer. I define an evaluation on the real task, because lower perplexity does not guarantee better answers. And I keep simple baselines in the table. In a small project of mine a 6-gram model beat a transformer, and without the baseline nobody would have known.", "**Likely follow-up:** *How do you test for memorisation?* Prompt with the start of rare training texts and search outputs for long exact matches.")])
emit(L, "courses/dl/lessons/10_projects/10.5.js", "Project: A Small Language Model")
