"""Academy 1.4 — Dictionaries and sets: counting, grouping, top-k and prefix hashing."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from pk import CALLOUT, DISCLOSE, DRILL, H2, HINTS, P, TABLE, TRACE, code, emit, solution  # noqa: E402


def prefix_frames(nums, k):
    fr = [{"cells": list(nums), "vars": f"k = {k}, total = 0, seen = {{0: 1}}, count = 0",
           "note": "seen[p] counts how many prefixes so far summed to p. It starts with the empty prefix, sum 0, so subarrays starting at index 0 are counted."}]
    seen, total, count = {0: 1}, 0, 0
    for i, x in enumerate(nums):
        total += x
        hits = seen.get(total - k, 0)
        count += hits
        seen[total] = seen.get(total, 0) + 1
        note = f"total = {total}. A subarray ending here sums to {k} once for every earlier prefix equal to {total} − {k} = {total - k}: "
        note += f"there {'is' if hits == 1 else 'are'} {hits}." if hits else "there are none."
        fr.append({"cells": list(nums), "ptr": {"i": i}, "range": [0, i],
                   "vars": f"total = {total}, count = {count}, seen = {dict(sorted(seen.items()))}", "note": note})
    fr.append({"cells": list(nums), "vars": f"answer = {count}",
               "note": "One pass and one dict: O(n) time and space. A sliding window cannot do this when values may be negative."})
    return fr


T_PREFIX = TRACE("array", "Prefix sums and a hash map: count subarrays with sum k",
                 "The shaded range is the prefix up to i. The dict counts prefix sums seen so far.",
                 prefix_frames([1, 2, -1, 2, 1, -2, 3], 3))

COUNTING = code("counting.py", '''
from collections import Counter, defaultdict

words = "the cat and the hat and the bat".split()

counts = {}
for w in words:                         # plain dict: get with a default
    counts[w] = counts.get(w, 0) + 1
print(counts)

dd = defaultdict(int)                   # defaultdict: missing keys start at int() == 0
for w in words:
    dd[w] += 1
print(dict(dd) == counts, Counter(words) == counts)

c = Counter(words)
print(c.most_common(2), c["dog"], "dog" in c)   # a missing key reads 0, but is not inserted
c.update(["dog", "the"]); c.subtract(["cat"])
print(+c)                                # unary + drops zero and negative counts
print(Counter("aab") + Counter("abc"), Counter("aab") - Counter("abc"), Counter("aab") & Counter("abc"))
''', caption="Reading a missing key on a Counter returns 0 without adding it. Reading a missing key on a defaultdict inserts it, which matters if you later iterate over the keys.")

GROUP_INVERT = code("group_invert_merge.py", '''
from collections import defaultdict
from itertools import groupby

people = [("ana", "eng"), ("bo", "ops"), ("cy", "eng"), ("di", "hr"), ("ed", "ops")]

by_team = defaultdict(list)
for name, team in people:
    by_team[team].append(name)
print(dict(by_team))

# itertools.groupby only groups ADJACENT items: sort by the key first
s = sorted(people, key=lambda p: p[1])
print({team: [n for n, _ in g] for team, g in groupby(s, key=lambda p: p[1])})
print([k for k, _ in groupby(people, key=lambda p: p[1])])          # unsorted: eng appears twice

team_of = dict(people)                                    # name -> team
inverted = defaultdict(list)
for name, team in team_of.items():                        # invert a many-to-one mapping
    inverted[team].append(name)
print(dict(inverted) == dict(by_team))
print({v: k for k, v in {"a": 1, "b": 2}.items()})        # 1-to-1 only: duplicates would collide

defaults = {"host": "localhost", "port": 8000, "debug": False}
env = {"port": 9000}
cli = {"debug": True}
print(defaults | env | cli)                               # later wins
print({**defaults, **env, **cli} == defaults | env | cli)
''', caption="Merging with | (Python 3.9+) is shallow: nested dicts are replaced, not merged. a4.1 builds a deep merge for layered configuration.")

SETS = code("sets.py", '''
a = {1, 2, 3, 4}
b = {3, 4, 5}
print(a & b, a | b, a - b, b - a, a ^ b)
print({1, 2} <= a, a.isdisjoint({9}), frozenset({1, 2}) in {frozenset({2, 1})})

def has_duplicates(xs):
    return len(set(xs)) != len(xs)

def common_ordered(xs, ys):
    """Elements of xs that are in ys, keeping xs's order and duplicates: O(len(xs) + len(ys))."""
    ys_set = set(ys)
    return [x for x in xs if x in ys_set]

print(has_duplicates([1, 2, 3, 1]), has_duplicates([]), common_ordered([5, 1, 5, 3], [3, 5]))
try:
    {[1, 2]}
except TypeError as e:
    print("TypeError:", e)
''', caption="Set results print in hash order, which for small integers happens to look sorted; never rely on it. Sets and dict keys need hashable values, which is why the list fails and the frozenset works.")

TOPK = code("top_k_frequent.py", '''
import heapq, random, time
from collections import Counter

def top_k_sort(nums, k):                       # O(n + u log u), u distinct values
    c = Counter(nums)
    return [x for x, _ in sorted(c.items(), key=lambda kv: (-kv[1], kv[0]))[:k]]

def top_k_heap(nums, k):                       # O(n + u log k)
    c = Counter(nums)
    return [x for _, x in sorted(heapq.nsmallest(k, ((-n, x) for x, n in c.items())))]

def top_k_bucket(nums, k):                     # O(n): counts are at most n
    c = Counter(nums)
    buckets = [[] for _ in range(len(nums) + 1)]
    for x, n in c.items():
        buckets[n].append(x)
    out = []
    for n in range(len(nums), 0, -1):
        for x in sorted(buckets[n]):           # ties broken by value, as in the others
            out.append(x)
            if len(out) == k:
                return out
    return out

rng = random.Random(8)
for _ in range(2000):
    nums = [rng.randint(0, 6) for _ in range(rng.randint(0, 15))]
    k = rng.randint(1, 4)
    assert top_k_sort(nums, k) == top_k_heap(nums, k) == top_k_bucket(nums, k)
print("2,000 random cases: all three agree, ties included")
print(top_k_sort([1, 1, 1, 2, 2, 3], 2))

nums = [rng.randint(0, 200_000) for _ in range(1_000_000)]
for f in (top_k_sort, top_k_heap, top_k_bucket):
    t = time.perf_counter(); f(nums, 10); print(f"{f.__name__:12} {(time.perf_counter() - t) * 1e3:7.0f} ms")
''', caption="The three methods only agree because the test fixes a tie-break (higher count first, then smaller value). Without one, \"top k\" is ambiguous whenever counts tie, and correct solutions disagree. The timings are the lesson's other point: the O(n) bucket method was the slowest here, because it builds a million empty lists before it does any useful work, while the heap only ever holds k items. Big-O describes growth, not which method wins at a given size; measure.")

PREFIX = code("subarray_sum_equals_k.py", '''
from collections import defaultdict

def count_subarrays(nums, k):
    seen = defaultdict(int)
    seen[0] = 1
    total = count = 0
    for x in nums:
        total += x
        count += seen[total - k]
        seen[total] += 1
    return count

def longest_with_sum(nums, k):
    """Same idea, but store the FIRST index of each prefix sum to maximise length."""
    first = {0: -1}
    total = best = 0
    for i, x in enumerate(nums):
        total += x
        if total - k in first:
            best = max(best, i - first[total - k])
        first.setdefault(total, i)
    return best

print(count_subarrays([1, 2, -1, 2, 1, -2, 3], 3), longest_with_sum([1, 2, -1, 2, 1, -2, 3], 3))
print(longest_with_sum([1, -1, 1, -1], 0), count_subarrays([], 0))
''', caption="Counting needs how many earlier prefixes match, so it stores counts. Longest needs the earliest one, so it stores first indices with setdefault, which never overwrites.")

DRILLS = [
    DRILL("D1", "Are two strings isomorphic (\"egg\" and \"add\" yes, \"foo\" and \"bar\" no)?", "intermediate", [
        HINTS("Each character of the first must map to exactly one of the second, and no two may map to the same one.",
              "Check both directions, or compare the number of distinct pairs with the distinct characters on each side."),
        DISCLOSE("**Solution**", code("isomorphic.py", '''
def isomorphic(a: str, b: str) -> bool:
    return len(a) == len(b) and len(set(a)) == len(set(b)) == len(set(zip(a, b)))

for a, b in [("egg", "add"), ("foo", "bar"), ("ab", "aa"), ("paper", "title"), ("", "")]:
    print(a, b, isomorphic(a, b))
'''), P("If the mapping is one-to-one, there are exactly as many distinct (a, b) pairs as distinct characters on each side. \"ab\"/\"aa\" fails: two pairs, but only one distinct character in b.")),
    ]),
    DRILL("D2", "Longest consecutive run of integers in an unsorted list, in O(n)", "advanced", [
        HINTS("Put everything in a set. Only start counting from x when x − 1 is not in the set.",
              "Each number is then visited by at most one run, so the total work is O(n)."),
        DISCLOSE("**Solution**", code("longest_consecutive.py", '''
def longest_consecutive(nums):
    s = set(nums)
    best = 0
    for x in s:
        if x - 1 not in s:              # x starts a run
            y = x
            while y + 1 in s:
                y += 1
            best = max(best, y - x + 1)
    return best

print(longest_consecutive([100, 4, 200, 1, 3, 2]), longest_consecutive([]), longest_consecutive([0, 0, -1]))
'''), P("Iterate over the set, not the list, so repeated values do not restart runs. Sorting gives O(n log n); this is O(n) on average.")),
    ]),
    DRILL("D3", "What does this print, and why?", "intermediate", [
        code("keys_trap.py", '''
d = {1: "int", 1.0: "float", True: "bool"}
print(d, len(d))
''', out=False),
        DISCLOSE("**Answer**", code("keys_trap_answer.py", '''
d = {1: "int", 1.0: "float", True: "bool"}
print(d, len(d))
'''), P("1, 1.0 and True are equal and hash the same, so they are one key. The first spelling of the key is kept and the last value wins.")),
    ], prompt=[P("Predict the output before opening the answer.")], kind="predict"),
]

EX_SOL = solution("first_unique_stream.py", '''
import random
from collections import Counter

class FirstUnique:
    """add(x) and first() both O(1) amortised. Dicts keep insertion order, so the first key
    of `once` is the oldest value seen exactly once."""
    def __init__(self, items=()):
        self.once, self.many = {}, set()
        for x in items:
            self.add(x)

    def add(self, x):
        if x in self.many:
            return
        if x in self.once:
            del self.once[x]
            self.many.add(x)
        else:
            self.once[x] = None

    def first(self):
        return next(iter(self.once), None)

def oracle(seen):
    c = Counter(seen)
    return next((x for x in seen if c[x] == 1), None)

rng = random.Random(1)
for _ in range(500):
    fu, seen = FirstUnique(), []
    for _ in range(rng.randint(0, 30)):
        x = rng.randint(0, 6)
        fu.add(x); seen.append(x)
        assert fu.first() == oracle(seen)
print("500 random streams: first() matches the oracle after every add")
fu = FirstUnique([2, 3, 5]); print(fu.first()); fu.add(2); print(fu.first()); fu.add(3); fu.add(5); print(fu.first())
''', [
    P("**Design.** A dict whose keys are the values seen once (insertion order gives \"first\"), plus a set of values seen more than once. Each add moves a value at most once from the dict to the set, and deleting from a dict is O(1)."),
    P("**Why `next(iter(...))` stays cheap here.** In CPython, deleted dict entries leave holes that iteration skips, and a workload that deletes from the front can make `next(iter(d))` scan past them. Each value is deleted at most once and the dict is compacted when it resizes, so the cost is amortised; for a strict O(1) worst case use an OrderedDict, which is a linked list underneath."),
    P("**Testing.** After every single add, `first()` is compared with an O(n) oracle that recounts the whole history."),
])

lesson = {
    "id": "a1.4",
    "lede": "Dictionaries and sets turn \"have I seen this?\" and \"how many?\" into O(1) average-time questions. This lesson covers **counting three ways, grouping, inverting and merging, set algebra, top-k by sorting, heap and buckets** (measured, with an honest tie-break), and **prefix sums with a hash map**, traced step by step, which solves subarray problems that sliding windows cannot.",
    "objectives": [
        "Count with dict.get, defaultdict and Counter, and know which one inserts missing keys",
        "Group, invert and merge mappings, including the many-to-one case",
        "Use set operations to answer membership and overlap questions in linear time",
        "Choose between sorting, a heap and buckets for top-k, and state the tie-break",
        "Count subarrays with a given sum using prefix sums and a hash map",
    ],
    "prerequisites": ["a1.3"],
    "blocks": [
        H2("01", "count", "Counting", "dict.get, defaultdict and Counter"),
        P("A dict lookup hashes the key and jumps to a slot: O(1) on average, O(n) in the pathological case where many keys collide. Python dicts keep insertion order (guaranteed since 3.7), which is why so many \"first\" problems can use them."),
        COUNTING,
        H2("02", "group", "Grouping, inverting and merging", "The key decides the groups"),
        GROUP_INVERT,
        SETS,
        TABLE(["Operation", "list", "set / dict"], [
            ["x in c", "O(n)", "O(1) average"],
            ["add / insert", "O(1) amortised at the end", "O(1) average"],
            ["remove by value", "O(n)", "O(1) average"],
            ["keeps order", "yes", "dict yes (insertion); set no"],
            ["allows duplicates", "yes", "no (dict: one value per key)"],
            ["memory", "~8 bytes per slot", "several times more per element"],
        ], caption="Converting a list to a set costs O(n) once. It pays off when you will test membership more than a handful of times."),

        H2("03", "topk", "Top k frequent", "Sort, heap or buckets"),
        TOPK,
        CALLOUT("trap", "heapq is a min-heap of tuples",
                "`heapq.nlargest(k, c.items(), key=lambda kv: kv[1])` is the readable form. When pushing tuples yourself, Python compares the second element on ties in the first, so (count, value) breaks ties by value, and if values are not comparable (two dicts, say) the push raises TypeError. Add a counter as a tie-breaker: (count, seq, item)."),

        H2("04", "prefix", "Prefix sums with a hash map", "Subarray sums when values can be negative"),
        P("The sum of a[i..j] is prefix[j + 1] − prefix[i]. So \"how many subarrays ending at j sum to k\" becomes \"how many earlier prefixes equal prefix − k\", one dict lookup. A sliding window cannot answer this when values may be negative, because widening the window can lower the sum."),
        T_PREFIX,
        PREFIX,

        H2("05", "practice", "Practice", "Three more with graded hints"),
        *DRILLS,

        {"t": "exercise", "kind": "Design", "title": "First unique value in a stream", "difficulty": "advanced", "minutes": 35,
         "body": [P("Build a class with `add(x)` and `first()`, where `first()` returns the earliest-added value that has been added exactly once so far, or None. Both operations should be O(1), at least amortised.")],
         "requirements": [
             "Use a dict's insertion order (or an OrderedDict) to track candidates",
             "Never rescan the history in add or first",
             "Test after every add against an oracle that recounts the history",
             "Explain the amortised cost of first() honestly",
         ],
         "hint": "Values seen once live in an ordered dict; values seen more often live in a set and are never candidates again.",
         "solution": EX_SOL},

        CALLOUT("scenario", "A deduplication step that let duplicates through",
                "**Symptom.** An import job deduplicated customer records with `set()` and still produced duplicates: \"Ana@Example.com\" and \"ana@example.com \" both survived, and a later fix that made records into dicts raised `TypeError: unhashable type: 'dict'`.",
                "**Mechanism.** Sets compare exact values, so the dedupe key needed normalising (strip, casefold). Dicts are mutable and unhashable, so they cannot go in a set.",
                "**Fix.** Deduplicate on a key, not the record: `unique = {}` then `unique.setdefault(email.strip().casefold(), record)`, keeping the first record per normalised email. The test suite gained cases for case, whitespace and a record with a missing email."),
    ],
    "takeaways": [
        "**dict.get(k, 0)**, **defaultdict(int)** and **Counter** all count; only defaultdict inserts on read.",
        "Group with **defaultdict(list)**; itertools.groupby needs the input **sorted by the key**.",
        "Inverting a dict is only one-to-one when the values are **unique**; otherwise group.",
        "`a | b` merges dicts **shallowly**, with the right side winning.",
        "Convert to a **set** before repeated membership tests; sets need hashable items.",
        "Top-k: sort is simplest, a **heap** is O(n log k), **buckets** are O(n); always fix the tie-break.",
        "**Prefix sums + dict** count subarrays with sum k in O(n), negatives included.",
        "1, 1.0 and True are **the same key**.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "Which one adds the key \"x\" to the mapping just by reading it?",
         "options": ["`d.get(\"x\", 0)` on a plain dict", "`c[\"x\"]` on a Counter", "`dd[\"x\"]` on a defaultdict(int)", "`\"x\" in d` on a plain dict"], "answer": 2,
         "why": "defaultdict calls its factory and stores the result for a missing key. Counter returns 0 without inserting; get and in never insert."},
        {"stem": "Why does subarray-sum-equals-k start with seen = {0: 1}?",
         "options": ["To avoid a KeyError on the very first lookup", "To count subarrays that start at index 0", "Because the empty list has a sum of 1", "To make the final count one-based instead"], "answer": 1,
         "why": "A subarray a[0..j] has sum prefix[j + 1] − 0, so the empty prefix (sum 0) must be counted once. defaultdict already avoids KeyError."},
        {"stem": "`[k for k, _ in groupby([(\"a\", 1), (\"b\", 2), (\"c\", 1)], key=lambda p: p[1])]` gives?",
         "options": ["[1, 2]", "[1, 2, 1]", "[2, 1, 1]", "[1, 1, 2]"], "answer": 1,
         "why": "groupby starts a new group whenever the key changes, so 1, then 2, then 1 again. Sort by the key first to get one group per key."},
        {"stem": "What is `len({1: \"a\", 1.0: \"b\", True: \"c\"})`?",
         "options": ["3", "2", "1", "It raises TypeError"], "answer": 2,
         "why": "1 == 1.0 == True and their hashes are equal, so all three are the same key; the dict keeps the first key and the last value."},
    ]},
    "interview": {"title": "In an interview", "sub": "Hash-map rounds test whether you know the cost model and its limits.", "questions": [
        {"level": "core", "q": "Top k frequent elements. Your answer sorts all counts; can you do better?",
         "strong": "Heap for O(n log k), buckets for O(n), and asks about ties.",
         "answer": [P("Count with a Counter, O(n). Then either keep a size-k min-heap of (count, value), O(u log k) for u distinct values, or put values into buckets indexed by count (counts are at most n) and read from the top, O(n). Ask how ties should be broken; otherwise the answer is not unique.")]},
        {"level": "core", "q": "Why is dict lookup O(1), and when is it not?",
         "strong": "Hashing to a slot, collisions, resizing amortised, pathological keys.",
         "answer": [P("The key's hash picks a slot in a table kept under about two-thirds full; a lookup checks that slot and probes onward on collisions. With a decent hash, the expected number of probes is constant. If many keys share a hash (a bad `__hash__`, or deliberately colliding input), lookups degrade to O(n). Inserts occasionally trigger a resize, O(n), amortised to O(1).")]},
        {"level": "advanced", "q": "Longest subarray with sum k, values can be negative.",
         "strong": "Prefix sums, store first index per sum, i − first[prefix − k].",
         "answer": [P("Track the running prefix sum and a dict from each prefix value to the first index it occurred (seeded with {0: −1}). At index i, if prefix − k is in the dict, a subarray of length i − first[prefix − k] sums to k. Store with setdefault so the earliest index is kept, which maximises length. O(n).")]},
    ]},
}

emit(lesson, "courses/practice/lessons/academy/01_worked/a1.4.js", "Dictionaries and Sets")
