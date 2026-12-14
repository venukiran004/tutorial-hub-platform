"""Academy 3.1 — Bug Hunt: fourteen broken programs, each with a failing test and the fix."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from pk import CALLOUT, DISCLOSE, DRILL, H2, HINTS, P, TABLE, TRACE, code, emit, solution  # noqa: E402

# A tiny test helper, defined before every listing but not shown: check(label, got, want)
# and raises_(label, fn, exc) print one line each and never stop the program.
HARNESS = '''
def check(label, got, want):
    ok = got == want
    print(("ok  " if ok else "FAIL"), label, "->", repr(got) + ("" if ok else f"   expected {want!r}"))
def raises_(label, fn, exc):
    try:
        got = fn()
    except exc:
        print("ok  ", label, "-> raises", exc.__name__); return
    except Exception as e:
        print("FAIL", label, "-> raised", type(e).__name__ + ":", e, "  expected", exc.__name__); return
    print("FAIL", label, "->", repr(got), "  expected", exc.__name__)
def check_safe(label, fn, want):
    try:
        got = fn()
    except Exception as e:
        print("FAIL", label, "-> crashed with", type(e).__name__ + ":", e); return
    check(label, got, want)
'''

BUGS = []


def bug(n, title, level, category, symptom, buggy, tests, fixed, why, hint):
    BUGS.append((n, title, level, category, symptom, buggy, tests, fixed, why, hint))


bug("1", "A grade function that will not even start", "beginner", "Syntax",
    "Running the file prints a SyntaxError before any test runs.",
    '''
src = """
def grade(score):
    if score >= 90
        return "A"
    return "B"
"""
try:
    compile(src, "grade.py", "exec")
except SyntaxError as e:
    print(f"SyntaxError: {e.msg} (line {e.lineno})")
''',
    "",
    '''
src = """
def grade(score):
    if score >= 90:
        return "A"
    return "B"
"""
ns = {}
exec(compile(src, "grade.py", "exec"), ns)
check("grade(95)", ns["grade"](95), "A")
check("grade(70)", ns["grade"](70), "B")
''',
    "A colon is missing after the condition. Python reports a SyntaxError for the whole file before running anything, with the line number and, since 3.10, a precise message such as \"expected ':'\". Read the message literally and look at the line it names, and the one before.",
    "Read the error message word for word; it names what the parser expected.")

bug("2", "Sum of 1 to n is always short", "beginner", "Off-by-one",
    "total(5) should be 15.",
    '''
def total(n):
    s = 0
    for i in range(1, n):
        s += i
    return s
''',
    '''
check("total(5)", total(5), 15)
check("total(1)", total(1), 1)
check("total(0)", total(0), 0)
''',
    '''
def total(n):
    s = 0
    for i in range(1, n + 1):      # range stops BEFORE its end
        s += i
    return s
''',
    "range(1, n) stops at n − 1. Test the smallest cases (n = 1 and n = 0): they make off-by-one errors obvious, because there are so few terms that you can count them.",
    "What is the last value range(1, 5) produces?")

bug("3", "Binary search misses the last element", "intermediate", "Off-by-one",
    "Searching for the largest value returns −1.",
    '''
def search(a, t):
    lo, hi = 0, len(a) - 1
    while lo < hi:
        mid = (lo + hi) // 2
        if a[mid] == t:
            return mid
        if a[mid] < t:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1
''',
    '''
a = [1, 3, 5, 7]
check("first", search(a, 1), 0)
check("last", search(a, 7), 3)
check("absent", search(a, 4), -1)
check("one item", search([9], 9), 0)
''',
    '''
def search(a, t):
    lo, hi = 0, len(a) - 1          # hi is INCLUSIVE ...
    while lo <= hi:                 # ... so the loop must run while lo == hi
        mid = (lo + hi) // 2
        if a[mid] == t:
            return mid
        if a[mid] < t:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1
''',
    "With an inclusive hi, a one-element range (lo == hi) still has an element to check, but `lo < hi` stops before looking at it. Pick one convention and keep every line consistent with it: inclusive hi with `<=` and `hi = mid − 1`, or exclusive hi = len(a) with `<` and `hi = mid`. The trace above shows the failing search step by step.",
    "When the loop stops, what are lo and hi, and was a[lo] ever compared?")

bug("4", "A word counter that crashes on the first word", "beginner", "Runtime exception",
    "KeyError on the first word.",
    '''
def word_counts(text):
    counts = {}
    for w in text.split():
        counts[w] += 1
    return counts
''',
    '''
check_safe("two words", lambda: word_counts("a b a"), {"a": 2, "b": 1})
check_safe("empty", lambda: word_counts(""), {})
''',
    '''
from collections import Counter

def word_counts(text):
    return dict(Counter(text.split()))     # or counts[w] = counts.get(w, 0) + 1
''',
    "`counts[w] += 1` reads counts[w] first, and the key does not exist yet. The traceback's last line names the exception and the key; the line above names the statement. Use get with a default, defaultdict(int) or Counter.",
    "+= reads before it writes.")

bug("5", "Every call remembers the previous ones", "intermediate", "Logic (shared state)",
    "The second call returns items from the first.",
    '''
def add_tag(tag, tags=[]):
    tags.append(tag)
    return tags
''',
    '''
check("first call", add_tag("x"), ["x"])
check("second call", add_tag("y"), ["y"])
check("own list", add_tag("z", ["a"]), ["a", "z"])
''',
    '''
def add_tag(tag, tags=None):
    tags = [] if tags is None else tags
    tags.append(tag)
    return tags
''',
    "The default list is created once, when def runs, and every call that omits tags appends to that same list. Tests that call a function only once never see it, so always call twice.",
    "When is the expression `[]` in the signature evaluated?")

bug("6", "An average that ignores the decimals", "beginner", "Logic (operators)",
    "average([1, 2]) should be 1.5.",
    '''
def average(xs):
    return sum(xs) // len(xs)
''',
    '''
check("[1, 2]", average([1, 2]), 1.5)
check("[-1, -2]", average([-1, -2]), -1.5)
raises_("empty list", lambda: average([]), ValueError)
''',
    '''
def average(xs):
    if not xs:
        raise ValueError("average of an empty list")
    return sum(xs) / len(xs)        # / is true division; // floors
''',
    "`//` is floor division: 3 // 2 is 1, and −3 // 2 is −2, not −1. The fix also decides what an empty list means, instead of letting ZeroDivisionError escape from deep inside.",
    "What is -3 // 2?")

bug("7", "Removing even numbers leaves some behind", "intermediate", "Logic (mutation during iteration)",
    "remove_evens([2, 4, 6, 1]) should be [1].",
    '''
def remove_evens(nums):
    for n in nums:
        if n % 2 == 0:
            nums.remove(n)
    return nums
''',
    '''
check("[2, 4, 6, 1]", remove_evens([2, 4, 6, 1]), [1])
check("[1, 3]", remove_evens([1, 3]), [1, 3])
check("[]", remove_evens([]), [])
''',
    '''
def remove_evens(nums):
    return [n for n in nums if n % 2]       # build a new list
''',
    "Removing an item shifts the rest left, but the loop's internal index still advances, so the element after each removal is skipped. Build a new list, iterate over a copy (`nums[:]`), or use read and write pointers (a1.3).",
    "Trace the loop index and the list together for two steps.")

bug("8", "Every button prints the last name", "advanced", "Logic (late binding)",
    "Callbacks made in a loop all use the final value.",
    '''
def make_greeters(names):
    return [lambda: f"hi {name}" for name in names]
''',
    '''
gs = make_greeters(["ana", "bo", "cy"])
check("three greetings", [g() for g in gs], ["hi ana", "hi bo", "hi cy"])
''',
    '''
from functools import partial

def greet(name):
    return f"hi {name}"

def make_greeters(names):
    return [partial(greet, name) for name in names]   # or lambda name=name: ...
''',
    "A lambda looks up `name` when it is called, not when it is created, and by then the comprehension has finished. functools.partial (or a default argument) captures the value at creation time.",
    "When does the lambda read `name`?")

bug("9", "Editing the copy changes the original", "intermediate", "Logic (aliasing)",
    "Changing a copied grid also changes the original.",
    '''
def with_marker(grid, r, c):
    new = grid[:]
    new[r][c] = "X"
    return new
''',
    '''
g = [[".", "."], [".", "."]]
out = with_marker(g, 0, 1)
check("result", out, [[".", "X"], [".", "."]])
check("original untouched", g, [[".", "."], [".", "."]])
''',
    '''
def with_marker(grid, r, c):
    new = [row[:] for row in grid]     # copy each row (or copy.deepcopy)
    new[r][c] = "X"
    return new
''',
    "`grid[:]` is a shallow copy: a new outer list holding the same row lists. Writing into a row writes into the original's row too. Copy one level deeper, or use copy.deepcopy for arbitrary nesting.",
    "Is `new[0] is grid[0]`?")

bug("10", "A parser that crashes on real input", "intermediate", "Unexpected input",
    "Form fields arrive as strings with spaces, empty, or nonsense.",
    '''
def parse_age(s):
    return int(s)
''',
    '''
check_safe("' 42 '", lambda: parse_age(" 42 "), 42)
raises_("empty", lambda: parse_age(""), ValueError)
raises_("negative", lambda: parse_age("-5"), ValueError)
raises_("too large", lambda: parse_age("400"), ValueError)
raises_("None", lambda: parse_age(None), ValueError)
''',
    '''
def parse_age(s):
    if s is None:
        raise ValueError("age is required")
    s = s.strip()
    if not s.isdigit():                       # rejects "", "-5", "4.5", "abc"
        raise ValueError(f"age must be a whole number, got {s!r}")
    age = int(s)
    if not 0 <= age <= 150:
        raise ValueError(f"age out of range: {age}")
    return age
''',
    "The original accepts \" 42 \" (int strips whitespace) and \"-5\", and crashes with TypeError on None. Decide the contract (what is valid, what error is raised for the rest), then test each kind of bad input. One ValueError type with a clear message is easier for callers than three different exceptions.",
    "List every kind of input a form field can actually contain.")

bug("11", "A failure that never shows up", "advanced", "Swallowed exception",
    "Totals are silently wrong; no error is ever logged.",
    '''
def total_price(items):
    total = 0
    for item in items:
        try:
            total += item["price"] * item["qty"]
        except:
            pass
    return total
''',
    '''
check("good items", total_price([{"price": 2, "qty": 3}]), 6)
raises_("missing qty", lambda: total_price([{"price": 2}]), KeyError)
raises_("price as text", lambda: total_price([{"price": "2", "qty": 3}]), TypeError)
''',
    '''
def total_price(items):
    total = 0
    for item in items:
        price, qty = item["price"], item["qty"]      # KeyError names the missing field
        if not isinstance(price, (int, float)):
            raise TypeError(f"price must be a number, got {price!r}")
        total += price * qty
    return total
''',
    "A bare `except: pass` hides every error, even a typo. Worse, \"2\" * 3 is \"222\", and the next `+=` onto an int raises TypeError, which was swallowed: that item simply vanished from the total. Catch only exceptions you can handle, and let the rest propagate or log them with the traceback.",
    "What does the bare except catch, and what does it do with it?")

bug("12", "Money that does not add up", "intermediate", "Floating point",
    "0.1 + 0.2 is not equal to 0.3.",
    '''
def is_paid_in_full(payments, due):
    return sum(payments) == due
''',
    '''
check("0.1 + 0.2 against 0.3", is_paid_in_full([0.1, 0.2], 0.3), True)
check("ten payments of 0.1", is_paid_in_full([0.1] * 10, 1.0), True)
check("underpaid", is_paid_in_full([0.1, 0.1], 0.3), False)
''',
    '''
from decimal import Decimal

def is_paid_in_full(payments, due):
    # money: exact decimal arithmetic from the strings, never from floats
    return sum(Decimal(str(p)) for p in payments) == Decimal(str(due))
''',
    "Binary floats cannot represent 0.1 exactly, so 0.1 + 0.2 is 0.30000000000000004. Notice the second check passed even in the broken version: since Python 3.12, sum() uses compensated summation, which makes ten 0.1s add up to exactly 1.0. That hides some drift but cannot fix values that were never exact, and a plain loop with += would still give 0.9999999999999999. For money use Decimal (built from strings) or integer cents; for measurements use math.isclose with a tolerance. Never compare floats with ==.",
    "Print repr(0.1 + 0.2).")

bug("13", "Identity used where equality was meant", "intermediate", "Logic (is vs ==)",
    "Works in quick tests, fails on real data.",
    '''
def is_admin(role):
    return role is "admin"
''',
    '''
check("'admin'", is_admin("admin"), True)
check("built from parts", is_admin("".join(["ad", "min"])), True)
check("'user'", is_admin("user"), False)
''',
    '''
def is_admin(role):
    return role == "admin"
''',
    "`is` asks whether two names refer to the same object; `==` asks whether the values are equal. The literal \"admin\" in the test and in the function are the same cached constant, so the quick test passes; a string built at run time (from input, a file or join) is a new object, so `is` fails even though the text matches. Python 3.8+ even prints `SyntaxWarning: \"is\" with 'str' literal` when compiling this, a warning worth never ignoring. Use `is` only for None, True, False and sentinels.",
    "Are two equal strings always the same object?")

bug("14", "Deduplication that takes minutes", "advanced", "Performance",
    "Correct output, but 20,000 items take far too long.",
    '''
def dedupe(items):
    out = []
    for x in items:
        if x not in out:
            out.append(x)
    return out
''',
    '''
import time
check("keeps first-seen order", dedupe([3, 1, 3, 2, 1]), [3, 1, 2])
data = list(range(20_000)) * 2
t = time.perf_counter(); dedupe(data); ms = (time.perf_counter() - t) * 1e3
check("40,000 items under 50 ms", ms < 50, True)
''',
    '''
def dedupe(items):
    return list(dict.fromkeys(items))   # O(n): dict keys are unique and keep order
''',
    "`x not in out` scans the list, so the loop is O(n²): 20,000 distinct values mean about 200 million comparisons. dict.fromkeys keeps first-seen order with O(1) membership. A timing test with a generous budget guards against the slow version coming back.",
    "What does `x not in out` cost when out is a list?")


def bs_frames():
    a, t = [1, 3, 5, 7], 7
    lo, hi = 0, len(a) - 1
    fr = [{"cells": a, "ptr": {"lo": lo, "hi": hi}, "range": [lo, hi], "vars": f"target = {t}, lo = 0, hi = 3",
           "note": "The buggy loop runs `while lo < hi` with an inclusive hi."}]
    while lo < hi:
        mid = (lo + hi) // 2
        fr.append({"cells": a, "ptr": {"lo": lo, "mid": mid, "hi": hi}, "range": [lo, hi], "tone": {"accent": [mid]},
                   "vars": f"lo = {lo}, mid = {mid}, hi = {hi}", "note": f"a[{mid}] = {a[mid]} < {t}, so lo = mid + 1 = {mid + 1}."})
        lo = mid + 1
    fr.append({"cells": a, "ptr": {"lo": lo, "hi": hi}, "range": [lo, hi], "tone": {"crit": [lo]},
               "vars": f"lo = {lo}, hi = {hi}: lo < hi is False",
               "note": f"The loop stops with one candidate left, a[{lo}] = {a[lo]}, which is the target, but it was never compared. The function returns −1. With `lo <= hi` there is one more iteration, mid = {lo}, and a match."})
    return fr


T_BS = TRACE("array", "Why bug 3's binary search misses 7",
             "The shaded range is the part still to be searched. With an inclusive hi, a range of one element is not empty.",
             bs_frames())


def drill_for(b):
    n, title, level, category, symptom, buggy, tests, fixed, why, hint = b
    listing = (buggy.strip("\n") + "\n\n" + tests.strip("\n")) if tests else buggy.strip("\n")
    fixed_listing = fixed.strip("\n") + ("\n\n" + tests.strip("\n") if tests else "")
    return DRILL(n, f"{title} ({category})", level, [
        P(f"**Symptom.** {symptom} The checks below run against the code as written; read the FAIL lines, then find the bug before opening the answer."),
        code(f"bug{n}_broken.py", listing, setup=HARNESS),
        HINTS(hint),
        DISCLOSE("**Fix and explanation**", code(f"bug{n}_fixed.py", fixed_listing, setup=HARNESS), P(why)),
    ])


EX_SOL = solution("debug_report.py", '''
import traceback

def median(xs):
    s = sorted(xs)
    n = len(s)
    if n == 0:
        raise ValueError("median of an empty sequence")
    mid = n // 2
    return s[mid] if n % 2 else (s[mid - 1] + s[mid]) / 2

cases = [([3, 1, 2], 2), ([4, 1, 3, 2], 2.5), ([5], 5), ([-1, -3], -2.0), ([1, 1, 1, 1], 1.0)]
failures = 0
for xs, want in cases:
    got = median(xs)
    status = "ok  " if got == want else "FAIL"
    failures += got != want
    print(status, xs, "->", got)
try:
    median([])
except ValueError as e:
    print("ok   [] -> ValueError:", e)
print("failures:", failures)

def buggy_median(xs):          # the version the exercise starts from
    s = sorted(xs)
    return s[len(s) // 2]
try:
    print("buggy on [4, 1, 3, 2]:", buggy_median([4, 1, 3, 2]), " buggy on []:", end=" ")
    buggy_median([])
except IndexError:
    print("".join(traceback.format_exception_only(*__import__("sys").exc_info()[:2])).strip())
''', [
    P("**Bug 1: even lengths.** `s[len(s) // 2]` returns the upper middle value: 3 for [4, 1, 3, 2], whose median is 2.5. The even case needs the mean of the two middle values."),
    P("**Bug 2: empty input.** The original raises IndexError from inside the indexing, which tells a caller nothing about why. The fix decides the contract and raises ValueError with a message."),
    P("**Method.** Write the cases first, including the two that reveal each bug (an even length and an empty list), plus a single value, negatives and duplicates. The last line of the original's traceback names the exception, IndexError, which points straight at the indexing expression."),
])

lesson = {
    "id": "a3.1",
    "lede": "Fourteen short programs, each broken in a way that real code breaks: **syntax, off-by-one, runtime exceptions, shared mutable state, operator mistakes, mutation during iteration, late binding, aliasing, unvalidated input, swallowed exceptions, floating point, identity versus equality, and accidental O(n²)**. Each one runs against a few checks so you can read the actual FAIL lines; find the bug, then open the fix, which passes the same checks unchanged.",
    "objectives": [
        "Read a traceback from the bottom up and go straight to the failing line",
        "Find off-by-one errors by testing the smallest inputs",
        "Recognise shared-state bugs: mutable defaults, aliasing, late binding and class variables",
        "Write the checks that expose a bug before fixing it, and keep them afterwards",
        "Replace silent failure with explicit validation and specific exceptions",
    ],
    "prerequisites": ["a1.6"],
    "blocks": [
        H2("01", "method", "A method for any bug", "Reproduce, isolate, explain, fix, keep the test"),
        TABLE(["Step", "What you do", "What you have at the end"], [
            ["1. Reproduce", "Find the smallest input that shows the symptom", "A failing check"],
            ["2. Read", "Read the traceback bottom up: exception, message, then the line", "The failing statement"],
            ["3. Isolate", "Print or inspect the values just before that line (or use breakpoint())", "The first wrong value"],
            ["4. Explain", "Say why the value is wrong in one sentence", "The cause, not the symptom"],
            ["5. Fix and keep", "Change the code; rerun every check; keep the new one", "A regression test"],
        ]),
        CALLOUT("trap", "Fixing the symptom instead of the cause",
                "Wrapping the failing line in try/except, adding `if x is not None` or special-casing the one input from the bug report makes the report go away and leaves the bug. If you cannot say in one sentence why the wrong value appeared, you have not found the cause yet; bug 11 below shows where symptom-hiding leads."),
        CALLOUT("insight", "breakpoint() and pdb in one minute",
                "Put `breakpoint()` on the line before the failure and run the program. At the (Pdb) prompt: `p name` prints a value, `n` runs the next line, `s` steps into a call, `c` continues, `w` shows the stack, `q` quits. Running `python -m pdb script.py` stops on the first line; `python -X faulthandler` prints a traceback even when the process crashes hard."),
        H2("02", "bugs", "The fourteen", "Find the bug before opening the fix"),
        T_BS,
        *[drill_for(b) for b in BUGS],
        TABLE(["Category", "Bug numbers", "The check that catches it"], [
            ["Syntax", "1", "Run the file at all; CI runs every module"],
            ["Off-by-one", "2, 3", "The smallest inputs: 0, 1 and 2 items, first and last positions"],
            ["Runtime exception", "4", "An input that reaches the failing path"],
            ["Shared or aliased state", "5, 8, 9", "Call twice; check the input is unchanged"],
            ["Operators and types", "6, 12, 13", "Values with fractions, negatives, run-time strings"],
            ["Mutation during iteration", "7", "Adjacent items that both match"],
            ["Unexpected input", "10, 11", "Empty, None, wrong type, out of range"],
            ["Performance", "14", "A size-based timing check with a generous budget"],
        ]),

        H2("03", "practice", "Practice", "A bug report from start to finish"),
        {"t": "exercise", "kind": "Debug", "title": "A median function with two bugs", "difficulty": "intermediate", "minutes": 25,
         "body": [P("This function is reported as \"sometimes wrong, sometimes crashes\":"),
                  code("median_broken.py", '''
def median(xs):
    s = sorted(xs)
    return s[len(s) // 2]
''', out=False)],
         "requirements": [
             "Write checks that reproduce both reported problems before changing anything",
             "Fix the function so every check passes",
             "Choose and document what happens for an empty input",
             "Keep the checks, including a single value, negatives and duplicates",
         ],
         "hint": "Try a list of even length, then an empty list.",
         "solution": EX_SOL},

        CALLOUT("scenario", "A nightly total that was off by a few cents",
                "**Symptom.** A reconciliation job flagged a mismatch of a few cents every few nights. Rerunning by hand always matched.",
                "**Mechanism.** Two of the bugs in this lesson at once. Amounts were summed as floats (bug 12), so totals drifted in the last digits; and a `try/except: pass` around each row (bug 11) silently skipped rows whose amount arrived as a string, which happened only for one upstream source that ran at night.",
                "**Fix.** Amounts parsed to Decimal at the boundary, with a ValueError naming the row for anything unparseable; the bare except removed; and two regression checks: one summing 0.1 ten times, one feeding a string amount and expecting an error rather than a smaller total."),
    ],
    "takeaways": [
        "**Reproduce** with the smallest failing input before changing code.",
        "Read tracebacks **bottom up**: exception type, message, then the line.",
        "Test **0, 1 and 2** items and the **first and last** positions to catch off-by-one errors.",
        "Call functions **twice** and check inputs are **unchanged** to catch shared state.",
        "Never **mutate a list while iterating** over it; build a new one.",
        "Validate input at the boundary with **specific exceptions and messages**; never `except: pass`.",
        "Use **Decimal or integer cents** for money and **math.isclose** for measurements.",
        "Keep every reproduction as a **regression test**.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "`lo, hi = 0, len(a) - 1` with `while lo < hi:`. What goes wrong?",
         "options": ["It raises IndexError on an empty list", "A one-element range is never checked", "It loops forever when the target is absent", "Nothing: the loop is correct as written"], "answer": 1,
         "why": "hi is inclusive, so lo == hi still leaves one element. The loop exits without comparing it, which is how bug 3 misses the last value."},
        {"stem": "`for n in nums: if n % 2 == 0: nums.remove(n)` on [2, 4, 6, 1] leaves?",
         "options": ["[1]", "[4, 1]", "[2, 6, 1]", "[]"], "answer": 1,
         "why": "Removing 2 shifts 4 into index 0, and the loop moves on to index 1, which is now 6. 6 is removed, and the loop then sees 1. 4 was never examined."},
        {"stem": "Why does `role is \"admin\"` pass a quick test but fail in production?",
         "options": ["`is` is slower than == on long strings", "Run-time strings are new, separate objects", "Python strings are mutable after creation", "Production runs a different Python version"], "answer": 1,
         "why": "Identical literals in one module are often the same object, so `is` happens to be True. A string read from input or built with join is a different object with equal text."},
        {"stem": "What is the main harm of `except: pass` around a calculation?",
         "options": ["It makes every iteration of the loop slower", "Errors vanish and results are silently wrong", "It only catches KeyError, missing the others", "It prevents a finally clause from running"], "answer": 1,
         "why": "It catches every exception, including programming mistakes, and discards it. The program carries on with a wrong result and no record of why."},
    ]},
    "interview": {"title": "In an interview", "sub": "Debugging questions test method, not luck.", "questions": [
        {"level": "core", "q": "Here is a function and a bug report. Walk me through how you debug it.",
         "strong": "Reproduce, smallest input, read the trace, form a hypothesis, test it, keep the test.",
         "answer": [P("First reproduce it with the smallest input I can find, and write that as a failing check. Then read the traceback or compare expected and actual to find the first wrong value, inspect the state just before it, and say in one sentence why it is wrong. Fix the cause, rerun all the checks, and keep the new one as a regression test.")]},
        {"level": "core", "q": "What are the most common Python-specific bugs you look for in review?",
         "strong": "Mutable defaults, late binding, aliasing, mutation during iteration, is vs ==, bare except.",
         "answer": [P("Mutable default arguments; closures capturing loop variables; shallow copies of nested data; modifying a list while iterating; `is` used for value comparison; bare or overly broad except clauses; float equality; and accidental O(n²) from `in` on a list inside a loop.")]},
        {"level": "advanced", "q": "A bug happens in production once a day and you cannot reproduce it locally. What do you do?",
         "strong": "Logs with context, differences in input and environment, make it deterministic.",
         "answer": [P("Add structured logging around the failing path with the inputs and a correlation id, and capture the full traceback. Compare what differs in production: data sources, timing and concurrency, configuration, versions. Once a log shows the triggering input, turn it into a deterministic test. If timing is involved, look for shared state between threads or requests.")]},
    ]},
}

emit(lesson, "courses/practice/lessons/academy/03_debug/a3.1.js", "Bug Hunt")
