"""Build kit for the generated Deep Learning lessons.

Same authoring contract as ../dsa/lessonkit.py (through ../ml/mk.py), with one
difference: all the cells of a lesson run ONCE, in order, in one process, so a
network trained in cell 3 is still there in cell 7 and nothing is trained twice.

    C = Cells()
    LOAD = C.code("Title", '''...''')      # a lesson block; its output is filled in by C.run()
    SOL  = C.solution("solution.py", '''...''', [notes])
    C.data("curve", '''print(json.dumps(...))''')    # numbers for a plot, not shown
    C.run();  curve = C["curve"]

    DL_PY    Python with torch, torchvision, scikit-learn, onnx, onnxruntime, mlflow, fastapi, optuna
    DL_DATA  folder the cells run in; downloaded datasets and weights stay there
"""
from __future__ import annotations

import hashlib
import importlib.util
import json
import os
import subprocess
import tempfile
import textwrap
from pathlib import Path

os.environ.setdefault("ML_PY", os.environ["DL_PY"])
_spec = importlib.util.spec_from_file_location("ml_mk", Path(__file__).resolve().parents[1] / "ml" / "mk.py")
_ml = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_ml)
from lessonkit import CALLOUT, DISCLOSE, H2, H3, OL, P, ROOT, TABLE, TRACE, UL, VIZ, _js, emit  # noqa: E402,F401
DIAGRAM, DL, EX, GRID, IQ, MATH, N, PLOT, Q, S, curve, lesson = (
    getattr(_ml, k) for k in "DIAGRAM DL EX GRID IQ MATH N PLOT Q S curve lesson".split())

CACHE = Path(tempfile.gettempdir()) / "dl-cells-cache"
SEP = "\x1e<<cell>>"


class Cells:
    def __init__(self):
        self.cells = []          # (source, sink)
        self.named = {}

    def _add(self, src, sink):
        self.cells.append((textwrap.dedent(src).strip("\n"), sink))

    def hidden(self, src):
        self._add(src, lambda out: None)

    def code(self, title, src, caption=None):
        b = {"t": "code", "lang": "python", "title": title, "code": textwrap.dedent(src).strip("\n"), "out": ""}
        if caption:
            b["caption"] = caption
        self._add(src, lambda out: b.__setitem__("out", out) if out else b.pop("out"))
        return b

    def solution(self, title, src, notes):
        s = {"lang": "python", "title": title, "code": textwrap.dedent(src).strip("\n"), "out": "", "notes": [P(n) if isinstance(n, str) else n for n in notes]}
        self._add(src, lambda out: s.__setitem__("out", out))
        return s

    def data(self, name, src):
        self._add("import json\n" + textwrap.dedent(src).strip("\n"), lambda out: self.named.__setitem__(name, json.loads(out.splitlines()[-1])))

    def __getitem__(self, name):
        return self.named[name]

    def run(self, timeout=3400):
        src = "import warnings; warnings.filterwarnings('ignore')\n" + "".join(f"print({SEP!r})\n{c}\n" for c, _ in self.cells)
        key = CACHE / (hashlib.sha256((os.environ["DL_PY"] + src).encode()).hexdigest()[:24] + ".out")
        if key.exists() and not os.environ.get("DL_FRESH"):
            text = key.read_text(encoding="utf8")
        else:
            with tempfile.TemporaryDirectory(dir=os.environ.get("LESSONKIT_TMP") or None, ignore_cleanup_errors=True) as d:
                f = Path(d) / "lesson.py"
                f.write_text(src, encoding="utf8")
                r = subprocess.run([os.environ["DL_PY"], "-X", "utf8", "-I", str(f)], capture_output=True, text=True,
                                   encoding="utf8", cwd=os.environ.get("DL_DATA", d), timeout=timeout)
            if r.returncode:
                raise SystemExit(f"cells failed after:\n{r.stdout[-1500:]}\n--- stderr ---\n{r.stderr[-3000:]}")
            text = r.stdout
            CACHE.mkdir(exist_ok=True)
            key.write_text(text, encoding="utf8")
        outs = [t.strip("\n").rstrip() for t in text.split(SEP + "\n")[1:]]
        assert len(outs) == len(self.cells), (len(outs), len(self.cells))
        for (_, sink), o in zip(self.cells, outs):
            sink(o)
        if os.environ.get("SHOW"):
            for (c, _), o in zip(self.cells, outs):
                print("-----", c.splitlines()[0][:90]); print(o[:2500])
