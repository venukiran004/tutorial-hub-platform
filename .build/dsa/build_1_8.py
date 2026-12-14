"""Lesson 1.8 — Hash Tables from the Inside."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lessonkit import (CALLOUT, H2, P, TABLE, TRACE, VIZ, code, emit, solution)

M = 8
EMPTY, TOMB = "", "†"


def probe_frames():
    """Linear probing on 8 slots with h(k) = k mod 8: inserts, a lookup, a delete, a lookup past a tombstone, a reinsert."""
    t = [EMPTY] * M
    fr = []

    def f(tone=None, ptr=None, note="", vars_=""):
        d = {"cells": list(t), "note": note}
        if tone:
            d["tone"] = tone
        if ptr is not None:
            d["ptr"] = {"probe": ptr}
        if vars_:
            d["vars"] = vars_
        return d

    fr.append(f(note="Eight empty slots. The hash is h(k) = k mod 8, so a key's **home slot** is its remainder. On a collision, linear probing tries the next slot, then the next, wrapping round at the end."))
    for k in (12, 20, 5, 28, 13, 7):
        i = k % M
        tried = []
        while t[i] not in (EMPTY,):
            tried.append(i)
            i = (i + 1) % M
        t[i] = k
        if tried:
            note = f"insert {k}: home slot {k % M} ({k} mod 8), but slot{'s' if len(tried) > 1 else ''} {', '.join(map(str, tried))} {'are' if len(tried) > 1 else 'is'} taken, so it lands in slot {i}" + (", after wrapping past the end." if i < k % M else ".")
            fr.append(f({"crit": tried, "good": [i]}, i, note, f"probes = {len(tried) + 1}"))
        else:
            fr.append(f({"good": [i]}, i, f"insert {k}: home slot {i} is empty, so it goes straight in.", "probes = 1"))
    fr.append(f(note="Six keys in eight slots: load factor α = 6/8 = 0.75. Keys that collided now sit in one long **cluster**, slots 4 to 1 with a wrap. Any key whose home is in the cluster must walk to its end, which makes the cluster longer still. (A real table would have grown at 2/3 full; this one stays small to show the effect.)", vars_="α = 0.75"))
    # lookup 28
    seen = []
    i = 28 % M
    while t[i] != 28:
        seen.append(i); i = (i + 1) % M
    fr.append(f({"dim": seen, "good": [i]}, i, f"lookup 28: start at its home, slot 4, and compare keys: 12, 20 and 5 are not 28. Slot 7 holds 28. A lookup follows exactly the path the insert took.", f"probes = {len(seen) + 1}"))
    # delete 20
    j = t.index(20)
    t[j] = TOMB
    fr.append(f({"warn": [j]}, j, f"delete 20 (slot {j}). Emptying the slot would be wrong: 5, 28 and 13 all probed **past** slot {j} on their way in, and a lookup for them would stop at an empty slot and report them missing. So the slot gets a **tombstone** (†): deleted, but not empty.", "tombstones = 1"))
    seen = []
    i = 13 % M
    while t[i] != 13:
        seen.append(i); i = (i + 1) % M
    fr.append(f({"dim": [s for s in seen if t[s] != TOMB], "warn": [j], "good": [i]}, i, f"lookup 13: home slot 5 holds a tombstone, so keep going: lookups skip tombstones and stop only at a key match or a truly empty slot. 5, 28 and then 13 in slot {i}.", f"probes = {len(seen) + 1}"))
    # insert 36: home 4
    seen = []
    i = 36 % M
    first_tomb = None
    while t[i] != EMPTY:
        if t[i] == TOMB and first_tomb is None:
            first_tomb = i
        seen.append(i); i = (i + 1) % M
    fr.append(f({"dim": [s for s in seen if s != first_tomb], "warn": [first_tomb], "accent": [i]}, i, f"insert 36: home slot 4. The tombstone in slot {first_tomb} is a free place, but 36 might already be stored further along, so the probe continues to the first empty slot, {i}, to be sure it is absent.", f"probes = {len(seen) + 1}"))
    t[first_tomb] = 36
    fr.append(f({"good": [first_tomb]}, first_tomb, f"36 is absent, so it goes into the first tombstone it passed, slot {first_tomb}, which reuses the space and keeps the probe path short. Tombstones are cleared for good only when the table is rebuilt on a resize.", "tombstones = 0"))
    return fr


HASHES = code("hashes.py — what Python's hash() promises, and what it does not", '''
import os, subprocess, sys

print("hash(42) =", hash(42), "  hash(-1) =", hash(-1), "  hash(-2) =", hash(-2))
print("hash(2**61 - 1) =", hash(2**61 - 1), "  (ints hash modulo the prime 2**61 - 1)")
print("hash(1) == hash(1.0) == hash(True):", hash(1) == hash(1.0) == hash(True))
d = {1: "int"}; d[1.0] = "float"; d[True] = "bool"
print("so one key, not three:", d)

# str hashes are salted per process, unless PYTHONHASHSEED fixes the salt
run = lambda env: subprocess.run([sys.executable, "-c", "print(hash('abc'))"],
                                 capture_output=True, text=True, env=env).stdout.strip()
plain = {k: v for k, v in os.environ.items() if k != "PYTHONHASHSEED"}
print("hash('abc') in two fresh processes differ:", run(plain) != run(plain))
print("with PYTHONHASHSEED=0 they agree:      ", run({**plain, "PYTHONHASHSEED": "0"}) == run({**plain, "PYTHONHASHSEED": "0"}))

try:
    {[1, 2]: "x"}
except TypeError as e:
    print("list as a key:", e)
print("tuple of hashables is fine:", {(1, 2): "x"}[(1, 2)])
''')

TABLES = code("tables.py — a chained table and an open-addressing table, both checked against dict", '''
import random

class ChainedMap:
    """Separate chaining: each bucket holds a list of [key, value] pairs."""
    def __init__(self, cap=8):
        self.buckets = [[] for _ in range(cap)]
        self.n = 0

    def _bucket(self, key):
        return self.buckets[hash(key) % len(self.buckets)]

    def get(self, key, default=None):
        for k, v in self._bucket(key):
            if k == key:
                return v
        return default

    def put(self, key, value):
        b = self._bucket(key)
        for pair in b:
            if pair[0] == key:
                pair[1] = value
                return
        b.append([key, value]); self.n += 1
        if self.n > len(self.buckets):                    # keep alpha = n / buckets <= 1
            self._resize(2 * len(self.buckets))

    def delete(self, key):
        b = self._bucket(key)
        for i, (k, _) in enumerate(b):
            if k == key:
                b[i] = b[-1]; b.pop(); self.n -= 1       # order inside a bucket does not matter
                return True
        return False

    def _resize(self, cap):
        old = [p for b in self.buckets for p in b]
        self.buckets = [[] for _ in range(cap)]
        for k, v in old:
            self._bucket(k).append([k, v])

EMPTY, TOMB = object(), object()                          # sentinels no real key can equal

class LinearMap:
    """Open addressing with linear probing and tombstones; grows at 2/3 full."""
    def __init__(self, cap=8):
        self.keys = [EMPTY] * cap
        self.vals = [None] * cap
        self.n = 0                                        # live keys
        self.used = 0                                     # live keys + tombstones

    def _find(self, key):
        """Return (slot holding key or None, first reusable slot on the path)."""
        m, i = len(self.keys), hash(key) % len(self.keys)
        free = None
        while True:
            k = self.keys[i]
            if k is EMPTY:
                return None, (i if free is None else free)
            if k is TOMB:
                if free is None:
                    free = i
            elif k == key:
                return i, None
            i = (i + 1) % m

    def get(self, key, default=None):
        i, _ = self._find(key)
        return default if i is None else self.vals[i]

    def put(self, key, value):
        i, free = self._find(key)
        if i is not None:
            self.vals[i] = value
            return
        if self.keys[free] is EMPTY:
            self.used += 1                                # a tombstone reused does not add to used
        self.keys[free], self.vals[free] = key, value
        self.n += 1
        if 3 * self.used >= 2 * len(self.keys):           # load (counting tombstones) reached 2/3
            self._resize(4 * self.n if self.n else 8)

    def delete(self, key):
        i, _ = self._find(key)
        if i is None:
            return False
        self.keys[i], self.vals[i] = TOMB, None
        self.n -= 1
        return True

    def _resize(self, cap):
        old = [(k, v) for k, v in zip(self.keys, self.vals) if k is not EMPTY and k is not TOMB]
        size = 8
        while size < cap:
            size *= 2
        self.keys, self.vals = [EMPTY] * size, [None] * size
        self.n = self.used = 0
        for k, v in old:
            self.put(k, v)

random.seed(1)
for Map in (ChainedMap, LinearMap):
    for trial in range(200):
        ours, ref = Map(), {}
        for _ in range(600):
            k = random.randint(0, 120)                    # a small key space forces updates and deletes
            r = random.random()
            if r < 0.5:
                v = random.random(); ours.put(k, v); ref[k] = v
            elif r < 0.75:
                assert ours.delete(k) == (ref.pop(k, None) is not None)
            else:
                assert ours.get(k) == ref.get(k)
        assert all(ours.get(k) == v for k, v in ref.items())
    print(f"{Map.__name__:<11} 200 random runs of 600 puts, deletes and gets agree with dict")
''')

PROBES = code("probes.py — probe counts against load factor, measured and predicted", '''
import random

def linear_probe_stats(m, alpha, trials=4000):
    """Fill m slots to load alpha with random keys; return average probes for hits and misses."""
    table = [None] * m
    keys = []
    for _ in range(int(alpha * m)):
        k = random.getrandbits(62)
        i = k % m
        while table[i] is not None:
            i = (i + 1) % m
        table[i] = k; keys.append(k)
    def probes(k):
        i, c = k % m, 1
        while table[i] is not None and table[i] != k:
            i, c = (i + 1) % m, c + 1
        return c
    hit = sum(probes(random.choice(keys)) for _ in range(trials)) / trials
    miss = sum(probes(random.getrandbits(62)) for _ in range(trials)) / trials
    return hit, miss

def chain_stats(m, alpha, trials=4000):
    buckets = [[] for _ in range(m)]
    keys = [random.getrandbits(62) for _ in range(int(alpha * m))]
    for k in keys:
        buckets[k % m].append(k)
    hit = sum(buckets[k % m].index(k) + 1 for k in random.sample(keys, trials)) / trials
    miss = sum(len(buckets[random.getrandbits(62) % m]) for _ in range(trials)) / trials
    return hit, miss

random.seed(2)
m = 1 << 14
print(f"{'alpha':>6} | {'linear hit':>10} {'theory':>7} | {'linear miss':>11} {'theory':>7} | {'chain hit':>9} {'chain miss':>10}")
for a in (0.25, 0.5, 2 / 3, 0.8, 0.9, 0.95):
    lh, lm = linear_probe_stats(m, a)
    ch, cm = chain_stats(m, a)
    th, tm = (1 + 1 / (1 - a)) / 2, (1 + 1 / (1 - a) ** 2) / 2
    print(f"{a:>6.2f} | {lh:>10.2f} {th:>7.2f} | {lm:>11.2f} {tm:>7.2f} | {ch:>9.2f} {cm:>10.2f}")
''')

RESIZE = code("resize.py — watch a real dict grow", '''
import sys, time

d, last = {}, sys.getsizeof({})
print(f"empty dict: {last} bytes")
for i in range(1, 200_000):
    d[i] = None
    size = sys.getsizeof(d)
    if size != last:
        print(f"grew when inserting key number {i:>7,}: {last:>9,} -> {size:>9,} bytes")
        last = size

for n in (100_000, 1_000_000, 4_000_000):
    t = time.perf_counter()
    d = {}
    for i in range(n):
        d[i] = i
    dt = time.perf_counter() - t
    print(f"{n:>9,} inserts: {dt / n * 1e9:5.0f} ns each on average")
''')

WORST = code("worst.py — one bad __hash__ turns a dict into a list", '''
import time

class PointXor:
    """A plausible-looking hash that sends every point (i, i) to 0."""
    __slots__ = ("x", "y")
    def __init__(self, x, y): self.x, self.y = x, y
    def __eq__(self, o): return self.x == o.x and self.y == o.y
    def __hash__(self): return self.x ^ self.y

class PointTuple(PointXor):
    __slots__ = ()
    def __hash__(self): return hash((self.x, self.y))

for Point in (PointXor, PointTuple):
    for n in (1_000, 2_000, 4_000):
        pts = [Point(i, i) for i in range(n)]            # the diagonal of a grid
        t = time.perf_counter()
        s = set(pts)
        dt = time.perf_counter() - t
        print(f"{Point.__name__:<10} n = {n:>5,}: build set {dt * 1000:8.2f} ms   distinct hashes: {len({hash(p) for p in pts}):,}")
''')

MUTABLE = code("mutable_key.py — a key that changes after it goes in", '''
from dataclasses import dataclass

@dataclass(eq=True)
class Cart:
    items: list
    def __hash__(self):
        return hash(tuple(self.items))                    # hashes the contents, which can change

c = Cart(["tea"])
owners = {c: "alice"}
c.items.append("milk")                                    # mutate the key in place
print("c in owners:", c in owners)
print("but it is still stored:", list(owners.values()))
print("searching every key finds it:", any(k is c for k in owners))

@dataclass(frozen=True)
class FrozenCart:
    items: tuple
f = FrozenCart(("tea",))
try:
    f.items = ("tea", "milk")
except Exception as e:
    print("frozen dataclass refuses:", type(e).__name__)
''')

SHIFT_SOL = solution("backshift.py", '''
import random

EMPTY, TOMB = object(), object()

class TombMap:
    """Baseline: linear probing with tombstones and no rebuild (the leak)."""
    def __init__(self, cap):
        self.k = [EMPTY] * cap
        self.v = [None] * cap
    def _slot(self, key):
        m = len(self.k); i = hash(key) % m; free = None; probes = 1
        while self.k[i] is not EMPTY:
            if self.k[i] is TOMB:
                free = i if free is None else free
            elif self.k[i] == key:
                return i, None, probes
            i = (i + 1) % m; probes += 1
        return None, (i if free is None else free), probes
    def put(self, key, val):
        i, free, _ = self._slot(key)
        if i is None:
            i = free
        self.k[i], self.v[i] = key, val
    def get(self, key):
        i, _, p = self._slot(key)
        return (None if i is None else self.v[i]), p
    def delete(self, key):
        i, _, _ = self._slot(key)
        if i is not None:
            self.k[i], self.v[i] = TOMB, None

class ShiftMap:
    """Linear probing with backward-shift deletion: no tombstones at all."""
    def __init__(self, cap=8):
        self.k = [EMPTY] * cap
        self.v = [None] * cap
        self.n = 0
    def _slot(self, key):
        m = len(self.k); i = hash(key) % m; probes = 1
        while self.k[i] is not EMPTY:
            if self.k[i] == key:
                return i, probes
            i = (i + 1) % m; probes += 1
        return None, probes
    def put(self, key, val):
        if 3 * (self.n + 1) > 2 * len(self.k):
            self._grow()
        m = len(self.k); i = hash(key) % m
        while self.k[i] is not EMPTY and self.k[i] != key:
            i = (i + 1) % m
        if self.k[i] is EMPTY:
            self.n += 1
        self.k[i], self.v[i] = key, val
    def get(self, key):
        i, p = self._slot(key)
        return (None if i is None else self.v[i]), p
    def delete(self, key):
        i, _ = self._slot(key)
        if i is None:
            return False
        m = len(self.k)
        j = i
        while True:                                       # i is the hole; scan the rest of the cluster
            j = (j + 1) % m
            if self.k[j] is EMPTY:
                break
            home = hash(self.k[j]) % m
            # the entry at j may move back into the hole only if the hole is on its probe path,
            # that is, cyclically between its home and j
            if (j - home) % m >= (j - i) % m:
                self.k[i], self.v[i] = self.k[j], self.v[j]
                i = j
        self.k[i], self.v[i] = EMPTY, None
        self.n -= 1
        return True
    def _grow(self):
        old = [(k, v) for k, v in zip(self.k, self.v) if k is not EMPTY]
        self.k, self.v, self.n = [EMPTY] * (2 * len(self.k)), [None] * (2 * len(self.k)), 0
        for k, v in old:
            self.put(k, v)

random.seed(5)
for _ in range(300):
    ours, ref = ShiftMap(), {}
    for _ in range(500):
        k = random.randint(0, 60); r = random.random()
        if r < 0.5:
            ours.put(k, r); ref[k] = r
        elif r < 0.8:
            assert ours.delete(k) == (ref.pop(k, None) is not None)
        else:
            assert ours.get(k)[0] == ref.get(k)
    assert all(ours.get(k)[0] == v for k, v in ref.items())
    assert ours.n == len(ref) and not any(x is TOMB for x in ours.k)
print("300 random runs agree with dict, and no table ever holds a tombstone")

# churn: keep 4,000 live keys in 8,192 slots, replacing one key per step
cap, live = 8192, 4000
tomb, shift = TombMap(cap), ShiftMap(cap)
keys = random.sample(range(10**9), live)
for k in keys:
    tomb.put(k, 1); shift.put(k, 1)
fresh = iter(random.sample(range(10**9, 2 * 10**9), 200_000))
def miss_cost(m):
    return sum(m.get(next(fresh))[1] for _ in range(2000)) / 2000
print(f"{'churn steps':>11} | {'tombstones':>10} | {'miss probes, tombstones':>23} | {'miss probes, back-shift':>23}")
done = 0
for target in (0, 2_000, 8_000, 30_000):
    while done < target:
        i = random.randrange(live)
        tomb.delete(keys[i]); shift.delete(keys[i])
        keys[i] = next(fresh); tomb.put(keys[i], 1); shift.put(keys[i], 1)
        done += 1
    print(f"{target:>11,} | {sum(x is TOMB for x in tomb.k):>10,} | {miss_cost(tomb):>23.1f} | {miss_cost(shift):>23.1f}")
''', [
    P("When a key is removed from slot i, the entries after it in the same cluster may have probed *past* i on their way in. Instead of leaving a tombstone, walk forward through the cluster. An entry at j whose home slot is h may move back into the hole at i only if i lies on its probe path, that is, if i is cyclically between h and j. That is the test `(j − home) % m >= (j − i) % m`: the distance it already travelled is at least the distance back to the hole. Move it, and its old slot becomes the new hole. Stop at the first empty slot, which ends the cluster, and empty the final hole."),
    P("The test is the whole difficulty. Moving every later entry back by one is wrong: an entry whose home is after the hole would land before its home slot, where no lookup ever starts. The random test against dict, with a small key space so the same keys are deleted and reinserted constantly, catches that mistake within a few runs."),
    P("The churn table shows why it matters. With tombstones and no rebuild, every delete leaves a marker, a reinsert reuses only a tombstone on its own path, and the markers spread until misses walk hundreds of slots: the table is half empty of live keys but has almost no truly empty slots. Backward shift keeps the miss cost where the load factor says it should be. Real tables with tombstones avoid this by counting them toward the load and rebuilding, which `LinearMap` in this lesson does; backward shift avoids the rebuild altogether, and it is what Rust's original Robin Hood map and many C++ flat maps use."),
])


def compact_svg():
    W, H = 640, 296
    tones = ["var(--accent)", "var(--good)", "var(--violet)"]
    st = lambda c: f'style="fill:{c};fill-opacity:.15;stroke:{c}"'
    s = [f'<svg viewBox="0 0 {W} {H}" width="100%" role="img" aria-label="CPython compact dict: a sparse index table pointing into a dense entries array">']
    s.append('<text x="20" y="22" class="s-label">indices: 8 slots, 1 byte each</text>')
    idx = [None, 2, None, 0, None, None, 1, None]
    for i, v in enumerate(idx):
        x = 20 + i * 52
        look = st(tones[v]) if v is not None else 'class="s-fill s-stroke"'
        s.append(f'<rect x="{x}" y="34" width="46" height="34" rx="5" {look} stroke-width="1.4"/>')
        s.append(f'<text x="{x + 23}" y="56" text-anchor="middle" class="s-mono">{"·" if v is None else v}</text>')
        s.append(f'<text x="{x + 23}" y="84" text-anchor="middle" class="s-sub">slot {i}</text>')
    s.append('<text x="446" y="48" class="s-sub">· = empty slot</text>')
    s.append('<text x="446" y="64" class="s-sub">a number = a row of the</text>')
    s.append('<text x="446" y="80" class="s-sub">entries array (same colour)</text>')
    s.append('<text x="20" y="124" class="s-label">entries: dense, in insertion order</text>')
    entries = [("hash('a')", "'a'", "1"), ("hash('b')", "'b'", "2"), ("hash('c')", "'c'", "3")]
    for e, (h, k, v) in enumerate(entries):
        y = 138 + e * 42
        s.append(f'<text x="22" y="{y + 22}" class="s-sub">row {e}</text>')
        for c, (txt, w) in enumerate(((h, 150), (k, 80), (v, 60))):
            x = 60 + [0, 156, 242][c]
            s.append(f'<rect x="{x}" y="{y}" width="{w}" height="34" rx="5" {st(tones[e])} stroke-width="1.3"/>')
            s.append(f'<text x="{x + w / 2}" y="{y + 22}" text-anchor="middle" class="s-mono">{txt}</text>')
    s.append('<text x="384" y="156" class="s-sub">each row: hash, key, value</text>')
    s.append('<text x="384" y="174" class="s-sub">iteration walks the rows in order,</text>')
    s.append('<text x="384" y="192" class="s-sub">which is why dicts keep insertion order</text>')
    s.append('<text x="20" y="286" class="s-sub">lookup: hash the key, probe the small index table, follow the number to a row, compare the key</text>')
    s.append("</svg>")
    return "\n".join(s)


lesson = {
    "id": "1.8",
    "lede": "Lesson 1.2 used dicts and sets as tools, and took O(1) lookup on trust. This lesson opens the box. A hash table turns a key into an array index with a hash function, and everything interesting is about what happens when two keys want the same index. You will build the two classic designs, **separate chaining** and **open addressing**, check both against dict, measure how probe counts climb with the load factor, watch a real dict resize, and then break one on purpose. The aim is to know exactly what \"O(1)\" assumes: a good hash, a bounded load factor, and keys that never change.",
    "objectives": [
        "Explain what a hash function must guarantee, and how Python hashes ints, strings and tuples",
        "Implement separate chaining and linear probing, including deletion with tombstones",
        "Relate probe counts to the load factor, and explain why tables resize at a fixed load",
        "Explain why dict operations are O(1) expected and amortised, and when they degrade to O(n)",
        "Write __hash__ and __eq__ correctly for your own key types, and avoid mutable keys",
    ],
    "prerequisites": ["1.2", "0.1"],
    "blocks": [
        H2("01", "hashing", "From a key to an index", "The one rule a hash must follow"),
        P("A hash table is an array of **m** slots plus a function that maps any key to a slot. Python splits that function in two: `hash(key)` turns the key into a large integer, and the table reduces it to a slot index, conceptually `hash(key) % m`. Then a lookup is one hash, one index, and one comparison, independent of how many keys are stored, provided that the keys spread evenly across the slots."),
        P("The rule a hash function **must** follow is one-way: **if a == b, then hash(a) == hash(b)**. Equal keys must land in the same place, or the table could store the same key twice and never find it again. The converse is not required: different keys may share a hash, which is a **collision**, and every table has a plan for them. What makes a hash *good* rather than merely legal is spread: unequal keys should collide about as often as random numbers would."),
        HASHES,
        P("Small ints hash to themselves (except −1, which CPython reserves as an error code, so it becomes −2), and larger ones wrap modulo the prime 2⁶¹ − 1. Because 1, 1.0 and True compare equal, the rule forces them to share a hash, so a dict treats them as **one key**: the first key object stays and the value is overwritten. String hashes are salted with a random value chosen when the process starts, so the same string hashes differently in two runs. That is deliberate, and section 05 explains why. Lists cannot be keys at all, because a key's hash must not change while it is in the table."),

        H2("02", "collisions", "Two ways to handle a collision", "Chaining and open addressing"),
        P("**Separate chaining** makes each slot a small list. Colliding keys share the list, and a lookup scans it. With n keys in m slots the average chain holds α = n/m keys, the **load factor**, so the cost is O(1 + α). Chaining tolerates α above 1 and makes deletion trivial, but every entry is a separate object reached through a pointer, which is slow for the CPU's cache. Java's HashMap and C++'s `std::unordered_map` chain."),
        P("**Open addressing** stores every key in the array itself. On a collision it **probes** a sequence of other slots until it finds a free one; a lookup follows the same sequence until it finds the key or an empty slot. **Linear probing** tries i, i + 1, i + 2, …, which is cache-friendly but forms clusters. α must stay below 1, and deletion needs care. Python's dict and set use open addressing."),
        TRACE("array", "Linear probing in eight slots: insert, look up, delete, reinsert",
              "Green is where a key lands or is found, red marks occupied slots an insert had to pass, grey marks slots a lookup compared and rejected, and amber is a tombstone. The `probes` count is the number of slots examined. Watch the cluster from slot 4 grow and wrap round: a key that collides lengthens the run that the next colliding key has to walk.",
              probe_frames(), width=420),
        CALLOUT("trap", "Deleting by emptying the slot loses other keys",
                "In open addressing, setting a deleted slot back to empty cuts every probe path that passed through it: a lookup stops at the gap and reports keys after it as missing, though they are still in the table. Either leave a **tombstone**, which lookups skip and inserts may reuse, or shift later entries back to close the gap (this lesson's exercise). Chaining has no such problem, because each key lives only in its own bucket."),
        TABLES,
        P("Both tables pass the same randomised check against dict, with a key space of 121 so the same keys are inserted, updated, deleted and reinserted many times. That churn is what exposes tombstone mistakes; a test that only inserts would pass a broken `delete`. Note the two resize rules: the chained table doubles its buckets when α passes 1, and the probing table rebuilds when live keys **plus tombstones** reach 2/3 of the slots, which also clears out the tombstones."),

        H2("03", "load", "Load factor decides everything", "Why tables resize long before they are full"),
        P("For linear probing with a uniform hash, Knuth's analysis gives the expected number of slots examined: about ½(1 + 1/(1 − α)) for a key that is present, and ½(1 + 1/(1 − α)²) for one that is absent. The squared term is the cost of clustering: as α approaches 1, a miss has to walk to the end of a long run. Chaining degrades gently, about 1 + α/2 for a hit and α for a miss."),
        {"t": "math", "tex": r"\text{hit} \approx \tfrac12\Bigl(1 + \tfrac{1}{1-\alpha}\Bigr) \qquad \text{miss} \approx \tfrac12\Bigl(1 + \tfrac{1}{(1-\alpha)^2}\Bigr)"},
        PROBES,
        P("Up to α = 0.8 the measurements track the formulas closely. Beyond that the formulas are limits for very large tables and single runs scatter around them, but the cliff is plain either way: at α = 2/3 a miss costs about 5 probes, at 0.9 it costs 40 to 50, and at 0.95 a couple of hundred. Chaining barely moves over the same range. This is why open-addressing tables resize while still a third empty: the memory spent on empty slots buys short probe sequences. CPython's dict resizes when it reaches 2/3 full."),
        RESIZE,
        P("The dict grows when an insert would take it past 2/3 of its slots: 8 slots hold 5 keys, so the 6th key triggers growth; 16 slots hold 10, so the 11th; 32 hold 21, so the 22nd; and from there the threshold doubles each time, as does the memory. Each jump is a full rebuild: every entry is rehashed into the new table. One unlucky insert therefore costs O(n). But rebuilds come at geometrically spaced sizes, so the total work over n inserts is O(n), and the average per insert stays flat as n grows by a factor of 40. This is the same **amortised** argument as for `list.append` in Lesson 0.1. Lookups never resize, so they are O(1) expected without any amortisation."),
        VIZ("How CPython lays out a dict",
            "Since Python 3.6 a dict is two arrays. The **indices** table is the hash table proper: it is sparse, kept at most 2/3 full, and each slot is only 1 byte while the table has at most 128 slots, wider as it grows. Each slot holds a position in the **entries** array, which stores hash, key and value densely (24 bytes per entry, or 16 since Python 3.11 when every key is a str, because a str caches its own hash), in the order they were inserted. Probing therefore touches the small table, empty slots cost one byte instead of 24, and iterating walks the dense array, which is why dicts remember insertion order (guaranteed since 3.7).",
            compact_svg()),
        P("CPython does not probe linearly. It computes the next slot as `j = (5·j + 1 + perturb) mod m` and shifts `perturb` right by 5 bits each step, so the high bits of the hash take part even though the slot index uses only the low bits. Sets use a few linear probes first, for cache locality, and then the same perturbation. The aim of both is to break up the clusters that pure linear probing builds."),

        H2("04", "worst", "When O(1) becomes O(n)", "A bad hash, a mutated key, an attacker"),
        P("Every bound so far assumed keys spread evenly. If n keys share one hash value, every insert compares against all the keys already in the collision chain, so building the table costs 1 + 2 + … + n = O(n²), and each lookup O(n). It takes only one plausible-looking `__hash__` to get there."),
        WORST,
        P("`x ^ y` looks reasonable, but it sends every point on the diagonal to 0, and doubling n quadruples the build time: the signature of O(n²). Hashing the tuple `(x, y)` mixes the fields properly and gives n distinct hashes and linear time. The rule for your own classes: **hash a tuple of exactly the fields that `__eq__` compares**, or let `@dataclass(frozen=True)` write both methods for you."),
        MUTABLE,
        P("The cart was stored under the hash of `('tea',)`. After the mutation, `c in owners` hashes `('tea', 'milk')`, probes a different slot, and finds nothing, although the entry is still there and a linear scan of the keys finds it. The table cannot detect this. That is why Python's mutable built-ins (list, dict, set) are unhashable, and why a key class should be immutable: a frozen dataclass, a tuple, or a NamedTuple."),
        CALLOUT("mental", "Hash flooding is a denial-of-service attack",
                "If an attacker can predict your hash function, they can send thousands of keys that all collide, for example as form fields or JSON object keys, and every request costs O(n²) to parse into a dict. In 2011 this was shown against most web platforms at once. Python's answer since 3.3 is to salt str and bytes hashes with a random per-process key, and since 3.4 to use SipHash, a keyed hash designed for exactly this. Never set PYTHONHASHSEED to a fixed value in production to make output reproducible; sort the keys instead."),
        TABLE(["Operation", "Expected", "Worst case", "Assumes"], [
            ["`d[k]`, `k in d`, `d.get(k)`", "O(1)", "O(n)", "a good hash, load factor bounded by the resize rule"],
            ["`d[k] = v` (new key)", "O(1) amortised", "O(n)", "plus an occasional O(n) resize, paid for by earlier inserts"],
            ["`del d[k]`", "O(1)", "O(n)", "leaves a dummy entry; the table never shrinks on delete"],
            ["iterate, `len`, `copy`", "O(n), O(1), O(n)", "same", "iteration walks the dense entries array"],
            ["`set & set`, `set - set`", "O(min(len)) and O(len(left))", "O(len · len)", "each element is a hash lookup in the other set"],
        ], caption="Python's own documentation (the TimeComplexity wiki) gives these same expected and worst-case figures. \"Expected\" is over the spread of hash values, not over your inputs: a single adversarial or degenerate key set can reach the worst case."),

        {"t": "exercise", "kind": "Challenge", "title": "Delete without tombstones", "difficulty": "advanced", "minutes": 35,
         "body": [P("Tombstones keep lookups correct, but in a table that sees constant deletes and inserts they accumulate, and unless they trigger a rebuild, misses slow down until the table is effectively full. Implement a linear-probing map whose `delete` leaves no tombstone: it closes the gap by moving later entries of the same cluster back. Then show the difference under churn.")],
         "requirements": [
             "put, get and delete, with the table growing at 2/3 full",
             "No tombstones: after any sequence of operations, every slot is a live key or empty",
             "Checked against dict on hundreds of random runs that delete and reinsert the same keys",
             "A churn measurement: miss cost for a tombstone table without rebuild against yours",
         ],
         "hint": "After emptying slot i, walk forward through the cluster. An entry at j may move into the hole only if the hole lies on its probe path from its home slot, cyclically between home and j. If it moves, j becomes the hole. Stop at the first empty slot.",
         "solution": SHIFT_SOL},

        CALLOUT("scenario", "Incident: the dict that became a list",
                "**Symptom.** After a refactor, a pricing service's p99 latency rose from 4 ms to 900 ms, but only for large customers. Profiles showed most of the time inside dict lookups, in the code that looked up a cached quote by `QuoteKey`.",
                "**Mechanism.** The refactor had added `__hash__` to `QuoteKey` by hand, returning `hash(self.customer_id)` to \"keep it fast\". `__eq__` still compared customer, product and region, so the code was legal, but every quote for one customer now collided. A large customer had 20,000 cached quotes in one probe chain, and each lookup compared keys one at a time. Small customers had short chains, which is why the averages looked fine.",
                "**Fix.** `@dataclass(frozen=True)` on `QuoteKey`, which generates `__hash__` from the same fields as `__eq__`. A regression test now asserts that 10,000 distinct keys for one customer give more than 9,900 distinct hashes, a check that takes a millisecond and would have caught the change in review."),
    ],
    "takeaways": [
        "A hash table maps a key to a slot with **hash(key) mod m**; lookups are one hash, one index and a few comparisons.",
        "The rule is **a == b implies hash(a) == hash(b)**. Collisions between unequal keys are allowed and expected.",
        "**Chaining** keeps a list per slot; **open addressing** probes other slots in the same array. Python uses open addressing.",
        "In open addressing, **delete with a tombstone** or by shifting entries back; never just empty the slot.",
        "The **load factor α = n/m** sets the cost. Linear-probing misses cost about ½(1 + 1/(1 − α)²): 5 probes at 2/3, 40 to 50 at 0.9.",
        "Tables **resize at a fixed load** (2/3 for dict); rebuilds are O(n) but geometric, so inserts are **O(1) amortised**.",
        "dict is **O(1) expected, O(n) worst case**. Expected means a good spread of hashes, not a promise for every input.",
        "A weak `__hash__` such as `x ^ y` can make building a set O(n²). **Hash a tuple of the fields `__eq__` compares.**",
        "**Never mutate a key** inside a dict or set: its hash changes and the entry becomes unreachable.",
        "String hashing is **salted per process** to stop hash-flooding attacks; do not rely on hash values between runs.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "Which property must every correct `__hash__` have?",
         "options": ["Objects that compare equal must have equal hashes",
                     "Objects with different values must always have different hashes",
                     "The hash must stay the same across separate runs of the program",
                     "The hash must be smaller than the number of slots in the table"], "answer": 0,
         "why": "Equal keys must hash equally, or the table could store one key twice. Unequal keys may collide, and inevitably do. Hashes need not be stable across runs (Python's str hashes are not), and the table reduces the hash to a slot index itself."},
        {"stem": "In a linear-probing table, why is a deleted slot marked with a tombstone instead of being emptied?",
         "options": ["Keys inserted later may have probed past it, and an empty slot would end their lookup",
                     "So the same key can be found again later, if it is reinserted into the table at some point",
                     "Because emptying a slot would force the whole table to be resized",
                     "Because Python cannot assign None into an element of a list"], "answer": 0,
         "why": "A lookup stops at the first empty slot. If the deleted slot sat on another key's probe path, emptying it hides that key. Reinsertion works either way, deletion never triggers a resize, and assigning None to a list element is perfectly legal."},
        {"stem": "A linear-probing table is 90% full. Roughly how many slots does a lookup for an absent key examine?",
         "options": ["About 50", "About 5.5", "About 10", "About 900, which is most of the slots"], "answer": 0,
         "why": "The estimate is ½(1 + 1/(1 − α)²) = ½(1 + 100) ≈ 50 at α = 0.9, close to the 38 measured in this lesson. About 5.5 is the cost for a key that is present, ½(1 + 1/(1 − α)); 10 is 1/(1 − α), what you would expect without clustering; 900 would mean scanning most of the table."},
        {"stem": "Why is inserting into a dict called O(1) amortised rather than O(1)?",
         "options": ["Occasional inserts trigger an O(n) resize, but the resizes are rare enough to average out",
                     "Because hashing a key takes time proportional to the number of keys already in the dict",
                     "Because inserts take O(log n) on average, which is close enough to constant",
                     "Because the first insert into an empty dict has to allocate the table, which is slower than every later insert"], "answer": 0,
         "why": "A resize rehashes every entry, but sizes grow geometrically, so the total resize work over n inserts is O(n): constant per insert on average. Hashing a key depends on the key, not on the dict's size; inserts are not O(log n); and the first insert is not the issue."},
    ]},
    "interview": {"title": "In an interview", "sub": "Say what O(1) assumes before you rely on it.", "questions": [
        {"level": "core", "q": "Design a hash map without using the built-in dict.",
         "strong": "A strong answer picks a collision strategy, handles update and delete, and resizes on load factor with an amortised argument.",
         "answer": [P("I keep an array of buckets and index it by `hash(key) % m`. The simplest correct design is separate chaining: each bucket is a list of key-value pairs, put updates an existing pair or appends one, get and delete scan the bucket. When n exceeds m, I double m and rehash everything; because resizes happen at geometrically growing sizes, puts are O(1) amortised and gets O(1) expected. If asked for open addressing, I use linear probing with tombstones for delete, count tombstones toward the load, and rebuild at 2/3 full. I would test it against dict with random puts, gets and deletes over a small key space.")]},
        {"level": "core", "q": "Is dict lookup really O(1)?",
         "strong": "A strong answer says expected O(1) with a good hash, worst case O(n), and names the ways the worst case happens.",
         "answer": [P("Expected O(1), worst case O(n). The expectation assumes hashes spread keys evenly and the load factor stays bounded, which CPython ensures by resizing at 2/3 full. It degrades when many keys share a hash: a poor custom `__hash__`, deliberately chosen colliding keys (hash flooding, which is why str hashing is salted with SipHash), or a mutated key. Inserts are additionally amortised, because an insert that triggers a resize costs O(n). In practice the constant is a few tens of nanoseconds, but hashing a long string key is O(length) the first time; str caches its hash after that.")]},
        {"level": "advanced", "q": "Your service shards data across cache servers with `hash(key) % N`. What happens when you add a server, and how would you fix it?",
         "strong": "A strong answer quantifies the remapping, explains consistent hashing with virtual nodes, and notes that Python's salted hash is unusable here.",
         "answer": [P("Changing N remaps almost every key: with `% N` going to `% (N + 1)`, only about 1/(N + 1) of keys keep their server, so the cache is effectively flushed. Consistent hashing fixes it: place servers at many points (virtual nodes) on a ring of hash values, and send each key to the next server clockwise. Adding a server moves only the keys between it and its predecessors, about 1/N of them, and virtual nodes even out the load. I would use a stable hash such as a fixed-key xxHash or SHA-1 prefix, never Python's `hash()`, which differs between processes. Rendezvous (highest-random-weight) hashing is a simpler alternative with the same property.")]},
    ]},
}

emit(lesson, "courses/dsa/lessons/01_patterns/1.8.js", "Hash Tables from the Inside")
