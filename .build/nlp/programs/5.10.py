# %% 1 | Total and active parameters of one layer (executed)
import math, torch, torch.nn as nn, torch.nn.functional as F
dense = 2 * 512 * 2048
print(f"one dense feed-forward layer: {dense:,}")
for n in (1, 2, 8, 16, 64, 128): print(f"{n:3d} experts: {n * dense:>11,} stored, {min(n, 2) * dense:>9,} used per token, {n / min(n, 2):4.0f}x more stored than used")
from transformers import MixtralConfig, MixtralForCausalLM
with torch.device("meta"): m = MixtralForCausalLM(MixtralConfig())
size = sum(p.numel() for p in m.parameters()); experts = sum(p.numel() for n, p in m.named_parameters() if "experts" in n)
print(f"Mixtral 8x7B: {size / 1e9:.1f}B parameters, {experts / 1e9:.1f}B of them experts; active per token {(size - experts * 6 / 8) / 1e9:.1f}B")

# %% use
token-choice top-k routing
# %% after:token-choice top-k routing | A whole layer (executed)
class MoELayer(nn.Module):
    def __init__(self, d_model, d_ff, num_experts=8, top_k=2):
        super().__init__()
        self.experts = nn.ModuleList(nn.Sequential(nn.Linear(d_model, d_ff), nn.GELU(), nn.Linear(d_ff, d_model)) for _ in range(num_experts))
        self.router = Router(d_model, num_experts, top_k)
    def forward(self, x):
        scores, indices = self.router(x); out = torch.zeros_like(x)
        for e, expert in enumerate(self.experts):
            chosen = indices == e                                         # (batch, seq, top_k)
            here = chosen.any(-1)
            if here.any(): out[here] += expert(x[here]) * scores[chosen].unsqueeze(-1)
        return out
torch.manual_seed(0)
layer = MoELayer(64, 256); x = torch.randn(2, 10, 64); scores, indices = layer.router(x)
print("input", tuple(x.shape), "-> output", tuple(layer(x).shape), f"  {sum(p.numel() for p in layer.parameters()):,} parameters")
print("first token goes to experts", indices[0, 0].tolist(), "with weights", [round(v, 4) for v in scores[0, 0].tolist()])

# %% 2 | Eight kinds of input, eight experts, no balancing (executed)
def train(alpha, steps=600):
    torch.manual_seed(0)
    layer = MoELayer(32, 64, num_experts=8, top_k=1)
    centres, rule = torch.randn(8, 32) * 1.5, torch.randn(8, 32, 32) / 6          # each kind of input has its own rule
    opt = torch.optim.Adam(layer.parameters(), lr=1e-3)
    for step in range(steps):
        kind = torch.randint(0, 8, (512,)); x = centres[kind] + torch.randn(512, 32)
        y = torch.einsum("nd,nde->ne", x, rule[kind])
        probs = layer.router.gate(x).softmax(-1); best, pick = probs.max(-1)
        out = torch.zeros_like(x)
        for e, expert in enumerate(layer.experts):
            here = pick == e
            if here.any(): out[here] = expert(x[here]) * best[here, None]          # multiplying by p is what trains the router
        share = F.one_hot(pick, 8).float().mean(0)
        balance = 8 * (share * probs.mean(0)).sum()
        loss = F.mse_loss(out, y)
        opt.zero_grad(); (loss + alpha * balance).backward(); opt.step()
        if step in (0, 100, 300, steps - 1): print(f"step {step:3d}   share of inputs per expert: " + "  ".join(f"{s:4.0%}" for s in share))
    print(f"task loss {loss.item():.4f}   entropy of the shares {-(share * share.clamp_min(1e-9).log()).sum():.3f} of at most {math.log(8):.3f}")
train(alpha=0)

# %% 3 | The same run with the balancing loss (executed)
train(alpha=0.3)

# %% 4 | What the balancing loss is worth at each extreme (executed)
for n in (8, 64):
    even, one = torch.full((n,), 1 / n), torch.eye(n)[0]
    print(f"{n} experts: evenly used {n * (even * even).sum():.1f}   everything to one expert {n * (one * one).sum():.1f}")

# %% 5 | Memory for all the experts, compute for two (executed)
one = 3 * 4096 * 14336 * 2 / 1e9
print(f"one expert in one layer {one:.2f} GB; all 8 in 32 layers {one * 8 * 32:.1f} GB; the 2 used per token {one * 2 * 32:.1f} GB")
