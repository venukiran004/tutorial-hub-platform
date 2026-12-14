"""Lesson 3.8 — Backtracking: Subsets, Permutations and Search with Pruning."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lessonkit import (CALLOUT, H2, H3, P, TABLE, TRACE, UL, VIZ, code, emit, solution)

W = 560


def tree_slots(depth=4):
    nodes, edges = [], []
    for i in range(2 ** depth - 1):
        d = (i + 1).bit_length() - 1
        p = i - (2 ** d - 1)
        nodes.append({"id": str(i), "x": round((p + 0.5) * (W - 40) / 2 ** d + 20, 1), "y": 26 + d * 60})
        if i:
            edges.append([str((i - 1) // 2), str(i), "skip" if i % 2 == 1 else f"+{[1, 2, 3][d - 1]}"])
    return nodes, edges


def subset_frames(nums):
    fr, out = [], []
    seen = {}

    def label(path):
        return "".join(map(str, path)) or "∅"

    def go(i, slot, path):
        seen[slot] = label(path)
        on = {}
        k = slot
        while True:
            on[str(k)] = "accent"
            if k == 0:
                break
            k = (k - 1) // 2
        on[str(slot)] = "crit"
        edges = {}
        k = slot
        while k:
            edges[f"{(k - 1) // 2}-{k}"] = "accent"
            k = (k - 1) // 2
        hidden = {str(s): "hide" for s in range(15) if s not in seen}
        if i == len(nums):
            out.append(label(path))
            fr.append({"nodes": {**hidden, **{str(s): "good" for s in seen if seen[s] in out and s >= 7}, **on, str(slot): "good"},
                       "edges": edges, "text": {str(s): seen.get(s, "") for s in range(15)},
                       "rows": [{"label": "path", "items": list(path)}, {"label": "output", "items": list(out)}],
                       "note": f"A leaf: every element has been decided, so record a copy of the path, {label(path)}. Then return, which undoes the last choice."})
            return
        fr.append({"nodes": {**hidden, **{str(s): "good" for s in seen if s >= 7}, **on}, "edges": edges,
                   "text": {str(s): seen.get(s, "") for s in range(15)},
                   "rows": [{"label": "path", "items": list(path)}, {"label": "output", "items": list(out)}],
                   "note": f"Decide element {nums[i]}: first skip it (left branch), then take it (right branch)." if i else
                           "The decision tree for subsets of [1, 2, 3]: at depth d, decide whether to include the d-th element. Left edges skip it, right edges take it."})
        go(i + 1, 2 * slot + 1, path)
        path.append(nums[i])
        go(i + 1, 2 * slot + 2, path)
        path.pop()
    go(0, 0, [])
    fr.append({"nodes": {str(s): "good" for s in range(7, 15)}, "text": {str(s): seen.get(s, "") for s in range(15)},
               "rows": [{"label": "output", "items": list(out)}],
               "note": f"All {len(out)} = 2³ leaves visited, one subset each. The path list was shared and mutated throughout; each leaf appended a copy."})
    return fr


def queens_frames(n=4):
    fr = []
    board = [["" for _ in range(n)] for _ in range(n)]
    cols, d1, d2 = set(), set(), set()

    def snap(note, cur=None, bad=None, good=False):
        f = {"cells": [row[:] for row in board], "note": note}
        if cur:
            f["cur"] = cur
        if bad:
            f["dim"] = bad
        if good:
            f["good"] = [[r, c] for r in range(n) for c in range(n) if board[r][c]]
        fr.append(f)

    def attacked(r):
        return [[r, c] for c in range(n) if c in cols or r - c in d1 or r + c in d2]

    def go(r):
        if r == n:
            snap("All four rows hold a queen and none attacks another: a solution. Stop here (to count every solution, record it and keep going).", good=True)
            return True
        for c in range(n):
            if c in cols or r - c in d1 or r + c in d2:
                continue
            board[r][c] = "Q"; cols.add(c); d1.add(r - c); d2.add(r + c)
            snap(f"Row {r}: column {c} is not attacked (greyed squares are), so place a queen there and move to row {r + 1}.", [r, c], [x for x in attacked(r) if x != [r, c]])
            if go(r + 1):
                return True
            board[r][c] = ""; cols.discard(c); d1.discard(r - c); d2.discard(r + c)
            snap(f"Every square in row {r + 1} is attacked, or each one led to a dead end. Undo the queen at row {r}, column {c}, and try the next column.", [r, c])
        return False

    snap("4-Queens: one queen per row, so the only choice at each row is the column. A square is unusable if its column or either diagonal already has a queen.")
    go(0)
    return fr


S_NODES, S_EDGES = tree_slots(4)

GEN = code("generate.py — subsets, combinations and permutations from one template", '''
import itertools, math

def subsets(nums):
    out, path = [], []
    def go(i):
        if i == len(nums):
            out.append(path[:])               # a copy: path keeps changing after this
            return
        go(i + 1)                             # choice 1: skip nums[i]
        path.append(nums[i])                  # choice 2: take it...
        go(i + 1)
        path.pop()                            # ...and undo, so the caller sees path unchanged
    go(0)
    return out

def combinations(nums, k):
    out, path = [], []
    def go(start):
        if len(path) == k:
            out.append(path[:]); return
        for i in range(start, len(nums)):
            if len(nums) - i < k - len(path):  # prune: not enough elements left to finish
                break
            path.append(nums[i]); go(i + 1); path.pop()
    go(0)
    return out

def permutations(nums):
    out, path, used = [], [], [False] * len(nums)
    def go():
        if len(path) == len(nums):
            out.append(path[:]); return
        for i, x in enumerate(nums):
            if not used[i]:
                used[i] = True; path.append(x)
                go()
                path.pop(); used[i] = False
    go()
    return out

def permutations_unique(nums):
    nums, out, path, used = sorted(nums), [], [], [False] * len(nums)
    def go():
        if len(path) == len(nums):
            out.append(path[:]); return
        for i, x in enumerate(nums):
            if used[i]:
                continue
            if i and nums[i] == nums[i - 1] and not used[i - 1]:
                continue                      # equal values are used in order, so each arrangement appears once
            used[i] = True; path.append(x); go(); path.pop(); used[i] = False
    go()
    return out

print(subsets([1, 2, 3]))
print(combinations([1, 2, 3, 4], 2))
print(permutations([1, 2, 3]))
print(permutations_unique([1, 1, 2]))

nums = list(range(8))
assert sorted(map(tuple, subsets(nums))) == sorted(t for r in range(9) for t in itertools.combinations(nums, r))
assert sorted(map(tuple, combinations(nums, 3))) == sorted(itertools.combinations(nums, 3))
assert sorted(map(tuple, permutations(nums))) == sorted(itertools.permutations(nums))
assert sorted(map(tuple, permutations_unique([1, 1, 2, 2, 3]))) == sorted(set(itertools.permutations([1, 1, 2, 2, 3])))
print(f"n = 8: {len(subsets(nums))} subsets (2^8), {len(combinations(nums, 3))} 3-combinations (C(8,3) = {math.comb(8, 3)}), "
      f"{len(permutations(nums)):,} permutations (8! = {math.factorial(8):,}); all match itertools")
''')

ALIAS = code("alias.py — the bug every backtracking beginner writes once", '''
def subsets_wrong(nums):
    out, path = [], []
    def go(i):
        if i == len(nums):
            out.append(path)                  # appends the SAME list object every time
            return
        go(i + 1)
        path.append(nums[i]); go(i + 1); path.pop()
    go(0)
    return out

print(subsets_wrong([1, 2, 3]))
''')

PRUNE = code("prune.py — combination sum, with and without pruning, counted", '''
import time

def combination_sum(cands, target, prune):
    cands = sorted(cands)
    out, path, nodes = [], [], 0
    def go(start, remaining):
        nonlocal nodes
        nodes += 1
        if remaining == 0:
            out.append(path[:]); return
        if remaining < 0:
            return
        for i in range(start, len(cands)):
            if prune and cands[i] > remaining:
                break                         # sorted: every later candidate is too big as well
            path.append(cands[i])
            go(i, remaining - cands[i])       # i, not i + 1: a candidate may be reused
            path.pop()
    go(0, target)
    return out, nodes

print(combination_sum([2, 3, 6, 7], 7, True)[0])
for target in (30, 40, 50):
    cands = list(range(3, 31))
    t = time.perf_counter(); a, na = combination_sum(cands, target, False); ta = time.perf_counter() - t
    t = time.perf_counter(); b, nb = combination_sum(cands, target, True); tb = time.perf_counter() - t
    assert a == b
    print(f"target {target}: {len(a):>5} answers   no pruning {na:>9,} nodes {ta * 1000:6.0f} ms   pruned {nb:>7,} nodes {tb * 1000:5.0f} ms")
''')

QUEENS = code("queens.py — N-Queens with O(1) attack checks, counted", '''
import time

def n_queens(n):
    cols, diag, anti = set(), set(), set()     # r - c is constant on a diagonal, r + c on an anti-diagonal
    count = nodes = 0
    def go(r):
        nonlocal count, nodes
        nodes += 1
        if r == n:
            count += 1; return
        for c in range(n):
            if c in cols or r - c in diag or r + c in anti:
                continue                      # pruned: this square is attacked
            cols.add(c); diag.add(r - c); anti.add(r + c)
            go(r + 1)
            cols.remove(c); diag.remove(r - c); anti.remove(r + c)
    go(0)
    return count, nodes

def n_queens_scan(n):                         # same search, but checks attacks by scanning placed queens
    placed, count = [], 0
    def ok(r, c):
        return all(c != pc and abs(r - pr) != abs(c - pc) for pr, pc in enumerate(placed))
    def go(r):
        nonlocal count
        if r == n:
            count += 1; return
        for c in range(n):
            if ok(r, c):
                placed.append(c); go(r + 1); placed.pop()
    go(0)
    return count

print(f"{'n':>3}{'solutions':>11}{'nodes':>11}{'n^n placements':>18}{'sets ms':>9}{'scan ms':>9}")
for n in range(4, 11):
    t = time.perf_counter(); cnt, nodes = n_queens(n); ts = time.perf_counter() - t
    t = time.perf_counter(); cnt2 = n_queens_scan(n); tc = time.perf_counter() - t
    assert cnt == cnt2
    print(f"{n:>3}{cnt:>11}{nodes:>11,}{n ** n:>18,}{ts * 1000:>9.0f}{tc * 1000:>9.0f}")
''')

SUDOKU = code("sudoku.py — constraint sets, and choosing the most constrained cell", '''
import time

PUZZLES = {
    "newspaper": "53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79",
    "hard":      "8..........36......7..9.2...5...7.......457.....1...3...1....68..85...1..9....4..",
}

def solve(text, most_constrained):
    grid = [0 if ch == "." else int(ch) for ch in text]
    rows, cols, boxes = [set() for _ in range(9)], [set() for _ in range(9)], [set() for _ in range(9)]
    empty = []
    for i, v in enumerate(grid):
        r, c = divmod(i, 9)
        if v: rows[r].add(v); cols[c].add(v); boxes[r // 3 * 3 + c // 3].add(v)
        else: empty.append(i)
    nodes = 0

    def options(i):
        r, c = divmod(i, 9)
        return 9 - len(rows[r] | cols[c] | boxes[r // 3 * 3 + c // 3])

    def go():
        nonlocal nodes
        nodes += 1
        if not empty:
            return True
        k = min(range(len(empty)), key=lambda k: options(empty[k])) if most_constrained else 0
        empty[k], empty[-1] = empty[-1], empty[k]
        i = empty.pop()
        r, c = divmod(i, 9); b = r // 3 * 3 + c // 3
        for v in range(1, 10):
            if v in rows[r] or v in cols[c] or v in boxes[b]:
                continue
            grid[i] = v; rows[r].add(v); cols[c].add(v); boxes[b].add(v)
            if go():
                return True
            grid[i] = 0; rows[r].discard(v); cols[c].discard(v); boxes[b].discard(v)
        empty.append(i)                       # restore the list exactly as the caller left it
        empty[k], empty[-1] = empty[-1], empty[k]
        return False

    solved = go()
    return solved, nodes, grid

for name, text in PUZZLES.items():
    for mc in (False, True):
        t = time.perf_counter(); ok, nodes, grid = solve(text, mc); dt = time.perf_counter() - t
        assert ok and all(grid[i] == int(ch) for i, ch in enumerate(text) if ch != ".")
        assert all(len({grid[r * 9 + c] for c in range(9)}) == 9 for r in range(9))
        print(f"{name:<10} {'most constrained' if mc else 'next empty cell':<17} {nodes:>9,} nodes {dt * 1000:7.0f} ms")
''')

WORD = code("word_search.py — backtracking on a grid: mark, explore, unmark", '''
def exists(board, word):
    R, C = len(board), len(board[0])
    def go(r, c, k):
        if k == len(word):
            return True
        if not (0 <= r < R and 0 <= c < C) or board[r][c] != word[k]:
            return False
        saved, board[r][c] = board[r][c], "#"           # mark: this cell is on the current path
        found = any(go(r + dr, c + dc, k + 1) for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)))
        board[r][c] = saved                             # unmark on the way back, found or not
        return found
    return any(go(r, c, 0) for r in range(R) for c in range(C))

board = [list("ABCE"), list("SFCS"), list("ADEE")]
for w in ("ABCCED", "SEE", "ABCB", "ADFBCCE"):
    print(f"{w:<8} {exists(board, w)}")
print("board unchanged:", ["".join(r) for r in board])
''')

PART_SOL = solution("k_partition.py", '''
import itertools, random, time

def can_partition(nums, k):
    """Split nums into k groups with equal sums. Backtracking with three prunings."""
    total = sum(nums)
    if k <= 0 or total % k:
        return False
    target = total // k
    nums = sorted(nums, reverse=True)             # big items first: failures show up early
    if nums and nums[0] > target:
        return False
    buckets = [0] * k
    def go(i):
        if i == len(nums):
            return True                           # every bucket is target: sums add up
        tried = set()
        for b in range(k):
            if buckets[b] + nums[i] > target or buckets[b] in tried:
                continue                          # too full, or same state as a bucket already tried
            tried.add(buckets[b])
            buckets[b] += nums[i]
            if go(i + 1):
                return True
            buckets[b] -= nums[i]
        return False
    return go(0)

def brute(nums, k):                               # try every assignment of items to groups: k^n
    if sum(nums) % k: return False
    t = sum(nums) // k
    for assign in itertools.product(range(k), repeat=len(nums)):
        sums = [0] * k
        for x, g in zip(nums, assign): sums[g] += x
        if all(s == t for s in sums): return True
    return False

random.seed(12)
for _ in range(1_500):
    nums = [random.randint(1, 9) for _ in range(random.randint(1, 8))]
    k = random.randint(1, 4)
    assert can_partition(nums, k) == brute(nums, k), (nums, k)
print("1,500 random cases agree with trying every assignment")
print(can_partition([4, 3, 2, 3, 5, 2, 1], 4), can_partition([1, 2, 3, 4], 3))

nums = [random.randint(1, 60) for _ in range(24)]
nums.append(-sum(nums) % 4 or 4)                  # make the total divisible by 4
t = time.perf_counter(); r = can_partition(nums, 4); dt = time.perf_counter() - t
print(f"25 numbers into 4 groups: {r} in {dt * 1000:.0f} ms (brute force would try 4^25 = {4 ** 25:,} assignments)")
''', [
    P("The decision at each step is which bucket the next number goes into. Three prunings make it practical. **Largest first**: a big number that cannot fit anywhere fails at depth 1 instead of depth 20. **Never overfill**: skip a bucket the number would push past the target. **Skip equivalent buckets**: two buckets with the same current sum lead to identical subtrees, so try only one of them; in particular, all the empty buckets at the start count once, which removes the k! relabellings of every solution."),
    P("When every number has been placed without overfilling, each bucket must equal the target exactly, because the totals add up. So no final check is needed."),
    P("The brute force tries all kⁿ assignments; it is only usable up to about eight numbers, which is plenty to cross-check the pruned search on 1,500 random cases. The pruned search answers 25 numbers in milliseconds. It is still exponential in the worst case, since the problem is NP-hard; the pruning changes which inputs are hard, not the worst case."),
])

lesson = {
    "id": "3.8",
    "lede": "Backtracking searches a tree of decisions depth-first: **make a choice, explore everything that follows from it, then undo the choice and try the next.** One template, with small changes, generates every subset, combination and permutation, and with a validity check it solves constraint puzzles such as N-Queens and Sudoku. The cost is the number of nodes visited, which is exponential, so the craft is **pruning**: refusing to enter a branch that cannot lead to an answer. This lesson steps through the decision tree, builds each generator against itertools, and measures every pruning in nodes and milliseconds.",
    "objectives": [
        "Draw the decision tree for a problem and write the choose-explore-unchoose template for it",
        "Generate subsets, combinations and permutations, including inputs with duplicates",
        "Prune branches by sorting, bounds and equivalent states, and measure the effect",
        "Solve constraint search (N-Queens, Sudoku, word search) with O(1) validity checks",
        "Estimate a backtracking solution's cost from its branching factor and depth",
    ],
    "prerequisites": ["3.1", "2.8"],
    "blocks": [
        H2("01", "template", "Decisions, as a tree", "Choose, explore, unchoose"),
        P("Every backtracking problem is a sequence of decisions. For subsets of [1, 2, 3] the decisions are \"include 1?\", \"include 2?\", \"include 3?\": three binary choices, so a tree with 2³ = 8 leaves, one per subset. Depth-first search walks that tree holding a single mutable **path**: each step appends a choice, recurses, and pops it on return, so the path always describes the node you are standing at."),
        TRACE("graph", "Subsets of [1, 2, 3] as a decision tree",
              "Blue is the current path from the root, red the node being visited, green the leaves already recorded. Node labels are the elements chosen so far. The path is one list mutated in place; returning from a call pops the last choice, which is the \"backtrack\".",
              subset_frames([1, 2, 3]), nodes=S_NODES, edges=S_EDGES, width=W, height=220),
        GEN,
        TABLE(["Problem", "Decision at each level", "Leaves", "Template change"], [
            ["Subsets", "Take or skip element i", "2ⁿ", "Two recursive calls, or a loop from `start`"],
            ["Combinations (k of n)", "Which element comes next, from `start` onward", "C(n, k)", "Loop from `start`, recurse with i + 1"],
            ["Permutations", "Which unused element comes next", "n!", "Loop over all, skip used ones"],
            ["Combination sum (reuse allowed)", "Which candidate next, from `start`", "Varies", "Recurse with i, not i + 1"],
            ["With duplicate inputs", "As above", "Fewer", "Sort; skip a value equal to its left neighbour at the same level"],
        ]),
        CALLOUT("trap", "Appending the path instead of a copy",
                "The path is one list reused across the whole search. `out.append(path)` stores a reference to it, so every entry in the output is the same list, and when the search finishes it has been popped back to empty:",
                ALIAS,
                "Append `path[:]` (or `list(path)`, or `tuple(path)`) to record its contents at that moment."),

        H2("02", "pruning", "Pruning", "The search space is fixed; the part you visit is not"),
        P("Backtracking's cost is the number of nodes visited times the work per node. You cannot change the tree, but you can refuse to enter subtrees that cannot contain an answer. The standard prunings are: **sort, then stop early** when a candidate is already too large; **bound** the remaining budget (not enough elements left to reach k); **check constraints before recursing**, not at the leaf; and **skip equivalent states** that lead to identical subtrees."),
        PRUNE,
        P("Both versions find the same answers. Without pruning, the search recurses until the remaining total goes negative, so it explores every over-budget branch one step deep; with candidates sorted, one comparison abandons the rest of the loop. The pruned search visits about 15 times fewer nodes and runs about ten times faster, at every target tried."),

        H2("03", "constraints", "Constraint search", "N-Queens and Sudoku"),
        P("In N-Queens, place n queens on an n×n board so none attack each other. One queen per row is forced, so the decision at row r is the column. A square is unusable if its column, its diagonal (r − c constant) or its anti-diagonal (r + c constant) is taken. Keeping those three as sets makes each check O(1) instead of a scan over the queens already placed."),
        TRACE("grid", "4-Queens, placing and backtracking",
              "Red is the queen just placed or removed; grey squares in its row are attacked by queens above. When a row has no safe square, the search undoes the previous row's queen and tries that row's next column. The first solution appears after four undos, three of them in a row as the search retreats all the way to row 0.",
              queens_frames(4), rowLabels=["row 0", "row 1", "row 2", "row 3"], colLabels=["c0", "c1", "c2", "c3"]),
        QUEENS,
        P("The solution counts are the known sequence: 2, 10, 4, 40, 92, 352, 724. Pruning attacked squares keeps the tree tiny compared with the n^n ways to put one queen in each row: for n = 10, about 35,000 nodes instead of 10 billion placements. The set-based check and the scan give identical counts; the sets are several times faster at n = 10 because each check is O(1) instead of O(r)."),
        P("Sudoku is the same search with more constraints: each empty cell is a decision, each digit a choice, and row, column and box sets rule out digits in O(1). The order in which you fill cells matters: picking the **most constrained** cell, the one with the fewest legal digits, catches dead ends early."),
        SUDOKU,
        CALLOUT("tradeoff", "Fewer nodes is not always less time",
                "On the hard puzzle, choosing the most constrained cell visits about seven times fewer nodes, yet it takes longer, because every node now scans all empty cells and builds set unions to find the most constrained one. A pruning pays off only when the work it saves exceeds the work it costs at every node. Real solvers keep candidate counts updated incrementally, which makes the choice cheap, and add constraint propagation (fill any cell with one candidate immediately) so the search often needs no branching at all."),
        H3("Mazes and grids"),
        P("Path problems on a grid, such as finding a word in a letter grid or a route through a maze, are backtracking where the decision is the next direction. Mark the cell as used before recursing and **restore it afterwards**, whether or not the branch succeeded, so other paths can use it."),
        WORD,

        H2("04", "cost", "What it costs", "Count the nodes, then multiply by the work per node"),
        TABLE(["Problem", "Nodes, roughly", "Work per leaf", "Total"], [
            ["Subsets of n", "2ⁿ⁺¹", "O(n) to copy the path", "O(n · 2ⁿ)"],
            ["Permutations of n", "e · n!", "O(n) copy", "O(n · n!)"],
            ["Combinations, k of n", "O(C(n, k) · k) with the bound pruning", "O(k) copy", "O(k · C(n, k))"],
            ["N-Queens", "Far below n^n with attack pruning", "O(1) checks", "Exponential; tens of thousands of nodes at n = 10"],
            ["Sudoku", "Depends on the puzzle and the cell order", "O(1) checks, more with heuristics", "Exponential worst case"],
        ], "When the output itself is exponential (all subsets, all permutations), no algorithm can do better than the size of the output, so a backtracking generator is already optimal. When only one answer or a count is needed, pruning and memoisation (Lesson 3.1) are where the speed comes from."),
        CALLOUT("insight", "Backtracking or dynamic programming?",
                "If the question asks for **every** solution, you must enumerate them: backtracking. If it asks for the **number** of solutions or the **best** one, and the state after a sequence of choices can be summarised by a few numbers (an index and a remaining sum), the same subtrees recur and memoising them turns the search into DP (Lesson 3.4's subset sum is combination sum with a cache). If the state is a whole board, it does not repeat usefully, and backtracking with pruning is what is left."),

        {"t": "exercise", "kind": "Challenge", "title": "Partition into k equal-sum groups", "difficulty": "advanced", "minutes": 35,
         "body": [P("Given a list of positive integers and k, decide whether the numbers can be split into k groups with equal sums. For example [4, 3, 2, 3, 5, 2, 1] with k = 4 can: (5), (1, 4), (2, 3), (2, 3). Handle up to about 25 numbers quickly.")],
         "requirements": [
             "Reject impossible inputs immediately: a total not divisible by k, or a number larger than the target",
             "Backtrack over which group each number joins, never overfilling a group",
             "Prune equivalent states, so groups with equal current sums are tried once",
             "Agreement with a brute force over all kⁿ assignments on 1,500 small random cases",
         ],
         "hint": "Sort the numbers in decreasing order. At each step, two groups that currently hold the same sum are interchangeable: try only the first of them.",
         "solution": PART_SOL},

        CALLOUT("scenario", "Incident: the rota solver that never finished on Fridays",
                "**Symptom.** A hospital rota generator produced next week's shifts in under a minute most weeks. On Fridays, when part-time staff submitted availability, it ran until the job was killed after six hours.",
                "**Mechanism.** It assigned staff to shifts by backtracking, filling shifts in calendar order and checking all the rules only when a full week was assigned. Extra availability rules made most complete assignments invalid, but each was discovered only at a leaf, after exploring the whole subtree above it. The search was visiting billions of nodes that one early check would have cut off.",
                "**Fix.** Each rule (maximum hours, rest between shifts, required skills) was checked incrementally as each shift was filled, the most constrained shift (fewest eligible staff) was filled first, and the search got a time budget, returning the best rota so far with a warning. Friday runs finished in 40 seconds. The team later moved the hardest instances to a constraint solver, which does the same thing with much better propagation."),
    ],
    "takeaways": [
        "Backtracking is depth-first search over a **tree of decisions**: choose, explore, unchoose.",
        "One mutable path is shared by the whole search; **append a copy** (`path[:]`) when recording it.",
        "Subsets branch take-or-skip (2ⁿ), combinations loop from a **start index**, permutations loop over **unused** elements (n!).",
        "With duplicate inputs, **sort and skip** a value equal to its left neighbour at the same level.",
        "Cost is **nodes visited × work per node**; pruning shrinks the first factor.",
        "Prune by **sorting and breaking early**, by bounds on what remains, and by **skipping equivalent states**.",
        "Check constraints **before recursing**, not at the leaf, and keep them in sets so each check is O(1).",
        "N-Queens: columns, **r − c** and **r + c** identify every attack line; about 35,000 nodes for n = 10.",
        "A heuristic can visit **fewer nodes and still be slower** if choosing costs more than it saves.",
        "If only a count or an optimum is needed and the state repeats, **memoise**: backtracking becomes DP.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "Your subsets function returns [[], [], [], [], [], [], [], []]. What is the most likely bug?",
         "options": ["It appends the shared path list instead of a copy of it", "It forgets to pop after the recursive call returns", "It starts the inner loop at 0 instead of at the start index", "It recurses with i instead of i + 1"], "answer": 0,
         "why": "Every entry is the same list object, emptied by the final pops, so all show []. A missing pop would leave entries growing, not empty; a wrong loop start produces duplicates, not empties; recursing with i allows reuse and would produce longer lists."},
        {"stem": "In N-Queens, which value is the same for every square on one diagonal running down and to the right?",
         "options": ["r + c", "r − c", "r × c", "max(r, c)"], "answer": 1,
         "why": "Moving down-right adds 1 to both r and c, so r − c is unchanged; r + c is constant on the other diagonal. A product or a maximum changes along both diagonals, so neither identifies an attack line."},
        {"stem": "Combination sum sorts the candidates and breaks out of the loop when a candidate exceeds the remaining target. Why is breaking safe?",
         "options": ["Every later candidate is at least as large, so none can fit", "The loop has already found every answer by that point", "Python's for loop would raise an error after that point", "Sorting guarantees that the first answer found is the best one"], "answer": 0,
         "why": "Sorted order means all later candidates are no smaller, so each would also exceed the remaining target. Answers may still exist in other branches, the loop would not raise, and sorting does not make the first answer best."},
        {"stem": "When should a backtracking search be replaced by memoised dynamic programming?",
         "options": ["When you need a count or an optimum and the same small state recurs", "Whenever the decision tree grows to more than a million nodes in total", "Whenever you need every solution listed out, not just one of them", "When the input is sorted, because sorted input makes states repeat"], "answer": 0,
         "why": "Memoisation helps only when identical states recur and you need a summary (a count, a best value) rather than every solution. Tree size alone does not make states repeat, listing every solution requires enumeration, and sorting the input does not create repeated states."},
    ]},
    "interview": {"title": "In an interview", "sub": "Draw the decision tree before you write the recursion.", "questions": [
        {"level": "core", "q": "Generate all permutations of a list that may contain duplicates, without producing duplicates.",
         "strong": "A strong answer sorts, uses a used-array, and explains the skip rule; it gives O(n · n!) and avoids building a set of results.",
         "answer": [P("Sort the list, then backtrack choosing an unused element for each position. To avoid duplicates, skip element i if it equals element i − 1 and i − 1 is not currently used: that forces equal values to be used in their sorted order, so each distinct arrangement is produced once. That beats generating everything and deduplicating with a set, which wastes the work and the memory. The cost is O(n · n!) in the worst case, which is the size of the output, so it is optimal.")]},
        {"level": "core", "q": "How do you make a backtracking solution faster?",
         "strong": "A strong answer names concrete prunings and ordering heuristics, and knows when to switch to DP.",
         "answer": [P("Reduce nodes visited: sort so I can stop a loop as soon as a choice is too large; check constraints as I go instead of at the leaf; keep constraint state in sets or bitmasks so checks are O(1); skip states equivalent to ones already tried; and choose the most constrained decision first so dead ends appear near the root. Then reduce work per node, avoiding copies until a leaf. If the answer is a count or an optimum and the state is small, memoise and it becomes dynamic programming.")]},
        {"level": "advanced", "q": "Your Sudoku solver uses the most-constrained-cell heuristic and visits ten times fewer nodes, but it is slower. Explain.",
         "strong": "A strong answer separates nodes from work per node and proposes incremental bookkeeping.",
         "answer": [P("Total time is nodes times work per node. Choosing the most constrained cell by scanning every empty cell and computing set unions costs O(81) work at every node, which can outweigh a ten-fold cut in nodes. The fix is to maintain each cell's candidate count incrementally, updating only the 20 peers of a cell when it is filled or cleared, or to use bitmasks so a candidate set is one integer. Adding propagation, such as filling any cell with a single candidate immediately, often removes the branching entirely.")]},
    ]},
}

emit(lesson, "courses/dsa/lessons/03_recursion/3.8.js", "Backtracking: Subsets, Permutations and Search with Pruning")
