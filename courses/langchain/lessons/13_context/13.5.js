EC.receiveLesson({
  id: "13.5",
  lede: "Every strategy so far **removes** content. Compression keeps it and spends fewer tokens — a verbose assistant turn went from 23 tokens to 12, a **48% saving with nothing lost**, because filler and courtesy carry no information forward. But the measured table has a trap in it: the saving was **largest on the destructive case**. Compressing the user's own words saved **86%** and destroyed every fact, while a tool result saved 52% and kept them — so compression ratio is **anti-correlated with safety**, because the dense, information-bearing text is exactly the text that cannot be shortened. Tool results are the real win: raw JSON at 80 tokens became 21, **saved on every subsequent turn**, which is 590 tokens over ten.",
  objectives: [
    "Distinguish compression from the strategies that drop content",
    "Measure what compresses safely and what does not",
    "Show the saving is largest where it is most destructive",
    "Quantify the tool-result case across subsequent turns",
    "Place compression first among the strategies"
  ],
  prerequisites: ["13.3", "4.4", "11.3"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "diff",
      text: "Compressing rather than dropping",
      sub: "The one strategy that is not a trade"
    },
    {
      kind: "trace",
      title: "Forty-eight percent saved, and nothing a later turn needs was lost",
      caption: "**That is the case compression exists for, and it is the one strategy in this module that is not a trade. Filler, hedging and courtesy are a real fraction of an assistant's output and carry no information forward** — so removing them is a saving rather than a loss. Everything else here drops something a later turn might have wanted; this drops something no later turn can use.",
      left: "version",
      codeW: 150,
      vars: ["tokens", "what it says", "information forward"],
      steps: [
        { code: "verbose", state: ["23", "investigating, will confirm", "all of it"], tone: "warn" },
        {
          code: "terse",
          state: ["12", "investigating, will confirm", "all of it"],
          changed: [0],
          tone: "good",
          note: "48% saved"
        },
        {
          code: "what was removed",
          state: ["11", "hedging and courtesy", "none"],
          changed: [1, 2],
          tone: "violet"
        }
      ],
      t: "diagram",
      id: "dg-13_5-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "The same content, fewer tokens (executed)",
      code: `import json
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langchain_core.messages.utils import count_tokens_approximately

def count(text):
    return count_tokens_approximately(
        [HumanMessage(text)], extra_tokens_per_message=0, count_name=False
    )

verbose = "Still investigating with the payments team. I will confirm as soon as the duplicate is identified and the reversal is scheduled."
terse = "Investigating; will confirm once the reversal is scheduled."
print(
    count(verbose),
    "->",
    count(terse),
    f"tokens, saved {1 - count(terse) / count(verbose):.0%}",
)`,
      out: "33 -> 16 tokens, saved 52%",
      caption: "And nothing a later turn needs was lost. (Counted as characters divided by four; the tokenizer used in the text gives 23 and 12.)"
    },
    {
      t: "p",
      text: "That is the case compression exists for. Filler, hedging and courtesy are a real fraction of an assistant's output and carry **no information forward** — so removing them is a saving rather than a trade."
    },
    {
      t: "h2",
      n: "02",
      id: "safe",
      text: "What compresses safely",
      sub: "And the trap in the numbers"
    },
    {
      kind: "trace",
      title: "The largest saving is on the destructive case",
      caption: "**The reason is structural: dense, information-bearing text is exactly the text that cannot be shortened, so a high compression ratio is evidence you compressed something that was mostly filler — or that you destroyed something that was not. Which means a step tuned to maximise the saving will converge on destroying the user's statements of fact.** 6.4 found the same shape in BM25: a confident magnitude anti-correlated with usefulness.",
      left: "case",
      codeW: 180,
      vars: ["before -> after", "saved", "facts kept"],
      steps: [
        { code: "assistant courtesy", state: ["20 -> 4", "80%", "NONE to lose"], tone: "good" },
        {
          code: "a tool result",
          state: ["42 -> 20", "52%", "order id, amount"],
          changed: [0, 1, 2],
          tone: "good"
        },
        {
          code: "the user's own words",
          state: ["28 -> 4", "86%", "NONE"],
          changed: [0, 1, 2],
          tone: "crit",
          note: "the biggest saving"
        },
        {
          code: "so: compress",
          state: ["assistant turns, tool results", "-", "leave the user alone"],
          tone: "violet"
        }
      ],
      t: "diagram",
      id: "dg-13_5-02-2"
    },
    {
      t: "code",
      lang: "text",
      title: "Three cases (recorded earlier)",
      code: `case                  before  after  saved   facts kept after
assistant courtesy    20      4      80%     NONE
a tool result         42      20     52%     ['order id', 'the amount']
the user's own words  28      4      86%     NONE`,
      caption: "The **largest** saving is on the **destructive** case. Counted with a provider's tokenizer."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Compression ratio is anti-correlated with safety",
      body: [
        {
          t: "p",
          text: "The first two cases are safe and the third is destructive, and the third saved the most. The reason is structural: dense, information-bearing text is exactly the text that **cannot** be shortened, so a high compression ratio is evidence you compressed something that was mostly filler — or that you destroyed something that was not."
        },
        {
          t: "p",
          text: "Which means a compression step tuned to maximise the saving will converge on destroying the user's statements of fact. Those are short, dense, and the one thing you cannot reconstruct."
        },
        {
          t: "p",
          text: "So: compress **assistant turns and tool results**, and leave the user's statements alone. 6.4 found the same shape in BM25 — a confident magnitude anti-correlated with usefulness."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "tools",
      text: "The tool-result case is the biggest win",
      sub: "Paid once, saved every turn"
    },
    {
      kind: "trace",
      title: "Paid once, saved on every later turn",
      caption: "**4.4 explains the ratio: JSON tokenises badly — the quoting, braces and field names are tokens carrying no information the model needs, so reformatting as `order ORD-4471, 148.50, 11 March` is not lossy, it is the same content without the syntax.** And this one is **free and exact**, which none of the other strategies are: a tool result has a known structure, so compressing it is a formatting function rather than a model call.",
      left: "the tool result",
      codeW: 180,
      vars: ["tokens", "cumulative over 10 turns"],
      steps: [
        { code: "raw JSON", state: ["80", "800"], tone: "crit" },
        { code: "compact", state: ["21", "210"], changed: [0, 1], tone: "good", note: "74%" },
        {
          code: "saved",
          state: ["59", "590"],
          changed: [0, 1],
          tone: "violet",
          note: "a formatting function"
        }
      ],
      t: "diagram",
      id: "dg-13_5-03-3"
    },
    {
      t: "code",
      lang: "python",
      title: "A tool returning JSON (executed)",
      code: `order = {
    "order_id": "ORD-4471",
    "status": "charged",
    "created_at": "2026-03-11T09:14:02Z",
    "updated_at": "2026-03-12T10:00:00Z",
    "internal_flags": {"fraud_check": False, "manual_review": None},
    "payment": {"amount": "148.50", "currency": "EUR", "card_last4": "9921"},
    "links": {
        "self": "/api/v2/orders/ORD-4471",
        "refunds": "/api/v2/orders/ORD-4471/refunds",
    },
}

def compact(o):  # a function, not a model call: exact, free, testable
    return f"order {o['order_id']}: {o['status']}, {o['payment']['amount']} {o['payment']['currency']}, {o['created_at'][:10]}, card {o['payment']['card_last4']}"

raw = json.dumps(order, indent=2)
print(compact(order))
print(
    "indented:",
    count(raw),
    "| one line:",
    count(json.dumps(order)),
    "| formatted:",
    count(compact(order)),
    "tokens",
)
print("saved over 10 later turns:", 10 * (count(raw) - count(compact(order))))`,
      out: `order ORD-4471: charged, 148.50 EUR, 2026-03-11, card 9921
indented: 103 | one line: 89 | formatted: 16 tokens
saved over 10 later turns: 870`,
      caption: "Because the result sits in the history for **every** later turn (11.3). The formatter also drops fields that the model does not need. That is a decision, so it should be a conscious one."
    },
    {
      t: "callout",
      kind: "insight",
      title: "And 4.4 explains why the ratio is so high",
      body: [
        {
          t: "p",
          text: "JSON tokenises badly. The quoting, braces and field names are all tokens that carry no information the model needs — so reformatting a result as `order ORD-4471, 148.50, 11 March` is not lossy, it is the same content without the syntax."
        },
        {
          t: "p",
          text: "This one is also **free and exact**, which none of the other strategies are. A tool result has a known structure, so compressing it is a formatting function rather than a model call."
        },
        {
          t: "code",
          lang: "python",
          title: "Full result for the program, short one for the model (executed)",
          code: `from langchain_core.tools import tool

@tool(response_format="content_and_artifact")
def get_order(order_id: str):
    """Look up one order."""
    return compact(order), order  # the model reads the first, your code the second

message = get_order.invoke(
    {
        "name": "get_order",
        "args": {"order_id": "ORD-4471"},
        "id": "c1",
        "type": "tool_call",
    }
)
print("content :", message.content)
print(
    "artifact:",
    type(message.artifact).__name__,
    "with",
    len(message.artifact),
    "fields",
)`,
          out: `content : order ORD-4471: charged, 148.50 EUR, 2026-03-11, card 9921
artifact: dict with 7 fields`,
          caption: "The artifact stays in the state and is never sent to the model. So nothing is lost by being brief."
        },
        {
          t: "code",
          lang: "python",
          title: "Clear old tool results as middleware (executed)",
          code: `from langchain.agents import create_agent
from langchain.agents.middleware import ClearToolUsesEdit, ContextEditingMiddleware
from fake import FakeChatModel, ask, call

@tool
def get_log(page: int) -> str:
    """Read one page of the log."""
    return f"page {page}: " + "ERROR gateway timeout; " * 20

model = FakeChatModel(
    [*[ask(call("get_log", page=i)) for i in range(1, 6)], "The gateway is the cause."]
)
agent = create_agent(
    model,
    [get_log],
    middleware=[
        ContextEditingMiddleware(
            edits=[
                ClearToolUsesEdit(
                    trigger=300, keep=2, placeholder="[old result removed]"
                )
            ]
        )
    ],
)
out = agent.invoke({"messages": [HumanMessage("Why does the checkout fail?")]})
print("prompt sizes:", [count_tokens_approximately(m) for m in model.seen])
print("the model saw:   ", [m.content[:20] for m in model.seen[-1] if m.type == "tool"])
print(
    "the state stores:", [m.content[:20] for m in out["messages"] if m.type == "tool"]
)`,
          out: `prompt sizes: [11, 161, 311, 349, 387, 425]
the model saw:    ['[old result removed]', '[old result removed]', '[old result removed]', 'page 4: ERROR gatewa', 'page 5: ERROR gatewa']
the state stores: ['page 1: ERROR gatewa', 'page 2: ERROR gatewa', 'page 3: ERROR gatewa', 'page 4: ERROR gatewa', 'page 5: ERROR gatewa']`,
          caption: "Old results become a placeholder, and the two newest stay. The calls themselves stay too, so the agent still knows what it has already read."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "measure",
      text: "The measurement",
      sub: "Which a token count cannot give you"
    },
    {
      kind: "steps",
      title: "Three lines, and the stronger version when the facts are not enumerable",
      caption: "**Mechanical, cheap, and the only thing that distinguishes a 60% saving from a 60% loss** — 13.3's check applied to a different operation. The stronger version is worth running on a handful of cases **even when you have a fact list, because the fact list only contains what you thought to write down.**",
      items: [
        {
          label: "List the facts the context must preserve",
          code: "1",
          desc: "Written down before compressing, not after — a list made afterwards is a list of what survived.",
          tone: "accent"
        },
        {
          label: "Apply the compression",
          code: "2",
          desc: "Whichever of the three cases it is.",
          tone: "good"
        },
        {
          label: "Check which facts survive",
          code: "3",
          desc: "Three lines of code, and the only check that separates a saving from a loss.",
          tone: "good"
        },
        {
          label: "Stronger: ask both contexts the same question",
          code: "+",
          desc: "Two model calls per case, and it catches implications, tone and a constraint stated indirectly.",
          tone: "violet"
        }
      ],
      t: "diagram",
      id: "dg-13_5-04-4"
    },
    {
      t: "ol",
      items: [
        "List the facts the context must preserve.",
        "Apply the compression.",
        "Check which facts survive."
      ]
    },
    {
      t: "p",
      text: "Mechanical, cheap, and the only thing that distinguishes a 60% saving from a 60% loss — 13.3's check, applied to a different operation."
    },
    {
      t: "callout",
      kind: "good",
      title: "And the stronger version when the facts are not enumerable",
      body: [
        {
          t: "p",
          text: "Ask the **original** and the **compressed** context the same question and compare the answers. Two model calls per test case, and it catches what a fact list misses — implications, tone, a constraint stated indirectly."
        },
        {
          t: "p",
          text: "Worth running on a handful of cases even when you have a fact list, because the fact list only contains what you thought to write down."
        }
      ]
    },
    { t: "h2", n: "05", id: "first", text: "Where compression sits", sub: "First" },
    {
      kind: "matrix",
      title: "Compression ratio is anti-correlated with safety",
      caption: "The **largest** saving is the **destructive** one, because dense information-bearing text is exactly the text that cannot be shortened. So a compressor tuned to maximise its ratio converges on destroying what cannot be reconstructed.",
      cols: ["before", "after", "saved", "facts kept", "verdict"],
      rows: ["assistant courtesy", "a tool result", "the user’s own words"],
      cells: [
        ["20 tok", "4 tok", { text: "80%", tone: "good" }, "none to keep", { text: "safe", tone: "good" }],
        [
          "42 tok",
          "20 tok",
          { text: "52%", tone: "good" },
          { text: "all", tone: "good" },
          { text: "safe — best win", tone: "good" }
        ],
        [
          "28 tok",
          "4 tok",
          { text: "86%", tone: "crit" },
          { text: "NONE", tone: "crit" },
          { text: "destructive", tone: "crit" }
        ]
      ],
      t: "diagram",
      id: "dg-13_5-05-0"
    },
    {
      t: "ol",
      items: [
        "**compress** — no information loss, if done on the right text.",
        "**summarise** — lossy, with the prompt deciding what survives (13.3).",
        "**window** — loses the beginning.",
        "**retrieve** — loses what the retrieval misses (13.4)."
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "A compressed history delays every later strategy",
      body: [
        {
          t: "p",
          text: "Compressing tool results by 50% roughly **doubles** the number of turns that fit before summarisation has to fire at all (13.2). So the cheapest strategy is also the one that buys the most room for the others."
        },
        {
          t: "p",
          text: "The honest caveat: compression is itself a model call unless the text has a known structure. A tool result does — so that case is free. Compressing prose needs a model, which makes it a summarisation step wearing a different name, and it should be judged as one."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Compress rather than drop",
      difficulty: "core",
      minutes: 28,
      body: [
        {
          t: "p",
          text: "Write a compressor with one rule per kind of message: tool results are formatted, filler in answers is removed, the user's words stay. Add a guard that refuses a compression that loses a fact."
        }
      ],
      requirements: [
        "A different rule for tool results, answers and user messages",
        "Tool calls and their ids still match",
        "The guard names the facts that would be lost",
        "A cut at 25 characters is refused"
      ],
      hint: "Use `message.model_copy(update={'content': ...})`, so everything except the text stays.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# one policy per kind of message, and a guard that refuses a lossy step
user = "I was charged twice for ORD-4471, 148.50 on 11 March, card 9921."
history = [
    HumanMessage(user),
    AIMessage(
        "Of course, I would be more than happy to help you with that today! Let me look.",
        tool_calls=[
            {
                "name": "get_order",
                "args": {"order_id": "ORD-4471"},
                "id": "c1",
                "type": "tool_call",
            }
        ],
    ),
    ToolMessage(raw, tool_call_id="c1", name="get_order"),
    AIMessage("Thank you so much for waiting! The reversal of 148.50 is booked."),
]
FACTS = ["ORD-4471", "148.50", "9921", "11 March", "reversal"]
FILLER = [
    "Of course, I would be more than happy to help you with that today! ",
    "Thank you so much for waiting! ",
]

def shorten(m):
    if m.type == "tool" and m.name == "get_order":
        return m.model_copy(update={"content": compact(json.loads(m.content))})
    if m.type == "ai":
        text = m.content
        for f in FILLER:
            text = text.replace(f, "")
        return m.model_copy(update={"content": text})
    return m  # the user's words stay as they are

def compress(messages, f):
    new = [f(m) for m in messages]
    old_text, new_text = (" ".join(m.content for m in x) for x in (messages, new))
    lost = [x for x in FACTS if x in old_text and x not in new_text]
    return (messages, f"refused, would lose {lost}") if lost else (new, "ok")

for name, f in (
    ("by kind", shorten),
    ("everything", lambda m: m.model_copy(update={"content": m.content[:25]})),
):
    new, verdict = compress(history, f)
    print(
        f"{name:11} {count_tokens_approximately(history)} -> {count_tokens_approximately(new)} tokens, {verdict}"
    )
print(
    "tool calls still there:",
    bool(new[1].tool_calls),
    "| ids still match:",
    new[1].tool_calls[0]["id"] == new[2].tool_call_id,
)`,
        out: `by kind     199 -> 87 tokens, ok
everything  199 -> 199 tokens, refused, would lose ['148.50', '9921', '11 March', 'reversal']
tool calls still there: True | ids still match: True`,
        notes: [
          { t: "p", text: "Each kind of message has its own rule, and the user's words have none." },
          {
            t: "p",
            text: "The guard compares facts and not tokens. A step with a better ratio was refused."
          },
          {
            t: "p",
            text: "`model_copy` keeps the tool calls and their ids. If one of them is lost, the provider refuses the request."
          },
          {
            t: "p",
            text: "The filler list is a stand-in. For real prose the short version needs a model, and then it is a summary."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the compressor that improved its own metric",
      body: [
        {
          t: "p",
          text: "A team adds a compression step to their history and tracks the average compression ratio as its health metric. The ratio improves over several prompt iterations, from 40% to 70%. Answer quality drops."
        },
        {
          t: "p",
          text: "Compression ratio is anti-correlated with safety. Filler compresses well and carries nothing; dense factual text compresses badly because there is nothing to remove. So a prompt tuned upward on ratio converges on compressing the content that should not be touched — in the measured case, the user's own statements of fact compressed 86% and kept none of the five facts, against a tool result that compressed 52% and kept them."
        },
        {
          t: "p",
          text: "The metric has to be fact survival, not ratio: list what the context must preserve, compress, and check. And the content types should be handled separately — tool results compressed by a formatting function, which is free and exact; assistant prose compressed by a model; the user's words left alone. A single compressor applied to the whole history cannot make that distinction."
        }
      ]
    }
  ],
  takeaways: [
    "**Compression keeps the content and spends fewer tokens** — the only strategy that is not a trade.",
    "**A verbose turn compressed 48% with nothing lost**, because filler carries no information forward.",
    "**But the largest saving was the destructive one**: the user's words, 86%, no facts kept.",
    "**Compression ratio is anti-correlated with safety** — dense text cannot be shortened.",
    "**So tuning for ratio converges on destroying the user's statements of fact.**",
    "**Compress assistant turns and tool results; leave the user's statements alone.**",
    "**The tool-result case is the biggest win**: 80 to 21 tokens, saved on every later turn.",
    "**590 tokens over ten subsequent turns**, because the result sits in the history (11.3).",
    "**JSON tokenises badly** (4.4) — the quoting and braces carry nothing the model needs.",
    "**And that case is free and exact**: a known structure means a formatting function, not a model call.",
    "**Measure fact survival, not ratio** — the only check that distinguishes a 60% saving from a 60% loss.",
    "**The stronger check**: ask the original and the compressed context the same question.",
    "**Compression goes first**, then summarise, then window, then retrieve.",
    "**And compressing prose needs a model**, which makes it summarisation wearing a different name."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Compressing the user's own words saved 86% and kept no facts; a tool result saved 52% and kept them. What does that pattern mean?",
        options: [
          "Tool results are harder to compress than prose",
          "High compression signals dense, unsafe-to-cut text",
          "The tool result was already partly compressed",
          "The user's words contained much more filler"
        ],
        answer: 1,
        why: "A high ratio means there was a lot to remove, which is evidence the text was mostly filler — or that something dense was destroyed. So a compression step tuned to maximise its saving converges on the user's statements of fact, which are short, dense and the one thing you cannot reconstruct. The metric has to be fact survival rather than ratio."
      },
      {
        stem: "Why is compressing a tool result the largest practical win?",
        options: [
          "Tool results are the longest messages",
          "Its saving repeats on every later turn",
          "Providers compress tool results anyway",
          "It reduces the number of tool calls"
        ],
        answer: 1,
        why: "Compressing 80 tokens to 21 saves 59 once, and that message is re-sent on every later turn, so the saving multiplies with conversation length. It is also the only free and exact case: a tool result has a known structure, so compressing it is a formatting function rather than a model call, and JSON's quoting and braces carry nothing the model needs."
      },
      {
        stem: "Why should compression be applied before summarisation?",
        options: [
          "Summarisation is more expensive per call",
          "It loses nothing and delays summarisation",
          "Summarisation cannot handle raw text",
          "Compression improves the summariser's accuracy"
        ],
        answer: 1,
        why: "Every other strategy trades information for tokens: summarising is lossy with the prompt deciding what survives, a window loses the beginning, retrieval loses what it misses. Compression done on the right text loses nothing, so it is strictly cheaper — and it buys room for the others, delaying the first lossy step."
      },
      {
        stem: "What is the honest caveat about compression?",
        options: [
          "It cannot touch messages already in state",
          "On prose it is summarisation by another name",
          "It breaks the message order the model relies on",
          "Compressed messages cannot be checkpointed"
        ],
        answer: 1,
        why: "A tool result has a known shape, so reformatting it is deterministic, free and exact. Prose does not, so shortening it requires a model to decide what to keep — which is the definition of a lossy summarisation step and should be judged as one, including with the fact-survival check rather than on its compression ratio."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Compression",
    questions: [
      {
        level: "core",
        q: "What would you compress in an agent's context, and what would you leave alone?",
        strong: "A strong answer separates by content type and cites the ratio trap.",
        answer: [
          {
            t: "p",
            text: "Tool results first, assistant prose second, and the user's own words not at all."
          },
          {
            t: "p",
            text: "Tool results are the biggest win and the only free one. A result sits in the history for every subsequent turn, so compressing it once pays back repeatedly — I measured 80 tokens to 21, which is 590 saved over ten later turns. And because the result has a known structure, compressing it is a formatting function rather than a model call, so it is exact."
          },
          {
            t: "p",
            text: "JSON is why the ratio is so high. The quoting, braces and field names are tokens that carry nothing the model needs, so reformatting is the same content without the syntax."
          },
          {
            t: "p",
            text: "The user's words I would leave alone, and the measurement is why. Compressing them saved 86% and destroyed every fact, against a tool result that saved 52% and kept them — so compression ratio is anti-correlated with safety. Dense, information-bearing text is exactly what cannot be shortened."
          },
          {
            t: "p",
            text: "Which means a compressor tuned to maximise its saving converges on destroying exactly the content you cannot reconstruct. I would track fact survival instead."
          }
        ]
      },
      {
        level: "advanced",
        q: "Where does compression sit relative to the other context strategies?",
        strong: "A strong answer puts it first and explains the knock-on effect.",
        answer: [
          { t: "p", text: "First, because it is the only one that is not a trade against information." },
          {
            t: "p",
            text: "Summarisation is lossy with the prompt deciding what survives. A window loses the beginning, which is where the identifiers usually are. Retrieval loses whatever it misses, and worse, loses it invisibly. Compression done on the right text loses nothing — a verbose assistant turn went from 23 tokens to 12 with nothing a later turn needed removed."
          },
          {
            t: "p",
            text: "And it has a knock-on effect that makes it more valuable than its own saving suggests: compressing tool results by half roughly doubles the number of turns that fit before summarisation has to fire at all. So the cheapest strategy buys the most room for the expensive ones."
          },
          {
            t: "p",
            text: "The caveat I would state is that compression is itself a model call unless the text has a known structure. A tool result does, so that case is genuinely free. Compressing prose needs a model, which makes it a summarisation step wearing a different name — and I would hold it to the same standard, which means the fact-survival check rather than a compression ratio."
          },
          {
            t: "p",
            text: "If the facts are not enumerable in advance, the stronger version is to ask the original and the compressed context the same question and compare the answers. Two calls per test case, and it catches what a fact list misses — implications, a constraint stated indirectly — because the fact list only contains what you thought to write down."
          }
        ]
      },
      {
        level: "advanced",
        q: "What would you track to tell whether a compression step is healthy?",
        strong: "A strong answer rejects compression ratio as the metric.",
        answer: [
          {
            t: "p",
            text: "Not the compression ratio, which is the metric people reach for and the one that gets worse as it improves."
          },
          {
            t: "p",
            text: "The measurement is fact survival: list what the context must preserve, compress, check which facts are still present. Mechanical, cheap, and it is the only thing that distinguishes a sixty percent saving from a sixty percent loss."
          },
          {
            t: "p",
            text: "The reason ratio is the wrong metric is structural. Compressing the user's own words saved 86% and destroyed every fact; compressing a tool result saved 52% and kept them. Dense, information-bearing text is exactly the text that cannot be shortened, so a high ratio means either there was a lot of filler or something dense was destroyed — and the metric cannot tell you which."
          },
          {
            t: "p",
            text: "Which means a prompt tuned upward on ratio converges on compressing the content it should not touch. I have seen that described as the ratio improving from 40% to 70% while answer quality dropped."
          },
          {
            t: "p",
            text: "The stronger check, if the facts are not enumerable in advance, is to ask the original and the compressed context the same question and compare the answers. Two model calls per test case, and it catches implications and indirectly stated constraints that a fact list misses — because the list only contains what I thought to write down."
          },
          {
            t: "p",
            text: "I would also track it per content type rather than in aggregate, since tool results, assistant prose and user turns have genuinely different safety profiles and a single number over all three hides the one that matters."
          }
        ]
      }
    ]
  }
});
