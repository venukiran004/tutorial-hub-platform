# %% 0 | hidden
import numpy as np
np.set_printoptions(precision=3, suppress=True)
words = ["the", "cat", "sat", "on", "mat", "<eos>"]
def softmax(s):
    e = np.exp(s - s.max(-1, keepdims=True)); return e / e.sum(-1, keepdims=True)
# %% use
The reproduction script, run unmodified
# %% 1 | Where 'sat' looks, under three sets of weights (executed)
def attend(W_Q, W_K):
    S = (X @ W_Q) @ (X @ W_K).T / np.sqrt(W_Q.shape[1])
    return softmax(np.where(np.tril(np.ones((3, 3))) == 1, S, -np.inf))
I = np.eye(4)
small_Q, small_K = I[:, :2], I[:, [1, 0]]                  # the 4 x 2 matrices of lesson 6.2
print("                             the    cat    sat")
for name, A_ in (("identity (6.1)", attend(I, I)), ("4 x 2 projections (6.2)", attend(small_Q, small_K)), ("this lesson's weights", attend(WQ, WK))):
    print(f"{name:26s}", "  ".join(f"{v:.3f}" for v in A_[2]))

# %% after:The reproduction script, run unmodified | Queries and keys (executed)
print("Q\n", Q); print("K\n", K)

# %% 2 | Scores, scaling, mask and softmax (executed)
print("raw scores\n", Q @ K.T)
print("divided by 2\n", Q @ K.T / 2)
print("masked and softmaxed\n", A)

# %% 3 | The rest of the block, for 'sat' (executed)
layernorm = lambda x: (x - x.mean(-1, keepdims=True)) / x.std(-1, keepdims=True)
W_O = np.array([[1, 0, 0, 1], [0, 1, 1, 0], [1, 1, 0, 0], [0, 0, 1, 1]], float)
W1 = np.hstack([np.eye(4), -np.eye(4)])                    # 4 -> 8: one unit for the positive part, one for the negative part
W2 = np.vstack([np.eye(4), 0.5 * np.eye(4)])               # 8 -> 4
Z = A @ V
n = layernorm(X + Z @ W_O)
h = layernorm(n + np.maximum(n @ W1, 0) @ W2)
logits = h @ E.T; p = softmax(logits)
for name, M in (("A V", Z), ("x W_O", Z @ W_O), ("+ X", X + Z @ W_O), ("LayerNorm", n), ("FFN, add, LayerNorm", h)): print(f"{name:20s}", M[2])
print("probabilities       ", {w: round(float(v), 3) for w, v in zip(words, p[2])})

# %% 4 | The opposite pairs again (executed)
at = words.index
for a, b in (("the", "<eos>"), ("sat", "on"), ("cat", "mat")):
    print(f"{a} {logits[2, at(a)]:+.4f}   {b} {logits[2, at(b)]:+.4f}   sum {abs(logits[2, at(a)] + logits[2, at(b)]):.6f}")
print(f"sum of h: {abs(h[2].sum()):.6f}")
