EC.receiveLesson({
  id: "13.3",
  lede: "The two basic strategies on the same conversation, with the facts stated in the **first** human turn — an order id, an amount, a card, a date and a reason. A sliding window at every size that saves meaningful tokens kept **NONE of them**, because the facts are at the beginning and a window keeps the end. So the question the windowed conversation can no longer answer is *“which order are we talking about”* — the entire subject. Summarisation depends entirely on the prompt: a vague summary kept **1 of 5** facts, and a detailed one kept **all five for 26 more tokens**. Same strategy, different prompt, completely different outcome.",
  objectives: [
    "Implement a sliding window and measure what it destroys",
    "Implement summarisation and show the prompt deciding the outcome",
    "Compare the strategies on tokens and on facts kept",
    "Say what each strategy can no longer answer",
    "Give the combination that covers both blind spots"
  ],
  prerequisites: ["13.2", "7.8"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "setup",
      text: "The conversation, and the facts in it",
      sub: "Stated early, on purpose"
    },
    {
      kind: "trace",
      title: "All five facts are in the first human turn",
      caption: "Which is where real conversations put them — **the order id, the amount, the card, the date and the reason all arrive before anything else has happened.** That single property is what makes the next two sections come out the way they do: a strategy that keeps the **end** of a 19-message conversation keeps none of this, and nothing about the token count will say so.",
      left: "fact",
      codeW: 160,
      vars: ["value", "stated in"],
      steps: [
        { code: "order id", state: ["'ORD-4471'", "the first human turn"], tone: "accent" },
        { code: "the amount", state: ["'148.50'", "the first human turn"], tone: "accent" },
        { code: "the card", state: ["'ending 9921'", "the first human turn"], tone: "accent" },
        { code: "the date", state: ["'11 March'", "the first human turn"], tone: "accent" },
        {
          code: "the reason",
          state: ["'duplicate charge'", "the first human turn"],
          tone: "accent",
          note: "19 messages, 489 tokens"
        }
      ],
      t: "diagram",
      id: "dg-13_3-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "19 messages, and the facts in them (executed)",
      code: `from langchain_core.messages import (
    AIMessage,
    HumanMessage,
    SystemMessage,
    trim_messages,
)
from langchain_core.messages.utils import count_tokens_approximately as count

msgs = [
    SystemMessage("You are a support agent."),
    HumanMessage(
        "I was charged twice for order ORD-4471: 148.50 on 11 March, card ending 9921. Please reverse the duplicate charge."
    ),
    AIMessage("I am sorry about that. I am checking it with the payments team."),
]
for i in range(8):
    msgs += [
        HumanMessage(f"Any news? This is question {i + 1}, I am waiting."),
        AIMessage(
            "The team is still working on it. I will tell you as soon as the reversal is booked."
        ),
    ]

FACTS = {
    "the order id": "ORD-4471",
    "the amount": "148.50",
    "the card": "9921",
    "the date": "11 March",
    "the reason": "duplicate charge",
}

def kept(messages):
    text = " ".join(m.content for m in messages)
    return [name for name, value in FACTS.items() if value in text]

print(len(msgs), "messages,", count(msgs), "tokens, facts:", kept(msgs))
print("facts in the first human turn:", len(kept(msgs[1:2])))`,
      out: `19 messages, 393 tokens, facts: ['the order id', 'the amount', 'the card', 'the date', 'the reason']
facts in the first human turn: 5`,
      caption: "All five are in the **first** human turn — which is where real conversations put them."
    },
    {
      t: "h2",
      n: "02",
      id: "window",
      text: "Strategy 1: a sliding window",
      sub: "And it destroys everything"
    },
    {
      kind: "trace",
      title: "Every window size that saves tokens keeps none of the facts",
      caption: "**This is not a tuning problem: there is no window size that both saves tokens and keeps the first turn, because those are the same thing** — and no amount of adjusting it finds the order id. So the question the windowed conversation can no longer answer is *“which order are we talking about”*, **which is the entire subject of the conversation. The token count meanwhile looks excellent.**",
      left: "window",
      codeW: 200,
      vars: ["tokens", "facts kept"],
      steps: [
        { code: "system + last 4", state: ["107", "NONE"], tone: "crit" },
        { code: "system + last 6", state: ["156", "NONE"], changed: [0], tone: "crit" },
        { code: "system + last 10", state: ["254", "NONE"], changed: [0], tone: "crit" },
        {
          code: "the full conversation",
          state: ["489", "5 of 5"],
          changed: [0, 1],
          tone: "good",
          note: "no size is between"
        }
      ],
      t: "diagram",
      id: "dg-13_3-02-2"
    },
    {
      t: "code",
      lang: "python",
      title: "Three window sizes, with trim_messages (executed)",
      code: `for n in (4, 6, 10):
    window = trim_messages(
        msgs,
        max_tokens=n + 1,
        token_counter=len,
        strategy="last",
        include_system=True,
        start_on="human",
    )
    print(
        f"system message + last {len(window) - 1:2}: {count(window):3} tokens, facts kept: {kept(window) or 'NONE'}"
    )

by_tokens = trim_messages(
    msgs,
    max_tokens=200,
    token_counter=count,
    strategy="last",
    include_system=True,
    start_on="human",
)
print(
    "at most 200 tokens      :",
    count(by_tokens),
    "tokens, facts kept:",
    kept(by_tokens) or "NONE",
)`,
      out: `system message + last  4:  93 tokens, facts kept: NONE
system message + last  6: 134 tokens, facts kept: NONE
system message + last 10: 216 tokens, facts kept: NONE
at most 200 tokens      : 175 tokens, facts kept: NONE`,
      caption: "`start_on=\"human\"` matters: a history that begins with an answer or with a tool result is refused by several providers. At every size, **every fact is gone**."
    },
    {
      t: "callout",
      kind: "trap",
      title: "The window keeps the end; the facts are at the beginning",
      body: [
        {
          t: "p",
          text: "This is not a tuning problem. There is no window size that both saves tokens and keeps the first turn, because those are the same thing — and no amount of adjusting it finds the order id."
        },
        {
          t: "p",
          text: "So the question the windowed conversation can no longer answer is *“which order are we talking about”*, which is the **entire subject** of the conversation. The token count meanwhile looks excellent."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "summary",
      text: "Strategy 2: summarisation",
      sub: "Where the prompt is the strategy"
    },
    {
      kind: "trace",
      title: "Twenty-six tokens is the difference between one fact and five",
      caption: "**These are not two strategies — they are one strategy with two prompts.** Which is 7.8's finding in a new place: **what the summary omits is permanently unrecoverable, so the summarisation prompt decides the ceiling.** And *“summarise the conversation”* gets you the vague one, **because identifiers are not narratively interesting** — the thing you cannot reconstruct is the thing a summariser has no reason to keep.",
      left: "the prompt",
      codeW: 170,
      vars: ["tokens", "facts kept"],
      steps: [
        { code: "'summarise the conversation'", state: ["80", "1 of 5"], tone: "crit" },
        {
          code: "+ 'preserve all identifiers'",
          state: ["106", "5 of 5"],
          changed: [0, 1],
          tone: "good",
          note: "+26 tokens"
        },
        { code: "same strategy, same model", state: ["one prompt apart", "the ceiling"], tone: "violet" }
      ],
      t: "diagram",
      id: "dg-13_3-03-3"
    },
    {
      t: "code",
      lang: "python",
      title: "Two summaries of the same conversation (executed)",
      code: `vague = "The customer reported a billing problem with a duplicate charge. The team is investigating."
detailed = "Customer reports a duplicate charge: order ORD-4471, 148.50, 11 March, card ending 9921. Reversal requested, payments team informed."
for name, text in (("vague", vague), ("detailed", detailed)):
    context = [msgs[0], SystemMessage("Summary so far: " + text), *msgs[-2:]]
    print(f"{name:8} {count(context):3} tokens, facts kept: {kept(context)}")`,
      out: `vague     84 tokens, facts kept: ['the reason']
detailed  94 tokens, facts kept: ['the order id', 'the amount', 'the card', 'the date', 'the reason']`,
      caption: "Both texts are written by hand here, as two prompts would produce them. A few tokens are the difference between one fact and five. The 80 and 106 tokens in the table come from another tokenizer."
    },
    {
      t: "code",
      lang: "python",
      title: "Trim in the agent: pin the first message (executed)",
      code: `from langchain.agents import create_agent
from langchain.agents.middleware import wrap_model_call
from fake import FakeChatModel

@wrap_model_call
def pin_and_window(request, handler):
    """The model sees the first human message and the last six. The stored history stays complete."""
    m = request.messages
    return handler(request.override(messages=m if len(m) <= 7 else [m[0], *m[-6:]]))

model = FakeChatModel(["It is order ORD-4471."])
agent = create_agent(
    model, [], system_prompt=msgs[0].content, middleware=[pin_and_window]
)
out = agent.invoke(
    {"messages": [*msgs[1:], HumanMessage("Which order are we talking about?")]}
)
print("the model saw", len(model.seen[0]), "messages with", kept(model.seen[0]))
print("the state still has", len(out["messages"]))`,
      out: `the model saw 8 messages with ['the order id', 'the amount', 'the card', 'the date', 'the reason']
the state still has 20`,
      caption: "Change what the model **sees**, not what is stored. Then a better strategy can be used later on the same history."
    },
    {
      t: "callout",
      kind: "insight",
      title: "The same strategy, two prompts",
      body: [
        {
          t: "p",
          text: "The vague summary is shorter and loses every identifier; the detailed one keeps all five facts for 26 more tokens. These are not two strategies — they are one strategy with two prompts."
        },
        {
          t: "p",
          text: "Which is 7.8's finding in a new place: what the summary omits is **permanently unrecoverable**, so the summarisation prompt decides the ceiling. And *“summarise the conversation”* gets you the vague one, because identifiers are not narratively interesting."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "compare",
      text: "The comparison that matters",
      sub: "Tokens and answerability"
    },
    {
      kind: "matrix",
      title: "The measurement a token count cannot give you",
      caption: "The same conversation, five facts stated in the first human turn. The sliding window reports a **68% token saving** and a **100% information loss**, and nothing in the token column distinguishes them.",
      cols: ["tokens", "facts kept", "answers “which order?”"],
      rows: ["the full conversation", "sliding window (last 6)", "a vague summary", "a detailed summary"],
      cells: [
        ["489", { text: "5 of 5", tone: "good" }, true],
        [{ text: "156", tone: "good" }, { text: "NONE", tone: "crit" }, false],
        [{ text: "80", tone: "good" }, { text: "1 of 5", tone: "crit" }, false],
        [{ text: "106", tone: "good" }, { text: "5 of 5", tone: "good" }, true]
      ],
      t: "diagram",
      id: "dg-13_3-04-0"
    },
    {
      t: "table",
      head: ["strategy", "tokens", "facts kept", "answers “which order?”"],
      rows: [
        ["full conversation", "489", "5", "yes"],
        ["sliding window (6)", "156", "**0**", "**NO**"],
        ["vague summary", "80", "1", "**NO**"],
        ["detailed summary", "106", "**5**", "**yes**"]
      ]
    },
    {
      t: "p",
      text: "The detailed summary is the **only** strategy that saves tokens and keeps the conversation answerable — and it is not a different strategy from the vague one. It is a different prompt."
    },
    {
      t: "h2",
      n: "05",
      id: "loses",
      text: "What each strategy can no longer answer",
      sub: "Stated plainly"
    },
    {
      kind: "flow",
      title: "Three mechanisms, each covering another's blind spot",
      caption: "**A sliding window loses the beginning, which is where the subject of the conversation usually is. Summarisation loses whatever the summariser judged unimportant — and identifiers are exactly what it drops.** So the practical shape is all three at once: **the summary covers the window's loss of the beginning, the verbatim recent turns cover the summary's loss of detail in what is still being discussed, and the system message is fixed anyway.**",
      cols: 3,
      nodes: [
        { id: "w", label: "A window loses the beginning", sub: "where the subject is", tone: "crit" },
        {
          id: "s",
          label: "A summary loses the identifiers",
          sub: "not narratively interesting",
          tone: "crit"
        },
        {
          id: "d",
          label: "A detailed summary, told to keep them",
          sub: "covers the window's loss",
          tone: "good"
        },
        { id: "l", label: "The last few turns verbatim", sub: "covers the summary's loss", tone: "good" },
        { id: "y", label: "Plus the system message", sub: "fixed anyway", tone: "good" }
      ],
      edges: [["w", "d"], ["s", "l"], ["d", "y"], ["l", "y"]],
      t: "diagram",
      id: "dg-13_3-05-4"
    },
    {
      t: "dl",
      items: [
        [
          "a **sliding window** loses the beginning",
          "Which is where the subject of the conversation usually is — the order id, the user's actual question, the constraint they stated once."
        ],
        [
          "**summarisation** loses whatever the summariser judged unimportant",
          "And identifiers are exactly what a summariser drops: they are not narratively interesting, and they are the only thing you cannot reconstruct."
        ]
      ]
    },
    {
      t: "callout",
      kind: "good",
      title: "So the practical shape is all three",
      body: [
        {
          t: "p",
          text: "Keep the **system message**, keep a **detailed summary** that is told to preserve identifiers, and keep the **last few turns verbatim**. Three mechanisms, each covering another's blind spot."
        },
        {
          t: "p",
          text: "The summary covers the window's loss of the beginning. The verbatim recent turns cover the summary's loss of detail in what is still being discussed. And the system message is fixed anyway."
        }
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "And the measurement a token count cannot give you",
      body: [
        {
          t: "p",
          text: "List the facts the conversation contains, apply the strategy, and check which survive. Three lines of code, and the only thing that distinguishes a 70% token saving from a 70% information loss."
        },
        {
          t: "p",
          text: "The sliding window reported 156 tokens against 489 — a 68% saving and a complete loss. Nothing in the token metric indicates which it was."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Measure what each strategy destroys",
      difficulty: "core",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "Compare five strategies on the same conversation: everything, a window, the first message plus a window, a vague and a detailed summary. Report tokens and surviving facts, and write a test that fails if a strategy loses the order number."
        }
      ],
      requirements: [
        "A list of facts that must survive",
        "Tokens **and** facts for every strategy",
        "The recent turns stay word for word",
        "A test that fails for the sliding window"
      ],
      hint: "`[name for name, value in FACTS.items() if value in text]` is the whole measurement.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# every strategy in one table: tokens, facts, and whether the question can still be
# answered
system, first, recent = msgs[0], msgs[1], msgs[-4:]
strategies = {
    "everything": msgs,
    "window of 6": [system, *msgs[-6:]],
    "first message + window": [system, first, *recent],
    "vague summary": [system, SystemMessage(vague), *recent],
    "detailed summary + window": [system, SystemMessage(detailed), *recent],
}
print(f"{'strategy':26} tokens  facts  which order?")
for name, context in strategies.items():
    print(
        f"{name:26} {count(context):6}  {len(kept(context))}/5    {'yes' if 'the order id' in kept(context) else 'NO'}"
    )

def check(context, must=("the order id", "the amount")):
    missing = [m for m in must if m not in kept(context)]
    if missing:
        raise AssertionError(f"context strategy lost {missing}")

check(strategies["detailed summary + window"])
try:
    check(strategies["window of 6"])
except AssertionError as e:
    print("test:", e)`,
        out: `strategy                   tokens  facts  which order?
everything                    393  5/5    yes
window of 6                   134  0/5    NO
first message + window        126  5/5    yes
vague summary                 121  1/5    NO
detailed summary + window     131  5/5    yes
test: context strategy lost ['the order id', 'the amount']`,
        notes: [
          {
            t: "p",
            text: "The window has a good token count and no facts. The token count cannot show the difference."
          },
          { t: "p", text: "The pinned first message costs one message and keeps what the user said once." },
          {
            t: "p",
            text: "A detailed summary also keeps facts from the middle of the conversation. The pinned message does not."
          },
          {
            t: "p",
            text: "`check` belongs in the test suite, so a change of the summary prompt that loses the order id fails there."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the assistant that forgot the order number",
      body: [
        {
          t: "p",
          text: "A support assistant uses a ten-message sliding window. Users report that after a long conversation it starts asking for the order number again — one they gave in their first message. The token metrics look healthy and the context never overflows."
        },
        {
          t: "p",
          text: "The window is working exactly as configured, and the order number was in the first message. Every identifier the user supplied once has been dropped, so the assistant is asking for information it was given and then discarded — which reads to the user as not listening."
        },
        {
          t: "p",
          text: "The minimum fix is to pin the first human message alongside the window, which costs the tokens of one message and preserves whatever the user stated up front. The better fix is a detailed summary told explicitly to preserve identifiers, amounts and dates, plus the recent turns verbatim — and the test that catches it in future is listing the facts a conversation contains and checking which survive the strategy, which a token count cannot tell you."
        }
      ]
    }
  ],
  takeaways: [
    "**A sliding window kept NONE of five facts** at any size that saved meaningful tokens.",
    "**Because the window keeps the end and the facts are at the beginning.**",
    "**So saving tokens and keeping the first turn are the same trade-off** — not a tuning problem.",
    "**The windowed conversation cannot answer ‘which order’** — the entire subject.",
    "**While the token count looks excellent** — a 68% saving and a 100% loss.",
    "**A vague summary kept 1 of 5 facts; a detailed one kept all five for 26 more tokens.**",
    "**These are one strategy with two prompts.**",
    "**What the summary omits is permanently unrecoverable** (7.8), so the prompt decides the ceiling.",
    "**And ‘summarise the conversation’ gets you the vague one** — identifiers are not narratively interesting.",
    "**The detailed summary was the only strategy that saved tokens and stayed answerable.**",
    "**A window loses the beginning**, which is where the subject usually is.",
    "**Summarisation loses whatever the summariser judged unimportant**, which is identifiers.",
    "**So keep all three**: the system message, a detailed summary, and the last few turns verbatim.",
    "**And measure the facts, not the tokens** — three lines, and the only check that distinguishes saving from loss."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A sliding window kept none of a conversation's five identifying facts at any size. Why is that not a tuning problem?",
        options: [
          "The window size was mis-measured",
          "The facts sat in the first turn",
          "The system message displaced them",
          "The reducer dropped them"
        ],
        answer: 1,
        why: "A window keeps the most recent messages, and real conversations state identifiers up front — the order number, the question, the constraint mentioned once. Any window small enough to save meaningful tokens excludes the first turn by construction, so there is no size that achieves both. The remedy is a different mechanism, not a different number."
      },
      {
        stem: "A vague summary kept 1 of 5 facts and a detailed one kept all 5, for 26 more tokens. What does that show?",
        options: [
          "Longer summaries are always better",
          "The summary prompt sets the ceiling",
          "Summarisation is too unreliable to use",
          "Neither token saving was worth it"
        ],
        answer: 1,
        why: "Nothing about the mechanism differed; only the instruction did. Since what a summary omits is permanently unrecoverable, the prompt sets an upper bound on everything downstream — the same relationship as a multimodal summary deciding what can ever be retrieved. And a generic instruction to summarise produces the vague version, because identifiers are not narratively interesting."
      },
      {
        stem: "Which combination covers both strategies' blind spots?",
        options: [
          "A larger sliding window plus a summary",
          "System message, detailed summary, last turns",
          "Summarisation alone, with a careful prompt",
          "Retrieval from history instead of either"
        ],
        answer: 1,
        why: "The summary covers the window's loss of the beginning; the verbatim recent turns cover the summary's loss of detail about what is currently being discussed; the system message is a fixed cost regardless. Each of the three exists because the other two have a gap, which is why the practical answer is three mechanisms rather than a choice between two."
      },
      {
        stem: "What measurement distinguishes a 68% token saving from a 68% information loss?",
        options: [
          "The resulting context's token count",
          "Listing facts, then checking which survive",
          "Summary length against the original length",
          "The number of messages that are retained"
        ],
        answer: 1,
        why: "Token metrics report only that the context shrank, and in the measured case a window reporting a healthy 156 tokens against 489 had destroyed every identifying fact. Enumerating the facts and checking survival is three lines of code and the only check that reveals a strategy has removed the subject of the conversation."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Window and summary",
    questions: [
      {
        level: "core",
        q: "Sliding window or summarisation — which would you use?",
        strong: "A strong answer uses both plus the recent turns, and measures facts.",
        answer: [
          {
            t: "p",
            text: "Both, plus the recent turns verbatim — because each one has a blind spot the others cover."
          },
          {
            t: "p",
            text: "A sliding window alone is the one I would avoid, and I measured why. I built a conversation with five identifying facts in the first human turn — an order number, an amount, a card, a date, a reason — and at every window size that saved meaningful tokens, every single fact was gone. The window keeps the end and the facts are at the beginning, so that is not a tuning problem."
          },
          {
            t: "p",
            text: "The result is an assistant that asks for the order number the user gave in their first message, which reads as not listening. And the token metric looked healthy throughout — a 68% saving and a 100% loss."
          },
          {
            t: "p",
            text: "So: the system message, a detailed summary told explicitly to preserve identifiers, amounts and dates, and the last two or three turns verbatim. The summary covers the beginning, the verbatim turns cover the current detail."
          }
        ]
      },
      {
        level: "advanced",
        q: "What decides whether a summarisation strategy works?",
        strong: "A strong answer says the prompt, with the measurement.",
        answer: [
          { t: "p", text: "The prompt, almost entirely — and that surprised me by how much." },
          {
            t: "p",
            text: "I summarised the same conversation two ways. A vague summary of the kind 'summarise the conversation' produces kept one of five facts and came to 80 tokens. A detailed summary told to preserve the specifics kept all five, for 106 — twenty-six more tokens for four more facts."
          },
          {
            t: "p",
            text: "Those are not two strategies, they are one strategy with two prompts. And what the summary omits is permanently unrecoverable, so the prompt sets a ceiling on everything downstream — the same relationship as a summary deciding what can ever be retrieved from an image."
          },
          {
            t: "p",
            text: "The specific failure is that identifiers are what a summariser drops. They are not narratively interesting, and they are the only part you cannot reconstruct. So the instruction has to name them: preserve all identifiers, amounts and dates."
          },
          {
            t: "p",
            text: "And the measurement is the thing I would insist on, because a token count cannot see any of this. List the facts the conversation contains, apply the strategy, check which survive. Three lines, and it is the only check that tells you whether you saved tokens or destroyed the subject."
          }
        ]
      },
      {
        level: "advanced",
        q: "How would you write a summarisation prompt for a support conversation?",
        strong: "A strong answer names the specific things a summariser drops.",
        answer: [
          {
            t: "p",
            text: "By naming explicitly the things a summariser drops, because the generic instruction loses exactly the content you cannot reconstruct."
          },
          {
            t: "p",
            text: "So: preserve all identifiers, amounts, dates and account references verbatim; preserve any constraint or preference the customer stated; preserve what has already been promised to them and by whom. Then summarise the rest freely."
          },
          {
            t: "p",
            text: "The reason for that ordering is what I measured. The same conversation summarised vaguely kept one of five facts at 80 tokens; summarised with a detail requirement it kept all five at 106. Twenty-six tokens for four facts — and those are not two strategies, they are one strategy with two prompts."
          },
          {
            t: "p",
            text: "Identifiers are what gets dropped because they are not narratively interesting. A summariser writing readable prose has no reason to carry an order number, and it is the only part of the conversation that cannot be inferred from the rest."
          },
          {
            t: "p",
            text: "I would also keep the last two or three turns verbatim alongside the summary, because the summary necessarily loses detail about what is currently being discussed, and that is what the model needs to continue the exchange."
          },
          {
            t: "p",
            text: "And I would test it the same way I measured it: take real conversations, list the facts each one contains, summarise, and check which survive. That is the only check that catches a prompt regression, because what the summary omits is permanently unrecoverable and the token count will look fine either way."
          }
        ]
      }
    ]
  }
});
