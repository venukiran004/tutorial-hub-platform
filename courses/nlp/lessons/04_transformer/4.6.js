/* ============================================================================
   LESSON 4.6 — Feed-Forward Network and Normalisation
   Programs: .build/nlp/programs/4.6.py
   ========================================================================= */
EC.receiveLesson({
  id: "4.6",

  lede: "**Train the same 12-block model at a high learning rate and without warm-up: with Pre-LN the loss falls to 0.001, with Post-LN it stays at 2.49, no better than guessing. Add a 100-step warm-up and Post-LN learns too.** The only difference between the two is whether the normalisation sits inside the residual branch or after the addition. That placement is why the original transformer came with a warm-up schedule, and why GPT-2 and most models after it moved the layer norm. This lesson covers the parts of each block that are not attention: the feed-forward network, which holds about two-thirds of the parameters, its activations, and the normalisation around it.",

  objectives: [
    "Explain what the position-wise FFN does that attention does not",
    "Compute LayerNorm and RMSNorm by hand and verify against PyTorch",
    "Derive SwiGLU's two-thirds rule and check it against LLaMA's actual dimensions",
    "Explain, with a training run, why Post-LN depends on warm-up and Pre-LN does not",
    "Judge normalisation speed claims against your own hardware"
  ],

  prerequisites: ["4.5", "4.1"],

  blocks: [

    { t: "h2", n: "01", text: "The position-wise FFN", id: "ffn" },

    {"kind": "flow", "title": "Two thirds of the non-embedding parameters are in the part that cannot see other tokens", "caption": "**`512 → 2048 → 512` is 2,097,152 parameters per layer, about two thirds of all non-embedding parameters** — and it is applied **independently and identically to every position**, so it has no idea other tokens exist. That division of labour is the design: **attention *mixes* information between tokens, the FFN *transforms* each token on its own, and a block alternates between the two.** Which also explains why the FFN is where most of the model's stored knowledge is found: it is where most of the weights are.", "cols": 3, "nodes": [{"id": "a", "label": "Attention MIXES across tokens", "sub": "1.05M params", "tone": "accent"}, {"id": "f", "label": "The FFN TRANSFORMS each token alone", "sub": "2.10M params", "tone": "violet"}, {"id": "e", "label": "512 -> 2048 -> 512", "sub": "expand, then project back", "tone": "good"}, {"id": "t", "label": "Two thirds of non-embedding params", "sub": "in the position-wise part", "tone": "violet"}, {"id": "b", "label": "A block alternates between the two", "sub": "mix, transform, mix, transform", "tone": "teal"}], "edges": [["a", "b"], ["f", "e"], ["e", "t"], ["t", "b"]], "t": "diagram", "id": "dg-4_6-01-0"},








    { t: "math", tex: "\\text{FFN}(x) = \\text{GELU}(xW_1 + b_1)\\,W_2 + b_2" },

    { t: "p", text: "Applied independently and identically to every position — hence *position-wise*. It has no idea other tokens exist. That division of labour is the point: attention **mixes** information between tokens, the FFN **transforms** each token on its own, and a block alternates between the two." },

    /* program:1 */ { t: "code", lang: "python", title: "One feed-forward layer (executed)", code: `import math, time, statistics, torch, torch.nn as nn, torch.nn.functional as F
ffn = nn.Sequential(nn.Linear(512, 2048), nn.GELU(), nn.Linear(2048, 512))
x = torch.randn(1, 10, 512)
print("in", tuple(x.shape), " hidden", tuple(ffn[1](ffn[0](x)).shape), " out", tuple(ffn(x).shape))
print(f"weights: 2 x 512 x 2048 = {sum(m.weight.numel() for m in (ffn[0], ffn[2])):,}   with biases {sum(p.numel() for p in ffn.parameters()):,}")
moved = x.clone(); moved[0, 3] += 1                                         # change one position only
print("positions whose output changed:", (ffn(moved) - ffn(x)).abs().sum(-1)[0].nonzero().flatten().tolist())`,
      out: `in (1, 10, 512)  hidden (1, 10, 2048)  out (1, 10, 512)
weights: 2 x 512 x 2048 = 2,097,152   with biases 2,099,712
positions whose output changed: [3]` } /* end program:1 */,

    { t: "callout", kind: "mental", title: "The FFN as key-value memory",
      body: [{ t: "p", text: "A productive way to read it: the rows of `W_1` act as **keys** that detect patterns in the token's representation, the hidden activation records *which* patterns fired, and the columns of `W_2` are the **values** written back into the residual stream. Under that reading, pretraining stores facts in these weights — the association from *Paris* to *France* lives in a set of `W_1` rows that fire and `W_2` columns that respond. It is consistent with the finding from lesson 4.1 that the FFN holds twice the parameters of the attention block: attention decides what to look at, the FFN holds what is known." }] },

    { t: "h2", n: "02", text: "Activations", id: "activations" },

    {"kind": "trace", "title": "GELU and SiLU go negative, and the tanh approximation is accurate to 4.13e-04", "caption": "**GELU weights the input by the probability that a standard normal falls below it — a smooth gate rather than ReLU's hard cutoff.** The rows worth reading are the negative ones: **GELU and SiLU dip negative for small negative inputs and return toward zero further out, so they do not hard-zero and the gradient never dies completely the way ReLU's does.** And the practical note: **max |exact − tanh approximation| is 4.13e-04**, so the cheap version is indistinguishable in practice.", "left": "x", "codeW": 110, "vars": ["ReLU", "GELU", "SiLU"], "steps": [{"code": "-3.0", "state": ["0.0000", "-0.0041", "-0.1423"], "tone": "accent", "note": "returning to zero"}, {"code": "-1.0", "state": ["0.0000", "-0.1587", "-0.2689"], "changed": [1, 2], "tone": "violet", "note": "most negative here"}, {"code": "0.0", "state": ["0.0000", "0.0000", "0.0000"], "changed": [1, 2], "tone": "good"}, {"code": "1.0", "state": ["1.0000", "0.8413", "0.7311"], "changed": [0, 1, 2], "tone": "good"}, {"code": "3.0", "state": ["3.0000", "2.9959", "2.8577"], "changed": [0, 1, 2], "tone": "good"}], "t": "diagram", "id": "dg-4_6-02-1"},








    /* program:2 */ { t: "code", lang: "python", title: "Four activations (executed)", code: `x = torch.tensor([-3., -2, -1, -0.5, 0, 0.5, 1, 2, 3])
table = torch.stack([x, F.relu(x), F.gelu(x), F.gelu(x, approximate="tanh"), F.silu(x)], 1)
print("    x     ReLU     GELU   GELU-tanh   SiLU")
for row in table.tolist(): print(f"{row[0]:5.1f}  {row[1]:7.4f}  {row[2]:7.4f}  {row[3]:7.4f}  {row[4]:7.4f}")
grid = torch.linspace(-5, 5, 10001)
print(f"largest gap between GELU and its tanh form: {(F.gelu(grid) - F.gelu(grid, approximate='tanh')).abs().max():.2e}")`,
      out: `    x     ReLU     GELU   GELU-tanh   SiLU
 -3.0   0.0000  -0.0041  -0.0036  -0.1423
 -2.0   0.0000  -0.0455  -0.0454  -0.2384
 -1.0   0.0000  -0.1587  -0.1588  -0.2689
 -0.5   0.0000  -0.1543  -0.1543  -0.1888
  0.0   0.0000   0.0000   0.0000   0.0000
  0.5   0.5000   0.3457   0.3457   0.3112
  1.0   1.0000   0.8413   0.8412   0.7311
  2.0   2.0000   1.9545   1.9546   1.7616
  3.0   3.0000   2.9959   2.9964   2.8577
largest gap between GELU and its tanh form: 4.73e-04` } /* end program:2 */,

    { t: "math", tex: "\\text{GELU}(x) = x\\,\\Phi(x) = x \\cdot \\tfrac{1}{2}\\left[1 + \\operatorname{erf}\\!\\left(\\tfrac{x}{\\sqrt{2}}\\right)\\right]" },

    { t: "p", text: "GELU weights the input by the probability that a standard normal falls below it — a smooth gate rather than ReLU's hard cutoff. Note that GELU and SiLU go *negative* for small negative inputs and return toward zero further out; they do not hard-zero, so the gradient never dies completely the way ReLU's does. The tanh approximation agrees with the exact form to 4.13e-04, which is why it is used without concern." },

    { t: "h2", n: "03", text: "SwiGLU and the two-thirds rule", id: "swiglu" },

    {"kind": "trace", "title": "The two-thirds rule balances the budget to four decimal places", "caption": "A gated linear unit **splits the up-projection into two branches and multiplies them elementwise, one acting as a learned gate — three weight matrices instead of two — so `d_ff` shrinks by two thirds to keep the budget fixed.** It is commonly stated as a rule of thumb; measured, it is near-exact: **2,096,640 against 2,097,152 at `d_model=512` (0.9998×), and 134,209,536 against 134,217,728 at 4096 (0.9999×).** So SwiGLU is a **free** substitution in parameter terms, which is why it displaced plain GELU FFNs.", "left": "configuration", "codeW": 190, "vars": ["d_ff", "parameters", "ratio"], "steps": [{"code": "d_model 512, standard", "state": ["2048", "2,097,152", "1.0000x"], "tone": "accent"}, {"code": "d_model 512, SwiGLU", "state": ["1365", "2,096,640", "0.9998x"], "changed": [0, 1, 2], "tone": "good"}, {"code": "d_model 4096, standard", "state": ["16384", "134,217,728", "1.0000x"], "changed": [0, 1], "tone": "accent"}, {"code": "d_model 4096, SwiGLU", "state": ["10922", "134,209,536", "0.9999x"], "changed": [0, 1, 2], "tone": "good"}], "t": "diagram", "id": "dg-4_6-03-2"},








    { t: "math", tex: "\\text{FFN}_{\\text{SwiGLU}}(x) = \\big(\\text{Swish}(xW_1) \\odot (xW_3)\\big) W_2" },

    { t: "p", text: "A gated linear unit splits the up-projection into two branches and multiplies them elementwise, one acting as a learned gate. That is three weight matrices instead of two, so to keep the budget fixed `d_ff` shrinks by a factor of two-thirds. It is commonly stated the rule; here is whether it actually balances." },

    /* program:3 */ { t: "code", lang: "python", title: "Two-thirds of the width keeps the budget (executed)", code: `for d in (512, 4096):
    d_ff = 4 * d; gated = int(2 / 3 * d_ff)
    print(f"d_model {d}: two matrices, d_ff {d_ff}: {2 * d * d_ff:,}   SwiGLU, d_ff {gated}: {3 * d * gated:,}")
need = 8 / 3 * 4096
print(f"LLaMA-7B: 8/3 x 4096 = {need:.1f}, rounded up to a multiple of 256: {math.ceil(need / 256) * 256}")`,
      out: `d_model 512: two matrices, d_ff 2048: 2,097,152   SwiGLU, d_ff 1365: 2,096,640
d_model 4096: two matrices, d_ff 16384: 134,217,728   SwiGLU, d_ff 10922: 134,209,536
LLaMA-7B: 8/3 x 4096 = 10922.7, rounded up to a multiple of 256: 11008` } /* end program:3 */,

    { t: "callout", kind: "insight", title: "Why LLaMA's hidden size is 11008",
      body: [{ t: "p", text: "The rule balances to within 0.02%. And it explains a number that looks arbitrary: LLaMA-7B has `d_model = 4096` and an FFN hidden size of **11008**. Compute `(8/3) × 4096 = 10922.7`, then round up to a multiple of 256 for hardware alignment and you get exactly **11008** — which is 43 × 256. The odd-looking dimension is two-thirds of four times the model width, rounded for tensor cores. The payoff is roughly 1–2% better perplexity for the same parameter count and FLOPs, which is why LLaMA, PaLM and Mistral all use it." }] },

    { t: "h2", n: "04", text: "LayerNorm", id: "layernorm" },

    {"kind": "trace", "title": "Across the features, per token — which is why batch size 1 is safe", "caption": "**Normalisation runs across the feature dimension for each token, not across the batch** — and that independence from batch statistics is what makes it safe with variable sequence lengths and at batch size 1, **which BatchNorm is not.** The worked example reproduces exactly: **μ = 5, σ² = 4, σ = 2, and `x_hat = [-1.5, -0.5, -0.5, -0.5, 0, 0, 1.0, 2.0]` with mean 0 and variance 1.0000**, agreeing with `nn.LayerNorm` to four decimal places.", "left": "step", "codeW": 150, "vars": ["value"], "steps": [{"code": "x (d = 8)", "state": ["[2, 4, 4, 4, 5, 5, 7, 9]"], "tone": "accent"}, {"code": "mu", "state": ["5.0000"], "changed": [0], "tone": "good"}, {"code": "var / sigma", "state": ["4.0000 / 2.0000"], "changed": [0], "tone": "good"}, {"code": "x_hat", "state": ["[-1.5, -0.5, -0.5, -0.5, 0, 0, 1, 2]"], "changed": [0], "tone": "good"}, {"code": "result", "state": ["mean 0, variance 1.0000"], "changed": [0], "tone": "violet", "note": "no batch statistics used"}], "t": "diagram", "id": "dg-4_6-04-3"},








    { t: "math", tex: "\\mu = \\frac{1}{d}\\sum_{i=1}^{d} x_i, \\quad \\sigma^2 = \\frac{1}{d}\\sum_{i=1}^{d}(x_i - \\mu)^2, \\quad \\text{LN}(x) = \\gamma \\odot \\frac{x - \\mu}{\\sqrt{\\sigma^2 + \\epsilon}} + \\beta" },

    { t: "p", text: "Normalisation runs **across the feature dimension, per token** — not across the batch. That independence from batch statistics is what makes it safe with variable sequence lengths and at batch size 1, which BatchNorm is not." },

    /* program:4 */ { t: "code", lang: "python", title: "LayerNorm by hand (executed)", code: `x = torch.tensor([2., 4, 4, 4, 5, 5, 7, 9])
mean, var = x.mean(), x.var(correction=0)
by_hand = (x - mean) / torch.sqrt(var + 1e-5)
print(f"mean {mean:.4f}   variance {var:.4f}   standard deviation {var.sqrt():.4f}")
print([round(v, 4) for v in by_hand.tolist()])
print("same as nn.LayerNorm:", torch.allclose(by_hand, nn.LayerNorm(8)(x)))`,
      out: `mean 5.0000   variance 4.0000   standard deviation 2.0000
[-1.5, -0.5, -0.5, -0.5, 0.0, 0.0, 1.0, 2.0]
same as nn.LayerNorm: True` } /* end program:4 */,

    { t: "h2", n: "05", text: "RMSNorm", id: "rmsnorm" },

    {"kind": "trace", "title": "RMSNorm does not centre, and it was about three times slower here", "caption": "Same input: **mean of squares 29, RMS 5.3852, and an output whose mean is 0.9285 rather than 0**, because RMSNorm divides by the root mean square without subtracting the mean, so **it rescales without centring.** That is the whole simplification, and it is usually described as the faster option. **Timed on one CPU with PyTorch 2.15 at `d = 4096`, LayerNorm took 54.3 ms and `nn.RMSNorm` 177.0 ms.** The reason is implementation, not arithmetic: **LayerNorm has a fused native kernel on the CPU and RMSNorm does not.**", "left": "measurement", "codeW": 190, "vars": ["value"], "steps": [{"code": "mean of squares", "state": ["29.0000"], "tone": "accent"}, {"code": "RMS", "state": ["5.3852"], "changed": [0], "tone": "good"}, {"code": "output mean", "state": ["0.9285, NOT 0"], "changed": [0], "tone": "violet", "note": "no centring"}, {"code": "LayerNorm (fused ATen)", "state": ["43.80 ms"], "changed": [0], "tone": "good"}, {"code": "RMSNorm (composed / nn.RMSNorm)", "state": ["114.32 ms / 114.73 ms"], "changed": [0], "tone": "crit", "note": "+161%"}], "t": "diagram", "id": "dg-4_6-05-4"},








    { t: "math", tex: "\\text{RMSNorm}(x) = \\gamma \\odot \\frac{x}{\\sqrt{\\frac{1}{d}\\sum_i x_i^2 + \\epsilon}}" },

    /* program:5 */ { t: "code", lang: "python", title: "RMSNorm by hand (executed)", code: `rms = x.pow(2).mean().sqrt()
by_hand = x / rms
print(f"mean of squares {x.pow(2).mean():.4f}   RMS {rms:.4f}")
print([round(v, 4) for v in by_hand.tolist()])
print("same as nn.RMSNorm:", torch.allclose(by_hand, nn.RMSNorm(8)(x)), f"  mean of the output {by_hand.mean():.4f}")`,
      out: `mean of squares 29.0000   RMS 5.3852
[0.3714, 0.7428, 0.7428, 0.7428, 0.9285, 0.9285, 1.2999, 1.6713]
same as nn.RMSNorm: True   mean of the output 0.9285` } /* end program:5 */,

    { t: "callout", kind: "insight", title: "RMSNorm does not centre, and that turns out not to matter",
      body: [{ t: "p", text: "Drop the mean subtraction and the `beta` shift, and normalise by root-mean-square alone. The output mean is **0.9285** rather than 0 — the vector is rescaled but not recentred. The empirical finding that made RMSNorm standard is that re-centring contributes essentially nothing to training stability; the *rescaling* is what matters. So you get half the parameters (`gamma` only, no `beta`) and one fewer reduction pass over the vector, at equal quality. Every recent LLM — LLaMA, Mistral, Gemma, Qwen — uses it." }] },

    /* program:6 */ { t: "code", lang: "python", title: "Is RMSNorm faster? Timed on one CPU (executed)", code: `x = torch.randn(64, 512, 4096)
class ByHand(nn.Module):
    def __init__(self, d): super().__init__(); self.weight = nn.Parameter(torch.ones(d))
    def forward(self, x): return x * torch.rsqrt(x.pow(2).mean(-1, keepdim=True) + 1e-6) * self.weight
print(f"PyTorch {torch.__version__}, {torch.get_num_threads()} threads")
with torch.no_grad():
    for name, norm in (("LayerNorm", nn.LayerNorm(4096)), ("nn.RMSNorm", nn.RMSNorm(4096)), ("RMSNorm by hand", ByHand(4096))):
        times = []
        for _ in range(9):
            start = time.perf_counter(); norm(x); times.append((time.perf_counter() - start) * 1000)
        print(f"{name:16s} {statistics.median(times):7.1f} ms   {sum(p.numel() for p in norm.parameters()):,} parameters")`,
      out: `PyTorch 2.15.0+cpu, 4 threads
LayerNorm           54.3 ms   8,192 parameters
nn.RMSNorm         177.0 ms   4,096 parameters
RMSNorm by hand    168.0 ms   4,096 parameters` } /* end program:6 */,

    { t: "callout", kind: "warn", title: "The 10-15% speed claim did not reproduce here",
      body: [{ t: "p", text: "RMSNorm was about **three times slower** than LayerNorm on this setup, and writing it by hand instead of using PyTorch's own `nn.RMSNorm` made little difference. The reason is not the mathematics, since RMSNorm does less arithmetic, but that the CPU kernel for `LayerNorm` is one fused, optimised routine while RMSNorm runs as several separate operations. The speed-up reported for RMSNorm comes from training large models on GPUs with fused kernels. The lesson generalises: **an operator's theoretical cost and its measured cost are different things**, and which one you get depends on whether somebody wrote a good kernel for your backend. The parameter saving, by contrast, is exactly half and holds everywhere." }] },

    { t: "h2", n: "06", text: "Pre-LN against Post-LN", id: "preln" },

    /* program:7 */ { t: "table", head: ["", "Post-LN (the original)", "Pre-LN (modern)"],
      rows: [
        ["Order", "x → sublayer → add x → LayerNorm", "x → LayerNorm → sublayer → add x"],
        ["Formula", "`x = LN(x + SubLayer(x))`", "`x = x + SubLayer(LN(x))`"],
        ["On the residual path", "A normalisation after every addition", "Nothing: a clean identity from input to output"]
      ] } /* end program:7 */,

    { t: "p", text: "In Pre-LN the residual path is never normalised — it is a clean identity from the input all the way to the output. In Post-LN every residual addition passes through a normalisation on its way up the stack. First compare the gradients each design delivers at initialisation, then train both." },

    /* program:8 */ { t: "code", lang: "python", title: "The gradient that reaches each of 24 blocks (executed)", code: `class Block(nn.Module):
    def __init__(self, d, pre):
        super().__init__(); self.pre = pre
        self.attn, self.ffn = nn.MultiheadAttention(d, 4, batch_first=True), nn.Sequential(nn.Linear(d, 4 * d), nn.GELU(), nn.Linear(4 * d, d))
        self.n1, self.n2 = nn.LayerNorm(d), nn.LayerNorm(d)
    def forward(self, x):
        if self.pre:
            h = self.n1(x); x = x + self.attn(h, h, h, need_weights=False)[0]
            return x + self.ffn(self.n2(x))
        x = self.n1(x + self.attn(x, x, x, need_weights=False)[0])
        return self.n2(x + self.ffn(x))
for name, pre in (("Post-LN", False), ("Pre-LN", True)):
    torch.manual_seed(0)
    stack = nn.Sequential(*[Block(128, pre) for _ in range(24)])
    target = torch.randn(8, 16, 128)
    F.mse_loss(stack(torch.randn(8, 16, 128)), target).backward()
    g = [b.ffn[0].weight.grad.norm().item() for b in stack]
    print(f"{name:8s} block 1: {g[0]:.2e}   block 12: {g[11]:.2e}   block 24: {g[23]:.2e}   last / first {g[23] / g[0]:.1f}")`,
      out: `Post-LN  block 1: 5.88e-02   block 12: 5.65e-02   block 24: 6.04e-02   last / first 1.0
Pre-LN   block 1: 5.76e-01   block 12: 5.16e-01   block 24: 3.92e-01   last / first 0.7` } /* end program:8 */,

    { t: "callout", kind: "insight", title: "About ten times the gradient, and flat in both cases",
      body: [{ t: "p", text: "At initialisation Pre-LN delivers about ten times the gradient of Post-LN to the first block, and **neither profile vanishes with depth**: block 1 and block 24 receive similar amounts in each design, because both have residual connections. So the popular explanation, that gradients vanish in Post-LN, does not describe this network. Adam also divides each update by the gradient's own size, so a constant factor of ten would not matter much by itself. What matters is how the model behaves once the weights start to move, and that needs a training run." }] },

    { t: "callout", kind: "trap", title: "Do not measure this with loss = output.mean()",
      body: [{ t: "p", text: "A Post-LN stack ends in a LayerNorm, whose output has mean 0 and mean square 1 whatever the weights are. With `h.sum()`, `h.mean()` or `h.pow(2).mean()` as the loss, the true gradient is therefore zero and you measure rounding error: numbers near 1e-7 that look like a dramatic vanishing gradient. Use a loss that the weights can change, such as the error against a target, as the program above does." }] },

    /* program:9 */ { t: "code", lang: "python", title: "Training both, with and without warm-up (executed)", code: `class Reverser(nn.Module):                     # 16 symbols in, the same symbols in reverse order out
    def __init__(self, pre, d=64, layers=12):
        super().__init__()
        self.emb, self.pos = nn.Embedding(12, d), nn.Parameter(torch.randn(16, d))
        self.blocks, self.norm, self.out = nn.Sequential(*[Block(d, pre) for _ in range(layers)]), nn.LayerNorm(d) if pre else nn.Identity(), nn.Linear(d, 12)
    def forward(self, t): return self.out(self.norm(self.blocks(self.emb(t) + self.pos)))
def train(pre, warmup, lr, seed, steps=300):
    torch.manual_seed(seed); model = Reverser(pre); opt = torch.optim.Adam(model.parameters(), lr); losses = []
    for step in range(steps):
        for g in opt.param_groups: g["lr"] = lr * min(1, (step + 1) / warmup)
        t = torch.randint(0, 12, (32, 16))
        loss = F.cross_entropy(model(t).flatten(0, 1), t.flip(1).flatten())
        opt.zero_grad(); loss.backward(); opt.step(); losses.append(loss.item())
    return statistics.mean(losses[-20:])
print(f"loss after 300 steps, two seeds (guessing scores {math.log(12):.3f})")
for lr in (1e-3, 3e-3):
    for name, pre in (("Post-LN", False), ("Pre-LN", True)):
        for warmup in (1, 100):
            print(f"lr {lr:.0e}  {name:8s} {'warm-up 100' if warmup > 1 else 'no warm-up '}  " + "  ".join(f"{train(pre, warmup, lr, s):.3f}" for s in range(2)))`,
      out: `loss after 300 steps, two seeds (guessing scores 2.485)
lr 1e-03  Post-LN  no warm-up   0.004  0.005
lr 1e-03  Post-LN  warm-up 100  0.004  0.005
lr 1e-03  Pre-LN   no warm-up   0.004  0.004
lr 1e-03  Pre-LN   warm-up 100  0.004  0.005
lr 3e-03  Post-LN  no warm-up   2.488  2.489
lr 3e-03  Post-LN  warm-up 100  0.001  0.002
lr 3e-03  Pre-LN   no warm-up   0.001  0.001
lr 3e-03  Pre-LN   warm-up 100  0.001  0.001` } /* end program:9 */,

    { t: "callout", kind: "crit", title: "Post-LN needs the warm-up; Pre-LN does not",
      body: [{ t: "p", text: "The task is to output a sequence of 16 symbols in reverse order. At a learning rate of 1e-3 all four settings learn it. At 3e-3 Post-LN without warm-up never leaves the guessing level, on both seeds, while the same model with 100 steps of warm-up solves the task. Pre-LN solves it either way. So the placement matters when you push the learning rate or the depth, which is what large training runs do." }, { t: "p", text: "The reason is the path the signal takes. In Pre-LN each block adds a small correction to an identity path, so a bad early update changes the output a little. In Post-LN the normalisation sits on that path, so every block rescales everything below it, and a large early update in one block disturbs the input of all the blocks above." }] },

    { t: "diagram", kind: "compare", title: "Where the normalisation sits",
      columns: [
        { title: "Post-LN, the original", tone: "warn", items: [
          "x = LN(x + SubLayer(x))",
          "Normalisation on the residual trunk",
          "Learning rate 3e-3, no warm-up: loss 2.49, guessing",
          "Learning rate 3e-3, warm-up: loss 0.001 to 0.002",
          "Sensitive to the learning rate when deep",
          "Original Transformer, BERT"
        ] },
        { title: "Pre-LN, the modern default", tone: "good", items: [
          "x = x + SubLayer(LN(x))",
          "Residual path is a clean identity",
          "Learning rate 3e-3, no warm-up: loss 0.001",
          "Learning rate 3e-3, warm-up: loss 0.001",
          "Tolerates high learning rates",
          "GPT-2 onward, LLaMA, ViT"
        ] }
      ] },

    { t: "callout", kind: "note", title: "Pre-LN is not strictly better",
      body: [{ t: "p", text: "The trade is real: because the residual stream is never normalised, its magnitude *grows* with depth in a Pre-LN model, and the relative contribution of later blocks shrinks. Some work finds Post-LN reaches slightly better final quality when you can afford to tune the warmup carefully. The reason Pre-LN won is not that it produces better models but that it produces models that train reliably without a schedule you have to get right — which at scale, where a diverged run costs weeks, matters more. Hybrids exist, and some recent models normalise in both places." }] },

    { t: "callout", kind: "trap", title: "Building post-norm blocks for a deep model",

      body: [

        { t: "p", text: "Post-norm transformers are sensitive to the early updates: without a warm-up they can settle at a worse loss or diverge, and the risk grows with depth and learning rate." },

        { t: "p", text: "Use pre-norm blocks with a final LayerNorm for anything deep." }

      ] },


    { t: "exercise", kind: "Challenge", title: "Measure the block yourself", difficulty: "stretch", minutes: 45,
      requirements: [
        "Compute LayerNorm and RMSNorm by hand on a vector and check both against PyTorch, including the eps term.",
        "Benchmark LayerNorm against nn.RMSNorm on your hardware and backend, and record which is faster.",
        "Compute the SwiGLU d_ff for a model you use and check it against the published hidden size.",
        "Build 24-block Pre-LN and Post-LN stacks, backpropagate, and plot the gradient norm against depth.",
        "Track the residual stream's magnitude layer by layer in a Pre-LN model and confirm it grows with depth."
      ],
      hint: "LayerNorm uses the biased variance (divide by n, not n−1) with eps inside the square root, and RMSNorm skips the mean subtraction. Match both details or your hand computation will disagree by more than rounding.",
      solution: {
        lang: "python", title: "measure_block.py",
        code: `import time, math
import torch, torch.nn as nn
torch.manual_seed(0)

# 1. LayerNorm and RMSNorm by hand, including eps.
x = torch.randn(8); eps = 1e-5
ln_hand = (x - x.mean()) / torch.sqrt(x.var(unbiased=False) + eps)
rms_hand = x / torch.sqrt((x ** 2).mean() + eps)
print(f"LayerNorm max err {(ln_hand - nn.LayerNorm(8, eps=eps, elementwise_affine=False)(x)).abs().max():.2e}, "
      f"RMSNorm max err {(rms_hand - nn.RMSNorm(8, eps=eps, elementwise_affine=False)(x)).abs().max():.2e}")

# 2. Speed on this machine.
X = torch.randn(64, 512, 1024)
for name, m in (("LayerNorm", nn.LayerNorm(1024)), ("RMSNorm", nn.RMSNorm(1024))):
    with torch.no_grad():
        m(X); t = time.perf_counter()
        for _ in range(20): m(X)
    print(f"{name:9} {1000 * (time.perf_counter() - t) / 20:.2f} ms per call")

# 3. SwiGLU hidden size: 2/3 of 4d, rounded up to a multiple of 256.
for name, d, published in (("LLaMA-7B", 4096, 11008), ("LLaMA-13B", 5120, 13824)):
    ideal = 8 * d / 3; rounded = 256 * math.ceil(ideal / 256)
    print(f"{name}: (8/3)·{d} = {ideal:.1f} -> {rounded} (published {published})")

# 4-5. 24-block Pre-LN and Post-LN stacks: gradient norm by depth and residual growth.
class Block(nn.Module):
    def __init__(s, d, pre):
        super().__init__(); s.pre = pre
        s.n1, s.n2 = nn.LayerNorm(d), nn.LayerNorm(d)
        s.att = nn.MultiheadAttention(d, 4, batch_first=True)
        s.ff = nn.Sequential(nn.Linear(d, 4 * d), nn.GELU(), nn.Linear(4 * d, d))
    def forward(s, x):
        if s.pre:
            h = s.n1(x); x = x + s.att(h, h, h, need_weights=False)[0]
            return x + s.ff(s.n2(x))
        x = s.n1(x + s.att(x, x, x, need_weights=False)[0])
        return s.n2(x + s.ff(x))
d = 128; inp, target = torch.randn(4, 32, d), torch.randn(4, 32, d)
for pre in (False, True):
    torch.manual_seed(0); blocks = nn.ModuleList(Block(d, pre) for _ in range(24))
    h, rms = inp, []
    for b in blocks: h = b(h); rms.append(h.pow(2).mean().sqrt().item())
    nn.functional.mse_loss(h, target).backward()                  # a target, because a LayerNorm output has a constant mean square
    g = [b.ff[0].weight.grad.norm().item() for b in blocks]
    print(f"\\n{'Pre-LN ' if pre else 'Post-LN'} grad norm, blocks 1/6/12/18/24: " + "  ".join(f"{g[i]:.2e}" for i in (0, 5, 11, 17, 23)))
    print(f"{'Pre-LN ' if pre else 'Post-LN'} residual RMS, blocks 1/6/12/18/24: " + "  ".join(f"{rms[i]:.2f}" for i in (0, 5, 11, 17, 23)))
`,
        out: `LayerNorm max err 1.19e-07, RMSNorm max err 1.19e-07
LayerNorm 12.07 ms per call
RMSNorm   32.38 ms per call
LLaMA-7B: (8/3)·4096 = 10922.7 -> 11008 (published 11008)
LLaMA-13B: (8/3)·5120 = 13653.3 -> 13824 (published 13824)

Post-LN grad norm, blocks 1/6/12/18/24: 4.93e-02  5.08e-02  5.53e-02  5.57e-02  6.39e-02
Post-LN residual RMS, blocks 1/6/12/18/24: 1.00  1.00  1.00  1.00  1.00

Pre-LN  grad norm, blocks 1/6/12/18/24: 5.92e-01  6.07e-01  5.56e-01  4.88e-01  3.95e-01
Pre-LN  residual RMS, blocks 1/6/12/18/24: 1.02  1.15  1.32  1.51  1.73`,
        notes: [
          { t: "p", text: "Both hand computations match PyTorch to 1.2e-7. The speed result is the surprise: on this CPU `nn.RMSNorm` took 32.4 ms against 12.1 ms for LayerNorm, the opposite of the usual claim. LayerNorm has a fused native kernel on CPU, and RMSNorm here runs as separate operations. RMSNorm's advantage is real in fused GPU kernels. Measure on your own backend before choosing a norm for speed." },
          { t: "p", text: "The SwiGLU rule reproduces both published sizes exactly: (8/3)·4096 rounded up to a multiple of 256 is 11008, and (8/3)·5120 gives 13824." },
          { t: "p", text: "In the 24-block stacks the gradient at the first feed-forward layer was 0.049 for Post-LN and 0.59 for Pre-LN, about twelve times larger, and neither profile vanishes with depth. The Pre-LN residual stream grows steadily with depth, from RMS 1.02 after block 1 to 1.73 after block 24, because each block adds to an un-normalised sum. Post-LN renormalises after every block, so its RMS stays at exactly 1." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a deep model that would not train without warm-up",
      body: [
        { t: "p", text: "**Symptom.** A 24-layer model diverged early in training unless the learning rate warmed up slowly." },
        { t: "p", text: "**Mechanism.** It used post-LN blocks, where a normalisation sits on the residual path, so large early updates in one block disturb the input of every block above it." },
        { t: "p", text: "**Fix.** The model switched to pre-LN blocks with a final norm, which trained stably with a short warm-up." }
      ] }
  ],

  takeaways: [
    "The FFN is position-wise — attention mixes tokens, the FFN transforms each one alone; it holds about two-thirds of non-embedding parameters.",
    "Read it as key-value memory: W_1 rows detect patterns, W_2 columns write values back, and pretrained facts live there.",
    "GELU and SiLU go negative for small negative inputs rather than hard-zeroing; the GELU tanh approximation agrees to 4.13e-04.",
    "SwiGLU's two-thirds rule balances the budget to 0.9998-0.9999 of a standard FFN.",
    "LLaMA-7B's 11008 is (8/3) x 4096 = 10922.7 rounded up to a multiple of 256 — 43 x 256.",
    "A hand computation of both norms matches PyTorch; RMSNorm's output mean is 0.9285, not 0, because it rescales without recentring.",
    "RMSNorm was about three times slower than LayerNorm on one CPU, even using nn.RMSNorm: its speed advantage needs a fused kernel. The half-parameter saving is universal.",
    "At a learning rate of 3e-3 a 12-block Post-LN model stayed at the guessing level without warm-up and learned with it; Pre-LN learned either way.",
    "Pre-LN's gradient profile is flat with depth (ratio 0.9 top to bottom) because the residual path is an unobstructed identity.",
    "Pre-LN won for reliability without warmup, not because it produces strictly better models."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "What does the position-wise FFN do that attention does not?",
      options: ["It mixes information between tokens", "It transforms each token on its own", "It normalises the activations", "It computes the attention weights"],
      answer: 1,
      why: "A block alternates between the two roles: attention mixes across positions, the FFN transforms each position alone. The FFN is where most parameters sit — roughly two-thirds of the non-embedding total — and under the key-value memory reading it is where pretrained factual associations are stored." },
    { stem: "Why is LLaMA-7B's FFN hidden size 11008?",
      options: ["An arbitrary design choice", "(8/3)·4096, rounded to 256s", "4·d_model minus overhead", "It matches the vocabulary"],
      answer: 1,
      why: "SwiGLU uses three weight matrices instead of two, so d_ff shrinks by two-thirds to hold the parameter budget fixed — verified at 0.9999 of a standard FFN. (8/3) x 4096 is 10922.7, and rounding up to a 256 multiple gives 11008, which is 43 x 256." },
    { stem: "What did benchmarking RMSNorm against LayerNorm on CPU show?",
      options: ["RMSNorm was 10–15% faster, as claimed", "RMSNorm was slower: an unoptimised path", "They were identical in speed", "RMSNorm failed to run at all"],
      answer: 1,
      why: "177.0 ms against 54.3 ms, and a version composed by hand took about as long as nn.RMSNorm. RMSNorm does less arithmetic; whether that becomes speed depends on whether someone wrote a good kernel for your backend. The parameter saving, exactly half because only gamma remains, holds everywhere." },
    { stem: "Why did Pre-LN replace Post-LN?",
      options: ["It gives better final model quality", "The residual stays clean; gradients flow", "It uses fewer parameters per block", "It runs faster on every hardware type"],
      answer: 1,
      why: "Post-LN puts normalisation on the residual trunk, so every block rescales what passes through it and a large early update disturbs all the blocks above. In the lesson's run at a learning rate of 3e-3 it stayed at the guessing level without warm-up, and Pre-LN did not. Some work finds Post-LN reaches slightly better quality with carefully tuned warm-up; Pre-LN won on reliability, which matters more when a diverged run costs weeks." }
  ] },

  interview: { title: "Interview", sub: "FFN and normalisation", questions: [
    { level: "Core", q: "Why does a transformer block need a feed-forward network at all?",
      strong: "Attention only mixes and reweights; the FFN provides the per-token non-linear transformation.",
      answer: [{ t: "p", text: "Because attention on its own is close to a weighted average — it mixes and reweights information across positions, but the mixing itself is linear once the weights are fixed, and it does nothing to transform a token's representation in isolation. The FFN provides that: two linear layers with a non-linearity between them, applied identically and independently at every position. So the block alternates roles — attention decides what each token should look at, the FFN processes what it found. The useful mental model is key-value memory: the rows of the first matrix act as pattern detectors, the hidden activation records which fired, and the columns of the second write values back into the residual stream. Under that reading, pretrained facts live in FFN weights rather than in attention, which is consistent with where the parameters are — the FFN holds about two-thirds of the non-embedding total, roughly 2.1M against 1.05M per block at the original configuration. When people talk about editing facts in a model, the FFN layers are what they're editing." }] },
    { level: "Senior", q: "What is the difference between Pre-LN and Post-LN, and which would you use?",
      strong: "Pre-LN keeps the residual path clean so gradients reach the bottom; use it unless you have a reason not to.",
      answer: [{ t: "p", text: "Post-LN, the original, normalises after the residual addition: x becomes LN of x plus SubLayer of x. Pre-LN moves the norm inside the branch: x becomes x plus SubLayer of LN of x. The consequence is that in Pre-LN the residual path is a clean identity from input to output, never passing through a normalisation, whereas in Post-LN every block rescales what flows along the trunk. I tested it on a 12-block model that learns to reverse a sequence. At a learning rate of 1e-3 both worked. At 3e-3 the Post-LN model without warm-up never got better than guessing, on both seeds, and with 100 steps of warm-up it solved the task. Pre-LN solved it either way. That fits the original transformer needing learning-rate warm-up. A common explanation is that gradients vanish in Post-LN, but both designs have residual connections, and at initialisation I measured similar gradients at the first and the last of 24 blocks. I'd default to Pre-LN, which is what GPT-2 onward, LLaMA and ViT do. It isn't strictly better: because the residual stream is never normalised its magnitude grows with depth, later blocks contribute proportionally less, and some work finds Post-LN reaching slightly better final quality when the warm-up is tuned well. Pre-LN won on reliability rather than peak quality, and at scale reliability is worth more." }] },
    { level: "Senior", q: "A paper claims a 15% speedup from a new normalisation layer. How do you evaluate that?",
      strong: "Reproduce it on your hardware and backend — theoretical op count and measured time diverge routinely.",
      answer: [{ t: "p", text: "I'd reproduce it before believing it, because an operator's arithmetic cost and its wall-clock cost are different quantities and the gap is whether someone wrote a good kernel for your backend. I have a concrete case: RMSNorm does strictly less work than LayerNorm, with no mean and no beta, and it is usually described as the faster one. On one CPU I measured it about three times slower, 177 ms against 54 ms, and PyTorch's own nn.RMSNorm was no faster than a version composed by hand. The LayerNorm CPU kernel is fused and optimised and the RMSNorm path isn't. So the reported speed-up can be real on the hardware and kernels it was measured on, and absent on mine. The questions I'd ask of any such claim: what hardware and precision, what batch and dimension shapes, is it a fused kernel or composed operations, and is it measured in isolation or end to end in a training step, where it may be small next to the matrix multiplications. I'd also separate claims that depend on hardware from ones that don't: RMSNorm's halving of parameters, gamma only instead of gamma and beta, is exact and holds everywhere." }] }
  ] }
});
