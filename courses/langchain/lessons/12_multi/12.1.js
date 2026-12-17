EC.receiveLesson({
  id: "12.1",
  lede: "The same task, two ways: one agent with both tools took **3 model calls**; a supervisor plus two specialists took **5** — 3 supervisor turns and 2 worker turns. So the coordination cost is **2 extra model calls for identical work**, and every supervisor turn is a call that does no work, only deciding who works next. Three reasons justify paying that, and all three are **structural** — different permissions, a context budget that genuinely does not fit, separate ownership. The reasons that do not justify it include the most commonly given one: *“specialist agents are better at their domain”*, when a prompt is a specialist.",
  objectives: [
    "Measure the coordination overhead against a single agent",
    "Name the three structural reasons that justify multiple agents",
    "Reject the reasons that do not",
    "Explain why the complexity moves rather than reduces",
    "State the honest default"
  ],
  prerequisites: ["11.1", "11.8"],
  blocks: [
    { t: "h2", n: "01", id: "measured", text: "The same task, one agent and two", sub: "Measured" },
    {
      kind: "timeline",
      title: "The coordination cost, measured",
      caption: "The same task two ways: one agent with both tools took **3** model calls; a supervisor plus two specialists took **5** — 3 supervisor turns and 2 worker turns. So coordination costs **2 extra calls for identical output**, and that is the number the decision rests on.",
      span: 6,
      tick: 1,
      unit: "model calls for the same task",
      lanes: [
        { label: "one agent", bars: [[0, 3, "3 calls", "good"]] },
        { label: "supervisor turns", bars: [[0, 3, "3 — pure overhead", "crit"]] },
        { label: "worker turns", bars: [[3, 5, "2 — the work", "good"]] }
      ],
      t: "diagram",
      id: "dg-12_1-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "One agent with both tools (executed)",
      code: `import operator
from typing import Annotated
from langchain.agents import create_agent
from langchain_core.messages import AIMessage, HumanMessage
from langchain_core.tools import tool
from langgraph.graph import END, START, MessagesState, StateGraph
from fake import FakeChatModel, ask, call, show

@tool
def search_docs(query: str) -> str:
    """Search the documentation."""
    return "Refunds: 30 days."

@tool
def check_account(user: str) -> str:
    """Read the account of a user."""
    return "2 open orders."

question = {
    "messages": [
        HumanMessage("What is the refund rule, and what is open on my account?")
    ]
}
one = FakeChatModel(
    [
        ask(call("search_docs", query="refunds")),
        ask(call("check_account", user="ann")),
        "30 days; 2 orders are open.",
    ]
)
out = create_agent(one, [search_docs, check_account]).invoke(question)
show(out["messages"])
print("model calls:", len(one.seen))`,
      out: `human   What is the refund rule, and what is open on my account?
ai      -> search_docs(query='refunds')
tool    Refunds: 30 days.
ai      -> check_account(user='ann')
tool    2 open orders.
ai      30 days; 2 orders are open.
model calls: 3`,
      caption: "Two tool calls and a final answer. `create_agent` builds the two-node loop of 9.1."
    },
    {
      t: "code",
      lang: "python",
      title: "A supervisor plus two specialists (executed)",
      code: `class Team(MessagesState):
    next: str
    trace: Annotated[list[str], operator.add]

boss, docs, account = (
    FakeChatModel(["docs", "account", "FINISH"]),
    FakeChatModel(["Refunds: 30 days."]),
    FakeChatModel(["2 open orders."]),
)

def supervisor(state):
    choice = boss.invoke(state["messages"]).content
    return {"next": choice, "trace": [f"supervisor -> {choice}"]}

def worker(name, model):
    return lambda state: {
        "messages": [AIMessage(model.invoke(state["messages"]).content, name=name)],
        "trace": [name],
    }

g = StateGraph(Team)
g.add_node("supervisor", supervisor)
g.add_node("docs", worker("docs", docs))
g.add_node("account", worker("account", account))
g.add_edge(START, "supervisor")
g.add_edge("docs", "supervisor")
g.add_edge("account", "supervisor")
g.add_conditional_edges(
    "supervisor",
    lambda s: END if s["next"] == "FINISH" else s["next"],
    ["docs", "account", END],
)
team = g.compile()
print(team.invoke(question)["trace"])
print(
    "model calls: supervisor",
    len(boss.seen),
    "+ workers",
    len(docs.seen) + len(account.seen),
)`,
      out: `['supervisor -> docs', 'docs', 'supervisor -> account', 'account', 'supervisor -> FINISH']
model calls: supervisor 3 + workers 2`,
      caption: "**2 extra model calls** for the same work. And the last message is the account worker's, not an answer to the whole question: writing that would be one more call."
    },
    {
      t: "trace",
      kind: "state",
      title: "Who does the work?",
      caption: "Count the frames in which `supervisor` is active. None of them adds a fact.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 72, label: "START" },
          { id: "supervisor", x: 228, y: 72, label: "supervisor" },
          { id: "docs", x: 412, y: 48, label: "docs" },
          { id: "account", x: 412, y: 96, label: "account" },
          { id: "__end__", x: 595, y: 72, label: "END" }
        ],
        edges: [
          ["__start__", "supervisor", "", false],
          ["account", "supervisor", "", false],
          ["docs", "supervisor", "", false],
          ["supervisor", "__end__", "", true],
          ["supervisor", "account", "", true],
          ["supervisor", "docs", "", true]
        ],
        width: 640,
        height: 144
      },
      runs: [
        {
          label: "two specialists",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["messages", null, "human: What is the refund rule, and what is open on my account?", true]],
              next: ["supervisor"],
              note: ""
            },
            {
              label: "supervisor",
              active: ["supervisor"],
              done: [],
              ups: [["supervisor", "{next: docs, trace: [supervisor -> docs]}"]],
              rows: [
                [
                  "messages",
                  "human: What is the refund rule, and what is open on my account?",
                  "human: What is the refund rule, and what is open on my account?",
                  false
                ],
                ["next", null, "docs", true]
              ],
              next: ["docs"],
              note: "A model call that only chooses a name."
            },
            {
              label: "docs",
              active: ["docs"],
              done: ["supervisor"],
              ups: [["docs", "{messages: [ai: Refunds: 30 days.], trace: [docs]}"]],
              rows: [
                [
                  "messages",
                  "human: What is the refund rule, and what is open on my account?",
                  `human: What is the refund rule, and what is open on my account?
ai: Refunds: 30 days.`,
                  true
                ],
                ["next", "docs", "docs", false]
              ],
              next: ["supervisor"],
              note: "The first fact."
            },
            {
              label: "supervisor",
              active: ["supervisor"],
              done: ["supervisor", "docs"],
              ups: [["supervisor", "{next: account, trace: [supervisor -> account]}"]],
              rows: [
                [
                  "messages",
                  `human: What is the refund rule, and what is open on my account?
ai: Refunds: 30 days.`,
                  `human: What is the refund rule, and what is open on my account?
ai: Refunds: 30 days.`,
                  false
                ],
                ["next", "docs", "account", true]
              ],
              next: ["account"],
              note: "The supervisor reads everything again, and chooses again."
            },
            {
              label: "account",
              active: ["account"],
              done: ["supervisor", "docs"],
              ups: [["account", "{messages: [ai: 2 open orders.], trace: [account]}"]],
              rows: [
                [
                  "messages",
                  `human: What is the refund rule, and what is open on my account?
ai: Refunds: 30 days.`,
                  `human: What is the refund rule, and what is open on my account?
ai: Refunds: 30 days.
ai: 2 open orders.`,
                  true
                ],
                ["next", "account", "account", false]
              ],
              next: ["supervisor"],
              note: ""
            },
            {
              label: "supervisor",
              active: ["supervisor"],
              done: ["supervisor", "docs", "account"],
              ups: [["supervisor", "{next: FINISH, trace: [supervisor -> FINISH]}"]],
              rows: [
                [
                  "messages",
                  `human: What is the refund rule, and what is open on my account?
ai: Refunds: 30 days.
ai: 2 open orders.`,
                  `human: What is the refund rule, and what is open on my account?
ai: Refunds: 30 days.
ai: 2 open orders.`,
                  false
                ],
                ["next", "account", "FINISH", true]
              ],
              next: ["__end__"],
              note: "One more call to say that the work is finished."
            }
          ]
        }
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "Every supervisor turn does no work",
      body: [
        {
          t: "p",
          text: "A supervisor turn decides who works next. It retrieves nothing, writes nothing and answers nothing — so the coordination overhead is one model call per unit of work, plus one more to decide it is finished."
        },
        {
          t: "p",
          text: "That is the number to hold against any multi-agent proposal. It is not large in absolute terms and it scales with the number of handoffs, so a five-step task pays six coordination calls."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "reasons",
      text: "The three reasons that justify it",
      sub: "All structural"
    },
    {
      kind: "steps",
      title: "Three reasons, and all three are structural rather than about capability",
      caption: "Note what none of them says: that specialists are better at their domain. **All three are about permissions, a context budget or ownership** — facts about the system's boundaries, not about how well a model performs. Which is what makes them checkable: you can say whether two tool sets need different permissions, and you cannot say whether three agents are “better at their jobs”.",
      items: [
        {
          label: "Different permissions",
          code: "3.6",
          desc: "An agent that can issue refunds and one that reads docs should not be one agent with both tools.",
          tone: "good"
        },
        {
          label: "Context that will not fit or should not mix",
          code: "7.6, 10.9",
          desc: "Twenty tools per turn is a large fixed cost, and untrusted descriptions should not sit beside privileged tools.",
          tone: "good"
        },
        {
          label: "Separate ownership and release cycles",
          code: "10.1",
          desc: "A team boundary — an interface is worth its cost when two groups evolve separately.",
          tone: "good"
        }
      ],
      t: "diagram",
      id: "dg-12_1-02-1"
    },
    {
      t: "dl",
      items: [
        [
          "different tools with different **permissions**",
          "An agent that can issue refunds and an agent that can read docs should not be one agent with both — then every turn has the refund tool available. Splitting is 3.6's least privilege."
        ],
        [
          "**context** that does not fit or should not mix",
          "Twenty tools in one prompt is a large fixed cost per turn (11.3), and tool descriptions from an untrusted source should not share a prompt with privileged tools (7.6, 10.9)."
        ],
        [
          "separate **ownership** and release cycles",
          "A team boundary — the same argument as 10.1's subgraph: an interface is worth its cost when two groups evolve separately."
        ]
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "notreasons",
      text: "And the reasons that do not",
      sub: "Including the most common one"
    },
    {
      kind: "flow",
      title: "Three reasons that sound structural and are not",
      caption: "**An org chart solves human communication-bandwidth and accountability problems, and neither constraint applies here** — so copying the structure imports the coordination cost without the reason for it. *“Each agent is simpler”* is true of each agent and false of the system. And *“it will scale better”* has a measurement against it: **more model calls per request is the opposite of scaling — 5 against 3 for the same answer.**",
      cols: 3,
      nodes: [
        { id: "o", label: "'It mirrors how a human team works'", sub: "an org chart", tone: "crit" },
        {
          id: "b",
          label: "Solves bandwidth and accountability",
          sub: "neither applies here",
          tone: "crit"
        },
        {
          id: "s",
          label: "'Each agent is simpler'",
          sub: "true of each, false of the system",
          tone: "crit"
        },
        { id: "c", label: "'It will scale better'", sub: "5 calls against 3", tone: "crit" },
        {
          id: "m",
          label: "More calls per request is not scaling",
          sub: "it is the opposite",
          tone: "violet"
        }
      ],
      edges: [["o", "b"], ["s", "m"], ["c", "m"]],
      t: "diagram",
      id: "dg-12_1-03-2"
    },
    {
      t: "callout",
      kind: "trap",
      title: "“Specialist agents are better at their domain”",
      body: [
        {
          t: "p",
          text: "A **prompt** is a specialist. One agent with a routing step and three system prompts gets the same specialisation for one model call instead of two."
        },
        {
          t: "p",
          text: "So this reason is usually describing a want that a router satisfies — and 11.2 measured a router at one model call with enumerable paths and no possibility of looping."
        }
      ]
    },
    {
      t: "dl",
      items: [
        [
          "“it Covers how a human team works”",
          "An org chart solves human **communication bandwidth** and **accountability** problems. Neither constraint applies here, so copying the structure imports the coordination cost without the reason."
        ],
        [
          "“each agent is simpler”",
          "Each agent is simpler and the **system** is not. The complexity moved into the handoffs, where it is harder to see — 12.8 is entirely about failures that live in the gaps."
        ],
        [
          "“it will scale better”",
          "More model calls per request is the opposite of scaling. The measurement is **5 against 3** for the same answer."
        ]
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "moved",
      text: "The complexity moves",
      sub: "Which is the argument worth internalising"
    },
    {
      kind: "flow",
      title: "Four things are added, and no individual agent owns any of them",
      caption: "Splitting one agent into three genuinely does reduce each one's prompt and tool list. **What it adds — handoff logic, the shared state's contract, attribution, the coordination failures — belongs to the system rather than to any agent, so each agent can be correct while the system fails.** And the sharper point is that the complexity became **harder to see**: a complicated agent is complicated in a file you can read.",
      cols: 3,
      nodes: [
        { id: "h", label: "Handoff logic", sub: "between files", tone: "warn" },
        { id: "s", label: "The shared state's contract", sub: "nobody's file", tone: "warn" },
        { id: "a", label: "Attribution, and the blame problem", sub: "12.8", tone: "warn" },
        {
          id: "n",
          label: "Owned by the system, not an agent",
          sub: "each agent can be correct",
          tone: "crit"
        },
        {
          id: "f",
          label: "And harder to see than a long file",
          sub: "complicated in the space between",
          tone: "violet"
        }
      ],
      edges: [["h", "n"], ["s", "n"], ["a", "n"], ["n", "f"]],
      t: "diagram",
      id: "dg-12_1-04-3"
    },
    {
      t: "p",
      text: "The *each agent is simpler* claim is true and misleading in the same sentence. Splitting one agent into three does reduce each one's prompt and tool list. What it adds is the handoff logic, the shared state's contract, the attribution problem and the coordination failures — none of which any individual agent owns."
    },
    {
      t: "callout",
      kind: "mental",
      title: "Bugs that nobody owns",
      body: [
        {
          t: "p",
          text: "12.8's failures — infinite handoffs, context loss at a boundary, duplicated work, the blame problem — are all properties of the **system** rather than of an agent. Each agent can be correct while the system fails."
        },
        {
          t: "p",
          text: "Which is why the complexity being *harder to see* matters more than it being *moved*. A complicated agent is complicated in a file you can read; a complicated handoff is complicated in the space between two files."
        }
      ]
    },
    { t: "h2", n: "05", id: "default", text: "The honest default", sub: "11.1's ladder, one level up" },
    {
      kind: "flow",
      title: "Not whether several agents could work, but whether one cannot",
      caption: "**Multiple agents will usually work; so will one, more cheaply and with fewer gaps** — which is 11.1's ladder reasoning one level up. The asymmetry holds too, and it is the practical argument: **splitting later is additive, while merging later means discovering which boundaries were load-bearing, and that needs measurements nobody took** while the system was still three agents.",
      cols: 3,
      nodes: [
        { id: "d", label: "One agent with the tools it needs", sub: "the honest default", tone: "good" },
        { id: "q", label: "Not 'could several work?'", sub: "but 'can one not?'", tone: "violet" },
        { id: "s", label: "Splitting later is additive", sub: "a boundary you add", tone: "good" },
        {
          id: "m",
          label: "Merging later is archaeology",
          sub: "which boundaries were load-bearing?",
          tone: "crit"
        },
        {
          id: "n",
          label: "And that needs measurements nobody took",
          sub: "so the default is cheap insurance",
          tone: "crit"
        }
      ],
      edges: [["d", "q"], ["q", "s"], ["q", "m"], ["m", "n"]],
      t: "diagram",
      id: "dg-12_1-05-4"
    },
    {
      t: "p",
      text: "One agent with the tools it needs, until one of the three structural reasons applies. And note that all three are about **permissions, context budget or ownership** rather than about capability."
    },
    {
      t: "callout",
      kind: "good",
      title: "Not whether multiple agents could work",
      body: [
        {
          t: "p",
          text: "The question is whether a **single agent cannot** — which is 11.1's ladder reasoning applied one level up. Multiple agents will usually work; so will one, more cheaply and with fewer gaps."
        },
        {
          t: "p",
          text: "And the same asymmetry holds: splitting later is additive, while merging later means discovering which boundaries were load-bearing — which requires measurements nobody took."
        }
      ]
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Measure the coordination overhead",
      difficulty: "core",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "Measure three designs for the same task: a single agent, a router that picks a prompt and its tools, and a supervisor with workers. Then write down, as a function, when you would split an agent."
        }
      ],
      requirements: [
        "Count the model calls of each design",
        "The routed worker sees only the tools of its kind",
        "Name the three reasons that justify several agents",
        "One reason that does not"
      ],
      hint: "`model.tools` shows which tools the last call offered.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# the third option: one agent, and the specialist is a prompt and a list of tools
SPECIALISTS = {
    "docs": ("You answer from the documentation.", [search_docs]),
    "account": ("You answer about accounts.", [check_account]),
}

def routed(router, worker, text):
    kind = router.invoke(f"docs or account? {text}").content
    prompt, tools = SPECIALISTS.get(kind, SPECIALISTS["docs"])
    create_agent(worker, tools, system_prompt=prompt).invoke(
        {"messages": [HumanMessage(text)]}
    )
    return worker.tools, len(router.seen) + len(worker.seen)

def single(text, script):
    m = FakeChatModel(script)
    create_agent(m, [search_docs, check_account]).invoke(
        {"messages": [HumanMessage(text)]}
    )
    return len(m.seen)

LOOK, DONE = ask(call("check_account", user="ann")), "2 orders."
tools, calls = routed(
    FakeChatModel(["account"]), FakeChatModel([LOOK, DONE]), "What is open?"
)
print(
    "one kind of request:  single agent",
    single("What is open?", [LOOK, DONE]),
    "| router + prompt",
    calls,
    "| supervisor",
    2 + 2,
)
print("tools the worker saw:", tools)
print(
    "two kinds in one:     single agent", len(one.seen), "| supervisor + 2 workers", 5
)

def needs_several_agents(permissions_differ, context_too_large, owners_differ):
    return permissions_differ or context_too_large or owners_differ

print(
    "split?",
    needs_several_agents(False, False, False),
    needs_several_agents(True, False, False),
)`,
        out: `one kind of request:  single agent 2 | router + prompt 3 | supervisor 4
tools the worker saw: ['check_account']
two kinds in one:     single agent 3 | supervisor + 2 workers 5
split? False True`,
        notes: [
          {
            t: "p",
            text: "Supervisor turns choose, they do not work. That is one call per handoff, and one to finish."
          },
          {
            t: "p",
            text: "A router with a prompt per kind gives the same specialisation, and the worker sees only its own tools."
          },
          {
            t: "p",
            text: "*Specialists are better* is a reason for a prompt. Permissions, context size and ownership are reasons for agents."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the five-agent system that replaced a prompt",
      body: [
        {
          t: "p",
          text: "A team builds five specialist agents — billing, technical, account, shipping, general — coordinated by a supervisor. Latency doubles, cost roughly doubles, and quality is indistinguishable from the single agent it replaced. Every individual agent tests well."
        },
        {
          t: "p",
          text: "The specialisation was entirely in the system prompts, and a prompt does not need an agent to hold it. A router selecting one of five prompts and a shared tool list gets the same behaviour at one classification call, with enumerable paths and no handoff loops available."
        },
        {
          t: "p",
          text: "What makes this hard to unwind afterwards is that nobody measured the single-agent baseline, so there is no evidence for the change beyond the latency number — which is exactly 11.8's advice in reverse. The useful move at design time is to build the single agent first and keep it as the comparison, because a multi-agent system without a measured baseline is a system nobody can argue about."
        }
      ]
    }
  ],
  takeaways: [
    "**One agent took 3 model calls; a supervisor plus two specialists took 5.**",
    "**Every supervisor turn does no work** — it only decides who works next.",
    "**So the overhead scales with handoffs** — a five-step task pays six coordination calls.",
    "**Three structural reasons justify it: permissions, context budget, ownership.**",
    "**Different permissions** — one agent with both tools has the dangerous one available every turn.",
    "**Context that does not fit or should not mix** — twenty tools, or untrusted tool descriptions.",
    "**Separate ownership** — 10.1's subgraph argument, applied to agents.",
    "**‘Specialists are better’ does not justify it** — a prompt is a specialist.",
    "**‘It Covers a human team’ does not** — an org chart solves problems that do not apply here.",
    "**‘Each agent is simpler’ is true and misleading** — the system is not simpler.",
    "**The complexity moves into the handoffs**, where nobody is looking.",
    "**A complicated agent is complicated in a file; a complicated handoff is complicated between files.**",
    "**All three good reasons are structural**, not about capability.",
    "**The question is not whether multiple agents could work, but whether one cannot.**",
    "**Build the single agent first and keep it as the baseline.**"
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A supervisor plus two specialists took 5 model calls where one agent took 3. Where did the extra calls go?",
        options: [
          "Into the workers' longer prompts",
          "Into supervisor turns that only route",
          "Into retries caused by the handoffs",
          "Into serialising state between agents"
        ],
        answer: 1,
        why: "Each supervisor turn is a model call that retrieves nothing, writes nothing and answers nothing; it selects the next worker. Three such turns were needed for two units of work — one before each worker and one to decide the task was complete. So the overhead scales with the number of handoffs rather than being a fixed cost."
      },
      {
        stem: "Which reason does NOT justify splitting into multiple agents?",
        options: [
          "One tool can issue refunds and should not be available on every turn",
          "Specialist agents are better at their domain than one generalist",
          "Twenty tool descriptions do not fit usefully in one prompt",
          "A different team owns one of the workflows and releases separately"
        ],
        answer: 1,
        why: "Specialisation lives in the system prompt, and a prompt does not need an agent to hold it. A router selecting one of several prompts achieves the same behaviour at one model call, with enumerable paths and no handoff loops possible. The other three are structural — about permissions, context budget and ownership — and cannot be solved by prompting."
      },
      {
        stem: "What is wrong with the claim that each agent is simpler in a multi-agent system?",
        options: [
          "It is false; the agents are not simpler",
          "True, but complexity moved into the handoffs",
          "Simplicity is not a useful design criterion",
          "They become simpler only after refactoring"
        ],
        answer: 1,
        why: "Splitting genuinely reduces each agent's prompt and tool list. What it adds is handoff logic, a shared-state contract, the attribution problem and the coordination failures — and every one of those is a property of the system rather than of an agent. Each agent can be correct while the system fails, which is harder to debug than one complicated agent in a file you can read."
      },
      {
        stem: "What should you build before a multi-agent system?",
        options: [
          "The supervisor, the coordination point",
          "The single-agent version, as a baseline",
          "The shared state schema for all agents",
          "The handoff protocol between agents"
        ],
        answer: 1,
        why: "Without a baseline there is no evidence for the change beyond latency, and a multi-agent system nobody can compare is one nobody can argue about. It is also the cheaper direction: splitting later is additive, while merging later means discovering which boundaries were load-bearing from measurements nobody took."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Why more than one agent",
    questions: [
      {
        level: "core",
        q: "When do you need more than one agent?",
        strong: "A strong answer gives structural reasons and prices the overhead.",
        answer: [
          {
            t: "p",
            text: "When one of three structural things is true: the tools need different permissions, the context does not fit or should not mix, or different people own the workflows and release separately."
          },
          {
            t: "p",
            text: "All three are structural rather than about capability, which matters because the most common reason given — that specialist agents are better at their domain — is not one of them. A prompt is a specialist. A router selecting one of three system prompts gets the same specialisation for one model call."
          },
          {
            t: "p",
            text: "The permissions one is the clearest. If one agent can issue refunds and read docs, then every turn has the refund tool available, which is a least-privilege problem rather than a quality one. Splitting fixes something prompting cannot."
          },
          {
            t: "p",
            text: "And I would price the overhead. I measured the same two-part task at three model calls for one agent and five for a supervisor plus two specialists — because every supervisor turn is a call that does no work, it only decides who works next. That scales with handoffs, so a five-step task pays six coordination calls."
          }
        ]
      },
      {
        level: "advanced",
        q: "What is wrong with 'each agent is simpler'?",
        strong: "A strong answer says the complexity moved somewhere worse.",
        answer: [
          { t: "p", text: "It is true and misleading at the same time, which is what makes it persuasive." },
          {
            t: "p",
            text: "Splitting one agent into three genuinely reduces each one's prompt and tool list. What it adds is the handoff logic, the shared state's contract, the attribution problem, and a set of coordination failures — infinite handoffs, context loss at a boundary, duplicated work."
          },
          {
            t: "p",
            text: "Every one of those is a property of the system rather than of an agent, which means each agent can be individually correct while the system fails. That is strictly harder to debug than one complicated agent, because a complicated agent is complicated in a file you can read and a complicated handoff is complicated in the space between two files."
          },
          {
            t: "p",
            text: "The related claim I would also push back on is that it Covers how a human team works. An org chart exists to solve human communication bandwidth and accountability, and neither constraint applies here — so copying the structure imports the coordination cost without the reason for it."
          },
          {
            t: "p",
            text: "So my default is one agent with the tools it needs, and I would build that first and keep it as the baseline. A multi-agent system without a measured single-agent comparison is one nobody can argue about later."
          }
        ]
      },
      {
        level: "core",
        q: "A team wants to split one agent into five because its prompt is too long. What do you suggest?",
        strong: "A strong answer separates the real problem from the proposed fix.",
        answer: [
          {
            t: "p",
            text: "I would ask what specifically is too long, because the answer decides whether splitting helps at all."
          },
          {
            t: "p",
            text: "If it is the tool list, that is a real context problem and one of the three structural reasons — twenty tool descriptions are a fixed cost on every turn, and the choice gets harder rather than richer. Splitting by tool group is justified."
          },
          {
            t: "p",
            text: "If it is the instructions, splitting does not help. A prompt is a specialist, so a router selecting one of five system prompts gets the same reduction in per-turn context for one model call instead of two. That is strictly cheaper than five agents with a supervisor."
          },
          {
            t: "p",
            text: "And if it is the conversation history, neither helps — that is a trimming problem, and the agents would each carry the same history."
          },
          {
            t: "p",
            text: "So the question I would push on is which part of the prompt is the problem, measured in tokens. 'The prompt is too long' is a symptom with three different causes and only one of them is fixed by splitting."
          }
        ]
      }
    ]
  }
});
