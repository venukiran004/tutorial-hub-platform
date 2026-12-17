EC.receiveLesson({
  id: "7.2",
  lede: "The first thing the measurement says about query transformation is where it is *not* needed: the 14 natural queries from module 5 are already answered at MRR 0.964. Dense retrieval handles ordinary phrasing. The real failures are **vague, colloquial** queries — `I want out`, `the robot keeps emailing me`, `make it stop` — which sit at MRR 0.250. Rewriting fixes all eight, to a perfect 1.000. Then the honest part: **I wrote those rewrites while looking at the corpus.** Rewrites a model would produce blind land 2 times in 5 on one query and **0 times in 5** on the other. And the multi-query union that is supposed to rescue that is *worse than its own best member* — 1.00 down to 0.50.",
  objectives: [
    "Identify which query classes actually need transformation",
    "Measure rewriting and state precisely what it changes",
    "Quantify the circularity in evaluating your own rewrites",
    "Show that a multi-query union can degrade precision",
    "Place the transformation decision where it costs least"
  ],
  prerequisites: ["7.1", "6.2"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "whichfail",
      text: "Which queries actually fail",
      sub: "Not the ones you would guess"
    },
    {
      kind: "trace",
      title: "Which queries actually fail, and they fail at reciprocal rank 0.00",
      caption: "Not a degraded ranking — **zero**. *\"I want out\"* and *\"the robot keeps emailing me\"* return three plausible documents each and **the right one is in none of them.** Which is the population query rewriting exists for: the query shares no vocabulary with the document and dense similarity has nothing to bridge. Note they are also both phrased the way a person actually talks, which is the part a test set written by the system's author tends to miss.",
      left: "query",
      codeW: 210,
      vars: ["rr", "top 3"],
      steps: [
        { code: "'I want out'", state: ["0.00", "cancel-order, user-remove, intg-oauth"], tone: "crit" },
        {
          code: "'the robot keeps emailing me'",
          state: ["0.00", "cancel-order, auth-email, cancel-sub"],
          tone: "crit"
        },
        { code: "both", state: ["plausible, and wrong", "no shared vocabulary"], tone: "violet" }
      ],
      t: "diagram",
      id: "dg-7_2-01-1"
    },
    {
      t: "code",
      lang: "text",
      title: "The eight genuine failures (recorded earlier)",
      code: `rr    query                          top 3
0.00  'I want out'                   ['bill-cancel-order', 'user-remove', 'intg-oauth']
0.00  'the robot keeps emailing me'  ['bill-cancel-order', 'auth-email', 'bill-cancel-sub']
0.00  'Retry-After'                  ['api-idempotency', 'api-webhooks', 'bill-refund']
0.25  'where is my money'            ['bill-overage', 'bill-payment-method', 'bill-tax']
0.25  'WebAuthn'                     ['intg-webhook-out', 'api-auth', 'intg-oauth']
0.50  "I can't get in"               ['auth-reset', 'auth-signin-fail', 'user-invite']
0.50  'make it stop'                 ['bill-cancel-sub', 'ops-cancel-report', ...]
0.50  'who can see my data'          ['user-roles', 'data-residency', 'ops-status']

MRR over these 8: 0.250`,
      caption: "Vague and colloquial queries, plus 6.2's exact terms. Not ordinary questions. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Measure whether you need it before adding it",
      body: [
        {
          t: "p",
          text: "The 14 natural queries — *“how long do you keep my information”*, *“when do I get my money back”* — score MRR 0.964 untransformed. Query rewriting has nothing to contribute there, and it would add a model call to every one of them."
        },
        {
          t: "p",
          text: "`I want out` is the instructive failure: it wants the **subscription** cancellation document and gets the **order** cancellation document. That is 5.8's near-duplicate problem reached from a query too vague to distinguish them — so the transformation is doing disambiguation, not translation."
        }
      ]
    },
    { t: "h2", n: "02", id: "rewrite", text: "Rewriting", sub: "And what it actually changes" },
    {
      kind: "flow",
      title: "The rewrite added no information — it substituted the document's words",
      caption: "**The mechanism matters more than the number.** `the robot keeps emailing me` became `disable outgoing webhook notifications`, **which works because `intg-webhook-out` uses the word *webhook*.** No information was added: the user's words were replaced with the corpus's words. Which is why §03's measurement is the important one — if a rewrite works by knowing the target vocabulary, then **a rewrite written by someone who knows the corpus is not evidence that rewriting works.**",
      cols: 3,
      nodes: [
        { id: "u", label: "'the robot keeps emailing me'", sub: "the user's words", tone: "accent" },
        { id: "r", label: "'disable outgoing webhook notifications'", sub: "the rewrite", tone: "violet" },
        {
          id: "w",
          label: "It works because the doc says 'webhook'",
          sub: "the corpus's word",
          tone: "good"
        },
        { id: "n", label: "No information was added", sub: "words were substituted", tone: "warn" },
        { id: "c", label: "So who wrote it matters", sub: "which section 03 measures", tone: "teal" }
      ],
      edges: [["u", "r"], ["r", "w"], ["w", "n"], ["n", "c"]],
      t: "diagram",
      id: "dg-7_2-02-2"
    },
    {
      t: "code",
      lang: "text",
      title: "All eight fixed (recorded earlier)",
      code: `rr before -> after    rewritten to
0.00 -> 1.00           'I want out'          cancel my subscription auto-renewal
0.00 -> 1.00           'the robot keeps...'  disable outgoing webhook notifications
0.00 -> 1.00           'Retry-After'         Retry-After header rate limit 429
0.25 -> 1.00           'where is my money'   refund processing time
...
MRR: 0.250 -> 1.000`,
      caption: "A rewrite is a model call, so the rewritten text is scripted here. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "p",
      text: "The mechanism matters more than the number. The rewrite added **no information** — it replaced the user's words with the *document's* words. `the robot keeps emailing me` became `disable outgoing webhook notifications`, which works because `intg-webhook-out` uses the word *webhook*."
    },
    {
      t: "callout",
      kind: "warn",
      title: "And I wrote those rewrites while looking at the corpus",
      body: [
        {
          t: "p",
          text: "Which makes the 1.000 an upper bound rather than a result. Replacing a query with the document's own vocabulary is only possible if you know that vocabulary, and I did."
        },
        {
          t: "p",
          text: "This is worth being blunt about because it is the standard way query-transformation demos mislead. The rewrite is evaluated by the person who chose it, against the corpus they chose it for."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "circular",
      text: "The circularity, measured",
      sub: "What a blind rewriter produces"
    },
    {
      kind: "trace",
      title: "The circularity, measured: uninformed rewrites do far less",
      caption: "The informed rewrite took *\"I want out\"* from 0.00 to **1.00**. Four plausible rewrites written **without** knowing the target document land at **0.50, 0.50, 1.00 and lower** — so rewriting genuinely helps, and **the measured benefit of an author-written rewrite overstates what a model will achieve**, because the author knows which word the document uses. The honest number is the uninformed one, and reporting the informed one is the easiest mistake to make in this lesson.",
      left: "rewrite of 'I want out'",
      codeW: 190,
      vars: ["rr", "top 1"],
      steps: [
        { code: "baseline (no rewrite)", state: ["0.00", "cancel-order"], tone: "crit" },
        {
          code: "informed rewrite",
          state: ["1.00", "the right one"],
          changed: [0],
          tone: "good",
          note: "and I knew the corpus"
        },
        { code: "'cancel my account'", state: ["0.50", "cancel-trial"], tone: "warn" },
        { code: "'how do I leave'", state: ["0.50", "cancel-order"], tone: "warn" },
        { code: "'unsubscribe me'", state: ["1.00", "the right one"], tone: "good" }
      ],
      t: "diagram",
      id: "dg-7_2-03-3"
    },
    {
      t: "code",
      lang: "text",
      title: "Rewrites made without seeing the corpus (recorded earlier)",
      code: `'I want out'  (baseline 0.00, informed rewrite 1.00)
   rr=0.50  cancel my account         top1=bill-cancel-trial
   rr=0.50  how do I leave            top1=bill-cancel-order
   rr=1.00  unsubscribe me            top1=bill-cancel-sub
   rr=1.00  close my account          top1=bill-cancel-sub
   rr=0.50  I want to quit            top1=bill-cancel-trial
   -> 2 of 5 blind variants landed on rank 1

'the robot keeps emailing me'  (baseline 0.00, informed rewrite 1.00)
   rr=0.00  stop automated emails     top1=bill-cancel-order
   rr=0.00  turn off notifications    top1=ops-status
   rr=0.00  unsubscribe from alerts   top1=intg-slack
   rr=0.00  too many automated...     top1=auth-signin-fail
   rr=0.00  disable email alerts      top1=ops-status
   -> 0 of 5 blind variants landed on rank 1`,
      caption: "**Zero of five** on the second query. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "callout",
      kind: "trap",
      title: "A rewriter that knows the corpus is doing retrieval's job",
      body: [
        {
          t: "p",
          text: "No plausible paraphrase of *“the robot keeps emailing me”* contains the word *webhook*. A user who does not know the term cannot produce it, and neither can a model that has not seen the corpus — so every blind variant retrieved something else."
        },
        {
          t: "p",
          text: "So the gain from rewriting is real and bounded by how well the rewriter can guess vocabulary it has not seen. And you cannot tell in advance which guesses land, which is the honest argument for multi-query: issue several and hope one is right."
        }
      ]
    },
    { t: "h2", n: "04", id: "multiquery", text: "Multi-query", sub: "And the union is not free" },
    {
      kind: "matrix",
      title: "Where query transformation is NOT needed",
      caption: "Dense retrieval already handles ordinary phrasing at MRR 0.964, so rewriting those queries is cost without benefit. The real failures are vague and colloquial — and a **blind** rewrite, done without seeing the corpus, scored **0/5** on one of them.",
      cols: ["baseline", "after rewriting"],
      rows: ["14 natural queries", "a vague colloquial query", "a blind rewrite", "the union of variants"],
      cells: [
        [{ text: "MRR 0.964", tone: "good" }, { text: "no gain — pure cost", tone: "warn" }],
        [{ text: "fails", tone: "crit" }, { text: "this is the real case", tone: "good" }],
        [{ text: "—", tone: "warn" }, { text: "0 of 5 — worse", tone: "crit" }],
        [{ text: "—", tone: "warn" }, { text: "worse than its best member", tone: "crit" }]
      ],
      t: "diagram",
      id: "dg-7_2-04-0"
    },
    {
      t: "code",
      lang: "text",
      title: "Union of five variants (recorded earlier)",
      code: `'I want out'
   best single variant : rr=1.00
   union of 5 variants : 7 docs, rr=0.50
   recall of the union : 1.00`,
      caption: "The union is **worse** than one of its own members. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "code",
      lang: "python",
      title: "A union, and a fusion, of the same variants (executed)",
      code: `from ragkit import ids, make_store

store = make_store()

def dense(q, k=5):
    return ids(store.similarity_search(q, k=k))

def place(found, good):
    return found.index(good) + 1 if good in found else None

question, good = "the robot keeps emailing me", "api-webhooks"
variants = [
    "stop the mails",
    "turn off automatic messages",
    "too many notification events",
    "disable webhook notification",
    "the bot writes to me all the time",
]
for v in [question, *variants]:
    print(f"{v:36} place {place(dense(v), good)}")
union = list(dict.fromkeys(i for v in variants for i in dense(v)))
points = {}
for v in variants:
    for n, i in enumerate(dense(v), 1):
        points[i] = points.get(i, 0) + 1 / (n + 1)
print(
    "union:",
    len(union),
    "documents, place",
    place(union, good),
    "| fused: place",
    place(sorted(points, key=lambda i: -points[i]), good),
)`,
      out: `the robot keeps emailing me          place None
stop the mails                       place None
turn off automatic messages          place None
too many notification events         place 1
disable webhook notification         place 1
the bot writes to me all the time    place None
union: 17 documents, place 11 | fused: place 2`,
      caption: "The user's words find nothing. The variant that uses the word of the documentation does."
    },
    {
      t: "callout",
      kind: "insight",
      title: "A union has no ranking",
      body: [
        {
          t: "p",
          text: "Pooling preserves insertion order, so the five results of variant 1 occupy the top of the list regardless of quality — and the relevant document that variant 3 found at rank 1 lands behind them. Recall went to 1.00 and reciprocal rank **halved**."
        },
        {
          t: "p",
          text: "So multi-query improves recall and can degrade precision. It does not solve the problem; it **converts a recall failure into a ranking problem**, which is a good trade only because 5.1's asymmetry says ranking problems are recoverable. It therefore *requires* a reranker downstream (6.7), and without one it can leave you worse off than a single lucky rewrite."
        }
      ]
    },
    {
      t: "p",
      text: "In practice the fix is to fuse rather than concatenate: 6.5's reciprocal rank fusion over the variants' result lists gives the union an ordering, and each variant's rank-1 document competes properly. Which is the same machinery, applied to query variants instead of to retrievers."
    },
    {
      t: "h2",
      n: "05",
      id: "hyde",
      text: "HyDE",
      sub: "Embed a hypothetical answer instead of the question"
    },
    {
      kind: "flow",
      title: "HyDE rests on 5.4's asymmetry",
      caption: "A question and its answer are **different kinds of text**, so generate a plausible answer and embed **that** — because **an answer looks more like a document than a question does.** Measured here it fixes both test queries. And the caveat applies in full: **I wrote the hypothetical documents too**, so the same circularity §03 measured for rewriting applies unchanged, and the honest version of the result needs a model generating them blind.",
      cols: 3,
      nodes: [
        { id: "q", label: "A question", sub: "interrogative, short", tone: "accent" },
        { id: "a", label: "Generate a plausible answer", sub: "declarative, longer", tone: "violet" },
        { id: "e", label: "Embed that instead", sub: "it looks like a document", tone: "good" },
        { id: "f", label: "Fixes both test queries", sub: "measured", tone: "good" },
        {
          id: "c",
          label: "And I wrote the hypotheticals",
          sub: "section 03's caveat, in full",
          tone: "crit"
        }
      ],
      edges: [["q", "a"], ["a", "e"], ["e", "f"], ["f", "c"]],
      t: "diagram",
      id: "dg-7_2-05-4"
    },
    {
      t: "p",
      text: "The idea rests on 5.4's asymmetry: a question and its answer are different kinds of text, so generate a plausible answer and embed **that**, because an answer looks more like a document than a question does. Measured here, it fixes both test queries — and I wrote the hypothetical documents too, so the same caveat applies in full."
    },
    {
      t: "callout",
      kind: "trap",
      title: "The failure mode is in the name",
      body: [
        {
          t: "p",
          text: "The hypothesis is *hypothetical*. The model invents an answer, which may be wrong, and you then retrieve documents similar to the invented answer — so a confidently wrong hypothesis retrieves confidently wrong documents."
        },
        {
          t: "p",
          text: "The error is amplified rather than detected, because HyDE has no mechanism for noticing its hypothesis was false. It is the one technique in this lesson that can make retrieval worse in a way the retrieval metrics will reward, since the retrieved documents genuinely do match the (wrong) hypothesis."
        }
      ]
    },
    {
      t: "h2",
      n: "06",
      id: "cost",
      text: "The cost, and where to put the decision",
      sub: "7.1 supplies the mechanism"
    },
    {
      kind: "matrix",
      title: "Four techniques, and the one whose latency is serial",
      caption: "Three of these add one round trip and can overlap their searches. **Decomposition cannot: if the sub-questions are dependent, the retrievals are serial**, so the latency is the sum rather than the maximum — and that is the difference between +1 round trip and +n. Which is the reason the decision about *where* to put query transformation matters: a technique that is cheap in token terms can be expensive in wall-clock, and only this column shows it.",
      cols: ["Extra calls", "Extra retrievals", "Latency shape"],
      rows: ["Rewrite", "Multi-query", "Decomposition", "HyDE"],
      cells: [
        ["1", "0 - it replaces", { text: "+1 round trip", tone: "good" }],
        ["1", "n-1", "+1 round trip, n searches"],
        [
          { text: "1 + 1 per sub-question", tone: "warn" },
          "n",
          { text: "SERIAL if dependent", tone: "crit" }
        ],
        ["1, longer output", "0 - it replaces", "+1 round trip, more tokens"]
      ],
      t: "diagram",
      id: "dg-7_2-06-5"
    },
    {
      t: "table",
      head: ["technique", "extra model calls", "extra retrievals", "latency shape"],
      rows: [
        ["rewrite", "1", "0 (replaces)", "+1 round trip"],
        ["multi-query", "1", "n−1", "+1 round trip, n searches"],
        ["decomposition", "1 + 1 per sub-question", "n", "**serial** if dependent"],
        ["HyDE", "1 (longer output)", "0 (replaces)", "+1 round trip, more tokens"]
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "Retrieve first, transform only on failure",
      body: [
        {
          t: "p",
          text: "Every one of these adds at least one model call **before** retrieval, so it sits on the critical path for every query — including the 14 natural queries already answered at MRR 0.964 that needed no help at all."
        },
        {
          t: "p",
          text: "7.1's guard is what makes the better pattern possible: retrieve, check the signal, and transform only when the guard says retrieval failed. The guard measured AUC 0.943, so this is a decision that can actually be made — which is exactly why the guard comes before this lesson rather than after it."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "The transformations as stock retrievers (executed)",
      code: `from langchain_classic.retrievers.multi_query import (
    MultiQueryRetriever,
)  # pip install langchain-classic
from langchain_core.documents import Document
from pydantic import BaseModel
from fake import FakeChatModel
from ragkit import Store, Meaning

rewriter = FakeChatModel(
    ["\\n".join(variants[:4])]
)  # a real model would write these lines
multi = MultiQueryRetriever.from_llm(
    retriever=store.as_retriever(search_kwargs={"k": 3}), llm=rewriter
)
found = ids(multi.invoke(question))
print(
    "multi-query:",
    len(found),
    "documents,",
    good in found,
    "| model calls",
    len(rewriter.seen),
)

class Search(BaseModel):  # a filter and a question, as structured output
    """Search the policies."""

    query: str
    year: int | None = None

policies = Store.from_documents(
    [
        Document(f"A refund is paid within {d} days.", id=str(y), metadata={"year": y})
        for y, d in ((2023, 30), (2024, 14), (2025, 10))
    ],
    Meaning(),
)

def self_query(wanted: Search):
    return [
        d.id
        for d in policies.similarity_search(
            wanted.query,
            k=3,
            filter=lambda d: wanted.year in (None, d.metadata["year"]),
        )
    ]

print(
    "“refund policy from 2024” as text only:",
    self_query(Search(query="refund policy from 2024")),
    "| with a filter:",
    self_query(Search(query="refund policy", year=2024)),
)`,
      out: `multi-query: 10 documents, True | model calls 1
“refund policy from 2024” as text only: ['2025', '2024', '2023'] | with a filter: ['2024']`,
      caption: "`MultiQueryRetriever` is §04 as one line. For filters, let the model fill a small schema (1.5) and build the filter in your own code. `SelfQueryRetriever` does the same with a query language of its own, and it needs a translator for each store."
    },
    {
      t: "p",
      text: "`SelfQueryRetriever` is the one that does something the measurements above cannot: it moves a constraint out of the similarity search altogether. *“refund policy from 2024”* has a term that embeddings handle badly and a metadata filter handles exactly, and 5.5’s `filter=` is where it belongs. Which is also why it is the transformation with a hard failure mode of its own — a model writing your query filters is a model writing your query filters, so an unmapped field name is 11.2’s unmapped category with a database behind it."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Measure query transformation honestly",
      difficulty: "core",
      minutes: 32,
      body: [
        {
          t: "p",
          text: "Rewrite a question only if the first search looks bad, and keep the better of the two results. Compare “never”, “always” and “on failure”: how many questions are right, and how many model calls are needed?"
        }
      ],
      requirements: ["No call for a question that works", "A bad rewrite must do no harm", "Both columns in one table"],
      hint: "Use the best score as the sign of a failure, with the caution of 7.1.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# search first, rewrite only after a failure, and count what it costs
from ragkit import NATURAL

VAGUE = [
    ("the robot keeps emailing me", {"api-webhooks"}, "disable webhook notification"),
    ("I want out", {"bill-cancel-sub"}, "cancel my subscription"),
    ("am I safe if the building burns", {"ops-backup"}, "backup in another region"),
]
REWRITE = {q: r for q, _, r in VAGUE}

def best(q):
    return store.similarity_search_with_score(q, k=1)[0][1]

def build(when, model):
    def search(q):
        if when == "always" or (when == "on failure" and best(q) < 0.6):
            new = model.invoke(q).content
            if best(new) > best(q):
                return dense(new)  # keep the better of the two
        return dense(q)

    return search

cases = [(q, g) for q, g in NATURAL] + [(q, g) for q, g, _ in VAGUE]
print(f"{'rewrite':11} right at place 1  model calls for {len(cases)} questions")
for when in ("never", "always", "on failure"):
    model = FakeChatModel([lambda m: REWRITE.get(m[-1].content, m[-1].content)])
    f = build(when, model)
    print(f"{when:11} {sum(f(q)[0] in g for q, g in cases):16}  {len(model.seen):11}")`,
        out: `rewrite     right at place 1  model calls for 17 questions
never                     14            0
always                    16           17
on failure                15            1`,
        notes: [
          {
            t: "p",
            text: "The rewrites stand in a table, and they were written by somebody who knew the documents. Real rewrites will be worse. The saving in model calls is the result to look at."
          },
          {
            t: "p",
            text: "The better of the two searches wins, so a bad rewrite cannot replace a good result."
          },
          {
            t: "p",
            text: "The limit for “failure” is the problem of 7.1 again: a confident wrong result is never rewritten."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the rewriter that was evaluated by its author",
      body: [
        {
          t: "p",
          text: "A team adds query rewriting, demonstrates it on a handful of queries they wrote rewrites for, and reports a large improvement. In production the gain is a fraction of what the demo showed, and latency is up on every query."
        },
        {
          t: "p",
          text: "Their demo rewrites were written by someone who knew the corpus, so they measured the ceiling rather than the technique. Measured blind, rewrites landed on two of five attempts for one query and none of five for another — because the decisive term was a word no user or general model would produce."
        },
        {
          t: "p",
          text: "Two corrections follow. Generate the rewrites the way production will — from a model, with the prompt you will ship, and never hand-written. And gate the transformation behind a retrieval-quality check, so the latency lands on the queries that need it instead of on all of them. The second change is what makes the first affordable, since a technique that helps a tenth of queries is worth having only if it costs nothing on the other nine."
        }
      ]
    }
  ],
  takeaways: [
    "**Measure which queries fail before adding transformation** — the 14 natural queries were already at MRR 0.964.",
    "**The real failures are vague, colloquial queries plus exact terms**, at MRR 0.250.",
    "**`I want out` retrieves the order cancellation instead of the subscription one** — disambiguation, not translation.",
    "**Corpus-informed rewrites fixed all eight to MRR 1.000.**",
    "**A rewrite adds no information** — it replaces the user's words with the document's words.",
    "**Which is only possible if you know them, and I did** — so 1.000 is an upper bound, not a result.",
    "**Blind rewrites landed 2 of 5 on one query and 0 of 5 on the other.**",
    "**Because no plausible paraphrase of ‘the robot keeps emailing me’ contains ‘webhook’.**",
    "**The multi-query union scored 0.50 where its best member scored 1.00** — a union has no ranking.",
    "**So multi-query improves recall and degrades precision**, converting a recall failure into a ranking problem.",
    "**It requires a reranker downstream**, or RRF over the variants to give the union an ordering.",
    "**HyDE's failure is in its name** — a wrong hypothesis retrieves documents that genuinely match it.",
    "**Every technique adds a model call before retrieval**, on the critical path for every query.",
    "**So gate transformation behind 7.1's guard** and pay the latency only on the queries that need it."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Which query class most needed transformation in these measurements?",
        options: [
          "Ordinary, well-phrased natural-language questions",
          "Vague colloquial queries and rare exact terms",
          "Long questions that ask several things at once",
          "Queries containing negation or exclusions"
        ],
        answer: 1,
        why: "Dense retrieval handled the 14 natural questions well, so transformation would add a model call for no gain there. The failures were queries like 'I want out' and 'the robot keeps emailing me' — too vague to distinguish near-duplicate documents — plus the exact terms from 6.2. Knowing which class fails is what decides whether the technique is worth its latency at all."
      },
      {
        stem: "Why is evaluating your own hand-written rewrites misleading?",
        options: [
          "Hand-written rewrites are shorter than generated ones",
          "You know the vocabulary, so you measure the ceiling",
          "They cannot be reproduced in production code",
          "They introduce selection bias into the query set"
        ],
        answer: 1,
        why: "A rewrite works by replacing the user's words with the document's words, which requires knowing those words. Measured blind, rewrites landed on 2 of 5 attempts for one query and 0 of 5 for another, because the decisive term was one no user or general model would produce. The honest evaluation generates rewrites from the model and prompt you will actually ship."
      },
      {
        stem: "A multi-query union scored rr=0.50 where its best single variant scored 1.00. Why?",
        options: [
          "A duplicate displaced the relevant document",
          "A union keeps insertion order, not a ranking",
          "Recall and reciprocal rank cannot both rise",
          "The variants retrieved disjoint document sets"
        ],
        answer: 1,
        why: "Recall went to 1.00, so the relevant document was present; what changed is its position. Concatenating result lists puts variant 1's five documents ahead of everything else regardless of quality, so a correct rank-1 from variant 3 lands sixth. The remedy is rank fusion over the variants rather than concatenation, or a reranker downstream."
      },
      {
        stem: "Where should the decision to transform a query be made?",
        options: [
          "Always, before retrieval, since it only helps",
          "After a quality check, only for failed queries",
          "In the prompt, asking the model to rephrase",
          "At index time, by expanding the documents"
        ],
        answer: 1,
        why: "Every transformation technique adds at least one model call before retrieval, placing it on the critical path for every query — including the majority already answered well. 7.1's guard measured AUC 0.943 at separating answerable from unanswerable retrieval, which is good enough to route on, so you can retrieve first and transform only when the guard says retrieval failed."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Query transformation",
    questions: [
      {
        level: "core",
        q: "When would you add query rewriting to a RAG system?",
        strong: "A strong answer measures which queries fail first.",
        answer: [
          {
            t: "p",
            text: "After measuring which queries actually fail, because in my case it was not the ones I expected."
          },
          {
            t: "p",
            text: "The ordinary natural-language questions were already at MRR 0.964 — dense retrieval handles normal phrasing fine. The failures were vague, colloquial queries like 'I want out' and 'the robot keeps emailing me', sitting at 0.250, plus rare exact terms."
          },
          {
            t: "p",
            text: "That matters because transformation adds a model call before retrieval, so it is on the critical path for every query including the large majority that needed no help. If it only rescues a tenth of traffic, it is worth having only if it costs nothing on the other nine tenths."
          },
          {
            t: "p",
            text: "So I would gate it behind a retrieval-quality check: retrieve, look at the guard signal, and transform only on failure. I measured that guard at AUC 0.943 separating answerable from unanswerable retrieval, which is good enough to route on."
          }
        ]
      },
      {
        level: "advanced",
        q: "What is the catch with query rewriting?",
        strong: "A strong answer names the circularity and has measured it.",
        answer: [
          {
            t: "p",
            text: "It is circular, and the circularity is easy to hide from yourself. A rewrite works by replacing the user's words with the document's words — which requires knowing the document's words."
          },
          {
            t: "p",
            text: "When I measured it, hand-written rewrites fixed all eight failing queries, taking MRR from 0.250 to a perfect 1.000. But I wrote those rewrites while looking at the corpus, so what I had measured was the ceiling, not the technique."
          },
          {
            t: "p",
            text: "So I wrote the rewrites a general model would plausibly produce blind. For one query, two of five variants landed on the right document. For the other, zero of five — because the decisive term was 'webhook', and no plausible paraphrase of 'the robot keeps emailing me' contains it. Neither a user nor a model that has not seen the corpus can produce that word."
          },
          {
            t: "p",
            text: "The usual answer is multi-query — issue several variants and union them, so one good guess suffices. That has its own catch, which I also measured: the union scored 0.50 where its best single variant scored 1.00, because concatenation has no ranking and the first variant's results occupy the top. So multi-query converts a recall failure into a ranking problem. That is a reasonable trade since ranking problems are recoverable, but it requires fusing the variants properly or putting a reranker after it."
          }
        ]
      },
      {
        level: "core",
        q: "How would you decide between rewriting, multi-query and HyDE?",
        strong: "A strong answer prices each and notes they share a failure.",
        answer: [
          {
            t: "p",
            text: "They all have the same underlying limit, so I would choose mostly on cost and on how much ranking damage I can absorb."
          },
          {
            t: "p",
            text: "A single rewrite is the cheapest: one model call, and it replaces the query rather than adding retrievals. It is also the most brittle, because it is one guess at vocabulary the rewriter may not know — measured blind, mine landed two times in five on one query and zero in five on another."
          },
          {
            t: "p",
            text: "Multi-query buys robustness with that brittleness in mind: several variants, so one good guess suffices. It costs n searches and it degrades precision — I measured a union scoring 0.50 where its best member scored 1.00, because concatenation has no ranking. So I would only use it with rank fusion over the variants or a reranker after it."
          },
          {
            t: "p",
            text: "HyDE is the one I would be most cautious about, because its failure is silent and self-reinforcing. It invents an answer and retrieves documents similar to the invention, so a wrong hypothesis retrieves documents that genuinely match it — and the retrieval metrics reward that."
          },
          {
            t: "p",
            text: "Decomposition is the expensive one and the only one that addresses a different problem: a question with several parts. If the sub-questions are dependent it is serial, so the latency is additive rather than parallel."
          }
        ]
      }
    ]
  }
});
