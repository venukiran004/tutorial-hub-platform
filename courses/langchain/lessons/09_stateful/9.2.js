EC.receiveLesson({
  id: "9.2",
  lede: "`ToolNode` and `tools_condition` collapse 9.1's two nodes into four lines of wiring, and there is an asymmetry worth knowing before you rely on them. **`ToolNode` cannot be invoked on its own** — no config, an empty `configurable` and a `thread_id` all raise `ValueError: Missing required config key`, so it must run inside a compiled graph. `tools_condition` is a plain function of state and **is** directly callable. So the router is unit-testable and the tool node is not, which is a real cost against the hand-written version. The other hidden coupling: `tools_condition` returns the literal string `\"tools\"`, so it assumes your node is named that.",
  objectives: [
    "Determine how ToolNode can and cannot be invoked",
    "Say what ToolNode adds over a hand-written tool node",
    "Find out what happens when a tool raises or does not exist",
    "Identify tools_condition's hidden coupling and fix it explicitly",
    "List the requirements that force you to unroll the prebuilts"
  ],
  prerequisites: ["9.1"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "standalone",
      text: "ToolNode cannot be called on its own",
      sub: "Which costs you a test"
    },
    {
      kind: "flow",
      title: "ToolNode reads the last message, so it cannot be called on its own",
      caption: "It takes **state**, not arguments: it looks at the last `AIMessage`, finds its `tool_calls`, runs each one and appends a `ToolMessage` per call **with the `tool_call_id` preserved.** Which is why there is no way to invoke it directly with a tool name — **its input is the conversation, not a request** — and that is the property that makes it a graph node rather than a function.",
      cols: 3,
      nodes: [
        { id: "s", label: "It takes state", sub: "not arguments", tone: "violet" },
        { id: "l", label: "Reads the last AIMessage", sub: "and its tool_calls", tone: "accent" },
        { id: "r", label: "Runs each, appends a ToolMessage", sub: "id preserved", tone: "good" },
        {
          id: "n",
          label: "So it cannot be called directly",
          sub: "there is no request to pass",
          tone: "warn"
        },
        {
          id: "g",
          label: "Which makes it a node, not a function",
          sub: "its input is the conversation",
          tone: "teal"
        }
      ],
      edges: [["s", "l"], ["l", "r"], ["r", "n"], ["n", "g"]],
      t: "diagram",
      id: "dg-9_2-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Invoking it directly (executed)",
      code: `from langchain_core.messages import AIMessage
from langchain_core.tools import tool
from langgraph.graph import END, START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition
from fake import FakeChatModel, ask, call, show

@tool
def lookup_policy(topic: str) -> str:
    """Look up a company policy."""
    return "Refunds are available within 30 days."

@tool
def stock(item: str) -> str:
    """Read the stock of an item."""
    raise RuntimeError("upstream is down")

msg = ask(call("lookup_policy", topic="refunds"))
for config in (None, {"configurable": {}}, {"configurable": {"thread_id": "1"}}):
    try:
        ToolNode([lookup_policy]).invoke({"messages": [msg]}, config)
    except ValueError as e:
        print("ValueError:", e)`,
      out: `ValueError: Missing required config key 'N/A' for 'tools'.
ValueError: Missing required config key 'N/A' for 'tools'.
ValueError: Missing required config key 'N/A' for 'tools'.`,
      caption: "No config you construct by hand satisfies it."
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "A real cost against the hand-written version",
      body: [
        {
          t: "p",
          text: "9.1's tool node was a plain function, so 8.5's rule applied to it directly — a dict in, a dict out, no runtime needed. `ToolNode` is a graph node that depends on config the runtime injects, so exercising it means building and compiling a graph around it."
        },
        {
          t: "p",
          text: "That is a small cost and it is the kind that compounds: a component you cannot call directly is a component whose behaviour you learn by inference rather than by experiment. Which is why the probes in this lesson all run through a three-line throwaway graph."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "The smallest graph that exercises it (executed)",
      code: `def run_tools(message, **options):
    g = StateGraph(MessagesState)
    g.add_node("tools", ToolNode([lookup_policy, stock], **options))
    g.add_edge(START, "tools")
    return g.compile().invoke({"messages": [message]})["messages"][1:]

result = run_tools(msg)
show(result)
print("id preserved:", result[0].tool_call_id == msg.tool_calls[0]["id"])`,
      out: `tool    Refunds are available within 30 days.
id preserved: True`,
      caption: "Worth keeping as a test fixture."
    },
    { t: "h2", n: "02", id: "adds", text: "What it adds", sub: "Over the hand-written loop" },
    {
      kind: "flow",
      title: "Order does not matter and a lost id does",
      caption: "The ids are **the bookkeeping that is easy to get wrong by hand.** A provider matches each result to its request by `tool_call_id`, so **returning them in a different order is fine and losing an id is not** — the model then has a result it cannot attribute, which is 3.2's malformed-transcript failure arriving on the *next* call rather than this one. **That alone is a decent argument for the prebuilt.**",
      cols: 3,
      nodes: [
        {
          id: "i",
          label: "Each result carries a tool_call_id",
          sub: "matched by id, not position",
          tone: "violet"
        },
        { id: "o", label: "Out of order: fine", sub: "the id resolves it", tone: "good" },
        { id: "l", label: "A lost id: not fine", sub: "unattributable result", tone: "crit" },
        { id: "n", label: "And it fails on the NEXT call", sub: "3.2's displacement", tone: "crit" },
        { id: "p", label: "An argument for the prebuilt", sub: "on its own", tone: "teal" }
      ],
      edges: [["i", "o"], ["i", "l"], ["l", "n"], ["n", "p"]],
      t: "diagram",
      id: "dg-9_2-02-2"
    },
    {
      t: "code",
      lang: "python",
      title: "Two tool calls in one message (executed)",
      code: `two = ask(
    call("lookup_policy", topic="refunds"), call("lookup_policy", topic="shipping")
)
for m in run_tools(two):
    print(
        m.tool_call_id == two.tool_calls[0]["id"],
        m.tool_call_id == two.tool_calls[1]["id"],
        m.content,
    )`,
      out: `True False Refunds are available within 30 days.
False True Refunds are available within 30 days.`,
      caption: "They run in parallel. Each result carries the id of the request it answers."
    },
    {
      t: "p",
      text: "The ids are the bookkeeping that is easy to get wrong by hand. A provider matches each result to its request by `tool_call_id`, so returning them in a different order is fine and **losing an id is not** — the model then has a result it cannot attribute. That alone is a decent argument for the prebuilt."
    },
    {
      t: "h2",
      n: "03",
      id: "errors",
      text: "When a tool raises",
      sub: "And when the model invents one"
    },
    {
      kind: "flow",
      title: "A raising tool becomes a ToolMessage, which is 3.7's one-try-block fix built in",
      caption: "By default `ToolNode` turns only the **model's own mistakes** into a message: a tool name that does not exist, or arguments that do not match the schema. The model reads the message and can correct itself. An exception **inside** your tool is re-raised and stops the graph. With `handle_tool_errors=True` it becomes a message as well, and then a tool that always fails turns into a loop that only a step limit ends.",
      cols: 3,
      nodes: [
        {
          id: "r",
          label: "With handle_tool_errors=True, the tool raises",
          sub: "a bad argument, a timeout",
          tone: "accent"
        },
        { id: "c", label: "Caught, returned as content", sub: "3.7's fix, built in", tone: "good" },
        { id: "m", label: "The model reads it and retries", sub: "or explains", tone: "good" },
        { id: "n", label: "The graph does not stop", sub: "the cycle continues", tone: "warn" },
        {
          id: "l",
          label: "So an always-raising tool is a loop",
          sub: "ended by the recursion limit",
          tone: "crit"
        }
      ],
      edges: [["r", "c"], ["c", "m"], ["m", "n"], ["n", "l"]],
      t: "diagram",
      id: "dg-9_2-03-3"
    },
    {
      t: "code",
      lang: "python",
      title: "Three kinds of failure (executed)",
      code: `def attempt(title, message, **options):
    try:
        m = run_tools(message, **options)[0]
        print(f"{title}: status={m.status}\\n   {m.content!r}")
    except Exception as e:
        print(f"{title}: RAISED {type(e).__name__}: {e}")

attempt("unknown tool   ", ask(call("delete_all")))
attempt("wrong arguments", ask(call("lookup_policy", subject="refunds")))
attempt("tool raises    ", ask(call("stock", item="mug")))
attempt("handled        ", ask(call("stock", item="mug")), handle_tool_errors=True)
attempt(
    "own text       ",
    ask(call("stock", item="mug")),
    handle_tool_errors=lambda e: "The stock service is down. Do not try again.",
)`,
      out: `unknown tool   : status=error
   'Error: delete_all is not a valid tool, try one of [lookup_policy, stock].'
wrong arguments: status=error
   "Error invoking tool 'lookup_policy' with kwargs {'subject': 'refunds'} with error:\\n topic: Field required\\n Please fix the error and try again."
tool raises    : RAISED RuntimeError: upstream is down
handled        : status=error
   "Error: RuntimeError('upstream is down')\\n Please fix your mistakes."
own text       : status=error
   'The stock service is down. Do not try again.'`,
      caption: "The default repairs what the model got wrong, and lets your own exceptions through."
    },
    {
      t: "callout",
      kind: "insight",
      title: "So you have to decide what a failing tool means",
      body: [
        {
          t: "p",
          text: "With `handle_tool_errors=True` the agent loop continues and the model gets to react: it can apologise, try a different tool, or ask the user. The `status: 'error'` field makes the failure readable for your code too. You can also pass a function or an exception type, to handle `TimeoutError` and let everything else through."
        },
        {
          t: "p",
          text: "It is also a trap. A tool that fails every time produces a loop of model calls reading error messages, bounded only by the recursion limit (8.9), so a hard failure becomes an expensive soft one. Older versions did this by default. Since LangGraph 1.0 the default re-raises."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "condition",
      text: "tools_condition, and its hidden coupling",
      sub: "It is directly callable"
    },
    {
      kind: "flow",
      title: "The router is testable on its own and the tool node is not",
      caption: "`tools_condition` is a pure function of state — read the last message, return `\"tools\"` or `END` — so **it is testable without a graph, a model or a fixture.** `ToolNode` is not: it executes real tools. **Which is worth knowing when deciding what to cover with tests: the routing logic is the cheap, high-value test and the tool node's behaviour needs a fixture.** The hidden coupling is that `tools_condition` assumes the node is *named* `\"tools\"`.",
      cols: 3,
      nodes: [
        { id: "r", label: "tools_condition", sub: "a pure function of state", tone: "good" },
        { id: "t", label: "Testable with no graph", sub: "cheap, high value", tone: "good" },
        { id: "n", label: "ToolNode executes real tools", sub: "needs a fixture", tone: "warn" },
        { id: "c", label: "And it assumes the name 'tools'", sub: "the hidden coupling", tone: "crit" },
        {
          id: "f",
          label: "So pass a path map when the node has another name",
          sub: "8.5's name-as-identity, again",
          tone: "crit"
        }
      ],
      edges: [["r", "t"], ["n", "c"], ["c", "f"]],
      t: "diagram",
      id: "dg-9_2-04-4"
    },
    {
      t: "code",
      lang: "python",
      title: "Unlike ToolNode, this one works standalone (executed)",
      code: `print(
    tools_condition({"messages": [msg]}),
    tools_condition({"messages": [AIMessage("done")]}),
)`,
      out: "tools __end__",
      caption: "A plain function of state."
    },
    {
      t: "p",
      text: "So the router is testable on its own and the tool node is not, which is worth knowing when deciding what to cover with tests — the routing logic is the cheap, high-value test and the tool node's behaviour needs a fixture."
    },
    {
      t: "callout",
      kind: "trap",
      title: "It returns the literal string “tools”",
      body: [
        {
          t: "p",
          text: "Which means it assumes your tool node is **named** `tools`. Rename the node, and `compile()` refuses the graph, because the function has a `Literal` return type (8.7). In older versions the same mistake appeared only when the first tool was called."
        },
        {
          t: "p",
          text: "It takes a path map for exactly this reason, so the fix is to be explicit: `g.add_conditional_edges(\"agent\", tools_condition, {\"tools\": \"my_tool_node\", END: END})`. Worth doing even when the names match, because it documents the coupling."
        }
      ]
    },
    { t: "h2", n: "05", id: "whole", text: "The whole agent", sub: "Four lines of wiring" },
    {
      kind: "flow",
      title: "The whole agent, in four lines of wiring",
      caption: "Two prebuilts and three edges. **What was 9.1's forty lines is now four** — and the reason 9.1 wrote it out first is visible here: **this version has no place to put a step budget, a system prompt or an approval gate**, because the nodes it would attach to are inside the prebuilts. Which is the honest summary of prebuilts throughout this course: **right as a default, and the first thing a real requirement makes you unroll.**",
      cols: 4,
      nodes: [
        { id: "a", label: "create_agent, or the agent node", sub: "the model call", tone: "accent" },
        { id: "t", label: "ToolNode(tools)", sub: "the execution", tone: "accent" },
        { id: "c", label: "tools_condition", sub: "the routing", tone: "accent" },
        { id: "e", label: "Three edges and a compile", sub: "four lines total", tone: "good" },
        {
          id: "n",
          label: "And nowhere to put a budget or a gate",
          sub: "which is why 9.1 exists",
          tone: "warn"
        }
      ],
      edges: [["a", "c"], ["c", "t"], ["t", "e"], ["e", "n"]],
      t: "diagram",
      id: "dg-9_2-05-5"
    },
    {
      t: "code",
      lang: "python",
      title: "9.1's behaviour, collapsed (executed)",
      code: `def build(model, name="tools", path_map=None):
    bound = model.bind_tools([lookup_policy])
    g = StateGraph(MessagesState)
    g.add_node("agent", lambda state: {"messages": [bound.invoke(state["messages"])]})
    g.add_node(name, ToolNode([lookup_policy]))
    g.add_edge(START, "agent")
    g.add_conditional_edges("agent", tools_condition, path_map)
    g.add_edge(name, "agent")
    return g.compile()

script = [msg, "You have 30 days."]
show(build(FakeChatModel(script)).invoke({"messages": ["refund policy?"]})["messages"])

try:
    build(FakeChatModel(script), name="execute_tools")
except ValueError as e:
    print("renamed:", e)
build(
    FakeChatModel(script),
    name="execute_tools",
    path_map={"tools": "execute_tools", END: END},
)
print("renamed, with a path map: compiles")`,
      out: `human   refund policy?
ai      -> lookup_policy(topic='refunds')
tool    Refunds are available within 30 days.
ai      You have 30 days.
renamed: At 'agent' node, 'tools_condition' branch found unknown target 'tools'
renamed, with a path map: compiles`,
      caption: "Same run, same messages. And the renamed node is refused until the path map names it."
    },
    {
      t: "h2",
      n: "06",
      id: "unroll",
      text: "When to write them out",
      sub: "Six requirements that force it"
    },
    {
      kind: "matrix",
      title: "An asymmetry worth knowing before you rely on them",
      caption: "`ToolNode` **cannot be invoked on its own** — no config, an empty `configurable` and a `thread_id` all raise. It has to run inside a compiled graph. `tools_condition` is directly callable, which is why one is easy to unit test and the other is not.",
      cols: ["callable on its own?", "how you test it"],
      rows: ["ToolNode", "tools_condition"],
      cells: [
        [
          { text: "NO — raises under every config", tone: "crit" },
          { text: "a 3-line throwaway graph", tone: "warn" }
        ],
        [{ text: "yes", tone: "good" }, { text: "call it with a state dict", tone: "good" }]
      ],
      t: "diagram",
      id: "dg-9_2-06-0"
    },
    {
      t: "table",
      head: ["requirement", "why the prebuilt cannot"],
      rows: [
        ["a step budget in the router", "`tools_condition` has no notion of a budget"],
        ["per-tool approval (9.7)", "`interrupt()` goes inside the tool node, per call"],
        ["per-tool error policy (M14)", "retry this one, fail that one"],
        ["trimming history (9.5)", "belongs in the agent node"],
        ["routing to different tool nodes", "by permission, by cost"],
        ["unit-testing the tool node", "`ToolNode` needs a graph; a function does not"]
      ]
    },
    {
      t: "callout",
      kind: "good",
      title: "They are not training wheels",
      body: [
        {
          t: "p",
          text: "The prebuilts are the right answer for the common case, and they get the `tool_call_id` bookkeeping and parallel-call handling right, which is genuinely easy to botch by hand."
        },
        {
          t: "p",
          text: "But every one of those six is a real production requirement, and each needs one of the two nodes opened up. So the sequence is: understand the long form, ship the short one, unroll the specific node a requirement touches — rather than choosing between them up front."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Probe the prebuilts",
      difficulty: "core",
      minutes: 28,
      body: [
        {
          t: "p",
          text: "Probe `ToolNode`: an unknown tool, wrong arguments, a tool that raises. Then write your own tool node that has one error policy **per tool**, and test it without building a graph."
        }
      ],
      requirements: [
        "Show which failures ToolNode turns into messages by default",
        "One policy per tool: tell the model, or stop the run",
        "Every tool call gets exactly one ToolMessage",
        "The tests call the node as a function"
      ],
      hint: "`my_tool.invoke(tool_call)` accepts the whole request and returns a `ToolMessage` with the right id.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a tool node with one policy per tool: what ToolNode's single option cannot express
from langchain_core.messages import ToolMessage

POLICY = {"lookup_policy": "tell the model", "stock": "stop the run"}
tools = {t.name: t for t in (lookup_policy, stock)}

def my_tool_node(state):
    out = []
    for c in state["messages"][-1].tool_calls:
        if c["name"] not in tools:
            out.append(
                ToolMessage(
                    f"no tool {c['name']!r}; choose from {sorted(tools)}",
                    tool_call_id=c["id"],
                    status="error",
                )
            )
            continue
        try:
            out.append(
                tools[c["name"]].invoke(c)
            )  # a tool given a whole call returns a ToolMessage
        except Exception as e:
            if POLICY[c["name"]] == "stop the run":
                raise
            out.append(
                ToolMessage(
                    f"{type(e).__name__}: {e}", tool_call_id=c["id"], status="error"
                )
            )
    return {"messages": out}

# a plain function: no graph needed for the tests
good = my_tool_node(
    {"messages": [ask(call("lookup_policy", topic="x"), call("nope"))]}
)["messages"]
print([(m.status, m.content[:40]) for m in good])
try:
    my_tool_node({"messages": [ask(call("stock", item="mug"))]})
except RuntimeError as e:
    print("stopped:", e)
assert len(good) == 2  # every request has an answer`,
        out: `[('success', 'Refunds are available within 30 days.'), ('error', "no tool 'nope'; choose from ['lookup_pol")]
stopped: upstream is down`,
        notes: [
          {
            t: "p",
            text: "`ToolNode` cannot be called without a graph. A hand-written node can, so its error policy is easy to test."
          },
          {
            t: "p",
            text: "`tool.invoke(tool_call)` returns a finished `ToolMessage` with the id. You do not have to copy ids by hand."
          },
          {
            t: "p",
            text: "Every request gets an answer, also the unknown one. A missing answer makes the next model call invalid."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the error message that cost 400 model calls",
      body: [
        {
          t: "p",
          text: "A team sets `handle_tool_errors=True`, because an exception from a tool once showed the user an error page. Weeks later the order service is down for an hour. The bill for that hour is forty times the usual one, and no alert fired."
        },
        {
          t: "p",
          text: "Each failure became a message, the model read it and tried again, and again. Every run went on until its recursion limit. Nothing was raised, so nothing was counted as an error."
        },
        {
          t: "p",
          text: "The fix has two parts. Handle only the errors that the model can do something about (`handle_tool_errors=ValueError`), and let an outage stop the run or go to a fallback. And put a limit on the number of tool calls in the state or in a middleware, so the end of the loop does not depend on the model."
        }
      ]
    }
  ],
  takeaways: [
    "**`ToolNode` cannot be invoked standalone** — every config form raises `Missing required config key`.",
    "**So it must run inside a compiled graph**, and probing it needs a throwaway graph fixture.",
    "**Which is a real cost against the hand-written node**, which was a directly testable function.",
    "**It returns one `ToolMessage` per call with the `tool_call_id` preserved.**",
    "**Losing an id is the serious error** — the model then has a result it cannot attribute.",
    "**A raising tool becomes a `ToolMessage` with `status: 'error'`**, so the loop continues.",
    "**By default only the model's own mistakes become messages**: an unknown tool or wrong arguments. An exception inside a tool is re-raised.",
    "**With `handle_tool_errors=True`, a tool that always fails loops until the limit**, so combine it with a budget.",
    "**`tools_condition` IS directly callable**, being a plain function of state.",
    "**So the router is the cheap high-value test and the tool node needs a fixture.**",
    "**It returns the literal string `'tools'`**. If your node has another name, `compile()` refuses the graph until you pass a path map.",
    "**Pass the path map explicitly**, even when the names match, to write the coupling down.",
    "**Unroll when you need**: a step budget, per-tool approval, per-tool error policy, trimming, multiple tool nodes, or a testable node.",
    "**The prebuilts are the right default** — see the long form, ship the short one, unroll what a requirement touches."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "What happens when you call ToolNode.invoke() directly with a config containing a thread_id?",
        options: [
          "It executes the tool calls normally",
          "ValueError: it must run inside a graph",
          "It returns an empty message list",
          "It works only with a checkpointer"
        ],
        answer: 1,
        why: "ToolNode depends on configuration the graph runtime injects, and no hand-constructed config satisfies it — none of no-config, an empty configurable, or a thread_id works. The practical consequence is that unlike a hand-written tool node, which is a plain function testable as a dict in and a dict out, probing ToolNode requires building and compiling a throwaway graph around it."
      },
      {
        stem: "A tool raises an exception inside a ToolNode with default settings. What happens?",
        options: [
          "The model gets a ToolMessage with status 'error'",
          "The exception stops the run",
          "The call is repeated up to three times",
          "The node returns an empty message list"
        ],
        answer: 1,
        why: "The default handles only what the model got wrong: an unknown tool name or arguments that do not fit the schema. An exception from your own code is re-raised. With `handle_tool_errors=True`, a type or a function you choose which errors the model may see."
      },
      {
        stem: "A tool node is renamed from 'tools' to 'execute_tools', and the router is still `tools_condition` without a path map. What happens?",
        options: [
          "The graph compiles and the first tool call fails",
          "compile() raises a ValueError",
          "The run ends silently after the agent node",
          "The condition looks up the new name by itself"
        ],
        answer: 1,
        why: "`tools_condition` returns the string 'tools' and its return type says so, as a `Literal`. The compiler reads the annotation, finds no node of that name and refuses. The path map {'tools': 'execute_tools', END: END} connects the two names."
      },
      {
        stem: "Which requirement does NOT force you to unroll the prebuilts?",
        options: [
          "Enforcing a maximum number of agent steps",
          "Calling several tools in response to one model message",
          "Requiring human approval before a specific tool runs",
          "Applying a different retry policy per tool"
        ],
        answer: 1,
        why: "ToolNode already handles multiple tool calls in a single AIMessage, returning one ToolMessage per call with the correct tool_call_id on each — that is one of the things it does better than most hand-written versions. A step budget needs the router, per-tool approval needs interrupt() inside the tool node, and per-tool error policy needs the tool node opened up."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "The prebuilts",
    questions: [
      {
        level: "core",
        q: "Would you use ToolNode and tools_condition, or write them yourself?",
        strong: "A strong answer uses them and knows exactly what they hide.",
        answer: [
          { t: "p", text: "Use them, and know the two things they hide." },
          {
            t: "p",
            text: "They get the bookkeeping right, which is the main argument. Several tool calls in one message, one ToolMessage per call, each carrying the originating tool_call_id — and losing an id is a genuine error, because the model then has a result it cannot attribute to a request."
          },
          {
            t: "p",
            text: "The first hidden thing is that tools_condition returns the literal string 'tools', so it assumes your node is named that. Rename the node and compile() refuses the graph, because the return type is a Literal. I pass the path map explicitly even when the names match, so the connection is visible in my code."
          },
          {
            t: "p",
            text: "The second is that ToolNode cannot be invoked on its own. I tried it with no config, an empty configurable and a thread_id, and all three raise about a missing config key. So unlike a hand-written tool node, which is a plain function, testing it means wrapping it in a throwaway graph. tools_condition by contrast is directly callable, so the router is the cheap test and the tool node is not."
          }
        ]
      },
      {
        level: "advanced",
        q: "What would make you stop using the prebuilt agent loop?",
        strong: "A strong answer names specific requirements and the node each touches.",
        answer: [
          {
            t: "p",
            text: "Any one of about six requirements, and each of them touches a specific node — which is why I would unroll only the node it touches rather than abandoning the prebuilts wholesale."
          },
          {
            t: "p",
            text: "A step budget goes in the router, because tools_condition has no notion of one and the recursion limit is the wrong backstop for a paid loop. Per-tool approval goes inside the tool node, because the interrupt has to happen per call rather than per step. An error policy per tool goes there too: handle_tool_errors is one rule for the whole node, and a lookup that timed out needs another rule than a payment that failed."
          },
          {
            t: "p",
            text: "History trimming goes in the agent node, which is also where a system prompt belongs. Routing to different tool nodes by permission or cost needs the conditional edge opened up."
          },
          {
            t: "p",
            text: "And testability, which I would weigh more than people expect. ToolNode needs a compiled graph to exercise, so if the tool node is where my error handling and approval logic lives, I would rather it were a plain function I can call with a dict."
          },
          {
            t: "p",
            text: "The framing I would push back on is treating the prebuilts as a beginner's option. They are correct for the common case and they handle details most hand-written versions get wrong. The question is only whether a specific requirement has arrived."
          }
        ]
      },
      {
        level: "core",
        q: "How would you test an agent graph?",
        strong: "A strong answer works around ToolNode not being callable.",
        answer: [
          {
            t: "p",
            text: "In layers, and shaped around the fact that one of the two prebuilt components cannot be invoked on its own."
          },
          {
            t: "p",
            text: "The tools themselves first, as plain functions — they are ordinary code and the cheapest thing to cover. Then the router: tools_condition is a pure function of state, so I can assert directly that a message with tool calls routes to tools and one without routes to END."
          },
          {
            t: "p",
            text: "The tool node is the awkward one. ToolNode raised on every direct invocation I tried — no config, empty configurable, a thread_id — so exercising it means a throwaway three-line graph. I would keep that as a fixture, because the behaviours worth pinning are real: several calls in one message producing one ToolMessage each with the right tool_call_id, and which failures become a message and which are raised."
          },
          {
            t: "p",
            text: "Then the loop end to end with a scripted model, which is what makes agent testing tractable at all. A fixed script of AIMessages — one requesting a tool, one answering — makes the whole run deterministic while every piece of machinery is real."
          },
          {
            t: "p",
            text: "And one test that asserts on the final state rather than a node's return value, because a node returning a key not in the schema has it silently dropped while its own test passes."
          }
        ]
      }
    ]
  }
});
