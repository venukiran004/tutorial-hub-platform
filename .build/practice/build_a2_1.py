"""Academy 2.1 — Linear data structures from scratch, each tested against the built-in."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from pk import CALLOUT, DISCLOSE, DRILL, H2, HINTS, P, TABLE, TRACE, code, emit, solution  # noqa: E402


def reverse_frames(vals):
    """Reverse a singly linked list, recorded. Cells are the nodes in memory order; the
    rows show each node's next pointer as an index."""
    n = len(vals)
    nxt = list(range(1, n)) + [None]
    fmt = lambda: [("→" + str(vals[j]) if j is not None else "→None") for j in nxt]
    fr = [{"cells": vals, "ptr": {"cur": 0}, "rows": [{"label": "next", "items": fmt(), "align": True}],
           "vars": "prev = None, cur = node " + str(vals[0]),
           "note": "Three names do all the work: prev (the reversed part so far), cur (the node being flipped) and nxt (saved so the rest of the list is not lost)."}]
    prev, cur = None, 0
    while cur is not None:
        save = nxt[cur]
        nxt[cur] = prev
        ptr = {"cur": cur}
        if prev is not None:
            ptr["prev"] = prev
        fr.append({"cells": vals, "ptr": ptr, "tone": {"accent": [cur], "good": [i for i in range(cur)]},
                   "rows": [{"label": "next", "items": fmt(), "align": True}],
                   "vars": f"saved nxt = {vals[save] if save is not None else None}",
                   "note": f"Save cur.next ({vals[save] if save is not None else 'None'}), then point node {vals[cur]} back at {vals[prev] if prev is not None else 'None'}. Advance: prev = {vals[cur]}, cur = {vals[save] if save is not None else 'None'}."})
        prev, cur = cur, save
    fr.append({"cells": vals, "ptr": {"head": prev}, "tone": {"good": list(range(n))},
               "rows": [{"label": "next", "items": fmt(), "align": True}],
               "vars": f"head = {vals[prev]}",
               "note": f"cur is None, so prev is the new head: {' → '.join(map(str, vals[::-1]))} → None. One pass, O(n) time, O(1) extra space; no node moved in memory, only pointers changed."})
    return fr


T_REV = TRACE("array", "Reversing a singly linked list in place",
              "Cells are the nodes where they sit in memory; the row underneath is each node's next pointer. Green nodes are already reversed.",
              reverse_frames([1, 2, 3, 4, 5]))


def ring_frames():
    cap = 5
    buf, head, size = [None] * cap, 0, 0
    fr = []

    def snap(note, op):
        tail = (head + size) % cap
        cells = ["·" if x is None else x for x in buf]
        live = [(head + k) % cap for k in range(size)]
        ptr = {"h": head} if head != tail or size == 0 else {"h": head}
        if size < cap:
            ptr["t"] = tail
        fr.append({"cells": cells, "ptr": ptr, "tone": {"accent": live}, "vars": f"{op}  head = {head}, size = {size}", "note": note})

    snap("An empty ring of capacity 5. head is where the next dequeue reads; the next enqueue writes at (head + size) % 5.", "start")
    for x in (10, 20, 30, 40):
        buf[(head + size) % cap] = x; size += 1
        snap(f"enqueue {x}: write at index {(head + size - 1) % cap}, size {size}.", f"enqueue({x})")
    for _ in range(2):
        x = buf[head]; buf[head] = None; head = (head + 1) % cap; size -= 1
        snap(f"dequeue → {x}: read at the old head, then head moves to {head}. Nothing shifts.", "dequeue()")
    for x in (50, 60, 70):
        i = (head + size) % cap
        buf[i] = x; size += 1
        snap(f"enqueue {x}: (head + size − 1) % 5 = {i}." + (" The tail has wrapped round to the front of the array." if i < head else ""), f"enqueue({x})")
    fr.append({"cells": [x for x in buf], "ptr": {"h": head}, "tone": {"good": [(head + k) % cap for k in range(size)]},
               "vars": "full: size == capacity", "note": f"Full. Reading from head gives {[buf[(head + k) % cap] for k in range(size)]}: FIFO order, though the array holds them out of order. Every operation was O(1)."})
    return fr


T_RING = TRACE("array", "A circular queue wrapping round its array",
               "h is the head (next to dequeue), t the next free slot. Highlighted cells hold live items.",
               ring_frames())

DYNARRAY = code("dynamic_array.py", '''
import ctypes, random, sys

class DynamicArray:
    """A growable array over a fixed-size block of slots, like CPython's list."""
    def __init__(self):
        self._n, self._cap = 0, 1
        self._a = self._make(1)
        self.copies = 0                            # element copies caused by growth

    @staticmethod
    def _make(cap):
        return (cap * ctypes.py_object)()          # a raw fixed-size array of references

    def __len__(self):
        return self._n

    def __getitem__(self, i):
        if i < 0:
            i += self._n
        if not 0 <= i < self._n:
            raise IndexError("index out of range")
        return self._a[i]

    def append(self, x):
        if self._n == self._cap:
            self._resize(2 * self._cap)            # double: amortised O(1)
        self._a[self._n] = x
        self._n += 1

    def pop(self):
        if not self._n:
            raise IndexError("pop from empty array")
        self._n -= 1
        x = self._a[self._n]
        self._a[self._n] = None                    # drop the reference
        if 0 < self._n <= self._cap // 4:
            self._resize(self._cap // 2)           # shrink at 1/4, not 1/2: avoids thrashing
        return x

    def insert(self, i, x):                        # O(n): shift the tail right
        self.append(None)
        for j in range(self._n - 1, i, -1):
            self._a[j] = self._a[j - 1]
        self._a[i] = x

    def _resize(self, cap):
        b = self._make(cap)
        for k in range(self._n):
            b[k] = self._a[k]
        self.copies += self._n
        self._a, self._cap = b, cap

rng = random.Random(0)
d, ref = DynamicArray(), []
for _ in range(20000):
    r = rng.random()
    if r < 0.6:
        x = rng.randint(0, 99); d.append(x); ref.append(x)
    elif r < 0.9 and ref:
        assert d.pop() == ref.pop()
    elif ref:
        i = rng.randrange(len(ref) + 1); d.insert(i, -1); ref.insert(i, -1)
    assert len(d) == len(ref)
assert [d[i] for i in range(len(d))] == ref
print("20,000 random operations match list")

for n in (1_000, 10_000, 100_000, 1_000_000):
    d = DynamicArray()
    for i in range(n):
        d.append(i)
    print(f"n = {n:>9,}: {d.copies:>9,} copies from growth, {d.copies / n:.2f} per append")

sizes, lst = [], []
for i in range(40):
    s = sys.getsizeof(lst)
    if not sizes or sizes[-1] != s:
        sizes.append(s)
    lst.append(i)
print("CPython list sizes in bytes as it grows:", sizes)
''', caption="Doubling means the copies form the series 1 + 2 + 4 + … < 2n, so the cost per append averages to a constant: under 2 copies, whatever n is. CPython's list grows by about 1.125× once it is large (faster while small, as the byte sizes show), trading more frequent copies for less wasted space.")

LINKED = code("linked_lists.py", '''
import random
from collections import deque

class Node:
    __slots__ = ("val", "next")
    def __init__(self, val, nxt=None):
        self.val, self.next = val, nxt

class SinglyLinkedList:
    def __init__(self, items=()):
        self.head, self._n = None, 0
        for x in reversed(list(items)):
            self.push_front(x)

    def push_front(self, x):                       # O(1)
        self.head = Node(x, self.head); self._n += 1

    def find(self, x):                             # O(n)
        cur = self.head
        while cur and cur.val != x:
            cur = cur.next
        return cur

    def remove(self, x):                           # O(n): find the node BEFORE it
        dummy = Node(None, self.head)              # a dummy head removes the special case
        prev = dummy
        while prev.next and prev.next.val != x:
            prev = prev.next
        if prev.next is None:
            return False
        prev.next = prev.next.next
        self.head = dummy.next; self._n -= 1
        return True

    def reverse(self):                             # O(n), O(1) extra
        prev, cur = None, self.head
        while cur:
            cur.next, prev, cur = prev, cur, cur.next
        self.head = prev

    def middle(self):                              # fast and slow pointers
        slow = fast = self.head
        while fast and fast.next:
            slow, fast = slow.next, fast.next.next
        return slow.val if slow else None

    def __iter__(self):
        cur = self.head
        while cur:
            yield cur.val; cur = cur.next

    def __len__(self):
        return self._n

class DNode:
    __slots__ = ("val", "prev", "next")
    def __init__(self, val):
        self.val = val; self.prev = self.next = None

class DoublyLinkedList:
    """Sentinel head and tail: no None checks when linking or unlinking."""
    def __init__(self):
        self.head, self.tail = DNode(None), DNode(None)
        self.head.next, self.tail.prev = self.tail, self.head
        self._n = 0
    def _link_after(self, p, node):
        node.prev, node.next = p, p.next
        p.next.prev = node; p.next = node; self._n += 1
        return node
    def append(self, x): return self._link_after(self.tail.prev, DNode(x))
    def appendleft(self, x): return self._link_after(self.head, DNode(x))
    def unlink(self, node):                        # O(1) given the node
        node.prev.next, node.next.prev = node.next, node.prev; self._n -= 1
        return node.val
    def pop(self):
        if not self._n: raise IndexError("pop from empty list")
        return self.unlink(self.tail.prev)
    def popleft(self):
        if not self._n: raise IndexError("pop from empty list")
        return self.unlink(self.head.next)
    def __iter__(self):
        cur = self.head.next
        while cur is not self.tail:
            yield cur.val; cur = cur.next
    def __len__(self): return self._n

s = SinglyLinkedList([1, 2, 3, 4, 5])
s.reverse(); print(list(s), s.middle(), s.remove(3), s.remove(9), list(s), len(s))
print(SinglyLinkedList().middle(), SinglyLinkedList([7]).middle(), SinglyLinkedList([1, 2, 3, 4]).middle())

rng = random.Random(3)
dl, ref = DoublyLinkedList(), deque()
for _ in range(20000):
    op = rng.choice(["append", "appendleft", "pop", "popleft"])
    if op.startswith("pop"):
        if ref:
            assert getattr(dl, op)() == getattr(ref, op)()
    else:
        x = rng.randint(0, 9); getattr(dl, op)(x); getattr(ref, op)(x)
    assert len(dl) == len(ref)
assert list(dl) == list(ref)
print("20,000 random operations match collections.deque")
''', caption="For an even-length list the fast/slow loop stops at the second of the two middle nodes (3 in [1, 2, 3, 4]). Starting fast one node ahead gives the first; say which one you return.")

STACKQ = code("stacks_and_queues.py", '''
import random, time
from collections import deque

class Stack:
    def __init__(self): self._a = []
    def push(self, x): self._a.append(x)          # O(1) amortised at the end of a list
    def pop(self):
        if not self._a: raise IndexError("pop from empty stack")
        return self._a.pop()
    def peek(self): return self._a[-1] if self._a else None
    def __len__(self): return len(self._a)

class TwoStackQueue:
    """Enqueue onto `inbox`; dequeue from `outbox`, refilling it only when empty.
    Each item moves between stacks once, so dequeue is O(1) amortised."""
    def __init__(self): self.inbox, self.outbox = [], []
    def enqueue(self, x): self.inbox.append(x)
    def dequeue(self):
        if not self.outbox:
            while self.inbox:
                self.outbox.append(self.inbox.pop())
        if not self.outbox: raise IndexError("dequeue from empty queue")
        return self.outbox.pop()
    def __len__(self): return len(self.inbox) + len(self.outbox)

class CircularQueue:
    def __init__(self, capacity):
        self._a, self._head, self._n = [None] * capacity, 0, 0
    def enqueue(self, x):
        if self._n == len(self._a): raise OverflowError("queue is full")
        self._a[(self._head + self._n) % len(self._a)] = x; self._n += 1
    def dequeue(self):
        if not self._n: raise IndexError("dequeue from empty queue")
        x = self._a[self._head]; self._a[self._head] = None
        self._head = (self._head + 1) % len(self._a); self._n -= 1
        return x
    def __len__(self): return self._n

rng = random.Random(5)
for Q in (TwoStackQueue, lambda: CircularQueue(8)):
    q, ref = Q(), deque()
    for _ in range(20000):
        if rng.random() < 0.55 and len(ref) < 8:
            x = rng.randint(0, 99); q.enqueue(x); ref.append(x)
        elif ref:
            assert q.dequeue() == ref.popleft()
    print(type(q).__name__, "matches deque over 20,000 operations")

s = Stack(); [s.push(c) for c in "abc"]; print(s.pop(), s.peek(), len(s))
for name, make, put, take in [("list.pop(0)", list, list.append, lambda q: q.pop(0)),
                              ("deque.popleft", deque, deque.append, deque.popleft)]:
    q = make(range(100_000)); t = time.perf_counter()
    while q:
        take(q)
    print(f"{name:14} drained 100,000 items in {(time.perf_counter() - t) * 1e3:7.1f} ms")
''', caption="list.pop(0) shifts every remaining element left, so draining n items is O(n²). deque is a doubly linked list of blocks with O(1) operations at both ends; use it for any queue.")

DRILLS = [
    DRILL("B1", "Detect a cycle in a linked list in O(1) space", "intermediate", [
        HINTS("Move one pointer one step and another two steps. If there is a cycle they meet; if not, the fast one hits None."),
        DISCLOSE("**Solution**", code("has_cycle.py", '''
class Node:
    def __init__(self, v, nxt=None): self.val, self.next = v, nxt

def has_cycle(head):
    slow = fast = head
    while fast and fast.next:
        slow, fast = slow.next, fast.next.next
        if slow is fast:
            return True
    return False

a = Node(1, Node(2, Node(3, Node(4))))
print(has_cycle(a), has_cycle(None))
a.next.next.next.next = a.next          # 4 -> 2 makes a cycle
print(has_cycle(a))
'''), P("Compare nodes with `is`, not values: two different nodes may hold equal values. Inside the cycle the fast pointer closes the gap by one node per step, so they meet within one lap.")),
    ]),
    DRILL("B2", "Min stack: push, pop and get_min, all O(1)", "intermediate", [
        HINTS("Store, with each item, the minimum of the stack at the time it was pushed."),
        DISCLOSE("**Solution**", code("min_stack.py", '''
class MinStack:
    def __init__(self): self._a = []                 # (value, min so far)
    def push(self, x): self._a.append((x, min(x, self._a[-1][1]) if self._a else x))
    def pop(self): return self._a.pop()[0]
    def get_min(self): return self._a[-1][1]

s = MinStack()
for x in (5, 3, 7, 3, 1): s.push(x)
out = []
while s._a:
    out.append((s.get_min(), s.pop()))
print(out)
'''), P("Each entry remembers the minimum below it, so popping restores the previous minimum automatically. Duplicates of the minimum (the two 3s) need no special handling.")),
    ]),
    DRILL("B3", "Merge two sorted linked lists", "beginner", [
        HINTS("A dummy head node avoids special-casing the first element; attach the smaller head each step."),
        DISCLOSE("**Solution**", code("merge_lists.py", '''
class Node:
    def __init__(self, v, nxt=None): self.val, self.next = v, nxt
def build(xs):
    head = None
    for x in reversed(xs): head = Node(x, head)
    return head
def to_list(n):
    out = []
    while n: out.append(n.val); n = n.next
    return out

def merge(a, b):
    tail = dummy = Node(None)
    while a and b:
        if a.val <= b.val: tail.next, a = a, a.next
        else: tail.next, b = b, b.next
        tail = tail.next
    tail.next = a or b                     # attach whatever remains
    return dummy.next

print(to_list(merge(build([1, 4, 6]), build([2, 3, 7, 9]))), to_list(merge(None, build([1]))))
'''), P("O(m + n) time and O(1) extra space: nodes are relinked, not copied.")),
    ]),
]

EX_SOL = solution("deque_ring.py", '''
import random
from collections import deque

class RingDeque:
    """A growable deque on a circular buffer: O(1) amortised at both ends, O(1) indexing."""
    def __init__(self, cap=4):
        self._a, self._h, self._n = [None] * cap, 0, 0

    def _grow(self):
        old, cap = self._a, len(self._a)
        self._a = [old[(self._h + k) % cap] for k in range(self._n)] + [None] * cap   # unwrap
        self._h = 0

    def append(self, x):
        if self._n == len(self._a): self._grow()
        self._a[(self._h + self._n) % len(self._a)] = x; self._n += 1

    def appendleft(self, x):
        if self._n == len(self._a): self._grow()
        self._h = (self._h - 1) % len(self._a); self._a[self._h] = x; self._n += 1

    def pop(self):
        if not self._n: raise IndexError("pop from an empty deque")
        self._n -= 1; i = (self._h + self._n) % len(self._a)
        x, self._a[i] = self._a[i], None
        return x

    def popleft(self):
        if not self._n: raise IndexError("pop from an empty deque")
        x, self._a[self._h] = self._a[self._h], None
        self._h = (self._h + 1) % len(self._a); self._n -= 1
        return x

    def __getitem__(self, i):
        if i < 0: i += self._n
        if not 0 <= i < self._n: raise IndexError("deque index out of range")
        return self._a[(self._h + i) % len(self._a)]

    def __len__(self): return self._n

rng = random.Random(9)
r, ref = RingDeque(), deque()
for step in range(50000):
    op = rng.choice(["append", "appendleft", "pop", "popleft", "index"])
    if op == "index":
        if ref:
            i = rng.randrange(-len(ref), len(ref)); assert r[i] == ref[i]
    elif op.startswith("pop"):
        if ref: assert getattr(r, op)() == getattr(ref, op)()
        else:
            try: getattr(r, op)(); raise AssertionError("no error")
            except IndexError: pass
    else:
        x = step; getattr(r, op)(x); getattr(ref, op)(x)
    assert len(r) == len(ref)
print("50,000 random operations, including indexing and empty pops, match deque; capacity", len(r._a))
''', [
    P("**Layout.** The items live at indices h, h + 1, … modulo the capacity. appendleft moves h back by one (modulo), append writes at (h + n) % cap, so both ends are O(1) and nothing ever shifts."),
    P("**Growth.** When full, copy the items in logical order into an array twice as large and reset h to 0 (\"unwrapping\"). That is O(n), but happens after n cheap operations, so the cost is O(1) amortised, the same argument as the dynamic array."),
    P("**Testing.** 50,000 random operations against collections.deque, including negative indexing and popping from empty, which must raise IndexError just as deque does."),
])

lesson = {
    "id": "a2.1",
    "lede": "Building a data structure yourself is the fastest way to understand what the built-in one costs. This lesson implements **a dynamic array (with its growth measured), singly and doubly linked lists, a stack, a queue from two stacks, and a circular queue**. Every one is checked against Python's own list or deque on tens of thousands of random operations, and two traces show the pointer moves step by step.",
    "objectives": [
        "Implement a dynamic array and explain, with a measurement, why append is O(1) amortised",
        "Insert, delete, reverse and find the middle of a linked list, using dummy nodes to remove special cases",
        "Build stacks and queues, including a queue from two stacks and a circular buffer",
        "Test a hand-written structure against a built-in with random operation sequences",
        "Choose between list, deque and a linked list from their costs",
    ],
    "prerequisites": ["a1.6"],
    "blocks": [
        H2("01", "array", "Dynamic array", "How list.append stays O(1)"),
        P("A Python list is an array of references with spare capacity. Appending into spare capacity is O(1); when it runs out, the list allocates a bigger block and copies everything, O(n). Growing by a constant factor makes the copies rare enough that their total is proportional to n."),
        DYNARRAY,

        H2("02", "linked", "Linked lists", "Nodes, pointers and sentinels"),
        P("A linked list stores each item in its own node with a reference to the next. Inserting or removing at a known node is O(1) because nothing shifts; finding a node is O(n) because there is no indexing. A doubly linked list adds a prev reference, so a node can unlink itself without searching for its predecessor."),
        T_REV,
        LINKED,
        CALLOUT("trap", "Losing the rest of the list",
                "Writing `cur.next = prev` before saving `cur.next` cuts the only reference to the remaining nodes: they are garbage-collected and the loop ends after one step. Save the next node first. The tuple assignment `cur.next, prev, cur = prev, cur, cur.next` is safe because the right side is evaluated in full before any assignment."),

        H2("03", "stackqueue", "Stacks and queues", "LIFO, FIFO and the ring buffer"),
        T_RING,
        STACKQ,
        TABLE(["Operation", "list", "deque", "linked list (own)", "ring buffer"], [
            ["push / pop at the end", "O(1) amortised", "O(1)", "O(1) with a tail", "O(1)"],
            ["push / pop at the front", "O(n)", "O(1)", "O(1)", "O(1)"],
            ["index i", "O(1)", "O(n) toward the middle", "O(n)", "O(1)"],
            ["insert in the middle", "O(n)", "O(n)", "O(1) at a known node", "O(n)"],
            ["memory per item", "8-byte reference", "about 8 bytes in blocks", "a whole node object", "8-byte reference"],
        ], caption="A hand-written linked list in Python is rarely faster than list or deque: each node is a full object, and following pointers misses the CPU cache. Its real use is O(1) unlinking at a node you already hold, as in an LRU cache (a2.2)."),

        H2("04", "practice", "Practice", "Three more with graded hints"),
        *DRILLS,

        {"t": "exercise", "kind": "Build", "title": "A growable double-ended queue on a ring buffer", "difficulty": "advanced", "minutes": 45,
         "body": [P("Implement RingDeque with append, appendleft, pop, popleft, len and indexing (including negative indices), all O(1) or O(1) amortised, on a single Python list used as a circular buffer that doubles when full.")],
         "requirements": [
             "Store items at (head + k) % capacity, so neither end ever shifts",
             "Grow by copying in logical order into a list twice the size",
             "Raise IndexError on pops from an empty deque and on bad indices",
             "Check against collections.deque on at least 50,000 random operations",
         ],
         "hint": "appendleft is `head = (head - 1) % cap` then write at head.",
         "solution": EX_SOL},

        CALLOUT("scenario", "A job queue that slowed down as it grew",
                "**Symptom.** A worker processed tasks from a list with `tasks.pop(0)`. At a few hundred tasks nobody noticed; after a backlog of 200,000 built up, draining it took minutes and CPU was pinned.",
                "**Mechanism.** pop(0) shifts every remaining reference left, so draining n tasks costs about n²/2 moves: 2 × 10¹⁰ here. The measurement in this lesson shows the same effect at 100,000 items.",
                "**Fix.** `collections.deque` with popleft, a one-line change, and a benchmark in the test suite that fails if draining 100,000 items takes more than a fixed budget, so an accidental return to list.pop(0) is caught."),
    ],
    "takeaways": [
        "Grow arrays by a **constant factor**: total copying stays under 2n, so append is O(1) **amortised**.",
        "Shrink at **one quarter** full, not half, so alternating push and pop cannot thrash.",
        "Linked lists give O(1) insert and delete **at a node you hold**, and O(n) search.",
        "**Dummy and sentinel nodes** remove the special cases for the head and tail.",
        "**Save next before relinking**; reverse with prev, cur and next.",
        "Fast and slow pointers find the **middle** and detect **cycles** in O(1) space.",
        "Use **deque** for queues: list.pop(0) is O(n).",
        "Test every hand-built structure against a built-in on **random operation sequences**.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "A dynamic array doubles when full. Roughly how many element copies does growth cause over n appends?",
         "options": ["About n log n", "Fewer than 2n", "About n²/2", "Exactly n"], "answer": 1,
         "why": "Copies happen at sizes 1, 2, 4, …, up to n, which sum to less than 2n. The measurement in this lesson shows between 1 and 2 copies per append at every n: about 1 just after a doubling, nearer 2 just before the next."},
        {"stem": "Why does the two-stack queue have O(1) amortised dequeue?",
         "options": ["Python lists can pop in O(1) from both ends", "Each item moves to the outbox at most once", "The outbox is always kept in sorted order", "The whole inbox is copied in O(1) time"], "answer": 1,
         "why": "A refill may move many items, but each item is pushed and popped at most twice in total over its life, so n operations cost O(n) overall."},
        {"stem": "In a circular queue of capacity 5 with head = 3 and size = 4, where does the next enqueue write?",
         "options": ["Index 7", "Index 2", "Index 4", "Index 0"], "answer": 1,
         "why": "(head + size) % capacity = (3 + 4) % 5 = 2. The tail has wrapped round to the front of the array."},
        {"stem": "For the list 1 → 2 → 3 → 4, the fast/slow loop in this lesson returns which middle?",
         "options": ["2", "3", "2.5", "None"], "answer": 1,
         "why": "slow moves to 2 then 3 while fast moves to 3 then past the end, so slow stops at the second middle node, 3."},
    ]},
    "interview": {"title": "In an interview", "sub": "Implementation rounds check invariants and edge cases more than syntax.", "questions": [
        {"level": "core", "q": "Reverse a linked list, iteratively and recursively. What are the costs?",
         "strong": "Iterative O(1) space; recursive O(n) stack, and a RecursionError risk in Python.",
         "answer": [P("Iterative: prev, cur, save next, flip, advance; O(n) time, O(1) space. Recursive: reverse the rest, then set head.next.next = head and head.next = None; O(n) time but O(n) call stack, which in Python fails at about 1,000 nodes by default. Prefer the loop.")]},
        {"level": "core", "q": "Why is list.append O(1) if the list sometimes has to copy everything?",
         "strong": "Amortised analysis over geometric growth.",
         "answer": [P("The capacity grows by a constant factor, so copies of sizes c, c·r, c·r², … up to n sum to O(n) in total. Spread over n appends that is O(1) per append on average, even though a single append can be O(n). That is what \"amortised\" means: a bound on the total, not on each operation.")]},
        {"level": "advanced", "q": "Design a queue that supports enqueue, dequeue and get_max, all O(1) amortised.",
         "strong": "A monotonic deque of candidates alongside the data.",
         "answer": [P("Keep the items in a normal deque and a second deque of candidates in decreasing order. On enqueue, pop smaller values off the back of the candidates first. On dequeue, if the departing item equals the front candidate, pop it too. The front candidate is the maximum. Each value enters and leaves the candidates once, so it is O(1) amortised: the same idea as the sliding-window maximum.")]},
    ]},
}

emit(lesson, "courses/practice/lessons/academy/02_build/a2.1.js", "Linear Structures")
