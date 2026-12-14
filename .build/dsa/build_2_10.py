"""Lesson 2.10 — Sorting Algorithms from the Inside."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lessonkit import (CALLOUT, H2, H3, P, TABLE, TRACE, UL, VIZ, code, emit, solution)


# ------------------------------------------------------------------- traces
def insertion_frames(a):
    a, fr = list(a), []
    fr.append({"cells": list(a), "tone": {"good": [0]}, "note": "Invariant: the prefix a[0..i−1] is sorted. A single element is sorted, so start with i = 1."})
    for i in range(1, len(a)):
        x, j = a[i], i - 1
        fr.append({"cells": list(a), "ptr": {"i": i}, "tone": {"good": list(range(i)), "accent": [i]}, "rows": [{"label": "holding", "items": [x]}],
                   "note": f"Take a[{i}] = {x} out of the array and find where it belongs in the sorted prefix."})
        while j >= 0 and a[j] > x:
            a[j + 1] = a[j]
            fr.append({"cells": list(a), "ptr": {"j": j}, "tone": {"good": [k for k in range(i + 1) if k != j], "crit": [j, j + 1]}, "rows": [{"label": "holding", "items": [x]}],
                       "note": f"a[{j}] = {a[j]} > {x}, so shift it one place right. The gap moves left to index {j}."})
            j -= 1
        a[j + 1] = x
        why = f"a[{j}] = {a[j]} ≤ {x}, so stop" if j >= 0 else "reached the front"
        fr.append({"cells": list(a), "tone": {"good": list(range(i + 1)), "accent": [j + 1]},
                   "note": f"{why.capitalize()} and drop {x} into index {j + 1}. The prefix a[0..{i}] is sorted again."})
    fr.append({"cells": list(a), "tone": {"good": list(range(len(a)))}, "note": "i has passed the end, so the whole array is the sorted prefix."})
    return fr


def merge_frames(a):
    a, n, fr = list(a), len(a), []
    fr.append({"cells": list(a), "note": "Bottom-up merge sort: runs of width 1 are trivially sorted. Merge neighbouring runs of width 1, then 2, then 4."})
    width = 1
    while width < n:
        for lo in range(0, n, 2 * width):
            mid, hi = min(lo + width, n), min(lo + 2 * width, n)
            if mid >= hi:
                continue
            left, right = a[lo:mid], a[mid:hi]
            fr.append({"cells": list(a), "range": [lo, hi - 1], "rangeLabel": f"merge [{lo}:{mid}] with [{mid}:{hi}]",
                       "tone": {"accent": list(range(lo, hi))}, "rows": [{"label": "left", "items": left}, {"label": "right", "items": right}],
                       "note": f"Copy out the two sorted runs {left} and {right}. Repeatedly take the smaller front element; on a tie take from the left, which is what keeps merge sort stable."})
            i = j = 0
            k = lo
            while i < len(left) and j < len(right):
                if left[i] <= right[j]:
                    a[k] = left[i]; i += 1
                else:
                    a[k] = right[j]; j += 1
                k += 1
            while i < len(left):
                a[k] = left[i]; i += 1; k += 1
            while j < len(right):
                a[k] = right[j]; j += 1; k += 1
            fr.append({"cells": list(a), "range": [lo, hi - 1], "tone": {"good": list(range(lo, hi))},
                       "note": f"a[{lo}:{hi}] is now one sorted run of {hi - lo}. The merge cost {hi - lo} element moves."})
        width *= 2
    fr.append({"cells": list(a), "tone": {"good": list(range(n))}, "note": f"Width {width} ≥ n: one run. log₂ {n} = {int(math.log2(n))} rounds of merging, each moving all {n} elements: n log n."})
    return fr


def lomuto_frames(a):
    a, fr = list(a), []
    hi = len(a) - 1
    p = a[hi]
    i = 0
    fr.append({"cells": list(a), "ptr": {"i": 0, "j": 0}, "tone": {"violet": [hi]},
               "vars": f"pivot = {p}", "note": f"Lomuto partition, pivot = the last element, {p}. Invariant: a[0..i−1] ≤ pivot (green), a[i..j−1] > pivot (amber), a[j..] not yet examined."})
    for j in range(hi):
        small, v = a[j] <= p, a[j]
        if small:
            a[i], a[j] = a[j], a[i]
            i += 1
        fr.append({"cells": list(a), "ptr": {"i": i, "j": j + 1}, "tone": {"good": list(range(i)), "warn": list(range(i, j + 1)), "violet": [hi]},
                   "vars": f"pivot = {p}",
                   "note": (f"{v} at j = {j} is ≤ {p}: swap it to the boundary, index {i - 1}, and grow the small side." if small else
                            f"{v} at j = {j} is greater than {p}: leave it, and the large side grows by one.")})
    a[i], a[hi] = a[hi], a[i]
    fr.append({"cells": list(a), "ptr": {"i": i}, "tone": {"good": list(range(i)), "warn": list(range(i + 1, len(a))), "violet": [i]},
               "vars": f"pivot {p} is final at index {i}",
               "note": f"Swap the pivot into index {i}. Everything left of it is ≤ {p}, everything right is greater, so the pivot is in its final sorted place. Recurse on the two sides."})
    return fr


def counting_frames(a, k):
    fr = []
    count = [0] * (k + 1)
    fr.append({"cells": list(a), "rows": [{"label": "count", "items": list(count)}],
               "note": f"Counting sort for values 0..{k}: one counter per possible value. No comparisons at all."})
    for idx, x in enumerate(a):
        count[x] += 1
        fr.append({"cells": list(a), "ptr": {"x": idx}, "tone": {"accent": [idx]}, "rows": [{"label": "count", "items": list(count), "tone": {"accent": [x]}}],
                   "note": f"See {x}: count[{x}] becomes {count[x]}."})
    start, total = [0] * (k + 1), 0
    for v in range(k + 1):
        start[v], total = total, total + count[v]
    fr.append({"cells": list(a), "rows": [{"label": "count", "items": list(count)}, {"label": "start", "items": list(start)}],
               "note": "Prefix sums of the counts give each value's first output position: the 0s start at 0, the 1s after all the 0s, and so on."})
    out = [None] * len(a)
    nxt = list(start)
    for idx, x in enumerate(a):
        out[nxt[x]] = x
        nxt[x] += 1
        fr.append({"cells": list(a), "ptr": {"x": idx}, "tone": {"accent": [idx]},
                   "rows": [{"label": "next", "items": list(nxt), "tone": {"accent": [x]}}, {"label": "output", "items": ["·" if v is None else v for v in out], "tone": {"good": [nxt[x] - 1]}}],
                   "note": f"Place {x} at output[{nxt[x] - 1}] and advance next[{x}]. Walking the input left to right keeps equal keys in their original order: stable."})
    return fr


# -------------------------------------------------------------------- code
ELEM = code("elementary.py — bubble, selection and insertion sort, with their work counted", '''
import random

def bubble_sort(a):
    a, comps, moves = list(a), 0, 0
    for end in range(len(a) - 1, 0, -1):
        swapped = False
        for i in range(end):                  # after this pass the largest of a[0..end] sits at end
            comps += 1
            if a[i] > a[i + 1]:
                a[i], a[i + 1] = a[i + 1], a[i]; moves += 1; swapped = True
        if not swapped:                       # no swaps: already sorted, stop early
            break
    return a, comps, moves

def selection_sort(a):
    a, comps, moves = list(a), 0, 0
    for i in range(len(a) - 1):               # a[0..i-1] holds the i smallest, in order
        m = i
        for j in range(i + 1, len(a)):
            comps += 1
            if a[j] < a[m]:
                m = j
        if m != i:
            a[i], a[m] = a[m], a[i]; moves += 1
    return a, comps, moves

def insertion_sort(a):
    a, comps, moves = list(a), 0, 0
    for i in range(1, len(a)):                # a[0..i-1] is sorted
        x, j = a[i], i - 1
        while j >= 0:
            comps += 1
            if a[j] <= x:
                break
            a[j + 1] = a[j]; moves += 1; j -= 1
        a[j + 1] = x
    return a, comps, moves

random.seed(5)
n = 1000
inputs = {"random": random.sample(range(n), n), "sorted": list(range(n)), "reversed": list(range(n, 0, -1))}
print(f"{'n = 1000':<16}{'random':>22}{'sorted':>22}{'reversed':>22}")
print(f"{'':<16}" + f"{'comps':>12}{'moves':>10}" * 3)
for f in (bubble_sort, selection_sort, insertion_sort):
    row = f"{f.__name__:<16}"
    for a in inputs.values():
        out, c, m = f(a)
        assert out == sorted(a)
        row += f"{c:>12,}{m:>10,}"
    print(row)

# Stability: sort records by their first field only
records = [(2, "a"), (1, "b"), (2, "c"), (1, "d"), (0, "e")]
def by_key_selection(rs):
    rs = list(rs)
    for i in range(len(rs) - 1):
        m = min(range(i, len(rs)), key=lambda j: rs[j][0])
        rs[i], rs[m] = rs[m], rs[i]           # a long-distance swap can jump over an equal key
    return rs
def by_key_insertion(rs):
    rs = list(rs)
    for i in range(1, len(rs)):
        x, j = rs[i], i - 1
        while j >= 0 and rs[j][0] > x[0]:     # strictly greater: equal keys never pass each other
            rs[j + 1] = rs[j]; j -= 1
        rs[j + 1] = x
    return rs
print()
print("selection:", by_key_selection(records))
print("insertion:", by_key_insertion(records))
''')

MERGE = code("merge.py — top-down merge sort, checked, measured, and its depth", '''
import random, sys, time

def merge_sort(a):
    if len(a) <= 1:
        return a
    mid = len(a) // 2
    left, right = merge_sort(a[:mid]), merge_sort(a[mid:])
    out, i, j = [], 0, 0
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:               # <= takes from the left on ties: stable
            out.append(left[i]); i += 1
        else:
            out.append(right[j]); j += 1
    out.extend(left[i:]); out.extend(right[j:])
    return out

random.seed(1)
for _ in range(500):
    a = [random.randint(-5, 5) for _ in range(random.randint(0, 30))]
    assert merge_sort(a) == sorted(a)
print("500 random lists match sorted()")

depth = 0
def deepest(a, d=1):
    global depth
    depth = max(depth, d)
    if len(a) > 1:
        deepest(a[:len(a) // 2], d + 1); deepest(a[len(a) // 2:], d + 1)
deepest(list(range(100_000)))
print("recursion depth for 100,000 items:", depth, " (log2 n =", round(__import__('math').log2(100_000), 1), ")")

for n in (100_000, 200_000, 400_000):
    a = [random.random() for _ in range(n)]
    t = time.perf_counter(); merge_sort(a); tm = time.perf_counter() - t
    t = time.perf_counter(); sorted(a); ts = time.perf_counter() - t
    print(f"n = {n:>7,}: merge_sort {tm * 1000:6.0f} ms   sorted() {ts * 1000:5.0f} ms")
''')

QUICK = code("quick.py — three partition schemes, and the inputs that break them", '''
import random, time

comps = 0

def lomuto(a, lo, hi, pivot_index):
    global comps
    a[pivot_index], a[hi] = a[hi], a[pivot_index]
    p, i = a[hi], lo
    for j in range(lo, hi):
        comps += 1
        if a[j] <= p:
            a[i], a[j] = a[j], a[i]; i += 1
    a[i], a[hi] = a[hi], a[i]
    return i

def quicksort(a, choose):
    """Sorts in place. Recurses into the smaller side and loops on the larger,
    so the stack is O(log n) deep even when the split is lopsided."""
    lo, hi = 0, len(a) - 1
    stack = [(lo, hi)]
    while stack:
        lo, hi = stack.pop()
        while lo < hi:
            p = lomuto(a, lo, hi, choose(lo, hi))
            if p - lo < hi - p:
                stack.append((p + 1, hi)); hi = p - 1
            else:
                stack.append((lo, p - 1)); lo = p + 1

def quicksort3(a):
    """Three-way partition (Dutch national flag): < pivot | == pivot | > pivot."""
    global comps
    stack = [(0, len(a) - 1)]
    while stack:
        lo, hi = stack.pop()
        if lo >= hi:
            continue
        p = a[random.randint(lo, hi)]
        lt, i, gt = lo, lo, hi
        while i <= gt:
            comps += 1
            if a[i] < p:
                a[lt], a[i] = a[i], a[lt]; lt += 1; i += 1
            elif a[i] > p:
                a[i], a[gt] = a[gt], a[i]; gt -= 1
            else:
                i += 1
        stack.append((lo, lt - 1)); stack.append((gt + 1, hi))

last = lambda lo, hi: hi
rand = lambda lo, hi: random.randint(lo, hi)

random.seed(3)
n = 4000
cases = {"random": random.sample(range(n), n), "sorted": list(range(n)), "all equal": [7] * n}
print(f"comparisons for n = {n:,}   (n log2 n = {int(n * 11.97):,}, n²/2 = {n * n // 2:,})")
for name, sort in [("last-element pivot", lambda a: quicksort(a, last)),
                   ("random pivot", lambda a: quicksort(a, rand)),
                   ("three-way, random", quicksort3)]:
    row = f"  {name:<20}"
    for label, data in cases.items():
        a = list(data); comps = 0
        sort(a); assert a == sorted(data)
        row += f"{label:>10}: {comps:>10,}"
    print(row)

for f, label in [(lambda a: quicksort(a, rand), "random pivot"), (quicksort3, "three-way")]:
    a = [random.random() for _ in range(200_000)]
    t = time.perf_counter(); f(a); dt = time.perf_counter() - t
    print(f"200,000 floats, {label:<12}: {dt * 1000:.0f} ms")
''')

SELECT = code("quickselect.py — the k-th smallest without sorting everything", '''
import heapq, random, time

def quickselect(a, k):
    """k-th smallest (0-based). Expected O(n): each round keeps one side only."""
    a = list(a)
    lo, hi = 0, len(a) - 1
    while True:
        if lo == hi:
            return a[lo]
        p = a[random.randint(lo, hi)]
        lt, i, gt = lo, lo, hi                # three-way partition around p
        while i <= gt:
            if a[i] < p:   a[lt], a[i] = a[i], a[lt]; lt += 1; i += 1
            elif a[i] > p: a[i], a[gt] = a[gt], a[i]; gt -= 1
            else:          i += 1
        if k < lt:   hi = lt - 1
        elif k > gt: lo = gt + 1
        else:        return p

random.seed(9)
for _ in range(1_000):
    a = [random.randint(0, 20) for _ in range(random.randint(1, 25))]
    k = random.randrange(len(a))
    assert quickselect(a, k) == sorted(a)[k]
print("1,000 random cases match sorted(a)[k]")

a = [random.random() for _ in range(1_000_000)]
k = 500_000
for label, f in [("sorted(a)[k]", lambda: sorted(a)[k]),
                 ("heapq.nsmallest(k+1)[-1]", lambda: heapq.nsmallest(k + 1, a)[-1]),
                 ("quickselect", lambda: quickselect(a, k))]:
    t = time.perf_counter(); v = f(); dt = time.perf_counter() - t
    print(f"median of 1,000,000 by {label:<26} {dt * 1000:6.0f} ms")
''')

NONCOMP = code("noncomparison.py — counting, radix and bucket sort, and the lower bound they dodge", '''
import math, random, time

def counting_sort(a, k):                      # values in 0..k; O(n + k); stable
    count = [0] * (k + 1)
    for x in a:
        count[x] += 1
    out, pos = [0] * len(a), 0
    start = []
    for c in count:
        start.append(pos); pos += c
    for x in a:
        out[start[x]] = x; start[x] += 1
    return out

def radix_sort(a, base=256):                  # non-negative ints; d passes of a stable counting sort
    if not a:
        return a
    shift, top = 0, max(a)
    while top >> shift:
        buckets = [[] for _ in range(base)]
        for x in a:
            buckets[(x >> shift) & (base - 1)].append(x)
        a = [x for b in buckets for x in b]   # stable: each bucket keeps arrival order
        shift += base.bit_length() - 1
    return a

def bucket_sort(a):                           # floats in [0, 1); expected O(n) if uniform
    n = len(a)
    buckets = [[] for _ in range(n)]
    for x in a:
        buckets[int(x * n)].append(x)
    for b in buckets:
        b.sort()                              # each bucket holds about one element
    return [x for b in buckets for x in b]

random.seed(4)
ints = [random.randrange(1_000) for _ in range(1_000_000)]
big = [random.randrange(2 ** 32) for _ in range(1_000_000)]
floats = [random.random() for _ in range(1_000_000)]
for label, f, data in [("counting sort, values < 1,000", lambda a: counting_sort(a, 999), ints),
                       ("radix sort, 32-bit, base 256", radix_sort, big),
                       ("bucket sort, uniform floats", bucket_sort, floats)]:
    t = time.perf_counter(); out = f(data); dt = time.perf_counter() - t
    t = time.perf_counter(); ref = sorted(data); ts = time.perf_counter() - t
    assert out == ref
    print(f"{label:<31} {dt * 1000:6.0f} ms   sorted() {ts * 1000:5.0f} ms")

print()
print(f"{'n':>9}{'log2(n!)':>14}{'n log2 n':>14}   comparisons any comparison sort needs in the worst case")
for n in (10, 1_000, 1_000_000):
    print(f"{n:>9,}{math.lgamma(n + 1) / math.log(2):>14,.0f}{n * math.log2(n):>14,.0f}")
''')

TIMSORT = code("timsort.py — what sorted() does with the order already in your data", '''
import random, time

def best_of(f, a, r=5):
    best = float("inf")
    for _ in range(r):
        b = list(a)
        t = time.perf_counter(); f(b); best = min(best, time.perf_counter() - t)
    return best * 1000

n = 1_000_000
random.seed(2)
base = sorted(random.random() for _ in range(n))
shapes = {
    "random": random.sample(base, n),
    "already sorted": list(base),
    "reversed": base[::-1],
    "sorted + 1% appended": base[: n - n // 100] + random.sample(base, n // 100),
    "8 sorted runs, one after another": [x for k in range(8) for x in base[k::8]],
}
for name, a in shapes.items():
    print(f"{name:<34} {best_of(list.sort, a):7.1f} ms")
''')

INV_SOL = solution("inversions.py", '''
import random, time

def count_inversions(a):
    """Pairs i < j with a[i] > a[j], counted while merge sorting. O(n log n)."""
    def sort(lo, hi):                         # sorts a[lo:hi] into a new list, returns (list, count)
        if hi - lo <= 1:
            return a[lo:hi], 0
        mid = (lo + hi) // 2
        left, x = sort(lo, mid)
        right, y = sort(mid, hi)
        out, i, j, cross = [], 0, 0, 0
        while i < len(left) and j < len(right):
            if left[i] <= right[j]:
                out.append(left[i]); i += 1
            else:
                out.append(right[j]); j += 1
                cross += len(left) - i        # right[j] is smaller than every remaining left value
        out.extend(left[i:]); out.extend(right[j:])
        return out, x + y + cross
    return sort(0, len(a))[1]

def brute(a):
    return sum(a[i] > a[j] for i in range(len(a)) for j in range(i + 1, len(a)))

random.seed(6)
for _ in range(2_000):
    a = [random.randint(0, 6) for _ in range(random.randint(0, 14))]
    assert count_inversions(a) == brute(a), a
print("2,000 random lists (with duplicates) agree with the O(n²) count")
print(count_inversions([2, 4, 1, 3, 5]), count_inversions([5, 4, 3, 2, 1]), count_inversions([1, 1, 1]))

for n in (2_000, 4_000):
    a = [random.random() for _ in range(n)]
    t = time.perf_counter(); b = brute(a); tb = time.perf_counter() - t
    t = time.perf_counter(); c = count_inversions(a); tc = time.perf_counter() - t
    assert b == c
    print(f"n = {n:,}: brute {tb * 1000:5.0f} ms   merge-count {tc * 1000:4.1f} ms   inversions {c:,}")
''', [
    P("Every inversion is either inside the left half, inside the right half, or crosses the middle. The first two are counted by the recursive calls. The crossing ones are counted during the merge: when right[j] is taken before left[i], it is smaller than left[i] **and every element after it in left**, because left is sorted. That single subtraction, `len(left) - i`, counts a whole block of inversions at once, which is where the speed comes from."),
    P("Ties must not count: with `<=` the merge takes an equal left element first, so an equal pair is never counted as inverted. Swapping to `<` makes duplicates count as inversions, and the random test with values 0..6 catches it immediately."),
    P("The same skeleton answers \"how far is this ranking from that one?\" (Kendall tau distance), and \"how many swaps of neighbours does insertion sort make?\": exactly the number of inversions, which is why insertion sort is fast on nearly sorted data."),
])


lesson = {
    "id": "2.10",
    "lede": "In production you call `sorted()`. You still learn how sorting works, because **the ideas inside the sorting algorithms, a loop invariant, merging two sorted halves, partitioning around a pivot and counting instead of comparing, reappear across interview problems**: quickselect, counting inversions, the Dutch national flag, the k-way merge. This lesson builds each major algorithm, steps through it on a small input, counts its work on the inputs that make it fast or slow, and ends with what Timsort does that none of the textbook sorts do.",
    "objectives": [
        "State the loop invariant of insertion, selection and bubble sort, and predict their work on sorted and reversed input",
        "Implement merge sort and quicksort, and explain why each costs what it costs",
        "Choose a partition scheme and pivot rule that survive sorted input and many duplicates",
        "Use counting, radix and bucket sort when keys allow it, and state the Ω(n log n) bound they avoid",
        "Decide between stable and unstable, in-place and out-of-place sorts for a given requirement",
    ],
    "prerequisites": ["0.1", "2.2"],
    "blocks": [
        H2("01", "elementary", "The quadratic sorts and their invariants", "Each one keeps a sorted part and grows it by one element per pass"),
        P("Three simple sorts differ in **what they promise about the sorted part**. Bubble sort carries the largest unsorted element to the end of the array on each pass. Selection sort finds the smallest unsorted element and swaps it into place, so its sorted prefix is also final. Insertion sort takes the next element and slides it into a prefix that is sorted but not yet final. All three are O(n²) in the worst case; only insertion sort is fast when the input is nearly sorted."),
        TRACE("array", "Insertion sort on [5, 2, 4, 6, 1, 3]",
              "Green is the sorted prefix, the loop invariant. Each element is lifted out, larger prefix elements shift right one place (red), and the element drops into the gap. The number of shifts equals the number of inversions, pairs that are out of order, so sorted input needs none and reversed input needs the maximum.",
              insertion_frames([5, 2, 4, 6, 1, 3])),
        ELEM,
        {"t": "dl", "items": [
            ["Insertion sort is adaptive", "On sorted input it makes 999 comparisons and no moves: Θ(n). On reversed input it makes n(n−1)/2. Its moves equal the inversions in the input, which is why Timsort uses it for short runs."],
            ["Selection sort is not adaptive", "It makes exactly n(n−1)/2 = 499,500 comparisons whatever the input, but at most n − 1 swaps. When writes are expensive (flash memory, large records moved by value), that low swap count is its one advantage."],
            ["Bubble sort is the worst of the three", "It makes one exchange per inversion, the same 253,350 as insertion sort's shifts, but each exchange writes two elements where a shift writes one, and on random data it makes about twice the comparisons. The early exit makes it Θ(n) on sorted input; without it, sorted input costs n²/2."],
            ["Stability", "A **stable** sort keeps equal keys in their input order. Insertion sort never moves an element past an equal one, so (2, a) stays before (2, c). Selection sort's long-distance swap carried (2, a) past (2, c), so it is unstable."],
        ]},
        CALLOUT("mental", "Why stability matters: sorting by two keys",
                "To sort orders by customer and, within a customer, by date, sort by date first and then **stably** by customer. The second sort keeps each customer's orders in date order because equal customers are not reordered. Python's sort is guaranteed stable, so this works; with an unstable sort it silently does not. The alternative is one sort with a tuple key, `key=lambda o: (o.customer, o.date)`."),

        H2("02", "merge", "Merge sort", "Divide in half, sort each half, merge in linear time"),
        P("Merging two sorted lists is linear: compare their front elements, take the smaller, advance. Merge sort applies that recursively: split in half until each piece has one element, then merge pieces back together. The recurrence T(n) = 2T(n/2) + n gives Θ(n log n) in every case (Lesson 0.1), at the price of O(n) extra memory for the merged output."),
        TRACE("array", "Bottom-up merge sort on eight values",
              "The bracket marks the two runs being merged; the rows beneath show the copies taken from each. Each round doubles the run width and touches every element once, and there are log₂ 8 = 3 rounds. Taking from the left run on ties keeps equal elements in their original order.",
              merge_frames([38, 27, 43, 3, 9, 82, 10, 3])),
        MERGE,
        P("Recursion depth is only about log₂ n + 1, 18 levels for 100,000 items, so merge sort never hits the recursion limit. It is still 10–20 times slower than `sorted()` here, because every comparison and append runs as Python bytecode while `sorted()` runs in C. Merge sort's real uses are where its guarantees matter: stable sorting, sorting linked lists (no random access needed), and external sorting of files too large for memory, which merges sorted chunks read from disk."),

        H2("03", "quick", "Quicksort and partitioning", "Fast on average, quadratic on the inputs nobody tested"),
        P("Quicksort picks a **pivot**, partitions the array so smaller elements come before it and larger after, and recurses on both sides. The pivot is then in its final position. Partitioning is in place and linear, so if the pivot splits the array roughly in half every time, the cost is Θ(n log n) with a small constant and no extra array."),
        TRACE("array", "Lomuto partition of [7, 2, 1, 8, 6, 3, 5, 4] around the last element",
              "j scans left to right; i marks the boundary of the small side. A value at most the pivot is swapped to the boundary, which then advances. At the end the pivot (violet) is swapped into the boundary, where it belongs in the sorted output.",
              lomuto_frames([7, 2, 1, 8, 6, 3, 5, 4])),
        QUICK,
        {"t": "dl", "items": [
            ["Sorted input with a fixed pivot", "Choosing the last element always picks the maximum, so each partition removes one element: about n²/2 comparisons, 8 million for 4,000 items. A recursive version would also recurse 4,000 deep and crash; recursing into the smaller side and looping on the larger keeps the stack at O(log n) whatever the split."],
            ["A random pivot fixes sorted input", "The expected count on any input is 2(n + 1)Hₙ − 4n, where Hₙ is the n-th harmonic number: about 55,000 for 4,000 items, which is what the run shows on both random and sorted input. The adversary no longer knows where the pivot will fall. Bad splits still happen; long runs of them are vanishingly unlikely."],
            ["Duplicates defeat both", "When every key is equal, a two-way partition puts all of them on one side, quadratic again, random pivot or not. A **three-way partition** (less than, equal to, greater than the pivot) finishes all-equal input in a single linear pass."],
        ]},
        CALLOUT("trap", "Quicksort's worst case is a common input, not an exotic one",
                "Sorted, reverse-sorted and mostly-duplicate data are exactly what real systems feed a sort: re-sorting yesterday's sorted list, sorting by a status column with three values. A first- or last-element pivot turns the first into n², and a two-way partition turns the third into n². Production quicksorts use a random or median-of-three pivot, three-way partitioning, and introsort's fallback to heap sort when recursion goes too deep."),
        H3("Quickselect: partition, then keep one side"),
        P("To find the k-th smallest element you do not need both sides of a partition, only the side containing index k. The expected work is n + n/2 + n/4 + … ≈ 2n: Θ(n) expected, against Θ(n log n) for sorting. This is the textbook answer to \"k-th largest element\" and \"median in linear time\"."),
        SELECT,
        P("Quickselect is O(n), yet in Python it loses to `sorted()` on a million floats, because its partition loop runs in bytecode. `heapq.nsmallest` with k = n/2 is slowest of all: its heap holds half a million items. In an interview, give quickselect as the O(n) expected answer and mention the heap (O(n log k)) for small k; in Python code, sort unless n is huge or k is tiny."),

        H2("04", "noncomparison", "Beating n log n by not comparing", "Counting, radix and bucket sort, and the bound they sidestep"),
        P("Any sort that learns about the order only by comparing pairs must make at least log₂(n!) comparisons in the worst case. There are n! possible orderings, each comparison has two outcomes, so a decision tree that distinguishes them all needs depth log₂(n!), which is about n log₂ n − 1.44n. Sorts that use the keys as numbers, rather than only comparing them, are not bound by it."),
        TRACE("array", "Counting sort on values 0..4",
              "First count how many of each value there are. Prefix sums of the counts give where each value's block starts in the output. Then walk the input once more and place each value at its block's next free slot. No element is ever compared with another.",
              counting_frames([3, 1, 4, 1, 0, 3, 1], 4)),
        NONCOMP,
        TABLE(["Sort", "Requirement on keys", "Time", "Extra space", "Stable"], [
            ["Counting sort", "Small integer range 0..k", "Θ(n + k)", "Θ(n + k)", "Yes, if placed left to right"],
            ["Radix sort (LSD)", "Fixed-width integers or strings, d digits in base b", "Θ(d(n + b))", "Θ(n + b)", "Yes, each pass must be stable"],
            ["Bucket sort", "Real keys spread roughly uniformly over a known range", "Θ(n) expected, Θ(n²) worst", "Θ(n)", "Yes, with a stable per-bucket sort"],
        ]),
        P("All three agree with `sorted()`. Counting sort over a range of only 1,000 values keeps pace with it, but radix and bucket sort lose by several times, because their loops run as bytecode and `sorted()` is a highly tuned C routine. The linear-time sorts win in compiled languages and in databases, where a radix sort over fixed-width keys beats comparison sorting on large inputs. In Python, their main value is as ideas: counting appears in \"sort colours\", bucketing in \"top k frequent\" and \"maximum gap\"."),

        H2("05", "choosing", "Choosing, and what Python does", "Timsort exploits the order your data already has"),
        TABLE(["Algorithm", "Best", "Average", "Worst", "Extra space", "Stable", "Use when"], [
            ["Insertion", "Θ(n)", "Θ(n²)", "Θ(n²)", "O(1)", "Yes", "Tiny or nearly sorted arrays; inside hybrids"],
            ["Selection", "Θ(n²)", "Θ(n²)", "Θ(n²)", "O(1)", "No", "Writes are expensive; teaching"],
            ["Bubble", "Θ(n)", "Θ(n²)", "Θ(n²)", "O(1)", "Yes", "Never in practice"],
            ["Merge", "Θ(n log n)", "Θ(n log n)", "Θ(n log n)", "Θ(n)", "Yes", "Stability, linked lists, external sorting"],
            ["Quick (random pivot, 3-way)", "Θ(n)", "Θ(n log n)", "Θ(n²), vanishingly rare", "O(log n) stack", "No", "In-memory arrays; fastest on average in C"],
            ["Heap (Lesson 1.9)", "Θ(n log n)", "Θ(n log n)", "Θ(n log n)", "O(1)", "No", "Guaranteed n log n with no extra memory"],
            ["Counting / radix", "Θ(n + k)", "Θ(n + k)", "Θ(n + k)", "Θ(n + k)", "Yes", "Small integer keys, fixed-width keys"],
            ["Timsort (`sorted`)", "Θ(n)", "Θ(n log n)", "Θ(n log n)", "Θ(n)", "Yes", "Always, in Python"],
        ]),
        P("Python's `list.sort` and `sorted` use **Timsort**: it scans for runs that are already ascending (or strictly descending, which it reverses), extends short runs to a minimum length with binary insertion sort, and merges runs with a stack discipline that keeps merges balanced, switching to \"galloping\" when one run keeps winning. CPython 3.11 replaced the original merge-ordering rule with *powersort*, which chooses merges more evenly. The effect is that existing order is free:"),
        TIMSORT,
        P("Already-sorted and reversed input each cost one linear pass, about 15 times faster than random. Appending 1% of new items to a sorted list and re-sorting costs a tenth of sorting from scratch, and eight sorted runs placed one after another sort about five times faster than random data: Timsort finds the runs and only merges them. That is why re-sorting a nearly sorted list in Python is cheap, and why you should not \"optimise\" it by hand."),
        CALLOUT("insight", "What interviewers ask about sorting",
                "They rarely want a sort written from memory. They ask which sort a language uses and why (Timsort: stable and adaptive), when quicksort degrades and how to prevent it, whether a sort is stable and why that matters for multi-key ordering, and how to sort data that does not fit in memory (external merge sort: sort chunks, write them out, k-way merge with a heap). And they embed partition or merge inside other problems."),

        {"t": "exercise", "kind": "Challenge", "title": "Count inversions in O(n log n)", "difficulty": "core", "minutes": 30,
         "body": [P("An inversion is a pair of indices i < j with a[i] > a[j]. It measures how unsorted a list is: 0 for sorted, n(n−1)/2 for reversed. Count the inversions in a list of up to 10⁵ values, with duplicates allowed (equal values are not an inversion).")],
         "requirements": [
             "An O(n²) brute force to use as the oracle",
             "An O(n log n) solution that counts during a merge sort",
             "Correct handling of duplicates, so equal values are never counted",
             "Agreement with the oracle on 2,000 random lists with many duplicates, and a timing at two sizes",
         ],
         "hint": "During the merge, when you take right[j] before left[i], how many elements of left are greater than right[j]? Since left is sorted, it is all of left[i:].",
         "solution": INV_SOL},

        CALLOUT("scenario", "Incident: the report that hung on Monday mornings",
                "**Symptom.** A weekly sales report usually finished in seconds, but on the first run after each weekend it took over 40 minutes and was killed by the scheduler.",
                "**Mechanism.** The report used a hand-written quicksort, ported from an old C library, with the first element as the pivot. On weekdays the rows arrived in random order. On Mondays an upstream job delivered the whole week's rows already sorted by timestamp, which made every partition remove a single element: Θ(n²) comparisons on 800,000 rows, and recursion deep enough that the original version had needed a raised recursion limit.",
                "**Fix.** The custom sort was replaced by `sorted(rows, key=...)`. Timsort recognises the sorted run and finishes in a single linear pass, and on random days it was also four times faster than the hand-written code. The team's rule since then: never ship a hand-written sort without a stated reason and a test on sorted, reversed and all-equal input."),
    ],
    "takeaways": [
        "Each simple sort grows a **sorted part by one element per pass**; insertion sort's shifts equal the number of inversions.",
        "Insertion sort is **Θ(n) on sorted input** and Θ(n²) on reversed input; selection sort is n²/2 comparisons whatever the input.",
        "A **stable** sort keeps equal keys in input order, which is what makes sorting by one key and then another work.",
        "Merge sort is **Θ(n log n) always and stable**, at the cost of O(n) extra memory; it suits linked lists and external sorting.",
        "Quicksort with a **fixed pivot is quadratic on sorted input**, and a two-way partition is quadratic on all-equal input.",
        "A **random pivot with a three-way partition**, recursing into the smaller side, gives Θ(n log n) expected and an O(log n) stack.",
        "**Quickselect** keeps only one side of each partition: Θ(n) expected for the k-th smallest.",
        "Comparison sorts need **log₂(n!) ≈ n log n** comparisons in the worst case; counting and radix sort avoid comparisons entirely.",
        "In Python, **`sorted()` beats every hand-written sort**, linear-time ones included, because it runs in C.",
        "**Timsort finds existing runs**: sorted, reversed and nearly sorted inputs cost close to one linear pass.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "Which sort makes Θ(n) comparisons on already-sorted input?",
         "options": ["Selection sort", "Insertion sort", "Merge sort, top-down", "Quicksort, last-element pivot"], "answer": 1,
         "why": "Insertion sort compares each element once with its left neighbour and stops: n − 1 comparisons. Selection sort always scans the whole remainder, n²/2; merge sort still does Θ(n log n) merging work; quicksort with a last-element pivot hits its quadratic worst case on sorted input."},
        {"stem": "Quicksort with a random pivot still takes quadratic time on an array where every value is equal. Why?",
         "options": ["A two-way partition sends every equal key to one side, so each step removes one element",
                     "Random pivots are not truly random in Python, so an adversary can predict where they fall",
                     "Equal values make each comparison slower, which turns n log n work into n² time",
                     "The recursion depth limit forces quicksort to fall back on insertion sort here"], "answer": 0,
         "why": "With all keys equal, `a[j] <= p` is true for every element, so the partition is maximally lopsided regardless of which index was the pivot; a three-way partition fixes it. Python's random is adequate here, comparisons of equal ints are not slower, and Python's own sort is not quicksort and has no such fallback."},
        {"stem": "You sort orders by date, then sort the result by customer. When does each customer's orders stay in date order?",
         "options": ["Only if the second sort is stable", "Only if the first sort is stable", "Only if both sorts are in-place", "Always, whichever sort algorithm is used"], "answer": 0,
         "why": "The second sort must not reorder equal customers, which is exactly stability; the first sort's stability does not matter, since dates are its whole key. In-place has nothing to do with ordering of equal keys, and an unstable second sort can scramble each customer's dates."},
        {"stem": "Why can counting sort beat the Ω(n log n) lower bound?",
         "options": ["It uses the keys as array indices instead of comparing them", "It sorts in place, so it never pays for copying elements", "It is stable, so equal keys cost nothing to order", "It only works on lists that are shorter than log n elements"], "answer": 0,
         "why": "The lower bound counts comparisons; counting sort makes none, indexing an array by key value instead, which is only possible for a small integer range. It is not in place (it needs an output and a count array), stability does not change the count, and it works on lists of any length."},
    ]},
    "interview": {"title": "In an interview", "sub": "Name the invariant and the input that breaks each algorithm.", "questions": [
        {"level": "core", "q": "Compare merge sort and quicksort. Which would you use, and when?",
         "strong": "A strong answer covers worst case, stability, memory and cache behaviour, then picks by requirement.",
         "answer": [P("Merge sort is Θ(n log n) in every case and stable, but needs O(n) extra memory; it is the right choice for linked lists, external sorting and whenever stability matters. Quicksort is in place with an O(log n) stack and is usually faster on arrays because partitioning scans memory sequentially, but its worst case is Θ(n²), which sorted or duplicate-heavy input triggers with a naive pivot. With a random pivot and three-way partitioning it is Θ(n log n) expected. Real libraries hedge: introsort switches to heap sort if recursion gets too deep, and Python uses Timsort, a merge-based hybrid, for stability and adaptivity.")]},
        {"level": "core", "q": "Find the k-th largest element in an unsorted array. What are your options?",
         "strong": "A strong answer gives sort, heap and quickselect with their costs, and when each wins.",
         "answer": [P("Sorting is O(n log n) and simplest. A min-heap of size k is O(n log k), good when k is small or the data streams. Quickselect partitions and keeps only the side containing the target index: Θ(n) expected, Θ(n²) in the worst case, which a random pivot makes unlikely; median-of-medians guarantees O(n) but is slow in practice. In Python I would use `heapq.nlargest` for small k and `sorted` otherwise, and give quickselect as the asymptotically optimal answer.")]},
        {"level": "advanced", "q": "How would you sort 200 GB of log lines on a machine with 16 GB of memory?",
         "strong": "A strong answer describes external merge sort with a k-way merge and states its I/O cost.",
         "answer": [P("External merge sort. Read the file in chunks that fit in memory, say 8 GB, sort each chunk in memory and write it out as a sorted run: 25 runs. Then k-way merge the runs: open all 25, keep the current line of each in a min-heap keyed on the sort key, repeatedly pop the smallest, write it, and push that run's next line. With buffered reads this is two passes over the data, each sequential, which is what disks are good at. If there were too many runs to open at once, merge in several rounds. The command-line `sort` utility does exactly this.")]},
    ]},
}

emit(lesson, "courses/dsa/lessons/02_nonlinear/2.10.js", "Sorting Algorithms from the Inside")
