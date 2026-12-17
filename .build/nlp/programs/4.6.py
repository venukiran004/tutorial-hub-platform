# %% 1 | One feed-forward layer (executed)
import math, time, statistics, torch, torch.nn as nn, torch.nn.functional as F
ffn = nn.Sequential(nn.Linear(512, 2048), nn.GELU(), nn.Linear(2048, 512))
x = torch.randn(1, 10, 512)
print("in", tuple(x.shape), " hidden", tuple(ffn[1](ffn[0](x)).shape), " out", tuple(ffn(x).shape))
print(f"weights: 2 x 512 x 2048 = {sum(m.weight.numel() for m in (ffn[0], ffn[2])):,}   with biases {sum(p.numel() for p in ffn.parameters()):,}")
moved = x.clone(); moved[0, 3] += 1                                         # change one position only
print("positions whose output changed:", (ffn(moved) - ffn(x)).abs().sum(-1)[0].nonzero().flatten().tolist())

# %% 2 | Four activations (executed)
x = torch.tensor([-3., -2, -1, -0.5, 0, 0.5, 1, 2, 3])
table = torch.stack([x, F.relu(x), F.gelu(x), F.gelu(x, approximate="tanh"), F.silu(x)], 1)
print("    x     ReLU     GELU   GELU-tanh   SiLU")
for row in table.tolist(): print(f"{row[0]:5.1f}  {row[1]:7.4f}  {row[2]:7.4f}  {row[3]:7.4f}  {row[4]:7.4f}")
grid = torch.linspace(-5, 5, 10001)
print(f"largest gap between GELU and its tanh form: {(F.gelu(grid) - F.gelu(grid, approximate='tanh')).abs().max():.2e}")

# %% 3 | Two-thirds of the width keeps the budget (executed)
for d in (512, 4096):
    d_ff = 4 * d; gated = int(2 / 3 * d_ff)
    print(f"d_model {d}: two matrices, d_ff {d_ff}: {2 * d * d_ff:,}   SwiGLU, d_ff {gated}: {3 * d * gated:,}")
need = 8 / 3 * 4096
print(f"LLaMA-7B: 8/3 x 4096 = {need:.1f}, rounded up to a multiple of 256: {math.ceil(need / 256) * 256}")

# %% 4 | LayerNorm by hand (executed)
x = torch.tensor([2., 4, 4, 4, 5, 5, 7, 9])
mean, var = x.mean(), x.var(correction=0)
by_hand = (x - mean) / torch.sqrt(var + 1e-5)
print(f"mean {mean:.4f}   variance {var:.4f}   standard deviation {var.sqrt():.4f}")
print([round(v, 4) for v in by_hand.tolist()])
print("same as nn.LayerNorm:", torch.allclose(by_hand, nn.LayerNorm(8)(x)))

# %% 5 | RMSNorm by hand (executed)
rms = x.pow(2).mean().sqrt()
by_hand = x / rms
print(f"mean of squares {x.pow(2).mean():.4f}   RMS {rms:.4f}")
print([round(v, 4) for v in by_hand.tolist()])
print("same as nn.RMSNorm:", torch.allclose(by_hand, nn.RMSNorm(8)(x)), f"  mean of the output {by_hand.mean():.4f}")

# %% 6 | Is RMSNorm faster? Timed on one CPU (executed)
x = torch.randn(64, 512, 4096)
class ByHand(nn.Module):
    def __init__(self, d): super().__init__(); self.weight = nn.Parameter(torch.ones(d))
    def forward(self, x): return x * torch.rsqrt(x.pow(2).mean(-1, keepdim=True) + 1e-6) * self.weight
print(f"PyTorch {torch.__version__}, {torch.get_num_threads()} threads")
with torch.no_grad():
    for name, norm in (("LayerNorm", nn.LayerNorm(4096)), ("nn.RMSNorm", nn.RMSNorm(4096)), ("RMSNorm by hand", ByHand(4096))):
        times = []
        for _ in range(9):
            start = time.perf_counter(); norm(x); times.append((time.perf_counter() - start) * 1000)
        print(f"{name:16s} {statistics.median(times):7.1f} ms   {sum(p.numel() for p in norm.parameters()):,} parameters")

# %% 7 | table
[["", "Post-LN (the original)", "Pre-LN (modern)"], ["Order", "x → sublayer → add x → LayerNorm", "x → LayerNorm → sublayer → add x"], ["Formula", "`x = LN(x + SubLayer(x))`", "`x = x + SubLayer(LN(x))`"], ["On the residual path", "A normalisation after every addition", "Nothing: a clean identity from input to output"]]

# %% 8 | The gradient that reaches each of 24 blocks (executed)
class Block(nn.Module):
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
    print(f"{name:8s} block 1: {g[0]:.2e}   block 12: {g[11]:.2e}   block 24: {g[23]:.2e}   last / first {g[23] / g[0]:.1f}")

# %% 9 | Training both, with and without warm-up (executed)
class Reverser(nn.Module):                     # 16 symbols in, the same symbols in reverse order out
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
            print(f"lr {lr:.0e}  {name:8s} {'warm-up 100' if warmup > 1 else 'no warm-up '}  " + "  ".join(f"{train(pre, warmup, lr, s):.3f}" for s in range(2)))
