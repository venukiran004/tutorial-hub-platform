EC.receiveLesson({
  id: "10.8",
  lede: "The functional API writes the control flow as ordinary Python — `@task` for the steps, `@entrypoint` for the whole — with no schema, no nodes and no edges. The headline benefit is that a task's result is **checkpointed**, so a completed task is replayed rather than recomputed. And the measurement puts a sharp condition on that: resuming with `invoke(None, cfg)` ran the earlier task **once** across both calls, while re-invoking with input on the same thread ran it **twice**. So the replay guarantee is a property of **how you call it**, not of `@task` alone — the same `invoke(None)` against `invoke(input)` distinction as 9.8's static breakpoint, and an easy mistake because both calls succeed.",
  objectives: [
    "Write a pipeline with @task and @entrypoint",
    "Show that a completed task is replayed on resume",
    "Show that re-invoking with input does not replay",
    "State how the side-effect rule differs from the graph API",
    "Say what the functional API gives up"
  ],
  prerequisites: ["9.7", "9.9"],
  blocks: [
    {
      t: "h2",
      n: "01",
      id: "same",
      text: "The same work, as functions",
      sub: "No schema, no nodes, no edges"
    },
    {
      kind: "trace",
      title: "The control flow is the Python",
      caption: "`double(5).result()` then `add_ten(10).result()` gives **20** — and there is no schema, no node and no edge anywhere in it. **`.result()` is doing real work: a task call returns a future, so the control flow is sequential only because you awaited it there.** Two tasks called before either `.result()` run concurrently, which is how the functional API expresses 8.3's fan-out without declaring one.",
      left: "the entrypoint body",
      codeW: 210,
      vars: ["a", "b"],
      steps: [
        { code: "pipeline.invoke(5, cfg)", state: ["-", "-"], tone: "accent" },
        { code: "a = double(n).result()", state: ["10", "-"], changed: [0], tone: "good" },
        { code: "b = add_ten(a).result()", state: ["10", "20"], changed: [1], tone: "good" },
        {
          code: "schema, nodes, edges",
          state: ["none", "none"],
          tone: "violet",
          note: ".result() awaits a future"
        }
      ],
      t: "diagram",
      id: "dg-10_8-01-1"
    },
    {
      t: "code",
      lang: "python",
      title: "@task and @entrypoint (executed)",
      code: `from langgraph.checkpoint.memory import InMemorySaver
from langgraph.func import entrypoint, task
from langgraph.types import Command, interrupt

@task
def double(n: int) -> int:
    return n * 2

@task
def add_ten(n: int) -> int:
    return n + 10

@entrypoint(checkpointer=InMemorySaver())
def pipeline(n: int) -> int:
    a = double(n).result()  # calling a task returns a future
    return add_ten(a).result()

def thread(id):
    return {"configurable": {"thread_id": id}}

print(pipeline.invoke(5, thread("1")))`,
      out: "20",
      caption: "The control flow is the Python."
    },
    { t: "h2", n: "02", id: "replay", text: "A completed task is replayed", sub: "On resume" },
    {
      kind: "trace",
      title: "step_a ran once across both calls",
      caption: "The first call fails inside `step_b`; resuming with `invoke(None, cfg)` returns **20** with **`step_a` still at one execution.** Its result was read from the checkpoint, and **only the failed task ran again**. The graph API gives the same guarantee for finished **nodes**. The difference is the size of the unit: inside a node everything runs again from the top, and tasks cut that work into pieces that are saved one by one.",
      left: "call",
      codeW: 200,
      vars: ["step_a ran", "step_b ran"],
      steps: [
        { code: "first invoke", state: ["1", "1"], tone: "crit", note: "RuntimeError: fail once" },
        { code: "invoke(None, cfg)", state: ["1", "2"], changed: [1], tone: "good", note: "-> 20" },
        { code: "so step_a", state: ["replayed from cache", "re-ran"], tone: "violet" }
      ],
      t: "diagram",
      id: "dg-10_8-02-2"
    },
    {
      t: "code",
      lang: "python",
      title: "step_b fails, then the thread is resumed (executed)",
      code: `def make():
    ran = {"a": 0, "b": 0}

    @task
    def step_a(n):
        ran["a"] += 1
        return n * 2

    @task
    def step_b(n):
        ran["b"] += 1
        if ran["b"] == 1:
            raise ConnectionError("fail once")
        return n + 10

    @entrypoint(checkpointer=InMemorySaver())
    def flow(n):
        return step_b(step_a(n).result()).result()

    return flow, ran

def fail_then(second_input):
    flow, ran = make()
    try:
        flow.invoke(5, thread("x"))
    except ConnectionError as e:
        print("first call:", e, ran)
    print(f"invoke({second_input}):", flow.invoke(second_input, thread("x")), ran)

fail_then(None)`,
      out: `first call: fail once {'a': 1, 'b': 1}
invoke(None): 20 {'a': 1, 'b': 2}`,
      caption: "`step_a` ran **once** across both calls."
    },
    {
      t: "p",
      text: "Its result was read from the checkpoint rather than recomputed, and only the failed task re-ran. In the graph API a finished **node** is treated the same way. What runs again from the top is the one node that failed or paused (9.7, 10.4). So the gain is a smaller unit: several saved steps inside one function. Tasks can also be used inside a node."
    },
    {
      t: "h2",
      n: "03",
      id: "callform",
      text: "And the call form decides it",
      sub: "invoke(None) against invoke(input)"
    },
    {
      kind: "matrix",
      title: "The call form decides whether you replay",
      caption: "My own expectation was wrong here. `invoke(input, cfg)` starts a **new run** on the same thread — the step counter reached 2. Only `invoke(None, cfg)` replays from the checkpoint, where completed tasks are returned from cache rather than re-executed.",
      cols: ["what it does", "step_a ran"],
      rows: ["invoke(input, cfg)", "invoke(None, cfg)"],
      cells: [
        [{ text: "starts a NEW run", tone: "crit" }, { text: "twice", tone: "crit" }],
        [{ text: "replays from the checkpoint", tone: "good" }, { text: "once — cached", tone: "good" }]
      ],
      t: "diagram",
      id: "dg-10_8-03-0"
    },
    {
      t: "code",
      lang: "python",
      title: "The same failure, second call passes input again (executed)",
      code: "fail_then(5)",
      out: `first call: fail once {'a': 1, 'b': 1}
invoke(5): 20 {'a': 2, 'b': 2}`,
      caption: "`step_a` ran **twice**."
    },
    {
      t: "callout",
      kind: "trap",
      title: "Passing input starts a new run; passing None resumes",
      body: [
        {
          t: "p",
          text: "So the replay guarantee is a property of how you call it, not of `@task` alone. That is exactly 9.8's distinction for static breakpoints — `invoke(None)` continues, `invoke(input)` begins."
        },
        {
          t: "p",
          text: "And it is an easy mistake because **both calls succeed**. Only the second quietly does the work twice, so if a task has a side effect the two forms differ by whether it happens again — with no error either way."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "Parallel tasks, and a pause (executed)",
      code: `import time

@task
def fetch(name):
    time.sleep(0.2)
    return f"{name}: ok"

@entrypoint(checkpointer=InMemorySaver())
def report(names):
    futures = [fetch(n) for n in names]  # started together
    results = [f.result() for f in futures]  # collected in this order
    decision = interrupt({"publish?": results})
    return f"{decision}: {results}"

start = time.perf_counter()
out = report.invoke(["a", "b", "c"], thread("r"))
print(
    f"three fetches of 0.2 s took {'less' if time.perf_counter() - start < .5 else 'more'} than 0.5 s"
)
print("question:", out["__interrupt__"][0].value)
start = time.perf_counter()
print(report.invoke(Command(resume="published"), thread("r")))
print("resume repeated the fetches:", time.perf_counter() - start > 0.15)`,
      out: `three fetches of 0.2 s took less than 0.5 s
question: {'publish?': ['a: ok', 'b: ok', 'c: ok']}
published: ['a: ok', 'b: ok', 'c: ok']
resume repeated the fetches: False`,
      caption: "The entrypoint runs again from its first line after the pause, and the finished tasks return their saved results at once."
    },
    {
      t: "h2",
      n: "04",
      id: "sideeffects",
      text: "So the side-effect rule is different",
      sub: "And this is the reason to reach for it"
    },
    {
      kind: "flow",
      title: "Exactly-once per task, under two conditions",
      caption: "Wrapping the effectful call in a `@task` means a resume will not repeat it — **9.9's replayed payment is the failure this prevents**, and it is the reason to reach for the functional API at all. **Two conditions**: the resume has to be `invoke(None)` per §03, and **the result must be serialisable, because that is what gets checkpointed** — a task returning a database connection or an open file handle is not a task.",
      cols: 3,
      nodes: [
        { id: "t", label: "Wrap the effect in a @task", sub: "the unit of replay", tone: "violet" },
        { id: "o", label: "A resume will not repeat it", sub: "9.9's replayed payment", tone: "good" },
        { id: "c1", label: "Condition: resume with invoke(None)", sub: "section 03", tone: "warn" },
        {
          id: "c2",
          label: "Condition: the result serialises",
          sub: "it is what gets checkpointed",
          tone: "warn"
        },
        {
          id: "n",
          label: "So a live connection is not a task result",
          sub: "nor an open file handle",
          tone: "crit"
        }
      ],
      edges: [["t", "o"], ["o", "c1"], ["o", "c2"], ["c2", "n"]],
      t: "diagram",
      id: "dg-10_8-04-3"
    },
    {
      t: "table",
      head: ["", "unit of replay", "side effects on resume"],
      rows: [
        [
          "graph API",
          "the **node**, from the top",
          "in finished nodes: not repeated; in the failed or paused node: repeated"
        ],
        ["functional", "the **task**, from its checkpoint", "do **not** happen again"]
      ]
    },
    {
      t: "callout",
      kind: "good",
      title: "@task is the natural unit for “do this exactly once”",
      body: [
        {
          t: "p",
          text: "Wrap the effectful call in a task and a resume will not repeat it once it has finished. One gap remains in both APIs: if the process dies **after** the payment and **before** the result is saved, the resume pays again. So a task reduces the repeats, and only an idempotency key (9.9) removes them."
        },
        {
          t: "p",
          text: "Two conditions. The resume has to be `invoke(None)`, per the section above. And the result must be **serialisable**, because that is what gets checkpointed — a task returning a database connection or an open file handle is not a task."
        }
      ]
    },
    { t: "h2", n: "05", id: "giveup", text: "What you give up", sub: "The structure was the tooling" },
    {
      kind: "flow",
      title: "Four tools go, and interrupt() stays — for a reason",
      caption: "8.6 established that a graph's structure is **data**, and the tooling reads that data. With no structure there is nothing to draw, no node name to break on, and no node to attribute an update to; **a conditional edge becomes an `if`, so routing is no longer inspectable without reading the code.** `interrupt()` survives because it is a **function call rather than a structural feature** — 9.7's framing of it as a call that spans a restart.",
      cols: 3,
      nodes: [
        { id: "s", label: "No structure to read", sub: "8.6: the structure was data", tone: "accent" },
        { id: "d", label: "No graph to draw (8.9)", sub: "gone", tone: "crit" },
        { id: "b", label: "No node name to break on (9.8)", sub: "gone", tone: "crit" },
        { id: "u", label: "updates mode becomes a call stack", sub: "gone (10.3)", tone: "crit" },
        { id: "r", label: "Routing is an if statement", sub: "not inspectable", tone: "crit" },
        { id: "i", label: "interrupt() still works", sub: "a call, not a structure", tone: "good" }
      ],
      edges: [["s", "d"], ["s", "b"], ["s", "u"], ["s", "r"], ["i", "s"]],
      t: "diagram",
      id: "dg-10_8-05-4"
    },
    {
      t: "p",
      text: "8.6 established that a graph's structure is **data**, and that is what the tooling reads. With the functional API there is no structure to read:"
    },
    {
      t: "ul",
      items: [
        "**draw the graph** (8.9) — there is no graph to draw",
        "**`interrupt_before` on a node name** (9.8) — there are no nodes",
        "**inspect which node produced which update** (10.3's `updates` mode) — it is a call stack",
        "a conditional edge is an `if` statement, so **routing is not inspectable** without reading the code"
      ]
    },
    {
      t: "p",
      text: "`interrupt()` still works, because that is a function call rather than a structural feature — which is consistent with 9.7's framing of it as a call that spans a restart."
    },
    {
      t: "h2",
      n: "06",
      id: "choose",
      text: "Choosing",
      sub: "A legibility decision, not a capability one"
    },
    {
      kind: "flow",
      title: "Two front ends over one runtime, so this is a legibility decision",
      caption: "Both compile to the same Pregel runtime, which means **nothing here is a capability argument — the question is whether the structure is worth declaring.** For an agent loop it plainly is: the two-nodes-and-a-cycle shape **is** the design, and 9.1 showed every production requirement attaching to a specific node or edge. For a five-step sequence with one retryable call, a schema and four edges restate what `a(); b(); c()` already says.",
      cols: 3,
      nodes: [
        {
          id: "o",
          label: "One Pregel runtime, two front ends",
          sub: "not a capability question",
          tone: "violet"
        },
        { id: "q", label: "Is the structure worth declaring?", sub: "the actual question", tone: "violet" },
        { id: "a", label: "An agent loop: yes", sub: "the shape is the design", tone: "good" },
        { id: "r", label: "9.1: requirements attach to nodes", sub: "and to edges", tone: "good" },
        {
          id: "p",
          label: "A 5-step sequence: ceremony",
          sub: "a(); b(); c() already says it",
          tone: "accent"
        }
      ],
      edges: [["o", "q"], ["q", "a"], ["a", "r"], ["q", "p"]],
      t: "diagram",
      id: "dg-10_8-06-5"
    },
    {
      t: "table",
      head: ["functional when", "graph when"],
      rows: [
        [
          "the control flow is sequential or simply branching",
          "the topology matters and should be inspectable"
        ],
        ["you want exactly-once semantics per step", "you need static breakpoints on named nodes"],
        [
          "the team reads Python more readily than a graph definition",
          "the shape **is** the design, as in an agent loop"
        ]
      ]
    },
    {
      t: "callout",
      kind: "mental",
      title: "Two APIs over one runtime",
      body: [
        {
          t: "p",
          text: "These are two front ends to the same Pregel runtime, so this is a legibility and tooling decision rather than a capability one. The question is whether the structure is worth declaring."
        },
        {
          t: "p",
          text: "For an agent loop it clearly is — the two-nodes-and-a-cycle shape is the design, and 9.1 showed every production requirement attaching to a specific node or edge. For a five-step sequential pipeline with one retryable external call, declaring a schema and four edges to express what `a(); b(); c()` already says is ceremony."
        }
      ]
    },
    {
      t: "exercise",
      kind: "build",
      title: "Write a pipeline both ways",
      difficulty: "advanced",
      minutes: 30,
      body: [
        {
          t: "p",
          text: "Write a job with two effects, a charge and a mail, where the mail fails once. Build it with tasks, with an entrypoint **without** tasks, and as a graph. Resume each one with `invoke(None)` and count the charges."
        }
      ],
      requirements: [
        "Count how often each effect happened",
        "Show one version that charges twice, and say why",
        "Compare the unit of replay in both APIs",
        "Say when you would use which API"
      ],
      hint: "Only results of `@task` functions are saved. Plain calls in the entrypoint are ordinary code.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `# the same job both ways, with the number of times each side effect happened
import operator
from typing import Annotated, TypedDict
from langgraph.graph import START, StateGraph

def scenario(name, build):
    log, fail = [], [True]

    def charge(x):
        log.append("charge")
        return x

    def mail(x):
        if fail.pop() if fail else False:
            raise ConnectionError("mail is down")
        log.append("mail")
        return x

    app = build(charge, mail)
    try:
        app.invoke(5 if name != "graph" else {"n": 5}, thread("s"))
    except ConnectionError:
        pass
    app.invoke(None, thread("s"))
    print(f"{name:22} {log}")

def functional(charge, mail):
    c, m = task(charge), task(mail)

    @entrypoint(checkpointer=InMemorySaver())
    def flow(n):
        return m(c(n).result()).result()

    return flow

def careless(charge, mail):  # effects directly in the entrypoint
    @entrypoint(checkpointer=InMemorySaver())
    def flow(n):
        return mail(charge(n))

    return flow

class S(TypedDict):
    n: int

def graph(charge, mail):
    g = StateGraph(S).add_sequence(
        [
            ("charge", lambda s: {"n": charge(s["n"])}),
            ("mail", lambda s: {"n": mail(s["n"])}),
        ]
    )
    return g.add_edge(START, "charge").compile(checkpointer=InMemorySaver())

for name, build in {
    "functional, tasks": functional,
    "functional, no tasks": careless,
    "graph": graph,
}.items():
    scenario(name, build)`,
        out: `functional, tasks      ['charge', 'mail']
functional, no tasks   ['charge', 'charge', 'mail']
graph                  ['charge', 'mail']`,
        notes: [
          { t: "p", text: "With tasks, and with one node per effect, the charge happens once." },
          {
            t: "p",
            text: "Without `@task` the code in the entrypoint runs again from the top, and the customer pays twice."
          },
          {
            t: "p",
            text: "Passing the input again instead of `None` starts a new run in all three versions."
          },
          {
            t: "p",
            text: "Results of tasks must be serialisable, because they are saved. A database connection cannot be one."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the resume that ran the charge again",
      body: [
        {
          t: "p",
          text: "A team moves an order pipeline to the functional API specifically for exactly-once semantics, wrapping the payment call in a `@task`. A run fails at the notification step. The retry handler calls `flow.invoke(order, cfg)` with the original input, and the customer is charged twice."
        },
        {
          t: "p",
          text: "Passing input starts a new run on that thread rather than resuming the pending one, so no task was replayed — including the payment. The guarantee they moved for is real and it is conditional on the call form, and both forms return successfully."
        },
        {
          t: "p",
          text: "The fix is `invoke(None, cfg)` in the retry path. The habit worth adopting is to make the two call sites structurally distinct — a `start(order)` function and a `resume(thread_id)` function, so no caller is choosing between two arguments to the same call. That is the same lesson as 9.8's static breakpoint, where `invoke(None)` continues and `invoke(input)` begins: when a single function means two things depending on an argument, name them separately."
        }
      ]
    }
  ],
  takeaways: [
    "**`@task` and `@entrypoint` write the control flow as ordinary Python** — no schema, nodes or edges.",
    "**A completed task is replayed on resume**, not recomputed — `step_a` ran once across two calls.",
    "**In the graph API the unit is the node, here it is the task**: finished units are never repeated on a resume.",
    "**But `invoke(input, cfg)` starts a NEW run** and ran the same task twice.",
    "**So the replay guarantee is a property of how you call it**, not of `@task` alone.",
    "**Same distinction as 9.8's static breakpoint**: `invoke(None)` continues, `invoke(input)` begins.",
    "**And both calls succeed**, so only one of them quietly does the work twice.",
    "**`@task` is the natural unit for ‘do this exactly once’.**",
    "**Two conditions**: the resume must be `invoke(None)`, and the result must be serialisable.",
    "**So a task returning a connection or a file handle is not a task.**",
    "**What you give up is the structure**, which was what the tooling read (8.6).",
    "**No drawing, no `interrupt_before` by node name, no per-node update inspection.**",
    "**`interrupt()` still works**, being a function call rather than a structural feature.",
    "**Two APIs over one runtime** — a legibility decision, not a capability one.",
    "**Make start and resume structurally distinct functions**, so no caller chooses between arguments."
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "A task completed, a later task failed, and the thread is resumed with invoke(None). What happens to the first task?",
        options: [
          "It re-executes, as a graph node would",
          "It is replayed from the checkpoint",
          "It re-runs with side effects suppressed",
          "The whole entrypoint restarts"
        ],
        answer: 1,
        why: "A task's result is checkpointed, so on resume the completed task is not recomputed and only the failed one runs again. The graph API treats finished nodes in the same way, but inside the failed node everything runs again. Tasks make the saved unit smaller. An idempotency key is still needed for a crash between the effect and the save."
      },
      {
        stem: "Why did the same pipeline run its first task twice in another test?",
        options: [
          "The checkpointer was not attached",
          "Passing input started a new run instead",
          "The task's result was not serialisable",
          "The thread_id differed between calls"
        ],
        answer: 1,
        why: "invoke(None, cfg) resumes and replays completed tasks; invoke(input, cfg) begins a fresh run. So the exactly-once guarantee depends on the call form as much as on the decorator. Both calls succeed, which is what makes it dangerous: only one of them repeats the work, with no error to indicate which."
      },
      {
        stem: "What does the functional API give up relative to the graph API?",
        options: [
          "Checkpointing and interrupts on tasks",
          "The structure: drawing and per-node hooks",
          "Retries and timeouts on each task",
          "Access to the store and to streaming"
        ],
        answer: 1,
        why: "A graph's structure is data, and that data is what the tooling reads. Without nodes and edges there is nothing to draw, no node name for a static breakpoint to reference, and the execution is a call stack rather than a sequence of named contributions. interrupt() still works because it is a function call rather than a structural feature."
      },
      {
        stem: "A retry handler calls flow.invoke(order, cfg) after a failure and a payment is taken twice. What is the fix?",
        options: [
          "Make the payment idempotent; leave the call",
          "Resume with invoke(None, cfg), named separately",
          "Attach a retry policy to the payment task",
          "Move the payment into the entrypoint itself"
        ],
        answer: 1,
        why: "Passing input started a new run, so nothing was replayed including the completed payment. invoke(None) resumes. The structural improvement is to expose start(order) and resume(thread_id) as distinct functions, so a caller is never choosing between two meanings of one call based on an argument — the same hazard as invoke(None) versus invoke(input) for static breakpoints."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "The functional API",
    questions: [
      {
        level: "core",
        q: "When would you use the functional API over the graph API?",
        strong: "A strong answer leads with exactly-once and knows the trade.",
        answer: [
          {
            t: "p",
            text: "When I want exactly-once semantics per step, or when the control flow is genuinely sequential and declaring a graph would be ceremony."
          },
          {
            t: "p",
            text: "The finer unit of replay is the real draw. In the graph API finished nodes are not repeated, but the node that failed or paused runs again from the top, so anything before the failure point happens again. In the functional API each task is saved on its own, and a completed task is replayed from its checkpoint rather than recomputed. Neither gives exactly-once if the process dies between the effect and the save, so payments still get an idempotency key."
          },
          {
            t: "p",
            text: "What I would give up is the structure, and the structure is what the tooling reads. No graph to draw, no node names for static breakpoints, and the execution is a call stack rather than a sequence of named node contributions. interrupt() still works, since that is a function call rather than a structural feature."
          },
          {
            t: "p",
            text: "So for an agent loop I would stay with the graph API, because the two-nodes-and-a-cycle shape is the design and every production change attaches to a specific node or edge. For a five-step pipeline with one retryable external call, the functional API says what the code already says."
          }
        ]
      },
      {
        level: "advanced",
        q: "What is the catch with the functional API's replay guarantee?",
        strong: "A strong answer names the call form and makes it structural.",
        answer: [
          {
            t: "p",
            text: "It depends on how you call it, not just on the decorator — and both call forms succeed, so the difference is invisible unless you are counting executions."
          },
          {
            t: "p",
            text: "I measured it: with a task that completed and a later one that failed, resuming with invoke(None, cfg) ran the first task once across both calls. Re-invoking with the original input on the same thread ran it twice. Passing input starts a new run; passing None resumes the pending one."
          },
          {
            t: "p",
            text: "So a retry handler that re-submits the original request gets no replay at all — including for the payment task someone moved to this API specifically to protect. That is the failure, and nothing raises."
          },
          {
            t: "p",
            text: "The fix in the moment is invoke(None). The fix I would actually ship is to make the two call sites structurally distinct: a start(order) function and a resume(thread_id) function, so no caller is picking between two meanings of one call based on an argument."
          },
          {
            t: "p",
            text: "It is the same hazard as static breakpoints, where invoke(None) continues and invoke(input) begins. When one function means two things depending on an argument, I would rather give them two names than rely on everyone remembering."
          },
          {
            t: "p",
            text: "The other condition is that a task's result has to be serialisable, since that is what gets checkpointed — so a task returning a connection or an open handle is not a task."
          }
        ]
      },
      {
        level: "core",
        q: "Would you mix the graph and functional APIs in one system?",
        strong: "A strong answer picks per component rather than per codebase.",
        answer: [
          {
            t: "p",
            text: "Yes, per component rather than per codebase, since they are two front ends to the same runtime — so this is a legibility choice and not an architectural commitment."
          },
          {
            t: "p",
            text: "The agent loop stays a graph. The two-nodes-and-a-cycle shape is the design, every production requirement attaches to a specific node or edge, and I want the drawing and the node-named breakpoints."
          },
          {
            t: "p",
            text: "A sequential pipeline with several effectful steps is where I would reach for the functional API — an ingestion job, an order workflow. The control flow is ordinary Python and each task is saved on its own, so a completed task is not recomputed on resume. With the graph API I would need one node per effect to get the same."
          },
          {
            t: "p",
            text: "What I would be careful about is the seam. Mixing them means two mental models in one repository, and someone reading the functional half will reach for the graph tooling — drawing it, setting interrupt_before — and find nothing there."
          },
          {
            t: "p",
            text: "So I would keep the boundary at a module level with a comment saying which API and why, rather than interleaving them. And I would make the start and resume paths separately named functions in the functional half, because invoke(None) versus invoke(input) silently decides whether anything replays."
          }
        ]
      }
    ]
  }
});
