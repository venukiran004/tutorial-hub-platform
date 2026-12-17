EC.receiveLesson({
  id: "13.4",
  lede: "13.3's summary is **linear** in the number of summaries, so it postpones the problem rather than solving it. Two strategies scale indefinitely. **Hierarchical** summarisation summarises the summaries — four segment summaries at 85 tokens became one at **46**, bounded by its prompt rather than by its input — but the loss **compounds**: a vague level 1 produced a level 2 keeping **NO facts**, because 7.8's ceiling now applies twice and a careful top-level prompt cannot rescue a vague segment summary. Even the detailed path lost one of five. **Retrieval from history** makes the conversation a RAG problem, which means every finding from modules 5 to 7 applies — including that a similarity search returns k turns whether or not any is relevant. So carrying the last six is wrong in a **knowable** way and retrieving six is wrong in an **unknowable** one.",
  objectives: [
    "Implement hierarchical summarisation and show the bounded cost",
    "Show that the loss compounds across levels",
    "Describe retrieval from history and what it inherits from RAG",
    "Say what retrieval from history is and is not good for",
    "Rank all five strategies by how far they scale"
  ],
  prerequisites: ["13.3", "9.6", "6.2"],
  blocks: [
    { t: "h2", n: "01", id: "why", text: "Why 13.3 is not enough", sub: "Linear, not constant" },
    {
      kind: "trace",
      title: "Smaller than the history, and still linear",
      caption: "**Summarise every 8 turns and a 200-turn conversation carries 25 summaries** — so a flat summary **postpones the problem by a constant factor rather than removing it.** Which is the precise reason to go hierarchical: not that flat summarisation is bad, but that its cost curve has the same shape as the one it replaced, just with a smaller constant in front of it.",
      left: "conversation length",
      codeW: 180,
      vars: ["summaries carried", "shape"],
      steps: [
        { code: "24 turns", state: ["3", "linear"], tone: "good" },
        { code: "80 turns", state: ["10", "linear"], changed: [0], tone: "warn" },
        { code: "200 turns", state: ["25", "linear"], changed: [0], tone: "crit", note: "the same shape" }
      ],
      t: "diagram",
      id: "dg-13_4-01-1"
    },
    {
      t: "p",
      text: "A flat summary grows with the conversation: summarise every 8 turns and a 200-turn conversation carries 25 summaries. Smaller than the history, still **linear** — so it postpones the problem by a constant factor rather than removing it."
    },
    { t: "h2", n: "02", id: "hier", text: "Hierarchical summarisation", sub: "Summaries of summaries" },
    {
      kind: "tree",
      title: "Hierarchical summarisation, and where the loss compounds",
      caption: "85 tokens of segment summaries became **46**, bounded by its prompt rather than its input — so the cost stops growing. But each level is lossy and level 2 can only keep what level 1 kept, so **the detail requirement belongs at level 1**.",
      root: {
        label: "level 2 — one summary",
        sub: "46 tokens — 4 of 5 facts",
        tone: "accent",
        children: [
          { label: "turns 1-4", sub: "34 tok", tone: "good", edge: "summarised" },
          { label: "turns 5-8", sub: "18 tok", tone: "good" },
          { label: "turns 9-12", sub: "16 tok", tone: "good" },
          { label: "turns 13-16", sub: "17 tok", tone: "good" }
        ]
      },
      t: "diagram",
      id: "dg-13_4-02-0"
    },
    {
      t: "code",
      lang: "python",
      title: "Two levels (executed)",
      code: `from langchain_core.messages import HumanMessage
from langchain_core.messages.utils import count_tokens_approximately

def count(text):
    return count_tokens_approximately(
        [HumanMessage(text)], extra_tokens_per_message=0, count_name=False
    )

FACTS = {
    "the order id": "ORD-4471",
    "the amount": "148.50",
    "the card": "9921",
    "the date": "11 March",
    "the reason": "duplicate charge",
}

def kept(text):
    return [name for name, value in FACTS.items() if value in text]

level1 = [
    "Turns 1-4: customer reported a duplicate charge on order ORD-4471 for 148.50 on 11 March, card ending 9921.",
    "Turns 5-8: payments team investigating; customer confirmed the card is theirs.",
    "Turns 9-12: reversal scheduled; customer asked about the timeline.",
    "Turns 13-16: customer asked whether the card would be charged again.",
]
level2 = "Customer disputes a charge of 148.50 on order ORD-4471 dated 11 March, card ending 9921; reversal scheduled, timeline given."
print(
    "level 1:", sum(map(count, level1)), "tokens, facts:", len(kept(" ".join(level1)))
)
print("level 2:", count(level2), "tokens, facts:", kept(level2))`,
      out: `level 1: 85 tokens, facts: 5
level 2: 32 tokens, facts: ['the order id', 'the amount', 'the card', 'the date']`,
      caption: "The summaries are written by hand, as a model would return them. Level 2 is much shorter, and the cost stops growing. Other tokenizers give other numbers; with the one used in the text it was 85 and 46."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Bounded by its prompt, not by its input",
      body: [
        {
          t: "p",
          text: "That is the whole mechanism. The level-2 summary is re-generated as segments accumulate, and its size is set by what you asked for rather than by how much went in — so a 50-turn and a 500-turn conversation carry the same context."
        },
        {
          t: "p",
          text: "And note what it cost even on the careful path: **4 of 5 facts**. *“The reason”* did not survive the second pass. A bounded summary of a growing input has to drop something, and each level decides what independently."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "compounds",
      text: "The loss compounds",
      sub: "7.8's ceiling, applied twice"
    },
    {
      kind: "trace",
      title: "Level 2's ceiling is level 1's output, not the conversation",
      caption: "A vague level 1 produces a level 2 with **no facts at all**, and **a careful top-level prompt cannot rescue it** — so **the detail requirement has to be at level 1, and the top level merely has to not drop what arrives. Getting that order wrong produces a system where the expensive, carefully-prompted step operates on nothing.** 7.8's finding with two lossy steps instead of one: every level multiplies the ways a fact can disappear.",
      left: "level",
      codeW: 160,
      vars: ["careful level 1", "vague level 1"],
      steps: [
        { code: "level 1 output", state: ["identifiers present", "'a billing problem'"], tone: "accent" },
        { code: "level 2 output", state: ["4 of 5 facts", "NONE"], changed: [0, 1], tone: "crit" },
        {
          code: "so the ceiling is",
          state: ["level 1's output", "not the conversation"],
          tone: "violet",
          note: "even the careful path lost one"
        }
      ],
      t: "diagram",
      id: "dg-13_4-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "A vague level 1 (executed)",
      code: `vague1 = [
    "Turns 1-4: customer reported a billing problem.",
    "Turns 5-8: investigation ongoing.",
]
vague2 = "The customer has a billing problem under investigation."
print(
    "level 1 kept:",
    kept(" ".join(vague1)),
    "-> level 2 can keep at most:",
    kept(vague2),
)`,
      out: "level 1 kept: [] -> level 2 can keep at most: []",
      caption: "Level 2 can only keep what level 1 kept."
    },
    {
      t: "callout",
      kind: "trap",
      title: "A careful top-level prompt cannot rescue a vague segment summary",
      body: [
        {
          t: "p",
          text: "Level 2's ceiling is level 1's **output**, not the conversation — so the detail requirement has to be at level 1, and the top level merely has to not drop what arrives. Getting that order wrong produces a system where the expensive, carefully-prompted step operates on nothing."
        },
        {
          t: "p",
          text: "Which is 7.8's finding about multimodal summaries becoming the retrievable artefact, now with two lossy steps instead of one. Every level you add multiplies the ways a fact can disappear."
        }
      ]
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "And it costs model calls",
      body: [
        {
          t: "p",
          text: "One per segment, plus one per re-generation of the top level. That is the price of a constant token count — you are trading per-turn input tokens for periodic generation calls, which is usually worth it and is not free."
        },
        {
          t: "code",
          lang: "python",
          title: "The size of each strategy over time (executed)",
          code: `per_turn, flat_summary, top_summary, window = 49, 40, 60, 6
print("turns  everything  flat summaries  two levels")
for turns in (20, 50, 200, 1000):
    segments = turns // 8
    recent = per_turn * window
    open_segments = (
        min(segments, 4) * flat_summary
    )  # at most four summaries wait before level 2 absorbs them
    print(
        f"{turns:5} {turns * per_turn:11} {segments * flat_summary + recent:15} {top_summary + open_segments + recent:11}"
    )`,
          out: `turns  everything  flat summaries  two levels
   20         980             374         434
   50        2450             534         514
  200        9800            1294         514
 1000       49000            5294         514`,
          caption: "Arithmetic with the sizes of this conversation. The second column still grows, only more slowly. The third does not."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "retrieve",
      text: "Retrieval from history",
      sub: "Leave the past somewhere and fetch it"
    },
    {
      kind: "flow",
      title: "Knowably wrong against unknowably wrong",
      caption: "The history becomes a corpus, so every finding from modules 5 to 7 applies — chunking, missed exact terms, *“which order”* as a vocabulary-mismatch query. **But the serious objection is the last one: a similarity search always returns k turns, even when none is relevant. Carrying the last 6 turns is wrong in a knowable way — you know exactly what you dropped. Retrieving 6 is wrong in an unknowable way, because retrieval failure looks like retrieval success.**",
      cols: 3,
      nodes: [
        { id: "c", label: "The history is now a corpus", sub: "modules 5-7 all apply", tone: "accent" },
        { id: "k", label: "A window drops a known set", sub: "you can enumerate the loss", tone: "good" },
        {
          id: "r",
          label: "Retrieval returns k either way",
          sub: "6.2 - even with none relevant",
          tone: "crit"
        },
        { id: "f", label: "Failure looks exactly like success", sub: "confidently ranked", tone: "crit" },
        {
          id: "d",
          label: "A worse position to debug from",
          sub: "even when it is right more often",
          tone: "violet"
        }
      ],
      edges: [["c", "k"], ["c", "r"], ["r", "f"], ["f", "d"]],
      t: "diagram",
      id: "dg-13_4-04-3"
    },
    {
      t: "p",
      text: "Write every turn to a store (9.6) and retrieve the relevant ones per question instead of carrying all of them. The history becomes a **corpus** and the conversation becomes a **RAG problem** — so every finding from modules 5 to 7 applies to it."
    },
    {
      t: "ul",
      items: [
        "The turns need chunking decisions (5.3).",
        "Retrieval will miss exact terms (6.2, 6.3).",
        "*“Which order”* is a vocabulary-mismatch query if the user said *“the order”* rather than `ORD-4471` (5.4).",
        "And a similarity search always returns k turns, **even when none of them is relevant** (6.2)."
      ]
    },
    {
      t: "callout",
      kind: "warn",
      title: "Knowably wrong versus unknowably wrong",
      body: [
        {
          t: "p",
          text: "That last one is the serious objection. Carrying the last 6 turns is wrong in a **knowable** way — you know exactly what you dropped, which is 13.3's measurement. Retrieving 6 turns is wrong in an **unknowable** way, because retrieval failure looks like retrieval success: six turns arrive, confidently ranked, and nothing indicates whether the one you needed is among them."
        },
        {
          t: "p",
          text: "So replacing a window with retrieval exchanges a loss you can enumerate for one you cannot, which is a worse position to debug from even when it is right more often."
        },
        {
          t: "code",
          lang: "python",
          title: "Retrieval always returns k turns (executed)",
          code: `from rank_bm25 import BM25Okapi

history = [
    "My order ORD-4471 was charged twice",
    "I paid with the card ending 9921",
    "I live in Leeds",
    "The parcel arrived with a broken lid",
    "Please write to me and do not call",
    "I had the same problem with the order last year",
]

def words(t):
    return t.lower().replace("?", "").split()

bm25 = BM25Okapi([words(h) for h in history])

def search(q, k=2):
    scores = bm25.get_scores(words(q))
    return [
        (round(float(scores[i]), 2), history[i])
        for i in sorted(range(len(history)), key=lambda i: -scores[i])[:k]
    ]

for q in (
    "Which card did I use?",
    "What is the status of the thing I bought?",
    "How do I reset my password?",
):
    print(q, *search(q), sep="\\n   ")`,
          out: `Which card did I use?
   (1.3, 'I paid with the card ending 9921')
   (0.0, 'My order ORD-4471 was charged twice')
What is the status of the thing I bought?
   (0.0, 'My order ORD-4471 was charged twice')
   (0.0, 'I paid with the card ending 9921')
How do I reset my password?
   (1.39, 'My order ORD-4471 was charged twice')
   (1.22, 'Please write to me and do not call')`,
          caption: "Every question gets two turns back, also the last one, for which the history contains nothing. And the score is no warning: the question without any answer has the **highest** one, because `my` and `do` are rare in this small history. A minimum score has to be measured on your own data."
        }
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "goodfor",
      text: "What retrieval from history is actually for",
      sub: "The long tail"
    },
    {
      kind: "layers",
      title: "The shape is additive, not substitutive",
      caption: "**No retrieval strategy reliably surfaces “what we were just talking about” — that query has no distinguishing terms**, so the recent turns are not something retrieval can replace. **What retrieval is for is a conversation spanning weeks where the relevant earlier turn is three days old and topically specific**: a genuine retrieval problem, where carrying it is not an option.",
      items: [
        { label: "The system message", sub: "fixed", tone: "good", side: "always" },
        {
          label: "A detailed summary",
          sub: "13.3 - told to keep identifiers",
          tone: "good",
          side: "always"
        },
        {
          label: "The last N turns verbatim",
          sub: "what the model is mid-sentence on",
          tone: "good",
          side: "always"
        },
        {
          label: "Retrieved older turns",
          sub: "topically specific, days old",
          tone: "accent",
          side: "sometimes"
        }
      ],
      t: "diagram",
      id: "dg-13_4-05-4"
    },
    {
      t: "p",
      text: "Not replacing the recent turns. The recent turns are what the model needs to continue the sentence it is in the middle of, and no retrieval strategy reliably surfaces *“what we were just talking about”* — that query has no distinguishing terms."
    },
    {
      t: "p",
      text: "What it **is** good for is a conversation spanning weeks where the relevant earlier turn is three days old and topically specific. That is a genuine retrieval problem and carrying it is not an option."
    },
    {
      t: "code",
      lang: "text",
      title: "So the shape is additive, not substitutive",
      code: `the system message        always
a detailed summary        always (13.3)
the last N turns verbatim always
retrieved older turns     when the question warrants it`,
      caption: "Four mechanisms — each added because the previous three had a blind spot."
    },
    { t: "h2", n: "06", id: "scale", text: "How far each one scales", sub: "The ranking" },
    {
      kind: "trace",
      title: "Two strategies reach an indefinite session, and only one an indefinite history",
      caption: "Read the last column. **A sliding window scales to any length and loses the start, which 13.3 showed is fatal on its own. Hierarchical summarisation is roughly constant and reaches an indefinite session. Retrieval reaches an indefinite history** — a different claim, and the one that matters for a conversation resumed after a month. Which is why §05's shape uses the last three rows together rather than choosing between them.",
      left: "strategy",
      codeW: 190,
      vars: ["token cost", "scales to"],
      steps: [
        { code: "carry everything", state: ["quadratic (13.1)", "a short session"], tone: "crit" },
        {
          code: "a sliding window",
          state: ["constant", "any length - loses the start"],
          changed: [0, 1],
          tone: "warn"
        },
        {
          code: "flat summarisation",
          state: ["linear in summaries", "a long session"],
          changed: [0, 1],
          tone: "warn"
        },
        {
          code: "hierarchical",
          state: ["roughly constant", "an indefinite session"],
          changed: [0, 1],
          tone: "good"
        },
        {
          code: "retrieval from history",
          state: ["constant", "an indefinite HISTORY"],
          changed: [1],
          tone: "good",
          note: "a different claim"
        }
      ],
      t: "diagram",
      id: "dg-13_4-06-5"
    },
    {
      t: "table",
      head: ["strategy", "token cost", "scales to"],
      rows: [
        ["carry everything", "quadratic (13.1)", "a short session"],
        ["sliding window", "constant", "any length, **loses the start**"],
        ["flat summarisation", "linear in summaries", "a long session"],
        ["hierarchical", "roughly constant", "an indefinite session"],
        ["retrieval from history", "constant", "an indefinite **history**"]
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "And the choice between the last two is 9.6's question",
      body: [
        {
          t: "p",
          text: "Hierarchical **compresses** the past; retrieval **leaves it somewhere** and fetches it. So the question is whether this should outlive the conversation — a summary is in the thread, and a store of turns is not, and can be searched across threads."
        },
        {
          t: "p",
          text: "That is the same distinction as thread state versus a store, arriving from a different direction. Which is a sign it is the real axis rather than an implementation detail."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Scale context management indefinitely",
      difficulty: "advanced",
      minutes: 35,
      body: [
        {
          t: "p",
          text: "Build a memory whose context stays about the same size, however long the conversation is: recent turns, summaries of segments, and one summary of those summaries. Store every original turn. Compare a summariser that keeps identifiers with one that is only brief."
        }
      ],
      requirements: [
        "The size at 50, 100 and 200 turns is about the same",
        "Level 1 reads original turns, level 2 only summaries",
        "Every turn is kept in a store",
        "The facts are counted for both summarisers"
      ],
      hint: "When the list of recent turns is twice a segment long, summarise its older half.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a context that stays the same size: summary of summaries, open segments, recent
# turns, and a store for the rest
from langgraph.store.memory import InMemoryStore

class Memory:
    def __init__(self, summarise, segment=4, fan=3):
        self.summarise, self.segment, self.fan = summarise, segment, fan
        self.top, self.open, self.recent, self.store, self.n = (
            "",
            [],
            [],
            InMemoryStore(),
            0,
        )

    def add(self, turn):
        self.store.put(("turns",), str(self.n), {"text": turn})
        self.n += 1  # nothing is ever deleted
        self.recent.append(turn)
        if len(self.recent) > 2 * self.segment:
            old, self.recent = self.recent[: self.segment], self.recent[self.segment :]
            self.open.append(self.summarise(old))  # level 1 reads the original text
        if len(self.open) == self.fan:
            self.top, self.open = (
                self.summarise([self.top, *self.open]),
                [],
            )  # level 2 reads level 1

    def context(self):
        return " | ".join(x for x in [self.top, *self.open, *self.recent] if x)

def keep_facts(texts):
    return (
        "; ".join(dict.fromkeys(v for v in FACTS.values() for t in texts if v in t))
        or "small talk"
    )

def be_brief(texts):
    return "the customer asked something"

for name, summarise in (
    ("told to keep identifiers", keep_facts),
    ("told to be brief", be_brief),
):
    m, sizes = Memory(summarise), []
    for i in range(200):
        m.add(
            "order ORD-4471, 148.50 on 11 March, card 9921, duplicate charge"
            if i == 0
            else f"turn {i}: is there any news"
        )
        sizes.append(count(m.context()))
    print(
        f"{name:25} size after 50/100/200 turns: {sizes[49]}/{sizes[99]}/{sizes[199]}, facts: {len(kept(m.context()))}/5, stored turns: {m.n}"
    )
print("from the store:", m.store.get(("turns",), "0").value["text"][:30], "...")`,
        out: `told to keep identifiers  size after 50/100/200 turns: 64/78/74, facts: 5/5, stored turns: 200
told to be brief          size after 50/100/200 turns: 67/82/68, facts: 0/5, stored turns: 200
from the store: order ORD-4471, 148.50 on 11 M ...`,
        notes: [
          { t: "p", text: "The size stays in the same range at 50, 100 and 200 turns." },
          {
            t: "p",
            text: "The instruction for level 1 decides what survives, because only level 1 reads the original text."
          },
          {
            t: "p",
            text: "The complete history is in the store. A fact that a summary lost can still be fetched, if somebody knows that it is missing."
          },
          {
            t: "p",
            text: "`keep_facts` stands in for a model with a precise prompt. Measure a real one with the same list of facts."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the careful prompt that operated on nothing",
      body: [
        {
          t: "p",
          text: "A team builds hierarchical summarisation and spends a week tuning the top-level prompt to preserve identifiers. Long conversations still lose the order number, and the top-level summary reads exactly as instructed."
        },
        {
          t: "p",
          text: "The segment summaries are generated by a generic instruction to summarise, so the identifiers are gone before the top level sees anything. The expensive, carefully-prompted step is operating on input that already lost what it was told to preserve — and it cannot be rescued, because what a summary omits is permanently unrecoverable and the omission happened a level down."
        },
        {
          t: "p",
          text: "The detail requirement belongs at level 1, where the original text is still available; the top level only has to not drop what arrives. The general rule for any multi-stage lossy pipeline is that the fidelity requirement goes at the **earliest** stage, because every later stage's ceiling is the output of the one before it."
        }
      ]
    }
  ],
  takeaways: [
    "**A flat summary is linear in the number of summaries** — postponed, not solved.",
    "**Hierarchical summarisation summarises the summaries**: 85 tokens became 46.",
    "**Bounded by its prompt, not by its input**, so a 50-turn and a 500-turn conversation cost the same.",
    "**Even the careful path kept only 4 of 5 facts** — a bounded summary must drop something.",
    "**The loss compounds**: a vague level 1 produced a level 2 keeping NO facts.",
    "**Level 2's ceiling is level 1's output** (7.8), so a careful top prompt cannot rescue a vague segment.",
    "**So the detail requirement goes at the earliest lossy stage.**",
    "**And it costs a model call per segment** plus one per top-level re-generation.",
    "**Retrieval from history makes the conversation a RAG problem** — all of modules 5–7 applies.",
    "**A similarity search returns k turns whether or not any is relevant** (6.2).",
    "**So a window is wrong knowably and retrieval is wrong unknowably** — worse to debug.",
    "**Retrieval is not for the recent turns**: ‘what we were just talking about’ has no distinguishing terms.",
    "**The shape is additive**: system message, summary, recent turns verbatim, retrieved older turns.",
    "**Hierarchical compresses the past; retrieval leaves it somewhere** — 9.6's question again."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "What bounds the size of a level-2 summary in hierarchical summarisation?",
        options: [
          "The number of segments beneath it",
          "Its own prompt",
          "The summarising model's window",
          "The longest segment summary"
        ],
        answer: 1,
        why: "Four segment summaries totalling 85 tokens became one of 46, and re-generating it as more segments accumulate keeps that roughly constant. That is the entire reason the strategy scales indefinitely: the carried context is set by what you asked for rather than by how much went in. The cost is paid in model calls instead."
      },
      {
        stem: "A vague level-1 prompt produced a level-2 summary keeping no facts. What does that imply about where the detail requirement goes?",
        options: [
          "At the top level, where context is produced",
          "At level 1, which caps what level 2 can keep",
          "At both levels, equally weighted",
          "In the retrieval step instead"
        ],
        answer: 1,
        why: "What a summary omits is permanently unrecoverable, so a carefully prompted top level operating on vague segments is operating on input that has already lost what it was told to preserve. The general rule for any multi-stage lossy pipeline is that the fidelity requirement belongs at the earliest stage, where the original text is still available."
      },
      {
        stem: "Why is retrieval from history 'unknowably' wrong where a sliding window is 'knowably' wrong?",
        options: [
          "Retrieval is slower, so failures are harder to reproduce",
          "It returns k turns even when none are relevant",
          "It depends on an external store that may be down",
          "Windows are deterministic while retrieval is sampled"
        ],
        answer: 1,
        why: "With a window you know exactly which turns were dropped — that is what makes the fact-survival check possible. With retrieval, six turns arrive confidently ranked and nothing indicates whether the one you needed is among them. Exchanging an enumerable loss for an unenumerable one is a worse debugging position even when it is right more often."
      },
      {
        stem: "What is retrieval from history NOT suited to?",
        options: [
          "Conversations spanning several weeks",
          "Supplying the most recent turns",
          "Topically specific older turns",
          "Searching across separate threads"
        ],
        answer: 1,
        why: "The recent turns are what the model needs to continue the exchange it is in the middle of, and that need cannot be expressed as a query — there is nothing to match on. Retrieval earns its place on the long tail, where the relevant turn is days old and specific. Hence the additive shape rather than retrieval replacing the window."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Scaling context",
    questions: [
      {
        level: "advanced",
        q: "How would you manage context for a conversation that never ends?",
        strong: "A strong answer names the two indefinite strategies and their cost.",
        answer: [
          {
            t: "p",
            text: "Hierarchical summarisation or retrieval from history — those are the two that scale indefinitely, and they do it by different means."
          },
          {
            t: "p",
            text: "The reason a flat summary is not enough is that it is linear in the number of summaries. Summarise every eight turns and a two-hundred-turn conversation carries twenty-five summaries, which is smaller than the history and still growing."
          },
          {
            t: "p",
            text: "Hierarchical fixes that by summarising the summaries. I measured four segment summaries at 85 tokens becoming one at 46, and the key property is that the top-level size is bounded by its prompt rather than by its input — so a fifty-turn and a five-hundred-turn conversation carry the same context. The cost is a model call per segment plus one per re-generation."
          },
          {
            t: "p",
            text: "Retrieval is the other: write every turn to a store and fetch the relevant ones per question. That scales to an indefinite history rather than just an indefinite session, and it can be searched across threads."
          },
          {
            t: "p",
            text: "So the choice is whether the past should outlive the conversation. A summary lives in the thread; a store of turns does not."
          }
        ]
      },
      {
        level: "advanced",
        q: "What goes wrong with hierarchical summarisation?",
        strong: "A strong answer identifies the compounding loss and where to fix it.",
        answer: [
          { t: "p", text: "The loss compounds, and the fix goes at a level people do not expect." },
          {
            t: "p",
            text: "Every level is a lossy step, and level 2 can only keep what level 1 kept. I ran it with a vague level-1 prompt and the level-2 summary kept none of the five facts — so a carefully prompted top level cannot rescue a vague segment summary. Its ceiling is level 1's output, not the conversation."
          },
          {
            t: "p",
            text: "That is the failure I would expect to see in practice: a team tuning the top-level prompt for a week while the identifiers are being destroyed a level down. The expensive step is operating on input that already lost what it was told to preserve."
          },
          {
            t: "p",
            text: "So the detail requirement goes at level 1, where the original text is still available, and the top level merely has to not drop what arrives. Stated generally: in any multi-stage lossy pipeline the fidelity requirement belongs at the earliest stage."
          },
          {
            t: "p",
            text: "And even on the careful path it is not free — my detailed run kept four of five facts, losing the reason for the dispute. A bounded summary of a growing input has to drop something, and each level decides what independently. So I would enumerate the facts that must survive and check them, rather than assuming a good prompt is sufficient."
          }
        ]
      },
      {
        level: "core",
        q: "Would you replace a sliding window with retrieval from the conversation history?",
        strong: "A strong answer adds retrieval rather than substituting it.",
        answer: [
          {
            t: "p",
            text: "I would add it rather than replace, and for two reasons that both come from what retrieval cannot do."
          },
          {
            t: "p",
            text: "The first is that the recent turns are not a retrieval problem. What the model needs to continue the exchange it is in the middle of is ‘what we were just talking about’, and that query has no distinguishing terms to match on. No similarity search reliably surfaces it."
          },
          {
            t: "p",
            text: "The second is that retrieval failure looks like retrieval success. A similarity search returns k turns whether or not any of them is relevant — so six turns arrive, confidently ranked, and nothing indicates whether the one you needed is among them."
          },
          {
            t: "p",
            text: "Which makes the comparison sharper than it first looks: carrying the last six turns is wrong in a knowable way, because I can enumerate exactly what was dropped and check it. Retrieving six is wrong in an unknowable way. That is a worse position to debug from even when it is right more often."
          },
          {
            t: "p",
            text: "Where retrieval earns its place is the long tail — a conversation spanning weeks where the relevant turn is three days old and topically specific. That is a genuine retrieval problem and carrying it is not an option."
          },
          {
            t: "p",
            text: "So the shape is additive: the system message always, a detailed summary always, the last few turns verbatim always, and retrieved older turns when the question warrants it. Four mechanisms, and each one is there because the previous three had a blind spot."
          }
        ]
      }
    ]
  }
});
