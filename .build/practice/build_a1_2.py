"""Academy 1.2 — Strings: windows, counts and anagrams."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from pk import CALLOUT, DISCLOSE, DRILL, H2, HINTS, P, TABLE, TRACE, UL, code, emit, solution  # noqa: E402


def window_frames(s):
    frames = [{"cells": list(s), "vars": "left = 0, best = 0, last = {}",
               "note": "The window [left, right] always holds distinct characters. `last` remembers where each character was seen most recently."}]
    last, left, best, best_at = {}, 0, 0, (0, 0)
    for right, ch in enumerate(s):
        jumped = ch in last and last[ch] >= left
        old_left = left
        if jumped:
            left = last[ch] + 1
        last[ch] = right
        if right - left + 1 > best:
            best, best_at = right - left + 1, (left, right)
        if jumped:
            why = f"'{ch}' was already in the window at index {left - 1}, so left jumps from {old_left} to {left}: past the old '{ch}', in one step rather than one character at a time."
        else:
            why = f"'{ch}' is not in the window: extend it. Length {right - left + 1}" + (", a new best." if best == right - left + 1 and best_at == (left, right) else ".")
        frames.append({"cells": list(s), "ptr": {"L": left, "R": right}, "range": [left, right],
                       "tone": {"good": list(range(best_at[0], best_at[1] + 1))} if not (best_at[0] >= left and best_at[1] <= right) else {},
                       "vars": f"left = {left}, right = {right}, best = {best} ('{s[best_at[0]:best_at[1] + 1]}')", "note": why})
    frames.append({"cells": list(s), "tone": {"good": list(range(best_at[0], best_at[1] + 1))},
                   "vars": f"answer = {best}", "note": f"Each index enters the window once and left only moves forward: O(n). The longest run without a repeat is '{s[best_at[0]:best_at[1] + 1]}'."})
    return frames


TR = TRACE("array", "Sliding window: longest substring without repeating characters",
           "The shaded range is the current window, L and R its ends. When the next character repeats one inside the window, L jumps to just past the earlier copy. Green marks the best window found so far when it is not the current one.",
           window_frames("abcabcbbxyz"))

FIRST_UNIQUE = code("first_non_repeating.py", '''
from collections import Counter, OrderedDict

def brute(s):                                   # O(n^2): recount each character
    return next((c for c in s if s.count(c) == 1), None)

def with_counter(s):                            # O(n): count once, scan once
    counts = Counter(s)
    return next((c for c in s if counts[c] == 1), None)

def streaming(chars):
    """Answer after every character: a dict kept in insertion order holds the ones seen once."""
    seen_once, seen_twice = OrderedDict(), set()
    for c in chars:
        if c in seen_twice:
            pass
        elif c in seen_once:
            del seen_once[c]; seen_twice.add(c)
        else:
            seen_once[c] = True
        yield next(iter(seen_once), None)

for s in ["swiss", "aabb", "", "x", "stress"]:
    assert brute(s) == with_counter(s)
    print(f"{s!r:9} -> {with_counter(s)!r}")
print("stream 'aabcbd':", list(streaming("aabcbd")))
''', caption="The streaming version answers in O(1) per character: the first key of the ordered dict is always the oldest character seen exactly once.")

LONGEST = code("longest_unique_substring.py", '''
import random, time

def brute(s):                                   # O(n^3): every substring, check it
    best = 0
    for i in range(len(s)):
        for j in range(i, len(s)):
            if len(set(s[i:j + 1])) == j - i + 1:
                best = max(best, j - i + 1)
    return best

def better(s):                                  # O(n^2): grow from each start until a repeat
    best = 0
    for i in range(len(s)):
        seen = set()
        for j in range(i, len(s)):
            if s[j] in seen:
                break
            seen.add(s[j])
        best = max(best, len(seen))
    return best

def window(s):                                  # O(n): the window never moves backwards
    last, left, best = {}, 0, 0
    for right, ch in enumerate(s):
        if ch in last and last[ch] >= left:
            left = last[ch] + 1
        last[ch] = right
        best = max(best, right - left + 1)
    return best

rng = random.Random(3)
for _ in range(3000):
    s = "".join(rng.choice("abcd") for _ in range(rng.randint(0, 12)))
    assert brute(s) == better(s) == window(s), s
print("3,000 random strings: all three agree")
for s in ["abcabcbb", "bbbbb", "pwwkew", "", "abba"]:
    print(f"{s!r:11} {window(s)}")

s = "".join(rng.choice("abcdefghijklmnopqrstuvwxyz") for _ in range(400))
for f in (brute, better, window):
    t = time.perf_counter(); f(s); print(f"n = 400 {f.__name__:7} {(time.perf_counter() - t) * 1e3:8.2f} ms")
''', caption="\"abba\" is the case that breaks windows written without `last[ch] >= left`: at the second 'a', the earlier 'a' is already outside the window, and jumping to it would move left backwards.")

PREFIX = code("longest_common_prefix.py", '''
def lcp_vertical(words):
    """Compare column by column: stops at the first mismatch. O(total characters)."""
    if not words:
        return ""
    for i, ch in enumerate(words[0]):
        if any(i >= len(w) or w[i] != ch for w in words[1:]):
            return words[0][:i]
    return words[0]

def lcp_minmax(words):
    """The common prefix of all words is the common prefix of the smallest and largest."""
    if not words:
        return ""
    lo, hi = min(words), max(words)
    i = 0
    while i < len(lo) and lo[i] == hi[i]:
        i += 1
    return lo[:i]

import os
for ws in (["flower", "flow", "flight"], ["dog", "racecar"], [], ["solo"], ["", "a"], ["ab", "abc"]):
    assert lcp_vertical(ws) == lcp_minmax(ws) == (os.path.commonprefix(ws) if ws else "")
    print(f"{ws!s:28} {lcp_vertical(ws)!r}")
''', caption="os.path.commonprefix does exactly this, character by character (despite its module, it is not path-aware), and serves as the oracle.")

RLE = code("run_length.py", '''
import re
from itertools import groupby

def encode(s: str) -> str:
    return "".join(f"{len(list(g))}{ch}" for ch, g in groupby(s))

def decode(s: str) -> str:
    return "".join(ch * int(n) for n, ch in re.findall(r"(\\d+)(\\D)", s))

def compress_if_shorter(s: str) -> str:
    """The classic interview variant: 'aabcccccaaa' -> 'a2b1c5a3', only if it is shorter."""
    out = "".join(f"{ch}{len(list(g))}" for ch, g in groupby(s))
    return out if len(out) < len(s) else s

for s in ["aaabccdddd", "", "abc", "z" * 12]:
    e = encode(s)
    assert decode(e) == s                      # the round trip is the test
    print(f"{s!r:15} -> {e!r}")
print(compress_if_shorter("aabcccccaaa"), compress_if_shorter("abcd"))
''', caption="Run-length encoding cannot hold digits in its input, since decoding would confuse them with counts: a real format escapes them or stores counts in a fixed width.")

ANAGRAMS = code("anagrams.py", '''
from collections import Counter, defaultdict

def is_anagram_sort(a, b):      # O(n log n)
    return sorted(a) == sorted(b)

def is_anagram_count(a, b):     # O(n), O(k) space
    return len(a) == len(b) and Counter(a) == Counter(b)

def group_anagrams(words):
    """Words with the same letters share a key: the sorted letters, or a 26-count tuple."""
    groups = defaultdict(list)
    for w in words:
        groups["".join(sorted(w))].append(w)
    return list(groups.values())

pairs = [("listen", "silent"), ("rat", "car"), ("", ""), ("aab", "abb")]
for a, b in pairs:
    assert is_anagram_sort(a, b) == is_anagram_count(a, b)
    print(a, b, is_anagram_count(a, b))
print(group_anagrams(["eat", "tea", "tan", "ate", "nat", "bat"]))
''', caption="\"aab\" and \"abb\" have the same length and the same set of letters, {a, b}. Comparing sets would wrongly call them anagrams; counts tell them apart.")

WORDS = code("word_frequency.py", '''
import re
from collections import Counter

text = """It was the best of times, it was the worst of times;
it was the age of wisdom... It was the age of foolishness!"""

words = re.findall(r"[a-z']+", text.lower())          # normalise case, drop punctuation
counts = Counter(words)
print(len(words), "words,", len(counts), "distinct")
print(counts.most_common(4))
print(sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:4])   # ties broken alphabetically
''', caption="most_common keeps first-seen order among equal counts. When the output must be deterministic and documented, sort by (−count, word) yourself.")

EX_SOL = solution("min_window.py", '''
import random
from collections import Counter

def min_window_brute(s, t):
    if not t:
        return ""                        # convention: nothing to cover, empty answer
    need = Counter(t)
    best = ""
    for i in range(len(s)):
        for j in range(i + 1, len(s) + 1):
            if not need - Counter(s[i:j]) and (not best or j - i < len(best)):
                best = s[i:j]
    return best

def min_window(s, t):
    """Smallest substring of s containing every character of t (with multiplicity). O(len(s) + len(t))."""
    if not t:
        return ""
    need = Counter(t)
    missing = len(t)                     # characters still needed, counting repeats
    left, best = 0, (0, float("inf"))
    for right, ch in enumerate(s):
        if need[ch] > 0:
            missing -= 1
        need[ch] -= 1                    # negative means surplus inside the window
        if missing == 0:
            while need[s[left]] < 0:     # drop surplus from the left
                need[s[left]] += 1
                left += 1
            if right - left < best[1] - best[0]:
                best = (left, right)
            need[s[left]] += 1           # give up one needed character and keep searching
            missing += 1
            left += 1
    return "" if best[1] == float("inf") else s[best[0]:best[1] + 1]

rng = random.Random(5)
for _ in range(3000):
    s = "".join(rng.choice("abc") for _ in range(rng.randint(0, 10)))
    t = "".join(rng.choice("abc") for _ in range(rng.randint(0, 3)))
    a, b = min_window(s, t), min_window_brute(s, t)
    assert len(a) == len(b) and (a == "" or not Counter(t) - Counter(a)), (s, t, a, b)
print("3,000 random cases agree in length with the brute force")
print(min_window("ADOBECODEBANC", "ABC"), repr(min_window("a", "aa")))
''', [
    P("**Pattern.** A variable-size window: grow right until it is valid (contains all of t), then shrink left while it stays valid, recording the best. Each index enters and leaves once: O(n)."),
    P("**The counter trick.** `need[ch]` is how many more of ch the window needs; it goes negative for surplus characters. `missing` counts total characters still needed, so validity is an O(1) check rather than comparing two Counters at every step."),
    P("**Edge cases tested:** empty t (answer \"\"), t longer than s, t with repeated characters (\"aa\" needs two a's), and no valid window. The test compares lengths, because several minimum windows can tie; it also checks the returned window really contains t."),
])

DRILLS = [
    DRILL("S1", "Reverse the order of the words in a sentence, collapsing repeated spaces", "beginner", [
        HINTS("`str.split()` with no argument splits on runs of whitespace and drops empty strings."),
        DISCLOSE("**Solution**", code("reverse_words.py", '''
def reverse_words(s: str) -> str:
    return " ".join(reversed(s.split()))

for s in ["the sky is blue", "  hello   world  ", "", "one"]:
    print(repr(reverse_words(s)))
'''), P("`s.split(' ')` would keep empty strings between repeated spaces; `split()` does not. O(n).")),
    ]),
    DRILL("S2", "Is one string a rotation of another (\"waterbottle\" and \"erbottlewat\")?", "intermediate", [
        HINTS("Every rotation of a is a substring of a + a.", "Check the lengths first: \"aa\" is a substring of \"a\" + \"a\", yet it is not a rotation of \"a\"."),
        DISCLOSE("**Solution**", code("rotation.py", '''
def is_rotation(a: str, b: str) -> bool:
    return len(a) == len(b) and b in a + a

print(is_rotation("waterbottle", "erbottlewat"), is_rotation("abc", "acb"), is_rotation("", ""), is_rotation("a", "aa"))
'''), P("O(n) on average with CPython's substring search. Without the length check, is_rotation(\"a\", \"aa\") would be True, because \"aa\" is in \"a\" + \"a\".")),
    ]),
    DRILL("S3", "Valid parentheses: do the brackets in \"([]{})\" match?", "intermediate", [
        HINTS("The most recent unclosed bracket must close first: a stack.", "At the end the stack must be empty; \"((\" has no mismatch but is invalid."),
        DISCLOSE("**Solution**", code("brackets.py", '''
PAIRS = {")": "(", "]": "[", "}": "{"}

def is_valid(s: str) -> bool:
    stack = []
    for ch in s:
        if ch in "([{":
            stack.append(ch)
        elif ch in PAIRS:
            if not stack or stack.pop() != PAIRS[ch]:
                return False
    return not stack

for s in ["([]{})", "(]", "((", ")(", "", "a(b)c"]:
    print(repr(s), is_valid(s))
'''), P("O(n) time, O(n) stack. Three failure modes: wrong closer, closer with an empty stack, openers left at the end.")),
    ]),
]

lesson = {
    "id": "a1.2",
    "lede": "String problems reward one of three ideas: **count characters in a dictionary, move a window over the string, or compare from both ends**. This lesson works the problems interviews draw from most, each from the obvious solution to the best one: first non-repeating character (including a streaming version), longest substring without repeats from O(n³) to a traced O(n) window, longest common prefix, run-length encoding checked by a round trip, anagrams and word frequency.",
    "objectives": [
        "Use a Counter or dict of counts to replace repeated scanning of a string",
        "Solve longest-substring and minimum-window problems with a sliding window and explain why it is O(n)",
        "Test encoders and parsers with a round trip",
        "Distinguish anagram tests by sorting, by counting and by sets, and say which is wrong",
        "Normalise text (case, punctuation, whitespace) before counting it",
    ],
    "prerequisites": ["a0.1"],
    "blocks": [
        H2("01", "counting", "Counting characters", "Count once, then look up"),
        P("Python strings are immutable sequences of Unicode code points. `s.count(c)` scans the whole string, so calling it once per character is O(n²); a `Counter(s)` counts everything in one pass, after which every lookup is O(1). That single change turns most brute-force string solutions into linear ones."),
        FIRST_UNIQUE,
        CALLOUT("trap", "Building strings with += in a loop",
                "Strings cannot change, so `out += ch` creates a new string each time. CPython often extends in place when no other reference exists, which hides the cost in quick tests, but that is an implementation detail: in general the loop is O(n²). Collect pieces in a list and `''.join(pieces)` once."),

        H2("02", "window", "Longest substring without repeats", "From every substring to a window that only moves forward"),
        P("**Brute force:** check every substring for distinct characters, O(n³). **Better:** from each start, grow until a repeat, O(n²). **Best:** keep a window of distinct characters; when the next character is already inside, jump the left edge past its previous position. Both edges only move right, so the total work is O(n)."),
        TR,
        LONGEST,
        TABLE(["Approach", "Time", "Space", "When to use"], [
            ["Every substring", "O(n³)", "O(n)", "As the oracle in tests only"],
            ["Grow from each start", "O(n²)", "O(k)", "Small n, or when explaining the idea"],
            ["Sliding window with last-seen index", "O(n)", "O(k) for k distinct characters", "The answer to give"],
        ]),

        H2("03", "classics", "Prefixes, compression and anagrams", "Three classics and the oracle for each"),
        PREFIX,
        RLE,
        ANAGRAMS,
        WORDS,
        CALLOUT("insight", "Choosing the key decides the grouping",
                "Group anagrams by `''.join(sorted(w))` (O(k log k) per word) or by a tuple of 26 letter counts (O(k), lowercase ASCII only). Group words by length with `len(w)`, by first letter with `w[0]`. The pattern is always a `defaultdict(list)` keyed by whatever makes two items \"the same\"."),

        H2("04", "practice", "Practice", "Three more with graded hints"),
        *DRILLS,

        {"t": "exercise", "kind": "Challenge", "title": "Minimum window substring", "difficulty": "advanced", "minutes": 40,
         "body": [P("Given strings s and t, return the shortest substring of s that contains every character of t, counting repeats (t = \"AAB\" needs two A's). Return \"\" if there is none. For s = \"ADOBECODEBANC\" and t = \"ABC\" the answer is \"BANC\".")],
         "requirements": [
             "Write an O(n²)-or-worse oracle first",
             "Reach O(len(s) + len(t)) with a sliding window",
             "Check validity of the window in O(1), not by comparing two Counters",
             "Test against the oracle on thousands of random strings over a small alphabet",
             "Handle empty t, repeated characters in t and no valid window",
         ],
         "hint": "Track how many characters are still missing. Grow right until none are; then shrink left while the window stays valid.",
         "solution": EX_SOL},

        CALLOUT("scenario", "A search box that could not find \"Café\"",
                "**Symptom.** A product search matched \"cafe\" but not \"Café\", and a word-frequency report counted \"Python\" and \"python,\" as different words.",
                "**Mechanism.** The matching code compared raw strings. \"é\" can be one code point (U+00E9) or two (\"e\" plus a combining accent), which compare unequal and have different lengths, and nothing lower-cased or stripped punctuation before counting.",
                "**Fix.** Normalise once at the boundary: `unicodedata.normalize(\"NFC\", s).casefold()` for comparison, and tokenise with a regular expression that keeps only letters, as `word_frequency.py` does. Tests now include an accented word in both forms, mixed case and trailing punctuation."),
    ],
    "takeaways": [
        "Replace repeated `s.count` or nested scans with **one Counter pass**.",
        "A **sliding window** whose edges only move right is O(n); track the last index of each character.",
        "Guard the jump with `last[ch] >= left`; **\"abba\"** is the test that catches its absence.",
        "Test encoders, decoders and parsers with a **round trip**.",
        "Anagrams need **counts** (or sorted letters); comparing sets is wrong for \"aab\" and \"abb\".",
        "Group with a `defaultdict(list)` and a **key** that makes equal items equal.",
        "**Normalise** case, Unicode and punctuation before counting or comparing text.",
        "Build strings with **`''.join`**, not `+=` in a loop.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "Why is the sliding-window solution to longest substring without repeats O(n)?",
         "options": ["The window can never grow longer than the alphabet it uses", "Both edges only move right, at most n steps each", "Each dictionary lookup and update costs O(1) on average", "It stops scanning at the first repeated character"], "answer": 1,
         "why": "The left edge jumps but never moves back, and the right edge advances once per step, so total movement is at most 2n. O(1) lookups are needed too but are not why the loop count is linear; and it does not stop at the first repeat."},
        {"stem": "Which pair do `set(a) == set(b)` and an anagram test disagree on?",
         "options": ["\"listen\" and \"silent\"", "\"aab\" and \"abb\"", "\"\" and \"\"", "\"rat\" and \"car\""], "answer": 1,
         "why": "Both have the letter set {a, b} and the same length, but different counts, so they are not anagrams while the sets are equal. The other pairs get the same answer from both tests."},
        {"stem": "Without the condition `last[ch] >= left`, which input makes the window solution wrong?",
         "options": ["\"abcabcbb\"", "\"bbbbb\"", "\"abba\"", "\"\""], "answer": 2,
         "why": "At the final 'a', its last index 0 is left of the window (left is 2). Jumping to 0 + 1 = 1 moves left backwards and the window 'bba' contains a repeat, so the answer becomes 3 instead of 2. The others never meet a stale index."},
        {"stem": "What is the cost of `out += ch` repeated n times, in general?",
         "options": ["O(n)", "O(n log n)", "O(n²)", "O(1) amortised"], "answer": 2,
         "why": "Each concatenation may copy the whole string so far: 1 + 2 + … + n. CPython can sometimes extend in place, which makes quick tests look linear, but that is not guaranteed; join is O(n)."},
    ]},
    "interview": {"title": "In an interview", "sub": "String rounds test whether you reach for counting and windows.", "questions": [
        {"level": "core", "q": "Find the first non-repeating character. Now the characters arrive as a stream; answer after each one.",
         "strong": "Counter plus scan for the static case; an ordered structure of seen-once characters for the stream.",
         "answer": [P("Static: count with a Counter, then scan for the first count of 1: O(n). Streaming: keep an insertion-ordered dict of characters seen once and a set of characters seen twice or more. On each character, move it between them; the answer is the dict's first key, O(1) per character.")]},
        {"level": "core", "q": "Longest substring without repeating characters. Walk me through your window on \"abba\".",
         "strong": "Traces left and right correctly through the stale-index case.",
         "answer": [P("a: window \"a\". b: \"ab\", best 2. Second b: last b at 1 ≥ left 0, so left = 2, window \"b\". Second a: last a at 0, but 0 < left 2, so it is outside the window and left stays at 2; window \"ba\", length 2. Answer 2. Without the check, left would jump back to 1.")]},
        {"level": "advanced", "q": "How would you compare user-entered names for equality?",
         "strong": "Unicode normalisation, casefold rather than lower, and whitespace.",
         "answer": [P("Normalise to one Unicode form (NFC, or NFKC to fold compatibility characters), compare with `casefold()`, which handles cases like German ß that `lower()` does not, and strip or collapse whitespace. Store the original for display and the normalised form as the key.")]},
    ]},
}

emit(lesson, "courses/practice/lessons/academy/01_worked/a1.2.js", "Strings")
