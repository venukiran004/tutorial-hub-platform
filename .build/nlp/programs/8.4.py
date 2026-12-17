# %% 1 | Inverse document frequency on seven company names (executed)
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
corpus = ["Acme Corporation Limited", "Acme Corp Ltd", "Acme Holdings Limited", "Beta Corporation Limited",
          "Gamma Industries Limited", "Delta Corporation Limited", "Epsilon Corporation Limited"]
v = TfidfVectorizer().fit(corpus)
for word, weight in sorted(zip(v.get_feature_names_out(), v.idf_), key=lambda x: x[1]):
    print(f"{word:12} in {sum(word in n.lower().split() for n in corpus)} of {len(corpus)} names   idf {weight:.4f}")

# %% use
TF-IDF over character n-grams

# %% after:TF-IDF over character n-grams | Which names look like Acme Corporation Limited? (executed)
for i in S[0].argsort()[::-1]: print(f"{S[0][i]:.4f}  {corpus[i]}")
