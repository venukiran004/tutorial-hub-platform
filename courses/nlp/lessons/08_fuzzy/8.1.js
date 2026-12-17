/* ============================================================================
   LESSON 8.1 — Levenshtein and Damerau-Levenshtein
   Both implemented from scratch, the full kitten→sitting matrix reproduced,
   and the reordering failure measured at 0.0909 for the same person (§06)
   (n81.py).
   ========================================================================= */
EC.receiveLesson({
  id: "8.1",

  lede: "**\"John Smith\" and \"Smith, John\" — the same person — score 0.0909 on edit-distance similarity. \"John Smith\" and \"Jon Smyth\" — possibly different people — score 0.8000.** Edit distance compares characters in order, so a reordering costs more than a misspelling. Picking the wrong similarity family is the most common mistake in record matching, and this lesson establishes the first family precisely: what Levenshtein measures, how to compute it, and exactly where it stops working.",

  objectives: [
    "Define edit distance and compute the full dynamic-programming matrix",
    "Implement Levenshtein in two rows instead of a full matrix",
    "Explain why Damerau-Levenshtein adds transposition and when it matters",
    "Convert a distance into a similarity score",
    "Identify the reordering failure that motivates set-based methods"
  ],

  prerequisites: ["7.8", "2.4"],

  blocks: [

    { t: "h2", n: "01", text: "The question all of this answers", id: "question" },

    {"kind": "trace", "title": "Two families, and each one is blind to exactly what the other handles", "caption": "*“Jon Smith, 12 High St”* against *“John Smyth, 12 High Street”* — **there is no exact match to look up, so you need a score between 0 and 1 and a threshold above which you call it a match. Everything in this module is either a way to compute that score or a way to choose that threshold.** And the two families are complementary rather than competing: **edit distance handles typos and is blind to reordered words; set and vector methods handle reordering and are blind to typos inside a word.**", "left": "family", "codeW": 150, "vars": ["compares", "good at", "blind to"], "steps": [{"code": "edit distance", "state": ["characters, in order", "typos, OCR errors", "reordered words"], "tone": "good"}, {"code": "set / vector", "state": ["tokens, order ignored", "reordering, extra words", "typos inside a word"], "changed": [0, 1, 2], "tone": "good"}, {"code": "so", "state": ["each is blind to the other's strength", "-", "-"], "changed": [0, 1, 2], "tone": "violet"}], "t": "diagram", "id": "dg-8_1-01-0"},

    /* program:1 */ { t: "code", lang: "python", title: "Two records, compared in two ways (executed)", code: `a, b = "Jon Smith, 12 High St", "John Smyth, 12 High Street"
print("identical:", a == b)
print(f"edits to turn one into the other: {levenshtein(a, b)}   similarity {1 - levenshtein(a, b) / max(len(a), len(b)):.4f}")`,
      out: `identical: False
edits to turn one into the other: 6   similarity 0.7692` } /* end program:1 */,

    { t: "p", text: "There is no exact match to look up, so you need a **score** between 0 and 1 and a **threshold** above which you call it a match. Everything in this module is either a way to compute that score or a way to choose that threshold." },

    { t: "table",
      head: ["Family", "Compares", "Good at", "Blind to"],
      rows: [
        ["Edit distance — Levenshtein, Damerau, Jaro-Winkler", "Characters, in order", "Typos, misspellings, OCR errors", "Reordered words"],
        ["Set / vector — Jaccard, cosine, TF-IDF", "Tokens, order ignored", "Reordered words, extra words", "Typos inside a word"]
      ] },

    { t: "callout", kind: "crit", title: "Picking the wrong family is the usual mistake",
      body: [{ t: "p", text: "`\"Jon Smith\"` against `\"John Smyth\"` is a job for edit distance — same order, characters altered. `\"Smith, John\"` against `\"John Smith\"` is a job for a set method — same tokens, different order. Neither family handles both well, and choosing one and tuning its threshold will never fix a failure that belongs to the other. Lesson 8.3 measures both on the same pairs and shows each winning exactly where the other loses." }] },

    { t: "h2", n: "02", text: "Levenshtein distance", id: "levenshtein" },

    {"kind": "flow", "title": "Three operations and a recurrence that is the best of three neighbours", "caption": "**The minimum number of single-character edits — insert, delete or substitute — to turn one string into another.** The recurrence is the whole algorithm: **each cell is the best of the cell above plus one (delete), the cell left plus one (insert), and the diagonal plus the substitution cost.** The boundary conditions carry the base case: **`d[i][0] = i` and `d[0][j] = j`, because turning a string into an empty one costs one delete per character.** And **`cost = 0` when the characters match**, which is what lets a diagonal run through for free.", "cols": 3, "nodes": [{"id": "a", "label": "d[i-1][j] + 1", "sub": "delete", "tone": "good"}, {"id": "l", "label": "d[i][j-1] + 1", "sub": "insert", "tone": "good"}, {"id": "d", "label": "d[i-1][j-1] + cost", "sub": "substitute; cost 0 if equal", "tone": "good"}, {"id": "m", "label": "Take the minimum", "sub": "per cell", "tone": "violet"}, {"id": "b", "label": "d[i][0] = i, d[0][j] = j", "sub": "one delete per character", "tone": "accent"}], "edges": [["a", "m"], ["l", "m"], ["d", "m"], ["b", "m"]], "t": "diagram", "id": "dg-8_1-02-1"},

    { t: "p", text: "The minimum number of single-character edits — insert, delete or substitute — to turn one string into another. It is a **distance**: 0 means identical, larger means further apart." },

    { t: "math", tex: "d[i][j] = \\min \\begin{cases} d[i-1][j] + 1 & \\text{delete} \\\\ d[i][j-1] + 1 & \\text{insert} \\\\ d[i-1][j-1] + \\text{cost} & \\text{substitute} \\end{cases}" },

    { t: "p", text: "with `d[i][0] = i` and `d[0][j] = j` — turning a string into an empty one costs one delete per character — and `cost = 0` if the characters match, 1 otherwise." },

    { t: "h2", n: "03", text: "The matrix, filled", id: "matrix" },

    {"kind": "trace", "title": "One cell in detail, and the diagonal wins at 1", "caption": "For row `k`, column `s`: **above gives 2, left gives 2, and the diagonal gives `d[0][0] + cost = 0 + 1 = 1` because `k ≠ s`** — so the minimum is 1, which is what the matrix says. **Every cell is the best of three neighbours, and the bottom-right cell is the answer for the whole pair: 3.** The three edits it found: **`kitten → sitten`, `sitten → sittin`, `sittin → sitting`** — two substitutions and an insert.", "left": "candidate", "codeW": 170, "vars": ["arithmetic", "value"], "steps": [{"code": "above (delete)", "state": ["d[0][1] + 1 = 1 + 1", "2"], "tone": "warn"}, {"code": "left (insert)", "state": ["d[1][0] + 1 = 1 + 1", "2"], "changed": [0, 1], "tone": "warn"}, {"code": "diagonal (substitute)", "state": ["d[0][0] + 1 = 0 + 1", "1"], "changed": [0, 1], "tone": "good", "note": "k != s, so cost 1"}, {"code": "minimum", "state": ["-", "1 - matches the matrix"], "changed": [0, 1], "tone": "violet"}, {"code": "bottom right", "state": ["the whole pair", "3"], "changed": [0, 1], "tone": "accent"}], "t": "diagram", "id": "dg-8_1-03-2"},

    /* program:2 */ { t: "code", lang: "python", title: "The whole matrix for kitten and sitting (executed)", code: `def matrix(a, b):
    d = [[i + j if i * j == 0 else 0 for j in range(len(b) + 1)] for i in range(len(a) + 1)]
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            d[i][j] = min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] != b[j - 1]))
    return d
d = matrix("kitten", "sitting")
print("      " + "  ".join("-sitting"))
for letter, row in zip("-kitten", d): print(f"  {letter}   " + "  ".join(map(str, row)))
print("answer, bottom right:", d[-1][-1])`,
      out: `      -  s  i  t  t  i  n  g
  -   0  1  2  3  4  5  6  7
  k   1  1  2  3  4  5  6  7
  i   2  2  1  2  3  4  5  6
  t   3  3  2  1  2  3  4  5
  t   4  4  3  2  1  2  3  4
  e   5  5  4  3  2  2  3  4
  n   6  6  5  4  3  3  2  3
answer, bottom right: 3` } /* end program:2 */,

    /* program:3 */ { t: "code", lang: "python", title: "One cell: row k, column s (executed)", code: `print(f"from above {d[0][1] + 1}, from the left {d[1][0] + 1}, diagonal {d[0][0] + ('k' != 's')}  ->  minimum {d[1][1]}")`,
      out: `from above 2, from the left 2, diagonal 1  ->  minimum 1` } /* end program:3 */,

    { t: "p", text: "The three edits the matrix found: `kitten → sitten` (substitute k→s), `sitten → sittin` (substitute e→i), `sittin → sitting` (insert g). Every cell is the best of three neighbours, and the bottom-right cell is the answer for the whole pair." },

    { t: "h2", n: "04", text: "Implementing it", id: "implementation" },

    {"kind": "trace", "title": "Three cases including the empty string, all matching the expected values", "caption": "The implementation gives the three known answers: **`kitten`/`sitting` = 3, `flaw`/`lawn` = 2, and `''`/`'abc'` = 3.** The last is the one worth having in a test suite: **it exercises the boundary row the recurrence depends on**, and a version that initialises `d[0][j]` to zero instead of `j` fails it. **Test the empty string whenever you write a dynamic programme over two sequences.**", "left": "pair", "codeW": 190, "vars": ["distance", "reference"], "steps": [{"code": "'kitten' / 'sitting'", "state": ["3", "3 ok"], "tone": "good"}, {"code": "'flaw' / 'lawn'", "state": ["2", "2 ok"], "changed": [0, 1], "tone": "good"}, {"code": "'' / 'abc'", "state": ["3", "3 ok"], "changed": [0], "tone": "violet", "note": "exercises the base case"}], "t": "diagram", "id": "dg-8_1-04-3"},

    { t: "code", lang: "python", title: "two rows, not a full matrix", code:
"def levenshtein(a, b):\n    \"\"\"Two rows instead of the full matrix: O(min(m, n)) memory.\"\"\"\n    prev = list(range(len(b) + 1))          # the \"\" row: 0, 1, 2, ...\n    for i, ca in enumerate(a, 1):\n        cur = [i]                           # the \"\" column\n        for j, cb in enumerate(b, 1):\n            cur.append(min(\n                prev[j] + 1,                # delete\n                cur[j - 1] + 1,             # insert\n                prev[j - 1] + (ca != cb),   # substitute; True is 1\n            ))\n        prev = cur\n    return prev[-1]",
      caption: "Each row depends only on the previous one, so the full matrix is never needed — memory drops from O(m·n) to O(min(m,n)). Time stays O(m·n)." },

    /* program:after:two rows, not a full matrix */ { t: "code", lang: "python", title: "Three checks (executed)", code: `for a, b in (("kitten", "sitting"), ("flaw", "lawn"), ("", "abc")): print(f"levenshtein({a!r}, {b!r}) = {levenshtein(a, b)}")`,
      out: `levenshtein('kitten', 'sitting') = 3
levenshtein('flaw', 'lawn') = 2
levenshtein('', 'abc') = 3` } /* end program:after:two rows, not a full matrix */,

    { t: "callout", kind: "insight", title: "O(m·n) is why blocking exists",
      body: [{ t: "p", text: "Every comparison costs the product of the two string lengths. That is fine for one pair and ruinous at scale: comparing a million records pairwise is 5 × 10¹¹ comparisons, which lesson 8.5 computes at roughly **1.6 years** at ten thousand per second. The response is not a faster edit-distance implementation — it is to **not compare most pairs at all**, which is what blocking does. Recognising that the algorithm's cost forces an architectural decision is the important part." }] },

    { t: "h2", n: "05", text: "Damerau-Levenshtein", id: "damerau" },

    {"kind": "trace", "title": "A transposition costs 2 under Levenshtein and 1 under Damerau", "caption": "**Levenshtein has three operations; Damerau adds a fourth, the transposition of two adjacent characters, at a cost of 1.** The three cases it fixes are all the same keyboard event: **`ca`/`ac`, `teh`/`the` and `Smith`/`Smtih`.** All three drop from 2 to 1. And the last row is the control: **`kitten`/`sitting` is 3 either way, because there is no transposition in it.**", "left": "pair", "codeW": 160, "vars": ["Levenshtein", "Damerau", "why"], "steps": [{"code": "'ca' / 'ac'", "state": ["2", "1", "one transposition"], "tone": "good"}, {"code": "'teh' / 'the'", "state": ["2", "1", "the classic typo"], "changed": [2], "tone": "good"}, {"code": "'Smith' / 'Smtih'", "state": ["2", "1", "adjacent swap"], "changed": [2], "tone": "good"}, {"code": "'kitten' / 'sitting'", "state": ["3", "3", "no transposition"], "changed": [0, 1, 2], "tone": "accent"}], "t": "diagram", "id": "dg-8_1-05-4"},

    { t: "p", text: "Levenshtein has three operations. Damerau adds a fourth: **transposition** of two adjacent characters, at a cost of 1." },

    /* program:4 */ { t: "code", lang: "python", title: "With and without transpositions (executed)", code: `from rapidfuzz.distance import OSA, DamerauLevenshtein, Levenshtein
for a, b in (("ca", "ac"), ("teh", "the"), ("Smith", "Smtih"), ("kitten", "sitting"), ("ca", "abc")):
    print(f"{a + ' / ' + b:18} Levenshtein {Levenshtein.distance(a, b)}   adjacent swaps allowed {OSA.distance(a, b)}   full Damerau {DamerauLevenshtein.distance(a, b)}")`,
      out: `ca / ac            Levenshtein 2   adjacent swaps allowed 1   full Damerau 1
teh / the          Levenshtein 2   adjacent swaps allowed 1   full Damerau 1
Smith / Smtih      Levenshtein 2   adjacent swaps allowed 1   full Damerau 1
kitten / sitting   Levenshtein 3   adjacent swaps allowed 3   full Damerau 3
ca / abc           Levenshtein 3   adjacent swaps allowed 3   full Damerau 2` } /* end program:4 */,

    { t: "callout", kind: "insight", title: "Swapped letters are a common typing error",
      body: [{ t: "p", text: "To Levenshtein, swapping two adjacent letters is **two** substitutions — it has no concept of a swap. To Damerau it is one edit. That matters because transposition is one of the most common human typing errors: `teh` for `the`, `Smtih` for `Smith`. If your data comes from human typing, Damerau's extra operation matches the actual error distribution, and using plain Levenshtein systematically over-penalises exactly the mistakes people make most. If your data comes from OCR, substitutions dominate instead and the distinction matters less." }] },

    { t: "code", lang: "python", title: "The transposition case", code:
"# inside the usual double loop, after computing d[i][j] the normal way:\nif i > 1 and j > 1 and a[i-1] == b[j-2] and a[i-2] == b[j-1]:\n    d[i][j] = min(d[i][j], d[i-2][j-2] + 1)      # transposition",
      caption: "This is *optimal string alignment* (OSA): it forbids editing the same piece of text twice. True Damerau-Levenshtein allows that and is more complex. The last line of the output above shows the difference: `ca` to `abc` costs 3 with OSA and 2 with the full version. RapidFuzz has both, as `OSA` and `DamerauLevenshtein`, so check which one your library means." },

    { t: "h2", n: "06", text: "From distance to similarity", id: "similarity" },

    {"kind": "trace", "title": "The reordered pair scores 0.0909, far below the misspelt one", "caption": "**Dividing by the longer length bounds the result in [0, 1] and makes scores comparable across lengths — a distance of 2 means something very different on a 4-character string than on a 40-character one.** Then the failure the whole module exists for: **`'John Smith'`/`'Jon Smyth'` scores 0.8000 with two typos, and `'John Smith'`/`'Smith, John'` scores 0.0909 for being the same name reordered.** Edit distance is not slightly wrong about reordering — **it rates a reordering as almost maximally different.**", "left": "pair", "codeW": 190, "vars": ["distance", "similarity"], "steps": [{"code": "'John Smith' / 'Jon Smyth'", "state": ["2", "0.8000"], "tone": "good", "note": "two typos"}, {"code": "'Acme Corp Ltd' / 'Ltd Acme Corp'", "state": ["8", "0.3846"], "changed": [0, 1], "tone": "crit"}, {"code": "'John Smith' / 'Smith, John'", "state": ["10", "0.0909"], "changed": [0, 1], "tone": "crit", "note": "the same name"}], "t": "diagram", "id": "dg-8_1-06-5"},

    { t: "math", tex: "\\text{similarity} = 1 - \\frac{\\text{distance}}{\\max(|a|, |b|)}" },

    { t: "p", text: "Dividing by the longer length bounds the result in [0, 1] and makes scores comparable across strings of different lengths — a distance of 2 means something very different on a 4-character string than on a 40-character one." },

    /* program:5 */ { t: "code", lang: "python", title: "The same formula on three pairs (executed)", code: `for a, b in (("John Smith", "Smith, John"), ("John Smith", "Jon Smyth"), ("Acme Corp Ltd", "Ltd Acme Corp")):
    n = levenshtein(a, b); print(f"{a + ' / ' + b:32} distance {n:2}   similarity {1 - n / max(len(a), len(b)):.4f}")`,
      out: `John Smith / Smith, John         distance 10   similarity 0.0909
John Smith / Jon Smyth           distance  2   similarity 0.8000
Acme Corp Ltd / Ltd Acme Corp    distance  8   similarity 0.3846` } /* end program:5 */,

    { t: "callout", kind: "crit", title: "The same person scores 0.0909 and the typo pair scores 0.8000",
      body: [{ t: "p", text: "`\"John Smith\"` and `\"Smith, John\"` are certainly the same person and score **0.0909** — below almost any threshold you would set. `\"John Smith\"` and `\"Jon Smyth\"` might well be different people and score **0.8000**. Reordering moves every character, so edit distance sees a near-total rewrite; a misspelling moves two. There is no threshold that fixes this, because the ordering is wrong rather than the scale. Reordered company names — `\"Acme Corp Ltd\"` against `\"Ltd Acme Corp\"` at 0.3846 — fail the same way, and in real corporate data that reordering is common." }] },

    { t: "code", lang: "python", title: "The RapidFuzz distance module, and the four metrics it keeps apart",
      code: "from rapidfuzz.distance import DamerauLevenshtein, Hamming, Indel, Levenshtein\n\na, b = \"recieve\", \"receive\"          # two neighbouring letters swapped\nprint(\"Levenshtein        \", Levenshtein.distance(a, b))          # two substitutions\nprint(\"Damerau-Levenshtein\", DamerauLevenshtein.distance(a, b))   # one swap\nprint(\"Indel              \", Indel.distance(a, b))                # insert and delete only\nprint(\"Hamming            \", Hamming.distance(\"karolin\", \"kathrin\"), \"(same length only)\")\n\n# NORMALISED FORMS, which are what a threshold should be set on:\nprint(f\"similarity: Levenshtein {Levenshtein.normalized_similarity(a, b):.3f}, \"\n      f\"Damerau {DamerauLevenshtein.normalized_similarity(a, b):.3f}, \"\n      f\"Indel {Indel.normalized_similarity(a, b):.3f}\")\n\n# WEIGHTS are (insert, delete, replace). With replace = 2 Levenshtein becomes\n# Indel, which is what fuzz.ratio is built on. That is why fuzz.ratio and\n# Levenshtein.normalized_similarity disagree on the same pair.\nprint(\"weights (1, 1, 2):\", Levenshtein.distance(a, b, weights=(1, 1, 2)))\n\n# score_cutoff stops early once the distance is too large, and returns\n# cutoff + 1. That saves most of the work when you screen a million strings.\nprint(\"cutoff 1:\", Levenshtein.distance(\"kitten\", \"sitting\", score_cutoff=1))", out: `Levenshtein         2
Damerau-Levenshtein 1
Indel               2
Hamming             3 (same length only)
similarity: Levenshtein 0.714, Damerau 0.857, Indel 0.857
weights (1, 1, 2): 2
cutoff 1: 2`,
      caption: "**`recieve` against `receive` is the whole argument for Damerau-Levenshtein: one transposition, scored as 2 by Levenshtein and 1 by Damerau.** Typed human text is full of transpositions, so the distinction changes real match rates — and `Indel`, which forbids substitution entirely, is what `fuzz.ratio` is built on, which explains why the two families give different numbers for the same pair." },
    { t: "p", text: "**`score_cutoff` is where the speed comes from when screening at scale:** the computation abandons a pair as soon as the distance exceeds the threshold, so a million comparisons against a cutoff of 2 cost far less than a million full distances. Set thresholds on the normalised forms rather than on raw edit counts, or the same cutoff means something different for a postcode and for a company name." },

    { t: "callout", kind: "trap", title: "Using edit distance on reordered names",

      body: [

        { t: "p", text: "Edit distance compares characters in order, so 'Smith, John' and 'John Smith' look very different." },

        { t: "p", text: "Normalise and token-sort names first, and combine with a token-based similarity." }

      ] },


    { t: "exercise", kind: "Challenge", title: "Implement and probe", difficulty: "core", minutes: 30,
      requirements: [
        "Implement Levenshtein with two rows and verify all three expected values.",
        "Print the full matrix for a pair of your own and check one cell by hand.",
        "Add the transposition case and find a pair where Damerau and Levenshtein differ by 1.",
        "Take 20 real pairs from your data and find the threshold that separates matches from non-matches.",
        "Find a pair in your data that is a true match but scores below 0.3 on edit similarity, and identify why."
      ],
      hint: "Keep only two rows: the previous row and the current one. Cell (i, j) is the minimum of deletion (above + 1), insertion (left + 1) and substitution (diagonal + 0 or 1).",
      solution: {
        lang: "python", title: "levenshtein.py",
        code: `

"""A small labelled set of record pairs: 1 = same entity, 0 = different. Written to include each failure family."""
PAIRS = [
    ("John Smith", "Jon Smith", 1), ("John Smith", "Smith, John", 1), ("Catherine Jones", "Katherine Jones", 1),
    ("Robert Brown", "Bob Brown", 1), ("Acme Corporation Limited", "Acme Corp Ltd", 1), ("IBM", "International Business Machines", 1),
    ("Jose Garcia", "José García", 1), ("Mary-Ann Lee", "Mary Ann Lee", 1), ("William O'Neil", "William ONeil", 1),
    ("Dr. Sarah Kim", "Sarah Kim", 1), ("Microsoft Corp.", "Microsoft Corporation", 1), ("Steven Wright", "Stephen Wright", 1),
    ("McDonald's", "McDonalds", 1), ("New York Times Co", "The New York Times Company", 1), ("Li Wei", "Wei Li", 1),
    ("John Smith", "Jane Smith", 0), ("Beta Corporation Limited", "Acme Corporation Limited", 0), ("Mark Johnson", "Mark Jonson Ltd", 0),
    ("Apple Inc", "Applebee's Inc", 0), ("Anna Taylor", "Hannah Taylor", 0), ("Global Tech Solutions", "Global Tech Services", 0),
    ("Peter Parker", "Peter Porter", 0), ("Smith & Sons", "Smithson", 0), ("Delta Airlines", "Delta Faucets", 0),
    ("Chris Evans", "Chris Evans Jr", 0), ("North Bank", "Bank North", 0), ("Michael Lee", "Michelle Lee", 0),
    ("Oracle Corp", "Oracle Consulting Group", 0), ("Sam Brown", "Samantha Brown", 0), ("United Foods", "United Woods", 0),
]

def lev(a, b):
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]
sim = lambda a, b: 1 - lev(a, b) / max(len(a), len(b), 1)

# 1. The lesson's reference values.
for a, b in (("kitten", "sitting"), ("John Smith", "Smith, John"), ("John Smith", "Jon Smyth")):
    print(f"lev({a!r}, {b!r}) = {lev(a, b)}, similarity {sim(a, b):.4f}")

# 2. The full matrix for one pair.
a, b = "flaw", "lawn"
M = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
for i in range(len(a) + 1):
    for j in range(len(b) + 1):
        M[i][j] = j if i == 0 else i if j == 0 else min(M[i - 1][j] + 1, M[i][j - 1] + 1, M[i - 1][j - 1] + (a[i - 1] != b[j - 1]))
print(f"\\n      " + "  ".join(" " + b))
for i, row in enumerate(M): print(f"  {(' ' + a)[i]}  " + "  ".join(str(x) for x in row))

# 3. Damerau (optimal string alignment) against Levenshtein.
def osa(a, b):
    d = [[max(i, j) if min(i, j) == 0 else 0 for j in range(len(b) + 1)] for i in range(len(a) + 1)]
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            d[i][j] = min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] != b[j - 1]))
            if i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]: d[i][j] = min(d[i][j], d[i - 2][j - 2] + 1)
    return d[-1][-1]
for a, b in (("MARTHA", "MARHTA"), ("form", "from")): print(f"{a}/{b}: Levenshtein {lev(a, b)}, Damerau {osa(a, b)}")

# 4-5. Threshold on labelled pairs, and true matches that score below 0.3.
scored = sorted((sim(a.lower(), b.lower()), y, a, b) for a, b, y in PAIRS)
best = max(((t, sum((s >= t) == bool(y) for s, y, _, _ in scored)) for t in [x / 20 for x in range(21)]), key=lambda r: r[1])
print(f"\\nbest threshold {best[0]:.2f} classifies {best[1]}/{len(PAIRS)} pairs correctly")
for s, y, a, b in scored:
    if y and s < 0.3: print(f"  true match below 0.3: {s:.3f}  {a!r} / {b!r}")
`,
        out: `lev('kitten', 'sitting') = 3, similarity 0.5714
lev('John Smith', 'Smith, John') = 10, similarity 0.0909
lev('John Smith', 'Jon Smyth') = 2, similarity 0.8000

         l  a  w  n
     0  1  2  3  4
  f  1  1  2  3  4
  l  2  1  2  3  4
  a  3  2  1  2  3
  w  4  3  2  1  2
MARTHA/MARHTA: Levenshtein 2, Damerau 1
form/from: Levenshtein 2, Damerau 1

best threshold 0.85 classifies 20/30 pairs correctly
  true match below 0.3: 0.091  'John Smith' / 'Smith, John'
  true match below 0.3: 0.097  'IBM' / 'International Business Machines'`,
        notes: [
          { t: "p", text: "The two-row implementation reproduces the lesson's three values: 3 for kitten/sitting, 0.0909 similarity for the reordered name, and 0.8000 for the misspelt one. The printed matrix lets you check any cell by hand. For example, flaw/lawn ends at 2: delete the 'f', append the 'n'." },
          { t: "p", text: "Transposition matters for typing errors. MARTHA/MARHTA and form/from both cost 2 under Levenshtein and 1 under Damerau, because a swapped pair of neighbours is one keystroke error, not two." },
          { t: "p", text: "The best single threshold (0.85) classified only 20 of 30 pairs correctly. The two true matches that scored below 0.3 show why: 'Smith, John' is a reordering, and 'IBM' is an abbreviation. Neither is a typo, so no edit-distance threshold can rescue them. They need a different similarity family (lesson 8.3) or an alias table." },
          { t: "p", text: "The 30 labelled pairs stand in for 'your data'. They were written to include each failure family, so treat the accuracies as a demonstration of the method, not as a benchmark." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: duplicates missed because names were reordered",
      body: [
        { t: "p", text: "**Symptom.** A customer deduplication job missed most duplicates where names had been entered surname first." },
        { t: "p", text: "**Mechanism.** Edit distance compares characters in order, so 'Smith, John' and 'John Smith' scored as very different." },
        { t: "p", text: "**Fix.** Names are normalised and token-sorted before comparison, and a token-based similarity is combined with edit distance." }
      ] }
  ],

  takeaways: [
    "Fuzzy matching needs a score in [0,1] and a threshold; everything else is how to compute one or choose the other.",
    "Two families: edit distance compares characters in order and handles typos; set methods compare tokens and handle reordering.",
    "Choosing the wrong family cannot be fixed by tuning the threshold — the failure belongs to the other family.",
    "Levenshtein is the minimum insert/delete/substitute edits, computed by dynamic programming; kitten→sitting is 3.",
    "Two rows suffice instead of the full matrix — O(min(m,n)) memory, still O(m·n) time.",
    "That quadratic cost per pair is why blocking exists: a million records pairwise is 5e11 comparisons.",
    "Damerau adds transposition at cost 1, so 'teh'/'the' is 1 edit rather than Levenshtein's 2.",
    "Transpositions are among the most common human typing errors, so Damerau matches the real error distribution for typed data.",
    "Normalise by the longer string to get a similarity in [0,1] comparable across lengths.",
    "'John Smith'/'Smith, John' scores 0.0909 while 'John Smith'/'Jon Smyth' scores 0.8000 — reordering breaks edit distance completely."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why does 'John Smith' vs 'Smith, John' score only 0.0909?",
      options: ["The comma adds a lot of distance", "Reordering moves nearly every character", "The strings have different lengths", "The threshold is set wrongly"],
      answer: 1,
      why: "A misspelling moves two characters; a reordering moves almost all of them. No threshold fixes this, because the problem is that the family is wrong — this pair needs a set or vector method, which ignores order by construction." },
    { stem: "Why implement Levenshtein with two rows?",
      options: ["It is faster to run", "Each row needs only the last", "It handles transpositions", "It avoids any recursion"],
      answer: 1,
      why: "The recurrence looks only at the cell above, the cell to the left, and the diagonal — all within the current and previous rows. Time is unchanged, which is the cost that actually matters: comparing a million records pairwise is 5e11 comparisons, which is why blocking rather than a faster implementation is the answer at scale." },
    { stem: "What does Damerau-Levenshtein add, and when does it matter?",
      options: ["Case-insensitive comparison", "Adjacent swaps at cost 1", "Word-level edit operations", "A score normalised to 0–1"],
      answer: 1,
      why: "Levenshtein has no concept of a swap, so 'teh' to 'the' costs 2 substitutions; Damerau costs 1. For human-typed data that matches the real error distribution, and plain Levenshtein systematically over-penalises the most common mistake. For OCR data, where substitutions dominate, the distinction matters less." },
    { stem: "Why normalise edit distance by the longer string's length?",
      options: ["To make the distance symmetric", "To bound it and compare lengths", "To handle empty strings safely", "To speed up the computation"],
      answer: 1,
      why: "A raw distance of 2 means something very different on a 4-character string than on a 40-character one. Dividing by the maximum length gives a similarity you can threshold consistently across a dataset with varied field lengths, which a raw distance cannot support." }
  ] },

  interview: { title: "Interview", sub: "Edit distance", questions: [
    { level: "Core", q: "How does Levenshtein distance work?",
      strong: "Dynamic programming over a matrix where each cell is the best of three neighbours.",
      answer: [{ t: "p", text: "It's the minimum number of single-character insertions, deletions or substitutions to turn one string into another, computed by dynamic programming. Build a matrix where cell i,j is the distance between the first i characters of one string and the first j of the other. The first row and column are just 0, 1, 2 and so on, since turning a string into an empty one costs one delete per character. Then each interior cell is the minimum of three options: the cell above plus one for a delete, the cell to the left plus one for an insert, and the diagonal plus zero or one depending on whether the characters match. The bottom-right cell is the answer — kitten to sitting is 3, which you can verify by hand. In practice you don't build the whole matrix: each row only depends on the previous one, so two rows give O of min m n memory while time stays O of m times n. That time complexity is the thing that actually shapes system design, because comparing a million records pairwise is about 5 times 10 to the 11 comparisons, roughly 1.6 years at ten thousand per second. The answer isn't a faster implementation, it's blocking — not comparing most pairs at all." }] },
    { level: "Senior", q: "When is edit distance the wrong tool?",
      strong: "Whenever tokens can be reordered — it scores the same person at 0.09.",
      answer: [{ t: "p", text: "Whenever word order can vary, which in record matching is constantly. I measured this: 'John Smith' against 'Smith, John' — definitely the same person — scores 0.0909 on normalised edit similarity, while 'John Smith' against 'Jon Smyth' — possibly different people — scores 0.8000. The ordering is exactly backwards, and no threshold fixes it because the problem isn't calibration, it's that the metric compares characters in sequence. A misspelling moves two characters; a reordering moves nearly all of them, so edit distance sees a near-total rewrite. The same thing happens with company names — 'Acme Corp Ltd' against 'Ltd Acme Corp' scores 0.3846 — and that reordering is common in real corporate registries. So the rule I'd apply is: if the fields are single tokens or fixed-order strings, like a postcode or a product code, edit distance is right and handles the OCR and typing errors you actually get. If the fields are multi-token and order can vary — names, addresses, company names — you need a set or vector method, or better, several scores combined. The families fail on disjoint cases, so combining them is what production systems do." }] },
    { level: "Senior", q: "Levenshtein or Damerau-Levenshtein?",
      strong: "Damerau if the data is human-typed; the distinction is small but systematic.",
      answer: [{ t: "p", text: "It depends on where the errors come from. Damerau adds one operation — transposing two adjacent characters at cost 1 — and that specifically matches how people mistype. To plain Levenshtein, swapping two letters is two substitutions, because it has no concept of a swap, so 'teh' to 'the' costs 2 and 'Smtih' to 'Smith' costs 2. Damerau costs 1 for both. Since transposition is one of the commonest human typing errors, using plain Levenshtein systematically over-penalises exactly the mistake people make most, which pushes genuine matches below threshold. For OCR data the calculus changes — OCR errors are dominated by substitution, an l read as a 1 or an rn read as an m, so transposition is rarer and the distinction matters less. One implementation note worth knowing: almost every library implements optimal string alignment rather than true Damerau-Levenshtein. OSA forbids editing a substring more than once, which makes it not a true metric — it can violate the triangle inequality — but it's much simpler and the difference essentially never shows up on short fields like names. If you're using it as a metric in something that assumes metric properties, that's worth checking." }] }
  ] }
});
