"""Lesson 0.3 — pandas in One Sitting: Read, Inspect, Select, Change, Save."""
import json

from mk import (CALLOUT, DIAGRAM, DL, EX, GRID, H2, IQ, P, Q, TABLE, code, df_cells, emit, lesson, run, solution)

DATA = '''
import io
import pandas as pd

CSV = """order_id,Customer Name,region,amount,placed,status
A1,Asha Rao,north,120.00,2026-03-01,paid
A2,Lee Min,south,75.50,2026-03-02,paid
A3,J. Ortiz,north,,2026-03-02,pending
A4,Mei Chen,east,300.00,2026-03-03,paid
A5,Tom Hale,south,24.50,2026-03-04,refunded
A6,Ravi K,north,64.00,2026-03-05,paid
"""
'''

READ = DATA + r'''
df = pd.read_csv(io.StringIO(CSV), parse_dates=["placed"])

print(df.shape)                 # (rows, columns)
print(df.head(3))
print()
df.info()
'''

DESCRIBE = DATA + r'''
df = pd.read_csv(io.StringIO(CSV), parse_dates=["placed"])

print(df.describe().round(2))
print()
print(df["region"].value_counts())
print()
print("missing per column:", df.isna().sum().to_dict())
print("distinct statuses :", df["status"].unique().tolist())
'''

SELECT = DATA + r'''
df = pd.read_csv(io.StringIO(CSV), parse_dates=["placed"])

# COLUMNS: one name gives a Series, a list of names gives a DataFrame.
print(type(df["amount"]).__name__, type(df[["order_id", "amount"]]).__name__)

# ROWS BY CONDITION: a boolean mask, one True/False per row.
mask = df["amount"] > 70
print(mask.tolist())
print(df[mask][["order_id", "amount"]])

# SEVERAL CONDITIONS: & and |, each condition in parentheses.
print(df[(df["region"] == "north") & (df["status"] == "paid")]["order_id"].tolist())

# MEMBERSHIP AND RANGES:
print(df[df["status"].isin(["pending", "refunded"])]["order_id"].tolist())
print(df[df["amount"].between(50, 150)]["order_id"].tolist())

# .loc: rows and columns BY LABEL, in one call.  .iloc: BY POSITION.
print(df.loc[df["amount"] > 70, ["order_id", "region"]].to_dict("list"))
print(df.iloc[0:2, 0:3])
'''

CHANGE_STEPS = DATA + r'''
import json
df = pd.read_csv(io.StringIO(CSV), parse_dates=["placed"])
show = lambda d: json.loads(d.assign(**{c: d[c].dt.strftime("%m-%d") for c in d.select_dtypes("datetime").columns}).to_json(orient="split", date_format="iso"))
out = [show(df)]
df = df.rename(columns={"Customer Name": "customer"}); out.append(show(df))
df = df.assign(amount=df["amount"].fillna(0.0)); out.append(show(df))
df = df.assign(net=df["amount"].where(df["status"] != "refunded", 0.0)); out.append(show(df))
df = df.drop(columns=["status"]); out.append(show(df))
df = df.astype({"region": "category"}); out.append(show(df)); out.append(str(df.dtypes.to_dict()))
df = df.sort_values("net", ascending=False); out.append(show(df))
df = df.set_index("order_id"); out.append(show(df))
print(json.dumps(out))
'''


def change_grid():
    d = json.loads(run(CHANGE_STEPS))
    notes = [
        ("**The frame as read.** Six rows, six columns. One column name has a space and capitals, one amount is missing (`NaN`), and the status column holds a value — `refunded` — that should not count as revenue.", [], []),
        ("**`rename(columns={...})`.** The awkward header becomes `customer`, so it can be used as `df.customer` and typed without quotes and spaces. Nothing else changes.", [], [[r, 1] for r in range(6)]),
        ("**`fillna(0.0)` on one column.** A3's missing amount becomes 0.0. This is a decision — \"no amount recorded means nothing was charged\" — and it belongs in a comment in real code. Lesson 6.6 covers when it is the wrong decision.", [[2, 3]], []),
        ("**`assign(net=...)` adds a derived column.** `where` keeps the amount where the condition is true and puts 0.0 elsewhere, so the refunded order contributes nothing. `assign` returns a new frame and leaves the old one alone.", [], [[r, 6] for r in range(6)]),
        ("**`drop(columns=[...])`.** Status has done its job and is removed. Dropping columns you no longer need keeps the frame readable and smaller.", [], []),
        ("**`astype({...})` changes a dtype.** Region becomes a categorical: the same values, stored as small integer codes plus one list of the three names. The table looks identical; `dtypes` shows the difference.", [], [[r, 2] for r in range(6)]),
        ("**`sort_values(\"net\", ascending=False)`.** Rows are reordered by net revenue. Notice the row labels move with their rows — sorting never renumbers the index.", [], [[r, 5] for r in range(6)]),
        ("**`set_index(\"order_id\")`.** The order id becomes the row label, so `df.loc[\"A4\"]` finds a row by its id. `reset_index()` would turn it back into a column.", [], []),
    ]
    frames = []
    k = 0
    for i, (note, crit, good) in enumerate(notes):
        cells = df_cells(d[k])
        k += 1
        if i == 5:
            dt = d[k]
            k += 1
            cells["vars"] = "region: category · amount, net: float64 · placed: datetime64"
        f = dict(cells, note=note)
        if crit:
            f["crit"] = crit
        if good:
            f["good"] = good
        frames.append(f)
    return GRID("Changing a frame, one method at a time", "Eight steps on the order table. Each frame is the frame pandas returned after that one call; the highlighted cells are the ones the step changed.", frames, hint="Eight steps")


GROUP = DATA + r'''
df = (pd.read_csv(io.StringIO(CSV), parse_dates=["placed"])
        .rename(columns={"Customer Name": "customer"}))

paid = df[df["status"] == "paid"]
summary = (paid.groupby("region")
               .agg(orders=("order_id", "count"), revenue=("amount", "sum"),
                    average=("amount", "mean"))
               .round(2)
               .sort_values("revenue", ascending=False))
print(summary)
print()
print("check:", summary["revenue"].sum(), "==", paid["amount"].sum())

summary.to_csv("revenue_by_region.csv")
print(open("revenue_by_region.csv").read())
back = pd.read_csv("revenue_by_region.csv", index_col="region")
print("round trip equal:", back.equals(summary))
'''

EXSOL = r'''
import io
import pandas as pd

CSV = """emp_id,Full Name,dept,salary,start_date,active
E1,Ana Silva,eng,95000,2021-04-12,yes
E2,Bo Chen,sales,,2023-01-09,yes
E3,Cy Patel,eng,105000,2019-11-01,no
E4,Di Moss,ops,61000,2024-06-17,yes
E5,Ed Kim,sales,72000,2022-02-28,yes
"""

def load(text: str) -> pd.DataFrame:
    return (pd.read_csv(io.StringIO(text), parse_dates=["start_date"])
              .rename(columns={"Full Name": "name"})
              .assign(active=lambda d: d["active"].eq("yes")))

def headcount_report(df: pd.DataFrame, as_of: str) -> pd.DataFrame:
    current = df[df["active"]]
    years = (pd.Timestamp(as_of) - current["start_date"]).dt.days / 365.25
    return (current.assign(tenure_years=years.round(1))
                   .groupby("dept")
                   .agg(people=("emp_id", "count"),
                        salary_known=("salary", "count"),
                        mean_salary=("salary", "mean"),
                        mean_tenure=("tenure_years", "mean"))
                   .round(1)
                   .sort_values("people", ascending=False))

df = load(CSV)
print(df.dtypes.astype(str).to_dict())
report = headcount_report(df, "2026-03-01")
print(report)

# tests
assert list(df.columns) == ["emp_id", "name", "dept", "salary", "start_date", "active"]
assert df["active"].dtype == bool
assert report.loc["sales", "people"] == 2 and report.loc["sales", "salary_known"] == 1
assert "E3" not in df[df["active"]]["emp_id"].tolist()
assert report["people"].sum() == df["active"].sum()
empty = headcount_report(df.iloc[0:0], "2026-03-01")
assert empty.empty
print("all checks passed")
'''

blocks = [
    H2("01", "read", "Read and look"),
    P("**pandas gives you two objects: a `Series`, which is one labelled column, and a `DataFrame`, which is a table of Series sharing one set of row labels (the index).** Almost every session starts the same way: read the file, then look at it in four ways before changing anything."),
    DL(("`pd.read_csv(path)`", "Reads a CSV into a DataFrame. `parse_dates=[...]` turns named columns into datetimes; module 5 covers the rest of its decisions."),
       ("`df.shape`", "`(rows, columns)` — the first sanity check against what you expected."),
       ("`df.head(n)` / `df.tail(n)`", "The first or last n rows, to see what the values actually look like."),
       ("`df.info()`", "Each column's name, non-null count and dtype, plus memory. A column you expected to be numeric showing `object` or `str` means something in it is not a number."),
       ("`df.describe()`", "Count, mean, spread and quartiles of the numeric columns: the fastest way to see an impossible minimum or a missing-value count.")),
    code("read a file and take the first look", READ,
         caption="**`info()` already shows a problem: `amount` has 5 non-null values out of 6.** It also shows that `placed` is a datetime, because `parse_dates` asked for it, and that the text columns are `str`, pandas 3's dedicated string dtype."),
    code("summaries, counts and the missing-value check", DESCRIBE,
         caption="**`describe()` counts 5 amounts, not 6** — the quickest way to notice a missing value — and `value_counts()` shows the regions are unbalanced. `unique()` lists the statuses, and `refunded` is the one that should not count as revenue."),
    CALLOUT("insight", "Look before you change",
            "Five minutes with `shape`, `head`, `info`, `describe` and `value_counts` tells you the size, the types, the gaps and the categories. Lesson 6.1 turns this into a full profiling sequence for a dataset you have never seen."),

    H2("02", "select", "Select columns and filter rows"),
    P("**Selecting a column uses its name in square brackets; filtering rows uses a boolean mask — a Series of `True`/`False`, one per row.** Conditions combine with `&` (and) and `|` (or), and each condition needs its own parentheses because `&` binds more tightly than `>`."),
    code("columns, masks, several conditions, isin, between, loc and iloc", SELECT,
         caption="**A mask is just a column of booleans**, so it can be printed, stored and combined. `.loc[rows, columns]` selects by label in one call and is the form to use whenever you will assign into the result; lesson 3.2 explains why."),
    TABLE(["You want", "Write", "Not"],
          [["Rows where two things hold", "`df[(a > 1) & (b == 'x')]`", "`df[a > 1 and b == 'x']` — raises"],
           ["Rows where a value is one of several", "`df[df.c.isin(['p', 'q'])]`", "a chain of `|` comparisons"],
           ["Rows in a range, inclusive", "`df[df.c.between(50, 150)]`", "`(df.c >= 50) & (df.c <= 150)` — works, but longer"],
           ["Some rows and some columns", "`df.loc[mask, ['a', 'b']]`", "`df[mask][['a', 'b']]` — fine to read, wrong to assign into"],
           ["The first n rows by position", "`df.iloc[:n]`", "`df[:n]` — works, but `[]` means different things in different places"]],
          caption="Python's `and` and `or` ask a whole Series to be one True or False, which it cannot be, so pandas raises `ValueError: The truth value of a Series is ambiguous`."),
    CALLOUT("trap", "Missing values are not False",
            "A comparison with a missing value is `False`, so `df[df.amount > 70]` silently excludes A3, whose amount is missing — and so does `df[df.amount <= 70]`. The two filters together cover five rows, not six. When a column has gaps, decide what a missing value should mean before you filter on it."),

    H2("03", "change", "Change columns"),
    P("**Most changes are one method call that returns a new frame**: rename columns, fill a gap, add a derived column, drop a column, change a type, sort, set the index. Writing each as its own step, and keeping the original, makes every decision visible and reversible."),
    change_grid(),
    code("the same eight steps as one readable chain", DATA + r'''
df = pd.read_csv(io.StringIO(CSV), parse_dates=["placed"])
tidy = (df.rename(columns={"Customer Name": "customer"})
          .assign(amount=lambda d: d["amount"].fillna(0.0))          # no amount recorded -> 0
          .assign(net=lambda d: d["amount"].where(d["status"] != "refunded", 0.0))
          .drop(columns=["status"])
          .astype({"region": "category"})
          .sort_values("net", ascending=False)
          .set_index("order_id"))
print(tidy)
print(tidy.dtypes.astype(str).to_dict())
print("original untouched:", df.columns.tolist())
''', caption="**Each line is one decision, and the original `df` is unchanged**, so the chain can be re-run after any line is corrected. The `lambda d:` form refers to the frame as it is at that point in the chain; lesson 4.6 covers chaining in depth."),

    H2("04", "summarise", "Summarise and save"),
    P("**`groupby` splits the rows by a column's values, applies an aggregation to each group, and combines the results into a new frame** — one row per group. Named aggregations, `new_name=(column, function)`, say exactly which column is summarised and how. Module 4 covers groupby properly; this is the shape you will use most."),
    DIAGRAM("flow", "Split, apply, combine", "groupby never loops in your code: pandas finds the groups once, runs the aggregation on each, and stacks the results with the group keys as the new index.",
            nodes=[{"id": "a", "label": "paid orders", "sub": "4 rows", "tone": "accent"}, {"id": "b", "label": "split by region", "sub": "north 2 · south 1 · east 1", "tone": "violet"},
                   {"id": "c", "label": "apply", "sub": "count, sum, mean", "tone": "teal"}, {"id": "d", "label": "combine", "sub": "one row per region", "tone": "good"}],
            edges=[["a", "b"], ["b", "c"], ["c", "d"]], cols=4),
    code("revenue by region, checked, written and read back", GROUP,
         caption="**The check line is the habit to copy: the grouped total equals the total of the rows it came from.** Writing with the index (the default) keeps `region` as the first column, and `index_col=\"region\"` restores it on the way back in, so the round trip is exact."),
    CALLOUT("mental", "The five-step session",
            "**Read** with the types you know (`parse_dates`). **Look** with `shape`, `info`, `describe`, `value_counts`. **Select** with masks and `.loc`. **Change** with one method per decision, on a new frame. **Summarise** with `groupby` and check the total. Everything in modules 3–6 is a deeper version of one of these five."),

    H2("05", "practice", "Practice"),
    EX("A first headcount report", "foundation", 25,
       ["HR sends a small employee extract. Load it, tidy it and produce one row per department for active employees: head count, how many salaries are known, mean salary and mean tenure in years as of 1 March 2026.",
        code("employees.csv", '''emp_id,Full Name,dept,salary,start_date,active
E1,Ana Silva,eng,95000,2021-04-12,yes
E2,Bo Chen,sales,,2023-01-09,yes
E3,Cy Patel,eng,105000,2019-11-01,no
E4,Di Moss,ops,61000,2024-06-17,yes
E5,Ed Kim,sales,72000,2022-02-28,yes''', out=False)],
       ["`load()` parses `start_date`, renames `Full Name` to `name`, and turns `active` into a real boolean.",
        "`headcount_report(df, as_of)` uses only active employees and returns columns `people, salary_known, mean_salary, mean_tenure`, sorted by `people`.",
        "A missing salary is not treated as zero: the mean uses only known salaries, and `salary_known` says how many that was.",
        "The total of `people` equals the number of active employees.",
        "An empty frame produces an empty report without raising."],
       "`count` on a column counts non-missing values, so `(\"salary\", \"count\")` is exactly \"how many salaries are known\", and `mean` already skips missing values.",
       solution("headcount.py", EXSOL, [
           P("**`eq(\"yes\")` makes `active` a real boolean**, so `df[df[\"active\"]]` works directly and a typo such as `\"Yes\"` would show up as `False` rather than as a third category."),
           P("**Not filling the missing salary was the decision that mattered.** Filling it with 0 would have pulled the sales mean down to 36,000; leaving it missing gives 72,000 from the one known salary, and `salary_known` tells the reader how thin that is."),
           P("**The reconciliation assertion — people sums to active employees — is the same check as the revenue total in section 04.** It catches a filter or a grouping key that dropped rows."),
       ])),

    CALLOUT("scenario", "Incident: the revenue figure that missed every refund",
            "**Symptom.** A weekly revenue report agreed with finance for months and then came in 6% high for two weeks running.",
            "**Mechanism.** The report summed the `amount` column for all orders. A new returns policy had increased refunds, and refunded orders kept their original amount with `status = \"refunded\"`. The difference had always been there; it only became large enough to notice.",
            "**Fix.** Revenue is computed from a `net` column that is zero for refunded orders, as in section 03, and the report prints the count of each status next to the total so a shift in the mix is visible. A reconciliation against finance's ledger runs each week."),
]

L = lesson(
    "0.3",
    lede="**Most pandas work is five moves: read a file, look at it, select the rows and columns you need, change them one decision at a time, and summarise.** This lesson does all five on one small table, so that the deeper lessons in modules 3 to 6 have something familiar to build on.",
    objectives=[
        "Read a CSV and inspect it with `shape`, `head`, `info`, `describe` and `value_counts`",
        "Select columns, and filter rows with masks, `isin`, `between`, `.loc` and `.iloc`",
        "Rename, fill, derive, drop, retype, sort and index columns, each as one step that returns a new frame",
        "Summarise with `groupby` and named aggregations, and check the totals reconcile",
        "Write a result to CSV and read it back unchanged",
    ],
    prerequisites=["0.2"],
    blocks=blocks,
    takeaways=[
        "**A `Series` is one labelled column; a `DataFrame` is a table of Series sharing an index.**",
        "**Look before changing**: `shape`, `head`, `info`, `describe` and `value_counts` show size, types, gaps and categories.",
        "**Filter with boolean masks, combined with `&` and `|`, each condition in parentheses.**",
        "**A comparison with a missing value is False**, so complementary filters can both exclude the same row.",
        "**Use `.loc[rows, columns]` to select by label in one call**, and always when assigning.",
        "**Each change is one method that returns a new frame**: `rename`, `fillna`, `assign`, `drop`, `astype`, `sort_values`, `set_index`.",
        "**Filling a missing value is a decision**, and it should be written where a reader can see it.",
        "**`groupby(...).agg(name=(column, function))` gives one row per group**, and the grouped total should equal the ungrouped total.",
    ],
    quiz=[
        Q("`df[df.amount > 70 and df.region == \"north\"]` raises. Why?",
          ["`region` needs to be a category type first", "`and` wants one True/False per Series", "`.loc` is required for two conditions", "Comparisons need `.values` on each side"], 1,
          "Python's `and` calls `bool()` on each side, and a Series of many booleans has no single truth value. `&` combines the masks element by element: `df[(df.amount > 70) & (df.region == \"north\")]`."),
        Q("A column has 100 rows, 4 of them missing. `df[df.x > 0]` has 60 rows and `df[df.x <= 0]` has 36. Where are the other 4?",
          ["They were silently dropped on read", "Missing values fail both tests", "They are counted in both of the filters", "pandas filled them with zeros first"], 1,
          "Any comparison with a missing value is False, so those 4 rows pass neither filter. Deciding what a missing value means — exclude, fill, or report — has to happen before filtering, or the gap disappears without a trace."),
        Q("What does `df.assign(net=...)` do to `df`?",
          ["It adds the column to `df` in place", "Nothing: it returns a new frame instead", "It replaces `df` with the new column only", "It raises unless `net` already exists"], 1,
          "`assign` returns a new DataFrame with the column added and leaves the original untouched — which is what lets the steps be written as a chain and re-run from the original."),
        Q("Revenue by region sums to 559.5 but the paid orders sum to 583.5. What is the most likely cause?",
          ["Floating-point rounding in the sum", "The grouping key is missing in some rows", "`groupby` drops the largest group by default", "The CSV was written without its index"], 1,
          "`groupby` drops rows whose key is missing by default (`dropna=True`), so their amounts vanish from the grouped total. A difference of a whole order's amount is not rounding — and the reconciliation check is exactly what exposes it."),
    ],
    interview=[
        IQ("core", "What is the difference between `.loc` and `.iloc`?",
           "`.loc` selects by label — index labels, column names, or a boolean mask — and its slices include the end label. `.iloc` selects by integer position and its slices exclude the end, like Python. Use `.loc[mask, columns]` when assigning, so the write is one operation on the original frame.",
           "Mentioning that the two differ only when the index is not 0, 1, 2… — after a filter or a sort — shows you know where the confusion comes from."),
        IQ("core", "You open a new CSV in pandas. What do you look at first, and why?",
           "`shape` against what I expected; `head()` to see real values; `info()` for dtypes and non-null counts, because a numeric column read as text means bad values in it; `describe()` for impossible minimums and maximums; and `value_counts()` on the categorical columns for unexpected categories. Only then do I start changing anything.",
           "Naming what each check catches — rather than just listing methods — is what separates the answer."),
        IQ("advanced", "Why does `groupby(...).sum()` sometimes give a smaller total than `df[col].sum()`?",
           "Because `groupby` drops rows whose group key is missing unless you pass `dropna=False`. The rows still exist in the frame; they simply belong to no group. A reconciliation check — grouped total equals ungrouped total — catches it, and `dropna=False` keeps them as their own group.",
           "Adding that a categorical key with `observed=False` can do the opposite — add empty groups — shows you know both directions."),
    ],
)

emit(L, "courses/data/lessons/00_foundations/0.3.js", "pandas in One Sitting: Read, Inspect, Select, Change, Save")
