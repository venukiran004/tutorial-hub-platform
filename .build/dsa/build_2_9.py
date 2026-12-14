"""Lesson 2.9 — Binary Search Trees and Balance."""
import copy
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lessonkit import (CALLOUT, H2, H3, P, TABLE, TRACE, UL, VIZ, code, emit, solution)

W = 520


# ---------------------------------------------- slot layout: heap positions
def slots(depth=4):
    nodes, edges = [], []
    for i in range(2 ** depth - 1):
        d = (i + 1).bit_length() - 1
        p = i - (2 ** d - 1)
        nodes.append({"id": str(i), "x": round((p + 0.5) * (W - 40) / 2 ** d + 20, 1), "y": 28 + d * 54})
        if i:
            edges.append([str((i - 1) // 2), str(i)])
    return nodes, edges


class N:
    def __init__(self, k):
        self.k, self.l, self.r, self.h = k, None, None, 1


def place(root):
    """Map a tree onto heap slots: root 0, left 2i+1, right 2i+2."""
    at = {}

    def go(n, i):
        if n:
            at[i] = n
            go(n.l, 2 * i + 1)
            go(n.r, 2 * i + 2)
    go(root, 0)
    return at


def bst_frame(root, cap, note, tone=None, edges=None, labels=None):
    at = place(root)
    tone = tone or {}
    nodes = {str(i): "hide" for i in range(cap) if i not in at}
    for i, n in at.items():
        if n.k in tone:
            nodes[str(i)] = tone[n.k]
    f = {"text": {str(i): (at[i].k if i in at else "") for i in range(cap)}, "nodes": nodes, "note": note}
    hid = {f"{(i - 1) // 2}-{i}": "hide" for i in range(1, cap) if i not in at}
    f["edges"] = {**hid, **(edges or {})}
    if labels:
        f["labels"] = {str(i): labels[n.k] for i, n in at.items() if n.k in labels}
    return f


def plain_insert(root, k):
    if root is None:
        return N(k)
    n = root
    while True:
        if k < n.k:
            if n.l is None:
                n.l = N(k); break
            n = n.l
        else:
            if n.r is None:
                n.r = N(k); break
            n = n.r
    return root


def search_delete_frames():
    keys = [50, 30, 70, 20, 40, 60, 80, 35, 45]
    root = None
    for k in keys:
        root = plain_insert(root, k)
    fr = [bst_frame(root, 15, f"A BST built by inserting {keys}. Every key in a left subtree is smaller than the node, every key in a right subtree larger, at every node, not only between parent and child.")]
    target, n, path = 45, root, []
    while n:
        path.append(n.k)
        tone = {k: "accent" for k in path}
        tone[n.k] = "crit" if n.k != target else "good"
        msg = (f"search(45): 45 = {n.k}, found after {len(path)} comparisons." if n.k == target else
               f"search(45): 45 {'<' if target < n.k else '>'} {n.k}, so go {'left' if target < n.k else 'right'}. The whole {'right' if target < n.k else 'left'} subtree is never looked at.")
        fr.append(bst_frame(root, 15, msg, tone))
        if n.k == target:
            break
        n = n.l if target < n.k else n.r
    # delete 30: two children -> successor 35 (leftmost of right subtree)
    fr.append(bst_frame(root, 15, "delete(30): it has two children, so it cannot simply be unlinked. Replace its key with its inorder successor, the smallest key in its right subtree: go right once, then left as far as possible.", {30: "crit", 40: "accent", 35: "good"}))
    node30 = root.l
    node30.k = 35
    node30.r.l = None
    fr.append(bst_frame(root, 15, "Copy 35 into the node that held 30, then delete the old 35. A successor never has a left child, so removing it is the easy case: unlink it, or splice its right child into its place. Order is preserved: 35 is larger than everything left of it and smaller than everything right.", {35: "good"}))
    return fr


def avl_insert(n, k, log):
    if n is None:
        return N(k)
    if k < n.k:
        n.l = avl_insert(n.l, k, log)
    else:
        n.r = avl_insert(n.r, k, log)
    hh = lambda x: x.h if x else 0
    n.h = 1 + max(hh(n.l), hh(n.r))
    bal = hh(n.l) - hh(n.r)

    def rr(y):
        x = y.l; y.l = x.r; x.r = y
        y.h = 1 + max(hh(y.l), hh(y.r)); x.h = 1 + max(hh(x.l), hh(x.r)); return x

    def rl(x):
        y = x.r; x.r = y.l; y.l = x
        x.h = 1 + max(hh(x.l), hh(x.r)); y.h = 1 + max(hh(y.l), hh(y.r)); return y
    if bal > 1:
        if k > n.l.k:
            log.append(("left-right", n.k, n.l.k)); n.l = rl(n.l)
        else:
            log.append(("left-left", n.k, n.l.k))
        return rr(n)
    if bal < -1:
        if k < n.r.k:
            log.append(("right-left", n.k, n.r.k)); n.r = rr(n.r)
        else:
            log.append(("right-right", n.k, n.r.k))
        return rl(n)
    return n


def heights(root):
    out = {}

    def go(n):
        if not n:
            return 0
        h = 1 + max(go(n.l), go(n.r))
        out[n.k] = go(n.l) - go(n.r)
        return h
    go(root)
    return out


def avl_frames(keys):
    fr, root = [], None
    fr.append({"text": {str(i): "" for i in range(15)}, "nodes": {str(i): "hide" for i in range(15)},
               "edges": {f"{(i - 1) // 2}-{i}": "hide" for i in range(1, 15)},
               "note": f"Insert {keys} into an AVL tree. After each insert, every node's balance factor (left height − right height) must be −1, 0 or +1; the labels show them."})
    for k in keys:
        plain = plain_insert(copy.deepcopy(root), k)
        bal = heights(plain)
        bad = [x for x, b in bal.items() if abs(b) > 1]
        log = []
        root = avl_insert(root, k, log)
        if bad:
            also = f" ({', '.join(str(x) for x in bad[1:])} above it is out of balance too, and is fixed by the same repair)" if len(bad) > 1 else ""
            fr.append(bst_frame(plain, 15, f"insert({k}) as in a plain BST. Node {bad[0]}, the lowest unbalanced node, now has balance {bal[bad[0]]:+d}: one side is two levels taller than the other{also}.",
                                {k: "accent", **{x: "crit" for x in bad}}, labels={x: f"{b:+d}" for x, b in bal.items()}))
            case, top, child = log[0]
            how = {"right-right": f"single left rotation at {top}: {child} moves up, {top} becomes its left child",
                   "left-left": f"single right rotation at {top}: {child} moves up, {top} becomes its right child",
                   "right-left": f"double rotation: right at {child}, then left at {top}; the middle key rises to the top",
                   "left-right": f"double rotation: left at {child}, then right at {top}; the middle key rises to the top"}[case]
            fr.append(bst_frame(root, 15, f"{case.capitalize()} case, fixed by a {how}. Inorder order is unchanged; the height is back within one.",
                                {k: "accent"}, labels={x: f"{b:+d}" for x, b in heights(root).items()}))
        else:
            fr.append(bst_frame(root, 15, f"insert({k}): every balance factor is still within −1..+1, so no rotation is needed.",
                                {k: "accent"}, labels={x: f"{b:+d}" for x, b in heights(root).items()}))
    return fr


S_NODES, S_EDGES = slots(4)

BST = '''
from __future__ import annotations
import bisect, random

class Node:
    __slots__ = ("key", "left", "right")
    def __init__(self, key):
        self.key, self.left, self.right = key, None, None

class BST:
    """Unbalanced binary search tree with unique keys. Every operation is O(h)."""
    def __init__(self):
        self.root = None

    def search(self, key) -> bool:
        n = self.root
        while n:
            if key == n.key:
                return True
            n = n.left if key < n.key else n.right
        return False

    def insert(self, key) -> None:
        if self.root is None:
            self.root = Node(key); return
        n = self.root
        while True:
            if key == n.key:
                return                                    # already present
            side = "left" if key < n.key else "right"
            nxt = getattr(n, side)
            if nxt is None:
                setattr(n, side, Node(key)); return
            n = nxt

    def delete(self, key) -> None:
        self.root = self._delete(self.root, key)

    def _delete(self, n, key):
        if n is None:
            return None
        if key < n.key:
            n.left = self._delete(n.left, key)
        elif key > n.key:
            n.right = self._delete(n.right, key)
        else:
            if n.left is None:  return n.right            # zero or one child: splice it out
            if n.right is None: return n.left
            s = n.right                                   # two children: copy in the successor
            while s.left:
                s = s.left
            n.key = s.key
            n.right = self._delete(n.right, s.key)        # then delete the successor (0 or 1 child)
        return n

    def inorder(self):
        out, stack, n = [], [], self.root
        while stack or n:
            while n:
                stack.append(n); n = n.left
            n = stack.pop(); out.append(n.key); n = n.right
        return out

    def height(self):
        best, stack = 0, [(self.root, 1)] if self.root else []
        while stack:
            n, d = stack.pop()
            best = max(best, d)
            stack += [(c, d + 1) for c in (n.left, n.right) if c]
        return best
'''

BST_BLOCK = code("bst.py — search, insert and delete, checked against a sorted list", BST + '''
rng = random.Random(1)
for _ in range(200):
    t, ref = BST(), []
    for _ in range(300):
        k = rng.randint(0, 60)
        if rng.random() < 0.35:
            t.delete(k)
            i = bisect.bisect_left(ref, k)
            if i < len(ref) and ref[i] == k: ref.pop(i)
        else:
            t.insert(k)
            i = bisect.bisect_left(ref, k)
            if i == len(ref) or ref[i] != k: ref.insert(i, k)
        assert t.inorder() == ref
    assert all(t.search(k) == (k in ref) for k in range(-1, 62))
print("200 random runs of 300 inserts and deletes: inorder always equals the sorted reference")
''')

VALIDATE = code("validate.py — the local check that passes a broken tree (uses bst.py)", '''
def valid_local(n):                                       # WRONG: only compares parent with child
    if n is None:
        return True
    if n.left and n.left.key >= n.key: return False
    if n.right and n.right.key <= n.key: return False
    return valid_local(n.left) and valid_local(n.right)

def valid(n, lo=float("-inf"), hi=float("inf")):          # every key must lie inside its allowed range
    if n is None:
        return True
    if not lo < n.key < hi:
        return False
    return valid(n.left, lo, n.key) and valid(n.right, n.key, hi)

# 10 -> left 5 -> right 15: each edge looks right, but 15 sits in 10's LEFT subtree
bad = Node(10); bad.left = Node(5); bad.left.right = Node(15)
print("local check:", valid_local(bad), "   range check:", valid(bad))

rng = random.Random(2)
for _ in range(300):
    t = BST()
    for k in rng.sample(range(100), rng.randint(0, 30)):
        t.insert(k)
    assert valid(t.root)
print("300 random BSTs pass the range check")
''', setup=BST)

ORDER = code("order.py — min, successor, k-th smallest, range count and BST LCA (uses bst.py)", '''
def successor(root, key):
    """Smallest key > key. Walk down; remember the last node where you turned left."""
    best, n = None, root
    while n:
        if n.key > key:
            best, n = n.key, n.left                       # a candidate; maybe something smaller is left
        else:
            n = n.right
    return best

def kth_smallest(root, k):                                # 1-based; stops after k nodes: O(h + k)
    stack, n = [], root
    while stack or n:
        while n:
            stack.append(n); n = n.left
        n = stack.pop()
        k -= 1
        if k == 0:
            return n.key
        n = n.right

def count_range(n, lo, hi):                               # keys in [lo, hi]; prunes whole subtrees
    if n is None:
        return 0
    if n.key < lo: return count_range(n.right, lo, hi)
    if n.key > hi: return count_range(n.left, lo, hi)
    return 1 + count_range(n.left, lo, hi) + count_range(n.right, lo, hi)

def bst_lca(root, a, b):                                  # both keys present: walk to the split point
    n = root
    while n:
        if a < n.key and b < n.key: n = n.left
        elif a > n.key and b > n.key: n = n.right
        else: return n.key

t = BST()
for k in [50, 30, 70, 20, 40, 60, 80, 35, 45]:
    t.insert(k)
print("successor(40) =", successor(t.root, 40), " successor(45) =", successor(t.root, 45), " successor(80) =", successor(t.root, 80))
print("3rd smallest =", kth_smallest(t.root, 3), " keys in [33, 62] =", count_range(t.root, 33, 62), " lca(35, 45) =", bst_lca(t.root, 35, 45))

rng = random.Random(3)
for _ in range(500):
    t, keys = BST(), rng.sample(range(200), rng.randint(1, 40))
    for k in keys: t.insert(k)
    s, q = sorted(keys), rng.randint(-5, 205)
    assert successor(t.root, q) == next((x for x in s if x > q), None)
    j = rng.randint(1, len(s)); assert kth_smallest(t.root, j) == s[j - 1]
    lo, hi = sorted(rng.sample(range(-5, 205), 2)); assert count_range(t.root, lo, hi) == sum(lo <= x <= hi for x in s)
print("500 random trees: successor, k-th smallest and range count match the sorted list")
''', setup=BST)

DEGEN = code("degenerate.py — the same keys, two insertion orders (uses bst.py)", '''
import math, time

def search_cost(t, keys):
    steps = 0
    for key in keys:
        n = t.root
        while n:
            steps += 1
            if key == n.key: break
            n = n.left if key < n.key else n.right
    return steps / len(keys)

rng = random.Random(4)
print(f"{'n':>7}{'order':>9}{'height':>8}{'avg comparisons':>17}{'build ms':>10}   2·ln n ≈ {''}")
for n in (1_000, 2_000, 4_000):
    for label, keys in [("random", rng.sample(range(n), n)), ("sorted", list(range(n)))]:
        t = BST()
        t0 = time.perf_counter()
        for k in keys: t.insert(k)
        ms = (time.perf_counter() - t0) * 1000
        print(f"{n:>7,}{label:>9}{t.height():>8}{search_cost(t, keys):>17.1f}{ms:>10.0f}   {2 * math.log(n):.1f}")
''', setup=BST)

AVL_CODE = code("avl.py — an AVL tree, verified, then raced against a sorted list with bisect", '''
import bisect, math, random, time

class AVLNode:
    __slots__ = ("key", "left", "right", "h")
    def __init__(self, key):
        self.key, self.left, self.right, self.h = key, None, None, 1

def h(n): return n.h if n else 0
def fix(n): n.h = 1 + max(h(n.left), h(n.right))

def rotate_right(y):
    x = y.left
    y.left, x.right = x.right, y                          # x's right subtree moves under y
    fix(y); fix(x)
    return x

def rotate_left(x):
    y = x.right
    x.right, y.left = y.left, x
    fix(x); fix(y)
    return y

def insert(n, key):
    if n is None:
        return AVLNode(key)
    if key < n.key:   n.left = insert(n.left, key)
    elif key > n.key: n.right = insert(n.right, key)
    else:             return n
    fix(n)
    balance = h(n.left) - h(n.right)
    if balance > 1:                                       # left side too tall
        if key > n.left.key:
            n.left = rotate_left(n.left)                  # left-right: straighten first
        return rotate_right(n)
    if balance < -1:                                      # right side too tall
        if key < n.right.key:
            n.right = rotate_right(n.right)               # right-left
        return rotate_left(n)
    return n

def check(n):                                             # returns (height, sorted keys); asserts AVL rules
    if n is None: return 0, []
    lh, lk = check(n.left); rh, rk = check(n.right)
    assert abs(lh - rh) <= 1 and n.h == 1 + max(lh, rh)
    assert (not lk or lk[-1] < n.key) and (not rk or rk[0] > n.key)
    return 1 + max(lh, rh), lk + [n.key] + rk

rng = random.Random(5)
for _ in range(300):
    root, keys = None, [rng.randint(0, 500) for _ in range(rng.randint(0, 120))]
    for k in keys: root = insert(root, k)
    assert check(root)[1] == sorted(set(keys))
print("300 random AVL trees: balanced, heights correct, inorder sorted")

for n in (1_000, 100_000):
    root = None
    for k in range(n): root = insert(root, k)             # sorted input: the plain BST's worst case
    print(f"{n:>7,} sorted inserts: AVL height {root.h}  (log2 n = {math.log2(n):.1f}, bound 1.44·log2 n = {1.44 * math.log2(n):.1f})")

for n in (50_000, 100_000, 200_000):
    keys = [rng.random() for _ in range(n)]
    t0 = time.perf_counter(); root = None
    for k in keys: root = insert(root, k)
    ta = time.perf_counter() - t0
    t0 = time.perf_counter(); s = []
    for k in keys: bisect.insort(s, k)
    tb = time.perf_counter() - t0
    print(f"{n:>7,} random inserts: AVL in Python {ta * 1000:5.0f} ms   list + bisect.insort {tb * 1000:5.0f} ms")
''')

RECOVER_SOL = solution("recover.py", BST + '''
def recover(root):
    """Two keys of a BST were swapped. Swap them back. O(n) time, O(h) space."""
    first = second = prev = None
    stack, n = [], root
    while stack or n:                                     # inorder walk, watching for drops
        while n:
            stack.append(n); n = n.left
        n = stack.pop()
        if prev and prev.key > n.key:                     # a drop: inorder should only rise
            if first is None:
                first = prev                              # the first drop's larger key is misplaced
            second = n                                    # the last drop's smaller key is misplaced
        prev, n = n, n.right
    first.key, second.key = second.key, first.key

def nodes(root):
    out, stack = [], [root]
    while stack:
        n = stack.pop()
        if n: out.append(n); stack += [n.left, n.right]
    return out

def shape(n):
    return None if n is None else (n.key, shape(n.left), shape(n.right))

rng = random.Random(6)
adjacent = 0
for _ in range(2_000):
    t = BST()
    for k in rng.sample(range(100), rng.randint(2, 30)):
        t.insert(k)
    before = shape(t.root)
    a, b = rng.sample(nodes(t.root), 2)
    s = sorted(n.key for n in nodes(t.root))
    adjacent += abs(s.index(a.key) - s.index(b.key)) == 1
    a.key, b.key = b.key, a.key
    recover(t.root)
    assert shape(t.root) == before
print(f"2,000 random swaps recovered exactly ({adjacent} of them swapped neighbouring keys, the one-drop case)")
''', [
    P("Inorder of a valid BST is strictly increasing. Swapping two keys creates either **two drops** in that sequence (the keys were far apart: in 1 2 **6** 4 5 **3** 7, the drops are 6→4 and 5→3) or **one drop** (they were neighbours in sorted order: 1 2 **4 3** 5). In both cases the misplaced keys are the larger side of the first drop and the smaller side of the last drop, which is why the code sets `first` once and overwrites `second` every time."),
    P("The fix swaps keys, not nodes, so the shape is untouched and the test can compare the whole structure with the original. Space is O(h) for the stack; Morris traversal, which temporarily threads right pointers back to ancestors, brings it to O(1), at the price of code most interviewers accept as a follow-up rather than a requirement."),
    P("The random test swaps any two nodes, so it covers both cases: the run reports how many of the 2,000 swaps were the one-drop case. Testing only far-apart swaps is the classic way to ship the bug where `second` is set only on the second drop."),
])

lesson = {
    "id": "2.9",
    "lede": "A binary search tree keeps one rule at every node: **everything in the left subtree is smaller, everything in the right subtree is larger.** That rule makes an inorder walk sorted and lets search, insert, delete, successor and range queries each follow a single path, so they cost O(h), the height. The catch is that h depends on insertion order: random keys give a little over 2 log₂ n in this lesson's runs, sorted keys give n. This lesson builds the tree, validates it correctly, answers the order queries interviewers ask, measures the degenerate case, and then steps through the rotations an AVL tree uses to keep h = O(log n), before showing what Python offers instead.",
    "objectives": [
        "Implement search, insert and delete, including deleting a node with two children",
        "Validate a BST with ranges passed down, and explain why checking parent against child is wrong",
        "Answer successor, k-th smallest, range count and LCA queries in O(h)",
        "Explain how insertion order decides the height, and measure it",
        "Restore balance with AVL rotations, and choose between AVL, red-black and Python alternatives",
    ],
    "prerequisites": ["2.8", "2.2"],
    "blocks": [
        H2("01", "property", "The ordering rule, and one path per operation", "Search, insert and delete each walk from the root"),
        P("At each node, compare the key you want with the node's key: equal means found, smaller means the key can only be in the left subtree, larger means only the right. Each comparison discards a whole subtree, so search visits one node per level. Insert is a failed search that attaches a new leaf where the search fell off the tree. Delete is the one with cases."),
        TRACE("graph", "Searching for 45, then deleting 30",
              "Blue marks the path walked, red the node being compared. Deleting a node with two children copies in its inorder successor, the leftmost node of its right subtree, and deletes that node instead, which is always the easy case. Positions are fixed slots, so you can see which key moves where.",
              search_delete_frames(), nodes=S_NODES, edges=S_EDGES, width=W, height=200),
        TABLE(["Deleting a node with", "Do this", "Why order survives"], [
            ["No children", "Unlink it from its parent", "Nothing else moves"],
            ["One child", "Replace it with its child", "The child's subtree was already on the correct side of the parent"],
            ["Two children", "Copy in the inorder successor (or predecessor), then delete that node", "The successor is the next key up, so it fits between the left and right subtrees; it has no left child, so its own deletion is one of the easy cases"],
        ]),
        BST_BLOCK,

        H2("02", "validate", "Validating a BST", "The rule is about whole subtrees, not edges"),
        P("Checking that each left child is smaller and each right child is larger is not enough. A key deep in the left subtree must also be smaller than every ancestor where the path turned left. Pass the allowed range down instead: the root may be anything, a left child must be below its parent's key, and a right child above it, with each range inherited and narrowed on the way down. An inorder walk that checks each key is greater than the previous one works too."),
        VALIDATE,
        CALLOUT("trap", "Every edge looks right and the tree is still wrong",
                "In the tree 10 → left 5 → right 15, each parent-child pair is correctly ordered, so the local check says valid. But 15 sits in 10's left subtree, so a search for 15 goes right at 10 and never finds it. This is the most common wrong answer to \"validate a BST\". Watch for duplicates too: decide whether equal keys go left, go right or are forbidden, and make the comparisons strict to match."),

        H2("03", "order", "Order queries", "What a BST answers that a hash map cannot"),
        P("Because the keys are ordered, a BST answers questions about neighbours and ranges by walking one path. The **successor** of x is the smallest key greater than x: walk down, and every time you go left, remember that node as the best candidate so far. **k-th smallest** is an inorder walk that stops after k nodes. A **range count** prunes every subtree that lies entirely outside the range. And in a BST, the **lowest common ancestor** of two keys is simply the first node at which they go to different sides (or one of them is the node)."),
        ORDER,
        CALLOUT("insight", "Augment the node to answer more in O(h)",
                "Storing the size of each subtree in its node turns k-th smallest and \"how many keys are below x\" (rank) into one O(h) walk, because at each node you know how many keys are to the left. Databases and order-statistic trees do exactly this. The cost is updating the sizes on every insert, delete and rotation."),

        H2("04", "degenerate", "When the tree is a list", "Insertion order decides the height"),
        P("Every operation is O(h), and nothing in the plain BST controls h. Inserting keys in random order gives a logarithmic height, about 4.31 ln n as n grows large and less at the sizes measured here, and an average search depth of about 2 ln n − 1.8. Inserting them in sorted order makes each new key the right child of the previous one: a linked list of height n, and every operation O(n)."),
        DEGEN,
        P("With random order, the height stays in the 20s and an average search costs 11 to 15 comparisons, just under 2 ln n, as the formula predicts. With sorted order, the height equals n, the average search walks halfway down the chain, and building the tree is quadratic: doubling n roughly quadruples the build time. Sorted and nearly sorted input is common in practice (timestamps, auto-increment ids), which is why production trees balance themselves."),

        H2("05", "balance", "Staying balanced: rotations", "AVL trees and red-black trees"),
        P("A **rotation** changes the shape of a subtree without changing its inorder sequence. A right rotation at y lifts y's left child x into y's place, makes y x's right child, and hands x's old right subtree to y as its new left subtree. All three moves keep every key on the correct side, so the tree stays a valid BST while one side gets shorter."),
        P("An **AVL tree** stores each node's height and, after every insert or delete, checks the **balance factor** (left height − right height) on the way back up. If it reaches ±2, one or two rotations fix it. That keeps the height below 1.44 log₂ n, so every operation is O(log n) whatever the insertion order."),
        TRACE("graph", "AVL insertion of 10, 20, 30, 40, 50, 25",
              "Labels are balance factors. Each insert first lands where a plain BST would put it; if some node reaches ±2 (red), rotations at the lowest such node restore balance. Five of the six keys arrive in sorted order, the plain BST's worst case: a plain BST of these keys is five levels deep, the AVL tree three.",
              avl_frames([10, 20, 30, 40, 50, 25]), nodes=S_NODES, edges=S_EDGES, width=W, height=200),
        TABLE(["Imbalance at node z", "Shape", "Fix"], [
            ["Left-left", "Too tall on the left, via the left child's left", "One right rotation at z"],
            ["Right-right", "Too tall on the right, via the right child's right", "One left rotation at z"],
            ["Left-right", "Too tall on the left, via the left child's right", "Left rotation at the child, then right rotation at z"],
            ["Right-left", "Too tall on the right, via the right child's left", "Right rotation at the child, then left rotation at z"],
        ]),
        AVL_CODE,
        P("On 100,000 sorted inserts, the AVL tree's height is 17, against a log₂ n of 16.6: the plain BST would have height 100,000. Against a sorted list with `bisect.insort` the picture depends on size. Insort is O(n) per insert, but moving the pointers is one `memmove` in C, while each AVL insert runs dozens of Python-level steps. At 50,000 items insort wins; by 100,000 the two are level, and at 200,000 the AVL tree is twice as fast, because insort's memmove grows with the list while the AVL path grows by one level per doubling."),
        H3("Red-black trees and the rest of the family"),
        P("A **red-black tree** colours each node red or black and enforces that the root is black, a red node has no red child, and every path from a node down to its empty leaves passes the same number of black nodes. Those rules keep the height at most 2 log₂(n + 1): looser than AVL, so lookups are slightly slower, but inserts and deletes need at most two or three rotations, so writes are cheaper. Java's TreeMap, C++'s std::map and the Linux scheduler use red-black trees."),
        TABLE(["Structure", "Height bound", "Strength", "Used in"], [
            ["AVL tree", "≈ 1.44 log₂ n", "Fastest lookups among balanced BSTs", "Read-heavy in-memory indexes"],
            ["Red-black tree", "≤ 2 log₂(n + 1)", "Cheaper rebalancing on writes", "Java TreeMap, C++ std::map, Linux CFS"],
            ["B-tree / B+ tree", "log_B n, B in the hundreds", "Few disk reads: one node is one page", "Databases and file systems"],
            ["Skip list", "O(log n) expected", "Simple, lock-friendly, randomised", "Redis sorted sets, LevelDB memtables"],
            ["Sorted list + bisect (Python)", "—", "O(log n) search, O(n) insert, tiny constants", "Read-heavy ordered data in Python"],
        ]),
        CALLOUT("good", "What to use in Python",
                "Python has no built-in balanced tree. For ordered data that is mostly read, keep a sorted list and use `bisect`: O(log n) lookups, and inserts that beat a Python tree up to about a hundred thousand items. For heavy mixed workloads, the third-party `sortedcontainers` package's SortedList, SortedDict and SortedSet give O(log n)-like costs using a list of sorted sublists, and are faster than any tree you would write in Python. Write your own AVL or red-black tree for an interview or a course, not for production Python."),

        {"t": "exercise", "kind": "Challenge", "title": "Recover a BST with two keys swapped", "difficulty": "advanced", "minutes": 30,
         "body": [P("Two keys of a binary search tree were swapped by mistake. Restore the tree without changing its shape. Require O(n) time and O(h) extra space.")],
         "requirements": [
             "Find the two misplaced keys from the inorder sequence, without building the whole sequence in a list",
             "Handle both cases: swapped keys that are neighbours in sorted order, and keys far apart",
             "Fix the tree by swapping keys, leaving every node in place",
             "Test by swapping two random nodes in 2,000 random BSTs and comparing the recovered shape with the original",
         ],
         "hint": "Inorder should only increase. Look for places where it drops. How many drops can one swap cause?",
         "solution": RECOVER_SOL},

        CALLOUT("scenario", "Incident: the session index that became a linked list",
                "**Symptom.** A session service's p99 lookup latency climbed steadily from 2 ms after each deploy to over 300 ms within a day, then reset on the next deploy.",
                "**Mechanism.** Sessions were indexed in a hand-written binary search tree keyed by session id, and ids came from a monotonically increasing counter. Every new session was the largest key so far, so each insert extended a right-leaning chain: by the end of a day the tree had a height in the hundreds of thousands and each lookup walked most of it. Deploys rebuilt the tree from a hash-ordered dump, which happened to shuffle the keys, so the height briefly returned to normal.",
                "**Fix.** The tree was replaced with a dict for exact lookups, plus a sorted list of expiry times maintained with bisect for the expiry sweep, the only ordered query the service needed. Latency stayed at 2 ms. The post-mortem noted that a balanced tree would also have fixed it, but that nothing in the service needed ordered lookups by id at all."),
    ],
    "takeaways": [
        "The BST rule holds for **whole subtrees**: everything left is smaller, everything right is larger.",
        "Search, insert, delete, successor and range queries each walk **one path**: O(h).",
        "Delete with two children: **copy in the inorder successor**, then delete it; it has no left child.",
        "Validate by passing an **allowed range down**; comparing parent with child misses deep violations.",
        "Successor: walk down and **remember the last node where you went left**.",
        "Random insertion order gives a **logarithmic** height (a little over 2 log₂ n in these runs); sorted order gives a chain of height **n**.",
        "A **rotation** reshapes a subtree without changing its inorder sequence.",
        "**AVL**: rebalance when a balance factor reaches ±2, with one or two rotations. Height under 1.44 log₂ n.",
        "**Red-black** trees balance more loosely (≤ 2 log₂ n) but rotate less on writes; they back TreeMap and std::map.",
        "In Python, use **bisect on a sorted list** up to about 10⁵ items, and `sortedcontainers` beyond; insort's O(n) memmove eventually loses to any O(log n) structure.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "A tree has root 10, its left child 5, and 5's right child 15. Is it a valid BST?",
         "options": ["Yes, every parent-child pair is in order", "No, 15 is in 10's left subtree", "Yes, because 15 is larger than 5", "No, because 5 needs a left child"], "answer": 1,
         "why": "Every key in 10's left subtree must be below 10, and 15 is not, so a search for 15 goes right at the root and misses it. Pairwise order is the wrong test, 15 > 5 only satisfies the local check, and a node needs no particular children."},
        {"stem": "Where is the inorder successor of a node that has a right subtree?",
         "options": ["The leftmost node of its right subtree", "Its right child, always", "Its parent, if it is a left child", "The rightmost node of its left subtree"], "answer": 0,
         "why": "The successor is the smallest key larger than the node, which is the minimum of its right subtree: go right once, then left to the end. The right child is the successor only if it has no left child; the parent case applies when there is no right subtree; the rightmost of the left subtree is the predecessor."},
        {"stem": "You insert the keys 1, 2, 3, …, n into a plain BST in that order. What is its height?",
         "options": ["About log₂ n, like any BST", "About 2 ln n on average", "n, a chain to the right", "n / 2, as two equal chains"], "answer": 2,
         "why": "Each key is larger than all before it, so it becomes the right child of the previous key, building one chain. log₂ n is the balanced height, about 2 ln n is the average search depth for random order, and nothing splits the keys into two chains."},
        {"stem": "What does a rotation preserve?",
         "options": ["The inorder sequence of the keys", "The height of every subtree it touches", "Which node is the root of the tree", "Each node's balance factor"], "answer": 0,
         "why": "A rotation only changes the shape: every key stays on the correct side, so inorder is unchanged and the tree is still a valid BST. Changing heights and balance factors is the purpose of rotating, and a rotation at the root replaces the root."},
    ]},
    "interview": {"title": "In an interview", "sub": "State the invariant, then the cost in terms of h.", "questions": [
        {"level": "core", "q": "Validate a binary search tree.",
         "strong": "A strong answer passes bounds down (or checks inorder is increasing), shows the local-check counterexample, and settles duplicates.",
         "answer": [P("Pass down the open interval each node must lie in: the root's is (−∞, ∞), a left child inherits (lo, parent) and a right child (parent, hi). Each node checks lo < key < hi. Equivalently, do an inorder walk and check each key exceeds the previous one. Checking only parent against child is wrong: 10 with left child 5 whose right child is 15 passes it. I would ask whether duplicates are allowed and on which side, and make the comparisons strict or not to match. O(n) time, O(h) space.")]},
        {"level": "core", "q": "Why is a BST operation O(log n) in one tree and O(n) in another?",
         "strong": "A strong answer says every operation is O(h), then explains how insertion order and balancing set h.",
         "answer": [P("Every BST operation walks one root-to-leaf path, so it costs O(h). The height depends on insertion order: random order gives an expected height that is logarithmic, about 4.3 ln n asymptotically, but sorted input makes a chain of height n. Self-balancing trees fix h at O(log n) regardless of order: AVL trees rotate when a balance factor reaches ±2, red-black trees maintain colour rules that bound the height at 2 log₂(n + 1).")]},
        {"level": "advanced", "q": "When would you choose a balanced BST over a hash map?",
         "strong": "A strong answer names ordered operations, worst-case guarantees and memory or iteration needs.",
         "answer": [P("When I need order: range queries, the next larger or smaller key, k-th smallest, iteration in sorted order, or prefix scans. A hash map answers only exact-key questions. A balanced BST also gives a worst-case O(log n) bound where a hash map's O(1) is expected and can degrade under collisions. The hash map is faster for exact lookups. In Python I would use a dict plus bisect on a sorted list for the ordered part, or `sortedcontainers`, rather than writing a tree.")]},
    ]},
}

emit(lesson, "courses/dsa/lessons/02_nonlinear/2.9.js", "Binary Search Trees and Balance")
