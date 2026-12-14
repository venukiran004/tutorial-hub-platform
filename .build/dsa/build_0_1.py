"""Lesson 0.1 — Complexity Analysis: Counting What Grows."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lessonkit import (CALLOUT, H2, P, TABLE, UL, VIZ, code, emit, solution)


# ------------------------------------------------------------- growth chart
def growth_svg() -> str:
    W, H, L, B, T = 640, 330, 64, 290, 18          # plot area: x L..600, y T..B
    xr, yr = (0, 6), (0, 12)                        # log10 n, log10 steps
    X = lambda lx: L + (lx - xr[0]) / (xr[1] - xr[0]) * (600 - L)
    Y = lambda ly: B - (ly - yr[0]) / (yr[1] - yr[0]) * (B - T)
    s = [f'<svg viewBox="0 0 {W} {H}" width="100%" role="img" aria-label="Growth rates on log-log axes">']
    for e in range(0, 7):
        s.append(f'<line x1="{X(e):.1f}" y1="{T}" x2="{X(e):.1f}" y2="{B}" class="s-stroke" stroke-width="0.5" style="opacity:.5"/>')
        s.append(f'<text x="{X(e):.1f}" y="{B + 16}" text-anchor="middle" class="s-sub">10^{e}</text>')
    for e in range(0, 13, 2):
        s.append(f'<line x1="{L}" y1="{Y(e):.1f}" x2="600" y2="{Y(e):.1f}" class="s-stroke" stroke-width="0.5" style="opacity:.5"/>')
        s.append(f'<text x="{L - 6}" y="{Y(e) + 4:.1f}" text-anchor="end" class="s-sub">10^{e}</text>')
    s.append(f'<text x="{(L + 600) / 2}" y="{H - 4}" text-anchor="middle" class="s-sub">input size n</text>')
    s.append(f'<text x="14" y="{(T + B) / 2}" text-anchor="middle" class="s-sub" transform="rotate(-90 14 {(T + B) / 2})">steps</text>')
    # the budget line: about 10^7 simple Python steps in a second
    s.append(f'<line x1="{L}" y1="{Y(7):.1f}" x2="600" y2="{Y(7):.1f}" style="stroke:var(--crit);stroke-dasharray:6 4" stroke-width="1.4"/>')
    s.append(f'<text x="{L + 6}" y="{Y(7) - 6:.1f}" class="s-sub" style="fill:var(--crit)">about one second of plain Python loop steps</text>')
    curves = [
        ("log n", lambda n: max(1.0, math.log2(n)), "--teal"),
        ("n", lambda n: n, "--good"),
        ("n log n", lambda n: n * max(1.0, math.log2(n)), "--accent"),
        ("n²", lambda n: n ** 2, "--warn"),
        ("n³", lambda n: n ** 3, "--violet"),
        ("2ⁿ", lambda n: 2.0 ** n if n < 60 else 1e30, "--crit"),
    ]
    for name, f, col in curves:
        pts, last = [], None
        for i in range(0, 601):
            lx = i / 100
            n = 10 ** lx
            v = f(n)
            ly = math.log10(v) if v > 0 else 0
            if ly > yr[1]:
                break
            pts.append(f"{X(lx):.1f},{Y(ly):.1f}")
            last = (X(lx), Y(ly))
        s.append(f'<polyline points="{" ".join(pts)}" fill="none" style="stroke:var({col})" stroke-width="2.2"/>')
        lx, ly = last
        dx = 6 if lx < 590 else -4
        anchor = "start" if lx < 590 else "end"
        s.append(f'<text x="{lx + dx:.1f}" y="{ly - 4:.1f}" text-anchor="{anchor}" class="s-label" style="fill:var({col})">{name}</text>')
    s.append("</svg>")
    return "\n".join(s)


# --------------------------------------------------- merge sort recursion tree
def recursion_tree_svg() -> str:
    W = 640
    s = [f'<svg viewBox="0 0 {W} 250" width="100%" role="img" aria-label="Recursion tree of merge sort on 8 items">']
    sizes = [8, 4, 2, 1]
    for lvl, size in enumerate(sizes):
        count = 8 // size
        y = 20 + lvl * 56
        span = 470 / count
        for k in range(count):
            x = 20 + k * span
            w = span - 8
            s.append(f'<rect x="{x:.1f}" y="{y}" width="{w:.1f}" height="30" rx="6" class="s-fill s-stroke" stroke-width="1"/>')
            s.append(f'<text x="{x + w / 2:.1f}" y="{y + 20}" text-anchor="middle" class="s-mono">n/{8 // size if size < 8 else 1}</text>' if size < 8 else
                     f'<text x="{x + w / 2:.1f}" y="{y + 20}" text-anchor="middle" class="s-mono">n</text>')
            if lvl < 3:
                for c in range(2):
                    cx = 20 + (2 * k + c) * (470 / (count * 2)) + (470 / (count * 2) - 8) / 2
                    s.append(f'<line x1="{x + w / 2:.1f}" y1="{y + 30}" x2="{cx:.1f}" y2="{y + 56}" class="s-stroke" stroke-width="1"/>')
        work = f"{count} × n/{count} = n" if count > 1 else "1 × n = n"
        s.append(f'<text x="505" y="{y + 20}" class="s-label" style="fill:var(--accent)">{work}</text>')
    s.append('<text x="505" y="246" class="s-sub">log₂ n levels × n per level</text>')
    s.append('<text x="20" y="246" class="s-sub">each box: the merge work done for a sub-array of that size</text>')
    s.append("</svg>")
    return "\n".join(s)


COUNT = code("counting.py — count the inner statement, then read the doubling ratio", '''
import math

def single(n):
    c = 0
    for i in range(n):
        c += 1
    return c

def nested_full(n):
    c = 0
    for i in range(n):
        for j in range(n):
            c += 1
    return c

def nested_triangle(n):
    c = 0
    for i in range(n):
        for j in range(i):            # 0 + 1 + ... + (n-1) = n(n-1)/2
            c += 1
    return c

def halving(n):
    c, i = 0, n
    while i > 1:
        i //= 2                       # how many halvings reach 1? log2(n)
        c += 1
    return c

def n_times_halving(n):
    c = 0
    for i in range(n):
        j = 1
        while j < n:                  # log2(n) steps, n times
            j *= 2
            c += 1
    return c

def doubling_outer(n):
    c, i = 0, 1
    while i < n:
        for j in range(i):            # 1 + 2 + 4 + ... < 2n: a geometric series
            c += 1
        i *= 2
    return c

cases = [(single, "n"), (nested_full, "n²"), (nested_triangle, "n(n-1)/2"),
         (halving, "log₂ n"), (n_times_halving, "n log₂ n"), (doubling_outer, "< 2n")]
print(f"{'loop shape':<18}{'n=1000':>10}{'n=2000':>10}{'n=4000':>11}{'ratio 4000/2000':>17}   formula")
for f, formula in cases:
    c = [f(n) for n in (1000, 2000, 4000)]
    print(f"{f.__name__:<18}{c[0]:>10,}{c[1]:>10,}{c[2]:>11,}{c[2] / c[1]:>17.2f}   {formula}")
''')

CASES = code("cases.py — one algorithm, three inputs, three different costs", '''
import random

def insertion_sort_comparisons(a):
    a, comps = list(a), 0
    for i in range(1, len(a)):
        x, j = a[i], i - 1
        while j >= 0:
            comps += 1
            if a[j] <= x:             # already in place: stop
                break
            a[j + 1] = a[j]           # shift right and keep looking
            j -= 1
        a[j + 1] = x
    return comps

random.seed(1)
for n in (1000, 2000):
    data = {"sorted (best)": list(range(n)),
            "random (average)": random.sample(range(n), n),
            "reversed (worst)": list(range(n, 0, -1))}
    for name, a in data.items():
        print(f"n={n}  {name:<17} {insertion_sort_comparisons(a):>9,} comparisons")
print()
print("n - 1 =", 2000 - 1, "  n²/4 =", 2000 ** 2 // 4, "  n(n-1)/2 =", 2000 * 1999 // 2)
''')

SPACE = code("space.py — auxiliary space you did not write down", '''
import sys, tracemalloc

def total_sliced(a):                  # recursion on a slice: each call copies the rest
    return 0 if not a else a[0] + total_sliced(a[1:])

def total_indexed(a, i=0):            # recursion on an index: no copies, still a frame per call
    return 0 if i == len(a) else a[i] + total_indexed(a, i + 1)

def total_loop(a):                    # no recursion at all
    s = 0
    for x in a:
        s += x
    return s

for n in (200, 400, 800):
    a = list(range(n))
    peaks = []
    for f in (total_sliced, total_indexed, total_loop):
        tracemalloc.start()
        f(a)
        peaks.append(tracemalloc.get_traced_memory()[1])
        tracemalloc.stop()
    print(f"n={n:<4} peak bytes  sliced {peaks[0]:>9,}   indexed {peaks[1]:>7,}   loop {peaks[2]:>5,}")

print("recursion limit:", sys.getrecursionlimit())
try:
    total_indexed(list(range(5000)))
except RecursionError as e:
    print("n=5000 indexed:", type(e).__name__, "-", e)
''')

AMORT = code("amortised.py — watch list.append resize, and count what it moves", '''
import sys

a, prev = [], sys.getsizeof([])
resizes, moved, capacities = 0, 0, []
for i in range(1_000_000):
    a.append(i)
    size = sys.getsizeof(a)
    if size != prev:                          # the list grew its buffer on this append
        resizes += 1
        moved += len(a) - 1                   # at most this many pointers had to move
        capacities.append((size - sys.getsizeof([])) // 8)
        prev = size
print("first capacities:", capacities[:12])
print(f"appends: 1,000,000   resizes: {resizes}   elements moved in total: {moved:,}")
print(f"moved per append: {moved / 1_000_000:.2f}")

# The same appends if the buffer grew by a fixed 100 slots each time instead
n, step = 1_000_000, 100
moved_fixed = sum(range(0, n, step))
print(f"fixed +100 growth would move {moved_fixed:,} elements: {moved_fixed / n:,.0f} per append")
''')

RECUR = code("recurrences.py — evaluate each recurrence and read its doubling ratio", '''
from functools import cache
import math

@cache
def binary_search(n): return 1 if n <= 1 else binary_search(n // 2) + 1          # T(n) = T(n/2) + 1
@cache
def tree_walk(n):     return 1 if n <= 1 else 2 * tree_walk(n // 2) + 1          # T(n) = 2T(n/2) + 1
@cache
def merge_sort(n):    return 1 if n <= 1 else 2 * merge_sort(n // 2) + n         # T(n) = 2T(n/2) + n
@cache
def karatsuba(n):     return 1 if n <= 1 else 3 * karatsuba(n // 2) + n          # T(n) = 3T(n/2) + n
@cache
def quad_split(n):    return 1 if n <= 1 else 4 * quad_split(n // 2) + n         # T(n) = 4T(n/2) + n
def peel_one(n):                                                                 # T(n) = T(n-1) + n
    t = 1                             # evaluated bottom-up: recursing 8,192 deep would overflow the stack
    for k in range(2, n + 1):
        t += k
    return t

rows = [(binary_search, "log n"), (tree_walk, "n"), (merge_sort, "n log n"),
        (karatsuba, "n^1.585"), (quad_split, "n²"), (peel_one, "n²")]
print(f"{'recurrence':<14}{'T(2^12)':>14}{'T(2^13)':>14}{'ratio':>8}   predicted")
for f, pred in rows:
    a, b = f(2 ** 12), f(2 ** 13)
    print(f"{f.__name__:<14}{a:>14,}{b:>14,}{b / a:>8.3f}   {pred}")
print()
print("2 ** log2(3) =", round(2 ** math.log2(3), 3), "  (the ratio a Θ(n^log2 3) cost should show)")
''')

BUDGET = code("budget.py — how many plain loop steps does this machine do per second?", '''
import time

def steps(n):
    s = 0
    for i in range(n):
        s += i
    return s

n = 10_000_000
t = time.perf_counter(); steps(n); dt = time.perf_counter() - t
rate = n / dt
print(f"{n:,} loop steps in {dt:.2f} s: about {rate / 1e6:.0f} million per second")
for label, ops in [("n = 10**6, O(n log n)", 10**6 * 20), ("n = 10**4, O(n²)", 10**8),
                   ("n = 10**5, O(n²)", 10**10), ("n = 20, O(2^n · n)", 2**20 * 20)]:
    print(f"{label:<24} {ops:>14,} steps  ≈ {ops / rate:>9,.2f} s")
''')

DOUBLE = code("doubling.py — confirm a complexity claim by measurement", '''
import math, random, time

def time_it(f, arg, repeat=3):
    best = float("inf")
    for _ in range(repeat):
        t = time.perf_counter(); f(arg); best = min(best, time.perf_counter() - t)
    return best

def exponent(f, make, sizes):
    """Time f at each size and estimate k in time ≈ c·n^k from successive doublings."""
    times = [time_it(f, make(n)) for n in sizes]
    ks = [math.log2(b / a) for a, b in zip(times, times[1:])]
    return times, ks

def dedupe_list(xs):                  # 'in' on a list is a scan: O(n) per check
    out = []
    for x in xs:
        if x not in out:
            out.append(x)
    return out

def dedupe_set(xs):                   # 'in' on a set is a hash lookup: O(1) expected
    seen, out = set(), []
    for x in xs:
        if x not in seen:
            seen.add(x); out.append(x)
    return out

random.seed(2)
make = lambda n: [random.randrange(n) for _ in range(n)]
for f, sizes in [(dedupe_list, (2_000, 4_000, 8_000)), (dedupe_set, (200_000, 400_000, 800_000)),
                 (sorted, (200_000, 400_000, 800_000))]:
    times, ks = exponent(f, make, sizes)
    shown = "  ".join(f"{n:,}: {t * 1000:.0f} ms" for n, t in zip(sizes, times))
    print(f"{f.__name__:<12} {shown}   estimated k: {', '.join(f'{k:.2f}' for k in ks)}")
''')

EX_SOL = solution("mystery.py", '''
import math

def a(n):
    total, i = 0, n
    while i > 0:
        for _ in range(i):
            total += 1
        i //= 2
    return total

def b(n):
    total = 0
    for i in range(1, n + 1):
        j = i
        while j <= n:
            total += 1
            j += i
    return total

def c(n):
    return 1 if n <= 1 else c(n // 2) + c(n // 2) + 1

def d(n):
    total = 0
    for i in range(n):
        j = 1
        while j * j <= n:
            total += 1
            j += 1
    return total

claims = {a: ("O(n)", lambda n: 2 * n), b: ("O(n log n)", lambda n: n * math.log(n)),
          c: ("O(n)", lambda n: 2 * n), d: ("O(n √n)", lambda n: n * math.sqrt(n))}
for f, (claim, model) in claims.items():
    counts = [f(n) for n in (2 ** 12, 2 ** 13, 2 ** 14)]
    ratios = [y / x for x, y in zip(counts, counts[1:])]
    fit = [cnt / model(n) for cnt, n in zip(counts, (2 ** 12, 2 ** 13, 2 ** 14))]
    print(f"{f.__name__}: {claim:<11} counts {counts}  ratios {[round(r, 2) for r in ratios]}  "
          f"count / model {[round(x, 3) for x in fit]}")
''', [
    P("**a** looks like a loop inside a loop, but the inner loop runs n, then n/2, then n/4 times: a geometric series that sums to under 2n. The count doubles when n doubles (ratio 2.00), and count / 2n stays just under 1."),
    P("**b** is the harmonic series. For each i the inner loop runs n/i times, and n/1 + n/2 + … + n/n = n·H(n) ≈ n ln n. The ratio is a little above 2, the signature of n log n, and count / (n ln n) settles toward a constant just above 1."),
    P("**c** makes two recursive calls, which tempts people to say 2ⁿ or n log n. The calls are on halves, so T(n) = 2T(n/2) + 1: case 1 of the master theorem, Θ(n). There are about 2n calls in the tree, and the measured count confirms it."),
    P("**d** runs √n inner steps for each of n outer ones, so n√n. The ratio 2^1.5 ≈ 2.83 is exactly what a doubling test shows for exponent 1.5."),
    P("The method is the point: derive the cost by counting, predict the doubling ratio from the formula, then check the prediction. A mismatch means either the analysis or the measurement is wrong, and finding out which is how you learn."),
])

lesson = {
    "id": "0.1",
    "lede": "Complexity analysis answers one question: **when the input doubles, what happens to the work?** You answer it by counting the step that repeats most, writing the count as a function of n, and keeping only the term that dominates. This lesson derives the counts for the loop shapes that appear in interviews, separates the three notations from the three cases, explains amortised and recursive costs, and checks every derivation against a measured doubling ratio so you never have to take a complexity claim on trust.",
    "objectives": [
        "Derive a loop nest's cost by counting how often its innermost statement runs",
        "Distinguish O, Ω and Θ from best, average and worst case, and state each correctly",
        "Explain why list.append is amortised O(1) using the geometric growth of its buffer",
        "Solve divide-and-conquer recurrences with a recursion tree and the master theorem",
        "Predict the doubling ratio of a claimed complexity and confirm it by measurement",
    ],
    "prerequisites": [],
    "blocks": [
        H2("01", "counting", "Count the step that repeats", "The cost is a function of n, and only its fastest-growing term survives"),
        P("Pick the statement that runs most often, usually the body of the innermost loop, and count how many times it runs for an input of size n. That count is the running time up to a constant factor. Big-O then drops the constant and every lower-order term, because as n grows they stop mattering: 3n² + 40n + 7 is dominated by n², so it is O(n²)."),
        P("The quickest check of a derived count is a **doubling ratio**. Run the code at n and at 2n and divide the counts. Linear work doubles (ratio 2), quadratic work quadruples (ratio 4), n log n gives slightly more than 2, and logarithmic work adds a constant (ratio close to 1). The table below counts six loop shapes at three sizes."),
        COUNT,
        {"t": "dl", "items": [
            ["Nested is not automatically n²", "`doubling_outer` has a loop inside a loop, yet its ratio is exactly 2.00. The inner loop runs 1, 2, 4, …, up to n times, and a geometric series sums to less than twice its last term. Count the total, never multiply loop depths by habit."],
            ["The triangle is still quadratic", "`j in range(i)` runs n(n−1)/2 times: half the full square, so the same Θ(n²) and the same ratio of 4. Halving a quadratic does not change its class."],
            ["Logarithms come from halving", "Each halving step removes half of what is left, so reaching 1 takes log₂ n steps. Doubling n adds one step: 9, 10, 11."],
        ]},
        VIZ("How fast each class grows",
            "Both axes are logarithmic, so every polynomial is a straight line whose slope is its exponent, and 2ⁿ turns almost vertical. The dashed line is roughly what plain Python executes in one second (measured in section 06). Where a curve crosses it is the largest n that class handles in about a second: linear work stays under it across the whole chart, n log n crosses near half a million, n² at a few thousand, n³ at a few hundred and 2ⁿ at about 23.",
            growth_svg()),
        CALLOUT("trap", "Dropping a term that is not lower-order",
                "Constants and smaller terms are dropped only when they are dominated. O(n + m) for a graph with n vertices and m edges does not simplify to O(n), because m can be as large as n². O(n·k) for a window of width k is not O(n) unless k is a fixed constant. If two inputs can grow independently, both stay in the answer."),

        H2("02", "notations", "Three notations, three cases", "Bounds and cases answer different questions"),
        P("**O(g)** is an upper bound: for large enough n, the cost is at most a constant times g(n). **Ω(g)** is a lower bound: at least a constant times g(n). **Θ(g)** means both, a tight bound. Saying binary search is O(n) is true but useless; Θ(log n) is the informative statement."),
        P("Best, average and worst case are a separate axis. They choose **which inputs** of size n you are describing, and each case then has its own Θ. Insertion sort shows all three clearly, counted below."),
        CASES,
        TABLE(["Algorithm", "Best", "Average", "Worst", "What decides the case"], [
            ["Insertion sort", "Θ(n)", "Θ(n²)", "Θ(n²)", "How far each element sits from its sorted place"],
            ["Linear search", "Θ(1)", "Θ(n)", "Θ(n)", "Where the target is, or whether it is there at all"],
            ["Binary search", "Θ(1)", "Θ(log n)", "Θ(log n)", "Whether the first midpoint is the target"],
            ["Quicksort (random pivot)", "Θ(n log n)", "Θ(n log n) expected", "Θ(n²)", "Pivot luck; randomness makes Θ(n²) vanishingly unlikely, not impossible"],
            ["Hash table lookup", "Θ(1)", "Θ(1) expected", "Θ(n)", "Collisions; the average assumes a hash that spreads keys evenly"],
        ], "\"Average\" and \"expected\" always carry an assumption: random input order, or a random pivot, or a hash that behaves like a random function. State it when you quote the bound."),
        CALLOUT("mental", "Big-O is not the worst case",
                "\"O\" is a kind of bound, \"worst case\" is a choice of input. You can give an upper bound on the best case (insertion sort's best case is O(n)) and a lower bound on the worst case (any comparison sort's worst case is Ω(n log n)). In interviews, \"what is the complexity\" means the worst case unless the algorithm is randomised or hashed, in which case say expected and name the assumption."),

        H2("03", "space", "Space: count what stays alive", "Auxiliary space includes the call stack and every hidden copy"),
        P("Space complexity counts the memory alive at the peak, beyond the input itself (auxiliary space). Two costs are easy to miss: every pending recursive call holds a stack frame, and a slice such as `a[1:]` is a new list, not a view. The three sums below are all O(n) time on paper, but their peak memory is very different."),
        SPACE,
        P("The sliced version's peak grows four-fold when n doubles: each pending call holds its own copy, n + (n−1) + … + 1 elements, so O(n²) space and O(n²) time for what should be a linear sum. The indexed version copies nothing and barely registers, a few kilobytes, but it is still O(n) deep: every pending call holds a frame, and at 5,000 elements it exceeds the default recursion limit of 1,000. The loop is O(1) auxiliary space and allocates nothing at all."),

        H2("04", "amortised", "Amortised cost: list.append", "An occasional expensive step, paid for by many cheap ones"),
        P("A Python list is an array of pointers with spare capacity. Appending into spare capacity is O(1). When it is full, CPython allocates a larger buffer and moves every pointer across, which is O(n) for that one append. Amortised analysis asks for the **total** over a sequence of operations and divides by their number."),
        AMORT,
        P("Because the capacity grows by a constant factor (about 1.125 in current CPython, plus a small constant), the sizes at which it resizes form a geometric series. The elements moved across all resizes sum to a constant times n, here about 8 per append, so n appends cost O(n) in total and O(1) each, amortised. Growing by a fixed 100 slots instead would move about 5,000 elements per append on average: O(n²) in total. The factor matters more than its size."),
        CALLOUT("insight", "Amortised is a guarantee over a sequence, not an average over inputs",
                "Average case assumes something about the input distribution. Amortised cost assumes nothing: any sequence of n appends costs O(n) in total, guaranteed. What it does not promise is that every individual operation is fast. A latency-sensitive system can still see one slow append when a large list resizes, which is why real-time systems sometimes preallocate."),

        H2("05", "recurrences", "Recursive costs: recurrences", "Draw the recursion tree, sum each level, count the levels"),
        P("A recursive function's cost is a recurrence: the cost at n in terms of the cost at smaller sizes. Merge sort splits the array into two halves, sorts each, and merges in linear time: T(n) = 2T(n/2) + n. The recursion tree shows why the answer is n log n. Every level does n work in total, and there are log₂ n levels."),
        VIZ("Merge sort's recursion tree",
            "Level k has 2ᵏ sub-arrays of size n/2ᵏ, so the merge work on each level totals n. Halving reaches size 1 after log₂ n levels, so the total is n log₂ n. The same picture with three children per node (Karatsuba) makes the levels grow by 3/2 each time, and the bottom level dominates.",
            recursion_tree_svg()),
        P("The **master theorem** packages the recursion-tree argument for T(n) = a·T(n/b) + f(n), where a is the number of subproblems, n/b their size and f(n) the work outside the recursive calls. Compare f(n) with n^(log_b a), which is the number of leaves:"),
        {"t": "math", "tex": r"T(n) = a\,T(n/b) + f(n) \;\Rightarrow\; \begin{cases} \Theta(n^{\log_b a}) & f(n) = O(n^{\log_b a - \varepsilon}) \text{ — leaves dominate} \\ \Theta(n^{\log_b a}\log n) & f(n) = \Theta(n^{\log_b a}) \text{ — every level equal} \\ \Theta(f(n)) & f(n) = \Omega(n^{\log_b a + \varepsilon}) \text{ — root dominates} \end{cases}"},
        P("The third case also needs a regularity condition, a·f(n/b) ≤ c·f(n) for some c < 1, which holds for every polynomial f you will meet. Each recurrence below is evaluated exactly and its doubling ratio compared with the prediction."),
        RECUR,
        TABLE(["Recurrence", "Example", "a, b, f(n)", "n^(log_b a)", "Case", "Result"], [
            ["T(n/2) + 1", "Binary search", "1, 2, 1", "1", "2", "Θ(log n)"],
            ["2T(n/2) + 1", "Walking a balanced tree", "2, 2, 1", "n", "1", "Θ(n)"],
            ["2T(n/2) + n", "Merge sort", "2, 2, n", "n", "2", "Θ(n log n)"],
            ["3T(n/2) + n", "Karatsuba multiplication", "3, 2, n", "n^1.585", "1", "Θ(n^1.585)"],
            ["4T(n/2) + n", "Naive divide-and-conquer multiply", "4, 2, n", "n²", "1", "Θ(n²)"],
            ["T(n−1) + n", "Selection sort, recursively", "not a/b form", "—", "none", "Θ(n²) by summing n + (n−1) + …"],
            ["T(n−1) + T(n−2) + 1", "Naive Fibonacci", "not a/b form", "—", "none", "Θ(φⁿ), φ ≈ 1.618"],
        ]),
        CALLOUT("trap", "The master theorem does not apply to subtract-and-conquer",
                "T(n) = T(n−1) + n shrinks the problem by one, not by a factor, so there is no b. Sum it directly: n + (n−1) + … + 1 = n(n+1)/2, Θ(n²). The measured ratio of 4.00 confirms it. Naive Fibonacci, T(n) = T(n−1) + T(n−2) + 1, is exponential; memoising it (Lesson 3.1) turns it linear."),

        H2("06", "budget", "From constraints to an algorithm", "The input limits tell you which complexity the problem wants"),
        P("Problem statements give limits such as 1 ≤ n ≤ 10⁵. Combined with a rough count of steps per second, the limit tells you which complexity class is feasible before you write any code. Measure the budget once on your own machine:"),
        BUDGET,
        TABLE(["Largest n", "Feasible complexity", "Typical technique"], [
            ["≤ 10–12", "O(n!) or O(n · n!)", "Permutations, brute force over orderings (Lesson 3.8)"],
            ["≤ 20–25", "O(2ⁿ · n)", "Subsets, bitmask DP (Lesson 3.6), meet in the middle"],
            ["≤ 400–500", "O(n³)", "Floyd–Warshall, interval DP"],
            ["≤ 5,000", "O(n²)", "Two-dimensional DP, all pairs"],
            ["≤ 10⁵–10⁶", "O(n log n) or O(n)", "Sorting, heaps, binary search, two pointers, hashing"],
            ["≤ 10⁹ or more", "O(log n) or O(1)", "Binary search on the answer, maths"],
        ], "Limits assume a few seconds in a compiled language. Python is 10–50 times slower per step, so near a boundary choose the lower class or push the loop into built-ins (Lesson 4.2)."),
        P("When you cannot derive a cost with confidence, measure it. Time the code at doubling sizes and take log₂ of the time ratio: that estimates the exponent k in time ≈ c·nᵏ. Use the best of several runs, and sizes large enough that each run takes milliseconds, or noise dominates."),
        DOUBLE,
        P("The list-based dedupe shows k close to 2: quadratic, because each `in` scans the output list. The set version and `sorted` both land near 1, and the estimates wobble from run to run (anywhere from about 0.8 to 1.4) as caches and the allocator join in. That is the method's real limit: a log factor is smaller than the noise, so use doubling to separate n from n², never n from n log n."),

        {"t": "exercise", "kind": "Challenge", "title": "Four mystery functions", "difficulty": "core", "minutes": 25,
         "body": [
             P("For each function, derive its time complexity by counting, predict the count ratio when n doubles, then confirm with a measurement. Two of them are designed to look more expensive than they are."),
             {"t": "code", "lang": "python", "title": "mystery.py — derive before you run", "code": '''def a(n):
    total, i = 0, n
    while i > 0:
        for _ in range(i):
            total += 1
        i //= 2
    return total

def b(n):
    total = 0
    for i in range(1, n + 1):
        j = i
        while j <= n:
            total += 1
            j += i
    return total

def c(n):
    return 1 if n <= 1 else c(n // 2) + c(n // 2) + 1

def d(n):
    total = 0
    for i in range(n):
        j = 1
        while j * j <= n:
            total += 1
            j += 1
    return total'''},
         ],
         "requirements": [
             "Write a Θ bound for each function with a one-line derivation",
             "Predict each count's doubling ratio from your bound before running anything",
             "Measure the counts at n = 2¹², 2¹³ and 2¹⁴ and compare with your prediction",
             "For each, divide the count by your model (2n, n ln n and so on) and check it settles to a constant",
         ],
         "hint": "For b, ask how many times the inner loop runs for a fixed i: it steps by i from i to n. Then sum over i. For c, write the recurrence and match it to a master-theorem case.",
         "solution": EX_SOL},

        CALLOUT("scenario", "Incident: the deduplication job that passed every test",
                "**Symptom.** A nightly job that removed duplicate customer records ran in 0.3 seconds against the 10,000-row staging table. On the first production run, against 2.4 million rows, it was still running after six hours and was killed.",
                "**Mechanism.** It kept the unique rows in a list and checked `if row_id not in seen` before appending: an O(n) scan inside an O(n) loop, Θ(n²) overall. Staging-to-production was 240 times more data, so the quadratic job needed about 240² ≈ 58,000 times longer: roughly 4.8 hours for the comparisons alone, before any I/O. Nobody had computed that number; the tests only checked that the output was right.",
                "**Fix.** `seen` became a set, making each check O(1) expected and the job Θ(n): 2.4 million rows ran in under four seconds. The team added a doubling test to CI for batch jobs, running each at 50,000 and 100,000 rows and failing the build if the time ratio exceeded 3."),
    ],
    "takeaways": [
        "Count how often the **innermost statement** runs, as a function of n, then keep only the dominant term.",
        "Loop depth is not complexity: a doubling outer loop over an inner loop to i is **Θ(n)**, a geometric series.",
        "**Doubling ratios** check a derivation: about 2 for n, a little over 2 for n log n, 4 for n², 8 for n³.",
        "O, Ω and Θ are **bounds**; best, average and worst are **inputs**. Each case has its own Θ.",
        "\"Average\" and \"expected\" bounds carry **an assumption** (random order, random pivot, a good hash). State it.",
        "Auxiliary space includes **recursion frames and hidden copies**: recursing on `a[1:]` makes a linear sum O(n²).",
        "list.append is **amortised O(1)** because the buffer grows geometrically: about 8 moves per append over 10⁶ appends.",
        "Recurrences: draw the tree, sum each level, count the levels. The **master theorem** compares f(n) with n^(log_b a).",
        "T(n) = T(n−1) + n is **subtract-and-conquer**: sum it, Θ(n²). The master theorem does not apply.",
        "Constraints pick the algorithm: n ≤ 20 allows 2ⁿ, n ≤ 5,000 allows n², n ≤ 10⁶ needs **n log n or better**.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "`i = 1; while i < n: (loop j over range(i)); i *= 2`. How many inner steps in total?",
         "options": ["Θ(n log n)", "Θ(n)", "Θ(log n)", "Θ(n²)"], "answer": 1,
         "why": "The inner loop runs 1 + 2 + 4 + … up to n, a geometric series below 2n, so Θ(n); the measured ratio is exactly 2.00. Θ(n log n) multiplies the loop depths without summing them; Θ(log n) counts only the outer loop; Θ(n²) assumes both loops run to n."},
        {"stem": "Which statement about insertion sort is correct?",
         "options": ["Its best case is Θ(n), on already sorted input",
                     "It is O(n²), so its best case must also be Θ(n²)",
                     "Its average case is Θ(n log n) on random input",
                     "Its worst case is Θ(n log n) when input is reversed"], "answer": 0,
         "why": "On sorted input each element is compared once with its neighbour and stops: n − 1 comparisons, Θ(n). An O(n²) upper bound says nothing about the best case; the average on random input is about n²/4 comparisons, Θ(n²); reversed input is the worst case at n(n−1)/2, also Θ(n²)."},
        {"stem": "Why is appending n items to a Python list O(n) in total, even though some appends copy the whole list?",
         "options": ["Capacity grows by a constant factor, so the copies sum to a constant times n",
                     "CPython moves the pointers in C, so a full copy costs O(1) no matter the length",
                     "Lists are linked internally, so an append never needs to copy anything at all",
                     "Each resize adds a fixed number of slots, so copies are rare enough to ignore"], "answer": 0,
         "why": "Geometric growth makes the resize sizes a geometric series whose sum is proportional to n, measured at about 8 moves per append. Copying in C is faster per element but still O(n); CPython lists are arrays, not linked lists; and fixed-size growth is exactly the scheme that makes appends quadratic in total."},
        {"stem": "What does the master theorem give for T(n) = 4T(n/2) + n?",
         "options": ["Θ(n log n)", "Θ(n²)", "Θ(n² log n)", "Θ(n)"], "answer": 1,
         "why": "n^(log₂ 4) = n² grows faster than f(n) = n, so the leaves dominate (case 1) and T(n) = Θ(n²). Θ(n log n) is the case-2 answer for a = 2; Θ(n² log n) would need f(n) = Θ(n²); Θ(n) ignores the four subproblems."},
    ]},
    "interview": {"title": "In an interview", "sub": "Derive the count out loud, then give the bound and its assumption.", "questions": [
        {"level": "core", "q": "What is the time complexity of a loop that doubles i up to n and, inside, loops j from 0 to i?",
         "strong": "A strong answer sums the inner loop's runs instead of multiplying depths, and names the geometric series.",
         "answer": [P("The inner loop runs 1, 2, 4, …, up to about n times. That is a geometric series, and a geometric series with ratio 2 sums to less than twice its last term, so the total is under 2n: Θ(n). Multiplying the depths (log n outer iterations times up to n inner ones) gives a valid but loose O(n log n) upper bound. If I wanted to check, I would count the inner steps at n and 2n: a ratio of 2 confirms linear.")],
         "weak": "Says O(n log n) because there are log n outer iterations each doing \"up to n\" work."},
        {"level": "core", "q": "list.append sometimes copies the whole list. Why do we call it O(1)?",
         "strong": "A strong answer distinguishes amortised from average and gives the geometric-growth argument.",
         "answer": [P("It is amortised O(1). The buffer grows by a constant factor when full, so resizes happen at sizes forming a geometric series, and the total elements moved across n appends is a constant times n. Divided over n appends that is O(1) each. It is a guarantee for any sequence of appends, not an average over random inputs. An individual append can still cost O(n), which matters for latency-sensitive code; preallocating avoids it.")]},
        {"level": "advanced", "q": "Is an O(n log n) algorithm always faster than an O(n²) one?",
         "strong": "A strong answer separates asymptotic growth from constants and gives a real example of the crossover.",
         "answer": [P("No. Big-O hides constants and only describes large n. Below some crossover size, a simple quadratic algorithm with tiny constants wins: insertion sort beats merge sort on small arrays, which is why Timsort sorts runs shorter than 64 elements with binary insertion sort. Memory access patterns matter too, since an algorithm that walks memory sequentially stays in cache. So I choose by the expected n: for large or unbounded input the better class wins; for small fixed sizes I measure.")]},
    ]},
}

emit(lesson, "courses/dsa/lessons/00_foundations/0.1.js", "Complexity Analysis: Counting What Grows")
