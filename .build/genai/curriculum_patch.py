"""Adds the modules and tracks of the December 2026 pass to the GenAI curriculum. Starts from the committed file, so it can be rerun."""
import json
import re
import subprocess
import sys

sys.path.insert(0, __file__.rsplit("\\", 1)[0].rsplit("/", 1)[0])
from modules import BASE, HEADER, BLURB, TRACKS, NEW_MODULES, ADDED_LESSONS  # noqa: E402

P = "courses/genai/curriculum.js"
s = subprocess.run(["git", "show", f"{BASE}:{P}"], capture_output=True).stdout.decode("utf8").replace("\r\n", "\n")
j = lambda x: json.dumps(x, ensure_ascii=False)


def les(id_, title, diff, mins, tier, summary, *kw):
    return f'          {{ id: {j(id_)}, title: {j(title)}, difficulty: {j(diff)}, minutes: {mins}, tier: {j(tier)},\n            summary: {j(summary)},\n            keywords: {j(list(kw))} }}'


def mod(m):
    lessons = ",\n".join(les(*l) for l in m["lessons"])
    return (f'      /* ================================================================\n  {m["short"]}\n         ================================================================ */\n      {{\n        id: {j(m["id"])},\n        short: "{m["short"]}",\n        {m["extra"]},\n        dir: {j(m["dir"])},\n'
            f'        phase: {j(m["phase"])},\n        title: {j(m["title"])},\n        blurb: {j(m["blurb"])},\n        outcome: {j(m["outcome"])},\n        lessons: [\n' + lessons + "\n        ]\n      }")


def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (s.count(a), a[:80])
    s = s.replace(a, b)


i = s.index("/* ====")
e = s.index("*/", i) + 2
s = s[:i] + HEADER + s[e:]
for k in range(1, 14):
    rep(f'        short: "M{k}",\n', f'        short: "M{k}",\n        numFrom: {k},\n')
before = [m for m in NEW_MODULES if m.get("first")]
after = [m for m in NEW_MODULES if not m.get("first")]
rep("    modules: [\n\n", "    modules: [\n\n" + ",\n\n".join(map(mod, before)) + ",\n\n")
for dir_, lesson in ADDED_LESSONS:                       # single lessons appended to an existing module
    k = s.index(f'dir: "{dir_}"')
    e = s.index("\n        ]\n", k)
    s = s[:e] + ",\n" + les(*lesson) + s[e:]
if after:
    e = s.rindex("\n    ]\n  });")
    s = s[:e] + ",\n\n" + ",\n\n".join(map(mod, after)) + s[e:]
s = re.sub(r"\n  M(\d+) ·[^\n]*(?:\n[^=\n]*)?\n( +=+ \*/)", r"\n  M\1\n\2", s)
b = re.search(r'    blurb: ("(?:[^"\\]|\\.)*")', s)
s = s.replace(b.group(1), j(BLURB), 1)
t = re.search(r"    trackLabels: \{[^}]*\},\n    trackBlurbs: \{[^}]*\}", s)
s = s.replace(t.group(0), TRACKS)
ids = re.findall(r'\{ id: "([0-9ip.]+)"', s)
s = re.sub(r"published: \[[^\]]*\]", "published: " + j(ids), s)
open(P, "w", encoding="utf8", newline="\n").write(s)
print(len(ids), "lessons")
