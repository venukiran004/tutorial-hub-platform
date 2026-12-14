"""Academy 0.1 — How to Practise: the roadmap, the method and the record."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from pk import CALLOUT, DISCLOSE, DRILL, H2, HINTS, P, TABLE, TRACE, UL, code, emit, solution  # noqa: E402


# ------------------------------------------------------------ the trace
def second_largest_frames(a):
    frames = []
    first = second = None
    frames.append({"cells": a, "vars": "first = None, second = None",
                   "note": "Start with no candidates. None, not 0 or −∞, so a list of negatives and a list that is too short both stay correct."})
    for i, x in enumerate(a):
        fi = a.index(first) if first is not None else None
        if first is None or x > first:
            first, second = x, first
            why = f"{x} beats the largest so far, so the old largest ({second}) drops to second place." if second is not None else f"{x} is the first value: it becomes the largest."
        elif x != first and (second is None or x > second):
            second = x
            why = f"{x} is below the largest ({first}) and above the second ({'None' if second is None else second}): it is the new second."
        else:
            why = f"{x} changes nothing: " + ("it equals the largest, and the problem asks for the second largest DISTINCT value." if x == first else f"it is not above the second ({second}).")
        tone = {"good": [j for j, v in enumerate(a) if v == first][:1]}
        if second is not None:
            tone["accent"] = [j for j, v in enumerate(a) if v == second][:1]
        frames.append({"cells": a, "ptr": {"i": i}, "tone": tone,
                       "vars": f"first = {first}, second = {second}", "note": why})
    frames.append({"cells": a, "tone": {"good": [a.index(first)], "accent": [a.index(second)]},
                   "vars": f"answer = {second}",
                   "note": f"One pass, two variables: O(n) time, O(1) extra space. The answer is {second}."})
    return frames


TR = TRACE("array", "One pass with two variables: the second largest distinct value",
           "Green is the largest seen so far, blue the second. Step through and watch the two places where beginners go wrong: the repeated 9, which must not become the second largest, and the 8 that arrives after the 9 and still has to be considered.",
           second_largest_frames([4, 9, 2, 9, 8, 1]))

METHOD = code("second_largest.py", '''
import random

def second_largest_sorted(nums):
    """Approach 1, the oracle: obviously right, O(n log n)."""
    distinct = sorted(set(nums), reverse=True)
    return distinct[1] if len(distinct) >= 2 else None

def second_largest_two_pass(nums):
    """Approach 2: find the max, then the max of what is below it. O(n), two passes."""
    if not nums:
        return None
    top = max(nums)
    below = [x for x in nums if x < top]
    return max(below) if below else None

def second_largest(nums):
    """Approach 3: one pass, two variables. O(n) time, O(1) extra space."""
    first = second = None
    for x in nums:
        if first is None or x > first:
            first, second = x, first
        elif x != first and (second is None or x > second):
            second = x
    return second

# edge cases first, each with the answer agreed before coding
cases = {(): None, (5,): None, (7, 7, 7): None, (3, 1): 1, (-5, -2, -9): -5,
         (4, 9, 2, 9, 8, 1): 8, (1, 2, 3, 4): 3, (4, 3, 2, 1): 3}
for nums, want in cases.items():
    for f in (second_largest_sorted, second_largest_two_pass, second_largest):
        assert f(list(nums)) == want, (f.__name__, nums)
print(f"{len(cases)} hand-picked cases agree across all three approaches")

rng = random.Random(0)
for _ in range(20_000):                       # random small lists, many duplicates
    nums = [rng.randint(-5, 5) for _ in range(rng.randint(0, 8))]
    assert second_largest(nums) == second_largest_sorted(nums), nums
print("20,000 random lists: the one-pass version matches the oracle")
''')

TIMING = code("which_is_faster.py", '''
import random, time

def second_largest_sorted(nums):
    distinct = sorted(set(nums), reverse=True)
    return distinct[1] if len(distinct) >= 2 else None

def second_largest(nums):
    first = second = None
    for x in nums:
        if first is None or x > first:
            first, second = x, first
        elif x != first and (second is None or x > second):
            second = x
    return second

for n in (10_000, 100_000, 1_000_000):
    nums = [random.random() for _ in range(n)]
    t = time.perf_counter(); second_largest_sorted(nums); a = time.perf_counter() - t
    t = time.perf_counter(); second_largest(nums); b = time.perf_counter() - t
    print(f"n = {n:>9,}   sort the set: {a * 1e3:7.1f} ms   one pass: {b * 1e3:6.1f} ms")
''', caption="One run on the machine that built this page. Read the ratio, not the milliseconds: on your machine both columns change together.")

BUDGET = code("budget.py", '''
import time

def loop(n):
    total = 0
    for i in range(n):
        total += i
    return total

n = 10_000_000
t = time.perf_counter(); loop(n); dt = time.perf_counter() - t
print(f"{n:,} loop iterations in {dt:.2f} s: about {n / dt / 1e6:.0f} million simple steps per second")
''', caption="CPython runs tens of millions of simple bytecode-level steps per second, not the billions a compiled language manages. Judges' time limits are usually set for 10⁷ to 10⁸ operations in a compiled language, so a Python solution needs the right complexity with room to spare.")

COSTS = code("builtin_costs.py", '''
import time
from collections import deque

def per_op(make, op, n, reps=2000):
    data = make(n)
    t = time.perf_counter()
    for _ in range(reps):
        op(data)
    return (time.perf_counter() - t) / reps * 1e6      # microseconds per operation

rows = [
    ("list.append(x) then pop()", lambda n: list(range(n)), lambda d: (d.append(0), d.pop())),
    ("list.insert(0, x) then pop(0)", lambda n: list(range(n)), lambda d: (d.insert(0, 0), d.pop(0))),
    ("deque.appendleft then popleft", lambda n: deque(range(n)), lambda d: (d.appendleft(0), d.popleft())),
    ("x in list (absent)", lambda n: list(range(n)), lambda d: -1 in d),
    ("x in set (absent)", lambda n: set(range(n)), lambda d: -1 in d),
]
print(f"{'operation':32} {'n = 10,000':>12} {'n = 100,000':>12}  ratio")
for name, make, op in rows:
    a, b = per_op(make, op, 10_000), per_op(make, op, 100_000)
    print(f"{name:32} {a:10.2f} µs {b:10.2f} µs  {b / a:5.1f}x")
''', caption="Ten times the data: an O(1) row stays near 1x, an O(n) row grows near 10x. That ratio is how you check a complexity claim by measurement.")

EX_SOL = solution("first_unique.py", '''
import random
from collections import Counter

def first_unique_brute(s):
    """Oracle: for each position, count that character across the whole string. O(n^2)."""
    for i, ch in enumerate(s):
        if s.count(ch) == 1:
            return i
    return -1

def first_unique(s):
    """Two passes over the string with a Counter: O(n) time, O(k) space for k distinct characters."""
    counts = Counter(s)
    for i, ch in enumerate(s):
        if counts[ch] == 1:
            return i
    return -1

cases = {"": -1, "a": 0, "aa": -1, "leetcode": 0, "loveleetcode": 2, "aabb": -1, "abcabd": 2}
for s, want in cases.items():
    assert first_unique(s) == first_unique_brute(s) == want, s
rng = random.Random(1)
for _ in range(20_000):
    s = "".join(rng.choice("abc") for _ in range(rng.randint(0, 9)))
    assert first_unique(s) == first_unique_brute(s), s
print("7 edge cases and 20,000 random strings agree with the oracle")
print(first_unique("loveleetcode"))
''', [
    P("**Understand.** Return the index of the first character that occurs exactly once, or −1. Ask: is it case-sensitive (yes), can the string be empty (yes, answer −1), what alphabet (any Unicode, so do not assume 26 letters)."),
    P("**Brute force.** For each position, count that character in the whole string: `s.count` is O(n), so O(n²) overall. It is the oracle."),
    P("**The waste.** The brute force recounts the same character every time it appears. Count every character once, up front, in a dictionary, and the second pass is a lookup per position: O(n) time, O(k) extra space."),
    P("**Edge cases tested:** empty string, one character, all repeated, the answer at index 0, at the end, and in the middle. The random strings use a three-letter alphabet so that repeats are common, which is where the bugs live."),
    P("**Follow-up an interviewer asks.** \"The characters arrive as a stream and you must answer after each one.\" Keep the counts plus an ordered set of the characters seen once (a dict used as an ordered set), and delete from it when a count reaches 2. The answer is its first key: O(1) per character."),
])

WARMUPS = [
    DRILL("W1", "Return the sum of the digits of a non-negative integer, without converting it to a string", "beginner", [
        HINTS("`n % 10` is the last digit; `n // 10` removes it.", "Loop while n is greater than 0. What should 0 return?"),
        DISCLOSE("**Solution**", code("digit_sum.py", '''
def digit_sum(n: int) -> int:
    if n < 0:
        raise ValueError("expected a non-negative integer")
    total = 0
    while n:
        n, d = divmod(n, 10)
        total += d
    return total

for n in (0, 7, 1234, 10**18 + 9):
    print(n, digit_sum(n), digit_sum(n) == sum(map(int, str(n))))
'''), P("O(d) for d digits, which is O(log n). `divmod` returns both parts at once. The string version, `sum(map(int, str(n)))`, is the oracle the check uses.")),
    ]),
    DRILL("W2", "Count the vowels in a string, treating upper and lower case the same", "beginner", [
        HINTS("Lower-case the string once, not once per character.", "A set of vowels makes each membership test O(1)."),
        DISCLOSE("**Solution**", code("vowels.py", '''
VOWELS = set("aeiou")

def count_vowels(s: str) -> int:
    return sum(ch in VOWELS for ch in s.lower())

for s in ("", "Python", "AEIOU aeiou", "rhythm"):
    print(repr(s), count_vowels(s))
'''), P("`True` counts as 1 in `sum`, so a generator of booleans counts matches. O(n) time and O(n) for the lower-cased copy; iterating and lower-casing each character instead would use O(1) extra space.")),
    ]),
    DRILL("W3", "Is a string a palindrome if you ignore case and everything that is not a letter or digit?", "intermediate", [
        HINTS("Clean first and compare with the reverse: correct, O(n) extra space.", "For O(1) extra space, move two pointers inwards and skip characters that are not alphanumeric."),
        DISCLOSE("**Solution**", code("palindrome.py", '''
def is_palindrome(s: str) -> bool:
    i, j = 0, len(s) - 1
    while i < j:
        if not s[i].isalnum():
            i += 1
        elif not s[j].isalnum():
            j -= 1
        elif s[i].lower() != s[j].lower():
            return False
        else:
            i, j = i + 1, j - 1
    return True

for s in ("A man, a plan, a canal: Panama", "race a car", "", ".,", "0P"):
    cleaned = [c.lower() for c in s if c.isalnum()]
    print(f"{s!r:35} {is_palindrome(s)!s:5}  oracle: {cleaned == cleaned[::-1]}")
'''), P("\"0P\" is the case that catches solutions which test only `isalpha`: digits count as characters here. The string \".,\" has no alphanumeric characters at all and is a palindrome, because there is nothing to disagree.")),
    ]),
]

lesson = {
    "id": "a0.1",
    "lede": "Reading solutions builds recognition; interviews and real work need production, which is a different skill. This lesson sets up the Academy: **a nine-level roadmap from first programs to interview-grade problems, an eight-step method for any problem you have not seen, run in full on one problem with three solutions, a trace and a stress test, the cost of Python's built-ins measured rather than recited, and a practice record that tracks what you solved, what was shaky and what you missed.**",
    "objectives": [
        "Place yourself on the nine-level roadmap and pick the next set to practise",
        "Apply the eight-step method to an unfamiliar problem, from restating it to a stress test",
        "Write a brute-force oracle and use it to check an optimised solution on random inputs",
        "Estimate whether a solution fits the time limit from n and the cost of Python's built-ins",
        "Use levels, marks and the review queue to practise what you are weakest at",
    ],
    "prerequisites": [],
    "blocks": [
        H2("01", "roadmap", "The roadmap", "Nine levels, each with a guided lesson and a bank of problems"),
        P("The course has two tracks. The **Academy** (this track) teaches: every lesson works problems in full, with brute force, optimisation, a trace, tests and complexity. The **Problem bank** drills: 2,882 problems, each once, with the answer and its real output folded away. Work the Academy lesson for a level, then take the bank sets for the same level until you can produce the solutions without looking."),
        TABLE(["Level", "You can…", "Academy", "Problem bank"], [
            ["1 · Logic and syntax", "write a loop, a condition and a function from a one-line description", "0.1, 1.1", "Basics, Numbers and Loops (1.1–1.3)"],
            ["2 · Fundamental problems", "solve number and text problems with the right built-ins", "1.1, 1.2", "Strings and Text (2.1–2.6)"],
            ["3 · Collections", "choose list, dict, set, Counter or deque by what the problem does", "1.3, 1.4", "Lists, List Algorithms, Dictionaries (3.1–5.4)"],
            ["4 · Functions, recursion, OOP", "write recursive and backtracking solutions and small class designs", "1.5, 1.6", "Functions, Functional Python, Classes (6.1–10.6)"],
            ["5 · Data structures and algorithms", "build linked lists, trees, heaps, tries and graphs, and use them", "2.1, 2.2", "Data Structures and Search, Graphs (21.1–22.5)"],
            ["6 · Advanced patterns", "debug, test and optimise code you did not write", "0.2, 3.1, 3.2", "Decorators to Internals (11.1–13.5)"],
            ["7 · Real-world engineering", "build log, CSV, retry, rate-limit and cache utilities with tests", "4.1, 4.2", "Errors and I/O to Production (14.1–23.6)"],
            ["8 · Interview assessments", "solve a medium problem in 25 minutes, talking, with tests", "5.1", "Scenario sets (23.7)"],
            ["9 · Optimisation and hard problems", "pass a timed mock and its follow-ups", "5.2", "Expert-level problems in any set (filter by level)"],
        ], "Prerequisites run down the table: a level assumes the ones above it. The DSA course teaches the algorithms that levels 5, 8 and 9 apply."),
        CALLOUT("note", "Learning exercises and interview problems are labelled differently",
                "Every bank problem carries a level: **beginner, intermediate, advanced or expert**. Problems in the Academy's interview bank (Lesson 5.1) are graded on the scale interviewers use, **Beginner, Easy, Medium, Hard, Expert**, and each says which kind of round it belongs to. A beginner learning exercise and an Easy interview problem are not the same thing: the second expects a tested, optimal solution in about fifteen minutes."),

        H2("02", "method", "The method, on one problem", "Second largest distinct value: three solutions, a trace and a stress test"),
        P("**The problem.** Given a list of integers, return the second largest *distinct* value, or `None` if there is none. It looks trivial, which is why it is a good first test of method: most first attempts fail an edge case."),
        TABLE(["Step", "What you do", "On this problem"], [
            ["1. Understand", "Restate it; ask what is unclear", "Distinct, so [7, 7, 7] has no answer. Negatives allowed. Return None, not 0, when there is no answer"],
            ["2. Examples", "Work small cases by hand, including edge cases", "[] → None, [5] → None, [7, 7, 7] → None, [−5, −2, −9] → −5, [4, 9, 2, 9, 8, 1] → 8"],
            ["3. Constraints", "Read n; set a target complexity", "n up to 10⁶: O(n log n) is fine, O(n) is better, O(n²) is out"],
            ["4. Brute force", "Write the obviously correct version and its cost", "Sort the distinct values, take index 1: O(n log n)"],
            ["5. Find the waste", "What does the brute force compute that you do not need?", "It orders every value; only the top two matter"],
            ["6. Optimise", "Remove the waste; state the new cost", "Track the top two in one pass: O(n) time, O(1) space"],
            ["7. Test", "Edge cases, then random inputs against the oracle", "8 hand cases and 20,000 random lists"],
            ["8. Analyse", "Final time and space, and when to prefer which version", "Below"],
        ]),
        TR,
        METHOD,
        P("**Line by line, the one-pass version.** `first = second = None` uses None as \"no value yet\", so negative inputs need no sentinel such as −∞. If `x` beats `first`, the old largest becomes the second: `first, second = x, first` does both at once, because the right-hand side is evaluated before either name is rebound. Otherwise `x` can only become the second, and only if it is not equal to `first` (distinct values) and beats the current second. The loop touches each element once: O(n) time, two variables of extra space."),
        TIMING,
        P("**Which to use.** At a million values the one pass wins by the ratio shown, and it would also work on a stream too large to hold in memory. The sorted version is shorter and obviously correct, so it is the right oracle and a fine answer when n is small and clarity matters more. In an interview, say both, write the one pass, and test it against the other."),
        CALLOUT("trap", "Three bugs the stress test catches in first attempts",
                "**Initialising to 0**: a list of negatives then returns 0, a value that is not in the list. **Forgetting `x != first`**: [9, 9, 8] returns 9 as the second largest. **Only updating `second` when `first` changes**: [4, 9, 8] misses the 8, which arrives after the maximum. All three pass the example [1, 2, 3, 4]."),

        H2("03", "costs", "What Python costs", "Turn n into a time budget before you write code"),
        BUDGET,
        TABLE(["n up to", "Target complexity", "Typical approach"], [
            ["10–12", "O(n!) or O(2ⁿ · n)", "Try every permutation or subset (backtracking, Lesson 1.5)"],
            ["20–25", "O(2ⁿ)", "Subsets with pruning, bitmasks"],
            ["500", "O(n³)", "Triple loop; Floyd–Warshall"],
            ["5,000", "O(n²)", "All pairs; simple dynamic programming"],
            ["10⁵–10⁶", "O(n log n) or O(n)", "Sort, heap, binary search, hash map, two pointers, sliding window"],
            ["10⁹ and more", "O(log n) or O(1)", "Binary search on the answer, arithmetic"],
        ], "From the measured rate above, a few times 10⁷ simple steps a second: an O(n²) loop at n = 10⁵ is 10¹⁰ steps, several minutes."),
        COSTS,
        TABLE(["Operation", "Cost", "Note"], [
            ["`list[i]`, `list.append`, `list.pop()`", "O(1) (append amortised)", "The list over-allocates, so most appends do not copy"],
            ["`list.insert(0, x)`, `list.pop(0)`, `x in list`", "O(n)", "Shifts or scans every element; use a deque or a set"],
            ["`dict[k]`, `k in dict`, `set.add`, `x in set`", "O(1) expected", "Hashing; O(n) only with pathological hashes"],
            ["`deque.appendleft`, `deque.popleft`", "O(1)", "The queue you want for BFS"],
            ["`heapq.heappush`, `heapq.heappop`", "O(log n)", "`heap[0]` is the minimum, in O(1)"],
            ["`sorted`, `list.sort`", "O(n log n)", "Timsort: O(n) on already-sorted input; stable"],
            ["`s + t` for strings", "O(len(s) + len(t))", "Strings are immutable; build with `''.join(parts)`"],
            ["`lst[a:b]`, `lst.copy()`", "O(b − a), O(n)", "A slice is a copy, not a view"],
        ], "The measurement above confirms four rows: append and popleft stay flat, insert(0) and membership in a list grow with n."),

        H2("04", "record", "Practising with the record", "Levels, marks and the review queue"),
        UL("**Attempt before you reveal.** Write your answer in an editor, run it, then open the solution and compare. Recognising a solution is not evidence you could have produced it.",
           "**Mark it honestly** with the buttons under every answer: *Solved* (yours worked and was as good), *Shaky* (worked with a hint, or was clearly worse), *Missed*. Marks stay in this browser.",
           "**Filter by level** in the bar at the top of a set, and use **Review** to show only the problems you marked Shaky or Missed.",
           "**The course page** shows your totals by level, your weakest sets, a streak and a review queue that links straight to each problem. Retry the queue after one day, three days and a week; a problem leaves it when you mark it Solved.",
           "**Time yourself** from level 6 on: 15 minutes for an Easy interview problem, 25 for a Medium."),
        P("Try the record on three warm-ups. Each has graded hints, folded separately from the solution."),
        *WARMUPS,
        CALLOUT("insight", "Why the brute force comes first, even when you know the trick",
                "It gives you a correct answer to fall back on, an oracle to test against, and a map of the waste you are about to remove. Saying it aloud in an interview takes thirty seconds and shows the interviewer you can reason about cost rather than recall a solution."),

        {"t": "exercise", "kind": "Challenge", "title": "First unique character, by the method", "difficulty": "core", "minutes": 25,
         "body": [P("Return the index of the first character in a string that occurs exactly once, or −1. Work all eight steps in writing before you code.")],
         "requirements": [
             "Restate the problem and list at least five edge cases with their answers",
             "Write an O(n²) oracle and say why it is correct",
             "Name the repeated work in the oracle and remove it, reaching O(n)",
             "Check your solution against the oracle on 20,000 random strings over a small alphabet",
             "State the time and space complexity, and answer the streaming follow-up",
         ],
         "hint": "The oracle recounts a character every time it meets it. Count every character once, then look each position up.",
         "solution": EX_SOL},

        CALLOUT("scenario", "A screening call: the candidate who had read 400 solutions",
                "**Symptom.** A candidate who had read solutions to hundreds of problems was asked for the second largest distinct value in a list. They wrote `sorted(nums)[-2]` at once and declared it done.",
                "**What the interviewer saw.** The code returns 9 for [9, 9, 8] and fails on a list of one element. Asked for a faster version, the candidate initialised `second = 0` and returned 0 for [−5, −2]. They had recognised the problem, not solved it: no restatement, no edge cases, no test.",
                "**What would have passed.** Thirty seconds of clarifying (\"distinct? what if there is no answer?\"), the sorted-set version as the stated brute force, the one pass with None sentinels, and a trace of [9, 9, 8] and [−5, −2] before saying \"done\". The method in this lesson is that sequence, made a habit."),
    ],
    "takeaways": [
        "The Academy teaches each level with worked problems; the **problem bank** drills it. Do both, in that order.",
        "Solve by **method**: understand, examples, constraints, brute force, waste, optimise, test, analyse.",
        "The brute force is your **oracle**: check the fast version against it on thousands of random small inputs.",
        "**None** is a better \"no value yet\" than 0 or −∞: it cannot be confused with real data.",
        "CPython manages **a few times 10⁷ simple steps a second**; turn n into a target complexity before coding.",
        "`insert(0)`, `pop(0)` and `x in list` are **O(n)**; reach for a deque or a set.",
        "Check a complexity claim by **measuring the ratio** when n grows tenfold.",
        "**Mark every attempt** Solved, Shaky or Missed, and work the review queue after one, three and seven days.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "A one-pass second-largest solution starts with `first = second = 0`. Which input exposes the bug?",
         "options": ["[1, 2, 3, 4]", "[−5, −2, −9]", "[10, 20]", "[3, 3, 4, 2]"], "answer": 1,
         "why": "With all values negative, nothing ever beats the starting 0, so the function returns 0, which is not in the list. The other inputs contain positive values that overwrite the sentinels, so they pass."},
        {"stem": "Doubling n multiplies an operation's measured time by about 2, and multiplying n by ten multiplies it by about 10. What does that suggest?",
         "options": ["O(1), with measurement noise", "O(n)", "O(n²)", "O(log n)"], "answer": 1,
         "why": "Time proportional to n is linear. O(n²) would give 4x and 100x, O(log n) would barely move, and O(1) would stay flat; noise does not produce a consistent 10x."},
        {"stem": "n is up to 10⁵. Which approach is too slow in Python?",
         "options": ["Sorting, then one pass over the result", "A dict of counts built in one pass", "Comparing every pair of elements", "A heap of size k with k = 100"], "answer": 2,
         "why": "All pairs is about 5 × 10⁹ comparisons, several minutes at a few times 10⁷ steps a second. Sorting is about 1.7 million steps, a dict pass 10⁵, and a size-100 heap about 10⁵ × 7."},
        {"stem": "When is the O(n log n) sorted-set version the better answer to ship?",
         "options": ["When n is small and clarity matters most", "When the input arrives as a long stream", "When memory is very tight on the host", "Never, since the O(n) version always wins"], "answer": 0,
         "why": "For small inputs, clarity wins and the speed difference is microseconds. A stream or tight memory favours the one pass, which needs neither the whole list nor a set; and \"always\" ignores readability and constant factors."},
    ]},
    "interview": {"title": "In an interview", "sub": "The method is what the interviewer grades; the answer is the minimum.", "questions": [
        {"level": "core", "q": "Before you write any code for a problem, what do you say?",
         "strong": "Restates it, asks about edge cases and size, works an example, gives the brute force with its cost.",
         "answer": [P("I restate the problem in my own words, ask what happens with empty input, duplicates, negatives and \"no answer\", and ask how large the input can be. I work one small example by hand. Then I give the brute force and its complexity, and only after that propose the faster idea, again with its cost. It takes two or three minutes and stops me solving the wrong problem.")],
         "weak": "Starts coding immediately and discovers the edge cases from the interviewer's test cases."},
        {"level": "core", "q": "How would you convince me your solution is correct without running it?",
         "strong": "Traces a normal case and each edge case aloud, then describes the oracle test.",
         "answer": [P("I trace one ordinary input line by line, saying each variable's value, then each edge case: empty, one element, all equal, the answer at the first and last position. Then I describe the test I would run: the brute force as an oracle on thousands of random small inputs with many duplicates. If we have a machine, I run it.")]},
        {"level": "advanced", "q": "Your interviewer says the input no longer fits in memory. What changes?",
         "strong": "Identifies which solutions survive streaming, and what state they need.",
         "answer": [P("The sorted version needs all values at once, so it is out. The one-pass version needs only two variables, so it works unchanged on a generator or a file read line by line. In general I look for solutions whose state is bounded, a few counters, a heap of size k, a window, and I say what the state is and how big it gets.")]},
    ]},
}

emit(lesson, "courses/practice/lessons/academy/00_start/a0.1.js", "How to Practise: the Roadmap, the Method and the Record")
