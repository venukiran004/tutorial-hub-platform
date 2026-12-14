"""Lesson 0.2 — Solving a Problem You Have Not Seen."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lessonkit import (CALLOUT, H2, P, TABLE, TRACE, UL, OL, VIZ, code, emit, solution)


# ----------------------------------------------------- the method, as a flow
def method_svg() -> str:
    steps = [
        ("1 Understand", "restate; ask about inputs"),
        ("2 Examples", "solve two by hand"),
        ("3 Constraints", "n → target complexity"),
        ("4 Brute force", "correct first; its cost"),
        ("5 Find the waste", "what is recomputed?"),
        ("6 Name a pattern", "structure that removes it"),
        ("7 Implement", "small functions, clear names"),
        ("8 Test", "edges, then random vs brute"),
    ]
    s = ['<svg viewBox="0 0 700 250" width="100%" role="img" aria-label="Eight steps from statement to tested solution">',
         '<defs><marker id="m02" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" style="fill:var(--line)"/></marker></defs>']
    for i, (t, sub) in enumerate(steps):
        row, col = divmod(i, 4)
        x = 12 + col * 172 if row == 0 else 12 + (3 - col) * 172
        y = 20 + row * 120
        tone = "--crit" if i == 4 else "--accent" if i in (3, 5) else None
        style = f'style="fill:var({tone});fill-opacity:.13;stroke:var({tone})" stroke-width="1.6"' if tone else 'class="s-fill s-stroke" stroke-width="1.2"'
        s.append(f'<rect x="{x}" y="{y}" width="150" height="56" rx="9" {style}/>')
        s.append(f'<text x="{x + 75}" y="{y + 24}" text-anchor="middle" class="s-label">{t}</text>')
        s.append(f'<text x="{x + 75}" y="{y + 42}" text-anchor="middle" class="s-sub">{sub}</text>')
        if i < 3:
            s.append(f'<line x1="{x + 152}" y1="{y + 28}" x2="{x + 170}" y2="{y + 28}" style="stroke:var(--line)" stroke-width="1.4" marker-end="url(#m02)"/>')
        if i == 3:
            s.append(f'<line x1="{x + 75}" y1="{y + 58}" x2="{x + 75}" y2="{y + 118}" style="stroke:var(--line)" stroke-width="1.4" marker-end="url(#m02)"/>')
        if 4 <= i < 7:
            s.append(f'<line x1="{x - 2}" y1="{y + 28}" x2="{x - 20}" y2="{y + 28}" style="stroke:var(--line)" stroke-width="1.4" marker-end="url(#m02)"/>')
    # the loop back from test to understand
    s.append('<path d="M 87 196 C 87 230, -10 200, 6 120 C 14 90, 40 80, 87 78" fill="none" style="stroke:var(--crit);stroke-dasharray:5 4" stroke-width="1.4" marker-end="url(#m02)"/>')
    s.append('<text x="100" y="236" class="s-sub" style="fill:var(--crit)">a failing test sends you back to step 1 or 2, not to random edits</text>')
    s.append("</svg>")
    return "\n".join(s)


# ------------------------------------------- trace of the in-place placement
def placement_frames(nums):
    a, n, frames = list(nums), len(nums), []
    home = lambda: [k for k in range(n) if a[k] == k + 1]
    frames.append({"cells": list(a), "tone": {"good": home()}, "vars": f"n = {n}: only values 1..{n} have a home slot",
                   "note": f"Start. A value v in 1..n belongs at index v − 1. The answer is the first index whose slot does not hold its own value, or n + 1 = {n + 1} if every slot does."})
    for i in range(n):
        frames.append({"cells": list(a), "ptr": {"i": i}, "tone": {"good": home(), "accent": [i]},
                       "note": f"i = {i}: look at nums[{i}] = {a[i]}. " + (
                           f"It is outside 1..{n}, so it has no home: leave it." if not 1 <= a[i] <= n else
                           "It already sits in its home slot." if a[a[i] - 1] == a[i] and a[i] - 1 == i else
                           f"Its home is index {a[i] - 1}, which already holds a {a[i]}: a duplicate, so stop here." if a[a[i] - 1] == a[i] else
                           f"Its home is index {a[i] - 1}. Swap it there.")})
        while 1 <= a[i] <= n and a[a[i] - 1] != a[i]:
            j = a[i] - 1
            v = a[i]
            a[i], a[j] = a[j], a[i]
            nxt = a[i]
            msg = f"Swapped {v} into index {j}. Now nums[{i}] = {nxt}, " + (
                "which is outside 1..n: move on." if not 1 <= nxt <= n else
                "which is home already: move on." if nxt - 1 == i else
                f"whose home index {nxt - 1} already holds a {nxt}: move on." if a[nxt - 1] == nxt else
                f"which belongs at index {nxt - 1}: keep swapping from the same i.")
            frames.append({"cells": list(a), "ptr": {"i": i, "j": j}, "tone": {"good": home(), "crit": [i, j]}, "note": msg})
    for i in range(n):
        ok = a[i] == i + 1
        frames.append({"cells": list(a), "ptr": {"scan": i}, "tone": {"good": home(), "crit": [] if ok else [i]},
                       "vars": "" if ok else f"answer = {i + 1}",
                       "note": f"Scan: index {i} holds {a[i]}. " + ("Correct, keep scanning." if ok else f"It should hold {i + 1}, so {i + 1} is missing from the input. Answer {i + 1}.")})
        if not ok:
            break
    return frames


MISSING = code("missing.py — three versions, checked against each other, then timed", '''
import random, time

def first_missing_brute(nums):        # try 1, 2, 3, ... and scan for each: O(n²) time
    k = 1
    while k in nums:                  # 'in' on a list is a linear scan
        k += 1
    return k

def first_missing_set(nums):          # O(n) time, O(n) extra space
    seen = set(nums)
    k = 1
    while k in seen:                  # stops by n + 1: only n values can be present
        k += 1
    return k

def first_missing_inplace(nums):      # O(n) time, O(1) extra space; reorders nums
    n = len(nums)
    for i in range(n):
        while 1 <= nums[i] <= n and nums[nums[i] - 1] != nums[i]:
            j = nums[i] - 1           # read the home index BEFORE swapping
            nums[i], nums[j] = nums[j], nums[i]
    for i in range(n):
        if nums[i] != i + 1:
            return i + 1
    return n + 1

edge_cases = [[], [1], [2], [-3, 0], [1, 1], [7, 8, 9], [1, 2, 3], [3, 4, -1, 1], [2, 2, 2]]
for case in edge_cases:
    answers = {f(list(case)) for f in (first_missing_brute, first_missing_set, first_missing_inplace)}
    print(f"{str(case):<16} -> {answers}")

random.seed(7)
for _ in range(5_000):
    case = [random.randint(-3, 12) for _ in range(random.randint(0, 10))]
    assert first_missing_brute(case) == first_missing_set(case) == first_missing_inplace(list(case)), case
print("5,000 random cases: all three agree")

for n in (2_000, 4_000, 1_000_000):
    nums = random.sample(range(1, n + 2), n)          # 1..n+1 with one value removed
    row = [f"n = {n:>9,}"]
    for f in (first_missing_brute, first_missing_set, first_missing_inplace):
        if f is first_missing_brute and n > 10_000:
            row.append(f"{f.__name__[14:]:>8}  skipped"); continue
        t = time.perf_counter(); f(list(nums)); dt = time.perf_counter() - t
        row.append(f"{f.__name__[14:]:>8} {dt * 1000:8.1f} ms")
    print("  ".join(row))
''')

SWAP_TRAP = code("swap_trap.py — the one-line swap that never finishes", '''
def place_one_liner(nums, max_swaps=50):
    n, swaps = len(nums), 0
    for i in range(n):
        while 1 <= nums[i] <= n and nums[nums[i] - 1] != nums[i]:
            nums[i], nums[nums[i] - 1] = nums[nums[i] - 1], nums[i]
            swaps += 1
            if swaps > max_swaps:
                return f"stuck after {swaps} swaps: {nums}"
    return nums

print(place_one_liner([3, 4, -1, 1]))
print(place_one_liner([2, 1]))
''')

STRESS = code("stress.py — let random inputs find the case your examples missed", '''
import random

def first_missing_set(nums):
    seen, k = set(nums), 1
    while k in seen:
        k += 1
    return k

def first_missing_buggy(nums):        # an off-by-one at the very end
    n = len(nums)
    for i in range(n):
        while 1 <= nums[i] <= n and nums[nums[i] - 1] != nums[i]:
            j = nums[i] - 1
            nums[i], nums[j] = nums[j], nums[i]
    for i in range(n):
        if nums[i] != i + 1:
            return i + 1
    return n                          # should be n + 1

def stress(fast, oracle, gen, trials=10_000):
    for t in range(trials):
        case = gen()
        if fast(list(case)) != oracle(list(case)):
            return t, case
    return None

def shrink(case, fast, oracle):
    """Delete elements one at a time while the case still fails: a smaller case is easier to read."""
    changed = True
    while changed:
        changed = False
        for k in range(len(case)):
            smaller = case[:k] + case[k + 1:]
            if fast(list(smaller)) != oracle(list(smaller)):
                case, changed = smaller, True
                break
    return case

print("hand-written examples:",
      [first_missing_buggy(c) == first_missing_set(c) for c in ([3, 4, -1, 1], [7, 8, 9], [1, 2, 0])])
random.seed(3)
found = stress(first_missing_buggy, first_missing_set,
               lambda: [random.randint(-2, 8) for _ in range(random.randint(3, 8))])
print("random search:", found)
small = shrink(found[1], first_missing_buggy, first_missing_set)
print("shrunk to:", small, "  buggy says", first_missing_buggy(list(small)),
      "  correct is", first_missing_set(small))
''')

EX_SOL = solution("longest_run.py", '''
import random, time

def longest_run_brute(nums):          # oracle: sort, then walk. O(n log n)
    best, run, prev = 0, 0, None
    for x in sorted(set(nums)):
        run = run + 1 if prev is not None and x == prev + 1 else 1
        best, prev = max(best, run), x
    return best

def longest_run(nums):                # O(n) expected: start counting only at the start of a run
    values = set(nums)
    best = 0
    for x in values:
        if x - 1 in values:           # not the start of a run: its start will count it
            continue
        length = 1
        while x + length in values:
            length += 1
        best = max(best, length)
    return best

for case in ([], [5], [100, 4, 200, 1, 3, 2], [0, 3, 7, 2, 5, 8, 4, 6, 0, 1], [1, 1, 1], [-2, -1, 0, 9]):
    print(case, "->", longest_run(case))

random.seed(11)
for _ in range(5_000):
    case = [random.randint(-6, 6) for _ in range(random.randint(0, 12))]
    assert longest_run(case) == longest_run_brute(case), case
print("5,000 random cases agree with the sorting oracle")

steps = 0
def counted(nums):
    global steps
    values, best = set(nums), 0
    for x in values:
        if x - 1 in values:
            continue
        length = 1
        while x + length in values:
            length += 1; steps += 1
        best = max(best, length)
    return best
for n in (100_000, 1_000_000):
    nums = random.sample(range(2 * n), n)
    steps = 0
    t = time.perf_counter(); counted(nums); dt = time.perf_counter() - t
    print(f"n = {n:>9,}: inner while loop ran {steps:,} times in total ({steps / n:.2f} per element), {dt * 1000:.0f} ms")
''', [
    P("**Understand and constrain.** \"Consecutive\" means values, not positions, so order is irrelevant and duplicates count once. With n up to 10⁵ and an O(n) requirement, sorting is ruled out as the final answer but is perfect as the oracle."),
    P("**Find the waste.** Starting a count at every value re-walks the same run many times: a run of length L is walked L times, O(n²) on one long run. The fix is to start counting only at a value whose predecessor is absent. Each run is then walked exactly once from its start, so the inner loop's total is at most n. The measurement shows it: under one step per element across a million values."),
    P("**Test.** The edge cases are the empty list, one value, duplicates and negatives. The random test against the sorting oracle covers the rest. The set is what makes it O(n) *expected*: a set lookup is O(1) on average, under the assumption of a well-spreading hash (Lesson 1.8)."),
])

lesson = {
    "id": "0.2",
    "lede": "An unfamiliar problem is solved by a procedure, not by remembering the answer. **Understand it, let the constraints set a target complexity, write the brute force, find the work it repeats, and choose the structure that removes that repetition**, then test the fast version against the slow one on thousands of random inputs. This lesson runs the whole procedure on one problem from first reading to tested O(n) solution, with every intermediate state shown, and ends with the tables that map problem signals to patterns and compare the structures you will choose between.",
    "objectives": [
        "Apply an eight-step method to a problem you have not seen, from restating it to testing it",
        "Turn input limits into a target complexity before writing any code",
        "Derive an optimised solution by locating the repeated work in a brute force",
        "Build a stress test that compares a fast solution with a brute-force oracle and shrinks failures",
        "Choose between paired structures and algorithms (array or list, BFS or DFS, greedy or DP) with a reason",
    ],
    "prerequisites": ["0.1"],
    "blocks": [
        H2("01", "method", "The method", "Eight steps, and the loop back when a test fails"),
        VIZ("From statement to tested solution",
            "The brute force (step 4) and the waste it contains (step 5, in red) are the hinge: almost every optimisation in this course removes a specific repeated computation that the brute force makes visible. A failing test sends you back to your understanding or your examples, because a bug found by testing is usually a misunderstanding, not a typo.",
            method_svg()),
        OL("**Understand.** Restate the problem in your own words. Ask what the input can contain: empty? negative? duplicates? sorted? Ask what to return when there is no answer.",
           "**Examples.** Solve two small cases by hand, one normal and one awkward. Doing it by hand is where the algorithm usually appears.",
           "**Constraints.** Turn the input limit into a target class (Lesson 0.1): n ≤ 10⁵ needs O(n log n) or better.",
           "**Brute force.** Write the most direct correct solution and state its cost. It is your fallback, your oracle and your starting point.",
           "**Find the waste.** Ask what the brute force computes more than once, or searches for linearly.",
           "**Name a pattern.** Pick the structure or technique that removes that waste (section 03 lists the signals).",
           "**Implement.** Small functions, names that say what a variable holds, no cleverness the problem does not need.",
           "**Test and analyse.** Edge cases first, then random inputs against the brute force. Finish with time and space, and the assumption behind any expected bound."),

        H2("02", "worked", "One problem, start to finish", "First missing positive: from O(n²) to O(n) time and O(1) space"),
        P("**Problem.** Given an unsorted list of integers, return the smallest positive integer that does not appear in it. Then, as a follow-up, do it in O(n) time and O(1) extra space."),
        P("**Understand and examples.** The input can hold zeros, negatives, duplicates and huge values. For [3, 4, −1, 1] the answer is 2. For [7, 8, 9] it is 1, because nothing small is present. For [1, 2, 3] it is 4: when 1..n are all present, the answer is n + 1. That last example gives the key fact: **the answer is always between 1 and n + 1**, because n values can fill at most the slots 1..n."),
        P("**Brute force.** Try k = 1, 2, 3, … and scan the list for each: O(n) scans of O(n) each, O(n²). **The waste** is the repeated scan. A set removes it at the cost of O(n) memory. The follow-up forbids that memory, so reuse the input itself as the set: since only 1..n matter, put each such value v at index v − 1, then the first index that does not hold its own value names the answer."),
        TRACE("array", "Placing each value in its home slot: [3, 4, −1, 1]",
              "Green cells hold their own value (index + 1). Red cells are the pair just swapped. Every swap puts at least one value into its home slot for good, and there are only n slots, so the inner loop performs at most n swaps across the whole run. That bound, not the loop nesting, is why this is O(n).",
              placement_frames([3, 4, -1, 1])),
        MISSING,
        {"t": "dl", "items": [
            ["Edge cases first", "The empty list returns 1, [1] returns 2, all-duplicates [2, 2, 2] returns 1, and values beyond n are ignored. Each version gives one answer for each case, the set {…} with a single element."],
            ["Random cases next", "5,000 random lists with duplicates, negatives and out-of-range values: all three agree."],
            ["Then measure", "Doubling n from 2,000 to 4,000 roughly quadruples the brute force: O(n²). At a million elements the set version is faster than the in-place one, because its loop runs in C. The in-place version wins on memory, which is what the follow-up asked for, not on speed in Python."],
        ]},
        CALLOUT("trap", "A one-line swap that indexes with the value it is changing",
                "`nums[i], nums[nums[i] - 1] = nums[nums[i] - 1], nums[i]` looks like a swap. Python evaluates the right side first, then assigns left to right: `nums[i]` is overwritten first, so `nums[nums[i] - 1]` then uses the new value and writes to the wrong slot. The loop condition never becomes false.",
                SWAP_TRAP,
                "Read the target index into a variable before swapping, as the main version does with `j`."),

        H2("03", "patterns", "From signals to patterns", "What the statement says, and what it usually wants"),
        P("Step 6 is recognition, and it is learnable: certain phrases in a problem statement point at certain structures. Treat this table as a first guess to test against the constraints, never as a rule."),
        TABLE(["The statement says", "Reach for", "Lesson"], [
            ["Sorted array, or \"find a pair/triple\"", "Two pointers, binary search", "1.1, 2.2"],
            ["Contiguous subarray or substring, \"longest/shortest such that\"", "Sliding window; prefix sums if values can be negative", "1.4, 1.5"],
            ["\"Have I seen this before?\", counts, pairs summing to k", "Hash map or set", "1.2, 1.8"],
            ["\"Next greater/smaller\", spans, histograms", "Monotonic stack", "1.3"],
            ["Top k, k-th largest, merge k sorted, a running median", "Heap", "1.3, 1.9"],
            ["Overlapping intervals, meeting rooms", "Sort by start; sweep line", "1.7"],
            ["Tree: depth, paths, subtree answers", "DFS returning a value from each child", "2.8"],
            ["Ordered data with inserts and \"next larger key\"", "Balanced BST or a sorted list with bisect", "2.9"],
            ["Grid or graph, fewest steps", "BFS", "2.1, 2.3"],
            ["Weighted shortest path", "Dijkstra (non-negative), Bellman–Ford (negative)", "2.3"],
            ["Groups that merge, \"are these connected?\"", "Union-find", "2.4"],
            ["Dependencies, \"order the tasks\"", "Topological sort", "2.5"],
            ["Prefixes of many words", "Trie", "2.6"],
            ["\"All combinations/permutations\", n ≤ 20", "Backtracking", "3.8"],
            ["\"Minimum/maximum/number of ways\" with choices that overlap", "Dynamic programming", "3.1–3.5"],
            ["Monotone yes/no over a numeric answer (\"smallest capacity that works\")", "Binary search on the answer", "2.2"],
            ["Choose locally best and never undo", "Greedy, with a proof", "3.7"],
        ]),
        CALLOUT("insight", "When two patterns both fit, the constraints decide",
                "\"Longest subarray with sum k\" fits both a window and prefix sums. If every value is positive, the window is O(n) with O(1) memory. If values can be negative, the window's shrink rule breaks (Lesson 1.4) and only prefix sums with a hash map work. Reading the constraints for that one word, \"positive\", is the whole decision."),

        H2("04", "choosing", "Choosing between pairs", "The comparisons that come up in every interview"),
        TABLE(["Choice", "Pick the first when", "Pick the second when"], [
            ["Array (Python list) or linked list", "You index by position, iterate, or append at the end: contiguous memory, cache-friendly", "You splice in O(1) at a node you already hold (an LRU cache's recency list, Lesson 1.6)"],
            ["Stack or queue", "Most recent first: undo, matching brackets, DFS", "Oldest first: fairness, BFS, task processing"],
            ["Hash map or balanced BST / sorted list", "Only exact-key lookups: O(1) expected", "You need order: range queries, next larger key, sorted iteration in O(log n)"],
            ["BFS or DFS", "Fewest edges, level by level; the queue can be wide", "Reachability, cycles, topological order, subtree answers; the stack can be deep"],
            ["Merge sort or quicksort", "You need stability or guaranteed O(n log n); sorting linked lists or external data", "In-memory arrays, where its cache behaviour and in-place partitioning win on average"],
            ["Greedy or dynamic programming", "An exchange argument proves the local choice is safe", "Choices interact, and a counterexample defeats every greedy rule you try"],
            ["Memoisation or tabulation", "Only some states are reachable; the recursion is the natural statement", "Every state is needed; you want no recursion limit and a row-by-row space reduction"],
            ["Dijkstra or Bellman–Ford", "All weights non-negative: O((V + E) log V)", "Negative edges, or you must detect a negative cycle: O(VE)"],
            ["Heap or sorting", "You need the top k of n, or items keep arriving: O(n log k)", "You need everything in order once: O(n log n), simpler and fast in C"],
        ], "Each row is taught in the lesson that owns the pair; this table is the summary you revise from."),

        H2("05", "testing", "Testing like you mean it", "Edge cases by hand, everything else by machine"),
        P("Hand-picked examples share your blind spots. A **stress test** generates many small random inputs, runs the fast solution and a brute-force oracle on each, and stops at the first disagreement. A **shrinker** then deletes elements while the case still fails, so you debug the smallest failing input rather than the first one found. Below, a version with an off-by-one in its last line passes all three hand-written examples. The random search finds a failing list, [2, 1, 3], within a couple of hundred trials, and the shrinker cuts it down to the empty list: the one input nobody wrote an example for, and the one where every value 1..n is trivially present."),
        STRESS,
        UL("**Empty and single-element inputs**, and inputs where the answer does not exist.",
           "**All equal values**, duplicates, and the value 0 and negative numbers.",
           "**Sorted and reverse-sorted input**: worst cases for naive quicksort and insertion sort.",
           "**Boundaries**: the first and last index, a window the size of the whole input, k = 0 and k = n.",
           "**Maximum size**, to check the complexity, not just the answer."),
        CALLOUT("good", "Write the oracle even when you are confident",
                "The brute force takes two minutes to write and settles arguments about correctness in seconds. In an interview, saying \"I would check this against the O(n²) version on random small inputs\" shows the habit even if there is no time to run it. In production code, the same oracle becomes a property-based test."),

        {"t": "exercise", "kind": "Challenge", "title": "Longest run of consecutive values, by the method", "difficulty": "core", "minutes": 30,
         "body": [P("Given an unsorted list of integers, return the length of the longest run of consecutive values (for [100, 4, 200, 1, 3, 2] the run 1, 2, 3, 4 gives 4). Require O(n) time. Work through all eight steps in writing before you code, then test against an oracle.")],
         "requirements": [
             "Restate the problem and list at least four edge cases, with the expected answer for each",
             "Write an O(n log n) oracle and state why it is correct",
             "Identify the repeated work in the obvious O(n²) set-based approach and remove it",
             "Stress-test against the oracle on 5,000 random inputs with duplicates and negatives",
             "Measure how many times your inner loop runs in total, and explain why it is at most n",
         ],
         "hint": "Count a run only from its first value: x starts a run exactly when x − 1 is not in the set.",
         "solution": EX_SOL},

        CALLOUT("scenario", "Incident: the hotfix that passed its own test",
                "**Symptom.** A pagination fix for an orders API returned the right page for the customer who reported the bug. The next morning, every customer with an exact multiple of 50 orders saw an empty last page and a \"next\" link that led nowhere.",
                "**Mechanism.** The fix computed the page count as `total // page_size + 1`. It was tested against the reported case, 137 orders, where it is correct. With 150 orders it gives 4 pages for 3 pages of data. The tests covered the example, not the boundary, which is the exact-multiple case and the zero case.",
                "**Fix.** `(total + page_size - 1) // page_size`, plus a stress test comparing it with a brute-force count (slice the list and count non-empty pages) for every total from 0 to 1,000 and page sizes 1 to 60. It ran in 40 ms and would have caught the bug before review."),
    ],
    "takeaways": [
        "Solve unfamiliar problems by **procedure**: understand, examples, constraints, brute force, waste, pattern, implement, test.",
        "Solving two examples **by hand** is where the algorithm usually appears; do it before coding.",
        "The **constraints set a target**: read n first, and you know which complexity class to aim for.",
        "The brute force is your fallback, your **oracle** and the map of what to optimise.",
        "Optimisation is removing a **specific repeated computation**: a rescan becomes a set, a re-sum becomes a prefix array.",
        "First missing positive: the answer lies in **1..n + 1**, so the input itself can serve as the set.",
        "An inner loop is bounded by **what it permanently achieves**: each swap homes a value, so at most n swaps.",
        "Read an index into a variable **before swapping**; the one-line version indexes with the value it overwrites.",
        "**Stress-test** fast code against the oracle on random small inputs, then shrink the failing case.",
        "When two patterns fit, **the constraints decide** (positive values allow a window; negatives need prefix sums).",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "n is up to 2 × 10⁵. Which target complexity should you aim for before writing code?",
         "options": ["O(n²), since it is still polynomial", "O(n log n) or better", "O(2ⁿ) with pruning", "O(n³) with small constants"], "answer": 1,
         "why": "2 × 10⁵ squared is 4 × 10¹⁰ steps, hours in Python, so n² is out; n log n is about 3.5 million steps. Being polynomial does not make n² feasible, pruning cannot rescue 2ⁿ at this size, and n³ is worse than n² whatever its constant."},
        {"stem": "Why is the in-place first-missing-positive O(n) despite a while loop inside a for loop?",
         "options": ["Each swap puts a value in its home slot for good, so there are at most n swaps",
                     "The while loop exits after one swap, because the condition is checked only once",
                     "Swaps run in C, so they are constant time regardless of how many happen",
                     "The for loop skips indices that the while loop has already visited"], "answer": 0,
         "why": "Total work is bounded by what the swaps permanently achieve: every swap homes one value, and there are n homes. The while loop can run several times for one i; speed in C changes the constant, not the count; and the for loop does visit every index."},
        {"stem": "Your fast solution passes every hand-written example. What finds the case you missed most reliably?",
         "options": ["Re-reading every line of the code slowly, tracking each variable by hand", "Adding a dozen more hand-written examples that cover the cases you thought of", "Random small inputs, each compared against a brute-force oracle", "Running it once on the largest input the constraints allow"], "answer": 2,
         "why": "Random inputs explore cases you would not think of, and the oracle tells you the right answer for each, as the off-by-one demo showed. Reading and more examples share your blind spots; a single large input tests speed and gives no expected answer to compare with."},
        {"stem": "When does a hash map lose to a balanced BST or a sorted list?",
         "options": ["When the keys are long strings rather than small integers", "When you need the next larger key, or every key in a range", "When the map grows past a few million keys and must resize", "When lookups outnumber inserts by a factor of a thousand"], "answer": 1,
         "why": "A hash map has no order, so \"next larger\" or \"all keys between a and b\" means a full scan; an ordered structure answers in O(log n). Strings hash fine, size does not change the O(1) expected cost, and frequent lookups favour the hash map."},
    ]},
    "interview": {"title": "In an interview", "sub": "Narrate the method: the interviewer is grading the process as much as the code.", "questions": [
        {"level": "core", "q": "You are given a problem you have never seen. Walk me through what you do in the first five minutes.",
         "strong": "A strong answer restates, asks about edge cases and constraints, works an example by hand, and states a brute force with its cost before optimising.",
         "answer": [P("I restate it to confirm I understood, then ask about the input: can it be empty, negative, duplicated, sorted, and what to return if there is no answer. I work one small example by hand, because that usually shows the algorithm. I read the limit on n to set a target complexity. Then I describe the brute force and its cost, so there is a correct fallback on the table, and only then look for the repeated work to remove. I say all of this aloud, so the interviewer can redirect me early.")],
         "weak": "Starts coding the first idea immediately, or stays silent while thinking."},
        {"level": "core", "q": "How do you test your solution if you cannot run it?",
         "strong": "A strong answer traces a small example and the edge cases by hand, then describes the stress test it would run.",
         "answer": [P("I trace one normal example through the code line by line, tracking the variables, and then each edge case: empty input, one element, all duplicates, the answer at the boundary. Most bugs show up at the boundaries, in loop bounds and return values. If I could run it, I would compare it with the brute force on thousands of random small inputs and shrink any failure. I mention that even when there is no time, because it is how I would test it at work.")]},
        {"level": "advanced", "q": "Your O(n) solution is slower than the O(n log n) one in Python. What happened, and which do you ship?",
         "strong": "A strong answer explains constants and C-level built-ins, and decides by what the requirement actually is.",
         "answer": [P("Big-O hides constants, and in Python the constant for a Python-level loop is ten to a hundred times that of a built-in running in C. A `sorted` call plus a short loop can beat a hand-written linear pass at every realistic size, as the set version beat the in-place one here. I ship whichever meets the real requirement: if memory is the constraint, the O(1)-space version; if speed at our sizes is, the measured faster one. I would record the measurement next to the code so the next person does not \"optimise\" it back.")]},
    ]},
}

emit(lesson, "courses/dsa/lessons/00_foundations/0.2.js", "Solving a Problem You Have Not Seen")
