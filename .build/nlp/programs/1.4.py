# %% 1 | One-hot vectors and the distances between them (executed)
import numpy as np
words = ["cat", "sat", "mat"]
E = np.eye(3)
for w, v in zip(words, E): print(w, v.astype(int))
print("cosine of any two:", E[0] @ E[1], E[0] @ E[2], E[1] @ E[2], "  distance:", np.linalg.norm(E[0] - E[1]).round(4))

# %% 2 | Count the words: the matrix by hand and from scikit-learn (executed)
from sklearn.feature_extraction.text import CountVectorizer, TfidfVectorizer
docs = ["the cat sat on the mat", "the dog sat on the log", "the cat chased the dog"]
vocab = sorted({w for d in docs for w in d.split()})
by_hand = np.array([[d.split().count(w) for w in vocab] for d in docs])
cv = CountVectorizer(); X = cv.fit_transform(docs).toarray()
print("features:", list(cv.get_feature_names_out()))
print(X)
print("same as counting by hand:", np.array_equal(X, by_hand))

# %% 3 | Adding bigrams (executed)
bi = CountVectorizer(ngram_range=(1, 2)).fit(docs)
print("first five features:", list(bi.get_feature_names_out()[:5]))
print(f"{len(vocab)} features with single words, {len(bi.vocabulary_)} with bigrams ({len(bi.vocabulary_) / len(vocab):.1f}x)")

# %% 4 | The idf of every word (executed)
N, df = len(docs), (by_hand > 0).sum(0)
idf = np.log(N / df) + 1
for w, d, i in zip(vocab, df, idf): print(f"{w:7s} in {d} of {N} documents   idf = ln({N}/{d}) + 1 = {i:.4f}")

# %% 5 | Document 0, term by term (executed)
length = by_hand[0].sum()
for w, c, i in zip(vocab, by_hand[0], idf):
    if c: print(f"{w:4s} tf = {c}/{length} = {c / length:.4f}   idf = {i:.4f}   tf x idf = {c / length * i:.4f}")

# %% 6 | scikit-learn's idf, rebuilt (executed)
tf = TfidfVectorizer(); T = tf.fit_transform(docs).toarray()
smooth = np.log((1 + N) / (1 + df)) + 1                   # the default, smooth_idf=True
print("scikit-learn:", tf.idf_.round(4))
print("by hand     :", smooth.round(4))
rows = by_hand * smooth
print("whole matrix matches after dividing each row by its length:", np.allclose(T, rows / np.linalg.norm(rows, axis=1, keepdims=True)))

# %% 7 | 'the' against 'mat', before and after (executed)
the, mat = vocab.index("the"), vocab.index("mat")
for name, M in (("counts", X), ("tf-idf", T.round(4))):
    print(f"{name}: 'the' {M[:, the].tolist()}   'mat' {M[:, mat].tolist()}")
raw, weighted = X[0, the] / X[0, mat], T[0, the] / T[0, mat]
print(f"ratio the : mat in document 0: {raw:.3f} on counts, {weighted:.3f} on tf-idf")

# %% 8 | Sublinear term frequency (executed)
for c in (1, 2, 4, 10, 100): print(f"a word that occurs {c:3d} times gets weight 1 + ln({c}) = {1 + np.log(c):.2f}")
