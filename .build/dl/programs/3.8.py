# %% hidden | hidden
import numpy as np
# %% use | hidden
The whole thing
# %% 1 | A query that matches one state (executed)
import numpy as np, torch, torch.nn.functional as F
rng = np.random.default_rng(0)
states = rng.normal(size=(4, 32)) * 2.0                          # four encoder states
context, weights = attention(states[2], states, states)
print("attention weights:", weights.round(4).tolist(), f" sum {weights.sum():.6f}")
print(f"argmax = position {weights.argmax()}   max |context - state 2| = {np.abs(context - states[2]).max():.1e}")

# %% 2 | Dot products grow with the dimension (executed)
for d in (8, 64, 512):
    s = (rng.normal(size=(20_000, d)) * rng.normal(size=(20_000, d))).sum(1)
    print(f"d_k={d:4d}: standard deviation {s.std():6.2f}, after dividing by sqrt(d_k) {(s / np.sqrt(d)).std():.3f}")

# %% 3 | What that does to the softmax (executed, averaged over 1,000 random queries against 6 keys)
def stats(scores):
    p = np.exp(scores - scores.max(1, keepdims=True)); p /= p.sum(1, keepdims=True)
    return p.max(1).mean(), -(p * np.log(p + 1e-30)).sum(1).mean()
for d in (8, 512):
    s = np.einsum("nd,nkd->nk", rng.normal(size=(1000, d)), rng.normal(size=(1000, 6, d)))
    for name, v in (("unscaled", s), ("scaled  ", s / np.sqrt(d))):
        m, e = stats(v)
        print(f"d_k={d:3d} {name}: largest weight {m:.3f}, entropy {e:.3f}   (uniform would be 0.167 and {np.log(6):.3f})")

# %% 4 | Against PyTorch's built-in (executed)
torch.manual_seed(0)
Q, K, V = (torch.randn(2, 5, 16) for _ in range(3))
mine = torch.softmax(Q @ K.transpose(-2, -1) / 16**0.5, dim=-1) @ V
print(f"max |difference| from F.scaled_dot_product_attention: {(mine - F.scaled_dot_product_attention(Q, K, V)).abs().max():.1e}")

# %% 5 | Shuffle the input and the output shuffles with it (executed)
x, perm = torch.randn(1, 6, 16), torch.tensor([3, 0, 5, 1, 4, 2])
att = lambda t: F.scaled_dot_product_attention(t, t, t)
print(f"max |attention(x)[perm] - attention(x[perm])| = {(att(x)[:, perm] - att(x[:, perm])).abs().max():.1e}")

# %% 6 | Sinusoidal encoding and the similarity of positions (executed)
def positional_encoding(n, d):
    pos, i = np.arange(n)[:, None], np.arange(0, d, 2)
    pe = np.zeros((n, d))
    pe[:, 0::2], pe[:, 1::2] = np.sin(pos / 10000**(i / d)), np.cos(pos / 10000**(i / d))
    return pe
pe = positional_encoding(64, 32); norms = np.linalg.norm(pe, axis=1)
print(f"shape {pe.shape}, {len(np.unique(pe.round(9), axis=0))} distinct rows, every row has length {norms.min():.4f} to {norms.max():.4f}")
for k in (1, 2, 4, 8, 16, 32):
    print(f"positions 0 and {k:2d}: cosine {pe[0] @ pe[k] / norms[0] / norms[k]:+.4f}")
