"""Lesson 4.4 — String Algorithms: Z, Suffix Arrays and LCP."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lessonkit import (CALLOUT, H2, P, TABLE, TRACE, code, emit, solution)


def z_frames(s):
    n = len(s)
    z = [0] * n
    z[0] = n
    l = r = 0
    fr = [{"cells": list(s), "rows": [{"label": "z", "items": ["·"] * n, "align": True}],
           "note": f"z[i] is the length of the longest substring starting at i that matches a **prefix** of s. By convention z[0] = n. The algorithm keeps a **Z-box** [l, r): the matching segment found so far that reaches furthest right. Inside the box, s[i..r) is a copy of s[i − l..r − l), so earlier answers can be reused."}]
    for i in range(1, n):
        inside = i < r
        start = min(r - i, z[i - l]) if inside else 0
        z[i] = start
        cmp = 0
        while i + z[i] < n and s[z[i]] == s[i + z[i]]:
            z[i] += 1
            cmp += 1
        mismatch = i + z[i] < n
        if inside:
            k = i - l
            if z[k] < r - i:
                msg = f"i = {i} is inside the box [{l}, {r}). Its mirror is k = i − l = {k}, with z[{k}] = {z[k]}, which ends before the box does, so z[{i}] = {z[k]} comes **straight from the mirror**: the extension loop's first check fails at once, and no character is matched again."
            else:
                msg = f"i = {i} is inside the box [{l}, {r}). Its mirror k = {k} has z[{k}] = {z[k]}, which reaches the box edge, so start at r − i = {r - i} and compare beyond the box: {cmp} more match{'es' if cmp != 1 else ''}, so z[{i}] = {z[i]}."
        else:
            msg = f"i = {i} is outside any box, so compare from scratch: s[{i}] {'=' if z[i] else '≠'} s[0]" + (f", {z[i]} character{'s' if z[i] != 1 else ''} match" if z[i] else "") + f". z[{i}] = {z[i]}."
        moved = z[i] > 0 and i + z[i] > r
        if moved:
            l, r = i, i + z[i]
            msg += f" The match reaches past the old box, so the box becomes [{l}, {r})."
        tone = {"accent": [i]}
        if inside and not moved and cmp == 0:
            tone = {"good": [i]}
        f = {"cells": list(s), "ptr": {"i": i}, "tone": tone,
             "rows": [{"label": "z", "items": [z[j] if j <= i else "·" for j in range(n)], "tone": {"accent": [i]}, "align": True}],
             "note": msg, "vars": f"comparisons this step: {cmp + (1 if mismatch else 0)}"}
        if r > l:
            f["range"] = [l, r - 1]
            f["rangeLabel"] = "Z-box"
        fr.append(f)
    fr.append({"cells": list(s), "rows": [{"label": "z", "items": z, "align": True}],
               "note": "Done. Every successful comparison moves r right, and r never moves left, so there are at most n successful comparisons in total, plus at most one failed comparison per position: O(n)."})
    return fr


def sa_frames(s):
    n = len(s)
    rank = [ord(c) for c in s]
    order = sorted(range(n), key=lambda i: (s[i], i))
    distinct = sorted(set(rank))
    rank = [distinct.index(x) for x in rank]

    def frame(order, keys, note, k):
        rows, good, crit = [], [], []
        counts = {}
        for i in order:
            counts[rank[i]] = counts.get(rank[i], 0) + 1
        for r_, i in enumerate(order):
            rows.append([i, keys[i], rank[i], s[i:]])
            (good if counts[rank[i]] == 1 else crit).append([r_, 2])
        return {"cells": rows, "good": good, "crit": crit, "note": note, "vars": f"k = {k}" if k else "first characters only"}

    fr = [frame(order, {i: s[i] for i in range(n)}, f"Round 0: rank each suffix of \"{s}\" by its first character alone. Ties (red ranks) are suffixes whose first character is the same: they are not yet ordered among themselves.", 0)]
    k = 1
    while True:
        key = {i: (rank[i], rank[i + k] if i + k < n else -1) for i in range(n)}
        order = sorted(range(n), key=lambda i: key[i])
        new = [0] * n
        for a, b in zip(order, order[1:]):
            new[b] = new[a] + (key[a] != key[b])
        rank = new
        done = max(rank) == n - 1
        fr.append(frame(order, {i: f"({key[i][0]}, {key[i][1]})" for i in range(n)},
                        f"Round with k = {k}: each suffix's key is (its rank by the first {k} character{'s' if k > 1 else ''}, the rank of the suffix {k} further on), which orders the suffixes by their first {2 * k} characters. A missing second half (−1) sorts first, because a shorter string is a prefix of the longer one. " +
                        ("Every rank is now distinct (green), so the order is final: this is the suffix array." if done else "Some ranks still tie, so double k and repeat."), k))
        if done:
            break
        k *= 2
    return fr


def kasai_frames(s):
    n = len(s)
    sa = sorted(range(n), key=lambda i: s[i:])
    rank = [0] * n
    for r_, i in enumerate(sa):
        rank[i] = r_
    lcp = ["·"] * n
    lcp[0] = "–"
    fr = []

    def frame(note, cur=None, prev=None, h=None):
        rows = [[r_, sa[r_], s[sa[r_]:], lcp[r_]] for r_ in range(n)]
        f = {"cells": rows, "note": note}
        if cur is not None:
            f["from"] = [[prev, c] for c in range(4)]
            f["good"] = [[cur, 3]]
            f["cur"] = [cur, 2]
        if h is not None:
            f["vars"] = h
        return f

    fr.append(frame(f"The suffix array of \"{s}\": suffixes in sorted order. lcp[r] will be the length of the longest common prefix of the suffixes at ranks r − 1 and r. Kasai's algorithm visits suffixes in **text order** (i = 0, 1, 2, …), not rank order, because that is what lets it reuse work."))
    h = 0
    for i in range(n):
        r_ = rank[i]
        if r_ == 0:
            h = 0
            fr.append(frame(f"i = {i}: suffix \"{s[i:]}\" has rank 0, with no neighbour above it. Reset h to 0.", h="h = 0"))
            continue
        j = sa[r_ - 1]
        start = h
        while i + h < n and j + h < n and s[i + h] == s[j + h]:
            h += 1
        lcp[r_] = h
        why = (f" The previous step left h = {start}, so the first {start} character{'s' if start != 1 else ''} are known to match and are **not compared again**." if start else "")
        fr.append(frame(f"i = {i}: suffix \"{s[i:]}\" (rank {r_}) against the suffix above it, \"{s[j:]}\".{why} They share {h} character{'s' if h != 1 else ''}, so lcp[{r_}] = {h}.", r_, r_ - 1, f"h = {h} → next start {max(h - 1, 0)}"))
        if h:
            h -= 1
    fr.append(frame("Done. Why may h drop by only one? If suffix i shares h characters with its neighbour above, then suffix i + 1 shares h − 1 with that neighbour's successor, which sorts above it, so its own neighbour shares at least h − 1. h rises at most n times in total and falls by at most 1 per step: O(n)."))
    return fr


Z = code("z.py — the Z-function, pattern search with it, and a check against brute force", '''
import random, time

def z_function(s):
    n = len(s)
    z = [0] * n
    l = r = 0                                             # the Z-box [l, r)
    for i in range(1, n):
        if i < r:
            z[i] = min(r - i, z[i - l])                   # reuse the mirror inside the box
        while i + z[i] < n and s[z[i]] == s[i + z[i]]:
            z[i] += 1
        if i + z[i] > r:
            l, r = i, i + z[i]
    if n:
        z[0] = n
    return z

def find_all(pattern, text, sep="\\0"):
    """Start positions of pattern in text, O(len(pattern) + len(text))."""
    m = len(pattern)
    z = z_function(pattern + sep + text)                  # sep must occur in neither string
    return [i - m - 1 for i in range(m + 1, len(z)) if z[i] >= m]

def z_brute(s):
    return [next((k for k in range(len(s) - i) if s[k] != s[i + k]), len(s) - i) for i in range(len(s))]

random.seed(1)
for _ in range(3000):
    s = "".join(random.choice("ab") for _ in range(random.randint(0, 30)))
    assert z_function(s) == z_brute(s)
    p = "".join(random.choice("ab") for _ in range(random.randint(1, 4)))
    assert find_all(p, s) == [i for i in range(len(s) - len(p) + 1) if s.startswith(p, i)]
print("3,000 random strings: z matches brute force, find_all matches startswith at every position")
print("z('aabcaabxaaz') =", z_function("aabcaabxaaz"))

def naive_find(p, t):
    out, m = [], len(p)
    for i in range(len(t) - m + 1):
        j = 0
        while j < m and t[i + j] == p[j]:
            j += 1
        if j == m:
            out.append(i)
    return out

text, pat = "a" * 200_000, "a" * 1_000 + "b"              # the adversarial case: almost-matches everywhere
for name, fn in (("naive character loop", naive_find), ("Z-function", find_all)):
    t = time.perf_counter(); fn(pat, text); dt = time.perf_counter() - t
    print(f"{name:<21} {dt * 1000:8.0f} ms")
t = time.perf_counter(); text.find(pat); dt = time.perf_counter() - t
print(f"{'str.find (C)':<21} {dt * 1000:8.2f} ms")
''')

PERIOD = code("period.py — the smallest period, from the Z-function and from the prefix function", '''
import random

def z_function(s):
    n, l, r = len(s), 0, 0
    z = [0] * n
    for i in range(1, n):
        if i < r: z[i] = min(r - i, z[i - l])
        while i + z[i] < n and s[z[i]] == s[i + z[i]]: z[i] += 1
        if i + z[i] > r: l, r = i, i + z[i]
    return z

def prefix_function(s):                                   # Lesson 2.6's KMP failure table
    pi = [0] * len(s)
    for i in range(1, len(s)):
        k = pi[i - 1]
        while k and s[i] != s[k]: k = pi[k - 1]
        pi[i] = k + (s[i] == s[k])
    return pi

def period_z(s):
    z = z_function(s)
    return next((p for p in range(1, len(s)) if p + z[p] == len(s)), len(s))

def period_pi(s):
    return len(s) - prefix_function(s)[-1]

def period_brute(s):
    return next(p for p in range(1, len(s) + 1) if all(s[i] == s[i + p] for i in range(len(s) - p)))

random.seed(2)
for _ in range(3000):
    base = "".join(random.choice("ab") for _ in range(random.randint(1, 4)))
    s = (base * 10)[: random.randint(1, 25)]
    assert period_z(s) == period_pi(s) == period_brute(s)
print("3,000 random near-periodic strings: both period formulas match brute force")
for s in ("abcabcab", "abababab", "aaaa", "abcd"):
    p = period_pi(s)
    print(f"{s!r}: smallest period {p}, a whole repetition of {s[:p]!r}: {len(s) % p == 0}")
''')

SA = code("suffix_array.py — prefix doubling, Kasai's LCP, both checked by brute force", '''
import random, time

def suffix_array(s):
    """Prefix doubling: O(n log² n) with Python's sort. sa[r] = start of the r-th smallest suffix."""
    n = len(s)
    sa, rank = list(range(n)), [ord(c) for c in s]
    k = 1
    while n > 1:
        key = [(rank[i], rank[i + k] if i + k < n else -1) for i in range(n)]
        sa.sort(key=key.__getitem__)
        new = [0] * n
        for a, b in zip(sa, sa[1:]):
            new[b] = new[a] + (key[a] != key[b])
        rank = new
        if rank[sa[-1]] == n - 1:                         # all ranks distinct: done
            break
        k *= 2
    return sa

def lcp_array(s, sa):
    """Kasai: lcp[r] = common prefix of suffixes sa[r - 1] and sa[r]; lcp[0] = 0. O(n)."""
    n = len(s)
    rank = [0] * n
    for r, i in enumerate(sa):
        rank[i] = r
    lcp, h = [0] * n, 0
    for i in range(n):                                    # text order, so h can carry over
        if rank[i] == 0:
            h = 0
            continue
        j = sa[rank[i] - 1]
        while i + h < n and j + h < n and s[i + h] == s[j + h]:
            h += 1
        lcp[rank[i]] = h
        if h:
            h -= 1
    return lcp

def lcp2(a, b):
    k = 0
    while k < min(len(a), len(b)) and a[k] == b[k]: k += 1
    return k

random.seed(3)
for _ in range(2000):
    s = "".join(random.choice("abc"[: random.randint(1, 3)]) for _ in range(random.randint(0, 40)))
    sa = suffix_array(s)
    assert sa == sorted(range(len(s)), key=lambda i: s[i:])
    lcp = lcp_array(s, sa)
    assert lcp == [lcp2(s[sa[r - 1]:], s[sa[r]:]) if r else 0 for r in range(len(s))]
print("2,000 random strings: suffix array and LCP match sorting slices and comparing")
print("banana:", suffix_array("banana"), lcp_array("banana", suffix_array("banana")))

for name, s in (("random letters", "".join(random.choice("acgt") for _ in range(20_000))), ("'a' * n", "a" * 20_000)):
    t = time.perf_counter(); sa = suffix_array(s); td = time.perf_counter() - t
    t = time.perf_counter(); lcp_array(s, sa); tk = time.perf_counter() - t
    t = time.perf_counter(); sorted(range(len(s)), key=lambda i: s[i:]); ts = time.perf_counter() - t
    print(f"n = 20,000, {name:<14}: doubling {td * 1000:5.0f} ms   Kasai {tk * 1000:4.0f} ms   sort slices {ts * 1000:6.0f} ms")
''')

APPS = code("applications.py — four questions a suffix array answers", '''
import random
from bisect import bisect_left, bisect_right

def suffix_array(s):
    n = len(s); sa, rank, k = list(range(n)), [ord(c) for c in s], 1
    while n > 1:
        key = [(rank[i], rank[i + k] if i + k < n else -1) for i in range(n)]
        sa.sort(key=key.__getitem__)
        new = [0] * n
        for a, b in zip(sa, sa[1:]): new[b] = new[a] + (key[a] != key[b])
        rank = new
        if rank[sa[-1]] == n - 1: break
        k *= 2
    return sa

def lcp_array(s, sa):
    n = len(s); rank = [0] * n
    for r, i in enumerate(sa): rank[i] = r
    lcp, h = [0] * n, 0
    for i in range(n):
        if rank[i] == 0: h = 0; continue
        j = sa[rank[i] - 1]
        while i + h < n and j + h < n and s[i + h] == s[j + h]: h += 1
        lcp[rank[i]] = h
        if h: h -= 1
    return lcp

def distinct_substrings(s):
    """Each suffix adds its length minus what it shares with the suffix before it."""
    sa = suffix_array(s)
    return len(s) * (len(s) + 1) // 2 - sum(lcp_array(s, sa))

def longest_repeat(s):
    sa = suffix_array(s); lcp = lcp_array(s, sa)
    r = max(range(len(s)), key=lcp.__getitem__, default=0)
    return s[sa[r]: sa[r] + lcp[r]] if s else ""

def longest_common_substring(a, b):
    s = a + "\\x00" + b                                    # a separator that is in neither string
    sa = suffix_array(s); lcp = lcp_array(s, sa)
    best, at = 0, 0
    for r in range(1, len(s)):
        if (sa[r - 1] < len(a)) != (sa[r] < len(a)) and lcp[r] > best:   # neighbours from different strings
            best, at = lcp[r], sa[r]
    return s[at: at + best]

def count_occurrences(s, sa, p):
    """Suffixes starting with p are a contiguous block of the suffix array: O(m log n)."""
    key = lambda i: s[i: i + len(p)]
    return bisect_right(sa, p, key=key) - bisect_left(sa, p, key=key)

random.seed(4)
for _ in range(1500):
    s = "".join(random.choice("ab") for _ in range(random.randint(0, 18)))
    t = "".join(random.choice("ab") for _ in range(random.randint(0, 18)))
    subs = {s[i:j] for i in range(len(s)) for j in range(i + 1, len(s) + 1)}
    assert distinct_substrings(s) == len(subs)
    rep = longest_repeat(s)
    assert len(rep) == max((len(x) for x in subs if sum(s.startswith(x, i) for i in range(len(s))) > 1), default=0)
    common = {t[i:j] for i in range(len(t)) for j in range(i + 1, len(t) + 1)} & subs
    assert len(longest_common_substring(s, t)) == max(map(len, common), default=0)
    sa = suffix_array(s)
    p = "".join(random.choice("ab") for _ in range(random.randint(1, 3)))
    assert count_occurrences(s, sa, p) == sum(s.startswith(p, i) for i in range(len(s)))
print("1,500 random cases: all four answers match brute force over every substring")

s = "mississippi"
sa = suffix_array(s)
print(f"{s}: {distinct_substrings(s)} distinct substrings, longest repeat {longest_repeat(s)!r},",
      f"'ss' occurs {count_occurrences(s, sa, 'ss')} times, common with 'misspelt': {longest_common_substring(s, 'misspelt')!r}")
''')

KREP_SOL = solution("k_repeats.py", '''
import random
from collections import deque

def suffix_array(s):
    n = len(s); sa, rank, k = list(range(n)), [ord(c) for c in s], 1
    while n > 1:
        key = [(rank[i], rank[i + k] if i + k < n else -1) for i in range(n)]
        sa.sort(key=key.__getitem__)
        new = [0] * n
        for a, b in zip(sa, sa[1:]): new[b] = new[a] + (key[a] != key[b])
        rank = new
        if rank[sa[-1]] == n - 1: break
        k *= 2
    return sa

def lcp_array(s, sa):
    n = len(s); rank = [0] * n
    for r, i in enumerate(sa): rank[i] = r
    lcp, h = [0] * n, 0
    for i in range(n):
        if rank[i] == 0: h = 0; continue
        j = sa[rank[i] - 1]
        while i + h < n and j + h < n and s[i + h] == s[j + h]: h += 1
        lcp[rank[i]] = h
        if h: h -= 1
    return lcp

def longest_k_repeat(s, k):
    """Longest substring occurring at least k times (occurrences may overlap)."""
    n = len(s)
    if k <= 1:
        return s
    if k > n:
        return ""
    sa = suffix_array(s); lcp = lcp_array(s, sa)
    # k suffixes adjacent in the array share min(lcp[r - k + 2 .. r]): a window of k - 1 LCP values
    w, best, at = k - 1, 0, 0
    dq = deque()                                          # indices of a sliding-window minimum (Lesson 4.3)
    for r in range(1, n):
        while dq and lcp[dq[-1]] >= lcp[r]:
            dq.pop()
        dq.append(r)
        if dq[0] <= r - w:
            dq.popleft()
        if r >= w and lcp[dq[0]] > best:
            best, at = lcp[dq[0]], sa[r]
    return s[at: at + best]

def brute(s, k):
    best = ""
    for i in range(len(s)):
        for j in range(i + 1, len(s) + 1):
            sub = s[i:j]
            if len(sub) > len(best) and sum(s.startswith(sub, x) for x in range(len(s))) >= k:
                best = sub
    return best

random.seed(7)
for _ in range(1500):
    s = "".join(random.choice("ab"[: random.randint(1, 2)] + "c") for _ in range(random.randint(0, 20)))
    k = random.randint(1, 5)
    got = longest_k_repeat(s, k)
    assert len(got) == len(brute(s, k)), (s, k, got)
    if got:
        assert sum(s.startswith(got, x) for x in range(len(s))) >= k
print("1,500 random strings and k: the length matches brute force, and the answer really repeats k times")
for s, k in (("banana", 2), ("banana", 3), ("aaaa", 3), ("abcde", 2)):
    print(f"longest_k_repeat({s!r}, {k}) = {longest_k_repeat(s, k)!r}")
''', [
    P("A substring that occurs k times is a common prefix of k suffixes, and the suffixes that share a prefix sit **next to each other** in the suffix array. So look at every run of k consecutive suffixes: their longest common prefix is the minimum of the k − 1 LCP values between them. The answer is the largest such minimum over all windows."),
    P("That is a sliding-window minimum over the LCP array with window size k − 1, which a monotonic deque answers in O(n) (Lesson 4.3), so the whole solution is the suffix array's O(n log² n) plus O(n). Occurrences may overlap: in \"aaaa\", \"aa\" occurs three times."),
    P("Edge cases: k = 1 means the whole string, since it occurs once. k greater than n has no answer. And when no substring repeats k times the best is the empty string. The test compares the length with a brute force over every substring, and checks that the returned substring really occurs at least k times, since several different substrings can tie for longest."),
])

lesson = {
    "id": "4.4",
    "lede": "Lesson 2.6 matched one pattern against a text with KMP and Rabin–Karp. This lesson is for the harder string questions: every occurrence of every prefix, the period of a string, the number of distinct substrings, the longest repeated or common substring. Three tools answer them. The **Z-function** is a linear-time matcher that is easier to get right than KMP. The **suffix array** lists every suffix in sorted order, so related substrings sit next to each other. And the **LCP array** records how much neighbouring suffixes share. This is competitive-programming territory, marked as such in the curriculum: interviewers rarely expect a suffix array, but they do ask the questions it answers, and knowing the linear-time answer exists changes what you propose.",
    "objectives": [
        "Compute the Z-function in O(n) and explain why reusing the Z-box makes it linear",
        "Use the Z-function and the prefix function for pattern search and string periods",
        "Build a suffix array by prefix doubling, and the LCP array with Kasai's algorithm",
        "Answer distinct-substring, longest-repeat, longest-common-substring and counting queries from them",
        "Judge when these tools are worth it in Python, and when hashing or the built-ins are enough",
    ],
    "prerequisites": ["2.6", "4.3"],
    "blocks": [
        H2("01", "z", "The Z-function", "How much of the string's start reappears at each position"),
        P("For a string s, **z[i]** is the length of the longest substring starting at position i that equals a prefix of s. Computed naively that is O(n²) on a string like \"aaaa…\". The linear algorithm keeps the **Z-box** [l, r), the match found so far that ends furthest to the right. For a position i inside the box, s[i..r) is a copy of s[i − l..r − l), so z[i] is at least min(r − i, z[i − l]), an answer computed earlier. Only matches that reach past r need new comparisons, and each one pushes r right."),
        TRACE("array", "Z-function of \"aabcaabxaaz\"",
              "The bracket is the current Z-box, and the row underneath fills with z values. A green position was answered from its mirror alone, with one failing check and no character matched again. Count the comparisons: the total stays below 2n because r only ever moves right.",
              z_frames("aabcaabxaaz")),
        Z,
        P("To find a pattern p in a text t, compute the Z-function of p + separator + t, where the separator occurs in neither string. Any position in the text part with z ≥ len(p) is a match. On the adversarial input, a long run of a's and a pattern of a's ending in b, the character-by-character loop does about n·m comparisons and takes more than ten seconds; the Z-function stays linear. But `str.find`, implemented in C with a two-way algorithm for long patterns since Python 3.10, is faster still by orders of magnitude. For plain substring search in Python, use the built-in; write Z when you need the z values themselves."),
        P("The Z-function and Lesson 2.6's **prefix function** (KMP's failure table) hold the same information arranged differently: z looks forward from each position, π looks back from each position. Either one gives the **smallest period** of a string, which answers \"is this string a repetition of a shorter one?\" and its many variants."),
        PERIOD,
        CALLOUT("trap", "The separator must not occur in either string",
                "`find_all` joins pattern and text with a character that must appear in neither. If the separator could occur in the text, a match could run across it, and z values in the text part could exceed len(p) incorrectly or report matches that straddle the join. Use a character outside the alphabet, such as \"\\0\" for text, or, safest, compare integer lists and use −1 as the separator."),

        H2("02", "sa", "Suffix arrays by prefix doubling", "Sort every suffix without comparing whole suffixes"),
        P("The **suffix array** of s is the list of starting positions of its suffixes in sorted order. For \"banana\" the suffixes sorted are a, ana, anana, banana, na, nana, so the suffix array is [5, 3, 1, 0, 4, 2]. Sorting the slices directly works, but each comparison can cost O(n) and the slices themselves take O(n²) memory on repetitive input."),
        P("**Prefix doubling** sorts by the first 1 character, then the first 2, 4, 8, … Once the suffixes are ranked by their first k characters, the first 2k characters of suffix i are its first k followed by the first k of suffix i + k, so the pair (rank[i], rank[i + k]) orders them by 2k characters. Each round is one sort of integer pairs, and after ⌈log₂ n⌉ rounds every rank is distinct. With Python's comparison sort, that is O(n log² n); a radix sort per round gives O(n log n), and the SA-IS algorithm O(n)."),
        TRACE("grid", "Prefix doubling on \"banana\"",
              "Each row is a suffix: its start i, its sort key this round, its rank, and the suffix itself. Red ranks are still tied with another suffix; green ones are settled. The first-character ranking and two doubling rounds, by 2 and then 4 characters, settle all six.",
              sa_frames("banana"), colLabels=["i", "key", "rank", "suffix"]),

        H2("03", "lcp", "The LCP array, in linear time", "Kasai's algorithm and the one-step-down argument"),
        P("The **LCP array** stores, for each rank r, the length of the longest common prefix of the suffixes at ranks r − 1 and r. Computing each value by comparing from scratch is O(n²) in the worst case. **Kasai's algorithm** does it in O(n) by visiting suffixes in text order and carrying the match length h from one to the next: if suffix i shares h characters with the suffix just above it in sorted order, suffix i + 1 shares at least h − 1 with the suffix just above *it*."),
        TRACE("grid", "Kasai's algorithm on \"banana\"",
              "Rows are in suffix-array order; the last column fills with LCP values. Each step compares the current suffix (red) with the one above it (blue), starting from the h left by the previous step, so known-equal characters are skipped.",
              kasai_frames("banana"), colLabels=["rank", "sa", "suffix", "lcp"]),
        SA,
        P("Doubling beats sorting the slices on both inputs here, but time is not the main problem with the slices. `sorted(..., key=lambda i: s[i:])` computes every key before it sorts, so all n suffixes exist at once: n(n + 1)/2 characters, about 200 MB at n = 20,000 and 5 GB at n = 100,000. Comparisons on \"aaaa…\" are long but run as C memory comparisons, which is why that row is not slower. Doubling stores only integers, O(n) memory, and Kasai's pass is a small fraction of the total. In Python, a suffix array is practical up to a few hundred thousand characters; beyond that, use a library implemented in C, such as `pydivsufsort`."),

        H2("04", "uses", "What the arrays answer", "Distinct substrings, repeats, common substrings, counting"),
        TABLE(["Question", "Using SA + LCP", "Cost after building"], [
            ["How many distinct substrings?", "n(n + 1)/2 − Σ lcp: each suffix adds its length minus what it shares with its predecessor", "O(n)"],
            ["Longest substring that occurs twice?", "max(lcp), at the rank where it occurs", "O(n)"],
            ["Longest common substring of a and b?", "SA of a + sep + b; max lcp between neighbours that come from different strings", "O(n)"],
            ["How often does p occur?", "Suffixes starting with p form a contiguous block; binary search its two ends", "O(m log n)"],
            ["Longest substring occurring k times?", "Sliding-window minimum of k − 1 consecutive lcp values (this lesson's exercise)", "O(n)"],
        ]),
        APPS,
        P("Each answer is checked against brute force over every substring of short random strings, where the substring sets are small enough to list. `bisect` gained a `key=` argument in Python 3.10, which makes the counting query two lines; the key slices only m characters, so each comparison is O(m)."),
        CALLOUT("mental", "Hashing is often the interview answer",
                "For \"longest repeated substring\" in an interview, the expected answer is usually **binary search on the length plus a rolling hash**: a repeat of length L implies one of every shorter length, so the answer is monotone, and each check is O(n) with Rabin–Karp (Lesson 2.6). That gives O(n log n) expected with a small risk of hash collisions, which you remove by verifying candidates. Mention that a suffix array answers it deterministically, and the family of related questions too; implement the hash version unless asked."),
        TABLE(["Tool", "Build", "Best at", "Level"], [
            ["`str.find`, `in`, `re`", "none", "Plain substring search; always try first in Python", "core"],
            ["KMP prefix function (2.6)", "O(m)", "Streaming match, periods, border questions", "core"],
            ["Rabin–Karp (2.6)", "O(n)", "Many patterns of one length, binary search on length", "core"],
            ["Z-function", "O(n)", "All prefix matches at once, periods, simpler than KMP", "competitive"],
            ["Suffix array + LCP", "O(n log² n) here", "Distinct, repeated and common substrings; many queries on one text", "competitive"],
            ["Suffix automaton / tree", "O(n)", "Same questions online; heavier to implement", "competitive"],
        ]),

        {"t": "exercise", "kind": "Challenge", "title": "The longest substring that occurs k times", "difficulty": "expert", "minutes": 35,
         "body": [P("Given a string s of up to 10⁵ characters and an integer k, return the longest substring that occurs at least k times in s, where occurrences may overlap. For \"banana\" and k = 2 the answer is \"ana\"; for k = 3 it is \"a\".")],
         "requirements": [
             "Builds on the suffix array and LCP array from this lesson",
             "O(n) after the suffix array is built, with no nested scan over windows",
             "Handles k = 1, k greater than n, and strings with no k-fold repeat",
             "Checked against brute force over all substrings on random short strings",
         ],
         "hint": "Suffixes that share a prefix are adjacent in the suffix array. The longest common prefix of k adjacent suffixes is the minimum of k − 1 consecutive LCP values. Which structure from Lesson 4.3 gives a sliding-window minimum in O(1) amortised?",
         "solution": KREP_SOL},

        CALLOUT("scenario", "Incident: the duplicate-code check that timed out",
                "**Symptom.** A code-quality bot that flagged copy-pasted blocks started timing out on pull requests once the repository passed 2 million lines. Developers disabled it, and duplicated code grew back.",
                "**Mechanism.** The bot compared every pair of files line by line to find the longest common run, O(F²·L²) for F files of L lines. Each new file made every check slower, and the largest PRs touched hundreds of files.",
                "**Fix.** The bot now maps each normalised line to an integer, concatenates every file's line sequence with unique separators, builds one suffix array and LCP array, and reports runs of 30 or more shared lines between neighbours that come from different files: the longest-common-substring method from this lesson, on lines instead of characters. One pass over the whole repository takes under a minute, and incremental runs reuse the per-file encoding."),
    ],
    "takeaways": [
        "**z[i]** is the longest match between s[i:] and a prefix of s. The **Z-box** lets positions inside it reuse earlier answers: O(n).",
        "Pattern search with Z: compute z of **pattern + separator + text**, with a separator that occurs in neither.",
        "The prefix function and the Z-function carry the same information; either gives the **smallest period**: n − π[n − 1].",
        "In Python, **use `str.find`** for plain substring search: its C two-way algorithm beats any pure-Python matcher.",
        "A **suffix array** lists suffixes in sorted order; **prefix doubling** sorts by 1, 2, 4, … characters using rank pairs.",
        "**Kasai** builds the LCP array in O(n) by visiting suffixes in text order: h drops by at most one per step.",
        "Distinct substrings = **n(n + 1)/2 − Σ lcp**; longest repeat = **max lcp**.",
        "Suffixes sharing a prefix are **contiguous** in the suffix array, so counting a pattern is two binary searches.",
        "For interview repeat questions, **binary search on length + rolling hash** is the usual expected answer.",
    ],
    "quiz": {"title": "Check yourself", "questions": [
        {"stem": "In the Z-algorithm, position i lies inside the Z-box [l, r) and z[i − l] < r − i. What is z[i]?",
         "options": ["Exactly z[i − l], with no comparisons needed", "r − i, the distance to the end of the box", "It must be computed from scratch by comparing characters", "z[i − l] + 1, since the box is one longer than the mirror"], "answer": 0,
         "why": "Inside the box, s[i..r) copies s[i − l..r − l). If the mirror's match ends strictly inside that copy, the same mismatch happens at i, so z[i] = z[i − l] exactly. Only when the mirror's match reaches the box edge must you compare beyond r."},
        {"stem": "Why does prefix doubling sort by the pair (rank[i], rank[i + k])?",
         "options": ["The first 2k characters of suffix i are its first k followed by the first k of suffix i + k",
                     "Because the rank pairs are random, Python's sort runs in expected linear time on them",
                     "To ensure that the shortest suffix always ends up at the start of the suffix array",
                     "Because Kasai's algorithm later needs the ranks of both i and i + k in order to compute the LCP values"], "answer": 0,
         "why": "Ranks by k characters already order each half, so comparing the pair compares 2k characters at the cost of two integers. The pairs are not random and the sort is not linear; the empty suffix is not stored; and Kasai uses the final ranks, not the doubling rounds."},
        {"stem": "Kasai's algorithm processes suffixes in text order rather than suffix-array order. Why?",
         "options": ["Going from suffix i to i + 1, the match length can drop by at most one, so work carries over",
                     "Suffix-array order would give the same result, but text order uses a little less memory",
                     "Because the suffix array is not yet sorted when Kasai's algorithm begins to run",
                     "Text order visits the longer suffixes first, and comparing those first means fewer comparisons overall"], "answer": 0,
         "why": "Removing the first character from two suffixes that share h characters leaves two suffixes sharing h − 1, and the new suffix's neighbour shares at least that much. So h never restarts from zero, and the total work is O(n). Suffix-array order has no such relation between consecutive steps."},
        {"stem": "s has length n and LCP values summing to S. How many distinct non-empty substrings does s have?",
         "options": ["n(n + 1)/2 − S", "n(n + 1)/2", "n − S", "n² − S, counting each ordered pair of start and end positions"], "answer": 0,
         "why": "Every substring is a prefix of some suffix. In sorted order, suffix r contributes its length in prefixes, minus the lcp[r] that it shares with the suffix before it, which were already counted. Summing lengths gives n(n + 1)/2, and the shared ones total S."},
    ]},
    "interview": {"title": "In an interview", "sub": "Offer the simple hash answer, and know the exact one exists.", "questions": [
        {"level": "core", "q": "Find every occurrence of a pattern in a text in linear time.",
         "strong": "A strong answer names KMP or Z, explains the reuse that makes it linear, and mentions the built-in.",
         "answer": [P("I would compute the Z-function of pattern + separator + text and report positions where z ≥ len(pattern). The Z-box makes it linear: inside the furthest-reaching match so far, each position copies the answer from its mirror, and new comparisons only push the right edge forward, so there are O(n + m) comparisons. KMP's prefix function is the equivalent alternative. In production Python I would use `str.find` in a loop or `re.finditer`, which run in C; the hand-written version matters when I need the match lengths themselves or am working on non-string sequences.")]},
        {"level": "core", "q": "Find the longest substring that appears at least twice.",
         "strong": "A strong answer gives binary search plus rolling hash with collision handling, and mentions the suffix-array alternative.",
         "answer": [P("If a substring of length L repeats, so does one of every shorter length, so I binary search on L. For each L, I slide a polynomial rolling hash over the string and look for a repeated hash in a set, verifying actual equality on a hit to rule out collisions. That is O(n log n) expected. A deterministic alternative is to build the suffix array and LCP array: the answer is the maximum LCP value, at the suffix where it occurs, in O(n log n) or O(n) depending on the construction.")]},
        {"level": "advanced", "q": "You must answer many queries of the form \"how many times does p occur in this fixed 10 MB text?\". What do you build?",
         "strong": "A strong answer builds a suffix array once, answers by binary search, and weighs memory and alternatives.",
         "answer": [P("The text is fixed and the queries are many, so I pay once for an index. A suffix array with its LCP array costs 2n integers: 160 MB for 10 million characters with 8-byte ints in NumPy, 80 MB with 4-byte ones, and many times that as Python int lists. Each query is two binary searches for the block of suffixes starting with p: O(m log n), or O(m + log n) with LCP-assisted search. A suffix automaton answers counts in O(m) but uses more memory. If the queries are whole words, an inverted index is far simpler. If memory is tight, an FM-index (a compressed suffix array based on the Burrows–Wheeler transform) answers counts in O(m) in a fraction of the space, which is what DNA aligners use.")]},
    ]},
}

emit(lesson, "courses/dsa/lessons/05_advanced/4.4.js", "String Algorithms: Z, Suffix Arrays and LCP")
