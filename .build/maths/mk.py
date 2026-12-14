"""Build kit for the generated Mathematics & Statistics lessons.

Reuses ../dsa/lessonkit.py: every code block that shows output is run, never
typed, and every plotted curve is computed here from the formula it shows.
Set MATHS_PY to a Python with numpy, scipy, pandas, statsmodels and
scikit-learn installed, and LESSONKIT_TMP to a folder whose path is fine to
print.

    python .build/maths/build_0_1.py
"""
from __future__ import annotations

import math
import os
import sys
from pathlib import Path

if os.environ.get("MATHS_PY"):
    os.environ["DSA_PY"] = os.environ["MATHS_PY"]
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
           interview_sub="Reason out loud from the definition, then give the number.") -> dict:
    return {"id": id_, "lede": lede, "objectives": objectives, "prerequisites": prerequisites,
            "blocks": blocks, "takeaways": takeaways,
            "quiz": {"title": "Check yourself", "questions": quiz},
            "interview": {"title": "In an interview", "sub": interview_sub, "questions": interview}}
