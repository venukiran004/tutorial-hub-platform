"""pretty(src): code as the reader sees it. One statement per line, at most 88 columns, the same program (compared by AST).

Needs black in C:/pyrun/blk (uv pip install --target C:/pyrun/blk black). Lessons are written compactly and formatted here, before they run.
"""
import ast
import io
import os
import re
import sys
import textwrap
import tokenize

sys.path.insert(0, os.environ.get("LC_BLACK", "C:/pyrun/blk"))
import black  # noqa: E402

MODE = black.Mode(line_length=88, target_versions={black.TargetVersion.PY313})


def _black(s):
    try:
        return black.format_str(s, mode=MODE)
    except black.NothingChanged:
        return s


def _split(s):
    """a; b  ->  two lines. Runs after black, so a compound statement has its body on lines of its own."""
    cuts, depth = [], 0
    for t in tokenize.generate_tokens(io.StringIO(s).readline):
        if t.type == tokenize.OP:
            depth += (t.string in "([{") - (t.string in ")]}")
            if t.string == ";" and depth == 0:
                cuts.append(t.start)
    if not cuts:
        return s
    lines = s.split("\n")
    starts = {}
    for node in ast.walk(ast.parse(s)):            # a statement after ";" gets the indentation of its block
        for name in ("body", "orelse", "finalbody"):
            body = getattr(node, name, None)
            if isinstance(body, list):
                for x in body:
                    if hasattr(x, "lineno"):
                        first = min(body, key=lambda y: (y.lineno, y.col_offset))
                        starts[x.lineno, len(lines[x.lineno - 1].encode()[: x.col_offset].decode())] = first.col_offset
    for r, c in sorted(cuts, reverse=True):
        line = lines[r - 1]
        rest = line[c + 1:]
        col = c + 1 + len(rest) - len(rest.lstrip())
        ind = starts.get((r, col))
        lines[r - 1] = line[:c].rstrip() + ("\n" + " " * ind + rest.lstrip() if ind is not None else rest)
    return "\n".join(lines)


def _comments(s):
    """Long comments: a trailing one moves above its line, a full line is wrapped."""
    out, pos = s.split("\n"), {}
    for t in tokenize.generate_tokens(io.StringIO(s).readline):
        if t.type == tokenize.COMMENT:
            pos[t.start[0]] = t.start[1]
    for n in sorted(pos, reverse=True):
        line, c = out[n - 1], pos[n]
        if len(line) <= 88:
            continue
        code, text = line[:c].rstrip(), line[c:].lstrip("# ")
        ind = re.match(r" *", line)[0]
        com = textwrap.wrap(text, 84 - len(ind), break_long_words=False, break_on_hyphens=False)
        new = [ind + "# " + x for x in com]
        out[n - 1:n] = new + ([code] if code else [])
    return "\n".join(out)


def pretty(src):
    src = textwrap.dedent(src).strip("\n")
    if not (";" in src or max(map(len, src.split("\n"))) > 88 or re.search(r"^\s*(def|class|for|if|else|try|with|while|except|elif)\b[^#\n]*:[ ]+[^#\s]", src, re.M)):
        return src
    try:
        s = _comments(_black(_split(_black(src))))
        s = _black(s)
    except Exception as e:
        if os.environ.get("SHOW"):
            print("NOT FORMATTED:", type(e).__name__, str(e)[:100], "|", src.split("\n")[0][:70])
        return src
    flags = ast.PyCF_ALLOW_TOP_LEVEL_AWAIT | ast.PyCF_ONLY_AST
    norm = lambda x: re.sub(r"\\n\s*", " ", ast.dump(compile(x, "x", "exec", flags=flags)))      # black re-indents docstrings
    assert norm(src) == norm(s), "formatting changed the program"
    s = re.sub(r"\n{3,}", "\n\n", s).strip("\n")
    return re.sub(r"(^(?:from|import) .*\n)\n(?=(?:from|import) )", r"\1", s, flags=re.M)


def walk(x):
    """Format every Python block of a lesson (also the ones that are only shown)."""
    if isinstance(x, list):
        for y in x:
            walk(y)
    elif isinstance(x, dict):
        if isinstance(x.get("code"), str) and (x.get("lang") == "python" and x.get("t") != "ladder"):
            x["code"] = pretty(x["code"])
        for k, y in x.items():
            walk(y)
