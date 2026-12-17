EC.receiveLesson({
  id: "6.6",
  lede: "Four documents about cancelling things fill the top five for *“stop my plan renewing”*, and their pairwise similarity to **each other** runs as high as 0.59. The right one ranks first; the model still receives four cancellation procedures for four different situations and has to choose. MMR trades relevance against redundancy to fix that — and the measurement is that on this corpus it **does not improve any metric**, and never could: with 13 of 14 queries having exactly one relevant document, a metric that scores ranking cannot reward removing redundant *non-relevant* results. That is the lesson. A technique can be correct and unmeasurable by the metrics you have.",
  objectives: [
    "Show redundancy inside a result set with a similarity matrix",
    "Implement MMR from the formula and read the lambda sweep",
    "Explain why lambda=0 still returns the most relevant document first",
    "Measure MMR and explain why the metrics cannot show its benefit",
    "Say why fetch_k is what makes MMR possible at all"
  ],
  prerequisites: ["6.2", "5.8"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "problem",
      text: "The problem it exists for",
      sub: "Measured inside the result set"
    },
    {
      kind: "timeline",
      title: "Four ways to say the same thing, in five slots",
      caption: "For *“stop my plan renewing”*, four documents about cancelling fill the top five and their pairwise similarity runs as high as **0.59**. The right one ranks first and the model still receives four cancellation procedures — so relevance is satisfied and the context is wasted.",
      span: 0.7,
      tick: 0.1,
      unit: "similarity to the top result",
      lanes: [
        { label: "#2 cancel-trial", bars: [[0, 0.59, "0.59 — near-duplicate", "crit"]] },
        { label: "#3 cancel-refund", bars: [[0, 0.52, "0.52", "crit"]] },
        { label: "#4 cancel-policy", bars: [[0, 0.48, "0.48", "warn"]] },
        { label: "#5 billing-cycle", bars: [[0, 0.31, "0.31 — adds something", "good"]] }
      ],
      t: "diagram",
      id: "dg-6_6-01-0"
    },
    {
      t: "code",
      lang: "text",
      title: "Pairwise similarity among the top 5 (recorded earlier)",
      code: `query: 'stop my plan renewing'
plain top 5: ['bill-cancel-sub', 'bill-cancel-trial', 'bill-overage',
              'ops-cancel-report', 'bill-cancel-order']

  bill-cancel-sub      1.00 0.59 0.32 0.43 0.53
  bill-cancel-trial    0.59 1.00 0.32 0.32 0.47
  bill-overage         0.32 0.32 1.00 0.11 0.10
  ops-cancel-report    0.43 0.32 0.11 1.00 0.48
  bill-cancel-order    0.53 0.47 0.10 0.48 1.00`,
      caption: "The slots are filled with documents similar to **each other**, not just to the query. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "p",
      text: "Plain top-k optimises each slot independently, so it has no way to notice that slot 2 is nearly a duplicate of slot 1. The result is a context window containing four plausible cancellation procedures — for a subscription, a trial, an order and a scheduled report — and a model that must pick one."
    },
    { t: "h2", n: "02", id: "formula", text: "The formula", sub: "Relevance minus redundancy" },
    {
      kind: "flow",
      title: "The formula penalises a candidate for resembling what is already chosen",
      caption: "Two terms with one dial. **λ times similarity to the query, minus (1−λ) times the maximum similarity to anything already selected** — so a document competes on relevance and is docked for redundancy against the set so far. At **λ = 1** it is plain relevance ranking and MMR does nothing. At **λ = 0** it ignores the query entirely and maximises diversity, which is useless. The useful range is in between, and §03 measures what that costs on the metrics.",
      cols: 3,
      nodes: [
        { id: "r", label: "lambda x sim(d, query)", sub: "relevance", tone: "accent" },
        {
          id: "p",
          label: "minus (1-lambda) x max sim(d, selected)",
          sub: "redundancy penalty",
          tone: "violet"
        },
        { id: "o", label: "lambda = 1", sub: "plain relevance; MMR off", tone: "good" },
        { id: "z", label: "lambda = 0", sub: "ignores the query - useless", tone: "crit" },
        {
          id: "m",
          label: "Selection is greedy and sequential",
          sub: "which is why it needs fetch_k",
          tone: "teal"
        }
      ],
      edges: [["r", "o"], ["p", "z"], ["o", "m"], ["z", "m"]],
      t: "diagram",
      id: "dg-6_6-02-1"
    },
    {
      t: "math",
      tex: "\\mathrm{MMR} = \\arg\\max_{d \\notin S} \\left[ \\lambda \\cdot \\mathrm{sim}(d, q) - (1-\\lambda) \\cdot \\max_{s \\in S} \\mathrm{sim}(d, s) \\right]"
    },
    {
      t: "code",
      lang: "python",
      title: "Greedy selection (executed)",
      code: `from ragkit import BY_ID, NATURAL, PUBLIC, Meaning, ids, make_store, score

store, e = make_store(), Meaning()
vec = {d.id: e.embed_query(d.page_content) for d in PUBLIC}

def dot(a, b):
    return sum(x * y for x, y in zip(a, b))

def mmr(q, fetch=20, k=4, lam=0.5):
    qv = e.embed_query(q)
    rest, chosen = ids(store.similarity_search(q, k=fetch)), []
    while rest and len(chosen) < k:
        best = max(
            rest,
            key=lambda i: lam * dot(qv, vec[i])
            - (1 - lam) * max((dot(vec[i], vec[j]) for j in chosen), default=0),
        )
        chosen.append(best)
        rest.remove(best)
    return chosen

q = "I ordered the wrong thing and want to stop it"
for lam in (1.0, 0.7, 0.5, 0.0):
    print(f"lambda {lam}: {mmr(q, lam=lam)}")
print(
    "the library:",
    ids(store.max_marginal_relevance_search(q, k=4, fetch_k=20, lambda_mult=0.5))
    == mmr(q),
)`,
      out: `lambda 1.0: ['bill-cancel-order', 'bill-cancel-sub', 'bill-cancel-trial', 'ops-cancel-report']
lambda 0.7: ['bill-cancel-order', 'bill-cancel-sub', 'ops-cancel-report', 'bill-cancel-trial']
lambda 0.5: ['bill-cancel-order', 'bill-cancel-sub', 'api-mtls', 'ops-cancel-report']
lambda 0.0: ['bill-cancel-order', 'bill-payment-method', 'auth-sso', 'api-webhooks']
the library: True`,
      caption: "Greedy and quadratic in the number of chosen documents — fine over 20, not over a corpus. The store has it built in."
    },
    {
      t: "code",
      lang: "text",
      title: "fetch_k=20, selecting 5 (recorded earlier)",
      code: `lambda   selection
1.0      ['bill-cancel-sub', 'bill-cancel-trial', 'bill-overage', 'ops-cancel-report', 'bill-cancel-order']
0.7      ['bill-cancel-sub', 'bill-overage', 'bill-cancel-trial', 'ops-cancel-report', 'api-versioning']
0.5      ['bill-cancel-sub', 'api-pagination', 'api-versioning', 'bill-overage', 'api-idempotency']
0.3      ['bill-cancel-sub', 'api-pagination', 'api-versioning', 'bill-overage', 'api-idempotency']
0.0      ['bill-cancel-sub', 'api-pagination', 'api-versioning', 'auth-signin-fail', 'ops-maintenance']`,
      caption: "`lambda=1.0` is plain relevance. By 0.5 the list has left the topic entirely. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "callout",
      kind: "insight",
      title: "At lambda=0 the first pick is still the most relevant",
      body: [
        {
          t: "p",
          text: "Every row starts with `bill-cancel-sub`, including `lambda=0.0`. On the first iteration the selected set is empty, so the redundancy term is zero and the formula reduces to pure relevance no matter what lambda is."
        },
        {
          t: "p",
          text: "Everything after that is chosen to be unlike what came before, with the query's weight at zero — which is why low lambda degrades so fast. By `lambda=0.5` the list is `api-pagination` and `api-versioning`: maximally diverse, and no longer about cancelling anything."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "measured",
      text: "Measured — and the metrics cannot see it",
      sub: "Which is the actual lesson"
    },
    {
      kind: "trace",
      title: "The metric can move and cannot move in the direction of the benefit",
      caption: "λ from 1.0 to 0.3 and the metrics **only get worse**: MRR 0.964 to 0.929, recall 1.000 to 0.893. Worth separating from 5.8's ceiling problem, which it resembles. **There, P@5 could not move because of the label counts. Here the metric *can* move — it moves downward — but it cannot move in the direction of the benefit, because the benefit is not a ranking property.** Four slots of distinct cancellation procedures beat four of the same one, and no ranking metric expresses that.",
      left: "lambda",
      codeW: 120,
      vars: ["natural MRR", "natural R@5"],
      steps: [
        { code: "1.0", state: ["0.964", "1.000"], tone: "good" },
        { code: "0.7", state: ["0.964", "1.000"], tone: "good", note: "free, so far" },
        { code: "0.5", state: ["0.929", "0.893"], changed: [0, 1], tone: "warn" },
        { code: "0.3", state: ["0.929", "0.893"], tone: "warn", note: "and the benefit is invisible" }
      ],
      t: "diagram",
      id: "dg-6_6-03-2"
    },
    {
      t: "code",
      lang: "text",
      title: "MMR against the baseline (recorded earlier)",
      code: `lambda   natural MRR   natural R@5
1.0      0.964         1.000
0.7      0.964         1.000
0.5      0.929         0.893
0.3      0.929         0.893`,
      caption: "No improvement at any lambda, and a real cost below 0.7. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "callout",
      kind: "trap",
      title: "A technique can be correct and unmeasurable",
      body: [
        {
          t: "p",
          text: "MMR was never going to improve these numbers. 13 of the 14 queries have exactly **one** relevant document, so every metric here scores where that single document ranks — and removing redundant *non-relevant* results cannot change that. The best MMR can do is leave the number alone, which at `lambda=0.7` is exactly what it does."
        },
        {
          t: "p",
          text: "What MMR improves is the **context**: fewer near-duplicate distractors in the window, which shows up in answer quality, not in R@5. So the honest conclusion is not “MMR does not work” — it is that this evaluation cannot answer the question, and measuring it would require labels about answer quality rather than about ranking."
        }
      ]
    },
    {
      t: "p",
      text: "That is worth separating from 5.8's ceiling problem, which it resembles. There, P@5 could not move because of the label counts. Here the metric *can* move — it moves downward at low lambda — but it cannot move in the direction of the benefit, because the benefit is not a ranking property. Both are failures of the metric to represent the goal."
    },
    {
      t: "h2",
      n: "04",
      id: "fetchk",
      text: "fetch_k is what makes it possible",
      sub: "5.1's point, arriving a second time"
    },
    {
      kind: "trace",
      title: "fetch_k is what makes diversity possible at all",
      caption: "MMR selects greedily **from the candidates it was given**, so with `fetch_k = k` there is nothing to choose between — it returns the same five documents in a different order. Widening the pool is what lets it reach past the near-duplicates: at `fetch_k=5` the result is **five cancellation documents**; at 10 it has pulled in `api-versioning` and `bill-seats`. Which is the `fetch_k > k` rule arriving for the second time, and 6.7 is the third.",
      left: "fetch_k",
      codeW: 130,
      vars: ["selected"],
      steps: [
        {
          code: "5",
          state: ["cancel-sub, overage, cancel-report, cancel-trial, cancel-order"],
          tone: "crit",
          note: "all cancellation"
        },
        {
          code: "10",
          state: ["cancel-sub, api-versioning, overage, cancel-report, seats"],
          changed: [0],
          tone: "good",
          note: "genuinely diverse"
        },
        { code: "20", state: ["wider still"], tone: "good" }
      ],
      t: "diagram",
      id: "dg-6_6-04-3"
    },
    {
      t: "code",
      lang: "text",
      title: "Varying the candidate pool at lambda=0.5 (recorded earlier)",
      code: `fetch_k=5   -> ['bill-cancel-sub', 'bill-overage', 'ops-cancel-report', 'bill-cancel-trial', 'bill-cancel-order']
fetch_k=10  -> ['bill-cancel-sub', 'api-versioning', 'bill-overage', 'ops-cancel-report', 'bill-seats']
fetch_k=20  -> ['bill-cancel-sub', 'api-pagination', 'api-versioning', 'bill-overage', 'api-idempotency']
fetch_k=41  -> ['bill-cancel-sub', 'api-errors', 'api-versioning', 'bill-overage', 'data-residency']`,
      caption: "At `fetch_k=5`, MMR selects 5 from 5 — it can only reorder them. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "code",
      lang: "python",
      title: "fetch_k at work, and the price in recall (executed)",
      code: `for fetch in (4, 8, 25):
    print(f"fetch {fetch:2}: {mmr(q, fetch=fetch)}")
for lam in (1.0, 0.7, 0.5, 0.3):
    print(f"lambda {lam}: recall@4, MRR", score(lambda x: mmr(x, lam=lam), NATURAL, 4))`,
      out: `fetch  4: ['bill-cancel-order', 'bill-cancel-sub', 'ops-cancel-report', 'bill-cancel-trial']
fetch  8: ['bill-cancel-order', 'bill-cancel-sub', 'api-mtls', 'ops-cancel-report']
fetch 25: ['bill-cancel-order', 'bill-cancel-sub', 'api-mtls', 'ops-status']
lambda 1.0: recall@4, MRR (1.0, 1.0)
lambda 0.7: recall@4, MRR (1.0, 1.0)
lambda 0.5: recall@4, MRR (0.964, 1.0)
lambda 0.3: recall@4, MRR (0.964, 1.0)`,
      caption: "At `fetch=4` the same four documents come back in another order. The metrics only show the price of diversity. Its benefit is not in these labels."
    },
    {
      t: "callout",
      kind: "mental",
      title: "A selection stage needs more candidates than it returns",
      body: [
        {
          t: "p",
          text: "At `fetch_k=5` MMR returns the same five documents in a different order, so the set reaching the model is unchanged and the diversity it was added for cannot happen. This is 5.1's `fetch_k > k` rule in its second instance — the first was reranking."
        },
        {
          t: "p",
          text: "The rule generalises to every stage that **selects** rather than ranks: the gap between what it fetches and what it returns is the amount of work it is permitted to do. If they are equal, the stage is a sort."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "Search small, return large (executed)",
      code: `from langchain_classic.retrievers import (
    ParentDocumentRetriever,
)  # pip install langchain-classic
from langchain_classic.storage import InMemoryStore
from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter

page = Document(
    " ".join(
        BY_ID[i].page_content
        for i in (
            "bill-cancel-sub",
            "bill-cancel-trial",
            "bill-cancel-order",
            "bill-refund",
        )
    ),
    metadata={"id": "page-cancelling"},
)
parents = ParentDocumentRetriever(
    vectorstore=make_store([]),
    docstore=InMemoryStore(),
    child_splitter=RecursiveCharacterTextSplitter(chunk_size=90, chunk_overlap=0),
)
parents.add_documents(
    [page, *[BY_ID[i] for i in ("auth-reset", "ops-backup", "api-limits")]]
)
small = parents.vectorstore.similarity_search("quit the trial", k=3)
large = parents.invoke("quit the trial")
print("children:", [(d.metadata["id"], len(d.page_content)) for d in small])
print("returned:", [(d.metadata["id"], len(d.page_content)) for d in large])`,
      out: `children: [('page-cancelling', 88), ('page-cancelling', 90), ('page-cancelling', 87)]
returned: [('page-cancelling', 445)]`,
      caption: "Search small for precision, return large for context. Several children of one page give the page once."
    },
    {
      t: "p",
      text: "It is a different answer to this lesson’s question. MMR fixes a top-k full of near-duplicates by **choosing** differently; a parent-document retriever fixes it by making the duplicates impossible — four 200-character chunks of the same section all resolve to one parent, so the top five hold five distinct sections. The cost is that you now have two stores to keep consistent, and 7.5’s staleness applies to both of them separately."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Implement MMR and measure it honestly",
      difficulty: "core",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "Recall and MRR cannot see diversity. Define two numbers that can, measure them for six values of lambda, and write a rule that chooses lambda without a loss of recall."
        }
      ],
      requirements: ["At least two measures of diversity", "Recall in the same table", "A rule for the choice"],
      hint: "The largest similarity between two chosen documents shows duplicates.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# measure diversity itself, since recall cannot see it
from itertools import combinations

def sameness(found):
    return max((dot(vec[a], vec[b]) for a, b in combinations(found, 2)), default=0)

def topics(found):
    return len(
        {i.rsplit("-", 1)[0] if "cancel" in i else i for i in found}
    )  # all cancel documents are one topic

print("lambda  recall@4  most similar pair  topics")
for lam in (1.0, 0.9, 0.8, 0.7, 0.5, 0.3):
    lists = [mmr(x, lam=lam) for x, _ in NATURAL]
    print(
        f"{lam:6}  {score(lambda x: mmr(x, lam=lam), NATURAL, 4)[0]:8.3f}  {sum(map(sameness, lists)) / len(lists):17.2f}  {sum(map(topics, lists)) / len(lists):6.2f}"
    )

def choose(allowed_loss=0.02):
    base = score(lambda x: mmr(x, lam=1.0), NATURAL, 4)[0]
    ok = [
        l
        for l in (1.0, 0.9, 0.8, 0.7, 0.5, 0.3)
        if score(lambda x: mmr(x, lam=l), NATURAL, 4)[0] >= base - allowed_loss
    ]
    return min(ok)

print("smallest lambda without a loss of recall:", choose())`,
        out: `lambda  recall@4  most similar pair  topics
   1.0     1.000               0.60    3.71
   0.9     1.000               0.53    3.64
   0.8     1.000               0.50    3.71
   0.7     1.000               0.45    3.71
   0.5     0.964               0.23    3.93
   0.3     0.964               0.04    4.00
smallest lambda without a loss of recall: 0.7`,
        notes: [
          {
            t: "p",
            text: "Two new numbers show what MMR is for: the most similar pair and the number of topics."
          },
          {
            t: "p",
            text: "Recall is the limit and not the goal here. Take the most diversity that costs no recall."
          },
          {
            t: "p",
            text: "More topics are useful only if the question needs several sources. For a question with one answer they are noise."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the diversity setting that quietly broke retrieval",
      body: [
        {
          t: "p",
          text: "A team enables MMR with `lambda_mult=0.3` because diversity sounds desirable, and does not re-measure. Answer quality drops on specific questions and nobody connects it to the change."
        },
        {
          t: "p",
          text: "At that lambda the query contributes 30% of the selection criterion and dissimilarity contributes 70%, so after the first document the selection is driven mostly by being unlike what came before. On this corpus `lambda=0.3` cost 0.11 of recall outright — relevant documents were pushed out of the top 5 by documents chosen for being different."
        },
        {
          t: "p",
          text: "The defensible default is `lambda` near 0.7, where diversity has some effect and recall was unchanged here, plus `fetch_k` comfortably above `k` so the stage has candidates to choose between. But the transferable point is that diversity is a **cost** paid for a benefit your ranking metrics cannot see — so it has to be set from an understanding of the corpus, not from a sweep that will always prefer `lambda=1.0`."
        }
      ]
    }
  ],
  takeaways: [
    "**Plain top-k optimises each slot independently**, so it cannot notice slot 2 nearly duplicates slot 1.",
    "**Measured redundancy inside one top-5 ran to 0.59** between two of the returned documents.",
    "**MMR = lambda x sim(d, query) - (1-lambda) x max sim(d, selected)**, selected greedily.",
    "**Every lambda returns the same first document**, because the redundancy term is zero on the first iteration.",
    "**Low lambda degrades fast** — by 0.5 the selection had left the topic entirely.",
    "**MMR improved no metric at any lambda**, and cost recall below 0.7.",
    "**It was never going to**: 13 of 14 queries have one relevant document, so ranking metrics cannot reward removing non-relevant duplicates.",
    "**A technique can be correct and unmeasurable by the metrics you have.**",
    "**MMR improves the context, not the ranking** — measuring it needs answer-quality labels.",
    "**That is distinct from a ceilinged metric**: this one can move, just not in the direction of the benefit.",
    "**fetch_k is what makes MMR possible** — at fetch_k=5 it selects 5 from 5 and only reorders.",
    "**Every stage that selects rather than ranks needs fetch_k > k.**",
    "**Diversity is a cost paid for an invisible benefit**, so set lambda from the corpus, not from a sweep."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Why does MMR return the same first document at every value of lambda, including zero?",
        options: [
          "The implementation always pins the first document",
          "With nothing selected yet, redundancy is zero",
          "lambda is clamped to a minimum internally",
          "Cosine to an empty set is defined as 1.0"
        ],
        answer: 1,
        why: "The redundancy term is the maximum similarity to already-selected documents, and with nothing selected there is no maximum to take, so it contributes zero whatever weight it carries. Only from the second pick onward does lambda matter — which is also why low lambda degrades so fast, since every subsequent choice is made almost entirely on dissimilarity."
      },
      {
        stem: "MMR improved no metric on a query set where 13 of 14 queries have one relevant document. Why was that inevitable?",
        options: [
          "MMR needs three or more relevant documents to work",
          "Ranking metrics ignore removed non-relevant results",
          "The lambda sweep did not go low enough",
          "MMR only helps when recall is below 1.0"
        ],
        answer: 1,
        why: "With a single relevant document per query, R@5, MRR and NDCG all depend only on that document's position. MMR's benefit is replacing near-duplicate non-relevant results with varied ones, which leaves that position unchanged at best. The benefit is a property of the context, so measuring it requires answer-quality labels rather than ranking labels."
      },
      {
        stem: "How does this differ from 5.8's ceilinged P@5?",
        options: [
          "It does not; both are the same problem",
          "That metric cannot move; this one moves the wrong way",
          "The ceiling was a labelling error, this a model limit",
          "P@5 measures context quality and MRR does not"
        ],
        answer: 1,
        why: "P@5 was at its arithmetic maximum given the label counts, so no improvement was expressible. Here MRR and R@5 both moved — downward, at low lambda — so the metric is live; it simply has no channel for representing fewer redundant distractors. Both are failures of the metric to represent the goal, but they call for different responses."
      },
      {
        stem: "What happens when MMR is configured with fetch_k equal to k?",
        options: [
          "It raises, since diversity needs a larger pool",
          "It picks k of k: same set, new order",
          "It silently doubles fetch_k behind the scenes",
          "It falls back to plain similarity search"
        ],
        answer: 1,
        why: "MMR chooses a subset of the candidate pool, and when the pool is the same size as the output there is no subset to choose — every candidate is returned regardless of redundancy. The diversity it was enabled for cannot occur. This is the same fetch_k > k rule that governs reranking: the gap between fetched and returned is the work the stage is allowed to do."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Diversity in retrieval",
    questions: [
      {
        level: "core",
        q: "What problem does MMR solve?",
        strong: "A strong answer shows the redundancy is between results, not with the query.",
        answer: [
          {
            t: "p",
            text: "Redundancy inside the result set. Plain top-k optimises each slot independently against the query, so nothing stops slot 2 from being a near-duplicate of slot 1."
          },
          {
            t: "p",
            text: "I measured a case on a support corpus: a query about stopping a subscription returned four documents about cancelling things — a subscription, a trial, an order, a scheduled report — with pairwise similarity between the results running up to 0.59. The right one ranked first, and the model still received four plausible cancellation procedures for four different situations and had to pick between them."
          },
          {
            t: "p",
            text: "MMR fixes that by scoring each candidate as lambda times its similarity to the query minus one minus lambda times its maximum similarity to what has already been selected, chosen greedily."
          },
          {
            t: "p",
            text: "Two practical notes. The first pick is always the most relevant document regardless of lambda, because there is nothing selected to be redundant with yet. And it needs fetch_k greater than k — if the candidate pool is the same size as the output there is no subset to select and it just reorders."
          }
        ]
      },
      {
        level: "advanced",
        q: "How would you decide whether MMR is helping?",
        strong: "A strong answer recognises the ranking metrics cannot answer it.",
        answer: [
          {
            t: "p",
            text: "Not from ranking metrics, and working out why taught me more than the technique did."
          },
          {
            t: "p",
            text: "I measured MMR against a labelled set and it improved nothing at any lambda, and cost recall below about 0.7. But it was never going to improve anything: thirteen of my fourteen queries had exactly one relevant document, so R@5, MRR and NDCG all reduce to where that one document ranks. MMR's benefit is replacing redundant non-relevant results with varied ones, which leaves that position untouched at best."
          },
          {
            t: "p",
            text: "So the conclusion is not that MMR does not work. It is that the evaluation could not answer the question. A technique can be correct and unmeasurable by the metrics you happen to have."
          },
          {
            t: "p",
            text: "To actually evaluate it I would need labels about answers rather than about ranking — give the same question to the model with and without diversity selection and compare answer quality, ideally on questions where the corpus contains several near-duplicate procedures, since that is the case MMR exists for."
          },
          {
            t: "p",
            text: "And in the meantime I would set lambda conservatively, around 0.7, where diversity has some effect and recall was unchanged. Because the asymmetry is that the cost is measurable and the benefit is not, any sweep will always prefer lambda=1.0 — so the setting has to come from understanding the corpus, not from optimising a number."
          }
        ]
      },
      {
        level: "core",
        q: "What would you set fetch_k to, and why does it matter?",
        strong: "A strong answer ties it to what the stage is allowed to do.",
        answer: [
          {
            t: "p",
            text: "Comfortably above k — something like three to four times — because the gap between what a stage fetches and what it returns is the amount of work it is permitted to do."
          },
          {
            t: "p",
            text: "The degenerate case makes it concrete. With fetch_k equal to k, MMR selects five from five, so every candidate is returned regardless of redundancy and only the order changes. The diversity it was enabled for cannot happen. The same is true of a reranker: fetch five, rerank, return five, and you have sorted a list and then returned all of it."
          },
          {
            t: "p",
            text: "So I think of it as the one parameter that decides whether a selection stage exists at all, rather than as a tuning knob. Setting fetch_k equal to k is how a reranker or a diversity pass becomes a pure cost increase, and it is a common configuration because the two numbers look like they should match."
          },
          {
            t: "p",
            text: "The upper bound comes from cost, and it depends on what follows. If the next stage is MMR, candidates are cheap — dot products. If it is a cross-encoder at roughly 68 ms per pair, every extra candidate is real latency, so I would measure where accuracy stops improving. In my case that was 20, and going to the full corpus added a second per query for nothing."
          }
        ]
      }
    ]
  }
});
