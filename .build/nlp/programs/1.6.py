# %% use
The update, in full
# %% 1 | Train it on a toy corpus, then ask for neighbours (executed)
W = W_in / np.linalg.norm(W_in, axis=1, keepdims=True)
def neighbours(word, n=4):
    sims = W @ W[w2i[word]]
    return [(vocab[i], sims[i]) for i in np.argsort(-sims) if vocab[i] != word][:n]
print(f"{len(sentences):,} sentences, {len(vocab)} words, {len(pairs):,} training pairs")
for w in ("cat", "king", "garden", "bought"):
    print(f"{w:7s} -> " + ", ".join(f"{v} {s:.3f}" for v, s in neighbours(w)))

# %% 2 | Within a category against across categories (executed)
for name, words in GROUPS.items():
    inside = [w2i[w] for w in words]; outside = [i for i in range(len(vocab)) if i not in inside]
    S = W[inside] @ W[inside].T
    within = (S.sum() - len(inside)) / (len(inside) * (len(inside) - 1))
    across = (W[inside] @ W[outside].T).mean()
    print(f"{name:8s} within {within:+.3f}   across {across:+.3f}   gap {within - across:+.3f}")

# %% out:And the library that does all of the above, on real text
