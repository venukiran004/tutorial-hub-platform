/* ============================================================================
   LESSON 6.1 — The Toy Model: Tokenize, Embed, Position
   ========================================================================= */
EC.receiveLesson({
  id: "6.1",

  lede: "**This module runs a complete transformer small enough to check on paper.** Six words, four dimensions, one head, one layer: you can follow the arithmetic from tokenisation through to a 47.51% prediction of *mat*, and every number is printed by code you can run. This lesson covers the setup and the first three steps.",

  objectives: [
    "State the toy model's configuration and how it maps to a real one",
    "Perform the embedding lookup and understand what it is not doing",
    "Compute sinusoidal positional encoding at d = 4 by hand",
    "Explain why position is added rather than concatenated",
    "Recognise which simplifications are pedagogical and which are real"
  ],

  prerequisites: ["5.12", "4.2"],

  blocks: [

    { t: "h2", n: "01", text: "The toy model", id: "setup" },

    {"kind": "trace", "title": "Five numbers scaled down by three to four orders of magnitude", "caption": "The toy is not a simplification of the mechanism, only of the sizes — **one head where GPT-3 has 96, four dimensions where it has 12,288, six words where it has 50,257.** Every operation in the next three lessons is the real operation on these numbers. **Which is the point of working it by hand: there is nothing in a 175B model's forward pass that does not appear here**, so if the arithmetic below is followable, the architecture is understood.", "left": "component", "codeW": 170, "vars": ["toy", "real GPT-3", "ratio"], "steps": [{"code": "vocabulary", "state": ["6 words", "50,257", "8,376x"], "tone": "accent"}, {"code": "d_model", "state": ["4", "12,288", "3,072x"], "changed": [0, 1, 2], "tone": "accent"}, {"code": "attention heads", "state": ["1", "96", "96x"], "changed": [0, 1, 2], "tone": "accent"}, {"code": "layers", "state": ["1", "96", "96x"], "changed": [0, 1, 2], "tone": "accent"}, {"code": "d_ff", "state": ["4", "49,152", "12,288x"], "changed": [0, 1, 2], "tone": "violet", "note": "same operations throughout"}], "t": "diagram", "id": "dg-6_1-01-0"},



    { t: "table",
      head: ["Component", "Toy value", "Real GPT-3"],
      rows: [
        ["Vocabulary size", "6 words", "50,257"],
        ["Embedding dim `d_model`", "4", "12,288"],
        ["Attention heads", "1", "96"],
        ["Transformer layers", "1", "96"],
        ["FFN hidden size", "4", "49,152"]
      ] },

    /* program:1 */ { t: "code", lang: "python", title: "The vocabulary and its embedding table (executed)", code: `import numpy as np
np.set_printoptions(precision=4, suppress=True)
words = ["the", "cat", "sat", "on", "mat", "<eos>"]
E = np.array([[1, 0, 1, 0], [0, 1, 1, 0], [1, 1, 0, 0], [0, 0, 1, 1], [1, 0, 0, 1], [0, 1, 0, 1]], float)
for i, (w, row) in enumerate(zip(words, E)): print(i, f"{w:6s}", row.astype(int))`,
      out: `0 the    [1 0 1 0]
1 cat    [0 1 1 0]
2 sat    [1 1 0 0]
3 on     [0 0 1 1]
4 mat    [1 0 0 1]
5 <eos>  [0 1 0 1]` } /* end program:1 */,

    { t: "p", text: "That table is the token embedding matrix `E`, shape 6×4. In a real model these numbers are learned; here they are chosen to keep the arithmetic followable. The task is to predict what follows *\"the cat sat\"*." },

    { t: "callout", kind: "note", title: "Two simplifications, and what stays real",
      body: [{ t: "p", text: "The toy model makes exactly two concessions. **The attention projections are the identity**, so `Q = K = V = X` — the token vectors themselves act as queries, keys and values. **The FFN uses identity weights with a bias**, rather than large learned matrices. Everything else — the scaling by `sqrt(d_k)`, the causal mask, the softmax, both residuals, both LayerNorms, weight tying at the output — is exactly what a real transformer does. Lesson 6.2 works the version with genuine `W_Q`, `W_K`, `W_V`, so the simplification is temporary rather than a permanent hand-wave." }] },

    { t: "h2", n: "02", text: "Tokenise", id: "tokenise" },

    {"kind": "trace", "title": "Three words become three integers, and the text is never seen again", "caption": "**The stack receives integers and never sees the text again — so whatever the tokeniser decides is the model's entire view of the input.** One word per token here; a real tokeniser uses subwords, as 4.8 measured, **and nothing downstream cares.** Which is worth holding onto, because it means every tokenisation finding in module 4 is a finding about model capability rather than about preprocessing hygiene.", "left": "stage", "codeW": 170, "vars": ["value"], "steps": [{"code": "text", "state": ["'the cat sat'"], "tone": "accent"}, {"code": "tokens", "state": ["['the', 'cat', 'sat']"], "changed": [0], "tone": "good"}, {"code": "ids", "state": ["[0, 1, 2]"], "changed": [0], "tone": "good"}, {"code": "what the model sees", "state": ["only this - the text is gone"], "changed": [0], "tone": "violet"}], "t": "diagram", "id": "dg-6_1-02-1"},



    /* program:2 */ { t: "code", lang: "python", title: "Text to ids (executed)", code: `sentence = "the cat sat".split()
ids = [words.index(w) for w in sentence]
print(sentence, "->", ids)`,
      out: `['the', 'cat', 'sat'] -> [0, 1, 2]` } /* end program:2 */,

    { t: "p", text: "One word, one token — a real tokeniser uses subwords, as lesson 4.8 measured in detail, but nothing downstream cares. The stack receives integers and never sees the text again. Whatever the tokeniser decides is the model's entire view of the input." },

    { t: "h2", n: "03", text: "Embedding lookup", id: "embed" },

    {"kind": "trace", "title": "Three vectors carrying identity and no order at all", "caption": "The lookup is the whole operation — **`E[0]`, `E[1]`, `E[2]`, three rows of a 6×4 table.** And the resulting matrix has a property worth naming before fixing it: **at this point the model cannot distinguish *“the cat sat”* from *“sat cat the”*, exactly as 4.9 proved for attention in general.** The vectors encode which words are present, in no particular arrangement.", "left": "id", "codeW": 130, "vars": ["word", "E[id]"], "steps": [{"code": "0", "state": ["the", "[1, 0, 1, 0]"], "tone": "good"}, {"code": "1", "state": ["cat", "[0, 1, 1, 0]"], "changed": [0, 1], "tone": "good"}, {"code": "2", "state": ["sat", "[1, 1, 0, 0]"], "changed": [0, 1], "tone": "good"}, {"code": "order information", "state": ["none yet", "4.9's permutation proof"], "changed": [0, 1], "tone": "crit"}], "t": "diagram", "id": "dg-6_1-03-2"},



    /* program:3 */ { t: "code", lang: "python", title: "Looking up rows, and multiplying one-hot vectors (executed)", code: `tokens = E[ids]
print(tokens)
one_hot = np.eye(6)[ids]
print("one-hot rows x E gives the same:", np.array_equal(one_hot @ E, tokens))`,
      out: `[[1. 0. 1. 0.]
 [0. 1. 1. 0.]
 [1. 1. 0. 0.]]
one-hot rows x E gives the same: True` } /* end program:3 */,

    { t: "callout", kind: "insight", title: "A lookup is a matrix multiply in disguise",
      body: [{ t: "p", text: "Selecting row `i` of `E` is identical to multiplying a one-hot vector by `E`. That equivalence is not a curiosity — it is why the embedding table can be trained by ordinary backpropagation, and why **weight tying** at the output in lesson 6.3 works: the same matrix maps one-hot to vector on the way in and vector to logits on the way out. Implementations use a gather because it is far faster than multiplying by a mostly-zero matrix, but the mathematics is a linear layer." }] },

    { t: "p", text: "These vectors carry identity but no order — the model at this point cannot distinguish *\"the cat sat\"* from *\"sat cat the\"*, exactly as lesson 4.9 proved for attention in general." },

    { t: "h2", n: "04", text: "Positional encoding", id: "position" },

    {"kind": "trace", "title": "One fast pair and one slow pair, which is the whole spectrum at d=4", "caption": "**At `d = 4` the four dimensions are `[sin(pos), cos(pos), sin(pos/100), cos(pos/100)]`**, the miniature version of 4.2's geometric spectrum. Read the columns: **the fast pair swings from 0.0000 to 0.9093 over three positions while the slow pair moves from 0.0000 to 0.0200.** So **the fast pair distinguishes adjacent positions and the slow pair would distinguish regions of a much longer sequence.**", "left": "pos", "codeW": 120, "vars": ["fast pair", "slow pair"], "steps": [{"code": "0", "state": ["[0.0000, 1.0000]", "[0.0000, 1.0000]"], "tone": "accent"}, {"code": "1", "state": ["[0.8415, 0.5403]", "[0.0100, 1.0000]"], "changed": [0, 1], "tone": "good"}, {"code": "2", "state": ["[0.9093, -0.4161]", "[0.0200, 0.9998]"], "changed": [0, 1], "tone": "good", "note": "slow pair barely moves"}], "t": "diagram", "id": "dg-6_1-04-3"},



    { t: "math", tex: "PE_{(pos,\\,2i)} = \\sin\\!\\left(\\frac{pos}{10000^{2i/d}}\\right), \\qquad PE_{(pos,\\,2i+1)} = \\cos\\!\\left(\\frac{pos}{10000^{2i/d}}\\right)" },

    { t: "p", text: "At `d = 4` there are two frequency pairs, so the four dimensions are `[sin(pos), cos(pos), sin(pos/100), cos(pos/100)]` — one fast pair and one slow pair, the miniature version of the geometric spectrum from lesson 4.2." },

    /* program:4 */ { t: "code", lang: "python", title: "Three positions (executed)", code: `PE = np.array([[np.sin(p), np.cos(p), np.sin(p / 100), np.cos(p / 100)] for p in range(3)])
for p, row in enumerate(PE): print(f"position {p}: {row}")`,
      out: `position 0: [0. 1. 0. 1.]
position 1: [0.8415 0.5403 0.01   1.    ]
position 2: [ 0.9093 -0.4161  0.02    0.9998]` } /* end program:4 */,

    { t: "callout", kind: "insight", title: "Watch the two pairs move at different rates",
      body: [{ t: "p", text: "From position 0 to 2 the **fast** pair swings from `[0.00, 1.00]` to `[0.91, -0.42]` — the cosine has changed sign. The **slow** pair moves from `[0.00, 1.00]` to `[0.02, 0.9998]`, barely at all. With only three positions the slow pair is nearly useless, which is precisely the point: it is there to distinguish position 5 from position 500, not position 0 from position 2. A real model with `d_model = 768` has 384 such pairs spanning wavelengths from 6.28 to over 60,000 positions." }] },

    { t: "h2", n: "05", text: "The layer input", id: "input" },

    {"kind": "trace", "title": "Position 0 turns [1,0,1,0] into all ones", "caption": "The addition is elementwise and the first row is instructive: **`E[the] + PE(0)` is `[1,0,1,0] + [0,1,0,1]` = `[1,1,1,1]`** — the positional encoding at position 0 is **not** a zero vector, so even the first token's representation is moved. And this `X` is now the only input the block will see: **three rows, four columns, with word identity and position already blended into the same four numbers and no way to separate them again.**", "left": "token (position)", "codeW": 150, "vars": ["embedding", "+ PE", "= X row"], "steps": [{"code": "the (0)", "state": ["[1,0,1,0]", "[0.00, 1.00, 0.00, 1.00]", "[1.0000, 1.0000, 1.0000, 1.0000]"], "tone": "violet", "note": "PE(0) is not zero"}, {"code": "cat (1)", "state": ["[0,1,1,0]", "[0.84, 0.54, 0.01, 1.00]", "[0.8415, 1.5403, 1.0100, 1.0000]"], "changed": [0, 1, 2], "tone": "good"}, {"code": "sat (2)", "state": ["[1,1,0,0]", "[0.91, -0.42, 0.02, 1.00]", "[1.9093, 0.5839, 0.0200, 0.9998]"], "changed": [0, 1, 2], "tone": "good"}, {"code": "shape", "state": ["-", "-", "(3 tokens x 4 dims)"], "changed": [2], "tone": "accent"}], "t": "diagram", "id": "dg-6_1-05-4"},



    /* program:5 */ { t: "code", lang: "python", title: "The input to the first layer (executed)", code: `X = tokens + PE
for w, t, p, x in zip(sentence, tokens, PE, X): print(f"{w}: {t.astype(int)} + {np.round(p, 2)} = {x}")
print("shape", X.shape, "= (tokens, d_model)")`,
      out: `the: [1 0 1 0] + [0. 1. 0. 1.] = [1. 1. 1. 1.]
cat: [0 1 1 0] + [0.84 0.54 0.01 1.  ] = [0.8415 1.5403 1.01   1.    ]
sat: [1 1 0 0] + [ 0.91 -0.42  0.02  1.  ] = [1.9093 0.5839 0.02   0.9998]
shape (3, 4) = (tokens, d_model)` } /* end program:5 */,

    { t: "callout", kind: "trap", title: "Addition looks lossy and is not",
      body: [{ t: "p", text: "Summing content and position into the same four numbers seems to destroy both — `z0` is now `[1, 1, 1, 1]`, which is not obviously *the* at position 0. The objection is reasonable and the answer is that the network never needs to recover them separately; it only needs *some* linear projection that responds to whichever it cares about, and with enough dimensions such projections exist. At `d = 4` this is genuinely cramped and the toy model is working harder than a real one would. At 768 dimensions there is ample room, which is why concatenation — which would spend a fixed fraction of the width on position forever — was not worth it." }] },

    { t: "h2", n: "06", text: "The journey ahead", id: "journey" },

    { t: "diagram", kind: "steps", title: "What the remaining lessons compute",
      items: [
        { title: "6.2 — Self-attention", text: "Q K^T, scale by root d_k, causal mask, softmax, blend the values. Both with identity projections and with real learned W_Q, W_K, W_V." },
        { title: "6.3 — Residual, norm, FFN, head", text: "Add the input back, normalise to mean 0 and variance 1, transform each token alone, normalise again, project to the vocabulary and softmax." },
        { title: "6.4 to 6.7 — Encoder-decoder", text: "The same machinery applied to translation, including cross-attention, the training loss and autoregressive inference." }
      ] },

    { t: "exercise", kind: "Challenge", title: "Check the setup by hand", difficulty: "intro", minutes: 25,
      requirements: [
        "Compute PE(3) and PE(4) with a calculator and confirm the fast pair has completed more than a full cycle by position 7.",
        "Verify that PE(pos+1) is the same rotation of PE(pos) at two different starting positions, as lesson 4.2 established.",
        "Compute X for a different three-word sentence from the same vocabulary.",
        "Write the embedding lookup as an explicit one-hot matrix multiply and confirm it gives the same rows.",
        "Work out at which position the slow pair's first component first exceeds 0.5."
      ],
      hint: "Write the rotation for a (sin, cos) pair as a 2×2 matrix acting on a row vector: [sin a, cos a] @ [[cos b, −sin b], [sin b, cos b]] = [sin(a+b), cos(a+b)]. Get the sign of the off-diagonal terms right and the error is zero.",
      solution: {
        lang: "python", title: "check_setup.py",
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
# 1. PE(3) and PE(4), and how far the fast pair has turned by position 7.
for p in (3, 4): print(f"PE({p}) = {np.round(PE(p), 4)}")
print(f"fast pair angle at position 7: {7:.1f} rad = {7 / (2 * np.pi):.3f} full cycles")

# 2. PE(pos+1) is the same rotation of PE(pos) wherever you start.
def R(k, w):  # rotate the (sin, cos) pair by angle w*k, written for row vectors [sin, cos]
    c, s = np.cos(w * k), np.sin(w * k); return np.array([[c, -s], [s, c]])
M = np.zeros((4, 4)); M[:2, :2] = R(1, 1.0); M[2:, 2:] = R(1, 0.01)
for p in (0, 5, 40): print(f"start {p:2}: max |PE(p)·M - PE(p+1)| = {np.abs(PE(p) @ M - PE(p + 1)).max():.1e}")

# 3. X for a different three-word sentence.
print("\\nX for 'the mat on':\\n", np.round(embed(["the", "mat", "on"]), 4))

# 4. The lookup is a one-hot matrix multiply.
ids = [VOCAB.index(w) for w in ("the", "cat", "sat")]
onehot = np.eye(len(VOCAB))[ids]
print("one-hot @ E equals E[ids]:", np.array_equal(onehot @ E, E[ids]))

# 5. Where the slow pair's first component first exceeds 0.5.
p = next(p for p in range(1000) if PE(p)[2] > 0.5)
print(f"slow pair: sin(pos/100) first exceeds 0.5 at position {p} (sin({p}/100) = {np.sin(p / 100):.4f}; exact crossing at 100·π/6 = {100 * np.pi / 6:.2f})")
`,
        out: `PE(3) = [ 0.1411 -0.99    0.03    0.9996]
PE(4) = [-0.7568 -0.6536  0.04    0.9992]
fast pair angle at position 7: 7.0 rad = 1.114 full cycles
start  0: max |PE(p)·M - PE(p+1)| = 0.0e+00
start  5: max |PE(p)·M - PE(p+1)| = 5.6e-17
start 40: max |PE(p)·M - PE(p+1)| = 1.1e-16

X for 'the mat on':
 [[ 1.      1.      1.      1.    ]
 [ 1.8415  0.5403  0.01    2.    ]
 [ 0.9093 -0.4161  1.02    1.9998]]
one-hot @ E equals E[ids]: True
slow pair: sin(pos/100) first exceeds 0.5 at position 53 (sin(53/100) = 0.5055; exact crossing at 100·π/6 = 52.36)`,
        notes: [
          { t: "p", text: "PE(3) and PE(4) match a calculator. The fast pair turns one radian per position, so by position 7 it has completed 1.11 cycles, and its values repeat roughly every 6.3 positions. That is why the slow pair is needed: two positions far apart can share a fast-pair value but never both." },
          { t: "p", text: "The one-step rotation reproduces PE(p+1) to 1e-16 starting from 0, 5 and 40, so 'one position later' is the same linear operation everywhere. The one-hot product equals the row lookup exactly. That equality is why an embedding table trains with ordinary backpropagation: the gradient flows to exactly the rows that were used." },
          { t: "p", text: "The slow pair's first component, sin(pos/100), first exceeds 0.5 at position 53. The exact crossing is 100·π/6 = 52.36. In a 6-word toy sentence the slow pair barely moves, which is why the lesson's X looks dominated by the fast pair." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a hand-worked example that disagreed with the code",
      body: [
        { t: "p", text: "**Symptom.** A trainee's hand calculation of an embedding plus position disagreed with the reference implementation." },
        { t: "p", text: "**Mechanism.** The hand calculation used positions starting at 1 while the code started at 0, so every position vector was shifted." },
        { t: "p", text: "**Fix.** Worked examples state their indexing conventions, and the code prints intermediate values so a reader can check each step." }
      ] }
  ],

  takeaways: [
    "The toy model is 6 words, d_model 4, 1 head, 1 layer — against GPT-3's 50,257 / 12,288 / 96 / 96.",
    "Two simplifications only: identity attention projections and an identity FFN. Scaling, masking, softmax, residuals, norms and weight tying are all real.",
    "An embedding lookup is exactly a one-hot matrix multiply, which is why it trains by backpropagation and why output weight tying works.",
    "At d = 4 the positional encoding has one fast pair and one slow pair: [sin(pos), cos(pos), sin(pos/100), cos(pos/100)].",
    "From position 0 to 2 the fast pair's cosine flips sign while the slow pair moves from 1.0000 to 0.9998 — the slow pair exists for distant positions, not adjacent ones.",
    "Every value in the setup is printed by a program in the lesson, so you can change one number and see what follows from it.",
    "X is (3 tokens × 4 dims), with z0 = [1, 1, 1, 1] and z2 = [1.9093, 0.5839, 0.0200, 0.9998].",
    "Adding position into the content dimensions looks lossy but is not, because the network needs projections that respond to each, not a way to separate them."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Which parts of the toy model are simplified, and which are real?",
      options: ["Everything in it is a simplification", "Only identity projections and the FFN", "Only the size of its vocabulary", "The softmax step is approximated"],
      answer: 1,
      why: "Setting Q = K = V = X and using identity FFN weights keeps the arithmetic hand-checkable. Everything else is exactly what a real transformer computes, and lesson 6.2 works the version with genuine learned W_Q, W_K and W_V so even the first simplification is temporary." },
    { stem: "Why is an embedding lookup equivalent to a matrix multiply?",
      options: ["It is not; a lookup is faster", "Row i of E equals one-hot × E", "Because embeddings are orthogonal", "Because d_model is small here"],
      answer: 1,
      why: "The gather is an implementation optimisation over multiplying by a mostly-zero matrix, but mathematically it is a linear layer. That equivalence is what lets the same matrix map one-hot to vector on the way in and vector to logits on the way out — weight tying, which lesson 6.3 uses." },
    { stem: "At d = 4, what does the slow frequency pair contribute over three positions?",
      options: ["Most of the positional signal", "Almost nothing at short range", "It separates first from last", "It encodes the token identity"],
      answer: 1,
      why: "The fast pair's cosine flips from 1.00 to -0.42 across the same three positions while the slow pair barely moves. Geometric frequency spacing gives resolution at every scale simultaneously — the slow dimensions separate position 5 from position 500, not position 0 from position 2." },
    { stem: "Why is positional information added to the embedding rather than concatenated?",
      options: ["Addition is more accurate", "Concatenation spends width on position", "Concatenation breaks the residual", "The sizes must match the vocabulary"],
      answer: 1,
      why: "Summing looks lossy — z0 becomes [1,1,1,1] — but the network never needs to separate the two signals, only to have projections sensitive to whichever matters. At d = 4 that is genuinely cramped; at 768 there is ample room, which is why the field settled on addition." }
  ] },

  interview: { title: "Interview", sub: "Model inputs", questions: [
    { level: "Core", q: "What happens between raw text and the first transformer block?",
      strong: "Tokenise to ids, look up embeddings, add positional encoding.",
      answer: [{ t: "p", text: "Three steps. Tokenisation turns text into integer ids using a subword vocabulary — after this point the model never sees characters again, so whatever the tokenizer decides is the model's entire view of the input. Then an embedding lookup maps each id to a learned vector, which is mathematically a one-hot times the embedding matrix, implemented as a gather for speed. That equivalence matters because it's why the same matrix can be reused at the output as the LM head, which is weight tying. Then positional encoding is added — added, not concatenated — because attention is permutation-equivariant and would otherwise treat the sequence as a set. On the toy model I worked through, 'the cat sat' becomes ids [0,1,2], those index three 4-dimensional vectors, and sinusoidal position vectors are summed in, giving a 3 by 4 matrix X that is the layer input. The thing people find counterintuitive is the addition: summing content and position into the same dimensions looks like it destroys both. It doesn't, because the network only needs projections that respond to each signal, not a way to recover them separately, and at realistic widths there's plenty of room." }] },
    { level: "Senior", q: "Why work through a toy model by hand when you can just read the code?",
      strong: "Because it makes every claim checkable, and errors in published explanations are common.",
      answer: [{ t: "p", text: "Because it converts explanations into claims you can falsify. Code tells you what an implementation does; working the numbers tells you whether what it does matches what the explanation says it does. Worked examples in articles and slides often contain slips, such as a weighted sum computed with the wrong row, and you cannot see them by reading: you find them when you recompute. There's a second reason, which is that the numbers surface structure the prose misses. Working the toy model's logits I noticed they came out in exactly opposite pairs, plus 0.4264 for one word and minus 0.4264 for another, and so on for all three pairs. That turns out to be a provable consequence of LayerNorm forcing the hidden state's sum to zero combined with a vocabulary whose embeddings pair up to all-ones. It is easy to miss on paper and obvious once you compute it." }] },
    { level: "Senior", q: "A model's first layer receives embeddings plus positions. What could go wrong before any attention runs?",
      strong: "Tokenisation mismatch, positional table overflow, and scale imbalance between the two signals.",
      answer: [{ t: "p", text: "Three things, all of which I've seen produce silent degradation rather than errors. First, tokenisation mismatch between training and serving — if the tokenizer version or the preprocessing differs, the ids index a vocabulary that means something else. I measured a case where a missing lowercase call was completely invisible on an uncased checkpoint and split one input from 2 tokens into 7 on a cased one, with no exception anywhere. Tokenizer and checkpoint have to be versioned together. Second, positional capacity: a learned positional table has no row past max_len, so a longer sequence either raises an index error or, worse, gets silently truncated somewhere upstream. Sinusoidal encoding computes fine at any position but the layers above it were never trained on those values, so it degrades rather than failing loudly. Third, scale imbalance. The relative magnitude of the token embedding and the positional signal determines which one dominates the first layer's input, and it varies a lot by model. Tracing GPT-2 I found the positional embedding's RMS was actually twice the token embedding's for the first few positions — the opposite of what the standard sqrt(d_model) scaling story predicts. If you're implementing from a paper, check what your actual checkpoint does rather than what the formula says, because getting it wrong changes every representation without any error." }] }
  ] }
});
