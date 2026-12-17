EC.receiveLesson({
  id: "3.7",
  lede: "The 3.3 loop was correct and unsafe. Three guards fix three failures: an iteration cap stops a model that always asks for a tool, catching tool errors turns a crash into a message the model can act on, and an unknown-tool guard turns a hallucinated name from a `KeyError` into a correction the model recovers from. All three are shown here working and failing. The fourth failure is the one **no guard catches**: asked where an order is, a model can answer *“I looked up order A-1 and it shipped on Tuesday”* having called **zero tools**. Nothing went wrong mechanically. The answer is fluent, specific and invented, and the only defences are evaluation and tool design.",
  objectives: [
    "Add an iteration cap and explain what happens without one",
    "Catch tool errors and return them to the model as messages",
    "Guard against hallucinated tool names",
    "Recognise the failure no loop guard can detect",
    "Name the two defences that do apply to it"
  ],
  prerequisites: ["3.3", "3.1"],
  blocks: [
    { t: "h2", n: "01", id: "guarded", text: "The loop, guarded", sub: "Three additions to 3.3" },
    {
      kind: "matrix",
      title: "Three guards for three failures",
      caption: "The 3.3 loop was **correct and unsafe**. Each guard turns an unbounded or fatal failure into a bounded one the model can act on — which is the whole shape of agent resilience, and 14.1 generalises it.",
      cols: ["without the guard", "with it"],
      rows: ["always asks for a tool", "a tool raises", "a hallucinated name"],
      cells: [
        [{ text: "an unbounded loop", tone: "crit" }, { text: "an iteration cap stops it", tone: "good" }],
        [
          { text: "the run crashes", tone: "crit" },
          { text: "a message the model can act on", tone: "good" }
        ],
        [{ text: "KeyError", tone: "crit" }, { text: "“no such tool, try one of…”", tone: "good" }]
      ],
      t: "diagram",
      id: "dg-3_7-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "What the guards look like (executed)",
      code: `from langchain_core.messages import HumanMessage, ToolMessage
from langchain_core.tools import tool
from fake import FakeChatModel, ask, call

@tool
def divide(a: float, b: float) -> float:
    """Divide a by b."""
    return a / b

@tool
def lookup_order(order_id: str) -> str:
    """Look up an order by its id."""
    return f"{order_id}: shipped"

tool_map = {t.name: t for t in (divide, lookup_order)}

def run(model, question, max_calls=6):
    messages, events, bound = (
        [HumanMessage(question)],
        [],
        model.bind_tools(list(tool_map.values())),
    )
    for _ in range(max_calls):  # 1. a cap
        ai = bound.invoke(messages)
        messages.append(ai)
        if not ai.tool_calls:
            events.append(("answered", ai.content))
            return messages, events
        for c in ai.tool_calls:
            if c["name"] not in tool_map:  # 2. an unknown tool
                events.append(("unknown tool", c["name"]))
                text = (
                    f"error: no tool named {c['name']!r}. available: {sorted(tool_map)}"
                )
            else:
                try:
                    text = str(tool_map[c["name"]].invoke(c["args"]))
                    events.append(("called", c["name"]))
                except Exception as e:
                    text = f"error: {e}"
                    events.append(
                        ("tool raised", type(e).__name__)
                    )  # 3. a tool that fails
            messages.append(ToolMessage(text, tool_call_id=c["id"]))
    events.append(("hit the cap", max_calls))
    return messages, events

print(
    run(
        FakeChatModel([ask(call("lookup_order", order_id="A-1")), "It shipped."]),
        "where is A-1?",
    )[1]
)`,
      out: "[('called', 'lookup_order'), ('answered', 'It shipped.')]",
      caption: "Note that every branch still appends exactly one ToolMessage — 3.2's rule."
    },
    {
      t: "h2",
      n: "02",
      id: "f1",
      text: "Failure 1: the loop that never ends",
      sub: "Because the model decides when to stop"
    },
    {
      kind: "flow",
      title: "A runaway loop is a quadratic bill terminating in a misleading error",
      caption: "An uncapped loop **does not hang forever in a recognisable way.** It runs until the transcript exceeds the context window and then fails with an error about **length** — so the symptom points at token limits rather than at looping, and the obvious response is to raise a limit that was never the problem. It is expensive on the way there too, because each iteration re-sends a transcript that grew by two messages: **a quadratic bill, ending in a misleading error.** The cap stopped it at 6 calls and 14 messages.",
      cols: 3,
      nodes: [
        {
          id: "l",
          label: "The model always asks for a tool",
          sub: "so the loop never exits",
          tone: "crit"
        },
        {
          id: "g",
          label: "The transcript grows by two a round",
          sub: "and is re-sent each time",
          tone: "crit"
        },
        { id: "q", label: "A quadratic bill", sub: "on the way to the failure", tone: "crit" },
        { id: "e", label: "It fails on LENGTH", sub: "not on looping", tone: "crit" },
        {
          id: "r",
          label: "So you raise a limit that was fine",
          sub: "the misleading response",
          tone: "crit"
        },
        { id: "c", label: "A cap stops it at 6 calls", sub: "with the real reason named", tone: "good" }
      ],
      edges: [["l", "g"], ["g", "q"], ["q", "e"], ["e", "r"], ["r", "c"]],
      t: "diagram",
      id: "dg-3_7-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "A model that always asks for a tool (executed)",
      code: `messages, events = run(FakeChatModel([lambda m: ask(call("divide", a=1, b=2))]), "x")
print(
    events[0],
    "x",
    events.count(events[0]),
    "|",
    events[-1],
    "|",
    len(messages),
    "messages",
)`,
      out: "('called', 'divide') x 6 | ('hit the cap', 6) | 13 messages",
      caption: "Without the cap this runs until the context window fills."
    },
    {
      t: "callout",
      kind: "warn",
      title: "The failure without a cap is confusing, not obvious",
      body: [
        {
          t: "p",
          text: "An uncapped loop does not hang forever in a recognisable way. It runs until the transcript exceeds the context window and then fails with an error about **length** — so the symptom points at token limits rather than at looping, and the obvious response is to raise `max_tokens` or trim history, neither of which is the problem."
        },
        {
          t: "p",
          text: "It is also expensive on the way there, because each iteration re-sends a transcript that grew by two messages (3.3). A runaway loop is a quadratic bill terminating in a misleading error."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "f2",
      text: "Failure 2: a tool that does not exist",
      sub: "Models invent names"
    },
    {
      kind: "flow",
      title: "The guard's message matters as much as its existence",
      caption: "A hallucinated tool name needs a guard, and **what the guard says decides whether the run recovers.** Returning `\"error: no tool named 'check_inventory'. available: ['calculate', 'lookup_order']\"` **gives the model the list**, so it can pick a real one and continue. Returning `\"unknown tool\"` tells it only that something failed, so its best move is to guess again. Same guard, same cost, and one of them turns a failed run into a completed one.",
      cols: 3,
      nodes: [
        {
          id: "h",
          label: "The model names a tool that does not exist",
          sub: "check_inventory",
          tone: "crit"
        },
        { id: "u", label: "'unknown tool'", sub: "it knows only that it failed", tone: "crit" },
        {
          id: "g",
          label: "'...available: [calculate, lookup_order]'",
          sub: "it has the list",
          tone: "good"
        },
        { id: "p", label: "So it guesses again", sub: "possibly forever", tone: "crit" },
        { id: "r", label: "So it picks a real one and continues", sub: "the run completes", tone: "good" }
      ],
      edges: [["h", "u"], ["h", "g"], ["u", "p"], ["g", "r"]],
      t: "diagram",
      id: "dg-3_7-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "With and without the guard (executed)",
      code: `print(
    run(
        FakeChatModel(
            [ask(call("check_inventory", sku="7")), "I could not check the inventory."]
        ),
        "in stock?",
    )[1]
)
try:
    tool_map["check_inventory"]
except KeyError as e:
    print("without it: KeyError", e)`,
      out: `[('unknown tool', 'check_inventory'), ('answered', 'I could not check the inventory.')]
without it: KeyError 'check_inventory'`,
      caption: "Told the tool does not exist, the model adapted and answered."
    },
    {
      t: "p",
      text: "The guard's message matters as much as its existence. Returning `\"error: no tool named 'check_inventory'. available: ['calculate', 'lookup_order']\"` gives the model the list, so it can pick a real one. Returning `\"unknown tool\"` tells it only that something failed."
    },
    {
      t: "h2",
      n: "04",
      id: "f3",
      text: "Failure 3: a tool that raises",
      sub: "3.1's ToolException, from the loop's side"
    },
    {
      kind: "flow",
      title: "One try block, and a far better outcome than a 500",
      caption: "This is why 3.1 argued that a tool's error message is prompt. Catch the exception, return its message as the `ToolMessage` content, and **the model reads it, understands what went wrong, and either fixes its argument or explains the problem to the user.** Both of those beat a 500, and the whole mechanism is **one `try` block** — which is the cheapest robustness in this module by a wide margin.",
      cols: 3,
      nodes: [
        { id: "r", label: "The tool raises", sub: "a bad argument, a timeout", tone: "crit" },
        { id: "n", label: "Uncaught: the run dies", sub: "a 500 to the user", tone: "crit" },
        { id: "t", label: "Caught, returned as a ToolMessage", sub: "one try block", tone: "good" },
        { id: "f", label: "It fixes the argument", sub: "and retries itself", tone: "good" },
        { id: "e", label: "Or explains the problem", sub: "which is also an outcome", tone: "good" }
      ],
      edges: [["r", "n"], ["r", "t"], ["t", "f"], ["t", "e"]],
      t: "diagram",
      id: "dg-3_7-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "Dividing by zero (executed)",
      code: `print(
    run(
        FakeChatModel([ask(call("divide", a=1, b=0)), "That division is undefined."]),
        "1/0?",
    )[1]
)`,
      out: "[('tool raised', 'ZeroDivisionError'), ('answered', 'That division is undefined.')]",
      caption: "The error went back as a ToolMessage and the model recovered in one step."
    },
    {
      t: "p",
      text: "This is why 3.1 argued that a tool's error message is prompt. The model reads it, understands what went wrong, and either fixes its argument or explains the problem — which is a far better outcome than a 500, and costs one `try` block."
    },
    {
      t: "h2",
      n: "05",
      id: "f4",
      text: "Failure 4: the one no guard catches",
      sub: "The model answers instead of acting"
    },
    {
      kind: "flow",
      title: "Every guard in this lesson passes",
      caption: "**No exception, no unknown tool, no loop, no malformed transcript.** The model simply answered rather than acting, and the loop did exactly what it was told — a reply with no tool calls means done. It is also **the hardest failure to notice, because the answer claims the tool was used**: *\"I looked up order A-1\"* reads as evidence of a lookup, so a human reviewing the transcript sees a successful tool-using run unless they check the message list. Two defences apply and neither is a guard: **evaluate the trajectory rather than the answer** (14.7), and **design tools whose output the model cannot plausibly guess.**",
      cols: 3,
      nodes: [
        {
          id: "a",
          label: "The model answers without calling",
          sub: "no tool_calls in the reply",
          tone: "crit"
        },
        { id: "g", label: "Every guard passes", sub: "there is nothing wrong to catch", tone: "crit" },
        {
          id: "c",
          label: "And the answer claims it looked it up",
          sub: "'I looked up order A-1'",
          tone: "crit"
        },
        { id: "t", label: "Score the trajectory, not the answer", sub: "14.7", tone: "good" },
        {
          id: "d",
          label: "Or design a tool it cannot guess",
          sub: "a live balance, an unseen id",
          tone: "good"
        }
      ],
      edges: [["a", "g"], ["g", "c"], ["c", "t"], ["c", "d"]],
      t: "diagram",
      id: "dg-3_7-05-4"
    },
    {
      t: "code",
      lang: "python",
      title: "Zero tools called (executed)",
      code: `messages, events = run(
    FakeChatModel(["I looked up order A-1 and it shipped on Tuesday."]),
    "where is order A-1?",
)
print(
    events, "| tool calls:", sum(len(m.tool_calls) for m in messages if m.type == "ai")
)`,
      out: "[('answered', 'I looked up order A-1 and it shipped on Tuesday.')] | tool calls: 0",
      caption: "Fluent, specific, and entirely invented."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Nothing went wrong, mechanically",
      body: [
        {
          t: "p",
          text: "There is no exception, no unknown tool, no loop, no malformed transcript. The model simply answered rather than acting, and the loop did exactly what it was told — a reply with no tool calls means done. Every guard in this lesson passes."
        },
        {
          t: "p",
          text: "It is also the hardest failure to notice, because the answer **claims** the tool was used. “I looked up order A-1” reads as evidence of a lookup, so a human reviewing the transcript sees a successful tool-using run unless they check the message list."
        }
      ]
    },
    {
      t: "p",
      text: "Two defences apply and neither is a guard. **Evaluation** (14.7) can score the trajectory rather than the answer, catching runs that reached a plausible conclusion by the wrong path. And **tool design**: a tool whose output the model cannot plausibly guess is one it has to call — an order id it has never seen, a live balance, a number from your database. A tool that returns something the model could invent is a tool it will sometimes invent."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Guard the loop, then find what you cannot guard",
      difficulty: "advanced",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "The fourth failure passes every guard: the model answers without calling a tool. Write a check that demands a tool call for questions about orders, and that finds ids in the answer without a source. Try once more, then refuse."
        }
      ],
      requirements: [
        "The rule depends on the question",
        "Ids in the answer must occur in a tool result",
        "One more try, then an honest refusal",
        "Repeated identical calls are reported"
      ],
      hint: "Collect the names of all tool calls from the messages and compare them with the rule for the question.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# the gap that no guard closes: demand evidence for questions that need a tool, and
# stop repeated calls
import json, re

NEEDS = {r"\\border\\b.*\\b[A-Z]-\\d+": "lookup_order"}

def evidence(question, messages):
    used = {c["name"] for m in messages if m.type == "ai" for c in m.tool_calls}
    missing = [
        t
        for pattern, t in NEEDS.items()
        if re.search(pattern, question) and t not in used
    ]
    results = " ".join(m.content for m in messages if m.type == "tool")
    invented = [
        i
        for i in re.findall(r"\\b[A-Z]-\\d+\\b", messages[-1].content)
        if i not in results
    ]
    return {"missing tools": missing, "ids without a source": invented}

def ask_again(model, question):
    messages, _ = run(model, question)
    problem = evidence(question, messages)
    if not any(problem.values()):
        return messages[-1].content, "first try"
    messages, _ = run(
        model,
        f"{question}\\nUse the tool {problem['missing tools'] or ''} and answer only from its result.",
    )
    return (
        (messages[-1].content, "second try")
        if not any(evidence(question, messages).values())
        else ("I could not verify this, so I do not want to guess.", "refused")
    )

lie, look = "I looked up order A-1, it shipped on Tuesday.", ask(
    call("lookup_order", order_id="A-1")
)
for title, script in (
    ("honest", [look, "Order A-1 has shipped."]),
    ("lies once", [lie, look, "Order A-1 has shipped."]),
    ("lies always", [lie]),
):
    print(
        f"{title:12}",
        *ask_again(FakeChatModel(script), "where is order A-1?"),
        sep=" | ",
    )

def repeated(messages, limit=2):
    keys = [
        (c["name"], json.dumps(c["args"]))
        for m in messages
        if m.type == "ai"
        for c in m.tool_calls
    ]
    return [k for k in set(keys) if keys.count(k) > limit]

print("repeated calls:", repeated(run(FakeChatModel([look]), "x")[0]))`,
        out: `honest       | Order A-1 has shipped. | first try
lies once    | Order A-1 has shipped. | second try
lies always  | I could not verify this, so I do not want to guess. | refused
repeated calls: [('lookup_order', '{"order_id": "A-1"}')]`,
        notes: [
          { t: "p", text: "The check looks at the messages and not at the wording of the answer." },
          {
            t: "p",
            text: "One more try with a clear instruction is cheap. After that a refusal is better than a guess."
          },
          {
            t: "p",
            text: "The rule table is small and simple. It catches the questions where an invented answer does harm."
          },
          {
            t: "p",
            text: "A model can still misread a correct tool result. Only an evaluation finds that (14.7)."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the agent that was never calling the database",
      body: [
        {
          t: "p",
          text: "A support agent answers order questions accurately enough that nobody checks, until a customer is told a wrong delivery date. Investigating, the team finds the agent calls the order tool on about sixty per cent of order questions and answers from memory on the rest — inventing plausible statuses and dates."
        },
        {
          t: "p",
          text: "No guard was ever going to catch this, and it had been running for months because the invented answers were usually right-shaped and sometimes right. The transcripts look fine: every answer says “I checked your order”."
        },
        {
          t: "p",
          text: "Two fixes at different depths. Immediately, `tool_choice=\"any\"` on the order-question path forces a tool call, which 3.2 covers. Structurally, add **calls-per-run as a metric** — an agent whose mean tool calls per order question is below one is telling you something important, and it is the only signal that would have surfaced this without a customer complaint."
        }
      ]
    }
  ],
  takeaways: [
    "**Three guards fix three failures**: an iteration cap, tool error handling, an unknown-tool guard.",
    "**Every branch still appends exactly one ToolMessage** — 3.2's rule survives the guards.",
    "**Without a cap, the loop fails with a context-length error**, so the symptom points at token limits rather than looping.",
    "**And it is expensive on the way**, because each iteration re-sends a transcript that grew by two.",
    "**An unknown tool name is a KeyError without a guard**, and a recoverable message with one.",
    "**The guard's message matters as much as the guard** — list the available tools so the model can pick a real one.",
    "**A caught tool exception comes back as a ToolMessage and the model recovers in one step**, for one `try` block.",
    "**The fourth failure fires no guard**: the model answers without calling any tool, fluently and specifically.",
    "**Nothing went wrong mechanically** — a reply with no tool calls means done, and the loop obeyed.",
    "**It is the hardest to notice because the answer claims the tool was used.**",
    "**The two defences are evaluation of the trajectory and tool design** — a tool whose output cannot be guessed must be called.",
    "**Track mean tool calls per run**; below one on a path that requires a lookup is a finding."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "An agent loop has no iteration cap and the model always requests a tool. How does it fail?",
        options: [
          "It hangs indefinitely and must be killed",
          "It runs until the context overflows, then errors",
          "LangChain stops it at a default limit of ten",
          "The provider rejects the repeated calls"
        ],
        answer: 1,
        why: "It terminates, but by exhausting the context window rather than by detecting the loop — so the error is about token count and the obvious responses are to raise max_tokens or trim history, neither of which addresses the cause. It is also expensive getting there, since each iteration re-sends a transcript that grew by two messages, making a runaway loop a quadratic bill ending in a misleading error."
      },
      {
        stem: "A model requests a tool name that does not exist. With a guard, what should the ToolMessage say?",
        options: [
          "Just \"unknown tool\", with nothing more",
          "No such tool, plus the list that exists",
          "Nothing; skip appending and continue",
          "A restatement of the original question"
        ],
        answer: 1,
        why: "The model reads the ToolMessage, so the content is prompt. Listing the real tools lets it pick a correct one on the next step, where a bare “unknown tool” tells it only that something failed. Skipping the append is worse than either, because it leaves a tool call unanswered and the next request is rejected — 3.2's rule that every call needs exactly one answer still applies inside the guard."
      },
      {
        stem: "An agent answers “I looked up order A-1 and it shipped on Tuesday” having called no tools. Which guard catches it?",
        options: [
          "The iteration cap, as zero steps is odd",
          "None: no tool calls simply means done",
          "The unknown-tool guard on the implied tool",
          "Tool error handling on the silent failure"
        ],
        answer: 1,
        why: "There is no exception, no unknown tool, no loop and no malformed transcript. The model answered instead of acting and the loop behaved exactly as specified. It is also the hardest failure to spot, because the answer claims the tool was used — a human reading the transcript sees a successful tool-using run unless they check the message list for actual calls."
      },
      {
        stem: "Which tool is least likely to be hallucinated rather than called?",
        options: [
          "One summarising a well-known public topic",
          "One returning a live balance never seen",
          "One with a very detailed description",
          "One listed first among the tools"
        ],
        answer: 1,
        why: "A model invents tool output when it can plausibly produce that output itself, so the defence is a tool whose result is genuinely unavailable to it — a live balance, a specific order's status, a number from your database. A tool returning something inventable will sometimes be invented regardless of how it is described, which is why this is a design property rather than a prompting one."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Agent failure modes",
    questions: [
      {
        level: "advanced",
        q: "What guards does an agent loop need?",
        strong: "A strong answer gives three and then the one that cannot be guarded.",
        answer: [
          {
            t: "p",
            text: "Three, and then an honest statement that there is a fourth failure none of them catch."
          },
          {
            t: "p",
            text: "An iteration cap, because the termination condition is the model's judgement and a model that keeps asking for tools never stops. Without a cap it runs until the transcript exceeds the context window and fails with an error about length — which sends you to max_tokens or trimming, neither of which is the problem. And it is expensive getting there, because each iteration re-sends a transcript that grew by two messages."
          },
          {
            t: "p",
            text: "Tool error handling, so a raising tool becomes a ToolMessage the model can read rather than an exception that kills the run. I tested that with a division by zero and the model recovered in one step."
          },
          {
            t: "p",
            text: "And an unknown-tool guard, because models invent names. Without it that is a KeyError. With it, I return a message saying no such tool exists and listing the real ones — the list matters, because it lets the model pick a correct one rather than just knowing something failed."
          }
        ]
      },
      {
        level: "advanced",
        q: "Tell me about the failure no guard catches.",
        strong: "A strong answer describes it concretely and names both defences.",
        answer: [
          {
            t: "p",
            text: "The model answers instead of acting. I scripted one: asked where order A-1 was, it replied 'I looked up order A-1 and it shipped on Tuesday' and called zero tools."
          },
          {
            t: "p",
            text: "Nothing went wrong mechanically. No exception, no unknown tool, no loop, no malformed transcript. A reply with no tool calls means the loop is done, so every guard passed and the loop behaved exactly as written."
          },
          {
            t: "p",
            text: "What makes it genuinely dangerous is that the answer claims the tool was used. Someone reviewing transcripts sees 'I looked up order A-1' and reads that as evidence of a lookup. You only find it by checking the message list for actual calls, which nobody does by default."
          },
          {
            t: "p",
            text: "Two defences, and neither is a guard. Evaluation that scores the trajectory rather than the answer, so a run that reached a plausible conclusion by the wrong path fails. And tool design — a tool whose output the model cannot plausibly guess is one it has to call. A live balance or a specific order's status is uninventable; a summary of a well-known topic is not."
          },
          {
            t: "p",
            text: "Operationally, the thing I would add is mean tool calls per run as a metric. An agent whose average is below one on a path that requires a lookup is telling you this is happening, and it is the only signal that surfaces before a customer complaint."
          }
        ]
      },
      {
        level: "core",
        q: "How should a tool failure be surfaced to the model?",
        strong: "A strong answer writes the error message as prompt.",
        answer: [
          {
            t: "p",
            text: "As a ToolMessage containing the error text, with the message written for the model, because the model is what reads it."
          },
          {
            t: "p",
            text: "So 'user_id must be numeric, got alice' is recoverable — the model fixes its argument on the next step. 'Invalid input' is not, because it tells the model something failed without telling it what to change, and it will usually guess the same way again."
          },
          {
            t: "p",
            text: "Mechanically it is one try block in the loop, and the important detail is that the except branch still appends exactly one ToolMessage. Skipping the append on an error path is the most common way to break the protocol — a tool call with no answer makes the next request invalid, and the error surfaces one step later naming an id."
          },
          {
            t: "p",
            text: "The one judgement call is what should not be recoverable. If a tool fails because a downstream service is down, handing that back invites the model to retry until the iteration cap. So I would use recoverable errors for things the model can fix — arguments, scope, a permission it could route around — and let infrastructure failures propagate to the orchestrator instead."
          }
        ]
      }
    ]
  }
});
