/* ============================================================================
   LESSON 6.6 — The Decoder, Cross-Attention and the Loss
   ========================================================================= */
EC.receiveLesson({
  id: "6.6",

  lede: "**This untrained toy model scores a cross-entropy loss of 3.86. Guessing uniformly over its five-word vocabulary would score 1.61.** It is far *worse than guessing*, and that is typical: of 1,000 random models, 90% did worse than guessing. Random weights are not neutral; they are confidently arbitrary, and cross-entropy punishes confident wrongness far harder than it punishes uncertainty. This lesson traces the decoder, shows cross-attention as the alignment matrix it is, and computes the loss that training would minimise.",

  objectives: [
    "Explain teacher forcing and the shifted-right decoder input",
    "Verify that decoder self-attention is masked and cross-attention is not",
    "Read cross-attention as a target-by-source alignment matrix",
    "Compute cross-entropy loss and compare it against a uniform baseline",
    "Recognise the signature of an untrained model in both the attention and the loss"
  ],

  prerequisites: ["6.5", "4.5"],

  blocks: [

    { t: "h2", n: "01", text: "Teacher forcing", id: "teacher" },

    {"kind": "trace", "title": "The input is the target shifted right, which is how three predictions train in parallel", "caption": "**The decoder input is `[<bos>, ich, liebe]` and the target is `[ich, liebe, KI]` — the same sequence offset by one.** So position 0 is given `<bos>` and must predict `ich`, position 1 is given `<bos> ich` and must predict `liebe`, and position 2 is given both and must predict `KI`. **All three are scored in one forward pass, which is only legitimate because the causal mask stops position 0 seeing `ich` in its own input.**", "left": "position", "codeW": 150, "vars": ["given", "must predict"], "steps": [{"code": "0", "state": ["<bos>", "ich"], "tone": "good"}, {"code": "1", "state": ["<bos> ich", "liebe"], "changed": [0, 1], "tone": "good"}, {"code": "2", "state": ["<bos> ich liebe", "KI"], "changed": [0, 1], "tone": "good"}, {"code": "all three", "state": ["one forward pass", "the mask makes it legal"], "changed": [0, 1], "tone": "violet"}], "t": "diagram", "id": "dg-6_6-01-0"},



    /* program:1 */ { t: "code", lang: "python", title: "Shift the answer right by one (executed)", code: `sentence = ["ich", "liebe", "KI"]
inputs, targets = ["<bos>"] + sentence[:-1], sentence
for i, t in enumerate(targets): print(f"position {i}: given {' '.join(inputs[:i + 1]):16s} predict {t}")`,
      out: `position 0: given <bos>            predict ich
position 1: given <bos> ich        predict liebe
position 2: given <bos> ich liebe  predict KI` } /* end program:1 */,

    { t: "callout", kind: "insight", title: "The shift is what makes all three predictions computable at once",
      body: [{ t: "p", text: "Feed the *correct* prefix rather than the model's own output, shifted one position right, and every position's prediction task is well posed simultaneously. Combined with the causal mask, all three are computed in **one forward pass**, which is the 79-fold gap between training and generation that lesson 4.5 measured. The cost is exposure bias: at training time position 2 always sees the correct `ich liebe`, and at inference it sees whatever the model produced. Lesson 4.5 showed GPT-2 assigning just 0.0836 to a correct token it would never have chosen, being scored on a prefix it disagreed with." }] },

    { t: "h2", n: "02", text: "Masked self-attention", id: "masked" },

    {"kind": "trace", "title": "Exactly zero above the diagonal, and row 0 is forced to 1", "caption": "**The largest weight on a later word is 0**, as required: 4.5's `-inf` fill in a 3×3 matrix. And `<bos>`'s weight of 1 is **forced rather than chosen**, as 6.4 showed: one visible position means a softmax of 1 whatever the score. The sublayer's job is narrow and worth naming: **it answers *“what have I written so far?”* and nothing else. It has no access to the English at all.**", "left": "query", "codeW": 130, "vars": ["-> <bos>", "-> ich", "-> liebe"], "steps": [{"code": "<bos>", "state": ["1", "0", "0"], "tone": "violet", "note": "forced"}, {"code": "ich", "state": ["0.497", "0.503", "0"], "changed": [0, 1], "tone": "good"}, {"code": "liebe", "state": ["0.294", "0.366", "0.340"], "changed": [0, 1, 2], "tone": "good"}, {"code": "sees the source?", "state": ["no", "no", "no"], "changed": [0, 1, 2], "tone": "accent"}], "t": "diagram", "id": "dg-6_6-02-1"},



    /* program:2 */ { t: "code", lang: "python", title: "The decoder looks at its own words (executed, with the functions and weights of lesson 6.5)", code: `y = np.array([TGT[t] for t in inputs]) + pe(3)
out, A = attention(y, y, w["self"], causal=True)
n1 = layernorm(y + out)
print(A); print("largest weight on a later word:", np.triu(A, 1).max())`,
      out: `[[1.    0.    0.   ]
 [0.497 0.503 0.   ]
 [0.294 0.366 0.34 ]]
largest weight on a later word: 0.0` } /* end program:2 */,

    { t: "p", text: "Exactly zero above the diagonal, as required, and `<bos>`'s weight of 1 is forced rather than chosen. This sublayer answers *\"what have I written so far?\"* and nothing else; it has no access to the English at all." },

    { t: "h2", n: "03", text: "Cross-attention", id: "cross" },

    {"kind": "trace", "title": "Queries from the target, keys and values from the source — and no triangle", "caption": "**The shape is (3, 3) but it is target-by-source, not target-by-target, so there is nothing to mask: a German word may read any English word, including ones later in the sentence.** Rows sum to 1 over the **source**. This is the sublayer that answers *“what does the English say?”*, and it is the only place the two languages meet.", "left": "target query", "codeW": 130, "vars": ["-> I", "-> love", "-> AI", "row sum"], "steps": [{"code": "<bos>", "state": ["0.318", "0.208", "0.474", "1"], "tone": "good"}, {"code": "ich", "state": ["0.019", "0.316", "0.665", "1"], "changed": [0, 1, 2], "tone": "good"}, {"code": "liebe", "state": ["0.331", "0.187", "0.482", "1"], "changed": [0, 1, 2], "tone": "good"}, {"code": "masked?", "state": ["no - target x source", "-", "-", "-"], "changed": [0], "tone": "violet"}], "t": "diagram", "id": "dg-6_6-03-2"},



    /* program:3 */ { t: "code", lang: "python", title: "Then at the English sentence (executed)", code: `out, C = attention(n1, memory, w["cross"])
n2 = layernorm(n1 + out)
print("         " + "  ".join(f"{s:>5s}" for s in source))
for t, row in zip(inputs, C): print(f"{t:6s}", "  ".join(f"{v:5.3f}" for v in row))
print("shape", C.shape, "= (target words, source words);  row sums", C.sum(1).round(6))`,
      out: `             I   love     AI
<bos>  0.318  0.208  0.474
ich    0.019  0.316  0.665
liebe  0.331  0.187  0.482
shape (3, 3) = (target words, source words);  row sums [1. 1. 1.]` } /* end program:3 */,

    { t: "callout", kind: "insight", title: "Rectangular, unmasked, and it is the alignment matrix",
      body: [{ t: "p", text: "Three structural facts. It is **target length by source length**, so it would be (5, 3) for a five-word German translation of a three-word English sentence — self-attention is always square, cross-attention is not. It is **unmasked**, because the whole source already exists. And each row sums to 1 over the *source* positions, meaning every output token distributes its full attention across the English words. That makes it an **alignment matrix**: read row `liebe` and you see which English words the model consulted to produce it. It is the single most useful debugging artefact an encoder-decoder model provides, and lesson 6.5 noted it is what you inspect when content goes missing." }] },

    { t: "h2", n: "04", text: "What an untrained alignment looks like", id: "untrained" },

    {"kind": "trace", "title": "The matching word gets 0.372, and an even spread would give 0.333", "caption": "This is what an untrained alignment looks like, measured. Each row should look at the English word it is about to translate: `<bos>` at *I*, `ich` at *love*, `liebe` at *AI*. **Those three weights average 0.372 here, and 0.331 over 1,000 random models, against 0.333 for looking everywhere equally.** So an untrained model can have strong preferences, such as 0.665 for one word, and **they have nothing to do with the right word**: the structure people point to in trained alignment plots has to be learned.", "left": "measurement", "codeW": 190, "vars": ["value"], "steps": [{"code": "looking everywhere equally", "state": ["0.333 on the matching word"], "tone": "accent"}, {"code": "this model", "state": ["0.372"], "changed": [0], "tone": "warn"}, {"code": "1,000 random models", "state": ["0.331 on average"], "changed": [0], "tone": "crit", "note": "no better than chance"}, {"code": "trained (lesson 6.7)", "state": ["1.00 and 0.45 for the first two words"], "changed": [0], "tone": "good"}], "t": "diagram", "id": "dg-6_6-04-3"},



    /* program:4 */ { t: "code", lang: "python", title: "Is the right word attended to? (executed)", code: `def decoder(w, memory, inputs):
    y = np.array([TGT[t] for t in inputs]) + pe(len(inputs))
    n1 = layernorm(y + attention(y, y, w["self"], causal=True)[0])
    out, C = attention(n1, memory, w["cross"]); n2 = layernorm(n1 + out)
    return softmax(layernorm(n2 + feed_forward(n2, w["ffn"])) @ w["out"]), C
aligned = np.array([np.trace(decoder(v, encode(v), inputs)[1]) / 3 for v in map(weights, range(1000))])
print(f"weight on the matching English word: {np.trace(C) / 3:.3f} here, {aligned.mean():.3f} on average over 1,000 random models; looking everywhere equally gives 0.333")`,
      out: `weight on the matching English word: 0.372 here, 0.331 on average over 1,000 random models; looking everywhere equally gives 0.333` } /* end program:4 */,

    { t: "callout", kind: "crit", title: "There is no alignment here at all",
      body: [{ t: "p", text: "A **trained** translation model often shows a clear pattern for a language pair this word-aligned: *ich* looks at *I*, *liebe* at *love*, *KI* at *AI*. Here every row prefers *AI*, whatever it is about to write: 0.474, 0.665 and 0.482. One of the three is right by accident. That is what you should expect from random weights, and it is worth seeing: **the alignment matrix is where training becomes visible.** If you were debugging a real model and every target word looked at the same source word, you would suspect that cross-attention was not learning." }] },

    { t: "h2", n: "05", text: "The loss", id: "loss" },

    {"kind": "trace", "title": "Two confident mistakes, and the loss is 3.86", "caption": "The per-position probabilities show where the loss comes from: **the right word gets 0.001, 0.013 and 0.946.** Position 2 scores well **by accident**, because this model happens to favour `KI`. The model is confident everywhere, at 0.968, 0.702 and 0.946, and wrong twice. **The mean cross-entropy is 3.86, and almost all of it comes from the two wrong answers.**", "left": "position", "codeW": 140, "vars": ["predicted", "target", "p(target)"], "steps": [{"code": "0", "state": ["KI (0.968)", "ich", "0.001"], "tone": "crit"}, {"code": "1", "state": ["ich (0.702)", "liebe", "0.013"], "changed": [0, 1, 2], "tone": "crit"}, {"code": "2", "state": ["KI (0.946)", "KI", "0.946"], "changed": [0, 1, 2], "tone": "warn", "note": "right by accident"}, {"code": "mean loss", "state": ["-", "-", "3.8635"], "changed": [2], "tone": "violet", "note": "guessing: 1.6094"}], "t": "diagram", "id": "dg-6_6-05-4"},



    /* program:5 */ { t: "code", lang: "python", title: "Predictions and loss (executed)", code: `p, _ = decoder(w, memory, inputs)
print("         " + " ".join(f"{v:>6s}" for v in vocab))
for t, row in zip(targets, p): print(f"-> {t:6s}" + " ".join(f"{v:6.3f}" for v in row))
right = [p[i, vocab.index(t)] for i, t in enumerate(targets)]
loss = -np.mean(np.log(right))
print("probability of the right word:", " ".join(f"{v:.3f}" for v in right))
print(f"loss {loss:.4f}   guessing equally among 5 words: ln(5) = {np.log(5):.4f}")
all_losses = np.array([-np.mean([np.log(decoder(v, encode(v), inputs)[0][i, vocab.index(t)]) for i, t in enumerate(targets)]) for v in map(weights, range(1000))])
print(f"over 1,000 random models: mean loss {all_losses.mean():.2f}, worse than guessing in {(all_losses > np.log(5)).mean():.0%}")`,
      out: `          <bos>  <eos>    ich  liebe     KI
-> ich    0.004  0.012  0.001  0.016  0.968
-> liebe  0.257  0.016  0.702  0.013  0.013
-> KI     0.003  0.026  0.002  0.023  0.946
probability of the right word: 0.001 0.013 0.946
loss 3.8635   guessing equally among 5 words: ln(5) = 1.6094
over 1,000 random models: mean loss 2.84, worse than guessing in 90%` } /* end program:5 */,

    { t: "math", tex: "\\mathcal{L} = -\\frac{1}{T}\\sum_{t=1}^{T} \\log p_\\theta\\!\\left(y_t \\mid y_{<t}, \\text{source}\\right)" },

    { t: "callout", kind: "crit", title: "More than twice the loss of guessing",
      body: [{ t: "p", text: "Uniform guessing over five words costs `ln(5) = 1.6094` nats. This model costs **3.8635**, so it is much worse than a model that knows nothing and admits it. Look at position 0 to see why: the correct token `ich` got about **0.001**, which costs about 7 nats for that position alone, while a uniform guess would have cost 1.6094. The model put 0.968 on `KI` instead. This run is not unlucky: over 1,000 random models the mean loss was 2.84, and 90% were worse than guessing. **Random weights are not a neutral starting point**: they produce confident, arbitrary predictions, and `−log p` grows without limit as `p` approaches zero. That asymmetry is what makes cross-entropy a good training signal: being confidently wrong is punished far more than being unsure." }] },

    { t: "p", text: "Large models avoid most of this by starting with small weights in the output layer, so that the first predictions are nearly uniform and the first loss is close to `ln(V)`. That gives you a cheap check: compute `ln(V)` for your vocabulary and compare it with the loss at step 0." },

    { t: "h2", n: "06", text: "What training would change", id: "training" },

    { t: "diagram", kind: "steps", title: "From this loss to a working model",
      items: [
        { title: "Backpropagate", text: "The gradient of the loss flows back through the LM head, the decoder blocks, cross-attention into the encoder memory, and the encoder blocks: every matrix in both stacks." },
        { title: "First, learn the marginals", text: "The quickest loss reduction is matching token frequencies, which alone gets below the uniform baseline of 1.6094." },
        { title: "Then, learn the alignment", text: "Cross-attention learns which English word each German word needs. This is where the model starts to translate rather than guess." },
        { title: "Then, learn the conditionals", text: "Word choice conditioned on both source and generated prefix — where the remaining loss lives." }
      ] },

    { t: "callout", kind: "insight", title: "One loss updates both stacks",
      body: [{ t: "p", text: "The encoder has no loss of its own. It is trained entirely by gradient flowing backwards through **cross-attention** — the decoder's queries meeting the encoder's keys and values is the only path connecting the two. So the encoder learns to produce representations that happen to be useful for the decoder's cross-attention, which is a purely indirect signal. That is worth appreciating: nothing ever tells the encoder what a good source representation is, only whether the decoder managed to translate from it." }] },

    { t: "callout", kind: "trap", title: "Comparing initial loss with the uniform baseline",

      body: [

        { t: "p", text: "Random initial weights produce confident, arbitrary predictions, so an untrained model's loss can exceed the uniform-guess baseline. That is expected, not a bug." },

        { t: "p", text: "Check initial loss against what your initialisation should give, and initialise the output layer small if near-uniform predictions are wanted." }

      ] },


    { t: "exercise", kind: "Challenge", title: "Compute and compare", difficulty: "core", minutes: 30,
      requirements: [
        "Run the script and confirm the mean loss is larger than ln(5).",
        "Compute ln(vocab_size) and work out how many times larger the model's loss is.",
        "Compute the per-position loss and identify which position contributes most.",
        "Plot the cross-attention matrix as a heatmap and confirm there is no diagonal.",
        "Hand-modify W_out to raise p(ich) at position 0 and recompute the loss."
      ],
      hint: "A logit is h · w. Multiplying w by 2 doubles the logit, so if the logit is negative, scaling makes the word less likely. To raise it, move w toward the decoder state h.",
      solution: {
        lang: "python", title: "compute_and_compare.py",
        code: `"""The module-6 translation toy: "I love AI" -> "ich liebe KI", d_model 4, one head, one block each side.
Embeddings are the lesson's. Its projection and FFN weights are not published, so this version
states its own: identity Q/K/V projections, FFN = ReLU(x + 0.5), output layer tied to the target embeddings."""
import numpy as np
np.set_printoptions(precision=3, suppress=True)
SRC = {"I": [1, 0, 1, 0], "love": [0, 1, 0, 1], "AI": [1, 1, -1, 0], "today": [0, 0, 1, 1]}
TGT_VOCAB = ["<bos>", "<eos>", "ich", "liebe", "KI"]
TGT = np.array([[0, 0, .5, .5], [-.5, -.5, 0, 0], [1, 0, .5, -.5], [0, 1, -.5, .5], [1, 1, 0, -1]], float)

def pe(n): return np.array([[np.sin(p), np.cos(p), np.sin(p / 100), np.cos(p / 100)] for p in range(n)])
def softmax(s): e = np.exp(s - s.max(-1, keepdims=True)); return e / e.sum(-1, keepdims=True)
def ln(x): return (x - x.mean(-1, keepdims=True)) / np.sqrt(x.var(-1, keepdims=True) + 1e-9)
def attn(q, k, v, causal=False):
    s = q @ k.T / 2.0
    if causal: s = s + np.triu(np.ones((len(q), len(k))), 1) * -1e9
    w = softmax(s); return w @ v, w
def ffn(x, on=True): return np.maximum(x + 0.5, 0) if on else x

def encode(words, causal=False, ffn_on=True):
    x = np.array([SRC[w] for w in words], float) + pe(len(words))
    a, w = attn(x, x, x, causal); n = ln(x + a)
    return ln(n + ffn(n, ffn_on)), w

def decode(tgt_ids, memory, W_out=TGT):
    y = TGT[tgt_ids] + pe(len(tgt_ids))
    a, _ = attn(y, y, y, causal=True); n1 = ln(y + a)
    c, cw = attn(n1, memory, memory); n2 = ln(n1 + c)
    h = ln(n2 + ffn(n2))
    return softmax(h @ W_out.T), cw, h

# ---- the exercise ----
mem, _ = encode(["I", "love", "AI"])
gold = ["ich", "liebe", "KI", "<eos>"]
inp = [TGT_VOCAB.index(w) for w in ["<bos>"] + gold[:-1]]       # teacher forcing: gold shifted right
tgt = [TGT_VOCAB.index(w) for w in gold]

# 1-3. Teacher-forced loss, the uniform baseline, and per-position loss.
probs, cw, h = decode(inp, mem)
per = -np.log(probs[np.arange(len(tgt)), tgt])
print(f"teacher-forced loss {per.mean():.4f} nats; uniform over 5 words ln(5) = {np.log(5):.4f}; "
      f"{'worse' if per.mean() > np.log(5) else 'better'} than uniform")
for w, l in zip(gold, per): print(f"  predicting {w:6} loss {l:.3f}")
print("highest-loss position:", gold[int(per.argmax())])

# 4. Cross-attention: target rows over source columns, rows sum to 1, no diagonal structure.
print("\\ncross-attention (rows: <bos> ich liebe KI; columns: I love AI):\\n", cw)

# 5. Raise p(ich) at position 0. Scaling its row only helps if its logit is already positive.
ich = TGT_VOCAB.index("ich")
print(f"\\nlogit(ich) at position 0 = h0 . w_ich = {h[0] @ TGT[ich]:+.3f}")
for name, row in (("scale the row by 2", 2.0 * TGT[ich]), ("add 0.5 x h0 to the row", TGT[ich] + 0.5 * h[0])):
    W2 = TGT.copy(); W2[ich] = row
    probs2, _, _ = decode(inp, mem, W_out=W2); per2 = -np.log(probs2[np.arange(len(tgt)), tgt])
    print(f"{name:24} p(ich) at position 0 {probs[0, ich]:.3f} -> {probs2[0, ich]:.3f}; loss {per.mean():.4f} -> {per2.mean():.4f}")
`,
        out: `teacher-forced loss 2.8685 nats; uniform over 5 words ln(5) = 1.6094; worse than uniform
  predicting ich    loss 4.137
  predicting liebe  loss 1.968
  predicting KI     loss 2.873
  predicting <eos>  loss 2.497
highest-loss position: ich

cross-attention (rows: <bos> ich liebe KI; columns: I love AI):
 [[0.365 0.539 0.096]
 [0.2   0.118 0.682]
 [0.38  0.325 0.295]
 [0.216 0.128 0.656]]

logit(ich) at position 0 = h0 . w_ich = -2.069
scale the row by 2       p(ich) at position 0 0.016 -> 0.002; loss 2.8685 -> 3.5736
add 0.5 x h0 to the row  p(ich) at position 0 0.016 -> 0.107; loss 2.8685 -> 2.4262`,
        notes: [
          { t: "p", text: "The solution uses its own simple weights (identity Q/K/V, FFN = ReLU(x + 0.5), output tied to the target embeddings), so its numbers differ from the lesson's. Every behaviour the exercise asks about is a property of the architecture and appears with any random weights." },
          { t: "p", text: "The untrained model is worse than uniform guessing, 2.87 nats against ln 5 = 1.61, as the lesson found with its own weights. The first position, predicting 'ich', costs the most (4.14). With only <bos> as input, nothing yet distinguishes the right first word, and random weights spread confidence arbitrarily." },
          { t: "p", text: "The cross-attention matrix has no diagonal structure: <bos> attends most to 'love', 'ich' to 'AI'. Before training, alignment between source and target is arbitrary. A clean diagonal only appears after training." },
          { t: "p", text: "Doubling the 'ich' output row lowered p(ich) from 0.016 to 0.002, because its logit at position 0 was negative (−2.07), and doubling made it more negative. Moving the row toward the decoder state (adding 0.5 × h₀) raised p(ich) to 0.107 and cut the loss to 2.43. That is a single gradient-descent step on that row, done by hand." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: an untrained baseline that looked worse than random",
      body: [
        { t: "p", text: "**Symptom.** A team saw an initial loss above the uniform-guess baseline and assumed the training code was broken." },
        { t: "p", text: "**Mechanism.** Random weights produce confident, arbitrary predictions, and cross-entropy punishes confident wrong predictions heavily, so the starting loss can exceed the uniform baseline." },
        { t: "p", text: "**Fix.** Initial-loss checks compare against what initialisation should give, and output layers are initialised small so starting predictions are near uniform." }
      ] }
  ],

  takeaways: [
    "Teacher forcing feeds the gold prefix shifted right, so all target positions are predicted in one parallel pass.",
    "Decoder self-attention is masked: every weight on a later word is exactly 0, and <bos>'s weight of 1 is structurally forced.",
    "Cross-attention is target-by-source, unmasked, with rows summing to 1 over the source — the alignment matrix.",
    "Before training, the weight on the matching source word averaged 0.331 over 1,000 random models, no better than the 0.333 of looking everywhere equally.",
    "A trained model would show a strong diagonal — the alignment matrix is where training becomes visible.",
    "The untrained loss is 3.86 against ln(5) = 1.61 for uniform guessing, and 90% of 1,000 random models were worse than guessing.",
    "Position 0 gave the correct token about 0.001, costing about 7 nats alone: cross-entropy punishes confident wrongness far more than uncertainty.",
    "Compare the loss at step 0 with ln(V): a well-initialised model starts close to it.",
    "The encoder has no loss of its own; it is trained only by gradient flowing back through cross-attention."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "The untrained toy model's loss is 3.86 on a 5-word vocabulary. Is that good?",
      options: ["Yes, well below chance", "No: worse than ln 5", "It is exactly chance", "No baseline exists"],
      answer: 1,
      why: "Uniform guessing would cost ln(5) = 1.61. Position 0 gave the correct token only about 0.001, which costs about 7 nats. Random weights are not neutral: they produce confident arbitrary predictions, and -log p grows without limit as p approaches zero. Always compute ln(vocab) as the baseline before judging a loss." },
    { stem: "What shape is the cross-attention matrix, and why?",
      options: ["Square, as in self-attention", "Target length × source length", "Source length × source length", "It has no fixed shape at all"],
      answer: 1,
      why: "Here (3, 3) only because both sentences are three words; a five-word translation of a three-word source would give (5, 3). Rows sum to 1 over the source positions, so each output token distributes its full attention across the input words — which is what makes it an alignment matrix and the best debugging artefact an encoder-decoder model offers." },
    { stem: "How can you tell this model's cross-attention has learned nothing?",
      options: ["Some of its weights are negative", "Its choices ignore the word pairs", "Its rows do not add up to 1", "Its upper triangle is masked out"],
      answer: 1,
      why: "A trained model on a word-aligned pair usually looks at I for ich, love for liebe and AI for KI. This one prefers AI in every row, whatever it is about to write, and over many random models the matching word gets no more weight than chance. If you saw this while debugging a real model you would suspect that cross-attention was not learning." },
    { stem: "How does the encoder get trained when the loss is computed on the decoder's output?",
      options: ["It has a separate reconstruction loss", "Gradients flow back via cross-attention", "It is pretrained separately and frozen", "Through the shared embedding table"],
      answer: 1,
      why: "The decoder's queries meeting the encoder's keys and values is the sole connection. So the encoder learns to produce representations that are useful for the decoder's cross-attention — an entirely indirect signal. Nothing ever tells the encoder what a good source representation is, only whether the decoder could translate from it." }
  ] },

  interview: { title: "Interview", sub: "Training an encoder-decoder", questions: [
    { level: "Core", q: "What is teacher forcing and what does it cost?",
      strong: "Feeding the gold prefix shifted right — it makes training parallel, and causes exposure bias.",
      answer: [{ t: "p", text: "During training you feed the decoder the correct target sequence shifted one position right, so position t sees the gold tokens up to t minus 1 and predicts token t. Combined with the causal mask that makes every position's prediction task well posed simultaneously, so the whole target is scored in one forward pass rather than one per token. I measured that gap directly — about 79 times faster for 128 tokens. The cost is exposure bias: at training the model always conditions on a correct prefix, and at inference it conditions on its own output, mistakes included. I showed this on GPT-2, where it assigned just 0.0836 to a gold token it would never have chosen and then continued being scored on a prefix it disagreed with. At inference nothing supplies that correction, so an early low-probability choice becomes the context for everything after and errors compound. The mitigations are scheduled sampling, which mixes the model's own predictions into training, sequence-level or RL fine-tuning that optimises the whole output rather than each token against a gold prefix, and better decoding." }] },
    { level: "Senior", q: "How do you tell whether a sequence-to-sequence model is learning?",
      strong: "Compare the loss against ln(vocab), and look for a diagonal in cross-attention.",
      answer: [{ t: "p", text: "Two checks, and the first is embarrassingly easy to skip. Compare the loss against the uniform baseline, ln of the vocabulary size. I traced a toy translation model with random weights whose loss was 3.86 on a five-word vocabulary, and ln 5 is 1.61, so it was much worse than a model that knows nothing and admits it. That was typical: of 1,000 random models, 90 percent were worse than guessing. A loss number on its own is uninterpretable; you need the baseline. It also tells you something about initialisation: random weights aren't neutral, they're confidently arbitrary, and cross-entropy punishes that much harder than uncertainty. The second check is the cross-attention matrix, which for an encoder-decoder model is target length by source length and is effectively an alignment map. In a model that's learning you see a diagonal developing — source word i attended to when generating target word i, for a word-aligned language pair. In the untrained toy model every row preferred the same source word, and over many random models the matching word got 0.331 of the weight on average, against 0.333 for looking everywhere equally. Watching that matrix across training is the clearest signal of whether the model is translating or just learning token frequencies — which, incidentally, is what the first few hundred steps always do first." }] },
    { level: "Senior", q: "Cross-attention is the only link between encoder and decoder. What follows from that?",
      strong: "The encoder is trained by an entirely indirect signal, and it is the obvious place to intervene.",
      answer: [{ t: "p", text: "Several things. First, on training: the encoder has no loss of its own. Gradient reaches it only by flowing backwards through cross-attention, so it learns to produce representations that happen to be useful for the decoder's queries. Nothing ever tells it what a good source representation is — only whether the decoder managed to translate from it. That's a surprisingly indirect signal for something that carries all the source information, and it's part of why encoder-decoder models can be slower to converge than decoder-only ones where every token has a direct next-token objective. Second, on inference efficiency: because the memory is fixed during generation, its key and value projections can be computed once and reused for every decoder step — the encoder-decoder analogue of a KV cache, and a meaningful saving. Third, on debugging and control, this is the intervention point. Cross-attention weights are a rectangular, inspectable alignment matrix, so you can see which source positions an output drew from, add coverage penalties for source positions nothing attends to, or constrain the alignment directly. A decoder-only model has no equivalent — the prompt and output are one sequence and there's no distinguished matrix telling you what came from where. That interpretability is an underrated argument for the architecture in domains where you need to audit the output against the input." }] }
  ] }
});
