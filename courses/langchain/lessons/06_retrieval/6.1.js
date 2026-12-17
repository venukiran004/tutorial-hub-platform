EC.receiveLesson({
  id: "6.1",
  lede: "A bi-encoder embeds each document once and reuses it forever; a cross-encoder scores a **query-document pair** jointly and has nothing to precompute. That single architectural difference decides everything about where each one can run, and the honest way to measure it is to separate three costs: the one-off index build, the fixed per-query cost, and the part that scales with documents scored. Do that and the ratio is **37,088× per document**. Time the two end-to-end instead and you get 29× — a figure that is almost meaningless, because the dense query is dominated by the 104 ms of encoding the query, a fixed cost the cross-encoder pays too.",
  objectives: [
    "Describe the architectural difference and what follows from it",
    "Separate one-off, fixed-per-query and per-document costs",
    "Explain why an end-to-end timing understates the ratio",
    "Read a cross-encoder's scores correctly, including the cliff",
    "Say why a cross-encoder score is not a cross-query confidence"
  ],
  prerequisites: ["5.4", "5.1"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "arch",
      text: "The architectural difference",
      sub: "And what follows from it"
    },
    {
      kind: "matrix",
      title: "The accuracy difference has the same cause as the cost difference",
      caption: "A bi-encoder must **compress a document into a vector without knowing the query**, so the comparison happens between two summaries. A cross-encoder reads both together and can attend from one to the other — **which is why it is better, and why there is nothing to store.** One fact explains both columns: precomputability and accuracy are the same trade seen from two sides.",
      cols: ["Bi-encoder", "Cross-encoder"],
      rows: ["Computes", "Precomputable", "Per-query work", "Accuracy"],
      cells: [
        ["embed(doc), embed(query) apart", { text: "score(query, doc) jointly", tone: "violet" }],
        [{ text: "yes - embedded once", tone: "good" }, { text: "no - nothing to cache", tone: "crit" }],
        [{ text: "compare vectors", tone: "good" }, { text: "a forward pass per pair", tone: "crit" }],
        [
          { text: "lower - the two never meet", tone: "warn" },
          { text: "higher - full cross-attention", tone: "good" }
        ]
      ],
      t: "diagram",
      id: "dg-6_1-01-1"
    },
    {
      t: "table",
      head: ["", "Bi-encoder", "Cross-encoder"],
      rows: [
        ["computes", "`embed(doc)`, `embed(query)` separately", "`score(query, doc)` jointly"],
        ["precomputable", "yes — documents embedded once", "**no** — nothing to cache"],
        ["per-query work", "compare vectors", "a forward pass per pair"],
        ["accuracy", "lower — the two never meet", "higher — full cross-attention"]
      ]
    },
    {
      t: "p",
      text: "The accuracy difference has the same cause as the cost difference. A bi-encoder must compress a document into a vector *without knowing the query*, so the comparison happens between two summaries. A cross-encoder reads both together and can attend from one to the other — which is why it is better, and why there is nothing to store."
    },
    {
      t: "h2",
      n: "02",
      id: "cost",
      text: "Three costs, not one",
      sub: "Separating them is the whole measurement"
    },
    {
      kind: "matrix",
      title: "Separate the one-off, the per-query and the per-document cost",
      caption: "End-to-end timing gave only 29×, because the dense query is dominated by **104 ms of query encoding** — a fixed cost paid once per query. Separating the three kinds of cost gives the honest number: **37,088× per document**.",
      cols: ["bi-encoder", "cross-encoder"],
      rows: ["cost per document, once", "cost per query", "cost per candidate document", "so it can run over"],
      cells: [
        [
          { text: "embed once, reuse forever", tone: "good" },
          { text: "nothing to precompute", tone: "crit" }
        ],
        [{ text: "~104 ms encoding — fixed", tone: "warn" }, { text: "none", tone: "good" }],
        [{ text: "a dot product", tone: "good" }, { text: "37,088x more", tone: "crit" }],
        [{ text: "the whole corpus", tone: "good" }, { text: "a shortlist only", tone: "warn" }]
      ],
      t: "diagram",
      id: "dg-6_1-02-0"
    },
    {
      t: "code",
      lang: "text",
      title: "Measured on this machine, 41 documents (recorded earlier)",
      code: `ONE-OFF, reused by every query afterwards
  embedding all 41  documents            2915.8 ms

PER QUERY, fixed -- paid once whatever the corpus size
  encoding the query                     104.5 ms

PER QUERY, scales with documents scored
  vector search over 41  precomputed     0.082 ms   (0.00200 ms/doc)
  cross-encoding 20  candidates         1362.1 ms   (68.10 ms/doc)
  cross-encoding all 41  documents      3036.8 ms   (74.07 ms/doc)`,
      caption: "CPU timings, illustrative in absolute terms. The **ratio** is the durable result. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Compare the parts that scale",
      body: [
        {
          t: "p",
          text: "Per document scored, the cross-encoder costs **37,088×** more than a vector comparison. That is the number the two-stage design is built on."
        },
        {
          t: "p",
          text: "Timing a whole dense query against a whole cross-encoder pass gives only **29×**, which badly understates it — because 104 of the dense query's milliseconds are spent encoding the query, a fixed cost that the cross-encoder also pays and that does not grow with the corpus. Comparing totals mixes a constant with a coefficient."
        }
      ]
    },
    {
      t: "code",
      lang: "text",
      title: "Extrapolating the per-document cost (recorded earlier)",
      code: `41         docs   vector search     0.08 ms   cross-encoder          3.0 s
1000       docs   vector search     2.00 ms   cross-encoder         74.1 s
100000     docs   vector search   199.71 ms   cross-encoder       7406.9 s
10000000   docs   vector search 19970.90 ms   cross-encoder     740689.4 s`,
      caption: "Twenty seconds against eight and a half days, per query. Calculated from the recorded times above."
    },
    {
      t: "code",
      lang: "python",
      title: "Count the work instead of the seconds (executed)",
      code: `from langchain_core.embeddings import Embeddings
from ragkit import BY_ID, PUBLIC, Meaning, PairScore, Store, ids

class Counted(Embeddings):
    def __init__(self):
        self.inner, self.n = Meaning(), 0

    def embed_query(self, t):
        self.n += 1
        return self.inner.embed_query(t)

    def embed_documents(self, ts):
        self.n += len(ts)
        return self.inner.embed_documents(ts)

emb, pair = Counted(), PairScore()
store = Store.from_documents(PUBLIC, emb)
once = emb.n
emb.n = 0
questions = ["refund", "password", "backup", "Retry-After"]
for q in questions:
    found = ids(store.similarity_search(q, k=10))
    pair.score([(q, BY_ID[i].page_content) for i in found])
print("model runs before the first question:", once)
print(
    "model runs per question: embedding",
    emb.n / len(questions),
    "| pairs",
    pair.pairs / len(questions),
)
print(
    "a million documents: embedding still",
    1,
    "| pairs without a first stage: 1,000,000",
)`,
      out: `model runs before the first question: 25
model runs per question: embedding 1.0 | pairs 10.0
a million documents: embedding still 1 | pairs without a first stage: 1,000,000`,
      caption: "The number of model runs does not depend on the machine. The embedding model runs once per question, whatever the size of the corpus. The pair model runs once per candidate."
    },
    {
      t: "p",
      text: "Which is why *“just score everything with the better model”* is not a budget question. It is a different complexity class, and no amount of hardware moves a per-query cost of eight days into a request handler."
    },
    {
      t: "h2",
      n: "03",
      id: "scores",
      text: "Reading a cross-encoder's scores",
      sub: "The cliff is the signal"
    },
    {
      kind: "trace",
      title: "The accuracy you are buying, stated as score separation",
      caption: "Both retrievers put `api-idempotency` first, so a ranking metric sees no difference. The difference is in the **spread**: dense ranks 1 to 5 span just **0.3466** (0.6328 down to 0.2863), so **dense genuinely cannot separate those five documents** — its ordering among them is close to arbitrary. The cross-encoder separates them decisively. That is a more useful statement of the benefit than a metric, because it says *why* reranking changes anything.",
      left: "retriever",
      codeW: 180,
      vars: ["top 5 spread", "reading"],
      steps: [
        {
          code: "dense",
          state: ["0.3466", "cannot separate them"],
          tone: "crit",
          note: "0.6328 to 0.2863"
        },
        { code: "cross-encoder", state: ["decisive", "a real ordering"], changed: [0, 1], tone: "good" },
        { code: "both top-1", state: ["api-idempotency", "a metric sees nothing"], tone: "violet" }
      ],
      t: "diagram",
      id: "dg-6_1-03-2"
    },
    {
      t: "code",
      lang: "text",
      title: "One query, scored against the whole corpus (recorded earlier)",
      code: `query: 'how do I make retrying a write safe'
  dense top 5        : ['api-idempotency', 'auth-signin-fail', 'data-deletion', ...]
  cross-encoder top 5: ['api-idempotency', 'api-limits', 'user-remove', ...]

  api-idempotency        +5.905
  api-limits             -8.875
  user-remove           -11.034
  ops-backup            -11.165
  ...
  auth-mfa              -11.457`,
      caption: "A cliff of **14.8 points** between rank 1 and rank 2. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "callout",
      kind: "trap",
      title: "It is not ranking five documents — it is identifying one",
      body: [
        {
          t: "p",
          text: "At a glance the cross-encoder's top 5 looks no better than dense's; both put the right document first. The scores are what is informative: rank 1 is at +5.9 and everything after it is below −8.9, clustered within 2.6 points of each other."
        },
        {
          t: "p",
          text: "So the ordering below the cliff is noise between documents the model considers equally irrelevant. Reading a cross-encoder's lower ranks as a preference order is a mistake — and it is the mistake you make if you look only at the returned list and never at the scores."
        }
      ]
    },
    {
      t: "p",
      text: "Compare the dense distribution for the same query: ranks 1 to 5 span just **0.3466** (0.6328 down to 0.2863). Dense genuinely cannot separate those five documents, and the cross-encoder separates them decisively. That is the accuracy you are buying, stated as score separation rather than as a metric."
    },
    {
      t: "h2",
      n: "04",
      id: "notconf",
      text: "Logits, not probabilities",
      sub: "And not comparable across queries"
    },
    {
      kind: "trace",
      title: "Logits, not probabilities — so a score is not comparable across queries",
      caption: "The scores range from **−11.457 to +5.905** across the corpus: unbounded, signed, uncalibrated. Which has a consequence people trip on: **a top score of +5.905 on one query and −1.782 on another does not mean the second query failed.** It means the cross-encoder found nothing it liked, and whether that is a failure depends on whether anything relevant exists — so the number is usable for *ordering within a query* and not for thresholding across queries without calibration.",
      left: "query",
      codeW: 230,
      vars: ["top score"],
      steps: [
        { code: "corpus range", state: ["-11.457 to +5.905"], tone: "violet" },
        { code: "'how do I make retrying a write safe'", state: ["+5.905"], tone: "good" },
        {
          code: "'how long do you keep my information'",
          state: ["-1.782"],
          changed: [0],
          tone: "warn",
          note: "not a failure - uncalibrated"
        }
      ],
      t: "diagram",
      id: "dg-6_1-04-3"
    },
    {
      t: "code",
      lang: "text",
      title: "Two questions the corpus answers equally well (recorded earlier)",
      code: `range over the corpus: -11.457 to +5.905

'how do I make retrying a write safe'  top score +5.905
'how long do you keep my information'  top score -1.782`,
      caption: "**7.7 points apart**, and both questions have a good answer in the corpus. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "code",
      lang: "python",
      title: "Compare scores inside one question only (executed)",
      code: `for q in ("how do I make retrying a write safe", "how long before I get signed out"):
    s = sorted(
        zip(pair.score([(q, d.page_content) for d in PUBLIC]), ids(PUBLIC)),
        reverse=True,
    )
    print(f"{q}\\n   first {s[0][0]:.2f} {s[0][1]}, second {s[1][0]:.2f} {s[1][1]}")`,
      out: `how do I make retrying a write safe
   first 1.50 api-idempotency, second -1.00 ops-status
how long before I get signed out
   first 0.20 auth-reset, second -0.20 bill-cancel-trial`,
      caption: "The first place is worth 1.50 for one question and 0.20 for the other. One limit cannot serve both, because the scale belongs to the question."
    },
    {
      t: "callout",
      kind: "warn",
      title: "So you cannot threshold it",
      body: [
        {
          t: "p",
          text: "Nothing here is bounded to [0, 1], most values are strongly negative, and the top score for one well-answered question sits 7.7 points below the top score for another. A cross-encoder score is a **within-query ranking signal**, not a cross-query confidence."
        },
        {
          t: "p",
          text: "Any threshold picked from these numbers — “reject anything below zero” — would discard a correct answer for the second question while accepting the first. 7.1 needs either per-query calibration or a relative signal such as the gap between rank 1 and rank 2, which this lesson shows is the more informative quantity anyway."
        }
      ]
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Measure the cost ratio honestly",
      difficulty: "core",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "From a time budget and three measured times, calculate how many candidates a pair model may score. Then show why the factor for a whole question misleads and the factor per document does not."
        }
      ],
      requirements: [
        "Fixed cost and cost per document are separate",
        "A table for several budgets",
        "The effect of batching"
      ],
      hint: "Take the fixed time off the budget first.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# decide how many pairs you can afford, from a time budget and three measured numbers
def plan(budget_ms, embed_ms, pair_ms, search_ms=1, batch=1, overhead_ms=5):
    left = budget_ms - embed_ms - search_ms
    batches = int(left // (overhead_ms + pair_ms * batch)) if left > 0 else 0
    return batches * batch

print("budget  on a CPU (68 ms per pair)  on a GPU (batch of 32, 0.4 ms per pair)")
for budget in (150, 300, 800, 1500):
    print(f"{budget:6}  {plan(budget, 104, 68):26}  {plan(budget, 8, .4, batch=32):26}")

def naive(total_dense, total_rerank):
    return total_rerank / total_dense

query, vector, per_pair = (
    104.5,
    19970.9 / 1e7,
    3036.8 / 41,
)  # the recorded numbers of this lesson, in ms
print(
    f"whole question, 20 pairs against a search of 41: {naive(query + 41 * vector, query + 20 * per_pair):.0f}x"
)
print(f"per document scored: {per_pair / vector:,.0f}x")
for n in (41, 10_000, 1_000_000):
    print(
        f"{n:>9,} documents: search {query + n * vector:10,.0f} ms, pairs for all {n * per_pair / 1000 / 3600:8.2f} h"
    )`,
        out: `budget  on a CPU (68 ms per pair)  on a GPU (batch of 32, 0.4 ms per pair)
   150                           0                         224
   300                           2                         512
   800                           9                        1408
  1500                          19                        2656
whole question, 20 pairs against a search of 41: 15x
per document scored: 37,088x
       41 documents: search        105 ms, pairs for all     0.00 h
   10,000 documents: search        124 ms, pairs for all     0.21 h
1,000,000 documents: search      2,102 ms, pairs for all    20.57 h`,
        notes: [
          {
            t: "p",
            text: "The first factor depends on the corpus size and on the fixed time for the question. Only the second one can be scaled."
          },
          {
            t: "p",
            text: "Batching matters as much as the hardware: a call for each pair wastes the overhead."
          },
          { t: "p", text: "Put in your own three numbers. The ones here were recorded on one CPU." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the reranker that was dropped for being too slow",
      body: [
        {
          t: "p",
          text: "A team prototypes a cross-encoder reranker, measures it against their dense retriever end-to-end, sees roughly a 30× slowdown, and concludes reranking is unaffordable. They remove it."
        },
        {
          t: "p",
          text: "The 30× was measured over the whole corpus. Reranking is not meant to run over a corpus — over 20 candidates the same model costs about 1.4 seconds here against 3.0 for all 41, and the cost scales with the candidate count, which is a number they choose. The measurement answered a question nobody was asking."
        },
        {
          t: "p",
          text: "The useful habit is to measure the per-document coefficient rather than a total, because the coefficient is what lets you price a configuration you have not tried yet. With 68 ms per pair in hand you can decide between 10, 20 and 50 candidates on paper, and the end-to-end number tells you nothing about any of them."
        }
      ]
    }
  ],
  takeaways: [
    "**A bi-encoder embeds documents once and reuses them; a cross-encoder scores pairs and precomputes nothing.**",
    "**Same cause for both differences**: the bi-encoder compresses without seeing the query, which is cheaper and less accurate.",
    "**Separate three costs**: one-off index build, fixed per query, and the part that scales with documents scored.",
    "**Per document, the cross-encoder costs 37,088x more** than a vector comparison.",
    "**An end-to-end timing gives 29x** because the 104 ms query encoding is a fixed cost both pay.",
    "**Comparing totals mixes a constant with a coefficient** — and the coefficient is what prices untried configurations.",
    "**At ten million documents it is 20 seconds against eight and a half days per query** — a complexity class, not a budget.",
    "**A cross-encoder identifies one document and rejects the rest**: +5.905, then a 14.8-point cliff.",
    "**The ordering below the cliff is noise** between documents it considers equally irrelevant.",
    "**Dense ranks 1 to 5 spanned only 0.3466**, which is the separation the cross-encoder is being bought for.",
    "**The scores are logits, not probabilities**, and not comparable across queries — +5.905 against -1.782 for two good answers.",
    "**So no fixed threshold works**; use per-query calibration or the rank-1 to rank-2 gap."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Why does timing a dense query against a full cross-encoder pass understate the real ratio?",
        options: [
          "Dense queries benefit from CPU cache effects",
          "A fixed query-encoding cost dominates the dense time",
          "Cross-encoders batch better at larger sizes",
          "The vector search was cold on the first call"
        ],
        answer: 1,
        why: "Encoding the query took 104 ms while the vector search over 41 documents took 0.082 ms, so an end-to-end dense timing is almost entirely a constant that the cross-encoder pays too. Dividing total by total gives 29x; comparing only the parts that scale with documents scored gives 37,088x. Mixing a constant with a coefficient produces a number that cannot price any other configuration."
      },
      {
        stem: "A cross-encoder returns rank 1 at +5.9 and ranks 2 to 41 between −8.9 and −11.5. How should the top 5 be read?",
        options: [
          "The five best documents, in preference order",
          "One identified document, then noise below it",
          "Evidence the model is poorly calibrated",
          "Five documents all worth putting in context"
        ],
        answer: 1,
        why: "The 14.8-point cliff separates one document from a cluster spanning only 2.6 points. Within that cluster the model is expressing no meaningful preference, so treating positions 2 through 5 as a ranking reads structure into noise. This is only visible if you look at the scores rather than the returned list, which is why the list alone is a misleading interface."
      },
      {
        stem: "Two well-answered questions produce cross-encoder top scores of +5.905 and −1.782. What does that rule out?",
        options: [
          "Using the cross-encoder for reranking at all",
          "Any fixed abstention threshold across queries",
          "Comparing the two queries' retrieval quality",
          "Using raw logits without a softmax"
        ],
        answer: 1,
        why: "A threshold of zero would accept the first question's answer and reject the second's, although both are correct. The scores order documents within one query and carry no consistent meaning across queries, so a no-context guard needs either per-query calibration or a relative quantity such as the gap between rank 1 and rank 2 — which this lesson shows is more informative anyway."
      },
      {
        stem: "Why is scoring an entire corpus with a cross-encoder not merely expensive?",
        options: [
          "Cross-encoders cap the corpus size they accept",
          "Nothing precomputes, so cost is corpus × queries",
          "Accuracy degrades as the candidate set grows",
          "Scores become incomparable over large corpora"
        ],
        answer: 1,
        why: "An embedding is computed once per document and reused for every query thereafter; a cross-encoder has nothing to store because it reads query and document together. At 68 ms per pair, ten million documents is over eight days of compute for a single query. No hardware budget converts that into a request handler, which is why the two-stage split is forced rather than chosen."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Bi-encoders and cross-encoders",
    questions: [
      {
        level: "core",
        q: "What is the difference between a bi-encoder and a cross-encoder?",
        strong: "A strong answer links the cost difference and the accuracy difference to one cause.",
        answer: [
          {
            t: "p",
            text: "A bi-encoder embeds the document and the query separately and compares the two vectors. A cross-encoder takes the pair together and produces a score directly."
          },
          {
            t: "p",
            text: "The useful thing is that both the cost difference and the accuracy difference come from the same fact. Because the bi-encoder processes the document without knowing the query, it can do that work once and reuse it for every query forever — but it is comparing two summaries, each compressed without reference to the other. The cross-encoder reads both together and can attend across them, which is why it is more accurate and also why there is nothing to precompute."
          },
          {
            t: "p",
            text: "So the cost lands in different places. For the bi-encoder it is a one-off index build; for the cross-encoder it is per query, every query, scaling with how many documents you score."
          },
          {
            t: "p",
            text: "I measured about 68 ms per query-document pair against roughly two microseconds for a vector comparison — a factor of tens of thousands per document. Which is why a pipeline wants both: the cheap one to reduce a corpus to twenty candidates, the accurate one to order those."
          }
        ]
      },
      {
        level: "advanced",
        q: "How would you measure whether a reranker is affordable?",
        strong: "A strong answer measures a per-document coefficient, not a total.",
        answer: [
          {
            t: "p",
            text: "By measuring the per-document coefficient, and separating out the costs that do not scale."
          },
          {
            t: "p",
            text: "There are three different things in a retrieval timing: the one-off index build, a fixed per-query cost like encoding the query, and the part that grows with documents scored. Only the third one is what a reranking decision depends on, and it is the smallest part of a naive end-to-end measurement."
          },
          {
            t: "p",
            text: "Concretely, I timed a dense query at about 105 ms of which 104 was encoding the query and 0.08 was the actual search. Comparing that total against a full cross-encoder pass gave 29x, which looks survivable and is meaningless. The per-document ratio was 37,000x."
          },
          {
            t: "p",
            text: "The reason the coefficient matters is that it prices configurations you have not run. Knowing it is 68 ms per pair, I can say immediately what 10, 20 or 50 candidates cost and choose against a latency budget. An end-to-end slowdown figure tells me nothing about any of those."
          },
          {
            t: "p",
            text: "I have seen a team drop reranking after measuring a 30x slowdown over their whole corpus — which is not how a reranker is ever deployed. The measurement answered a question nobody was asking."
          }
        ]
      },
      {
        level: "core",
        q: "Why can a cross-encoder not be used as the only retriever?",
        strong: "A strong answer is about precomputation, not raw speed.",
        answer: [
          {
            t: "p",
            text: "Because there is nothing to precompute, so its cost is paid per query and scales with the number of documents scored."
          },
          {
            t: "p",
            text: "A bi-encoder embeds each document once, stores the vector, and reuses it for every query forever. The per-query work is then a dot product per document — I measured about two microseconds per document. A cross-encoder reads the query and the document together, which is what makes it accurate, and means the work cannot be done in advance."
          },
          {
            t: "p",
            text: "At roughly 68 ms per query-document pair, that is about three seconds to score 41 documents and over eight days to score ten million. Per query. So it is not an expensive option, it is an unavailable one past a very small corpus."
          },
          {
            t: "p",
            text: "Which is why the architecture is forced rather than chosen. You cannot afford the accurate model over everything and you should not trust the cheap one's final ordering — I measured dense scores for its top five spanning only 0.35, so it genuinely cannot separate close candidates. So the cheap model reduces a corpus to twenty candidates and the accurate one orders those."
          }
        ]
      }
    ]
  }
});
