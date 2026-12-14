"""Academy 1.1 — Numbers and Logic: digits, primes, GCD and patterns."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from pk import CALLOUT, DISCLOSE, DRILL, H2, HINTS, P, TABLE, TRACE, UL, code, emit, solution  # noqa: E402


def euclid_frames(a, b):
    frames = [{"cells": [a, b], "vars": f"a = {a}, b = {b}",
               "note": "gcd(a, b) = gcd(b, a mod b): any number dividing a and b also divides a − kb, so the remainder keeps every common divisor."}]
    while b:
        q, r = divmod(a, b)
        frames.append({"cells": [a, b, r], "tone": {"accent": [2]}, "vars": f"{a} = {q} × {b} + {r}",
                       "note": f"Divide {a} by {b}: remainder {r}. The pair ({a}, {b}) becomes ({b}, {r})." + (" A remainder of 0 means b divides a: b is the answer." if r == 0 else "")})
        a, b = b, r
    frames.append({"cells": [a, 0], "tone": {"good": [0]}, "vars": f"gcd = {a}",
                   "note": f"b is 0, so the answer is a = {a}. The remainders at least halve every two steps, so the loop runs O(log min(a, b)) times."})
    return frames


TR = TRACE("array", "Euclid's algorithm on 1071 and 462",
           "Each step replaces the pair (a, b) by (b, a mod b). The highlighted cell is the new remainder. Three divisions finish what trial division would need hundreds of steps for.",
           euclid_frames(1071, 462))

DIGITS = code("digits.py", '''
def digits(n: int) -> list[int]:
    """Digits of a non-negative integer, most significant first, without str()."""
    if n == 0:
        return [0]
    out = []
    while n:
        n, d = divmod(n, 10)
        out.append(d)
    return out[::-1]

def reverse_number(n: int) -> int:
    sign = -1 if n < 0 else 1
    n, r = abs(n), 0
    while n:
        n, d = divmod(n, 10)
        r = r * 10 + d
    return sign * r

def is_palindrome_number(n: int) -> bool:
    return n >= 0 and reverse_number(n) == n

print(digits(9075), digits(0))
print(reverse_number(1200), reverse_number(-345))
print([n for n in (121, -121, 10, 0, 12321) if is_palindrome_number(n)])
''', caption="1200 reverses to 21: the leading zeros of 0021 vanish in an int. −121 is not a palindrome, because its reverse would be 121−.")

SPECIAL = code("special_numbers.py", '''
from math import factorial, isqrt

FACT = [factorial(d) for d in range(10)]          # 0! .. 9!, computed once

def is_armstrong(n: int) -> bool:
    """Sum of each digit raised to the number of digits equals n (153 = 1³ + 5³ + 3³)."""
    ds = [int(c) for c in str(n)]
    return sum(d ** len(ds) for d in ds) == n

def is_strong(n: int) -> bool:
    """Sum of the factorials of the digits equals n (145 = 1! + 4! + 5!)."""
    return n > 0 and sum(FACT[int(c)] for c in str(n)) == n

def divisor_sum_brute(n):
    return sum(d for d in range(1, n) if n % d == 0)                   # O(n)

def divisor_sum(n):
    """Sum of proper divisors in O(sqrt n): divisors come in pairs d and n // d."""
    if n == 1:
        return 0
    total = 1
    for d in range(2, isqrt(n) + 1):
        if n % d == 0:
            total += d
            if d != n // d:                  # a square root is counted once
                total += n // d
    return total

def is_perfect(n):
    return n > 1 and divisor_sum(n) == n

assert all(divisor_sum(n) == divisor_sum_brute(n) for n in range(1, 3000))
print("Armstrong < 10,000:", [n for n in range(1, 10_000) if is_armstrong(n)])
print("Strong < 100,000:  ", [n for n in range(1, 100_000) if is_strong(n)])
print("Perfect < 10,000:  ", [n for n in range(1, 10_000) if is_perfect(n)])
print("perfect 33550336:", is_perfect(33_550_336))
''', caption="The paired-divisor version checks 33,550,336 with about 5,800 divisions; the brute force would need 33 million. The assert compares the two on every n below 3,000, including perfect squares, where the pair is a single divisor.")

PRIMES = code("primes.py", '''
import time
from math import isqrt

def is_prime(n: int) -> bool:
    """Trial division to sqrt(n), testing only 2, 3 and numbers of the form 6k ± 1."""
    if n < 2:
        return False
    if n < 4:
        return True
    if n % 2 == 0 or n % 3 == 0:
        return False
    for d in range(5, isqrt(n) + 1, 6):
        if n % d == 0 or n % (d + 2) == 0:
            return False
    return True

def sieve(limit: int) -> list[bool]:
    """Sieve of Eratosthenes: O(n log log n). Cross out multiples of each prime from p*p."""
    is_p = [True] * (limit + 1)
    is_p[0] = is_p[1] = False
    for p in range(2, isqrt(limit) + 1):
        if is_p[p]:
            is_p[p * p :: p] = [False] * len(range(p * p, limit + 1, p))
    return is_p

N = 1_000_000
t = time.perf_counter(); a = sum(is_prime(n) for n in range(N + 1)); t1 = time.perf_counter() - t
t = time.perf_counter(); b = sum(sieve(N)); t2 = time.perf_counter() - t
print(f"primes up to {N:,}: trial division {a} in {t1:.2f} s, sieve {b} in {t2:.3f} s")
print([n for n in range(50) if is_prime(n)])
print(is_prime(2**31 - 1), is_prime(1), is_prime(-7))
''', caption="Both count the same 78,498 primes. For one number, trial division to √n is the right tool; for every number up to a limit, the sieve wins because it shares work across all of them.")

GCD = code("gcd_lcm.py", '''
import math

def gcd(a: int, b: int) -> int:
    a, b = abs(a), abs(b)
    while b:
        a, b = b, a % b
    return a

def lcm(a: int, b: int) -> int:
    return 0 if a == 0 or b == 0 else abs(a) // gcd(a, b) * abs(b)   # divide first: smaller intermediate

for a, b in [(1071, 462), (12, 18), (0, 5), (-4, 6), (17, 31)]:
    assert gcd(a, b) == math.gcd(a, b) and lcm(a, b) == math.lcm(a, b)
    print(f"gcd({a}, {b}) = {gcd(a, b)}, lcm = {lcm(a, b)}")
print("lcm of 1..20:", math.lcm(*range(1, 21)))
''')

BASES = code("bases.py", '''
DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz"

def to_base(n: int, base: int) -> str:
    if not 2 <= base <= 36:
        raise ValueError("base must be 2..36")
    if n == 0:
        return "0"
    sign, n = ("-", -n) if n < 0 else ("", n)
    out = []
    while n:
        n, r = divmod(n, base)
        out.append(DIGITS[r])
    return sign + "".join(reversed(out))

for n in (0, 10, 255, -42, 2**40):
    b2, b16 = to_base(n, 2), to_base(n, 16)
    assert int(b2, 2) == n and int(b16, 16) == n           # int() is the oracle for the round trip
    print(f"{n:>14}  binary {b2:>42}  hex {b16}")
print(bin(10), hex(255), oct(8), format(10, "08b"))
''', caption="Repeated division gives the digits least significant first, so they are reversed at the end. int(text, base) converts back and serves as the oracle.")

PATTERNS = code("patterns.py", '''
def pyramid(rows: int, ch: str = "*") -> str:
    width = 2 * rows - 1
    return "\\n".join((ch * (2 * i + 1)).center(width).rstrip() for i in range(rows))

def floyd(rows: int) -> str:
    """Floyd's triangle: 1 / 2 3 / 4 5 6 ..."""
    lines, k = [], 1
    for r in range(1, rows + 1):
        lines.append(" ".join(f"{k + j:>2}" for j in range(r)))
        k += r
    return "\\n".join(lines)

def hollow_square(n: int) -> str:
    return "\\n".join("#" * n if i in (0, n - 1) else "#" + " " * (n - 2) + "#" for i in range(n))

print(pyramid(4)); print(); print(floyd(4)); print(); print(hollow_square(4))
''', caption="Build each pattern as a string and return it, rather than printing inside the loop: a returned string can be tested with ==, and printing is a separate decision.")

INPUT = code("read_input.py", '''
import io
import sys

def read_ints(stream) -> tuple[list[int], list[str]]:
    """Read whitespace-separated integers; collect the bad tokens instead of crashing."""
    good, bad = [], []
    for line_no, line in enumerate(stream, 1):
        for tok in line.split():
            try:
                good.append(int(tok))
            except ValueError:
                bad.append(f"line {line_no}: {tok!r}")
    return good, bad

# In a real program: read_ints(sys.stdin). Here a StringIO stands in for the keyboard.
fake_stdin = io.StringIO("3 4 5\\n 10  x 7\\n\\n-2 3.5\\n")
nums, problems = read_ints(fake_stdin)
print("numbers:", nums, "sum:", sum(nums))
print("rejected:", problems)

def ask_int(prompt, stream):
    """input() for a single value, retrying until it parses."""
    for line in stream:
        try:
            return int(line)
        except ValueError:
            print(f"{prompt}: {line.strip()!r} is not a whole number, try again")
    raise EOFError("no valid number before end of input")

print("age:", ask_int("age", io.StringIO("forty\\n41\\n")))
''', caption="input() raises EOFError at end of input and returns strings, so every conversion can fail. Passing the stream in as an argument makes the function testable without a keyboard.")

EX_SOL = solution("happy.py", '''
def next_n(n):
    return sum(int(d) ** 2 for d in str(n))

def is_happy_set(n):
    """Remember every value seen: O(k) memory for a sequence of length k."""
    seen = set()
    while n != 1 and n not in seen:
        seen.add(n)
        n = next_n(n)
    return n == 1

def is_happy(n):
    """Floyd's cycle detection: a slow and a fast pointer, O(1) memory."""
    slow, fast = n, next_n(n)
    while fast != 1 and slow != fast:
        slow, fast = next_n(slow), next_n(next_n(fast))
    return fast == 1

assert all(is_happy(n) == is_happy_set(n) for n in range(1, 20_000))
print([n for n in range(1, 50) if is_happy(n)])
''', [
    P("**Why the sequence must loop or reach 1.** A number with d digits maps to at most 81·d, which is smaller than the number itself once d ≥ 4. So every sequence falls below 1,000 and stays there, and a sequence of finitely many values must eventually repeat."),
    P("**Two approaches.** A set of seen values detects the repeat in O(k) memory. Floyd's algorithm moves one pointer one step and another two steps; if there is a cycle, the fast one laps the slow one, using O(1) memory. Both check 1 first, because 1 maps to itself and is a cycle of its own."),
    P("**Tested** against each other for every n below 20,000."),
])

DRILLS = [
    DRILL("N1", "Count the trailing zeros of n! without computing n!", "intermediate", [
        HINTS("A trailing zero needs a factor 10 = 2 × 5; there are always more 2s than 5s.", "Count multiples of 5, then of 25 (an extra 5 each), then 125, and so on."),
        DISCLOSE("**Solution**", code("trailing_zeros.py", '''
from math import factorial

def trailing_zeros(n: int) -> int:
    count, p = 0, 5
    while p <= n:
        count += n // p
        p *= 5
    return count

def brute(n):
    s = str(factorial(n))
    return len(s) - len(s.rstrip("0"))

assert all(trailing_zeros(n) == brute(n) for n in range(300))
print(trailing_zeros(100), trailing_zeros(10**9))
'''), P("O(log₅ n). The brute force builds a number with millions of digits for large n; this answers n = 10⁹ instantly.")),
    ]),
    DRILL("N2", "Is n a power of two? Answer in O(1) without a loop", "intermediate", [
        HINTS("Look at powers of two in binary: exactly one bit is set.", "n & (n − 1) clears the lowest set bit."),
        DISCLOSE("**Solution**", code("power_of_two.py", '''
def is_power_of_two(n: int) -> bool:
    return n > 0 and n & (n - 1) == 0

print([n for n in range(-4, 70) if is_power_of_two(n)])
print(is_power_of_two(2**100), (2**100).bit_count())
'''), P("`n > 0` excludes 0, for which `0 & -1` is also 0. `int.bit_count()` (Python 3.10+) counts set bits, another way to say \"exactly one\".")),
    ]),
    DRILL("N3", "Print the first n Fibonacci numbers, and the factorial of n, iteratively", "beginner", [
        HINTS("Keep only the last two Fibonacci values: `a, b = b, a + b`.", "Python integers do not overflow, so 100! is exact."),
        DISCLOSE("**Solution**", code("fib_fact.py", '''
def fibonacci(n):
    out, a, b = [], 0, 1
    for _ in range(n):
        out.append(a)
        a, b = b, a + b
    return out

def factorial(n):
    if n < 0:
        raise ValueError("factorial is undefined for negative numbers")
    result = 1
    for k in range(2, n + 1):
        result *= k
    return result

print(fibonacci(12))
print(factorial(0), factorial(5), len(str(factorial(100))), "digits in 100!")
'''), P("Both O(n) loops. The recursive versions, and why the naive recursive Fibonacci is exponential, are in Lesson 1.5.")),
    ]),
]

lesson = {
    "id": "a1.1",
    "lede": "Number problems are the first round of most screens, because they test loops, integer arithmetic and edge cases without any data structure to hide behind. This lesson works the classics with the arithmetic that makes them fast: **digits with divmod instead of strings, divisor pairs up to √n, the sieve against trial division measured, Euclid's algorithm traced, base conversion with a round-trip oracle, pattern printing as testable strings, and reading input that might be wrong.**",
    "objectives": [
        "Extract, reverse and test the digits of an integer with divmod, handling 0 and negatives",
        "Find divisors and test primality in O(√n), and choose the sieve when many numbers are needed",
        "Compute GCD by Euclid's algorithm and explain why it takes O(log n) steps",
        "Convert between bases and verify the conversion with a round trip",
        "Read and validate numeric input so that bad lines are reported, not fatal",
    ],
    "prerequisites": ["a0.1"],
    "blocks": [
        H2("01", "digits", "Digits without strings", "divmod by 10, and what 0 and negatives do"),
        P("`n % 10` is the last digit and `n // 10` drops it; `divmod(n, 10)` gives both. Converting to a string is shorter and fine in practice, but interviewers ask for the arithmetic version to see whether you can handle 0 (the loop never runs) and negative numbers (Python's `%` follows the sign of the divisor, so `-7 % 10` is 3)."),
        DIGITS,
        SPECIAL,
        CALLOUT("trap", "Python's % and // with negative numbers",
                "`-7 // 2` is −4 and `-7 % 2` is 1: Python floors towards negative infinity, so the remainder takes the divisor's sign. C and Java truncate towards zero and give −3 and −1. Digit loops on a negative n therefore never terminate the way you expect: take `abs(n)` first and restore the sign at the end, as `reverse_number` does."),

        H2("02", "primes", "Primes", "Trial division for one number, the sieve for many"),
        P("If n = a × b with a ≤ b, then a ≤ √n, so a composite number always has a divisor no larger than its square root: testing up to `isqrt(n)` is enough. Every prime above 3 is of the form 6k ± 1, which cuts the candidates to a third. For all primes up to a limit, the **sieve of Eratosthenes** crosses out multiples of each prime starting at p², because smaller multiples were already crossed out by smaller primes."),
        PRIMES,
        TABLE(["Task", "Method", "Cost"], [
            ["Is one n prime?", "Trial division to √n", "O(√n)"],
            ["All primes up to N", "Sieve of Eratosthenes", "O(N log log N) time, O(N) memory"],
            ["Is a 20-digit n prime?", "Miller–Rabin (probabilistic, or deterministic with fixed bases below 3.3 × 10²⁴)", "O(k log³ n)"],
            ["Sum of divisors, perfect numbers", "Divisor pairs to √n", "O(√n)"],
        ]),

        H2("03", "gcd", "GCD and LCM", "Euclid's algorithm, traced"),
        TR,
        GCD,
        P("`math.gcd` and `math.lcm` (3.9+) take any number of arguments and handle negatives and zero. Write your own in an interview when asked, and say that you would use the library in production. LCM divides before multiplying so the intermediate value stays small, which matters in languages with fixed-width integers."),

        H2("04", "bases", "Number bases", "Repeated division, and int() as the oracle"),
        BASES,

        H2("05", "patterns", "Patterns and input", "Return strings; treat input as untrusted"),
        PATTERNS,
        INPUT,
        CALLOUT("good", "Design for testing from the first program",
                "Functions that take their input as arguments and return their result can be tested with `==`. Functions that call `input()` and `print()` directly can only be tested by a human at a keyboard. Keep I/O at the edge: one small function reads, the rest compute."),

        H2("06", "practice", "Practice", "Three problems with graded hints"),
        *DRILLS,

        {"t": "exercise", "kind": "Challenge", "title": "Happy numbers, two ways", "difficulty": "core", "minutes": 25,
         "body": [P("Replace n by the sum of the squares of its digits, repeatedly. n is *happy* if this reaches 1, and unhappy if it loops forever without reaching 1. Write `is_happy(n)`.")],
         "requirements": [
             "Explain why every sequence either reaches 1 or repeats a value",
             "Write a version that detects the repeat with a set",
             "Write a version that uses O(1) memory",
             "Check the two versions agree for every n below 20,000",
             "List the happy numbers below 50",
         ],
         "hint": "Detecting a loop in a sequence without remembering it is the same problem as detecting a cycle in a linked list: a slow and a fast pointer.",
         "solution": EX_SOL},

        CALLOUT("scenario", "An invoice total that went negative",
                "**Symptom.** A billing script that split amounts into whole pounds and pence with `amount // 100` and `amount % 100` printed refunds as \"-4.70\" for a refund of 3.30.",
                "**Mechanism.** For −330 pence, `-330 // 100` is −4 and `-330 % 100` is 70, so the formatted string was −4 pounds and 70 pence, which reads as −4.70. The code had been written and tested with positive amounts only, in a language that truncates towards zero; Python floors.",
                "**Fix.** Format the sign separately: `sign = \"-\" if amount < 0 else \"\"`, then `divmod(abs(amount), 100)`. A parametrized test now covers 0, 1, 99, 100, −1 and −330, the negative and boundary cases from the checklist in Lesson 0.2."),
    ],
    "takeaways": [
        "`divmod(n, 10)` peels digits; handle **0** and **negatives** separately.",
        "Python's `//` and `%` **floor**: `-7 // 2 == -4`, `-7 % 2 == 1`.",
        "Divisors come in **pairs** around √n: primality and divisor sums are O(√n).",
        "For every prime up to N, the **sieve** beats repeated trial division by sharing the work.",
        "Euclid's `gcd(a, b) = gcd(b, a % b)` finishes in **O(log min(a, b))** steps; `lcm = a // gcd * b`.",
        "Convert bases by repeated division and **verify with a round trip** through `int(text, base)`.",
        "Return patterns as **strings** and keep `input()`/`print()` at the edge, so the logic is testable.",
        "Treat input as untrusted: **collect bad tokens** instead of crashing on the first one.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "What does `-7 % 3` evaluate to in Python?",
         "options": ["−1", "2", "1", "−2"], "answer": 1,
         "why": "Python floors the quotient: −7 // 3 is −3, and −7 − (−3 × 3) = 2. The remainder takes the sign of the divisor. −1 is what C and Java give."},
        {"stem": "Why does trial division only need to test divisors up to √n?",
         "options": ["Primes grow rarer above √n", "A factor pair has a member ≤ √n", "Even divisors stop above √n", "isqrt rounds its bound upwards too"], "answer": 1,
         "why": "If n = a × b with a ≤ b, then a² ≤ n. So a composite n always has a divisor no larger than √n. Density of primes and parity are irrelevant, and isqrt rounds down."},
        {"stem": "You need every prime below 10⁷. Which approach?",
         "options": ["Trial division on each number", "The sieve of Eratosthenes", "Miller–Rabin on each number", "Precompute a Fibonacci table"], "answer": 1,
         "why": "The sieve shares work across all numbers: O(N log log N). Testing each number separately repeats work and is much slower in practice, as the measurement showed for 10⁶."},
        {"stem": "How many loop iterations does Euclid's algorithm take on gcd(1071, 462)?",
         "options": ["462", "21", "3", "1071"], "answer": 2,
         "why": "1071 mod 462 = 147, 462 mod 147 = 21, 147 mod 21 = 0: three divisions, as the trace shows. 21 is the answer, not the step count."},
    ]},
    "interview": {"title": "In an interview", "sub": "Number problems test arithmetic care and edge cases.", "questions": [
        {"level": "core", "q": "Reverse the digits of a 32-bit signed integer, returning 0 if the result overflows.",
         "strong": "Handles the sign, trailing zeros, and checks the range explicitly since Python ints never overflow.",
         "answer": [P("Take the sign, reverse `abs(n)` with divmod, reapply the sign, and return 0 unless the result lies in [−2³¹, 2³¹ − 1]. In Python the check is a comparison after the fact, because integers are arbitrary-precision; in Java or C you would check before each `r * 10 + d` to avoid overflowing. Test 0, 120 (→ 21), −123 and 1534236469 (which overflows).")]},
        {"level": "core", "q": "How would you check if a number is prime, and how fast is it?",
         "strong": "√n bound with the reason, small-case handling, and the sieve for many numbers.",
         "answer": [P("Handle n < 2 (not prime), 2 and 3, then rule out multiples of 2 and 3, then test 6k ± 1 up to √n: O(√n). If I need many primes up to a limit I would sieve instead. For very large numbers, say 20 digits, √n is 10¹⁰ steps, so I would use Miller–Rabin.")]},
        {"level": "advanced", "q": "Why is Euclid's algorithm O(log n)?",
         "strong": "Remainder at least halves every two steps, or the Fibonacci worst case.",
         "answer": [P("After two steps the first number is at least halved: if b ≤ a/2 then a mod b < b ≤ a/2; otherwise a mod b = a − b < a/2. So the numbers halve every two iterations and there are at most about 2 log₂ a steps. The worst case is consecutive Fibonacci numbers, which take the most steps for their size.")]},
    ]},
}

emit(lesson, "courses/practice/lessons/academy/01_worked/a1.1.js", "Numbers and Logic")
