EC.receiveLesson({
  id: "3.2",
  lede: "The tool protocol is two ordinary messages and an id. `bind_tools` attaches the definitions; the model replies with an **`AIMessage` whose content is empty and whose `tool_calls` list is populated**; you execute the call and append a **`ToolMessage` carrying the matching `tool_call_id`**. That id is the whole mechanism, and it becomes load-bearing the moment a model issues two calls in one turn — you must append one ToolMessage per call, each correctly matched. Missing one is the most common tool-protocol bug there is, because the provider rejects the *next* request for a call that went unanswered.",
  objectives: [
    "Attach tools with bind_tools and read what comes back",
    "Execute a tool call and answer it with a correctly-matched ToolMessage",
    "Handle parallel tool calls in a single turn",
    "Explain what happens when a call goes unanswered",
    "Use tool_choice to force or forbid tool use"
  ],
  prerequisites: ["3.1"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "bind",
      text: "bind_tools and the reply",
      sub: "An assistant turn whose content is a request"
    },
    {
      kind: "steps",
      title: "The tool protocol is two messages and an id",
      caption: "There is no hidden machinery. The `tool_call_id` is the whole correspondence mechanism — it is how a result is matched to the request that asked for it, which is what makes parallel tool calls possible at all.",
      items: [
        {
          label: "bind_tools([lookup_order])",
          desc: "attaches the definitions to the model; returns a new bound model",
          tone: "accent",
          code: "your code"
        },
        {
          label: "AIMessage(content=“”, tool_calls=[…])",
          desc: "content is EMPTY and tool_calls is populated — the model asked, it did not answer",
          tone: "violet",
          code: "the model"
        },
        {
          label: "execute the call yourself",
          desc: "the model cannot run anything; nothing happens unless you do it",
          tone: "warn",
          code: "your code"
        },
        {
          label: "ToolMessage(content, tool_call_id=…)",
          desc: "appended to the history, carrying the id it is answering",
          tone: "good",
          code: "your code"
        }
      ],
      t: "diagram",
      id: "dg-3_2-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "What comes back (executed)",
      code: `import json
from typing import Annotated
from langchain_core.messages import HumanMessage, ToolMessage
from langchain_core.tools import InjectedToolArg, tool
from fake import FakeChatModel, ask, call, show

@tool
def multiply(a: int, b: int) -> int:
    """Multiply two numbers."""
    return a * b

@tool
def lookup_order(order_id: str) -> str:
    """Look up an order by its id."""
    return json.dumps({"id": order_id, "status": "shipped", "eta": "2026-10-12"})

model = FakeChatModel([ask(call("multiply", a=42, b=17)), "It is 714."])
bound = model.bind_tools([multiply, lookup_order])
r = bound.invoke([HumanMessage("what is 42 times 17?")])
print(type(r).__name__, "| content:", repr(r.content), "| tools offered:", model.tools)
print([{k: c[k] for k in ("name", "args", "type")} for c in r.tool_calls])`,
      out: `AIMessage | content: '' | tools offered: ['multiply', 'lookup_order']
[{'name': 'multiply', 'args': {'a': 42, 'b': 17}, 'type': 'tool_call'}]`,
      caption: "Empty content, a populated tool_calls list. Not a special message type."
    },
    {
      t: "p",
      text: "1.2 made this point and it is worth repeating here because everything else depends on it: there is no `ToolCallMessage`. A request to call a tool is an assistant turn, exactly like a prose answer, whose content happens to be structured."
    },
    {
      t: "h2",
      n: "02",
      id: "answer",
      text: "Executing and answering",
      sub: "The id ties the two together"
    },
    {
      kind: "trace",
      title: "The transcript shape a tool call produces",
      caption: "Three messages for one tool round, and the middle one is the shape worth memorising: **an `AIMessage` whose content is empty and whose `tool_calls` carries the request.** The `ToolMessage` answering it is tied back by `tool_call_id`, not by position — which is what §03 is about, because the ids are the only thing connecting a request to its answer when there are several.",
      left: "message",
      codeW: 130,
      vars: ["content", "the mechanism"],
      steps: [
        { code: "Human", state: ["what is 42 times 17?", ""], tone: "accent" },
        { code: "AI", state: ["(empty)", "tool_calls=[('calculate', ...)]"], changed: [1], tone: "violet" },
        { code: "Tool", state: ["714", "id=c1, tying it back"], tone: "good" }
      ],
      t: "diagram",
      id: "dg-3_2-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "One round trip (executed)",
      code: `tool_map = {t.name: t for t in (multiply, lookup_order)}
c = r.tool_calls[0]
answer = tool_map[c["name"]].invoke(
    c
)  # a complete tool call in, a ToolMessage with the right id out
messages = [HumanMessage("what is 42 times 17?"), r, answer]
messages.append(bound.invoke(messages))
show(messages)
print("ids match:", answer.tool_call_id == c["id"])`,
      out: `human   what is 42 times 17?
ai      -> multiply(a=42, b=17)
tool    714
ai      It is 714.
ids match: True`,
      caption: "The question, the request, the result, the answer. The model was called twice."
    },
    {
      t: "callout",
      kind: "mental",
      title: "Mental model: a tool call is a conversation",
      body: [
        {
          t: "p",
          text: "The model asks, something answers, and the answer joins the transcript. That is why the result has to be a message rather than a return value — the model's next turn reads the whole list, so the tool's output must be *in* the list to be visible."
        },
        {
          t: "p",
          text: "It also explains why tool output counts against the context window exactly like everything else. A tool that returns a 40 KB JSON blob has put 40 KB into every subsequent turn of the conversation, which 13.1 prices."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "parallel",
      text: "Several calls in one turn",
      sub: "Where the id stops being decoration"
    },
    {
      kind: "flow",
      title: "The error arrives one step after the mistake",
      caption: "If an `AIMessage` contains two tool calls and you append only one `ToolMessage`, the conversation is malformed — and **the failure does not happen when you build the list.** It happens on the **next** model call, when the provider rejects a transcript containing an unanswered call id. That displacement is what makes it hard to debug: **the error names the unanswered id rather than the code path that skipped it**, and the usual cause is a loop that `break`s or `continue`s on the first failure. The rule is mechanical: **one ToolMessage per call, including the ones that failed.**",
      cols: 3,
      nodes: [
        { id: "t", label: "Two tool calls in one AIMessage", sub: "ids a and b", tone: "accent" },
        {
          id: "o",
          label: "A loop breaks on the first failure",
          sub: "one ToolMessage appended",
          tone: "crit"
        },
        { id: "n", label: "Nothing fails here", sub: "the list builds fine", tone: "crit" },
        { id: "x", label: "The NEXT model call rejects it", sub: "naming the unanswered id", tone: "crit" },
        {
          id: "r",
          label: "One ToolMessage per call",
          sub: "failures answered with an error string",
          tone: "good"
        }
      ],
      edges: [["t", "o"], ["o", "n"], ["n", "x"], ["x", "r"]],
      t: "diagram",
      id: "dg-3_2-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "Two calls, two answers (executed)",
      code: `both = ask(call("multiply", a=42, b=17), call("lookup_order", order_id="A-1"))
answers = [tool_map[c["name"]].invoke(c) for c in both.tool_calls]
for m in answers:
    print(m.name, m.content)

def check(messages):  # what a provider checks before it answers
    asked = [c["id"] for m in messages if m.type == "ai" for c in m.tool_calls]
    given = [m.tool_call_id for m in messages if m.type == "tool"]
    return (
        "ok"
        if sorted(asked) == sorted(given)
        else f"missing answers: {len(set(asked) - set(given))}"
    )

print(check([both, *answers]), "|", check([both, answers[0]]))`,
      out: `multiply 714
lookup_order {"id": "A-1", "status": "shipped", "eta": "2026-10-12"}
ok | missing answers: 1`,
      caption: "One ToolMessage per call, each carrying the id it answers."
    },
    {
      t: "callout",
      kind: "trap",
      title: "An unanswered call breaks the next request",
      body: [
        {
          t: "p",
          text: "If an AIMessage contains two tool calls and you append only one ToolMessage, the conversation is malformed. The failure does not happen when you build the list — it happens on the **next** model call, when the provider rejects a transcript containing a request with no response."
        },
        {
          t: "p",
          text: "That displacement is what makes it hard to debug: the error arrives one step after the mistake, and it names the unanswered id rather than the code path that skipped it. The usual cause is a loop that `break`s or `continue`s on the first failure."
        }
      ]
    },
    {
      t: "p",
      text: "The rule is mechanical and worth enforcing in code: **iterate over every call, and append exactly one ToolMessage for each, including the ones that failed.** A failure is answered with an error string, not with silence — which is the same point 3.1 made about `ToolException`."
    },
    {
      t: "h2",
      n: "04",
      id: "choice",
      text: "tool_choice",
      sub: "Forcing, forbidding and letting it decide"
    },
    {
      kind: "matrix",
      title: "Four settings, and the one that is about side effects rather than choice",
      caption: "The first three constrain **which** tool; the fourth constrains **how many at once**. `parallel_tool_calls=False` is the one to reach for when calls have side effects or order matters — two concurrent writes to the same record is a correctness problem that no amount of tool-choice tuning addresses. And `\"any\"` is the setting for when **answering from memory is never acceptable**, which is 3.7's failure 4 made impossible by construction.",
      cols: ["Meaning", "When"],
      rows: ["auto", "any", "a named tool", "parallel_tool_calls=False"],
      cells: [
        ["the model decides", "a real agent - the default"],
        [
          { text: "it must call some tool", tone: "violet" },
          { text: "answering from memory is never acceptable", tone: "good" }
        ],
        ["it must call this one", "argument extraction"],
        [
          { text: "at most one call per turn", tone: "violet" },
          { text: "order matters, or calls have side effects", tone: "crit" }
        ]
      ],
      t: "diagram",
      id: "dg-3_2-04-3"
    },
    {
      t: "table",
      head: ["Setting", "Meaning", "When"],
      rows: [
        ["`\"auto\"`", "the model decides (default)", "a real agent"],
        ["`\"any\"`", "the model must call *some* tool", "when answering from memory is never acceptable"],
        ["`\"calculate\"`", "the model must call *this* tool", "argument extraction"],
        [
          "`parallel_tool_calls=False`",
          "at most one call per turn",
          "when order matters or calls have side effects"
        ]
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "Forcing one tool is structured output again",
      body: [
        {
          t: "p",
          text: "`tool_choice=\"calculate\"` turns the model into an argument extractor: it is not deciding anything, it is filling a schema from natural language. That is exactly what `with_structured_output` does in 1.5 — same mechanism, different entry point."
        },
        {
          t: "p",
          text: "Which is useful to know, because it means the failure mode is the same too. If the model cannot produce the arguments it may produce none, and you are back to checking for an empty `tool_calls` list rather than assuming one is there."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "An argument the model must never choose (executed)",
      code: `@tool
def refund(order_id: str, user_id: Annotated[str, InjectedToolArg]) -> str:
    """Refund an order."""
    return f"refunded {order_id} for {user_id}"

print(
    "shown to the model:",
    list(refund.tool_call_schema.model_json_schema()["properties"]),
)
wanted = call(
    "refund", order_id="A-1", user_id="somebody else"
)  # the model, or an injected text, tries it anyway
safe = {
    **wanted,
    "args": {**wanted["args"], "user_id": "u-17"},
}  # the session always wins
print(refund.invoke(safe).content)`,
      out: `shown to the model: ['order_id']
refunded A-1 for u-17`,
      caption: "The annotation **removes** the parameter from the schema the model sees. Your code must still overwrite the value."
    },
    {
      t: "p",
      text: "Which is a security boundary rather than a convenience. A `user_id` the model can fill is a `user_id` the model can get wrong — or be talked into changing by a retrieved document (7.6) — so the parameters that decide **whose** data a tool touches are exactly the ones that must not appear in the tool schema. `InjectedState` is the same move for graph state: the tool can read the conversation without the model having to pass it, which it could not do faithfully anyway."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Run the protocol by hand",
      difficulty: "core",
      minutes: 26,
      body: [
        {
          t: "p",
          text: "Execute all tool calls of one message: in parallel, with the results in the order of the calls, and with an answer for unknown tools, wrong arguments and failing tools."
        }
      ],
      requirements: [
        "One `ToolMessage` for each call, always",
        "Parallel execution",
        "Errors have `status=\"error\"` and a useful text",
        "A check that all ids are answered"
      ],
      hint: "`tool.invoke(tool_call)` returns a `ToolMessage` with the right id.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# run all calls of one turn: in parallel, in order, with an answer for every single one
import time
from concurrent.futures import ThreadPoolExecutor

@tool
def slow(x: int) -> int:
    """Wait a little."""
    time.sleep(0.1)
    return x

@tool
def broken(x: int) -> int:
    """Always fails."""
    raise ConnectionError("service is down")

TOOLS = {t.name: t for t in (multiply, slow, broken)}

def run_one(c):
    if c["name"] not in TOOLS:
        return ToolMessage(
            f"error: no tool {c['name']!r}. Available: {sorted(TOOLS)}",
            tool_call_id=c["id"],
            status="error",
        )
    try:
        return TOOLS[c["name"]].invoke(c)
    except Exception as e:
        return ToolMessage(
            f"error: {type(e).__name__}: {str(e).splitlines()[0]}",
            tool_call_id=c["id"],
            status="error",
        )

def run_all(ai):
    with ThreadPoolExecutor(8) as pool:
        return list(pool.map(run_one, ai.tool_calls))

ai = ask(
    call("slow", x=1),
    call("broken", x=1),
    call("teleport"),
    call("multiply", a="x", b=2),
    call("slow", x=2),
)
start = time.perf_counter()
out = run_all(ai)
for m in out:
    print(f"{m.status:8} {m.content[:75]}")
print(
    check([ai, *out]),
    "| faster than one after another:",
    time.perf_counter() - start < 0.19,
)`,
        out: `success  1
error    error: ConnectionError: service is down
error    error: no tool 'teleport'. Available: ['broken', 'multiply', 'slow']
error    error: ValidationError: 1 validation error for multiply
success  2
ok | faster than one after another: True`,
        notes: [
          {
            t: "p",
            text: "Every call has exactly one answer, also the unknown tool and the one that failed."
          },
          { t: "p", text: "`pool.map` keeps the order of the calls." },
          { t: "p", text: "The errors say what is available. The model can use that in its next turn." },
          {
            t: "p",
            text: "Run calls in parallel only if they are independent. Two payments in one turn should run one after the other."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the error that names an id",
      body: [
        {
          t: "p",
          text: "An agent fails intermittently with a provider error complaining about a tool call id with no corresponding response. It never happens in testing, the id in the message is meaningless, and the stack trace points at the model call rather than at anything that looks wrong."
        },
        {
          t: "p",
          text: "Somewhere the loop stopped early. The common shapes are a `break` after the first tool error, a `continue` that skips appending on an exception path, or a filter that drops calls for tools the agent decided not to run. Each leaves a request in the transcript with no answer, and the next model call is where it surfaces."
        },
        {
          t: "p",
          text: "It is absent in testing because single-tool-call turns are the norm and parallel calls are what expose it — so the trigger is a question that happens to need two lookups. The fix is structural rather than a patch: make the loop append exactly one ToolMessage per call unconditionally, with failures answered by an error string, so there is no code path that can skip one."
        }
      ]
    }
  ],
  takeaways: [
    "**`bind_tools` attaches definitions; the reply is an `AIMessage` with empty content and a `tool_calls` list.**",
    "**There is no ToolCallMessage** — a tool request is an assistant turn whose content is structured.",
    "**`ToolMessage` answers it, carrying the matching `tool_call_id`**, and that id is the entire mechanism.",
    "**The result has to be a message because the model's next turn reads the whole list.**",
    "**So tool output counts against the context window** — a 40 KB JSON return rides in every later turn.",
    "**One AIMessage can contain several calls**, and the ids are the only thing distinguishing the answers.",
    "**An unanswered call breaks the NEXT request**, so the error arrives one step after the mistake.",
    "**The usual cause is a loop that breaks or continues on a failure path.**",
    "**Append exactly one ToolMessage per call, including for failures**, answered with an error string.",
    "**`tool_choice=\"any\"` forbids answering from memory; a named tool turns the model into an argument extractor**, which is 1.5's structured output again.",
    "**`parallel_tool_calls=False` when order matters or calls have side effects.**"
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A model issues two tool calls in one turn and you append only one ToolMessage. When does it fail?",
        options: [
          "Immediately, when the ToolMessage is built",
          "On the next call, when the provider rejects it",
          "Never; unanswered calls are silently dropped",
          "Only when the agent hits its iteration cap"
        ],
        answer: 1,
        why: "The malformed transcript is only validated when it is sent, so the error arrives one step after the mistake and names an unanswered id rather than the code that skipped it. That displacement is what makes it hard to debug, and it is usually absent in testing because single-call turns are the norm — parallel calls are what expose a loop that breaks or continues on a failure path."
      },
      {
        stem: "Why must a tool's result be a ToolMessage rather than just a Python return value?",
        options: [
          "The provider validates the message types",
          "The next turn reads only the message list",
          "Return values cannot carry a tool_call_id",
          "LangChain serialises messages for tracing"
        ],
        answer: 1,
        why: "The model has no memory between calls — everything it knows comes from the message list it is handed. A tool result that is not in the list does not exist as far as the next turn is concerned. The direct consequence is that tool output consumes context exactly like any other message, so a tool returning a large JSON blob puts that blob into every subsequent turn of the conversation."
      },
      {
        stem: "What does `tool_choice=\"calculate\"` turn the model into?",
        options: [
          "A validator that checks the tool's arguments",
          "An argument extractor: structured output",
          "A router choosing between tool and answer",
          "A planner that sequences several calls"
        ],
        answer: 1,
        why: "Forcing one specific tool removes the decision entirely: the model's only job is to produce arguments matching the schema from natural language, which is exactly what with_structured_output does. The same failure mode comes with it — if the model cannot produce arguments it may produce no call at all, so you still check whether tool_calls is empty rather than assuming an entry is there."
      },
      {
        stem: "How should a loop handle a tool that raises?",
        options: [
          "Break the loop and return the error to the user",
          "Append a ToolMessage with the error text",
          "Skip appending and continue to the next call",
          "Retry it with the same arguments first"
        ],
        answer: 1,
        why: "Every call needs exactly one answer or the next request is rejected, so skipping or breaking leaves the transcript malformed. Answering with an error string keeps the transcript valid and gives the model something it can act on — the same reasoning as 3.1's ToolException, which exists precisely so the error text reaches the model as a message it can read and correct from."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "The tool protocol",
    questions: [
      {
        level: "core",
        q: "Walk me through what happens when a model calls a tool.",
        strong: "A strong answer is about two messages and an id.",
        answer: [
          {
            t: "p",
            text: "You bind the tool definitions to the model, and the model replies with an AIMessage whose content is empty and whose tool_calls list is populated. There is no special message type — a tool request is an assistant turn whose content happens to be structured rather than prose."
          },
          {
            t: "p",
            text: "Then you look up the tool by name, invoke it with the arguments, and append a ToolMessage carrying the matching tool_call_id. The id is the whole mechanism. The model is then re-invoked with the full list — question, request, answer — and produces either prose or another tool call."
          },
          {
            t: "p",
            text: "The reason the result has to be a message rather than a return value is that the model has no memory between calls. Everything it knows comes from the list it is handed, so a tool result that is not in the list does not exist."
          },
          {
            t: "p",
            text: "That has a cost consequence worth stating: tool output counts against the context window exactly like any other message. A tool returning forty kilobytes of JSON has put forty kilobytes into every subsequent turn of that conversation, which is a real and common way for agent costs to get away from people."
          }
        ]
      },
      {
        level: "advanced",
        q: "You get a provider error about a tool call id with no response. Diagnose it.",
        strong: "A strong answer explains the displacement and the loop bug.",
        answer: [
          {
            t: "p",
            text: "Somewhere the loop stopped appending. The model issued more than one tool call in a turn and fewer ToolMessages came back, so the transcript contains a request with no answer and the provider rejects it."
          },
          {
            t: "p",
            text: "The thing that makes it awkward is displacement. The transcript is only validated when it is sent, so the error arrives on the next model call rather than when the list was built, and it names an id rather than the code path that skipped it. The stack trace points at the model call, which is not where the bug is."
          },
          {
            t: "p",
            text: "The usual shapes are a break after the first tool error, a continue on an exception path that skips the append, or a filter that drops calls for tools the agent decided not to run. All three look reasonable in isolation."
          },
          {
            t: "p",
            text: "It is absent in testing because single-call turns are the norm and parallel calls are what expose it — the trigger is a question that happens to need two lookups. So I would fix it structurally rather than patching the path that failed: make the loop append exactly one ToolMessage per call unconditionally, with failures answered by an error string, so no code path can skip one."
          }
        ]
      },
      {
        level: "core",
        q: "When would you use tool_choice?",
        strong: "A strong answer separates the three settings by intent.",
        answer: [
          {
            t: "p",
            text: "Auto is the default and is what you want for a real agent — the model decides whether a tool is needed at all."
          },
          {
            t: "p",
            text: "I would use 'any' when answering from memory is never acceptable. A compliance assistant that must cite a source, for instance, where a fluent answer from the model's own knowledge is the failure mode you are trying to prevent."
          },
          {
            t: "p",
            text: "Forcing one specific tool is a different thing entirely — at that point the model is not deciding anything, it is filling a schema from natural language. That is argument extraction, and it is the same mechanism as with_structured_output from a different entry point. Worth recognising because the failure mode comes with it: if the model cannot produce arguments it may produce no call, so you still check whether tool_calls is empty."
          },
          {
            t: "p",
            text: "The fourth setting I would mention is parallel_tool_calls equals false, which caps a turn at one call. That matters when the calls have side effects or when order is significant — two writes issued in parallel is a race you did not intend to write."
          }
        ]
      }
    ]
  }
});
