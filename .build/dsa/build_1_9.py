"""Lesson 1.9 — Heaps from the Inside."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lessonkit import (CALLOUT, H2, H3, P, TABLE, TRACE, UL, VIZ, code, emit, solution)

W = 520


def heap_nodes(size):
    nodes, edges = [], []
    for i in range(size):
        d = (i + 1).bit_length() - 1
        p = i - (2 ** d - 1)
        x = (p + 0.5) * (W - 40) / 2 ** d + 20
        nodes.append({"id": str(i), "x": round(x, 1), "y": 30 + d * 58})
        if i:
            edges.append([str((i - 1) // 2), str(i)])
    return nodes, edges


def frame(h, cap, tone=None, edge=None, note="", vars_=None):
    tone = tone or {}
    nodes = {str(i): "dim" for i in range(len(h), cap)}
    for i, t in tone.items():
        nodes[str(i)] = t
    f = {"text": {str(i): (h[i] if i < len(h) else "") for i in range(cap)}, "nodes": nodes,
         "rows": [{"label": "array", "items": list(h), "tone": {t: [i for i, tt in tone.items() if tt == t] for t in set(tone.values())}}],
         "note": note}
    if edge:
        f["edges"] = {f"{edge[0]}-{edge[1]}": "crit"}
    if vars_:
        f["vars"] = vars_
    return f


def push_pop_frames(h, x):
    h, cap, fr = list(h), len(h) + 1, []
    fr.append(frame(h, cap, note=f"A min-heap: every parent is at most its children, so the minimum, {h[0]}, is at the root, index 0. The tree is stored level by level in the array below: the children of index i are 2i + 1 and 2i + 2, its parent (i − 1) // 2."))
    h.append(x)
    i = len(h) - 1
    fr.append(frame(h, cap, {i: "accent"}, note=f"push({x}): append it at index {i}, the next free slot, which keeps the tree complete. Now it may be smaller than its parent."))
    while i and h[(i - 1) // 2] > h[i]:
        p = (i - 1) // 2
        fr.append(frame(h, cap, {i: "crit", p: "crit"}, (p, i), f"Sift up: {h[i]} < its parent {h[p]} at index {p}, so swap them."))
        h[i], h[p] = h[p], h[i]
        i = p
    fr.append(frame(h, cap, {i: "good"}, note=f"{h[i]} has reached index {i}" + (", the root. " if i == 0 else f", whose parent {h[(i - 1) // 2]} is smaller. ") + "Order is restored after at most one swap per level: O(log n)."))
    top = h[0]
    last = h.pop()
    h[0] = last
    fr.append(frame(h, cap, {0: "accent"}, note=f"pop(): the answer is the root, {top}. Move the last element, {last}, into the root so the tree stays complete. Now the root may be too large."))
    i = 0
    while True:
        l, r, m = 2 * i + 1, 2 * i + 2, i
        if l < len(h) and h[l] < h[m]: m = l
        if r < len(h) and h[r] < h[m]: m = r
        if m == i:
            break
        kids = [h[k] for k in (l, r) if k < len(h)]
        fr.append(frame(h, cap, {i: "crit", m: "crit"}, (i, m), f"Sift down: {h[i]} is larger than its smaller child {h[m]} (children {kids}). Swap with the smaller child, so the new parent is at most both children."))
        h[i], h[m] = h[m], h[i]
        i = m
    fr.append(frame(h, cap, {i: "good"}, note=f"{h[i]} is at most its children (or has none). The heap is valid again, and pop returned {top}."))
    return fr


def heapify_frames(a):
    h, n, fr = list(a), len(a), []
    fr.append(frame(h, n, note=f"Heapify {a} bottom-up. Leaves (indices {n // 2}..{n - 1}) are already one-element heaps, so start sifting down from the last parent, index {n // 2 - 1}, and work back to the root."))
    for start in range(n // 2 - 1, -1, -1):
        i = start
        fr.append(frame(h, n, {i: "accent"}, note=f"Sift down from index {i} (value {h[i]}). Its subtrees are already heaps, because they were handled before it."))
        while True:
            l, r, m = 2 * i + 1, 2 * i + 2, i
            if l < n and h[l] < h[m]: m = l
            if r < n and h[r] < h[m]: m = r
            if m == i:
                break
            fr.append(frame(h, n, {i: "crit", m: "crit"}, (i, m), f"{h[i]} > smaller child {h[m]}: swap."))
            h[i], h[m] = h[m], h[i]
            i = m
    fr.append(frame(h, n, {k: "good" for k in range(n)}, note="Every subtree is a heap, so the whole array is. Most nodes are near the bottom and sift down only a level or two, which is why the total is O(n)."))
    return fr


HEAP = code("heap.py — a min-heap in a list, checked against heapq on random operations", '''
import heapq, random

class MinHeap:
    def __init__(self, items=()):
        self.a = list(items)
        for i in range(len(self.a) // 2 - 1, -1, -1):   # heapify: sift down every parent
            self._down(i)

    def __len__(self):
        return len(self.a)

    def peek(self):
        return self.a[0]                                  # O(1): the minimum is the root

    def push(self, x):                                    # O(log n)
        self.a.append(x)
        self._up(len(self.a) - 1)

    def pop(self):                                        # O(log n)
        a = self.a
        top, last = a[0], a.pop()                         # IndexError on empty, like heapq
        if a:
            a[0] = last
            self._down(0)
        return top

    def _up(self, i):
        a = self.a
        while i > 0:
            p = (i - 1) // 2
            if a[p] <= a[i]:
                break
            a[p], a[i] = a[i], a[p]
            i = p

    def _down(self, i):
        a, n = self.a, len(self.a)
        while True:
            l, r, m = 2 * i + 1, 2 * i + 2, i
            if l < n and a[l] < a[m]: m = l
            if r < n and a[r] < a[m]: m = r
            if m == i:
                return
            a[m], a[i] = a[i], a[m]
            i = m

random.seed(1)
for _ in range(300):
    ours, ref = MinHeap(), []
    for _ in range(200):
        if ref and random.random() < 0.4:
            assert ours.pop() == heapq.heappop(ref)
        else:
            x = random.randint(0, 50)
            ours.push(x); heapq.heappush(ref, x)
    start = [random.randint(0, 99) for _ in range(random.randint(0, 40))]
    h = MinHeap(start)
    assert [h.pop() for _ in range(len(start))] == sorted(start)
print("300 random sequences of 200 pushes and pops match heapq; heapify + pops sort correctly")
''')

BUILD = code("build.py — n pushes against bottom-up heapify, counted", '''
import heapq, math, random, time

def count_heapify(a):
    a, n, swaps = list(a), len(a), 0
    for i in range(n // 2 - 1, -1, -1):
        while True:
            l, r, m = 2 * i + 1, 2 * i + 2, i
            if l < n and a[l] < a[m]: m = l
            if r < n and a[r] < a[m]: m = r
            if m == i: break
            a[m], a[i] = a[i], a[m]; swaps += 1; i = m
    return swaps

def count_pushes(a):
    h, swaps = [], 0
    for x in a:
        h.append(x); i = len(h) - 1
        while i and h[(i - 1) // 2] > h[i]:
            p = (i - 1) // 2; h[p], h[i] = h[i], h[p]; swaps += 1; i = p
    return swaps

random.seed(2)
print(f"{'n':>9} {'input':<11}{'n pushes':>12}{'heapify':>10}   n·log2 n = ")
for n in (100_000, 1_000_000):
    for label, a in [("random", random.sample(range(n), n)), ("descending", list(range(n, 0, -1)))]:
        print(f"{n:>9,} {label:<11}{count_pushes(a):>12,}{count_heapify(a):>10,}   {int(n * math.log2(n)):,}")

a = [random.random() for _ in range(1_000_000)]
t = time.perf_counter(); h = list(a); heapq.heapify(h); th = time.perf_counter() - t
t = time.perf_counter(); h2 = []
for x in a: heapq.heappush(h2, x)
tp = time.perf_counter() - t
print(f"1,000,000 floats: heapq.heapify {th * 1000:.0f} ms, one heappush at a time {tp * 1000:.0f} ms")
''')

HEAPSORT = code("heapsort.py — sort in place with a max-heap, and what it gives up", '''
import random, time

def heap_sort(a):
    """In place, O(n log n) worst case, O(1) extra space, not stable."""
    n = len(a)
    def down(i, size):                                    # max-heap sift down within a[:size]
        while True:
            l, r, m = 2 * i + 1, 2 * i + 2, i
            if l < size and a[l] > a[m]: m = l
            if r < size and a[r] > a[m]: m = r
            if m == i: return
            a[m], a[i] = a[i], a[m]; i = m
    for i in range(n // 2 - 1, -1, -1):
        down(i, n)
    for end in range(n - 1, 0, -1):                       # move the max to the end, shrink the heap
        a[0], a[end] = a[end], a[0]
        down(0, end)

random.seed(3)
for _ in range(500):
    a = [random.randint(0, 9) for _ in range(random.randint(0, 30))]
    b = list(a); heap_sort(b); assert b == sorted(a)
print("500 random lists sorted correctly")

class Rec:                                                # compare by key only, to expose stability
    def __init__(s, k, tag): s.k, s.tag = k, tag
    def __gt__(s, o): return s.k > o.k
    def __repr__(s): return f"{s.k}{s.tag}"
recs = [Rec(1, "a"), Rec(1, "b"), Rec(1, "c"), Rec(0, "d")]
heap_sort(recs)
print("equal keys after heap sort:", recs, "  (input order was 1a 1b 1c)")

a = [random.random() for _ in range(200_000)]
b = list(a); t = time.perf_counter(); heap_sort(b); th = time.perf_counter() - t
t = time.perf_counter(); sorted(a); ts = time.perf_counter() - t
print(f"200,000 floats: heap_sort {th * 1000:.0f} ms, sorted() {ts * 1000:.0f} ms")
''')

USES = code("uses.py — top-k, k-way merge and a scheduler, each the heap's way", '''
import heapq, itertools, random, time

random.seed(4)
scores = [random.random() for _ in range(1_000_000)]
for k in (10, 1_000, 100_000):
    t = time.perf_counter(); a = heapq.nlargest(k, scores); th = time.perf_counter() - t
    t = time.perf_counter(); b = sorted(scores, reverse=True)[:k]; ts = time.perf_counter() - t
    assert a == b
    print(f"top {k:>7,} of 1,000,000: nlargest {th * 1000:6.0f} ms   sort and slice {ts * 1000:6.0f} ms")

# k-way merge: 1,000 sorted lists of 1,000 items each
runs = [sorted(random.random() for _ in range(1_000)) for _ in range(1_000)]
t = time.perf_counter(); merged = list(heapq.merge(*runs)); tm = time.perf_counter() - t
t = time.perf_counter(); flat = sorted(itertools.chain(*runs)); tf = time.perf_counter() - t
assert merged == flat
print(f"merge 1,000 sorted runs: heapq.merge {tm * 1000:.0f} ms (streams, O(k) memory), sort everything {tf * 1000:.0f} ms")

# A scheduler: priority, then arrival order. Tasks are dicts, which cannot be compared.
h = []
try:
    heapq.heappush(h, (1, {"job": "email"})); heapq.heappush(h, (1, {"job": "report"}))
except TypeError as e:
    print("tie on priority:", e)
seq = itertools.count()
h = []
for prio, job in [(2, "report"), (1, "email"), (1, "invoice"), (3, "backup")]:
    heapq.heappush(h, (prio, next(seq), {"job": job}))    # the counter breaks ties: FIFO among equals
print("run order:", [heapq.heappop(h)[2]["job"] for _ in range(len(h))])
''')

MEDIAN_SOL = solution("running_median.py", '''
import heapq, random, statistics, time

class RunningMedian:
    """Median of everything added so far. add is O(log n), median is O(1)."""
    def __init__(self):
        self.low = []    # max-heap (stored negated): the smaller half
        self.high = []   # min-heap: the larger half; len(low) == len(high) or len(high) + 1

    def add(self, x):
        if self.low and x > -self.low[0]:
            heapq.heappush(self.high, x)
        else:
            heapq.heappush(self.low, -x)
        if len(self.low) > len(self.high) + 1:            # rebalance: move one across
            heapq.heappush(self.high, -heapq.heappop(self.low))
        elif len(self.high) > len(self.low):
            heapq.heappush(self.low, -heapq.heappop(self.high))

    def median(self):
        if len(self.low) > len(self.high):
            return -self.low[0]
        return (-self.low[0] + self.high[0]) / 2

random.seed(8)
for _ in range(300):
    rm, seen = RunningMedian(), []
    for _ in range(random.randint(1, 60)):
        x = random.randint(-20, 20)
        rm.add(x); seen.append(x)
        assert rm.median() == statistics.median(seen), (seen, rm.median())
print("300 random streams: the median after every insert matches statistics.median")

for n in (2_000, 4_000):
    xs = [random.random() for _ in range(n)]
    t = time.perf_counter(); seen = []
    for x in xs:
        seen.append(x); statistics.median(seen)          # re-sorts every time: O(n² log n)
    tb = time.perf_counter() - t
    t = time.perf_counter(); rm = RunningMedian()
    for x in xs:
        rm.add(x); rm.median()
    th = time.perf_counter() - t
    print(f"n = {n:,}: re-sorting {tb * 1000:6.0f} ms   two heaps {th * 1000:5.1f} ms")
''', [
    P("The median splits the data into a smaller half and a larger half, and only the boundary between them matters. A **max-heap** holds the smaller half, so its top is the largest of the small values; a **min-heap** holds the larger half, so its top is the smallest of the large ones. Keep the sizes equal, or the low heap one larger, and the median is one top or the average of both."),
    P("Python's heapq is a min-heap, so the low half stores negated values; in Python 3.14 `heapq.heappush_max` and `heapq.heappop_max` do the same without negation. Each add is two or three heap operations, O(log n); asking for the median is O(1)."),
    P("Edge cases: the first element (low is empty, so it goes to low), duplicates of the median (equal values may sit in either heap, which is fine because the tops still bracket the median), and even counts, where the median is a float. The test uses `statistics.median` as the oracle after every insert."),
])

nodes7, edges7 = heap_nodes(8)
nodes9, edges9 = heap_nodes(9)


def array_svg():
    a = [1, 3, 2, 7, 5, 4, 8, 9, 11]
    s = ['<svg viewBox="0 0 640 300" width="100%" role="img" aria-label="A heap as a tree and as an array">']
    nodes, _ = heap_nodes(9)
    pos = {int(n["id"]): (n["x"] + 60, n["y"]) for n in nodes}
    for i in range(1, 9):
        p = (i - 1) // 2
        s.append(f'<line x1="{pos[p][0]}" y1="{pos[p][1]}" x2="{pos[i][0]}" y2="{pos[i][1]}" class="s-stroke" stroke-width="1.3"/>')
    for i, (x, y) in pos.items():
        tone = 'style="fill:var(--accent);fill-opacity:.18;stroke:var(--accent)"' if i == 1 else 'style="fill:var(--good);fill-opacity:.15;stroke:var(--good)"' if i in (3, 4) else 'class="s-fill s-stroke"'
        s.append(f'<circle cx="{x}" cy="{y}" r="17" {tone} stroke-width="1.6"/>')
        s.append(f'<text x="{x}" y="{y + 4}" text-anchor="middle" class="s-label">{a[i]}</text>')
        s.append(f'<text x="{x + 22}" y="{y - 12}" class="s-sub">{i}</text>')
    y0 = 236
    for i, v in enumerate(a):
        x = 60 + i * 58
        tone = 'style="fill:var(--accent);fill-opacity:.18;stroke:var(--accent)"' if i == 1 else 'style="fill:var(--good);fill-opacity:.15;stroke:var(--good)"' if i in (3, 4) else 'class="s-fill s-stroke"'
        s.append(f'<rect x="{x}" y="{y0}" width="50" height="34" rx="5" {tone} stroke-width="1.4"/>')
        s.append(f'<text x="{x + 25}" y="{y0 + 22}" text-anchor="middle" class="s-label">{v}</text>')
        s.append(f'<text x="{x + 25}" y="{y0 - 6}" text-anchor="middle" class="s-sub">{i}</text>')
    s.append('<text x="60" y="292" class="s-sub">index 1 (value 3): children at 2·1 + 1 = 3 and 2·1 + 2 = 4, parent at (1 − 1) // 2 = 0</text>')
    s.append("</svg>")
    return "\n".join(s)


lesson = {
    "id": "1.9",
    "lede": "A binary heap is a complete binary tree stored in a plain array, with one rule: **every parent is at most its children**. That rule is weaker than sorted order, and that weakness is the point: it keeps the minimum at index 0 for O(1) peeking, and costs only one path of swaps, O(log n), to restore after a push or a pop. This lesson builds a heap from scratch, steps through sift-up and sift-down, proves that building a heap from n items is O(n) rather than O(n log n) and measures it, and then solves the problems a heap exists for: top-k, merging sorted streams, running medians and scheduling.",
    "objectives": [
        "Map a complete binary tree onto an array with the parent and child index formulas",
        "Implement push and pop with sift-up and sift-down, and explain why each is O(log n)",
        "Explain why bottom-up heapify is O(n), and confirm it by counting swaps",
        "Choose between a heap, sorting and quickselect for top-k and k-th element problems",
        "Build a priority scheduler that breaks ties and supports changing a priority",
    ],
    "prerequisites": ["1.3", "0.1"],
    "blocks": [
        H2("01", "shape", "A tree that lives in an array", "No pointers: the positions are the structure"),
        P("A heap is a **complete** binary tree: every level is full except possibly the last, which fills from the left. Completeness means the nodes can be numbered level by level with no gaps, so they fit in a list with no pointers at all. For the node at index i, the children sit at 2i + 1 and 2i + 2, and the parent at (i − 1) // 2. Completeness also bounds the height at ⌊log₂ n⌋, which bounds every operation."),
        VIZ("The same heap as a tree and as a list",
            "Index 1 (value 3) is highlighted with its two children at indices 3 and 4. The heap rule holds on every edge: each parent is at most its children. Siblings are unordered (7 and 5 here), and nothing says index 2 is smaller than index 3. A heap is only partly sorted, which is exactly why maintaining it is cheap.",
            array_svg()),
        CALLOUT("mental", "A heap answers one question fast",
                "\"What is the smallest item?\" is O(1), and \"remove it\" or \"add one\" are O(log n). Everything else is slow: finding an arbitrary item is O(n), because the heap rule says nothing about where it is. If you need lookups by key or ordered iteration, you want a balanced tree or a sorted list (Lesson 2.9), not a heap."),

        H2("02", "operations", "Push and pop", "One path from leaf to root, or root to leaf"),
        P("**Push** appends the new item at the end, the only place that keeps the tree complete, then **sifts it up**: while it is smaller than its parent, swap them. **Pop** takes the root, moves the last item into the root, then **sifts it down**: while it is larger than its smaller child, swap with that child. Swapping with the *smaller* child matters, because the child that becomes the parent must be at most its sibling."),
        TRACE("graph", "push(1), then pop(), on a min-heap",
              "Red marks the pair being compared and swapped; green is where the moving value comes to rest. The array row underneath is the real storage: the tree is only a way to see it. Each step moves one level, so both operations touch at most ⌊log₂ n⌋ + 1 nodes.",
              push_pop_frames([2, 4, 3, 7, 5, 9, 8], 1), nodes=nodes7, edges=edges7, width=W, height=230),
        HEAP,
        CALLOUT("trap", "Swapping with the wrong child breaks the heap silently",
                "In sift-down, comparing with the left child only, or swapping with whichever child is larger than the parent first, can promote the larger child above the smaller one. Nothing fails immediately: the next pop returns the wrong minimum. The random test against heapq is what catches this; a few hand-written pushes and pops usually do not."),

        H2("03", "heapify", "Building a heap in O(n)", "Why n sift-downs cost less than n sift-ups"),
        P("Pushing n items one at a time costs O(n log n). **Bottom-up heapify** is faster: the second half of the array is all leaves, already valid one-node heaps, so sift down each parent from index n // 2 − 1 back to the root. When a node is sifted, both its subtrees are heaps already."),
        TRACE("graph", "Bottom-up heapify of [9, 5, 8, 2, 7, 1, 6, 3, 4]",
              "Parents are processed from the last one back to the root. Early sift-downs start near the bottom and can only move a level or two; only the root's can travel the full height. That imbalance is the whole O(n) argument.",
              heapify_frames([9, 5, 8, 2, 7, 1, 6, 3, 4]), nodes=nodes9, edges=edges9, width=W, height=230),
        P("Count the worst case. About n/4 nodes sit one level above the leaves and sift down at most 1 level; n/8 sit two levels up and sift at most 2; and so on. The total is at most n·(1/4 + 2/8 + 3/16 + …) = n, because the series Σ h/2^(h+1) sums to 1. Pushing items one at a time is the mirror image: most items arrive near the bottom and may have to rise the full height."),
        {"t": "math", "tex": r"\sum_{h=0}^{\lfloor \log_2 n \rfloor} \frac{n}{2^{h+1}} \cdot h \;\le\; n \sum_{h=0}^{\infty} \frac{h}{2^{h+1}} \;=\; n"},
        BUILD,
        P("On descending input, every push rises to the root, about n log₂ n swaps in total, while heapify stays below n swaps. On random input pushes rise only about 1.3 levels on average, so the gap is smaller, but heapify still wins, and `heapq.heapify` runs in C. When you have all the items up front, heapify them; push one at a time only when they arrive one at a time."),

        H2("04", "heapsort", "Heap sort", "In place and n log n in the worst case, but not stable"),
        P("Build a **max**-heap in place, then repeatedly swap the root (the maximum) with the last element of the heap and shrink the heap by one, sifting the new root down. The sorted output grows from the back of the array. It is O(n log n) in every case with O(1) extra space, which no other comparison sort offers, but its long-distance swaps make it unstable, and its jumps across the array make it slower than quicksort or Timsort in practice."),
        HEAPSORT,
        P("Three records with equal keys come out in a different order from the one they went in. And heap sort is more than 20 times slower than `sorted()`. Its real role is as a fallback: introsort, the sort behind C++'s `std::sort`, switches to heap sort when quicksort recurses too deeply, so its worst case stays O(n log n)."),

        H2("05", "uses", "What heaps are for", "Top-k, merging sorted streams, scheduling"),
        TABLE(["Problem", "Heap technique", "Cost"], [
            ["k largest of n", "Min-heap of size k: push each item, pop when size exceeds k (`heapq.nlargest`)", "O(n log k) time, O(k) space"],
            ["k-th largest in a stream", "The same size-k min-heap; its root is the answer after every item", "O(log k) per item"],
            ["Merge k sorted lists", "Heap of the k current heads; pop the smallest, push its successor (`heapq.merge`)", "O(N log k) for N items"],
            ["Running median", "Max-heap of the low half, min-heap of the high half (this lesson's exercise)", "O(log n) per insert"],
            ["Scheduling by priority", "(priority, counter, task) tuples; lazy deletion to change a priority", "O(log n) per operation"],
            ["Shortest paths, MST", "Dijkstra and Prim pop the closest frontier vertex (Lessons 2.3, 2.7)", "O((V + E) log V)"],
        ]),
        USES,
        P("For small k the heap is much faster than sorting, because it keeps only k items. At k = 100,000 the heap holds a tenth of the data, its Python-level comparisons add up, and sorting in C wins. `heapq.merge` is slower than sorting everything here, but it streams: it holds one item per run in memory, which is what makes it the core of external sorting. The scheduler shows the classic failure: equal priorities make heapq compare the tasks themselves, and dicts cannot be compared. A counter in the middle of the tuple breaks every tie, in arrival order."),
        CALLOUT("good", "Changing a priority without searching the heap",
                "A heap cannot find an item quickly, so \"decrease the priority of task X\" cannot be done in place cheaply. The standard technique is **lazy deletion**: keep a dict from task to its live heap entry, mark the old entry as removed, push a new entry, and skip removed entries when popping. Each change is O(log n), and the heap carries some dead entries, which is why Dijkstra with heapq checks `if d > dist[u]: continue`."),

        {"t": "exercise", "kind": "Challenge", "title": "The median of a stream", "difficulty": "advanced", "minutes": 30,
         "body": [P("Numbers arrive one at a time. After each one, report the median of everything seen so far (the mean of the two middle values when the count is even). Support 10⁵ insertions, so re-sorting after each one is too slow.")],
         "requirements": [
             "add(x) in O(log n) and median() in O(1)",
             "Correct for even and odd counts, duplicates and negative numbers",
             "Checked against `statistics.median` after every insert on hundreds of random streams",
             "Timed against the re-sorting approach at two sizes",
         ],
         "hint": "Keep two heaps that split the data at the median: a max-heap for the smaller half and a min-heap for the larger half, with sizes differing by at most one.",
         "solution": MEDIAN_SOL},

        CALLOUT("scenario", "Incident: the job queue that spent its time reprioritising",
                "**Symptom.** A render farm's dispatcher used 100% of a core and fell minutes behind whenever artists bumped the priority of queued jobs, which they did constantly before deadlines.",
                "**Mechanism.** Changing a priority searched the heap list for the job (O(n)), edited its tuple, and called `heapq.heapify` to restore the order (O(n) again). With 40,000 queued jobs and hundreds of bumps a second, the dispatcher spent its time rebuilding the heap instead of dispatching.",
                "**Fix.** Lazy deletion: a dict from job id to its live heap entry. A bump marks the old entry dead and pushes a new one, O(log n); the dispatcher discards dead entries as it pops them. When dead entries passed half the heap, a rebuild compacted it. Dispatcher CPU fell to under 5% at the same bump rate."),
    ],
    "takeaways": [
        "A heap is a **complete binary tree in an array**: children of i at 2i + 1 and 2i + 2, parent at (i − 1) // 2.",
        "The heap rule is **parent ≤ children**, much weaker than sorted, which is why it is cheap to maintain.",
        "Push appends and **sifts up**; pop moves the last item to the root and **sifts down** toward the smaller child. Both O(log n).",
        "Peek is O(1); **finding an arbitrary item is O(n)**. A heap is not a search structure.",
        "**Bottom-up heapify is O(n)**: most nodes are near the bottom and move little. Measured under n swaps against n log n for pushes.",
        "Heap sort is **in place and O(n log n) worst case** but unstable and slower than Timsort; introsort uses it as a fallback.",
        "Top-k uses a **size-k min-heap**: O(n log k). For k close to n, sorting in C is faster.",
        "heapq compares tuple elements in order: put a **counter before the payload** so ties never compare tasks.",
        "Change a priority with **lazy deletion**, not by searching and re-heapifying.",
        "Python 3.14 adds **heappush_max and friends**; on earlier versions, negate numbers for a max-heap.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "In a heap stored in a list, where are the children of index 4?",
         "options": ["Indices 8 and 9", "Indices 9 and 10", "Indices 5 and 6", "Indices 10 and 11"], "answer": 1,
         "why": "Children are at 2i + 1 and 2i + 2, so 9 and 10 for i = 4. Indices 8 and 9 are what the 1-based formula 2i and 2i + 1 gives, which is wrong for 0-based lists; 5 and 6 are siblings further along the same level; 10 and 11 are off by one."},
        {"stem": "Why is bottom-up heapify O(n) when n separate pushes are O(n log n)?",
         "options": ["Most nodes are near the bottom, so they sift down only a few levels",
                     "heapify skips the leaves and only processes the root of the tree",
                     "Sift-down is a constant-time operation, while sift-up is logarithmic",
                     "heapify sorts the array first, which makes every sift-down free"], "answer": 0,
         "why": "Half the nodes are leaves and do no work, a quarter move at most one level, and so on: the total is bounded by n. heapify does process every parent, not only the root; sift-down is O(log n) like sift-up; and it does not sort anything."},
        {"stem": "You push (priority, task) tuples onto heapq and get `TypeError: '<' not supported`. What is the fix?",
         "options": ["Push (priority, counter, task) with a unique counter", "Give the task class a __hash__ method so it can be compared", "Use a list instead of a tuple for each heap entry", "Sort the heap list again after every single push"], "answer": 0,
         "why": "On a priority tie, heapq compares the next tuple element; a unique counter there means the task is never compared, and it preserves arrival order. Hashing is irrelevant to ordering, a list compares element-wise in exactly the same way, and sorting after every push is O(n log n) per push."},
        {"stem": "Which statement about heap sort is true?",
         "options": ["It is O(n log n) in the worst case and needs O(1) extra space", "It is stable, because it only ever swaps parents with their children", "It is usually faster than quicksort on arrays of random data", "It runs in O(n) on input that is already sorted"], "answer": 0,
         "why": "Heap sort's guarantee is n log n worst case, in place. It is not stable: swapping the root with the last element jumps across equal keys. Its scattered memory access makes it slower than quicksort in practice, and sorted input does not help it."},
    ]},
    "interview": {"title": "In an interview", "sub": "Describe the array layout, then the one-path repair.", "questions": [
        {"level": "core", "q": "Implement a min-heap. What are the costs of its operations?",
         "strong": "A strong answer uses the array layout, sifts toward the smaller child, and states O(1) peek, O(log n) push and pop, O(n) heapify.",
         "answer": [P("I store a complete binary tree in a list: children of i at 2i + 1 and 2i + 2, parent at (i − 1) // 2. Push appends and sifts up while the item is smaller than its parent. Pop saves the root, moves the last item to the root and sifts down, always swapping with the smaller child so the new parent is at most both children. Peek is O(1), push and pop are O(log n) because the height is ⌊log₂ n⌋, and building from n items bottom-up is O(n). Search for an arbitrary item is O(n).")]},
        {"level": "core", "q": "Find the k most frequent words in a large file.",
         "strong": "A strong answer counts with a hash map, selects with a size-k heap, and mentions the bucket alternative.",
         "answer": [P("Count with a Counter: O(n) over the words. Then select the top k of the m distinct words with a min-heap of size k (`heapq.nlargest(k, counts.items(), key=...)`), O(m log k), instead of sorting all m. If k is close to m, sorting is simpler and as fast. A bucket approach, an array indexed by frequency, gives O(m) when frequencies are bounded by n. For a file too big for memory, count in chunks and merge counts, or use an approximate sketch such as count-min with a heap of heavy hitters.")]},
        {"level": "advanced", "q": "How would you support changing the priority of an item already in a heap?",
         "strong": "A strong answer explains why in-place update needs a position index, and offers lazy deletion as the practical answer.",
         "answer": [P("Two ways. An indexed heap keeps a dict from item to its current array position, updated on every swap, so you can find the item in O(1), change its key, and sift up or down in O(log n). That is what textbook decrease-key assumes. In Python the practical choice is lazy deletion: mark the old entry dead through a dict, push a fresh entry, and skip dead entries when popping. It costs some extra memory for dead entries, which you can compact when they exceed a fraction of the heap, and it is what the heapq documentation recommends.")]},
    ]},
}

emit(lesson, "courses/dsa/lessons/01_patterns/1.9.js", "Heaps from the Inside")
