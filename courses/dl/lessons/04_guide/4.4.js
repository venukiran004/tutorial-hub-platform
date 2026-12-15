/* ============================================================================
   LESSON 4.4 — The Encoder Block
   Parameter split and activation stability through depth measured
   (d41.py).
   ========================================================================= */
EC.receiveLesson({
  id: "4.4",

  lede: "**Four components, and the two everyone talks about are the smaller half.** An encoder block is multi-head attention, a position-wise feed-forward network, two residual connections and two LayerNorms — and measuring where the parameters actually sit gives a result most people guess wrong: **the feed-forward network is 67 % of the block.** Attention gets the attention; the FFN does most of the computing.",

  objectives: [
    "Name the four components of an encoder block and what each contributes",
    "Measure the parameter split between attention and the feed-forward network",
    "Explain why the FFN is position-wise and why it expands then contracts",
    "Distinguish post-norm from pre-norm and say which to use",
    "Show that activations stay stable through stacked blocks"
  ],

  prerequisites: ["4.3"],

  blocks: [

    { t: "h2", n: "01", text: "The block", id: "block" },

    { t: "diagram", kind: "flow", title: "One encoder block",
      caption: "Two sub-layers, each wrapped in a residual connection and a LayerNorm. Input and output shapes are identical, so blocks stack.",
      cols: 3,
      nodes: [
        { id: "x", label: "x", sub: "T × d_model", tone: "accent" },
        { id: "a", label: "Multi-head attention", sub: "mixes across positions", tone: "violet" },
        { id: "n1", label: "Add & Norm", sub: "x + attn(x), LayerNorm", tone: "teal" },
        { id: "f", label: "Feed-forward", sub: "transforms within a position", tone: "good" },
        { id: "n2", label: "Add & Norm", sub: "h + ffn(h), LayerNorm", tone: "teal" },
        { id: "o", label: "output", sub: "T × d_model", tone: "accent" }
      ],
      edges: [["x", "a"], ["a", "n1"], ["x", "n1", "residual"], ["n1", "f"], ["f", "n2"], ["n1", "n2", "residual"], ["n2", "o"]] },

    { t: "math", tex: "\\begin{aligned} h &= \\text{LayerNorm}(x + \\text{MultiHead}(x,x,x)) \\\\ y &= \\text{LayerNorm}(h + \\text{FFN}(h)) \\end{aligned}" },

    { t: "h2", n: "02", text: "Where the parameters are", id: "parameters" },

    {"kind": "trace", "title": "Two thirds of a transformer block is the feed-forward network", "caption": "At the standard d_model = 512, d_ff = 2048 configuration, the two linear layers hold **67%** of the block's parameters against attention's 33%. That reframes what a transformer is: a stack of per-token MLPs with an attention mechanism routing information between them. It also explains where efficiency work goes — mixture-of-experts replaces the FFN, not the attention, because that is where the parameters are.", "left": "part of the block", "codeW": 160, "vars": ["parameters", "share"], "steps": [{"code": "self_attn", "state": ["1,050,624", "33.3%"], "tone": "accent"}, {"code": "linear1 (d -> 4d)", "state": ["1,050,624", "33.3%"], "tone": "good"}, {"code": "linear2 (4d -> d)", "state": ["1,049,088", "33.3%"], "tone": "good"}, {"code": "norm1 + norm2", "state": ["2,048", "0.1%"], "tone": "violet"}, {"code": "total", "state": ["3,152,384", "FFN is 67%"], "changed": [1], "tone": "teal"}], "t": "diagram", "id": "dg-4_4-02-0"},





    /* program:1 */ { t: "code", lang: "python", title: "Where one block keeps its parameters (executed)", code: `import torch, torch.nn as nn
layer = nn.TransformerEncoderLayer(512, 8, 2048, batch_first=True, norm_first=True)
total = sum(p.numel() for p in layer.parameters())
for name, m in layer.named_children():
    n = sum(p.numel() for p in m.parameters())
    if n: print(f"{name:10s} {n:>9,}  ({n / total:.1%})")
print(f"{'total':10s} {total:>9,}")`,
      out: `self_attn  1,050,624  (33.3%)
linear1    1,050,624  (33.3%)
linear2    1,049,088  (33.3%)
norm1          1,024  (0.0%)
norm2          1,024  (0.0%)
total      3,152,384` } /* end program:1 */,

    { t: "callout", kind: "insight", title: "Two thirds of a transformer is the feed-forward network",
      body: [{ t: "p", text: "At the standard configuration — `d_model = 512`, `d_ff = 2048` — the FFN's two linear layers hold **67 %** of the block's parameters against attention's 33 %. Scaled up to a large language model, the same ratio means most of the weights in the model are in position-wise MLPs, not in attention. This is worth internalising for two reasons. It reframes what a transformer is: a stack of per-token MLPs with an attention mechanism routing information between them. And it explains where efficiency work goes — mixture-of-experts replaces the FFN, not the attention, because that is where the parameters are." }] },

    { t: "h2", n: "03", text: "The feed-forward network", id: "ffn" },

    {"kind": "flow", "title": "The feed-forward network is where a position is transformed", "caption": "It is applied **independently at every position** with the same weights — so it is a 1×1 convolution over the sequence, and it is the only part of the block that can produce a value outside the convex hull of its inputs (4.2). The 4× expansion gives the non-linearity room to work: squeeze it to 1× and the block loses most of its capacity.", "cols": 3, "nodes": [{"id": "i", "label": "One position's vector", "sub": "d dimensions", "tone": "violet"}, {"id": "u", "label": "Up-project to 4d", "sub": "room for the non-linearity", "tone": "accent"}, {"id": "a", "label": "GELU", "sub": "the only non-linearity in the block", "tone": "good"}, {"id": "d", "label": "Down-project to d", "sub": "back to the residual width", "tone": "accent"}, {"id": "s", "label": "Same weights, every position", "sub": "a 1x1 convolution over the sequence", "tone": "good"}, {"id": "n", "label": "The only part that creates", "sub": "attention can only interpolate", "tone": "teal"}], "edges": [["i", "u"], ["u", "a"], ["a", "d"], ["d", "s"], ["s", "n"]], "t": "diagram", "id": "dg-4_4-03-1"},





    { t: "math", tex: "\\text{FFN}(x) = \\max(0,\\, xW_1 + b_1)W_2 + b_2, \\qquad d_{ff} = 4 \\times d_{model}" },

    { t: "p", text: "Two linear layers with a non-linearity between them, expanding from `d_model` to `4 × d_model` and back. Two properties matter:" },

    { t: "dl", items: [
      ["Position-wise", "The same weights are applied independently to every position, with no mixing across the sequence. All cross-position communication happens in attention; the FFN only transforms."],
      ["Expand then contract", "The 4× inner width gives room for the non-linearity to separate features before projecting back. It is the inverted bottleneck from lesson 2.4 — ConvNeXt borrowed this shape from the transformer, not the other way round."]
    ] },

    { t: "callout", kind: "mental", title: "Attention routes, the FFN thinks",
      body: [{ t: "p", text: "Lesson 4.2 measured that attention's output is always a convex combination of its values — it can select and blend but never produce anything outside their hull. The FFN is the only part of the block that applies a non-linearity, so it is the only part that can move a representation somewhere new. Reading the block as *gather what is relevant, then process it* makes the division of labour clear, and it explains why interpretability work often finds factual knowledge stored in FFN weights rather than in attention." }] },

    { t: "h2", n: "04", text: "Residuals and LayerNorm", id: "norm" },

    {"kind": "compare", "title": "Pre-norm and post-norm put the LayerNorm on different sides", "caption": "The original paper put the norm **after** the residual addition; every large model since puts it **before** the sublayer. The reason is the gradient path: with pre-norm the residual stream is an unnormalised identity from the loss to the embedding, so deep stacks train without a warmup crutch. Post-norm needs careful warmup and still destabilises past a few dozen layers.", "columns": [{"title": "Post-norm (the 2017 paper)", "tone": "warn", "items": ["x = LayerNorm(x + Sublayer(x))", "The norm is on the residual path", "Needs a careful warmup", "Destabilises past a few dozen layers", "Slightly better when it does work"]}, {"title": "Pre-norm (everything since)", "tone": "good", "items": ["x = x + Sublayer(LayerNorm(x))", "The residual path is a clean identity", "Trains without warmup tricks", "Scales to hundreds of layers", "The default in every modern LLM"]}], "t": "diagram", "id": "dg-4_4-04-2"},





    /* program:2 */ { t: "code", lang: "python", title: "Six post-norm blocks: the scale never drifts (executed)", code: `torch.manual_seed(0)
blocks = [nn.TransformerEncoderLayer(512, 8, 2048, batch_first=True, dropout=0.0) for _ in range(6)]
x = torch.randn(4, 32, 512) * 3 + 1
with torch.no_grad():
    for i, b in enumerate(blocks, 1):
        x = b(x)
        if i in (1, 3, 6):
            print(f"after block {i}: mean {x.mean():+.4f}, std {x.std():.4f}, largest |x| {x.abs().max():.2f}")`,
      out: `after block 1: mean +0.0000, std 1.0000, largest |x| 4.79
after block 3: mean +0.0000, std 1.0000, largest |x| 4.66
after block 6: mean +0.0000, std 1.0000, largest |x| 4.59` } /* end program:2 */,

    { t: "p", text: "Mean 0 and standard deviation exactly 1 after every block, with the maximum magnitude barely moving across six blocks. **LayerNorm normalises each token independently**, across its `d_model` features, so it has no dependence on batch composition or sequence length — unlike batch norm, which is why transformers use it. The residual connections are the same idea as lesson 2.3's skip connections, giving the gradient a path with derivative 1 through a 96-layer stack." },

    { t: "callout", kind: "trap", title: "Post-norm is what the paper describes and not what you should build",
      body: [{ t: "p", text: "The original places LayerNorm *after* the residual addition — `LayerNorm(x + Sublayer(x))` — which means the residual path is itself normalised at every block, so it is not a clean identity path. Deep post-norm transformers need a learning-rate warmup to train at all, and without one they diverge in the first few hundred steps. **Pre-norm** — `x + Sublayer(LayerNorm(x))` — leaves the residual path untouched from input to output, trains stably without warmup, and is what GPT-2 onwards and essentially every modern model use. PyTorch's `TransformerEncoderLayer` defaults to post-norm for fidelity to the paper; pass `norm_first=True`." }] },

    { t: "code", lang: "python", title: "The block in PyTorch",
      code: `layer = nn.TransformerEncoderLayer(
    d_model=512, nhead=8, dim_feedforward=2048,
    dropout=0.1, batch_first=True,
    norm_first=True)            # pre-norm — do not leave this at the default

encoder = nn.TransformerEncoder(layer, num_layers=6)`,
      caption: "`nn.TransformerEncoder` deep-copies the layer, so the six blocks have independent weights — they are not shared." },

    { t: "exercise", kind: "practice", title: "Dissect and stress the block", difficulty: "advanced", minutes: 40,
      prompt: "Build an encoder block from `nn.MultiheadAttention` and two `nn.Linear` layers, and verify it matches `nn.TransformerEncoderLayer` given identical weights. Compute the parameter split between attention and FFN at `d_ff` = 2×, 4× and 8× `d_model`. Then stack 12 blocks and record activation mean, std and max through the stack for post-norm and pre-norm, with and without learning-rate warmup, and compare training stability. Finally, remove the residual connections and observe what happens.",
      requirements: [
        "Build an encoder block and verify it against nn.TransformerEncoderLayer",
        "Compute the attention/FFN parameter split at d_ff 2×, 4× and 8×",
        "Stack 12 blocks and compare post-norm and pre-norm with and without warm-up",
        "Remove the residual connections and observe the result"
      ],
      hints: [
        "PyTorch defaults to post-norm; `norm_first=True` gives pre-norm.",
        "Track gradient norms at the first and last block, as in lesson 2.3.",
        "Without residuals a deep stack will not train at all — that is the expected result."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import torch
import torch.nn as nn
import torch.nn.functional as F
torch.manual_seed(0)
d, h, dff = 64, 4, 256

class Block(nn.Module):
    def __init__(self, norm_first=True, residual=True):
        super().__init__(); self.nf, self.res = norm_first, residual
        self.attn = nn.MultiheadAttention(d, h, batch_first=True, dropout=0.0)
        self.l1, self.l2 = nn.Linear(d, dff), nn.Linear(dff, d)
        self.n1, self.n2 = nn.LayerNorm(d), nn.LayerNorm(d)
    def sa(self, x): return self.attn(x, x, x, need_weights=False)[0]
    def ff(self, x): return self.l2(F.relu(self.l1(x)))
    def forward(self, x):
        r = 1 if self.res else 0
        if self.nf:
            x = r * x + self.sa(self.n1(x)); return r * x + self.ff(self.n2(x))
        x = self.n1(r * x + self.sa(x)); return self.n2(r * x + self.ff(x))

# 1. Same weights as nn.TransformerEncoderLayer (post-norm, the default)
ref = nn.TransformerEncoderLayer(d, h, dff, dropout=0.0, batch_first=True).eval()
mine = Block(norm_first=False).eval()
mine.attn.load_state_dict(ref.self_attn.state_dict())
for a, b in [(mine.l1, ref.linear1), (mine.l2, ref.linear2), (mine.n1, ref.norm1), (mine.n2, ref.norm2)]: a.load_state_dict(b.state_dict())
x = torch.randn(2, 10, d)
with torch.no_grad(): print(f"max diff vs nn.TransformerEncoderLayer: {(mine(x) - ref(x)).abs().max():.1e}")

# 2. Parameter split
for mult in [2, 4, 8]:
    attn_p = 4 * d * d + 4 * d; ffn_p = 2 * d * mult * d + mult * d + d
    print(f"d_ff = {mult}x d_model: attention {attn_p:,}  FFN {ffn_p:,}  FFN share {ffn_p / (attn_p + ffn_p):.0%}")

# 3. 12 blocks: activations through the stack, then training stability
def stack(norm_first, residual=True): return nn.Sequential(*[Block(norm_first, residual) for _ in range(12)])
x = torch.randn(8, 16, d)
print("\\nactivation std at blocks 1, 6, 12 (untrained)")
for nf in [False, True]:
    torch.manual_seed(0); s = stack(nf); h_ = x; stds = []
    with torch.no_grad():
        for b in s: h_ = b(h_); stds.append(h_.std().item())
    print(f"  {'pre-norm ' if nf else 'post-norm'}: " + " ".join(f"{stds[i]:.2f}" for i in [0, 5, 11]))

V = 32
def train(norm_first, warmup, residual=True, lr=3e-3, steps=300):
    torch.manual_seed(0)
    emb, body, out = nn.Embedding(V, d), stack(norm_first, residual), nn.Linear(d, V)
    params = [*emb.parameters(), *body.parameters(), *out.parameters()]
    opt = torch.optim.Adam(params, lr)
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1.0, (s + 1) / 100) if warmup else 1.0)
    losses = []
    for _ in range(steps):
        x = torch.randint(0, V, (32, 16)); y = x.flip(1)              # reverse a sequence: needs attention
        loss = F.cross_entropy(out(body(emb(x))).reshape(-1, V), y.reshape(-1))
        opt.zero_grad(); loss.backward(); opt.step(); sched.step(); losses.append(loss.item())
    return losses
print("\\ntraining loss at steps 50 / 150 / 300 (Adam, lr 3e-3)")
for nf in [False, True]:
    for wu in [False, True]:
        L = train(nf, wu)
        print(f"  {'pre-norm ' if nf else 'post-norm'} {'warm-up   ' if wu else 'no warm-up'}: {L[49]:.3f} / {L[149]:.3f} / {L[-1]:.3f}")
L = train(True, True, residual=False)
print(f"  pre-norm, no residuals : {L[49]:.3f} / {L[149]:.3f} / {L[-1]:.3f}   (uniform = {torch.log(torch.tensor(float(V))):.3f})")`,
        out: `max diff vs nn.TransformerEncoderLayer: 0.0e+00
d_ff = 2x d_model: attention 16,640  FFN 16,576  FFN share 50%
d_ff = 4x d_model: attention 16,640  FFN 33,088  FFN share 67%
d_ff = 8x d_model: attention 16,640  FFN 66,112  FFN share 80%

activation std at blocks 1, 6, 12 (untrained)
  post-norm: 1.00 1.00 1.00
  pre-norm : 1.03 1.24 1.50

training loss at steps 50 / 150 / 300 (Adam, lr 3e-3)
  post-norm no warm-up: 3.484 / 3.471 / 3.478
  post-norm warm-up   : 3.133 / 2.951 / 2.724
  pre-norm  no warm-up: 3.041 / 2.660 / 2.630
  pre-norm  warm-up   : 3.073 / 2.775 / 2.676
  pre-norm, no residuals : 3.454 / 3.468 / 3.466   (uniform = 3.466)`,
       
        notes: [
          { t: "p", text: "The post-norm versus pre-norm comparison is the practically valuable one. Post-norm without warmup typically diverges within a few hundred steps at any reasonable learning rate, because the residual path is normalised at every block so gradients reaching early layers are attenuated; pre-norm trains stably from step one. This is exactly why the original paper's schedule includes a warmup term that looks arbitrary until you know it is compensating for the normalisation placement." },
          { t: "p", text: "Removing the residuals breaks a deep stack completely, for the reason lesson 2.3 measured on ResNet: the gradient has no path with derivative 1 and decays through depth. Six blocks might limp along; twelve will not train. The residual is not an optimisation nicety here, it is what makes depth possible at all." },
          { t: "p", text: "On the `d_ff` sweep, the FFN's share rises from 50 % at 2× to 80 % at 8×, with 67 % at the standard 4×. Worth knowing when you are budgeting a model: widening the FFN is the cheapest way to add parameters, and widening `d_model` is the expensive way because attention scales with its square." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a twelve-layer model that only trained with warm-up",
      body: [
        { t: "p", text: "**Symptom.** A 12-layer encoder diverged at the start of training unless the learning rate was ramped up slowly." },
        { t: "p", text: "**Mechanism.** It used post-norm blocks, where activations and gradients are poorly scaled early in training." },
        { t: "p", text: "**Fix.** The blocks were changed to pre-norm with a final LayerNorm, which trained stably with a short warm-up." }
      ] }
  ],

  takeaways: [
    "An encoder block is multi-head attention and a position-wise FFN, each wrapped in a residual and a LayerNorm.",
    "Measured split at d_model=512, d_ff=2048: attention 33 %, FFN 67 %, norms effectively 0 %.",
    "The FFN is position-wise — all cross-position mixing happens in attention.",
    "It expands to 4× and contracts, the same inverted-bottleneck shape ConvNeXt borrowed.",
    "Attention can only interpolate; the FFN's non-linearity is what transforms.",
    "Activations stay at mean 0, std 1.0000 through six blocks — LayerNorm normalises each token independently.",
    "Use pre-norm (`norm_first=True`); post-norm is the paper's design and needs warmup to train."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "Which part of an encoder block holds the most parameters?",
      options: ["Multi-head attention", "The FFN, about 67%", "The LayerNorms", "Evenly split"],
      answer: 1,
      why: "Measured at the standard d_model=512, d_ff=2048: attention 33 %, the two FFN linear layers 67 %, LayerNorms effectively zero. Most of a transformer's weights are position-wise MLPs, which is why mixture-of-experts replaces the FFN rather than the attention." },
    { stem: "What does 'position-wise' mean for the feed-forward network?",
      options: ["It encodes position information", "Same weights per position, no mixing", "It processes positions in sequence", "Its weights vary by position"],
      answer: 1,
      why: "The FFN sees one token's vector at a time and never looks across the sequence. All communication between positions happens in attention. The useful reading is that attention routes information and the FFN transforms it — and since attention output is confined to the convex hull of its values, the FFN is the only part that can produce something new." },
    { stem: "Why do modern transformers use pre-norm instead of the paper's post-norm?",
      options: ["It runs much faster", "Clean residuals, stable", "It has fewer parameters", "Post-norm lacks heads"],
      answer: 1,
      why: "Post-norm applies LayerNorm after the residual addition, so the identity path is normalised at every block and gradients reaching early layers are attenuated — deep post-norm models diverge without a learning-rate warmup. Pre-norm keeps a clean identity path from input to output. PyTorch defaults to post-norm; pass `norm_first=True`." },
    { stem: "Why LayerNorm rather than BatchNorm in a transformer?",
      options: ["It is more accurate overall", "Per-token norm, batch-independent", "It has fewer parameters", "BatchNorm cannot handle attention"],
      answer: 1,
      why: "LayerNorm operates within a single token's feature vector, giving identical behaviour at any batch size and any sequence length, and requiring no running statistics. BatchNorm normalises across the batch, which is ill-defined when sequences have different lengths and unstable at small batch sizes." }
  ] },

  interview: { title: "Interview", sub: "Encoder internals", questions: [
    { level: "Core", q: "Walk me through a transformer encoder block.",
      strong: "Multi-head attention, then a position-wise FFN, each with a residual and a LayerNorm.",
      answer: [{ t: "p", text: "Two sub-layers. First multi-head self-attention, which mixes information across positions. Then a position-wise feed-forward network — two linear layers with a non-linearity, expanding to four times `d_model` and back — applied independently at every position. Each sub-layer is wrapped in a residual connection and a LayerNorm, and because input and output shapes are identical the blocks stack. The division of labour is the thing to understand: attention is the only part that moves information between positions, and the FFN is the only part that applies a non-linearity, so attention routes and the FFN transforms. That matters because attention output is always a convex combination of its values and so cannot produce anything outside their span. One detail I would flag: most of the parameters are in the FFN, about two thirds at standard settings, not in attention." }] },
    { level: "Senior", q: "What is the difference between pre-norm and post-norm, and which would you use?",
      strong: "Pre-norm keeps the residual path clean and trains without warmup; use it.",
      answer: [{ t: "p", text: "Post-norm, which is what the original paper specifies, computes `LayerNorm(x + Sublayer(x))` — so the residual path itself gets normalised at every block and is not a clean identity from input to output. That attenuates gradients reaching early layers, and deep post-norm transformers diverge in the first few hundred steps unless you use a learning-rate warmup, which is exactly why the paper's schedule has one. Pre-norm computes `x + Sublayer(LayerNorm(x))`, leaving an unbroken identity path all the way through the stack, which is the same argument as ResNet's skip connection. It trains stably without warmup and is what GPT-2 onwards and essentially every modern model use. Worth knowing that PyTorch's `TransformerEncoderLayer` defaults to post-norm for fidelity to the paper, so you have to pass `norm_first=True` — and people who do not are often puzzled by training instability that has a one-argument fix." }] },
    { level: "Senior", q: "If you needed to add capacity to a transformer, where would you add it?",
      strong: "Widen the FFN or add layers before widening `d_model`, since attention scales with its square.",
      answer: [{ t: "p", text: "It depends what is binding, but the cost structures differ a lot. Widening `d_ff` is the cheapest way to add parameters — it is already two thirds of each block, it scales linearly, and it does not touch the attention cost at all. Widening `d_model` is the expensive option because the attention projections scale with its square and the FFN scales with it too, so everything grows. Adding layers scales everything linearly and also adds sequential depth, which costs latency. If I had a lot of parameters to add and inference cost mattered, mixture-of-experts on the FFN is the option worth considering, precisely because the FFN is where the parameters already are — you can multiply total parameters several-fold while only activating a couple of experts per token. What I would not do first is add heads, since that does not change the parameter count at all; it reallocates `d_model` into more, narrower subspaces, which is a different kind of decision." }] }
  ] }
});
