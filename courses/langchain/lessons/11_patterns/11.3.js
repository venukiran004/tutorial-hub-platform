EC.receiveLesson({
  id: "11.3",
  lede: "ReAct is 9.1's agent loop with the **reasoning made explicit in the message history** — and that is the whole mechanism, not a separate feature. The first `AIMessage` carries both content (*“I should look up the refund policy first”*) and a tool call, so the next model call sees what the previous turn was thinking. Which means the reasoning **costs tokens on every subsequent call** and is the first thing 9.5's trimming will remove. The loop guards are not optional: with a model that never stops asking, a three-step budget in the router plus a `give_up` **node** produced a usable answer rather than an exception — and that node is what turns *“the agent failed”* into a response you can show a user.",
  objectives: [
    "Describe the reason-act-observe-repeat cycle",
    "Explain where the reasoning actually lives and what it costs",
    "Design the state schema and say what does not belong in it",
    "Add a step budget and a give-up node",
    "Say what ReAct is good and bad at"
  ],
  prerequisites: ["9.1", "10.5"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "cycle",
      text: "Reason, act, observe, repeat",
      sub: "And the reasoning is content"
    },
    {
      kind: "steps",
      title: "The reasoning IS the message history",
      caption: "ReAct is 9.1's loop with the reasoning made explicit — and that is the whole mechanism, not a separate feature. The first `AIMessage` carries **both** content and `tool_calls`, which is why dropping that content removes the pattern and leaves the loop (13.6).",
      items: [
        {
          label: "AIMessage(content + tool_calls)",
          desc: "“I should look up the order” AND the call itself, in one message",
          tone: "violet",
          code: "the thought"
        },
        {
          label: "ToolMessage(result)",
          desc: "the observation, matched by tool_call_id",
          tone: "warn",
          code: "the observation"
        },
        {
          label: "the model reads BOTH next turn",
          desc: "its own stated intent plus what came back — that is the reasoning trace",
          tone: "accent",
          code: "the loop"
        },
        {
          label: "so a window that drops content breaks it",
          desc: "the observations are the bulky part, so a window keeps the JSON and evicts the intent",
          tone: "crit",
          code: "13.6"
        }
      ],
      t: "diagram",
      id: "dg-11_3-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "Reason, act, observe, twice (executed)",
      code: `import operator
from typing import Annotated, TypedDict
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langchain_core.tools import tool
from langgraph.graph import END, START, StateGraph, add_messages
from langgraph.prebuilt import ToolNode, tools_condition
from fake import FakeChatModel, ask, call, show

@tool
def lookup_policy(topic: str) -> str:
    """Look up a company policy."""
    return "Refunds are available within 30 days of purchase."

@tool
def order_date(order_id: str) -> str:
    """The purchase date of an order, and its age in days."""
    return "2026-11-02, 45 days ago"

TOOLS = [lookup_policy, order_date]

class ReActState(TypedDict):
    messages: Annotated[list, add_messages]
    steps: Annotated[int, operator.add]

def build(model, router=tools_condition, more=None):
    bound = model.bind_tools(TOOLS)
    g = StateGraph(ReActState)
    g.add_node(
        "agent", lambda s: {"messages": [bound.invoke(s["messages"])], "steps": 1}
    )
    g.add_node("tools", ToolNode(TOOLS))
    if more:
        g.add_node("give_up", more)
    g.add_edge(START, "agent")
    g.add_edge("tools", "agent")
    g.add_conditional_edges(
        "agent", router, ["tools", END] + (["give_up"] if more else [])
    )
    return g.compile()

SCRIPT = [
    ask(call("lookup_policy", topic="refunds"), text="I need the rule first."),
    ask(
        call("order_date", order_id="7"),
        text="30 days. Now I need the age of the order.",
    ),
    "Order 7 is 45 days old, so the 30 days are over.",
]
question = {"messages": [HumanMessage("Can I still return order 7?")], "steps": 0}
model = FakeChatModel(SCRIPT)
out = build(model).invoke(question)
show(out["messages"])
print("steps:", out["steps"])`,
      out: `human   Can I still return order 7?
ai      I need the rule first. -> lookup_policy(topic='refunds')
tool    Refunds are available within 30 days of purchase.
ai      30 days. Now I need the age of the order. -> order_date(order_id='7')
tool    2026-11-02, 45 days ago
ai      Order 7 is 45 days old, so the 30 days are over.
steps: 3`,
      caption: "The first two `ai` messages have **both** text and a tool call. The second action exists only because of the first result."
    },
    {
      t: "trace",
      kind: "state",
      title: "A ReAct run, step by step",
      caption: "Read the `messages` row: each turn adds a thought, an action and an observation.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 72, label: "START" },
          { id: "agent", x: 228, y: 72, label: "agent" },
          { id: "tools", x: 412, y: 48, label: "tools" },
          { id: "give_up", x: 412, y: 96, label: "give_up" },
          { id: "__end__", x: 595, y: 72, label: "END" }
        ],
        edges: [
          ["__start__", "agent", "", false],
          ["agent", "__end__", "", true],
          ["agent", "give_up", "", true],
          ["agent", "tools", "", true],
          ["tools", "agent", "", false],
          ["give_up", "__end__", "", false]
        ],
        width: 640,
        height: 144
      },
      runs: [
        {
          label: "one tool is enough",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["messages", null, "human: Can I still return order 7?", true], ["steps", null, "0", true]],
              next: ["agent"],
              note: ""
            },
            {
              label: "agent",
              active: ["agent"],
              done: [],
              ups: [["agent", "{messages: [ai: I need the rule first. → lookup_policy(topic='refunds')], steps: 1}"]],
              rows: [
                [
                  "messages",
                  "human: Can I still return order 7?",
                  `human: Can I still return order 7?
ai: I need the rule first. → lookup_policy(topic='refunds')`,
                  true
                ],
                ["steps", "0", "1", true]
              ],
              next: ["tools"],
              note: "Thought and action in one message."
            },
            {
              label: "tools",
              active: ["tools"],
              done: ["agent"],
              ups: [["tools", "{messages: [tool: Refunds are available within 30 days of purchase.]}"]],
              rows: [
                [
                  "messages",
                  `human: Can I still return order 7?
ai: I need the rule first. → lookup_policy(topic='refunds')`,
                  `human: Can I still return order 7?
ai: I need the rule first. → lookup_policy(topic='refunds')
tool: Refunds are available within 30 days of purchase.`,
                  true
                ],
                ["steps", "1", "1", false]
              ],
              next: ["agent"],
              note: "The observation."
            },
            {
              label: "agent",
              active: ["agent"],
              done: ["agent", "tools"],
              ups: [["agent", "{messages: [ai: Order 7 is 45 days old, so the 30 days are over.], steps: 1}"]],
              rows: [
                [
                  "messages",
                  `human: Can I still return order 7?
ai: I need the rule first. → lookup_policy(topic='refunds')
tool: Refunds are available within 30 days of purchase.`,
                  `human: Can I still return order 7?
ai: I need the rule first. → lookup_policy(topic='refunds')
tool: Refunds are available within 30 days of purchase.
ai: Order 7 is 45 days old, so the 30 days are over.`,
                  true
                ],
                ["steps", "1", "2", true]
              ],
              next: ["__end__"],
              note: "The model reads everything above, and answers."
            }
          ]
        },
        {
          label: "needs two, budget is 2",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["messages", null, "human: Can I still return order 7?", true], ["steps", null, "0", true]],
              next: ["agent"],
              note: ""
            },
            {
              label: "agent",
              active: ["agent"],
              done: [],
              ups: [["agent", "{messages: [ai: I need the rule first. → lookup_policy(topic='refunds')], steps: 1}"]],
              rows: [
                [
                  "messages",
                  "human: Can I still return order 7?",
                  `human: Can I still return order 7?
ai: I need the rule first. → lookup_policy(topic='refunds')`,
                  true
                ],
                ["steps", "0", "1", true]
              ],
              next: ["tools"],
              note: ""
            },
            {
              label: "tools",
              active: ["tools"],
              done: ["agent"],
              ups: [["tools", "{messages: [tool: Refunds are available within 30 days of purchase.]}"]],
              rows: [
                [
                  "messages",
                  `human: Can I still return order 7?
ai: I need the rule first. → lookup_policy(topic='refunds')`,
                  `human: Can I still return order 7?
ai: I need the rule first. → lookup_policy(topic='refunds')
tool: Refunds are available within 30 days of purchase.`,
                  true
                ],
                ["steps", "1", "1", false]
              ],
              next: ["agent"],
              note: ""
            },
            {
              label: "agent",
              active: ["agent"],
              done: ["agent", "tools"],
              ups: [
                [
                  "agent",
                  "{messages: [ai: 30 days. Now I need the age of the order. → order_date(order_id='7')], steps: 1}"
                ]
              ],
              rows: [
                [
                  "messages",
                  `human: Can I still return order 7?
ai: I need the rule first. → lookup_policy(topic='refunds')
tool: Refunds are available within 30 days of purchase.`,
                  `human: Can I still return order 7?
ai: I need the rule first. → lookup_policy(topic='refunds')
tool: Refunds are available within 30 days of purchase.
ai: 30 days. Now I need the age of the order. → order_date(order_id='7')`,
                  true
                ],
                ["steps", "1", "2", true]
              ],
              next: ["give_up"],
              note: "The second action depends on the first result. This is what the loop is for."
            },
            {
              label: "give_up",
              active: ["give_up"],
              done: ["agent", "tools"],
              ups: [
                ["give_up", "{messages: [tool: not run: budget used up, ai: I could not finish this in 2 steps.]}"]
              ],
              rows: [
                [
                  "messages",
                  `human: Can I still return order 7?
ai: I need the rule first. → lookup_policy(topic='refunds')
tool: Refunds are available within 30 days of purchase.
ai: 30 days. Now I need the age of the order. → order_date(order_id='7')`,
                  `human: Can I still return order 7?
ai: I need the rule first. → lookup_policy(topic='refunds')
tool: Refunds are available within 30 days of purchase.
ai: 30 days. Now I need the age of the order. → order_date(order_id='7')
tool: not run: budget used up
ai: I could not finish this in 2 steps.`,
                  true
                ],
                ["steps", "2", "2", false]
              ],
              next: ["__end__"],
              note: "The budget is used up. `give_up` answers the open tool call and then the user."
            }
          ]
        }
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "The reasoning is not a separate mechanism",
      body: [
        {
          t: "p",
          text: "It is content in the message list, and it stays there — so the next model call sees what the previous turn was thinking. That is the entire difference between ReAct and a bare tool-calling loop."
        },
        {
          t: "p",
          text: "Which has a cost: the reasoning text is carried on **every** subsequent call, so a long ReAct run pays for its own earlier thoughts repeatedly. It is also the first thing 9.5's trimming will remove, which quietly turns ReAct back into a bare loop."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "What the model saw on each call (executed)",
      code: `for i, seen in enumerate(model.seen, 1):
    print(
        f"call {i}: {len(seen)} messages, {sum(len(str(m.content)) for m in seen)} characters of text"
    )`,
      out: `call 1: 1 messages, 27 characters of text
call 2: 3 messages, 98 characters of text
call 3: 5 messages, 162 characters of text`,
      caption: "9.1's growing list, now carrying reasoning as well as results. Every later call pays for the earlier thoughts."
    },
    { t: "h2", n: "02", id: "schema", text: "The state schema", sub: "And what does not belong in it" },
    {
      t: "code",
      lang: "python",
      title: "Two keys",
      code: `class ReActState(TypedDict):
    messages: Annotated[list, add_messages]
    steps: Annotated[int, operator.add]`,
      caption: "Messages because the loop is the list; a counter because the router needs it."
    },
    {
      t: "code",
      lang: "python",
      title: "Two keys",
      code: `class ReActState(TypedDict):
    messages: Annotated[List[BaseMessage], add_messages]
    steps: Annotated[int, operator.add]`,
      caption: "Messages because the loop is the list; a counter because the router needs it."
    },
    {
      t: "callout",
      kind: "trap",
      title: "No `current_tool` or `last_result` key",
      body: [
        {
          t: "p",
          text: "The message list already holds both. Duplicating them gives you **two sources of truth that can disagree**, and the message list is the one the model actually reads."
        },
        {
          t: "p",
          text: "8.8's tell applies too: a key that exists only so a router can read back what a node already knew is a `Command` waiting to happen. The step counter is different — it is genuinely a property of the run that no single node knows."
        }
      ]
    },
    { t: "h2", n: "03", id: "guards", text: "The loop guards", sub: "And the give-up node" },
    {
      kind: "trace",
      title: "A model that never stops asking, and the graph returned anyway",
      caption: "Three steps taken, then an `AIMessage` a caller can show a user — **the graph returned rather than raising.** Two things earn their place here. **The budget is in the router, so the graph exits instead of hitting the recursion limit** (8.9, 10.5). And `guarded` **wraps** `tools_condition` rather than replacing it — 9.2's unrolling done minimally: keep the prebuilt's logic, add the one thing it has no notion of.",
      left: "step",
      codeW: 170,
      vars: ["router returns", "steps"],
      steps: [
        { code: "1", state: ["tools_condition -> tools", "1"], tone: "good" },
        { code: "2", state: ["tools_condition -> tools", "2"], changed: [1], tone: "good" },
        { code: "3", state: ["give_up", "3"], changed: [0], tone: "warn", note: "budget spent" },
        {
          code: "result",
          state: ["'I could not... in 3 steps.'", "3"],
          tone: "violet",
          note: "returned, not raised"
        }
      ],
      t: "diagram",
      id: "dg-11_3-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "A budget in the router (executed)",
      code: `BUDGET = 3

def guarded(state):  # wraps the prebuilt condition and adds one thing
    go = tools_condition(state)
    return "give_up" if go == "tools" and state["steps"] >= BUDGET else go

def give_up(state):
    unanswered = [
        ToolMessage("not run: step budget used up", tool_call_id=c["id"])
        for c in state["messages"][-1].tool_calls
    ]
    return {
        "messages": [
            *unanswered,
            AIMessage(f"I could not complete this in {BUDGET} steps."),
        ]
    }

restless = FakeChatModel([lambda m: ask(call("lookup_policy", topic="refunds"))])
out = build(restless, guarded, give_up).invoke(question)
print("steps:", out["steps"], "| last message:", out["messages"][-1].content)`,
      out: "steps: 3 | last message: I could not complete this in 3 steps.",
      caption: "The graph **returned** rather than raising."
    },
    {
      t: "callout",
      kind: "good",
      title: "The give-up node is what makes failure usable",
      body: [
        {
          t: "p",
          text: "The budget being in the router means the graph returns rather than hitting the recursion limit (8.9, 10.5). But the `give_up` **node** is what matters more than it looks: it turns *“the agent failed”* into a response a caller can show a user."
        },
        {
          t: "p",
          text: "Without it, exhaustion is a `GraphRecursionError` — which means the caller gets an exception, the user gets a 500, and nothing distinguishes a hard task from a broken one. With it, the system has an answer: *“I could not complete this in three steps.”*"
        }
      ]
    },
    {
      t: "p",
      text: "Note also that `guarded` wraps `tools_condition` rather than replacing it — which is 9.2's unrolling done minimally. You keep the prebuilt's logic and add exactly the one thing it has no notion of."
    },
    { t: "h2", n: "04", id: "goodat", text: "What ReAct is good at", sub: "And bad at" },
    {
      kind: "flow",
      title: "Good at exploration, bad at commitment",
      caption: "It fits when **the next action genuinely depends on the last result** — searching, diagnosing, following a trail, recovering from a tool failure by trying something else. It fits badly where a router already works, and badly on **long plans, because the model re-decides from scratch every turn and so has no commitment to a strategy.** And the cost is unpredictable for a plain reason: **the step count is model output.**",
      cols: 3,
      nodes: [
        {
          id: "e",
          label: "Exploration: search, diagnose, trail",
          sub: "the next step depends on the last",
          tone: "good"
        },
        { id: "f", label: "Recovering from a tool failure", sub: "by trying something else", tone: "good" },
        { id: "r", label: "Anything a router does", sub: "one classification is cheaper", tone: "warn" },
        { id: "p", label: "Long plans", sub: "it re-decides every turn", tone: "crit" },
        { id: "c", label: "Predictable cost", sub: "the step count is model output", tone: "crit" }
      ],
      edges: [["e", "f"], ["r", "p"], ["p", "c"]],
      t: "diagram",
      id: "dg-11_3-04-3"
    },
    {
      t: "table",
      head: ["good at", "bad at"],
      rows: [
        [
          "the next action genuinely depends on the last result",
          "anything a router does — one classification is cheaper and cannot loop"
        ],
        [
          "exploration: searching, diagnosing, following a trail",
          "long plans — the model re-decides from scratch every turn, so it has no commitment to a strategy"
        ],
        [
          "recovering from a tool failure by trying something else",
          "predictable cost — the step count is model output"
        ]
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "ReAct is right when the unpredictability is in the task",
      body: [
        {
          t: "p",
          text: "Not in your design. If you can draw the sequence, draw it — and that is 11.1's test restated: the loop earns its cost only when the next action depends on the last result in a way you cannot enumerate."
        },
        {
          t: "p",
          text: "The no-commitment property is the one that surprises people. ReAct re-decides everything every turn, which is why it recovers well from a failed tool and why it wanders on a six-step task — and it is exactly what 11.6's plan-and-execute fixes."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Build ReAct and guard it",
      difficulty: "core",
      minutes: 34,
      body: [
        {
          t: "p",
          text: "Long ReAct runs fill the context window. Write `compact(messages)`, which makes the history much smaller but keeps the question, all thoughts, and every pair of tool call and result. Compare it with simply keeping the last four messages."
        }
      ],
      requirements: [
        "The question and all thoughts are kept",
        "No tool call loses its result",
        "Only old tool results are shortened",
        "Show what keeping the last four messages would lose"
      ],
      hint: "`message.model_copy(update={'content': ...})` gives you a changed copy with the same id.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# trimming a ReAct history without losing the thread: shorten old observations, keep
# thoughts and pairs
LONG = (
    "Refunds are available within 30 days of purchase. " + "Further terms apply. " * 40
)

def compact(messages, keep_last=2, limit=60):
    tools = [m for m in messages if m.type == "tool"]
    old = {m.id for m in tools[:-keep_last]}
    return [
        (
            m.model_copy(update={"content": m.content[:limit] + " [shortened]"})
            if m.id in old and len(m.content) > limit
            else m
        )
        for m in messages
    ]

history = [HumanMessage("Can I return order 7?", id="q")]
for i in range(5):
    c = call("lookup_policy", topic=f"t{i}")
    history += [
        AIMessage(f"Thought {i}", tool_calls=[c], id=f"a{i}"),
        ToolMessage(LONG, tool_call_id=c["id"], id=f"t{i}"),
    ]

size = lambda ms: sum(len(m.content) for m in ms)
naive, good = history[-4:], compact(history)
print("full:   ", len(history), "messages,", size(history), "characters")
print(
    "last 4: ",
    len(naive),
    "messages,",
    size(naive),
    "characters; question kept:",
    any(m.id == "q" for m in naive),
)
print(
    "compact:",
    len(good),
    "messages,",
    size(good),
    "characters; question kept:",
    any(m.id == "q" for m in good),
)
assert [m.content for m in good if m.type == "ai"] == [f"Thought {i}" for i in range(5)]`,
        out: `full:    11 messages, 4516 characters
last 4:  4 messages, 1798 characters; question kept: False
compact: 11 messages, 2062 characters; question kept: True`,
        notes: [
          {
            t: "p",
            text: "The reasoning lives in the text of the AI messages. Cut them and ReAct becomes a loop without a memory of its intentions."
          },
          { t: "p", text: "Tool results are the large part and the part that ages fastest. Shorten those." },
          { t: "p", text: "No message is removed, so every tool call still has its answer." },
          {
            t: "p",
            text: "Call `compact` in the agent node, before the model. The state keeps the full texts."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the agent that got worse after a trimming fix",
      body: [
        {
          t: "p",
          text: "A ReAct agent is hitting context limits on long runs. The team adds a trimming node that keeps the last four messages. Context errors stop, and the agent begins repeating tool calls it has already made and taking more steps to finish."
        },
        {
          t: "p",
          text: "The trim is dropping the earlier `AIMessage` content — the reasoning — along with older tool results. ReAct's whole mechanism is that the model can see what previous turns were thinking, so trimming it removes the pattern while leaving the loop. The agent is now re-deriving its intent every turn from whatever four messages survive."
        },
        {
          t: "p",
          text: "The structural fix is to trim selectively: keep the original question and a summary of earlier reasoning, and drop the bulky tool observations instead — which are usually the large part anyway. That is what `add_messages`' id-based replacement is for (8.3): replace a run of old messages with one summary rather than dropping them. The general point is that in ReAct the reasoning is data the pattern depends on, so a trimming policy that treats all messages as interchangeable will remove the thing that was working."
        }
      ]
    }
  ],
  takeaways: [
    "**ReAct is 9.1's loop with the reasoning made explicit in the message history.**",
    "**The first `AIMessage` carries both content and a tool call**, and the content stays.",
    "**So the reasoning is content, not a separate mechanism.**",
    "**Which means it costs tokens on every subsequent call.**",
    "**And it is the first thing trimming removes**, quietly turning ReAct back into a bare loop.",
    "**The schema is messages plus a step counter** — nothing else.",
    "**No `current_tool` or `last_result`**: the message list holds both, and duplicating creates disagreement.",
    "**The budget goes in the router**, so the graph returns rather than hitting the recursion limit.",
    "**Wrap `tools_condition` rather than replacing it** — minimal unrolling (9.2).",
    "**The `give_up` node makes failure usable** — a response rather than a 500.",
    "**Good at: dependent next actions, exploration, recovering from a tool failure.**",
    "**Bad at: anything a router does, long plans, and predictable cost.**",
    "**It re-decides every turn**, which is why it recovers well and wanders on long tasks.",
    "**ReAct is right when the unpredictability is in the task, not the design.**"
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Where does ReAct's reasoning live?",
        options: [
          "In a dedicated state key the router reads",
          "In the AIMessage content beside the tool call",
          "In the tool node's output beside the result",
          "In a scratchpad the framework keeps separately"
        ],
        answer: 1,
        why: "The model emits content and a tool call in the same message, and the content persists in the list. That is the whole mechanism: the next call sees what the previous turn intended. It also means the reasoning is carried on every subsequent call, so it costs tokens repeatedly — and it is the first thing an undiscriminating trimming policy removes."
      },
      {
        stem: "What does NOT belong in a ReAct state schema?",
        options: [
          "A step counter for the router",
          "A last_result key duplicating messages",
          "The message list with add_messages",
          "Anything beyond the two above"
        ],
        answer: 1,
        why: "The tool's result is already in the history as a ToolMessage, and that is the copy the model actually reads. A duplicate key can disagree with it, and nothing resolves the conflict. The step counter is different: it is a property of the run that no individual node knows, which is exactly what state is for."
      },
      {
        stem: "Why does a give_up node matter more than just putting a budget in the router?",
        options: [
          "It prevents the recursion limit from firing",
          "Exhaustion becomes a reply, not an exception",
          "It records which exit fired for monitoring",
          "It lets the agent retry with a bigger budget"
        ],
        answer: 1,
        why: "A budget in the router means the graph stops; a give-up node means it stops with something to say. Without it the caller receives an error and the user receives a 500, and nothing distinguishes a genuinely hard request from a broken system. With it, 'I could not complete this in three steps' is a result the product can handle."
      },
      {
        stem: "An agent starts repeating tool calls after a trimming node is added. Why?",
        options: [
          "The trim broke tool_call_id pairing",
          "The trim dropped the earlier reasoning",
          "Trimming invalidates checkpoint history",
          "The trim reset the step counter"
        ],
        answer: 1,
        why: "ReAct depends on the model seeing what previous turns were thinking, and that reasoning is ordinary message content. A policy that keeps the last N messages treats it as interchangeable with tool observations and removes it first. Trimming selectively — summarising earlier reasoning and dropping bulky tool results — preserves the pattern, which is what id-based message replacement exists for."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "ReAct",
    questions: [
      {
        level: "core",
        q: "What distinguishes ReAct from a plain tool-calling loop?",
        strong: "A strong answer says the reasoning is message content.",
        answer: [
          {
            t: "p",
            text: "The reasoning is explicit in the message history. The model emits content saying what it intends and why, in the same message as the tool call, and that content stays in the list."
          },
          {
            t: "p",
            text: "So the next model call sees not just the tool result but what the previous turn was trying to do. That is the entire difference — it is not a separate mechanism, it is content."
          },
          {
            t: "p",
            text: "Which has a cost worth being aware of: the reasoning is carried on every subsequent call, so a long run pays for its own earlier thoughts repeatedly. And it is the first thing a naive trimming policy removes, which quietly turns ReAct back into a bare loop. I have seen an agent start repeating tool calls after someone added a keep-the-last-four-messages trim."
          },
          {
            t: "p",
            text: "So if I am trimming a ReAct agent, I would summarise the earlier reasoning rather than drop it, and drop the bulky tool observations instead — which are usually the large part anyway."
          }
        ]
      },
      {
        level: "advanced",
        q: "How would you make a ReAct agent production-ready?",
        strong: "A strong answer adds a budget, a give-up node, and keeps the schema small.",
        answer: [
          { t: "p", text: "Three things, and the third is the one people skip." },
          {
            t: "p",
            text: "A step budget in the router, read from a counter in the state. That makes the graph return rather than hit the recursion limit, which matters because an exception as the normal failure path means you cannot distinguish a hard task from a runaway. I would wrap tools_condition rather than replace it, so I keep the prebuilt's logic and add only the thing it has no notion of."
          },
          {
            t: "p",
            text: "A progress check alongside it, because a budget bounds the iterations and notices nothing about whether anything is advancing. An agent making the same tool call repeatedly will burn the full budget."
          },
          {
            t: "p",
            text: "And a give-up node, which is the one that gets omitted. A budget means the graph stops; a give-up node means it stops with something to say. Without it the caller gets an exception and the user gets a 500, and 'this request was genuinely hard' is indistinguishable from 'the system is broken'."
          },
          {
            t: "p",
            text: "Beyond that I would keep the schema to messages and a counter. No last_result or current_tool keys — the message list already holds those and is the copy the model reads, so a duplicate is a second source of truth that can disagree with it."
          }
        ]
      },
      {
        level: "core",
        q: "What tools would you give a ReAct agent?",
        strong: "A strong answer bounds the toolset and designs the descriptions.",
        answer: [
          {
            t: "p",
            text: "Few, narrow, and each one obviously distinct from the others — because the model chooses between them from their descriptions alone, and similar tools produce wrong choices."
          },
          {
            t: "p",
            text: "Few, because every tool is in the prompt on every call. A dozen tools is a large fixed token cost per turn, multiplied by the turn count, and it also makes the choice harder rather than richer."
          },
          {
            t: "p",
            text: "Narrow, because a tool that does several things needs arguments the model has to get right, and each argument is a failure mode. Two tools with no arguments beat one tool with a mode flag."
          },
          {
            t: "p",
            text: "Distinct, because the model's only information is the description. If two tools could plausibly serve the same request, it will sometimes pick the wrong one — and that failure looks like a reasoning failure when it is a naming problem."
          },
          {
            t: "p",
            text: "I would also think about what a tool returns. A tool returning a large blob puts that blob in the message history for every subsequent turn, so it is paid repeatedly. Returning a summary with an id to fetch detail is often better."
          },
          {
            t: "p",
            text: "And none of them should do anything irreversible without an approval gate, because an agent chooses its own actions and the step count is model output."
          }
        ]
      }
    ]
  }
});
