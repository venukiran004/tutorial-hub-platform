/* ============================================================================
   LESSON 8.5 — RapidFuzz and Entity Resolution
   Every scorer is run and broken: token_set_ratio gives 100 for "Smith" vs
   "Smith Smith Smith", partial_ratio gives 100 for "cat" vs "category".
   Blocking arithmetic computed at 5e11 pairs for 1M records
   (n83.py).
   ========================================================================= */
EC.receiveLesson({
  id: "8.5",

  lede: "**`token_set_ratio(\"Smith\", \"Smith Smith Smith\")` returns 100. `partial_ratio(\"cat\", \"category\")` returns 100.** Both scorers are behaving exactly as documented, and both answers are wrong for record matching. Every scorer in the library fixes one failure by introducing another, which makes choosing among them the real skill. This final lesson covers the library, the blocking arithmetic that makes matching possible at all, and how the pieces assemble into an entity-resolution system.",

  objectives: [
    "Choose among RapidFuzz's five scorers and predict each one's failure",
    "Compute why all-pairs comparison is impossible and what blocking costs",
    "Evaluate blocking keys as recall decisions made before any scoring",
    "Assemble a full entity-resolution pipeline",
    "Set thresholds from the asymmetric cost of the two error types"
  ],

  prerequisites: ["8.4", "8.1"],

  blocks: [

    { t: "h2", n: "01", text: "The library", id: "library" },

    {"kind": "trace", "title": "One pair, five scorers, 48.5 to 100.0", "caption": "**These are libraries, not algorithms — they wrap edit distance in ready-made scorers returning 0 to 100** — and the spread on one pair is the whole lesson: *“New York Mets”* against *“the Mets of New York”* scores anywhere from **48.5 to 100.0** depending on which function you call. **`token_set_ratio` gives 100.0 by comparing shared tokens against the leftovers, so the extra words cost nothing.** And **RapidFuzz is the modern replacement for FuzzyWuzzy: same API, C++ internals, 10–100× faster, MIT rather than GPL.**", "left": "scorer", "codeW": 170, "vars": ["score", "what it does"], "steps": [{"code": "ratio", "state": ["48.5", "edit similarity, whole string"], "tone": "crit"}, {"code": "partial_ratio", "state": ["76.2", "best substring of the longer"], "changed": [0, 1], "tone": "warn"}, {"code": "token_sort_ratio", "state": ["78.8", "sort words, then ratio"], "changed": [0, 1], "tone": "good"}, {"code": "token_set_ratio", "state": ["100.0", "shared tokens vs leftovers"], "changed": [0, 1], "tone": "violet"}, {"code": "WRatio", "state": ["85.5", "tries several, takes the best"], "changed": [0, 1], "tone": "accent"}], "t": "diagram", "id": "dg-8_5-01-0"},

    { t: "p", text: "FuzzyWuzzy and RapidFuzz are **libraries, not algorithms** — they wrap edit distance in ready-made scorers returning 0 to 100. RapidFuzz is the modern replacement: the same API, C++ internals, 10–100x faster, and MIT rather than GPL licensed. Use RapidFuzz in new work." },

    /* program:1 */ { t: "code", lang: "python", title: "Five scorers, one pair (executed)", code: `from rapidfuzz import fuzz
scorers = ["ratio", "partial_ratio", "token_sort_ratio", "token_set_ratio", "WRatio"]
for name in scorers: print(f"{name:17} {getattr(fuzz, name)('New York Mets', 'the Mets of New York'):5.1f}")`,
      out: `ratio              48.5
partial_ratio      76.2
token_sort_ratio   78.8
token_set_ratio   100.0
WRatio             85.5` } /* end program:1 */,

    { t: "table",
      head: ["Scorer", "What it does", "Fixes", "Introduces"],
      rows: [
        ["`ratio`", "Edit similarity over the whole string", "—", "Fails on any reordering"],
        ["`partial_ratio`", "Best score against any substring of the longer string", "Length mismatch", "A short substring scores 100"],
        ["`token_sort_ratio`", "Sorts words alphabetically, then `ratio`", "Reordering", "Still character-sensitive within words"],
        ["`token_set_ratio`", "Compares shared tokens against the leftovers", "Extra words", "Repetition becomes invisible"],
        ["`WRatio`", "Tries several and takes the best, with length penalties", "Most single failures", "Unpredictable which one fired"]
      ] },

    { t: "h2", n: "02", text: "Token sorting solves lesson 8.1's failure", id: "tokensort" },

    {"kind": "trace", "title": "Sorting makes both strings the same, so the score is exactly 100", "caption": "**`token_sort_ratio` sorts the words before comparing, so `\"New York Mets\"` and `\"Mets New York\"` both become `\"Mets New York\"`, and the score is exactly 100.** That solves 8.1's reordering failure completely for this pair. The plain `ratio` gives **61.5**, because it compares the characters in order.", "left": "scorer", "codeW": 170, "vars": ["score", "compares"], "steps": [{"code": "ratio", "state": ["61.5", "characters, in order"], "tone": "warn"}, {"code": "token_sort_ratio", "state": ["100.0", "sorted words"], "changed": [0, 1], "tone": "good"}, {"code": "both become", "state": ["'Mets New York'", "-"], "changed": [0, 1], "tone": "violet"}], "t": "diagram", "id": "dg-8_5-02-1"},

    /* program:2 */ { t: "code", lang: "python", title: "Sorting the words first (executed)", code: `a, b = "New York Mets", "Mets New York"
print(f"ratio {fuzz.ratio(a, b):.1f}   token_sort_ratio {fuzz.token_sort_ratio(a, b):.1f}   both become {' '.join(sorted(b.split()))!r}")`,
      out: `ratio 61.5   token_sort_ratio 100.0   both become 'Mets New York'` } /* end program:2 */,

    { t: "callout", kind: "warn", title: "The same function name, another library, another score",
      body: [{ t: "p", text: "Older code and tutorials use FuzzyWuzzy, whose `ratio` was built on Python's `difflib.SequenceMatcher`, a longest-matching-block algorithm. RapidFuzz's `ratio` uses **indel distance**, which is Levenshtein without substitutions. The two can give different numbers for the same input, so **a threshold tuned on one library will not transfer to the other unchanged**. Re-calibrate after switching libraries, exactly as you would after switching models." }] },

    /* program:3 */ { t: "code", lang: "python", title: "The reordered name, and its comma (executed)", code: `from rapidfuzz import utils
for name in scorers[:4]:
    f = getattr(fuzz, name)
    print(f"{name:17} {f('John Smith', 'Smith, John'):5.1f}   lower case, punctuation removed: {f('John Smith', 'Smith, John', processor=utils.default_process):5.1f}")`,
      out: `ratio              47.6   lower case, punctuation removed:  47.6
partial_ratio      66.7   lower case, punctuation removed:  66.7
token_sort_ratio   95.2   lower case, punctuation removed: 100.0
token_set_ratio    95.2   lower case, punctuation removed: 100.0` } /* end program:3 */,

    { t: "p", text: "Lesson 8.1 measured this pair at **0.0909** on normalised edit distance — effectively unmatchable. `token_sort_ratio` scores it **95**. The library has not invented anything; it sorts the tokens before comparing, which is the set-method insight from lesson 8.3 applied as a preprocessing step to an edit metric. That combination is why these scorers are the practical default." },

    { t: "h2", n: "03", text: "Breaking each scorer", id: "breaking" },

    {"kind": "trace", "title": "Two rows where a scorer returns 100 on strings that are not the same thing", "caption": "**`'Smith'` against `'Smith Smith Smith'` scores 100 on both `partial_ratio` and `token_set_ratio`** — the first because `'Smith'` is a perfect substring, the second because repetition becomes invisible once you take a set. And **`'cat'` against `'category'` scores 100 on `partial_ratio`.** Which is the general warning: **each scorer fixes one failure and introduces another, so `partial_ratio` on short fields will match any string that happens to be a prefix.**", "left": "pair", "codeW": 180, "vars": ["ratio", "partial", "tok_sort", "tok_set"], "steps": [{"code": "'John Smith' / 'Smith, John'", "state": ["48", "67", "95", "95"], "tone": "good"}, {"code": "'John Smith' / 'Jon Smyth'", "state": ["84", "78", "84", "84"], "changed": [0, 1, 2, 3], "tone": "good"}, {"code": "'Acme Ltd' / 'Acme Limited'", "state": ["80", "86", "80", "80"], "changed": [0, 1, 2, 3], "tone": "warn"}, {"code": "'Smith' / 'Smith Smith Smith'", "state": ["45", "100", "45", "100"], "changed": [0, 1, 2, 3], "tone": "crit"}, {"code": "'cat' / 'category'", "state": ["55", "100", "55", "55"], "changed": [0, 1, 2, 3], "tone": "crit"}], "t": "diagram", "id": "dg-8_5-03-2"},

    /* program:4 */ { t: "code", lang: "python", title: "Where each scorer breaks (executed)", code: `print(f"{'pair':28} " + "  ".join(f"{n:>16}" for n in scorers[:4]))
for a, b in (("John Smith", "Smith, John"), ("John Smith", "Jon Smyth"), ("Acme Ltd", "Acme Limited"), ("Smith", "Smith Smith Smith"), ("cat", "category")):
    print(f"{a + ' / ' + b:28} " + "  ".join(f"{getattr(fuzz, n)(a, b):16.0f}" for n in scorers[:4]))`,
      out: `pair                                    ratio     partial_ratio  token_sort_ratio   token_set_ratio
John Smith / Smith, John                   48                67                95                95
John Smith / Jon Smyth                     84                78                84                84
Acme Ltd / Acme Limited                    80                86                80                80
Smith / Smith Smith Smith                  45               100                45               100
cat / category                             55               100                55                55` } /* end program:4 */,

    { t: "callout", kind: "crit", title: "Two scorers return a perfect 100 on non-matches",
      body: [{ t: "p", text: "`token_set_ratio(\"Smith\", \"Smith Smith Smith\")` = **100**, because the *shared token set* is identical — a set cannot see repetition, so the strings are indistinguishable to it. `partial_ratio(\"cat\", \"category\")` = **100**, because `cat` appears exactly as a substring, and `partial_ratio` asks only whether the shorter string appears somewhere in the longer one. Both are documented behaviour and both are catastrophic in record matching: any short field will partial-match half your database, and any repeated token defeats the set scorer. **Choosing a scorer means choosing which false positives you will generate**, and `WRatio` — which picks the best of several — inherits every one of these failures while making it harder to know which fired." }] },

    { t: "h2", n: "04", text: "Why blocking is not optional", id: "blocking" },

    {"kind": "trace", "title": "A million records is 1.6 years of pairwise comparison", "caption": "**All pairs is `n(n−1)/2`, so 1,000 records is 50 seconds and 1,000,000 is 499,999,500,000 comparisons — 13,889 hours, or 1.6 years, at 10,000 pairs a second.** Which is why blocking is not an optimisation: **without it, matching is infeasible above about ten thousand records whatever your scorer costs.** And every blocking key trades recall for reduction: **exact first letter gives ~26× and misses a typo in the first character, while phonetic keys block `Smith` and `Smyth` together and are language-specific and noisy.**", "left": "records", "codeW": 140, "vars": ["all pairs", "at 10,000/sec"], "steps": [{"code": "1,000", "state": ["499,500", "50 seconds"], "tone": "good"}, {"code": "10,000", "state": ["49,995,000", "1.4 hours"], "changed": [0, 1], "tone": "warn"}, {"code": "100,000", "state": ["4,999,950,000", "139 hours"], "changed": [0, 1], "tone": "crit"}, {"code": "1,000,000", "state": ["499,999,500,000", "1.6 years"], "changed": [0, 1], "tone": "crit"}], "t": "diagram", "id": "dg-8_5-04-3"},

    /* program:5 */ { t: "code", lang: "python", title: "Comparing every pair (executed)", code: `for n in (1_000, 10_000, 100_000, 1_000_000):
    pairs = n * (n - 1) // 2; hours = pairs / 10_000 / 3600
    print(f"{n:9,} records: {pairs:15,} pairs, {hours * 60:11,.1f} minutes or {hours / 24:7,.1f} days at 10,000 pairs per second")`,
      out: `    1,000 records:         499,500 pairs,         0.8 minutes or     0.0 days at 10,000 pairs per second
   10,000 records:      49,995,000 pairs,        83.3 minutes or     0.1 days at 10,000 pairs per second
  100,000 records:   4,999,950,000 pairs,     8,333.2 minutes or     5.8 days at 10,000 pairs per second
1,000,000 records: 499,999,500,000 pairs,   833,332.5 minutes or   578.7 days at 10,000 pairs per second` } /* end program:5 */,

    { t: "callout", kind: "crit", title: "A million records is 5 × 10¹¹ pairs",
      body: [{ t: "p", text: "Pairwise comparison is `n(n−1)/2`, so ten times the records is a **hundred** times the work. At a million records that is nearly two years of continuous computation for one pass, and no amount of optimising the scorer changes the exponent. The only answer is to **not compare most pairs**: partition records into blocks and compare only within them. Blocking on the first letter alone cuts a million records from 5 × 10¹¹ pairs to about 1.9 × 10¹⁰ — a 26x reduction from one line of code, and real systems block on several keys and take the union." }] },

    { t: "table",
      head: ["Blocking key", "Strength", "What it misses"],
      rows: [
        ["Exact first letter", "Trivial, ~26x reduction", "A typo in the **first** character"],
        ["Sorted-token first letter", "Handles reordering", "Still misses a leading typo"],
        ["Phonetic (Soundex, Metaphone)", "Smith and Smyth block together", "Language-specific and noisy"],
        ["Character n-gram overlap", "Robust to typos anywhere", "More expensive to index"],
        ["Embedding ANN", "Semantic; handles abbreviations", "Needs a model, and is approximate"]
      ] },

    { t: "callout", kind: "crit", title: "A blocking key is a recall decision made before any scoring",
      body: [{ t: "p", text: "This is the most important idea in the module. **A pair that never lands in a common block can never be matched**, no matter how good your similarity function is. All the work in lessons 8.1 to 8.4 operates only on pairs that blocking has already selected, so the blocking key sets a hard ceiling on recall that no scorer can raise. It follows that blocking recall should be measured explicitly — take known duplicates and check what fraction share a block — and that you should use **several keys and union the candidates**, because each key's blind spot is different." }] },

    { t: "h2", n: "05", text: "The full pipeline", id: "pipeline" },

    { t: "diagram", kind: "flow", title: "Entity resolution, assembled", cols: 3,
      nodes: [
        { id: "n", text: "Normalise: lowercase, strip punctuation, expand suffixes", tone: "accent" },
        { id: "b", text: "Block on several keys, union the candidates", tone: "teal" },
        { id: "s", text: "Score each candidate pair with SEVERAL metrics", tone: "violet" },
        { id: "c", text: "Combine: weighted rule or trained classifier", tone: "violet" },
        { id: "t", text: "Threshold into match / review / reject", tone: "good" },
        { id: "g", text: "Cluster transitively into entities", tone: "good" }
      ],
      edges: [["n","b"],["b","s"],["s","c"],["c","t"],["t","g"]] },

    { t: "dl", items: [
      ["Normalise first", "Lessons 8.3 and 8.4 both found normalisation outperforming metric changes — punctuation cost 0.6667 of Jaccard, and legal suffixes inverted a TF-IDF ranking entirely."],
      ["Block on several keys", "Each key has a different blind spot; the union recovers pairs any single key would drop."],
      ["Score with several metrics", "Lesson 8.3 showed the families fail on disjoint cases — 0.8000 against 0.0000 on typos, 0.0909 against 0.3333 on reordering."],
      ["Three outcomes, not two", "Auto-match above a high threshold, reject below a low one, and route the band between to human review."],
      ["Cluster carefully", "If A matches B and B matches C, is A the same as C? Transitive closure merges aggressively and one bad link can collapse two large entities into one."]
    ] },

    { t: "callout", kind: "tradeoff", title: "The two errors are not equally expensive",
      body: [{ t: "p", text: "A **false negative** leaves a duplicate record: annoying, correctable later, and often invisible. A **false positive** merges two real people: it exposes one person's data to another, corrupts both histories, and is far harder to undo than to prevent — the merged record has no record of what it used to be unless you designed for that. So thresholds should be conservative, merges should be reversible by storing provenance on every link, and the review band exists precisely because the middle of the distribution is where both errors live. Report precision and recall separately, never accuracy, because the class imbalance is extreme and accuracy is entirely dominated by the non-matches." }] },

    { t: "h2", n: "06", text: "Choosing, in one table", id: "choosing" },

    {"kind": "trace", "title": "Seven situations, and the last row applies to all of them", "caption": "Read it as the index to the module. **Single-token fields with typos take Levenshtein; personal names take Jaro-Winkler; multi-token fields with varying order take `token_sort_ratio` or Jaccard; typos *and* reordering together take character n-grams** — which is 8.3's measurement, where n-grams were the only representation to score every pair sensibly. **And the last row is not a choice: block first, then any of the above**, because §04 priced the alternative at 1.6 years.", "left": "situation", "codeW": 190, "vars": ["use"], "steps": [{"code": "single-token fields, typos, OCR", "state": ["Levenshtein or Damerau (8.1)"], "tone": "good"}, {"code": "personal names", "state": ["Jaro-Winkler (8.2)"], "changed": [0], "tone": "good"}, {"code": "multi-token, order varies", "state": ["token_sort_ratio, or Jaccard (8.3)"], "changed": [0], "tone": "good"}, {"code": "typos AND reordering", "state": ["character n-grams (8.3)"], "changed": [0], "tone": "violet"}, {"code": "names with boilerplate", "state": ["TF-IDF over n-grams, suffixes stripped (8.4)"], "changed": [0], "tone": "good"}, {"code": "anything at scale", "state": ["block first, then any of the above"], "changed": [0], "tone": "crit"}], "t": "diagram", "id": "dg-8_5-06-4"},

    { t: "table",
      head: ["Situation", "Use"],
      rows: [
        ["Single-token fields, typos and OCR", "Levenshtein or Damerau (8.1)"],
        ["Personal names", "Jaro-Winkler (8.2)"],
        ["Multi-token fields, order varies", "`token_sort_ratio`, or Jaccard (8.3)"],
        ["Typos *and* reordering together", "Character n-grams (8.3)"],
        ["Names with common boilerplate", "TF-IDF over n-grams, after stripping suffixes (8.4)"],
        ["No shared characters at all", "Alias table first; embeddings for the long tail (8.4)"],
        ["Anything at scale", "Block first, then any of the above (8.5)"]
      ] },

    { t: "code", lang: "python", title: "The library, with the two arguments that change the cost",
      code: "from rapidfuzz import fuzz, process, utils\n\nteams = [\"New York Mets\", \"New York Yankees\", \"Boston Red Sox\", \"Chicago Cubs\"]\nprint(process.extractOne(\"the mets of new york\", teams,\n                         scorer=fuzz.token_set_ratio,\n                         processor=utils.default_process,\n                         score_cutoff=80))\n\n# the whole matrix of scores at once, on all cores; scores below the cutoff become 0\nqueries = [\"NY Mets\", \"Yankees New York\", \"red sox boston\"]\nprint(process.cdist(queries, teams, scorer=fuzz.token_sort_ratio,\n                    processor=utils.default_process, score_cutoff=60, workers=-1).round(0))", out: `('New York Mets', 100.0, 0)
[[ 70.   0.   0.   0.]
 [ 62. 100.   0.   0.]
 [  0.   0. 100.   0.]]`,
      caption: "`score_cutoff` abandons a comparison that cannot reach the threshold; `workers=-1` uses every core." },
    { t: "p", text: "Both arguments attack §04’s arithmetic rather than the algorithm. **`score_cutoff` lets the distance computation stop as soon as the best achievable score falls below the threshold**, which on dissimilar pairs — most pairs — is most of the work avoided. **`process.cdist` with `workers=-1` computes the whole matrix across cores**, and `utils.default_process` is the normalisation step applied consistently to both sides: **lowercase, strip non-alphanumerics, collapse whitespace** — which is 8.4’s normalisation argument as a default rather than a decision." },
    { t: "callout", kind: "trap", title: "Relying on one scorer",
      body: [
        { t: "p", text: "Each RapidFuzz scorer fixes one failure and introduces another: token_set_ratio scores 'Smith' against 'Smith Smith Smith' at 100, partial_ratio scores 'cat' against 'category' at 100." },
        { t: "p", text: "Combine scorers with blocking and thresholds chosen on labelled pairs, and route borderline cases to review." }
      ] },

    { t: "exercise", kind: "Challenge", title: "Build the system", difficulty: "stretch", minutes: 45,
      requirements: [
        "Run all five scorers on 20 pairs from your data and find one where each is wrong.",
        "Compute all-pairs comparisons for your record count and decide whether blocking is optional.",
        "Take known duplicates and measure what fraction share a block under each candidate key.",
        "Combine three similarity scores into one decision and compare it against the best single score.",
        "Find a transitive chain in your data where A matches B and B matches C but A and C are different entities."
      ],
      hint: "Measure blocking by recall: the fraction of known duplicates whose two records fall into the same block. A pair that is split by blocking is never compared, so no scorer can recover it.",
      solution: {
        lang: "python", title: "build_system.py",
        code: `import itertools
from rapidfuzz import fuzz
from rapidfuzz.distance import JaroWinkler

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

SCORERS = {"ratio": fuzz.ratio, "partial_ratio": fuzz.partial_ratio, "token_sort_ratio": fuzz.token_sort_ratio,
           "token_set_ratio": fuzz.token_set_ratio, "WRatio": fuzz.WRatio}

# 1. Each scorer's worst mistake at a threshold of 85.
for name, f in SCORERS.items():
    errs = [(abs(f(a.lower(), b.lower()) - (100 if y else 0)), f(a.lower(), b.lower()), a, b, y) for a, b, y in PAIRS
            if (f(a.lower(), b.lower()) >= 85) != bool(y)]
    acc = 1 - len(errs) / len(PAIRS)
    worst = max(errs) if errs else None
    print(f"{name:17} accuracy {acc:.2f}" + (f"  worst: {worst[2]!r}/{worst[3]!r} scored {worst[1]:.0f}, truth {'match' if worst[4] else 'different'}" if worst else ""))

# 2. All-pairs comparisons.
for n in (10_000, 1_000_000, 10_000_000):
    pairs = n * (n - 1) // 2
    secs = pairs / 1e6
    print(f"{n:>10,} records: {pairs:.2e} pairs; at 1 µs each " + (f"{secs:,.0f} seconds" if secs < 3600 else f"{secs / 3600:,.0f} hours"))

# 3. Blocking keys: what share of true duplicates land in the same block?
keys = {"first letter": lambda s: s.lower()[:1], "first 3 letters": lambda s: s.lower()[:3],
        "last word": lambda s: s.lower().replace(",", "").split()[-1], "sorted first token": lambda s: sorted(s.lower().replace(",", "").split())[0]}
dups = [(a, b) for a, b, y in PAIRS if y]
for k, f in keys.items(): print(f"block on {k:18}: {sum(f(a) == f(b) for a, b in dups)}/{len(dups)} duplicates share a block")

# 4. Combining three scores.
def combo(a, b): return (fuzz.token_sort_ratio(a, b) + 100 * JaroWinkler.similarity(a, b) + fuzz.token_set_ratio(a, b)) / 3
for name, f in (("token_sort_ratio", fuzz.token_sort_ratio), ("combined", combo)):
    best = max((sum((f(a.lower(), b.lower()) >= t) == bool(y) for a, b, y in PAIRS), t) for t in range(50, 100))
    print(f"{name:16} best accuracy {best[0]}/{len(PAIRS)} at threshold {best[1]}")

# 5. A transitive chain.
chain = ["Mark Johnson", "Mark Jonson", "Mack Jonson"]
for a, b in itertools.combinations(chain, 2): print(f"  {a!r} ~ {b!r}: {fuzz.ratio(a, b):.0f}")
`,
        out: `ratio             accuracy 0.53  worst: 'United Foods'/'United Woods' scored 92, truth different
partial_ratio     accuracy 0.53  worst: 'Chris Evans'/'Chris Evans Jr' scored 100, truth different
token_sort_ratio  accuracy 0.53  worst: 'North Bank'/'Bank North' scored 100, truth different
token_set_ratio   accuracy 0.60  worst: 'North Bank'/'Bank North' scored 100, truth different
WRatio            accuracy 0.57  worst: 'North Bank'/'Bank North' scored 95, truth different
    10,000 records: 5.00e+07 pairs; at 1 µs each 50 seconds
 1,000,000 records: 5.00e+11 pairs; at 1 µs each 139 hours
10,000,000 records: 5.00e+13 pairs; at 1 µs each 13,889 hours
block on first letter      : 9/15 duplicates share a block
block on first 3 letters   : 7/15 duplicates share a block
block on last word         : 6/15 duplicates share a block
block on sorted first token: 3/15 duplicates share a block
token_sort_ratio best accuracy 19/30 at threshold 94
combined         best accuracy 18/30 at threshold 95
  'Mark Johnson' ~ 'Mark Jonson': 96
  'Mark Johnson' ~ 'Mack Jonson': 87
  'Mark Jonson' ~ 'Mack Jonson': 91`,
        notes: [
          { t: "p", text: "Every RapidFuzz scorer was wrong somewhere at a threshold of 85, with accuracy between 0.53 and 0.60. Each one's worst error matches its design: `ratio` accepted 'United Foods'/'United Woods' at 92, `partial_ratio` gave 'Chris Evans'/'Chris Evans Jr' 100, and the token scorers rated 'North Bank'/'Bank North' 95–100. Choosing a scorer means choosing which false positives you can live with." },
          { t: "p", text: "All-pairs comparison is fine at 10,000 records (50 seconds at 1 µs per pair) and impossible at a million (139 hours). Blocking is mandatory at that scale, and its recall is the ceiling on everything after it. Blocking on the first letter kept only 9 of 15 known duplicates together. Keys that look sensible, such as the last word, did worse (6 of 15), because reorderings and abbreviations change exactly those positions. Use several blocking keys and take the union." },
          { t: "p", text: "Averaging three scores did not beat the best single scorer (18 against 19 correct of 30). Averages blur the one scorer that is right about a given pair. A learned combination on labelled pairs, or rules that route each pair type to the right scorer, is the usual fix. 'Mark Johnson' ~ 'Mark Jonson' (96) and 'Mark Jonson' ~ 'Mack Jonson' (91) both pass a 90 threshold, yet the two ends of the chain score 87. Clustering by transitive closure would merge all three, so cluster with a rule that checks every member against every other." },
          { t: "p", text: "The 30 labelled pairs stand in for 'your data'. They were written to include each failure family, so treat the accuracies as a demonstration of the method, not as a benchmark." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: token_set_ratio matched a name to a list",
      body: [
        { t: "p", text: "**Symptom.** An entity-resolution job matched 'Smith' with 'Smith Smith Smith', and 'cat' with 'category'." },
        { t: "p", text: "**Mechanism.** token_set_ratio and partial_ratio each fix one failure and introduce another; used alone they return 100 for these pairs." },
        { t: "p", text: "**Fix.** Several scorers are combined with blocking and thresholds chosen on labelled pairs, and borderline matches go to review." }
      ] }
  ],

  takeaways: [
    "RapidFuzz replaces FuzzyWuzzy: same API, C++ internals, 10-100x faster, MIT rather than GPL licensed.",
    "Each scorer fixes one failure and introduces another — choosing one is choosing which false positives you will generate.",
    "`token_sort_ratio` scores the reordered name pair at 95 where lesson 8.1's edit similarity gave 0.0909.",
    "RapidFuzz's `ratio` uses indel distance and FuzzyWuzzy's used difflib, so thresholds do not transfer between the two libraries.",
    "`token_set_ratio('Smith', 'Smith Smith Smith')` = 100, because a set cannot see repetition.",
    "`partial_ratio('cat', 'category')` = 100, because any short string contained in a long one matches perfectly.",
    "A million records is 499,999,500,000 pairs — about 1.6 years at 10,000 comparisons per second.",
    "Blocking on the first letter alone gives a 26x reduction; real systems block on several keys and union.",
    "A blocking key is a recall decision made before any scoring — a pair not sharing a block can never be matched, whatever the scorer.",
    "False positives merge two real people and are much harder to undo than false negatives, so thresholds should be conservative with a human review band."
  ],

  quiz: { title: "Check yourself", questions: [
    { stem: "Why does token_set_ratio('Smith', 'Smith Smith Smith') return 100?",
      options: ["A bug in RapidFuzz's scorer", "Sets cannot represent repetition", "Both strings were lowercased", "The threshold was misapplied"],
      answer: 1,
      why: "It is documented behaviour and catastrophic for record matching, because any repeated token defeats the scorer. Similarly partial_ratio('cat','category') returns 100 because 'cat' is a substring. Choosing a scorer means choosing which false positives you accept, and WRatio inherits all of them while obscuring which fired." },
    { stem: "Why is blocking mandatory rather than an optimisation?",
      options: ["It improves match accuracy", "All pairs is ~5e11 comparisons", "It reduces false positives", "The libraries require it"],
      answer: 1,
      why: "Ten times the records is a hundred times the work, and no scorer optimisation changes the exponent. The only answer is to not compare most pairs. Blocking on the first letter alone cuts a million records by roughly 26x, from one line of code." },
    { stem: "What does choosing a blocking key actually decide?",
      options: ["Computational cost only", "The ceiling on recall", "Which similarity metric to use", "The decision threshold"],
      answer: 1,
      why: "All the scoring work operates only on pairs blocking has already selected. That makes the blocking key a recall decision taken before any similarity is computed, so blocking recall should be measured explicitly against known duplicates, and several keys should be used with their candidates unioned." },
    { stem: "Why should an entity-resolution system have three outcomes rather than two?",
      options: ["To improve the pipeline's throughput", "False merges cost more; humans review", "To simplify choosing one threshold", "To handle records with missing data"],
      answer: 1,
      why: "A false negative leaves a correctable duplicate. A false positive exposes one person's data to another and corrupts both histories, often irreversibly unless provenance was stored. Auto-match above a high threshold, reject below a low one, and review between — and report precision and recall separately, since accuracy is dominated by the non-matches." }
  ] },

  interview: { title: "Interview", sub: "Entity resolution", questions: [
    { level: "Core", q: "How would you deduplicate a million customer records?",
      strong: "Normalise, block on several keys, score with several metrics, threshold with a review band.",
      answer: [{ t: "p", text: "Five stages. Normalise first — lowercase, strip punctuation, standardise abbreviations and legal suffixes — because that's where most of the easy gain is. I measured 'Smith, John' scoring 0.3333 against 'John Smith' purely because of a trailing comma, and a TF-IDF matcher ranking a different company above an abbreviation of the same one purely because of shared boilerplate. Then block, which is mandatory rather than an optimisation: a million records is about 500 billion pairs, roughly 1.6 years at ten thousand comparisons per second. Blocking partitions records so you only compare within blocks, and I'd use several keys — a sorted-token prefix, a phonetic key so Smith and Smyth block together, character n-gram overlap — and union the candidates, because each key has a different blind spot. Then score each candidate pair with several metrics, not one, because the families fail on disjoint cases: on a typo pair edit distance gave 0.80 and word Jaccard gave 0.00, and on a reordered pair those flipped to 0.09 and 0.33. Then combine the scores, with a weighted rule or a trained classifier. Then threshold into three outcomes — auto-match, reject, and a review band for the middle — and finally cluster, carefully, because transitive closure can merge two large entities through one bad link." }] },
    { level: "Senior", q: "Which RapidFuzz scorer would you use?",
      strong: "Several — each fixes one failure and introduces another, and two return 100 on clear non-matches.",
      answer: [{ t: "p", text: "I'd use more than one, because each scorer fixes a specific failure by introducing a different one, and I can name the failures. `ratio` is plain edit similarity and collapses on any reordering. `token_sort_ratio` sorts the words first, which fixes that — it scored a reordered name pair at 95 where raw edit similarity gave 0.09 — but it's still character-sensitive within words. `token_set_ratio` compares shared tokens against leftovers so extra words barely hurt, and it returns 100 for 'Smith' against 'Smith Smith Smith', because a set cannot see repetition. `partial_ratio` matches a short string against any substring, and returns 100 for 'cat' against 'category', so any short field will partial-match half your database. `WRatio` tries several and takes the best, which means it inherits every one of those failures while making it harder to know which one fired — I'd avoid it when I need to explain a decision. So my approach is to compute three or four and combine them, either with weighted rules or by feeding them as features to a classifier trained on labelled pairs. One migration note: `ratio` gave me 61.5 where older FuzzyWuzzy examples show around 54, because RapidFuzz uses indel distance while FuzzyWuzzy used difflib's algorithm. Thresholds don't transfer between the libraries — recalibrate after switching." }] },
    { level: "Senior", q: "How do you evaluate an entity-resolution system?",
      strong: "Precision and recall separately, and blocking recall separately from scoring.",
      answer: [{ t: "p", text: "Never on accuracy, because the class imbalance is extreme — the overwhelming majority of pairs are non-matches, so a system that matches nothing scores near-perfect accuracy. Precision and recall reported separately, and ideally the full precision-recall curve so the threshold choice is visible. The part people miss is measuring blocking recall separately from scoring. A pair that never lands in a common block can never be matched regardless of how good your similarity function is, so blocking sets a hard ceiling on recall that no scorer can raise. I'd take a labelled set of known duplicates and measure what fraction share a block under each candidate key — that number is your maximum achievable recall, and if it's 80% then a perfect scorer still gives you 80%. Teams routinely tune scorers while a weak blocking key caps them, which is the same shape of error as tuning a reader while a weak retriever caps a QA system. I'd also weight the evaluation by the asymmetric cost: a false negative leaves a duplicate record, correctable later, while a false positive merges two real people, exposes one person's data to another and corrupts both histories in a way that's often irreversible. So I'd report precision at high-recall operating points and separately the precision in the auto-merge band, since that's where errors are unrecoverable, and I'd make sure every merge stores provenance so it can be undone." }] }
  ] }
});
