EC.receiveLesson({
  id: "6.9",
  lede: "Four metrics computed by hand on one result set, and then the question that matters more than any of their values: **can this metric move, and does what it measures matter to the user?** On this label set P@5 is **at its arithmetic ceiling** — the maximum achievable is 0.214 and the measured value is 0.214, which is 100.0% of what is possible. Reported as “0.214, needs work” it generates work that cannot succeed. And MRR is **identical** for two rankings that differ in whether a second relevant document was found at all, because MRR stops looking after the first hit.",
  objectives: [
    "Compute Recall@k, Precision@k, MRR and NDCG@k from their definitions",
    "Say what each metric is blind to",
    "Compute a metric's achievable ceiling against your labels",
    "Map a measured symptom to the fix it implies",
    "Explain why no retriever in this module dominates"
  ],
  prerequisites: ["6.8", "5.8"],
  blocks: [
    { t: "h2", n: "01", id: "scratch", text: "The four metrics, by hand", sub: "On one result set" },
    {
      kind: "trace",
      title: "One query, four metrics, computed by hand",
      caption: "Two relevant documents, both retrieved, both at the top: the hit pattern is `[1, 1, 0, 0, 0]`. **Recall@5 is 1.000 because both were found. P@5 is 0.400 because three of five slots are not relevant — and cannot be, since only two relevant documents exist.** MRR is 1.000 from the first hit, and NDCG weights by position, so a perfect ordering of an imperfect slate still scores below 1. **Three of the four numbers are about the slate size rather than the retriever.**",
      left: "metric",
      codeW: 150,
      vars: ["value", "what it reflects"],
      steps: [
        { code: "hit pattern", state: ["[1, 1, 0, 0, 0]", "2 relevant exist"], tone: "accent" },
        { code: "Recall@5", state: ["1.000", "both found"], tone: "good" },
        { code: "P@5", state: ["0.400", "the slate size, not the retriever"], changed: [1], tone: "crit" },
        { code: "MRR", state: ["1.000", "the first hit's rank"], tone: "good" }
      ],
      t: "diagram",
      id: "dg-6_9-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "One query, worked through (executed)",
      code: `import math

def metrics(found, good, k=5):
    hit = [int(i in good) for i in found[:k]]
    dcg = sum(h / math.log2(i + 2) for i, h in enumerate(hit))
    best = sum(1 / math.log2(i + 2) for i in range(min(k, len(good))))
    return {
        "recall": sum(hit) / len(good),
        "precision": sum(hit) / k,
        "rr": next((1 / (i + 1) for i, h in enumerate(hit) if h), 0),
        "ndcg": dcg / best,
    }

found = ["data-retention", "data-deletion", "auth-session", "ops-backup", "data-audit"]
good = {"data-deletion", "data-retention"}
print("hits:", [int(i in good) for i in found])
print({k: round(v, 3) for k, v in metrics(found, good).items()})`,
      out: `hits: [1, 1, 0, 0, 0]
{'recall': 1.0, 'precision': 0.4, 'rr': 1.0, 'ndcg': 1.0}`,
      caption: "NDCG is 1.000 because both relevant documents are already in the best possible positions."
    },
    {
      t: "math",
      tex: "\\mathrm{DCG}@k = \\sum_{i=1}^{k} \\frac{h_i}{\\log_2(i+2)} \\qquad \\mathrm{NDCG}@k = \\frac{\\mathrm{DCG}@k}{\\mathrm{IDCG}@k}"
    },
    {
      t: "h2",
      n: "02",
      id: "blind",
      text: "What each metric is blind to",
      sub: "Which decides when to use it"
    },
    {
      kind: "matrix",
      title: "Can this metric move, and does it matter to the user?",
      caption: "The question that matters more than any of the values. On this label set **P@5 is at its arithmetic ceiling** — with one relevant document per query the maximum is 0.200, so a “poor” score is a property of the labels, not the system.",
      cols: ["measured", "can it move?", "matters to the user?"],
      rows: ["Recall@5", "MRR", "NDCG@5", "P@5"],
      cells: [
        [
          { text: "1.000", tone: "good" },
          { text: "at ceiling", tone: "warn" },
          { text: "yes — the gate", tone: "good" }
        ],
        [
          { text: "0.964", tone: "good" },
          { text: "yes", tone: "good" },
          { text: "yes — position", tone: "good" }
        ],
        [{ text: "0.974", tone: "good" }, { text: "yes", tone: "good" }, { text: "partly", tone: "warn" }],
        [
          { text: "0.214", tone: "crit" },
          { text: "NO — max is 0.200", tone: "crit" },
          { text: "not here", tone: "crit" }
        ]
      ],
      t: "diagram",
      id: "dg-6_9-02-0"
    },
    {
      t: "table",
      head: ["Metric", "Answers", "Blind to"],
      rows: [
        ["Recall@k", "did we fetch it at all", "where it ranked"],
        ["Precision@k", "how much of k was useful", "**ceilinged by |relevant|**"],
        ["MRR", "how high was the **first** hit", "every hit after the first"],
        ["NDCG@k", "how good is the whole order", "needs graded labels to shine"]
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "Two rankings, two relevant documents (executed)",
      code: `for title, ranked in (
    ("first and fifth", ["A", "x", "y", "z", "B"]),
    ("first only", ["A", "x", "y", "z", "w"]),
):
    print(
        f"{title:16}", {k: round(v, 3) for k, v in metrics(ranked, {"A", "B"}).items()}
    )`,
      out: `first and fifth  {'recall': 1.0, 'precision': 0.4, 'rr': 1.0, 'ndcg': 0.85}
first only       {'recall': 0.5, 'precision': 0.2, 'rr': 1.0, 'ndcg': 0.613}`,
      caption: "**MRR is identical** for both. Only recall and NDCG saw the difference."
    },
    {
      t: "callout",
      kind: "trap",
      title: "MRR stops looking after the first hit",
      body: [
        {
          t: "p",
          text: "One ranking found both relevant documents; the other found one and missed the second entirely. MRR scores them the same, because the first relevant document is at rank 1 in both cases and MRR is defined as the reciprocal of that one position."
        },
        {
          t: "p",
          text: "That makes MRR a good fit for *“is there one right answer and did we surface it”* and a poor fit for anything where completeness matters — a question whose answer spans several documents, or a search results page. Choosing MRR there means choosing not to measure the thing you care about."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "ceiling",
      text: "The ceiling, quantified",
      sub: "Before reporting any metric as a weakness"
    },
    {
      kind: "trace",
      title: "The maximum achievable mean P@5 on this set is 0.214",
      caption: "**13 of 14 queries have exactly one relevant document**, so for those the best possible P@5 is **1/5 = 0.200** — and the mean ceiling across the set is **0.214.** Any P@5 you measure here is being compared against that, not against 1.0. **The remedy is to change the measurement rather than chase the number**: evaluate at `k=1`, where the ceiling is 1.0, or build a label set with graded relevance so several documents can be partially correct. **Both are label-side changes, which is the tell that the problem was never in the retriever.**",
      left: "quantity",
      codeW: 200,
      vars: ["value"],
      steps: [
        { code: "relevant per query", state: ["{1: 13, 2: 1}"], tone: "accent" },
        { code: "max P@5 with 1 relevant", state: ["0.200"], tone: "crit" },
        { code: "max achievable mean P@5", state: ["0.214"], changed: [0], tone: "crit", note: "not 1.0" },
        { code: "the fix", state: ["change k, or the labels"], tone: "good", note: "both label-side" }
      ],
      t: "diagram",
      id: "dg-6_9-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "Computing what is achievable (executed)",
      code: `from ragkit import EXACT, NATURAL, ids, make_store

labels = [len(g) for _, g in NATURAL]
store = make_store()
ceiling = sum(min(n, 5) / 5 for n in labels) / len(labels)
measured = sum(
    metrics(ids(store.similarity_search(q, k=5)), g)["precision"] for q, g in NATURAL
) / len(NATURAL)
print(
    "right documents per question:", {n: labels.count(n) for n in sorted(set(labels))}
)
print(f"highest possible precision@5: {ceiling:.3f}   measured: {measured:.3f}")`,
      out: `right documents per question: {1: 13, 2: 1}
highest possible precision@5: 0.214   measured: 0.214`,
      caption: "The measured value **is** the ceiling."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Always compute the ceiling first",
      body: [
        {
          t: "p",
          text: "P@5 of 0.214 reads like a failure and is a perfect score. With one relevant document and `k=5`, four of the five slots are *necessarily* non-relevant, so 0.2 is the arithmetic maximum for those queries."
        },
        {
          t: "p",
          text: "Reporting it as a weak spot generates work that cannot succeed, and someone will be assigned that work. The ceiling is three lines to compute from the labels you already have, and it should be computed before any metric is described as low. A metric's range is a property of the labelled data, not only of the system."
        }
      ]
    },
    {
      t: "p",
      text: "The remedy, if precision genuinely matters, is to change the measurement rather than chase the number: evaluate at `k=1`, where the ceiling is 1.0, or build a label set with graded relevance so several documents per query can be partially correct. Both are label-side changes, which is the tell that the problem was never in the retriever."
    },
    { t: "h2", n: "04", id: "guide", text: "Symptom to fix", sub: "What each measurement implies" },
    {
      kind: "layers",
      title: "Symptom to fix, and the row where every number looks healthy",
      caption: "**The third row is the one easiest to miss, because every number looks healthy.** 6.6's near-duplicate case is exactly that: perfect MRR with a context window full of four cancellation procedures for four different situations. **Ranking metrics score the ranking, not the context.** And the fourth row is this lesson's own warning — a low P@k with few relevant documents is probably at ceiling, so **check before acting.**",
      items: [
        { label: "R@k low", sub: "retrieval is missing it - wider k, hybrid, query rewrite" },
        { label: "R@k high, MRR low", sub: "fetched and misranked - reranking (6.7)" },
        {
          label: "MRR high, answers poor",
          sub: "context quality, not ranking - every number looks fine",
          tone: "crit"
        },
        { label: "P@k low, few relevant", sub: "probably at ceiling - check before acting", tone: "warn" },
        { label: "Good on your set, bad live", sub: "unrepresentative queries - stratify by style (5.8)" }
      ],
      t: "diagram",
      id: "dg-6_9-04-3"
    },
    {
      t: "table",
      head: ["Symptom", "Likely fix"],
      rows: [
        ["R@k low", "retrieval is missing it — wider `k`, hybrid (6.4), query rewrite (7.2)"],
        ["R@k high, MRR low", "fetched and misranked — reranking (6.7)"],
        ["MRR high, answers still poor", "context quality, not ranking — diversity (6.6), budgeting (7.3)"],
        ["P@k low with few relevant docs", "probably at ceiling — **check before acting**"],
        ["good on your set, bad in the wild", "unrepresentative queries — stratify by style (5.8)"]
      ]
    },
    {
      t: "p",
      text: "The third row is the one that is easiest to miss, because every number looks healthy. 6.6's near-duplicate case is exactly that: perfect MRR with a context window full of four cancellation procedures for four different situations. Ranking metrics score the ranking, not the context."
    },
    {
      t: "h2",
      n: "05",
      id: "nodominance",
      text: "No retriever dominates",
      sub: "The module's result in one table"
    },
    {
      kind: "matrix",
      title: "No retriever dominates, which is the module's conclusion",
      caption: "Read across: **dense wins every natural-language column and loses both exact-term columns; BM25 does the exact reverse, at 1.000 on both exact-term metrics and 0.286 MRR on natural language.** And RRF, which exists to resolve this, lands at **0.393 natural MRR — worse than dense alone.** So the module's conclusion is not a recommendation: **there is no configuration that is best, and the choice is a statement about which query class your users actually send.**",
      cols: ["nat R@5", "nat MRR", "exact R@5", "exact MRR"],
      rows: ["dense", "bm25", "RRF 1:1"],
      cells: [
        [
          { text: "1.000", tone: "good" },
          { text: "0.964", tone: "good" },
          "0.875",
          { text: "0.781", tone: "crit" }
        ],
        [
          { text: "0.357", tone: "crit" },
          { text: "0.286", tone: "crit" },
          { text: "1.000", tone: "good" },
          { text: "1.000", tone: "good" }
        ],
        [
          "0.429",
          { text: "0.393", tone: "crit" },
          { text: "1.000", tone: "good" },
          { text: "1.000", tone: "good" }
        ]
      ],
      t: "diagram",
      id: "dg-6_9-05-4"
    },
    {
      t: "table",
      head: ["retriever", "nat R@5", "nat MRR", "nat NDCG", "exact R@5", "exact MRR"],
      rows: [
        ["dense", "**1.000**", "**0.964**", "**0.974**", "0.875", "0.781"],
        ["bm25", "0.357", "0.286", "0.304", "**1.000**", "**1.000**"],
        ["RRF 1:1", "0.429", "0.393", "0.402", "**1.000**", "**1.000**"]
      ]
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "There is no best retriever, only a best retriever per query class",
      body: [
        {
          t: "p",
          text: "No row dominates. Dense wins every natural-query column and loses both exact-term columns; BM25 is the exact mirror; and the fusion inherits BM25's exact-term perfection while sitting far below dense on natural queries."
        },
        {
          t: "p",
          text: "That is why 7.2 routes rather than tuning a weight, and it is the result the whole module was assembling. A single configuration cannot be optimal when the query population is a mixture, and the only remaining lever is to decide which retriever a query goes to."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "And the four names these have in a RAG-evaluation library",
      code: `# pip install ragas                       the names and the import path change between
# versions: check the one you install
from ragas import evaluate
from ragas.metrics import (
    answer_relevancy,
    context_precision,
    context_recall,
    faithfulness,
)

evaluate(
    dataset, metrics=[context_recall, context_precision, faithfulness, answer_relevancy]
)`,
      caption: "The first two are this lesson’s metrics renamed; the last two score the **answer**, with a model as the judge. Not executed here."
    },
    {
      t: "p",
      text: "The split in that list is the useful part. `context_recall` and `context_precision` measure retrieval and are computable from a labelled set, which is what this lesson did by hand. `faithfulness` and `answer_relevancy` measure generation and are computed **by a model**, which inherits 7.4’s finding directly — a model scored a claim its own document contradicted at +5.293. So the two retrieval numbers are arithmetic you can check, and the two answer numbers are a judgement with a known failure mode."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Compute the metrics, then compute their ceilings",
      difficulty: "advanced",
      minutes: 34,
      body: [
        {
          t: "p",
          text: "Compare two retrievers with a paired bootstrap: the mean difference in MRR with a 95% interval, for all questions and for each group. Then compute the ceiling of every metric with a perfect ranking."
        }
      ],
      requirements: [
        "Paired differences",
        "An interval and a verdict",
        "Each group on its own",
        "Ceilings from a perfect ranking"
      ],
      hint: "Draw questions with replacement, and average the differences.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# is the difference real? a paired bootstrap over the questions, and the ceiling of
# every metric
import random
from ragkit import BY_ID, PairScore

pair = PairScore()
CASES = NATURAL + EXACT

def dense(q):
    return ids(store.similarity_search(q, k=5))

def two(q):
    f = ids(store.similarity_search(q, k=20))
    return [
        i
        for _, i in sorted(
            zip(pair.score([(q, BY_ID[i].page_content) for i in f]), f),
            key=lambda x: -x[0],
        )
    ][:5]

def rows(f, cases):
    return [metrics(f(q), g) for q, g in cases]

def interval(a, b, key, rounds=2000, rng=random.Random(0)):
    d = [y[key] - x[key] for x, y in zip(a, b)]
    means = sorted(sum(rng.choice(d) for _ in d) / len(d) for _ in range(rounds))
    return sum(d) / len(d), means[int(0.025 * rounds)], means[int(0.975 * rounds)]

for title, cases in (
    ("all questions", CASES),
    ("ordinary", NATURAL),
    ("exact terms", EXACT),
):
    m, lo, hi = interval(rows(dense, cases), rows(two, cases), "rr")
    print(
        f"{title:14} MRR {m:+.3f}   95% between {lo:+.3f} and {hi:+.3f}   {'clear' if lo * hi > 0 else 'not clear'}"
    )
print(
    "ceilings:",
    {
        k: round(
            sum(metrics(sorted(g) + ["x"] * 5, g)[k] for _, g in CASES) / len(CASES), 3
        )
        for k in ("recall", "precision", "rr", "ndcg")
    },
)`,
        out: `all questions  MRR +0.146   95% between -0.032 and +0.326   not clear
ordinary       MRR -0.107   95% between -0.214 and +0.000   not clear
exact terms    MRR +0.590   95% between +0.312 and +0.825   clear
ceilings: {'recall': 1.0, 'precision': 0.209, 'rr': 1.0, 'ndcg': 1.0}`,
        notes: [
          {
            t: "p",
            text: "The questions are drawn again with both results together. That is what “paired” means, and it makes the interval narrower."
          },
          {
            t: "p",
            text: "The average over all questions hides that one group gains and the other one loses."
          },
          {
            t: "p",
            text: "A perfect ranking gives the ceiling of each metric. Only precision is far below 1."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the quarter spent optimising a constant",
      body: [
        {
          t: "p",
          text: "A dashboard shows Recall@5 at 0.98, MRR at 0.95 and Precision@5 at 0.21. Precision is the obvious outlier, so it becomes the quarter's objective. Three engineers try reranking, filtering, threshold tuning and a larger embedding model. The number does not move."
        },
        {
          t: "p",
          text: "It could not. Almost every query in the evaluation set has exactly one relevant document, so with `k=5` the arithmetic maximum for P@5 is 0.2 and the system was already at it. The number was not an outlier, it was a different scale being read on the same axis."
        },
        {
          t: "p",
          text: "One line of analysis would have prevented it: compute each metric's achievable maximum from the label counts and display it beside the measured value. A dashboard showing “0.214 of 0.214 achievable” makes the situation obvious, and a dashboard showing a bare 0.21 next to two numbers near 1.0 actively invites the mistake."
        }
      ]
    }
  ],
  takeaways: [
    "**Recall@k, Precision@k, MRR and NDCG@k are all a few lines from their definitions.**",
    "**NDCG compares DCG against the best possible ordering**, so it is 1.000 when the ranking is already optimal.",
    "**MRR stops looking after the first hit** — identical for two rankings differing in whether a second relevant doc was found.",
    "**So MRR fits ‘one right answer’ and is wrong wherever completeness matters.**",
    "**P@5 of 0.214 was 100.0% of the achievable ceiling**, which is also 0.214.",
    "**With one relevant document and k=5, four slots are necessarily non-relevant** — 0.2 is the arithmetic maximum.",
    "**Compute the ceiling before describing any metric as low** — three lines from the labels you already have.",
    "**A metric's range is a property of the labelled data, not only of the system.**",
    "**The remedy for a ceilinged metric is label-side**: evaluate at k=1, or use graded relevance.",
    "**Symptom to fix**: low recall → retrieval; high recall and low MRR → reranking; high MRR and poor answers → context.",
    "**Ranking metrics score the ranking, not the context** — perfect MRR is compatible with four near-duplicate distractors.",
    "**No retriever dominates**: dense wins every natural column, BM25 is its exact mirror.",
    "**Which is why the answer is routing per query class, not a single configuration.**",
    "**Display each metric's achievable maximum beside its measured value.**"
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Two rankings both place a relevant document first; one also finds a second relevant document at rank 5, the other misses it. Which metrics distinguish them?",
        options: [
          "All four metrics distinguish the two",
          "Recall and NDCG; MRR stops at the first hit",
          "MRR and Precision, and only those two",
          "None, as both rank a relevant one first"
        ],
        answer: 1,
        why: "MRR is the reciprocal of the first relevant document's position, which is 1 in both cases, so it reports 1.00 for each. Recall drops from 1.00 to 0.50 and NDCG from 0.850 to 0.613. That makes MRR unsuitable whenever completeness matters — a multi-document answer, or a results page — because choosing it there means choosing not to measure what you care about."
      },
      {
        stem: "A system measures P@5 = 0.214 where the achievable maximum is also 0.214. What should be done?",
        options: [
          "Prioritise precision work, as it is lowest",
          "Nothing on the retriever: it is at ceiling",
          "Lower k until precision improves",
          "Add a reranking stage to fix ordering"
        ],
        answer: 1,
        why: "With one relevant document per query and k=5, four slots are necessarily non-relevant, so 0.2 is the arithmetic maximum and the system has reached 100% of it. No retrieval change can move the number. If precision genuinely matters, evaluate at k=1 where the ceiling is 1.0, or build graded relevance labels — both label-side changes, which shows the problem was never the retriever."
      },
      {
        stem: "Recall and MRR are both high but answers are poor. What does that point at?",
        options: [
          "The relevance labels are wrong",
          "Context quality, not ranking",
          "The embedding model needs upgrading",
          "The evaluation set is too small"
        ],
        answer: 1,
        why: "High recall means the relevant document was fetched and high MRR means it ranked first, so retrieval has done its job by every available measure. What those metrics cannot see is what else is in the window — four near-duplicate procedures answering different questions, as measured in 6.6, or a context so long the answer sits where the model reads least carefully. Ranking metrics score the ranking."
      },
      {
        stem: "Why does no retriever dominate the final comparison table?",
        options: [
          "The set is too small to separate them",
          "Dense and BM25 each win what the other loses",
          "The metrics are inconsistent with each other",
          "Fusion dominates both, which the table hides"
        ],
        answer: 1,
        why: "Dense scores 1.000 recall and 0.964 MRR on natural queries against BM25's 0.357 and 0.286, and the ordering reverses completely on rare exact terms where BM25 is perfect. A single configuration cannot be optimal when the query population is a mixture, so the remaining lever is deciding which retriever a given query goes to — which is routing, not weighting."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Retrieval evaluation",
    questions: [
      {
        level: "core",
        q: "Which retrieval metric would you choose?",
        strong: "A strong answer chooses from what the metric is blind to.",
        answer: [
          {
            t: "p",
            text: "It depends on the shape of the answer, and I would pick from what each metric cannot see rather than from what it measures."
          },
          {
            t: "p",
            text: "Recall tells you whether the document was fetched and nothing about where it ranked — which is the right first metric, because a recall failure is the one nothing downstream can fix. MRR tells you how high the first hit was and is blind to every hit after it. I measured two rankings where one found both relevant documents and the other missed the second entirely, and MRR reported exactly the same number for both."
          },
          {
            t: "p",
            text: "So MRR suits questions with one right answer, and is the wrong choice for anything where completeness matters — a question whose answer spans several documents, or a search results page."
          },
          {
            t: "p",
            text: "NDCG is the one I would reach for when the whole ordering matters, and it only really earns its complexity with graded relevance labels rather than binary ones. Precision I would be most careful with, because its ceiling depends on how many relevant documents each query has."
          }
        ]
      },
      {
        level: "advanced",
        q: "A dashboard shows Recall 0.98, MRR 0.95 and Precision@5 0.21. Where would you invest?",
        strong: "A strong answer computes the ceiling before treating precision as the problem.",
        answer: [
          {
            t: "p",
            text: "I would not treat precision as the problem until I had computed its ceiling, because that pattern is the classic signature of a metric that cannot move."
          },
          {
            t: "p",
            text: "If most queries have exactly one relevant document, then at k=5 four of the five slots are necessarily non-relevant and the arithmetic maximum for P@5 is 0.2. I measured precisely this: a maximum achievable mean of 0.214 and a measured value of 0.214, which is 100% of what was possible. It reads like the outlier on the dashboard and it is a perfect score."
          },
          {
            t: "p",
            text: "I have seen that mistake cost a quarter — reranking, filtering, threshold tuning, a bigger embedding model, and the number does not budge, because it cannot."
          },
          {
            t: "p",
            text: "So the first action is to display each metric's achievable maximum beside its measured value. '0.214 of 0.214 achievable' makes the situation obvious, where a bare 0.21 next to two numbers near 1.0 actively invites the error."
          },
          {
            t: "p",
            text: "With that resolved, high recall and high MRR mean retrieval is doing its job, so I would look at what the ranking metrics cannot see — the context. Near-duplicate results filling the window, or ordering effects in a long context. Those need answer-quality labels rather than ranking labels, which is a different evaluation to build."
          }
        ]
      },
      {
        level: "core",
        q: "How would you build an evaluation set for retrieval, and what would you report?",
        strong: "A strong answer stratifies, and reports ceilings alongside values.",
        answer: [
          {
            t: "p",
            text: "Stratified by query style, with each stratum reported separately, and every metric shown next to its achievable maximum."
          },
          {
            t: "p",
            text: "The strata matter because a single configuration is rarely optimal across query types. On my corpus dense retrieval scored 0.964 MRR on natural questions and 0.781 on rare exact terms, and BM25 was the exact mirror — 0.286 and 1.000. A pooled number would have hidden both, and worse, it would have hidden the fact that adding hybrid fusion improved one class to perfection while cutting the other by more than half."
          },
          {
            t: "p",
            text: "The queries themselves I would not write from the documentation, because then they share the documentation's vocabulary, which is the easy case. I want natural phrasings, exact terms a user already knows, vocabulary-mismatch cases, and near-duplicate cases where several documents are plausible."
          },
          {
            t: "p",
            text: "And the ceilings, because a metric that cannot move generates work that cannot succeed. My P@5 was 0.214, which reads as the weak spot on a dashboard beside recall at 1.0 — and it was 100% of the arithmetic maximum, because thirteen of fourteen queries had exactly one relevant document. Showing '0.214 of 0.214 achievable' makes that obvious; showing a bare 0.21 invites a quarter of wasted work."
          },
          {
            t: "p",
            text: "The one thing none of this covers is context quality — whether the window is full of near-duplicate distractors. That needs answer-level labels, and it is worth being explicit that the ranking evaluation cannot speak to it."
          }
        ]
      }
    ]
  }
});
