"""Academy 4.1 — Real-world data tasks: logs, CSV, JSON, paginated APIs, config and validation."""
import csv
import io
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from pk import CALLOUT, DISCLOSE, DRILL, H2, HINTS, P, PYTEST, TABLE, TRACE, code, emit, solution  # noqa: E402

CSV_TEXT = """order_id,email,amount,date
1001,ana@example.com,19.99,2026-03-01
1002,bo@example,5.00,2026-03-01
1003,cy@example.com,-4.50,2026-03-02
1004,di@example.com,12.5,2026-02-30
1005,ed@example.com,abc,2026-03-03
1001,ana@example.com,19.99,2026-03-01
1006,fay@example.com,7.25,2026-03-04
"""


def csv_frames():
    import datetime as dt
    import re
    from decimal import Decimal, InvalidOperation
    rows = list(csv.DictReader(io.StringIO(CSV_TEXT)))
    ids = [r["order_id"] for r in rows]
    seen, good, bad, fr = set(), [], [], []
    fr.append({"cells": ids, "vars": "good = 0, rejected = 0",
               "note": "Seven data rows. Each is validated field by field; a bad row is recorded with its line number and reason, and the job carries on."})
    for i, r in enumerate(rows):
        reason = None
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", r["email"]):
            reason = f"email {r['email']!r} has no domain suffix"
        else:
            try:
                amt = Decimal(r["amount"])
                if amt <= 0:
                    reason = f"amount {amt} is not positive"
            except InvalidOperation:
                reason = f"amount {r['amount']!r} is not a number"
        if reason is None:
            try:
                dt.date.fromisoformat(r["date"])
            except ValueError:
                reason = f"date {r['date']} does not exist"
        if reason is None and r["order_id"] in seen:
            reason = f"order {r['order_id']} is a duplicate"
        if reason:
            bad.append(i)
            note = f"Line {i + 2}: rejected, {reason}."
        else:
            seen.add(r["order_id"]); good.append(i)
            note = f"Line {i + 2}: valid; order {r['order_id']} accepted."
        fr.append({"cells": ids, "ptr": {"row": i}, "tone": {"good": list(good), "crit": list(bad)},
                   "vars": f"good = {len(good)}, rejected = {len(bad)}", "note": note})
    fr.append({"cells": ids, "tone": {"good": good, "crit": bad}, "vars": f"{len(good)} loaded, {len(bad)} rejected",
               "note": "The good rows are loaded and the rejects go to a report a person can act on. A job that crashed on line 3, or skipped bad rows silently, would give them neither."})
    return fr


T_CSV = TRACE("array", "Validating a CSV file row by row",
              "Each cell is one data row, labelled by order id. Green rows are accepted, red rows rejected with a reason. The checks are the ones in the code below, run on the same data.",
              csv_frames())

LOGS = code("log_analyser.py", '''
import re
from collections import Counter, defaultdict
from datetime import datetime

LOG = """\\
2026-03-01T10:00:01Z INFO  GET /api/items 200 12ms
2026-03-01T10:00:02Z INFO  GET /api/items 200 15ms
2026-03-01T10:00:02Z WARN  GET /api/items/7 404 3ms
2026-03-01T10:00:03Z ERROR POST /api/orders 500 230ms
this line is garbage
2026-03-01T10:01:10Z INFO  POST /api/orders 201 88ms
2026-03-01T10:01:11Z ERROR POST /api/orders 500 241ms
2026-03-01T10:01:12Z INFO  GET /api/items 200 9ms
"""

LINE = re.compile(r"(?P<ts>\\S+) (?P<level>[A-Z]+)\\s+(?P<method>[A-Z]+) (?P<path>\\S+) (?P<status>\\d{3}) (?P<ms>\\d+)ms")

def parse(lines):
    for n, line in enumerate(lines, 1):
        m = LINE.fullmatch(line.strip())
        if not m:
            yield n, None                          # report it, do not crash
            continue
        d = m.groupdict()
        d["ts"] = datetime.fromisoformat(d["ts"])  # "Z" is accepted since Python 3.11
        d["status"], d["ms"] = int(d["status"]), int(d["ms"])
        yield n, d

records, bad = [], []
for n, rec in parse(LOG.splitlines()):
    (records.append(rec) if rec else bad.append(n))

print("parsed", len(records), "lines; unparseable line numbers:", bad)
print("by level:", dict(Counter(r["level"] for r in records)))
print("5xx by endpoint:", dict(Counter(f'{r["method"]} {r["path"]}' for r in records if r["status"] >= 500)))

lat = defaultdict(list)
for r in records:
    lat[r["path"]].append(r["ms"])
for path, ms in sorted(lat.items()):
    ms.sort()
    print(f"{path:15} n={len(ms)} median={ms[len(ms) // 2]}ms max={ms[-1]}ms")

per_minute = Counter(r["ts"].strftime("%H:%M") for r in records if r["level"] == "ERROR")
print("errors per minute:", dict(per_minute))
''', caption="A generator parses one line at a time, so the same code handles a 10 GB log in constant memory when given an open file instead of a string. Unparseable lines are counted, never fatal. The median here takes the upper middle value; for exact percentiles use statistics.quantiles.")

CSVCODE = code("csv_loader.py", '''
import csv, io, re, datetime as dt
from decimal import Decimal, InvalidOperation

CSV_TEXT = """''' + CSV_TEXT + '''"""
EMAIL = re.compile(r"[^@\\s]+@[^@\\s]+\\.[^@\\s]+")

def validate(row):
    """Return (clean_row, None) or (None, reason)."""
    if not EMAIL.fullmatch(row["email"]):
        return None, f"email {row['email']!r} has no domain suffix"
    try:
        amount = Decimal(row["amount"])
    except InvalidOperation:
        return None, f"amount {row['amount']!r} is not a number"
    if amount <= 0:
        return None, f"amount {amount} is not positive"
    try:
        date = dt.date.fromisoformat(row["date"])
    except ValueError:
        return None, f"date {row['date']} does not exist"
    return {"order_id": int(row["order_id"]), "email": row["email"].lower(),
            "amount": amount.quantize(Decimal("0.01")), "date": date}, None

def load(f):
    good, rejects, seen = [], [], set()
    reader = csv.DictReader(f)
    missing = {"order_id", "email", "amount", "date"} - set(reader.fieldnames or [])
    if missing:
        raise ValueError(f"missing columns: {sorted(missing)}")   # structural: stop
    for line_no, row in enumerate(reader, start=2):              # line 1 is the header
        clean, reason = validate(row)
        if clean and clean["order_id"] in seen:
            clean, reason = None, f"order {row['order_id']} is a duplicate"
        if clean:
            seen.add(clean["order_id"]); good.append(clean)
        else:
            rejects.append((line_no, reason))                    # row-level: record, continue
    return good, rejects

good, rejects = load(io.StringIO(CSV_TEXT))
print(len(good), "loaded, total", sum(r["amount"] for r in good))
for line_no, reason in rejects:
    print(f"  line {line_no}: {reason}")

out = io.StringIO()
w = csv.DictWriter(out, fieldnames=["order_id", "email", "amount", "date"], lineterminator="\\n")
w.writeheader(); w.writerows(good)
print(out.getvalue(), end="")
try:
    load(io.StringIO("id,email\\n1,a@b.co\\n"))
except ValueError as e:
    print("ValueError:", e)
''', caption="Two kinds of failure, handled differently: a missing column means the whole file is wrong, so stop; a bad row means one record is wrong, so record it and continue. Always open real files with newline='' and an explicit encoding when using the csv module.")

JSONCODE = code("json_transform.py", '''
import json

raw = """{
  "users": [
    {"id": 1, "name": "Ana", "address": {"city": "Lisbon", "geo": {"lat": 38.7, "lng": -9.1}}, "tags": ["admin", "beta"]},
    {"id": 2, "name": "Bo", "address": {"city": "Oslo"}, "tags": []},
    {"id": 3, "name": "Cy"}
  ],
  "next": null
}"""

def flatten(obj, prefix="", sep="."):
    """Nested dicts become dotted keys; lists are kept as values."""
    out = {}
    for k, v in obj.items():
        key = f"{prefix}{sep}{k}" if prefix else k
        if isinstance(v, dict):
            out.update(flatten(v, key, sep))
        else:
            out[key] = v
    return out

def get_path(obj, path, default=None):
    """Safe nested lookup: get_path(u, "address.geo.lat")."""
    for part in path.split("."):
        if not isinstance(obj, dict) or part not in obj:
            return default
        obj = obj[part]
    return obj

data = json.loads(raw)
for u in data["users"]:
    print(flatten(u))
print([get_path(u, "address.city", "unknown") for u in data["users"]])

by_tag = {}
for u in data["users"]:
    for t in u.get("tags", []):
        by_tag.setdefault(t, []).append(u["id"])
print(json.dumps({"by_tag": by_tag, "count": len(data["users"])}, sort_keys=True))

from datetime import date
from decimal import Decimal
def default(o):                          # teach json about types it does not know
    if isinstance(o, date): return o.isoformat()
    if isinstance(o, Decimal): return str(o)
    raise TypeError(f"not JSON serialisable: {type(o).__name__}")
print(json.dumps({"when": date(2026, 3, 1), "amount": Decimal("19.99")}, default=default))
try:
    json.loads('{"a": 1,}')
except json.JSONDecodeError as e:
    print("JSONDecodeError:", e.msg, "at line", e.lineno, "column", e.colno)
''', caption="JSON from other systems is missing fields more often than not: get_path and .get with defaults keep one absent key from crashing a whole batch. Decimal is written as a string so no precision is lost on the way out.")

API = code("paginated_api.py", '''
import time

class FakeAPI:
    """Stands in for an HTTP API: cursor pagination, a rate limit and occasional failures."""
    def __init__(self, n_items, page_size=4, fail_on=()):
        self.items = [{"id": i, "value": i * i} for i in range(n_items)]
        self.page_size, self.fail_on, self.calls = page_size, set(fail_on), 0

    def get(self, cursor=None):
        self.calls += 1
        if self.calls in self.fail_on:
            raise ConnectionError(f"call {self.calls}: connection reset")
        start = int(cursor or 0)
        page = self.items[start:start + self.page_size]
        nxt = start + self.page_size
        return {"data": page, "next": str(nxt) if nxt < len(self.items) else None}

def fetch_all(api, max_retries=3, sleep=lambda s: None):
    """Follow cursors until next is None; retry each page on ConnectionError with backoff."""
    cursor, out = None, []
    while True:
        for attempt in range(max_retries + 1):
            try:
                resp = api.get(cursor)
                break
            except ConnectionError as e:
                if attempt == max_retries:
                    raise RuntimeError(f"giving up on cursor {cursor!r}") from e
                sleep(0.1 * 2 ** attempt)              # 0.1, 0.2, 0.4 s
        out.extend(resp["data"])
        cursor = resp["next"]
        if cursor is None:
            return out

api = FakeAPI(10)
items = fetch_all(api)
print(len(items), "items in", api.calls, "calls; ids", [i["id"] for i in items])

waits = []
api = FakeAPI(10, fail_on={2, 3})                       # page 2 fails twice, then succeeds
items = fetch_all(api, sleep=waits.append)
print(len(items), "items in", api.calls, "calls; backoff waits", waits)

api = FakeAPI(10, fail_on={2, 3, 4, 5})
try:
    fetch_all(api)
except RuntimeError as e:
    print("RuntimeError:", e, "| cause:", repr(e.__cause__))
print(fetch_all(FakeAPI(0)))
''', caption="The fake API makes the paging, retry and give-up paths testable without a network. Passing `sleep` in as a parameter lets tests record the backoff instead of waiting; real code uses time.sleep and adds random jitter (a4.2). With requests or httpx the loop is the same: call, check the status, follow the cursor.")

CONFIG = code("layered_config.py", '''
import json, os

DEFAULTS = {"db": {"host": "localhost", "port": 5432, "pool": {"min": 1, "max": 5}}, "debug": False, "workers": 2}

def deep_merge(base, override):
    """Return a new dict: override's values win; nested dicts are merged, not replaced."""
    out = dict(base)
    for k, v in override.items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = deep_merge(out[k], v)
        else:
            out[k] = v
    return out

def from_env(environ, prefix="APP_"):
    """APP_DB__PORT=6000 -> {"db": {"port": 6000}}; values parsed as JSON when possible."""
    out = {}
    for key, raw in environ.items():
        if not key.startswith(prefix):
            continue
        path = key[len(prefix):].lower().split("__")
        try:
            val = json.loads(raw)
        except json.JSONDecodeError:
            val = raw                                  # plain strings stay strings
        node = out
        for p in path[:-1]:
            node = node.setdefault(p, {})
        node[path[-1]] = val
    return out

file_cfg = json.loads('{"db": {"host": "db.internal", "pool": {"max": 20}}, "workers": 8}')
env = {"APP_DB__PORT": "6000", "APP_DEBUG": "true", "HOME": "/ignored", "APP_DB__USER": "svc"}
cfg = deep_merge(deep_merge(DEFAULTS, file_cfg), from_env(env))
print(json.dumps(cfg, indent=1, sort_keys=True))
print("shallow merge loses pool.min:", (DEFAULTS | file_cfg)["db"])
assert DEFAULTS["db"]["port"] == 5432                 # the defaults were not mutated
''', caption="Precedence is defaults < file < environment, the usual order. A shallow `|` replaces the whole db section, losing pool.min and port. Everything that comes from outside should then pass through validation, as the next section does.")

VALIDATE = code("validation.py", '''
from dataclasses import dataclass, field

class ValidationError(ValueError):
    def __init__(self, errors):
        self.errors = errors
        super().__init__("; ".join(f"{k}: {v}" for k, v in errors.items()))

@dataclass(frozen=True)
class Signup:
    email: str
    age: int
    plan: str = "free"
    tags: tuple[str, ...] = field(default_factory=tuple)

    PLANS = ("free", "pro", "team")

    @classmethod
    def parse(cls, data: dict) -> "Signup":
        errors = {}
        email = str(data.get("email", "")).strip().lower()
        if "@" not in email or email.startswith("@") or email.endswith("@"):
            errors["email"] = "must look like name@domain"
        try:
            age = int(data.get("age"))
            if not 13 <= age <= 120:
                errors["age"] = "must be between 13 and 120"
        except (TypeError, ValueError):
            errors["age"] = "must be a whole number"; age = None
        plan = data.get("plan", "free")
        if plan not in cls.PLANS:
            errors["plan"] = f"must be one of {', '.join(cls.PLANS)}"
        unknown = set(data) - {"email", "age", "plan", "tags"}
        if unknown:
            errors["_"] = f"unknown fields: {sorted(unknown)}"
        if errors:
            raise ValidationError(errors)              # report ALL problems at once
        return cls(email, age, plan, tuple(data.get("tags", ())))

print(Signup.parse({"email": " Ana@Example.com ", "age": "34", "tags": ["x"]}))
for bad in ({"email": "nope", "age": "abc", "plan": "gold"}, {"email": "a@b.co", "age": 8, "admin": True}, {}):
    try:
        Signup.parse(bad)
    except ValidationError as e:
        print("ValidationError:", e.errors)
''', caption="Collecting every error before raising lets a form show all problems at once instead of one per submission. In a FastAPI or similar service, pydantic models do this declaratively; writing it by hand once shows what they check.")

DRILLS = [
    DRILL("E1", "Top 3 IP addresses by request count from an access log", "beginner", [
        HINTS("The IP is the first whitespace-separated field. Counter.most_common(3)."),
        DISCLOSE("**Solution**", code("top_ips.py", '''
from collections import Counter
log = """10.0.0.1 - - "GET /" 200
10.0.0.2 - - "GET /a" 200
10.0.0.1 - - "GET /b" 404

10.0.0.3 - - "GET /" 200
10.0.0.1 - - "GET /c" 200
10.0.0.2 - - "GET /" 500"""
ips = Counter(line.split(maxsplit=1)[0] for line in log.splitlines() if line.strip())
print(ips.most_common(3))
'''), P("The `if line.strip()` skips the blank line, which would otherwise raise IndexError. With an open file, iterate over it directly: `for line in f`.")),
    ]),
    DRILL("E2", "Convert a list of flat records into nested JSON grouped by a key", "intermediate", [
        HINTS("setdefault(key, []).append(...) builds the groups; json.dumps(indent=2) prints them."),
        DISCLOSE("**Solution**", code("nest.py", '''
import json
rows = [{"team": "eng", "name": "ana"}, {"team": "ops", "name": "bo"}, {"team": "eng", "name": "cy"}]
nested = {}
for r in rows:
    nested.setdefault(r["team"], []).append({k: v for k, v in r.items() if k != "team"})
print(json.dumps(nested, indent=2))
'''), P("O(n). Removing the grouping key from each record avoids repeating it.")),
    ]),
    DRILL("E3", "Why is this CSV parser wrong?", "intermediate", [
        code("naive_csv.py", '''
line = 'ana,"Lisbon, Portugal",34'
print(line.split(","))
'''),
        DISCLOSE("**Answer**", code("csv_module.py", '''
import csv, io
line = 'ana,"Lisbon, Portugal",34'
print(next(csv.reader(io.StringIO(line))))
'''), P("CSV allows quoted fields containing commas, quotes and newlines. split(',') breaks them; the csv module implements the quoting rules.")),
    ], prompt=[P("Look at the output, then say what the code should do.")]),
]

EX_SOL = solution("test_order_import.py", PYTEST('''
import csv, io, re, datetime as dt
from decimal import Decimal, InvalidOperation
import pytest

EMAIL = re.compile(r"[^@\\s]+@[^@\\s]+\\.[^@\\s]+")
COLUMNS = {"order_id", "email", "amount", "date"}

def parse(convert, text, message):
    """Convert text or raise ValueError(message): one readable reason per failure,
    whatever the library's own exception type or wording."""
    try:
        return convert(text)
    except (ValueError, InvalidOperation):
        raise ValueError(message) from None

def import_orders(f):
    """Return (orders, rejects). Raises ValueError if columns are missing."""
    reader = csv.DictReader(f)
    missing = COLUMNS - set(reader.fieldnames or [])
    if missing:
        raise ValueError(f"missing columns: {sorted(missing)}")
    orders, rejects, seen = [], [], set()
    for line_no, row in enumerate(reader, start=2):
        try:
            oid = parse(int, row["order_id"], "order_id is not an integer")
            if not EMAIL.fullmatch(row["email"].strip()):
                raise ValueError("bad email")
            amount = parse(Decimal, row["amount"], "amount is not a number")
            if amount <= 0:
                raise ValueError("amount must be positive")
            date = parse(dt.date.fromisoformat, row["date"].strip(), "date is not a real date")
            if oid in seen:
                raise ValueError("duplicate order_id")
        except ValueError as e:
            rejects.append((line_no, str(e)))
            continue
        seen.add(oid)
        orders.append({"order_id": oid, "email": row["email"].strip().lower(), "amount": amount, "date": date})
    return orders, rejects

def f(text):
    return io.StringIO("order_id,email,amount,date\\n" + text)

def test_valid_rows_are_loaded():
    orders, rejects = import_orders(f("1,A@x.io,9.99,2026-01-31\\n"))
    assert rejects == [] and orders[0]["email"] == "a@x.io" and orders[0]["amount"] == Decimal("9.99")

@pytest.mark.parametrize("row, reason", [
    ("x,a@x.io,1,2026-01-01", "order_id is not an integer"),
    ("1,a@x,1,2026-01-01", "bad email"),
    ("1,a@x.io,0,2026-01-01", "amount must be positive"),
    ("1,a@x.io,ten,2026-01-01", "amount is not a number"),
    ("1,a@x.io,1,2026-02-30", "date is not a real date"),
])
def test_bad_rows_are_rejected_with_a_reason(row, reason):
    orders, rejects = import_orders(f(row + "\\n"))
    assert orders == [] and rejects == [(2, reason)]

def test_duplicates_keep_the_first():
    orders, rejects = import_orders(f("1,a@x.io,1,2026-01-01\\n1,b@x.io,2,2026-01-02\\n"))
    assert [o["email"] for o in orders] == ["a@x.io"] and rejects == [(3, "duplicate order_id")]

def test_quoted_commas_survive():
    orders, _ = import_orders(io.StringIO('order_id,email,amount,date,note\\n1,a@x.io,1,2026-01-01,"hi, there"\\n'))
    assert len(orders) == 1

def test_missing_column_stops_the_import():
    with pytest.raises(ValueError, match="amount"):
        import_orders(io.StringIO("order_id,email,date\\n"))

def test_empty_file_after_header():
    assert import_orders(f("")) == ([], [])
'''), [
    P("**Contract first.** Structural problems (missing columns) raise; row problems are collected with line numbers and reasons. That split is the core design decision, and the tests encode it."),
    P("**One test per rejection reason**, parametrised, each asserting the line number as well as the reason, because a reject report that points at the wrong line is nearly useless."),
    P("**Own the messages.** A first version passed library errors straight through, and its own tests failed: a bad Decimal reports `[<class 'decimal.ConversionSyntax'>]`, and the wording of the impossible-date error changed in Python 3.14. The `parse` helper turns each failure into one stable, readable reason, so neither the report nor the tests depend on a library's wording."),
    P("**Extra columns and quoting** are tested too: real exports grow columns and contain commas inside quotes. The empty-file test checks the importer does not crash when there is only a header."),
])

lesson = {
    "id": "a4.1",
    "lede": "Most day-to-day Python is moving data between formats while refusing to be fooled by it. This lesson builds the tools every backend and data engineer writes sooner or later: **a log analyser, a CSV loader that reports bad rows instead of crashing, a JSON flattener and transformer, a paginated API client with retries, layered configuration, and input validation that reports every error at once**. Each runs on realistic messy input, and the CSV checks are traced row by row.",
    "objectives": [
        "Parse semi-structured logs with regular expressions, one line at a time",
        "Load CSV with the csv module, separating structural errors from row errors",
        "Transform nested JSON safely, including types JSON does not support",
        "Follow cursor pagination with retries and backoff, tested without a network",
        "Merge configuration from defaults, files and the environment, and validate input at the boundary",
    ],
    "prerequisites": ["a1.4", "a3.1"],
    "blocks": [
        H2("01", "logs", "Log analyser", "Regex, counters and constant memory"),
        LOGS,
        H2("02", "csv", "CSV with bad rows", "Record the problem, keep going"),
        T_CSV,
        CSVCODE,
        CALLOUT("trap", "Floats and naive splitting for tabular money data",
                "`float(\"19.99\")` is not exactly 19.99, and `line.split(\",\")` breaks on any quoted comma. Parse amounts with Decimal (or to integer cents) and rows with the csv module. pandas is the right tool for analysis on large clean files; for an import that must account for every bad row, plain csv plus explicit validation is clearer."),
        H2("03", "json", "JSON in, JSON out", "Missing fields and unsupported types"),
        JSONCODE,
        H2("04", "api", "A paginated API client", "Cursors, retries and giving up"),
        API,
        H2("05", "config", "Configuration and validation", "Layers, precedence and all the errors at once"),
        CONFIG,
        VALIDATE,
        TABLE(["Input", "Validate", "On failure"], [
            ["Whole file or request structure", "Columns, required top-level keys", "Reject the whole input"],
            ["One record or field", "Type, range, format, uniqueness", "Record the reason, continue"],
            ["Configuration", "Types and allowed values at start-up", "Refuse to start, naming the key"],
            ["External API response", "Status code, then the fields you use", "Retry if transient, otherwise raise"],
        ]),

        H2("06", "practice", "Practice", "Three more with graded hints"),
        *DRILLS,

        {"t": "exercise", "kind": "Build", "title": "An order importer with a full test suite", "difficulty": "intermediate", "minutes": 45,
         "body": [P("Write `import_orders(f)` that reads a CSV of order_id, email, amount and date, and returns (orders, rejects). Every reject carries its file line number and a reason. A missing column stops the import with ValueError.")],
         "requirements": [
             "Use csv.DictReader; amounts as Decimal; dates with date.fromisoformat",
             "Reject non-integer ids, bad emails, non-positive or non-numeric amounts, impossible dates and duplicate ids",
             "Keep the first of any duplicate",
             "Write pytest tests, parametrised over the rejection reasons, asserting the line numbers",
             "Test extra columns, quoted commas and a header-only file",
         ],
         "hint": "One try block per row, catching ValueError and InvalidOperation, keeps the loop simple.",
         "solution": EX_SOL},

        CALLOUT("scenario", "A nightly import that loaded nothing for a week",
                "**Symptom.** A partner's CSV import reported success every night, yet no new orders appeared. Nobody noticed for a week.",
                "**Mechanism.** The partner renamed a column from `amount` to `total`. The loader read `row.get(\"amount\")`, got None for every row, and a broad `except` skipped each one as \"bad data\". Zero rows loaded counted as success.",
                "**Fix.** A structural check that raises on missing columns, as in this lesson; row rejects written to a report with reasons; and an alert when the reject rate passes 5% or the load count is zero. A test feeds the renamed header and expects the import to fail loudly."),
    ],
    "takeaways": [
        "Parse logs **one line at a time** with a compiled regex; count what does not match.",
        "Separate **structural errors** (stop) from **row errors** (record with line number, continue).",
        "Use the **csv module**, never split(','), and **Decimal** for money.",
        "Read nested JSON with **.get and defaults**; teach json.dumps unknown types with **default=**.",
        "Follow **cursors** until there is no next page; **retry transient errors** with backoff and a limit.",
        "Inject **sleep and the client** so retries and paging are testable without a network.",
        "Merge config **deeply**, with precedence defaults < file < environment.",
        "Validate at the boundary and report **all errors at once**.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "An import finds a row whose amount is \"abc\". What should it usually do?",
         "options": ["Stop and crash the whole import at that row", "Record its line and reason, then continue", "Load the row anyway, with an amount of 0", "Skip that row silently and carry on with the rest"], "answer": 1,
         "why": "One bad row should not stop thousands of good ones, and silently skipping or defaulting hides data problems. A reject report with line numbers is actionable."},
        {"stem": "`{\"db\": {\"host\": \"a\", \"port\": 1}} | {\"db\": {\"host\": \"b\"}}` gives?",
         "options": ["{\"db\": {\"host\": \"b\", \"port\": 1}}", "{\"db\": {\"host\": \"b\"}}", "A TypeError", "{\"db\": {\"host\": \"a\", \"port\": 1}}"], "answer": 1,
         "why": "| is a shallow merge: the right side's db replaces the left's entirely, losing port. A deep merge is needed for nested configuration."},
        {"stem": "Why does fetch_all take `sleep` as a parameter?",
         "options": ["To make every retry faster in production", "So tests can record waits without waiting", "Because time.sleep is not safe in threads", "So that it can run unchanged under asyncio"], "answer": 1,
         "why": "Injecting the dependency makes the retry path testable in milliseconds: the test passes a function that records the waits instead of sleeping."},
        {"stem": "What does json.dumps do with a datetime.date by default?",
         "options": ["Writes it as an ISO-format date string", "It raises TypeError: not serializable", "Writes it as a Unix timestamp number", "Writes null in place of the date value"], "answer": 1,
         "why": "JSON has no date type and json.dumps refuses to guess. Pass default= (as in this lesson) or convert to isoformat() yourself."},
    ]},
    "interview": {"title": "In an interview", "sub": "Practical rounds reward robustness over cleverness.", "questions": [
        {"level": "core", "q": "Process a 20 GB log file and report the 10 slowest endpoints. Memory is 2 GB.",
         "strong": "Stream line by line, aggregate per endpoint, never load the file.",
         "answer": [P("Iterate over the open file line by line (a generator), parse each with a compiled regex, and keep per-endpoint aggregates: count, total and max latency, or a bounded sample or histogram for percentiles. The aggregates are tiny compared with the file. Then sort the endpoints by the chosen metric and take ten, or use heapq.nlargest.")]},
        {"level": "core", "q": "How do you handle a flaky third-party API in a batch job?",
         "strong": "Timeouts, retries with exponential backoff and jitter on transient errors only, a limit, idempotency.",
         "answer": [P("Set timeouts on every call. Retry only transient failures (connection errors, 429, 5xx), with exponential backoff and jitter, honouring Retry-After, and give up after a limit with a clear error. Make the job resumable from the last cursor and make writes idempotent, so a retry after a partial success does not duplicate data.")]},
        {"level": "advanced", "q": "Design validation for an API that accepts orders from several partners.",
         "strong": "Schema at the boundary, all errors at once, versioning, rejecting unknown fields.",
         "answer": [P("Define one schema (a pydantic model or dataclass with a parse step) and validate at the edge, returning every field error in a structured response. Decide explicitly whether unknown fields are rejected or ignored, and version the schema so partners can migrate. Keep normalisation (case, whitespace, currency) in the same place, and log rejection rates per partner to spot upstream changes.")]},
    ]},
}

emit(lesson, "courses/practice/lessons/academy/04_engineering/a4.1.js", "Data Engineering Tasks")
