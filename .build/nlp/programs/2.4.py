# %% 1 | Cosine similarity on TF-IDF (executed)
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
docs = ["I love machine learning", "I enjoy deep learning", "The weather is sunny"]
tfidf = TfidfVectorizer().fit(docs)
print("features:", list(tfidf.get_feature_names_out()))
print(cosine_similarity(tfidf.transform(docs)).round(3))

# %% 2 | Edit distance (executed)
def levenshtein(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        previous, row = row, [i]
        for j, y in enumerate(b, 1):
            row.append(min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (x != y)))
    return row[-1]
from rapidfuzz import fuzz
d = levenshtein("kitten", "sitting")
print(f"distance {d};  1 - {d}/7 = {1 - d / 7:.3f};  rapidfuzz's ratio() = {fuzz.ratio('kitten', 'sitting') / 100:.3f}")

# %% 3 | Four pairs, scored by shared words (executed)
pairs = [("How to learn machine learning?", "What is the best way to study ML?"), ("The film was excellent", "The movie was superb"),
         ("I need a car", "I need an automobile"), ("the bank raised rates", "the river bank was muddy")]
tfidf = TfidfVectorizer().fit([t for p in pairs for t in p])
for a, b in pairs:
    print(f"{cosine_similarity(tfidf.transform([a]), tfidf.transform([b]))[0, 0]:.3f}  {a} / {b}")

# %% 4 | The same pairs, scored by meaning (executed)
from sentence_transformers import SentenceTransformer
model = SentenceTransformer("all-MiniLM-L6-v2")
for a, b in pairs:
    u, v = model.encode([a, b], normalize_embeddings=True)
    print(f"{u @ v:.3f}  {a} / {b}")
q, w = model.encode(["How to learn machine learning?", "The weather is sunny"], normalize_embeddings=True)
print(f"{q @ w:.3f}  an unrelated pair;  each text becomes {q.shape[0]} numbers")

# %% 5 | What an exact search costs (executed)
import numpy as np, time
rng = np.random.default_rng(0)
for n in (1_000, 100_000, 1_000_000):
    E = rng.standard_normal((n, 384), dtype=np.float32); query = E[0].copy()
    E @ query; t = time.perf_counter(); E @ query; ms = (time.perf_counter() - t) * 1000
    print(f"{n:9,} vectors: {n * 384:13,} multiply-adds, {ms:7.2f} ms per query, {E.nbytes / 1e6:7.1f} MB of memory")
