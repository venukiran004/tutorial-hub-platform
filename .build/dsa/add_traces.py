"""Step-through traces for the hand-written DSA lessons.

Each trace's frames come from running the algorithm below with recording
added, and are checked against a reference before anything is written. The
block is inserted before a fixed anchor in the lesson file, between marker
comments, so re-running this script replaces the block instead of adding a
second copy. Run: python .build/dsa/add_traces.py
"""
import bisect
import heapq
import math
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lessonkit import ROOT, TRACE, _js

LESSONS = ROOT / "courses" / "dsa" / "lessons"


# ---------------------------------------------------------------- 1.1 two pointers
def two_pointer_trace():
    nums, target = [2, 3, 5, 8, 11, 13, 17, 20], 24
    l, r = 0, len(nums) - 1
    gone = []
    fr = [{"cells": nums, "range": [l, r], "rangeLabel": "candidates", "ptr": {"left": l, "right": r},
           "note": f"Find two values summing to {target} in a **sorted** list. Start with the smallest and the largest. Every pair that could still be the answer lies inside the bracket."}]
    found = None
    while l < r:
        s = nums[l] + nums[r]
        if s == target:
            found = (l, r)
            fr.append({"cells": nums, "range": [l, r], "ptr": {"left": l, "right": r}, "tone": {"good": [l, r], "dim": list(gone)},
                       "vars": f"{nums[l]} + {nums[r]} = {s}",
                       "note": f"{nums[l]} + {nums[r]} = {target}: found, at indices {l} and {r}. Each step discarded one value for good, so at most n − 1 steps: O(n) time and O(1) space, against O(n²) for trying every pair."})
            break
        if s < target:
            why = f"{nums[l]} + {nums[r]} = {s} is too small. {nums[r]} is the largest value left, so {nums[l]} plus **anything** remaining is too small: {nums[l]} can never be in the answer. Discard it by moving left."
            gone.append(l)
            tone = {"crit": [l], "dim": gone[:-1]}
            fr.append({"cells": nums, "range": [l, r], "ptr": {"left": l, "right": r}, "tone": tone, "vars": f"{nums[l]} + {nums[r]} = {s} < {target}", "note": why})
            l += 1
        else:
            why = f"{nums[l]} + {nums[r]} = {s} is too large. {nums[l]} is the smallest value left, so {nums[r]} plus anything remaining is too large: discard {nums[r]} by moving right."
            gone.append(r)
            tone = {"crit": [r], "dim": gone[:-1]}
            fr.append({"cells": nums, "range": [l, r], "ptr": {"left": l, "right": r}, "tone": tone, "vars": f"{nums[l]} + {nums[r]} = {s} > {target}", "note": why})
            r -= 1
    assert found and nums[found[0]] + nums[found[1]] == target
    return TRACE("array", "Opposite ends on a sorted list, step by step",
                 "The bracket holds the values that can still be part of the answer; grey ones have been ruled out. Red marks the value about to be discarded. The step is safe because sorting makes the decision one-sided: a sum that is too small can only grow by moving left.",
                 fr)


# ---------------------------------------------------------------- 1.3 monotonic stack
def monotonic_trace():
    nums = [4, 2, 1, 5, 3, 6, 2]
    n = len(nums)
    res = [-1] * n
    stack = []
    fr = [{"cells": nums, "rows": [{"label": "next greater", "items": ["·"] * n, "align": True}, {"label": "stack", "items": []}],
           "note": "Next greater element: for each index, the index of the first larger value to its right. The stack holds indices still waiting for an answer, and their values never increase from bottom to top."}]
    for i, x in enumerate(nums):
        popped = []
        while stack and nums[stack[-1]] < x:
            j = stack.pop(); res[j] = i; popped.append(j)
        stack.append(i)
        if popped:
            note = f"i = {i}, value {x}. It is larger than the waiting {', '.join(f'{nums[j]} (index {j})' for j in popped)}, so it is their next greater element: pop {'them' if len(popped) > 1 else 'it'} and record index {i}. Then push {i}; the stack is still non-increasing."
        else:
            note = f"i = {i}, value {x}. " + (f"It is not larger than the top, {nums[stack[-2]]}, so nothing is answered yet. " if len(stack) > 1 else "The stack is empty. ") + f"Push {i} to wait for something larger."
        fr.append({"cells": nums, "ptr": {"i": i}, "tone": {"good": popped, "accent": [i]},
                   "rows": [{"label": "next greater", "items": [res[k] if res[k] != -1 or k in popped else ("·" if k in stack or k > i else -1) for k in range(n)], "tone": {"good": popped}, "align": True},
                            {"label": "stack", "items": [f"{k}:{nums[k]}" for k in stack]}],
                   "note": note})
    fr.append({"cells": nums, "tone": {"dim": list(stack)},
               "rows": [{"label": "next greater", "items": res, "align": True}, {"label": "stack", "items": [f"{k}:{nums[k]}" for k in stack]}],
               "note": f"The input is exhausted. Indices still on the stack ({', '.join(map(str, stack))}) never met a larger value, so their answer stays −1. Every index was pushed once and popped at most once: O(n) in total, although one step can pop several."})
    brute = [next((j for j in range(i + 1, n) if nums[j] > nums[i]), -1) for i in range(n)]
    assert res == brute
    return TRACE("array", "A monotonic stack, one index at a time",
                 "The row under the array fills with each index's answer, the index of its next greater element. The stack strip shows index:value pairs, bottom on the left. Green marks the indices answered in this step.",
                 fr)


# ---------------------------------------------------------------- 2.2 binary search
def bisect_trace():
    a = [2, 5, 8, 12, 16, 23, 38, 56, 72, 91, 95, 99, 104, 110, 115, 120]
    x = 60
    lo, hi = 0, len(a)
    fr = [{"cells": a, "range": [lo, hi - 1], "rangeLabel": "[lo, hi)", "ptr": {"lo": lo, "hi": hi},
           "note": f"bisect_left: find the first index whose value is ≥ {x}. The invariant: everything before lo is < {x}, and everything from hi on is ≥ {x}. The answer is always in [lo, hi], and the loop ends when they meet."}]
    steps = 0
    while lo < hi:
        mid = (lo + hi) // 2
        steps += 1
        if a[mid] < x:
            note = f"mid = ({lo} + {hi}) // 2 = {mid}, and a[{mid}] = {a[mid]} < {x}. So a[{mid}] and everything before it is too small: lo = mid + 1 = {mid + 1}."
            tone = {"crit": [mid], "dim": list(range(0, lo)) + list(range(hi, len(a)))}
            lo = mid + 1
        else:
            note = f"mid = ({lo} + {hi}) // 2 = {mid}, and a[{mid}] = {a[mid]} ≥ {x}. mid itself might be the answer, so keep it: hi = mid = {mid}."
            tone = {"good": [mid], "dim": list(range(0, lo)) + list(range(hi, len(a)))}
            hi = mid
        f = {"cells": a, "ptr": {"lo": lo, "hi": hi, "mid": mid}, "tone": tone, "note": note, "vars": f"step {steps}: {hi - lo} candidate{'s' if hi - lo != 1 else ''} left"}
        if lo < hi:
            f["range"] = [lo, hi - 1]
            f["rangeLabel"] = "[lo, hi)"
        fr.append(f)
    assert lo == bisect.bisect_left(a, x)
    fr.append({"cells": a, "ptr": {"lo": lo}, "tone": {"good": [lo], "dim": [k for k in range(len(a)) if k != lo]},
               "note": f"lo = hi = {lo}: a[{lo}] = {a[lo]} is the first value ≥ {x}, and {lo} is where {x} would be inserted to keep the list sorted. {steps} steps for {len(a)} items, log₂ {len(a)} = {math.log2(len(a)):g}: each step halves the candidates, so a million items take about 20."})
    return TRACE("array", f"bisect_left for {x}, the range halving at every step",
                 "The bracket is the half-open range [lo, hi) of candidates; grey cells are ruled out. A red mid is too small and moves lo past it; a green mid is large enough and becomes the new hi. The search value is absent, which is the case that catches off-by-one errors.",
                 fr)


# ---------------------------------------------------------------- 2.3 Dijkstra
DJ_POS = {"A": (50, 120), "B": (210, 40), "C": (210, 200), "D": (370, 120), "E": (480, 200)}
DJ_EDGES = [("A", "B", 4), ("A", "C", 1), ("C", "B", 2), ("B", "D", 1), ("C", "D", 5), ("D", "E", 3), ("C", "E", 8)]


def dijkstra_trace():
    adj = {u: [] for u in DJ_POS}
    for u, v, w in DJ_EDGES:
        adj[u].append((v, w)); adj[v].append((u, w))
    for u in adj:
        adj[u].sort()
    dist, done, pq = {"A": 0}, set(), [(0, "A")]

    def ekey(u, v):
        return f"{u}-{v}" if any(a == u and b == v for a, b, _ in DJ_EDGES) else f"{v}-{u}"

    def frame(note, cur=None, edges=None):
        nodes = {u: "good" for u in done}
        if cur:
            nodes[cur] = "accent"
        return {"nodes": nodes, "edges": edges or {}, "labels": {u: f"d={dist[u]}" for u in dist},
                "rows": [{"label": "heap", "items": [f"({d},{u})" for d, u in sorted(pq)]}], "note": note}

    fr = [frame("Dijkstra from A. dist holds the best distance found so far; the heap holds (distance, vertex) entries waiting to be processed, smallest first. A vertex is **settled** (green) when it is popped with its final distance.")]
    while pq:
        d, u = heapq.heappop(pq)
        if d > dist[u]:
            fr.append(frame(f"Pop ({d}, {u}), but dist[{u}] is already {dist[u]} < {d}: this entry is **stale**, left behind when a shorter path was found. Skip it. This check is the lazy-deletion replacement for decrease-key.", u))
            continue
        done.add(u)
        changes, edges = [], {}
        for v, w in adj[u]:
            if v in done:
                continue
            nd = d + w
            if nd < dist.get(v, float("inf")):
                old = dist.get(v)
                dist[v] = nd
                heapq.heappush(pq, (nd, v))
                edges[ekey(u, v)] = "accent"
                changes.append(f"{v}: {'∞' if old is None else old} → {nd}")
            else:
                edges[ekey(u, v)] = "dim"
        why = "Since all weights are non-negative, nothing popped later can offer a shorter route to it."
        note = f"Pop ({d}, {u}): the smallest entry, so {d} is {u}'s final distance. {why if u == 'A' else ''}"
        note += (f" Relax its edges: {', '.join(changes)}, and push the new entries." if changes else " No edge improves any distance.")
        fr.append(frame(note.replace("  ", " "), u, edges))
    want = {"A": 0, "B": 3, "C": 1, "D": 4, "E": 7}
    assert dist == want, dist
    fr.append(frame("The heap is empty. Every vertex is settled, and dist holds the shortest distances from A. B was first reached at 4 and improved to 3 through C; D went from 6 to 4 through B; the stale entries those improvements left in the heap were skipped. Each edge pushes at most one entry, so the cost is O((V + E) log V)."))
    return TRACE("graph", "Dijkstra's algorithm with a heap and lazy deletion",
                 "Labels under the vertices are the current best distances. Blue edges are being relaxed and improved a distance; grey ones were checked without improving anything. The heap strip is shown sorted for readability; heapq stores it as a heap.",
                 fr, nodes=[{"id": k, "x": x, "y": y} for k, (x, y) in DJ_POS.items()],
                 edges=[[u, v, w] for u, v, w in DJ_EDGES], width=520, height=240)


# ---------------------------------------------------------------- 2.7 Kruskal
KR_POS = {"0": (50, 60), "1": (200, 40), "2": (350, 60), "3": (60, 200), "4": (210, 160), "5": (360, 210)}
KR_EDGES = [("0", "1", 7), ("0", "3", 5), ("1", "2", 8), ("1", "4", 7), ("2", "5", 5), ("3", "4", 6), ("4", "5", 4), ("1", "3", 9), ("2", "4", 3), ("3", "5", 11)]


def kruskal_trace():
    parent = {v: v for v in KR_POS}

    def find(x):
        while parent[x] != x:
            x = parent[x]
        return x

    def comps():
        groups = {}
        for v in sorted(KR_POS):
            groups.setdefault(find(v), []).append(v)
        return ["{" + ",".join(g) + "}" for g in groups.values()]

    kept, dropped, total = [], [], 0
    order = sorted(KR_EDGES, key=lambda e: (e[2], e[0], e[1]))
    fr = [{"edges": {}, "rows": [{"label": "components", "items": comps()}],
           "note": f"Kruskal: sort the edges by weight ({', '.join(f'{u}–{v}:{w}' for u, v, w in order)}), then take each one unless its ends are already connected. Union-find tracks the components; at the start every vertex is its own component."}]
    for u, v, w in order:
        if len(kept) == len(KR_POS) - 1:
            break
        tone = {f"{a}-{b}": "good" for a, b, _ in kept} | {f"{a}-{b}": "dim" for a, b, _ in dropped}
        if find(u) != find(v):
            parent[find(u)] = find(v)
            kept.append((u, v, w)); total += w
            tone[f"{u}-{v}"] = "accent"
            note = f"Edge {u}–{v}, weight {w}: {u} and {v} are in different components, so it cannot close a cycle. Keep it and merge the components. Tree weight so far: {total}."
        else:
            dropped.append((u, v, w))
            tone[f"{u}-{v}"] = "crit"
            note = f"Edge {u}–{v}, weight {w}: find({u}) = find({v}), so {u} and {v} are already connected by cheaper edges. Adding it would close a **cycle**: skip it."
        if len(kept) == len(KR_POS) - 1:
            note += f" That is {len(kept)} edges for {len(KR_POS)} vertices, so the tree is complete; the remaining edges are never examined."
        fr.append({"edges": tone, "rows": [{"label": "components", "items": comps()}], "note": note, "vars": f"kept {len(kept)} of {len(KR_POS) - 1}, weight {total}"})
    # check against a brute force over every spanning subset
    import itertools
    best = None
    for sub in itertools.combinations(KR_EDGES, len(KR_POS) - 1):
        p = {v: v for v in KR_POS}

        def f(x):
            while p[x] != x:
                x = p[x]
            return x
        ok = True
        for a, b, _ in sub:
            if f(a) == f(b):
                ok = False; break
            p[f(a)] = f(b)
        if ok:
            s = sum(w for *_, w in sub)
            best = s if best is None else min(best, s)
    assert best == total, (best, total)
    fr.append({"edges": {f"{a}-{b}": "good" for a, b, _ in kept} | {f"{a}-{b}": "dim" for a, b, _ in KR_EDGES if (a, b, _) not in kept},
               "nodes": {v: "good" for v in KR_POS},
               "note": f"The minimum spanning tree: {len(kept)} edges of total weight {total}, which matches a brute force over every set of {len(KR_POS) - 1} edges. Sorting is O(E log E) and each union-find check is nearly O(1), so sorting dominates."})
    return TRACE("graph", "Kruskal's algorithm, edge by edge",
                 "Edges are taken in weight order. Blue is the edge being added, green edges are in the tree, red is an edge rejected because it would close a cycle, and grey edges were rejected earlier. The strip underneath shows the union-find components after each step.",
                 fr, nodes=[{"id": k, "x": x, "y": y} for k, (x, y) in KR_POS.items()],
                 edges=[[u, v, w] for u, v, w in KR_EDGES], width=420, height=240)


# ---------------------------------------------------------------- 3.3 edit distance table
def edit_trace():
    a, b = "kitten", "sitting"
    R, C = len(a) + 1, len(b) + 1
    D = [["" for _ in range(C)] for _ in range(R)]
    for j in range(C):
        D[0][j] = j
    for i in range(R):
        D[i][0] = i
    fr = [{"cells": [row[:] for row in D], "from": [[0, j] for j in range(C)] + [[i, 0] for i in range(R)],
           "note": f"D[i][j] is the edit distance between the first i letters of \"{a}\" and the first j of \"{b}\". Row 0 and column 0 are the base cases: turning a prefix into the empty string, or the empty string into a prefix, takes one edit per letter."}]
    for i in range(1, R):
        for j in range(1, C):
            if a[i - 1] == b[j - 1]:
                D[i][j] = D[i - 1][j - 1]
            else:
                D[i][j] = 1 + min(D[i - 1][j], D[i][j - 1], D[i - 1][j - 1])
        # explain one interesting cell in the row: prefer a match
        jm = next((j for j in range(1, C) if a[i - 1] == b[j - 1]), None)
        j = jm if jm is not None else 1
        if jm is not None:
            why = f"Example: D[{i}][{j}], \"{a[:i]}\" against \"{b[:j]}\". The last letters match ({a[i - 1]}), so no edit is needed for them: D[{i}][{j}] = D[{i - 1}][{j - 1}] = {D[i][j]}."
        else:
            why = f"Example: D[{i}][{j}], \"{a[:i]}\" against \"{b[:j]}\". The last letters differ, so take 1 + the best of delete (above, {D[i - 1][j]}), insert (left, {D[i][j - 1]}) and replace (diagonal, {D[i - 1][j - 1]}) = {D[i][j]}."
        fr.append({"cells": [row[:] for row in D], "good": [[i, c] for c in range(1, C)], "cur": [i, j],
                   "from": [[i - 1, j - 1], [i - 1, j], [i, j - 1]],
                   "note": f"Row {i}, letter '{a[i - 1]}': each cell needs only its left, upper and upper-left neighbours, all already filled. {why}"})
    assert D[-1][-1] == 3
    fr.append({"cells": [row[:] for row in D], "cur": [R - 1, C - 1],
               "note": f"The answer is in the corner: D[{R - 1}][{C - 1}] = {D[-1][-1]} edits. The table has (m + 1)(n + 1) cells, each filled in O(1), so O(m·n) time; each row reads only the row above, so O(n) space suffices if you need only the number."})
    return TRACE("grid", f"Filling the edit-distance table, \"{a}\" to \"{b}\"",
                 "Each frame fills one row. The red cell is the one explained in the note, and the blue cells are the three neighbours it reads. Green marks the row just filled. The static figure below shows the finished table and one optimal alignment traced back from the corner.",
                 fr, rowLabels=["ε"] + list(a), colLabels=["ε"] + list(b))


TARGETS = [
    ("two-pointers", "01_patterns/1.1.js", '    { t: "code", lang: "python", title: "shape 1 — opposite ends"', two_pointer_trace),
    ("monotonic", "01_patterns/1.3.js", '    { t: "code", lang: "python", title: "the template, and its variants"', monotonic_trace),
    ("bisect", "02_nonlinear/2.2.js", '    { t: "ladder",\n      title: "Finding an insertion point in a sorted list"', bisect_trace),
    ("dijkstra", "02_nonlinear/2.3.js", '    { t: "viz",\n      title: "The graph that breaks Dijkstra"', dijkstra_trace),
    ("kruskal", "02_nonlinear/2.7.js", '    { t: "code",\n      lang: "python",\n      title: "mst.py', kruskal_trace),
    ("edit-table", "03_recursion/3.3.js", '    { t: "viz",\n      title: "Edit distance, kitten to sitting"', edit_trace),
]


def main():
    for key, rel, anchor, make in TARGETS:
        path = LESSONS / rel
        src = path.read_text(encoding="utf8")
        src = re.sub(r"    /\* trace:" + re.escape(key) + r" .*?/\* end trace:" + re.escape(key) + r" \*/\n", "", src, flags=re.S)
        if src.count(anchor) != 1:
            raise SystemExit(f"{rel}: anchor for {key} found {src.count(anchor)} times")
        block = make()
        text = (f"    /* trace:{key} — generated by .build/dsa/add_traces.py; edit that script, not this block */\n"
                f"    {_js(block, 2)},\n"
                f"    /* end trace:{key} */\n")
        src = src.replace(anchor, text + anchor)
        path.write_text(src, encoding="utf8", newline="\n")
        print(f"{rel}: {key} trace, {len(block['frames'])} frames")


if __name__ == "__main__":
    main()
