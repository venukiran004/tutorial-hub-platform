EC.receiveLesson({
  id: "5.2",
  lede: "A loader turns a source into `Document` objects, and the half that decides what your system can do later is the **metadata**. Source, page, owner, visibility, last-updated: each is nearly free to capture at load time and effectively impossible to reconstruct from the text afterwards, so getting it wrong means re-ingesting the corpus. The other thing worth knowing before building anything on top of a loader is that several common formats **lose their structure silently** — a PDF with columns, a spreadsheet without its header row, HTML with the navigation mixed in. The text is syntactically fine and semantically scrambled, and nothing reports it.",
  objectives: [
    "Describe what a loader produces and which half matters later",
    "List the metadata fields worth capturing at load time",
    "Name the formats that lose structure when loaded naively",
    "Explain why reading ten loaded documents catches most ingestion bugs",
    "Recognise that metadata is unrecoverable after the fact"
  ],
  prerequisites: ["5.1", "1.6"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "produces",
      text: "What a loader produces",
      sub: "Text, and the fields you will wish you had"
    },
    {
      kind: "flow",
      title: "Two fields, and the metadata is the one that has to survive",
      caption: "A loader produces `Document(page_content, metadata)` — and 1.6 established that **the metadata survives every later stage untouched**, which is what makes retrieval-time filtering possible at all. So what the loader chooses to record is a decision about what you will be able to filter on later: **a `team` and a `public` flag set here are what 4.7's metadata-filter defence is built on**, and a field the loader did not capture cannot be recovered downstream.",
      cols: 3,
      nodes: [
        { id: "l", label: "The loader", sub: "one per format", tone: "accent" },
        { id: "p", label: "page_content", sub: "the text, to be split and embedded", tone: "accent" },
        { id: "m", label: "metadata", sub: "{'team': 'billing', 'public': True}", tone: "violet" },
        { id: "s", label: "Survives every stage untouched", sub: "1.6", tone: "good" },
        {
          id: "f",
          label: "So it is what you can filter on",
          sub: "4.7's structural defence",
          tone: "good"
        },
        {
          id: "n",
          label: "And what it skipped is unrecoverable",
          sub: "not re-derivable later",
          tone: "crit"
        }
      ],
      edges: [["l", "p"], ["l", "m"], ["m", "s"], ["s", "f"], ["f", "n"]],
      t: "diagram",
      id: "dg-5_2-01-1"
    },
    {
      t: "code",
      lang: "text",
      title: "A Document from the course corpus (recorded earlier)",
      code: `page_content : 'Cancelling a subscription. Open Account Settings and ch'
metadata     : {'id': 'bill-cancel-sub', 'team': 'billing', 'public': True}`,
      caption: "`page_content` is embedded and reaches the model; `metadata` is what you filter on. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "h2",
      n: "02",
      id: "fields",
      text: "The fields worth capturing",
      sub: "And what each one buys later"
    },
    {
      kind: "matrix",
      title: "The metadata is the half that decides what you can build",
      caption: "Each field is nearly free at load time and effectively impossible to reconstruct afterwards. The `visibility` row is the one that matters most — 7.5 measures what happens when it is missing, and it is a data-exposure bug rather than a quality one.",
      cols: ["cost at load", "what it enables later"],
      rows: ["source", "page", "owner", "visibility", "last_updated"],
      cells: [
        [{ text: "free", tone: "good" }, "a citation the user can follow"],
        [{ text: "free", tone: "good" }, "a citation that lands in the right place"],
        [{ text: "free", tone: "good" }, "per-tenant filtering"],
        [{ text: "free", tone: "good" }, { text: "ACCESS CONTROL — see 7.5", tone: "crit" }],
        [{ text: "free", tone: "good" }, { text: "staleness detection", tone: "warn" }]
      ],
      t: "diagram",
      id: "dg-5_2-02-0"
    },
    {
      t: "table",
      head: ["Field", "What", "What it buys"],
      rows: [
        ["`source`", "which file or URL", "citation, and the only route back to the original"],
        ["`page` / offset", "where in it", "a citation that points at a page, not a document"],
        ["`team` / owner", "who it belongs to", "routing, and access control"],
        ["`public` / visibility", "who may see it", "the filter that **is** access control (1.6, 5.5)"],
        ["`updated`", "when it last changed", "freshness and staleness (7.5)"],
        ["doc type", "policy, runbook, FAQ", "weighting, and explaining the answer"]
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "Unrecoverable after the fact",
      body: [
        {
          t: "p",
          text: "Every one of those is cheap while you still have the file handle and the directory structure, and effectively impossible to reconstruct from a block of text later. There is no way to look at a retrieved paragraph and determine which team owns it or whether it was public."
        },
        {
          t: "p",
          text: "So the cost of omitting them is not “add it later” — it is re-ingesting the corpus, re-embedding everything, and rebuilding the index. That is why this is worth over-capturing at load time even when you have no filter in mind yet."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "lossy",
      text: "Formats that lose their structure",
      sub: "Silently, and the text still looks fine"
    },
    {
      kind: "layers",
      title: "Five formats, and what each one loses before chunking even starts",
      caption: "Every row is a loss that **no chunk size, embedding model or reranker can repair**, because the information was gone before the text existed. The spreadsheet row is the sharpest: **a row means nothing without its header row**, so each extracted row is a tuple of values with no names attached. And PDF headers repeating on every page means **the most-repeated text in your corpus is boilerplate**, which is exactly what a term-frequency method will downweight and a dense model will quietly average in.",
      items: [
        {
          label: "PDF",
          sub: "column order; tables interleave; headers repeat on every page",
          tone: "crit"
        },
        { label: "HTML", sub: "navigation and footer text mixed in unless stripped" },
        { label: "Spreadsheets", sub: "a row means nothing without its header row", tone: "crit" },
        { label: "Slides", sub: "speaker notes and slide text concatenated, no separator" },
        { label: "Code", sub: "indentation carries meaning and is often normalised away", tone: "crit" }
      ],
      t: "diagram",
      id: "dg-5_2-03-2"
    },
    {
      t: "table",
      head: ["Format", "What is lost"],
      rows: [
        ["PDF", "column order; tables become interleaved text; headers repeat on every page"],
        ["HTML", "navigation and footer text mixed into the content unless stripped"],
        ["spreadsheets", "a row means nothing without its header row"],
        ["slides", "speaker notes and slide text concatenated with no separator"],
        ["code", "indentation carries meaning and is often normalised away"]
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "Read ten loaded documents before building anything",
      body: [
        {
          t: "p",
          text: "A loader that “works” — no exception, plausible-looking strings — may be producing text that is syntactically fine and semantically scrambled. A two-column PDF loaded naively interleaves the columns, so every sentence is half of one paragraph followed by half of another."
        },
        {
          t: "p",
          text: "That failure cannot be found by any downstream metric, because retrieval will happily return the scrambled chunk and the model will happily produce a confident answer from it. Reading ten loaded documents takes ten minutes and catches most ingestion bugs, and almost nobody does it."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "corpus",
      text: "The corpus this phase uses",
      sub: "Including three documents that exist to be excluded"
    },
    {
      kind: "flow",
      title: "A corpus built to be difficult, because an easy one teaches nothing",
      caption: "Three deliberate properties, each of which breaks a different stage. **Near-duplicate documents that differ only in the detail that decides the answer** defeat a ranker that is nearly right. **Queries phrased the way a user would phrase them rather than the way the document does** defeat lexical overlap. And **rare exact terms appearing in exactly one place** defeat dense similarity. 5.8 shows what that costs, and module 6 is six repairs to those three failures.",
      cols: 3,
      nodes: [
        { id: "n", label: "Near-duplicates", sub: "differing in the deciding detail", tone: "violet" },
        {
          id: "q",
          label: "User phrasing, not document phrasing",
          sub: "no shared vocabulary",
          tone: "violet"
        },
        { id: "r", label: "Rare exact terms, in one place only", sub: "mTLS, Retry-After", tone: "violet" },
        { id: "a", label: "Defeats a nearly-right ranker", sub: "MMR, 6.6", tone: "accent" },
        { id: "b", label: "Defeats lexical overlap", sub: "and dense helps here", tone: "accent" },
        { id: "c", label: "Defeats dense similarity", sub: "BM25, 6.3", tone: "accent" }
      ],
      edges: [["n", "a"], ["q", "b"], ["r", "c"]],
      t: "diagram",
      id: "dg-5_2-04-3"
    },
    {
      t: "code",
      lang: "text",
      title: "What modules 5 to 7 are measured on (recorded earlier)",
      code: `44 documents, 41 public, 3 restricted
length: mean 158, min 109, max 241 chars
by team: {'billing': 9, 'platform': 23, 'identity': 10, 'people': 1, 'product': 1}`,
      caption: "The restricted three are marked in metadata, which is the only place a filter can read. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "p",
      text: "The corpus was built with deliberate difficulty, because an easy one teaches nothing: near-duplicate documents that differ only in the detail that decides the answer, queries phrased the way a user would phrase them rather than the way the document does, and rare exact terms that appear in exactly one place. 5.8 shows what that difficulty does to a baseline."
    },
    {
      t: "code",
      lang: "python",
      title: "The stock loaders, for the formats this corpus stands in for",
      code: `from langchain_community.document_loaders import (
    DirectoryLoader,
    PyPDFLoader,
    WebBaseLoader,
)

PyPDFLoader("policy.pdf").load()  # one Document per page
WebBaseLoader("https://example.com/faq").load()
DirectoryLoader("docs/", glob="**/*.md").load()`,
      caption: "Each returns `Document` objects — the same two fields, whatever the source. `langchain-community` is no longer actively maintained. For a new project look for a package of its own for your source, or write the loader yourself: the next program needs ten lines."
    },
    {
      t: "code",
      lang: "python",
      title: "A loader of your own, which keeps what you need later (executed)",
      code: `import hashlib, pathlib, tempfile
from datetime import datetime, timezone
from langchain_core.document_loaders import BaseLoader
from langchain_core.documents import Document

class MarkdownLoader(BaseLoader):
    """One Document per section, with everything that cannot be added later."""

    def __init__(self, folder, visibility):
        self.folder, self.visibility = pathlib.Path(folder), visibility

    def lazy_load(self):  # load() and alazy_load() come from the base class
        for path in sorted(self.folder.rglob("*.md")):
            changed = (
                datetime.fromtimestamp(path.stat().st_mtime, timezone.utc)
                .date()
                .isoformat()
            )
            for part in path.read_text(encoding="utf8").split("\\n## ")[0:]:
                title, _, body = part.lstrip("# ").partition("\\n")
                if body.strip():
                    yield Document(
                        f"{title}. {' '.join(body.split())}",
                        id=hashlib.sha256(f"{path.name}{title}".encode()).hexdigest()[
                            :8
                        ],
                        metadata={
                            "source": path.relative_to(self.folder).as_posix(),
                            "section": title,
                            "updated": changed,
                            "visibility": self.visibility(path),
                        },
                    )

folder = pathlib.Path(tempfile.mkdtemp())
(folder / "hr").mkdir()
(folder / "billing.md").write_text(
    "# Billing\\n## Refunds\\nPaid within 10 days.\\n## Trials\\nEnd them before day 14.\\n",
    encoding="utf8",
)
(folder / "hr" / "salary.md").write_text(
    "# Salary\\nBands for this year.\\n", encoding="utf8"
)
docs = MarkdownLoader(
    folder, lambda p: "internal" if p.parent.name == "hr" else "public"
).load()
for d in docs:
    print(repr(d.page_content), {k: v for k, v in d.metadata.items() if k != "updated"})`,
      out: `'Refunds. Paid within 10 days.' {'source': 'billing.md', 'section': 'Refunds', 'visibility': 'public'}
'Trials. End them before day 14.' {'source': 'billing.md', 'section': 'Trials', 'visibility': 'public'}
'Salary. Bands for this year.' {'source': 'hr/salary.md', 'section': 'Salary', 'visibility': 'internal'}`,
      caption: "The folder says who may read the file. After this step nobody can find that out from the text."
    },
    {
      t: "p",
      text: "The loader is interchangeable and the **metadata** it produces is not. `PyPDFLoader` gives you a page number and nothing about sections; `WebBaseLoader` gives you a URL and whatever the page’s markup implied; a directory loader gives you a path whose shape you chose. So the fields in §02 are a decision taken at load time — and the one that is expensive to add later is the one no loader supplies: the stable identifier that survives a re-ingest (7.5)."
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Inspect what loading produced",
      difficulty: "foundation",
      minutes: 20,
      body: [
        {
          t: "p",
          text: "Write `report(docs)` that checks loaded documents before they are indexed: metadata, empty texts, duplicates, broken text from a PDF, and a header that is repeated on every page. Run it on the corpus and on a bad import."
        }
      ],
      requirements: [
        "At least five checks",
        "Names of the documents, not only a count",
        "A bad import that triggers the checks"
      ],
      hint: "`Counter` finds both the duplicates and the repeated header.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# check what loading produced, before anything is built on it
import re
from collections import Counter
from ragkit import DOCS

REQUIRED = ("id", "team", "public")

def report(docs, required=REQUIRED):
    size = sorted(len(d.page_content) for d in docs)
    problems = {
        "metadata missing": [
            d.id for d in docs if any(k not in d.metadata for k in required)
        ],
        "empty or very short": [d.id for d in docs if len(d.page_content.strip()) < 20],
        "same text twice": [
            t[:30] for t, n in Counter(d.page_content for d in docs).items() if n > 1
        ],
        "columns mixed or broken letters": [
            d.id
            for d in docs
            if re.search(r"\\w- \\w|\\ufffd|(?:\\b\\w\\b ){4}", d.page_content)
        ],
        "header on every page": [
            w for w, n in Counter(d.page_content[:25] for d in docs).items() if n > 2
        ],
    }
    print(
        f"{len(docs)} documents, characters min {size[0]}, median {size[len(size) // 2]}, max {size[-1]}"
    )
    for k, v in problems.items():
        print("  ", "OK   " if not v else "CHECK", k, v[:3] or "")

report(DOCS)
print("restricted:", [d.id for d in DOCS if not d.metadata["public"]])
bad = [
    Document("ACME Corp confidential 2026 page one", id="1", metadata={"id": 1}),
    Document(
        "ACME Corp confidential 2026 re- fund in- formation",
        id="2",
        metadata={"id": 2, "team": "x", "public": True},
    ),
    Document(
        "ACME Corp confidential 2026 page three",
        id="3",
        metadata={"id": 3, "team": "x", "public": True},
    ),
    Document("", id="4", metadata={"id": 4, "team": "x", "public": True}),
]
report(bad)`,
        out: `28 documents, characters min 45, median 96, max 164
   OK    metadata missing 
   OK    empty or very short 
   OK    same text twice 
   OK    columns mixed or broken letters 
   OK    header on every page 
restricted: ['int-salary', 'int-incident', 'int-roadmap']
4 documents, characters min 0, median 38, max 50
   CHECK metadata missing ['1']
   CHECK empty or very short ['4']
   OK    same text twice 
   CHECK columns mixed or broken letters ['2']
   CHECK header on every page ['ACME Corp confidential 20']`,
        notes: [
          { t: "p", text: "Every check answers a question that nobody can answer after indexing." },
          {
            t: "p",
            text: "The pattern for mixed columns is crude. It tells you which ten documents to read first."
          },
          {
            t: "p",
            text: "A missing `public` field must stop the import. A default of “public” would be a leak."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the answers that were subtly wrong",
      body: [
        {
          t: "p",
          text: "A RAG system over product PDFs gives answers that are usually right and occasionally nonsensical in a specific way — they combine two unrelated facts into one sentence. Retrieval metrics look fine; the chunks returned are the right ones."
        },
        {
          t: "p",
          text: "The PDFs are two-column, and the loader read them line by line across both columns. Every chunk is an interleaving of two different paragraphs, so a chunk genuinely about shipping also contains half a sentence about warranties — and the model, doing its job, combines them."
        },
        {
          t: "p",
          text: "Nothing downstream could have caught this. The chunk was retrieved because it really is about shipping, and the answer is grounded in text that really is in the chunk. The only detection is a human reading loaded output, which is why that is worth building into the ingestion process as a step rather than leaving it as something a careful person might do."
        }
      ]
    }
  ],
  takeaways: [
    "**A loader produces `page_content` and `metadata`** — the first is embedded, the second is filtered on.",
    "**Capture source, page, owner, visibility, updated date and doc type at load time.**",
    "**None of them can be reconstructed from the text afterwards**, so omitting one means re-ingesting the corpus.",
    "**Which is why over-capturing is correct** even before you know what you will filter on.",
    "**PDFs lose column order; spreadsheets lose header context; HTML mixes in navigation; slides merge notes with content.**",
    "**A structure failure is syntactically invisible** — the text looks fine and is semantically scrambled.",
    "**No downstream metric catches it**, because retrieval returns the right chunk and the model answers from it confidently.",
    "**Read ten loaded documents before building anything on top of them** — ten minutes, and it catches most ingestion bugs.",
    "**The course corpus is 44 documents, 41 public**, built with deliberate near-duplicates, vocabulary mismatch and rare exact terms.",
    "**An easy corpus teaches nothing**, which is why this one was made hard on purpose."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Why must metadata be captured at load time rather than added later?",
        options: [
          "Vector stores reject documents without metadata",
          "It cannot be rebuilt from text; adding means re-ingesting",
          "Metadata added afterwards is never indexed",
          "LangChain freezes Document objects after creation"
        ],
        answer: 1,
        why: "You cannot look at a paragraph of retrieved text and determine which team owns it, whether it was public, or when it last changed — that information lives in the file path, the source system and the directory structure, all of which are gone by then. So a missing field is not a column to add; it is a full re-ingestion. That asymmetry is why over-capturing at load time is correct even before you have a filter in mind."
      },
      {
        stem: "A two-column PDF is loaded naively. Why is the resulting failure invisible downstream?",
        options: [
          "The loader's warning is usually suppressed",
          "The right chunk is found and answered from confidently",
          "Embedding models normalise column order themselves",
          "The failure only shows on questions about tables"
        ],
        answer: 1,
        why: "The chunk genuinely is about the topic queried, so retrieval scores it correctly and every retrieval metric looks healthy. The scrambling is inside the chunk: interleaved columns mean each sentence is half of one paragraph followed by half of another, and a model doing its job combines them into a plausible sentence. Nothing raises and nothing scores it badly — only a human reading loaded output finds it."
      },
      {
        stem: "Which metadata field is doing access control?",
        options: [
          "`source`, as it names the origin system",
          "A visibility flag, filtered before fetching",
          "`team`, as it scopes to the department",
          "None; access control belongs in the prompt"
        ],
        answer: 1,
        why: "A filter on visibility removes the document from the candidate set before retrieval returns, so it never enters the context window. The alternative — instructing the model to ignore non-public documents — puts the restricted text into the prompt and asks nicely, which is a request rather than a guarantee and is defeatable by an injection in a neighbouring document. 5.5 demonstrates the leak."
      },
      {
        stem: "What is the highest-return activity when building a new RAG ingestion pipeline?",
        options: [
          "Tuning the chunk size against a benchmark",
          "Reading ten loaded documents before building",
          "Choosing the right embedding model first",
          "Measuring Recall@k on a labelled query set"
        ],
        answer: 1,
        why: "Every other activity assumes the loaded text is a faithful representation of the source, and that assumption is what fails silently. Ten minutes of reading catches interleaved PDF columns, navigation text mixed into HTML, spreadsheet rows divorced from their headers — none of which any later measurement can detect, because retrieval and generation both behave correctly on scrambled input."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Loading",
    questions: [
      {
        level: "core",
        q: "What do you pay attention to when ingesting documents?",
        strong: "A strong answer leads with metadata and format fidelity.",
        answer: [
          {
            t: "p",
            text: "Two things, and neither is the chunking. First, metadata: source, page or offset, owning team, visibility, last-updated date, document type. Each is nearly free while I still have the file handle and the directory structure, and none of it can be reconstructed from a block of text later."
          },
          {
            t: "p",
            text: "That asymmetry is the point. Omitting a field is not something you fix by adding a column — it means re-ingesting and re-embedding the whole corpus. So I over-capture, even before I know what I will want to filter on, because the loader always gets written before anyone has thought about filters."
          },
          {
            t: "p",
            text: "Second, whether the loader actually preserved the structure. Several common formats lose it silently: a two-column PDF gets read across both columns so every chunk interleaves two paragraphs, HTML drags navigation and footer text into the content, a spreadsheet row means nothing without its header."
          },
          {
            t: "p",
            text: "And that failure is invisible to every downstream measurement, because retrieval returns the right chunk and the model answers confidently from text that really is in it. So I read ten loaded documents before building anything. Ten minutes, and it catches most ingestion bugs."
          }
        ]
      },
      {
        level: "advanced",
        q: "A RAG system gives answers that occasionally combine two unrelated facts. Diagnose it.",
        strong: "A strong answer reaches the loader, not the model.",
        answer: [
          {
            t: "p",
            text: "I would look at the loaded text before anything else, because that symptom is characteristic of interleaved content rather than of a model or retrieval problem."
          },
          {
            t: "p",
            text: "The usual cause is a multi-column PDF read line by line across both columns. Every chunk then contains half a sentence from one paragraph followed by half a sentence from another, and the model — behaving correctly — synthesises them into one plausible statement."
          },
          {
            t: "p",
            text: "What makes it hard to find from the outside is that nothing is wrong by any available measure. Retrieval returns the chunk because it genuinely is about the queried topic, so Recall and MRR look fine. The answer is grounded in text that is genuinely present, so a faithfulness check passes. The model is not hallucinating; it is reading scrambled input accurately."
          },
          {
            t: "p",
            text: "So the diagnosis is to print ten chunks and read them, which takes minutes. And the fix after that is a layout-aware loader for those documents, plus making 'read some loaded output' an explicit step in the ingestion process rather than something a careful person might happen to do."
          }
        ]
      },
      {
        level: "core",
        q: "What metadata would you capture during ingestion, and why those?",
        strong: "A strong answer justifies each field by what it enables downstream.",
        answer: [
          {
            t: "p",
            text: "Source, page or character offset, owning team, a visibility flag, last-updated date, and document type. And I would capture them even with no immediate use for them."
          },
          {
            t: "p",
            text: "Each one earns its place by something it enables later. Source and offset are the only route back to the original, which is what a citation needs to be checkable rather than decorative. Visibility is the field a retrieval filter reads, which means it is doing access control — and it is the only place access control can live, because the embedding knows nothing about permissions."
          },
          {
            t: "p",
            text: "Owning team gives you routing and scoping. Last-updated gives you staleness detection, which matters because a RAG system will confidently answer from a document that was superseded a year ago and nothing in the answer indicates its age."
          },
          {
            t: "p",
            text: "The reason I over-capture rather than add fields as needed is the asymmetry in cost. While the loader runs I have the file handle and the directory structure, so each field is nearly free. Afterwards none of it can be reconstructed from a block of text, so adding one means re-ingesting and re-embedding the corpus. The loader also always gets written before anyone has thought about filters, which is exactly when the information is available and nobody knows they need it."
          }
        ]
      }
    ]
  }
});
