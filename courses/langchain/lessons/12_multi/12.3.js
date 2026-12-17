EC.receiveLesson({
  id: "12.3",
  lede: "A swarm has no supervisor: each agent decides whether to answer or hand off, and the handoff is a `Command` (8.8) carrying the reason with the destination. That removes the coordination turn — one model call per step instead of two. The characteristic failure is measured and worth stating carefully: two agents each handing to the other ran until `GraphRecursionError`, and **neither agent is broken** — each correctly declines a request outside its area. The loop is a property of **the pair**. The guard has to live in the **shared state**, because no single agent can see the other's handoffs.",
  objectives: [
    "Implement peer-to-peer handoff with Command",
    "Demonstrate the mutual handoff loop",
    "Explain why neither agent is at fault",
    "Put the hop budget where it can work",
    "Compare swarm against supervisor on five dimensions"
  ],
  prerequisites: ["12.2", "8.8"],
  blocks: [
    { t: "h2", n: "01", id: "handoff", text: "Peer-to-peer handoff", sub: "No central router" },
    {
      kind: "trace",
      title: "The reason travelled with the destination",
      caption: "`Command(goto=target, update={...})` is 8.8's case exactly: **the handoff carries both where to go and why, in one return value**, so nothing has to reconstruct the reason from state afterwards. And the count is the swarm's real advantage — **no supervisor means no coordination turn, so one model call per step rather than two.**",
      left: "step",
      codeW: 150,
      vars: ["who ran", "hops", "model calls"],
      steps: [
        { code: "billing", state: ["billing -> tech (not my area)", "1", "1"], tone: "accent" },
        { code: "tech", state: ["tech answered", "1", "2"], changed: [0, 2], tone: "good" },
        {
          code: "a supervisor would have cost",
          state: ["3 coordination turns", "-", "4"],
          changed: [2],
          tone: "warn"
        }
      ],
      t: "diagram",
      id: "dg-12_3-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "An agent that may hand off (executed)",
      code: `import operator
from typing import Annotated, Literal
from langchain.agents import create_agent
from langchain.tools import ToolRuntime, tool
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, MessagesState, StateGraph
from langgraph.types import Command
from fake import FakeChatModel, ask, call, show

class Swarm(MessagesState):
    hops: Annotated[int, operator.add]
    trace: Annotated[list[str], operator.add]

def agent(name, model, other, max_hops=None):
    def node(state) -> Command[Literal["billing", "tech", "__end__"]]:
        if max_hops is not None and state["hops"] >= max_hops:
            return Command(
                goto=END,
                update={
                    "messages": [AIMessage("Escalating to a human.", name=name)],
                    "trace": [f"{name}: {state['hops']} hops, escalating"],
                },
            )
        reply = model.invoke(state["messages"]).content
        if reply.startswith("HANDOFF"):
            return Command(
                goto=other,
                update={
                    "hops": 1,
                    "trace": [f"{name} -> {other} ({reply.split(': ')[1]})"],
                },
            )
        return Command(
            goto=END,
            update={
                "messages": [AIMessage(reply, name=name)],
                "trace": [f"{name} answered"],
            },
        )

    return node

def build(billing, tech, max_hops=None):
    g = StateGraph(Swarm)
    g.add_node("billing", agent("billing", FakeChatModel(billing), "tech", max_hops))
    g.add_node("tech", agent("tech", FakeChatModel(tech), "billing", max_hops))
    g.add_edge(START, "billing")
    return g.compile()

q = {"messages": [HumanMessage("The API charged me twice")], "hops": 0}
out = build(["HANDOFF: an API problem"], ["It is a known bug, fixed today."]).invoke(q)
print(out["trace"], "hops:", out["hops"])`,
      out: "['billing -> tech (an API problem)', 'tech answered'] hops: 1",
      caption: "The reason travelled with the destination — 8.8's case exactly."
    },
    {
      t: "trace",
      kind: "state",
      title: "A handoff, and a loop of handoffs",
      caption: "Choose the situation and watch `hops`.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 55, label: "START" },
          { id: "billing", x: 228, y: 55, label: "billing" },
          { id: "tech", x: 412, y: 55, label: "tech" },
          { id: "__end__", x: 595, y: 55, label: "END" }
        ],
        edges: [
          ["__start__", "billing", "", false],
          ["billing", "__end__", "", true],
          ["billing", "billing", "", true],
          ["billing", "tech", "", true],
          ["tech", "__end__", "", true],
          ["tech", "billing", "", true],
          ["tech", "tech", "", true]
        ],
        width: 640,
        height: 110
      },
      runs: [
        {
          label: "one handoff",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["messages", null, "human: The API charged me twice", true], ["hops", null, "0", true]],
              next: ["billing"],
              note: ""
            },
            {
              label: "billing",
              active: ["billing"],
              done: [],
              ups: [["billing", "{hops: 1, trace: [billing -> tech (an API problem)]}"]],
              rows: [
                ["messages", "human: The API charged me twice", "human: The API charged me twice", false],
                ["hops", "0", "1", true]
              ],
              next: ["tech"],
              note: "`Command` carries the next agent, the reason and the counter."
            },
            {
              label: "tech",
              active: ["tech"],
              done: ["billing"],
              ups: [["tech", "{messages: [ai: It is a known bug, fixed today.], trace: [tech answered]}"]],
              rows: [
                [
                  "messages",
                  "human: The API charged me twice",
                  `human: The API charged me twice
ai: It is a known bug, fixed today.`,
                  true
                ],
                ["hops", "1", "1", false]
              ],
              next: ["__end__"],
              note: "`tech` answers."
            }
          ]
        },
        {
          label: "nobody feels responsible",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["messages", null, "human: The API charged me twice", true], ["hops", null, "0", true]],
              next: ["billing"],
              note: ""
            },
            {
              label: "billing",
              active: ["billing"],
              done: [],
              ups: [["billing", "{hops: 1, trace: [billing -> tech (an API problem)]}"]],
              rows: [
                ["messages", "human: The API charged me twice", "human: The API charged me twice", false],
                ["hops", "0", "1", true]
              ],
              next: ["tech"],
              note: ""
            },
            {
              label: "tech",
              active: ["tech"],
              done: ["billing"],
              ups: [["tech", "{hops: 1, trace: [tech -> billing (a question about money)]}"]],
              rows: [
                ["messages", "human: The API charged me twice", "human: The API charged me twice", false],
                ["hops", "1", "2", true]
              ],
              next: ["billing"],
              note: "Neither agent is wrong about its own area."
            },
            {
              label: "billing",
              active: ["billing"],
              done: ["billing", "tech"],
              ups: [["billing", "{messages: [ai: Escalating to a human.], trace: [billing: 2 hops, escalating]}"]],
              rows: [
                [
                  "messages",
                  "human: The API charged me twice",
                  `human: The API charged me twice
ai: Escalating to a human.`,
                  true
                ],
                ["hops", "2", "2", false]
              ],
              next: ["__end__"],
              note: "The counter is in the shared state, so `billing` sees both hops and escalates."
            }
          ]
        }
      ]
    },
    {
      t: "p",
      text: "There is no supervisor, so there is no coordination turn: one model call per step rather than two (12.1). That is the swarm's real advantage."
    },
    { t: "h2", n: "02", id: "loop", text: "The loop two agents can get into", sub: "Measured" },
    {
      kind: "flow",
      title: "Two correct agents, and a loop that is a property of the pair",
      caption: "Each one correctly declines a request outside its area. **There is no bug in either agent's logic, no wrong prompt and no malfunction — and reviewing either one in isolation would find nothing.** Which is 12.1's point made concrete: the complexity moved into the handoffs, and this failure lives entirely in the gap between two correct components, where no code review is looking.",
      cols: 3,
      nodes: [
        { id: "b", label: "billing: not my area -> tech", sub: "correct", tone: "good" },
        { id: "t", label: "tech: not my area -> billing", sub: "also correct", tone: "good" },
        {
          id: "l",
          label: "GraphRecursionError at limit 8",
          sub: "no stop condition reached",
          tone: "crit"
        },
        { id: "r", label: "Reviewing either agent finds nothing", sub: "both are right", tone: "crit" },
        {
          id: "p",
          label: "The loop belongs to the pair",
          sub: "the gap between two files",
          tone: "violet"
        }
      ],
      edges: [["b", "t"], ["t", "b"], ["t", "l"], ["l", "r"], ["r", "p"]],
      t: "diagram",
      id: "dg-12_3-02-2"
    },
    {
      t: "code",
      lang: "python",
      title: "Each thinks the other should handle it (executed)",
      code: `ping, pong = ["HANDOFF: an API problem"], ["HANDOFF: a question about money"]
try:
    build(ping, pong).invoke(q, {"recursion_limit": 8})
except Exception as e:
    print(type(e).__name__, "-", str(e).split(".")[0])`,
      out: "GraphRecursionError - Recursion limit of 8 reached without hitting a stop condition",
      caption: "The swarm's characteristic failure."
    },
    {
      t: "callout",
      kind: "insight",
      title: "Neither agent is broken",
      body: [
        {
          t: "p",
          text: "Each one is correctly declining a request outside its area. There is no bug in either agent's logic, no wrong prompt and no malfunction — and reviewing either one in isolation would find nothing."
        },
        {
          t: "p",
          text: "The loop is a property of **the pair**. Which is 12.1's point made concrete: the complexity moved into the handoffs, and this failure lives entirely in the gap between two correct components."
        }
      ]
    },
    { t: "h2", n: "03", id: "guard", text: "The guard, and where it has to live", sub: "Shared state" },
    {
      kind: "flow",
      title: "The counter cannot be per-agent, so it lives in the state",
      caption: "**No single agent knows how many hops have happened — one counting its own handoffs cannot see the other's — so the counter has to be in the shared state, which every agent increments and every agent reads.** And the escalation is the swarm's give-up node (11.3): without it, exhausting the budget is an exception rather than an answer. Escalating to a human is also the **right** outcome here: two agents that cannot place a request is exactly what a person should see.",
      cols: 3,
      nodes: [
        {
          id: "a",
          label: "An agent counts its own handoffs",
          sub: "and cannot see the other's",
          tone: "crit"
        },
        { id: "s", label: "So: hops in the shared state", sub: "all increment, all read", tone: "good" },
        {
          id: "e",
          label: "Budget spent -> escalate",
          sub: "the swarm's give-up node (11.3)",
          tone: "good"
        },
        {
          id: "x",
          label: "Without it: an exception, not an answer",
          sub: "GraphRecursionError",
          tone: "crit"
        },
        {
          id: "h",
          label: "And a human is the right recipient",
          sub: "nobody could place the request",
          tone: "violet"
        }
      ],
      edges: [["a", "s"], ["s", "e"], ["e", "x"], ["e", "h"]],
      t: "diagram",
      id: "dg-12_3-03-3"
    },
    {
      t: "code",
      lang: "python",
      title: "A hop budget in the shared state (executed)",
      code: "print(*build(ping, pong, max_hops=2).invoke(q)[\"trace\"], sep=\"\\n\")",
      out: `billing -> tech (an API problem)
tech -> billing (a question about money)
billing: 2 hops, escalating`,
      caption: "The budget is in the state, not in an agent."
    },
    {
      t: "callout",
      kind: "trap",
      title: "It cannot be per-agent",
      body: [
        {
          t: "p",
          text: "No single agent knows how many hops have happened — an agent counting its own handoffs cannot see the other's. So the counter has to be in the **shared state**, which every agent increments and every agent reads."
        },
        {
          t: "p",
          text: "And the escalation path is the swarm's give-up node (11.3): without it, exhausting the budget is an exception rather than an answer. Here it escalates to a human, which is both a usable outcome and the right one — two agents that cannot place a request is exactly the case a person should see."
        }
      ]
    },
    { t: "h2", n: "04", id: "compare", text: "Swarm against supervisor", sub: "Five dimensions" },
    {
      kind: "cycle",
      title: "A swarm has no supervisor",
      centre: "no coordinator",
      caption: "Each agent decides whether to answer or hand off, and the handoff is a `Command` (8.8) carrying the reason with the destination. That removes the coordination turn — **one** model call per step — and removes the place policy would have lived.",
      nodes: [
        { label: "triage", sub: "answers or hands off", tone: "accent", edge: "Command(goto)" },
        { label: "billing", sub: "same choice again", tone: "good", edge: "hands back" },
        { label: "technical", sub: "and the loop is possible", tone: "warn", edge: "hands on" }
      ],
      t: "diagram",
      id: "dg-12_3-04-0"
    },
    {
      t: "table",
      head: ["", "supervisor", "swarm"],
      rows: [
        ["who decides", "one central agent", "each agent, for itself"],
        ["model calls per turn", "2 (supervisor + worker)", "**1** (the agent)"],
        ["policy point", "the supervisor", "**nowhere central**"],
        ["topology visible", "yes, in the edges", "no — inside node bodies"],
        ["characteristic bug", "never finishing", "mutual handoff loop"]
      ]
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "The policy row decides it for most production systems",
      body: [
        {
          t: "p",
          text: "The model-call column is the swarm's genuine advantage — no coordination turn. The topology column is 8.8's warning: `Command` destinations do not appear in the drawing unless each node is annotated with its possible targets."
        },
        {
          t: "p",
          text: "But *policy point: nowhere central* is the one that usually settles it. A permission check, a budget check or an approval gate needs somewhere to live, and a swarm has no such place — so **each agent** has to implement it, consistently, forever. That is a duplication problem that grows with the agent count."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "The prebuilt swarm (executed)",
      code: `from langgraph_swarm import create_handoff_tool, create_swarm

flights = create_agent(
    FakeChatModel([ask(call("transfer_to_hotels"))]),
    [create_handoff_tool(agent_name="hotels", description="For hotel bookings.")],
    name="flights",
)
hotels = create_agent(
    FakeChatModel(["Hotel booked.", "Breakfast is included."]),
    [create_handoff_tool(agent_name="flights", description="For flights.")],
    name="hotels",
)
app = create_swarm([flights, hotels], default_active_agent="flights").compile(
    checkpointer=InMemorySaver()
)
t = {"configurable": {"thread_id": "1"}}
for text in ("I need a hotel", "With breakfast?"):
    out = app.invoke({"messages": [HumanMessage(text)]}, t)
    print(
        f"{text!r:18} -> {out['messages'][-1].name}: {out['messages'][-1].content}  (active: {out['active_agent']})"
    )`,
      out: `'I need a hotel'   -> hotels: Hotel booked.  (active: hotels)
'With breakfast?'  -> hotels: Breakfast is included.  (active: hotels)`,
      caption: "The second message went straight to `hotels`: the swarm stores the active agent in the state, so it needs a checkpointer."
    },
    {
      t: "code",
      lang: "python",
      title: "The handoff tool, written by hand (executed)",
      code: `@tool
def to_hotels(reason: str, runtime: ToolRuntime) -> Command:
    """Hand the conversation to the hotels agent."""
    request = runtime.state["messages"][-1]  # the AI message with this tool call
    return Command(
        goto="hotels",
        graph=Command.PARENT,  # a node of the graph around this agent
        update={
            "messages": [
                request,
                ToolMessage(
                    f"Transferred: {reason}", tool_call_id=runtime.tool_call_id
                ),
            ]
        },
    )

print("the model sees only:", list(to_hotels.args))

flights = create_agent(
    FakeChatModel([ask(call("to_hotels", reason="wants a room"))]),
    [to_hotels],
    name="flights",
)
hotels = create_agent(FakeChatModel(["Hotel booked."]), [], name="hotels")
g = StateGraph(MessagesState)
g.add_node("flights", flights, destinations=("hotels",))
g.add_node("hotels", hotels)
g.add_edge(START, "flights")
show(g.compile().invoke({"messages": [HumanMessage("I need a hotel")]})["messages"])`,
      out: `the model sees only: ['reason']
human   I need a hotel
ai      -> to_hotels(reason='wants a room')
tool    Transferred: wants a room
ai      Hotel booked.`,
      caption: "Three things must be right. `runtime` is filled in by the library and hidden from the model. The **request and its answer** both go to the parent, or the history has a tool call without a result. And `graph=Command.PARENT`, because each agent is a graph of its own."
    },
    {
      t: "p",
      text: "**`graph=Command.PARENT` is the one people omit, and the error is confusing:** each agent is a subgraph, so a handoff is a hop in the parent graph, and without the flag the `goto` looks for a node *inside* the agent that is handing off. The swarm's other property is worth stating plainly — **it keeps the active agent in state**, so the next user turn resumes with whoever was last speaking rather than with a router deciding again."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Build a swarm and find its loop",
      difficulty: "advanced",
      minutes: 32,
      body: [
        {
          t: "p",
          text: "A hop counter ends a loop of handoffs, but only after wasted calls. Build a swarm of three agents that remembers who has declined a request, never asks an agent twice, and escalates with all the reasons."
        }
      ],
      requirements: [
        "Every handoff stores a reason in the shared state",
        "No agent is visited twice",
        "A request that nobody takes reaches a person",
        "The escalation names the agents that declined"
      ],
      hint: "A dictionary with the reducer `operator.or_` merges the entries of all agents.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a swarm that refuses to send a request back to an agent that has already declined it
class Safe(MessagesState):
    declined: Annotated[dict, operator.or_]  # agent -> reason

AREAS = {"billing": {"invoice"}, "tech": {"api", "invoice-api"}, "sales": {"price"}}

def agent(name):
    def node(state) -> Command[Literal["billing", "tech", "sales", "human"]]:
        topic = state["messages"][0].content
        if topic in AREAS[name]:
            return Command(
                goto="__end__",
                update={"messages": [AIMessage(f"{name} answers {topic}", name=name)]},
            )
        declined = {**state.get("declined", {}), name: f"{topic} is not my area"}
        left = [a for a in AREAS if a not in declined]
        return Command(
            goto=left[0] if left else "human",
            update={"declined": {name: declined[name]}},
        )

    return node

g = StateGraph(Safe)
for a in AREAS:
    g.add_node(a, agent(a))
g.add_node(
    "human",
    lambda s: {
        "messages": [
            AIMessage(
                f"Escalated. Declined by: {', '.join(s['declined'])}", name="human"
            )
        ]
    },
)
g.add_edge(START, "billing")
app = g.compile()
for topic in ("invoice", "invoice-api", "price", "weather"):
    print(
        f"{topic:12}",
        app.invoke({"messages": [HumanMessage(topic)]}, {"recursion_limit": 8})[
            "messages"
        ][-1].content,
    )`,
        out: `invoice      billing answers invoice
invoice-api  tech answers invoice-api
price        sales answers price
weather      Escalated. Declined by: billing, tech, sales`,
        notes: [
          {
            t: "p",
            text: "The loop belongs to the pair, so the guard belongs to the state that both share."
          },
          {
            t: "p",
            text: "Remembering **who declined** is stronger than counting hops: no agent is asked twice, and the run ends after at most one visit each."
          },
          { t: "p", text: "The list of reasons goes to the person who gets the escalation." },
          {
            t: "p",
            text: "A swarm saves the coordination call. It has no central place for a permission check, which often decides against it."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the handoff loop nobody could assign",
      body: [
        {
          t: "p",
          text: "A support swarm has billing, technical and account agents. A class of request — a charge for an API overage — bounces between billing and technical until the recursion limit. Each team reviews its own agent's prompt and concludes it is behaving correctly, which it is."
        },
        {
          t: "p",
          text: "The request genuinely sits between two agents' areas, and each is right that it is not squarely theirs. There is no agent to fix, and no prompt change to either one resolves it without making that agent wrong about something else."
        },
        {
          t: "p",
          text: "Three things help, in order. A hop budget in shared state with an escalation path, so the failure becomes a human handoff rather than an exception — and ambiguous requests reaching a person is the correct outcome. Recording the handoff chain with reasons, so the pattern is visible as a class rather than individual incidents. And then the actual fix, which is a product decision rather than a prompt one: someone has to own overage charges. The system cannot resolve an ambiguity the organisation has not."
        }
      ]
    }
  ],
  takeaways: [
    "**A swarm has no supervisor**, so no coordination turn — one model call per step.",
    "**The handoff is a `Command` carrying the reason with the destination** (8.8).",
    "**Two agents handing to each other ran until `GraphRecursionError`.**",
    "**And neither agent is broken** — each correctly declines a request outside its area.",
    "**The loop is a property of the pair**, living entirely in the gap between correct components.",
    "**So reviewing either agent in isolation finds nothing.**",
    "**The hop budget must live in shared state**, since an agent cannot see the other's handoffs.",
    "**The escalation path is the swarm's give-up node** (11.3).",
    "**And escalating an ambiguous request to a human is the correct outcome**, not a fallback.",
    "**The swarm's advantage: no coordination turn.**",
    "**Its costs: an invisible topology (8.8) and no central place for policy.**",
    "**Which usually settles it** — permission, budget and approval checks need somewhere to live.",
    "**Otherwise every agent implements them, consistently, forever.**",
    "**Record the handoff chain with reasons**, so a pattern is visible as a class.",
    "**And a system cannot resolve an ambiguity the organisation has not.**"
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Two agents hand off to each other until the recursion limit. Which agent should you fix?",
        options: [
          "Whichever initiated the first handoff",
          "Neither: the loop belongs to the pair",
          "Both, with more decisive prompts",
          "The one with the broader domain"
        ],
        answer: 1,
        why: "Each agent's behaviour is individually correct, so reviewing either in isolation finds nothing wrong and no prompt change fixes it without making that agent wrong about something else. The failure lives in the gap between two correct components, which is the concrete form of the complexity moving into the handoffs when you split an agent."
      },
      {
        stem: "Where must a swarm's hop budget live?",
        options: [
          "In each agent, counting its own handoffs",
          "In shared state, visible to every agent",
          "In the graph's recursion limit",
          "In the checkpointer's metadata"
        ],
        answer: 1,
        why: "An agent that counts only its own handoffs is blind to its peer's, so two agents each permitting three handoffs allow six. The counter has to be a shared state key that every agent increments and reads. And it needs an escalation path alongside it, or exhausting the budget is an exception rather than an answer."
      },
      {
        stem: "What is the swarm's main disadvantage against a supervisor?",
        options: [
          "It uses more model calls per step",
          "No central place for policy checks",
          "It cannot share state between agents",
          "It cannot escalate to a human"
        ],
        answer: 1,
        why: "A swarm actually uses fewer model calls, since there is no coordination turn. What it gives up is the decision point between steps, which is where a permission check, a spend check or an approval gate naturally lives. Without it each agent must implement them consistently — a duplication burden that grows with the agent count."
      },
      {
        stem: "A request bounces between two agents because it genuinely sits between their areas. What is the real fix?",
        options: [
          "Merge the two agents into a single one",
          "A hop budget, escalation, and an owner",
          "Give both agents every one of the tools",
          "Raise the recursion limit so it resolves"
        ],
        answer: 1,
        why: "The budget and escalation make the failure a usable outcome rather than an exception, and routing an ambiguous request to a person is correct rather than a fallback. But the underlying ambiguity is organisational: if nobody owns overage charges, no prompt makes an agent confidently own them. The system cannot resolve an ambiguity the organisation has not."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Swarm and handoffs",
    questions: [
      {
        level: "core",
        q: "What is a swarm architecture and what does it trade?",
        strong: "A strong answer names the missing coordination turn and the missing policy point.",
        answer: [
          {
            t: "p",
            text: "Peer-to-peer handoff with no supervisor. Each agent decides for itself whether to answer or to transfer, and the transfer is a Command carrying the destination and the reason together."
          },
          {
            t: "p",
            text: "What it buys is the coordination turn. A supervisor costs a model call per step that does no work — I measured five calls against three for the same task — and a swarm has one call per step instead of two."
          },
          {
            t: "p",
            text: "What it gives up is more important in most production systems: there is nowhere central to put policy. A permission check, a budget check, an approval gate before an acting agent — all of those need somewhere to live, and in a swarm every agent has to implement them, consistently, forever. That burden grows with the agent count."
          },
          {
            t: "p",
            text: "It also gives up the visible topology. Command destinations live inside node bodies, so the drawn graph shows disconnected nodes unless each one is annotated with its possible targets — and the drawing is the fastest way into an unfamiliar system."
          }
        ]
      },
      {
        level: "advanced",
        q: "What is the characteristic failure of a swarm, and how do you fix it?",
        strong: "A strong answer notes neither agent is wrong.",
        answer: [
          {
            t: "p",
            text: "Two agents handing off to each other until the recursion limit, and the striking thing is that neither agent is broken."
          },
          {
            t: "p",
            text: "Each one is correctly declining a request outside its area. I built it and watched it run to GraphRecursionError, and if you review either agent in isolation you find nothing wrong — no bad prompt, no logic error. The loop is a property of the pair."
          },
          {
            t: "p",
            text: "Which is the concrete version of the complexity moving into the handoffs when you split an agent. The failure lives entirely in the gap between two correct components, where no single agent owns it."
          },
          {
            t: "p",
            text: "The guard is a hop budget in the shared state, and it has to be shared — an agent counting its own handoffs cannot see its peer's, so two agents each allowing three would permit six. Plus an escalation path, because exhausting the budget should be an answer rather than an exception. Escalating an ambiguous request to a human is the right outcome, not a fallback."
          },
          {
            t: "p",
            text: "And then the actual fix is usually organisational. I have seen a class of request bounce between billing and technical because it genuinely sat between them — and no prompt change resolves that without making one agent wrong. Someone has to own that request type. The system cannot resolve an ambiguity the organisation has not."
          }
        ]
      },
      {
        level: "core",
        q: "Would you choose a swarm for a production system?",
        strong: "A strong answer weighs the missing policy point heavily.",
        answer: [
          {
            t: "p",
            text: "Rarely, and the deciding factor is usually that there is nowhere central to put policy."
          },
          {
            t: "p",
            text: "The attraction is real: one model call per step instead of two, since there is no coordination turn. On a long conversation that is a meaningful saving."
          },
          {
            t: "p",
            text: "But a production system almost always accumulates checks that belong between steps. May this agent run for this user. Has this request spent enough. Pause before the agent that acts. In a swarm each agent has to implement those, consistently, and every new agent is another place to get them wrong."
          },
          {
            t: "p",
            text: "There is also the characteristic failure, which I would want a guard for anyway — a hop budget in shared state plus escalation. Once I have added that, I have a piece of shared coordination logic and most of a supervisor's value without its structure."
          },
          {
            t: "p",
            text: "Where I would use a swarm is a small fixed set of peer agents with no policy between them and genuinely symmetric handoffs — a triage front end over three specialists, say. And I would annotate every Command-returning node with its possible destinations, or the drawn graph shows nothing."
          }
        ]
      }
    ]
  }
});
