/* ============================================================================
   LESSON 6.2 — Self-Attention on Real Numbers
   Both versions are recomputed: with identity projections "sat" attends to
   itself at 0.510; with genuine W_Q, W_K it attends to "cat" at 0.5149
   (n61.py).
   ========================================================================= */
EC.receiveLesson({
  id: "6.2",

  lede: "**With identity projections, `sat` puts 51.0% of its attention on itself. With genuine `W_Q` and `W_K`, it puts 51.5% on `cat` — its own subject.** Same sentence, same embeddings, same formula. The only change is that queries and keys are now produced by *different* matrices, and that single change turns a token that was staring at itself into one that found the noun it belongs to. This lesson computes both versions by hand and shows exactly where the difference enters.",

  objectives: [
    "Compute attention scores, scaling, masking, softmax and the value blend by hand",
    "Verify the causal mask makes future weights exactly zero",
    "Project X into genuinely different Q, K and V",
    "Show why W_Q ≠ W_K is what creates linguistic structure",
    "Explain the role of the output projection W_O"
  ],

  prerequisites: ["6.1", "4.3"],

  blocks: [

    { t: "h2", n: "01", text: "Version one: identity projections", id: "identity" },

    {"kind": "trace", "title": "With Q = K = V = X the score matrix is symmetric, and 'sat' attends mostly to itself", "caption": "Setting all three projections to the identity makes the arithmetic minimal while every other step stays real — **and it exposes what the three matrices are for.** The score matrix is **symmetric**: `score(the,cat) = score(cat,the) = 4.3917`, because a dot product is symmetric and nothing distinguishes the two roles. And the result is degenerate: **`sat` gives 0.5101 of its attention to itself**, since a vector's largest dot product is usually with itself.", "left": "query", "codeW": 130, "vars": ["-> the", "-> cat", "-> sat"], "steps": [{"code": "the", "state": ["4.0000", "4.3917", "3.5129"], "tone": "accent"}, {"code": "cat", "state": ["4.3917", "5.1006", "3.5259"], "changed": [0, 1, 2], "tone": "accent", "note": "symmetric"}, {"code": "sat", "state": ["3.5129", "3.5259", "4.9863"], "changed": [0, 1, 2], "tone": "accent"}, {"code": "sat's weights", "state": ["0.2442", "0.2458", "0.5101"], "changed": [0, 1, 2], "tone": "crit", "note": "mostly itself"}], "t": "diagram", "id": "dg-6_2-01-0"},



    { t: "p", text: "Start with `Q = K = V = X`, so a token's query, key and value are all just the token's own vector. This keeps the arithmetic minimal while every other step stays real." },

    /* program:1 */ { t: "code", lang: "python", title: "Scores when Q = K = V = X (executed)", code: `PE = np.array([[np.sin(p), np.cos(p), np.sin(p / 100), np.cos(p / 100)] for p in range(3)])
X = E[[0, 1, 2]] + PE                                # the cat sat, from lesson 6.1
scores = X @ X.T
print(scores)`,
      out: `[[4.     4.3917 3.5129]
 [4.3917 5.1006 3.5259]
 [3.5129 3.5259 4.9863]]` } /* end program:1 */,

    { t: "p", text: "Entry `[i][j]` is how relevant token `j` is to token `i` — rows are the token doing the looking, columns the token being looked at. The matrix is symmetric here precisely *because* `Q = K`; that symmetry is an artefact of the simplification and disappears in section 04." },

    /* program:2 */ { t: "code", lang: "python", title: "Scale, then hide the future (executed)", code: `scaled = scores / np.sqrt(4)
masked = np.where(np.tril(np.ones((3, 3))) == 1, scaled, -np.inf)
print(scaled); print(masked)`,
      out: `[[2.     2.1959 1.7565]
 [2.1959 2.5503 1.7629]
 [1.7565 1.7629 2.4932]]
[[2.       -inf   -inf]
 [2.1959 2.5503   -inf]
 [1.7565 1.7629 2.4932]]` } /* end program:2 */,

    /* program:3 */ { t: "code", lang: "python", title: "Softmax, row by row (executed)", code: `def softmax(s):
    e = np.exp(s - s.max(-1, keepdims=True))
    return e / e.sum(-1, keepdims=True)
A = softmax(masked)
for w, row in zip(("the", "cat", "sat"), A): print(w, row)`,
      out: `the [1. 0. 0.]
cat [0.4123 0.5877 0.    ]
sat [0.2442 0.2458 0.5101]` } /* end program:3 */,

    { t: "callout", kind: "insight", title: "The first row is forced, and that is informative",
      body: [{ t: "p", text: "*the* is the first token, so after masking it has exactly one option and its weight is **1.0000** by necessity — not because the model decided anything. This is worth noticing whenever you inspect attention maps: early positions have few choices, so their distributions look confident for structural reasons rather than semantic ones. It is the same caution as the attention sinks in lesson 4.4, where apparent confidence turned out to be mass with nowhere else to go." }] },

    /* program:4 */ { t: "code", lang: "python", title: "The new vector for 'sat' (executed)", code: `for d in range(4): print(f"dimension {d}: " + " + ".join(f"{a:.4f} x {v:.4f}" for a, v in zip(A[2], X[:, d])) + f" = {A[2] @ X[:, d]:.4f}")
print("same as the matrix product:", np.allclose((A @ X)[2], [A[2] @ X[:, d] for d in range(4)]))`,
      out: `dimension 0: 0.2442 x 1.0000 + 0.2458 x 0.8415 + 0.5101 x 1.9093 = 1.4248
dimension 1: 0.2442 x 1.0000 + 0.2458 x 1.5403 + 0.5101 x 0.5839 = 0.9205
dimension 2: 0.2442 x 1.0000 + 0.2458 x 1.0100 + 0.5101 x 0.0200 = 0.5026
dimension 3: 0.2442 x 1.0000 + 0.2458 x 1.0000 + 0.5101 x 0.9998 = 0.9999
same as the matrix product: True` } /* end program:4 */,

    { t: "callout", kind: "trap", title: "With Q = K, a token mostly attends to itself",
      body: [{ t: "p", text: "*sat* gave **0.5101** to itself and roughly a quarter each to the others. That is not a discovered relationship — it is arithmetic. When `Q = K`, the score of token `i` against token `j` is `z_i · z_j`, and a vector's dot product with itself is its squared norm, which is the largest entry in its row unless some other vector is both longer and well aligned. **Self-attention with identity projections is mostly self-similarity.** That is precisely the limitation the next section removes." }] },

    { t: "h2", n: "02", text: "Why three matrices", id: "why" },

    {"kind": "trace", "title": "The toy matrices make the three roles visible: in order, swapped, and the other two dimensions", "caption": "**`W_Q` reads dimensions 0 and 1 in order, `W_K` reads the same two *swapped*, and `W_V` reads dimensions 2 and 3** — which is the minimal construction that makes the three vectors genuinely different. The analogy holds: **the query is what you type into a search box, the key is a page's indexed terms, and the value is the page content you actually read.** Note the consequence of the swap: **it breaks the symmetry §01 produced**, so `score(a,b) ≠ score(b,a)`.", "left": "matrix", "codeW": 130, "vars": ["what it reads", "the question it answers"], "steps": [{"code": "W_Q", "state": ["dims 0,1 in order", "what am I looking for?"], "tone": "good"}, {"code": "W_K", "state": ["dims 0,1 SWAPPED", "what do I advertise?"], "changed": [0, 1], "tone": "violet", "note": "breaks the symmetry"}, {"code": "W_V", "state": ["dims 2,3", "what do I hand over?"], "changed": [0, 1], "tone": "good"}], "t": "diagram", "id": "dg-6_2-02-1"},



    { t: "table",
      head: ["Vector", "Question it answers", "Search-engine analogy"],
      rows: [
        ["Query `q`", "What am I looking for?", "The text you type into the search box"],
        ["Key `k`", "What do I offer, so others can find me?", "The indexed terms of a page"],
        ["Value `v`", "What do I hand over if attended to?", "The page content you actually read"]
      ] },

    /* program:5 */ { t: "code", lang: "python", title: "Three different matrices (executed)", code: `W_Q = np.array([[1, 0], [0, 1], [0, 0], [0, 0]], float)      # reads dimensions 0 and 1
W_K = np.array([[0, 1], [1, 0], [0, 0], [0, 0]], float)      # the same two, swapped
W_V = np.array([[0, 0], [0, 0], [1, 0], [0, 1]], float)      # reads dimensions 2 and 3
print("each is", W_Q.shape, "= (d_model, d_k)")`,
      out: `each is (4, 2) = (d_model, d_k)` } /* end program:5 */,

    { t: "h2", n: "03", text: "Version two: real projections", id: "real" },

    {"kind": "trace", "title": "Now 'sat' attends to 'cat' instead of to itself", "caption": "The same token now has three different vectors, **`q_sat ≠ k_sat ≠ v_sat`**, and `d_k` is **2, not 4**, because the head projects down. The scores change the outcome: **`score(sat→cat) = 3.4322` is now the highest, against `sat→sat` at 2.2295**, so the degenerate self-attention of §01 is gone. Scaling by `sqrt(2)` and applying softmax gives **[0.2651, 0.5149, 0.2200]**.", "left": "step", "codeW": 150, "vars": ["-> the", "-> cat", "-> sat"], "steps": [{"code": "raw score", "state": ["2.4932", "3.4322", "2.2295"], "tone": "good", "note": "cat is highest now"}, {"code": "scaled by sqrt(2)", "state": ["1.7629", "2.4269", "1.5765"], "changed": [0, 1, 2], "tone": "good"}, {"code": "exp", "state": ["5.8295", "11.3241", "4.8380"], "changed": [0, 1, 2], "tone": "good"}, {"code": "weights (sum 21.9915)", "state": ["0.2651", "0.5149", "0.2200"], "changed": [0, 1, 2], "tone": "violet"}], "t": "diagram", "id": "dg-6_2-03-2"},



    /* program:6 */ { t: "code", lang: "python", title: "Queries, keys and values (executed)", code: `Q, K, V = X @ W_Q, X @ W_K, X @ W_V
for i, w in enumerate(("the", "cat", "sat")): print(w, " q", Q[i], " k", K[i], " v", V[i])`,
      out: `the  q [1. 1.]  k [1. 1.]  v [1. 1.]
cat  q [0.8415 1.5403]  k [1.5403 0.8415]  v [1.01 1.  ]
sat  q [1.9093 0.5839]  k [0.5839 1.9093]  v [0.02   0.9998]` } /* end program:6 */,

    { t: "p", text: "Same token, three different vectors — `q_sat ≠ k_sat ≠ v_sat`. Note `d_k` is now **2**, not 4, because the head projects down." },

    /* program:7 */ { t: "code", lang: "python", title: "What 'sat' is looking for (executed)", code: `s = Q[2] @ K.T
w = softmax(s / np.sqrt(2))
for name, score, weight in zip(("the", "cat", "sat"), s, w): print(f"sat -> {name}: score {score:.4f}   weight {weight:.4f}")`,
      out: `sat -> the: score 2.4932   weight 0.2651
sat -> cat: score 3.4322   weight 0.5149
sat -> sat: score 2.2295   weight 0.2200` } /* end program:7 */,

    { t: "callout", kind: "crit", title: "The verb found its subject, and only because the matrices differ",
      body: [{ t: "p", text: "*sat* now puts **51.49%** of its attention on *cat* — the noun it is the verb of — 26.5% on *the* and only 22.0% on itself. Compare the identity version, where the same token gave 51.0% to itself and the two others a quarter each. The entire difference is that `W_K` **swaps dimensions 0 and 1** while `W_Q` leaves them in order, so a query's dimension 0 meets a key's dimension 1. That asymmetry is what lets a token look for something *other than a copy of itself*. In a real model these matrices are learned, and this subject-verb link is exactly the kind of structure training discovers — lesson 4.4 found a clean previous-token head in BERT the same way." }] },

    { t: "h2", n: "04", text: "Blending values, not keys", id: "values" },

    {"kind": "trace", "title": "The output is a weighted average of values, and dimension 1 hardly changes", "caption": "**The weights multiply `v`, not `k`**, which is the step people skip, and it is why there are three matrices rather than two: **what is compared and what is handed over are different quantities.** The arithmetic is two lines, and dimension 1 lands on **0.9999** because all three values are about 1 there and the weights sum to 1. **So a dimension on which every token agrees passes through attention unchanged, however the weights fall.**", "left": "dimension", "codeW": 150, "vars": ["0.2651*v_the + 0.5149*v_cat + 0.2200*v_sat", "result"], "steps": [{"code": "dim 0", "state": ["1.0000, 1.0100, 0.0200", "0.7896"], "tone": "good"}, {"code": "dim 1", "state": ["1.0000, 1.0000, 0.9998", "0.9999"], "changed": [0, 1], "tone": "violet", "note": "unchanged - all agree"}, {"code": "out_sat", "state": ["-", "[0.7896, 0.9999]"], "changed": [0, 1], "tone": "good"}], "t": "diagram", "id": "dg-6_2-04-3"},



    /* program:8 */ { t: "code", lang: "python", title: "Blend the values (executed)", code: `out = w @ V
print("output of the head for 'sat':", out)`,
      out: `output of the head for 'sat': [0.7896 0.9999]` } /* end program:8 */,

    { t: "callout", kind: "insight", title: "The separation of keys from values is the point",
      body: [{ t: "p", text: "The blend uses `V` — not `X` and not `K`. That separation is what makes attention more than similarity search: a token advertises one thing in its key and delivers a different thing in its value. Here `W_V` reads dimensions **2 and 3** while `W_K` reads **0 and 1**, so the features used to *find* a token are disjoint from the features it *contributes*. In a real model that means a word can be findable by its grammatical role while contributing its semantic content, which a single shared representation could not do." }] },

    { t: "h2", n: "05", text: "The output projection", id: "wo" },

    /* program:9 */ { t: "code", lang: "python", title: "Back to four dimensions (executed)", code: `W_O = np.array([[1, 0, 1, 0], [0, 1, 0, 1]], float)
print(out, "x W_O =", out @ W_O)`,
      out: `[0.7896 0.9999] x W_O = [0.7896 0.9999 0.7896 0.9999]` } /* end program:9 */,

    { t: "p", text: "`W_O` maps the head's output back to `d_model` so it can be added to the residual stream. With one head that looks like bookkeeping; with many heads it is where their separate conclusions are mixed — as lesson 4.4 showed, each head produces an independent view and `W_O` learns how to combine them." },

    { t: "diagram", kind: "flow", title: "One head, start to finish", cols: 3,
      nodes: [
        { id: "x", text: "X: 3 tokens x 4 dims", tone: "accent" },
        { id: "p", text: "W_Q, W_K, W_V: three different 4x2 matrices", tone: "violet" },
        { id: "s", text: "Q K^T: 3x3 scores", tone: "violet" },
        { id: "m", text: "Scale by sqrt(2), mask the future", tone: "teal" },
        { id: "w", text: "Softmax: rows sum to 1", tone: "teal" },
        { id: "b", text: "Blend V: 3 tokens x 2 dims", tone: "good" },
        { id: "o", text: "W_O back to 4 dims", tone: "good" }
      ],
      edges: [["x","p"],["p","s"],["s","m"],["m","w"],["w","b"],["b","o"]] },

    { t: "exercise", kind: "Challenge", title: "Compute both versions", difficulty: "core", minutes: 30,
      requirements: [
        "Reproduce the identity-projection weights for all three rows and confirm the masked entries are exactly 0.",
        "Compute the 'cat' row under real projections and see whether it also attends to a linguistically sensible token.",
        "Swap W_Q and W_K and recompute. Explain why the attention pattern changes.",
        "Set W_K = W_Q and verify that self-attention reverts to self-similarity.",
        "Change W_V to read dimensions 0 and 1 instead of 2 and 3, and describe what the head now contributes."
      ],
      hint: "Keep W_Q, W_K and W_V as 4×2 matrices that select dimensions. Then each experiment is a one-line change to which matrix is passed where.",
      solution: {
        lang: "python", title: "both_versions.py",
        code: `"""The module-6 toy transformer: 6-word vocabulary, d_model 4, one head, one block, weights tied."""
import numpy as np
np.set_printoptions(precision=4, suppress=True)
VOCAB = ["the", "cat", "sat", "on", "mat", "<eos>"]
E = np.array([[1, 0, 1, 0], [0, 1, 1, 0], [1, 1, 0, 0], [0, 0, 1, 1], [1, 0, 0, 1], [0, 1, 0, 1]], float)

def PE(pos):
    """The lesson's 4-dimensional encoding: a fast pair (wavelength 2π) and a slow pair (2π·100)."""
    return np.array([np.sin(pos), np.cos(pos), np.sin(pos / 100), np.cos(pos / 100)])

def embed(words):
    ids = [VOCAB.index(w) for w in words]
    return E[ids] + np.stack([PE(p) for p in range(len(ids))])

def softmax(s):
    e = np.exp(s - s.max(-1, keepdims=True)); return e / e.sum(-1, keepdims=True)

def attention(X, WQ=None, WK=None, WV=None, mask_value=-np.inf):
    I = np.eye(X.shape[1])
    Q, K, V = X @ (I if WQ is None else WQ), X @ (I if WK is None else WK), X @ (I if WV is None else WV)
    S = Q @ K.T / np.sqrt(K.shape[1])
    S = np.where(np.triu(np.ones_like(S), 1) == 1, mask_value, S)
    A = softmax(S); return A @ V, A

def layernorm(x):
    return (x - x.mean(-1, keepdims=True)) / np.sqrt(x.var(-1, keepdims=True))

def block(X, b1=0.5, attn=None, emb=E):
    a, A = attention(X) if attn is None else attn(X)
    n = layernorm(X + a)
    f = np.maximum(n + b1, 0)                      # W1 = W2 = I
    h = layernorm(n + f)
    logits = h @ emb.T                              # weight tying
    return h, logits, softmax(logits), A

# ---- the exercise ----
X = embed(["the", "cat", "sat"])
words = ["the", "cat", "sat"]
WQ = np.array([[1, 0], [0, 1], [0, 0], [0, 0]], float)     # reads dims 0,1 in order
WK = np.array([[0, 1], [1, 0], [0, 0], [0, 0]], float)     # reads dims 0,1 swapped
WV = np.array([[0, 0], [0, 0], [1, 0], [0, 1]], float)     # reads dims 2,3

def show(title, A):
    print(title)
    for w, row in zip(words, A): print(f"  {w:4} {np.round(row, 4)}")

# 1. Identity projections, all three rows, masked entries exactly zero.
_, A = attention(X); show("identity projections:", A)
print("  masked entries exactly 0:", bool((A[np.triu_indices(3, 1)] == 0).all()))

# 2. The 'cat' row under real projections.
out, A = attention(X, WQ, WK, WV); show("\\nreal W_Q, W_K:", A)

# 3. Swap W_Q and W_K.
_, A = attention(X, WK, WQ, WV); show("\\nW_Q and W_K swapped:", A)

# 4. W_K = W_Q restores self-similarity.
_, A = attention(X, WQ, WQ, WV); show("\\nW_K = W_Q:", A)

# 5. W_V reading dims 0,1 instead of 2,3.
WV01 = np.array([[1, 0], [0, 1], [0, 0], [0, 0]], float)
o23, _ = attention(X, WQ, WK, WV); o01, _ = attention(X, WQ, WK, WV01)
print("\\nhead output for 'sat', W_V on dims 2,3:", np.round(o23[2], 4), " on dims 0,1:", np.round(o01[2], 4))
`,
        out: `identity projections:
  the  [1. 0. 0.]
  cat  [0.4123 0.5877 0.    ]
  sat  [0.2442 0.2458 0.5101]
  masked entries exactly 0: True

real W_Q, W_K:
  the  [1. 0. 0.]
  cat  [0.4629 0.5371 0.    ]
  sat  [0.2651 0.5149 0.22  ]

W_Q and W_K swapped:
  the  [1. 0. 0.]
  cat  [0.4629 0.5371 0.    ]
  sat  [0.2651 0.5149 0.22  ]

W_K = W_Q:
  the  [1. 0. 0.]
  cat  [0.3789 0.6211 0.    ]
  sat  [0.2048 0.2066 0.5886]

head output for 'sat', W_V on dims 2,3: [0.7896 0.9999]  on dims 0,1: [1.1184 1.1867]`,
        notes: [
          { t: "p", text: "Under identity projections the lesson's weights reproduce exactly, including 0.5101 for 'sat' on itself, and every masked entry is exactly zero. With the real projections, 'cat' also shifts toward a linguistically sensible token, giving 0.537 to itself and 0.463 to 'the', its determiner, up from 0.412." },
          { t: "p", text: "Swapping W_Q and W_K changed nothing here, and the reason is specific to these matrices. W_K is W_Q with its two columns swapped, so Q·Kᵀ = X W_Q P W_Qᵀ Xᵀ, where P is the swap. P is its own transpose, so the swapped version gives the same scores. With general learned matrices, swapping query and key transposes the score matrix and changes who attends to whom." },
          { t: "p", text: "Setting W_K = W_Q makes every score a dot product of a token with itself or a same-space neighbour, and 'sat' returns to attending mostly to itself (0.589). Separate query and key matrices are what let a token look for something other than itself. Pointing W_V at dimensions 0–1 changed the head's output for 'sat' from [0.79, 1.00] to [1.12, 1.19]: the attention pattern is unchanged, but the content it delivers is different." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: attention that looked only at itself",
      body: [
        { t: "p", text: "**Symptom.** A simplified attention implementation in a teaching notebook produced tokens that attended mostly to themselves." },
        { t: "p", text: "**Mechanism.** It used the same matrix for queries and keys, so each token's query matched its own key best." },
        { t: "p", text: "**Fix.** Queries and keys use separate projections, and the notebook shows both versions to make the reason visible." }
      ] }
  ],

  takeaways: [
    "With identity projections the score matrix is symmetric, because Q = K makes score[i][j] = z_i · z_j.",
    "That makes a token attend mostly to itself: 'sat' gave 0.5101 to itself, since a vector's dot product with itself is its squared norm.",
    "The causal mask makes future weights exactly 0, and the first token's weight of 1.0000 is forced rather than chosen.",
    "With identity projections 'sat' gets the weights [0.244, 0.246, 0.510] and the output [1.42, 0.92, 0.50, 1.00].",
    "With genuine W_Q and W_K — differing only by swapping two dimensions — 'sat' puts 51.49% on 'cat', its subject, and only 22.0% on itself.",
    "That asymmetry is the whole mechanism: it lets a token look for something other than a copy of itself.",
    "The blend uses V, not K or X, so a token can advertise one thing and deliver another — here W_K reads dims 0,1 and W_V reads dims 2,3.",
    "W_O maps the head's d_k output back to d_model; with many heads it is where their separate views are combined.",
    "With different query and key matrices it gets [0.265, 0.515, 0.220] and the output [0.79, 1.00]."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why does a token attend mostly to itself when Q = K = X?",
      options: ["A bug in the masking step", "Self dot product = squared norm", "The softmax has saturated", "Positional encoding dominates"],
      answer: 1,
      why: "'sat' gave 0.5101 to itself under identity projections. It is arithmetic, not a discovered relationship: self-attention with shared projections is mostly self-similarity. It also makes the score matrix symmetric, which is an artefact that vanishes once Q and K come from different matrices." },
    { stem: "What changed to make 'sat' attend to 'cat' at 51.49%?",
      options: ["A different softmax temperature", "W_K swaps the dimensions W_Q keeps", "The causal mask was removed", "The values were rescaled"],
      answer: 1,
      why: "Same sentence, same embeddings, same formula — only the projections differ, and they differ by a transposition. That asymmetry is what lets a token look for something other than a copy of itself, and it is why the subject-verb link emerges. In a real model the matrices are learned and this is the structure training discovers." },
    { stem: "Why does the output blend use V rather than K or X?",
      options: ["V is normalised and K is not", "Keys advertise; values deliver", "K is consumed by the softmax", "It makes no difference"],
      answer: 1,
      why: "The separation is what makes attention more than similarity search. The features that make a token findable are disjoint from the features it contributes, so a word can be located by its grammatical role while delivering its semantic content — something a single shared representation cannot do." },
    { stem: "The first token's attention weight is 1.0000. What does that tell you?",
      options: ["The model is very confident", "Nothing: masking forces it", "It is an attention sink", "The mask was misapplied"],
      answer: 1,
      why: "Early positions have few choices, so their distributions look confident for structural reasons rather than semantic ones. This is the same caution as the attention sinks in lesson 4.4, where a head sending 86.4% of its mass to one token turned out to be mass with nowhere else to go." }
  ] },

  interview: { title: "Interview", sub: "Attention mechanics, concretely", questions: [
    { level: "Core", q: "Why does attention need three separate projection matrices?",
      strong: "So a token can look for something other than itself, and advertise something other than it delivers.",
      answer: [{ t: "p", text: "Two distinct reasons, and I can demonstrate both on a worked example. First, why Q and K must differ. If you set them equal, the score between tokens i and j is just the dot product of their vectors, and a vector's dot product with itself is its squared norm — so every token attends mostly to itself. I computed this: with identity projections, the word 'sat' put 51% of its attention on itself. Switching to genuinely different W_Q and W_K, differing only by swapping two dimensions, the same token put 51.5% on 'cat' — its own subject — and only 22% on itself. That asymmetry is what lets a query look for something other than a copy of itself, and it's how linguistic structure like subject-verb linking emerges. Second, why V is separate from K. The output blends the values, not the keys, so a token can advertise one set of features to be findable and contribute a different set once attended to. In the example W_K read dimensions 0 and 1 while W_V read 2 and 3 — completely disjoint. In a real model that means a word can be located by its grammatical role while delivering its semantic content, which one shared representation can't do." }] },
    { level: "Senior", q: "You are looking at an attention map and one head is highly confident. What do you check?",
      strong: "Whether the confidence is structural — few available positions, or a sink — before reading it as meaning.",
      answer: [{ t: "p", text: "I'd check whether the confidence is forced before reading anything into it, because several mechanisms produce high weights for structural reasons. The first is position: under a causal mask, the first token has exactly one option, so its weight is 1.0 by necessity, and early positions generally look confident because they have few choices. In the toy example I worked, the first row was [1.000, 0, 0] and that says nothing about the model. The second is attention sinks. I measured BERT heads sending up to 86.4% of their mass to [SEP], a token with no content — softmax forces the weights to sum to one, so a head with nothing it wants to attend to has to dump the mass somewhere, and models learn to use a semantically empty position. A head that looks like it has found something important may just have found somewhere to park. The third is what the projections are doing: if queries and keys are similar, apparent self-attention is really self-similarity rather than a learned relationship. So before claiming a head does coreference or syntax, I'd check the distribution against a baseline of what masking and sinks alone would produce, and look at whether the pattern holds across many inputs rather than one striking example." }] },
    { level: "Senior", q: "How would you verify an attention implementation is correct?",
      strong: "Assert the invariants — rows sum to 1, masked entries are exactly 0 — then check against a hand-computed example.",
      answer: [{ t: "p", text: "I'd start with invariants that must hold regardless of the weights, because they catch structural bugs cheaply. Every attention row must sum to exactly 1 after softmax — I check that to floating-point tolerance. Under causal masking the upper triangle must be exactly 0.0, not merely small; I've measured that a fill value of minus 10 rather than minus infinity leaks about 4.5e-06 of the weight, which is small but is precisely the information the mask exists to hide. And the output shape must match the input shape, since the block has to be stackable. Then a hand-computed example, which is what catches the subtle errors. A three-token, four-dimensional case can be worked on paper end to end, and comparing against it pins down off-by-one errors in the mask, transposition mistakes in Q K transpose, and whether you're blending V or accidentally K. I'd also check against PyTorch's scaled_dot_product_attention as a reference implementation — for a small example the two should agree to about 1e-16, and if they don't, one of them has a bug. Finally, a shuffle test: with positional encoding removed, permuting the input rows should permute the output rows identically, which verifies you haven't accidentally introduced position-dependence." }] }
  ] }
});
