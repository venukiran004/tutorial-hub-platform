"""Lesson 1.11 — Training Word Vectors: CBOW, Skip-gram, Hierarchical Softmax and GloVe."""
from mk import CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson

C = Cells()
PAIRS = C.code("One window, two kinds of training example (executed)", '''
s = "the quick brown fox jumps".split(); window = 2
for i, w in enumerate(s):
    ctx = [s[j] for j in range(max(0, i - window), min(len(s), i + window + 1)) if j != i]
    print(f"CBOW {str(ctx):42} -> {w:6}   skip-gram {[(w, c) for c in ctx]}")
''')
CB = C.code("CBOW and skip-gram, one forward pass each (executed)", '''
import torch, torch.nn.functional as F
torch.manual_seed(0)
V, D = 5, 4; ix = {w: i for i, w in enumerate(s)}
E, O = torch.randn(V, D), torch.randn(V, D)                     # input table and output table
h = E[[ix["quick"], ix["fox"]]].mean(0)                         # CBOW: average the context vectors
p = F.softmax(O @ h, -1)
print("CBOW      h", tuple(h.shape), " scores", tuple((O @ h).shape), f" P(brown | quick, fox) = {p[ix['brown']]:.3f}")
h = E[ix["brown"]]                                              # skip-gram: the centre word alone
p = F.softmax(O @ h, -1)
print("skip-gram h", tuple(h.shape), " scores", tuple((O @ h).shape), f" P(quick | brown) = {p[ix['quick']]:.3f}  P(fox | brown) = {p[ix['fox']]:.3f}")
''')
HUFF = C.code("Build a Huffman tree over the vocabulary (executed)", '''
import heapq, itertools
def huffman(freq):
    """word -> list of (inner node, turn); turn 0 is left, 1 is right."""
    heap = [(f, i, w) for i, (w, f) in enumerate(freq.items())]; heapq.heapify(heap)
    nid, merges = itertools.count(), []
    tie = itertools.count(len(heap))
    while len(heap) > 1:
        fa, _, a = heapq.heappop(heap); fb, _, b = heapq.heappop(heap)
        n = next(nid); merges.append((n, a, fa, b, fb)); heapq.heappush(heap, (fa + fb, next(tie), n))
    path = {heap[0][2]: []}
    for n, a, _, b, _ in reversed(merges):
        path[a], path[b] = path[n] + [(n, 0)], path[n] + [(n, 1)]
    return {w: path[w] for w in freq}, merges
freq = {"the": 50, "of": 25, "cat": 10, "sat": 8, "mat": 5, "quark": 2}
path, merges = huffman(freq)
for n, a, fa, b, fb in merges: print(f"node {n}: join {a} ({fa}) and {b} ({fb})")
for w, p in path.items(): print(f"{w:6} code {''.join(str(t) for _, t in p):6} decisions {len(p)}")
''')
HS = C.code("The probabilities really do sum to one (executed)", '''
torch.manual_seed(1)
nodes = torch.randn(len(merges), D); h = torch.randn(D)         # one vector per inner node
def prob(word):
    out = torch.tensor(1.0)
    for n, turn in path[word]:
        right = torch.sigmoid(nodes[n] @ h)                     # a yes/no question at each node
        out = out * (right if turn else 1 - right)
    return out.item()
ps = {w: prob(w) for w in freq}
print({w: round(p, 4) for w, p in ps.items()}, " sum", round(sum(ps.values()), 6))
''')
CORP = C.code("The cost on a real vocabulary (executed)", '''
import math, re, numpy as np
from collections import Counter
from datasets import load_dataset
news = load_dataset("fancyzhx/ag_news", split="train")["text"]
docs = [re.findall(r"[a-z]+(?:'[a-z]+)?", t.lower()) for t in news]
count = Counter(w for d in docs for w in d)
vocab = [w for w, c in count.most_common(12000)]; ix = {w: i for i, w in enumerate(vocab)}
V = len(vocab); f = np.array([count[w] for w in vocab], float)
codes, _ = huffman(dict(zip(vocab, f)))
avg = sum(len(codes[w]) * c for w, c in zip(vocab, f)) / f.sum()
print(f"{sum(map(len, docs)):,} words, vocabulary {V:,}")
print(f"dot products per training pair: full softmax {V:,}   hierarchical {avg:.1f} on average (log2 V = {math.log2(V):.1f})   5 negatives: 6")
print("longest and shortest codes:", max(len(c) for c in codes.values()), min(len(c) for c in codes.values()), min(codes, key=lambda w: len(codes[w])))
''')
COOC = C.code("GloVe starts from a table of co-occurrence counts (executed)", '''
import scipy.sparse as sp
window = 6; parts = []
ids = [np.array([ix[w] for w in d if w in ix]) for d in docs]
flat = np.concatenate(ids); doc = np.repeat(np.arange(len(ids)), [len(d) for d in ids])
X = sp.csr_matrix((V, V))
for d in range(1, window + 1):                                  # a neighbour at distance d counts 1/d
    same = doc[d:] == doc[:-d]; a, b = flat[d:][same], flat[:-d][same]
    X = X + sp.coo_matrix((np.full(len(a), 1 / d), (a, b)), shape=(V, V)).tocsr()
X = (X + X.T).tocsr(); X.sum_duplicates()
print(f"{X.nnz:,} non-zero cells, {X.nnz / V ** 2:.1%} of the table")
def p(k, given): return X[ix[given], ix[k]] / f[ix[given]]
print(f"{'k':10} P(k | oil)  P(k | football)  ratio")
for k in ("prices", "barrel", "coach", "team", "million", "new", "the"):
    a, b = p(k, "oil"), p(k, "football"); print(f"{k:10} {a:9.4f} {b:12.4f}      {f'{a / b:.2f}' if b else 'only with oil'}")
''')
GLOVE = C.code("Train GloVe (executed)", '''
import time
coo = X.tocoo(); keep = coo.data >= 0.5
I, J, x = (torch.tensor(v[keep]) for v in (coo.row.astype(np.int64), coo.col.astype(np.int64), coo.data.astype(np.float32)))
weight = (x / 100).clamp(max=1) ** .75; target = x.log()
torch.manual_seed(0); D = 100
W, U = (torch.nn.Parameter((torch.rand(V, D) - .5) / D) for _ in range(2)); bw, bu = (torch.nn.Parameter(torch.zeros(V)) for _ in range(2))
opt = torch.optim.Adam([W, U, bw, bu], lr=2e-3); t0 = time.time()
for epoch in range(12):
    perm, total = torch.randperm(len(x)), 0.0
    for k in range(0, len(x), 16384):
        b = perm[k:k + 16384]
        e = (W[I[b]] * U[J[b]]).sum(1) + bw[I[b]] + bu[J[b]] - target[b]
        loss = (weight[b] * e * e).mean(); opt.zero_grad(); loss.backward(); opt.step(); total += loss.item() * len(b)
    if epoch % 3 == 2: print(f"epoch {epoch + 1:2d}  loss {total / len(x):.4f}")
glove = (W + U).detach().numpy()
print(f"{len(x):,} cells, {time.time() - t0:.0f} s")
''')
OTHER = C.code("Two rivals on the same counts and text (executed)", '''
from sklearn.utils.extmath import randomized_svd
# PPMI + SVD: log of observed over expected, negatives cut to zero, then factorised. No training loop.
r = np.asarray(X.sum(1)).ravel(); C = X.tocoo()
ctx = r ** .75
pmi = np.log(C.data * ctx.sum() / (r[C.row] * ctx[C.col])); m = pmi > 0
A, sv, _ = randomized_svd(sp.csr_matrix((pmi[m], (C.row[m], C.col[m])), shape=(V, V)), 100, random_state=0)
svd = A * np.sqrt(sv)
# Skip-gram with negative sampling, sampling pairs from the same text.
torch.manual_seed(0); rng = np.random.default_rng(0); t0 = time.time()
keepw = rng.random(len(flat)) < np.minimum(1, np.sqrt(1e-4 / (f / f.sum()))[flat]); sub, sdoc = flat[keepw], doc[keepw]      # drop many of the very common words
Ei, Eo = torch.nn.Embedding(V, 100, sparse=True), torch.nn.Embedding(V, 100, sparse=True)
torch.nn.init.uniform_(Ei.weight, -.005, .005); torch.nn.init.zeros_(Eo.weight)
opt = torch.optim.SparseAdam([*Ei.parameters(), *Eo.parameters()], lr=2e-3); noise = torch.tensor(f ** .75 / (f ** .75).sum())
for step in range(6000):
    i = rng.integers(5, len(sub) - 5, 8192); j = i + rng.integers(1, 6, 8192) * rng.choice([-1, 1], 8192); good = sdoc[i] == sdoc[j]
    c, o = torch.tensor(sub[i[good]]), torch.tensor(sub[j[good]])
    neg = torch.multinomial(noise, len(c) * 5, replacement=True).view(-1, 5)
    h = Ei(c); loss = -(F.logsigmoid((h * Eo(o)).sum(1)) + F.logsigmoid(-(Eo(neg) @ h[:, :, None]).squeeze(2)).sum(1)).mean()
    opt.zero_grad(); loss.backward(); opt.step()
sgns = Ei.weight.detach().numpy(); print(f"skip-gram: {time.time() - t0:.0f} s")
def unit(M): return M / np.linalg.norm(M, axis=1, keepdims=True)
for name, M in (("GloVe", glove), ("PPMI + SVD", svd), ("skip-gram", sgns)):
    M = unit(M); print(name)
    for w in ("oil", "football", "france"): print(f"   {w:9}", [vocab[k] for k in np.argsort(-(M @ M[ix[w]]))[1:7]])
''')
ANA = C.code("Analogies, scored instead of shown (executed)", '''
pairs = [("france", "paris"), ("germany", "berlin"), ("russia", "moscow"), ("japan", "tokyo"), ("iraq", "baghdad"), ("iran", "tehran"), ("greece", "athens"),
         ("italy", "rome"), ("spain", "madrid"), ("china", "beijing"), ("england", "london"), ("israel", "jerusalem"), ("pakistan", "islamabad"), ("afghanistan", "kabul")]
qs = [(a, b, c, d) for a, b in pairs for c, d in pairs if a != c]
print(len(qs), "questions of the form: france is to paris as germany is to ?")
for name, M in (("GloVe", glove), ("PPMI + SVD", svd), ("skip-gram", sgns)):
    M = unit(M); strict = loose = 0
    for a, b, c, d in qs:
        sc = M @ (M[ix[b]] - M[ix[a]] + M[ix[c]]); loose += vocab[sc.argmax()] == d
        sc[[ix[a], ix[b], ix[c]]] = -9; strict += vocab[sc.argmax()] == d
    print(f"{name:11} right {strict / len(qs):.2f}   if the question's own words are allowed as answers {loose / len(qs):.2f}")
''')
FT = C.code("FastText: a word is the sum of its character pieces (executed)", '''
def grams(w, lo=3, hi=5):
    w = f"<{w}>"; return {w[i:i + n] for n in range(lo, hi + 1) for i in range(len(w) - n + 1)}
print(sorted(grams("oily", 3, 3)))
def share(a, b): return len(grams(a) & grams(b)) / len(grams(a) | grams(b))
for a, b in (("football", "footballers"), ("football", "soccer"), ("unhelpful", "helpful")): print(f"{a} / {b}: {share(a, b):.2f} of their pieces are shared")
''')
C.data("huff", "print(json.dumps([merges, freq]))")
SOL = C.solution("solution.py", '''
def weight_fn(x, xmax=100, alpha=.75): return min(1, (x / xmax) ** alpha)
print("GloVe weight of a count:", {c: round(weight_fn(c), 3) for c in (1, 10, 50, 100, 10_000)})

from nltk.corpus import wordnet as wn
rng = np.random.default_rng(0); test = []                      # a word, its WordNet synonym, and three random words of similar frequency
for w in vocab[200:6000]:
    syn = [l.name() for s in wn.synsets(w)[:1] for l in s.lemmas() if l.name() in ix and l.name()[:4] != w[:4]]
    if syn: r = ix[syn[0]]; test.append((ix[w], r, *rng.integers(max(0, r - 300), min(V, r + 300), 3)))
print(len(test), "synonym questions with four choices, guessing gives 0.25")
for name, M in (("GloVe", glove), ("PPMI + SVD", svd), ("skip-gram", sgns)):
    M = unit(M); print(f"   {name:11} {np.mean([(M[list(q[1:])] @ M[q[0]]).argmax() == 0 for q in test]):.3f}")
M = unit(sgns); print("antonyms are close too:", {"/".join(p): round(float(M[ix[p[0]]] @ M[ix[p[1]]]), 2) for p in (("rise", "fall"), ("win", "loss"), ("oil", "coach"))})
''', ["The ranking turned around. On synonyms PPMI with SVD leads with 0.642, then skip-gram with 0.602, then GloVe with 0.547, although GloVe won the capital questions. All three are far above guessing (0.25). One evaluation never ranks embeddings: choose the test that resembles your use.", "*Rise* and *fall* have a cosine of 0.67, against 0.05 for *oil* and *coach*. Opposites appear in the same sentences, so they end up close. Cosine similarity measures shared contexts, not agreement in meaning."])
C.run()

merges, freq = C["huff"]
def huff_frames():
    live = [[w, f] for w, f in freq.items()]; name = {}; fr = [{"label": "start", "cells": [[w, f] for w, f in live], "colLabels": ["tree", "count"], "rowLabels": [str(i + 1) for i in range(len(live))], "note": "**Six words and their counts.** Rule: repeatedly join the two smallest."}]
    for n, a, fa, b, fb in merges:
        la, lb = name.get(a, a), name.get(b, b); name[n] = f"({la} {lb})"
        live = [x for x in live if x[0] not in (la, lb)] + [[name[n], fa + fb]]
        fr.append({"label": f"join {n + 1}", "cells": sorted([list(x) for x in live], key=lambda x: -x[1]), "colLabels": ["tree", "count"], "rowLabels": [str(i + 1) for i in range(len(live))],
                   "note": f"Join **{la}** ({fa}) and **{lb}** ({fb}) into one tree with count {fa + fb}." + (" One tree is left. *the* was joined last, so it is one step from the root, and the rare words are five steps away." if len(live) == 1 else "")})
    return fr
trace = GRID("Building the Huffman tree", "Rare words are joined early, so they end up deep in the tree. Common words stay near the top.", huff_frames(), hint="Six steps")
blocks = [
    H2("01", "pairs", "Two ways to ask the same question"),
    P("Lesson 1.6 showed what word vectors can do. This lesson shows how they are trained, and compares three methods on the same 4.6 million words of news. Word2Vec slides a window over text and makes small prediction tasks. **CBOW** predicts the middle word from its neighbours. **Skip-gram** predicts each neighbour from the middle word."),
    PAIRS, CB,
    TABLE(["", "CBOW", "Skip-gram"], [
        ["Input → target", "neighbours → centre", "centre → each neighbour"], ["Examples per position", "one", "one per neighbour"], ["Speed", "faster", "slower"], ["Rare words", "weaker: averaged with their neighbours", "better: each occurrence gives several updates"]]),
    P("Each word has **two** vectors: one in the input table E, used when it is given, and one in the output table O, used when it is predicted. After training most people keep E and drop O."),
    H2("02", "softmax", "The expensive part is the softmax"),
    MATH("P(c \\mid w) = \\frac{e^{\\,o_c \\cdot e_w}}{\\sum_{v=1}^{V} e^{\\,o_v \\cdot e_w}}", "e is the input vector of the centre word and o the output vector of the context word. The sum runs over the whole vocabulary V."),
    P("With 12,000 words, one training pair needs 12,000 dot products, and a real vocabulary can have a million words. There are two classic ways out."),
    DIAGRAM("compare", "Two ways to avoid the sum", "Both turn one question with V answers into a few yes/no questions.", columns=[
        {"title": "Negative sampling", "tone": "accent", "items": ["Is this a real pair or a random one?", "1 real pair and k random words", "k + 1 dot products", "Does not give true probabilities", "The usual choice"]},
        {"title": "Hierarchical softmax", "tone": "violet", "items": ["Walk down a binary tree to the word", "One left/right decision per node", "About log2 V dot products", "Gives probabilities that sum to 1", "Good when rare words matter"]}]),
    H2("03", "hs", "Hierarchical softmax"),
    P("Put every word at a leaf of a binary tree. Each inner node has a vector, and at each one the model decides left or right. The probability of a word is the product of the decisions on its path. A **Huffman tree** makes the paths of common words short."),
    trace, HUFF,
    MATH("P(w \\mid h) = \\prod_{n \\,\\in\\, \\text{path}(w)} \\sigma(\\pm\\, u_n \\cdot h)", "u is the vector of node n and σ the sigmoid. Use plus for a right turn and minus for a left turn."),
    HS,
    P("The sum is exactly 1 with random vectors, with no normalising step. At each node the two branches share the probability that arrived, σ(x) + σ(−x) = 1, so nothing is lost on the way down."),
    CORP,
    P("The average path is 10.6 steps, less than log₂ V = 13.6, because the tree was built from the counts. *the* needs only four decisions. Negative sampling with five negatives needs six dot products whatever the size of the vocabulary."),
    H2("04", "glove", "GloVe: count first, then fit"),
    P("Word2Vec sees one window at a time. **GloVe** first counts how often every pair of words occurs together in the whole corpus, then fits vectors to those counts."),
    COOC,
    P("The useful signal is in the **ratio**. *prices* goes with oil, *coach* goes with football, and for a word that fits both topics, such as *million*, the ratio is near 1. GloVe asks that dot products reproduce the logarithm of the counts, so differences between vectors reproduce ratios."),
    MATH("J = \\sum_{i,j} f(X_{ij})\\,\\bigl(w_i \\cdot \\tilde{w}_j + b_i + \\tilde{b}_j - \\log X_{ij}\\bigr)^2, \\qquad f(x) = \\min\\bigl(1, (x/100)^{0.75}\\bigr)", "X is the co-occurrence count. The weight f limits the influence of very common pairs and gives little trust to pairs seen once or twice."),
    GLOVE,
    H2("05", "compare", "Three methods on the same text"),
    OTHER,
    P("**PPMI** is the log of how much more often two words meet than chance predicts, with negative values set to zero. Factorising that table with an SVD has no training loop at all, and the neighbours are just as sensible. Skip-gram's list for *football* is full of coaches' names: with a small corpus and few training steps it stays close to individual contexts."),
    ANA,
    P("Look at the last column first. If the program may answer with a word from the question, it is right at most 19% of the time, because the nearest vector is usually one of the inputs. Every published analogy score excludes those words. With that rule, GloVe answers 66% of the capital questions here, PPMI with SVD 58% and skip-gram 43%. This is one small corpus and one type of question. Careful studies find that well-tuned versions of the three are close."),
    CALLOUT("trap", "Ranking methods from one run", "These results depend on the corpus, the window, the number of updates and the type of question. Skip-gram was stopped after 6,000 steps. To choose a method, tune each one with the same effort and test it on your own task."),
    H2("06", "fasttext", "FastText: vectors for words never seen"),
    FT,
    P("**FastText** represents a word as the sum of vectors for its character pieces, with `<` and `>` marking the edges. *Footballers* shares 55% of its pieces with *football*, so it gets a useful vector even if it never occurred. *Soccer* shares none, so that link must be learned from context. And *unhelpful* shares 56% with *helpful*: spelling is close and the meaning is opposite."),
    EX("Test the vectors properly", "advanced", 40, [
        "(a) Print GloVe's weight for counts of 1, 10, 50, 100 and 10,000. (b) Build a multiple-choice synonym test from WordNet: a word, one true synonym and three random words of similar frequency. Score all three sets of vectors. (c) Compare the cosine of two antonym pairs with that of an unrelated pair."],
       ["Choose the wrong answers from words of similar frequency", "State the score that guessing would get", "Explain the result of (c)"],
       "Use only words in the vocabulary, and skip synonyms that share the first four letters, or the test measures spelling.", SOL),
    CALLOUT("scenario", "Search that confused up and down", "A finance search engine expands queries with the nearest word vectors, and *rates rise* begins to return articles about rates falling. Nothing is broken: the two words appear in the same sentences, so their vectors are close. The team keeps the expansion for nouns, blocks known antonym pairs, and measures clicks before and after."),
]
L = lesson("1.11",
    lede="**A full softmax over 12,000 words needs 12,000 dot products for every training pair. A Huffman tree needs 10.6 on average.** This lesson opens up the training of word vectors: CBOW, skip-gram, hierarchical softmax, GloVe, and a fair test of the results.",
    objectives=["Generate CBOW and skip-gram examples from a window", "Build a Huffman tree and compute a word's probability", "Compare the cost of three output layers", "Explain the GloVe objective term by term", "Evaluate vectors with analogies and synonym questions"],
    prerequisites=["1.6"], blocks=blocks,
    takeaways=["CBOW predicts the centre word; skip-gram predicts each neighbour.", "Every word has an input vector and an output vector.", "Hierarchical softmax replaces V dot products by one per tree level.", "Its probabilities sum to 1 by construction.", "GloVe fits dot products to the logarithm of co-occurrence counts.", "PPMI with SVD is a strong baseline without a training loop.", "Analogy scores leave out the question's own words; always say so.", "Close vectors mean similar contexts, so antonyms are close too."],
    quiz=[Q("From the window \"the quick brown\", with *quick* in the centre, which is a skip-gram example?", ["(the, brown) → quick", "quick → brown", "the → quick brown", "(quick, brown) → the"], 1, "Skip-gram takes the centre word as input and predicts one neighbour at a time."),
          Q("In a Huffman tree for hierarchical softmax, where do common words sit?", ["At the deepest leaves, because they are joined first", "In alphabetical order from left to right", "All at the same depth as rare ones", "Near the root, with short codes"], 3, "Rare words are joined first and sink. Common words are joined last, so their paths are short, which lowers the average cost."),
          Q("What does GloVe train its dot products to match?", ["The log of co-occurrence counts", "The number of letters two words share", "The probability of the next word", "The cosine of one-hot vectors"], 0, "The dot product plus two bias terms should equal log X for each pair of words, with a weight that depends on X."),
          Q("An analogy score is 66%, and 19% when the question's words may be answers. What does that show?", ["The vectors contain an error", "The test set is too easy for these vectors", "The nearest vector is often one of the inputs", "The vocabulary is too small for the questions"], 2, "The sum *paris - france + germany* usually lands closest to *paris* or *germany*. The exclusion rule does part of the work.")],
    interview=[IQ("Beginner", "What is the difference between CBOW and skip-gram?", "Gives the direction and one practical effect.", "CBOW averages the context vectors and predicts the centre word. Skip-gram uses the centre word to predict each context word. CBOW trains faster. Skip-gram makes several examples from each position, so rare words get more useful updates.", "**Likely follow-up:** *Why are there two vectors per word?* The word plays two roles, given and predicted. **Misconception:** that these models are deep. There is one linear layer and no activation function."),
               IQ("Intermediate", "Explain negative sampling against hierarchical softmax.", "Compares cost, probabilities and rare words.", "Both avoid summing over the vocabulary. Negative sampling trains a binary classifier on one real pair and k random ones, so it costs k + 1 dot products and does not give normalised probabilities. Hierarchical softmax walks a binary tree, costs about log V, and gives exact probabilities. Negative sampling is simpler and is the usual default.", "**Likely follow-up:** *Which noise distribution?* Word frequency to the power 0.75, which samples rare words more often than their raw share."),
               IQ("Advanced", "How are Word2Vec and matrix factorisation related?", "States the PMI result with its limits.", "Skip-gram with negative sampling can be shown to factorise, implicitly, a matrix of pointwise mutual information shifted by log k. So PPMI with SVD and skip-gram use the same information. They differ in how pairs are weighted and in practice they come out close when the settings match.", "**Likely follow-up:** *Then why use Word2Vec?* It streams over text and never stores the V × V table."),
               IQ("Expert", "When would you still train static word vectors today?", "Gives specific conditions and a comparison plan.", "When memory or latency rules out a transformer, when the domain vocabulary is special and there is plenty of raw text, or as features for a linear model. FastText is my choice for languages with rich inflection and for noisy spelling. I would always compare it with a small pretrained encoder first, because the encoder separates word senses and static vectors cannot.", "**Likely follow-up:** *How do you evaluate them?* On the downstream task. Analogies and word similarity are quick checks and predict it poorly.")])
emit(L, "courses/nlp/lessons/01_foundations/1.11.js", "Training Word Vectors: CBOW, Skip-gram, Hierarchical Softmax and GloVe")
