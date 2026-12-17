EC.receiveLesson({
  id: "6.3",
  lede: "BM25 scores a document by summing, over the query's terms, an IDF weight times a saturating term-frequency factor. Implemented term by term it correlates **0.9999** with `rank_bm25`, and the measurement throws up three things worth more than the formula: a sweep of `k1` and `b` that produces **six identical rows** (and the algebra that predicts it), an IDF variant difference that weights the stopword *“the”* **4.5× higher** in the library than in my implementation, and a two-document corpus where the library's IDF is **exactly zero** so both documents score 0.0 and the query is unanswerable. BM25 is not one formula — it is a family, and the part that differs is the part that misbehaves on the tiny corpora you write tests on.",
  objectives: [
    "Implement the BM25 scoring formula term by term",
    "Verify it against a library without being fooled by tied scores",
    "Explain what k1 and b control and predict when they do nothing",
    "Compare IDF variants and say where they diverge",
    "State what BM25 fixes and the one failure it cannot reach"
  ],
  prerequisites: ["6.2", "nlp:1.4"],
  blocks: [
    { t: "h2", n: "01", id: "formula", text: "The formula", sub: "Term by term" },
    {
      kind: "matrix",
      title: "Three things worth more than the formula",
      caption: "Implemented term by term it correlates **0.9999** with `rank_bm25`. The surprise is the stopword handling: BM25Okapi does **not** floor a negative IDF to zero — it substitutes `epsilon × average_idf`, so *“the”* scores **0.7621** where a floor-to-zero variant gives 0.1681.",
      cols: ["my implementation", "rank_bm25"],
      rows: ["correlation overall", "IDF of a stopword", "score for “the”", "what k₁ and b control"],
      cells: [
        [{ text: "0.9999", tone: "good" }, { text: "the reference", tone: "good" }],
        [{ text: "floored to 0", tone: "warn" }, { text: "epsilon x average_idf", tone: "crit" }],
        [{ text: "0.1681", tone: "warn" }, { text: "0.7621", tone: "crit" }],
        ["saturation and length", { text: "the same — not the surprise", tone: "good" }]
      ],
      t: "diagram",
      id: "dg-6_3-01-0"
    },
    {
      t: "math",
      tex: "\\mathrm{score}(q,d) = \\sum_{t \\in q} \\mathrm{IDF}(t) \\cdot \\frac{f(t,d)\\,(k_1+1)}{f(t,d) + k_1\\left(1 - b + b\\,\\frac{|d|}{\\mathrm{avgdl}}\\right)}"
    },
    {
      t: "code",
      lang: "python",
      title: "The implementation (recorded earlier)",
      code: `def idf(self, t):
    n = self.df.get(t, 0)
    return math.log((self.N - n + 0.5) / (n + 0.5) + 1.0)

def score(self, query, i):
    d = self.docs[i]
    total = 0.0
    for t in tok(query):
        f = d.count(t)
        if f == 0:
            continue
        num = f * (self.k1 + 1)
        den = f + self.k1 * (1 - self.b + self.b * self.dl[i] / self.avgdl)
        total += self.idf(t) * num / den
    return total`,
      out: `  corpus: N=41 documents, avgdl=25.5 tokens
  query : 'Idempotency-Key header'

  the contribution of each query term to api-idempotency:
    idempotency-key    df=1   idf=3.332  f=1  ->  3.0849
    header             df=4   idf=2.234  f=1  ->  2.0678
    TOTAL              5.1527`,
      caption: "The rare term contributes more than the common one, which is the whole mechanism. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "code",
      lang: "python",
      title: "The complete class, and its check against rank_bm25 (executed)",
      code: `import math
import numpy as np
from rank_bm25 import BM25Okapi
from ragkit import EXACT, NATURAL, PUBLIC, ids, score, words

class BM25:
    def __init__(self, texts, k1=1.5, b=0.75, tok=words):
        self.docs, self.k1, self.b, self.tok = [tok(t) for t in texts], k1, b, tok
        self.N, self.avgdl = len(texts), sum(map(len, self.docs)) / len(texts)
        self.df = {}
        for d in self.docs:
            for t in set(d):
                self.df[t] = self.df.get(t, 0) + 1

    def idf(self, t):
        n = self.df.get(t, 0)
        return math.log((self.N - n + 0.5) / (n + 0.5) + 1)

    def score(self, query, i):
        d, total = self.docs[i], 0.0
        for t in self.tok(query):
            f = d.count(t)
            total += (
                self.idf(t)
                * f
                * (self.k1 + 1)
                / (f + self.k1 * (1 - self.b + self.b * len(d) / self.avgdl))
                if f
                else 0
            )
        return total

    def scores(self, query):
        return [self.score(query, i) for i in range(self.N)]

texts = [d.page_content for d in PUBLIC]
bm, lib = BM25(texts), BM25Okapi([words(t) for t in texts])
for t in ("idempotency-key", "header", "the"):
    print(
        f"{t:16} df {bm.df[t]:2}   idf here {bm.idf(t):.3f}   in rank_bm25 {lib.idf[t]:.3f}"
    )
q = "Idempotency-Key header"
a, b = bm.scores(q), lib.get_scores(words(q))
print(
    "best:",
    PUBLIC[int(np.argmax(a))].id,
    "| documents above zero:",
    sum(x > 0 for x in a),
    "of",
    bm.N,
    "| correlation",
    round(float(np.corrcoef(a, b)[0, 1]), 4),
)`,
      out: `idempotency-key  df  1   idf here 2.853   in rank_bm25 2.793
header           df  3   idf here 2.005   in rank_bm25 1.861
the              df 18   idf here 0.340   in rank_bm25 0.643
best: api-idempotency | documents above zero: 3 of 25 | correlation 0.9999`,
      caption: "The rare word is worth more than the common one. The two formulas for IDF agree on rare words and differ on common ones."
    },
    {
      t: "h2",
      n: "02",
      id: "ties",
      text: "Verifying it without fooling yourself",
      sub: "A tied tail makes an equality check meaningless"
    },
    {
      kind: "flow",
      title: "Ranks 5 through 41 are tied at zero, and their order is the sort's accident",
      caption: "**Only 4 of 41 documents score above zero** for a two-term query, because most contain neither term. So ranks 5 through 41 are **all tied at 0.0000, and their order is whatever the sort happened to produce** — which matters the moment anything reads beyond the top few: a `fetch_k` of 20 over BM25 returns 4 ranked documents and 16 arbitrary ones, and a fusion step downstream will treat rank 7 as meaningfully better than rank 12.",
      cols: 3,
      nodes: [
        { id: "q", label: "A two-term query", sub: "over 41 documents", tone: "accent" },
        { id: "n", label: "4 score above zero", sub: "most contain neither term", tone: "violet" },
        { id: "t", label: "37 tied at 0.0000", sub: "order = the sort's accident", tone: "crit" },
        {
          id: "f",
          label: "fetch_k=20 returns 16 arbitrary ones",
          sub: "indistinguishable from ranked",
          tone: "crit"
        },
        { id: "u", label: "And fusion will trust those ranks", sub: "rank 7 over rank 12", tone: "crit" }
      ],
      edges: [["q", "n"], ["n", "t"], ["t", "f"], ["f", "u"]],
      t: "diagram",
      id: "dg-6_3-02-1"
    },
    {
      t: "p",
      text: "Only **4 of 41** documents score above zero for that two-term query — most contain neither term. So ranks 5 through 41 are all tied at 0.0000, and their order is whatever the sort happened to produce."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Comparing two rankings over a tied tail tells you nothing",
      body: [
        {
          t: "p",
          text: "Two orderings derived from the **same scores** can differ, purely because one sorted `(score, index)` descending and the other used `argsort` ascending by index. A `mine[:5] == ref[:5]` check will pass or fail depending on which tie-break each path happened to use."
        },
        {
          t: "p",
          text: "That is a measurement bug, not a retrieval one, and it cuts both ways: it will have you debugging a correct implementation, or quietly reassure you about a broken one. Compare only down to the last non-zero score, or use a rank correlation — which here is **0.9999**."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "idf",
      text: "Two IDF variants",
      sub: "And the surprise is where they differ"
    },
    {
      kind: "matrix",
      title: "Two IDF variants, and one of them can go negative",
      caption: "The difference is a `+ 1` inside the logarithm, and it decides whether a score can be negative. **The Lucene-style formula is always positive. `BM25Okapi`'s crosses zero at df = N/2** — so a term appearing in more than half the corpus gets a *negative* weight, meaning a document containing it scores **worse** than one that does not. §04 shows what that does on a small corpus, where df = N/2 is reached easily.",
      cols: ["Formula", "Sign"],
      rows: ["Lucene-style", "BM25Okapi"],
      cells: [
        ["log((N - df + 0.5) / (df + 0.5) + 1)", { text: "always positive", tone: "good" }],
        ["log((N - df + 0.5) / (df + 0.5))", { text: "crosses zero at df = N/2", tone: "crit" }]
      ],
      t: "diagram",
      id: "dg-6_3-03-2"
    },
    {
      t: "table",
      head: ["", "Formula", "Sign"],
      rows: [
        ["mine (Lucene-style)", "`log((N - df + 0.5) / (df + 0.5) + 1)`", "always positive"],
        ["`BM25Okapi`", "`log((N - df + 0.5) / (df + 0.5))`", "**crosses zero at df = N/2**"]
      ]
    },
    {
      t: "code",
      lang: "text",
      title: "The same three terms under both (recorded earlier)",
      code: `term              df     mine     rank_bm25
idempotency-key   1      3.3322   3.2958
header            4      2.2336   2.1203
the               35     0.1681   0.7621`,
      caption: "They agree closely on rare terms and diverge by 4.5× on the commonest one. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "callout",
      kind: "insight",
      title: "The floor over-weights the most common terms",
      body: [
        {
          t: "p",
          text: "`the` appears in 35 of 41 documents, so `BM25Okapi`'s raw IDF for it is **−1.6977** — negative. `rank_bm25` does not use that; it substitutes `epsilon × average_idf`, which here is `0.25 × 3.0485 = 0.7621`."
        },
        {
          t: "p",
          text: "So the guard that exists to prevent negative scores ends up weighting a stopword at 0.7621 where my variant gives it 0.1681 — about **4.5× higher**. Neither is wrong; they are different variants of the same family. But the difference is concentrated exactly where it is least welcome, and 6.4 shows what that does to a real query."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "tiny",
      text: "Where the Okapi variant breaks down",
      sub: "On the corpus size you write tests on"
    },
    {
      kind: "flow",
      title: "A term in half the corpus makes the query unanswerable",
      caption: "With the term in **1 of 2** documents the Okapi IDF is exactly `log(1.5 / 1.5) = log(1) = 0`, so **both documents score 0.0 and the query is unanswerable.** With it in **2 of 2** the IDF is negative, and the epsilon floor is computed from the average IDF — **which is itself negative here** — so the \"floor\" is negative too and both documents score below zero. Neither case raises; both produce a ranking with no information in it.",
      cols: 3,
      nodes: [
        { id: "h", label: "The term in 1 of 2 documents", sub: "df = N/2 exactly", tone: "warn" },
        { id: "z", label: "IDF = log(1) = 0", sub: "both score 0.0", tone: "crit" },
        { id: "a", label: "The term in 2 of 2", sub: "df > N/2", tone: "warn" },
        {
          id: "n",
          label: "IDF negative, and so is the floor",
          sub: "the floor is the average IDF",
          tone: "crit"
        },
        { id: "r", label: "Neither raises", sub: "a ranking with no information", tone: "crit" }
      ],
      edges: [["h", "z"], ["a", "n"], ["z", "r"], ["n", "r"]],
      t: "diagram",
      id: "dg-6_3-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "Two documents, one query term (executed)",
      code: `for title, two in (
    ("term in 1 of 2", ["the cat sat", "the dog ran"]),
    ("term in 2 of 2", ["the cat sat", "the dog sat"]),
):
    lib2, mine = BM25Okapi([t.split() for t in two]), BM25(two, tok=str.split)
    n = mine.df["sat"]
    raw = math.log((2 - n + 0.5) / (n + 0.5))
    print(
        f"{title}: raw Okapi idf {raw:.4f} | rank_bm25 uses {lib2.idf['sat']:.4f}, scores {[round(float(x), 4) for x in lib2.get_scores(['sat'])]} | idf here {mine.idf('sat'):.4f}"
    )`,
      out: `term in 1 of 2: raw Okapi idf 0.0000 | rank_bm25 uses 0.0000, scores [0.0, 0.0] | idf here 0.6931
term in 2 of 2: raw Okapi idf -1.6094 | rank_bm25 uses -0.2012, scores [-0.2012, -0.2012] | idf here 0.1823`,
      caption: "In the first case one document plainly contains the word and both score zero."
    },
    {
      t: "p",
      text: "With the term in 1 of 2 documents, the Okapi IDF is exactly `log(1.5 / 1.5) = log(1) = 0`, so both documents score 0.0 and the query is unanswerable. With it in 2 of 2, the IDF is negative and the epsilon floor is computed from the average IDF — which is itself negative here — so the “floor” is negative too and both documents score below zero."
    },
    {
      t: "callout",
      kind: "warn",
      title: "Which is exactly where your unit tests live",
      body: [
        {
          t: "p",
          text: "The lesson is not that `rank_bm25` is buggy — it implements a published variant faithfully. It is that BM25's IDF term is the part that differs between variants, and it misbehaves on corpora of two or three documents."
        },
        {
          t: "p",
          text: "So a BM25 unit test built on a toy corpus can assert the wrong thing, pass, and tell you nothing about production. Test the scoring arithmetic on a fixed corpus of realistic size, and test the ranking behaviour separately."
        }
      ]
    },
    { t: "h2", n: "05", id: "k1b", text: "What k1 and b control", sub: "And why they do nothing here" },
    {
      kind: "layers",
      title: "Both tuning parameters do nothing on this corpus, for stated reasons",
      caption: "This is the measurement that stops a pointless sweep. **`k1` does nothing because every matched term appears exactly once** — the term-frequency distribution over all matches is `{1: 13}`, and with `f = 1` the saturation factor multiplies every term in every document by the same amount, so the **order** is unchanged. **`b` does nothing because the documents are the same length**: min 17, mean 25.5, max 39 tokens, standard deviation 4.5. `b` normalises by `|d| / avgdl`, and there is nothing to correct.",
      items: [
        { label: "k1", sub: "every matched term appears once: tf distribution is {1: 13}", tone: "violet" },
        { label: "b", sub: "lengths are 17 to 39 tokens, sd 4.5 - nothing to normalise", tone: "violet" }
      ],
      t: "diagram",
      id: "dg-6_3-05-4"
    },
    {
      t: "code",
      lang: "text",
      title: "Six settings, six identical rows (recorded earlier)",
      code: `k1    b      MRR (exact terms)   MRR (natural)
0.0   0.75   1.000               0.286
0.5   0.75   1.000               0.286
1.5   0.75   1.000               0.286
3.0   0.75   1.000               0.286
1.5   0.00   1.000               0.286
1.5   1.00   1.000               0.286`,
      caption: "Not a broken sweep — what the algebra predicts on this corpus. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "dl",
      items: [
        [
          "`k1` does nothing because every matched term appears exactly once",
          "The term-frequency distribution over all matches is `{1: 13}`. With `f = 1`, the factor multiplies every term in every document by the same amount, so the **order** is untouched. `k1` only reorders when documents differ in how often they repeat a term."
        ],
        [
          "`b` does nothing because the documents are the same length",
          "Lengths are min 17, mean 25.5, max 39 tokens, with a standard deviation of 4.5. `b` normalises by `|d| / avgdl`, so with little variation there is nothing to correct."
        ]
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "A constructed corpus where k1 does reorder (executed)",
      code: `for k1 in (0.0, 1.5, 100.0):
    s = BM25(
        ["alpha b c d e", "alpha alpha alpha alpha alpha"], k1=k1, b=0, tok=str.split
    ).scores("alpha")
    print(
        f"k1={k1:<6} once {s[0]:.4f}   five times {s[1]:.4f}   ratio {s[1] / s[0]:.2f}"
    )`,
      out: `k1=0.0    once 0.1823   five times 0.1823   ratio 1.00
k1=1.5    once 0.1823   five times 0.3506   ratio 1.92
k1=100.0  once 0.1823   five times 0.8769   ratio 4.81`,
      caption: "At `k1=0` repetition is worth nothing; as `k1` grows it saturates toward 5×."
    },
    {
      t: "callout",
      kind: "mental",
      title: "A flat sweep is a result, not a failure",
      body: [
        {
          t: "p",
          text: "It is tempting to widen the grid when every row comes back the same. The better move is to work out what the parameter does and check whether the corpus exercises it — here, both parameters were provably inert for structural reasons, and no grid would have found otherwise."
        },
        {
          t: "p",
          text: "That is worth generalising: before tuning anything, confirm the data varies along the axis the parameter controls. A flat sweep on a corpus of uniform-length documents with no repeated terms is the expected outcome, and reading it as “BM25 tuning does not matter” would be the wrong conclusion to carry to a different corpus."
        }
      ]
    },
    {
      t: "h2",
      n: "06",
      id: "limits",
      text: "What BM25 fixes and what it cannot",
      sub: "The mirror image of 6.2"
    },
    {
      kind: "flow",
      title: "The one failure left after BM25, and no parameter reaches it",
      caption: "The worst single case is `I forgot my password`, which scores above zero on **0 of 41 documents.** The relevant document says *\"Credential recovery … signed recovery link\"* and **contains neither *forgot* nor *password*.** No value of `k1` or `b` reaches that, because **the term is not in the document at all** — which makes it the complement of 6.2's dense failure rather than a weakness of BM25. Dense bridges vocabulary and misses exact terms; BM25 does exactly the reverse, which is the argument for 6.4.",
      cols: 3,
      nodes: [
        { id: "q", label: "'I forgot my password'", sub: "the user's words", tone: "accent" },
        {
          id: "d",
          label: "The document says 'credential recovery'",
          sub: "neither term appears",
          tone: "crit"
        },
        { id: "z", label: "0 of 41 score above zero", sub: "nothing to rank", tone: "crit" },
        { id: "p", label: "No k1 or b reaches it", sub: "the term is absent", tone: "crit" },
        { id: "c", label: "And dense got this one right", sub: "the exact complement", tone: "good" }
      ],
      edges: [["q", "d"], ["d", "z"], ["z", "p"], ["p", "c"]],
      t: "diagram",
      id: "dg-6_3-06-5"
    },
    {
      t: "code",
      lang: "text",
      title: "Both query classes (recorded earlier)",
      code: `exact terms   : R@5 1.000  MRR 1.000   (dense was 0.875 / 0.781)
natural       : R@5 0.357  MRR 0.286   (dense was 1.000 / 0.964)`,
      caption: "Perfect on the class dense missed; far worse on the class dense handled. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "p",
      text: "The worst single case is `I forgot my password`, which scores above zero on **0 of 41** documents. The relevant document says *“Credential recovery … signed recovery link”* and contains neither *forgot* nor *password*. No value of `k1` or `b` reaches that, because the term is not in the document at all — it is the one failure lexical tuning cannot touch, and 6.4 shows what BM25 returns anyway."
    },
    {
      t: "code",
      lang: "python",
      title: "BM25Retriever, and the default that hurts (executed)",
      code: `from langchain_community.retrievers import BM25Retriever

default = BM25Retriever.from_documents(PUBLIC, k=3)  # splits at spaces and nothing else
better = BM25Retriever.from_documents(
    PUBLIC, k=3, preprocess_func=words
)  # lower case, no punctuation, keeps api-version together
for q in ("saml 2.0", "webauthn", "Retry-After"):
    print(
        f"{q:12} default {ids(default.invoke(q))[:2]}   own words {ids(better.invoke(q))[:2]}"
    )
for title, r in (("default", default), ("own words", better)):
    print(
        f"{title:10} exact {score(lambda q: ids(r.invoke(q)), EXACT, 3)}  ordinary {score(lambda q: ids(r.invoke(q)), NATURAL, 3)}"
    )`,
      out: `saml 2.0     default ['auth-sso', 'ops-status']   own words ['auth-sso', 'ops-status']
webauthn     default ['ops-cancel-report', 'ops-status']   own words ['auth-mfa', 'ops-status']
Retry-After  default ['api-limits', 'ops-status']   own words ['api-limits', 'ops-status']
default    exact (0.75, 0.75)  ordinary (0.143, 0.143)
own words  exact (1.0, 1.0)  ordinary (0.143, 0.143)`,
      caption: "**The default tokeniser splits on spaces only**, so “refund,” and “Refund” are other words than “refund”. `BM25Retriever` also keeps all documents in memory. For millions of documents use the keyword search of OpenSearch or PostgreSQL."
    },
    {
      t: "p",
      text: "**The default tokeniser splits on whitespace only, so punctuation becomes part of the term** and “refund,” never matches “refund” — a `preprocess_func` is a one-line fix that measurably moves recall. And the scaling limit is hard rather than gradual: this implementation scores the whole corpus per query, so past a few hundred thousand documents the lexical half has to move to an inverted index."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Implement BM25 from the formula",
      difficulty: "advanced",
      minutes: 36,
      body: [
        {
          t: "p",
          text: "Build BM25 with an inverted index. It scores only documents that contain a word, returns an empty list if no word matches, and allows adding and removing. Check the scores against the simple class."
        }
      ],
      requirements: [
        "Same scores as the simple version",
        "Empty result instead of a tie of zeros",
        "Add, replace and remove",
        "Count how many documents were touched"
      ],
      hint: "For each word store `{document: frequency}`.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# an inverted index: score only the documents that contain a word, refuse to rank a
# tie of zeros, and allow updates
from collections import Counter, defaultdict

class Index:
    def __init__(self, k1=1.5, b=0.75):
        self.k1, self.b, self.post, self.len = k1, b, defaultdict(dict), {}

    def add(self, i, text):
        self.remove(i)
        c = Counter(words(text))
        self.len[i] = sum(c.values())
        for t, f in c.items():
            self.post[t][i] = f

    def remove(self, i):
        if self.len.pop(i, None) is not None:
            for t in [t for t, d in self.post.items() if i in d]:
                del self.post[t][i]

    def search(self, q, k=5):
        n, avg, s = (
            len(self.len),
            sum(self.len.values()) / len(self.len),
            defaultdict(float),
        )
        self.touched = 0
        for t in words(q):
            found = self.post.get(t, {})
            idf = math.log((n - len(found) + 0.5) / (len(found) + 0.5) + 1)
            for i, f in found.items():
                self.touched += 1
                s[i] += (
                    idf
                    * f
                    * (self.k1 + 1)
                    / (f + self.k1 * (1 - self.b + self.b * self.len[i] / avg))
                )
        return sorted(((v, i) for i, v in s.items()), key=lambda x: (-x[0], x[1]))[:k]

ix = Index()
for d in PUBLIC:
    ix.add(d.id, d.page_content)
same = all(
    abs(v - bm.score(q, [d.id for d in PUBLIC].index(i))) < 1e-9
    for q, _ in EXACT
    for v, i in ix.search(q)
)
print("same scores as the simple class:", same)
for q in ("Retry-After", "I forgot my password"):
    r = ix.search(q)
    print(
        f"{q:22} {[i for _, i in r]}  documents touched: {ix.touched} of {len(PUBLIC)}"
    )
ix.add("new", "Salesforce connector.")
print("after an update:", [i for _, i in ix.search("salesforce")], end=" ")
ix.remove("new")
print("after a delete:", ix.search("salesforce"))`,
        out: `same scores as the simple class: True
Retry-After            ['api-limits']  documents touched: 1 of 25
I forgot my password   []  documents touched: 0 of 25
after an update: ['new'] after a delete: []`,
        notes: [
          {
            t: "p",
            text: "The index touches only documents with a word of the question. That is why keyword search is fast for millions of texts."
          },
          {
            t: "p",
            text: "Without a common word the result is empty. An honest empty list is better than a ranking of zeros, and fusion needs that (6.5)."
          },
          { t: "p", text: "Ties are broken by the id, so the result is the same in every run." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the BM25 unit test that passed on a lie",
      body: [
        {
          t: "p",
          text: "A team writes a BM25 test with two documents: one containing the search term, one not. They assert the first ranks above the second. The test fails, both documents scoring exactly 0.0, and they conclude the library is broken and write their own."
        },
        {
          t: "p",
          text: "The library is correct. With the term in 1 of 2 documents, the Okapi IDF is `log(1.5/1.5)`, which is exactly zero — a term appearing in half the corpus carries no information by that formula, which is the right answer to a question nobody meant to ask."
        },
        {
          t: "p",
          text: "The structural issue is that IDF is a function of corpus statistics, so any test whose corpus is unrealistically small is testing a different regime from production. The fix is to separate the two concerns: assert the scoring arithmetic against hand-computed values on a fixed corpus of realistic size, and assert ranking behaviour separately where the IDF term is not degenerate."
        }
      ]
    }
  ],
  takeaways: [
    "**BM25 sums, over query terms, IDF times a saturating term-frequency factor.**",
    "**The rare term dominates**: `idempotency-key` (df=1) contributed 3.08 against `header` (df=4) at 2.07.",
    "**Only 4 of 41 documents scored above zero**, so the rest are tied at 0.0000.",
    "**Comparing two rankings over a tied tail tells you nothing** — the result depends on the sort's tie-break.",
    "**Use rank correlation instead** — 0.9999 against `rank_bm25` here.",
    "**BM25 is a family of formulas and the IDF term is what differs.**",
    "**`BM25Okapi`'s IDF crosses zero at df = N/2 and goes negative**; the Lucene-style variant is always positive.",
    "**rank_bm25 substitutes `epsilon x average_idf`**, weighting the stopword ‘the’ 4.5x higher than my variant.",
    "**On two documents with the term in one, the Okapi IDF is exactly zero** — both score 0.0 and the query is unanswerable.",
    "**Which is exactly the corpus size unit tests use**, so a BM25 test can assert the wrong thing and pass.",
    "**The k1/b sweep gave six identical rows**, because every matched term appears once and lengths are uniform.",
    "**A flat sweep is a result** — check the data varies along the parameter's axis before tuning.",
    "**BM25 is dense's mirror image**: 1.000 MRR on exact terms, 0.286 on natural queries.",
    "**`I forgot my password` scores above zero on 0 of 41 documents** — the failure no lexical tuning can reach."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A k1 and b sweep produces six identical rows. What is the right next step?",
        options: [
          "Widen the grid and try more extreme values",
          "Check whether the corpus varies on those axes",
          "Conclude that BM25 tuning does not matter",
          "Switch to a different BM25 implementation"
        ],
        answer: 1,
        why: "Here both parameters were provably inert: every matched term appeared exactly once, so with f=1 the k1 factor scales every term equally and cannot reorder, and document lengths had a standard deviation of 4.5 on a mean of 25.5, leaving b nothing to normalise. No grid would have found otherwise, and concluding that tuning never matters would be the wrong lesson to carry to a corpus with long documents and repeated terms."
      },
      {
        stem: "Why can comparing two BM25 rankings with a list equality check mislead you?",
        options: [
          "Floating-point scores never compare exactly",
          "Most scores tie at 0.0, so the tail is arbitrary",
          "The two return different numbers of results",
          "Document ids are not stable between runs"
        ],
        answer: 1,
        why: "Only 4 of 41 documents scored above zero for a two-term query. Ranks 5 onward are all tied at 0.0000, so two orderings derived from identical scores can differ purely by tie-break — one sorting (score, index) descending, the other using argsort. The check passes or fails for reasons unrelated to correctness, which can hide a real bug as easily as invent one."
      },
      {
        stem: "rank_bm25 gives the stopword “the” an IDF of 0.7621 where a Lucene-style variant gives 0.1681. Why?",
        options: [
          "rank_bm25 does not remove stopwords",
          "Its epsilon floor replaces negative IDF",
          "The two use different logarithm bases",
          "rank_bm25 counts document frequency differently"
        ],
        answer: 1,
        why: "With df=35 of N=41 the raw Okapi IDF is −1.6977. Rather than let a term contribute negatively, rank_bm25 replaces it with 0.25 times the average IDF, which here is 0.7621 — higher than the Lucene-style variant's always-positive 0.1681. The guard against negative scores ends up over-weighting the commonest terms, which is precisely where the difference is least welcome."
      },
      {
        stem: "On a two-document corpus with the search term in one document, rank_bm25 scores both 0.0. What is happening?",
        options: [
          "The tokeniser silently dropped the term",
          "Okapi IDF here is log(1), exactly zero",
          "The library needs at least three documents",
          "Term-frequency saturation zeroed the score"
        ],
        answer: 1,
        why: "A term in exactly half the corpus is uninformative by that formula, and with N=2 and df=1 the ratio is exactly 1, whose logarithm is 0. The library is correct; the test corpus is in a degenerate regime. Since IDF depends on corpus statistics, any assertion made on a two-document corpus is testing different behaviour from production."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "BM25",
    questions: [
      {
        level: "core",
        q: "Explain BM25 and what its parameters do.",
        strong: "A strong answer explains the saturation and length normalisation concretely.",
        answer: [
          {
            t: "p",
            text: "For each query term you take an IDF weight — how rare the term is in the corpus — times a term-frequency factor that saturates, and sum over the query's terms."
          },
          {
            t: "p",
            text: "k1 controls that saturation. At k1 equals zero, a term appearing five times counts the same as once, so only presence matters. As k1 grows, repetition counts for more but with diminishing returns — on a constructed example I measured the ratio between a document with the term once and one with it five times going from 1.0 at k1=0, to 1.9 at 1.5, to 4.8 at k1=100."
          },
          {
            t: "p",
            text: "b controls length normalisation, dividing by document length over average length. At b=0 a long document is not penalised for being long; at b=1 it fully is."
          },
          {
            t: "p",
            text: "Worth knowing that both can be inert. On a corpus I measured, a six-point sweep gave six identical results — every matched term appeared exactly once, so k1 scaled everything equally and could not reorder, and the documents were all about the same length, so b had nothing to normalise. That is a result rather than a broken experiment, and the right response is to check whether the data varies along the axis before tuning it."
          }
        ]
      },
      {
        level: "advanced",
        q: "Have you hit a surprise with a BM25 implementation?",
        strong: "A strong answer knows IDF is where variants differ.",
        answer: [
          {
            t: "p",
            text: "Yes — BM25 is a family of formulas rather than one, and the IDF term is the part that differs between them. That caught me in two places."
          },
          {
            t: "p",
            text: "The first was on a tiny corpus. With two documents and the search term in exactly one of them, the Okapi IDF is log of 1.5 over 1.5, which is exactly zero, so both documents score 0.0 and the query is unanswerable even though one plainly contains the word. That is correct by the formula — a term in half the corpus is uninformative — and it is a terrible surprise in a unit test, which is exactly the corpus size unit tests use. I now test the scoring arithmetic against hand-computed values on a realistic corpus and test ranking behaviour separately."
          },
          {
            t: "p",
            text: "The second was the fix for negative IDF. Okapi IDF goes negative once a term is in more than half the corpus, and rank_bm25 substitutes epsilon times the average IDF rather than allowing that. On a 41-document corpus that gave the stopword 'the' an IDF of 0.76 where the Lucene-style variant gives 0.17 — about four and a half times higher. So the guard against negative scores ends up over-weighting the most common terms, which is the worst possible place for the two variants to disagree."
          },
          {
            t: "p",
            text: "The practical consequence is that I do not treat a BM25 score as portable between implementations, and I compare rankings with a rank correlation rather than list equality — especially since most documents score exactly zero for a short query, so the tail is tied and its order is a sort artefact."
          }
        ]
      },
      {
        level: "core",
        q: "When would you reach for BM25 rather than a dense retriever?",
        strong: "A strong answer is about the signal, with numbers.",
        answer: [
          {
            t: "p",
            text: "When the decisive signal is that a document literally contains a rare string — product names, error codes, header names, identifiers, anything a user types because they already know it."
          },
          {
            t: "p",
            text: "On the corpus I measured, BM25 scored a perfect 1.000 recall and 1.000 MRR on rare exact terms where dense managed 0.875 and 0.781. One query, an HTTP header name, dense did not retrieve at all in its top five and BM25 put it first. That is the whole case for keeping a lexical retriever."
          },
          {
            t: "p",
            text: "The mirror image is the reason not to use it alone. On natural-language queries BM25 got 0.357 recall and 0.286 MRR against dense's 1.000 and 0.964. And one query — 'I forgot my password' — scored above zero on zero of 41 documents, because not one of its terms appears anywhere in the corpus."
          },
          {
            t: "p",
            text: "That last case is the one worth internalising, because it is not a tuning problem. No value of k1 or b reaches a term that is absent. It is also why BM25's output needs a sanity check before you use it: with every document at zero it still returned a confident-looking top three, which was just the sort's tie order."
          }
        ]
      }
    ]
  }
});
