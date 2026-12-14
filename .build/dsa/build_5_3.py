"""Lesson 5.3 — The Ladder: Trees, Heaps, Sorting and Backtracking."""
import math
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lessonkit import (CALLOUT, H2, P, TABLE, VIZ, emit, solution)

TREE = '''
import random, time
from collections import deque

class Node:
    __slots__ = ("val", "left", "right")
    def __init__(self, val, left=None, right=None):
        self.val, self.left, self.right = val, left, right

def random_tree(n, rnd, values=None):
    """n nodes, each attached to a random free child slot of an earlier node."""
    if n == 0: return None
    nodes = [Node(values[0] if values else rnd.randint(-9, 9))]
    free = [(nodes[0], "left"), (nodes[0], "right")]
    for i in range(1, n):
        parent, side = free.pop(rnd.randrange(len(free)))
        child = Node(values[i] if values else rnd.randint(-9, 9))
        setattr(parent, side, child); nodes.append(child)
        free += [(child, "left"), (child, "right")]
    return nodes[0]

def chain(n, val=1):
    """A path-shaped tree: every node has only a left child."""
    root = cur = Node(val)
    for _ in range(n - 1):
        cur.left = Node(val); cur = cur.left
    return root

def balanced_bst(keys):
    """Balanced BST from sorted keys, built iteratively."""
    if not keys: return None
    root = Node(None); stack = [(root, 0, len(keys))]
    while stack:
        node, lo, hi = stack.pop(); mid = (lo + hi) // 2; node.val = keys[mid]
        if lo < mid: node.left = Node(None); stack.append((node.left, lo, mid))
        if mid + 1 < hi: node.right = Node(None); stack.append((node.right, mid + 1, hi))
    return root
'''

Q = []   # (title, difficulty, minutes, statement, requirements, hint, solution)

Q.append(("01. Maximum depth of a binary tree", "foundation", 10,
          "Return the number of nodes on the longest path from the root down to a leaf. An empty tree has depth 0. Pattern: lesson 2.8.",
          ["O(n) time", "Works on a 100,000-node path-shaped tree, so no recursion"],
          "Process the tree level by level with a queue; the number of levels is the depth.",
          solution("q01.py", TREE + '''
def max_depth(root):
    """Breadth-first, one level per loop: O(n) time, O(width) space."""
    depth, level = 0, [root] if root else []
    while level:
        depth += 1
        level = [c for n in level for c in (n.left, n.right) if c]
    return depth

def max_depth_brute(root):
    """Record every node's parent, then walk up from each node: O(n·h)."""
    parent, stack, nodes = {root: None} if root else {}, [root] if root else [], []
    while stack:
        n = stack.pop(); nodes.append(n)
        for c in (n.left, n.right):
            if c: parent[c] = n; stack.append(c)
    best = 0
    for n in nodes:
        d = 0
        while n: d += 1; n = parent[n]
        best = max(best, d)
    return best

rnd = random.Random(1)
for _ in range(2000):
    t = random_tree(rnd.randint(0, 40), rnd)
    assert max_depth(t) == max_depth_brute(t)
t = chain(3000)
t0 = time.perf_counter(); a = max_depth_brute(t); tb = time.perf_counter() - t0
t0 = time.perf_counter(); b = max_depth(t); tf = time.perf_counter() - t0
assert a == b == 3000 and max_depth(chain(100_000)) == 100_000
print(f"Q01 maximum depth: 2,000 random trees agree; a 3,000-node path: walking up {tb * 1000:.0f} ms, levels {tf * 1000:.1f} ms ({tb / tf:,.0f}x)")
''', [P("Each level is built from the previous one, so every node is touched once. The recursive one-liner, 1 + max(depth(left), depth(right)), is correct and is what interviewers expect first, but on the 100,000-node path it raises `RecursionError`: say so, and offer the iterative version. The brute force walks from every node up to the root, which on a path is n²/2 steps.")])))

Q.append(("02. Validate a binary search tree", "core", 15,
          "Return whether a binary tree is a valid BST: every key in a node's left subtree is smaller than the node's key, and every key in its right subtree is larger. Pattern: lesson 2.9.",
          ["Check against the whole subtree, not only the children", "O(n) time, iterative"],
          "Carry an open interval (low, high) down the tree: the left child narrows high to the parent's key, the right child narrows low.",
          solution("q02.py", TREE + '''
def is_bst(root):
    stack = [(root, float("-inf"), float("inf"))] if root else []
    while stack:
        n, lo, hi = stack.pop()
        if not lo < n.val < hi:
            return False
        if n.left: stack.append((n.left, lo, n.val))
        if n.right: stack.append((n.right, n.val, hi))
    return True

def values(n):
    out, stack = [], [n] if n else []
    while stack:
        x = stack.pop(); out.append(x.val)
        stack += [c for c in (x.left, x.right) if c]
    return out

def is_bst_brute(root):
    """Compare each node with every key in both its subtrees: O(n·h)."""
    stack = [root] if root else []
    while stack:
        n = stack.pop()
        if any(v >= n.val for v in values(n.left)) or any(v <= n.val for v in values(n.right)):
            return False
        stack += [c for c in (n.left, n.right) if c]
    return True

def insert_all(keys):
    root = None
    for k in keys:
        if root is None: root = Node(k); continue
        cur = root
        while True:
            side = "left" if k < cur.val else "right"
            if getattr(cur, side) is None: setattr(cur, side, Node(k)); break
            cur = getattr(cur, side)
    return root

rnd = random.Random(2)
valid = 0
for _ in range(3000):
    keys = rnd.sample(range(100), rnd.randint(0, 25))
    t = insert_all(keys)
    if keys and rnd.random() < 0.6:                       # corrupt: change one key somewhere
        nodes = []; stack = [t]
        while stack:
            x = stack.pop(); nodes.append(x); stack += [c for c in (x.left, x.right) if c]
        rnd.choice(nodes).val = rnd.randint(-5, 105)
    assert is_bst(t) == is_bst_brute(t)
    valid += is_bst(t)
t = insert_all(range(3000))                               # sorted inserts: a 3,000-deep right path
t0 = time.perf_counter(); a = is_bst_brute(t); tb = time.perf_counter() - t0
t0 = time.perf_counter(); b = is_bst(t); tf = time.perf_counter() - t0
assert a and b
print(f"Q02 validate a BST: 3,000 trees agree ({valid:,} valid); a 3,000-node path: every subtree {tb * 1000:.0f} ms, bounds {tf * 1000:.1f} ms ({tb / tf:,.0f}x)")
''', [P("The interval check fails at the first node whose key leaves its range, and the range is exactly the set of keys the BST property allows at that position. The tempting wrong answer compares each node only with its children: in a tree with 5 at the root, 3 as its left child and 6 as the right child of 3, every parent-child pair is in order, but 6 is in 5's left subtree. The random corruptions in the test produce exactly such cases. Duplicates are rejected here because the definition uses strict inequalities; say which convention you use.")])))

Q.append(("03. Lowest common ancestor in a BST", "core", 12,
          "Given a BST and two keys p and q that are both present, return the lowest node that has both in its subtree (a node counts as its own descendant). Pattern: lesson 2.9.",
          ["O(h) per query, using the ordering", "No parent pointers and no path lists"],
          "If both keys are smaller than the current node, the answer is on the left; if both are larger, on the right; otherwise the current node splits them.",
          solution("q03.py", TREE + '''
def lca_bst(root, p, q):
    lo, hi = min(p, q), max(p, q)
    n = root
    while n:
        if hi < n.val: n = n.left
        elif lo > n.val: n = n.right
        else: return n.val                                # lo <= n.val <= hi: the paths split here

def lca_brute(root, p, q):
    """Ignore the ordering: find both root-to-node paths by search over the whole tree, O(n)."""
    def path(target):
        stack = [(root, [root])]
        while stack:
            n, pth = stack.pop()
            if n.val == target: return pth
            stack += [(c, pth + [c]) for c in (n.left, n.right) if c]
    a, b = path(p), path(q)
    i = 0
    while i < min(len(a), len(b)) and a[i] is b[i]: i += 1
    return a[i - 1].val

rnd = random.Random(3)
for _ in range(2000):
    keys = sorted(rnd.sample(range(1000), rnd.randint(1, 40)))
    t = balanced_bst(keys)
    p, q = rnd.choice(keys), rnd.choice(keys)
    assert lca_bst(t, p, q) == lca_brute(t, p, q)
keys = list(range(0, 2 * 4095, 2)); t = balanced_bst(keys)
qs = [(rnd.choice(keys), rnd.choice(keys)) for _ in range(300)]
t0 = time.perf_counter(); a = [lca_brute(t, p, q) for p, q in qs]; tb = time.perf_counter() - t0
t0 = time.perf_counter(); b = [lca_bst(t, p, q) for p, q in qs]; tf = time.perf_counter() - t0
assert a == b
print(f"Q03 LCA in a BST: 2,000 random cases agree; 300 queries on 4,095 keys: search the tree {tb * 1000:.0f} ms, follow the order {tf * 1000:.2f} ms ({tb / tf:,.0f}x)")
''', [P("The two keys go the same way from the root until some node lies between them (inclusive); that node is the deepest one whose subtree contains both, so it is the LCA. The walk is O(h): O(log n) when balanced, O(n) on a degenerate tree. The brute force ignores the ordering and works on any binary tree, which is what the general LCA of Lesson 2.8 must do; here the ordering removes the need to search.")])))

Q.append(("04. Kth smallest key in a BST", "core", 15,
          "Return the kth smallest key (1-based) in a BST. Assume 1 ≤ k ≤ n. Pattern: lesson 2.9.",
          ["Stop as soon as the kth key is reached: O(h + k)", "Iterative in-order traversal"],
          "In-order traversal visits keys in sorted order. Run it with an explicit stack and count as you pop.",
          solution("q04.py", TREE + '''
def kth_smallest(root, k):
    stack, n = [], root
    while True:
        while n:                                          # go as far left as possible
            stack.append(n); n = n.left
        n = stack.pop()
        k -= 1
        if k == 0:
            return n.val
        n = n.right

def kth_brute(root, k):
    vals, stack = [], [root]
    while stack:
        x = stack.pop(); vals.append(x.val); stack += [c for c in (x.left, x.right) if c]
    return sorted(vals)[k - 1]

rnd = random.Random(4)
for _ in range(2000):
    keys = sorted(rnd.sample(range(10_000), rnd.randint(1, 50)))
    t = balanced_bst(keys)
    k = rnd.randint(1, len(keys))
    assert kth_smallest(t, k) == kth_brute(t, k) == keys[k - 1]
t = balanced_bst(list(range(100_000)))
ks = [rnd.randint(1, 50) for _ in range(40)]
t0 = time.perf_counter(); a = [kth_brute(t, k) for k in ks]; tb = time.perf_counter() - t0
t0 = time.perf_counter(); b = [kth_smallest(t, k) for k in ks]; tf = time.perf_counter() - t0
assert a == b
print(f"Q04 kth smallest: 2,000 random cases agree; 40 queries with k <= 50 on 100,000 keys: collect and sort {tb * 1000:.0f} ms, stop early {tf * 1000:.2f} ms ({tb / tf:,.0f}x)")
''', [P("The left spine costs O(h), and each further pop moves to the next key in order, so the kth key is reached after O(h + k) work. The brute force collects and sorts all n keys every time. The usual follow-up is \"what if the tree changes often and you ask often?\": store each node's subtree size, then descend by comparing k with the left subtree's size, O(h) per query, updating the sizes on insert and delete.")])))

Q.append(("05. Count downward paths with a given sum", "advanced", 25,
          "Count the paths in a binary tree whose node values sum to a target, where a path goes downwards from any node to any node below it (or is a single node). Values may be negative. Pattern: lessons 2.8 and 1.5.",
          ["O(n) time with prefix sums along the root path", "Undo the prefix count when leaving a node", "Iterative, for deep trees"],
          "On the path from the root to the current node, a downward path ending here has sum target exactly when some earlier prefix sum equals current prefix − target. Keep a counter of prefix sums on the current root path.",
          solution("q05.py", TREE + '''
from collections import Counter

def count_paths(root, target):
    seen, count = Counter({0: 1}), 0                      # prefix sums on the current root path
    stack = [(root, 0, False)] if root else []
    while stack:
        n, prefix, leaving = stack.pop()
        if leaving:
            seen[prefix] -= 1                             # undo: this node leaves the root path
            continue
        prefix += n.val
        count += seen[prefix - target]
        seen[prefix] += 1
        stack.append((n, prefix, True))
        stack += [(c, prefix, False) for c in (n.left, n.right) if c]
    return count

def count_brute(root, target):
    """From every node, walk every downward path: O(n·h)."""
    total, starts = 0, [root] if root else []
    while starts:
        s = starts.pop(); starts += [c for c in (s.left, s.right) if c]
        stack = [(s, s.val)]
        while stack:
            n, acc = stack.pop()
            total += acc == target
            stack += [(c, acc + c.val) for c in (n.left, n.right) if c]
    return total

rnd = random.Random(5)
for _ in range(3000):
    t = random_tree(rnd.randint(0, 30), rnd)
    target = rnd.randint(-6, 6)
    assert count_paths(t, target) == count_brute(t, target)
t = chain(3000, 1)
t0 = time.perf_counter(); a = count_brute(t, 50); tb = time.perf_counter() - t0
t0 = time.perf_counter(); b = count_paths(t, 50); tf = time.perf_counter() - t0
assert a == b == 3000 - 50 + 1
print(f"Q05 path sum: 3,000 random trees agree; a 3,000-node path of 1s: every start {tb * 1000:.0f} ms, prefix sums {tf * 1000:.1f} ms ({tb / tf:,.0f}x)")
''', [P("This is Lesson 1.5's \"subarrays summing to k\" moved onto a tree. Along the root path the values form an array, and a downward path ending at the current node is a subarray ending here. The difference from the array version is backtracking: when the traversal leaves a node, its prefix sum must be removed from the counter, or paths in a sibling's subtree would match prefixes from a branch they are not on. The `leaving` marker on the stack does that undo in the iterative version."),
               P("The counter starts with {0: 1} so that paths beginning at the root are counted. Negative values are why a sliding window cannot work: sums do not grow monotonically along a path.")])))

Q.append(("06. Kth largest element", "core", 12,
          "Return the kth largest value in an unsorted list (counting duplicates separately). Pattern: lesson 1.9.",
          ["O(n log k) time and O(k) extra space", "Say when sorting or quickselect is the better choice"],
          "Keep a min-heap of the k largest values seen so far. Its root is the smallest of them, which is the current kth largest.",
          solution("q06.py", '''
import heapq, random, time

def kth_largest(nums, k):
    heap = nums[:k]
    heapq.heapify(heap)                                   # O(k)
    for x in nums[k:]:
        if x > heap[0]:
            heapq.heapreplace(heap, x)                    # pop the smallest, push x: O(log k)
    return heap[0]

def kth_brute(nums, k):
    """Remove the maximum k - 1 times: O(n·k)."""
    rest = list(nums)
    for _ in range(k - 1):
        rest.remove(max(rest))
    return max(rest)

rnd = random.Random(6)
for _ in range(3000):
    nums = [rnd.randint(-20, 20) for _ in range(rnd.randint(1, 40))]
    k = rnd.randint(1, len(nums))
    assert kth_largest(nums, k) == kth_brute(nums, k) == sorted(nums, reverse=True)[k - 1]
nums = [rnd.random() for _ in range(100_000)]
t0 = time.perf_counter(); a = kth_brute(nums, 500); tb = time.perf_counter() - t0
t0 = time.perf_counter(); b = kth_largest(nums, 500); tf = time.perf_counter() - t0
t0 = time.perf_counter(); c = sorted(nums)[-500]; ts = time.perf_counter() - t0
assert a == b == c
print(f"Q06 kth largest: 3,000 random cases agree; n = 100,000, k = 500: remove max {tb * 1000:.0f} ms, heap {tf * 1000:.1f} ms ({tb / tf:,.0f}x); sorted() {ts * 1000:.1f} ms")
''', [P("After processing any prefix, the heap holds that prefix's k largest values, so at the end its root is the kth largest. Each item costs at most O(log k), and most items in random order are smaller than the root and cost one comparison. The printed `sorted()` time is the honest comparison. Here the heap loop is several times faster than sorting, because in random order most items lose one comparison against the root and are skipped, but sorting in C stays within a small factor and is the simpler code. The heap matters most when the data streams in, when n is far larger than memory, or when k is small and n huge. Quickselect (Lesson 2.10) is O(n) expected and is the textbook answer if you are asked to beat O(n log k).")])))

Q.append(("07. Merge k sorted lists", "core", 15,
          "Merge k sorted lists into one sorted list. Pattern: lesson 1.9.",
          ["O(N log k) for N items in total", "Ties between equal values must not compare anything else"],
          "Keep a heap of one (value, list index, position) entry per list. Pop the smallest, then push the next item from the same list.",
          solution("q07.py", '''
import heapq, random, time

def merge_k(lists):
    heap = [(lst[0], i, 0) for i, lst in enumerate(lists) if lst]   # the list index breaks ties
    heapq.heapify(heap)
    out = []
    while heap:
        val, i, j = heapq.heappop(heap)
        out.append(val)
        if j + 1 < len(lists[i]):
            heapq.heappush(heap, (lists[i][j + 1], i, j + 1))
    return out

def merge_brute(lists):
    """Scan all k heads for the smallest at every step: O(N·k)."""
    pos, out = [0] * len(lists), []
    while True:
        best = None
        for i, lst in enumerate(lists):
            if pos[i] < len(lst) and (best is None or lst[pos[i]] < lists[best][pos[best]]):
                best = i
        if best is None:
            return out
        out.append(lists[best][pos[best]]); pos[best] += 1

rnd = random.Random(7)
for _ in range(2000):
    lists = [sorted(rnd.randint(0, 30) for _ in range(rnd.randint(0, 8))) for _ in range(rnd.randint(0, 8))]
    assert merge_k(lists) == merge_brute(lists) == sorted(x for l in lists for x in l)
lists = [sorted(rnd.random() for _ in range(100)) for _ in range(300)]
t0 = time.perf_counter(); a = merge_brute(lists); tb = time.perf_counter() - t0
t0 = time.perf_counter(); b = merge_k(lists); tf = time.perf_counter() - t0
assert a == b
print(f"Q07 merge k lists: 2,000 random cases agree; 300 lists of 100: scan all heads {tb * 1000:.0f} ms, heap {tf * 1000:.1f} ms ({tb / tf:,.0f}x)")
''', [P("The heap always holds the smallest unmerged item of each non-empty list, so its minimum is the smallest unmerged item overall. Each of the N items is pushed and popped once in a heap of at most k entries: O(N log k). The list index in the tuple matters: if two lists have equal heads and the payload were a linked-list node, Python would try to compare the nodes and raise `TypeError`. `heapq.merge(*lists)` does the same thing lazily, and divide-and-conquer pairwise merging is an equally good O(N log k) answer.")])))

Q.append(("08. Rearrange so no two neighbours match", "advanced", 20,
          "Rearrange the characters of a string so that no two adjacent characters are equal, or return \"\" if that is impossible. Pattern: lesson 1.9 (greedy with a heap).",
          ["O(n log a) for an alphabet of size a", "Decide impossibility before building anything", "Checked against trying every permutation on short strings"],
          "It is impossible exactly when one character occurs more than ⌈n/2⌉ times. Otherwise, repeatedly place the most frequent character that is not the one just placed.",
          solution("q08.py", '''
import heapq, itertools, random, time
from collections import Counter

def reorganise(s):
    counts = Counter(s)
    if counts and max(counts.values()) > (len(s) + 1) // 2:
        return ""
    heap = [(-c, ch) for ch, c in counts.items()]
    heapq.heapify(heap)
    out, held = [], None                                  # held: the character just used, kept out for one turn
    while heap:
        c, ch = heapq.heappop(heap)
        out.append(ch)
        if held:
            heapq.heappush(heap, held)
        held = (c + 1, ch) if c + 1 < 0 else None
    return "".join(out)

def possible_brute(s):
    return any(all(a != b for a, b in zip(p, p[1:])) for p in set(itertools.permutations(s)))

rnd = random.Random(8)
for _ in range(1500):
    s = "".join(rnd.choice("aabbc"[: rnd.randint(1, 5)]) for _ in range(rnd.randint(0, 8)))
    r = reorganise(s)
    if s:
        assert bool(r) == possible_brute(s)
    if r:
        assert sorted(r) == sorted(s) and all(a != b for a, b in zip(r, r[1:]))
s = "aaaabbbccd"
t0 = time.perf_counter(); a = possible_brute(s); tb = time.perf_counter() - t0
t0 = time.perf_counter(); b = reorganise(s); tf = time.perf_counter() - t0
assert a and b
print(f"Q08 reorganise: 1,500 random strings agree; {s!r}: every permutation {tb * 1000:.0f} ms, heap {tf * 1000:.2f} ms ({tb / tf:,.0f}x) -> {b!r}")
''', [P("The bound is necessary: a character used more than ⌈n/2⌉ times must have two copies adjacent in any arrangement. The greedy shows it is also sufficient. Placing the most frequent remaining character keeps the largest count from ever exceeding what the remaining slots can separate, and holding the last-used character out of the heap for one turn is what guarantees no repeat. Each step is a heap operation on at most a entries, where a is the alphabet size."),
               P("The test checks validity directly (same letters, no equal neighbours) rather than comparing with one expected string, because many correct arrangements exist. The brute force tries every distinct permutation, which for ten characters is already 12,600 arrangements and grows factorially.")])))

Q.append(("09. Largest number from a list", "core", 15,
          "Arrange a list of non-negative integers so that their concatenation is the largest possible number, returned as a string. Pattern: lesson 2.10 (sorting by a custom order).",
          ["Sort with a comparator, using `functools.cmp_to_key`", "Return \"0\", not \"000\", when every number is 0"],
          "Put a before b exactly when the string a + b is larger than b + a.",
          solution("q09.py", '''
import itertools, random, time
from functools import cmp_to_key

def largest_number(nums):
    strs = [str(x) for x in nums]
    strs.sort(key=cmp_to_key(lambda a, b: (b + a > a + b) - (b + a < a + b)))   # a first if a+b is larger
    joined = "".join(strs)
    return "0" if joined and joined[0] == "0" else joined

def largest_brute(nums):
    return str(max(int("".join(map(str, p))) for p in itertools.permutations(nums))) if nums else ""

rnd = random.Random(9)
for _ in range(2000):
    nums = [rnd.choice([0, rnd.randint(0, 9), rnd.randint(0, 99), rnd.randint(0, 999)]) for _ in range(rnd.randint(1, 6))]
    assert largest_number(nums) == largest_brute(nums), nums
nums = [3, 30, 34, 5, 9, 330, 303, 98, 0]
t0 = time.perf_counter(); a = largest_brute(nums); tb = time.perf_counter() - t0
t0 = time.perf_counter(); b = largest_number(nums); tf = time.perf_counter() - t0
assert a == b
print(f"Q09 largest number: 2,000 random lists agree; 9 numbers: every order {tb * 1000:.0f} ms, sort {tf * 1000:.3f} ms ({tb / tf:,.0f}x) -> {b}")
''', [P("Comparing digits or numeric values gives wrong answers: 3 and 30 must be ordered 3, 30 (330 > 303), although 30 is larger. The pairwise rule a + b against b + a is the exchange argument: if a + b > b + a, swapping an adjacent b, a pair into a, b never makes the result smaller. For sorting to be valid the rule must also be **transitive**, which it is (it is equivalent to comparing the infinite repetitions aaa… and bbb…), and the random test against every permutation checks it."),
               P("The leading-zero case is the usual interview catch: [0, 0] would produce \"00\". Sorting costs O(n log n) comparisons, each O(L) for numbers of L digits.")])))

Q.append(("10. Count smaller numbers to the right", "advanced", 30,
          "For each element of a list, count how many elements to its right are strictly smaller. Return the list of counts. Pattern: lesson 2.10 (merge sort).",
          ["O(n log n) time", "Equal values are not counted", "Checked against the O(n²) double loop"],
          "Merge sort the indices. When an element from the left half is placed, every element already taken from the right half is smaller than it and was to its right.",
          solution("q10.py", '''
import random, time

def count_smaller(nums):
    n = len(nums)
    counts, idx = [0] * n, list(range(n))
    width = 1
    while width < n:                                      # bottom-up merge sort of indices by value
        for lo in range(0, n, 2 * width):
            mid, hi = min(lo + width, n), min(lo + 2 * width, n)
            left, right = idx[lo:mid], idx[mid:hi]
            i = j = 0; k = lo
            while i < len(left):
                if j < len(right) and nums[right[j]] < nums[left[i]]:
                    idx[k] = right[j]; j += 1             # a smaller element from the right half
                else:
                    counts[left[i]] += j                  # j right-half elements were smaller and to its right
                    idx[k] = left[i]; i += 1
                k += 1
            while j < len(right):
                idx[k] = right[j]; j += 1; k += 1
        width *= 2
    return counts

def count_brute(nums):
    return [sum(nums[j] < nums[i] for j in range(i + 1, len(nums))) for i in range(len(nums))]

rnd = random.Random(10)
for _ in range(3000):
    nums = [rnd.randint(-5, 5) for _ in range(rnd.randint(0, 30))]
    assert count_smaller(nums) == count_brute(nums), nums
nums = [rnd.randint(0, 10**6) for _ in range(5000)]
t0 = time.perf_counter(); a = count_brute(nums); tb = time.perf_counter() - t0
t0 = time.perf_counter(); b = count_smaller(nums); tf = time.perf_counter() - t0
assert a == b
print(f"Q10 count smaller after self: 3,000 random lists agree; n = 5,000: double loop {tb * 1000:.0f} ms, merge sort {tf * 1000:.1f} ms ({tb / tf:,.0f}x)")
''', [P("This extends Lesson 2.10's inversion count from a total to a per-element tally. In each merge, every element of the right half started to the right of every element of the left half. When a left element is placed, the j right elements already placed are exactly the right-half elements smaller than it, so it gains j. Taking the left element on ties (`<`, not `<=`, for the right one) is what keeps equal values from being counted."),
               P("Sorting indices rather than values keeps track of whose count to update. A Fenwick tree over value ranks (Lesson 4.1), scanning from the right, is the other standard O(n log n) answer, and is easier to adapt to \"count in a value range\".")])))

Q.append(("11. Generate balanced parentheses", "core", 15,
          "Return every string of n pairs of parentheses that is balanced. Pattern: lesson 3.8.",
          ["Never build an invalid prefix", "Output-sensitive: time proportional to the answer's size"],
          "At each position you may add \"(\" if fewer than n have been used, and \")\" if fewer closers than openers have been used.",
          solution("q11.py", '''
import itertools, random, time

def generate(n):
    out, path = [], []
    def go(opened, closed):
        if closed == n:
            out.append("".join(path)); return
        if opened < n:
            path.append("("); go(opened + 1, closed); path.pop()
        if closed < opened:                               # pruning: a ")" must have an unmatched "(" before it
            path.append(")"); go(opened, closed + 1); path.pop()
    go(0, 0)
    return out

def balanced(s):
    depth = 0
    for c in s:
        depth += 1 if c == "(" else -1
        if depth < 0: return False
    return depth == 0

def generate_brute(n):
    return [s for s in ("".join(p) for p in itertools.product("()", repeat=2 * n)) if balanced(s)]

for n in range(0, 9):
    a, b = generate(n), generate_brute(n)
    assert a == b and len(set(a)) == len(a)               # same strings, same (lexicographic) order, no repeats
t0 = time.perf_counter(); a = generate_brute(10); tb = time.perf_counter() - t0
t0 = time.perf_counter(); b = generate(10); tf = time.perf_counter() - t0
assert a == b
print(f"Q11 parentheses: n = 0..8 agree; n = 10 ({len(b):,} strings): all 2^20 strings {tb * 1000:.0f} ms, backtracking {tf * 1000:.0f} ms ({tb / tf:,.0f}x)")
''', [P("The two conditions describe exactly the prefixes of balanced strings, so every branch the search explores leads to at least one answer: no work is wasted on dead ends, and the cost is proportional to the output, the Catalan number Cₙ strings of length 2n. The brute force generates all 2²ⁿ strings and filters, which at n = 10 is about a million strings for 16,796 answers."),
               P("Recursion depth is 2n, so the recursive form is safe here. `path` is a single list mutated and restored, with `\"\".join(path)` copying on output: the alias trap from Lesson 3.8 applies if you append `path` itself.")])))

Q.append(("12. Find all dictionary words in a letter grid", "advanced", 35,
          "Given a grid of letters and a list of words, return every word that can be traced by moving between horizontally or vertically adjacent cells, using each cell at most once per word. Pattern: lessons 3.8 and 2.6.",
          ["Search the grid once for all words, not once per word", "Prune as soon as the current path is not a prefix of any remaining word", "Checked against one search per word"],
          "Put the words in a trie. Run one backtracking search from each cell, walking the trie alongside the grid, and stop when the trie has no child for the next letter.",
          solution("q12.py", '''
import random, time

def find_words(board, words):
    trie = {}
    for w in words:
        node = trie
        for ch in w:
            node = node.setdefault(ch, {})
        node["$"] = w                                     # the end of a word stores the word
    R, C = len(board), len(board[0]) if board else 0
    found = []

    def go(r, c, parent):
        ch = board[r][c]
        node = parent[ch]
        if "$" in node:
            found.append(node.pop("$"))                   # report once, then forget it
        board[r][c] = "#"                                 # mark the cell used on this path
        for nr, nc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if 0 <= nr < R and 0 <= nc < C and board[nr][nc] in node:
                go(nr, nc, node)
        board[r][c] = ch                                  # undo
        if not node:
            parent.pop(ch)                                # prune a branch with no words left

    for r in range(R):
        for c in range(C):
            if board[r][c] in trie:
                go(r, c, trie)
    return sorted(found)

def exists(board, word):
    """Lesson 3.8's single-word search."""
    R, C = len(board), len(board[0])
    def go(r, c, i):
        if board[r][c] != word[i]: return False
        if i == len(word) - 1: return True
        ch, board[r][c] = board[r][c], "#"
        ok = any(0 <= nr < R and 0 <= nc < C and go(nr, nc, i + 1)
                 for nr, nc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)))
        board[r][c] = ch
        return ok
    return any(go(r, c, 0) for r in range(R) for c in range(C))

def find_brute(board, words):
    return sorted({w for w in words if w and exists(board, w)})

rnd = random.Random(12)
for _ in range(600):
    R, C = rnd.randint(1, 4), rnd.randint(1, 4)
    board = [[rnd.choice("abc") for _ in range(C)] for _ in range(R)]
    words = list({"".join(rnd.choice("abc") for _ in range(rnd.randint(1, 5))) for _ in range(rnd.randint(0, 12))})
    assert find_words([row[:] for row in board], words) == find_brute([row[:] for row in board], words)
board = [[rnd.choice("abcde") for _ in range(10)] for _ in range(10)]
words = list({"".join(rnd.choice("abcde") for _ in range(rnd.randint(3, 8))) for _ in range(3000)})
t0 = time.perf_counter(); a = find_brute([row[:] for row in board], words); tb = time.perf_counter() - t0
t0 = time.perf_counter(); b = find_words([row[:] for row in board], words); tf = time.perf_counter() - t0
assert a == b
print(f"Q12 word search II: 600 random boards agree; 10x10 board, {len(words):,} words ({len(b):,} found): one search per word {tb * 1000:.0f} ms, trie {tf * 1000:.0f} ms ({tb / tf:,.0f}x)")
''', [P("Searching once per word repeats the same exploration for every word that shares a prefix. With a trie, one walk from each cell follows all words at once, and the search stops the moment the path spells something that no remaining word starts with. Two refinements make it fast in practice: a found word is removed from the trie so it is reported once and not searched for again, and a trie branch that has become empty is deleted, so later searches stop earlier."),
               P("The board is mutated during the search (\"#\" marks a used cell) and restored on the way out, which is the backtracking pattern of Lesson 3.8. The test passes copies of the board because the function deletes from its own trie, and it compares sorted lists because the order of discovery differs between the methods.")])))


def speedups():
    out = []
    for title, *_, sol in Q:
        m = re.search(r"\(([\d,\.]+)x\)", sol["out"])
        assert m, sol["out"]
        out.append((title.split(". ", 1)[1], float(m.group(1).replace(",", ""))))
    return out


def chart_svg(rows):
    top = max(math.log10(v) for _, v in rows)
    W, x0, bar_w = 760, 250, 420
    s = [f'<svg viewBox="0 0 {W} {28 * len(rows) + 40}" width="100%" role="img" aria-label="Measured speedup over the brute force for each problem, logarithmic scale">']
    for i, (name, v) in enumerate(rows):
        y = 14 + i * 28
        short = name if len(name) <= 34 else name[:33] + "…"
        tone = "--crit" if v >= 1000 else "--warn" if v >= 100 else "--accent"
        w = max(4, bar_w * math.log10(max(v, 1.01)) / top)
        s.append(f'<text x="{x0 - 10}" y="{y + 14}" text-anchor="end" class="s-label">Q{i + 1:02d} {short}</text>')
        s.append(f'<rect x="{x0}" y="{y}" width="{w:.1f}" height="20" rx="4" class="s-fill" style="stroke:var({tone});stroke-width:1.8"/>')
        s.append(f'<text x="{x0 + w + 8:.1f}" y="{y + 14}" class="s-sub">{v:,.0f}×</text>')
    y = 14 + len(rows) * 28 + 14
    s.append(f'<text x="{x0}" y="{y}" class="s-sub">bar length: log₁₀ of the speedup, measured at each problem\'s own input size</text>')
    s.append("</svg>")
    return "\n".join(s)


rows = speedups()
lo, hi = min(v for _, v in rows), max(v for _, v in rows)

exercises = [{"t": "exercise", "kind": "Problem", "title": t, "difficulty": d, "minutes": m, "body": [P(body)],
              "requirements": req, "hint": hint, "solution": sol} for t, d, m, body, req, hint, sol in Q]

lesson = {
    "id": "5.3",
    "lede": "Twelve graded problems on trees, heaps, sorting and backtracking, the structures of Lessons 1.9, 2.8 to 2.10 and 3.8. **Each has a statement, the pattern and lesson it uses, a hint, and a solution that was run: checked against a brute force on hundreds or thousands of random cases and timed against it.** Try each one before opening the hint, and open the hint before the solution. The brute forces are the answers you would write first; the gap between them and the solutions is the point of each problem.",
    "objectives": [
        "Choose between recursive and iterative tree traversals, and carry state such as bounds or prefix sums down a tree",
        "Use a heap for top-k, k-way merging and greedy scheduling, with ties that never compare payloads",
        "Design a custom sort order and argue that it is consistent",
        "Prune a backtracking search so that every explored branch can still succeed",
        "Test each solution against a brute force on random inputs before trusting it",
    ],
    "prerequisites": ["1.9", "2.8", "2.9", "2.10", "3.8"],
    "blocks": [
        H2("01", "how", "How to use the ladder", "Trees, heaps, sorting, then search"),
        P("Twelve problems in four groups: trees (Q01 to Q05), heaps (Q06 to Q08), sorting (Q09, Q10) and backtracking (Q11, Q12). Difficulty rises within each group, and each problem names the lesson whose pattern solves it. Set a timer for the minutes shown. If you finish, compare your solution's tests with the ones given: most bugs in these problems hide in the cases a hand-picked example skips, such as empty trees, duplicate values and deep, path-shaped trees."),
        VIZ("Speedup over the brute force, per problem",
            f"Each bar is the measured ratio between the brute force and the solution, on a logarithmic scale, at the input size given in that problem's output line. They range from about {lo:,.0f}× to {hi:,.0f}×. The largest gaps come where the brute force tries every arrangement (Q08, Q09) or scans the whole tree for an answer the ordering could find directly (Q03, Q04). The smallest factors, for Q07, Q11 and Q12, are not cheap problems: their gaps grow with the input, with k for Q07, as 4ⁿ against the Catalan numbers for Q11, and with the number of words for Q12.",
            chart_svg(rows)),
        CALLOUT("trap", "Recursion depth is the bug these problems hide",
                "Every tree problem here has a short recursive solution, and every one of them fails on a path-shaped tree of a few thousand nodes with `RecursionError`, because Python's default limit is 1,000 frames. Interviewers usually accept recursion if you say this out loud; production code over user-supplied trees should be iterative. The solutions below are iterative wherever depth depends on the input, and recursive only where it is bounded, such as 2n in Q11 and the word length in Q12."),
        CALLOUT("insight", "Recognise the shape before the structure",
                "\"The kth something\" or \"the top k\" suggests a heap of size k or a selection algorithm; \"valid for every node in a subtree\" suggests passing bounds down; \"count paths with a sum\" suggests prefix sums; \"all arrangements\" or \"all combinations\" with a validity rule suggests backtracking with pruning; and \"the best order\" suggests a custom sort with an exchange argument."),
        H2("02", "problems", "Twelve problems", "Foundation to advanced"),
        *exercises,
        H2("03", "after", "After the ladder", "Where to go next"),
        TABLE(["If you struggled with", "Revisit", "Then try"], [
            ["Q01, Q05", "2.8 Binary trees", "Binary tree maximum path sum; sum root to leaf numbers"],
            ["Q02, Q03, Q04", "2.9 Binary search trees", "Delete a node in a BST; convert a sorted list to a BST"],
            ["Q06, Q07, Q08", "1.9 Heaps", "Task scheduler; find median from a data stream; IPO"],
            ["Q09, Q10", "2.10 Sorting", "Reverse pairs; sort a linked list in O(n log n)"],
            ["Q11, Q12", "3.8 Backtracking", "Palindrome partitioning; N-Queens II; Sudoku solver"],
        ]),
        CALLOUT("scenario", "Interview: the path sum that counted too much",
                "**Situation.** A candidate solved Q05 with prefix sums in a few minutes, and it passed the interviewer's example tree.",
                "**What happened.** The interviewer asked for a second test with two branches that had the same prefix sums. The count came out too high: the candidate added each node's prefix sum to the counter but never removed it on the way back up, so paths in the right subtree matched prefixes from the left one.",
                "**Takeaway.** Whenever state is shared across a recursive or stack-based traversal, write the undo step at the same time as the do step, and test a case where two branches interact. The random comparison with a brute force finds this in the first few trees."),
    ],
    "takeaways": [
        "Carry **state down the tree**: bounds for BST validation, prefix sums for path counts, depth for levels.",
        "Recursive tree code fails past **1,000 levels** in Python; use a stack or a level list when depth depends on the input.",
        "A BST's ordering turns O(n) searches into **O(h)** walks: LCA, kth smallest with early stopping.",
        "A **size-k heap** gives top-k in O(n log k); put an index in the tuple so ties never compare payloads.",
        "Greedy with a heap is often optimal when a **counting bound** decides feasibility, as in Q08.",
        "A custom order needs an **exchange argument** and transitivity; `cmp_to_key` applies it.",
        "**Merge sort** counts relationships between halves for free: inversions, smaller elements to the right.",
        "Prune backtracking so **every branch can still succeed**; then the cost is proportional to the output.",
        "A **trie** lets one search serve many words at once.",
        f"Measured speedups over the brute forces ranged from about **{lo:,.0f}×** to over **{hi:,.0f}×**.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "Why does validating a BST by comparing each node only with its two children fail?",
         "options": ["The BST rule applies to whole subtrees, so a grandchild can break it",
                     "Comparing with the children is O(n²), which is too slow for large trees",
                     "It rejects valid trees that contain negative keys anywhere in them",
                     "It cannot handle a tree whose root has no children"], "answer": 0,
         "why": "A key deep in the left subtree can be larger than the root while every parent-child pair is in order, so the check must carry bounds from all ancestors. The child-only check is O(n), not O(n²); negative keys and single nodes are handled correctly by it."},
        {"stem": "In the path-sum problem, what goes wrong if a node's prefix sum is never removed from the counter?",
         "options": ["Paths in one branch can match prefix sums from a different branch",
                     "The counter grows too large and the solution runs out of memory",
                     "Negative node values stop being counted at all by the method",
                     "Only the paths that begin at the root of the tree are counted, and all the others are missed"], "answer": 0,
         "why": "The counter must hold exactly the prefix sums on the current root path. Left over sums from a finished branch make paths in a sibling branch look like they start at a node that is not their ancestor, so the count is too high. Memory and negative values are not the issue."},
        {"stem": "For the largest-number problem, why not sort the numbers in descending numeric order?",
         "options": ["Because 3 must come before 30, although 30 is the larger number",
                     "Because Python's sort is not stable when it is given numbers in reverse",
                     "Because the numbers must be converted to strings before any sort",
                     "Descending order is correct; the comparator only makes it faster"], "answer": 0,
         "why": "Concatenation favours whichever order gives the larger string: 3 then 30 gives 330, and 30 then 3 gives 303. Only the rule a + b against b + a captures that. Stability is irrelevant, converting to strings alone does not fix the order, and descending numeric order is simply wrong."},
        {"stem": "Why is the backtracking for balanced parentheses proportional to the size of its output?",
         "options": ["Every prefix it builds can be completed to a balanced string",
                     "It generates every string of length 2n, but discards invalid ones very cheaply",
                     "It caches results for each prefix and reuses them",
                     "Python's recursion is fast enough to make it linear"], "answer": 0,
         "why": "The two conditions (openers below n, closers below openers) allow exactly the prefixes of balanced strings, so no branch is a dead end and the work is bounded by the output. The brute force is the one that generates every string; there is no cache, and recursion speed changes constants, not the bound."},
    ]},
    "interview": {"title": "In an interview", "sub": "State the brute force, then the structure that removes its waste.", "questions": [
        {"level": "core", "q": "How would you find the kth smallest element in a BST if it is modified often and queried often?",
         "strong": "A strong answer starts with in-order early stopping and moves to subtree sizes for repeated queries.",
         "answer": [P("For one query, an iterative in-order traversal that stops at the kth pop is O(h + k). For frequent queries and updates, I would augment each node with the size of its subtree. To find the kth smallest, compare k with the left subtree's size L: if k ≤ L go left; if k = L + 1 the current node is the answer; otherwise go right with k − L − 1. That is O(h) per query, and inserts and deletes update sizes along their path in O(h). With a balanced tree, h is O(log n). In Python I might instead use `sortedcontainers.SortedList`, which supports indexing in O(log n).")]},
        {"level": "core", "q": "Merge k sorted lists. What are the alternatives and their costs?",
         "strong": "A strong answer compares the heap, divide-and-conquer and naive approaches, with the tie-breaking detail.",
         "answer": [P("With N items in total: scanning all k heads at each step is O(N·k). A min-heap of the current heads gives O(N log k); I put (value, list index, position) in the heap so equal values never compare the list nodes. Merging lists in pairs, then pairs of results, is also O(N log k) and needs no heap. Concatenating and sorting is O(N log N), which in Python may still be fastest for moderate N because the sort runs in C, but it needs everything in memory, while the heap version streams, which is why external sorting uses it.")]},
        {"level": "advanced", "q": "You wrote a recursive DFS for a tree problem. The interviewer says the tree can have a million nodes in a line. What do you change?",
         "strong": "A strong answer explains the recursion limit, converts to an explicit stack, and handles post-order work.",
         "answer": [P("Python's default recursion limit is 1,000, and raising it risks overflowing the C stack, so I convert to an explicit stack. Pre-order work is simple: pop a node, process it, push its children. If the node needs its children's results first, such as height or diameter, I push (node, visited flag): the first pop pushes the node back marked, then its children; the second pop combines the children's stored results. Alternatively, record a pre-order list and process it in reverse, which visits children before parents. Either way, memory is O(h) for the stack plus whatever per-node results I keep.")]},
    ]},
}

emit(lesson, "courses/dsa/lessons/06_ladder/5.3.js", "The Ladder: Trees, Heaps, Sorting and Backtracking", drills=True)
