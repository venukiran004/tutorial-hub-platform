"""Lesson 10.1 — Project: Sentiment Analysis, from TF-IDF to BERT."""
from mk import CALLOUT, Cells, DIAGRAM, DISCLOSE, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson

C = Cells()
C.hidden("""
import os; os.environ["HF_HUB_DISABLE_PROGRESS_BARS"] = "1"
import transformers; transformers.logging.set_verbosity_error()
import datasets; datasets.disable_progress_bars()
""")
LOAD = C.code("data.py: load, look, and define the cost (executed)", '''
import re, time, numpy as np, torch
from collections import Counter
from datasets import load_dataset
sst = load_dataset("stanfordnlp/sst2"); train = sst["train"].shuffle(seed=0).select(range(20_000)); test = sst["validation"]
X, y, Xt, yt = list(train["sentence"]), np.array(train["label"]), list(test["sentence"]), np.array(test["label"])
L = [len(t.split()) for t in X]; Lt = [len(t.split()) for t in Xt]
print(f"train {len(X):,} ({y.mean():.1%} positive, median {np.median(L):.0f} words), test {len(Xt)} ({yt.mean():.1%} positive, median {np.median(Lt):.0f} words)")
overlap = set(t.strip() for t in X) & set(t.strip() for t in Xt); print("test sentences that also appear in train:", len(overlap))
for i in range(4): print(y[i], repr(X[i][:80]))
''')
BASE = C.code("baselines.py: a lexicon and a linear model (executed)", '''
from nltk.sentiment import SentimentIntensityAnalyzer
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegressionCV
from sklearn.metrics import f1_score
from sklearn.pipeline import make_pipeline
P, cost = {}, {}
def record(name, f, fit=0.0): t0 = time.perf_counter(); P[name] = np.asarray(f(Xt)); cost[name] = (fit, 1000 * (time.perf_counter() - t0) / len(Xt)); show(name)
def show(n): p = P[n] > .5; print(f"{n:26} accuracy {np.mean(p == yt):.3f}  macro F1 {f1_score(yt, p, average='macro'):.3f}  train {cost[n][0]:6.0f} s  {cost[n][1]:6.2f} ms per sentence")
P["always positive"] = np.ones(len(yt)); cost["always positive"] = (0, 0); show("always positive")
v = SentimentIntensityAnalyzer(); record("VADER lexicon", lambda t: [(v.polarity_scores(s)["compound"] + 1) / 2 for s in t])
t0 = time.time(); lin = make_pipeline(TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True, token_pattern=r"\\S+"), LogisticRegressionCV(Cs=[1, 3, 10, 30], l1_ratios=(0,), use_legacy_attributes=False, max_iter=2000, cv=3, n_jobs=4)).fit(X, y)
record("TF-IDF + logistic", lambda t: lin.predict_proba(t)[:, 1], time.time() - t0)
w = lin[1].coef_.ravel(); names = np.array(lin[0].get_feature_names_out()); print("most negative", names[w.argsort()[:7]].tolist()); print("most positive", names[w.argsort()[-7:][::-1]].tolist())
''')
BERT = C.code("finetune.py: two sizes of BERT (executed; your times will differ)", '''
from transformers import AutoModelForSequenceClassification, AutoTokenizer
def encode(tok, t): return tok(t, padding=True, truncation=True, max_length=64, return_tensors="pt")
@torch.no_grad()
def predict(m, tok, t):
    m.eval(); o = np.argsort([len(s) for s in t]); out = np.empty(len(t))
    for k in range(0, len(t), 64): ix = o[k:k + 64]; out[ix] = m(**encode(tok, [t[i] for i in ix])).logits.softmax(-1)[:, 1].numpy()
    return out
def finetune(name, lr, epochs, seed=0, bs=32):
    torch.manual_seed(seed); tok = AutoTokenizer.from_pretrained(name); m = AutoModelForSequenceClassification.from_pretrained(name, num_labels=2); opt = torch.optim.AdamW(m.parameters(), lr=lr, weight_decay=.01)
    rng = np.random.default_rng(seed); T = epochs * (len(X) // bs); i = 0; m.train()
    for _ in range(epochs):
        order = rng.permutation(len(X)); chunks = [sorted(c, key=lambda j: L[j]) for c in np.array_split(order, len(X) // (bs * 50))]      # batches of similar length waste less padding
        bats = [c[k:k + bs] for c in chunks for k in range(0, len(c), bs)]; rng.shuffle(bats) if False else None
        for b in (bats[j] for j in rng.permutation(len(bats))):
            for g in opt.param_groups: g["lr"] = lr * min((i + 1) / (T / 10), max(0.0, (T - i) / (.9 * T)))
            loss = m(**encode(tok, [X[j] for j in b]), labels=torch.tensor(y[b])).loss; loss.backward(); torch.nn.utils.clip_grad_norm_(m.parameters(), 1.0); opt.step(); opt.zero_grad(); i += 1
    return m, tok
nets = {}
for label, name, lr, ep in (("small BERT (4 layers)", "google/bert_uncased_L-4_H-256_A-4", 1e-4, 2), ("DistilBERT (6 layers)", "distilbert-base-uncased", 3e-5, 1)):
    t0 = time.time(); nets[label] = finetune(name, lr, ep); record(label, lambda t: predict(*nets[label], t), time.time() - t0)
''')
SLICE = C.code("errors.py: which sentences does the extra cost fix? (executed)", '''
neg = re.compile(r"\\b(not|never|no|nothing|n't|without|hardly)\\b|n't"); but = re.compile(r"\\b(but|although|though|yet|despite)\\b")
slices = {"all": np.ones(len(Xt), bool), "has a negation": np.array([bool(neg.search(t)) for t in Xt]), "has a contrast": np.array([bool(but.search(t)) for t in Xt]), "neither": np.array([not neg.search(t) and not but.search(t) for t in Xt])}
models = ["VADER lexicon", "TF-IDF + logistic", *nets]; print(" " * 23 + "".join(f"{m[:17]:>19}" for m in models))
for s, k in slices.items(): print(f"{s:15} n={k.sum():4d} " + "".join(f"{np.mean((P[m] > .5)[k] == yt[k]):19.3f}" for m in models))
a, b = (P["TF-IDF + logistic"] > .5) == yt, (P["DistilBERT (6 layers)"] > .5) == yt; print(f"DistilBERT fixes {np.sum(~a & b)} errors of the linear model and adds {np.sum(a & ~b)}")
boot = np.random.default_rng(0).integers(0, len(yt), (2000, len(yt))); d = (b.astype(float) - a)[boot].mean(1); print(f"gain {b.mean() - a.mean():.3f}, 95% interval {np.quantile(d, .025):.3f} to {np.quantile(d, .975):.3f}")
c = np.abs(P["DistilBERT (6 layers)"] - .5); bad = np.where(~b)[0]
for i in bad[np.argsort(-c[bad])][:4]: print(f"  P(positive) {P['DistilBERT (6 layers)'][i]:.2f}, label {yt[i]}: {Xt[i][:100]}")
''')
CASC = C.code("cascade.py: pay for BERT only when it helps (executed)", '''
pl, pb = P["TF-IDF + logistic"], P["DistilBERT (6 layers)"]; conf = np.abs(pl - .5); pts = []
for share in (0, .1, .2, .3, .5, 1):
    k = np.argsort(conf)[:int(share * len(conf))]; p = pl.copy(); p[k] = pb[k]; ms = cost["TF-IDF + logistic"][1] + share * cost["DistilBERT (6 layers)"][1]
    pts.append((share, float(np.mean((p > .5) == yt)))); print(f"send the least sure {share:4.0%} to DistilBERT: accuracy {pts[-1][1]:.3f}, {ms:5.2f} ms per sentence")
''')
C.data("p", "print(json.dumps({'pts': pts}))")
SOL = C.solution("solution.py", '''
probe = ["not bad", "not good", "i could not stop smiling", "i would not recommend it", "nothing about it was boring", "the acting was never less than superb"]; want = [1, 0, 1, 0, 1, 1]
for m, f in (("TF-IDF + logistic", lambda t: lin.predict_proba(t)[:, 1]), *((n, lambda t, n=n: predict(*nets[n], t)) for n in nets)):
    p = f(probe); print(f"{m:24}", [round(float(v), 2) for v in p], f" right {np.sum((p > .5) == want)}/{len(want)}")
swap = [("the {} director made a good film", ("french", "nigerian", "korean", "american")), ("{} gave a fine performance", ("he", "she", "they"))]
for tpl, words in swap: print(tpl, {w: round(float(predict(*nets["DistilBERT (6 layers)"], [tpl.format(w)])[0]), 3) for w in words})
''', ["The linear model gets one of six right. It adds up word weights, so *could not stop smiling* is a sum of negative words. DistilBERT gets four. It still gives *nothing about it was boring* a probability of 0.03 and is undecided (0.54) about *i would not recommend it*, a sentence no product can afford to misread. A test accuracy of 0.888 does not show this; a small set of sentences written on purpose does.", "Changing the nationality or the pronoun moves the score by at most 0.002 in these templates. That is a good sign and a very small test. A serious check uses many templates, names and dialects, and neutral sentences as well as clearly positive ones."])
C.run()

pts = C["p"]["pts"]
curve_ = lambda n: [[100 * a, b] for a, b in pts[:n]]
plot = PLOT("What each share of BERT calls buys", "Accuracy on 872 test sentences when the sentences the linear model is least sure about go to DistilBERT.", [
    {"label": "linear only", "series": [S(curve_(6), "muted", width=1)], "points": [{"x": 0, "y": pts[0][1], "tone": "accent", "label": f"{pts[0][1]:.3f}"}], "note": "**Nothing goes to BERT.** 0.05 ms per sentence."},
    {"label": "20%", "series": [S(curve_(6), "muted", width=1), S(curve_(3), "accent", width=3)], "points": [{"x": 20, "y": pts[2][1], "tone": "accent", "label": f"{pts[2][1]:.3f}"}], "note": "**One sentence in five.** Accuracy rises by 5.9 points, 60% of the full gain, for a fifth of the cost."},
    {"label": "50%", "series": [S(curve_(6), "muted", width=1), S(curve_(5), "accent", width=3)], "points": [{"x": 50, "y": pts[4][1], "tone": "accent", "label": f"{pts[4][1]:.3f}"}], "note": "**Half of them.** 0.884, which is 97% of the gain. Where the linear model is sure, the two models nearly always agree."},
    {"label": "all", "series": [S(curve_(6), "accent", width=3)], "points": [{"x": 100, "y": pts[5][1], "tone": "accent", "label": f"{pts[5][1]:.3f}"}], "note": "**All of them.** The second half doubles the cost and adds 0.3 points."}],
    xlim=[-4, 112], ylim=[.77, .91], xlabel="% of sentences sent to DistilBERT", ylabel="accuracy", hint="Four steps")
blocks = [
    H2("01", "brief", "The brief"),
    P("A film site wants to sort review sentences into positive and negative, two million a day. The question is not only *which model is best* but *how much is the better model worth*. You will build four models, from a word list to DistilBERT, and then combine two of them."),
    TABLE(["File", "Job"], [["`data.py`", "load SST-2, check sizes, balance and overlap"], ["`baselines.py`", "always positive, a lexicon, TF-IDF with logistic regression"], ["`finetune.py`", "fine-tune two sizes of BERT"], ["`errors.py`", "compare on negation and contrast, test the difference"], ["`cascade.py`", "send only hard sentences to BERT"]]),
    LOAD,
    P("Look at the lengths. The training set consists mostly of **phrases** with a median of 7 words, cut out of sentences, while the test set has whole sentences with a median of 19. Training and test data differ, so cross-validation on the training set would give a score that is too optimistic. This is a property of SST-2 that many tutorials do not mention."),
    H2("02", "base", "Baselines first"),
    BASE,
    P("The word list reaches 0.659 without any training. The linear model gets 0.788 in eleven seconds. Its weights are readable: *not* counts as negative, and the pair *not too* as positive. It has learned a few word pairs, not how negation works."),
    H2("03", "bert", "Fine-tuning"),
    BERT,
    P("The small BERT gains three points over the linear model and DistilBERT ten. DistilBERT had **one** pass over the data and the small one two. The times come from a busy laptop CPU; compare them with each other, not with a GPU."),
    H2("04", "errors", "Where the gain comes from"),
    SLICE,
    P("Every model is weaker on sentences with a negation or a contrast such as *but*. This is also where DistilBERT helps most: 14.5 points on negation against 8.5 on the remaining sentences. It repairs 130 errors and introduces 43 new ones, so the models are not simply ordered from worse to better. The interval for the gain, 7.2 to 13.1 points, is far from zero."),
    P("Read the confident mistakes. *Hilariously inept and ridiculous* is labelled positive, and the reviewer may have meant it as praise. Some errors are the model's, and some show that the label is open to debate. Both belong in your report."),
    CALLOUT("trap", "Choosing on the test set", "The cascade below compares several shares on the test data to show the trade-off. In a real project you choose the share on validation data and measure once on the test set. Otherwise the reported score is partly luck."),
    H2("05", "cascade", "Pay only where it helps"),
    P("The linear model is nearly free, and its probability tells you when it is unsure. A **cascade** lets it answer the clear cases and passes the rest on."),
    CASC, plot,
    P("For two million sentences a day, 19 ms each is about 10.5 hours of one machine like this; with half of them it is 5.3 hours at almost the same accuracy."),
    EX("Test it on purpose", "advanced", 35, [
        "(a) Write six sentences with negations and test all models. (b) Change only the nationality or the pronoun in a sentence and check that the score stays the same."],
       ["Write the expected answer before you run the models", "Include negations that make a sentence positive", "Say what your test does not cover"],
       "A test like this is a list of inputs with expected labels, plus templates with a slot for the word that should not matter.", SOL),
    H2("06", "report", "What to put in the report"),
    TABLE(["Decision", "Evidence"], [["Ship the cascade at 50%", "0.884 against 0.888 for half the compute"], ["Known weakness", "negation: 0.859 against 0.909 on plain sentences"], ["Before release", "labels from our own reviews, share chosen on validation data"], ["After release", "share sent to BERT per day: if it climbs, the input has changed"]]),
    CALLOUT("scenario", "The dashboard that liked complaints", "The site adds its app-store reviews to the same model. Scores rise, although the support team sees more complaints. Customers write *love that it crashes every time*. The model learned from film critics. The team labels 300 app reviews, finds an accuracy of 0.71 on them, and adds 2,000 labelled app reviews to the training set before the dashboard is shown again."),
]
L = lesson("10.1",
    lede="**DistilBERT beats a linear model by ten points and costs several hundred times more per sentence.** This project builds both, finds out where the ten points come from, and gets almost all of them for half the price.",
    objectives=["Check a data set for length, balance and overlap", "Build baselines that make the final number meaningful", "Fine-tune two sizes of BERT", "Locate the gain with slices and an interval", "Combine a cheap and an expensive model"],
    prerequisites=["2.2", "2.10", "9.2"], blocks=blocks,
    takeaways=["Compare training and test inputs before you train anything.", "A word list, a linear model and BERT show what each step is worth.", "Average accuracy hides weak spots; measure negation separately.", "A better model also makes new mistakes.", "A paired interval shows whether a gain is real.", "A cascade uses the cheap model's confidence to save cost.", "Choose the cascade's share on validation data.", "A handful of written test sentences finds errors the average hides."],
    quiz=[Q("SST-2's training set has a median length of 7 words and the test set 19. What follows?", ["Scores from cross-validation may not predict the test score", "The test set is wrong and has to be cut to about 7 words first", "Training on it is impossible for a Transformer model", "Length never matters for a bag-of-words model"], 0, "Cross-validation measures performance on short phrases. The test asks about whole sentences, with more negation and contrast."),
          Q("DistilBERT fixes 130 errors and adds 43. What does this tell you?", ["The test set contains 173 wrong labels", "The linear model should be used for everything", "The comparison was made on different sentences", "The models make partly different mistakes"], 3, "If one model were simply better everywhere, it would add no errors. Different mistakes are what makes combining models useful."),
          Q("In the cascade, which sentences go to the expensive model?", ["A random sample of fixed size each day", "Those where the cheap model's probability is near 0.5", "The longest ones, because they take more time to read", "Those that the cheap model labels as negative"], 1, "The distance from 0.5 measures how sure the linear model is. The unsure cases are where a better model can change the answer."),
          Q("The share of sentences sent to BERT doubles within a week. What do you do first?", ["Retrain both models on the old training data", "Raise the threshold until the share falls again", "Read a sample of the sentences that are sent", "Switch the linear model off completely"], 2, "The cheap model is less sure than before, which suggests new kinds of input. Reading a sample shows what changed.")],
    interview=[IQ("Beginner", "Which baseline would you use for sentiment, and why?", "Names a simple model and what it shows.", "The majority class first, to know what doing nothing gives. Then TF-IDF with logistic regression. It trains in seconds, its weights can be read, and it shows how much a Transformer has to add to be worth its cost.", "**Misconception:** that a baseline is only for students. It is the number that gives every later number a meaning."),
               IQ("Intermediate", "Your model has 89% accuracy. How do you find out what is wrong with the other 11%?", "Uses slices, confident errors and label review.", "I measure slices such as negation, contrast and length, then read the most confident mistakes. I sort them into wrong label, missing knowledge and language the model does not handle. The largest group decides the next step.", "**Likely follow-up:** *And if labels are wrong?* I estimate the share on a sample and fix the test set first."),
               IQ("Advanced", "Design sentiment analysis for two million sentences a day on a small budget.", "Gives a cascade with numbers and monitoring.", "A linear model answers the clear cases and a distilled Transformer the rest. I choose the share on validation data where the accuracy curve flattens; in my project half the traffic kept 97% of the gain. I batch by length, quantise the Transformer, and track the share that is passed on as a drift signal.", "**Likely follow-up:** *What breaks this?* A cheap model that is confident and wrong. Its calibration has to be checked."),
               IQ("Expert", "How would you show that a sentiment model is fair enough to deploy?", "Counterfactual tests, real data per group, and limits.", "I change names, pronouns and nationalities in templates and measure the shift in score. Then I compare error rates per group on real labelled text, including dialects, since templates are too clean. I state which groups are not covered. If decisions about people depend on the score, I ask whether sentiment is the right tool at all.", "**Likely follow-up:** *The template test passes. Are you done?* No. It tests only the words in my templates.")])
emit(L, "courses/nlp/lessons/10_projects/10.1.js", "Project: Sentiment Analysis, from TF-IDF to BERT")
