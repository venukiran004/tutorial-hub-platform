EC.receiveLesson({
  id: "5.8",
  lede: "Measured on natural questions the baseline looks finished: **Recall@5 = 1.000, MRR = 0.964, NDCG@5 = 0.974**. Two things are wrong with that conclusion. First, the P@5 of 0.214 is **at ceiling**, not failing — 13 of the 14 queries have exactly one relevant document, so 0.2 is the maximum achievable and the metric cannot move. Second, change the query style and it collapses: on rare exact terms, `Retry-After` is **not found at all** in the top five and `WebAuthn` ranks fourth. These are not obscure queries — they are what an engineer types when they already know the term. That gap, plus four near-duplicate cancellation documents filling the slots, is the entire problem list for module 6.",
  objectives: [
    "Measure a baseline across four metrics and read them honestly",
    "Recognise a metric at ceiling and say why it cannot show improvement",
    "Demonstrate that the baseline collapses on a different query style",
    "Show how near-duplicates consume the candidate slots",
    "Derive the module 6 problem list from measurements rather than from a list of techniques"
  ],
  prerequisites: ["5.7", "5.1"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "baseline",
      text: "The baseline, measured",
      sub: "And one of the numbers is lying"
    },
    {
      kind: "matrix",
      title: "The baseline looks finished, and two things are wrong with that",
      caption: "Recall@5 of 1.000 and MRR of 0.964 on natural questions. But **P@5 of 0.214 is at its arithmetic ceiling**, not failing — 13 of 14 queries have exactly one relevant document, so 1/5 is the maximum achievable. A metric that cannot move is not evidence.",
      cols: ["measured", "what it actually tells you"],
      rows: ["Recall@5", "MRR", "NDCG@5", "P@5"],
      cells: [
        [{ text: "1.000", tone: "good" }, "the relevant doc is always in the top 5"],
        [{ text: "0.964", tone: "good" }, "and nearly always first"],
        [{ text: "0.974", tone: "good" }, "the ranking is good"],
        [{ text: "0.214", tone: "crit" }, { text: "AT CEILING — cannot move", tone: "crit" }]
      ],
      t: "diagram",
      id: "dg-5_8-01-0"
    },
    {
      t: "code",
      lang: "text",
      title: "14 natural queries, k=5 (recorded earlier)",
      code: "Recall@5 = 1.000   P@5 = 0.214   MRR = 0.964   NDCG@5 = 0.974",
      caption: "Three of these are genuinely good. One is at ceiling. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "callout",
      kind: "trap",
      title: "P@5 = 0.214 is at ceiling, not failing",
      body: [
        {
          t: "p",
          text: "13 of the 14 queries have exactly **one** relevant document. With k=5, a perfect retriever puts that document in the top five and the other four slots are necessarily non-relevant — so the maximum possible P@5 for those queries is 0.2. The measured 0.214 is essentially perfect."
        },
        {
          t: "p",
          text: "Reporting it as a weak spot would send you optimising a number that physically cannot improve. The general lesson is that a metric's range depends on the labelled data, not just on the system, and a metric that cannot move is worse than no metric — it generates work. 6.9 is about choosing metrics that can."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "collapse",
      text: "The same retriever, different query style",
      sub: "And it does not hold up"
    },
    {
      kind: "trace",
      title: "A dense embedding has no notion of an exact match",
      caption: "Recall@5 is 0.875 and MRR 0.781 — respectable, and the per-query column shows where it comes apart. `mTLS` and `SAML 2.0` land at reciprocal rank 1.00. **`WebAuthn` lands at 0.25**, with the top hit an unrelated webhook document. The reason is structural: **`Retry-After` is semantically close to a great deal of API documentation**, so the relevant document has no particular advantage — and the one signal that would settle it, *this document literally contains that string*, **is not available to a similarity score.**",
      left: "query",
      codeW: 150,
      vars: ["reciprocal rank", "top hit"],
      steps: [
        { code: "mTLS", state: ["1.00", "api-mtls"], tone: "good" },
        { code: "SAML 2.0", state: ["1.00", "auth-sso"], tone: "good" },
        {
          code: "WebAuthn",
          state: ["0.25", "intg-webhook-..."],
          changed: [0, 1],
          tone: "crit",
          note: "no exact-match signal"
        },
        { code: "overall", state: ["MRR 0.781", "recall@5 0.875"], tone: "accent" }
      ],
      t: "diagram",
      id: "dg-5_8-02-1"
    },
    {
      t: "code",
      lang: "text",
      title: "8 rare exact terms, each in exactly one document (recorded earlier)",
      code: `Recall@5 = 0.875   MRR = 0.781

query                rr     top 3
mTLS                 1.00   ['api-mtls', 'user-groups', 'api-limits']
SAML 2.0             1.00   ['auth-sso', 'auth-mfa', 'api-mtls']
WebAuthn             0.25   ['intg-webhook-out', 'api-auth', 'intg-oauth']
Retry-After          0.00   ['api-idempotency', 'api-webhooks', 'bill-refund']
dead-letter queue    1.00   ['api-webhooks', 'api-idempotency', 'ops-maintenance']
Idempotency-Key      1.00   ['api-idempotency', 'auth-sso', 'intg-webhook-out']
reverse charge       1.00   ['bill-tax', 'bill-seats', 'bill-cancel-trial']
API-Version          1.00   ['api-versioning', 'api-auth', 'intg-oauth']`,
      caption: "`Retry-After` scores 0.00 — the document containing it is nowhere in the top five. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "code",
      lang: "python",
      title: "The same comparison without a model (executed)",
      code: `from ragkit import EXACT, NATURAL, PUBLIC, ids, make_store, score

store = make_store()

def dense(q, k=5):
    return ids(store.similarity_search(q, k=k))

for title, queries in (("ordinary questions", NATURAL), ("exact terms", EXACT)):
    r, m = score(dense, queries)
    print(f"{title:20} recall@5 {r:.3f}   MRR {m:.3f}")
for q, good in EXACT:
    got = dense(q)
    rank = next((i for i, x in enumerate(got, 1) if x in good), None)
    print(f"  {q:18} rank {rank or '-':2}  {got[:3]}")`,
      out: `ordinary questions   recall@5 1.000   MRR 1.000
exact terms          recall@5 0.750   MRR 0.410
  mTLS               rank  2  ['api-versioning', 'api-mtls', 'bill-tax']
  SAML 2.0           rank  5  ['api-auth', 'api-pagination', 'api-mtls']
  WebAuthn           rank  4  ['api-mtls', 'api-pagination', 'api-auth']
  Retry-After        rank  1  ['api-limits', 'bill-overage', 'ops-status']
  dead-letter queue  rank -   ['api-versioning', 'bill-tax', 'api-mtls']
  Idempotency-Key    rank -   ['api-auth', 'api-pagination', 'api-limits']
  reverse charge     rank  1  ['bill-tax', 'api-mtls', 'api-pagination']
  API-Version        rank  3  ['api-auth', 'data-retention', 'api-versioning']`,
      caption: "The same picture: good for ordinary questions, unreliable for exact terms. The stand-in was built to behave like this, so it confirms nothing about a real model."
    },
    {
      t: "p",
      text: "A dense embedding has **no notion of an exact match**. `Retry-After` is semantically close to a great deal of API documentation, so the relevant document has no particular advantage over its neighbours, and the one signal that would settle it — *this document literally contains that string* — is not available to a similarity score. That is the argument for BM25 in 6.3, derived rather than asserted."
    },
    {
      t: "h2",
      n: "03",
      id: "dupes",
      text: "Near-duplicates fill the slots",
      sub: "A precision problem, not a recall one"
    },
    {
      kind: "trace",
      title: "Four slots, three of them the same document with a different id",
      caption: "*\"I ordered the wrong thing and want to stop it\"* retrieves `bill-cancel-order`, `bill-cancel-sub`, `ops-cancel-report` and `bill-cancel-trial`. **The right answer is first — and three of the four slots are spent on documents about cancelling something else.** So the precision metric looks fine, the answer is probably fine, and **the context budget is three-quarters wasted on near-duplicates**, which is what 6.6's MMR exists to fix.",
      left: "query",
      codeW: 190,
      vars: ["top 4"],
      steps: [
        {
          code: "'...want to stop it'",
          state: ["cancel-order, cancel-sub, cancel-report, cancel-trial"],
          tone: "crit"
        },
        {
          code: "'stop my plan renewing'",
          state: ["cancel-sub, cancel-trial, overage, cancel-report"],
          tone: "crit"
        },
        { code: "right answer first", state: ["both times"], tone: "good" },
        {
          code: "slots wasted on near-duplicates",
          state: ["3 of 4"],
          changed: [0],
          tone: "crit",
          note: "6.6 fixes this"
        }
      ],
      t: "diagram",
      id: "dg-5_8-03-2"
    },
    {
      t: "code",
      lang: "text",
      title: "Four documents about cancelling things (recorded earlier)",
      code: `'I ordered the wrong thing and want to stop it'
  top 4: ['bill-cancel-order', 'bill-cancel-sub', 'ops-cancel-report', 'bill-cancel-trial']
'stop my plan renewing'
  top 4: ['bill-cancel-sub', 'bill-cancel-trial', 'bill-overage', 'ops-cancel-report']`,
      caption: "The right document ranks first both times, and the rest of the slots are near-duplicates. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "code",
      lang: "python",
      title: "Near-duplicates (executed)",
      code: `for q in ("I ordered the wrong thing and want to stop it", "stop my plan renewing"):
    print(q, "->", dense(q, 4))`,
      out: `I ordered the wrong thing and want to stop it -> ['bill-cancel-order', 'bill-cancel-sub', 'bill-cancel-trial', 'ops-cancel-report']
stop my plan renewing -> ['bill-cancel-sub', 'bill-overage', 'bill-cancel-trial', 'bill-refund']`,
      caption: "The right document is first, and three more about cancelling or billing follow."
    },
    {
      t: "callout",
      kind: "insight",
      title: "The ranking is right and the context is bad",
      body: [
        {
          t: "p",
          text: "Both queries put the correct document first, so recall and MRR are perfect and nothing in the metrics suggests a problem. What reaches the model is four plausible cancellation procedures that answer **different** questions, and it has to pick."
        },
        {
          t: "p",
          text: "That is a precision problem — specifically a diversity problem, which is what MMR (6.6) and reranking (6.7) address. It is also a reminder that retrieval metrics score the ranking, not the context: a perfect MRR is compatible with a context window full of near-identical distractors."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "list",
      text: "The problem list for module 6",
      sub: "Every item measured, not assumed"
    },
    {
      kind: "matrix",
      title: "Six problems, each from a measurement rather than a syllabus",
      caption: "**Each row came from a measurement in this module rather than from a list of techniques to cover**, and that ordering matters: **module 6 is not a tour of retrieval methods, it is six specific repairs to a baseline whose failures you have now seen.** The last row is the one that shapes how you will read the next module — P@5 is already at ceiling, so a metric that cannot show improvement is itself one of the six problems.",
      cols: ["Why the baseline has it", "Fixed in"],
      rows: [
        "Rare exact terms missed",
        "Scales cannot be mixed",
        "Near-duplicates fill slots",
        "The cheap ranker is rough",
        "Nothing abstains",
        "P@5 is at ceiling"
      ],
      cells: [
        [{ text: "dense similarity has no exact match", tone: "crit" }, "BM25 (6.3)"],
        ["dense and sparse scores are incomparable", "RRF (6.5)"],
        [{ text: "no diversity in the ranking", tone: "crit" }, "MMR (6.6)"],
        ["order within the candidates is unreliable", "reranking (6.7)"],
        [{ text: "nothing abstains", tone: "crit" }, "a score threshold (7.1)"],
        [{ text: "the metric cannot show improvement", tone: "violet" }, "metric choice (6.9)"]
      ],
      t: "diagram",
      id: "dg-5_8-04-3"
    },
    {
      t: "table",
      head: ["Problem", "Why the baseline has it", "Where it is addressed"],
      rows: [
        ["rare exact terms are missed", "dense similarity has no notion of an exact match", "BM25 (6.3)"],
        ["different scales cannot be mixed", "dense and sparse scores are incomparable", "RRF (6.5)"],
        ["near-duplicates fill the slots", "no diversity in the ranking", "MMR (6.6)"],
        ["the cheap ranker is approximate", "order within the candidates is unreliable", "reranking (6.7)"],
        ["no answer is still an answer", "nothing abstains", "a score threshold (7.1)"],
        ["P@5 is at ceiling", "the metric cannot show improvement", "metric choice (6.9)"]
      ]
    },
    {
      t: "p",
      text: "Each row came from a measurement in this module rather than from a list of techniques to cover. That ordering matters: module 6 is not a tour of retrieval methods, it is six specific repairs to a baseline whose failures you have now seen."
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Measure the baseline and derive the problem list",
      difficulty: "advanced",
      minutes: 32,
      body: [
        {
          t: "p",
          text: "Write a report for the baseline: recall and MRR for each group of questions, the worst questions by name, and a gate that fails if one group becomes worse. Show that the gate notices a broken retriever."
        }
      ],
      requirements: [
        "Groups, not only the average",
        "The worst questions by name",
        "A gate for each group",
        "The highest possible precision@5"
      ],
      hint: "Store one row per question. All numbers come from the rows.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a baseline report that shows the weak group, not only the average, and that can fail
# a build
from collections import defaultdict

CASES = [(q, good, "ordinary") for q, good in NATURAL] + [
    (q, good, "exact term") for q, good in EXACT
]

def evaluate(search, k=5):
    rows = defaultdict(list)
    for q, good, group in CASES:
        got = search(q)[:k]
        rr = next((1 / i for i, x in enumerate(got, 1) if x in good), 0)
        rows[group].append(
            {"q": q, "recall": len(good & set(got)) / len(good), "rr": rr}
        )
    return rows

def mean(rows, key):
    return sum(r[key] for r in rows) / len(rows)

base = evaluate(dense)
everything = [r for rows in base.values() for r in rows]
print(
    f"{'all':11} recall {mean(everything, 'recall'):.2f}  MRR {mean(everything, 'rr'):.2f}"
)
for g, rows in base.items():
    print(
        f"{g:11} recall {mean(rows, 'recall'):.2f}  MRR {mean(rows, 'rr'):.2f}  worst: {[r['q'] for r in sorted(rows, key=lambda r: r['rr'])[:2] if r['rr'] < 1]}"
    )

def gate(new, old, allowed=0.02):
    return [
        f"{g}: {mean(old[g], 'rr'):.2f} -> {mean(new[g], 'rr'):.2f}"
        for g in old
        if mean(new[g], "rr") < mean(old[g], "rr") - allowed
    ]

def reverse(q):
    return dense(q)[::-1]

print("same retriever   :", gate(evaluate(dense), base) or "passes")
print("broken retriever :", gate(evaluate(reverse), base))
p_max = sum(min(len(good), 5) / 5 for _, good, _ in CASES) / len(CASES)
print(f"precision@5 can reach {p_max:.2f} at most on these labels")`,
        out: `all         recall 0.91  MRR 0.79
ordinary    recall 1.00  MRR 1.00  worst: []
exact term  recall 0.75  MRR 0.41  worst: ['dead-letter queue', 'Idempotency-Key']
same retriever   : passes
broken retriever : ['ordinary: 1.00 -> 0.20', 'exact term: 0.41 -> 0.31']
precision@5 can reach 0.21 at most on these labels`,
        notes: [
          {
            t: "p",
            text: "The average hides the weak group. Report each group and name the worst questions."
          },
          {
            t: "p",
            text: "The gate compares groups. A change that helps one group and hurts another does not pass unnoticed."
          },
          { t: "p", text: "The last line is the ceiling of 6.9: do not work on a number that cannot rise." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the retrieval system that scored 0.96 and frustrated its users",
      body: [
        {
          t: "p",
          text: "A team reports MRR 0.96 on their evaluation set and ships. Support tickets arrive saying search “doesn't work”. The evaluation set was written by the team, from the documentation, in the documentation's vocabulary."
        },
        {
          t: "p",
          text: "Users are typing product names, error codes and header names — the rare-exact-term class, where this lesson measured the same retriever dropping to MRR 0.781 with one query finding nothing at all in the top five. The evaluation was not wrong, it was unrepresentative, and it measured the one query style the system handles well."
        },
        {
          t: "p",
          text: "The fix to the process rather than the system is to stratify the evaluation set by query style and report each stratum separately, never pooled. An aggregate number hides a collapse in one class, and the classes that collapse are usually the ones real users produce — because users do not know the documentation's vocabulary. 6.9 makes this an explicit design rule for evaluation sets."
        }
      ]
    }
  ],
  takeaways: [
    "**Baseline on natural queries: Recall@5 = 1.000, MRR = 0.964, NDCG@5 = 0.974.**",
    "**P@5 = 0.214 is at ceiling** — 13 of 14 queries have one relevant document, so 0.2 is the maximum.",
    "**A metric that cannot move is worse than no metric**, because it generates work.",
    "**A metric's range depends on the labelled data, not only on the system.**",
    "**On rare exact terms the same retriever collapses**: Recall@5 = 0.875, MRR = 0.781.",
    "**`Retry-After` scores 0.00** — not in the top five at all — and `WebAuthn` ranks fourth.",
    "**A dense embedding has no notion of an exact match**, so ‘contains this string’ is a signal it cannot use.",
    "**Which is the argument for BM25, derived rather than asserted.**",
    "**Near-duplicates fill the slots while MRR stays perfect** — four cancellation procedures for one question.",
    "**Retrieval metrics score the ranking, not the context.**",
    "**Stratify evaluation sets by query style and report each stratum separately** — an aggregate hides a collapse.",
    "**Every item on module 6's problem list came from a measurement here**, not from a list of techniques."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A baseline reports P@5 = 0.214 where 13 of 14 queries have exactly one relevant document. How should that be read?",
        options: [
          "Precision is the weak spot to optimise first",
          "It is at ceiling: the maximum is 0.2 there",
          "The labels are incomplete; judge more pairs",
          "k should be cut to 1 to raise precision"
        ],
        answer: 1,
        why: "With one relevant document and k=5, a perfect retriever still fills four slots with non-relevant documents, so 0.2 is the arithmetic maximum. Treating 0.214 as a failure sends you optimising a number that physically cannot move, which is worse than having no metric because it generates work. A metric's range is a property of the labelled data as much as of the system."
      },
      {
        stem: "Why does dense retrieval fail on a query like “Retry-After”?",
        options: [
          "The term is too short to embed meaningfully",
          "Similarity has no notion of an exact match",
          "Header names are stripped during tokenisation",
          "The document containing it was not indexed"
        ],
        answer: 1,
        why: "The term is semantically close to a lot of API documentation, so the one document that actually contains it has no particular advantage over its neighbours on a similarity measure. The decisive signal — literal presence of a rare string — is exactly what an embedding discards and what a lexical scorer like BM25 is built on. That is why hybrid retrieval exists."
      },
      {
        stem: "Two queries each rank the correct document first, and the remaining slots are near-duplicates answering different questions. What kind of problem is this?",
        options: [
          "A recall problem, as relevant documents are missing",
          "Precision and diversity, which metrics do not score",
          "A chunking problem caused by over-splitting",
          "Not a problem at all, since MRR is perfect"
        ],
        answer: 1,
        why: "Recall and MRR are both perfect because the right document is first, and nothing in the metrics indicates trouble. But the model receives four plausible cancellation procedures for different situations and must choose between them, which is a diversity failure in the candidate set. MMR and reranking address it; the metrics as configured cannot see it."
      },
      {
        stem: "A team evaluates retrieval at MRR 0.96 and users complain search is broken. What went wrong with the evaluation?",
        options: [
          "MRR was the wrong metric; NDCG was needed",
          "The queries used the documentation's vocabulary",
          "The evaluation set was simply too small",
          "Retrieval degraded after deployment"
        ],
        answer: 1,
        why: "Queries written by the team from the docs share the docs' vocabulary, which is the easy case for dense retrieval. Real users type product names, error codes and header names — the class where the same retriever here dropped to MRR 0.781 with one query returning nothing relevant at all. The remedy is stratifying by query style and reporting strata separately, since an aggregate conceals a collapse in one class."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Baselines and honest measurement",
    questions: [
      {
        level: "core",
        q: "You measure retrieval at Recall 1.0 and MRR 0.96. Are you done?",
        strong: "A strong answer questions the query set before believing the number.",
        answer: [
          {
            t: "p",
            text: "No, and the first thing I would question is the query set rather than the number."
          },
          {
            t: "p",
            text: "I measured exactly that on a small corpus — Recall@5 of 1.0, MRR 0.964, NDCG 0.974 on natural questions. Then I ran the same retriever on rare exact terms, the kind of thing an engineer types when they already know what they are looking for: header names, protocol names, error codes. Recall dropped to 0.875 and MRR to 0.781, and one query, 'Retry-After', did not retrieve the relevant document anywhere in the top five."
          },
          {
            t: "p",
            text: "So the aggregate was hiding a collapse in a whole query class. That is a very common failure, because evaluation sets tend to get written by the team from the documentation, in the documentation's vocabulary — which is the easy case. The fix is to stratify by query style and report each stratum separately, never pooled."
          },
          {
            t: "p",
            text: "I would also check whether any of my metrics is at ceiling. My P@5 was 0.214, which looks poor and is actually near-perfect: thirteen of fourteen queries had exactly one relevant document, so with k=5 the maximum possible is 0.2. Reporting that as a weakness would have sent someone optimising a number that physically cannot move."
          }
        ]
      },
      {
        level: "advanced",
        q: "How do you decide which retrieval improvements to invest in?",
        strong: "A strong answer derives the list from measurements of its own baseline.",
        answer: [
          {
            t: "p",
            text: "I build a baseline, measure it against a stratified query set, and let the failures tell me what to fix. Not from a list of techniques, because then you end up implementing hybrid search and reranking because they are the known moves rather than because they address something you observed."
          },
          {
            t: "p",
            text: "On the baseline I measured, that produced a specific list. Rare exact terms were missed, because a dense embedding has no notion of a literal match — that is the argument for a lexical retriever. Dense and sparse scores are on incomparable scales, so combining them needs rank fusion rather than score addition. Near-duplicates filled the candidate slots, which needs diversity selection."
          },
          {
            t: "p",
            text: "The near-duplicate one is the most instructive, because the metrics were perfect. Two cancellation queries each ranked the right document first, so recall and MRR said everything was fine, and the model still received four plausible cancellation procedures for four different situations and had to pick. Retrieval metrics score the ranking, not the quality of the context."
          },
          {
            t: "p",
            text: "And one item on the list was about the measurement rather than the system: a metric at ceiling that could not show improvement, which needed replacing before any of the other work could be evaluated. I would sequence that first, because otherwise you cannot tell whether the rest of it helped."
          }
        ]
      },
      {
        level: "core",
        q: "How would you build an evaluation set for a retrieval system?",
        strong: "A strong answer stratifies by query style and explains the trap.",
        answer: [
          {
            t: "p",
            text: "Stratified by query style, with each stratum reported separately and never pooled into one number."
          },
          {
            t: "p",
            text: "The trap is that evaluation sets get written by the team, from the documentation, and therefore in the documentation's vocabulary — which is the single easiest case for dense retrieval. I measured a baseline at MRR 0.964 on queries like that, and the same retriever at 0.781 on rare exact terms, with one query failing to retrieve the relevant document anywhere in the top five. An aggregate across both would have hidden that completely."
          },
          {
            t: "p",
            text: "So the strata I would want are: natural questions phrased the way a user would phrase them, exact terms where the user already knows the name, queries whose relevant document uses entirely different vocabulary, and near-duplicate cases where several documents are plausible and one is right."
          },
          {
            t: "p",
            text: "I would also check each metric's achievable range against the labels before reporting it. My P@5 was 0.214, which reads as poor and was near-perfect — thirteen of fourteen queries had exactly one relevant document, so 0.2 was the arithmetic maximum. A metric that cannot move is worse than no metric, because it generates work that cannot succeed, and someone will be assigned that work."
          }
        ]
      }
    ]
  }
});
