"""Lesson 9.3 — Project: From Raw Files to a Model-Ready Dataset."""
import json
import re
from pathlib import Path

from mk import (CALLOUT, DIAGRAM, DL, EX, GRID, H2, IQ, P, Q, TABLE, code, emit, lesson, run, solution)

GEN = (Path(__file__).with_name("project_sources.py")).read_text(encoding="utf8")


def quiet(src: str) -> str:
    """The same code without its print calls (which may span lines), as set-up for a later block."""
    out, depth = [], 0
    for line in src.splitlines():
        if depth == 0 and re.match(r"\s*print\(", line):
            depth = line.count("(") - line.count(")")
            out.append(line[: len(line) - len(line.lstrip())] + "pass")   # keeps a loop body valid
            continue
        if depth > 0:
            depth += line.count("(") - line.count(")")
            continue
        out.append(line)
    return "\n".join(out)


LOOK = r'''
from pathlib import Path
land = make_sources()
for p in sorted(Path("landing").rglob("*.*")):
    print(f"{str(p):34s} {p.stat().st_size:>9,} bytes")
print()
print(Path("landing/crm_customers.csv").read_text().splitlines()[:3])
print(Path("landing/orders/2026-01.jsonl").read_text().splitlines()[0])
'''

INGEST = r'''
import pandas as pd
from pathlib import Path

def ingest(land: Path):
    crm = pd.read_csv(land / "crm_customers.csv", dtype=str)           # text first; type on purpose later
    products = pd.read_parquet(land / "products.parquet")
    orders = pd.concat(
        [pd.read_json(f, lines=True, dtype={"order_id": str, "customer_id": str, "placed": str})
           .assign(source_file=f.name)                                  # lineage on every row
         for f in sorted((land / "orders").glob("*.jsonl"))],
        ignore_index=True)
    return crm, products, orders

crm, products, orders = ingest(make_sources())
print({"crm rows": len(crm), "products": len(products), "order rows": len(orders)})
print(orders.groupby("source_file").size().to_dict())

resent = orders["order_id"].duplicated(keep="last")                      # the later dump wins
print("order ids seen twice:", int(resent.sum()), "| first seen in:",
      orders.loc[resent, "source_file"].unique().tolist())
orders = orders[~resent]
'''

CUSTOMERS = r'''
COUNTRY = {"united kingdom": "GB", "uk": "GB", "gb": "GB", "germany": "DE", "de": "DE",
           "france": "FR", "fr": "FR", "spain": "ES"}

def clean_customers(crm: pd.DataFrame):
    c = crm.assign(
        name=crm["name"].str.strip().str.replace(r"\s+", " ", regex=True),
        email=crm["email"].str.strip().str.lower(),
        country=crm["country"].str.strip().str.lower().map(COUNTRY),      # unmapped -> NaN, counted below
        signup=pd.to_datetime(crm["signup"], format="%Y-%m-%d", errors="coerce"),
    )
    c = c.sort_values(["email", "customer_id"])
    canonical = c.groupby("email")["customer_id"].transform("first")      # the oldest id per person
    id_map = dict(zip(c["customer_id"], canonical))
    return c.drop_duplicates("email").set_index("customer_id"), id_map

customers, id_map = clean_customers(crm)
print(f"{len(crm)} CRM rows -> {len(customers)} customers; "
      f"{sum(k != v for k, v in id_map.items())} ids remapped")
print("country before:", crm["country"].value_counts().to_dict())
print("country after: ", customers["country"].value_counts(dropna=False).to_dict())
print("signups that did not parse:", int(customers["signup"].isna().sum()),
      "| raw values:", crm.loc[pd.to_datetime(crm["signup"], format="%Y-%m-%d", errors="coerce").isna(), "signup"].unique().tolist())
'''

VALIDATE = r'''
import pandera.pandas as pa

orders = orders.assign(
    customer_id=orders["customer_id"].map(id_map).fillna(orders["customer_id"]),   # follow the merge
    placed=pd.to_datetime(orders["placed"], utc=True, format="ISO8601", errors="coerce"),
)
ORDERS = pa.DataFrameSchema({
    "order_id":    pa.Column(str, unique=True),
    "customer_id": pa.Column(str, pa.Check(lambda s: s.isin(customers.index), name="known_customer")),
    "placed":      pa.Column("datetime64[us, UTC]", nullable=False),
    "status":      pa.Column(str, pa.Check.isin(["paid", "refunded"])),
    "items":       pa.Column(object, pa.Check(lambda s: s.str.len() > 0, name="has_items")),
    "source_file": pa.Column(str),
}, strict=True)

try:
    valid, quarantine = ORDERS.validate(orders, lazy=True), orders.iloc[0:0]
except pa.errors.SchemaErrors as e:
    fc = e.failure_cases.dropna(subset=["index"])
    print("failures by check:", fc.groupby("check")["index"].nunique().to_dict())
    valid, quarantine = orders.drop(index=fc["index"].unique()), orders.loc[fc["index"].unique()]
print(f"valid orders {len(valid):,}  quarantined {len(quarantine)}  "
      f"({len(quarantine) / len(orders):.3%})")
print(quarantine[["order_id", "customer_id", "placed", "source_file"]].to_string(index=False))

lines = (valid[valid["status"] == "paid"]
         .explode("items", ignore_index=True)
         .pipe(lambda d: d.join(pd.json_normalize(d.pop("items")))))   # {"sku", "qty"} -> two columns
n_before = len(lines)
lines = lines.merge(products, on="sku", how="left", validate="m:1")    # raises if a sku is duplicated
assert len(lines) == n_before and lines["price"].notna().all()
lines["value"] = lines["qty"] * lines["price"]
print(f"paid order lines {len(lines):,}  total value {lines['value'].sum():,.2f}")
'''

SNAPSHOT = r'''
def snapshot(lines, customers, cutoff, horizon_days=60):
    """One row per customer known at `cutoff`: features from before it, label from the 60 days after."""
    cutoff = pd.Timestamp(cutoff, tz="UTC")
    past = lines[lines["placed"] < cutoff]
    future = lines[(lines["placed"] >= cutoff) & (lines["placed"] < cutoff + pd.Timedelta(days=horizon_days))]

    per_order = past.groupby(["customer_id", "order_id"]).agg(placed=("placed", "first"), value=("value", "sum"))
    g = per_order.groupby("customer_id")
    feats = pd.DataFrame({
        "orders_90d": per_order[per_order["placed"] >= cutoff - pd.Timedelta(days=90)].groupby("customer_id").size(),
        "orders_all": g.size(),
        "value_all": g["value"].sum(),
        "days_since_last": (cutoff - g["placed"].max()).dt.days,
        "n_categories": past.groupby("customer_id")["category"].nunique(),
    })
    known = customers[customers["signup"].isna() | (customers["signup"] < cutoff.tz_localize(None))]
    X = known[["country"]].join(feats, how="left")
    X["tenure_days"] = (cutoff.tz_localize(None) - known["signup"]).dt.days      # NaN where signup unknown
    counts = ["orders_90d", "orders_all", "value_all", "n_categories"]
    X[counts] = X[counts].fillna(0)                          # no orders is a fact, not a missing value
    X["days_since_last"] = X["days_since_last"].fillna(999)  # never ordered: a large, explicit value
    X["active_next_60d"] = X.index.isin(future["customer_id"]).astype(int)
    X["cutoff"] = cutoff
    assert past["placed"].max() < cutoff <= future["placed"].min()   # the time wall, checked
    return X

train = snapshot(lines, customers, "2026-03-01")
test = snapshot(lines, customers, "2026-05-01")
for name, d in [("train (cutoff 1 Mar)", train), ("test  (cutoff 1 May)", test)]:
    print(f"{name}: {d.shape[0]} customers, {d['active_next_60d'].mean():.1%} active in the next 60 days")
print(train.drop(columns="cutoff").head(3).to_string())
'''

MODEL = r'''
import numpy as np
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import FunctionTransformer, OneHotEncoder, StandardScaler

NUM = ["orders_90d", "orders_all", "value_all", "days_since_last", "n_categories", "tenure_days"]
CAT = ["country"]
TARGET = "active_next_60d"

prep = ColumnTransformer([
    ("num", make_pipeline(SimpleImputer(strategy="median", add_indicator=True),
                          FunctionTransformer(np.log1p), StandardScaler()), NUM),
    ("cat", OneHotEncoder(handle_unknown="ignore"), CAT),
])
model = make_pipeline(prep, LogisticRegression(max_iter=1000))
model.fit(train[NUM + CAT], train[TARGET])                 # every statistic learned from train only
auc = roc_auc_score(test[TARGET], model.predict_proba(test[NUM + CAT])[:, 1])
print(f"logistic regression, test AUC {auc:.3f}")
print(f"recency alone,       test AUC {roc_auc_score(test[TARGET], -test['days_since_last']):.3f}")

# The same model with one leaked feature: order counts over ALL months, including after the cutoff.
def leak(X):
    return X.assign(orders_all=lines.groupby("customer_id")["order_id"].nunique().reindex(X.index).fillna(0))
model.fit(leak(train)[NUM + CAT], train[TARGET])
print(f"with a leaked count, test AUC {roc_auc_score(test[TARGET], model.predict_proba(leak(test)[NUM + CAT])[:, 1]):.3f}")

out = pd.concat([train, test]).reset_index()
out.to_parquet("customer_snapshots.parquet", index=False)
report = {"rows": len(out), "snapshots": out["cutoff"].astype(str).value_counts().sort_index().to_dict(),
          "positive_rate": round(float(out[TARGET].mean()), 3),
          "missing": {c: int(n) for c, n in out.isna().sum().items() if n},
          "quarantined_orders": len(quarantine)}
print(json.dumps(report, indent=1))
'''

EXSOL = r'''
import numpy as np
import pandas as pd

# Returns arrive as their own feed: which order, and when the return was recorded.
rng = np.random.default_rng(9)
paid_orders = lines.drop_duplicates("order_id")[["order_id", "customer_id", "placed"]]
picked = paid_orders.sample(frac=0.08, random_state=3)
returns = pd.DataFrame({
    "order_id": picked["order_id"].to_numpy(),
    "returned_at": (picked["placed"] + pd.to_timedelta(rng.integers(2, 45, len(picked)), unit="D")).to_numpy(),
})


def return_features(lines: pd.DataFrame, returns: pd.DataFrame, cutoff) -> pd.DataFrame:
    """Per customer, as of `cutoff`: orders returned and the share of past orders returned.
    A return counts only if it was RECORDED before the cutoff, whenever the order was placed."""
    cutoff = pd.Timestamp(cutoff)
    cutoff = cutoff.tz_localize("UTC") if cutoff.tz is None else cutoff
    past_orders = lines.loc[lines["placed"] < cutoff].drop_duplicates("order_id")[["order_id", "customer_id"]]
    known_returns = returns.loc[returns["returned_at"] < cutoff, ["order_id"]]
    r = past_orders.merge(known_returns, on="order_id", how="left", indicator=True, validate="1:1")
    g = r.assign(returned=r["_merge"].eq("both")).groupby("customer_id")["returned"]
    return pd.DataFrame({"returns": g.sum().astype(int), "return_rate": g.mean()})


def add_returns(X: pd.DataFrame, lines, returns) -> pd.DataFrame:
    cutoff = X["cutoff"].iat[0]
    f = return_features(lines, returns, cutoff).reindex(X.index)
    return X.assign(returns=f["returns"].fillna(0).astype(int),
                    return_rate=f["return_rate"])          # NaN for customers with no past orders: impute later


train2 = add_returns(train, lines, returns)
test2 = add_returns(test, lines, returns)
print(train2[["orders_all", "returns", "return_rate"]].describe().round(3).loc[["count", "mean", "max"]].to_string())

# tests
assert train2.index.equals(train.index)                       # no rows gained or lost
assert (train2["returns"] <= train2["orders_all"]).all()
cut = pd.Timestamp("2026-03-01", tz="UTC")
late = returns.merge(paid_orders, on="order_id").query("placed < @cut and returned_at >= @cut")
print("returns placed before 1 Mar but recorded after it:", len(late))
assert len(late) > 0
assert train2.loc[train2.index.intersection(late["customer_id"]), "returns"].sum() \
       < returns.merge(paid_orders, on="order_id").query("placed < @cut").groupby("customer_id").size() \
                .reindex(train2.index.intersection(late["customer_id"])).sum()
no_orders = train2["orders_all"] == 0
assert train2.loc[no_orders, "return_rate"].isna().all()       # undefined, not zero
assert train2.loc[~no_orders, "return_rate"].between(0, 1).all()

NUM2 = NUM + ["returns", "return_rate"]
prep2 = ColumnTransformer([
    ("num", make_pipeline(SimpleImputer(strategy="median", add_indicator=True),
                          FunctionTransformer(np.log1p), StandardScaler()), NUM2),
    ("cat", OneHotEncoder(handle_unknown="ignore"), CAT),
])
m2 = make_pipeline(prep2, LogisticRegression(max_iter=1000)).fit(train2[NUM2 + CAT], train2[TARGET])
print(f"test AUC with return features: {roc_auc_score(test2[TARGET], m2.predict_proba(test2[NUM2 + CAT])[:, 1]):.3f}")
print("all checks passed")
'''

PRE_ALL = GEN + "\n" + quiet(INGEST) + "\n" + quiet(CUSTOMERS) + "\n" + quiet(VALIDATE) + "\n" + quiet(SNAPSHOT) + "\n" + quiet(MODEL)

LEDGER = GEN + "\n" + quiet(INGEST.replace("orders = orders[~resent]", "n_raw = len(orders)\norders = orders[~resent]")) + "\n" + quiet(CUSTOMERS) + "\n" + quiet(VALIDATE) + r'''
import json
print(json.dumps({"crm": len(crm), "customers": len(customers), "raw": n_raw, "dedup": len(orders),
                  "valid": len(valid), "paid": int((valid["status"] == "paid").sum()), "lines": len(lines)}))
'''
led = json.loads(run(LEDGER).strip().splitlines()[-1])

ledger_grid = GRID(
    "The row-count ledger", "Each frame adds one stage. Every count is printed by the pipeline; any change between two stages has a named reason.",
    [
        {"cells": [["CRM rows", f"{led['crm']:,}", "as exported"], ["order rows", f"{led['raw']:,}", "six monthly dumps"]],
         "colLabels": ["stage", "rows", "reason"], "rowLabels": ["", ""],
         "note": "**What landed.** Before any cleaning, write the counts down: every later number is explained relative to these."},
        {"cells": [["CRM rows", f"{led['crm']:,}", "as exported"], ["customers", f"{led['customers']:,}", f"−{led['crm'] - led['customers']} duplicate people (same email)"],
                   ["order rows", f"{led['raw']:,}", "six monthly dumps"], ["unique orders", f"{led['dedup']:,}", f"−{led['raw'] - led['dedup']} re-sent in a later dump"]],
         "colLabels": ["stage", "rows", "reason"], "rowLabels": ["", "", "", ""],
         "note": "**De-duplication.** Customers shrink by the people created twice; orders shrink by the ones a later dump sent again."},
        {"cells": [["unique orders", f"{led['dedup']:,}", ""], ["valid orders", f"{led['valid']:,}", f"−{led['dedup'] - led['valid']} quarantined, each with a reason"],
                   ["paid orders", f"{led['paid']:,}", f"−{led['valid'] - led['paid']:,} refunded, excluded by definition"],
                   ["paid order lines", f"{led['lines']:,}", "one row per item: the grain changed"]],
         "colLabels": ["stage", "rows", "reason"], "rowLabels": ["", "", "", ""],
         "note": "**Validation and the change of grain.** Quarantine removes three orders. Exploding items makes more rows, not fewer — which is expected, and is why the merge with products is checked to add none."},
    ], hint="Step through the stages.")

blocks = [
    H2("01", "brief", "The brief"),
    P("**A retailer wants to predict which customers will order again in the next 60 days, so marketing can reach the others first.** Your job is the dataset, not the model: one row per customer per snapshot date, features built only from what was known on that date, a label from the 60 days after it, and a report that says what was dropped and why. The sources are what such projects really start with: a CRM export, monthly order dumps from an API as JSON lines, and a product table in Parquet."),
    DIAGRAM("flow", "The project pipeline", "Every stage is a function with a printed count. The snapshot stage is where leakage is prevented: features from before the cutoff, label from after it.",
            nodes=[{"id": "a", "label": "land", "sub": "CSV · JSONL · Parquet", "tone": "accent"},
                   {"id": "b", "label": "ingest", "sub": "text first, lineage column", "tone": "teal"},
                   {"id": "c", "label": "clean customers", "sub": "normalise, de-duplicate", "tone": "violet"},
                   {"id": "d", "label": "validate orders", "sub": "contract, quarantine", "tone": "warn"},
                   {"id": "e", "label": "explode + join", "sub": "validate='m:1'", "tone": "teal"},
                   {"id": "f", "label": "snapshot at cutoff", "sub": "features before, label after", "tone": "good"},
                   {"id": "g", "label": "pipeline + report", "sub": "ColumnTransformer, Parquet, JSON", "tone": "good"}],
            edges=[["a", "b"], ["b", "c"], ["b", "d"], ["c", "d"], ["d", "e"], ["e", "f"], ["f", "g"]], cols=4),
    TABLE(["Requirement", "Why", "Where it is met"],
          [["Every row traceable to its source file", "A wrong value can be traced and its file re-loaded", "`source_file` added at ingest"],
           ["Each person appears once", "Duplicates split a customer's history and double-count them", "Customers de-duplicated by normalised email; orders re-pointed"],
           ["Bad records are kept, with a reason", "Silent drops make totals impossible to reconcile", "Contract with lazy validation; quarantine table"],
           ["Joins cannot add rows", "A duplicated key in a lookup multiplies revenue", "`merge(..., validate=\"m:1\")` and a row-count assertion"],
           ["Features only from before the cutoff", "Anything later is not available when the model is used", "`snapshot()` filters by time and asserts the wall"],
           ["Train and test from different dates", "A random split mixes the future into training", "Snapshots on 1 March (train) and 1 May (test)"],
           ["Preprocessing learned from training data only", "Statistics from test data are a leak", "`ColumnTransformer` inside a `Pipeline`, fitted on train"]],
          caption="These seven requirements come from lessons 5.1 to 8.5. The project is where they are applied together."),

    H2("02", "ingest", "Look, then ingest"),
    P("**Before writing any parsing code, look at the files: their sizes, their first lines, their formats.** The generator that produced them is hidden on purpose — in a real project you do not know how the data was made, only what arrived."),
    code("what landed", LOOK, setup=GEN,
         caption="**Three formats, eight files.** The CRM is a CSV whose first lines look perfectly clean — its faults only show up when values are counted, in the next steps. The orders are JSON lines with a nested `items` list. The products table is Parquet, so its types come with it."),
    code("ingest every source, with lineage", INGEST, setup=GEN,
         caption="**March's dump re-sent 40 orders that February had already delivered.** Keeping the last copy of each `order_id` removes them; without that step, those 40 orders would be counted twice in every feature. `source_file` on every row is what made the cause visible in one line."),

    H2("03", "clean", "Clean the customers"),
    P("**The CRM has the usual faults of a hand-entered system: the same person created twice, names with extra spaces, countries written five ways, a few sign-up dates that say `unknown`.** Each is fixed by a rule that can be stated in one sentence, and each fix is counted."),
    code("normalise, map countries, de-duplicate by email", CUSTOMERS, setup=GEN + "\n" + quiet(INGEST),
         caption="**60 people were in the CRM twice** — same email in a different case, a padded name, a new id. De-duplicating keeps the oldest id and builds an `id_map`, so their orders can be re-pointed to one customer instead of being lost. Eight spellings became four country codes, and no value was left unmapped, which is checked rather than assumed. The `unknown` sign-up dates become `NaT`; they stay in the data as missing, to be handled by the model pipeline."),
    CALLOUT("trap", "De-duplicating customers without re-pointing their orders",
            "Dropping the duplicate customer rows is half the job. Their orders still carry the dropped ids, so an inner join to customers would silently discard them and a left join would leave them without a country. The `id_map` maps every old id to the surviving one, and it is applied to the orders before they are validated."),

    H2("04", "validate", "Validate, quarantine, and change the grain"),
    P("**The orders get a contract: unique ids, a known customer, a timestamp, a known status, at least one item.** Rows that fail go to quarantine with the check they failed. Then each order's `items` list is exploded to one row per item and joined to products — a change of grain that must not change the total."),
    code("contract, quarantine, explode, join", VALIDATE, setup=GEN + "\n" + quiet(INGEST) + "\n" + quiet(CUSTOMERS),
         caption="**Three orders out of more than twelve thousand failed, each for a different reason**: one has no timestamp, one has no items, and one references customer `C99999`, who does not exist. All three are in May's file, which is what a producer would want to be told. Exploding and joining produced one row per item, and the assertion confirms that the product join added no rows and found a price for every item."),
    ledger_grid,

    H2("05", "snapshot", "Snapshots: features before, label after"),
    P("**A model used on 1 June can only know what happened before 1 June.** The dataset therefore has to be built the same way: pick a cutoff date, compute every feature from events strictly before it, and take the label from a window strictly after it. Training and test sets are two snapshots at different cutoffs, so the test measures how the model does on a later period it has never seen."),
    code("two snapshots, two months apart", SNAPSHOT, setup=GEN + "\n" + quiet(INGEST) + "\n" + quiet(CUSTOMERS) + "\n" + quiet(VALIDATE),
         caption="**The training snapshot has fewer customers than the test one**, because customers who signed up between the two cutoffs did not exist yet on 1 March. Rows with no past orders get explicit values — zero orders, 999 days since the last — rather than missing ones, because 'never ordered' is a fact. The share active in the next 60 days falls between the snapshots, as some customers fade; a model trained on March has to cope with that."),
    DL(("Cutoff", "The moment the snapshot represents. Features use events before it; nothing after it is visible."),
       ("Label window", "The period after the cutoff that defines the label — here, any paid order in the next 60 days."),
       ("Time wall", "`past.max() < cutoff ≤ future.min()`, asserted in code rather than trusted."),
       ("Snapshot table", "One row per entity per cutoff; stacking several cutoffs gives more training rows without mixing time.")),

    H2("06", "model", "Prove the dataset is usable, and that it does not leak"),
    P("**The last step fits a simple pipeline, not to build the best model but to check that the dataset behaves as an honest one should.** The imputer, the log transform, the scaler and the encoder are all inside the pipeline, so their statistics come from the training snapshot only. A comparison with the simplest possible baseline — recency alone — and with a deliberately leaked feature shows what honest and dishonest results look like."),
    code("pipeline, baseline, a planted leak, and the outputs", MODEL, setup=GEN + "\n" + quiet(INGEST) + "\n" + quiet(CUSTOMERS) + "\n" + quiet(VALIDATE) + "\n" + quiet(SNAPSHOT),
         caption="**The honest model beats recency alone by a modest margin, which is what real behavioural data usually gives.** Replacing one feature with order counts that include the months after the cutoff pushes the test AUC far higher. That jump is the signature of a leak: a result that looks like a breakthrough, from a feature the model could never have at prediction time. The dataset is written as Parquet with its cutoff column, and the report records what was dropped and what is still missing."),
    CALLOUT("insight", "A baseline and a planted leak are part of the deliverable",
            "Reporting only the model's score gives a reader no way to judge it. Next to recency alone, the honest score says how much the extra features add. Next to the leaked score, it shows that the pipeline is capable of detecting a leak — and that the honest number is the one with no future in it."),

    H2("07", "extend", "Extend the project"),
    EX("Add return features without leaking", "advanced", 45,
       ["The retailer adds a returns feed: which order was returned and when the return was recorded. Add two features to each snapshot — the number of the customer's past orders that were returned, and the share returned — using only returns known at the cutoff. Then refit the pipeline with them."],
       ["A return counts only if it was recorded before the cutoff, even when its order was placed before it.",
        "Customers with no past orders get a missing return rate, not zero.",
        "No snapshot gains or loses rows.",
        "A test shows that some returns recorded after the cutoff exist for orders placed before it, and that they are excluded.",
        "The pipeline is refitted with the new columns and evaluated on the later snapshot."],
       "Filter returns by `returned_at < cutoff`, then left-join them to the customer's past orders with `indicator=True` to know which orders were returned.",
       solution("returns_features.py", EXSOL, [
           P("**The order date is not the right filter; the return date is.** An order placed on 25 February and returned on 10 March is, on 1 March, an order that has not been returned. Filtering returns by when they were recorded gives the feature the value it would really have had."),
           P("**`validate=\"1:1\"` on the join of past orders to known returns** guarantees each order is counted once, so the returns count can never exceed the order count — which the tests also check."),
           P("**The new features do not improve the test AUC here (0.788 against 0.789)**, and that is a legitimate result: in this data, returns are unrelated to whether a customer orders again. A feature that adds nothing is removed; a feature that adds a lot is checked for leakage."),
           P("**A return rate for a customer with no orders is undefined**, so it stays missing and the pipeline's imputer, with `add_indicator=True`, handles it and records that it was missing. Filling it with zero would say 'never returns anything' about someone who never bought anything."),
       ], setup=PRE_ALL)),
    CALLOUT("scenario", "What reviewers look for in a project like this",
            "**A row-count ledger** that explains every change between stages. **A quarantine** with reasons rather than silent drops. **A time wall** asserted in code. **A baseline** next to the model's score. **A report** of missing values and dropped records. Each is cheap to add, and together they are what makes a dataset trustworthy enough for someone else to build on."),
]

L = lesson(
    "9.3",
    lede="**This project takes three messy sources — a CRM export, monthly JSON order dumps and a product table — to a model-ready dataset of customer snapshots, using the techniques of the whole course in order.** Each stage prints its counts, keeps its rejects with reasons, and checks the property it is responsible for: no duplicated people, no rows added by a join, no feature from the future. It ends by fitting a simple pipeline to prove the dataset is usable and honest.",
    objectives=[
        "Ingest several formats with lineage and remove records a source sent twice",
        "Clean and de-duplicate an entity table and carry the changes through to related records",
        "Validate with a contract, quarantine failures, and change grain without changing totals",
        "Build point-in-time snapshots with features before a cutoff and labels after it",
        "Fit a leak-proof preprocessing pipeline and report a baseline, a planted leak and the dataset's gaps",
    ],
    prerequisites=["6.9", "8.4", "8.5", "9.2"],
    blocks=blocks,
    takeaways=[
        "**Look at what landed before writing a parser**, and write the counts down.",
        "**Add `source_file` at ingest**: it turns a mystery into a one-line diagnosis.",
        "**De-duplicating an entity means re-pointing everything that references it.**",
        "**Quarantine with reasons, and keep a ledger** that explains every change in row count.",
        "**Assert joins cannot add rows** with `validate=` and a count check.",
        "**Snapshots: features strictly before the cutoff, label strictly after**, and train and test at different cutoffs.",
        "**Report a baseline and test for leaks**; a score that looks like a breakthrough usually is one.",
    ],
    quiz=[
        Q("A later monthly dump re-sends 40 orders from the previous month. What happens if they are not removed?",
          ["The JSON reader rejects the whole file", "Those orders are counted twice in features", "pandas merges duplicate rows automatically", "Only the order date changes"], 1,
          "Every per-customer count and total would include the 40 orders twice. Keeping one row per `order_id` — the latest copy — fixes it, and `source_file` shows which dump caused it."),
        Q("Customers are de-duplicated by email. What else must happen?",
          ["The email column should be dropped afterwards", "Orders must be re-pointed to the surviving id", "Every customer id must be regenerated", "Duplicates must be sent to quarantine"], 1,
          "The duplicate rows' orders still reference the dropped ids. Without a mapping from old to surviving id, those orders are lost in an inner join or orphaned in a left join."),
        Q("Training features are built on 1 March. Which return should count toward them?",
          ["Every return of an order placed before 1 March", "Only returns recorded before 1 March", "Every return in the whole dataset", "Only returns within 60 days after 1 March"], 1,
          "On 1 March, a return recorded on 10 March has not happened yet. Filtering by the order date would let future information into the feature."),
        Q("Adding one feature raises the test AUC from 0.79 to 0.91. What do you check first?",
          ["Whether the regularisation strength is too weak", "Whether the feature uses later data", "Whether the test set is far too small", "Whether the scaler was fitted on train"], 1,
          "A large jump from one feature is the classic sign of leakage. Check how the feature is computed and whether any of its inputs come from after the snapshot's cutoff."),
    ],
    interview=[
        IQ("core", "Walk me through how you would build a churn dataset from raw order data.",
           "Choose the prediction moment and label: for example, 'will this customer order in the next 60 days?' evaluated on a cutoff date. Build features only from events before the cutoff, take the label from the window after it, and assert the time wall in code. Make several snapshots at different cutoffs; train on earlier ones and test on later ones. Before that, ingest with lineage, de-duplicate customers and re-point their orders, validate orders with quarantine, and check every join for row-count changes.",
           "Starting from the prediction moment rather than the features is what interviewers listen for."),
        IQ("core", "How do you make sure a dataset you hand over is trustworthy?",
           "A row-count ledger from source to output with a reason for every change; a quarantine table with reasons for every rejected record; contracts on the inputs; assertions on joins and on the time wall; and a report with missing rates, the label rate per snapshot, and a simple baseline score. Someone else should be able to reconcile my totals with the source without asking me.",
           "The idea that another person can reconcile your numbers without you is the bar to state."),
        IQ("advanced", "Your model's offline AUC is 0.91 but it performs much worse in production. What do you suspect?",
           "Leakage first: a feature computed with information after the prediction moment — a count over all time, a status updated later, a return recorded after the cutoff. Then training-serving skew: features computed differently offline and online, different handling of missing values, or a preprocessing step fitted on all data. Then drift between the training period and now. I would recompute the suspicious features as of the cutoff and compare their offline values with what the production system had at that time.",
           "Separating leakage, skew and drift — and saying how to tell them apart — is the strong answer."),
    ],
)

emit(L, "courses/data/lessons/09_production/9.3.js", "Project: From Raw Files to a Model-Ready Dataset")
