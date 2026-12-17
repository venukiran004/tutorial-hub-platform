/* ============================================================================
   LESSON 6.7 — Inference, and the Complete Trace
   The inference loop is run for real and never terminates — it emits
   "liebe" forever and never reaches <eos> (§02) (n65.py).
   ========================================================================= */
EC.receiveLesson({
  id: "6.7",

  lede: "**Of 200 untrained models, only 85 ever produced `<eos>` within 20 words, and 45 ended by repeating one word.** Teacher forcing hides this: with the correct prefix supplied at every position, a model that cannot stop gets an ordinary-looking loss. This lesson trains the toy translator on one sentence, runs inference without a teacher, shows why every decoding loop needs a hard cap, and closes the module with the complete pipeline.",

  objectives: [
    "Run the decoder without teacher forcing and see it feed back its own output",
    "Explain why `<eos>` is not guaranteed and a token cap is mandatory",
    "Contrast teacher-forced and free-running behaviour",
    "Account for the encoder running once against N decoder passes",
    "Recite the complete pipeline from text to loss"
  ],

  prerequisites: ["6.6"],

  blocks: [

    { t: "h2", n: "01", text: "Inference has no teacher", id: "noteacher" },

    {"kind": "trace", "title": "Four steps, each one re-running the decoder over what it has built", "caption": "**Each step re-runs the decoder over the sequence so far, takes the distribution at the last position, picks a token and appends it**, and the loop ends when it picks `<eos>`, which is why lesson 6.5 put that token in the vocabulary. **The encoder does not run again: `memory` was computed once and is reused at every step.** This is the loop of the trained model below; section 02 shows what untrained models do with the same loop.", "left": "step", "codeW": 190, "vars": ["fed", "picked"], "steps": [{"code": "1", "state": ["[<bos>]", "ich"], "tone": "good"}, {"code": "2", "state": ["[<bos>, ich]", "liebe"], "changed": [0, 1], "tone": "good"}, {"code": "3", "state": ["[<bos>, ich, liebe]", "KI"], "changed": [0, 1], "tone": "good"}, {"code": "4", "state": ["[<bos>, ich, liebe, KI]", "<eos> -> STOP"], "changed": [0, 1], "tone": "violet"}], "t": "diagram", "id": "dg-6_7-01-0"},



    /* program:1 */ { t: "code", lang: "python", title: "The model of lessons 6.5 and 6.6 as a PyTorch module, trained on one sentence (executed)", code: `class Attention(nn.Module):
    def __init__(self, d):
        super().__init__()
        self.q, self.k, self.v, self.o = (nn.Linear(d, d, bias=False) for _ in range(4))
    def forward(self, x, context, causal=False):
        s = self.q(x) @ self.k(context).transpose(-2, -1) / math.sqrt(x.size(-1))
        if causal: s = s.masked_fill(torch.ones_like(s).triu(1).bool(), -torch.inf)
        a = s.softmax(-1)
        return self.o(a @ self.v(context)), a
class Translator(nn.Module):
    def __init__(self, n_source, n_target, d=16):
        super().__init__()
        self.src, self.tgt = nn.Embedding(n_source, d), nn.Embedding(n_target, d)
        self.enc, self.own, self.cross = Attention(d), Attention(d), Attention(d)
        self.ffn1, self.ffn2 = (nn.Sequential(nn.Linear(d, 4 * d), nn.ReLU(), nn.Linear(4 * d, d)) for _ in range(2))
        self.norms = nn.ModuleList(nn.LayerNorm(d) for _ in range(5)); self.out = nn.Linear(d, n_target)
        p, i = torch.arange(20.)[:, None], torch.arange(0, d, 2)
        self.register_buffer("pe", torch.stack([torch.sin(p / 10000 ** (i / d)), torch.cos(p / 10000 ** (i / d))], -1).flatten(1))
    def encode(self, s):
        x = self.src(s) + self.pe[:s.size(1)]
        x = self.norms[0](x + self.enc(x, x)[0]); return self.norms[1](x + self.ffn1(x))
    def decode(self, t, memory):
        y = self.tgt(t) + self.pe[:t.size(1)]
        y = self.norms[2](y + self.own(y, y, causal=True)[0])
        c, a = self.cross(y, memory); y = self.norms[3](y + c)
        return self.out(self.norms[4](y + self.ffn2(y))), a
pairs = [("I love AI", "ich liebe KI"), ("I love tea", "ich liebe Tee"), ("you love AI", "du liebst KI"), ("you love tea", "du liebst Tee"),
         ("I drink tea", "ich trinke Tee"), ("you drink tea", "du trinkst Tee"), ("you drink coffee", "du trinkst Kaffee"), ("I drink coffee", "ich trinke Kaffee")]
S = sorted({w for s, _ in pairs for w in s.split()}); T = ["<bos>", "<eos>"] + sorted({w for _, t in pairs for w in t.split()})
src = torch.tensor([[S.index(w) for w in s.split()] for s, _ in pairs])
tgt = torch.tensor([[0] + [T.index(w) for w in t.split()] + [1] for _, t in pairs])
def translate(model, s, cap=6):
    memory = model.encode(s[None]); out = [0]                         # the encoder runs once
    while len(out) <= cap and out[-1] != 1: out.append(model.decode(torch.tensor([out]), memory)[0][0, -1].argmax().item())
    return " ".join(T[i] for i in out[1:])
torch.manual_seed(1)
model = Translator(len(S), len(T))
print("untrained:", translate(model, src[0]))
opt = torch.optim.Adam(model.parameters(), lr=3e-3)
for step in range(301):
    loss = F.cross_entropy(model.decode(tgt[:, :-1], model.encode(src))[0].flatten(0, 1), tgt[:, 1:].flatten())
    if step in (0, 100, 300): print(f"step {step:3d}  loss {loss.item():.4f}   {translate(model, src[0])}")
    opt.zero_grad(); loss.backward(); opt.step()`,
      out: `untrained: liebst Tee liebst KI ich trinkst
step   0  loss 2.3170   liebst Tee liebst KI ich trinkst
step 100  loss 0.0374   ich liebe KI <eos>
step 300  loss 0.0053   ich liebe KI <eos>` } /* end program:1 */,

    { t: "p", text: "The untrained model writes *liebst Tee liebst KI ich trinkst*. After 100 training steps on one sentence it writes *ich liebe KI* and stops, with the loss down from 2.3170 to 0.0374. Training on a single sentence is memorising, not translating, but it shows that the whole path works: encoder, memory, cross-attention, decoder, loss and the decoding loop. Each step of that loop re-runs the decoder over the sequence built so far; the encoder does not run again." },

    { t: "h2", n: "02", text: "What untrained models do", id: "actual" },

    {"kind": "trace", "title": "Fewer than half of the untrained models ever stop", "caption": "The same loop, with 200 different random starting points and a cap of 20 words. **85 produced `<eos>` at some point, by accident. 115 ran into the cap, and 45 of those were repeating one word at the end.** A loop feeds itself: a word that the model prefers goes into its input, and it then often prefers the same word again. **A model that never picks `<eos>` has no stopping condition, so the loop runs to whatever length limit you set.**", "left": "of 200 untrained models", "codeW": 190, "vars": ["models", "what happened"], "steps": [{"code": "produced <eos>", "state": ["85", "stopped, by accident"], "tone": "warn"}, {"code": "reached the cap", "state": ["115", "never chose <eos>"], "changed": [0, 1], "tone": "crit"}, {"code": "... repeating one word", "state": ["45", "the last five words are the same"], "changed": [0, 1], "tone": "crit", "note": "part of the 115"}, {"code": "trained on one sentence", "state": ["ich liebe KI <eos>", "stops after four tokens"], "changed": [0, 1], "tone": "good"}], "t": "diagram", "id": "dg-6_7-02-1"},



    /* program:2 */ { t: "code", lang: "python", title: "How often does an untrained model stop? (executed)", code: `stopped, stuck = 0, 0
for seed in range(200):
    torch.manual_seed(seed); out = translate(Translator(len(S), len(T)), src[0], cap=20).split()
    stopped += out[-1] == "<eos>"; stuck += len(set(out[-5:])) == 1 and out[-1] != "<eos>"
print(f"200 untrained models, at most 20 words each: {stopped} produced <eos>, {stuck} ended by repeating one word")
print("one of them:", " ".join(out[:8]), "...")`,
      out: `200 untrained models, at most 20 words each: 85 produced <eos>, 45 ended by repeating one word
one of them: <bos> <bos> ich Kaffee ich Kaffee <bos> <bos> ...` } /* end program:2 */,

    { t: "callout", kind: "crit", title: "A teacher-forced loss cannot show this",
      body: [{ t: "p", text: "Teacher forcing gives every position the correct prefix and scores one next word. The model is never asked to continue its own output, so the loss says nothing about what happens when it has to. A model can look mediocre by its loss and still repeat one word for ever when it runs freely. That gap is exposure bias, and it is a specific warning about evaluation: **a validation loss computed with teacher forcing cannot detect this failure**, because the correct prefix keeps putting the model back onto a sensible sequence. If you only ever look at loss, you will not know that your model degenerates until you sample from it." }] },

    { t: "callout", kind: "trap", title: "`<eos>` is not guaranteed — always cap the loop",
      body: [{ t: "p", text: "Nothing in the architecture forces a model to terminate. `<eos>` is an ordinary vocabulary token that is emitted only if the decoding rule selects it, and a model that has not learned when to stop may never select it. Every real decoding implementation therefore takes a `max_new_tokens` argument, and it is not a convenience: it is the only thing preventing an unbounded loop. Repetition loops occur in trained models too, which lesson 3.4 explained: repeated words scored the *best* perplexity of all the texts, so always choosing the most likely word drifts toward exactly this behaviour." }] },

    { t: "h2", n: "03", text: "Where the cost goes", id: "cost" },

    {"kind": "trace", "title": "One encoder pass and four decoder passes", "caption": "**The encoder runs once, while the decoder runs once per generated token: four passes for `ich liebe KI <eos>`.** That asymmetry governs the cost of every encoder-decoder system: **source length is paid once and target length is paid per token.** It is also exactly where 5.2's KV cache applies: **each decoder pass reads a prefix that has grown by one token, so caching the K and V of what is already written is the obvious saving.**", "left": "component", "codeW": 170, "vars": ["passes", "why"], "steps": [{"code": "encoder", "state": ["1", "memory is reused"], "tone": "good"}, {"code": "decoder", "state": ["4", "one per generated token"], "changed": [0, 1], "tone": "warn"}, {"code": "so", "state": ["source paid once, target per token", "and 5.2's cache applies here"], "changed": [0, 1], "tone": "violet"}], "t": "diagram", "id": "dg-6_7-03-2"},



    /* program:3 */ { t: "code", lang: "python", title: "Where the trained decoder looks, and how often each half runs (executed)", code: `calls = {"encoder": 0, "decoder": 0}
model.norms[1].register_forward_hook(lambda *a: calls.__setitem__("encoder", calls["encoder"] + 1))
model.norms[4].register_forward_hook(lambda *a: calls.__setitem__("decoder", calls["decoder"] + 1))
print(translate(model, src[0]), "  passes:", calls)
_, a = model.decode(tgt[:1, :-1], model.encode(src[:1]))
print("writing      " + "  ".join(f"{w:>5s}" for w in pairs[0][0].split()))
for i, w in enumerate(tgt[0, 1:].tolist()): print(f"{T[w]:10s}  " + "  ".join(f"{v:5.2f}" for v in a[0, i].tolist()))`,
      out: `ich liebe KI <eos>   passes: {'encoder': 1, 'decoder': 4}
writing          I   love     AI
ich          1.00   0.00   0.00
liebe        0.38   0.45   0.17
KI           0.00   0.92   0.08
<eos>        0.16   0.22   0.62` } /* end program:3 */,

    { t: "callout", kind: "insight", title: "The asymmetry that makes caching worth it",
      body: [{ t: "p", text: "One encoder pass, four decoder passes, and each decoder pass re-runs self-attention over the entire sequence generated so far. Two separate savings follow. The **encoder memory's** `K` and `V` projections are constant across all the steps, so they are computed once. And the **decoder's own** keys and values for earlier positions are unchanged by appending a token, because the causal mask means nothing after position `i` can affect it, which is why the KV cache gives the same answer rather than an approximation. Without a cache, generating `n` tokens means passing about `n²/2` tokens through the decoder; with it, `n`. The program also prints where the trained decoder looks: *ich* at *I* (1.00), *liebe* mostly at *love* (0.45), but *KI* at *love* (0.92) and not at *AI*. **With one memorised sentence the model does not need a correct alignment, so read attention maps as evidence and not as proof.**" }] },

    { t: "h2", n: "04", text: "The complete pipeline", id: "pipeline" },

    {"kind": "layers", "title": "Twelve steps, and the whole course so far fits in them", "caption": "Read it as the index it is. **Steps 1–2 are module 4's tokenisation and positional encoding, 3–6 are scaled dot-product attention, 7–8 are the residual, norm and FFN, 9–10 are the two masks, and 11–12 are the head and the loss.** Each line is one formula and one sentence, and every one of them has been computed by hand in this module. **The twelfth is the only one that is not part of the forward pass** — it is the number training pushes down.", "items": [{"label": "1-2: tokenise, embed, add PE", "sub": "words become vectors; stamp the order in", "tone": "accent", "side": "6.1"}, {"label": "3-6: Q K V, scores, softmax, mix", "sub": "every word rates every word, then absorbs context", "tone": "violet", "side": "6.2"}, {"label": "7-8: add and norm, then FFN", "sub": "keep the original and the scale; per-word processing", "tone": "good", "side": "6.3"}, {"label": "9-10: causal mask, cross-attention", "sub": "no peeking; the German asks the English", "tone": "crit", "side": "6.6"}, {"label": "11-12: logits, softmax, cross-entropy", "sub": "hidden vector to words; the number training reduces", "tone": "teal", "side": "6.6"}], "t": "diagram", "id": "dg-6_7-04-3"},



    { t: "table",
      head: ["#", "Step", "Formula", "In words"],
      rows: [
        ["1", "Tokenise and embed", "table lookup", "Words become vectors"],
        ["2", "Positional encoding", "x + PE(pos)", "Stamp the word order in"],
        ["3", "Q, K, V", "xW_Q, xW_K, xW_V", "Question, label and content roles"],
        ["4", "Scores", "QKᵀ/√d", "Every word rates every word"],
        ["5", "Softmax", "rows to probabilities", "Ratings become an attention budget"],
        ["6", "Mix", "A·V", "Each word absorbs relevant context"],
        ["7", "Add and norm", "LN(x + sub(x))", "Keep the original, keep the scale sane"],
        ["8", "FFN", "ReLU(xW₁)W₂", "Per-word processing, no mixing"],
        ["9", "Causal mask (decoder)", "future to −∞", "Cannot peek at unwritten words"],
        ["10", "Cross-attention", "Q from decoder, K,V from encoder", "The German asks the English"],
        ["11", "Logits and softmax", "HW_out", "Hidden vector to word probabilities"],
        ["12", "Cross-entropy", "−ln p(target)", "The number training pushes down"]
      ] },

    { t: "h2", n: "05", text: "What this module established", id: "established" },

    { t: "diagram", kind: "compare", title: "What the traces compute, and what they show",
      columns: [
        { title: "What you traced", tone: "good", items: [
          "A decoder-only model, word by word (6.1 to 6.3)",
          "The same sentence with other weights (6.4)",
          "An encoder and its memory (6.5)",
          "A decoder with cross-attention and its loss (6.6)",
          "Training on one sentence, then running freely (6.7)"
        ] },
        { title: "What the numbers showed", tone: "violet", items: [
          "Logits come in exactly opposite pairs (6.3)",
          "The same holds for other weights (6.4)",
          "Untrained loss is worse than guessing (6.6)",
          "Untrained cross-attention ignores the word pairs (6.6)",
          "Fewer than half of untrained models stop (6.7)"
        ] }
      ] },

    { t: "callout", kind: "insight", title: "Everything in the right column came from the numbers",
      body: [{ t: "p", text: "You could read a correct description of every step and miss all five. The opposite pairs are a provable consequence of LayerNorm and the toy vocabulary, and you notice them only by looking at the logits. The loss being worse than guessing requires computing `ln(5)` and comparing. The missing alignment requires asking which source word each row *should* look at. And the models that never stop only show themselves when you run inference. That is the argument for this module: working through the numbers teaches things that reading does not." }] },

    { t: "callout", kind: "tradeoff", title: "Encoder-decoder against decoder-only, once more",
      body: [{ t: "p", text: "A decoder-only model drops the encoder and cross-attention entirely, concatenates source and target into one stream, and lets masked self-attention do both jobs. It is simpler, it scales, and lesson 5.1 covered why it won the general case. Encoder-decoder still wins where the input and output are genuinely *different* sequences or modalities — translation, speech-to-text, any clean source-to-target transformation — because the source gets a full bidirectional read before output begins, the encoder runs once, and cross-attention gives you an inspectable alignment matrix that a decoder-only model simply does not have." }] },

    { t: "exercise", kind: "Challenge", title: "Run the loop yourself", difficulty: "core", minutes: 30,
      requirements: [
        "Run the inference loop of an untrained model with a cap of 20 tokens and record whether it ever emits <eos>.",
        "Compare the teacher-forced loss against free-running output quality, and state why the loss did not predict the failure.",
        "Add a repetition penalty to the decoding step and see whether the loop breaks.",
        "Count encoder and decoder passes for a 50-token output and compute the saving from caching the memory projections.",
        "Write out all twelve pipeline steps from memory, then check them against the table."
      ],
      hint: "Feed the decoder its own argmax at each step, stop at <eos> or the cap, and exclude <bos> from the choices. Apply the repetition penalty by dividing the probability of any token already generated.",
      solution: {
        lang: "python", title: "run_the_loop.py",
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
mem, _ = encode(["I", "love", "AI"])       # the encoder runs once

def run(cap=20, penalty=1.0):
    out = [TGT_VOCAB.index("<bos>")]
    for _ in range(cap):
        p, _, _ = decode(out, mem)
        logits = np.log(p[-1])
        for t in set(out[1:]): logits[t] -= np.log(penalty)          # divide repeated tokens' probability by \`penalty\`
        logits[TGT_VOCAB.index("<bos>")] = -np.inf                     # <bos> is never an output
        nxt = int(np.argmax(logits)); out.append(nxt)
        if TGT_VOCAB[nxt] == "<eos>": break
    return [TGT_VOCAB[i] for i in out[1:]]

# 1. Free running with a 20-token cap.
seq = run(); print(f"greedy, cap 20: {' '.join(seq)}  ({len(seq)} tokens, <eos> reached: {'<eos>' in seq})")

# 2. Teacher-forced loss against free-running quality.
inp = [TGT_VOCAB.index(w) for w in ["<bos>", "ich", "liebe", "KI"]]; tgt = [TGT_VOCAB.index(w) for w in ["ich", "liebe", "KI", "<eos>"]]
p, _, _ = decode(inp, mem); loss = -np.log(p[np.arange(4), tgt]).mean()
print(f"teacher-forced loss {loss:.3f} nats, computed with the gold prefix the free-running loop never sees")

# 3. A repetition penalty.
for pen in (1.5, 3.0, 10.0):
    s = run(penalty=pen); print(f"repetition penalty {pen:4}: {' '.join(s)}")

# 4. Encoder and decoder passes for a 50-token output, and the saving from caching memory projections.
steps, layers = 50, 6
print(f"\\n50 tokens: encoder passes 1, decoder passes {steps}; memory K/V projections "
      f"{steps * layers} uncached vs {layers} cached ({1 - layers / (steps * layers):.0%} saved)")
`,
        out: `greedy, cap 20: liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe  (20 tokens, <eos> reached: False)
teacher-forced loss 2.869 nats, computed with the gold prefix the free-running loop never sees
repetition penalty  1.5: liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe
repetition penalty  3.0: liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe liebe
repetition penalty 10.0: liebe <eos>

50 tokens: encoder passes 1, decoder passes 50; memory K/V projections 300 uncached vs 6 cached (98% saved)`,
        notes: [
          { t: "p", text: "The solution uses its own simple weights (identity Q/K/V, FFN = ReLU(x + 0.5), output tied to the target embeddings), so its numbers differ from the lesson's. Every behaviour the exercise asks about is a property of the architecture." },
          { t: "p", text: "Free-running, this untrained model repeated 'liebe' for all 20 tokens and never produced <eos>, as 45 of the lesson's 200 models did in their own way. The teacher-forced loss of 2.87 gave no hint of it, because teacher forcing always supplies the correct prefix. It never shows the model what happens after its own first mistake." },
          { t: "p", text: "Repetition penalties of 1.5 and 3 did not break the loop; 'liebe' was still the most likely token after the penalty. At 10 the model produced 'liebe <eos>': it stopped, but it did not translate. A decoding trick can end a loop, but it cannot supply knowledge the weights do not have." },
          { t: "p", text: "A 50-token output runs the encoder once and the decoder 50 times. Caching the memory's key and value projections cuts 300 projections to 6, a 98% saving on that part of the work." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a generation loop that never ended",
      body: [
        { t: "p", text: "**Symptom.** A text-generation endpoint occasionally hung until its request timed out." },
        { t: "p", text: "**Mechanism.** The loop ran until the model produced an end-of-sequence token. Sometimes it never did, repeating a phrase indefinitely." },
        { t: "p", text: "**Fix.** Generation has a maximum length and a repetition check, and requests report whether they ended naturally or at the cap." }
      ] }
  ],

  takeaways: [
    "At inference the decoder feeds its own output back and re-runs; the encoder does not run again.",
    "Of 200 untrained models, 85 produced <eos> within 20 words and 45 ended by repeating one word.",
    "Teacher forcing conceals this: the loss only scores single next words after a correct prefix.",
    "A validation loss computed with teacher forcing cannot detect repetition collapse, because the gold prefix keeps dragging the model back.",
    "<eos> is an ordinary token emitted only if the model ranks it first, so max_new_tokens is mandatory rather than a convenience.",
    "The four tokens of 'ich liebe KI <eos>' cost 1 encoder pass and 4 decoder passes.",
    "The encoder memory's K and V are constant across steps, and the decoder's earlier K and V are unchanged by appending a token, so both can be cached.",
    "Trained on one sentence, the model writes it correctly and still looks at the wrong English word for KI: attention maps are evidence, not proof.",
    "Compute the baseline, look at the attention and run the model freely: each shows a failure that the other two miss."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why does a teacher-forced loss fail to reveal that a model never stops?",
      options: ["The loss was computed incorrectly", "Teacher forcing never scores own output", "The vocabulary was too small", "The loss only covers the last position"],
      answer: 1,
      why: "With the correct prefix supplied at every position, the model is only ever scored on one next word. Running freely it has to continue its own output, and that is where it repeats itself or never chooses <eos>. The loss cannot show this: you must generate text to find it." },
    { stem: "Why must a decoding loop have a max_new_tokens cap?",
      options: ["To limit memory use", "<eos> may never rank first", "To prevent gradient explosion", "The positional table runs out"],
      answer: 1,
      why: "Nothing in the architecture forces termination: 115 of the lesson's 200 untrained models ran into the cap. It is not only an untrained-model problem. Lesson 3.4 measured repeated words scoring the best perplexity of all its texts, so decoding that always picks the most likely word drifts toward exactly this behaviour." },
    { stem: "Generating 6 tokens required how many encoder passes?",
      options: ["Six, one per token", "One, then reused", "Two, one per direction", "Seven, including <eos>"],
      answer: 1,
      why: "The encoder memory does not change during generation, so its K and V projections are computed once. Caching the decoder's own earlier keys and values, which the causal mask keeps unchanged, saves the rest of the repeated work." },
    { stem: "Which check shows that an untrained model is worse than one that knows nothing?",
      options: ["Checking that every attention row sums to 1", "Comparing its loss with ln(vocabulary size)", "Counting how many encoder passes it needs", "Checking that the causal mask hides the future"],
      answer: 1,
      why: "Guessing uniformly costs ln(V), here ln(5) = 1.61, and the untrained model of lesson 6.6 scored 3.86. The other checks are useful, but they pass for a trained and an untrained model alike: the rows always sum to 1 and the mask always works." }
  ] },

  interview: { title: "Interview", sub: "Inference and evaluation", questions: [
    { level: "Core", q: "How does inference differ from training in a sequence-to-sequence model?",
      strong: "No teacher — the decoder feeds back its own output, one token per pass, until <eos> or a cap.",
      answer: [{ t: "p", text: "At training you have the gold target, so you shift it right, feed it in, and the causal mask lets every position be scored in one parallel forward pass. At inference there is no gold target. You start from <bos>, run the decoder, take the distribution at the last position, pick a token, append it, and run again — one full decoder pass per generated token, stopping when the model emits <eos> or you hit a cap. The encoder runs once either way, since the source doesn't change. Two practical points follow. The cost asymmetry is large — I measured roughly 79x between one teacher-forced pass and token-by-token generation of the same length — which is what makes KV caching essential rather than optional. And <eos> is not guaranteed. It's an ordinary vocabulary token emitted only if the model ranks it first, so a model that hasn't learned to stop simply won't. I ran 200 untrained toy models with a cap of 20 words: only 85 ever emitted it, and 45 ended by repeating one word. That's why max_new_tokens exists, and it's a correctness requirement, not a convenience." }] },
    { level: "Senior", q: "Your model's validation loss looks fine but its outputs are bad. How is that possible?",
      strong: "Teacher-forced loss never scores the model on sequences it would actually produce.",
      answer: [{ t: "p", text: "Because validation loss is almost always computed with teacher forcing, which means at every position the model is given the correct prefix and scored on one next token. It is never evaluated on a sequence it actually generated. So a model that produces plausible next tokens given good context can still collapse the moment it has to condition on its own output. I have a clean demonstration: of 200 untrained toy translators, 115 never produced an end token within 20 words and 45 of them ended up repeating one word. A teacher-forced loss cannot see that at all, because the correct prefix keeps putting the model back onto a sensible sequence. This is exposure bias in its most extreme form. The fix is to evaluate the way you deploy: generate free-running outputs on a validation set and score those, with task metrics rather than token-level loss. Add cheap degeneracy checks — repeated n-gram rate, output length distribution, fraction of generations that terminate without hitting the cap. And sample and read outputs regularly, because some failures are obvious to a human in seconds and invisible to every automatic metric you have." }] },
    { level: "Senior", q: "What did you get from hand-computing three full transformer traces?",
      strong: "A check that the explanation is right, and findings that the prose does not contain.",
      answer: [{ t: "p", text: "Two kinds of value. First, verification: a table of numbers in an article may contain a slip, and you can only tell by recomputing it. Second, and more interesting, the numbers show things the prose never states. In a toy decoder the logits came out in exactly opposite pairs, which I derived from LayerNorm forcing the hidden state to sum to zero combined with a vocabulary whose embeddings pair to all-ones, and then confirmed on completely different weights, which is how you distinguish a derived property from a coincidence. In a toy translator the untrained loss was 3.86 against 1.61 for uniform guessing, which you only see by computing ln of the vocabulary size. Its cross-attention preferred the same source word for every target word. And when I ran 200 untrained models freely, only 85 ever produced an end token. None of those follows from reading the formulas, and each became a check I now use on real models: compare the first loss with ln V, look at the alignment, and generate text as well as measuring loss." }] }
  ] }
});
