"""Interactive step-throughs for the hand-written NLP lessons.

Numbers come from the algorithm run here (BPE, TF-IDF, attention, masks, sinusoids)
or from real models (trace_data.json, written by trace_data.py). Each block sits
before a fixed heading, between marker comments, so re-running replaces it:
    python -X utf8 .build/nlp/add_traces.py
"""
import json
import math
import re
from collections import Counter
from pathlib import Path

from mk import GRID, PLOT, ROOT, S, _dl

_js = _dl._js
D = json.loads(Path(__file__).with_name("trace_data.json").read_text(encoding="utf8"))
LESSONS = ROOT / "courses" / "nlp" / "lessons"
f2 = lambda x: f"{x:.2f}"


def bpe():
    words = {"low": 5, "lower": 2, "newest": 6, "widest": 3}
    seq = {w: list(w) + ["_"] for w in words}
    width = 7
    grid = lambda: [(s + [""] * width)[:width] for s in seq.values()]
    rl = [f"{w} ×{n}" for w, n in words.items()]
    fr = [{"label": "start", "rowLabels": rl, "cells": grid(), "vars": "vocabulary: 11 symbols", "note": "**Start with characters.** The underscore marks the end of a word. Each word counts as often as it occurs in the corpus."}]
    alphabet = {c for s in seq.values() for c in s}
    fr[0]["vars"] = f"vocabulary: {len(alphabet)} symbols"
    for k in range(6):
        c = Counter()
        for w, n in words.items():
            for a, b in zip(seq[w], seq[w][1:]):
                c[a, b] += n
        best = max(c, key=c.get)
        ties = sum(v == c[best] for v in c.values())
        for w, s in seq.items():
            o, i = [], 0
            while i < len(s):
                if i + 1 < len(s) and (s[i], s[i + 1]) == best:
                    o.append(s[i] + s[i + 1]); i += 2
                else:
                    o.append(s[i]); i += 1
            seq[w] = o
        new = "".join(best)
        cells = grid()
        hits = [[r, j] for r, row in enumerate(cells) for j, v in enumerate(row) if v == new]
        extra = f" {ties} pairs tie at this count; the first one seen wins." if ties > 1 else ""
        fr.append({"label": f"merge {k + 1}", "rowLabels": rl, "cells": cells, "good": hits, "vars": f"vocabulary: {len(alphabet) + k + 1} symbols",
                   "note": f"**{best[0]} + {best[1]} → {new}**, the most frequent pair, seen {c[best]} times.{extra}"})
    return GRID("Byte-pair encoding, merge by merge", "Four words with their counts. Green marks the symbol that was just created. After six merges *low* is nearly whole, and the ending *est* has become one piece.", fr, hint="Seven steps")


def tfidf():
    docs = ["the cat sat on the mat", "the dog sat", "the dog chased the cat"]
    vocab = []
    for d in docs:
        for w in d.split():
            if w not in vocab:
                vocab.append(w)
    tf = [[d.split().count(w) for w in vocab] for d in docs]
    df = [sum(t[j] > 0 for t in tf) for j in range(len(vocab))]
    idf = [math.log(3 / n) for n in df]
    tab = [[t[j] * idf[j] for j in range(len(vocab))] for t in tf]
    norm = [[v / math.sqrt(sum(x * x for x in r)) for v in r] for r in tab]
    rl = ["doc 1", "doc 2", "doc 3"]
    the = vocab.index("the")
    cos12 = sum(a * b for a, b in zip(norm[0], norm[1])); cos13 = sum(a * b for a, b in zip(norm[0], norm[2]))
    dot = lambda a, b: sum(x * y for x, y in zip(a, b)) / math.sqrt(sum(x * x for x in a) * sum(y * y for y in b))
    return GRID("From counts to TF-IDF", "Doc 1: the cat sat on the mat. Doc 2: the dog sat. Doc 3: the dog chased the cat. Natural logarithm, no smoothing.", [
        {"label": "counts", "colLabels": vocab, "rowLabels": rl, "cells": tf, "crit": [[i, the] for i in range(3)], "note": f"**Term counts.** *the* has the largest values although it says nothing about the topic. With raw counts, documents 1 and 2 have cosine {dot(tf[0], tf[1]):.2f}."},
        {"label": "df", "colLabels": vocab, "rowLabels": rl + ["df"], "cells": tf + [df], "accent": [[3, j] for j in range(len(vocab))], "note": "**Document frequency**: in how many documents the word occurs. *the* is in all three."},
        {"label": "idf", "colLabels": vocab, "rowLabels": rl + ["df", "idf"], "cells": tf + [df, [f2(x) for x in idf]], "accent": [[4, j] for j in range(len(vocab))], "note": f"**Inverse document frequency**, log(3 / df). A word in every document gets 0. A word in one document gets {math.log(3):.2f}."},
        {"label": "tf × idf", "colLabels": vocab, "rowLabels": rl, "cells": [[f2(v) for v in r] for r in tab], "dim": [[i, the] for i in range(3)], "note": "**Multiply.** The column for *the* is now zero. The words that separate the documents have the largest values."},
        {"label": "normalise", "colLabels": vocab, "rowLabels": rl, "cells": [[f2(v) for v in r] for r in norm], "dim": [[i, the] for i in range(3)], "note": f"**Divide each row by its length**, so long documents do not win by size. The cosine of documents 1 and 2 is now {cos12:.2f}, and of 1 and 3 {cos13:.2f}: most of the earlier similarity came from *the*."}], hint="Five steps")


def emb():
    E, G = D["emb"], D["groups"]
    tone = {"country": "accent", "capital": "good", "animal": "warn", "move": "violet"}
    pts = lambda *gs: [{"x": E[w][0], "y": E[w][1], "tone": tone[g]} for g in gs for w in G[g]]
    off = {"france": (.10, .10), "germany": (-.04, .10), "italy": (.10, .0), "japan": (.08, .05), "spain": (-.10, .0), "paris": (-.06, -.09), "berlin": (.10, -.03), "rome": (.07, -.06),
           "tokyo": (.08, .03), "madrid": (-.10, .03), "cat": (-.04, .07), "dog": (.06, -.04), "horse": (-.08, -.05), "cow": (-.06, .06), "sheep": (.08, .05), "walk": (.07, .06), "walked": (.09, -.05), "run": (-.06, .06), "ran": (.02, .08)}
    txt = lambda *gs: [{"x": E[w][0] + off[w][0], "y": E[w][1] + off[w][1], "text": w, "tone": tone[g]} for g in gs for w in G[g]]
    segs = [{"x1": E[a][0], "y1": E[a][1], "x2": E[b][0], "y2": E[b][1], "tone": "crit"} for a, b in zip(G["country"], G["capital"])]
    dy = [E[b][1] - E[a][1] for a, b in zip(G["country"], G["capital"])]
    return PLOT("Nineteen GloVe vectors on a page", f"Vectors of 300 numbers, projected to the two directions with the most variation (PCA). The picture keeps {D['var']:.0%} of the variation, so distances on it are only a sketch.", [
        {"label": "animals", "points": pts("animal"), "texts": txt("animal"), "note": "**Animals** lie on the right. The model was never told what an animal is; these words occur in similar sentences."},
        {"label": "verbs", "points": pts("animal", "move"), "texts": txt("animal", "move"), "note": "**Verbs of movement** form another group. *walk* and *walked*, and *run* and *ran*, stay close."},
        {"label": "places", "points": pts("animal") + pts("move") + pts("country", "capital"), "texts": txt("country", "capital"), "note": "**Countries and capitals** are on the far left, countries above their capitals."},
        {"label": "directions", "points": pts("animal") + pts("move") + pts("country", "capital"), "texts": txt("country", "capital"), "segs": segs, "note": f"**From country to capital** every line goes down, by {min(abs(d) for d in dy):.2f} to {max(abs(d) for d in dy):.2f}. This shared direction is what the analogy *France is to Paris as Italy is to …* uses. The directions agree roughly, not exactly."}],
        xlim=[-.62, .8], ylim=[-.68, .6], xlabel="first component", ylabel="second component", hint="Four steps")


def posenc():
    d = 128
    w = lambda i: 1 / 10000 ** (2 * i / d)
    line = lambda i, f: [[round(p * .5, 2), round(f(p * .5 * w(i)), 4)] for p in range(0, 201)]
    val = lambda p, i: math.sin(p * w(i))
    dot = lambda a, b: sum(math.sin(a * w(i)) * math.sin(b * w(i)) + math.cos(a * w(i)) * math.cos(b * w(i)) for i in range(d // 2)) / (d / 2)
    return PLOT("Position as a set of clocks", "Sine values over positions 0 to 100 for a model dimension of 128.", [
        {"label": "fast", "series": [S(line(0, math.sin), "accent", label="dimension 0")], "points": [{"x": 10, "y": val(10, 0), "tone": "crit", "label": "pos 10"}, {"x": 54, "y": val(54, 0), "tone": "crit", "label": "pos 54"}], "note": f"**Dimension 0** repeats every 6.28 positions. It tells neighbours apart, but positions 10 and 54 get almost the same value: {val(10, 0):.3f} and {val(54, 0):.3f}."},
        {"label": "slower", "series": [S(line(0, math.sin), "muted", width=1), S(line(16, math.sin), "good", label="dimension 32")], "points": [{"x": 10, "y": val(10, 16), "tone": "crit", "label": "pos 10"}, {"x": 54, "y": val(54, 16), "tone": "crit", "label": "pos 54"}], "note": f"**Dimension 32** repeats every {2 * math.pi / w(16):.0f} positions. Here 10 and 54 are clearly different: {val(10, 16):.3f} and {val(54, 16):.3f}."},
        {"label": "slowest", "series": [S(line(0, math.sin), "muted", width=1), S(line(16, math.sin), "muted", width=1), S(line(32, math.sin), "violet", label="dimension 64")], "note": f"**Dimension 64** repeats every {2 * math.pi / w(32):.0f} positions, so over this range it only says *early* or *late*. Fast and slow dimensions together give each position its own pattern, like the hands of a clock."},
        {"label": "similarity", "series": [S([[p, round(dot(50, p), 4)] for p in range(101)], "good", label="similarity to position 50", width=3)], "note": f"**All 128 dimensions together.** The similarity to position 50 is 1 at 50, {dot(50, 51):.2f} one step away and {dot(50, 60):.2f} ten steps away. It depends only on the distance, and is the same to the left and to the right."}],
        xlim=[0, 100], ylim=[-1.1, 1.15], xlabel="position", ylabel="value", hint="Four steps")


def attention():
    toks = ["it", "rained", "today"]
    Q = [[1, 0, 1, 1], [0, 2, 0, 1], [1, 1, 0, 0]]; K = [[1, 0, 0, 1], [2, 2, 1, 1], [0, 1, 1, 0]]; V = [[1, 0], [0, 2], [3, 1]]
    sc = [[sum(a * b for a, b in zip(q, k)) for k in K] for q in Q]
    sd = [[x / 2 for x in r] for r in sc]
    sm = lambda r: [math.exp(x) / sum(math.exp(y) for y in r) for x in r]
    A = [sm(r) for r in sd]; U = [sm(r) for r in sc]
    O = [[sum(a * v[j] for a, v in zip(r, V)) for j in range(2)] for r in A]
    r0 = " + ".join(f"{a}×{b}" for a, b in zip(Q[0], K[1]))
    return GRID("Attention on three words, number by number", "Small whole numbers so every step can be checked by hand. In a model, Q, K and V are the embeddings times three learned matrices.", [
        {"label": "Q", "rowLabels": toks, "colLabels": ["q1", "q2", "q3", "q4"], "cells": Q, "accent": [[0, j] for j in range(4)], "note": "**Queries.** One row per word, d_k = 4 numbers each: what this word is looking for."},
        {"label": "K", "rowLabels": toks, "colLabels": ["k1", "k2", "k3", "k4"], "cells": K, "good": [[1, j] for j in range(4)], "note": "**Keys.** One row per word: what this word offers to others."},
        {"label": "QKᵀ", "rowLabels": toks, "colLabels": toks, "cells": sc, "cur": [0, 1], "note": f"**Scores.** Each cell is the dot product of a query (row) and a key (column). For *it* and *rained*: {r0} = {sc[0][1]}."},
        {"label": "÷ √d_k", "rowLabels": toks, "colLabels": toks, "cells": [[f"{x:.1f}" for x in r] for r in sd], "cur": [0, 1], "note": f"**Divide by √4 = 2.** Without this step the softmax would give *rained* {U[0][1]:.2f} of the attention of *it*; with it, {A[0][1]:.2f}."},
        {"label": "softmax", "rowLabels": toks, "colLabels": toks, "cells": [[f2(x) for x in r] for r in A], "accent": [[0, j] for j in range(3)], "note": f"**Softmax along each row.** Every row now sums to 1. *it* takes {A[0][0]:.0%} from itself, {A[0][1]:.0%} from *rained* and {A[0][2]:.0%} from *today*."},
        {"label": "V", "rowLabels": toks, "colLabels": ["v1", "v2"], "cells": V, "note": "**Values.** What each word passes on when it is attended to."},
        {"label": "output", "rowLabels": toks, "colLabels": ["o1", "o2"], "cells": [[f2(x) for x in r] for r in O], "good": [[0, 0], [0, 1]], "note": f"**Weighted sum of the values.** For *it*: {A[0][0]:.2f}×[1, 0] + {A[0][1]:.2f}×[0, 2] + {A[0][2]:.2f}×[3, 1] = [{O[0][0]:.2f}, {O[0][1]:.2f}]. The shape is back to one row per word."}], hint="Seven steps")


def heads():
    T = D["htoks"]; she = T.index("she")
    def fr(key, label, note):
        l, h, A = D["heads"][key]
        strong = [[i, j] for i, r in enumerate(A) for j, v in enumerate(r) if v >= .3]
        weak = [[i, j] for i, r in enumerate(A) for j, v in enumerate(r) if v < .05]
        return {"label": label, "rowLabels": T, "colLabels": T, "cells": [[f2(v) for v in r] for r in A], "good": strong, "dim": weak, "vars": f"BERT-base, layer {l}, head {h} (counted from 0)", "note": note}
    p = D["heads"]
    s = p["nurse"][2][she]
    n6 = f"**Who is *she*?** This head gives *nurse* {s[T.index('nurse')]:.2f} and *doctor* {s[T.index('doctor')]:.2f} from *she*. The sentence is ambiguous, and it is tempting to read this as the model choosing the nurse. Do not: one head is not the model's decision. To study that choice, mask or change inputs and measure the output."
    return GRID("Four heads of BERT on one sentence", "Row = the word that is reading, column = the word it reads from. Green cells hold at least 0.30, faded cells less than 0.05. Real weights from bert-base-uncased.", [
        fr("next", "next word", "**A position head.** Each word puts nearly all its weight on the word after it. It ignores meaning completely."),
        fr("prev", "previous word", "**The mirror image**, less strict: from the second *the* onwards, each word looks mostly at the one before it. The first words look at `[CLS]`."),
        fr("sep", "separator", "**A head that mostly reads `[SEP]`.** This pattern is common in later layers. `[SEP]` carries little content, so it acts as a place to put attention when the head has nothing to add."),
        fr("nurse", "pronoun", n6)], hint="Four steps")


def masks():
    toks = ["I", "like", "tea", "pad"]
    sc = [[2.0, 1.0, 0.5, 1.5], [1.0, 2.0, 1.5, 0.5], [0.5, 2.5, 1.0, 1.0], [1.0, 1.0, 1.0, 1.0]]
    def soft(mask):
        o = []
        for r, m in zip(sc, mask):
            z = sum(math.exp(x) for x, k in zip(r, m) if k); o.append([math.exp(x) / z if k else 0 for x, k in zip(r, m)] if z else [0] * 4)
        return o
    full = [[1] * 4] * 4; pad = [[1, 1, 1, 0]] * 4; cau = [[int(j <= i) for j in range(4)] for i in range(4)]; both = [[a * b for a, b in zip(x, y)] for x, y in zip(pad, cau)]
    show = lambda A: [[f2(v) for v in r] for r in A]
    off = lambda m: [[i, j] for i in range(4) for j in range(4) if not m[i][j]]
    inf = lambda m: [[f"{x:.1f}" if k else "−∞" for x, k in zip(r, q)] for r, q in zip(sc, m)]
    F, B, Cc = soft(full), soft(both), soft(cau)
    return GRID("Three masks on the same scores", "Row = the word that is reading, column = the word it reads from. The last position is padding.", [
        {"label": "scores", "rowLabels": toks, "colLabels": toks, "cells": [[f"{x:.1f}" for x in r] for r in sc], "note": "**The scores before any mask**, already divided by √d_k."},
        {"label": "no mask", "rowLabels": toks, "colLabels": toks, "cells": show(F), "crit": [[0, 3]], "note": f"**Softmax without a mask.** *I* gives {F[0][3]:.0%} of its attention to padding. The result would change with the length of the other sentences in the batch."},
        {"label": "padding", "rowLabels": toks, "colLabels": toks, "cells": inf(pad), "crit": off(pad), "note": "**Padding mask**: a whole *column* is set to −∞. Nobody reads the padding. An encoder uses only this mask."},
        {"label": "causal", "rowLabels": toks, "colLabels": toks, "cells": inf(cau), "crit": off(cau), "note": "**Causal mask**: everything *above the diagonal* is −∞. Each word reads itself and the words before it."},
        {"label": "both", "rowLabels": toks, "colLabels": toks, "cells": show(B), "dim": off(both), "note": f"**A decoder uses both.** After the softmax, masked cells are exactly 0 and the rest share the weight again: *like* gave itself {F[1][1]:.2f} without masks and {B[1][1]:.2f} now. The row for padding is computed but ignored by the loss."}], hint="Five steps")


def lens():
    L = D["lens"]; rank = [[k, round(math.log10(x[2]), 3)] for k, x in enumerate(L)]
    pt = lambda k, lab: {"x": k, "y": rank[k][1], "tone": "crit", "label": lab}
    top = lambda k: L[k][0][0][0].strip()
    q = lambda k, t: {"label": f"layer {k}", "series": [S(rank, "muted", width=1.2), S(rank[:k + 1], "accent", width=3)] if k else [S(rank, "muted", width=1.2)], "points": [pt(k, f"rank {L[k][2]:,}")], "note": t}
    return PLOT("What GPT-2 would say after each layer", "Prompt: *The Eiffel Tower is in the city of*. The state of the last word after each layer goes through the final norm and the output layer. The line is the rank of *Paris* among 50,257 tokens, as a power of ten: 0 is first place.", [
        q(0, f"**Before layer 1** the state is only the embedding of *of* plus its position. *Paris* is in place {L[0][2]:,}."),
        q(4, f"**After layer 4** the best guess is *{top(4)}*, a safe word after *of*. *Paris* is in place {L[4][2]:,}."),
        q(8, f"**After layer 8** the guesses are places: *{L[8][0][1][0].strip()}* is second. *Paris* is in place {L[8][2]}."),
        q(10, f"**After layer 10** *{top(10)}* leads with {L[10][0][0][1]:.2f} and *Paris* follows with {L[10][1]:.2f}. The model knows it wants a large European city."),
        q(12, f"**After layer 12** *Paris* is first, with a probability of only {L[12][1]:.2f}. Each block adds a correction to the same running vector; none computes the answer alone.")],
        xlim=[0, 12.6], ylim=[-.3, 4.8], xlabel="after layer", ylabel="log10 of the rank of Paris", hint="Five steps")


def mlm():
    M, Cl = D["mlm"], D["clm"]
    w = [r[0] for r in M]
    g = [["", "", ""]] + [[r[1].strip().replace("\n", "newline"), f2(r[2]), f"{r[3]:.2f}"] for r in Cl]
    cols = ["best guess", "its prob.", "true word"]
    return GRID("Fill the gap, or continue the text", "The sentence is *The capital of France is Paris.* Each row is one prediction, with real numbers from bert-base-uncased and gpt2.", [
        {"label": "BERT", "rowLabels": w, "colLabels": cols, "cells": [[r[1], f2(r[2]), f"{r[3]:.2f}"] for r in M], "good": [[i, 0] for i, r in enumerate(M) if r[0] == r[1]], "note": "**Masked prediction.** Each word is hidden in turn and BERT sees everything else. It is right every time here, because the words on the right give the answer away."},
        {"label": "GPT-2", "rowLabels": w, "colLabels": cols, "cells": g, "good": [[i + 1, 0] for i, r in enumerate(Cl) if r[0] == r[1]], "dim": [[0, 0], [0, 1], [0, 2]], "note": "**Next-word prediction.** GPT-2 sees only the words before. After *The* almost anything can follow, so its best guess has a probability of 0.01. It is a harder task at every position."},
        {"label": "why it matters", "rowLabels": ["predictions from one pass", "share of tokens that give a loss", "can continue a text"], "colLabels": ["BERT", "GPT-2"], "cells": [["masked only", "every position"], ["about 15%", "100%"], ["no", "yes"]], "note": "**Two training signals.** BERT learns from the hidden 15% of each text with context on both sides. GPT learns from every position and can generate, because at generation time the future does not exist either."}], hint="Three steps")


TARGETS = [("bpe", "01_foundations/1.3.js", "encoding", bpe), ("tfidf", "01_foundations/1.4.js", "sklearn", tfidf), ("emb", "01_foundations/1.6.js", "variants", emb),
           ("posenc", "04_transformer/4.2.js", "properties", posenc), ("attention", "04_transformer/4.3.js", "variance", attention), ("heads", "04_transformer/4.4.js", "legible", heads),
           ("masks", "04_transformer/4.5.js", "autoregressive", masks), ("lens", "04_transformer/4.7.js", "masks", lens), ("mlm", "05_modern/5.1.js", "t5", mlm)]

for key, rel, before, make in TARGETS:
    path = LESSONS / rel
    raw = path.read_bytes().decode("utf8"); crlf = "\r\n" in raw; src = raw.replace("\r\n", "\n")
    src = re.sub(r"    /\* trace:" + key + r" .*?/\* end trace:" + key + r" \*/\n\n?", "", src, flags=re.S)
    hit = [m for m in re.finditer(r'^ *\{ ?t: "h2".*id: "' + before + r'".*$', src, re.M)]
    assert len(hit) == 1, (rel, before, len(hit))
    b = make()
    for f in b["frames"]:
        assert len(f.get("vars", "")) < 100
        print(key, "|", f["label"], "|", f["note"])
    i = hit[0].start()
    src = src[:i] + f"    /* trace:{key} — generated by .build/nlp/add_traces.py; edit that script, not this block */\n    {_js(b, 2)},\n    /* end trace:{key} */\n\n" + src[i:]
    path.write_bytes((src.replace("\n", "\r\n") if crlf else src).encode("utf8"))
