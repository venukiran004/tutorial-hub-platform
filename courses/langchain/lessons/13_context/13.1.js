EC.receiveLesson({
  id: "13.1",
  lede: "Each turn's prompt contains every previous turn, so the cost of a conversation is the **sum of the prefixes** rather than its final length — and measured, a 40-turn conversation has **sent 21.6× its own final size**. That is the number that governs the bill and it is not the number anyone looks at. The same mechanism produced 9.5's quadratic storage, so the two costs have one cause. And three things degrade as history grows, at different points: cost rises from the **first** turn, quality degrades in the middle (7.3), and the context window is a **cliff** — so the decision is forced by the one that announces itself and should be made because of the one that does not.",
  objectives: [
    "Measure where the tokens go in an agent turn",
    "Show that conversation cost is quadratic in turns",
    "Separate the three pressures and say which announces itself",
    "Compute the available history budget as arithmetic",
    "State what context engineering is deciding"
  ],
  prerequisites: ["7.3", "9.5"],
  blocks: [
    { t: "h2", n: "01", id: "where", text: "Where the tokens go", sub: "In one agent turn" },
    {
      kind: "trace",
      title: "Three components are fixed and one grows",
      caption: "The system prompt and the tool descriptions are **a fixed cost per turn** (11.3), and the question is paid once. **So every strategy in this module is about the 86%** — which is also why 11.3's advice to keep the tool list short matters less than it sounds for a long conversation: trimming 53 tokens of tool descriptions is worth a fraction of what trimming the history is.",
      left: "component",
      codeW: 190,
      vars: ["tokens", "share", "grows?"],
      steps: [
        { code: "the system prompt", state: ["13", "2.3%", "no"], tone: "good" },
        { code: "the tool descriptions", state: ["53", "9.3%", "no"], changed: [0, 1], tone: "good" },
        { code: "the question", state: ["13", "2.3%", "paid once"], changed: [0, 1, 2], tone: "good" },
        {
          code: "the conversation history",
          state: ["489", "86.0%", "every turn"],
          changed: [0, 1, 2],
          tone: "crit",
          note: "the only one"
        }
      ],
      t: "diagram",
      id: "dg-13_1-01-1"
    },
    {
      t: "code",
      lang: "text",
      title: "Four components (recorded earlier)",
      code: `component                   tokens    share
the system prompt           13        2.3%
the tool descriptions       53        9.3%
the question                13        2.3%
the conversation history    489       86.0%
TOTAL                       568`,
      caption: "The history dominates, and it is the only part that **grows**. The tokens were counted with one provider's tokenizer. Another one gives other numbers, and the same picture."
    },
    {
      t: "p",
      text: "The system prompt and the tool descriptions are a fixed cost per turn (11.3), and the question is paid once. So every strategy in this module is about the 86% — which is also why 11.3's advice to keep the tool list short matters less than it sounds for a long conversation."
    },
    { t: "h2", n: "02", id: "quadratic", text: "The quadratic growth", sub: "The sum of the prefixes" },
    {
      kind: "timeline",
      title: "A conversation costs the sum of its prefixes",
      caption: "Cumulative tokens sent divided by the final prompt size, measured. At 40 turns the conversation has sent **21.6×** its own final length — which is not the number anyone quotes.",
      span: 22,
      tick: 2,
      unit: "cumulative tokens ÷ final prompt",
      lanes: [
        { label: "1 turn", bars: [[0, 1, "1.0x", "good"]] },
        { label: "5 turns", bars: [[0, 3.7, "3.7x", "good"]] },
        { label: "10 turns", bars: [[0, 6.4, "6.4x", "accent"]] },
        { label: "20 turns", bars: [[0, 11.6, "11.6x", "warn"]] },
        { label: "40 turns", bars: [[0, 21.6, "21.6x", "crit"]] }
      ],
      t: "diagram",
      id: "dg-13_1-02-0"
    },
    {
      t: "code",
      lang: "python",
      title: "The sum of the prefixes (executed)",
      code: `fixed, per_turn = (
    122,
    49,
)  # measured for this agent: system prompt, tools and question; one turn

def prompt(turn):
    return fixed + per_turn * turn

def sent(turns):
    return sum(prompt(t) for t in range(1, turns + 1))

print("turns  final prompt  sent in total  ratio")
for n in (1, 2, 5, 10, 20, 40):
    print(f"{n:5} {prompt(n):13} {sent(n):14} {sent(n) / prompt(n):5.1f}x")`,
      out: `turns  final prompt  sent in total  ratio
    1           171            171   1.0x
    2           220            391   1.8x
    5           367           1345   3.7x
   10           612           3915   6.4x
   20          1102          12730  11.6x
   40          2082          45060  21.6x`,
      caption: "At 40 turns the conversation has sent **21.6×** its own final length."
    },
    {
      t: "code",
      lang: "python",
      title: "Measure your own agent, from the messages (executed)",
      code: `from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langchain_core.messages.utils import count_tokens_approximately as count
from langchain_core.tools import tool
from langgraph.checkpoint.memory import InMemorySaver
from langchain.agents import create_agent
from fake import FakeChatModel

@tool
def get_order(order_id: str) -> str:
    """Look up one order by its id."""
    return "shipped"

model = FakeChatModel(
    ["I have noted that. A colleague from the payments team looks at it today."]
)
agent = create_agent(
    model,
    [get_order],
    system_prompt="You are a support agent.",
    checkpointer=InMemorySaver(),
)
cfg = {"configurable": {"thread_id": "1"}}
for turn in range(1, 21):
    agent.invoke(
        {
            "messages": [
                HumanMessage(
                    f"Message {turn}: the charge on my card is still there, please check."
                )
            ]
        },
        cfg,
    )

sizes = [count(m) for m in model.seen]  # every prompt that was sent
print(
    "first prompt",
    sizes[0],
    "| last prompt",
    sizes[-1],
    "| all prompts",
    sum(sizes),
    f"| ratio {sum(sizes) / sizes[-1]:.1f}x",
)
last = model.seen[-1]
print(
    "share of the history:",
    f"{count(last[1:-1]) / (count(last) + count([], tools=[get_order])):.0%}",
)`,
      out: `first prompt 31 | last prompt 867 | all prompts 8980 | ratio 10.4x
share of the history: 91%`,
      caption: "`count_tokens_approximately` divides characters by four. That is good enough to see the shape. For the bill use `usage_metadata` of the answers, which comes from the provider."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Not the number anyone looks at",
      body: [
        {
          t: "p",
          text: "The final prompt is 2,082 tokens, which sounds manageable. The conversation has sent 45,060, and that is what the bill reflects — so reasoning about cost from the context size understates it by an order of magnitude."
        },
        {
          t: "p",
          text: "9.5 found the same shape in storage: the message list grows with every turn, and each turn writes it again. So storage is quadratic too. The two costs have **one cause**, which means one fix addresses both."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "three",
      text: "Three pressures, at different points",
      sub: "And only one announces itself"
    },
    {
      kind: "flow",
      title: "Forced by the third, and it should be decided because of the first",
      caption: "**Cost rises from the first turn with no threshold — it is always happening. Latency rises gradually. The window is a cliff: it works, then it fails.** So **a team that waits for the context error has been paying the quadratic cost for however long it took to get there, and the error arrives at the worst moment — on the longest and most valuable conversations.** 7.3's finding sits in between, with quality degrading before the window is reached.",
      cols: 3,
      nodes: [
        { id: "c", label: "Cost: from turn 1, no threshold", sub: "always happening", tone: "crit" },
        { id: "q", label: "Quality: degrades in the middle", sub: "7.3, before any limit", tone: "crit" },
        { id: "w", label: "The window: a cliff", sub: "works, then fails", tone: "warn" },
        {
          id: "f",
          label: "Only the cliff announces itself",
          sub: "so it forces the decision",
          tone: "violet"
        },
        {
          id: "l",
          label: "On the longest, most valuable conversations",
          sub: "the worst moment to find out",
          tone: "crit"
        }
      ],
      edges: [["c", "f"], ["q", "f"], ["w", "f"], ["f", "l"]],
      t: "diagram",
      id: "dg-13_1-03-2"
    },
    {
      t: "ol",
      items: [
        "**Cost** rises quadratically, from the first turn. No threshold — it is always happening.",
        "**Latency** rises with input tokens, gradually.",
        "The **context window** is a cliff — it works, then it fails."
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "Forced by the third, decided because of the first",
      body: [
        {
          t: "p",
          text: "A team that waits for the context error has been paying the quadratic cost for however long it took to get there — and the error arrives at the worst moment, on the longest and most valuable conversations."
        },
        {
          t: "p",
          text: "And 7.3's finding sits in between: the model attends less reliably to the middle of a long context, so **quality degrades before the window is reached**. There are three reasons to manage context and only one of them tells you about itself."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "budget",
      text: "The budget as arithmetic",
      sub: "A fixed number of tokens"
    },
    {
      kind: "trace",
      title: "The budget is a fixed number of tokens, reached by subtraction",
      caption: "**The reserve is 7.3's point: a budget without it fails at generation time** — the prompt fits and there is no room left to answer. And note what the last rows say about this corpus: **the turns are small, so even 40 turns fits an 8K window, which means the cost problem bites long before the window does.** A conversation carrying pasted logs or raw tool results reverses that completely.",
      left: "line",
      codeW: 190,
      vars: ["tokens", "remaining for history"],
      steps: [
        { code: "the window", state: ["8192", "8192"], tone: "accent" },
        {
          code: "reserve for the answer",
          state: ["-1000", "7192"],
          changed: [1],
          tone: "violet",
          note: "7.3 - or it fails at generation"
        },
        { code: "system + tools", state: ["-66", "7126"], changed: [1], tone: "good" },
        { code: "the question", state: ["-13", "7113"], changed: [1], tone: "good" },
        {
          code: "40 turns of history",
          state: ["2082", "FITS"],
          changed: [0, 1],
          tone: "warn",
          note: "cost bites first"
        }
      ],
      t: "diagram",
      id: "dg-13_1-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "An 8,192 window with 1,000 reserved (executed)",
      code: `window, reserve, system_and_tools, question = 8192, 1000, 66, 13
available = window - reserve - system_and_tools - question
print("available for history:", available)
for turns in (5, 10, 20, 40, 150):
    print(
        f"{turns:3} turns = {prompt(turns):5} tokens  {'fits' if prompt(turns) <= available else 'DOES NOT FIT'}"
    )`,
      out: `available for history: 7113
  5 turns =   367 tokens  fits
 10 turns =   612 tokens  fits
 20 turns =  1102 tokens  fits
 40 turns =  2082 tokens  fits
150 turns =  7472 tokens  DOES NOT FIT`,
      caption: "The reserve is 7.3's point: a budget without it fails at generation time."
    },
    {
      t: "callout",
      kind: "mental",
      title: "Which tokens, not how many",
      body: [
        {
          t: "p",
          text: "The available history is a fixed number of tokens, and the strategies in 13.2 to 13.5 are all ways of deciding **which** tokens they are. That is the whole of context engineering stated as one sentence."
        },
        {
          t: "p",
          text: "Note also that this corpus's turns are small, so even 40 turns fits an 8K window — the cost problem bites long before the window does, which is exactly the point of the previous section. A conversation with pasted logs or tool results reverses that."
        }
      ]
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Measure the context budget",
      difficulty: "core",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "Write a budget report for one request: tokens per component and what is still free. Then calculate how much a conversation sends in total, with the full history and with a history that is capped."
        }
      ],
      requirements: [
        "Four components: system, tools, question, history",
        "A reserve for the answer",
        "The total over all turns and not only the last prompt",
        "The saving of a cap at 10, 40 and 100 turns"
      ],
      hint: "Each request carries everything before it. So the total is a sum over all turns.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a budget report for one request, and the effect of a constant history on the bill
def report(messages, tools, window=8192, reserve=1000):
    parts = {
        "system": count([m for m in messages if m.type == "system"]),
        "tools": count([], tools=tools),
        "question": count(messages[-1:]),
        "history": count([m for m in messages[:-1] if m.type != "system"]),
    }
    used = sum(parts.values())
    return parts, window - reserve - used

parts, left = report(model.seen[-1], [get_order])
print(parts, "| still free:", left)

def total(turns, cap=None):  # cap: the history never gets longer than this
    return sum(fixed + min(per_turn * t, cap or 10**9) for t in range(1, turns + 1))

for turns in (10, 40, 100):
    print(
        f"{turns:3} turns: everything {total(turns):7}, history capped at 500 tokens {total(turns, 500):6}, saved {1 - total(turns, 500) / total(turns):.0%}"
    )`,
        out: `{'system': 11, 'tools': 50, 'question': 20, 'history': 836} | still free: 6275
 10 turns: everything    3915, history capped at 500 tokens   3915, saved 0%
 40 turns: everything   45060, history capped at 500 tokens  22575, saved 50%
100 turns: everything  259650, history capped at 500 tokens  59895, saved 77%`,
        notes: [
          { t: "p", text: "Only the history grows. The other three parts are the same on every turn." },
          {
            t: "p",
            text: "With a cap the total grows in a straight line, and the saving gets larger with every turn."
          },
          {
            t: "p",
            text: "A cached prompt prefix lowers the price of a repeated token, but the number of tokens stays the same."
          },
          {
            t: "p",
            text: "Cost rises from the first turn and says nothing. The window says something, but at the worst moment."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the bill nobody could explain",
      body: [
        {
          t: "p",
          text: "A support assistant's token spend is four times the team's estimate. The estimate was built from average conversation length times a per-conversation prompt size, which matched what they saw in traces of individual requests."
        },
        {
          t: "p",
          text: "They priced the final prompt rather than the sum of the prefixes. A twenty-turn conversation sends roughly 11.6 times its final length, so an estimate based on the last request of each conversation understates the total by that factor — and the error grows with conversation length, so the longest and most engaged sessions are the most underestimated."
        },
        {
          t: "p",
          text: "The estimate that works is cumulative: for each conversation, sum the input tokens across every request rather than measuring one. And the fix is the same one that addresses the storage cost, because both come from carrying the whole history forward — which is what makes context management a cost project rather than a context-window project."
        }
      ]
    }
  ],
  takeaways: [
    "**The history was 86% of one turn's prompt**, and the only component that grows.",
    "**The system prompt and tool descriptions are a fixed per-turn cost** (11.3).",
    "**A conversation's cost is the sum of the prefixes**, not its final length.",
    "**At 40 turns it had sent 45,060 tokens against a 2,082-token final prompt** — 21.6x.",
    "**Which is not the number anyone looks at**, so cost estimates from context size understate it.",
    "**9.5's quadratic storage has the same cause**, so one fix addresses both.",
    "**Three pressures**: cost from turn one, quality in the middle (7.3), and the window as a cliff.",
    "**Only the cliff announces itself.**",
    "**So the decision is forced by the window and should be made because of the cost.**",
    "**And quality degrades before the window is reached**, which nothing reports.",
    "**The budget is arithmetic**: window − output reserve − fixed costs − question.",
    "**The output reserve is not optional** — without it the failure is at generation time (7.3).",
    "**Context engineering is deciding which tokens the available history is**, not how many.",
    "**Price conversations cumulatively**, summing input tokens across every request."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A 40-turn conversation has a final prompt of 2,082 tokens and has sent 45,060. Why?",
        options: [
          "Tool descriptions are repeated inefficiently",
          "Each prompt contains every previous turn",
          "The checkpointer re-sends state on each call",
          "Retries inflated the total count"
        ],
        answer: 1,
        why: "Every request carries the whole history up to that point, so the conversation's cost is a sum over growing prompts rather than the size of the last one — a ratio of 21.6x here. Estimating cost from the context size therefore understates it by roughly an order of magnitude, and the error grows with conversation length."
      },
      {
        stem: "Which of the three pressures from a growing history announces itself?",
        options: [
          "Cost, because the bill rises",
          "The context window, a cliff",
          "Quality, as answers degrade",
          "Latency, as requests slow down"
        ],
        answer: 1,
        why: "Cost rises from the first turn with no threshold, and quality degrades gradually in the middle of a long context with nothing reporting it. Only the window produces an error, and it arrives on the longest and most valuable conversations. So the decision is forced by the pressure that is least informative about when it should have been made."
      },
      {
        stem: "Why does the context budget need an explicit output reserve?",
        options: [
          "Providers count output against the input limit",
          "The answer must fit too, or it fails late",
          "Reserves stop the model truncating mid-sentence",
          "The reserve holds the tool descriptions"
        ],
        answer: 1,
        why: "Filling the window with context leaves nothing for the response, so the request is accepted and then fails or truncates once generation starts — after every input token has been billed. The failure is also load-dependent, appearing only when the model wants to produce a long answer, which correlates with the hardest questions."
      },
      {
        stem: "What is context engineering deciding, stated precisely?",
        options: [
          "How many tokens to send per call",
          "Which tokens fill the fixed budget",
          "Whether to use a larger-window model",
          "How often to run summarisation"
        ],
        answer: 1,
        why: "The available history is a fixed number of tokens once you subtract the output reserve, the system prompt, the tool descriptions and the question. Every strategy — windowing, summarising, compressing, retrieving — is a different answer to which tokens occupy that space. Framing it as 'how many' misses that the amount is already determined."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "The context budget",
    questions: [
      {
        level: "core",
        q: "How would you estimate the token cost of a conversational agent?",
        strong: "A strong answer prices the sum of the prefixes.",
        answer: [
          {
            t: "p",
            text: "Cumulatively, summing the input tokens across every request in a conversation rather than measuring one request — because each turn carries the whole history up to that point."
          },
          {
            t: "p",
            text: "I measured a forty-turn conversation with a final prompt of about 2,000 tokens having sent 45,000 in total, a ratio of 21.6. So pricing from the context size understates it by roughly an order of magnitude, and the error grows with conversation length — which means the longest and most engaged sessions are the most underestimated."
          },
          {
            t: "p",
            text: "I would also break one turn into components, because that tells me where the growth is. In mine the history was 86% of the prompt, with the system message and tool descriptions as a fixed per-turn cost. So the strategies worth having all target that 86%."
          },
          {
            t: "p",
            text: "And the same mechanism produces a storage cost: a checkpointer writes the growing message list again on every turn, so persistence is quadratic for the same reason. Which means that trimming or summarising the list addresses both."
          }
        ]
      },
      {
        level: "advanced",
        q: "When should you start managing context?",
        strong: "A strong answer separates the three pressures.",
        answer: [
          {
            t: "p",
            text: "Before the context window becomes an issue, because the window is the last of three pressures to arrive and the only one that tells you about itself."
          },
          {
            t: "p",
            text: "Cost rises quadratically from the first turn with no threshold — it is always happening. Latency rises gradually with input size. And the window is a cliff: it works, and then it fails, typically on the longest and most valuable conversations."
          },
          {
            t: "p",
            text: "So a team that waits for the context error has been paying the quadratic cost for however long it took to get there. The decision is forced by the window and should be made because of the cost."
          },
          {
            t: "p",
            text: "There is a third pressure in between that is worth naming because nothing reports it: models attend less reliably to the middle of a long context, so quality degrades before the window is reached. That one is invisible — no error, no metric, just slightly worse answers on the longest conversations."
          },
          {
            t: "p",
            text: "So my trigger would be a token threshold at 60 to 70 percent of the available history budget, which is enough room for the summarisation call itself and for one more turn arriving while it runs."
          }
        ]
      },
      {
        level: "core",
        q: "A team says their context window is fine, so they do not need context management. What do you say?",
        strong: "A strong answer separates the three pressures and names the invisible one.",
        answer: [
          {
            t: "p",
            text: "That the window is the last of three pressures to arrive and the only one that would have told them, so ‘the window is fine’ is consistent with two problems already happening."
          },
          {
            t: "p",
            text: "The first is cost, and it rises from the first turn with no threshold. I measured a forty-turn conversation having sent 45,000 tokens against a final prompt of 2,000 — so if they are pricing from the context size, their estimate is out by roughly an order of magnitude, and the error grows with conversation length."
          },
          {
            t: "p",
            text: "The second is quality, and it is the one nothing reports. Models attend less reliably to the middle of a long context, so answers degrade before the window is reached — no error, no metric, just slightly worse responses on the longest and most engaged conversations."
          },
          {
            t: "p",
            text: "There is also a storage version of the same cost if they are checkpointing, because every checkpoint holds the full history to that point. That one shows up as a bill rather than a failure too."
          },
          {
            t: "p",
            text: "So I would not argue about the window. I would ask them to measure cumulative input tokens per conversation, which takes an afternoon, and let the number decide — that is the pressure that is already costing them and the one a window check cannot see."
          }
        ]
      }
    ]
  }
});
