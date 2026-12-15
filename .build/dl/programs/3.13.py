# %% 1 | A lookup is a one-hot product (executed)
import torch, torch.nn as nn, torch.nn.functional as F
torch.manual_seed(0)
emb = nn.Embedding(1000, 64); idx = torch.tensor([5, 42, 5])
print("lookup:", tuple(emb(idx).shape), f"  parameters: {emb.weight.numel():,} = V x E")
print("one-hot @ weight gives the same vectors:", torch.equal(emb(idx), F.one_hot(idx, 1000).float() @ emb.weight))
print("rows 0 and 2 (both index 5) are identical:", torch.equal(emb(idx)[0], emb(idx)[2]))

# %% 2 | Width of the input, one-hot against dense (executed)
for V in (10_000, 100_000, 1_000_000):
    print(f"vocabulary {V:>9,}: one-hot {V:>9,} numbers per word, dense 300 ({V / 300:,.0f}x smaller)")

# %% 3 | Analogy as vector arithmetic, in a space built for it (executed)
royal, man, woman = (torch.randn(50) for _ in range(3))
space = {"king": royal + man, "queen": royal + woman, "man": man, "woman": woman, "apple": torch.randn(50)}
q = space["king"] - space["man"] + space["woman"]
for w, v in space.items():
    print(f"cos(king - man + woman, {w:5s}) = {F.cosine_similarity(q, v, dim=0):+.4f}")

# %% 4 | Out of vocabulary: a table against character n-grams (executed)
vocab = {"cat": 0, "dog": 1, "<unk>": 2}
def ngrams(w, n=3):
    w = f"<{w}>"; return {w[i:i + n] for i in range(len(w) - n + 1)}
for w in ("cat", "dogs", "xyzzy"):
    shared = sorted(ngrams(w) & ngrams("dog"))
    print(f"{w:6s} table index {vocab.get(w, vocab['<unk>'])}{' (<unk>)' if w not in vocab else '        '}   trigrams shared with 'dog': {shared}")

# %% 5 | Memory of one attention matrix (executed)
for T in (512, 2048, 8192, 32768):
    print(f"T={T:6d}: 8 heads x T x T x 4 bytes = {8 * T * T * 4 / 1e9:6.2f} GB")

# %% 6 | What each architecture carries between steps (executed)
out, (h, c) = nn.LSTM(32, 128)(torch.randn(5, 1, 32))
print(f"LSTM state, at any length: {h.numel()} + {c.numel()} = {h.numel() + c.numel()} numbers")
for T in (100, 1000, 10000):
    print(f"T={T:6d}: transformer key-value cache {2 * 12 * T * 768 * 2 / 1e6:6.1f} MB   (12 layers, width 768, fp16)")
