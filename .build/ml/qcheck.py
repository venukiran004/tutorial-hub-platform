"""Quick quiz-length check: python qcheck.py build_x.py — prints each question's option lengths."""
import re, sys, ast
src = open(sys.argv[1], encoding="utf8").read()
for m in re.finditer(r"Q\(\s*(\".*?\"|'.*?'),\s*\[(.*?)\],\s*(\d)", src, re.S):
    stem = ast.literal_eval(m.group(1)); opts = ast.literal_eval("[" + m.group(2) + "]"); a = int(m.group(3))
    L = [len(o) for o in opts]; others = [l for i, l in enumerate(L) if i != a]
    bad = L[a] >= 1.3 * sum(others) / len(others) or (L[a] == max(L) and L.count(max(L)) == 1)
    print("BAD " if bad else "ok  ", L, "ans", a, stem[:50])
