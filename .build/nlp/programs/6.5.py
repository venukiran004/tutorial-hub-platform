# %% 1 | Two vocabularies, two embedding tables (executed)
import numpy as np
np.set_printoptions(precision=3, suppress=True)
SRC = {"I": [1, 0, 1, 0], "love": [0, 1, 0, 1], "AI": [1, 1, -1, 0]}
TGT = {"<bos>": [0, 0, .5, .5], "<eos>": [-.5, -.5, 0, 0], "ich": [1, 0, .5, -.5], "liebe": [0, 1, -.5, .5], "KI": [1, 1, 0, -1]}
source, target = ["I", "love", "AI"], ["ich", "liebe", "KI"]
print(len(SRC), "source words,", len(TGT), "target words, 4 numbers each")

# %% 2 | Embedding plus position (executed)
def pe(n): return np.array([[np.sin(p), np.cos(p), np.sin(p / 100), np.cos(p / 100)] for p in range(n)])
x = np.array([SRC[w] for w in source], float) + pe(3)
for w, row in zip(source, x): print(f"{w:5s}", row)

# %% 3 | Encoder self-attention, with no mask (executed)
rng = np.random.default_rng(7)                               # untrained: every weight is a random number
W = lambda rows, cols: rng.normal(0, 0.5, (rows, cols))
softmax = lambda s: np.exp(s - s.max(-1, keepdims=True)) / np.exp(s - s.max(-1, keepdims=True)).sum(-1, keepdims=True)
layernorm = lambda x: (x - x.mean(-1, keepdims=True)) / x.std(-1, keepdims=True)
def attention(q_from, kv_from, w, causal=False):
    Q, K, V = q_from @ w[0], kv_from @ w[1], kv_from @ w[2]
    S = Q @ K.T / 2
    if causal: S = np.where(np.tril(np.ones(S.shape)) == 1, S, -np.inf)
    A = softmax(S)
    return A @ V @ w[3], A
def feed_forward(x, w): return np.maximum(x @ w[0], 0) @ w[1]
enc_attn, enc_ffn = [W(4, 4) for _ in range(4)], [W(4, 8), W(8, 4)]
out, A = attention(x, x, enc_attn)
print("         " + "  ".join(f"{w:>5s}" for w in source))
for w, row in zip(source, A): print(f"{w:6s}", "  ".join(f"{v:5.3f}" for v in row))

# %% 4 | The encoder memory (executed)
n = layernorm(x + out)
memory = layernorm(n + feed_forward(n, enc_ffn))
for w, row in zip(source, memory): print(f"{w:5s}", row)
print("shape", memory.shape, "= (source words, d_model)")
