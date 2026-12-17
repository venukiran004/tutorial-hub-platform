# %% 1 | The vocabulary and its embedding table (executed)
import numpy as np
np.set_printoptions(precision=4, suppress=True)
words = ["the", "cat", "sat", "on", "mat", "<eos>"]
E = np.array([[1, 0, 1, 0], [0, 1, 1, 0], [1, 1, 0, 0], [0, 0, 1, 1], [1, 0, 0, 1], [0, 1, 0, 1]], float)
for i, (w, row) in enumerate(zip(words, E)): print(i, f"{w:6s}", row.astype(int))

# %% 2 | Text to ids (executed)
sentence = "the cat sat".split()
ids = [words.index(w) for w in sentence]
print(sentence, "->", ids)

# %% 3 | Looking up rows, and multiplying one-hot vectors (executed)
tokens = E[ids]
print(tokens)
one_hot = np.eye(6)[ids]
print("one-hot rows x E gives the same:", np.array_equal(one_hot @ E, tokens))

# %% 4 | Three positions (executed)
PE = np.array([[np.sin(p), np.cos(p), np.sin(p / 100), np.cos(p / 100)] for p in range(3)])
for p, row in enumerate(PE): print(f"position {p}: {row}")

# %% 5 | The input to the first layer (executed)
X = tokens + PE
for w, t, p, x in zip(sentence, tokens, PE, X): print(f"{w}: {t.astype(int)} + {np.round(p, 2)} = {x}")
print("shape", X.shape, "= (tokens, d_model)")
