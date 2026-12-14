"""Build kit for the Coding Practice Academy lessons.

Reuses ../dsa/lessonkit.py: every code block that shows output is run, never
typed. Set PRACTICE_PY to an interpreter with pytest and hypothesis installed
(the testing lessons run real pytest sessions), and LESSONKIT_TMP to a folder
whose path is fine to print, since pytest prints its rootdir.

    python .build/practice/build_a0_1.py
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

if os.environ.get("PRACTICE_PY"):
    os.environ["DSA_PY"] = os.environ["PRACTICE_PY"]
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "dsa"))

from lessonkit import (CALLOUT, DISCLOSE, H2, H3, OL, P, TABLE, TRACE, UL, VIZ,  # noqa: E402,F401
                       binary_layout, code, emit, run, solution, tree_layout)


def DRILL(n: str, q: str, level: str, body: list, prompt: list | None = None, kind: str | None = None) -> dict:
    """A problem with its answer folded away. level: beginner | intermediate | advanced | expert."""
    assert level in ("beginner", "intermediate", "advanced", "expert"), level
    b = {"t": "drill", "n": n, "q": q, "level": level, "body": body}
    if prompt:
        b["prompt"] = prompt
    if kind:
        b["kind"] = kind
    return b


def HINTS(*hints: str) -> dict:
    """Hints in increasing strength, each its own fold, so a reader takes only what they need."""
    return {"t": "disclose", "summary": "**Hints**", "body": [
        {"t": "disclose", "summary": f"Hint {i}", "body": [P(h)]} for i, h in enumerate(hints, 1)]}


def PYTEST(tests: str) -> str:
    """Wrap a test module so running it executes pytest on itself and prints the session."""
    return tests.strip("\n") + '''

if __name__ == "__main__":
    import pytest
    code = pytest.main(["-q", "-p", "no:cacheprovider", "--no-header", "-rN",
                        "-W", "ignore::pytest.PytestAssertRewriteWarning", __file__])
    print("pytest exit code:", int(code))
'''


def PLAIN(src: str, lang: str = "text", title: str | None = None) -> dict:
    """A block that is shown, not run: a buggy listing, a shell command, a file's content."""
    b = {"t": "code", "lang": lang, "code": src.strip("\n")}
    if title:
        b["title"] = title
    return b
