# %% 0 | hidden
import numpy as np
np.set_printoptions(precision=4, suppress=True)
words = ["the", "cat", "sat", "on", "mat", "<eos>"]
E = np.array([[1, 0, 1, 0], [0, 1, 1, 0], [1, 1, 0, 0], [0, 0, 1, 1], [1, 0, 0, 1], [0, 1, 0, 1]], float)
X = E[[0, 1, 2]] + np.array([[np.sin(p), np.cos(p), np.sin(p / 100), np.cos(p / 100)] for p in range(3)])
def softmax(s):
    e = np.exp(s - s.max(-1, keepdims=True)); return e / e.sum(-1, keepdims=True)
# %% 1 | Add the input back (executed)
A = softmax(np.where(np.tril(np.ones((3, 3))) == 1, X @ X.T / 2, -np.inf))      # the first version of attention in lesson 6.2
z, attn = X[2], (A @ X)[2]
r = z + attn
print("sat      ", z); print("attention", attn); print("sum      ", r)

# %% 2 | LayerNorm (executed)
def layernorm(x): return (x - x.mean()) / x.std()
n = layernorm(r)
print(f"mean {r.mean():.4f}   variance {r.var():.4f}   standard deviation {r.std():.4f}")
print("normalised", n)

# %% 3 | The feed-forward step (executed)
before = n + 0.5                        # W1 = identity, b1 = 0.5
ffn = np.maximum(before, 0)             # ReLU, then W2 = identity
print("before ReLU", before); print("after ReLU ", ffn)

# %% 4 | Second residual, second LayerNorm (executed)
r2 = n + ffn
h = layernorm(r2)
print("sum       ", r2)
print(f"mean {r2.mean():.4f}   variance {r2.var():.4f}   standard deviation {r2.std():.4f}")
print("normalised", h)

# %% 5 | One score per word (executed)
logits = E @ h                          # the embedding table, used the other way round
for w, e, l in zip(words, E, logits): print(f"{w:6s} {e.astype(int)} . h = {l:+.4f}")

# %% 6 | Softmax over the vocabulary (executed)
p = softmax(logits)
for i in np.argsort(-p): print(f"{words[i]:6s} {p[i]:.4f}")
print(f"sum {p.sum():.4f}")

# %% 7 | The scores come in opposite pairs (executed)
pairs = (("the", "<eos>"), ("sat", "on"), ("cat", "mat"))
at = words.index
for a, b in pairs: print(f"{a} {logits[at(a)]:+.4f}   {b} {logits[at(b)]:+.4f}   sum {abs(logits[at(a)] + logits[at(b)]):.6f}")

# %% 8 | Why: every pair of embeddings adds up to ones (executed)
for a, b in pairs: print(a, "+", b, "=", (E[at(a)] + E[at(b)]).astype(int))
print(f"sum of h after LayerNorm: {abs(h.sum()):.6f}")
