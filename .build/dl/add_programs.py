"""Give every printed result in the Deep Learning lessons the program that prints it.

Many older lessons showed an output with no code beside it. For each one,
programs/<lesson>.py holds the missing program as cells:

    # %% 1 | Title shown above the code
    ...code...

Cell n belongs to the n-th bare output of the lesson. The cells of a file run
in order in one process, so a later cell may use names from an earlier one.
A cell titled "hidden" runs but is not shown.
A cell "use" lists titles of code blocks already in the lesson, one per line:
they run (unseen) first, so a program can call what the lesson defined.
A cell titled "table" holds JSON [head, row, ...] for an output that was only a list.
A cell "after:TITLE" replaces the output printed under the code block TITLE,
for blocks that are only a fragment of the program that printed it.
The tool replaces the output with the code and what it printed, between
markers, and is idempotent.

    DL_PY=<python with torch> python -X utf8 .build/dl/add_programs.py 2.1 2.2
    DL_DATA: a folder to run in, so downloaded datasets and weights are kept.
    (no arguments: every file in programs/;  -n: show differences, change nothing)
"""
from __future__ import annotations

import difflib
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
COURSE = os.environ.get("COURSE", "dl")          # the same tool serves the other courses
LESSONS = ROOT / "courses" / COURSE / "lessons"
PROG = ROOT / ".build" / COURSE / "programs"
PY = os.environ.get("DL_PY", sys.executable)
CACHE = Path(tempfile.gettempdir()) / "dl-programs"
SEP = "\x1e<<cell>>"


def cells(path: Path):
    out = []
    lesson = None
    for part in re.split(r"(?m)^# %% ", path.read_text(encoding="utf8"))[1:]:
        head, _, body = part.partition("\n")
        n, _, title = head.partition("|")
        if n.strip() == "use":
            lesson = lesson or lesson_code(path.stem)
            body = "\n\n".join(lesson[t.strip()] for t in body.strip().splitlines() if t.strip())
            title = "hidden"
        if title.strip() == "table":           # text laid out as a table: the body is JSON [head, row, row, ...]
            out.append((n.strip(), "table", "print(" + repr(json.dumps(json.loads(body), ensure_ascii=False)) + ")"))
            continue
        if n.strip().startswith("out:"):
            lesson = lesson or lesson_code(path.stem)
            body = lesson[n.strip()[4:]]
        out.append((n.strip(), title.strip(), body.strip("\n")))
    return out


def lesson_code(lid: str) -> dict:
    """title -> code for every code block of a lesson, as the browser would parse it."""
    path = next(LESSONS.glob(f"0*/{lid}.js"))
    js = ("const L={};global.EC={receiveLesson:l=>{for(const b of l.blocks)if(b.t==='code')L[b.title]=b.code;"
          "process.stdout.write(JSON.stringify(L))}};require(process.argv[1])")
    return json.loads(subprocess.run(["node", "-e", js, str(path)], capture_output=True, text=True, encoding="utf8", check=True).stdout)


def execute(cs):
    src = "import warnings; warnings.filterwarnings('ignore')\n" + "".join(
        f"print({SEP!r})\n{body}\n" for _, _, body in cs)
    key = CACHE / (hashlib.sha256((PY + src).encode()).hexdigest()[:24] + ".out")
    if key.exists() and not os.environ.get("DL_FRESH"):
        text = key.read_text(encoding="utf8")
    else:
        with tempfile.TemporaryDirectory(dir=os.environ.get("LESSONKIT_TMP") or None, ignore_cleanup_errors=True) as d:
            f = Path(d) / "main.py"
            f.write_text(src, encoding="utf8")
            r = subprocess.run([PY, "-X", "utf8", "-I", str(f)], capture_output=True, text=True, encoding="utf8", cwd=os.environ.get("DL_DATA", d), timeout=12000)
        if r.returncode:
            raise SystemExit(f"program failed:\n{r.stderr[-3000:]}")
        text = r.stdout
        CACHE.mkdir(exist_ok=True)
        key.write_text(text, encoding="utf8")
    return [t.strip("\n").rstrip() for t in text.split(SEP + "\n")[1:]]


def literal_end(s: str, i: int) -> int:
    q = s[i]
    j = i + 1
    while s[j] != q:
        j += 2 if s[j] == "\\" else 1
    return j + 1


def targets(src: str):
    """(start, end, old text) of each bare output or earlier replacement, in order."""
    found = []
    for m in re.finditer(r'/\* program:(\d+) \*/.*?/\* end program:\1 \*/', src, re.S):
        found.append((m.start(), m.end(), None))
    spans = list(found)
    for m in re.finditer(r'\{\s*"?t"?\s*:\s*"out"\s*,\s*"?text"?\s*:\s*', src):
        if any(a <= m.start() < b for a, b, _ in spans):
            continue
        e = literal_end(src, m.end())
        close = src.index("}", e)
        before = re.sub(r"[\s,]+$", "", src[:m.start()])
        # an output directly under a code block already has its program
        if before.endswith("}") and follows_code(src, m.start()):
            continue
        lit = src[m.end():e]
        old = json.loads(lit) if lit[0] == '"' else lit[1:-1].replace("\\`", "`").replace("\\${", "${").replace("\\\\", "\\")
        found.append((m.start(), close + 1, old))
    return sorted(found)


def follows_code(src: str, pos: int) -> bool:
    last = None
    for m in re.finditer(r'\bt"?\s*:\s*"([a-z0-9]+)"', src[:pos]):
        last = m.group(1)
    return last == "code"


def tpl(s: str) -> str:
    return "`" + s.replace("\\", "\\\\").replace("`", "\\`").replace("${", "\\${") + "`"


def main():
    dry = "-n" in sys.argv
    ids = [a for a in sys.argv[1:] if a != "-n"] or [p.stem for p in sorted(PROG.glob("*.py"))]
    for lid in ids:
        path = next(LESSONS.glob(f"0*/{lid}.js"))
        src = path.read_text(encoding="utf8")
        cs = cells(PROG / f"{lid}.py")
        outs = execute(cs)
        tg = targets(src)
        shown = [(int(n), t, c, o) for (n, t, c), o in zip(cs, outs) if t != "hidden" and n.isdigit()]
        loose = [x for x in ((n, t, c, o) for (n, t, c), o in zip(cs, outs) if n.startswith("after:"))]
        assert len({n for n, *_ in shown}) == len(shown)
        missing = set(range(1, len(tg) + 1)) - {n for n, *_ in shown}
        print(f"== {lid}: {len(tg)} outputs, {len(shown)} programs" + (f", still bare: {sorted(missing)}" if missing else ""))
        for n, title, body, out in sorted(shown, reverse=True):
            a, b, old = tg[n - 1]
            if title != "table" and old is not None and [l.split() for l in old.strip("\n").splitlines()] != [l.split() for l in out.splitlines()]:
                print(f"-- [{n}] {title}")
                print("\n".join(l for l in difflib.unified_diff(old.strip("\n").splitlines(), out.splitlines(), lineterm="", n=0) if not l.startswith(("---", "+++", "@@"))))
            if title == "table":
                head, *rows = json.loads(out)
                js = lambda x: json.dumps(x, ensure_ascii=False)
                blk = f'/* program:{n} */ {{ t: "table", head: {js(head)},\n      rows: [\n        ' + ",\n        ".join(map(js, rows)) + f'\n      ] }} /* end program:{n} */'
                src = src[:a] + blk + src[b:]
                continue
            blk = (f'/* program:{n} */ {{ t: "code", lang: "python", title: {json.dumps(title, ensure_ascii=False)}, code: {tpl(body)},\n'
                   f'      out: {tpl(out)} }} /* end program:{n} */')
            src = src[:a] + blk + src[b:]
        for n, out in [(n, o) for (n, *_), o in zip(cs, outs) if n.startswith("out:")]:
            at = src.index(f"title: {json.dumps(n[4:], ensure_ascii=False)}")
            m = re.compile(r'\{\s*"?t"?: "out"\s*,\s*"?text"?\s*:\s*|\bout:\s*').search(src, at)
            e = literal_end(src, m.end())
            lit = src[m.end():e]
            old = json.loads(lit) if lit[0] == '"' else lit[1:-1]
            if [l.split() for l in old.strip("\n").splitlines()] != [l.split() for l in out.splitlines()]:
                print(f"-- [{n}] output refreshed")
                print("\n".join(l for l in difflib.unified_diff(old.strip("\n").splitlines(), out.splitlines(), lineterm="", n=0) if not l.startswith(("---", "+++", "@@"))))
            src = src[:m.end()] + tpl(out) + src[e:]
        for n, title, body, out in loose:
            mark = f"/* program:{n} */", f"/* end program:{n} */"
            if mark[0] in src:
                a, b = src.index(mark[0]), src.index(mark[1]) + len(mark[1])
            else:
                at = src.index(f"title: {json.dumps(n[6:], ensure_ascii=False)}")
                a = re.compile(r'\{\s*t: "out"').search(src, at).start()
                b = src.index("}", literal_end(src, re.compile(r"[`\"]").search(src, src.index("text:", a)).start())) + 1
                print(f"-- [{n}] replaces:\n" + src[a:b])
            print("+" + out.replace("\n", "\n+"))
            src = src[:a] + (f'{mark[0]} {{ t: "code", lang: "python", title: {json.dumps(title, ensure_ascii=False)}, code: {tpl(body)},\n'
                             f'      out: {tpl(out)} }} {mark[1]}') + src[b:]
        if not dry:
            path.write_text(src, encoding="utf8", newline="\n")


if __name__ == "__main__":
    main()
