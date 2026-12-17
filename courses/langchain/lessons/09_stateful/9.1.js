EC.receiveLesson({
  id: "9.1",
  lede: "3.3's agent was a loop you could not see inside. Here it is as a graph, and the whole thing is two nodes plus a conditional edge — with the `tools → agent` edge being the cycle a chain could not express (8.1). What the trace shows is that the loop works by **growing the message list**: call one received 1 message, call two received 3, and the tool result reached the model as a `ToolMessage` in the history rather than as an argument. Which is why `add_messages` is the right reducer here — the agent loop is literally an accumulating list. And the termination condition is the router, so **the model decides when the loop ends**.",
  objectives: [
    "Build the agent loop as a two-node graph",
    "Explain how a tool result reaches the model",
    "Identify where the termination condition lives",
    "Show what happens when the model never stops asking",
    "Say why the long form is worth seeing before the prebuilts"
  ],
  prerequisites: ["8.7", "3.3"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "shape",
      text: "Two nodes and a conditional edge",
      sub: "That is the whole agent"
    },
    {
      kind: "cycle",
      title: "Two nodes and a conditional edge is the whole agent",
      caption: "The agent node calls the model; the conditional edge asks whether it requested a tool; the tool node runs it and the edge goes back. **Four messages for one tool round** — 3.3's 2n + 2 arithmetic, now as a graph. Everything the rest of this module adds — approval gates, trimming, step budgets, memory — is a modification to one of these two nodes or the edge between them.",
      centre: "until no tool is asked for",
      nodes: [
        { label: "agent", sub: "calls the model", tone: "violet", edge: "tool requested?" },
        { label: "should_continue", sub: "the conditional edge", tone: "accent", edge: "yes" },
        { label: "tools", sub: "runs it, appends a ToolMessage", tone: "good", edge: "back to agent" }
      ],
      t: "diagram",
      id: "dg-9_1-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "The loop, written out (executed)",
      code: `from typing import Annotated, TypedDict
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langchain_core.tools import tool
from langgraph.graph import END, START, StateGraph, add_messages
from fake import FakeChatModel, ask, call, show  # the scripted model of lesson 0.2

@tool
def lookup_policy(topic: str) -> str:
    """Look up a company policy."""
    return "Refunds are available within 30 days of purchase."

by_name = {"lookup_policy": lookup_policy}

class AgentState(TypedDict):
    messages: Annotated[list, add_messages]

def build(model, schema=AgentState):
    bound = model.bind_tools(list(by_name.values()))

    def agent(state):
        return {"messages": [bound.invoke(state["messages"])]}

    def tools(state):
        return {
            "messages": [
                ToolMessage(
                    str(by_name[c["name"]].invoke(c["args"])), tool_call_id=c["id"]
                )
                for c in state["messages"][-1].tool_calls
            ]
        }

    def should_continue(state):
        return "tools" if getattr(state["messages"][-1], "tool_calls", None) else END

    g = StateGraph(schema)
    g.add_node("agent", agent)
    g.add_node("tools", tools)
    g.add_edge(START, "agent")
    g.add_conditional_edges("agent", should_continue, ["tools", END])
    g.add_edge("tools", "agent")  # the cycle
    return g.compile()

SCRIPT = [
    ask(call("lookup_policy", topic="refunds")),
    "You can return it within 30 days.",
]
model = FakeChatModel(SCRIPT)
app = build(model)
question = {"messages": [HumanMessage("what is the refund policy")]}
show(app.invoke(question)["messages"])`,
      out: `human   what is the refund policy
ai      -> lookup_policy(topic='refunds')
tool    Refunds are available within 30 days of purchase.
ai      You can return it within 30 days.`,
      caption: "The `tools → agent` edge is the thing 8.1 showed a chain cannot express. The model is a script, so the run is the same every time; the graph around it is the real library."
    },
    {
      t: "trace",
      kind: "state",
      title: "Walk through the agent loop",
      caption: "Step through the run and watch the message list grow. The third choice asks for two tools at once.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 55, label: "START" },
          { id: "agent", x: 228, y: 55, label: "agent" },
          { id: "tools", x: 412, y: 55, label: "tools" },
          { id: "__end__", x: 595, y: 55, label: "END" }
        ],
        edges: [
          ["__start__", "agent", "", false],
          ["agent", "__end__", "", true],
          ["agent", "tools", "", true],
          ["tools", "agent", "", false]
        ],
        width: 640,
        height: 110
      },
      runs: [
        {
          label: "one tool call",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["messages", null, "human: what is the refund policy", true]],
              next: ["agent"],
              note: ""
            },
            {
              label: "agent",
              active: ["agent"],
              done: [],
              ups: [["agent", "{messages: [ai: → lookup_policy(topic='refunds')]}"]],
              rows: [
                [
                  "messages",
                  "human: what is the refund policy",
                  `human: what is the refund policy
ai: → lookup_policy(topic='refunds')`,
                  true
                ]
              ],
              next: ["tools"],
              note: "The model did not answer. It returned a message that **asks** for a tool. The router sees `tool_calls` and goes to `tools`."
            },
            {
              label: "tools",
              active: ["tools"],
              done: ["agent"],
              ups: [["tools", "{messages: [tool: Refunds are available within 30 days of purchase.]}"]],
              rows: [
                [
                  "messages",
                  `human: what is the refund policy
ai: → lookup_policy(topic='refunds')`,
                  `human: what is the refund policy
ai: → lookup_policy(topic='refunds')
tool: Refunds are available within 30 days of purchase.`,
                  true
                ]
              ],
              next: ["agent"],
              note: "The node runs the function and appends the result with the id of the request."
            },
            {
              label: "agent",
              active: ["agent"],
              done: ["agent", "tools"],
              ups: [["agent", "{messages: [ai: You can return it within 30 days.]}"]],
              rows: [
                [
                  "messages",
                  `human: what is the refund policy
ai: → lookup_policy(topic='refunds')
tool: Refunds are available within 30 days of purchase.`,
                  `human: what is the refund policy
ai: → lookup_policy(topic='refunds')
tool: Refunds are available within 30 days of purchase.
ai: You can return it w…`,
                  true
                ]
              ],
              next: ["__end__"],
              note: "The model now reads three messages, and answers. No `tool_calls`, so the router ends the run."
            }
          ]
        },
        {
          label: "no tool needed",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["messages", null, "human: hi", true]],
              next: ["agent"],
              note: ""
            },
            {
              label: "agent",
              active: ["agent"],
              done: [],
              ups: [["agent", "{messages: [ai: Hello! How can I help?]}"]],
              rows: [
                [
                  "messages",
                  "human: hi",
                  `human: hi
ai: Hello! How can I help?`,
                  true
                ]
              ],
              next: ["__end__"],
              note: "No `tool_calls` in the answer: the graph ends after one step."
            }
          ]
        },
        {
          label: "two calls at once",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["messages", null, "human: refunds and shipping?", true]],
              next: ["agent"],
              note: ""
            },
            {
              label: "agent",
              active: ["agent"],
              done: [],
              ups: [["agent", "{messages: [ai: → lookup_policy(topic='refunds'); lookup_policy(topic='shipping')]}"]],
              rows: [
                [
                  "messages",
                  "human: refunds and shipping?",
                  `human: refunds and shipping?
ai: → lookup_policy(topic='refunds'); lookup_policy(topic='shipping')`,
                  true
                ]
              ],
              next: ["tools"],
              note: ""
            },
            {
              label: "tools",
              active: ["tools"],
              done: ["agent"],
              ups: [
                [
                  "tools",
                  "{messages: [tool: Refunds are available within 30 days of purchase., tool: Refunds are available within 30 days of purchase.]}"
                ]
              ],
              rows: [
                [
                  "messages",
                  `human: refunds and shipping?
ai: → lookup_policy(topic='refunds'); lookup_policy(topic='shipping')`,
                  `human: refunds and shipping?
ai: → lookup_policy(topic='refunds'); lookup_policy(topic='shipping')
tool: Refunds are available within 30 days of purc…`,
                  true
                ]
              ],
              next: ["agent"],
              note: "Two requests, two results. Each result carries the id of its request."
            },
            {
              label: "agent",
              active: ["agent"],
              done: ["agent", "tools"],
              ups: [["agent", "{messages: [ai: Both are covered.]}"]],
              rows: [
                [
                  "messages",
                  `human: refunds and shipping?
ai: → lookup_policy(topic='refunds'); lookup_policy(topic='shipping')
tool: Refunds are available within 30 days of purc…`,
                  `human: refunds and shipping?
ai: → lookup_policy(topic='refunds'); lookup_policy(topic='shipping')
tool: Refunds are available within 30 days of purc…`,
                  true
                ]
              ],
              next: ["__end__"],
              note: ""
            }
          ]
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "grows",
      text: "The loop works by growing the message list",
      sub: "Measured on each call"
    },
    {
      kind: "flow",
      title: "The agent loop, as a graph you can see inside",
      cols: 3,
      caption: "3.3's loop was something you could not inspect. Here it is two nodes plus a conditional edge — and the `tools → agent` edge is the **cycle a chain could not express** (8.1), which is the whole reason this module exists.",
      nodes: [
        { id: "a", label: "agent", sub: "calls the model", tone: "violet" },
        { id: "t", label: "tools", sub: "executes every call", tone: "warn" },
        { id: "e", label: "END", sub: "no tools requested", tone: "good" }
      ],
      edges: [["a", "t", "asked for tools"], ["t", "a", "the cycle", "dashed"], ["a", "e", "answered"]],
      t: "diagram",
      id: "dg-9_1-02-0"
    },
    {
      t: "code",
      lang: "python",
      title: "What the model received (executed)",
      code: `for i, seen in enumerate(model.seen, 1):
    print(f"call {i} received {len(seen)} message(s)")
    show(seen)`,
      out: `call 1 received 1 message(s)
human   what is the refund policy
call 2 received 3 message(s)
human   what is the refund policy
ai      -> lookup_policy(topic='refunds')
tool    Refunds are available within 30 days of purchase.`,
      caption: "The tool result arrived as a message in the history."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Which is why `add_messages` is the reducer",
      body: [
        {
          t: "p",
          text: "The tool result does not reach the model as an argument or a return value — it is appended to the conversation as a `ToolMessage`, and the model reads it there. So the agent loop is an accumulating list by construction."
        },
        {
          t: "p",
          text: "8.3's warning applies directly: with no reducer, each node's update would replace the list and the model would see only the most recent message. The agent would call a tool, lose the question, and loop forever. That is the single mistake most likely to break an agent built from scratch."
        },
        {
          t: "code",
          lang: "python",
          title: "The same agent without a reducer (executed)",
          code: `class NoReducer(TypedDict):
    messages: list

broken = FakeChatModel(SCRIPT)
build(broken, NoReducer).invoke(question)
print("second call received:")
show(broken.seen[1])`,
          out: `second call received:
tool    Refunds are available within 30 days of purchase.`,
          caption: "The second call sees only the tool result. The question is gone."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "termination",
      text: "The model decides when to stop",
      sub: "And that is the risk"
    },
    {
      kind: "flow",
      title: "The termination condition is the model's judgement",
      caption: "`should_continue` returns `END` **when the model stops asking for tools** — so the stopping decision belongs to the model, which **is the whole idea of an agent and also 8.9's problem**: if the model never stops asking, **only the recursion limit does.** Which is why 8.9 argued for setting that limit deliberately and low on any cyclic graph: here it is not a safety net, it is the only termination guarantee in the design.",
      cols: 3,
      nodes: [
        { id: "m", label: "The model stops asking", sub: "no tool_calls in the reply", tone: "good" },
        { id: "e", label: "should_continue returns END", sub: "the run finishes", tone: "good" },
        { id: "n", label: "The model never stops", sub: "3.7's failure 1", tone: "crit" },
        {
          id: "r",
          label: "Only the recursion limit stops it",
          sub: "8.9's 10,007 supersteps",
          tone: "crit"
        },
        { id: "s", label: "So it is the termination guarantee", sub: "not a safety net", tone: "violet" }
      ],
      edges: [["m", "e"], ["n", "r"], ["r", "s"]],
      t: "diagram",
      id: "dg-9_1-03-2"
    },
    {
      t: "p",
      text: "`should_continue` returns `END` when the model stops asking for tools. So the termination condition is the model's judgement, which is the whole idea of an agent and also 8.9's problem: if the model never stops asking, only the recursion limit does."
    },
    {
      t: "code",
      lang: "python",
      title: "A model that always asks for a tool (executed)",
      code: `greedy = FakeChatModel([lambda messages: ask(call("lookup_policy", topic="refunds"))])
try:
    build(greedy).invoke(question, {"recursion_limit": 8})
except Exception as e:
    print(type(e).__name__, "-", str(e).split(".")[0])
print("model calls paid for:", len(greedy.seen))`,
      out: `GraphRecursionError - Recursion limit of 8 reached without hitting a stop condition
model calls paid for: 4`,
      caption: "With the default limit of 10007 that would be thousands of model calls first."
    },
    {
      t: "callout",
      kind: "trap",
      title: "A production agent needs a step budget in the state",
      body: [
        {
          t: "p",
          text: "8.9 established that relying on the recursion limit makes an exception your normal failure path, so you cannot distinguish a long legitimate run from a runaway. For an agent that matters more than for a pure-computation graph, because each superstep is a paid model call."
        },
        {
          t: "p",
          text: "The shape is an iteration counter in the state, incremented in the agent node, and a router that returns `END` when it reaches a budget. Then “gave up” is a state you can route on, record and return to the caller — and the recursion limit catches only the case where that logic itself failed."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "why",
      text: "Why the long form is worth seeing",
      sub: "9.2 collapses it to four lines"
    },
    {
      kind: "layers",
      title: "Four places a production change lands, and you need the long form to find them",
      caption: "The prebuilts replace both nodes and the graph becomes four lines of wiring — **and every production change is a change to a specific node or edge.** Each row is a modification you can only make if you know which part it belongs to. **The order is: see the long version, use the short one, unroll when a requirement demands it** — the prebuilts are the right default *and* an abstraction you will need to open.",
      items: [
        { label: "the conditional edge", sub: "a step budget", tone: "violet" },
        { label: "the tool node", sub: "per-tool error handling (M14)" },
        { label: "the agent node", sub: "a system prompt, and message trimming (9.5)" },
        { label: "the cycle", sub: "interrupt() for approval (9.7)", tone: "violet" }
      ],
      t: "diagram",
      id: "dg-9_1-04-3"
    },
    {
      t: "p",
      text: "The prebuilts replace both nodes and the graph becomes four lines of wiring. Worth having written it out once, because every production change is a change to a specific node or edge:"
    },
    {
      t: "dl",
      items: [
        ["the conditional edge", "where a step budget goes"],
        ["the tool node", "where per-tool error handling goes (M14)"],
        ["the agent node", "where a system prompt and message trimming go (9.5)"],
        ["the cycle", "where `interrupt()` goes for approval (9.7)"]
      ]
    },
    {
      t: "p",
      text: "Every one of those is a modification you can only make if you know which node or edge it belongs to. The prebuilts are the right default and they are also an abstraction you will need to open — so the order is: see the long version, use the short one, unroll when a requirement demands it."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Build the agent loop from two nodes",
      difficulty: "core",
      minutes: 32,
      body: "Build a tool-calling agent as a graph with an agent node, a tool node and a conditional edge, using a scripted model so the tool call is deterministic. Run it and show every message. Then report what the model received on each call and explain how the tool result reached it. Identify where the termination condition lives, and demonstrate what happens when the model never stops asking for tools. Finally say which production changes belong to which node or edge.",
      requirements: [
        "Build the loop with two nodes and a conditional edge",
        "Show every message in the completed run",
        "Report how many messages the model received on each call",
        "Explain how the tool result reaches the model and why add_messages is required",
        "Identify where the termination condition lives",
        "Show what happens with a model that always requests a tool",
        "Map at least four production requirements to specific nodes or edges"
      ],
      hint: "Record what the model received on each invocation. The growth of that list is the mechanism of the whole loop.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# the same agent with a step budget in the state, so that giving up is a result and
# not an exception
import operator

class Budgeted(TypedDict):
    messages: Annotated[list, add_messages]
    calls: Annotated[int, operator.add]

def build_budgeted(model, limit):
    bound = model.bind_tools(list(by_name.values()))

    def agent(state):
        return {"messages": [bound.invoke(state["messages"])], "calls": 1}

    def tools(state):
        return {
            "messages": [
                ToolMessage(
                    str(by_name[c["name"]].invoke(c["args"])), tool_call_id=c["id"]
                )
                for c in state["messages"][-1].tool_calls
            ]
        }

    def give_up(state):  # answer the open requests, then the user
        open_calls = state["messages"][-1].tool_calls
        return {
            "messages": [
                ToolMessage("not run: budget used up", tool_call_id=c["id"])
                for c in open_calls
            ]
            + [AIMessage("I could not finish this. A colleague will look at it.")]
        }

    def route(state):
        if not state["messages"][-1].tool_calls:
            return END
        return "give_up" if state["calls"] >= limit else "tools"

    g = StateGraph(Budgeted)
    g.add_node("agent", agent)
    g.add_node("tools", tools)
    g.add_node("give_up", give_up)
    g.add_edge(START, "agent")
    g.add_edge("tools", "agent")
    g.add_conditional_edges("agent", route, ["tools", "give_up", END])
    return g.compile()

normal, greedy = FakeChatModel(SCRIPT), FakeChatModel(
    [lambda m: ask(call("lookup_policy", topic="refunds"))]
)
for name, m in (("normal", normal), ("greedy", greedy)):
    out = build_budgeted(m, 3).invoke(question)
    print(
        f"{name}: {out['calls']} model calls, last message: {out['messages'][-1].content}"
    )
    for i, seen in enumerate(m.seen, 1):
        print("   call", i, "received", len(seen), "messages")`,
        out: `normal: 2 model calls, last message: You can return it within 30 days.
   call 1 received 1 messages
   call 2 received 3 messages
greedy: 3 model calls, last message: I could not finish this. A colleague will look at it.
   call 1 received 1 messages
   call 2 received 3 messages
   call 3 received 5 messages`,
        notes: [
          {
            t: "p",
            text: "The tool result reaches the model as a `ToolMessage` in the list. Nothing is passed as an argument."
          },
          {
            t: "p",
            text: "The end of the loop is the router: no `tool_calls`, so `END`. A second exit, the budget, covers the model that never stops."
          },
          {
            t: "p",
            text: "`give_up` also answers the open tool calls. A request without a result makes most providers reject the next turn of the conversation."
          },
          {
            t: "p",
            text: "The prompt and trimming belong in the agent node, error handling in the tool node, the budget in the router, approval before the tool node."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the agent that forgot the question",
      body: [
        {
          t: "p",
          text: "A hand-built agent calls a tool, receives the result, and then calls the same tool again with the same arguments — forever, until the recursion limit. The tool works. The model is fine."
        },
        {
          t: "p",
          text: "The message key has no reducer, so each node's update replaced the list rather than appending. By the second model call the history contained only the `ToolMessage`, so the model had the answer and not the question — and with no question to resolve, asking again is a reasonable thing for it to do."
        },
        {
          t: "p",
          text: "The diagnostic is to print what the model received on each call, which shows a list that never grows. The fix is `Annotated[List[BaseMessage], add_messages]`, and the reason this bug is so common is that 8.3's missing reducer is silent on a sequential path — so every non-looping test passes and the failure only appears once the cycle runs twice."
        }
      ]
    }
  ],
  takeaways: [
    "**The agent loop is two nodes and a conditional edge**, plus a `tools → agent` edge that is the cycle.",
    "**The loop works by growing the message list** — call 1 saw 1 message, call 2 saw 3.",
    "**The tool result reaches the model as a `ToolMessage` in the history**, not as an argument.",
    "**So `add_messages` is required** — without it the model loses the question and loops forever.",
    "**And that failure is silent on a non-looping test** (8.3), which is why it is so common.",
    "**The termination condition is the router**, so the model decides when the loop ends.",
    "**A model that always asks for a tool runs to the recursion limit** — 10007 paid calls by default.",
    "**So put a step budget in the state** and route to `END` on it.",
    "**Then ‘gave up’ is a state you can route on**, not an exception.",
    "**The conditional edge is where a step budget goes.**",
    "**The tool node is where per-tool error handling goes** (M14).",
    "**The agent node is where a system prompt and message trimming go** (9.5).",
    "**The cycle is where `interrupt()` goes for approval** (9.7).",
    "**Which is why the long form is worth seeing before the prebuilts collapse it.**"
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "How does a tool's result reach the model in an agent loop?",
        options: [
          "As an argument to the next model call",
          "As a ToolMessage appended to the history",
          "As a separate state key the agent reads",
          "Through the tool's return value directly"
        ],
        answer: 1,
        why: "The tool node returns a ToolMessage carrying the result and the originating tool_call_id, and the reducer appends it to the message list. The next model call therefore receives the question, the model's tool request and the result as three messages — measured as 1 message on the first call and 3 on the second. This is why the message key must accumulate."
      },
      {
        stem: "An agent calls the same tool repeatedly with identical arguments until the recursion limit. What is the most likely cause?",
        options: [
          "The tool returns an error the model cannot parse",
          "No reducer on messages, so the question was lost",
          "The conditional edge is wired backwards",
          "The recursion limit is configured too low"
        ],
        answer: 1,
        why: "With replacement rather than add_messages, the history contains only the most recent update by the second model call — so the model holds the tool result without the question that motivated it, and asking again is reasonable behaviour. The bug is silent in any test that does not loop twice, which is what makes it the commonest failure in a hand-built agent."
      },
      {
        stem: "Where does an agent's termination condition live?",
        options: [
          "In the recursion limit",
          "In the conditional edge's router",
          "In the tool node's completion signal",
          "In the model's system prompt"
        ],
        answer: 1,
        why: "The router inspects the latest message and returns END when the model stopped requesting tools, so the model's judgement decides the loop's length. Since that judgement can fail, the router is also the right place for an explicit step budget read from the state — making 'gave up' a routable state rather than a GraphRecursionError, which 8.9 showed cannot be distinguished from a runaway."
      },
      {
        stem: "Why write the agent loop out by hand when prebuilts exist?",
        options: [
          "The prebuilts are less efficient at runtime",
          "Production changes target nodes you must identify",
          "The prebuilts cannot use a scripted model",
          "Hand-written nodes are needed for checkpointing"
        ],
        answer: 1,
        why: "The prebuilts are the right default for the common case. But a step budget goes in the router, error policy in the tool node, system prompts and history trimming in the agent node, and approval interrupts in the cycle — so the moment a real requirement arrives you need to know which component it belongs to. Seeing the long form once makes the short form legible rather than opaque."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "The agent loop",
    questions: [
      {
        level: "core",
        q: "Describe a tool-calling agent as a graph.",
        strong: "A strong answer is two nodes, an edge and the accumulating list.",
        answer: [
          {
            t: "p",
            text: "Two nodes and a conditional edge. An agent node that calls the model, a tool node that executes whatever the model asked for, a conditional edge that goes to tools if there are tool calls and to END otherwise, and a normal edge from tools back to agent."
          },
          {
            t: "p",
            text: "That last edge is the cycle, and it is the thing a chain cannot express — which is the whole reason an agent is a graph rather than a pipeline."
          },
          {
            t: "p",
            text: "The mechanism is that the message list grows. I measured it: the first model call received one message, the second received three — the question, the model's tool request, and the tool result as a ToolMessage. The result reaches the model as conversation history, not as an argument."
          },
          {
            t: "p",
            text: "Which makes the reducer on that key load-bearing rather than cosmetic. With plain replacement the second model call sees only the tool result, so the model has the answer without the question and asks again — forever. That is the commonest way a hand-built agent fails, and it is silent in any test that does not loop twice."
          }
        ]
      },
      {
        level: "advanced",
        q: "How do you stop an agent from running away?",
        strong: "A strong answer puts a budget in state, not in the recursion limit.",
        answer: [
          { t: "p", text: "A step budget in the state, checked by the router — not the recursion limit." },
          {
            t: "p",
            text: "The loop's exit condition is the model deciding to stop requesting tools, which is the point of an agent and also something that can fail. If the only backstop is the recursion limit, then the graph's failure path is a GraphRecursionError, and you cannot distinguish a long legitimate run from a runaway."
          },
          {
            t: "p",
            text: "That matters more for an agent than for a computational graph because every superstep is a paid model call. On the version I measured the default limit was 10007 supersteps, and all of them execute — so a runaway spends real money before anything stops it."
          },
          {
            t: "p",
            text: "So: an iteration counter in the state, incremented in the agent node, and a router with three outcomes — finished, continue, budget exhausted. Then 'gave up' is a state I can route on, record, and return to the caller as a proper result. I would make those outcomes an enum and build the path map from it, because the budget-exhausted branch is exactly the rare path nobody tests."
          },
          {
            t: "p",
            text: "And I would still set the recursion limit explicitly and low, as a backstop for the case where my own counter logic is wrong."
          }
        ]
      },
      {
        level: "core",
        q: "What would you put in an agent's state beyond the messages?",
        strong: "A strong answer justifies each key by what reads it.",
        answer: [
          {
            t: "p",
            text: "As little as possible, and each key justified by something that reads it — because the state is serialised on every superstep and every key is visible to every node."
          },
          {
            t: "p",
            text: "The messages, with add_messages as the reducer, because that is the loop's mechanism. A step counter, because the router needs it to enforce a budget and the recursion limit is the wrong backstop for a paid loop."
          },
          {
            t: "p",
            text: "Beyond that I would want a reason for each one. Something the agent learned that a later node needs, like a resolved customer id, earns its place. A field that exists only so a routing function can read back what a node already knew does not — that is a Command waiting to happen."
          },
          {
            t: "p",
            text: "What I would keep out is anything large. A raw provider response or a document's full text gets written on every superstep of the conversation, and I measured an 8 KB blob costing 24 KB across a two-node run. Those belong in storage with a reference in the state."
          },
          {
            t: "p",
            text: "And anything user-scoped rather than conversation-scoped belongs in the store instead, because the whole state is scoped to one thread — so a preference kept there is both forgotten between conversations and re-serialised forever."
          }
        ]
      }
    ]
  }
});
