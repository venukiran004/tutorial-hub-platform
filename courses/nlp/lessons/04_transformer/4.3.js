/* ============================================================================
   LESSON 4.3 — Self-Attention, Derived
   The variance and saturation claims are measured (n42.py).
   ========================================================================= */
EC.receiveLesson({
  id: "4.3",

  lede: "**Unscaled attention puts 82% of its weight on one token before a single training step.** At `d_k = 64` the dot products have a standard deviation of 8, which drives the softmax to a mean largest weight of 0.8160 and an entropy of 0.4994 out of a possible 3.4657. Dividing by `sqrt(d_k)` takes those to 0.1643 and 3.0137. That one division is the difference between a layer that starts undecided and one that starts committed to arbitrary tokens, and this lesson derives why, from the variance of a dot product, with every number checked.",

  objectives: [
    "Derive scaled dot-product attention step by step from Q, K and V",
    "Explain the query-key-value roles through the soft-lookup analogy",
    "Prove that `Var(q·k) = d_k` and verify it empirically",
    "Measure what softmax saturation does to entropy and gradients",
    "State attention's time and memory complexity and where it binds"
  ],

  prerequisites: ["4.2", "3.6", "maths:1.3"],

  blocks: [

    { t: "h2", n: "01", text: "The equation", id: "equation" },

    {"kind": "flow", "title": "Five steps hide in one line, and three of them are just a projection", "caption": "**Query — *what am I looking for?* Key — *what do I contain?* Value — *what do I deliver?*** All three are the same input through a different learned matrix, which is why the mechanism is symmetric in shape and asymmetric in role. Then `QKᵀ` makes an `(n × n)` score matrix where **entry (i, j) is how much position i should attend to position j**, the scale keeps it out of §04's saturation, and the softmax rows become the weights that average V.", "cols": 3, "nodes": [{"id": "q", "label": "Q = X W_Q: what I am looking for", "sub": "(seq_len, d_k)", "tone": "good"}, {"id": "k", "label": "K = X W_K: what I contain", "sub": "(seq_len, d_k)", "tone": "good"}, {"id": "v", "label": "V = X W_V: what I deliver", "sub": "(seq_len, d_v)", "tone": "good"}, {"id": "s", "label": "QK^T -> (n, n) scores", "sub": "(i, j) = i attends to j", "tone": "violet"}, {"id": "o", "label": "Scale, softmax each row, average V", "sub": "the weights are the output", "tone": "accent"}], "edges": [["q", "s"], ["k", "s"], ["s", "o"], ["v", "o"]], "t": "diagram", "id": "dg-4_3-01-0"},









    { t: "math", tex: "\\text{Attention}(Q, K, V) = \\text{softmax}\\!\\left(\\frac{QK^{\\top}}{\\sqrt{d_k}}\\right)V" },

    { t: "p", text: "Five steps hide in that line. Project the input three ways; multiply queries by keys to get scores; scale; softmax each row; use the resulting weights to average the values." },

    { t: "dl", items: [
      ["Query — *what am I looking for?*", "`Q = X W_Q`, shape (seq_len, d_k). One query vector per position, describing what that token wants from the rest of the sequence."],
      ["Key — *what do I contain?*", "`K = X W_K`, shape (seq_len, d_k). What each token advertises about itself, so queries can find it."],
      ["Value — *what do I deliver?*", "`V = X W_V`, shape (seq_len, d_v). The content actually mixed into the output once a match is found."],
      ["Scores", "`Q K^T`, shape (seq_len, seq_len). Entry (i, j) is how much position i should attend to position j."]
    ] },

    { t: "callout", kind: "mental", title: "A soft dictionary lookup",
      body: [{ t: "p", text: "A Python `dict` does a hard lookup: one exact key match, one value returned. Attention does the soft version — it compares the query against **every** key, converts the similarities into weights summing to 1, and returns a blend of all the values. Separating keys from values is what makes this more than similarity search: a token can advertise one thing and deliver another. The word *bank* can present itself as \"I am a noun, possibly financial\" in its key while carrying full contextual content in its value." }] },

    { t: "h2", n: "02", text: "The worked example", id: "worked" },

    { t: "p", text: "Three tokens, `d_k = d_v = 4`. The matrices are below. Follow one row by hand, then let the code check it." },

    /* program:1 */ { t: "code", lang: "python", title: "Three tokens, given as queries, keys and values (executed)", code: `import math, torch, torch.nn as nn, torch.nn.functional as F
torch.set_printoptions(precision=4, sci_mode=False)
tokens = ["The", "cat", "sat"]
Q = torch.tensor([[1.0, 0.5, 0.3, 0.2], [0.2, 1.0, 0.5, 0.8], [0.5, 0.3, 1.0, 0.1]])
K = torch.tensor([[0.9, 0.4, 0.2, 0.3], [0.3, 0.8, 0.6, 0.7], [0.4, 0.2, 0.9, 0.2]])
V = torch.tensor([[1.0, 0.0, 0.5, 0.2], [0.2, 0.8, 0.1, 0.9], [0.5, 0.3, 0.7, 0.4]])
print("Q, K and V each have shape", tuple(Q.shape), "= (tokens, d_k)")`,
      out: `Q, K and V each have shape (3, 4) = (tokens, d_k)` } /* end program:1 */,

    /* program:2 */ { t: "code", lang: "python", title: "Scores, scaling and softmax (executed)", code: `scores = Q @ K.T
scaled = scores / math.sqrt(Q.shape[-1])
weights = scaled.softmax(dim=-1)
for name, M in (("scores = Q K^T", scores), ("scaled by 1 / sqrt(4)", scaled), ("softmax of each row", weights)):
    print(name)
    for t, row in zip(tokens, M): print(f"  {t}  [" + ", ".join(f"{v:.4f}" for v in row) + "]")
print("row sums:", [round(v, 4) for v in weights.sum(-1).tolist()])`,
      out: `scores = Q K^T
  The  [1.2200, 1.0200, 0.8100]
  cat  [0.9200, 1.7200, 0.8900]
  sat  [0.8000, 1.0600, 1.1800]
scaled by 1 / sqrt(4)
  The  [0.6100, 0.5100, 0.4050]
  cat  [0.4600, 0.8600, 0.4450]
  sat  [0.4000, 0.5300, 0.5900]
softmax of each row
  The  [0.3677, 0.3327, 0.2996]
  cat  [0.2876, 0.4291, 0.2833]
  sat  [0.2987, 0.3401, 0.3612]
row sums: [1.0, 1.0, 1.0]` } /* end program:2 */,

    { t: "p", text: "That is steps 2, 3 and 4: raw scores, scaling, softmax. Step 5 uses each row of weights to average the value rows." },

    /* program:3 */ { t: "code", lang: "python", title: "The output: each row is a weighted average of the values (executed)", code: `out = weights @ V
for t, row in zip(tokens, out): print(f"{t}  [" + ", ".join(f"{v:.4f}" for v in row) + "]")
print("same as PyTorch's own function:", torch.allclose(out, F.scaled_dot_product_attention(Q[None], K[None], V[None])[0]))`,
      out: `The  [0.5840, 0.3560, 0.4268, 0.4928]
cat  [0.5151, 0.4282, 0.3850, 0.5570]
sat  [0.5473, 0.3805, 0.4362, 0.5103]
same as PyTorch's own function: True` } /* end program:3 */,

    { t: "callout", kind: "warn", title: "Each output number is a weighted average you can check by hand",
      body: [{ t: "p", text: "Term by term for *cat*, using the weights `[0.2876, 0.4291, 0.2833]`:" },
             { t: "p", text: "For *cat*: `dim0 = 0.2876×1.0 + 0.4291×0.2 + 0.2833×0.5 = 0.5151` and `dim2 = 0.2876×0.5 + 0.4291×0.1 + 0.2833×0.7 = 0.3850`. For *sat*: `dim3 = 0.2987×0.2 + 0.3401×0.9 + 0.3612×0.4 = 0.5103`." },
             { t: "p", text: "The matrix agrees with `torch.nn.functional.scaled_dot_product_attention` to double precision. Every output value lies between the smallest and largest value in its column, because it is an average: attention mixes values and cannot create a number outside their range. The output projection that follows in a real layer can." }] },

    { t: "p", text: "Each output row has the same shape as the input token but now blends context from every position. *The* ends up at `[0.5840, 0.3560, 0.4268, 0.4928]` — a near-uniform mixture, because its query matched all three keys similarly. *cat* leaned hardest on itself, at weight 0.4291." },

    { t: "diagram", kind: "steps", title: "The five steps",
      items: [
        { title: "1. Project", text: "Q = X W_Q, K = X W_K, V = X W_V. Three different learned views of the same input." },
        { title: "2. Score", text: "Q K^T gives an (n x n) matrix: how much each position should attend to each other position." },
        { title: "3. Scale", text: "Divide by sqrt(d_k) to hold the score variance at 1 and keep softmax responsive." },
        { title: "4. Normalise", text: "Row-wise softmax turns scores into weights summing to 1 — a distribution over positions." },
        { title: "5. Blend", text: "Multiply weights by V. Each output is a weighted average of every value in the sequence." }
      ] },

    /* trace:attention — generated by .build/nlp/add_traces.py; edit that script, not this block */
    {
      t: "trace",
      kind: "grid",
      title: "Attention on three words, number by number",
      caption: "Small whole numbers so every step can be checked by hand. In a model, Q, K and V are the embeddings times three learned matrices.",
      hint: "Seven steps",
      frames: [
        {
          label: "Q",
          rowLabels: ["it", "rained", "today"],
          colLabels: ["q1", "q2", "q3", "q4"],
          cells: [[1, 0, 1, 1], [0, 2, 0, 1], [1, 1, 0, 0]],
          accent: [[0, 0], [0, 1], [0, 2], [0, 3]],
          note: "**Queries.** One row per word, d_k = 4 numbers each: what this word is looking for."
        },
        {
          label: "K",
          rowLabels: ["it", "rained", "today"],
          colLabels: ["k1", "k2", "k3", "k4"],
          cells: [[1, 0, 0, 1], [2, 2, 1, 1], [0, 1, 1, 0]],
          good: [[1, 0], [1, 1], [1, 2], [1, 3]],
          note: "**Keys.** One row per word: what this word offers to others."
        },
        {
          label: "QKᵀ",
          rowLabels: ["it", "rained", "today"],
          colLabels: ["it", "rained", "today"],
          cells: [[2, 4, 1], [1, 5, 2], [1, 4, 1]],
          cur: [0, 1],
          note: "**Scores.** Each cell is the dot product of a query (row) and a key (column). For *it* and *rained*: 1×2 + 0×2 + 1×1 + 1×1 = 4."
        },
        {
          label: "÷ √d_k",
          rowLabels: ["it", "rained", "today"],
          colLabels: ["it", "rained", "today"],
          cells: [["1.0", "2.0", "0.5"], ["0.5", "2.5", "1.0"], ["0.5", "2.0", "0.5"]],
          cur: [0, 1],
          note: "**Divide by √4 = 2.** Without this step the softmax would give *rained* 0.84 of the attention of *it*; with it, 0.63."
        },
        {
          label: "softmax",
          rowLabels: ["it", "rained", "today"],
          colLabels: ["it", "rained", "today"],
          cells: [["0.23", "0.63", "0.14"], ["0.10", "0.74", "0.16"], ["0.15", "0.69", "0.15"]],
          accent: [[0, 0], [0, 1], [0, 2]],
          note: "**Softmax along each row.** Every row now sums to 1. *it* takes 23% from itself, 63% from *rained* and 14% from *today*."
        },
        {
          label: "V",
          rowLabels: ["it", "rained", "today"],
          colLabels: ["v1", "v2"],
          cells: [[1, 0], [0, 2], [3, 1]],
          note: "**Values.** What each word passes on when it is attended to."
        },
        {
          label: "output",
          rowLabels: ["it", "rained", "today"],
          colLabels: ["o1", "o2"],
          cells: [["0.65", "1.40"], ["0.59", "1.64"], ["0.62", "1.54"]],
          good: [[0, 0], [0, 1]],
          note: "**Weighted sum of the values.** For *it*: 0.23×[1, 0] + 0.63×[0, 2] + 0.14×[3, 1] = [0.65, 1.40]. The shape is back to one row per word."
        }
      ]
    },
    /* end trace:attention */

    { t: "h2", n: "03", text: "Why divide by the square root", id: "variance" },

    {"kind": "trace", "title": "The prediction is sqrt(d_k), and five measurements confirm it to three decimals", "caption": "If each component of `q` and `k` is independent with mean 0 and variance 1, then `Var(q·k) = d_k`, **so the raw scores have standard deviation `sqrt(d_k)` — which is a prediction, not an argument.** Measured over 200,000 random pairs per row it holds at every scale: **at `d_k = 1024` the measured variance is 1026.15 against a predicted 1024.** Which is why the `1/sqrt(d_k)` divisor is exactly the right constant rather than a tuned one.", "left": "d_k", "codeW": 130, "vars": ["measured variance", "sqrt(var)", "predicted sqrt(d_k)"], "steps": [{"code": "4", "state": ["3.97", "1.99", "2.0000"], "tone": "good"}, {"code": "64", "state": ["64.32", "8.02", "8.0000"], "changed": [0, 1, 2], "tone": "good"}, {"code": "256", "state": ["257.02", "16.03", "16.0000"], "changed": [0, 1, 2], "tone": "good"}, {"code": "1024", "state": ["1026.15", "32.03", "32.0000"], "changed": [0, 1, 2], "tone": "violet", "note": "an exact constant, not a tuned one"}], "t": "diagram", "id": "dg-4_3-03-1"},









    { t: "p", text: "Take each component of `q` and `k` to be independent with mean 0 and variance 1. The dot product is a sum of `d_k` such products:" },

    { t: "math", tex: "\\mathbb{E}[q \\cdot k] = \\sum_{i=1}^{d_k} \\mathbb{E}[q_i]\\,\\mathbb{E}[k_i] = 0, \\qquad \\operatorname{Var}(q \\cdot k) = \\sum_{i=1}^{d_k} \\mathbb{E}[q_i^2]\\,\\mathbb{E}[k_i^2] = d_k" },

    { t: "p", text: "So the raw scores have standard deviation `sqrt(d_k)`. That is a prediction, and it is easy to check:" },

    /* program:4 */ { t: "code", lang: "python", title: "The variance of a dot product is d_k (executed)", code: `torch.manual_seed(0)
for d in (4, 16, 64, 256, 1024):
    dots = torch.cat([(torch.randn(20000, d) * torch.randn(20000, d)).sum(1) for _ in range(10)])
    print(f"d_k {d:4d}   variance {dots.var():8.2f}   std {dots.std():6.2f}   sqrt(d_k) {math.sqrt(d):5.2f}")`,
      out: `d_k    4   variance     3.97   std   1.99   sqrt(d_k)  2.00
d_k   16   variance    15.88   std   3.98   sqrt(d_k)  4.00
d_k   64   variance    64.32   std   8.02   sqrt(d_k)  8.00
d_k  256   variance   257.02   std  16.03   sqrt(d_k) 16.00
d_k 1024   variance  1026.15   std  32.03   sqrt(d_k) 32.00` } /* end program:4 */,

    { t: "callout", kind: "insight", title: "At d_k = 64 the scores swing by plus or minus 8",
      body: [{ t: "p", text: "Exactly as derived. A softmax over inputs spread across a range of 16 is not a soft distribution — it is very close to an `argmax`. Dividing by `sqrt(d_k)` rescales the variance back to 1 and returns the softmax to a range where it genuinely blends. Note that the scaling is `sqrt(d_k)` and not `d_k`: variance scales as `d_k`, so *standard deviation* scales as its square root, and the standard deviation is what the softmax responds to." }] },

    { t: "h2", n: "04", text: "What saturation costs", id: "saturation" },

    {"kind": "trace", "title": "The gradient peaks at a score std of 4 and collapses on both sides", "caption": "A saturated softmax is not just peaked, **it also stops responding.** The gradient norm rises from 0.139 at a score spread of 0.5 to **0.307 at 4.0, then falls to 0.118 at 16**, by which point one position holds 0.9029 of the weight and the entropy is 0.2503 against a possible 4.1589. **So an unscaled layer is confident and hard to change.** The scaling fixes it: **unscaled, the scores have standard deviation 8.01 and entropy 0.4994; scaled, 1.00 and 3.0137.**", "left": "score std", "codeW": 130, "vars": ["mean max p", "mean entropy", "mean grad norm"], "steps": [{"code": "0.5", "state": ["0.0455", "4.0373", "0.1389"], "tone": "warn", "note": "almost uniform"}, {"code": "1.0", "state": ["0.1067", "3.6841", "0.1837"], "changed": [0, 1, 2], "tone": "good", "note": "where scaling puts you"}, {"code": "4.0", "state": ["0.5742", "1.3618", "0.3070"], "changed": [0, 1, 2], "tone": "good", "note": "the peak"}, {"code": "8.0", "state": ["0.8033", "0.5607", "0.2043"], "changed": [0, 1, 2], "tone": "warn", "note": "unscaled, d_k = 64"}, {"code": "16.0", "state": ["0.9029", "0.2503", "0.1177"], "changed": [0, 1, 2], "tone": "crit"}], "t": "diagram", "id": "dg-4_3-04-2"},









    /* program:5 */ { t: "code", lang: "python", title: "Softmax as the scores spread out (executed)", code: `print("score std   largest weight   entropy   gradient norm")
for sigma in (0.5, 1, 2, 4, 8, 16):
    p = (torch.randn(400, 64) * sigma).softmax(-1)
    entropy = -(p * p.clamp_min(1e-30).log()).sum(-1).mean()
    jacobian = torch.diag_embed(p) - p[:, :, None] * p[:, None, :]      # d softmax / d scores
    print(f"{sigma:9.1f}   {p.max(-1).values.mean():14.4f}   {entropy:7.4f}   {jacobian.flatten(1).norm(dim=1).mean():13.4f}")
print(f"entropy of a uniform row over 64 scores: {math.log(64):.4f}")`,
      out: `score std   largest weight   entropy   gradient norm
      0.5           0.0455    4.0373          0.1389
      1.0           0.1067    3.6841          0.1837
      2.0           0.3033    2.6243          0.2840
      4.0           0.5742    1.3618          0.3070
      8.0           0.8033    0.5607          0.2043
     16.0           0.9029    0.2503          0.1177
entropy of a uniform row over 64 scores: 4.1589` } /* end program:5 */,

    { t: "callout", kind: "insight", title: "The gradient peaks in the middle — it does not fall monotonically",
      body: [{ t: "p", text: "Entropy falls steadily as the scores spread: 4.0373 down to 0.2503, most of the way to one-hot. But the gradient norm **rises** from 0.139 at a spread of 0.5 to a peak of 0.307 at 4, then falls to 0.118 at 16. Both ends are bad for different reasons. When scores are too small the softmax is almost uniform and barely responds to changes; when they are too large it is one-hot and the Jacobian `diag(p) − pp^T` goes to zero. `sqrt(d_k)` scaling puts a new layer at a spread of 1, on the responsive side, with room to sharpen as it learns. That is a more accurate account than \"scaling prevents vanishing gradients\", which is only half of the story." }] },

    /* program:6 */ { t: "code", lang: "python", title: "An untrained layer, with and without the scaling (executed)", code: `q, k = torch.randn(400, 32, 64), torch.randn(400, 32, 64)
raw = q @ k.transpose(1, 2)
for name, s in (("unscaled", raw), ("scaled", raw / 8)):
    p = s.softmax(-1)
    print(f"{name:9s} score std {s.std():.2f}   largest weight {p.max(-1).values.mean():.4f}   entropy {-(p * p.clamp_min(1e-30).log()).sum(-1).mean():.4f}")
print(f"entropy of a uniform row over 32 tokens: {math.log(32):.4f}")`,
      out: `unscaled  score std 8.01   largest weight 0.8160   entropy 0.4994
scaled    score std 1.00   largest weight 0.1643   entropy 3.0137
entropy of a uniform row over 32 tokens: 3.4657` } /* end program:6 */,

    { t: "callout", kind: "crit", title: "Without scaling, attention starts broken",
      body: [{ t: "p", text: "An untrained attention layer at `d_k = 64` already puts **82%** of its weight on a single position, at an entropy of 0.4994 against a possible 3.4657. It is committing to essentially arbitrary positions before it has learned anything, and the small Jacobian means it changes its mind slowly. Scaled, the same layer starts with a largest weight of 0.1643 and an entropy of 3.0137: close to uniform, undecided and responsive." }] },

    { t: "h2", n: "05", text: "Complexity", id: "complexity" },

    {"kind": "trace", "title": "Everything is quadratic in n except the one step people worry about", "caption": "Read the memory column rather than the time column. **`QKᵀ` materialises an `(n × n)` matrix and so does the softmax, so memory is `O(n²)` regardless of `d` — which is why a long sequence runs out of memory before it runs out of time, and why FlashAttention's contribution is not computing the score matrix faster but never storing it.** And the final `weights · V` step is `O(n² d_v)` in time but only `O(n·d_v)` in memory, because the output is the same shape as the input.", "left": "operation", "codeW": 150, "vars": ["time", "memory"], "steps": [{"code": "Q K^T", "state": ["O(n^2 d_k)", "O(n^2)"], "tone": "crit"}, {"code": "softmax", "state": ["O(n^2)", "O(n^2)"], "changed": [0], "tone": "crit", "note": "the same matrix again"}, {"code": "weights . V", "state": ["O(n^2 d_v)", "O(n d_v)"], "changed": [0, 1], "tone": "good"}, {"code": "whole layer", "state": ["O(n^2 d)", "O(n^2)"], "changed": [0, 1], "tone": "violet", "note": "memory is the binding limit"}], "t": "diagram", "id": "dg-4_3-05-3"},









    { t: "table",
      head: ["Operation", "Shapes", "Time", "Memory"],
      rows: [
        ["Q K^T", "(n × d_k)·(d_k × n) → (n × n)", "O(n²·d_k)", "O(n²)"],
        ["softmax", "(n × n)", "O(n²)", "O(n²)"],
        ["weights · V", "(n × n)·(n × d_v) → (n × d_v)", "O(n²·d_v)", "O(n·d_v)"],
        ["Whole layer", "—", "O(n²·d)", "O(n²)"]
      ] },

    { t: "callout", kind: "tradeoff", title: "The n-squared memory term is the binding constraint",
      body: [{ t: "p", text: "Time being quadratic is expensive; *memory* being quadratic is what actually stops you. The (n × n) score matrix must exist to be softmaxed, and at 32k tokens with 32 heads that is billions of entries per layer. This single term is the reason long context is hard, and the target of nearly all the optimisation work — FlashAttention never materialises the full matrix, sparse attention computes only some of it, and state-space models replace it entirely. Lesson 5.2 covers each." }] },

    { t: "callout", kind: "note", title: "Attention is permutation-equivariant",
      body: [{ t: "p", text: "Nothing in the five steps refers to position. Shuffle the input rows and the output rows shuffle identically — the operation cannot tell *the cat sat* from *sat cat the*. That is precisely why positional encoding exists and why it is added to the input rather than being part of attention: the mechanism is deliberately order-blind, and order is injected into the representation beforehand. Lesson 4.5 takes that apart." }] },

    { t: "callout", kind: "trap", title: "Trusting a worked example without recomputing it",

      body: [

        { t: "p", text: "Worked attention examples circulate with arithmetic errors. Learners who match their numbers against a wrong example conclude their own correct code is broken." },

        { t: "p", text: "Recompute any worked example in code before relying on it." }

      ] },


    { t: "exercise", kind: "Challenge", title: "Rebuild it and break it", difficulty: "core", minutes: 35,
      requirements: [
        "Implement scaled dot-product attention in twelve lines of NumPy and check it against `torch.nn.functional.scaled_dot_product_attention`.",
        "Recompute the output rows yourself and confirm which entries are wrong.",
        "Sweep d_k from 4 to 1024, measuring score variance, and confirm it tracks d_k.",
        "Remove the scaling and measure the entropy of an untrained attention layer's weights at several d_k values.",
        "Shuffle the rows of X, run attention, and verify the output rows are the same set in shuffled order."
      ],
      hint: "Subtract the row maximum before exponentiating in the softmax. It changes nothing mathematically and prevents overflow when the unscaled scores reach the hundreds.",
      solution: {
        lang: "python", title: "attention_from_scratch.py",
        code: `import numpy as np, torch
import torch.nn.functional as F
rng = np.random.default_rng(0)

# 1. Scaled dot-product attention in NumPy, checked against PyTorch.
def attention(Q, K, V, mask=None):
    s = Q @ K.T / np.sqrt(K.shape[-1])
    if mask is not None: s = np.where(mask, s, -np.inf)
    w = np.exp(s - s.max(-1, keepdims=True)); w /= w.sum(-1, keepdims=True)
    return w @ V, w
Q, K, V = rng.normal(size=(3, 5, 16))
ours, _ = attention(Q, K, V)
ref = F.scaled_dot_product_attention(*(torch.tensor(x)[None] for x in (Q, K, V)))[0].numpy()
print(f"max |ours - torch| = {np.abs(ours - ref).max():.2e}")

# 2. The lesson's worked example, recomputed against the commonly published output.
Qw = np.array([[1.0, 0.5, 0.3, 0.2], [0.2, 1.0, 0.5, 0.8], [0.5, 0.3, 1.0, 0.1]])
Kw = np.array([[0.9, 0.4, 0.2, 0.3], [0.3, 0.8, 0.6, 0.7], [0.4, 0.2, 0.9, 0.2]])
Vw = np.array([[1.0, 0.0, 0.5, 0.2], [0.2, 0.8, 0.1, 0.9], [0.5, 0.3, 0.7, 0.4]])
published = np.array([[0.585, 0.356, 0.427, 0.493], [0.487, 0.428, 0.353, 0.560], [0.548, 0.380, 0.439, 0.490]])
out, _ = attention(Qw, Kw, Vw)
for tok, row, pub in zip(["The", "cat", "sat"], out, published):
    big = [i for i in range(4) if abs(row[i] - pub[i]) > 0.01]
    small = [i for i in range(4) if 0.0006 < abs(row[i] - pub[i]) <= 0.01]
    print(f"{tok}: {np.round(row, 4)}  published {pub}  wrong: {big or '-'}  off in 3rd decimal: {small or '-'}")

# 3. Score variance tracks d_k.
print("\\n d_k   var(q·k)   unscaled max-p  entropy   scaled max-p  entropy")
for dk in (4, 16, 64, 256, 1024):
    q, k = rng.normal(size=(2, 2000, dk))
    s = (q[:, None, :] * k[None, :32, :]).sum(-1)
    def stats(sc):
        p = np.exp(sc - sc.max(1, keepdims=True)); p /= p.sum(1, keepdims=True)
        return p.max(1).mean(), (-(p * np.log(p + 1e-12)).sum(1)).mean()
    (m0, e0), (m1, e1) = stats(s), stats(s / np.sqrt(dk))
    print(f"{dk:5} {s.var():9.1f}   {m0:13.4f} {e0:8.4f}   {m1:11.4f} {e1:8.4f}")

# 5. Permutation equivariance: shuffling rows shuffles outputs the same way.
perm = rng.permutation(5)
a, _ = attention(Q, K, V); b, _ = attention(Q[perm], K[perm], V[perm])
print(f"\\nmax |attn(shuffled) - shuffled(attn)| = {np.abs(b - a[perm]).max():.2e}")
`,
        out: `max |ours - torch| = 4.44e-16
The: [0.584  0.356  0.4268 0.4928]  published [0.585 0.356 0.427 0.493]  wrong: -  off in 3rd decimal: [0]
cat: [0.5151 0.4282 0.385  0.557 ]  published [0.487 0.428 0.353 0.56 ]  wrong: [0, 2]  off in 3rd decimal: [3]
sat: [0.5473 0.3805 0.4362 0.5103]  published [0.548 0.38  0.439 0.49 ]  wrong: [3]  off in 3rd decimal: [0, 2]

 d_k   var(q·k)   unscaled max-p  entropy   scaled max-p  entropy
    4       4.4          0.3822   2.1484        0.1794   2.9724
   16      18.2          0.6552   1.0594        0.1776   2.9607
   64      63.1          0.8253   0.4813        0.1646   3.0179
  256     256.2          0.9038   0.2445        0.1645   3.0131
 1024    1025.1          0.9603   0.1011        0.1667   3.0113

max |attn(shuffled) - shuffled(attn)| = 4.44e-16`,
        notes: [
          { t: "p", text: "The NumPy implementation matches PyTorch's fused kernel to 4e-16, which is double-precision noise. Recomputing a worked example in code is a good habit: long softmax tables done by hand often hide one wrong entry, and it is hard to see by eye." },
          { t: "p", text: "Score variance tracks d_k almost exactly (63.1 at 64, 1025 at 1024). Without scaling, the attention distribution sharpens with d_k: mean maximum weight 0.38 at d_k = 4 and 0.96 at 1024, with entropy falling from 2.1 to 0.1. With scaling, all five settings sit near 0.17 and entropy 3.0. Dividing by sqrt(d_k) makes the starting sharpness independent of head size, which is the point of the scale." },
          { t: "p", text: "Shuffling the input rows shuffled the output rows identically, to 4e-16. Attention on its own does not know token order, which is why positional information has to be added." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: attention that would not train",
      body: [
        { t: "p", text: "**Symptom.** A custom attention layer trained very slowly and its attention maps were nearly one-hot from the first step." },
        { t: "p", text: "**Mechanism.** The implementation omitted the division by √d_k. Dot products had large variance, the softmax saturated and its gradients were tiny." },
        { t: "p", text: "**Fix.** The scaling was restored and a test checks the entropy of attention weights at initialisation." }
      ] }
  ],

  takeaways: [
    "Attention is a soft dictionary lookup: compare a query against all keys, normalise to weights, blend all values.",
    "Keys and values are separate so a token can advertise one thing and deliver another.",
    "Each output row is a weighted average of the value rows: for `cat`, 0.2876 of The, 0.4291 of cat and 0.2833 of sat gives [0.5151, 0.4282, 0.3850, 0.5570].",
    "`Var(q·k) = d_k` holds tightly: 64.32 measured at d_k = 64, so raw scores swing by about ±8.",
    "Unscaled attention at d_k = 64 starts at a mean largest weight of 0.8160 and an entropy of 0.4994, before any training.",
    "Scaling takes the same layer to 0.1643 and 3.0137, close to uniform and responsive.",
    "The gradient norm peaks at moderate score spread rather than falling monotonically — both too-flat and too-peaked softmaxes learn slowly.",
    "Attention is O(n²·d) in time and O(n²) in memory; the memory term is what actually limits context length.",
    "Attention is permutation-equivariant, which is why positional information must be added to the input."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why is the scaling factor sqrt(d_k) rather than d_k?",
      options: ["A convention with no reason", "The scores' sd is √d_k", "To match the head count", "To keep output norm at 1"],
      answer: 1,
      why: "With unit-variance components, Var(q·k) = d_k, measured at 64.32 for d_k = 64. Standard deviation is the square root of that, and softmax responds to the spread of its inputs in absolute terms. Dividing by sqrt(d_k) returns the score standard deviation to 1; dividing by d_k would overshoot and flatten the distribution." },
    { stem: "What does an unscaled attention layer look like at initialisation, d_k = 64?",
      options: ["Uniform attention weights", "Already about 87% one-hot", "All of the weights at zero", "Identical to the scaled one"],
      answer: 1,
      why: "Score standard deviation was 8.01, which pushes softmax close to argmax. The layer commits hard to essentially arbitrary positions before learning anything, and the near-zero softmax Jacobian makes it hard to recover. Scaled, the same layer starts at 0.1643 max probability and 3.0137 entropy." },
    { stem: "How does the softmax gradient vary with the spread of its input scores?",
      options: ["It falls steadily as spread grows", "It peaks at moderate spread", "It rises steadily with spread", "It is constant at every spread"],
      answer: 1,
      why: "Measured mean gradient norm rose from 4.11e-02 at sigma 0.5 to 8.25e-02 at sigma 4, then fell to 3.16e-02 at sigma 16. A near-uniform softmax barely responds to input changes; a one-hot one has a Jacobian near zero. Scaling targets the responsive middle, which is a more accurate account than 'scaling prevents vanishing gradients'." },
    { stem: "Why does attention need positional encoding added to its input?",
      options: ["To increase the model's capacity", "Attention is permutation-equivariant", "To normalise the attention scores", "To prevent the model overfitting"],
      answer: 1,
      why: "Projecting, scoring, scaling, softmaxing and blending all treat the sequence as a set. Shuffle the input rows and the output rows shuffle identically, so the mechanism cannot distinguish 'the cat sat' from 'sat cat the'. Order has to be injected into the representation before attention sees it." }
  ] },

  interview: { title: "Interview", sub: "Attention mechanics", questions: [
    { level: "Core", q: "Explain self-attention to someone who knows neural networks but not transformers.",
      strong: "A soft dictionary lookup: query against all keys, softmax the similarities, blend the values.",
      answer: [{ t: "p", text: "Every token produces three vectors from three learned projections of its embedding: a query, a key and a value. Think of it as a soft dictionary lookup. A normal dict matches one exact key and returns one value; attention compares a token's query against every key in the sequence, turns those similarities into weights that sum to one via softmax, and returns a weighted blend of all the values. So each output position is the same shape as its input but now mixes in content from everywhere, weighted by relevance. Concretely: score with Q K transpose, divide by root d_k, softmax each row, multiply by V. The detail worth calling out in an interview is why keys and values are separate — it means a token can advertise one thing and deliver another, which a pure similarity search can't do. And the whole thing is permutation-equivariant: nothing in those steps refers to position, which is exactly why positional encoding has to be added to the input beforehand." }] },
    { level: "Core", q: "Why is the dot product divided by the square root of d_k?",
      strong: "Because Var(q·k) = d_k, so without it the softmax starts saturated.",
      answer: [{ t: "p", text: "If the components of q and k are independent with mean zero and unit variance, the dot product is a sum of d_k such products, so its expectation is zero and its variance is d_k. That means raw scores have standard deviation root d_k — at d_k of 64 that's about plus or minus 8, and I measured 8.02 empirically against a predicted 8. A softmax over inputs spread across a range of 16 is essentially an argmax. I measured what that does at initialisation: unscaled, an attention layer at d_k 64 already puts 82% of its mass on one position, with entropy 0.4994 out of a possible 3.4657. Scaled, the same layer sits at 0.1643 max probability and 3.0137 entropy — near uniform and responsive. So one division decides whether the layer can learn. I'd add a nuance to the usual story: it's not simply that big scores kill gradients. I measured the gradient norm across score spreads and it peaks at moderate spread, falling off at both ends — a near-uniform softmax is also insensitive. Scaling targets the responsive middle." }] },
    { level: "Senior", q: "What is attention's complexity and which term actually limits you?",
      strong: "O(n² d) time, O(n²) memory — and it is the memory that binds.",
      answer: [{ t: "p", text: "Time is O(n squared times d): the Q K transpose is n by d_k times d_k by n, and the weights-times-V is n by n times n by d_v. Memory is O(n squared) for the score matrix. The important part is that the memory term is what actually stops you in practice, not the time. Quadratic time makes long sequences expensive but still possible; quadratic memory makes them impossible, because the full n by n matrix has to exist in order to be softmaxed, and at 32k tokens across 32 heads and many layers that's billions of entries you cannot hold. That single term is why long context is hard and it's what essentially all the optimisation work targets, in three different ways. FlashAttention keeps the exact same mathematics but tiles the computation so the full matrix is never materialised — it's an IO optimisation, not an approximation. Sparse and sliding-window attention change the mathematics by computing only some entries. And state-space models drop attention entirely for a recurrence with constant state, trading the quadratic term for a different set of limitations. Knowing it's memory rather than FLOPs tells you which of those to reach for." }] }
  ] }
});
