"""Academy 5.1 — Interview bank, Beginner to Expert, with hints, tested solutions and follow-ups."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from pk import CALLOUT, DISCLOSE, DRILL, H2, HINTS, P, TABLE, TRACE, code, emit, solution  # noqa: E402

TIER = {"Beginner": "beginner", "Easy": "beginner", "Medium": "intermediate", "Hard": "advanced", "Expert": "expert"}


def starter(src):
    """The solution's first function or class signature with an empty body: where the learner starts."""
    for line in src.strip().splitlines():
        if line.startswith(("def ", "class ")):
            return line + "\n    ...  # your solution\n"
    raise ValueError("no signature found")


def PROB(n, tier, title, statement, examples, constraints, hints, src, notes, followups):
    return DRILL(n, f"[{tier}] {title}", TIER[tier], [
        P(statement),
        P("**Examples.** " + examples),
        P("**Constraints.** " + constraints),
        code(f"problem{n}_start.py", starter(src), out=False),
        HINTS(*hints),
        DISCLOSE("**Solution, tests and complexity**", code(f"problem{n}.py", src), *[P(x) for x in notes],
                 P("**Follow-ups an interviewer asks next.** " + followups)),
    ])


def merge_frames(iv):
    iv = sorted(iv)
    cells = [f"{a}-{b}" for a, b in iv]
    out = []
    fr = [{"cells": cells, "rows": [{"label": "merged", "items": ["—"]}], "vars": "sorted by start",
           "note": "After sorting by start, any interval that overlaps the last merged one must come next, so one pass suffices."}]
    for i, (a, b) in enumerate(iv):
        if out and a <= out[-1][1]:
            old = out[-1][1]
            out[-1][1] = max(old, b)
            note = f"{a}-{b} starts at {a} ≤ {old}, the end of the last merged interval: extend that end to max({old}, {b}) = {out[-1][1]}."
        else:
            out.append([a, b])
            note = f"{a}-{b} starts after the last merged end" + (f" ({out[-2][1]})" if len(out) > 1 else "") + ": start a new merged interval."
        fr.append({"cells": cells, "ptr": {"i": i}, "tone": {"good": list(range(i + 1))},
                   "rows": [{"label": "merged", "items": [f"{x}-{y}" for x, y in out]}], "vars": f"{len(out)} merged so far", "note": note})
    fr.append({"cells": cells, "rows": [{"label": "merged", "items": [f"{x}-{y}" for x, y in out]}], "vars": "O(n log n) for the sort, O(n) for the pass",
               "note": f"Result: {[tuple(x) for x in out]}. Touching intervals (end == next start) are merged here because the test is ≤; say which you choose."})
    return fr


T_MERGE = TRACE("array", "Merge intervals, step by step",
                "Cells are the intervals after sorting by start; the row underneath is the merged output so far.",
                merge_frames([(8, 10), (1, 3), (2, 6), (15, 18), (17, 20), (6, 7)]))

PROBLEMS = [
    PROB("1", "Beginner", "FizzBuzz that returns, not prints",
         "Return a list of strings for 1..n: \"Fizz\" for multiples of 3, \"Buzz\" for 5, \"FizzBuzz\" for both, otherwise the number.",
         "n = 5 → [\"1\", \"2\", \"Fizz\", \"4\", \"Buzz\"].", "0 ≤ n ≤ 10⁵.",
         ["Check the combined case first, or build the string from parts.", "Returning a list makes the function testable; printing does not."],
         '''
def fizzbuzz(n: int) -> list[str]:
    out = []
    for i in range(1, n + 1):
        s = ("Fizz" if i % 3 == 0 else "") + ("Buzz" if i % 5 == 0 else "")
        out.append(s or str(i))
    return out

assert fizzbuzz(0) == []
assert fizzbuzz(15)[-1] == "FizzBuzz" and fizzbuzz(15)[2] == "Fizz" and fizzbuzz(15)[9] == "Buzz"
print(fizzbuzz(15))
''',
         ["O(n) time and output. Building from parts avoids the classic ordering bug where `% 3` is checked before `% 15` and FizzBuzz never prints."],
         "Make the rules configurable ({3: \"Fizz\", 5: \"Buzz\", 7: \"Bazz\"}) without touching the loop; stream results with a generator for huge n."),
    PROB("2", "Beginner", "Reverse the digits of an integer, keeping the sign",
         "Reverse the decimal digits of x. Return 0 if the result does not fit in a signed 32-bit integer.",
         "123 → 321, −120 → −21, 0 → 0, 1534236469 → 0.", "−2³¹ ≤ x < 2³¹.",
         ["Work with abs(x) and put the sign back.", "Python ints never overflow, so check the 32-bit range explicitly."],
         '''
def reverse_int(x: int) -> int:
    sign = -1 if x < 0 else 1
    r = sign * int(str(abs(x))[::-1])
    return r if -2**31 <= r < 2**31 else 0

def reverse_int_math(x: int) -> int:
    sign, x, r = (-1 if x < 0 else 1), abs(x), 0
    while x:
        x, d = divmod(x, 10)
        r = r * 10 + d
    r *= sign
    return r if -2**31 <= r < 2**31 else 0

for x in (123, -120, 0, 1534236469, -2**31, 2**31 - 1, 7):
    assert reverse_int(x) == reverse_int_math(x)
    print(x, "->", reverse_int(x))
''',
         ["Both versions agree; the arithmetic one is what an interviewer may ask for when strings are not allowed. O(d) for d digits."],
         "Without big integers (in C or Java), detect overflow before multiplying by 10; palindrome check without converting to a string."),
    PROB("3", "Easy", "Best time to buy and sell a stock once",
         "Given daily prices, return the largest profit from one buy followed by one later sell, or 0.",
         "[7, 1, 5, 3, 6, 4] → 5 (buy at 1, sell at 6). [7, 6, 4, 3, 1] → 0.", "1 ≤ n ≤ 10⁵.",
         ["Brute force tries every pair: O(n²).", "Scan once, remembering the cheapest price so far; each day's best sale is price − cheapest."],
         '''
import random

def max_profit(prices):
    lowest, best = float("inf"), 0
    for p in prices:
        lowest = min(lowest, p)
        best = max(best, p - lowest)
    return best

def brute(prices):
    return max([prices[j] - prices[i] for i in range(len(prices)) for j in range(i + 1, len(prices))] + [0])

rng = random.Random(1)
for _ in range(3000):
    ps = [rng.randint(1, 20) for _ in range(rng.randint(1, 10))]
    assert max_profit(ps) == brute(ps)
print(max_profit([7, 1, 5, 3, 6, 4]), max_profit([7, 6, 4, 3, 1]), "| 3,000 random cases match")
''',
         ["One pass, O(n) time and O(1) space. This is Kadane's algorithm on the day-to-day differences."],
         "Unlimited transactions (sum every rise); at most two transactions (four running states); a cooldown day or fee (state-machine DP)."),
    PROB("4", "Easy", "Majority element in O(1) space",
         "Return the value that appears more than n/2 times. It is guaranteed to exist.",
         "[2, 2, 1, 1, 1, 2, 2] → 2.", "1 ≤ n ≤ 5 × 10⁴.",
         ["A Counter works in O(n) space.", "Boyer–Moore voting: pair off different values; the majority survives."],
         '''
import random
from collections import Counter

def majority(nums):
    candidate, count = None, 0
    for x in nums:
        if count == 0:
            candidate = x
        count += 1 if x == candidate else -1
    return candidate

rng = random.Random(2)
for _ in range(3000):
    n = rng.randint(1, 15); m = rng.randint(0, 3)
    nums = [m] * (n // 2 + 1) + [rng.randint(0, 3) for _ in range(n - n // 2 - 1)]
    rng.shuffle(nums)
    assert majority(nums) == Counter(nums).most_common(1)[0][0]
print(majority([2, 2, 1, 1, 1, 2, 2]), "| 3,000 random cases match Counter")
''',
         ["Each non-majority element can cancel at most one majority element, and there are more majority elements than all others together, so the majority is the last candidate standing. O(n) time, O(1) space."],
         "What if no majority is guaranteed? (A second pass to verify the count.) Elements appearing more than n/3 times (two candidates)."),
    PROB("5", "Easy", "Valid palindrome, ignoring case and punctuation",
         "Return whether s reads the same forwards and backwards considering only letters and digits, case-insensitively.",
         "\"A man, a plan, a canal: Panama\" → True; \"race a car\" → False.", "0 ≤ len(s) ≤ 2 × 10⁵.",
         ["Filtering into a new string is O(n) space.", "Two pointers from the ends, skipping non-alphanumeric characters, need O(1)."],
         '''
def is_pal(s: str) -> bool:
    i, j = 0, len(s) - 1
    while i < j:
        if not s[i].isalnum():
            i += 1
        elif not s[j].isalnum():
            j -= 1
        elif s[i].casefold() != s[j].casefold():
            return False
        else:
            i, j = i + 1, j - 1
    return True

def simple(s):
    t = [c.casefold() for c in s if c.isalnum()]
    return t == t[::-1]

for s in ["A man, a plan, a canal: Panama", "race a car", "", ".,", "0P", "Ab@bA"]:
    assert is_pal(s) == simple(s)
    print(repr(s), is_pal(s))
''',
         ["\"0P\" is the classic trap: digits count, and 0 is not P. O(n) time, O(1) extra space."],
         "Allow deleting at most one character (try skipping either side on the first mismatch); handle Unicode combining characters (normalise first)."),
    PROB("6", "Medium", "Merge overlapping intervals",
         "Given intervals [start, end], merge all overlapping ones and return them sorted.",
         "[[1, 3], [2, 6], [8, 10], [15, 18]] → [[1, 6], [8, 10], [15, 18]]. The trace above shows a longer case.", "1 ≤ n ≤ 10⁴; start ≤ end.",
         ["Sort by start.", "Compare each interval only with the last merged one."],
         '''
import random

def merge(intervals):
    out = []
    for a, b in sorted(intervals):
        if out and a <= out[-1][1]:
            out[-1][1] = max(out[-1][1], b)
        else:
            out.append([a, b])
    return out

def brute(intervals):                       # mark covered half-open unit cells, then read runs
    pts = set()
    for a, b in intervals:
        pts.update(range(2 * a, 2 * b + 1))  # doubled so that touching ends still connect
    out, run = [], None
    for x in sorted(pts):
        if run and x == run[1] + 1:
            run[1] = x
        else:
            if run: out.append([run[0] // 2, run[1] // 2])
            run = [x, x]
    if run: out.append([run[0] // 2, run[1] // 2])
    return out

rng = random.Random(3)
for _ in range(3000):
    iv = [[a, a + rng.randint(0, 4)] for a in (rng.randint(0, 15) for _ in range(rng.randint(1, 6)))]
    assert merge(iv) == brute(iv), iv
print(merge([[1, 3], [2, 6], [8, 10], [15, 18]]), merge([[1, 4], [4, 5]]), "| 3,000 random cases match")
''',
         ["Sorting dominates: O(n log n) time, O(n) for the output. The oracle works on a doubled number line so that [1, 4] and [4, 5] connect, matching the ≤ test."],
         "Insert one new interval into a sorted, merged list in O(n); minimum meeting rooms (sweep the sorted starts and ends, or a heap of end times)."),
    PROB("7", "Medium", "Longest palindromic substring",
         "Return the longest substring of s that is a palindrome.",
         "\"babad\" → \"bab\" (or \"aba\"); \"cbbd\" → \"bb\".", "1 ≤ len(s) ≤ 1000.",
         ["Every palindrome has a centre: a character, or the gap between two characters.", "Expand from each of the 2n − 1 centres while the ends match."],
         '''
import random

def longest_pal(s):
    best = (0, 0)
    for c in range(2 * len(s) - 1):
        i, j = c // 2, c // 2 + c % 2          # odd centres (i == j) and even ones (j = i + 1)
        while i >= 0 and j < len(s) and s[i] == s[j]:
            i, j = i - 1, j + 1
        if j - i - 1 > best[1] - best[0]:
            best = (i + 1, j)
    return s[best[0]:best[1]]

def brute(s):
    return max((s[i:j] for i in range(len(s)) for j in range(i + 1, len(s) + 1) if s[i:j] == s[i:j][::-1]), key=len, default="")

rng = random.Random(4)
for _ in range(2000):
    s = "".join(rng.choice("ab") for _ in range(rng.randint(1, 12)))
    assert len(longest_pal(s)) == len(brute(s)) and longest_pal(s) == longest_pal(s)[::-1]
print(longest_pal("babad"), longest_pal("cbbd"), longest_pal("a"), "| 2,000 random cases match in length")
''',
         ["O(n²) time, O(1) space, against O(n³) for checking every substring. Several answers can tie, so the test compares lengths and checks the result is a palindrome."],
         "Count all palindromic substrings (same expansion, add up); Manacher's algorithm does it in O(n), rarely expected but worth naming."),
    PROB("8", "Medium", "Fewest coins to make an amount",
         "Given coin values (unlimited supply), return the fewest coins summing to amount, or −1.",
         "coins = [1, 2, 5], amount = 11 → 3 (5 + 5 + 1). coins = [2], amount = 3 → −1.", "1 ≤ len(coins) ≤ 12; 0 ≤ amount ≤ 10⁴.",
         ["Greedy (largest coin first) fails for coins like [1, 3, 4] and amount 6.", "dp[a] = 1 + min(dp[a − c]) over coins c ≤ a."],
         '''
def coin_change(coins, amount):
    INF = amount + 1
    dp = [0] + [INF] * amount
    for a in range(1, amount + 1):
        for c in coins:
            if c <= a and dp[a - c] + 1 < dp[a]:
                dp[a] = dp[a - c] + 1
    return dp[amount] if dp[amount] < INF else -1

def greedy(coins, amount):
    n = 0
    for c in sorted(coins, reverse=True):
        n += amount // c; amount %= c
    return n if amount == 0 else -1

print(coin_change([1, 2, 5], 11), coin_change([2], 3), coin_change([1], 0))
print("coins [1, 3, 4], amount 6: dp", coin_change([1, 3, 4], 6), "greedy", greedy([1, 3, 4], 6))
''',
         ["O(amount × len(coins)) time, O(amount) space. The greedy comparison shows why DP is needed: 4 + 1 + 1 uses three coins, 3 + 3 uses two."],
         "Count the number of ways (order does not matter: loop coins outside, amounts inside); reconstruct which coins were used; a coin system for which greedy is always optimal."),
    PROB("9", "Medium", "Kth largest element",
         "Return the kth largest value in an unsorted list (duplicates count separately).",
         "[3, 2, 1, 5, 6, 4], k = 2 → 5.", "1 ≤ k ≤ n ≤ 10⁵.",
         ["Sorting is O(n log n).", "A min-heap of size k keeps the k largest seen so far: O(n log k).", "Quickselect averages O(n)."],
         '''
import heapq, random

def kth_heap(nums, k):
    h = nums[:k]; heapq.heapify(h)
    for x in nums[k:]:
        if x > h[0]:
            heapq.heapreplace(h, x)
    return h[0]

def kth_quickselect(nums, k, rng=random.Random(0)):
    target = len(nums) - k                      # index in ascending order
    a, lo, hi = nums[:], 0, len(nums) - 1
    while True:
        p = a[rng.randint(lo, hi)]              # random pivot: expected O(n)
        lt = [x for x in a[lo:hi + 1] if x < p]
        eq = [x for x in a[lo:hi + 1] if x == p]
        gt = [x for x in a[lo:hi + 1] if x > p]
        a[lo:hi + 1] = lt + eq + gt
        if target < lo + len(lt):
            hi = lo + len(lt) - 1
        elif target < lo + len(lt) + len(eq):
            return p
        else:
            lo = lo + len(lt) + len(eq)

rng = random.Random(5)
for _ in range(3000):
    nums = [rng.randint(0, 9) for _ in range(rng.randint(1, 12))]
    k = rng.randint(1, len(nums))
    assert kth_heap(nums, k) == kth_quickselect(nums, k) == sorted(nums)[-k]
print(kth_heap([3, 2, 1, 5, 6, 4], 2), "| 3,000 random cases: heap, quickselect and sorting agree")
''',
         ["Heap: O(n log k) time, O(k) space, works on a stream. Quickselect: O(n) expected, O(n²) worst case with unlucky pivots, which a random pivot makes vanishingly unlikely. The three-way partition handles many duplicates."],
         "The k largest themselves, not just the kth (the heap holds them); a stream too large for memory (the heap); median of medians for a guaranteed O(n)."),
    PROB("10", "Hard", "Trapping rain water",
         "Given bar heights, return how much water is trapped between them after rain.",
         "[0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1] → 6.", "1 ≤ n ≤ 2 × 10⁴.",
         ["Water above bar i is min(max to the left, max to the right) − height[i].", "Prefix and suffix maxima give O(n) with O(n) space.", "Two pointers: the side with the smaller max is settled, so O(1) space."],
         '''
import random

def trap(h):
    i, j = 0, len(h) - 1
    left_max = right_max = water = 0
    while i < j:
        if h[i] < h[j]:                          # the left side is bounded by the right
            left_max = max(left_max, h[i]); water += left_max - h[i]; i += 1
        else:
            right_max = max(right_max, h[j]); water += right_max - h[j]; j -= 1
    return water

def brute(h):
    return sum(max(0, min(max(h[:i + 1]), max(h[i:])) - h[i]) for i in range(len(h)))

rng = random.Random(6)
for _ in range(3000):
    h = [rng.randint(0, 5) for _ in range(rng.randint(1, 12))]
    assert trap(h) == brute(h)
print(trap([0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]), trap([4, 2, 0, 3, 2, 5]), "| 3,000 random cases match")
''',
         ["If h[i] < h[j], the water at i is limited by left_max, because the right side has a bar at least h[j] > h[i]. So the smaller side can be settled and moved. O(n) time, O(1) space; the brute force is O(n²)."],
         "The 2-D version (heights on a grid) needs a min-heap from the border inwards; explain why the 1-D two-pointer argument does not carry over."),
    PROB("11", "Hard", "Running median of a stream",
         "Support add(x) and median() for a stream of numbers, both faster than sorting each time.",
         "add 5, 15, 1, 3 → medians 5, 10, 5, 4.", "Up to 10⁵ operations.",
         ["Keep the lower half in a max-heap and the upper half in a min-heap.", "Rebalance so the sizes differ by at most one."],
         '''
import heapq, random, statistics

class RunningMedian:
    def __init__(self):
        self.lo, self.hi = [], []                 # lo is a max-heap (negated), hi a min-heap
    def add(self, x):
        heapq.heappush(self.lo, -x)
        heapq.heappush(self.hi, -heapq.heappop(self.lo))   # move lo's max up
        if len(self.hi) > len(self.lo):
            heapq.heappush(self.lo, -heapq.heappop(self.hi))
    def median(self):
        if len(self.lo) > len(self.hi):
            return -self.lo[0]
        return (-self.lo[0] + self.hi[0]) / 2

rm, seen = RunningMedian(), []
for x in [5, 15, 1, 3]:
    rm.add(x); seen.append(x)
print([statistics.median(seen[:i + 1]) for i in range(4)])
rng = random.Random(7)
rm, seen = RunningMedian(), []
for _ in range(3000):
    x = rng.randint(-50, 50); rm.add(x); seen.append(x)
    assert rm.median() == statistics.median(seen)
print("3,000 additions: median matches statistics.median after every one")
''',
         ["add is O(log n), median O(1). Pushing through lo into hi and back keeps every element of lo ≤ every element of hi without any comparisons of your own."],
         "Remove arbitrary elements (lazy deletion with a counter); a sliding-window median; approximate medians for huge streams (t-digest, reservoir sampling)."),
    PROB("12", "Hard", "Word ladder: shortest transformation",
         "Change begin into end one letter at a time, every intermediate word in the word list. Return the number of words in the shortest sequence, or 0.",
         "hit → hot → dot → dog → cog: 5.", "Up to 5,000 words of equal length ≤ 10.",
         ["Words are nodes; one-letter differences are edges; shortest path in an unweighted graph is BFS.", "Comparing every pair is O(n² L). Bucket words by patterns like h*t instead."],
         '''
from collections import defaultdict, deque

def ladder(begin, end, words):
    words = set(words)
    if end not in words:
        return 0
    buckets = defaultdict(list)
    for w in words | {begin}:
        for i in range(len(w)):
            buckets[w[:i] + "*" + w[i + 1:]].append(w)
    dist, q = {begin: 1}, deque([begin])
    while q:
        w = q.popleft()
        if w == end:
            return dist[w]
        for i in range(len(w)):
            for nxt in buckets[w[:i] + "*" + w[i + 1:]]:
                if nxt not in dist:
                    dist[nxt] = dist[w] + 1; q.append(nxt)
    return 0

wl = ["hot", "dot", "dog", "lot", "log", "cog"]
print(ladder("hit", "cog", wl), ladder("hit", "cog", wl[:-1]), ladder("a", "c", ["a", "b", "c"]))
''',
         ["Building buckets is O(n L²) (L patterns per word, each L characters); BFS visits each word once. Marking words when enqueued, not when dequeued, keeps the queue small."],
         "Return all shortest sequences (BFS layers recording parents, then backtrack); bidirectional BFS to cut the search roughly to its square root."),
    PROB("13", "Expert", "Regular expression matching with . and *",
         "Return whether pattern p matches the whole of s, where . matches any character and x* matches zero or more x.",
         "(\"aa\", \"a*\") → True; (\"ab\", \".*\") → True; (\"mississippi\", \"mis*is*p*.\") → False.", "len(s), len(p) ≤ 20; * always follows a character.",
         ["Define match(i, j): does s[i:] match p[j:]?", "If p[j + 1] is *, either skip x* entirely or, if s[i] matches x, consume one character and stay at j."],
         '''
import random, re
from functools import cache

def is_match(s, p):
    @cache
    def m(i, j):
        if j == len(p):
            return i == len(s)
        first = i < len(s) and p[j] in (s[i], ".")
        if j + 1 < len(p) and p[j + 1] == "*":
            return m(i, j + 2) or (first and m(i + 1, j))
        return first and m(i + 1, j + 1)
    return m(0, 0)

rng = random.Random(8)
for _ in range(5000):
    s = "".join(rng.choice("ab") for _ in range(rng.randint(0, 6)))
    p = ""
    for _ in range(rng.randint(0, 5)):
        p += rng.choice("ab.") + ("*" if rng.random() < 0.4 else "")
    assert is_match(s, p) == (re.fullmatch(p, s) is not None), (s, p)
print(is_match("aa", "a*"), is_match("ab", ".*"), is_match("mississippi", "mis*is*p*."), "| 5,000 random cases match re.fullmatch")
''',
         ["Memoised over (i, j): O(len(s) × len(p)) states, each O(1). Python's own re module is the oracle, restricted to the same two metacharacters."],
         "Add + and ?; wildcard matching with ? and * (a different * meaning); why backtracking regex engines can take exponential time on some patterns (catastrophic backtracking)."),
    PROB("14", "Expert", "Time-based key-value store",
         "Implement set(key, value, timestamp) and get(key, timestamp), where get returns the value set at the largest timestamp ≤ the given one, or \"\".",
         "set(\"foo\", \"bar\", 1); get(\"foo\", 1) → \"bar\"; get(\"foo\", 3) → \"bar\"; set(\"foo\", \"bar2\", 4); get(\"foo\", 4) → \"bar2\"; get(\"foo\", 0) → \"\".", "Timestamps for a key arrive in increasing order; up to 2 × 10⁵ calls.",
         ["Per key, keep parallel lists of timestamps and values.", "bisect_right(times, t) − 1 is the index of the latest timestamp ≤ t."],
         '''
import bisect, random
from collections import defaultdict

class TimeMap:
    def __init__(self):
        self.times, self.vals = defaultdict(list), defaultdict(list)
    def set(self, key, value, t):
        self.times[key].append(t); self.vals[key].append(value)     # t increases per key
    def get(self, key, t):
        i = bisect.bisect_right(self.times[key], t) - 1
        return self.vals[key][i] if i >= 0 else ""

tm = TimeMap(); tm.set("foo", "bar", 1)
out = [tm.get("foo", 1), tm.get("foo", 3)]; tm.set("foo", "bar2", 4)
print(out + [tm.get("foo", 4), tm.get("foo", 5), tm.get("foo", 0), tm.get("nope", 9)])

rng = random.Random(9)
tm, log = TimeMap(), []
t = 0
for _ in range(5000):
    t += rng.randint(0, 2)
    k = rng.choice("xyz")
    if rng.random() < 0.5:
        if not any(kk == k and tt == t for kk, tt, _ in log[-3:]):   # one value per (key, time)
            v = rng.random(); tm.set(k, v, t); log.append((k, t, v))
    else:
        q = rng.randint(0, t)
        want = next((v for kk, tt, v in reversed(log) if kk == k and tt <= q), "")
        assert tm.get(k, q) == want
print("5,000 random operations match a linear scan of the history")
''',
         ["set is O(1), get is O(log m) for m versions of the key. The oracle scans the whole history backwards, which is O(n) per query but obviously correct."],
         "Timestamps arriving out of order (insort, or a balanced tree); deleting old versions to bound memory; how a database implements this (MVCC)."),
]

OUTPUT_Q = [
    DRILL("15", "Output: what does this print?", "intermediate", [
        code("o1.py", '''
a = [1, 2, 3]
b = a
a = a + [4]
b += [5]
print(a, b)
''', out=False),
        DISCLOSE("**Answer**", code("o1_answer.py", '''
a = [1, 2, 3]
b = a
a = a + [4]
b += [5]
print(a, b)
'''), P("`a = a + [4]` builds a new list and rebinds a, so b still names the original. `b += [5]` extends that original in place. a and b are now different lists.")),
    ], prompt=[P("Predict, then open the answer.")], kind="predict"),
    DRILL("16", "Output: what does this print?", "advanced", [
        code("o2.py", '''
def gen():
    try:
        yield 1
        yield 2
    finally:
        print("cleanup")

g = gen()
print(next(g))
g.close()
print(list(gen()))
''', out=False),
        DISCLOSE("**Answer**", code("o2_answer.py", '''
def gen():
    try:
        yield 1
        yield 2
    finally:
        print("cleanup")

g = gen()
print(next(g))
g.close()
print(list(gen()))
'''), P("close() raises GeneratorExit at the paused yield, so the finally block runs: \"cleanup\" prints before the second generator starts. The second generator runs to completion, printing \"cleanup\" again before list returns.")),
    ], prompt=[P("Predict, then open the answer.")], kind="predict"),
    DRILL("17", "Output: what does this print?", "intermediate", [
        code("o3.py", '''
x = 10
def f():
    print(x)
    x = 20
try:
    f()
except Exception as e:
    print(type(e).__name__)
''', out=False),
        DISCLOSE("**Answer**", code("o3_answer.py", '''
x = 10
def f():
    print(x)
    x = 20
try:
    f()
except Exception as e:
    print(type(e).__name__)
'''), P("Because f assigns to x anywhere in its body, x is local throughout f, so print(x) reads a local that has no value yet: UnboundLocalError (a subclass of NameError). `global x` or a different name fixes it.")),
    ], prompt=[P("Predict, then open the answer.")], kind="predict"),
]

DEBUG_Q = [
    DRILL("18", "Debugging: this cache never hits. Why?", "intermediate", [
        code("d1.py", '''
from functools import lru_cache

@lru_cache(maxsize=128)
def total(items):
    return sum(items)

try:
    print(total([1, 2, 3]))
except TypeError as e:
    print("TypeError:", e)
'''),
        HINTS("Read the error: what does lru_cache do with the arguments?"),
        DISCLOSE("**Answer**", code("d1_fixed.py", '''
from functools import lru_cache

@lru_cache(maxsize=128)
def total(items: tuple) -> int:
    return sum(items)

print(total((1, 2, 3)), total((1, 2, 3)), total.cache_info())
'''), P("lru_cache stores arguments as dict keys, so they must be hashable; a list is not. Pass a tuple (or convert inside a thin wrapper). The question's premise, \"never hits\", was wrong: it never ran. Reading the actual error first saves time.")),
    ]),
    DRILL("19", "Debugging: the sort is \"random\" for equal scores", "intermediate", [
        code("d2.py", '''
players = [("di", 95), ("cy", 90), ("ana", 95), ("bo", 90)]
by_score = sorted(players, key=lambda p: p[1], reverse=True)
print(by_score)
'''),
        HINTS("Python's sort is stable. Is the order of ties really random, or is it the input order?", "What should break ties?"),
        DISCLOSE("**Answer**", code("d2_fixed.py", '''
players = [("di", 95), ("cy", 90), ("ana", 95), ("bo", 90)]
print(sorted(players, key=lambda p: (-p[1], p[0])))
'''), P("Ties keep their input order because the sort is stable, so the output changes whenever the input order does, which looks random. Make the order total: score descending, then name ascending.")),
    ]),
]

lesson = {
    "id": "a5.1",
    "lede": "Fourteen interview problems from **Beginner to Expert**, chosen not to repeat the worked lessons, plus output-prediction and debugging rounds. Each has a statement, examples and constraints, **graded hints**, then a solution that is **tested against a brute force or a library oracle on thousands of random inputs**, its complexity, and the follow-ups an interviewer asks after you get it working. Attempt each before opening anything.",
    "objectives": [
        "Solve unseen problems by naming the pattern from the constraints",
        "Explain a brute force, then the optimisation and why it is correct",
        "Test your own solution against an oracle before calling it done",
        "State time and space complexity and the worst case honestly",
        "Answer the follow-up questions that turn a solved problem into a discussion",
    ],
    "prerequisites": ["a1.3", "a1.4", "a1.5", "a2.2"],
    "blocks": [
        H2("01", "how", "How to use the bank", "Levels, timing and the order of work"),
        TABLE(["Level", "Expect to", "Target time", "Filter level"], [
            ["Beginner", "Write clean, testable code for a direct task", "10 min", "beginner"],
            ["Easy", "Spot the one-pass idea", "15 min", "beginner"],
            ["Medium", "Choose between two or three known patterns", "25 min", "intermediate"],
            ["Hard", "Prove why the optimisation is correct", "35 min", "advanced"],
            ["Expert", "Design state or a structure from scratch", "45 min", "expert"],
        ], caption="The drill bar's level filter uses four levels; Beginner and Easy share \"beginner\". Mark each problem Solved, Shaky or Missed so your review queue can bring it back."),
        CALLOUT("insight", "The order of work in every interview answer",
                "Restate the problem and ask about edge cases. Give the brute force and its cost. Find the repeated work and remove it. Code the better version. Test it on the examples, then on an edge case, out loud. State the complexity. Every solution below follows this order."),
        CALLOUT("trap", "Coding before you understand the constraints",
                "n ≤ 20 allows exponential search; n ≤ 10⁴ allows O(n²); n ≤ 10⁵ or more needs O(n log n) or better. Reading the constraints first often tells you the intended approach, and starting to type before asking about duplicates, negatives or empty input is the most common reason a correct-looking solution fails."),

        H2("02", "bank", "The bank", "Beginner to Expert"),
        T_MERGE,
        *PROBLEMS,

        H2("03", "rounds", "Output and debugging rounds", "Read code precisely"),
        *OUTPUT_Q,
        *DEBUG_Q,

        {"t": "exercise", "kind": "Mock question", "title": "Explain your solution as you would aloud", "difficulty": "intermediate", "minutes": 20,
         "body": [P("Pick one Medium problem you solved. Without looking, write the five-part explanation you would give in an interview: the brute force and its cost, the insight, the algorithm, a test you ran, and the complexity. Then compare it with the model answer below, written for problem 6.")],
         "requirements": [
             "Brute force stated with its complexity",
             "The key insight in one sentence",
             "At least one edge case tested",
             "Time and space complexity with a reason",
         ],
         "hint": "If you cannot state the insight in one sentence, you do not yet know why the solution works.",
         "solution": solution("q6_explained.py", '''
def merge(intervals):
    out = []
    for a, b in sorted(intervals):
        if out and a <= out[-1][1]:
            out[-1][1] = max(out[-1][1], b)
        else:
            out.append([a, b])
    return out

tests = {
    "example": ([[1, 3], [2, 6], [8, 10], [15, 18]], [[1, 6], [8, 10], [15, 18]]),
    "touching": ([[1, 4], [4, 5]], [[1, 5]]),
    "contained": ([[1, 10], [2, 3]], [[1, 10]]),
    "unsorted": ([[5, 6], [1, 2]], [[1, 2], [5, 6]]),
    "single": ([[3, 3]], [[3, 3]]),
}
for name, (given, want) in tests.items():
    assert merge(given) == want, name
    print(f"{name:10} ok")
''', [
             P("**Brute force.** Compare every pair repeatedly and merge until nothing changes: O(n²) per pass, up to n passes."),
             P("**Insight.** After sorting by start, an interval can only overlap the most recent merged one, so one pass with a stack of results is enough."),
             P("**Tests.** The example, touching ends (decide and say: merged), one interval inside another (the max in the update matters), unsorted input and a single interval."),
             P("**Complexity.** O(n log n) time for the sort; the pass is O(n). O(n) space for the output (O(log n) to O(n) for the sort itself)."),
         ])},

        CALLOUT("scenario", "A candidate who solved it and still did not pass",
                "**Symptom.** A candidate produced a correct O(n) solution for trapping rain water in 15 minutes and was rejected.",
                "**Mechanism.** The feedback: they typed silently, did not test before saying \"done\", which hid a bug on an empty list, and could not explain why the two-pointer step was correct when asked. The interviewer had no evidence of reasoning, only of recall.",
                "**Fix.** Practise the five-part explanation in this lesson's exercise. Say the invariant out loud (\"the smaller side is bounded by the other side's maximum\"), and run the examples and an empty input before declaring the solution finished."),
    ],
    "takeaways": [
        "Read the **constraints** first; they usually name the intended complexity.",
        "Say the **brute force** and its cost before optimising.",
        "Name the **pattern**: one pass with a running value, two pointers, heap, DP, BFS.",
        "State the **invariant** that makes the optimisation correct.",
        "**Test** on the examples and an edge case before saying done.",
        "Check against a **brute-force oracle** when practising; the bank's solutions all do.",
        "Give **time and space** complexity, and the worst case when it differs from the average.",
        "Prepare for **follow-ups**: streaming input, no extra space, all answers instead of one.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "Constraints say n ≤ 10⁵. Which complexity should you aim for?",
         "options": ["O(2ⁿ) is still fine", "O(n log n) or less", "O(n²) will be fast", "O(n³) with pruning"], "answer": 1,
         "why": "10⁵ squared is 10¹⁰ operations, far too slow in Python; n log n is about 1.7 × 10⁶."},
        {"stem": "Why does greedy fail for coins [1, 3, 4] and amount 6?",
         "options": ["It returns −1 though 6 can be made", "It takes 4+1+1; 3+3 is fewer", "It loops forever on this coin set", "It is not allowed to reuse a coin"], "answer": 1,
         "why": "Taking the largest coin first is not always optimal for arbitrary coin systems; DP tries every last coin."},
        {"stem": "In the two-heap running median, what is the invariant?",
         "options": ["Both heaps are kept as fully sorted lists", "Low heap ≤ high heap; sizes differ by ≤ 1", "The high heap holds only the newest items", "The low heap is always larger by exactly two"], "answer": 1,
         "why": "With that invariant the median is the top of the low heap, or the mean of both tops, in O(1)."},
        {"stem": "What does `a = a + [4]` do when b also names the list?",
         "options": ["Extends the one list both names share", "Builds a new list; b is unchanged", "Raises TypeError for list + list here", "Makes b point to the new list as well"], "answer": 1,
         "why": "+ builds a new list and rebinds only a. += would extend the shared list in place."},
    ]},
    "interview": {"title": "In an interview", "sub": "Meta-questions about how you solve problems.", "questions": [
        {"level": "core", "q": "You do not know how to solve the problem. What do you do?",
         "strong": "Brute force first, small examples, look for repeated work, talk throughout.",
         "answer": [P("Restate it, work two or three small examples by hand, and write the brute force with its complexity. Then look for repeated work in it (sorting, a hash map, a running value, a heap) and say each idea out loud as you test it. A clear brute force plus a reasoned attempt at optimisation is far better than silence.")]},
        {"level": "core", "q": "How do you test your solution in an interview without a computer?",
         "strong": "Trace the examples, then an edge case, tracking variables.",
         "answer": [P("Trace the given example through the code line by line, writing the key variables, then an edge case: empty input, one element, all equal, negatives. Many bugs appear only at the boundaries, so choose cases that hit them.")]},
        {"level": "advanced", "q": "Your solution is O(n log n). The interviewer asks whether O(n) is possible. How do you answer?",
         "strong": "Consider the lower bound, the specific structure of the input, and trade-offs.",
         "answer": [P("Ask what the n log n comes from: if it is a sort, can the problem avoid full ordering (hashing, bucket counts for bounded values, quickselect for one rank)? If the answer depends on comparisons of arbitrary values, a lower bound may apply. Say what an O(n) version would cost in memory or code clarity, and whether it is worth it.")]},
    ]},
}

emit(lesson, "courses/practice/lessons/academy/05_assess/a5.1.js", "Interview Bank")
