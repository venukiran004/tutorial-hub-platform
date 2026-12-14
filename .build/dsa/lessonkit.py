"""Build kit for DSA lessons whose code is run, not pasted.

A lesson build script describes the lesson as Python data, runs every code
block that shows output through `run`, generates step-through frames by
instrumenting the real algorithm, and calls `emit` to write the lesson file.
Nothing printed on the page was typed by hand: re-running the script
reproduces the lesson, and a changed algorithm changes its own trace.

    python .build/dsa/build_0_1.py        # writes courses/dsa/lessons/...

Code runs under PY (Python 3.14 by default; set DSA_PY to override).
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import tempfile
import textwrap
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PY = os.environ.get("DSA_PY") or str(Path.home() / ".local" / "bin" / "python3.14.exe")
if not Path(PY).exists():
    PY = sys.executable

_IDENT = re.compile(r"^[A-Za-z_$][A-Za-z0-9_$]*$")


CACHE = Path(tempfile.gettempdir()) / "dsa-lessonkit-cache"


def run(code: str, timeout: int = 600) -> str:
    """Run code in a fresh interpreter and return its stdout. Fails loudly.

    Outputs are cached by the code's hash, so re-running a build after a prose
    edit reuses them; any change to the code runs it again. Set DSA_FRESH=1
    to ignore the cache.
    """
    import hashlib
    code = textwrap.dedent(code).strip("\n") + "\n"
    key = hashlib.sha256((PY + "\0" + code).encode()).hexdigest()[:24]
    hit = CACHE / (key + ".out")
    if hit.exists() and not os.environ.get("DSA_FRESH"):
        return hit.read_text(encoding="utf8")
    out = _run(code, timeout)
    CACHE.mkdir(exist_ok=True)
    hit.write_text(out, encoding="utf8")
    return out


def _run(code: str, timeout: int) -> str:
    # LESSONKIT_TMP names a neutral folder, so paths a snippet prints (pytest's
    # rootdir, a traceback) do not carry the author's user name.
    with tempfile.TemporaryDirectory(dir=os.environ.get("LESSONKIT_TMP") or None) as d:
        f = Path(d) / "snippet.py"
        f.write_text(code, encoding="utf8")
        r = subprocess.run([PY, "-X", "utf8", "-I", str(f)], capture_output=True, text=True,
                           encoding="utf8", timeout=timeout, cwd=d)
    if r.returncode != 0:
        raise SystemExit(f"snippet failed ({r.returncode}):\n{code}\n--- stderr ---\n{r.stderr}")
    return r.stdout.rstrip()


def code(title: str, src: str, *, out: bool | str = True, caption: str | None = None,
         hl: list[int] | None = None, timeout: int = 600, setup: str = "") -> dict:
    """A code block. out=True runs it and shows real output; out=False shows none.

    setup is code run before src but not shown, for helpers defined in an
    earlier block of the same lesson; say so in the title or caption.
    """
    src = textwrap.dedent(src).strip("\n")
    b = {"t": "code", "lang": "python", "title": title, "code": src}
    if out is True:
        b["out"] = run((textwrap.dedent(setup).strip("\n") + "\n\n" if setup else "") + src, timeout)
    elif isinstance(out, str):
        b["out"] = out
    if caption:
        b["caption"] = caption
    if hl:
        b["hl"] = hl
    return b


def solution(title: str, src: str, notes: list, *, out: bool = True, timeout: int = 600, setup: str = "") -> dict:
    src = textwrap.dedent(src).strip("\n")
    s = {"lang": "python", "title": title, "code": src}
    if out:
        s["out"] = run((textwrap.dedent(setup).strip("\n") + "\n\n" if setup else "") + src, timeout)
    s["notes"] = notes
    return s


# -------------------------------------------------------------- emitting JS
def _tpl(s: str) -> str:
    return "`" + s.replace("\\", "\\\\").replace("`", "\\`").replace("${", "\\${") + "`"


def _js(v, ind: int = 0) -> str:
    pad, pad1 = "  " * ind, "  " * (ind + 1)
    if isinstance(v, str):
        return _tpl(v) if "\n" in v else json.dumps(v, ensure_ascii=False)
    if v is None or isinstance(v, (bool, int, float)):
        if isinstance(v, float) and v == float("inf"):
            return "Infinity"
        return json.dumps(v)
    if isinstance(v, (list, tuple)):
        if not v:
            return "[]"
        flat = [_js(x, ind + 1) for x in v]
        one = "[" + ", ".join(flat) + "]"
        if len(one) < 100 and "\n" not in one:
            return one
        return "[\n" + ",\n".join(pad1 + x for x in flat) + "\n" + pad + "]"
    if isinstance(v, dict):
        if not v:
            return "{}"
        items = []
        for k, x in v.items():
            key = k if _IDENT.match(k) else json.dumps(k, ensure_ascii=False)
            items.append(f"{key}: {_js(x, ind + 1)}")
        one = "{ " + ", ".join(items) + " }"
        if len(one) < 100 and "\n" not in one:
            return one
        return "{\n" + ",\n".join(pad1 + x for x in items) + "\n" + pad + "}"
    raise TypeError(type(v))


def _walk(blocks):
    for b in blocks or []:
        if not isinstance(b, dict):
            continue
        yield b
        for k in ("body", "blocks"):
            yield from _walk(b.get(k))
        if b.get("t") == "tabs":
            for it in b.get("items", []):
                yield from _walk(it.get("blocks"))
        if b.get("t") == "exercise" and b.get("solution"):
            yield from _walk(b["solution"].get("notes"))


def check(lesson: dict, drills: bool = False) -> None:
    """The authoring contract, checked before the file is written."""
    errs = []
    blocks = list(_walk(lesson["blocks"]))
    kinds = [b.get("t") for b in blocks]
    callouts = [b.get("kind") for b in blocks if b.get("t") == "callout"]
    if not drills:
        if not ({"viz", "ladder", "trace"} & set(kinds)):
            errs.append("needs a viz, ladder or trace")
        if "trap" not in callouts or len(callouts) < 2:
            errs.append("needs 2+ callouts including a trap")
        if "exercise" not in kinds:
            errs.append("needs an exercise")
        last = lesson["blocks"][-1]
        if not (last.get("t") == "callout" and last.get("kind") == "scenario"):
            errs.append("last block must be a scenario callout")
    if len(lesson.get("objectives", [])) != 5:
        errs.append("5 objectives")
    if not 6 <= len(lesson.get("takeaways", [])) <= 11:
        errs.append("6-11 takeaways")
    qs = lesson.get("quiz", {}).get("questions", [])
    if len(qs) != 4:
        errs.append("4 quiz questions")
    for q in qs:
        o, a = q["options"], q["answer"]
        lens = [len(x) for x in o]
        others = [l for i, l in enumerate(lens) if i != a]
        if lens[a] >= 1.3 * sum(others) / len(others):
            errs.append(f"quiz answerable by length: {q['stem'][:50]}")
        if lens[a] == max(lens) and lens.count(max(lens)) == 1:
            errs.append(f"quiz correct option is the single longest: {q['stem'][:50]}")
        if len(q.get("why", "")) < 60:
            errs.append(f"quiz why too short: {q['stem'][:50]}")
    if not 3 <= len(lesson.get("interview", {}).get("questions", [])) <= 4:
        errs.append("3-4 interview questions")
    for b in blocks:
        if b.get("t") == "exercise":
            for k in ("requirements", "hint", "solution", "difficulty"):
                if not b.get(k):
                    errs.append(f"exercise {b.get('title')} lacks {k}")
    if errs:
        raise SystemExit("lesson " + lesson["id"] + " fails the contract:\n  " + "\n  ".join(errs))


def emit(lesson: dict, rel: str, heading: str, drills: bool = False) -> Path:
    """Check the lesson against the contract, then write it as a JS file."""
    check(lesson, drills)
    leak = os.environ.get("LESSONKIT_FORBID")
    if leak and leak.lower() in json.dumps(lesson).lower():
        raise SystemExit(f"lesson {lesson['id']} contains the forbidden string {leak!r}")
    path = ROOT / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    bar = "=" * 76
    head = (f"/* {bar}\n   LESSON {lesson['id']} — {heading}\n"
            f"   Generated by .build/{Path(sys.argv[0]).resolve().parent.name}/{Path(sys.argv[0]).name}: edit that script and re-run it,\n"
            f"   so the outputs and step-through frames stay the ones the code produced.\n"
            f"   {'=' * 73} */\n")
    body = "EC.receiveLesson(" + _js(lesson, 0) + ");\n"
    path.write_text(head + body, encoding="utf8", newline="\n")
    print(f"wrote {rel} ({body.count(chr(10)) + 5} lines)")
    return path


# ------------------------------------------------------------ small helpers
def P(text: str) -> dict:
    return {"t": "p", "text": text}


def H2(n: str, id_: str, text: str, sub: str | None = None) -> dict:
    b = {"t": "h2", "n": n, "id": id_, "text": text}
    if sub:
        b["sub"] = sub
    return b


def H3(text: str) -> dict:
    return {"t": "h3", "text": text}


def UL(*items: str) -> dict:
    return {"t": "ul", "items": list(items)}


def OL(*items: str) -> dict:
    return {"t": "ol", "items": list(items)}


def TABLE(head: list[str], rows: list[list[str]], caption: str | None = None) -> dict:
    b = {"t": "table", "head": head, "rows": rows}
    if caption:
        b["caption"] = caption
    return b


def CALLOUT(kind: str, title: str, *body) -> dict:
    return {"t": "callout", "kind": kind, "title": title,
            "body": [P(x) if isinstance(x, str) else x for x in body]}


def VIZ(title: str, caption: str, svg: str) -> dict:
    return {"t": "viz", "title": title, "caption": caption, "svg": svg}


def TRACE(kind: str, title: str, caption: str, frames: list[dict], **extra) -> dict:
    b = {"t": "trace", "kind": kind, "title": title, "caption": caption}
    b.update(extra)
    b["frames"] = frames
    return b


def DISCLOSE(summary: str, *body, tag: str | None = None) -> dict:
    b = {"t": "disclose", "summary": summary, "body": [P(x) if isinstance(x, str) else x for x in body]}
    if tag:
        b["tag"] = tag
    return b


def binary_layout(left: dict, right: dict, root, width: int = 560, top: int = 30, level_h: int = 62) -> dict:
    """Positions for a binary tree: x from the in-order rank, y from the depth.

    left and right map a node to its child (absent or None for no child). In-order
    rank keeps every left subtree left of its parent, which is the picture a BST needs.
    """
    seq, depth = [], {}

    def walk(n, d):
        if n is None:
            return
        depth[n] = d
        walk(left.get(n), d + 1)
        seq.append(n)
        walk(right.get(n), d + 1)
    walk(root, 0)
    step = (width - 60) / max(1, len(seq) - 1)
    return {n: {"x": round(30 + i * step, 1), "y": top + depth[n] * level_h} for i, n in enumerate(seq)}


def tree_layout(children: dict, root, width: int = 560, top: int = 30, level_h: int = 62) -> dict:
    """Positions for a general rooted tree: leaves spread evenly, parents centred over children."""
    leaves, depth = [], {}

    def walk(n, d):
        depth[n] = d
        kids = children.get(n) or []
        if not kids:
            leaves.append(n)
        for k in kids:
            walk(k, d + 1)
    walk(root, 0)
    step = (width - 60) / max(1, len(leaves) - 1)
    x = {n: 30 + i * step for i, n in enumerate(leaves)}

    def centre(n):
        kids = children.get(n) or []
        for k in kids:
            centre(k)
        if kids:
            x[n] = (x[kids[0]] + x[kids[-1]]) / 2
    centre(root)
    return {n: {"x": round(x[n], 1), "y": top + depth[n] * level_h} for n in depth}
