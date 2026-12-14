"""Academy 3.2 — Code review, refactoring under tests, profiling and measured optimisation."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from pk import CALLOUT, DISCLOSE, DRILL, H2, HINTS, P, PYTEST, TABLE, VIZ, code, emit, run, solution  # noqa: E402

ORIGINAL = '''
def report(orders, customers):
    # orders: list of dicts with customer_id, amount, status; customers: list of dicts with id, name
    result = []
    for c in customers:
        total = 0
        count = 0
        for o in orders:
            if o["customer_id"] == c["id"]:
                if o["status"] == "paid":
                    total = total + o["amount"]
                    count = count + 1
        if count > 0:
            result.append(c["name"] + ": " + str(count) + " orders, " + str(round(total, 2)))
    result.sort()
    return result
'''

REFACTORED = '''
from collections import defaultdict

def paid_totals(orders):
    """customer_id -> (number of paid orders, total amount in cents)."""
    totals = defaultdict(lambda: [0, 0])
    for o in orders:
        if o["status"] == "paid":
            t = totals[o["customer_id"]]
            t[0] += 1
            t[1] += o["amount_cents"]
    return totals

def report(orders, customers):
    totals = paid_totals(orders)
    lines = []
    for c in customers:
        if c["id"] in totals:
            count, cents = totals[c["id"]]
            lines.append(f"{c['name']}: {count} orders, {cents / 100:.2f}")
    return sorted(lines)
'''

DATA = '''
import random
def make_data(n_customers, n_orders, seed=0):
    rng = random.Random(seed)
    customers = [{"id": i, "name": f"cust{i:05d}"} for i in range(n_customers)]
    orders = []
    for _ in range(n_orders):
        cents = rng.randint(100, 50_000)
        orders.append({"customer_id": rng.randrange(n_customers), "amount": cents / 100,
                       "amount_cents": cents, "status": rng.choice(["paid", "paid", "refunded", "pending"])})
    return customers, orders
'''

# measure both versions at several sizes, here at build time, and draw the bars from the numbers
MEASURE = DATA + "\nimport time, json\nns = {}\n" + "exec(" + repr(ORIGINAL) + ", ns)\nold = ns['report']\nns2 = {}\nexec(" + repr(REFACTORED) + ", ns2)\nnew = ns2['report']\n" + '''
out = []
for n in (500, 1000, 2000, 4000):
    cs, os_ = make_data(n, n * 5)
    t = time.perf_counter(); a = old(os_, cs); t1 = time.perf_counter() - t
    t = time.perf_counter(); b = new(os_, cs); t2 = time.perf_counter() - t
    norm = lambda lines: [(l.split(":")[0], l.split(" ")[1], round(float(l.rsplit(" ", 1)[1]), 2)) for l in lines]
    out.append([n, round(t1 * 1e3, 1), round(t2 * 1e3, 2), norm(a) == norm(b)])
print(json.dumps(out))
'''
TIMES = json.loads(run(MEASURE).splitlines()[-1])


def bars_svg(rows):
    W, H, left, top, bh = 560, 230, 120, 20, 16
    mx = max(r[1] for r in rows)
    scale = (W - left - 90) / mx
    parts = [f'<svg viewBox="0 0 {W} {H}" role="img" aria-label="Running time of the original and refactored report">']
    y = top
    for n, t_old, t_new, _ in rows:
        parts.append(f'<text x="{left - 10}" y="{y + bh + 4}" text-anchor="end" class="s-text" font-size="12">{n:,} customers</text>')
        w1, w2 = max(1.5, t_old * scale), max(1.5, t_new * scale)
        parts.append(f'<rect x="{left}" y="{y}" width="{w1:.1f}" height="{bh}" style="fill:var(--crit);fill-opacity:.35;stroke:var(--crit)"/>')
        parts.append(f'<text x="{left + w1 + 6:.1f}" y="{y + 12}" class="s-text" font-size="11">{t_old:,} ms</text>')
        parts.append(f'<rect x="{left}" y="{y + bh + 3}" width="{w2:.1f}" height="{bh}" style="fill:var(--good);fill-opacity:.35;stroke:var(--good)"/>')
        parts.append(f'<text x="{left + w2 + 6:.1f}" y="{y + bh + 15}" class="s-text" font-size="11">{t_new} ms</text>')
        y += 2 * bh + 16
    parts.append(f'<rect x="{left}" y="{H - 18}" width="12" height="10" style="fill:var(--crit);fill-opacity:.35;stroke:var(--crit)"/><text x="{left + 18}" y="{H - 9}" class="s-text" font-size="11">original, nested loops</text>')
    parts.append(f'<rect x="{left + 200}" y="{H - 18}" width="12" height="10" style="fill:var(--good);fill-opacity:.35;stroke:var(--good)"/><text x="{left + 218}" y="{H - 9}" class="s-text" font-size="11">refactored, one pass</text>')
    parts.append("</svg>")
    return "".join(parts)


assert all(r[3] for r in TIMES), "versions disagree"
ratio = TIMES[-1][1] / TIMES[0][1]
V_BARS = VIZ("Measured: the same report before and after the refactor",
             f"Each pair of bars is one run at that size, with five orders per customer, measured while this lesson was built; both versions reported the same customers, counts and amounts at every size (the only difference is that the refactor prints two decimals). Doubling the customers roughly quadruples the original's time ({TIMES[0][1]:,} ms to {TIMES[-1][1]:,} ms over an 8× increase, about {ratio:.0f}×), the signature of O(n²). The refactored version grows linearly and stays in single-digit milliseconds.",
             bars_svg(TIMES))

REVIEW = code("review_target.py", ORIGINAL + DATA + '''
customers, orders = make_data(3, 8)
for line in report(orders, customers):
    print(line)
''', caption="The code under review. It works, which is why it shipped; the review below is about what it will cost to keep it working.")

TESTS_FIRST = code("test_report.py", PYTEST('''
import pytest
''' + REFACTORED + '''

C = [{"id": 1, "name": "ana"}, {"id": 2, "name": "bo"}, {"id": 3, "name": "cy"}]

def order(cid, cents, status="paid"):
    return {"customer_id": cid, "amount_cents": cents, "status": status}

def test_totals_and_counts():
    assert report([order(1, 1050), order(1, 250), order(2, 99)], C) == ["ana: 2 orders, 13.00", "bo: 1 orders, 0.99"]

def test_unpaid_orders_are_ignored():
    assert report([order(1, 500, "refunded"), order(1, 500, "pending")], C) == []

def test_customers_without_orders_are_omitted():
    assert report([order(3, 100)], C) == ["cy: 1 orders, 1.00"]

def test_orders_for_unknown_customers_are_ignored():
    assert report([order(99, 100)], C) == []

def test_empty_inputs():
    assert report([], []) == [] and report([], C) == []

@pytest.mark.parametrize("cents, shown", [(1, "0.01"), (10, "0.10"), (1005, "10.05"), (99999, "999.99")])
def test_money_formatting(cents, shown):
    assert report([order(1, cents)], C) == [f"ana: 1 orders, {shown}"]
'''), caption="These tests pin the behaviour before the refactor and run unchanged after it. Writing them exposed a question the original never answered: amounts were floats, and round(total, 2) prints 13.0, not 13.00.")

PROFILE = code("profile_it.py", DATA + "\nns = {}\nexec(" + repr(ORIGINAL) + ''', ns)
report = ns["report"]

import cProfile, pstats
customers, orders = make_data(1500, 7500)
pr = cProfile.Profile()
pr.enable(); report(orders, customers); pr.disable()
st = pstats.Stats(pr).stats            # {(file, line, name): (calls, ncalls, tottime, cumtime, callers)}
print(f"{'function':28} {'calls':>7} {'own time':>9} {'total':>9}")
for (_, _, name), (_, nc, tt, ct, _) in sorted(st.items(), key=lambda kv: -kv[1][3])[:4]:
    print(f"{name[:28]:28} {nc:7,} {tt * 1e3:7.1f}ms {ct * 1e3:7.1f}ms")
''', caption="cProfile counts calls and time per function. Here almost all the time is in report itself, not in anything it calls: the cost is the nested loop's comparisons, 1,500 × 7,500 = 11.25 million of them, which a function-level profiler cannot split further. Line-level detail needs a tool such as line_profiler, or reasoning about the loops, as the review did.")

MEMORY = code("memory.py", '''
import tracemalloc

def read_all(n):
    rows = [f"row {i},{i * 2},{i * 3}" for i in range(n)]       # everything in memory
    return sum(int(r.split(",")[1]) for r in rows)

def read_stream(n):
    rows = (f"row {i},{i * 2},{i * 3}" for i in range(n))       # one row at a time
    return sum(int(r.split(",")[1]) for r in rows)

for f in (read_all, read_stream):
    tracemalloc.start()
    total = f(500_000)
    _, peak = tracemalloc.get_traced_memory()
    tracemalloc.stop()
    print(f"{f.__name__:12} total = {total:,}   peak memory {peak / 1e6:6.1f} MB")
''', caption="Same answer, very different peak memory: the list holds all 500,000 strings at once; the generator holds one. tracemalloc measures Python allocations only, which is what you need to find the line responsible.")

DRILLS = [
    DRILL("R1", "Review this function: list every problem you would raise", "intermediate", [
        code("review_me.py", '''
def process(d, l=[]):
    for i in range(len(d)):
        x = d[i]
        if x != None:
            if type(x) == int or type(x) == float:
                l.append(x * 1.1)
    return l
''', out=False),
        HINTS("There are at least six: look at the signature, the loop, the None check, the type check, the magic number and the names."),
        DISCLOSE("**Review comments**", P("1. **Mutable default** `l=[]`: results leak between calls. 2. **Names** `d`, `l`, `x` say nothing; `l` is also easily confused with 1. 3. **Index loop**: `for x in d` is simpler. 4. **`!= None`** should be `is not None`. 5. **`type(x) == int`** rejects subclasses of int and float; use `isinstance(x, (int, float))`, and decide whether bool counts, because isinstance(True, int) is True. 6. **Magic number** 1.1: name it (`MARKUP = 1.1`). 7. It **mutates and returns** a list it may not own. 8. No docstring or type hints."),
                 code("reviewed.py", '''
MARKUP = 1.1

def marked_up(values: list[object]) -> list[float]:
    """Numbers from values (bools excluded) multiplied by MARKUP; other items are skipped."""
    return [v * MARKUP for v in values
            if isinstance(v, (int, float)) and not isinstance(v, bool)]

print(marked_up([10, None, "x", 2.5, True]), marked_up([10]), marked_up([10]))
''')),
    ]),
    DRILL("R2", "Remove the duplication without changing behaviour", "intermediate", [
        code("duplicated.py", '''
def area_report(shapes):
    out = []
    for s in shapes:
        if s["kind"] == "square":
            a = s["size"] * s["size"]
            out.append("square " + str(round(a, 2)))
        elif s["kind"] == "circle":
            a = 3.14159 * s["size"] * s["size"]
            out.append("circle " + str(round(a, 2)))
        elif s["kind"] == "triangle":
            a = 0.5 * s["size"] * s["size"]
            out.append("triangle " + str(round(a, 2)))
    return out

print(area_report([{"kind": "square", "size": 2}, {"kind": "circle", "size": 1}, {"kind": "triangle", "size": 3}]))
'''),
        HINTS("The three branches differ only in one factor. Put the factors in a dict."),
        DISCLOSE("**Refactor**", code("table_driven.py", '''
import math

AREA_FACTOR = {"square": 1, "circle": math.pi, "triangle": 0.5}   # area = factor * size²

def area_report(shapes):
    out = []
    for s in shapes:
        factor = AREA_FACTOR.get(s["kind"])
        if factor is None:
            raise ValueError(f"unknown shape: {s['kind']!r}")
        out.append(f"{s['kind']} {round(factor * s['size'] ** 2, 2)}")
    return out

print(area_report([{"kind": "square", "size": 2}, {"kind": "circle", "size": 1}, {"kind": "triangle", "size": 3}]))
'''), P("Output matches, except the circle now uses math.pi rather than 3.14159; both round to 3.14 here, but say so in the review, because it is a behaviour change for large sizes. Unknown kinds were silently skipped; they now raise, which is a deliberate decision worth a test.")),
    ]),
    DRILL("R3", "Which test cases would you add for `def chunk(xs, size)`?", "beginner", [
        HINTS("Think: empty, exact multiple, remainder, size 1, size larger than the list, invalid size."),
        DISCLOSE("**Answer**", code("test_chunk.py", PYTEST('''
import pytest

def chunk(xs, size):
    if size <= 0:
        raise ValueError("size must be positive")
    return [xs[i:i + size] for i in range(0, len(xs), size)]

@pytest.mark.parametrize("xs, size, want", [
    ([], 3, []),
    ([1, 2, 3, 4], 2, [[1, 2], [3, 4]]),
    ([1, 2, 3, 4, 5], 2, [[1, 2], [3, 4], [5]]),
    ([1, 2], 1, [[1], [2]]),
    ([1, 2], 5, [[1, 2]]),
])
def test_chunk(xs, size, want):
    assert chunk(xs, size) == want

@pytest.mark.parametrize("size", [0, -1])
def test_bad_size(size):
    with pytest.raises(ValueError):
        chunk([1], size)

def test_chunks_rejoin_to_the_input():
    xs = list(range(17))
    assert [x for c in chunk(xs, 4) for x in c] == xs
''')), P("Five value cases, two invalid sizes, and one property (the chunks rejoin to the input). a0.2 covers parametrize and property-based testing in depth.")),
    ]),
]

EX_SOL = solution("optimise_pairs.py", '''
import random, time
from collections import Counter

def count_pairs_slow(nums, k):
    """Original: number of index pairs i < j with nums[i] + nums[j] == k. O(n^2)."""
    n = 0
    for i in range(len(nums)):
        for j in range(i + 1, len(nums)):
            if nums[i] + nums[j] == k:
                n += 1
    return n

def count_pairs(nums, k):
    """One pass: for each x, every earlier value k - x makes a pair. O(n)."""
    seen = Counter()
    n = 0
    for x in nums:
        n += seen[k - x]
        seen[x] += 1
    return n

rng = random.Random(7)
for _ in range(3000):
    nums = [rng.randint(-5, 5) for _ in range(rng.randint(0, 12))]
    k = rng.randint(-6, 6)
    assert count_pairs(nums, k) == count_pairs_slow(nums, k)
print("3,000 random cases agree, duplicates and negatives included")

for n in (1000, 2000, 4000):
    nums = [rng.randint(0, 1000) for _ in range(n)]
    t = time.perf_counter(); a = count_pairs_slow(nums, 1000); t1 = time.perf_counter() - t
    t = time.perf_counter(); b = count_pairs(nums, 1000); t2 = time.perf_counter() - t
    print(f"n = {n:5,}: slow {t1 * 1e3:7.1f} ms, fast {t2 * 1e3:5.2f} ms, same answer {a == b}")
''', [
    P("**Order of work.** First the oracle test (the slow version is the oracle), then the change, then the measurement. Optimising without the test risks a fast wrong answer; measuring without a baseline gives no evidence."),
    P("**The idea.** A pair (i, j) with i < j is counted when the scan reaches j, by looking up how many earlier values equal k − nums[j]. Counting earlier values only is what keeps i < j and avoids double counting; it also handles duplicates and the case k − x == x correctly, which the random test checks."),
    P("**Result.** The slow version's time roughly quadruples with each doubling of n; the fast one roughly doubles. Read the printed times: they are this build's real numbers."),
])

lesson = {
    "id": "a3.2",
    "lede": "Working code is the start of a review, not the end. This lesson reviews a real report function against a checklist, **pins its behaviour with tests, refactors it under those tests, profiles it with cProfile, removes an O(n²) loop and measures the result**, then finds a memory problem with tracemalloc. The timing chart is drawn from measurements taken while the lesson was built.",
    "objectives": [
        "Review code against a checklist of correctness, clarity, edge cases, performance and tests",
        "Write characterisation tests that pin behaviour before refactoring",
        "Refactor duplicated logic into data or helpers without changing behaviour",
        "Profile with cProfile and measure before and after every optimisation",
        "Find memory-heavy code with tracemalloc and fix it with streaming",
    ],
    "prerequisites": ["a3.1", "a0.2"],
    "blocks": [
        H2("01", "review", "A review checklist", "What to look for, in order of cost"),
        TABLE(["Check", "Question", "In the report function"], [
            ["Correctness", "Does it do what the caller needs on all inputs?", "Float money; round(…, 2) prints 13.0, not 13.00"],
            ["Edge cases", "Empty input, unknown keys, duplicates?", "Unknown customer ids ignored silently, untested"],
            ["Clarity", "Can a newcomer follow it? Names, nesting, magic values", "Three levels of nesting, string concatenation"],
            ["Performance", "How does it scale with input size?", "Nested loop over customers × orders: O(c · o)"],
            ["Tests", "Would a regression be caught?", "None"],
            ["Style", "PEP 8, idioms, type hints", "Minor; fix last"],
        ], caption="Raise the expensive problems first. A review that is all style comments misses the quadratic loop."),
        REVIEW,

        H2("02", "refactor", "Refactoring under tests", "Pin behaviour, then change structure"),
        P("Refactoring changes structure without changing behaviour, and only tests can show that behaviour did not change. Write them first against the current code (characterisation tests), deciding along the way what the behaviour should be where the original is accidental. Here that meant switching money to integer cents, so the expected output says 13.00."),
        TESTS_FIRST,
        CALLOUT("trap", "Refactoring and changing behaviour in the same step",
                "If the tests fail after a change that both restructures and fixes something, you cannot tell which part broke them. Make behaviour changes (cents instead of floats) as their own small commit with their own test, then refactor with every test green before and after."),

        H2("03", "measure", "Profile, optimise, measure", "Evidence before and after"),
        PROFILE,
        P("The fix is structural: instead of scanning all orders for every customer, make one pass over the orders and build a dict of totals per customer, then one pass over the customers. That is O(c + o) instead of O(c · o)."),
        V_BARS,
        MEMORY,
        CALLOUT("insight", "When not to optimise",
                "Optimise when a measurement says the code is too slow for a real input size, and stop when it is fast enough. Readability is the default; a clever version that saves 2 ms in a job that runs nightly costs more in review time than it ever saves."),

        H2("04", "practice", "Practice", "Three review exercises"),
        *DRILLS,

        {"t": "exercise", "kind": "Optimise", "title": "Count pairs with a given sum, from O(n²) to O(n)", "difficulty": "intermediate", "minutes": 30,
         "body": [P("A colleague's function counts index pairs i < j with nums[i] + nums[j] == k using two nested loops. It is correct but too slow for 100,000 values. Make it O(n) without changing any result.")],
         "requirements": [
             "Use the original as the oracle in a random test before changing anything",
             "Handle duplicates, negatives and k − x == x",
             "Measure both versions at three sizes and describe how each scales",
         ],
         "hint": "When you reach index j, how many earlier values equal k − nums[j]?",
         "solution": EX_SOL},

        CALLOUT("scenario", "A refactor that broke invoices for one currency",
                "**Symptom.** After a tidy-up of the invoicing code, Japanese-yen invoices showed amounts 100 times too small. All tests passed.",
                "**Mechanism.** The refactor replaced repeated formatting code with one helper that divided by 100 for every currency. Yen has no minor unit, so it should not have been divided. The original's duplication had hidden one case that differed, and no test covered a zero-decimal currency.",
                "**Fix.** A characterisation test per currency format before any further refactoring, the decimal places moved into a table (`{\"USD\": 2, \"JPY\": 0, ...}`) driving one formatter, and a review rule: when merging duplicated branches, list what differs between them first."),
    ],
    "takeaways": [
        "Review **correctness, edge cases and performance** before style.",
        "Write **characterisation tests** before refactoring; they must pass unchanged after.",
        "Make **behaviour changes and refactors in separate steps**.",
        "Replace near-identical branches with a **table of what differs**.",
        "**Profile before optimising**; cProfile shows where time goes by function.",
        "Nested loops that match records are usually **O(n·m)**; a dict makes them O(n + m).",
        "Measure at **several sizes**: doubling n quadruples an O(n²) runtime.",
        "Use **tracemalloc** to find peak memory; stream with generators instead of building lists.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "What is a characterisation test?",
         "options": ["A test written right after a bug has been fixed", "A test pinning behaviour before a change", "A benchmark that records how long code takes", "A test generated automatically by hypothesis"], "answer": 1,
         "why": "It records what the code does now, so a refactor can be checked against it. Where the current behaviour is wrong, you decide deliberately and change it as a separate step."},
        {"stem": "An O(n²) function takes 40 ms at n = 1,000. Roughly how long at n = 4,000?",
         "options": ["160 ms", "640 ms", "80 ms", "2.5 s"], "answer": 1,
         "why": "Quadrupling n multiplies an n² cost by 16: 40 × 16 = 640 ms. The measured chart in this lesson shows the same pattern."},
        {"stem": "cProfile shows almost all time inside one function and very little in what it calls. What does that suggest?",
         "options": ["The profiler is not measuring it correctly", "The cost is in the function's own loops", "Python's built-in functions are slow here", "It should be split into smaller functions"], "answer": 1,
         "why": "Time attributed to the function itself (tottime) is spent in its own bytecode, such as a nested loop. Reduce the work done there; splitting it up just moves the same work around."},
        {"stem": "Why switch money from floats to integer cents during the refactor?",
         "options": ["Integers use less memory than floats do", "Floats cannot hold most decimal amounts", "Floats cannot be formatted to two places", "Dict keys used in the report must be ints"], "answer": 1,
         "why": "0.1 and most two-decimal amounts have no exact binary float, so totals drift. Integer cents (or Decimal) are exact. That was a behaviour decision, made with its own test."},
    ]},
    "interview": {"title": "In an interview", "sub": "Review and optimisation questions show judgement.", "questions": [
        {"level": "core", "q": "You are asked to review a pull request. What do you look at first?",
         "strong": "Intent and correctness, then edge cases, tests, performance, then style.",
         "answer": [P("What the change is for and whether it does that correctly, including edge cases and error handling. Whether tests cover the new behaviour and would catch a regression. Whether anything scales badly with input size, or adds security or data risks. Readability and naming next; formatting last, ideally left to a formatter.")]},
        {"level": "core", "q": "This code is slow. How do you go about making it faster?",
         "strong": "Measure, find the hotspot, change the algorithm, verify, measure again.",
         "answer": [P("Reproduce with realistic data and measure. Profile to find where the time actually goes. Look for an algorithmic fix first (a dict instead of a nested scan, sorting once instead of repeatedly) before micro-optimisations. Keep a test that compares results with the old version, and measure again at several sizes to confirm the new complexity.")]},
        {"level": "advanced", "q": "How do you refactor a large function that has no tests?",
         "strong": "Characterisation tests at the boundary, small steps, separate behaviour changes.",
         "answer": [P("Add characterisation tests around its current inputs and outputs, using real samples where possible, and record any odd behaviour as a question rather than fixing it silently. Then extract small, named pieces one at a time, running the tests after each. Make behaviour changes in separate commits, with their own tests, so a failure is always attributable.")]},
    ]},
}

emit(lesson, "courses/practice/lessons/academy/03_debug/a3.2.js", "Review and Optimisation")
