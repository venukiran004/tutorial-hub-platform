EC.receiveLesson({
  id: "8.1",
  lede: "A graph is an answer to three specific things a chain cannot do: **cycle**, **branch on state**, and **pause**. Worth seeing as failures first, because each one has a workaround that *works* — and the cost is what matters. Wrapping a chain in a Python `while` loop runs correctly and moves the control flow out of the composed object: the loop condition is in Python, the trace shows five separate invocations rather than one cycle, and the iteration limit is whatever you remembered to write. The underlying difference is that **a chain's control flow is its shape, fixed at construction; a graph's control flow is data the runtime reads at each step** — so it can depend on what happened.",
  objectives: [
    "Demonstrate the three things a chain cannot express",
    "Explain what a Python loop around a chain costs",
    "State the structural difference between a chain and a graph",
    "Say what a graph costs in exchange",
    "Decide when a chain is still the right answer"
  ],
  prerequisites: ["2.2", "2.4"],
  blocks: [
    { t: "h2", n: "01", id: "cycle", text: "A chain cannot cycle", sub: "And the workaround works" },
    {
      kind: "matrix",
      title: "Three things a chain cannot do",
      caption: "Worth seeing as failures first, because each has a workaround that **works** — the cost is what matters. Wrapping a chain in a `while` loop gives you the cycle and loses the state, the pause point and any view inside it.",
      cols: ["the chain workaround", "what it costs"],
      rows: ["cycle", "branch on state", "pause"],
      cells: [
        [
          { text: "a while loop around it", tone: "warn" },
          { text: "no state, no trace, no pause", tone: "crit" }
        ],
        [
          { text: "a function returning a chain", tone: "warn" },
          { text: "the branch is invisible to tooling", tone: "crit" }
        ],
        [
          { text: "there isn’t one", tone: "crit" },
          { text: "you cannot resume mid-run at all", tone: "crit" }
        ]
      ],
      t: "diagram",
      id: "dg-8_1-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "A loop in Python around the chain (executed)",
      code: `from langchain_core.runnables import RunnableLambda

draft = RunnableLambda(lambda s: {**s, "draft": s["draft"] + "."})
check = RunnableLambda(lambda s: {**s, "ok": len(s["draft"]) >= 3})
chain = draft | check

state, turns = {"draft": "", "ok": False}, 0
while not state["ok"] and turns < 10:
    state = chain.invoke(state)
    turns += 1
print(f"ran {turns} times, final: {state}")`,
      out: "ran 3 times, final: {'draft': '...', 'ok': True}"
    },
    {
      t: "callout",
      kind: "tradeoff",
      title: "What the workaround costs",
      body: [
        {
          t: "p",
          text: "The loop condition lives in Python, not in the chain. Nothing in the chain's structure records that it is a loop. A trace shows **three separate invocations**, not one run of a cycle. The iteration limit is whatever you remembered to write by hand. And the state is threaded manually through a variable."
        },
        {
          t: "p",
          text: "So the control flow has left the composed object. Everything module 2 built — streaming, tracing, per-step configuration — now describes **one iteration**, and the thing deciding the iterations is invisible to all of it."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "branch",
      text: "A chain cannot branch on state",
      sub: "In the way that matters"
    },
    {
      kind: "flow",
      title: "RunnableBranch branches on the input of that step, not on where to go next",
      caption: "`RunnableBranch` exists, so \"a chain cannot branch\" needs stating precisely. **It branches on the input of that step and chooses what to compute.** What it cannot do is **send execution to a different *later* step and skip the ones in between** — because the pipe operator **fixes the sequence at construction time.** The branch picks a value; it cannot pick a destination.",
      cols: 3,
      nodes: [
        { id: "b", label: "RunnableBranch", sub: "branches on this step's input", tone: "accent" },
        { id: "v", label: "It chooses what to compute", sub: "a value", tone: "good" },
        { id: "s", label: "The pipe fixes the sequence", sub: "at construction time", tone: "violet" },
        { id: "n", label: "So it cannot skip later steps", sub: "or jump back", tone: "crit" },
        { id: "d", label: "A value, never a destination", sub: "which is the distinction", tone: "teal" }
      ],
      edges: [["b", "v"], ["s", "n"], ["v", "d"], ["n", "d"]],
      t: "diagram",
      id: "dg-8_1-02-1"
    },
    {
      t: "p",
      text: "`RunnableBranch` exists and branches on the **input of that step**. What it cannot do is send execution to a different *later* step and skip the ones in between, because the pipe operator fixes the sequence at construction time."
    },
    {
      t: "callout",
      kind: "insight",
      title: "“Go back” has no referent in a pipeline",
      body: [
        {
          t: "p",
          text: "*“If the draft is good go to publish, otherwise go back to draft”* is not expressible. *Go back* has nothing to refer to — a pipeline has no addressable positions — and *skip to publish* means the pipeline was not really a pipeline."
        },
        {
          t: "p",
          text: "That is the structural point rather than a missing feature. A pipe is a composition of functions, and a composition does not have jump targets."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "pause",
      text: "A chain cannot pause",
      sub: "And the workaround is a checkpointer you wrote"
    },
    {
      kind: "flow",
      title: "Pausing a chain means five steps you write yourself",
      caption: "**A chain's `invoke()` returns when it is done** — there is no suspended state. So to pause for human approval you must **end the chain, serialise whatever state you need, store it keyed by something, start a *different* chain when approval arrives, and reconstruct the state.** Five pieces of machinery, all of them yours to get right, and the thing a checkpointer and an interrupt replace with a configuration flag.",
      cols: 3,
      nodes: [
        { id: "e", label: "End the chain", sub: "there is no pause", tone: "crit" },
        { id: "s", label: "Serialise the state you need", sub: "deciding what that is", tone: "crit" },
        {
          id: "k",
          label: "Store it, keyed by something",
          sub: "a correlation id you invent",
          tone: "crit"
        },
        { id: "d", label: "Start a DIFFERENT chain on approval", sub: "a second code path", tone: "crit" },
        { id: "r", label: "And reconstruct the state", sub: "correctly, from the store", tone: "crit" },
        { id: "c", label: "A checkpointer replaces all five", sub: "with a flag (9.x)", tone: "good" }
      ],
      edges: [["e", "s"], ["s", "k"], ["k", "d"], ["d", "r"], ["r", "c"]],
      t: "diagram",
      id: "dg-8_1-03-2"
    },
    {
      t: "p",
      text: "A chain's `invoke()` returns when it is done. To pause for human approval you must end the chain, serialise whatever state you need, store it keyed by something, start a **different** chain when approval arrives, and reconstruct the state."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Steps two, three and five are the actual work",
      body: [
        {
          t: "p",
          text: "Serialising the state, storing it, and reconstructing it is the entire difficulty of human-in-the-loop, and none of it is in the chain. You have hand-written a checkpointer — usually a worse one, because it has to be written per workflow rather than once."
        },
        {
          t: "p",
          text: "Which is why 9.x treats persistence and interrupts as the same feature. Pausing is only easy if something already knows how to write the whole state down and read it back."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "difference",
      text: "The structural difference",
      sub: "One sentence, and everything follows from it"
    },
    {
      kind: "matrix",
      title: "Three requirements, and what each costs in each model",
      caption: "The table is the whole decision. A cycle is **a Python `while` loop** in a chain — which works, and puts the control flow outside the thing being traced. A state-dependent branch is **fixed at construction**. And a pause is **five pieces of machinery you write** against a checkpointer and an interrupt. **None of the chain column is impossible; all of it is yours to maintain.**",
      cols: ["Chain", "Graph"],
      rows: ["Cycle", "Branch on state", "Pause"],
      cells: [
        [{ text: "a Python while loop", tone: "warn" }, { text: "an edge back to a node", tone: "good" }],
        [{ text: "fixed at construction", tone: "crit" }, { text: "a routing function", tone: "good" }],
        [
          { text: "serialise it yourself", tone: "crit" },
          { text: "a checkpointer and an interrupt", tone: "good" }
        ]
      ],
      t: "diagram",
      id: "dg-8_1-04-3"
    },
    {
      t: "table",
      head: ["requirement", "chain", "graph"],
      rows: [
        ["cycle", "a Python `while` loop", "an edge back to a node"],
        ["branch on state", "fixed at construction", "a routing function"],
        ["pause", "serialise it yourself", "a checkpointer and an interrupt"]
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "Shape against data",
      body: [
        {
          t: "p",
          text: "**A chain's control flow is the shape of the composition, fixed when you build it. A graph's control flow is data the runtime reads at each step** — so it can depend on state."
        },
        {
          t: "p",
          text: "That is the whole difference, and every item in the table is a consequence of it. An edge is a row in a list, so you can add one that points backwards. A route is a function call, so its result can depend on what happened. A checkpointer can write the state down because the state is one declared object rather than a value in flight between two functions."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "The same loop as a graph (executed)",
      code: `from typing import TypedDict
from langgraph.graph import END, START, StateGraph

class State(TypedDict):
    draft: str
    turns: int

def write(state: State) -> dict:
    return {"draft": state["draft"] + ".", "turns": state["turns"] + 1}

def good_enough(state: State) -> str:
    return "done" if len(state["draft"]) >= 3 or state["turns"] >= 10 else "again"

builder = StateGraph(State)
builder.add_node("write", write)
builder.add_edge(START, "write")
builder.add_conditional_edges("write", good_enough, {"again": "write", "done": END})
app = builder.compile()
print(app.invoke({"draft": "", "turns": 0}))`,
      out: "{'draft': '...', 'turns': 3}",
      caption: "The loop, its condition and its limit are now part of the object. One trace shows one run with three steps."
    },
    {
      t: "trace",
      kind: "state",
      title: "Step through the cycle",
      caption: "Recorded from the graph above. The edge back to `write` is taken until the router returns `done`.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 55, label: "START" },
          { id: "write", x: 320, y: 55, label: "write" },
          { id: "__end__", x: 595, y: 55, label: "END" }
        ],
        edges: [
          ["__start__", "write", "", false],
          ["write", "__end__", "done", true],
          ["write", "write", "again", true]
        ],
        width: 640,
        height: 110
      },
      runs: [
        {
          label: "empty draft",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["draft", null, "\"\"", true], ["turns", null, "0", true]],
              next: ["write"],
              note: "The input is written into the state. No node has run yet."
            },
            {
              label: "write",
              active: ["write"],
              done: [],
              ups: [["write", "{draft: ., turns: 1}"]],
              rows: [["draft", "\"\"", ".", true], ["turns", "0", "1", true]],
              next: ["write"],
              note: "`write` returns both keys. The router then reads the **new** state: one character, so *again*."
            },
            {
              label: "write",
              active: ["write"],
              done: ["write"],
              ups: [["write", "{draft: .., turns: 2}"]],
              rows: [["draft", ".", "..", true], ["turns", "1", "2", true]],
              next: ["write"],
              note: "Two characters. Again."
            },
            {
              label: "write",
              active: ["write"],
              done: ["write"],
              ups: [["write", "{draft: ..., turns: 3}"]],
              rows: [["draft", "..", "...", true], ["turns", "2", "3", true]],
              next: ["__end__"],
              note: "Three characters: the router returns *done*, which the map translates to END."
            }
          ]
        },
        {
          label: "two characters already",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["draft", null, "..", true], ["turns", null, "0", true]],
              next: ["write"],
              note: "The same graph, another input."
            },
            {
              label: "write",
              active: ["write"],
              done: [],
              ups: [["write", "{draft: ..., turns: 1}"]],
              rows: [["draft", "..", "...", true], ["turns", "0", "1", true]],
              next: ["__end__"],
              note: "One step is enough. The number of steps is decided by the state, not by the shape of the graph."
            }
          ]
        }
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "when",
      text: "When a chain is still right",
      sub: "Which is more often than the tooling suggests"
    },
    {
      kind: "flow",
      title: "Most RAG pipelines are chains, and a graph there is ceremony",
      caption: "Module 5's baseline is retrieve → format → prompt → model → parse: **no cycle, no state-dependent branch, no pause.** A graph there is **more code, a schema to maintain, and nothing bought** — which is the rule this module rests on: **pay for the graph only when you need at least one of §04's three rows.** And it is worth re-reading 8.6's closing comparison, where four `add_edge` calls replace one expression for a sequence that had no branches in it.",
      cols: 3,
      nodes: [
        {
          id: "r",
          label: "retrieve -> format -> prompt -> model",
          sub: "module 5's baseline",
          tone: "accent"
        },
        { id: "n", label: "No cycle, no branch, no pause", sub: "none of the three", tone: "good" },
        { id: "g", label: "A graph adds a schema and edges", sub: "and buys nothing", tone: "crit" },
        { id: "p", label: "Pay only for one of the three", sub: "the rule for the module", tone: "violet" }
      ],
      edges: [["r", "n"], ["n", "g"], ["g", "p"]],
      t: "diagram",
      id: "dg-8_1-05-4"
    },
    {
      t: "p",
      text: "Most RAG pipelines are chains. Module 5's baseline is retrieve → format → prompt → model → parse: no cycle, no state-dependent branch, no pause. A graph there is ceremony — more code, a schema to maintain, and nothing bought."
    },
    {
      t: "callout",
      kind: "good",
      title: "Reach for a graph when you need at least one of the three",
      body: [
        {
          t: "p",
          text: "If you need none of them, LCEL is shorter and module 2's protocol gives you streaming and batching for free. The decision is not about sophistication; it is about whether the control flow has to look at what happened."
        },
        {
          t: "p",
          text: "And the three requirements tend to arrive together. An agent loops (cycle), decides whether to call a tool (branch on state), and may need approval before acting (pause) — which is why agents are the canonical graph, and why module 3's agent was a loop you could not see inside."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "Two spellings for the first and last edge (executed)",
      code: `from langgraph.graph import (
    MessagesState,
)  # one key, messages, with the add_messages reducer

new = StateGraph(MessagesState)
new.add_node("agent", lambda state: {"messages": [("ai", "hello")]})
new.add_edge(START, "agent")
new.add_edge("agent", END)

old = StateGraph(MessagesState)
old.add_node("agent", lambda state: {"messages": [("ai", "hello")]})
old.set_entry_point("agent")  # the older spelling
old.set_finish_point("agent")
print(sorted(new.edges) == sorted(old.edges))`,
      out: "True",
      caption: "`MessagesState` is the schema most agents start from."
    },
    {
      t: "p",
      text: "`MessagesState` is worth knowing by name because so much published code starts from it rather than from a hand-written schema — it is exactly the one key with the one reducer, which is 8.2 and 8.3’s whole subject pre-declared. And the two edge spellings matter only when reading: `set_entry_point` and `add_edge(START, ...)` compile to the same thing, so a mix of both in one codebase is a style question rather than a bug."
    },
    {
      t: "exercise",
      kind: "analysis",
      title: "Demonstrate the three failures",
      difficulty: "foundation",
      minutes: 30,
      body: "Write a chain that needs to repeat until a condition holds, implement it with a Python loop, and enumerate exactly what that costs. Then explain why a pipeline cannot branch to a later step or go back to an earlier one. Describe the five steps required to pause a chain for human approval and identify which of them are the real work. Finally state the structural difference between a chain and a graph in one sentence, and say when a chain is still correct.",
      requirements: [
        "Implement a cyclic workflow with a Python loop around a chain",
        "List at least four things that workaround costs",
        "Explain why 'go back' has no referent in a pipeline",
        "Enumerate the steps required to pause a chain and identify the real work",
        "State the structural difference in one sentence",
        "Give a case where a chain is still the right answer"
      ],
      hint: "Make the loop work first. The lesson is in what it costs, not in whether it runs.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `from langchain_core.runnables import RunnableLambda

# 1. a cycle: the chain needs Python around it
chain = RunnableLambda(lambda s: {**s, "draft": s["draft"] + "."}) | RunnableLambda(
    lambda s: {**s, "ok": len(s["draft"]) >= 3}
)
s, turns = {"draft": "", "ok": False}, 0
while not s["ok"]:
    s, turns = chain.invoke(s), turns + 1
print("chain plus while:", turns, "separate runs")

# 2. the graph does it in one run, and the state says how often
steps = list(app.stream({"draft": "", "turns": 0}, stream_mode="updates"))
print("graph: 1 run,", len(steps), "steps, last update", steps[-1])

# 3. a pause: with a checkpointer the state is saved by the framework
from langgraph.checkpoint.memory import InMemorySaver

pausing = builder.compile(checkpointer=InMemorySaver(), interrupt_after=["write"])
cfg = {"configurable": {"thread_id": "1"}}
print(
    "stopped with",
    pausing.invoke({"draft": "", "turns": 0}, cfg),
    "next:",
    pausing.get_state(cfg).next,
)
print("continued   ", pausing.invoke(None, cfg))`,
        out: `chain plus while: 3 separate runs
graph: 1 run, 3 steps, last update {'write': {'draft': '...', 'turns': 3}}
stopped with {'draft': '.', 'turns': 1} next: ('write',)
continued    {'draft': '..', 'turns': 2}`,
        notes: [
          {
            t: "p",
            text: "**The loop works** — and the loop condition lives in Python, nothing in the chain's structure records that it is a loop, and a trace shows three separate invocations rather than one cycle."
          },
          {
            t: "p",
            text: "**So the control flow has left the composed object.** Streaming, tracing and per-step configuration now describe one iteration, and the thing deciding the iterations is invisible to all of them."
          },
          {
            t: "p",
            text: "**A pipeline cannot branch to a later step or back to an earlier one**, because a composition of functions has no addressable positions — ‘go back’ has nothing to refer to."
          },
          {
            t: "p",
            text: "**Pausing requires five steps and three of them are the real work**: serialise the state, store it keyed by something, and reconstruct it. You have hand-written a checkpointer, per workflow."
          },
          {
            t: "p",
            text: "**The structural difference: a chain's control flow is its shape, fixed at construction; a graph's control flow is data the runtime reads at each step.**"
          },
          {
            t: "p",
            text: "**Every entry in the comparison follows from that.** An edge is a row in a list so it can point backwards; a route is a function call so its result can depend on state; a checkpointer can serialise the state because the state is one declared object."
          },
          {
            t: "p",
            text: "**And most RAG pipelines are chains.** Module 5's baseline has no cycle, no state-dependent branch and no pause, so a graph there is ceremony — reach for one when you need at least one of the three."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the retry loop nobody could trace",
      body: [
        {
          t: "p",
          text: "A team wraps an LCEL chain in a retry loop that re-runs it until a validator passes. It works. Then a request takes 40 seconds in production and nobody can tell from the traces whether it looped twice or twenty times, or which attempt produced the final answer."
        },
        {
          t: "p",
          text: "The trace shows N independent invocations with no relationship between them, because from the tracing system's perspective that is exactly what happened. The loop is in application code, so the thing that explains the latency is the one thing not recorded."
        },
        {
          t: "p",
          text: "The minimum fix without rewriting is to thread an attempt number through the state and attach it as a tag or metadata on each invocation, so the invocations can at least be correlated. Which is a reasonable description of what a graph gives you for free — and the point at which a team starts hand-rolling run correlation is usually the point at which the graph was the cheaper option."
        }
      ]
    }
  ],
  takeaways: [
    "**A graph answers three things a chain cannot do**: cycle, branch on state, pause.",
    "**Each has a workaround that works**, and the cost is what matters.",
    "**A Python loop around a chain puts the control flow in Python** — invisible to tracing and config.",
    "**A trace then shows N separate invocations**, not one run of a cycle.",
    "**And the iteration limit is whatever you remembered to write.**",
    "**`RunnableBranch` branches on that step's input** and cannot jump to a later step.",
    "**‘Go back’ has no referent in a pipeline** — a composition of functions has no addressable positions.",
    "**Pausing requires serialising, storing and reconstructing state** — a checkpointer you wrote per workflow.",
    "**The structural difference: a chain's control flow is its shape; a graph's is data read at each step.**",
    "**So an edge can point backwards and a route can depend on what happened.**",
    "**Most RAG pipelines are chains** — no cycle, no state branch, no pause.",
    "**Reach for a graph when you need at least one of the three**, and not for sophistication.",
    "**The three tend to arrive together**, which is why an agent is the canonical graph."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A team implements a cyclic workflow with a Python while loop around an LCEL chain. What is the main cost?",
        options: [
          "It is slower than a graph's native cycle",
          "The loop escapes tracing, streaming and config",
          "The chain cannot access state across iterations",
          "It cannot be tested in isolation at all"
        ],
        answer: 1,
        why: "The loop runs correctly; what it loses is observability and structure. A trace shows N independent invocations with no relationship between them, so the thing that explains a 40-second request is the one thing not recorded. The iteration limit is also hand-written rather than a property of the runtime, which matters when the loop condition depends on a model's output."
      },
      {
        stem: "Why can an LCEL chain not express “go back to the drafting step”?",
        options: [
          "RunnableBranch does not support backward edges",
          "A composition has no addressable positions",
          "The pipe operator is left-associative",
          "It can, using RunnableLambda recursion"
        ],
        answer: 1,
        why: "A pipe builds one function from several, and the intermediate steps are not named or reachable from inside the composition. This is structural rather than a missing feature: branching to a later step or back to an earlier one requires the steps to be addressable, which is exactly what a graph's named nodes provide."
      },
      {
        stem: "What is the structural difference between a chain and a graph?",
        options: [
          "A graph supports state and a chain does not",
          "A chain's flow is its shape; a graph's is data",
          "A graph runs nodes in parallel; a chain in series",
          "A graph is compiled and a chain is interpreted"
        ],
        answer: 1,
        why: "Everything else follows from this. An edge is a row in a list, so you can add one pointing backwards; a route is a function call, so its result can depend on state; a checkpointer can serialise the state because the state is one declared object rather than a value in flight between two functions. The trade is the simplicity of a pipe for control flow that can inspect what happened."
      },
      {
        stem: "When is a chain still the right choice for a RAG pipeline?",
        options: [
          "Never, since graphs are strictly more capable",
          "When it needs no cycles, state branching or pauses",
          "Only for pipelines with fewer than five steps",
          "Only when the pipeline does not call a model"
        ],
        answer: 1,
        why: "Module 5's baseline is retrieve, format, prompt, model, parse — linear, with no state-dependent decisions and nothing to pause for. A graph there adds a schema to maintain and more code for no capability, while LCEL gives streaming and batching from the protocol. The decision is about whether control flow must inspect state, not about sophistication."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Why a graph",
    questions: [
      {
        level: "core",
        q: "When would you reach for LangGraph over LCEL?",
        strong: "A strong answer names the three capabilities and defends chains otherwise.",
        answer: [
          {
            t: "p",
            text: "When I need at least one of three things: a cycle, a branch that depends on state, or the ability to pause mid-run."
          },
          {
            t: "p",
            text: "If I need none of them I would use LCEL, and I would say that covers most retrieval pipelines. A baseline RAG chain is retrieve, format, prompt, model, parse — linear, no state-dependent decisions, nothing to pause for. A graph there is a schema to maintain and more code for no capability."
          },
          {
            t: "p",
            text: "The thing worth being clear about is that each of those three has a workaround that works. You can wrap a chain in a Python while loop and it runs fine. What it costs is that the control flow leaves the composed object — the loop condition is in Python, a trace shows N independent invocations rather than one cycle, and the iteration limit is whatever you remembered to write."
          },
          {
            t: "p",
            text: "So the decision is really about whether the control flow needs to be inspectable and state-dependent. A chain's control flow is the shape of the composition, fixed when you build it. A graph's is data the runtime reads at each step."
          }
        ]
      },
      {
        level: "advanced",
        q: "Why do agents end up as graphs specifically?",
        strong: "A strong answer notes the three requirements arrive together.",
        answer: [
          {
            t: "p",
            text: "Because an agent needs all three at once, and a graph is the thing that provides all three."
          },
          {
            t: "p",
            text: "It loops — call a model, maybe call a tool, feed the result back, call the model again — which is a cycle with no fixed iteration count. It branches on state, because whether to call a tool depends on what the model just returned. And in any serious deployment it needs to pause, because an action with consequences should be approvable before it happens."
          },
          {
            t: "p",
            text: "Those are exactly the three things a pipeline cannot express. So the alternative is a Python loop with an if statement inside it and some hand-rolled state serialisation around it — which is a graph, written badly and per workflow."
          },
          {
            t: "p",
            text: "The pausing one is the most underrated. Serialising state, storing it keyed by a thread, and reconstructing it is the entire difficulty of human-in-the-loop, and it is not something you want to implement once per workflow. It is also why persistence and interrupts are the same feature rather than two — pausing is only easy if something already knows how to write the whole state down."
          },
          {
            t: "p",
            text: "What I would resist is the inference that graphs are therefore the default. The three requirements arrive together for agents and arrive for almost nothing else."
          }
        ]
      },
      {
        level: "core",
        q: "A colleague wants to rewrite all your LCEL chains as graphs. What do you say?",
        strong: "A strong answer pushes back with a criterion rather than a preference.",
        answer: [
          {
            t: "p",
            text: "I would ask which of the three things each chain needs: a cycle, a branch that depends on state, or the ability to pause. If the answer is none, the rewrite costs code and buys nothing."
          },
          {
            t: "p",
            text: "Most retrieval pipelines are genuinely linear. Retrieve, format, prompt, model, parse — there is no state-dependent decision in there and nothing to pause for. Converting it to a graph adds a state schema, reducer decisions on every accumulating key, and four add_edge calls in place of three pipe operators."
          },
          {
            t: "p",
            text: "And it takes things away. LCEL gives streaming, batching and per-step configuration from the Runnable protocol, and a graph's nodes are not Runnables composed with pipes — you get the graph's streaming model instead, which is a different thing shaped for supersteps."
          },
          {
            t: "p",
            text: "Where I would agree is anywhere the pipeline already has a Python loop or a conditional wrapped around it. That is a graph someone has written by hand, with the control flow outside the traced object, and converting it is a real improvement rather than a stylistic one."
          },
          {
            t: "p",
            text: "So my position would be that the trigger is a capability, not a maturity level — and 'we use graphs now' is not a criterion anyone can apply to a specific pipeline."
          }
        ]
      }
    ]
  }
});
