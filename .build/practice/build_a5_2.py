"""Academy 5.2 — Three timed mock assessments with hidden tests, rubrics and model solutions."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from pk import CALLOUT, DISCLOSE, DRILL, H2, H3, HINTS, P, TABLE, TRACE, code, emit, solution  # noqa: E402

# Every hidden test suite is a plain function, run_tests(), that prints one line per case and
# a score. Learners paste it under their own solution; here it runs against the model solution.
RUNNER = '''
def _report(results):
    passed = sum(ok for _, ok in results)
    for name, ok in results:
        print(("pass" if ok else "FAIL"), name)
    print(f"score: {passed}/{len(results)}")
def _case(results, name, fn):
    try:
        results.append((name, bool(fn())))
    except Exception as e:
        results.append((f"{name} (raised {type(e).__name__})", False))
'''


def temps_frames(t):
    ans, stack, fr = [0] * len(t), [], []
    fr.append({"cells": t, "rows": [{"label": "stack (indices)", "items": ["—"]}, {"label": "answer", "items": ans[:], "align": True}],
               "vars": "stack = []", "note": "The stack holds indices of days still waiting for a warmer day, with temperatures decreasing from bottom to top."})
    for i, x in enumerate(t):
        popped = []
        while stack and t[stack[-1]] < x:
            j = stack.pop(); ans[j] = i - j; popped.append(j)
        stack.append(i)
        note = (f"Day {i} ({x}°) is warmer than days {popped}: each gets its wait, i − j. " if popped else f"Day {i} ({x}°) is not warmer than the top of the stack. ") + f"Push {i}."
        fr.append({"cells": t, "ptr": {"i": i}, "tone": {"good": popped, "accent": stack[:]},
                   "rows": [{"label": "stack (indices)", "items": stack[:]}, {"label": "answer", "items": ans[:], "align": True}],
                   "vars": f"stack = {stack}", "note": note})
    fr.append({"cells": t, "rows": [{"label": "answer", "items": ans, "align": True}], "vars": "each index pushed and popped at most once: O(n)",
               "note": f"Days left on the stack ({stack}) never see a warmer day and keep 0."})
    return fr


T_TEMPS = TRACE("array", "Monotonic stack: days until a warmer temperature (mock 2, problem 1)",
                "Highlighted cells are on the stack; green cells were just answered. The answer row sits under the days.",
                temps_frames([73, 74, 75, 71, 69, 72, 76, 73]))

# ---------------------------------------------------------------- mock 1 (45 min)
M1A = '''
def summary_ranges(nums: list[int]) -> list[str]:
    out, i = [], 0
    while i < len(nums):
        j = i
        while j + 1 < len(nums) and nums[j + 1] == nums[j] + 1:
            j += 1
        out.append(str(nums[i]) if i == j else f"{nums[i]}->{nums[j]}")
        i = j + 1
    return out
'''
M1A_TESTS = '''
def run_tests():
    r = []
    _case(r, "example", lambda: summary_ranges([0, 1, 2, 4, 5, 7]) == ["0->2", "4->5", "7"])
    _case(r, "empty", lambda: summary_ranges([]) == [])
    _case(r, "single", lambda: summary_ranges([3]) == ["3"])
    _case(r, "negatives", lambda: summary_ranges([-3, -2, -1, 1]) == ["-3->-1", "1"])
    _case(r, "no runs", lambda: summary_ranges([1, 3, 5]) == ["1", "3", "5"])
    _case(r, "one long run", lambda: summary_ranges(list(range(10**5))) == ["0->99999"])
    _report(r)
run_tests()
'''
M1B = '''
def valid_sudoku(board: list[list[str]]) -> bool:
    """Filled cells must not repeat in any row, column or 3x3 box; '.' is empty."""
    seen = set()
    for r in range(9):
        for c in range(9):
            v = board[r][c]
            if v == ".":
                continue
            keys = (("row", r, v), ("col", c, v), ("box", r // 3, c // 3, v))
            if any(k in seen for k in keys):
                return False
            seen.update(keys)
    return True
'''
M1B_TESTS = '''
GOOD = ["53..7....", "6..195...", ".98....6.", "8...6...3", "4..8.3..1",
        "7...2...6", ".6....28.", "...419..5", "....8..79"]
def b(rows): return [list(r) for r in rows]
def run_tests():
    r = []
    _case(r, "valid partial board", lambda: valid_sudoku(b(GOOD)) is True)
    _case(r, "repeat in a row", lambda: valid_sudoku(b(["55..7...."] + GOOD[1:])) is False)
    _case(r, "repeat in a column", lambda: valid_sudoku(b(GOOD[:8] + ["5...8..79"])) is False)
    _case(r, "repeat in a box only", lambda: valid_sudoku(b(GOOD[:1] + ["6.5195..."] + GOOD[2:])) is False)
    _case(r, "empty board", lambda: valid_sudoku(b(["." * 9] * 9)) is True)
    _report(r)
run_tests()
'''

# ---------------------------------------------------------------- mock 2 (60 min)
M2A = '''
def daily_temperatures(t: list[int]) -> list[int]:
    ans, stack = [0] * len(t), []
    for i, x in enumerate(t):
        while stack and t[stack[-1]] < x:
            j = stack.pop()
            ans[j] = i - j
        stack.append(i)
    return ans
'''
M2A_TESTS = '''
import random
def brute(t):
    return [next((j - i for j in range(i + 1, len(t)) if t[j] > t[i]), 0) for i in range(len(t))]
def run_tests():
    r = []
    _case(r, "example", lambda: daily_temperatures([73, 74, 75, 71, 69, 72, 76, 73]) == [1, 1, 4, 2, 1, 1, 0, 0])
    _case(r, "empty", lambda: daily_temperatures([]) == [])
    _case(r, "all equal", lambda: daily_temperatures([5, 5, 5]) == [0, 0, 0])
    _case(r, "decreasing", lambda: daily_temperatures([9, 8, 7]) == [0, 0, 0])
    rng = random.Random(1)
    _case(r, "2,000 random against brute force", lambda: all(
        daily_temperatures(t) == brute(t) for t in ([rng.randint(30, 40) for _ in range(rng.randint(0, 12))] for _ in range(2000))))
    import time
    big = list(range(200_000, 0, -1)) + [10**6]
    s = time.perf_counter(); daily_temperatures(big)
    _case(r, "200,001 days under 1 s", lambda: time.perf_counter() - s < 1)
    _report(r)
run_tests()
'''
M2B = '''
from collections import deque

def course_order(n: int, prereqs: list[tuple[int, int]]) -> list[int]:
    """(a, b) means b must come before a. Return a valid order, or [] if there is a cycle."""
    after = [[] for _ in range(n)]
    indeg = [0] * n
    for a, b in prereqs:
        after[b].append(a); indeg[a] += 1
    q = deque(i for i in range(n) if indeg[i] == 0)
    order = []
    while q:
        c = q.popleft(); order.append(c)
        for d in after[c]:
            indeg[d] -= 1
            if indeg[d] == 0:
                q.append(d)
    return order if len(order) == n else []
'''
M2B_TESTS = '''
def valid(n, pre, order):
    pos = {c: i for i, c in enumerate(order)}
    return sorted(order) == list(range(n)) and all(pos[b] < pos[a] for a, b in pre)
def run_tests():
    r = []
    pre = [(1, 0), (2, 0), (3, 1), (3, 2)]
    _case(r, "diamond", lambda: valid(4, pre, course_order(4, pre)))
    _case(r, "cycle", lambda: course_order(2, [(0, 1), (1, 0)]) == [])
    _case(r, "self-loop", lambda: course_order(1, [(0, 0)]) == [])
    _case(r, "no prerequisites", lambda: sorted(course_order(3, [])) == [0, 1, 2])
    _case(r, "disconnected parts", lambda: valid(5, [(1, 0), (4, 3)], course_order(5, [(1, 0), (4, 3)])))
    chain = [(i + 1, i) for i in range(50_000)]
    _case(r, "chain of 50,001 (no recursion limit)", lambda: course_order(50_001, chain) == list(range(50_001)))
    _report(r)
run_tests()
'''

# ---------------------------------------------------------------- mock 3 (90 min)
M3 = '''
class KVStore:
    """In-memory key-value store with nested transactions.
    set/get/delete/count(value); begin, commit (all levels), rollback (innermost)."""
    _MISSING = object()

    def __init__(self):
        self.data = {}
        self.counts = {}                     # value -> number of keys holding it: count is O(1)
        self.undo = []                       # one dict per open transaction: key -> old value

    def _write(self, key, value):
        old = self.data.get(key, self._MISSING)
        if self.undo and key not in self.undo[-1]:
            self.undo[-1][key] = old         # remember only the first old value per level
        if old is not self._MISSING:
            self.counts[old] -= 1
            if not self.counts[old]:
                del self.counts[old]
        if value is self._MISSING:
            self.data.pop(key, None)
        else:
            self.data[key] = value
            self.counts[value] = self.counts.get(value, 0) + 1

    def set(self, key, value): self._write(key, value)
    def get(self, key): return self.data.get(key)
    def delete(self, key):
        if key in self.data:
            self._write(key, self._MISSING)
    def count(self, value): return self.counts.get(value, 0)
    def begin(self): self.undo.append({})

    def rollback(self):
        if not self.undo:
            raise RuntimeError("no transaction")
        changes = self.undo.pop()
        saved, self.undo = self.undo, []      # restores must not be logged into outer levels
        try:
            for key, old in changes.items():
                self._write(key, old)
        finally:
            self.undo = saved

    def commit(self):
        if not self.undo:
            raise RuntimeError("no transaction")
        self.undo.clear()
'''
M3_TESTS = '''
import random
def run_tests():
    r = []
    def basic():
        s = KVStore(); s.set("a", 10); s.set("b", 10)
        ok = s.get("a") == 10 and s.count(10) == 2
        s.delete("a"); return ok and s.get("a") is None and s.count(10) == 1
    _case(r, "set, get, delete, count", basic)
    def rb():
        s = KVStore(); s.set("a", 1); s.begin(); s.set("a", 2); s.set("b", 3); s.delete("a"); s.rollback()
        return s.get("a") == 1 and s.get("b") is None and s.count(1) == 1 and s.count(3) == 0
    _case(r, "rollback restores values and counts", rb)
    def nested():
        s = KVStore(); s.begin(); s.set("a", 1); s.begin(); s.set("a", 2); s.rollback()
        first = s.get("a") == 1
        s.rollback(); return first and s.get("a") is None
    _case(r, "nested rollback is innermost first", nested)
    def commit_all():
        s = KVStore(); s.begin(); s.set("a", 1); s.begin(); s.set("a", 2); s.commit()
        try:
            s.rollback(); return False
        except RuntimeError:
            return s.get("a") == 2
    _case(r, "commit closes every level", commit_all)
    def errors():
        try:
            KVStore().rollback(); return False
        except RuntimeError:
            return True
    _case(r, "rollback with no transaction raises", errors)
    def model_check():
        rng = random.Random(3)
        for _ in range(300):
            s, snaps, model = KVStore(), [], {}
            for _ in range(60):
                op = rng.choice(["set", "set", "delete", "begin", "rollback", "commit"])
                k, v = rng.choice("abc"), rng.randint(0, 2)
                if op == "set": s.set(k, v); model[k] = v
                elif op == "delete": s.delete(k); model.pop(k, None)
                elif op == "begin": s.begin(); snaps.append(dict(model))
                elif op == "rollback" and snaps: s.rollback(); model = snaps.pop()
                elif op == "commit" and snaps: s.commit(); snaps.clear()
                if any(s.get(x) != model.get(x) for x in "abc"): return False
                if any(s.count(x) != sum(1 for y in model.values() if y == x) for x in range(3)): return False
        return True
    _case(r, "300 random sessions against a snapshot model", model_check)
    _report(r)
run_tests()
'''


def mock_problem(n, title, level, statement, examples, hints, model, tests, notes):
    return DRILL(n, title, level, [
        P(statement), P("**Examples.** " + examples),
        HINTS(*hints),
        DISCLOSE("**Hidden tests** (paste under your solution and run)", code(f"{n.lower()}_tests.py", RUNNER + tests, out=False)),
        DISCLOSE("**Model solution, run against the hidden tests**", code(f"{n.lower()}_model.py", model + RUNNER + tests), *[P(x) for x in notes]),
    ])


RUBRIC = TABLE(["Area", "4: strong", "2: partial", "0: missing"], [
    ["Correctness", "All hidden tests pass", "Examples pass, edge cases fail", "Does not run or fails examples"],
    ["Approach", "States brute force, picks the right pattern, says why", "Right pattern, no reasoning", "Brute force only"],
    ["Complexity", "Correct time and space with the reason", "Correct big-O, no reason", "Missing or wrong"],
    ["Testing", "Ran examples plus own edge cases before submitting", "Examples only", "No testing"],
    ["Code quality", "Clear names, small functions, no dead code", "Works but hard to follow", "Unreadable"],
], caption="Score each area 0, 2 or 4, out of 20 per mock. 16 or more is an interview pass; under 12, review the lessons named in the solution notes before retaking it after a week.")

lesson = {
    "id": "a5.2",
    "lede": "Three timed mock assessments: **45 minutes (Easy and Medium), 60 minutes (two Medium problems) and 90 minutes (a practical engineering task)**. Each problem has a statement, examples and graded hints, a **hidden test suite** you paste under your own solution, a model solution shown passing those same tests, and a **rubric** for scoring yourself the way an interviewer would.",
    "objectives": [
        "Solve problems under a fixed time limit, budgeting time across problems",
        "Validate your own code with an unseen test suite before submitting",
        "Score your work against a rubric covering correctness, approach, complexity, testing and code quality",
        "Recognise monotonic stacks, topological sort and set-based validation under time pressure",
        "Design and test a stateful component with nested transactions",
    ],
    "prerequisites": ["a5.1"],
    "blocks": [
        H2("01", "rules", "How to sit a mock", "Conditions that make the score mean something"),
        TABLE(["Rule", "Why"], [
            ["Set a timer and stop when it ends", "Time pressure is the skill being tested"],
            ["No looking at hints until 10 minutes in, solutions until the end", "A hint early turns a test into a lesson"],
            ["Write and run your own tests first, then the hidden tests", "Interviews reward testing before saying done"],
            ["Score yourself with the rubric, honestly, then mark each problem Solved, Shaky or Missed", "Your review queue brings back what you missed"],
        ]),
        CALLOUT("trap", "Spending the whole mock on the first problem",
                "Budget time before starting: in mock 1, about 15 minutes for the Easy problem and 30 for the Medium. If you are stuck at the halfway mark, write the brute force, note what you would improve, and move on. A working brute force on both problems scores better than a perfect answer to one."),
        RUBRIC,

        H2("02", "mock1", "Mock 1 · 45 minutes", "Summary ranges and a sudoku validator"),
        mock_problem("M1a", "[Easy] Summary ranges", "beginner",
                     "Given a sorted list of distinct integers, return the shortest list of ranges covering them exactly: \"a->b\" for a run, \"a\" for a single number.",
                     "[0, 1, 2, 4, 5, 7] → [\"0->2\", \"4->5\", \"7\"].",
                     ["Extend j while the next number is exactly one more.", "Format the run when it ends, then start the next at j + 1."],
                     M1A, M1A_TESTS,
                     ["Each index is visited once: O(n) time. The long-run test checks that the inner loop does not restart from i each time."]),
        mock_problem("M1b", "[Medium] Is this sudoku board valid?", "intermediate",
                     "Given a 9×9 board of digits and '.', return whether the filled cells break no rule: no digit repeats in a row, a column or a 3×3 box. The board need not be solvable.",
                     "The partially filled board in the tests is valid; adding a second 5 to the first row makes it invalid.",
                     ["One set can hold tagged keys such as (\"row\", r, v), (\"col\", c, v) and (\"box\", r // 3, c // 3, v).", "Box index: r // 3 and c // 3."],
                     M1B, M1B_TESTS,
                     ["81 cells, three set checks each: O(1) for a fixed size, O(n²) for an n × n board. Tagged tuples in one set avoid 27 separate sets; r // 3, c // 3 is the part most often got wrong, which is why one test repeats a digit only within a box."]),

        H2("03", "mock2", "Mock 2 · 60 minutes", "A monotonic stack and a topological sort"),
        T_TEMPS,
        mock_problem("M2a", "[Medium] Days until a warmer temperature", "intermediate",
                     "For each day, return how many days until a warmer temperature, or 0 if none comes.",
                     "[73, 74, 75, 71, 69, 72, 76, 73] → [1, 1, 4, 2, 1, 1, 0, 0].",
                     ["The brute force scans forward from each day: O(n²), too slow for the 200,000-day test.", "Keep a stack of days still waiting; a warmer day answers everything colder on top of it."],
                     M2A, M2A_TESTS,
                     ["Each index is pushed and popped at most once: O(n) time, O(n) space. Strictly warmer means `<` in the while condition; with `<=`, equal temperatures would answer each other, and the all-equal test fails."]),
        mock_problem("M2b", "[Medium] Course order with prerequisites", "intermediate",
                     "n courses are numbered 0..n−1. Each pair (a, b) means course b must be taken before a. Return any valid order, or [] if it is impossible.",
                     "n = 4, [(1, 0), (2, 0), (3, 1), (3, 2)] → [0, 1, 2, 3] or [0, 2, 1, 3].",
                     ["This is a topological sort. An impossible order means a cycle.", "Kahn's algorithm: repeatedly take a course with no remaining prerequisites."],
                     M2B, M2B_TESTS,
                     ["O(n + p) for p prerequisites. If fewer than n courses are output, the rest are on or behind a cycle. The test checks validity, not one exact order, since many orders can be correct; the 50,001-course chain catches recursive DFS solutions that hit the recursion limit."]),

        H2("04", "mock3", "Mock 3 · 90 minutes", "A practical engineering task"),
        P("This mock resembles a take-home or pairing exercise: a small component with state, edge cases and a test suite. There is one problem, and design and testing count as much as the algorithm."),

        {"t": "exercise", "kind": "Mock · 90 min", "title": "An in-memory key-value store with nested transactions", "difficulty": "advanced", "minutes": 90,
         "body": [P("Implement KVStore with set(key, value), get(key) (None if missing), delete(key), count(value) (how many keys hold that value), begin(), rollback() and commit(). Transactions nest: rollback undoes only the innermost open transaction; commit makes every open transaction permanent. rollback or commit with no open transaction raises RuntimeError. count must be O(1)."),
                  DISCLOSE("**Hidden tests** (paste under your solution and run)", code("m3_tests.py", RUNNER + M3_TESTS, out=False))],
         "requirements": [
             "get, set, delete and count in O(1)",
             "rollback costs time proportional to the changes in that transaction, not the size of the store",
             "Nested transactions behave as described, including delete inside a transaction",
             "Errors for rollback and commit with nothing open",
             "Your own tests first; then the hidden suite, including its random model check",
         ],
         "hint": "Keep an undo log per transaction: for each key, the value it had before this transaction first touched it.",
         "solution": solution("kv_store.py", M3 + RUNNER + M3_TESTS, [
             P("**Undo log, not snapshots.** Copying the whole store on begin is simple but O(size) per transaction. Recording only the first old value of each key changed in a level makes rollback proportional to that level's changes. A sentinel object marks \"key did not exist\", because None could be a real value."),
             P("**Counts stay consistent** because every change, including rollback's restores, goes through one _write method that updates data and counts together. During rollback, the undo stack is set aside so restores are not themselves logged into an outer level, then put back."),
             P("**Testing.** Five focused cases, then 300 random sessions of 60 operations checked after every step against a simple model that snapshots a dict on begin. The model is slow and obviously correct, which is exactly what an oracle should be. Rubric: this solution would score 4 in every area; the commonest lost marks are counts drifting after a rollback and commit closing only one level."),
         ])},

        CALLOUT("scenario", "A take-home that passed its own tests and failed review",
                "**Symptom.** A candidate's key-value store passed every test they had written, and the reviewers rejected it within minutes.",
                "**Mechanism.** The candidate's tests never mixed delete with rollback, and never checked count after a rollback. The reviewers' hidden suite did both, and count was wrong after restoring a deleted key. Separately, rollback copied the whole store on every begin, which the brief had ruled out.",
                "**Fix.** Read the requirements as tests: every sentence in the brief (\"count must be O(1)\", \"rollback undoes only the innermost\") became a test before any code was written, and a random model check like the one in this lesson covered the combinations nobody thought to list."),
    ],
    "takeaways": [
        "**Budget time** per problem before starting, and move on at the halfway mark with a brute force.",
        "Run **your own tests first**, then the hidden suite.",
        "Score with the **rubric**: correctness, approach, complexity, testing and code quality.",
        "Check **validity**, not one exact answer, when many outputs are correct.",
        "A **monotonic stack** answers \"next greater\" questions in O(n).",
        "**Kahn's algorithm** gives a topological order and detects cycles without recursion.",
        "For stateful components, keep an **undo log** and route every change through **one write path**.",
        "A **random model check** against a simple, slow implementation catches combinations you did not list.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "In mock 2's daily temperatures, why does each index cost O(1) amortised?",
         "options": ["The temperatures are sorted first", "Each index is pushed and popped once", "The stack never holds over ten items", "Python lists always pop in O(1) time"], "answer": 1,
         "why": "There are n pushes and at most n pops in total, so the while loop's total work over the whole run is O(n), even though one step can pop many."},
        {"stem": "Kahn's algorithm outputs 7 of 9 courses. What does that mean?",
         "options": ["Two courses have no prerequisites", "The other two are on or behind a cycle", "The partial order is still a valid one", "The input contained duplicate pairs"], "answer": 1,
         "why": "Courses in a cycle never reach in-degree 0, nor do courses that depend on them, so they are never output."},
        {"stem": "Why does the KV store's undo log record only the first old value per key in a transaction?",
         "options": ["Only to save memory in the undo log", "Rollback needs the value before begin()", "Because later old values are always None", "To make commit run in constant time"], "answer": 1,
         "why": "If a key is set three times in one transaction, rolling back must return it to its value before the transaction, which is the first old value recorded, not the latest."},
        {"stem": "Why do the hidden tests for course order check validity instead of an exact list?",
         "options": ["Exact lists are slower to compare", "Many orders can be correct", "The order is random on every run", "Python sets have no defined order"], "answer": 1,
         "why": "A topological order is rarely unique. A test that demands one specific order would fail correct solutions that choose differently."},
    ]},
    "interview": {"title": "In an interview", "sub": "Questions about how you work under assessment conditions.", "questions": [
        {"level": "core", "q": "You have 45 minutes and two problems. How do you plan?",
         "strong": "Read both, budget time, easiest first, brute force fallback, test before moving on.",
         "answer": [P("Read both problems first, estimate their difficulty and split the time, leaving five minutes at the end. Start with the one I am more confident about, write and test it, then move to the other. If I am stuck past the budget, I write the brute force with a note on the better approach rather than leave nothing.")]},
        {"level": "core", "q": "How would you test a take-home assignment before submitting it?",
         "strong": "Requirements as tests, edge cases, a model-based random test, performance check.",
         "answer": [P("Turn each requirement in the brief into a test, add edge cases (empty, single, duplicates, errors), then a randomised test against a simple reference implementation for the combinations I did not think of, and one performance test at the stated scale. I include the tests and a short note on design decisions in the submission.")]},
        {"level": "advanced", "q": "How would you extend the KV store to be safe with several threads?",
         "strong": "A lock around each operation, per-thread or per-client transactions, isolation semantics.",
         "answer": [P("The simplest correct version takes one lock around every public method. Transactions then need an owner: keep the undo stack per client (or per thread with threading.local), and decide the isolation level, for example whether one client sees another's uncommitted writes. Real stores use multi-version concurrency control so readers do not block writers.")]},
    ]},
}

emit(lesson, "courses/practice/lessons/academy/05_assess/a5.2.js", "Mock Assessments")
