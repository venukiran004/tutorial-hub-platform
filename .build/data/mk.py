"""Build kit for the generated Data Handling lessons.

Reuses ../dsa/lessonkit.py: every code block that shows output is run, never
typed, and every table a step-through shows is the frame pandas produced.
Set DATA_PY to a Python with numpy, pandas, pyarrow, polars, duckdb, pandera,
openpyxl, lxml, matplotlib and scikit-learn installed, and LESSONKIT_TMP to
a folder whose path is fine to print.

    python .build/data/build_0_1.py
"""
from __future__ import annotations

import math
import os
import sys
from pathlib import Path

if os.environ.get("DATA_PY"):
    os.environ["DSA_PY"] = os.environ["DATA_PY"]
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "dsa"))

from lessonkit import (CALLOUT, DISCLOSE, H2, H3, OL, P, TABLE, TRACE, UL, VIZ,  # noqa: E402,F401
                       ROOT, _js, code, emit, run, solution)


def MATH(tex: str, caption: str | None = None) -> dict:
    b = {"t": "math", "tex": tex}
    if caption:
        b["caption"] = caption
    return b


def DL(*pairs) -> dict:
    return {"t": "dl", "items": [list(p) for p in pairs]}


def curve(f, a: float, b: float, n: int = 120) -> list[list[float]]:
    """Sample f on [a, b]; points where f is undefined or infinite are dropped."""
    pts = []
    for i in range(n + 1):
        x = a + (b - a) * i / n
        try:
            y = f(x)
        except (ValueError, ZeroDivisionError, OverflowError):
            continue
        if y is None or not math.isfinite(y):
            continue
        pts.append([round(x, 4), round(y, 4)])
    return pts


def S(pts, tone="accent", **kw) -> dict:
    """A plotted series: tone, plus optional fill, dash, width, label."""
    d = {"pts": pts, "tone": tone}
    d.update(kw)
    return d


def PLOT(title: str, caption: str, frames: list[dict], *, xlim, ylim, xlabel="x", ylabel="y",
         hint: str | None = None, **extra) -> dict:
    """A step-through plot: each frame is one state of the picture, with a note."""
    for f in frames:
        assert f.get("note"), "every plot frame explains itself"
    kw = dict(xlim=list(xlim), ylim=list(ylim), xlabel=xlabel, ylabel=ylabel)
    if hint:
        kw["hint"] = hint
    kw.update(extra)
    return TRACE("plot", title, caption, frames, **kw)


def EX(title: str, difficulty: str, minutes: int, body: list, requirements: list[str], hint: str,
       sol: dict, kind: str = "Challenge") -> dict:
    """An exercise; the solution is folded away on the page until asked for."""
    return {"t": "exercise", "kind": kind, "title": title, "difficulty": difficulty, "minutes": minutes,
            "body": [P(x) if isinstance(x, str) else x for x in body],
            "requirements": requirements, "hint": hint, "solution": sol}


def Q(stem: str, options: list[str], answer: int, why: str) -> dict:
    return {"stem": stem, "options": options, "answer": answer, "why": why}


def IQ(level: str, q: str, strong: str, *answer) -> dict:
    return {"level": level, "q": q, "strong": strong,
            "answer": [P(x) if isinstance(x, str) else x for x in answer]}


def lesson(id_: str, *, lede, objectives, prerequisites, blocks, takeaways, quiz, interview,
           interview_sub="Say what you would check in the data first, then what you would do.") -> dict:
    return {"id": id_, "lede": lede, "objectives": objectives, "prerequisites": prerequisites,
            "blocks": blocks, "takeaways": takeaways,
            "quiz": {"title": "Check yourself", "questions": quiz},
            "interview": {"title": "In an interview", "sub": interview_sub, "questions": interview}}


def GRID(title: str, caption: str, frames: list[dict], *, hint: str | None = None, **extra) -> dict:
    """A step-through table: each frame is one state of a small frame, with a note.

    Frames may carry their own colLabels and rowLabels when the shape changes.
    """
    for f in frames:
        assert f.get("note"), "every grid frame explains itself"
    kw = {}
    if hint:
        kw["hint"] = hint
    kw.update(extra)
    return TRACE("grid", title, caption, frames, **kw)


def df_cells(d: dict) -> dict:
    """{'columns': [...], 'index': [...], 'data': [[...]]} (DataFrame.to_dict('split'))
    -> the cells / colLabels / rowLabels of a grid frame. None and NaN show as NaN."""
    def f(v):
        if v is None or (isinstance(v, float) and v != v):
            return "NaN"
        if isinstance(v, float):
            return float(f"{v:.6g}")
        return v
    return {"cells": [[f(v) for v in row] for row in d["data"]],
            "colLabels": [str(c) for c in d["columns"]],
            "rowLabels": [str(i) for i in d["index"]]}


def DIAGRAM(kind: str, title: str, caption: str, **spec) -> dict:
    """A data-described diagram drawn by assets/js/diagrams.js (flow, steps, compare, matrix, ...)."""
    b = {"t": "diagram", "kind": kind, "title": title, "caption": caption}
    b.update(spec)
    return b


def N(id_: str, label: str, sub: str | None = None, tone: str | None = None) -> dict:
    """A flow-diagram node."""
    n = {"id": id_, "label": label}
    if sub:
        n["sub"] = sub
    if tone:
        n["tone"] = tone
    return n
