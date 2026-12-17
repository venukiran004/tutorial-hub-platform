# %% 0 | hidden
import numpy as np
np.set_printoptions(precision=4, suppress=True)
E = np.array([[1, 0, 1, 0], [0, 1, 1, 0], [1, 1, 0, 0], [0, 0, 1, 1], [1, 0, 0, 1], [0, 1, 0, 1]], float)
# %% 1 | Scores when Q = K = V = X (executed)
PE = np.array([[np.sin(p), np.cos(p), np.sin(p / 100), np.cos(p / 100)] for p in range(3)])
X = E[[0, 1, 2]] + PE                                # the cat sat, from lesson 6.1
scores = X @ X.T
print(scores)

# %% 2 | Scale, then hide the future (executed)
scaled = scores / np.sqrt(4)
masked = np.where(np.tril(np.ones((3, 3))) == 1, scaled, -np.inf)
print(scaled); print(masked)

# %% 3 | Softmax, row by row (executed)
def softmax(s):
    e = np.exp(s - s.max(-1, keepdims=True))
    return e / e.sum(-1, keepdims=True)
A = softmax(masked)
for w, row in zip(("the", "cat", "sat"), A): print(w, row)

# %% 4 | The new vector for 'sat' (executed)
for d in range(4): print(f"dimension {d}: " + " + ".join(f"{a:.4f} x {v:.4f}" for a, v in zip(A[2], X[:, d])) + f" = {A[2] @ X[:, d]:.4f}")
print("same as the matrix product:", np.allclose((A @ X)[2], [A[2] @ X[:, d] for d in range(4)]))

# %% 5 | Three different matrices (executed)
W_Q = np.array([[1, 0], [0, 1], [0, 0], [0, 0]], float)      # reads dimensions 0 and 1
W_K = np.array([[0, 1], [1, 0], [0, 0], [0, 0]], float)      # the same two, swapped
W_V = np.array([[0, 0], [0, 0], [1, 0], [0, 1]], float)      # reads dimensions 2 and 3
print("each is", W_Q.shape, "= (d_model, d_k)")

# %% 6 | Queries, keys and values (executed)
Q, K, V = X @ W_Q, X @ W_K, X @ W_V
for i, w in enumerate(("the", "cat", "sat")): print(w, " q", Q[i], " k", K[i], " v", V[i])

# %% 7 | What 'sat' is looking for (executed)
s = Q[2] @ K.T
w = softmax(s / np.sqrt(2))
for name, score, weight in zip(("the", "cat", "sat"), s, w): print(f"sat -> {name}: score {score:.4f}   weight {weight:.4f}")

# %% 8 | Blend the values (executed)
out = w @ V
print("output of the head for 'sat':", out)

# %% 9 | Back to four dimensions (executed)
W_O = np.array([[1, 0, 1, 0], [0, 1, 0, 1]], float)
print(out, "x W_O =", out @ W_O)
