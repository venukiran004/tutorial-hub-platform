# %% 1 | Three tokens, given as queries, keys and values (executed)
import math, torch, torch.nn as nn, torch.nn.functional as F
torch.set_printoptions(precision=4, sci_mode=False)
tokens = ["The", "cat", "sat"]
Q = torch.tensor([[1.0, 0.5, 0.3, 0.2], [0.2, 1.0, 0.5, 0.8], [0.5, 0.3, 1.0, 0.1]])
K = torch.tensor([[0.9, 0.4, 0.2, 0.3], [0.3, 0.8, 0.6, 0.7], [0.4, 0.2, 0.9, 0.2]])
V = torch.tensor([[1.0, 0.0, 0.5, 0.2], [0.2, 0.8, 0.1, 0.9], [0.5, 0.3, 0.7, 0.4]])
print("Q, K and V each have shape", tuple(Q.shape), "= (tokens, d_k)")

# %% 2 | Scores, scaling and softmax (executed)
scores = Q @ K.T
scaled = scores / math.sqrt(Q.shape[-1])
weights = scaled.softmax(dim=-1)
for name, M in (("scores = Q K^T", scores), ("scaled by 1 / sqrt(4)", scaled), ("softmax of each row", weights)):
    print(name)
    for t, row in zip(tokens, M): print(f"  {t}  [" + ", ".join(f"{v:.4f}" for v in row) + "]")
print("row sums:", [round(v, 4) for v in weights.sum(-1).tolist()])

# %% 3 | The output: each row is a weighted average of the values (executed)
out = weights @ V
for t, row in zip(tokens, out): print(f"{t}  [" + ", ".join(f"{v:.4f}" for v in row) + "]")
print("same as PyTorch's own function:", torch.allclose(out, F.scaled_dot_product_attention(Q[None], K[None], V[None])[0]))

# %% 4 | The variance of a dot product is d_k (executed)
torch.manual_seed(0)
for d in (4, 16, 64, 256, 1024):
    dots = torch.cat([(torch.randn(20000, d) * torch.randn(20000, d)).sum(1) for _ in range(10)])
    print(f"d_k {d:4d}   variance {dots.var():8.2f}   std {dots.std():6.2f}   sqrt(d_k) {math.sqrt(d):5.2f}")

# %% 5 | Softmax as the scores spread out (executed)
print("score std   largest weight   entropy   gradient norm")
for sigma in (0.5, 1, 2, 4, 8, 16):
    p = (torch.randn(400, 64) * sigma).softmax(-1)
    entropy = -(p * p.clamp_min(1e-30).log()).sum(-1).mean()
    jacobian = torch.diag_embed(p) - p[:, :, None] * p[:, None, :]      # d softmax / d scores
    print(f"{sigma:9.1f}   {p.max(-1).values.mean():14.4f}   {entropy:7.4f}   {jacobian.flatten(1).norm(dim=1).mean():13.4f}")
print(f"entropy of a uniform row over 64 scores: {math.log(64):.4f}")

# %% 6 | An untrained layer, with and without the scaling (executed)
q, k = torch.randn(400, 32, 64), torch.randn(400, 32, 64)
raw = q @ k.transpose(1, 2)
for name, s in (("unscaled", raw), ("scaled", raw / 8)):
    p = s.softmax(-1)
    print(f"{name:9s} score std {s.std():.2f}   largest weight {p.max(-1).values.mean():.4f}   entropy {-(p * p.clamp_min(1e-30).log()).sum(-1).mean():.4f}")
print(f"entropy of a uniform row over 32 tokens: {math.log(32):.4f}")
