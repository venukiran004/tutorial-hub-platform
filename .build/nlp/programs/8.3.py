# %% 1 | Jaccard over words (executed)
def jaccard(a, b): return len(a & b) / len(a | b)
def words(s): return set(s.lower().split())
pairs = [("John Smith", "Smith John"), ("John Smith", "Smith, John"), ("John Smith", "Jon Smyth"),
         ("Acme Corp Ltd", "Ltd Acme Corp"), ("red hot chili peppers", "chili peppers red hot")]
for a, b in pairs: print(f"{jaccard(words(a), words(b)):.4f}  {a} / {b}")

# %% 2 | The two families on the same two pairs (executed)
from rapidfuzz.distance import Levenshtein
for a, b in (("John Smith", "Jon Smyth"), ("John Smith", "Smith, John")):
    print(f"{a + ' / ' + b:26} edit similarity {Levenshtein.normalized_similarity(a, b):.4f}   word Jaccard {jaccard(words(a), words(b)):.4f}")

# %% 3 | Three-letter pieces (executed)
def grams(s, n=3): s = s.lower(); return {s[i:i + n] for i in range(len(s) - n + 1)}
print("John Smith:", sorted(grams("John Smith")))
print("Jon Smith :", sorted(grams("Jon Smith")))
print("shared    :", sorted(grams("John Smith") & grams("Jon Smith")))

# %% 4 | Words against three-letter pieces (executed)
for a, b in pairs: print(f"words {jaccard(words(a), words(b)):.4f}   3-grams {jaccard(grams(a), grams(b)):.4f}   {a} / {b}")

# %% out:MinHash and LSH: Jaccard without the pairwise comparison
