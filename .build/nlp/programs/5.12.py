# %% 1 | The cache at one million tokens (executed)
import math, torch
def cache_gb(tokens, kv_heads, layers=32, d_head=128): return 2 * layers * tokens * kv_heads * d_head * 2 / 1e9
for name, kv in (("every head its own (MHA)", 32), ("8 groups (GQA)", 8)): print(f"{name:25s} {cache_gb(1_000_000, kv):6.1f} GB")

# %% 2 | The same cache around a ring (executed)
for n in (1, 2, 4, 8, 16, 64):
    each = cache_gb(1_000_000 // n, 32); print(f"{n:2d} devices: {1_000_000 // n:>9,} tokens and {each:6.1f} GB each   fits in 80 GB: {each < 80}")

# %% 3 | Four blocks of keys, one after another (executed)
torch.manual_seed(0)
Q, K, V = torch.randn(64, 32), torch.randn(64, 32), torch.randn(64, 32)
full = (Q @ K.T / math.sqrt(32)).softmax(-1) @ V
m, l, O = torch.full((64, 1), -torch.inf), torch.zeros(64, 1), torch.zeros(64, 32)
for device in range(4):                                               # each device holds 16 of the 64 keys and values
    Kb, Vb = K[16 * device:16 * device + 16], V[16 * device:16 * device + 16]
    s = Q @ Kb.T / math.sqrt(32)
    m_new = torch.maximum(m, s.max(-1, keepdim=True).values); fix = torch.exp(m - m_new); p = torch.exp(s - m_new)
    l, O, m = fix * l + p.sum(-1, keepdim=True), fix * O + p @ Vb, m_new
    print(f"after block {device}: first output value {(O / l)[0, 0]:+.4f}")
print(f"full attention:      first output value {full[0, 0]:+.4f}   largest difference anywhere {(O / l - full).abs().max():.1e}")

# %% 4 | How far a 4,096-token window reaches (executed)
for layers in (1, 4, 8, 16, 32): print(f"{layers:2d} layers: {layers * 4096:>7,} tokens of reach")
for n in (8192, 32768, 131072): print(f"{n:>7,} tokens: full attention {n * n:.2e} scores, window {n * 4096:.2e}, {n // 4096}x fewer")

# %% 5 | Training memory for 7B and 70B parameters (executed)
for b in (7, 70):
    parts = {"weights": 2 * b, "gradients": 2 * b, "Adam moments": 8 * b, "32-bit master copy": 4 * b}
    print(f"{b}B: " + " + ".join(f"{k} {v}" for k, v in parts.items()) + f" = {sum(parts.values())} GB")
