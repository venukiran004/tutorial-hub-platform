"""Lesson 2.10 — Classical Text Classifiers Compared."""
import math

from mk import CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson

C = Cells()
DATA = C.code("The task (executed)", '''
import time, numpy as np
from datasets import load_dataset
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.feature_extraction.text import CountVectorizer, HashingVectorizer, TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score
from sklearn.model_selection import GridSearchCV, StratifiedKFold, cross_val_score
from sklearn.naive_bayes import ComplementNB, MultinomialNB
from sklearn.pipeline import FeatureUnion, make_pipeline
from sklearn.svm import LinearSVC
from sklearn.tree import DecisionTreeClassifier
ds = load_dataset("fancyzhx/ag_news"); names = ["World", "Sports", "Business", "Sci/Tech"]
rng = np.random.default_rng(0); pick = rng.choice(len(ds["train"]), 8000, replace=False)
X, y = np.array(ds["train"]["text"], object)[pick], np.array(ds["train"]["label"])[pick]
Xt, yt = np.array(ds["test"]["text"], object), np.array(ds["test"]["label"])
print(len(X), "training and", len(Xt), "test news items;", dict(zip(names, np.bincount(y).tolist())))
print(names[y[0]], "|", X[0][:110])
''')
MODELS = C.code("Seven models on the same features (executed; your times will differ)", '''
models = {"always the same class": DummyClassifier(), "multinomial naive Bayes": MultinomialNB(), "complement naive Bayes": ComplementNB(),
          "logistic regression": LogisticRegression(max_iter=1000), "linear SVM": LinearSVC(),
          "decision tree": DecisionTreeClassifier(random_state=0), "random forest": RandomForestClassifier(300, n_jobs=-1, random_state=0)}
cv = StratifiedKFold(5, shuffle=True, random_state=0)
print(f"{'model':25} 5-fold accuracy    test   fit s   predict ms per 1,000")
for name, m in models.items():
    p = make_pipeline(TfidfVectorizer(sublinear_tf=True, min_df=2), m)
    s = cross_val_score(p, X, y, cv=cv)
    t0 = time.perf_counter(); p.fit(X, y); t1 = time.perf_counter(); pred = p.predict(Xt); t2 = time.perf_counter()
    print(f"{name:25} {s.mean():.3f} +/- {s.std():.3f}   {accuracy_score(yt, pred):.3f}  {t1 - t0:5.1f}   {1e6 * (t2 - t1) / len(Xt):8.0f}")
''')
FEATS = C.code("The same classifier on different features (executed)", '''
feats = {"words": TfidfVectorizer(sublinear_tf=True, min_df=2), "words + pairs": TfidfVectorizer(sublinear_tf=True, min_df=2, ngram_range=(1, 2)),
         "characters 2-5": TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), sublinear_tf=True, min_df=3),
         "hashed, 4,096 columns": HashingVectorizer(n_features=2 ** 12, alternate_sign=True), "hashed, 262,144 columns": HashingVectorizer(n_features=2 ** 18, alternate_sign=True)}
feats["words + characters"] = FeatureUnion([("w", feats["words + pairs"]), ("c", feats["characters 2-5"])])
typo = np.random.default_rng(1)
def noise(t):                                                   # swap two letters in about one word in three
    out = []
    for w in t.split():
        if len(w) > 4 and typo.random() < 1 / 3: k = typo.integers(1, len(w) - 2); w = w[:k] + w[k + 1] + w[k] + w[k + 2:]
        out.append(w)
    return " ".join(out)
Xn = [noise(t) for t in Xt]
for name, f in feats.items():
    p = make_pipeline(f, LinearSVC()).fit(X, y)
    print(f"{name:25} columns {p[0].transform(X[:1]).shape[1]:>8,}   clean {p.score(Xt, yt):.3f}   with typos {p.score(Xn, yt):.3f}")
''')
SELECT = C.code("Keeping only the useful columns (executed)", '''
from sklearn.feature_selection import SelectKBest, chi2
vec = TfidfVectorizer(sublinear_tf=True, min_df=2, ngram_range=(1, 2)); A = vec.fit_transform(X); words = vec.get_feature_names_out()
for k, n in enumerate(names):
    s = chi2(A, y == k)[0]; s[np.asarray(A[y == k].mean(0)).ravel() < np.asarray(A[y != k].mean(0)).ravel()] = 0
    print(f"{n:9}", [words[i] for i in s.argsort()[::-1][:7]])
for k in (100, 1000, 5000, 20000, "all"):
    p = make_pipeline(TfidfVectorizer(sublinear_tf=True, min_df=2, ngram_range=(1, 2)), SelectKBest(chi2, k=k), LinearSVC())
    s = cross_val_score(p, X, y, cv=cv); print(f"best {str(k):>6} of {A.shape[1]:,} columns: {s.mean():.3f}")
''')
IMB = C.code("When one class is rare (executed)", '''
keep = np.concatenate([np.where(y == 1)[0][:60], np.where(y != 1)[0]]); Xi, yi = X[keep], (y[keep] == 1).astype(int); ytb = (yt == 1).astype(int)
test_ix = np.concatenate([np.where(ytb == 1)[0][:50], np.where(ytb == 0)[0][:5000]]); Xr, yr = Xt[test_ix], ytb[test_ix]
print(f"Sports is {yi.mean():.1%} of training and {yr.mean():.1%} of test")
from sklearn.metrics import average_precision_score, precision_recall_curve, precision_score, recall_score
for name, m, cut in (("plain", LogisticRegression(max_iter=1000), .5), ("class_weight='balanced'", LogisticRegression(max_iter=1000, class_weight="balanced"), .5)):
    p = make_pipeline(TfidfVectorizer(sublinear_tf=True, min_df=2), m)
    from sklearn.model_selection import cross_val_predict
    oof = cross_val_predict(p, Xi, yi, cv=cv, method="predict_proba")[:, 1]
    pr, rc, th = precision_recall_curve(yi, oof); best = th[np.argmax(2 * pr[:-1] * rc[:-1] / (pr[:-1] + rc[:-1] + 1e-9))]
    q = p.fit(Xi, yi).predict_proba(Xr)[:, 1]
    for c, tag in ((.5, "cut at 0.50"), (best, f"cut at {best:.2f} (chosen by CV)")):
        print(f"{name:24} {tag:29} accuracy {accuracy_score(yr, q > c):.3f}  precision {precision_score(yr, q > c, zero_division=0):.2f}  recall {recall_score(yr, q > c):.2f}  F1 {f1_score(yr, q > c):.2f}  AP {average_precision_score(yr, q):.2f}")
''')
ERR = C.code("Error analysis: where and why (executed)", '''
best = make_pipeline(TfidfVectorizer(sublinear_tf=True, min_df=2, ngram_range=(1, 2)), LinearSVC()).fit(X, y); pred = best.predict(Xt)
print("rows: true class, columns: predicted"); cm = confusion_matrix(yt, pred)
print(" " * 10 + "".join(f"{n:>9}" for n in names))
for n, r in zip(names, cm): print(f"{n:10}" + "".join(f"{v:9d}" for v in r))
margin = best.decision_function(Xt); wrong = np.where(pred != yt)[0]; wrong = wrong[np.argsort(-margin[wrong].max(1))]
v, w = best[0], best[1]; terms = v.get_feature_names_out()
for i in wrong[:4]:
    row = v.transform([Xt[i]]); c = row.multiply(w.coef_[pred[i]]).toarray().ravel(); top = [terms[k] for k in c.argsort()[::-1][:4]]
    print(f"true {names[yt[i]]}, predicted {names[pred[i]]}, because of {top}\\n    {Xt[i][:120]}")
''')
GAP = C.data("sizes", '''
out = []
for n in (100, 250, 500, 1000, 2000, 4000, 8000):
    r = [n]
    for m in (ComplementNB(), LinearSVC(), RandomForestClassifier(300, n_jobs=-1, random_state=0)):
        r.append(round(make_pipeline(TfidfVectorizer(sublinear_tf=True, min_df=2 if n > 500 else 1), m).fit(X[:n], y[:n]).score(Xt, yt), 4))
    out.append(r)
print(json.dumps({"rows": out, "cm": cm.tolist()}))
''')
SOL = C.solution("solution.py", '''
from sklearn.model_selection import RandomizedSearchCV
from scipy.stats import loguniform
pipe = make_pipeline(TfidfVectorizer(sublinear_tf=True), LinearSVC())
space = {"tfidfvectorizer__ngram_range": [(1, 1), (1, 2)], "tfidfvectorizer__min_df": [1, 2, 5], "tfidfvectorizer__stop_words": [None, "english"], "linearsvc__C": loguniform(.03, 10)}
search = RandomizedSearchCV(pipe, space, n_iter=16, cv=cv, random_state=0, n_jobs=4).fit(X, y)
print("best by cross-validation:", {k.split("__")[1]: (round(float(v), 2) if isinstance(v, float) else v) for k, v in search.best_params_.items()}, f"{search.best_score_:.3f}")
res = search.cv_results_["mean_test_score"]; print(f"spread over 16 settings: {res.min():.3f} to {res.max():.3f}")
tuned = search.predict(Xt); print(f"test: tuned {accuracy_score(yt, tuned):.4f}, default {accuracy_score(yt, pred):.4f}")
d = (tuned == yt).astype(int) - (pred == yt); boot = [rng.choice(d, len(d)).mean() for _ in range(2000)]
print(f"difference {d.mean():+.4f}, 95% interval {np.quantile(boot, .025):+.4f} to {np.quantile(boot, .975):+.4f}")
''', ["Fit the vectoriser inside the pipeline, or the vocabulary and IDF weights of the validation fold leak into training.", "Sixteen settings moved cross-validated accuracy from 0.870 to 0.898, but on the test set the tuned model gained only 0.0034 and the interval includes zero. Report that honestly: tuning helped little here, and more labelled data would help more."])
C.run()

rows = C["sizes"]["rows"]
lc = lambda j: [[math.log10(r[0]), r[j]] for r in rows]
plot = PLOT("Accuracy against the number of training examples", "Test accuracy on 7,600 news items. The horizontal axis is a power of ten: 2 is 100 examples, 3 is 1,000.", [
    {"series": [S(lc(1)[:3], "good", label="naive Bayes", width=3), S(lc(2)[:3], "accent", label="linear SVM", width=3)], "note": "**A few hundred examples.** Naive Bayes is slightly ahead: 0.690 against 0.678 at 100 examples. It only counts words, so it has little to overfit."},
    {"series": [S(lc(1), "good", label="naive Bayes", width=3), S(lc(2), "accent", label="linear SVM", width=3)], "note": "**Thousands of examples.** The two meet at 0.889 and 0.887. Each doubling of the data now adds about one point."},
    {"series": [S(lc(1), "good", label="naive Bayes", width=3), S(lc(2), "accent", label="linear SVM", width=3), S(lc(3), "crit", label="random forest", width=3)], "note": "**The random forest is behind at every size.** Each split looks at one word, and a news item contains about forty of the 12,000 words. Trees need many examples to find combinations that a linear model simply adds up."}],
    xlim=[1.9, 4.05], ylim=[.4, .95], xlabel="log10 of training examples", ylabel="test accuracy", hint="Three steps")
blocks = [
    H2("01", "task", "One task, every classical model"),
    P("Lesson 2.1 introduced text classification. This lesson compares the classical models under the same conditions, because the choice is still a real one: these models train in seconds, run on any CPU and can be explained. The task is to sort news items into four topics."),
    DATA,
    TABLE(["Model", "Idea", "Strong when"], [
        ["Naive Bayes", "multiply word probabilities per class", "very little data, instant training"], ["Logistic regression", "weighted sum of words, then a probability", "you need probabilities"],
        ["Linear SVM", "weighted sum with the widest margin", "many sparse features"], ["Decision tree", "a series of yes/no questions about words", "you need a few readable rules"], ["Random forest", "a vote of many trees", "mixed tables, rarely raw text"]]),
    MODELS,
    P("Three findings. The linear models and naive Bayes are within a point of each other, and the cross-validation spread is about 0.008, so this run does not rank them. The trees are clearly worse. And the dummy model gives 0.25, the number every other score should be compared with."),
    plot,
    CALLOUT("insight", "Why linear models suit text", "With more columns than rows, the classes can usually be separated by a weighted sum. Most words carry a little evidence on their own, and adding up small pieces of evidence is exactly what a linear model does."),
    H2("02", "features", "Features matter as much as the model"),
    FEATS,
    P("On clean text every full-size feature set is within a point. The typo column separates them: character pieces lose 1.3 points where words lose 1.9, because most of a misspelled word's pieces survive. Combining both is best in each column."),
    P("The **hashing vectoriser** stores no vocabulary. It sends each word to a column with a hash function, so memory is fixed and it can process an endless stream. With 4,096 columns many words share one, and accuracy falls by four points. With 262,144 the cost is small. The price is that you can no longer ask which word a column stands for."),
    SELECT,
    MATH("\\chi^2 = \\sum \\frac{(O - E)^2}{E}", "For each word: O is how often it appears in the class, E is how often it would if word and class were unrelated."),
    P("The **chi-squared** score finds words whose count depends on the class. The lists are easy to check by eye, and one of them is a warning: *fullquote* is a piece of website boilerplate in business stories. Keeping 5,000 of 43,882 columns costs almost nothing, so selection is mainly a way to get a smaller model. It did not raise accuracy here."),
    H2("03", "rare", "When one class is rare"),
    IMB,
    P("The plain model reaches 0.990 accuracy and finds **none** of the rare items. The average precision (AP) is 0.43 in all four rows. That shows the model ranks the items equally well each time, and only the cut-off differs. Moving the cut to the value that cross-validation chose raises recall from 0.00 to 0.52 with no retraining."),
    CALLOUT("trap", "Choosing the cut-off on the test set", "The best cut-off on the test set always looks better than it is. Choose it on out-of-fold training predictions, as above, and use the test set once. If the share of the rare class in production differs from training, choose it again."),
    H2("04", "errors", "Read the errors"),
    ERR,
    GRID("From a confusion matrix to a plan", "Rows are the true class and columns the predicted one.", [
        {"label": "all", "cells": C["sizes"]["cm"], "rowLabels": ["World", "Sports", "Business", "Sci/Tech"], "colLabels": ["World", "Sports", "Business", "Sci/Tech"], "note": "**The whole matrix.** The diagonal holds the correct answers: 6,767 of 7,600, or 0.890."},
        {"label": "off-diagonal", "cells": [["" if i == j else v for j, v in enumerate(r)] for i, r in enumerate(C["sizes"]["cm"])], "rowLabels": ["World", "Sports", "Business", "Sci/Tech"], "colLabels": ["World", "Sports", "Business", "Sci/Tech"], "note": "**Only the errors.** 188 + 145 = 333 of the 833 errors are between Business and Sci/Tech. Start there."},
        {"label": "cause", "cells": [["Vodafone 3G launch", "Business", "Sci/Tech"], ["Argentina beats the US at basketball", "World", "Sports"]], "colLabels": ["item", "label", "prediction"], "note": "**Read the confident ones.** A phone company launching a service is both topics. A basketball result labelled World is hard to defend. Part of the error is in the labels, and no model can fix that."}], hint="Three steps"),
    P("The program also prints the words that pushed each wrong decision. That is the advantage of a linear model: an error comes with its reason."),
    H2("05", "choose", "A sensible order of work"),
    DIAGRAM("flow", "From nothing to a decision about transformers", "Move right only when the step before is measured and not good enough.", cols=5,
            nodes=[N("a", "dummy", "0.250", "violet"), N("b", "naive Bayes", "0.889, instant", "accent"), N("c", "linear + n-grams", "0.890, explainable", "accent"), N("d", "read errors", "labels and boilerplate", "warn"), N("e", "fine-tune BERT", "Lesson 9.2", "good")],
            edges=[["a", "b"], ["b", "c"], ["c", "d"], ["d", "e"]]),
    EX("Tune properly, and test the improvement", "advanced", 35, [
        "Run a randomised search over n-gram range, minimum document frequency, stop words and C for a TF-IDF and linear SVM pipeline. Compare the tuned model with the untuned one on the test set, and give a 95% bootstrap interval for the difference."],
       ["Tune the whole pipeline, not only the classifier", "Use the test set once", "Say whether the interval includes zero"],
       "Resample the per-item difference in correctness, which is -1, 0 or 1, and take the 2.5% and 97.5% quantiles of the mean.", SOL),
    CALLOUT("scenario", "Keeping the simple model", "A team is asked to replace its ticket router with a transformer. The linear model routes 91% correctly; the fine-tuned model reaches 93% and needs a GPU to keep up at peak. Reading the errors shows that half of them come from two queues whose definitions overlap. They merge the queues, the simple model reaches 95%, and the project ends there."),
]
L = lesson("2.10",
    lede="**On 8,000 news items, naive Bayes trained in half a second and scored 0.889. A random forest took ten times longer and scored 0.826.** Classical text classification is still a strong baseline, and this lesson shows which parts of it matter.",
    objectives=["Compare classical classifiers fairly on one task", "Choose between word, character and hashed features", "Select features with the chi-squared score", "Handle a rare class by moving the cut-off", "Turn a confusion matrix into a list of causes"],
    prerequisites=["1.4", "2.1"], blocks=blocks,
    takeaways=["Always include a dummy model, so a score has a reference point.", "Linear models and naive Bayes suit sparse text; trees do not.", "Character n-grams lose less accuracy on misspelled text.", "Hashing fixes the memory and gives up knowing which word is which.", "Accuracy of 0.990 can mean the rare class is never found.", "Choose the cut-off on out-of-fold predictions, never on the test set.", "Read the most confident errors first: many are label problems.", "Check that a tuning gain is larger than its uncertainty."],
    quiz=[Q("A model has 99% accuracy where 1% of items are positive. What do you check first?", ["Whether the training loss is still falling", "Recall and precision on the positive class", "Whether more trees would help the model", "The size of the vocabulary"], 1, "Always answering *negative* also gives 99%. Recall on the rare class shows whether the model finds anything."),
          Q("Why do character n-grams help on text with typos?", ["They correct the spelling before the model trains", "They make the feature matrix much denser", "Most pieces of a misspelled word survive", "They ignore the order of the words"], 2, "Swapping two letters changes a few pieces, while the word as a whole becomes unknown to a word-level model."),
          Q("What do you lose with a hashing vectoriser?", ["The link from a column back to its word", "The ability to train a linear model on it", "Support for word pairs", "The ability to process new documents later"], 0, "Only the hash is computed, and no vocabulary is stored, so you cannot read the weights as words."),
          Q("The tuned model scores +0.0034, with a 95% interval of -0.0008 to +0.0078. What do you report?", ["The tuned model is better, because the mean is positive", "The tuned model is worse, because the interval is negative", "The test set has to be replaced", "No clear difference on this test set"], 3, "The interval includes zero, so the gain could be chance. More test data would narrow the interval.")],
    interview=[IQ("Beginner", "Why is naive Bayes called naive, and why does it still work?", "States the assumption and what it does to the output.", "It assumes words are independent given the class, which is false: *New* and *York* arrive together. The classification is often still right, because it only needs the correct class to have the highest score. The probabilities suffer more: they are pushed towards 0 and 1, so do not read them as confidence.", "**Likely follow-up:** *What is the smoothing for?* Without it, one unseen word gives a probability of zero for the whole class."),
               IQ("Intermediate", "Linear SVM or logistic regression for text?", "Says they are close, then gives the deciding need.", "Their accuracy is usually within noise on sparse text. I use logistic regression when I need a probability, for example to set a threshold by cost. I use the SVM when I only need the label, or as a second baseline. Either way I tune C and the features, which matter more than the choice.", "**Likely follow-up:** *Can an SVM give probabilities?* Yes, by calibrating its scores on held-out folds, at the price of extra training."),
               IQ("Advanced", "How do you handle a 1% positive class in text?", "Separates ranking from thresholding.", "First I change the metric: precision, recall and average precision. Then I look at the ranking. If it is good, I only need a better cut-off, chosen on out-of-fold predictions and from the cost of each kind of error. If the ranking is poor, I need information: more positive examples, found by labelling what the model is unsure about, or a pretrained encoder. Oversampling copies of the same texts rarely adds much.", "**Likely follow-up:** *Does class_weight help?* It mostly moves the decision boundary. In this lesson average precision stayed at 0.43 with and without it. **Misconception:** that resampling the test set is allowed. It must keep the real proportions."),
               IQ("Expert", "When do you replace a linear baseline with a fine-tuned transformer?", "Weighs measured gain against running cost.", "When the remaining errors need context, such as negation, sarcasm or paraphrase, and the gain on a held-out, time-based test is worth the latency and upkeep. I read a hundred errors first. If many are wrong labels or overlapping classes, a larger model will not fix them. A cascade is often the best answer: the linear model handles the confident cases, and the transformer gets the rest.", "**Likely follow-up:** *How do you set the cascade threshold?* Plot accuracy and cost against the share of items passed on, using validation data.")])
emit(L, "courses/nlp/lessons/02_tasks/2.10.js", "Classical Text Classifiers Compared")
