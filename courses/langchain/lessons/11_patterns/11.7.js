EC.receiveLesson({
  id: "11.7",
  lede: "Module 5's baseline retrieves once and generates. Agentic RAG makes retrieval a **decision** with four outcomes, and run against the real corpus the three paths are all visible. *“how long do you keep my information”* graded **0.443 → good** and went straight to generate, so the machinery cost nothing on a query the baseline already handled. *“I want out”* graded **0.139 → weak**, rewrote, and retrieved again at **0.709** — 7.2's measured case. And the nonsense query graded 0.128, rewrote to itself, and **gave up**. The grader is the whole pattern and also its ceiling: corrective RAG corrects what the grader can see.",
  objectives: [
    "Turn retrieval into a decision with several outcomes",
    "Build a grader from a measured threshold",
    "Trace the good, the rewrite and the give-up paths",
    "Say which grader to use and what each inherits",
    "Gate the expensive grading so it does not run on every query"
  ],
  prerequisites: ["7.1", "7.2", "11.2"],
  blocks: [
    { t: "h2", n: "01", id: "decision", text: "Retrieval as a decision", sub: "Four outcomes" },
    {
      kind: "tree",
      title: "Retrieval as a decision with four outcomes",
      caption: "Module 5's baseline retrieves once and generates. Run against the real corpus, **all three interesting paths are visible** — which is what makes this pattern worth its extra calls, and also what makes it hard to evaluate.",
      root: {
        label: "the question arrives",
        sub: "retrieve at all?",
        tone: "accent",
        children: [
          { label: "answer directly", sub: "no retrieval needed", tone: "good", edge: "no" },
          { label: "retrieve, then answer", sub: "the baseline path", tone: "good", edge: "yes" },
          {
            label: "retrieve, reject, re-query",
            sub: "the grading loop",
            tone: "warn",
            edge: "not relevant"
          },
          {
            label: "say I do not know",
            sub: "the 7.1 guard, as a decision",
            tone: "crit",
            edge: "nothing found"
          }
        ]
      },
      t: "diagram",
      id: "dg-11_7-01-0"
    },
    {
      t: "dl",
      items: [
        ["the documents are good", "→ generate"],
        ["the documents are off-topic", "→ rewrite the query, retrieve again (7.2)"],
        ["retrieval found nothing", "→ give up and say so (7.1)"],
        ["the question needs no lookup", "→ answer directly"]
      ]
    },
    {
      t: "p",
      text: "Which is 7.1's guard and 7.2's rewrite assembled **as a graph** rather than bolted onto a pipeline — the difference being that a graph can loop back to retrieve, which 8.1 showed a chain cannot."
    },
    { t: "h2", n: "02", id: "three", text: "Three queries, three paths", sub: "On the real corpus" },
    {
      kind: "trace",
      title: "Three queries, and the machinery cost nothing on the first",
      caption: "The good path is the one worth noticing: **0.443 graded good and went straight to generate, so the extra structure cost nothing on a query the baseline already handled.** The rewrite path is 7.2's measured case — **0.139 to 0.709**, with `bill-cancel-sub` replacing the order-cancellation document. And 7.2's caveat holds: that rewrite was written knowing the corpus, and a blind rewriter landed **0 of 5** attempts on one query.",
      left: "query",
      codeW: 210,
      vars: ["top score", "path"],
      steps: [
        {
          code: "'how long do you keep my information'",
          state: ["0.443", "good -> generate"],
          tone: "good"
        },
        { code: "'I want out'", state: ["0.139", "weak -> rewrite"], changed: [0, 1], tone: "warn" },
        {
          code: "-> 'cancel my subscription auto-renewal'",
          state: ["0.709", "good -> generate"],
          changed: [0, 1],
          tone: "good",
          note: "7.2's case"
        },
        {
          code: "'...airspeed velocity of an unladen swallow'",
          state: ["0.128", "rewrote to itself"],
          changed: [0, 1],
          tone: "crit"
        },
        {
          code: "-> second grade",
          state: ["0.128", "gave up"],
          tone: "crit",
          note: "7.1's required outcome"
        }
      ],
      t: "diagram",
      id: "dg-11_7-02-1"
    },
    {
      t: "code",
      lang: "text",
      title: "The good path (recorded earlier)",
      code: `'how long do you keep my information'
  retrieve -> [('data-retention', 0.443), ('data-deletion', 0.411), ...]
  grade: top score 0.4429 -> good
  generate from ['data-retention', 'data-deletion']`,
      caption: "One retrieval, no rewrite — the machinery cost nothing here. The scores come from an embedding model (all-MiniLM-L6-v2) over the 60-document corpus of module 5, in an earlier version of this lesson. They were not measured again. The program below shows the same three paths and runs without a model."
    },
    {
      t: "code",
      lang: "text",
      title: "The rewrite path (recorded earlier)",
      code: `'I want out'
  retrieve -> [('bill-cancel-order', 0.139), ('user-remove', 0.12), ...]
  grade: top score 0.1389 -> weak
  rewrite -> 'cancel my subscription auto-renewal'
  retrieve -> [('bill-cancel-sub', 0.709), ('bill-cancel-trial', 0.524), ...]
  grade: top score 0.7087 -> good`,
      caption: "**0.139 → 0.709**, and the right document replaced the wrong one. Same setup as above."
    },
    {
      t: "callout",
      kind: "insight",
      title: "That is 7.2's measured case, in a graph",
      body: [
        {
          t: "p",
          text: "`I want out` scores 0.139 and retrieves the **order** cancellation document; the rewrite into the corpus's vocabulary takes it to 0.709 and `bill-cancel-sub`. 7.2 measured both halves of that; here the graph decides to do it."
        },
        {
          t: "p",
          text: "And 7.2's caveat still applies in full: the rewrite was written knowing the corpus. A blind rewriter landed 2 of 5 attempts on one query and **0 of 5** on another, so the rewrite path's success rate is bounded by how well the rewriter can guess vocabulary it has not seen."
        }
      ]
    },
    {
      t: "code",
      lang: "text",
      title: "The give-up path (recorded earlier)",
      code: `'what is the airspeed velocity of an unladen swallow'
  grade: top score 0.1279 -> weak
  rewrite -> (unchanged)
  grade: top score 0.1279 -> weak
  give up after 1 rewrite(s)`,
      caption: "The outcome 7.1 said must exist and 6.2 showed a plain retriever cannot produce. Same setup as above."
    },
    {
      t: "code",
      lang: "python",
      title: "The whole graph, with a small word-based retriever (executed)",
      code: `import operator, re
from typing import Annotated, Literal, TypedDict
from pydantic import BaseModel
from langgraph.graph import END, START, StateGraph
from fake import FakeChatModel, ask, call

DOCS = {
    "data-retention": "We keep your information for 24 months after the last login.",
    "cancel-order": "An order can be cancelled until it is shipped.",
    "cancel-subscription": "Cancel your subscription in the settings. Auto-renewal stops at once.",
}
STOP = set("a an the is it of to i my do you we for in how what until be can".split())

def words(t):
    return set(re.findall(r"[a-z]+", t.lower())) - STOP

def search(query):  # the share of the query's words found in the document
    q = words(query)
    return sorted(
        ((len(q & words(d)) / max(1, len(q)), k) for k, d in DOCS.items()), reverse=True
    )

class S(TypedDict, total=False):
    question: str
    query: str
    found: list[str]
    score: float
    rewrites: Annotated[int, operator.add]
    answer: str

def build(rewriter, writer, limit=0.5):
    def retrieve(s):
        score, key = search(s.get("query") or s["question"])[0]
        return {"found": [key], "score": round(score, 2)}

    def decide(s) -> Literal["generate", "rewrite", "give_up"]:
        if s["score"] >= limit:
            return "generate"
        return "rewrite" if s.get("rewrites", 0) < 1 else "give_up"

    g = StateGraph(S)
    g.add_node("retrieve", retrieve)
    g.add_node(
        "rewrite",
        lambda s: {
            "query": rewriter.invoke("Rewrite for search: " + s["question"]).content,
            "rewrites": 1,
        },
    )
    g.add_node(
        "generate",
        lambda s: {
            "answer": writer.invoke(f"{DOCS[s['found'][0]]} Q: {s['question']}").content
        },
    )
    g.add_node(
        "give_up", lambda s: {"answer": "I found nothing about this in our documents."}
    )
    g.add_edge(START, "retrieve")
    g.add_conditional_edges("retrieve", decide)
    g.add_edge("rewrite", "retrieve")
    return g.compile()

runs = {
    "keep my information": ("-", "24 months after your last login."),
    "I want out": ("cancel subscription", "Cancel it in the settings."),
    "airspeed of a swallow": ("swallow velocity", "-"),
}
for q, (rewritten, answer) in runs.items():
    out = build(FakeChatModel([rewritten]), FakeChatModel([answer])).invoke(
        {"question": q}
    )
    print(
        f"{q!r:24} score={out['score']:<5} rewrites={out.get('rewrites', 0)}  {out['answer']}"
    )`,
      out: `'keep my information'    score=1.0   rewrites=0  24 months after your last login.
'I want out'             score=1.0   rewrites=1  Cancel it in the settings.
'airspeed of a swallow'  score=0.0   rewrites=1  I found nothing about this in our documents.`,
      caption: "Rewriter and writer are scripted; retrieval, grading and routing are real."
    },
    {
      t: "trace",
      kind: "state",
      title: "Three questions, three paths",
      caption: "Choose a question and follow the score.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 103, label: "START" },
          { id: "retrieve", x: 228, y: 103, label: "retrieve" },
          { id: "rewrite", x: 412, y: 52, label: "rewrite" },
          { id: "generate", x: 412, y: 103, label: "generate" },
          { id: "give_up", x: 412, y: 154, label: "give_up" },
          { id: "__end__", x: 595, y: 103, label: "END" }
        ],
        edges: [
          ["__start__", "retrieve", "", false],
          ["retrieve", "generate", "", true],
          ["retrieve", "give_up", "", true],
          ["retrieve", "rewrite", "", true],
          ["rewrite", "retrieve", "", false],
          ["generate", "__end__", "", false],
          ["give_up", "__end__", "", false]
        ],
        width: 640,
        height: 206
      },
      runs: [
        {
          label: "keep my information",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["question", null, "keep my information", true], ["rewrites", null, "0", true]],
              next: ["retrieve"],
              note: ""
            },
            {
              label: "retrieve",
              active: ["retrieve"],
              done: [],
              ups: [["retrieve", "{found: [data-retention], score: 1.0}"]],
              rows: [
                ["question", "keep my information", "keep my information", false],
                ["rewrites", "0", "0", false],
                ["found", null, "[data-retention]", true],
                ["score", null, "1.0", true]
              ],
              next: ["generate"],
              note: "Good enough at the first attempt: straight to `generate`."
            },
            {
              label: "generate",
              active: ["generate"],
              done: ["retrieve"],
              ups: [["generate", "{answer: 24 months after your last login.}"]],
              rows: [
                ["question", "keep my information", "keep my information", false],
                ["found", "[data-retention]", "[data-retention]", false],
                ["score", "1.0", "1.0", false],
                ["rewrites", "0", "0", false],
                ["answer", null, "24 months after your last login.", true]
              ],
              next: ["__end__"],
              note: ""
            }
          ]
        },
        {
          label: "I want out",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["question", null, "I want out", true], ["rewrites", null, "0", true]],
              next: ["retrieve"],
              note: ""
            },
            {
              label: "retrieve",
              active: ["retrieve"],
              done: [],
              ups: [["retrieve", "{found: [data-retention], score: 0.0}"]],
              rows: [
                ["question", "I want out", "I want out", false],
                ["rewrites", "0", "0", false],
                ["found", null, "[data-retention]", true],
                ["score", null, "0.0", true]
              ],
              next: ["rewrite"],
              note: "No word of the question is in any document."
            },
            {
              label: "rewrite",
              active: ["rewrite"],
              done: ["retrieve"],
              ups: [["rewrite", "{query: cancel subscription, rewrites: 1}"]],
              rows: [
                ["question", "I want out", "I want out", false],
                ["found", "[data-retention]", "[data-retention]", false],
                ["score", "0.0", "0.0", false],
                ["rewrites", "0", "1", true],
                ["query", null, "cancel subscription", true]
              ],
              next: ["retrieve"],
              note: "The rewrite uses the words of the documents."
            },
            {
              label: "retrieve",
              active: ["retrieve"],
              done: ["retrieve", "rewrite"],
              ups: [["retrieve", "{found: [cancel-subscription], score: 1.0}"]],
              rows: [
                ["question", "I want out", "I want out", false],
                ["query", "cancel subscription", "cancel subscription", false],
                ["found", "[data-retention]", "[cancel-subscription]", true],
                ["score", "0.0", "1.0", true],
                ["rewrites", "1", "1", false]
              ],
              next: ["generate"],
              note: "Now the score is above the limit."
            },
            {
              label: "generate",
              active: ["generate"],
              done: ["retrieve", "rewrite"],
              ups: [["generate", "{answer: Cancel it in the settings.}"]],
              rows: [
                ["question", "I want out", "I want out", false],
                ["query", "cancel subscription", "cancel subscription", false],
                ["found", "[cancel-subscription]", "[cancel-subscription]", false],
                ["score", "1.0", "1.0", false],
                ["rewrites", "1", "1", false],
                ["answer", null, "Cancel it in the settings.", true]
              ],
              next: ["__end__"],
              note: ""
            }
          ]
        },
        {
          label: "airspeed of a swallow",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["question", null, "airspeed of a swallow", true], ["rewrites", null, "0", true]],
              next: ["retrieve"],
              note: ""
            },
            {
              label: "retrieve",
              active: ["retrieve"],
              done: [],
              ups: [["retrieve", "{found: [data-retention], score: 0.0}"]],
              rows: [
                ["question", "airspeed of a swallow", "airspeed of a swallow", false],
                ["rewrites", "0", "0", false],
                ["found", null, "[data-retention]", true],
                ["score", null, "0.0", true]
              ],
              next: ["rewrite"],
              note: ""
            },
            {
              label: "rewrite",
              active: ["rewrite"],
              done: ["retrieve"],
              ups: [["rewrite", "{query: swallow velocity, rewrites: 1}"]],
              rows: [
                ["question", "airspeed of a swallow", "airspeed of a swallow", false],
                ["found", "[data-retention]", "[data-retention]", false],
                ["score", "0.0", "0.0", false],
                ["rewrites", "0", "1", true],
                ["query", null, "swallow velocity", true]
              ],
              next: ["retrieve"],
              note: ""
            },
            {
              label: "retrieve",
              active: ["retrieve"],
              done: ["retrieve", "rewrite"],
              ups: [["retrieve", "{found: [data-retention], score: 0.0}"]],
              rows: [
                ["question", "airspeed of a swallow", "airspeed of a swallow", false],
                ["query", "swallow velocity", "swallow velocity", false],
                ["found", "[data-retention]", "[data-retention]", false],
                ["score", "0.0", "0.0", false],
                ["rewrites", "1", "1", false]
              ],
              next: ["give_up"],
              note: "Still nothing after one rewrite. The graph says so, and does not guess."
            },
            {
              label: "give_up",
              active: ["give_up"],
              done: ["retrieve", "rewrite"],
              ups: [["give_up", "{answer: I found nothing about this in our documents.}"]],
              rows: [
                ["question", "airspeed of a swallow", "airspeed of a swallow", false],
                ["query", "swallow velocity", "swallow velocity", false],
                ["found", "[data-retention]", "[data-retention]", false],
                ["score", "0.0", "0.0", false],
                ["rewrites", "1", "1", false],
                ["answer", null, "I found nothing about this in our documents.", true]
              ],
              next: ["__end__"],
              note: ""
            }
          ]
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "grader",
      text: "The grader is the whole pattern",
      sub: "And it is the weak point"
    },
    {
      kind: "steps",
      title: "Three graders, and each inherits a limitation measured in module 7",
      caption: "**The pattern cannot be better than its grader**, and every available grader carries a known flaw. The cross-encoder case is the sharpest: **using it as a grader would refuse precisely the queries dense retrieval handles correctly, so it would send working retrievals down the rewrite path** — two models failing on the same query class are not an ensemble (7.1).",
      items: [
        {
          label: "A score threshold",
          code: "free",
          desc: "7.1's AUC 0.943 — and the populations overlap, so it is a chosen trade rather than a classifier.",
          tone: "good"
        },
        {
          label: "A cross-encoder",
          code: "~68 ms/pair",
          desc: "Refuses the queries dense retrieval answers correctly (7.1) — a second opinion, not a better one.",
          tone: "warn"
        },
        {
          label: "An LLM grader",
          code: "a call per doc",
          desc: "7.4 measured a model scoring a contradiction at +5.293 — relevance is not correctness.",
          tone: "crit"
        }
      ],
      t: "diagram",
      id: "dg-11_7-03-2"
    },
    {
      t: "table",
      head: ["grader", "cost", "what it inherits"],
      rows: [
        [
          "a score threshold",
          "free",
          "7.1's **AUC 0.943** — and the populations overlap, so it is a chosen trade, not a classifier"
        ],
        [
          "a cross-encoder",
          "~68 ms per pair",
          "7.1 measured it **refusing** the vocabulary-mismatch queries dense answers correctly — a second opinion, not a better one"
        ],
        [
          "an LLM grader",
          "a model call per document",
          "7.4 measured a model scoring a **contradiction** at +5.293 — relevance is not correctness"
        ]
      ]
    },
    {
      t: "callout",
      kind: "warn",
      title: "Corrective RAG corrects what the grader can see",
      body: [
        {
          t: "p",
          text: "Everything hinges on whether *“are these documents good enough”* can be answered, and every available answer carries a limitation measured in module 7. The pattern cannot be better than its grader."
        },
        {
          t: "p",
          text: "The cross-encoder case is the sharpest: using it as a grader would refuse precisely the queries dense retrieval handles correctly, so it would send working retrievals down the rewrite path. Two models failing on the same query class are not an ensemble (7.1)."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "cost",
      text: "The cost, and the gate that pays for it",
      sub: "7.2's conclusion as a graph"
    },
    {
      kind: "flow",
      title: "Grade cheaply first, and spend a model call only on failure",
      caption: "Worst case per query is retrieve, grade, rewrite, retrieve, grade, generate — **with an LLM grader that is three model calls before generation, on every query, including the ones 7.2 measured the baseline answering at MRR 0.964.** The gate is 7.2's conclusion expressed as a graph: **the free threshold first, escalating only when it says the retrieval was weak.** A loop that grades expensively on every query has spent its budget on the queries that did not need it.",
      cols: 3,
      nodes: [
        {
          id: "w",
          label: "Worst case: 6 operations per query",
          sub: "retrieve, grade, rewrite, again",
          tone: "crit"
        },
        { id: "l", label: "LLM grader: 3 calls before generating", sub: "on every query", tone: "crit" },
        { id: "b", label: "Including the ones at MRR 0.964", sub: "which needed none of it", tone: "crit" },
        { id: "t", label: "So: the free threshold first", sub: "AUC 0.943, no call", tone: "good" },
        { id: "e", label: "Escalate only on weak", sub: "7.2's conclusion as a graph", tone: "good" }
      ],
      edges: [["w", "l"], ["l", "b"], ["b", "t"], ["t", "e"]],
      t: "diagram",
      id: "dg-11_7-04-3"
    },
    {
      t: "p",
      text: "Worst case per query: retrieve, grade, rewrite, retrieve, grade, generate. With an **LLM grader** that is three model calls before generation, on **every** query — including the ones 7.2 measured the baseline answering at MRR 0.964."
    },
    {
      t: "callout",
      kind: "good",
      title: "Grade cheaply first, spend a model call only on failure",
      body: [
        {
          t: "p",
          text: "Use the score threshold as the first grader — it is free and 7.1 measured it at AUC 0.943 — and escalate to a model call only when the cheap grader says the retrieval was weak."
        },
        {
          t: "p",
          text: "That is 7.2's conclusion — retrieve first, transform only on failure — expressed as a graph, and it is what makes the pattern affordable. A corrective loop that grades expensively on every query has spent its budget on the queries that did not need it."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Build corrective RAG",
      difficulty: "advanced",
      minutes: 34,
      body: [
        {
          t: "p",
          text: "Grading every retrieval with a model is expensive. Build a two-stage grader: clear cases are decided by the retrieval score alone, and only the uncertain middle goes to a model. Count the model calls."
        }
      ],
      requirements: [
        "Two limits, with an uncertain zone between them",
        "The result says who decided, the score or the model",
        "At least one question takes each way",
        "Compare the number of model calls with grading everything by model"
      ],
      hint: "Return a pair: the verdict and who gave it.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a two-stage grader: the free score decides the clear cases, a model only the unclear
# ones
def grade(question, grader, low=0.2, high=0.6):
    score, key = search(question)[0]
    if score >= high:
        return "good", "score"
    if score < low:
        return "weak", "score"
    reply = grader.invoke(
        f"Does this answer the question? yes or no. Q: {question} D: {DOCS[key]}"
    ).content
    return ("good" if reply.strip().lower().startswith("yes") else "weak"), "model"

grader = FakeChatModel(
    [lambda m: "yes" if "information" in m[0].content.split("D:")[0] else "no"]
)
questions = [
    "keep my information",
    "cancel subscription",
    "airspeed swallow",
    "how long is information stored",
    "cancel my shipped pizza today",
]
for q in questions:
    print(f"{q:32} {search(q)[0][0]:.2f} {grade(q, grader)}")
print(
    "model calls:",
    len(grader.seen),
    "for",
    len(questions),
    "questions, against",
    len(questions),
    "with a model as the only grader",
)`,
        out: `keep my information              1.00 ('good', 'score')
cancel subscription              1.00 ('good', 'score')
airspeed swallow                 0.00 ('weak', 'score')
how long is information stored   0.33 ('good', 'model')
cancel my shipped pizza today    0.25 ('weak', 'model')
model calls: 2 for 5 questions, against 5 with a model as the only grader`,
        notes: [
          { t: "p", text: "The good path costs nothing extra: one retrieval, no model call for grading." },
          {
            t: "p",
            text: "Two limits instead of one. Between them the score says little, and only there a second opinion is worth its price."
          },
          {
            t: "p",
            text: "The limits depend on the retriever and the documents. Choose them with labelled questions, not by feeling."
          },
          {
            t: "p",
            text: "The last outcome is *give up*. Without it the graph answers from the wrong document."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the corrective loop that doubled the cost of working queries",
      body: [
        {
          t: "p",
          text: "A team adds corrective RAG with an LLM grader that scores each retrieved document for relevance. Quality improves slightly on hard queries and the per-request cost roughly triples, because the grader runs five model calls on every request including the ones the baseline answered perfectly."
        },
        {
          t: "p",
          text: "The expensive grader is being spent uniformly on a query population where, by their own measurements, most retrievals were already good. The pattern's benefit is concentrated in the minority of queries that fail, and so is the pattern's cost — if you gate it."
        },
        {
          t: "p",
          text: "The fix is a two-stage grader: the retrieval score first, free and measured at AUC 0.943 at separating answerable from unanswerable, and the LLM grader only on the queries the cheap one flags. That is the same two-stage structure as retrieval itself — cast wide cheaply, narrow expensively — applied to grading, and it is the move that turns a pattern that improves quality into one that improves quality affordably."
        }
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "self-rag",
      text: "Self-RAG: the critique is on the answer, not the documents",
      sub: "The sibling pattern, and the real difference"
    },
    {
      kind: "trace",
      title: "Four model calls for one answer, before any retry",
      caption: "**That is the arithmetic to put in front of the decision.** A document grader plus a support check plus the generation plus the retry the support check triggers is four calls where the baseline was one — and the right question is whether an offline groundedness measurement already says the unsupported-claim rate is low enough to live with. **Measure before adding the second grader, not after.** And note the last row: a grader from the same model family shares the generator's blind spot, so the subtle overreach is exactly the case where both agree.",
      left: "piece",
      codeW: 180,
      vars: ["calls", "what it buys"],
      steps: [
        { code: "retrieve and generate", state: ["1", "the baseline"], tone: "good" },
        {
          code: "grade the documents",
          state: ["+1 per doc, or free", "catches bad retrieval"],
          changed: [0, 1],
          tone: "good"
        },
        {
          code: "grade the generation",
          state: ["+1, draft plus context", "catches the unsupported claim"],
          changed: [0, 1],
          tone: "accent"
        },
        {
          code: "the retry it triggers",
          state: ["+1", "and the model may repeat itself"],
          changed: [0, 1],
          tone: "warn"
        },
        {
          code: "both graders, with a retry",
          state: ["4", "for one answer"],
          changed: [0, 1],
          tone: "crit"
        },
        {
          code: "same model as the generator",
          state: ["-", "shares its blind spot - use another"],
          changed: [0, 1],
          tone: "violet"
        }
      ],
      t: "diagram",
      id: "dg-11_7-05-5"
    },
    {
      kind: "flow",
      title: "Two graders, two positions in the graph, two different failures",
      caption: "**The failure corrective RAG cannot see is the one where retrieval succeeded and generation still went wrong** — the right passage came back, the grader passed it, and the answer then asserted something the passage does not say. A document grader has no view of that, because when it runs there is no answer yet. **The two are siblings rather than alternatives**, and the honest default is the document grader first: bad retrieval is the commoner failure and chunks are cheaper to judge than a draft plus its context.",
      cols: 3,
      nodes: [
        { id: "r", label: "retrieve", sub: "chunks come back", tone: "accent" },
        {
          id: "g",
          label: "grade the DOCUMENTS",
          sub: "corrective RAG - rewrite, retry, fall back",
          tone: "good"
        },
        { id: "n", label: "generate", sub: "a draft, from passing context", tone: "accent" },
        { id: "s", label: "grade the GENERATION", sub: "Self-RAG - supported? useful?", tone: "violet" },
        {
          id: "u",
          label: "the unsupported claim",
          sub: "good retrieval, overreaching answer",
          tone: "crit"
        },
        { id: "c", label: "cap the attempts, then decline", sub: "or it loops with itself", tone: "crit" }
      ],
      edges: [["r", "g"], ["g", "n"], ["n", "s"], ["s", "u"], ["s", "c"]],
      t: "diagram",
      id: "dg-11_7-05-4"
    },
    {
      t: "p",
      text: "Corrective RAG — **CRAG** in most write-ups — grades **what came back from the retriever** and acts on that verdict. Self-RAG grades **what the model wrote** and checks it against the retrieved text. The two are routinely named in the same breath and they catch different failures, which is why the choice is not stylistic."
    },
    {
      t: "p",
      text: "The failure corrective RAG cannot see is the one where retrieval succeeded and generation still went wrong: the right passage came back, the grader passed it, and the answer then asserted something the passage does not say. A document grader has no view of that, because by the time it runs there is no answer yet."
    },
    {
      t: "dl",
      items: [
        [
          "Corrective RAG — grade the documents",
          "A relevance judgement per chunk, before generation. Acts by rewriting the query, retrieving again, or falling back to a different source. **Catches:** bad retrieval. **Misses:** a fluent answer that overreaches good retrieval."
        ],
        [
          "Self-RAG — grade the generation",
          "Two judgements after generation: is each claim *supported* by the retrieved text, and is the answer *useful* for the question. Acts by regenerating, retrieving more, or declining. **Catches:** the unsupported claim. **Misses:** nothing about retrieval quality, unless you also grade the documents."
        ]
      ]
    },
    {
      t: "p",
      text: "In the original paper Self-RAG is a *trained* behaviour: the model emits **reflection tokens** — whether to retrieve at all, whether a passage is relevant, whether the output is supported, whether it is useful — and those tokens are part of its vocabulary. That matters for reading the literature and almost never for building, because the deployable version of the idea is the same idea as a graph: a node that reads the draft and the evidence and returns a verdict your edges branch on."
    },
    {
      t: "code",
      lang: "python",
      title: "The support check as a node (executed)",
      code: `class Support(BaseModel):
    """Whether the draft is supported by the retrieved text."""

    supported: bool
    unsupported_claim: str = ""

class R(TypedDict, total=False):
    context: str
    draft: str
    problem: str
    attempts: Annotated[int, operator.add]

def self_rag(writer, grader, budget=2):
    def generate(s):
        hint = f" Avoid this claim: {s['problem']}" if s.get("problem") else ""
        return {"draft": writer.invoke(s["context"] + hint).content, "attempts": 1}

    def check(s):
        reply = grader.bind_tools([Support]).invoke(
            f"Context: {s['context']} Draft: {s['draft']}"
        )
        v = Support.model_validate(reply.tool_calls[0]["args"])
        return {"problem": "" if v.supported else v.unsupported_claim}

    def route(s):
        return (
            END
            if not s["problem"]
            else "generate" if s["attempts"] < budget else "decline"
        )

    g = StateGraph(R)
    g.add_node("generate", generate)
    g.add_node("check", check)
    g.add_node(
        "decline", lambda s: {"draft": "I cannot answer this from the document."}
    )
    g.add_edge(START, "generate")
    g.add_edge("generate", "check")
    g.add_conditional_edges("check", route, ["generate", "decline", END])
    return g.compile()

BAD, OK = ask(
    call("Support", supported=False, unsupported_claim="free of charge")
), ask(call("Support", supported=True))
for name, verdicts in {"repaired": [BAD, OK], "never supported": [BAD]}.items():
    writer = FakeChatModel(
        ["Cancel any time, free of charge.", "Cancel it in the settings."]
    )
    out = self_rag(writer, FakeChatModel(verdicts)).invoke(
        {"context": DOCS["cancel-subscription"]}
    )
    print(f"{name:16} attempts={out['attempts']}  {out['draft']}")
print("the second attempt was told:", writer.seen[1][0].content[-32:])`,
      out: `repaired         attempts=2  Cancel it in the settings.
never supported  attempts=2  I cannot answer this from the document.
the second attempt was told: Avoid this claim: free of charge`,
      caption: "The attempt counter is the part not to leave out: a support check with no cap is a loop between writing and criticism. **Two attempts, then decline.**"
    },
    {
      t: "callout",
      kind: "trap",
      title: "The grader shares the generator's blind spot",
      body: [
        {
          t: "p",
          text: "Section 03's warning applies with more force here, because the grader is now judging text from the same model family that produced it — and a claim that model finds plausible, it also finds supported. A clear fabrication it will catch; the subtle overreach — a hedge dropped, a condition omitted, a number rounded the helpful way — is exactly the case where generator and grader agree for the same reason. **Use a different model for the check if the answer matters**, and either way measure the grader against labelled examples before trusting a number it produces."
        }
      ]
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "Which to build, and the honest default",
      body: [
        {
          t: "p",
          text: "**Corrective RAG first**, because bad retrieval is the more common failure and a document grader is cheaper — it runs on chunks, not on a draft plus its context. **Add the support check when an unsupported claim is expensive**: regulated advice, anything a user will act on without verifying. **Both together is four model calls for one answer** before any retry, and the right question is whether an offline groundedness evaluation already tells you the rate is low enough to live with. Most teams should measure before adding the second grader, not after."
        }
      ]
    }
  ],
  takeaways: [
    "**Agentic RAG makes retrieval a decision**: generate, rewrite and retry, give up, or skip the lookup.",
    "**Which is 7.1's guard and 7.2's rewrite as a graph**, with a cycle a chain cannot express.",
    "**The good path cost nothing extra** — 0.443 graded good and went straight to generate.",
    "**The rewrite path took 0.139 to 0.709**, replacing the wrong cancellation document with the right one.",
    "**And 7.2's caveat holds**: a blind rewriter landed 2 of 5 on one query and 0 of 5 on another.",
    "**The unanswerable query gave up**, which a plain retriever cannot do (6.2).",
    "**The grader is the whole pattern and also its ceiling.**",
    "**A score threshold is free, at AUC 0.943** — a chosen trade, not a classifier (7.1).",
    "**A cross-encoder grader would refuse the queries dense answers correctly** (7.1).",
    "**An LLM grader scores a contradiction highly** — relevance is not correctness (7.4).",
    "**So corrective RAG corrects what the grader can see.**",
    "**Worst case is three model calls before generation with an LLM grader**, on every query.",
    "**Grade cheaply first and escalate only on failure** — 7.2's conclusion as a graph.",
    "**Which is retrieval's own two-stage structure applied to grading.**"
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A query graded 0.139, was rewritten, and then graded 0.709. What happened?",
        options: [
          "The threshold was lowered on the second attempt",
          "The rewrite used the corpus's own vocabulary",
          "The second retrieval used a different index",
          "The grader became more lenient after a failure"
        ],
        answer: 1,
        why: "'I want out' retrieved the order-cancellation document at 0.139; rewritten to 'cancel my subscription auto-renewal' it retrieved the subscription document at 0.709. The rewrite added no information — it substituted the document's words for the user's. Which is why the rewrite path's success depends on the rewriter being able to guess vocabulary it has not seen."
      },
      {
        stem: "Why would a cross-encoder be a poor grader for corrective RAG?",
        options: [
          "It is too slow to run per query",
          "It rejects mismatch queries dense gets right",
          "Its scores are logits, not probabilities",
          "It cannot score several documents at once"
        ],
        answer: 1,
        why: "Used as a guard it scored a correctly answered query below every unanswerable one, because it reads the same vocabulary mismatch dense did. So as a grader it would judge successful retrievals as weak and trigger unnecessary rewrites. Two models that fail on the same query class do not form a useful ensemble."
      },
      {
        stem: "What is the ceiling on corrective RAG's effectiveness?",
        options: [
          "The number of rewrite attempts allowed",
          "The grader, which has known blind spots",
          "The corpus's coverage of the queries",
          "The rewriter's model size"
        ],
        answer: 1,
        why: "A threshold's populations overlap, so it is a chosen trade rather than a classifier. A cross-encoder refuses queries dense answers well. An LLM grader rates a claim its source contradicts strongly positive, since it measures relevance rather than correctness. The loop can only act on signals the grader produces, so its limitations become the pattern's."
      },
      {
        stem: "How do you keep corrective RAG from tripling the cost of queries that were already fine?",
        options: [
          "Cache grading decisions by query embedding",
          "Use the free score first; escalate when weak",
          "Reduce the number of retrieved documents",
          "Run the grader on a sample of traffic only"
        ],
        answer: 1,
        why: "The benefit is concentrated in the minority of queries that fail, so the cost should be too. A two-stage grader — cheap and universal, then expensive and selective — is retrieval's own cast-wide-cheaply-then-narrow-expensively structure applied to grading. Sampling would reduce cost and also skip correcting the queries that needed it."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Agentic RAG",
    questions: [
      {
        level: "core",
        q: "What does agentic RAG add over a baseline RAG pipeline?",
        strong: "A strong answer names the four outcomes and the cycle.",
        answer: [
          {
            t: "p",
            text: "It turns retrieval from a step into a decision, with four outcomes: the documents are good so generate, they are off-topic so rewrite and retrieve again, retrieval found nothing so give up and say so, or the question needs no lookup at all."
          },
          {
            t: "p",
            text: "The retry outcome is why it has to be a graph rather than a chain — looping back to retrieve is the thing a pipeline cannot express."
          },
          {
            t: "p",
            text: "Built against a real corpus, all three paths showed up. A query the baseline handled graded well and went straight to generate, so the machinery cost nothing there. A vague query graded 0.14, got rewritten into the corpus's vocabulary, and retrieved at 0.71 — with a different and correct document at the top. And a question the corpus could not answer graded weak twice and gave up."
          },
          {
            t: "p",
            text: "That last outcome is the one worth emphasising, because a plain similarity search always returns k results and has no way to express 'nothing matched'. Abstention has to be added, and this pattern is where it fits naturally."
          }
        ]
      },
      {
        level: "advanced",
        q: "What limits agentic RAG?",
        strong: "A strong answer identifies the grader and prices it.",
        answer: [
          { t: "p", text: "The grader, in both directions — it is the whole pattern and it is the ceiling." },
          {
            t: "p",
            text: "Everything hinges on whether 'are these documents good enough' can be answered, and each option carries a measured limitation. A score threshold is free and I measured it at AUC 0.943 separating answerable from unanswerable — but the populations overlap, so it is a chosen trade rather than a classifier."
          },
          {
            t: "p",
            text: "A cross-encoder is worse as a grader than it sounds: I measured it scoring a correctly answered vocabulary-mismatch query below every unanswerable one. So it would judge working retrievals as weak and trigger pointless rewrites. Two models failing on the same query class are not an ensemble."
          },
          {
            t: "p",
            text: "An LLM grader is the expensive option and it measures relevance rather than correctness — I measured a model rating a claim its own source contradicted at strongly positive. So it detects off-topic documents and not wrong ones."
          },
          {
            t: "p",
            text: "The cost consequence is what I would design around. With an LLM grader the worst case is three model calls before generation, on every query — including the majority the baseline already answered at 0.96 MRR. So I would grade with the free score first and escalate only on a flag, which is the same two-stage structure as retrieval itself."
          }
        ]
      },
      {
        level: "core",
        q: "How would you evaluate whether corrective RAG is actually helping?",
        strong: "A strong answer measures per path, not in aggregate.",
        answer: [
          {
            t: "p",
            text: "Per path, because the pattern's whole point is doing different things to different queries, and an aggregate number averages the effect away."
          },
          {
            t: "p",
            text: "So I would instrument which path each query took — straight to generate, rewrote and succeeded, rewrote and still failed, gave up — and report the four counts. That distribution is the first thing I would want, because it tells me whether the machinery is ever used."
          },
          {
            t: "p",
            text: "If almost everything goes straight to generate, the pattern is costing grading on every query to help a handful. If almost everything rewrites, the grader's threshold is wrong or the retrieval is genuinely bad and the rewrite is masking it."
          },
          {
            t: "p",
            text: "Then the thing that actually matters: of the queries that rewrote, how many ended up with the right document? I measured one going from 0.14 to 0.71 with the right document replacing the wrong one — that is the win, and it needs labels to count."
          },
          {
            t: "p",
            text: "And the give-up rate against a labelled set of answerable and unanswerable queries, because a give-up on an answerable query is a failure the user sees as unhelpfulness, and a give-up on an unanswerable one is the feature working."
          },
          {
            t: "p",
            text: "The baseline comparison throughout, per query class — since the pattern can only help the classes that were failing."
          }
        ]
      }
    ]
  }
});
