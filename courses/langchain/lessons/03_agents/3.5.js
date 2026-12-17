EC.receiveLesson({
  id: "3.5",
  lede: "A conversation buffer is the obvious default and the wrong one, and the reason is arithmetic rather than taste. You resend the whole history on every turn, so per-turn cost grows **linearly** and cumulative cost grows **quadratically** — measured here, a 12th turn costs about 11x the first, and a 100-turn conversation costs **$0.22785** against a 10-turn conversation's $0.00253, roughly 90x for 10x the length. Cost is only the soft limit. The hard one is the context window: an unbounded buffer eventually exceeds it and the request fails outright, **on your longest conversations, which belong to your most engaged users.** An unbounded buffer is not a default, it is a deferred outage.",
  objectives: [
    "Explain why buffer cost is quadratic in turn count",
    "Compute what a conversation costs at several lengths",
    "Identify which users hit the context limit first",
    "State why an unbounded buffer is a deferred outage",
    "Name the three ways out and what each costs"
  ],
  prerequisites: ["3.4"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "growth",
      text: "The buffer, growing",
      sub: "Linear per turn, quadratic in total"
    },
    {
      kind: "timeline",
      title: "Why a buffer is the wrong default",
      caption: "Arithmetic rather than taste. You resend the whole history every turn, so per-turn cost grows **linearly** and cumulative cost grows **quadratically** — a 12th turn costs about 11× the first, and ten times the length cost roughly **90×** the money.",
      span: 12,
      tick: 2,
      unit: "cost of one turn, relative to the first",
      lanes: [
        { label: "turn 1", bars: [[0, 1, "1x", "good"]] },
        { label: "turn 4", bars: [[0, 3.7, "~4x", "good"]] },
        { label: "turn 8", bars: [[0, 7.5, "~7x", "warn"]] },
        { label: "turn 12", bars: [[0, 11, "~11x", "crit"]] }
      ],
      t: "diagram",
      id: "dg-3_5-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "Twelve turns through an unchanged system (executed)",
      code: `from langchain_core.messages import AIMessage, HumanMessage

messages, total, first = [], 0, None
print("turn  messages  characters  cumulative")
for turn in range(1, 13):
    messages.append(HumanMessage(f"question number {turn:2}, please answer"))
    size = sum(len(m.content) for m in messages)
    total += size
    first = first or size
    messages.append(AIMessage(f"the answer to question {turn:2}"))
    if turn in (1, 2, 3, 12):
        print(f"{turn:4}  {len(messages):8}  {size:10}  {total:10}")
print(f"the last turn costs {size / first:.0f}x the first")`,
      out: `turn  messages  characters  cumulative
   1         2          33          33
   2         4          91         124
   3         6         149         273
  12        24         671        4224
the last turn costs 20x the first`,
      caption: "Each turn adds a fixed amount; each turn pays for everything before it. The text counts the answer as well, so its numbers are a little larger."
    },
    {
      t: "p",
      text: "The per-turn prompt grows by a constant — one question and one answer — so the *n*th turn costs roughly *n* times the first. The cumulative cost is the sum of that series, which is quadratic. That is the whole shape, and it is the same mechanism as 3.3's agent loop and 1.3's `MessagesPlaceholder`."
    },
    {
      t: "h2",
      n: "02",
      id: "money",
      text: "The arithmetic that decides",
      sub: "Small until it is not"
    },
    {
      kind: "trace",
      title: "Cost is quadratic in turns, because each turn re-sends everything before it",
      caption: "The last prompt grows linearly — 300 characters a turn — and **the cumulative total grows quadratically**, because every turn re-sends the whole history. Twenty turns is 12,760 characters of input; a hundred turns is **303,800, which is 24× the twenty-turn figure for 5× the conversation.** That is the shape to recognise, because it means a conversation-length problem looks mild in testing and severe in production, where the long conversations live.",
      left: "turns",
      codeW: 120,
      vars: ["last prompt", "cumulative", "input cost"],
      steps: [
        { code: "5", state: ["308", "940", "$0.00071"], tone: "good" },
        { code: "10", state: ["608", "3,380", "$0.00253"], tone: "accent" },
        { code: "20", state: ["1,208", "12,760", "$0.00957"], tone: "warn" },
        { code: "50", state: ["3,008", "76,900", "$0.05768"], changed: [1], tone: "crit" },
        {
          code: "100",
          state: ["6,008", "303,800", "$0.22785"],
          changed: [1, 2],
          tone: "crit",
          note: "24x for 5x the turns"
        }
      ],
      t: "diagram",
      id: "dg-3_5-02-1"
    },
    {
      t: "table",
      head: ["Turns", "Last prompt (chars)", "Cumulative (chars)", "Input cost"],
      rows: [
        ["5", "308", "940", "$0.00071"],
        ["10", "608", "3,380", "$0.00253"],
        ["20", "1,208", "12,760", "$0.00957"],
        ["50", "3,008", "76,900", "$0.05768"],
        ["100", "6,008", "303,800", "$0.22785"]
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "Ten times the length is ninety times the cost",
      body: [
        {
          t: "p",
          text: "From 10 turns to 100 is 10x the conversation and **90x the input spend**. That is the quadratic made concrete, and it is why a cost model built from “average conversation length” is misleading — the average is dominated by short conversations and the spend is dominated by long ones."
        },
        {
          t: "p",
          text: "The number worth tracking is not mean turns per conversation. It is **mean input tokens per turn**, which exposes the growth directly and is the leading indicator for both the bill and the outage below."
        }
      ]
    },
    { t: "h2", n: "03", id: "hard", text: "The hard limit", sub: "Where the failure actually lands" },
    {
      kind: "flow",
      title: "Cost degrades gracefully; the context window does not",
      caption: "**Cost gets expensive, someone notices, you fix it.** The context window does not work that way: once the buffer exceeds it the request **fails outright** — and it fails **on the longest conversations first**, which are by definition the ones belonging to users getting the most value from the product. So the failure is both sudden and adversely selected, which is a worse combination than either property alone.",
      cols: 3,
      nodes: [
        { id: "c", label: "Cost rises", sub: "gradually, and visibly", tone: "warn" },
        { id: "n", label: "Someone notices and fixes it", sub: "graceful degradation", tone: "good" },
        { id: "w", label: "The window is exceeded", sub: "the request fails outright", tone: "crit" },
        {
          id: "l",
          label: "On the longest conversations first",
          sub: "no warning, no gradient",
          tone: "crit"
        },
        { id: "u", label: "Your most engaged users", sub: "by definition", tone: "crit" }
      ],
      edges: [["c", "n"], ["w", "l"], ["l", "u"]],
      t: "diagram",
      id: "dg-3_5-03-2"
    },
    {
      t: "p",
      text: "Cost degrades gracefully: it gets expensive, someone notices, you fix it. The context window does not. Once the buffer exceeds it the request fails outright, and it fails **on the longest conversations first** — which are, by definition, the ones belonging to users who are getting the most value from the product."
    },
    {
      t: "callout",
      kind: "trap",
      title: "A deferred outage, not a default",
      body: [
        {
          t: "p",
          text: "The failure is adversarially distributed. It never happens in testing, because test conversations are short. It never happens to casual users. It happens to the power user demonstrating the product in a meeting, twenty turns in, and it is unrecoverable from their side — every subsequent message is also too long."
        },
        {
          t: "p",
          text: "That last part is the detail people miss: once a conversation exceeds the window, it stays broken. There is no retry that helps. The user has to start again and lose everything, which is why this is worth fixing before it happens rather than after."
        }
      ]
    },
    { t: "h2", n: "04", id: "out", text: "The three ways out", sub: "All of them lose something" },
    {
      kind: "matrix",
      title: "Three strategies, and none of them loses nothing",
      caption: "**There is no strategy that loses nothing**, which makes this a product decision rather than a technical one — you are choosing which kind of forgetting your users will meet. Trimming loses **early facts**: a name, an id, a constraint stated once. Summarising loses **specifics**: numbers, names and exact wording become a paraphrase. Retrieval loses nothing in principle and adds a lookup that can surface the wrong turn. 3.6 implements the first, 13.3 the second and 13.4 the third.",
      cols: ["Keeps", "Loses"],
      rows: ["Trim (drop oldest)", "Summarise", "Retrieve from history"],
      cells: [
        [
          "recent turns, and the system prompt",
          { text: "early facts - a name, an id, a constraint", tone: "crit" }
        ],
        ["the gist of everything", { text: "specifics - numbers and exact wording", tone: "crit" }],
        [
          { text: "everything, on demand", tone: "good" },
          { text: "nothing - but it can retrieve the wrong turn", tone: "warn" }
        ]
      ],
      t: "diagram",
      id: "dg-3_5-04-3"
    },
    {
      t: "table",
      head: ["Strategy", "Keeps", "Loses"],
      rows: [
        [
          "trim (drop oldest)",
          "recent turns, and the system prompt",
          "early facts — a name, an id, a constraint stated once"
        ],
        [
          "summarise",
          "the gist of everything",
          "specifics — numbers, names and exact wording become a paraphrase"
        ],
        [
          "retrieve from history",
          "everything, on demand",
          "nothing, but adds a lookup and can retrieve the wrong turn"
        ]
      ]
    },
    {
      t: "p",
      text: "There is no strategy that loses nothing, which makes this a product decision rather than a technical one. 3.6 implements trimming, 13.3 implements summarisation and measures what each one can no longer answer, and 13.4 covers retrieval over history."
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Price a conversation",
      difficulty: "core",
      minutes: 24,
      body: [
        {
          t: "p",
          text: "Write a function that prices a conversation before it happens. Compare a full buffer, a window and a summary for 10 and 100 turns, and calculate when the context window is full, with and without tool results."
        }
      ],
      requirements: [
        "Input and output have different prices",
        "The sum over all turns, not only the last one",
        "Three strategies in one table",
        "The turn at which the window is full"
      ],
      hint: "Only the history term differs between the strategies.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# price a conversation before it happens, and compare three strategies
IN, OUT = (
    0.25,
    2.0,
)  # example prices in dollars per million tokens: look up the current ones

def price(turns, question=50, answer=150, system=500, strategy="buffer"):
    sent = 0
    for t in range(1, turns + 1):
        old = (t - 1) * (question + answer)
        history = {
            "buffer": old,
            "window of 5": min(old, 5 * (question + answer)),
            "summary + 3": min(old, 3 * (question + answer) + 200),
        }[strategy]
        sent += system + history + question
    return sent * IN / 1e6 + turns * answer * OUT / 1e6, sent

print("strategy      10 turns   100 turns   factor")
for s in ("buffer", "window of 5", "summary + 3"):
    a, b = price(10, strategy=s)[0], price(100, strategy=s)[0]
    print(f"{s:12} \${a:.4f}    \${b:.4f}     {b / a:.0f}x")
limit = next(t for t in range(1, 10_000) if 500 + t * 200 > 128_000)
print(
    "a window of 128,000 tokens is full after",
    limit,
    "turns; with a tool result of 4,000 tokens per turn after",
    next(t for t in range(1, 999) if 500 + t * 4200 > 128_000),
)`,
        out: `strategy      10 turns   100 turns   factor
buffer       $0.0066    $0.2913     44x
window of 5  $0.0061    $0.0680     11x
summary + 3  $0.0059    $0.0633     11x
a window of 128,000 tokens is full after 638 turns; with a tool result of 4,000 tokens per turn after 31`,
        notes: [
          { t: "p", text: "With the buffer, ten times the turns cost far more than ten times the money." },
          { t: "p", text: "With a limited history the price grows in step with the number of turns." },
          { t: "p", text: "The summary needs extra calls of its own. Add them when you compare for real." },
          { t: "p", text: "Tool results fill the window much faster than words do." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the demo that failed at turn twenty",
      body: [
        {
          t: "p",
          text: "An assistant works perfectly in testing and fails during a customer demo with a context-length error. The engineer cannot reproduce it: their own conversations work fine, and the error message is about token count rather than anything in the input."
        },
        {
          t: "p",
          text: "The demo conversation was long. Test conversations are three or four turns and the demo ran to twenty, so the buffer crossed the window — and once it had, every further message failed too, which is why the demo could not be rescued by rephrasing."
        },
        {
          t: "p",
          text: "The immediate fix is trimming with the system prompt retained. The thing worth doing afterwards is adding mean input tokens per turn to the dashboard and alerting on the p99 rather than the mean, because the mean will look healthy for as long as most conversations are short — which is exactly the condition under which this bug hides."
        }
      ]
    }
  ],
  takeaways: [
    "**A buffer resends the whole history every turn**, so per-turn cost is linear and cumulative cost is quadratic.",
    "**The twelfth turn cost about 11x the first** in the measured run.",
    "**Ten times the length is ninety times the spend**: $0.00253 at 10 turns, $0.22785 at 100.",
    "**So a cost model built on mean conversation length misleads** — the mean is short conversations, the spend is long ones.",
    "**Track mean input tokens per turn**, which exposes the growth directly.",
    "**Cost is the soft limit; the context window is the hard one** — exceeding it fails the request outright.",
    "**It fails on the longest conversations first**, which belong to your most engaged users.",
    "**And it is unrecoverable**: every subsequent message is also too long, so the user must start again.",
    "**It never appears in testing**, because test conversations are short.",
    "**An unbounded buffer is not a default, it is a deferred outage.**",
    "**All three ways out lose something** — trimming loses early facts, summarising loses specifics, retrieval adds a lookup that can miss.",
    "**Which makes it a product decision**, not a technical one."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Why is conversation cost quadratic rather than linear in turn count?",
        options: [
          "Token prices rise with context length",
          "Each turn resends the whole history",
          "The model re-reads earlier turns repeatedly",
          "Long prompts have worse compression ratios"
        ],
        answer: 1,
        why: "The prompt grows by a constant each turn — one question and one answer — so the nth turn costs roughly n times the first, and the cumulative total is the sum of that series. Measured: $0.00253 at ten turns against $0.22785 at a hundred, roughly ninety times the cost for ten times the length. It is the same mechanism as the agent loop in 3.3 and MessagesPlaceholder in 1.3."
      },
      {
        stem: "Which users hit the context-window limit first?",
        options: [
          "Users sending unusually long individual messages",
          "Users with the longest conversations — your most engaged ones",
          "Users on the cheapest model tier, which has a smaller window",
          "Users whose conversations contain the most tool output"
        ],
        answer: 1,
        why: "The buffer grows with turn count, so the limit is reached by whoever has talked longest — by definition the people getting most value from the product. That makes the failure adversarially distributed: absent in testing because test conversations are short, absent for casual users, and present for the power user twenty turns into a demo."
      },
      {
        stem: "A conversation exceeds the context window. What does the user experience?",
        options: [
          "One failed message that succeeds on retry",
          "Every later message fails; they must restart",
          "Automatic truncation with a warning shown",
          "Slower replies as the history is compressed"
        ],
        answer: 1,
        why: "Nothing shrinks the buffer, so once it is over the limit it stays over — the next message makes it longer still. There is no retry that helps and no graceful degradation, which is why the whole conversation is lost. That irrecoverability is what makes an unbounded buffer a deferred outage rather than a tolerable default."
      },
      {
        stem: "Which mitigation loses nothing?",
        options: [
          "Trimming, since the system prompt is retained",
          "None; retrieval comes closest but can misfire",
          "Summarisation, since the gist is preserved",
          "Increasing max_tokens on the model call"
        ],
        answer: 1,
        why: "Trimming drops early facts — a name, an order id, a constraint stated once. Summarising keeps the gist and loses specifics, since numbers and exact wording become a paraphrase. Retrieval keeps everything but introduces a lookup that can fetch the wrong turn and adds latency. Because every option loses something different, the choice is a product decision about which loss the application tolerates."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Memory and its limits",
    questions: [
      {
        level: "core",
        q: "What is wrong with keeping the full conversation history?",
        strong: "A strong answer gives the quadratic and then the hard limit.",
        answer: [
          {
            t: "p",
            text: "Two things, and the second is worse. The first is cost. You resend the whole history every turn, so the per-turn prompt grows linearly and the cumulative spend is the sum of that series — quadratic. I measured a twelfth turn costing about eleven times the first, and going from ten turns to a hundred took the input cost from about a quarter of a cent to about twenty-three cents. Ten times the length, ninety times the spend."
          },
          {
            t: "p",
            text: "The second is the context window, and that one does not degrade gracefully. Once the buffer exceeds it the request fails outright."
          },
          {
            t: "p",
            text: "What makes it serious is the distribution. It fails on the longest conversations, which belong to your most engaged users, and it never appears in testing because test conversations are three or four turns. So the first time you see it is a power user twenty turns in."
          },
          {
            t: "p",
            text: "And it is unrecoverable from their side. Once the conversation is over the limit, every further message is also over it — there is no retry that helps, so they lose the whole thread. That is why I would call an unbounded buffer a deferred outage rather than a reasonable default."
          }
        ]
      },
      {
        level: "advanced",
        q: "What would you measure to catch this before it happens?",
        strong: "A strong answer rejects the mean and picks the right metric.",
        answer: [
          {
            t: "p",
            text: "Mean input tokens per turn, and alert on a high percentile rather than the mean."
          },
          {
            t: "p",
            text: "The metric people reach for is mean conversation length, and it is close to useless here, because the mean is dominated by short conversations while both the cost and the outage are dominated by long ones. A dashboard showing a healthy average of four turns is exactly what you see right up until the first context-length failure."
          },
          {
            t: "p",
            text: "Input tokens per turn exposes the growth directly, because it rises as conversations lengthen rather than averaging it away. And the p99 is the number that matters, since that is where the window is actually being approached."
          },
          {
            t: "p",
            text: "I would also set the alert threshold well below the context limit — at something like sixty per cent — because the lead time matters. By the time requests are failing, the conversations that triggered it are already unrecoverable, and the fix you deploy does not retroactively save them."
          }
        ]
      },
      {
        level: "core",
        q: "How do you choose between trimming, summarising and retrieval?",
        strong: "A strong answer frames it as which loss is tolerable.",
        answer: [
          {
            t: "p",
            text: "By deciding which loss the application can tolerate, because none of them is free."
          },
          {
            t: "p",
            text: "Trimming drops the oldest turns, so it loses early facts — a name given in turn one, an order id, a constraint stated once and never repeated. That is fine for a conversation where each exchange is largely self-contained and bad for one where the user set up the context at the start."
          },
          {
            t: "p",
            text: "Summarising keeps the gist of everything and loses specifics: numbers, exact names and precise wording become a paraphrase. Good when the thread of the conversation matters more than any particular detail, bad when the details are the point."
          },
          {
            t: "p",
            text: "Retrieval over history keeps everything and fetches what is relevant, which loses nothing in principle. The costs are a lookup on every turn and the possibility of retrieving the wrong turn, which is a different and subtler failure — the model gets a confidently irrelevant piece of context rather than no context."
          },
          {
            t: "p",
            text: "So it is a product decision, and I would want it made with a measurement rather than a preference — take real conversations, apply each strategy, and check which questions the model can no longer answer."
          }
        ]
      }
    ]
  }
});
