"""Lesson 9.2 — A Reliable Batch Pipeline: ETL, Idempotency and Incremental Loads."""
from mk import (CALLOUT, DIAGRAM, DL, EX, GRID, H2, IQ, P, Q, TABLE, code, emit, lesson, solution)

# A landing folder of three daily files, shared by the first blocks.
LANDING = r'''
import numpy as np
import pandas as pd
from pathlib import Path

def make_landing(root: Path, days=("2026-03-01", "2026-03-02", "2026-03-03"), n=40) -> Path:
    """Three daily order files. Day 2 has one row with an amount that is not a number."""
    rng = np.random.default_rng(7)
    land = root / "landing"
    land.mkdir(parents=True, exist_ok=True)
    k = 0
    for d in days:
        rows = []
        for _ in range(n):
            k += 1
            rows.append({"order_id": f"o{k:04d}", "customer": f"c{rng.integers(1, 30):02d}",
                         "placed": f"{d}T{rng.integers(8, 20):02d}:{rng.integers(0, 60):02d}:00Z",
                         "amount": f"{rng.gamma(2, 25):.2f}"})
        if d == "2026-03-02":
            rows[5]["amount"] = "n/a"
        pd.DataFrame(rows).to_csv(land / f"orders_{d}.csv", index=False)
    return land
'''

PIPE = LANDING + r'''
import logging, sqlite3, sys
from dataclasses import dataclass

logging.basicConfig(stream=sys.stdout, level=logging.INFO, format="%(levelname)-5s %(message)s", force=True)
log = logging.getLogger("orders")

@dataclass(frozen=True)
class Config:                       # every setting in one place, not scattered through the code
    landing: Path
    db: Path
    max_reject: float = 0.05

SCHEMA = """CREATE TABLE IF NOT EXISTS orders (
    order_id TEXT PRIMARY KEY, customer TEXT NOT NULL, placed TEXT NOT NULL,
    amount REAL NOT NULL, source_file TEXT NOT NULL)"""

def extract(cfg: Config):
    for f in sorted(cfg.landing.glob("orders_*.csv")):
        yield f.name, pd.read_csv(f, dtype=str)           # read as text; typing is transform's job

def transform(raw: pd.DataFrame, source: str) -> pd.DataFrame:
    return raw.assign(placed=pd.to_datetime(raw["placed"], utc=True, format="ISO8601"),
                      amount=pd.to_numeric(raw["amount"], errors="coerce"),
                      source_file=source)

def validate(df: pd.DataFrame, cfg: Config):
    bad = df["amount"].isna() | (df["amount"] < 0) | df["order_id"].isna()
    if bad.mean() > cfg.max_reject:
        raise ValueError(f"{bad.mean():.0%} of {df['source_file'].iat[0]} failed")
    return df[~bad], df[bad]

def load(df: pd.DataFrame, con: sqlite3.Connection) -> int:
    rows = df.assign(placed=df["placed"].dt.strftime("%Y-%m-%dT%H:%M:%SZ"))[
        ["order_id", "customer", "placed", "amount", "source_file"]].itertuples(index=False)
    with con:                                          # one transaction: all rows or none
        cur = con.executemany(
            "INSERT INTO orders VALUES (?,?,?,?,?) ON CONFLICT(order_id) DO UPDATE SET "
            "customer=excluded.customer, placed=excluded.placed, amount=excluded.amount, "
            "source_file=excluded.source_file", list(rows))
    return cur.rowcount

def run(cfg: Config) -> None:
    con = sqlite3.connect(cfg.db)
    con.execute(SCHEMA)
    for name, raw in extract(cfg):
        good, bad = validate(transform(raw, name), cfg)
        n = load(good, con)
        log.info("%s: read %d, loaded %d, quarantined %d", name, len(raw), n, len(bad))
        if len(bad):
            log.warning("%s: rejected %s", name, bad[["order_id"]].assign(amount=raw.loc[bad.index, "amount"]).to_dict("records"))
    total, revenue = con.execute("SELECT COUNT(*), ROUND(SUM(amount), 2) FROM orders").fetchone()
    log.info("orders table: %d rows, revenue %.2f", total, revenue)
    con.close()

cfg = Config(landing=make_landing(Path(".")), db=Path("warehouse.db"))
run(cfg)
'''

IDEM = LANDING + r'''
import sqlite3

land = make_landing(Path("."))
files = sorted(land.glob("orders_*.csv"))

def frame():
    df = pd.concat([pd.read_csv(f, dtype=str).assign(source_file=f.name) for f in files])
    df["amount"] = pd.to_numeric(df["amount"], errors="coerce")
    return df.dropna(subset=["amount"])

def append_load(con):                               # what most first pipelines do
    frame().to_sql("orders", con, if_exists="append", index=False)

def upsert_load(con):                               # keyed on order_id: a rerun overwrites, never adds
    con.execute("CREATE TABLE IF NOT EXISTS orders (order_id TEXT PRIMARY KEY, customer TEXT, "
                "placed TEXT, amount REAL, source_file TEXT)")
    with con:
        con.executemany("INSERT INTO orders VALUES (?,?,?,?,?) ON CONFLICT(order_id) DO UPDATE SET "
                        "amount=excluded.amount, source_file=excluded.source_file",
                        list(frame()[["order_id", "customer", "placed", "amount", "source_file"]].itertuples(index=False)))

def replace_partition(con, f):                     # delete-then-insert one file's rows, in one transaction
    df = frame().query("source_file == @f.name")
    with con:
        con.execute("DELETE FROM orders WHERE source_file = ?", (f.name,))
        con.executemany("INSERT INTO orders VALUES (?,?,?,?,?)",
                        list(df[["order_id", "customer", "placed", "amount", "source_file"]].itertuples(index=False)))

def state(con):
    n, rev = con.execute("SELECT COUNT(*), ROUND(SUM(amount), 2) FROM orders").fetchone()
    return f"{n:4d} rows  revenue {rev:9.2f}"

for name, loader in [("append", append_load), ("upsert", upsert_load)]:
    con = sqlite3.connect(":memory:")
    loader(con); first = state(con)
    loader(con); second = state(con)          # the scheduler retried, or someone re-ran the job
    print(f"{name:8s} run 1: {first}   run 2: {second}")

# A corrected file arrives: one amount changed and one order removed from day 1.
con = sqlite3.connect(":memory:")
upsert_load(con); before = state(con)
day1 = pd.read_csv(files[0], dtype=str)
day1.loc[0, "amount"] = "999.00"
day1.drop(index=1).to_csv(files[0], index=False)
upsert_load(con)
print(f"\ncorrected day 1, upsert:            {state(con)}   (was {before})")
replace_partition(con, files[0])
print(f"corrected day 1, replace partition: {state(con)}")
'''

WATERMARK = r'''
import sqlite3
import pandas as pd

# The source system: an orders table with an updated_at column we can query.
src = sqlite3.connect(":memory:")
src.execute("CREATE TABLE orders (order_id TEXT PRIMARY KEY, amount REAL, updated_at TEXT)")
def commit(rows):
    with src:
        src.executemany("INSERT INTO orders VALUES (?,?,?) ON CONFLICT(order_id) DO UPDATE SET "
                        "amount=excluded.amount, updated_at=excluded.updated_at", rows)

def extract_since(wm, lookback="0 minutes"):
    q = "SELECT * FROM orders WHERE updated_at > datetime(?, ?)" if wm else "SELECT * FROM orders"
    return pd.read_sql(q, src, params=(wm, "-" + lookback) if wm else ())

class Target:
    def __init__(self): self.rows, self.wm = {}, None
    def run(self, lookback="0 minutes"):
        batch = extract_since(self.wm, lookback)
        for r in batch.itertuples():
            self.rows[r.order_id] = r.amount          # upsert by key, so overlap is harmless
        if len(batch):
            self.wm = max(self.wm or "", batch["updated_at"].max())
        return len(batch)

strict, overlap = Target(), Target()
commit([("o1", 10.0, "2026-03-01 09:00:00"), ("o2", 20.0, "2026-03-01 09:05:00")])
print("run 1 read:", strict.run(), overlap.run("10 minutes"), "  watermark:", strict.wm)

# A slow transaction started at 09:03 commits AFTER run 1 finished, with its start time as updated_at.
commit([("o3", 30.0, "2026-03-01 09:03:00")])
# An update to o1, and a new order, arrive normally.
commit([("o1", 12.0, "2026-03-01 09:20:00"), ("o4", 40.0, "2026-03-01 09:21:00")])
print("run 2 read:", strict.run(), overlap.run("10 minutes"), "  watermark:", strict.wm)

truth = dict(src.execute("SELECT order_id, amount FROM orders").fetchall())
for name, t in [("strict >", strict), ("10-min overlap", overlap)]:
    missing = sorted(set(truth) - set(t.rows))
    print(f"{name:15s} rows {len(t.rows)}  missing {missing}  o1 = {t.rows.get('o1')}")
'''

ATOMIC = r'''
import json, os, sqlite3
from pathlib import Path

def rows(n): return [(f"o{i:03d}", float(i)) for i in range(n)]

def load_unsafe(con, data, fail_at=None):
    for i, r in enumerate(data):                   # autocommit per row
        if i == fail_at: raise OSError("disk full")
        con.execute("INSERT INTO orders VALUES (?, ?)", r); con.commit()

def load_safe(con, data, fail_at=None):
    with con:                                       # one transaction; an exception rolls it back
        for i, r in enumerate(data):
            if i == fail_at: raise OSError("disk full")
            con.execute("INSERT INTO orders VALUES (?, ?)", r)

for loader in (load_unsafe, load_safe):
    con = sqlite3.connect(":memory:")
    con.execute("CREATE TABLE orders (order_id TEXT PRIMARY KEY, amount REAL)")
    try:
        loader(con, rows(40), fail_at=25)
    except OSError as e:
        n = con.execute("SELECT COUNT(*) FROM orders").fetchone()[0]
        print(f"{loader.__name__}: crashed ({e}); rows left in the table: {n}")

# State files: write to a temporary name, then swap it in. os.replace is atomic on one filesystem,
# so a crash leaves either the old state or the new one, never half a JSON document.
def save_state(path: Path, state: dict) -> None:
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(state))
    os.replace(tmp, path)

state = Path("state.json")
save_state(state, {"watermark": "2026-03-01 09:21:00", "run_id": 41})
save_state(state, {"watermark": "2026-03-02 09:00:00", "run_id": 42})
print(json.loads(state.read_text()), sorted(p.name for p in Path(".").glob("state*")))
'''

EXSOL = r'''
import hashlib, json, logging, sqlite3, sys, uuid
from datetime import datetime, timezone
from pathlib import Path
import pandas as pd

log = logging.getLogger("pipeline")

DDL = [
    """CREATE TABLE IF NOT EXISTS orders (order_id TEXT PRIMARY KEY, customer TEXT NOT NULL,
       placed TEXT NOT NULL, amount REAL NOT NULL, source_file TEXT NOT NULL)""",
    """CREATE TABLE IF NOT EXISTS quarantine (source_file TEXT, order_id TEXT, raw TEXT, reason TEXT)""",
    """CREATE TABLE IF NOT EXISTS files (name TEXT PRIMARY KEY, sha256 TEXT, rows INTEGER, run_id TEXT)""",
    """CREATE TABLE IF NOT EXISTS runs (run_id TEXT PRIMARY KEY, started TEXT, files INTEGER,
       loaded INTEGER, quarantined INTEGER, status TEXT)""",
]


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def clean(raw: pd.DataFrame, name: str) -> tuple[pd.DataFrame, pd.DataFrame]:
    df = raw.assign(amount=pd.to_numeric(raw["amount"], errors="coerce"),
                    placed=pd.to_datetime(raw["placed"], utc=True, format="ISO8601", errors="coerce"))
    reason = pd.Series("", index=df.index)
    reason[df["order_id"].isna()] += "no order_id;"
    reason[df["amount"].isna()] += "amount not a number;"
    reason[df["amount"] < 0] += "negative amount;"
    reason[df["placed"].isna()] += "bad timestamp;"
    reason[df["order_id"].duplicated(keep=False) & df["order_id"].notna()] += "duplicate order_id in file;"
    bad = reason != ""
    good = df[~bad].assign(placed=lambda d: d["placed"].dt.strftime("%Y-%m-%dT%H:%M:%SZ"), source_file=name)
    q = pd.DataFrame({"source_file": name, "order_id": raw.loc[bad, "order_id"],
                      "raw": [json.dumps(r) for r in raw[bad].to_dict("records")],
                      "reason": reason[bad].str.rstrip(";")}, index=raw.index[bad])
    return good, q


def run(landing: Path, db: Path, max_reject: float = 0.05, _fail_after_delete: bool = False) -> dict:
    """Load new or changed files. Safe to re-run: a file is loaded once per content hash."""
    con = sqlite3.connect(db)
    for stmt in DDL:
        con.execute(stmt)
    run_id = uuid.uuid4().hex[:8]
    seen = dict(con.execute("SELECT name, sha256 FROM files").fetchall())
    stats = {"run_id": run_id, "files": 0, "loaded": 0, "quarantined": 0, "skipped": 0, "status": "ok"}
    try:
        for f in sorted(landing.glob("orders_*.csv")):
            digest = sha256(f)
            if seen.get(f.name) == digest:
                stats["skipped"] += 1
                continue
            raw = pd.read_csv(f, dtype=str)
            good, q = clean(raw, f.name)
            if len(q) / max(len(raw), 1) > max_reject:
                raise ValueError(f"{f.name}: {len(q)} of {len(raw)} rows failed")
            with con:                                   # the whole file, or nothing
                con.execute("DELETE FROM orders WHERE source_file = ?", (f.name,))
                con.execute("DELETE FROM quarantine WHERE source_file = ?", (f.name,))
                if _fail_after_delete:
                    raise OSError("simulated crash mid-file")
                con.executemany("INSERT INTO orders VALUES (?,?,?,?,?) ON CONFLICT(order_id) DO UPDATE SET "
                                "customer=excluded.customer, placed=excluded.placed, amount=excluded.amount, "
                                "source_file=excluded.source_file",
                                list(good[["order_id", "customer", "placed", "amount", "source_file"]].itertuples(index=False)))
                con.executemany("INSERT INTO quarantine VALUES (?,?,?,?)", list(q.itertuples(index=False)))
                con.execute("INSERT INTO files VALUES (?,?,?,?) ON CONFLICT(name) DO UPDATE SET "
                            "sha256=excluded.sha256, rows=excluded.rows, run_id=excluded.run_id",
                            (f.name, digest, len(good), run_id))
            stats["files"] += 1
            stats["loaded"] += len(good)
            stats["quarantined"] += len(q)
            log.info("%s: %d loaded, %d quarantined", f.name, len(good), len(q))
    except Exception as e:
        stats["status"] = f"failed: {e}"
        raise
    finally:
        with con:
            con.execute("INSERT INTO runs VALUES (?,?,?,?,?,?)",
                        (run_id, datetime.now(timezone.utc).isoformat(timespec="seconds"),
                         stats["files"], stats["loaded"], stats["quarantined"], stats["status"]))
        con.close()
    return stats


# ---- tests -------------------------------------------------------------------
def write(land, name, rows):
    land.mkdir(exist_ok=True)
    pd.DataFrame(rows, columns=["order_id", "customer", "placed", "amount"]).to_csv(land / name, index=False)

def day(d, start, n=40):
    return [[f"o{start + i:04d}", f"c{i % 7}", f"{d}T10:{i % 60:02d}:00Z", f"{10 + i}.50"] for i in range(n)]

def table(db, q):
    con = sqlite3.connect(db); r = con.execute(q).fetchall(); con.close(); return r

land, db = Path("landing"), Path("wh.db")
d1, d2 = day("2026-03-01", 1), day("2026-03-02", 41)
d2[3][3] = "n/a"                                        # one bad amount
write(land, "orders_2026-03-01.csv", d1)
write(land, "orders_2026-03-02.csv", d2)

s1 = run(land, db)
print({k: v for k, v in s1.items() if k != "run_id"})
assert (s1["files"], s1["loaded"], s1["quarantined"]) == (2, 79, 1)

s2 = run(land, db)                                      # a rerun changes nothing
print({k: v for k, v in s2.items() if k != "run_id"})
assert (s2["files"], s2["skipped"]) == (0, 2)
assert table(db, "SELECT COUNT(*) FROM orders") == [(79,)]

d1[0][3] = "999.00"; del d1[1]                          # a corrected day-1 file replaces day 1's rows
write(land, "orders_2026-03-01.csv", d1)
s3 = run(land, db)
assert (s3["files"], s3["skipped"]) == (1, 1)
assert table(db, "SELECT COUNT(*) FROM orders") == [(78,)]
assert table(db, "SELECT amount FROM orders WHERE order_id = 'o0001'") == [(999.0,)]

d1[0][3] = "1000.00"                                    # a crash mid-file leaves the old rows in place
write(land, "orders_2026-03-01.csv", d1)
try:
    run(land, db, _fail_after_delete=True)
except OSError:
    pass
assert table(db, "SELECT COUNT(*) FROM orders") == [(78,)]
assert table(db, "SELECT amount FROM orders WHERE order_id = 'o0001'") == [(999.0,)]
s4 = run(land, db)                                      # and the next run picks the file up
assert s4["files"] == 1 and table(db, "SELECT amount FROM orders WHERE order_id = 'o0001'") == [(1000.0,)]

write(land, "orders_2026-03-03.csv", [["o0100", "c1", "2026-03-03T10:00:00Z", "x"]] * 3)
try:
    run(land, db)
    raise AssertionError("should have rejected the file")
except ValueError as e:
    print("rejected:", e)

print(table(db, "SELECT reason, COUNT(*) FROM quarantine GROUP BY reason"))
print([r[1:] for r in table(db, "SELECT run_id, files, loaded, quarantined, status FROM runs")])
print("all checks passed")
'''

blocks = [
    H2("01", "shape", "Extract, transform, validate, load — and where the T goes"),
    P("**A pipeline is a sequence of small steps, each with one job, run on a schedule and expected to give the same answer every time.** The classic order is ETL: extract from the source, transform in Python, load the clean result. Modern warehouses made ELT common: load the raw data first, then transform it with SQL inside the warehouse. Both need a validation step and both need to survive being re-run."),
    DIAGRAM("flow", "ETL and ELT", "In ETL, the clean shape is decided before the warehouse sees the data. In ELT, the raw data lands first and is kept, so a transformation can be fixed and re-run without going back to the source.",
            nodes=[{"id": "s", "label": "source", "sub": "files, API, database", "tone": "accent"},
                   {"id": "e", "label": "extract", "tone": "teal"},
                   {"id": "t", "label": "transform + validate", "sub": "Python / pandas", "tone": "violet"},
                   {"id": "l", "label": "load clean tables", "tone": "good"},
                   {"id": "r", "label": "load raw", "sub": "ELT: keep everything", "tone": "warn"},
                   {"id": "w", "label": "transform in warehouse", "sub": "SQL / dbt", "tone": "violet"}],
            edges=[["s", "e"], ["e", "t"], ["t", "l"], ["e", "r"], ["r", "w"]], cols=3),
    TABLE(["", "ETL", "ELT"],
          [["Where the transform runs", "In the pipeline (Python, Spark)", "In the warehouse (SQL, dbt)"],
           ["Raw data kept?", "Often not", "Yes, in a raw or staging layer"],
           ["Fixing a transform bug", "Re-extract from the source", "Re-run the SQL on the stored raw data"],
           ["Good fit", "Heavy cleaning, data that must not land raw (personal data to mask), small targets", "A warehouse with cheap storage and compute; many consumers of the same raw data"]],
          caption="Most real systems mix the two: light cleaning and validation before the load, heavier modelling in the warehouse."),
    DL(("Batch", "Process a bounded chunk of data — a day's files, an hour of rows — on a schedule."),
       ("Incremental", "Process only what is new or changed since the last run, rather than everything."),
       ("Idempotent", "Running the same job twice on the same input leaves the target exactly as running it once."),
       ("Watermark", "The stored position — a timestamp, an id, a file name — that says where the last run stopped."),
       ("Lineage", "A record of where each row came from: the file, the run and the time it was loaded.")),
    code("a small pipeline: config, logging, and one function per step", PIPE,
         caption="**Each step is a function you can test on its own**, and the run function only wires them together. Day 2's `n/a` amount was quarantined and logged with its value; the other 119 rows loaded. Every setting is in the `Config` object, so the same code runs against a test folder or production by changing one argument, and the log says what happened per file instead of printing nothing until it fails."),
    CALLOUT("insight", "Read as text, then type on purpose",
            "`extract` reads every column with `dtype=str`. The source is not trusted to say what its types are, so `transform` converts each column deliberately and a value that does not convert becomes a missing value the validation step can count. Letting `read_csv` guess types means a single `n/a` silently turns the whole amount column into text."),

    H2("02", "idempotent", "Idempotency: the job will run twice"),
    P("**Schedulers retry failed jobs, people re-run yesterday's job to fix something, and a source sends a file again.** A pipeline that appends whatever it reads will double-count every time. An idempotent load is keyed: it either upserts by a business key, or deletes and re-inserts a whole partition — a day, a file — in one transaction."),
    code("append versus upsert, run twice; then a corrected file", IDEM,
         caption="**Appending doubled the rows and the revenue on the second run; the upsert left both unchanged.** The corrected day-1 file shows the limit of an upsert: it applied the new 999.00 amount but kept the order that was removed from the file, because an upsert never deletes. Replacing the whole partition — delete that file's rows, insert its new rows, in one transaction — gives exactly the file's current contents."),
    TABLE(["Strategy", "Re-run safe?", "Handles deleted rows?", "Use when"],
          [["Append", "No: duplicates", "No", "Never for a job that can be retried, unless the target deduplicates"],
           ["Upsert by key", "Yes", "No — a removed row stays", "Rows have a stable key and are only added or changed"],
           ["Replace partition", "Yes", "Yes, within the partition", "Data arrives in natural units — a day, a file — that are resent whole"],
           ["Full refresh", "Yes", "Yes", "The source is small enough to reload every time"]],
          caption="Pick the strategy from how the source changes. A source that can delete rows needs partition replacement or a full refresh."),
    CALLOUT("trap", "`if_exists=\"append\"` is a duplication bug waiting for a retry",
            "`DataFrame.to_sql(..., if_exists=\"append\")` is the easiest load to write and the most common cause of doubled numbers. It works perfectly until the first time the job runs twice. Give the target a primary key, so a duplicate fails loudly at worst, and load with an upsert or a partition replace."),

    H2("03", "incremental", "Incremental loads and the watermark"),
    P("**Reloading everything every run stops scaling once the source is large, so the pipeline remembers where it stopped.** The usual watermark is the largest `updated_at` seen so far: the next run reads only rows changed after it. The trap is that `updated_at` records when a change started, while it becomes visible when its transaction commits. A row that commits late, with an earlier timestamp, falls behind the watermark and is never read."),
    code("a strict watermark misses a late commit; an overlap window does not", WATERMARK,
         caption="**The strict reader never saw `o3`**: it was committed after run 1 with a timestamp of 09:03, and run 2 only asked for rows after 09:05. The reader with a ten-minute overlap re-read a little of the previous window on every run, found `o3`, and the upsert made the rows it read twice harmless. Both readers picked up the change to `o1`."),
    GRID("Two incremental runs, step by step", "Each frame is the source table and what each reader holds. The watermark is the largest `updated_at` the reader has seen.",
         [{"cells": [["o1", 10.0, "09:00"], ["o2", 20.0, "09:05"]], "colLabels": ["order_id", "amount", "updated_at"], "rowLabels": ["", ""],
           "note": "**Run 1 reads both rows.** The watermark becomes 09:05."},
          {"cells": [["o1", 10.0, "09:00"], ["o2", 20.0, "09:05"], ["o3", 30.0, "09:03"]], "colLabels": ["order_id", "amount", "updated_at"], "rowLabels": ["", "", "late"],
           "note": "**`o3` commits after run 1, stamped 09:03** — when its transaction began. It is already behind the watermark."},
          {"cells": [["o1", 12.0, "09:20"], ["o2", 20.0, "09:05"], ["o3", 30.0, "09:03"], ["o4", 40.0, "09:21"]], "colLabels": ["order_id", "amount", "updated_at"], "rowLabels": ["", "", "", ""],
           "note": "**Run 2, strict: `updated_at > 09:05`** returns `o1` and `o4`. `o3` is skipped, this run and every run after."},
          {"cells": [["o1", 12.0, "09:20"], ["o2", 20.0, "09:05"], ["o3", 30.0, "09:03"], ["o4", 40.0, "09:21"]], "colLabels": ["order_id", "amount", "updated_at"], "rowLabels": ["", "re-read", "found", ""],
           "note": "**Run 2 with overlap: `updated_at > 08:55`** returns all four. `o2` is read a second time and upserted to the same value; `o3` is found."}],
         hint="Step through the two runs."),
    TABLE(["Watermark on", "Misses", "Remedy"],
          [["`updated_at` timestamp", "Late commits; clock skew between writers", "Overlap window plus an idempotent load; or the database's change log"],
           ["Auto-increment id", "Updates to old rows; ids committed out of order", "Only for append-only sources"],
           ["File name or arrival time", "A file re-sent with the same name", "Track each file's content hash, not just its name"],
           ["Change data capture (CDC)", "Little: it reads the database's own log", "The robust choice when the source supports it"]],
          caption="Every watermark has a way to miss data. The overlap window is cheap insurance, and it only works if the load is idempotent."),

    H2("04", "failure", "Failing safely: transactions, atomic state, a run log"),
    P("**A job will crash part-way through: a full disk, a killed container, a network error.** What matters is what it leaves behind. If the load is one transaction and the state file is replaced atomically, a crash leaves the target exactly as it was before the run, and the next run simply tries again."),
    code("a crash mid-load, with and without a transaction; an atomic state file", ATOMIC,
         caption="**Without a transaction, the crash left 25 of 40 rows in the table** — a partial load that the next run must somehow detect and repair. Inside `with con:` the exception rolled everything back to zero. The state file was written to a temporary name and swapped in with `os.replace`, so no reader ever sees half a JSON document."),
    DIAGRAM("flow", "The order of operations that makes a run safe to retry", "The watermark moves only after the data it describes has committed. If the job dies anywhere before the last step, the next run starts from the old watermark and redoes the work — which is harmless because the load is idempotent.",
            nodes=[{"id": "a", "label": "read state", "sub": "watermark, seen files", "tone": "accent"},
                   {"id": "b", "label": "extract since watermark", "sub": "minus overlap", "tone": "teal"},
                   {"id": "c", "label": "transform + validate", "tone": "violet"},
                   {"id": "d", "label": "load in one transaction", "sub": "upsert / replace partition", "tone": "good"},
                   {"id": "e", "label": "write run log", "sub": "counts, status, run id", "tone": "warn"},
                   {"id": "f", "label": "advance watermark", "sub": "atomic replace", "tone": "good"}],
            edges=[["a", "b"], ["b", "c"], ["c", "d"], ["d", "e"], ["e", "f"]], cols=3),
    TABLE(["Concern", "What to do", "Why"],
          [["Logging", "One line per file or batch: read, loaded, quarantined; warnings with the offending values", "The log is the first place anyone looks when the numbers are wrong"],
           ["Run log table", "run id, start time, inputs, row counts, status", "Answers 'did last night's job run, and what did it do?' without reading logs"],
           ["Lineage", "`source_file` and `run_id` on every loaded row", "A wrong row can be traced to its file and run, and that partition replaced"],
           ["Configuration", "Paths, limits and credentials in a config object or environment, not in the code", "The same code runs in test and production; secrets stay out of the repository"],
           ["Alerting", "Fail loudly on rejected batches; alert on row counts far from normal", "A job that 'succeeded' with zero rows is the hardest failure to notice"]],
          caption="None of this is specific to a framework. Airflow, Dagster and Prefect schedule and retry jobs; making the job safe to retry is still your code's job."),

    H2("05", "practice", "Practice"),
    EX("An incremental, idempotent file pipeline", "advanced", 60,
       ["Daily order files land in a folder. Some days a file is re-sent with corrections, under the same name. Build `run(landing, db)` that loads every new or changed file into SQLite and can be run any number of times safely."],
       ["A file is loaded once per content: a re-run with no changes loads nothing.",
        "A re-sent file with the same name but different content replaces that file's rows — including rows removed from it.",
        "Bad rows (non-numeric or negative amount, bad timestamp, missing or duplicate id) go to a `quarantine` table with a reason.",
        "A file in which more than 5% of rows fail is rejected and nothing from it is loaded.",
        "A crash part-way through a file leaves that file's previous rows in place.",
        "Every run writes a row to a `runs` table with counts and status, even when it fails."],
       "Key the `files` table on name and store a SHA-256 of the content. Do the delete, the inserts and the `files` update inside one `with con:` block. Write the `runs` row in a `finally`.",
       solution("pipeline.py", EXSOL, [
           P("**The content hash, not the file name, decides whether a file is new.** A re-sent file with the same name but a different hash is reprocessed; an unchanged one is skipped, which is what makes the second run a no-op."),
           P("**Delete-then-insert by `source_file`, inside one transaction, is the partition replace.** The corrected day-1 file drops from 40 rows to 39 and the table follows. When the simulated crash raises after the delete, the transaction rolls back and day 1's previous 39 rows are still there."),
           P("**The `files` row is updated in the same transaction as the data.** If they were separate, a crash between them would either reload a file next time (harmless here, because the load is idempotent) or — worse — record a file as loaded when its rows never committed."),
           P("**The `runs` row is written in `finally`**, so a failed run is recorded too, with its error as the status. The last test shows the reject path: three bad rows of three fail the 5% limit and the file is not loaded."),
       ])),
    CALLOUT("scenario", "Incident: the revenue that doubled on the first of the month",
            "**Symptom.** Monthly revenue on the first of each month was almost exactly double the previous day's trend.",
            "**Mechanism.** The month-end job was slow and occasionally hit the scheduler's timeout. The scheduler killed and retried it, and the load step used `to_sql(if_exists=\"append\")`. Every retry appended the month's last day again.",
            "**Fix.** A primary key on `order_id` and an upsert, so a retry overwrites instead of appending; a run log so retries were visible; and a check comparing each day's row count with the source's count before the run is marked successful."),
]

L = lesson(
    "9.2",
    lede="**A pipeline that works once is a script. A pipeline you can schedule has to give the same answer when it runs twice, pick up only what changed, survive a crash half-way, and say what it did.** This lesson builds those properties into a small file-to-SQLite pipeline: one function per step, keyed loads, a watermark with an overlap window, transactions and atomic state, and a run log.",
    objectives=[
        "Structure a pipeline as extract, transform, validate and load functions with a config object and logging",
        "Explain ETL versus ELT and when each fits",
        "Make a load idempotent with an upsert or a partition replace, and say which handles deleted rows",
        "Build an incremental load with a watermark, and explain why it needs an overlap window",
        "Make a run safe to retry with transactions, atomic state files and a run log",
    ],
    prerequisites=["5.7", "6.9", "9.1"],
    blocks=blocks,
    takeaways=[
        "**One function per step**, wired by a run function, with settings in a config object.",
        "**Read raw data as text and type it on purpose**, so bad values are counted rather than silently changing a column's type.",
        "**Every job will run twice.** Load with an upsert or a partition replace, never a bare append.",
        "**An upsert never deletes**; a source that removes rows needs a partition replace or a full refresh.",
        "**A timestamp watermark misses late commits.** Re-read an overlap window and rely on the idempotent load.",
        "**Load in one transaction, advance the watermark last, and replace state files atomically.**",
        "**Record every run** — counts, status, inputs — and put `source_file` and `run_id` on every row.",
    ],
    quiz=[
        Q("A job loads with `to_sql(if_exists=\"append\")`. The scheduler retries it after a timeout. What happens?",
          ["pandas quietly skips rows already in the table", "Every row from the retried run is duplicated", "The second run fails on a missing key", "The retried rows replace the first ones"], 1,
          "Append adds whatever it is given. With no primary key, the table accepts the second copy of every row, and every total doubles."),
        Q("A source deletes some orders. Which load strategy reflects the deletions?",
          ["An upsert keyed on order_id", "Replacing the affected partition", "Appending only the newest rows to the table", "A watermark on updated_at"], 1,
          "An upsert only inserts or updates rows it is given; a deleted row is simply absent from the input, so it stays in the target. Deleting and reloading the partition makes the target match the source's current contents."),
        Q("Why does an incremental reader re-read a window before its watermark?",
          ["To make the extract queries faster on the source", "Rows can commit late with earlier timestamps", "Because the watermark is stored in UTC", "To work around duplicate primary keys"], 1,
          "A row's timestamp is usually set when its transaction starts, but the row becomes visible when it commits. A slow transaction can commit after the reader has moved past its timestamp. The overlap catches it, and an idempotent load makes the re-read rows harmless."),
        Q("In which order should a run commit its data and advance its watermark?",
          ["Watermark first, so the next run can start", "Data first; watermark only after it commits", "Both at the same moment, in two separate threads", "The order does not matter if logging is on"], 1,
          "If the watermark moves first and the load then fails, the next run starts after data that was never loaded, and it is lost. Moving it last means a failed run is simply redone."),
    ],
    interview=[
        IQ("core", "What does it mean for a pipeline to be idempotent, and how do you make it so?",
           "Running it twice on the same input leaves the target the same as running it once. I make the load keyed: an upsert on the business key when rows are only added or changed, or delete-and-reload of a partition — a day or a file — in one transaction when the source can delete rows. The target gets a primary key so a mistake fails loudly instead of duplicating.",
           "Mentioning that upserts do not propagate deletes is the detail most candidates miss."),
        IQ("core", "How would you load only new data from a large source table each night?",
           "Keep a watermark — usually the largest `updated_at` loaded — and read rows changed after it. Because timestamps are set at transaction start and rows commit later, I re-read an overlap window before the watermark and rely on an idempotent upsert to absorb the repeats. The watermark is advanced only after the load commits. If the source offers change data capture, I would use that instead, because it reads the database's own log and also sees deletes.",
           "The late-commit problem and the order of committing data and watermark are what interviewers probe."),
        IQ("advanced", "Last night's job reported success but loaded zero rows. How do you prevent that going unnoticed?",
           "Treat row counts as a check, not a log line: compare each run's counts with the source's own count, or with a range based on recent runs, and fail or alert when they differ. Record every run in a run table with inputs, counts and status, so 'succeeded with zero rows' is visible. And make the extract fail loudly when its input is missing — an empty folder or an empty API page should not look like a quiet day.",
           "A silent success is worse than a failure; saying so, and giving a count-based check, is the strong answer."),
    ],
)

emit(L, "courses/data/lessons/09_production/9.2.js", "A Reliable Batch Pipeline: ETL, Idempotency and Incremental Loads")
