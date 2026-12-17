EC.receiveLesson({
  id: "13.2",
  lede: "Three trigger conditions, and they fire at different times. A **turn count** is a proxy for the thing that matters and a bad one: a short turn measured **2 tokens** and a long one **51**, a **25.5×** ratio — so *“every 10 turns”* means 20 tokens or 510 depending on the conversation. A **token count** tracks the window and the cost directly, and it must fire well below the limit, because the summarisation call needs the history as **input** — a trigger at 100% is a trigger that fires when summarising is no longer possible. **Semantic drift** matches the intent most closely and is the hardest to measure, because 5.4 showed an embedding measures similarity rather than relevance.",
  objectives: [
    "Compare token-count and turn-count triggers",
    "Explain why a turn count is a bad proxy",
    "Say where a token trigger should fire and why not at the limit",
    "Describe semantic drift and why it is hard to measure",
    "Give a practical recommendation"
  ],
  prerequisites: ["13.1", "5.4"],
  blocks: [
    { t: "h2", n: "01", id: "three", text: "Three triggers", sub: "Firing at different times" },
    {
      kind: "compare",
      title: "Three triggers, and why tokens win",
      caption: "The turn count is a proxy measured in a unit that varied **25.5×** between a short turn and a long one. Drift matches the intent best and is the hardest to measure, so tokens are the practical default.",
      columns: [
        {
          title: "token count",
          tone: "good",
          items: [
            "tracks the window and the cost directly",
            "cannot be fooled by turn size",
            "must fire at 60-70% of available history",
            "because summarising needs the history as INPUT",
            "the practical default"
          ]
        },
        {
          title: "turn count",
          tone: "crit",
          items: [
            "a proxy for the thing that matters",
            "a short turn was 2 tokens, a long one 51",
            "so 'every 10 turns' means 20 tokens or 510",
            "fires too early on chat, too late on logs",
            "keep only as a backstop for one huge turn"
          ]
        },
        {
          title: "semantic drift",
          tone: "warn",
          items: [
            "asks the RIGHT question: is the old history still relevant",
            "embed the first N turns against the last N",
            "but an embedding measures similarity, not relevance (5.4)",
            "two turns about one order look dissimilar",
            "so it drops the turn holding the order id"
          ]
        }
      ],
      t: "diagram",
      id: "dg-13_2-01-0"
    },
    {
      t: "dl",
      items: [
        ["**token count**", "summarise when the history exceeds N tokens"],
        ["**turn count**", "summarise every N turns"],
        ["**semantic drift**", "summarise when the topic has moved on"]
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "turns",
      text: "Why a turn count is a bad proxy",
      sub: "Turns differ by 25×"
    },
    {
      kind: "trace",
      title: "A turn is not a unit of anything",
      caption: "**So “every 10 turns” can mean 20 tokens or 510, depending on the conversation — and it fires at the wrong time in both directions: too early on a chatty exchange of “ok” and “thanks”, where summarising costs more than it saves, and too late on one with pasted logs, where ten turns has already exceeded the budget.** It is a proxy for the thing that matters, measured in a unit that varies by 25×.",
      left: "measurement",
      codeW: 190,
      vars: ["tokens", "what 10 turns means"],
      steps: [
        { code: "a short turn", state: ["2", "20 tokens"], tone: "good" },
        { code: "a long turn", state: ["51", "510 tokens"], changed: [0, 1], tone: "crit" },
        {
          code: "ratio",
          state: ["25.5x", "the same trigger"],
          changed: [0, 1],
          tone: "violet",
          note: "too early, or too late"
        }
      ],
      t: "diagram",
      id: "dg-13_2-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Two turns from the same conversation (executed)",
      code: `from langchain_core.messages import AIMessage, HumanMessage
from langchain_core.messages.utils import count_tokens_approximately

def count(messages):
    return count_tokens_approximately(messages, extra_tokens_per_message=0)

short = [HumanMessage("ok"), AIMessage("Noted.")]
long = [
    HumanMessage(
        "Here is the log: "
        + "ERROR payment gateway timeout after 30000 ms, retrying; " * 3
    ),
    AIMessage("Thank you, that helps. I pass it on."),
]
print("a short turn:", count(short), "tokens | a long turn:", count(long), "tokens")
print("ten turns are between", count(short * 10), "and", count(long * 10), "tokens")`,
      out: `a short turn: 6 tokens | a long turn: 60 tokens
ten turns are between 60 and 600 tokens`,
      caption: "A turn is not a unit of anything. With the tokenizer used for this lesson's other numbers the two turns had 2 and 51 tokens."
    },
    {
      t: "callout",
      kind: "insight",
      title: "It fires at the wrong time in both directions",
      body: [
        {
          t: "p",
          text: "Too early on a chatty conversation of *“ok”* and *“thanks”*, where ten turns is a few dozen tokens and summarising costs more than it saves. Too late on one with pasted logs, where ten turns has already exceeded the budget."
        },
        {
          t: "p",
          text: "And it is the **token** count that the window and the cost both depend on (13.1). So a turn trigger is a proxy for the thing that matters, measured in a unit that varies by a factor of 25."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "where",
      text: "Where a token trigger should fire",
      sub: "Not at the window"
    },
    {
      kind: "trace",
      title: "A trigger at 100% fires when summarising is no longer possible",
      caption: "**The summarisation call needs the history as input, so it needs the history to still fit — you have filled the window and the operation that would free it requires room you no longer have.** 60 to 70 percent is the practical range: it leaves space for the summarisation call **and for one more turn arriving while it runs**, which in a conversational system it will.",
      left: "trigger at",
      codeW: 150,
      vars: ["tokens", "room to summarise?", "room for one more turn?"],
      steps: [
        { code: "50% of available", state: ["3521", "yes", "yes"], tone: "good" },
        {
          code: "70% of available",
          state: ["4929", "yes", "yes"],
          changed: [0],
          tone: "good",
          note: "the practical range"
        },
        { code: "90% of available", state: ["6338", "barely", "no"], changed: [0, 1, 2], tone: "warn" },
        {
          code: "100% of available",
          state: ["7042", "NO", "no"],
          changed: [0, 1],
          tone: "crit",
          note: "unusable"
        }
      ],
      t: "diagram",
      id: "dg-13_2-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "Thresholds as a fraction of available history (executed)",
      code: `available, one_turn, prompt_of_the_summary, summary = 7042, 49, 150, 400
for share in (0.5, 0.7, 0.9, 1.0):
    at = int(available * share)
    room = available - at - prompt_of_the_summary - summary - one_turn
    print(
        f"trigger at {share:4.0%} = {at} tokens, room left while summarising: {room:5}  {'ok' if room > 0 else 'TOO LATE'}"
    )`,
      out: `trigger at  50% = 3521 tokens, room left while summarising:  2922  ok
trigger at  70% = 4929 tokens, room left while summarising:  1514  ok
trigger at  90% = 6337 tokens, room left while summarising:   106  ok
trigger at 100% = 7042 tokens, room left while summarising:  -599  TOO LATE`,
      caption: "The summary call needs the history, its own instruction, and room for the summary."
    },
    {
      t: "callout",
      kind: "trap",
      title: "The summarisation call needs the history as input",
      body: [
        {
          t: "p",
          text: "So it needs the history to **still fit**. A trigger at 100% fires exactly when summarising is no longer possible — you have filled the window and the operation that would free it requires room you no longer have."
        },
        {
          t: "p",
          text: "60 to 70 percent is the practical range: it leaves room for the summarisation call and for one more turn arriving while it runs, which in a conversational system it will."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "drift",
      text: "Semantic drift",
      sub: "The trigger that matches the intent"
    },
    {
      kind: "flow",
      title: "The trigger that matches the intent, and the hardest to measure",
      caption: "The real question is not *“is the history long”* but *“is the old history still relevant”* — and **a conversation that changed topic can drop its early turns entirely, while one still on the original question cannot.** But 5.4's warning applies directly: **an embedding measures similarity, not relevance, so two turns about different aspects of the same order look dissimilar — and dropping the early ones loses the order id**, which 13.3 measures as the failure that destroys the conversation.",
      cols: 3,
      nodes: [
        {
          id: "s",
          label: "Embed the first N and the last N",
          sub: "low similarity = moved on",
          tone: "accent"
        },
        { id: "m", label: "It matches the actual intent", sub: "relevance, not length", tone: "good" },
        {
          id: "w",
          label: "But 5.4: similarity is not relevance",
          sub: "same order, different aspects",
          tone: "crit"
        },
        {
          id: "d",
          label: "So it can license dropping the order id",
          sub: "13.3's fatal case",
          tone: "crit"
        },
        {
          id: "t",
          label: "Hence a token count as the default",
          sub: "a proxy, but a measurable one",
          tone: "violet"
        }
      ],
      edges: [["s", "m"], ["m", "w"], ["w", "d"], ["d", "t"]],
      t: "diagram",
      id: "dg-13_2-04-3"
    },
    {
      t: "p",
      text: "The real question is not *“is the history long”* but *“is the old history still relevant”*. A conversation that changed topic can drop its early turns entirely; one still on the original question cannot."
    },
    {
      t: "code",
      lang: "text",
      title: "The shape",
      code: `embed the first N turns, embed the last N turns, and compare.
low similarity = the conversation has moved on.`,
      caption: "Measuring it needs embeddings, so this is the shape rather than a measurement."
    },
    {
      t: "callout",
      kind: "warn",
      title: "And 5.4's warning applies directly",
      body: [
        {
          t: "p",
          text: "An embedding measures **similarity**, not relevance. Two turns about different aspects of the same order will look dissimilar — and dropping the early ones loses the order id, which 13.3 measures as the failure that destroys the conversation."
        },
        {
          t: "p",
          text: "So drift is the trigger that matches the intent and the hardest to measure reliably, which is why a token count is the practical default despite being a proxy."
        }
      ]
    },
    { t: "h2", n: "05", id: "recommend", text: "The recommendation", sub: "Two triggers" },
    {
      kind: "flow",
      title: "Two triggers, and the thing to measure afterwards is neither of them",
      caption: "A **token** trigger at 60–70% as the primary, because it tracks cost and the window directly and cannot be fooled by turn size — **plus a hard cap on turns as a backstop, because one enormous turn can exceed the budget in a single step before a percentage trigger has evaluated.** Then the measurement: **whether the summarised conversation can still answer what the full one could. A trigger that fires at the right time and a summary that destroys the subject is the worse outcome, because it is harder to notice.**",
      cols: 3,
      nodes: [
        { id: "t", label: "Primary: tokens at 60-70%", sub: "cannot be fooled by turn size", tone: "good" },
        { id: "c", label: "Backstop: a hard turn cap", sub: "one enormous turn", tone: "good" },
        { id: "b", label: "Which a percentage cannot catch", sub: "it exceeds in one step", tone: "warn" },
        {
          id: "m",
          label: "Then measure answerability",
          sub: "13.3's check, not the trigger",
          tone: "violet"
        },
        {
          id: "w",
          label: "Firing late is the better failure",
          sub: "a destroyed summary hides",
          tone: "crit"
        }
      ],
      edges: [["t", "c"], ["c", "b"], ["t", "m"], ["m", "w"]],
      t: "diagram",
      id: "dg-13_2-05-4"
    },
    {
      t: "p",
      text: "A **token** trigger at 60–70% of the available history budget as the primary. It tracks the cost and the window directly, and it cannot be fooled by turn size."
    },
    {
      t: "code",
      lang: "python",
      title: "The trigger as middleware (executed)",
      code: `from langchain.agents import create_agent
from langchain.agents.middleware import SummarizationMiddleware
from langgraph.checkpoint.memory import InMemorySaver
from fake import FakeChatModel

chat = FakeChatModel(
    ["Understood, I am looking into it and will report back here shortly."]
)
summariser = FakeChatModel(
    [
        "Order ORD-4471, 148.50 charged twice on 11 March, card ending 9921. Reversal requested."
    ]
)
agent = create_agent(
    chat,
    [],
    checkpointer=InMemorySaver(),
    middleware=[
        SummarizationMiddleware(
            model=summariser,
            trigger=[("tokens", 300), ("messages", 40)],  # either one is enough
            keep=("messages", 4),
        )
    ],
)
cfg = {"configurable": {"thread_id": "1"}}
for turn in range(1, 13):
    before = len(summariser.seen)
    agent.invoke(
        {
            "messages": [
                HumanMessage(
                    f"Update {turn}: I still see the second charge on my statement, what happens now?"
                )
            ]
        },
        cfg,
    )
    print(
        f"turn {turn:2}: prompt of {count_tokens_approximately(chat.seen[-1]):3} tokens",
        "<- summarised first" if len(summariser.seen) > before else "",
    )
print(chat.seen[-1][0].content)`,
      out: `turn  1: prompt of  23 tokens 
turn  2: prompt of  68 tokens 
turn  3: prompt of 113 tokens 
turn  4: prompt of 158 tokens 
turn  5: prompt of 203 tokens 
turn  6: prompt of 248 tokens 
turn  7: prompt of 293 tokens 
turn  8: prompt of 128 tokens <- summarised first
turn  9: prompt of 173 tokens 
turn 10: prompt of 218 tokens 
turn 11: prompt of 263 tokens 
turn 12: prompt of 128 tokens <- summarised first
Here is a summary of the conversation to date:

Order ORD-4471, 148.50 charged twice on 11 March, card ending 9921. Reversal requested.`,
      caption: "`trigger` takes one condition or a list, and `keep` says what stays word for word. `(\"fraction\", 0.7)` works as well, but only for a model whose profile contains its window size."
    },
    {
      t: "p",
      text: "Plus a **hard cap on turns** as a backstop, because a pathological case — one enormous turn — can exceed the budget in a single step before a percentage trigger has evaluated."
    },
    {
      t: "callout",
      kind: "good",
      title: "And the thing to measure afterwards is not the trigger",
      body: [
        {
          t: "p",
          text: "It is whether the summarised conversation can still answer the questions the full one could — which is 13.3's measurement, and the one a token count cannot give you."
        },
        {
          t: "p",
          text: "A trigger that fires at the right time and a summary that destroys the subject of the conversation is a worse outcome than firing late, because it is harder to notice."
        }
      ]
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Choose a summarisation trigger",
      difficulty: "core",
      minutes: 28,
      body: [
        {
          t: "p",
          text: "Write a trigger with a token limit and a message limit that returns the **reason** why it fired. Try it on a chatty conversation and on one with pasted logs. Then check that the summary still contains the facts."
        }
      ],
      requirements: [
        "A token limit as a share of the **available** history",
        "A message limit as a backstop",
        "The reason is returned",
        "A check which facts the summary lost"
      ],
      hint: "Return a string or `None`. The caller can use it as a condition and write it into the log.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a trigger that explains itself, and the check that matters afterwards
def should_summarise(messages, available, share=0.7, max_messages=60):
    tokens = count_tokens_approximately(messages)
    if tokens > available * share:
        return f"{tokens} tokens, limit {int(available * share)}"
    if len(messages) > max_messages:
        return f"{len(messages)} messages, limit {max_messages}"
    return None

cases = {
    "chatty": short * 25,
    "pasted logs": long * 12,
    "very chatty": short * 40,
    "normal": long * 2,
}
for name, messages in cases.items():
    print(
        f"{name:12} {len(messages):3} messages -> {should_summarise(messages, available=900) or 'wait'}"
    )

must_survive = {
    "order": "ORD-4471",
    "amount": "148.50",
    "card": "9921",
    "reason": "charged twice",
}
text = chat.seen[-1][0].content
print("lost facts:", [k for k, v in must_survive.items() if v not in text])`,
        out: `chatty        50 messages -> wait
pasted logs   24 messages -> 792 tokens, limit 630
very chatty   80 messages -> 80 messages, limit 60
normal         4 messages -> wait
lost facts: []`,
        notes: [
          { t: "p", text: "The token limit finds the conversation with pasted logs after 24 messages." },
          {
            t: "p",
            text: "The message limit is a backstop. It keeps very long chatty threads from growing without end."
          },
          { t: "p", text: "The trigger returns its reason. That makes a log line useful." },
          {
            t: "p",
            text: "Neither trigger says whether the summary is good. The list of facts does (13.3)."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the summariser that never fired",
      body: [
        {
          t: "p",
          text: "A team sets a summarisation trigger at 90% of the model's context window. In production, long conversations fail with context errors anyway — the summariser raises before it can produce anything."
        },
        {
          t: "p",
          text: "At 90% of the window there is not enough room left for the summarisation call, which needs the entire history as its input plus space for the summary it produces. The trigger fires correctly and the operation it triggers cannot run, so the conversation proceeds to the hard limit and fails."
        },
        {
          t: "p",
          text: "The threshold has to be a fraction of the **available history** rather than of the window, and low enough that the summarisation request fits comfortably — 60 to 70 percent in practice. The transferable point is that a trigger for an operation must leave room for the operation: a cleanup that needs resources cannot be scheduled for the moment the resources run out."
        }
      ]
    }
  ],
  takeaways: [
    "**Three triggers**: token count, turn count, semantic drift — firing at different times.",
    "**A short turn was 2 tokens and a long one 51** — a 25.5x ratio.",
    "**So a turn is not a unit of anything**, and ‘every 10 turns’ means 20 tokens or 510.",
    "**It fires too early on a chatty conversation and too late on one with logs.**",
    "**The window and the cost both depend on the token count**, so a turn trigger is a bad proxy.",
    "**A token trigger must fire well below the limit**, because summarising needs the history as input.",
    "**A 100% trigger fires when summarising is no longer possible.**",
    "**60–70% of available history** leaves room for the call and one more turn.",
    "**Semantic drift matches the intent** — is the old history still relevant, not is it long.",
    "**And it is hardest to measure**: an embedding measures similarity, not relevance (5.4).",
    "**Two turns about the same order can look dissimilar**, and dropping them loses the order id.",
    "**So a token trigger is the practical default** despite being a proxy.",
    "**Plus a hard turn cap as a backstop**, for one enormous turn.",
    "**And measure the facts afterwards, not the trigger** — 13.3's check."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Why is a turn-count summarisation trigger a poor choice?",
        options: [
          "Turns are hard to count reliably",
          "Turn sizes vary 25x, so it misfires",
          "It requires storing a turn count",
          "It cannot combine with other triggers"
        ],
        answer: 1,
        why: "A conversation of acknowledgements reaches ten turns in a few dozen tokens, where summarising costs more than it saves; one with pasted logs exceeds the budget well before ten. Since the window and the cost both depend on tokens rather than turns, a turn count is a proxy measured in a unit that varies by a factor of 25."
      },
      {
        stem: "Why can a summarisation trigger not fire at 100% of the available history?",
        options: [
          "Providers reject requests that fill the window",
          "The summariser needs the history to still fit",
          "The trigger check itself consumes tokens",
          "Reducers need headroom in order to merge"
        ],
        answer: 1,
        why: "The operation that frees space requires space: the summariser must read the whole history and write a summary. Triggering at the limit means triggering at the moment the fix becomes impossible, so the conversation proceeds to the hard failure anyway. A cleanup that needs resources cannot be scheduled for when the resources run out."
      },
      {
        stem: "Why is semantic drift the hardest trigger to use despite matching the intent best?",
        options: [
          "Embeddings are too costly to compute per turn",
          "Similarity is not relevance across subtopics",
          "Drift cannot be computed incrementally",
          "It needs a labelled set of topic changes"
        ],
        answer: 1,
        why: "The intent is right — the question is whether the old history is still relevant, not whether it is long. But two turns about different aspects of the same order score as dissimilar, so a drift trigger would fire and drop the turn containing the order id. That is the measured failure that destroys the subject of the conversation."
      },
      {
        stem: "After the trigger fires and the summary is produced, what should you measure?",
        options: [
          "The token count of the resulting context",
          "Whether it still answers what the full one could",
          "The latency of the summarisation call",
          "How often the trigger fires per conversation"
        ],
        answer: 1,
        why: "A token count confirms the context shrank and says nothing about whether the summary destroyed the subject. A trigger that fires at exactly the right moment and a summary that drops every identifier is worse than firing late, because the token metric looks healthy. The check is to list the facts, apply the strategy, and see which survive."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "When to summarise",
    questions: [
      {
        level: "core",
        q: "What triggers summarisation in a conversational agent?",
        strong: "A strong answer picks tokens and explains the threshold.",
        answer: [
          {
            t: "p",
            text: "A token count at 60 to 70 percent of the available history budget, with a hard turn cap as a backstop."
          },
          {
            t: "p",
            text: "Tokens rather than turns because turn size varies enormously — I measured a short turn at 2 tokens and a long one at 51, a factor of 25. So 'every ten turns' means twenty tokens on a conversation of acknowledgements and five hundred on one with pasted logs, and it is the token count that the window and the cost both depend on."
          },
          {
            t: "p",
            text: "And well below the limit, because the summarisation call needs the whole history as its input. A trigger at the limit fires at the moment the operation becomes impossible — I have seen a trigger at 90% of the window never successfully produce a summary, because there was no room for the call."
          },
          {
            t: "p",
            text: "The turn cap is for the pathological case: one enormous turn can exceed the budget in a single step before a percentage trigger has had a chance to evaluate."
          }
        ]
      },
      {
        level: "advanced",
        q: "Would you use semantic drift as a trigger?",
        strong: "A strong answer wants it and distrusts the measurement.",
        answer: [
          {
            t: "p",
            text: "It is the trigger I would want and not the one I would ship, because it matches the intent and the measurement is unreliable in a specific way."
          },
          {
            t: "p",
            text: "The intent is right. The real question is not whether the history is long but whether the old history is still relevant — a conversation that changed topic can drop its early turns entirely, and one still on the original question cannot. A token count cannot distinguish those."
          },
          {
            t: "p",
            text: "The measurement would be embedding the first few turns and the last few and comparing. And the problem is that an embedding measures similarity of surface meaning rather than relevance, which I have measured elsewhere giving an irrelevant text a higher score than a genuinely relevant one."
          },
          {
            t: "p",
            text: "Applied here, two turns about different aspects of the same order look dissimilar. So a drift trigger fires, the early turns are dropped, and the order id goes with them — which is exactly the failure I measured destroying the subject of a conversation."
          },
          {
            t: "p",
            text: "So I would use tokens as the trigger and spend the effort on the summary instead. Making the summarisation prompt preserve identifiers is a bigger win than making the trigger cleverer, and it is measurable: list the facts, apply the strategy, check which survive."
          }
        ]
      },
      {
        level: "advanced",
        q: "Your summarisation trigger fires correctly but conversations still fail. Where would you look?",
        strong: "A strong answer checks whether the triggered operation can run.",
        answer: [
          {
            t: "p",
            text: "At whether the operation the trigger fires has room to run, because a correct trigger and a failing operation is the characteristic shape here."
          },
          {
            t: "p",
            text: "The summarisation call needs the entire history as its input plus space for the summary it writes. So a threshold set as a fraction of the model's window — 90% is the one I have seen — fires at the point where that call no longer fits. The trigger is working and the fix is impossible, so the conversation proceeds to the hard limit and fails anyway."
          },
          {
            t: "p",
            text: "The threshold has to be a fraction of the available history rather than of the window, which means subtracting the output reserve, the system prompt and the tool descriptions first. Sixty to seventy percent of that is the practical range, and it leaves room for one more turn arriving while the summarisation call runs — which in a conversational system it will."
          },
          {
            t: "p",
            text: "The other thing I would check is whether one enormous turn is jumping the threshold in a single step. A percentage trigger evaluates between turns, so a pasted log can take the history from 50% to over budget before it has a chance to fire. A hard turn cap as a backstop covers that."
          },
          {
            t: "p",
            text: "The general lesson is that a cleanup which consumes resources cannot be scheduled for the moment the resources run out — which is the same reason a disk-full handler that needs to write a temp file does not work."
          }
        ]
      }
    ]
  }
});
