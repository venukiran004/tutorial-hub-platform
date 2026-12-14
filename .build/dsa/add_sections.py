"""Tested sections added to hand-written DSA lessons: Huffman coding and job
sequencing in 3.7, meet in the middle in 3.6.

Like add_traces.py, each insertion sits between marker comments and is
replaced on every run, and every printed output comes from running the code.
Run: python .build/dsa/add_sections.py
"""
import heapq
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lessonkit import CALLOUT, H2, P, ROOT, TRACE, _js, code, tree_layout

LESSONS = ROOT / "courses" / "dsa" / "lessons"


# ---------------------------------------------------------------- Huffman trace
FREQ = {"a": 45, "b": 13, "c": 12, "d": 16, "e": 9, "f": 5}


def huffman_trace():
    heap = [(w, i, s) for i, (s, w) in enumerate(sorted(FREQ.items(), key=lambda kv: (kv[1], kv[0])))]
    heapq.heapify(heap)
    children, weight, order = {}, dict(FREQ), len(heap)
    merges = []
    k = 0
    while len(heap) > 1:
        w1, _, x = heapq.heappop(heap)
        w2, _, y = heapq.heappop(heap)
        k += 1
        node = f"n{k}"
        children[node] = [x, y]
        weight[node] = w1 + w2
        merges.append((node, x, y))
        heapq.heappush(heap, (w1 + w2, order, node)); order += 1
    root = heap[0][2]
    pos = tree_layout(children, root, width=520, top=30, level_h=52)
    nodes = [{"id": n, "x": p["x"], "y": p["y"]} for n, p in pos.items()]
    edges = [[p, c, None] for p, cs in children.items() for c in cs]
    internal = list(children)

    codes = {}

    def walk(n, prefix):
        if n in children:
            walk(children[n][0], prefix + "0"); walk(children[n][1], prefix + "1")
        else:
            codes[n] = prefix or "0"
    walk(root, "")

    def text():
        return {n: (f"{n}:{weight[n]}" if n in FREQ else str(weight[n])) for n in pos}

    def frame(made, note, new=None, forest=None):
        nodes_t = {n: "hide" for n in internal if n not in made}
        if new:
            nodes_t[new] = "accent"
            for c in children[new]:
                nodes_t[c] = "good"
        e = {f"{p}-{c}": ("hide" if p not in made else ("accent" if p == new else "")) for p, cs in children.items() for c in cs}
        e = {k: v for k, v in e.items() if v}
        return {"nodes": nodes_t, "edges": e, "text": text(), "rows": [{"label": "heap", "items": forest}], "note": note}

    made = set()
    forest = sorted((FREQ[s], s) for s in FREQ)
    fr = [frame(made, "Six symbols and how often each occurs in a 100-character text. Huffman's algorithm builds the code tree bottom-up: put every symbol in a min-heap by weight, then repeatedly merge the two lightest trees into one whose weight is their sum.",
                forest=[f"{s}:{w}" for w, s in forest])]
    live = {s: FREQ[s] for s in FREQ}
    for node, x, y in merges:
        made.add(node)
        del live[x]; del live[y]
        live[node] = weight[node]
        items = [f"{n}:{w}" if n in FREQ else f"({w})" for n, w in sorted(live.items(), key=lambda kv: kv[1])]
        lx = f"{x}:{weight[x]}" if x in FREQ else f"the subtree of weight {weight[x]}"
        ly = f"{y}:{weight[y]}" if y in FREQ else f"the subtree of weight {weight[y]}"
        fr.append(frame(made, f"Pop the two lightest, {lx} and {ly}, and join them under a new node of weight {weight[x]} + {weight[y]} = {weight[node]}, pushed back on the heap." + (" Merging the lightest first is what pushes the rarest symbols deepest, giving them the longest codes." if node == "n1" else ""), node, items))
    final = frame(made, "", forest=[f"{s}={codes[s]}" for s in sorted(FREQ)])
    final["edgeLabels"] = {f"{p}-{c}": str(i) for p, cs in children.items() for i, c in enumerate(cs)}
    final["labels"] = {s: codes[s] for s in FREQ}
    cost = sum(FREQ[s] * len(codes[s]) for s in FREQ)
    final["note"] = f"One tree remains. Label every left edge 0 and right edge 1; a symbol's code is the path from the root. a, the most frequent, gets one bit, and e and f get four. Encoding the text takes Σ frequency × code length = {cost} bits, against 300 for a fixed 3-bit code. No code is a prefix of another, because symbols sit only at leaves."
    fr.append(final)
    assert cost == 224
    return TRACE("graph", "Building a Huffman code with a min-heap",
                 "Blue is the node just created and green its two children, the lightest trees in the heap. Each node shows its weight; leaves also show their symbol. The strip underneath is the heap after each merge. The last frame labels the edges and shows each symbol's code under its leaf.",
                 fr, nodes=nodes, edges=edges, width=520, height=300)


HUFFMAN = code("huffman.py — the code, its optimality checked by brute force, and a round trip", '''
import heapq, itertools, random
from collections import Counter

def huffman_codes(freq):
    """freq: symbol -> count. Returns symbol -> bit string. O(k log k) for k symbols."""
    if len(freq) == 1:
        return {next(iter(freq)): "0"}                    # one symbol still needs one bit
    tie = itertools.count()                               # never compare the trees themselves
    heap = [(w, next(tie), sym) for sym, w in freq.items()]
    heapq.heapify(heap)
    while len(heap) > 1:
        w1, _, a = heapq.heappop(heap)
        w2, _, b = heapq.heappop(heap)
        heapq.heappush(heap, (w1 + w2, next(tie), (a, b)))  # a tree is a symbol or a pair of trees
    codes, stack = {}, [(heap[0][2], "")]
    while stack:
        node, prefix = stack.pop()
        if isinstance(node, tuple):
            stack += [(node[0], prefix + "0"), (node[1], prefix + "1")]
        else:
            codes[node] = prefix
    return codes

def best_merge_cost(weights):
    """Brute force: try every order of merging two trees. Any code tree arises from some order."""
    if len(weights) == 1:
        return 0
    best = None
    for i, j in itertools.combinations(range(len(weights)), 2):
        rest = [w for k, w in enumerate(weights) if k not in (i, j)]
        c = weights[i] + weights[j] + best_merge_cost(rest + [weights[i] + weights[j]])
        best = c if best is None else min(best, c)
    return best

random.seed(1)
for _ in range(300):
    freq = {chr(97 + i): random.randint(1, 30) for i in range(random.randint(1, 6))}
    codes = huffman_codes(freq)
    cost = sum(freq[s] * len(codes[s]) for s in freq)
    assert len(freq) == 1 or cost == best_merge_cost(list(freq.values()))
    assert not any(a != b and codes[b].startswith(codes[a]) for a in codes for b in codes)   # prefix-free
print("300 random alphabets: Huffman's cost equals the best of every merge order; every code is prefix-free")

text = "abracadabra alakazam " * 50
codes = huffman_codes(Counter(text))
bits = "".join(codes[ch] for ch in text)
decode, out, cur = {v: k for k, v in codes.items()}, [], ""
for bit in bits:                                          # prefix-free: the first match is the symbol
    cur += bit
    if cur in decode:
        out.append(decode[cur]); cur = ""
assert "".join(out) == text
fixed = len(text) * (len(codes) - 1).bit_length()
print(f"{len(text):,} characters, {len(codes)} symbols: Huffman {len(bits):,} bits, fixed-length {fixed:,} bits, round trip OK")
print({k: codes[k] for k in sorted(codes, key=lambda s: (len(codes[s]), s))})
''')

JOBS = code("jobs.py — job sequencing with deadlines: greedy by profit, latest free slot", '''
import itertools, random

def schedule(jobs):
    """jobs: (deadline, profit), each taking one unit of time. Maximise the total profit of jobs done on time.
    Greedy: most profitable first, each in the latest free slot at or before its deadline."""
    if not jobs:
        return 0, []
    T = max(d for d, _ in jobs)
    free = list(range(T + 1))                             # union-find: free[t] = latest free slot <= t (0 = none)
    def find(t):
        while free[t] != t:
            free[t] = free[free[t]]; t = free[t]
        return t
    total, done = 0, []
    for d, p in sorted(jobs, key=lambda j: -j[1]):
        slot = find(min(d, T))
        if slot > 0:
            free[slot] = slot - 1                         # the slot is used: point it to the one before
            total += p; done.append((slot, d, p))
    return total, sorted(done)

def brute(jobs):
    best = 0
    for k in range(len(jobs) + 1):
        for chosen in itertools.combinations(jobs, k):
            ds = sorted(d for d, _ in chosen)             # feasible iff the i-th earliest deadline is >= i
            if all(d >= i + 1 for i, d in enumerate(ds)):
                best = max(best, sum(p for _, p in chosen))
    return best

random.seed(2)
for _ in range(1500):
    jobs = [(random.randint(1, 5), random.randint(1, 50)) for _ in range(random.randint(0, 9))]
    assert schedule(jobs)[0] == brute(jobs)
print("1,500 random job sets: greedy profit equals the best feasible subset")
print(schedule([(2, 100), (1, 19), (2, 27), (1, 25), (3, 15)]))
''')

MITM = code("mitm.py — the subset sum closest to a target, for 36 numbers", '''
import bisect, random, time

def subset_sums(nums):
    sums = [0]
    for x in nums:
        sums += [s + x for s in sums]                     # doubles each time: 2^len(nums) sums
    return sums

def closest_mitm(nums, target):
    """Split in half, enumerate each half, sort one, and binary search it for every sum of the other.
    O(2^(n/2) · n) instead of O(2^n)."""
    left, right = subset_sums(nums[: len(nums) // 2]), sorted(subset_sums(nums[len(nums) // 2:]))
    best = abs(target)                                    # the empty subset
    for s in left:
        i = bisect.bisect_left(right, target - s)         # the right sums either side of what s needs
        for j in (i - 1, i):
            if 0 <= j < len(right):
                best = min(best, abs(s + right[j] - target))
    return best

def closest_brute(nums, target):
    return min(abs(s - target) for s in subset_sums(nums))

random.seed(3)
for _ in range(500):
    nums = [random.randint(-50, 50) for _ in range(random.randint(0, 14))]
    target = random.randint(-200, 200)
    assert closest_mitm(nums, target) == closest_brute(nums, target)
print("500 random cases: meet in the middle matches every subset")
for n in (20, 22, 24):
    nums = [random.randint(-10**7, 10**7) for _ in range(n)]; target = random.randint(-10**8, 10**8)
    t = time.perf_counter(); a = closest_brute(nums, target); tb = time.perf_counter() - t
    t = time.perf_counter(); b = closest_mitm(nums, target); tm = time.perf_counter() - t
    assert a == b
    print(f"n = {n}: all 2^{n} subsets {tb * 1000:6.0f} ms   meet in the middle {tm * 1000:5.0f} ms")
nums = [random.randint(-10**7, 10**7) for _ in range(36)]
t = time.perf_counter(); closest_mitm(nums, 12345); tm = time.perf_counter() - t
print(f"n = 36: meet in the middle {tm:.1f} s, where every subset would be 2^36 = {2**36:,}")
''')


def blocks_37():
    return [
        H2("04", "classics", "Two more proven greedies", "Huffman coding and job sequencing"),
        P("Two classic greedy algorithms come up often enough to know by name, and both rest on exchange arguments like the one in section 02. **Huffman coding** builds the optimal prefix-free code for symbols with known frequencies: the code that minimises Σ frequency × code length. The greedy rule is to merge the two lightest trees. The exchange argument: in some optimal tree, the two least frequent symbols are siblings at the deepest level, since swapping a deeper, more frequent symbol with a less frequent one can only lower the cost. Merging them and recursing on the smaller alphabet gives the rest."),
        huffman_trace(),
        HUFFMAN,
        P("The brute force tries every order of merging two trees, which reaches every possible code tree, and the greedy cost matches it on every random alphabet. The tie counter in the heap entries matters for the same reason as in Lesson 1.9: when two weights are equal, heapq would otherwise compare the trees, a string with a tuple, and fail. Real compressors (DEFLATE in zip and gzip) use Huffman codes for the final stage, with code lengths capped and stored in the header."),
        P("**Job sequencing with deadlines**: each job takes one unit of time and earns its profit only if finished by its deadline. Take jobs from most to least profitable, and put each in the **latest** free slot at or before its deadline, skipping it if there is none. Using the latest slot keeps earlier slots free for jobs with tighter deadlines, which is the exchange step. A union-find over slots finds the latest free one in near-constant time, so the whole algorithm is O(n log n) for the sort."),
        JOBS,
        CALLOUT("insight", "The same exchange shape, three times",
                "Earliest end for intervals, the two lightest for Huffman, the most profitable in its latest slot for jobs: each time the proof takes an optimal solution that disagrees with the greedy choice and swaps one element without making it worse. When you cannot find that swap, search for a counterexample with a brute force instead, as section 01 did."),
    ]


def blocks_36():
    return [
        H2("04", "mitm", "Meet in the middle", "Two halves of 2^(n/2) instead of one 2^n"),
        P("Bitmask DP handles n up to about 20. Some subset problems have n near 40 and no useful state to share, such as \"the subset sum closest to a target\", where every subset could matter. **Meet in the middle** splits the items into two halves, enumerates the 2^(n/2) subset sums of each, sorts one list, and for every sum in the other list binary-searches for the partner that brings the total closest to the target. The cost drops from 2ⁿ to about 2^(n/2) · n: from a trillion operations at n = 40 to a few tens of millions."),
        MITM,
        P("Each step of 2 in n multiplies the brute force's time by about 4 and the split version's by about 2. At n = 36 the brute force would enumerate 69 billion subsets; the split version finishes in under a second. Memory is the limit: each half's list has 2^(n/2) entries, 262,144 at n = 36 and a million at n = 40, which is about where Python lists stop being comfortable."),
        CALLOUT("mental", "When to reach for it",
                "The signals are n between about 30 and 45, a question over subsets or assignments, and an answer that combines one choice from each half simply: a sum, an XOR, a count of pairs meeting a condition. The halves must be combinable by sorting, hashing or two pointers. If n is 20 or less, plain enumeration or bitmask DP is simpler; if n is in the hundreds, the problem wants a polynomial idea such as knapsack DP over values."),
    ]


EDITS = [
    ("37-classics", "03_recursion/3.7.js", '    { t: "exercise",\n      kind: "Challenge",', blocks_37),
    ("36-mitm", "03_recursion/3.6.js", '    { t: "callout",\n      kind: "scenario",', blocks_36),
]

EXTRA = [   # (file, marker text, unique anchor, text to insert before the anchor)
    ("03_recursion/3.7.js", '["Huffman coding", ', '        ["0/1 knapsack, weighted intervals", "any order", "fails: use DP"],',
     '        ["Huffman coding", "merge the two lightest trees", "proven by exchange"],\n        ["Job sequencing with deadlines", "most profitable first, latest free slot", "proven by exchange"],\n'),
    ("03_recursion/3.7.js", '**Huffman**: merge', '    "Gas station: **restart after any deficit**, and −1 exactly when total fuel is short."',
     '    "**Huffman**: merge the two lightest trees; 224 bits against 300 for a fixed-length code on the example.",\n    "**Job sequencing**: most profitable first, each in the **latest free slot** before its deadline.",\n'),
    ("03_recursion/3.6.js", 'splits n ≤ 40 items', '    "Bitmask DP fits when **n ≤ about 20**; beyond that, look for another idea."',
     '    "**Meet in the middle** splits n ≤ 40 items into two halves of 2^(n/2) and combines them by sorting and binary search.",\n'),
]


def main():
    for key, rel, anchor, make in EDITS:
        path = LESSONS / rel
        src = path.read_text(encoding="utf8")
        src = re.sub(r"    /\* section:" + re.escape(key) + r" .*?/\* end section:" + re.escape(key) + r" \*/\n", "", src, flags=re.S)
        if src.count(anchor) != 1:
            raise SystemExit(f"{rel}: anchor for {key} found {src.count(anchor)} times")
        body = ",\n".join("    " + _js(b, 2) for b in make())
        text = (f"    /* section:{key} — generated by .build/dsa/add_sections.py; edit that script, not this block */\n"
                f"{body},\n    /* end section:{key} */\n")
        path.write_text(src.replace(anchor, text + anchor), encoding="utf8", newline="\n")
        print(f"{rel}: section {key}")
    for rel, marker, anchor, text in EXTRA:
        path = LESSONS / rel
        src = path.read_text(encoding="utf8")
        if marker in src:
            continue
        if src.count(anchor) != 1:
            raise SystemExit(f"{rel}: extra anchor found {src.count(anchor)} times: {anchor[:50]}")
        path.write_text(src.replace(anchor, text + anchor), encoding="utf8", newline="\n")
        print(f"{rel}: added {marker!a}")


if __name__ == "__main__":
    main()
