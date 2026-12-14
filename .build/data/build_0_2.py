"""Lesson 0.2 — Python's Own Structures for Records."""
import json

from mk import (CALLOUT, DIAGRAM, DL, EX, GRID, H2, IQ, P, Q, TABLE, code, emit, lesson, run, solution)

GROUP = r'''
import json
from collections import defaultdict
orders = [("A1", "north", 120.0), ("A2", "south", 75.5), ("A3", "north", 40.0),
          ("A4", "east", 300.0), ("A5", "south", 24.5), ("A6", "north", 64.0)]
totals = defaultdict(float); counts = defaultdict(int)
frames = []
for oid, region, amount in orders:
    totals[region] += amount; counts[region] += 1
    frames.append({"oid": oid, "region": region, "amount": amount,
                   "state": [[r, counts[r], round(totals[r], 2)] for r in totals]})
print(json.dumps(frames))
'''


def group_grid():
    fr = json.loads(run(GROUP))
    out = []
    for k, f in enumerate(fr):
        rows = f["state"]
        cur = [r for r, row in enumerate(rows) if row[0] == f["region"]][0]
        new = rows[cur][1] == 1
        note = (f"**Record {f['oid']}: {f['region']}, {f['amount']}.** "
                + (f"`{f['region']}` is not a key yet, so `defaultdict(float)` creates it with 0.0 the moment it is read, and the amount is added to that. No `if key in d` check is needed."
                   if new else f"`{f['region']}` already exists, so the amount is added to its running total in one dictionary lookup — the same cost however many regions there are."))
        if k == len(fr) - 1:
            note += " **All six records are grouped in one pass**, touching each record once: O(n) time, and memory proportional to the number of groups, not the number of records."
        out.append({"cells": [[r[1], r[2]] for r in rows], "rowLabels": [r[0] for r in rows], "colLabels": ["count", "total"],
                    "cur": [cur, 1], "vars": f"processed {k + 1} of {len(fr)}: {', '.join(x['oid'] for x in fr[:k + 1])}", "note": note})
    return GRID("Grouping with a defaultdict, one record at a time", "Six orders summed by region. Each frame is the dictionary after one more record; the highlighted cell is the one that record changed.", out, hint="Six records")


SHAPES = r'''
import sys
import tracemalloc
import pandas as pd

# THE SAME THREE ORDERS, TWO WAYS.
rows = [                                     # row-oriented: one dict per record
    {"order_id": "A1", "region": "north", "amount": 120.0},
    {"order_id": "A2", "region": "south", "amount": 75.5},
    {"order_id": "A3", "region": "north", "amount": 40.0},
]
cols = {                                     # column-oriented: one list per field
    "order_id": ["A1", "A2", "A3"],
    "region":   ["north", "south", "north"],
    "amount":   [120.0, 75.5, 40.0],
}

# Each shape makes a different question cheap:
print("one record :", rows[1])                                  # natural for rows
print("one column :", cols["amount"], "sum =", sum(cols["amount"]))  # natural for columns

# Converting between them, by hand and with pandas:
as_cols = {k: [r[k] for r in rows] for k in rows[0]}
as_rows = [dict(zip(cols, vals)) for vals in zip(*cols.values())]
print("round trip ok:", as_cols == cols and as_rows == rows)
print(pd.DataFrame(rows).equals(pd.DataFrame(cols)))           # both build the same frame
print(pd.DataFrame(cols).to_dict("records") == rows)           # and back to records

# WHAT EACH COSTS AT 100,000 RECORDS:
n = 100_000
tracemalloc.start()
big_rows = [{"id": i, "amount": float(i), "region": "north"} for i in range(n)]
row_mb = tracemalloc.get_traced_memory()[0] / 1e6
tracemalloc.stop()
tracemalloc.start()
big_cols = {"id": list(range(n)), "amount": [float(i) for i in range(n)], "region": ["north"] * n}
col_mb = tracemalloc.get_traced_memory()[0] / 1e6
tracemalloc.stop()
frame_mb = pd.DataFrame(big_cols).memory_usage(deep=True).sum() / 1e6
print(f"list of dicts {row_mb:.1f} MB | dict of lists {col_mb:.1f} MB | DataFrame {frame_mb:.1f} MB")
'''

CONTAINERS = r'''
import timeit
import random
from collections import Counter, defaultdict

random.seed(0)
ids = [f"C{i:06d}" for i in range(100_000)]
probe = random.sample(ids, 1_000)

# MEMBERSHIP: a list scans, a set hashes.
as_list, as_set = ids, set(ids)
t_list = timeit.timeit(lambda: [p in as_list for p in probe], number=1)
t_set = timeit.timeit(lambda: [p in as_set for p in probe], number=1)
print(f"1,000 lookups: list {t_list * 1000:.0f} ms, set {t_set * 1000:.2f} ms")

# SET ALGEBRA: reconciling two exports by id.
yesterday = {"C1", "C2", "C3", "C4"}
today = {"C2", "C3", "C4", "C5", "C6"}
print("new     :", sorted(today - yesterday))
print("gone    :", sorted(yesterday - today))
print("in both :", len(today & yesterday))

# COUNTING: Counter is a dict that defaults to 0 and knows how to rank.
events = ["view", "click", "view", "buy", "view", "click"]
c = Counter(events)
print(c.most_common(2), "| unseen key ->", c["refund"])

# GROUPING: defaultdict creates the empty list on first use.
orders = [("north", "A1"), ("south", "A2"), ("north", "A3")]
by_region = defaultdict(list)
for region, oid in orders:
    by_region[region].append(oid)
print(dict(by_region))

# TUPLES: immutable, so they can be dict keys and set members; lists cannot.
seen = {("A1", "2026-03-01"), ("A1", "2026-03-02")}        # composite keys
print(("A1", "2026-03-01") in seen)
try:
    {["A1", "2026-03-01"]}
except TypeError as e:
    print("list as a set member ->", e)
'''

NESTED = r'''
import json

payload = json.loads("""
{"page": 1,
 "orders": [
   {"id": "A1", "customer": {"name": "Asha", "tier": "gold"},
    "items": [{"sku": "P1", "qty": 2, "price": 10.0}, {"sku": "P2", "qty": 1, "price": 5.5}]},
   {"id": "A2", "customer": {"name": "Lee"},
    "items": []},
   {"id": "A3",
    "items": [{"sku": "P1", "qty": 1, "price": 10.0}]}
 ]}
""")

# Indexing assumes every key exists; .get() says what to do when it does not.
for o in payload["orders"]:
    customer = o.get("customer") or {}
    print(o["id"], customer.get("name", "<no customer>"), customer.get("tier", "standard"))

# FLATTEN: one row per item, with the parent's fields copied down.
rows = [
    {"order_id": o["id"], "customer": (o.get("customer") or {}).get("name"),
     "sku": it["sku"], "line_total": it["qty"] * it["price"]}
    for o in payload["orders"]
    for it in o.get("items", [])
]
for r in rows:
    print(r)
print("orders:", len(payload["orders"]), "| item rows:", len(rows),
      "| orders with no items:", [o["id"] for o in payload["orders"] if not o.get("items")])
'''

MUTABLE = r'''
import copy

# 1. ONE OBJECT, MANY NAMES: [{}] * 3 is three references to ONE dict.
rows = [{}] * 3
rows[0]["status"] = "paid"
print(rows)                                   # all three changed
rows = [{} for _ in range(3)]                 # three separate dicts
rows[0]["status"] = "paid"
print(rows)

# 2. A MUTABLE DEFAULT ARGUMENT IS CREATED ONCE, when the function is defined.
def add_tag(record, tags=[]):
    tags.append(record)
    return tags
print(add_tag("A1"), add_tag("A2"))           # the second call sees the first's tag
def add_tag(record, tags=None):
    tags = [] if tags is None else tags
    tags.append(record)
    return tags
print(add_tag("A1"), add_tag("A2"))

# 3. A SHALLOW COPY SHARES THE NESTED OBJECTS.
order = {"id": "A1", "items": [{"sku": "P1", "qty": 2}]}
shallow = dict(order)                         # same as order.copy()
deep = copy.deepcopy(order)
shallow["items"][0]["qty"] = 99               # edits the item order also holds
print("original:", order["items"][0]["qty"], "| deep copy:", deep["items"][0]["qty"])
'''

EXSOL = r'''
from collections import defaultdict

def index_by(records: list[dict], key: str) -> dict:
    out = {}
    for r in records:
        k = r[key]
        if k in out:
            raise ValueError(f"duplicate key {k!r}")
        out[k] = r
    return out

def reconcile(old: list[dict], new: list[dict], key: str = "id") -> dict:
    a, b = index_by(old, key), index_by(new, key)
    changed = {}
    for k in a.keys() & b.keys():
        diff = {f: (a[k].get(f), b[k].get(f))
                for f in a[k].keys() | b[k].keys() if a[k].get(f) != b[k].get(f)}
        if diff:
            changed[k] = diff
    return {"added": sorted(b.keys() - a.keys()), "removed": sorted(a.keys() - b.keys()),
            "changed": dict(sorted(changed.items()))}

def totals_by(records: list[dict], group: str, value: str) -> dict:
    out = defaultdict(float)
    for r in records:
        out[r[group]] += r[value]
    return dict(sorted(out.items()))

old = [{"id": "A1", "region": "north", "amount": 120.0},
       {"id": "A2", "region": "south", "amount": 75.5},
       {"id": "A3", "region": "north", "amount": 40.0}]
new = [{"id": "A1", "region": "north", "amount": 120.0},
       {"id": "A3", "region": "east", "amount": 40.0},
       {"id": "A4", "region": "south", "amount": 15.0}]

print(reconcile(old, new))
print(totals_by(new, "region", "amount"))

# tests
assert reconcile(old, old) == {"added": [], "removed": [], "changed": {}}
assert reconcile([], new)["added"] == ["A1", "A3", "A4"]
assert reconcile(old, new)["changed"] == {"A3": {"region": ("north", "east")}}
assert totals_by([], "region", "amount") == {}
try:
    reconcile(old + [old[0]], new)
    raise AssertionError("a duplicate id should raise")
except ValueError as e:
    print("duplicate ->", e)
print("all checks passed")
'''

blocks = [
    H2("01", "rows-cols", "Records or columns"),
    P("**Before any library, a dataset in Python is a list or a dict of other lists and dicts.** Data from an API arrives as JSON, which Python reads as exactly that; a CSV read with the `csv` module is a list of rows. Knowing the two basic layouts — and what each one makes cheap — explains why pandas is organised the way it is."),
    DL(("List of dicts (row-oriented)", "One dict per record. Natural for data that arrives a record at a time — an API page, a log line — and for passing single records around. Every record repeats the field names."),
       ("Dict of lists (column-oriented)", "One list per field. Natural for computing over a field — a sum, a mean, a filter — and far smaller, because each name is stored once. This is how a DataFrame is laid out."),
       ("Tuple", "An immutable sequence. Use it for a fixed-shape record that must not change, or as a composite key in a dict or set."),
       ("Set", "Unique, unordered, hashed members. Use it for membership tests, de-duplication and comparing two collections of ids.")),
    code("the same three orders as rows and as columns", SHAPES,
         caption="**Both layouts build the same DataFrame, and the column layout is about a third the size of the row layout here.** The row layout stores a separate dict — with its own copy of three key references and its own hash table — for every record. pandas is column-oriented for this reason, and stores each numeric column as one block of machine numbers rather than a list of Python objects."),
    CALLOUT("mental", "Collect as rows, compute as columns",
            "Append records as dicts while you collect them — that is how they arrive and it is easy to get right. Convert to columns (a DataFrame) once, before you compute. Appending rows to a DataFrame one at a time is the slow pattern that 1.6 measures: each append copies the whole frame."),

    H2("02", "containers", "The right container for the question"),
    P("**Each built-in container makes one kind of question fast.** Choosing by the question — \"is this id known?\", \"how many of each?\", \"which records belong to this group?\" — is most of what makes plain-Python data code fast enough."),
    TABLE(["Question", "Container", "Cost per operation", "Why"],
          [["Is x in the collection?", "`set` or `dict` keys", "O(1) average", "One hash and one bucket check, however large it is"],
           ["Is x in the collection?", "`list`", "O(n)", "A scan from the start until it is found"],
           ["Look up a record by its id", "`dict` of id → record", "O(1) average", "The index you build once and reuse"],
           ["How many of each value?", "`Counter`", "O(1) per item", "A dict that defaults to 0 and ranks with `most_common`"],
           ["Which records belong to each group?", "`defaultdict(list)`", "O(1) per item", "Creates the empty list on first use"],
           ["What is in A but not B?", "`set` difference", "O(len(A))", "Each member of A is hashed once"]],
          caption="\"O(1) average\" assumes reasonable hashing, which Python's built-in types have. A list is the right choice when order matters and you read it start to finish."),
    code("membership, set algebra, counting, grouping and tuple keys", CONTAINERS,
         caption="**The list lookup is thousands of times slower than the set lookup at this size, and the gap grows with the data.** A loop that checks `if customer_id in known_ids` against a list is the most common accidental O(n²) in data code."),
    group_grid(),

    H2("03", "nested", "Nested data"),
    P("**JSON from an API is nested: a page holds orders, an order holds a customer and a list of items.** Two habits make nested data manageable in plain Python: read optional keys with `.get()` and a default, and flatten to one row per innermost item, copying the parent's fields down. Lesson 5.3 does the same with `pd.json_normalize`."),
    code("reading optional keys and flattening to one row per item", NESTED,
         caption="**Three orders become three item rows — but not one per order.** A2 has no items, so it vanishes from the flattened table; any count of orders taken from the item rows would be wrong. When you flatten, record what had nothing to flatten."),
    CALLOUT("trap", "A missing key and a null value are different",
            "`{\"customer\": null}` and a record with no `customer` key both mean \"no customer\", but `o.get(\"customer\", {})` returns `None` for the first and `{}` for the second — and `None.get(\"name\")` raises. Writing `o.get(\"customer\") or {}` handles both, which is why the code above uses it."),

    H2("04", "mutable", "Mutability: when two names share one object"),
    P("**A Python variable is a name for an object, not a box holding a value.** Lists, dicts and sets are mutable, so if two names refer to the same one, a change through either name is visible through both. Three forms of this cause most of the surprising bugs in plain-Python data code."),
    DIAGRAM("memory", "`rows = [{}] * 3` — three names, one dict", "Multiplying a list copies the references, not the objects. All three positions point at the same dict, so filling in one row fills in all of them.",
            names=[{"name": "rows[0]", "to": "d"}, {"name": "rows[1]", "to": "d"}, {"name": "rows[2]", "to": "d"}],
            objects=[{"id": "d", "type": "dict", "value": "{'status': 'paid'}", "note": "one object, three references", "tone": "crit"}]),
    code("three aliasing bugs, and the fix for each", MUTABLE,
         caption="**Each bug comes from one object being reachable by two names**: three list positions, two function calls sharing a default, and a copy that shares its nested list. `copy.deepcopy` copies all the way down; it is slower, so use it when the nested parts will be changed."),

    H2("05", "practice", "Practice"),
    EX("Reconcile two exports", "foundation", 25,
       ["Two daily exports of orders are lists of dicts. Write `reconcile(old, new, key)` returning the ids added, the ids removed, and, for ids in both, which fields changed (old value, new value). Write `totals_by(records, group, value)` that sums a value per group. Use only the standard library."],
       ["`reconcile` returns `{\"added\": [...], \"removed\": [...], \"changed\": {id: {field: (old, new)}}}`, with ids sorted.",
        "Building the indexes must be O(n): no nested loop over both lists.",
        "A duplicate id inside one export raises `ValueError` naming the id.",
        "A field present in only one version counts as changed, with `None` for the missing side.",
        "Tests: identical inputs, an empty old export, one changed field, an empty input to `totals_by`, and the duplicate-id error."],
       "Index each export into a dict keyed by id first; then the three answers are set operations on the two dicts' keys.",
       solution("reconcile.py", EXSOL, [
           P("**Indexing first turns an O(n × m) comparison into O(n + m).** Comparing each record in `new` against every record in `old` works for ten rows and takes minutes for a million; two dicts and three set operations take the same code and scale linearly."),
           P("**The duplicate check is the important line.** Without it, `out[k] = r` silently keeps the last record for a repeated id, and the reconciliation reports no change for a record that was in fact duplicated."),
           P("**`a[k].keys() | b[k].keys()` catches a field that was added or dropped**, which a loop over only the old record's keys would miss."),
       ])),

    CALLOUT("scenario", "Incident: every customer got the same discount",
            "**Symptom.** After a release, a batch job that built personalised offers sent the same set of discount codes to every customer in a region. The offers looked plausible, so nobody noticed for two days.",
            "**Mechanism.** The job initialised its per-customer records with `offers = [{\"codes\": []}] * len(customers)` and then appended each customer's codes. All the records were one dict, so every customer ended up with the union of everyone's codes. Unit tests used a single customer, where the bug cannot show.",
            "**Fix.** `[{\"codes\": []} for _ in customers]` creates one dict per customer. A test now builds offers for two customers and asserts that their code lists are different objects with different contents."),
]

L = lesson(
    "0.2",
    lede="**Every dataset in Python starts as lists and dicts, and the choice between them decides what is fast and what is slow.** A list of dicts is how records arrive; a dict of lists is how they are computed on; a set answers \"is this id known?\" thousands of times faster than a list. This lesson is the plain-Python groundwork NumPy and pandas are built on.",
    objectives=[
        "Represent a dataset as a list of dicts or a dict of lists, convert between them, and say what each makes cheap",
        "Choose a set, dict, Counter or defaultdict by the question being asked, with its cost",
        "Read optional fields from nested JSON safely and flatten it to one row per item",
        "Recognise the three aliasing bugs — list multiplication, mutable defaults and shallow copies — and fix each",
        "Reconcile two exports by key in linear time",
    ],
    prerequisites=["0.1"],
    blocks=blocks,
    takeaways=[
        "**A list of dicts is row-oriented and a dict of lists is column-oriented**; pandas is column-oriented because computing over a field is the common case.",
        "**Collect records as rows, convert to columns once, then compute.**",
        "**Membership in a list is O(n); in a set or dict it is O(1) on average** — the difference is thousands of times at 100,000 items.",
        "**`Counter` counts and ranks; `defaultdict(list)` groups**; both remove the `if key in d` boilerplate.",
        "**Only immutable values such as tuples can be dict keys or set members**, which makes tuples the natural composite key.",
        "**Read optional nested fields with `.get()`, and treat a null value and a missing key as two cases.**",
        "**Flattening drops parents with no children**; count them separately or your totals will be wrong.",
        "**`[{}] * n`, a mutable default argument and a shallow copy all share one object between names** — the source of most plain-Python data bugs.",
    ],
    quiz=[
        Q("A loop checks `if cid in known` for 50,000 ids, where `known` is a list of 200,000 ids. What is the simplest large speed-up?",
          ["Sort the list before the loop starts", "Make `known` a set before the loop", "Use a while loop instead of a for loop", "Convert the ids to integers first"], 1,
          "A list lookup scans, so the loop does up to 10¹⁰ comparisons; a set lookup hashes, so it does about 50,000 hash lookups. Sorting would allow a binary search but still costs more than the set and needs `bisect` to use."),
        Q("`rows = [{}] * 3; rows[0][\"x\"] = 1`. What is `rows`?",
          ["`[{'x': 1}, {}, {}]` — only the first", "`[{'x': 1}, {'x': 1}, {'x': 1}]`", "It raises a TypeError on assignment", "`[{}, {}, {}]` — the write is lost"], 1,
          "List multiplication copies the reference three times, so all three positions are the same dict. A comprehension, `[{} for _ in range(3)]`, creates three separate dicts."),
        Q("Which structure can be a member of a set?",
          ["A list of two ids", "A tuple of two ids", "A dict of id to name", "A set of two ids"], 1,
          "Set members and dict keys must be hashable, which in practice means immutable. A tuple of strings is hashable; lists, dicts and sets are mutable and are not. (A `frozenset` would work too.)"),
        Q("An API page lists 10 orders; flattening their items gives 27 rows. How many orders are in the flattened table?",
          ["Exactly 10, one for each order there", "Up to 10: itemless orders vanish", "27, one for each of the item rows", "It cannot be known from the items"], 1,
          "Each item row carries its order's id, so the distinct ids in the item rows are the orders that had at least one item. An order with an empty item list produces no rows at all — which is why flattening code should record those orders separately."),
    ],
    interview=[
        IQ("core", "When would you use a list of dicts rather than a DataFrame?",
           "When records arrive one at a time and are small in number — building up API results, passing a record between functions, writing JSON. Appending to a list is O(1); appending to a DataFrame copies it. Once the data is complete and you need to compute over fields, convert it to a DataFrame once.",
           "Mentioning the memory cost — every dict repeats its keys — and that pandas stores numbers as typed arrays shows you know why the conversion pays."),
        IQ("core", "Why is `x in my_list` slow and `x in my_set` fast?",
           "A list has no index, so `in` compares against each element until it finds a match: O(n). A set stores members in a hash table, so `in` hashes x and checks one bucket: O(1) on average. The price is that set members must be hashable and the set has no order.",
           "Adding that a dict's keys behave like a set — so a dict is the tool for lookup by id — rounds the answer off."),
        IQ("advanced", "A function that builds records works in tests and corrupts data in production. Where do you look first?",
           "For shared mutable state: a mutable default argument, a list built with `[obj] * n`, a shallow copy of a nested record, or a module-level dict reused across calls. Tests often use one record or one call, where sharing cannot show. Then reproduce with two records and check `a is b` on the nested objects.",
           "Naming the specific reason the tests passed — one record, one call — is what shows you have debugged this before."),
    ],
)

emit(L, "courses/data/lessons/00_foundations/0.2.js", "Python's Own Structures for Records")
