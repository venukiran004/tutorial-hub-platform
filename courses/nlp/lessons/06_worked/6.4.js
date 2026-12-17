/* ============================================================================
   LESSON 6.4 — The Whole Stack: What, When-Why, How
   Its §15 worked example is a SECOND independent trace with different
   weights — it reproduces to every digit (§06), and the antisymmetry found
   in 6.3 reappears, confirming it is structural (n61.py).
   ========================================================================= */
EC.receiveLesson({
  id: "6.4",

  lede: "**A second worked example, with different weight matrices, and the logits are antisymmetric again: +0.8981/−0.8981, +1.2009/−1.2009, −1.3233/+1.3233.** Lesson 6.3 derived why: LayerNorm forces the hidden state to sum to zero and this vocabulary's embeddings pair to `[1,1,1,1]`. Here that prediction holds on weights chosen independently. This lesson uses the *what / when and why / how* frame to walk the whole stack, then traces the second example from end to end.",

  objectives: [
    "Give the what, when-why and how for each component of the stack",
    "Compare three different weight choices on the same sentence",
    "Trace a second worked example from the scores to the probabilities",
    "Confirm the antisymmetry prediction from lesson 6.3 on new weights",
    "State where every weight matrix in a transformer comes from"
  ],

  prerequisites: ["6.3"],

  blocks: [

    { t: "h2", n: "01", text: "The frame", id: "frame" },

    {"kind": "layers", "title": "Nine components, and the column most explanations skip is the middle one", "caption": "**The *why* is what most treatments leave out, and it is what makes the *how* memorable** — so each row below is the reason the component exists rather than its formula. Read them together and the architecture is a list of answers: **networks need numbers, ids have no similarity, attention cannot see order, a fixed state forgets, one head is one notion of relevance, parallel training must not leak the answer, attention only mixes, deep stacks need a gradient path, and dozens of layers need a stable scale.**", "items": [{"label": "Tokenisation + embeddings", "sub": "networks need numbers; ids have no similarity", "tone": "accent", "side": "4.8"}, {"label": "Positional encoding", "sub": "attention cannot tell 'dog bites man' from the reverse", "tone": "accent", "side": "4.9"}, {"label": "Self-attention", "sub": "a fixed RNN state forgets; this connects any two positions", "tone": "violet", "side": "4.3"}, {"label": "Multi-head", "sub": "one head is one notion of relevance", "tone": "violet", "side": "4.4"}, {"label": "Masking", "sub": "parallel training must not see its own answer", "tone": "crit", "side": "4.5"}, {"label": "FFN + residual + LayerNorm", "sub": "attention only mixes; stacks need a path and a scale", "tone": "good", "side": "4.6, 4.7"}], "t": "diagram", "id": "dg-6_4-01-0"},



    { t: "p", text: "This module covers each component three ways: **what it is** in one line, **when and why** you need it in plain words, and **how** it works as formula or mechanics. That ordering is deliberate — the *why* is what most explanations skip, and it is what makes the *how* memorable." },

    { t: "table",
      head: ["Component", "What", "When & why", "How"],
      rows: [
        ["Tokenisation", "Text to integer ids", "Networks need numbers; word-level has huge vocabularies and no OOV handling", "Subword merges — BPE, WordPiece, SentencePiece"],
        ["Embeddings", "Ids to vectors", "Ids are arbitrary labels with no notion of similarity", "A learned lookup table, equivalent to a one-hot matmul"],
        ["Positional encoding", "Inject order", "Attention is permutation-equivariant and cannot tell 'dog bites man' from 'man bites dog'", "Sinusoidal, learned, or rotary applied to Q and K"],
        ["Self-attention", "Each token mixes in context", "Fixed-size RNN state forgets; attention connects any two positions in one step", "softmax(QKᵀ/√d_k)V"],
        ["Multi-head", "Several attention patterns at once", "One head produces one notion of relevance", "Reshape into h heads, attend, concatenate, project by W_O"],
        ["Masking", "Hide the future", "Training is parallel, so a position must not see its own answer", "Add −∞ above the diagonal before softmax"],
        ["FFN", "Transform each token alone", "Attention only mixes; something must transform", "ReLU/GELU sandwich, d_model → d_ff → d_model"],
        ["Residual", "Add the input back", "Deep stacks need an unobstructed gradient path", "x = x + SubLayer(x)"],
        ["LayerNorm", "Rescale per token", "Keeps activations stable across dozens of layers", "Subtract mean, divide by standard deviation, scale and shift"]
      ] },

    { t: "h2", n: "02", text: "Where the weights come from", id: "weights" },

    {"kind": "trace", "title": "Seven matrices, and only one of them is not learned", "caption": "The origin column is the short answer to “where do the numbers come from”: **everything is learned except the positional encoding, which is a fixed formula — or learned too, depending on the variant** (4.9's first row). Worth reading the shapes together: **`W_Q`, `W_K` and `W_V` map `d_model` down to a head dimension, `W_O` maps back to `d_model`, and the FFN's pair expands and contracts** — so the only matrices that change the vector's width are the ones that put it back.", "left": "matrix", "codeW": 130, "vars": ["role", "shape", "origin"], "steps": [{"code": "W_Q / W_K / W_V", "state": ["query, key, value", "d_model x d_k", "learned"], "tone": "good"}, {"code": "W_O", "state": ["mix the heads back", "d_model x d_model", "learned"], "changed": [0, 1], "tone": "good"}, {"code": "W1, W2", "state": ["the FFN's two layers", "d_model x d_ff, then back", "learned"], "changed": [0, 1], "tone": "good"}, {"code": "E", "state": ["token embedding table", "vocab x d_model", "learned"], "changed": [0, 1], "tone": "good"}, {"code": "PE", "state": ["positional encoding", "max_len x d_model", "a FIXED formula, or learned"], "changed": [0, 1, 2], "tone": "violet"}], "t": "diagram", "id": "dg-6_4-02-1"},



    { t: "callout", kind: "insight", title: "Every matrix is learned — none is designed",
      body: [{ t: "p", text: "This is the question worth stopping to answer, and it is worth repeating because the toy examples in this module can mislead. The lifecycle of every weight matrix is: **shape** fixed by the architecture, **values** initialised randomly, **updated** by gradient descent on next-token loss over trillions of tokens. Nobody programs `W_Q` to find subjects. The subject-verb attention pattern in lesson 6.2 emerged in that example because the matrices were hand-picked to be readable — in a real model the identical pattern emerges because it lowered the loss. The toy 0/1 matrices are a pedagogical device, and real ones are dense floats with no visible structure." }] },

    { t: "table",
      head: ["Matrix", "Role", "Shape", "Origin"],
      rows: [
        ["W_Q", "Builds the query — what I am looking for", "d_model × d_k", "Learned"],
        ["W_K", "Builds the key — what I advertise", "d_model × d_k", "Learned"],
        ["W_V", "Builds the value — what I hand over", "d_model × d_v", "Learned"],
        ["W_O", "Mixes the heads back to d_model", "d_model × d_model", "Learned"],
        ["W₁, W₂", "The FFN's two layers", "d_model × d_ff, d_ff × d_model", "Learned"],
        ["E", "Token embedding table", "vocab × d_model", "Learned"],
        ["PE", "Positional encoding", "max_len × d_model", "Fixed formula, or learned"]
      ] },

    { t: "h2", n: "03", text: "The same sentence, three weight choices", id: "three" },

    {"kind": "trace", "title": "The same sentence, three weight choices, three different attention patterns", "caption": "This is the cleanest statement of what the weights do. **With identity projections `sat` attends to itself at 0.510. With the `W_Q` and `W_K` of lesson 6.2 it attends to `cat` at 0.515. With this lesson's weights it attends to `cat` at 0.661.** Same tokens, same positions, same mechanism: **the attention pattern is a property of the matrices**, which is why 4.4's search for interpretable heads is a search through weights rather than through architecture.", "left": "weight choice", "codeW": 190, "vars": ["-> the", "-> cat", "-> sat"], "steps": [{"code": "identity (6.1)", "state": ["0.244", "0.246", "0.510"], "tone": "crit", "note": "attends to itself"}, {"code": "real W_Q, W_K (6.2)", "state": ["0.265", "0.515", "0.220"], "changed": [0, 1, 2], "tone": "good"}, {"code": "cheatsheet weights", "state": ["0.238", "0.661", "0.101"], "changed": [0, 1, 2], "tone": "violet", "note": "same sentence"}], "t": "diagram", "id": "dg-6_4-03-2"},



    /* program:1 */ { t: "code", lang: "python", title: "Where 'sat' looks, under three sets of weights (executed)", code: `def attend(W_Q, W_K):
    S = (X @ W_Q) @ (X @ W_K).T / np.sqrt(W_Q.shape[1])
    return softmax(np.where(np.tril(np.ones((3, 3))) == 1, S, -np.inf))
I = np.eye(4)
small_Q, small_K = I[:, :2], I[:, [1, 0]]                  # the 4 x 2 matrices of lesson 6.2
print("                             the    cat    sat")
for name, A_ in (("identity (6.1)", attend(I, I)), ("4 x 2 projections (6.2)", attend(small_Q, small_K)), ("this lesson's weights", attend(WQ, WK))):
    print(f"{name:26s}", "  ".join(f"{v:.3f}" for v in A_[2]))`,
      out: `                             the    cat    sat
identity (6.1)             0.244  0.246  0.510
4 x 2 projections (6.2)    0.265  0.515  0.220
this lesson's weights      0.238  0.661  0.101` } /* end program:1 */,

    { t: "callout", kind: "crit", title: "Same sentence, same formula, completely different behaviour",
      body: [{ t: "p", text: "Three weight choices produce three different readings. With identity projections *sat* attends mostly to **itself** at 0.510, the self-similarity that lesson 6.2 showed is forced when `Q = K`. With the first pair of different projections it attends to **cat** at 0.515. With this lesson's matrices it attends to *cat* at **0.661**, more strongly still, and drops to 0.101 on itself. Nothing about the architecture changed between these. **The weights are the model.** That is the single most important thing the toy examples teach, and it is why the previous section matters: in a real model those numbers come from training, not from design." }] },

    { t: "h2", n: "04", text: "The second trace: Q, K, V", id: "qkv" },

    {"kind": "trace", "title": "W_K is a permutation of W_Q, so Q and K hold the same numbers reordered", "caption": "**Look at the `cat` rows: `Q` is `[1.851, 2.540, 1.841, 2.550]` and `K` is `[1.841, 2.550, 2.540, 1.851]`, the same four numbers in a different order.** That is the minimal way to make queries and keys different while keeping the arithmetic readable, and it is the same trick as 6.2's swap with four dimensions per head instead of two.", "left": "token", "codeW": 130, "vars": ["Q", "K"], "steps": [{"code": "I / the", "state": ["[2.000, 2.000, 2.000, 2.000]", "identical"], "tone": "accent"}, {"code": "cat", "state": ["[1.851, 2.540, 1.841, 2.550]", "[1.841, 2.550, 2.540, 1.851]"], "changed": [0, 1], "tone": "violet", "note": "a permutation"}, {"code": "sat", "state": ["[1.929, 1.584, 2.909, 0.604]", "[2.909, 0.604, 1.584, 1.929]"], "changed": [0, 1], "tone": "good"}], "t": "diagram", "id": "dg-6_4-04-3"},



    { t: "code", lang: "python", title: "The weights and the attention step", code:
"E = np.array([[1,0,1,0],[0,1,1,0],[1,1,0,0],[0,0,1,1],[1,0,0,1],[0,1,0,1]],float)\nids = [0,1,2]                                   # \"the cat sat\"\nPE = np.array([[np.sin(p),np.cos(p),np.sin(p/100),np.cos(p/100)] for p in range(3)])\nX  = E[ids] + PE\n\nWQ = np.array([[1,0,1,0],[0,1,0,1],[1,0,0,1],[0,1,1,0]],float)\nWK = np.array([[1,0,0,1],[0,1,1,0],[0,1,0,1],[1,0,1,0]],float)\nQ, K, V = X@WQ, X@WK, X                         # W_V = I, so V = X\n\nS = (Q@K.T) / np.sqrt(4)\nS += np.triu(np.ones((3,3)),1) * -1e9           # causal mask\nA = np.exp(S - S.max(1,keepdims=True)); A /= A.sum(1,keepdims=True)",
      caption: "Note the mask uses `-1e9` rather than `-inf`. Lesson 4.5 measured that anything below about `-1e4` underflows to exactly zero in float32, so the two are equivalent here." },

    /* program:after:The reproduction script, run unmodified */ { t: "code", lang: "python", title: "Queries and keys (executed)", code: `print("Q\\n", Q); print("K\\n", K)`,
      out: `Q
 [[2.    2.    2.    2.   ]
 [1.851 2.54  1.841 2.55 ]
 [1.929 1.584 2.909 0.604]]
K
 [[2.    2.    2.    2.   ]
 [1.841 2.55  2.54  1.851]
 [2.909 0.604 1.584 1.929]]` } /* end program:after:The reproduction script, run unmodified */,

    { t: "p", text: "Look at the *cat* rows: `Q` is `[1.851, 2.540, 1.841, 2.550]` and `K` is `[1.841, 2.550, 2.540, 1.851]` — the same four numbers in a different order. `W_K` is a permutation of `W_Q`, which is the minimal way to make queries and keys genuinely different while keeping the arithmetic readable." },

    { t: "h2", n: "05", text: "Scores through to attention", id: "scores" },

    {"kind": "trace", "title": "Raw scores near 16, scaled to 8, and the mask forcing row 0 to 1.000", "caption": "**The raw scores are all between 12 and 20. They are large because each vector has four components of around 2, and dividing by `sqrt(4) = 2` halves them**, which is 4.3's scaling doing its job. Then the causal mask: **row 0 comes out `[1, 0, 0]`, which is forced rather than chosen**: the first token has one visible position, so its softmax is 1 whatever the score was.", "left": "stage", "codeW": 150, "vars": ["row 0 (the)", "row 2 (sat)"], "steps": [{"code": "raw QK^T", "state": ["[16.000, 17.567, 14.052]", "[14.052, 16.099, 12.341]"], "tone": "warn"}, {"code": "scaled by sqrt(4)", "state": ["[8.000, 8.783, 7.026]", "[7.026, 8.050, 6.170]"], "changed": [0, 1], "tone": "good"}, {"code": "masked + softmaxed", "state": ["[1.000, 0.000, 0.000]", "[0.238, 0.661, 0.101]"], "changed": [0, 1], "tone": "violet", "note": "row 0 is forced"}], "t": "diagram", "id": "dg-6_4-05-4"},



    /* program:2 */ { t: "code", lang: "python", title: "Scores, scaling, mask and softmax (executed)", code: `print("raw scores\\n", Q @ K.T)
print("divided by 2\\n", Q @ K.T / 2)
print("masked and softmaxed\\n", A)`,
      out: `raw scores
 [[16.    17.567 14.052]
 [17.567 19.287 14.757]
 [14.052 16.099 12.341]]
divided by 2
 [[8.    8.783 7.026]
 [8.783 9.644 7.378]
 [7.026 8.05  6.17 ]]
masked and softmaxed
 [[1.    0.    0.   ]
 [0.297 0.703 0.   ]
 [0.238 0.661 0.101]]` } /* end program:2 */,

    { t: "callout", kind: "insight", title: "Watch the softmax by hand on the last row",
      body: [{ t: "p", text: "Scores `[7.026, 8.050, 6.170]`. Subtract the row maximum, 8.050, to get `[−1.024, 0.000, −1.880]` — this subtraction changes nothing mathematically, since softmax is shift-invariant, and it is what stops `exp` overflowing in a real implementation. Exponentiate to `[0.359, 1.000, 0.153]`, sum to 1.512, divide to get `[0.238, 0.661, 0.101]`. That max-subtraction is the same trick that, generalised to running statistics over blocks, becomes the online softmax behind FlashAttention and ring attention in lessons 5.2 and 5.12." }] },

    { t: "h2", n: "06", text: "The rest of the block", id: "rest" },

    {"kind": "trace", "title": "Four operations and the vector is back where it started, modified", "caption": "`Z = AV` gives **[0.987, 1.315, 0.908, 1.000]**, `W_O` maps it back to `d_model` as **[1.895, 2.223, 2.315, 1.987]**, and the residual add gives **[3.804, 2.807, 2.335, 2.987]**. Which makes 4.7's claim concrete: **the output of attention is roughly the same magnitude as the input, and the residual roughly doubles it** — so the block's contribution is comparable in size to what it was given, **and the normalisation that follows is not optional bookkeeping.**", "left": "step", "codeW": 150, "vars": ["the 'sat' row"], "steps": [{"code": "Z = A V", "state": ["[0.987, 1.315, 0.908, 1.000]"], "tone": "good"}, {"code": "O = Z W_O", "state": ["[1.895, 2.223, 2.315, 1.987]"], "changed": [0], "tone": "good"}, {"code": "X + O (residual)", "state": ["[3.804, 2.807, 2.335, 2.987]"], "changed": [0], "tone": "warn", "note": "roughly doubled"}], "t": "diagram", "id": "dg-6_4-06-5"},



    /* program:3 */ { t: "code", lang: "python", title: "The rest of the block, for 'sat' (executed)", code: `layernorm = lambda x: (x - x.mean(-1, keepdims=True)) / x.std(-1, keepdims=True)
W_O = np.array([[1, 0, 0, 1], [0, 1, 1, 0], [1, 1, 0, 0], [0, 0, 1, 1]], float)
W1 = np.hstack([np.eye(4), -np.eye(4)])                    # 4 -> 8: one unit for the positive part, one for the negative part
W2 = np.vstack([np.eye(4), 0.5 * np.eye(4)])               # 8 -> 4
Z = A @ V
n = layernorm(X + Z @ W_O)
h = layernorm(n + np.maximum(n @ W1, 0) @ W2)
logits = h @ E.T; p = softmax(logits)
for name, M in (("A V", Z), ("x W_O", Z @ W_O), ("+ X", X + Z @ W_O), ("LayerNorm", n), ("FFN, add, LayerNorm", h)): print(f"{name:20s}", M[2])
print("probabilities       ", {w: round(float(v), 3) for w, v in zip(words, p[2])})`,
      out: `A V                  [0.987 1.315 0.908 1.   ]
x W_O                [1.895 2.223 2.315 1.987]
+ X                  [3.804 2.807 2.335 2.987]
LayerNorm            [ 1.548 -0.333 -1.222  0.007]
FFN, add, LayerNorm  [ 1.711 -0.51  -0.813 -0.388]
probabilities        {'the': 0.234, 'cat': 0.025, 'sat': 0.316, 'on': 0.029, 'mat': 0.357, '<eos>': 0.039}` } /* end program:3 */,

    { t: "callout", kind: "insight", title: "The prediction changed, and only the weights did",
      body: [{ t: "p", text: "The last word of the trace, *sat*, goes through a feed-forward network that expands 4 numbers to 8 and back, with a ReLU in between. The final distribution puts *mat* first at **0.357**, *sat* at 0.316 and *the* at 0.234. Lesson 6.3 ended with *mat* at 0.475 for the same three words. Neither distribution says anything about English, because the weights were written by hand. What the trace shows is the route a number takes: blend, project, add, normalise, expand, contract, add, normalise, compare with every word." }] },

    { t: "h2", n: "07", text: "The antisymmetry, confirmed", id: "antisymmetry" },

    {"kind": "trace", "title": "Different weights, different logits, and the pairs still sum to zero", "caption": "**The logits are completely different from 6.3's: `cat` is now −1.3233 where it was −1.6319, and every pair still sums to 0.000000, with `sum(h) = 0.000000`.** Which confirms §06's explanation rather than restating it: **the antisymmetry does not depend on the weights at all. It follows from LayerNorm forcing the hidden state to sum to zero and the toy vocabulary's embeddings being complementary pairs**, a structural property, visible twice.", "left": "pair", "codeW": 190, "vars": ["sum"], "steps": [{"code": "logit(the) + logit(<eos>)", "state": ["0.000000"], "tone": "violet"}, {"code": "logit(sat) + logit(on)", "state": ["0.000000"], "tone": "violet"}, {"code": "logit(cat) + logit(mat)", "state": ["0.000000"], "tone": "violet"}, {"code": "sum(h)", "state": ["0.000000"], "changed": [0], "tone": "good", "note": "the cause, not a coincidence"}], "t": "diagram", "id": "dg-6_4-07-6"},



    /* program:4 */ { t: "code", lang: "python", title: "The opposite pairs again (executed)", code: `at = words.index
for a, b in (("the", "<eos>"), ("sat", "on"), ("cat", "mat")):
    print(f"{a} {logits[2, at(a)]:+.4f}   {b} {logits[2, at(b)]:+.4f}   sum {abs(logits[2, at(a)] + logits[2, at(b)]):.6f}")
print(f"sum of h: {abs(h[2].sum()):.6f}")`,
      out: `the +0.8981   <eos> -0.8981   sum 0.000000
sat +1.2009   on -1.2009   sum 0.000000
cat -1.3233   mat +1.3233   sum 0.000000
sum of h: 0.000000` } /* end program:4 */,

    { t: "callout", kind: "crit", title: "A prediction that held on independent weights",
      body: [{ t: "p", text: "Lesson 6.3 derived this from two facts — LayerNorm subtracts the mean so `sum(h) = 0`, and the vocabulary's embeddings pair to `[1,1,1,1]` — and predicted it must hold **for any input and any weights**. Here it does, on completely different matrices producing completely different logit values. That is how you tell a derived property from a coincidence: it survives changing everything the derivation did not depend on. Note what it implies about this toy model: `p(mat)` and `p(cat)` are forced to be reciprocally related, so the vocabulary itself constrains what the model can express. Real vocabularies have no such structure, which is why real logits show no such symmetry." }] },

    { t: "h2", n: "08", text: "What the stack looks like assembled", id: "assembled" },

    { t: "diagram", kind: "flow", title: "One decoder block, every piece named", cols: 3,
      nodes: [
        { id: "t", text: "Tokenise, embed, add position", tone: "accent" },
        { id: "n1", text: "LayerNorm", tone: "teal" },
        { id: "a", text: "Masked multi-head self-attention", tone: "violet" },
        { id: "r1", text: "Residual: x + attention", tone: "teal" },
        { id: "n2", text: "LayerNorm", tone: "teal" },
        { id: "f", text: "FFN: d_model to d_ff to d_model", tone: "violet" },
        { id: "r2", text: "Residual: x + FFN", tone: "teal" },
        { id: "h", text: "Final norm, LM head, softmax", tone: "good" }
      ],
      edges: [["t","n1"],["n1","a"],["a","r1"],["r1","n2"],["n2","f"],["f","r2"],["r2","h"]] },

    { t: "callout", kind: "trap", title: "Assuming hand-picked weights behave like trained ones",

      body: [

        { t: "p", text: "Worked examples use small hand-chosen weights to make the arithmetic visible. Conclusions about which token attends where do not transfer to trained models." },

        { t: "p", text: "Use worked examples to understand the mechanism, and inspect trained models to understand behaviour." }

      ] },


    { t: "exercise", kind: "Challenge", title: "Run the trace and then change it", difficulty: "core", minutes: 30,
      requirements: [
        "Run the NumPy script and confirm the attention row [0.238, 0.661, 0.101] for 'sat'.",
        "Change W_K to equal W_Q and see how the attention pattern collapses toward self-attention.",
        "Replace the mask value -1e9 with -10 and measure how much weight leaks to the future.",
        "Break the vocabulary's complementary pairing and confirm the logit antisymmetry disappears.",
        "For each component in the section 01 table, write the when-and-why in your own words without looking."
      ],
      hint: "W_O is in the lesson's program. To check a W_O you wrote yourself, note that each component of [1.895, 2.223, 2.315, 1.987] is the sum of two entries of Z = [0.987, 1.315, 0.908, 1.000]: match the sums to see which rows each column reads.",
      solution: {
        lang: "python", title: "both_traces.py",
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
# The lesson's script, with W_O recovered from its printed output (each column sums two rows of Z).
ids = [0, 1, 2]                                   # "the cat sat"
PE = np.array([[np.sin(p), np.cos(p), np.sin(p / 100), np.cos(p / 100)] for p in range(3)])
X = E[ids] + PE
WQ = np.array([[1, 0, 1, 0], [0, 1, 0, 1], [1, 0, 0, 1], [0, 1, 1, 0]], float)
WK = np.array([[1, 0, 0, 1], [0, 1, 1, 0], [0, 1, 0, 1], [1, 0, 1, 0]], float)
WO = np.array([[1, 0, 0, 1], [0, 1, 1, 0], [1, 1, 0, 0], [0, 0, 1, 1]], float)

def attend(WQ, WK, mask=-1e9):
    S = (X @ WQ) @ (X @ WK).T / np.sqrt(4) + np.triu(np.ones((3, 3)), 1) * mask
    return softmax(S)

# 1. The part of the run the lesson shows: attention and the output projection.
A = attend(WQ, WK); Z = A @ X
print("attention rows:\\n", np.round(A, 3))
print("O = Z W_O for 'sat':", np.round(Z[2] @ WO, 3), "(lesson: [1.895, 2.223, 2.315, 1.987])")

# 2. W_K = W_Q: the score matrix becomes symmetric and attention drifts toward self.
print("\\nW_K = W_Q:\\n", np.round(attend(WQ, WQ), 3))

# 3. Mask value -10 instead of -1e9: weight leaking to future positions.
leak = attend(WQ, WK, mask=-10)[np.triu_indices(3, 1)]
print(f"\\nmask -10 leaks {leak.max():.2e} at worst ({leak.sum():.2e} in total across the masked cells)")

# 4. Antisymmetry needs paired embeddings, whatever the FFN. Use an identity FFN here.
def logits_for(emb):
    h = layernorm(layernorm(X + Z @ WO)[2])          # residual + norm; identity FFN; final norm
    return h @ emb.T
pairs = [("the", "<eos>"), ("sat", "on"), ("cat", "mat")]
sums = lambda lg: [round(float(lg[VOCAB.index(a)] + lg[VOCAB.index(b)]), 6) + 0.0 for a, b in pairs]
E2 = E.copy(); E2[VOCAB.index("mat")] = [1, 0, 0.5, 1]
print("paired logit sums, original vocabulary:", sums(logits_for(E)))
print("paired logit sums, 'mat' changed:      ", sums(logits_for(E2)))
`,
        out: `attention rows:
 [[1.    0.    0.   ]
 [0.297 0.703 0.   ]
 [0.238 0.661 0.101]]
O = Z W_O for 'sat': [1.895 2.223 2.315 1.987] (lesson: [1.895, 2.223, 2.315, 1.987])

W_K = W_Q:
 [[1.    0.    0.   ]
 [0.249 0.751 0.   ]
 [0.256 0.32  0.424]]

mask -10 leaks 9.94e-05 at worst (1.20e-04 in total across the masked cells)
paired logit sums, original vocabulary: [0.0, 0.0, 0.0]
paired logit sums, 'mat' changed:       [0.0, 0.0, -0.61099]`,
        notes: [
          { t: "p", text: "The attention rows match the lesson, with [0.238, 0.661, 0.101] for 'sat', and so does the projected output [1.895, 2.223, 2.315, 1.987]. The solution leaves the 4→8→4 feed-forward network out, so its final probabilities are its own and differ from the lesson's." },
          { t: "p", text: "With W_K = W_Q the scores become symmetric and 'sat' moves weight toward itself (0.101 → 0.424). A mask value of −10 instead of −1e9 leaked at most 1e-4 of the weight into the future: small, but a real information leak in training, and it grows with larger score magnitudes." },
          { t: "p", text: "The antisymmetry check skips the feed-forward network, and that does not matter. Any network ending in LayerNorm, with tied output weights over a vocabulary whose pairs sum to a constant vector, gives paired logits that cancel. Changing 'mat' moved only its own pair (−0.611)." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a worked example with wrong rows",
      body: [
        { t: "p", text: "**Symptom.** Students following a widely shared worked attention example got different numbers and assumed they had made a mistake." },
        { t: "p", text: "**Mechanism.** Two of the example's output rows were arithmetically wrong. Nobody had run the example through code." },
        { t: "p", text: "**Fix.** The example was rewritten as a short program whose printed output is pasted into the document, so the numbers and the code cannot drift apart." }
      ] }
  ],

  takeaways: [
    "The frame — what it is, when and why you need it, how it works — puts the motivation before the mechanics, which is what most explanations skip.",
    "Every weight matrix is learned: shape fixed by architecture, values random at init, updated by gradient descent. None is designed.",
    "The toy 0/1 matrices are pedagogy; real ones are dense floats with no visible structure, and the same attention patterns emerge because they lowered the loss.",
    "Three weight choices put 'sat's attention at 0.510 on itself, 0.515 on 'cat', and 0.661 on 'cat' — same sentence, same formula. The weights are the model.",
    "The second trace ends with mat at 0.357, sat at 0.316 and the at 0.234, after a 4→8→4 feed-forward network.",
    "The first token's attention row is always [1, 0, 0] under a causal mask: it has only one position to look at, whatever the weights are.",
    "Subtracting the row maximum before exponentiating is shift-invariant and prevents overflow; generalised to running statistics it becomes the online softmax behind FlashAttention.",
    "The logit antisymmetry predicted in 6.3 held on entirely different weights — a derived property, not a coincidence.",
    "That antisymmetry means the toy vocabulary itself constrains what the model can express; real vocabularies have no such structure."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Where do a transformer's weight matrices come from?",
      options: ["Hand-designed for each task", "Fixed shapes; values learned by descent", "Derived from the vocabulary", "W_Q and W_K are fixed; only FFNs learn"],
      answer: 1,
      why: "Nobody programs W_Q to find subjects. The subject-verb attention pattern in the toy examples appears because the matrices were hand-picked to be readable; in a real model the same pattern emerges because it lowered the loss. Real matrices are dense floats with no visible structure." },
    { stem: "The same sentence gave 'sat' weights of 0.510 on itself, then 0.515 on 'cat', then 0.661 on 'cat'. What changed?",
      options: ["The input sentence", "Only the weight matrices", "The positional encoding", "The number of heads"],
      answer: 1,
      why: "Identity projections force self-similarity because Q = K makes a token's highest score its own squared norm. Two different real projection pairs then produce two different linguistic readings. Nothing structural differs between the three — which is the clearest demonstration that the weights are the model." },
    { stem: "Why subtract the row maximum before exponentiating in softmax?",
      options: ["It improves the distribution's calibration", "Shift-invariance: it only prevents overflow", "It applies the causal mask", "It normalises the scale of the logits"],
      answer: 1,
      why: "Scores [7.026, 8.050, 6.170] become [-1.024, 0.000, -1.880], exponentiate safely, and give the same weights. Generalised from a single row-max to running statistics carried across blocks, this becomes the online softmax that makes FlashAttention and ring attention possible without materialising the full matrix." },
    { stem: "The logit antisymmetry reappeared on completely different weights. Why does that matter?",
      options: ["The weights were badly chosen", "The property is derived, not chance", "It proves the trace is wrong", "The model is undertrained"],
      answer: 1,
      why: "Lesson 6.3 predicted it must hold for any input and any weights, from two structural facts. Surviving a change to everything the derivation did not depend on is exactly how a derived property is distinguished from a coincidence. It also means this toy vocabulary constrains what the model can express — real vocabularies do not." }
  ] },

  interview: { title: "Interview", sub: "The stack as a whole", questions: [
    { level: "Core", q: "Explain the transformer stack to someone who has read the formulas but does not feel they understand it.",
      strong: "Lead with why each piece exists, not what it computes.",
      answer: [{ t: "p", text: "I'd go component by component and put the motivation first, because the formulas are usually the part people already have. Tokenisation exists because networks need numbers, and subwords specifically because word-level vocabularies are enormous and can't handle unseen words. Embeddings exist because token ids are arbitrary labels with no notion of similarity. Positional encoding exists because attention is permutation-equivariant — it genuinely cannot distinguish 'dog bites man' from 'man bites dog', which is provable in two lines. Self-attention exists because an RNN's fixed-size state forgets, and attention connects any two positions in one step regardless of distance. Multi-head exists because one head can only produce one notion of relevance. Masking exists because training is parallel and a position must not see its own answer. The FFN exists because attention only mixes information between tokens; something has to transform it. Residuals exist because deep stacks need an unobstructed gradient path. And normalisation keeps activations stable across dozens of layers. Once someone has the why for each, the how is much easier to retain, because each formula is now the answer to a question rather than a thing to memorise." }] },
    { level: "Senior", q: "Someone shows you a hand-worked transformer example. How much do you trust it?",
      strong: "Not at all until recomputed — and I have data on both outcomes.",
      answer: [{ t: "p", text: "I verify it, and that's cheap: a one-layer, one-head example is about twenty lines of NumPy. Worked examples are extremely valuable for learning, but slips are common, typically a final weighted sum that doesn't match the weights printed above it, or rounding that accumulates over several steps. I check invariants first: every attention row sums to one, masked entries are exactly zero, a LayerNorm output has mean zero. Then I recompute the whole thing and compare the attention step with PyTorch's scaled_dot_product_attention. There's a second payoff beyond catching errors, which is that recomputation surfaces structure the prose misses. Working such a trace I noticed the logits came out in exactly cancelling pairs, derived why from LayerNorm's zero-mean output combined with the toy vocabulary's complementary embeddings, and then confirmed the prediction held on a completely different set of weights. That's the kind of understanding you only get from the numbers." }] },
    { level: "Senior", q: "A toy example shows an attention head cleanly finding a sentence's subject. What should a learner take from that?",
      strong: "The mechanism, not the pattern — the weights were chosen to make it visible.",
      answer: [{ t: "p", text: "They should take away the mechanism and be careful about the pattern. The mechanism is real and important: because W_Q and W_K are different matrices, a token's query can look for something other than a copy of itself, and that's what makes structural relationships expressible at all. I can show the contrast directly — with identity projections the word 'sat' put 51% of its attention on itself, which is just self-similarity since a vector's dot product with itself is its squared norm. With genuinely different projections it put 51.5% on 'cat', its subject, and with a third set of weights 66.1%. What they should not take away is that this particular pattern was discovered. Those toy matrices were hand-picked so the attention pattern would be human-readable — in one case W_K was literally W_Q with two dimensions swapped. In a real model the matrices are dense floats produced only by gradient descent, and an equivalent pattern emerges because it lowered next-token loss, not because anyone designed it. The honest framing is that the toy shows what the mechanism can express; training is what determines what it does express. And when you go looking in real models, what you find is messier — I probed all 144 heads of BERT and found one clean previous-token head at weight 0.716, while most heads were dominated by attention sinks sending up to 86% of their mass to a structural token with no content." }] }
  ] }
});
