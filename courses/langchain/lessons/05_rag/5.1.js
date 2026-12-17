EC.receiveLesson({
  id: "5.1",
  lede: "Every retrieval decision in the next three modules is an instance of one idea: **cast wide cheaply, then narrow expensively**. The order is not a preference. A document that stage one did not return cannot be recovered by stage two — precision can only reorder what recall handed it — so **a recall failure is permanent and a precision failure is recoverable**. That asymmetry is why you fetch twenty candidates to show five, why a reranker exists at all, and why the expensive model is never allowed to see the whole corpus.",
  objectives: [
    "State the two stages and why their order is fixed",
    "Explain why a recall failure is permanent",
    "Read a recall-against-k curve and say where it stops improving",
    "Justify fetching more candidates than you intend to show",
    "Name the cost ratio that forces the design"
  ],
  prerequisites: ["1.6", "genai:5.1"],
  blocks: [
    { t: "h2", n: "01", id: "two", text: "Two stages", sub: "And the order is forced" },
    {
      kind: "flow",
      title: "Cast wide cheaply, then narrow expensively",
      cols: 4,
      caption: "The order is not a preference. **Precision can only remove**, so a document stage one did not return cannot be recovered by stage two — which makes recall at the first stage the ceiling on everything after it.",
      nodes: [
        { id: "a", label: "the corpus", sub: "41 documents", tone: "accent" },
        { id: "b", label: "cast wide", sub: "fetch 20 — cheap, high recall", tone: "good" },
        { id: "c", label: "narrow", sub: "rerank — expensive, high precision", tone: "warn" },
        { id: "d", label: "the context", sub: "top 5 — what the model sees", tone: "violet" }
      ],
      edges: [["a", "b", "recall"], ["b", "c", "precision"], ["c", "d"]],
      t: "diagram",
      id: "dg-5_1-01-0"
    },
    {
      t: "table",
      head: ["Stage", "Goal", "Cost"],
      rows: [
        ["recall", "cast wide; miss nothing you need", "cheap, over everything"],
        ["precision", "narrow and order what you kept", "expensive, over few"]
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "A recall failure is permanent",
      body: [
        {
          t: "p",
          text: "Stage two can only reorder the candidates stage one produced. If the document that answers the question is not in the candidate set, no reranker, no cross-encoder and no amount of prompt engineering recovers it — the information is simply absent."
        },
        {
          t: "p",
          text: "A precision failure is different: the right document is present and badly ranked, which is a problem you can fix later in the pipeline. That asymmetry is the single most useful thing to hold on to across modules 6 and 7, because it tells you which failures to care about most."
        }
      ]
    },
    { t: "h2", n: "02", id: "curve", text: "Recall against k", sub: "Measured on the course corpus" },
    {
      kind: "trace",
      title: "Recall is complete at k=5, and k=20 still buys something",
      caption: "At k=1 **there is nothing to rerank**, so stage one's ordering *is* the final answer and any mistake it makes is the system's mistake. Recall reaches 1.000 by k=5, so **k=10 and k=20 add no recall at all** — and they are not pointless: they add **room for stage two to work**, which is a different and equally real benefit. Which is why `fetch_k` and `k` are separate parameters rather than one.",
      left: "fetch k",
      codeW: 130,
      vars: ["recall@k", "can rerank to"],
      steps: [
        { code: "1", state: ["0.571", "top-1 of 1"], tone: "crit", note: "no room at all" },
        { code: "3", state: ["0.929", "top-3 of 3"], tone: "warn" },
        { code: "5", state: ["1.000", "top-5 of 5"], changed: [0], tone: "good" },
        {
          code: "10",
          state: ["1.000", "top-5 of 10"],
          changed: [1],
          tone: "good",
          note: "no recall, more room"
        },
        { code: "20", state: ["1.000", "top-5 of 20"], tone: "good" }
      ],
      t: "diagram",
      id: "dg-5_1-02-1"
    },
    {
      t: "code",
      lang: "text",
      title: "Fetching more candidates (recorded earlier)",
      code: `fetch k    recall@k     can rerank to
1          0.571        top-1 of 1      <- no room to rerank at all
3          0.929        top-3 of 3
5          1.000        top-5 of 5
10         1.000        top-5 of 10
20         1.000        top-5 of 20
41         1.000        top-5 of 41     <- the whole corpus`,
      caption: "Recall rises with k and then stops. Everything after that point is candidates for stage two. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "p",
      text: "The programs of modules 5 to 7 use one small file, `ragkit.py`: 28 documents, labelled questions, and `Meaning`, a stand-in for an embedding model. Save it next to your programs. **Its numbers say nothing about a real model**, because the table of synonyms was written for this corpus. It shows how the parts work, and it fails where dense search fails. To use a real model, replace `Meaning()` with `OpenAIEmbeddings(...)` or `HuggingFaceEmbeddings(...)`."
    },
    {
      t: "code",
      lang: "python",
      title: "ragkit.py",
      code: `"""ragkit.py: a small support corpus, labelled questions, and an embedding without a model.

Meaning() is a stand-in. A table of synonyms plays the part of a trained model, so it finds
"stop my plan" in a text about cancelling, and it is blind to rare exact terms, as dense search is.
"""

import math
import re
import zlib
from langchain_core.cross_encoders import BaseCrossEncoder
from langchain_core.documents import Document
from langchain_core.embeddings import Embeddings
from langchain_core.vectorstores import InMemoryVectorStore

_TEXTS = """
api-idempotency|api|Supply an Idempotency-Key header on write requests. A repeated request with the same key returns the first result, so a retry is safe and never creates a duplicate.
api-limits|api|Throughput is capped at 600 requests per minute per key. Exceeding the cap returns HTTP 429 together with a Retry-After header.
api-errors|api|Every error response has a code, a message and a trace id. Codes in the 400 range are permanent, codes in the 500 range are temporary.
api-webhooks|api|Webhooks deliver events to your endpoint. After eight failed deliveries the event moves to a dead-letter queue for seven days.
api-auth|api|Send the key as a bearer token. Keys have scopes, and a key can be replaced without an interruption.
api-versioning|api|Pin a version with the API-Version header. A version is supported for 24 months after its successor appears.
api-mtls|api|Enterprise tenants can require mTLS. Upload the certificate of your authority before you turn it on.
api-pagination|api|Lists return 100 rows and a cursor. Pass the cursor to fetch the next page.
auth-reset|identity|Credential recovery. Request a signed recovery link by email. It works once and expires after 30 minutes.
auth-signin-fail|identity|Authentication failures. Five invalid credentials lock the account for 15 minutes.
auth-session|identity|A session ends after 12 hours, or after 30 minutes without activity. The user must then authenticate again.
auth-mfa|identity|A second factor can be an authenticator app or a hardware token through WebAuthn.
auth-sso|identity|Single sign-on uses SAML 2.0 with your identity provider. Users are created at the first authentication.
bill-cancel-sub|billing|Cancelling a subscription. Open Account Settings and choose Cancel. The subscription stays active until the end of the paid period.
bill-cancel-trial|billing|Cancelling a trial. Choose End trial in Billing before day 14. Nothing is charged.
bill-cancel-order|billing|Cancelling an order. Open the order from the Orders list and choose Cancel. This is only possible before the order has shipped.
bill-refund|billing|A refund is paid to the original card within 10 days. Annual subscriptions are refundable for 30 days.
bill-overage|billing|Usage above the plan is charged at the end of the month at the overage rate.
bill-payment-method|billing|If a card is refused, we repeat the payment after three days. Change the card in Billing.
bill-tax|billing|VAT is added in the EU. With a valid VAT number the reverse charge applies.
data-retention|platform|Retention defaults to 90 days. Enterprise tenants can configure between 30 and 730 days.
data-deletion|platform|Erasure requests for personal data complete within 30 days in production and 35 days in backups.
ops-backup|platform|Backups run every night and are stored in a second region for 35 days.
ops-status|platform|Outages and maintenance are announced on the status page. Subscribe for messages.
ops-cancel-report|platform|Cancelling a report. A scheduled report can be cancelled while it is running.
int-salary|people|Internal only. Engineering salary bands for the current year.
int-incident|platform|Internal only. Review of the outage in April.
int-roadmap|product|Internal only. Unannounced roadmap items for the next quarter.
"""
DOCS = [
    Document(
        text, id=i, metadata={"id": i, "team": team, "public": not i.startswith("int-")}
    )
    for i, team, text in (line.split("|") for line in _TEXTS.strip().splitlines())
]
PUBLIC = [d for d in DOCS if d.metadata["public"]]
BY_ID = {d.id: d for d in DOCS}

NATURAL = [
    ("how long do you keep my information", {"data-retention", "data-deletion"}),
    ("stop my plan renewing", {"bill-cancel-sub"}),
    ("I forgot my password", {"auth-reset"}),
    ("how do I make retrying a write safe", {"api-idempotency"}),
    ("how many calls can I make before being throttled", {"api-limits"}),
    ("I ordered the wrong thing and want to stop it", {"bill-cancel-order"}),
    ("how long before I get signed out", {"auth-session"}),
    ("when do I get my money back", {"bill-refund"}),
    ("my card was declined", {"bill-payment-method"}),
    ("quit the free test period", {"bill-cancel-trial"}),
    ("is the service down", {"ops-status"}),
    ("use our company login", {"auth-sso"}),
    ("protect the login with my phone", {"auth-mfa"}),
    ("do you have a copy if something breaks", {"ops-backup"}),
]
EXACT = [
    ("mTLS", {"api-mtls"}),
    ("SAML 2.0", {"auth-sso"}),
    ("WebAuthn", {"auth-mfa"}),
    ("Retry-After", {"api-limits"}),
    ("dead-letter queue", {"api-webhooks"}),
    ("Idempotency-Key", {"api-idempotency"}),
    ("reverse charge", {"bill-tax"}),
    ("API-Version", {"api-versioning"}),
]
UNANSWERABLE = [
    "how do I integrate with Salesforce",
    "can I pay in Bitcoin",
    "what is the airspeed of a swallow",
    "who won the match",
    "do you sell shoes",
]

_CONCEPTS = [c.split() for c in """
cancel cancelling cancelled stop quit end leave terminate
subscription subscriptions plan renewing renewal membership
order orders ordered bought
trial free test period
refund refundable money back reimbursed
card payment pay paid declined refused
retention keep stored store long information data erasure deletion personal
password credential credentials recovery forgot reset
authenticate authentication login log signin signed sign session
out inactivity activity expires ends
second factor phone authenticator protect
single company identity provider
retry retrying repeated duplicate duplicates safe write
requests calls throughput capped throttled limit rate many
outage outages maintenance status down service
backup backups copy breaks night region
error errors code codes permanent temporary
report scheduled
salary bands engineering
events deliveries deliver webhooks notification
""".strip().splitlines()]
_INDEX = {w: i for i, words in enumerate(_CONCEPTS) for w in words}
_STOP = set(
    "a an and are as at be by can do does for from have how i if in is it its my of on only or our that the then this to use want was when will with you your".split()
)

def words(text):
    return re.findall(r"[a-z0-9]+(?:[-.][a-z0-9]+)*", text.lower())

class Meaning(Embeddings):
    """A deterministic embedding: 22 dimensions of meaning and 16 of noise for unknown words."""

    size = len(_CONCEPTS) + 16

    def embed_query(self, text):
        v = [0.0] * self.size
        for w in words(text):
            if w in _INDEX:
                v[_INDEX[w]] += 1.0
            elif w not in _STOP:
                v[len(_CONCEPTS) + zlib.crc32(w.encode()) % 16] += 0.35
        if not any(v):
            v[-1] = 1.0  # nothing but stop words
        n = math.sqrt(sum(x * x for x in v))
        return [x / n for x in v]

    def embed_documents(self, texts):
        return [self.embed_query(t) for t in texts]

class Store(InMemoryVectorStore):
    def _select_relevance_score_fn(self):  # needed for a score threshold
        return lambda cosine: max(0.0, cosine)

def make_store(docs=PUBLIC):
    return Store.from_documents(docs, Meaning())

def ids(docs):
    return [d.metadata["id"] for d in docs]

def score(search, queries, k=5):
    """search(question) returns ids. Gives recall@k and MRR."""
    recall = rr = 0.0
    for q, good in queries:
        got = search(q)
        recall += len(good & set(got[:k])) / len(good)
        rr += next((1 / r for r, i in enumerate(got, 1) if i in good), 0.0)
    return round(recall / len(queries), 3), round(rr / len(queries), 3)

class PairScore(BaseCrossEncoder):
    """Stands in for a cross-encoder: it sees question and text together, so a rare exact word counts."""

    def __init__(self):
        self.pairs = 0

    def score(self, text_pairs):
        self.pairs += len(text_pairs)
        out = []
        for q, t in text_pairs:
            asked, there = set(words(q)) - _STOP, set(words(t))
            meant = {_INDEX[w] for w in there if w in _INDEX}
            s = sum(
                3.0 if w in there else 1.0 if _INDEX.get(w) in meant else -1.0
                for w in asked
            )
            out.append(s / (len(asked) or 1))
        return out`,
      caption: "Save this file. All programs of modules 5 to 7 import it."
    },
    {
      t: "code",
      lang: "python",
      title: "Recall against k, without a model (executed)",
      code: `from ragkit import EXACT, NATURAL, PUBLIC, ids, make_store, score

store = make_store()

def dense(q, k):
    return ids(store.similarity_search(q, k=k))

print("fetch k   ordinary questions   exact terms")
for k in (1, 3, 5, 10, 25):
    (r1, _), (r2, _) = (score(lambda q: dense(q, k), qs, k) for qs in (NATURAL, EXACT))
    print(f"{k:7}   {r1:18.3f}   {r2:11.3f}")`,
      out: `fetch k   ordinary questions   exact terms
      1                0.964         0.250
      3                1.000         0.500
      5                1.000         0.750
     10                1.000         1.000
     25                1.000         1.000`,
      caption: "The ordinary questions are complete early. The exact terms need many candidates, and a second stage that can bring them to the top (6.7)."
    },
    {
      t: "p",
      text: "At k=1 there is nothing to rerank, so stage one's ordering is the final answer and any mistake it makes is the system's mistake. By k=5 recall is complete on this corpus, and k=10 or k=20 adds no recall — it adds **room for stage two to work**, which is a different and equally real benefit."
    },
    {
      t: "callout",
      kind: "mental",
      title: "Mental model: fetch_k and k are different numbers",
      body: [
        {
          t: "p",
          text: "The number you fetch and the number you show are separate decisions, and conflating them is the most common structural mistake in a retrieval pipeline. Fetching five to show five means your reranker has nothing to do; fetching twenty to show five is what makes it worth having."
        },
        {
          t: "p",
          text: "6.6's `fetch_k` and 6.7's candidate count are both this parameter under different names, which is why it is worth naming once here."
        }
      ]
    },
    { t: "h2", n: "03", id: "cost", text: "The cost ratio", sub: "Which is what forces the split" },
    {
      kind: "flow",
      title: "The ratio is the whole argument for two stages",
      caption: "Dense retrieval over the whole corpus is a few milliseconds a query, because documents are embedded **once**. A cross-encoder scores **a query-document pair**, so it costs roughly **a hundred times more per document scored** — 6.1 measures it. Which settles the architecture without any further argument: **you cannot afford the expensive model over everything, and you cannot trust the cheap model's ordering.** So: cheap over everything to build a candidate set, expensive over the candidates to order them.",
      cols: 3,
      nodes: [
        { id: "d", label: "Dense: documents embedded once", sub: "a few ms per query", tone: "good" },
        { id: "c", label: "Cross-encoder: scores a pair", sub: "about 100x per document", tone: "crit" },
        { id: "a", label: "Cannot afford it over everything", sub: "so not one stage", tone: "crit" },
        { id: "t", label: "Cannot trust the cheap ordering", sub: "so not one stage either", tone: "crit" },
        {
          id: "s",
          label: "Cheap for the candidates, dear for the order",
          sub: "which is the only option left",
          tone: "good"
        }
      ],
      edges: [["d", "a"], ["c", "a"], ["c", "t"], ["a", "s"], ["t", "s"]],
      t: "diagram",
      id: "dg-5_1-03-2"
    },
    {
      t: "p",
      text: "Dense retrieval over the whole corpus took a few milliseconds per query. A cross-encoder scores a **query-document pair** rather than embedding documents once, so it costs roughly a hundred times more per document scored — 6.1 measures it."
    },
    {
      t: "p",
      text: "That ratio is the entire argument. You cannot afford the expensive model over every document, and you cannot trust the cheap model's ordering. So: cheap over everything to build a candidate set, expensive over the candidates to order them."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Reranking more candidates than retrieval found",
      body: [
        {
          t: "p",
          text: "Teams often tune the reranker when answers are wrong, but a reranker can only reorder what retrieval returned. If the relevant document was not in the candidates, no reranker can recover it, and the tuning effort is wasted."
        },
        {
          t: "p",
          text: "Measure recall at the candidate count before touching precision. Fix recall first — the query, the index or the candidate count — and only then tune the reranker."
        }
      ]
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Measure the recall curve",
      difficulty: "core",
      minutes: 22,
      body: [
        {
          t: "p",
          text: "Measure, for five values of `fetch_k`: is the right document among the candidates, where does it stand after a second stage, and how many pairs did the second stage score? Choose a value and give the reason."
        }
      ],
      requirements: [
        "Recall of the candidates and MRR after stage two",
        "The cost in scored pairs",
        "The list of questions that stage one lost"
      ],
      hint: "Fetch many ids, score each pair, sort, keep five.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# choose fetch_k from a measurement: where does recall stop, and what does a second
# stage cost up to there?
from ragkit import BY_ID, PairScore

pair = PairScore()

def two_stage(q, fetch, k=5):
    found = dense(q, fetch)
    scores = pair.score([(q, BY_ID[i].page_content) for i in found])
    return [i for _, i in sorted(zip(scores, found), key=lambda x: -x[0])][:k]

print("fetch  in the candidates  first place (MRR)  pairs scored per question")
for fetch in (5, 10, 15, 20, 25):
    pair.pairs = 0
    there = score(lambda q: dense(q, fetch), EXACT, fetch)[0]
    _, mrr = score(lambda q: two_stage(q, fetch), EXACT)
    print(f"{fetch:5}  {there:17.3f}  {mrr:17.3f}  {pair.pairs / len(EXACT):9.0f}")
lost = [q for q, good in EXACT if not good & set(dense(q, 5))]
print("no second stage can help these at fetch 5:", lost)`,
        out: `fetch  in the candidates  first place (MRR)  pairs scored per question
    5              0.750              0.750          5
   10              1.000              1.000         10
   15              1.000              1.000         15
   20              1.000              1.000         20
   25              1.000              1.000         25
no second stage can help these at fetch 5: ['dead-letter queue', 'Idempotency-Key']`,
        notes: [
          {
            t: "p",
            text: "The place in the answer list can only be as good as the candidate list. Compare the two columns in each row."
          },
          {
            t: "p",
            text: "The cost grows with every candidate, so the right number is where recall stops to rise."
          },
          {
            t: "p",
            text: "The last line names the questions that stage one lost. More work in stage two cannot bring them back."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the reranker that changed nothing",
      body: [
        {
          t: "p",
          text: "A team adds a cross-encoder reranker to improve answer quality. Latency rises, cost rises, and the measured retrieval metrics are unchanged to three decimal places."
        },
        {
          t: "p",
          text: "The retriever was configured with `k=5` and the reranker reorders the top 5 to produce 5. It is sorting a list and then returning all of it, so the set handed to the model is identical and only the order within it changed — which affects nothing if the prompt concatenates all five anyway."
        },
        {
          t: "p",
          text: "The fix is to separate the two numbers: fetch twenty, rerank, keep five. The general check is that a reranker only has value when `fetch_k > k`, and the gap between them is the amount of work it is allowed to do. That is a one-line configuration change that turns a pure cost increase into the thing it was bought for."
        }
      ]
    }
  ],
  takeaways: [
    "**Two stages: cast wide cheaply, then narrow expensively.**",
    "**A recall failure is permanent** — stage two can only reorder what stage one returned.",
    "**A precision failure is recoverable**, because the right document is present and merely misranked.",
    "**Recall rises with k and then stops** — complete by k=5 on this corpus.",
    "**Fetching beyond that k adds no recall and adds room for stage two to work.**",
    "**At k=1 there is nothing to rerank**, so stage one's ordering is the final answer.",
    "**`fetch_k` and `k` are different numbers**, and conflating them is the commonest structural mistake.",
    "**A reranker only has value when `fetch_k > k`**, and the gap is the work it is allowed to do.",
    "**A cross-encoder costs roughly 100x more per document** than an embedding lookup.",
    "**Which is the whole argument for the split**: cheap over everything, expensive over few."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Why is a recall failure worse than a precision failure?",
        options: [
          "Recall is much harder to measure in practice",
          "Stage two cannot recover a document never fetched",
          "Recall failures are far more common in practice",
          "The model's own judgement catches precision errors"
        ],
        answer: 1,
        why: "Reranking, diversity selection and prompt engineering all operate on the candidate set, so a document that is absent from it is absent from the answer — permanently. A misranked document is still present and can be reordered later in the pipeline. That asymmetry is what tells you which failures to prioritise across the whole of modules 6 and 7."
      },
      {
        stem: "Recall is complete at k=5. What does fetching k=20 buy?",
        options: [
          "Nothing; the extra fetch is wasted work",
          "Room for stage two to reorder candidates",
          "Higher recall on queries outside the test set",
          "Lower latency, because the index is warmed"
        ],
        answer: 1,
        why: "Recall measures whether the relevant document is in the set, and that is already satisfied. The extra fifteen candidates give a reranker something to work with — without them it is sorting a list and returning all of it. That is why fetch_k and k are separate decisions, and why setting them equal makes a reranker a pure cost."
      },
      {
        stem: "A team adds a reranker with k=5 and sees no metric change. Why?",
        options: [
          "The reranker model is too small to help",
          "fetch_k equals k, so the set is unchanged",
          "Rerankers only help with several relevant docs",
          "The metrics cannot capture reranking benefits"
        ],
        answer: 1,
        why: "With fetch_k = k the reranker sorts the candidate list and then returns all of it, so the set is identical and only the internal order differs — which affects nothing if the prompt concatenates every chunk anyway. Fetching twenty to keep five gives the reranker fifteen documents' worth of work to do, and that gap is where its value lives."
      },
      {
        stem: "What forces the two-stage design rather than scoring everything with the best model?",
        options: [
          "Vector stores do not expose cross-encoder scoring",
          "Scoring each pair costs ~100x an embedding lookup",
          "Cross-encoders cannot be batched across documents",
          "Embedding models are better on long documents"
        ],
        answer: 1,
        why: "An embedding is computed once per document and reused for every query; a cross-encoder must run per query-document pair, so its cost scales with corpus size times query volume. That makes it unaffordable over a whole corpus and affordable over twenty candidates — which is exactly the shape the two stages encode."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "The retrieval mental model",
    questions: [
      {
        level: "core",
        q: "How do you think about designing a retrieval pipeline?",
        strong: "A strong answer is two stages and the asymmetry between them.",
        answer: [
          {
            t: "p",
            text: "Two stages: cast wide cheaply, then narrow expensively. Stage one's job is to miss nothing you need; stage two's job is to order what stage one kept."
          },
          {
            t: "p",
            text: "The property that organises everything else is that those two failures are not symmetric. Stage two can only reorder the candidates stage one produced, so a document that was never retrieved cannot be recovered by a reranker, by diversity selection or by anything in the prompt. A recall failure is permanent; a precision failure is recoverable."
          },
          {
            t: "p",
            text: "So when I am tuning, I treat recall as the thing to protect and precision as the thing to improve. If recall is incomplete, nothing downstream matters yet."
          },
          {
            t: "p",
            text: "The practical form of that is keeping fetch_k and k as separate numbers. I measured recall on a small corpus reaching 1.0 by k equals five — so fetching twenty adds no recall at all, and what it adds is fifteen documents' worth of work for the reranker. Setting them equal is the commonest structural mistake, and it turns a reranker into a pure cost increase."
          }
        ]
      },
      {
        level: "advanced",
        q: "Why not score every document with the best available model?",
        strong: "A strong answer gives the cost structure, not just 'it is slow'.",
        answer: [
          {
            t: "p",
            text: "Because of how the costs scale differently. An embedding is computed once per document, stored, and reused for every query forever — so the per-query cost is a vector comparison, which is microseconds."
          },
          {
            t: "p",
            text: "A cross-encoder cannot do that. It scores a query-document pair jointly, which is what makes it more accurate, and it means there is nothing to precompute. The cost is corpus size times query volume, every time, which is roughly a hundred times more per document scored."
          },
          {
            t: "p",
            text: "So scoring everything with the accurate model is not slightly expensive, it is a different complexity class. Over a corpus of any size it is simply not available."
          },
          {
            t: "p",
            text: "Which is why the design is forced rather than chosen. You cannot afford the expensive model over everything and you cannot trust the cheap one's ordering, so you use the cheap one to reduce the problem from a corpus to twenty candidates and then spend the accurate model there. Every retrieval architecture I have seen is a variation on that."
          }
        ]
      },
      {
        level: "core",
        q: "What is the first thing you would measure on a new retrieval system?",
        strong: "A strong answer is the recall curve, with a reason.",
        answer: [
          {
            t: "p",
            text: "Recall against k, over a labelled query set. Before anything about reranking, chunk sizes or prompts."
          },
          {
            t: "p",
            text: "The reason is that recall is the thing nothing downstream can fix. Every other component in the pipeline operates on the candidate set stage one produced, so if the relevant document is not in it, no reranker promotes it and no prompt cites it. I want to know where that failure sits before I spend effort anywhere else."
          },
          {
            t: "p",
            text: "The curve itself is informative beyond the single number. On the corpus I measured, recall went 0.571 at k=1, 0.929 at k=3, and 1.0 from k=5 onward. So k=10 and k=20 add no recall at all — what they add is candidates for a second stage to reorder."
          },
          {
            t: "p",
            text: "Which tells me two actionable things. One, where to set fetch_k: somewhere past the point recall flattens. Two, whether a reranker is worth buying yet — if recall is still climbing at my current k, raising k is the cheaper improvement and I should do that first."
          }
        ]
      }
    ]
  }
});
