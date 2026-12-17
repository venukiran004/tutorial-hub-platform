EC.receiveLesson({
  id: "6.5",
  lede: "Reciprocal rank fusion dissolves 6.4's calibration problem by never reading a score: `RRF(d) = Σ wᵣ / (k + rankᵣ(d))`. Five lines, no normalisation, no tuning. It is also where this module's largest finding lives. Fusing dense and BM25 one-to-one on natural queries gives **MRR 0.393 against dense's 0.964** — the hybrid lands near its *worse* input. RRF treats every retriever as equally credible, so the rank-1 document BM25 produced by sorting 41 tied zeros (6.4) receives exactly the same `1/61` as the document dense ranked first correctly. No weight recovers both classes — and the conventional `k=60` turns out to be the **worst** setting here: `k=1` scores 0.717.",
  objectives: [
    "Implement RRF and trace the contributions for one query",
    "Explain why reading no scores removes the calibration problem",
    "Say what the k constant controls and measure its effect",
    "Demonstrate that naive fusion is worse than its best input",
    "Show that weighting trades monotonically rather than fixing it"
  ],
  prerequisites: ["6.4"],
  blocks: [
    { t: "h2", n: "01", id: "formula", text: "The formula", sub: "And what is absent from it" },
    {
      kind: "steps",
      title: "RRF dissolves the calibration problem by never reading a score",
      caption: "`RRF(d) = Σ wᵣ / (k + rankᵣ(d))`. Five lines, no normalisation, no tuning — because a rank is already on a common scale and a score is not. This is also where the module's largest finding lives.",
      items: [
        {
          label: "run each retriever independently",
          desc: "dense and BM25, each producing its own ranked list",
          tone: "accent",
          code: "two lists"
        },
        {
          label: "throw the scores away",
          desc: "keep only the RANK — which is why no normalisation is needed",
          tone: "good",
          code: "the trick"
        },
        {
          label: "sum 1 / (k + rank) across lists",
          desc: "k dampens the top; a document ranked well by both wins",
          tone: "good",
          code: "5 lines"
        },
        {
          label: "and fusion is not free",
          desc: "it cannot promote what neither member retrieved — recall is still the ceiling (5.1)",
          tone: "warn",
          code: "the limit"
        }
      ],
      t: "diagram",
      id: "dg-6_5-01-0"
    },
    {
      t: "math",
      tex: "\\mathrm{RRF}(d) = \\sum_{r \\in \\text{retrievers}} \\frac{w_r}{k + \\mathrm{rank}_r(d)}"
    },
    {
      t: "code",
      lang: "python",
      title: "The whole implementation (recorded earlier)",
      code: `def rrf(ranklists, k=60, weights=None):
    if weights is None:
        weights = [1.0] * len(ranklists)
    sc = {}
    for w, rl in zip(weights, ranklists):
        for pos, did in enumerate(rl):
            sc[did] = sc.get(did, 0.0) + w / (k + pos + 1)
    return sorted(sc, key=lambda d: -sc[d])`,
      out: `  query: 'Idempotency-Key header'
    dense ranks: ['api-idempotency', 'api-auth', 'auth-sso', ...]
    bm25 ranks : ['api-idempotency', 'api-versioning', 'api-auth', ...]

  contributions with k=60:
    api-idempotency      0.032787   (dense 1/61, bm25 1/61)
    api-auth             0.032002   (dense 1/62, bm25 1/63)
    api-versioning       0.031514   (dense 1/65, bm25 1/62)
    auth-sso             0.015873   (dense 1/63, bm25 -)`,
      caption: "No score appears anywhere in this function. Only positions. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "code",
      lang: "python",
      title: "The same function at work (executed)",
      code: `from rank_bm25 import BM25Okapi
from ragkit import EXACT, NATURAL, PUBLIC, ids, make_store, score, words

store, bm = make_store(), BM25Okapi([words(d.page_content) for d in PUBLIC])

def dense(q, k=10):
    return ids(store.similarity_search(q, k=k))

def keyword(q, k=10, honest=False):
    s = bm.get_scores(words(q))
    order = sorted(range(len(s)), key=lambda i: -s[i])[:k]
    return [PUBLIC[i].id for i in order if s[i] > 0 or not honest]

def rrf(lists, k=60, weights=None):
    total = {}
    for w, ranked in zip(weights or [1] * len(lists), lists):
        for place, i in enumerate(ranked, 1):
            total[i] = total.get(i, 0) + w / (k + place)
    return sorted(total, key=lambda i: -total[i])

q = "Idempotency-Key header"
print("dense  ", dense(q, 3))
print("keyword", keyword(q, 3))
print("fused  ", rrf([dense(q), keyword(q)])[:3])`,
      out: `dense   ['api-auth', 'api-pagination', 'api-limits']
keyword ['api-idempotency', 'api-versioning', 'api-limits']
fused   ['api-versioning', 'api-limits', 'api-auth']`,
      caption: "No score appears in `rrf`, only places."
    },
    {
      t: "callout",
      kind: "insight",
      title: "That absence is the whole point",
      body: [
        {
          t: "p",
          text: "6.4's problem was that cosine and BM25 live on different, query-dependent scales. RRF cannot have that problem, because it never reads a magnitude — rank 1 contributes `1/(k+1)` whether the retriever scored it 0.47 or 5.15."
        },
        {
          t: "p",
          text: "Notice also what the contribution table shows: a document found by **both** retrievers at middling ranks (`api-auth`, 0.032002) nearly ties the document both ranked first (0.032787), while a document found by one retriever alone (`auth-sso`, 0.015873) scores about half. Agreement is what RRF rewards, which is its real mechanism."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "k",
      text: "What the k constant does",
      sub: "And the default is wrong here"
    },
    {
      kind: "trace",
      title: "The k constant decides how much rank 1 dominates rank 2",
      caption: "RRF scores a document as `1 / (k + rank)`, so **k sets how steeply the weight falls off.** At k=0 rank 1 is worth **twice** rank 2; at k=60 — the conventional default — the ratio is **1.016**, which is nearly flat. So the convention is a deliberate choice to treat the top ten or twenty positions as roughly equivalent, and **it only makes sense when every retriever's ranks are meaningful** — which 6.3 showed BM25's are not past rank 4 on this corpus.",
      left: "k",
      codeW: 110,
      vars: ["1/(k+1)", "1/(k+2)", "ratio", "meaning"],
      steps: [
        { code: "0", state: ["1.000000", "0.500000", "2.000", "rank 1 dominates"], tone: "accent" },
        { code: "1", state: ["0.500000", "0.333333", "1.500", "rank 1 dominates"], tone: "accent" },
        { code: "10", state: ["0.090909", "0.083333", "1.091", "balanced"], tone: "good" },
        {
          code: "60",
          state: ["0.016393", "0.016129", "1.016", "nearly flat"],
          changed: [2],
          tone: "violet",
          note: "the convention"
        }
      ],
      t: "diagram",
      id: "dg-6_5-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "The ratio between rank 1 and rank 2 (executed)",
      code: `for k in (0, 1, 10, 60, 600):
    print(
        f"k={k:<4} first {1 / (k + 1):.6f}   second {1 / (k + 2):.6f}   ratio {(k + 2) / (k + 1):.3f}"
    )`,
      out: `k=0    first 1.000000   second 0.500000   ratio 2.000
k=1    first 0.500000   second 0.333333   ratio 1.500
k=10   first 0.090909   second 0.083333   ratio 1.091
k=60   first 0.016393   second 0.016129   ratio 1.016
k=600  first 0.001664   second 0.001661   ratio 1.002`,
      caption: "Small k makes one retriever's top pick decisive; large k flattens toward a vote count."
    },
    {
      t: "code",
      lang: "text",
      title: "And measured on this corpus (recorded earlier)",
      code: `k       natural MRR   exact MRR
1       0.717         1.000
10      0.475         1.000
60      0.393         1.000
600     0.393         1.000`,
      caption: "`k=1` nearly doubles natural MRR against the conventional `k=60`, at no cost to the exact class. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "callout",
      kind: "trap",
      title: "The default is a default, not a result",
      body: [
        {
          t: "p",
          text: "`k=60` comes from the original RRF paper and is repeated nearly everywhere, and on this corpus it is the **worst** usable setting — 0.393 against `k=1`'s 0.717, with the exact-term class unchanged at 1.000."
        },
        {
          t: "p",
          text: "The mechanism is that a large `k` flattens the difference between ranks, so a document's score becomes mostly a count of how many retrievers listed it at all. That is exactly the wrong aggregation when one retriever's list is noise. A small `k` lets a decisive rank-1 outweigh an agreement between two middling ranks."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "worse",
      text: "The finding: fusion made it worse",
      sub: "Substantially, on the class that matters most"
    },
    {
      kind: "trace",
      title: "Fusion made it worse, by a lot",
      caption: "The expected result is that combining two retrievers beats either. **Dense alone scores 0.964 MRR on natural-language queries; RRF 1:1 scores 0.393** — worse than less than half of it. The cause is 6.3's finding: **BM25 produces 4 meaningful ranks and 37 ties**, and RRF reads ranks as evidence, so it is being handed 37 arbitrary votes per query and treating them as opinions. **Fusion is only as good as the worst ranking it trusts.**",
      left: "retriever",
      codeW: 160,
      vars: ["natural MRR"],
      steps: [
        { code: "dense only", state: ["0.964"], tone: "good" },
        { code: "bm25 only", state: ["0.286"], tone: "crit" },
        { code: "RRF 1:1", state: ["0.393"], changed: [0], tone: "crit", note: "worse than dense alone" }
      ],
      t: "diagram",
      id: "dg-6_5-03-2"
    },
    {
      t: "code",
      lang: "text",
      title: "Natural queries, MRR (recorded earlier)",
      code: `dense only     0.964
bm25 only      0.286
RRF 1:1        0.393`,
      caption: "The fusion lands near its **worse** input, not between them. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "code",
      lang: "python",
      title: "Fusion against its parts (executed)",
      code: `table = {
    "dense": dense,
    "keyword": keyword,
    "fused": lambda q: rrf([dense(q), keyword(q)]),
    "fused 5:1": lambda q: rrf([dense(q), keyword(q)], weights=[5, 1]),
    "fused, no zeros": lambda q: rrf([dense(q), keyword(q, honest=True)]),
}
print(f"{'':16} ordinary MRR   exact MRR")
for name, f in table.items():
    print(f"{name:16} {score(f, NATURAL)[1]:12.3f}   {score(f, EXACT)[1]:9.3f}")`,
      out: `                 ordinary MRR   exact MRR
dense                   1.000       0.441
keyword                 0.174       1.000
fused                   0.520       0.833
fused 5:1               0.651       0.553
fused, no zeros         0.621       1.000`,
      caption: "The last row drops documents without a matching word before the fusion. That removes one cause and not all of them: “do” and “you” still match."
    },
    {
      t: "callout",
      kind: "warn",
      title: "Equal credibility is the bug",
      body: [
        {
          t: "p",
          text: "6.4 measured `I forgot my password` keeping no query tokens, so all 41 documents tied at 0.0000 and BM25's returned top three was a sort artefact. RRF cannot tell. It awards that tie-break document the same `1/61` as the document dense ranked first correctly."
        },
        {
          t: "p",
          text: "With two retrievers, one credible and one producing noise, that is enough to displace the right answer. Fusion is not averaging two opinions — it is letting a retriever that has no information vote at full weight."
        }
      ]
    },
    { t: "h2", n: "04", id: "weights", text: "And no weight fixes it", sub: "The trade is monotonic" },
    {
      kind: "matrix",
      title: "No weight fixes it, because the two classes want opposite weights",
      caption: "Sweeping the weight does not find a setting that works — **it finds that the two query classes want opposite ends of the range.** Natural-language queries improve monotonically toward dense-only, reaching **0.964 at 1:0**. Exact-term queries are **perfect at 1:1 and degrade to 0.844 at 10:1.** There is no single weight that serves both, which means the choice is **a decision about which query class to favour** rather than a tuning problem with a solution.",
      cols: ["natural MRR", "exact MRR"],
      rows: ["1:1", "2:1", "3:1", "5:1", "10:1", "1:0 dense only"],
      cells: [
        ["0.393", { text: "1.000", tone: "good" }],
        ["0.446", "0.938"],
        ["0.464", "0.938"],
        ["0.496", "0.875"],
        ["0.642", { text: "0.844", tone: "warn" }],
        [{ text: "0.964", tone: "good" }, { text: "0.781", tone: "crit" }]
      ],
      t: "diagram",
      id: "dg-6_5-04-3"
    },
    {
      t: "table",
      head: ["dense:sparse", "natural MRR", "exact MRR"],
      rows: [
        ["1:1", "0.393", "**1.000**"],
        ["2:1", "0.446", "0.938"],
        ["3:1", "0.464", "0.938"],
        ["5:1", "0.496", "0.875"],
        ["10:1", "0.642", "0.844"],
        ["1:0 (dense only)", "**0.964**", "0.781"]
      ]
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "So the answer is not a weight",
      body: [
        {
          t: "p",
          text: "Every row trades one class against the other, monotonically, with no interior optimum. Even at 10:1 — sparse contributing a tenth as much — natural MRR is 0.642 against dense's 0.964, while the exact class has already fallen to 0.844. There is no setting that recovers both."
        },
        {
          t: "p",
          text: "That is structural rather than a tuning failure. A single weight pair asserts that the two retrievers' relative usefulness is constant across queries, and it depends entirely on whether the query contains rare literal terms. So the fix is **routing** by query type, or 6.4's gate — fuse only when both retrievers actually have signal. Both require deciding something about the query first."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Implement RRF, then find where it fails",
      difficulty: "advanced",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "Choose `k`, the weight and the treatment of zeros on one half of the questions, and test the choice on the other half. Repeat it for 20 random splits. Use the weaker group as the score."
        }
      ],
      requirements: [
        "Choice and test on different questions",
        "The weaker of the two groups counts",
        "A comparison with each part alone"
      ],
      hint: "`min` over the two groups is the score.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# choose the fusion on one half of the questions, and test the choice on the other half
import random

pool = [(q, g, "ordinary") for q, g in NATURAL] + [(q, g, "exact") for q, g in EXACT]
options = {
    (k, w, h): (
        lambda q, k=k, w=w, h=h: rrf([dense(q), keyword(q, honest=h)], k, [w, 1])
    )
    for k in (1, 10, 60)
    for w in (1, 3, 10)
    for h in (False, True)
}

def weakest(f, cases):
    return min(
        score(f, [(q, g) for q, g, c in cases if c == group])[1]
        for group in ("ordinary", "exact")
    )  # the weaker group counts

gaps, chosen = [], []
for seed in range(20):
    rng = random.Random(seed)
    cases = pool[:]
    rng.shuffle(cases)
    a = [c for g in ("ordinary", "exact") for c in [x for x in cases if x[2] == g][::2]]
    b = [c for c in cases if c not in a]
    best = max(options, key=lambda o: weakest(options[o], a))
    chosen.append(best)
    gaps.append(weakest(options[best], a) - weakest(options[best], b))
print(
    "most frequent choice (k, weight, no zeros):",
    max(set(chosen), key=chosen.count),
    "| different choices in 20 splits:",
    len(set(chosen)),
)
print(
    f"score on the half that chose it minus score on the other half: {sum(gaps) / len(gaps):+.3f} on average"
)
best = max(set(chosen), key=chosen.count)
print(
    "against the parts:",
    {
        n: round(weakest(f, pool), 2)
        for n, f in (("dense", dense), ("keyword", keyword), ("chosen", options[best]))
    },
)`,
        out: `most frequent choice (k, weight, no zeros): (10, 3, True) | different choices in 20 splits: 5
score on the half that chose it minus score on the other half: +0.092 on average
against the parts: {'dense': 0.44, 'keyword': 0.17, 'chosen': 0.84}`,
        notes: [
          { t: "p", text: "The weaker group decides. An average would let a good group hide a bad one." },
          {
            t: "p",
            text: "The choice is tested on questions that it has not seen. The difference between the halves is what tuning on your own test set hides from you."
          },
          {
            t: "p",
            text: "Compare with both parts. A fusion that is below the better part on every group is not worth its cost."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the hybrid search that was never measured against its baseline",
      body: [
        {
          t: "p",
          text: "A team adds hybrid retrieval because it is the recognised best practice, measures the hybrid system at MRR 0.39, and treats that as the baseline to improve from. Nobody measures dense alone on the same set."
        },
        {
          t: "p",
          text: "Dense alone was 0.96. The hybrid was a large regression that looked like a starting point, and months of tuning went into recovering ground lost by adding a component."
        },
        {
          t: "p",
          text: "The protection is cheap and rarely done: every time you add a retrieval component, measure the system with and without it, per query class. A pooled number would not have caught this, because fusion genuinely fixed the exact-term class — to a perfect 1.000 — while wrecking the natural one, so an aggregate shows a modest change and hides both effects."
        }
      ]
    }
  ],
  takeaways: [
    "**RRF(d) = Σ wᵣ / (k + rankᵣ(d))** — a dictionary and a sort.",
    "**No score appears in it**, which removes 6.4's calibration problem entirely.",
    "**What RRF rewards is agreement**: a document both retrievers ranked middling nearly ties one both ranked first.",
    "**k damps the gap between adjacent ranks**; at k=600 RRF degenerates into counting retrievers.",
    "**The conventional k=60 is the worst usable setting here** — 0.393 against k=1's 0.717.",
    "**Because a large k is the wrong aggregation when one retriever's list is noise.**",
    "**RRF 1:1 scores 0.393 on natural queries against dense's 0.964** — worse than its better input.",
    "**It lands near its worse input**, because every retriever is treated as equally credible.",
    "**BM25's tie-break rank 1 over 41 tied zeros gets the same 1/61 as dense's correct rank 1.**",
    "**Fusion is not averaging two opinions** — it lets a retriever with no information vote at full weight.",
    "**The weight sweep is monotonic**: 1:1 → 0.393/1.000, 10:1 → 0.642/0.844, dense → 0.964/0.781.",
    "**No weight recovers both query classes**, so the answer is routing or gating, not a weight.",
    "**Measure every new retrieval component against the system without it, per query class.**"
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Why does RRF not suffer from the calibration problem that weighted score fusion does?",
        options: [
          "It normalises each retriever's scores first",
          "It reads only positions, never scores",
          "It uses a geometric rather than arithmetic mean",
          "The k constant absorbs scale differences"
        ],
        answer: 1,
        why: "The formula sums w/(k + rank) over retrievers, and rank is an integer position. Whether a retriever scored its top document 0.47 or 5.15 is never consulted, so no scale mismatch can arise and no per-query normalisation is needed. What RRF rewards instead is agreement between retrievers, which is a different and usually sensible aggregation."
      },
      {
        stem: "On this corpus k=1 gave natural MRR 0.717 and k=60 gave 0.393. Why?",
        options: [
          "k=1 happens to overfit this query set",
          "Large k turns ranks into a vote count",
          "k=60 needs more candidates than fetched",
          "Small k values increase recall overall"
        ],
        answer: 1,
        why: "At k=60 the gap between rank 1 and rank 2 is a factor of 1.016, so a document's score is essentially how many retrievers listed it at all. When one retriever is producing a tie-break ordering over documents that all scored zero, counting its votes equally is actively harmful. A small k lets a decisive rank 1 outweigh agreement between two middling ranks."
      },
      {
        stem: "RRF 1:1 scored 0.393 on natural queries where dense alone scored 0.964. What is the mechanism?",
        options: [
          "The k constant was set too low for this corpus",
          "Equal credibility lets BM25's tie-break count fully",
          "The candidate depth was too shallow for fusion",
          "BM25 returned documents dense never indexed"
        ],
        answer: 1,
        why: "On one natural query not a single term survived tokenisation, so all 41 documents scored exactly zero and BM25's top-3 was purely a sort artefact. RRF awards that document the same 1/(k+1) as the one dense correctly ranked first, and with two retrievers that is enough to displace the right answer. Fusion lets an uninformed retriever vote at full strength."
      },
      {
        stem: "The weight sweep gives 0.393/1.000 at 1:1 and 0.642/0.844 at 10:1. What does that pattern mean?",
        options: [
          "The optimum lies between 10:1 and 20:1",
          "The trade is monotonic; route or gate instead",
          "The sweep needs finer steps to find the peak",
          "Exact-term queries should leave the eval set"
        ],
        answer: 1,
        why: "Each step toward dense improves natural queries and degrades exact-term ones, with no interior maximum anywhere in the sweep. That is structural: a fixed weight asserts the retrievers' relative usefulness is constant across queries, when it depends on whether the query contains rare literal terms. So the decision has to be made per query."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Rank fusion",
    questions: [
      {
        level: "core",
        q: "Explain reciprocal rank fusion and why it is popular.",
        strong: "A strong answer gives the formula, the problem it dissolves, and what it rewards.",
        answer: [
          {
            t: "p",
            text: "For each document you sum, over retrievers, a weight divided by k plus that retriever's rank for the document, then sort by the total. About five lines."
          },
          {
            t: "p",
            text: "It is popular because of what is missing: no score appears anywhere. Weighting raw scores fails because cosine is bounded and BM25 is not, and because BM25's scale varies per query. RRF cannot have that problem, since rank 1 contributes the same amount whatever the retriever scored it."
          },
          {
            t: "p",
            text: "What it actually rewards is agreement. In a trace I looked at, a document both retrievers ranked middling scored almost exactly as high as the document both ranked first, while a document only one retriever found scored about half. So it is closer to a consensus vote than to a ranking average, which is usually the behaviour you want."
          },
          {
            t: "p",
            text: "The k constant controls how much a top rank dominates. At k=0, rank 1 is worth twice rank 2 and one retriever can decide alone; at k=600 all ranks are nearly equal and it degenerates into counting how many retrievers listed the document. I would not take the conventional 60 on faith — on a corpus I measured, k=1 gave natural-query MRR of 0.717 against 0.393 at k=60, with no cost to the other query class."
          }
        ]
      },
      {
        level: "advanced",
        q: "Have you seen rank fusion make a system worse?",
        strong: "A strong answer has the measurement and the structural explanation.",
        answer: [
          {
            t: "p",
            text: "Yes, and substantially. Fusing dense and BM25 one-to-one on natural-language queries gave MRR 0.393 where dense alone gave 0.964. The hybrid landed near its worse input rather than between the two."
          },
          {
            t: "p",
            text: "The mechanism is that RRF treats every retriever as equally credible, and on one of those queries BM25 had literally nothing. Not one query term survived tokenisation, so all 41 documents scored exactly zero and the top three it returned was the sort's tie-break order. RRF gave that document the same one-over-sixty-one as the document dense had correctly ranked first. Fusion is not averaging two opinions, it is letting an uninformed retriever vote at full weight."
          },
          {
            t: "p",
            text: "And weighting does not rescue it. Sweeping from one-to-one to ten-to-one, natural MRR climbed from 0.393 to 0.642 while exact-term MRR fell from 1.000 to 0.844, and dense alone was still 0.964. Monotonic, no interior optimum — because a fixed weight asserts the retrievers' relative usefulness is constant across queries, and it is not."
          },
          {
            t: "p",
            text: "So I treat hybrid search as a routing problem disguised as a weighting problem. The cheap version is a gate: check whether the sparse retriever matched anything at all and whether a surviving term is actually rare, and skip the fusion when it did not. And generally, measure every retrieval component against the system without it, per query class — a pooled number hides this, because the two effects partly cancel."
          }
        ]
      },
      {
        level: "core",
        q: "Would you use the default k=60 in reciprocal rank fusion?",
        strong: "A strong answer treats the default as untested.",
        answer: [
          {
            t: "p",
            text: "Not without measuring it. On the corpus I worked with, 60 was the worst usable setting — natural-query MRR of 0.393, against 0.717 at k=1, with the exact-term class unchanged at a perfect 1.000 either way. Nearly double the score, for a one-character change."
          },
          {
            t: "p",
            text: "The mechanism is straightforward once you look at the arithmetic. k damps the gap between adjacent ranks: at k=60 the ratio between rank 1 and rank 2 is 1.016, so a document's fused score is essentially a count of how many retrievers listed it anywhere. At k=1 that ratio is 1.5 and a decisive rank 1 actually wins."
          },
          {
            t: "p",
            text: "Which aggregation you want depends on whether your retrievers are independently credible. If they are, counting votes is reasonable. If one of them is producing noise for a query class — and mine was, returning a tie-break ordering over documents that all scored zero — then weighting its vote equally is the thing causing the damage, and a large k maximises that effect."
          },
          {
            t: "p",
            text: "So I treat k=60 as a value from a paper on a different corpus with different retrievers, not as a tuned result. It is one line to sweep, and it was the cheapest improvement available to me in that module."
          }
        ]
      }
    ]
  }
});
