# %% use
two rows, not a full matrix

# %% 1 | Two records, compared in two ways (executed)
a, b = "Jon Smith, 12 High St", "John Smyth, 12 High Street"
print("identical:", a == b)
print(f"edits to turn one into the other: {levenshtein(a, b)}   similarity {1 - levenshtein(a, b) / max(len(a), len(b)):.4f}")

# %% 2 | The whole matrix for kitten and sitting (executed)
def matrix(a, b):
    d = [[i + j if i * j == 0 else 0 for j in range(len(b) + 1)] for i in range(len(a) + 1)]
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            d[i][j] = min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] != b[j - 1]))
    return d
d = matrix("kitten", "sitting")
print("      " + "  ".join("-sitting"))
for letter, row in zip("-kitten", d): print(f"  {letter}   " + "  ".join(map(str, row)))
print("answer, bottom right:", d[-1][-1])

# %% 3 | One cell: row k, column s (executed)
print(f"from above {d[0][1] + 1}, from the left {d[1][0] + 1}, diagonal {d[0][0] + ('k' != 's')}  ->  minimum {d[1][1]}")

# %% after:two rows, not a full matrix | Three checks (executed)
for a, b in (("kitten", "sitting"), ("flaw", "lawn"), ("", "abc")): print(f"levenshtein({a!r}, {b!r}) = {levenshtein(a, b)}")

# %% 4 | With and without transpositions (executed)
from rapidfuzz.distance import OSA, DamerauLevenshtein, Levenshtein
for a, b in (("ca", "ac"), ("teh", "the"), ("Smith", "Smtih"), ("kitten", "sitting"), ("ca", "abc")):
    print(f"{a + ' / ' + b:18} Levenshtein {Levenshtein.distance(a, b)}   adjacent swaps allowed {OSA.distance(a, b)}   full Damerau {DamerauLevenshtein.distance(a, b)}")

# %% 5 | The same formula on three pairs (executed)
for a, b in (("John Smith", "Smith, John"), ("John Smith", "Jon Smyth"), ("Acme Corp Ltd", "Ltd Acme Corp")):
    n = levenshtein(a, b); print(f"{a + ' / ' + b:32} distance {n:2}   similarity {1 - n / max(len(a), len(b)):.4f}")

# %% out:The RapidFuzz distance module, and the four metrics it keeps apart
