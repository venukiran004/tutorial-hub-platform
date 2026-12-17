from mk import *
p = Patch("9.4")
p.put("lede", "A two-node graph run once wrote **four checkpoints** — one per superstep, plus two for the input — and each one carries a `next` field, which is what makes a checkpoint a **program counter** rather than just data. What a large value in the state costs depends on the saver, and this lesson measures it on three real ones: SQLite writes the whole state again in every checkpoint, PostgreSQL and the in-memory saver write a value again only **when it changes**. And the mistake the API invites is quiet: a `thread_id` passed to a graph compiled **without** a checkpointer is accepted and ignored, so a graph that looks conversational remembers nothing.")
p.put("objectives/2", "Measure what a large state key costs in three savers")
p.put("blocks/4/text", "What is stored, and how often")
p.put("blocks/7/title", "An output schema does not help")
p.put("blocks/7/body/0/text", "The **internal** schema is what gets persisted (8.4). Filtering the blob out of the result changes nothing in the table. The output schema controls only what the caller sees.")
p.put("blocks/26/body", "Run a two-node graph with a checkpointer and list the full history: the step, the `next` field and the values. Then find out what a large value costs: measure the size of the tables with and without an 8 KB key, in SQLite, with a graph of two and of ten steps. Finally ask a fresh in-memory saver for an existing thread, and pass a thread_id to a graph without a checkpointer.")
p.put("takeaways/3", "**A value that does not change**: SQLite writes it again in every checkpoint, PostgreSQL and the in-memory saver write it once. A value that changes is written in full each time.")
p.put("quiz/questions/1/stem", "A thread keeps an 8 KB document in its state. No node changes it, and the graph runs 50 steps. How much does the saver write for it?")
p.put("quiz/questions/1/options", ["50 copies in every saver, one for each step", "50 copies with SQLite, a few with PostgreSQL", "No copies, because no node has changed the key", "One copy if the output schema leaves the key out"])
p.put("quiz/questions/1/answer", 1)
p.put("quiz/questions/1/why", "The SQLite saver stores the complete state inside every checkpoint row. The PostgreSQL saver keeps values in a table of their own, with a version, and writes a new row only when the version changes. The output schema has no influence on what is stored.")
p.put("interview/questions/0/answer/3/text", "The cost depends on the saver, and I would measure it. SQLite stores the whole state in every checkpoint. PostgreSQL stores each value once per version, so a large value that never changes is cheap, but a list that grows on every step is written again in full each time. For anything large I would keep a reference in the state and the bytes in object storage.")
p.code("A two-node graph, run once", "A two-node graph, run once (executed)", '''
import operator, os, sqlite3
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
g.add_edge(START, "a"); g.add_edge("a", "b")

app = g.compile(checkpointer=InMemorySaver())
t1 = {"configurable": {"thread_id": "t1"}}
print("final:", app.invoke({"n": 1, "trace": []}, t1))
for c in app.get_state_history(t1):
    print(f"step={c.metadata['step']:>2}  source={c.metadata['source']:5}  next={str(c.next):15} {c.values}")
''', "Newest first. Each records the state **after** that step and what would run next.")
p.trace("A two-node graph, run once", "The run and its checkpoints", "Every frame below is one checkpoint. The last choice sends a second message to the same thread.", '''
first = record(app, {"n": 1, "trace": []}, "a new thread", {0: "Checkpoint with `next = a`. The input is saved before any node runs.", 1: "`a` has finished, and the checkpoint says `next = b`. If the process dies now, the run continues here.", 2: "`next` is empty: the run is complete."}, config={"configurable": {"thread_id": "x"}})
again = record(app, [{"n": 1, "trace": []}, {"n": 7}], "two runs, one thread", {3: "Second call, same thread. `n` is replaced by the new input, and `trace` still holds the first run."}, config={"configurable": {"thread_id": "y"}})
dump(app, first, again)
''')
p.drop("An 8 KB blob in the state is 24 KB")
p.code("The same graph, with an 8 KB blob", "An 8 KB value that nobody changes (executed)", '''
def size_sqlite(blob, steps=1):
    db = sqlite3.connect(":memory:", check_same_thread=False)
    app = g.compile(checkpointer=SqliteSaver(db))
    for _ in range(steps):                                  # every call adds two supersteps to the thread
        app.invoke({"n": 1, "trace": []} | ({"blob": blob} if _ == 0 else {}), t1)
    return db.execute("select sum(length(checkpoint)) from checkpoints").fetchone()[0]

def size_postgres(blob, steps=1):
    with PostgresSaver.from_conn_string(os.environ["DATABASE_URL"]) as saver:
        saver.setup(); saver.delete_thread("t1")
        app = g.compile(checkpointer=saver)
        for _ in range(steps):
            app.invoke({"n": 1, "trace": []} | ({"blob": blob} if _ == 0 else {}), t1)
        q = "select sum(octet_length(blob)) as n from checkpoint_blobs where thread_id = 't1'"
        return int(saver.conn.execute(q).fetchone()["n"])

for steps in (1, 10):
    for name, size in (("SQLite", size_sqlite), ("PostgreSQL", size_postgres)):
        extra = size("x" * 8192, steps) - size("", steps)
        print(f"{steps:2} call(s)  {name:10}  the 8 KB value adds {extra:7,} bytes = {extra / 8192:4.1f} copies")
''', "SQLite writes it into every checkpoint. PostgreSQL keeps values in their own table, one row per version.")
p.prog("An output schema does not help", "A list that grows is another matter (executed)", '''
for steps in (5, 10, 20, 40):
    print(f"{steps:2} calls: {size_postgres('', steps):6,} bytes of values in PostgreSQL")
''', "Here the value **does** change on every step, and each version is stored in full. Twice the calls means about four times the bytes, once the list dominates. Message histories behave like this (9.5).")
p.code("A new InMemorySaver asked", "A new InMemorySaver asked for an existing thread (executed)", '''
after_restart = g.compile(checkpointer=InMemorySaver())
print("values:", after_restart.get_state(t1).values, " checkpoints:", len(list(after_restart.get_state_history(t1))))

path = os.path.join(os.environ["TEMP"], "lesson94.db")                # the same with a file
if os.path.exists(path): os.remove(path)
with SqliteSaver.from_conn_string(path) as saver:
    g.compile(checkpointer=saver).invoke({"n": 1, "trace": []}, t1)
with SqliteSaver.from_conn_string(path) as saver:                     # as after a restart
    print("from the file:", g.compile(checkpointer=saver).get_state(t1).values)
''', "The same `thread_id` against a new saver is a new conversation.")
p.drop("What this environment measured")
p.code("A thread_id with no checkpointer", "A thread_id with no checkpointer (executed)", '''
forgetful = g.compile()
print("invoke:   ", forgetful.invoke({"n": 1, "trace": []}, t1))
for title, f in {"get_state:": lambda: forgetful.get_state(t1), "no id:    ": lambda: app.invoke({"n": 1})}.items():
    try:
        f()
    except ValueError as e:
        print(title, "ValueError:", str(e)[:95])
''', "`invoke` accepts the id and ignores it. Only reading the state shows the mistake. The other way round is refused: a saver without a `thread_id` is an error.")
p.norun("The checkpointers you would", "The checkpointers you would actually deploy (not run here)", '''
from contextlib import asynccontextmanager
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from psycopg_pool import AsyncConnectionPool
from psycopg.rows import dict_row

@asynccontextmanager
async def lifespan(app):                             # once per process, not once per request
    options = {"autocommit": True, "prepare_threshold": 0, "row_factory": dict_row}
    async with AsyncConnectionPool(DSN, max_size=20, kwargs=options) as pool:
        saver = AsyncPostgresSaver(pool)
        await saver.setup()                          # creates and migrates the tables; safe to repeat
        app.state.graph = builder.compile(checkpointer=saver)
        yield
''', "`from_conn_string` opens **one** connection, which is fine for a script. A service needs a pool. Lesson 15.3 runs this.")
p.prog("The checkpointers you would", "When to write: the durability option (executed)", '''
for mode in ("sync", "async", "exit"):
    saver = InMemorySaver()
    app2 = g.compile(checkpointer=saver)
    app2.invoke({"n": 1, "trace": []}, t1, durability=mode)
    print(f"{mode:5} -> {len(list(app2.get_state_history(t1)))} checkpoints")
''', "`sync` waits for every write before the next step. `async` (the default) writes while the next step runs. `exit` writes once at the end: fastest, and a crash in the middle loses the run.")
p.sol("solution.py", '''
def copies(steps, size):
    extra = size("x" * 8192, steps) - size("", steps)
    return round(extra / 8192, 1)

print("steps      ", [2 * n for n in (1, 3, 5)])
print("SQLite     ", [copies(n, size_sqlite) for n in (1, 3, 5)])
print("PostgreSQL ", [copies(n, size_postgres) for n in (1, 3, 5)])

# the remedy: a reference in the state, the bytes elsewhere
storage = {}
def put(data):
    key = f"doc-{len(storage)}"; storage[key] = data
    return key
print("reference  ", size_sqlite(put("x" * 8192), 5) - size_sqlite("", 5), "bytes after 5 calls, in SQLite")

# and a start-up check for the silent mistake
def require_memory(app):
    if app.checkpointer is None:
        raise RuntimeError("this graph was compiled without a checkpointer")
try:
    require_memory(g.compile())
except RuntimeError as e:
    print("start-up check:", e)
''', ["`next` is what makes resuming possible. Without it a checkpoint would be only data.", "In SQLite the number of copies grows with the number of steps. In PostgreSQL it does not.", "A reference of a few bytes makes the question go away in every saver.", "A graph without a checkpointer accepts a `thread_id`. Check at start-up, not in a review."])
p.save()
