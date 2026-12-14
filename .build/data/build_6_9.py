"""Lesson 6.9 — Data Contracts with pandera."""
from mk import (CALLOUT, DIAGRAM, DL, EX, GRID, H2, IQ, P, Q, TABLE, code, df_cells, emit, lesson, solution)

SCHEMA = r'''
import pandas as pd
import pandera.pandas as pa

orders_schema = pa.DataFrameSchema(
    {
        "order_id": pa.Column(str, pa.Check.str_matches(r"^o\d{3}$"), unique=True),
        "qty":      pa.Column(int, pa.Check.ge(1)),
        "price":    pa.Column(float, pa.Check.in_range(0, 10_000)),
        "region":   pa.Column(str, pa.Check.isin(["north", "south", "east", "west"])),
        "placed":   pa.Column("datetime64[us]", nullable=False),
    },
    checks=[pa.Check(lambda d: d["qty"] * d["price"] < 50_000, name="line_value_cap")],
    strict=True,             # a column the contract does not name is an error
)
'''

VALIDATE = SCHEMA + r'''
good = pd.DataFrame({"order_id": ["o001", "o002"], "qty": [1, 2], "price": [9.5, 20.0],
                     "region": ["north", "east"], "placed": pd.to_datetime(["2026-03-01", "2026-03-02"])})
print("good batch:", orders_schema.validate(good).shape)

bad = pd.DataFrame({"order_id": ["o001", "o001", "x9"], "qty": [1, 0, 3],
                    "price": [9.5, -1.0, 20_000.0], "region": ["north", "North", "east"],
                    "placed": pd.to_datetime(["2026-03-01", None, "2026-03-02"]), "extra": [1, 2, 3]})

# lazy=True: run EVERY check and collect every failure, instead of stopping at the first.
try:
    orders_schema.validate(bad, lazy=True)
except pa.errors.SchemaErrors as e:
    fc = e.failure_cases
    print(fc[["column", "check", "failure_case", "index"]]
          .drop_duplicates(["check", "index"]).to_string(index=False))
'''

QUARANTINE = SCHEMA + r'''
batch = pd.DataFrame({
    "order_id": ["o001", "o002", "o003", "o004", "o005"],
    "qty": [1, 0, 2, 5, 1],
    "price": [9.5, 20.0, 12000.0, 3.0, 7.0],
    "region": ["north", "east", "west", "North", "south"],
    "placed": pd.to_datetime(["2026-03-01", "2026-03-01", "2026-03-02", "2026-03-02", "2026-03-03"]),
})

def split(df, schema):
    """Rows that pass continue; rows that fail go to quarantine with their reasons."""
    try:
        return schema.validate(df, lazy=True), df.iloc[0:0].assign(reasons=pd.Series(dtype=str))
    except pa.errors.SchemaErrors as e:
        fc = e.failure_cases.dropna(subset=["index"])
        reasons = fc.groupby("index")["check"].agg(lambda c: "; ".join(sorted(set(map(str, c)))))
        bad = df.index.isin(reasons.index)
        return df[~bad], df[bad].assign(reasons=reasons)

passed, quarantined = split(batch, orders_schema)
print("passed:", passed["order_id"].tolist())
print(quarantined[["order_id", "reasons"]].to_string(index=False))
print(f"quarantine rate: {len(quarantined) / len(batch):.0%}")
'''

MODEL = r'''
import warnings
import pandas as pd
import pandera.pandas as pa
from pandera.typing import DataFrame, Series

class Orders(pa.DataFrameModel):
    order_id: Series[str] = pa.Field(str_matches=r"^o\d{3}$", unique=True)
    qty: Series[int] = pa.Field(ge=1)
    price: Series[float] = pa.Field(in_range={"min_value": 0, "max_value": 10_000})
    region: Series[str] = pa.Field(isin=["north", "south", "east", "west"])
    # A WARNING, not an error: a big discount is unusual, not impossible.
    discount: Series[float] = pa.Field(le=0.5, nullable=True, raise_warning=True)

    class Config:
        strict = True
        coerce = True        # cast "1" -> 1 and "9.5" -> 9.5, and fail if a cast fails

raw = pd.DataFrame({"order_id": ["o001", "o002", "o003"], "qty": ["1", "2", "3"],
                    "price": ["9.5", "20", "7"], "region": ["north", "east", "west"],
                    "discount": [0.1, 0.7, None]})

with warnings.catch_warnings(record=True) as caught:
    warnings.simplefilter("always")
    typed = Orders.validate(raw)
print("warnings:", sorted({str(w.message) for w in caught}))
print(typed.dtypes.astype(str).to_dict())

# The contract at a function boundary: inputs are validated on every call.
@pa.check_types
def revenue(df: DataFrame[Orders]) -> pd.Series:
    return df["qty"] * df["price"]

print(revenue(raw).tolist())
try:
    revenue(raw.assign(qty=["1", "0", "3"]))
except pa.errors.SchemaError as e:
    print("SchemaError:", str(e).splitlines()[0])
'''

INFER = r'''
import pandas as pd
import pandera.pandas as pa

monday = pd.DataFrame({"order_id": ["o001", "o002", "o003"], "qty": [1, 2, 3],
                       "price": [9.5, 20.0, 7.0], "region": ["north", "east", "west"]})
draft = pa.infer_schema(monday)
for name, col in draft.columns.items():
    print(f"{name:9s} {str(col.dtype):16s} {[str(c).split(':')[-1].strip(' >') for c in col.checks]}")

tuesday = pd.DataFrame({"order_id": ["o004"], "qty": [4], "price": [30.0], "region": ["south"]})
try:
    draft.validate(tuesday, lazy=True)
except pa.errors.SchemaErrors as e:
    print(e.failure_cases[["column", "check", "failure_case"]].to_string(index=False))
'''

EXSOL = r'''
import pandas as pd
import pandera.pandas as pa

CUSTOMERS = pd.DataFrame({"customer_id": ["c1", "c2", "c3"], "status": ["active", "active", "closed"]})

def orders_contract(customers: pd.DataFrame) -> pa.DataFrameSchema:
    known = set(customers["customer_id"])
    active = set(customers.loc[customers["status"] == "active", "customer_id"])
    return pa.DataFrameSchema(
        {
            "order_id": pa.Column(str, pa.Check.str_matches(r"^o\d+$"), unique=True),
            "customer_id": pa.Column(str, [
                pa.Check(lambda s: s.isin(known), name="customer_exists"),          # referential integrity
                pa.Check(lambda s: s.isin(active), element_wise=False, name="customer_active",
                         raise_warning=True),                                         # a warning, not a block
            ]),
            "qty": pa.Column(int, pa.Check.between(1, 1000)),
            "amount": pa.Column(float, pa.Check.ge(0), nullable=False),
            "placed": pa.Column("datetime64[us, UTC]"),
        },
        checks=[pa.Check(lambda d: (d["amount"] / d["qty"]).le(5_000), name="unit_price_cap")],
        strict=True, coerce=True,
    )


def gate(batch: pd.DataFrame, customers: pd.DataFrame, max_reject: float = 0.05):
    """Validate a batch. Returns (passed, quarantine, report); raises if too much fails."""
    schema = orders_contract(customers)
    try:
        return schema.validate(batch, lazy=True), batch.iloc[0:0].assign(reasons=""), {"rows": len(batch), "rejected": 0, "by_check": {}}
    except pa.errors.SchemaErrors as e:
        fc = e.failure_cases
        if fc["index"].isna().any():                       # a schema-level failure: the batch shape is wrong
            raise ValueError(f"batch rejected: {sorted(fc.loc[fc['index'].isna(), 'check'].astype(str))}") from None
        fc = fc.drop_duplicates(["check", "index"])
        reasons = fc.groupby("index")["check"].agg(lambda c: "; ".join(sorted(map(str, c))))
        bad = batch.index.isin(reasons.index)
        report = {"rows": len(batch), "rejected": int(bad.sum()),
                  "by_check": fc["check"].astype(str).value_counts().to_dict()}
        if bad.mean() > max_reject:
            raise ValueError(f"{bad.mean():.0%} of the batch failed (limit {max_reject:.0%}): {report['by_check']}")
        passed = schema.validate(batch[~bad])             # coerce the good rows
        return passed, batch[bad].assign(reasons=reasons), report


batch = pd.DataFrame({
    "order_id": [f"o{i}" for i in range(1, 41)],
    "customer_id": ["c1", "c2"] * 19 + ["c9", "c3"],
    "qty": ["2"] * 39 + ["0"],
    "amount": [19.9] * 40,
    "placed": pd.to_datetime(["2026-03-01T09:00Z"] * 40),
})
passed, quarantine, report = gate(batch, CUSTOMERS, max_reject=0.10)
print(report)
print(quarantine[["order_id", "customer_id", "qty", "reasons"]].to_string(index=False))

# tests
assert len(passed) + len(quarantine) == len(batch)
assert set(quarantine["order_id"]) == {"o39", "o40"}          # unknown customer, qty 0
assert passed["qty"].dtype == "int64"                         # coerced from text
assert "o40" not in passed["order_id"].tolist()
try:
    gate(batch, CUSTOMERS, max_reject=0.01)
except ValueError as e:
    print("too many failures:", str(e)[:40])
try:
    gate(batch.assign(note="x"), CUSTOMERS)
except ValueError as e:
    print("wrong shape:", e)
print("all checks passed")
'''

blocks = [
    H2("01", "contract", "A contract is a schema you can run"),
    P("**Lesson 6.3 built quality checks by hand. A data contract writes the same rules down once, as a schema, and runs them on every batch.** pandera expresses the contract in Python: each column's type, whether it may be missing, its allowed values or range, uniqueness, rules across columns, and whether unexpected columns are allowed."),
    DL(("Column type", "`pa.Column(int)` — the dtype the column must have, or be cast to with `coerce=True`."),
       ("Nullability", "`nullable=False` (the default) — missing values fail."),
       ("Value checks", "`Check.ge`, `in_range`, `isin`, `str_matches` — rules on each value."),
       ("Uniqueness", "`unique=True` — duplicates fail, and each duplicate row is named."),
       ("Frame checks", "`checks=[...]` on the schema — rules that need several columns, such as quantity × price."),
       ("Strictness", "`strict=True` — a column the contract does not mention is an error, so schema drift is caught.")),
    code("the contract for an orders batch", SCHEMA + "\nprint(list(orders_schema.columns))",
         caption="**The schema is data about the data**: it can be reviewed in a pull request, versioned, and shared between the team that produces the batch and the team that consumes it."),
    code("validate lazily: every failure, with its row", VALIDATE,
         caption="**`lazy=True` collects every failure into one table instead of stopping at the first.** The bad batch fails eight different ways: the duplicate `o001` (both rows), the malformed `x9`, a quantity of 0, a negative price and one above the range, `North` with a capital letter, a missing date, the line-value rule on row 2, and the column `extra` that the contract does not name. Its `index` is `None` because it belongs to no row. (pandera reports a frame-level failure once per column; the output keeps one row per check and index.)"),
    CALLOUT("insight", "lazy=True is what makes a contract useful",
            "Without it, validation raises on the first problem; you fix it, re-run, and find the next. With it, the producer gets the whole list at once — which column, which rule, which value, which row — and the table can be counted, stored and trended like any other data."),

    H2("02", "quarantine", "Fail the batch, or quarantine the rows"),
    P("**A contract violation needs a policy, and there are two.** Some failures mean the batch is wrong: a missing column, an unexpected one, the wrong type throughout. Those stop the load. Others are a few bad rows in a good batch: those rows go to quarantine with their reasons, the rest continue, and a limit on the quarantine rate stops the load when \"a few\" becomes \"many\"."),
    DIAGRAM("flow", "A validation gate", "Schema-level failures reject the batch; row-level failures quarantine rows; a quarantine rate above the limit rejects the batch too. Every path leaves a report.",
            nodes=[{"id": "a", "label": "incoming batch", "tone": "accent"},
                   {"id": "b", "label": "validate(lazy=True)", "tone": "teal"},
                   {"id": "c", "label": "schema failure?", "sub": "missing / extra column", "tone": "warn"},
                   {"id": "d", "label": "reject batch", "sub": "alert the producer", "tone": "crit"},
                   {"id": "e", "label": "row failures", "sub": "split by index", "tone": "violet"},
                   {"id": "f", "label": "rate > limit?", "tone": "warn"},
                   {"id": "g", "label": "passed rows → load", "tone": "good"},
                   {"id": "h", "label": "quarantine + reasons", "tone": "warn"}],
            edges=[["a", "b"], ["b", "c"], ["c", "d"], ["c", "e"], ["e", "f"], ["f", "d"], ["f", "g"], ["f", "h"]], cols=4),
    code("split a batch into passed and quarantined rows", QUARANTINE,
         caption="**Three of five rows fail, each for a reason a person can act on**: `o002` has quantity 0, `o003`'s price is above the range, and `o004`'s region is `North`. (`o003`'s line value, 24,000, is under the 50,000 cap, so that rule passes.) A 60% quarantine rate would trip any sensible limit, so in a real gate this batch would be rejected and sent back."),
    GRID("One batch through the gate", "Each frame is the batch at one stage. Rows are kept by index, so a quarantined row can be traced back to the file it came from.",
         [{**df_cells({"columns": ["order_id", "qty", "price", "region"], "index": ["0", "1", "2", "3", "4"],
                       "data": [["o001", 1, 9.5, "north"], ["o002", 0, 20.0, "east"], ["o003", 2, 12000.0, "west"], ["o004", 5, 3.0, "North"], ["o005", 1, 7.0, "south"]]}),
           "note": "**The batch as it arrives.** Nothing about it looks wrong until each rule runs."},
          {**df_cells({"columns": ["check", "index"], "index": ["1", "2", "3"],
                       "data": [["greater_than_or_equal_to(1)", 1], ["in_range(0, 10000)", 2], ["isin(region)", 3]]}),
           "note": "**`failure_cases`: one row per broken rule per row.** Rows 0 and 4 broke none. A row that broke two rules would appear twice."},
          {**df_cells({"columns": ["order_id", "qty", "price", "region"], "index": ["0", "4"], "data": [["o001", 1, 9.5, "north"], ["o005", 1, 7.0, "south"]]}),
           "note": "**Passed.** Rows 0 and 4 continue to the load."},
          {**df_cells({"columns": ["order_id", "reasons"], "index": ["1", "2", "3"],
                       "data": [["o002", "qty ≥ 1"], ["o003", "price in range"], ["o004", "region isin"]]}),
           "note": "**Quarantined, with reasons.** 60% of the batch — above any sensible limit, so the gate would reject the whole batch instead."}],
         hint="Step through the gate."),

    H2("03", "model", "Class-based contracts, coercion and warnings"),
    P("**The same contract can be written as a class, which reads like a type definition and can annotate functions.** Two options change behaviour. `coerce=True` casts each column to the declared type first, so text that should be numbers becomes numbers — and a value that cannot be cast fails. `raise_warning=True` on a check makes it a warning rather than an error, for rules that describe the unusual rather than the impossible."),
    code("a DataFrameModel with coercion, a warning-level rule, and a checked function", MODEL,
         caption="**The text columns came back as `int64` and `float64` because `coerce=True` cast them.** The 70% discount raised a warning and the batch still validated. `@pa.check_types` validated the argument on every call, so the second call raised on `qty` = 0 before the function body ran."),
    CALLOUT("trap", "A check on the wrong side of coercion",
            "With `coerce=True`, checks run on the cast values. Without it, a quantity column read as text fails the type check and every value check is skipped for that column, so the failure table shows one type error instead of the real problems. Decide whether the contract describes the raw batch or the typed one, and coerce accordingly."),
    TABLE(["Rule describes", "Severity", "Example"],
          [["Something impossible", "Error: quarantine the row or reject the batch", "Quantity 0; a date in the year 58134; an unknown customer id"],
           ["Something unusual", "Warning: load, count, alert on a trend", "A 70% discount; an order from a closed account"],
           ["The batch's shape", "Error: reject the batch", "A missing or unexpected column; a column of the wrong type"]],
          caption="If every rule is an error, the gate rejects good data and people learn to bypass it. If every rule is a warning, nobody reads them."),

    H2("04", "infer", "Inferring a contract: a draft, not a decision"),
    P("**`pa.infer_schema` writes a contract from a sample, which is a quick start and a trap.** It takes each column's type and its observed minimum and maximum. The observed range of one day's data is not the allowed range of the business."),
    code("infer from Monday, validate Tuesday", INFER,
         caption="**The inferred bounds are exactly Monday's minimum and maximum**, so Tuesday's perfectly normal order — quantity 4, price 30 — fails both. An inferred schema is a list of columns and types to start from; every range in it has to be replaced by the real business rule, and someone who knows the business has to say what that is."),
    TABLE(["Tool", "Where the contract lives", "Strength", "Use when"],
          [["Hand-written checks (6.3)", "Your code", "No dependency, full control", "A handful of rules in one pipeline"],
           ["pandera", "Python schema objects or classes", "Lazy failure tables, coercion, function annotations, works with pandas and Polars", "Contracts shared between Python steps"],
           ["Great Expectations", "Expectation suites stored as JSON", "Generated documentation sites, checkpoints across many data sources", "Many teams and sources, with a need for published data docs"],
           ["Warehouse constraints / dbt tests", "SQL", "Runs where the data lives", "Data that is transformed in the warehouse"]],
          caption="The rules matter more than the tool. Whichever you choose, the contract should be versioned with the code that produces the data."),

    H2("05", "practice", "Practice"),
    EX("A validation gate with referential integrity and a reject limit", "advanced", 40,
       ["Orders arrive in daily batches as text. Write a contract and a gate: every order must reference a known customer, quantities are between 1 and 1,000, amounts are non-negative, and the unit price may not exceed 5,000. An order from a closed account is allowed but should warn. Rows that fail go to quarantine with reasons; a batch with the wrong columns, or too many failing rows, is rejected."],
       ["The contract checks that `customer_id` exists in the customers table.",
        "An order from a closed account raises a warning, not an error.",
        "Text columns are coerced to their declared types.",
        "`gate` returns passed rows, quarantined rows with reasons, and a report counted by check.",
        "A schema-level failure (an extra column) rejects the batch.",
        "A quarantine rate above `max_reject` rejects the batch."],
       "Build the schema in a function that takes the customers table, so the set of valid ids is current. In the failure cases, a row-level failure has an `index`; a schema-level one does not.",
       solution("orders_gate.py", EXSOL, [
           P("**The customer check is an `isin` on the current customers table**, built when the contract is built. That is referential integrity as a contract rule: `c9` does not exist, so `o39` is quarantined with the reason `customer_exists`."),
           P("**A missing `index` in the failure cases means the batch itself is wrong**, not a row in it. The extra `note` column is that kind of failure, so the gate raises instead of quarantining every row."),
           P("**The good rows are validated a second time, on their own,** so that coercion returns them with their declared types. The first validation's job was to find the failures; the second's is to produce the typed output."),
       ])),
    CALLOUT("scenario", "Incident: the upstream rename nobody announced",
            "**Symptom.** A revenue dashboard showed zero for one region for three days before anyone noticed.",
            "**Mechanism.** The producing team renamed `region_code` to `region` in their export. The consuming pipeline selected the columns it knew, filled the missing one with a default, and loaded the batch without complaint.",
            "**Fix.** A strict contract shared by both teams. The renamed column now fails validation as one missing and one unexpected column, the batch is rejected, and the producing team sees the failure in their own CI because the contract is versioned in their repository too."),
]

L = lesson(
    "6.9",
    lede="**A data contract is the list of things that must be true about a dataset, written as code that runs on every batch.** pandera turns the hand-written checks of lesson 6.3 into a schema: types, nullability, ranges, allowed values, uniqueness, cross-column rules and strictness. This lesson writes contracts, collects every failure at once, decides between rejecting a batch and quarantining rows, and treats inferred schemas as the draft they are.",
    objectives=[
        "Write a pandera schema covering types, nullability, ranges, allowed values, uniqueness and cross-column rules",
        "Validate lazily and read the failure-case table",
        "Build a gate that rejects malformed batches and quarantines failing rows, with a reject-rate limit",
        "Use coercion, warning-level checks and `check_types` at function boundaries",
        "Explain why an inferred schema must be edited before it is used",
    ],
    prerequisites=["6.3", "3.3"],
    blocks=blocks,
    takeaways=[
        "**A contract is a schema that runs**: reviewed, versioned and shared by producer and consumer.",
        "**`lazy=True` returns every failure with its column, rule, value and row**, as a table you can count.",
        "**Schema failures reject the batch; row failures go to quarantine**, and a reject-rate limit catches a batch that is mostly bad.",
        "**`strict=True` turns schema drift — a renamed or new column — into an error.**",
        "**`coerce=True` casts to the declared types**, and a value that cannot be cast fails.",
        "**Impossible values are errors; unusual ones are warnings.** Too many errors and people bypass the gate.",
        "**An inferred schema's ranges are one sample's min and max** — replace them with the real rules.",
    ],
    quiz=[
        Q("What does `schema.validate(df, lazy=True)` do differently from `lazy=False`?",
          ["It validates only a random sample of rows", "It collects all failures before raising", "It skips checks that are expensive", "It only warns instead of raising"], 1,
          "With `lazy=False` validation stops at the first failing check. `lazy=True` runs every check and raises one `SchemaErrors` whose `failure_cases` table lists every failure with its column, check, value and row index."),
        Q("A producer adds a column `note` to the batch. With `strict=True`, what happens?",
          ["The column is dropped without a word", "Validation fails on the unknown column", "The column is coerced to a string type", "Only a warning is raised for it"], 1,
          "`strict=True` means the contract lists every allowed column. An unexpected one is a schema-level failure, which is exactly how a rename or an unannounced change is caught."),
        Q("`pa.infer_schema` on Monday's data gives `qty` the check `≤ 3`. Why is that a problem?",
          ["Inferred checks are never actually run", "Monday's maximum is not a business rule", "Quantities must be floats, not integers", "The check should be strictly less than 3"], 1,
          "Inference records the sample's observed range. Tuesday's order of 4 is valid business but fails the inferred check. Every inferred range has to be replaced by the rule the business actually has."),
        Q("A batch has 3 bad rows in 10,000. What should a validation gate do?",
          ["Reject the whole batch and alert", "Quarantine the 3 and load the rest", "Load all rows and log a warning", "Fill the 3 bad values with defaults"], 1,
          "Three bad rows in a good batch is a row-level problem: quarantine them with reasons and load the rest. A reject-rate limit turns the same gate into a batch rejection if the failures are widespread."),
    ],
    interview=[
        IQ("core", "What is a data contract, and what would you put in one?",
           "An agreement between the producer and consumer of a dataset, written as something that runs. I would include the columns and their types, nullability, allowed values or ranges, uniqueness of keys, references to other tables, cross-column rules such as amount equals quantity times price, and strictness about extra columns. It is versioned with the producer's code, so a change that breaks it fails in their CI, not in my pipeline.",
           "The point that the contract should fail in the producer's CI, not only the consumer's pipeline, is what separates a strong answer."),
        IQ("core", "A batch fails validation. Do you reject it or load the good rows?",
           "It depends on the failure. If the batch's shape is wrong — a missing or extra column, a whole column of the wrong type — I reject it, because the producer has changed something. If a few rows break value rules, I quarantine them with reasons and load the rest. And I set a limit on the quarantine rate, so a batch that is mostly bad is rejected even though each failure is row-level.",
           "Naming the reject-rate limit shows you have run a gate in production."),
        IQ("advanced", "How do you keep a validation gate from becoming something people bypass?",
           "Separate errors from warnings: only impossible values block; unusual ones are counted and trended. Make failures actionable: the column, rule, value and row, sent to the producer. Base ranges on business rules, not inferred min and max. Review the quarantine regularly, and either fix the producer or relax a rule that keeps catching valid data. A gate that blocks valid data loses its owners' trust quickly.",
           "Mentioning that a quarantine needs an owner and a review cadence is the practical detail."),
    ],
)

emit(L, "courses/data/lessons/06_quality/6.9.js", "Data Contracts with pandera")
