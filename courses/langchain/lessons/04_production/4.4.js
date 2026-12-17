EC.receiveLesson({
  id: "4.4",
  lede: "You need the token count **before** you send, and the provider's number arrives after — which is why counting locally is not redundant with what a callback reports. The ratio that everyone uses as a rule of thumb is also wrong in the direction that matters: prose runs around four characters per token, and **JSON runs at 2.23**, because punctuation and rare strings cost a token each. So a four-times estimate undercounts structured data, which is exactly what tool results and retrieved chunks are. Counting turns a budget from a hope into a code path: with a 2,000-token input budget and these sizes, **32 chunks fit** — and you decide that rather than discovering it.",
  objectives: [
    "Count tokens locally and say why the provider's count is not a substitute",
    "Explain why chars-per-token varies with content",
    "Attribute input tokens to the parts of a chain that produced them",
    "Turn a token budget into a decision in code",
    "Recognise that retrieved context usually dominates"
  ],
  prerequisites: ["4.1"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "before",
      text: "Counting before you send",
      sub: "Which is the only time it is useful"
    },
    {
      kind: "flow",
      title: "The provider's count is fine for accounting and useless for control",
      caption: "4.1 established that a callback sees provider token counts **only if reported, and only after the call.** That is adequate for accounting and useless for control: **enforcing a budget, deciding how many chunks fit, or refusing an over-long request all require the number before the request is made.** Which is the whole reason to count locally — not accuracy, but timing.",
      cols: 3,
      nodes: [
        { id: "p", label: "The provider's count", sub: "arrives after the call", tone: "accent" },
        { id: "a", label: "Fine for accounting", sub: "reconciling a bill", tone: "good" },
        { id: "c", label: "Useless for control", sub: "the decision already happened", tone: "crit" },
        {
          id: "l",
          label: "So count locally, before sending",
          sub: "tiktoken, or the model's tokeniser",
          tone: "good"
        },
        {
          id: "t",
          label: "The reason is timing, not accuracy",
          sub: "which is the thing to see",
          tone: "teal"
        }
      ],
      edges: [["p", "a"], ["p", "c"], ["c", "l"], ["l", "t"]],
      t: "diagram",
      id: "dg-4_4-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Local counting (executed)",
      code: `import json
import tiktoken

enc = tiktoken.get_encoding("cl100k_base")  # downloads the vocabulary once

def count(s):
    return len(enc.encode(s))

print(count("How do I reset my password?"), "tokens")`,
      out: "7 tokens",
      caption: "The encoding matters — a different model family tokenises differently. Newer OpenAI models use `o200k_base`. For other providers use their counting endpoint, or an estimate with a margin."
    },
    {
      t: "p",
      text: "4.1 noted that a callback sees provider token counts only if the provider reports them, and only after the call. That is fine for accounting and useless for control: enforcing a budget, deciding how many chunks fit, or refusing an over-long request all require the number **before** the request is made."
    },
    {
      t: "h2",
      n: "02",
      id: "ratio",
      text: "Four characters per token is wrong where it matters",
      sub: "Measured on four kinds of content"
    },
    {
      kind: "timeline",
      title: "Four characters per token is wrong where it matters",
      caption: "Prose runs around four characters per token; **JSON runs at 2.23**, because punctuation and rare strings cost a token each. So the rule of thumb undercounts **structured data by nearly half** — which is exactly what tool results and retrieved chunks are.",
      span: 4.5,
      tick: 1,
      unit: "characters per token — higher is cheaper",
      lanes: [
        { label: "English prose", bars: [[0, 4, "4.00 — the rule holds", "good"]] },
        { label: "the rule of thumb", bars: [[0, 4, "assumed everywhere", "accent"]] },
        { label: "JSON", bars: [[0, 2.23, "2.23 — undercounts", "crit"]] }
      ],
      t: "diagram",
      id: "dg-4_4-02-0"
    },
    {
      t: "code",
      lang: "python",
      title: "Tokens against characters (executed)",
      code: `question = "How do I reset my password?"
system = "You are a helpful support assistant. Use only the context below. If you do not know, say so clearly."
chunk = (
    "Password resets are handled by the account team. A reset link is emailed and expires after thirty minutes. "
    * 3
)
tool_result = json.dumps(
    {"id": "A-1", "status": "shipped", "items": [{"sku": "X", "qty": 2}]}
)
for label, text in (
    ("a short question", question),
    ("a system prompt", system),
    ("a retrieved chunk", chunk),
    ("a JSON tool result", tool_result),
):
    print(
        f"{label:20} {count(text):4} tokens {len(text):5} chars  ({len(text) / count(text):.2f} chars/token)"
    )`,
      out: `a short question        7 tokens    27 chars  (3.86 chars/token)
a system prompt        23 tokens   100 chars  (4.35 chars/token)
a retrieved chunk      61 tokens   321 chars  (5.26 chars/token)
a JSON tool result     31 tokens    69 chars  (2.23 chars/token)`,
      caption: "Prose is around 4 to 5. JSON is 2.23."
    },
    {
      t: "callout",
      kind: "insight",
      title: "The rule of thumb undercounts the things you least want undercounted",
      body: [
        {
          t: "p",
          text: "Punctuation, braces, quotes and rare identifiers cost a token each, so structured data is far denser in tokens than prose. A four-times estimate on the 69-character JSON result above predicts 17 tokens where the real count is 31 — an undercount of 45%."
        },
        {
          t: "p",
          text: "That matters because tool results and retrieved chunks are exactly where an agent's token budget goes — 3.3 showed a verbose tool riding in every subsequent call. Estimating them with a prose ratio is optimistic precisely where being optimistic is expensive."
        }
      ]
    },
    { t: "h2", n: "03", id: "where", text: "Where the tokens go", sub: "And it is not the question" },
    {
      kind: "trace",
      title: "The question the system exists to answer is 3% of the input",
      caption: "**Retrieved context is 89% of the input**, which is the usual shape for RAG and the reason 7.3 spends a lesson on budgeting it. The system prompt is 8%. And the user's question — **the thing the whole system exists to answer — is 3%.** Which reframes where to look when a prompt is too long: trimming instructions and rephrasing the question are rounding errors, and the chunk count is the only term that matters.",
      left: "part",
      codeW: 190,
      vars: ["tokens", "share of input"],
      steps: [
        { code: "system prompt", state: ["23", "8%"], tone: "accent" },
        { code: "retrieved context, 4 chunks", state: ["244", "89%"], changed: [1], tone: "crit" },
        { code: "the user's question", state: ["7", "3%"], tone: "violet" },
        { code: "the answer (output)", state: ["16", "-"], tone: "good" }
      ],
      t: "diagram",
      id: "dg-4_4-03-2"
    },
    {
      t: "table",
      head: ["Part", "Tokens", "Share of input"],
      rows: [
        ["system prompt", "23", "8%"],
        ["retrieved context (4 chunks)", "244", "89%"],
        ["the user's question", "7", "3%"],
        ["*the answer (output)*", "*16*", "—"]
      ]
    },
    {
      t: "p",
      text: "Retrieved context is 89% of the input, which is the usual shape for RAG and the reason 7.3 spends a lesson on budgeting it. The user's question — the thing the whole system exists to answer — is 3%."
    },
    {
      t: "callout",
      kind: "mental",
      title: "Mental model: you are paying for context, not for questions",
      body: [
        {
          t: "p",
          text: "Optimising a prompt's wording is working on 8%. Reducing chunk count or chunk size is working on 89%. That ordering is stable across almost every RAG system, and it is the opposite of where effort usually goes, because prompt wording is visible and chunk sizing is a configuration value nobody revisits."
        },
        {
          t: "p",
          text: "The same inversion appears in 13.1 for agents, where accumulated transcript dominates and the current question is a rounding error."
        }
      ]
    },
    { t: "h2", n: "04", id: "budget", text: "A budget as a code path", sub: "Not a hope" },
    {
      kind: "flow",
      title: "The point is not the number, it is that it is computed",
      caption: "A system that counts before sending can **refuse an over-long request with a useful message, drop the lowest-scoring chunks deliberately, or summarise instead.** A system that does not count **discovers the limit as a provider error**, which 3.5 showed is unrecoverable mid-conversation — and arrives on exactly the long conversations you least want to drop. The budget is a code path rather than a hope, and that is the whole difference.",
      cols: 3,
      nodes: [
        { id: "c", label: "Count before sending", sub: "a number you have", tone: "violet" },
        { id: "r", label: "Refuse, with a useful message", sub: "a choice you made", tone: "good" },
        { id: "d", label: "Or drop the lowest-scoring chunks", sub: "deliberately", tone: "good" },
        { id: "s", label: "Or summarise instead", sub: "also a choice", tone: "good" },
        { id: "n", label: "Do not count", sub: "and the provider tells you", tone: "crit" },
        {
          id: "u",
          label: "Unrecoverable mid-conversation",
          sub: "3.5, on your longest sessions",
          tone: "crit"
        }
      ],
      edges: [["c", "r"], ["c", "d"], ["c", "s"], ["n", "u"]],
      t: "diagram",
      id: "dg-4_4-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "How many chunks fit (executed)",
      code: `budget, fixed, per_chunk = 2000, count(system) + count(question), count(chunk)
print(
    f"fixed cost {fixed} tokens, per chunk {per_chunk}, chunks that fit: {(budget - fixed) // per_chunk}"
)

from langchain_core.messages import HumanMessage, SystemMessage, ToolMessage
from langchain_core.messages.utils import count_tokens_approximately

messages = [
    SystemMessage(system),
    HumanMessage(question),
    ToolMessage(tool_result, tool_call_id="1"),
]
print(
    "tiktoken:",
    sum(count(m.content) for m in messages),
    "| count_tokens_approximately:",
    count_tokens_approximately(messages),
)`,
      out: `fixed cost 30 tokens, per chunk 61, chunks that fit: 32
tiktoken: 61 | count_tokens_approximately: 63`,
      caption: "Count, decide, drop the rest — before sending rather than after failing. The approximate counter needs no vocabulary and adds a little for each message."
    },
    {
      t: "p",
      text: "The point is not the number, it is that it is **computed**. A system that counts before sending can refuse an over-long request with a useful message, drop the lowest-scoring chunks deliberately, or summarise instead — and a system that does not count discovers the limit as a provider error, which 3.5 showed is unrecoverable mid-conversation."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Estimating tokens at four characters each for structured data",
      body: [
        {
          t: "p",
          text: "The four-characters-per-token rule holds for English prose. JSON, code and identifiers run much denser — 2.23 characters per token in the lesson's measurement — so a budget built on the rule undercounts precisely the inputs that are most often large: tool results and retrieved records."
        },
        {
          t: "p",
          text: "Count with the provider's tokeniser or token-counting endpoint before sending, and budget from measured counts of your own payloads."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Count, attribute, budget",
      difficulty: "core",
      minutes: 26,
      body: [
        {
          t: "p",
          text: "Write `plan(...)` that chooses which chunks to send: it reserves tokens for the answer, fills by relevance, reports what it dropped and gives the highest possible price. Compare the rule “four characters per token” with the truth for JSON."
        }
      ],
      requirements: [
        "Output tokens are reserved",
        "Dropped chunks are reported",
        "A clear error if the question alone is too long",
        "The error of the rule of four for JSON, in percent"
      ],
      hint: "Sort by score, add while there is room, and leave a margin.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a budget that the code keeps: reserve the output, fill by relevance, say what was
# dropped, know the price
from dataclasses import dataclass

@dataclass
class Plan:
    chunks: list
    dropped: int
    tokens: int
    dollars: float

PRICE = {
    "in": 0.25,
    "out": 2.0,
}  # example prices per million tokens: look up the current ones

def plan(system, question, chunks, window=1200, reserve=300, margin=1.1):
    room = window - reserve
    used = int((count(system) + count(question)) * margin)
    if used > room:
        raise ValueError(
            f"the question alone needs {used} tokens, {room} are available"
        )
    kept = []
    for score, text in sorted(
        chunks, reverse=True
    ):  # the best first, so the worst are dropped
        cost = int(
            (count(text) + 4) * margin
        )  # 4 for the separator and the source label
        if used + cost > room:
            continue  # a shorter one may still fit
        used += cost
        kept.append((score, text))
    return Plan(
        kept,
        len(chunks) - len(kept),
        used,
        used * PRICE["in"] / 1e6 + reserve * PRICE["out"] / 1e6,
    )

chunks = [(round(1 - i / 20, 2), chunk if i % 3 else chunk * 4) for i in range(20)]
for window in (600, 1200, 4000):
    p = plan(system, question, chunks, window)
    print(
        f"window {window}: kept {len(p.chunks)}, dropped {p.dropped}, {p.tokens} tokens, at most \${p.dollars:.6f}"
    )
try:
    plan(system, "why? " * 2000, chunks)
except ValueError as e:
    print("refused:", e)

by_rule = len(json.dumps([json.loads(tool_result)] * 50)) // 4
real = count(json.dumps([json.loads(tool_result)] * 50))
print(
    f"50 rows of JSON: the rule of four says {by_rule}, the truth is {real}, that is {real / by_rule:.0%}"
)`,
        out: `window 600: kept 3, dropped 17, 246 tokens, at most $0.000661
window 1200: kept 6, dropped 14, 855 tokens, at most $0.000814
window 4000: kept 20, dropped 0, 2839 tokens, at most $0.001310
refused: the question alone needs 4426 tokens, 900 are available
50 rows of JSON: the rule of four says 887, the truth is 1552, that is 175%`,
        notes: [
          { t: "p", text: "The output is reserved first. Input and output share one window." },
          {
            t: "p",
            text: "The best chunks are kept, and the caller learns how many were dropped. Log this number."
          },
          { t: "p", text: "The margin covers the difference between your counter and the provider's." },
          { t: "p", text: "A refusal with two numbers is better than an error from the provider." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the estimate that was 40% short",
      body: [
        {
          t: "p",
          text: "A team sizes an agent's context budget using a four-characters-per-token rule and sets a chunk count accordingly. In production, requests intermittently exceed the context window — specifically on conversations where tools returned a lot of JSON."
        },
        {
          t: "p",
          text: "The rule of thumb is calibrated for prose. JSON measured at 2.23 characters per token here, so the estimate was short by 45% on exactly the content that tool results consist of — and 3.3 showed that tool output rides in every subsequent call, so the shortfall compounds across the run."
        },
        {
          t: "p",
          text: "Two fixes. Count with the real tokeniser rather than estimating, which costs microseconds. And measure characters-per-token on *your* actual content rather than adopting a general ratio — a system whose tools return identifiers and structured records has a very different constant from one that summarises prose, and the number is worth knowing rather than assuming."
        }
      ]
    }
  ],
  takeaways: [
    "**You need the count before you send**; a callback reports provider tokens only if available and only afterwards.",
    "**Chars-per-token varies by content**: prose 4 to 5, a JSON tool result 2.23.",
    "**Punctuation, braces and rare identifiers each cost a token**, which makes structured data far denser.",
    "**So a four-times rule undercounts JSON by 45%** — and tool results are exactly where an agent's budget goes.",
    "**Retrieved context was 89% of a RAG request's input**, the system prompt 8%, the question 3%.",
    "**Which inverts where effort usually goes**: prompt wording is 8%, chunk sizing is 89%.",
    "**And chunk sizing is a config value nobody revisits** while prompt wording is visible in every review.",
    "**A budget computed is a decision; a budget assumed is a provider error.**",
    "**Counting first lets you drop chunks deliberately, summarise, or refuse with a useful message.**",
    "**Measure chars-per-token on your own content** rather than adopting a general ratio."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Why count tokens locally when the provider reports usage?",
        options: [
          "Local counts are more accurate than the provider's",
          "Usage arrives after the call; decisions come before",
          "Provider counts leave out the system prompt",
          "It avoids the cost of the usage metadata field"
        ],
        answer: 1,
        why: "Provider counts are fine for accounting and useless for control. Enforcing a budget, deciding how many retrieved chunks fit, or refusing an over-long request all require knowing the size before the request is made — otherwise you discover the limit as a provider error, which 3.5 showed is unrecoverable once a conversation has crossed it."
      },
      {
        stem: "A JSON tool result measured 2.23 characters per token against prose at around 5. Why?",
        options: [
          "JSON is sent in a different text encoding",
          "Braces, quotes and identifiers each cost tokens",
          "Tokenisers compress repeated JSON keys",
          "The sample was too short to be representative"
        ],
        answer: 1,
        why: "Tokenisers are trained on natural language, so common words compress well while braces, quotes, colons and unusual identifiers each take a token. The consequence is that a four-times rule of thumb undercounts structured data by 45% — and tool results and retrieved chunks are precisely where an agent's token budget goes, so the error lands where it is most expensive."
      },
      {
        stem: "In the measured RAG request, retrieved context was 89% of the input. What follows?",
        options: [
          "The retriever should return fewer, longer chunks",
          "Wording tweaks touch 8%; chunk changes touch 89%",
          "Move the system prompt into the retrieved context",
          "Expand the question so it carries more signal"
        ],
        answer: 1,
        why: "The share tells you where the leverage is, and it inverts where effort usually goes: prompt wording is visible in every pull request while chunk sizing is a configuration value set once and never revisited. The same inversion appears in agents, where accumulated transcript dominates and the current question is a rounding error."
      },
      {
        stem: "What is the difference between a computed budget and an assumed one?",
        options: [
          "None, if the assumption is calibrated well",
          "A computed one lets you trim or refuse cleanly",
          "A computed budget is measurably slower",
          "An assumed budget survives model changes better"
        ],
        answer: 1,
        why: "Counting before sending turns the limit into a decision you control — drop the lowest-scoring chunks, summarise, or return a clear message. Not counting means the limit arrives as a failure from the provider, after the request, with no opportunity to degrade gracefully. Counting with a real tokeniser costs microseconds, so the trade is entirely one-sided."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Tokens and cost",
    questions: [
      {
        level: "core",
        q: "How do you keep an LLM application's cost under control?",
        strong: "A strong answer counts before sending and knows where the tokens are.",
        answer: [
          {
            t: "p",
            text: "Count before sending, and know which part of the request the tokens are actually in."
          },
          {
            t: "p",
            text: "Counting locally matters because the provider's number arrives after the call. That is fine for accounting and useless for control — enforcing a budget or deciding how many retrieved chunks fit needs the number first, otherwise the limit arrives as a provider error with no chance to degrade."
          },
          {
            t: "p",
            text: "On where the tokens are: in a RAG request I measured, retrieved context was 89 per cent of the input, the system prompt 8 and the user's question 3. That inverts where effort usually goes, because prompt wording is visible in every pull request while chunk count and size are configuration values nobody revisits."
          },
          {
            t: "p",
            text: "One practical caution: the four-characters-per-token rule is calibrated for prose. JSON measured at 2.23 characters per token, so the rule undercounts structured data by 45 per cent — and tool results and retrieved chunks are exactly what that content is. I would measure the ratio on my own content rather than adopt a general one."
          }
        ]
      },
      {
        level: "advanced",
        q: "An agent intermittently exceeds the context window, mostly on tool-heavy conversations. Diagnose.",
        strong: "A strong answer connects the tokenisation ratio to transcript growth.",
        answer: [
          {
            t: "p",
            text: "My first guess would be a budget sized with a prose ratio applied to JSON. I measured a JSON tool result at 2.23 characters per token against prose at around five, so a four-times estimate is 45 per cent short on exactly the content tool results consist of."
          },
          {
            t: "p",
            text: "And it compounds, which is why it is intermittent rather than constant. Tool output goes into the transcript and the transcript is re-sent on every subsequent model call, so a run with several tool rounds pays the underestimate repeatedly. Conversations with few tool calls stay inside the budget and conversations with many do not — which looks random from the outside."
          },
          {
            t: "p",
            text: "The immediate fix is to count with the real tokeniser instead of estimating, which costs microseconds and removes the whole class of error."
          },
          {
            t: "p",
            text: "The second thing I would look at is what the tools return. 3.3 made the point that a verbose tool is expensive out of proportion to its usefulness, because its output rides in every later call. If a tool is returning a full API record where a summary would do, fixing the tool is better than enlarging the budget."
          }
        ]
      },
      {
        level: "core",
        q: "Where would you look first to reduce RAG costs?",
        strong: "A strong answer follows the 89% rather than the visible part.",
        answer: [
          {
            t: "p",
            text: "At the retrieved context, because in the request I measured it was 89 per cent of the input. The system prompt was 8 and the user's question 3."
          },
          {
            t: "p",
            text: "So the levers in order are: how many chunks you retrieve, how big each chunk is, and whether every retrieved chunk is actually earning its place. Reranking helps here too, because it lets you retrieve widely and then send fewer — you pay a reranker and save on the model, which is usually a good trade."
          },
          {
            t: "p",
            text: "What I would expect to find is that nobody has revisited the chunk count since it was set. It is a configuration value, it works, and there is no pull request where it looks wrong — whereas prompt wording gets edited constantly, and that is the 8 per cent."
          },
          {
            t: "p",
            text: "The thing I would be careful about is cutting chunks without measuring retrieval quality, because fewer chunks is cheaper and sometimes worse. That trade needs Recall@k on a labelled set rather than a judgement, which is module 6 — cost reduction and retrieval accuracy are the same dial turned in opposite directions."
          }
        ]
      }
    ]
  }
});
