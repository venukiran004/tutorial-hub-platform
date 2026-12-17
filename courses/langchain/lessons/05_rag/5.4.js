EC.receiveLesson({
  id: "5.4",
  lede: "An embedding measures **similarity**, and retrieval needs **relevance** — they correlate, and they are not the same thing, which this lesson demonstrates with an uncomfortable number. Against the query *“how do I reset my password”*, the genuinely relevant document's language (*“credential recovery signed link”*) scores **0.3449**, and the completely irrelevant *“how do I reset my router”* scores **0.5330**. The irrelevant one is closer. That gap is what the rest of Phase 2 exists to close, and it is also why the normalisation detail matters: once vectors are unit length, cosine **is** the dot product, so forgetting to normalise silently changes every score you compute.",
  objectives: [
    "Describe what a sentence embedding produces",
    "Compute cosine by hand and show it equals the dot product when normalised",
    "Demonstrate that similarity and relevance are different",
    "Explain why an asymmetric model needs two embedding methods",
    "Say what forgetting to normalise does, and why nothing reports it"
  ],
  prerequisites: ["5.3", "1.6"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "what",
      text: "What an embedding is",
      sub: "A fixed-length vector, and nothing more"
    },
    {
      kind: "trace",
      title: "384 numbers, normalised to length 1",
      caption: "The two facts that matter operationally. **384 dimensions** sets your storage and search cost — one vector per chunk, four bytes each. And **`|v| = 1.000000`**: the model normalises, which is what makes §02's result possible and what makes 5.5's index choice safe. **An inner-product index over un-normalised vectors ranks by magnitude as well as direction and never complains**, so this one line is worth printing once per model you adopt.",
      left: "property",
      codeW: 160,
      vars: ["value"],
      steps: [
        { code: "model", state: ["all-MiniLM-L6-v2"], tone: "accent" },
        { code: "dimensions", state: ["384"], tone: "accent", note: "storage and search cost" },
        {
          code: "normalised",
          state: ["|v| = 1.000000"],
          changed: [0],
          tone: "violet",
          note: "print this per model"
        }
      ],
      t: "diagram",
      id: "dg-5_4-01-1"
    },
    {
      t: "code",
      lang: "text",
      title: "One query, encoded (recorded earlier)",
      code: `model      : all-MiniLM-L6-v2
dimensions : 384
normalised : |v| = 1.000000
first 6    : [-0.0353, 0.0199, -0.0066, 0.0255, -0.0506, -0.0304]`,
      caption: "384 numbers. Nothing about them is interpretable individually. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "h2",
      n: "02",
      id: "cosine",
      text: "Cosine, by hand",
      sub: "And why normalisation collapses it to a dot product"
    },
    {
      kind: "trace",
      title: "Cosine by hand, and why the dot product is the same number",
      caption: "*subscription cancel* against *stop plan renewing* — **no shared words** — scores **0.7139**, and against *API rate limit* scores **0.0699**. That gap is the thing dense retrieval buys and lexical matching cannot. And the third row is the arithmetic that makes 5.5's index safe: **because the vectors are normalised, the dot product equals the cosine exactly**, so an inner-product index ranks by cosine without computing one.",
      left: "pair",
      codeW: 220,
      vars: ["score"],
      steps: [
        {
          code: "subscription cancel / stop plan renewing",
          state: ["0.7139"],
          tone: "good",
          note: "no shared words"
        },
        { code: "subscription cancel / API rate limit", state: ["0.0699"], changed: [0], tone: "accent" },
        {
          code: "dot product of the first pair",
          state: ["0.7139"],
          tone: "violet",
          note: "identical, because normalised"
        }
      ],
      t: "diagram",
      id: "dg-5_4-02-2"
    },
    {
      t: "code",
      lang: "python",
      title: "Two ways to compute the same number (recorded earlier)",
      code: `def cos(x, y):
    return float(np.dot(x, y) / (np.linalg.norm(x) * np.linalg.norm(y)))

cos(a, b)        # 0.7139
float(a @ b)     # 0.7139  -- identical, because both are unit length`,
      out: `cos(subscription cancel, stop plan renewing) = 0.7139
cos(subscription cancel, API rate limit)     = 0.0699
dot product, since both are normalised       = 0.7139
identical to the cosine: True`,
      caption: "With unit vectors the denominator is 1, so cosine reduces to the dot product. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "code",
      lang: "python",
      title: "Why normalising matters (executed)",
      code: `import numpy as np

a, b, c = np.array([3.0, 4.0]), np.array([6.0, 8.0]), np.array([4.0, 3.0])

def cos(x, y):
    return float(x @ y / (np.linalg.norm(x) * np.linalg.norm(y)))

def unit(x):
    return x / np.linalg.norm(x)

print("cosine      a-b", round(cos(a, b), 3), "| a-c", round(cos(a, c), 3))
print("dot product a-b", float(a @ b), "| a-c", float(a @ c), "  <- b wins by length")
print(
    "unit, dot   a-b",
    round(float(unit(a) @ unit(b)), 3),
    "| a-c",
    round(float(unit(a) @ unit(c)), 3),
)`,
      out: `cosine      a-b 1.0 | a-c 0.96
dot product a-b 50.0 | a-c 24.0   <- b wins by length
unit, dot   a-b 1.0 | a-c 0.96`,
      caption: "With vectors of length 1 the dot product is the cosine."
    },
    {
      t: "callout",
      kind: "warn",
      title: "Forgetting to normalise changes every score, silently",
      body: [
        {
          t: "p",
          text: "Vector stores use inner product because it is cheap, and inner product equals cosine **only for unit vectors**. If you index un-normalised embeddings, the search still runs, still returns results and still ranks them — by direction *and magnitude*, where you intended direction alone."
        },
        {
          t: "p",
          text: "Longer documents tend to produce larger-magnitude vectors in some models, so the practical effect is a quiet bias toward long documents. There is no error, and the symptom is retrieval quality that is slightly and inexplicably worse."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "notrelevance",
      text: "Similarity is not relevance",
      sub: "Demonstrated, and the number is uncomfortable"
    },
    {
      kind: "steps",
      title: "Similarity is not relevance",
      caption: "They correlate and they are not the same thing. Against *“how do I reset my password”* an embedding ranks by surface resemblance — which is why a document that merely **talks about** passwords can outscore the one that tells you how to reset yours.",
      items: [
        {
          label: "the query is embedded",
          desc: "one vector, ~104 ms — a fixed cost per query (7.9)",
          tone: "accent",
          code: "bi-encoder"
        },
        {
          label: "cosine against every document",
          desc: "no cleverness inside it — 6.2 reproduces the ranking by hand",
          tone: "good",
          code: "a dot product"
        },
        {
          label: "the top k come back",
          desc: "always k of them, however irrelevant — which is why 7.1 exists",
          tone: "warn",
          code: "no “no”"
        },
        {
          label: "and the order is by RESEMBLANCE",
          desc: "so vocabulary mismatch and topical drift both rank high",
          tone: "crit",
          code: "the gap"
        }
      ],
      t: "diagram",
      id: "dg-5_4-03-0"
    },
    {
      t: "code",
      lang: "text",
      title: "Four pairs against the same query (recorded earlier)",
      code: `pair                                           cosine
how do I reset my pass / credential recovery   0.3449
how do I reset my pass / how do I change my p  0.8768
how do I reset my pass / how do I reset my ro  0.5330
how do I reset my pass / the weather in Berli  -0.0018`,
      caption: "Row 3 — “reset my router” — outscores row 1, which is the genuinely relevant text. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "code",
      lang: "python",
      title: "A shared word against a shared meaning (executed)",
      code: `from ragkit import Meaning
from langchain_core.embeddings import DeterministicFakeEmbedding

q, right, wrong = (
    "how do I reset my password",
    "credential recovery signed link",
    "how do I reset my router",
)
for name, e in (
    ("by letters only", DeterministicFakeEmbedding(size=64)),
    ("with synonyms", Meaning()),
):
    v = np.array(e.embed_query(q))
    print(
        f"{name:16}",
        {t: round(cos(v, np.array(e.embed_query(t))), 2) for t in (right, wrong)},
    )`,
      out: `by letters only  {'credential recovery signed link': 0.04, 'how do I reset my router': 0.13}
with synonyms    {'credential recovery signed link': 0.88, 'how do I reset my router': 0.94}`,
      caption: "`DeterministicFakeEmbedding` gives every text a random but fixed vector. It is good for tests of the plumbing, and its similarities mean nothing. The stand-in knows that “credential” and “password” belong together, and still the router scores higher, because it shares the word “reset”."
    },
    {
      t: "callout",
      kind: "insight",
      title: "The irrelevant one scored higher",
      body: [
        {
          t: "p",
          text: "*“How do I reset my router”* shares four words with the query and is about a completely different thing. *“Credential recovery signed link”* shares none and is the document that answers it. The embedding scores the first at 0.5330 and the second at 0.3449."
        },
        {
          t: "p",
          text: "That is not a defect in the model — it is doing what it was trained to do, which is measure semantic similarity of surface meaning. Relevance is a different question: *does this text answer that question*. The two correlate well enough for dense retrieval to work, and the gap between them is exactly what rerankers (6.1, 6.7) and query transformation (7.2) exist to address."
        }
      ]
    },
    {
      t: "p",
      text: "It is also why the corpus in this phase was built with vocabulary mismatch on purpose. A query phrased the way a user phrases it and a document written the way a technical writer writes it have genuinely low surface similarity, and a system that only works when the user uses the document's vocabulary is a search box with extra steps."
    },
    {
      t: "h2",
      n: "04",
      id: "asymmetric",
      text: "Two methods, not one",
      sub: "And the mistake that produces no error"
    },
    {
      kind: "flow",
      title: "Some models prepend 'query:' and 'passage:', which is why there are two methods",
      caption: "1.6 noted that `Embeddings` has `embed_documents` and `embed_query` as separate methods and that the split looks redundant. Here is why it is not: **some widely used models are asymmetric**, prepending something like `query:` to a search string and `passage:` to a stored document — **because a question and the text that answers it are different kinds of object.** Use one method for both and the model is comparing two things it was trained to represent differently.",
      cols: 3,
      nodes: [
        { id: "q", label: "A question", sub: "short, interrogative", tone: "accent" },
        { id: "p", label: "The passage that answers it", sub: "declarative, longer", tone: "accent" },
        { id: "a", label: "Asymmetric models prefix them", sub: "'query:' and 'passage:'", tone: "violet" },
        { id: "t", label: "So there are two methods", sub: "not one, redundantly", tone: "good" },
        { id: "w", label: "Use one for both", sub: "and you compare mismatched encodings", tone: "crit" }
      ],
      edges: [["q", "a"], ["p", "a"], ["a", "t"], ["t", "w"]],
      t: "diagram",
      id: "dg-5_4-04-3"
    },
    {
      t: "p",
      text: "1.6 noted that `Embeddings` has `embed_documents` and `embed_query` as separate methods. Some widely used models are **asymmetric**: they prepend something like `query:` to a search string and `passage:` to a stored document, because a question and the text that answers it are different kinds of object."
    },
    {
      t: "callout",
      kind: "trap",
      title: "all-MiniLM is symmetric, which is why this is worth knowing now",
      body: [
        {
          t: "p",
          text: "The model used throughout this course is symmetric, so calling the wrong method changes nothing here. That is precisely why it is worth stating before you swap models — the bug is invisible in development on a symmetric model and appears as unexplained quality loss after a migration."
        },
        {
          t: "p",
          text: "The guard is one assertion: the query path and the index path must use the matching methods of the same model instance. It rules out a failure that is otherwise only findable by suspecting it."
        }
      ]
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Show that similarity is not relevance",
      difficulty: "core",
      minutes: 24,
      body: [
        {
          t: "p",
          text: "Write an `Embeddings` class that treats questions and passages differently. Then write a check with three parts (length 1, same size, recall on labelled questions) and show two errors that raise no exception."
        }
      ],
      requirements: ["Both methods of the interface", "Three checks", "Two silent errors are found"],
      hint: "Labelled questions are the only check that sees the wrong side.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# an embedding of your own, behind the two-method interface, and a check that catches
# a wrong method or a missing norm
from langchain_core.embeddings import Embeddings
from langchain_core.vectorstores import InMemoryVectorStore
from ragkit import NATURAL, PUBLIC, ids, score

class Prefixed(Embeddings):
    """Like the E5 models: questions and passages are embedded in different ways."""

    def __init__(self, scale=1.0, confuse=False):
        self.base, self.scale, self.confuse = Meaning(), scale, confuse

    def _vec(self, text, kind):
        v = self.base.embed_query(text)
        n = len(v)
        return [
            x * self.scale
            for x in (
                v + [0.0] * n if kind == "query" or not self.confuse else [0.0] * n + v
            )
        ]

    def embed_query(self, text):
        return self._vec(text, "query")

    def embed_documents(self, texts):
        return [self._vec(t, "passage") for t in texts]

def check(e, name):
    docs = np.array(e.embed_documents([d.page_content for d in PUBLIC]))
    norms = np.linalg.norm(docs, axis=1)
    store = InMemoryVectorStore.from_documents(PUBLIC, e)
    ok = {
        "length 1": bool(np.allclose(norms, 1)),
        "same size": len(e.embed_query("x")) == docs.shape[1],
        "recall@5": score(lambda q: ids(store.similarity_search(q, k=5)), NATURAL)[0],
    }
    print(f"{name:24}", ok)

check(Meaning(), "correct")
check(Prefixed(scale=3.0), "not normalised")
check(Prefixed(confuse=True), "wrong side for passages")`,
        out: `correct                  {'length 1': True, 'same size': True, 'recall@5': 1.0}
not normalised           {'length 1': False, 'same size': True, 'recall@5': 1.0}
wrong side for passages  {'length 1': True, 'same size': True, 'recall@5': 0.214}`,
        notes: [
          {
            t: "p",
            text: "The second case still has perfect recall here, because `InMemoryVectorStore` computes a cosine. An index with inner product would change the order, so test the length too."
          },
          {
            t: "p",
            text: "The third case raises no error, and recall falls to the level of chance. It is what happens if you use `embed_documents` for a question with an asymmetric model."
          },
          {
            t: "p",
            text: "Run such a check after every change of the model, before you index a million documents."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: retrieval that got worse after a model upgrade",
      body: [
        {
          t: "p",
          text: "A team upgrades from one embedding model to a newer, better-benchmarked one. They re-index the corpus and retrieval quality drops. The new model scores higher on every public benchmark."
        },
        {
          t: "p",
          text: "Two candidates, and both are from this lesson. The new model may be asymmetric where the old one was symmetric, so a code path that called `embed_documents` for queries was harmless before and is now wrong — producing correctly shaped vectors and quietly worse results. Or the new model may not normalise by default, so an index built on inner product is now ranking by magnitude as well as direction."
        },
        {
          t: "p",
          text: "Both produce the same symptom, both are invisible, and both are ruled out by one assertion each: that the query and index paths use matching methods of the same instance, and that indexed vectors have unit norm. Benchmarks measure the model; neither of these is a property of the model, which is why a better model can make a worse system."
        }
      ]
    }
  ],
  takeaways: [
    "**An embedding is a fixed-length vector** — 384 dimensions here, none individually meaningful.",
    "**With unit vectors, cosine equals the dot product**, which is why stores use inner product.",
    "**Indexing un-normalised vectors ranks by direction and magnitude**, biasing toward larger-magnitude documents.",
    "**And nothing reports it** — the search runs and the results are quietly worse.",
    "**Similarity is not relevance.** “Reset my router” scored 0.5330 against the query; the genuinely relevant text scored 0.3449.",
    "**The irrelevant text was closer**, because it shares four words and the relevant one shares none.",
    "**That is not a model defect** — it measures surface semantic similarity, which is what it was trained for.",
    "**The gap between similarity and relevance is what rerankers and query transformation exist to close.**",
    "**`Embeddings` has two methods because some models are asymmetric**, prefixing queries and passages differently.",
    "**all-MiniLM is symmetric, so the mistake is invisible here** — and appears as unexplained loss after a model swap.",
    "**Two assertions rule out both silent failures**: matching methods from one instance, and unit-norm indexed vectors.",
    "**A better-benchmarked model can make a worse system**, because neither failure is a property of the model."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Against “how do I reset my password”, “how do I reset my router” scored 0.5330 and “credential recovery signed link” scored 0.3449. What does that show?",
        options: [
          "The embedding model is poorly trained",
          "Similarity is not the same as relevance",
          "The query should have been longer",
          "The scores are too close to mean anything"
        ],
        answer: 1,
        why: "The model is doing exactly what it was trained for: “reset my router” shares four words and a sentence shape, so it is genuinely similar. Whether a text *answers* a question is a different judgement, and the two only correlate. That gap is what cross-encoder reranking and query transformation exist to close, and it is why dense retrieval alone has a ceiling."
      },
      {
        stem: "Why does forgetting to normalise embeddings produce no error?",
        options: [
          "LangChain normalises vectors at index time",
          "Inner product still ranks, by magnitude too",
          "faiss rejects vectors that are not normalised",
          "A dimension mismatch surfaces at query time"
        ],
        answer: 1,
        why: "Cosine equals the dot product only for unit vectors; with un-normalised ones the inner product still computes, still orders results and still looks healthy. The ranking is now influenced by vector magnitude, which in some models correlates with document length — so the effect is a quiet bias and slightly worse quality, with nothing anywhere indicating a problem."
      },
      {
        stem: "Why does the Embeddings interface have separate document and query methods?",
        options: [
          "Documents are batched, while queries are not",
          "Asymmetric models encode the two differently",
          "Queries need a different vector dimension",
          "It allows document embeddings to be cached"
        ],
        answer: 1,
        why: "A question and the text that answers it are not the same kind of object, and several widely used models encode them differently — typically by prepending a marker. Calling the wrong method yields a correctly shaped vector and a working search with quietly worse results. The model used in this course is symmetric, which is why the bug is invisible in development and appears after a migration."
      },
      {
        stem: "A team upgrades to a better-benchmarked embedding model and retrieval gets worse. What are the likely causes?",
        options: [
          "The new model needs a much larger k value",
          "Wrong method for queries, or no normalisation",
          "The index was not rebuilt after the upgrade",
          "The new model produces fewer dimensions"
        ],
        answer: 1,
        why: "Both are invisible failures that a benchmark cannot capture, because neither is a property of the model — they are properties of how it is used. A symmetric-to-asymmetric change makes a previously harmless code path wrong, and a default normalisation change turns an inner-product index into one that ranks by magnitude too. One assertion each rules them out."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Embeddings",
    questions: [
      {
        level: "core",
        q: "What does an embedding actually measure?",
        strong: "A strong answer distinguishes similarity from relevance with a number.",
        answer: [
          {
            t: "p",
            text: "Semantic similarity of surface meaning — which is not the same as relevance, and the gap is bigger than people expect."
          },
          {
            t: "p",
            text: "I measured this. Against the query 'how do I reset my password', the text 'how do I reset my router' scored 0.533, and 'credential recovery signed link' — which is the language of the document that actually answers the question — scored 0.345. The irrelevant one is closer, because it shares four words and a sentence shape while the relevant one shares none."
          },
          {
            t: "p",
            text: "That is not a defect. The model is doing what it was trained to do. Relevance is a different question: does this text answer that question. The two correlate well enough that dense retrieval works, and the residual gap is exactly what cross-encoder reranking and query transformation exist to close."
          },
          {
            t: "p",
            text: "It is also why I would be wary of a retrieval system evaluated only on queries phrased in the documents' own vocabulary. A system that works when the user says what the technical writer said is a search box with extra steps."
          }
        ]
      },
      {
        level: "advanced",
        q: "What silent failures would you guard against in an embedding setup?",
        strong: "A strong answer gives two, with the assertion for each.",
        answer: [
          {
            t: "p",
            text: "Two, and both produce correctly shaped vectors, a working search and quietly worse results."
          },
          {
            t: "p",
            text: "The first is normalisation. Cosine equals the dot product only for unit vectors, and vector stores use inner product because it is cheap. Index un-normalised embeddings and the search still runs, still ranks, and is now ranking by direction and magnitude — which in some models correlates with document length, so you get a quiet bias toward long documents. The assertion is that indexed vectors have unit norm."
          },
          {
            t: "p",
            text: "The second is asymmetry. Some models prepend a marker to queries and a different one to passages, which is why the interface has embed_query and embed_documents as separate methods. Calling the wrong one costs accuracy with no error. The assertion is that the query path and the index path use matching methods of the same model instance."
          },
          {
            t: "p",
            text: "The reason I would put both in as assertions rather than rely on care is that neither is visible in development if your current model happens to be symmetric and normalise by default — which the common small models do. They appear after a model upgrade, as unexplained quality loss on a model that benchmarks better, which is a very confusing place to start debugging."
          }
        ]
      },
      {
        level: "core",
        q: "Why does cosine similarity reduce to a dot product in most retrieval code?",
        strong: "A strong answer gives the condition and what breaks without it.",
        answer: [
          {
            t: "p",
            text: "Because the vectors are unit length. Cosine is the dot product divided by the product of the two norms, and if both norms are one the denominator vanishes — so cosine and inner product are literally the same number."
          },
          {
            t: "p",
            text: "That is why vector stores offer an inner-product index and why that is the correct choice for normalised embeddings: you get cosine ordering for the cost of a dot product, which is a single fused multiply-add per dimension."
          },
          {
            t: "p",
            text: "What breaks without the condition is subtle, which is the part worth being careful about. If you index un-normalised vectors against an inner-product index, nothing fails. The search runs, returns results, and ranks them — by direction and magnitude, where you intended direction alone. In some models magnitude correlates with input length, so the practical effect is a quiet bias toward longer documents and retrieval quality that is slightly and inexplicably worse."
          },
          {
            t: "p",
            text: "There is no error and no warning anywhere, so I would assert it rather than rely on remembering: check that indexed vectors have unit norm at build time. It costs one line and rules out a failure that is otherwise only findable by suspecting it — typically after a model upgrade changes a default you did not know you depended on."
          }
        ]
      }
    ]
  }
});
