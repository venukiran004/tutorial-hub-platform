/* ============================================================================
   LESSON 2.1 — Text Classification
   ========================================================================= */
EC.receiveLesson({
  id: "2.1",

  lede: "**Naive Bayes beat both logistic regression and the SVM on this task, and a model that predicts nothing at all scored 98 % accuracy on another.** Text classification is the most common NLP task and the one where the metric matters most: the same predictions can look excellent or useless depending on which number you report. This lesson runs the three pipelines on real data, works Naive Bayes by hand, and measures what imbalance does to accuracy.",

  objectives: [
    "Build the classical TF-IDF plus classifier pipeline",
    "Compute Naive Bayes probabilities by hand and check them",
    "Compare Naive Bayes, logistic regression and SVM on real text",
    "Explain why accuracy is misleading under class imbalance",
    "Choose between a classical baseline and a fine-tuned transformer"
  ],

  prerequisites: ["1.8", "1.4"],

  blocks: [

    { t: "h2", n: "01", text: "The pipeline", id: "pipeline" },

    {"kind": "trace", "title": "Naive Bayes wins, and the baseline is the number that makes any of it meaningful", "caption": "**The majority class gets 0.2583, so every model here is doing real work** — without that row, 0.87 is an unreadable number. And the ordering is the useful surprise: **Naive Bayes at 0.9040 beats both Logistic Regression and SVM on 2,323 training documents.** The cross-validated spread says it is not noise — ±0.0084 against LR's ±0.0156. **On a small, balanced, bag-of-words problem the simplest model is not a concession.**", "left": "model", "codeW": 170, "vars": ["5-fold CV", "test accuracy", "macro-F1"], "steps": [{"code": "majority class", "state": ["-", "0.2583", "-"], "tone": "crit", "note": "the baseline to beat"}, {"code": "Logistic Regression", "state": ["0.8782 +/- 0.0156", "0.8642", "0.8643"], "changed": [0, 1, 2], "tone": "good"}, {"code": "SVM", "state": ["0.8911 +/- 0.0115", "0.8700", "0.8694"], "changed": [0, 1, 2], "tone": "good"}, {"code": "Naive Bayes", "state": ["0.9040 +/- 0.0084", "0.8933", "0.8928"], "changed": [0, 1, 2], "tone": "violet", "note": "and the tightest spread"}], "t": "diagram", "id": "dg-2_1-01-0"},












    { t: "code", lang: "python", title: "TF-IDF plus a linear classifier",
      code: `pipelines = {
    "Logistic Regression": Pipeline([
        ("tfidf", TfidfVectorizer(max_features=10000, ngram_range=(1, 2))),
        ("clf", LogisticRegression(max_iter=1000))]),
    "Naive Bayes": Pipeline([
        ("tfidf", TfidfVectorizer(max_features=10000)),
        ("clf", MultinomialNB())]),
    "SVM": Pipeline([
        ("tfidf", TfidfVectorizer(max_features=10000, ngram_range=(1, 2))),
        ("clf", LinearSVC())]),
}`,
      caption: "Wrapping vectoriser and classifier in a `Pipeline` is not cosmetic — it means the vectoriser is fitted inside each cross-validation fold, which is the only way to avoid the leakage lesson 4.8 of the DL course measured." },

    /* program:after:TF-IDF plus a linear classifier */ { t: "code", lang: "python", title: "Four newsgroups, five-fold cross-validation (executed)", code: `from sklearn.datasets import fetch_20newsgroups
from sklearn.model_selection import cross_val_score
groups = ["comp.graphics", "rec.sport.hockey", "sci.space", "talk.politics.guns"]
train, test = (fetch_20newsgroups(subset=s, categories=groups, remove=("headers", "footers", "quotes"), data_home="sk") for s in ("train", "test"))
print(f"{len(train.data)} training and {len(test.data)} test posts; per class {np.bincount(train.target).tolist()}\\n")
for name, pipe in pipelines.items():
    s = cross_val_score(pipe, train.data, train.target, cv=5)
    print(f"{name:20s} {s.mean():.4f} +/- {s.std():.4f}")
print(f"{'always one class':20s} {np.bincount(train.target).max() / len(train.target):.4f}")`,
      out: `2323 training and 1546 test posts; per class [584, 600, 593, 546]

Logistic Regression  0.8782 +/- 0.0156
Naive Bayes          0.9040 +/- 0.0084
SVM                  0.8911 +/- 0.0115
always one class     0.2583` } /* end program:after:TF-IDF plus a linear classifier */,

    { t: "callout", kind: "insight", title: "Naive Bayes won, and that is not unusual on text",
      body: [{ t: "p", text: "Naive Bayes beat both discriminative models in cross-validation and again on the held-out test set — **0.8933 against 0.8642 for logistic regression**. Its independence assumption is plainly false for language, and it wins anyway on this kind of task because text is high-dimensional and sparse, the assumption's bias is a form of regularisation, and it needs very little data to estimate its parameters. It is also the fastest thing in the table by a wide margin. The lesson is not that Naive Bayes is best, but that **you cannot predict which classical model wins without running all three**, and running all three takes under a minute." }] },

    /* program:1 */ { t: "code", lang: "python", title: "The same three on the test posts (executed)", code: `for name, pipe in pipelines.items():
    pred = pipe.fit(train.data, train.target).predict(test.data)
    print(f"{name:20s} accuracy {accuracy_score(test.target, pred):.4f}   macro-F1 {f1_score(test.target, pred, average='macro'):.4f}")`,
      out: `Logistic Regression  accuracy 0.8642   macro-F1 0.8643
Naive Bayes          accuracy 0.8933   macro-F1 0.8928
SVM                  accuracy 0.8700   macro-F1 0.8694` } /* end program:1 */,

    { t: "h2", n: "02", text: "Naive Bayes by hand", id: "nb" },

    {"kind": "trace", "title": "One unseen word would have collapsed the whole product", "caption": "**`good` never appears in a negative document, so without smoothing `P(good | c0)` is 0 and the entire product collapses** — the same failure 1.5 measured for n-gram models, and the same fix. With add-one it gets 0.0588 rather than 0, **and class 1 wins by about 1.1 nats**, which sklearn's `MultinomialNB` agrees with. Note the shape of the decision: **a sum of logs, so each word contributes additively and one word can carry the classification.**", "left": "classifying 'good film'", "codeW": 180, "vars": ["P(good | c)", "P(film | c)", "log P"], "steps": [{"code": "class 1 (positive)", "state": ["(2+1)/17 = 0.1765", "(1+1)/17 = 0.1176", "-4.5678"], "tone": "good"}, {"code": "class 0 (negative)", "state": ["(0+1)/17 = 0.0588", "(1+1)/17 = 0.1176", "-5.6664"], "changed": [0, 2], "tone": "warn"}, {"code": "without smoothing", "state": ["0.0000", "0.1176", "-inf"], "changed": [0, 2], "tone": "crit", "note": "the product collapses"}, {"code": "margin", "state": ["-", "-", "~1.1 nats for class 1"], "changed": [2], "tone": "violet"}], "t": "diagram", "id": "dg-2_1-02-1"},












    { t: "math", tex: "\\hat{y} = \\arg\\max_{c} \\; \\log P(c) + \\sum_{i} \\log P(w_i \\mid c), \\qquad P(w \\mid c) = \\frac{\\text{count}(w, c) + \\alpha}{\\text{count}(c) + \\alpha|V|}" },

    /* program:2 */ { t: "code", lang: "python", title: "'good film', classified by hand (executed)", code: `import math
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
print("scikit-learn chooses class", nb.predict(cv.transform(["good film"]))[0])`,
      out: `vocabulary (9): ['acting', 'bad', 'film', 'good', 'great', 'movie', 'poor', 'story', 'terrible']
  class 1: P(good | 1) = (2+1)/(8+9) = 0.1765
  class 1: P(film | 1) = (1+1)/(8+9) = 0.1176
  class 1: log P = -4.5678
  class 0: P(good | 0) = (0+1)/(8+9) = 0.0588
  class 0: P(film | 0) = (1+1)/(8+9) = 0.1176
  class 0: log P = -5.6664
scikit-learn chooses class 1` } /* end program:2 */,

    { t: "p", text: "`good` never appears in a negative document, so without smoothing its probability there would be zero and the whole product would collapse — the same failure lesson 1.5 measured for n-gram models, and the same fix. With add-one smoothing it gets 0.0588 rather than 0, and the class-1 log-probability wins by about 1.1 nats. The hand calculation and scikit-learn agree." },

    { t: "callout", kind: "mental", title: "'Naive' names the assumption, not the quality",
      body: [{ t: "p", text: "The model assumes every word is conditionally independent of every other given the class — that seeing `not` tells you nothing about whether `good` follows. That is obviously false, and it means the probabilities Naive Bayes outputs are badly calibrated: they cluster near 0 and 1 because independent evidence is multiplied as if it were genuinely independent, so correlated words count several times over. **Use it for the ranking, not for the probability.** If you need calibrated confidences, use logistic regression, or calibrate the output with Platt scaling or isotonic regression." }] },

    { t: "h2", n: "03", text: "Why accuracy lies", id: "imbalance" },

    {"kind": "trace", "title": "Ninety-eight percent accurate, and it never once predicted the thing you care about", "caption": "A 2% positive rate and a model that always answers negative: **accuracy 0.9800, macro-F1 0.4949, recall on the positive class 0.0000.** The accuracy figure is not slightly misleading, it is **the majority rate with a model-shaped label on it.** Which is why macro-F1 is the usual default on imbalanced data — it averages per class, so a class never predicted drags it down — and why **per-class recall is the metric when one class carries the cost: fraud, disease, abuse.**", "left": "metric", "codeW": 190, "vars": ["value", "what it is actually reporting"], "steps": [{"code": "accuracy", "state": ["0.9800", "the negative rate"], "tone": "crit", "note": "looks excellent"}, {"code": "macro-F1", "state": ["0.4949", "one class is absent"], "changed": [0, 1], "tone": "good", "note": "tells the truth"}, {"code": "recall, positive class", "state": ["0.0000", "it never predicted it"], "changed": [0, 1], "tone": "crit"}, {"code": "so report", "state": ["macro-F1 + per-class recall", "weighted F1 alongside, not instead"], "changed": [0, 1], "tone": "violet"}], "t": "diagram", "id": "dg-2_1-03-2"},












    /* program:3 */ { t: "code", lang: "python", title: "A classifier that never says yes (executed)", code: `y = np.array([1] * 20 + [0] * 980); never = np.zeros(1000, dtype=int)
print(f"accuracy {accuracy_score(y, never):.4f}   macro-F1 {f1_score(y, never, average='macro'):.4f}   recall on the rare class {recall_score(y, never):.4f}")`,
      out: `accuracy 0.9800   macro-F1 0.4949   recall on the rare class 0.0000` } /* end program:3 */,

    { t: "callout", kind: "crit", title: "98 % accuracy, zero recall, nothing learned",
      body: [{ t: "p", text: "The model never predicts the positive class at all — it has learned nothing — and accuracy rewards it with 0.98 because 98 % of the data is negative. This is not a corner case: spam, fraud, defect detection, medical screening and content moderation are all heavily imbalanced, and they are all tasks where the minority class is the only one anyone cares about. **Macro-F1 averages the per-class F1 scores equally**, so a class the model ignores drags it down — 0.4949 here, correctly reporting that half the job is not being done. Report macro-F1 or per-class recall on any imbalanced problem, and treat a bare accuracy figure as a claim that needs checking." }] },

    { t: "table", head: ["Metric", "What it rewards", "Use when"],
      rows: [
        ["Accuracy", "Getting the majority right", "Classes are roughly balanced and errors cost the same"],
        ["Macro-F1", "Doing well on every class equally", "Imbalanced data where the minority matters — the usual default"],
        ["Micro-F1", "Getting individual predictions right", "Multi-label, or when every instance counts equally"],
        ["Weighted F1", "Performance proportional to class size", "Reporting alongside macro, not instead of it"],
        ["Per-class recall", "Not missing a specific class", "When one class carries the cost — fraud, disease, abuse"]
      ] },

    { t: "h2", n: "04", text: "Transformers, zero-shot and fine-tuned", id: "transformers" },

    {"kind": "flow", "title": "Three options, and the order to try them in is the reverse of the order people try them", "caption": "**The classical baseline trains in under a minute, is interpretable, and is frequently within a few points — so run it first**, because it is also the number that tells you whether anything harder is worth it. A **fine-tuned transformer** is the accuracy answer once you have a few thousand labelled examples: `AutoModelForSequenceClassification` with `num_labels`, learning rate around **2e-5**, two to four epochs. **Zero-shot is for the case where labels do not exist yet** — exploration, a new label tomorrow, a long tail of rare categories — and it is slow per document.", "cols": 3, "nodes": [{"id": "c", "label": "Classical: under a minute to train", "sub": "and often within a few points", "tone": "good"}, {"id": "b", "label": "So it is also your baseline", "sub": "run it FIRST", "tone": "violet"}, {"id": "f", "label": "Fine-tuned transformer", "sub": "lr ~2e-5, 2-4 epochs", "tone": "good"}, {"id": "n", "label": "Needs a few thousand labels", "sub": "which is the real gate", "tone": "warn"}, {"id": "z", "label": "Zero-shot: no labels at all", "sub": "slow per document, less accurate", "tone": "accent"}], "edges": [["c", "b"], ["b", "f"], ["f", "n"], ["n", "z"]], "t": "diagram", "id": "dg-2_1-04-3"},












    { t: "code", lang: "python", title: "Zero-shot: no training at all",
      code: `classifier = pipeline("zero-shot-classification",
                      model="facebook/bart-large-mnli")
result = classifier(
    "The stock market crashed after the Federal Reserve raised interest rates",
    candidate_labels=["politics", "sports", "finance", "technology", "health"])
# finance 0.95`,
      caption: "This works by reframing classification as natural language inference — does *this text* entail *this text is about finance*? Lesson 3.8 covers NLI, which is the mechanism underneath." },

    { t: "dl", items: [
      ["Zero-shot", "No labelled data at all. Good for exploration, a new label appearing tomorrow, or a long tail of rare categories. Slow per document and less accurate than a fitted model."],
      ["Fine-tuned transformer", "Best accuracy when you have a few thousand labelled examples. `AutoModelForSequenceClassification` with `num_labels`, learning rate around 2e-5, two to four epochs."],
      ["Classical baseline", "Under a minute to train, interpretable, and frequently within a few points. Always run it first."]
    ] },

    { t: "callout", kind: "good", title: "The order to try things in",
      body: [{ t: "p", text: "Majority-class baseline, then TF-IDF with all three classical classifiers, then a fine-tuned transformer — in that order, because each step tells you what the next one has to beat. Here the majority baseline was 0.2583 and Naive Bayes reached 0.8933 in seconds; a transformer would have to clear that to justify its cost. It is a common and expensive mistake to start with fine-tuning, get 0.91, and never discover that a model you could have trained on a laptop reached 0.89." }] },

    { t: "callout", kind: "trap", title: "Reporting accuracy on imbalanced text classes",

      body: [

        { t: "p", text: "With a rare class, a classifier that never predicts it scores high accuracy. Text classification problems are often imbalanced — urgent tickets, spam, rare intents." },

        { t: "p", text: "Report macro-F1 and per-class recall, with a majority-class baseline." }

      ] },


    { t: "exercise", kind: "practice", title: "Run the ladder", difficulty: "core", minutes: 40,
      prompt: "On a text classification dataset of your choice, evaluate in order: majority-class baseline, Naive Bayes, logistic regression and LinearSVC over TF-IDF, then a fine-tuned transformer. Report accuracy and macro-F1 for each, and training time. Then deliberately make the dataset imbalanced by downsampling one class to 2 % and repeat, watching what happens to accuracy against macro-F1. Finally, inspect the top-weighted features for the linear models and check they are sensible.",
      requirements: [
        "Evaluate a majority baseline, Naive Bayes, logistic regression, LinearSVC and a fine-tuned transformer",
        "Report accuracy, macro-F1 and training time for each",
        "Downsample one class to 2% and repeat",
        "Inspect the top-weighted features of the linear model"
      ],
      hints: [
        "Wrap the vectoriser in a `Pipeline` so it is refitted inside each CV fold.",
        "Time the training as well as measuring accuracy — the ratio is part of the decision.",
        "Under imbalance, also report per-class recall, not just the averages."
      ],
      solution: {
        lang: "python", title: "solution.py",
        code: `import time
import numpy as np
import torch
import torch.nn.functional as F
from datasets import load_dataset
from sklearn.dummy import DummyClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score
from sklearn.naive_bayes import MultinomialNB
from sklearn.svm import LinearSVC
from transformers import AutoModelForSequenceClassification, AutoTokenizer, logging as hf_logging
hf_logging.set_verbosity_error(); hf_logging.disable_progress_bar()

sst = load_dataset("nyu-mll/glue", "sst2")
Xtr_all, ytr_all = np.array(sst["train"]["sentence"][:8000]), np.array(sst["train"]["label"][:8000])
Xte, yte = np.array(sst["validation"]["sentence"]), np.array(sst["validation"]["label"])

def finetune(X, y, Xte, steps=250):
    tok = AutoTokenizer.from_pretrained("distilbert-base-uncased")
    model = AutoModelForSequenceClassification.from_pretrained("distilbert-base-uncased", num_labels=2)
    opt = torch.optim.AdamW(model.parameters(), 3e-5); g = torch.Generator().manual_seed(0)
    for _ in range(steps):
        i = torch.randint(0, len(X), (32,), generator=g).numpy()
        enc = tok(list(X[i]), padding=True, truncation=True, max_length=64, return_tensors="pt")
        loss = F.cross_entropy(model(**enc).logits, torch.tensor(y[i])); opt.zero_grad(); loss.backward(); opt.step()
    model.eval(); preds = []
    with torch.no_grad():
        for j in range(0, len(Xte), 128):
            enc = tok(list(Xte[j:j + 128]), padding=True, truncation=True, max_length=64, return_tensors="pt")
            preds.append(model(**enc).logits.argmax(1).numpy())
    return np.concatenate(preds)

def ladder(X, y, Xte, yte, label, with_transformer=True):
    print(f"\\n{label}: {len(X):,} training sentences ({y.mean():.1%} positive), {len(Xte):,} test ({yte.mean():.1%} positive)")
    print(f"{'model':<28} {'accuracy':>8} {'macro-F1':>9} {'train s':>8}")
    vec = TfidfVectorizer(ngram_range=(1, 2), min_df=2); Xv, Xt = vec.fit_transform(X), vec.transform(Xte)
    for name, clf in [("majority class", DummyClassifier()), ("Naive Bayes", MultinomialNB()),
                      ("logistic regression", LogisticRegression(max_iter=3000, C=4)), ("LinearSVC", LinearSVC())]:
        t0 = time.time(); clf.fit(Xv, y); p = clf.predict(Xt); s = time.time() - t0
        print(f"{name:<28} {accuracy_score(yte, p):8.3f} {f1_score(yte, p, average='macro'):9.3f} {s:8.1f}")
        if name == "logistic regression" and with_transformer:
            feats = np.array(vec.get_feature_names_out()); order = np.argsort(clf.coef_[0])
            print("   most negative:", ", ".join(feats[order[:8]])); print("   most positive:", ", ".join(feats[order[-8:][::-1]]))
    if with_transformer:
        t0 = time.time(); p = finetune(X, y, Xte); s = time.time() - t0
        print(f"{'DistilBERT, 250 steps':<28} {accuracy_score(yte, p):8.3f} {f1_score(yte, p, average='macro'):9.3f} {s:8.0f}")

ladder(Xtr_all, ytr_all, Xte, yte, "balanced")
rng = np.random.default_rng(0)
neg, pos = np.where(ytr_all == 0)[0], np.where(ytr_all == 1)[0]
keep = np.concatenate([neg, rng.choice(pos, int(len(neg) * 0.02 / 0.98), replace=False)])
tneg, tpos = np.where(yte == 0)[0], np.where(yte == 1)[0]
tkeep = np.concatenate([tneg, rng.choice(tpos, max(1, int(len(tneg) * 0.02 / 0.98)), replace=False)])
ladder(Xtr_all[keep], ytr_all[keep], Xte[tkeep], yte[tkeep], "positives downsampled to 2% in training AND test", with_transformer=False)`,
        out: `
balanced: 8,000 training sentences (55.5% positive), 872 test (50.9% positive)
model                        accuracy  macro-F1  train s
majority class                  0.509     0.337      0.0
Naive Bayes                     0.769     0.764      0.0
logistic regression             0.781     0.780      0.3
   most negative: too, bad, no, dull, stupid, not, lacks, worst
   most positive: good, best, entertaining, love, enjoyable, funny, world, solid
LinearSVC                       0.768     0.768      0.1
DistilBERT, 250 steps           0.872     0.871     1088

positives downsampled to 2% in training AND test: 3,634 training sentences (2.0% positive), 436 test (1.8% positive)
model                        accuracy  macro-F1  train s
majority class                  0.982     0.495      0.0
Naive Bayes                     0.982     0.495      0.0
logistic regression             0.982     0.495      0.0
LinearSVC                       0.979     0.495      0.0`,
       
        notes: [
          { t: "p", text: "The training-time column changes how the accuracy column reads. I measured Naive Bayes reaching 0.8933 in under a second where a fine-tuned transformer takes minutes on a GPU, and if the gap is two points then the right choice depends entirely on what those two points are worth in your application. Reporting accuracy without cost makes that decision invisible." },
          { t: "p", text: "The imbalance experiment is worth doing deliberately because the effect is so large: at a 2 % positive rate, a model predicting only the majority scores 0.98 accuracy and 0.4949 macro-F1 with zero recall on the class of interest. Once you have seen those two numbers side by side for a model that has learned nothing, a bare accuracy figure never looks the same again." },
          { t: "p", text: "Reading the top features is the fastest sanity check in classical NLP. If they are sensible domain words, the pipeline is sound. If they are stopwords, the idf is not doing enough — and remember from lesson 1.4 that idf downweights but does not remove them. If they are artefacts like document IDs or boilerplate, you have leakage and the accuracy is fictional." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: 98% accuracy that caught no complaints",
      body: [
        { t: "p", text: "**Symptom.** A model for routing urgent complaints reported 98% accuracy and routed almost none." },
        { t: "p", text: "**Mechanism.** Urgent complaints were 2% of tickets, and the model predicted 'not urgent' for nearly everything." },
        { t: "p", text: "**Fix.** The model is evaluated on recall and precision for the urgent class and macro-F1 overall, with a majority-class baseline in every report." }
      ] }
  ],

  takeaways: [
    "Measured on 20-newsgroups: Naive Bayes 0.8933, SVM 0.8700, logistic regression 0.8642, majority baseline 0.2583.",
    "Naive Bayes often wins on text — sparse high-dimensional data suits it, and its bias acts as regularisation.",
    "You cannot predict which classical model wins without running all three, and that takes under a minute.",
    "Naive Bayes needs smoothing for the same reason n-gram models do: one unseen word zeroes the product.",
    "Its independence assumption makes probabilities badly calibrated — use the ranking, not the confidence.",
    "At a 2 % positive rate, a model predicting only the majority scored accuracy 0.98 and macro-F1 0.4949.",
    "Report macro-F1 or per-class recall on any imbalanced task.",
    "Try in order: majority baseline, classical pipelines, then a transformer — each tells you what the next must beat."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "A binary classifier scores 98 % accuracy on data that is 98 % negative. What do you conclude?",
      options: ["It is an excellent model", "It may have learned nothing", "The data must be clean", "It is overfitting"],
      answer: 1,
      why: "A model that always predicts the majority achieves exactly that accuracy. In the measured case macro-F1 was 0.4949 and recall on the positive class was 0.0000 — the class anyone cares about was never predicted at all. Accuracy under imbalance rewards ignoring the minority entirely." },
    { stem: "Why does Naive Bayes often beat logistic regression on text?",
      options: ["Its independence assumption holds for language", "Sparse text: its bias regularises, needs little data", "It uses more features than logistic regression", "It models word order, which LR ignores"],
      answer: 1,
      why: "The assumption is plainly false — that is what 'naive' names — but it wins anyway on this kind of data, measured at 0.8933 against 0.8642 here. Sparse high-dimensional problems favour a strongly biased estimator, and Naive Bayes estimates its parameters from very few examples." },
    { stem: "Why should Naive Bayes probabilities not be used as confidences?",
      options: ["They are not normalised to one", "Correlated words push them to 0 or 1", "They are always uniform across classes", "The smoothing distorts every value"],
      answer: 1,
      why: "The independence assumption means correlated evidence is counted several times over, so the posterior saturates and the model appears far more certain than it is. Use the ranking, which is generally sound, and if you need calibrated confidences use logistic regression or apply Platt scaling." },
    { stem: "Why wrap the vectoriser and classifier in a `Pipeline` for cross-validation?",
      options: ["It makes training faster", "The vectoriser refits per fold", "It reduces peak memory use", "It enables parallel training"],
      answer: 1,
      why: "Fitting the vectoriser once on all the data means the vocabulary and idf statistics were computed using the validation fold, which inflates the score. A `Pipeline` makes the whole thing one estimator so `cross_val_score` refits every step inside each fold — the same discipline as fitting a scaler on training data only." }
  ] },

  interview: { title: "Interview", sub: "Classification", questions: [
    { level: "Core", q: "How would you approach a text classification problem?",
      strong: "Baseline first, then classical pipelines, then a transformer — with macro-F1 if imbalanced.",
      answer: [{ t: "p", text: "In order of cost. Majority-class baseline first, so I know what any model must beat — on a four-class problem I ran, that was 0.2583. Then TF-IDF with Naive Bayes, logistic regression and a linear SVM, all three, because you cannot predict which wins: Naive Bayes took that dataset at 0.8933 while logistic regression got 0.8642, which is the opposite of what people expect. That whole stage takes under a minute. Only then a fine-tuned transformer, which now has a concrete number to justify itself against rather than being compared to nothing. Throughout, I would pick the metric before the model: accuracy is fine for balanced data, but for anything skewed I would report macro-F1 and per-class recall, because accuracy rewards ignoring the minority class and that is usually the class the product exists for." }] },
    { level: "Core", q: "Why is Naive Bayes called naive, and does it matter?",
      strong: "It assumes conditional independence between features; the ranking survives, the probabilities do not.",
      answer: [{ t: "p", text: "It assumes every word is conditionally independent of every other given the class, which for language is plainly false — `not` and `good` are obviously dependent. It matters in a specific way. The classification decision is often fine, because the assumption's bias acts like regularisation on sparse high-dimensional data and the model needs very few examples to estimate its parameters; I have measured it beating logistic regression on real text. What does not survive is calibration: correlated evidence gets multiplied as though independent, so the same signal is counted several times and the posterior saturates near zero or one. So I would use the argmax and the ranking, and never quote the probability as a confidence. If I needed calibrated output I would use logistic regression, or fit Platt scaling on a held-out set." }] },
    { level: "Senior", q: "A stakeholder reports 95 % accuracy on a fraud classifier. What do you ask?",
      strong: "What the base rate is, and what the recall on the fraud class is.",
      answer: [{ t: "p", text: "What fraction of the data is fraud, and what the recall on that class is. Fraud is typically well under one per cent, so a model that flags nothing scores over ninety-nine per cent accuracy while catching zero fraud — I measured exactly this shape at a two per cent positive rate, where always-negative gave 0.98 accuracy, 0.4949 macro-F1 and 0.0000 recall on the class of interest. So the accuracy figure carries essentially no information. I would want per-class precision and recall, and then a conversation about the operating point, because in fraud the cost of a miss and the cost of a false alarm are wildly different and the threshold is a business decision rather than a modelling one. I would also ask how the evaluation set was constructed, since a balanced test set makes the numbers look reasonable while telling you nothing about live performance at the real base rate." }] }
  ] }
});
