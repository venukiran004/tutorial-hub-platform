EC.receiveLesson({
  id: "9.4",
  lede: "A two-node graph run once wrote **four checkpoints** — one per superstep, plus two for the input — and each one carries a `next` field, which is what makes a checkpoint a **program counter** rather than just data. What a large value in the state costs depends on the saver, and this lesson measures it on three real ones: SQLite writes the whole state again in every checkpoint, PostgreSQL and the in-memory saver write a value again only **when it changes**. And the mistake the API invites is quiet: a `thread_id` passed to a graph compiled **without** a checkpointer is accepted and ignored, so a graph that looks conversational remembers nothing.",
  objectives: [
    "Determine what a checkpointer writes and when",
    "Explain why a checkpoint is a program counter",
    "Measure what a large state key costs in three savers",
    "Say what survives a restart for each saver",
    "Recognise the missing-checkpointer failure"
  ],
  prerequisites: ["8.6", "8.4"],
  blocks: [
    { t: "h2", n: "01", id: "when", text: "One checkpoint per superstep", sub: "Not one per run" },
    {
      kind: "cells",
      title: "A two-node run wrote four checkpoints",
      caption: "One per superstep, plus the input. Each carries a `next` field, which is what makes a checkpoint a **program counter** rather than just data — and the cost is 8.4's warning with a storage bill attached, because each one holds the whole state.",
      items: ["input", "after a", "after b", "done"],
      highlight: [0, 3],
      tone: "accent",
      negative: false,
      label: "next = ('a',) · ('b',) · () — the program counter",
      t: "diagram",
      id: "dg-9_4-01-0"
    },
    {
      t: "code",
      lang: "python",
      title: "A two-node graph, run once (executed)",
      code: `import operator, os, sqlite3
from typing import Annotated, TypedDict
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.checkpoint.postgres import PostgresSaver
from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.graph import START, StateGraph

class S(TypedDict, total=False):
    n: int
    blob: str
    trace: Annotated[list[str], operator.add]

g = StateGraph(S)
g.add_node("a", lambda state: {"n": state["n"] * 2, "trace": ["a"]})
g.add_node("b", lambda state: {"n": state["n"] * 10, "trace": ["b"]})
g.add_edge(START, "a")
g.add_edge("a", "b")

app = g.compile(checkpointer=InMemorySaver())
t1 = {"configurable": {"thread_id": "t1"}}
print("final:", app.invoke({"n": 1, "trace": []}, t1))
for c in app.get_state_history(t1):
    print(
        f"step={c.metadata['step']:>2}  source={c.metadata['source']:5}  next={str(c.next):15} {c.values}"
    )`,
      out: `final: {'n': 20, 'trace': ['a', 'b']}
step= 2  source=loop   next=()              {'n': 20, 'trace': ['a', 'b']}
step= 1  source=loop   next=('b',)          {'n': 2, 'trace': ['a']}
step= 0  source=loop   next=('a',)          {'n': 1, 'trace': []}
step=-1  source=input  next=('__start__',)  {'trace': []}`,
      caption: "Newest first. Each records the state **after** that step and what would run next."
    },
    {
      t: "trace",
      kind: "state",
      title: "The run and its checkpoints",
      caption: "Every frame below is one checkpoint. The last choice sends a second message to the same thread.",
      graph: {
        nodes: [
          { id: "__start__", x: 45, y: 55, label: "START" },
          { id: "a", x: 228, y: 55, label: "a" },
          { id: "b", x: 412, y: 55, label: "b" },
          { id: "__end__", x: 595, y: 55, label: "END" }
        ],
        edges: [["__start__", "a", "", false], ["a", "b", "", false], ["b", "__end__", "", false]],
        width: 640,
        height: 110
      },
      runs: [
        {
          label: "a new thread",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["n", null, "1", true], ["trace", null, "[]", true]],
              next: ["a"],
              note: "Checkpoint with `next = a`. The input is saved before any node runs."
            },
            {
              label: "a",
              active: ["a"],
              done: [],
              ups: [["a", "{n: 2, trace: [a]}"]],
              rows: [["n", "1", "2", true], ["trace", "[]", "[a]", true]],
              next: ["b"],
              note: "`a` has finished, and the checkpoint says `next = b`. If the process dies now, the run continues here."
            },
            {
              label: "b",
              active: ["b"],
              done: ["a"],
              ups: [["b", "{n: 20, trace: [b]}"]],
              rows: [["n", "2", "20", true], ["trace", "[a]", "[a, b]", true]],
              next: ["__end__"],
              note: "`next` is empty: the run is complete."
            }
          ]
        },
        {
          label: "two runs, one thread",
          frames: [
            {
              label: "input",
              active: ["__start__"],
              done: [],
              ups: [],
              rows: [["n", null, "1", true], ["trace", null, "[]", true]],
              next: ["a"],
              note: ""
            },
            {
              label: "a",
              active: ["a"],
              done: [],
              ups: [["a", "{n: 2, trace: [a]}"]],
              rows: [["n", "1", "2", true], ["trace", "[]", "[a]", true]],
              next: ["b"],
              note: ""
            },
            {
              label: "b",
              active: ["b"],
              done: ["a"],
              ups: [["b", "{n: 20, trace: [b]}"]],
              rows: [["n", "2", "20", true], ["trace", "[a]", "[a, b]", true]],
              next: ["__start__"],
              note: ""
            },
            {
              label: "input",
              active: ["__start__"],
              done: ["a", "b"],
              ups: [],
              rows: [["n", "20", "7", true], ["trace", "[a, b]", "[a, b]", false]],
              next: ["a"],
              note: "Second call, same thread. `n` is replaced by the new input, and `trace` still holds the first run."
            },
            {
              label: "a",
              active: ["a"],
              done: ["a", "b"],
              ups: [["a", "{n: 14, trace: [a]}"]],
              rows: [["n", "7", "14", true], ["trace", "[a, b]", "[a, b, a]", true]],
              next: ["b"],
              note: ""
            },
            {
              label: "b",
              active: ["b"],
              done: ["a", "b"],
              ups: [["b", "{n: 140, trace: [b]}"]],
              rows: [["n", "14", "140", true], ["trace", "[a, b, a]", "[a, b, a, b]", true]],
              next: ["__end__"],
              note: ""
            }
          ]
        }
      ]
    },
    {
      t: "callout",
      kind: "insight",
      title: "A checkpoint is a program counter",
      body: [
        {
          t: "p",
          text: "The `next` field is what makes resumption possible. A checkpoint is not a snapshot of data — it is a snapshot of data **plus the position in the graph**, which is why 9.7 can pause mid-run and 9.9 can fork from an earlier step."
        },
        {
          t: "p",
          text: "Note the `step=-1` entry: the input state before any node ran. So a two-node graph produces four checkpoints, not two, and the count is supersteps plus the input plus the terminal state."
        }
      ]
    },
    {
      t: "h2",
      n: "02",
      id: "cost",
      text: "What is stored, and how often",
      sub: "8.4's warning, quantified"
    },
    {
      t: "code",
      lang: "python",
      title: "An 8 KB value that nobody changes (executed)",
      code: `def size_sqlite(blob, steps=1):
    db = sqlite3.connect(":memory:", check_same_thread=False)
    app = g.compile(checkpointer=SqliteSaver(db))
    for _ in range(steps):  # every call adds two supersteps to the thread
        app.invoke({"n": 1, "trace": []} | ({"blob": blob} if _ == 0 else {}), t1)
    return db.execute("select sum(length(checkpoint)) from checkpoints").fetchone()[0]

def size_postgres(blob, steps=1):
    with PostgresSaver.from_conn_string(os.environ["DATABASE_URL"]) as saver:
        saver.setup()
        saver.delete_thread("t1")
        app = g.compile(checkpointer=saver)
        for _ in range(steps):
            app.invoke({"n": 1, "trace": []} | ({"blob": blob} if _ == 0 else {}), t1)
        q = "select sum(octet_length(blob)) as n from checkpoint_blobs where thread_id = 't1'"
        return int(saver.conn.execute(q).fetchone()["n"])

for steps in (1, 10):
    for name, size in (("SQLite", size_sqlite), ("PostgreSQL", size_postgres)):
        extra = size("x" * 8192, steps) - size("", steps)
        print(
            f"{steps:2} call(s)  {name:10}  the 8 KB value adds {extra:7,} bytes = {extra / 8192:4.1f} copies"
        )`,
      out: ` 1 call(s)  SQLite      the 8 KB value adds  32,761 bytes =  4.0 copies
 1 call(s)  PostgreSQL  the 8 KB value adds   8,194 bytes =  1.0 copies
10 call(s)  SQLite      the 8 KB value adds 327,728 bytes = 40.0 copies
10 call(s)  PostgreSQL  the 8 KB value adds   8,194 bytes =  1.0 copies`,
      caption: "SQLite writes it into every checkpoint. PostgreSQL keeps values in their own table, one row per version."
    },
    {
      t: "callout",
      kind: "warn",
      title: "An output schema does not help",
      body: [
        {
          t: "p",
          text: "The **internal** schema is what gets persisted (8.4). Filtering the blob out of the result changes nothing in the table. The output schema controls only what the caller sees."
        },
        {
          t: "p",
          text: "So anything large belongs outside the state — written to storage with a reference kept in the state. The fix is a different kind of change from tidying the public surface, and conflating the two gets you a clean API over an expensive graph."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "A list that grows is another matter (executed)",
      code: `for steps in (5, 10, 20, 40):
    print(
        f"{steps:2} calls: {size_postgres('', steps):6,} bytes of values in PostgreSQL"
    )`,
      out: ` 5 calls:    226 bytes of values in PostgreSQL
10 calls:    760 bytes of values in PostgreSQL
20 calls:  2,760 bytes of values in PostgreSQL
40 calls: 10,360 bytes of values in PostgreSQL`,
      caption: "Here the value **does** change on every step, and each version is stored in full. Twice the calls means about four times the bytes, once the list dominates. Message histories behave like this (9.5)."
    },
    { t: "h2", n: "03", id: "resume", text: "Resuming", sub: "And how memory actually happens" },
    {
      kind: "flow",
      title: "The reducer appends to the persisted list, so the second run includes the first",
      caption: "Invoking the same `thread_id` again **continues from the persisted state**, and the important detail is what that does to an accumulating key: **the reducer appends to the *persisted* list, so the second run's history includes the first.** Which is correct for a conversation and surprising for anything else — a `trace` key accumulating across runs is the same mechanism producing something nobody wanted, and nothing distinguishes the two cases.",
      cols: 3,
      nodes: [
        { id: "i", label: "Invoke the same thread_id", sub: "a second time", tone: "accent" },
        { id: "c", label: "It continues from the checkpoint", sub: "not from empty", tone: "violet" },
        {
          id: "r",
          label: "The reducer appends to the persisted list",
          sub: "not to a fresh one",
          tone: "violet"
        },
        { id: "g", label: "Correct for a conversation", sub: "which is the intent", tone: "good" },
        {
          id: "s",
          label: "Surprising for a trace key",
          sub: "same mechanism, unwanted result",
          tone: "crit"
        }
      ],
      edges: [["i", "c"], ["c", "r"], ["r", "g"], ["r", "s"]],
      t: "diagram",
      id: "dg-9_4-03-2"
    },
    {
      t: "p",
      text: "Invoking the same `thread_id` again continues from the persisted state. The important detail is what happens to an accumulating key: the reducer appends to the **persisted** list, so the second run's history includes the first."
    },
    {
      t: "callout",
      kind: "mental",
      title: "That is the entire mechanism of conversational memory",
      body: [
        {
          t: "p",
          text: "There is no separate memory feature. Memory is a checkpointer plus a reducer: the state comes back, the reducer appends to it, and the model's next call sees the whole history."
        },
        {
          t: "p",
          text: "Which also means a thread accumulates **unboundedly** if nothing trims it — 9.5 measures that, and it is the direct consequence of the same two mechanisms that make memory work at all."
        }
      ]
    },
    {
      t: "h2",
      n: "04",
      id: "survives",
      text: "What survives a restart",
      sub: "Measured for one row, documented for the others"
    },
    {
      kind: "matrix",
      title: "Three savers, and the default survives nothing",
      caption: "**`InMemorySaver` holds checkpoints in a Python dict, so a redeploy, a crash or a second worker process all produce an empty result — and the code is unchanged, so nothing indicates a problem.** Which is exactly what a process restart looks like from the outside: memory that worked in development and does not in production, with no error and no diff. The concurrent-readers column is the one that bites at the second worker rather than the first restart.",
      cols: ["Survives restart", "Survives redeploy", "Concurrent readers"],
      rows: ["InMemorySaver", "SqliteSaver", "PostgresSaver"],
      cells: [
        [{ text: "no", tone: "crit" }, { text: "no", tone: "crit" }, { text: "one process", tone: "crit" }],
        [{ text: "yes", tone: "good" }, "yes, same disk", { text: "one machine", tone: "warn" }],
        [{ text: "yes", tone: "good" }, { text: "yes", tone: "good" }, { text: "many", tone: "good" }]
      ],
      t: "diagram",
      id: "dg-9_4-04-3"
    },
    {
      t: "code",
      lang: "python",
      title: "A new InMemorySaver asked for an existing thread (executed)",
      code: `after_restart = g.compile(checkpointer=InMemorySaver())
print(
    "values:",
    after_restart.get_state(t1).values,
    " checkpoints:",
    len(list(after_restart.get_state_history(t1))),
)

path = os.path.join(os.environ["TEMP"], "lesson94.db")  # the same with a file
if os.path.exists(path):
    os.remove(path)
with SqliteSaver.from_conn_string(path) as saver:
    g.compile(checkpointer=saver).invoke({"n": 1, "trace": []}, t1)
with SqliteSaver.from_conn_string(path) as saver:  # as after a restart
    print("from the file:", g.compile(checkpointer=saver).get_state(t1).values)`,
      out: `values: {}  checkpoints: 0
from the file: {'n': 20, 'trace': ['a', 'b']}`,
      caption: "The same `thread_id` against a new saver is a new conversation."
    },
    {
      t: "p",
      text: "Which is exactly what a process restart looks like. `InMemorySaver` holds checkpoints in a Python dict, so a redeploy, a crash or a second worker process all produce that empty result — and the code is unchanged, so nothing indicates a problem."
    },
    {
      t: "table",
      head: ["saver", "survives restart", "survives redeploy", "concurrent readers"],
      rows: [
        ["`InMemorySaver`", "**no**", "**no**", "one process"],
        ["`SqliteSaver`", "yes", "yes (same disk)", "one machine"],
        ["`PostgresSaver`", "yes", "yes", "many"]
      ]
    },
    {
      t: "h2",
      n: "05",
      id: "mistake",
      text: "The mistake the default invites",
      sub: "Accepted and ignored"
    },
    {
      t: "code",
      lang: "python",
      title: "A thread_id with no checkpointer (executed)",
      code: `forgetful = g.compile()
print("invoke:   ", forgetful.invoke({"n": 1, "trace": []}, t1))
for title, f in {
    "get_state:": lambda: forgetful.get_state(t1),
    "no id:    ": lambda: app.invoke({"n": 1}),
}.items():
    try:
        f()
    except ValueError as e:
        print(title, "ValueError:", str(e)[:95])`,
      out: `invoke:    {'n': 20, 'trace': ['a', 'b']}
get_state: ValueError: No checkpointer set
no id:     ValueError: Checkpointer requires one or more of the following 'configurable' keys: thread_id, checkpoint_n`,
      caption: "`invoke` accepts the id and ignores it. Only reading the state shows the mistake. The other way round is refused: a saver without a `thread_id` is an error."
    },
    {
      t: "code",
      lang: "text",
      title: "A thread_id with no checkpointer",
      code: `invoke with a thread_id but NO checkpointer:
  accepted -> {'n': 20, 'trace': ['a', 'b']}`,
      caption: "No error. No persistence. No signal."
    },
    {
      t: "callout",
      kind: "trap",
      title: "The same shape as 8.2's silently dropped key",
      body: [
        {
          t: "p",
          text: "`compile()` without a checkpointer gives a graph with no persistence, and passing a `thread_id` to it is accepted and ignored. So you get a graph that looks conversational, is handed a thread id by its caller, and remembers nothing."
        },
        {
          t: "p",
          text: "The configuration is accepted, the behaviour is absent, and nothing reports the gap — which is 8.2's pattern exactly. And it hides the multi-user bugs in 9.5 during testing, because a system that remembers nothing cannot leak anything."
        }
      ]
    },
    {
      t: "code",
      lang: "python",
      title: "The checkpointers you would actually deploy (not run here)",
      code: `from contextlib import asynccontextmanager
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from psycopg_pool import AsyncConnectionPool
from psycopg.rows import dict_row

@asynccontextmanager
async def lifespan(app):  # once per process, not once per request
    options = {"autocommit": True, "prepare_threshold": 0, "row_factory": dict_row}
    async with AsyncConnectionPool(DSN, max_size=20, kwargs=options) as pool:
        saver = AsyncPostgresSaver(pool)
        await saver.setup()  # creates and migrates the tables; safe to repeat
        app.state.graph = builder.compile(checkpointer=saver)
        yield`,
      caption: "`from_conn_string` opens **one** connection, which is fine for a script. A service needs a pool. Lesson 15.3 runs this."
    },
    {
      t: "code",
      lang: "python",
      title: "When to write: the durability option (executed)",
      code: `for mode in ("sync", "async", "exit"):
    saver = InMemorySaver()
    app2 = g.compile(checkpointer=saver)
    app2.invoke({"n": 1, "trace": []}, t1, durability=mode)
    print(f"{mode:5} -> {len(list(app2.get_state_history(t1)))} checkpoints")`,
      out: `sync  -> 4 checkpoints
async -> 4 checkpoints
exit  -> 1 checkpoints`,
      caption: "`sync` waits for every write before the next step. `async` (the default) writes while the next step runs. `exit` writes once at the end: fastest, and a crash in the middle loses the run."
    },
    {
      t: "p",
      text: "Two things about swapping them that are easy to get wrong. `setup()` has to run once before the first invoke, and forgetting it fails at the first write rather than at compile — so a graph that worked in tests with `InMemorySaver` fails on its first real request. And the async saver is not interchangeable with the sync one: an async graph needs `AsyncPostgresSaver`, because the checkpoint write happens on the same event loop as the node."
    },
    {
      t: "code",
      lang: "python",
      title: "The checkpointer classes, and the rename every tutorial predates",
      code: `from langgraph.checkpoint.memory import InMemorySaver
from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.checkpoint.postgres import PostgresSaver
from langgraph.checkpoint.base import BaseCheckpointSaver, CheckpointMetadata

# THE CURRENT NAME IS InMemorySaver. Nearly every tutorial, blog post and
# Stack Overflow answer says:
#     from langgraph.checkpoint.memory import MemorySaver
# which is the same class under its earlier name and still imports. If a
# snippet does not run, check this before anything else -- nothing else moved.

graph = builder.compile(checkpointer=InMemorySaver())

# PRODUCTION: same interface, and both need their tables created once.
with PostgresSaver.from_conn_string(DSN) as cp:
    cp.setup()  # idempotent; creates the tables
    graph = builder.compile(checkpointer=cp)

# WRITING YOUR OWN means implementing BaseCheckpointSaver, and the four methods
# are the whole contract: put, put_writes, get_tuple, list.
# CheckpointMetadata is what you get back alongside the state -- the step
# number, the source (input, loop or update) and the parent checkpoint id,
# which is what makes time-travel (9.9) possible rather than just storage.`,
      caption: "**`MemorySaver` and `InMemorySaver` are the same class under two names, and the old one is what the entire body of existing tutorials imports** — so an import error here is a rename rather than a changed API. Worth knowing because it is the single most common reason a LangGraph snippet from last year fails on the first line."
    },
    {
      t: "p",
      text: "**`CheckpointMetadata` is the part that makes checkpointing more than storage:** it carries the step number, the source of the write and the parent checkpoint id, which is exactly the lineage that time-travel debugging walks. And the persistent savers need `setup()` called once to create their tables — idempotent, and the thing that is forgotten in a first deployment."
    },
    {
      t: "exercise",
      kind: "build",
      title: "Find out what a checkpointer writes",
      difficulty: "core",
      minutes: 32,
      body: "Run a two-node graph with a checkpointer and list the full history: the step, the `next` field and the values. Then find out what a large value costs: measure the size of the tables with and without an 8 KB key, in SQLite, with a graph of two and of ten steps. Finally ask a fresh in-memory saver for an existing thread, and pass a thread_id to a graph without a checkpointer.",
      requirements: [
        "List the full checkpoint history with step, next and values",
        "Report how many checkpoints a two-node run produces and why",
        "Explain what the next field makes possible",
        "Measure bytes per checkpoint with and without a large state key",
        "Explain why an output schema does not reduce that cost",
        "Resume a thread and explain what happens to an accumulating key",
        "Ask a fresh saver for an existing thread and report the result",
        "Pass a thread_id to a graph with no checkpointer and report what happens"
      ],
      hint: "Count the checkpoints before guessing. A two-node graph does not write two.",
      solution: {
        lang: "python",
        title: "solution.py",
        code: `def copies(steps, size):
    extra = size("x" * 8192, steps) - size("", steps)
    return round(extra / 8192, 1)

print("steps      ", [2 * n for n in (1, 3, 5)])
print("SQLite     ", [copies(n, size_sqlite) for n in (1, 3, 5)])
print("PostgreSQL ", [copies(n, size_postgres) for n in (1, 3, 5)])

# the remedy: a reference in the state, the bytes elsewhere
storage = {}

def put(data):
    key = f"doc-{len(storage)}"
    storage[key] = data
    return key

print(
    "reference  ",
    size_sqlite(put("x" * 8192), 5) - size_sqlite("", 5),
    "bytes after 5 calls, in SQLite",
)

# and a start-up check for the silent mistake
def require_memory(app):
    if app.checkpointer is None:
        raise RuntimeError("this graph was compiled without a checkpointer")

try:
    require_memory(g.compile())
except RuntimeError as e:
    print("start-up check:", e)`,
        out: `steps       [2, 6, 10]
SQLite      [4.0, 12.0, 20.0]
PostgreSQL  [1.0, 1.0, 1.0]
reference   103 bytes after 5 calls, in SQLite
start-up check: this graph was compiled without a checkpointer`,
        notes: [
          {
            t: "p",
            text: "`next` is what makes resuming possible. Without it a checkpoint would be only data."
          },
          {
            t: "p",
            text: "In SQLite the number of copies grows with the number of steps. In PostgreSQL it does not."
          },
          { t: "p", text: "A reference of a few bytes makes the question go away in every saver." },
          {
            t: "p",
            text: "A graph without a checkpointer accepts a `thread_id`. Check at start-up, not in a review."
          }
        ]
      }
    },
    {
      t: "callout",
      kind: "scenario",
      title: "Scenario: the assistant that forgot on every deploy",
      body: [
        {
          t: "p",
          text: "A conversational assistant works in staging and loses every conversation in production whenever the service is redeployed — which is several times a day. Nobody can reproduce it locally."
        },
        {
          t: "p",
          text: "It uses `InMemorySaver`, which holds checkpoints in a Python dict belonging to the process. A redeploy is a new process, so every `thread_id` is a new conversation. Locally there is one long-lived process and one user, so the bug cannot appear."
        },
        {
          t: "p",
          text: "It is worse than it looks in a scaled deployment: with more than one worker, a user's second message may be routed to a process that never saw the first, so conversations break **without** a deploy, intermittently, in proportion to the worker count. The fix is a durable saver, and the generalisable check is to ask what the storage's lifetime is relative to the process — for `InMemorySaver` the answer is identical, which is the whole problem."
        }
      ]
    }
  ],
  takeaways: [
    "**A two-node run wrote four checkpoints** — one per superstep, plus the input at `step=-1`.",
    "**Each carries a `next` field**, making a checkpoint a program counter rather than just data.",
    "**Which is what lets 9.7 pause mid-run and 9.9 fork from an earlier step.**",
    "**A value that does not change**: SQLite writes it again in every checkpoint, PostgreSQL and the in-memory saver write it once. A value that changes is written in full each time.",
    "**Despite never being read or modified by any node.**",
    "**An output schema does not reduce that** — the internal schema is what gets persisted.",
    "**So anything large belongs outside the state**, with a reference kept in its place.",
    "**Resuming appends to the persisted list** — the entire mechanism of conversational memory.",
    "**Which is also why a thread accumulates unboundedly** without trimming.",
    "**A new `InMemorySaver` asked for an existing thread returns nothing.**",
    "**Which is what a restart, a redeploy or a second worker looks like.**",
    "**`InMemorySaver` survives neither; Sqlite survives a restart; Postgres supports many readers.**",
    "**A `thread_id` with no checkpointer is accepted and ignored** — 8.2's shape again.",
    "**Ask what the storage's lifetime is relative to the process.**"
  ],
  quiz: {
    title: "Check yourself",
    questions: [
      {
        stem: "How many checkpoints does a two-node graph write in one run, and why?",
        options: [
          "Two, one written per node",
          "Four: input, then one per superstep",
          "One, holding the final state",
          "Three: one per node plus the final"
        ],
        answer: 1,
        why: "The measured history contains steps −1, 0, 1 and 2: the input state, then one per superstep including the terminal one. Each entry also records a next field naming what would run next, which is what makes a checkpoint a resumable position rather than a data snapshot — and what pausing and forking are built on."
      },
      {
        stem: "A thread keeps an 8 KB document in its state. No node changes it, and the graph runs 50 steps. How much does the saver write for it?",
        options: [
          "50 copies in every saver, one for each step",
          "50 copies with SQLite, a few with PostgreSQL",
          "No copies, because no node has changed the key",
          "One copy if the output schema leaves the key out"
        ],
        answer: 1,
        why: "The SQLite saver stores the complete state inside every checkpoint row. The PostgreSQL saver keeps values in a table of their own, with a version, and writes a new row only when the version changes. The output schema has no influence on what is stored."
      },
      {
        stem: "Passing a thread_id to a graph compiled without a checkpointer does what?",
        options: [
          "Raises a ValueError about persistence",
          "Accepted and ignored, with no signal",
          "Creates an in-memory checkpointer",
          "Persists only the final state"
        ],
        answer: 1,
        why: "The configuration is accepted and the behaviour is simply absent, which is the same shape as a node returning a key not in the schema. The result is a graph that looks conversational, receives a thread id from its caller, and remembers nothing — and because it cannot remember, it also cannot leak, which hides multi-user bugs during testing."
      },
      {
        stem: "An assistant loses conversations on every redeploy but works locally. What is the likely cause?",
        options: [
          "The thread_id is regenerated on each deploy",
          "InMemorySaver lives in one process's memory",
          "Checkpoints expire after a fixed TTL",
          "The state schema changed between versions"
        ],
        answer: 1,
        why: "The saver's storage lifetime is identical to the process lifetime, so every redeploy discards everything. Locally there is one long-lived process and one user, so it cannot reproduce. In a multi-worker deployment it is worse: a user's second message may reach a process that never saw the first, breaking conversations intermittently without any deploy at all."
      }
    ]
  },
  interview: {
    title: "Interview practice",
    sub: "Checkpointing",
    questions: [
      {
        level: "core",
        q: "What does a LangGraph checkpointer actually store?",
        strong: "A strong answer says per superstep and names the program counter.",
        answer: [
          { t: "p", text: "The whole state plus the position in the graph, once per superstep." },
          {
            t: "p",
            text: "I measured a two-node graph writing four checkpoints: the input state before anything ran, then one after each superstep. Each entry records the values and a next field naming what would execute next."
          },
          {
            t: "p",
            text: "That next field is the part people miss. A checkpoint is not a data snapshot, it is a program counter — which is why you can pause a run mid-node and resume it in a different process, and why you can fork from an earlier step and replay."
          },
          {
            t: "p",
            text: "The cost depends on the saver, and I would measure it. SQLite stores the whole state in every checkpoint. PostgreSQL stores each value once per version, so a large value that never changes is cheap, but a list that grows on every step is written again in full each time. For anything large I would keep a reference in the state and the bytes in object storage."
          }
        ]
      },
      {
        level: "advanced",
        q: "Which checkpointer would you deploy, and what goes wrong with the wrong one?",
        strong: "A strong answer connects storage lifetime to process lifetime.",
        answer: [
          {
            t: "p",
            text: "Postgres for anything with more than one worker, Sqlite for a single-machine deployment, and InMemorySaver only for tests — and the question I would ask is what the storage's lifetime is relative to the process."
          },
          {
            t: "p",
            text: "For InMemorySaver those lifetimes are identical, which is the whole problem. I checked it directly: a fresh saver asked for an existing thread id returns nothing, no error, empty values. That is exactly what a redeploy looks like."
          },
          {
            t: "p",
            text: "The failure is nastier than losing conversations on deploy. With several workers, a user's second message may be routed to a process that never saw the first — so conversations break intermittently, in proportion to the worker count, with no deploy involved. And it cannot reproduce locally, because locally there is one process and one user."
          },
          {
            t: "p",
            text: "The related trap is that a graph compiled without any checkpointer accepts a thread_id and ignores it. No error, no persistence. So you can have a system that looks conversational, is handed thread ids by its caller, and remembers nothing — and because it cannot remember, it also cannot leak, so it hides the multi-tenant bugs you would otherwise have caught in testing."
          }
        ]
      },
      {
        level: "core",
        q: "How would you decide whether a graph needs a checkpointer at all?",
        strong: "A strong answer names the four capabilities it unlocks.",
        answer: [
          {
            t: "p",
            text: "By asking whether I need any of four things, because persistence is the precondition for all of them."
          },
          {
            t: "p",
            text: "Multi-turn conversation — memory is a checkpointer plus a reducer, with no separate feature. Pausing for a human, because interrupt() needs somewhere to store the paused state and refuses without one. Recovery, so a run that failed at step 7 of 9 resumes rather than repeating six model calls. And time travel for debugging and counterfactuals."
          },
          {
            t: "p",
            text: "If a graph is a single-shot computation with none of those — a classification, a retrieval pipeline — then a checkpointer is pure cost, and the cost is real: a checkpoint per superstep, each holding the whole internal state."
          },
          {
            t: "p",
            text: "The thing I would watch for is the half-configured case. A thread_id passed to a graph compiled without a checkpointer is accepted and ignored — no error, no persistence. So you can have something that looks conversational, receives thread ids from its caller, and remembers nothing."
          },
          {
            t: "p",
            text: "And because it cannot remember, it also cannot leak, which means it hides the multi-tenant scoping bugs you would otherwise catch in testing. That makes it worth asserting at startup that a conversational graph actually has a checkpointer attached."
          }
        ]
      }
    ]
  }
});
