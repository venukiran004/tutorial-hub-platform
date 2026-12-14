"""Lesson 4.5 — Network Flow and Bipartite Matching."""
import sys
from collections import deque
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lessonkit import (CALLOUT, H2, P, TABLE, TRACE, code, emit, solution)

POS = {"s": (40, 135), "a": (170, 50), "c": (170, 220), "b": (290, 135), "d": (370, 40), "t": (480, 135)}
EDGES = [("s", "a", 3), ("s", "c", 2), ("a", "b", 2), ("a", "d", 2), ("c", "b", 2), ("b", "t", 3), ("d", "t", 2)]


def ek_frames():
    cap = {(u, v): c for u, v, c in EDGES}
    flow = {(u, v): 0 for u, v, _ in EDGES}
    adj = {}
    for u, v, _ in EDGES:
        adj.setdefault(u, []).append(v)
    for u, v, _ in EDGES:                                     # reverse residual edges come after forward ones
        adj.setdefault(v, []).append(u)

    def residual(u, v):
        if (u, v) in cap:
            return cap[u, v] - flow[u, v]
        return flow.get((v, u), 0)

    def labels():
        return {f"{u}-{v}": f"{flow[u, v]}/{c}" for u, v, c in EDGES}

    total = 0
    fr = [{"edgeLabels": labels(), "nodes": {"s": "accent", "t": "accent"},
           "note": "Each edge is labelled flow/capacity. Flow must respect every capacity, and at every vertex except s and t, flow in equals flow out. Edmonds–Karp repeats one step: find a **shortest** path from s to t in the residual graph by BFS, and push as much as its tightest edge allows.",
           "vars": "total flow = 0"}]
    while True:
        prev = {"s": None}
        q = deque(["s"])
        while q and "t" not in prev:
            u = q.popleft()
            for v in adj.get(u, []):
                if v not in prev and residual(u, v) > 0:
                    prev[v] = u
                    q.append(v)
        if "t" not in prev:
            break
        path = ["t"]
        while path[-1] != "s":
            path.append(prev[path[-1]])
        path.reverse()
        hops = list(zip(path, path[1:]))
        b = min(residual(u, v) for u, v in hops)
        edges, back = {}, []
        for u, v in hops:
            if (u, v) in cap:
                edges[f"{u}-{v}"] = "accent"
            else:
                edges[f"{v}-{u}"] = "warn"
                back.append((v, u))
        parts = ", ".join(f"{u}→{v} has {residual(u, v)}" for u, v in hops)
        note = f"BFS finds the path {' → '.join(path)}, {len(hops)} edges. Residual capacities: {parts}, so the bottleneck is **{b}**."
        if back:
            (x, y), = back
            note += f" The step {y} → {x} runs **against** the edge {x}→{y} (amber): it cancels {b} unit{'s' if b > 1 else ''} of flow that earlier went {x}→{y}, rerouting it {x}→d→t, which frees room on {y}→t."
        fr.append({"edgeLabels": labels(), "edges": edges, "nodes": {v: "accent" for v in path}, "note": note, "vars": f"total flow = {total}"})
        for u, v in hops:
            if (u, v) in cap:
                flow[u, v] += b
            else:
                flow[v, u] -= b
        total += b
        sat = [f"{u}→{v}" for u, v in hops if (u, v) in cap and flow[u, v] == cap[u, v]]
        fr.append({"edgeLabels": labels(), "edges": {f"{u}-{v}": "good" for u, v in hops if (u, v) in cap} | {f"{v}-{u}": "warn" for u, v in hops if (u, v) not in cap},
                   "note": f"Push {b} along the path: flow rises on forward edges" + (" and falls on the reversed one" if back else "") + f". Total flow is now {total}." + (f" Saturated: {', '.join(sat)}." if sat else ""),
                   "vars": f"total flow = {total}"})
    reach = {"s"}
    q = deque(["s"])
    while q:
        u = q.popleft()
        for v in adj.get(u, []):
            if v not in reach and residual(u, v) > 0:
                reach.add(v); q.append(v)
    cut = [(u, v) for u, v, _ in EDGES if u in reach and v not in reach]
    fr.append({"edgeLabels": labels(), "nodes": {v: ("good" if v in reach else "dim") for v in POS},
               "edges": {f"{u}-{v}": "crit" for u, v in cut},
               "note": f"BFS can no longer reach t, so the flow is maximum: **{total}**. The vertices BFS can still reach, {{{', '.join(sorted(reach))}}}, form one side of a **minimum cut**. The edges leaving that side ({', '.join(f'{u}→{v}' for u, v in cut)}) are all saturated, and their capacities sum to {sum(c for u, v, c in EDGES if (u, v) in cut)}, exactly the flow. No cut can be smaller than a flow, so both are optimal.",
               "vars": f"max flow = min cut = {total}"})
    return fr


FLOW = code("maxflow.py — Edmonds–Karp with residual edges, min cut, and the max-flow min-cut check", '''
import itertools, random

class MaxFlow:
    """Edges are stored in pairs: edge e and its reverse e ^ 1 share one residual capacity budget."""
    def __init__(self, n):
        self.n, self.adj, self.to, self.cap = n, [[] for _ in range(n)], [], []

    def add_edge(self, u, v, c):
        self.adj[u].append(len(self.to)); self.to.append(v); self.cap.append(c)
        self.adj[v].append(len(self.to)); self.to.append(u); self.cap.append(0)

    def max_flow(self, s, t):
        flow = self.augmentations = 0
        while True:
            prev = [-1] * self.n                          # the edge used to reach each vertex
            prev[s] = -2
            q = [s]
            for u in q:                                   # BFS: shortest augmenting path
                for e in self.adj[u]:
                    v = self.to[e]
                    if self.cap[e] > 0 and prev[v] == -1:
                        prev[v] = e; q.append(v)
                if prev[t] != -1:
                    break
            if prev[t] == -1:
                return flow
            b, v = float("inf"), t
            while v != s:                                 # bottleneck along the path
                e = prev[v]; b = min(b, self.cap[e]); v = self.to[e ^ 1]
            v = t
            while v != s:                                 # push: forward loses, reverse gains
                e = prev[v]; self.cap[e] -= b; self.cap[e ^ 1] += b; v = self.to[e ^ 1]
            flow += b
            self.augmentations += 1

    def min_cut_side(self, s):
        seen, stack = {s}, [s]
        while stack:
            u = stack.pop()
            for e in self.adj[u]:
                if self.cap[e] > 0 and self.to[e] not in seen:
                    seen.add(self.to[e]); stack.append(self.to[e])
        return seen

def brute_min_cut(n, edges, s, t):
    best = float("inf")
    others = [v for v in range(n) if v not in (s, t)]
    for k in range(len(others) + 1):
        for extra in itertools.combinations(others, k):
            side = {s, *extra}
            best = min(best, sum(c for u, v, c in edges if u in side and v not in side))
    return best

random.seed(1)
for _ in range(800):
    n = random.randint(2, 8)
    edges = [(u, v, random.randint(1, 9)) for u in range(n) for v in range(n) if u != v and random.random() < 0.35]
    g = MaxFlow(n)
    for u, v, c in edges:
        g.add_edge(u, v, c)
    f = g.max_flow(0, n - 1)
    assert f == brute_min_cut(n, edges, 0, n - 1)
    side = g.min_cut_side(0)
    assert sum(c for u, v, c in edges if u in side and v not in side) == f
    for i, (u, v, c) in enumerate(edges):                 # flows: within capacity, conserved
        assert 0 <= g.cap[2 * i + 1] <= c
    net = [0] * n
    for i, (u, v, c) in enumerate(edges):
        net[u] -= g.cap[2 * i + 1]; net[v] += g.cap[2 * i + 1]
    assert all(net[x] == 0 for x in range(1, n - 1)) and net[n - 1] == f
print("800 random networks: max flow equals the brute-force minimum cut, flows are feasible and conserved")

g = MaxFlow(6)                                            # the network from the trace: s=0 a=1 c=2 b=3 d=4 t=5
for u, v, c in [(0, 1, 3), (0, 2, 2), (1, 3, 2), (1, 4, 2), (2, 3, 2), (3, 5, 3), (4, 5, 2)]:
    g.add_edge(u, v, c)
print("trace network: max flow", g.max_flow(0, 5), "in", g.augmentations, "augmentations; source side of the cut:", sorted(g.min_cut_side(0)))

def fill_paths_without_reverse(n, edges, s, t):
    """The tempting bug: lower forward capacities only, never add reverse capacity."""
    cap = {(u, v): c for u, v, c in edges}
    flow = 0
    while True:
        prev, q = {s: None}, [s]
        for u in q:
            for (x, v), c in cap.items():
                if x == u and c > 0 and v not in prev:
                    prev[v] = u; q.append(v)
        if t not in prev:
            return flow
        path, v = [], t
        while v != s: path.append((prev[v], v)); v = prev[v]
        b = min(cap[e] for e in path)
        for e in path: cap[e] -= b
        flow += b

print("same network without reverse edges:", fill_paths_without_reverse(6, [(0, 1, 3), (0, 2, 2), (1, 3, 2), (1, 4, 2), (2, 3, 2), (3, 5, 3), (4, 5, 2)], 0, 5))
''')

FF_VS_EK = code("paths.py — any augmenting path against the shortest one", '''
import random, time

class Net:
    def __init__(self, n):
        self.n, self.adj, self.to, self.cap = n, [[] for _ in range(n)], [], []
    def add_edge(self, u, v, c):
        self.adj[u].append(len(self.to)); self.to.append(v); self.cap.append(c)
        self.adj[v].append(len(self.to)); self.to.append(u); self.cap.append(0)

def augment(g, s, t, find):
    flow = steps = 0
    while True:
        prev = find(g, s, t)
        if prev[t] == -1:
            return flow, steps
        b, v = float("inf"), t
        while v != s: e = prev[v]; b = min(b, g.cap[e]); v = g.to[e ^ 1]
        v = t
        while v != s: e = prev[v]; g.cap[e] -= b; g.cap[e ^ 1] += b; v = g.to[e ^ 1]
        flow += b; steps += 1

def bfs(g, s, t):
    prev = [-1] * g.n; prev[s] = -2; q = [s]
    for u in q:
        for e in g.adj[u]:
            if g.cap[e] > 0 and prev[g.to[e]] == -1:
                prev[g.to[e]] = e; q.append(g.to[e])
    return prev

def dfs(g, s, t):
    prev = [-1] * g.n; prev[s] = -2; stack = [s]
    while stack:
        u = stack.pop()
        for e in g.adj[u]:
            if g.cap[e] > 0 and prev[g.to[e]] == -1:
                prev[g.to[e]] = e; stack.append(g.to[e])
    return prev

def textbook_trap(M):
    """s=0, a=1, b=2, t=3: four edges of capacity M and a middle edge a-b of capacity 1."""
    g = Net(4)
    for u, v, c in [(0, 1, M), (0, 2, M), (1, 2, 1), (1, 3, M), (2, 3, M)]:
        g.add_edge(u, v, c)
    return g

random.seed(2)
print(f"{'network':<34}{'DFS paths':>10}{'BFS paths':>10}{'DFS ms':>9}{'BFS ms':>9}")
for name, make in [("random, 300 vertices, caps <= 10", lambda: (300, 10)), ("random, 300 vertices, caps <= 10^6", lambda: (300, 10 ** 6))]:
    n, cmax = make()
    edges = [(u, v, random.randint(1, cmax)) for u in range(n) for v in random.sample(range(n), 8) if u != v]
    res = []
    for find in (dfs, bfs):
        g = Net(n)
        for u, v, c in edges: g.add_edge(u, v, c)
        t0 = time.perf_counter(); f, k = augment(g, 0, n - 1, find); res.append((f, k, (time.perf_counter() - t0) * 1000))
    assert res[0][0] == res[1][0]
    print(f"{name:<34}{res[0][1]:>10,}{res[1][1]:>10,}{res[0][2]:>9.0f}{res[1][2]:>9.0f}")
for M in (10, 1000):
    f, k = augment(textbook_trap(M), 0, 3, bfs)
    print(f"textbook trap, M = {M:<5}: BFS needs {k} augmentations for flow {f}; a path through the middle edge each time would need {2 * M}")
''')

MATCH = code("matching.py — bipartite matching by augmenting paths, checked three ways", '''
import itertools, random

def max_matching(n_left, n_right, adj):
    """Kuhn's algorithm: for each left vertex, look for an augmenting path. O(V·E)."""
    match_right = [-1] * n_right                          # match_right[r] = left partner, or -1

    def try_assign(u, seen):
        for r in adj[u]:
            if r in seen:
                continue
            seen.add(r)
            # r is free, or its partner can move to another right vertex
            if match_right[r] == -1 or try_assign(match_right[r], seen):
                match_right[r] = u
                return True
        return False

    size = sum(try_assign(u, set()) for u in range(n_left))
    return size, [(match_right[r], r) for r in range(n_right) if match_right[r] != -1]

def by_flow(n_left, n_right, adj):
    """The same problem as max flow: source -> left (1), left -> right (1), right -> sink (1)."""
    n = n_left + n_right + 2; s, t = n - 2, n - 1
    to, cap, g = [], [], [[] for _ in range(n)]
    def add(u, v):
        g[u].append(len(to)); to.append(v); cap.append(1)
        g[v].append(len(to)); to.append(u); cap.append(0)
    for u in range(n_left): add(s, u)
    for u in range(n_left):
        for r in adj[u]: add(u, n_left + r)
    for r in range(n_right): add(n_left + r, t)
    flow = 0
    while True:
        prev = [-1] * n; prev[s] = -2; q = [s]
        for u in q:
            for e in g[u]:
                if cap[e] and prev[to[e]] == -1: prev[to[e]] = e; q.append(to[e])
        if prev[t] == -1: return flow
        v = t
        while v != s: e = prev[v]; cap[e] -= 1; cap[e ^ 1] += 1; v = to[e ^ 1]
        flow += 1

def brute(n_left, n_right, adj):
    best = 0
    for choice in itertools.product(*[[None] + adj[u] for u in range(n_left)]):
        used = [r for r in choice if r is not None]
        if len(used) == len(set(used)): best = max(best, len(used))
    return best

random.seed(3)
for _ in range(600):
    L, R = random.randint(0, 6), random.randint(0, 6)
    adj = [[r for r in range(R) if random.random() < 0.35] for _ in range(L)]
    k, pairs = max_matching(L, R, adj)
    assert k == by_flow(L, R, adj) == brute(L, R, adj) == len(pairs)
    assert len({u for u, _ in pairs}) == k and all(r in adj[u] for u, r in pairs)
print("600 random bipartite graphs: Kuhn, max flow and exhaustive search agree; every pair is a real edge")

# greedy (first free job) can get stuck where augmenting paths do not
skills = {"ana": ["db", "api"], "ben": ["db"], "chen": ["api", "ui"], "dev": ["api"]}
jobs = ["db", "api", "ui"]
names = list(skills)
adj = [[jobs.index(j) for j in skills[p]] for p in names]
taken, greedy = set(), 0
for p in names:
    free = next((j for j in skills[p] if j not in taken), None)
    if free: taken.add(free); greedy += 1
k, pairs = max_matching(len(names), len(jobs), adj)
print("greedy first-free assignment:", greedy, " maximum matching:", k, sorted((names[u], jobs[r]) for u, r in pairs))
''')

PROJECT_SOL = solution("project_selection.py", '''
import itertools, random

class MaxFlow:
    def __init__(self, n):
        self.n, self.adj, self.to, self.cap = n, [[] for _ in range(n)], [], []
    def add_edge(self, u, v, c):
        self.adj[u].append(len(self.to)); self.to.append(v); self.cap.append(c)
        self.adj[v].append(len(self.to)); self.to.append(u); self.cap.append(0)
    def max_flow(self, s, t):
        flow = 0
        while True:
            prev = [-1] * self.n; prev[s] = -2; q = [s]
            for u in q:
                for e in self.adj[u]:
                    if self.cap[e] > 0 and prev[self.to[e]] == -1:
                        prev[self.to[e]] = e; q.append(self.to[e])
            if prev[t] == -1: return flow
            b, v = float("inf"), t
            while v != s: e = prev[v]; b = min(b, self.cap[e]); v = self.to[e ^ 1]
            v = t
            while v != s: e = prev[v]; self.cap[e] -= b; self.cap[e ^ 1] += b; v = self.to[e ^ 1]
            flow += b
    def reachable(self, s):
        seen, stack = {s}, [s]
        while stack:
            u = stack.pop()
            for e in self.adj[u]:
                if self.cap[e] > 0 and self.to[e] not in seen: seen.add(self.to[e]); stack.append(self.to[e])
        return seen

def best_projects(profit, cost, needs):
    """profit[i] > 0 for project i, cost[j] > 0 for tool j, needs[i] = tools project i requires."""
    P, T = len(profit), len(cost)
    s, t = P + T, P + T + 1
    g = MaxFlow(P + T + 2)
    for i, p in enumerate(profit):
        g.add_edge(s, i, p)                               # cutting this edge = giving up project i
    for j, c in enumerate(cost):
        g.add_edge(P + j, t, c)                           # cutting this edge = buying tool j
    for i, tools in enumerate(needs):
        for j in tools:
            g.add_edge(i, P + j, float("inf"))            # never cut: a chosen project forces its tools
    best = sum(profit) - g.max_flow(s, t)
    side = g.reachable(s)
    return best, sorted(i for i in range(P) if i in side)

def brute(profit, cost, needs):
    best = (0, [])
    for k in range(len(profit) + 1):
        for chosen in itertools.combinations(range(len(profit)), k):
            tools = set().union(*(needs[i] for i in chosen)) if chosen else set()
            value = sum(profit[i] for i in chosen) - sum(cost[j] for j in tools)
            best = max(best, (value, list(chosen)), key=lambda x: x[0])
    return best

random.seed(9)
for _ in range(500):
    P, T = random.randint(0, 7), random.randint(0, 6)
    profit = [random.randint(1, 20) for _ in range(P)]
    cost = [random.randint(1, 20) for _ in range(T)]
    needs = [random.sample(range(T), random.randint(0, T)) for _ in range(P)]
    value, chosen = best_projects(profit, cost, needs)
    assert value == brute(profit, cost, needs)[0]
    tools = set().union(*(needs[i] for i in chosen)) if chosen else set()
    assert sum(profit[i] for i in chosen) - sum(cost[j] for j in tools) == value   # the chosen set achieves it
print("500 random instances: the min-cut profit matches exhaustive search, and the chosen projects achieve it")
print(best_projects([10, 6, 8], [5, 9, 4], [[0], [0, 1], [1, 2]]))
''', [
    P("Build a network with a source s, a sink t, one vertex per project and one per tool. Give s → project i capacity profit[i], tool j → t capacity cost[j], and project → each required tool **infinite** capacity. Any finite s–t cut puts each project either on the s side (chosen) or the t side (given up). A chosen project's infinite edges cannot be cut, so all its tools must be on the s side too, and every chosen tool's edge to t is cut. The cut's capacity is therefore (profit of projects given up) + (cost of tools bought)."),
    P("Minimising that is the same as maximising (total profit) − (cut) = (profit of chosen projects) − (cost of their tools). So the answer is Σ profit − max flow, and the chosen projects are the vertices still reachable from s in the final residual graph. The run time is that of the max-flow algorithm, polynomial, while the brute force over subsets is 2ᴾ."),
    P("Edge cases: a project with no required tools is always chosen; a tool nobody needs is never bought; and with no profitable choice the answer is 0 with nothing chosen. The test checks the value against exhaustive search and also recomputes the value of the returned project set, because several sets can tie for best and only the value is unique."),
])

lesson = {
    "id": "4.5",
    "lede": "Many problems are secretly about how much can be pushed through a network: data through links, goods through roads, people into jobs. **Maximum flow** answers them, and its partner theorem says that the most you can push equals the smallest total capacity you would have to cut to separate source from sink. This lesson builds the idea that makes flow algorithms work, the **residual graph** with its reverse edges that let a later path undo an earlier choice. It then implements **Edmonds–Karp**, verifies the max-flow min-cut theorem by brute force, and applies flow to **bipartite matching** and project selection. This is expert material: interviews at most companies stop at matching, but recognising a flow problem is a valuable skill.",
    "objectives": [
        "State the max-flow problem, its capacity and conservation rules, and the max-flow min-cut theorem",
        "Explain residual graphs and why reverse edges are needed to reach the optimum",
        "Implement Edmonds–Karp and extract a minimum cut from the final residual graph",
        "Solve bipartite matching with augmenting paths, and recognise assignment problems as matching",
        "Model selection problems with infinite-capacity edges as a minimum cut",
    ],
    "prerequisites": ["2.1", "2.3", "2.11"],
    "blocks": [
        H2("01", "flow", "Flow, cuts and the residual graph", "Why a greedy path is not enough"),
        P("A **flow network** is a directed graph with a source s, a sink t and a capacity on each edge. A flow assigns each edge an amount between 0 and its capacity, and at every vertex other than s and t, flow in equals flow out (**conservation**). The value of the flow is what leaves s. An **s–t cut** splits the vertices into a side containing s and a side containing t; its capacity is the total capacity of edges from the s side to the t side. Every unit of flow must cross every cut, so **no flow exceeds any cut**."),
        P("The obvious algorithm, \"find a path with spare capacity and fill it; repeat\", can get stuck below the optimum, because an early path may use an edge that a better arrangement would leave free. The fix is the **residual graph**: for every edge u→v carrying flow f, add a reverse edge v→u with capacity f. Sending flow along that reverse edge means taking back flow previously sent u→v. An **augmenting path** is any s–t path in the residual graph, and the **Ford–Fulkerson** method repeats \"find one, push its bottleneck\" until none exists."),
        TRACE("graph", "Edmonds–Karp on a six-vertex network",
              "Edge labels are flow/capacity. Blue is the path BFS found; green edges just gained flow; an amber edge had flow pushed back along it. The last augmenting path is the interesting one: it can only reach t by undoing part of an earlier choice. The final frame shades the vertices still reachable from s, one side of a minimum cut.",
              ek_frames(), nodes=[{"id": k, "x": x, "y": y} for k, (x, y) in POS.items()],
              edges=[[u, v, c] for u, v, c in EDGES], directed=True, width=520, height=250),
        P("When no augmenting path remains, the vertices reachable from s in the residual graph form a cut whose edges are all saturated, and whose capacity therefore equals the flow. Since no flow can exceed any cut, that flow is maximum and that cut is minimum: the **max-flow min-cut theorem**. The algorithm proves its own optimality, and it hands you the bottleneck edges as a by-product."),
        FLOW,
        P("Storing each edge and its reverse at indices e and e ^ 1 (the XOR flips the lowest bit, pairing 0 with 1, 2 with 3, and so on) makes pushing flow two array updates. The test checks the theorem itself on 800 random networks: the computed flow equals the smallest of all 2ⁿ⁻² cuts found by brute force, the reachable set gives a cut of exactly that capacity, every edge's flow stays within its capacity, and flow is conserved at every inner vertex."),

        H2("02", "ek", "Choosing the augmenting path", "Ford–Fulkerson, Edmonds–Karp and what the bounds depend on"),
        P("Ford–Fulkerson leaves the choice of path open. With integer capacities each augmentation adds at least 1, so it terminates in at most |f*| steps, where |f*| is the maximum flow. That bound depends on the capacity values, not the graph's size: on the textbook example with four edges of capacity M and a middle edge of capacity 1, paths that alternate through the middle edge take 2M augmentations. With irrational capacities, a bad choice may never terminate at all."),
        P("**Edmonds–Karp** always takes a **shortest** augmenting path, found by BFS. Shortest-path distances in the residual graph never decrease, and each edge can be the bottleneck only O(V) times, so there are O(V·E) augmentations of O(E) each: **O(V·E²)** in total, independent of the capacities. Dinic's algorithm, which pushes along all shortest paths at once in phases, improves this to O(V²·E), and to O(E·√V) on unit-capacity bipartite graphs."),
        FF_VS_EK,
        P("With capacities up to 10, DFS needs somewhat more augmentations than BFS. With capacities up to 10⁶ on graphs of the same shape, DFS needs thousands and runs hundreds of times slower, while BFS's count barely moves. That is the difference between the two bounds: DFS paths are long, their bottlenecks are small, and the number of steps grows with the capacity values; BFS's bound depends only on V and E. On the textbook trap, BFS finds the two direct paths and finishes in 2 augmentations, where the alternating choice would need 2M."),
        CALLOUT("trap", "Forgetting the reverse edges",
                "Code that only lowers forward capacities, with no reverse edge that gains capacity, is a greedy path-filler, not Ford–Fulkerson. It returns a valid flow, so nothing crashes, but it is often below the maximum: on the trace's network it stops at 4 instead of 5, because the only remaining route to t runs backwards along a→b. Always add the reverse edge with capacity 0 when you add an edge, and test against a brute-force minimum cut."),

        H2("03", "matching", "Bipartite matching", "Assignment as flow with unit capacities"),
        P("A **matching** pairs vertices along edges with no vertex used twice. In a bipartite graph, workers and jobs, students and projects, ads and slots, a **maximum matching** is a max flow: connect s to every left vertex and every right vertex to t, all with capacity 1, and keep the original edges with capacity 1. Each unit of flow is one pair."),
        P("**Kuhn's algorithm** is the same idea without building the network: for each left vertex, search for an **augmenting path** that alternates between unmatched and matched edges and ends at a free right vertex, and flip every edge on it. This is O(V·E) and about fifteen lines. **Hopcroft–Karp** finds many shortest augmenting paths per phase, in O(E·√V), which matters past about 10⁵ edges."),
        MATCH,
        P("The greedy assignment gives each person their first free job in turn and gets stuck: ana takes db, so ben, who can only do db, gets nothing. The maximum matching moves ana to api, which frees db for ben, and then chen takes ui. Those moves are one augmenting path, alternating between edges outside and inside the greedy matching: ben → db → ana → api → chen → ui, ending at a free job. Each method is checked against the other two and against exhaustive search, and every returned pair must be an actual edge."),
        TABLE(["Problem", "Reduction", "Level"], [
            ["Assign workers to jobs, maximum count", "Bipartite matching (Kuhn, Hopcroft–Karp)", "core-adjacent"],
            ["Assign with costs, minimum total", "Hungarian algorithm, or min-cost flow; `scipy.optimize.linear_sum_assignment`", "advanced"],
            ["Maximum number of edge-disjoint s–t paths", "Max flow with every capacity 1", "competitive"],
            ["Vertex-disjoint paths", "Split each vertex into in → out with capacity 1, then edge-disjoint", "competitive"],
            ["Choose projects that require tools", "Minimum cut with infinite edges (this lesson's exercise)", "competitive"],
            ["Minimum vertex cover in a bipartite graph", "Equals the maximum matching size (König's theorem)", "competitive"],
            ["Image segmentation, foreground against background", "Minimum cut on the pixel graph", "applied"],
        ]),
        CALLOUT("mental", "Recognising a flow problem",
                "Signals: things are **assigned** with limits on each side; something must be **separated** at least cost; you need the number of **independent routes**; or choices come with **forced dependencies** (choose A and you must also take B). The modelling is the hard part. Decide what a unit of flow means, then which edges limit it, and use an infinite capacity for anything that must never be cut. Then test the model against brute force on tiny inputs, because a wrong network still returns a plausible number."),

        {"t": "exercise", "kind": "Challenge", "title": "Project selection by minimum cut", "difficulty": "expert", "minutes": 40,
         "body": [P("Each project i earns profit[i]. Each project requires a set of tools, and tool j costs cost[j] once, however many chosen projects use it. Choose the projects that maximise total profit minus the cost of the tools they need. For profits [10, 6, 8], costs [5, 9, 4] and needs [[0], [0, 1], [1, 2]], the best is 6: all three projects earn 24 and need every tool, costing 18, while project 0 alone earns only 10 − 5 = 5.")],
         "requirements": [
             "Model the problem as a minimum s–t cut and solve it with max flow",
             "Return both the best value and a set of projects that achieves it",
             "Handle projects with no tools, tools nobody needs, and no profitable choice at all",
             "Checked against exhaustive search over project subsets on random small instances",
         ],
         "hint": "Put projects next to the source with capacity equal to their profit, tools next to the sink with capacity equal to their cost, and an infinite edge from each project to each tool it needs. What does cutting an s → project edge mean? A tool → t edge?",
         "solution": PROJECT_SOL},

        CALLOUT("scenario", "Incident: the dispatcher that left drivers idle",
                "**Symptom.** A delivery platform's dispatcher left 9% of orders unassigned at peak, while the map showed idle drivers nearby. Customers saw \"no couriers available\" with couriers in sight.",
                "**Mechanism.** Every few seconds the dispatcher walked through pending orders and gave each the nearest free courier who could reach it in time. Like the greedy assignment in this lesson, an early order could take the only courier able to reach a later order, when it could have used another. In dense areas this happened constantly.",
                "**Fix.** Each dispatch round now builds the bipartite graph of orders and couriers who can make the deadline, and computes a maximum matching with Hopcroft–Karp, about 20 ms for 3,000 orders. Among maximum matchings it then prefers shorter trips, using a min-cost assignment. Unassigned orders at peak fell to under 2%, and the remaining ones had no feasible courier at all."),
    ],
    "takeaways": [
        "A flow respects **capacities** and **conservation**; its value is what leaves the source.",
        "Every flow is at most every cut. **Max flow = min cut**, and the algorithm's final state proves both.",
        "The **residual graph** adds a reverse edge for every unit of flow, so later paths can undo earlier choices.",
        "**Ford–Fulkerson**: repeat \"find an augmenting path, push its bottleneck\". Its step count depends on capacity values.",
        "**Edmonds–Karp** uses BFS shortest paths: **O(V·E²)**, independent of capacities.",
        "After the last BFS, the vertices **reachable from s** form a minimum cut; its edges are the bottlenecks.",
        "Store an edge and its reverse at **e and e ^ 1** so pushing flow is two array updates.",
        "**Bipartite matching** is unit-capacity flow; Kuhn's algorithm is O(V·E), Hopcroft–Karp O(E·√V).",
        "Model forced dependencies with **infinite edges** and solve selection problems as a minimum cut.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "Why does a max-flow algorithm add a reverse edge for each unit of flow it sends?",
         "options": ["So a later augmenting path can cancel flow that an earlier path sent the wrong way",
                     "Because flow networks are undirected, so every edge must be usable in both directions",
                     "To double the capacity of every edge, which makes the algorithm terminate faster",
                     "So that the minimum cut can be computed by a DFS along the reverse edges only"], "answer": 0,
         "why": "Without reverse edges, an early path can block the optimum, and the method stalls below it. A reverse edge with capacity equal to the flow lets a later path take that flow back and reroute it. Flow networks are directed; capacities are not doubled; and the cut comes from reachability in the whole residual graph."},
        {"stem": "When Edmonds–Karp stops, how do you find a minimum cut?",
         "options": ["Take the vertices reachable from s in the residual graph as the source side",
                     "Take the edges with the smallest capacities in the original graph",
                     "Take the edges on the last augmenting path that the algorithm found before it stopped",
                     "Run a second max-flow computation from t back to s on the reversed graph"], "answer": 0,
         "why": "No augmenting path remains, so the reachable set S excludes t. Every edge from S to the rest is saturated, or its head would be reachable, so the cut's capacity equals the flow and it is minimum. Small capacities alone mean nothing, and there is no last path, since the final search found none."},
        {"stem": "What does choosing shortest augmenting paths (Edmonds–Karp) buy over arbitrary paths?",
         "options": ["A bound of O(V·E) augmentations, whatever the capacity values",
                     "A larger maximum flow, because shortest paths waste less of each edge's capacity",
                     "The ability to handle negative capacities on some edges",
                     "Every augmenting path has the same bottleneck value"], "answer": 0,
         "why": "Arbitrary choices can take a number of steps proportional to the flow value (2M on the textbook trap), or fail to terminate with irrational capacities. BFS makes residual distances non-decreasing, which bounds the augmentations by O(V·E). The maximum flow is the same either way, and capacities are never negative."},
        {"stem": "In Kuhn's matching algorithm, what is an augmenting path?",
         "options": ["A path from a free left vertex to a free right vertex alternating unmatched and matched edges",
                     "Any path between a left vertex and a right vertex that uses only edges not yet in the matching",
                     "A path that visits every vertex of the graph exactly once",
                     "The shortest path from the source to the sink in the original graph"], "answer": 0,
         "why": "Flipping the edges of an alternating path that starts and ends at free vertices adds one pair and keeps every vertex matched at most once. A path of unmatched edges only can conflict with existing pairs; a Hamiltonian path is unrelated; and Kuhn's algorithm builds no source or sink."},
    ]},
    "interview": {"title": "In an interview", "sub": "Model first: what is a unit of flow, and what limits it?", "questions": [
        {"level": "core", "q": "Assign as many applicants to jobs as possible; each applicant lists the jobs they can do and each job takes one person.",
         "strong": "A strong answer names bipartite matching, explains augmenting paths with an example, and states the complexity.",
         "answer": [P("This is maximum bipartite matching. Greedy fails: an applicant may take the only job another applicant can do. I use Kuhn's algorithm: for each applicant, DFS for an augmenting path, either a free job, or a taken job whose holder can be moved to another job, recursively, marking jobs visited in this search. If found, I flip the assignments along the path. That is O(V·E). For large inputs I would use Hopcroft–Karp at O(E·√V), and write the search iteratively to avoid recursion limits. Equivalently, it is max flow with unit capacities from a source to applicants, applicants to jobs, and jobs to a sink.")]},
        {"level": "advanced", "q": "Explain the max-flow min-cut theorem and why Ford–Fulkerson's answer is optimal.",
         "strong": "A strong answer shows flow ≤ any cut, then exhibits the cut from residual reachability at termination.",
         "answer": [P("Any flow must cross every s–t cut, so every flow value is at most every cut's capacity. When Ford–Fulkerson stops, t is unreachable from s in the residual graph. Let S be the reachable set. Every edge from S to outside is saturated, or its endpoint would be reachable, and every edge into S carries zero flow, or its reverse would make the tail reachable. So the flow across that cut equals its capacity, and the flow equals the cut. Since flow ≤ every cut, this flow is maximum and this cut is minimum. With integer capacities each augmentation adds at least 1, so it terminates; BFS paths bound the steps by O(V·E).")]},
        {"level": "advanced", "q": "A network has servers and links with bandwidths. How would you find the cheapest set of links to cut to disconnect a data centre from the internet, and the bandwidth it can receive?",
         "strong": "A strong answer sees both questions as one max-flow computation and handles undirected links and multiple sources.",
         "answer": [P("Both are the same computation. Make a super-source connected to every internet gateway with infinite capacity, and use the data centre as the sink. An undirected link becomes two directed edges with the same capacity each way. Max flow gives the bandwidth the data centre can receive; the vertices reachable from the source in the final residual graph define the minimum cut, and the saturated links leaving that set are the cheapest set to cut, where cost is bandwidth. If the cost of cutting a link differs from its bandwidth, I would run the cut on a second network with costs as capacities. In Python, networkx has `maximum_flow` and `minimum_cut` for production use.")]},
    ]},
}

emit(lesson, "courses/dsa/lessons/05_advanced/4.5.js", "Network Flow and Bipartite Matching")
