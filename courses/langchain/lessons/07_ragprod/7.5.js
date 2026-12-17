EC.receiveLesson({
  id: "7.5",
  lede: "Delete a document from the source system and the index does not notice: `ntotal` is unchanged, the deleted document is still the top result, and it will be retrieved, placed in the context and cited — pointing at something that no longer exists. Then the fix has its own trap, and it is the source of most *“the citations are off by one”* bugs: `remove_ids` **renumbers** the remaining vectors, so any list you were using to map positions to document ids is now wrong for everything after the deletion. And even when incremental updates work, they drift: BM25's `df`, `avgdl` and `N` are corpus-wide, so adding documents incrementally leaves every IDF computed from stale counts.",
  objectives: [
    "Show that a source delete leaves the index unchanged",
    "Explain why a vector delete renumbers positions, and what breaks",
    "Compute the staleness window a periodic rebuild gives you",
    "Name what incremental updates drift on and why it is silent",
    "Use metadata to make staleness visible rather than invisible"
  ],
  prerequisites: ["5.5", "5.2"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "ghost",
      text: "The document that was deleted",
      sub: "And is still the top result"
    },
    {
      kind: "steps",
      title: "Delete a document and the index does not notice",
      caption: "`ntotal` is unchanged, the deleted document is still the top result, and it will be retrieved, placed in the context and **cited** — pointing at something that no longer exists. Which is the same mechanism as the permission bug: the index is a stale copy.",
      items: [
        {
          label: "delete it from the source system",
          desc: "the row is gone; the vector is not",
          tone: "accent",
          code: "source"
        },
        {
          label: "ntotal is unchanged",
          desc: "nothing in the store reports a discrepancy",
          tone: "warn",
          code: "silent"
        },
        {
          label: "it is still the top result",
          desc: "and still the most similar vector, because similarity knows nothing about existence",
          tone: "crit",
          code: "retrieved"
        },
        {
          label: "and the answer CITES it",
          desc: "a verifiable-looking citation pointing at a deleted document",
          tone: "crit",
          code: "the damage"
        }
      ],
      t: "diagram",
      id: "dg-7_5-01-0"
    },
    {
      t: "code",
      lang: "text",
      title: "A delete the index never heard about (recorded earlier)",
      code: `built an index over 10 documents, ntotal=10
query top 3: ['api-limits', 'bill-overage', 'bill-cancel-sub']

deleted from source : api-limits
  index ntotal      : 10  (unchanged)
  query top 3       : ['api-limits', 'bill-overage', 'bill-cancel-sub']`,
      caption: "The deleted document is still first. Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
    },
    {
      t: "code",
      lang: "python",
      title: "The same with a vector store (executed)",
      code: `from langchain_core.documents import Document
from ragkit import PUBLIC, Meaning, Store, ids, make_store

store, q = make_store(), "how many calls can I make"
source = {d.id: d for d in PUBLIC}
del source["api-limits"]  # deleted in the source system
print(
    "first result:",
    ids(store.similarity_search(q, k=1)),
    "| still in the source:",
    "api-limits" in source,
)
store.delete(["api-limits"])
print("after a delete by id:", ids(store.similarity_search(q, k=1)))`,
      out: `first result: ['api-limits'] | still in the source: False
after a delete by id: ['bill-overage']`,
      caption: "A store with ids can delete cleanly. Somebody must still tell it."
    },
    {
      t: "p",
      text: "Nothing malfunctioned. The index holds vectors, and removing a row from a database does not touch them. The document will be retrieved, placed in the context, and cited — and 7.4's free check will pass, because the id *was* retrieved. Only a check against the source system would catch it."
    },
    {
      t: "h2",
      n: "02",
      id: "renumber",
      text: "The delete that breaks your ids",
      sub: "Where the off-by-one bugs come from"
    },
    {
      kind: "matrix",
      title: "Three indexes, three different things a delete does",
      caption: "**`IndexFlatIP`'s `remove_ids` shifts the array, so ids after the deleted one renumber** — and if your document metadata is aligned positionally, every document after the deletion now points at the wrong text. **That the course's own exercises use positional alignment is the point**: it is correct for a fixed corpus and becomes a defect the moment the corpus can change, which is a reasonable summary of this whole lesson.",
      cols: ["What a delete does", "Consequence"],
      rows: ["IndexFlatIP", "IVF", "HNSW"],
      cells: [
        ["remove_ids shifts the array", { text: "ids after it renumber", tone: "crit" }],
        ["removes from one inverted list", { text: "cheap, and the list stays", tone: "good" }],
        [{ text: "no true delete in faiss", tone: "warn" }, "tombstone and filter at query time"]
      ],
      t: "diagram",
      id: "dg-7_5-02-1"
    },
    {
      t: "table",
      head: ["index", "delete", "consequence"],
      rows: [
        ["`IndexFlatIP`", "`remove_ids`, shifts the array", "**ids after it renumber**"],
        ["IVF", "removes from one inverted list", "cheap, the list stays"],
        ["HNSW", "no true delete in faiss", "tombstone and filter at query time"]
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "Positional alignment is a bug waiting for a delete",
      body: [
        {
          t: "p",
          text: "After `remove_ids` on position *i*, faiss shifts everything down: position *j > i* now holds what used to be at *j+1*. Any parallel list mapping positions to document ids — the `IDS[i]` pattern used throughout modules 5 and 6 — is now wrong for every position after the deletion."
        },
        {
          t: "p",
          text: "The symptom is citations that point at the wrong document, consistently and only after a delete. The fix is to never rely on positional alignment: wrap the index in `IndexIDMap` so each vector carries an explicit id, and deletes cannot shift the mapping."
        }
      ]
    },
    {
      t: "p",
      text: "That the course's own exercises use positional alignment is the point — it is correct for a fixed corpus and becomes a defect the moment the corpus can change. Which is a reasonable summary of this whole lesson."
    },
    {
      t: "h2",
      n: "03",
      id: "window",
      text: "The staleness window",
      sub: "Compute the worst case, not the mean"
    },
    {
      kind: "trace",
      title: "A nightly rebuild means an edit's staleness depends on the hour it was made",
      caption: "With one rebuild at 02:00, **an edit at 02:05 is served stale for 23 hours 55 minutes and an edit at 23:45 for 2 hours 15 minutes.** Same policy, same system, **a 10× difference in exposure decided by when somebody happened to click save.** Which is the argument for stating a staleness *window* rather than a rebuild *frequency*: the frequency sounds like a guarantee and the window is the number a user experiences.",
      left: "edit time",
      codeW: 150,
      vars: ["served stale until", "window"],
      steps: [
        { code: "02:05", state: ["next 02:00", "23 h 55 m"], tone: "crit" },
        { code: "09:00", state: ["next 02:00", "17 h 00 m"], tone: "warn" },
        { code: "14:30", state: ["next 02:00", "11 h 30 m"], tone: "warn" },
        {
          code: "23:45",
          state: ["next 02:00", "2 h 15 m"],
          changed: [1],
          tone: "good",
          note: "10x less, by luck"
        }
      ],
      t: "diagram",
      id: "dg-7_5-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "A nightly rebuild at 02:00 (executed)",
      code: `from datetime import datetime, timedelta

for hour, minute in ((2, 5), (9, 0), (14, 30), (23, 45)):
    edit = datetime(2026, 3, 11, hour, minute)
    rebuild = edit.replace(hour=2, minute=0) + timedelta(days=edit.hour >= 2)
    wait = rebuild - edit
    print(
        f"{edit:%H:%M}   old answer for {wait.seconds // 3600:2} h {wait.seconds % 3600 // 60:02} m"
    )`,
      out: `02:05   old answer for 23 h 55 m
09:00   old answer for 17 h 00 m
14:30   old answer for 11 h 30 m
23:45   old answer for  2 h 15 m`,
      caption: "Mean about 12 hours; worst case nearly 24."
    },
    {
      t: "callout",
      kind: "insight",
      title: "The worst case is what a customer hits",
      body: [
        {
          t: "p",
          text: "The mean window is comfortable and irrelevant. The case that matters is the one where you correct a document **because** a customer hit the error, tell them it is fixed, and the system keeps serving the old answer for most of a day."
        },
        {
          t: "p",
          text: "Which is why freshness is usually a two-track design: incremental upsert on the write path for correctness, plus a periodic full rebuild to repair the drift incremental updates accumulate. The rebuild is not the freshness mechanism; it is the repair mechanism."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "drift",
      text: "What incremental updates drift on",
      sub: "Silently, in all three cases"
    },
    {
      kind: "layers",
      title: "All three drift gradually, with no error and slightly worse recall",
      caption: "Each index degrades under incremental updates for its own reason. **BM25's `df`, `avgdl` and `N` are corpus-wide, so every IDF is computed from stale counts** — and 6.3 showed IDF is where BM25's behaviour lives. **IVF assigns new documents to the nearest *old* centroid.** HNSW's graph is built by insertion order, so churn leaves worse connectivity than a rebuild. **The same silent-failure shape as 5.4's un-normalised vectors and 5.2's scrambled PDF columns** — which is the argument for a periodic rebuild even when incremental updates work exactly as designed.",
      items: [
        { label: "BM25", sub: "df, avgdl and N are corpus-wide, so every IDF is stale", tone: "crit" },
        { label: "IVF", sub: "new documents go to the nearest OLD centroid", tone: "crit" },
        { label: "HNSW", sub: "the graph is built by insertion order; churn worsens connectivity" }
      ],
      t: "diagram",
      id: "dg-7_5-04-3"
    },
    {
      t: "dl",
      items: [
        [
          "BM25",
          "`df`, `avgdl` and `N` are corpus-wide. Add a thousand documents incrementally and every IDF is computed from stale counts — and 6.3 showed IDF is where BM25's behaviour lives."
        ],
        [
          "IVF",
          "The cluster centroids were fit on the original data, so new documents are assigned to the nearest **old** centroid. As the corpus shifts, the partitioning gets worse."
        ],
        [
          "HNSW",
          "The graph is built by insertion order, so heavy churn leaves it with worse connectivity than a rebuild would produce."
        ]
      ]
    },
    {
      t: "p",
      text: "All three degrade gradually with no error and slightly worse recall — the same silent-failure shape as 5.4's un-normalised vectors and 5.2's scrambled PDF columns. That is the argument for the periodic rebuild even when incremental updates are working exactly as designed."
    },
    {
      t: "h2",
      n: "05",
      id: "visible",
      text: "The cheapest freshness signal",
      sub: "5.2 collecting again"
    },
    {
      kind: "flow",
      title: "The cheapest freshness signal is a date in the citation",
      caption: "`[data-retention, updated 2024-03-11]` — **the document's own timestamp, carried into the answer.** It costs one metadata field and one formatting change, and it does something no monitoring can: **it makes staleness visible to the person who can judge whether it matters.** A user reading a policy answer dated eight months ago knows to check; the same user reading an undated answer does not know there was anything to check.",
      cols: 3,
      nodes: [
        { id: "m", label: "An updated_at in the metadata", sub: "5.2's loader decision", tone: "accent" },
        { id: "c", label: "Carried into the citation", sub: "[id, updated 2024-03-11]", tone: "violet" },
        { id: "v", label: "Staleness becomes visible", sub: "in the answer itself", tone: "good" },
        {
          id: "j",
          label: "To the person who can judge it",
          sub: "which monitoring cannot do",
          tone: "good"
        },
        {
          id: "n",
          label: "Undated, there is nothing to check",
          sub: "and no way to know that",
          tone: "crit"
        }
      ],
      edges: [["m", "c"], ["c", "v"], ["v", "j"], ["j", "n"]],
      t: "diagram",
      id: "dg-7_5-05-4"
    },
    {
      t: "code",
      lang: "text",
      title: "Make the age visible",
      code: "'Retention defaults to 90 days. [data-retention, updated 2024-03-11]'",
      caption: "A metadata field and a template change."
    },
    {
      t: "callout",
      kind: "mental",
      title: "It does not fix freshness; it stops it being silent",
      body: [
        {
          t: "p",
          text: "5.2 insisted on capturing an `updated` date at load time on the grounds that it could not be reconstructed later. This is what it buys: the answer can state the age of its sources, so a user can see that a confident answer rests on a two-year-old document."
        },
        {
          t: "p",
          text: "The same field enables the mechanical version — flagging or suppressing documents older than a threshold for topics that change — and it enables 7.7's cache invalidation. One metadata field, three uses, and all of them unavailable if the loader did not capture it."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "And the API that exists for precisely this (executed)",
      code: `from langchain_classic.indexes import SQLRecordManager
from langchain_core.indexing import index
import os, tempfile

records = SQLRecordManager(
    "policies", db_url=f"sqlite:///{tempfile.mkdtemp()}/records.db"
)
records.create_schema()
store = make_store([])

def page(name, *parts):
    return [Document(p, metadata={"source": name}) for p in parts]

def sync(docs, cleanup="incremental"):
    return {
        k[4:]: v
        for k, v in index(
            docs,
            records,
            store,
            cleanup=cleanup,
            source_id_key="source",
            key_encoder="sha256",
        ).items()
        if v
    }

print(
    "first   :",
    sync(
        page("refund", "Paid in 10 days.", "Annual plans: 30 days.")
        + page("trial", "End it before day 14.")
    ),
)
print(
    "again   :",
    sync(
        page("refund", "Paid in 10 days.", "Annual plans: 30 days.")
        + page("trial", "End it before day 14.")
    ),
)
print("changed :", sync(page("refund", "Paid in 5 days.", "Annual plans: 30 days.")))
print(
    "one file is gone, incremental:",
    sync(page("refund", "Paid in 5 days.", "Annual plans: 30 days.")),
    "| trial still there:",
    len(store.store) == 3,
)
print(
    "one file is gone, full       :",
    sync(page("refund", "Paid in 5 days.", "Annual plans: 30 days."), "full"),
    "| texts:",
    len(store.store),
)`,
      out: `first   : {'added': 3}
again   : {'skipped': 3}
changed : {'added': 1, 'skipped': 1}
one file is gone, incremental: {'skipped': 2, 'deleted': 1} | trial still there: True
one file is gone, full       : {'skipped': 2, 'deleted': 1} | texts: 2`,
      caption: "The counts are the freshness signal §05 asks for. **`incremental` never notices a deleted file**, because it only sees the files you pass in. Use `full` with the complete list, or delete by source."
    },
    {
      t: "p",
      text: "`source_id_key` is the whole mechanism: the record manager hashes each chunk and remembers which **document** it came from, so a re-ingest can delete the chunks of a changed source without touching anything else — which is §02’s renumbering problem solved by never addressing a chunk by position. The modes are worth knowing apart: `cleanup=\"incremental\"` deletes a changed document’s old chunks as it goes, `\"full\"` also deletes documents absent from this batch, and `None` leaves 7.5’s ghost exactly where it was."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Delete a document and watch what breaks",
      difficulty: "core",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "Keep an index in step with its source: events with versions that may arrive in the wrong order, and a nightly reconciliation that finds lost events. Show a late update after a delete."
        }
      ],
      requirements: [
        "Old events are ignored",
        "A deleted document does not come back",
        "The reconciliation repairs, and a second run finds nothing",
        "The age is visible in the answer"
      ],
      hint: "Remember the version of a deleted document too.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# keep an index in step with its source, and prove it: events at once, a
# reconciliation every night
from datetime import date

class Synced:
    def __init__(self):
        self.store, self.at = make_store([]), {}

    def upsert(self, doc, version):
        if self.at.get(doc.id, -1) >= version:
            return "old event, ignored"  # events can arrive in the wrong order
        self.store.delete([doc.id])
        self.store.add_documents([doc])
        self.at[doc.id] = version
        return "stored"

    def delete(self, i, version):
        if self.at.get(i, -1) >= version:
            return "old event, ignored"
        self.store.delete([i])
        self.at[i] = version
        return "deleted"  # the version stays, so a late update cannot bring it back

    def reconcile(self, source):
        have, fixed = {d["id"]: d["text"] for d in self.store.store.values()}, []
        for i in have.keys() - source.keys():
            self.store.delete([i])
            fixed.append(("deleted", i))
        for i, d in source.items():
            if have.get(i) != d.page_content:
                self.store.delete([i])
                self.store.add_documents([d])
                fixed.append(("repaired", i))
        return fixed

s = Synced()
doc = lambda i, t: Document(t, id=i, metadata={"id": i})
print(
    s.upsert(doc("refund", "Refund in 10 days"), 1),
    "|",
    s.upsert(doc("refund", "Refund in 5 days"), 3),
    "|",
    s.upsert(doc("refund", "Refund in 7 days"), 2),
)
print(
    s.upsert(doc("trial", "Trial of 14 days"), 1),
    "|",
    s.delete("trial", 5),
    "|",
    s.upsert(doc("trial", "Trial of 30 days"), 4),
)
source = {
    "refund": doc("refund", "Refund in 5 days"),
    "tax": doc("tax", "VAT is added"),
}  # the event for “tax” was lost
print("first reconciliation:", s.reconcile(source), "| second:", s.reconcile(source))

def with_age(answer, updated, today):
    days = (today - updated).days
    return f"{answer} [updated {updated}]" + (
        " Please check, this text is old." if days > 365 else ""
    )

print(with_age("Refund in 5 days.", date(2024, 3, 11), date(2026, 1, 1)))`,
        out: `stored | stored | old event, ignored
stored | deleted | old event, ignored
first reconciliation: [('repaired', 'tax')] | second: []
Refund in 5 days. [updated 2024-03-11] Please check, this text is old.`,
        notes: [
          {
            t: "p",
            text: "Events give freshness within seconds. The reconciliation finds what the events lost. You need both."
          },
          {
            t: "p",
            text: "Versions make the order of the events irrelevant. A deleted document stays deleted, even if an old update arrives late."
          },
          { t: "p", text: "The number of repairs in the night belongs on a dashboard. It should be zero." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the answer that cited a deleted document",
      body: [
        {
          t: "p",
          text: "A customer is told a policy page was wrong and has been removed. They ask again the next day and the assistant quotes the removed page, with a citation to it."
        },
        {
          t: "p",
          text: "The page was deleted from the CMS and the vector index was never updated, so it remains the best match for that question. Every check in the pipeline passes: retrieval returned a relevant document, the answer is grounded in text that genuinely was in the context, and the cited id genuinely was retrieved. 7.4's free check cannot see this, because the id's existence is checked against the **retrieved set**, not against the source."
        },
        {
          t: "p",
          text: "Two changes close it. Make deletion a write-path operation on both stores, so the index delete is in the same unit of work as the source delete rather than deferred to a nightly job. And resolve citations against the source system at render time, so an answer citing a document that no longer exists fails visibly instead of quoting it. The second is the one that holds when the first is missed, which it eventually will be."
        }
      ]
    }
  ],
  takeaways: [
    "**A source delete leaves the index unchanged** — the deleted document is still the top result.",
    "**And 7.4's citation check passes**, because the id genuinely was in the retrieved set.",
    "**`remove_ids` renumbers the remaining vectors**, breaking any position-to-id list.",
    "**That is the source of ‘citations are off by one’ bugs**, appearing only after a delete.",
    "**Use `IndexIDMap`** so each vector carries an explicit id a delete cannot shift.",
    "**Positional alignment is correct for a fixed corpus** and a defect the moment it can change.",
    "**A nightly rebuild's worst-case staleness is nearly 24 hours**, and the worst case is what a customer hits.",
    "**Freshness is two-track**: incremental upsert for correctness, periodic rebuild to repair drift.",
    "**BM25 drifts because `df`, `avgdl` and `N` are corpus-wide** — every IDF goes stale.",
    "**IVF assigns new documents to old centroids; HNSW's graph degrades with churn.**",
    "**All three degrade with no error and slightly worse recall** — the same silent shape as 5.4 and 5.2.",
    "**An `updated` field makes staleness visible**, and also enables age filtering and cache invalidation.",
    "**Resolve citations against the source at render time**, so a deleted document fails visibly."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A document is deleted from the source system but not the index. Why does the citation check from 7.4 not catch it?",
        options: [
          "The check only runs on sampled traffic",
          "It checks retrieval, not whether the source exists",
          "Deleted documents lose their id entirely",
          "The check runs before retrieval happens"
        ],
        answer: 1,
        why: "The free check compares cited ids against the context the model was given, catching fabrication. A deleted-but-indexed document is genuinely retrieved and genuinely in the context, so every check passes while the answer quotes something that no longer exists. Catching it requires resolving citations against the source system at render time, which is a different check."
      },
      {
        stem: "After calling remove_ids on a flat faiss index, citations start pointing at the wrong documents. Why?",
        options: [
          "The deletion corrupted the stored embeddings",
          "faiss shifts later vectors, breaking the id list",
          "remove_ids invalidates the whole index",
          "The query vector needs re-normalising"
        ],
        answer: 1,
        why: "A flat index stores vectors in an array and deletion compacts it, so position j now holds what used to be at j+1. Any code mapping index positions to document ids through a parallel list — a common and perfectly correct pattern on a fixed corpus — silently misaligns. Wrapping in IndexIDMap attaches explicit ids so a delete cannot shift the mapping."
      },
      {
        stem: "Why does a nightly rebuild's mean staleness window matter less than its worst case?",
        options: [
          "The mean is harder to compute reliably",
          "A known error can be served for most of a day",
          "Edits cluster at the start of the window",
          "The SLA specifies only the worst case"
        ],
        answer: 1,
        why: "Document corrections are not uniformly distributed in cause — they often happen because someone reported the error. The user most likely to re-ask is the one who reported it, and with a 02:00 rebuild an edit at 02:05 is served stale for 23 hours 55 minutes. That is why incremental upsert exists on the write path, with the rebuild repairing drift rather than providing freshness."
      },
      {
        stem: "What does BM25 drift on under incremental document additions?",
        options: [
          "The tokeniser's vocabulary",
          "Corpus-wide df, avgdl and N",
          "The k1 and b parameters",
          "Nothing; it is computed per query"
        ],
        answer: 1,
        why: "Document frequency, average document length and corpus size are global statistics, so adding documents without recomputing them leaves every term's IDF wrong. 6.3 showed IDF is where BM25's behaviour lives — it is the term that decides whether a rare word dominates — so stale statistics degrade ranking gradually with no error raised anywhere."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Index freshness",
    questions: [
      {
        level: "core",
        q: "How would you keep a retrieval index fresh?",
        strong: "A strong answer is two-track and knows what each track is for.",
        answer: [
          {
            t: "p",
            text: "Two tracks. Incremental upsert on the write path for correctness, and a periodic full rebuild to repair the drift that incremental updates accumulate."
          },
          {
            t: "p",
            text: "The incremental path has to be in the same unit of work as the source change, not deferred, because otherwise the staleness window is the whole rebuild interval. With a nightly rebuild at 2 a.m., a document edited at 2:05 is served stale for nearly 24 hours — and the worst case is what matters, since corrections often happen because a customer reported the error and that customer is the one most likely to ask again."
          },
          {
            t: "p",
            text: "The rebuild is not the freshness mechanism, it is the repair mechanism. Incremental updates drift on global statistics: BM25's document frequencies, average length and corpus size are corpus-wide, so adding a thousand documents leaves every IDF computed from stale counts. IVF assigns new documents to centroids fit on the original data. HNSW's graph degrades under churn."
          },
          {
            t: "p",
            text: "All of those fail silently — no error, slightly worse recall — which is why I would schedule the rebuild even when the incremental path is working correctly."
          }
        ]
      },
      {
        level: "advanced",
        q: "What goes wrong with deletes specifically?",
        strong: "A strong answer has both the missed delete and the renumbering.",
        answer: [
          { t: "p", text: "Two different problems, and the second is the one that surprises people." },
          {
            t: "p",
            text: "The first is the missed delete. Removing a row from the source does not touch the vectors, so the document stays in the index and remains the best match for its question. I measured that: ntotal unchanged, deleted document still rank 1. And every downstream check passes — retrieval returned a relevant document, the answer is grounded in text that was genuinely in the context, and the citation check confirms the id was retrieved. The only way to catch it is to resolve citations against the source system at render time, so an answer citing something that no longer exists fails visibly."
          },
          {
            t: "p",
            text: "The second is that a real delete shifts positions. In a flat faiss index, remove_ids compacts the array, so everything after the deleted vector renumbers. Any parallel list mapping positions to document ids is now wrong for all of them."
          },
          {
            t: "p",
            text: "That is where 'the citations are off by one' bugs come from, and it is nasty because positional alignment is perfectly correct code right up until the first delete. The fix is IndexIDMap, so each vector carries an explicit id and deletion cannot shift the mapping. I would treat positional alignment as a smell in any index that is not provably immutable."
          }
        ]
      },
      {
        level: "core",
        q: "What would you monitor on a retrieval index?",
        strong: "A strong answer monitors drift and divergence, not just errors.",
        answer: [
          {
            t: "p",
            text: "Divergence from the source, and the global statistics that drift — because the failures here do not raise errors, they just make recall slightly worse."
          },
          {
            t: "p",
            text: "The first check is a reconciliation: document count in the index against document count in the source, and ideally a checksum over ids. A document deleted from the source but left in the index stays retrievable and gets cited, and every downstream check passes because the id genuinely was retrieved. Only a comparison against the source catches it."
          },
          {
            t: "p",
            text: "The second is the drift. BM25's document frequencies, average length and corpus size are corpus-wide, so incremental additions leave every IDF computed from stale counts — and IDF is where BM25's behaviour lives. IVF centroids were fit on the original data, so new documents get assigned to old clusters. I would track how much the corpus has changed since the last full rebuild, and rebuild on that rather than purely on a schedule."
          },
          {
            t: "p",
            text: "The third is retrieval quality itself, measured continuously against a small labelled set, per query class. That is the only monitor that catches all of the above plus everything I have not thought of, because every one of these failures shows up as slightly worse recall and nothing else."
          },
          {
            t: "p",
            text: "And I would alert on the staleness window rather than the mean — the worst case is what a customer hits after being told a document was corrected."
          }
        ]
      }
    ]
  }
});
