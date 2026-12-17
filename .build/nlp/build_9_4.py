"""Lesson 9.4 — Sentence Embeddings: Bi-Encoders and Cross-Encoders."""
import math

from mk import CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson

C = Cells()
C.hidden('''
import os; os.environ["HF_HUB_DISABLE_PROGRESS_BARS"] = "1"
import transformers; transformers.logging.set_verbosity_error()
import datasets; datasets.disable_progress_bars()
''')
STS = C.code("Raw BERT is a poor sentence encoder (executed)", '''
import time, numpy as np, torch, torch.nn.functional as F
from datasets import load_dataset
from scipy.stats import spearmanr
from sentence_transformers import CrossEncoder, SentenceTransformer
from transformers import AutoModel, AutoTokenizer
sts = load_dataset("sentence-transformers/stsb", split="test"); A, B, gold = list(sts["sentence1"]), list(sts["sentence2"]), np.array(sts["score"])
print(len(gold), "pairs, scored by people. Example:", (A[0], B[0], round(gold[0], 2)))
@torch.no_grad()
def embed(m, t, texts, how):
    out = []
    for k in range(0, len(texts), 64):
        e = t(texts[k:k + 64], padding=True, truncation=True, max_length=96, return_tensors="pt"); h = m(**e).last_hidden_state; w = e["attention_mask"][..., None]
        out.append(h[:, 0] if how == "cls" else h.mean(1) if how == "with padding" else (h * w).sum(1) / w.sum(1))
    return F.normalize(torch.cat(out), dim=-1).numpy()
rho = lambda u, v: spearmanr((u * v).sum(1), gold)[0]
bt, bm = AutoTokenizer.from_pretrained("bert-base-uncased"), AutoModel.from_pretrained("bert-base-uncased").eval()
for how in ("cls", "with padding", "mean"): print(f"bert-base, {how:14} rank correlation {rho(embed(bm, bt, A, how), embed(bm, bt, B, how)):.3f}")
mini = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2"); enc = lambda t: mini.encode(t, normalize_embeddings=True, batch_size=64)
print(f"MiniLM, trained for this   rank correlation {rho(enc(A), enc(B)):.3f}")
cross = CrossEncoder("cross-encoder/stsb-distilroberta-base"); print(f"cross-encoder              rank correlation {spearmanr(cross.predict(list(zip(A, B)), batch_size=64), gold)[0]:.3f}")
''')
NCE = C.code("The contrastive loss on a batch of three (executed)", '''
a = F.normalize(torch.tensor([[1., .2, 0.], [0., 1., .3], [.2, 0., 1.]]), dim=-1)      # three questions
p = F.normalize(torch.tensor([[.9, .4, 0.], [.1, .8, .5], [.6, .1, .7]]), dim=-1)      # their answers, in the same order
sim = a @ p.T; print("cosines\\n", sim.numpy().round(3))
for T in (1.0, .05):
    P = (sim / T).softmax(-1); print(f"temperature {T}: probability of the right partner {P.diag().numpy().round(3)}  loss {F.cross_entropy(sim / T, torch.arange(3)):.4f}")
''')
TRAIN = C.code("Train a bi-encoder (executed; your times will differ)", '''
name = "google/bert_uncased_L-4_H-256_A-4"; tok = AutoTokenizer.from_pretrained(name)
pairs = load_dataset("sentence-transformers/all-nli", "pair", split="train").shuffle(seed=0).select(range(60_000))      # a sentence and one that follows from it
def run(steps, size=64, T=.05, seed=0):
    torch.manual_seed(seed); m = AutoModel.from_pretrained(name); opt = torch.optim.AdamW(m.parameters(), lr=1e-4); m.train(); pa, pb = pairs["anchor"], pairs["positive"]
    def e(ts): x = tok(ts, padding=True, truncation=True, max_length=40, return_tensors="pt"); h = m(**x).last_hidden_state; w = x["attention_mask"][..., None]; return F.normalize((h * w).sum(1) / w.sum(1), dim=-1)
    for i in range(steps):
        k = range(i * size % 59_000, i * size % 59_000 + size); s = e([pa[j] for j in k]) @ e([pb[j] for j in k]).T / T
        y = torch.arange(len(s)); loss = (F.cross_entropy(s, y) + F.cross_entropy(s.T, y)) / 2        # every other pair in the batch is a negative
        for g in opt.param_groups: g["lr"] = 1e-4 * min((i + 1) / 60, (steps - i) / steps)
        loss.backward(); opt.step(); opt.zero_grad()
    return m.eval()
base = AutoModel.from_pretrained(name).eval(); print(f"before training       {rho(embed(base, tok, A, 'mean'), embed(base, tok, B, 'mean')):.3f}"); curve = []
for steps, size in ((200, 64), (900, 64), (900, 8)):
    t0 = time.time(); mm = run(steps, size); r = rho(embed(mm, tok, A, "mean"), embed(mm, tok, B, "mean")); curve.append((steps, size, r)); print(f"{steps} steps, batch {size:2d}   {r:.3f}   ({time.time() - t0:.0f} s)")
    if (steps, size) == (900, 64): mine = mm
def spread(m):
    u, v = embed(m, tok, A, "mean"), embed(m, tok, B, "mean"); return (u * np.roll(v, 1, 0)).sum(1).mean(), (u * v).sum(1)[gold > .9].mean()
for n, m in (("before", base), ("after", mine)): r, s = spread(m); print(f"{n:6} average cosine of unrelated pairs {r:.2f}, of near-identical pairs {s:.2f}")
''')
COST = C.code("Why we need both kinds (executed; your times will differ)", '''
docs = B[:1000]; ms = CrossEncoder("cross-encoder/ms-marco-MiniLM-L6-v2"); q = "a man is playing a guitar"
D = enc(docs); t0 = time.perf_counter(); s = D @ enc([q])[0]; bi = time.perf_counter() - t0
t0 = time.perf_counter(); ms.predict([(q, d) for d in docs], batch_size=64); ce = time.perf_counter() - t0
print(f"one query against 1,000 stored sentences: bi-encoder {1000 * bi:.0f} ms, cross-encoder {1000 * ce:.0f} ms")
print(f"for 1,000,000 sentences the cross-encoder would need about {ce * 1000 / 60:.0f} minutes per query")
''')
PIPE = C.code("Retrieve with one, rerank with the other (executed)", '''
from sklearn.feature_extraction.text import CountVectorizer
sq = load_dataset("rajpurkar/squad_v2", split="validation"); paras = list(dict.fromkeys(sq["context"])); pos = {p: i for i, p in enumerate(paras)}
rng = np.random.default_rng(0); ok = [i for i, a in enumerate(sq["answers"]) if a["text"]]; pick = rng.choice(ok, 300, replace=False)
qs = [sq[int(i)]["question"] for i in pick]; want = np.array([pos[sq[int(i)]["context"]] for i in pick]); print(len(paras), "paragraphs,", len(qs), "questions")
cv = CountVectorizer(); tf = cv.fit_transform(paras).astype(float).tocsr(); dl = np.asarray(tf.sum(1)).ravel(); df = np.asarray((tf > 0).sum(0)).ravel(); idf = np.log(1 + (len(paras) - df + .5) / (df + .5))
den = tf.copy(); den.data = tf.data * 2.2 / (tf.data + 1.2 * (.25 + .75 * np.repeat(dl, np.diff(tf.indptr)) / dl.mean())); bm25 = den.multiply(idf).tocsr()
S = {"BM25 (words)": np.asarray((cv.transform(qs).sign() @ bm25.T).todense()), "bi-encoder": enc(qs) @ enc(paras).T}
rank = lambda M: np.argsort(np.argsort(-M, axis=1), axis=1); S["both, by rank"] = sum(1 / (60 + rank(M)) for M in list(S.values()))
def report(n, M): r = rank(M)[np.arange(len(want)), want] + 1; print(f"{n:34} right one first {np.mean(r <= 1):.3f}   in the top 10 {np.mean(r <= 10):.3f}   MRR {np.mean(1 / r):.3f}")
for n, M in S.items(): report(n, M)
t0 = time.perf_counter(); R = np.full_like(S["both, by rank"], -1e9); R += S["both, by rank"] * 1e-3
for i, q in enumerate(qs): top = np.argsort(-S["both, by rank"][i])[:30]; R[i, top] = ms.predict([(q, paras[j]) for j in top], batch_size=32)
report("both, then rerank the top 30", R); print(f"reranking cost {1000 * (time.perf_counter() - t0) / len(qs):.0f} ms per question")
''')
C.data("sim", 'print(json.dumps({"sim": sim.numpy().round(3).tolist(), "curve": curve}, default=float))')
SOL = C.solution("solution.py", '''
pairs_t = [("The meeting is on Monday.", "The meeting is not on Monday."), ("The cat chased the dog.", "The dog chased the cat."), ("Sales rose by 5%.", "Sales rose by 50%."), ("He is a doctor.", "He works as a physician."), ("How do I reset my password?", "I forgot my login and need a new one.")]
u, v = enc([a for a, _ in pairs_t]), enc([b for _, b in pairs_t]); c = cross.predict(pairs_t)
for (a, b), x, y in zip(pairs_t, (u * v).sum(1), c): print(f"bi {x:.2f}  cross {y:.2f}   {a} | {b}")
full = enc(A), enc(B)
for d in (384, 128, 32): print(f"first {d:3d} of 384 dimensions: {rho(*[w[:, :d] / np.linalg.norm(w[:, :d], axis=1, keepdims=True) for w in full]):.3f}   {d * 4 * 1e6 / 1e9:.2f} GB for a million vectors")
q8 = [np.clip(np.round(w / .3 * 127), -127, 127) for w in full]; print(f"all 384, 8-bit whole numbers: {rho(q8[0] / 127, q8[1] / 127):.3f}   {384 * 1e6 / 1e9:.2f} GB")
''', ["The bi-encoder gives 0.88 to a sentence and its negation, and 0.99 to *the cat chased the dog* against *the dog chased the cat*. It mostly measures whether the topic is the same. The cross-encoder is better on the negation (0.33) and on the percentages (0.36), but it also misses the swapped cat and dog (0.82). If such pairs matter to you, test for them.", "The vectors have room to spare. Keeping the first 128 of 384 dimensions costs 0.013, and storing each number in 8 bits costs nothing visible while the index becomes four times smaller. Models trained for shortened vectors (*Matryoshka* training) lose even less. Measure on your own task before you shrink."])
C.run()

sm = C["sim"]["sim"]
soft = lambda r, T: [math.exp(v / T) / sum(math.exp(x / T) for x in r) for v in r]
diag, off = [[i, i] for i in range(3)], [[i, j] for i in range(3) for j in range(3) if i != j]
qn, an = ["question 1", "question 2", "question 3"], ["answer 1", "answer 2", "answer 3"]
sh = lambda M, f="{:.2f}": [[f.format(v) for v in r] for r in M]
steps = GRID("The contrastive loss on three pairs", "Question 1 belongs to answer 1, and so on. Every other answer in the batch serves as a wrong one.", [
    {"label": "cosines", "rowLabels": qn, "colLabels": an, "cells": sh(sm), "good": diag, "note": "**Compare every question with every answer.** The green diagonal holds the true pairs. Question 1 and answer 3 are too similar (0.66) for a wrong pair."},
    {"label": "T = 1", "rowLabels": qn, "colLabels": an, "cells": sh([soft(r, 1) for r in sm]), "good": diag, "note": "**Softmax along each row, temperature 1.** Cosines lie between −1 and 1, so the probabilities are nearly flat. The true answer gets only about 0.45, and even a perfect model could not do much better."},
    {"label": "T = 0.05", "rowLabels": qn, "colLabels": an, "cells": sh([soft(r, .05) for r in sm], "{:.3f}"), "good": diag, "note": "**Divide by 0.05 first.** Differences between cosines are now multiplied by 20. A gap of 0.3 is enough for a probability close to 1, and the loss can reach almost 0."},
    {"label": "what is pushed", "rowLabels": qn, "colLabels": an, "cells": [["↑ pull", "↓", "↓ push most"], ["↓ push most", "↑ pull", "↓"], ["↓", "↓ push most", "↑ pull"]], "good": diag, "crit": [[0, 2], [1, 0], [2, 1]], "note": "**The gradient.** True pairs are pulled together. In each row the most similar wrong answer is pushed away hardest, because it has the largest probability among the wrong ones."}], hint="Four steps")
blocks = [
    H2("01", "why", "One vector per sentence"),
    P("Search, clustering and duplicate detection need to compare whole sentences quickly. A **sentence embedding** is one vector per sentence, arranged so that a high cosine means a similar meaning. The test here is **STS-B**: 1,379 pairs of sentences that people scored for similarity. We report the rank correlation between the cosine and the human scores."),
    STS,
    P("BERT's `[CLS]` vector is close to useless (0.203) and averaging the token vectors is only moderate (0.473). BERT was trained to predict hidden words, and nothing in that task asked for useful distances between sentences. A small model **trained for similarity** reaches 0.820. Leaving the padding in the average changed almost nothing on this data, where sentences have similar lengths. Mask it anyway: with mixed lengths it can matter."),
    H2("02", "kinds", "Two ways to compare sentences"),
    DIAGRAM("compare", "Bi-encoder and cross-encoder", "The difference is when the two sentences meet.", columns=[
        {"title": "Bi-encoder", "tone": "accent", "items": ["Encodes each sentence alone", "One vector per sentence, compared by cosine", "Vectors can be stored in advance", "Fast search over millions", "0.820 on STS-B (MiniLM)"]},
        {"title": "Cross-encoder", "tone": "violet", "items": ["Reads both sentences together", "Attention runs between their words", "Nothing can be stored in advance", "For tens of candidates", "0.879 on STS-B (DistilRoBERTa)"]}]),
    COST,
    P("The cross-encoder is more accurate and, for one query against 1,000 sentences, about 250 times slower. At a million sentences it would need more than an hour per query. So systems use both: the bi-encoder finds candidates and the cross-encoder sorts them."),
    H2("03", "loss", "Training: pull together, push apart"),
    P("Training data is a list of pairs that belong together: a question and its answer, a sentence and one that follows from it. No wrong pairs are needed. The other sentences in the batch serve as **in-batch negatives**."),
    MATH("L = -\\frac{1}{N} \\sum_{i=1}^{N} \\log \\frac{e^{\\cos(a_i, p_i)/T}}{\\sum_{j=1}^{N} e^{\\cos(a_i, p_j)/T}}", "a is the anchor, p its partner, N the batch size and T the temperature. It is ordinary cross-entropy: which of the N partners is mine?"),
    NCE, steps,
    TRAIN,
    P("Start from a BERT with 4 layers. With 200 steps the correlation goes from 0.545 to 0.701, and with 900 steps to 0.722. With the same number of steps but 8 pairs per batch it stops at 0.680. Two things differ there: the small batch offers 7 wrong answers rather than 63, and the model sees eight times fewer pairs. So this comparison does not separate the two causes."),
    P("The last lines show what changed. Before training, two unrelated sentences had an average cosine of 0.68, since all vectors pointed in similar directions. Afterwards it is 0.23, while near-identical pairs stay at 0.91. Cosines became informative."),
    CALLOUT("trap", "A cosine of 0.8 has no fixed meaning", "In the untrained model 0.68 was the score of unrelated sentences. Each model has its own scale. Choose a threshold on labelled pairs from your own data, for the exact model you deploy, and choose it again when the model changes."),
    H2("04", "pipeline", "Retrieve, then rerank"),
    P("A real task: 300 questions from SQuAD and 1,204 paragraphs. For each question, find the paragraph that contains the answer. **BM25** ranks by shared words. The bi-encoder ranks by meaning. **Rank fusion** adds 1 / (60 + rank) from each list, so their different scales do not matter."),
    PIPE,
    P("**BM25 beats the bi-encoder here**, 0.810 against 0.663 right at first place. The people who wrote SQuAD's questions were looking at the paragraph, so they reused its words. With questions from real users the gap is often smaller or reversed. Fusion is a little better than either, and the cross-encoder on the best 30 gives the largest gain: 0.907. It costs about 2 seconds per question on this busy CPU, so in practice you rerank fewer candidates or use a GPU."),
    TABLE(["You need", "Use"], [
        ["Search over many documents", "bi-encoder and BM25, fused; rerank the top results"], ["A few hundred pairs scored well", "cross-encoder"], ["Clustering or near-duplicate search", "bi-encoder"], ["Does A contradict B?", "an NLI model, not a similarity score"], ["Exact codes and names", "BM25 or plain matching"]]),
    P("Storing and searching millions of vectors, and using them to ground a language model, is the subject of the GenAI course."),
    EX("Find the blind spots", "intermediate", 30, [
        "(a) Score pairs that differ by a negation, swapped roles, a number and a paraphrase, with both kinds of model. (b) Measure how much quality you lose by keeping fewer dimensions and by storing 8-bit numbers."],
       ["Say for each pair what the right answer should be, before you look", "Normalise again after cutting dimensions", "Report size and quality together"],
       "`w[:, :128]` keeps the first 128 dimensions. Divide by the new length before taking dot products.", SOL),
    CALLOUT("scenario", "The help centre that answered the opposite", "Customers ask *how do I turn off notifications* and get the article about turning them on. The vectors of the two articles have a cosine of 0.93. The team adds a cross-encoder for the first 20 results, trained with these pairs as hard negatives, and creates a fixed test set of 60 opposite questions that must pass before each release."),
]
L = lesson("9.4",
    lede="**BERT's own sentence vector correlates 0.20 with human judgement; a small model trained for the job reaches 0.82.** This lesson trains a sentence encoder, compares bi-encoders with cross-encoders on quality and speed, and combines them in a search.",
    objectives=["Explain why raw BERT vectors compare sentences badly", "Write the contrastive loss and explain the temperature", "Train a bi-encoder with in-batch negatives", "Choose between bi-encoder and cross-encoder with numbers", "Build and measure a retrieve-and-rerank search"],
    prerequisites=["2.4", "9.2"], blocks=blocks,
    takeaways=["Masked-word training does not produce good sentence vectors.", "A bi-encoder encodes each sentence alone, so vectors can be stored.", "A cross-encoder reads both together: better and far slower.", "In-batch negatives turn a list of pairs into a classification task.", "A low temperature makes small cosine differences count.", "BM25 is a strong baseline when questions reuse the document's words.", "Rank fusion combines lists without comparing their scores.", "High similarity does not mean the same statement: test negation and roles."],
    quiz=[Q("Why can a bi-encoder search a million documents and a cross-encoder cannot?", ["Its model has fewer layers than any cross-encoder", "It compares only the first word of each document", "Document vectors are computed once and stored", "It skips documents that are longer than the query"], 2, "At query time the bi-encoder runs once and then compares vectors. The cross-encoder must run once for every document."),
          Q("In a batch of 64 pairs with in-batch negatives, how many wrong partners does each anchor see?", ["63", "64", "1", "128"], 0, "The batch holds 64 partners. One belongs to the anchor, so the other 63 serve as wrong answers. That is why a larger batch makes the task harder."),
          Q("What happens with a temperature of 1 when scores are cosines?", ["The loss becomes negative for the true pairs", "All probabilities become exactly equal in a row", "The wrong partners are no longer pushed away at all", "The probabilities stay too flat to train well"], 3, "Cosines differ by at most 2, so the softmax cannot become confident. Dividing by 0.05 stretches the differences."),
          Q("A bi-encoder gives 0.88 to a sentence and its negation. What is the right conclusion?", ["The model was not trained and must be replaced now", "Similarity of topic is not agreement in meaning", "The cosine was computed without normalising vectors", "The threshold should be raised to 0.95 for everything"], 1, "Both sentences talk about the same meeting and day. Deciding whether they agree needs a model trained for that relation.")],
    interview=[IQ("Beginner", "What is a sentence embedding and what is it used for?", "Defines it and gives two uses.", "A vector that represents a whole sentence so that similar meanings are close. It is used for semantic search, clustering, finding duplicates and as features for a classifier.", "**Likely follow-up:** *Why not average word vectors?* It is a reasonable baseline, but it ignores order. **Misconception:** that `[CLS]` is such a vector without further training."),
               IQ("Intermediate", "Compare bi-encoders and cross-encoders.", "Quality, cost, and how to combine them.", "A bi-encoder gives one vector per text, so documents can be encoded in advance. A cross-encoder reads the pair, lets words of both texts interact, and gives a better score at the price of one forward pass per pair. I retrieve with the first and rerank the top 20 to 100 with the second.", "**Likely follow-up:** *How do you choose how many to rerank?* From recall at k of the first stage and the latency budget."),
               IQ("Advanced", "Why do larger batches help contrastive training, and what can go wrong?", "Negatives, false negatives and memory.", "Each extra pair adds one more wrong answer for all the others, so the task gets harder and more informative. The risks are memory, and false negatives: two rows with the same meaning push each other away. I remove duplicates, and I add hard negatives from BM25 rather than only growing the batch.", "**Likely follow-up:** *Does gradient accumulation give the same effect?* No. The negatives still come from the small batch. Caching embeddings (GradCache) solves that."),
               IQ("Expert", "Your new embedding model is better on STS but worse in search. Explain.", "Separates the tasks and proposes the right evaluation.", "STS measures symmetric similarity between short sentences. Search compares a short question with a long passage, which is asymmetric, and depends on rare terms. I would evaluate on labelled queries with recall and MRR, check the maximum length, and check whether the model expects different prefixes for queries and passages.", "**Likely follow-up:** *And before deployment?* All documents must be encoded again: vectors from two models cannot be mixed.")])
emit(L, "courses/nlp/lessons/09_training/9.4.js", "Sentence Embeddings: Bi-Encoders and Cross-Encoders")
