/* ============================================================================
   LESSON 3.8 — Attention
   ========================================================================= */
EC.receiveLesson({
  id: "3.8",

  lede: "**Attention removes the bottleneck by refusing to summarise.** Instead of compressing the source into one vector, keep every encoder state and let the decoder decide, at each output step, which of them to look at. The mechanism is three lines of arithmetic — score, softmax, weighted sum — and it turned out to be so much more useful than the recurrence it was bolted onto that within three years the recurrence was removed entirely.",

  objectives: [
    "Implement attention as score, softmax and weighted sum",
    "Distinguish Bahdanau's additive scoring from Luong's multiplicative",
    "Explain and measure why dot products are scaled by √d_k",
    "Show that self-attention is permutation-invariant and why positional encoding is needed",
    "Describe multi-head attention and what each head is for"
  ],

  prerequisites: ["3.7"],

  blocks: [

    { t: "h2", n: "01", text: "The mechanism", id: "mechanism" },

    {"kind": "flow", "title": "Attention in three steps, and what each one is", "caption": "Score every encoder state against the decoder's current state, normalise those scores to weights that sum to one, and take the **weighted average** of the encoder states. That is all of it. The output is a vector built freshly for every decoding step, which is why the fixed bottleneck disappears: nothing has to be summarised in advance.", "cols": 3, "nodes": [{"id": "q", "label": "Query: the decoder's state", "sub": "what am I looking for", "tone": "violet"}, {"id": "k", "label": "Score against every key", "sub": "one number per encoder position", "tone": "accent"}, {"id": "s", "label": "Softmax the scores", "sub": "weights that sum to 1", "tone": "accent"}, {"id": "v", "label": "Weighted average of the values", "sub": "the context vector", "tone": "good"}, {"id": "r", "label": "Rebuilt at every step", "sub": "nothing summarised in advance", "tone": "good"}, {"id": "n", "label": "No bottleneck", "sub": "every input position stays readable", "tone": "teal"}], "edges": [["q", "k"], ["k", "s"], ["s", "v"], ["v", "r"], ["r", "n"]], "t": "diagram", "id": "dg-3_8-01-0"},







    { t: "math", tex: "e_{ij} = \\text{score}(s_{i-1}, h_j) \\qquad \\alpha_{ij} = \\frac{\\exp(e_{ij})}{\\sum_k \\exp(e_{ik})} \\qquad c_i = \\sum_{j=1}^{T} \\alpha_{ij} h_j" },

    { t: "code", lang: "python", title: "The whole thing",
      code: `def attention(query, keys, values):
    scores = keys @ query                             # (seq_len,)
    scores = scores - scores.max()                    # numerical stability
    weights = np.exp(scores) / np.exp(scores).sum()   # (seq_len,)
    context = weights @ values                        # (hidden_dim,)
    return context, weights`,
      caption: "Subtracting the max before exponentiating changes nothing mathematically — softmax is shift-invariant — and prevents `exp` overflowing on large scores." },

    { t: "p", text: "Making the query exactly equal to encoder state 2, the mechanism should retrieve that state:" },

    /* program:1 */ { t: "code", lang: "python", title: "A query that matches one state (executed)", code: `import numpy as np, torch, torch.nn.functional as F
rng = np.random.default_rng(0)
states = rng.normal(size=(4, 32)) * 2.0                          # four encoder states
context, weights = attention(states[2], states, states)
print("attention weights:", weights.round(4).tolist(), f" sum {weights.sum():.6f}")
print(f"argmax = position {weights.argmax()}   max |context - state 2| = {np.abs(context - states[2]).max():.1e}")`,
      out: `attention weights: [0.0, 0.0, 1.0, 0.0]  sum 1.000000
argmax = position 2   max |context - state 2| = 0.0e+00` } /* end program:1 */,

    { t: "callout", kind: "mental", title: "Attention is soft dictionary lookup",
      body: [{ t: "p", text: "A dictionary matches a key exactly and returns one value. Attention scores the query against every key, turns those scores into a distribution, and returns a weighted blend of all the values. When one key matches strongly the weights collapse to one-hot and you get a hard lookup, as above. When several are relevant you get a genuine mixture. Once you see it this way the query/key/value naming stops being arbitrary jargon: the query is what you are looking for, the keys are what you match against, and the values are what you retrieve." }] },

    { t: "h2", n: "02", text: "Bahdanau and Luong", id: "variants" },

    {"kind": "compare", "title": "Bahdanau and Luong: additive against multiplicative", "caption": "Two scoring functions with the same job. Bahdanau's concatenates the query and key and passes them through a small network with its own learned weights; Luong's takes a dot product, optionally through one matrix. The dot product has no parameters and maps onto a matrix multiply, which is why it is the one that scaled — the transformer's attention is Luong's, scaled.", "columns": [{"title": "Bahdanau (additive)", "tone": "accent", "items": ["score = v' tanh(W[q; k])", "Its own learned weights", "Computed before the decoder's step", "More expressive per score", "Does not reduce to a matmul"]}, {"title": "Luong (multiplicative)", "tone": "good", "items": ["score = q' k, or q' W k", "No parameters in the dot form", "Computed after the decoder's step", "Cheaper, and batches as one matmul", "What the transformer uses, scaled"]}], "t": "diagram", "id": "dg-3_8-02-1"},







    { t: "math", tex: "\\underbrace{e_{ij} = v^{T}\\tanh(W_a s_{i-1} + U_a h_j)}_{\\text{Bahdanau, additive}} \\qquad\\qquad \\underbrace{e_{ij} = s_i^{T} W_a h_j}_{\\text{Luong, multiplicative}}" },

    { t: "table", head: ["", "Bahdanau (2014)", "Luong (2015)"],
      rows: [
        ["Scoring", "Additive — a small feed-forward net", "Multiplicative — a dot product"],
        ["Decoder state used", "`s_{i−1}`, the previous state", "`s_i`, the current state"],
        ["Parameters in the score", "`W_a`, `U_a`, `v`", "`W_a` only, or none for pure dot product"],
        ["Cost", "Slower — a tanh per pair", "Faster — one matrix multiply for all pairs"],
        ["Flexibility", "Higher — learned alignment function", "Lower, but sufficient in practice"]
      ] },

    { t: "p", text: "Luong's dot product won, for the reason that decides most such questions: it is one matrix multiplication for every query-key pair at once, which maps directly onto hardware built for matrix multiplication. Bahdanau's additive form requires a tanh per pair and cannot be batched as cleanly. The transformer uses the multiplicative form with one addition — scaling." },

    { t: "h2", n: "03", text: "Why divide by √d_k", id: "scaling" },

    {"kind": "trace", "title": "Why divide by the square root of d_k", "caption": "A dot product of two random d-dimensional vectors with unit-variance components has variance **d** — so as d grows the scores spread out, the softmax saturates, and its gradient goes to zero. Dividing by √d_k restores unit variance, which keeps the softmax in its responsive range. At d = 512 the unscaled standard deviation is 22.6, which is more than enough to make the softmax effectively a hard maximum.", "left": "d_k", "codeW": 130, "vars": ["sd of unscaled scores", "after / sqrt(d_k)", "softmax behaviour"], "steps": [{"code": "8", "state": ["2.83", "1.00", "responsive"], "tone": "good"}, {"code": "64", "state": ["8.00", "1.00", "already peaky unscaled"], "tone": "warn"}, {"code": "512", "state": ["22.63", "1.00", "effectively a hard max"], "changed": [0], "tone": "crit"}, {"code": "consequence", "state": ["gradient -> 0", "gradient preserved", ""], "tone": "violet"}], "t": "diagram", "id": "dg-3_8-03-2"},







    { t: "math", tex: "\\text{Attention}(Q, K, V) = \\text{softmax}\\!\\left(\\frac{QK^{T}}{\\sqrt{d_k}}\\right)V" },

    /* program:2 */ { t: "code", lang: "python", title: "Dot products grow with the dimension (executed)", code: `for d in (8, 64, 512):
    s = (rng.normal(size=(20_000, d)) * rng.normal(size=(20_000, d))).sum(1)
    print(f"d_k={d:4d}: standard deviation {s.std():6.2f}, after dividing by sqrt(d_k) {(s / np.sqrt(d)).std():.3f}")`,
      out: `d_k=   8: standard deviation   2.86, after dividing by sqrt(d_k) 1.012
d_k=  64: standard deviation   8.02, after dividing by sqrt(d_k) 1.003
d_k= 512: standard deviation  22.58, after dividing by sqrt(d_k) 0.998` } /* end program:2 */,

    { t: "p", text: "A dot product of two `d_k`-dimensional random vectors has standard deviation `√d_k`, so scores grow with dimension. Dividing by `√d_k` normalises that to 1 regardless. What that does to the softmax:" },

    /* program:3 */ { t: "code", lang: "python", title: "What that does to the softmax (executed, averaged over 1,000 random queries against 6 keys)", code: `def stats(scores):
    p = np.exp(scores - scores.max(1, keepdims=True)); p /= p.sum(1, keepdims=True)
    return p.max(1).mean(), -(p * np.log(p + 1e-30)).sum(1).mean()
for d in (8, 512):
    s = np.einsum("nd,nkd->nk", rng.normal(size=(1000, d)), rng.normal(size=(1000, 6, d)))
    for name, v in (("unscaled", s), ("scaled  ", s / np.sqrt(d))):
        m, e = stats(v)
        print(f"d_k={d:3d} {name}: largest weight {m:.3f}, entropy {e:.3f}   (uniform would be 0.167 and {np.log(6):.3f})")`,
      out: `d_k=  8 unscaled: largest weight 0.688, entropy 0.810   (uniform would be 0.167 and 1.792)
d_k=  8 scaled  : largest weight 0.413, entropy 1.474   (uniform would be 0.167 and 1.792)
d_k=512 unscaled: largest weight 0.961, entropy 0.095   (uniform would be 0.167 and 1.792)
d_k=512 scaled  : largest weight 0.417, entropy 1.474   (uniform would be 0.167 and 1.792)` } /* end program:3 */,

    { t: "callout", kind: "insight", title: "At d_k = 512 the unscaled softmax is saturated",
      body: [{ t: "p", text: "The largest weight averages **0.961** with entropy 0.095 — the distribution has collapsed onto a single position before any training has happened. A saturated softmax has a near-zero gradient, so the attention weights cannot be learned at all: whichever position happened to win at initialisation keeps winning. Scaling brings the largest weight to 0.417 and the entropy to 1.47, a usable distribution with real gradients. Notice this is the same failure mode as a saturated sigmoid from lesson 1.4, and the fix is the same idea — control the variance of what goes into the nonlinearity." }] },

    /* program:4 */ { t: "code", lang: "python", title: "Against PyTorch's built-in (executed)", code: `torch.manual_seed(0)
Q, K, V = (torch.randn(2, 5, 16) for _ in range(3))
mine = torch.softmax(Q @ K.transpose(-2, -1) / 16**0.5, dim=-1) @ V
print(f"max |difference| from F.scaled_dot_product_attention: {(mine - F.scaled_dot_product_attention(Q, K, V)).abs().max():.1e}")`,
      out: `max |difference| from F.scaled_dot_product_attention: 2.4e-07` } /* end program:4 */,

    { t: "h2", n: "04", text: "Self-attention and position", id: "self-attention" },

    {"kind": "flow", "title": "Self-attention has no idea what order the tokens were in", "caption": "Attention is a weighted average over a **set**: permute the inputs and the outputs permute identically, with no other change. That is a genuine problem for language, where word order is meaning, and it is why position has to be injected explicitly rather than inferred — a sinusoidal encoding, a learned embedding, or a rotation applied inside the attention itself.", "cols": 3, "nodes": [{"id": "a", "label": "Attention over a set", "sub": "a weighted average", "tone": "violet"}, {"id": "p", "label": "Permute the inputs", "sub": "outputs permute identically", "tone": "accent"}, {"id": "n", "label": "No notion of order at all", "sub": "which is fatal for language", "tone": "crit"}, {"id": "s", "label": "Sinusoidal encoding", "sub": "added; extrapolates in principle", "tone": "good"}, {"id": "l", "label": "Learned positional embedding", "sub": "simple; fixed maximum length", "tone": "good"}, {"id": "r", "label": "RoPE", "sub": "a rotation inside attention; relative", "tone": "good"}], "edges": [["a", "p"], ["p", "n"], ["n", "s"], ["n", "l"], ["n", "r"]], "t": "diagram", "id": "dg-3_8-04-3"},







    { t: "p", text: "In self-attention, `Q`, `K` and `V` are all projections of the *same* sequence — every position attends to every other, including itself. That gives a path of length 1 between any two positions, whatever the distance, which is the property lesson 3.3 identified as the key to long-range learning. It also creates a problem:" },

    /* program:5 */ { t: "code", lang: "python", title: "Shuffle the input and the output shuffles with it (executed)", code: `x, perm = torch.randn(1, 6, 16), torch.tensor([3, 0, 5, 1, 4, 2])
att = lambda t: F.scaled_dot_product_attention(t, t, t)
print(f"max |attention(x)[perm] - attention(x[perm])| = {(att(x)[:, perm] - att(x[:, perm])).abs().max():.1e}")`,
      out: `max |attention(x)[perm] - attention(x[perm])| = 4.8e-07` } /* end program:5 */,

    { t: "callout", kind: "crit", title: "Self-attention cannot see order at all",
      body: [{ t: "p", text: "Shuffle the input and the output is shuffled identically — the operation is **permutation-equivariant**, so it treats a sentence as a bag of tokens. 'Dog bites man' and 'man bites dog' produce the same set of representations. This is not a subtle weakness; it means self-attention alone cannot model language. Position must be injected separately, which is what positional encoding exists to do, and it is why every transformer has one." }] },

    { t: "math", tex: "PE_{(pos,\\,2i)} = \\sin\\!\\left(\\frac{pos}{10000^{2i/d_{model}}}\\right) \\qquad PE_{(pos,\\,2i+1)} = \\cos\\!\\left(\\frac{pos}{10000^{2i/d_{model}}}\\right)" },

    /* program:6 */ { t: "code", lang: "python", title: "Sinusoidal encoding and the similarity of positions (executed)", code: `def positional_encoding(n, d):
    pos, i = np.arange(n)[:, None], np.arange(0, d, 2)
    pe = np.zeros((n, d))
    pe[:, 0::2], pe[:, 1::2] = np.sin(pos / 10000**(i / d)), np.cos(pos / 10000**(i / d))
    return pe
pe = positional_encoding(64, 32); norms = np.linalg.norm(pe, axis=1)
print(f"shape {pe.shape}, {len(np.unique(pe.round(9), axis=0))} distinct rows, every row has length {norms.min():.4f} to {norms.max():.4f}")
for k in (1, 2, 4, 8, 16, 32):
    print(f"positions 0 and {k:2d}: cosine {pe[0] @ pe[k] / norms[0] / norms[k]:+.4f}")`,
      out: `shape (64, 32), 64 distinct rows, every row has length 4.0000 to 4.0000
positions 0 and  1: cosine +0.9571
positions 0 and  2: cosine +0.8581
positions 0 and  4: cosine +0.7288
positions 0 and  8: cosine +0.6576
positions 0 and 16: cosine +0.4953
positions 0 and 32: cosine +0.6016` } /* end program:6 */,

    { t: "callout", kind: "note", title: "The decay is not monotonic",
      body: [{ t: "p", text: "Similarity falls from 0.957 at a gap of 1 to 0.495 at 16 — and then **rises** to 0.602 at 32. Sinusoidal encoding is a sum of periodic functions, so similarity oscillates rather than decreasing cleanly; distant positions can look more alike than nearer ones. It is often described as decaying with distance, and over short ranges it does, but the description is loose. The constant norm across all positions is a genuinely useful property though — every position contributes equally to the dot products, with no position implicitly louder than another." }] },

    { t: "dl", items: [
      ["Sinusoidal", "Fixed, no parameters, extrapolates to lengths never seen in training. The original transformer."],
      ["Learned", "`nn.Embedding(max_len, d_model)` — flexible, but hard-capped at the training length. BERT, GPT."],
      ["RoPE", "Rotates query and key vectors by an angle proportional to position, so relative position falls out of the dot product naturally. LLaMA and most current models."]
    ] },

    { t: "h2", n: "05", text: "Multi-head attention", id: "multihead" },

    {"kind": "flow", "title": "Multi-head attention, and why it is not just a wider one", "caption": "A single attention head produces one weighted average, so it can attend to one thing per position. Splitting d into h heads lets the layer attend to several relationships **at once** — syntax in one head, coreference in another — and costs nothing extra, because each head works in d/h dimensions and the total arithmetic is unchanged.", "cols": 3, "nodes": [{"id": "o", "label": "One head", "sub": "one weighted average per position", "tone": "accent"}, {"id": "l", "label": "Can attend to one thing", "sub": "a single relationship", "tone": "warn"}, {"id": "s", "label": "Split d into h heads", "sub": "each of d/h dimensions", "tone": "good"}, {"id": "p", "label": "Several relationships at once", "sub": "in parallel", "tone": "good"}, {"id": "c", "label": "Concatenate, then project", "sub": "W_O mixes them back", "tone": "good"}, {"id": "f", "label": "Same total arithmetic", "sub": "the width is divided, not added", "tone": "teal"}], "edges": [["o", "l"], ["l", "s"], ["s", "p"], ["p", "c"], ["c", "f"]], "t": "diagram", "id": "dg-3_8-05-4"},







    { t: "math", tex: "\\text{MultiHead}(Q,K,V) = \\text{Concat}(\\text{head}_1, \\dots, \\text{head}_h)W^{O}, \\quad \\text{head}_i = \\text{Attention}(QW_i^{Q}, KW_i^{K}, VW_i^{V})" },

    { t: "p", text: "One attention operation produces one weighted average, so it can express one relationship per position. Multi-head runs `h` of them in parallel on separate learned projections of the same input and concatenates. With `d_k = d_model/h` the total cost is unchanged — you are partitioning the representation, not enlarging it. In practice different heads specialise: some track syntactic dependencies, some resolve coreference, some attend to adjacent positions." },

    { t: "callout", kind: "trap", title: "Leaving out the √d_k scaling",

      body: [

        { t: "p", text: "Without dividing scores by √d_k, dot products grow with dimension, the softmax saturates and gradients vanish. Small models train anyway, so the omission appears only when the dimension grows." },

        { t: "p", text: "Always scale scores by 1/√d_k, and check the attention entropy at initialisation." }

      ] },


    { t: "exercise", kind: "practice", title: "Implement attention and inspect it", difficulty: "advanced", minutes: 45,
      prompt: "Implement scaled dot-product attention and verify against `F.scaled_dot_product_attention` to 1e-6. Measure the entropy of the attention distribution with and without the √d_k scaling at d_k of 8, 64 and 512. Confirm permutation-equivariance by shuffling the input. Then add sinusoidal positional encoding and confirm the equivariance is gone. Finally, build a seq2seq model with and without attention and compare BLEU or accuracy on a copy or reversal task at source lengths 10, 20, 40 and 80.",
      requirements: [
        "Implement scaled dot-product attention and verify against F.scaled_dot_product_attention",
        "Measure attention entropy with and without scaling at d_k 8, 64 and 512",
        "Confirm permutation-equivariance, then show positional encoding removes it",
        "Compare seq2seq with and without attention at lengths 10 to 80"
      ],
      hints: [
        "Verify the softmax rows sum to 1 before comparing against PyTorch.",
        "Entropy is `−Σ p log p`; use it as a scalar summary of how peaked the distribution is.",
        "For the length sweep, plot both models' accuracy against length — the shapes differ, not just the values."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import math
import torch
import torch.nn as nn
import torch.nn.functional as F
torch.manual_seed(0)

def attention(q, k, v, scale=True, mask=None):
    s = q @ k.transpose(-2, -1)
    if scale: s = s / math.sqrt(q.shape[-1])
    if mask is not None: s = s.masked_fill(~mask, float("-inf"))
    w = s.softmax(-1)
    return w @ v, w

q, k, v = torch.randn(3, 2, 7, 16).unbind(0)
print(f"max diff vs F.scaled_dot_product_attention: {(attention(q, k, v)[0] - F.scaled_dot_product_attention(q, k, v)).abs().max():.1e}")

print("\\nd_k   scaled: max-w  entropy   unscaled: max-w  entropy   (10 keys, uniform entropy 2.30; mean of 500 queries)")
for d in [8, 64, 512]:
    q, k, v = torch.randn(500, 1, d), torch.randn(500, 10, d), torch.randn(500, 10, d)
    row = []
    for sc in [True, False]:
        w = attention(q, k, v, scale=sc)[1][:, 0]
        row += [w.max(-1).values.mean().item(), -(w * w.clamp_min(1e-12).log()).sum(-1).mean().item()]
    print(f"{d:<5} {row[0]:13.3f} {row[1]:8.3f} {row[2]:17.3f} {row[3]:8.3f}")

# Permutation equivariance, and how positional encoding breaks it
def sinusoid(T, d):
    pos = torch.arange(T)[:, None]; i = torch.arange(0, d, 2)
    pe = torch.zeros(T, d); pe[:, 0::2] = torch.sin(pos / 10000 ** (i / d)); pe[:, 1::2] = torch.cos(pos / 10000 ** (i / d)); return pe
x = torch.randn(1, 6, 16); perm = torch.randperm(6)
self_attn = lambda z: attention(z, z, z)[0]
print(f"\\nwithout PE: |f(Px) - P f(x)| = {(self_attn(x[:, perm]) - self_attn(x)[:, perm]).abs().max():.1e}")
pe = sinusoid(6, 16)
print(f"with PE:    |f(Px+PE) - P f(x+PE)| = {(self_attn(x[:, perm] + pe) - self_attn(x + pe)[:, perm]).abs().max():.1e}")

# Seq2seq copy task, with and without attention (GRU encoder/decoder, teacher forcing)
V, BOS = 12, 0
class S2S(nn.Module):
    def __init__(self, attn):
        super().__init__(); self.attn = attn; H = 64
        self.emb = nn.Embedding(V, 32); self.enc = nn.GRU(32, H, batch_first=True)
        self.dec = nn.GRU(32 + (H if attn else 0), H, batch_first=True); self.out = nn.Linear(H * (2 if attn else 1), V)
    def forward(self, src, tgt_in):
        mem, h = self.enc(self.emb(src)); logits = []
        ctx = torch.zeros_like(mem[:, :1])
        for t in range(tgt_in.shape[1]):
            e = self.emb(tgt_in[:, t:t + 1])
            o, h = self.dec(torch.cat([e, ctx], -1) if self.attn else e, h)
            if self.attn:
                ctx = attention(o, mem, mem)[0]; logits.append(self.out(torch.cat([o, ctx], -1)))
            else: logits.append(self.out(o))
        return torch.cat(logits, 1)
    @torch.no_grad()
    def generate(self, src):
        y = torch.full((src.shape[0], 1), BOS)
        for _ in range(src.shape[1]): y = torch.cat([y, self(src, y)[:, -1:].argmax(-1)], 1)
        return y[:, 1:]

print("\\nlength  no-attention  attention   (token accuracy, free-running copy)")
for L in [10, 20, 40, 80]:
    accs = []
    for use in [False, True]:
        torch.manual_seed(0); m = S2S(use); opt = torch.optim.Adam(m.parameters(), 3e-3)
        for _ in range(600):
            src = torch.randint(1, V, (32, L)); tin = torch.cat([torch.full((32, 1), BOS), src[:, :-1]], 1)
            loss = F.cross_entropy(m(src, tin).reshape(-1, V), src.reshape(-1)); opt.zero_grad(); loss.backward(); opt.step()
        src = torch.randint(1, V, (200, L)); accs.append((m.generate(src) == src).float().mean().item())
    print(f"{L:<7} {accs[0]:12.3f}  {accs[1]:9.3f}")`,
        out: `max diff vs F.scaled_dot_product_attention: 0.0e+00

d_k   scaled: max-w  entropy   unscaled: max-w  entropy   (10 keys, uniform entropy 2.30; mean of 500 queries)
8             0.309    1.946             0.619    1.085
64            0.317    1.931             0.867    0.351
512           0.310    1.943             0.951    0.116

without PE: |f(Px) - P f(x)| = 1.2e-07
with PE:    |f(Px+PE) - P f(x+PE)| = 1.6e+00

length  no-attention  attention   (token accuracy, free-running copy)
10             0.533      0.998
20             0.195      0.975
40             0.141      0.959
80             0.114      0.875`,
       
        notes: [
          { t: "p", text: "The entropy measurement is the one that makes the scaling argument concrete. Averaged over 500 random queries against ten keys, the unscaled softmax at d_k = 512 put a mean maximum weight of 0.951 on one key, with entropy 0.116 against a uniform 2.30 — effectively saturated at initialisation, so the gradient through the attention weights is close to zero and whichever position won at random keeps winning. Scaled, the same setup gives 0.310 and 1.94 at every d_k from 8 to 512, which is the point of dividing by √d_k: it makes the distribution's sharpness independent of the dimension. It is the same saturation failure as a sigmoid with large inputs, and the same fix: control the variance entering the nonlinearity." },
          { t: "p", text: "The length sweep is the point of the whole lesson. Without attention, accuracy should fall off sharply past twenty or thirty tokens as the fixed context vector saturates. With attention it should stay roughly flat, because nothing is being compressed — the decoder reads whichever encoder states it needs at each step. The two curves having *different shapes* rather than a constant offset is what tells you the bottleneck was the binding constraint." },
          { t: "p", text: "On positional encoding, it is worth plotting the similarity between position 0 and every other position rather than assuming it decays. I measured 0.957 at gap 1 falling to 0.495 at gap 16, then rising again to 0.602 at gap 32 — sinusoidal encodings oscillate because they are sums of periodic functions. The common description of 'decaying with distance' is only loosely true, and seeing the actual curve is more useful than the slogan." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: attention that saturated at large dimensions",
      body: [
        { t: "p", text: "**Symptom.** Increasing an attention model's key dimension made training slower and worse." },
        { t: "p", text: "**Mechanism.** The scores were not divided by √d_k. Larger dimensions produced larger dot products, the softmax saturated and its gradients vanished." },
        { t: "p", text: "**Fix.** Scores are scaled by 1/√d_k, and attention entropy at initialisation is part of the model test." }
      ] }
  ],

  takeaways: [
    "Attention is score, softmax, weighted sum — a soft dictionary lookup over all encoder states.",
    "With the query equal to an encoder state, weights collapse to one-hot on that position.",
    "Bahdanau scores additively using `s_{i−1}`; Luong multiplicatively using `s_i`. Multiplicative won on hardware efficiency.",
    "Dot products scale as `√d_k`: at d_k = 512 the unscaled softmax put an average of 0.961 on one key, with entropy 0.095 — nearly saturated.",
    "Scaling brings the largest weight back to 0.417 and entropy to 1.47, giving usable gradients.",
    "Self-attention is permutation-equivariant (verified to 4.8e-07), so positional encoding is mandatory.",
    "Sinusoidal encoding has constant norm but its similarity oscillates rather than decaying monotonically.",
    "Multi-head splits `d_model` across `h` heads, so multiple relationships are expressible at no extra cost."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "Why are attention scores divided by √d_k?",
      options: ["To normalise the output magnitude", "Large dot products saturate the softmax", "To make the weights sum to one", "To reduce the amount of computation"],
      answer: 1,
      why: "Measured at d_k = 512, unscaled scores gave an average largest softmax weight of 0.961 and entropy 0.095 — nearly saturated before training, so the attention weights cannot be learned. Scaling brings this to 0.417 and 1.47. The softmax already handles normalisation; this is specifically about gradient flow." },
    { stem: "What happens if you shuffle the input to a self-attention layer with no positional encoding?",
      options: ["The output is unchanged", "Shuffled the same way", "An error is raised", "The output becomes noise"],
      answer: 1,
      why: "Verified to 4.8e-07: attention(x)[perm] equals attention(x[perm]). Self-attention is permutation-equivariant, treating the sequence as a bag of tokens, so 'dog bites man' and 'man bites dog' give the same representations. Position must be injected separately." },
    { stem: "How does attention solve the seq2seq bottleneck?",
      options: ["It compresses the context vector better", "The decoder weights all encoder states", "It uses a much larger hidden size", "It processes the source in reverse"],
      answer: 1,
      why: "Nothing is compressed. The decoder computes a fresh context at every output step as a weighted sum over all encoder states, choosing what is relevant right now. That also gives a path of length 1 between any decoder step and any source position, which is what makes long sequences tractable." },
    { stem: "What does multi-head attention give you that single-head does not?",
      options: ["Lower computational cost overall", "Several relations per position", "Better numerical stability", "Support for longer sequences"],
      answer: 1,
      why: "One attention operation produces one weighted average, so one relationship per position. Multiple heads on separate projections can attend to different things at once — syntax, coreference, adjacency. With `d_k = d_model/h` the cost is unchanged, since the representation is partitioned rather than enlarged." }
  ] },

  interview: { title: "Interview", sub: "Attention questions", questions: [
    { level: "Core", q: "Explain the attention mechanism and why it was revolutionary.",
      strong: "Score, softmax, weighted sum over all encoder states — it removed the fixed-size bottleneck and gave O(1) path length.",
      answer: [{ t: "p", text: "At each decoder step you score the current decoder state against every encoder state, softmax those scores into weights that sum to one, and take the weighted sum of the encoder states as the context for that step. So instead of one fixed summary of the source, the decoder gets a fresh, query-dependent view every time it generates a token. That removed the bottleneck that limited seq2seq to twenty or thirty tokens. The deeper consequence is path length: there is now a direct connection between any decoder position and any source position, so gradient does not have to traverse the sequence step by step — which is the thing that made long-range dependencies learnable. It was revolutionary because that turned out to matter more than the recurrence it was attached to: within a few years attention was doing the work and the RNN was removed entirely." }] },
    { level: "Senior", q: "Why does self-attention need positional encoding?",
      strong: "It is permutation-equivariant — without positions it sees a bag of tokens.",
      answer: [{ t: "p", text: "Self-attention computes every output as a weighted sum over all inputs, and both the scores and the sum are symmetric in position. I have verified this directly: shuffling the input shuffles the output identically, to about 5e-07. So 'dog bites man' and 'man bites dog' produce the same set of representations, and the model literally cannot express word order. Positional encoding adds position-dependent information to each token's representation before attention sees it. The original transformer used sinusoids of different frequencies, which need no parameters and extrapolate beyond training lengths; BERT and GPT used learned embeddings, which are more flexible but capped at the training length; current models mostly use RoPE, which rotates queries and keys by an angle proportional to position so that relative position emerges from the dot product naturally. One thing worth knowing about sinusoidal encodings is that their similarity does not decay monotonically with distance — it oscillates, since they are sums of periodic functions." }] },
    { level: "Senior", q: "Compare Bahdanau and Luong attention, and say which the transformer uses.",
      strong: "Additive versus multiplicative scoring; the transformer uses scaled multiplicative.",
      answer: [{ t: "p", text: "Bahdanau's is additive: the score is `v^T tanh(W_a s + U_a h)`, a small feed-forward network over the concatenated states, using the *previous* decoder state. Luong's is multiplicative: the score is a dot product, optionally with a learned matrix in the middle, using the *current* decoder state. Bahdanau's is more flexible because the alignment function is learned, but Luong's is one matrix multiplication covering every query-key pair simultaneously, which maps directly onto hardware designed for matrix multiplication. That efficiency is why multiplicative won. The transformer uses the multiplicative form with one critical addition — dividing by the square root of the key dimension. Without it, dot products grow as √d_k and saturate the softmax: I measured an average largest attention weight of 0.961 over six keys at d_k = 512 before any training, which means near-zero gradient and attention weights that can never be learned." }] }
  ] }
});
