EC.receiveLesson({
  id: "6.7",
  lede: "Reranking does exactly what it promises on the case it exists for: `Retry-After`'s relevant document sat at candidate rank **11** — outside the top five entirely — and the cross-encoder moved it to **rank 1**. It is not a free accuracy upgrade, though, and the measurement is blunt about it. On natural queries the same reranker took MRR from **0.964 down to 0.845**, demoting three relevant documents, one from rank 1 to rank **11**. More candidates did not help: `auth-reset` was demoted to third at fetch 5, 20 *and* 41. A cross-encoder is also a surface-similarity model, and being confident, it overrules a dense ranking that happened to be right.",
  objectives: [
    "Rerank a candidate set and show a promotion that only reranking could achieve",
    "Measure reranking on both query classes rather than in aggregate",
    "Identify and explain the queries it makes worse",
    "State the three things reranking can and cannot do",
    "Choose a candidate count against accuracy and latency"
  ],
  prerequisites: ["6.1", "6.2"],
  blocks: [
    { t: "h2", n: "01", id: "promote", text: "The case it exists for", sub: "Rank 11 to rank 1" },
    {
      kind: "flow",
      title: "Stage one had to fetch 20 for the document to be present at all",
      caption: "The case reranking exists for, and the detail that makes it work. **The relevant document was outside the top 5, so nothing could have promoted it if `fetch_k` had been 5** — a reranker reorders candidates and cannot conjure one. Which is the two-stage design working exactly as 5.1 described, and **the `fetch_k > k` rule arriving for the third time**: 5.1 derived it, 6.6 needed it for diversity, and here it is a precondition for reranking to help.",
      cols: 3,
      nodes: [
        { id: "f", label: "fetch 20 candidates", sub: "stage one, cheap", tone: "accent" },
        {
          id: "p",
          label: "The right document is at rank 14",
          sub: "present, but not in the top 5",
          tone: "warn"
        },
        { id: "r", label: "The reranker promotes it", sub: "stage two, expensive", tone: "good" },
        { id: "n", label: "With fetch_k=5 it was never there", sub: "nothing to promote", tone: "crit" },
        { id: "t", label: "fetch_k > k, for the third time", sub: "5.1, 6.6, and here", tone: "teal" }
      ],
      edges: [["f", "p"], ["p", "r"], ["n", "t"], ["r", "t"]],
      t: "diagram",
      id: "dg-6_7-01-1"
    },
    {
      t: "code",
      lang: "text",
      title: "Reranking 20 candidates (recorded earlier)",
      code: `query   : 'Retry-After'
relevant: api-limits

dense top 5 of its 20 candidates : ['api-idempotency', 'api-webhooks', 'bill-refund',
                                    'bill-cancel-order', 'auth-reset']
after cross-encoder rerank       : ['api-limits', 'api-idempotency', 'api-webhooks',
                                    'auth-signin-fail', 'ops-backup']`,
      caption: "The relevant document was at candidate rank **11** and is now first. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "code",
      lang: "python",
      title: "The second stage, without a model (executed)",
      code: `from ragkit import BY_ID, EXACT, NATURAL, PairScore, ids, make_store, score

store, pair = make_store(), PairScore()

def dense(q, k=5):
    return ids(store.similarity_search(q, k=k))

def rerank(q, found, k=5):
    s = pair.score([(q, BY_ID[i].page_content) for i in found])
    return [i for _, i in sorted(zip(s, found), key=lambda x: -x[0])][:k]

q = "dead-letter queue"
print(
    "first stage:",
    dense(q),
    "| right one at place",
    dense(q, 25).index("api-webhooks") + 1,
)
print("reranked   :", rerank(q, dense(q, 20)))
for title, f in (
    ("dense", dense),
    ("with stage two", lambda x: rerank(x, dense(x, 20))),
):
    print(f"{title:15} exact {score(f, EXACT)}   ordinary {score(f, NATURAL)}")`,
      out: `first stage: ['api-versioning', 'bill-tax', 'api-mtls', 'api-pagination', 'auth-session'] | right one at place 10
reranked   : ['api-webhooks', 'api-versioning', 'bill-tax', 'api-mtls', 'api-pagination']
dense           exact (0.75, 0.41)   ordinary (1.0, 1.0)
with stage two  exact (1.0, 1.0)   ordinary (1.0, 0.893)`,
      caption: "`PairScore` is a simple rule and no model. It repairs the exact terms and damages a few ordinary questions."
    },
    {
      t: "p",
      text: "This is the two-stage design working as 5.1 described. Stage one had to fetch 20 for the document to be present at all, and nothing could have promoted it if `fetch_k` had been 5 — which is the `fetch_k > k` rule from 6.6 arriving for the third time."
    },
    {
      t: "h2",
      n: "02",
      id: "measured",
      text: "Measured on both classes",
      sub: "And it is not an improvement"
    },
    {
      kind: "trace",
      title: "Reranking makes one class perfect and the other worse",
      caption: "**Exact-term queries go from 0.781 MRR to a perfect 1.000, and natural-language queries go from 0.964 down to 0.845.** So reranking is not an improvement — it is **a trade between query classes**, exactly like 6.5's weight sweep, and reported as a single average it would read as a small gain and hide both effects. Which is the reason 6.9 insists on reporting per class: an aggregate here would be the least informative number available.",
      left: "config",
      codeW: 190,
      vars: ["nat MRR", "nat R@5", "exact MRR", "exact R@5"],
      steps: [
        { code: "dense k=5", state: ["0.964", "1.000", "0.781", "0.875"], tone: "good" },
        {
          code: "dense 20 -> rerank 5",
          state: ["0.845", "0.929", "1.000", "1.000"],
          changed: [0, 2],
          tone: "violet",
          note: "a trade, not a gain"
        }
      ],
      t: "diagram",
      id: "dg-6_7-02-2"
    },
    {
      t: "table",
      head: ["config", "nat MRR", "nat R@5", "exact MRR", "exact R@5"],
      rows: [
        ["dense k=5", "**0.964**", "**1.000**", "0.781", "0.875"],
        ["dense 20 → rerank 5", "0.845", "0.929", "**1.000**", "**1.000**"]
      ]
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "It fixed one class and damaged the other",
      body: [
        {
          t: "p",
          text: "The exact-term class went to a perfect 1.000 on both metrics — exactly what was bought. The natural class fell from 0.964 to 0.845 on MRR and lost recall outright, from 1.000 to 0.929."
        },
        {
          t: "p",
          text: "An aggregate across both classes would show a small net change and hide two large opposite effects. This is 5.8's stratification rule doing real work: reporting one pooled number here would make a significant regression invisible."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "demote",
      text: "Where it goes wrong",
      sub: "Per query, which is the only way to see it"
    },
    {
      kind: "trace",
      title: "Where it goes wrong: the reranker demotes correct answers",
      caption: "Three natural-language queries where dense had the right document at rank 1 and **the reranker pushed it down** — one to rank 3, one to **rank 11**. The cross-encoder is more accurate on average and **its errors are not the same errors**, so swapping it in trades dense's failures for its own. Which is why §05's candidate-count dial matters: more candidates gives the reranker more room to be right **and more room to be wrong.**",
      left: "query",
      codeW: 210,
      vars: ["dense rank", "reranked rank"],
      steps: [
        { code: "'I forgot my password'", state: ["1", "3"], changed: [1], tone: "crit", note: "demoted" },
        {
          code: "'how long before I get signed out'",
          state: ["1", "11"],
          changed: [1],
          tone: "crit",
          note: "demoted hard"
        },
        { code: "'how long do you keep my information'", state: ["1", "demoted"], tone: "crit" }
      ],
      t: "diagram",
      id: "dg-6_7-03-3"
    },
    {
      t: "code",
      lang: "text",
      title: "Natural queries whose rank changed (recorded earlier)",
      code: `query                                   rel  dense  reranked
'I forgot my password'                  auth 1      3     <- demoted
'how long before I get signed out'      auth 1      11    <- demoted
'how long do you keep my information'   data 2      5     <- demoted`,
      caption: "Three demotions, none promoted. One went from rank 1 to rank 11. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "code",
      lang: "python",
      title: "Which questions got worse (executed)",
      code: `def place(found, good):
    return next((i for i, x in enumerate(found, 1) if x in good), None)

for q, good in NATURAL:
    a, b = place(dense(q, 20), good), place(rerank(q, dense(q, 20), 20), good)
    if a != b:
        print(f"{q:36} {a} -> {b}")`,
      out: `stop my plan renewing                1 -> 2
how long before I get signed out     1 -> 2
quit the free test period            1 -> 2`,
      caption: "Always print this list. The average does not show that a good answer was moved down."
    },
    {
      t: "code",
      lang: "text",
      title: "And more candidates do not help (recorded earlier)",
      code: `query   : 'I forgot my password'
relevant: auth-reset

dense top 5      : ['auth-reset', 'auth-signin-fail', ...]   -> auth-reset at rank 1
reranked from 5  : ['api-idempotency', 'auth-signin-fail', 'auth-reset', ...]  -> rank 3
reranked from 20 : ['api-idempotency', 'auth-signin-fail', 'auth-reset', ...]  -> rank 3
reranked from 41 : ['api-idempotency', 'auth-signin-fail', 'auth-reset', ...]  -> rank 3`,
      caption: "Identical at every candidate depth, including the entire corpus. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "callout",
      kind: "insight",
      title: "A cross-encoder reads the same mismatch dense did",
      body: [
        {
          t: "p",
          text: "Dense ranked `auth-reset` **first** and the cross-encoder pushed it to third — at fetch 5, 20 and 41 alike. More candidates changed nothing, because the candidate set was never the problem."
        },
        {
          t: "p",
          text: "The reason is that a cross-encoder is also a surface-similarity model, just a better-calibrated one. The relevant document says *“Credential recovery … signed recovery link”* and the query says *“forgot my password”* — 5.4's vocabulary mismatch. The cross-encoder reads that mismatch too, and because it is **confident** it overrules a dense ranking that happened to be right. Better calibration is not the same as better judgement."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "summary",
      text: "What reranking can and cannot do",
      sub: "Three statements"
    },
    {
      kind: "matrix",
      title: "Reranking is not monotonic",
      caption: "It does exactly what it promises on the case it exists for: `Retry-After`’s document sat at candidate rank **11**, outside the top five, and the cross-encoder moved it to **1**. But on another query it **demoted** the right answer from 1st to 3rd — at fetch 5, 20 and 41 alike, so fetching more does not fix it.",
      cols: ["dense rank", "after reranking"],
      rows: [
        "Retry-After — the win",
        "auth-reset at fetch 5",
        "auth-reset at fetch 20",
        "auth-reset at fetch 41"
      ],
      cells: [
        [{ text: "11 — outside top 5", tone: "crit" }, { text: "1", tone: "good" }],
        [{ text: "1", tone: "good" }, { text: "3 — demoted", tone: "crit" }],
        [{ text: "1", tone: "good" }, { text: "3 — demoted", tone: "crit" }],
        [{ text: "1", tone: "good" }, { text: "3 — demoted", tone: "crit" }]
      ],
      t: "diagram",
      id: "dg-6_7-04-0"
    },
    {
      t: "dl",
      items: [
        [
          "it can **promote** a document stage one misranked",
          "`Retry-After`: candidate rank 11 → 1. This is why you buy it."
        ],
        [
          "it can **demote** a document stage one got right",
          "`auth-reset`: rank 1 → 3, at every depth. This is why you measure it per query class."
        ],
        [
          "it can **never retrieve** one stage one missed",
          "Not in the candidate set means not in the output. 5.1's asymmetry, which no reranker repeals."
        ]
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "dial",
      text: "The candidate count is the dial",
      sub: "Accuracy and latency both scale with it"
    },
    {
      kind: "trace",
      title: "Accuracy stops at 20 and latency does not",
      caption: "**Exact-term MRR reaches 1.000 at `fetch=20` and stays there at 41, while latency goes from 1.479 s to 2.308 s** — so the last 21 candidates are pure cost. Latency grows roughly linearly, because **the cross-encoder scores every pair** — 6.1's per-document cost, now with a knob on it. And natural-language MRR is flat at 0.845 from 10 onward, so nothing in this sweep argues for going past 20.",
      left: "fetch",
      codeW: 120,
      vars: ["exact MRR", "nat MRR", "latency/query"],
      steps: [
        { code: "5", state: ["0.875", "0.857", "0.421 s"], tone: "good" },
        { code: "10", state: ["0.875", "0.845", "0.727 s"], tone: "accent" },
        {
          code: "20",
          state: ["1.000", "0.845", "1.479 s"],
          changed: [0],
          tone: "good",
          note: "the last gain"
        },
        { code: "41", state: ["1.000", "0.845", "2.308 s"], changed: [2], tone: "crit", note: "pure cost" }
      ],
      t: "diagram",
      id: "dg-6_7-05-4"
    },
    {
      t: "code",
      lang: "text",
      title: "Varying fetch (recorded earlier)",
      code: `fetch   exact MRR   nat MRR   latency per query
5       0.875       0.857     0.421 s
10      0.875       0.845     0.727 s
20      1.000       0.845     1.479 s
41      1.000       0.845     2.308 s`,
      caption: "Exact-term accuracy rises to a point; latency keeps rising. Natural MRR never recovers. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "p",
      text: "Latency grows roughly linearly with the candidate count, because the cross-encoder scores every pair — 6.1's per-document cost, now with a knob on it. The accuracy gain stops at 20 here, so 41 is pure cost."
    },
    {
      t: "callout",
      kind: "trap",
      title: "The natural column does not recover at any depth",
      body: [
        {
          t: "p",
          text: "Every fetch value leaves natural MRR below the 0.964 that dense alone achieved. So the fix for that regression is **not** a bigger candidate set — it is not reranking those queries at all."
        },
        {
          t: "p",
          text: "Which makes reranking a routing decision rather than a pipeline stage, the same conclusion 6.5 reached about fusion from a different direction. Both techniques help one query class and harm another, and in both cases the remedy is to decide per query rather than to tune a parameter."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "The same two stages as stock components (executed)",
      code: `from langchain_classic.retrievers import (
    ContextualCompressionRetriever,
)  # pip install langchain-classic
from langchain_classic.retrievers.document_compressors import CrossEncoderReranker

two_stage = ContextualCompressionRetriever(
    base_compressor=CrossEncoderReranker(model=PairScore(), top_n=3),
    base_retriever=store.as_retriever(search_kwargs={"k": 20}),
)
print(ids(two_stage.invoke("WebAuthn")))
# a real model:  HuggingFaceCrossEncoder(model_name="BAAI/bge-reranker-base") in place
# of PairScore()
# a service:     CohereRerank(model="...", top_n=3) from langchain_cohere in place of
# CrossEncoderReranker(...)`,
      out: "['auth-mfa', 'api-mtls', 'api-pagination']",
      caption: "`k=20` on the base retriever and `top_n=3` on the compressor — this section’s dial, as two arguments. `PairScore` fits because it implements `BaseCrossEncoder` from `langchain_core`."
    },
    {
      t: "p",
      text: "The naming is worth decoding, because it is the only confusing part: a reranker is a **document compressor** in this API, since it takes a list of documents and returns a shorter one. Which also means the two numbers above are not interchangeable — `k` is what the cross-encoder pays per query (6.1 measured ~68 ms a pair) and `top_n` is what the model reads. Raising `k` buys recall at a measured cost; raising `top_n` spends context budget instead (7.3)."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Rerank, then find what it broke",
      difficulty: "core",
      minutes: 32,
      body: [
        {
          t: "p",
          text: "Compare four strategies: no second stage, always, only for questions with a rare term, and only with a clear margin. Report for each one the two groups, the cost, and how many questions became worse."
        }
      ],
      requirements: ["Number of questions that got worse", "Cost in scored pairs", "Two rules for when to rerank"],
      hint: "Compare the place of the right document before and after, question by question.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# rerank only when it helps: a rule, a margin, and the check that nobody lost
from ragkit import PUBLIC, words

def rare(q):
    return any(
        0 < sum(w in words(d.page_content) for d in PUBLIC) <= 2
        and (any(c in w for c in "-.0123456789") or len(words(q)) <= 3)
        for w in words(q)
    )

def always(q):
    return rerank(q, dense(q, 20))

def routed(q):
    return rerank(q, dense(q, 20)) if rare(q) else dense(q)

def careful(
    q, margin=1.0
):  # the second stage must be clearly better to replace the first place
    found = dense(q, 20)
    s = dict(zip(found, pair.score([(q, BY_ID[i].page_content) for i in found])))
    best = max(found, key=s.get)
    return (
        [best, *[i for i in found if i != best]][:5]
        if s[best] - s[found[0]] >= margin
        else found[:5]
    )

print(f"{'':10} exact MRR  ordinary MRR  worse than dense  pairs per question")
for name, f in (
    ("dense", dense),
    ("always", always),
    ("routed", routed),
    ("careful", careful),
):
    pair.pairs = 0
    e, o = score(f, EXACT)[1], score(f, NATURAL)[1]
    n = pair.pairs / 22
    worse = sum(
        (place(f(q), g) or 99) > (place(dense(q), g) or 99) for q, g in EXACT + NATURAL
    )
    print(f"{name:10} {e:9.2f}  {o:12.2f}  {worse:16}  {n:18.1f}")`,
        out: `           exact MRR  ordinary MRR  worse than dense  pairs per question
dense           0.41          1.00                 0                 0.0
always          1.00          0.89                 3                20.0
routed          1.00          1.00                 0                 7.3
careful         1.00          1.00                 0                20.0`,
        notes: [
          {
            t: "p",
            text: "“Worse than dense” counts single questions. A change should have a small number there, even if the average rises."
          },
          {
            t: "p",
            text: "The route saves most of the cost, because ordinary questions never reach the second stage."
          },
          {
            t: "p",
            text: "The rule and the margin were written while looking at these questions, so confirm them with others."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the reranker that improved the benchmark and broke production",
      body: [
        {
          t: "p",
          text: "A team adds a cross-encoder reranker, sees their benchmark MRR rise, and ships. Support quality on common questions gets worse while the team's dashboard shows an improvement."
        },
        {
          t: "p",
          text: "Their benchmark over-represented precise, technical queries — the class where reranking gave a perfect 1.000 here. Real users mostly ask vaguely worded questions, which is the class where the same reranker cost 0.12 of MRR and pushed one relevant document from rank 1 to rank 11."
        },
        {
          t: "p",
          text: "What makes this specific failure hard to catch is that the reranker is not malfunctioning on those queries — it is confidently disagreeing. There is no error, no low score, no flag; the ordering is simply worse. The only detection is measuring per query class and comparing against the pipeline without the stage, which is also the only way to discover that the right answer is to route rather than to tune."
        }
      ]
    }
  ],
  takeaways: [
    "**Reranking promoted `Retry-After`'s relevant document from candidate rank 11 to rank 1.**",
    "**Which required fetching 20** — nothing could promote it from a candidate set of 5.",
    "**It fixed the exact-term class to 1.000 and damaged the natural class**: MRR 0.964 to 0.845.",
    "**And lost recall outright on natural queries**, 1.000 to 0.929.",
    "**Three natural queries were demoted and none promoted**, one from rank 1 to rank 11.",
    "**An aggregate across both classes hides two large opposite effects.**",
    "**More candidates do not fix a demotion** — `auth-reset` was third at fetch 5, 20 and 41 alike.",
    "**Because a cross-encoder is also a surface-similarity model**, just better calibrated.",
    "**It reads the same vocabulary mismatch dense did, and confidently overrules a correct ranking.**",
    "**Better calibration is not better judgement.**",
    "**It can promote a misranked document, demote a correct one, and never retrieve a missing one.**",
    "**Latency scales roughly linearly with candidate count**; accuracy stopped improving at 20, so 41 is pure cost.",
    "**The natural-query regression does not recover at any depth**, so reranking is a routing decision."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Reranking took exact-term MRR from 0.781 to 1.000 and natural MRR from 0.964 to 0.845. What should be reported?",
        options: [
          "The aggregate, as it reflects overall quality",
          "Both classes separately, since pooling hides them",
          "Only the improvement; the regression is noise",
          "An average weighted by query frequency"
        ],
        answer: 1,
        why: "Two large effects in opposite directions partly cancel when pooled, so an aggregate would suggest a modest improvement while concealing both a perfect fix and a real regression. Each is a decision someone needs to make knowingly, and in this case the right response is to route queries rather than accept either effect — a conclusion no pooled number would suggest."
      },
      {
        stem: "A relevant document ranked first by dense is demoted to third by the reranker at fetch 5, 20 and 41. What does the depth-independence tell you?",
        options: [
          "The candidate set is too small; use the corpus",
          "Depth was never the issue; it scores it lower",
          "The reranker is non-deterministic between runs",
          "It is a near-duplicate of a higher scorer"
        ],
        answer: 1,
        why: "If a bigger pool does not change the outcome, the missing-candidate explanation is ruled out: the model has seen the document at every depth and ranked it third each time. The cause is that a cross-encoder is also a surface-similarity model, so it reads the same vocabulary mismatch dense did — and being confident, it overrules a dense ranking that happened to be right."
      },
      {
        stem: "Which statement about reranking is false?",
        options: [
          "It can promote a document stage one misranked",
          "It can retrieve a document stage one missed",
          "It can demote a document stage one got right",
          "Its latency scales with the candidate count"
        ],
        answer: 1,
        why: "A reranker only reorders the candidate set it is given, so a document absent from that set cannot appear in the output — 5.1's asymmetry, which no reranker repeals. Raising the candidate count toward the corpus size blurs this in practice, but that is precisely the configuration the cost structure forbids: at 68 ms per pair, scoring a corpus is not available."
      },
      {
        stem: "Natural MRR stayed at 0.845 at every candidate depth, below dense's 0.964. What follows?",
        options: [
          "Raise the candidate count further still",
          "Do not rerank those queries at all",
          "Replace the reranker with a larger model",
          "Replace dense retrieval with the reranker"
        ],
        answer: 1,
        why: "A parameter that has no effect on a regression cannot be the remedy for it. Since the reranker helps one query class decisively and harms another at every setting, the decision has to be made per query rather than per pipeline — making reranking a routing decision. That is the same conclusion rank fusion reached in 6.5 from a different direction."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Cross-encoder reranking",
    questions: [
      {
        level: "core",
        q: "What does a reranker buy you?",
        strong: "A strong answer names the promotion case and the cost honestly.",
        answer: [
          {
            t: "p",
            text: "It reorders a candidate set with a much more accurate model than the one that fetched it, so it can rescue documents stage one ranked badly."
          },
          {
            t: "p",
            text: "The clearest case I measured: a query for an HTTP header name had its relevant document sitting at candidate rank 11, well outside the top five, and the cross-encoder moved it to rank 1. That is impossible without reranking, and it is also impossible if you fetch only five candidates — so fetch_k greater than k is a precondition, not a tuning choice."
          },
          {
            t: "p",
            text: "The cost is per query and scales with the candidate count, because the cross-encoder scores every query-document pair and has nothing to precompute. I measured roughly 68 ms per pair, so the candidate count is the dial that prices the stage."
          },
          {
            t: "p",
            text: "And I would not describe it as a free accuracy upgrade, because in my measurements it was not one. It fixed one query class perfectly and cost about 0.12 of MRR on another."
          }
        ]
      },
      {
        level: "advanced",
        q: "Can a reranker make retrieval worse?",
        strong: "A strong answer has a measured demotion and the reason.",
        answer: [
          {
            t: "p",
            text: "Yes, and I think this is underappreciated. On natural-language queries a cross-encoder took my MRR from 0.964 down to 0.845, and it cost recall outright — 1.000 to 0.929."
          },
          {
            t: "p",
            text: "Looking per query, three relevant documents were demoted and none promoted. One went from dense rank 1 to reranked rank 11."
          },
          {
            t: "p",
            text: "The informative part is that more candidates did not help. For the clearest case, dense had the relevant document at rank 1 and the reranker put it third at fetch 5, at fetch 20, and at the entire corpus. So the candidate set was never the problem — the model has seen that document at every depth and scored it lower every time."
          },
          {
            t: "p",
            text: "The reason is that a cross-encoder is also a surface-similarity model, just a better-calibrated one. The query said 'forgot my password' and the document said 'credential recovery, signed recovery link' — a vocabulary mismatch. Dense happened to bridge it; the cross-encoder read the same mismatch and, being confident, overruled a ranking that was right. Better calibration is not better judgement."
          },
          {
            t: "p",
            text: "So I treat reranking as a routing decision rather than a pipeline stage, measure it per query class against the pipeline without it, and never report a pooled number — because two large opposite effects partly cancel and the regression disappears."
          }
        ]
      },
      {
        level: "core",
        q: "How would you choose the candidate count for a reranker?",
        strong: "A strong answer measures both accuracy and latency, and knows where each stops.",
        answer: [
          {
            t: "p",
            text: "By sweeping it and watching two curves — accuracy, which plateaus, and latency, which does not."
          },
          {
            t: "p",
            text: "On my measurements exact-term MRR went 0.875 at fetch 5 and 10, then 1.000 at 20 and stayed there at 41. Latency went 0.42, 0.73, 1.48 and 2.31 seconds, roughly linear, because the cross-encoder scores every pair. So 20 was the answer and 41 was a second of extra latency per query for no accuracy at all."
          },
          {
            t: "p",
            text: "The reason to sweep rather than reason about it is that the plateau depends on how badly stage one misranks things. My best case was a document at candidate rank 11 being promoted to rank 1 — so fetch had to exceed 11 for that query to work, and there is no way to know that number in advance."
          },
          {
            t: "p",
            text: "One thing the sweep will not fix: the natural-query regression stayed at 0.845 at every depth, below the 0.964 dense achieved alone. A parameter that has no effect on a regression is not the remedy for it, so that part is a routing decision — do not rerank those queries."
          },
          {
            t: "p",
            text: "And if latency is tight, the cheaper lever is a narrowing stage in front of the reranker rather than a smaller fetch. Cutting 20 candidates to 8 with a few dot products saved me about 0.8 seconds without giving up the wide initial fetch."
          }
        ]
      }
    ]
  }
});
