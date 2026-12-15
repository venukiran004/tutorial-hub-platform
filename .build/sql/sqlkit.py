"""Build kit for the generated SQL lessons.

Every result a generated SQL lesson shows was produced by running its query on
PostgreSQL, never typed. A block's source carries markers where output goes:

    SELECT name FROM customers WHERE country = 'DE';
    -- =>                      replaced by the result, psql-style, in comments
    SELECT 1/0;
    -- !>                      replaced by the error the statement must raise

A statement that errors without a `-- !>` after it fails the build, and so
does a `-- !>` after a statement that succeeds. Each block runs on a fresh
copy of the shop dataset (lesson 1.1), exactly as a learner's Run button runs
it in the browser, so a block may only use the shop tables and what it builds
itself.

Requires a Python with pgserver and psycopg (PostgreSQL 16, no install):
set SQL_PY to it, or run the build script with that Python directly.

    C:/pyrun/pg311/Scripts/python.exe .build/sql/build_0_1.py
"""
from __future__ import annotations

import atexit
import itertools
import os
import re
import sys
import textwrap
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "dsa"))
sys.path.insert(0, str(HERE.parent / "data"))

from lessonkit import ROOT, emit  # noqa: E402,F401
from mk import (CALLOUT, DIAGRAM, DISCLOSE, DL, EX, GRID, H2, H3, IQ, N, OL, P, Q, TABLE,  # noqa: E402,F401
                TRACE, UL, VIZ, lesson)

import psycopg  # noqa: E402
from psycopg.adapt import Loader  # noqa: E402

SHOP = (ROOT / "courses/sql/shop.js").read_text(encoding="utf8")


def _shop_sql() -> str:
    m = re.search(r'EC\.sqlDataset = (".*?");\n', SHOP, re.S)
    import json
    return json.loads(m.group(1))


# ------------------------------------------------------------------ server
_server = None
_admin = None
_counter = itertools.count()


def _connect_admin():
    global _server, _admin
    if _admin is None:
        import pgserver
        data = os.environ.get("SQL_PGDATA") or "C:/pyrun/pgdata"
        _server = pgserver.get_server(data, cleanup_mode="stop")
        _admin = psycopg.connect(_server.get_uri(), autocommit=True)
        _admin.execute("DROP DATABASE IF EXISTS shop_tpl")
        _admin.execute("CREATE DATABASE shop_tpl")
        with psycopg.connect(_server.get_uri("shop_tpl"), autocommit=True) as c:
            c.execute(_shop_sql())
        atexit.register(_admin.close)
    return _admin


class _Text(Loader):
    """Every value comes back as PostgreSQL's own text, as psql prints it."""
    def load(self, data):
        return bytes(data).decode("utf8")


def fresh_db():
    """A new database holding the shop, and a connection to it."""
    admin = _connect_admin()
    name = f"blk_{os.getpid()}_{next(_counter)}"
    admin.execute(f"DROP DATABASE IF EXISTS {name}")
    admin.execute(f"CREATE DATABASE {name} TEMPLATE shop_tpl")
    conn = psycopg.connect(_server.get_uri(name), autocommit=True)
    oids = [r[0] for r in conn.execute("SELECT oid FROM pg_type").fetchall()]
    for oid in oids:
        conn.adapters.register_loader(oid, _Text)
    return name, conn


def drop_db(name, conn):
    conn.close()
    admin = _connect_admin()
    admin.execute(f"DROP DATABASE IF EXISTS {name} WITH (FORCE)")
    # Roles are cluster-wide; a block's roles must not leak into the next block.
    for (r,) in admin.execute("SELECT rolname FROM pg_roles WHERE rolname NOT LIKE 'pg\\_%' "
                              "AND rolname <> current_user").fetchall():
        admin.execute(f'DROP ROLE IF EXISTS "{r}"')


# ------------------------------------------------------------- splitting
def split(sql: str) -> list[tuple[int, int]]:
    """(start, end) of each statement, respecting quotes, comments and $$ bodies.

    The same rules as assets/js/sqlrun.js, so a block splits identically
    in the build and in the browser."""
    out, i, start, n = [], 0, 0, len(sql)
    while i < n:
        c = sql[i]
        if c == "-" and sql.startswith("--", i):
            j = sql.find("\n", i)
            i = n if j < 0 else j
            continue
        if c == "/" and sql.startswith("/*", i):
            j = sql.find("*/", i + 2)
            i = n if j < 0 else j + 2
            continue
        if c in "'\"":
            j = i + 1
            while j < n:
                if sql[j] == c:
                    if j + 1 < n and sql[j + 1] == c:
                        j += 2
                        continue
                    break
                j += 1
            i = j + 1
            continue
        if c == "$":
            m = re.match(r"\$[A-Za-z_]*\$", sql[i:])
            if m:
                tag = m.group(0)
                j = sql.find(tag, i + len(tag))
                i = n if j < 0 else j + len(tag)
                continue
        if c == ";":
            out.append((start, i + 1))
            start = i + 1
        i += 1
    if sql[start:].strip() and re.sub(r"--[^\n]*|/\*.*?\*/", "", sql[start:], flags=re.S).strip():
        out.append((start, n))
    return out


# ------------------------------------------------------------- formatting
_NUM = re.compile(r"^-?\d+(\.\d+)?(e[+-]?\d+)?$", re.I)


def fmt_table(fields, rows, limit=None) -> list[str]:
    """psql's aligned format: numbers right-aligned, NULL shown as NULL."""
    shown = rows if limit is None else rows[:limit]
    def s(v):
        if v is None:
            return "NULL"
        if v == "t":
            return "true"
        if v == "f":
            return "false"
        return str(v)
    cells = [[s(v) for v in r] for r in shown]
    num = [all(_NUM.match(r[k]) or r[k] == "NULL" for r in cells) and any(_NUM.match(r[k]) for r in cells)
           for k in range(len(fields))] if cells else [False] * len(fields)
    w = [max([len(f)] + [len(r[k]) for r in cells]) for k, f in enumerate(fields)]
    lines = [" " + " | ".join(f.center(w[k]).rstrip() if k == len(fields) - 1 else f.center(w[k])
                              for k, f in enumerate(fields)).rstrip()]
    lines.append("-" + "-+-".join("-" * x for x in w) + "-")
    for r in cells:
        parts = [(r[k].rjust(w[k]) if num[k] else r[k].ljust(w[k])) for k in range(len(fields))]
        lines.append((" " + " | ".join(parts)).rstrip())
    n = len(rows)
    tail = f"({n} row{'s' if n != 1 else ''})"
    if limit is not None and n > limit:
        tail = f"… {n - limit} more · " + tail
    lines.append(tail)
    return lines


# ---------------------------------------------------------------- running
MARK = re.compile(r"^(?P<ind>[ \t]*)-- (?P<kind>=>|!>)(?P<arg>[^\n]*)$", re.M)


def execute(src: str, *, chain: str = "") -> tuple[str, list[dict]]:
    """Run a block on a fresh shop; return the source with markers filled in, and the raw results.

    `chain` is SQL run first and not shown (an earlier block of the same
    lesson); use it only when the text says the block continues that one.
    """
    src = textwrap.dedent(src).strip("\n")
    import hashlib, json, tempfile
    key = hashlib.sha256((SHOP + "\0" + chain + "\0" + src).encode()).hexdigest()[:24]
    cache = Path(tempfile.gettempdir()) / "sql-lessonkit-cache" / (key + ".json")
    if cache.exists() and not os.environ.get("SQL_FRESH"):
        d = json.loads(cache.read_text(encoding="utf8"))
        execute.grow = [tuple(g) for g in d["grow"]]
        return d["code"], d["results"]
    code, results = _execute(src, chain)
    cache.parent.mkdir(exist_ok=True)
    cache.write_text(json.dumps({"code": code, "results": results, "grow": execute.grow}), encoding="utf8")
    return code, results


def _execute(src: str, chain: str):
    name, conn = fresh_db()
    try:
        if chain:
            for a, b in split(chain):
                conn.execute(chain[a:b])
        spans = split(src)
        results = []
        for a, b in spans:
            stmt = src[a:b]
            try:
                cur = conn.execute(stmt)
                if cur.description:
                    fields = [d.name for d in cur.description]
                    rows = [list(r) for r in cur.fetchall()]
                    results.append({"end": b, "fields": fields, "rows": rows, "status": cur.statusmessage})
                else:
                    results.append({"end": b, "fields": None, "rows": None, "status": cur.statusmessage})
            except psycopg.Error as e:
                msg = (e.diag.message_primary or str(e)).strip()
                results.append({"end": b, "error": msg, "stmt": stmt})
        # fill markers: each marker takes the result of the last statement ending before it
        out, pos, used, grow = [], 0, set(), []
        for m in MARK.finditer(src):
            prev = [k for k, r in enumerate(results) if r["end"] <= m.start()]
            if not prev:
                raise SystemExit(f"marker before any statement in:\n{src}")
            k = prev[-1]
            r = results[k]
            used.add(k)
            ind, kind, arg = m.group("ind"), m.group("kind"), m.group("arg").strip()
            if kind == "!>":
                if "error" not in r:
                    raise SystemExit(f"expected an error, statement succeeded:\n{src[:r['end']][-300:]}")
                lines = [f"ERROR:  {r['error']}"]
            else:
                if "error" in r:
                    raise SystemExit(f"statement failed: {r['error']}\n{r['stmt']}")
                if r["fields"] is None:
                    lines = [r["status"]]
                else:
                    limit = int(arg) if arg.isdigit() else None
                    lines = fmt_table(r["fields"], r["rows"], limit)
            out.append(src[pos:m.start()])
            out.append("\n".join(f"{ind}-- {x}".rstrip() for x in lines))
            grow.append((src.count("\n", 0, m.start()) + 1, len(lines) - 1))
            pos = m.end()
        out.append(src[pos:])
        for k, r in enumerate(results):
            if "error" in r and k not in used:
                raise SystemExit(f"unexpected error: {r['error']}\n{r['stmt']}")
        execute.grow = grow
        return "".join(out), results
    finally:
        drop_db(name, conn)


def SQL(title: str, src: str, *, caption: str | None = None, hl: list[int] | None = None,
        chain: str = "", run: bool = True) -> dict:
    """A SQL code block whose results were produced by running it.

    run=False hides the Run button (other engines' syntax, or a block that
    depends on a server feature the in-browser engine lacks); the block is
    still executed here unless it is not PostgreSQL at all (pass chain=None).
    """
    grow = []
    if hl:   # an hl entry may be text: the first source line containing it
        lines = textwrap.dedent(src).strip("\n").split("\n")
        def find(x):
            if isinstance(x, int):
                return x
            for k, line in enumerate(lines, 1):
                if x in line and "-- =>" not in line:
                    return k
            raise SystemExit(f"hl text not found: {x!r} in {title!r}")
        hl = [find(x) for x in hl]
    if chain is None:
        code = textwrap.dedent(src).strip("\n")
    else:
        code, _ = execute(src, chain=chain)
        grow = execute.grow
    if hl:   # hl names source lines; markers above a line push it down
        hl = [h + sum(g for line, g in grow if line < h) for h in hl]
    b = {"t": "code", "lang": "sql", "title": title, "code": code}
    if hl:
        b["hl"] = hl
    if caption:
        b["caption"] = caption
    if not run:
        b["run"] = False
    return b


def query(src: str, chain: str = "") -> list[dict]:
    """Run SQL and return the raw results (for prose numbers and step-throughs)."""
    _, res = execute(src, chain=chain)
    return res


def rows(src: str, chain: str = "") -> tuple[list[str], list[tuple]]:
    """Fields and rows of the last statement that returned rows."""
    res = [r for r in query(src, chain) if r.get("fields")]
    return res[-1]["fields"], res[-1]["rows"]


def solution_sql(title: str, src: str, notes: list, *, chain: str = "") -> dict:
    """An exercise solution, run in full: its queries are what the Check button compares against."""
    code, res = execute(src, chain=chain)
    if not any(r.get("fields") for r in res):
        raise SystemExit(f"solution {title!r} returns no rows to check against")
    return {"lang": "sql", "title": title, "code": code, "notes": notes}


def grid_frame(fields, rows_, note, **kw) -> dict:
    """A step-through table frame straight from a query result."""
    show = lambda v: "NULL" if v is None else {"t": "true", "f": "false"}.get(v, v)
    f = {"cells": [[show(v) for v in r] for r in rows_],
         "colLabels": list(fields), "note": note}
    f.update(kw)
    return f
