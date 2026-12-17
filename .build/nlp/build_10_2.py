"""Lesson 10.2 — Project: Named Entity Recognition."""
from mk import CALLOUT, Cells, DIAGRAM, DISCLOSE, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson

C = Cells()
C.hidden("""
import os; os.environ["HF_HUB_DISABLE_PROGRESS_BARS"] = "1"
import transformers; transformers.logging.set_verbosity_error()
import datasets; datasets.disable_progress_bars()
""")
LOAD = C.code("data.py: CoNLL-2003 (executed)", '''
import time, numpy as np, torch, torch.nn as nn
from collections import Counter, defaultdict
from datasets import load_dataset
ds = load_dataset("eriktks/conll2003", revision="refs/convert/parquet"); TAGS = ["O", "B-PER", "I-PER", "B-ORG", "I-ORG", "B-LOC", "I-LOC", "B-MISC", "I-MISC"]
print({k: len(v) for k, v in ds.items()}); r = ds["train"][0]; print([(w, TAGS[t]) for w, t in zip(r["tokens"], r["ner_tags"])])
allt = Counter(t for r in ds["train"]["ner_tags"] for t in r); print(f"{allt[0] / sum(allt.values()):.1%} of words are O;", {TAGS[k][2:]: v for k, v in sorted(allt.items()) if k % 2})
''')
F1 = C.code("metrics.py: score whole entities (executed)", '''
def spans(tags):                                                # works for BIO, and for models that start an entity with I-
    out, start, kind = [], None, None
    for i, t in enumerate(list(tags) + ["O"]):
        if start is not None and (t == "O" or t[0] == "B" or t[2:] != kind): out.append((start, i, kind)); start = None
        if t != "O" and start is None: start, kind = i, t[2:]
    return set(out)
def report(gold, pred, show=True):
    tp, g, p = Counter(), Counter(), Counter()
    for a, b in zip(gold, pred):
        A, B = spans(a), spans(b)
        for s in A: g[s[2]] += 1
        for s in B: p[s[2]] += 1
        for s in A & B: tp[s[2]] += 1
    f = lambda t, g, p: 2 * t / (g + p) if g + p else 0.0
    if show: print("   " + "  ".join(f"{k} {f(tp[k], g[k], p[k]):.3f}" for k in sorted(g)) + f"   all {f(sum(tp.values()), sum(g.values()), sum(p.values())):.3f}  (precision {sum(tp.values()) / max(1, sum(p.values())):.3f}, recall {sum(tp.values()) / sum(g.values()):.3f})")
    return f(sum(tp.values()), sum(g.values()), sum(p.values()))
assert spans(["B-PER", "I-PER", "O", "B-LOC", "B-LOC"]) == {(0, 2, "PER"), (3, 4, "LOC"), (4, 5, "LOC")}
words = {s: ds[s]["tokens"] for s in ds}; gold = {s: [[TAGS[t] for t in r] for r in ds[s]["ner_tags"]] for s in ds}
print("every word O: token accuracy", round(np.mean([t == "O" for r in gold["test"] for t in r]), 3), " entity F1", report(gold["test"], [["O"] * len(r) for r in gold["test"]], False))
''')
BASE = C.code("baselines.py: memory, then features (executed; your times will differ)", '''
from sklearn.feature_extraction import DictVectorizer
from sklearn.linear_model import LogisticRegression
gaz = defaultdict(Counter)
for w, t in zip(words["train"], gold["train"]):
    for s, e, k in spans(t): gaz[tuple(w[s:e])][k] += 1
def lookup(w):
    t, i = ["O"] * len(w), 0
    while i < len(w):
        for n in range(6, 0, -1):
            if tuple(w[i:i + n]) in gaz and i + n <= len(w): k = gaz[tuple(w[i:i + n])].most_common(1)[0][0]; t[i:i + n] = ["B-" + k] + ["I-" + k] * (n - 1); i += n; break
        else: i += 1
    return t
print("entity names seen in training"); report(gold["test"], [lookup(w) for w in words["test"]])
shape = lambda w: "".join("X" if c.isupper() else "x" if c.islower() else "0" if c.isdigit() else c for c in w)[:5]
def feats(w, i, prev):
    f = {"w=" + w[i].lower(): 1, "s=" + shape(w[i]): 1, "e3=" + w[i][-3:]: 1, "b3=" + w[i][:3]: 1, "prev=" + prev: 1, "first": i == 0}
    for d in (-2, -1, 1, 2): f[f"{d}=" + (w[i + d].lower() if 0 <= i + d < len(w) else "#")] = 1; f[f"s{d}=" + (shape(w[i + d]) if 0 <= i + d < len(w) else "#")] = 1
    return f
t0 = time.time(); X, y = [], []
for w, t in zip(words["train"], gold["train"]):
    for i in range(len(w)): X.append(feats(w, i, t[i - 1] if i else "O")); y.append(t[i])
vec = DictVectorizer(); lr = LogisticRegression(C=3, max_iter=150, tol=1e-2).fit(vec.fit_transform(X), y); W, b, cls = lr.coef_.T, lr.intercept_, list(lr.classes_); voc = vec.vocabulary_
def tag(w):
    out = []
    for i in range(len(w)): k = [voc[f] for f, v in feats(w, i, out[-1] if out else "O").items() if v and f in voc]; out.append(cls[int((W[k].sum(0) + b).argmax())])
    return out
featp = [tag(w) for w in words["test"]]; print(f"logistic regression on spelling and neighbours, {time.time() - t0:.0f} s"); report(gold["test"], featp)
''')
ALIGN = C.code("align.py: one label per word, several pieces per word (executed)", '''
from transformers import AutoModelForTokenClassification, AutoTokenizer
name = "bert-base-cased"; tok = AutoTokenizer.from_pretrained(name)
def encode(ws, ts=None):
    e = tok(ws, is_split_into_words=True, truncation=True, max_length=128, padding=True, return_tensors="pt")
    if ts is None: return e, None
    lab = torch.full(e["input_ids"].shape, -100)
    for r, t in enumerate(ts):
        prev = None
        for c, w in enumerate(e.word_ids(r)):
            if w is not None and w != prev: lab[r, c] = t[w]    # the first piece carries the label, the rest are ignored
            prev = w
    return e, lab
e, lab = encode([["Blackburn", "signed", "Wolfsburg's", "striker"]], [[3, 0, 3, 0]])
print(list(zip(tok.convert_ids_to_tokens(e["input_ids"][0]), lab[0].tolist())))
''')
TRAIN = C.code("finetune.py: BERT for tagging (executed; your times will differ)", '''
def fit(n, epochs=1, lr=5e-5, bs=16, seed=0):
    torch.manual_seed(seed); m = AutoModelForTokenClassification.from_pretrained(name, num_labels=9, id2label=dict(enumerate(TAGS)), label2id={t: i for i, t in enumerate(TAGS)})
    ix = np.random.default_rng(seed).permutation(len(ds["train"]))[:n]; nt = ds["train"]["ner_tags"]; opt = torch.optim.AdamW(m.parameters(), lr=lr, weight_decay=.01); T = epochs * (n // bs); i = 0; m.train()
    for _ in range(epochs):
        for k in range(0, n - bs + 1, bs):
            e, lab = encode([words["train"][j] for j in ix[k:k + bs]], [nt[int(j)] for j in ix[k:k + bs]])
            for g in opt.param_groups: g["lr"] = lr * min((i + 1) / (T / 10), (T - i) / (.9 * T))
            m(**e, labels=lab).loss.backward(); torch.nn.utils.clip_grad_norm_(m.parameters(), 1.0); opt.step(); opt.zero_grad(); i += 1
    return m.eval()
@torch.no_grad()
def predict(m, ws):
    out = [None] * len(ws); o = np.argsort([len(w) for w in ws])
    for k in range(0, len(ws), 32):
        b = [ws[i] for i in o[k:k + 32]]; e, _ = encode(b); p = m(**e).logits.argmax(-1)
        for r, i in enumerate(o[k:k + 32]):
            t, prev = ["O"] * len(ws[i]), None
            for c, w in enumerate(e.word_ids(r)):
                if w is not None and w != prev: t[w] = TAGS[p[r, c]]
                prev = w
            out[i] = t
    return out
curve = []
for n in (500, 2000, 8000):
    t0 = time.time(); m = fit(n, epochs=3 if n == 500 else 1); bp = predict(m, words["test"]); print(f"{n} sentences, {time.time() - t0:.0f} s"); curve.append((n, report(gold["test"], bp)))
''')
ERR = C.code("errors.py: what kind of mistakes? (executed)", '''
def kinds(gold, pred):
    c = Counter()
    for a, b in zip(gold, pred):
        A, B = spans(a), spans(b)
        for s in A - B:
            hit = [t for t in B if t[0] < s[1] and s[0] < t[1]]
            c["right place, wrong type" if any(t[:2] == s[:2] for t in hit) else "right type, wrong edge" if any(t[2] == s[2] for t in hit) else "wrong type and edge" if hit else "missed"] += 1
        c["invented"] += sum(not any(t[0] < s[1] and s[0] < t[1] for t in A) for s in B)
    return dict(c.most_common())
print("features", kinds(gold["test"], featp)); print("BERT    ", kinds(gold["test"], bp))
seen = {w for w in gaz}; rec = defaultdict(lambda: [0, 0, 0])
for w, g, f, b in zip(words["test"], gold["test"], featp, bp):
    F, B = spans(f), spans(b)
    for s in spans(g): k = "name seen in training" if tuple(w[s[0]:s[1]]) in seen else "new name"; rec[k][0] += 1; rec[k][1] += s in F; rec[k][2] += s in B
for k, (n, a, b) in rec.items(): print(f"{k:22} n={n:5d}  recall: features {a / n:.3f}, BERT {b / n:.3f}")
def entities(text): w = text.replace(".", " .").replace(",", " ,").split(); return [(" ".join(w[s:e]), k) for s, e, k in sorted(spans(predict(m, [w])[0]))]
for t in ("Satya Nadella spoke in Hyderabad, where Microsoft has an office.", "satya nadella spoke in hyderabad.", "Washington beat Boston at home."): print(entities(t))
''')
C.data("c", "print(json.dumps(curve))")
SOL = C.solution("solution.py", '''
lower = [[x.lower() for x in w] for w in words["test"]]
print("lower-cased test, BERT as trained"); report(gold["test"], predict(m, lower))
# put lower-cased copies into training
orig = words["train"]; rng = np.random.default_rng(0); words["train"] = [[x.lower() for x in w] if rng.random() < .3 else w for w in orig]
m2 = fit(8000); words["train"] = orig
print("trained with 30% lower-cased sentences: normal test"); report(gold["test"], predict(m2, words["test"])); print("and lower-cased test"); report(gold["test"], predict(m2, lower))
''', ["The model trained on normal text falls from 0.890 to 0.269 on lower-cased text. Recall is the problem, 0.167, while precision is still 0.696: without capitals it hardly ever dares to mark a name. Capitals were its most important clue.", "With 30% of the training sentences in lower case, the same test gives 0.786, and normal text stays at 0.888 against 0.890. That difference is too small to mean anything after one run. The cure costs a few lines and one more training run. It works because the labels stay right when the case changes."])
C.run(timeout=14000)
g = lambda labels, good, cur=(), note="", lab="": {"label": lab, "note": note, "rowLabels": ["piece", "word", "label"], "colLabels": [str(i) for i in range(9)], "cells": [["[CLS]", "Blackburn", "signed", "Wolf", "##sburg", "'", "s", "striker", "[SEP]"], ["–", "0", "1", "2", "2", "2", "2", "3", "–"], labels], "good": good, "cur": list(cur), "dim": [[r, c] for r in range(3) for c in (0, 8)]}
e = [""] * 9
align = GRID("From words to pieces", "The sentence *Blackburn signed Wolfsburg's striker* has four words and nine pieces.", [
    g(e, [], note="**The tokeniser splits words.** *Wolfsburg's* becomes four pieces, and two special pieces are added. The labels, however, belong to words.", lab="pieces"),
    g(["", "B-ORG", "O", "B-ORG", "", "", "", "O", ""], [[2, 1], [2, 2], [2, 3], [2, 7]], note="**The first piece of each word gets its label.** `word_ids()` tells which word a piece belongs to.", lab="first piece"),
    g(["-100", "B-ORG", "O", "B-ORG", "-100", "-100", "-100", "O", "-100"], [[2, 1], [2, 2], [2, 3], [2, 7]], note="**All others get −100**, which the loss ignores. At prediction time the label of the first piece counts for the whole word.", lab="ignored")], hint="Three steps")
cv = [(500, .761), (2000, .806), (8000, .890)]
curveplot = PLOT("More sentences, better tags", "Entity F1 on the test set. One run per size.", [
    {"label": "without BERT", "series": [], "points": [], "hlines": [{"y": .597, "tone": "muted", "label": "known names 0.597"}, {"y": .814, "tone": "warn", "label": "features 0.814"}], "note": "**Two baselines**, both using all 14,041 training sentences. The upper line is the feature model after it was trained to the end."},
    {"label": "BERT", "series": [S(cv, "accent", label="BERT", dots=True)], "hlines": [{"y": .597, "tone": "muted", "label": "known names 0.597"}, {"y": .814, "tone": "warn", "label": "features 0.814"}], "note": "**BERT** with 2,000 sentences is level with features trained on seven times as many. With 8,000 it is clearly ahead, at 0.890."}],
    xlim=[0, 8600], ylim=[.5, 1.02], xlabel="training sentences for BERT", ylabel="entity F1", hint="Two steps")
blocks = [
    H2("01", "brief", "The brief"),
    P("A news agency wants to link the people, organisations and places in its articles. Build a tagger that marks whole names with the right type. A name that is only half marked cannot be linked, so half a name counts as wrong."),
    TABLE(["File", "Job"], [["`data.py`", "CoNLL-2003: news sentences with four types of names"], ["`metrics.py`", "score whole entities"], ["`baselines.py`", "known names, then spelling and neighbours"], ["`align.py`", "labels for words, model for pieces"], ["`finetune.py`", "BERT on 500, 2,000 and 8,000 sentences"], ["`errors.py`", "sort the mistakes"]]), LOAD,
    P("The labels follow the **BIO** scheme: B starts a name, I continues it, O is outside. 83.3% of all words are O, and that has a consequence for the score."),
    H2("02", "metric", "The metric first"), F1,
    P("A program that answers O for every word gets a token accuracy of **0.825** and finds nothing. Its entity F1 is 0. So never report token accuracy for this task. Here an entity counts only if its start, its end **and** its type are right. The `assert` line tests the function on a small case with two neighbouring places."),
    H2("03", "base", "Two baselines, and a mistake"), BASE,
    P("**Known names** marks every name that occurred in training: F1 0.597. It is good for places and poor for people (0.228), because places repeat and people are new every week."),
    P("The second baseline uses the spelling, the neighbours and the previous tag. It looks worse, 0.508. **Do not believe it.** The call contains `tol=1e-2`, which tells the solver to stop early, and in a check it had stopped after 9 steps. A separate run of the same features with the standard tolerance and `max_iter=400` needed 97 steps and 31 s, and gave this:"),
    TABLE(["Feature model", "LOC", "MISC", "ORG", "PER", "All"], [["stopped after 9 steps", "0.596", "0.436", "0.388", "0.592", "0.508"], ["trained to the end, 97 steps", "0.857", "0.744", "0.749", "0.862", "**0.814**"]], "The second line was measured in a separate run."),
    CALLOUT("trap", "The baseline that nobody finished", "With 0.508 as the baseline, BERT would appear to gain 38 points. The real gain is 8. A weak baseline makes every new model look good, and nobody complains about it. Give the baseline the same care: check `n_iter_`, tune it, and be suspicious when a sensible method loses to a lookup."),
    H2("04", "align", "Labels for words, pieces for the model"), ALIGN, align,
    P("If you forget this step, the labels move one place to the right at each split word, nothing raises an error, and the model learns nonsense. Print one example, as here, before every first training run."),
    H2("05", "train", "Fine-tune BERT"), TRAIN, curveplot,
    P("The model is *cased*, because capitals are evidence. With 500 sentences it is already excellent for people (0.934) and weak for *miscellaneous* (0.640), a type that holds nationalities, events and titles. With 8,000 sentences the total is 0.890. Each size was run once, and the smallest got three epochs instead of one."),
    H2("06", "errors", "Sort the mistakes"), ERR,
    P("Note: the *features* lines here come from the **early-stopped** model of section 3, so read only the BERT lines as results. BERT's largest group is *right place, wrong type*, with 265 cases: it sees that there is a name and confuses, for example, a city with its football club. That fits the data, which has many sports reports."),
    P("BERT finds 85.5% of the new names and 93.6% of those seen in training. This split belongs in every NER report, because in operation most interesting names are new."),
    P("The three sentences at the end show the limits. *Satya Nadella* is right. The same sentence in lower case gives an **empty list**. And *Washington beat Boston at home* gives two places, where a reader sees two teams. The exercise deals with the second one."),
    EX("Make it survive lower case", "advanced", 40, [
        "Chat messages and search queries have no capitals. (a) Measure the trained model on the lower-cased test set. (b) Lower-case 30% of the training sentences, train again, and measure both test sets."],
       ["Say whether precision or recall suffers, and why", "Check what the change costs on normal text", "Name a change of text for which this trick would spoil the labels"],
       "Change only the words, not the tags. Put the original training data back afterwards.", SOL),
    CALLOUT("scenario", "Ninety-seven per cent", "A supplier offers a name tagger with *97% accuracy*. The agency asks for entity F1 on 200 of its own sentences, split into known and new names. The answer is 0.71, and 0.52 for new names. The 97% was token accuracy on text that is mostly O. The contract now names the metric, the test set and the date it was labelled."),
]
L = lesson("10.2",
    lede="**A tagger can be 82% accurate and find nothing.** Score whole names, catch a baseline that was never finished, align labels with subword pieces, and see which names BERT still misses.",
    objectives=["Score whole entities instead of tokens", "Build and check two baselines", "Align word labels with subword pieces", "Fine-tune BERT for tagging", "Sort errors by kind and by new or known names"],
    prerequisites=["1.7", "2.5", "9.2"], blocks=blocks,
    takeaways=["Token accuracy is useless when most words are O.", "An entity counts only with the right start, end and type.", "Check that a baseline has converged before you compare.", "Label the first piece, and give the rest −100.", "Print one aligned example before training.", "Report new and known names separately.", "A cased model depends on capitals; train for lower case if you need it.", "One run per size is an indication, not a proof."],
    quiz=[Q("A tagger has 0.825 token accuracy on this test set. What do you know about its quality?", ["It marks about four of five names the right way", "Nothing: answering O every time gives the same", "It is better than the list of the known names", "It finds the names and confuses some of the types"], 1, "82.5% of the test words are O. Only the entity score shows whether names are found."),
          Q("A feature model gets 0.508 and a simple lookup 0.597. What do you do first?", ["Report that spelling features do not help with names", "Add more features until it has passed the lookup", "Check whether its training has really finished", "Use the lookup as the only baseline in the report"], 2, "The features contain at least as much evidence as the list. A surprising loss points to the training. Here the solver had stopped after 9 steps."),
          Q("*Wolfsburg's* becomes four pieces. Which labels do they get?", ["The word's label on the first piece, −100 on the rest", "B-ORG on every one of the four pieces of the word", "O on all pieces, because the word has been split up", "B-ORG on the last piece, since it closes the name there"], 0, "The loss skips −100, so each word counts once. At prediction time the first piece decides. Labelling all pieces is also possible, but then long words weigh more."),
          Q("On lower-cased text precision is 0.696 and recall 0.167. What happened?", ["The model marks far too many words as names", "The tokeniser cannot read lower-case letters", "The entity score is not defined for such text", "The model misses most of the names completely"], 3, "Low recall means that names are not found. Without capitals the evidence the model relied on is gone, so it answers O.")],
    interview=[IQ("Beginner", "What is the BIO scheme?", "Meaning of the letters and why B is needed.", "Each word gets a label: B for the beginning of a name, I for inside, O for outside, with the type attached. B separates two names that stand next to each other.", "**Likely follow-up:** *Can a model produce I after O?* Yes, so the decoding must handle it. A CRF layer can forbid it."),
               IQ("Intermediate", "How do you evaluate NER?", "Entity F1, per type, new against known.", "With exact entity matches: start, end and type. I report precision, recall and F1 for each type, and recall separately for names that were not in training. Then I sort the errors into missed, invented, wrong edge and wrong type, because each has another remedy.", "**Likely follow-up:** *Is exact matching always right?* No. For search, a partial match can be useful, and then I report it as well. **Misconception:** that high token accuracy means good NER."),
               IQ("Advanced", "Your BERT tagger is good on news and poor on chat messages. What do you do?", "Find the difference, then data.", "I measure what differs: capitals, spelling, sentence length, new types of names. Lower-casing part of the training data is cheap and helped a lot here. Then I label a few hundred real messages, half for the test and half for training, and choose them where the model is unsure.", "**Likely follow-up:** *Why not use an uncased model?* Possible, but it loses the evidence of capitals on normal text."),
               IQ("Expert", "A paper reports a gain of 38 points over a feature baseline. How do you read it?", "Doubt the baseline.", "First I ask whether the baseline was trained to the end and tuned with the same effort. I compare with published numbers for such features on the same data, and look for a simple lookup in the table. Then seeds, the same training size for both, and the same scoring script. Gains this large on an old benchmark usually come from the comparison.", "**Likely follow-up:** *What would convince you?* Code for the baseline, its convergence, and several seeds for both.")])
emit(L, "courses/nlp/lessons/10_projects/10.2.js", "Project: Named Entity Recognition")
