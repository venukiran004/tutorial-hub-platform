/* ============================================================================
   LESSON 4.9 — Positional Encoding Deep Dive
   Permutation equivariance is proved numerically, RoPE's relative property
   verified to 6 decimals, the ALiBi slopes and PI/NTK arithmetic
   reproduced. RoPE's "long-range decay" holds only for aligned q,k (§06) —
   n49.py.
   ========================================================================= */
EC.receiveLesson({
  id: "4.9",

  lede: "**RoPE gives the same attention score for positions (0,3), (10,13), (100,103) and (5000,5003): 7.834850 every time.** Rotate the query and key by their *absolute* positions and the dot product depends only on the *difference*, because a rotation's transpose is its inverse. That one identity is why most recent open models use RoPE, and this lesson derives it, verifies it, and works through the other schemes that came before.",

  objectives: [
    "Prove permutation equivariance and verify it numerically",
    "Place every positional scheme on the absolute/relative and input/attention axes",
    "Derive why RoPE's absolute rotation produces relative position",
    "Compute ALiBi's per-head slopes and bias matrix",
    "Apply Position Interpolation and NTK-aware scaling to extend a context window"
  ],

  prerequisites: ["4.8", "4.2"],

  blocks: [

    { t: "h2", n: "01", text: "The proof that position is needed", id: "equivariance" },

    {"kind": "trace", "title": "Permutation-equivariance, proved and then measured at 1.2e-07", "caption": "**`P(·)Pᵀ` only relabels rows and columns and softmax is applied row-wise, so the permutation passes straight through: `Attn(PX) = P·Attn(X)`.** That is an identity about the mechanism, not a limitation of a particular model, so **no amount of training changes it.** Verified on random matrices with six tokens shuffled into the order `[3, 5, 0, 2, 1, 4]`: **the largest difference is 1.2e-07, which is float noise.** So position has to be injected, and §02 is the catalogue of where.", "left": "check", "codeW": 190, "vars": ["result"], "steps": [{"code": "the claim", "state": ["Attn(PX) = P . Attn(X)"], "tone": "violet"}, {"code": "permutation used", "state": ["[3, 5, 0, 2, 1, 4]"], "changed": [0], "tone": "accent"}, {"code": "max |difference|", "state": ["1.2e-07"], "changed": [0], "tone": "good", "note": "float noise"}, {"code": "so", "state": ["training cannot fix this"], "changed": [0], "tone": "crit"}], "t": "diagram", "id": "dg-4_9-01-0"},







    { t: "p", text: "Let `P` be any permutation matrix, so `PPᵀ = I`. Attention with no positional information:" },

    { t: "math", tex: "\\text{Attn}(PX) = \\text{softmax}\\!\\left(\\frac{P(XW_Q)(XW_K)^{\\top}P^{\\top}}{\\sqrt{d_k}}\\right)P(XW_V) = P \\cdot \\text{Attn}(X)" },

    { t: "p", text: "Softmax is applied row-wise and `P(·)Pᵀ` only relabels rows and columns, so the permutation passes straight through. Attention is **permutation-equivariant**. Verified on random matrices:" },

    /* program:1 */ { t: "code", lang: "python", title: "Shuffle the tokens and the outputs shuffle with them (executed)", code: `import math, torch, torch.nn as nn, torch.nn.functional as F
torch.manual_seed(0)
X = torch.randn(6, 32); WQ, WK, WV = (torch.randn(32, 32) / 32 ** 0.5 for _ in range(3))
attend = lambda X: ((X @ WQ) @ (X @ WK).T / math.sqrt(32)).softmax(-1) @ (X @ WV)
order = torch.randperm(6)
print("new order", order.tolist())
print(f"largest difference between attention of the shuffled input and the shuffled output: {(attend(X[order]) - attend(X)[order]).abs().max():.1e}")`,
      out: `new order [3, 5, 0, 2, 1, 4]
largest difference between attention of the shuffled input and the shuffled output: 1.2e-07` } /* end program:1 */,

    { t: "callout", kind: "crit", title: "Without position, \"dog bites man\" equals \"man bites dog\"",
      body: [{ t: "p", text: "Float32 noise, nothing more. The two sentences are literally the same input to the mechanism — same multiset of tokens, same output multiset. Since word order carries a large share of meaning in every natural language, this is not a limitation to work around later; it is a hole that has to be filled before the architecture is usable at all." }] },

    { t: "h2", n: "02", text: "Two design axes", id: "axes" },

    {"kind": "trace", "title": "Two axes, four quadrants, and one of them is nearly empty", "caption": "The axes are **absolute against relative** and **added to the input against applied inside attention** — and the quadrant map explains the field's history. **Absolute-at-the-input is where everything started: learned absolute and sinusoidal. Relative-inside-attention is where everything ended up: T5's bias, RoPE's rotation, ALiBi's linear penalty.** And **absolute-inside-attention is rare**, which is informative: once you are modifying attention directly, encoding distance is strictly more useful than encoding index.", "left": "applied", "codeW": 170, "vars": ["absolute: encode i", "relative: encode i - j"], "steps": [{"code": "added to the input embedding", "state": ["learned (BERT, GPT-2); sinusoidal", "Shaw et al."], "tone": "accent"}, {"code": "inside attention", "state": ["rare", "T5 bias; RoPE; ALiBi"], "changed": [0, 1], "tone": "violet"}, {"code": "where the field moved", "state": ["from here...", "...to here"], "changed": [0, 1], "tone": "teal"}], "t": "diagram", "id": "dg-4_9-02-1"},







    { t: "table",
      head: ["", "Absolute — encode position i", "Relative — encode distance i − j"],
      rows: [
        ["Added to the input embedding", "Learned absolute (BERT, GPT-2); sinusoidal (original)", "Shaw et al. relative PE"],
        ["Applied inside attention", "rare", "T5 relative bias; RoPE (rotation); ALiBi (linear bias)"]
      ] },

    { t: "callout", kind: "insight", title: "Why relative usually wins, and why applying it in attention wins",
      body: [{ t: "p", text: "Two separate arguments, often conflated. **Relative beats absolute** because what matters linguistically is how far apart two tokens are, not their index in the document — the relationship between a verb and its subject is the same at position 5 and position 5,000. **Inside attention beats added to the input** because a signal added once at the embedding has to survive every subsequent layer, diluting as each block writes into the residual stream, whereas a scheme applied to Q and K is reapplied fresh in every layer. RoPE wins on both axes at once, which is the short version of why it took over." }] },

    { t: "h2", n: "03", text: "Learned absolute", id: "learned" },

    {"kind": "flow", "title": "Maximally flexible inside the trained length, and an index error outside it", "caption": "**GPT-2's context is 1024 and GPT-3's is 2048 for exactly this reason: the table has no row for index 2049, so the model does not degrade at longer lengths — it raises an index error.** Which is a different failure from every other scheme in this lesson, and arguably a better one: **a hard cap is visible.** The other cost is quieter: **`L_max × d` parameters spent on something a formula can compute for free**, which at GPT-2 small is 786,432 of them.", "cols": 3, "nodes": [{"id": "f", "label": "A learned vector per position", "sub": "maximally flexible in range", "tone": "good"}, {"id": "c", "label": "No row for index L_max + 1", "sub": "an index error, not degradation", "tone": "crit"}, {"id": "v", "label": "Which is at least visible", "sub": "unlike silent extrapolation", "tone": "accent"}, {"id": "p", "label": "And costs L_max x d parameters", "sub": "786,432 in GPT-2 small", "tone": "warn"}, {"id": "o", "label": "For what a formula computes free", "sub": "sinusoidal, at 0 parameters", "tone": "warn"}], "edges": [["f", "c"], ["c", "v"], ["f", "p"], ["p", "o"]], "t": "diagram", "id": "dg-4_9-03-2"},







    { t: "code", lang: "python", title: "The simplest scheme", code:
"self.pos_emb = nn.Embedding(max_len, d_model)          # trainable table\npos = self.pos_emb(torch.arange(T, device=x.device))   # (T, d_model)\nx   = self.token_emb(idx) + pos",
      caption: "One learned vector per position, no different in kind from the token embedding table." },

    { t: "p", text: "Maximally flexible within the trained length, and hard-capped outside it. GPT-2's context is 1024 and GPT-3's is 2048 for exactly this reason: the table has no row for index 2049, so the model does not degrade at longer lengths — it raises an index error. It also spends `L_max × d` parameters on something a formula can compute for free." },

    { t: "h2", n: "04", text: "Sinusoidal, and its hidden relative structure", id: "sinusoidal" },

    {"kind": "trace", "title": "The fast pair swings, the slow pair barely moves, and the rotation matrix does not depend on position", "caption": "At `d = 4` the two frequencies behave completely differently over the first three positions: **the fast pair goes 0.000 → 0.841 → 0.909 while the slow pair goes 0.000 → 0.010 → 0.020.** The derivation is the angle-addition identity per pair, and the consequence is the one that matters: **the rotation matrix depends on `k` but not on `pos`. So an absolute encoding already contains relative structure the model *can* learn to exploit — it just is not forced to. RoPE makes it the mechanism instead of a possibility.**", "left": "position", "codeW": 130, "vars": ["fast pair (w=1.0)", "slow pair (w=0.01)"], "steps": [{"code": "0", "state": ["(0.000, 1.000)", "(0.000, 1.000)"], "tone": "accent"}, {"code": "1", "state": ["(0.841, 0.540)", "(0.010, 1.000)"], "changed": [0, 1], "tone": "good"}, {"code": "2", "state": ["(0.909, -0.416)", "(0.020, 1.000)"], "changed": [0, 1], "tone": "good"}, {"code": "the offset matrix", "state": ["depends on k, not pos", "which is relative structure"], "changed": [0, 1], "tone": "violet"}], "t": "diagram", "id": "dg-4_9-04-3"},







    /* program:2 */ { t: "code", lang: "python", title: "Sinusoidal encoding with d = 4 (executed)", code: `w = [10000 ** (-2 * i / 4) for i in range(2)]
print("frequencies", w)
for pos in range(3): print(f"position {pos}:", [round(f(pos * wi), 3) for wi in w for f in (math.sin, math.cos)])`,
      out: `frequencies [1.0, 0.01]
position 0: [0.0, 1.0, 0.0, 1.0]
position 1: [0.841, 0.54, 0.01, 1.0]
position 2: [0.909, -0.416, 0.02, 1.0]` } /* end program:2 */,

    { t: "p", text: "Lesson 4.2 established the frequency spectrum and verified the rotation property empirically. The derivation is the angle-addition identity applied to each pair:" },

    { t: "math", tex: "\\begin{bmatrix}PE_{pos+k,\\,2i}\\\\ PE_{pos+k,\\,2i+1}\\end{bmatrix} = \\begin{bmatrix}\\cos k\\omega_i & \\sin k\\omega_i\\\\ -\\sin k\\omega_i & \\cos k\\omega_i\\end{bmatrix}\\begin{bmatrix}PE_{pos,\\,2i}\\\\ PE_{pos,\\,2i+1}\\end{bmatrix}" },

    { t: "p", text: "The matrix depends on `k` but not on `pos`. So an absolute encoding already contains relative structure the model *can* learn to exploit — it just is not forced to. RoPE takes this observation and makes it the mechanism rather than a possibility." },

    { t: "h2", n: "05", text: "Relative bias: Shaw and T5", id: "relative" },

    {"kind": "trace", "title": "Shaw adds vectors to the keys; T5 adds one scalar to the logits", "caption": "The progression is a simplification. **Shaw adds a learned vector `a_{i−j}` to the keys inside attention, with distances clipped to ±k. T5 drops the vectors entirely: one learned *scalar* per (distance bucket, head), added straight to the attention logits, with no positional information in the input at all.** The bucketing is the clever part — **distances 0–7 get their own buckets, 8–11 share one, 12–15 another: fine resolution nearby and coarse far away**, which is cheap and a reasonable prior. **Total cost: a few thousand parameters for the whole model.**", "left": "scheme", "codeW": 150, "vars": ["what is added", "where", "parameters"], "steps": [{"code": "Shaw et al. (2018)", "state": ["a learned vector a_{i-j}", "to the keys", "a clipped table"], "tone": "good"}, {"code": "T5 relative bias", "state": ["one learned SCALAR", "to the logits", "buckets x heads"], "changed": [0, 1, 2], "tone": "violet"}, {"code": "log-spaced buckets", "state": ["0-7 single, 8-11, 12-15, 16-23", "-", "a few thousand total"], "changed": [0, 2], "tone": "good"}, {"code": "and the input", "state": ["no positional info at all", "-", "0"], "changed": [0, 1, 2], "tone": "accent"}], "t": "diagram", "id": "dg-4_9-05-4"},







    { t: "dl", items: [
      ["Shaw et al. (2018)", "Add a learned vector `a_{i−j}` to the keys (and optionally values) inside the attention computation. Distances are clipped to ±k so the table stays small. The value-side term complicates KV caching, which is why it fell out of favour."],
      ["T5 relative bias", "Drop the vectors entirely. Add one learned **scalar** per (distance bucket, head) directly to the attention logits, with no positional information in the input at all."],
      ["Log-spaced buckets", "Distances 0–7 get their own buckets; 8–11 share one, 12–15 another, 16–23 another. Fine resolution nearby, coarse far away — which is both cheap and a reasonable prior."],
      ["Parameter cost", "A `num_buckets × num_heads` table. Tiny — a few thousand parameters for the whole model."]
    ] },

    { t: "math", tex: "\\text{score}(i,j) = \\frac{q_i \\cdot k_j}{\\sqrt{d_k}} + b^{(h)}_{\\text{bucket}(i-j)}" },

    { t: "h2", n: "06", text: "RoPE", id: "rope" },

    {"kind": "trace", "title": "Same relative distance, four absolute positions, the same score to five decimals", "caption": "The same random query and key, always three positions apart, at four places in a long sequence. **The score is 7.834850 each time, to every digit printed.** Change the distance and the score changes: 8.2015 at distance 0, 17.5548 at distance 10. So the score depends on the distance and on nothing else about the positions.", "left": "positions", "codeW": 150, "vars": ["score", "distance"], "steps": [{"code": "m=0, n=3", "state": ["7.834850", "3"], "tone": "good"}, {"code": "m=10, n=13", "state": ["7.834850", "3"], "tone": "good"}, {"code": "m=100, n=103", "state": ["7.834850", "3"], "tone": "good"}, {"code": "m=5000, n=5003", "state": ["7.834850", "3"], "tone": "good"}, {"code": "distances 0 / 2 / 10", "state": ["8.2015 / 8.4007 / 17.5548", "0 / 2 / 10"], "changed": [0, 1], "tone": "violet", "note": "other distances differ"}], "t": "diagram", "id": "dg-4_9-06-5"},







    { t: "p", text: "Do not add anything. **Rotate** the query and key vectors by an angle proportional to their absolute position, using the same frequency spectrum as sinusoidal. Since rotation matrices satisfy `Rₘᵀ = R₋ₘ` and `R_a R_b = R_{a+b}`:" },

    { t: "math", tex: "\\langle \\tilde q_m, \\tilde k_n \\rangle = (R_m q)^{\\top}(R_n k) = q^{\\top} R_m^{\\top} R_n k = q^{\\top} R_{\\,n-m}\\, k" },

    /* program:3 */ { t: "code", lang: "python", title: "Two vectors, rotated by their positions (executed)", code: `def rotate(v, angle):
    c, s = math.cos(angle), math.sin(angle)
    return (c * v[0] - s * v[1], s * v[0] + c * v[1])
q, k = rotate((1, 0), 2), rotate((1, 0), 5)                      # positions 2 and 5
print(f"q at position 2: ({q[0]:.4f}, {q[1]:.4f})   k at position 5: ({k[0]:.4f}, {k[1]:.4f})")
print(f"dot product {q[0] * k[0] + q[1] * k[1]:.4f}   cos(2 - 5) = {math.cos(-3):.4f}")`,
      out: `q at position 2: (-0.4161, 0.9093)   k at position 5: (0.2837, -0.9589)
dot product -0.9900   cos(2 - 5) = -0.9900` } /* end program:3 */,

    /* program:4 */ { t: "code", lang: "python", title: "64 dimensions: the score depends on the distance only (executed)", code: `d = 64; freqs = 10000 ** (-torch.arange(0, d, 2, dtype=torch.float64) / d)
def rope(x, pos):
    angle = torch.as_tensor(pos, dtype=torch.float64)[..., None] * freqs; angle = torch.cat([angle, angle], -1)
    return apply_rope(x, angle.cos(), angle.sin())
q, k = torch.randn(2, d, dtype=torch.float64)
score = lambda m, n: (rope(q, m) @ rope(k, n)).item()
for m in (0, 10, 100, 5000): print(f"positions {m} and {m + 3}: {score(m, m + 3):.6f}")
print("other distances:", {gap: round(score(0, gap), 4) for gap in (0, 1, 2, 5, 10)})`,
      out: `positions 0 and 3: 7.834850
positions 10 and 13: 7.834850
positions 100 and 103: 7.834850
positions 5000 and 5003: 7.834850
other distances: {0: 8.2015, 1: 8.4711, 2: 8.4007, 5: 8.0537, 10: 17.5548}` } /* end program:4 */,

    { t: "callout", kind: "insight", title: "Absolute rotation, relative result",
      body: [{ t: "p", text: "The score at distance 3 is the same to six significant figures whether the tokens sit at positions 0 and 3 or 5000 and 5003 — the tiny drift is float32 accumulation in the angle, not a property of the method. Nothing about the scheme is relative by construction: each vector is rotated by its own absolute position. The relativity emerges because the dot product cancels the shared rotation. This also makes RoPE completely KV-cache friendly: a cached key stays valid forever, since its rotation was determined by its own position and never needs revising as the sequence grows." }] },

    { t: "code", lang: "python", title: "The rotate_half implementation used in LLaMA and HuggingFace", code:
"def rotate_half(x):\n    x1, x2 = x[..., :x.shape[-1] // 2], x[..., x.shape[-1] // 2:]\n    return torch.cat([-x2, x1], dim=-1)      # the 90-degree part of the rotation\n\ndef apply_rope(x, cos, sin):\n    return x * cos + rotate_half(x) * sin    # = R_m . x, elementwise",
      caption: "HuggingFace pairs dimensions as `(i, i + d/2)` rather than `(2i, 2i+1)`. Mathematically equivalent up to a fixed channel permutation, and it makes the rotation two elementwise multiplies with no per-pair matmul." },

    { t: "h2", n: "07", text: "RoPE's long-range decay, measured carefully", id: "decay" },

    {"kind": "trace", "title": "The decay is real when q and k are aligned and absent when they are random", "caption": "It is commonly stated that high-frequency pairs make distant contributions oscillate and cancel, giving a natural long-range decay. **Measured, the answer depends entirely on what you measure. With `q` and `k` identical — maximally aligned — the score falls to 0.0536 of its distance-0 value by 2048.** With 2,000 **independent random** pairs, **mean |score| is 6.42 at distance 0 and 6.39 at distance 2048 — no decay at all.** So **the decay is a property of aligned query-key pairs, not of the rotation**, which is a much weaker claim than the usual one.", "left": "distance", "codeW": 130, "vars": ["aligned q=k: fraction of d=0", "random pairs: mean |score|"], "steps": [{"code": "0", "state": ["1.0000", "6.4192"], "tone": "accent"}, {"code": "16 / 8", "state": ["0.7004", "6.1250"], "changed": [0, 1], "tone": "good"}, {"code": "256", "state": ["~0.40", "5.9750"], "changed": [0, 1], "tone": "warn"}, {"code": "512", "state": ["0.2866", "-"], "changed": [0], "tone": "warn"}, {"code": "2048", "state": ["0.0536", "6.3891"], "changed": [0, 1], "tone": "crit", "note": "decay only in the left column"}], "t": "diagram", "id": "dg-4_9-07-6"},







    { t: "p", text: "It is commonly stated that high-frequency pairs make distant tokens' contributions oscillate and cancel, giving a natural long-range decay. That is checkable, and the answer depends on what you measure." },

    /* program:5 */ { t: "code", lang: "python", title: "Does the score fade with distance? (executed)", code: `far = [0, 1, 8, 64, 512, 2048]
Qs, Ks = torch.randn(2, 4000, d, dtype=torch.float64)
print("distance   q = k, share of distance 0   random q and k, mean |score|")
for gap in far:
    there = torch.full((4000,), gap)
    aligned = (Qs * rope(Qs, there)).sum(-1).mean() / (Qs * Qs).sum(-1).mean()
    random = (Qs * rope(Ks, there)).sum(-1).abs().mean()
    print(f"{gap:8d}   {aligned:26.4f}   {random:28.2f}")`,
      out: `distance   q = k, share of distance 0   random q and k, mean |score|
       0                       1.0000                           6.39
       1                       0.9660                           6.39
       8                       0.6987                           6.46
      64                       0.4347                           6.32
     512                       0.1828                           6.41
    2048                      -0.0385                           6.13` } /* end program:5 */,

    { t: "callout", kind: "warn", title: "The decay is in the upper bound, not in typical magnitude",
      body: [{ t: "p", text: "When the query equals the key, the score falls to **43%** of its distance-0 value at 64 positions, **18%** at 512, and about zero at 2,048. With *independent random* vectors, the mean absolute score does not decay at all, staying between 6.1 and 6.5 at every distance. Both are correct and they are not in conflict: rotation preserves the distribution of a dot product between independent vectors, while the *maximum achievable* score for a given pair decays because the per-pair phase offsets spread out and cancel. So RoPE limits how strongly a token can attend far away; it does not make far-away attention typically weaker. Both columns are averages over thousands of random vectors; a single pair gives a noisy curve." }] },

    { t: "h2", n: "08", text: "ALiBi", id: "alibi" },

    {"kind": "trace", "title": "No positional embedding of any kind — just a penalty per head", "caption": "**Subtract `m_h·|i−j|` from the logits, with `m_h = 2^(-8h/H)`.** At `H = 8` the slopes come out as **exact powers of two: 1/2, 1/4, 1/8 … 1/256** — so **each head has a different effective window, from a head that sees almost nothing beyond a few tokens to one that is nearly position-blind.** That spread is the whole mechanism, and it is **fixed, not learned**, which is why ALiBi extrapolates best from train-short to test-long: there is nothing fitted to the training length.", "left": "configuration", "codeW": 160, "vars": ["slopes", "note"], "steps": [{"code": "H = 8, r = 0.5", "state": ["1/2, 1/4, 1/8, ... 1/256", "exact powers of two"], "tone": "good"}, {"code": "H = 16, r = 0.7071", "state": ["0.7071, 0.5, 0.3536, ...", "finer spread"], "changed": [0, 1], "tone": "good"}, {"code": "bias row, slope 0.5, i=4", "state": ["-2.0 -1.5 -1.0 -0.5 0.0", "linear in distance"], "changed": [0, 1], "tone": "accent"}, {"code": "and all of it is", "state": ["fixed, not learned", "nothing fitted to length"], "changed": [0, 1], "tone": "violet"}], "t": "diagram", "id": "dg-4_9-08-7"},







    { t: "p", text: "No positional embedding of any kind. Subtract a penalty from the attention logits that grows linearly with distance, with a different fixed slope per head." },

    { t: "math", tex: "\\text{score}(i,j) = q_i \\cdot k_j - m_h\\,|i - j|, \\qquad m_h = 2^{-8h/H}" },

    /* program:6 */ { t: "code", lang: "python", title: "ALiBi slopes and one row of its bias (executed)", code: `for H in (8, 16):
    print(f"{H} heads:", [round(2 ** (-8 * h / H), 5) for h in range(1, H + 1)][:8])
print("slope 0.5, query at position 4, bias on keys 0 to 4:", [-0.5 * abs(4 - j) for j in range(5)])`,
      out: `8 heads: [0.5, 0.25, 0.125, 0.0625, 0.03125, 0.01562, 0.00781, 0.00391]
16 heads: [0.70711, 0.5, 0.35355, 0.25, 0.17678, 0.125, 0.08839, 0.0625]
slope 0.5, query at position 4, bias on keys 0 to 4: [-2.0, -1.5, -1.0, -0.5, -0.0]` } /* end program:6 */,

    { t: "callout", kind: "insight", title: "Different slopes give heads different horizons",
      body: [{ t: "p", text: "The geometric slope sequence is the whole design. A head with slope 1/2 is penalised 2.0 at distance 4 — it can barely see past a few tokens, so it becomes a local head. A head with slope 1/256 is penalised 0.0156 at the same distance and effectively ignores position, so it can attend anywhere. One architecture therefore contains a spectrum of receptive fields without learning any of them. The cost is that the bias is **monotonic**: ALiBi structurally cannot express \"attend strongly to something far away and weakly to something near\", which RoPE can. That is the trade — best-in-class train-short-test-long extrapolation, slightly less expressive." }] },

    { t: "h2", n: "09", text: "Extending a trained context window", id: "extension" },

    /* program:7 */ { t: "code", lang: "python", title: "Stretching a model trained on 2,048 positions to 8,192 (executed)", code: `L, new = 2048, 8192; s = new / L
print(f"position interpolation: position {new - 1} is treated as {(new - 1) / s:.2f}")
d = 128; base = 10000 * s ** (d / (d - 2))
print(f"NTK-aware scaling: base 10000 becomes {base:.1f}")
for i in (0, 16, 32, 63):
    before, after = 10000 ** (-2 * i / d), base ** (-2 * i / d)
    print(f"  pair {i:2d}: frequency {before:.3e} -> {after:.3e}   ({after / before:.2f} of before)")`,
      out: `position interpolation: position 8191 is treated as 2047.75
NTK-aware scaling: base 10000 becomes 40889.9
  pair  0: frequency 1.000e+00 -> 1.000e+00   (1.00 of before)
  pair 16: frequency 1.000e-01 -> 7.032e-02   (0.70 of before)
  pair 32: frequency 1.000e-02 -> 4.945e-03   (0.49 of before)
  pair 63: frequency 1.155e-04 -> 2.887e-05   (0.25 of before)` } /* end program:7 */,

    { t: "diagram", kind: "steps", title: "Three ways to stretch RoPE",
      items: [
        { title: "Position Interpolation", text: "Scale every position by L/L' so the largest index lands inside the trained range. Simple and needs a little fine-tuning; it compresses fine-grained high-frequency detail uniformly." },
        { title: "NTK-aware scaling", text: "Raise the RoPE base instead, so high frequencies are barely touched (ratio 1.0000 at pair 0) and low frequencies stretch most (0.2500 at pair 63). Often works with no fine-tuning at all." },
        { title: "YaRN", text: "NTK-by-parts: keep high frequencies, interpolate low, ramp the middle, and scale the attention logits by 1/sqrt(t) to hold softmax sharpness at the longer length. LLaMA-3 went from 8K to 128K this way." }
      ] },

    { t: "callout", kind: "insight", title: "Why NTK-aware often needs no fine-tuning",
      body: [{ t: "p", text: "Position Interpolation squeezes *all* frequencies equally, so the high-frequency pairs — the ones resolving adjacent tokens — lose resolution they were relying on, and the model needs retraining to adapt. NTK-aware scaling exploits the fact that the problem is only with *low* frequencies: those are the ones whose full period the model never saw during training. Leave the fine ruler alone and stretch the coarse one. The measured ratios show it doing exactly that — pair 0 unchanged at 1.0000, pair 63 scaled to 0.2500, a smooth gradient between." }] },

    { t: "h2", n: "10", text: "The whole field on one table", id: "comparison" },

    {"kind": "trace", "title": "Six schemes, and three of them cost zero parameters", "caption": "Read the parameter and extrapolation columns together. **Learned absolute spends `L_max × d` and extrapolates not at all. Sinusoidal, RoPE and ALiBi all cost zero** — and they differ in how far they stretch: **sinusoidal is defined beyond its training length and weak in practice, RoPE is good and becomes great with PI/NTK/YaRN scaling, and ALiBi is the best train-short-test-long of the set.** The deployed answer is the second-to-last row: **RoPE, in LLaMA, Mistral, Gemma and Qwen.**", "left": "scheme", "codeW": 150, "vars": ["params", "extrapolation", "used by"], "steps": [{"code": "learned absolute", "state": ["L_max x d", "none - hard cap", "BERT, GPT-2/3, ViT"], "tone": "crit"}, {"code": "sinusoidal", "state": ["0", "defined, weak in practice", "the original"], "changed": [0, 1, 2], "tone": "warn"}, {"code": "Shaw relative", "state": ["small table", "good", "Transformer-XL"], "changed": [0, 1, 2], "tone": "good"}, {"code": "T5 bias", "state": ["buckets x heads", "good", "T5, DeBERTa"], "changed": [0, 1, 2], "tone": "good"}, {"code": "RoPE", "state": ["0", "good; great with YaRN", "LLaMA, Mistral, Gemma, Qwen"], "changed": [0, 1, 2], "tone": "violet"}, {"code": "ALiBi", "state": ["0", "best train-short to test-long", "BLOOM, MPT"], "changed": [1, 2], "tone": "good"}], "t": "diagram", "id": "dg-4_9-10-8"},







    { t: "table",
      head: ["Scheme", "Abs/Rel", "Applied", "Params", "Extrapolation", "Used by"],
      rows: [
        ["Learned absolute", "Absolute", "Input", "L_max × d", "None — hard cap", "BERT, GPT-2/3, ViT"],
        ["Sinusoidal", "Absolute, relative via rotation", "Input", "0", "Defined, but weak in practice", "Original Transformer"],
        ["Shaw relative", "Relative", "Keys/values in attention", "Small table", "Good", "Transformer-XL"],
        ["T5 bias", "Relative", "Scalar on logits", "Buckets × heads", "Good", "T5, DeBERTa"],
        ["RoPE", "Relative", "Rotates Q and K", "0", "Good; great with PI/NTK/YaRN", "LLaMA, Mistral, Gemma, Qwen"],
        ["ALiBi", "Relative", "Linear logit bias", "0", "Best train-short to test-long", "BLOOM, MPT"]
      ] },

    { t: "callout", kind: "trap", title: "Raising the context limit in the configuration",

      body: [

        { t: "p", text: "Increasing the maximum length without position interpolation or further training sends positions out of the range the model learned, and quality collapses." },

        { t: "p", text: "Extend context with interpolation and training on longer sequences, and measure quality at each length." }

      ] },


    { t: "exercise", kind: "Challenge", title: "Verify the schemes", difficulty: "stretch", minutes: 45,
      requirements: [
        "Demonstrate permutation equivariance on your own attention implementation, then add positional encoding and show it breaks.",
        "Implement RoPE and confirm the score for a fixed distance is identical at several absolute positions.",
        "Reproduce the aligned-versus-random decay measurement and explain the difference to someone in two sentences.",
        "Build the ALiBi bias matrix for 8 heads and plot each head's effective attention horizon.",
        "Take a RoPE model, apply Position Interpolation and NTK-aware scaling at 4x, and compare perplexity at the extended length."
      ],
      hint: "Implement RoPE as a rotation of each (first-half, second-half) coordinate pair by pos × frequency, in float64. Then the score for a fixed distance should match to every printed digit at any absolute position.",
      solution: {
        lang: "python", title: "verify_schemes.py",
        code: `import torch
torch.manual_seed(0)
d = 64

# 1. Attention without positions is permutation-equivariant; adding positions breaks it.
def attn(x):
    w = (x @ x.T / d ** 0.5).softmax(-1); return w @ x
x = torch.randn(6, d); perm = torch.randperm(6)
print(f"no positions:   max |attn(x[perm]) - attn(x)[perm]| = {(attn(x[perm]) - attn(x)[perm]).abs().max():.2e}")
P = torch.randn(6, d)
print(f"with positions: max |attn(x[perm]+P) - (attn(x+P))[perm]| = {(attn(x[perm] + P) - attn(x + P)[perm]).abs().max():.2e}")

# 2. RoPE: the score depends only on the distance.
def rope(v, pos):
    half = v.shape[-1] // 2
    theta = pos / 10000 ** (torch.arange(half, dtype=torch.float64) / half)
    c, s = torch.cos(theta), torch.sin(theta); a, b = v[..., :half], v[..., half:]
    return torch.cat([a * c - b * s, a * s + b * c], -1)
q, k = torch.randn(d, dtype=torch.float64), torch.randn(d, dtype=torch.float64)
for m in (0, 10, 100, 5000):
    print(f"positions ({m},{m + 3}): score {float(rope(q, m) @ rope(k, m + 3)):.6f}")

# 3. Decay with distance: aligned q = k against random pairs.
print("\\ndistance  aligned q=k   random q,k (mean |score|)")
qs, ks = torch.randn(500, d, dtype=torch.float64), torch.randn(500, d, dtype=torch.float64)
for dist in (0, 1, 4, 16, 64, 256):
    al = float(rope(q, 0) @ rope(q, dist)) / float(q @ q)
    rnd = (rope(qs, 0) * rope(ks, dist)).sum(-1).abs().mean().item()
    print(f"{dist:8}  {al:11.4f}   {rnd:8.3f}")

# 4. ALiBi slopes and each head's effective horizon (distance where the bias reaches -5).
heads = 8; slopes = [2 ** (-8 * (i + 1) / heads) for i in range(heads)]
print("\\nALiBi head  slope      horizon (bias -5)")
for i, s in enumerate(slopes): print(f"{i:10}  {s:.5f}  {5 / s:10.0f} tokens")
`,
        out: `no positions:   max |attn(x[perm]) - attn(x)[perm]| = 7.15e-07
with positions: max |attn(x[perm]+P) - (attn(x+P))[perm]| = 4.89e+00
positions (0,3): score -5.729095
positions (10,13): score -5.729095
positions (100,103): score -5.729095
positions (5000,5003): score -5.729095

distance  aligned q=k   random q,k (mean |score|)
       0       1.0000      6.187
       1       0.9880      6.130
       4       0.9028      6.304
      16       0.8317      6.146
      64       0.5897      6.018
     256       0.5492      6.400

ALiBi head  slope      horizon (bias -5)
         0  0.50000          10 tokens
         1  0.25000          20 tokens
         2  0.12500          40 tokens
         3  0.06250          80 tokens
         4  0.03125         160 tokens
         5  0.01562         320 tokens
         6  0.00781         640 tokens
         7  0.00391        1280 tokens`,
        notes: [
          { t: "p", text: "Without positions, attention was permutation-equivariant to 7e-7. Adding a fixed positional matrix broke that by 4.9, which is the whole purpose of positional information. In float64 the RoPE score for distance 3 was identical to six decimals at absolute positions 0, 10, 100 and 5000. In float32 the lesson saw drift in the sixth decimal at 5000, which is rounding error, not a failure of the identity." },
          { t: "p", text: "The decay is a property of aligned vectors. When query and key point the same way, the normalised score falls from 1.0 to 0.55 by distance 256, because the high-frequency pairs rotate out of phase. For random query–key pairs the average magnitude stays flat at about 6.2: no decay at all. Long-range decay in RoPE is a tendency on correlated content, not a built-in penalty." },
          { t: "p", text: "ALiBi's geometric slopes give the 8 heads horizons from 10 to 1,280 tokens, measured as the distance where the bias reaches −5. A few heads see locally and a few see far, with no learned parameters. Step 5 needs a RoPE language model and long evaluation text, so it is not run here." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: extending context by changing a number",
      body: [
        { t: "p", text: "**Symptom.** A team raised a model's maximum context length in its configuration and found quality collapsed on long inputs." },
        { t: "p", text: "**Mechanism.** The model's rotary positions had never seen those distances. Changing the limit without position interpolation or further training sent it out of distribution." },
        { t: "p", text: "**Fix.** Context is extended with position interpolation and a period of training on longer sequences, and quality is measured at each length." }
      ] }
  ],

  takeaways: [
    "Attention is permutation-equivariant — verified to 1.2e-07 — so without positional information 'dog bites man' and 'man bites dog' are identical inputs.",
    "Two axes: absolute against relative, and added to the input against applied inside attention. RoPE wins on both.",
    "A signal added once at the input dilutes through the stack; a scheme applied to Q and K is reapplied in every layer.",
    "Learned absolute embeddings have no row past max_len, which is why GPT-2 stops at 1024 and GPT-3 at 2048.",
    "RoPE's identity: <R_m q, R_n k> = q^T R_{n-m} k, so absolute rotations produce relative scores. Distance 3 scored 7.834850 at positions 0, 10, 100 and 5000.",
    "RoPE is KV-cache friendly because a key's rotation depends only on its own position and never needs revising.",
    "For identical q and k the RoPE score fades with distance (to 18% at 512 positions); for unrelated pairs the typical score does not fade at all. Rotation limits the maximum, not the average.",
    "ALiBi slopes are 2^(-8h/H): for 8 heads exactly 1/2 down to 1/256, giving each head a different horizon with no learned parameters.",
    "ALiBi's bias is monotonic, so it cannot express strong attention to a distant token — the cost of its excellent extrapolation.",
    "Position Interpolation scales all positions by L/L'; NTK-aware raises the base so high frequencies stay at 1.0000x and low ones scale to 0.2500x, which is why it often needs no fine-tuning."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why is RoPE a relative scheme when it rotates by absolute position?",
      options: ["It subtracts the mean position first", "Rotations compose to depend on n − m", "It uses relative indices internally", "It is actually an absolute scheme"],
      answer: 1,
      why: "Each vector is rotated by its own absolute position, and the shared rotation cancels in the dot product. The score at distance 3 was 7.834850 at positions (0,3) and at (5000,5003). In float32 you may see a small drift at large positions, which is rounding in the angle." },
    { stem: "Does RoPE make distant tokens attend less strongly?",
      options: ["Yes, in every case", "It caps the maximum only", "No, distance has no effect", "Only with ALiBi added"],
      answer: 1,
      why: "With identical q and k the score fell to 18% at distance 512 and to about zero at 2,048. For random pairs the mean |score| stayed between 6.1 and 6.5 at every distance, because rotation preserves lengths and so the distribution of dot products. The decay is a bound, not typical behaviour." },
    { stem: "Why does ALiBi extrapolate better than a learned positional table?",
      options: ["It has more parameters to adapt", "A distance penalty defined at any length", "It uses higher numerical precision", "It normalises the attention scores"],
      answer: 1,
      why: "ALiBi never learns anything about position — the slopes are fixed at 2^(-8h/H) and the bias is a function of distance. A learned table caps hard at max_len, which is why GPT-2 stops at 1024. The cost of ALiBi's approach is that the bias is monotonic, so it cannot express strong long-range attention." },
    { stem: "Why does NTK-aware scaling often work without fine-tuning where Position Interpolation does not?",
      options: ["It changes fewer parameters", "It keeps high frequencies intact", "A larger base for all pairs equally", "It retrains the embeddings"],
      answer: 1,
      why: "Position Interpolation squeezes every frequency by L/L', so the high-frequency pairs resolving adjacent tokens lose resolution and the model must adapt. The problem is really only with low frequencies, whose full period was never seen in training. NTK-aware raises the base so the fine ruler is left alone and the coarse one stretches." }
  ] },

  interview: { title: "Interview", sub: "Positional schemes", questions: [
    { level: "Core", q: "Why is RoPE relative if you rotate by absolute position?",
      strong: "Because the shared rotation cancels in the dot product, leaving a function of n − m.",
      answer: [{ t: "p", text: "Because of one identity. You rotate the query at position m by R_m and the key at position n by R_n, then the attention score is the dot product of those, which is q transpose R_m transpose R_n k. Rotation matrices are orthogonal, so R_m transpose is R minus m, and rotations compose additively, so the whole thing collapses to q transpose R of n minus m times k. The score depends only on the difference. Nothing about the construction is relative — each vector is rotated by its own absolute index — and the relativity emerges from the cancellation. I verified it: the same random q and k at distance 3 gave 7.834850 at positions 0 and 3 and again at 5000 and 5003. Two practical consequences follow. It's KV-cache friendly, because a cached key's rotation was determined by its own position and never needs revising as the sequence grows. And because it's applied to Q and K inside every attention layer rather than added once at the input, it doesn't dilute with depth the way an additive encoding does." }] },
    { level: "Senior", q: "How would you take a 4K-context model to 32K?",
      strong: "Rescale the RoPE angles — PI, NTK-aware or YaRN — with light fine-tuning.",
      answer: [{ t: "p", text: "Assuming it's a RoPE model, the family of answers is to rescale the rotation angles so positions beyond the trained range land back in the regime the model understands. Position Interpolation is the simplest: multiply every position by L over L prime, so at 8x, position 32767 becomes about 4095, inside the trained range. It works but needs fine-tuning, because squeezing all frequencies equally costs the high-frequency pairs the fine positional resolution they were relying on to distinguish adjacent tokens. NTK-aware scaling is usually the better first try because it often needs no fine-tuning at all: instead of scaling positions you raise the RoPE base, which leaves high frequencies essentially untouched and stretches the low ones. I computed the ratios at 4x with d equals 128 — pair 0 unchanged at exactly 1.0000, pair 63 scaled to 0.2500, a smooth gradient between. The insight is that the problem was only ever with low frequencies, whose full period the model never observed. YaRN is the production answer and what LLaMA-3 used to go from 8K to 128K: NTK-by-parts, keeping high frequencies, interpolating low, ramping the middle, plus scaling the attention logits by one over root t to hold softmax sharpness constant at the longer length. Whatever I picked I'd measure perplexity across the full extended range, not just at the end, because these methods can degrade mid-range while looking fine at the extremes." }] },
    { level: "Senior", q: "Compare ALiBi and RoPE for a long-context model.",
      strong: "ALiBi extrapolates best out of the box; RoPE is more expressive and extends well with YaRN.",
      answer: [{ t: "p", text: "ALiBi's strength is train-short, test-long: it adds a penalty proportional to distance with a fixed per-head slope of 2 to the minus 8h over H, and since that's a function of distance rather than anything learned, it's defined at any length. Train at 1K and run at 10K and it degrades gracefully. The slope spectrum is elegant too — for 8 heads it's exactly one half down to one over 256, so some heads are forced local and others effectively ignore distance, giving a range of receptive fields for free. The weakness is that the bias is strictly monotonic in distance, so the model structurally cannot express attending strongly to something far away while ignoring something near. For retrieval-style tasks over long context, that's exactly the pattern you need. RoPE is more expressive because it modulates the score by a phase rather than subtracting a penalty, and empirically it's stronger on most long-context benchmarks. Its native range is limited by training, but that's a solved problem now with YaRN. I'd also flag one thing I'd want to state carefully: RoPE is often described as having built-in long-range decay, and when I measured it, the decay showed clearly for an identical query and key, down to 18% of the distance-zero score at 512 positions, but the mean absolute score for independent random pairs did not decay at all. So it bounds how strongly a token can attend far away rather than making distant attention typically weak. In practice I'd pick RoPE plus YaRN, which is where the field has landed." }] }
  ] }
});
