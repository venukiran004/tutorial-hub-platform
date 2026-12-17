EC.receiveLesson({
  id: "12.2",
  lede: "A supervisor is **a router with memory**: 11.2's router classifies once and branches once, while a supervisor decides who acts next on **every turn**, seeing everything that has happened so far. Which means 11.2's classification failure is now on every turn rather than once, so the chance of hitting it **compounds with the turn count** — and a supervisor naming a worker that does not exist raised with no default branch. The second failure is never saying `FINISH`, bounded only by a turn budget. And the supervisor's real value is not specialisation — a prompt does that — it is being **a place to put policy**.",
  objectives: [
    "Build a supervisor loop and count its turns",
    "Say what the workers share and why `name` matters",
    "Show the supervisor's two failure modes",
    "Explain why it needs 11.2's guards more than a router does",
    "Identify what actually makes a supervisor worth its cost"
  ],
  prerequisites: ["12.1", "11.2"],
  blocks: [
    { t: "h2", n: "01", id: "router", text: "A router with memory", sub: "Deciding on every turn" },
    {
      kind: "matrix",
      title: "A supervisor is a router with memory",
      caption: "11.2's router classifies once and branches once; a supervisor decides **who acts next on every turn**, seeing everything so far. Which means 11.2's classification failure now compounds with the turn count rather than happening once.",
      cols: ["a router (11.2)", "a supervisor"],
      rows: ["how often it decides", "what it sees", "an unmapped output", "the default branch"],
      cells: [
        [{ text: "once", tone: "good" }, { text: "every turn", tone: "warn" }],
        [{ text: "the question", tone: "good" }, { text: "the whole history", tone: "warn" }],
        [{ text: "one wrong answer", tone: "warn" }, { text: "compounds with turns", tone: "crit" }],
        [{ text: "required", tone: "good" }, { text: "required, and more so", tone: "crit" }]
      ],
      t: "diagram",
      id: "dg-12_2-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "The loop (executed)",
      code: `import operator
from typing import Annotated, Literal
from langchain.agents import create_agent
from langchain_core.messages import AIMessage, HumanMessage
from langchain_core.tools import tool
from langgraph.graph import END, START, MessagesState, StateGraph
from fake import FakeChatModel, ask, call, show

WORKERS = ["docs", "account"]

class Team(MessagesState):
    next: str
    turns: Annotated[int, operator.add]
    trace: Annotated[list[str], operator.add]

def build(
    boss, router, answers={"docs": "Refunds: 30 days.", "account": "2 open orders."}
):
    def supervisor(s):
        choice = boss.invoke(s["messages"]).content
        return {"next": choice, "turns": 1, "trace": [f"supervisor -> {choice}"]}

    g = StateGraph(Team)
    g.add_node("supervisor", supervisor)
    for w in WORKERS:
        g.add_node(
            w,
            lambda s, w=w: {"messages": [AIMessage(answers[w], name=w)], "trace": [w]},
        )
        g.add_edge(w, "supervisor")
    g.add_node(
        "give_up",
        lambda s: {
            "messages": [
                AIMessage(
                    f"Stopped after {s['turns']} turns; a colleague takes over.",
                    name="system",
                )
            ],
            "trace": ["give_up"],
        },
    )
    g.add_edge(START, "supervisor")
    g.add_conditional_edges("supervisor", router, [*WORKERS, "give_up", END])
    return g.compile()

def trusting(s):
    return END if s["next"] == "FINISH" else s["next"]

q = {"messages": [HumanMessage("Refund rule, and my open orders?")]}
boss = FakeChatModel(["docs", "account", "FINISH"])
out = build(boss, trusting).invoke(q)
print(*out["trace"], sep="\\n")`,
      out: `supervisor -> docs
docs
supervisor -> account
account
supervisor -> FINISH`,
      caption: "A router inside a loop."
    },
    {
      t: "trace",
      kind: "state",
      title: "A supervisor with good and bad days",
      caption: "Choose what the supervisor's model answers.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 103, label: "START" },
          { id: "supervisor", x: 228, y: 103, label: "supervisor" },
          { id: "docs", x: 412, y: 52, label: "docs" },
          { id: "account", x: 412, y: 103, label: "account" },
          { id: "give_up", x: 412, y: 154, label: "give_up" },
          { id: "__end__", x: 595, y: 103, label: "END" }
        ],
        edges: [
          ["__start__", "supervisor", "", false],
          ["account", "supervisor", "", false],
          ["docs", "supervisor", "", false],
          ["supervisor", "__end__", "", true],
          ["supervisor", "account", "", true],
          ["supervisor", "docs", "", true],
          ["supervisor", "give_up", "", true],
          ["give_up", "__end__", "", false]
        ],
        width: 640,
        height: 206
      },
      runs: [
        {
          label: "works",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["messages", null, "human: Refund rule, and my open orders?", true], ["turns", null, "0", true]],
              next: ["supervisor"],
              note: ""
            },
            {
              label: "supervisor",
              active: ["supervisor"],
              done: [],
              ups: [["supervisor", "{next: docs, turns: 1, trace: [supervisor -> docs]}"]],
              rows: [
                [
                  "messages",
                  "human: Refund rule, and my open orders?",
                  "human: Refund rule, and my open orders?",
                  false
                ],
                ["turns", "0", "1", true],
                ["next", null, "docs", true]
              ],
              next: ["docs"],
              note: "A name, nothing else."
            },
            {
              label: "docs",
              active: ["docs"],
              done: ["supervisor"],
              ups: [["docs", "{messages: [ai: Refunds: 30 days.], trace: [docs]}"]],
              rows: [
                [
                  "messages",
                  "human: Refund rule, and my open orders?",
                  `human: Refund rule, and my open orders?
ai: Refunds: 30 days.`,
                  true
                ],
                ["next", "docs", "docs", false],
                ["turns", "1", "1", false]
              ],
              next: ["supervisor"],
              note: "The worker's message carries its name."
            },
            {
              label: "supervisor",
              active: ["supervisor"],
              done: ["supervisor", "docs"],
              ups: [["supervisor", "{next: account, turns: 1, trace: [supervisor -> account]}"]],
              rows: [
                [
                  "messages",
                  `human: Refund rule, and my open orders?
ai: Refunds: 30 days.`,
                  `human: Refund rule, and my open orders?
ai: Refunds: 30 days.`,
                  false
                ],
                ["next", "docs", "account", true],
                ["turns", "1", "2", true]
              ],
              next: ["account"],
              note: ""
            },
            {
              label: "account",
              active: ["account"],
              done: ["supervisor", "docs"],
              ups: [["account", "{messages: [ai: 2 open orders.], trace: [account]}"]],
              rows: [
                [
                  "messages",
                  `human: Refund rule, and my open orders?
ai: Refunds: 30 days.`,
                  `human: Refund rule, and my open orders?
ai: Refunds: 30 days.
ai: 2 open orders.`,
                  true
                ],
                ["next", "account", "account", false],
                ["turns", "2", "2", false]
              ],
              next: ["supervisor"],
              note: ""
            },
            {
              label: "supervisor",
              active: ["supervisor"],
              done: ["supervisor", "docs", "account"],
              ups: [["supervisor", "{next: FINISH, turns: 1, trace: [supervisor -> FINISH]}"]],
              rows: [
                [
                  "messages",
                  `human: Refund rule, and my open orders?
ai: Refunds: 30 days.
ai: 2 open orders.`,
                  `human: Refund rule, and my open orders?
ai: Refunds: 30 days.
ai: 2 open orders.`,
                  false
                ],
                ["next", "account", "FINISH", true],
                ["turns", "2", "3", true]
              ],
              next: ["__end__"],
              note: "`FINISH` is mapped to the end."
            }
          ]
        },
        {
          label: "invents a worker",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["messages", null, "human: Refund rule, and my open orders?", true], ["turns", null, "0", true]],
              next: ["supervisor"],
              note: ""
            },
            {
              label: "supervisor",
              active: ["supervisor"],
              done: [],
              ups: [["supervisor", "{next: legal_team, turns: 1, trace: [supervisor -> legal_team]}"]],
              rows: [
                [
                  "messages",
                  "human: Refund rule, and my open orders?",
                  "human: Refund rule, and my open orders?",
                  false
                ],
                ["turns", "0", "1", true],
                ["next", null, "legal_team", true]
              ],
              next: ["give_up"],
              note: "Not in the list of workers, so the router chooses `give_up`."
            },
            {
              label: "give_up",
              active: ["give_up"],
              done: ["supervisor"],
              ups: [["give_up", "{messages: [ai: Stopped after 1 turns; a colleague takes over.], trace: [give_up]}"]],
              rows: [
                [
                  "messages",
                  "human: Refund rule, and my open orders?",
                  `human: Refund rule, and my open orders?
ai: Stopped after 1 turns; a colleague takes over.`,
                  true
                ],
                ["next", "legal_team", "legal_team", false],
                ["turns", "1", "1", false]
              ],
              next: ["__end__"],
              note: ""
            }
          ]
        },
        {
          label: "never finishes",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["messages", null, "human: Refund rule, and my open orders?", true], ["turns", null, "0", true]],
              next: ["supervisor"],
              note: ""
            },
            {
              label: "supervisor",
              active: ["supervisor"],
              done: [],
              ups: [["supervisor", "{next: docs, turns: 1, trace: [supervisor -> docs]}"]],
              rows: [
                [
                  "messages",
                  "human: Refund rule, and my open orders?",
                  "human: Refund rule, and my open orders?",
                  false
                ],
                ["turns", "0", "1", true],
                ["next", null, "docs", true]
              ],
              next: ["docs"],
              note: ""
            },
            {
              label: "docs",
              active: ["docs"],
              done: ["supervisor"],
              ups: [["docs", "{messages: [ai: Refunds: 30 days.], trace: [docs]}"]],
              rows: [
                [
                  "messages",
                  "human: Refund rule, and my open orders?",
                  `human: Refund rule, and my open orders?
ai: Refunds: 30 days.`,
                  true
                ],
                ["next", "docs", "docs", false],
                ["turns", "1", "1", false]
              ],
              next: ["supervisor"],
              note: ""
            },
            {
              label: "supervisor",
              active: ["supervisor"],
              done: ["supervisor", "docs"],
              ups: [["supervisor", "{next: docs, turns: 1, trace: [supervisor -> docs]}"]],
              rows: [
                [
                  "messages",
                  `human: Refund rule, and my open orders?
ai: Refunds: 30 days.`,
                  `human: Refund rule, and my open orders?
ai: Refunds: 30 days.`,
                  false
                ],
                ["next", "docs", "docs", false],
                ["turns", "1", "2", true]
              ],
              next: ["docs"],
              note: ""
            },
            {
              label: "docs",
              active: ["docs"],
              done: ["supervisor", "docs"],
              ups: [["docs", "{messages: [ai: Refunds: 30 days.], trace: [docs]}"]],
              rows: [
                [
                  "messages",
                  `human: Refund rule, and my open orders?
ai: Refunds: 30 days.`,
                  `human: Refund rule, and my open orders?
ai: Refunds: 30 days.
ai: Refunds: 30 days.`,
                  true
                ],
                ["next", "docs", "docs", false],
                ["turns", "2", "2", false]
              ],
              next: ["supervisor"],
              note: ""
            },
            {
              label: "supervisor",
              active: ["supervisor"],
              done: ["supervisor", "docs"],
              ups: [["supervisor", "{next: docs, turns: 1, trace: [supervisor -> docs]}"]],
              rows: [
                [
                  "messages",
                  `human: Refund rule, and my open orders?
ai: Refunds: 30 days.
ai: Refunds: 30 days.`,
                  `human: Refund rule, and my open orders?
ai: Refunds: 30 days.
ai: Refunds: 30 days.`,
                  false
                ],
                ["next", "docs", "docs", false],
                ["turns", "2", "3", true]
              ],
              next: ["docs"],
              note: ""
            },
            {
              label: "docs",
              active: ["docs"],
              done: ["supervisor", "docs"],
              ups: [["docs", "{messages: [ai: Refunds: 30 days.], trace: [docs]}"]],
              rows: [
                [
                  "messages",
                  `human: Refund rule, and my open orders?
ai: Refunds: 30 days.
ai: Refunds: 30 days.`,
                  `human: Refund rule, and my open orders?
ai: Refunds: 30 days.
ai: Refunds: 30 days.
ai: Refunds: 30 days.`,
                  true
                ],
                ["next", "docs", "docs", false],
                ["turns", "3", "3", false]
              ],
              next: ["supervisor"],
              note: ""
            },
            {
              label: "supervisor",
              active: ["supervisor"],
              done: ["supervisor", "docs"],
              ups: [["supervisor", "{next: docs, turns: 1, trace: [supervisor -> docs]}"]],
              rows: [
                [
                  "messages",
                  `human: Refund rule, and my open orders?
ai: Refunds: 30 days.
ai: Refunds: 30 days.
ai: Refunds: 30 days.`,
                  `human: Refund rule, and my open orders?
ai: Refunds: 30 days.
ai: Refunds: 30 days.
ai: Refunds: 30 days.`,
                  false
                ],
                ["next", "docs", "docs", false],
                ["turns", "3", "4", true]
              ],
              next: ["give_up"],
              note: "The fourth turn. The budget ends the loop, and the user gets a sentence instead of an exception."
            },
            {
              label: "give_up",
              active: ["give_up"],
              done: ["supervisor", "docs"],
              ups: [["give_up", "{messages: [ai: Stopped after 4 turns; a colleague takes over.], trace: [give_up]}"]],
              rows: [
                [
                  "messages",
                  `human: Refund rule, and my open orders?
ai: Refunds: 30 days.
ai: Refunds: 30 days.
ai: Refunds: 30 days.`,
                  `human: Refund rule, and my open orders?
ai: Refunds: 30 days.
ai: Refunds: 30 days.
ai: Refunds: 30 days.
ai: Stopped after 4 turns; a colleague take…`,
                  true
                ],
                ["next", "docs", "docs", false],
                ["turns", "4", "4", false]
              ],
              next: ["__end__"],
              note: ""
            }
          ]
        }
      ]
    },
    {
      t: "p",
      text: "11.2's router sees the request. A supervisor sees the request **and everything the workers have produced so far**, which is what lets it decide the second step based on the first step's result — and is why it costs a model call per turn (12.1)."
    },
    { t: "h2", n: "02", id: "shared", text: "What the workers shared", sub: "And why `name` matters" },
    {
      kind: "trace",
      title: "One list, so every worker's output is in every later worker's prompt",
      caption: "The shared list is the simplest channel and it has a price: **context for free, and tokens paid for repeatedly** — 12.7's trade. Which is also why `name` earns its place: **without it a later worker sees a sequence of `AIMessage`s with no attribution and cannot tell which agent said what, and 12.8's blame problem is unanswerable.** The field looks cosmetic and is the only thing making the list readable.",
      left: "the shared list",
      codeW: 150,
      vars: ["name", "content", "in the next prompt?"],
      steps: [
        { code: "worker 1 writes", state: ["docs", "'Refunds: 30 days.'", "yes"], tone: "good" },
        {
          code: "worker 2 writes",
          state: ["account", "'2 open orders.'", "yes"],
          changed: [0, 1],
          tone: "good"
        },
        {
          code: "without name",
          state: ["-", "same content", "unattributable"],
          changed: [0, 2],
          tone: "crit",
          note: "12.8's blame problem"
        }
      ],
      t: "diagram",
      id: "dg-12_2-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "One message list (executed)",
      code: `for m in out["messages"]:
    print(f"{m.name or '-':8} {m.type:6} {m.content}")
print("messages the supervisor read on each turn:", [len(s) for s in boss.seen])`,
      out: `-        human  Refund rule, and my open orders?
docs     ai     Refunds: 30 days.
account  ai     2 open orders.
messages the supervisor read on each turn: [1, 2, 3]`,
      caption: "Each worker wrote into the same list, so the supervisor and every later worker read it."
    },
    {
      t: "callout",
      kind: "insight",
      title: "The shared list is the simplest channel, and it has a cost",
      body: [
        {
          t: "p",
          text: "Every worker's output is in every later worker's prompt, whether or not it is relevant to them. That is context for free and tokens paid for repeatedly — 12.7's trade."
        },
        {
          t: "p",
          text: "Which is why the `name` field matters: without it, a later worker sees a sequence of `AIMessage`s with no attribution and cannot tell which agent said what. And 12.8's blame problem is unanswerable without it."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "failure1",
      text: "Failure 1: a worker that does not exist",
      sub: "11.2's failure, on every turn"
    },
    {
      kind: "trace",
      title: "A router draws once; a supervisor draws once per turn",
      caption: "Same failure as 11.2's — a routing key not in the path map — but the exposure is different: **a router classifies once per request, so an unmapped category is one draw; a supervisor classifies once per turn, so a five-turn task is five draws from the same distribution.** Which means **a supervisor needs the default branch more than a router does**, and for the same reason: the set of strings a model can emit is not enumerable.",
      left: "pattern",
      codeW: 190,
      vars: ["classifications", "draws at the unmapped key"],
      steps: [
        { code: "a router, one request", state: ["1", "1"], tone: "good" },
        { code: "a supervisor, 5-turn task", state: ["5", "5"], changed: [0, 1], tone: "crit" },
        {
          code: "with no default branch",
          state: ["-", "RAISED on any of them"],
          changed: [1],
          tone: "crit"
        },
        { code: "with one", state: ["-", "routes to fallback"], tone: "good" }
      ],
      t: "diagram",
      id: "dg-12_2-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "A supervisor naming a team that does not exist (executed)",
      code: `try:
    build(FakeChatModel(["legal_team"]), trusting).invoke(q)
except KeyError as e:
    print("trusting: KeyError", e)

def guarded(s):
    if s["next"] == "FINISH":
        return END
    return s["next"] if s["next"] in WORKERS and s["turns"] < 4 else "give_up"

print("guarded: ", build(FakeChatModel(["legal_team"]), guarded).invoke(q)["trace"])`,
      out: `trusting: KeyError 'legal_team'
guarded:  ['supervisor -> legal_team', 'give_up']`,
      caption: "The list of targets works as a path map, so an unknown name is an error on that one turn. Without the list the run would end silently (8.7), which is worse. The check in the router makes it a handled case."
    },
    {
      t: "callout",
      kind: "trap",
      title: "It compounds with the turn count",
      body: [
        {
          t: "p",
          text: "A router classifies once per request, so the chance of an unmapped category is one draw. A supervisor classifies once per turn, so a five-turn task is five draws from the same distribution."
        },
        {
          t: "p",
          text: "So a supervisor needs 11.2's default branch **more** than a router does, and for the same reason: the set of strings a model can emit is not enumerable, and asking it nicely is 4.7's request rather than a guarantee."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "failure2",
      text: "Failure 2: never finishing",
      sub: "And the turn budget"
    },
    {
      t: "code",
      lang: "python",
      title: "A supervisor that never says FINISH (executed)",
      code: "print(build(FakeChatModel([\"docs\"]), guarded).invoke(q)[\"trace\"])",
      out: "['supervisor -> docs', 'docs', 'supervisor -> docs', 'docs', 'supervisor -> docs', 'docs', 'supervisor -> docs', 'give_up']",
      caption: "The graph returned a usable answer."
    },
    {
      t: "code",
      lang: "text",
      title: "A supervisor that never says FINISH, with a 4-turn budget",
      code: "['sup', 'docs', 'sup', 'docs', 'sup', 'docs', 'sup', 'gave up after 4 turns']",
      caption: "The graph returned a usable answer."
    },
    {
      t: "p",
      text: "So a supervisor needs **all** of 11.8's guards — a turn budget, a give-up node, and a default branch — and it needs them more than a single agent does, because it has one more thing that can fail: the coordination decision itself."
    },
    {
      t: "h2",
      n: "05",
      id: "worth",
      text: "What makes a supervisor worth it",
      sub: "A place to put policy"
    },
    {
      kind: "flow",
      title: "A decision point between every pair of steps, and what belongs in it",
      caption: "Not specialisation — a prompt does that for one model call instead of two. **What a supervisor adds is a place to put policy**, and these four are what that place is for. **If there is no policy, the extra turn is a model call that decides who works next — and a router would have decided that once, for free.** 12.3's swarm makes it concrete by removing the turn, and with it the only place these could live.",
      cols: 3,
      nodes: [
        { id: "p", label: "Permission checks", sub: "may this worker run for this user?", tone: "good" },
        { id: "b", label: "Budget checks", sub: "have we spent enough?", tone: "good" },
        { id: "a", label: "Approval gates (9.8)", sub: "pause before the worker that acts", tone: "good" },
        { id: "o", label: "Observability", sub: "one place knows the whole plan", tone: "good" },
        {
          id: "n",
          label: "No policy? Then it is a call to pick a worker",
          sub: "a router did that once, free",
          tone: "crit"
        }
      ],
      edges: [["p", "n"], ["b", "n"], ["a", "n"], ["o", "n"]],
      t: "diagram",
      id: "dg-12_2-05-4"
    },
    {
      t: "p",
      text: "Not specialisation — 12.1 established that a prompt does that for one model call instead of two. What a supervisor adds is **a decision point between every pair of steps**, and that is where these belong:"
    },
    {
      t: "ul",
      items: [
        "**permission checks** — may this worker run for this user?",
        "**budget checks** — have we spent enough on this request?",
        "**approval gates** (9.8) — pause before the worker that acts",
        "**observability** — one place that knows the whole plan so far"
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "If there is no policy, it is a model call that decides who works next",
      body: [
        {
          t: "p",
          text: "And a router would have decided that once, for free. So the test for a supervisor is whether there is something you want to **check or record between steps** — because that is what the extra model call per turn is buying."
        },
        {
          t: "p",
          text: "12.3's swarm is the comparison that makes this concrete: it removes the coordination turn entirely, and with it the place where any of those four things could live."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "The prebuilt supervisor (executed)",
      code: `from langgraph_supervisor import create_supervisor

@tool
def search(query: str) -> str:
    """Search the web."""
    return "Refunds: 30 days."

research = create_agent(
    FakeChatModel([ask(call("search", query="refunds")), "The rule is 30 days."]),
    [search],
    name="research",
)
maths = create_agent(FakeChatModel(["30 - 12 = 18 days left."]), [], name="maths")
boss = FakeChatModel(
    [
        ask(call("transfer_to_research")),
        ask(call("transfer_to_maths")),
        "You have 18 days left.",
    ]
)
app = create_supervisor(
    [research, maths],
    model=boss,
    prompt="Delegate one task at a time.",
    output_mode="last_message",
).compile()

out = app.invoke({"messages": [HumanMessage("How many days are left for my refund?")]})
for m in out["messages"]:
    print(f"{m.name or '-':28} {m.content or [c['name'] for c in m.tool_calls]}")
print("tools of the supervisor:", boss.tools)
print("messages it read per turn:", [len(s) for s in boss.seen])`,
      out: `-                            How many days are left for my refund?
supervisor                   ['transfer_to_research']
transfer_to_research         Successfully transferred to research
research                     The rule is 30 days.
research                     Transferring back to supervisor
transfer_back_to_supervisor  Successfully transferred back to supervisor
supervisor                   ['transfer_to_maths']
transfer_to_maths            Successfully transferred to maths
maths                        30 - 12 = 18 days left.
maths                        Transferring back to supervisor
transfer_back_to_supervisor  Successfully transferred back to supervisor
supervisor                   You have 18 days left.
tools of the supervisor: ['transfer_to_maths', 'transfer_to_research']
messages it read per turn: [2, 7, 12]`,
      caption: "One handoff tool per agent, named after it: **the name is what the model reads when it chooses.** `output_mode=\"full_history\"` would add every inner message of the workers. Even with `last_message`, five messages per handoff pile up."
    },
    {
      t: "code",
      lang: "python",
      title: "The current recommendation: a worker is a tool (executed)",
      code: `def as_tool(agent, name, description):
    @tool(name, description=description)
    def run(task: str) -> str:
        return agent.invoke({"messages": [HumanMessage(task)]})["messages"][-1].content

    return run

research = create_agent(
    FakeChatModel([ask(call("search", query="refunds")), "The rule is 30 days."]),
    [search],
    name="research",
)
boss = FakeChatModel(
    [ask(call("research", task="Find the refund rule.")), "You have 30 days."]
)
app = create_agent(
    boss,
    [as_tool(research, "research", "Finds facts in the documentation.")],
    system_prompt="Delegate research.",
)
out = app.invoke({"messages": [HumanMessage("What is the refund rule?")]})
show(out["messages"])`,
      out: `human   What is the refund rule?
ai      -> research(task='Find the refund rule.')
tool    The rule is 30 days.
ai      You have 30 days.`,
      caption: "No extra package. The worker gets only its task, its result comes back as one tool message, and the supervisor writes the final answer. Start with this form."
    },
    {
      t: "p",
      text: "**`output_mode=\"full_history\"` is the setting that quietly exhausts a context window:** every worker's complete message list lands in the supervisor's context, so three workers and ten turns each is a conversation nobody budgeted for. `last_message` keeps the supervisor's context proportional to the number of delegations rather than to the total work done, and is the right default until an audit trail requires otherwise."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Build a supervisor and break it twice",
      difficulty: "core",
      minutes: 32,
      body: [
        {
          t: "p",
          text: "Build a supervisor that does something only a central place can do: it checks before every step whether this **user** may use this worker, and whether the budget allows it. Each end of a run must have a reason."
        }
      ],
      requirements: [
        "Permissions per role, checked in code",
        "A budget for all model calls together",
        "An unknown worker is handled",
        "The trace shows every decision with its reason"
      ],
      hint: "Let the supervisor node decide everything and write `next`. The router then only follows.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a supervisor that earns its place: it checks permissions and a budget between the
# steps
PERMISSIONS = {"customer": {"docs"}, "agent": {"docs", "account"}}

class Desk(Team):
    role: str
    spent: Annotated[int, operator.add]

def desk(script, budget=6):
    boss = FakeChatModel(script)

    def supervisor(s):
        want = boss.invoke(s["messages"]).content
        reason = (
            "finished"
            if want == "FINISH"
            else (
                "unknown worker"
                if want not in WORKERS
                else (
                    "not allowed"
                    if want not in PERMISSIONS[s["role"]]
                    else "budget" if s["spent"] >= budget else ""
                )
            )
        )
        return {
            "next": "end" if reason else want,
            "turns": 1,
            "spent": 1,
            "trace": [f"{want}: {reason or 'ok'}"],
        }

    g = StateGraph(Desk)
    g.add_node("supervisor", supervisor)
    for w in WORKERS:
        g.add_node(
            w,
            lambda s, w=w: {"messages": [AIMessage(f"{w} result", name=w)], "spent": 1},
        )
        g.add_edge(w, "supervisor")
    g.add_edge(START, "supervisor")
    g.add_conditional_edges(
        "supervisor",
        lambda s: END if s["next"] == "end" else s["next"],
        [*WORKERS, END],
    )
    return g.compile()

for role, script in (
    ("agent", ["docs", "account", "FINISH"]),
    ("customer", ["docs", "account", "FINISH"]),
    ("agent", ["docs"]),
    ("agent", ["legal"]),
):
    print(f"{role:9}", desk(script).invoke({**q, "role": role, "spent": 0})["trace"])`,
        out: `agent     ['docs: ok', 'account: ok', 'FINISH: finished']
customer  ['docs: ok', 'account: not allowed']
agent     ['docs: ok', 'docs: ok', 'docs: ok', 'docs: budget']
agent     ['legal: unknown worker']`,
        notes: [
          { t: "p", text: "Without a rule to check between the steps, a supervisor is an expensive router." },
          {
            t: "p",
            text: "The permission is checked in code. A supervisor's prompt that says *do not use account* is a request."
          },
          { t: "p", text: "Every end has a reason in the trace." }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the supervisor that invented a worker",
      body: [
        {
          t: "p",
          text: "A supervisor coordinates four workers. After a few weeks in production, a request fails with a routing error: the supervisor returned `escalation_team`, which does not exist. The prompt lists the four valid workers explicitly."
        },
        {
          t: "p",
          text: "The prompt listing them is a request, and the supervisor classifies on **every** turn — so a long conversation takes several draws from a distribution that mostly, but not always, produces one of four strings. A request that took eight turns had eight chances, and the failure rate per request is therefore higher than the per-turn rate."
        },
        {
          t: "p",
          text: "The fix is 11.2's: a membership check in the router with a fallback branch, and ideally a constrained output so the supervisor's worker field is a `Literal`. The additional point specific to supervisors is that the fallback should be **informative** — recording what the supervisor tried to route to, because `escalation_team` is a signal that a worker the model thinks should exist is missing, which is useful product information rather than only a bug."
        }
      ]
    }
  ],
  takeaways: [
    "**A supervisor is a router with memory** — it decides on every turn, seeing everything so far.",
    "**Which is what lets it decide step two from step one's result**, and why it costs a call per turn.",
    "**The workers share one message list**, so each sees the previous one's output.",
    "**Context for free, and tokens paid repeatedly** — 12.7's trade.",
    "**`name` on each message is what makes attribution possible.**",
    "**Without it, 12.8's blame problem is unanswerable.**",
    "**Naming a non-existent worker raises with no default branch.**",
    "**And the failure compounds with the turn count** — five turns is five draws.",
    "**So a supervisor needs 11.2's default branch more than a router does.**",
    "**It also needs a turn budget and a give-up node**, for never saying `FINISH`.",
    "**Because it has one more thing that can fail: the coordination decision itself.**",
    "**Its value is not specialisation** — a prompt does that for one model call.",
    "**It is a decision point between every pair of steps.**",
    "**Where permission checks, budget checks, approval gates and observability belong.**",
    "**Without any of those, it is a model call that decides who works next** — which a router did once, free."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "Why does a supervisor need a default routing branch more than a plain router does?",
        options: [
          "Supervisors use weaker models than routers",
          "It classifies every turn, so risk compounds",
          "Its path map is built dynamically",
          "Workers can rename themselves at runtime"
        ],
        answer: 1,
        why: "A router makes one classification per request, so there is one opportunity for the model to emit something unmapped. A supervisor makes one per turn, so an eight-turn request takes eight draws from the same distribution — and the per-request failure rate is correspondingly higher. The membership check and fallback branch are the same fix, needed more often."
      },
      {
        stem: "Why does the `name` field on worker messages matter?",
        options: [
          "The runtime routes each message on it",
          "Without it, nobody can tell who said what",
          "add_messages needs it to deduplicate messages",
          "It controls which worker is chosen next"
        ],
        answer: 1,
        why: "With a shared message list every worker writes AIMessages into the same history. Attribution is what lets a later worker weigh information by its source, and it is what makes 'which agent said that' answerable when the output turns out to be wrong. Nothing in the runtime adds it, so it has to be set deliberately."
      },
      {
        stem: "What actually justifies a supervisor's extra model call per turn?",
        options: [
          "Specialisation of the workers",
          "A decision point for checks and gates",
          "Letting workers run in parallel",
          "Smaller prompts for each worker"
        ],
        answer: 1,
        why: "Specialisation lives in prompts and costs nothing extra. Parallelism is an orchestrator's property, not a supervisor's — a supervisor is sequential by construction. What the coordination turn buys is a place to put policy: a check before each worker runs, a budget decision, a pause for approval, and one component that knows the whole plan so far. With no policy, it is a model call deciding who works next."
      },
      {
        stem: "A supervisor returns a worker name that does not exist, despite the prompt listing the valid ones. What is the deeper point?",
        options: [
          "The prompt should repeat the list more forcefully",
          "A listed option is a request; log what was tried",
          "The supervisor model is too small for the task",
          "Worker names should be numeric identifiers"
        ],
        answer: 1,
        why: "Constraining output through instructions is defeated by any model version that complies less closely, and the enumeration has to be enforced in code. Beyond that, a supervisor inventing 'escalation_team' is telling you a worker it expects to exist is missing — so recording the attempted name turns a routing bug into a signal about what the system lacks."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Supervisor",
    questions: [
      {
        level: "core",
        q: "What is a supervisor, and what does it cost?",
        strong: "A strong answer calls it a router with memory and prices it.",
        answer: [
          {
            t: "p",
            text: "A router with memory. A plain router classifies once and branches once; a supervisor decides who acts next on every turn, seeing the request and everything the workers have produced so far."
          },
          {
            t: "p",
            text: "That memory is what lets it choose the second step based on the first step's result, which a one-shot router cannot do. And it is why it costs a model call per turn — I measured a two-part task at five model calls with a supervisor against three for a single agent with both tools, because each supervisor turn does no work. It only decides."
          },
          {
            t: "p",
            text: "The workers share one message list, so each sees what the previous one produced. That is context for free and tokens paid repeatedly, and it makes the `name` field on each message important — without it a later worker sees undifferentiated assistant turns and cannot attribute anything."
          },
          {
            t: "p",
            text: "The guards it needs are 11.8's, and it needs them more than a single agent does because it has one extra thing that can fail: the coordination decision itself."
          }
        ]
      },
      {
        level: "advanced",
        q: "When is a supervisor worth its coordination cost?",
        strong: "A strong answer says it is a place for policy.",
        answer: [
          {
            t: "p",
            text: "When there is something you want to check or record between every pair of steps — because that decision point is what the extra model call per turn is actually buying."
          },
          {
            t: "p",
            text: "Concretely: a permission check before a worker runs, a budget check on how much this request has consumed, an approval gate before the worker that acts, and one component that knows the whole plan so far for observability. Those four have to live somewhere, and a supervisor is the natural place."
          },
          {
            t: "p",
            text: "What it is not buying is specialisation. A prompt is a specialist, so a router selecting one of three system prompts achieves that for one model call instead of two. If specialisation is the only justification, a router is strictly better."
          },
          {
            t: "p",
            text: "The comparison that makes this clearest is a swarm, where agents hand off to each other directly. That removes the coordination turn entirely — one model call per step instead of two — and with it the place where any of those four policies could live. Each agent then has to implement them, consistently, forever."
          },
          {
            t: "p",
            text: "So my test is: if I deleted the supervisor and let the workers hand off peer-to-peer, what would I lose? If the answer is nothing but tidiness, the supervisor is overhead."
          }
        ]
      },
      {
        level: "core",
        q: "What would you put in a supervisor's prompt?",
        strong: "A strong answer makes the decision narrow and constrained.",
        answer: [
          {
            t: "p",
            text: "As little as possible, and nothing that duplicates what a worker knows — because the supervisor's job is one decision and every extra instruction is paid on every turn."
          },
          {
            t: "p",
            text: "So: the list of workers with one line each about what they are for, the instruction to pick one or finish, and whatever is needed to make the finishing condition clear. Not the domain knowledge — that belongs in the workers, and putting it in both means two places to keep consistent."
          },
          {
            t: "p",
            text: "The finishing condition is the part worth spending words on, because never saying FINISH is one of the supervisor's two failure modes. 'Finish when the question has been answered' is weaker than 'finish when you have both the policy and the account status', and the second is checkable."
          },
          {
            t: "p",
            text: "I would constrain the output with a schema rather than asking for a single word, so the worker field is a Literal over the known names. The supervisor classifies on every turn, so the chance of an unmapped name compounds with the turn count — and I would keep a default branch regardless."
          },
          {
            t: "p",
            text: "And the worker descriptions have to be genuinely distinguishable, for the same reason tool descriptions do: the supervisor's only information is that text, so two similar descriptions produce wrong routing that looks like a reasoning failure."
          }
        ]
      }
    ]
  }
});
