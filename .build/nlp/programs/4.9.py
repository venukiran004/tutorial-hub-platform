# %% 1 | Shuffle the tokens and the outputs shuffle with them (executed)
import math, torch, torch.nn as nn, torch.nn.functional as F
torch.manual_seed(0)
X = torch.randn(6, 32); WQ, WK, WV = (torch.randn(32, 32) / 32 ** 0.5 for _ in range(3))
attend = lambda X: ((X @ WQ) @ (X @ WK).T / math.sqrt(32)).softmax(-1) @ (X @ WV)
order = torch.randperm(6)
print("new order", order.tolist())
print(f"largest difference between attention of the shuffled input and the shuffled output: {(attend(X[order]) - attend(X)[order]).abs().max():.1e}")

# %% 2 | Sinusoidal encoding with d = 4 (executed)
w = [10000 ** (-2 * i / 4) for i in range(2)]
print("frequencies", w)
for pos in range(3): print(f"position {pos}:", [round(f(pos * wi), 3) for wi in w for f in (math.sin, math.cos)])

# %% 3 | Two vectors, rotated by their positions (executed)
def rotate(v, angle):
    c, s = math.cos(angle), math.sin(angle)
    return (c * v[0] - s * v[1], s * v[0] + c * v[1])
q, k = rotate((1, 0), 2), rotate((1, 0), 5)                      # positions 2 and 5
print(f"q at position 2: ({q[0]:.4f}, {q[1]:.4f})   k at position 5: ({k[0]:.4f}, {k[1]:.4f})")
print(f"dot product {q[0] * k[0] + q[1] * k[1]:.4f}   cos(2 - 5) = {math.cos(-3):.4f}")

# %% use
The rotate_half implementation used in LLaMA and HuggingFace
# %% 4 | 64 dimensions: the score depends on the distance only (executed)
d = 64; freqs = 10000 ** (-torch.arange(0, d, 2, dtype=torch.float64) / d)
def rope(x, pos):
    angle = torch.as_tensor(pos, dtype=torch.float64)[..., None] * freqs; angle = torch.cat([angle, angle], -1)
    return apply_rope(x, angle.cos(), angle.sin())
q, k = torch.randn(2, d, dtype=torch.float64)
score = lambda m, n: (rope(q, m) @ rope(k, n)).item()
for m in (0, 10, 100, 5000): print(f"positions {m} and {m + 3}: {score(m, m + 3):.6f}")
print("other distances:", {gap: round(score(0, gap), 4) for gap in (0, 1, 2, 5, 10)})

# %% 5 | Does the score fade with distance? (executed)
far = [0, 1, 8, 64, 512, 2048]
Qs, Ks = torch.randn(2, 4000, d, dtype=torch.float64)
print("distance   q = k, share of distance 0   random q and k, mean |score|")
for gap in far:
    there = torch.full((4000,), gap)
    aligned = (Qs * rope(Qs, there)).sum(-1).mean() / (Qs * Qs).sum(-1).mean()
    random = (Qs * rope(Ks, there)).sum(-1).abs().mean()
    print(f"{gap:8d}   {aligned:26.4f}   {random:28.2f}")

# %% 6 | ALiBi slopes and one row of its bias (executed)
for H in (8, 16):
    print(f"{H} heads:", [round(2 ** (-8 * h / H), 5) for h in range(1, H + 1)][:8])
print("slope 0.5, query at position 4, bias on keys 0 to 4:", [-0.5 * abs(4 - j) for j in range(5)])

# %% 7 | Stretching a model trained on 2,048 positions to 8,192 (executed)
L, new = 2048, 8192; s = new / L
print(f"position interpolation: position {new - 1} is treated as {(new - 1) / s:.2f}")
d = 128; base = 10000 * s ** (d / (d - 2))
print(f"NTK-aware scaling: base 10000 becomes {base:.1f}")
for i in (0, 16, 32, 63):
    before, after = 10000 ** (-2 * i / d), base ** (-2 * i / d)
    print(f"  pair {i:2d}: frequency {before:.3e} -> {after:.3e}   ({after / before:.2f} of before)")
