"""Academy 0.2 — Testing Your Own Code: assert, pytest and oracles."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from pk import CALLOUT, H2, P, PLAIN, PYTEST, TABLE, UL, VIZ, code, emit, solution  # noqa: E402


def tdd_svg():
    steps = [("RED", "write a test that fails", "--crit"), ("GREEN", "simplest code that passes", "--good"),
             ("REFACTOR", "clean up; tests stay green", "--accent")]
    s = ['<svg viewBox="0 0 760 190" width="100%" role="img" aria-label="The test-driven development loop: red, green, refactor">']
    for i, (name, sub, tone) in enumerate(steps):
        x = 40 + i * 250
        s.append(f'<rect x="{x}" y="40" width="190" height="74" rx="10" style="fill:var({tone});fill-opacity:.14;stroke:var({tone})" stroke-width="2"/>')
        s.append(f'<text x="{x + 95}" y="70" text-anchor="middle" class="s-label" style="fill:var({tone})">{i + 1}. {name}</text>')
        s.append(f'<text x="{x + 95}" y="94" text-anchor="middle" class="s-sub">{sub}</text>')
        if i < 2:
            s.append(f'<line x1="{x + 196}" y1="77" x2="{x + 242}" y2="77" class="s-stroke" stroke-width="2" marker-end="url(#tdd-a)"/>')
    s.append('<path d="M 635 118 C 635 170, 135 170, 135 120" fill="none" class="s-stroke" stroke-width="2" stroke-dasharray="5 4" marker-end="url(#tdd-a)"/>')
    s.append('<text x="385" y="178" text-anchor="middle" class="s-sub">next behaviour: a new failing test</text>')
    s.append('<defs><marker id="tdd-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" style="fill:var(--ink-3)"/></marker></defs>')
    s.append("</svg>")
    return "\n".join(s)


ASSERT = code("assert_basics.py", '''
def mean(values):
    if not values:
        raise ValueError("mean of an empty sequence")
    return sum(values) / len(values)

assert mean([2, 4, 6]) == 4
assert mean([5]) == 5
try:
    mean([])
except ValueError as e:
    print("empty input raises:", e)

# Floats: never compare computed floats with ==
import math
print(0.1 + 0.2 == 0.3, math.isclose(0.1 + 0.2, 0.3))
assert math.isclose(mean([0.1, 0.2]), 0.15)
print("all asserts passed")
''')

PARAM = code("test_slugify.py", PYTEST('''
import re
import pytest

def slugify(title: str) -> str:
    """'Hello, World!' -> 'hello-world'"""
    words = re.findall(r"[a-z0-9]+", title.lower())
    return "-".join(words)

@pytest.mark.parametrize("title, expected", [
    ("Hello, World!", "hello-world"),          # normal case
    ("", ""),                                  # empty input
    ("a", "a"),                                # single character
    ("  spaces   everywhere ", "spaces-everywhere"),
    ("Python 3.14 is out", "python-3-14-is-out"),
    ("---", ""),                               # nothing usable
    ("Ünïcödé", "n-c-d"),                      # a decision, recorded by the test
])
def test_slugify(title, expected):
    assert slugify(title) == expected

def test_slug_is_idempotent():
    s = slugify("Already a Slug")
    assert slugify(s) == s
'''), caption="Seven rows from one test function, each reported as its own test, plus the idempotence test: 8 passed. The Unicode row records a decision rather than an accident: accented letters are dropped. If that is wrong for your product, the test is where the decision gets changed.")

FIXTURE = code("test_inventory.py", PYTEST('''
import pytest

class Inventory:
    def __init__(self):
        self.stock = {}
    def add(self, item, qty):
        if qty <= 0:
            raise ValueError("quantity must be positive")
        self.stock[item] = self.stock.get(item, 0) + qty
    def remove(self, item, qty):
        if self.stock.get(item, 0) < qty:
            raise KeyError(f"not enough {item}")
        self.stock[item] -= qty
        if self.stock[item] == 0:
            del self.stock[item]

@pytest.fixture
def inv():
    """A fresh, pre-stocked inventory for every test: no test sees another's changes."""
    i = Inventory()
    i.add("apple", 5)
    return i

def test_add_accumulates(inv):
    inv.add("apple", 3)
    assert inv.stock == {"apple": 8}

def test_remove_to_zero_deletes_key(inv):
    inv.remove("apple", 5)
    assert inv.stock == {}

def test_cannot_remove_more_than_stock(inv):
    with pytest.raises(KeyError, match="not enough apple"):
        inv.remove("apple", 6)

@pytest.mark.parametrize("bad", [0, -1])
def test_rejects_non_positive_quantity(inv, bad):
    with pytest.raises(ValueError):
        inv.add("pear", bad)
'''), caption="A fixture builds the starting state; pytest passes it by matching the parameter name. pytest.raises checks both that an exception happens and which one.")

RED = code("tdd_red.py", PYTEST('''
def roman(n: int) -> str:
    # First attempt: handles additive numerals only
    out = ""
    for value, sym in [(1000, "M"), (500, "D"), (100, "C"), (50, "L"), (10, "X"), (5, "V"), (1, "I")]:
        while n >= value:
            out += sym
            n -= value
    return out

import pytest
@pytest.mark.parametrize("n, want", [(1, "I"), (3, "III"), (8, "VIII"), (4, "IV"), (9, "IX"), (1994, "MCMXCIV")])
def test_roman(n, want):
    assert roman(n) == want
'''), caption="Red: the tests are written first and three of them fail. The failure message shows the actual value, which tells you what is missing: the subtractive pairs.")

GREEN = code("tdd_green.py", PYTEST('''
PAIRS = [(1000, "M"), (900, "CM"), (500, "D"), (400, "CD"), (100, "C"), (90, "XC"),
         (50, "L"), (40, "XL"), (10, "X"), (9, "IX"), (5, "V"), (4, "IV"), (1, "I")]

def roman(n: int) -> str:
    if not 1 <= n <= 3999:
        raise ValueError("roman numerals cover 1..3999")
    out = []
    for value, sym in PAIRS:            # the subtractive pairs are just more table rows
        count, n = divmod(n, value)
        out.append(sym * count)
    return "".join(out)

import pytest
@pytest.mark.parametrize("n, want", [(1, "I"), (3, "III"), (8, "VIII"), (4, "IV"), (9, "IX"), (1994, "MCMXCIV"), (3999, "MMMCMXCIX")])
def test_roman(n, want):
    assert roman(n) == want

@pytest.mark.parametrize("bad", [0, -5, 4000])
def test_out_of_range(bad):
    with pytest.raises(ValueError):
        roman(bad)
'''), caption="Green, then refactor: the fix is data, not more if-statements. The loop became divmod and a join while the tests stayed green, which is the point of having them.")

ORACLE = code("test_with_hypothesis.py", PYTEST('''
from hypothesis import given, strategies as st

def merge_sorted(a, b):
    """Merge two sorted lists in O(len(a) + len(b))."""
    i = j = 0
    out = []
    while i < len(a) and j < len(b):
        if a[i] <= b[j]:
            out.append(a[i]); i += 1
        else:
            out.append(b[j]); j += 1
    out.extend(a[i:])
    out.extend(b[j:])
    return out

sorted_lists = st.lists(st.integers(-50, 50)).map(sorted)

@given(sorted_lists, sorted_lists)
def test_matches_the_oracle(a, b):
    assert merge_sorted(a, b) == sorted(a + b)      # sorted() is the oracle

@given(sorted_lists, sorted_lists)
def test_properties(a, b):
    out = merge_sorted(a, b)
    assert len(out) == len(a) + len(b)
    assert all(x <= y for x, y in zip(out, out[1:]))
'''), caption="hypothesis generates the inputs: by default 100 examples per test, including empty lists, duplicates and extremes, and when a test fails it shrinks the input to the smallest one that still fails.")

SHRINK = code("hypothesis_finds_a_bug.py", PYTEST('''
from hypothesis import given, settings, strategies as st

def merge_sorted_buggy(a, b):
    i = j = 0
    out = []
    while i < len(a) and j < len(b):
        if a[i] <= b[j]:
            out.append(a[i]); i += 1
        else:
            out.append(b[j]); j += 1
    out.extend(a[i:])          # forgot the rest of b
    return out

@settings(database=None)
@given(st.lists(st.integers(0, 9)).map(sorted), st.lists(st.integers(0, 9)).map(sorted))
def test_merge(a, b):
    assert merge_sorted_buggy(a, b) == sorted(a + b)
'''), caption="The bug is found and the failing input shrunk to the smallest example. Read the 'Failing test case' line: that is the case to add to your parametrized tests for good.")

EX_SOL = solution("test_find_bugs.py", PYTEST('''
import pytest

def chunk(items, size):
    """Split items into lists of at most `size`."""
    if size <= 0:
        raise ValueError("size must be positive")
    return [items[i:i + size] for i in range(0, len(items), size)]

# Three plausible buggy versions; a good suite rejects all of them.
def chunk_drops_tail(items, size):
    return [items[i:i + size] for i in range(0, len(items) - size + 1, size)]
def chunk_off_by_one(items, size):
    return [items[i:i + size + 1] for i in range(0, len(items), size)]
def chunk_no_check(items, size):
    return [items[i:i + size] for i in range(0, len(items), size or 1)]

CASES = [([], 3, []), ([1], 3, [[1]]), ([1, 2, 3], 3, [[1, 2, 3]]),
         ([1, 2, 3, 4, 5], 2, [[1, 2], [3, 4], [5]]), ([1, 2, 3], 1, [[1], [2], [3]])]

@pytest.mark.parametrize("items, size, want", CASES)
def test_chunk(items, size, want):
    assert chunk(items, size) == want

@pytest.mark.parametrize("bad", [0, -1])
def test_rejects_bad_size(bad):
    with pytest.raises(ValueError):
        chunk([1, 2], bad)

def suite_rejects(f):
    """Run the same cases against a candidate; True if any case catches it."""
    try:
        for items, size, want in CASES:
            if f(items, size) != want:
                return True
        f([1, 2], 0)
    except ValueError:
        return False
    except Exception:
        return True
    return True

def test_suite_catches_every_planted_bug():
    for buggy in (chunk_drops_tail, chunk_off_by_one, chunk_no_check):
        assert suite_rejects(buggy), buggy.__name__
'''), [
    P("**Which case catches which bug.** The tail-dropping version fails `[1, 2, 3, 4, 5]` with size 2 (the `[5]` is lost) and `[1]` with size 3 (nothing at all). The off-by-one version fails every multi-chunk case. The version without the size check fails only the bad-size test: no normal input reveals a missing validation."),
    P("**The habit.** Write each test so that it would fail for a plausible wrong implementation. A test that only passes the correct code and the buggy code alike is decoration. Mutation-testing tools (mutmut, cosmic-ray) automate this: they plant small bugs and report every one your suite fails to catch."),
])

lesson = {
    "id": "a0.2",
    "lede": "Code you have not tested is code you hope works. This lesson builds the testing habit every later lesson relies on: **an edge-case checklist, `assert` for quick checks, pytest with parametrized cases and fixtures, a red-green-refactor loop run for real with its failures shown, and random testing against a brute-force oracle with hypothesis, which finds the input you did not think of and shrinks it to the smallest example.**",
    "objectives": [
        "Derive the edge cases of a function from a checklist before writing any test",
        "Write pytest tests with parametrize, fixtures and pytest.raises",
        "Run a red-green-refactor loop and read a failing test's report",
        "Test a function against an oracle on generated inputs with hypothesis, and read a shrunk failing example",
        "Judge whether a test suite would catch a plausible bug",
    ],
    "prerequisites": ["a0.1"],
    "blocks": [
        H2("01", "checklist", "What to test", "The edge-case checklist"),
        P("Most bugs live at boundaries, not in the ordinary case you thought about while writing. Before writing a test, run the function's inputs through this checklist and write down the expected result for each case that applies. If you cannot say what the answer should be, that is a question for whoever set the requirement, and you have found it before the bug did."),
        TABLE(["Category", "Cases to try", "Typical bug it catches"], [
            ["Empty", "`[]`, `\"\"`, `{}`, `None`, zero rows", "Index error on `items[0]`; division by `len()` of zero"],
            ["One element", "`[x]`, a one-character string", "Loops that assume a neighbour; `range(1, n)` that skips everything"],
            ["Duplicates", "all equal, many repeats", "Strict `<` against `<=`; sets that silently drop values"],
            ["Negative and zero", "`-1`, `0`, `-0.0`", "Sentinels initialised to 0; `if x:` treating 0 as missing"],
            ["Boundaries", "first and last index, exact multiples, the maximum allowed", "Off-by-one in ranges and pagination"],
            ["Large", "the biggest n the constraints allow", "O(n²) that is fine on tests and times out in production"],
            ["Invalid", "wrong type, out of range, malformed text", "Crashes deep inside instead of a clear error at the boundary"],
            ["Order", "sorted, reverse-sorted, random", "Worst cases for naive quicksort; code that assumes order"],
        ]),
        ASSERT,
        CALLOUT("trap", "assert is not input validation",
                "Running Python with `-O` removes every `assert` statement. Use `assert` in tests and for internal invariants that indicate a bug if broken; validate user input and API arguments with an `if` that raises a real exception, as `mean` does above."),

        H2("02", "pytest", "pytest", "Plain functions, plain asserts, and a report that shows the values"),
        P("pytest collects every function whose name starts with `test_` in files named `test_*.py`, runs each in isolation, and on failure prints the values on both sides of the failing `assert`. Run it with `pytest -q` from the project folder; `-k slug` runs the tests whose names contain \"slug\", and `-x` stops at the first failure. Each listing below runs pytest on itself, so the output under it is a real session."),
        PARAM,
        FIXTURE,
        TABLE(["Tool", "Use it for", "Example"], [
            ["`@pytest.mark.parametrize`", "One behaviour, many input rows", "the slugify table above"],
            ["`@pytest.fixture`", "Setup shared by tests, rebuilt for each one", "a fresh inventory, a temporary directory"],
            ["`pytest.raises(E, match=...)`", "The error path", "removing more stock than exists"],
            ["`tmp_path` (built-in fixture)", "Files without touching the real disk", "a CSV processor's input file"],
            ["`monkeypatch` (built-in fixture)", "Replace an environment variable, a function or the clock", "make a retry test run without sleeping"],
            ["`pytest.approx`", "Floating-point results", "`assert mean([0.1, 0.2]) == pytest.approx(0.15)`"],
        ]),

        H2("03", "tdd", "Red, green, refactor", "Write the test first and watch it fail"),
        VIZ("The test-driven loop", "Writing the test first forces you to decide what the function should do before deciding how. Seeing it fail proves the test can fail: a test that has never been red might be testing nothing.", tdd_svg()),
        RED,
        GREEN,
        CALLOUT("insight", "Why watch it fail first",
                "A test written after the code often passes on its first run, and that proves less than it seems: the test might import the wrong function, assert on the wrong variable, or never run. Seeing three specific failures, with the actual values printed, confirms the tests exercise the code, and tells you exactly what the implementation is missing."),

        H2("04", "oracle", "Testing against an oracle", "Let the machine choose the inputs"),
        P("Hand-written cases share your blind spots. **Property-based testing** generates inputs and checks a property that must always hold: the result equals a slow but obviously correct oracle, or keeps a length, or stays sorted. hypothesis is the standard Python library for it (`pip install hypothesis`), and it plugs into pytest."),
        ORACLE,
        SHRINK,
        UL("**Oracle**: a slow, simple implementation (`sorted(a + b)`, a brute-force loop). The fast version must agree with it.",
           "**Invariant**: something true of every correct output (length preserved, output sorted, each input element present).",
           "**Round trip**: decode(encode(x)) == x, for parsers, serialisers and compressors.",
           "Without hypothesis, a loop over `random.Random(seed)` inputs does the same job without the shrinking, which is how the other Academy lessons stress-test their solutions."),

        {"t": "exercise", "kind": "Challenge", "title": "A suite that catches planted bugs", "difficulty": "core", "minutes": 30,
         "body": [P("`chunk(items, size)` splits a list into lists of at most `size` items and raises `ValueError` for a size below 1. Write a pytest suite for it, then prove the suite's worth: write three plausible buggy versions and show that each one fails at least one of your tests.")],
         "requirements": [
             "Use parametrize for the normal cases and cover empty input, one item, an exact multiple and a remainder",
             "Test the error path with pytest.raises",
             "Write three buggy implementations a real person might produce",
             "Show, in a test, that your cases reject every buggy version",
             "Say which of your cases catches which bug",
         ],
         "hint": "Ask what each bug would do to the last, short chunk, and to a size of zero.",
         "solution": EX_SOL},

        CALLOUT("scenario", "A refactor that passed every test and broke checkout",
                "**Symptom.** After a tidy-up of a discount function, every test passed and the change shipped. That evening, orders with exactly one item were charged the full price without their discount.",
                "**Mechanism.** The tests covered baskets of three and five items, all written after the code from the developer's own examples. The refactor changed `range(len(items))` to `range(1, len(items))` to skip a header that only one caller had. No test had a one-item basket, the single-element case on the checklist.",
                "**Fix.** A parametrized test over baskets of 0, 1, 2 and 50 items, plus a hypothesis property comparing the discounted total with a slow reference that applies each rule item by item. The property test failed on the old refactor within its first few examples, with the shrunk input `[Item(price=1)]`."),
    ],
    "takeaways": [
        "Run every function's inputs through the **edge-case checklist**: empty, one, duplicates, negatives, boundaries, large, invalid, order.",
        "`assert` belongs in **tests and invariants**; `python -O` removes it, so it cannot validate input.",
        "pytest runs plain `test_` functions and **prints the values** of a failing comparison.",
        "**parametrize** turns one test into a table of cases; **fixtures** give each test a fresh starting state.",
        "Write the test first and **watch it fail**: a test that was never red may be testing nothing.",
        "**Property-based tests** check an oracle, an invariant or a round trip on generated inputs.",
        "hypothesis **shrinks** a failure to the smallest input; add that input to your permanent cases.",
        "A suite is only as good as the **bugs it would catch**; check it against plausible wrong versions.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "A function validates its argument with `assert n > 0`. What happens when the program runs with `python -O`?",
         "options": ["The assert still raises AssertionError as usual", "The check is removed; bad input passes", "Python refuses to start the program at all", "The assert is turned into a warning on stderr"], "answer": 1,
         "why": "-O strips assert statements entirely, so the validation disappears. That is why input checks use `if ...: raise ValueError`. Nothing warns, and the program starts normally."},
        {"stem": "Your new test passes the first time you run it. What should you do before trusting it?",
         "options": ["Nothing, since a passing test is the goal", "Break the code and check that it fails", "Run it ten more times in a row to confirm", "Delete it and keep only the older tests"], "answer": 1,
         "why": "A test that has never failed might not exercise the code at all. Breaking the code (or writing the test before the code) shows it can fail. Re-running a deterministic test proves nothing new."},
        {"stem": "What does hypothesis do when one of its generated inputs makes a test fail?",
         "options": ["Reports the first failing input exactly as it was generated", "Retries the test, hoping that it was flaky", "Shrinks the input to the smallest one that still fails", "Skips the input and moves on to the next one"], "answer": 2,
         "why": "Shrinking turns a random 40-element failure into something like `a=[], b=[0]`, which is far easier to debug. It does not treat failures as flakiness or skip them."},
        {"stem": "Which case from the checklist most often exposes a loop written as `for i in range(1, len(items))`?",
         "options": ["A list of a thousand items", "A list with one item", "A list sorted in reverse", "A list of negative numbers"], "answer": 1,
         "why": "With one item the range is empty, so the loop body never runs and that item is ignored. Size, order and sign do not change which indices the range skips."},
    ]},
    "interview": {"title": "In an interview", "sub": "Testing questions check whether you think about failure before it happens.", "questions": [
        {"level": "core", "q": "You have written a function in the interview. What tests do you mention?",
         "strong": "Names concrete edge cases with expected answers, not \"I would test it\".",
         "answer": [P("I list them with the answers: empty input, one element, all duplicates, negatives or zero, the boundary where the answer is the first or last element, and the largest input for performance. Then I trace two of them through my code aloud. If there is time, I would compare against the brute force on random inputs.")],
         "weak": "\"I would write some unit tests\" with no cases named."},
        {"level": "core", "q": "What is the difference between a fixture and parametrize in pytest?",
         "strong": "Fixture provides state or resources to tests; parametrize multiplies one test over inputs.",
         "answer": [P("A fixture supplies something a test needs, a fresh object, a temporary directory, a database connection, built before the test and cleaned up after, and shared by name across tests. Parametrize runs one test function once per row of inputs, each reported separately. They combine: a parametrized test can take fixtures too.")]},
        {"level": "advanced", "q": "When is property-based testing worth the effort over example-based tests?",
         "strong": "Gives concrete property kinds (oracle, invariant, round trip) and where they pay off.",
         "answer": [P("When the input space is large and the correct behaviour is easy to state but hard to enumerate: parsers and serialisers (round trip), algorithms with a slow reference (oracle), and data transformations with invariants such as preserved length or sortedness. Example tests still document specific decisions and regressions; I keep both, and add every input hypothesis shrinks to the example tests.")]},
    ]},
}

emit(lesson, "courses/practice/lessons/academy/00_start/a0.2.js", "Testing Your Own Code")
