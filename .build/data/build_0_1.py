"""Lesson 0.1 — The Data Lifecycle and the Shapes Data Comes In."""
import json

from mk import (CALLOUT, DIAGRAM, DL, EX, GRID, H2, IQ, N, P, Q, TABLE, code, df_cells, emit, lesson, run, solution)

# --------------------------------------------------------------------------
# One order, followed through the lifecycle. Every frame below is the frame
# pandas produced at that stage.
LIFE = r'''
import json
import pandas as pd

raw = pd.DataFrame({
    "order_id": ["A-101", "A-102", "A-102", "A-103", "A-104"],
    "customer": [" Asha Rao", "LEE MIN", "LEE MIN", "j. ortiz", None],
    "amount":   ["1,250.00", "89.5", "89.5", "-40", "310"],
    "placed":   ["2026-03-01", "03/02/2026", "03/02/2026", "2026-03-04", "2026-03-05"],
    "country":  ["IN", "kr", "kr", "Mexico", "IN"],
})
out = {"raw": raw.to_dict("split")}

typed = raw.assign(
    amount=pd.to_numeric(raw["amount"].str.replace(",", ""), errors="coerce"),
    placed=pd.to_datetime(raw["placed"], format="mixed", dayfirst=False),
)
out["typed"] = typed.assign(placed=typed["placed"].dt.strftime("%Y-%m-%d")).to_dict("split")

clean = (typed.drop_duplicates()
              .assign(customer=lambda d: d["customer"].str.strip().str.title(),
                      country=lambda d: d["country"].str.upper().replace({"MEXICO": "MX"})))
out["clean"] = clean.assign(placed=clean["placed"].dt.strftime("%Y-%m-%d")).to_dict("split")

checks = clean.assign(
    ok_amount=clean["amount"] > 0,
    ok_customer=clean["customer"].notna(),
)
checks["valid"] = checks["ok_amount"] & checks["ok_customer"]
out["valid"] = checks[["order_id", "amount", "customer", "ok_amount", "ok_customer", "valid"]].to_dict("split")

ready = checks.loc[checks["valid"], ["order_id", "amount", "placed", "country"]].assign(
    weekday=lambda d: d["placed"].dt.day_name(),
    is_large=lambda d: d["amount"] >= 1000,
)
out["ready"] = ready.assign(placed=ready["placed"].dt.strftime("%Y-%m-%d")).to_dict("split")
out["quarantine"] = checks.loc[~checks["valid"], "order_id"].tolist()
print(json.dumps(out, default=str))
'''


def life_grid():
    d = json.loads(run(LIFE))
    f = []
    a = df_cells(d["raw"])
    a.update(note="**Raw: exactly what arrived.** Every column is text. The amount has a thousands separator, the dates use two formats, one order appears twice, the names and country codes are written three different ways, and one customer is missing. Nothing here is changed yet — the raw copy is kept as it arrived, so any later step can be re-run from it.",
             crit=[[2, 0], [2, 1], [2, 2], [2, 3], [2, 4]], warn=[[0, 2], [1, 3], [4, 1]], vars="5 rows · every dtype is text")
    f.append(a)
    b = df_cells(d["typed"])
    b.update(note="**Typed: parsing, not cleaning.** `to_numeric` removes the comma and turns the amount into a number; `to_datetime` reads both date formats. No value has been judged yet — `-40` is still there. Parsing answers \"what does this text mean?\"; it does not answer \"is it right?\".",
             good=[[r, 2] for r in range(5)] + [[r, 3] for r in range(5)], vars="amount: float64 · placed: datetime64")
    f.append(b)
    c = df_cells(d["clean"])
    c.update(note="**Clean: fixing what is inconsistent.** The exact duplicate of A-102 is dropped, names are stripped and title-cased, and country values are mapped onto one code list. Cleaning changes representation, not meaning: \"kr\" and \"KR\" were always the same country.",
             good=[[r, 1] for r in range(len(c["cells"]))] + [[r, 4] for r in range(len(c["cells"]))], vars=f"{len(c['cells'])} rows after dropping 1 duplicate")
    f.append(c)
    v = df_cells(d["valid"])
    bad = [r for r, row in enumerate(v["cells"]) if row[-1] is False]
    v.update(note="**Validated: checking rules the data must obey.** An amount must be positive and every order needs a customer. Two orders fail. They are not silently dropped or \"fixed\" — they go to a quarantine list with the rule they broke, so someone can find out why.",
             crit=[[r, c2] for r in bad for c2 in range(len(v["cells"][0]))], vars=f"quarantined: {', '.join(d['quarantine'])}")
    f.append(v)
    r = df_cells(d["ready"])
    r.update(note="**Ready: shaped for its use.** Only valid rows remain, and two derived columns are added for analysis — the weekday and a large-order flag. This is *transformation*: creating new representations for a purpose. The same clean table could be shaped differently for a different consumer.",
             good=[[i, 4] for i in range(len(r["cells"]))] + [[i, 5] for i in range(len(r["cells"]))], vars=f"{len(r['cells'])} rows ready · 2 derived columns")
    f.append(r)
    return GRID("One batch of orders, stage by stage", "Five orders taken through parsing, cleaning, validation and transformation. Every table is the one pandas produced at that stage; the code is in the next section.", f, hint="Five stages")


SHAPES = r'''
import json
import re
import pandas as pd

# The same kind of fact -- an order -- arriving in three shapes.

# 1. STRUCTURED: a row in a table. Fixed columns, one value per cell.
csv_row = "A-201,Asha Rao,1250.00,2026-03-01,IN"

# 2. SEMI-STRUCTURED: a JSON document. Keys describe the values, fields
#    can nest, and two documents need not have the same keys.
api_doc = '{"id": "A-202", "buyer": {"name": "Lee Min"}, "total": {"value": 89.5, "currency": "KRW"}, "ts": "2026-03-02T09:14:00Z"}'

# 3. UNSTRUCTURED: free text. Any structure has to be inferred.
email = "Hi, I'd like to order again - same as last time, about 310 dollars. Thanks, J. Ortiz (Mexico)"

records = []

order_id, customer, amount, placed, country = csv_row.split(",")
records.append({"source": "csv", "order_id": order_id, "customer": customer,
                "amount": float(amount), "placed": placed, "country": country})

doc = json.loads(api_doc)
records.append({"source": "json", "order_id": doc["id"], "customer": doc["buyer"]["name"],
                "amount": doc["total"]["value"], "placed": doc["ts"][:10], "country": None})

m = re.search(r"about (\d+) dollars", email)
records.append({"source": "text", "order_id": None, "customer": "J. Ortiz",
                "amount": float(m.group(1)) if m else None, "placed": None, "country": "MX"})

df = pd.DataFrame(records)
print(df.to_string(index=False))
print()
print("missing per column:", df.isna().sum()[lambda s: s > 0].to_dict())
'''

PIPE = r'''
import pandas as pd

def parse(raw: pd.DataFrame) -> pd.DataFrame:
    """Text -> types. Judges nothing."""
    return raw.assign(
        amount=pd.to_numeric(raw["amount"].str.replace(",", ""), errors="coerce"),
        placed=pd.to_datetime(raw["placed"], format="mixed"),
    )

def clean(df: pd.DataFrame) -> pd.DataFrame:
    """Same meaning, one representation."""
    return (df.drop_duplicates()
              .assign(customer=lambda d: d["customer"].str.strip().str.title(),
                      country=lambda d: d["country"].str.upper().replace({"MEXICO": "MX"})))

RULES = {
    "amount must be positive": lambda d: d["amount"] > 0,
    "customer is required":    lambda d: d["customer"].notna(),
}

def validate(df: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Split into rows that pass every rule and rows that do not, with the reason."""
    failed = pd.Series("", index=df.index)
    for name, rule in RULES.items():
        failed = failed.where(rule(df), failed + name + "; ")
    bad = df.assign(reason=failed.str.rstrip("; "))[failed != ""]
    return df[failed == ""], bad

def transform(df: pd.DataFrame) -> pd.DataFrame:
    """Shape for one consumer: a weekly sales report."""
    return df.assign(weekday=df["placed"].dt.day_name(), is_large=df["amount"] >= 1000)

raw = pd.DataFrame({
    "order_id": ["A-101", "A-102", "A-102", "A-103", "A-104"],
    "customer": [" Asha Rao", "LEE MIN", "LEE MIN", "j. ortiz", None],
    "amount":   ["1,250.00", "89.5", "89.5", "-40", "310"],
    "placed":   ["2026-03-01", "03/02/2026", "03/02/2026", "2026-03-04", "2026-03-05"],
    "country":  ["IN", "kr", "kr", "Mexico", "IN"],
})

good, quarantine = validate(clean(parse(raw)))
ready = transform(good)

print(ready[["order_id", "customer", "amount", "weekday", "is_large"]].to_string(index=False))
print()
print(quarantine[["order_id", "amount", "customer", "reason"]].to_string(index=False))
print()
print("raw rows:", len(raw), "| ready:", len(ready), "| quarantined:", len(quarantine),
      "| duplicates dropped:", len(raw) - len(ready) - len(quarantine))
'''

QUALITY = r'''
import pandas as pd

orders = pd.DataFrame({
    "order_id":    ["A1", "A2", "A2", "A4", "A5", "A6"],
    "customer_id": ["C1", "C2", "C2", "C9", None, "C3"],
    "amount":      [120.0, 75.5, 75.5, -10.0, 300.0, 64.0],
    "country":     ["IN", "IN", "IN", "UK", "GB", "IN"],
    "placed":      pd.to_datetime(["2026-03-01", "2026-03-02", "2026-03-02",
                                   "2026-03-03", "2031-01-01", "2026-03-04"]),
})
customers = pd.DataFrame({"customer_id": ["C1", "C2", "C3"]})
today = pd.Timestamp("2026-03-05")

report = {
    "completeness: customer_id present":   orders["customer_id"].notna().mean(),
    "uniqueness: order_id unique":         1 - orders["order_id"].duplicated().mean(),
    "validity: amount > 0":                (orders["amount"] > 0).mean(),
    "consistency: one code per country":   1 - orders["country"].isin(["UK"]).mean(),
    "timeliness: placed not in future":    (orders["placed"] <= today).mean(),
    "integrity: customer exists":          orders["customer_id"].isin(customers["customer_id"]).mean(),
}
for name, share in report.items():
    flag = "ok " if share == 1 else "FAIL"
    print(f"{flag}  {share:6.1%}  {name}")
'''

EXSOL = r'''
import io
import json
import re
import pandas as pd

CSV = """order_id,customer,amount,placed
B-1,Asha Rao,"1,200.50",2026-04-01
B-2,lee min,80,2026-04-01
B-2,lee min,80,2026-04-01
"""
JSONL = """{"id": "B-3", "buyer": {"name": "J. Ortiz"}, "total": 45.0, "ts": "2026-04-02T10:00:00Z"}
{"id": "B-4", "buyer": {}, "total": -5, "ts": "2026-04-02T11:30:00Z"}
"""
LOG = """2026-04-03 08:01:12 INFO order=B-5 customer="Mei Chen" amount=230.00
2026-04-03 08:02:40 WARN order=B-6 customer="" amount=abc
"""

def from_csv(text: str) -> pd.DataFrame:
    df = pd.read_csv(io.StringIO(text), dtype=str)
    return df.assign(source="csv")

def from_jsonl(text: str) -> pd.DataFrame:
    rows = []
    for line in text.splitlines():
        if not line.strip():
            continue
        d = json.loads(line)
        rows.append({"order_id": d.get("id"), "customer": d.get("buyer", {}).get("name"),
                     "amount": str(d.get("total")), "placed": d.get("ts", "")[:10]})
    return pd.DataFrame(rows).assign(source="jsonl")

LOG_RE = re.compile(r'^(?P<placed>\d{4}-\d{2}-\d{2}) \S+ \w+ order=(?P<order_id>\S+) '
                    r'customer="(?P<customer>[^"]*)" amount=(?P<amount>\S+)$')

def from_log(text: str) -> pd.DataFrame:
    rows = [m.groupdict() for m in map(LOG_RE.match, text.splitlines()) if m]
    return pd.DataFrame(rows).assign(source="log")

def unify(*frames: pd.DataFrame) -> pd.DataFrame:
    df = pd.concat(frames, ignore_index=True)
    return df.assign(
        customer=df["customer"].replace("", None).str.strip().str.title(),
        amount=pd.to_numeric(df["amount"].str.replace(",", ""), errors="coerce"),
        placed=pd.to_datetime(df["placed"], format="%Y-%m-%d"),
    ).drop_duplicates(subset=["order_id", "customer", "amount", "placed"])

def quality(df: pd.DataFrame) -> dict:
    return {
        "rows": len(df),
        "customer_missing": int(df["customer"].isna().sum()),
        "amount_unparseable": int(df["amount"].isna().sum()),
        "amount_not_positive": int((df["amount"] <= 0).sum()),
        "duplicate_order_ids": int(df["order_id"].duplicated().sum()),
    }

orders = unify(from_csv(CSV), from_jsonl(JSONL), from_log(LOG))
print(orders.to_string(index=False))
print(quality(orders))

# tests
assert orders["order_id"].tolist() == ["B-1", "B-2", "B-3", "B-4", "B-5", "B-6"]
assert orders.loc[orders.order_id == "B-1", "amount"].item() == 1200.5
assert quality(orders) == {"rows": 6, "customer_missing": 2, "amount_unparseable": 1,
                           "amount_not_positive": 1, "duplicate_order_ids": 0}
assert unify(from_csv("order_id,customer,amount,placed\n")).empty    # empty input
print("all checks passed")
'''

blocks = [
    H2("01", "what", "What data handling covers"),
    P("**Data handling is everything that happens between data being produced and data being used.** A model, a dashboard or a report sits at the end; before it there is a chain of steps that decide whether what it shows is true. Most of the defects in an analysis are made in that chain, and most of them are invisible in the final number."),
    DIAGRAM("flow", "The data lifecycle", "Each stage has one job. Keeping them separate is what lets you re-run one stage without redoing the others, and find which stage introduced a fault. The dashed arrow is the most important one: everything downstream can be rebuilt from the raw copy.",
            nodes=[N("c", "Collect", "an app, a sensor, a form", "accent"), N("i", "Ingest", "read files, call APIs", "accent"),
                   N("s", "Store raw", "kept unchanged", "violet"), N("p", "Parse", "text into types", "teal"),
                   N("cl", "Clean", "one representation", "teal"), N("v", "Validate", "rules, quarantine", "warn"),
                   N("t", "Transform", "shape for a use", "good"), N("u", "Use", "analysis, model, report", "good")],
            edges=[["c", "i"], ["i", "s"], ["s", "p"], ["p", "cl"], ["cl", "v"], ["v", "t"], ["t", "u"], ["s", "p", "re-run from here", "dashed"]], cols=4),
    DL(("Raw data", "Data exactly as it arrived from its source. Kept read-only, so every later step can be repeated or corrected."),
       ("Parsing", "Turning text into typed values — numbers, dates, booleans. It answers \"what does this say?\", not \"is it right?\"."),
       ("Cleaning", "Making one fact have one representation: removing duplicates, trimming whitespace, mapping \"kr\" and \"KR\" to one code. It changes representation, not meaning."),
       ("Validation", "Checking the rules the data must obey — a positive amount, a customer that exists. Rows that fail are set aside with a reason, not silently dropped or altered."),
       ("Transformation", "Creating new representations for a purpose: derived columns, aggregates, a reshaped table. Different consumers get different transformations of the same clean data."),
       ("Preprocessing", "The transformations a model needs — encoding, scaling, imputation — fitted on training data only. Module 8 covers why that last condition matters.")),
    life_grid(),
    CALLOUT("trap", "Cleaning the raw file in place",
            "The fastest way to clean a file is to open it, fix it and save over it. The cost appears weeks later, when a parsing rule turns out to be wrong — \"03/02/2026\" was 3 February, not 2 March — and the original text no longer exists to re-parse.",
            "**Keep raw data read-only and write every stage's output somewhere new.** Storage is cheap; a dataset you cannot reconstruct is not."),

    H2("02", "shapes", "The three shapes data arrives in"),
    P("**Data is described by how much structure it carries with it.** The shape decides how much work parsing takes and how much can go wrong."),
    TABLE(["Shape", "What it looks like", "Typical sources", "What parsing has to do"],
          [["**Structured**", "Rows and fixed columns, one value per cell", "CSV, Excel, database tables, Parquet", "Assign a type to each column"],
           ["**Semi-structured**", "Self-describing records with keys; fields can nest or be missing", "JSON from APIs, XML, logs with key=value pairs", "Flatten nesting, align records that have different keys"],
           ["**Unstructured**", "No schema: the structure must be inferred", "Emails, PDFs, images, audio, free-text notes", "Extract fields with rules or models, and accept that some extractions fail"]],
          caption="Most real pipelines handle all three: a table of orders, the JSON a payment API returns, and the notes a support agent typed."),
    code("one kind of fact, three shapes, one table", SHAPES,
         caption="**The structured row needed one `split`; the JSON needed knowledge of its nesting; the email needed a pattern that will fail on the next customer who writes \"three hundred and ten\".** The missing values are honest: the JSON had no country and the email had no order id or date."),
    CALLOUT("insight", "Semi-structured is where most surprises live",
            "A CSV file breaks loudly — a row with the wrong number of fields raises. A JSON feed breaks quietly: a field that is absent in one record, renamed in the next release, or changed from a number to a string parses without error and produces a column of missing values or mixed types. Lesson 5.3 covers the four kinds of drift."),

    H2("03", "stages", "Writing the stages as separate functions"),
    P("**Each stage of the lifecycle is a function that takes a frame and returns a new one.** Keeping them separate costs a few lines and buys three things: each can be tested alone, a bad rule can be fixed and the chain re-run from raw, and the quarantine list shows exactly which rule each rejected row broke."),
    code("parse → clean → validate → transform, on the batch from the step-through", PIPE,
         caption="**Five rows in: two ready, two quarantined with a reason, one duplicate dropped — and the counts add up.** A pipeline whose row counts do not reconcile has lost data somewhere, and checking that they add up is the cheapest test there is."),
    CALLOUT("mental", "Parse, clean, validate: three different questions",
            "**Parse** asks what the text says. **Clean** asks whether two values mean the same thing. **Validate** asks whether a value is allowed. Mixing them is how a pipeline ends up \"fixing\" a negative amount to zero during parsing — hiding a refund, or a bug upstream, that validation would have reported."),

    H2("04", "quality", "What \"good data\" means, in six checks"),
    P("**Data quality is not one property; it is several, and each needs its own test.** The six below cover most of what goes wrong. Each one is a share of rows that pass, so a report can show where a dataset stands and whether it got worse since yesterday."),
    TABLE(["Dimension", "The question", "One check in pandas"],
          [["Completeness", "Is the value there?", "`df[col].notna().mean()`"],
           ["Uniqueness", "Is each entity recorded once?", "`df[key].duplicated().sum() == 0`"],
           ["Validity", "Is the value allowed?", "`df[col].between(lo, hi)`, `isin(allowed)`"],
           ["Consistency", "Is one fact written one way?", "`df[col].isin(code_list)`"],
           ["Timeliness", "Is the data current, and are dates possible?", "`df[ts].max()`, `df[ts] <= today`"],
           ["Integrity", "Do references point at something that exists?", "`df[fk].isin(other[pk])`"]],
          caption="Accuracy — whether a value matches the real world — is the seventh, and the hardest: it needs an outside source to compare against. Lesson 6.3 treats all seven in depth, and 6.9 turns them into an enforced schema."),
    code("a quality report for a small order table", QUALITY,
         caption="**Every dimension fails here, each for a different reason**: a missing customer, a repeated order, a negative amount, \"UK\" where the code list says \"GB\", an order dated 2031, and a customer id that does not exist. No single check would have found all six."),
    CALLOUT("note", "Where each stage is taught",
            "Parsing files and APIs: module 5. Inspecting and profiling: 6.1. Cleaning, duplicates and missing data: 6.4–6.6 and 3.4. Validation: 6.3 and 6.9. Transformation and features: modules 4 and 7. Production pipelines: module 9."),

    H2("05", "practice", "Practice"),
    EX("Three sources, one table, one report", "foundation", 30,
       ["Orders reach you from three places: a CSV export, a JSON Lines feed from an API, and an application log. Write one loader per source, a function that combines them into one typed table, and a quality report.",
        code("the three inputs", '''
CSV = """order_id,customer,amount,placed
B-1,Asha Rao,"1,200.50",2026-04-01
B-2,lee min,80,2026-04-01
B-2,lee min,80,2026-04-01
"""
JSONL = """{"id": "B-3", "buyer": {"name": "J. Ortiz"}, "total": 45.0, "ts": "2026-04-02T10:00:00Z"}
{"id": "B-4", "buyer": {}, "total": -5, "ts": "2026-04-02T11:30:00Z"}
"""
LOG = """2026-04-03 08:01:12 INFO order=B-5 customer="Mei Chen" amount=230.00
2026-04-03 08:02:40 WARN order=B-6 customer="" amount=abc
"""''', out=False)],
       ["One function per source, each returning columns `order_id, customer, amount, placed, source`.",
        "A `unify` function that concatenates them, parses `amount` (with the thousands separator) and `placed`, normalises customer names, and removes exact duplicates.",
        "An empty customer string and a missing buyer name both become a missing value.",
        "A `quality` function returning counts: rows, missing customers, unparseable amounts, non-positive amounts, duplicate order ids.",
        "Tests: the order ids, B-1's amount of 1200.5, the full quality report, and an empty CSV that produces an empty table without raising."],
       "Read every source as text first (`dtype=str` for the CSV) and parse types once, in `unify`, so the three sources go through identical rules. `errors=\"coerce\"` turns `abc` into a missing value you can count.",
       solution("loaders.py", EXSOL, [
           P("**Parsing happens once, after the sources are combined.** If each loader parsed its own amounts, the CSV's comma handling and the log's text handling would drift apart; one `unify` applies one rule to all three."),
           P("**`errors=\"coerce\"` is a decision, not a default.** It turns `abc` into a missing value so the pipeline continues, and the quality report counts it so the failure is not hidden. Without the count, coercion would be silent data loss."),
           P("**The duplicate is removed on the business columns, not the `source` column.** The two B-2 rows came from the same file; had one come from the CSV and one from the log, a duplicate check that included `source` would have kept both."),
           P("**The empty-input test is not a formality.** The first run of a new feed often returns nothing, and a loader that raises on an empty file takes the whole pipeline down with it."),
       ])),

    CALLOUT("scenario", "Incident: the report that could not be re-run",
            "**Symptom.** A finance team found that every order placed on the 1st to the 12th of each month since January had been booked to the wrong month. The fix to the date parser took ten minutes. Re-running the corrected parser took three weeks.",
            "**Mechanism.** The ingestion job parsed the supplier's `03/02/2026` dates as month-first, overwrote the raw files with the parsed output to save space, and deleted the originals. Once the dates were stored as datetimes, `2026-03-02` could not be told apart from a correctly parsed 2 March, so the corrected parser had nothing to run on.",
            "**Fix.** The supplier re-sent the files. Raw data now lands in a write-once bucket, each stage writes its own output, and the date format is stated with `format=\"%d/%m/%Y\"` rather than guessed. A reconciliation check compares monthly totals with the supplier's own invoice totals."),
]

L = lesson(
    "0.1",
    lede="**Most errors in an analysis are made before the analysis starts — while the data is being read, fixed and reshaped.** This lesson maps that work: the stages data passes through, the three shapes it arrives in, and the six checks that say whether it can be trusted.",
    objectives=[
        "Name the stages of the data lifecycle and the one job each stage does",
        "Tell parsing, cleaning, validation and transformation apart, and say why mixing them hides defects",
        "Classify a source as structured, semi-structured or unstructured, and predict what parsing it will need",
        "Write each stage as a separate function whose row counts reconcile",
        "Measure completeness, uniqueness, validity, consistency, timeliness and integrity on a table",
    ],
    prerequisites=[],
    blocks=blocks,
    takeaways=[
        "**Data handling is the chain between data being produced and data being used**, and most analytical errors are made there.",
        "**Keep raw data read-only**; every stage writes a new output, so any stage can be fixed and re-run.",
        "**Parsing turns text into types, cleaning gives one fact one representation, validation checks rules, transformation shapes data for a use** — four different questions.",
        "**Structured data needs types, semi-structured data needs flattening and alignment, unstructured data needs extraction that will sometimes fail.**",
        "**Semi-structured feeds fail quietly**: a missing or renamed field parses into a column of missing values instead of raising.",
        "**Rows that fail validation go to quarantine with a reason**, rather than being dropped or silently \"fixed\".",
        "**Row counts must reconcile**: rows in = rows out + quarantined + duplicates removed.",
        "**Quality has several dimensions** — completeness, uniqueness, validity, consistency, timeliness, integrity, accuracy — and each needs its own check.",
    ],
    quiz=[
        Q("A parser converts `-40` in the amount column to `0` because negative amounts \"cannot happen\". What has gone wrong?",
          ["Nothing: zero is the safe value to use here", "Validation work was done inside parsing", "The amount should have been kept as text", "Negative amounts should be made positive"], 1,
          "Parsing should only answer what the text says. Deciding that −40 is not allowed is validation, and validation should report the row with a reason — it may be a refund, or a bug upstream — not quietly replace it."),
        Q("Which source is semi-structured?",
          ["A Parquet file with a fixed schema", "A JSON response with nested objects", "A scanned PDF invoice from a supplier", "A database table with typed columns"], 1,
          "JSON carries its own keys, so each record describes itself, can nest, and may have fields its neighbours lack. Parquet and database tables are structured; a scanned PDF is unstructured until something extracts fields from it."),
        Q("500 rows are read. 470 come out, 20 are quarantined and 6 duplicates are removed. What should you conclude?",
          ["The pipeline is fine: most rows came through", "Four rows are unaccounted for and lost", "The duplicate count must be too low here", "Quarantined rows are counted twice here"], 1,
          "470 + 20 + 6 = 496, so four rows disappeared without being counted anywhere. A reconciliation check that rows in equals rows out plus everything set aside is the cheapest way to catch a stage that loses data."),
        Q("A table of orders references `customer_id` values that are not in the customer table. Which quality dimension fails?",
          ["Completeness, because a value is missing", "Referential integrity", "Uniqueness, because ids are repeated", "Timeliness, because data is stale"], 1,
          "The values are present, so completeness passes. Integrity asks whether a reference points at something that exists, and an order whose customer is unknown fails it — usually because the customer table was loaded from an older snapshot."),
    ],
    interview=[
        IQ("core", "What is the difference between data cleaning and data transformation?",
           "Cleaning makes one fact have one representation — removing duplicates, normalising case and codes, fixing types — without changing what the data means. Transformation creates new representations for a purpose: derived columns, aggregates, reshaped tables. Cleaning is done once for everyone; transformation is done per consumer.",
           "Adding that validation is a third, separate step — checking rules and quarantining failures rather than fixing them — shows you have run a pipeline, not just a notebook."),
        IQ("core", "Why keep raw data once it has been cleaned?",
           "Because every downstream step encodes decisions that may turn out to be wrong — a date format, a duplicate rule, a mapping. With the raw data kept read-only, a corrected rule can be re-run; without it, the error is permanent. It is also the only evidence of what the source actually sent, which matters in a dispute.",
           "A concrete example — a day-first date parsed month-first — makes the answer convincing."),
        IQ("advanced", "You inherit a pipeline that produces a daily table. How do you decide whether you can trust it?",
           "Check that row counts reconcile at each stage, run the quality dimensions on the output — completeness, uniqueness on the key, validity ranges, referential integrity against the dimension tables, and the date range — and compare one aggregate against an independent source, such as finance's own total. Then look at what happens to rows that fail: if they are dropped silently, nothing tells you when the data gets worse.",
           "The independent comparison is what tests accuracy, the one dimension the data cannot check on its own."),
    ],
)

emit(L, "courses/data/lessons/00_foundations/0.1.js", "The Data Lifecycle and the Shapes Data Comes In")
