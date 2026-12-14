"""Academy 1.3 — Lists and arrays: pointers, running sums and in-place moves."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from pk import CALLOUT, DISCLOSE, DRILL, H2, HINTS, P, TABLE, TRACE, code, emit, solution  # noqa: E402


def zeros_frames(a):
    a = list(a)
    fr = [{"cells": list(a), "ptr": {"w": 0}, "vars": "write = 0",
           "note": "Invariant: everything left of `write` is the non-zero values seen so far, in their original order. `read` scans every index once."}]
    w = 0
    for r in range(len(a)):
        if a[r] != 0:
            if r != w:
                a[w], a[r] = a[r], a[w]
                why = f"a[{r}] = {a[w]} is non-zero: swap it into the write slot {w}; the zero there moves to {r}. write becomes {w + 1}."
            else:
                why = f"a[{r}] = {a[w]} is non-zero and already at the write slot: nothing to move. write becomes {w + 1}."
            w += 1
            fr.append(dict({"cells": list(a), "ptr": {"r": r, "w": w},
                            "vars": f"read = {r}, write = {w}", "note": why}, **({"range": [0, w - 1]} if w else {})))
        else:
            fr.append(dict({"cells": list(a), "ptr": {"r": r, "w": w},
                            "tone": {"bad": [r]}, "vars": f"read = {r}, write = {w}",
                            "note": f"a[{r}] is 0: skip it. The write slot stays at {w}, so the next non-zero will fill it."}, **({"range": [0, w - 1]} if w else {})))
    fr.append({"cells": list(a), "tone": {"good": list(range(w))}, "vars": f"{w} non-zero values kept in order",
               "note": "One pass, O(n) time, O(1) extra space, and the relative order of the non-zeros is preserved: the swap only ever moves a value left past zeros."})
    return fr


def kadane_frames(a):
    fr = [{"cells": list(a), "vars": "cur = 0, best = -inf",
           "note": "`cur` is the best sum of a subarray that ends exactly here. Either the run so far helps (extend it) or it is negative and only drags x down (start fresh at x)."}]
    cur, best, start, bs, be = 0, float("-inf"), 0, 0, 0
    for i, x in enumerate(a):
        if cur + x < x:
            cur, start = x, i
            why = f"The run so far summed to a negative value, so it would only lower {x}: start a new run at index {i}."
        else:
            cur += x
            why = f"Extend the run: cur = {cur - x} + {x} = {cur}."
        if cur > best:
            best, bs, be = cur, start, i
            why += f" New best: {best}."
        fr.append({"cells": list(a), "ptr": {"i": i}, "range": [start, i],
                   "tone": {"good": list(range(bs, be + 1))}, "vars": f"cur = {cur}, best = {best}", "note": why})
    fr.append({"cells": list(a), "tone": {"good": list(range(bs, be + 1))}, "vars": f"answer = {best}, a[{bs}:{be + 1}]",
               "note": f"The best subarray is {a[bs:be + 1]} with sum {best}. One pass: O(n) time, O(1) space."})
    return fr


T_ZEROS = TRACE("array", "Two pointers: move zeros to the end",
                "read scans every element; write marks where the next non-zero belongs. Shaded cells are the finished prefix.",
                zeros_frames([0, 1, 0, 3, 12, 0, 5]))
T_KADANE = TRACE("array", "Kadane's algorithm: maximum subarray sum",
                 "The shaded range is the run ending at i; green is the best subarray found so far.",
                 kadane_frames([-2, 1, -3, 4, -1, 2, 1, -5, 4]))

TWO_SUM = code("two_sum.py", '''
import random, time

def two_sum_brute(nums, target):            # O(n^2) time, O(1) space
    for i in range(len(nums)):
        for j in range(i + 1, len(nums)):
            if nums[i] + nums[j] == target:
                return [i, j]
    return None

def two_sum_sorted(nums, target):           # O(n log n): sort indices, then two pointers
    idx = sorted(range(len(nums)), key=nums.__getitem__)
    lo, hi = 0, len(idx) - 1
    while lo < hi:
        s = nums[idx[lo]] + nums[idx[hi]]
        if s == target:
            return sorted([idx[lo], idx[hi]])
        if s < target:
            lo += 1
        else:
            hi -= 1
    return None

def two_sum_hash(nums, target):             # O(n) time, O(n) space
    seen = {}                               # value -> index
    for j, x in enumerate(nums):
        if target - x in seen:
            return [seen[target - x], j]
        seen[x] = j                         # store AFTER checking: x cannot pair with itself
    return None

def ok(nums, t, ans):
    return ans is None or (ans[0] != ans[1] and nums[ans[0]] + nums[ans[1]] == t)

rng = random.Random(11)
for _ in range(5000):
    nums = [rng.randint(-6, 6) for _ in range(rng.randint(0, 8))]
    t = rng.randint(-8, 8)
    answers = [f(nums, t) for f in (two_sum_brute, two_sum_sorted, two_sum_hash)]
    assert all(ok(nums, t, a) for a in answers)
    assert len({a is None for a in answers}) == 1   # all find a pair, or none does
print("5,000 random cases: every answer is a valid pair, and all three agree on existence")
print(two_sum_hash([2, 7, 11, 15], 9), two_sum_hash([3, 3], 6), two_sum_hash([3], 6))

nums = list(range(0, 8000, 2)); t = -1      # no pair: the worst case for all three
for f in (two_sum_brute, two_sum_sorted, two_sum_hash):
    s = time.perf_counter(); f(nums, t); print(f"n = 4,000 {f.__name__:15} {(time.perf_counter() - s) * 1e3:9.2f} ms")
''', caption="Different methods may return different valid pairs, so the test checks validity and agreement on whether a pair exists, rather than comparing answers.")

ROTATE = code("rotate.py", '''
def rotate_slice(a, k):                 # O(n) time, O(n) extra: builds a new list
    if not a:
        return a
    k %= len(a)
    return a[-k:] + a[:-k]              # k = 0 works too: a[-0:] is all of a, a[:-0] is empty

def rotate_reverse(a, k):               # O(n) time, O(1) extra: three reversals in place
    n = len(a)
    if n == 0:
        return a
    k %= n
    def rev(i, j):
        while i < j:
            a[i], a[j] = a[j], a[i]; i += 1; j -= 1
    rev(0, n - 1); rev(0, k - 1); rev(k, n - 1)
    return a

from collections import deque
for a, k in [([1, 2, 3, 4, 5, 6, 7], 3), ([1, 2], 5), ([], 4), ([9], 0), ([1, 2, 3], -1)]:
    d = deque(a); d.rotate(k)
    assert rotate_slice(a, k) == rotate_reverse(a[:], k) == list(d)
    print(f"{a} k={k:>2} -> {rotate_slice(a, k)}")
''', caption="Two traps the test covers: k larger than n, reduced with k %= n, and the empty list, where k %= len(a) would raise ZeroDivisionError, hence the guard. Negative k rotates left, matching deque.rotate.")

PRODUCT = code("product_except_self.py", '''
import math

def brute(nums):                       # O(n^2)
    return [math.prod(nums[:i] + nums[i + 1:]) for i in range(len(nums))]

def prefix_suffix(nums):               # O(n), O(1) extra besides the output
    n = len(nums)
    out = [1] * n
    left = 1
    for i in range(n):                 # out[i] = product of everything left of i
        out[i] = left
        left *= nums[i]
    right = 1
    for i in range(n - 1, -1, -1):     # times product of everything right of i
        out[i] *= right
        right *= nums[i]
    return out

for nums in ([1, 2, 3, 4], [-1, 1, 0, -3, 3], [0, 0, 2], [5], [2, 3]):
    assert brute(nums) == prefix_suffix(nums)
    print(f"{nums!s:18} -> {prefix_suffix(nums)}")
''', caption="Dividing the total product by nums[i] fails when there is a zero, and interviews usually forbid division anyway. Prefix and suffix products handle zeros without special cases.")

MISSING = code("missing_and_duplicates.py", '''
def missing_number(nums):              # 0..n with one missing
    n = len(nums)
    return n * (n + 1) // 2 - sum(nums)

def missing_xor(nums):                 # same answer, no large intermediate sums
    x = len(nums)
    for i, v in enumerate(nums):
        x ^= i ^ v
    return x

def find_duplicate(nums):              # values 1..n, n+1 items, exactly one repeated value
    """Floyd's cycle detection on i -> nums[i]: O(n) time, O(1) space, no mutation."""
    slow = fast = nums[0]
    while True:
        slow, fast = nums[slow], nums[nums[fast]]
        if slow == fast:
            break
    slow = nums[0]
    while slow != fast:
        slow, fast = nums[slow], nums[fast]
    return slow

print(missing_number([3, 0, 1]), missing_xor([3, 0, 1]), missing_number([0]), missing_number([1]))
print(find_duplicate([1, 3, 4, 2, 2]), find_duplicate([3, 1, 3, 4, 2]), find_duplicate([2, 2, 2, 2]))

def dedupe_keep_order(items):
    return list(dict.fromkeys(items))  # dicts keep insertion order
print(dedupe_keep_order([3, 1, 3, 2, 1, 3]))
''', caption="find_duplicate treats the list as a linked list where index i points to nums[i]. A repeated value means two arrows point at the same node, which creates a cycle; the cycle's entrance is the duplicate.")

MERGE = code("merge_sorted.py", '''
import heapq

def merge(a, b):                        # O(len(a) + len(b))
    i = j = 0
    out = []
    while i < len(a) and j < len(b):
        if a[i] <= b[j]:                # <= keeps the merge stable: ties come from a first
            out.append(a[i]); i += 1
        else:
            out.append(b[j]); j += 1
    out.extend(a[i:]); out.extend(b[j:])  # one of these is empty
    return out

def merge_in_place(a, m, b):
    """LeetCode style: a has len m + len(b), the tail is padding. Fill from the back."""
    i, j, k = m - 1, len(b) - 1, len(a) - 1
    while j >= 0:
        if i >= 0 and a[i] > b[j]:
            a[k] = a[i]; i -= 1
        else:
            a[k] = b[j]; j -= 1
        k -= 1
    return a

print(merge([1, 4, 7], [2, 3, 8, 9]), merge([], [1]), list(heapq.merge([1, 4, 7], [2, 3, 8, 9])))
print(merge_in_place([1, 2, 3, 0, 0, 0], 3, [2, 5, 6]), merge_in_place([0], 0, [1]))
''', caption="Filling from the back means nothing in a is overwritten before it has been read: the write index k is always at or past i.")

MATRIX = code("matrix.py", '''
m = [[1, 2, 3],
     [4, 5, 6]]

print("transpose  ", [list(r) for r in zip(*m)])
sq = [[1, 2, 3], [4, 5, 6], [7, 8, 9]]
print("rotate 90° ", [list(r) for r in zip(*sq[::-1])])

def spiral(m):
    out = []
    while m:
        out += m[0]                          # take the top row
        m = [list(r) for r in zip(*m[1:])][::-1]   # rotate the rest anticlockwise
    return out
print("spiral     ", spiral(sq), spiral([[1, 2, 3, 4]]), spiral([]))

grid = [[0] * 3] * 2                         # the aliasing trap
grid[0][0] = 9
print("[[0]*3]*2  ", grid)
grid = [[0] * 3 for _ in range(2)]
grid[0][0] = 9
print("comprehension", grid)
''', caption="`[[0] * 3] * 2` repeats a reference to the same inner list, so writing one row writes both. Build rows with a comprehension.")

DRILLS = [
    DRILL("L1", "Second largest distinct value, in one pass", "beginner", [
        HINTS("Keep two variables, first and second; a value equal to first changes neither."),
        DISCLOSE("**Solution**", code("second_largest.py", '''
def second_largest(nums):
    first = second = None
    for x in nums:
        if first is None or x > first:
            first, second = x, first
        elif x != first and (second is None or x > second):
            second = x
    return second

for nums in ([3, 5, 1, 5, 4], [7, 7], [], [-1, -2]):
    print(nums, second_largest(nums))
'''), P("`None` rather than `0` or `-inf` as the start value, so that all-negative lists and \"no answer\" both work. a0.1 develops this problem in full.")),
    ]),
    DRILL("L2", "Remove duplicates from a sorted list in place, returning the new length", "intermediate", [
        HINTS("A write pointer again: copy a value only when it differs from the last one written."),
        DISCLOSE("**Solution**", code("dedupe_sorted.py", '''
def dedupe_sorted(a):
    if not a:
        return 0
    w = 1
    for r in range(1, len(a)):
        if a[r] != a[w - 1]:
            a[w] = a[r]; w += 1
    return w

a = [0, 0, 1, 1, 1, 2, 2, 3, 3, 4]
k = dedupe_sorted(a); print(k, a[:k])
'''), P("The same read/write pattern as move zeros. O(n), O(1) extra.")),
    ]),
    DRILL("L3", "Count subarrays whose sum equals k (values may be negative)", "advanced", [
        HINTS("A sliding window fails with negatives: growing it can lower the sum.",
              "sum(a[i:j]) == k exactly when prefix[j] − prefix[i] == k. Count earlier prefixes equal to prefix[j] − k."),
        DISCLOSE("**Solution**", code("subarray_sum_k.py", '''
from collections import defaultdict
import random

def count_k(nums, k):
    seen = defaultdict(int); seen[0] = 1        # the empty prefix
    total = count = 0
    for x in nums:
        total += x
        count += seen[total - k]
        seen[total] += 1
    return count

def brute(nums, k):
    return sum(sum(nums[i:j]) == k for i in range(len(nums)) for j in range(i + 1, len(nums) + 1))

rng = random.Random(2)
for _ in range(2000):
    a = [rng.randint(-3, 3) for _ in range(rng.randint(0, 9))]; k = rng.randint(-4, 4)
    assert count_k(a, k) == brute(a, k)
print("2,000 random cases agree;", count_k([1, 1, 1], 2), count_k([1, -1, 0], 0))
'''), P("`seen[0] = 1` counts subarrays that start at index 0. a1.4 returns to prefix hashing.")),
    ]),
]

EX_SOL = solution("three_sum.py", '''
import random
from itertools import combinations

def three_sum_brute(nums):
    return sorted({tuple(sorted(c)) for c in combinations(nums, 3) if sum(c) == 0})

def three_sum(nums):
    """All unique triplets summing to 0. Sort, fix one value, two-pointer the rest: O(n^2)."""
    a = sorted(nums)
    out = []
    for i in range(len(a) - 2):
        if i and a[i] == a[i - 1]:
            continue                         # skip a repeated first value
        if a[i] > 0:
            break                            # everything to the right is positive too
        lo, hi = i + 1, len(a) - 1
        while lo < hi:
            s = a[i] + a[lo] + a[hi]
            if s < 0:
                lo += 1
            elif s > 0:
                hi -= 1
            else:
                out.append((a[i], a[lo], a[hi]))
                lo += 1; hi -= 1
                while lo < hi and a[lo] == a[lo - 1]:
                    lo += 1                  # skip repeated second values
    return out

rng = random.Random(4)
for _ in range(3000):
    nums = [rng.randint(-5, 5) for _ in range(rng.randint(0, 10))]
    assert three_sum(nums) == three_sum_brute(nums), nums
print("3,000 random lists: same triplets as the brute force")
print(three_sum([-1, 0, 1, 2, -1, -4]), three_sum([0, 0, 0, 0]), three_sum([1, 2]))
''', [
    P("**Approach.** Sorting costs O(n log n) and buys two things: two pointers for the inner pair, and duplicates sitting next to each other so they can be skipped. Fixing the first value and scanning the rest gives O(n²) overall, against O(n³) for all triples."),
    P("**Uniqueness.** Skip a first value equal to the previous one, and after a hit skip second values equal to the one just used. The brute force removes duplicates with a set of sorted tuples, and the random test proves the skipping logic produces exactly the same set."),
    P("**Edge cases:** fewer than three items, all zeros (one triplet, not four), no solution. The early `break` when a[i] > 0 is an optimisation, not needed for correctness."),
])

lesson = {
    "id": "a1.3",
    "lede": "Most list problems are solved by one of four moves: **a hash map instead of a nested loop, two pointers instead of extra lists, a running value instead of recomputing, or prefix sums instead of re-adding**. This lesson takes the classics through them, each from brute force to the best approach, with a tested oracle: two sum three ways, move zeros and Kadane's algorithm as step-through traces, rotation, product except self, missing and duplicate numbers, merging, and matrices.",
    "objectives": [
        "Replace a nested pair search with a hash map, and say what it costs in memory",
        "Use read/write pointers to filter a list in place, preserving order",
        "Explain Kadane's algorithm as \"best sum ending here\" and trace it by hand",
        "Use prefix and suffix products or sums to answer per-index questions in O(n)",
        "Avoid the aliasing trap when building a 2-D list",
    ],
    "prerequisites": ["a0.1", "a1.2"],
    "blocks": [
        H2("01", "twosum", "Two sum, three ways", "The problem every interviewer starts with"),
        P("Return the indices of two different elements that add up to a target. **Brute force** checks every pair: O(n²) time, no extra space. **Sort and two pointers**: O(n log n), but you must sort indices, not values, or you lose the positions. **Hash map**: one pass, asking for each x whether target − x has been seen: O(n) time, O(n) space. The table below is the trade-off; the code proves all three correct and measures them."),
        TWO_SUM,
        TABLE(["Approach", "Time", "Extra space", "Use when"], [
            ["All pairs", "O(n²)", "O(1)", "n is tiny, or as the test oracle"],
            ["Sort + two pointers", "O(n log n)", "O(n) for the index list", "The input is already sorted (then O(n), O(1)), or memory is tight"],
            ["Hash map", "O(n)", "O(n)", "The default answer"],
        ]),

        H2("02", "pointers", "Two pointers in place", "Move zeros, remove duplicates, rotate"),
        P("A read pointer visits every element; a write pointer marks where the next kept element goes. Everything left of write is finished. This filters a list in one pass without a second list, and keeps the original order."),
        T_ZEROS,
        ROTATE,
        CALLOUT("trap", "Removing items from a list while iterating over it",
                "`for x in a: if x == 0: a.remove(x)` skips the element after each removal, because the list shifts left under the iterator; on [0, 0, 1] it leaves [0, 1]. Either build a new list (`[x for x in a if x]`), iterate over a copy, or use read/write pointers."),

        H2("03", "sums", "Running sums and products", "Kadane, prefix and suffix"),
        P("**Maximum subarray.** Brute force sums every subarray (O(n³), or O(n²) with a running total). Kadane's insight: the best subarray ending at i is either a[i] alone or a[i] added to the best ending at i − 1, whichever is larger. One pass, O(1) space."),
        T_KADANE,
        PRODUCT,
        MISSING,
        MERGE,
        MATRIX,

        H2("04", "practice", "Practice", "Three more with graded hints"),
        *DRILLS,

        {"t": "exercise", "kind": "Challenge", "title": "Three sum without duplicate triplets", "difficulty": "advanced", "minutes": 40,
         "body": [P("Return every unique triplet of values that sums to 0. For [-1, 0, 1, 2, -1, -4] the answer is [(-1, -1, 2), (-1, 0, 1)]. The same triplet must not appear twice, however many times its values repeat in the input.")],
         "requirements": [
             "Write an O(n³) brute force with itertools.combinations as the oracle",
             "Reach O(n²) by sorting and using two pointers",
             "Skip duplicates without collecting into a set",
             "Test against the oracle on thousands of random lists with many repeats",
         ],
         "hint": "After sorting, fix a[i] and look for a pair summing to −a[i] in the rest with two pointers.",
         "solution": EX_SOL},

        CALLOUT("scenario", "The leaderboard that showed the same player twice",
                "**Symptom.** A \"top movers\" job compared yesterday's and today's scores with two nested loops. At 2,000 players it took a second; at 200,000 it timed out, and a hurried fix with `list.remove` inside the loop dropped some players and duplicated others.",
                "**Mechanism.** The nested loop was O(n²): 4 × 10¹⁰ comparisons at 200,000 players. Removing from the list being iterated shifted elements under the iterator, so every removal skipped the next player.",
                "**Fix.** Build a dict from player id to yesterday's score once (O(n)), then make one pass over today's scores. The same random-input test used in this lesson, comparing against the slow version on small inputs, was added before the change, and caught the skipping bug in the hurried fix."),
    ],
    "takeaways": [
        "**Two sum**: a dict from value to index turns O(n²) into O(n); check before inserting.",
        "When answers can differ but all be valid, test **validity**, not equality.",
        "**Read/write pointers** filter in place in one pass and keep order.",
        "**Kadane**: the best sum ending at i is max(a[i], best ending at i − 1 + a[i]).",
        "**Prefix and suffix** passes answer \"everything except i\" questions in O(n) without division.",
        "Reduce rotation amounts with **k %= n**, and guard the empty list before the modulo.",
        "Merge into a padded list **from the back** so nothing is overwritten unread.",
        "Never mutate a list while iterating over it, and never build a grid with **`[[0] * c] * r`**.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "In the hash-map two sum, why store x in `seen` only after checking for target − x?",
         "options": ["Because inserting into a dict costs more than a lookup", "So x cannot be paired with itself when target = 2x", "To keep the two returned indices in ascending order", "Because dicts do not keep their insertion order"], "answer": 1,
         "why": "If x were stored first, target − x == x would find the same index. Checking first means seen holds only earlier indices. [3, 3] with target 6 still works, because the second 3 finds the first."},
        {"stem": "Kadane's algorithm sees cur = −4 and the next value x = 3. What does it do?",
         "options": ["Extends the run: cur becomes −1", "Starts a new run: cur becomes 3", "Resets cur to 0 and skips x entirely", "Ends the scan, since the sum is negative"], "answer": 1,
         "why": "max(x, cur + x) = max(3, −1) = 3. A negative run only lowers anything added to it, so the best subarray ending here starts here."},
        {"stem": "Without the `if not a` guard, what does `rotate_slice([], 3)` do?",
         "options": ["Returns an empty list", "Returns the list [3]", "Raises ZeroDivisionError", "Raises IndexError: empty list"], "answer": 2,
         "why": "k %= len(a) is 3 % 0, which raises ZeroDivisionError before any slicing happens. Slicing an empty list never raises, so the guard is there for the modulo, not the slice."},
        {"stem": "After `grid = [[0] * 3] * 2` and `grid[0][0] = 9`, what is grid?",
         "options": ["[[9, 0, 0], [0, 0, 0]]", "[[9, 0, 0], [9, 0, 0]]", "[[9, 9, 9], [0, 0, 0]]", "A TypeError"], "answer": 1,
         "why": "The outer * 2 repeats a reference to one inner list, so both rows are the same object and both show the 9."},
    ]},
    "interview": {"title": "In an interview", "sub": "Array rounds test whether you know the trade-off before you code.", "questions": [
        {"level": "core", "q": "Two sum. You gave the hash-map solution; now the input is sorted. What changes?",
         "strong": "Two pointers in O(n) time and O(1) space.",
         "answer": [P("With sorted input, start one pointer at each end; if the sum is too small move the left one right, too large move the right one left. Each step discards one element that cannot be in any answer, so it is O(n) time with O(1) space, better than the hash map's O(n) space.")]},
        {"level": "core", "q": "Maximum subarray: return the subarray, not just the sum. What if every number is negative?",
         "strong": "Tracks start and end; initial best is −∞ or a[0], not 0.",
         "answer": [P("Record the start index whenever a new run begins and copy (start, i) when best improves. Initialise best to −∞ (or a[0]), not 0: with all negatives the answer is the largest single element, and best = 0 would wrongly report an empty subarray.")]},
        {"level": "advanced", "q": "Find the duplicate in a list of n + 1 values from 1..n, in O(1) extra space and without modifying the list.",
         "strong": "Floyd's cycle detection on i → nums[i], or binary search on value counts.",
         "answer": [P("Treat each index as a node with an arrow to nums[i]. Two indices hold the same value, so two arrows enter one node and there is a cycle whose entrance is the duplicate. Floyd's tortoise and hare finds it in O(n). An O(n log n) alternative binary-searches the value range, counting how many elements are ≤ mid.")]},
    ]},
}

emit(lesson, "courses/practice/lessons/academy/01_worked/a1.3.js", "Lists and Arrays")
