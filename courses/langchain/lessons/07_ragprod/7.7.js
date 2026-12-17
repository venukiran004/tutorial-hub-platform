EC.receiveLesson({
  id: "7.7",
  lede: "A semantic cache is a threshold on paraphrase similarity, and both of its failure modes are reachable with completely ordinary queries. *“is retention 30 days”* against *“is retention 90 days”* scores **0.8762** — two questions with different answers, differing in one token that decides everything. Meanwhile *“where is my money”* against *“when do I get a refund”* scores **0.2404** — the same request, in words that share nothing. An embedding encodes topic, so it compresses away exactly the difference that matters and fails to see exactly the equivalence that matters. There is no threshold with zero of both errors, and the two errors are not comparable: a miss costs latency, a wrong hit tells a user something false.",
  objectives: [
    "Measure both failure modes of a similarity threshold",
    "Explain why each one happens in terms of what an embedding encodes",
    "Sweep a threshold and report both error rates together",
    "Justify a threshold from the cost of a wrong answer",
    "Identify the caches that carry no semantic risk"
  ],
  prerequisites: ["5.4", "6.1"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "both",
      text: "Both failure modes, measured",
      sub: "And they pull the threshold apart"
    },
    {
      kind: "matrix",
      title: "Both failure modes are reachable with ordinary queries",
      caption: "A semantic cache is a threshold on paraphrase similarity. *“is retention 30 days”* against *“is retention 90 days”* scores **0.8762** — two questions with different answers, above most thresholds. There is no setting that separates these.",
      cols: ["similarity", "same answer?", "what a threshold does"],
      rows: ["30 days vs 90 days", "a true paraphrase"],
      cells: [
        [
          { text: "0.8762", tone: "crit" },
          { text: "NO", tone: "crit" },
          { text: "serves the wrong one", tone: "crit" }
        ],
        [
          { text: "similar range", tone: "warn" },
          { text: "yes", tone: "good" },
          { text: "a correct hit", tone: "good" }
        ]
      ],
      t: "diagram",
      id: "dg-7_7-01-0"
    },
    {
      t: "code",
      lang: "text",
      title: "Different questions that score high (recorded earlier)",
      code: `0.8762   is retention 30 days               | is retention 90 days
0.8703   how do I cancel my annual plan     | how do I cancel my monthly plan
0.8304   can I store data in the EU region  | can I store data in the US region`,
      caption: "Each differs in a single token that decides the whole answer. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "code",
      lang: "text",
      title: "Same questions that score low (recorded earlier)",
      code: `0.2404   where is my money         | when do I get a refund
0.3572   my card was declined      | payment failed
0.4214   stop charging me          | cancel my subscription
0.4750   too many requests error   | rate limit exceeded`,
      caption: "The same request, in words that share nothing. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "callout",
      kind: "insight",
      title: "An embedding encodes topic",
      body: [
        {
          t: "p",
          text: "The high-scoring different pairs have **identical topics** — retention, cancellation, data residency — and the decisive difference is a number or a region name, which is precisely what the vector compresses away. 30 and 90 are both quantities in the same slot of the same sentence."
        },
        {
          t: "p",
          text: "The low-scoring same pairs are 5.4's vocabulary mismatch: *“stop charging me”* and *“cancel my subscription”* are the same request and are not similar strings. So the cache fails in exactly the two ways 5.4 predicted, and they pull the threshold in opposite directions."
        }
      ]
    },
    { t: "h2", n: "02", id: "sweep", text: "The sweep", sub: "Both error rates at once" },
    {
      kind: "trace",
      title: "The usable row is a high threshold and a low hit rate",
      caption: "Read the sweep for its usable row rather than its summary statistic. **At 0.40 the cache serves 8 wrong answers. At 0.90 it serves zero and misses five of eight genuine repeats.** A high threshold and a low hit rate is **the correct operating point when one of your two errors is telling a user something false** — and §03 is why those two errors cannot be traded off against each other on a single axis.",
      left: "threshold",
      codeW: 130,
      vars: ["hits", "correct", "WRONG served", "repeats missed"],
      steps: [
        { code: "0.40", state: ["14", "6", "8", "2"], tone: "crit" },
        { code: "0.60", state: ["11", "3", "8", "5"], tone: "crit" },
        { code: "0.70", state: ["6", "3", "3", "5"], tone: "warn" },
        { code: "0.85", state: ["5", "3", "2", "5"], tone: "warn" },
        { code: "0.90", state: ["3", "3", "0", "5"], changed: [2], tone: "good", note: "the usable row" }
      ],
      t: "diagram",
      id: "dg-7_7-02-1"
    },
    {
      t: "code",
      lang: "text",
      title: "Eight paraphrase pairs against eight near-misses (recorded earlier)",
      code: `threshold   hits   correct   WRONG served   genuine repeats MISSED
0.40        14     6         8              2
0.50        12     4         8              4
0.60        11     3         8              5
0.70        6      3         3              5
0.80        6      3         3              5
0.85        5      3         2              5
0.90        3      3         0              5
0.95        2      2         0              6

AUC of similarity as a paraphrase classifier: 0.375`,
      caption: "No row has zero of both. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "code",
      lang: "python",
      title: "The same trap without a model (executed)",
      code: `import math
from ragkit import Meaning

e = Meaning()

def sim(a, b):
    return sum(x * y for x, y in zip(e.embed_query(a), e.embed_query(b)))

SAME = [
    ("where is my money", "when do I get a refund"),
    ("stop charging me", "cancel my subscription"),
    ("too many requests error", "rate limit exceeded"),
    ("my card was declined", "payment failed"),
]
DIFF = [
    ("is retention 30 days", "is retention 90 days"),
    ("how do I cancel my annual plan", "how do I cancel my monthly plan"),
    ("can I store data in the EU region", "can I store data in the US region"),
    ("price of the Starter plan", "price of the Growth plan"),
]
for title, pairs in (("same question", SAME), ("other question", DIFF)):
    print(f"{title:15}", [round(sim(a, b), 2) for a, b in pairs])
print("limit  right hits  wrong answers")
for t in (0.5, 0.7, 0.85, 0.95):
    print(
        f"{t:5}  {sum(sim(a, b) >= t for a, b in SAME):10}  {sum(sim(a, b) >= t for a, b in DIFF):13}"
    )`,
      out: `same question   [0.89, 0.63, 0.87, 0.94]
other question  [0.9, 0.94, 0.98, 0.9]
limit  right hits  wrong answers
  0.5           4              4
  0.7           3              4
 0.85           3              4
 0.95           0              1`,
      caption: "The pairs with the wrong answer score higher than the pairs with the right one. No limit can separate them."
    },
    {
      t: "callout",
      kind: "warn",
      title: "The caveat on that AUC",
      body: [
        {
          t: "p",
          text: "I chose both populations **adversarially** — hard paraphrases that share no vocabulary, and near-misses differing in one decisive token. So 0.375 is not an estimate of how a semantic cache performs on real traffic, where most repeats are easy paraphrases and the figure would be far higher."
        },
        {
          t: "p",
          text: "What the number does establish is that both failure modes are reachable with entirely ordinary queries. *“Is retention 30 days”* against *“is retention 90 days”* is not a contrived example — it is a question a user asks, and it scores 0.8762."
        }
      ]
    },
    {
      t: "p",
      text: "Read the sweep for its usable row rather than its summary statistic: at **0.90** the cache serves zero wrong answers and misses five of eight genuine repeats. A high threshold and a low hit rate is the correct operating point when one of your two errors is telling a user something false."
    },
    {
      t: "h2",
      n: "03",
      id: "asymmetry",
      text: "The two errors are not comparable",
      sub: "Which decides how to tune"
    },
    {
      kind: "flow",
      title: "A miss costs latency; a wrong hit is a specific false statement",
      caption: "**A miss costs latency** — you do work you would have done anyway and the user gets a correct answer slightly later. **A wrong hit serves a confidently wrong answer to a different question, with a citation, and the user has no way to tell.** *\"Is retention 30 days\"* answered from the entry for *\"is retention 90 days\"* is not a degraded answer: it is **a specific false statement about a data policy, delivered with a citation to a real document, to a user who asked a precise question.**",
      cols: 3,
      nodes: [
        { id: "m", label: "A miss", sub: "the work you would have done", tone: "good" },
        { id: "l", label: "Costs latency", sub: "a correct answer, later", tone: "good" },
        { id: "w", label: "A wrong hit", sub: "a different question's answer", tone: "crit" },
        { id: "f", label: "A specific false statement", sub: "about a data policy", tone: "crit" },
        { id: "c", label: "With a citation to a real document", sub: "so it looks verified", tone: "crit" },
        {
          id: "n",
          label: "And no way for the user to tell",
          sub: "so they are not comparable errors",
          tone: "crit"
        }
      ],
      edges: [["m", "l"], ["w", "f"], ["f", "c"], ["c", "n"]],
      t: "diagram",
      id: "dg-7_7-03-2"
    },
    {
      t: "dl",
      items: [
        [
          "a miss",
          "Costs latency. You do the work you would have done anyway, and the user gets a correct answer slightly later."
        ],
        [
          "a wrong hit",
          "Serves a confidently wrong answer to a different question, **with a citation**, and the user has no way to tell."
        ]
      ]
    },
    {
      t: "p",
      text: "*“Is retention 30 days”* answered from the cache entry for *“is retention 90 days”* is not a degraded answer. It is a specific false statement about a data policy, delivered with a citation to a real document, to a user who asked a precise question."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Hit rate is the easy metric and the wrong objective",
      body: [
        {
          t: "p",
          text: "Hit rate is trivial to measure and improves monotonically as you lower the threshold, so tuning for it drives you to the bottom of that sweep — where eight of fourteen hits are wrong."
        },
        {
          t: "p",
          text: "This is 7.1's guard problem again: one error generates feedback and the other does not. A user who waits complains about latency; a user who receives a confident wrong answer believes it. Optimising the observable metric optimises against the one that matters."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "safe",
      text: "The caches that carry no risk",
      sub: "And they are the ones people skip"
    },
    {
      kind: "matrix",
      title: "Three caches carry no risk, and they are keyed on exact text",
      caption: "The pattern is visible down the key column: **the three safe caches are keyed on exact text and the dangerous one is keyed on an embedding.** Exact keying cannot join two different questions, which is the entire source of §03's risk. And the reranker-score row is the one worth taking first: **~1362 ms saved, keyed on a (query, document) pair, with stale documents as the only failure mode** — the best ratio of saving to risk anywhere in this module.",
      cols: ["Key", "Risk if wrong", "Saves"],
      rows: ["Query embedding", "Retrieval result", "Reranker scores", "Final answer"],
      cells: [
        [
          { text: "exact query text", tone: "good" },
          { text: "none - deterministic", tone: "good" },
          "~104 ms"
        ],
        [{ text: "exact query text", tone: "good" }, "stale documents only", "~105 ms"],
        [
          { text: "(query, doc) pair", tone: "good" },
          "stale documents only",
          { text: "~1362 ms", tone: "good" }
        ],
        [{ text: "query EMBEDDING", tone: "crit" }, { text: "a wrong answer", tone: "crit" }, "everything"]
      ],
      t: "diagram",
      id: "dg-7_7-04-3"
    },
    {
      t: "table",
      head: ["layer", "key", "risk if wrong", "saves"],
      rows: [
        ["query embedding", "**exact** query text", "none — deterministic", "~104 ms"],
        ["retrieval result", "**exact** query text", "stale documents only", "~105 ms"],
        ["reranker scores", "**(query, doc)** pair", "stale documents only", "~1362 ms"],
        ["final answer", "query **embedding**", "**a wrong answer**", "everything"]
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "The reranker-score cache is the underused one",
      body: [
        {
          t: "p",
          text: "6.1 measured query encoding at ~104 ms against a vector search of 0.08 ms — so most of a dense query's latency is embedding the query string, and caching that on exact text is free and always correct."
        },
        {
          t: "p",
          text: "The reranker cache is better still. A cross-encoder scores a `(query, document)` pair, and that score cannot change unless the document does — so it is as safe as an embedding cache while protecting the most expensive stage in the pipeline, which 6.1 measured at 68 ms per pair. The answer cache is the one everybody builds, and it is the only one that can tell a user something false."
        }
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "stale",
      text: "And if you do cache answers",
      sub: "The expiry nobody designs for"
    },
    {
      kind: "flow",
      title: "Two expiry conditions, and almost nobody implements the second",
      caption: "A cached answer **was grounded in documents that can change** (7.5), so it has **two** expiry conditions: **time, which everyone implements**, and **source change — any cited document was edited or deleted — which almost nobody does.** And 5.7's citation requirement is what makes the second one computable at all: the cache entry knows which documents it depended on, so a document edit can invalidate exactly the entries that cited it.",
      cols: 3,
      nodes: [
        { id: "a", label: "A cached answer", sub: "grounded in documents", tone: "accent" },
        { id: "t", label: "Expires on time", sub: "everyone implements this", tone: "good" },
        { id: "s", label: "And on source change", sub: "almost nobody does", tone: "crit" },
        {
          id: "c",
          label: "The entry knows what it cited",
          sub: "because 5.7 required citations",
          tone: "violet"
        },
        {
          id: "i",
          label: "So an edit invalidates exactly those",
          sub: "computable, and cheap",
          tone: "good"
        }
      ],
      edges: [["a", "t"], ["a", "s"], ["s", "c"], ["c", "i"]],
      t: "diagram",
      id: "dg-7_7-05-4"
    },
    {
      t: "p",
      text: "A cached answer was grounded in documents that can change (7.5), so it has **two** expiry conditions: time, which everyone implements, and **source change** — any cited document was edited or deleted — which almost nobody does."
    },
    {
      t: "callout",
      kind: "mental",
      title: "5.7's citation requirement, collecting a third time",
      body: [
        {
          t: "p",
          text: "Store the cited document ids with the cache entry, and a document update invalidates exactly the entries that depended on it. That is the whole implementation, and it is only possible because the answer was required to cite its sources."
        },
        {
          t: "p",
          text: "Without it, a nightly rebuild corrects the corpus and the cache keeps serving the old answer — so the correction is invisible to every user who asks a cached question, which is the population most likely to ask it. 7.4 used citations for grounding and 7.6 as an injection signal; this is the third use of the same field."
        }
      ]
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Measure a semantic cache's two errors",
      difficulty: "core",
      minutes: 28,
      body: [
        {
          t: "p",
          text: "Add a veto to a semantic cache: the numbers, the names of plans and regions, and negations must be equal. Compare the hits with and without it. Entries expire, belong to one tenant, and disappear if their source changes."
        }
      ],
      requirements: ["Right hits and wrong answers, with and without the veto", "Tenant and age", "Deletion by source"],
      hint: "Compare the set of decisive words before you compare the meaning.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a semantic cache with a veto: numbers, names and scope must be equal, and a changed
# source clears the entry
import re, time

NAMES = {"starter", "growth", "enterprise", "eu", "us", "annual", "monthly"}

def details(q):
    w = re.findall(r"[a-z0-9.]+", q.lower())
    return frozenset(x for x in w if x in NAMES or any(c.isdigit() for c in x)), bool(
        {"not", "never", "without"} & set(w)
    )

class Cache:
    def __init__(self, limit=0.6, ttl=3600):
        self.limit, self.ttl, self.rows = limit, ttl, []

    def get(self, q, tenant, now):
        hits = [
            (sim(q, r["q"]), r)
            for r in self.rows
            if r["tenant"] == tenant
            and now - r["at"] < self.ttl
            and details(q) == details(r["q"])
        ]
        s, r = max(hits, key=lambda x: x[0], default=(0, None))
        return r["answer"] if s >= self.limit else None

    def put(self, q, answer, sources, tenant, now):
        self.rows.append(
            {
                "q": q,
                "answer": answer,
                "sources": set(sources),
                "tenant": tenant,
                "at": now,
            }
        )

    def source_changed(self, i):
        n = len(self.rows)
        self.rows = [r for r in self.rows if i not in r["sources"]]
        return n - len(self.rows)

def test(veto):
    right = wrong = 0
    for pairs, same in ((SAME, True), (DIFF, False)):
        for a, b in pairs:
            hit = sim(a, b) >= 0.6 and (not veto or details(a) == details(b))
            right += hit and same
            wrong += hit and not same
    return {"right hits": right, "wrong answers": wrong}

print("similarity only:", test(False))
print("with the veto  :", test(True))
c = Cache()
c.put("is retention 90 days", "Yes.", ["data-retention"], "acme", now=0)
for title, q, t, now in (
    ("same question", "is the retention 90 days?", "acme", 10),
    ("other number", "is retention 30 days", "acme", 10),
    ("other tenant", "is retention 90 days", "globex", 10),
    ("too old", "is retention 90 days", "acme", 4000),
):
    print(f"{title:14} {c.get(q, t, now)}")
print("source changed, entries removed:", c.source_changed("data-retention"))`,
        out: `similarity only: {'right hits': 4, 'wrong answers': 4}
with the veto  : {'right hits': 4, 'wrong answers': 0}
same question  Yes.
other number   None
other tenant   None
too old        None
source changed, entries removed: 1`,
        notes: [
          {
            t: "p",
            text: "The veto compares what similarity cannot see: numbers, plan names, regions and negations."
          },
          {
            t: "p",
            text: "The list of names belongs to the product. A new plan that is not in it brings the error back, so test the list."
          },
          { t: "p", text: "Tenant, age and source are checked as well. They cost nothing." },
          {
            t: "p",
            text: "If one wrong answer is expensive, use the exact cache (4.3) and leave this one out."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the cache that answered the wrong tier",
      body: [
        {
          t: "p",
          text: "A pricing assistant caches answers on query embedding with a 0.85 threshold. A customer asks about limits on the Starter plan and receives the cached answer for the Growth plan — correct numbers, wrong tier, with a citation to the real pricing document."
        },
        {
          t: "p",
          text: "Parametrised questions are the worst case for an embedding cache, because the template dominates the vector and the parameter is one token. The team's evaluation used obvious paraphrases, where similarity separates cleanly, so the measured hit quality looked excellent."
        },
        {
          t: "p",
          text: "Two changes. Raise the threshold until wrong hits are zero on an adversarial set, accepting the lower hit rate — at 0.90 this measurement served none. And for parametrised domains, do not cache semantically at all: extract the parameter and key the cache on `(template, parameter)`, which turns a similarity judgement into an exact match. The general rule is that semantic caching is for questions whose meaning is the whole content, and parametrised questions are not those."
        }
      ]
    }
  ],
  takeaways: [
    "**Both failure modes are reachable with ordinary queries.**",
    "**Different questions score high**: `is retention 30 days` against `is retention 90 days` = 0.8762.",
    "**Genuine paraphrases score low**: `where is my money` against `when do I get a refund` = 0.2404.",
    "**An embedding encodes topic**, so it compresses away the decisive token and misses the equivalence.",
    "**The cache fails in exactly 5.4's two ways**, and they pull the threshold in opposite directions.",
    "**No threshold has zero of both errors** — at 0.85, 2 wrong served and 5 of 8 repeats missed.",
    "**Caveat any summary statistic from an adversarial sample** — the AUC of 0.375 is not a real-world estimate.",
    "**A miss costs latency; a wrong hit serves a false statement with a citation.**",
    "**So tune from the cost of the wrong answer** — at 0.90 this cache served zero wrong answers.",
    "**Hit rate is the easy metric and its optimum is the bottom of the sweep.**",
    "**One error generates feedback and the other does not** — 7.1's problem again.",
    "**The safe caches are keyed on exact text or an exact pair**: embeddings (~104 ms) and reranker scores (~1362 ms).",
    "**The reranker cache protects the most expensive stage and is as safe as an embedding cache.**",
    "**A cached answer has two expiry conditions**: time, and any cited document changing.",
    "**For parametrised questions, key on (template, parameter)** rather than caching semantically."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Why do “is retention 30 days” and “is retention 90 days” score 0.8762?",
        options: [
          "The model handles numbers badly, a known defect",
          "Embeddings encode topic, and the topics match",
          "Short queries always score high together",
          "The pair shares over 80% of its characters"
        ],
        answer: 1,
        why: "Both sentences are about retention periods, which is what the vector captures; 30 and 90 are interchangeable quantities in the same position. That makes parametrised questions the worst case for a semantic cache, because the template dominates the representation and the parameter — the part that decides the answer — contributes almost nothing. Keying on (template, parameter) avoids the judgement entirely."
      },
      {
        stem: "An AUC of 0.375 was measured for similarity as a paraphrase classifier. How should it be reported?",
        options: [
          "As evidence that semantic caching fails",
          "With the caveat that the pairs were adversarial",
          "As a baseline for a better embedding model",
          "As the expected production hit quality"
        ],
        answer: 1,
        why: "The paraphrases were deliberately chosen to share no vocabulary and the near-misses to differ in one decisive token, so the sample is not representative of real traffic where most repeats are easy. Reporting the figure without that caveat would be misleading in the same way as reporting a ceilinged metric — the number is real and it answers a narrower question than it appears to."
      },
      {
        stem: "Why is hit rate the wrong objective for tuning a semantic cache?",
        options: [
          "It is expensive to measure accurately",
          "It keeps rising as more hits turn wrong",
          "It ignores the latency savings entirely",
          "It cannot be measured without labels"
        ],
        answer: 1,
        why: "Lowering the threshold always increases hits, so optimising hit rate drives you to the bottom of the sweep where eight of fourteen hits were wrong. It is also the error that generates no feedback: a user who waits complains, and a user given a confident wrong answer believes it. That is the same asymmetry 7.1 identified when tuning an abstention guard on the proportion answered."
      },
      {
        stem: "Which cache layer carries no semantic risk and saves the most?",
        options: [
          "The final answer, keyed on query embedding",
          "Cross-encoder scores for exact pairs",
          "The retrieval result, keyed on embedding",
          "The query embedding, the cheapest stage"
        ],
        answer: 1,
        why: "A cross-encoder score is a function of an exact query-document pair and cannot change unless the document does, so it is as safe as an embedding cache — and it protects the stage 6.1 measured at 68 ms per pair, roughly 1362 ms for twenty candidates. It is the underused layer, while the answer cache that everybody builds is the only one that can tell a user something false."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Semantic caching",
    questions: [
      {
        level: "core",
        q: "How would you set the threshold on a semantic cache?",
        strong: "A strong answer tunes from the cost of a wrong hit, not the hit rate.",
        answer: [
          {
            t: "p",
            text: "From the cost of a wrong hit, and high — accepting a low hit rate, because the two errors are not comparable."
          },
          {
            t: "p",
            text: "A miss costs latency: you do the work you would have done anyway and the user gets a correct answer slightly later. A wrong hit serves a confidently false statement to a different question, with a citation to a real document, and the user has no way to tell."
          },
          {
            t: "p",
            text: "When I measured it on an adversarial set, 0.90 was the first threshold with zero wrong answers, and it missed five of eight genuine repeats. I would take that trade."
          },
          {
            t: "p",
            text: "What I would not do is tune on hit rate, which is the easy metric and improves monotonically as the threshold falls — so its optimum is the setting where most hits are wrong. It is also the error nobody reports: a user who waits complains, and a user given a wrong answer believes it."
          }
        ]
      },
      {
        level: "advanced",
        q: "What breaks a semantic cache?",
        strong: "A strong answer names parametrised questions and the staleness condition.",
        answer: [
          {
            t: "p",
            text: "Parametrised questions, mainly. The template dominates the embedding and the parameter is one token — which is the part that decides the answer."
          },
          {
            t: "p",
            text: "I measured 'is retention 30 days' against 'is retention 90 days' at 0.8762, and cancelling an annual plan against a monthly plan at 0.8703. Different answers, and a cache at 0.85 serves one for the other. Meanwhile real paraphrases can score very low: 'where is my money' against 'when do I get a refund' was 0.2404, because they share no vocabulary."
          },
          {
            t: "p",
            text: "So the failures pull the threshold in opposite directions and there is no setting with zero of both. For parametrised domains I would not cache semantically at all — extract the parameter and key on the template plus the parameter, which turns a similarity judgement into an exact match."
          },
          {
            t: "p",
            text: "The other thing that breaks it is staleness, and it is usually unhandled. A cached answer was grounded in documents that change, so it has two expiry conditions: a TTL, which everyone implements, and source change, which almost nobody does. If the entry stores the cited document ids, a document update invalidates exactly the entries that depended on it. Without that, correcting a document leaves the cache serving the old answer to the people most likely to ask again."
          },
          {
            t: "p",
            text: "And honestly, I would build the safe caches first. Query embeddings keyed on exact text were about 104 ms of a dense query's latency, and cross-encoder scores keyed on an exact query-document pair were over a second. Both are deterministic given the document, so they carry no semantic risk at all, and they are the ones people skip to build the risky one."
          }
        ]
      },
      {
        level: "core",
        q: "Would you cache answers in a RAG system at all?",
        strong: "A strong answer builds the safe layers first and justifies the order.",
        answer: [
          {
            t: "p",
            text: "Not first. I would build the layers with no semantic risk before the one that can tell a user something false, and in my measurements those were also where most of the latency was."
          },
          {
            t: "p",
            text: "Query embeddings keyed on exact query text: about 104 ms, deterministic, and most of a dense query's latency. Cross-encoder scores keyed on an exact query-document pair: over a second for twenty candidates, and the score cannot change unless the document does. Both are as safe as caching a pure function, and both are routinely skipped in favour of the answer cache."
          },
          {
            t: "p",
            text: "If I did cache answers, it would be at a high threshold — 0.90 was the first setting with zero wrong hits on my adversarial set, missing five of eight genuine repeats. I would take that, because a miss costs latency and a wrong hit is a false statement with a citation attached."
          },
          {
            t: "p",
            text: "And I would carve out parametrised questions entirely. 'Is retention 30 days' against 'is retention 90 days' scored 0.8762, so any usable threshold either serves one for the other or rejects real paraphrases. For those I would extract the parameter and key on template plus parameter, turning a similarity judgement into an exact match."
          },
          {
            t: "p",
            text: "Plus invalidation on source change, not just a TTL — which needs the entry to record the document ids its answer cited."
          }
        ]
      }
    ]
  }
});
