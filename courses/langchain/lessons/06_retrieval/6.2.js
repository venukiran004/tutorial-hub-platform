EC.receiveLesson({
  id: "6.2",
  lede: "There is no cleverness inside a vector search. Computing cosine by hand in a Python loop reproduces the library's ranking to within **8.3 × 10⁻⁸** — float32 rounding — the only difference being that the library's loop is written in C. Worth doing once, because it also bounds what tuning can achieve: there are no hyperparameters in a dot product. And it exposes the behaviour that matters more than any accuracy number. A similarity search **always returns k results**. Asked for the airspeed velocity of an unladen swallow, this corpus returns a document about rate limits at 0.1279 — while a genuinely failed retrieval scores **0.4445**. The failure outscores the correct non-answer.",
  objectives: [
    "Implement cosine similarity and verify it against the library",
    "Measure the dense baseline on two query classes",
    "Name the three failure classes with a worked case for each",
    "Explain why a similarity score is not a confidence",
    "Say what a retriever does when nothing in the corpus is relevant"
  ],
  prerequisites: ["5.4", "6.1"],
  blocks: [
    { t: "h2", n: "01", id: "scratch", text: "Cosine, by hand", sub: "And it matches to float noise" },
    {
      kind: "steps",
      title: "There is no cleverness inside a vector search",
      caption: "Computing cosine by hand in a Python loop reproduced the library's ranking to within **8.3 × 10⁻⁸** — float32 rounding. The only difference is that the library's loop is written in C, which is a performance fact and not a conceptual one.",
      items: [
        {
          label: "normalise both vectors",
          desc: "so the dot product IS the cosine",
          tone: "accent",
          code: "numpy"
        },
        {
          label: "dot the query against every document",
          desc: "one multiply-add per dimension, 384 of them",
          tone: "good",
          code: "a loop"
        },
        {
          label: "sort descending, take k",
          desc: "and k results always come back, however irrelevant",
          tone: "warn",
          code: "argsort"
        },
        {
          label: "the ranking matched to 8.3e-08",
          desc: "float32 rounding — so the library adds speed, not insight",
          tone: "good",
          code: "verified"
        }
      ],
      t: "diagram",
      id: "dg-6_2-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "The whole of a vector search (recorded earlier)",
      code: `mine = []
for i, t in enumerate(TXT):
    d = EMB[i]
    num = sum(float(a) * float(b) for a, b in zip(v, d))
    den = (math.sqrt(sum(float(a) * a for a in v))
           * math.sqrt(sum(float(b) * b for b in d)))
    mine.append(num / den)`,
      out: `  top 3 by hand-written cosine:
    api-limits           0.463018
    bill-cancel-sub      0.333873
    bill-overage         0.284438
  max absolute difference from the library: 8.28e-08`,
      caption: "`8.28e-08` is float32 rounding. The ranking is identical. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "code",
      lang: "python",
      title: "The same by hand, against the library (executed)",
      code: `import math
from ragkit import EXACT, NATURAL, PUBLIC, UNANSWERABLE, Meaning, ids, make_store, score

e, store, q = (
    Meaning(),
    make_store(),
    "how many calls can I make before being throttled",
)
v = e.embed_query(q)

def cosine(x, y):
    return sum(a * b for a, b in zip(x, y)) / (
        math.sqrt(sum(a * a for a in x)) * math.sqrt(sum(b * b for b in y))
    )

mine = sorted(
    ((cosine(v, e.embed_query(d.page_content)), d.id) for d in PUBLIC), reverse=True
)
theirs = store.similarity_search_with_score(q, k=len(PUBLIC))
for s, i in mine[:3]:
    print(f"{i:16} {s:.4f}")
print(
    "largest difference from the library:",
    f"{max(abs(a - b) for (a, _), (_, b) in zip(mine, theirs)):.0e}",
    "| same first three:",
    [i for _, i in mine[:3]] == [d.id for d, _ in theirs[:3]],
)`,
      out: `api-limits       0.8193
bill-overage     0.5091
data-deletion    0.2866
largest difference from the library: 0e+00 | same first three: True`,
      caption: "A loop, a division and a sort. There is nothing else inside."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Worth doing once",
      body: [
        {
          t: "p",
          text: "A vector search is a dot product, a division and a sort. Knowing that concretely changes how you debug one: when retrieval misbehaves the cause is in the embeddings, the normalisation or the candidate set, because there is nowhere else for it to hide."
        },
        {
          t: "p",
          text: "It also sets the right expectation about tuning. There are no hyperparameters in this computation, so when dense retrieval fails on a query class, no amount of configuring it will help — the fix has to introduce a different signal. That is what 6.3 through 6.7 are."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "baseline",
      text: "The baseline on two query classes",
      sub: "And the gap between them"
    },
    {
      kind: "matrix",
      title: "Three query classes, three different mechanisms failing",
      caption: "The baseline fails for **three structurally different reasons**, which is why module 6 needs more than one repair. `Retry-After` returns three documents plausibly about API behaviour and **none containing the header** — the decisive signal is lexical and dense has none. `I forgot my password` works **by luck**, at only 0.3064, because the model happens to bridge *password* and *credential recovery*. And the near-duplicate case gets the right answer first with three near-identical documents behind it.",
      cols: ["What happens", "Why"],
      rows: ["Exact terms", "Vocabulary mismatch", "Near-duplicate competition"],
      cells: [
        [{ text: "none of the top 3 contains the header", tone: "crit" }, "the signal is lexical"],
        [{ text: "right, at 0.3064", tone: "warn" }, "it happens to bridge the words"],
        [{ text: "right first, 3 near-identical behind", tone: "warn" }, "no diversity in the ranking"]
      ],
      t: "diagram",
      id: "dg-6_2-02-1"
    },
    {
      t: "code",
      lang: "text",
      title: "The same retriever, measured twice (recorded earlier)",
      code: `natural queries : R@5 1.000  MRR 0.964  NDCG 0.974
exact terms     : R@5 0.875  MRR 0.781  NDCG 0.804`,
      caption: "One retriever, two very different verdicts. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    { t: "h3", text: "The three failure classes" },
    {
      t: "dl",
      items: [
        [
          "exact terms",
          "`Retry-After` returns `api-idempotency` (0.4445), `api-webhooks`, `bill-refund` — all plausibly about API behaviour, none containing the header. The decisive signal is literal presence, which a similarity score cannot represent."
        ],
        [
          "vocabulary mismatch",
          "`I forgot my password` ranks `auth-reset` first at only **0.3064**, and it works because the model happens to bridge *password* and *credential recovery*. 6.3 shows the same query matching **nothing at all** lexically."
        ],
        [
          "near-duplicate competition",
          "`stop my plan renewing` returns `bill-cancel-sub` (0.4846), `bill-cancel-trial`, `bill-overage`, `ops-cancel-report` — the right one first, and three documents answering different questions behind it."
        ]
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "notconfidence",
      text: "The scores are not confidences",
      sub: "And the retriever cannot abstain"
    },
    {
      kind: "trace",
      title: "A nonsense query scores 0.1279, and a good one scores 0.4630",
      caption: "*\"What is the airspeed velocity of an unladen swallow\"* returns `api-limits` at **0.1279** — a real number, in the same units as the 0.4630 a genuine match earned. So **the scores are not confidences**: there is no value below which the retriever is telling you it found nothing. A threshold can be fitted to one corpus and one query distribution, and it is a fitted constant rather than a property of the score, which 7.1 is about.",
      left: "query",
      codeW: 230,
      vars: ["top score", "returned"],
      steps: [
        { code: "'how many calls before throttling'", state: ["0.4630", "api-limits"], tone: "good" },
        {
          code: "'Retry-After'",
          state: ["0.4445", "api-idempotency"],
          tone: "warn",
          note: "wrong, and scores well"
        },
        {
          code: "'airspeed velocity of a swallow'",
          state: ["0.1279", "api-limits"],
          changed: [0],
          tone: "crit",
          note: "nonsense, same units"
        }
      ],
      t: "diagram",
      id: "dg-6_2-03-2"
    },
    {
      t: "code",
      lang: "text",
      title: "Three queries, one of them nonsense (recorded earlier)",
      code: `0.4630   api-limits            'how many calls can I make before being throt'
0.4445   api-idempotency       'Retry-After'
0.1279   api-limits            'what is the airspeed velocity of an unladen '`,
      caption: "Row 2 is a **failed** retrieval; row 3 is a correct non-answer. The failure scores higher. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "code",
      lang: "python",
      title: "It always returns k (executed)",
      code: `for q in (
    "how many calls can I make before being throttled",
    "Idempotency-Key",
    "what is the airspeed of a swallow",
):
    d, s = store.similarity_search_with_score(q, k=1)[0]
    print(f"{s:.2f}  {d.id:16} {q}")
print(
    "documents returned for five unanswerable questions:",
    [len(store.similarity_search(q, k=5)) for q in UNANSWERABLE],
)`,
      out: `0.82  api-limits       how many calls can I make before being throttled
0.53  api-auth         Idempotency-Key
0.48  bill-tax         what is the airspeed of a swallow
documents returned for five unanswerable questions: [5, 5, 5, 5, 5]`,
      caption: "The second line is a wrong result and the third a question without any answer. Neither score says so."
    },
    {
      t: "callout",
      kind: "trap",
      title: "A similarity search has no concept of “nothing matched”",
      body: [
        {
          t: "p",
          text: "`k=5` is a promise to return five documents, and it is kept regardless of whether anything in the corpus is relevant. The retriever has no output that means *no*, so a question the corpus cannot answer produces five documents and a confident answer grounded in them."
        },
        {
          t: "p",
          text: "And the three scores are not comparable the way they look. 0.4445 for `Retry-After` is a failure — the relevant document is not in the list at all — while 0.1279 for nonsense is a correct non-answer wearing a low number. Any threshold that rejects the nonsense accepts the failure. That is the problem 7.1 has to solve, and it cannot be solved with one number."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Implement cosine, then find the limits",
      difficulty: "core",
      minutes: 26,
      body: [
        {
          t: "p",
          text: "Write `diagnose(question, right_documents)` that sorts a question into a class: fine, exact word, too low, not found, no answer in the corpus. Name the cure for each class."
        }
      ],
      requirements: ["Five classes", "The rank is part of the message", "No model call"],
      hint: "First check whether there is an answer at all, then the rank, then the words.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# sort failures into classes, because each class needs another cure
from ragkit import words

words_of = {d.id: set(words(d.page_content)) for d in PUBLIC}

def rank(q, good, k=25):
    return next(
        (i for i, x in enumerate(ids(store.similarity_search(q, k=k)), 1) if x in good),
        None,
    )

def diagnose(q, good):
    if not good:
        return "no answer in the corpus -> a guard that can say no (7.1)"
    r = rank(q, good)
    if r == 1:
        return "fine"
    exact = all(any(w in words_of[g] for g in good) for w in words(q))
    if exact:
        return f"rank {r}: the exact word is in the text -> keyword search (6.3)"
    if r and r <= 20:
        return f"rank {r}: found but too low -> rerank (6.7)"
    return f"rank {r}: not found -> rewrite the question or improve the text (7.2)"

cases = [
    *NATURAL[:3],
    *EXACT[:4],
    EXACT[5],
    ("I want out", {"bill-cancel-sub"}),
    ("make the mails stop", {"api-webhooks"}),
    (UNANSWERABLE[0], set()),
]
for q, good in cases:
    print(f"{q:36} {diagnose(q, good)}")`,
        out: `how long do you keep my information  fine
stop my plan renewing                fine
I forgot my password                 fine
mTLS                                 rank 2: the exact word is in the text -> keyword search (6.3)
SAML 2.0                             rank 5: the exact word is in the text -> keyword search (6.3)
WebAuthn                             rank 4: the exact word is in the text -> keyword search (6.3)
Retry-After                          fine
Idempotency-Key                      rank 7: the exact word is in the text -> keyword search (6.3)
I want out                           rank 15: found but too low -> rerank (6.7)
make the mails stop                  rank 25: not found -> rewrite the question or improve the text (7.2)
how do I integrate with Salesforce   no answer in the corpus -> a guard that can say no (7.1)`,
        notes: [
          {
            t: "p",
            text: "The class decides the cure. A reranker cannot help a document that was not found, and keyword search cannot help a question in other words."
          },
          {
            t: "p",
            text: "The check for exact words needs no model. It is a cheap first step for every failed question in your log."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the chatbot that answered a question about a competitor",
      body: [
        {
          t: "p",
          text: "A support bot over one company's documentation is asked about a competitor's product. It returns five documents from its own corpus and produces a detailed, confident, entirely inapplicable answer."
        },
        {
          t: "p",
          text: "Nothing malfunctioned. `k=5` was honoured, the five most similar documents were returned, and the model grounded its answer in them exactly as instructed. The corpus simply contains nothing relevant, and no component in the pipeline has a way to say so."
        },
        {
          t: "p",
          text: "The structural point is that abstention has to be added — it is not a degraded mode retrieval falls into on its own. And it cannot be built from raw similarity, because this lesson's three queries show a failed retrieval at 0.44 sitting above a correct non-answer at 0.13. 7.1 builds the guard; what this lesson establishes is that something must, and that it needs a better signal than a score."
        }
      ]
    }
  ],
  takeaways: [
    "**Cosine by hand matches the library to 8.28e-08** — float32 rounding, identical ranking.",
    "**A vector search is a dot product, a division and a sort**, with the loop written in C.",
    "**So when dense retrieval fails, configuring it will not help** — there are no hyperparameters in it.",
    "**The fix has to introduce a different signal**, which is what 6.3 to 6.7 supply.",
    "**One retriever, two verdicts**: MRR 0.964 on natural queries against 0.781 on rare exact terms.",
    "**Three failure classes**: exact terms, vocabulary mismatch, near-duplicate competition.",
    "**A similarity search always returns k results** and has no output meaning ‘nothing matched’.",
    "**A nonsense query returned a real document at 0.1279.**",
    "**A failed retrieval scored 0.4445** — higher than the correct non-answer.",
    "**So any threshold that rejects the nonsense also accepts the failure.**",
    "**Abstention must be added deliberately** and cannot be built from raw similarity alone."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A hand-written cosine loop differs from the library's result by 8.28e-08. What does that tell you?",
        options: [
          "The library applies hidden normalisation",
          "Same computation; float32 rounding only",
          "The hand-written version is subtly wrong",
          "The library uses a different distance metric"
        ],
        answer: 1,
        why: "A difference at the eighth decimal place is accumulated floating-point error from summing in a different order, not a difference in algorithm. The practical consequence is that a vector search has no hidden machinery: it is a dot product, a division and a sort. That bounds what tuning can achieve, because there are no parameters in it to tune."
      },
      {
        stem: "Why does a similarity search return results for a query the corpus cannot answer?",
        options: [
          "The embedding model hallucinates a match",
          "k promises k results; it cannot say none",
          "The index pads results to the requested count",
          "The query defaults to the corpus centroid"
        ],
        answer: 1,
        why: "The retriever sorts every document by similarity and returns the top k, which is well defined even when the best match is irrelevant. There is no output value meaning no, so abstention has to be added deliberately downstream — it is not a mode retrieval falls into when it fails. A nonsense query here returned a document about rate limits at 0.1279."
      },
      {
        stem: "Top-1 cosine was 0.4445 for a failed exact-term query and 0.1279 for a nonsense query. What follows?",
        options: [
          "Set the threshold between 0.13 and 0.44",
          "No single threshold separates the cases",
          "Exact-term queries need a higher threshold",
          "Cosine is miscalibrated below 0.5"
        ],
        answer: 1,
        why: "The 0.4445 case is a failure, since the relevant document is absent from the results entirely, and the 0.1279 case is a correct non-answer. Any threshold rejecting the nonsense also accepts the failure, and vice versa. That is why a no-context guard cannot be built from raw similarity alone, and why 7.1 needs score separation or a second model rather than a number."
      },
      {
        stem: "Dense retrieval misses a query about a header name. Why will tuning not help?",
        options: [
          "The index needs rebuilding with more dimensions",
          "Cosine has no knobs, and literal presence is absent",
          "k should be raised until the document appears",
          "The query is too short for the model's window"
        ],
        answer: 1,
        why: "A cosine similarity between two fixed vectors has nothing to configure; the computation is a dot product and a division. The signal that would settle an exact-term query — this document literally contains that string — is discarded when text becomes an embedding. So the fix must introduce a different signal, which is what a lexical retriever does."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Dense retrieval and its limits",
    questions: [
      {
        level: "core",
        q: "Would you implement cosine similarity yourself in production?",
        strong: "A strong answer says no and explains why doing it once is still worth it.",
        answer: [
          {
            t: "p",
            text: "No — the library's version is the same computation with the loop in C, and I measured the difference at about 8e-08, which is float32 rounding."
          },
          {
            t: "p",
            text: "But writing it once is worth the half hour, because of what it tells you about everything downstream. A vector search turns out to be a dot product, a division and a sort. There is nothing else in there."
          },
          {
            t: "p",
            text: "That changes how you debug retrieval. When it misbehaves, the cause is in the embeddings, the normalisation or the candidate set, because there is nowhere else for it to hide. And it sets the right expectation about tuning: there are no hyperparameters in that computation, so when dense retrieval fails on a whole query class, configuring it harder will not help."
          },
          {
            t: "p",
            text: "Which is the useful conclusion. The fix has to introduce a different signal — lexical matching, a cross-encoder, a rewritten query — rather than a better setting."
          }
        ]
      },
      {
        level: "advanced",
        q: "What happens when someone asks your RAG system a question your corpus cannot answer?",
        strong: "A strong answer says it answers anyway, and explains why scores cannot fix it.",
        answer: [
          {
            t: "p",
            text: "By default it answers anyway, confidently, and that is not a bug in any component."
          },
          {
            t: "p",
            text: "k is a promise to return k documents, and a similarity search keeps it by sorting everything and taking the top of the list — which is well defined even when the best match is irrelevant. I tried an absurd query against a support corpus and got back a document about rate limits with a positive score. The model then grounds its answer in those documents exactly as instructed and produces something fluent and inapplicable."
          },
          {
            t: "p",
            text: "So abstention has to be built. It is not a degraded mode retrieval falls into when it fails — there is no output anywhere in the pipeline that means no."
          },
          {
            t: "p",
            text: "The part people get wrong is assuming a score threshold is enough. In my measurements the nonsense query scored 0.128, and a query where retrieval genuinely failed — the relevant document was not in the results at all — scored 0.445. The failure is more than three times higher than the correct non-answer, so any threshold that rejects one accepts the other."
          },
          {
            t: "p",
            text: "A usable guard needs something else: the separation between the top result and the next, a cross-encoder check on the top candidate, or the model's own licence to say it does not know — and in practice more than one of those."
          }
        ]
      },
      {
        level: "core",
        q: "What are the query types dense retrieval reliably fails on?",
        strong: "A strong answer names three classes with a mechanism each.",
        answer: [
          {
            t: "p",
            text: "Three, and each has a different mechanism, which matters because they need different fixes."
          },
          {
            t: "p",
            text: "First, rare exact terms — header names, error codes, protocol names. The decisive signal is that a document literally contains the string, and that is exactly what gets discarded when text becomes an embedding. On my corpus a query for an HTTP header returned three plausible API documents, none of which contained it. The fix is a lexical retriever."
          },
          {
            t: "p",
            text: "Second, vocabulary mismatch, where the user's words and the document's words have no overlap. In my measurements the relevant document for 'I forgot my password' said 'credential recovery, signed recovery link' and scored only 0.31 — it worked, but barely, and purely because the model happened to bridge the two. The fix is query transformation."
          },
          {
            t: "p",
            text: "Third, near-duplicate competition. A query about stopping a subscription returned four different cancellation procedures; the right one ranked first and three slots went to documents answering different questions. That is a diversity problem, and the metrics will look perfect while it happens."
          },
          {
            t: "p",
            text: "And underneath all three, the retriever always returns k results. There is no output meaning nothing matched, so each of these failures arrives looking exactly like a success."
          }
        ]
      }
    ]
  }
});
