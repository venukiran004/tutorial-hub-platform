EC.receiveLesson({
  id: "6.4",
  lede: "Dense and sparse retrieval fail on different query classes, so combining them should help. The measurement says the obvious way of doing it is wrong three times over — and the third reason is the one nobody mentions. Cosine is bounded and BM25 is not; BM25's scale moves between queries; and **BM25's magnitude is anti-correlated with its usefulness here**. *“how long do you keep my information”* scores **3.8583** on nothing but the stopwords *do* and *you*, higher than `Retry-After`'s 2.9871 earned on the one term that matters. Meanwhile *“I forgot my password”* keeps **no tokens at all**, so all 41 documents tie at 0.0000 — and BM25 still returns a confident-looking top three.",
  objectives: [
    "Show that dense and sparse retrieval fail on different query classes",
    "Measure how much of each query survives tokenisation",
    "Explain the three separate reasons a weighted sum fails",
    "Show why per-query normalisation makes it worse",
    "Describe what EnsembleRetriever fixes and what it does not"
  ],
  prerequisites: ["6.2", "6.3"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "disagree",
      text: "They disagree by design",
      sub: "And one of these lists is not a ranking"
    },
    {
      kind: "trace",
      title: "On two queries, the two retrievers share no documents at all",
      caption: "`Retry-After`: dense returns `api-idempotency, api-webhooks, bill-refund` and BM25 returns `api-limits, ops-backup, ops-sla` — **no overlap.** `I forgot my password`: dense returns `auth-reset` first and BM25 returns nothing above zero. **They disagree by design**, which is the premise of fusion rather than a problem with it: two retrievers that agreed would be one retriever, and the value of combining them comes entirely from the disagreement.",
      left: "query and retriever",
      codeW: 200,
      vars: ["top 3"],
      steps: [
        {
          code: "'Retry-After', dense",
          state: ["api-idempotency, api-webhooks, bill-refund"],
          tone: "warn"
        },
        {
          code: "'Retry-After', bm25",
          state: ["api-limits, ops-backup, ops-sla"],
          changed: [0],
          tone: "warn",
          note: "no overlap at all"
        },
        { code: "'I forgot my password', dense", state: ["auth-reset first"], tone: "good" },
        { code: "'I forgot my password', bm25", state: ["nothing above zero"], tone: "crit" }
      ],
      t: "diagram",
      id: "dg-6_4-01-1"
    },
    {
      t: "code",
      lang: "text",
      title: "Two retrievers, two query classes (recorded earlier)",
      code: `query: 'Retry-After'
  dense: ['api-idempotency', 'api-webhooks', 'bill-refund']
  bm25 : ['api-limits', 'ops-backup', 'ops-sla']

query: 'I forgot my password'
  dense: ['auth-reset', 'auth-signin-fail', 'bill-cancel-trial']
  bm25 : ['ops-backup', 'ops-sla', 'ops-status']`,
      caption: "`api-limits` is relevant for the first; `auth-reset` for the second. Each retriever gets one right. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "h2",
      n: "02",
      id: "survives",
      text: "How much of each query survives",
      sub: "The column that explains everything else"
    },
    {
      kind: "matrix",
      title: "BM25’s magnitude is anti-correlated with its usefulness",
      caption: "The obvious way to combine dense and sparse is wrong three times over, and the third reason is the one nobody mentions: cosine is bounded and BM25 is not, so a weighted sum is **uncalibrated**. Worse, a high BM25 score can mean the query was all stopwords.",
      cols: ["BM25 score", "tokens kept", "what it means"],
      rows: ["“I forgot my password”", "“how long do you keep…”"],
      cells: [
        [
          { text: "a 41-way tie at 0.0000", tone: "crit" },
          { text: "ZERO", tone: "crit" },
          { text: "still returns a top-3", tone: "crit" }
        ],
        [
          { text: "3.8583 — confident", tone: "crit" },
          { text: "stopwords only", tone: "crit" },
          { text: "high score, no signal", tone: "crit" }
        ]
      ],
      t: "diagram",
      id: "dg-6_4-02-0"
    },
    {
      t: "code",
      lang: "text",
      title: "Surviving terms, per query (recorded earlier)",
      code: `query                                  max     docs>0  surviving terms
'Idempotency-Key header'               5.1527  4       ['idempotency-key', 'header']
'mTLS'                                 3.3009  1       ['mtls']
'Retry-After'                          2.9871  1       ['retry-after']
'stop my plan renewing'                2.8963  2       ['plan']
'how long do you keep my information'  3.8583  5       ['do', 'you']
'I forgot my password'                 0.0000  0       []`,
      caption: "Two rows deserve attention, and both are fatal to weighted fusion. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "code",
      lang: "python",
      title: "The magnitude says nothing (executed)",
      code: `from rank_bm25 import BM25Okapi
from ragkit import EXACT, NATURAL, PUBLIC, ids, make_store, score, words

store, bm = make_store(), BM25Okapi([words(d.page_content) for d in PUBLIC])
known = {w for d in PUBLIC for w in words(d.page_content)}
right = dict(NATURAL + EXACT)
print(f"{'question':36} best score  above 0  right?  words that matched")
for q in (
    "Retry-After",
    "mTLS",
    "stop my plan renewing",
    "how long do you keep my information",
    "I forgot my password",
):
    s = bm.get_scores(words(q))
    top = PUBLIC[max(range(len(s)), key=lambda i: s[i])].id
    print(
        f"{q:36} {max(s):10.2f}  {sum(x > 0 for x in s):7}  {'yes' if top in right[q] else 'no':6}  {[w for w in words(q) if w in known]}"
    )`,
      out: `question                             best score  above 0  right?  words that matched
Retry-After                                2.54        1  yes     ['retry-after']
mTLS                                       2.88        1  yes     ['mtls']
stop my plan renewing                      2.88        1  no      ['plan']
how long do you keep my information        2.88        1  no      ['you']
I forgot my password                       0.00        0  no      []`,
      caption: "The last question matched nothing, and the argmax still names a document."
    },
    {
      t: "callout",
      kind: "trap",
      title: "A confident ranking over 41 tied zeros",
      body: [
        {
          t: "p",
          text: "`I forgot my password` keeps **nothing** — not one query token appears in any document. So all 41 documents score exactly 0.0000, and BM25 still returns `['ops-backup', 'ops-sla', 'ops-status']`."
        },
        {
          t: "p",
          text: "That list is not a ranking. It is 6.3's tied tail: 41 documents at zero, ordered by whatever the sort did. BM25 has produced a confident-looking top three containing **no information whatsoever**, and nothing in its output distinguishes this from a real result."
        }
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "And the magnitude points the wrong way",
      body: [
        {
          t: "p",
          text: "`how long do you keep my information` scores **3.8583** — higher than `Retry-After` at 2.9871 — and the only surviving terms are `do` and `you`. The score is produced entirely by stopwords matching whichever documents happen to contain them."
        },
        {
          t: "p",
          text: "So BM25's magnitude is not monotone in usefulness on this corpus. Its highest-scoring natural query is its least useful one, and its lowest-scoring exact query is one it answers perfectly. That is worse than an uncalibrated scale — it is an **anti-correlated** one, and no monotone transform fixes a sign error."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "three",
      text: "Three reasons a weighted sum fails",
      sub: "Any one of them is sufficient"
    },
    {
      kind: "trace",
      title: "Three reasons a weighted sum fails, and the ranges are the first",
      caption: "On one query: **dense scores span 0.5757 and BM25 scores span 5.1527** — an order of magnitude apart, so any fixed weight is really a weight times a scale factor nobody wrote down. **Second**, the ranges are per-query: dense's minimum is **negative** here, so a sum can be dragged down by a strongly-disliked document. **Third**, a weight fitted on one query distribution does not transfer, which §04 shows normalisation makes worse rather than better.",
      left: "retriever",
      codeW: 170,
      vars: ["top 3 scores", "corpus range"],
      steps: [
        { code: "dense", state: ["0.4672, 0.308, 0.2663", "-0.1085 to +0.4672"], tone: "accent" },
        {
          code: "bm25",
          state: ["5.1527, 2.2929, 2.0678", "0.0000 to +5.1527"],
          changed: [1],
          tone: "crit",
          note: "9x the range"
        },
        { code: "so a fixed weight", state: ["is weight x unknown scale", "per query"], tone: "violet" }
      ],
      t: "diagram",
      id: "dg-6_4-03-2"
    },
    {
      t: "code",
      lang: "text",
      title: "Both distributions, one query (recorded earlier)",
      code: `query: 'Idempotency-Key header'
  dense scores: [0.4672, 0.308, 0.2663]
  bm25 scores : [5.1527, 2.2929, 2.0678]

over the whole corpus, for this one query:
  dense: min -0.1085  max +0.4672  range 0.5757
  bm25 : min +0.0000  max +5.1527  range 5.1527`,
      caption: "An order of magnitude apart, and only one of them is bounded. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "code",
      lang: "python",
      title: "What a weighted sum does (executed)",
      code: `def dense_scores(q):
    return {d.id: s for d, s in store.similarity_search_with_score(q, k=len(PUBLIC))}

def weighted(q, w, normalise=False):
    a, b = dense_scores(q), dict(zip(ids(PUBLIC), bm.get_scores(words(q))))
    if normalise:
        a, b = (
            {
                i: (v - min(x.values())) / ((max(x.values()) - min(x.values())) or 1)
                for i, v in x.items()
            }
            for x in (a, b)
        )
    return sorted(a, key=lambda i: -(w * a[i] + (1 - w) * b[i]))

print(
    "weight of dense   exact MRR   ordinary MRR   (scores added as they are | scaled to 0..1)"
)
for w in (0, 0.3, 0.5, 0.7, 1):
    r = [
        score(lambda q: weighted(q, w, n), qs)[1]
        for qs in (EXACT, NATURAL)
        for n in (False, True)
    ]
    print(f"{w:15}   {r[0]:.2f} | {r[1]:.2f}   {r[2]:.2f} | {r[3]:.2f}")`,
      out: `weight of dense   exact MRR   ordinary MRR   (scores added as they are | scaled to 0..1)
              0   1.00 | 1.00   0.48 | 0.48
            0.3   1.00 | 1.00   0.50 | 0.56
            0.5   1.00 | 1.00   0.57 | 0.82
            0.7   1.00 | 0.61   0.69 | 0.96
              1   0.44 | 0.44   1.00 | 1.00`,
      caption: "The best weight depends on the kind of question. It is also tuned on the questions that it is measured with, so the table is too friendly."
    },
    {
      t: "ol",
      items: [
        "**Different bounds.** Cosine is bounded in [−1, 1] by construction; BM25 is an unbounded sum over query terms. So `0.5*dense + 0.5*bm25` is dominated by BM25 whenever BM25 fires — the weights are not expressing a preference, they are being overwhelmed by a scale difference.",
        "**The scale moves between queries.** 2.99 to 5.15 across the rows above, so a weight tuned on one query is wrong on the next.",
        "**And it moves in the wrong direction.** A high BM25 score can mean “matched two stopwords” and a low one can mean “matched the single rare term that answers the question”."
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "norm",
      text: "Why normalising is worse, not better",
      sub: "The obvious repair"
    },
    {
      kind: "flow",
      title: "Normalisation destroys the one piece of information that mattered",
      caption: "The obvious fix for incomparable ranges is to normalise each retriever's scores to [0, 1], and it is **worse, not better.** On a query where something matched but **nothing relevant did**, normalisation **maps the best irrelevant document to exactly 1.0 — the same value a perfect match would receive.** It destroys the one piece of information that said *this result was weak*, which is the opposite of what a fusion step needs.",
      cols: 3,
      nodes: [
        { id: "r", label: "Ranges are incomparable", sub: "so normalise to [0,1]", tone: "accent" },
        {
          id: "q",
          label: "A query where nothing relevant matched",
          sub: "but something did",
          tone: "warn"
        },
        { id: "o", label: "The best irrelevant doc maps to 1.0", sub: "exactly", tone: "crit" },
        { id: "s", label: "The same value a perfect match gets", sub: "indistinguishable", tone: "crit" },
        { id: "d", label: "Weakness was the information", sub: "and normalising deleted it", tone: "crit" }
      ],
      edges: [["r", "q"], ["q", "o"], ["o", "s"], ["s", "d"]],
      t: "diagram",
      id: "dg-6_4-04-3"
    },
    {
      t: "callout",
      kind: "warn",
      title: "On the degenerate query it is not even reachable",
      body: [
        {
          t: "p",
          text: "Min-max normalising each retriever per query is the obvious fix. Applied to `I forgot my password`: all 41 documents are at 0.0000, so `max - min` is **0.0000** and the normalisation is a division by zero."
        },
        {
          t: "p",
          text: "The usual guard is to emit zeros, or to emit 1.0 for the arbitrary top document — and the second choice manufactures a *maximally confident* signal out of 41 tied zeros. You have taken the worst possible input and given it the highest possible score."
        }
      ]
    },
    {
      t: "p",
      text: "On a query where something matched but nothing relevant did, normalisation is reachable and still wrong: it maps the best irrelevant document to exactly 1.0, the same value a perfect match would receive. Normalisation destroys the one piece of information that said this result was weak, which is the opposite of what a fusion step needs."
    },
    {
      t: "h2",
      n: "05",
      id: "ensemble",
      text: "What EnsembleRetriever does",
      sub: "It refuses to read the scores"
    },
    {
      kind: "flow",
      title: "Reading orderings and never scores sidesteps two of the three reasons",
      caption: "`EnsembleRetriever` applies reciprocal rank fusion, **reading each retriever's ordering and never its scores.** That sidesteps reasons 1 and 2 entirely: **rank 1 means the same thing whatever scale a retriever's scores are on**, with no normalisation and no per-query calibration. What it does not sidesteps is reason 3 — the weights between retrievers are still a fitted choice, which is what 6.5 measures and finds cannot be fixed by tuning.",
      cols: 3,
      nodes: [
        { id: "o", label: "Read the ordering only", sub: "never the scores", tone: "violet" },
        { id: "s", label: "Scale-independent", sub: "reason 1, gone", tone: "good" },
        { id: "c", label: "No per-query calibration", sub: "reason 2, gone", tone: "good" },
        { id: "w", label: "The weights remain a choice", sub: "reason 3, still there", tone: "warn" },
        { id: "m", label: "Which 6.5 measures", sub: "and finds unfixable by tuning", tone: "teal" }
      ],
      edges: [["o", "s"], ["o", "c"], ["s", "w"], ["c", "w"], ["w", "m"]],
      t: "diagram",
      id: "dg-6_4-05-4"
    },
    {
      t: "code",
      lang: "python",
      title: "The hybrid retriever (executed)",
      code: `from langchain_classic.retrievers import (
    EnsembleRetriever,
)  # pip install langchain-classic
from langchain_community.retrievers import BM25Retriever

keyword = BM25Retriever.from_documents(PUBLIC, k=5, preprocess_func=words)
hybrid = EnsembleRetriever(
    retrievers=[store.as_retriever(search_kwargs={"k": 5}), keyword], weights=[0.5, 0.5]
)
for title, r in (
    ("dense", store.as_retriever(search_kwargs={"k": 5})),
    ("keyword", keyword),
    ("hybrid", hybrid),
):
    print(
        f"{title:8} exact {score(lambda q: ids(r.invoke(q)), EXACT)}   ordinary {score(lambda q: ids(r.invoke(q)), NATURAL)}"
    )`,
      out: `dense    exact (0.75, 0.41)   ordinary (1.0, 1.0)
keyword  exact (1.0, 1.0)   ordinary (0.214, 0.161)
hybrid   exact (1.0, 0.875)   ordinary (1.0, 0.69)`,
      caption: "Those weights apply to reciprocal-rank contributions, not to the raw scores. The pairs are recall@5 and MRR."
    },
    {
      t: "p",
      text: "`EnsembleRetriever` applies reciprocal rank fusion (6.5), reading each retriever's **ordering** and never its scores. That sidesteps reasons 1 and 2 entirely: rank 1 means the same thing whatever scale a retriever's scores are on, with no normalisation and no per-query calibration."
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "It does not fix reason 3, and that is the key to 6.5",
      body: [
        {
          t: "p",
          text: "A rank over 41 tied zeros is still a rank. `I forgot my password` hands the fusion a rank-1 document chosen by a sort tie-break, and RRF awards it **exactly the same** `1/(k+1)` as the document dense ranked first correctly."
        },
        {
          t: "p",
          text: "The other cost is that rank fusion discards magnitude: *“scored far above everything else”* and *“barely won”* both become rank 1, which is precisely what a confidence threshold needs (7.1). So fusing by rank trades a calibration problem for a credibility problem."
        }
      ]
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Find out why the scores cannot be added",
      difficulty: "core",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "Write a hybrid retriever in which the keyword side may answer only if it has a rare word to offer. Compare it with the fusion that always uses both, and name the questions that got worse."
        }
      ],
      requirements: [
        "A rule without any score comparison",
        "Both groups of questions",
        "The names of the questions that got worse"
      ],
      hint: "Count in how many documents a word occurs.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a hybrid that asks each retriever whether it has anything to say
from langchain_core.retrievers import BaseRetriever
import re

class Honest(BaseRetriever):
    """Keyword results count only for rare words. Without one, the vector search answers alone."""

    docs: list
    dense: object
    code_like: bool = False
    k: int = 5

    @staticmethod
    def is_code(w, query):
        original = re.search(re.escape(w), query, re.I)[0]
        return bool(
            re.search(r"[-_\\d]|[a-z][A-Z]|[A-Z]{2}", original)
        )  # API-Version, 2.0, WebAuthn, SAML

    def _get_relevant_documents(self, query, *, run_manager):
        have = {d.id: set(words(d.page_content)) for d in self.docs}
        hits = [
            w
            for w in set(words(query))
            if 0 < sum(w in h for h in have.values()) <= 2
            and (not self.code_like or self.is_code(w, query))
        ]
        by_word = sorted(
            (d for d in self.docs if any(w in have[d.id] for w in hits)),
            key=lambda d: -sum(w in have[d.id] for w in hits),
        )
        return list({d.id: d for d in [*by_word, *self.dense.invoke(query)]}.values())[
            : self.k
        ]

d5 = store.as_retriever(search_kwargs={"k": 5})
honest, strict = Honest(docs=PUBLIC, dense=d5), Honest(
    docs=PUBLIC, dense=d5, code_like=True
)
for title, r in (
    ("hybrid, always both", hybrid),
    ("rare words", honest),
    ("rare and code-like", strict),
):
    print(
        f"{title:20} exact {score(lambda q: ids(r.invoke(q)), EXACT)}   ordinary {score(lambda q: ids(r.invoke(q)), NATURAL)}"
    )
worse = [q for q, good in NATURAL if ids(honest.invoke(q))[0] not in good]
print("worse with rare words:", worse[:3], "and", len(worse) - 3, "more")`,
        out: `hybrid, always both  exact (1.0, 0.875)   ordinary (1.0, 0.69)
rare words           exact (1.0, 1.0)   ordinary (1.0, 0.768)
rare and code-like   exact (1.0, 1.0)   ordinary (1.0, 1.0)
worse with rare words: ['how long do you keep my information', 'stop my plan renewing', 'how long before I get signed out'] and 3 more`,
        notes: [
          {
            t: "p",
            text: "The keyword side is asked only if the question contains a word that occurs in one or two documents. That is not enough: “long” and “card” are rare in a small corpus, and unimportant."
          },
          {
            t: "p",
            text: "The second rule also asks how the word looks: a hyphen, a digit, or capital letters inside. People write identifiers like this, and dense search cannot read them."
          },
          {
            t: "p",
            text: "Both rules were written while looking at these questions. Use other questions to confirm them."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the hybrid weights that were tuned on the wrong thing",
      body: [
        {
          t: "p",
          text: "A team tunes hybrid weights by grid search against their evaluation set, finds 0.3 dense / 0.7 sparse optimal, and ships it. Production quality is worse than dense alone was."
        },
        {
          t: "p",
          text: "Their evaluation set was heavy on product names and error codes — the class where sparse retrieval is strong and its scores are large. Real traffic is mostly natural questions, where this lesson's measurements show sparse scores either collapsing to zero or being driven entirely by stopwords, so the 0.7 weight is multiplying noise."
        },
        {
          t: "p",
          text: "The deeper issue is that one weight pair assumes the retrievers' relative usefulness is constant across queries, and it is not. A defensive version of the same idea is to gate on whether the sparse retriever has signal at all — how many documents scored above zero, and whether any surviving term is rare — and fuse only when it does. That is cheap, and it is information the retriever already has and throws away."
        }
      ]
    }
  ],
  takeaways: [
    "**Dense and sparse retrieval fail on different query classes**, so combining them should help.",
    "**`I forgot my password` keeps no query tokens at all** — all 41 documents tie at 0.0000.",
    "**And BM25 still returns a confident-looking top three**, which is a sort artefact, not a ranking.",
    "**`how long do you keep my information` scores 3.8583 on the stopwords `do` and `you` alone.**",
    "**Higher than `Retry-After`'s 2.9871**, which was earned on the one term that mattered.",
    "**So BM25's magnitude is anti-correlated with usefulness here**, not merely uncalibrated.",
    "**Three reasons a weighted sum fails**: different bounds, a query-dependent scale, and the wrong direction.",
    "**Cosine's range was 0.58 and BM25's was 5.15 on the same query** — the weights are overwhelmed by scale.",
    "**Min-max normalisation divides by zero on the degenerate query**, and the usual guard scores 41 tied zeros at 1.0.",
    "**Normalisation destroys the information that said the result was weak.**",
    "**`EnsembleRetriever` fuses by rank, fixing the bounds and the scale problem.**",
    "**It does not fix credibility** — a rank over 41 tied zeros gets the same weight as a correct rank 1.",
    "**Gate on whether the sparse retriever has signal** before fusing: documents above zero, and whether a surviving term is rare."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "BM25 returns a top-3 for a query whose terms appear in no document. What is that list?",
        options: [
          "The three closest fuzzy matches to the terms",
          "An arbitrary order over 41 tied zero scores",
          "The three shortest documents, by length norm",
          "An error the library signals with defaults"
        ],
        answer: 1,
        why: "With no surviving query terms, every document's score is exactly zero, so the returned order comes entirely from how the sort broke ties. Nothing in the output distinguishes this from a genuine result, which matters because a fusion step will treat that tie-break rank 1 as a real preference and weight it accordingly."
      },
      {
        stem: "A natural query scores 3.8583 on stopwords alone while an exact-term query scores 2.9871 on the one decisive term. What does that show?",
        options: [
          "Stopwords should be removed from the index",
          "BM25 magnitude anti-correlates with usefulness",
          "The IDF weights need recomputing",
          "The natural query really is answered better"
        ],
        answer: 1,
        why: "Normalisation, weighting and calibration are all monotone transforms: they can rescale a score but cannot reverse its ordering. If a higher score means a less useful result, every one of those repairs preserves the error. The fix has to come from a different signal — how many documents matched, and whether any surviving term is rare — rather than from the score."
      },
      {
        stem: "Why does per-query min-max normalisation make the degenerate query worse?",
        options: [
          "It is too slow to run on every query",
          "All scores tie, so max − min is zero",
          "It changes the ranking within the retriever",
          "Negative cosine scores break the scaling"
        ],
        answer: 1,
        why: "The normalisation is undefined when the range is zero, so an implementation must choose a fallback. Emitting 1.0 for the top document takes the least informative possible input and assigns it the highest possible confidence, which then enters the fusion at full weight. Even in the non-degenerate case, mapping the best irrelevant document to 1.0 discards the evidence that the result was weak."
      },
      {
        stem: "What does EnsembleRetriever's rank-based fusion fix, and what does it leave?",
        options: [
          "Everything, which is why it is the default",
          "Scale and bounds, but not credibility",
          "Credibility, but it needs calibrated scores",
          "Nothing; weights still multiply raw scores"
        ],
        answer: 1,
        why: "Reading only positions makes scale differences irrelevant, so no normalisation or per-query calibration is needed. But a rank is a rank regardless of what produced it: the document a tie-break happened to put first over 41 zeros receives exactly the same reciprocal-rank contribution as the document dense ranked first correctly. That is the mechanism behind 6.5's result that fusion can be worse than its better input."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Hybrid search",
    questions: [
      {
        level: "core",
        q: "How would you combine a dense and a keyword retriever?",
        strong: "A strong answer rules out score addition with more than one reason.",
        answer: [
          {
            t: "p",
            text: "By rank, not by score. Adding the scores fails for three separate reasons, and weights only address the first one."
          },
          {
            t: "p",
            text: "First, cosine is bounded in minus one to one and BM25 is an unbounded sum over query terms. On one query I measured, the dense range was 0.58 and the BM25 range was 5.15, so a weighted sum is really just BM25 wherever BM25 fires — the weights are being overwhelmed by a scale difference rather than expressing a preference."
          },
          {
            t: "p",
            text: "Second, the BM25 scale moves between queries, from about 2.99 to 5.15 across the queries I looked at, so a weight tuned on one is wrong on the next."
          },
          {
            t: "p",
            text: "Third, and this is the one that convinced me, the magnitude pointed the wrong way. A natural-language query scored 3.86 on nothing but the stopwords 'do' and 'you', higher than an exact-term query that scored 2.99 on the single rare term that actually answered it. If a higher score means a less useful result, then normalisation, weighting and calibration are all monotone transforms that preserve the error. Rank fusion at least removes the first two problems, because rank 1 means the same thing on any scale."
          }
        ]
      },
      {
        level: "advanced",
        q: "When should a hybrid retriever not fuse?",
        strong: "A strong answer gates on whether each retriever has signal.",
        answer: [
          {
            t: "p",
            text: "When one of the retrievers has no signal for that query — and you can detect that cheaply, from information the retriever already computes and discards."
          },
          {
            t: "p",
            text: "The case that made this concrete: a query where not one term survived tokenisation, so all 41 documents scored exactly 0.0000 — and BM25 still returned a top three. That list was the sort's tie-break order over 41 zeros. It contained no information at all, and nothing in the output distinguished it from a real result."
          },
          {
            t: "p",
            text: "Rank fusion then does the worst possible thing with it. A rank over 41 tied zeros is still a rank, so reciprocal rank fusion awards that tie-break document the same one-over-sixty-one as the document dense ranked first correctly. That is how a hybrid ends up worse than dense alone."
          },
          {
            t: "p",
            text: "So the gate I would build is: how many documents scored above zero, and is any surviving query term actually rare. If a sparse retriever matched nothing, or matched only on stopwords, it contributes nothing to the fusion and should be excluded for that query. It is a couple of lines, it needs no new model, and it converts a fixed weight into a per-query decision — which is what the data says the problem actually needs."
          }
        ]
      },
      {
        level: "core",
        q: "How would you tell whether a retriever found anything at all?",
        strong: "A strong answer uses signals the retriever already computes.",
        answer: [
          {
            t: "p",
            text: "For a lexical retriever it is nearly free, and almost nobody looks. Count how many documents scored above zero, and check whether any surviving query term is actually rare."
          },
          {
            t: "p",
            text: "I measured a query where not a single term survived tokenisation — so all 41 documents scored exactly 0.0000, and BM25 still returned a top three. That list was the sort's tie-break order. It contained no information at all and nothing in the output distinguished it from a real result."
          },
          {
            t: "p",
            text: "The companion case is a query that scored 3.86, higher than a query that was answered perfectly at 2.99, where the only surviving terms were 'do' and 'you'. So the score alone is not just uncalibrated, it pointed the wrong way — and that means no normalisation or weighting can fix it, because those are monotone transforms."
          },
          {
            t: "p",
            text: "For a dense retriever there is no zero-match case, since it always returns k. The usable signal there is the separation between the top result and the next few, rather than the absolute score — I had a failed retrieval scoring 0.44 and a correct non-answer scoring 0.13, so absolute values are not comparable across queries."
          },
          {
            t: "p",
            text: "Both of those are cheap, and both convert a fixed fusion weight into a per-query decision, which is what the measurements say the problem actually needs."
          }
        ]
      }
    ]
  }
});
