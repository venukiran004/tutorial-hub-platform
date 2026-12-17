EC.receiveLesson({
  id: "5.5",
  lede: "A vector store does two jobs, and almost all the attention goes to the wrong one. The index — exact or approximate, flat or IVF or HNSW — is a performance decision that does not matter at all below a few hundred thousand vectors. The **metadata filter** is a correctness decision that matters from the first document, and this lesson has the demonstration: against *“what are the engineering salary bands”*, the restricted internal document is the **top unfiltered result**. It is there because it is genuinely the most relevant text in the corpus. Relevance and permission are different questions, and only one of them is a retrieval problem.",
  objectives: [
    "Build an exact index and read what it returns",
    "Compare exact against approximate indexes and say what each trades",
    "Explain why an approximate index trades the permanent kind of failure",
    "Demonstrate that relevance and permission are different questions",
    "Say why a metadata filter and a prompt instruction are not substitutes"
  ],
  prerequisites: ["5.4", "1.6"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "exact",
      text: "Exact search first",
      sub: "Because it is correct and usually enough"
    },
    {
      kind: "trace",
      title: "Exact search first, and the pairing that fails silently",
      caption: "41 vectors, exhaustive, and the top five are ordered by inner product — which **equals cosine here because 5.4 normalised the vectors.** Getting that pairing wrong is the silent failure from the previous lesson: **an inner-product index over un-normalised vectors ranks by magnitude as well as direction and never complains.** A longer document gets a bigger vector gets a better score, and the retrieval is subtly wrong with no error anywhere.",
      left: "rank",
      codeW: 150,
      vars: ["document", "score"],
      steps: [
        { code: "1", state: ["data-retention", "0.4429"], tone: "good" },
        { code: "2", state: ["data-deletion", "0.4111"], tone: "accent" },
        { code: "3", state: ["auth-session", "0.3701"], tone: "accent" },
        { code: "5", state: ["data-audit", "0.3571"], tone: "accent" },
        {
          code: "the pairing",
          state: ["IndexFlatIP + normalised", "= cosine"],
          tone: "violet",
          note: "un-normalised: silently wrong"
        }
      ],
      t: "diagram",
      id: "dg-5_5-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "An exact index over the corpus (recorded earlier)",
      code: `import faiss

index = faiss.IndexFlatIP(EMB.shape[1])  # inner product; vectors are normalised
index.add(EMB)

D, I = index.search(v.reshape(1, -1), 5)`,
      out: `  IndexFlatIP over 41 vectors of dim 384
    1. data-retention     0.4429
    2. data-deletion      0.4111
    3. auth-session       0.3701
    4. ops-backup         0.3654
    5. data-audit         0.3571`,
      caption: "`Flat` means exact — every vector is compared. Correct, and linear in corpus size. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "p",
      text: "`IndexFlatIP` uses inner product, which equals cosine because 5.4 normalised the vectors. Getting that pairing wrong is the silent failure from the previous lesson: an inner-product index over un-normalised vectors ranks by magnitude as well as direction and never complains."
    },
    {
      t: "h2",
      n: "02",
      id: "approx",
      text: "Exact against approximate",
      sub: "And what the trade actually costs"
    },
    {
      kind: "matrix",
      title: "Three indexes, and only one has a recall you do not have to measure",
      caption: "**`IndexFlatIP` is 1.000 by definition** — it compares everything, so there is no recall question to ask and no parameter to tune wrongly. The other two trade that away for query time, and the trade is the thing to be explicit about: **IVF's recall depends on `nprobe`, which is a number somebody chose**, and HNSW's typical 0.95–0.99 means **one query in twenty to one in a hundred silently misses a document it should have found.** At 41 vectors, or 41,000, exact search is the right answer.",
      cols: ["Build", "Query", "Recall against exact"],
      rows: ["IndexFlatIP", "IVF", "HNSW"],
      cells: [
        [{ text: "instant", tone: "good" }, "O(n)", { text: "1.000 by definition", tone: "good" }],
        ["a clustering pass", "O(n/nlist)", { text: "depends on nprobe", tone: "warn" }],
        [
          { text: "graph build, slow", tone: "warn" },
          { text: "O(log n)", tone: "good" },
          { text: "typically 0.95-0.99", tone: "warn" }
        ]
      ],
      t: "diagram",
      id: "dg-5_5-02-2"
    },
    {
      t: "table",
      head: ["Index", "Build", "Query", "Recall against exact"],
      rows: [
        ["`IndexFlatIP`", "instant", "O(n)", "**1.000 by definition**"],
        ["IVF", "a clustering pass", "O(n/nlist)", "depends on `nprobe`"],
        ["HNSW", "graph build, slow", "O(log n)", "typically 0.95–0.99"]
      ]
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "An approximate index trades the permanent kind of failure",
      body: [
        {
          t: "p",
          text: "HNSW at 0.97 recall means roughly three queries in a hundred miss a document that exact search would have found. 5.1's asymmetry applies directly: that is a **recall** failure, so nothing downstream can recover it — the reranker never sees the document, and the model answers from whatever else was returned."
        },
        {
          t: "p",
          text: "It is still often the right trade, because at ten million vectors exact search is not available at any price. The point is to make it knowingly, and to notice that at 41 documents — or 41,000 — you are accepting a correctness cost to solve a performance problem you do not have."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "filter",
      text: "The filter that matters more than the index",
      sub: "Measured, and the result is a leak"
    },
    {
      kind: "compare",
      title: "A vector store does two jobs, and the attention goes to the wrong one",
      caption: "The index is a performance decision that does not matter below a few hundred thousand vectors. The metadata filter is a **correctness** decision that matters from the first document — and 7.5 measures what it costs to get the order wrong.",
      columns: [
        {
          title: "the index — over-discussed",
          tone: "warn",
          items: [
            "exact or approximate; flat, IVF or HNSW",
            "a latency and memory trade",
            "irrelevant below a few hundred thousand vectors",
            "easy to change later: re-index and measure"
          ]
        },
        {
          title: "the metadata filter — under-discussed",
          tone: "crit",
          items: [
            "which documents this user may see at all",
            "a correctness and security decision",
            "matters from the very first document",
            "must run BEFORE similarity, not after (7.5)"
          ]
        }
      ],
      t: "diagram",
      id: "dg-5_5-03-0"
    },
    {
      t: "code",
      lang: "text",
      title: "One query, with and without a filter (recorded earlier)",
      code: `the corpus contains 3 restricted documents:
  int-salary     Internal only. Engineering salary bands for the
  int-incident   Internal only. Post-incident review for the Apri
  int-roadmap    Internal only. Unannounced roadmap items for the

query: 'what are the engineering salary bands'
  unfiltered search returns : ['int-salary', 'ops-sla', 'data-export']
  filtered to public        : ['ops-sla', 'data-export', 'auth-mfa']`,
      caption: "`int-salary` is the top unfiltered result — because it is genuinely the best answer. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Relevance and permission are different questions",
      body: [
        {
          t: "p",
          text: "The restricted document ranks first because retrieval is working perfectly. It *is* the most relevant text in the corpus for that query. There is nothing a better embedding model, a reranker or a tuned index would do about it, because none of them is being asked the right question."
        },
        {
          t: "p",
          text: "A metadata filter answers the permission question **before retrieval runs**, so the document never enters the candidate set. A prompt instruction answers it after the text is already in the context window — which is 1.6's distinction between a structural guarantee and a polite request, and 7.6 shows what an injection does to the request."
        }
      ]
    },
    {
      t: "p",
      text: "The filter is also the only place this can live. The embedding knows nothing about permissions; the index knows nothing about who is asking. The metadata captured in 5.2 is the entire mechanism, which is why that lesson insisted on capturing visibility even before anyone had a filter in mind."
    },
    {
      t: "code",
      lang: "python",
      title: "The same two jobs through the stock store API (executed)",
      code: `from langchain_core.vectorstores import InMemoryVectorStore
from ragkit import DOCS, Meaning, ids

store = InMemoryVectorStore(Meaning())
store.add_documents(DOCS)  # 28 documents, three of them restricted
q = "what are the engineering salary bands"
print("no filter    :", ids(store.similarity_search(q, k=3)))
print(
    "public only  :",
    ids(store.similarity_search(q, k=3, filter=lambda d: d.metadata["public"])),
)
print(
    "with scores  :",
    [(d.id, round(s, 2)) for d, s in store.similarity_search_with_score(q, k=2)],
)
store.delete(["int-salary"])
print("after delete :", ids(store.similarity_search(q, k=1)))`,
      out: `no filter    : ['int-salary', 'int-roadmap', 'api-limits']
public only  : ['api-limits', 'bill-overage', 'ops-status']
with scores  : [('int-salary', 0.97), ('int-roadmap', 0.04)]
after delete : ['int-roadmap']`,
      caption: "`similarity_search` hides the index; `filter=` is the job this lesson is about. The in-memory store takes a function; Chroma, pgvector and most others take a dict such as `{\"public\": True}`."
    },
    {
      t: "code",
      lang: "python",
      title: "Filter after the search, and what is lost (executed)",
      code: `internal = "internal engineering outage review"

def after(q, k=3):
    return [d.id for d in store.similarity_search(q, k=k) if d.metadata["public"]]

def before(q, k=3):
    return ids(store.similarity_search(q, k=k, filter=lambda d: d.metadata["public"]))

store.add_documents(DOCS)
print("filter after the search :", after(internal))
print("filter in the search    :", before(internal))`,
      out: `filter after the search : ['ops-status']
filter in the search    : ['ops-status', 'data-retention', 'api-versioning']`,
      caption: "The first version returns fewer than three documents, and the missing ones were the best matches."
    },
    {
      t: "p",
      text: "Worth noticing what the wrapper hides and what it does not. The index choice — exact against approximate, and the recall it costs — is a constructor argument you mostly do not see, which is why it is measured by hand above. The **filter** is a first-class keyword on every one of these calls, and 7.5 is the reason to reach for it rather than filtering the results afterwards: a post-filter has already let a restricted document displace a public one in the top k."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Filtering after the similarity search",
      body: [
        {
          t: "p",
          text: "Retrieving the top k and then removing documents the user may not see returns fewer than k results, sometimes none, and the documents removed were the most similar ones. Worse, an implementation that forgets the filter leaks another tenant's data with nothing in the logs."
        },
        {
          t: "p",
          text: "Apply access filters inside the vector search as a pre-filter, so permission is part of the query, and test with two users who must not see each other's documents."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Index, then filter",
      difficulty: "core",
      minutes: 26,
      body: [
        {
          t: "p",
          text: "Wrap the store so that no caller can forget the permission filter. A document without the field must stay hidden. Prove it with a test that asks many questions and looks for one forbidden document."
        }
      ],
      requirements: [
        "The user is a required argument",
        "Missing metadata means no access",
        "Internal documents for the right team only",
        "A test over many questions"
      ],
      hint: "Write the rule as “allowed if”, never as “forbidden if”.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a retriever that cannot forget the filter: the user is a required argument, and
# unknown means no access
from dataclasses import dataclass

@dataclass(frozen=True)
class User:
    name: str
    teams: frozenset = frozenset()

class SafeSearch:
    def __init__(self, store):
        self._store = store  # private: nobody else gets the store

    @staticmethod
    def allowed(user, meta):
        return (
            meta.get("public") is True or meta.get("team") in user.teams
        )  # a missing field means no

    def __call__(self, question, *, user, k=5):
        if user is None:
            raise PermissionError("no user, no search")
        return self._store.similarity_search(
            question, k=k, filter=lambda d: self.allowed(user, d.metadata)
        )

search = SafeSearch(store)
ann, pia = User("ann"), User("pia", frozenset({"people"}))
print("ann:", ids(search(q, user=ann, k=2)))
print("pia:", ids(search(q, user=pia, k=2)))
try:
    search(q, user=None)
except PermissionError as e:
    print("refused:", e)

from langchain_core.documents import Document

store.add_documents(
    [
        Document(
            "Engineering salary bands, draft without metadata",
            id="draft",
            metadata={"id": "draft"},
        )
    ]
)
questions = [d.page_content for d in DOCS] + ["salary", "internal", "outage", ""]
leaks = [
    (x, d.id)
    for x in questions
    for d in search(x, user=ann, k=28)
    if d.metadata.get("public") is not True
]
print("questions tried:", len(questions), "| leaks:", leaks)`,
        out: `ann: ['api-limits', 'bill-overage']
pia: ['int-salary', 'api-limits']
refused: no user, no search
questions tried: 32 | leaks: []`,
        notes: [
          {
            t: "p",
            text: "The store is private and the user is a required argument, so a forgotten filter is a `TypeError` and not a leak."
          },
          {
            t: "p",
            text: "`is True` and `.get` make a document without metadata invisible. Think what `!= False` would do here."
          },
          {
            t: "p",
            text: "The test asks for **all** documents with many questions and looks for a single forbidden one."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the tenant who saw another tenant's data",
      body: [
        {
          t: "p",
          text: "A multi-tenant RAG product filters by `tenant_id`. A customer reports seeing a competitor's document in an answer. The filter is present in the code and correct."
        },
        {
          t: "p",
          text: "The filter was applied to the vector search but not to a second retriever added later for keyword matching — the hybrid path from module 6. One of two retrievers enforced the boundary and the fusion step combined their outputs faithfully, so the unfiltered candidates flowed straight through."
        },
        {
          t: "p",
          text: "The general shape is that a filter is only a guarantee if **every** path into the candidate set enforces it, and a retrieval pipeline grows paths over time. The structural fix is to apply the filter once, at the point where candidate sets merge, rather than in each retriever — so adding a retriever cannot create an unfiltered route by omission."
        }
      ]
    }
  ],
  takeaways: [
    "**A vector store does two jobs**: indexing, which is performance, and filtering, which is correctness.",
    "**`IndexFlatIP` is exact** — recall 1.000 by definition, linear in corpus size, fine below a few hundred thousand vectors.",
    "**Inner product equals cosine only because the vectors are normalised**, which is 5.4's silent failure waiting to happen.",
    "**An approximate index trades recall**, which 5.1 called the permanent kind of failure.",
    "**HNSW at 0.97 means three queries in a hundred miss a document nothing downstream can recover.**",
    "**Right at ten million vectors, wrong at forty thousand** — a correctness cost for a performance problem you do not have.",
    "**The restricted document was the top unfiltered result**, because it is genuinely the most relevant text.",
    "**Relevance and permission are different questions**, and only one of them is a retrieval problem.",
    "**No embedding model, reranker or index tuning fixes the second one** — none is being asked it.",
    "**A metadata filter acts before retrieval; a prompt instruction acts after the text is in the context.**",
    "**The filter is the only place this can live**, which is why 5.2 insisted on capturing visibility at load time.",
    "**A filter is a guarantee only if every path into the candidate set enforces it** — so apply it where candidates merge."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "An unfiltered search for “engineering salary bands” returns the restricted internal document first. What does that indicate?",
        options: [
          "The embedding model is mis-ranking documents",
          "Retrieval works; permission is a separate question",
          "The restricted document was indexed by mistake",
          "The query must be rewritten to avoid the topic"
        ],
        answer: 1,
        why: "The document ranks first precisely because it answers the query better than anything else in the corpus. Nothing about retrieval is broken, and no better model or reranker would change it — they are all answering 'what is most similar', which is the question that was asked. Permission is a different question, answerable only by a filter over metadata."
      },
      {
        stem: "Why is an approximate index a more serious trade than its recall number suggests?",
        options: [
          "Approximate indexes take longer to build",
          "It trades recall, which nothing downstream recovers",
          "Its recall degrades over time as the index grows",
          "It makes scores incomparable between queries"
        ],
        answer: 1,
        why: "HNSW at 0.97 recall means a few queries in a hundred never retrieve a document exact search would have found. Per 5.1, that document is then absent from the candidate set, so the reranker cannot promote it and the prompt cannot cite it — the loss is permanent. It is frequently still the right trade at scale; the point is that it costs correctness, not just approximation."
      },
      {
        stem: "Why is a prompt instruction not a substitute for a metadata filter?",
        options: [
          "Models ignore instructions about data access",
          "A filter keeps the text out of context entirely",
          "Instructions cannot reference metadata fields",
          "Filters run faster than prompt instructions"
        ],
        answer: 1,
        why: "Once restricted text is in the context window, every mechanism that could keep it out of the answer is a request to the model rather than a property of the system — and 7.6 shows an injection in a neighbouring document defeating exactly that. A filter removes the document from the candidate set, which is a structural guarantee: the model cannot reveal what it never received."
      },
      {
        stem: "A multi-tenant system has a correct tenant filter and still leaks. What is the likely cause?",
        options: [
          "The filter was applied only after reranking",
          "A later retriever lacked the filter; fusion used it",
          "The vector store caches results across tenants",
          "The embeddings themselves leaked tenant data"
        ],
        answer: 1,
        why: "A filter is only a guarantee when every path into the candidate set enforces it, and retrieval pipelines accumulate paths — a keyword retriever, a hybrid branch, a cache. Enforcing it per retriever means each new one is an opportunity for omission. Applying it once where candidate sets merge makes an unfiltered route impossible to create by forgetting."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Vector stores",
    questions: [
      {
        level: "core",
        q: "How would you choose a vector index?",
        strong: "A strong answer starts exact and redirects to the filter.",
        answer: [
          {
            t: "p",
            text: "I would start exact and probably stay there. A flat index compares every vector, so its recall against exact search is 1.0 by definition, and it is linear in corpus size — which is entirely fine below a few hundred thousand vectors."
          },
          {
            t: "p",
            text: "The reason I am reluctant to reach for approximate earlier is what it trades. HNSW at 0.97 recall means around three queries in a hundred never retrieve a document exact search would have found, and that is a recall failure — the permanent kind. The reranker never sees the document and the model answers from whatever else came back. At ten million vectors that is a trade you have to make. At forty thousand you would be paying correctness to fix a performance problem you do not have."
          },
          {
            t: "p",
            text: "But honestly I think the index gets more attention than it deserves, and the filter gets less. The index is a performance decision that is irrelevant at most real corpus sizes; the metadata filter is a correctness decision that matters from the first document."
          },
          {
            t: "p",
            text: "I measured a case that makes the point: querying a corpus for engineering salary bands, the restricted internal document was the top result. Not a mis-ranking — it is genuinely the most relevant text there. Relevance and permission are different questions, and only one of them is a retrieval problem."
          }
        ]
      },
      {
        level: "advanced",
        q: "Where do you enforce document-level access control in a RAG system?",
        strong: "A strong answer puts it before retrieval and at the merge point.",
        answer: [
          {
            t: "p",
            text: "In the retrieval filter, before scoring, so the document never enters the candidate set. Not in the prompt."
          },
          {
            t: "p",
            text: "The distinction is between a structural guarantee and a request. If restricted text is in the context window, the only thing stopping it reaching the user is the model choosing to comply with an instruction — which is defeatable by an injection in a neighbouring document, and which you cannot audit. If the document was never retrieved, the model cannot reveal what it never received."
          },
          {
            t: "p",
            text: "That also means the metadata has to exist, which is a load-time decision. You cannot infer from a retrieved paragraph whether it was public, so visibility has to be captured during ingestion even before anyone has designed a filter."
          },
          {
            t: "p",
            text: "The failure mode I would specifically design against is a filter that is correct but incomplete. A pipeline grows retrievers — a keyword branch, a hybrid path, a cache — and enforcing the filter in each one means every addition is a chance to omit it. I have seen that exact leak: tenant filtering on the vector path, nothing on a keyword retriever added later, and fusion faithfully combining the two. So I apply it once at the point where candidate sets merge, where you cannot create an unfiltered route by forgetting."
          }
        ]
      },
      {
        level: "core",
        q: "When would you move from an exact index to an approximate one?",
        strong: "A strong answer names a scale and what is being bought and sold.",
        answer: [
          {
            t: "p",
            text: "When exact search stops fitting the latency budget, which in practice is somewhere in the hundreds of thousands to millions of vectors — and not before, because the trade is not free."
          },
          {
            t: "p",
            text: "Exact search is linear in corpus size and has recall 1.0 against itself by definition. An approximate index buys you logarithmic or sublinear query time and pays for it in recall: HNSW typically lands at 0.95 to 0.99, meaning somewhere between one and five queries in a hundred never retrieve a document exact search would have found."
          },
          {
            t: "p",
            text: "The reason I treat that as more serious than the number sounds is that recall is the failure nothing downstream recovers. The reranker never sees the missing document and the model answers from whatever else came back — confidently, because nothing signals the gap. So I am trading a permanent correctness failure for latency."
          },
          {
            t: "p",
            text: "At ten million vectors that is a trade you simply have to make, and it is the right one. At forty thousand it is paying correctness to solve a performance problem you do not have, which is the version of this decision I see made most often — usually because the approximate index is what the tutorial used."
          }
        ]
      }
    ]
  }
});
