EC.receiveLesson({
  id: "12.4",
  lede: "A team is 10.1's subgraph with agents inside: a compiled graph the top-level supervisor treats as **one node**. Which means the arithmetic compounds — a two-level hierarchy pays **two coordination turns per unit of work**, one at each level. 10.1's rules apply unchanged: state crosses by **key name**, so a team's internal scratch keys merge upward if the parent declares them; and the team's internal turns are **one superstep** of the parent, so its supervisor's decisions do not appear in the parent's history. That last point matters more here than in 10.1, because the thing hidden is an **agent's decisions** — exactly what you want to see when the output is wrong.",
  objectives: [
    "Build a team as a compiled graph used as a node",
    "Say where the state boundary falls and how to control it",
    "Show what the parent's history hides",
    "Compute what each level of hierarchy costs",
    "State the depth at which it stops paying"
  ],
  prerequisites: ["12.2", "10.1"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "team",
      text: "A team is a graph used as a node",
      sub: "With agents inside"
    },
    {
      kind: "tree",
      title: "A team is a subgraph with agents inside",
      caption: "10.1's subgraph, which the top-level supervisor treats as one node — so the arithmetic **compounds**: a two-level hierarchy pays two coordination turns per unit of work. And the team's internal decisions are one superstep of the parent, so the default trace hides them.",
      root: {
        label: "top supervisor",
        sub: "coordination turn #1",
        tone: "crit",
        children: [
          {
            label: "research team",
            sub: "its own supervisor — turn #2",
            tone: "warn",
            children: [
              { label: "searcher", sub: "the actual work", tone: "good" },
              { label: "reader", sub: "the actual work", tone: "good" }
            ]
          },
          {
            label: "writing team",
            sub: "its own supervisor — turn #2",
            tone: "warn",
            children: [{ label: "drafter", sub: "the actual work", tone: "good" }]
          }
        ]
      },
      t: "diagram",
      id: "dg-12_4-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "Two levels (executed)",
      code: `import operator
from typing import Annotated
from langchain_core.messages import AIMessage, HumanMessage
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, MessagesState, StateGraph
from fake import FakeChatModel

class Level(MessagesState):
    next: str
    trace: list[str]  # no reducer: each level would otherwise double the entries (10.1)

def level(name, boss, members):
    """A supervisor with members. A member is a node function or a compiled graph."""

    def supervisor(s):
        choice = boss.invoke(s["messages"]).content
        return {"next": choice, "trace": [*s.get("trace", []), f"{name} -> {choice}"]}

    g = StateGraph(Level)
    g.add_node(name, supervisor)
    g.add_edge(START, name)
    for m, node in members.items():
        g.add_node(m, node)
        g.add_edge(m, name)
    g.add_conditional_edges(
        name, lambda s: END if s["next"] == "FINISH" else s["next"], [*members, END]
    )
    return g

def searcher(s):
    return {
        "messages": [AIMessage("found 3 sources", name="searcher")],
        "trace": [*s["trace"], "searcher"],
    }

team_boss, top_boss = FakeChatModel(["searcher", "FINISH"]), FakeChatModel(
    ["research", "FINISH"]
)
research = level(
    "team_sup", team_boss, {"searcher": searcher}
).compile()  # a team is a compiled graph
app = level("top", top_boss, {"research": research}).compile(
    checkpointer=InMemorySaver()
)

t = {"configurable": {"thread_id": "1"}}
out = app.invoke({"messages": [HumanMessage("research refunds")]}, t)
print(*out["trace"], sep="\\n")
print(
    "coordination calls: top",
    len(top_boss.seen),
    "+ team",
    len(team_boss.seen),
    "for 1 unit of work",
)`,
      out: `top -> research
team_sup -> searcher
searcher
team_sup -> FINISH
top -> FINISH
coordination calls: top 2 + team 2 for 1 unit of work`,
      caption: "**Two** supervisors, and each one is asked before and after the work."
    },
    {
      t: "p",
      text: "The inner supervisor decides within the team; the outer one decides which team acts. Both are 12.1's coordination calls that do no work, so a hierarchy multiplies the overhead rather than adding to it."
    },
    {
      t: "h2",
      n: "02",
      id: "boundary",
      text: "Where the state boundary falls",
      sub: "10.1's rule, unchanged"
    },
    {
      kind: "flow",
      title: "State crosses by key name, which is right for messages and wrong for notes",
      caption: "10.1's rule unchanged, with sharper consequences at a team boundary: **a team with a `candidates` key the top level also declares has its working notes merged upward, and a team whose key the parent does not declare has its update silently discarded.** So the boundary is a **schema design** decision — and across a team boundary the wrapper with an explicit mapping is the better of the two, because then the interface is code a rename breaks visibly.",
      cols: 3,
      nodes: [
        { id: "m", label: "messages, declared by both", sub: "merges upward - correct", tone: "good" },
        { id: "c", label: "candidates, declared by both", sub: "working notes merge upward", tone: "crit" },
        { id: "u", label: "A key the parent omits", sub: "silently discarded", tone: "crit" },
        {
          id: "n",
          label: "So: name internal keys so they cannot collide",
          sub: "one option",
          tone: "good"
        },
        {
          id: "w",
          label: "Or wrap with an explicit mapping",
          sub: "a rename breaks it visibly",
          tone: "violet"
        }
      ],
      edges: [["m", "c"], ["c", "u"], ["u", "n"], ["u", "w"]],
      t: "diagram",
      id: "dg-12_4-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "The team's messages merged upward (executed)",
      code: `for m in out["messages"]:
    print(f"{m.name or '-':10} {m.content}")`,
      out: `-          research refunds
searcher   found 3 sources`,
      caption: "Both schemas declare `messages`, so the team's output reached the parent."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Which is right for messages and wrong for scratch state",
      body: [
        {
          t: "p",
          text: "State crosses by key name with no mapping layer (10.1). A team with a `candidates` key that the top level also declares will have its **working notes merged upward** — and a team whose key the parent does **not** declare has its update silently discarded."
        },
        {
          t: "p",
          text: "So the boundary is a **schema design** decision: name the team's internal keys so they cannot collide, or wrap the team in a function with an explicit mapping. The second is better across a team boundary, because then the interface is code a rename breaks visibly."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "hidden",
      text: "What the parent's history hides",
      sub: "An agent's decisions"
    },
    {
      kind: "trace",
      title: "Five top-level checkpoints, and the team's turns arrived in one of them",
      caption: "`get_state(cfg, subgraphs=True)` reaches inside, but **the default is opacity — and what is opaque here is an agent's decisions: which worker the team's supervisor chose, and why.** That is precisely the information you want when the output is wrong, and 12.8's blame problem is already hard without a layer of the reasoning invisible by default. **So a hierarchy makes the hardest multi-agent failure harder.**",
      left: "top-level checkpoint",
      codeW: 160,
      vars: ["next", "trace"],
      steps: [
        { code: "step=0", state: ["('top',)", "[]"], tone: "accent" },
        { code: "step=1", state: ["('research',)", "top -> research"], changed: [0, 1], tone: "good" },
        {
          code: "step=2",
          state: ["('top',)", "+ team_sup -> searcher, ..."],
          changed: [1],
          tone: "violet",
          note: "a whole team, one superstep"
        },
        { code: "what is hidden", state: ["which worker, and why", "an agent's decisions"], tone: "crit" }
      ],
      t: "diagram",
      id: "dg-12_4-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "The top-level checkpoints, and the way inside (executed)",
      code: `for c in app.get_state_history(t):
    print(
        f"step={c.metadata['step']:>2} next={str(c.next):14} trace={c.values.get('trace', [])}"
    )
print()
team_boss, top_boss = FakeChatModel(["searcher", "FINISH"]), FakeChatModel(
    ["research", "FINISH"]
)
app = level(
    "top",
    top_boss,
    {"research": level("team_sup", team_boss, {"searcher": searcher}).compile()},
).compile()
for ns, update in app.stream(
    {"messages": [HumanMessage("again")]}, stream_mode="updates", subgraphs=True
):
    print("/".join(x.split(":")[0] for x in ns) or "(top)", "->", list(update)[0])`,
      out: `step= 3 next=()             trace=['top -> research', 'team_sup -> searcher', 'searcher', 'team_sup -> FINISH', 'top -> FINISH']
step= 2 next=('top',)       trace=['top -> research', 'team_sup -> searcher', 'searcher', 'team_sup -> FINISH']
step= 1 next=('research',)  trace=['top -> research']
step= 0 next=('top',)       trace=[]
step=-1 next=('__start__',) trace=[]

(top) -> top
research -> team_sup
research -> searcher
research -> team_sup
(top) -> research
(top) -> top`,
      caption: "The team's internal turns arrived together, in one superstep. `subgraphs=True` shows them, with the path of each."
    },
    {
      t: "callout",
      kind: "insight",
      title: "This matters more than in 10.1",
      body: [
        {
          t: "p",
          text: "`get_state(cfg, subgraphs=True)` reaches inside. But the default is opacity, and what is opaque here is **an agent's decisions** — which worker the team's supervisor chose and why."
        },
        {
          t: "p",
          text: "That is precisely the information you want when the output is wrong, and 12.8's blame problem is already hard without a layer of the reasoning being invisible by default. So a hierarchy makes the hardest multi-agent failure harder."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "cost",
      text: "What each level costs",
      sub: "Simple and unforgiving arithmetic"
    },
    {
      kind: "trace",
      title: "Two coordination calls per level, before any work happens",
      caption: "Simple and unforgiving arithmetic on a task that needs **one** worker turn. **Each level adds a coordination model call per unit of work, a state boundary to get right, and a layer of opacity in the parent's trace** — and only the first of those three shows up in a bill. The other two show up when something is wrong, which is why the depth decision is not purely a cost question.",
      left: "depth",
      codeW: 140,
      vars: ["coordination calls", "boundaries to get right", "layers of opacity"],
      steps: [
        { code: "one level", state: ["2", "1", "1"], tone: "good" },
        { code: "two levels", state: ["4", "2", "2"], changed: [0, 1, 2], tone: "warn" },
        {
          code: "three levels",
          state: ["6", "3", "3"],
          changed: [0, 1, 2],
          tone: "crit",
          note: "for one worker turn"
        }
      ],
      t: "diagram",
      id: "dg-12_4-04-3"
    },
    { t: "p", text: "Each level adds three things:" },
    {
      t: "ul",
      items: [
        "one **coordination model call** per unit of work at that level",
        "one **state boundary** to get right",
        "one layer of **opacity** in the parent's trace"
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "Which compounds (executed)",
      code: `def nest(depth):
    """depth supervisors above one worker; returns the number of coordination calls."""
    node, bosses = searcher, []
    for d in range(depth):
        boss = FakeChatModel([f"m{d}", "FINISH"])
        bosses.append(boss)
        node = level(f"sup{d}", boss, {f"m{d}": node}).compile()
    node.invoke({"messages": [HumanMessage("x")], "trace": []})
    return sum(len(b.seen) for b in bosses)

for depth in (1, 2, 3):
    print(depth, "level(s):", nest(depth), "coordination calls")`,
      out: `1 level(s): 2 coordination calls
2 level(s): 4 coordination calls
3 level(s): 6 coordination calls`,
      caption: "On a task that needs one worker turn."
    },
    { t: "h2", n: "05", id: "depth", text: "The depth at which it stops paying", sub: "One level" },
    {
      kind: "flow",
      title: "One level, and only when the teams are real",
      caption: "Real meaning 12.1's structural reasons — different **permissions**, different **owners**, or a context budget that genuinely does not fit. **A team that exists because the agent list was getting long is 10.1's “this graph is getting long” one level up, and that was the weakest reason to nest anything.** Beyond one level the structure mirrors an org chart, which **imports the cost without the reason**.",
      cols: 3,
      nodes: [
        { id: "r", label: "Real: permissions, owners, context", sub: "12.1's three", tone: "good" },
        { id: "o", label: "One level of teams", sub: "the practical ceiling", tone: "good" },
        {
          id: "l",
          label: "'The agent list was getting long'",
          sub: "10.1's weakest reason, one level up",
          tone: "crit"
        },
        { id: "c", label: "Beyond that: an org chart", sub: "human bandwidth, not this", tone: "crit" },
        { id: "i", label: "The cost without the reason", sub: "imported wholesale", tone: "crit" }
      ],
      edges: [["r", "o"], ["l", "c"], ["c", "i"]],
      t: "diagram",
      id: "dg-12_4-05-4"
    },
    {
      t: "callout",
      kind: "mental",
      title: "One level of teams, and only when the teams are real",
      body: [
        {
          t: "p",
          text: "Real meaning 12.1's structural reasons: different **permissions**, different **owners**, or a context budget that genuinely does not fit. A team that exists because the agent list was getting long is 10.1's “this graph is getting long” one level up — and that was the weakest reason to nest anything."
        },
        {
          t: "p",
          text: "Beyond one level the structure is mirroring an org chart, and 12.1 already noted that an org chart solves human bandwidth and accountability problems that do not apply here. Importing the shape imports the cost without the reason."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Build a hierarchy and find what it hides",
      difficulty: "advanced",
      minutes: 32,
      body: [
        {
          t: "p",
          text: "Put a team into a parent graph that happens to have a key with the same name. Show the damage, then hide the team behind a function that passes a task in, a result out, and a line for the log."
        }
      ],
      requirements: [
        "Show a key that is overwritten by accident",
        "The explicit version leaves the parent's key alone",
        "The parent records how much happened inside",
        "Count the coordination calls for one, two and three levels"
      ],
      hint: "State crosses the border by key name. A function in between decides which keys cross.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# a team behind an explicit interface: the parent gives a task and gets a result,
# nothing else
class TeamState(MessagesState):
    candidates: list[str]  # working notes: the parent has a key with the same name

class Top(MessagesState):
    candidates: list[str]  # here: people who applied for a job
    decisions: Annotated[list[str], operator.add]

def noisy(s):
    return {
        "messages": [AIMessage("3 sources", name="searcher")],
        "candidates": ["draft-1", "draft-2"],
    }

team = (
    StateGraph(TeamState).add_node("search", noisy).add_edge(START, "search").compile()
)

def call_team(s):
    result = team.invoke({"messages": [s["messages"][0]]})
    return {
        "messages": [AIMessage(result["messages"][-1].content, name="research")],
        "decisions": [
            f"research: {len(result['messages'])} inner messages, returned 1"
        ],
    }

start = {"messages": [HumanMessage("research")], "candidates": ["Ann", "Bob"]}
for title, node in (("as a node", team), ("behind a function", call_team)):
    out = (
        StateGraph(Top)
        .add_node("research", node)
        .add_edge(START, "research")
        .compile()
        .invoke(start)
    )
    print(
        f"{title:18} candidates={out['candidates']} decisions={out.get('decisions', [])}"
    )`,
        out: `as a node          candidates=['draft-1', 'draft-2'] decisions=[]
behind a function  candidates=['Ann', 'Bob'] decisions=['research: 2 inner messages, returned 1']`,
        notes: [
          {
            t: "p",
            text: "As a node the team overwrites the parent's `candidates`, only because the names are equal."
          },
          {
            t: "p",
            text: "The function decides what comes back, and records what happened inside. That makes the level less opaque."
          },
          {
            t: "p",
            text: "Each level costs coordination calls, one more border and one more hidden trace. Use one level of teams, and only for real differences in permission, owner or context."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the three-level hierarchy nobody could trace",
      body: [
        {
          t: "p",
          text: "A system has a top supervisor, three team supervisors and nine workers. An output is wrong. The trace shows the top supervisor choosing a team and the final answer, with everything between arriving in two supersteps."
        },
        {
          t: "p",
          text: "Each level's internal decisions are one superstep of the level above, so the parent's history contains none of the team supervisor's choices and none of the worker's reasoning. Reconstructing why the answer is wrong means fetching subgraph state at two levels, and the coordination calls alone are six before any work happens."
        },
        {
          t: "p",
          text: "The structural response is to flatten to one level and give the teams a reason to exist — permissions, owners or a context budget — or to drop the hierarchy for a flat supervisor over nine workers, which costs one coordination turn instead of three. The transferable point is that hierarchy depth multiplies both the cost and the opacity, and the opacity hides exactly the reasoning you need when a multi-agent output is wrong."
        }
      ]
    }
  ],
  takeaways: [
    "**A team is a compiled graph used as one node** — 10.1's subgraph with agents inside.",
    "**A two-level hierarchy pays two coordination turns per unit of work.**",
    "**So the overhead multiplies rather than adds.**",
    "**State crosses by key name**, so a team's messages merge upward.",
    "**Right for messages, wrong for scratch state** — working notes merge or are discarded.",
    "**So the boundary is a schema design decision**, or a wrapper with an explicit mapping.",
    "**The team's internal turns are one superstep of the parent.**",
    "**So its supervisor's decisions do not appear in the parent's history.**",
    "**Which matters more than in 10.1**, because an agent's decisions are what is hidden.",
    "**And that is exactly what you want when the output is wrong** — so hierarchy makes 12.8 harder.",
    "**Each level adds a coordination call, a state boundary and a layer of opacity.**",
    "**Two levels is four coordination calls before any work; three is six.**",
    "**One level of teams, and only when the teams correspond to something real.**",
    "**Beyond that it is mirroring an org chart** — importing the cost without the reason."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "What does each additional level of agent hierarchy cost?",
        options: [
          "Only extra latency from a deeper call stack",
          "A routing call, a state boundary and opacity",
          "Nothing, since subgraphs share a checkpointer",
          "A separate checkpointer for every level"
        ],
        answer: 1,
        why: "The coordination call is the measurable part: a two-level hierarchy spends four model calls deciding before any work happens on a task needing one worker turn. The state boundary is a correctness risk because state crosses by key name. And the opacity is the one that bites during debugging, since each level's internal decisions collapse into one superstep of the level above."
      },
      {
        stem: "A team's internal key is also declared by the parent schema. What happens?",
        options: [
          "The parent's value shadows the team's",
          "The team's update merges up by key name",
          "compile() rejects the name collision",
          "The key becomes private to the team"
        ],
        answer: 1,
        why: "There is no mapping layer, so matching is by name and the team's working notes become part of the parent's state. The converse is equally silent: a team key the parent does not declare has its update discarded. Both are reasons to name internal keys defensively or to wrap the team in a function with an explicit mapping."
      },
      {
        stem: "Why does a subgraph's opacity matter more for a team of agents than for a plain subgraph?",
        options: [
          "Agent subgraphs produce more checkpoints",
          "It hides the very decisions you need to debug",
          "Teams cannot be inspected with subgraphs=True",
          "Agents write much larger state objects"
        ],
        answer: 1,
        why: "A plain subgraph hides deterministic computation you can re-derive by reading the code. A team hides a model's routing decisions, which are not re-derivable. Since attributing a wrong multi-agent output is already the hardest failure mode, a layer of invisible reasoning makes it substantially harder — even though subgraphs=True can reach it when you know to look."
      },
      {
        stem: "What is the recommended depth for agent hierarchies?",
        options: [
          "As deep as the domain naturally decomposes",
          "One level, only for distinct owners or permissions",
          "Two levels, to balance cost and organisation",
          "No limit, if each team is tested separately"
        ],
        answer: 1,
        why: "Each level multiplies coordination cost and opacity, so the structure has to buy something structural. Teams that exist because the agent list was getting long are the same weak justification as splitting a graph because it was getting long. Deeper than one level is usually mirroring an org chart, which solves human bandwidth and accountability problems that do not apply here."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Hierarchical teams",
    questions: [
      {
        level: "core",
        q: "How would you structure a system with many agents?",
        strong: "A strong answer prefers flat and justifies any nesting.",
        answer: [
          {
            t: "p",
            text: "Flat, with one supervisor, unless the groupings correspond to something structural — different permissions, different owners, or a context budget that genuinely does not fit."
          },
          {
            t: "p",
            text: "The reason is arithmetic. A team is a compiled graph used as a node, so each level adds a coordination model call per unit of work. I measured a two-level hierarchy paying two coordination turns for one worker turn — four model calls before anything happened. Three levels is six."
          },
          {
            t: "p",
            text: "Each level also adds a state boundary to get right, and state crosses by key name with no mapping layer — so a team's internal scratch key that the parent happens to declare merges upward, and one it does not declare is silently discarded."
          },
          {
            t: "p",
            text: "And each level adds opacity. The team's internal turns are one superstep of the parent, so the parent's history does not contain the team supervisor's decisions. That matters more for agents than for a plain subgraph, because what is hidden is a model's routing choices rather than deterministic code I could re-read."
          }
        ]
      },
      {
        level: "advanced",
        q: "What makes a deep agent hierarchy hard to debug?",
        strong: "A strong answer connects opacity to the blame problem.",
        answer: [
          {
            t: "p",
            text: "Each level's decisions are invisible from the level above by default, and what is invisible is reasoning rather than computation."
          },
          {
            t: "p",
            text: "A subgraph runs as one superstep of its parent, so the parent's checkpoint history shows the team being invoked and the team's output arriving — and nothing about which worker the team's supervisor chose or why. You can reach it with get_state and subgraphs=True, but the default is opacity and you have to know to look."
          },
          {
            t: "p",
            text: "That compounds with the hardest multi-agent failure, which is attribution. When an output is wrong, the useful question is which agent produced the wrong part and what it was given — and often the honest answer is that each agent was reasonable given its input, and the system was not. Hierarchy removes a layer of the evidence for that."
          },
          {
            t: "p",
            text: "So with three levels you are reconstructing a decision chain from two layers of subgraph state, having already paid six coordination calls. I have seen that make a wrong answer effectively unexplainable."
          },
          {
            t: "p",
            text: "What I would do instead is flatten to one supervisor over all the workers, which costs one coordination turn, keeps every decision in one history, and makes attribution a matter of reading the message names."
          }
        ]
      },
      {
        level: "core",
        q: "How would you debug a wrong answer from a hierarchical agent system?",
        strong: "A strong answer reaches into the subgraph state deliberately.",
        answer: [
          {
            t: "p",
            text: "By reaching into the subgraph state explicitly, because the default view hides exactly the layer I need."
          },
          {
            t: "p",
            text: "The parent's checkpoint history shows the team being invoked and its output arriving — the team's internal supervisor decisions are one superstep of the parent, so they are absent. get_state with subgraphs=True reaches them, and you have to know to ask."
          },
          {
            t: "p",
            text: "So my sequence would be: read the parent's history to find which team produced the wrong part, then fetch that team's subgraph state to see which worker its supervisor chose and what that worker was given."
          },
          {
            t: "p",
            text: "And I would check the state boundary early, because it is a silent failure. State crosses by key name, so a team key the parent does not declare is discarded without a word, and one it does declare merges upward — both of which look like a worker producing nothing or the wrong thing."
          },
          {
            t: "p",
            text: "What I would do afterwards is reduce the depth. Three levels means reconstructing a decision chain from two layers of subgraph state, having already paid six coordination calls — and the thing hidden is a model's reasoning, which I cannot re-derive by reading code the way I could for deterministic nodes."
          }
        ]
      }
    ]
  }
});
