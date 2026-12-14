"""Lesson 2.8 — Binary Trees: Recursion on Structure."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lessonkit import (CALLOUT, H2, H3, P, TABLE, TRACE, UL, VIZ, binary_layout, code, emit, solution)

# The running example:      1
#                         /   \
#                        2     3
#                       / \     \
#                      4   5     6
#                         / \
#                        7   8
LEFT = {1: 2, 2: 4, 5: 7}
RIGHT = {1: 3, 2: 5, 3: 6, 5: 8}
POS = binary_layout(LEFT, RIGHT, 1, width=480, top=28, level_h=56)
NODES = [{"id": str(k), "x": v["x"], "y": v["y"]} for k, v in POS.items()]
EDGES = [[str(p), str(c)] for p, c in list(LEFT.items()) + list(RIGHT.items())]


def inorder_frames():
    fr, out, stack, node = [], [], [], 1

    def f(note, cur=None):
        tones = {str(v): "good" for v in out}
        for s in stack:
            tones[str(s)] = "accent"
        if cur is not None:
            tones[str(cur)] = "crit"
        fr.append({"nodes": tones, "rows": [{"label": "stack", "items": list(stack)}, {"label": "output", "items": list(out)}], "note": note})

    f("Iterative inorder with an explicit stack. Rule: go left as far as possible, pushing each node; then pop one, output it, and move to its right child.")
    while stack or node:
        while node:
            stack.append(node)
            f(f"Push {node} and go left" + (f" to {LEFT[node]}." if node in LEFT else ": there is no left child, so stop descending."), node)
            node = LEFT.get(node)
        node = stack.pop()
        out.append(node)
        f(f"Pop {node} and output it: everything in its left subtree is already output. Then move to its right child" + (f", {RIGHT[node]}." if node in RIGHT else ", which is empty, so the next pop comes from the stack."), node)
        node = RIGHT.get(node)
    f("The stack is empty and there is no current node: done. Inorder visits left subtree, node, right subtree. The stack never holds more than the height of the tree.")
    return fr


def lca_frames(p, q):
    fr, ret = [], {}

    def go(n):
        if n is None:
            return None
        if n in (p, q):
            ret[n] = n
            fr.append({"nodes": {**{str(k): "good" for k, v in ret.items() if v}, str(n): "crit"},
                       "labels": {str(k): f"→ {v}" if v else "→ ∅" for k, v in ret.items()},
                       "note": f"Node {n} is one of the targets: return {n} without looking further. If the other target is below it, {n} is still the answer, so nothing below needs searching."})
            return n
        l, r = go(LEFT.get(n)), go(RIGHT.get(n))
        res = n if l and r else (l or r)
        ret[n] = res
        why = (f"Both sides found a target ({l} on the left, {r} on the right), so {n} is the lowest node that has one target in each subtree: the LCA." if l and r else
               f"Only the {'left' if l else 'right'} side found something, so pass {res} up unchanged." if res else
               "Neither side found a target: return nothing.")
        fr.append({"nodes": {**{str(k): "good" for k, v in ret.items() if v}, str(n): "crit" if l and r else "accent"},
                   "labels": {str(k): f"→ {v}" if v else "→ ∅" for k, v in ret.items()}, "note": f"Back at {n}: " + why})
        return res

    fr.append({"nodes": {str(p): "violet", str(q): "violet"}, "note": f"Lowest common ancestor of {p} and {q}. Each call returns a target it found below (or at) itself, or nothing. Answers flow up in post-order; the labels show what each node returned."})
    ans = go(1)
    fr.append({"nodes": {str(ans): "crit", str(p): "violet", str(q): "violet"},
               "labels": {str(k): f"→ {v}" if v else "→ ∅" for k, v in ret.items()},
               "note": f"The root's call returns {ans}: the lowest common ancestor of {p} and {q}. Every node was visited at most once, so this is O(n), with O(h) stack."})
    return fr


def shapes_svg():
    panels = [
        ("Full", "0 or 2 children each", {1: 2, 3: 4}, {1: 3, 3: 5}),
        ("Complete", "levels full, last fills left", {1: 2, 2: 4}, {1: 3}),
        ("Perfect", "every level full", {1: 2, 2: 4, 3: 6}, {1: 3, 2: 5, 3: 7}),
        ("Balanced", "heights differ ≤ 1", {1: 2}, {1: 3, 2: 4}),
        ("Degenerate", "a list in disguise", {2: 3}, {1: 2, 3: 4}),
    ]
    s = ['<svg viewBox="0 0 700 250" width="100%" role="img" aria-label="Five shapes of binary tree">']
    for k, (name, sub, L, R) in enumerate(panels):
        ox = k * 140
        pos = binary_layout(L, R, 1, width=130, top=56, level_h=44)
        for p, c in list(L.items()) + list(R.items()):
            s.append(f'<line x1="{ox + pos[p]["x"]}" y1="{pos[p]["y"]}" x2="{ox + pos[c]["x"]}" y2="{pos[c]["y"]}" class="s-stroke" stroke-width="1.3"/>')
        for n, xy in pos.items():
            s.append(f'<circle cx="{ox + xy["x"]}" cy="{xy["y"]}" r="10" class="s-fill s-stroke" stroke-width="1.3"/>')
        s.append(f'<text x="{ox + 65}" y="18" text-anchor="middle" class="s-label">{name}</text>')
        s.append(f'<text x="{ox + 65}" y="34" text-anchor="middle" class="s-sub">{sub}</text>')
    s.append('<text x="10" y="242" class="s-sub">Perfect implies complete and full; complete implies balanced; a degenerate tree of n nodes has height n − 1, which is what makes naive BSTs slow.</text>')
    s.append("</svg>")
    return "\n".join(s)


TREE = '''
from __future__ import annotations
import random
from collections import deque
from dataclasses import dataclass

@dataclass(eq=False, slots=True)
class Node:
    val: int
    left: Node | None = None
    right: Node | None = None

def build(level: list) -> Node | None:
    """Build from level order with None for a missing child: [1, 2, 3, None, 5]."""
    if not level or level[0] is None:
        return None
    values = iter(level)
    root = Node(next(values))
    queue = deque([root])
    while queue:
        node = queue.popleft()
        for side in ("left", "right"):
            v = next(values, "end")
            if v == "end":
                return root
            if v is not None:
                child = Node(v)
                setattr(node, side, child)
                queue.append(child)
    return root

def random_tree(n: int, rng: random.Random) -> Node | None:
    """A random shape with values 0..n-1: each new node hangs from a random free slot."""
    if n == 0:
        return None
    nodes = [Node(i) for i in range(n)]
    free = [(nodes[0], "left"), (nodes[0], "right")]
    for node in nodes[1:]:
        k = rng.randrange(len(free))
        parent, side = free[k]
        free[k] = free[-1]; free.pop()
        setattr(parent, side, node)
        free += [(node, "left"), (node, "right")]
    return nodes[0]

example = build([1, 2, 3, 4, 5, None, 6, None, None, 7, 8])
'''

TREE_BLOCK = code("tree.py — the node type, a builder, and a random tree generator used below", TREE + '''
print(example.val, example.left.val, example.right.val, example.left.right.left.val)
''')

TRAV = code("traversals.py — four orders, recursive and iterative (uses tree.py)", '''
def preorder(node, out):
    if node:
        out.append(node.val); preorder(node.left, out); preorder(node.right, out)
    return out

def inorder(node, out):
    if node:
        inorder(node.left, out); out.append(node.val); inorder(node.right, out)
    return out

def postorder(node, out):
    if node:
        postorder(node.left, out); postorder(node.right, out); out.append(node.val)
    return out

def inorder_iter(root):
    out, stack, node = [], [], root
    while stack or node:
        while node:                       # go left as far as possible
            stack.append(node); node = node.left
        node = stack.pop()
        out.append(node.val)
        node = node.right
    return out

def postorder_iter(root):                 # node-right-left preorder, reversed, is left-right-node
    out, stack = [], [root] if root else []
    while stack:
        node = stack.pop()
        out.append(node.val)
        if node.left: stack.append(node.left)
        if node.right: stack.append(node.right)
    return out[::-1]

def level_order(root):
    levels, queue = [], deque([root] if root else [])
    while queue:
        levels.append([n.val for n in queue])
        for _ in range(len(queue)):       # exactly one level per pass
            n = queue.popleft()
            if n.left: queue.append(n.left)
            if n.right: queue.append(n.right)
    return levels

print("preorder  ", preorder(example, []))
print("inorder   ", inorder(example, []), inorder_iter(example) == inorder(example, []))
print("postorder ", postorder(example, []), postorder_iter(example) == postorder(example, []))
print("levels    ", level_order(example))

rng = random.Random(1)
for _ in range(500):
    t = random_tree(rng.randint(0, 40), rng)
    assert inorder_iter(t) == inorder(t, []) and postorder_iter(t) == postorder(t, [])
print("iterative versions agree with recursive ones on 500 random trees")

chain = None
for v in range(5_000):                    # a degenerate tree: every node has only a left child
    chain = Node(v, chain)
print("iterative inorder of a 5,000-deep chain:", len(inorder_iter(chain)), "nodes")
try:
    inorder(chain, [])
except RecursionError as e:
    print("recursive inorder:", type(e).__name__)
''', setup=TREE)

MOVE = code("recursive_move.py — height, balance and diameter, each one post-order pass (uses tree.py)", '''
def height(node):                         # in nodes: empty tree 0, single node 1
    return 0 if node is None else 1 + max(height(node.left), height(node.right))

def balanced_height(node):
    """Height in nodes if every subtree's heights differ by at most 1, else -1."""
    if node is None:
        return 0
    l = balanced_height(node.left)
    if l < 0:
        return -1
    r = balanced_height(node.right)
    if r < 0 or abs(l - r) > 1:
        return -1
    return 1 + max(l, r)

def diameter(root):
    """Edges on the longest path between any two nodes."""
    best = 0
    def h(node):
        nonlocal best
        if node is None:
            return 0
        l, r = h(node.left), h(node.right)
        best = max(best, l + r)            # the longest path that bends at this node
        return 1 + max(l, r)               # what the parent can extend: one downward branch
    h(root)
    return best

def diameter_brute(root):                  # BFS from every node over the undirected tree: O(n²)
    adj, stack = {}, [root] if root else []
    while stack:
        n = stack.pop(); adj.setdefault(n, [])
        for c in (n.left, n.right):
            if c:
                adj[n].append(c); adj.setdefault(c, []).append(n); stack.append(c)
    best = 0
    for s in adj:
        dist, q = {s: 0}, deque([s])
        while q:
            u = q.popleft()
            for v in adj[u]:
                if v not in dist:
                    dist[v] = dist[u] + 1; q.append(v)
        best = max(best, max(dist.values()))
    return best

print("example: height", height(example), " balanced:", balanced_height(example) >= 0, " diameter", diameter(example))
rng = random.Random(2)
for _ in range(500):
    t = random_tree(rng.randint(0, 30), rng)
    assert diameter(t) == diameter_brute(t)
print("diameter agrees with all-pairs BFS on 500 random trees")
''', setup=TREE)

LCA = code("lca.py — lowest common ancestor, and the case it quietly gets wrong (uses tree.py)", '''
def lca(root, p, q):
    """Assumes p and q are both in the tree."""
    if root is None or root is p or root is q:
        return root
    left, right = lca(root.left, p, q), lca(root.right, p, q)
    if left and right:
        return root                       # one target on each side: this is the split point
    return left or right

def find(root, val):
    stack = [root]
    while stack:
        n = stack.pop()
        if n and n.val == val:
            return n
        if n: stack += [n.left, n.right]

def lca_checked(root, p, q):
    """Also correct when p or q is missing: count what was actually found."""
    found = 0
    def go(n):
        nonlocal found
        if n is None:
            return None
        l, r = go(n.left), go(n.right)
        if n is p or n is q:
            found += 1
            return n
        return n if l and r else l or r
    ans = go(root)
    return ans if found == 2 else None

n = lambda v: find(example, v)
print("lca(7, 4) =", lca(example, n(7), n(4)).val, "  lca(7, 6) =", lca(example, n(7), n(6)).val,
      "  lca(5, 8) =", lca(example, n(5), n(8)).val)
stranger = Node(99)
print("lca(7, a node not in the tree):", lca(example, n(7), stranger).val, " <- wrong; checked version:",
      lca_checked(example, n(7), stranger))
''', setup=TREE)

BUILD = code("construct.py — rebuild from preorder + inorder, and serialise with null markers (uses tree.py)", '''
def preorder(node, out):
    if node:
        out.append(node.val); preorder(node.left, out); preorder(node.right, out)
    return out
def inorder(node, out):
    if node:
        inorder(node.left, out); out.append(node.val); inorder(node.right, out)
    return out

def from_pre_in(pre, ino):
    """Values must be unique. O(n): a dict gives each value's inorder position."""
    where = {v: i for i, v in enumerate(ino)}
    nxt = iter(pre)
    def go(lo, hi):                       # build the subtree whose inorder slice is ino[lo:hi]
        if lo >= hi:
            return None
        node = Node(next(nxt))            # preorder: the next value is this subtree's root
        m = where[node.val]               # everything left of it in inorder is its left subtree
        node.left = go(lo, m)
        node.right = go(m + 1, hi)
        return node
    return go(0, len(ino))

def serialise(root):
    out = []
    def go(n):
        if n is None:
            out.append("#"); return
        out.append(str(n.val)); go(n.left); go(n.right)
    go(root)
    return ",".join(out)

def deserialise(s):
    tokens = iter(s.split(","))
    def go():
        t = next(tokens)
        if t == "#":
            return None
        node = Node(int(t))
        node.left, node.right = go(), go()
        return node
    return go()

rng = random.Random(3)
for _ in range(500):
    t = random_tree(rng.randint(0, 40), rng)
    assert serialise(from_pre_in(preorder(t, []), inorder(t, []))) == serialise(t)
    assert serialise(deserialise(serialise(t))) == serialise(t)
print("500 random trees: rebuilt from traversals, and round-tripped through a string")
print("serialise(example) =", serialise(example))

a, b = Node(1, Node(2)), Node(1, None, Node(2))        # 2 as left child vs as right child
print("preorder alone:", preorder(a, []), preorder(b, []), " with markers:", serialise(a), "|", serialise(b))
''', setup=TREE)

VIEWS = code("views.py — what you see from the side, the top and the bottom (uses tree.py)", '''
def side_views(root):
    left, right, queue = [], [], deque([root] if root else [])
    while queue:
        left.append(queue[0].val); right.append(queue[-1].val)   # first and last of each level
        for _ in range(len(queue)):
            n = queue.popleft()
            if n.left: queue.append(n.left)
            if n.right: queue.append(n.right)
    return left, right

def column_views(root):
    """BFS with a horizontal distance: left child -1, right child +1."""
    top, bottom, columns = {}, {}, {}
    queue = deque([(root, 0)] if root else [])
    while queue:
        n, col = queue.popleft()
        top.setdefault(col, n.val)        # first seen in BFS order is the highest
        bottom[col] = n.val               # last seen is the lowest
        columns.setdefault(col, []).append(n.val)
        if n.left: queue.append((n.left, col - 1))
        if n.right: queue.append((n.right, col + 1))
    order = sorted(top)
    return [top[c] for c in order], [bottom[c] for c in order], [columns[c] for c in order]

def zigzag(root):
    out, queue, flip = [], deque([root] if root else []), False
    while queue:
        level = [n.val for n in queue]
        out.append(level[::-1] if flip else level); flip = not flip
        for _ in range(len(queue)):
            n = queue.popleft()
            if n.left: queue.append(n.left)
            if n.right: queue.append(n.right)
    return out

l, r = side_views(example)
top, bottom, vertical = column_views(example)
print("left view  ", l)
print("right view ", r)
print("top view   ", top)
print("bottom view", bottom)
print("vertical   ", vertical)
print("zigzag     ", zigzag(example))
''', setup=TREE)

DIST_SOL = solution("distance_k.py", TREE + '''
def distance_k(root, target, k):
    """Values of all nodes exactly k edges from target. O(n)."""
    parent, stack = {root: None}, [root]
    while stack:                                   # record parents: the tree becomes an undirected graph
        n = stack.pop()
        for c in (n.left, n.right):
            if c:
                parent[c] = n; stack.append(c)
    seen, frontier = {target}, [target]
    for _ in range(k):                             # BFS, one ring at a time
        nxt = []
        for n in frontier:
            for m in (n.left, n.right, parent[n]):
                if m and m not in seen:
                    seen.add(m); nxt.append(m)
        frontier = nxt
    return sorted(n.val for n in frontier)

def distance_k_brute(root, target, k):
    """Distance between two nodes = depth(a) + depth(b) - 2 * depth(lca)."""
    path = {}
    def walk(n, trail):
        if n:
            path[n] = trail + [n]; walk(n.left, path[n]); walk(n.right, path[n])
    walk(root, [])
    out = []
    for n, p in path.items():
        q = path[target]
        common = sum(1 for a, b in zip(p, q) if a is b)
        if len(p) + len(q) - 2 * common == k:
            out.append(n.val)
    return sorted(out)

def nodes(root):
    stack, out = [root], []
    while stack:
        n = stack.pop()
        if n: out.append(n); stack += [n.left, n.right]
    return out

rng = random.Random(5)
for _ in range(1_000):
    t = random_tree(rng.randint(1, 25), rng)
    target = rng.choice(nodes(t))
    k = rng.randint(0, 6)
    assert distance_k(t, target, k) == distance_k_brute(t, target, k)
print("1,000 random trees, targets and k agree with the path-based brute force")
five = [n for n in nodes(example) if n.val == 5][0]
print("example, target 5:", {k: distance_k(example, five, k) for k in range(5)})
''', [
    P("Distances in a tree can go **up** through a parent as well as down, and a node has no pointer to its parent. One pass records every node's parent, which turns the tree into an undirected graph; then a BFS from the target, one ring per step, finds everything at distance exactly k. Each node is visited once, so the whole thing is O(n) time and O(n) space."),
    P("The `seen` set is essential: without it, the BFS walks from a child to its parent and straight back down to the child, counting it again at distance 2."),
    P("The brute force uses a different idea, the path through the lowest common ancestor: the distance between a and b is depth(a) + depth(b) − 2·depth(lca). Two independent methods agreeing on 1,000 random cases is much stronger evidence than either passing a few examples."),
])

lesson = {
    "id": "2.8",
    "lede": "Most binary tree problems are one recursive move: **ask each child for an answer about its subtree, combine the two answers with the node itself, and return the result to the parent.** Choosing what to return, and what to record on the side, is the whole solution, whether the question is height, balance, diameter, a lowest common ancestor or a path sum. This lesson fixes the vocabulary, steps through traversal with an explicit stack and LCA as answers flowing upward, and then builds, serialises and views trees, every function tested on hundreds of random shapes.",
    "objectives": [
        "Classify a tree as full, complete, perfect, balanced or degenerate, and say why each matters",
        "Write the four traversals recursively and iteratively, and choose one for a problem",
        "Solve height, balance and diameter with one post-order pass that returns a value and records a best",
        "Find a lowest common ancestor and explain the assumption the standard version relies on",
        "Rebuild a tree from preorder and inorder, and serialise one unambiguously",
    ],
    "prerequisites": ["2.1"],
    "blocks": [
        H2("01", "vocabulary", "Vocabulary and shapes", "The words interviewers use, and the shapes that change the costs"),
        UL("**Root**: the node with no parent. **Leaf**: a node with no children. **Internal node**: any node that is not a leaf.",
           "**Depth** of a node: edges from the root down to it (the root has depth 0). **Level** is often depth + 1.",
           "**Height** of a node: edges on the longest path down to a leaf. The height of the tree is the root's height. Some sources count nodes instead of edges; this lesson's code counts nodes and says so.",
           "**Subtree** of a node: that node and all its descendants. Every recursive tree algorithm treats each subtree as a smaller tree of the same kind."),
        VIZ("Five shapes of binary tree",
            "A full tree has no node with exactly one child. A complete tree fills every level before the next, left to right, which is what lets a heap live in an array (Lesson 1.9). A perfect tree has 2^(h+1) − 1 nodes. A balanced tree keeps every node's two subtree heights within one of each other, so its height is O(log n). A degenerate tree is a linked list, height n − 1.",
            shapes_svg()),
        P("Shape matters because nearly every tree operation costs O(h), the height. In a balanced tree h is about log₂ n; in a degenerate one h = n − 1. The same code can be logarithmic or linear depending on how the tree was built, which is the whole story of binary search trees in Lesson 2.9."),
        TREE_BLOCK,

        H2("02", "traversals", "Four traversals", "Where you visit the node relative to its children"),
        P("**Preorder** visits the node, then its left subtree, then its right: a parent always comes before its children, so it suits copying or serialising a tree. **Inorder** visits left, node, right: in a binary search tree that is sorted order. **Postorder** visits both children before the node, so it suits anything that needs the children's answers first, such as heights, sizes and deletion. **Level order** visits by depth with a queue (Lesson 2.1's BFS)."),
        TRACE("graph", "Iterative inorder on the example tree",
              "Blue nodes are on the explicit stack, red is the node being handled, green has been output. The stack holds the path of nodes whose left subtrees are still being explored, so it never holds more than the tree's height. This is exactly the call stack the recursive version would build, made visible.",
              inorder_frames(), nodes=NODES, edges=EDGES, width=480, height=210),
        TRAV,
        CALLOUT("trap", "Recursion depth is the tree's height, not log n",
                "The recursive traversals are clean, and they crash on a degenerate tree: a 5,000-node chain exceeds Python's default recursion limit of 1,000, as the output shows. Trees built from sorted data, comment threads and file paths can all be that deep. Use the iterative version, or check the height, for any tree you did not build yourself. Raising the limit with `sys.setrecursionlimit` trades the exception for a possible interpreter crash (Lesson 3.5)."),

        H2("03", "move", "The recursive move", "Return what the parent needs; record what the problem needs"),
        P("Write a function that returns one fact about a subtree, computed from the same fact about its two children: height is 1 + the larger child height; size is 1 + both sizes. When the answer to the problem is not the same as the fact the parent needs, keep a separate best and update it at every node. The **diameter** is the classic case: the longest path may bend at some node, going down the left and down the right, but the parent can only extend a path that goes straight down one side. So each call returns its height and records `left + right` as a candidate diameter."),
        MOVE,
        TABLE(["Problem", "Each call returns", "Recorded on the side", "Cost"], [
            ["Height / maximum depth", "1 + max(child heights)", "—", "O(n)"],
            ["Is it balanced?", "Height, or −1 to mean unbalanced", "—", "O(n), one pass"],
            ["Diameter", "Height", "max(left + right) over all nodes", "O(n)"],
            ["Maximum path sum (Lesson 3.5)", "Best downward path sum, floored at 0", "max(node + left + right)", "O(n)"],
            ["Count nodes / sum values", "1 + both, or val + both", "—", "O(n)"],
            ["Root-to-leaf path with sum k", "Pass the remaining target down instead", "Whether a leaf hit 0", "O(n)"],
        ]),
        CALLOUT("insight", "Information can flow down as well as up",
                "Post-order returns answers upward. Some problems need information passed downward as arguments: the remaining target sum on a root-to-leaf path, the allowed value range when validating a BST (Lesson 2.9), the current depth for a level-based question. Ask for each problem which direction its information travels; some, like distance-k in the exercise, need both."),

        H2("04", "lca", "Lowest common ancestor", "The node where the paths to two targets split"),
        P("The lowest common ancestor (LCA) of p and q is the deepest node that has both in its subtree, counting a node as its own descendant. The recursive solution returns, from each call, a target found in that subtree or nothing. A node that receives a target from both sides is the split point, the LCA; a node that receives one passes it up."),
        TRACE("graph", "LCA of 7 and 4",
              "Labels show what each call returned. Calls finish in post-order, so a node that is not a target decides only after both children have answered: node 5 still searches 8 before passing 7 up. A call that reaches a target returns it at once, without searching the target's own subtree.",
              lca_frames(7, 4), nodes=NODES, edges=EDGES, width=480, height=210),
        LCA,
        CALLOUT("warn", "The standard LCA assumes both targets exist",
                "If q is not in the tree, the function returns p as if p were the LCA: it cannot tell \"q is below p\" from \"q is nowhere\". The output shows it answering 7 for a stranger node. When the inputs are not guaranteed, count the targets actually found, as `lca_checked` does, or look both up first. With many LCA queries on one tree, precompute depths and parents and use binary lifting: O(log n) per query after O(n log n) setup."),

        H2("05", "construct", "Building and serialising", "Two traversals determine a tree; one needs markers"),
        P("Preorder's first value is the root. Finding that value in the inorder sequence splits inorder into the left subtree's values and the right subtree's. Recurse on both halves, taking roots from preorder in order. A dict from value to inorder position makes each split O(1), so the whole build is O(n). It requires unique values: with duplicates, the split point is ambiguous."),
        BUILD,
        P("Preorder alone cannot distinguish 2-as-left-child from 2-as-right-child: both trees print [1, 2]. Writing a marker for every empty child removes the ambiguity, because the string then records exactly where each subtree ends. That is the format to use for caching, hashing or sending a tree over the wire."),

        H2("06", "views", "Views of a tree", "Level order with an index, or a column"),
        P("View questions are level-order traversals that record something per level or per column. The **right view** is the last node of each level. **Top** and **bottom views** assign each node a column, the root at 0, a left child at column − 1 and a right child at + 1, and keep the first or last node seen per column. BFS order matters: it visits higher nodes first, so the first node seen in a column is the one visible from above."),
        VIEWS,
        P("In the example, node 5 sits at column 0 under the root, so the bottom view shows 5 where the top view shows 1, and 8 (column +1, deepest) hides 3 from below. Using DFS instead of BFS for the top view gives wrong answers whenever a deep node in a left subtree reaches a column before a shallow node from the right does."),

        {"t": "exercise", "kind": "Challenge", "title": "All nodes at distance k from a target", "difficulty": "core", "minutes": 30,
         "body": [P("Given the root of a binary tree, a target node in it and an integer k, return the values of all nodes exactly k edges from the target, in any order. Paths may go up through parents. Values are unique.")],
         "requirements": [
             "O(n) time; state the space",
             "Handle k = 0 (the target itself) and k larger than any distance (empty result)",
             "A brute force by a different method, such as depths and the lowest common ancestor",
             "Agreement on 1,000 random trees with random targets and k",
         ],
         "hint": "Nodes do not know their parents. Record them in one pass; then the tree is an undirected graph, and \"distance exactly k\" is one ring of a BFS.",
         "solution": DIST_SOL},

        CALLOUT("scenario", "Incident: two discount rules with one cache key",
                "**Symptom.** After a pricing release, a small set of customers were charged a discount meant for a different customer segment. The rules themselves were correct when evaluated directly.",
                "**Mechanism.** Discount rules were stored as binary expression trees, and evaluated results were cached under a key built from a preorder traversal of the tree, without markers for empty children. Two rules differing only in which side a sub-condition hung from produced the same string, as `[1, 2]` does for both trees in section 05, so the second rule's results were served from the first rule's cache entries.",
                "**Fix.** The key became the serialisation with a marker for every empty child, which is unambiguous, hashed with SHA-256. A property test now generates random rule trees, serialises and deserialises each, and asserts that distinct trees produce distinct keys and that every tree round-trips."),
    ],
    "takeaways": [
        "Tree costs are **O(h)**: about log n when balanced, n − 1 when degenerate. Shape decides speed.",
        "**Full** means 0 or 2 children, **complete** means levels fill left to right, **perfect** means every level full.",
        "Preorder copies and serialises, **inorder sorts a BST**, postorder needs children first, level order goes by depth.",
        "The iterative inorder's stack holds **at most the height** of the tree; it is the recursive call stack made explicit.",
        "Recursive traversal **fails on deep trees**: a 5,000-node chain exceeds the default recursion limit.",
        "The recursive move: **return what the parent needs, record what the problem asks**. Diameter returns height and records left + right.",
        "LCA: the first node to receive a target from **both** sides. The standard version **assumes both targets exist**.",
        "**Preorder + inorder** rebuild a tree with unique values in O(n), using a dict of inorder positions.",
        "Serialise with **a marker for every empty child**; a bare traversal maps different trees to the same string.",
        "Views are **BFS with an index**: per level for left and right views, per column for top and bottom views.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "Which traversal of a binary search tree visits the keys in sorted order?",
         "options": ["Preorder", "Inorder", "Postorder", "Level order"], "answer": 1,
         "why": "Inorder visits the left subtree (all smaller keys), then the node, then the right subtree (all larger keys). Preorder puts each root before its smaller keys, postorder after its larger ones, and level order goes by depth, not by value."},
        {"stem": "Why does the diameter solution keep a best value separate from what each call returns?",
         "options": ["The longest path can bend at a node, and a parent can only extend one straight branch",
                     "Returning the diameter as well would make each call cost O(n) instead of O(1) work",
                     "Python closures cannot return two values at once, so one of them must be stored outside",
                     "The diameter is always at the root, so it only needs recording once"], "answer": 0,
         "why": "A path through a node uses both its branches, but the parent can only continue a path that goes down one side, so the call returns the height and records left + right separately. Returning a tuple would cost no more, closures can return tuples, and the longest path often avoids the root."},
        {"stem": "Why can preorder alone not rebuild a binary tree?",
         "options": ["It does not record where each subtree ends", "It visits the leaves before their parents", "It needs the values to be sorted before it starts", "It only works for complete binary trees"], "answer": 0,
         "why": "Without markers for empty children, [1, 2] could be 2 as a left or as a right child; markers or a second traversal such as inorder fix that. Preorder visits parents before children, needs no sorting, and works on any shape."},
        {"stem": "What does a tree look like if every level is full except possibly the last, which fills from the left?",
         "options": ["Full", "Complete", "Perfect", "Degenerate"], "answer": 1,
         "why": "That is the definition of complete, the shape a heap uses. Full means every node has 0 or 2 children, which says nothing about levels; perfect also requires the last level to be full; degenerate means one child per node."},
    ]},
    "interview": {"title": "In an interview", "sub": "Say what each call returns before writing it.", "questions": [
        {"level": "core", "q": "Find the diameter of a binary tree.",
         "strong": "A strong answer separates the returned height from the recorded best, and gives O(n) time and O(h) space.",
         "answer": [P("I do one post-order pass. Each call returns the height of its subtree in nodes, so the parent can extend it. At each node, the longest path that bends there has left height + right height edges, so I record the maximum of that across all nodes. The answer is the recorded maximum, not the root's return value, because the longest path need not pass through the root. Time O(n), space O(h) for the recursion, which is O(n) on a degenerate tree, so for untrusted input I would do the same pass iteratively.")]},
        {"level": "core", "q": "Find the lowest common ancestor of two nodes in a binary tree (not a BST).",
         "strong": "A strong answer gives the return-what-you-found recursion and raises the both-present assumption unprompted.",
         "answer": [P("Recursively: if the node is empty or is one of the targets, return it. Otherwise ask both children. If both return something, this node is the LCA; otherwise return whichever side found something. It is O(n) time and O(h) space. It assumes both nodes are in the tree; if one may be missing, I count targets actually found and return nothing unless it is two. In a BST I would use the ordering instead: walk from the root toward whichever side both keys are on, O(h). For many queries, binary lifting gives O(log n) each.")]},
        {"level": "advanced", "q": "Design serialisation for a binary tree that a cache can use as a key.",
         "strong": "A strong answer requires an unambiguous encoding, discusses size and hashing, and tests round-tripping.",
         "answer": [P("Preorder with a marker for every empty child, such as `1,2,#,#,3,#,#`: unambiguous because the markers record where each subtree ends, and decodable with one recursive pass. Its length is 2n + 1 tokens. For a cache key I would hash it (SHA-256) and include a schema version. If equivalent trees must share a key, for example commutative operators, I would canonicalise first by sorting children. I would property-test that distinct trees give distinct encodings and that every tree round-trips.")]},
    ]},
}

emit(lesson, "courses/dsa/lessons/02_nonlinear/2.8.js", "Binary Trees: Recursion on Structure")
