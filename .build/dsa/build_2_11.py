"""Lesson 2.11 — Graph Structure: Bipartite, SCCs and Bridges."""
import math
import sys
from collections import deque
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lessonkit import (CALLOUT, H2, P, TABLE, TRACE, VIZ, code, emit, solution)

INF = math.inf

# ------------------------------------------------------------------ bipartite trace
BP_POS = {0: (60, 115), 1: (160, 45), 3: (160, 185), 2: (260, 115), 4: (370, 45), 5: (370, 185), 6: (470, 115)}
BP_EDGES = [(0, 1), (1, 2), (2, 3), (3, 0), (2, 4), (3, 5), (4, 6), (5, 6)]


def bipartite_frames():
    n = 7
    adj = {u: [] for u in range(n)}
    for u, v in BP_EDGES:
        adj[u].append(v); adj[v].append(u)
    for u in adj:
        adj[u].sort()
    colour = {}
    side = {0: "violet", 1: "teal"}
    fr = []

    def f(note, cur=None, edge=None, etone="accent", q=(), extra=None):
        nodes = {str(u): side[c] for u, c in colour.items()}
        if cur is not None:
            nodes[str(cur)] = "accent"
        if extra:
            nodes.update(extra)
        d = {"nodes": nodes, "labels": {str(u): "A" if c == 0 else "B" for u, c in colour.items()},
             "rows": [{"label": "queue", "items": list(q)}], "note": note}
        if edge:
            d["edges"] = {f"{edge[0]}-{edge[1]}": etone}
        return d

    colour[0] = 0
    q = deque([0])
    fr.append(f("Two-colour the graph by BFS. Start anywhere, here vertex 0, and put it on side A (violet). Every neighbour of an A vertex must be B (teal), every neighbour of a B vertex must be A. Breadth-first order spreads the colours one layer at a time.", q=q))
    while q:
        u = q.popleft()
        for v in adj[u]:
            if v not in colour:
                colour[v] = 1 - colour[u]
                q.append(v)
                fr.append(f(f"From {u} (side {'AB'[colour[u]]}): {v} is uncoloured, so it gets the other side, {'AB'[colour[v]]}, and joins the queue.", u, (u, v), "good", q))
            elif colour[v] == colour[u]:
                fr.append(f(f"From {u}: neighbour {v} is **already on side {'AB'[colour[u]]}, the same side as {u}**. An edge inside one side means no two-colouring exists: the graph is not bipartite. Following both BFS paths back to 0 gives the odd cycle 0–1–2–4–6–5–3–0, seven edges.", u, (u, v), "crit", q, {str(v): "crit", str(u): "crit"}))
                return fr
    return fr


# ------------------------------------------------------------------ tarjan SCC trace
SCC_POS = {0: (50, 60), 1: (150, 35), 2: (110, 160), 3: (250, 160), 4: (300, 45), 5: (370, 160), 6: (470, 160), 7: (470, 45)}
SCC_ADJ = {0: [1], 1: [2], 2: [0, 3], 3: [4], 4: [5, 7], 5: [3, 6], 6: [7], 7: []}
SCC_TONES = ["good", "violet", "teal", "warn"]


def tarjan_frames():
    disc, low, on, st, comp_of = {}, {}, set(), [], {}
    fr = []
    t = [0]
    comps = []

    def f(note, cur=None, edge=None, etone="accent"):
        nodes = {}
        for u in disc:
            nodes[str(u)] = SCC_TONES[comp_of[u]] if u in comp_of else "dim"
        for u in st:
            nodes[str(u)] = ""
        if cur is not None:
            nodes[str(cur)] = "accent"
        nodes = {k: v for k, v in nodes.items() if v}
        d = {"nodes": nodes, "labels": {str(u): f"{disc[u]}/{low[u]}" for u in disc},
             "rows": [{"label": "stack", "items": list(st)}], "note": note}
        if edge:
            d["edges"] = {f"{edge[0]}-{edge[1]}": etone}
        return d

    def dfs(u, parent=None):
        disc[u] = low[u] = t[0]; t[0] += 1
        st.append(u); on.add(u)
        fr.append(f(f"Visit {u}: discovery time {disc[u]}, and low starts equal to it (label d/low). Push {u} on the stack: it stays there until its component is complete." if parent is None and u == 0
                    else f"Visit {u}: d = {disc[u]}, low = {disc[u]}, pushed on the stack.", u, (parent, u) if parent is not None else None, "good"))
        for v in SCC_ADJ[u]:
            if v not in disc:
                dfs(v, u)
                old = low[u]
                low[u] = min(low[u], low[v])
                if low[u] < old:
                    fr.append(f(f"Back at {u} from {v}: {v} reaches back to time {low[v]}, so {u} can too. low[{u}] = min({old}, {low[v]}) = {low[u]}.", u, (u, v)))
            elif v in on:
                old = low[u]
                low[u] = min(low[u], disc[v])
                fr.append(f(f"Edge {u}→{v}: {v} is **on the stack**, so it is an ancestor still in progress and {u} can reach it. low[{u}] = min({old}, d[{v}] = {disc[v]}) = {low[u]}.", u, (u, v), "crit"))
            else:
                fr.append(f(f"Edge {u}→{v}: {v} is visited but **off the stack**, so its component is already finished. {v} cannot reach back to {u} (or it would still be on the stack), so the edge is ignored.", u, (u, v), "dim"))
        if low[u] == disc[u]:
            comp = []
            while True:
                w = st.pop(); on.discard(w); comp.append(w); comp_of[w] = len(comps)
                if w == u:
                    break
            comps.append(comp)
            fr.append(f(f"Finished {u} with low = d = {disc[u]}: nothing below {u} reaches above it, so {u} is the **root of a component**. Pop the stack down to {u}: {{{', '.join(map(str, sorted(comp)))}}} is strongly connected component #{len(comps)}.", u))

    dfs(0)
    fr.append(f("Done: four components, {7}, {6}, {3, 4, 5} and {0, 1, 2}, in the order Tarjan emits them. That order is a **reverse topological order** of the condensation: every edge between components points from a later one to an earlier one."))
    return fr


# ------------------------------------------------------------------ bridges trace
BR_POS = {0: (50, 50), 2: (50, 180), 1: (150, 115), 3: (260, 115), 4: (360, 50), 5: (360, 180), 6: (470, 50)}
BR_EDGES = [(0, 1), (1, 2), (2, 0), (1, 3), (3, 4), (4, 5), (5, 3), (4, 6)]


def bridge_frames():
    adj = {u: [] for u in range(7)}
    for i, (u, v) in enumerate(BR_EDGES):
        adj[u].append((v, i)); adj[v].append((u, i))
    disc, low = {}, {}
    bridges, aps = [], set()
    t = [0]
    fr = []

    def key(u, v):
        return f"{u}-{v}" if (u, v) in BR_EDGES else f"{v}-{u}"

    def f(note, cur=None, edge=None, etone="accent"):
        nodes = {str(u): "dim" for u in range(7) if u not in disc}
        for a in aps:
            nodes[str(a)] = "warn"
        if cur is not None:
            nodes[str(cur)] = "accent"
        edges = {key(*b): "crit" for b in bridges}
        if edge:
            edges[key(*edge)] = etone
        return {"nodes": nodes, "edges": edges, "labels": {str(u): f"{disc[u]}/{low[u]}" for u in disc}, "note": note}

    def dfs(u, pe):
        disc[u] = low[u] = t[0]; t[0] += 1
        fr.append(f(f"Visit {u}: d = {disc[u]}, low = {disc[u]}." + (" low[u] will become the earliest discovery time that u's subtree can reach using **one back edge**." if u == 0 else ""), u, BR_EDGES[pe] if pe is not None else None, "good"))
        for v, eid in adj[u]:
            if eid == pe:
                continue
            if v not in disc:
                dfs(v, eid)
                old = low[u]
                low[u] = min(low[u], low[v])
                msgs = [f"Back at {u} from {v}: low[{u}] = min({old}, low[{v}] = {low[v]}) = {low[u]}."]
                tone = "accent"
                if low[v] > disc[u]:
                    bridges.append((u, v)); tone = "crit"
                    msgs.append(f"low[{v}] = {low[v]} > d[{u}] = {disc[u]}: nothing under {v} reaches {u} or above except through this edge, so **{u}–{v} is a bridge**.")
                if pe is not None and low[v] >= disc[u]:
                    aps.add(u)
                    msgs.append(f"low[{v}] ≥ d[{u}]: removing {u} cuts {v}'s subtree off, so **{u} is an articulation point**.")
                fr.append(f(" ".join(msgs), u, (u, v), tone))
            elif disc[v] < disc[u]:
                old = low[u]
                low[u] = min(low[u], disc[v])
                fr.append(f(f"Back edge {u}–{v} to an earlier vertex: low[{u}] = min({old}, d[{v}] = {disc[v]}) = {low[u]}. The edge from the parent is skipped by its id, so it never counts as a back edge.", u, (u, v), "violet"))

    dfs(0, None)
    fr.append(f("Done. Red edges are the **bridges**, 1–3 and 4–6; amber vertices are the **articulation points**, 1, 3 and 4. The root, 0, has one DFS child, so it is not one: a root is an articulation point only if it has two or more children."))
    return fr


# ------------------------------------------------------------------ Floyd–Warshall trace
FW_EDGES = [(0, 1, 3), (0, 3, 7), (1, 0, 8), (1, 2, 2), (2, 0, 5), (2, 3, 1), (3, 0, 2)]


def floyd_frames():
    n = 4
    d = [[0 if i == j else INF for j in range(n)] for i in range(n)]
    for u, v, w in FW_EDGES:
        d[u][v] = w
    fr = [{"cells": [r[:] for r in d], "note": "The matrix starts as the edge weights: d[i][j] is the direct edge, ∞ if there is none, 0 on the diagonal. Read row i, column j as \"from i to j\". Now allow intermediate vertices one at a time."}]
    for k in range(n):
        improved = []
        for i in range(n):
            for j in range(n):
                if d[i][k] + d[k][j] < d[i][j]:
                    improved.append((i, j, d[i][j], d[i][k], d[k][j]))
        for i, j, old, a, b in improved:
            d[i][j] = a + b
        frm = [[k, j] for j in range(n)] + [[i, k] for i in range(n)]
        if improved:
            i, j, old, a, b = improved[0]
            ex = f"For example d[{i}][{j}]: going {i} → {k} → {j} costs {a} + {b} = {a + b}, less than {'∞' if old == INF else old}."
            msg = f"k = {k}: allow paths through vertex {k}. Every cell compares d[i][j] with d[i][{k}] + d[{k}][j], the highlighted row and column. {len(improved)} cell{'s' if len(improved) > 1 else ''} improve{'' if len(improved) > 1 else 's'} (green). {ex}"
        else:
            msg = f"k = {k}: no cell improves by going through {k}."
        fr.append({"cells": [r[:] for r in d], "from": frm, "good": [[i, j] for i, j, *_ in improved], "note": msg,
                   "vars": f"after k = {k}: paths may use vertices 0..{k} in the middle"})
    fr.append({"cells": [r[:] for r in d], "good": [[i, j] for i in range(n) for j in range(n)], "note": "After k = 3 every vertex has been allowed as an intermediate, so d[i][j] is the shortest distance between every pair. The diagonal is still 0, which means there is no negative cycle."})
    return fr


def floyd_svg():
    pos = {0: (90, 60), 1: (290, 60), 2: (290, 200), 3: (90, 200)}
    s = ['<svg viewBox="0 0 400 250" width="100%" style="max-width:420px" role="img" aria-label="A directed weighted graph on four vertices">',
         '<defs><marker id="fw211" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" style="fill:var(--line)"/></marker></defs>']
    for u, v, w in FW_EDGES:
        (x1, y1), (x2, y2) = pos[u], pos[v]
        dx, dy = x2 - x1, y2 - y1
        L = math.hypot(dx, dy)
        ux, uy = dx / L, dy / L
        px, py = -uy, ux                                      # perpendicular: opposite edges bend to opposite sides
        bend = 22
        sx, sy = x1 + ux * 22 + px * 8, y1 + uy * 22 + py * 8
        ex, ey = x2 - ux * 24 + px * 8, y2 - uy * 24 + py * 8
        cx, cy = (x1 + x2) / 2 + px * bend, (y1 + y2) / 2 + py * bend
        s.append(f'<path d="M{sx:.1f} {sy:.1f} Q{cx:.1f} {cy:.1f} {ex:.1f} {ey:.1f}" fill="none" style="stroke:var(--line)" stroke-width="1.5" marker-end="url(#fw211)"/>')
        lx, ly = (x1 + x2) / 2 + px * (bend + 6), (y1 + y2) / 2 + py * (bend + 6)
        s.append(f'<text x="{lx:.1f}" y="{ly + 4:.1f}" text-anchor="middle" class="s-mono" style="fill:var(--accent)">{w}</text>')
    for u, (x, y) in pos.items():
        s.append(f'<circle cx="{x}" cy="{y}" r="18" class="s-fill s-stroke" stroke-width="1.6"/>')
        s.append(f'<text x="{x}" y="{y + 5}" text-anchor="middle" class="s-label">{u}</text>')
    s.append("</svg>")
    return "\n".join(s)


def gnodes(pos):
    return [{"id": str(k), "x": x, "y": y} for k, (x, y) in sorted(pos.items())]


# ------------------------------------------------------------------ code blocks
BIPARTITE = code("bipartite.py — two-colour by BFS, or return an odd cycle as proof", '''
import itertools, random
from collections import deque

def two_colour(n, edges):
    """Return (True, colour) or (False, odd_cycle). O(V + E)."""
    adj = [[] for _ in range(n)]
    for u, v in edges:
        adj[u].append(v); adj[v].append(u)
    colour, parent = [-1] * n, [-1] * n
    for s in range(n):                                    # every component, not just vertex 0
        if colour[s] != -1:
            continue
        colour[s] = 0
        q = deque([s])
        while q:
            u = q.popleft()
            for v in adj[u]:
                if colour[v] == -1:
                    colour[v], parent[v] = 1 - colour[u], u
                    q.append(v)
                elif colour[v] == colour[u]:              # same side: build the odd cycle
                    up = lambda x: [x] + (up(parent[x]) if parent[x] != -1 else [])
                    pu, pv = up(u), up(v)                 # tree paths back to the BFS root
                    on_pu = set(pu)
                    lca = next(x for x in pv if x in on_pu)
                    return False, pu[:pu.index(lca) + 1] + pv[:pv.index(lca)][::-1]
    return True, colour

def brute(n, edges):
    return any(all(c[u] != c[v] for u, v in edges) for c in itertools.product((0, 1), repeat=n))

random.seed(1)
for _ in range(3000):
    n = random.randint(1, 9)
    edges = [(u, v) for u in range(n) for v in range(u + 1, n) if random.random() < 0.25]
    ok, res = two_colour(n, edges)
    assert ok == brute(n, edges)
    es = {frozenset(e) for e in edges}
    if ok:
        assert all(res[u] != res[v] for u, v in edges)
    else:                                                 # the witness really is an odd cycle
        cyc = res
        assert len(cyc) % 2 == 1 and len(set(cyc)) == len(cyc)
        assert all(frozenset((cyc[i], cyc[(i + 1) % len(cyc)])) in es for i in range(len(cyc)))
print("3,000 random graphs: verdict matches all 2^n colourings, every witness is a simple odd cycle")
print(two_colour(7, [(0, 1), (1, 2), (2, 3), (3, 0), (2, 4), (3, 5), (4, 6), (5, 6)]))
print(two_colour(4, [(0, 1), (1, 2), (2, 3), (3, 0)]))
''')

SCC = code("scc.py — Kosaraju and Tarjan, iterative, checked against mutual reachability", '''
import random, sys, time

def kosaraju(n, adj):
    order, seen = [], [False] * n
    for s in range(n):                                    # pass 1: record vertices by finish time
        if seen[s]: continue
        seen[s] = True
        stack = [(s, iter(adj[s]))]
        while stack:
            u, it = stack[-1]
            for v in it:
                if not seen[v]:
                    seen[v] = True
                    stack.append((v, iter(adj[v])))
                    break
            else:
                stack.pop(); order.append(u)
    radj = [[] for _ in range(n)]
    for u in range(n):
        for v in adj[u]:
            radj[v].append(u)
    comp, comps = [-1] * n, []
    for s in reversed(order):                             # pass 2: reversed graph, latest finisher first
        if comp[s] != -1: continue
        comp[s] = len(comps); members = [s]; stack = [s]
        while stack:
            u = stack.pop()
            for v in radj[u]:
                if comp[v] == -1:
                    comp[v] = comp[s]; members.append(v); stack.append(v)
        comps.append(members)
    return comps                                          # in topological order of the condensation

def tarjan(n, adj):
    index, low, on = [-1] * n, [0] * n, [False] * n
    stack, comps, t = [], [], 0
    for s in range(n):
        if index[s] != -1: continue
        work = [(s, 0)]
        while work:
            u, i = work[-1]
            if i == 0:
                index[u] = low[u] = t; t += 1
                stack.append(u); on[u] = True
            if i < len(adj[u]):
                work[-1] = (u, i + 1)
                v = adj[u][i]
                if index[v] == -1:
                    work.append((v, 0))
                elif on[v]:
                    low[u] = min(low[u], index[v])
            else:
                work.pop()
                if work:
                    p = work[-1][0]; low[p] = min(low[p], low[u])
                if low[u] == index[u]:
                    members = []
                    while True:
                        w = stack.pop(); on[w] = False; members.append(w)
                        if w == u: break
                    comps.append(members)
    return comps                                          # in reverse topological order

def reach(n, adj, s):
    seen, stack = {s}, [s]
    while stack:
        for v in adj[stack.pop()]:
            if v not in seen: seen.add(v); stack.append(v)
    return seen

def canon(comps):
    return sorted(sorted(c) for c in comps)

random.seed(2)
for _ in range(1500):
    n = random.randint(1, 12)
    adj = [[v for v in range(n) if random.random() < 0.18] for _ in range(n)]
    R = [reach(n, adj, s) for s in range(n)]
    truth = canon({frozenset(v for v in range(n) if v in R[u] and u in R[v]) for u in range(n)})
    k, t = kosaraju(n, adj), tarjan(n, adj)
    assert canon(k) == canon(t) == truth
    pos = {v: i for i, c in enumerate(k) for v in c}      # Kosaraju: every edge goes forward or stays
    assert all(pos[u] <= pos[v] for u in range(n) for v in adj[u])
    pos = {v: i for i, c in enumerate(t) for v in c}      # Tarjan: every edge goes backward or stays
    assert all(pos[u] >= pos[v] for u in range(n) for v in adj[u])
print("1,500 random digraphs: both agree with mutual reachability, and both orders are topological")

n = 200_000
adj = [[random.randrange(n) for _ in range(3)] for _ in range(n)]
for name, fn in (("kosaraju", kosaraju), ("tarjan", tarjan)):
    t0 = time.perf_counter(); comps = fn(n, adj); dt = time.perf_counter() - t0
    print(f"{name:<9} {n:,} vertices, {3 * n:,} edges: {dt * 1000:5.0f} ms, {len(comps):,} components, largest {max(map(len, comps)):,}")
print("recursion limit, for comparison:", sys.getrecursionlimit())
''')

BRIDGES = code("bridges.py — bridges and articulation points in one DFS, checked by deleting things", '''
import random

def bridges_and_cut_vertices(n, edges):
    adj = [[] for _ in range(n)]
    for i, (u, v) in enumerate(edges):
        adj[u].append((v, i)); adj[v].append((u, i))
    disc, low = [-1] * n, [0] * n
    bridges, cut, t = [], set(), 0
    for s in range(n):
        if disc[s] != -1: continue
        disc[s] = low[s] = t; t += 1
        root_children = 0
        stack = [(s, -1, 0)]                              # vertex, id of the edge we came in by, next neighbour
        while stack:
            u, pe, i = stack[-1]
            if i < len(adj[u]):
                stack[-1] = (u, pe, i + 1)
                v, eid = adj[u][i]
                if eid == pe:                             # skip the edge we arrived on, by id, not by vertex
                    continue
                if disc[v] == -1:
                    disc[v] = low[v] = t; t += 1
                    root_children += u == s
                    stack.append((v, eid, 0))
                else:
                    low[u] = min(low[u], disc[v])         # back edge
            else:
                stack.pop()
                if stack:
                    p = stack[-1][0]
                    low[p] = min(low[p], low[u])
                    if low[u] > disc[p]:
                        bridges.append(pe)                # the id of the edge into u
                    if p != s and low[u] >= disc[p]:
                        cut.add(p)
        if root_children > 1:
            cut.add(s)
    return sorted(bridges), cut                           # bridge edge ids, cut vertices

def components(n, edges, gone_vertex=None):
    parent = list(range(n))
    def find(x):
        while parent[x] != x: parent[x] = parent[parent[x]]; x = parent[x]
        return x
    for u, v in edges:
        if gone_vertex not in (u, v): parent[find(u)] = find(v)
    return len({find(x) for x in range(n) if x != gone_vertex})

random.seed(3)
for _ in range(2000):
    n = random.randint(1, 10)
    edges = [(random.randrange(n), random.randrange(n)) for _ in range(random.randint(0, 14))]
    edges = [e for e in edges if e[0] != e[1]]            # parallel edges allowed, self-loops dropped
    br, cut = bridges_and_cut_vertices(n, edges)
    base = components(n, edges)
    want_br = sorted(i for i in range(len(edges)) if components(n, edges[:i] + edges[i + 1:]) > base)
    assert br == want_br
    want_cut = {x for x in range(n) if components(n, edges, x) > base - (1 if all(x not in e for e in edges) else 0)}
    assert cut == want_cut, (n, edges, cut, want_cut)
print("2,000 random multigraphs: bridges and cut vertices match brute-force deletion")
edges = [(0, 1), (1, 2), (2, 0), (1, 3), (3, 4), (4, 5), (5, 3), (4, 6)]
br, cut = bridges_and_cut_vertices(7, edges)
print("bridges:", [edges[i] for i in br], " articulation points:", sorted(cut))
print("a doubled edge is not a bridge:", bridges_and_cut_vertices(2, [(0, 1), (0, 1)]))
''')

BRIDGE_BUG = code("parent_bug.py — skipping the parent vertex instead of the parent edge", '''
def bridges_skip_parent_vertex(n, edges):
    adj = [[] for _ in range(n)]
    for u, v in edges:
        adj[u].append(v); adj[v].append(u)
    disc, low, out, t = [-1] * n, [0] * n, [], [0]
    def dfs(u, parent):
        disc[u] = low[u] = t[0]; t[0] += 1
        for v in adj[u]:
            if v == parent:                               # the bug: also skips a second, parallel edge
                continue
            if disc[v] == -1:
                dfs(v, u)
                low[u] = min(low[u], low[v])
                if low[v] > disc[u]:
                    out.append((u, v))
            else:
                low[u] = min(low[u], disc[v])
    for s in range(n):
        if disc[s] == -1:
            dfs(s, -1)
    return out

print("two cables between the same routers:", bridges_skip_parent_vertex(2, [(0, 1), (0, 1)]))
''')

FLOYD = code("floyd.py — all-pairs shortest paths, paths, and negative cycles", '''
import heapq, random, time
INF = float("inf")

def floyd_warshall(n, edges):
    d = [[0 if i == j else INF for j in range(n)] for i in range(n)]
    nxt = [[j if i == j else None for j in range(n)] for i in range(n)]
    for u, v, w in edges:
        if w < d[u][v]:                                   # keep the cheapest of parallel edges
            d[u][v], nxt[u][v] = w, v
    for k in range(n):
        dk = d[k]
        for i in range(n):
            dik = d[i][k]
            if dik == INF:
                continue
            di, ni = d[i], nxt[i]
            for j in range(n):
                if dik + dk[j] < di[j]:
                    di[j] = dik + dk[j]
                    ni[j] = ni[k]                         # first step towards j is the first step towards k
    neg = any(d[i][i] < 0 for i in range(n))
    return d, nxt, neg

def path(nxt, i, j):
    if nxt[i][j] is None: return None
    p = [i]
    while i != j:
        i = nxt[i][j]; p.append(i)
    return p

def bellman_ford(n, edges, s):
    d = [INF] * n; d[s] = 0
    for _ in range(n - 1):
        for u, v, w in edges:
            if d[u] + w < d[v]: d[v] = d[u] + w
    return d

random.seed(4)
for _ in range(400):
    n = random.randint(1, 8)
    pot = [random.randint(0, 10) for _ in range(n)]       # w = base + pot[u] - pot[v]: negative edges,
    edges = [(u, v, random.randint(0, 9) + pot[u] - pot[v])   # but every cycle has weight >= 0
             for u in range(n) for v in range(n) if u != v and random.random() < 0.35]
    d, nxt, neg = floyd_warshall(n, edges)
    assert not neg
    w = {}
    for u, v, c in edges: w[u, v] = min(c, w.get((u, v), INF))
    for s in range(n):
        assert d[s] == bellman_ford(n, edges, s)
        for t in range(n):
            p = path(nxt, s, t)
            assert (p is None) == (d[s][t] == INF)
            if p: assert sum(w[a, b] for a, b in zip(p, p[1:])) == d[s][t]
print("400 random graphs with negative edges: every row matches Bellman-Ford, every path sums to its distance")
d, nxt, neg = floyd_warshall(3, [(0, 1, 1), (1, 2, -2), (2, 0, 0)])
print("cycle 0→1→2→0 of weight -1: negative cycle detected =", neg, " diagonal =", [d[i][i] for i in range(3)])

for n in (100, 200, 400):
    edges = [(u, v, random.randint(1, 100)) for u in range(n) for v in range(n) if u != v and random.random() < 0.1]
    t = time.perf_counter(); floyd_warshall(n, edges); dt = time.perf_counter() - t
    print(f"V = {n}: {dt * 1000:6.0f} ms   (V³ = {n ** 3:,})")
''')

CONDENSE_SOL = solution("make_strongly_connected.py", '''
import itertools, random

def tarjan(n, adj):
    index, low, on = [-1] * n, [0] * n, [False] * n
    stack, comp, t, c = [], [-1] * n, 0, 0
    for s in range(n):
        if index[s] != -1: continue
        work = [(s, 0)]
        while work:
            u, i = work[-1]
            if i == 0:
                index[u] = low[u] = t; t += 1; stack.append(u); on[u] = True
            if i < len(adj[u]):
                work[-1] = (u, i + 1); v = adj[u][i]
                if index[v] == -1: work.append((v, 0))
                elif on[v]: low[u] = min(low[u], index[v])
            else:
                work.pop()
                if work: low[work[-1][0]] = min(low[work[-1][0]], low[u])
                if low[u] == index[u]:
                    while True:
                        w = stack.pop(); on[w] = False; comp[w] = c
                        if w == u: break
                    c += 1
    return comp, c

def edges_to_add(n, edges):
    """Fewest directed edges whose addition makes the graph strongly connected."""
    adj = [[] for _ in range(n)]
    for u, v in edges: adj[u].append(v)
    comp, c = tarjan(n, adj)
    if c == 1:
        return 0
    has_in, has_out = [False] * c, [False] * c
    for u, v in edges:
        if comp[u] != comp[v]:
            has_out[comp[u]] = has_in[comp[v]] = True
    sources = sum(not x for x in has_in)                  # components nothing enters
    sinks = sum(not x for x in has_out)                   # components nothing leaves
    return max(sources, sinks)

def strongly_connected(n, edges):
    adj = [[] for _ in range(n)]
    for u, v in edges: adj[u].append(v)
    return tarjan(n, adj)[1] == 1

def brute(n, edges):
    missing = [(u, v) for u in range(n) for v in range(n) if u != v and (u, v) not in set(edges)]
    for k in range(len(missing) + 1):
        if any(strongly_connected(n, edges + list(extra)) for extra in itertools.combinations(missing, k)):
            return k

random.seed(6)
for _ in range(250):
    n = random.randint(1, 5)
    edges = [(u, v) for u in range(n) for v in range(n) if u != v and random.random() < 0.3]
    assert edges_to_add(n, edges) == brute(n, edges), (n, edges)
print("250 random digraphs on up to 5 vertices: the formula matches exhaustive search")
print("a chain 0→1→2→3 needs", edges_to_add(4, [(0, 1), (1, 2), (2, 3)]))
print("a star out of 0 to 1..4 needs", edges_to_add(5, [(0, v) for v in range(1, 5)]))
print("no edges at all, 4 vertices, needs", edges_to_add(4, []))
''', [
    P("Collapse each strongly connected component to one node. Inside a component every vertex already reaches every other, so the question is only about the **condensation**, which is a DAG. In a DAG with more than one node, every **source** (a component nothing enters) needs at least one new incoming edge, and every **sink** (a component nothing leaves) needs at least one new outgoing edge. One added edge can serve one sink and one source at once, so at least max(sources, sinks) edges are needed."),
    P("That bound is also achievable: link the sinks to the sources in a ring, pairing them up and attaching the leftovers. The proof that the ring connects everything is fiddly, which is why the test matters: exhaustive search over every set of added edges agrees with the formula on 250 random graphs. The special case is a graph that is already one component: it needs 0, not max(1, 1) = 1."),
    P("Cost: one Tarjan pass and one scan of the edges, O(V + E). Isolated vertices are their own source and sink at once, which is why four vertices with no edges need four new edges, a ring through all of them."),
])

lesson = {
    "id": "2.11",
    "lede": "Lesson 2.1 used BFS and DFS to answer \"what can I reach?\". The same traversals reveal much more about a graph's shape if you record a little extra as you go: a colour, a discovery time, the earliest ancestor a subtree can reach. This lesson uses that extra information to answer four structural questions in linear time: can the vertices be split into two sides with every edge crossing (**bipartite**)? Which groups of vertices can all reach each other (**strongly connected components**)? Which single edge or vertex would disconnect the network if it failed (**bridges** and **articulation points**)? And then, a change of technique: the shortest distance between **every pair** of vertices, with Floyd–Warshall.",
    "objectives": [
        "Test a graph for bipartiteness by BFS two-colouring, and return an odd cycle as proof when it fails",
        "Find strongly connected components with Kosaraju's and Tarjan's algorithms, and use the condensation DAG",
        "Find bridges and articulation points with discovery times and low-links in one DFS",
        "Compute all-pairs shortest paths with Floyd–Warshall, reconstruct paths and detect negative cycles",
        "Choose between these algorithms, and the single-source ones of Lesson 2.3, from a problem's wording",
    ],
    "prerequisites": ["2.1", "2.3", "2.5"],
    "blocks": [
        H2("01", "bipartite", "Two sides, every edge crossing", "BFS two-colouring and the odd-cycle certificate"),
        P("A graph is **bipartite** if its vertices can be split into two sides so that every edge joins one side to the other: people and the jobs they can do, students and courses, a chessboard's squares under knight moves. The test is to try it: colour a vertex A, every neighbour B, every neighbour of those A, and so on. If some edge ever joins two vertices of the same colour, no split exists."),
        P("Why is that conclusive, and not just bad luck with the starting colour? Because the colouring is forced: once one vertex is chosen, each colour follows from the previous one. And there is a clean characterisation: **a graph is bipartite exactly when it has no cycle of odd length**. Going round an odd cycle flips the colour an odd number of times, so you would arrive back at the start with the wrong colour. When the BFS finds a conflict, the two BFS paths back to their common ancestor plus the conflicting edge form exactly such an odd cycle, a certificate you can show to anyone."),
        TRACE("graph", "BFS two-colouring that finds an odd cycle",
              "Violet is side A and teal side B; the label under each vertex repeats its side. The current vertex is blue, and the edge being examined is green for a new colouring or red for a conflict. The square 0–1–2–3 is fine, since it has four edges, but the loop 2–4–6–5–3–2 has five.",
              bipartite_frames(), nodes=gnodes(BP_POS), edges=[[str(u), str(v)] for u, v in BP_EDGES], width=520, height=220),
        BIPARTITE,
        P("The test compares the verdict with every one of the 2ⁿ possible colourings, and checks that each witness is a genuine simple cycle of odd length whose edges all exist. The outer loop over every start vertex matters: a graph can have several components, and checking only the one containing vertex 0 is a common bug. In interviews this appears as \"Is Graph Bipartite?\" and \"Possible Bipartition\" (LeetCode 785 and 886); a DFS or a union-find version works equally well."),

        H2("02", "scc", "Strongly connected components", "Who can reach whom, and back"),
        P("In a directed graph, u and v are **strongly connected** if each can reach the other. That relation splits the vertices into components, and collapsing each component to a single node always leaves a **DAG**, the **condensation**: if two components could reach each other they would be one component. Many directed-graph problems become easy on the condensation: dependency cycles in a build, groups of mutually linked web pages, 2-SAT, or the fewest edges that make a network strongly connected (this lesson's exercise)."),
        P("**Kosaraju's algorithm** uses two DFS passes. The first records vertices in order of finishing time. The second runs on the **reversed** graph, starting from the vertex that finished last: it can only reach vertices of that vertex's own component, because the edges that left the component now point the wrong way. Each DFS of the second pass collects exactly one component."),
        P("**Tarjan's algorithm** finds them in a single pass. Each vertex gets a discovery time d, and a **low-link**: the smallest discovery time reachable from its DFS subtree, using tree edges and edges to vertices still on a stack. When a vertex finishes with low = d, nothing beneath it reaches higher, so it is the root of a component, and the component is everything on the stack above it."),
        TRACE("graph", "Tarjan's algorithm on eight vertices",
              "Each label is d/low. Grey vertices are not yet visited; uncoloured ones are on the stack; finished components take a colour each. A red edge points to a vertex on the stack and lowers low; a grey edge points into a finished component and is ignored.",
              tarjan_frames(), nodes=gnodes(SCC_POS), edges=[[str(u), str(v)] for u in SCC_ADJ for v in SCC_ADJ[u]], directed=True, width=520, height=215),
        SCC,
        P("Both versions are iterative. On the 200,000-vertex random graph, the DFS paths run far deeper than the default recursion limit of 1,000, and raising the limit only moves the crash from a `RecursionError` to the interpreter's C stack. Both are O(V + E); Kosaraju's needs the reversed graph, so about twice the memory, while Tarjan's makes one pass. The test checks a second property worth knowing: Kosaraju emits components in topological order of the condensation and Tarjan in reverse, so you get the DAG order for free."),
        CALLOUT("trap", "Updating low from a finished component",
                "In Tarjan's algorithm, an edge to a vertex that is already visited lowers low only if that vertex is **still on the stack**. If it is off the stack, its component is complete and cannot reach back, so the edge is a cross edge between components. Taking min(low[u], d[v]) for every visited v merges separate components. The randomised check against mutual reachability catches this at once; small hand-made examples often do not, because they rarely contain a cross edge."),

        H2("03", "bridges", "Bridges and articulation points", "Which single failure disconnects the network"),
        P("In an undirected graph, a **bridge** is an edge whose removal disconnects the graph, and an **articulation point** (cut vertex) is a vertex whose removal does. They are the single points of failure in a network of servers, roads or power lines. The brute-force approach deletes each edge or vertex and recounts components, which is O(E·(V + E)). One DFS with low-links does it in O(V + E)."),
        P("Run a DFS, record discovery times, and let low[u] be the smallest discovery time that u's subtree reaches with at most one **back edge**. For a tree edge from parent p to child c: if low[c] > d[p], nothing under c reaches p or above except through the edge itself, so **p–c is a bridge**. If low[c] ≥ d[p], removing p separates c's subtree, so **p is an articulation point**, except that the DFS root has nothing above it and is one only if it has two or more DFS children."),
        TRACE("graph", "Low-links finding two bridges and three articulation points",
              "Labels are d/low. Violet edges are back edges, which lower low; red edges are confirmed bridges, and amber vertices are confirmed articulation points. Two triangles joined by single edges is the shape to remember: everything inside a cycle is safe, and everything that is not on any cycle is a bridge.",
              bridge_frames(), nodes=gnodes(BR_POS), edges=[[str(u), str(v)] for u, v in BR_EDGES], width=520, height=215),
        BRIDGES,
        P("The test generates random **multigraphs**, with repeated edges, and compares against brute-force deletion. That is where the classic bug lives: skipping the edge back to the parent by checking the parent's vertex number also skips a second, parallel edge to the parent, which is a real alternative route."),
        BRIDGE_BUG,
        P("Two cables between the same two routers are redundant, but the vertex-skipping version reports the pair as a bridge. Skipping by **edge id** treats each cable separately: one is the way in, and the other is a back edge that keeps low small. LeetCode's \"Critical Connections in a Network\" (1192) has no parallel edges, so both versions pass it, which is how the bug survives into production code."),

        H2("04", "allpairs", "All-pairs shortest paths: Floyd–Warshall", "Dynamic programming over intermediate vertices"),
        P("Lesson 2.3's algorithms answer shortest paths from **one** source. When you need the distance between every pair, for example a routing table or a distance matrix for clustering, **Floyd–Warshall** is the simplest correct answer. It is dynamic programming: let d_k[i][j] be the shortest path from i to j whose intermediate vertices all come from {0, …, k}. Either the best such path avoids k, or it goes i → k → j, with each half using only vertices below k."),
        {"t": "math", "tex": r"d_k[i][j] = \min\bigl(d_{k-1}[i][j],\; d_{k-1}[i][k] + d_{k-1}[k][j]\bigr)"},
        P("The table can be updated in place, because row k and column k do not change during round k (d[k][k] is 0, so d[k][j] cannot improve through k). That gives three nested loops with k **outermost**, O(V³) time and O(V²) space. Negative edges are fine. A negative cycle shows up as a negative entry on the diagonal: a path from i back to i of negative weight."),
        VIZ("The graph for the trace below",
            "Seven directed edges with their weights. Some shortest paths take a detour: the direct edge 0 → 3 costs 7, but 0 → 1 → 2 → 3 costs 3 + 2 + 1 = 6. And 1 → 0 costs 8 directly but 5 through 2 and 3.",
            floyd_svg()),
        TRACE("grid", "Floyd–Warshall: one round per intermediate vertex",
              "Rows are the source and columns the destination. In round k the highlighted row k and column k are the only values each cell reads. A green cell improved in that round by routing through k.",
              floyd_frames(), rowLabels=["from 0", "from 1", "from 2", "from 3"], colLabels=["to 0", "to 1", "to 2", "to 3"]),
        FLOYD,
        P("The test builds graphs with negative edges but no negative cycles (each edge weight is a non-negative base plus a potential difference, so every cycle's potentials cancel), compares every row with Bellman–Ford, and checks that every reconstructed path sums to its distance. Path reconstruction keeps `nxt[i][j]`, the first step from i towards j; when routing through k improves i → j, the first step becomes the first step towards k."),
        P("The timings follow V³: doubling V multiplies the time by 6 to 8 (the ideal is 8, and the `INF` row skip helps small graphs), so pure Python manages a few hundred vertices in seconds. Beyond that, either vectorise with NumPy (one `np.minimum` over a whole row per (k, i), a large constant-factor win), or, for sparse graphs with non-negative weights, run Dijkstra from every vertex: O(V·(V + E) log V), much less than V³ when E is close to V."),
        TABLE(["Question", "Algorithm", "Time", "Notes"], [
            ["Can the vertices be split into two sides?", "BFS/DFS two-colouring", "O(V + E)", "Fails exactly when there is an odd cycle; return it as proof"],
            ["Which vertices reach each other (directed)?", "Tarjan or Kosaraju", "O(V + E)", "Condensation is a DAG; Tarjan gives reverse topological order"],
            ["Single edge or vertex whose failure disconnects?", "Low-link DFS", "O(V + E)", "Skip the parent edge by id; root is special"],
            ["Shortest paths from one source, non-negative weights", "Dijkstra (Lesson 2.3)", "O((V + E) log V)", "The default"],
            ["One source, negative weights", "Bellman–Ford (Lesson 2.3)", "O(V·E)", "Detects reachable negative cycles"],
            ["Every pair, dense or small graph", "Floyd–Warshall", "O(V³)", "Simple, handles negative edges, V up to a few hundred in Python"],
            ["Every pair, large sparse graph", "Dijkstra from every vertex", "O(V·(V + E) log V)", "Johnson's reweighting first if some weights are negative"],
        ]),

        {"t": "exercise", "kind": "Challenge", "title": "Fewest edges to make a network strongly connected", "difficulty": "advanced", "minutes": 35,
         "body": [P("You are given a directed graph of n services and the one-way links between them. Every service must be able to reach every other. Return the smallest number of new one-way links that achieves this. Aim for O(V + E).")],
         "requirements": [
             "Return 0 for a graph that is already strongly connected, including a single vertex",
             "Handle isolated vertices and graphs with several separate pieces",
             "O(V + E) time using strongly connected components",
             "Checked against an exhaustive search over added edges on small random graphs",
         ],
         "hint": "Collapse each strongly connected component to one node to get a DAG. Count the components that have no incoming edge from another component, and those with no outgoing edge. How many new edges does each kind need, and can one edge help both?",
         "solution": CONDENSE_SOL},

        CALLOUT("scenario", "Incident: the build that only said \"cycle detected\"",
                "**Symptom.** A monorepo of 1,400 packages started failing to build with the message \"dependency cycle detected\" and nothing else. Engineers spent a day bisecting commits to find which packages were involved.",
                "**Mechanism.** The build tool used a three-colour DFS for topological sorting (Lesson 2.5), which stops at the first back edge and knows only that a cycle exists. The real problem was that two refactors, merged the same morning, had together tied seven packages into one strongly connected component through three different import chains.",
                "**Fix.** The tool now runs Tarjan's algorithm before sorting, and reports every component larger than one package with its members and the edges inside it. The same pass gives the build order for free: Tarjan emits components in reverse topological order, so the condensation needs no separate sort. The next accidental cycle was diagnosed from the error message in minutes."),
    ],
    "takeaways": [
        "A graph is **bipartite iff it has no odd cycle**. BFS two-colouring decides it in O(V + E), and a conflict gives an odd cycle as proof.",
        "Loop over **every start vertex**: graphs can have several components, and checking one is a common bug.",
        "**Strongly connected components** partition a directed graph; collapsing them gives the **condensation**, which is always a DAG.",
        "**Kosaraju**: DFS for finish order, then DFS on the reversed graph in reverse finish order. **Tarjan**: one DFS with low-links and a stack.",
        "In Tarjan, update low from a visited vertex **only if it is still on the stack**.",
        "**Bridge**: low[child] > d[parent]. **Articulation point**: low[child] ≥ d[parent], and the root only with two or more DFS children.",
        "Skip the parent **edge by id**, not the parent vertex, or parallel edges are reported as bridges.",
        "**Floyd–Warshall** is DP over intermediate vertices with **k outermost**: O(V³) time, O(V²) space, negative edges allowed.",
        "A **negative diagonal entry** after Floyd–Warshall means a negative cycle.",
        "Graph DFS in Python must be **iterative** for large inputs: real graphs are far deeper than the recursion limit.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "BFS two-colouring finds an edge whose endpoints have the same colour. What can you conclude?",
         "options": ["The graph contains an odd cycle, so it is not bipartite",
                     "You picked the wrong colour for the start vertex and should retry with the other one",
                     "The graph is bipartite, but BFS cannot find the split; DFS would",
                     "The graph is disconnected"], "answer": 0,
         "why": "Each colour is forced by the one before it, so a conflict is not bad luck: the two BFS paths and the edge form an odd cycle, and no graph with an odd cycle is bipartite. Swapping the start colour swaps every colour and changes nothing; DFS would find the same conflict; connectivity is unrelated."},
        {"stem": "In Tarjan's algorithm, u has an edge to v, which is already visited but no longer on the stack. What should happen?",
         "options": ["Ignore the edge, because v's component is already complete",
                     "Set low[u] = min(low[u], d[v]), exactly as for any other visited vertex",
                     "Set low[u] = min(low[u], low[v]), as if v were a child",
                     "Merge u's component with v's, since there is an edge between them"], "answer": 0,
         "why": "A vertex leaves the stack only when its component is finished, and a finished component cannot reach u (or u would be in it). The edge is a cross edge between components, so it must not lower low[u]; doing so merges separate components. One edge is never enough to merge components: that needs a path back."},
        {"stem": "In a low-link DFS, parent p has child c with low[c] = d[p]. Which statement is true?",
         "options": ["p is a cut vertex (unless it is the root); p–c is not a bridge",
                     "p–c is a bridge, and p is also an articulation point of the graph",
                     "p–c is a bridge, but p is not an articulation point of the graph",
                     "Neither of them, because the subtree of c reaches back to p itself"], "answer": 0,
         "why": "low[c] = d[p] means c's subtree reaches p by another route, so removing the edge p–c leaves them connected (a bridge needs low[c] > d[p]). But it reaches no higher than p, so removing p cuts the subtree off: low[c] ≥ d[p] makes p a cut vertex, with the root as the exception."},
        {"stem": "Why must k be the outermost loop in Floyd–Warshall?",
         "options": ["Round k needs every pair's best path through 0..k−1 to be final first",
                     "Because the matrix is stored by rows, and an outer k makes the memory access faster",
                     "It does not matter; any loop order gives the same result",
                     "So that negative cycles are detected before they are used"], "answer": 0,
         "why": "The recurrence builds d_k from d_(k−1): every entry must already account for intermediates 0..k−1 before k is allowed. With i or j outermost, some entries are combined before their inputs are final, and the result can be wrong. Cache behaviour is a separate matter, and negative-cycle detection happens afterwards, on the diagonal."},
    ]},
    "interview": {"title": "In an interview", "sub": "Name the structural property first, then the traversal that reveals it.", "questions": [
        {"level": "core", "q": "Given n people and a list of pairs who dislike each other, can you split everyone into two groups with no dislikes inside a group?",
         "strong": "A strong answer recognises bipartiteness, handles every component, and states O(V + E).",
         "answer": [P("This is bipartiteness: people are vertices, dislikes are edges, and the groups are the two sides. I run BFS from every uncoloured person, colour them A, colour neighbours the opposite of the current vertex, and fail as soon as an edge joins two vertices of the same colour. The outer loop covers disconnected groups. It is O(V + E) time and O(V) space. If asked why the failure is final, a conflict reveals an odd cycle of dislikes, and an odd cycle cannot be split. Union-find also works: union each person's enemies together and check that no one is in the same set as an enemy.")]},
        {"level": "core", "q": "Find all critical connections in a network of servers.",
         "strong": "A strong answer uses low-links, states the bridge condition, skips the parent by edge id, and makes the DFS iterative.",
         "answer": [P("A critical connection is a bridge. I do one DFS recording discovery time d and low, the earliest discovery time reachable from a vertex's subtree using one back edge. After finishing child c of p, I set low[p] = min(low[p], low[c]), and if low[c] > d[p] the edge p–c is a bridge. Back edges update low[u] with d[v]. I skip only the specific edge I came in on, by id, so parallel cables are not reported as critical. It is O(V + E). With 10⁵ servers I write the DFS iteratively, with an explicit stack of (vertex, incoming edge id, next neighbour index).")]},
        {"level": "advanced", "q": "When would you use Floyd–Warshall rather than running Dijkstra from every vertex?",
         "strong": "A strong answer compares V³ with V·E log V, mentions negative edges and Johnson's algorithm, and is honest about constant factors.",
         "answer": [P("Floyd–Warshall is O(V³) regardless of edges, is ten lines long, handles negative edges, and detects negative cycles on the diagonal. Dijkstra from every vertex costs O(V·(V + E) log V): better for sparse graphs, worse for dense ones, where E is close to V² and it becomes V³ log V. Dijkstra also requires non-negative weights; with negative edges, Johnson's algorithm runs Bellman–Ford once to compute potentials, reweights every edge to be non-negative, then runs Dijkstra from every vertex. So for a small or dense graph, or a quick answer to a few hundred vertices, Floyd–Warshall; for a large sparse road network, repeated Dijkstra, or better, precomputation such as contraction hierarchies.")]},
    ]},
}

emit(lesson, "courses/dsa/lessons/02_nonlinear/2.11.js", "Graph Structure: Bipartite, SCCs and Bridges")
