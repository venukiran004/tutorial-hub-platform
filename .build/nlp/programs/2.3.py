# %% 1 | Perplexity for four values of k (executed)
from sklearn.datasets import fetch_20newsgroups
from sklearn.decomposition import LatentDirichletAllocation
from sklearn.feature_extraction.text import CountVectorizer
groups = ["comp.graphics", "rec.sport.hockey", "sci.space", "talk.politics.guns"]
train, test = (fetch_20newsgroups(subset=s, categories=groups, remove=("headers", "footers", "quotes"), data_home="sk").data for s in ("train", "test"))
cv = CountVectorizer(max_df=0.95, min_df=2, stop_words="english"); X, X_test = cv.fit_transform(train), None
X_test = cv.transform(test)
print(" k   perplexity on training posts   on held-out posts")
for k in (2, 4, 6, 10, 20):
    lda = LatentDirichletAllocation(n_components=k, max_iter=20, learning_method="online", random_state=42).fit(X)
    print(f"{k:2d}   {lda.perplexity(X):10.0f} {lda.perplexity(X_test):25.0f}")

# %% out:Four topics on four newsgroups (executed)
