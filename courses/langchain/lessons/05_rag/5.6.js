EC.receiveLesson({
  id: "5.6",
  lede: "A retriever is one method — query in, `List[Document]` out — and that narrowness is the point. Because it is a `Runnable`, it composes with everything from module 2, which is what lets 5.7 write a whole RAG pipeline as one expression instead of a function calling things in order. The design question this lesson settles is which knobs belong on the **retriever** and which on the **store**, and there is a clean rule: anything that can differ between two concurrent queries belongs on the retriever; anything that would require rebuilding the index belongs on the store.",
  objectives: [
    "State the retriever interface and what it abstracts",
    "Show that a retriever is a Runnable and compose it",
    "Separate per-query configuration from index-level configuration",
    "Apply the rule that decides which is which",
    "Explain why this makes a one-expression RAG pipeline possible"
  ],
  prerequisites: ["5.5", "2.2"],
  blocks: [
    { t: "h2", n: "01", id: "interface", text: "One method", sub: "Query in, documents out" },
    {
      kind: "flow",
      title: "A retriever is one method, and that narrowness is the point",
      cols: 3,
      caption: "Query in, `List[Document]` out. Because it is a `Runnable` it composes with everything from module 2 — which is what lets 5.7 write the whole pipeline as one expression rather than a function with six steps in it.",
      nodes: [
        { id: "q", label: "a query string", sub: "the only input", tone: "accent" },
        { id: "r", label: "Retriever", sub: "a Runnable — so it pipes", tone: "violet" },
        { id: "d", label: "List[Document]", sub: "always k of them (7.1)", tone: "teal" }
      ],
      edges: [["q", "r"], ["r", "d"]],
      t: "diagram",
      id: "dg-5_6-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "The whole interface (recorded earlier)",
      code: `r = store.as_retriever(search_kwargs={"k": 3})
docs = r.invoke("how do I stop duplicate charges")`,
      out: `  invoke() ->
    api-idempotency    Supply an Idempotency-Key header on write requ
    auth-signin-fail   Authentication failures. Repeated invalid cred
    data-deletion      Erasure requests complete within 30 days in pr`,
      caption: "A string goes in; documents come out. Nothing about vectors appears in the signature. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "code",
      lang: "python",
      title: "One method (executed)",
      code: `from ragkit import DOCS, PUBLIC, Meaning, ids, make_store

store = make_store()
retriever = store.as_retriever(search_kwargs={"k": 3})
for d in retriever.invoke("how do I make retrying a write safe"):
    print(f"{d.id:18} {d.page_content[:60]}")`,
      out: `api-idempotency    Supply an Idempotency-Key header on write requests. A repeat
api-pagination     Lists return 100 rows and a cursor. Pass the cursor to fetch
auth-signin-fail   Authentication failures. Five invalid credentials lock the a`,
      caption: "A string goes in; documents come out. Nothing about vectors appears in the signature."
    },
    {
      t: "p",
      text: "That signature is what makes a retriever substitutable. A BM25 retriever (6.3), a hybrid retriever (6.5), a reranking retriever (6.7) and a web search all satisfy it, so the pipeline that consumes them does not change when you swap one for another — which is the whole reason module 6 can iterate on retrieval without touching module 7's generation code."
    },
    { t: "h2", n: "02", id: "runnable", text: "And it is a Runnable", sub: "So it composes" },
    {
      kind: "flow",
      title: "A retriever pipes, so RAG is an expression rather than a function",
      caption: "`has invoke/batch/stream: True`, so `r | format_docs` is a valid chain and the retrieved documents flow into a formatter the way any value flows into any step. **That single fact is what lets 5.7 write the whole pipeline as one LCEL expression** instead of as a function that calls a retriever, formats the result and then calls a model. The uniformity from 1.1 arriving where it pays most.",
      cols: 3,
      nodes: [
        { id: "r", label: "The retriever has invoke", sub: "and batch, and stream", tone: "accent" },
        { id: "p", label: "r | format_docs", sub: "a valid chain", tone: "good" },
        { id: "e", label: "So RAG is an expression", sub: "5.7, not a function", tone: "violet" },
        {
          id: "u",
          label: "1.1's uniformity, where it pays most",
          sub: "nothing special was added for retrieval",
          tone: "teal"
        }
      ],
      edges: [["r", "p"], ["p", "e"], ["e", "u"]],
      t: "diagram",
      id: "dg-5_6-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "A retriever in a pipe (recorded earlier)",
      code: `def format_docs(docs):
    return "\\n\\n".join("[%s] %s" % (d.metadata["id"], d.page_content) for d in docs)

(r | format_docs).invoke("what happens if I exceed the rate limit")`,
      out: `  has invoke/batch/stream: True

  r | format_docs ->
    [api-limits] Throughput is capped at 600 requests per minute per key. Exceeding the cap returns HTTP 429 together with a`,
      caption: "`invoke`, `batch` and `stream` all present — so a retriever is a pipeline step like any other. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "code",
      lang: "python",
      title: "The same in a pipe (executed)",
      code: `def format_docs(docs):
    return "\\n\\n".join(f"[{d.metadata['id']}] {d.page_content}" for d in docs)

print(
    (store.as_retriever(search_kwargs={"k": 1}) | format_docs).invoke(
        "how many calls can I make"
    )
)
print("as a batch:", [len(x) for x in retriever.batch(["refund", "password"])])`,
      out: `[api-limits] Throughput is capped at 600 requests per minute per key. Exceeding the cap returns HTTP 429 together with a Retry-After header.
as a batch: [3, 3]`,
      caption: "A plain function after `|` becomes a step of the chain."
    },
    {
      t: "callout",
      kind: "insight",
      title: "This is why 5.7 is one expression",
      body: [
        {
          t: "p",
          text: "Because the retriever is a `Runnable` and 2.2's dict literal becomes a `RunnableParallel`, a RAG pipeline can be written as `{\"context\": retriever | format_docs, \"question\": RunnablePassthrough()} | prompt | model | parser` — one expression, with the retrieval and the question travelling in parallel."
        },
        {
          t: "p",
          text: "The alternative is a function that calls the retriever, formats the result, builds a prompt and calls the model. It works identically and loses what module 2 built: streaming, batching, per-step configuration and a trace that names each stage. The composability is not an aesthetic preference."
        }
      ]
    },
    { t: "h2", n: "03", id: "where", text: "Retriever or store?", sub: "And the rule that decides" },
    {
      kind: "matrix",
      title: "Store or retriever, decided by what varies per request",
      caption: "The dividing line is **what varies per call**. `k`, a metadata filter and a score threshold all vary by caller, so they belong to the retriever. The index type and the embedding model are **properties of the data at rest** — changing the embedding model means reindexing everything. And the practical consequence is sharp: **a store built per request to carry a tenant filter rebuilds or re-wraps the index on every call**, which is the structural mistake behind a surprising number of slow RAG systems.",
      cols: ["Belongs to", "Why"],
      rows: ["k", "a metadata filter", "a score threshold", "the index type", "the embedding model"],
      cells: [
        [{ text: "retriever", tone: "good" }, "a per-query decision"],
        [{ text: "retriever", tone: "good" }, { text: "it varies by caller", tone: "violet" }],
        [{ text: "retriever", tone: "good" }, "7.1 makes it a guard"],
        [{ text: "store", tone: "accent" }, "a property of the data at rest"],
        [{ text: "store", tone: "accent" }, "changing it means reindexing everything"]
      ],
      t: "diagram",
      id: "dg-5_6-03-2"
    },
    {
      t: "table",
      head: ["Setting", "Belongs to", "Why"],
      rows: [
        ["`k`", "retriever", "a per-query decision — 5.1's `fetch_k` against `k`"],
        ["a metadata filter", "retriever", "it varies by caller (5.5)"],
        ["the index type", "store", "a property of the data at rest"],
        ["the embedding model", "store", "changing it means reindexing everything"],
        ["a score threshold", "retriever", "7.1 makes it a guard"]
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "The rule",
      body: [
        {
          t: "p",
          text: "**Anything that can differ between two concurrent queries belongs on the retriever. Anything that would require rebuilding the index belongs on the store.**"
        },
        {
          t: "p",
          text: "Two users searching at the same moment need different filters and may want different values of `k`; neither can want a different embedding model, because the vectors are already written. That is the same separation 2.9 drew between configuration and construction, arriving from a different direction."
        }
      ]
    },
    {
      t: "p",
      text: "The practical consequence is that a per-request filter must be a retriever-level argument, not a store-level one. A store built per request to carry a tenant filter rebuilds or re-wraps the index on every call, which is the structural mistake behind a surprising number of slow RAG systems."
    },
    {
      t: "code",
      lang: "python",
      title: "as_retriever, and the three things it configures (executed)",
      code: `q = "stop my plan renewing"
for title, r in (
    ("top 4", store.as_retriever(search_kwargs={"k": 4})),
    (
        "threshold .5",
        store.as_retriever(
            search_type="similarity_score_threshold",
            search_kwargs={"k": 4, "score_threshold": 0.5},
        ),
    ),
    (
        "mmr",
        store.as_retriever(
            search_type="mmr", search_kwargs={"k": 4, "fetch_k": 20, "lambda_mult": 0.5}
        ),
    ),
):
    print(f"{title:13}", ids(r.invoke(q)))
print(
    "no answer    ",
    store.as_retriever(
        search_type="similarity_score_threshold",
        search_kwargs={"k": 4, "score_threshold": 0.5},
    ).invoke("who sells shoes"),
)`,
      out: `top 4         ['bill-cancel-sub', 'bill-overage', 'bill-cancel-trial', 'bill-refund']
threshold .5  ['bill-cancel-sub', 'bill-overage']
mmr           ['bill-cancel-sub', 'bill-overage', 'auth-sso', 'auth-mfa']
no answer     []`,
      caption: "One line each, and the middle one changes the output **contract**: it can return fewer documents, or none. `InMemoryVectorStore` does not support the threshold by itself; `make_store` in `ragkit` adds the missing method."
    },
    {
      t: "code",
      lang: "python",
      title: "What changes per request goes into the call (executed)",
      code: `from langchain_core.runnables import ConfigurableField

flexible = (
    make_store(DOCS)
    .as_retriever(search_kwargs={"k": 3})
    .configurable_fields(search_kwargs=ConfigurableField(id="search"))
)
for who, allow in (("ann", lambda d: d.metadata["public"]), ("pia", lambda d: True)):
    print(
        who,
        ids(
            flexible.invoke(
                "salary bands",
                config={"configurable": {"search": {"k": 2, "filter": allow}}},
            )
        ),
    )`,
      out: `ann ['ops-cancel-report', 'ops-status']
pia ['int-salary', 'int-roadmap']`,
      caption: "One store for all users. The filter and `k` travel with the call."
    },
    {
      t: "p",
      text: "The threshold form is the interesting one, because it is the only configuration here that lets a retriever return **fewer than k documents** — or none at all. 7.1 is the measurement that makes it worth knowing: a plain retriever always returns k whether anything matched or not, so *“nothing relevant”* is not a result it can express. And `search_type=\"mmr\"` is 6.6’s diversity problem as a keyword argument, with `lambda_mult` as the relevance-against-diversity dial."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Configuring k on the store and forgetting it per query",
      body: [
        {
          t: "p",
          text: "Setting k on the vector store makes every retriever built from it inherit the same value, so a query type that needs more candidates — or a reranking stage that needs more to choose from — gets the same five as everything else."
        },
        {
          t: "p",
          text: "Set search parameters on the retriever for each use, following the rule in the lesson: anything that varies by query belongs on the retriever, anything fixed by the data belongs on the store."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Compose a retriever",
      difficulty: "core",
      minutes: 22,
      body: [
        {
          t: "p",
          text: "Write a `BaseRetriever` of your own: documents with a rare word of the question come first, the rest comes from a vector store. Each document says how it was found, and a callback sees both retrievers."
        }
      ],
      requirements: [
        "Subclass of `BaseRetriever` with one method",
        "No document twice",
        "The way it was found is in the metadata",
        "Events of both retrievers"
      ],
      hint: "The method is `_get_relevant_documents(self, query, *, run_manager)`.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a retriever of your own: subclass BaseRetriever, and it has invoke, batch, async and
# callbacks
from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.retrievers import BaseRetriever
from langchain_core.documents import Document
from ragkit import words

class KeywordFirst(BaseRetriever):
    """Looks for an exact rare term first and asks the vector store for the rest."""

    docs: list
    fallback: BaseRetriever
    k: int = 3

    def _get_relevant_documents(self, query, *, run_manager):
        asked = [
            w
            for w in words(query)
            if sum(w in words(d.page_content) for d in self.docs) in (1, 2)
        ]
        exact = [d for d in self.docs if any(w in words(d.page_content) for w in asked)]
        rest = [
            d
            for d in self.fallback.invoke(
                query, config={"callbacks": run_manager.get_child()}
            )
            if d.id not in {e.id for e in exact}
        ]
        return [
            Document(d.page_content, id=d.id, metadata={**d.metadata, "found_by": how})
            for how, ds in (("word", exact), ("meaning", rest))
            for d in ds
        ][: self.k]

class Log(BaseCallbackHandler):
    def on_retriever_end(self, documents, **kw):
        print("   event: retriever returned", len(documents))

mine = KeywordFirst(
    docs=PUBLIC, fallback=make_store().as_retriever(search_kwargs={"k": 5})
)
for q in ("Retry-After", "I forgot my password"):
    print(q)
    out = mine.invoke(q, config={"callbacks": [Log()]})
    print("  ", [(d.id, d.metadata["found_by"]) for d in out])`,
        out: `Retry-After
   event: retriever returned 5
   event: retriever returned 3
   [('api-limits', 'word'), ('bill-overage', 'meaning'), ('ops-status', 'meaning')]
I forgot my password
   event: retriever returned 5
   event: retriever returned 3
   [('auth-reset', 'meaning'), ('auth-signin-fail', 'meaning'), ('ops-backup', 'meaning')]`,
        notes: [
          {
            t: "p",
            text: "You write one method. `invoke`, `batch`, `ainvoke` and the events come from the base class."
          },
          {
            t: "p",
            text: "`run_manager.get_child()` puts the inner retriever under the outer one in a trace (4.2)."
          },
          {
            t: "p",
            text: "`found_by` in the metadata costs nothing and answers the first question of every debugging session."
          },
          {
            t: "p",
            text: "The documents are copied before the metadata is changed, so that the store stays as it was."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the RAG system that got slower with every tenant",
      body: [
        {
          t: "p",
          text: "A team adds per-tenant filtering by constructing a vector store inside the request handler with the tenant's documents. Correct, and latency grows with the number of tenants onboarded. Profiling shows most of the request in store construction."
        },
        {
          t: "p",
          text: "The filter was expressed at the wrong level. Tenant scoping is exactly the thing that differs between two concurrent queries, so it belongs in `search_kwargs` on the retriever, over one store built once at startup. Expressed there, the index is shared and the filter is a per-call argument."
        },
        {
          t: "p",
          text: "The diagnostic that generalises is to ask what is being constructed per request. A store, an index or an embedding model appearing inside a request handler is almost always a setting that was put at construction level when it belonged at configuration level — 2.9's distinction, with a latency bill attached."
        }
      ]
    }
  ],
  takeaways: [
    "**A retriever is one method**: query in, `List[Document]` out.",
    "**Nothing about vectors appears in the signature**, which is what makes retrievers substitutable.",
    "**BM25, hybrid, reranking and web search all satisfy it**, so module 6 iterates without touching generation code.",
    "**A retriever is a `Runnable`** — `invoke`, `batch` and `stream` are all present.",
    "**So it composes in a pipe**, which is why 5.7's RAG pipeline is one expression.",
    "**The hand-written alternative works and loses streaming, batching, per-step config and a named trace.**",
    "**The rule: what can differ between two concurrent queries belongs on the retriever.**",
    "**What would require rebuilding the index belongs on the store.**",
    "**`k`, metadata filters and score thresholds are retriever-level.**",
    "**The index type and the embedding model are store-level**, because the vectors are already written.",
    "**So a per-request filter is a retriever argument**, not a store built per request.",
    "**Anything constructed inside a request handler is usually a setting at the wrong level** — 2.9, with a latency bill."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "What does the retriever interface abstract away, and what does that buy?",
        options: [
          "Document formatting, so prompts stay simple",
          "How retrieval happens, so retrievers are swappable",
          "Embedding caching, so repeated queries are fast",
          "Metadata filtering, which moves to the store"
        ],
        answer: 1,
        why: "The signature is a string in and a list of documents out, mentioning no vectors, indexes or scores. That means a keyword retriever, a fused hybrid retriever, a reranking wrapper and a web search all satisfy the same contract, so the generation half of the pipeline is untouched while the retrieval half is rebuilt — which is exactly how modules 6 and 7 are separable."
      },
      {
        stem: "Which rule decides whether a setting belongs on the retriever or the store?",
        options: [
          "Mutable on the retriever, immutable on the store",
          "Per-query on the retriever; rebuild-level on the store",
          "Performance on the store, correctness on the retriever",
          "Anything the user controls goes on the retriever"
        ],
        answer: 1,
        why: "Two users searching at the same instant may need different filters and different values of k, so those are per-query and belong on the retriever. Neither can need a different embedding model, because the vectors are already written — changing it means re-embedding the corpus. That is 2.9's configuration-against-construction distinction reached from the retrieval side."
      },
      {
        stem: "A team implements per-tenant filtering by building a vector store inside the request handler. What is wrong?",
        options: [
          "Vector stores are not safe to share across threads",
          "Tenant scope is a per-query retriever argument",
          "The filter should be applied after retrieval",
          "Nothing; this is the correct isolation pattern"
        ],
        answer: 1,
        why: "The filter was expressed at construction level when it is a per-call configuration value. Passed in search_kwargs against a single store built at startup, the index is shared and the filter costs nothing; constructed per request, the store build appears in every request's latency and grows with the corpus. Anything constructed inside a request handler is worth questioning for exactly this reason."
      },
      {
        stem: "Why does writing a RAG pipeline as a plain function rather than an LCEL expression cost something?",
        options: [
          "Plain functions cannot call retrievers",
          "It loses streaming, batching, config and traces",
          "It prevents metadata filtering on retrieval",
          "LCEL expressions run faster at runtime"
        ],
        answer: 1,
        why: "The function produces identical output, so the loss is invisible in a test. What disappears is everything module 2's protocol provided for free: token streaming to the user, batched execution across inputs, configurable fields per step, and an execution trace where each stage is individually named and timed. Those become things you would have to build rather than things you have."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "The retriever abstraction",
    questions: [
      {
        level: "core",
        q: "Why is the retriever interface as narrow as it is?",
        strong: "A strong answer connects narrowness to substitutability.",
        answer: [
          {
            t: "p",
            text: "Because the narrowness is what makes retrievers interchangeable. The signature is a string in, a list of documents out — nothing about vectors, indexes, scores or embedding models."
          },
          {
            t: "p",
            text: "So a dense retriever, a BM25 keyword retriever, a hybrid retriever that fuses both, a reranking wrapper and a web search all satisfy the same contract. The code that consumes retrieval does not change when you swap one for another, which means you can rebuild the retrieval half of a system without touching the generation half."
          },
          {
            t: "p",
            text: "The second thing it buys is composition. A retriever is a Runnable — it has invoke, batch and stream — so it is a pipeline step like any other and goes straight into a pipe with a formatter."
          },
          {
            t: "p",
            text: "That is what lets a whole RAG pipeline be one expression: a parallel dict putting the retriever on one branch and the question on a passthrough, then prompt, model, parser. You can write the same thing as a function calling four things in order and it produces identical output — what you lose is streaming, batching, per-step configuration and a trace that names each stage. Which is invisible until you need to debug it."
          }
        ]
      },
      {
        level: "advanced",
        q: "How do you decide whether a retrieval setting is retriever-level or store-level?",
        strong: "A strong answer gives the concurrency test and a failure it prevents.",
        answer: [
          {
            t: "p",
            text: "I ask one question: could two queries running at the same instant need different values? If yes it belongs on the retriever; if changing it would mean rebuilding the index it belongs on the store."
          },
          {
            t: "p",
            text: "So k is retriever-level, metadata filters are retriever-level, score thresholds are retriever-level. The index type and the embedding model are store-level, because the vectors are already written — nobody can want a different embedding model for their particular query without re-embedding the corpus."
          },
          {
            t: "p",
            text: "It is the same separation between configuration and construction that LCEL draws, just arriving from the retrieval side, and getting it wrong has a specific and common symptom."
          },
          {
            t: "p",
            text: "The case I would watch for is per-tenant filtering implemented by building a vector store inside the request handler. It is correct, and it puts store construction into every request's latency, growing with the corpus and the tenant count. Tenant scoping is precisely the thing that differs between concurrent queries, so it belongs in search_kwargs over one store built at startup. More generally: anything being constructed inside a request handler is usually a setting that landed at the wrong level."
          }
        ]
      },
      {
        level: "core",
        q: "What would make you write a custom retriever rather than configure an existing one?",
        strong: "A strong answer stays inside the interface and names concrete cases.",
        answer: [
          {
            t: "p",
            text: "When the logic I need is not a parameter of a search — when deciding what to retrieve requires more than one call, or a decision between sources."
          },
          {
            t: "p",
            text: "The concrete cases I would reach for it are: fusing two retrievers whose scores are on incomparable scales, so the combination has to happen at the rank level; routing a query to a different source depending on what kind of question it is; and wrapping a retriever with a reranking pass, where you fetch twenty and return five. All three are logic above a single search call, which is exactly what a parameter cannot express."
          },
          {
            t: "p",
            text: "What makes this cheap is that the interface is one method — a string in, a list of documents out. So a custom retriever is substitutable with a built-in one, and nothing consuming it changes. That is the whole reason you can rebuild the retrieval half of a system without touching generation."
          },
          {
            t: "p",
            text: "What I would not write a custom retriever for is anything that is really a per-query setting: k, a metadata filter, a score threshold. Those are configuration, and putting them into a custom class usually ends up constructing something per request — which is how you get a system whose latency grows with the corpus for no reason anyone can find."
          }
        ]
      }
    ]
  }
});
