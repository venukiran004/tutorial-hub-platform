"""Academy 1.5 — Functions and recursion: arguments, closures, the call stack, backtracking."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from pk import CALLOUT, DISCLOSE, DRILL, H2, HINTS, P, TABLE, TRACE, code, emit, solution, tree_layout  # noqa: E402

ITEMS = [1, 2, 3]


def subset_tree():
    """Decision tree for subsets of ITEMS: path strings of '+' (take) and '-' (skip)."""
    children = {}
    ids = [""]
    for depth in range(len(ITEMS)):
        nxt = []
        for p in ids:
            children[p or "root"] = [(p + "+"), (p + "-")]
            nxt += [p + "+", p + "-"]
        ids = nxt
    children = {k: [c for c in v] for k, v in children.items()}
    pos = tree_layout(children, "root", width=560, top=26, level_h=60)
    nodes = [{"id": k, "x": v["x"], "y": v["y"]} for k, v in pos.items()]
    edges = [[p, c] for p, cs in children.items() for c in cs]
    return nodes, edges, list(pos)


def label(path):
    s = "".join(str(ITEMS[i]) for i, c in enumerate(path) if c == "+")
    return s or "∅"


def subset_frames(all_ids):
    hide = {i: "hide" for i in all_ids}
    shown, done, out, fr = set(), set(), [], []

    def frame(cur, stack, note):
        nodes = dict(hide)
        for s in shown:
            nodes[s] = "good" if s in done else "dim"
        nodes[cur] = "accent"
        edges = {}
        for s in shown:
            if s != "root":
                par = s[:-1] or "root"
                edges[f"{par}-{s}"] = "accent" if s in stack else "dim"
        for i in all_ids:
            if i not in shown and i != "root":
                edges[f"{i[:-1] or 'root'}-{i}"] = "hide"
        fr.append({"nodes": nodes, "edges": edges,
                   "text": {i: label("" if i == "root" else i) for i in all_ids},
                   "rows": [{"label": "call stack", "items": [f"bt({len('' if s == 'root' else s)}, [{','.join(label('' if s == 'root' else s)) if label('' if s == 'root' else s) != '∅' else ''}])" for s in stack]},
                            {"label": "result", "items": out[:] or ["—"]}],
                   "vars": f"depth = {len('' if cur == 'root' else cur)}", "note": note})

    def bt(path, stack):
        node = path or "root"
        shown.add(node)
        stack = stack + [node]
        i = len(path)
        if i == len(ITEMS):
            out.append(label(path))
            done.add(node)
            frame(node, stack, f"Depth {i} = len(items): a leaf. Record a copy of the current choice, {{{','.join(label(path)) if label(path) != '∅' else ''}}}, and return.")
            return
        frame(node, stack, f"Depth {i}: decide about item {ITEMS[i]}. First branch: take it (append to the path).")
        bt(path + "+", stack)
        frame(node, stack, f"Back at depth {i}: undo the choice (pop {ITEMS[i]} off the path), then try the other branch: skip it.")
        bt(path + "-", stack)
        done.add(node)

    bt("", [])
    fr.append({"nodes": {i: "good" for i in all_ids}, "edges": {}, "text": {i: label("" if i == "root" else i) for i in all_ids},
               "rows": [{"label": "result", "items": out}],
               "vars": f"{len(out)} subsets", "note": "2³ = 8 leaves, one per subset. Each leaf costs O(n) to copy, so the total is O(n · 2ⁿ) time; the stack is only n + 1 frames deep."})
    return fr


S_NODES, S_EDGES, S_IDS = subset_tree()
T_SUBSETS = TRACE("graph", "Backtracking: the decision tree for subsets of [1, 2, 3]",
                  "Each level decides one item: the left child takes it, the right child skips it. The highlighted path is the current call stack, shown as calls underneath; green nodes are finished. The text in each node is the choice so far.",
                  subset_frames(S_IDS), nodes=S_NODES, edges=S_EDGES, width=560, height=230)

ARGS = code("arguments.py", '''
def describe(name, /, greeting="Hello", *tags, punctuation="!", **extra):
    """name: positional-only. greeting: positional or keyword. tags: extra positionals.
    punctuation: keyword-only (after *tags). extra: any other keywords."""
    return f"{greeting}, {name}{punctuation} tags={tags} extra={extra}"

print(describe("Ana"))
print(describe("Ana", "Hi", "new", "vip", punctuation=".", team="eng"))
try:
    describe(name="Ana")
except TypeError as e:
    print("TypeError:", e)

def append_bad(x, out=[]):        # the default list is created ONCE, at def time
    out.append(x); return out
def append_good(x, out=None):
    if out is None:
        out = []
    out.append(x); return out
print(append_bad(1), append_bad(2), append_good(1), append_good(2))

args, kwargs = ("Bo", "Hey"), {"punctuation": "?"}
print(describe(*args, **kwargs))   # unpack into a call
''', caption="Default values are evaluated once, when def runs, so a mutable default is shared by every call. The None sentinel is the standard fix.")

CLOSURES = code("closures.py", '''
def make_counter(start=0):
    count = start
    def step(by=1):
        nonlocal count            # without this, count += by raises UnboundLocalError
        count += by
        return count
    return step

c = make_counter(10)
print(c(), c(), c(5), c.__closure__[0].cell_contents)

adders = [lambda x: x + i for i in range(3)]     # late binding: all see the final i
print([f(10) for f in adders])
adders = [lambda x, i=i: x + i for i in range(3)]  # bind now with a default
print([f(10) for f in adders])

from functools import reduce
nums = [3, 1, 4, 1, 5]
print(list(map(lambda n: n * n, nums)), list(filter(lambda n: n % 2, nums)), reduce(lambda a, b: a * b, nums))
print(sorted(["bob", "Al", "cy"], key=str.lower), max(nums, key=lambda n: -n))
''', caption="A closure captures variables, not values. The lambdas in the first list all read i when called, after the loop has set it to 2.")

RECURSION = code("recursion_basics.py", '''
import sys

def fact(n):
    if n < 0:
        raise ValueError("n must be >= 0")
    if n <= 1:                   # base case: stops the recursion
        return 1
    return n * fact(n - 1)       # recursive case: a smaller problem

def reverse(s):
    return s if len(s) <= 1 else reverse(s[1:]) + s[0]   # O(n^2): slicing copies

def flatten(x):
    """Recursion fits nested data: the structure is defined recursively."""
    if not isinstance(x, list):
        return [x]
    return [y for item in x for y in flatten(item)]

def binary_search(a, t, lo=0, hi=None):
    hi = len(a) - 1 if hi is None else hi
    if lo > hi:
        return -1
    mid = (lo + hi) // 2
    if a[mid] == t:
        return mid
    return binary_search(a, t, mid + 1, hi) if a[mid] < t else binary_search(a, t, lo, mid - 1)

print(fact(5), fact(0), reverse("stack"), flatten([1, [2, [3, [4]], 5]]), binary_search([1, 3, 5, 7, 9], 7))
print("recursion limit:", sys.getrecursionlimit())
try:
    fact(5000)
except RecursionError as e:
    print("RecursionError:", e)

def fact_iter(n):
    out = 1
    for k in range(2, n + 1):
        out *= k
    return out
big = fact_iter(5000)
print(big.bit_length(), "bits, computed with a loop")
try:
    str(big)
except ValueError as e:
    print("ValueError:", str(e)[:58])
''', caption="Python does not optimise tail calls, so every recursive call keeps a frame until it returns. Deep linear recursion (a list of 5,000 items, a long linked list) belongs in a loop; recursion is the right tool when depth grows like log n or the data is a tree. The last line is a separate guard: since Python 3.11, converting an int of more than 4,300 decimal digits to str raises ValueError, a defence against denial-of-service input, unless you raise the cap with sys.set_int_max_str_digits.")

MEMO = code("memoisation.py", '''
import time
from functools import cache

calls = 0
def fib_naive(n):
    global calls; calls += 1
    return n if n < 2 else fib_naive(n - 1) + fib_naive(n - 2)

@cache
def fib_memo(n):
    return n if n < 2 else fib_memo(n - 1) + fib_memo(n - 2)

def fib_iter(n):
    a, b = 0, 1
    for _ in range(n):
        a, b = b, a + b
    return a

for n in (10, 20, 30):
    calls = 0; t = time.perf_counter(); v = fib_naive(n)
    print(f"naive fib({n}) = {v:>6}: {calls:>9,} calls, {(time.perf_counter() - t) * 1e3:7.1f} ms")
t = time.perf_counter(); fib_memo(300); print(f"memo  fib(300): {fib_memo.cache_info().currsize} cached values, {(time.perf_counter() - t) * 1e3:.2f} ms")
print(fib_memo(300) == fib_iter(300), fib_iter(90))
''', caption="Naive Fibonacci makes fib(n + 1) × 2 − 1 calls, so 2,692,537 for n = 30, because the same values are recomputed down every branch. Caching makes the body run once per distinct n (later calls are cache hits): 301 values for fib(300).")

BACKTRACK = code("backtracking.py", '''
from itertools import combinations, permutations

def subsets(items):
    out, path = [], []
    def bt(i):
        if i == len(items):
            out.append(path[:])          # copy: path keeps changing
            return
        path.append(items[i]); bt(i + 1); path.pop()   # take
        bt(i + 1)                                      # skip
    bt(0)
    return out

def perms(items):
    out, path, used = [], [], [False] * len(items)
    def bt():
        if len(path) == len(items):
            out.append(path[:]); return
        for i, x in enumerate(items):
            if not used[i]:
                used[i] = True; path.append(x)
                bt()
                path.pop(); used[i] = False
    bt()
    return out

def combination_sum(cands, target):
    """Each candidate may be reused. Sorting lets us stop a loop as soon as one is too big."""
    cands, out, path, nodes = sorted(cands), [], [], 0
    def bt(start, remaining):
        nonlocal nodes; nodes += 1
        if remaining == 0:
            out.append(path[:]); return
        for i in range(start, len(cands)):
            if cands[i] > remaining:
                break                    # pruning: every later candidate is bigger
            path.append(cands[i]); bt(i, remaining - cands[i]); path.pop()
    bt(0, target)
    return out, nodes

print(subsets([1, 2, 3]))
print(len(perms([1, 2, 3, 4])), perms([1, 2, 3])[:3], sorted(map(list, permutations([1, 2, 3]))) == sorted(perms([1, 2, 3])))
print(combination_sum([2, 3, 6, 7], 7))
print(sorted(map(sorted, subsets([1, 2, 3]))) == sorted(sorted(c) for r in range(4) for c in combinations([1, 2, 3], r)))
''', caption="Every backtracking solution has the same three moves: choose (append), explore (recurse), unchoose (pop). Forgetting `path[:]` stores the same list object eight times, which ends up empty.")

DRILLS = [
    DRILL("F1", "Sum the digits of a non-negative integer recursively", "beginner", [
        HINTS("Base case: a single digit. Recursive case: the last digit plus the sum of the rest."),
        DISCLOSE("**Solution**", code("digit_sum.py", '''
def digit_sum(n: int) -> int:
    return n if n < 10 else n % 10 + digit_sum(n // 10)

print(digit_sum(0), digit_sum(9), digit_sum(4096), digit_sum(10**50 - 1))
'''), P("Depth is the number of digits, so recursion is safe here. 10⁵⁰ − 1 has fifty 9s: 450.")),
    ]),
    DRILL("F2", "What does this print?", "intermediate", [
        code("default_trap.py", '''
def tag(item, seen=[]):
    seen.append(item)
    return len(seen)

print(tag("a"), tag("b"), tag("c", []), tag("d"))
''', out=False),
        DISCLOSE("**Answer**", code("default_trap_answer.py", '''
def tag(item, seen=[]):
    seen.append(item)
    return len(seen)

print(tag("a"), tag("b"), tag("c", []), tag("d"))
'''), P("The default list is shared: a makes it 1, b makes it 2. The call with its own [] gives 1 and leaves the default alone, so d makes the shared list 3.")),
    ], prompt=[P("Predict the output before opening the answer.")], kind="predict"),
    DRILL("F3", "Generate all valid combinations of n pairs of parentheses", "advanced", [
        HINTS("Track how many ( and ) you have placed. You may add ( while opened < n, and ) while closed < opened.",
              "Those two rules prune every invalid prefix, so every leaf is valid."),
        DISCLOSE("**Solution**", code("parens.py", '''
def gen_parens(n):
    out = []
    def bt(s, opened, closed):
        if len(s) == 2 * n:
            out.append(s); return
        if opened < n:
            bt(s + "(", opened + 1, closed)
        if closed < opened:
            bt(s + ")", opened, closed + 1)
    bt("", 0, 0)
    return out

print(gen_parens(3), [len(gen_parens(k)) for k in range(1, 8)])
'''), P("The counts 1, 2, 5, 14, 42, 132, 429 are the Catalan numbers. Without pruning you would generate all 2²ⁿ strings and filter.")),
    ]),
]

EX_SOL = solution("n_queens.py", '''
def n_queens(n):
    """Count placements with sets of used columns and diagonals: O(1) conflict checks."""
    cols, diag, anti = set(), set(), set()
    count = 0
    def bt(r):
        nonlocal count
        if r == n:
            count += 1; return
        for c in range(n):
            if c in cols or r - c in diag or r + c in anti:
                continue                       # pruned: attacked square
            cols.add(c); diag.add(r - c); anti.add(r + c)
            bt(r + 1)
            cols.remove(c); diag.remove(r - c); anti.remove(r + c)
    bt(0)
    return count

def n_queens_brute(n):
    """Oracle: try every permutation of columns (one queen per row and column)."""
    from itertools import permutations
    return sum(len({r - c for r, c in enumerate(p)}) == n == len({r + c for r, c in enumerate(p)})
               for p in permutations(range(n)))

for n in range(1, 9):
    assert n_queens(n) == n_queens_brute(n)
print([n_queens(n) for n in range(1, 11)])
''', [
    P("**State.** One queen per row, so recursion depth is the row. Three sets record attacked columns and both diagonal directions: squares on the same ↘ diagonal share r − c, on the same ↙ diagonal share r + c. A conflict check is three set lookups."),
    P("**Pruning.** An attacked square is skipped before recursing, so whole subtrees are never explored. The brute force tries all n! permutations and checks the diagonals at the end; both agree for n = 1 to 8."),
    P("**Results.** 1, 0, 0, 2, 10, 4, 40, 92, 352, 724 solutions for n = 1 to 10: there are none for 2 and 3, and 92 for the classic 8×8 board."),
])

lesson = {
    "id": "a1.5",
    "lede": "Functions are where Python's rules about **arguments, defaults and scope** catch people out, and recursion is where they first meet the **call stack**. This lesson covers every argument kind, the mutable-default and late-binding traps, closures and higher-order functions, then recursion from factorial to memoisation (measured: 2.7 million calls for fib(30), against 31 evaluations with a cache) and **backtracking**, with the subsets decision tree as a step-through and the call stack shown live.",
    "objectives": [
        "Use positional-only, keyword-only, `*args` and `**kwargs` parameters, and read a signature that mixes them",
        "Explain and avoid the mutable-default and late-binding traps",
        "Write a recursive function with a correct base case, and say when a loop is better",
        "Turn exponential recursion into linear with memoisation",
        "Write backtracking with choose, explore and unchoose, and prune branches early",
    ],
    "prerequisites": ["a1.3"],
    "blocks": [
        H2("01", "args", "Arguments", "Every parameter kind in one signature"),
        ARGS,
        TABLE(["Syntax", "Name", "Call with"], [
            ["`def f(a, /)`", "positional-only", "f(1), never f(a=1)"],
            ["`def f(a)`", "positional or keyword", "f(1) or f(a=1)"],
            ["`def f(*args)`", "extra positionals, a tuple", "f(1, 2, 3)"],
            ["`def f(*, a)` or after `*args`", "keyword-only", "f(a=1), never f(1)"],
            ["`def f(**kw)`", "extra keywords, a dict", "f(x=1, y=2)"],
        ]),
        H2("02", "closures", "Closures and higher-order functions", "Functions that remember and functions as values"),
        CLOSURES,
        CALLOUT("insight", "When to reach for lambda, and when not",
                "A lambda is an expression: one line, no statements, no name in tracebacks. Use it for a sort key or a tiny callback. Anything you would test or reuse deserves a `def`. Comprehensions usually read better than map and filter with a lambda."),

        H2("03", "recursion", "Recursion", "Base case, smaller problem, and the stack"),
        P("A recursive function needs a **base case** that returns without recursing and a **recursive case** that moves strictly towards it. Each call pushes a frame (its local variables and where to return) onto the call stack; Python's default limit is 1,000 frames."),
        RECURSION,
        MEMO,
        TABLE(["fib(n) version", "Time", "Space", "fib(30)"], [
            ["naive recursion", "O(φⁿ) ≈ O(1.618ⁿ)", "O(n) stack", "2,692,537 calls"],
            ["@cache memoisation", "O(n)", "O(n) cache and stack", "31 evaluations of the body"],
            ["loop with two variables", "O(n)", "O(1)", "30 iterations"],
        ]),

        H2("04", "backtracking", "Backtracking", "Build a choice, explore it, undo it"),
        P("Backtracking explores a tree of decisions depth-first. At each node it **chooses** one option, **explores** everything below, then **unchooses** so the next option starts from a clean state. Subsets make a binary tree (take or skip each item); permutations a tree with n, then n − 1, … branches."),
        T_SUBSETS,
        BACKTRACK,
        CALLOUT("trap", "Appending path instead of a copy",
                "`out.append(path)` stores a reference to the one list that every call mutates. By the end every entry is the same object, and after the final pop it is empty: subsets would print eight empty lists. Append `path[:]` or `list(path)`, or pass immutable tuples down instead."),

        H2("05", "practice", "Practice", "Three more with graded hints"),
        *DRILLS,

        {"t": "exercise", "kind": "Challenge", "title": "N-Queens with pruning", "difficulty": "advanced", "minutes": 40,
         "body": [P("Count the ways to place n queens on an n×n board so that no two attack each other (same row, column or diagonal). Report counts for n = 1 to 10.")],
         "requirements": [
             "Place one queen per row, so rows never conflict",
             "Check a square in O(1) with sets for columns and both diagonals",
             "Write a brute-force oracle over permutations and compare for n ≤ 8",
             "Explain why the pruned search is far faster than the oracle",
         ],
         "hint": "On one diagonal r − c is constant; on the other r + c is.",
         "solution": EX_SOL},

        CALLOUT("scenario", "A report generator that crashed on one customer",
                "**Symptom.** A function that walked an organisation chart recursively worked for every customer but one, where it raised RecursionError. Raising the limit with sys.setrecursionlimit(100000) made it crash the whole process instead.",
                "**Mechanism.** That customer's data had a reporting chain 4,000 levels deep (an import bug linked each person to the previous one). Each level was one Python frame, past the default limit of 1,000. With a raised limit the interpreter ran out of real C stack and the process died with no traceback.",
                "**Fix.** The walk became a loop with an explicit stack (`stack = [root]; while stack: node = stack.pop()`), which is limited only by memory, and it now records visited ids so a cycle cannot loop forever. A test builds a 100,000-deep chain and a two-node cycle."),
    ],
    "takeaways": [
        "A **`/`** marks positional-only parameters; a bare **`*`** starts keyword-only ones.",
        "Defaults are evaluated **once**: use **None** as the default for lists and dicts.",
        "Closures capture **variables**; bind a loop value now with a default argument.",
        "Every recursion needs a **base case** and a step that moves towards it.",
        "Python has **no tail-call optimisation**; deep linear recursion should be a loop.",
        "**@cache** turns overlapping recursive calls into one call per distinct argument.",
        "Backtracking is **choose, explore, unchoose**; store **copies** of the path.",
        "**Prune** as early as possible: sorted candidates let a loop break.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "`def f(a, /, b, *, c)`: which call is valid?",
         "options": ["f(a=1, b=2, c=3)", "f(1, 2, 3)", "f(1, b=2, c=3)", "f(1, 2, c=3, d=4)"], "answer": 2,
         "why": "a is positional-only, b can be either, c is keyword-only. f(1, b=2, c=3) satisfies all three. The first names a; the second passes c positionally; the last passes an unknown keyword."},
        {"stem": "`[f(10) for f in [lambda x: x + i for i in range(3)]]` gives?",
         "options": ["[10, 11, 12]", "[12, 12, 12]", "[10, 10, 10]", "A NameError for i"], "answer": 1,
         "why": "Each lambda looks i up when it is called. By then the comprehension has finished with i = 2, so every call returns 12."},
        {"stem": "In the subsets backtracking, what goes wrong with `out.append(path)` instead of `path[:]`?",
         "options": ["Nothing changes, but it uses more memory", "Each subset is stored twice in the result", "Every entry is one list, empty at the end", "A RecursionError for any longer input"], "answer": 2,
         "why": "All entries reference the same list object, which the pops eventually empty, so out holds eight references to []."},
        {"stem": "Why is naive recursive Fibonacci exponential?",
         "options": ["Each Python function call has a high fixed cost", "Calls recompute the same subproblems again", "Its integers grow without any upper bound", "The recursion limit forces it to restart"], "answer": 1,
         "why": "fib(n) calls fib(n − 1) and fib(n − 2), and both of those recompute smaller values independently, so the call tree has about φⁿ nodes. Memoising computes each value once."},
    ]},
    "interview": {"title": "In an interview", "sub": "Recursion rounds test the base case, the stack and the cost.", "questions": [
        {"level": "core", "q": "Generate all subsets. What is the time complexity, and why is it not just O(2ⁿ)?",
         "strong": "O(n · 2ⁿ) because each of 2ⁿ outputs is copied in O(n).",
         "answer": [P("There are 2ⁿ subsets and the decision tree has 2ⁿ⁺¹ − 1 nodes, but copying each subset into the output costs up to n, so the total is O(n · 2ⁿ). Space for the recursion itself is O(n), the depth; the output is O(n · 2ⁿ).")]},
        {"level": "core", "q": "Your recursive solution hits RecursionError on large input. What do you do?",
         "strong": "Convert to iteration with an explicit stack, rather than raising the limit.",
         "answer": [P("Raising sys.setrecursionlimit only moves the failure: past the C stack it crashes the process. Rewrite with an explicit stack or queue (a list you push and pop), which is limited only by memory, or restructure so depth is logarithmic (divide and conquer).")]},
        {"level": "advanced", "q": "When does memoisation not help?",
         "strong": "No overlapping subproblems, or a state space too large to cache.",
         "answer": [P("It only helps when the same arguments recur. Merge sort's subproblems never repeat, so a cache adds cost and memory for nothing. It also fails when the state is huge (caching every subset of 40 items) or unhashable (lists as arguments), and @cache holds references forever unless bounded with lru_cache(maxsize=...).")]},
    ]},
}

emit(lesson, "courses/practice/lessons/academy/01_worked/a1.5.js", "Functions and Recursion")
