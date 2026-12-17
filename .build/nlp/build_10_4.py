"""Lesson 10.4 — Project: Finding Duplicate Questions."""
from mk import CALLOUT, Cells, DIAGRAM, DISCLOSE, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson

C = Cells()
C.hidden("""
import os; os.environ["HF_HUB_DISABLE_PROGRESS_BARS"] = "1"
import transformers; transformers.logging.set_verbosity_error()
import datasets; datasets.disable_progress_bars()
import logging; logging.getLogger("httpx").setLevel(logging.ERROR)
""")
LOAD = C.code("data.py: pairs, and why they leak (executed)", '''
import time, numpy as np, torch, torch.nn.functional as F
from datasets import load_dataset
raw = load_dataset("sentence-transformers/quora-duplicates", "pair-class", split="train"); rng = np.random.default_rng(0)
A, B, y = np.array(raw["sentence1"], object), np.array(raw["sentence2"], object), np.array(raw["label"]); print(f"{len(y):,} pairs, label 0: {np.mean(y == 0):.1%}, label 1: {np.mean(y == 1):.1%}")
for k in (0, 1): i = np.where(y == k)[0][5]; print(k, "|", A[i], "|", B[i])
dup = y == 1; print("label names:", raw.features["label"].names)
# group questions that are linked by any pair, so a question never crosses the split
parent = {}
def find(x):
    while parent.setdefault(x, x) != x: parent[x] = parent[parent[x]]; x = parent[x]
    return x
for a, b in zip(A, B): parent[find(a)] = find(b)
g = np.array([hash_ for hash_ in map(lambda q: int(__import__("hashlib").md5(str(find(q)).encode()).hexdigest()[:8], 16) % 100, A)])
tr, va, te = np.where(g < 80)[0], np.where((g >= 80) & (g < 90))[0], np.where(g >= 90)[0]; q_tr = set(A[tr]) | set(B[tr]); r = rng.permutation(len(y)); rt = r[:len(te)]; q_r = set(A[r[len(te):]]) | set(B[r[len(te):]])
print(f"questions in test that also occur in train: random split {np.mean([a in q_r for a in A[rt]]):.0%}, grouped split {np.mean([a in q_tr for a in A[te]]):.0%}")
tr, va, te = rng.permutation(tr)[:40000], rng.permutation(va)[:4000], rng.permutation(te)[:4000]; d = dup.astype(int)
''')
SCORE = C.code("baselines.py: word overlap and a ready-made encoder (executed)", '''
from sentence_transformers import CrossEncoder, SentenceTransformer
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics import average_precision_score, f1_score, precision_recall_curve
tf = TfidfVectorizer(sublinear_tf=True).fit(np.concatenate([A[tr], B[tr]])); cos = lambda ix: np.asarray(tf.transform(A[ix]).multiply(tf.transform(B[ix])).sum(1)).ravel()
mini = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2"); enc = lambda t: mini.encode(list(t), normalize_embeddings=True, batch_size=128); bi = lambda ix: (enc(A[ix]) * enc(B[ix])).sum(1)
def best_cut(s, t): p, r, c = precision_recall_curve(t, s); f = 2 * p * r / (p + r + 1e-9); return c[min(f.argmax(), len(c) - 1)]
S = {}
def show(n, f): sv, st = f(va), f(te); c = best_cut(sv, d[va]); S[n] = (sv, st, c); print(f"{n:28} average precision {average_precision_score(d[te], st):.3f}   F1 {f1_score(d[te], st > c):.3f} at cut {c:.2f}")
print(f"always duplicate             F1 {f1_score(d[te], np.ones(len(te))):.3f}"); show("TF-IDF cosine", cos); show("MiniLM bi-encoder", bi)
''')
CROSS = C.code("cross.py: train a cross-encoder (executed; your times will differ)", '''
from transformers import AutoModelForSequenceClassification, AutoTokenizer
name = "google/bert_uncased_L-4_H-256_A-4"; tok = AutoTokenizer.from_pretrained(name); torch.manual_seed(0); ce = AutoModelForSequenceClassification.from_pretrained(name, num_labels=1)
def batch(ix): return tok(list(A[ix]), list(B[ix]), padding=True, truncation=True, max_length=64, return_tensors="pt")
@torch.no_grad()
def cross(ix): ce.eval(); return np.concatenate([ce(**batch(ix[k:k + 128])).logits[:, 0].sigmoid().numpy() for k in range(0, len(ix), 128)])
opt = torch.optim.AdamW(ce.parameters(), lr=1e-4, weight_decay=.01); T = 2 * len(tr) // 32; t0 = time.time(); ce.train()
for i in range(T):
    b = tr[np.arange(i * 32, i * 32 + 32) % len(tr)]; lr = 1e-4 * min((i + 1) / (T / 10), (T - i) / (.9 * T))
    for gr in opt.param_groups: gr["lr"] = lr
    F.binary_cross_entropy_with_logits(ce(**batch(b)).logits[:, 0], torch.tensor(d[b], dtype=torch.float)).backward(); torch.nn.utils.clip_grad_norm_(ce.parameters(), 1.0); opt.step(); opt.zero_grad()
print(f"{time.time() - t0:.0f} s"); show("our cross-encoder", cross)
z = lambda s, m: (s - m.mean()) / m.std(); comb = lambda i: z(S["MiniLM bi-encoder"][i], S["MiniLM bi-encoder"][0]) + z(S["our cross-encoder"][i], S["our cross-encoder"][0]); c = best_cut(comb(0), d[va]); print(f"{'both, added':28} average precision {average_precision_score(d[te], comb(1)):.3f}   F1 {f1_score(d[te], comb(1) > c):.3f}")
''')
SEARCH = C.code("search.py: check a new question against 50,000 old ones (executed; your times will differ)", '''
pool = list(dict.fromkeys(np.concatenate([B[te][d[te] == 1], rng.permutation(np.unique(np.concatenate([A[tr], B[tr]])))[:50000 - int(d[te].sum())]]).tolist())); where = {q: i for i, q in enumerate(pool)}
qs = [i for i in te if d[i] == 1 and A[i] not in where][:400]; want = np.array([where[B[i]] for i in qs]); E = enc(pool); t0 = time.perf_counter(); R = enc(A[qs]) @ E.T; t1 = time.perf_counter(); top = np.argsort(-R, 1)[:, :20]; print(f"{len(pool):,} stored questions, {len(qs)} new ones, {1000 * (t1 - t0) / len(qs):.1f} ms per question to search")
def ce_score(q, c): ce.eval(); e = tok([q] * len(c), c, padding=True, truncation=True, max_length=64, return_tensors="pt"); return ce(**e).logits[:, 0].sigmoid().detach().numpy()
t0 = time.perf_counter(); rr = np.array([t[np.argsort(-(ce_score(A[i], [pool[j] for j in t]) + R[k, t]))] for k, (i, t) in enumerate(zip(qs, top))]); t2 = time.perf_counter() - t0
for n, M in (("bi-encoder", top), ("then rerank the top 20", rr)): print(f"{n:24} the linked duplicate is first {np.mean(M[:, 0] == want):.3f}, in the first five {np.mean((M[:, :5] == want[:, None]).any(1)):.3f}")
print(f"reranking adds {1000 * t2 / len(qs):.0f} ms per question")
miss = [k for k in range(len(qs)) if rr[k, 0] != want[k]][:4]
for k in miss: print(f"  asked: {A[qs[k]][:70]}\\n  found: {pool[rr[k, 0]][:70]}\\n  label: {pool[want[k]][:70]}")
''')
CUT = C.code("threshold.py: choose the cut-off from the cost of a mistake (executed)", '''
sv, st = comb(0), comb(1); rows = []
for target in (.7, .8, .9, .95):
    p, r, c = precision_recall_curve(d[va], sv); ok = np.where(p[:-1] >= target)[0]
    if not len(ok): print(f"precision wanted {target:.2f}: no cut-off reaches it on validation"); continue
    cut = c[ok[0]]; hit = st > cut; rows.append((target, float(d[te][hit].mean()), float(hit[d[te] == 1].mean()))); print(f"precision wanted {target:.2f}: on test precision {rows[-1][1]:.3f}, duplicates found {rows[-1][2]:.3f}")
''')
C.data("pr", '''
o = {}
for n in S: p, r, _ = precision_recall_curve(d[te], S[n][1]); k = np.linspace(0, len(p) - 1, 120).astype(int); o[n] = [[round(float(r[i]), 4), round(float(p[i]), 4)] for i in k]
print(json.dumps(o))
''')
SOL = C.solution("solution.py", '''
probe = [("How do I learn Python?", "What is the best way to learn Python?", 1), ("How do I learn Python?", "How do I learn Java?", 0), ("Is it safe to eat raw eggs?", "Is it not safe to eat raw eggs?", 1), ("How can I lose weight?", "How can I gain weight?", 0), ("Who won the 2018 World Cup?", "Who won the 2014 World Cup?", 0), ("What is AI?", "What does artificial intelligence mean?", 1)]
u, v = enc([a for a, _, _ in probe]), enc([b for _, b, _ in probe]); s1 = (u * v).sum(1); s2 = [float(ce_score(a, [b])[0]) for a, b, _ in probe]
for (a, b, t), x, z_ in zip(probe, s1, s2): print(f"same={t}  bi {x:.2f}  cross {z_:.2f}   {a} | {b}")
sym = [abs(float(ce_score(a, [b])[0]) - float(ce_score(b, [a])[0])) for a, b in zip(A[te[:200]], B[te[:200]])]; print(f"cross-encoder, order swapped: average change {np.mean(sym):.3f}, largest {np.max(sym):.3f}")
''', ["Each model fails where the other does not. *Lose weight* and *gain weight* get 0.92 from the cross-encoder, although the meanings are opposite. *What is AI* against *artificial intelligence* gets 0.80 from the bi-encoder and 0.02 from the cross-encoder, which has never learned the abbreviation. Six questions prove nothing about the average. They tell you what to add to the training data: opposites, numbers and abbreviations.", "Being a duplicate does not depend on the order, but a cross-encoder reads the pair as one text. Swapping changes the score by 0.058 on average and by 0.494 in the worst case, enough to change the answer. Score both orders and average them, or train with both orders."])
C.run(timeout=14000)


K = C["pr"]
cv = lambda n, tone, lab: S([p for p in K[n] if p[0] > .004], tone, label=lab, width=2.8)
tfc, bic, crc = cv("TF-IDF cosine", "warn", "TF-IDF"), cv("MiniLM bi-encoder", "violet", "bi-encoder"), cv("our cross-encoder", "accent", "cross-encoder")
plot = PLOT("Precision against recall", "4,000 test pairs, of which 33.7% are duplicates. Each point is one possible cut-off.", [
    {"label": "word overlap", "series": [tfc], "hlines": [{"y": .337, "tone": "muted", "label": "guessing"}], "note": "**TF-IDF** is far above guessing, and it never becomes precise: two questions can share all their rare words and ask different things."},
    {"label": "bi-encoder", "series": [tfc, bic], "hlines": [{"y": .337, "tone": "muted", "label": "guessing"}], "note": "**The bi-encoder** compares meanings and is better at every useful point. Average precision goes from 0.503 to 0.747."},
    {"label": "cross-encoder", "series": [tfc, bic, crc], "hlines": [{"y": .337, "tone": "muted", "label": "guessing"}], "note": "**Our cross-encoder**, trained for two epochs on 40,000 pairs, is only slightly better on average: 0.759. Adding the two scores gives 0.795, because they make different mistakes."}],
    xlim=[0, 1], ylim=[.2, 1.12], xlabel="recall: duplicates found", ylabel="precision", hint="Three steps")
blocks = [
    H2("01", "brief", "The brief"),
    P("A question site wants to tell people *this has been asked before*. Two jobs: decide whether **two** questions mean the same, and find the duplicate of a new question among **50,000** old ones in milliseconds. A wrong merge annoys people more than a missed one."),
    TABLE(["File", "Job"], [["`data.py`", "404,290 Quora pairs, split so that no question is on both sides"], ["`baselines.py`", "word overlap and a ready-made sentence encoder"], ["`cross.py`", "train a small BERT that reads both questions together"], ["`search.py`", "find, then rerank"], ["`threshold.py`", "turn a score into a decision"]]),
    H2("02", "split", "Split by question, not by pair"), LOAD,
    P("The same question occurs in many pairs. With a random split, 48% of the test questions also occur in training, and the model can remember them. So link all questions that share a pair into one group, and put whole groups on one side. The overlap falls to 0%."),
    H2("03", "base", "Two baselines"), SCORE,
    P("Look at the first line: calling **everything** a duplicate gives F1 0.504. So TF-IDF's 0.616 is a smaller achievement than it sounds. Average precision is the better summary here, because it looks at every cut-off; guessing gets 0.337."),
    P("One warning about the bi-encoder: the makers of `all-MiniLM-L6-v2` list Quora duplicates among its training data, so it has probably seen some of these questions. Its score may be too high for your own data."),
    H2("04", "cross", "A cross-encoder"),
    DIAGRAM("compare", "Two ways to compare", "One can be prepared in advance, the other cannot.", columns=[
        {"title": "Bi-encoder", "tone": "good", "items": ["encodes each question alone", "vectors are stored", "50,000 comparisons: one matrix product", "never sees both texts together"]},
        {"title": "Cross-encoder", "tone": "accent", "items": ["reads both questions in one input", "nothing can be stored", "one model pass per pair", "can compare word by word"]}]),
    CROSS, plot,
    H2("05", "search", "Search 50,000 questions"), SEARCH,
    P("The bi-encoder finds the linked duplicate first in 77% of the cases and in the first five in 93%, at about 3 ms per question. Then comes the surprise: reranking with our cross-encoder makes it **worse**, 0.735 against 0.772, even though we add the bi-encoder's score to it."),
    P("Why? We trained it on **pairs from the data set**, where the non-duplicates are often quite different. In the search, all 20 candidates are similar, and that is a harder task it never practised. The reranker in lesson 9.4 helped because it was trained on search results. The cure is to train with **hard negatives**: pairs that the bi-encoder ranks high and that are not duplicates."),
    P("Read the misses too. *Is it worth buying iPhone 7?* counts as an error because the linked answer was *Is iPhone 7 worth buying?*. Most of these four results would please a user. The label names one right answer and others exist, so the real quality is higher than 77%."),
    CALLOUT("trap", "A better classifier is not automatically a better ranker", "The cross-encoder has the higher average precision on pairs and the lower hit rate in the search. Both numbers are right; they describe different inputs. Evaluate each part on the inputs it will see in the system."),
    H2("06", "cut", "From score to decision"), CUT,
    P("The cut-offs were chosen on validation data and hold on the test set: whoever asks for 0.90 gets 0.905. But the price is steep. At 90% precision the system finds only 20% of the duplicates, at 95% fewer than 2%."),
    TABLE(["What happens with the result", "Precision needed", "Duplicates found"], [["show *similar questions* as a hint", "0.70", "75.5%"], ["ask the author *is it one of these?*", "0.80", "55.9%"], ["merge without asking", "0.95 or more", "1.6%"]], "The right-hand column comes from the run above."),
    EX("Break it on purpose", "advanced", 35, [
        "(a) Write six pairs that test opposites, numbers and abbreviations, and compare both models. (b) Swap the order of 200 pairs and measure how much the cross-encoder's score changes."],
       ["State the right answer before you run it", "Name one thing to add to the training data", "Propose a fix for the order problem"],
       "A cross-encoder sees *[CLS] A [SEP] B [SEP]*. Nothing forces it to give the same score for B, A.", SOL),
    CALLOUT("scenario", "The merged refunds", "A shop merges duplicate help questions automatically at a cut-off with 80% precision. *How do I get a refund?* and *How do I refuse a refund?* become one page. The team goes back to showing the old question as a suggestion, stores whether people accept it, and after two months has thousands of hard negatives from its own customers."),
]
L = lesson("10.4",
    lede="**The cross-encoder wins on pairs and makes the search worse.** Decide whether two questions mean the same, search 50,000 of them in milliseconds, and find out why a better model does not always make a better system.",
    objectives=["Split pairs without leaking questions", "Judge F1 against the trivial answer", "Compare a bi-encoder with a cross-encoder", "Evaluate a search and its reranker", "Choose a cut-off from the cost of an error"],
    prerequisites=["2.4", "9.4"], blocks=blocks,
    takeaways=["In pair data, split by connected items, not by pairs.", "Always compute F1 for *everything is positive*.", "Bi-encoders search. Cross-encoders judge a few candidates.", "Train a reranker on the kind of candidates it will get.", "Two models with different mistakes are worth combining.", "Higher precision can cost almost all the recall.", "Check whether a ready-made model has seen your test data.", "One labelled answer does not mean that the others are wrong."],
    quiz=[Q("With a random split, 48% of test questions also occur in training. What is the danger?", ["The training set becomes too small for the model", "The test score is too high for new questions", "The duplicates become too rare in the test set", "The cut-off cannot be computed on this split any more"], 1, "The model can recognise questions it has seen and their partners. New questions offer no such help."),
          Q("Reranking lowered the hit rate. What is the most likely cause?", ["The bi-encoder returned too few candidates for it", "Cross-encoders cannot be used for ranking texts", "It was never trained on candidates this similar", "The stored vectors had not been normalised to length one"], 2, "In its training pairs many non-duplicates are easy. The first 20 search results are all close, so small differences decide."),
          Q("Always answering *duplicate* gives F1 0.504. Why so much?", ["Recall is 1 and a third of the pairs are duplicates", "Half of all the pairs in the test set are duplicates", "F1 ignores the pairs that are predicted wrongly", "The cut-off was tuned on the same test pairs before"], 0, "Precision is 0.337 and recall 1, so F1 = 2 × 0.337 × 1 / 1.337 = 0.504. The metric needs this reference point."),
          Q("The site wants to merge duplicates without asking anybody. What do the numbers say?", ["Use a cut-off of 0.32, which has the best F1 score", "Use the bi-encoder alone, because it is the fastest", "Merge everything above 80% precision and correct it later", "Only very few can be merged safely; suggest the rest"], 3, "At 95% precision the system finds 1.6% of the duplicates. A suggestion costs little when it is wrong.")],
    interview=[IQ("Beginner", "What is the difference between a bi-encoder and a cross-encoder?", "Separate against joint reading, and what that means for speed.", "A bi-encoder turns each text into a vector on its own, so vectors can be stored and compared quickly. A cross-encoder reads both texts together and gives one score. It is usually more accurate and needs a model pass for every pair.", "**Likely follow-up:** *When do you use both?* Bi-encoder to find candidates, cross-encoder to order them. **Misconception:** that adding the second step always helps."),
               IQ("Intermediate", "How do you split a data set of text pairs?", "Leakage through shared items.", "I build a graph with texts as nodes and pairs as edges, and assign whole connected components to train, validation or test. Then I check that no text is on two sides.", "**Likely follow-up:** *What if one component is huge?* Put it in training, or cut weak links, and report it."),
               IQ("Advanced", "What are hard negatives and where do you get them?", "Definition, sources, the risk of false negatives.", "Examples that look similar to the right answer and are wrong. I take high-ranked search results that are not labelled as matches, or results that users rejected. Some of them are unlabelled matches, so I remove those that a strong cross-encoder scores very high.", "**Likely follow-up:** *Why not only hard ones?* The model then forgets the easy cases. Mix both."),
               IQ("Expert", "Your offline metric improves and users click less. What do you check?", "Mismatch between evaluation and use.", "Whether the offline inputs are like the real ones: candidates from the live search rather than labelled pairs. Whether the labels miss good answers. Whether the cut-off moved, so fewer suggestions appear. Whether it got slower. Then I rebuild the offline test from logged searches and run an A/B test.", "**Likely follow-up:** *Which do you trust?* The online test for the decision, and the offline test to choose what to try.")])
emit(L, "courses/nlp/lessons/10_projects/10.4.js", "Project: Finding Duplicate Questions")
