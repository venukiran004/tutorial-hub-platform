EC.receiveLesson({
  id: "3.4",
  lede: "The loop in 3.3 is the easy part; everything around it is why you should not ship it. `create_agent` from `langchain.agents` supplies tool handling for the model's mistakes, parallel calls, state, step streaming and a pause point, from a two-line construction that produces exactly the four messages the hand-written version did. The older name is `create_react_agent` from `langgraph.prebuilt`. It is **deprecated**, and most tutorials still use it. The current API also takes **middleware**: hooks around every model call and every tool call. This lesson runs all of it.",
  objectives: [
    "List what a prebuilt agent provides beyond the loop",
    "Build and run a prebuilt agent and compare its output to the hand-written loop",
    "Navigate the create_react_agent and create_agent naming",
    "Describe what middleware is for and name five uses",
    "Recognise that middleware is a convenience over graph machinery"
  ],
  prerequisites: ["3.3"],
  blocks: [
    { t: "h2", n: "01", id: "gives", text: "What you get", sub: "The loop is the cheap part" },
    {
      kind: "matrix",
      title: "What the prebuilt agent supplies",
      caption: "The loop in 3.3 is the easy part; everything around it is why you should not ship it. Seven mechanisms, from a two-line construction — and each one of them is a failure this course measures somewhere.",
      cols: ["the 9-line loop", "create_agent"],
      rows: [
        "an iteration cap",
        "tool error handling",
        "an unknown-tool guard",
        "parallel tool calls",
        "state and a checkpointer",
        "step streaming",
        "a pause point"
      ],
      cells: [
        [false, { text: "call limit middleware", tone: "good" }],
        [false, { text: "ToolMessage, status=error", tone: "good" }],
        [false, { text: "a list of valid names", tone: "good" }],
        [{ text: "sequential only", tone: "warn" }, { text: "all calls in one step", tone: "good" }],
        [false, { text: "a real StateGraph", tone: "good" }],
        [false, { text: "every stream mode", tone: "good" }],
        [false, { text: "interrupt", tone: "good" }]
      ],
      t: "diagram",
      id: "dg-3_4-01-0"
    },
    {
      t: "table",
      head: ["Feature", "Note"],
      rows: [
        ["the loop itself", "identical in shape to 3.3"],
        [
          "an iteration cap",
          "`ModelCallLimitMiddleware`; the built-in recursion limit is 9,999 steps, far too high to save you"
        ],
        [
          "tool error handling",
          "wrong names and arguments go back to the model; other errors need `ToolErrorMiddleware` or `ToolRetryMiddleware`"
        ],
        ["an unknown-tool guard", "an error message instead of a `KeyError`"],
        ["parallel tool calls", "all calls in a turn, concurrently"],
        ["state and persistence", "a checkpointer (9.4)"],
        ["streaming of steps", "events over the whole loop, not just the final answer"],
        ["a pause point", "`interrupt` for human approval (9.7)"]
      ]
    },
    {
      t: "p",
      text: "Seven of those eight are things 3.3 did not have, and the last three are not small — persistence, step streaming and a pause point are the difference between a demo and something a person can supervise."
    },
    { t: "h2", n: "02", id: "run", text: "Running one", sub: "Two lines, four messages" },
    {
      kind: "flow",
      title: "A dict with a messages key is the first visible sign of the graph",
      caption: "The prebuilt agent produces the same four messages the hand-written loop did, and takes its input as **a dict with a `messages` key rather than a bare list.** That is not cosmetic: **the key is a piece of graph state**, and module 8 explains why it is shaped that way — so the shape you have to type here is the first evidence that `create_agent` is a graph with a prebuilt topology rather than a function with a loop in it.",
      cols: 3,
      nodes: [
        { id: "i", label: "Input: {'messages': [...]}", sub: "a dict, not a list", tone: "violet" },
        { id: "f", label: "Four messages out", sub: "the same as the hand loop", tone: "good" },
        { id: "k", label: "'messages' is graph state", sub: "not an argument name", tone: "violet" },
        {
          id: "g",
          label: "So this is a graph underneath",
          sub: "with a prebuilt topology",
          tone: "accent"
        },
        { id: "m", label: "Module 8 explains the shape", sub: "and why it is a reducer", tone: "teal" }
      ],
      edges: [["i", "f"], ["i", "k"], ["k", "g"], ["g", "m"]],
      t: "diagram",
      id: "dg-3_4-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "The prebuilt agent (executed)",
      code: `import warnings
from langchain.agents import create_agent
from langchain.agents.middleware import (
    AgentMiddleware,
    ModelCallLimitMiddleware,
    wrap_model_call,
    wrap_tool_call,
)
from langchain_core.messages import HumanMessage, ToolMessage
from langchain_core.tools import tool
from fake import FakeChatModel, ask, call, show

@tool
def lookup_order(order_id: str) -> str:
    """Look up an order by its id."""
    return f"{order_id}: shipped, arrives on 12 October"

def script():
    return FakeChatModel(
        [
            ask(call("lookup_order", order_id="A-1")),
            "Order A-1 has shipped and arrives on the 12th.",
        ]
    )

agent = create_agent(script(), [lookup_order], system_prompt="You are terse.")
out = agent.invoke({"messages": [HumanMessage("where is order A-1?")]})
show(out["messages"])
print("nodes:", list(agent.get_graph().nodes))`,
      out: `human   where is order A-1?
ai      -> lookup_order(order_id='A-1')
tool    A-1: shipped, arrives on 12 October
ai      Order A-1 has shipped and arrives on the 12th.
nodes: ['__start__', 'model', 'tools', '__end__']`,
      caption: "The same four messages the hand-written loop produced. The system prompt is sent to the model, but it is not stored in the state."
    },
    {
      t: "code",
      lang: "python",
      title: "What is handled, and what is not (executed)",
      code: `@tool
def flaky(x: int) -> str:
    """Ask another service."""
    raise ConnectionError("service is down")

def run(*calls, middleware=()):
    a = create_agent(
        FakeChatModel([ask(*calls), "I could not do that."]),
        [lookup_order, flaky],
        middleware=middleware,
    )
    try:
        return next(
            m.content.splitlines()[0]
            for m in a.invoke({"messages": ["hi"]})["messages"]
            if m.type == "tool"
        )
    except Exception as e:
        return f"RAISED {type(e).__name__}: {e}"

print("unknown tool:   ", run(call("teleport")))
print("wrong arguments:", run(call("lookup_order", id="A-1")))
print("service down:   ", run(call("flaky", x=1)))

from langchain.agents.middleware import ToolRetryMiddleware

print(
    "with middleware:",
    run(
        call("flaky", x=1),
        middleware=[ToolRetryMiddleware(max_retries=1, initial_delay=0.01)],
    ),
)`,
      out: `unknown tool:    Error: teleport is not a valid tool, try one of [lookup_order, flaky].
wrong arguments: Error invoking tool 'lookup_order' with kwargs {'id': 'A-1'} with error:
service down:    RAISED ConnectionError: service is down
with middleware: Tool 'flaky' failed after 2 attempts with ConnectionError: service is down. Please try again.`,
      caption: "The mistakes of the **model** go back to the model. A failing service ends the run, until you decide something else."
    },
    {
      t: "p",
      text: "The input and output are a dict with a `messages` key rather than a bare list, which is the first visible sign that this is a graph underneath — the key is a piece of graph state, and module 8 explains why it is shaped that way."
    },
    {
      t: "h2",
      n: "03",
      id: "naming",
      text: "Two names in circulation",
      sub: "And the tutorials use the old one"
    },
    {
      kind: "flow",
      title: "Two names, and the overwhelming majority of material online uses the deprecated one",
      caption: "`create_react_agent` from `langgraph.prebuilt` emits a deprecation notice pointing at `from langchain.agents import create_agent`, **deprecated in LangGraph V1.0 and due for removal in V2.0.** So you will encounter both names — and the thing worth knowing is the proportion: **almost everything you find online uses the deprecated one**, which is why a tutorial often will not match your imports, and why new code should use the new name even though search results argue otherwise.",
      cols: 3,
      nodes: [
        { id: "o", label: "create_react_agent", sub: "langgraph.prebuilt", tone: "warn" },
        { id: "d", label: "Deprecated in V1.0", sub: "removal in V2.0", tone: "crit" },
        { id: "n", label: "create_agent", sub: "langchain.agents", tone: "good" },
        {
          id: "m",
          label: "But most material online uses the old one",
          sub: "overwhelmingly",
          tone: "crit"
        },
        {
          id: "t",
          label: "So a tutorial will not match your imports",
          sub: "and that is the explanation",
          tone: "teal"
        }
      ],
      edges: [["o", "d"], ["d", "n"], ["o", "m"], ["m", "t"]],
      t: "diagram",
      id: "dg-3_4-03-2"
    },
    {
      t: "callout",
      kind: "warn",
      title: "The deprecation warning this emits",
      body: [
        {
          t: "p",
          text: "Running `create_react_agent` from `langgraph.prebuilt` produces: *“create_react_agent has been moved to `langchain.agents`. Please update your import to `from langchain.agents import create_agent`. Deprecated in LangGraph V1.0 to be removed in V2.0.”*"
        },
        {
          t: "p",
          text: "So you will encounter both names, and the overwhelming majority of material you find online uses the deprecated one — which is worth knowing when a tutorial does not match your imports, and when deciding what to write in new code."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "middleware",
      text: "Middleware",
      sub: "Hooks around every model and tool call"
    },
    {
      kind: "matrix",
      title: "Five middleware, all of them cross-cutting concerns the loop body would otherwise carry",
      caption: "Middleware runs **around each model call and each tool call inside the loop**, which is the only place several of these can work at all. Summarisation has to happen *before* each model call, not once at the start. Human-in-the-loop has to interrupt *between* a decision and its execution. And tool gating has to filter the tool list *per user* at the moment the model is asked, which no static construction can do.",
      cols: ["What it does", "Why it must be there"],
      rows: ["summarisation", "human-in-the-loop", "PII redaction", "tool gating", "fallbacks"],
      cells: [
        [
          "trim or summarise before each model call",
          { text: "before EACH call, not once", tone: "violet" }
        ],
        [
          "pause for approval before a tool runs",
          { text: "between decision and execution", tone: "violet" }
        ],
        ["strip identifiers in and out", "on every boundary crossing"],
        ["hide tools this user may not call", { text: "per user, at ask time", tone: "violet" }],
        ["swap the model mid-loop on failure", "inside the loop, not around it"]
      ],
      t: "diagram",
      id: "dg-3_4-04-3"
    },
    {
      t: "p",
      text: "The LangChain 1.0 `create_agent` adds middleware: functions that run around each model call and each tool call inside the loop. They exist for cross-cutting concerns that would otherwise be written into the loop body."
    },
    {
      t: "table",
      head: ["Middleware", "What it does"],
      rows: [
        ["summarisation", "trim or summarise history before each model call (3.6, 13.3)"],
        ["human-in-the-loop", "pause for approval before a tool runs (9.7)"],
        ["PII redaction", "strip identifiers on the way in and out (4.7)"],
        ["tool gating", "hide tools the current user may not call"],
        ["fallbacks", "swap the model mid-loop on failure (2.6)"]
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "Every one of those is also a node or an edge",
      body: [
        {
          t: "p",
          text: "Summarising before a model call is a node. Pausing for approval is an interrupt. Gating tools is a conditional edge. Swapping a model on failure is a retry policy. The middleware API is a **convenience over the same machinery** module 9 builds directly."
        },
        {
          t: "p",
          text: "Which is the useful way to hold it: if middleware does what you need, use it; if it does not, you are not stuck, because the thing underneath is a graph you can write yourself. That is a much better position than a framework whose extension points are the only extension points."
        }
      ]
    },
    {
      t: "callout",
      kind: "note",
      title: "Versions matter here more than anywhere else",
      body: [
        {
          t: "p",
          text: "Everything on this page ran with `langchain` 1.7, `langchain-core` 1.9 and `langgraph` 1.3. Middleware arrived with `langchain` 1.0. If `from langchain.agents import create_agent` fails in your project, an older `langchain` package is installed next to a newer core."
        },
        {
          t: "p",
          text: "Install the three packages together, pin them in one lock file, and print the versions at the start of a bug report. A traceback from a mixed set leads you in the wrong direction."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "Where the hooks go (executed)",
      code: `class Trace(AgentMiddleware):
    def before_model(self, state, runtime):
        print("  before_model, messages:", len(state["messages"]))

    def after_model(self, state, runtime):
        print("  after_model, wants tools:", bool(state["messages"][-1].tool_calls))

@wrap_tool_call
def only_orders_of_this_shop(
    request, handler
):  # a permission check around each tool call
    if not request.tool_call["args"]["order_id"].startswith("A-"):
        return ToolMessage(
            "error: this order belongs to another shop",
            tool_call_id=request.tool_call["id"],
            status="error",
        )
    return handler(request)

@wrap_model_call
def small_model_first(request, handler):  # a cheaper model for the first step
    return handler(
        request.override(model=small) if len(request.messages) == 1 else request
    )

small, large = FakeChatModel(
    [ask(call("lookup_order", order_id="B-7"))]
), FakeChatModel(["I cannot show you that order."])
agent = create_agent(
    large,
    [lookup_order],
    middleware=[Trace(), only_orders_of_this_shop, small_model_first],
)
show(agent.invoke({"messages": ["where is B-7?"]})["messages"])
print("calls: small", len(small.seen), "| large", len(large.seen))`,
      out: `  before_model, messages: 1
  after_model, wants tools: True
  before_model, messages: 3
  after_model, wants tools: False
human   where is B-7?
ai      -> lookup_order(order_id='B-7')
tool    error: this order belongs to another shop
ai      I cannot show you that order.
calls: small 1 | large 1`,
      caption: "Hooks before and after the model see the state. The `wrap` hooks stand **around** a call and can change it, replace it or refuse it."
    },
    {
      t: "p",
      text: "This is the answer to “what do I do when the prebuilt is almost right”. `before_model` is where a step budget or a permission check goes, and it can end the loop with `jump_to` rather than raising. `wrap_model_call` sits around the call, so retries, a smaller model and fallbacks live there. The graph of 9.2 is still worth knowing, because a middleware hook is a place to put code and the graph is what the code is doing."
    },
    {
      t: "code",
      lang: "python",
      title: "The options of create_agent, and the older names (executed)",
      code: `from pydantic import BaseModel
from langgraph.checkpoint.memory import InMemorySaver

class Answer(BaseModel):
    """The final answer."""

    verdict: str
    confidence: float

structured = FakeChatModel(
    [
        ask(call("lookup_order", order_id="A-1")),
        ask(call("Answer", verdict="shipped", confidence=0.9)),
    ]
)
agent = create_agent(
    structured,
    [lookup_order],
    system_prompt="Use a tool or answer.",
    checkpointer=InMemorySaver(),
    response_format=Answer,
    name="orders",
    middleware=[ModelCallLimitMiddleware(run_limit=10)],
)
print(
    agent.invoke({"messages": ["where is A-1?"]}, {"configurable": {"thread_id": "1"}})[
        "structured_response"
    ]
)

from langgraph.prebuilt import create_react_agent

with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always")
    create_react_agent(script(), [lookup_order], prompt="You are terse.")
print(w[0].category.__name__, "-", str(w[0].message)[:118])`,
      out: `verdict='shipped' confidence=0.9
LangGraphDeprecatedSinceV10 - create_react_agent has been moved to \`langchain.agents\`. Please update your import to \`from langchain.agents import cr`,
      caption: "**The system text is called `system_prompt` here, `prompt` in `create_react_agent`, and `state_modifier` or `messages_modifier` in older tutorials.** `pre_model_hook` and `post_model_hook` became middleware."
    },
    {
      t: "p",
      text: "**Context management belongs in a hook**, because a hook runs before every model call and not once at the start. Trimming before `invoke` fixes the first turn and nothing after it, which is exactly the failure that looks like a context overflow appearing at random."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Following a tutorial whose import has moved",
      body: [
        {
          t: "p",
          text: "Agent construction moved between packages during 2025: code written against `langgraph.prebuilt.create_react_agent` now emits a deprecation warning pointing to `langchain.agents.create_agent`. Tutorials written before the move still work, which is why mixed imports end up in one codebase with two different sets of defaults."
        },
        {
          t: "p",
          text: "Pin the library versions, treat a deprecation warning as a task rather than noise, and check the import path of any agent code you copy against the version you run."
        }
      ]
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Compare the prebuilt against the hand-written loop",
      difficulty: "core",
      minutes: 24,
      body: [
        {
          t: "p",
          text: "Show that `create_agent` produces the same messages as the loop of 3.3. Then build a production version with middleware against four problems: an endless loop, personal data, a model that is down, and a tool that fails."
        }
      ],
      requirements: [
        "Compare the two message lists",
        "One middleware for each problem",
        "Prove that the address never reached the model",
        "The looping model is stopped after five calls"
      ],
      hint: "`ModelCallLimitMiddleware`, `PIIMiddleware`, `ModelFallbackMiddleware` and `ToolRetryMiddleware` are all in `langchain.agents.middleware`.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# the hand-written loop against the prebuilt one, and a production setup in five lines
# of middleware
from langchain.agents.middleware import ModelFallbackMiddleware, PIIMiddleware

def by_hand(model, question):
    messages, b = [HumanMessage(question)], model.bind_tools([lookup_order])
    while True:
        ai = b.invoke(messages)
        messages.append(ai)
        if not ai.tool_calls:
            return messages
        messages += [lookup_order.invoke(c) for c in ai.tool_calls]

a = by_hand(script(), "where is order A-1?")
b = create_agent(script(), [lookup_order]).invoke(
    {"messages": [HumanMessage("where is order A-1?")]}
)["messages"]
print(
    "same messages:",
    [(m.type, m.content) for m in a] == [(m.type, m.content) for m in b],
)

def production(model, backup):
    return create_agent(
        model,
        [lookup_order, flaky],
        middleware=[
            ModelCallLimitMiddleware(run_limit=5),  # an agent that loops
            PIIMiddleware(
                "email", strategy="redact", apply_to_input=True
            ),  # personal data
            ModelFallbackMiddleware(backup),  # a provider that is down
            ToolRetryMiddleware(max_retries=1, initial_delay=0.01),
        ],
    )  # a service that is down

looping = FakeChatModel([lambda m: ask(call("lookup_order", order_id="A-1"))])
print(
    "looping:",
    production(looping, script()).invoke({"messages": ["x"]})["messages"][-1].content,
    "| calls",
    len(looping.seen),
)
main, backup = FakeChatModel([ConnectionError("503")]), FakeChatModel(
    ["Hello from the backup."]
)
out = production(main, backup).invoke({"messages": ["I am ann@example.com"]})
print(
    "fallback:",
    out["messages"][-1].content,
    "| it was sent:",
    backup.seen[0][-1].content,
)`,
        out: `same messages: True
looping: Model call limits exceeded: run limit (5/5) | calls 5
fallback: Hello from the backup. | it was sent: I am [REDACTED_EMAIL]`,
        notes: [
          { t: "p", text: "Both loops return the same four messages. The loop is the cheap part." },
          {
            t: "p",
            text: "Each line of middleware answers one way to fail. Remove one and the matching line of the output changes."
          },
          { t: "p", text: "The address was replaced before any model saw it." },
          { t: "p", text: "The order matters: the first middleware in the list is the outermost one." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the tutorial that does not match your imports",
      body: [
        {
          t: "p",
          text: "An engineer follows a well-regarded agent tutorial, copies `from langgraph.prebuilt import create_react_agent`, and gets a deprecation warning telling them to import `create_agent` from `langchain.agents` instead. Doing that produces an ImportError. They now have two conflicting pieces of advice and no way to tell which is current."
        },
        {
          t: "p",
          text: "Both are current, for different versions. The move from `langgraph.prebuilt` to `langchain.agents` happened at LangGraph 1.0, the old name still works and will until 2.0, and whether the new one is importable depends on which `langchain` package version is installed alongside your core — in this environment it is not."
        },
        {
          t: "p",
          text: "The practical advice is to pin what you are actually running and check the import against it rather than against a tutorial's date. And to read deprecation warnings as information about direction rather than as instructions: this one tells you where the API is going, not necessarily what your current environment supports."
        }
      ]
    }
  ],
  takeaways: [
    "**The loop is the cheap part** — a prebuilt agent supplies seven other things, three of which are persistence, step streaming and a pause point.",
    "**A two-line construction produced the same four messages** the hand-written loop did.",
    "**The input and output are a dict with a `messages` key**, which is the first visible sign a graph is underneath.",
    "**`create_react_agent` from `langgraph.prebuilt` emits a deprecation warning** pointing at `langchain.agents.create_agent`.",
    "**Deprecated in LangGraph V1.0, to be removed in V2.0** — so two names are in circulation and most tutorials use the old one.",
    "**Middleware is hooks around every model and tool call** in the 1.0 API.",
    "**Five uses**: summarisation, human-in-the-loop, PII redaction, tool gating, mid-loop fallbacks.",
    "**Every one of those is also a node or an edge** — middleware is a convenience over the graph machinery in module 9.",
    "**Which means you are never stuck** if middleware does not fit your case.",
    "**Middleware runs around every call**: `before_model` and `after_model` change the state, `wrap_model_call` and `wrap_tool_call` stand around the call.",
    "**Set a call limit yourself.** The recursion limit of an agent is 9,999 steps by default."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "What does a prebuilt agent give you over the hand-written loop?",
        options: [
          "Mainly convenience; the behaviour is the same",
          "Caps, guards, persistence, streaming, pausing",
          "A faster implementation of the same loop",
          "Support for many more model providers"
        ],
        answer: 1,
        why: "The loop itself is nine lines and identical in shape; everything around it is the value. The three that matter most are the ones the hand-written version cannot easily acquire: a checkpointer so state survives, event streaming over the whole loop rather than just the final answer, and an interrupt so a human can approve a step. Those are the difference between a demo and something supervisable."
      },
      {
        stem: "`from langgraph.prebuilt import create_react_agent` emits a deprecation warning. What does it say?",
        options: [
          "ReAct agents are deprecated for plan-and-execute",
          "It moved to `langchain.agents.create_agent`",
          "Prebuilts are deprecated for hand-written graphs",
          "The function now requires a checkpointer"
        ],
        answer: 1,
        why: "The function moved packages at LangGraph 1.0 and got a new name. The old import still works until 2.0, so both names are in circulation, and nearly all existing tutorials use the older one. New code should use `create_agent`, which is also the only one that accepts middleware."
      },
      {
        stem: "What is middleware for in the LangChain 1.0 agent API?",
        options: [
          "Transforming output before the user sees it",
          "Cross-cutting work around model and tool calls",
          "Routing requests between multiple agents",
          "Caching tool results across separate runs"
        ],
        answer: 1,
        why: "Middleware runs around each model call and each tool call inside the loop, which is where cross-cutting concerns belong — otherwise they get written into the loop body and tangled with the control flow. Each of the five uses also corresponds to a graph construct: a node, an interrupt, a conditional edge or a retry policy, which is why the API is best understood as a convenience over the machinery module 9 builds directly."
      },
      {
        stem: "An agent keeps calling tools. Which default stops it first?",
        options: [
          "The model notices the repetition and stops",
          "A recursion limit of 9,999 steps, so in practice none",
          "A limit of 25 steps, which then raises an exception",
          "The tool node refuses a third identical tool call"
        ],
        answer: 1,
        why: "`create_agent` sets its recursion limit to 9,999. A looping agent reaches the context window or your budget long before that. Add `ModelCallLimitMiddleware` with a small number, such as ten calls per run, and decide whether the run should end or raise."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Prebuilt agents",
    questions: [
      {
        level: "core",
        q: "Would you write the agent loop yourself or use a prebuilt?",
        strong: "A strong answer writes it once and ships the prebuilt.",
        answer: [
          {
            t: "p",
            text: "Write it once to understand it, ship the prebuilt. The loop is nine lines and genuinely the easy part — what you are buying is everything around it."
          },
          {
            t: "p",
            text: "Specifically: an unknown tool or wrong arguments come back to the model as a message and not as a KeyError, several calls in one turn run in parallel, and a call limit is one line of middleware. I would add that line, because the default recursion limit is 9,999 steps."
          },
          {
            t: "p",
            text: "Then three that are harder to acquire and matter more: a checkpointer so state survives a restart, event streaming over the whole loop rather than just the final answer, and an interrupt so a human can approve a step before it runs. Those are the difference between a demo and something a person can supervise."
          },
          {
            t: "p",
            text: "The reason to write it by hand first is debuggability. When a prebuilt does something surprising, knowing it is that loop plus guards is what lets you reason about it rather than guess. I would treat it the same as knowing what a web framework's request handler is actually doing."
          }
        ]
      },
      {
        level: "core",
        q: "A tutorial's agent import does not work in your project. What is going on?",
        strong: "A strong answer knows both names and reads the warning as direction.",
        answer: [
          {
            t: "p",
            text: "Almost certainly the move from langgraph dot prebuilt to langchain dot agents. create_react_agent moved packages at LangGraph 1.0 and was renamed create_agent. The old import still works and emits a deprecation warning saying it will be removed in 2.0."
          },
          {
            t: "p",
            text: "So both names are in circulation, and the overwhelming majority of tutorials you will find use the older one, because they predate the move. That is the usual cause of a mismatch."
          },
          {
            t: "p",
            text: "If the new import fails, the cause is a mixed installation: an old langchain package next to a newer core. I would look at the three versions first, install them together and pin them in the lock file."
          },
          {
            t: "p",
            text: "Which is the general habit I would recommend: check the import against the versions you have actually pinned, not against a tutorial's publication date, and read deprecation warnings as direction rather than instruction."
          }
        ]
      },
      {
        level: "advanced",
        q: "What is agent middleware, and what would you do if it did not fit?",
        strong: "A strong answer maps middleware onto graph constructs.",
        answer: [
          {
            t: "p",
            text: "Hooks that run around every model call and every tool call inside the agent loop, for cross-cutting concerns — summarising history before a model call, pausing for human approval before a tool runs, redacting PII on the way in and out, hiding tools the current user may not call, swapping the model on failure."
          },
          {
            t: "p",
            text: "The reason it exists is that all of those would otherwise be written into the loop body, tangled with the control flow, and duplicated in every agent you build."
          },
          {
            t: "p",
            text: "What I find useful is that each one also corresponds to something in a graph. Summarising is a node. Approval is an interrupt. Tool gating is a conditional edge. A mid-loop fallback is a retry policy. So the middleware API is a convenience over machinery that exists underneath it."
          },
          {
            t: "p",
            text: "Which answers the second half: if middleware does not fit, I am not stuck. I drop down to writing the graph directly, where I control the nodes, the edges and the state. That is a much better position than a framework whose extension points are the only extension points — and it is why I would learn the graph layer even if the middleware covered my current cases."
          }
        ]
      }
    ]
  }
});
