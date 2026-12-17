EC.receiveLesson({
  id: "3.3",
  lede: "The agent loop is nine lines. Call the model, append its reply, stop if it asked for no tools, otherwise execute every call, append one result each, and go again. That is the whole idea — every agent framework in existence is this loop plus error handling, state, observability and guards. Running it here against a two-tool question takes **3 model calls and produces 6 messages**, and the message list grows by two per tool round, which is the cost model of every agent ever built. The loop as written is **correct and not safe**: it has no iteration cap, no error handling and no guard against a tool name the model invented.",
  objectives: [
    "Write the agent loop from memory",
    "Trace a multi-tool run and account for every message",
    "Explain why the message list grows by two per tool round",
    "Name the three things the minimal loop is missing",
    "Recognise the loop inside any agent framework"
  ],
  prerequisites: ["3.2"],
  blocks: [
    { t: "h2", n: "01", id: "loop", text: "The loop", sub: "Nine lines, and they are the whole idea" },
    {
      kind: "cycle",
      title: "The agent loop is nine lines",
      centre: "until no tools",
      caption: "Every agent framework in existence is this loop plus error handling, state, observability and a pause point. Knowing that is what makes the frameworks legible rather than magical — and what makes 3.4's argument about not shipping this one land.",
      nodes: [
        { label: "call the model", sub: "with the whole history", tone: "violet", edge: "asked for tools" },
        {
          label: "execute every call",
          sub: "in the order returned",
          tone: "warn",
          edge: "one result each"
        },
        { label: "append the results", sub: "as ToolMessages", tone: "good", edge: "and go again" }
      ],
      t: "diagram",
      id: "dg-3_3-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "The agent loop in full, and one run (executed)",
      code: `from langchain_core.messages import HumanMessage
from langchain_core.tools import tool
from fake import FakeChatModel, ask, call, show

@tool
def lookup_order(order_id: str) -> str:
    """Look up an order by its id."""
    return f"{order_id}: shipped, arrives on 12 October"

@tool
def multiply(a: float, b: float) -> float:
    """Multiply two numbers."""
    return round(a * b, 2)

tools = [lookup_order, multiply]
tool_map = {t.name: t for t in tools}
model = FakeChatModel(
    [
        ask(call("lookup_order", order_id="A-1")),
        ask(call("multiply", a=3, b=19.99)),
        "Order A-1 arrives on the 12th. Three of them cost 59.97.",
    ]
)
bound = model.bind_tools(tools)

messages = [HumanMessage("Where is order A-1, and what do three at 19.99 cost?")]
while True:
    ai = bound.invoke(messages)
    messages.append(ai)
    if not ai.tool_calls:
        break  # no tools wanted: done
    for c in ai.tool_calls:
        messages.append(tool_map[c["name"]].invoke(c))
show(messages)`,
      out: `human   Where is order A-1, and what do three at 19.99 cost?
ai      -> lookup_order(order_id='A-1')
tool    A-1: shipped, arrives on 12 October
ai      -> multiply(a=3, b=19.99)
tool    59.97
ai      Order A-1 arrives on the 12th. Three of them cost 59.97.`,
      caption: "The termination condition is the line with `break`: the model stopped asking for tools."
    },
    {
      t: "callout",
      kind: "insight",
      title: "The model decides when to stop",
      body: [
        {
          t: "p",
          text: "There is no completion criterion in the code. The loop ends when the model returns a message with no tool calls, which means **the termination condition is a model judgement**, not a program one."
        },
        {
          t: "p",
          text: "That single fact explains most of what is difficult about agents. You cannot assert on how many steps a run will take, you cannot bound its cost in advance, and a model that keeps deciding it needs one more lookup will keep going until something external stops it. 3.7 adds that something."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "run",
      text: "Running it",
      sub: "Two tools, three model calls, six messages"
    },
    {
      kind: "trace",
      title: "2n + 2 messages, n + 1 model calls",
      caption: "Each tool round adds **exactly two** messages — the model's request and the tool's answer — and the final answer adds one more. So the arithmetic is fixed: **a run with n tool rounds produces 2n + 2 messages and invokes the model n + 1 times.** Which is the formula to have when reading a bill or a trace, because it turns \"the agent took a while\" into a number of model calls you can check against the transcript length.",
      left: "tool rounds",
      codeW: 150,
      vars: ["messages", "model calls"],
      steps: [
        { code: "0", state: ["2", "1"], tone: "good" },
        { code: "1", state: ["4", "2"], tone: "accent" },
        { code: "3", state: ["8", "4"], tone: "accent" },
        { code: "n", state: ["2n + 2", "n + 1"], changed: [0, 1], tone: "violet" }
      ],
      t: "diagram",
      id: "dg-3_3-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "2n + 2 messages, n + 1 calls (executed)",
      code: `rounds = sum(1 for m in messages if m.type == "ai" and m.tool_calls)
print(
    "rounds:",
    rounds,
    "| messages:",
    len(messages),
    "=",
    2 * rounds + 2,
    "| model calls:",
    len(model.seen),
    "=",
    rounds + 1,
)`,
      out: "rounds: 2 | messages: 6 = 6 | model calls: 3 = 3",
      caption: "Human, AI+call, Tool, AI+call, Tool, AI. Two rounds plus the answer."
    },
    {
      t: "p",
      text: "Each tool round adds exactly two messages: the model's request and the tool's answer. The final answer adds one more. So a run with *n* tool rounds produces 2n + 2 messages, and the model is invoked n + 1 times."
    },
    {
      t: "h2",
      n: "03",
      id: "growth",
      text: "What the model saw each time",
      sub: "The cost model of every agent"
    },
    {
      kind: "trace",
      title: "Every model call re-sends the whole transcript",
      caption: "Call 1 sends 1 message, call 2 sends 3, call 3 sends 5 — **the accumulated list, every time.** Which has a consequence worth stating plainly: **a tool returning a lot of text is expensive out of proportion to its usefulness**, because the result rides in every subsequent call. A tool that returns a 40 KB document and is used on step one is paid for again on steps two, three and four. 3.5 shows the same shape for conversation history and 13.1 prices it properly.",
      left: "model call",
      codeW: 140,
      vars: ["messages sent", "contents"],
      steps: [
        { code: "1", state: ["1", "Human"], tone: "good" },
        { code: "2", state: ["3", "Human, AI, Tool"], changed: [0], tone: "accent" },
        {
          code: "3",
          state: ["5", "Human, AI, Tool, AI, Tool"],
          changed: [0],
          tone: "warn",
          note: "a big tool result is paid for n times"
        }
      ],
      t: "diagram",
      id: "dg-3_3-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "The input grows by two each call (executed)",
      code: `for i, seen in enumerate(model.seen, 1):
    print(f"call {i}: {len(seen)} messages -> {', '.join(m.type for m in seen)}")`,
      out: `call 1: 1 messages -> human
call 2: 3 messages -> human, ai, tool
call 3: 5 messages -> human, ai, tool, ai, tool`,
      caption: "Each call re-sends everything before it."
    },
    {
      t: "callout",
      kind: "trap",
      title: "This is the quadratic again",
      body: [
        {
          t: "p",
          text: "3.5 shows the same shape for conversation history and 13.1 prices it properly. The mechanism here is identical: every model call re-sends the whole transcript, so a run with *n* tool rounds pays for the accumulated list *n + 1* times."
        },
        {
          t: "p",
          text: "The practical consequence is that **a tool returning a lot of text is expensive out of proportion to its usefulness**, because the result rides in every subsequent call. A tool that returns a 40 KB document and is used on step one is paid for again on steps two, three and four."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "missing",
      text: "What this loop is missing",
      sub: "Three things, and it is unsafe without them"
    },
    {
      kind: "layers",
      title: "Three things missing, and all three are in 3.7",
      caption: "The hand-written loop is worth writing **once**, so that every prebuilt agent afterwards is recognisable and so that when one misbehaves you know what it is doing. These three gaps are why you should not ship it. The first is the one with the misleading symptom: **a model that always asks for a tool never terminates**, and 3.7 shows that it fails with an error about *length* rather than about looping.",
      items: [
        {
          label: "No iteration cap",
          sub: "a model that always asks for a tool never terminates",
          tone: "crit"
        },
        { label: "No error handling", sub: "one tool raising kills the whole run", tone: "crit" },
        { label: "No unknown-tool guard", sub: "a hallucinated name is a KeyError", tone: "crit" }
      ],
      t: "diagram",
      id: "dg-3_3-04-3"
    },
    {
      t: "table",
      head: ["Missing", "Consequence"],
      rows: [
        ["no iteration cap", "a model that always asks for a tool never terminates"],
        ["no error handling", "a tool raising kills the whole run"],
        ["no unknown-tool guard", "a hallucinated name is a `KeyError`"]
      ]
    },
    {
      t: "p",
      text: "All three are in 3.7, and all three are why you should use a prebuilt agent rather than this. The loop is worth writing once so that every prebuilt afterwards is recognisable — and so that when one misbehaves, you know what it is doing."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Write the loop and trace it",
      difficulty: "advanced",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "Turn the loop into a generator that yields each step, with the input tokens of every model call. Add a limit for the number of calls. Compare the tokens of the first call with the sum of all calls."
        }
      ],
      requirements: [
        "Model steps, tool steps and the answer are different kinds",
        "Tokens come from `usage_metadata`",
        "A limit that ends with a result",
        "The factor between first call and total"
      ],
      hint: "`yield` inside the loop. The caller decides what to do with each step.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# the same loop as a generator: every step is visible, and its price is known
from dataclasses import dataclass

@dataclass
class Step:
    kind: str
    text: str
    tokens_in: int = 0

def run(question, model, tools, max_calls=6):
    table, messages, b = (
        {t.name: t for t in tools},
        [HumanMessage(question)],
        model.bind_tools(tools),
    )
    for _ in range(max_calls):
        ai = b.invoke(messages)
        messages.append(ai)
        used = ai.usage_metadata["input_tokens"]
        if not ai.tool_calls:
            yield Step("answer", ai.content, used)
            return
        yield Step(
            "model", ", ".join(f"{c['name']}({c['args']})" for c in ai.tool_calls), used
        )
        for c in ai.tool_calls:
            result = table[c["name"]].invoke(c)
            messages.append(result)
            yield Step("tool", result.content)
    yield Step("stopped", f"after {max_calls} calls")

steps = list(run("Where is A-1?", FakeChatModel(model.script), tools))
for s in steps:
    print(f"{s.kind:7} {s.tokens_in or '':3} {s.text}")
first, total = steps[0].tokens_in, sum(s.tokens_in for s in steps)
print(
    f"input tokens: first call {first}, all calls {total}, factor {total / first:.1f}"
)
print(
    list(
        run("x", FakeChatModel([ask(call("multiply", a=1, b=1))]), tools, max_calls=3)
    )[-1]
)`,
        out: `model     4 lookup_order({'order_id': 'A-1'})
tool        A-1: shipped, arrives on 12 October
model    13 multiply({'a': 3, 'b': 19.99})
tool        59.97
answer   14 Order A-1 arrives on the 12th. Three of them cost 59.97.
input tokens: first call 4, all calls 31, factor 7.8
Step(kind='stopped', text='after 3 calls', tokens_in=0)`,
        notes: [
          {
            t: "p",
            text: "A generator lets the caller show progress, stop, or measure, without a change in the loop."
          },
          {
            t: "p",
            text: "The factor between the first call and the sum is what a cost estimate from one call forgets."
          },
          {
            t: "p",
            text: "The limit ends a model that never stops. `stopped` is a result and not an exception, so the caller can explain it."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the agent that costs ten times the estimate",
      body: [
        {
          t: "p",
          text: "An agent is costed from a single model call and comes in at roughly ten times the estimate. Traffic matches the forecast and no prompt has changed."
        },
        {
          t: "p",
          text: "The estimate priced one call. A run with three tool rounds makes four, and each one re-sends everything before it — so the input tokens are not four times a prompt, they are the sum of a growing transcript. If any tool returns verbose output, that output is in every call after the one that fetched it."
        },
        {
          t: "p",
          text: "Two measurements make this tractable. Mean tool rounds per run tells you the multiplier, and mean characters returned per tool tells you which tool is inflating the transcript. The usual finding is one tool returning a full record where a summary would do, and the fix is in the tool rather than in the agent — return what the model needs to decide, not everything the API gave you."
        }
      ]
    }
  ],
  takeaways: [
    "**The agent loop is nine lines**: invoke, append, stop if no tool calls, otherwise execute each and append each, repeat.",
    "**Every agent framework is this loop plus error handling, state, observability and guards.**",
    "**The termination condition is a model judgement**, not a program one — the loop ends when the model stops asking.",
    "**So you cannot assert on step count or bound cost in advance.**",
    "**n tool rounds produce 2n + 2 messages and n + 1 model calls** — measured here as 2 rounds, 6 messages, 3 calls.",
    "**Each call re-sends the whole transcript**: the model saw 1, then 3, then 5 messages.",
    "**That is the same quadratic as conversation history**, from the same mechanism.",
    "**A verbose tool is expensive out of proportion to its usefulness**, because its output rides in every later call.",
    "**The loop has no iteration cap**, so a model that always asks for a tool never terminates.",
    "**No error handling**, so a raising tool kills the run; **no unknown-tool guard**, so a hallucinated name is a KeyError.",
    "**Write it once so every prebuilt agent is recognisable**, then use the prebuilt."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "What ends the agent loop?",
        options: [
          "A maximum step count set on the agent",
          "A reply with no tool calls: the model decides",
          "The list of tools being exhausted",
          "A terminal tool that signals completion"
        ],
        answer: 1,
        why: "The only termination check in the minimal loop is whether the reply contained tool calls, so the model decides when it is finished. That is why you cannot assert on how many steps a run takes or bound its cost in advance, and why an external iteration cap is necessary rather than optional — a model that keeps deciding it needs one more lookup will keep going until something stops it."
      },
      {
        stem: "A run has three tool rounds. How many model calls and messages?",
        options: [
          "3 calls and 6 messages",
          "4 calls and 8 messages",
          "3 calls and 8 messages",
          "4 calls and 6 messages"
        ],
        answer: 1,
        why: "Each tool round adds two messages — the model's request and the tool's answer — and the final prose answer adds one more, on top of the original question: 2n + 2. The model is invoked once per round plus once to produce the answer: n + 1. For n = 3 that is 8 messages and 4 calls, matching the measured 2 rounds giving 6 messages and 3 calls."
      },
      {
        stem: "Why is a tool that returns a 40 KB document unusually expensive?",
        options: [
          "Large payloads are billed at a higher rate",
          "It is re-sent and re-paid on every later step",
          "It forces the agent into more tool rounds",
          "It exceeds the provider's message size limit"
        ],
        answer: 1,
        why: "The transcript grows and is re-sent in full on every call, so output fetched on step one is in the input for steps two, three and four. That makes a verbose tool expensive out of proportion to how useful it is, and it is invisible unless you measure characters returned per tool. The fix belongs in the tool — return what the model needs to decide, not everything the API provided."
      },
      {
        stem: "Why write the loop by hand if you should use a prebuilt agent?",
        options: [
          "Prebuilt agents are not production-ready",
          "Every prebuilt is this loop, so you can debug it",
          "The hand-written version runs faster",
          "Prebuilts cannot make parallel tool calls"
        ],
        answer: 1,
        why: "The loop is nine lines and the hard part is everything around it — an iteration cap, tool error handling, an unknown-tool guard, state, streaming and a pause point, all of which a prebuilt supplies. Writing it once makes those additions legible rather than magical, which matters when an agent misbehaves and you need to reason about what it is actually doing."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "The agent loop",
    questions: [
      {
        level: "core",
        q: "Describe the agent loop.",
        strong: "A strong answer is nine lines and then the implications.",
        answer: [
          {
            t: "p",
            text: "Build a map from tool name to tool. Start a message list with the question. Then loop: invoke the model with the messages, append whatever came back, and if it contains no tool calls you are done. Otherwise, for each tool call, invoke the tool with its arguments and append a ToolMessage carrying the matching id. Repeat."
          },
          {
            t: "p",
            text: "That is the whole idea, and every agent framework in existence is that loop plus error handling, state, observability and guards."
          },
          {
            t: "p",
            text: "The property I would draw out is that the termination condition is a model judgement rather than a program one. There is no completion criterion in the code — the loop ends when the model stops asking for tools. So you cannot assert on how many steps a run will take or bound its cost in advance, and a model that keeps wanting one more lookup will keep going until something external stops it."
          },
          {
            t: "p",
            text: "The other thing worth knowing is the shape of the growth. n tool rounds give 2n plus 2 messages and n plus 1 model calls, and every call re-sends the whole transcript. I traced a two-round run: three model calls seeing one, then three, then five messages."
          }
        ]
      },
      {
        level: "advanced",
        q: "An agent costs ten times its estimate. Where do you look?",
        strong: "A strong answer reaches transcript growth and verbose tools.",
        answer: [
          {
            t: "p",
            text: "The estimate almost certainly priced one model call. An agent run with three tool rounds makes four calls, and each one re-sends everything before it, so the input tokens are not four times a prompt — they are the sum of a growing transcript."
          },
          {
            t: "p",
            text: "So the first measurement is mean tool rounds per run, which gives you the multiplier. The second is mean characters returned per tool, which usually finds the real problem."
          },
          {
            t: "p",
            text: "The usual finding is one tool returning a full API record where a summary would do. That output is fetched once and then paid for again on every subsequent call in the run, so a verbose tool is expensive completely out of proportion to how useful it is — and it is invisible unless you are specifically measuring it, because nothing about it looks like a cost decision."
          },
          {
            t: "p",
            text: "The fix is in the tool rather than the agent: return what the model needs in order to decide, not everything the API gave you. If the raw record is needed by your own code afterwards, that is what the content-and-artifact response format is for — a short string for the model and the full data for you."
          }
        ]
      },
      {
        level: "core",
        q: "What is the minimal loop missing?",
        strong: "A strong answer names three and what each costs.",
        answer: [
          { t: "p", text: "Three things, and it is correct without being safe." },
          {
            t: "p",
            text: "No iteration cap. A model that keeps asking for a tool never terminates, and because the termination condition is the model's judgement there is nothing in the code to stop it. Without a cap it runs until the context window fills, and then fails with a confusing error about length rather than about looping."
          },
          {
            t: "p",
            text: "No error handling. A tool that raises propagates straight out of the loop and kills the run, so a recoverable argument mistake becomes a 500 instead of the model correcting itself on the next step."
          },
          {
            t: "p",
            text: "No unknown-tool guard. If the model invents a tool name — which it does — the dictionary lookup is a KeyError. With a guard you can answer with a ToolMessage saying no such tool exists and listing the real ones, and the model usually recovers immediately."
          },
          {
            t: "p",
            text: "All three are exactly what a prebuilt agent gives you, which is the argument for using one. I would still write the loop once, because it is what makes a prebuilt debuggable when it does something surprising."
          }
        ]
      }
    ]
  }
});
