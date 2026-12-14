"""Lesson 5.9 — Ingesting from a REST API."""
from mk import (CALLOUT, DIAGRAM, DL, EX, GRID, H2, IQ, P, Q, TABLE, code, emit, lesson, solution)

SERVER = r'''
import json, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

# 23 orders, each with a nested customer and a list of line items.
ORDERS = [{"id": f"o{i:03d}", "placed": f"2026-03-{1 + i % 28:02d}T10:00:00Z",
           "customer": {"id": f"c{i % 7}", "tier": ["gold", "silver", "bronze"][i % 3]},
           "items": [{"sku": f"s{(i + k) % 5}", "qty": 1 + k} for k in range(1 + i % 3)],
           "total": round(10 + i * 1.5, 2)} for i in range(23)]
STATE = {"calls": 0, "failed_once": False}

class API(BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def _send(self, status, body, headers=None):
        raw = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        STATE["calls"] += 1
        if self.headers.get("Authorization") != "Bearer test-token":
            return self._send(401, {"error": "missing or bad token"})
        u = urlparse(self.path)
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        if STATE["calls"] % 4 == 0:                          # every 4th call: rate limited
            return self._send(429, {"error": "slow down"}, {"Retry-After": "0.2"})
        if q.get("cursor") == "o010" and not STATE["failed_once"]:
            STATE["failed_once"] = True                      # one transient failure
            return self._send(503, {"error": "try again"})
        if u.path == "/orders":
            size = int(q.get("limit", 10))
            start = 0
            if "cursor" in q:
                start = next(i for i, o in enumerate(ORDERS) if o["id"] == q["cursor"])
            page = ORDERS[start:start + size]
            nxt = ORDERS[start + size]["id"] if start + size < len(ORDERS) else None
            return self._send(200, {"data": page, "next_cursor": nxt, "total": len(ORDERS)})
        return self._send(404, {"error": "no such endpoint"})

def start():
    srv = ThreadingHTTPServer(("127.0.0.1", 0), API)       # port 0: any free port
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{srv.server_address[1]}"
'''

FIRST = SERVER + r'''

srv, BASE = start()
import requests

r = requests.get(f"{BASE}/orders", timeout=5)
print(r.status_code, r.json())

r = requests.get(f"{BASE}/orders", params={"limit": 2},
                 headers={"Authorization": "Bearer test-token"}, timeout=5)
print(r.status_code, r.headers["Content-Type"])
body = r.json()
print(list(body), "next_cursor:", body["next_cursor"], "total:", body["total"])
print(json.dumps(body["data"][1], indent=1)[:260])
srv.shutdown()
'''

CLIENT = r'''
import os, time
import requests

srv, BASE = start()

session = requests.Session()
# The token comes from the environment, never from the code.
session.headers["Authorization"] = f"Bearer {os.environ.get('API_TOKEN', 'test-token')}"

def get_json(url, params=None, tries=5, timeout=5):
    """GET with a timeout, Retry-After on 429, exponential backoff on 5xx,
    and an immediate failure on any other 4xx."""
    for attempt in range(1, tries + 1):
        r = session.get(url, params=params, timeout=timeout)
        if r.status_code == 429:
            wait = float(r.headers.get("Retry-After", 1))
            print(f"  429 rate limited -> wait {wait}s")
            time.sleep(wait)
            continue
        if r.status_code >= 500:
            wait = 0.1 * 2 ** (attempt - 1)
            print(f"  {r.status_code} server error -> back off {wait}s")
            time.sleep(wait)
            continue
        r.raise_for_status()                  # 401, 403, 404: retrying will not help
        return r.json()
    raise RuntimeError(f"gave up after {tries} tries: {url} {params}")

rows, cursor = [], None
while True:
    params = {"limit": 10} | ({"cursor": cursor} if cursor else {})
    body = get_json(f"{BASE}/orders", params)
    rows += body["data"]
    cursor = body["next_cursor"]
    print(f"page: {len(body['data'])} rows, next_cursor={cursor}")
    if cursor is None:
        break

print("rows:", len(rows), " server says total:", body["total"], " HTTP calls:", STATE["calls"])
assert len(rows) == body["total"] and len({o["id"] for o in rows}) == len(rows)
srv.shutdown()
'''

NORMALISE = r'''
import pandas as pd
rows = ORDERS                                   # what the paginated loop collected

# ONE ROW PER ORDER: nested dicts become prefixed columns; the list does not.
orders = pd.json_normalize(rows, sep="_").drop(columns="items")
orders["placed"] = pd.to_datetime(orders["placed"], utc=True)
print(orders.head(3))
print(orders.dtypes.astype(str).to_dict())

# ONE ROW PER LINE ITEM: record_path walks into the list, meta carries the key.
items = pd.json_normalize(rows, record_path="items", meta=["id"], meta_prefix="order_")
print(items.head(4))
print("orders:", len(orders), " items:", len(items),
      " every item has its order:", items["order_id"].isin(orders["id"]).all())
'''

DRIFT = r'''
from collections import Counter

# A newest-first feed. A new order arrives between each page request.
feed = [f"o{i:03d}" for i in range(9, -1, -1)]

def by_offset(offset, limit=4):
    return feed[offset:offset + limit]

seen = by_offset(0)
feed.insert(0, "o010"); seen += by_offset(4)
feed.insert(0, "o011"); seen += by_offset(8)
print("offset pages:", seen)
print("  duplicates:", [k for k, v in Counter(seen).items() if v > 1])

# Same feed, same arrivals, but each page asks for "older than the last id I saw".
feed = [f"o{i:03d}" for i in range(9, -1, -1)]

def by_cursor(before=None, limit=4):
    start = 0 if before is None else feed.index(before) + 1
    return feed[start:start + limit]

page = by_cursor(); seen = list(page)
feed.insert(0, "o010"); page = by_cursor(page[-1]); seen += page
feed.insert(0, "o011"); page = by_cursor(page[-1]); seen += page
print("cursor pages:", seen)
print("  duplicates:", [k for k, v in Counter(seen).items() if v > 1], " rows:", len(seen))
'''

EXSOL = SERVER + r'''

import os, time
import pandas as pd
import requests


def get_json(session, url, params, tries=6, timeout=5):
    for attempt in range(1, tries + 1):
        r = session.get(url, params=params, timeout=timeout)
        if r.status_code == 429:
            time.sleep(float(r.headers.get("Retry-After", 1)))
            continue
        if r.status_code >= 500:
            time.sleep(0.05 * 2 ** (attempt - 1))
            continue
        r.raise_for_status()
        return r.json()
    raise RuntimeError(f"gave up after {tries} tries: {params}")


def extract(base: str, token: str, limit: int = 10) -> list[dict]:
    s = requests.Session()
    s.headers["Authorization"] = f"Bearer {token}"
    rows, cursor = [], None
    while True:
        body = get_json(s, f"{base}/orders", {"limit": limit} | ({"cursor": cursor} if cursor else {}))
        rows += body["data"]
        cursor = body["next_cursor"]
        if cursor is None:
            break
    if len(rows) != body["total"]:
        raise ValueError(f"fetched {len(rows)} rows, server reports {body['total']}")
    return rows


def transform(rows: list[dict]) -> tuple[pd.DataFrame, pd.DataFrame]:
    orders = pd.json_normalize(rows, sep="_").drop(columns="items")
    orders["placed"] = pd.to_datetime(orders["placed"], utc=True)
    items = pd.json_normalize(rows, record_path="items", meta=["id"], meta_prefix="order_")
    return orders, items


def load(orders, items, out_dir: str) -> None:
    """Idempotent: a re-run replaces the outputs, it never appends."""
    os.makedirs(out_dir, exist_ok=True)
    orders.to_parquet(f"{out_dir}/orders.parquet", index=False)
    items.to_parquet(f"{out_dir}/items.parquet", index=False)


srv, BASE = start()
orders, items = transform(extract(BASE, os.environ.get("API_TOKEN", "test-token")))
load(orders, items, "out")
print(len(orders), "orders,", len(items), "items,", STATE["calls"], "HTTP calls")

# a second run: same result, nothing appended
orders2, items2 = transform(extract(BASE, "test-token"))
load(orders2, items2, "out")
back = pd.read_parquet("out/orders.parquet")

# tests
assert back["id"].is_unique and len(back) == 23
assert back.equals(orders)
assert str(back["placed"].dt.tz) == "UTC"
assert pd.read_parquet("out/items.parquet")["order_id"].isin(back["id"]).all()
assert items["qty"].sum() == sum(i["qty"] for o in ORDERS for i in o["items"])
try:
    extract(BASE, "wrong-token")
except requests.HTTPError as e:
    print("bad token fails fast:", e.response.status_code)
srv.shutdown()
print("all checks passed")
'''

blocks = [
    H2("01", "http", "What an API call actually returns"),
    P("**An HTTP API answers a request with three things: a status code, headers, and a body.** The status says whether it worked, the headers carry instructions such as how long to wait, and the body is usually JSON. Ingestion code that reads only the body misses the other two, and they are where the failures are."),
    DL(("`GET` with query parameters", "Ask for data: `/orders?limit=10&cursor=o010`. Parameters filter, page and sort."),
       ("`POST` with a JSON body", "Send data, or ask a question too large for a URL. Not safe to retry blindly: the first attempt may have succeeded."),
       ("Status 2xx", "Success. 200 with a body; 204 with none."),
       ("Status 4xx", "Your request is wrong: 401 not authenticated, 403 not allowed, 404 no such thing, 429 too many requests. Retrying the same request will not help — except 429, after waiting."),
       ("Status 5xx", "The server failed. Often transient; retry with a growing wait."),
       ("Headers", "`Authorization` carries your token; `Retry-After` says how long to wait; `Content-Type` says what the body is.")),
    P("Every example below runs against a small local server written with Python's standard library, so the failures are real HTTP responses. Here it is; the later blocks start it in the background."),
    code("a local API: auth, cursor pages, a rate limit and one transient failure", FIRST,
         caption="**Without the token the server answers 401 and an error body**, which `r.json()` happily parses — a client that ignores the status would treat `{'error': ...}` as data. With the token, the body has the page in `data`, the cursor for the next page and the server's own `total`, which becomes the completeness check."),

    H2("02", "client", "A client that survives the network"),
    P("**Every request needs a timeout, a decision for each class of failure, and a limit on retries.** `requests` has no default timeout, so a server that never answers hangs the pipeline forever. A rate limit is an instruction, not an error: the server says how long to wait. A 5xx is worth a few retries with a growing wait. A 401 or 404 is a bug in the request, and retrying only hides it."),
    DIAGRAM("flow", "One request, every outcome", "The decision is made on the status code before the body is touched. Only 2xx reaches the parser.",
            nodes=[{"id": "a", "label": "GET with timeout", "tone": "accent"},
                   {"id": "b", "label": "2xx", "sub": "parse JSON", "tone": "good"},
                   {"id": "c", "label": "429", "sub": "sleep Retry-After, retry", "tone": "warn"},
                   {"id": "d", "label": "5xx / timeout", "sub": "back off 0.1, 0.2, 0.4 s…", "tone": "warn"},
                   {"id": "e", "label": "other 4xx", "sub": "raise now", "tone": "crit"},
                   {"id": "f", "label": "too many tries", "sub": "raise, with the URL", "tone": "crit"}],
            edges=[["a", "b"], ["a", "c"], ["a", "d"], ["a", "e"], ["c", "a"], ["d", "a"], ["d", "f"]], cols=3),
    code("cursor pagination with retries, then the completeness check", CLIENT, setup=SERVER,
         caption="**The second page failed once with a 503 and succeeded after a 0.1 s back-off; the third was rate-limited once and waited the 0.2 s the server asked for.** Three pages and 23 rows took five HTTP calls. The last line checks the row count against the server's `total` and that every id is unique; without it, a page silently lost to a bug would look like a quiet day. (The server from section 01 runs in the background.)"),
    TABLE(["Failure", "What the client does", "Why"],
          [["No answer", "`timeout=` on every call, then retry", "`requests` waits forever by default"],
           ["429 Too Many Requests", "Sleep for `Retry-After`, retry", "The server told you when to come back"],
           ["500, 502, 503, 504", "Exponential backoff, a fixed number of tries", "Usually transient; backing off avoids making it worse"],
           ["401 / 403", "Raise immediately", "The token is wrong or expired; no retry fixes that"],
           ["404 / 400", "Raise immediately, with the URL and parameters", "The request is wrong"],
           ["200 with fewer rows than `total`", "Raise", "Something was lost between the pages and you"]],
          caption="Retry only what the server says is worth retrying. A `POST` that creates something needs an idempotency key before it can be retried at all."),
    CALLOUT("trap", "Secrets in code end up in git",
            "A token pasted into a script is in every copy of that script and in the repository's history forever. Read it from an environment variable or a secrets manager, as the client above does with `os.environ`, and make sure logs never print the `Authorization` header."),

    H2("03", "pages", "Pagination: offsets drift, cursors do not"),
    P("**There are two common ways to ask for the next page.** An offset — `?offset=20&limit=10` — means \"skip the first 20\". A cursor — `?cursor=o010` — means \"continue after this record\". If the data changes while you page through it, an offset counts from a different place each time."),
    code("the same arrivals, paged by offset and by cursor", DRIFT,
         caption="**Paging by offset returned `o006` and `o003` twice**, because each new arrival pushed every existing row one place down. A deletion would do the opposite and skip a row. The cursor asks for \"older than `o007`\", which does not move when new rows arrive, so it returns each row exactly once. The two new orders are missing from both; the next incremental run picks them up."),
    GRID("Why the offset repeats a row", "The feed after each arrival, with the rows each offset page returns. Rows are newest first.",
         [{"cells": [["o009", "o008", "o007", "o006", "o005", "o004", "o003", "o002", "o001", "o000"]], "colLabels": ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"], "rowLabels": ["feed"],
           "note": "**Page 1, offset 0: positions 0–3** — o009, o008, o007, o006."},
          {"cells": [["o010", "o009", "o008", "o007", "o006", "o005", "o004", "o003", "o002", "o001", "o000"]], "colLabels": ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"], "rowLabels": ["feed"],
           "note": "**o010 arrives, so everything moves one place.** Page 2, offset 4, is now o006, o005, o004, o003 — o006 again."},
          {"cells": [["o011", "o010", "o009", "o008", "o007", "o006", "o005", "o004", "o003", "o002", "o001", "o000"]], "colLabels": ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11"], "rowLabels": ["feed"],
           "note": "**o011 arrives. Page 3, offset 8, is o003, o002, o001, o000** — o003 again. A cursor would have asked for rows after o003, wherever they now sit."}],
         hint="Step through the two arrivals."),

    H2("04", "frames", "From nested JSON to tables"),
    P("**An API response is a tree, and a tree usually holds more than one table.** Here each order has one customer, which flattens into columns, and a list of items, which is a second table at a finer grain. `pd.json_normalize` does both, as long as you tell it which is which."),
    code("orders and line items as two tables, joined by key", NORMALISE, setup=SERVER,
         caption="**`json_normalize` turned the nested `customer` dict into `customer_id` and `customer_tier`, and left the `items` list alone**, so it is dropped from the orders table. `record_path=\"items\"` makes one row per item and `meta=[\"id\"]` copies the order id onto each, which is what joins the two tables back. 23 orders hold 45 items. Lesson 5.3 covers deeper nesting."),

    H2("05", "practice", "Practice"),
    EX("An API extract that is complete, typed and safe to re-run", "core", 40,
       ["Write `extract`, `transform` and `load` for the orders API above. The job runs every hour, so it must survive rate limits and transient failures, prove it fetched everything, and produce the same files if it runs twice."],
       ["The token comes from the environment; a wrong token fails immediately with the status code.",
        "429 waits for `Retry-After`; 5xx backs off exponentially; the number of attempts is limited.",
        "Pages are followed by cursor until `next_cursor` is null.",
        "The row count is checked against the server's `total`.",
        "Orders and items are written as two Parquet files, with UTC timestamps and the order id on every item.",
        "A second run replaces the outputs rather than appending to them."],
       "Keep the three stages as separate functions. `extract` returns raw dicts, `transform` returns frames, `load` writes files — so each can be tested without the others.",
       solution("orders_job.py", EXSOL, [
           P("**The completeness check is in `extract`, where the knowledge is.** Only the code that paged through the API knows what `total` the server reported; checking later would need that number passed along."),
           P("**`load` overwrites.** Writing `orders.parquet` again with the same rows produces the same file, so a retry of the whole job after a crash cannot create duplicates. Lesson 9.2 extends this to incremental loads."),
           P("**The wrong-token test proves the client fails fast**: 401 is raised by `raise_for_status` on the first call, with no retries and no sleeping."),
       ])),
    CALLOUT("scenario", "Incident: the nightly sync that slowly stopped syncing",
            "**Symptom.** A CRM sync's row counts drifted down over several weeks, and some customers' updates never arrived.",
            "**Mechanism.** The client paged with `offset`, newest first, while the CRM kept receiving updates. Each night the rows that moved during the run were either fetched twice and deduplicated away, or skipped. The client also swallowed 429 responses as empty pages, so busy nights ended early without an error.",
            "**Fix.** Cursor pagination on an `updated_at, id` pair, a 429 handler that honours `Retry-After`, and a completeness check against the API's own count, which now fails the job instead of producing a short file."),
]

L = lesson(
    "5.9",
    lede="**An API is a file you download one page at a time, over a network that fails, from a server that limits how fast you may ask.** Getting the data is the easy part. Ingesting it properly means a timeout on every call, a decision for every status code, pagination that does not drift, a check that nothing was lost, and nested JSON turned into tables.",
    objectives=[
        "Read status codes and headers, not just the body, and handle each class of failure",
        "Send authentication from the environment, never from code",
        "Retry 429 with `Retry-After` and 5xx with exponential backoff, a limited number of times",
        "Explain why offset pagination drifts and cursor pagination does not",
        "Turn a nested JSON response into one table per grain with `json_normalize`",
    ],
    prerequisites=["5.3", "0.2"],
    blocks=blocks,
    takeaways=[
        "**Check the status before the body**: an error body parses as JSON just as happily as data.",
        "**Every request needs a timeout**; `requests` has none by default.",
        "**429 means wait as long as `Retry-After` says; 5xx means back off and retry; other 4xx means raise.**",
        "**Retries are limited and logged**, and a `POST` is not retried without an idempotency key.",
        "**Offset pagination repeats or skips rows when the data changes**; cursor pagination does not.",
        "**Check the fetched count against the server's own total**, so a lost page fails the run.",
        "**A nested response holds several tables**: one per grain, joined by a key carried with `meta=`.",
        "**Tokens come from the environment**, and logs never print them.",
    ],
    quiz=[
        Q("An API returns status 401 with the body `{\"error\": \"bad token\"}`. What should the client do?",
          ["Retry with exponential backoff", "Raise at once; retrying will not help", "Parse the body as an empty data page", "Wait for the Retry-After header first"], 1,
          "401 means the request is not authenticated. The same request will fail the same way, so retrying only delays the alert. `raise_for_status()` turns it into an exception with the status code."),
        Q("A client pages newest-first with `offset` while new records keep arriving. What goes wrong?",
          ["Nothing at all, since offsets are stable", "Rows repeat, as each arrival shifts them", "The server rejects all the later pages", "The final page always comes back empty"], 1,
          "Each new record pushes the existing ones down one position, so the next offset page starts one row earlier than intended and repeats a row. Deletions do the opposite and skip one. A cursor names the last record seen and does not move."),
        Q("Why compare the number of fetched rows with the API's `total`?",
          ["To decide how many pages to request", "So a silently lost page fails the run", "To know which rows are duplicates", "Because the API requires it on each call"], 1,
          "A bug or a swallowed error can end the loop early, and the result looks like a quiet day. The server's own count turns that into an error."),
        Q("A response has orders, each with a `customer` dict and an `items` list. How many tables does it hold?",
          ["One wide table of orders", "Two: orders, and line items", "Three: orders, customers, items", "As many as there are orders"], 1,
          "The customer is one per order, so it flattens into order columns. The items are many per order, a finer grain, so they are a second table that carries the order id. (Customers could become a third table if they had attributes that change independently.)"),
    ],
    interview=[
        IQ("core", "How do you make an API ingestion job robust?",
           "A timeout on every call. Status handling by class: honour `Retry-After` on 429, exponential backoff on 5xx with a retry limit, raise immediately on other 4xx. Cursor pagination. A completeness check against the API's own count. Tokens from the environment. And an idempotent load, so a re-run after a crash produces the same output.",
           "Mentioning that `requests` has no default timeout, and that POSTs need idempotency keys before retrying, shows real experience."),
        IQ("core", "What is the difference between offset and cursor pagination, and why does it matter for ingestion?",
           "Offset pagination asks for 'skip N, take M'; if rows are inserted or deleted while you page, every later page shifts, so rows are repeated or skipped. Cursor pagination asks for 'rows after this one', usually on a stable sort key such as `(updated_at, id)`, so concurrent changes do not move the boundary. For ingestion I want cursors, and I store the last cursor as the watermark for the next incremental run.",
           "Saying the sort key must be unique — hence the id as a tiebreaker — is the detail that separates the answer."),
        IQ("advanced", "An API returns nested JSON with lists inside lists. How do you design the tables?",
           "One table per grain: every list is a new grain. Each child table carries the key of its parent, so it can be joined back, and I check that every child key exists in the parent table. `json_normalize` with `record_path` and `meta` handles one level of list at a time; deeper levels are separate calls. I avoid exploding everything into one wide table, because that multiplies the parent rows and breaks every sum over them.",
           "Explaining that a wide exploded table double-counts parent-level amounts is what interviewers are listening for."),
    ],
)

emit(L, "courses/data/lessons/05_ingest/5.9.js", "Ingesting from a REST API")
