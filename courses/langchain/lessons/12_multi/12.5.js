EC.receiveLesson({
  id: "12.5",
  lede: "The distinction is crisp. A **supervisor** decides who acts *next*, one turn at a time, seeing everything so far — a router in a loop. An **orchestrator** decides the whole *decomposition* up front, fans the pieces out, and gathers the results — plan-and-execute with workers instead of steps. So it is 11.3-against-11.6 one level up, decided by the same question: is the decomposition knowable before starting? And the orchestrator's real advantage is **parallelism** — three workers in one superstep via `Send`. The failure handling differs sharply: a supervisor sees a failure on its next turn, while an orchestrator's fan-out has already happened.",
  objectives: [
    "State the distinction crisply",
    "Build an orchestrator with a real fan-out",
    "Say what each does when a worker fails",
    "Explain why the gather node owns the partial-success decision",
    "Choose between them"
  ],
  prerequisites: ["12.2", "11.6", "10.2"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "distinction",
      text: "The crisp distinction",
      sub: "11.3 against 11.6, one level up"
    },
    {
      kind: "compare",
      title: "Who decides, and when",
      caption: "The distinction is crisp, and it decides the call count. A supervisor's total is unknown until the run ends; an orchestrator's is known as soon as the plan exists — which is what makes one budgetable and the other not.",
      columns: [
        {
          title: "supervisor — a router in a loop",
          tone: "warn",
          items: [
            "decides who acts NEXT, one turn at a time",
            "sees everything that has happened so far",
            "can adapt to what a worker just found",
            "call count unknown until it finishes"
          ]
        },
        {
          title: "orchestrator — decides up front",
          tone: "accent",
          items: [
            "decides the whole DECOMPOSITION once",
            "fans the pieces out, often in parallel",
            "cannot react to what a piece discovers",
            "call count known as soon as the plan exists"
          ]
        }
      ],
      t: "diagram",
      id: "dg-12_5-01-0"
    },
    {
      t: "dl",
      items: [
        [
          "supervisor",
          "Decides who acts **next**, one turn at a time, seeing everything so far. A router in a loop (12.2)."
        ],
        [
          "orchestrator",
          "Decides the whole **decomposition** up front, fans the pieces out, gathers the results. Plan-and-execute (11.6) with workers instead of steps."
        ]
      ]
    },
    {
      t: "p",
      text: "And the same thing decides it: whether the decomposition is knowable before starting. If the second piece depends on the first piece's result, a plan is a guess — 11.6's conclusion, with agents in place of steps."
    },
    {
      t: "h2",
      n: "02",
      id: "fanout",
      text: "The orchestrator, with a real fan-out",
      sub: "One superstep"
    },
    {
      kind: "trace",
      title: "Three pieces planned, three workers run, three results gathered",
      caption: "One planning call, then the three pieces run in **one superstep** rather than one after another — which is the orchestrator's actual advantage over a supervisor, and it is structural rather than a tuning win: **a supervisor cannot parallelise, because it decides who works next only after seeing the last result.** The cost model is `1 + N` calls and the latency is one planning call plus the **slowest** worker.",
      left: "stage",
      codeW: 170,
      vars: ["pieces", "results", "supersteps used"],
      steps: [
        { code: "orchestrator", state: ["3", "0", "1"], tone: "accent", note: "1 model call" },
        {
          code: "fan-out",
          state: ["3", "3", "2"],
          changed: [1, 2],
          tone: "good",
          note: "all three at once"
        },
        { code: "gather", state: ["3", "3 gathered", "3"], changed: [1], tone: "good" },
        {
          code: "a supervisor would need",
          state: ["3", "3", "6+"],
          changed: [2],
          tone: "warn",
          note: "2 calls per turn"
        }
      ],
      t: "diagram",
      id: "dg-12_5-02-1"
    },
    {
      t: "code",
      lang: "python",
      title: "Plan, fan out, gather (executed)",
      code: `import operator, time
from typing import Annotated, TypedDict
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Send
from fake import FakeChatModel

class S(TypedDict, total=False):
    task: str
    pieces: list[str]
    results: Annotated[list[str], operator.add]
    report: str

def build(worker, saver=None):
    planner = FakeChatModel(["refund policy; account status; open orders"])
    g = StateGraph(S)
    g.add_node(
        "orchestrate",
        lambda s: {"pieces": planner.invoke(s["task"]).content.split("; ")},
    )
    g.add_node("worker", worker)
    g.add_node(
        "gather",
        lambda s: {
            "report": f"{len(s['results'])} results, {sum(r.startswith('FAILED') for r in s['results'])} failed"
        },
    )
    g.add_edge(START, "orchestrate")
    g.add_conditional_edges(
        "orchestrate",
        lambda s: [Send("worker", {"piece": p}) for p in s["pieces"]],
        ["worker"],
    )
    g.add_edge("worker", "gather")
    return g.compile(checkpointer=saver)

def slow(t):
    time.sleep(0.2)
    return {"results": [f"did: {t['piece']}"]}

start = time.perf_counter()
out = build(slow).invoke({"task": "help the customer"})
print(out["results"], "|", out["report"])
print("three workers of 0.2 s finished together:", time.perf_counter() - start < 0.5)`,
      out: `['did: refund policy', 'did: account status', 'did: open orders'] | 3 results, 0 failed
three workers of 0.2 s finished together: True`,
      caption: "Three workers in **one** superstep (10.2)."
    },
    {
      t: "trace",
      kind: "state",
      title: "All workers in one step",
      caption: "One planning step, one wide step, one gathering step.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 55, label: "START" },
          { id: "orchestrate", x: 182, y: 55, label: "orchestrate" },
          { id: "worker", x: 320, y: 55, label: "worker" },
          { id: "gather", x: 458, y: 55, label: "gather" },
          { id: "__end__", x: 595, y: 55, label: "END" }
        ],
        edges: [
          ["__start__", "orchestrate", "", false],
          ["orchestrate", "worker", "", true],
          ["worker", "gather", "", false],
          ["gather", "__end__", "", false]
        ],
        width: 640,
        height: 110
      },
      runs: [
        {
          label: "all succeed",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["task", null, "help", true], ["results", null, "[]", true]],
              next: ["orchestrate"],
              note: ""
            },
            {
              label: "orchestrate",
              active: ["orchestrate"],
              done: [],
              ups: [["orchestrate", "{pieces: [refund policy, account status, open orders]}"]],
              rows: [
                ["task", "help", "help", false],
                ["results", "[]", "[]", false],
                ["pieces", null, "[refund policy, account status, open orders]", true]
              ],
              next: ["worker"],
              note: "The whole decomposition is decided here."
            },
            {
              label: "worker",
              active: ["worker"],
              done: ["orchestrate"],
              ups: [
                ["worker", "{results: [did: refund policy]}"],
                ["worker", "{results: [did: account status]}"],
                ["worker", "{results: [did: open orders]}"]
              ],
              rows: [
                ["task", "help", "help", false],
                [
                  "pieces",
                  "[refund policy, account status, open orders]",
                  "[refund policy, account status, open orders]",
                  false
                ],
                ["results", "[]", "[did: refund policy, did: account status, did: open orders]", true]
              ],
              next: ["gather"],
              note: "Three workers, one superstep."
            },
            {
              label: "gather",
              active: ["gather"],
              done: ["orchestrate", "worker", "worker", "worker"],
              ups: [["gather", "{report: 3 results, 0 failed}"]],
              rows: [
                ["task", "help", "help", false],
                [
                  "pieces",
                  "[refund policy, account status, open orders]",
                  "[refund policy, account status, open orders]",
                  false
                ],
                [
                  "results",
                  "[did: refund policy, did: account status, did: open orders]",
                  "[did: refund policy, did: account status, did: open orders]",
                  false
                ],
                ["report", null, "3 results, 0 failed", true]
              ],
              next: ["__end__"],
              note: "The only node that can count."
            }
          ]
        },
        {
          label: "one fails",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["task", null, "help", true], ["results", null, "[]", true]],
              next: ["orchestrate"],
              note: ""
            },
            {
              label: "orchestrate",
              active: ["orchestrate"],
              done: [],
              ups: [["orchestrate", "{pieces: [refund policy, account status, open orders]}"]],
              rows: [
                ["task", "help", "help", false],
                ["results", "[]", "[]", false],
                ["pieces", null, "[refund policy, account status, open orders]", true]
              ],
              next: ["worker"],
              note: ""
            },
            {
              label: "worker",
              active: ["worker"],
              done: ["orchestrate"],
              ups: [
                ["worker", "{results: [did: refund policy]}"],
                ["worker", "{results: [FAILED: account status]}"],
                ["worker", "{results: [did: open orders]}"]
              ],
              rows: [
                ["task", "help", "help", false],
                [
                  "pieces",
                  "[refund policy, account status, open orders]",
                  "[refund policy, account status, open orders]",
                  false
                ],
                ["results", "[]", "[did: refund policy, FAILED: account status, did: open orders]", true]
              ],
              next: ["gather"],
              note: "The failed worker returned a marker, so the others are kept."
            },
            {
              label: "gather",
              active: ["gather"],
              done: ["orchestrate", "worker", "worker", "worker"],
              ups: [["gather", "{report: 3 results, 1 failed}"]],
              rows: [
                ["task", "help", "help", false],
                [
                  "pieces",
                  "[refund policy, account status, open orders]",
                  "[refund policy, account status, open orders]",
                  false
                ],
                [
                  "results",
                  "[did: refund policy, FAILED: account status, did: open orders]",
                  "[did: refund policy, FAILED: account status, did: open orders]",
                  false
                ],
                ["report", null, "3 results, 1 failed", true]
              ],
              next: ["__end__"],
              note: "`gather` sees two of three and decides whether that is enough."
            }
          ]
        }
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "Parallelism is the orchestrator's real advantage",
      body: [
        {
          t: "p",
          text: "The latency is the slowest worker rather than the sum. A supervisor cannot do this — it is **sequential by construction**, because it cannot know who acts next until the current worker has finished."
        },
        {
          t: "p",
          text: "So the comparison is not only about predictability. For independent pieces, an orchestrator is faster in wall-clock terms by roughly the piece count, at the same total cost."
        }
      ]
    },
    {
      t: "h2",
      n: "03",
      id: "failure",
      text: "What each does when a worker fails",
      sub: "Sharply different"
    },
    {
      kind: "flow",
      title: "The orchestrator's workers must not raise",
      caption: "A supervisor's recovery is a **normal turn** — it sees the failure in shared state and retries, switches worker or gives up, for one more coordination call and nothing special. An orchestrator has already fanned out. If a worker **raises**, the run stops before `gather`, and the caller gets an exception instead of the two good results. With a checkpointer the finished results are saved, and a resume repeats only the failed worker. But an item that can **never** succeed blocks the batch forever, so workers should report expected failures as results.",
      cols: 3,
      nodes: [
        { id: "s", label: "Supervisor: a normal turn", sub: "retry, switch, give up", tone: "good" },
        {
          id: "o",
          label: "Orchestrator: already fanned out",
          sub: "no turn left to decide in",
          tone: "accent"
        },
        {
          id: "c",
          label: "The worker caught its own failure",
          sub: "['ok: a', 'FAILED: b', 'ok: c']",
          tone: "good"
        },
        { id: "r", label: "Had it raised: the superstep fails", sub: "gather never runs", tone: "crit" },
        {
          id: "n",
          label: "So re-running 20 workers for 1 raise",
          sub: "repeats 19 successful calls",
          tone: "crit"
        }
      ],
      edges: [["s", "o"], ["o", "c"], ["c", "r"], ["r", "n"]],
      t: "diagram",
      id: "dg-12_5-03-2"
    },
    {
      t: "p",
      text: "**A supervisor** sees the failure in the shared state on its next turn and decides what to do — retry, try a different worker, give up. The recovery is a normal turn, costing one more coordination call and needing nothing special."
    },
    {
      t: "p",
      text: "**An orchestrator** has already fanned out. So one worker failing in a batch of three means:"
    },
    {
      t: "code",
      lang: "python",
      title: "One of three fails: marker against exception (executed)",
      code: `ran, broken = [], {"account status"}

def raising(t):
    ran.append(t["piece"])
    if t["piece"] in broken:
        raise ConnectionError("account service is down")
    return {"results": [f"did: {t['piece']}"]}

def marking(t):
    try:
        return raising(t)
    except ConnectionError as e:
        return {"results": [f"FAILED: {t['piece']} ({e})"]}

print("marker:   ", build(marking).invoke({"task": "x"})["report"])

app, t = build(raising, saver=InMemorySaver()), {"configurable": {"thread_id": "1"}}
try:
    app.invoke({"task": "x"}, t)
except ConnectionError as e:
    print("exception:", e)
ran.clear()
broken.clear()  # the service is back
print("resume:   ", app.invoke(None, t)["report"], "| ran again:", ran)`,
      out: `marker:    3 results, 1 failed
exception: account service is down
resume:    3 results, 0 failed | ran again: ['account status', 'open orders']`,
      caption: "With a checkpointer the two finished results were kept, and the resume repeated only the failed worker."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Only because the worker caught its own failure",
      body: [
        {
          t: "p",
          text: "If it had **raised**, the run would have stopped before `gather`. Without a checkpointer the finished results are lost. With one they are saved, and `invoke(None, thread)` runs only the failed worker again. So let a worker raise for failures that may pass, such as a broken connection, and return a marker for failures that will not, such as a broken file."
        },
        {
          t: "p",
          text: "Either way the rule for the workers is part of the design: without a checkpointer and without markers, one bad document in twenty throws away nineteen successful model calls."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "gather",
      text: "The gather node owns the decision",
      sub: "Because only it knows the ratio"
    },
    {
      kind: "flow",
      title: "A worker cannot see either number, so the decision is not its to make",
      caption: "**One failure in three may be fine; three in three is not — and a worker can see neither number, because it does not even know how many siblings it has.** Which is 10.2's fan-out cap argument repeated: the decision needs a view only one node has. So **an orchestrator carries policy in two nodes — the orchestrator bounds the fan-out, the gather node decides what counts as enough — and neither can be pushed down.**",
      cols: 3,
      nodes: [
        { id: "w", label: "A worker knows: itself", sub: "not the sibling count", tone: "warn" },
        {
          id: "g",
          label: "The gather node knows the ratio",
          sub: "successes against failures",
          tone: "good"
        },
        { id: "o", label: "The orchestrator bounds the fan-out", sub: "10.2's cap", tone: "good" },
        { id: "t", label: "Two policy nodes, not one", sub: "and neither is a worker", tone: "violet" },
        {
          id: "p",
          label: "Each decision needs a view only it has",
          sub: "which is why it cannot move",
          tone: "teal"
        }
      ],
      edges: [["w", "g"], ["g", "t"], ["o", "t"], ["t", "p"]],
      t: "diagram",
      id: "dg-12_5-04-3"
    },
    {
      t: "p",
      text: "One failure in three may be fine; three in three is not. A worker can see **neither** number — it does not even know how many siblings it has — so the partial-success decision belongs in the gather node."
    },
    {
      t: "callout",
      kind: "mental",
      title: "The same argument as the fan-out cap",
      body: [
        {
          t: "p",
          text: "10.2 put the worker cap in the node that **builds** the `Send` list, for the same reason: the decision needs a number only that node can see. Here the gather node is the one that can count successes against failures."
        },
        {
          t: "p",
          text: "So an orchestrator has two nodes carrying policy — the orchestrator bounds the fan-out, the gather node decides what counts as enough — and neither decision can be pushed into a worker."
        }
      ]
    },
    { t: "h2", n: "05", id: "choose", text: "Choosing", sub: "Six dimensions" },
    {
      kind: "compare",
      title: "Six dimensions, and two of them decide it",
      caption: "**An orchestrator when the pieces are independent and knowable, because then the parallelism is free and the cost is predictable. A supervisor when the next step depends on the last result, or when you need a decision point between every pair of steps for policy** (12.2). The other four rows follow from those two, and the last row is the one most often forgotten when the parallelism is what attracted you.",
      columns: [
        {
          title: "supervisor",
          tone: "accent",
          items: [
            "decomposition emerges turn by turn",
            "no parallel workers",
            "2 model calls per turn",
            "adapts to a result immediately",
            "a worker failure is a normal turn",
            "policy point: the supervisor, every turn"
          ]
        },
        {
          title: "orchestrator",
          tone: "good",
          items: [
            "decomposition decided up front",
            "parallel workers, in one superstep",
            "1 + N model calls",
            "adapts only by replanning",
            "a worker failure is the gather node's job",
            "policy point: the orchestrator, once"
          ]
        }
      ],
      t: "diagram",
      id: "dg-12_5-05-4"
    },
    {
      t: "table",
      head: ["", "supervisor", "orchestrator"],
      rows: [
        ["decomposition", "emerges turn by turn", "decided up front"],
        ["parallel workers", "no", "**yes** (one superstep)"],
        ["model calls", "2 per turn", "1 + N"],
        ["adapts to a result", "immediately", "only by replanning"],
        ["worker failure", "a normal turn", "the gather node's job"],
        ["policy point", "the supervisor", "the orchestrator, once"]
      ]
    },
    {
      t: "p",
      text: "So: an **orchestrator** when the pieces are independent and knowable, because then the parallelism is free and the cost is predictable. A **supervisor** when the next step depends on the last result, or when you need a decision point between every pair of steps for policy (12.2)."
    },
    {
      t: "callout",
      kind: "good",
      title: "And 11.6's note applies unchanged",
      body: [
        {
          t: "p",
          text: "An orchestrator that always replans has chosen the wrong pattern — it is a supervisor with an expensive planning call bolted to the front of each iteration."
        },
        {
          t: "p",
          text: "Which is why instrumenting the replan count matters: it is the measurement that distinguishes a working orchestrator from a supervisor paying for plans it discards."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Build both and fail a worker",
      difficulty: "advanced",
      minutes: 32,
      body: [
        {
          t: "p",
          text: "Build an orchestrator whose gather node decides: if pieces failed, retry **only those**, once. Then report complete, partial or failed, depending on the share of successes."
        }
      ],
      requirements: [
        "Workers report failures as results",
        "Only failed pieces are repeated, at most once",
        "A limit for *partial* against *failed*",
        "The report names the missing pieces"
      ],
      hint: "Store results in a dictionary by piece, with `operator.or_` as reducer. A retry then overwrites the failure.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# gather decides: enough results, retry the failed pieces once, or report failure
class Batch(TypedDict, total=False):
    pieces: list[str]
    results: Annotated[dict, operator.or_]  # by piece, so a retry replaces the failure
    rounds: Annotated[int, operator.add]
    report: str

flaky = {"b": 1, "c": 99}  # b fails once, c always

def worker(t):
    p = t["piece"]
    if flaky.get(p, 0) > 0:
        flaky[p] -= 1
        return {"results": {p: {"ok": False, "text": "timeout"}}}
    return {"results": {p: {"ok": True, "text": p.upper()}}}

def failed(s):
    return [p for p, r in s["results"].items() if not r["ok"]]

def gather(s):
    total = len(s["pieces"])
    ok = total - len(failed(s))
    verdict = (
        "complete" if ok == total else "partial" if ok / total >= 0.7 else "failed"
    )
    return {"rounds": 1, "report": f"{verdict}: {ok} of {total}, missing {failed(s)}"}

def again(s):
    return (
        [Send("worker", {"piece": p}) for p in failed(s)]
        if failed(s) and s["rounds"] < 2
        else END
    )

g = StateGraph(Batch)
g.add_node("worker", worker)
g.add_node("gather", gather)
g.add_conditional_edges(
    START, lambda s: [Send("worker", {"piece": p}) for p in s["pieces"]], ["worker"]
)
g.add_edge("worker", "gather")
g.add_conditional_edges("gather", again, ["worker", END])
for chunk in g.compile().stream({"pieces": list("abcd")}, stream_mode="updates"):
    print(chunk)`,
        out: `{'worker': {'results': {'a': {'ok': True, 'text': 'A'}}}}
{'worker': {'results': {'b': {'ok': False, 'text': 'timeout'}}}}
{'worker': {'results': {'c': {'ok': False, 'text': 'timeout'}}}}
{'worker': {'results': {'d': {'ok': True, 'text': 'D'}}}}
{'gather': {'rounds': 1, 'report': "failed: 2 of 4, missing ['b', 'c']"}}
{'worker': {'results': {'b': {'ok': True, 'text': 'B'}}}}
{'worker': {'results': {'c': {'ok': False, 'text': 'timeout'}}}}
{'gather': {'rounds': 1, 'report': "partial: 3 of 4, missing ['c']"}}`,
        notes: [
          {
            t: "p",
            text: "A worker cannot know how many siblings failed. `gather` can, so the decision lives there."
          },
          {
            t: "p",
            text: "Results by piece: a successful retry replaces the failure. A list would contain both."
          },
          { t: "p", text: "Only the failed pieces run again, and only once." },
          {
            t: "p",
            text: "An orchestrator fits independent pieces that are known in advance. If the second piece depends on the first result, use a supervisor."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the batch that lost nineteen good results",
      body: [
        {
          t: "p",
          text: "An orchestrator fans out twenty document-summarisation workers. One document is malformed and its worker raises. The whole request fails and all twenty summaries are lost, including the nineteen that completed."
        },
        {
          t: "p",
          text: "The graph had no checkpointer, and an exception in one worker ends the run. The nineteen successful model calls were paid for and discarded. With a checkpointer they would have been saved, but the malformed document would have failed again on every resume."
        },
        {
          t: "p",
          text: "The fix is that a fanned-out worker must never raise: catch inside and return a result-shaped value carrying the error and the item that failed. Then the gather node sees nineteen successes and one failure and decides — which is where the decision belongs, because one failure in twenty may be acceptable while ten in twenty is not, and a worker can see neither ratio. And the retry should be of the one failed item rather than the batch, for the same reason the nineteen were worth keeping."
        }
      ]
    }
  ],
  takeaways: [
    "**A supervisor decides who acts next; an orchestrator decides the whole decomposition up front.**",
    "**Which is 11.3 against 11.6, one level up**, decided by whether the decomposition is knowable.",
    "**The orchestrator's workers ran in one superstep** — latency is the slowest, not the sum.",
    "**A supervisor cannot parallelise** — it is sequential by construction.",
    "**A supervisor sees a worker failure on its next turn** and recovers in a normal turn.",
    "**An orchestrator has already fanned out**, so failure handling is different in kind.",
    "**One worker failed and the other two results survived.**",
    "**But only because the worker returned a failure marker rather than raising.**",
    "**A raise stops the run before the gather node.** The finished results survive only with a checkpointer.",
    "**So a fanned-out worker must never raise** — catch inside and return a result shape.",
    "**The partial-success decision belongs in the gather node**, which can count the ratio.",
    "**A worker does not know how many siblings it has** — the same argument as the fan-out cap.",
    "**An orchestrator for independent, knowable pieces**; a supervisor for dependent steps or policy.",
    "**An orchestrator that always replans has chosen the wrong pattern** — so instrument the replan count."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "What is the crisp difference between a supervisor and an orchestrator?",
        options: [
          "A supervisor uses a stronger model",
          "Turn-by-turn choice versus an upfront plan",
          "An orchestrator has no central coordinator",
          "A supervisor cannot use any tools"
        ],
        answer: 1,
        why: "It is the same distinction as ReAct against plan-and-execute, raised to the agent level, and it is decided by the same question: is the decomposition knowable before starting? A supervisor sees every result before choosing the next actor, so it adapts immediately; an orchestrator commits to a plan and can only adapt by replanning."
      },
      {
        stem: "Why can a supervisor not run its workers in parallel?",
        options: [
          "Shared state prevents concurrent writes",
          "It cannot pick the next worker until one ends",
          "The checkpointer serialises each turn",
          "Workers would each need separate threads"
        ],
        answer: 1,
        why: "Its decision depends on the latest results, so it has to wait for them. An orchestrator decides all the pieces before any worker runs, which is what makes a Send fan-out possible — and that parallelism is its genuine advantage, giving latency equal to the slowest piece rather than the sum, at the same total cost."
      },
      {
        stem: "A fanned-out worker encounters an error. What must it do?",
        options: [
          "Raise, so the orchestrator can retry the batch",
          "Return a result recording the failure",
          "Write the error to the store, return nothing",
          "Retry internally until it finally succeeds"
        ],
        answer: 1,
        why: "An exception in one worker ends the run before the gather node. With a checkpointer the finished results are kept for a resume, without one they are lost. A failure marker works in both cases: the batch completes, and the gather node decides whether nineteen out of twenty is enough."
      },
      {
        stem: "Where does the decision about acceptable partial success belong?",
        options: [
          "In each worker, which knows its own result",
          "In the gather node, which can count them",
          "In the orchestrator, before the fan-out",
          "In the retry policy on the worker node"
        ],
        answer: 1,
        why: "One failure in twenty may be fine and ten in twenty almost certainly is not, and a worker can see neither number — it does not even know how many siblings exist. This is the same reasoning that puts the fan-out cap in the node building the Send list: the decision requires a count only one node has."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Orchestrator against supervisor",
    questions: [
      {
        level: "core",
        q: "Supervisor or orchestrator — how do you choose?",
        strong: "A strong answer asks whether the decomposition is knowable.",
        answer: [
          {
            t: "p",
            text: "By asking whether the decomposition is knowable before starting — which is the same question as ReAct against plan-and-execute, one level up."
          },
          {
            t: "p",
            text: "An orchestrator decides all the pieces up front, so it can fan them out. I built one and the three workers ran in a single superstep, which means the latency is the slowest piece rather than the sum, at the same total cost. A supervisor cannot do that, because it is sequential by construction — it cannot know who acts next until the current worker has finished."
          },
          {
            t: "p",
            text: "So for independent, knowable pieces the orchestrator is strictly better: parallel and with a predictable call count of one plus the piece count."
          },
          {
            t: "p",
            text: "A supervisor is right when the next step depends on the last result, or when I want a decision point between every pair of steps to put policy in — a permission check, a budget check, an approval gate. An orchestrator makes those decisions once, before anything has happened."
          }
        ]
      },
      {
        level: "advanced",
        q: "What changes about failure handling between the two?",
        strong: "A strong answer notes the fan-out has already happened.",
        answer: [
          {
            t: "p",
            text: "For a supervisor, a worker failure is a normal turn. It sees the failure in the shared state on its next turn and decides — retry, try a different worker, give up. One extra coordination call and nothing special is needed."
          },
          {
            t: "p",
            text: "For an orchestrator the fan-out has already happened, so the failure arrives alongside the successes and someone has to reconcile them. I tested one worker failing in a batch of three and the other two results survived — but only because the worker caught its own error and returned a result-shaped value."
          },
          {
            t: "p",
            text: "If it had raised, the run would have stopped before the gather step. With a checkpointer the finished siblings are saved and a resume runs only the failed one, which is right for a broken connection. For an input that can never work, resuming fails again every time, so there the worker returns a marker and the gather node decides."
          },
          {
            t: "p",
            text: "So a fanned-out worker must never raise. Catch inside, return the error and the item that failed, and let the gather node decide."
          },
          {
            t: "p",
            text: "And the decision belongs there specifically because only the gather node can count the ratio. One failure in twenty may be acceptable and ten almost certainly is not — and a worker can see neither number, since it does not know how many siblings it has. Same reasoning as putting the fan-out cap in the node that builds the Send list."
          }
        ]
      },
      {
        level: "core",
        q: "Could you use both an orchestrator and a supervisor in one system?",
        strong: "A strong answer composes them at different levels.",
        answer: [
          {
            t: "p",
            text: "Yes, and the natural composition is an orchestrator at the top with supervisors inside, or the reverse — chosen by where the predictable decomposition sits."
          },
          {
            t: "p",
            text: "The common useful shape is an orchestrator that splits a task into independent pieces and fans them out, where each piece is handled by something that may itself need turn-by-turn decisions. So the top level gets parallelism and a predictable call count, and each piece gets adaptability."
          },
          {
            t: "p",
            text: "The reverse also happens: a supervisor that, on one of its turns, delegates to an orchestrator because that particular subtask decomposes cleanly. A research step that needs six independent lookups is an orchestrator inside one supervisor turn."
          },
          {
            t: "p",
            text: "What I would be careful about is the cost compounding. Each level adds a coordination call per unit of work, so an orchestrator over supervisors over workers is paying at two levels before anything happens — and the opacity compounds the same way, since each level's decisions are one superstep of the level above."
          },
          {
            t: "p",
            text: "And partial failure needs deciding at each level. The orchestrator's gather node owns the ratio question for its fan-out; a supervisor inside a piece handles its own worker failures as normal turns. Those are different mechanisms and both have to exist."
          }
        ]
      }
    ]
  }
});
