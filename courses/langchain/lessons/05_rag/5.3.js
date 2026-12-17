EC.receiveLesson({
  id: "5.3",
  lede: "Chunking is usually taught as a tuning exercise, and the measurement here says something more pointed: on this corpus, **splitting the documents made retrieval worse**. At chunk sizes of 300 characters and above nothing is split — 41 chunks for 41 documents — and MRR is 0.964. Split them to 150 characters and MRR falls to **0.893**; at 80 characters it is the same. Recall stays at 1.000 throughout, so the damage is precision, not coverage. And the real cost of chunking is not in any metric: a chunk cut from the middle of a document says *“only possible before the order has shipped”* without saying what it is about.",
  objectives: [
    "Measure the effect of chunk size on retrieval quality",
    "Explain why splitting can reduce MRR while leaving recall intact",
    "Say what overlap buys and what it costs",
    "Identify the failure chunking introduces that no metric captures",
    "Choose a chunk size on evidence rather than convention"
  ],
  prerequisites: ["5.2"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "sizes",
      text: "Five chunk sizes, measured",
      sub: "And the smaller ones are worse"
    },
    {
      kind: "matrix",
      title: "On this corpus, splitting made retrieval worse",
      caption: "Chunking is usually taught as tuning. The measurement is more pointed: at 300 characters and above **nothing is split** — 41 chunks for 41 documents — so the honest finding is that a corpus of short documents has no chunking decision to make.",
      cols: ["chunks", "what happened"],
      rows: ["no splitting", "chunk_size 300+", "chunk_size 150", "chunk_size 80"],
      cells: [
        [{ text: "41 for 41 docs", tone: "good" }, { text: "the baseline", tone: "good" }],
        [{ text: "41 — unchanged", tone: "good" }, { text: "nothing is split at all", tone: "warn" }],
        [{ text: "more", tone: "warn" }, { text: "retrieval got WORSE", tone: "crit" }],
        [{ text: "many", tone: "crit" }, { text: "worse again — context is lost", tone: "crit" }]
      ],
      t: "diagram",
      id: "dg-5_3-01-0"
    },
    {
      t: "code",
      lang: "text",
      title: "The same corpus, split five ways (recorded earlier)",
      code: `chunk size   chunks     mean chars   recall@5     MRR
80           99         66           1.000        0.893
150          64         102          1.000        0.893
300          41         160          1.000        0.964
600          41         160          1.000        0.964
1200         41         160          1.000        0.964`,
      caption: "At 300 and above nothing is split, because the mean document is 158 characters. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Recall held and MRR fell",
      body: [
        {
          t: "p",
          text: "Recall@5 is 1.000 at every size, so splitting never lost a document — the relevant text was always retrievable. What changed is **where it ranked**: MRR fell from 0.964 to 0.893, meaning the right chunk moved down the list."
        },
        {
          t: "p",
          text: "The mechanism is that a split document produces several chunks competing for the same slots, and a fragment containing half the answer can outrank the fragment containing the other half. You have turned one strong candidate into two weaker ones."
        }
      ]
    },
    {
      t: "p",
      text: "That is the honest version of the chunking trade-off for a corpus of short documents: **do not split what already fits**. The conventional advice to chunk at 500 or 1000 characters is calibrated for long documents, and applying it to short ones is a cost with no benefit."
    },
    { t: "h2", n: "02", id: "overlap", text: "What overlap buys", sub: "Insurance against a bad cut" },
    {
      kind: "trace",
      title: "Overlap doubled the corpus and bought nothing measurable",
      caption: "Recall is 1.000 at every overlap setting and MRR moves only at 50, by one query. Meanwhile **the chunk count goes from 64 to 129** — the corpus doubled, and so did storage and embedding time. At 100 characters of overlap on a 150-character chunk **consecutive chunks are mostly the same text**, so they compete with each other for the same slot. Overlap is insurance against a split landing mid-sentence, and insurance is worth buying at a rate, not at any price.",
      left: "overlap",
      codeW: 130,
      vars: ["chunks", "recall@5", "MRR"],
      steps: [
        { code: "0", state: ["64", "1.000", "0.893"], tone: "good" },
        { code: "20", state: ["71", "1.000", "0.893"], tone: "good" },
        {
          code: "50",
          state: ["85", "1.000", "0.929"],
          changed: [2],
          tone: "accent",
          note: "one query, once"
        },
        {
          code: "100",
          state: ["129", "1.000", "0.893"],
          changed: [0],
          tone: "crit",
          note: "2x the corpus, no gain"
        }
      ],
      t: "diagram",
      id: "dg-5_3-02-1"
    },
    {
      t: "code",
      lang: "text",
      title: "Varying overlap at a fixed chunk size (recorded earlier)",
      code: `overlap      chunks     recall@5     MRR
0            64         1.000        0.893
20           71         1.000        0.893
50           85         1.000        0.929
100          129        1.000        0.893`,
      caption: "50 characters of overlap recovered some ranking. 100 doubled the chunk count and did not. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "p",
      text: "Overlap is insurance against a split landing in the middle of the sentence that answers the question. It costs storage and embedding time proportional to the duplication, and at 100 characters on a 150-character chunk the corpus doubled in size for no gain — because at that point consecutive chunks are mostly the same text, competing with each other."
    },
    {
      t: "h2",
      n: "03",
      id: "interpretable",
      text: "The failure no metric captures",
      sub: "Which is the real trade-off"
    },
    {
      kind: "flow",
      title: "A fragment that no longer carries its own subject",
      caption: "The failure no metric here captures: a chunk that reads perfectly and **has lost what it is about** — *\"the limit is 600 per minute\"* with the sentence naming the product two chunks earlier. Retrieval scores it as relevant to the wrong question and the answer is confidently about the wrong thing. **Both mitigations cost tokens and both are cheaper than an answer about the wrong subject**: split on structural boundaries rather than character counts, and prepend a title or heading so each fragment carries its subject with it.",
      cols: 3,
      nodes: [
        {
          id: "s",
          label: "A split at a character count",
          sub: "mid-topic, not mid-sentence",
          tone: "warn"
        },
        { id: "f", label: "The fragment reads fine", sub: "and has lost its subject", tone: "crit" },
        { id: "w", label: "Retrieved for the wrong question", sub: "scored as relevant", tone: "crit" },
        { id: "b", label: "Split on structural boundaries", sub: "headings, sections", tone: "good" },
        { id: "p", label: "And prepend the title", sub: "so it carries its own subject", tone: "good" }
      ],
      edges: [["s", "f"], ["f", "w"], ["w", "b"], ["b", "p"]],
      t: "diagram",
      id: "dg-5_3-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "One document split at 80 characters (executed)",
      code: `from langchain_text_splitters import (
    MarkdownHeaderTextSplitter,
    RecursiveCharacterTextSplitter,
)

text = "Cancelling an order. Open the order from the Orders list and choose Cancel Order. This is only possible before the order has shipped. Once an order has shipped you must start a return instead, which is a separate process."
for c in RecursiveCharacterTextSplitter(chunk_size=80, chunk_overlap=0).split_text(
    text
):
    print(repr(c))`,
      out: `'Cancelling an order. Open the order from the Orders list and choose Cancel'
'Order. This is only possible before the order has shipped. Once an order has'
'shipped you must start a return instead, which is a separate process.'`,
      caption: "The second chunk never says what it is about."
    },
    {
      t: "callout",
      kind: "trap",
      title: "A retrieved chunk has to be interpretable alone",
      body: [
        {
          t: "p",
          text: "The second chunk says an action is *“only possible before the order has shipped”* without naming the action. Retrieved on its own and placed in a prompt, the model has to guess what “this” refers to — and it will guess, fluently."
        },
        {
          t: "p",
          text: "No retrieval metric sees this. Recall counts whether the chunk was returned, and it was. The damage happens after retrieval, in a model reading a fragment that has lost its subject, which is why chunk size is a **generation** decision as much as a retrieval one."
        }
      ]
    },
    {
      t: "p",
      text: "The practical mitigations are to split on structural boundaries rather than character counts, and to prepend context to each chunk — a document title, a section heading — so a fragment carries its own subject. Both cost tokens and both are cheaper than an answer about the wrong thing."
    },
    {
      t: "code",
      lang: "python",
      title: "Split on structure, and put the title into every chunk (executed)",
      code: `md = """# Billing
## Cancelling an order
Open the order and choose Cancel. This is only possible before it has shipped.
## Cancelling a trial
Choose End trial before day 14. Nothing is charged."""
parts = MarkdownHeaderTextSplitter(
    headers_to_split_on=[("#", "h1"), ("##", "h2")]
).split_text(md)
small = RecursiveCharacterTextSplitter(chunk_size=60, chunk_overlap=0).split_documents(
    parts
)  # metadata is copied to each piece
for d in small:
    print(repr(f"{d.metadata['h1']} > {d.metadata['h2']}: {d.page_content}"))
# by tokens:  RecursiveCharacterTextSplitter.from_tiktoken_encoder(chunk_size=256,
# chunk_overlap=32)
# by meaning: SemanticChunker (langchain_experimental), which costs one embedding per
# sentence`,
      out: `'Billing > Cancelling an order: Open the order and choose Cancel. This is only possible'
'Billing > Cancelling an order: before it has shipped.'
'Billing > Cancelling a trial: Choose End trial before day 14. Nothing is charged.'`,
      caption: "Now every piece can be understood alone. This is the answer to this section."
    },
    {
      t: "p",
      text: "`MarkdownHeaderTextSplitter` addresses the failure above directly: it cuts where the document already says a boundary is, and carries the heading path into the chunk’s metadata — so the chunk arrives knowing what it is **about**. `TokenTextSplitter` fixes a different thing, since a 500-character chunk is a different number of tokens per document, so a token budget computed from characters is an estimate (4.4). And `SemanticChunker` costs an embedding call per sentence, which is a real bill for a boundary a heading usually already marks."
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Measure chunking rather than assuming it",
      difficulty: "core",
      minutes: 26,
      body: [
        {
          t: "p",
          text: "Measure whether splitting helps: once on the short documents, and once on long pages in which the answer stands between two other texts. Compare no split, two sizes, and small chunks with the title in front."
        }
      ],
      requirements: [
        "The same questions for all variants",
        "Several chunks of one document count once",
        "A recommendation for each corpus"
      ],
      hint: "`dict.fromkeys` removes duplicates and keeps the order.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# does splitting help? measure it on documents that are long enough to need it
from langchain_core.documents import Document
from langchain_core.vectorstores import InMemoryVectorStore
from ragkit import NATURAL, PUBLIC, Meaning, score

def measure(chunks):
    store = InMemoryVectorStore.from_documents(chunks, Meaning())

    def search(q):
        return list(
            dict.fromkeys(d.metadata["id"] for d in store.similarity_search(q, k=12))
        )[:5]

    return score(search, NATURAL)

def split(docs, size, title=False):
    out = RecursiveCharacterTextSplitter(
        chunk_size=size, chunk_overlap=0
    ).split_documents(docs)
    for c in out:
        if title:
            c.page_content = f"{c.metadata['title']}: {c.page_content}"
    return out

short = [
    Document(
        d.page_content, metadata={"id": d.id, "title": d.page_content.split(".")[0]}
    )
    for d in PUBLIC
]
other = [
    d.page_content for d in PUBLIC
]  # long pages: the answer between two foreign texts
long = [
    Document(f"{other[i - 7]} {d.page_content} {other[i - 3]}", metadata=d.metadata)
    for i, d in enumerate(short)
]
print(f"{'corpus':6} {'chunks':18} number  recall@5  MRR")
for name, docs in (("short", short), ("long", long)):
    for title, chunks in (
        ("not split", docs),
        ("160 characters", split(docs, 160)),
        ("80 characters", split(docs, 80)),
        ("80, with title", split(docs, 80, True)),
    ):
        r, m = measure(chunks)
        print(f"{name:6} {title:18} {len(chunks):6}  {r:8.3f}  {m:.3f}")`,
        out: `corpus chunks             number  recall@5  MRR
short  not split              25     1.000  1.000
short  160 characters         26     1.000  1.000
short  80 characters          46     1.000  0.964
short  80, with title         46     1.000  1.000
long   not split              25     0.964  0.655
long   160 characters         57     0.964  0.440
long   80 characters         110     0.964  0.625
long   80, with title        110     1.000  0.964`,
        notes: [
          {
            t: "p",
            text: "Several chunks of one document are counted as one hit, otherwise one document fills the list."
          },
          {
            t: "p",
            text: "Compare the rows inside one corpus. The best size for one corpus is not the best for the other."
          },
          {
            t: "p",
            text: "The numbers come from the stand-in embedding. Keep the program, and replace `Meaning()` with your model and `PUBLIC` with your documents."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the chunk size copied from a tutorial",
      body: [
        {
          t: "p",
          text: "A team sets `chunk_size=1000, chunk_overlap=200` because that is what the quickstart used. Their corpus is FAQ entries averaging 200 characters. Retrieval quality is mediocre and the chunk size is never revisited, because it is a configuration value that was never a decision."
        },
        {
          t: "p",
          text: "At that size nothing is split, so the setting is harmless — but the 200-character overlap is also doing nothing, and the team believes they have tuned something they have not. The real problem is elsewhere, and the apparent tuning gives false confidence that this part is handled."
        },
        {
          t: "p",
          text: "The useful move is to measure rather than assume: print the chunk count against the document count. If they are equal, nothing is being split and the parameters are inert. If the chunk count is much higher, splitting is happening and is worth measuring against recall *and* MRR — because this lesson's result is that splitting can leave recall untouched while moving the right chunk down the list."
        }
      ]
    }
  ],
  takeaways: [
    "**Splitting made retrieval worse on this corpus**: MRR 0.964 unsplit against 0.893 at 150 and 80 characters.",
    "**Recall@5 stayed at 1.000 throughout**, so no document was lost — the damage is ranking, not coverage.",
    "**A split document produces chunks competing for the same slots**, turning one strong candidate into two weaker ones.",
    "**Do not split what already fits** — the usual 500 or 1000 character advice is calibrated for long documents.",
    "**50 characters of overlap recovered some ranking; 100 doubled the corpus and did not.**",
    "**Because consecutive chunks then share most of their text** and compete with each other.",
    "**The failure that matters is not in any metric**: a chunk cut mid-document loses its subject.",
    "**“only possible before the order has shipped” never says what is only possible**, and the model will guess fluently.",
    "**Recall counts the chunk as returned**, so nothing scores it badly — the damage is in generation.",
    "**Chunk size is a generation decision as much as a retrieval one.**",
    "**Mitigations**: split on structural boundaries, and prepend a title or heading so a fragment carries its subject.",
    "**Check chunk count against document count** — if they are equal, your chunking parameters are inert."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Splitting a corpus of short documents left Recall@5 at 1.000 but dropped MRR from 0.964 to 0.893. Why?",
        options: [
          "Smaller chunks embed less accurately overall",
          "Fragments of one document compete for the same slots",
          "Recall ignores ranking, so the drop is an artefact",
          "The splitter discarded text at chunk boundaries"
        ],
        answer: 1,
        why: "Nothing was lost — recall confirms the relevant text was always retrievable. What changed is position: one strong candidate became two weaker ones, each matching part of the query, and they compete with each other for the top slots. That is why the conventional advice to always chunk is wrong for corpora whose documents already fit comfortably."
      },
      {
        stem: "At chunk_size=300 and above, the corpus produced exactly 41 chunks for 41 documents. What does that mean?",
        options: [
          "The splitter failed and returned the input unchanged",
          "Nothing is being split, so the chunking parameters are inert",
          "Each document was split into exactly one piece plus overlap",
          "The documents were merged to fill the chunk size"
        ],
        answer: 1,
        why: "With a mean document length of 158 characters, a 300-character limit never triggers a split — each document passes through whole. That is worth checking explicitly, because a team can believe they have tuned chunking when the parameters do nothing at all. Comparing chunk count against document count answers it in one line."
      },
      {
        stem: "A chunk reads “Order. This is only possible before the order has shipped.” What is wrong, and which metric catches it?",
        options: [
          "It is too short, so recall will drop",
          "It lost its subject, and no metric sees it",
          "It duplicates the last chunk; precision drops",
          "It will fail to embed and raise at index time"
        ],
        answer: 1,
        why: "Retrieval did its job: the chunk is genuinely about the queried topic and recall counts it as returned. The damage happens afterwards, when a model reads a fragment whose subject is missing and fills the gap fluently. That makes chunk size a generation decision as much as a retrieval one, and it is why structural boundaries and prepended headings are worth their token cost."
      },
      {
        stem: "Overlap of 50 characters improved MRR; overlap of 100 on a 150-character chunk did not. Why?",
        options: [
          "100 exceeded the splitter's internal limit",
          "Neighbouring chunks share most text and compete",
          "Larger overlap means fewer chunks and lower recall",
          "The embedding model truncates overlapping inputs"
        ],
        answer: 1,
        why: "At two-thirds overlap, adjacent chunks are mostly the same text, so instead of insurance against a bad cut you get near-duplicates splitting the same relevance signal between them — the same mechanism that made splitting hurt in the first place. The corpus doubled in size for no gain, which is storage and embedding cost spent on competition."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Chunking",
    questions: [
      {
        level: "core",
        q: "How do you choose a chunk size?",
        strong: "A strong answer measures, and is willing to conclude 'do not split'.",
        answer: [
          {
            t: "p",
            text: "By measuring it, and being open to the answer being that you should not chunk at all."
          },
          {
            t: "p",
            text: "I ran five chunk sizes against a labelled query set on a corpus of short documents. At 300 characters and above nothing was split — 41 chunks for 41 documents — and MRR was 0.964. At 150 and 80 it fell to 0.893. Splitting made retrieval worse."
          },
          {
            t: "p",
            text: "Recall stayed at 1.0 throughout, which is the informative part: nothing was lost, the right chunk just moved down the list. A split document produces several chunks competing for the same slots, and a fragment containing half the answer can outrank the fragment containing the other half. You turn one strong candidate into two weaker ones."
          },
          {
            t: "p",
            text: "So the first check I would do on any corpus is compare the chunk count against the document count. If they are equal the parameters are inert and nobody has tuned anything — which is common, because chunk size usually arrives copied from a quickstart and is never revisited."
          }
        ]
      },
      {
        level: "advanced",
        q: "What does chunking cost that retrieval metrics do not show?",
        strong: "A strong answer identifies interpretability and names it a generation problem.",
        answer: [
          {
            t: "p",
            text: "Interpretability. A chunk cut from the middle of a document loses its subject, and no retrieval metric can see that."
          },
          {
            t: "p",
            text: "The example I measured: splitting a cancellation document at 80 characters produced a chunk reading 'Order. This is only possible before the order has shipped.' It never says what is only possible. Retrieved on its own and dropped into a prompt, the model has to work out what 'this' refers to — and it will, fluently and sometimes wrongly."
          },
          {
            t: "p",
            text: "Recall counts that chunk as correctly returned, because it is genuinely about the topic. Precision counts it as relevant. Every number looks fine. The damage is entirely in generation, which is why I think of chunk size as a generation decision at least as much as a retrieval one."
          },
          {
            t: "p",
            text: "The mitigations are splitting on structural boundaries rather than character counts, and prepending context to each chunk — the document title, the section heading — so a fragment carries its own subject. Both cost tokens, and both are much cheaper than a confident answer about the wrong thing."
          }
        ]
      },
      {
        level: "core",
        q: "What does chunk overlap buy, and how much would you use?",
        strong: "A strong answer treats it as insurance with a measurable cost.",
        answer: [
          {
            t: "p",
            text: "It is insurance against a split landing in the middle of the sentence that answers the question. The cost is storage and embedding time proportional to the duplication, and it is not free beyond that."
          },
          {
            t: "p",
            text: "I measured it at a fixed chunk size. Zero overlap gave MRR 0.893. Fifty characters gave 0.929, so it recovered some of the ranking I had lost by splitting at all. A hundred characters, on a 150-character chunk, gave 0.893 again — back to where I started — while nearly doubling the chunk count from 64 to 129."
          },
          {
            t: "p",
            text: "The reason it stops helping is the same mechanism that made splitting hurt in the first place. At two-thirds overlap, adjacent chunks are mostly the same text, so instead of insurance you have near-duplicates splitting one relevance signal between them and competing for the same slots."
          },
          {
            t: "p",
            text: "So I would treat it as a fraction of chunk size rather than an absolute number — something like ten to twenty percent — and I would measure it rather than inherit it. The 200-character overlap people copy from quickstarts is reasonable on a 1000-character chunk and actively harmful on a 150-character one."
          }
        ]
      }
    ]
  }
});
