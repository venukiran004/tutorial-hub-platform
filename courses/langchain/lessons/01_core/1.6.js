EC.receiveLesson({
  id: "1.6",
  lede: "Five objects are passed around by every other part of the library, and the rest of this course assumes them. A **Document** is text plus metadata, and the metadata half is the one people under-use — it is how a retriever is stopped from returning a document the user is not allowed to see, which is access control rather than a hint. **Embeddings** has two methods, not one, and calling the wrong one costs accuracy silently because both return a vector of the right shape. A **Retriever** is a Runnable that returns Documents. A **Tool** is a function whose description is prompt. A **Callback** is the only way to see inside a run — and a two-step chain emits three chain-start events, because the sequence is a chain too.",
  objectives: [
    "Describe what a Document carries and what metadata is for",
    "Explain why Embeddings has separate document and query methods",
    "State the retriever interface and why it composes into a chain",
    "Identify which part of a tool definition the model actually reads",
    "Read a callback event count and account for the nesting"
  ],
  prerequisites: ["1.5"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "document",
      text: "Document",
      sub: "Text, and the metadata that decides who may see it"
    },
    {
      kind: "matrix",
      title: "Five objects, and the half of each that people under-use",
      caption: "Every other part of the library passes these around. The right-hand column is where the course's later findings come from — metadata is access control, and `Embeddings` having two methods is a silent accuracy bug.",
      cols: ["what it is", "the half people miss"],
      rows: ["Document", "Embeddings", "Retriever", "Tool", "Callback"],
      cells: [
        ["text plus metadata", { text: "metadata is ACCESS CONTROL", tone: "crit" }],
        ["text → a vector", { text: "TWO methods — wrong one costs accuracy", tone: "crit" }],
        ["a Runnable returning Documents", { text: "so it composes like anything else", tone: "good" }],
        ["a callable the model may invoke", { text: "its description IS prompt", tone: "warn" }],
        ["the only view inside a run", { text: "3 chain events for a 2-step chain", tone: "warn" }]
      ],
      t: "diagram",
      id: "dg-1_6-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "The shape (executed)",
      code: `from langchain_core.documents import Document

d = Document(
    page_content="LangChain is a composition framework for LLM applications.",
    metadata={"source": "docs/intro.md", "page": 1, "team": "platform",
              "updated": "2026-02-14"})`,
      caption: "`page_content` is embedded and reaches the model. `metadata` is what you filter on."
    },
    {
      t: "p",
      text: "Every loader produces Documents, every splitter produces more of them with the same metadata and smaller `page_content`, and every retriever returns a list of them. It is the unit the whole retrieval half of this course moves around."
    },
    {
      t: "code",
      lang: "python",
      title: "Three filters, no text touched (executed)",
      code: `docs = [
    Document(
        "Quarterly revenue rose 12 percent.",
        metadata={"team": "finance", "year": 2026, "public": False},
    ),
    Document(
        "The API gateway now supports mTLS.",
        metadata={"team": "platform", "year": 2026, "public": True},
    ),
    Document(
        "Revenue guidance for the year was raised.",
        metadata={"team": "finance", "year": 2025, "public": True},
    ),
]
for name, keep in (
    ("team == platform", lambda m: m["team"] == "platform"),
    ("year == 2026", lambda m: m["year"] == 2026),
    ("public only", lambda m: m["public"]),
):
    print(f"{name:17}", [x.page_content for x in docs if keep(x.metadata)])`,
      out: `team == platform  ['The API gateway now supports mTLS.']
year == 2026      ['Quarterly revenue rose 12 percent.', 'The API gateway now supports mTLS.']
public only       ['The API gateway now supports mTLS.', 'Revenue guidance for the year was raised.']`,
      caption: "The third filter removed a document marked `public: False`."
    },
    {
      t: "callout",
      kind: "warn",
      title: "Metadata filtering is access control; a prompt instruction is not",
      body: [
        {
          t: "p",
          text: "The `public only` filter is the one that matters. If a document must not reach a particular user, the place to enforce that is a metadata filter on the retrieval call, so the document is never fetched. Telling the model “only use public documents” puts the restricted text into the context window and asks the model to ignore it."
        },
        {
          t: "p",
          text: "That is not a guarantee, it is a request — the same distinction 1.5 made about schema constraints. And the failure is unrecoverable in a way others are not: once the text is in the prompt, a prompt injection in a different document can ask the model to repeat it."
        }
      ]
    },
    {
      t: "p",
      text: "The practical habit is to **record metadata at load time**, when you still know where the document came from. Source path, page number, owning team, visibility, last-updated date. Every one of those is cheap to capture then and effectively impossible to reconstruct later from the text alone — and 7.5 needs the date, 5.5 needs the filters."
    },
    {
      t: "h2",
      n: "02",
      id: "embeddings",
      text: "Embeddings",
      sub: "Two methods, and they are not interchangeable"
    },
    {
      kind: "trace",
      title: "Two embedding methods, because the two jobs are not the same",
      caption: "`embed_documents` takes a list and returns one vector each; `embed_query` takes one string and returns one vector. **The split looks redundant and is not** — several embedding models are trained asymmetrically, with a different instruction prefix for a document than for a query, and the two methods are where that difference lives. Implement only one and you get a retriever that works and quietly under-performs, which is the hardest class of bug in this course.",
      left: "call",
      codeW: 190,
      vars: ["returns"],
      steps: [
        { code: "embed_documents(['a','b'])", state: ["2 vectors of dim 8"], tone: "accent" },
        { code: "embed_query('a')", state: ["1 vector of dim 8"], tone: "accent" },
        {
          code: "why two methods",
          state: ["asymmetric models differ here"],
          tone: "violet",
          note: "a prefix per side"
        }
      ],
      t: "diagram",
      id: "dg-1_6-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "The interface (executed)",
      code: `from langchain_core.embeddings import DeterministicFakeEmbedding, Embeddings

emb = DeterministicFakeEmbedding(
    size=8
)  # vectors from a hash: the right shape, no meaning
print(
    isinstance(emb, Embeddings),
    [len(v) for v in emb.embed_documents(["a", "b"])],
    len(emb.embed_query("a")),
)`,
      out: "True [8, 8] 8",
      caption: "Two methods, because some models genuinely do different things in each."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Asymmetric models, and a silent accuracy loss",
      body: [
        {
          t: "p",
          text: "Several widely used embedding models are **asymmetric**: they prepend something like `query:` to a search string and `passage:` to a stored document, because a question and the text that answers it are not the same kind of object. The two methods exist so the model can do that."
        },
        {
          t: "p",
          text: "Call `embed_documents` on a user's query and you get a vector of exactly the right dimension, the search runs, results come back, and nothing fails — the results are just worse. There is no error to catch, which is why this is worth knowing before 5.4 rather than after a week of tuning a retriever that was never the problem."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "retriever",
      text: "Retriever",
      sub: "The smallest useful interface in the library"
    },
    {
      kind: "flow",
      title: "A retriever is a Runnable, so it pipes",
      caption: "`invoke('revenue')` returns documents and `isinstance(r, Runnable)` is `True` — and those two facts together are why 5.7 can write an entire RAG pipeline as **one LCEL expression** rather than as a function that calls a retriever and then calls a model. The uniformity from 1.1 doing the work again: nothing about retrieval needed special support in the composition layer, because retrieval satisfied the one method the composition layer knows about.",
      cols: 3,
      nodes: [
        { id: "r", label: "A retriever has invoke", sub: "query in, documents out", tone: "accent" },
        { id: "n", label: "So it is a Runnable", sub: "isinstance -> True", tone: "violet" },
        { id: "p", label: "So it pipes into a chain", sub: "like anything else", tone: "good" },
        { id: "e", label: "RAG becomes one expression", sub: "5.7, not a function", tone: "good" },
        {
          id: "s",
          label: "And retrieval needed no special support",
          sub: "1.1's payoff, again",
          tone: "teal"
        }
      ],
      edges: [["r", "n"], ["n", "p"], ["p", "e"], ["e", "s"]],
      t: "diagram",
      id: "dg-1_6-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "A retriever in six lines (executed)",
      code: `from langchain_core.retrievers import BaseRetriever
from langchain_core.runnables import Runnable, RunnableLambda

class KeywordRetriever(BaseRetriever):
    """The smallest honest retriever: substring match."""

    docs: list[Document]
    k: int = 2

    def _get_relevant_documents(self, query, *, run_manager):
        return [d for d in self.docs if query.lower() in d.page_content.lower()][
            : self.k
        ]

r = KeywordRetriever(docs=docs)
print([d.page_content for d in r.invoke("revenue")])
print(
    "is a Runnable:",
    isinstance(r, Runnable),
    "| in a pipe:",
    (r | RunnableLambda(len)).invoke("revenue"),
)`,
      out: `['Quarterly revenue rose 12 percent.', 'Revenue guidance for the year was raised.']
is a Runnable: True | in a pipe: 2`,
      caption: "Query in, list of Documents out. One method, and the base class makes it a Runnable."
    },
    {
      t: "p",
      text: "Because a retriever is a Runnable, it pipes into a chain like anything else — which is why 5.7 can write an entire RAG pipeline as one LCEL expression rather than as a function that calls a retriever and then calls a model. The uniformity from 1.1, again, doing the work."
    },
    { t: "h2", n: "04", id: "tool", text: "Tool", sub: "A function whose description is prompt" },
    {
      kind: "flow",
      title: "The description is prompt, not documentation",
      caption: "The name, the description **and** the argument schema are all sent to the model. Which makes the description **prompt rather than documentation** — and 3.1 is entirely about that distinction, because **it decides whether the tool gets called at all**. It is the single most common reason an agent ignores a tool that would have answered the question: the implementation was fine, the schema was fine, and the one sentence describing it did not separate it from its neighbours.",
      cols: 3,
      nodes: [
        { id: "n", label: "name", sub: "sent to the model", tone: "accent" },
        { id: "d", label: "description", sub: "sent to the model", tone: "violet" },
        { id: "a", label: "args schema", sub: "sent to the model", tone: "accent" },
        { id: "w", label: "The description decides selection", sub: "so it is prompt", tone: "violet" },
        { id: "i", label: "Not documentation", sub: "the audience is the model", tone: "good" },
        {
          id: "c",
          label: "The commonest cause of an ignored tool",
          sub: "3.1 is about this",
          tone: "teal"
        }
      ],
      edges: [["n", "w"], ["d", "w"], ["a", "w"], ["w", "i"], ["i", "c"]],
      t: "diagram",
      id: "dg-1_6-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "What a tool carries (executed)",
      code: `from langchain_core.tools import tool

@tool
def lookup_order(order_id: str) -> str:
    """Look up an order by its id. Use for questions about a specific order."""
    return f"order {order_id}: shipped"

print(lookup_order.name, "|", lookup_order.description, "|", lookup_order.args)
print(lookup_order.invoke({"order_id": "A-1"}))`,
      out: `lookup_order | Look up an order by its id. Use for questions about a specific order. | {'order_id': {'title': 'Order Id', 'type': 'string'}}
order A-1: shipped`,
      caption: "The docstring became the description, and the description is what the model reads."
    },
    {
      t: "p",
      text: "The name, the description and the argument schema are all sent to the model. The **description decides whether the tool gets called at all**, which makes it prompt rather than documentation — a distinction 3.1 is entirely about, and the single most common reason an agent ignores a tool that would have answered the question."
    },
    {
      t: "h2",
      n: "05",
      id: "callback",
      text: "Callback",
      sub: "And the event count that does not match your code"
    },
    {
      kind: "trace",
      title: "Three chain starts, three chain ends — the tree is observable",
      caption: "A callback handler sees every start and end in the chain, not just the outer one: a three-step chain fires **three starts and three ends**, nested. That symmetry is the useful invariant — **starts without matching ends mean something raised inside a step** — and it is the mechanism every tracing backend in this course is built on. 10.4's span tree in the GenAI course is the same idea with a wire protocol attached.",
      left: "observed",
      codeW: 190,
      vars: ["count"],
      steps: [
        { code: "chain starts seen", state: ["3"], tone: "accent" },
        { code: "chain ends seen", state: ["3"], tone: "good", note: "symmetric, so nothing raised" },
        { code: "result", state: ["20"], tone: "good" },
        { code: "if starts > ends", state: ["something raised inside"], tone: "violet" }
      ],
      t: "diagram",
      id: "dg-1_6-05-4"
    },
    {
      t: "code",
      lang: "python",
      title: "Counting chain events (executed)",
      code: `from langchain_core.callbacks import BaseCallbackHandler

class Counter(BaseCallbackHandler):
    starts = ends = 0

    def on_chain_start(self, *args, **kw):
        self.starts += 1

    def on_chain_end(self, *args, **kw):
        self.ends += 1

c = Counter()
chain = RunnableLambda(lambda x: x + 1) | RunnableLambda(lambda x: x * 10)
print(chain.invoke(1, config={"callbacks": [c]}), "| starts", c.starts, "ends", c.ends)`,
      out: "20 | starts 3 ends 3",
      caption: "Two steps written, three chain events. The sequence is itself a chain."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Three events for a two-step chain",
      body: [
        {
          t: "p",
          text: "The `RunnableSequence` is a chain, and each `RunnableLambda` inside it is a chain, so an invocation of a two-step pipeline emits three starts and three ends. That nesting is exactly what a trace renders as a span tree."
        },
        {
          t: "p",
          text: "It is worth seeing once because it explains two things later: why a trace of a modest chain has more rows than you expected, and why counting events is not a way to count model calls. 4.1 builds a handler that distinguishes them properly."
        }
      ]
    },
    {
      t: "h2",
      n: "06",
      id: "together",
      text: "How they connect",
      sub: "The whole retrieval half of the course, in seven lines"
    },
    {
      kind: "flow",
      title: "Five components, one pipeline, and Document is the type that joins them",
      caption: "The pieces connect through a single carrier: **`Document(page_content, metadata)`**. A loader produces them; a splitter produces more of them with the **same metadata and smaller content**; embeddings turn the content into vectors; the store holds the pair; and a retriever hands the Documents back. Which is why metadata filtering works at all — the metadata survives every stage untouched, so a filter written at retrieval time can reference a field the loader set.",
      cols: 3,
      nodes: [
        { id: "l", label: "loader", sub: "-> Document(content, metadata)", tone: "accent" },
        { id: "s", label: "splitter", sub: "more Documents, same metadata", tone: "accent" },
        { id: "e", label: "Embeddings.embed_documents", sub: "-> vectors", tone: "violet" },
        { id: "v", label: "the store holds (vector, Document)", sub: "the pair, together", tone: "violet" },
        { id: "r", label: "retriever hands Documents back", sub: "and it is a Runnable", tone: "good" },
        {
          id: "m",
          label: "So metadata survives end to end",
          sub: "which is why filtering works",
          tone: "teal"
        }
      ],
      edges: [["l", "s"], ["s", "e"], ["e", "v"], ["v", "r"], ["r", "m"]],
      t: "diagram",
      id: "dg-1_6-06-5"
    },
    {
      t: "code",
      lang: "text",
      title: "The pipeline these types make",
      code: `loader    ->  Document(page_content, metadata)
splitter  ->  more Documents, same metadata, smaller page_content   [5.3]
Embeddings.embed_documents  ->  vectors                             [5.4]
vector store holds (vector, Document)                               [5.5]
Retriever.invoke(query)     ->  List[Document]                      [5.6]
Documents formatted into a prompt                                   [5.7]

Tool      ->  what the model may call instead of answering          [3.1]
Callback  ->  what watched all of it happen                         [4.1]`,
      caption: "Every arrow is a Runnable boundary, which is why it is an expression rather than a function."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Build one of each",
      difficulty: "core",
      minutes: 24,
      body: [
        {
          t: "p",
          text: "Connect a document store, a retriever, a prompt, a model and a parser. Wrap the retriever in a second one that removes internal documents for guests. Prove with the messages that the model received that nothing internal got through."
        }
      ],
      requirements: [
        "The rule is in code, not in the prompt",
        "The wrapper works with every retriever",
        "A callback shows how many documents come back",
        "The proof uses the model's input, not its answer"
      ],
      hint: "`model.seen[-1]` holds the messages of the last call.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# all five objects in one chain, with the access rule in the retriever and not in the
# prompt
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnablePassthrough
from fake import FakeChatModel

class PublicOnly(BaseRetriever):
    inner: BaseRetriever
    user: str

    def _get_relevant_documents(self, query, *, run_manager):
        found = self.inner.invoke(query, config={"callbacks": run_manager.get_child()})
        return [d for d in found if d.metadata["public"] or self.user == "employee"]

class Log(BaseCallbackHandler):
    def on_retriever_end(self, documents, **kw):
        print("  retriever returned", len(documents))

model = FakeChatModel(["Revenue guidance was raised."])

def build(user):
    return (
        {
            "context": PublicOnly(inner=r, user=user)
            | (lambda ds: "\\n".join(d.page_content for d in ds)),
            "question": RunnablePassthrough(),
        }
        | ChatPromptTemplate.from_template("{context}\\n\\n{question}")
        | model
        | StrOutputParser()
    )

for user in ("guest", "employee"):
    print(user)
    build(user).invoke("revenue", config={"callbacks": [Log()]})
    print(
        "  the model saw the internal number:",
        "12 percent" in model.seen[-1][0].content,
    )`,
        out: `guest
  retriever returned 2
  retriever returned 1
  the model saw the internal number: False
employee
  retriever returned 2
  retriever returned 2
  the model saw the internal number: True`,
        notes: [
          {
            t: "p",
            text: "The document that a guest may not see never reaches the model. No prompt can give it away."
          },
          {
            t: "p",
            text: "The inner retriever passes the callbacks on, so both appear in a trace, as parent and child."
          },
          { t: "p", text: "Document, retriever, prompt, model and parser are joined by the pipe only." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the retriever that returned a document it should not have",
      body: [
        {
          t: "p",
          text: "A support assistant quotes an internal salary band to an external user. The retrieval set includes HR documents, and the system prompt says “only reference documents marked public”."
        },
        {
          t: "p",
          text: "The instruction was always the wrong mechanism. The document was fetched, embedded in the prompt and read by the model, which then did something the prompt asked it not to — an outcome no amount of prompt wording makes reliable. The fix is a metadata filter on the retrieval call so the document is never a candidate."
        },
        {
          t: "p",
          text: "The follow-up matters more than the fix. If `public` was not captured at load time, there is nothing to filter on, and recovering it means re-ingesting the corpus with the right metadata — which is why the habit of recording provenance and visibility during loading is worth more than it looks when you are writing the loader and have no filter in mind yet."
        }
      ]
    }
  ],
  takeaways: [
    "**A Document is `page_content` plus `metadata`** — the text is embedded and reaches the model, the metadata is what you filter on.",
    "**Metadata filtering is access control; a prompt instruction is not** — a filter means the document is never fetched, an instruction means it is in the context being ignored on request.",
    "**Record metadata at load time**: source, page, team, visibility, updated date. Cheap then, impossible to reconstruct later.",
    "**Embeddings has two methods because some models are asymmetric**, prefixing queries and passages differently.",
    "**Calling the wrong one fails silently** — right-shaped vector, working search, worse results, no error.",
    "**A retriever is one method**: query in, `List[Document]` out — and the base class makes it a Runnable, so it pipes into a chain.",
    "**A tool's name, description and argument schema are all sent to the model**, and the description decides whether it gets called.",
    "**So a tool description is prompt, not documentation** — the commonest reason an agent ignores a usable tool.",
    "**A two-step chain emits three chain-start events**, because the sequence is a chain and each step is a chain.",
    "**That nesting is what a trace renders as a span tree**, and it means event counts are not model-call counts.",
    "**Every one of these types is a Runnable or feeds one**, which is why the retrieval pipeline is an expression rather than a function."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Restricted documents must not reach external users. Where do you enforce that?",
        options: [
          "In the system prompt, instructing the model to use only public documents",
          "As a metadata filter on the retrieval call, so the document is never fetched",
          "In the output parser, by stripping restricted content from the answer",
          "By embedding restricted documents separately with a different model"
        ],
        answer: 1,
        why: "A filter means the document is never a candidate and never enters the context window. An instruction puts the restricted text into the prompt and asks the model to ignore it, which is a request rather than a guarantee — and worse, once the text is in the context an injection in a neighbouring document can ask for it back. Stripping at the output is too late for the same reason: the model already read it."
      },
      {
        stem: "You call `embed_documents` on a user's search query by mistake. What happens?",
        options: [
          "A dimension mismatch error against the index",
          "Nothing visible, just worse search results",
          "The provider rejects the call as malformed",
          "Nothing at all; the two methods are aliases"
        ],
        answer: 1,
        why: "Both methods return vectors of the same dimension, so every downstream step works. The problem is that asymmetric models prepend different prefixes — roughly `query:` against `passage:` — because a question and the text answering it are different kinds of object, and embedding a question as a passage puts it in slightly the wrong place. No exception is raised, which is why it can look like a retrieval-tuning problem for a week."
      },
      {
        stem: "A two-step chain with a callback handler emits three `on_chain_start` events. Why?",
        options: [
          "The handler is registered on chain and config",
          "The sequence is a chain, and so is each step",
          "Retries make the first step start twice",
          "One is the chain; two are the model calls"
        ],
        answer: 1,
        why: "The sequence counts as a chain and so does each RunnableLambda inside it, giving three starts and three ends for two written steps. That nesting is exactly what a trace renders as a span tree, which explains both why a trace of a modest chain has more rows than expected and why callback event counts cannot be used to count model calls."
      },
      {
        stem: "Why is a tool's docstring described as prompt rather than documentation?",
        options: [
          "LangChain checks its formatting before sending",
          "It becomes the description the model reads",
          "It is appended to the system message at bind",
          "It is docs; the model sees only name and types"
        ],
        answer: 1,
        why: "The `@tool` decorator turns the docstring into the tool's description, and the name, description and argument schema are all sent to the model. The description is what the model weighs when choosing between tools or deciding to answer directly, which makes a vague docstring the most common reason an agent ignores a tool that would have answered the question perfectly well."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "The core types",
    questions: [
      {
        level: "core",
        q: "What is a Document and why does it have a metadata field?",
        strong: "A strong answer makes metadata the point, not an afterthought.",
        answer: [
          {
            t: "p",
            text: "Text plus a metadata dictionary. The page_content is what gets embedded and what eventually lands in the prompt; the metadata is what you filter on, and it is the half people under-use."
          },
          {
            t: "p",
            text: "The case I would lead with is access control. If a document must not reach a particular user, the place to enforce that is a metadata filter on the retrieval call, so the document is never fetched and never enters the context window. The alternative that people reach for is a system prompt saying only use public documents — and that is not access control, it is a request. The restricted text is in the context being ignored on request, which is defeatable, including by an injection sitting in a neighbouring retrieved document."
          },
          {
            t: "p",
            text: "The operational habit that follows is to record metadata at load time, while you still know where the text came from: source path, page, owning team, visibility, last-updated date. Each is nearly free to capture then and effectively impossible to reconstruct from the text later."
          },
          {
            t: "p",
            text: "That last point is the one I would press in a design review, because the loader is usually written before anyone has a filter in mind, and the cost of getting it wrong is re-ingesting the whole corpus."
          }
        ]
      },
      {
        level: "advanced",
        q: "Why does the Embeddings interface have two methods?",
        strong: "A strong answer explains asymmetric models and the silent failure.",
        answer: [
          {
            t: "p",
            text: "Because a query and a passage are different kinds of object, and several widely used embedding models treat them differently — they prepend something like query-colon to a search string and passage-colon to a stored document. The two methods exist so the model can apply the right one."
          },
          {
            t: "p",
            text: "What makes it worth knowing rather than trivia is the failure mode. If you call embed_documents on a user's query, you get a vector of exactly the right dimension. The similarity search runs, results come back ranked, nothing raises. The results are just somewhat worse, and there is no signal anywhere that says why."
          },
          {
            t: "p",
            text: "That is the kind of bug that costs a week, because the symptom looks like a retrieval-quality problem. People go and tune k, change the chunk size, try a reranker — all reasonable moves against the symptom, none of which touch the cause."
          },
          {
            t: "p",
            text: "So the check I would build into a retrieval setup is to assert that the query path and the index path use the matching methods of the same model instance. It is one assertion and it rules out a failure that is otherwise only findable by suspecting it."
          }
        ]
      },
      {
        level: "core",
        q: "An agent has a tool that would answer the question and does not call it. Where do you look?",
        strong: "A strong answer goes to the description first.",
        answer: [
          {
            t: "p",
            text: "The tool's description, before anything else. The decorator turns the docstring into the description, and the name, description and argument schema are all sent to the model — so the description is prompt, not documentation. It is what the model weighs when choosing between tools or deciding to answer from its own knowledge."
          },
          {
            t: "p",
            text: "The usual problems are mundane. A description that says what the function does rather than when to use it — 'looks up an order' instead of 'use this for any question about a specific order, including status, delivery date or contents'. Two tools with overlapping descriptions so the model cannot tell them apart. Or no description at all, where someone wrote the function without a docstring and the model is choosing on the name."
          },
          {
            t: "p",
            text: "The second thing I would check is what was actually bound, because binding is easy to get wrong silently — a list that was built conditionally, or a bound model that got rebuilt somewhere and lost its tools."
          },
          {
            t: "p",
            text: "What I would not start with is the system prompt telling the model to use its tools. That is the instinctive fix and it treats a specification problem as a motivation problem. If the model cannot tell from the description that this tool answers this question, telling it to try harder does not supply the missing information."
          }
        ]
      }
    ]
  }
});
