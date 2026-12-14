"""Lesson 9.1 — Performance: Memory, Vectorisation, Chunks, Polars and DuckDB."""
from mk import (CALLOUT, DIAGRAM, DL, EX, H2, IQ, P, PLOT, Q, S, TABLE, code, emit, lesson, solution)

DATA = r'''
import numpy as np
import pandas as pd

rng = np.random.default_rng(0)
n = 1_000_000
df = pd.DataFrame({
    "order_id": np.arange(n),
    "customer": rng.integers(0, 100_000, n),
    "region": rng.choice(["north", "south", "east", "west"], n),
    "status": rng.choice(["paid", "refunded", "pending"], n, p=[0.85, 0.10, 0.05]),
    "amount": rng.lognormal(3, 1, n).round(2),
    "qty": rng.integers(1, 10, n),
})
'''

MEMORY = DATA + r'''
def mb(d):
    return round(d.memory_usage(deep=True).sum() / 1e6, 1)   # deep=True counts the strings

print("as built (pandas 3 str):", mb(df), "MB")
print("text as object         :", mb(df.astype({"region": object, "status": object})), "MB")

cat = df.astype({"region": "category", "status": "category"})
print("text as category       :", mb(cat), "MB")

small = cat.assign(order_id=pd.to_numeric(cat["order_id"], downcast="unsigned"),
                   customer=pd.to_numeric(cat["customer"], downcast="unsigned"),
                   qty=cat["qty"].astype("int8"))
print("+ integers downcast    :", mb(small), "MB")
print(small.dtypes.astype(str).to_dict())
'''

FLOAT32 = r'''
import numpy as np

# float32 has a 24-bit significand: about 7 significant digits.
print(np.float32(16_777_216) + np.float32(1))       # 2**24 + 1 is not representable
print(np.float32(123_456.78))                       # pennies on a six-figure amount
print(np.float32(0.1) == 0.1)
'''

LOOPS = DATA + r'''
import time
d = df.head(100_000)

def timed(f):
    s = time.perf_counter(); r = f(); return time.perf_counter() - s, r

t_iter, _ = timed(lambda: [r["amount"] * r["qty"] if r["status"] == "paid" else 0.0
                           for _, r in d.head(10_000).iterrows()])
t_iter *= 10                                                         # 10,000 rows timed, scaled
t_tup, a = timed(lambda: [r.amount * r.qty if r.status == "paid" else 0.0 for r in d.itertuples()])
t_zip, b = timed(lambda: [x * q if s == "paid" else 0.0 for x, q, s in zip(d["amount"], d["qty"], d["status"])])
t_vec, c = timed(lambda: np.where(d["status"].eq("paid"), d["amount"] * d["qty"], 0.0))

assert np.allclose(a, c) and np.allclose(b, c)
for name, t in [("iterrows (scaled)", t_iter), ("itertuples", t_tup), ("zip over columns", t_zip), ("vectorised", t_vec)]:
    print(f"{name:18s} {t * 1000:8.1f} ms   {t / t_vec:6.0f}x")
'''

CHUNKS = DATA + r'''
import tracemalloc

df.to_csv("orders.csv", index=False)

def peak_mb(f):
    tracemalloc.start()
    result = f()
    peak = tracemalloc.get_traced_memory()[1]
    tracemalloc.stop()
    return round(peak / 1e6, 1), result

def whole():
    return pd.read_csv("orders.csv").query("status == 'paid'").groupby("region")["amount"].sum()

def chunked():
    total = None
    for chunk in pd.read_csv("orders.csv", usecols=["region", "status", "amount"], chunksize=200_000):
        part = chunk[chunk["status"] == "paid"].groupby("region")["amount"].sum()
        total = part if total is None else total.add(part, fill_value=0)
    return total

m1, r1 = peak_mb(whole)
m2, r2 = peak_mb(chunked)
print("whole file peak:", m1, "MB    chunked peak:", m2, "MB")
print("same answer:", np.allclose(r1.sort_index(), r2.sort_index()))
print(r2.round(2).to_dict())
'''

ENGINES = DATA + r'''
import time
import duckdb
import polars as pl

df.to_parquet("orders.parquet")

def best(f, k=3):
    times = []
    for _ in range(k):
        s = time.perf_counter(); r = f(); times.append(time.perf_counter() - s)
    return min(times) * 1000, r

pandas_q = lambda: (pd.read_parquet("orders.parquet", columns=["region", "status", "amount"])
                      .query("status == 'paid'").groupby("region")["amount"].sum())
polars_q = lambda: (pl.scan_parquet("orders.parquet")               # lazy: a plan, not data
                      .filter(pl.col("status") == "paid")
                      .group_by("region").agg(pl.col("amount").sum())
                      .collect())
duck_q = lambda: duckdb.sql("""SELECT region, sum(amount) AS amount FROM 'orders.parquet'
                               WHERE status = 'paid' GROUP BY region""").df()

t_pd, r_pd = best(pandas_q)
t_pl, r_pl = best(polars_q)
t_dk, r_dk = best(duck_q)
print(f"pandas  {t_pd:6.0f} ms\npolars  {t_pl:6.0f} ms\nduckdb  {t_dk:6.0f} ms")

same = (r_pd.round(2).to_dict()
        == dict(zip(r_pl["region"], r_pl["amount"].round(2)))
        == dict(zip(r_dk["region"], r_dk["amount"].round(2))))
print("same answer from all three:", same)
plan = (pl.scan_parquet("orders.parquet").filter(pl.col("status") == "paid")
        .group_by("region").agg(pl.col("amount").sum()).explain())
print("\n".join(l for l in plan.splitlines() if "SCAN" in l or "PROJECT" in l or "SELECTION" in l))
'''


import math

LOOPS_BLOCK = code("the same calculation four ways, on 100,000 rows", LOOPS,
         caption="**All four give the same numbers; the vectorised one is hundreds of times faster than `iterrows`.** `itertuples` and `zip` are the right tools when a loop is unavoidable — calling an API per row, say — but for arithmetic and conditions, `np.where` and column operations are the answer. Exact timings vary by machine; the ordering does not.")


def loop_plot():
    """Bars from the timings the block above actually printed."""
    ms = {}
    for line in LOOPS_BLOCK["out"].splitlines():
        name, rest = line[:18].strip(), line[18:].split()
        ms[name] = float(rest[0])
    names = ["iterrows (scaled)", "itertuples", "zip over columns", "vectorised"]
    tones = ["crit", "warn", "warn", "good"]
    notes = [
        f"**`iterrows`: {ms[names[0]]:,.0f} ms per 100,000 rows.** Each row becomes a Series with an index — the most expensive way to read a value.",
        f"**`itertuples`: {ms[names[1]]:,.0f} ms**, about {ms[names[0]] / ms[names[1]]:.0f} times faster. Named tuples are cheap, but there is still one Python step per row.",
        f"**`zip` over columns: {ms[names[2]]:,.0f} ms**, because nothing is built per row except the loop variables.",
        f"**Vectorised: {ms[names[3]]:,.1f} ms.** One compiled loop per column operation, {ms[names[0]] / ms[names[3]]:,.0f} times faster than `iterrows`.",
    ]
    frames = []
    for k in range(4):
        bars = [{"x0": i - 0.35, "x1": i + 0.35, "y": round(math.log10(ms[names[i]]), 3), "tone": tones[i]} for i in range(k + 1)]
        frames.append({"label": names[k], "bars": bars, "note": notes[k]})
    top = math.ceil(math.log10(ms[names[0]]) + 0.3)
    return PLOT("Time per 100,000 rows, log scale", "Bars are the timings printed by the block above, on a log scale: each gridline is ten times slower than the one below.",
                frames, xlim=(-0.6, 3.6), ylim=(0, top), xlabel="0 iterrows · 1 itertuples · 2 zip · 3 vectorised",
                ylabel="log10(ms)", hint="Step through the four approaches.")


EXSOL = r'''
import time
import numpy as np
import pandas as pd


def make(n=300_000, seed=0):
    rng = np.random.default_rng(seed)
    return pd.DataFrame({
        "customer": rng.integers(0, 20_000, n).astype(str),
        "region": rng.choice(["north", "south", "east", "west"], n).astype(object),
        "status": rng.choice(["paid", "refunded", "pending"], n, p=[0.85, 0.10, 0.05]).astype(object),
        "amount": rng.lognormal(3, 1, n).round(2),
        "qty": rng.integers(1, 10, n),
    })


def report_slow(df):
    """As submitted: a row loop and a dict of running totals."""
    totals = {}
    for _, r in df.iterrows():
        if r["status"] != "paid":
            continue
        key = (r["region"], r["customer"])
        totals[key] = totals.get(key, 0.0) + r["amount"] * r["qty"]
    out = pd.Series(totals, name="revenue")
    out.index.names = ["region", "customer"]
    by_region = out.groupby(level="region").agg(customers="size", revenue="sum")
    return by_region.sort_index()


def report_fast(df):
    paid = df.loc[df["status"] == "paid", ["region", "customer", "amount", "qty"]]
    per_customer = (paid.assign(revenue=paid["amount"] * paid["qty"])
                        .groupby(["region", "customer"], observed=True)["revenue"].sum())
    return per_customer.groupby(level="region", observed=True).agg(customers="size", revenue="sum").sort_index()


def shrink(df):
    return df.astype({"region": "category", "status": "category", "customer": "category"}).assign(
        qty=df["qty"].astype("int8"))


df = make()
small = shrink(df)
mb = lambda d: d.memory_usage(deep=True).sum() / 1e6

s = time.perf_counter(); slow = report_slow(df.head(30_000)); t_slow = (time.perf_counter() - s) * 10
s = time.perf_counter(); fast = report_fast(small); t_fast = time.perf_counter() - s

print(fast.round(2))
print(f"memory: {mb(df):.1f} MB -> {mb(small):.1f} MB")
print(f"slow (30k rows, scaled): {t_slow:.2f}s   fast: {t_fast * 1000:.0f} ms   ~{t_slow / t_fast:.0f}x")

# tests: identical answers first, speed second
check = report_fast(shrink(df.head(30_000)))
pd.testing.assert_frame_equal(slow, check.rename_axis("region").astype(slow.dtypes), check_index_type=False,
                              check_categorical=False)
assert mb(small) < mb(df) / 2
assert t_slow / t_fast > 20
print("all checks passed")
'''

blocks = [
    H2("01", "memory", "Memory: measure first, then choose the dtypes"),
    P("**A DataFrame's memory is the sum of its columns, and each column's cost is set by its dtype.** Integers and floats cost 8 bytes per value by default. Text costs whatever the strings take, which `memory_usage(deep=True)` measures and `deep=False` does not. Repeated text — a region, a status — is cheapest as a category, which stores each distinct value once and an integer code per row."),
    code("one million orders under four dtype choices", MEMORY,
         caption="**The same million rows take 139 MB with text as Python objects, 57 MB as pandas 3's Arrow-backed `str`, 34 MB with the repeated text as categories, and 19 MB once the integers fit their range.** `downcast=\"unsigned\"` picked `uint32` because the ids fit; `qty` fits in `int8`. The amount stays `float64`, for the reason in the next block."),
    code("why money does not go into float32", FLOAT32,
         caption="**float32 cannot represent 16,777,217, and a six-figure amount loses its pennies**: 123,456.78 is stored as 123,456.78125. Downcast identifiers and counts; keep money in `float64`, or in integer pence."),
    TABLE(["Column holds", "Default dtype", "Better", "Saves"],
          [["A few distinct strings, repeated", "`str`", "`category`", "Most of it"],
           ["Ids or counts with a known range", "`int64`", "`int32` / `uint32` / `int8`", "Half to seven-eighths"],
           ["Unique strings (names, emails)", "`str`", "Leave it", "Category would cost more"],
           ["Money", "`float64`", "Leave it, or integer pence", "Never downcast"],
           ["Flags", "`bool` or `object`", "`bool`", "Most of it if it was object"]],
          caption="Category helps only when values repeat. A column of a million unique ids as a category stores a million categories plus a million codes."),

    H2("02", "loops", "Vectorise before you optimise anything else"),
    P("**The largest speedup available in pandas is almost always removing a Python loop over rows.** `iterrows` builds a Series for every row; `itertuples` builds a lighter tuple; `zip` over columns builds nothing but still runs Python for each row. A vectorised expression runs one compiled loop over each column."),
    LOOPS_BLOCK,
    loop_plot(),

    H2("03", "chunks", "Bigger than memory: chunks and pushed-down work"),
    P("**When a file is bigger than memory, read it in pieces and keep only what each piece contributes.** A sum, a count or a max can be computed per chunk and combined. A median or a distinct count cannot be combined that simply, and needs either a second pass or a tool built for it. Lesson 5.7 does the same thing in a database by pushing the work into the query."),
    code("one aggregation, whole file versus chunks: peak memory and answer", CHUNKS,
         caption="**Reading the whole file peaked at about ten times the memory of reading 200,000 rows at a time, and the answers are identical.** The chunked version also read only the three columns it needed. Each chunk's partial sums are added with `fill_value=0`, so a region missing from one chunk does not turn the total into NaN."),
    CALLOUT("trap", "Not every statistic combines across chunks",
            "Sums, counts, minimums and maximums combine: the total of the chunk totals is the total. A mean combines only as sum and count kept separately. A median, a percentile or a distinct count does not combine at all from per-chunk results — the median of chunk medians is not the median. Use an engine that handles it (DuckDB, Polars), or an approximate algorithm on purpose."),

    H2("04", "engines", "Polars and DuckDB: when pandas is not the right engine"),
    P("**Polars and DuckDB are columnar engines that plan a query before running it.** Given a filter and an aggregation, they read only the columns and row groups the query needs, run on all cores, and never build the full table in memory. Polars has a DataFrame API with a lazy mode; DuckDB is SQL that reads Parquet, CSV and pandas frames directly."),
    code("the same question in pandas, Polars and DuckDB", ENGINES,
         caption="**All three return the same totals; Polars and DuckDB return them several times faster** than pandas reading the same Parquet file, because they push the filter and the column selection into the scan and use every core. The last three lines come from Polars' query plan: the Parquet scan reads only the columns it needs (`PROJECT`), and the filter is applied during the read (`SELECTION`), not after."),
    TABLE(["Situation", "Use", "Why"],
          [["Fits in memory with room to spare; interactive work", "pandas", "Richest API; everything else in this course"],
           ["Larger than comfortable, single machine, DataFrame style", "Polars (lazy)", "Query planning, multi-core, streaming for larger-than-memory"],
           ["Larger than comfortable, SQL is natural, files on disk", "DuckDB", "SQL over Parquet/CSV with no load step; hands results to pandas"],
           ["Larger than one machine, or already on a cluster", "Spark, or Dask for a pandas-like API", "Distributed; real overhead below tens of GB"],
           ["Exchanging data between these tools", "Arrow / Parquet", "Zero-copy or near it between all of them"]],
          caption="Moving to a new engine is a cost. Measure first: often dtypes, column selection and removing a loop are enough."),
    DIAGRAM("flow", "Where to look, in order", "Each step is cheaper than the next and usually enough on its own.",
            nodes=[{"id": "a", "label": "measure", "sub": "time + memory_usage(deep)", "tone": "accent"},
                   {"id": "b", "label": "remove row loops", "sub": "vectorise", "tone": "teal"},
                   {"id": "c", "label": "fix dtypes", "sub": "category, downcast ints", "tone": "teal"},
                   {"id": "d", "label": "read less", "sub": "columns=, Parquet, chunks", "tone": "teal"},
                   {"id": "e", "label": "change engine", "sub": "Polars / DuckDB", "tone": "violet"},
                   {"id": "f", "label": "distribute", "sub": "Spark / Dask", "tone": "warn"}],
            edges=[["a", "b"], ["b", "c"], ["c", "d"], ["d", "e"], ["e", "f"]], cols=6),

    H2("05", "practice", "Practice"),
    EX("Make a slow report fast without changing its answer", "core", 35,
       ["A colleague's revenue report loops over 300,000 orders with `iterrows`, keeps running totals in a dict, and takes many seconds. Rewrite it so it returns exactly the same frame — customers and revenue per region, paid orders only — at least twenty times faster, on a frame that takes less than half the memory."],
       ["`report_fast` returns a frame equal to `report_slow`'s on the same rows.",
        "No Python loop over rows.",
        "Text columns that repeat become categories; `qty` is downcast.",
        "The speedup and the memory saving are measured and asserted.",
        "Equality is tested before speed."],
       "`groupby([\"region\", \"customer\"])` then a second `groupby(level=\"region\")` reproduces the dict-then-group logic. With category keys, pass `observed=True` so empty combinations do not appear.",
       solution("fast_report.py", EXSOL, [
           P("**Equality is asserted before speed.** A fast report that differs in one region is a different report; the test compares the two on the same 30,000 rows before any timing matters."),
           P("**`observed=True` matters once the keys are categories.** Without it, `groupby` on two categoricals produces every region × customer combination, most of them empty, and the customer count per region would be wrong."),
           P("**The slow version was timed on 30,000 rows and scaled**, because running it on all 300,000 would take long enough to be its own problem. The ratio is what the test checks."),
       ])),
    CALLOUT("scenario", "Incident: the nightly job that outgrew its machine",
            "**Symptom.** A nightly aggregation that had run for two years started failing with out-of-memory errors after a busy quarter.",
            "**Mechanism.** It read a full year of CSV into pandas, with every text column as Python objects, to compute monthly totals. The data had grown by a third; the memory had not.",
            "**Fix.** The CSV became partitioned Parquet; the job reads only the four columns it needs, with categories for the repeated text, and the monthly totals moved to a DuckDB query over the files. Peak memory fell by over 90% and the runtime from forty minutes to under two."),
]

L = lesson(
    "9.1",
    lede="**Most slow pandas code is slow for one of three reasons: a Python loop over rows, columns stored in a wasteful dtype, or reading far more data than the question needs.** This lesson measures each, fixes each, and then shows where a different engine — Polars or DuckDB — is worth the switch.",
    objectives=[
        "Measure a frame's real memory and cut it with categories and downcast integers",
        "Explain why float32 is wrong for money",
        "Replace row loops with vectorised expressions and measure the difference",
        "Aggregate a file larger than memory in chunks, and know which statistics combine",
        "Run the same query in pandas, Polars and DuckDB, and choose between them",
    ],
    prerequisites=["3.3", "5.4", "5.7"],
    blocks=blocks,
    takeaways=[
        "**Measure with `memory_usage(deep=True)` and a timer before changing anything.**",
        "**Repeated text as `category`, ids and counts downcast; money stays `float64` or integer pence.**",
        "**Removing a row loop is usually the biggest win**: `iterrows` is hundreds of times slower than a vectorised expression.",
        "**Read less**: `columns=`, Parquet, and chunks for files bigger than memory.",
        "**Sums, counts, min and max combine across chunks; medians and distinct counts do not.**",
        "**Polars and DuckDB plan the query**, push filters and column selection into the scan, and use every core.",
        "**Change engine after the cheap fixes**, and distribute only when one machine is truly not enough.",
    ],
    quiz=[
        Q("`df.memory_usage()` reports 16 MB but the process uses far more. Why?",
          ["The index is counted twice in the total", "Without deep=True strings are skipped", "pandas copies the frame when it measures", "Categories are not counted in the result"], 1,
          "By default `memory_usage` counts only the fixed-size part of each column. For text, the strings themselves are elsewhere; `deep=True` measures them, and it is the number to trust."),
        Q("Which column is a bad candidate for `category`?",
          ["Region, with 4 distinct values", "Email addresses, all of them unique", "Order status, with 3 distinct values", "Country code, with about 200 values"], 1,
          "A category stores each distinct value once plus a code per row. With every value distinct, it stores all the values and the codes too, so it costs more than plain text."),
        Q("A file is processed in chunks. Which statistic can be combined from per-chunk results?",
          ["The median of the amount column", "The total of the amount column", "The number of distinct customers", "The 95th percentile of amounts"], 1,
          "The total of chunk totals is the total. A median, a percentile or a distinct count cannot be recovered from per-chunk values: the median of medians is not the median, and the same customer can appear in several chunks."),
        Q("Why can Polars' lazy query beat pandas on the same Parquet file?",
          ["Polars caches every file it reads", "It plans, then reads only what it needs", "Parquet files are faster in Polars' own format", "pandas reads Parquet in a single row group"], 1,
          "A lazy query is a plan. Polars sees the filter and the columns before it reads, pushes both into the Parquet scan, and runs the aggregation on all cores, so it never materialises the full table."),
    ],
    interview=[
        IQ("core", "A pandas job is slow. How do you approach it?",
           "Measure first: time each step and check `memory_usage(deep=True)`. Then, in order of cost: remove Python loops over rows; fix dtypes, with categories for repeated text and downcast integers; read less, with only the needed columns and Parquet instead of CSV. Only if that is not enough do I move the heavy part to Polars or DuckDB, and only past a single machine to Spark.",
           "Saying 'measure first' and giving an order of fixes by cost is what interviewers want to hear."),
        IQ("core", "How would you compute a total over a 50 GB CSV on a 16 GB laptop?",
           "Read it in chunks with only the needed columns, aggregate each chunk, and combine the partial results — that works for sums, counts, min and max. Better, convert it once to partitioned Parquet and run the aggregation in DuckDB or Polars' streaming engine, which read only the needed columns and handle combinations a hand-written chunk loop cannot, such as medians and distinct counts.",
           "Naming which statistics cannot be combined across chunks shows real understanding."),
        IQ("advanced", "When would you not switch from pandas to Polars or Spark?",
           "When the data fits in memory comfortably and the slowness has a cheaper cause: a loop, object dtypes, or reading unneeded columns. When the team and the downstream code are pandas-based, because a second engine is a maintenance cost. And Spark below tens of gigabytes, where cluster overhead outweighs the gain. I switch when I have measured that the engine, not my code, is the limit.",
           "Mentioning the maintenance cost of a second engine is the senior-level point."),
    ],
)

emit(L, "courses/data/lessons/09_production/9.1.js", "Performance: Memory, Vectorisation, Chunks, Polars and DuckDB")
