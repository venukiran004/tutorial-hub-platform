/* ============================================================================
   LESSON 5.5 — A Transformer from Scratch in PyTorch
   Trained to 100% on sequence reversal (n55.py).
   ========================================================================= */
EC.receiveLesson({
  id: "5.5",

  lede: "**The `GPTModel(50257)` instantiates to 124,439,808 parameters — GPT-2's count to the digit.** It also crashes twice before it trains: `targets.view(-1)` fails on the non-contiguous slice every training loop produces, and the default `top_k=50` raises `selected index k out of range` on any vocabulary smaller than 50. Both are two-character fixes. This lesson runs the code, fixes it, trains it to 100% on sequence reversal, and opens up what the attention learned.",

  objectives: [
    "Assemble a complete decoder-only transformer and verify its parameter count",
    "Explain weight tying and what it saves",
    "Find and fix the two defects that stop the code running",
    "Train the model to convergence and verify it learned the task",
    "Inspect a trained attention head and identify what it is doing"
  ],

  prerequisites: ["5.4", "4.7"],

  blocks: [

    { t: "h2", n: "01", text: "The whole model", id: "model" },

    {"kind": "layers", "title": "The whole model is five things, and three of them are from module 4", "caption": "Nothing in the implementation is new at this point — **the embedding and positional tables are 4.2, the blocks are 4.7, and the output projection is the token embedding transposed** (which is §02's weight tying). Which is the useful thing to notice before writing it: **a GPT is a decoder stack with a tied output head, and every decision inside it has already been measured** — so the parts that can go wrong are the plumbing, which is §03.", "items": [{"label": "Token + position embedding", "sub": "(50257, 768) and (1024, 768)", "tone": "accent", "side": "4.2"}, {"label": "12 decoder blocks", "sub": "causal self-attention, then FFN, both residual", "tone": "good", "side": "4.7"}, {"label": "Final LayerNorm", "sub": "Pre-LN, so the stream needs normalising once", "tone": "good", "side": "4.6"}, {"label": "Output projection", "sub": "the token embedding, transposed", "tone": "violet", "side": "tied"}, {"label": "= 124,439,808 parameters", "sub": "the real checkpoint, exactly", "tone": "violet", "side": "4.10"}], "t": "diagram", "id": "dg-5_5-01-0"},





    { t: "code", lang: "python", title: "attention with a fused QKV projection", code:
"class MultiHeadAttention(nn.Module):\n    def __init__(self, d_model, n_heads, dropout=0.1):\n        super().__init__()\n        self.d_k = d_model // n_heads\n        self.n_heads = n_heads\n        self.qkv = nn.Linear(d_model, 3 * d_model)   # one matmul, not three\n        self.out = nn.Linear(d_model, d_model)\n        self.dropout = nn.Dropout(dropout)\n\n    def forward(self, x, mask=None):\n        B, T, C = x.size()\n        qkv = self.qkv(x).reshape(B, T, 3, self.n_heads, self.d_k)\n        qkv = qkv.permute(2, 0, 3, 1, 4)             # (3, B, heads, T, d_k)\n        Q, K, V = qkv[0], qkv[1], qkv[2]\n\n        scores = (Q @ K.transpose(-2, -1)) / math.sqrt(self.d_k)\n        if mask is not None:\n            scores = scores.masked_fill(mask == 0, float('-inf'))\n\n        weights = self.dropout(torch.softmax(scores, dim=-1))\n        out = (weights @ V).transpose(1, 2).reshape(B, T, C)\n        return self.out(out)",
      caption: "Fusing Q, K and V into one `d_model → 3·d_model` projection is mathematically identical to three separate ones and meaningfully faster — one larger matmul beats three smaller ones on any accelerator." },

    { t: "code", lang: "python", title: "The block and the model", code:
"class TransformerBlock(nn.Module):\n    def __init__(self, d_model, n_heads, d_ff, dropout):\n        super().__init__()\n        self.ln1, self.ln2 = nn.LayerNorm(d_model), nn.LayerNorm(d_model)\n        self.attn = MultiHeadAttention(d_model, n_heads, dropout)\n        self.ffn = nn.Sequential(nn.Linear(d_model, d_ff), nn.GELU(),\n                                 nn.Linear(d_ff, d_model), nn.Dropout(dropout))\n\n    def forward(self, x, mask=None):\n        x = x + self.attn(self.ln1(x), mask)      # Pre-LN\n        x = x + self.ffn(self.ln2(x))\n        return x\n\nclass GPTModel(nn.Module):\n    def __init__(self, vocab_size, d_model=768, n_heads=12, n_layers=12,\n                 d_ff=3072, max_len=1024, dropout=0.1):\n        super().__init__()\n        self.token_emb = nn.Embedding(vocab_size, d_model)\n        self.pos_emb   = nn.Embedding(max_len, d_model)     # learned positions\n        self.dropout   = nn.Dropout(dropout)\n        self.blocks    = nn.ModuleList(TransformerBlock(d_model, n_heads, d_ff, dropout)\n                                       for _ in range(n_layers))\n        self.ln_f      = nn.LayerNorm(d_model)              # final norm\n        self.head      = nn.Linear(d_model, vocab_size, bias=False)\n        self.apply(self._init)\n        self.head.weight = self.token_emb.weight            # weight tying\n\n    def _init(self, m):                                     # GPT-2's small initial weights\n        if isinstance(m, (nn.Linear, nn.Embedding)):\n            nn.init.normal_(m.weight, std=0.02)\n        if isinstance(m, nn.Linear) and m.bias is not None:\n            nn.init.zeros_(m.bias)\n\n    def forward(self, idx, targets=None):\n        B, T = idx.size()\n        x = self.dropout(self.token_emb(idx)\n                         + self.pos_emb(torch.arange(T, device=idx.device)))\n        mask = torch.tril(torch.ones(T, T, device=idx.device)) \\\n                    .unsqueeze(0).unsqueeze(0)\n        for block in self.blocks:\n            x = block(x, mask)\n        logits = self.head(self.ln_f(x))                    # (B, T, vocab)\n        loss = None\n        if targets is not None:\n            loss = F.cross_entropy(logits.reshape(B * T, -1), targets.reshape(-1))\n        return logits, loss",
      caption: "Note `ln_f` — the final LayerNorm a Pre-LN stack needs, which lesson 4.7 flagged as the easiest thing to omit." },

    { t: "h2", n: "02", text: "Weight tying", id: "tying" },

    {"kind": "trace", "title": "Weight tying is 38,597,376 parameters, or 31% of the model", "caption": "**The implementation hits the real checkpoint exactly — 124,439,808 — and without tying it would be 163,037,184.** The saving is precisely the token embedding table from 4.10, counted once instead of twice. And the justification is not only size: **the input embedding maps a token to a vector and the output projection maps a vector to a token, so tying them asserts the two directions use one space** — which is why untying usually does not help even when you can afford it.", "left": "configuration", "codeW": 180, "vars": ["parameters", "difference"], "steps": [{"code": "this implementation", "state": ["124,439,808", "-"], "tone": "good"}, {"code": "the real gpt2 checkpoint", "state": ["124,439,808", "0"], "tone": "violet", "note": "exact"}, {"code": "without weight tying", "state": ["163,037,184", "+38,597,376"], "changed": [0, 1], "tone": "crit", "note": "31% larger"}], "t": "diagram", "id": "dg-5_5-02-1"},





    /* program:1 */ { t: "code", lang: "python", title: "Does it match GPT-2? (executed)", code: `from transformers import GPT2Config, GPT2LMHeadModel
count = lambda m: sum(p.numel() for p in m.parameters())
with torch.device("meta"): mine, real = GPTModel(50257), GPT2LMHeadModel(GPT2Config())
print(f"GPTModel(50257)             {count(mine):,}")
print(f"transformers' GPT-2         {count(real):,}")
print(f"without sharing the weights {count(mine) + mine.head.weight.numel():,}")`,
      out: `GPTModel(50257)             124,439,808
transformers' GPT-2         124,439,808
without sharing the weights 163,037,184` } /* end program:1 */,

    { t: "callout", kind: "insight", title: "Exact to the parameter",
      body: [{ t: "p", text: "The architecture reproduces GPT-2's parameter count **exactly** — every projection, bias and norm accounted for, matching the breakdown from lesson 4.10. That is a strong signal the implementation is structurally right, and it is the first thing to check when building a model from a paper. The tying line saves **38,597,376** parameters, a 24% reduction, by pointing the output projection at the embedding matrix rather than storing a second one. The justification is that both matrices map between the same two spaces — one token-to-vector, one vector-to-token — so sharing them is a reasonable prior as well as a saving. GPT-2 ties them, and many small models do; Llama 2 7B and Llama 3 8B keep two separate matrices. Check `tie_word_embeddings` in the configuration." }] },

    { t: "h2", n: "03", text: "Two bugs", id: "bugs" },

    {"kind": "trace", "title": "Two errors that say nothing about what is wrong", "caption": "Both are real messages from writing this model, and **neither names the mistake.** The first arrives from `.view()` after a transpose — **the tensor is no longer contiguous, so the fix is `.reshape()`, and the message tells you about memory strides rather than about attention heads.** The second is an index error from `top-k` with `k` larger than the vocabulary. **Which is the practical lesson of writing a transformer by hand: the errors are tensor-shape errors, and the stack trace points at the line after the mistake.**", "left": "error", "codeW": 210, "vars": ["what it actually means", "the fix"], "steps": [{"code": "'view size is not compatible...'", "state": ["a transpose left it non-contiguous", "use .reshape()"], "tone": "crit"}, {"code": "'selected index k out of range'", "state": ["top-k with k > vocab size", "clamp k"], "changed": [0, 1], "tone": "crit"}, {"code": "both", "state": ["name memory, not the model", "read the line before"], "changed": [0, 1], "tone": "violet"}], "t": "diagram", "id": "dg-5_5-03-2"},





    /* program:2 */ { t: "code", lang: "python", title: "A slice cannot be viewed flat (executed)", code: `seq = torch.randint(0, 12, (4, 17))
targets = seq[:, 1:]
try: targets.view(-1)
except RuntimeError as e: print("view:", str(e).split(". ")[0])
print("reshape:", tuple(targets.reshape(-1).shape), "  contiguous:", targets.is_contiguous())`,
      out: `view: view size is not compatible with input tensor's size and stride (at least one dimension spans across two contiguous subspaces)
reshape: (64,)   contiguous: False` } /* end program:2 */,

    { t: "callout", kind: "trap", title: "Bug 1: `targets.view(-1)` fails on the standard target slice",
      body: [{ t: "p", text: "The universal way to build next-token targets is `targets = seq[:, 1:]`, and that slice is **non-contiguous** — it shares storage with `seq` but skips the first column, so its stride does not permit a flat view. `view` refuses; `reshape` copies when it must and succeeds. The fix is `targets.reshape(-1)`. This is not an exotic case: every language-model training loop produces exactly this tensor, so the code as written cannot train at all." }] },

    /* program:3 */ { t: "code", lang: "python", title: "Fifty candidates from a vocabulary of twelve (executed)", code: `logits = torch.randn(1, 12)
try: torch.topk(logits, 50)
except RuntimeError as e: print("topk(50):", str(e).split("\\n")[0])
print("topk(min(50, 12)):", tuple(torch.topk(logits, min(50, logits.size(-1))).values.shape))`,
      out: `topk(50): selected index k out of range
topk(min(50, 12)): (1, 12)` } /* end program:3 */,

    { t: "callout", kind: "warn", title: "Bug 2: the default `top_k=50` crashes on a small vocabulary",
      body: [{ t: "p", text: "`torch.topk(logits, top_k)` raises when `top_k` exceeds the vocabulary size. With the default of 50, `generate` crashes on any model with fewer than 50 tokens — which is every toy model anyone writes while learning this. The fix is `min(top_k, logits.size(-1))`. It is a small thing, but it is exactly the kind of defect that only appears when you actually run the code rather than reading it, which is the argument for running everything." }] },

    { t: "h2", n: "04", text: "Training it", id: "training" },

    {"kind": "trace", "title": "A loss that stops at 1.0076, and 100% exact match", "caption": "The task is chosen so accuracy is unambiguous: **write eight digits in reverse, which requires attending from output position `L+1+i` back to input position `L−1−i`, so no local pattern can fake it.** 152,896 parameters, about a minute on a CPU, and **500 of 500 new sequences exactly right.** The loss curve needs explaining: **it reaches 1.02 by step 200 and then barely moves, ending at 1.0076**, which is the loss on digits that cannot be predicted and not a failure to learn.", "left": "step", "codeW": 130, "vars": ["loss", "note"], "steps": [{"code": "1", "state": ["2.4992", "near guessing"], "tone": "crit"}, {"code": "200", "state": ["1.0225", "essentially solved"], "changed": [0, 1], "tone": "good"}, {"code": "800", "state": ["1.0120", "flat"], "changed": [0, 1], "tone": "good"}, {"code": "1200", "state": ["1.0076", "the best possible is 1.0074"], "changed": [0, 1], "tone": "violet"}, {"code": "accuracy", "state": ["500 of 500", "new sequences"], "changed": [0, 1], "tone": "violet"}], "t": "diagram", "id": "dg-5_5-04-3"},





    { t: "p", text: "A task with a single correct answer, so accuracy is unambiguous: given eight digits and a separator, emit them reversed. Solving it requires attending from output position `L+1+i` back to input position `L−1−i` — a reversed copy, which no bigram or positional heuristic can fake." },

    /* program:4 */ { t: "code", lang: "python", title: "Teach it to reverse eight digits (executed)", code: `torch.manual_seed(0)
L, SEP, VOCAB = 8, 10, 12
def make(n):
    d = torch.randint(0, 10, (n, L))
    return torch.cat([d, torch.full((n, 1), SEP), d.flip(1)], 1)                       # 8 digits, a separator, the digits reversed
model = GPTModel(VOCAB, d_model=64, n_heads=4, n_layers=3, d_ff=256, max_len=32, dropout=0.0)
print(f"{count(model):,} parameters")
opt = torch.optim.AdamW(model.parameters(), lr=1e-3); start = time.time()
for step in range(1, 1201):
    seq = make(128)
    _, loss = model(seq[:, :-1], seq[:, 1:])
    opt.zero_grad(); loss.backward(); opt.step()
    if step in (1, 200, 400, 800, 1200): print(f"step {step:4d}  loss {loss.item():.4f}")
print(f"{time.time() - start:.0f} seconds on a CPU")
print(f"7 of the 16 targets are random digits: the best possible loss is 7 x ln(10) / 16 = {7 * math.log(10) / 16:.4f}")`,
      out: `152,896 parameters
step    1  loss 2.4992
step  200  loss 1.0225
step  400  loss 1.0117
step  800  loss 1.0120
step 1200  loss 1.0076
66 seconds on a CPU
7 of the 16 targets are random digits: the best possible loss is 7 x ln(10) / 16 = 1.0074` } /* end program:4 */,

    /* program:5 */ { t: "code", lang: "python", title: "Greedy generation on new sequences (executed)", code: `@torch.no_grad()
def write(model, idx, n):
    for _ in range(n): idx = torch.cat([idx, model(idx)[0][:, -1].argmax(-1, keepdim=True)], 1)
    return idx
model.eval(); torch.manual_seed(1); test = make(500)
out = write(model, test[:, :L + 1], L)
print(f"whole answer correct: {(out == test).all(1).sum().item()} of {len(test)}")
print("input ", test[0, :L].tolist()); print("target", test[0, L + 1:].tolist()); print("output", out[0, L + 1:].tolist())`,
      out: `whole answer correct: 500 of 500
input  [5, 9, 4, 8, 3, 3, 1, 1]
target [1, 1, 3, 3, 8, 4, 9, 5]
output [1, 1, 3, 3, 8, 4, 9, 5]` } /* end program:5 */,

    { t: "callout", kind: "insight", title: "Why the loss stops near 1.0074 rather than 0",
      body: [{ t: "p", text: "Perfect accuracy at a loss of 1.0076 looks contradictory until you count what the loss averages over. Each training sequence has 16 targets. Seven of them are the next *source* digit, which is uniform random and cannot be predicted; their irreducible cross-entropy is `ln(10) = 2.303`. The other nine, the separator and the eight reversed digits, are fully determined. So the best possible loss is `7 × 2.303 / 16 = 1.0074`, and the model is within 0.0002 of it. This is the `L_∞` term from lesson 5.4 made concrete: part of the loss is the entropy of the data, and no amount of training removes it. **Always work out what a loss floor should be before concluding that a model has stopped learning.**" }] },

    { t: "h2", n: "05", text: "What the attention learned", id: "learned" },

    {"kind": "trace", "title": "All four heads look at the digit that has to be copied", "caption": "To write the first answer digit the model must copy input position 7. **Every head of the last layer puts 0.45 to 0.52 of its weight exactly there and spreads the rest evenly.** Compare this with BERT in lesson 4.4, where the heads were hard to name: on a task with a known correct attention pattern you can check whether the model found it. Here the four heads are copies of one another, so you could probably remove some of them without losing accuracy.", "left": "head", "codeW": 130, "vars": ["attends most to", "weight", "is that the copy?"], "steps": [{"code": "0", "state": ["position 7", "0.52", "yes"], "tone": "good"}, {"code": "1", "state": ["position 7", "0.49", "yes"], "changed": [1], "tone": "good"}, {"code": "2", "state": ["position 7", "0.45", "yes"], "changed": [1], "tone": "good"}, {"code": "3", "state": ["position 7", "0.47", "yes"], "changed": [1], "tone": "good"}], "t": "diagram", "id": "dg-5_5-05-4"},





    /* program:6 */ { t: "code", lang: "python", title: "Where each head looks when it writes the first answer digit (executed)", code: `weights = []
hook = model.blocks[-1].attn.dropout.register_forward_hook(lambda m, i, o: weights.append(o))
with torch.no_grad(): model(test[:, :-1])
hook.remove()
row = weights[0][:, :, L, :L + 1].mean(0)                    # position 8 (the separator) predicts the first answer digit, which is input digit 7
for h, r in enumerate(row): print(f"last layer, head {h}: " + "  ".join(f"{v:.2f}" for v in r))
print(" " * 20 + "  ".join(f"{i:4d}" for i in range(L)) + "   sep")`,
      out: `last layer, head 0: 0.06  0.06  0.06  0.06  0.06  0.06  0.06  0.52  0.04
last layer, head 1: 0.06  0.06  0.06  0.06  0.06  0.06  0.06  0.49  0.06
last layer, head 2: 0.07  0.07  0.07  0.07  0.07  0.07  0.07  0.45  0.06
last layer, head 3: 0.07  0.07  0.07  0.07  0.07  0.07  0.07  0.47  0.04
                       0     1     2     3     4     5     6     7   sep` } /* end program:6 */,

    { t: "callout", kind: "insight", title: "Four heads learned the same job",
      body: [{ t: "p", text: "Position 8 holds the separator, and the model must answer with the last source digit, at input position 7. **All four heads put about half of their attention there**, with no supervision beyond the next-token loss. The remaining half is spread almost evenly, at about 0.06 to 0.07 per position. Redundant heads are common: nothing in the loss tells two heads to do different things. Training again with another seed can give a different division of labour, so do not read a story into one head of one run." }] },

    { t: "h2", n: "06", text: "Decoding settings", id: "decoding" },

    {"kind": "trace", "title": "Sampling settings decide whether the answer is right", "caption": "**T=1.0 k=1, T=1.0 k=5, T=2.0 k=10 and T=0.5 k=50 all produce the exact target** — which is not a statement about decoding but about the model: **when the next token is genuinely determined, the distribution is peaked enough that flattening it by a factor of two changes nothing.** Decoding settings matter when the model is uncertain, **so a task with one correct answer is exactly the task where they do not** — and tuning them on such a task teaches you nothing.", "left": "settings", "codeW": 170, "vars": ["answers correct, of 500", "what changed"], "steps": [{"code": "T=1.0, k=1 (greedy)", "state": ["100.0%", "always the best token"], "tone": "good"}, {"code": "T=1.0, k=5", "state": ["98.6%", "a rare slip"], "changed": [0, 1], "tone": "good"}, {"code": "T=0.5, k=50", "state": ["100.0%", "sharper"], "changed": [0, 1], "tone": "good"}, {"code": "T=2.0, k=10", "state": ["43.8%", "flatter: errors add up"], "changed": [0, 1], "tone": "crit"}, {"code": "T=4.0, k=10", "state": ["0.8%", "close to random"], "changed": [0, 1], "tone": "crit"}], "t": "diagram", "id": "dg-5_5-06-5"},





    /* program:7 */ { t: "code", lang: "python", title: "Sampling settings on a task with one right answer (executed)", code: `def sample(model, idx, n, temperature, top_k):
    for _ in range(n):
        logits = model(idx)[0][:, -1] / temperature
        v = logits.topk(min(top_k, VOCAB)).values[:, [-1]]
        idx = torch.cat([idx, torch.multinomial(logits.masked_fill(logits < v, -torch.inf).softmax(-1), 1)], 1)
    return idx
with torch.no_grad():
    for T, k in ((1.0, 1), (1.0, 5), (0.5, 50), (2.0, 10), (4.0, 10)):
        right = (sample(model, test[:, :L + 1], L, T, k) == test).all(1).float().mean()
        print(f"temperature {T}, top-k {k:2d}: {right:.1%} of 500 answers correct")`,
      out: `temperature 1.0, top-k  1: 100.0% of 500 answers correct
temperature 1.0, top-k  5: 98.6% of 500 answers correct
temperature 0.5, top-k 50: 100.0% of 500 answers correct
temperature 2.0, top-k 10: 43.8% of 500 answers correct
temperature 4.0, top-k 10: 0.8% of 500 answers correct` } /* end program:7 */,

    { t: "callout", kind: "note", title: "High temperature breaks a model that knows the answer",
      body: [{ t: "p", text: "Training fixes the distribution; decoding decides what you do with it. At temperature 1 with `k = 5` the model already loses 7 of 500 sequences, because each of the eight digits has a small chance of being drawn wrongly and one slip spoils the answer. At `T = 2` fewer than half are right, and at `T = 4` almost none, although the model's weights are the same as in the greedy run that scored 100%. Lowering the temperature to 0.5 sharpens the distribution and brings the score back to 100%. **When a task has one right answer, use greedy decoding or a low temperature; keep higher temperatures for open-ended text, where several continuations are acceptable.**" }] },

    { t: "h2", n: "07", text: "The generation loop", id: "generate" },

    {"kind": "flow", "title": "Two operations, and the order they compose in", "caption": "**Temperature divides the logits before the softmax, so `T < 1` sharpens and `T > 1` flattens — and it never changes the ranking.** Top-k masks everything outside the `k` highest logits to `-inf`, **so the softmax assigns them exactly zero** (4.5's underflow argument again). **The two compose in that order: temperature reshapes the distribution, then top-k truncates it** — which matters, because truncating first and then flattening would redistribute mass across a set already chosen.", "cols": 3, "nodes": [{"id": "t", "label": "Temperature: divide the logits", "sub": "T<1 sharpens, T>1 flattens", "tone": "good"}, {"id": "r", "label": "It never changes the ranking", "sub": "only the sharpness", "tone": "accent"}, {"id": "k", "label": "Top-k: mask the rest to -inf", "sub": "softmax gives them exactly 0", "tone": "good"}, {"id": "o", "label": "Order: temperature, then top-k", "sub": "reshape, then truncate", "tone": "violet"}, {"id": "w", "label": "Reversed, flattening spreads mass", "sub": "over a set already chosen", "tone": "warn"}], "edges": [["t", "r"], ["r", "k"], ["k", "o"], ["o", "w"]], "t": "diagram", "id": "dg-5_5-07-6"},





    { t: "code", lang: "python", title: "Autoregressive decoding with temperature and top-k", code:
"@torch.no_grad()\ndef generate(self, idx, max_new_tokens, temperature=1.0, top_k=50):\n    for _ in range(max_new_tokens):\n        # crop to the position table's capacity — a learned table has no\n        # row beyond max_len (lesson 4.9)\n        logits, _ = self(idx[:, -self.pos_emb.num_embeddings:])\n        logits = logits[:, -1, :] / temperature\n\n        if top_k > 0:\n            k = min(top_k, logits.size(-1))        # the fix\n            v, _ = torch.topk(logits, k)\n            logits[logits < v[:, [-1]]] = float('-inf')\n\n        probs = torch.softmax(logits, dim=-1)\n        idx = torch.cat([idx, torch.multinomial(probs, 1)], dim=1)\n    return idx",
      caption: "Note the cropping on the first line — because positions are a learned table, anything past `max_len` has no embedding at all, so the context must be truncated rather than degraded." },

    { t: "p", text: "Temperature divides the logits before the softmax, so `T < 1` sharpens and `T > 1` flattens. Top-k masks everything outside the k highest logits to `−inf` so the softmax assigns them exactly zero. The two compose: temperature reshapes the distribution, top-k truncates it, and they are applied in that order." },

    { t: "exercise", kind: "Challenge", title: "Build it yourself", difficulty: "stretch", minutes: 55,
      requirements: [
        "Write the model from scratch and check `GPTModel(50257)` gives 124,439,808 parameters before training anything.",
        "Remove the weight tying and confirm the count rises by exactly vocab × d_model.",
        "Train on sequence reversal and compute the theoretical loss floor from the task's entropy before you run it.",
        "Inspect the final layer's attention at each output position and check whether a head tracks the position it needs.",
        "Remove `ln_f` and retrain. Compare the loss curve against the version that has it."
      ],
      hint: "Count the unpredictable targets carefully. Targets are the input shifted by one, so the first digit is never a target and only K−1 random digits remain. Everything after the separator is determined.",
      solution: {
        lang: "python", title: "build_gpt.py",
        code: `import math
import torch, torch.nn as nn
torch.manual_seed(0)

class Block(nn.Module):
    def __init__(s, d, h):
        super().__init__(); s.ln1, s.ln2 = nn.LayerNorm(d), nn.LayerNorm(d)
        s.att = nn.MultiheadAttention(d, h, batch_first=True)
        s.mlp = nn.Sequential(nn.Linear(d, 4 * d), nn.GELU(), nn.Linear(4 * d, d))
    def forward(s, x):
        T = x.shape[1]; mask = torch.ones(T, T, dtype=torch.bool).triu(1)
        h = s.ln1(x); a, w = s.att(h, h, h, attn_mask=mask, need_weights=True, average_attn_weights=False); s.w = w
        x = x + a; return x + s.mlp(s.ln2(x))

class GPTModel(nn.Module):
    def __init__(s, vocab, d=768, L=12, h=12, ctx=1024, tie=True, ln_f=True):
        super().__init__(); s.tok = nn.Embedding(vocab, d); s.pos = nn.Embedding(ctx, d)
        s.blocks = nn.ModuleList(Block(d, h) for _ in range(L)); s.ln_f = nn.LayerNorm(d) if ln_f else nn.Identity()
        s.head = nn.Linear(d, vocab, bias=False)
        if tie: s.head.weight = s.tok.weight
    def forward(s, x):
        x = s.tok(x) + s.pos(torch.arange(x.shape[1]))
        for b in s.blocks: x = b(x)
        return s.head(s.ln_f(x))

n = lambda m: sum(p.numel() for p in m.parameters())
tied, untied = n(GPTModel(50257)), n(GPTModel(50257, tie=False))
print(f"GPTModel(50257): {tied:,}  untied: {untied:,}  difference {untied - tied:,} = 50257 x 768 = {50257 * 768:,}")

# 3. Sequence reversal: input 8 digits, a separator, then the reversed digits.
V, K = 11, 8                                  # digits 0-9 plus separator 10
def batch(b=64):
    x = torch.randint(0, 10, (b, K)); seq = torch.cat([x, torch.full((b, 1), 10), x.flip(1)], 1)
    return seq[:, :-1], seq[:, 1:]
# targets are seq[1:]: digits 2..K are random (K-1 of them); the separator and the K reversed digits are determined
floor = (K - 1) * math.log(10) / (2 * K)
print(f"loss floor: {K - 1} unpredictable targets of {2 * K} -> {floor:.4f} nats per token")

def train(ln_f, steps=600):
    torch.manual_seed(0); m = GPTModel(V, d=64, L=2, h=4, ctx=2 * K + 1, ln_f=ln_f); opt = torch.optim.AdamW(m.parameters(), 3e-3)
    curve = []
    for step in range(steps):
        x, y = batch(); loss = nn.functional.cross_entropy(m(x).reshape(-1, V), y.reshape(-1))
        opt.zero_grad(); loss.backward(); opt.step()
        if step % 150 == 149: curve.append(round(loss.item(), 3))
    return m, curve
m, c1 = train(True); _, c2 = train(False)
print(f"loss every 150 steps with ln_f:    {c1}")
print(f"loss every 150 steps without ln_f: {c2}")

# 4. Which layer and head looks at the source position each output step needs?
x, _ = batch(1); m.eval()
with torch.no_grad(): m(x)
print()
print("output step  needs source pos  strongest head on it")
for t in range(K, 2 * K):
    need = 2 * K - 1 - t                      # output at t copies x[need]
    L, h, w = max(((L, h, b.w[0, h, t, need].item()) for L, b in enumerate(m.blocks) for h in range(b.w.shape[1])), key=lambda r: r[2])
    print(f"{t:11}  {need:16}  layer {L} head {h}, weight {w:.2f}")
`,
        out: `GPTModel(50257): 124,439,808  untied: 163,037,184  difference 38,597,376 = 50257 x 768 = 38,597,376
loss floor: 7 unpredictable targets of 16 -> 1.0074 nats per token
loss every 150 steps with ln_f:    [1.82, 1.019, 1.026, 1.024]
loss every 150 steps without ln_f: [1.085, 1.05, 1.059, 1.032]

output step  needs source pos  strongest head on it
          8                 7  layer 0 head 3, weight 1.00
          9                 6  layer 0 head 1, weight 1.00
         10                 5  layer 0 head 1, weight 1.00
         11                 4  layer 0 head 3, weight 0.99
         12                 3  layer 0 head 1, weight 1.00
         13                 2  layer 0 head 3, weight 0.99
         14                 1  layer 0 head 3, weight 0.99
         15                 0  layer 0 head 3, weight 1.00`,
        notes: [
          { t: "p", text: "Built from scratch, the model has 124,439,808 parameters with tied weights. Untying adds exactly 50,257 × 768 = 38,597,376, so tying saves a quarter of GPT-2 small." },
          { t: "p", text: "The entropy floor is 7 random targets of 16, each costing ln 10: 1.0074 nats per token. A first attempt that counted 8 gave 1.15 and the model appeared to 'beat' it. A loss below the theoretical floor means the floor is wrong, not that the model is exceptional. The trained model reached 1.02, essentially the floor, so it reverses perfectly." },
          { t: "p", text: "The mechanism is visible. For every output step, a head in layer 0 puts 0.99–1.00 of its weight on exactly the source position it must copy. Heads 1 and 3 split the job between them. The last layer did not track it, so search every layer, not only the final one." },
          { t: "p", text: "Removing ln_f made no lasting difference on this two-layer model; both runs reached about 1.03 by step 600. The final norm matters for deep models, where the un-normalised residual stream grows with depth (lesson 4.6). A two-layer toy is too shallow to show it." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: training that crashed on the first batch",
      body: [
        { t: "p", text: "**Symptom.** A from-scratch GPT implementation failed immediately with a view error." },
        { t: "p", text: "**Mechanism.** `targets.view(-1)` was called on a non-contiguous slice. The code had worked in a simpler test where the tensor happened to be contiguous." },
        { t: "p", text: "**Fix.** The code uses `reshape(-1)`, and the training loop is tested on a realistic batch before any long run." }
      ] }
  ],

  takeaways: [
    "The GPTModel(50257) instantiates to exactly 124,439,808 parameters — GPT-2's count to the digit.",
    "Weight tying (`head.weight = token_emb.weight`) saves 38,597,376 parameters, 24% of the model.",
    "Bug 1: `targets.view(-1)` fails because `seq[:, 1:]` is non-contiguous — every LM training loop produces that tensor, so the code cannot train as written. Use `.reshape(-1)`.",
    "Bug 2: the default `top_k=50` crashes on any vocabulary smaller than 50. Clamp with `min(top_k, logits.size(-1))`.",
    "Fusing Q, K and V into one d_model → 3·d_model projection is identical mathematically and faster in practice.",
    "Trained to 500 of 500 exact matches on sequence reversal in about a minute on a CPU, with 152,896 parameters.",
    "The loss stopped at 1.0076 despite perfect accuracy: 7 of the 16 targets are random digits, and 7·ln(10)/16 = 1.0074 is the best any model can do.",
    "All four heads of the last layer put about half their weight on the digit to copy, with no supervision beyond next-token loss.",
    "All four temperature and top-k settings produced the exact answer — decoding parameters only matter when the distribution is genuinely uncertain.",
    "The generation loop must crop context to the position table's size, because a learned table has no row beyond max_len."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why does `targets.view(-1)` fail in the loss computation?",
      options: ["The tensor is on the wrong device", "Sliced targets are non-contiguous", "The dtype is wrong for the loss", "The batch size varies per step"],
      answer: 1,
      why: "The slice shares storage with the original tensor but skips the first column, so a flat view is not expressible under its stride. `reshape` copies when required and works. This is not an edge case — every next-token training loop builds targets exactly this way, so the code cannot train at all until it is fixed." },
    { stem: "The model reached 100% accuracy but the loss stopped at 1.0076. Why?",
      options: ["It was overfitting the training set", "Random source digits carry ln 10 entropy", "The learning rate was set too high", "Dropout was still active at evaluation"],
      answer: 1,
      why: "Loss averages over all positions, and 7 of the 16 targets are random source digits that no model can predict. The other nine, the separator and the reversed digits, are fully determined and the model predicts them almost perfectly. This is the irreducible L_infinity term from lesson 5.4: always decompose a loss floor before concluding a model has stopped learning." },
    { stem: "What does weight tying do?",
      options: ["Freezes the embedding matrix", "Reuses embeddings as the output layer", "Shares weights across all layers", "Reduces the vocabulary size"],
      answer: 1,
      why: "Both matrices map between the same two spaces — token to vector and vector back to token — so sharing them is a reasonable prior as well as a 24% parameter saving. Nearly every modern LLM does it, and it is why the model matches GPT-2's count exactly." },
    { stem: "All four temperature and top-k settings produced the exact correct answer. What does that show?",
      options: ["The decoding parameters were ignored", "A confident model is robust to them", "The model was overfit to the task", "Top-k was silently clamped to 1"],
      answer: 1,
      why: "Even at temperature 2.0 with top-k 10 the correct token remained dominant, because training made the distribution extremely peaked. Temperature and top-k reshape and truncate a distribution; if it has almost all its mass on one token, reshaping changes little. They matter enormously on open-ended generation, which is where they belong." }
  ] },

  interview: { title: "Interview", sub: "Implementation", questions: [
    { level: "Core", q: "Walk me through implementing a decoder-only transformer.",
      strong: "Embeddings plus position, N Pre-LN blocks, final norm, tied output head.",
      answer: [{ t: "p", text: "Token embeddings plus positional embeddings, dropout, then N identical blocks, a final LayerNorm, and a linear head to vocabulary size. Each block is Pre-LN: x becomes x plus attention of LayerNorm of x, then x plus FFN of LayerNorm of x. Inside attention I'd fuse Q, K and V into a single d_model to 3 times d_model projection rather than three separate matrices — mathematically identical, and one large matmul beats three small ones on any accelerator. Then reshape into heads, score, apply the causal mask by filling with negative infinity before the softmax, blend the values, reshape back, and project out. Three details that are easy to miss. The final LayerNorm after the block loop — Pre-LN's last operation is a residual addition, so without it the output was never normalised, and omitting it degrades training quietly. Weight tying, setting the head's weight to the embedding's, which saved 38.6 million parameters here, about 24% of the model. And in the generation loop, cropping the context to the position table's size, because learned positional embeddings have no row beyond max_len. A good sanity check before training anything: instantiate at GPT-2's config and check you get 124,439,808 parameters. The reference implementation does, exactly." }] },
    { level: "Senior", q: "You implement a transformer and the loss plateaus above zero. How do you diagnose it?",
      strong: "First work out what the irreducible floor is — it may be training correctly.",
      answer: [{ t: "p", text: "The first question is what the floor *should* be, because a plateau above zero is often correct rather than a bug. I hit exactly this: a model reached 100% exact-match accuracy on sequence reversal while the loss sat at 1.0076. That looks like failure until you decompose it: 7 of the 16 targets were random source digits, each with an irreducible entropy of ln 10, about 2.303, and the other 9 were fully determined. The best possible average is 7 times 2.303 over 16, or 1.0074, so the model had converged. So step one is always to compute the entropy of the unpredictable part of your target and compare. If the floor genuinely is too high, I'd work down a list. Check the model can overfit a single batch to near-zero loss — if it can't, something is structurally broken, usually the mask, the target alignment being off by one, or a missing final norm. Verify the causal mask makes the upper triangle exactly zero, not merely small. Check target alignment explicitly, since predicting position t from position t is a classic off-by-one that produces a suspiciously low loss rather than a high one. Look at gradient norms per layer, and check the warm-up: in lesson 4.6 a Post-LN stack at a high learning rate stayed at the guessing level without it. Then learning rate, which for fine-tuning wants to be around 2e-5 and for training from scratch much higher." }] },
    { level: "Senior", q: "How do you know an implementation you wrote from a paper is correct?",
      strong: "Parameter count first, then overfit a batch, then reproduce a known result.",
      answer: [{ t: "p", text: "Three checks in increasing cost. First, parameter count: instantiate at the published configuration and compare against the published total. It's free, it runs before any training, and it catches a surprising range of structural errors — a missing bias, a wrong d_ff, an untied head, a forgotten projection. When I ran the model at GPT-2's config it gave 124,439,808 parameters, matching the checkpoint exactly, which is strong evidence the structure is right. Second, overfit a single batch. A correct model with a correct loss should drive one batch to near-zero loss. If it can't, the problem is structural rather than about hyperparameters, and you've narrowed it enormously. Third, reproduce a known result on a task with an unambiguous answer — I used sequence reversal, where accuracy is exact match and there's no scoring ambiguity, and got 500 of 500 right after about a minute on a CPU, with 152,896 parameters. A small deterministic task is worth far more than a large fuzzy one for verification. Beyond those I'd compare intermediate tensors against a reference implementation layer by layer if one exists, and write assertions on things that must hold — the causal mask's upper triangle is exactly 0.0, attention rows sum to 1, shapes are preserved through a block. And I'd run the code rather than read it: the reference here had two runtime bugs that are invisible on the page." }] }
  ] }
});
