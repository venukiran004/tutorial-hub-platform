# %% 0 | hidden
import numpy as np
np.set_printoptions(precision=3, suppress=True)
SRC = {"I": [1, 0, 1, 0], "love": [0, 1, 0, 1], "AI": [1, 1, -1, 0]}
TGT = {"<bos>": [0, 0, .5, .5], "<eos>": [-.5, -.5, 0, 0], "ich": [1, 0, .5, -.5], "liebe": [0, 1, -.5, .5], "KI": [1, 1, 0, -1]}
source = ["I", "love", "AI"]; vocab = list(TGT)
def pe(n): return np.array([[np.sin(p), np.cos(p), np.sin(p / 100), np.cos(p / 100)] for p in range(n)])
softmax = lambda s: np.exp(s - s.max(-1, keepdims=True)) / np.exp(s - s.max(-1, keepdims=True)).sum(-1, keepdims=True)
layernorm = lambda x: (x - x.mean(-1, keepdims=True)) / x.std(-1, keepdims=True)
def attention(q_from, kv_from, w, causal=False):
    Q, K, V = q_from @ w[0], kv_from @ w[1], kv_from @ w[2]
    S = Q @ K.T / 2
    if causal: S = np.where(np.tril(np.ones(S.shape)) == 1, S, -np.inf)
    A = softmax(S)
    return A @ V @ w[3], A
def feed_forward(x, w): return np.maximum(x @ w[0], 0) @ w[1]
def weights(seed):
    rng = np.random.default_rng(seed); W = lambda r, c: rng.normal(0, 0.5, (r, c))
    four = lambda: [W(4, 4) for _ in range(4)]
    return {"enc_attn": four(), "enc_ffn": [W(4, 8), W(8, 4)], "self": four(), "cross": four(), "ffn": [W(4, 8), W(8, 4)], "out": rng.normal(0, 1, (4, 5))}
def encode(w):
    x = np.array([SRC[t] for t in source], float) + pe(3)
    n = layernorm(x + attention(x, x, w["enc_attn"])[0])
    return layernorm(n + feed_forward(n, w["enc_ffn"]))
w = weights(7); memory = encode(w)
# %% 1 | Shift the answer right by one (executed)
sentence = ["ich", "liebe", "KI"]
inputs, targets = ["<bos>"] + sentence[:-1], sentence
for i, t in enumerate(targets): print(f"position {i}: given {' '.join(inputs[:i + 1]):16s} predict {t}")

# %% 2 | The decoder looks at its own words (executed, with the functions and weights of lesson 6.5)
y = np.array([TGT[t] for t in inputs]) + pe(3)
out, A = attention(y, y, w["self"], causal=True)
n1 = layernorm(y + out)
print(A); print("largest weight on a later word:", np.triu(A, 1).max())

# %% 3 | Then at the English sentence (executed)
out, C = attention(n1, memory, w["cross"])
n2 = layernorm(n1 + out)
print("         " + "  ".join(f"{s:>5s}" for s in source))
for t, row in zip(inputs, C): print(f"{t:6s}", "  ".join(f"{v:5.3f}" for v in row))
print("shape", C.shape, "= (target words, source words);  row sums", C.sum(1).round(6))

# %% 4 | Is the right word attended to? (executed)
def decoder(w, memory, inputs):
    y = np.array([TGT[t] for t in inputs]) + pe(len(inputs))
    n1 = layernorm(y + attention(y, y, w["self"], causal=True)[0])
    out, C = attention(n1, memory, w["cross"]); n2 = layernorm(n1 + out)
    return softmax(layernorm(n2 + feed_forward(n2, w["ffn"])) @ w["out"]), C
aligned = np.array([np.trace(decoder(v, encode(v), inputs)[1]) / 3 for v in map(weights, range(1000))])
print(f"weight on the matching English word: {np.trace(C) / 3:.3f} here, {aligned.mean():.3f} on average over 1,000 random models; looking everywhere equally gives 0.333")

# %% 5 | Predictions and loss (executed)
p, _ = decoder(w, memory, inputs)
print("         " + " ".join(f"{v:>6s}" for v in vocab))
for t, row in zip(targets, p): print(f"-> {t:6s}" + " ".join(f"{v:6.3f}" for v in row))
right = [p[i, vocab.index(t)] for i, t in enumerate(targets)]
loss = -np.mean(np.log(right))
print("probability of the right word:", " ".join(f"{v:.3f}" for v in right))
print(f"loss {loss:.4f}   guessing equally among 5 words: ln(5) = {np.log(5):.4f}")
all_losses = np.array([-np.mean([np.log(decoder(v, encode(v), inputs)[0][i, vocab.index(t)]) for i, t in enumerate(targets)]) for v in map(weights, range(1000))])
print(f"over 1,000 random models: mean loss {all_losses.mean():.2f}, worse than guessing in {(all_losses > np.log(5)).mean():.0%}")
