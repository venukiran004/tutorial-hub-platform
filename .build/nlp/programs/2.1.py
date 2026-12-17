# %% 0 | hidden
import numpy as np
from sklearn.datasets import fetch_20newsgroups
from sklearn.feature_extraction.text import CountVectorizer, TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, recall_score
from sklearn.model_selection import cross_val_score
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC

# %% use
TF-IDF plus a linear classifier

# %% after:TF-IDF plus a linear classifier | Four newsgroups, five-fold cross-validation (executed)
from sklearn.datasets import fetch_20newsgroups
from sklearn.model_selection import cross_val_score
groups = ["comp.graphics", "rec.sport.hockey", "sci.space", "talk.politics.guns"]
train, test = (fetch_20newsgroups(subset=s, categories=groups, remove=("headers", "footers", "quotes"), data_home="sk") for s in ("train", "test"))
print(f"{len(train.data)} training and {len(test.data)} test posts; per class {np.bincount(train.target).tolist()}\n")
for name, pipe in pipelines.items():
    s = cross_val_score(pipe, train.data, train.target, cv=5)
    print(f"{name:20s} {s.mean():.4f} +/- {s.std():.4f}")
print(f"{'always one class':20s} {np.bincount(train.target).max() / len(train.target):.4f}")

# %% 1 | The same three on the test posts (executed)
for name, pipe in pipelines.items():
    pred = pipe.fit(train.data, train.target).predict(test.data)
    print(f"{name:20s} accuracy {accuracy_score(test.target, pred):.4f}   macro-F1 {f1_score(test.target, pred, average='macro'):.4f}")

# %% 2 | 'good film', classified by hand (executed)
import math
corpus = [("good movie great acting", 1), ("bad movie poor acting", 0), ("great film good story", 1), ("terrible film bad story", 0)]
vocab = sorted({w for text, _ in corpus for w in text.split()})
print(f"vocabulary ({len(vocab)}): {vocab}")
for c in (1, 0):
    words = [w for text, label in corpus if label == c for w in text.split()]
    log_p = math.log(2 / 4)                                        # P(c): two of the four reviews
    for w in ("good", "film"):
        p = (words.count(w) + 1) / (len(words) + len(vocab))       # add-one smoothing
        log_p += math.log(p)
        print(f"  class {c}: P({w} | {c}) = ({words.count(w)}+1)/({len(words)}+{len(vocab)}) = {p:.4f}")
    print(f"  class {c}: log P = {log_p:.4f}")
cv = CountVectorizer().fit(t for t, _ in corpus)
nb = MultinomialNB().fit(cv.transform(t for t, _ in corpus), [c for _, c in corpus])
print("scikit-learn chooses class", nb.predict(cv.transform(["good film"]))[0])

# %% 3 | A classifier that never says yes (executed)
y = np.array([1] * 20 + [0] * 980); never = np.zeros(1000, dtype=int)
print(f"accuracy {accuracy_score(y, never):.4f}   macro-F1 {f1_score(y, never, average='macro'):.4f}   recall on the rare class {recall_score(y, never):.4f}")
