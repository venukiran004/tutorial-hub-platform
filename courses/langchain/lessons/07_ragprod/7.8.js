EC.receiveLesson({
  id: "7.8",
  lede: "A table is the worst case for text extraction, because the extracted text is syntactically fine and semantically destroyed. *“What is the rate limit on Growth”* needs the **association** between `Growth` and `2400/min`, and row-major extraction puts those tokens next to the wrong neighbours. The chunk still retrieves — it is genuinely about rate limits and plans — so the model answers confidently from scrambled input, which is 5.2's invisible failure with numbers in it. Of the three architectures for this, the production default is **summarise-then-embed**, and the reason is not accuracy: it keeps the retrieval index textual, so everything measured in modules 5 to 7 still applies.",
  objectives: [
    "Explain why table extraction destroys the association that answers the question",
    "Compare the three multimodal RAG architectures on their trade-offs",
    "Justify the production default on grounds other than accuracy",
    "Explain why the summary sets the ceiling of the whole system",
    "Write a summarisation instruction that preserves retrievability"
  ],
  prerequisites: ["5.2", "6.3"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "table",
      text: "Why extraction loses the answer",
      sub: "The worst case is a table"
    },
    {
      kind: "steps",
      title: "A table is the worst case for text extraction",
      caption: "The extracted text is **syntactically fine and semantically destroyed**. *“What is the rate limit on Growth”* needs the association between `Growth` and `2400/min`, and row-major extraction separates them — so the document retrieves and cannot answer.",
      items: [
        {
          label: "the table in the source",
          desc: "Growth and 2400/min are in the same ROW — the association is spatial",
          tone: "good",
          code: "intact"
        },
        {
          label: "row-major text extraction",
          desc: "produces valid text with the cells in reading order",
          tone: "warn",
          code: "lossy"
        },
        {
          label: "the association is gone",
          desc: "Growth and 2400/min are now far apart in one long line",
          tone: "crit",
          code: "destroyed"
        },
        {
          label: "so it retrieves and cannot answer",
          desc: "and the summary written at ingest sets the ceiling on everything after (7.8)",
          tone: "crit",
          code: "the ceiling"
        }
      ],
      t: "diagram",
      id: "dg-7_8-01-0"
    },
    {
      t: "code",
      lang: "text",
      title: "The source",
      code: `Plan        Seats   Rate limit   Price
Starter     5       600/min      $49
Growth      25      2400/min     $199
Enterprise  custom  custom       custom`,
      caption: "Four columns, and the meaning is entirely in the alignment."
    },
    {
      t: "code",
      lang: "python",
      title: "Extraction, and a form that keeps the meaning (executed)",
      code: `rows = [
    ("Starter", "5", "600/min", "$49"),
    ("Growth", "25", "2400/min", "$199"),
    ("Enterprise", "custom", "custom", "custom"),
]
head = ("Plan", "Seats", "Rate limit", "Price")
print("extracted :", " ".join([*head, *(c for r in rows for c in r)]))
sentences = [
    f"{r[0]} plan: " + ", ".join(f"{h} {v}" for h, v in zip(head[1:], r[1:]))
    for r in rows
]
for s in sentences:
    print("per row   :", s)`,
      out: `extracted : Plan Seats Rate limit Price Starter 5 600/min $49 Growth 25 2400/min $199 Enterprise custom custom custom
per row   : Starter plan: Seats 5, Rate limit 600/min, Price $49
per row   : Growth plan: Seats 25, Rate limit 2400/min, Price $199
per row   : Enterprise plan: Seats custom, Rate limit custom, Price custom`,
      caption: "Every row becomes a sentence that can be understood alone. For a table with a clear structure you need no model for that."
    },
    {
      t: "callout",
      kind: "trap",
      title: "And it still retrieves",
      body: [
        {
          t: "p",
          text: "*“What is the rate limit on Growth”* needs the association between `Growth` and `2400/min`. In the extracted text those tokens are adjacent to the wrong neighbours, and an embedding of that string carries no column structure at all."
        },
        {
          t: "p",
          text: "Worse, the chunk scores well — it is genuinely about rate limits and plans — so retrieval returns it, the metrics look healthy, and the model answers confidently from scrambled input. This is 5.2's invisible failure, and the presence of numbers makes it more dangerous rather than less, because a wrong number reads exactly like a right one."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "three",
      text: "The three architectures",
      sub: "No vision model here, so this is the design comparison"
    },
    {
      kind: "matrix",
      title: "Three architectures for images and tables",
      caption: "Three genuinely different answers to the same problem. **A shared embedding space** searches both modalities at once and needs a model trained for it. **Describe-then-embed** writes a text description with a vision model, embeds the **description**, stores the original and returns the original — so every stored vector comes from one text model and every comparison is text-to-text. And **page-as-image** stops extracting anything, which removes chunking and parsing along with the problem.",
      cols: ["How it works", "What it needs"],
      rows: ["A shared embedding space", "Describe, then embed", "Page as image"],
      cells: [
        ["one space, both modalities, searched together", { text: "a model trained for it", tone: "warn" }],
        [
          { text: "embed the description, return the original", tone: "good" },
          "a vision call per asset, once"
        ],
        [
          "treat each page as an image, many vectors",
          { text: "a vision-language retriever", tone: "warn" }
        ]
      ],
      t: "diagram",
      id: "dg-7_8-02-1"
    },
    { t: "h3", text: "A. Shared-space embeddings (CLIP-style)" },
    { t: "p", text: "Embed images and text into one vector space and search both at once." },
    {
      t: "ul",
      items: [
        "**+** one index, one query path",
        "**−** trained on captions, so weak on dense text, tables and charts",
        "**−** cannot be inspected — you get a vector, not a readable chunk"
      ]
    },
    { t: "h3", text: "B. Summarise-then-embed (`MultiVectorRetriever`)" },
    {
      t: "p",
      text: "A vision model writes a text description of each image or table; you embed the **description**, store the original, and return the original."
    },
    {
      t: "ul",
      items: [
        "**+** the retrieval index stays pure text — all of modules 5 to 7 apply",
        "**+** the description is human-readable, so failures are debuggable",
        "**+** the summary is written once, offline, at ingest",
        "**−** quality is capped by the summary; what it omits is unretrievable"
      ]
    },
    { t: "h3", text: "C. Page-as-image (ColPali-style)" },
    {
      t: "p",
      text: "Skip extraction entirely: embed the rendered page, and feed the page image to a vision model at generation time."
    },
    {
      t: "ul",
      items: [
        "**+** nothing is lost, because nothing is extracted",
        "**−** every query pays vision-model inference over images",
        "**−** citations are a page, not a passage"
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "default",
      text: "Why B is the default",
      sub: "And the reason is not accuracy"
    },
    {
      kind: "flow",
      title: "Why describe-then-embed is the default",
      caption: "It is usually presented as the pragmatic compromise and it is better than that: **once every stored vector comes from one text model, every comparison is text-to-text in one space** — so there is no modality gap to calibrate, no cross-modal score to reconcile, and none of 6.4's incomparable-scale problem arrives in a new form. The cost is **a vision call per asset at index time, paid once**, against a retrieval-time cost that the other two architectures carry on every query.",
      cols: 3,
      nodes: [
        {
          id: "v",
          label: "A vision model describes each asset",
          sub: "once, at index time",
          tone: "violet"
        },
        { id: "e", label: "Embed the description", sub: "with the same text model", tone: "good" },
        { id: "o", label: "One model, one space", sub: "every comparison text-to-text", tone: "good" },
        { id: "n", label: "No modality gap to calibrate", sub: "and no 6.4 in a new form", tone: "good" },
        {
          id: "c",
          label: "Cost paid once, not per query",
          sub: "which the others do not do",
          tone: "teal"
        }
      ],
      edges: [["v", "e"], ["e", "o"], ["o", "n"], ["n", "c"]],
      t: "diagram",
      id: "dg-7_8-03-2"
    },
    {
      t: "callout",
      kind: "insight",
      title: "It keeps the retrieval index textual",
      body: [
        {
          t: "p",
          text: "Everything measured in modules 5 to 7 still applies to a text index: BM25 over the summaries, rank fusion, MMR, cross-encoder reranking, metadata filters. A and C give all of that up for a different embedding space, which is a large sacrifice for a capability most corpora need on a minority of their content."
        },
        {
          t: "p",
          text: "And it is **debuggable**. When a table is not retrieved you can read its summary and see that it says *“a pricing table”* and never mentions rate limits — a fixable ingestion bug with a visible cause. With A you have a vector and a shrug."
        }
      ]
    },
    {
      t: "p",
      text: "The cost structure favours it too: the vision model runs **once per asset at ingest**, not once per query. C inverts that, which is the same precompute argument 6.1 made about bi-encoders — work that does not depend on the query belongs before the query arrives."
    },
    {
      t: "h2",
      n: "04",
      id: "summary",
      text: "The summary is a prompt-engineering problem",
      sub: "And it sets the system's ceiling"
    },
    {
      t: "p",
      text: "Since what the summary omits is **permanently unretrievable**, the summarisation instruction decides the ceiling of the whole system. That makes it the highest-leverage prompt in a multimodal pipeline, and it is usually an afterthought."
    },
    {
      t: "ladder",
      lang: "text",
      title: "Summarising a pricing table",
      rungs: [
        {
          level: "bad",
          label: "Describe the asset",
          why: "Retrievable by nothing a user would ask.",
          code: "A table showing pricing information.",
          note: "A query for 'rate limit on Growth' has nothing to match. The table is in the index and is effectively invisible."
        },
        {
          level: "ok",
          label: "Describe the structure",
          why: "Better, and still missing the values.",
          code: `A pricing table with columns for plan, seats, rate limit and price,
covering the Starter, Growth and Enterprise plans.`,
          note: "Now retrievable by 'pricing plans' and by 'rate limit', but a query naming a specific plan and asking for a specific number still cannot match the figure."
        },
        {
          level: "best",
          label: "State the values",
          why: "Retrievable by the questions people actually ask.",
          code: `Pricing table. Starter: 5 seats, 600 requests/min, $49.
Growth: 25 seats, 2400 requests/min, $199.
Enterprise: custom seats, limits and price.`,
          note: "'Rate limit on Growth' now matches directly, and the association between the plan name and the number is preserved in prose — which is exactly what the extraction destroyed."
        }
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "Ask for the values, not a description of the asset",
      body: [
        {
          t: "p",
          text: "The instinct when prompting for a summary is to ask what the thing *is*. What retrieval needs is what the thing *says* — the entities, the numbers, and the associations between them, written as prose that a query can match."
        },
        {
          t: "p",
          text: "And read a sample of the generated summaries before indexing them. That is 5.2's rule applied one layer up: a summariser that “works” can produce fluent descriptions that are useless for retrieval, and nothing downstream will tell you, because the asset will simply never be returned."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "Describe, index the description, return the original (executed)",
      code: `import base64
from langchain_core.documents import Document
from langchain_core.messages import HumanMessage
from langchain_classic.retrievers import (
    MultiVectorRetriever,
)  # pip install langchain-classic
from langchain_classic.storage import InMemoryStore
from fake import FakeChatModel
from ragkit import make_store

png = base64.b64encode(b"...the bytes of the picture...").decode()
message = HumanMessage(
    [
        {
            "type": "text",
            "text": "Write down every number in this chart with its label.",
        },
        {"type": "image", "base64": png, "mime_type": "image/png"},
    ]
)  # or {"type": "image", "url": "https://..."}
vision = FakeChatModel(
    ["Outage minutes per month: January 12, February 3, March 41."]
)  # a real model with vision reads the picture once
summary = vision.invoke([message]).content

mv = MultiVectorRetriever(
    vectorstore=make_store([]), docstore=InMemoryStore(), id_key="asset"
)
mv.vectorstore.add_documents(
    [
        Document(summary, metadata={"asset": "chart-7"}),
        Document("Pricing table of all plans", metadata={"asset": "table-1"}),
    ]
)
mv.docstore.mset(
    [
        (
            "chart-7",
            Document("", metadata={"image": png, "file": "report.pdf, page 7"}),
        ),
        ("table-1", Document("\\n".join(sentences))),
    ]
)
hit = mv.invoke("how long was the outage in March")[0]
print(
    "found by its description, returned:",
    hit.metadata["file"],
    "| bytes attached:",
    hit.metadata["image"] == png,
)`,
      out: "found by its description, returned: report.pdf, page 7 | bytes attached: True",
      caption: "**The current form of a content block is `{\"type\": \"image\", \"base64\": ..., \"mime_type\": ...}`.** LangChain translates it for each provider, and the older form with `source_type` and `data` is still accepted. Audio and video have the same shape, but only a few models accept them."
    },
    {
      t: "p",
      text: "**The architectural rule is to keep media out of the retrieval loop:** index a text description or a multimodal embedding, retrieve an identifier, and attach the bytes only to the final model call. A pipeline that carries base64 through every reranking and compression step ships megabytes per query to move data the retriever never looks at."
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Compare the multimodal architectures",
      difficulty: "advanced",
      minutes: 32,
      body: [
        {
          t: "p",
          text: "Compare three ways to index a table: a description, the extracted text, and one sentence per row. Use four questions and check whether the value and its plan stand together in the first hit. Then write a test that finds lost numbers."
        }
      ],
      requirements: [
        "The value and the right plan in one chunk",
        "Three forms, four questions",
        "A check for lost numbers"
      ],
      hint: "A value without its plan is no answer.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# does the description contain what people ask for? test it with questions, and
# compare three ways to describe a table
import re
from ragkit import Meaning

ASK = [
    ("rate limit of the Growth plan", "2400/min"),
    ("price of Starter", "$49"),
    ("how many seats has Growth", "25"),
    ("price of Enterprise", "custom"),
]
forms = {
    "a description": [
        "A table with the plans, the seats, the rate limits and the prices of the product."
    ],
    "extracted text": [" ".join([*head, *(c for r in rows for c in r)])],
    "a sentence per row": sentences,
}

def answerable(
    chunk, question, value
):  # the value must stand in one chunk, next to its plan and no other plan
    plan = next(r[0] for r in rows if r[0] in question)
    return (
        value in chunk
        and plan in chunk
        and not any(r[0] in chunk for r in rows if r[0] != plan)
    )

for name, chunks in forms.items():
    store = make_store([Document(c, id=str(i)) for i, c in enumerate(chunks)])
    got = [
        answerable(store.similarity_search(q, k=1)[0].page_content, q, v)
        for q, v in ASK
    ]
    print(
        f"{name:19} values present {sum(any(v in c for c in chunks) for _, v in ASK)}/4   answer can be read from the first hit {sum(got)}/4"
    )

def lost(original, summary):
    return [n for n in re.findall(r"\\$?\\d[\\d./a-z]*", original) if n not in summary]

print(
    "numbers lost by the description:",
    lost(" ".join(sentences), forms["a description"][0]),
)
print(
    "numbers lost by the sentences  :", lost(" ".join(sentences), " ".join(sentences))
)`,
        out: `a description       values present 0/4   answer can be read from the first hit 0/4
extracted text      values present 4/4   answer can be read from the first hit 0/4
a sentence per row  values present 4/4   answer can be read from the first hit 3/4
numbers lost by the description: ['5', '600/min', '$49', '25', '2400/min', '$199']
numbers lost by the sentences  : []`,
        notes: [
          {
            t: "p",
            text: "The description says what the table *is*. It contains no value, so no question about a value can be answered."
          },
          {
            t: "p",
            text: "The extracted text contains all values, but it does not say which plan a value belongs to."
          },
          {
            t: "p",
            text: "With one sentence per row the value and its plan stand together. One question still finds the wrong row first, and that is a matter of the search (6.3, 6.7) and no longer of the form."
          },
          {
            t: "p",
            text: "`lost` is a test for your import: every number of the original must occur in the text that you index."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the charts nobody could find",
      body: [
        {
          t: "p",
          text: "A team indexes a library of reports with charts using summarise-then-embed. Retrieval quality on text is good and no chart is ever returned for a question about the data it shows."
        },
        {
          t: "p",
          text: "The summarisation prompt asked the model to describe each image, so the summaries read *“a bar chart showing quarterly revenue”*. That matches a query about bar charts and matches nothing about revenue figures, growth rates or specific quarters — which is what users ask about. The information is in the index and unreachable."
        },
        {
          t: "p",
          text: "The fix is in the instruction, not the architecture: ask for the values and the trend in prose — the axes, the series names, the notable figures, the direction of change. And verify by sampling: embed a handful of realistic questions against the generated summaries before indexing the whole library. Both are ingestion-time checks, which is the only time they are cheap, because what the summary omits cannot be recovered without re-running the vision model over every asset."
        }
      ]
    }
  ],
  takeaways: [
    "**A table's meaning is in its alignment**, which row-major extraction destroys.",
    "**The question needs an association** between a plan name and a number; extraction puts them next to wrong neighbours.",
    "**And the chunk still retrieves**, so the metrics look healthy and the model answers from scrambled input.",
    "**Three architectures**: shared-space embeddings, summarise-then-embed, page-as-image.",
    "**Shared-space is one index and uninspectable**, and weak on dense text, tables and charts.",
    "**Page-as-image loses nothing and pays vision inference per query**, with page-level citations.",
    "**Summarise-then-embed is the default, and not because it is most accurate.**",
    "**It keeps the retrieval index textual**, so BM25, fusion, MMR, reranking and filters all still apply.",
    "**And it is debuggable** — a readable summary against a vector and a shrug.",
    "**The vision model runs once per asset at ingest**, not once per query (6.1's precompute argument).",
    "**The summary sets the system's ceiling**, because what it omits is permanently unretrievable.",
    "**Ask for the values, not a description of the asset.**",
    "**Sample the generated summaries before indexing** — 5.2's rule, one layer up."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Why does naive table extraction defeat a question like “what is the rate limit on Growth”?",
        options: [
          "The numbers are tokenised inconsistently",
          "Row-major text separates the cells it must pair",
          "Tables are usually too long for one chunk",
          "The embedding model cannot represent numbers"
        ],
        answer: 1,
        why: "A table's meaning lives in its column alignment, and flattening it row-major puts 'Growth' adjacent to '25' and '2400/min' adjacent to '$199' in a single stream with no structure. The association that answers the question is simply absent from the text, and no embedding of that text can recover it. The chunk still scores well because it is genuinely about plans and limits."
      },
      {
        stem: "Why is summarise-then-embed the usual production default?",
        options: [
          "It is the most accurate of the three options",
          "Text stays indexed, so every tool still applies",
          "It needs no vision model at any stage at all",
          "It produces the smallest index on disk overall"
        ],
        answer: 1,
        why: "A shared embedding space or a page-image index gives up the entire text-retrieval toolkit built across modules 5 to 7, which is a large sacrifice for a capability most corpora need on a minority of their content. Summaries also happen to be human-readable, so an unretrievable asset has a visible cause, and the vision model runs once per asset at ingest rather than per query."
      },
      {
        stem: "Why does the summarisation instruction set the whole system's ceiling?",
        options: [
          "Longer summaries always retrieve better",
          "Whatever it omits can never be retrieved",
          "The model reads the summary when answering",
          "Summaries determine the chunk size used"
        ],
        answer: 1,
        why: "The index contains the summary's embedding, not the asset's, so a fact the summary does not mention cannot be matched by any query. Recovering it means re-running the vision model over every asset, which is why reading a sample of generated summaries before indexing is the cheap moment to catch the problem — 5.2's rule applied one layer up."
      },
      {
        stem: "A chart library is indexed with summaries like “a bar chart showing quarterly revenue”, and no chart is ever retrieved. What is the fix?",
        options: [
          "Switch to a shared-space embedding model",
          "State values and trends in prose; test with questions",
          "Increase the chunk overlap on the summaries",
          "Index the chart images beside the summaries"
        ],
        answer: 1,
        why: "The summaries describe what the asset is, which matches queries about bar charts and nothing about revenue figures, growth rates or specific quarters. The architecture is fine; the prompt is asking the wrong question. Verifying by embedding a few realistic queries against the generated summaries catches this at ingest, which is the only point at which it is cheap to fix."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Multimodal RAG",
    questions: [
      {
        level: "core",
        q: "How would you handle PDFs full of tables and charts?",
        strong: "A strong answer picks summarise-then-embed and justifies it structurally.",
        answer: [
          {
            t: "p",
            text: "Summarise-then-embed. A vision model writes a text description of each table or chart at ingest, I embed the description, store the original, and return the original at query time."
          },
          {
            t: "p",
            text: "The reason is not that it is the most accurate option — page-as-image loses nothing because it extracts nothing. It is that summarise-then-embed keeps the retrieval index textual, so everything I have built stays applicable: BM25 for exact terms, rank fusion, diversity selection, cross-encoder reranking, metadata filters for access control. A shared embedding space or a page-image index gives all of that up."
          },
          {
            t: "p",
            text: "It is also debuggable, which matters more than it sounds. If a table is never retrieved I can read its summary and see that it says 'a pricing table' and never mentions rate limits. That is a fixable ingestion bug with a visible cause. With a shared-space model I would have a vector and no way to inspect it."
          },
          {
            t: "p",
            text: "And the cost sits in the right place: the vision model runs once per asset at ingest, not once per query. That is the same precompute argument that makes bi-encoders usable for retrieval in the first place."
          }
        ]
      },
      {
        level: "advanced",
        q: "What is the main risk with that approach?",
        strong: "A strong answer identifies the summary as the ceiling and makes it verifiable.",
        answer: [
          {
            t: "p",
            text: "The summary is the ceiling. What it omits is permanently unretrievable, because the summary is what gets embedded — not the asset."
          },
          {
            t: "p",
            text: "So the summarisation prompt is the highest-leverage prompt in the whole pipeline, and it is usually written as an afterthought. The failure I would expect is asking the model to describe the asset: you get 'a bar chart showing quarterly revenue', which matches queries about bar charts and nothing about revenue figures or specific quarters. The data is in the index and unreachable."
          },
          {
            t: "p",
            text: "The instruction has to ask for the values rather than a description — the series names, the axes, the notable figures, the direction of change, written as prose a query can match. For a table, that means stating each row with its values so the association between a plan name and its rate limit survives in text, which is exactly what flat extraction destroys."
          },
          {
            t: "p",
            text: "And I would verify it before indexing the whole corpus: generate summaries for a sample, write the questions users will actually ask, and embed those against the summaries. That costs an hour and it is the only cheap moment to catch it, because recovering an omission later means re-running the vision model over every asset."
          },
          {
            t: "p",
            text: "It is the same discipline as reading loaded documents before building on them, one layer up. A summariser that produces fluent, useless descriptions looks like it is working, and nothing downstream reports the problem because the asset simply never comes back."
          }
        ]
      },
      {
        level: "core",
        q: "How would you know whether your multimodal ingestion is working?",
        strong: "A strong answer checks at ingest, because later is expensive.",
        answer: [
          {
            t: "p",
            text: "By embedding realistic questions against the generated summaries, at ingest time, before indexing the corpus — because what the summary omits cannot be recovered without re-running the vision model over every asset."
          },
          {
            t: "p",
            text: "Concretely: take a sample of tables and charts, generate their summaries, write the questions users will actually ask about them, and check that the summary retrieves for those questions. If a pricing table's summary does not match 'rate limit on Growth', the ingestion is broken and no amount of retrieval tuning will fix it."
          },
          {
            t: "p",
            text: "The failure I would be looking for is a summariser that produces fluent descriptions rather than values — 'a bar chart showing quarterly revenue' matches queries about bar charts and nothing about revenue figures. It looks like it is working, and the asset is simply never returned."
          },
          {
            t: "p",
            text: "And I would read the summaries, not just measure them. That is the same rule as reading loaded documents before building on them — ten minutes catches most of it, and nothing downstream reports the problem because retrieval and generation both behave correctly on content that is merely absent."
          },
          {
            t: "p",
            text: "The reason this all has to happen at ingest is the cost asymmetry. Fixing a summarisation prompt before indexing is a prompt change; fixing it afterwards is a full re-ingestion of every image and table in the corpus."
          }
        ]
      }
    ]
  }
});
