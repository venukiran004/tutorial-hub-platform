"""Academy 2.2 — Hash table, BST, heap, trie, graph and LRU cache from scratch."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from pk import CALLOUT, DISCLOSE, DRILL, H2, HINTS, P, TABLE, TRACE, code, emit, solution  # noqa: E402


def hash_frames():
    cap, buckets, n = 4, [[] for _ in range(4)], 0
    fr = []

    def snap(note, hl=None):
        fr.append({"cells": [f"b{i}" for i in range(len(buckets))],
                   "tone": {"accent": [hl]} if hl is not None else {},
                   "rows": [{"label": f"b{i}", "items": [f"{k}:{v}" for k, v in b] or ["·"]} for i, b in enumerate(buckets)],
                   "vars": f"size = {n}, buckets = {len(buckets)}, load = {n / len(buckets):.2f}", "note": note})

    snap("Four empty buckets. An int's hash is the int itself, so key k goes to bucket k % 4 (a real table mixes the hash bits first).")
    for k in (5, 9, 2, 13):
        b = k % len(buckets)
        clash = bool(buckets[b])
        buckets[b].append((k, chr(96 + k % 26 + 1))); n += 1
        snap(f"put({k}): {k} % {len(buckets)} = {b}." + (" The bucket already holds a key: a collision, so the pair is chained after it. A lookup will scan this chain." if clash else " Empty bucket."), b)
        if n / len(buckets) > 0.75:
            old = [p for bb in buckets for p in bb]
            buckets = [[] for _ in range(len(buckets) * 2)]
            for kk, vv in old:
                buckets[kk % len(buckets)].append((kk, vv))
            snap(f"Load factor passed 0.75, so the table doubles to {len(buckets)} buckets and every key is re-hashed with % {len(buckets)}. The chains get shorter: that is what keeps lookups O(1) on average.")
    k = 13
    snap(f"get({k}): go to bucket {k % len(buckets)} and compare keys along its chain until one equals {k}.", k % len(buckets))
    return fr


T_HASH = TRACE("array", "A hash table with separate chaining and resizing",
               "Each row is one bucket's chain of key:value pairs. The highlighted bucket is the one the operation touched.",
               hash_frames())


def lru_frames():
    from collections import OrderedDict
    cap, d, fr = 3, OrderedDict(), []
    ops = [("put", "a"), ("put", "b"), ("put", "c"), ("get", "a"), ("put", "d"), ("get", "b"), ("put", "c")]
    fr.append({"cells": ["·"] * cap, "vars": "capacity 3", "note": "Cells run from least recently used (left) to most recently used (right). A dict finds the node; a doubly linked list keeps the order."})
    for op, k in ops:
        if op == "get":
            if k in d:
                d.move_to_end(k); note = f"get({k}): hit. Unlink its node and move it to the most-recent end, O(1)."
            else:
                note = f"get({k}): miss. {k} was evicted earlier, so the caller must fetch it from the slow source."
        else:
            if k in d:
                d.move_to_end(k); note = f"put({k}): already present. Update the value and mark it most recent."
            else:
                ev = None
                if len(d) == cap:
                    ev, _ = d.popitem(last=False)
                d[k] = True
                note = f"put({k}): new key." + (f" The cache is full, so the least recently used key, {ev}, is evicted from the left end." if ev else "")
        items = list(d) + ["·"] * (cap - len(d))
        fr.append({"cells": items, "tone": {"accent": [list(d).index(k)]} if k in d else {}, "vars": f"{op}({k})", "note": note})
    return fr


T_LRU = TRACE("array", "An LRU cache of capacity 3",
              "Left is least recently used, right is most recent. Every hit moves a key to the right; eviction takes from the left.",
              lru_frames())

HASHTABLE = code("hash_table.py", '''
import random

class HashTable:
    """Separate chaining. Each bucket is a list of [key, value] pairs."""
    def __init__(self, cap=8):
        self._b = [[] for _ in range(cap)]
        self._n = 0

    def _bucket(self, key):
        return self._b[hash(key) % len(self._b)]

    def put(self, key, value):
        b = self._bucket(key)
        for pair in b:
            if pair[0] == key:
                pair[1] = value                  # existing key: update in place
                return
        b.append([key, value]); self._n += 1
        if self._n > 0.75 * len(self._b):
            self._resize(2 * len(self._b))

    def get(self, key, default=None):
        for k, v in self._bucket(key):
            if k == key:
                return v
        return default

    def delete(self, key):
        b = self._bucket(key)
        for i, (k, _) in enumerate(b):
            if k == key:
                b.pop(i); self._n -= 1
                return True
        return False

    def _resize(self, cap):
        pairs = [p for b in self._b for p in b]
        self._b = [[] for _ in range(cap)]
        for k, v in pairs:
            self._bucket(k).append([k, v])

    def __len__(self):
        return self._n

    def longest_chain(self):
        return max(len(b) for b in self._b)

rng = random.Random(1)
h, ref = HashTable(), {}
for _ in range(30000):
    k = rng.randint(0, 2000); r = rng.random()
    if r < 0.5:
        h.put(k, r); ref[k] = r
    elif r < 0.8:
        assert h.get(k) == ref.get(k)
    else:
        assert h.delete(k) == (ref.pop(k, None) is not None)
    assert len(h) == len(ref)
print(f"30,000 random operations match dict; {len(h)} keys in {len(h._b)} buckets, longest chain {h.longest_chain()}")

class BadKey:
    def __init__(self, v): self.v = v
    def __eq__(self, o): return self.v == o.v
    def __hash__(self): return 42                 # every key collides
import time
for K in (int, BadKey):
    t = time.perf_counter(); bad = HashTable()
    for i in range(3000): bad.put(K(i), i)
    print(f"{K.__name__:7} keys: 3,000 puts in {(time.perf_counter() - t) * 1e3:7.1f} ms, longest chain {bad.longest_chain()}")
''', caption="With a constant hash every key lands in one bucket, each put scans the whole chain, and the table degrades to a list: O(n) per operation, O(n²) to fill. A good __hash__ spreads keys; Python's own dict uses open addressing rather than chains, with the same dependence on the hash.")

BST = code("bst.py", '''
import bisect, random

class BST:
    class _N:
        __slots__ = ("key", "left", "right")
        def __init__(self, k): self.key, self.left, self.right = k, None, None

    def __init__(self): self.root, self._n = None, 0

    def insert(self, k):
        if self.root is None:
            self.root = self._N(k); self._n = 1; return True
        cur = self.root
        while True:
            if k == cur.key: return False                     # no duplicates
            side = "left" if k < cur.key else "right"
            nxt = getattr(cur, side)
            if nxt is None:
                setattr(cur, side, self._N(k)); self._n += 1; return True
            cur = nxt

    def __contains__(self, k):
        cur = self.root
        while cur and cur.key != k:
            cur = cur.left if k < cur.key else cur.right
        return cur is not None

    def delete(self, k):
        def rec(node, k):
            if node is None: return None, False
            if k < node.key:
                node.left, ok = rec(node.left, k); return node, ok
            if k > node.key:
                node.right, ok = rec(node.right, k); return node, ok
            if node.left is None: return node.right, True     # 0 or 1 child: splice out
            if node.right is None: return node.left, True
            succ = node.right                                 # 2 children: copy the successor
            while succ.left: succ = succ.left
            node.key = succ.key
            node.right, _ = rec(node.right, succ.key)
            return node, True
        self.root, ok = rec(self.root, k)
        self._n -= ok
        return ok

    def inorder(self):
        out, stack, cur = [], [], self.root                   # iterative: no recursion limit
        while stack or cur:
            while cur: stack.append(cur); cur = cur.left
            cur = stack.pop(); out.append(cur.key); cur = cur.right
        return out

    def height(self):
        h, level = 0, [self.root] if self.root else []
        while level:
            h += 1; level = [c for n in level for c in (n.left, n.right) if c]
        return h

    def __len__(self): return self._n

rng = random.Random(2)
t, ref = BST(), []
for _ in range(20000):
    k = rng.randint(0, 500)
    if rng.random() < 0.6:
        added = t.insert(k)
        i = bisect.bisect_left(ref, k)
        assert added == (i == len(ref) or ref[i] != k)
        if added: ref.insert(i, k)
    else:
        i = bisect.bisect_left(ref, k); present = i < len(ref) and ref[i] == k
        assert t.delete(k) == present
        if present: ref.pop(i)
assert t.inorder() == ref and len(t) == len(ref)
print(f"20,000 random inserts and deletes match a sorted list; {len(t)} keys, height {t.height()}")

for name, keys in (("random order", rng.sample(range(2000), 2000)), ("sorted order", list(range(2000)))):
    b = BST()
    for k in keys: b.insert(k)
    print(f"2,000 keys inserted in {name}: height {b.height()}")
''', caption="Random insertion order gives a height of a small multiple of log₂ n (log₂ 2,000 ≈ 11). Sorted insertion builds a chain of height n, and every operation becomes O(n). Balanced trees (AVL, red-black) rotate to prevent that; in Python, a sorted list with bisect is often the practical alternative.")

HEAP = code("min_heap.py", '''
import heapq, random

class MinHeap:
    def __init__(self, items=()):
        self._a = list(items)
        for i in range(len(self._a) // 2 - 1, -1, -1):   # bottom-up heapify: O(n)
            self._down(i)

    def push(self, x):
        a = self._a; a.append(x); i = len(a) - 1
        while i and a[(i - 1) // 2] > a[i]:              # sift up
            a[(i - 1) // 2], a[i] = a[i], a[(i - 1) // 2]; i = (i - 1) // 2

    def pop(self):
        a = self._a
        if not a: raise IndexError("pop from empty heap")
        top, last = a[0], a.pop()
        if a:
            a[0] = last; self._down(0)
        return top

    def _down(self, i):
        a, n = self._a, len(self._a)
        while True:
            l, r, m = 2 * i + 1, 2 * i + 2, i
            if l < n and a[l] < a[m]: m = l
            if r < n and a[r] < a[m]: m = r              # swap with the SMALLER child
            if m == i: return
            a[i], a[m] = a[m], a[i]; i = m

    def __len__(self): return len(self._a)

rng = random.Random(4)
h, ref = MinHeap(rng.sample(range(100), 30)), []
for x in h._a: heapq.heappush(ref, x)
for _ in range(20000):
    if rng.random() < 0.55:
        x = rng.randint(0, 999); h.push(x); heapq.heappush(ref, x)
    elif ref:
        assert h.pop() == heapq.heappop(ref)
print("20,000 random pushes and pops match heapq")
data = [rng.randint(0, 99) for _ in range(15)]
h2 = MinHeap(data); print(sorted(data) == [h2.pop() for _ in range(len(data))], "<- heap sort")
''', caption="A heap is a complete binary tree stored in a list: the children of index i are 2i + 1 and 2i + 2. The DSA course's heap lesson traces push, pop and heapify step by step.")

TRIE_GRAPH = code("trie_and_graph.py", '''
from collections import deque

class Trie:
    def __init__(self): self.root = {}
    END = "$"
    def insert(self, word):
        node = self.root
        for ch in word:
            node = node.setdefault(ch, {})
        node[self.END] = True
    def _find(self, prefix):
        node = self.root
        for ch in prefix:
            if ch not in node: return None
            node = node[ch]
        return node
    def contains(self, word):
        node = self._find(word); return node is not None and self.END in node
    def starts_with(self, prefix, limit=10):
        node, out = self._find(prefix), []
        if node is None: return out
        stack = [(node, prefix)]
        while stack and len(out) < limit:
            n, s = stack.pop()
            if self.END in n: out.append(s)
            for ch in sorted((c for c in n if c != self.END), reverse=True):
                stack.append((n[ch], s + ch))         # reverse push: pops in a-z order
        return out

t = Trie()
for w in ["car", "card", "care", "cart", "cat", "dog", "do"]: t.insert(w)
print(t.contains("car"), t.contains("ca"), t.starts_with("car"), t.starts_with("d"), t.starts_with("x"))

class Graph:
    def __init__(self, directed=False):
        self.adj, self.directed = {}, directed
    def add_edge(self, u, v):
        self.adj.setdefault(u, []).append(v)
        self.adj.setdefault(v, [])
        if not self.directed: self.adj[v].append(u)
    def bfs(self, s):                                  # shortest paths by edge count
        dist, q = {s: 0}, deque([s])
        while q:
            u = q.popleft()
            for v in self.adj[u]:
                if v not in dist:                      # mark when ENQUEUED, not when popped
                    dist[v] = dist[u] + 1; q.append(v)
        return dist
    def dfs(self, s):                                  # iterative, neighbours in listed order
        seen, order, stack = set(), [], [s]
        while stack:
            u = stack.pop()
            if u in seen: continue
            seen.add(u); order.append(u)
            stack.extend(reversed(self.adj[u]))
        return order
    def has_cycle_directed(self):
        WHITE, GREY, BLACK = 0, 1, 2
        colour = dict.fromkeys(self.adj, WHITE)
        for s in self.adj:
            if colour[s]: continue
            stack = [(s, iter(self.adj[s]))]; colour[s] = GREY
            while stack:
                u, it = stack[-1]
                v = next(it, None)
                if v is None:
                    colour[u] = BLACK; stack.pop()
                elif colour[v] == GREY:
                    return True                        # back edge to the current path
                elif colour[v] == WHITE:
                    colour[v] = GREY; stack.append((v, iter(self.adj[v])))
        return False

g = Graph()
for u, v in [("A", "B"), ("A", "C"), ("B", "D"), ("C", "D"), ("D", "E")]: g.add_edge(u, v)
print(g.bfs("A"), g.dfs("A"))
dag = Graph(directed=True)
for u, v in [(1, 2), (2, 3), (1, 3)]: dag.add_edge(u, v)
print(dag.has_cycle_directed(), end=" ")
dag.add_edge(3, 1); print(dag.has_cycle_directed())
''', caption="Directed cycle detection needs three colours, not a visited set: reaching a GREY node means an edge back into the current path, while reaching a BLACK node (finished earlier) is harmless, as 1 → 3 is in the acyclic graph.")

DRILLS = [
    DRILL("T1", "Validate a binary search tree", "intermediate", [
        HINTS("Checking each node against its children only is not enough: a node deep in the left subtree must still be less than the root.",
              "Pass down an allowed (low, high) range, or check that an in-order traversal is strictly increasing."),
        DISCLOSE("**Solution**", code("valid_bst.py", '''
class N:
    def __init__(self, k, l=None, r=None): self.key, self.left, self.right = k, l, r

def is_bst(node, lo=float("-inf"), hi=float("inf")):
    if node is None: return True
    if not lo < node.key < hi: return False
    return is_bst(node.left, lo, node.key) and is_bst(node.right, node.key, hi)

good = N(5, N(3, N(2), N(4)), N(8))
sneaky = N(5, N(3, N(2), N(6)), N(8))     # 6 is right of 3 but left of 5
print(is_bst(good), is_bst(sneaky))
'''), P("The \"sneaky\" tree passes a parent-child check everywhere, yet 6 sits in the left subtree of 5. The range check catches it.")),
    ]),
    DRILL("T2", "Number of islands in a grid of '1' (land) and '0' (water)", "intermediate", [
        HINTS("Each unvisited land cell starts a new island; flood-fill it with BFS or DFS so it is not counted again."),
        DISCLOSE("**Solution**", code("islands.py", '''
from collections import deque

def islands(grid):
    rows, cols = len(grid), len(grid[0]) if grid else 0
    seen, count = set(), 0
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] == "1" and (r, c) not in seen:
                count += 1; seen.add((r, c)); q = deque([(r, c)])
                while q:
                    y, x = q.popleft()
                    for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                        if 0 <= ny < rows and 0 <= nx < cols and grid[ny][nx] == "1" and (ny, nx) not in seen:
                            seen.add((ny, nx)); q.append((ny, nx))
    return count

print(islands(["11000", "11000", "00100", "00011"]), islands([]), islands(["1"]))
'''), P("Every cell is enqueued at most once: O(rows × cols). The grid is an implicit graph whose edges are the four neighbours.")),
    ]),
    DRILL("T3", "Kth smallest value in a BST", "beginner", [
        HINTS("In-order traversal visits keys in sorted order; stop after k."),
        DISCLOSE("**Solution**", code("kth_smallest.py", '''
class N:
    def __init__(self, k, l=None, r=None): self.key, self.left, self.right = k, l, r

def kth_smallest(root, k):
    stack, cur = [], root
    while stack or cur:
        while cur: stack.append(cur); cur = cur.left
        cur = stack.pop(); k -= 1
        if k == 0: return cur.key
        cur = cur.right
    return None

t = N(5, N(3, N(2), N(4)), N(8, N(7)))
print([kth_smallest(t, k) for k in range(1, 8)])
'''), P("O(h + k): it walks down to the smallest key, then visits only k nodes. None for k past the size.")),
    ]),
]

EX_SOL = solution("lru_cache.py", '''
import random
from collections import OrderedDict

class _Node:
    __slots__ = ("key", "val", "prev", "next")
    def __init__(self, key=None, val=None):
        self.key, self.val, self.prev, self.next = key, val, None, None

class LRUCache:
    """get and put in O(1): a dict finds the node, a doubly linked list keeps recency."""
    def __init__(self, capacity: int):
        if capacity <= 0:
            raise ValueError("capacity must be positive")
        self.cap, self.map = capacity, {}
        self.head, self.tail = _Node(), _Node()        # sentinels: LRU after head, MRU before tail
        self.head.next, self.tail.prev = self.tail, self.head

    def _unlink(self, n):
        n.prev.next, n.next.prev = n.next, n.prev

    def _push_mru(self, n):
        n.prev, n.next = self.tail.prev, self.tail
        self.tail.prev.next = n; self.tail.prev = n

    def get(self, key, default=None):
        n = self.map.get(key)
        if n is None:
            return default
        self._unlink(n); self._push_mru(n)
        return n.val

    def put(self, key, val):
        n = self.map.get(key)
        if n:
            n.val = val; self._unlink(n); self._push_mru(n); return
        if len(self.map) == self.cap:
            lru = self.head.next
            self._unlink(lru); del self.map[lru.key]      # the node stores its key for this
        n = _Node(key, val); self.map[key] = n; self._push_mru(n)

    def keys_lru_to_mru(self):
        out, n = [], self.head.next
        while n is not self.tail:
            out.append(n.key); n = n.next
        return out

class Oracle:                                          # OrderedDict does the same job
    def __init__(self, cap): self.cap, self.d = cap, OrderedDict()
    def get(self, k, default=None):
        if k not in self.d: return default
        self.d.move_to_end(k); return self.d[k]
    def put(self, k, v):
        if k in self.d: self.d.move_to_end(k)
        self.d[k] = v
        if len(self.d) > self.cap: self.d.popitem(last=False)

rng = random.Random(6)
for cap in (1, 2, 5):
    c, o = LRUCache(cap), Oracle(cap)
    for _ in range(20000):
        k = rng.randint(0, 8)
        if rng.random() < 0.5:
            assert c.get(k) == o.get(k)
        else:
            v = rng.random(); c.put(k, v); o.put(k, v)
        assert c.keys_lru_to_mru() == list(o.d)
print("capacities 1, 2 and 5: 20,000 random operations each match the OrderedDict oracle")
c = LRUCache(2); c.put("a", 1); c.put("b", 2); c.get("a"); c.put("c", 3)
print(c.keys_lru_to_mru(), c.get("b"))
''', [
    P("**Two structures, one job each.** The dict answers \"where is key k?\" in O(1). The doubly linked list answers \"which key is least recent?\" (the node after head) and lets any node move to the most-recent end in O(1) once found. Each node stores its key so eviction can also delete it from the dict."),
    P("**Sentinels** at both ends mean _unlink and _push_mru never check for None, which is where most hand-written LRU bugs live."),
    P("**Testing.** Capacity 1 is included deliberately, since every put evicts. After each of 20,000 operations, the full recency order is compared with an OrderedDict implementation, not just the returned value, so an ordering bug is caught the moment it happens. In production code, use `functools.lru_cache` for functions or OrderedDict for a cache object."),
])

lesson = {
    "id": "a2.2",
    "lede": "The second half of the build-it-yourself set: **a hash table with chaining (and what a bad hash does to it), a binary search tree with deletion, a binary heap, a trie with prefix search, a graph with BFS, DFS and cycle detection, and an LRU cache**. Each is checked against Python's own dict, sorted list, heapq or OrderedDict on thousands of random operations; two step-throughs show a hash table resizing and an LRU cache evicting.",
    "objectives": [
        "Implement a hash table with chaining and resizing, and show what a constant hash does to it",
        "Insert, search and delete in a BST, and explain why insertion order decides its height",
        "Implement a binary heap in a list and test it against heapq",
        "Build a trie for prefix search and a graph with BFS, DFS and directed cycle detection",
        "Combine a dict and a doubly linked list into an O(1) LRU cache",
    ],
    "prerequisites": ["a2.1"],
    "blocks": [
        H2("01", "hash", "Hash table", "Buckets, collisions and resizing"),
        P("A hash table turns a key into a bucket index with hash(key) % buckets. Different keys can land in the same bucket (a collision); separate chaining keeps a small list per bucket. When the load factor (items per bucket) passes a threshold, the table doubles and re-hashes everything, which keeps chains short."),
        T_HASH,
        HASHTABLE,

        H2("02", "trees", "Binary search tree and heap", "Ordered and partly ordered"),
        P("A BST keeps every key in the left subtree smaller and every key in the right subtree larger, so search follows one path: O(h), where h is the height. Deletion has three cases: a leaf, a node with one child (splice it out), and a node with two children (replace its key with its in-order successor's, then delete the successor)."),
        BST,
        HEAP,

        H2("03", "trie", "Trie and graph", "Prefixes and neighbours"),
        TRIE_GRAPH,
        TABLE(["Structure", "Lookup", "Insert", "Ordered iteration", "Python built-in"], [
            ["hash table", "O(1) average", "O(1) amortised", "no", "dict, set"],
            ["BST (unbalanced)", "O(h): log n to n", "O(h)", "yes, in-order", "none; bisect on a sorted list"],
            ["binary heap", "min only: O(1)", "O(log n)", "no", "heapq"],
            ["trie", "O(length of key)", "O(length of key)", "yes, by prefix", "none; nested dicts"],
            ["graph (adjacency list)", "neighbours: O(degree)", "O(1)", "n/a", "dict of lists"],
        ]),

        H2("04", "lru", "LRU cache", "A dict and a linked list working together"),
        T_LRU,
        CALLOUT("trap", "Forgetting to delete the evicted key from the dict",
                "Unlinking the least recent node but leaving its key in the dict means a later get finds a node that is no longer in the list; moving it to the front corrupts the list. Store the key inside the node, and delete map[node.key] in the same step as the unlink."),

        H2("05", "practice", "Practice", "Three more with graded hints"),
        *DRILLS,

        {"t": "exercise", "kind": "Build", "title": "An O(1) LRU cache, tested against OrderedDict", "difficulty": "advanced", "minutes": 45,
         "body": [P("Implement LRUCache(capacity) with get(key) and put(key, value), both O(1). When full, put evicts the least recently used key; get and put both count as a use.")],
         "requirements": [
             "Use a dict for lookup and your own doubly linked list for recency",
             "Use sentinel head and tail nodes",
             "Reject a capacity of 0 or less",
             "After every one of thousands of random operations, compare the whole recency order with an OrderedDict model, including capacity 1",
         ],
         "hint": "Keep the least recent node right after the head sentinel and the most recent right before the tail.",
         "solution": EX_SOL},

        CALLOUT("scenario", "An autocomplete that took a second per keystroke",
                "**Symptom.** A search box suggested product names by scanning all 2 million names with `name.startswith(prefix)` on each keystroke, about a second per character typed.",
                "**Mechanism.** Every keystroke cost O(n × prefix length) regardless of how few names matched, and the results then had to be sorted.",
                "**Fix.** A trie built once at start-up, with each node holding the top 10 completions by popularity, so a keystroke is O(prefix length). A cheaper alternative they measured: one sorted list of names and two `bisect` calls to find the block of names sharing the prefix, O(log n) plus the results. Both were tested against the original linear scan on random prefixes."),
    ],
    "takeaways": [
        "A hash table is **O(1) on average** because resizing keeps chains short; a bad hash makes it O(n).",
        "Override **__hash__** consistently with **__eq__**, and spread the values.",
        "A BST's cost is its **height**: log n if balanced, n if built from sorted input.",
        "BST delete with two children: copy the **in-order successor**, then delete it.",
        "A heap is a list where children of i are **2i + 1 and 2i + 2**; sift down to the **smaller** child.",
        "A trie answers prefix queries in O(prefix length); a sorted list with **bisect** is the cheap alternative.",
        "BFS marks nodes **when enqueued**; directed cycles need **three colours**.",
        "LRU = **dict + doubly linked list**; delete the evicted key from both.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "What happens to a chained hash table when every key has the same hash?",
         "options": ["It raises an error on the second insert", "Keys share one chain: operations become O(n)", "Python re-hashes them using a fresh random seed", "The next resize spreads them out evenly again"], "answer": 1,
         "why": "Resizing changes the modulus, but equal hashes still map to the same bucket at every size. The BadKey measurement shows the slowdown."},
        {"stem": "Inserting 1, 2, 3, …, n into an unbalanced BST in that order gives what height?",
         "options": ["About log₂ n", "n", "n / 2", "2 log₂ n"], "answer": 1,
         "why": "Each new key is larger than everything so far, so it goes to the right of the last node: a chain of height n."},
        {"stem": "In directed cycle detection, reaching a BLACK node means?",
         "options": ["A cycle has been found through that node", "Nothing: it is done and off the current path", "The graph must be made of several components", "That node has to be explored again from here"], "answer": 1,
         "why": "BLACK nodes are completely explored. Only an edge to a GREY node (on the current DFS path) closes a cycle."},
        {"stem": "Why does each LRU node store its key as well as its value?",
         "options": ["It makes every get call measurably faster", "Eviction must delete the key from the dict", "It keeps the linked list in sorted key order", "Python requires a key field for __slots__"], "answer": 1,
         "why": "Eviction starts from the list's least recent node and must also remove that entry from the dict, which needs the key."},
    ]},
    "interview": {"title": "In an interview", "sub": "Design-a-structure questions reward naming the invariant first.", "questions": [
        {"level": "core", "q": "Design an LRU cache with O(1) get and put.",
         "strong": "Hash map plus doubly linked list, sentinels, eviction from both.",
         "answer": [P("A dict from key to node, and a doubly linked list ordered by recency. get: look up the node, move it to the most-recent end. put: update and move if present; otherwise, if full, remove the least recent node from the list and its key from the dict, then insert. Every step is O(1). In Python, OrderedDict with move_to_end and popitem(last=False) does the same.")]},
        {"level": "core", "q": "How would you delete a node with two children from a BST?",
         "strong": "Successor (or predecessor) swap, then delete it from the right subtree.",
         "answer": [P("Find the in-order successor, the leftmost node of the right subtree. It has no left child. Copy its key into the node being deleted, then delete the successor from the right subtree, which is the easy zero- or one-child case. The BST order is preserved because the successor is the smallest key larger than the deleted one.")]},
        {"level": "advanced", "q": "Your service's dict-based cache is slow for some customers only. What might be happening?",
         "strong": "Hash collisions from adversarial or poorly hashed keys, or unbounded growth.",
         "answer": [P("Keys that collide (a custom class with a weak __hash__, or crafted input) make lookups scan long probe sequences, O(n) instead of O(1). Python randomises str hashes per process to defend against crafted collisions, but not ints or custom hashes. Measure probe lengths or time per operation by key type; fix the hash, or bound and evict the cache.")]},
    ]},
}

emit(lesson, "courses/practice/lessons/academy/02_build/a2.2.js", "Trees, Tables and Caches")
