"""Lesson 5.4 — Mock Interviews and Timed Sets."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lessonkit import (CALLOUT, DISCLOSE, H2, H3, P, TABLE, UL, VIZ, emit, solution)


def timeline_svg():
    segs = [(0, 5, "Clarify", "restate, ask, agree on examples", "--violet"),
            (5, 12, "Approach", "brute force, then the better idea, with costs", "--accent"),
            (12, 30, "Code", "talk while writing; name invariants", "--good"),
            (30, 38, "Test", "trace one example, then edge cases", "--warn"),
            (38, 45, "Follow-ups", "variations, scale, trade-offs", "--teal")]
    W, x0, x1 = 760, 20, 740
    sx = lambda m: x0 + (x1 - x0) * m / 45
    s = [f'<svg viewBox="0 0 {W} 212" width="100%" role="img" aria-label="A 45-minute coding interview split into five phases">']
    for a, b, name, sub, tone in segs:
        xa, xb = sx(a), sx(b)
        s.append(f'<rect x="{xa + 1:.1f}" y="40" width="{xb - xa - 2:.1f}" height="44" rx="6" style="fill:var({tone});fill-opacity:.16;stroke:var({tone})" stroke-width="1.5"/>')
        s.append(f'<text x="{(xa + xb) / 2:.1f}" y="67" text-anchor="middle" class="s-label">{name}</text>')
        s.append(f'<text x="{xa:.1f}" y="30" class="s-sub">{a} min</text>')
    s.append(f'<text x="{x1:.1f}" y="30" text-anchor="end" class="s-sub">45 min</text>')
    for i, (a, b, name, sub, tone) in enumerate(segs):
        y = 112 + i * 20
        s.append(f'<rect x="{x0}" y="{y - 9}" width="10" height="10" rx="2" style="fill:var({tone});fill-opacity:.5"/>')
        s.append(f'<text x="{x0 + 16}" y="{y}" class="s-sub"><tspan class="s-label">{name}</tspan>, {b - a} min: {sub}</text>')
    s.append("</svg>")
    return "\n".join(s)


MOCK1 = solution("mock1_timemap.py", '''
import bisect, random

class TimeMap:
    """set and get with a timestamp; get returns the latest value at or before the time."""
    def __init__(self):
        self.times = {}                                   # key -> sorted list of timestamps
        self.values = {}                                  # key -> values, aligned with times

    def set(self, key, value, t):
        ts, vs = self.times.setdefault(key, []), self.values.setdefault(key, [])
        if not ts or t > ts[-1]:                          # the common case agreed in clarifying: O(1)
            ts.append(t); vs.append(value)
            return
        i = bisect.bisect_left(ts, t)                     # follow-up 1: out-of-order or repeated times
        if i < len(ts) and ts[i] == t:
            vs[i] = value                                 # same key and time: overwrite
        else:
            ts.insert(i, t); vs.insert(i, value)          # O(n) shift; see the follow-ups

    def get(self, key, t):
        ts = self.times.get(key)
        if not ts:
            return ""
        i = bisect.bisect_right(ts, t)                    # first timestamp > t
        return self.values[key][i - 1] if i else ""

class Brute:
    def __init__(self): self.log = {}
    def set(self, key, value, t): self.log[key, t] = value
    def get(self, key, t):
        best = max((s for (k, s) in self.log if k == key and s <= t), default=None)
        return "" if best is None else self.log[key, best]

rnd = random.Random(1)
for trial in range(400):
    ours, ref = TimeMap(), Brute()
    clock = 0
    for _ in range(120):
        key = rnd.choice("abc")
        if rnd.random() < 0.5:
            clock += rnd.randint(0, 3)
            t = clock if trial % 2 else rnd.randint(0, 40)    # half the runs use out-of-order times
            v = f"v{rnd.randint(0, 99)}"
            ours.set(key, v, t); ref.set(key, v, t)
        else:
            t = rnd.randint(-2, 45)
            assert ours.get(key, t) == ref.get(key, t)
print("400 random sessions, in order and out of order: every get matches a scan of the whole log")
m = TimeMap(); m.set("price", "100", 10); m.set("price", "105", 20)
print([m.get("price", t) for t in (5, 10, 15, 20, 99)])
''', [
    P("**Clarifying questions a strong candidate asks**, with the interviewer's answers: Are timestamps for one key strictly increasing? (Yes, in the base problem; that is follow-up 1.) What should get return before the first set? (An empty string.) Can the same key be set twice at the same time? (Treat it as an overwrite.) How many operations? (Up to 2·10⁵, so O(log n) per call is the target.)"),
    P("**The idea.** One sorted list of timestamps per key, kept aligned with a list of values. Because times arrive in increasing order, set is an append, O(1). get is \"the last timestamp ≤ t\", which is `bisect_right(ts, t) − 1`, O(log n). The brute force scans every set ever made, O(total) per get."),
    P("**Follow-ups and good answers.** (1) Out-of-order timestamps: insert with bisect, O(n) per set because the list shifts; if that is frequent, use `sortedcontainers.SortedDict` per key, O(log n). (2) Memory: evict entries older than a retention window, popping from the front of each list, or a deque. (3) Many keys, few versions each: the dict of lists is already right; for few keys with millions of versions, the sorted list is still fine. (4) Concurrency: a lock per key, or a single writer thread with readers seeing immutable snapshots. (5) Range query \"all values between t1 and t2\": two bisects and a slice."),
    P("**Scoring notes.** Hire: correct bisect boundaries (`bisect_right` minus one) and the before-first-set case. Strong hire: asks about ordering before coding, tests the boundary times (exactly equal to a stored time, before the first, after the last), and discusses the out-of-order cost without being prompted."),
])

MOCK2 = solution("mock2_rising_water.py", '''
import heapq, random, time
from collections import deque

def neighbours(r, c, n):
    for nr, nc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
        if 0 <= nr < n and 0 <= nc < n:
            yield nr, nc

def reachable(grid, t):
    """BFS through cells with elevation <= t."""
    n = len(grid)
    if grid[0][0] > t: return False
    seen, q = {(0, 0)}, deque([(0, 0)])
    while q:
        r, c = q.popleft()
        if (r, c) == (n - 1, n - 1): return True
        for nb in neighbours(r, c, n):
            if nb not in seen and grid[nb[0]][nb[1]] <= t:
                seen.add(nb); q.append(nb)
    return False

def by_binary_search(grid):                               # approach 1: binary search on the answer
    lo, hi = grid[0][0], len(grid) ** 2 - 1
    while lo < hi:
        mid = (lo + hi) // 2
        if reachable(grid, mid): hi = mid
        else: lo = mid + 1
    return lo

def by_dijkstra(grid):                                    # approach 2: minimise the maximum along the path
    n = len(grid)
    best = [[float("inf")] * n for _ in range(n)]
    best[0][0] = grid[0][0]
    heap = [(grid[0][0], 0, 0)]
    while heap:
        d, r, c = heapq.heappop(heap)
        if (r, c) == (n - 1, n - 1): return d
        if d > best[r][c]: continue
        for nr, nc in neighbours(r, c, n):
            nd = max(d, grid[nr][nc])                     # a path costs its highest cell, not its sum
            if nd < best[nr][nc]:
                best[nr][nc] = nd; heapq.heappush(heap, (nd, nr, nc))

def by_union_find(grid):                                  # approach 3: flood cells in order of height
    n = len(grid)
    parent = list(range(n * n))
    def find(x):
        while parent[x] != x: parent[x] = parent[parent[x]]; x = parent[x]
        return x
    where = sorted((grid[r][c], r, c) for r in range(n) for c in range(n))
    for h, r, c in where:
        for nr, nc in neighbours(r, c, n):
            if grid[nr][nc] <= h:
                parent[find(r * n + c)] = find(nr * n + nc)
        if find(0) == find(n * n - 1): return h

def brute(grid):
    t = 0
    while not reachable(grid, t): t += 1
    return t

def make(n, rnd):
    cells = list(range(n * n)); rnd.shuffle(cells)
    return [cells[r * n:(r + 1) * n] for r in range(n)]

rnd = random.Random(2)
for _ in range(1500):
    g = make(rnd.randint(1, 7), rnd)
    want = brute(g)
    assert by_binary_search(g) == by_dijkstra(g) == by_union_find(g) == want
print("1,500 random grids: binary search, Dijkstra and union-find all match trying every time")
grids = {"random": make(60, rnd), "row-major": [[r * 60 + c for c in range(60)] for r in range(60)]}
print(f"{'60x60 grid':<14}" + "".join(f"{k:>12}" for k in grids))
for name, fn in (("try every t", brute), ("binary search", by_binary_search), ("Dijkstra", by_dijkstra), ("union-find", by_union_find)):
    times = []
    for g in grids.values():
        t0 = time.perf_counter(); fn(g); times.append((time.perf_counter() - t0) * 1000)
    print(f"{name:<14}" + "".join(f"{t:>9.1f} ms" for t in times))
''', [
    P("**Clarifying questions**, with answers: Are the elevations distinct, and a permutation of 0..n²−1? (Yes.) Can I move diagonally? (No, four directions.) Is the start cell's own height a constraint? (Yes: at time t you may stand only on cells with elevation ≤ t, including the start.) Grid size? (n up to 50 in the original, 500 in the follow-up.)"),
    P("**Recognition.** \"The earliest time at which a path exists\" is monotone: if you can cross at time t, you can at any later time. That gives **binary search on the answer** with a BFS check, O(n² log n). Equivalently, a path's cost is its **highest cell**, and you want the path that minimises that maximum: a bottleneck shortest path, which **Dijkstra** solves if you replace sum with max, also O(n² log n). Or add cells in increasing height and stop as soon as the corners join, **union-find**, O(n² log n) for the sort plus near-linear unions. A candidate who finds one approach and names a second is doing well."),
    P("**Why max works in Dijkstra.** Dijkstra needs that extending a path never makes it cheaper. With cost = max of cells, extending can only keep or raise the maximum, so the greedy order is still correct. The test confirms all three against the brute force that tries t = 0, 1, 2, … with a BFS each time, O(n⁴)."),
    P("**Follow-ups.** (1) Return the path, not just the time: keep parents in Dijkstra or in the final BFS. (2) Elevations are not distinct or are large integers: binary search over the sorted distinct heights; Dijkstra and union-find need no change. (3) Many queries for different start and end cells: union-find with cells added by height answers every pair offline, or build a minimum spanning tree and answer bottleneck queries on it. (4) n = 5,000: 25 million cells, so memory per cell matters; use flat arrays rather than lists of lists, or NumPy with SciPy's connected-components labelling in the binary search."),
    P("**Scoring notes.** Hire: one correct approach with its complexity, and the start-cell condition handled. Strong hire: spots the monotonicity, explains why Dijkstra remains valid with max, and is honest about the measurements. On random grids, even trying every t is fast, because the region below the water stays small until the answer is reached; the row-major grid, where the exit is the highest cell and everything below it floods first, is what exposes the O(n⁴) brute force, taking seconds instead of milliseconds. Dijkstra and union-find stay fast on both grids, and the binary search pays for a full BFS at each of its log steps. A brute force that looks fine on random tests is exactly why you should construct an adversarial input."),
])

MOCK3 = solution("mock3_increasing_path.py", '''
import random, time

def longest_increasing_path(grid):
    """Strictly increasing moves form a DAG. Process cells from highest to lowest: O(RC log RC)."""
    if not grid or not grid[0]: return 0
    R, C = len(grid), len(grid[0])
    best = [[1] * C for _ in range(R)]                    # longest path starting at each cell
    for v, r, c in sorted(((grid[r][c], r, c) for r in range(R) for c in range(C)), reverse=True):
        for nr, nc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if 0 <= nr < R and 0 <= nc < C and grid[nr][nc] > v:
                best[r][c] = max(best[r][c], 1 + best[nr][nc])   # every higher neighbour is already final
    return max(map(max, best))

def longest_memo(grid):
    """The usual interview answer: DFS with memoisation. Recursion depth can reach R*C."""
    R, C = len(grid), len(grid[0])
    memo = {}
    def go(r, c):
        if (r, c) not in memo:
            memo[r, c] = 1 + max([go(nr, nc) for nr, nc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1))
                                  if 0 <= nr < R and 0 <= nc < C and grid[nr][nc] > grid[r][c]], default=0)
        return memo[r, c]
    return max(go(r, c) for r in range(R) for c in range(C))

def brute(grid):
    """DFS from every cell with no memory: exponential when many increasing paths overlap."""
    R, C = len(grid), len(grid[0])
    def go(r, c):
        return 1 + max([go(nr, nc) for nr, nc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1))
                        if 0 <= nr < R and 0 <= nc < C and grid[nr][nc] > grid[r][c]], default=0)
    return max(go(r, c) for r in range(R) for c in range(C))

rnd = random.Random(3)
for _ in range(2000):
    R, C = rnd.randint(1, 6), rnd.randint(1, 6)
    g = [[rnd.randint(0, 9) for _ in range(C)] for _ in range(R)]
    assert longest_increasing_path(g) == longest_memo(g) == brute(g)
print("2,000 random grids with repeated values: sorted-order DP, memoised DFS and plain DFS agree")
g = [[r + c for c in range(11)] for r in range(11)]       # every monotone staircase is an increasing path
for name, fn in (("plain DFS", brute), ("memoised DFS", longest_memo), ("sorted-order DP", longest_increasing_path)):
    t0 = time.perf_counter(); ans = fn(g); print(f"11x11 staircase: {name:<16} {(time.perf_counter() - t0) * 1000:8.1f} ms  -> {ans}")
row = [list(range(100_000))]                              # one row, one increasing path of 100,000 cells
print("1 x 100,000 increasing row, sorted-order DP:", longest_increasing_path(row))
try:
    longest_memo(row)
except RecursionError:
    print("1 x 100,000 increasing row, memoised DFS: RecursionError")
''', [
    P("**Clarifying questions**, with answers: Strictly increasing? (Yes.) Four directions only? (Yes.) Can values repeat? (Yes, but equal neighbours cannot both be on a path.) Size? (Up to 200 × 200 in the original.)"),
    P("**Recognition.** Because each step must go strictly up, no path can return to a cell: the moves form a **DAG**, so \"longest path\", which is hard in general graphs, becomes dynamic programming. The usual answer is DFS with memoisation: the longest path from a cell is 1 plus the best over its higher neighbours, O(RC). The plain DFS without the memo is correct and exponential; on the 11 × 11 staircase it already takes far longer than the memoised versions."),
    P("**Follow-ups.** (1) The memoised DFS can recurse as deep as the longest path: on a single row of 100,000 increasing values that is 100,000 frames, and it raises `RecursionError`. (On many grids it gets lucky, because the memo fills in short chains first, so test the worst case deliberately.) Processing cells from highest to lowest, as in the first function, computes the same table iteratively, because every higher neighbour is final before a cell is processed. A Kahn-style peel by out-degree is the other iterative answer. (2) Non-strict increase (≥): equal neighbours can form cycles, so the graph is no longer a DAG; condense the equal-value regions first (Lesson 2.11), then run the DP on the condensation. (3) Return the path: store the best next cell. (4) Diagonal moves: add four directions, nothing else changes."),
    P("**Scoring notes.** Hire: memoised DFS with a correct O(RC) argument. Strong hire: says why the graph is acyclic, raises the recursion depth on its own, and handles the follow-up about ≥ by recognising that it breaks the DAG property."),
])

RECOGNITION = [
    ("A", "Warm-up · 40 minutes for four", [
        ("Prices arrive one per day. After each, report how many consecutive days ending today had a price at most today's.", "Monotonic stack of (price, span); pop while the top is ≤ today, summing spans", "1.3", "O(1) amortised per day"),
        ("Given meetings as (start, end), can one person attend them all?", "Sort by start, check each start against the previous end", "1.7", "O(n log n)"),
        ("Given an array and k, find the largest sum of k consecutive elements.", "Fixed sliding window: add the new element, subtract the one leaving", "1.4", "O(n)"),
        ("Words are listed in the order of an unknown alphabet. Recover an order of the letters.", "Compare adjacent words to get letter edges, then topological sort; a prefix before its extension is invalid input", "2.5", "O(total characters)"),
    ]),
    ("B", "Mid-level · 50 minutes for four", [
        ("Find the fewest perfect squares that sum to n.", "Unbounded knapsack over squares, or BFS on remainders", "3.4", "O(n·√n)"),
        ("On a board with blocked squares, find the fewest knight moves between two squares.", "BFS on squares; each knight move is one unweighted edge", "2.1", "O(cells)"),
        ("Join n ropes two at a time; joining costs the sum of the two lengths. Minimise the total cost.", "Min-heap greedy: always join the two shortest (Huffman's argument)", "1.9", "O(n log n)"),
        ("Count islands in a grid, treating two islands as the same if one is a translation of the other.", "Flood fill each island, record cell offsets from its first cell, put the tuple in a set", "2.1, 1.2", "O(cells)"),
    ]),
    ("C", "Senior · 60 minutes for four", [
        ("10⁵ operations mixing \"add x to position i\" and \"sum of positions l..r\".", "Fenwick tree or segment tree", "4.1", "O(log n) per operation"),
        ("Report the maximum of every window of k consecutive values.", "Monotonic deque of indices with decreasing values", "4.3", "O(n)"),
        ("Merge user accounts that share any email address, transitively.", "Union-find over emails (or accounts), then group", "2.4", "near-linear"),
        ("Split an array into k contiguous parts so that the largest part sum is as small as possible.", "Binary search on the answer; greedy check that counts parts", "2.2", "O(n log(sum))"),
    ]),
]


def recognition_blocks():
    out = []
    n = 0
    for code_, title, items in RECOGNITION:
        out.append(H3(f"Set {code_}: {title}"))
        out.append(UL(*[f"**Q{n + i + 1}.** {stmt}" for i, (stmt, *_rest) in enumerate(items)]))
        out.append(DISCLOSE(f"Answers for set {code_}: pattern, lesson, complexity",
                            TABLE(["Q", "Pattern", "Lesson", "Cost"],
                                  [[f"Q{n + i + 1}", pat, les, cost] for i, (_s, pat, les, cost) in enumerate(items)]),
                            tag="answers"))
        n += len(items)
    return out


lesson = {
    "id": "5.4",
    "lede": "Knowing patterns and performing in an interview are different skills. In the room you must choose an approach under time pressure, explain it while you write it, find your own bugs, and handle a follow-up you did not prepare for. This lesson trains that directly. It opens with **how interviews are scored**, then three **mock interviews** run the way real ones are: an interviewer's script with deliberately ambiguous wording, the clarifying questions that earn credit, timed checkpoints, a ladder of hints, a tested reference solution and the follow-ups that separate a hire from a strong hire. It ends with **timed recognition sets**: twelve fresh problem statements where the task is to name the pattern and the cost, fast.",
    "objectives": [
        "Use a 45-minute plan: clarify, approach, code, test, follow-ups",
        "Ask the clarifying questions that change the solution, before writing code",
        "Present a brute force, then improve it, stating each cost and why it improves",
        "Test your own code aloud, with a traced example and the edge cases",
        "Recognise a problem's pattern from its wording within a couple of minutes",
    ],
    "prerequisites": ["0.2", "5.1", "5.2", "5.3"],
    "blocks": [
        H2("01", "scoring", "How you are scored", "What the interviewer writes down"),
        P("Interviewers at most companies score the same few dimensions, and a correct final answer is only one of them. A candidate who writes a working solution in silence, never tests it, and cannot say its complexity usually scores lower than one who reaches the same code with a clear plan and catches their own off-by-one error. The table is a typical rubric; use it to score yourself after each mock."),
        TABLE(["Dimension", "No hire", "Hire", "Strong hire"], [
            ["Understanding", "Starts coding at once; solves a different problem", "Restates the problem; asks about input size", "Asks the questions that change the design (ordering, duplicates, limits) and agrees examples"],
            ["Approach", "One idea, no costs", "Brute force, then a better approach, with complexity", "Explains why the better approach works (an invariant, a monotone property) and compares alternatives"],
            ["Code", "Does not run, or only after many hints", "Correct with small slips the candidate fixes", "Clean, correct, well named, written while explaining"],
            ["Testing", "Declares it finished", "Traces the given example", "Traces an example, then chooses edge cases deliberately and finds any bug themselves"],
            ["Follow-ups", "Cannot adapt the solution", "Handles the follow-up with some help", "Anticipates scale, memory and variations, and states the trade-offs"],
            ["Communication", "Silent, or talks without direction", "Explains each step when asked", "Keeps the interviewer informed throughout, and uses hints well"],
        ]),
        VIZ("A 45-minute coding interview, phase by phase",
            "The proportions matter more than the exact minutes. Clarifying and planning take about a quarter of the time and prevent the most expensive mistake, solving the wrong problem. Coding gets the largest block, but it is not most of the interview. Leaving time to test and for follow-ups is what turns a hire into a strong hire. If you are behind at the 30-minute mark, say so, and finish the core logic before polishing.",
            timeline_svg()),
        CALLOUT("trap", "Coding before the problem is pinned down",
                "The most common failure is not a wrong algorithm but a right algorithm for a different problem: assuming sorted input, distinct values, or that a key always exists. Each mock below has one question in its wording that changes the solution (are timestamps increasing? is the start cell constrained? is the increase strict?). Spend the first five minutes finding that question. Writing the agreed examples in a comment at the top of your code is a cheap way to show you did."),
        CALLOUT("mental", "Use hints, do not resist them",
                "A hint is the interviewer trying to get you to a hire decision; ignoring it costs more than taking it. Repeat it in your own words, say what it changes, and continue. Each mock below lists its hints in the order an interviewer would give them, so you can practise taking the smallest one that unblocks you."),

        H2("02", "mocks", "Three mock interviews", "Run each one with a timer, aloud"),
        P("Set a 45-minute timer. Read only the statement, as the interviewer would say it. Ask your clarifying questions aloud and write down what you would ask; the answers are in the solution notes. Code in a plain editor with no autocomplete, then test aloud. Open the hint only after five minutes stuck, and the solution only when time is up. Then score yourself against the rubric, and compare your follow-up answers with the ones given."),
        {"t": "exercise", "kind": "Mock", "title": "Mock 1 · Values that change over time", "difficulty": "core", "minutes": 45,
         "body": [P("**Interviewer:** \"Design a key-value store where each value is stored with a timestamp. `set(key, value, t)` records a value, and `get(key, t)` returns the value that was current for that key at time t, or an empty string if there was none. Think about a feature-flag service that needs to answer what a flag was at some past moment.\""),
                  P("**Checkpoints:** at 5 minutes, agreed semantics and examples. At 12, an approach with costs for set and get. At 30, working code. At 38, tested on boundary times. Then follow-ups.")],
         "requirements": [
             "Ask whether timestamps arrive in order before choosing the structure",
             "O(1) amortised set and O(log n) get when they do",
             "Correct for a time before the first set, and for a time equal to a stored one",
             "Tested against a scan of every set made, including out-of-order times",
         ],
         "hint": "Hint 1: for one key, what does the list of its timestamps look like if they arrive in order? Hint 2: \"the latest time ≤ t\" in a sorted list is one call to the bisect module. Hint 3: bisect_right(times, t) − 1, and check for −1.",
         "solution": MOCK1},
        {"t": "exercise", "kind": "Mock", "title": "Mock 2 · Crossing a flooding grid", "difficulty": "advanced", "minutes": 45,
         "body": [P("**Interviewer:** \"You have an n × n grid of distinct elevations. Rain starts at time 0, and at time t the water level is t everywhere: you can stand on a cell, and swim between adjacent cells, only if both are at elevation ≤ t. Swimming is instantaneous. What is the earliest time you can get from the top-left cell to the bottom-right?\""),
                  P("**Checkpoints:** at 5 minutes, whether the start cell counts and whether diagonals are allowed. At 12, one approach with its cost and ideally a second named. At 30, working code. At 38, tested on a 1 × 1 grid and a grid where the start is the highest cell. Then follow-ups.")],
         "requirements": [
             "State why the answer can be searched for (what is monotone?)",
             "O(n² log n) or better",
             "Correct when the start or end cell is the highest in the grid, and for n = 1",
             "At least two approaches compared, one implemented and tested against brute force",
         ],
         "hint": "Hint 1: if you can cross at time t, can you cross at time t + 1? Hint 2: given a fixed t, how would you check whether a crossing exists? Hint 3: alternatively, think of a path's cost as its highest cell, and look for the cheapest path under that cost.",
         "solution": MOCK2},
        {"t": "exercise", "kind": "Mock", "title": "Mock 3 · The longest climb in a grid", "difficulty": "advanced", "minutes": 45,
         "body": [P("**Interviewer:** \"Given a grid of integers, find the length of the longest path where each step moves to a horizontally or vertically adjacent cell with a larger value. The path can start anywhere.\""),
                  P("**Checkpoints:** at 5 minutes, strictness and directions agreed. At 12, a recursive formulation and why it cannot loop. At 30, working memoised code. At 38, tested on a single cell, a flat grid of equal values, and a strictly increasing snake. Then follow-ups, starting with the recursion depth.")],
         "requirements": [
             "Explain why the moves cannot form a cycle, and why that makes longest path tractable",
             "O(R·C) time after the recursion is memoised",
             "Handles equal neighbours and a 1 × 1 grid",
             "An iterative version for paths longer than the recursion limit",
         ],
         "hint": "Hint 1: can a strictly increasing path ever revisit a cell? Hint 2: write the longest path from a cell in terms of the longest paths from its neighbours. Hint 3: that recursion has only R·C distinct arguments, so cache it; for an iterative version, process cells from the highest value down.",
         "solution": MOCK3},

        H2("03", "timed", "Timed recognition sets", "Name the pattern before you write anything"),
        P("In an online assessment or a phone screen, the first few minutes decide everything: if you recognise the pattern, the rest is implementation. These twelve problems are new statements of patterns from the course. For each one, give yourself about two minutes: write the pattern, the lesson it comes from, and the complexity, then open the answers. Do a set in one sitting under its time limit; on a second pass, implement the two you were least sure of and test them against a brute force, as the ladders do."),
        *recognition_blocks(),
        TABLE(["Wording in the problem", "Usually means"], [
            ["\"previous / next greater or smaller\"", "Monotonic stack (1.3)"],
            ["\"maximum / minimum of every window\"", "Monotonic deque (4.3)"],
            ["\"earliest time / smallest capacity such that it works\"", "Binary search on the answer (2.2)"],
            ["\"fewest moves\" on an unweighted grid or graph", "BFS (2.1)"],
            ["\"minimise the maximum along a path\"", "Bottleneck path: Dijkstra with max, or union-find by weight (2.3, 2.4)"],
            ["\"order with prerequisites\"", "Topological sort (2.5)"],
            ["\"top k\", \"k closest\", \"k-way merge\"", "Heap of size k (1.9)"],
            ["\"all combinations / arrangements\" with a rule", "Backtracking with pruning (3.8)"],
            ["\"number of ways\" or \"best total\" over choices", "Dynamic programming (3.1 to 3.5)"],
            ["\"groups that merge\", \"connected after unions\"", "Union-find (2.4)"],
        ], caption="A starting point, not a rule: the method of Lesson 0.2 still applies, and some problems combine two of these."),

        CALLOUT("scenario", "Debrief: the candidate who solved it and was not hired",
                "**Situation.** A candidate solved the rising-water problem with Dijkstra in 22 minutes, with correct code on the first run.",
                "**What happened.** The written feedback was \"lean no hire\". The candidate had started coding at minute two without asking whether the start cell's own height counted, so the interviewer had to interrupt to point out the bug; they never stated the complexity; and when asked for a second approach, they said there wasn't one. On the rubric that is strong on code, weak on understanding, testing and follow-ups.",
                "**Takeaway.** The rubric rewards the process as much as the result. In the next interview the same candidate spent four minutes clarifying, stated two approaches with costs before coding, and traced the 1 × 1 grid aloud. The code was no better; the feedback was \"strong hire\"."),
    ],
    "takeaways": [
        "Interviews score **understanding, approach, code, testing, follow-ups and communication**, not only the final answer.",
        "Budget roughly **5 / 7 / 18 / 8 / 7 minutes** for clarify, approach, code, test and follow-ups in a 45-minute slot.",
        "Each problem hides a question that **changes the solution**: ordering, duplicates, strictness, what counts at the boundary.",
        "Present the **brute force with its cost first**, then the improvement and why it is correct.",
        "Test aloud: **trace one example**, then choose edge cases deliberately: empty, single, equal values, extremes.",
        "Treat hints as **help toward a hire**: restate them and say what they change.",
        "Follow-ups probe **scale, memory and variations**; name the trade-off rather than a single answer.",
        "In assessments, **recognition is the bottleneck**: practise naming the pattern and cost in two minutes.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "Five minutes into an interview you have an idea for an O(n log n) solution. What should you do next?",
         "options": ["State the brute force and its cost, then the better idea and why it works, before coding",
                     "Start coding the O(n log n) idea immediately, since time is short and code is what counts most",
                     "Ask the interviewer whether O(n log n) is the answer they are hoping to see",
                     "Keep thinking silently until you are sure there is an O(n) solution"], "answer": 0,
         "why": "Saying the plan and its costs earns credit for approach and lets the interviewer redirect you before you spend twenty minutes coding. Coding at once risks the wrong problem, asking for the expected answer gives away the reasoning they want to see, and long silence scores badly on communication."},
        {"stem": "In the time-based store, why does get use bisect_right(times, t) − 1 rather than bisect_left?",
         "options": ["bisect_right puts equal timestamps on the left, so a value stored at exactly t is found",
                     "bisect_left would be slower, because it scans from the left end of the list",
                     "bisect_right handles an empty list, while bisect_left raises an error on one",
                     "There is no difference between the two calls whenever all of the stored timestamps are distinct"], "answer": 0,
         "why": "bisect_right returns the first index with a time greater than t, so the entry before it is the last time ≤ t, including one equal to t. bisect_left would stop before an equal time and return the previous value. Both are O(log n), both accept empty lists, and the difference matters precisely when t is a stored time."},
        {"stem": "Why is Dijkstra still correct for the rising-water problem when the path cost is the maximum cell, not the sum?",
         "options": ["Extending a path can never lower its maximum, so the greedy order stays valid",
                     "Because all elevations are distinct, every cell gets visited exactly once by the search",
                     "Dijkstra's algorithm works correctly with any cost function at all, whatever its shape",
                     "Because the grid contains no negative elevations, so no edge weight can ever be negative"], "answer": 0,
         "why": "Dijkstra's correctness needs costs that never decrease as a path grows. Max has that property, just as sums of non-negative weights do. Distinctness is irrelevant to correctness, Dijkstra fails for cost functions that can decrease, and the absence of negative values is not the real reason."},
        {"stem": "Your memoised DFS for the longest increasing path raises RecursionError on a grid with a 100,000-cell path. What is the best fix?",
         "options": ["Process cells from highest value to lowest and fill the same table iteratively",
                     "Raise the recursion limit with sys.setrecursionlimit to a very large value, so it is never reached",
                     "Remove the memoisation, which is what uses up the stack",
                     "Switch to BFS from every cell, which never recurses"], "answer": 0,
         "why": "In decreasing value order every higher neighbour is final before a cell is processed, so the same recurrence runs without recursion. Raising the limit can overflow the C stack and crash the interpreter. Removing the memo makes it exponential without reducing depth, and BFS from every cell does not compute longest paths."},
    ]},
    "interview": {"title": "In an interview", "sub": "Questions about how you work, asked in nearly every loop.", "questions": [
        {"level": "core", "q": "You are stuck and cannot see a better approach than the brute force. What do you do?",
         "strong": "A strong answer keeps talking, codes the brute force if time demands, and uses structure to look for the improvement.",
         "answer": [P("I say so, and state the brute force and its cost, so there is a correct baseline on the table. Then I look for the waste in it: what does it recompute, what does it scan repeatedly, and is there a monotone property I could binary search? I try a smaller or special case, such as sorted input or k = 1, and see what changes. If a few minutes pass, I propose coding the brute force cleanly and improving it afterwards, which guarantees working code and often reveals the optimisation. If the interviewer offers a hint, I restate it and say what it changes.")]},
        {"level": "core", "q": "How do you test your code in an interview without running it?",
         "strong": "A strong answer traces a small example with variable values, then picks edge cases by category.",
         "answer": [P("First I trace the given example by hand, writing the values of the key variables at each step, which catches most logic errors. Then I choose edge cases by category: empty and single-element input; all values equal; already sorted and reverse sorted; the extremes of the constraints; and anything the problem's wording made special, such as a time exactly equal to a stored one. For each, I state what the code does rather than just claiming it works. If I find a bug, I fix it and re-trace the case that exposed it.")]},
        {"level": "advanced", "q": "You finish with ten minutes left. What do you do with them?",
         "strong": "A strong answer tests more, improves clarity, and raises follow-ups the interviewer may be planning.",
         "answer": [P("I spend them on the dimensions that are not yet strong. I run one more edge case aloud, and tidy names or extract a helper if the code is hard to follow. Then I raise follow-ups myself: how the solution behaves at ten times the input, what changes if the data streams in or does not fit in memory, and which assumption from the clarifying questions would break it. That shows the judgement the follow-up section is designed to find, and often uses the time better than waiting for the interviewer's next question.")]},
    ]},
}

emit(lesson, "courses/dsa/lessons/06_ladder/5.4.js", "Mock Interviews and Timed Sets")
