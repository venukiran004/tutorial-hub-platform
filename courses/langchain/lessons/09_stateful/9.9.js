EC.receiveLesson({
  id: "9.9",
  lede: "Every checkpoint carries a `checkpoint_id`, and that id is an **address you can go back to**. Pass an earlier checkpoint's config to `invoke` and the graph continues from there — the measured fork preserved the history before the fork point and re-executed only what came after. `update_state` at an old checkpoint creates a **branch**: changing `n` from 10 to 100 at step 1 and replaying gave `add_ten -> 110` against the original's `20`. So *“what would it have done if…”* is answerable by **replaying rather than reasoning**. The constraint nobody mentions is that forking re-executes nodes, so 9.7's side-effect rule applies at a larger scale.",
  objectives: [
    "List checkpoint history and read an earlier state",
    "Fork a run from an earlier checkpoint",
    "Create a counterfactual branch with update_state",
    "Name the three uses and which pays for persistence",
    "State the side-effect constraint on replay"
  ],
  prerequisites: ["9.4", "9.7"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "history",
      text: "The history is the run's history",
      sub: "And each entry has an address"
    },
    {
      kind: "trace",
      title: "Five checkpoints, and the state before the decision is already there",
      caption: "A three-node run leaves **five checkpoints, each with a step number, the next node and the state at that point.** Reading an earlier one answers *\"what did the state look like before the decision\"* **without re-running anything** — which is the debugging use on its own, and **the state is already there: you paid for it by checkpointing.** Which is §04's argument in advance: this is not a feature to enable, it is a thing you have already bought.",
      left: "checkpoint",
      codeW: 150,
      vars: ["next", "n"],
      steps: [
        { code: "step=3", state: ["()", "20"], tone: "accent" },
        { code: "step=2", state: ["('final',)", "20"], tone: "accent" },
        {
          code: "step=1",
          state: ["('add_ten',)", "10"],
          changed: [1],
          tone: "violet",
          note: "before the decision"
        },
        { code: "5 in total", state: ["newest first", "already stored"], tone: "good" }
      ],
      t: "diagram",
      id: "dg-9_9-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "A three-node run (executed)",
      code: `import operator
from typing import Annotated, TypedDict
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import START, StateGraph

calls = []

class S(TypedDict):
    n: int
    trace: Annotated[list[str], operator.add]

def node(name, f):
    def run(state):
        calls.append(name)
        n = f(state["n"])
        return {"n": n, "trace": [f"{name} -> {n}"]}

    return run

g = StateGraph(S).add_sequence(
    [
        ("double", node("double", lambda n: n * 2)),
        ("add_ten", node("add_ten", lambda n: n + 10)),
        ("final", node("final", lambda n: n)),
    ]
)
g.add_edge(START, "double")
app, t = g.compile(checkpointer=InMemorySaver()), {"configurable": {"thread_id": "tt"}}
print(app.invoke({"n": 5, "trace": []}, t)["trace"])

def history():
    for c in app.get_state_history(t):
        print(
            f"step={c.metadata['step']:>2} {c.metadata['source']:6} next={str(c.next):14} n={c.values.get('n')!s:4} id=..{c.config['configurable']['checkpoint_id'][-4:]}"
        )

history()`,
      out: `['double -> 10', 'add_ten -> 20', 'final -> 20']
step= 3 loop   next=()             n=20   id=..76da
step= 2 loop   next=('final',)     n=20   id=..0c6b
step= 1 loop   next=('add_ten',)   n=10   id=..11b7
step= 0 loop   next=('double',)    n=5    id=..7108
step=-1 input  next=('__start__',) n=None id=..d4f4`,
      caption: "Each entry carries a `checkpoint_id` — an address."
    },
    {
      t: "p",
      text: "Reading an earlier state answers *“what did the state look like before the decision”* without re-running anything, which is the debugging use on its own. The state is already there — you paid for it by checkpointing (9.4)."
    },
    { t: "h2", n: "02", id: "fork", text: "Forking", sub: "Re-running from an earlier point" },
    {
      kind: "tree",
      title: "A checkpoint_id is an address you can go back to",
      caption: "Pass an earlier checkpoint's config to `invoke` and the graph continues from there. The measured fork **preserved the history before the fork** — so time travel is a branch, not an edit, and the original path is still there.",
      root: {
        label: "checkpoint 1",
        sub: "the input",
        tone: "accent",
        children: [
          {
            label: "checkpoint 2",
            sub: "after node a",
            tone: "good",
            children: [
              { label: "checkpoint 3", sub: "the original path", tone: "teal", edge: "ran once" },
              { label: "checkpoint 3′", sub: "the fork — a new branch", tone: "violet", edge: "re-invoked here" }
            ]
          }
        ]
      },
      t: "diagram",
      id: "dg-9_9-02-0"
    },
    {
      t: "code",
      lang: "python",
      title: "Pass the old checkpoint's config back to invoke (executed)",
      code: `step1 = next(c for c in app.get_state_history(t) if c.next == ("add_ten",))
calls.clear()
print(app.invoke(None, step1.config)["trace"])
print("nodes executed:", calls)`,
      out: `['double -> 10', 'add_ten -> 20', 'final -> 20']
nodes executed: ['add_ten', 'final']`,
      caption: "`double` is history. The two nodes after the checkpoint ran again."
    },
    {
      t: "callout",
      kind: "insight",
      title: "History before the fork is preserved",
      body: [
        {
          t: "p",
          text: "The trace contains the steps from the original run up to the fork point, then the re-executed ones. The reducer appended to the state **as it was at that checkpoint**, not to the final state."
        },
        {
          t: "p",
          text: "That is the whole point of forking from an address rather than re-running from the start: the prefix is real history, and only the suffix is recomputed."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "counterfactual",
      text: "Forking with a change",
      sub: "The counterfactual"
    },
    {
      kind: "trace",
      title: "The counterfactual is answerable by replaying, not reasoning",
      caption: "The original had `n=10` at step 1. `update_state(n=100)` **returns a new checkpoint config rather than mutating the old one**, so re-running from there gives **`add_ten -> 110`, `final n=110`** — and **the original branch is still there to compare against.** Which is what the name *time travel* is pointing at: *\"what would it have done if n had been 100 there\"* is **answered by replaying rather than by reasoning about the code.**",
      left: "run",
      codeW: 190,
      vars: ["trace"],
      steps: [
        { code: "original, step 1", state: ["n=10"], tone: "accent" },
        {
          code: "update_state(n=100)",
          state: ["a NEW checkpoint config"],
          tone: "violet",
          note: "the original survives"
        },
        { code: "re-run from there", state: ["add_ten -> 110, final n=110"], changed: [0], tone: "good" }
      ],
      t: "diagram",
      id: "dg-9_9-03-2"
    },
    {
      t: "code",
      lang: "python",
      title: "update_state at an old checkpoint (executed)",
      code: `fork = app.update_state(step1.config, {"n": 100})
print("edited:  ", app.invoke(None, fork)["trace"])
print("original:", step1.values, "(unchanged)")
print("newest state of the thread: n =", app.get_state(t).values["n"])
history()`,
      out: `edited:   ['double -> 10', 'add_ten -> 110', 'final -> 110']
original: {'n': 10, 'trace': ['double -> 10']} (unchanged)
newest state of the thread: n = 110
step= 4 loop   next=()             n=110  id=..511e
step= 3 loop   next=('final',)     n=110  id=..2333
step= 2 update next=('add_ten',)   n=100  id=..0c83
step= 4 loop   next=()             n=20   id=..89c9
step= 3 loop   next=('final',)     n=20   id=..5d13
step= 2 fork   next=('add_ten',)   n=10   id=..ca1a
step= 3 loop   next=()             n=20   id=..76da
step= 2 loop   next=('final',)     n=20   id=..0c6b
step= 1 loop   next=('add_ten',)   n=10   id=..11b7
step= 0 loop   next=('double',)    n=5    id=..7108
step=-1 input  next=('__start__',) n=None id=..d4f4`,
      caption: "`add_ten -> 110` against the original run's `20`. Nothing was overwritten: the thread now holds three branches, and the newest one is its current state."
    },
    {
      t: "trace",
      kind: "state",
      title: "Go back, change a value, run on",
      caption: "First the original run, then the fork from step 1 with another `n`.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 55, label: "START" },
          { id: "double", x: 182, y: 55, label: "double" },
          { id: "add_ten", x: 320, y: 55, label: "add_ten" },
          { id: "final", x: 458, y: 55, label: "final" },
          { id: "__end__", x: 595, y: 55, label: "END" }
        ],
        edges: [
          ["__start__", "double", "", false],
          ["add_ten", "final", "", false],
          ["double", "add_ten", "", false],
          ["final", "__end__", "", false]
        ],
        width: 640,
        height: 110
      },
      runs: [
        {
          label: "original",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["n", null, "5", true], ["trace", null, "[]", true]],
              next: ["double"],
              note: ""
            },
            {
              label: "double",
              active: ["double"],
              done: [],
              ups: [["double", "{n: 10, trace: [double -> 10]}"]],
              rows: [["n", "5", "10", true], ["trace", "[]", "[double -> 10]", true]],
              next: ["add_ten"],
              note: "This checkpoint is the one we will come back to: `next = add_ten`."
            },
            {
              label: "add_ten",
              active: ["add_ten"],
              done: ["double"],
              ups: [["add_ten", "{n: 20, trace: [add_ten -> 20]}"]],
              rows: [["n", "10", "20", true], ["trace", "[double -> 10]", "[double -> 10, add_ten -> 20]", true]],
              next: ["final"],
              note: ""
            },
            {
              label: "final",
              active: ["final"],
              done: ["double", "add_ten"],
              ups: [["final", "{n: 20, trace: [final -> 20]}"]],
              rows: [
                ["n", "20", "20", false],
                ["trace", "[double -> 10, add_ten -> 20]", "[double -> 10, add_ten -> 20, final -> 20]", true]
              ],
              next: ["__end__"],
              note: ""
            }
          ]
        },
        {
          label: "fork with n = 100",
          frames: [
            {
              label: "fork",
              active: [],
              done: ["__start__", "double"],
              ups: [],
              rows: [["n", null, "100", true], ["trace", null, "[double -> 10]", true]],
              next: ["add_ten"],
              note: "The state at step 1, with `n` changed to 100 by `update_state`. `double` will not run again."
            },
            {
              label: "add_ten",
              active: ["add_ten"],
              done: [],
              ups: [["add_ten", "{n: 110, trace: [add_ten -> 110]}"]],
              rows: [["n", "100", "110", true], ["trace", "[double -> 10]", "[double -> 10, add_ten -> 110]", true]],
              next: ["final"],
              note: "`add_ten` runs with 100."
            },
            {
              label: "final",
              active: ["final"],
              done: ["add_ten"],
              ups: [["final", "{n: 110, trace: [final -> 110]}"]],
              rows: [
                ["n", "110", "110", false],
                ["trace", "[double -> 10, add_ten -> 110]", "[double -> 10, add_ten -> 110, final -> 110]", true]
              ],
              next: ["__end__"],
              note: ""
            }
          ]
        },
        {
          label: "fork with n = -10",
          frames: [
            {
              label: "fork",
              active: [],
              done: ["__start__", "double"],
              ups: [],
              rows: [["n", null, "-10", true], ["trace", null, "[double -> 10]", true]],
              next: ["add_ten"],
              note: "The state at step 1, with `n` changed to -10 by `update_state`. `double` will not run again."
            },
            {
              label: "add_ten",
              active: ["add_ten"],
              done: [],
              ups: [["add_ten", "{n: 0, trace: [add_ten -> 0]}"]],
              rows: [["n", "-10", "0", true], ["trace", "[double -> 10]", "[double -> 10, add_ten -> 0]", true]],
              next: ["final"],
              note: "`add_ten` runs with -10."
            },
            {
              label: "final",
              active: ["final"],
              done: ["add_ten"],
              ups: [["final", "{n: 0, trace: [final -> 0]}"]],
              rows: [
                ["n", "0", "0", false],
                ["trace", "[double -> 10, add_ten -> 0]", "[double -> 10, add_ten -> 0, final -> 0]", true]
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
      text: "So *“what would it have done if `n` had been 100 there”* is answerable by **replaying, not reasoning** — which is the capability the name *time travel* is pointing at. `update_state` returns a new config rather than mutating the old checkpoint, so the original branch is still there to compare against."
    },
    {
      t: "h2",
      n: "04",
      id: "uses",
      text: "What it is actually for",
      sub: "Three uses, increasingly valuable"
    },
    {
      kind: "flow",
      title: "Not an additional feature with an additional cost",
      caption: "9.4's cost is **a checkpoint per superstep, each holding the whole internal state.** Time travel **is not an additional feature with an additional cost — it is the thing checkpointing already bought.** So **the question is whether you use it, not whether to enable it**; and the sharp version of that: **a team paying for per-superstep persistence and still debugging by adding log lines and re-running is paying twice.**",
      cols: 3,
      nodes: [
        { id: "c", label: "A checkpoint per superstep", sub: "9.4's measured cost", tone: "accent" },
        { id: "a", label: "Already holds the whole state", sub: "at every step", tone: "violet" },
        { id: "t", label: "So time travel costs nothing more", sub: "it is the same data", tone: "good" },
        {
          id: "q",
          label: "The question is whether you use it",
          sub: "not whether to enable it",
          tone: "good"
        },
        {
          id: "p",
          label: "Log lines plus a re-run is paying twice",
          sub: "for what you already stored",
          tone: "teal"
        }
      ],
      edges: [["c", "a"], ["a", "t"], ["t", "q"], ["q", "p"]],
      t: "diagram",
      id: "dg-9_9-04-3"
    },
    {
      t: "ol",
      items: [
        "**Debugging.** Read the state before a bad decision rather than adding logging and re-running. The state is already there.",
        "**Recovery.** A run failed at step 7 of 9 — resume from step 6 instead of repeating six model calls. **This is the one that pays for persistence in production.**",
        "**Counterfactuals.** Fork with an edited state and compare, which is how you evaluate a prompt change against a *real* conversation rather than a synthetic one."
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "You have already paid for it",
      body: [
        {
          t: "p",
          text: "9.4's cost is a checkpoint per superstep, each holding the whole internal state. Time travel is not an additional feature with an additional cost — it is the thing that checkpointing already bought."
        },
        {
          t: "p",
          text: "So the question is whether you use it, not whether to enable it. A team paying for per-superstep persistence and still debugging by adding log lines and re-running is paying twice."
        }
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "constraint",
      text: "The constraint nobody mentions",
      sub: "9.7's rule, at a larger scale"
    },
    {
      kind: "flow",
      title: "Forking re-executes nodes, with a wider blast radius than 9.7's",
      caption: "**Everything 9.7 said about re-execution applies again**, and further: a fork replays whole nodes, side effects included. **The idempotency-key case is the one where the right answer is genuinely ambiguous** — replaying with the old key makes the downstream call a no-op, **which is correct for recovery and wrong for a counterfactual where you want the action to happen differently.** So: **time travel is safe on a graph of pure computation and model calls, and needs care the moment a node acts on the world** — 9.7's conclusion, reached from the other side.",
      cols: 3,
      nodes: [
        { id: "f", label: "A fork re-executes nodes", sub: "side effects included", tone: "crit" },
        {
          id: "k",
          label: "Replay with the old idempotency key",
          sub: "the downstream call is a no-op",
          tone: "warn"
        },
        { id: "r", label: "Correct for recovery", sub: "the action already happened", tone: "good" },
        {
          id: "c",
          label: "Wrong for a counterfactual",
          sub: "you wanted it to happen differently",
          tone: "crit"
        },
        {
          id: "s",
          label: "Safe on pure computation and model calls",
          sub: "9.7's conclusion, from the other side",
          tone: "violet"
        }
      ],
      edges: [["f", "k"], ["k", "r"], ["k", "c"], ["c", "s"]],
      t: "diagram",
      id: "dg-9_9-05-4"
    },
    {
      t: "p",
      text: "Forking **re-executes nodes**. So everything 9.7 said about re-execution applies again, with a wider blast radius:"
    },
    {
      t: "ul",
      items: [
        "a node with side effects runs its side effects **again**",
        "a tool that moves money moves it again",
        "an idempotency key stored in state is replayed with the **old** value — which is either the fix or the bug, depending on whether you meant it"
      ]
    },
    {
      t: "callout",
      kind: "trap",
      title: "Safe on computation, careful on action",
      body: [
        {
          t: "p",
          text: "Time travel is safe on a graph of pure computation and model calls, and needs care the moment a node acts on the world. Which is the same conclusion 9.7 reached from a different direction: **side effects and replay do not mix**."
        },
        {
          t: "p",
          text: "The design response is to keep effects in as few nodes as possible, so a graph that might be replayed has a small, identifiable set of nodes you must not replay carelessly. That is also the shape 9.7 recommended for approval gates — the two constraints point at the same architecture."
        }
      ]
    },
    {
      t: "p",
      text: "The idempotency-key case is worth sitting with, because it is the one where the right answer is genuinely ambiguous. Replaying with the old key makes the downstream call a no-op, which is correct for recovery and wrong for a counterfactual where you *want* the action to happen differently."
    },
    {
      t: "code",
      lang: "python",
      title: "The three arguments that make an edit land where you meant",
      code: `graph.update_state(cfg, {"answer": "corrected"}, as_node="generate")

# as_node decides what runs NEXT -- the graph continues from that node’s edges
snap = graph.get_state(cfg)
print(snap.next, snap.values, snap.config["configurable"]["checkpoint_id"])

# and the async forms, for an async graph:
await graph.aupdate_state(cfg, {"answer": "corrected"}, as_node="generate")
snap = await graph.aget_state(cfg)`,
      caption: "`as_node` is not metadata — it decides which edges run next."
    },
    {
      t: "p",
      text: "That is the part worth being careful with. `update_state` without `as_node` writes the values and leaves the graph where it was; **with** it, the update is attributed to that node and the runtime follows that node’s outgoing edges — so naming the wrong node is how a corrected state resumes down the wrong branch. Which pairs with §05’s constraint: the edit is a new checkpoint either way, so a wrong `as_node` is recoverable by forking again rather than by undoing."
    },
    {
      t: "code",
      lang: "bash",
      title: "LangGraph Studio: the same time travel, with the graph drawn",
      code: `pip install "langgraph-cli[inmem]"
langgraph dev                       # serves on :2024 and opens Studio

# langgraph.json is the whole configuration:
# {
#   "dependencies": ["."],
#   "graphs": { "agent": "./src/agent.py:graph" },
#   "env": ".env"
# }

# WHAT STUDIO GIVES YOU THAT THE PYTHON API DOES NOT:
#   the graph drawn, with the executed path highlighted per superstep
#   every checkpoint in a thread as a clickable list -- which is get_state_history
#   EDIT the state at a checkpoint and fork from it, in a form, rather than
#     constructing a config and an update by hand
#   interrupts surfaced as an approve/edit prompt instead of a paused call
#
# IT IS THE SAME MACHINERY. Studio is a client of the checkpointer, so
# everything it does is available programmatically -- which is why this lesson
# teaches the API first. Studio is faster for exploring; the API is what a test
# asserts on, and only one of the two can run in CI.

langgraph dev --tunnel              # a public URL, for Studio in a browser
                                    # that cannot reach localhost`,
      caption: "**Studio is a client of the checkpointer, not a separate feature** — every forked thread and edited checkpoint it offers is the `get_state_history` and `update_state` of this lesson with a form around it. Which is why the API comes first here: Studio is faster for exploring a failure, and only the API can be asserted on in a test."
    },
    {
      t: "p",
      text: "**`langgraph dev` is the in-memory development server**, so threads live in the process and vanish on restart — fine for debugging, and a different thing from the deployment the same CLI builds. The one flag worth knowing is `--tunnel`, which exposes a public URL for the case where the browser running Studio cannot reach your localhost."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Fork a run and change the past",
      difficulty: "advanced",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "An order run fails at its last step, after the payment. First finish it without paying twice. Then fork from before the payment, once by mistake and once on purpose, and make sure that only the second one creates a new charge."
        }
      ],
      requirements: [
        "Recover from the failure with `invoke(None, thread)`",
        "The payment is idempotent on a key from the state",
        "A careless fork creates no second charge",
        "A what-if run changes amount and key"
      ],
      hint: "`next(c for c in app.get_state_history(t) if c.next == ('pay',))` finds the checkpoint before the payment.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# recovery and counterfactual, with a payment that must not happen twice
import uuid

charged = {}  # the payment provider: one charge per key

def provider_charge(key, amount):
    charged.setdefault(key, amount)  # a repeated key is a no-op
    return f"charged {charged[key]}"

class Order(TypedDict, total=False):
    amount: int
    key: str
    log: Annotated[list[str], operator.add]

down = {"mail": True}

def prepare(state):
    return {"key": str(uuid.uuid4()), "log": ["prepared"]}

def pay(state):
    return {"log": [provider_charge(state["key"], state["amount"])]}

def notify(state):
    if down["mail"]:
        raise ConnectionError("mail server is down")
    return {"log": ["mail sent"]}

g = StateGraph(Order).add_sequence(
    [("prepare", prepare), ("pay", pay), ("notify", notify)]
)
g.add_edge(START, "prepare")
app, t = g.compile(checkpointer=InMemorySaver()), {
    "configurable": {"thread_id": "order-1"}
}
try:
    app.invoke({"amount": 80, "log": []}, t)
except ConnectionError as e:
    print("failed:", e, "| waiting at", app.get_state(t).next)

down["mail"] = False
print(
    "recovered:", app.invoke(None, t)["log"], "| charges:", len(charged)
)  # continues at notify

before_pay = next(c for c in app.get_state_history(t) if c.next == ("pay",))
app.invoke(None, before_pay.config)  # a careless fork: pays again
print("fork before pay, same key:", len(charged), "charge(s)")
fork = app.update_state(before_pay.config, {"amount": 20, "key": "what-if"})
print("what if 20:", app.invoke(None, fork)["log"], "| charges:", len(charged))`,
        out: `failed: mail server is down | waiting at ('notify',)
recovered: ['prepared', 'charged 80', 'mail sent'] | charges: 1
fork before pay, same key: 1 charge(s)
what if 20: ['prepared', 'charged 20', 'mail sent'] | charges: 2`,
        notes: [
          {
            t: "p",
            text: "After a crash, `invoke(None, thread)` continues at the node that failed. The finished nodes do not run again."
          },
          {
            t: "p",
            text: "A fork **does** run the nodes after the checkpoint again. The key in the state makes the repeated payment harmless."
          },
          {
            t: "p",
            text: "For a what-if you want another effect, so you must change the key as well. In a real system, do that against a test account."
          },
          {
            t: "p",
            text: "Debugging, recovery and what-if questions use the same history. Recovery is the one that pays for it."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the replay that charged the customer twice",
      body: [
        {
          t: "p",
          text: "An order-processing graph fails at its final notification step. An engineer forks from the checkpoint before the failure to finish the run. The customer is charged a second time."
        },
        {
          t: "p",
          text: "The fork point was before the payment node, so replaying re-executed it. Nothing is wrong with the fork mechanism — it did exactly what it was asked, and the engineer chose a checkpoint by looking at where the failure was rather than at where the effects were."
        },
        {
          t: "p",
          text: "Two things follow. Fork from the checkpoint **after** the last side effect, which requires knowing which nodes have them — so a graph that might be replayed should keep effects in few, clearly named nodes. And make the effectful calls idempotent on a key carried in the state, so a replay is a no-op rather than a repeat. That second one has the ambiguity worth being deliberate about: it is exactly right for recovery and exactly wrong for a counterfactual, where you want the action to happen differently."
        }
      ]
    }
  ],
  takeaways: [
    "**Every checkpoint carries a `checkpoint_id`**, which is an address you can return to.",
    "**Reading an earlier state answers questions without re-running anything.**",
    "**Forking preserves the history before the fork point** and re-executes only the suffix.",
    "**Because the reducer appends to the state as it was at that checkpoint.**",
    "**`update_state` at an old checkpoint creates a branch** — n=100 at step 1 gave 110, not 20.",
    "**And it returns a new config rather than mutating**, so the original survives for comparison.",
    "**So ‘what would it have done if…’ is answerable by replaying rather than reasoning.**",
    "**Three uses: debugging, recovery, counterfactuals.**",
    "**Recovery is the one that pays for persistence** — resume at step 6 of 9 rather than repeat six model calls.",
    "**All three are already paid for by per-superstep checkpointing** (9.4).",
    "**So the question is whether you use it, not whether to enable it.**",
    "**Forking re-executes nodes**, so 9.7's side-effect rule applies at a larger scale.",
    "**An idempotency key in state is replayed with the old value** — right for recovery, wrong for a counterfactual.",
    "**Keep effects in as few nodes as possible**, which is the same architecture 9.7 recommended."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "You fork a run from the checkpoint at step 1. What does the resulting trace contain?",
        options: [
          "Only the steps after the fork point",
          "Original steps up to the fork, then new ones",
          "The full original trace with new steps after",
          "Only the final state, with no history"
        ],
        answer: 1,
        why: "The fork restores the state as it stood at that checkpoint, including whatever an accumulating key had collected by then, and the reducer appends the re-executed steps to that prefix. So the history before the fork is real and only the suffix is recomputed — which is the advantage of forking from an address over re-running from the start."
      },
      {
        stem: "What does update_state at an old checkpoint return?",
        options: [
          "The mutated checkpoint, overwriting the original",
          "A new checkpoint config; the original survives",
          "None, since it modifies state in place",
          "The full state history including the edit"
        ],
        answer: 1,
        why: "It creates a branch rather than editing the past, which is what makes counterfactual comparison possible: you replay from the new config and still have the original run to compare against. In the measured case, changing n from 10 to 100 at step 1 produced add_ten -> 110 while the original's 20 remained available."
      },
      {
        stem: "Which use of time travel most justifies the cost of checkpointing in production?",
        options: [
          "Debugging, since the state is already recorded",
          "Recovery: resume a failed run near its end",
          "Counterfactual evaluation of prompt changes",
          "Auditing exactly what the agent did"
        ],
        answer: 1,
        why: "Debugging and counterfactuals are valuable and intermittent; recovery pays on every failed run, and the saving is proportional to how far the run got. Since the per-superstep checkpoint is already being written, all three are capabilities you have paid for — so a team persisting state and still debugging by adding log lines and re-running is paying twice."
      },
      {
        stem: "An engineer forks from a checkpoint before a payment node to finish a failed run. What happens?",
        options: [
          "The payment node is skipped, as it succeeded",
          "The payment runs again: side effects repeat",
          "The replay raises, detecting the duplicate",
          "The checkpointer deduplicates by node name"
        ],
        answer: 1,
        why: "Replay re-runs every node after the fork point, and the runtime has no knowledge of which nodes touched the world. The engineer picked the fork point by looking at where the failure was rather than where the effects were. The defences are forking after the last side effect — which requires knowing which nodes have them — and making effectful calls idempotent on a key carried in the state."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Time-travel debugging",
    questions: [
      {
        level: "core",
        q: "What is time-travel debugging in LangGraph and what is it for?",
        strong: "A strong answer names recovery as the one that pays.",
        answer: [
          {
            t: "p",
            text: "Every checkpoint carries an id, so an earlier state is an address. You can read it, or pass its config back to invoke and the graph continues from there — preserving the history before that point and re-executing only the rest."
          },
          {
            t: "p",
            text: "Three uses. Debugging: read the state before a bad decision rather than adding logging and re-running, because the state is already recorded. Counterfactuals: edit the state at an old checkpoint and replay, which lets you evaluate a prompt change against a real conversation rather than a synthetic one — I measured that, changing a value at step 1 and getting a different downstream result while the original branch stayed intact."
          },
          {
            t: "p",
            text: "But the one that pays for persistence in production is recovery. A run that failed at step 7 of 9 resumes from step 6 instead of repeating six model calls, and the saving scales with how far the run got."
          },
          {
            t: "p",
            text: "The framing I would use is that none of this is an extra feature with an extra cost. Checkpointing already writes the whole state every superstep, so time travel is what you have already paid for — the question is whether you use it."
          }
        ]
      },
      {
        level: "advanced",
        q: "What would you be careful about when replaying a run?",
        strong: "A strong answer names side effects and the idempotency ambiguity.",
        answer: [
          {
            t: "p",
            text: "Side effects, because forking re-executes nodes and the runtime has no idea which of them touched the world."
          },
          {
            t: "p",
            text: "It is the same constraint as resuming from an interrupt, at a larger scale. There, a node containing interrupt() runs twice, so nothing above the interrupt may have side effects. Here, every node after the fork point runs again — so a payment node gets replayed, and nothing warns you."
          },
          {
            t: "p",
            text: "I have seen that charge a customer twice: an engineer forked from before the failure to finish a run, and the fork point happened to be before the payment node. The mechanism worked exactly as designed; the engineer chose the fork point by where the failure was rather than where the effects were."
          },
          {
            t: "p",
            text: "So two defences. Fork after the last side effect, which requires knowing which nodes have them — and that argues for keeping effects in as few, clearly named nodes as possible. Which is incidentally the same architecture that makes approval gates safe, so the two constraints point the same way."
          },
          {
            t: "p",
            text: "The second is idempotency keys carried in state, and that one has a genuine ambiguity worth being deliberate about. Replaying with the old key makes the downstream call a no-op, which is exactly right for recovery and exactly wrong for a counterfactual where you want the action to happen differently. So the key's lifetime has to be a decision rather than an accident."
          }
        ]
      },
      {
        level: "core",
        q: "How would you build a regression suite for an agent using checkpoints?",
        strong: "A strong answer uses real forks as fixtures.",
        answer: [
          {
            t: "p",
            text: "By keeping real checkpoints as fixtures and replaying from them, which is the thing persistence makes possible and almost nobody uses."
          },
          {
            t: "p",
            text: "The idea is that a checkpoint is a complete, real state — a conversation that actually happened, with its messages, its tool results and its position in the graph. That is a far better test input than a synthetic state I constructed by hand, because I cannot imagine the shapes real conversations take."
          },
          {
            t: "p",
            text: "So when something goes wrong in production, I would save the checkpoint from just before the bad decision and turn it into a test: fork from it, assert on what the graph does next. That pins the specific failure with no fabrication at all."
          },
          {
            t: "p",
            text: "The same mechanism evaluates a change. Fork a set of saved checkpoints under the old prompt and the new one and compare the next decisions — which answers 'did this prompt change help' against real conversations rather than invented ones."
          },
          {
            t: "p",
            text: "The care needed is side effects, because forking re-executes nodes. For a test suite I would stub the effectful tools, which is the right thing anyway — but it has to be deliberate, since replaying a real checkpoint through a real payment node charges a real customer. That is an argument for keeping effects in few, clearly named nodes so they are easy to substitute."
          }
        ]
      }
    ]
  }
});
