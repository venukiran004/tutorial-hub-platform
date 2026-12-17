"""Lesson 0.3 — Looking at a Corpus Before You Model It."""
from mk import CALLOUT, Cells, DIAGRAM, EX, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson

C = Cells()
SIZE = C.code("The first ten minutes with a text dataset (executed)", '''
import pandas as pd
from datasets import load_dataset
ds = load_dataset("cornell-movie-review-data/rotten_tomatoes")
df = ds["train"].to_pandas()
df["words"] = df.text.str.split().str.len()
print({k: len(v) for k, v in ds.items()})
print("labels:", df.label.value_counts().to_dict())
print(df.words.describe(percentiles=[.5, .95, .99]).round(1).to_dict())
print("empty:", int((df.words == 0).sum()), " exact duplicates:", int(df.text.duplicated().sum()))
for t, y in df.sample(3, random_state=1)[["text", "label"]].values:
    print(y, t[:100])
''')
ZIPF = C.code("A few words do most of the work (executed)", '''
from collections import Counter
from nltk.corpus import brown
words = [w.lower() for w in brown.words() if w[0].isalpha()]
count = Counter(words); freq = [c for _, c in count.most_common()]
n, v = len(words), len(count)
print(f"{n:,} words, {v:,} different")
for k in (10, 100, 1000, 10000):
    print(f"the {k:>6,} most common cover {sum(freq[:k]) / n:.1%} of the text")
once = sum(c == 1 for c in freq)
print(f"seen exactly once: {once:,} ({once / v:.0%} of the vocabulary)")
print("rank x frequency:", {r: r * freq[r - 1] for r in (1, 10, 100, 1000, 10000)})
''')
HEAPS = C.code("The vocabulary never stops growing (executed)", '''
import numpy as np
seen, marks = set(), {}
for i, w in enumerate(words, 1):
    seen.add(w)
    if i % 50_000 == 0 or i in (1000, 10_000): marks[i] = len(seen)
x, y = np.log(list(marks)), np.log(list(marks.values()))
beta, k = np.polyfit(x, y, 1)
for i in (1000, 10_000, 100_000, 500_000, 950_000):
    print(f"after {i:>8,} words: {marks[i]:>6,} different")
print(f"fit: V = {np.exp(k):.1f} * N^{beta:.2f}")
half = len(words) // 2; vocab = set(words[:half])
print(f"words in the second half never seen in the first: {np.mean([w not in vocab for w in words[half:]]):.2%}")
''')
C.data("curves", '''
import math
pts = sorted({int(round(10 ** (i / 10))) for i in range(0, 47) if 10 ** (i / 10) <= len(freq)})
print(json.dumps({"zipf": [[round(math.log10(r), 3), round(math.log10(freq[r - 1]), 3)] for r in pts], "heaps": [[a / 1000, b / 1000] for a, b in sorted(marks.items())], "beta": beta, "k": float(np.exp(k))}))
''')
LEAK = C.code("Near-duplicates across a split inflate the score (executed)", '''
from sklearn.datasets import fetch_20newsgroups
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GroupShuffleSplit, train_test_split
rng = np.random.default_rng(0)
g = fetch_20newsgroups(subset="train", categories=["sci.med", "sci.space", "rec.autos", "talk.politics.misc"], remove=("headers", "footers", "quotes"), data_home="sk")
base = [(t, y) for t, y in zip(g.data, g.target) if len(t.split()) > 30][:400]
noisy = [rng.permutation(4)[0] if rng.random() < .3 else y for _, y in base]      # 30% of the labels are redrawn at random
rows = [(" ".join(w for w in t.split() if rng.random() > .1), y, i) for i, ((t, _), y) in enumerate(zip(base, noisy)) for _ in range(3)]   # each post re-sent 3 times
X, y, group = [r[0] for r in rows], np.array([r[1] for r in rows]), np.array([r[2] for r in rows])
def score(tr, te):
    v = TfidfVectorizer(); m = LogisticRegression(C=100, max_iter=2000).fit(v.fit_transform([X[i] for i in tr]), y[tr])
    return m.score(v.transform([X[i] for i in te]), y[te])
tr, te = train_test_split(np.arange(len(X)), test_size=.25, random_state=0)
print(f"random split       accuracy {score(tr, te):.3f}   test posts with a copy in train: {np.mean(np.isin(group[te], group[tr])):.0%}")
tr, te = next(GroupShuffleSplit(1, test_size=.25, random_state=0).split(X, y, group))
print(f"split by source    accuracy {score(tr, te):.3f}   test posts with a copy in train: {np.mean(np.isin(group[te], group[tr])):.0%}")
''')
SOL = C.solution("solution.py", '''
from datasketch import MinHash, MinHashLSH
texts = list(ds["train"]["text"]) + list(ds["test"]["text"]); n_train = len(ds["train"])
def sketch(t):
    m = MinHash(num_perm=128); w = t.lower().split()
    for s in {" ".join(w[i:i + 3]) for i in range(max(1, len(w) - 2))}: m.update(s.encode())
    return m
sk = [sketch(t) for t in texts]
lsh = MinHashLSH(threshold=0.5, num_perm=128)
for i in range(n_train): lsh.insert(i, sk[i])
hits = [(i, j) for i in range(n_train, len(texts)) for j in lsh.query(sk[i])]
print(f"{len({i for i, _ in hits})} of {len(texts) - n_train} test reviews have a near-duplicate in train")
for i, j in hits[:2]: print(" test :", texts[i][:90]); print(" train:", texts[j][:90])

by = {y: Counter(w for t, l in zip(ds["train"]["text"], ds["train"]["label"]) if l == y for w in t.split()) for y in (0, 1)}
tot = {y: sum(by[y].values()) for y in by}; vocab = set(by[0]) | set(by[1])
lr = {w: np.log((by[1][w] + 1) / (tot[1] + len(vocab))) - np.log((by[0][w] + 1) / (tot[0] + len(vocab))) for w in vocab if by[0][w] + by[1][w] >= 15}
o = sorted(lr, key=lr.get)
print("most negative:", o[:8]); print("most positive:", o[-8:][::-1])
''', ["MinHash found no near-duplicates at a 0.5 overlap, so this published split looks clean. The check took seconds, and the leakage example in the lesson shows what it protects you from. Run it on every dataset you build yourself.", "The word lists are a fast sanity check. Words that describe the topic are expected. An author name, a site name or a piece of boilerplate in the list is a shortcut the model will learn."])
C.run()

cv = C["curves"]
z = cv["zipf"]; top = z[0][1]
zipf = PLOT("Zipf's law in the Brown corpus", "Both axes are powers of ten. Each point is one word at its rank.", [
    {"series": [S(z[:8], "accent", width=3)], "note": "**The most common words.** *the* appears about 70,000 times in a million words. By rank 10 the count is down to about 9,500."},
    {"series": [S(z, "accent", width=3)], "note": "**All 47,524 words.** On these axes the points fall close to a straight line. A straight line here means a power law."},
    {"series": [S(z, "accent", width=3), S([[0, 5], [4.68, 0.32]], "warn", label="rank x count = 100,000", dash=True)], "note": "**Zipf's law.** Count is roughly a constant divided by rank. The dashed line is count = 100,000 / rank. The fit is rough at both ends and good in the middle."},
    {"series": [S(z, "accent", width=3), S([[4.43, 0], [4.68, 0]], "crit", width=6, label="seen once")], "note": "**The long tail.** At the far right, 43% of the vocabulary was seen exactly once. One sighting is not enough to learn what a word means, which is the reason for subword tokens."}],
    xlim=[0, 4.8], ylim=[0, 5.2], xlabel="log10 of rank", ylabel="log10 of count", hint="Four steps")
blocks = [
    H2("01", "look", "Start by looking"),
    P("A **corpus** is a collection of text. A **type** is a distinct word and a **token** is one occurrence of it: *the cat saw the dog* has five tokens and four types. Before you choose a model, spend ten minutes on these questions: how many examples, how long, how balanced, how clean."),
    SIZE,
    P("This dataset is balanced, short and has no exact duplicates. The length numbers decide a setting: 99% of reviews have at most 45 words, so a maximum of 64 to 80 subword tokens will cut almost nothing. And the samples show the text is already lowercased with spaces around punctuation, which a tokeniser should know about."),
    CALLOUT("trap", "Cleaning before you have looked", "A standard cleaning script can delete the signal. In reviews the exclamation marks and the word *not* carry sentiment; in support tickets the error codes are the topic. Look first, then decide what to remove."),
    CALLOUT("tip", "Read fifty examples yourself", "No statistic replaces this. Reading shows you wrong labels, mixed languages, templates, and text in which the label is written. Do it before training and again on the errors."),
    H2("02", "zipf", "Zipf's law: a few words everywhere, most words rarely"),
    ZIPF, zipf,
    MATH("f(r) \\approx \\frac{C}{r}", "The count f of the word at rank r is about a constant C divided by r."),
    P("If *the* is first with about 70,000 uses, then rank 100 has about 900 and rank 10,000 has 7. Two things follow. The ten most common words cover a quarter of the text and say little about its topic, which is why TF-IDF lowers their weight (Lesson 1.4). And almost half of the vocabulary gives a model a single example to learn from."),
    H2("03", "heaps", "Heaps' law: new words keep coming"),
    HEAPS,
    MATH("V(N) \\approx k\\,N^{\\beta}", "V is the number of distinct words after N words of text. β below 1 means the growth slows but never stops."),
    P("After reading half a million words of the corpus, 5.3% of the words in the second half were still new. Any word-level vocabulary meets unknown words in production. Subword tokenisers (Lesson 1.3) solve this by building unknown words from known pieces."),
    H2("04", "split", "Split so the test is honest"),
    P("The test set should answer one question: how well will this work on text we have not seen? Text data often breaks this quietly, because the same message appears several times with small changes."),
    LEAK,
    P("Nothing about the model changed. With a random split, 95% of test posts had a copy in the training data, and the model could look the answer up. It even learned the 30% of labels that we had made random on purpose, which no honest model could predict: the best possible score here is about 0.78. Splitting by source gives 0.55."),
    TABLE(["Your data", "Split by", "Because"], [
        ["Many messages per customer", "customer", "people repeat themselves"], ["News or tickets over time", "date: train on older, test on newer", "topics change, and production is always the future"],
        ["Templates, forwarded mail", "near-duplicate group", "copies leak the answer"], ["Translated or augmented text", "original sentence", "a paraphrase is nearly a copy"]]),
    DIAGRAM("flow", "A text dataset, from raw to ready", "Fit anything that learns from data, including the vocabulary and IDF weights, on the training part only.", cols=5,
            nodes=[N("a", "read 50", "labels, language, noise", "violet"), N("b", "count", "size, length, balance", "accent"), N("c", "find copies", "exact, then MinHash", "warn"), N("d", "split by group", "customer, date, source", "accent"), N("e", "fit on train", "vocabulary, IDF, model", "good")],
            edges=[["a", "b"], ["b", "c"], ["c", "d"], ["d", "e"]]),
    EX("Check a public dataset for leaks and shortcuts", "core", 30, [
        "(a) Use MinHash to find test reviews in Rotten Tomatoes that have a near-duplicate in the training set. (b) For each word seen at least 15 times, compute the smoothed log ratio of its frequency in positive and negative reviews. List the eight strongest words on each side and look for anything that is not about opinion."],
       ["Use word 3-grams and a Jaccard threshold of 0.5", "Report how many test reviews are affected", "Add-one smoothing, so a zero count does not break the log"],
       "`datasketch.MinHashLSH` returns candidates without comparing every pair. Lesson 8.3 explains how.", SOL),
    CALLOUT("scenario", "Ninety-seven percent in the notebook", "A ticket classifier scores 97% offline and about 60% in its first week. The data had 12,000 tickets, but customers reply inside a thread, so most tickets appeared several times with the earlier text quoted below. A random split put the same thread on both sides. The team splits by thread and by date, gets 63% offline, and now has a number it can improve."),
]
L = lesson("0.3",
    lede="**The same classifier scored 0.973 and 0.550 on the same data.** The only change was how the test set was chosen. This lesson covers what to check in a text collection before you model it, and the two laws that every collection follows.",
    objectives=["Profile a text dataset: size, length, balance, duplicates", "Explain types, tokens, Zipf's law and Heaps' law", "Choose a maximum length from the data", "Split by group or by time to avoid leakage", "Find near-duplicates and label shortcuts"],
    prerequisites=["0.1", "0.2"], blocks=blocks,
    takeaways=["Read fifty examples before you train anything.", "Zipf: count is roughly a constant divided by rank; 43% of Brown's words appear once.", "Heaps: the vocabulary keeps growing, so unknown words are certain.", "Choose the maximum length from a percentile, such as the 99th.", "A random split leaks when messages repeat: split by customer, thread or date.", "Fit the vocabulary and IDF on the training set only.", "An unusually high score is a reason to look for copies."],
    quiz=[Q("\"the cat saw the dog\" has how many tokens and types?", ["4 tokens, 5 types", "5 tokens, 5 types", "5 tokens, 4 types", "4 tokens, 4 types"], 2, "Five words in total, and *the* is repeated, so four distinct words."),
          Q("Under Zipf's law, the most common word appears 60,000 times. About how often does the 100th appear?", ["600 times", "6,000 times", "100 times", "59,900 times"], 0, "The count is about a constant divided by the rank, so 60,000 / 100 = 600."),
          Q("A vocabulary is built from a million words. What happens on the next million?", ["No new words appear, because a million words is enough to see them all", "New words keep appearing", "New words appear only if the language changes", "The vocabulary shrinks"], 1, "Heaps' law: growth slows and does not stop. In Brown, 5.3% of the words in the second half were new."),
          Q("A support classifier has several messages per customer. Which split is safest?", ["Random over messages, stratified by label", "Random over messages with several different seeds", "The first 80% of rows in the file", "By customer, so no customer is on both sides"], 3, "Customers repeat wording and topics. Stratifying or changing the seed still puts the same customer on both sides.")],
    interview=[IQ("Beginner", "What is Zipf's law and why does it matter for NLP?", "Connects the law to a design decision.", "The frequency of a word is roughly inversely proportional to its rank. A few words make up most of the text and most words are rare. So common words need down-weighting in bag-of-words models, and rare words need subword tokens or shared embeddings because there are too few examples to learn from.", "**Likely follow-up:** *What share of words occur once?* Often around 40 to 50% of the vocabulary; in Brown it was 43%. **Misconception:** that removing rare words removes much text. It removes many types and few tokens."),
               IQ("Intermediate", "How can a text dataset leak labels into the test set?", "Lists several routes, with a check for each.", "Near-duplicates across the split, several messages from one person or thread, a vocabulary or IDF fitted on all the data, augmentation done before splitting, and label words or templates inside the text. I check with MinHash for copies, split by group or date, fit every transformer inside the training fold, and read the top-weighted words of a linear model.", "**Likely follow-up:** *How would you notice it in production?* The online score drops well below the offline one from the first day, without any drift."),
               IQ("Advanced", "Offline accuracy is 97% and online it is 60%. Walk me through it.", "Orders the checks by likelihood and cost.", "First leakage: look for duplicates and groups across the split and re-score with a split by group and date. Then skew: log the exact text the model receives online and compare it with the training text, including the preprocessing. Then the label mix and the topics: has the population changed? I would also label a hundred online examples by hand, because sometimes the online labels are wrong.", "**Likely follow-up:** *What do you report to the team?* The grouped, time-based score as the new baseline, and why the old number was never reachable.")])
emit(L, "courses/nlp/lessons/00_start/0.3.js", "Looking at a Corpus Before You Model It")
