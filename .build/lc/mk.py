"""Build kit for the LangChain course: ../nlp/mk.py plus STATE (a recorded graph execution) and Patch (edit an older lesson).

Cells of a lesson run top to bottom in one process on DL_PY, a Python with langchain, langgraph and fake.py + gtrace.py from this folder.
No language model runs anywhere: fake.FakeChatModel replays a script.
"""
import importlib.util
import json
import os
import subprocess
import sys
from pathlib import Path

_spec = importlib.util.spec_from_file_location("dl_mk", Path(__file__).resolve().parents[1] / "dl" / "mk.py")
_dl = importlib.util.module_from_spec(_spec)
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "dsa"))
_spec.loader.exec_module(_dl)
globals().update({k: getattr(_dl, k) for k in "CALLOUT Cells DIAGRAM DISCLOSE DL EX GRID H2 H3 IQ MATH N OL P PLOT Q ROOT S TABLE TRACE UL VIZ emit lesson _js".split()})
import lessonkit  # noqa: E402
from pretty import pretty, walk  # noqa: E402


class Cells(_dl.Cells):
    """The reader sees formatted code, and exactly this code runs."""

    def code(self, title, src, caption=None):
        return super().code(title, pretty(src), caption)

    def solution(self, title, src, notes):
        return super().solution(title, pretty(src), notes)


_emit = emit


def emit(L, *a, **k):
    walk(L["blocks"])
    return _emit(L, *a, **k)


COURSE = os.environ.get("COURSE", "langchain")
BASE = os.environ.get("PATCH_BASE", "69a59cc8")   # the last commit before a pass: patches always start from it


def STATE(title, caption, data, hint=None):
    b = {"t": "trace", "kind": "state", "title": title, "caption": caption, "graph": data["graph"], "runs": data["runs"]}
    if hint:
        b["hint"] = hint
    return b


def ids():
    js = "global.EC={defineCourse:c=>{const o={};for(const m of c.modules)for(const l of m.lessons)o[l.id]=m.dir;console.log(JSON.stringify(o))}};require('./courses/'+process.env.COURSE+'/curriculum.js')"
    return json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, encoding="utf8", cwd=ROOT, check=True, env={**os.environ, "COURSE": COURSE}).stdout)


class Patch:
    """p = Patch("8.3"); p.code(old_title, new_title, src); p.sol(title, src, notes); p.sub(old, new); p.save()"""

    def __init__(self, id_):
        self.rel = f"courses/{COURSE}/lessons/{ids()[id_]}/{id_}.js"
        src = subprocess.run(["git", "show", f"{BASE}:{self.rel}"], capture_output=True, text=True, encoding="utf8", cwd=ROOT, check=True).stdout
        self.head = src[: src.index("EC.receiveLesson(")]
        js = "global.EC={receiveLesson:x=>process.stdout.write(JSON.stringify(x))};eval(require('fs').readFileSync(0,'utf8'))"
        self.L = json.loads(subprocess.run(["node", "-e", js], input=src, capture_output=True, text=True, encoding="utf8", check=True).stdout)
        self.C, self.todo = Cells(), []

    def _find(self, key, blocks=None):
        """(list, index) of the block whose title, heading text or first words start with key."""
        for i, b in enumerate(blocks if blocks is not None else self.L["blocks"]):
            if any(str(b.get(k, "")).startswith(key) for k in ("title", "text")):
                return (blocks if blocks is not None else self.L["blocks"]), i
            for k in ("body", "blocks"):
                if isinstance(b.get(k), list):
                    r = self._find(key, b[k])
                    if r:
                        return r
        if blocks is None:
            raise SystemExit(f"{self.L['id']}: no block starts with {key!r}")

    def hidden(self, src):
        self.C.hidden(src)

    def code(self, old, title, src, caption=None, also=()):
        """Replace block `old` (and drop the blocks in `also`) by a program and its real output."""
        b = self.C.code(title, src, caption)
        self.todo.append(("replace", old, [b], also))
        return b

    def run(self, *olds):
        """Keep the code of these blocks, but execute them as cells in this order."""
        for old in olds:
            lst, i = self._find(old)
            b = lst[i]
            self.code(old, b["title"] + " (executed)", b["code"], b.get("caption"))

    def norun(self, old, title, src, caption=None, lang="python", also=(), after=None):
        """Display-only code (needs a key, a server or a package). Says so in the title."""
        if lang == "python":
            compile(src, title, "exec", flags=0x2000)          # syntax check, top-level await allowed
        b = {"t": "code", "lang": lang, "title": title, "code": src.strip("\n")}
        if caption:
            b["caption"] = caption
        self.todo.append(("replace", old, [b], also) if old else ("after", after, [b], ()))

    def rec(self, title, note, new_title=None):
        """Printed output kept from an older run that was not repeated: say so on the page."""
        self.todo.append(("rec", title, (new_title, note), ()))

    def add(self, after, *blocks):
        self.todo.append(("after", after, list(blocks), ()))

    def prog(self, after, title, src, caption=None):
        b = self.C.code(title, src, caption)
        self.add(after, b)
        return b

    def drop(self, *titles):
        for t in titles:
            self.todo.append(("replace", t, [], ()))

    def trace(self, after, title, caption, src, hint=None):
        name = f"t{len(self.todo)}"
        self.C.data(name, "import gtrace\nfrom gtrace import record, dump\n" + src)
        self.todo.append(("state", after, (name, title, caption, hint), ()))

    def sol(self, title, src, notes=None, hint=None, requirements=None, body=None):
        ex = next(b for b in self.L["blocks"] if b["t"] == "exercise")
        s = self.C.solution(title, src, notes or [])
        if notes is None:
            s["notes"] = ex["solution"].get("notes", [])
        ex["solution"] = s
        for k, v in (("hint", hint), ("requirements", requirements), ("body", body)):
            if v is not None:
                ex[k] = [P(x) if isinstance(x, str) else x for x in v] if k == "body" else v

    def put(self, path, value):
        """Set one string of the original lesson by its path (grep.js prints paths). Runs at once, so call it before the indices move."""
        *ks, last = path.split("/")
        x = self.L
        for k in ks:
            x = x[int(k) if isinstance(x, list) else k]
        last = int(last) if isinstance(x, list) else last
        assert isinstance(x[last], (str, bool, int, list)), path
        x[last] = value

    def sub(self, a, b, n=None):
        self.todo.append(("sub", a, b, n))

    def save(self):
        self.C.run()
        for kind, key, val, also in self.todo:
            if kind == "sub":
                hits = [0]
                def w(x):
                    if isinstance(x, str):
                        hits[0] += x.count(key)
                        return x.replace(key, val)
                    if isinstance(x, list):
                        return [w(y) for y in x]
                    if isinstance(x, dict):
                        return {k: (v if k in ("code", "out") and kind != "subcode" else w(v)) for k, v in x.items()}
                    return x
                self.L = w(self.L)
                if not hits[0] or (also and hits[0] != also):
                    raise SystemExit(f"{self.L['id']}: {hits[0]} hits for {key!r}")
                continue
            if kind == "rec":
                lst, i = self._find(key)
                b = lst[i]
                b["title"] = (val[0] or b["title"]) + " (recorded earlier)"
                b["caption"] = (b.get("caption", "").rstrip() + " " + val[1]).strip()
                continue
            if kind == "state":
                name, title, cap, hint = val
                val, kind = [STATE(title, cap, self.C[name], hint)], "after"
            lst, i = self._find(key)
            if kind == "replace":
                lst[i:i + 1] = val
            else:
                lst[i + 1:i + 1] = val
            for t in also:
                l2, j = self._find(t)
                del l2[j]
        if os.environ["LESSONKIT_FORBID"].lower() in json.dumps(self.L).lower():
            raise SystemExit("private path in the output")
        qs = self.L["quiz"]["questions"]
        for q in qs:
            n = [len(o) for o in q["options"]]
            if n[q["answer"]] >= 1.3 * (sum(n) - n[q["answer"]]) / (len(n) - 1):
                print("  quiz answerable by length:", q["stem"][:60])
        walk(self.L["blocks"])
        (ROOT / self.rel).write_text(self.head + "EC.receiveLesson(" + _js(self.L, 0) + ");\n", encoding="utf8", newline="\n")
        print("wrote", self.rel)

REC = "Recorded with the embedding model all-MiniLM-L6-v2 on a corpus of 41 public documents when this lesson was written, and not run again. The executed programs on this page repeat the idea with `ragkit` (5.1), which needs no model, so their numbers differ."
