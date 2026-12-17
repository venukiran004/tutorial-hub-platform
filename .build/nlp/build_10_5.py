"""Lesson 10.5 — Project: Classifying Long Documents, and Explaining the Answer."""
from mk import CALLOUT, Cells, DIAGRAM, DISCLOSE, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson

C = Cells()
C.hidden("""
import os; os.environ["HF_HUB_DISABLE_PROGRESS_BARS"] = "1"
import transformers; transformers.logging.set_verbosity_error()
import datasets; datasets.disable_progress_bars()
import logging; logging.getLogger("httpx").setLevel(logging.ERROR)
""")
LOAD = C.code("data.py: posts that do not fit in a model (executed)", '''
import re, time, numpy as np, torch, torch.nn.functional as F
from sklearn.datasets import fetch_20newsgroups
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from transformers import AutoModel, AutoTokenizer
groups = ["comp.graphics", "comp.sys.mac.hardware", "rec.autos", "rec.sport.hockey", "sci.med", "sci.space", "talk.politics.guns", "talk.religion.misc"]
def load(s): d = fetch_20newsgroups(subset=s, categories=groups, remove=("headers", "footers", "quotes"), data_home="sk"); k = [i for i, t in enumerate(d.data) if len(t.split()) >= 20]; return [d.data[i] for i in k], d.target[k], d.target_names
X, y, names = load("train"); Xt, yt, _ = load("test"); name = "sentence-transformers/all-MiniLM-L6-v2"; tok = AutoTokenizer.from_pretrained(name); body = AutoModel.from_pretrained(name).eval()
n = np.array([len(i) for i in tok(Xt, verbose=False)["input_ids"]]); print(len(X), "training and", len(Xt), "test posts; tokens: median", int(np.median(n)), " 95th percentile", int(np.percentile(n, 95)), " longest", n.max()); print(f"longer than 128 tokens: {np.mean(n > 128):.0%}, longer than 512: {np.mean(n > 512):.0%}")
''')
LONG = C.code("long.py: four ways to handle the length (executed; your times will differ)", '''
@torch.no_grad()
def embed(seqs, mask=None):                                     # list of id lists -> one vector each
    o = np.argsort([len(s) for s in seqs]); out = np.empty((len(seqs), 384), np.float32)
    for k in range(0, len(seqs), 64):
        ix = o[k:k + 64]; b = [[101] + seqs[i] + [102] for i in ix]; L = max(map(len, b)); x = torch.tensor([s + [0] * (L - len(s)) for s in b]); w = (x > 0).long()
        h = body(input_ids=x, attention_mask=w).last_hidden_state; out[ix] = ((h * w[..., None]).sum(1) / w.sum(1, keepdim=True)).numpy()
    return out
unit = lambda M: M / np.linalg.norm(M, axis=1, keepdims=True)
ids = {s: tok(list(d), add_special_tokens=False, verbose=False)["input_ids"] for s, d in (("train", X), ("test", Xt))}
def first(s): return unit(embed([i[:126] for i in ids[s]]))
def head_tail(s): return unit(embed([i if len(i) <= 126 else i[:63] + i[-63:] for i in ids[s]]))
def chunks(s, size=126, step=100, most=20):
    own, seqs = [], []
    for k, i in enumerate(ids[s]):
        for a in list(range(0, max(1, len(i) - size + step), step))[:most]: own.append(k); seqs.append(i[a:a + size])
    v = unit(embed(seqs)); own = np.array(own); return unit(np.stack([v[own == k].mean(0) for k in range(len(ids[s]))]))
res = {}; t0 = time.time(); lin = make_pipeline(TfidfVectorizer(sublinear_tf=True, min_df=2, stop_words="english"), LogisticRegression(C=10, max_iter=2000)).fit(X, y); res["TF-IDF, whole text"] = lin.predict(Xt); print(f"{'TF-IDF, whole text':28} {np.mean(res['TF-IDF, whole text'] == yt):.3f}   on posts over 128 tokens {np.mean((res['TF-IDF, whole text'] == yt)[n > 128]):.3f}   {time.time() - t0:4.0f} s")
clf = {}
for k, f in (("first 126 tokens", first), ("first and last 63", head_tail), ("average of chunks", chunks)):
    t0 = time.time(); a, b = f("train"), f("test"); clf[k] = (LogisticRegression(C=10, max_iter=2000).fit(a, y), b); p = clf[k][0].predict(b); res[k] = p; print(f"{k:28} {np.mean(p == yt):.3f}   on posts over 128 tokens {np.mean((p == yt)[n > 128]):.3f}   {time.time() - t0:4.0f} s")
pp = (lin.predict_proba(Xt) + clf["average of chunks"][0].predict_proba(clf["average of chunks"][1])) / 2; res["TF-IDF and chunks, averaged"] = pp.argmax(1); print(f"{'TF-IDF and chunks, averaged':28} {np.mean(pp.argmax(1) == yt):.3f}   on posts over 128 tokens {np.mean((pp.argmax(1) == yt)[n > 128]):.3f}")
''')
EXPL = C.code("explain.py: three ways to ask which words mattered (executed)", '''
head = clf["first 126 tokens"][0]; W, b0 = torch.tensor(head.coef_, dtype=torch.float32), torch.tensor(head.intercept_, dtype=torch.float32)
def logits(e, w): h = body(inputs_embeds=e, attention_mask=w).last_hidden_state; v = (h * w[..., None]).sum(1) / w.sum(1, keepdim=True); return F.normalize(v, dim=-1) @ W.T + b0
emb = body.embeddings.word_embeddings
def parts(i): s = [101] + i[:126] + [102]; return torch.tensor([s]), torch.ones(1, len(s), dtype=torch.long)
def occlusion(x, w, c):
    X_ = x.repeat(x.shape[1], 1); X_[torch.arange(len(X_)), torch.arange(len(X_))] = 103                       # replace one token at a time by [MASK]
    with torch.no_grad(): return (logits(emb(x), w)[0, c] - logits(emb(X_), w.repeat(len(X_), 1))[:, c]).numpy()
def gradients(x, w, c): e = emb(x).detach().requires_grad_(True); logits(e, w)[0, c].backward(); return (e.grad * e.detach()).sum(-1)[0].numpy()
def integrated(x, w, c, steps=24):
    e = emb(x).detach(); z = emb(torch.zeros_like(x)).detach(); a = ((torch.arange(steps) + .5) / steps)[:, None, None]; p = (z + a * (e - z)).requires_grad_(True); logits(p, w.repeat(steps, 1))[:, c].sum().backward(); return ((e - z) * p.grad.mean(0)).sum(-1)[0].detach().numpy()
METHODS = {"occlusion": occlusion, "gradient x input": gradients, "integrated gradients": integrated}
k = next(i for i in range(len(Xt)) if names[yt[i]] == "sci.space" and 40 < n[i] < 90 and res["first 126 tokens"][i] == yt[i]); x, w = parts(ids["test"][k]); c = int(yt[k]); t = tok.convert_ids_to_tokens(x[0]); print("predicted", names[c], "|", " ".join(Xt[k].split())[:200])
for m, f in METHODS.items(): s = f(x, w, c); print(f"{m:21}", [(t[i], round(float(s[i]), 2)) for i in np.argsort(-s)[:6]])
''')
FAITH = C.code("faithful.py: is the explanation true? (executed)", '''
pick = [i for i in range(len(Xt)) if 40 < n[i] < 126 and res["first 126 tokens"][i] == yt[i]][:60]; rng = np.random.default_rng(0); drop = {m: [] for m in [*METHODS, "random words"]}; fr = (.05, .1, .2, .4)
for i in pick:
    x, w = parts(ids["test"][i]); c = int(yt[i])
    with torch.no_grad(): full = logits(emb(x), w).softmax(-1)[0, c].item()
    for m in drop:
        s = METHODS[m](x, w, c) if m in METHODS else rng.random(x.shape[1]); s = s.copy(); s[[0, -1]] = -1e9; o = np.argsort(-s); rows = []
        for q in fr: x2 = x.clone(); x2[0, o[:max(1, int(q * x.shape[1]))]] = 103; rows.append(x2)
        with torch.no_grad(): drop[m].append(full - logits(emb(torch.cat(rows)), w.repeat(len(fr), 1)).softmax(-1)[:, c].numpy())
print("average fall in the predicted probability when the top words are hidden"); print(" " * 22 + "".join(f"{q:>8.0%}" for q in fr))
for m, v in drop.items(): print(f"{m:22}" + "".join(f"{z:8.3f}" for z in np.mean(v, 0)))
''')
SHORT = C.code("shortcuts.py: what the linear model relies on (executed)", '''
v, l = lin[0], lin[1]; w_ = np.array(v.get_feature_names_out())
for k, g in enumerate(names): print(f"{g:22}", w_[np.argsort(-l.coef_[k])[:8]].tolist())
full = fetch_20newsgroups(subset="train", categories=groups, data_home="sk"); ft = fetch_20newsgroups(subset="test", categories=groups, data_home="sk"); leak = make_pipeline(TfidfVectorizer(sublinear_tf=True, min_df=2, stop_words="english"), LogisticRegression(C=10, max_iter=2000)).fit(full.data, full.target)
a = leak.score(ft.data, ft.target); d2 = fetch_20newsgroups(subset="test", categories=groups, remove=("headers", "footers", "quotes"), data_home="sk"); print(f"trained with email headers left in: test with headers {a:.3f}, the same posts without them {leak.score(d2.data, d2.target):.3f}")
lw = np.array(leak[0].get_feature_names_out()); print("what it learned:", {names[k]: lw[np.argsort(-leak[1].coef_[k])[:4]].tolist() for k in (1, 7)})
''')
C.data("f", "print(json.dumps({'fr': fr, 'drop': {m: np.mean(v, 0).tolist() for m, v in drop.items()}}))")
SOL = C.solution("solution.py", '''
P = pp; conf, ok = P.max(1), P.argmax(1) == yt; o = np.argsort(-conf); cum = np.cumsum(ok[o]) / np.arange(1, len(ok) + 1)
for a in (.97, .95, .9): k = np.where(cum >= a)[0]; print(f"accuracy of {a:.0%} on the items answered: answer {(k[-1] + 1) / len(ok) if len(k) else 0:.0%}, send the rest to a person")
junk = ["asdf qwer zxcv", "Der Zug nach Berlin hat heute Verspaetung.", "Mix the flour with two eggs and bake for an hour."]; s = tok(junk, add_special_tokens=False)["input_ids"]
q = (lin.predict_proba(junk) + clf["average of chunks"][0].predict_proba(unit(embed(s)))) / 2
for t, r in zip(junk, q): print(f"{names[r.argmax()]:22} {r.max():.2f}  {t}")
''', ["Answer the 75% of posts with the highest confidence and 97% of those answers are right; at 95% accuracy the system can take 85%. Choose the point from the cost of an error, on posts that were not used to train the model.", "The three junk texts get probabilities of 0.25 to 0.30, where 0.125 would be a pure guess among eight groups. The model always names a group, because it has no way to say *none of these*. A cut-off near 0.5 would catch these three. Test the cut-off on real off-topic text before you rely on it."])
C.run()


K = C["f"]
fr = [int(100 * v) for v in K["fr"]]
line = lambda m, tone, lab: S(list(zip(fr, K["drop"][m])), tone, label=lab, width=3, dots=True)
rnd, gi, oc, ig = line("random words", "warn", "random words"), line("gradient x input", "violet", "gradient × input"), line("occlusion", "good", "occlusion"), line("integrated gradients", "accent", "integrated gradients")
plot = PLOT("Is the explanation true?", "Hide the words that a method calls important and watch the probability of the predicted group. The faster it falls, the better the method found the words that mattered. Average of 60 posts.", [
    {"label": "random", "series": [rnd], "note": "**Start with random words.** Hiding 10% of the tokens at random already costs 0.34 of probability. Without this line, any method looks convincing."},
    {"label": "gradient", "series": [rnd, gi], "note": "**Gradient × input** follows the random line: 0.33 at 10%, and at 40% it is worse than random. Its highlights look like an explanation and carry almost no information about this model."},
    {"label": "all", "series": [rnd, gi, oc, ig], "note": "**Occlusion and integrated gradients** are clearly above random. Integrated gradients is best at every point here: 0.66 at 10% and 0.81 at 40%."}],
    xlim=[0, 43], ylim=[0, 1.3], xlabel="tokens hidden, %", ylabel="fall in probability", hint="Three steps")
blocks = [
    H2("01", "brief", "The brief"),
    P("Sort discussion posts into eight groups. Half of them are longer than 128 tokens and the longest has more than 19,000, so a Transformer cannot read them in one pass. Then answer the question every user asks: **why this group?** And check that your answer is true."),
    TABLE(["File", "Job"], [["`data.py`", "posts without headers, signatures and quotations"], ["`long.py`", "four ways to deal with the length, and a combination"], ["`explain.py`", "three methods that score each word"], ["`faithful.py`", "hide the top words and see whether the prediction falls"], ["`shortcuts.py`", "what the model uses that it should not"]]),
    LOAD, H2("02", "length", "Longer than the model"),
    DIAGRAM("compare", "What the model gets to see", "The same long post, three times.", columns=[
        {"title": "First part", "tone": "warn", "items": ["tokens 1 to 126", "one pass", "blind to everything after"]},
        {"title": "First and last", "tone": "accent", "items": ["63 tokens from each end", "one pass", "often holds topic and conclusion"]},
        {"title": "Chunks", "tone": "good", "items": ["windows of 126, 26 shared", "up to 20 passes", "average the vectors"]}]),
    LONG,
    P("Two results deserve attention. First, TF-IDF wins among the single models: 0.873 against 0.861 for the best encoder. A topic is mostly a matter of vocabulary, and TF-IDF reads the whole text in four seconds. Second, the two kinds of model make different mistakes, so their average reaches 0.886."),
    P("For the encoder, reading more helps on the long posts: 0.873 with the first part, 0.879 with both ends, 0.888 with chunks. Chunks cost almost three times as much computing."),
    TABLE(["Method", "Choose it when"], [["First part", "the topic is stated early: news, emails"], ["First and last", "there is a conclusion: reports, reviews"], ["Chunks", "the evidence can be anywhere"], ["A model with a long context, such as ModernBERT or Longformer", "distant parts must be read together, and you have a GPU"], ["TF-IDF", "always, as the baseline to beat"]]),
    H2("03", "explain", "Which words mattered?"),
    P("**Occlusion** hides one token at a time and records how far the score falls. **Gradient × input** takes one derivative at the actual text. **Integrated gradients** averages the derivative on the way from an empty text to the real one."),
    MATH("\\text{IG}_i = (x_i - z_i) \\cdot \\frac{1}{m} \\sum_{k=1}^{m} \\frac{\\partial f\\big(z + \\tfrac{k - 0.5}{m}(x - z)\\big)}{\\partial x_i}", "x is the embedding of the text and z that of an empty one, here all padding tokens. The scores add up to f(x) − f(z), up to a small error from using m = 24 steps."),
    EXPL,
    P("Occlusion and integrated gradients both point to *moon* and *jupiter*. Gradient × input names pieces like *cis* and *opponents*. The three methods disagree about the same prediction, so at least one of them is wrong. A picture of highlighted words cannot tell you which."),
    H2("04", "faithful", "Test the explanation"), FAITH, plot,
    CALLOUT("trap", "A plausible explanation is not a true one", "People accept a highlight when it matches what they would have looked at. That measures agreement with people, not with the model. Always hide the highlighted words and compare the fall with random words. Here one of three well-known methods does no better than chance."),
    H2("05", "shortcuts", "The right answer for the wrong reason"), SHORT,
    P("With email headers left in, accuracy is 0.942. The same model scores 0.816 on the same posts without headers, lower than the 0.873 of a model that never saw them. It learned to use addresses and subject lines. A test set that contains the same headers would never have shown it."),
    P("Even the clean model has doubtful features: *kent* and *koresh* for religion are a person who wrote there and a news story of 1993. They work on this test set and will fail on posts written today."),
    EX("Decide when to answer", "advanced", 35, [
        "(a) Find the share of posts the combined model can answer at 97%, 95% and 90% accuracy. (b) Give it three texts that belong to no group and look at the probabilities."],
       ["Sort by confidence, then take a running accuracy", "Compare the junk probabilities with a pure guess", "Say how you would choose the cut-off in a real project"],
       "Sort the posts by the highest probability. The running mean of *correct* at position k is the accuracy if you answer only the first k.", SOL),
    CALLOUT("scenario", "The hospital letters", "A hospital sorts incoming letters by department with 96% accuracy in testing. In use it falls to 80%. Integrated gradients, checked against random words, points to the fax header: each department's letters had come from a few practices. The team strips headers, tests on letters from practices the model has never seen, and gets an honest 88% to improve from."),
]
L = lesson("10.5",
    lede="**With email headers in the text, the classifier scores 0.942. Without them, the same model falls to 0.816.** Sort posts that are too long for the model, ask which words decided, and test whether that explanation is true.",
    objectives=["Compare four ways to handle long texts", "Score words with occlusion and gradients", "Test an explanation against random words", "Find features a model should not use", "Decide which items to send to a person"],
    prerequisites=["2.1", "9.4"], blocks=blocks,
    takeaways=["Measure text length before you choose a model.", "Reading only the start is cheap and often close to the best.", "Chunks help when the evidence can be anywhere.", "A linear model on the whole text is a strong baseline for topics.", "Models that make different mistakes are worth averaging.", "Test explanations by hiding words, with random words as the control.", "Remove what gives the answer away: headers, names, templates.", "Answer the confident cases and pass on the rest."],
    quiz=[Q("Why does TF-IDF beat the encoders on this task?", ["It was trained on far more posts than the encoders were", "Topics show in the vocabulary, and it reads the whole text", "It knows the order of the words inside every single sentence", "Its predictions are averaged over several chunks"], 1, "The words alone nearly decide the group, and the linear model is also fitted on this data from the first weight to the last."),
          Q("Hiding a method's top words lowers the probability as much as hiding random words. What follows?", ["The words it names are not the ones the model used", "The model ignores all the words in the text", "The classifier must be trained again for many more epochs", "Random words are the best explanation available"], 0, "If the named words mattered more than others, hiding them would hurt more. The method fails the test, whatever its highlights look like."),
          Q("Accuracy is 0.942 with headers and 0.816 without. What has happened?", ["Headers make the posts too long for the model to read in full", "The test posts without headers are mislabelled", "The model leans on headers, which give the group away", "The vocabulary is too small to cover the headers"], 2, "It learned a shortcut. Where the headers are missing or different, it has less to go on than a model that never had them."),
          Q("What do the chunks share 26 tokens for?", ["To make all chunks of a post equally long", "To reduce the number of passes through the model for each post", "To give the first chunk a larger weight", "So that a phrase cut by one border is whole in the next"], 3, "Without overlap, a sentence on the border is split in two and neither chunk sees it complete.")],
    interview=[IQ("Beginner", "How do you classify a document longer than the model's limit?", "Names at least three options and a baseline.", "Use the first part, the first and the last part, or overlapping chunks whose vectors or predictions I combine. I also try a linear model on the whole text, because it has no limit.", "**Likely follow-up:** *How do you combine chunks?* Average the vectors, or take the maximum if one passage is enough to decide. **Misconception:** that cutting the text always hurts a lot. Measure it."),
               IQ("Intermediate", "How would you explain one prediction of a Transformer?", "A method, its cost, and a check.", "I use occlusion for a short text because it is easy to explain, or integrated gradients because it needs only a fixed number of passes. Then I hide the top words and compare with random ones before I show the result to anybody.", "**Likely follow-up:** *Why not attention weights?* They show where information is mixed, not what changed the output, and different weights can give the same prediction."),
               IQ("Advanced", "How do you find out that a model uses a shortcut?", "Feature inspection, counterfactual tests, splits by source.", "I read the strongest features of a linear model trained on the same data, remove suspicious parts and measure again, and split by source so the test contains authors or sites the model never saw. A large fall in any of these shows a shortcut.", "**Likely follow-up:** *And then?* Remove it from the data if possible, or add examples in which the shortcut points the wrong way."),
               IQ("Expert", "Regulation asks for an explanation of every decision. What do you offer?", "Separates audiences, validates, knows the limits.", "I first ask who reads it and what they may do with it. If the stakes are high I prefer a model that can be read directly, such as a linear one, and accept a small loss of accuracy. With a Transformer I give validated word scores, the confidence, similar past cases, and a route to a person. I state that word scores describe the model's behaviour, not a legal reason.", "**Likely follow-up:** *What do you store?* Text, model version, scores and the explanation, for as long as appeals are possible.")])
emit(L, "courses/nlp/lessons/10_projects/10.5.js", "Project: Classifying Long Documents, and Explaining the Answer")
