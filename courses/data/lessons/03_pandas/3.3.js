/* ============================================================================
   LESSON 3.3 — dtypes, Memory and Categoricals
   ========================================================================= */
EC.receiveLesson({
  id: "3.3",

  lede: "**A million rows of ten distinct strings cost about 15 MB as pandas 3's default `str` dtype, 56 MB as `object`, and 1 MB as a categorical.** Which of the three you have decides the memory, the speed of every `.str` call and how missing values behave — and for `object` columns, `memory_usage()` reports only a fraction of the truth unless you pass `deep=True`.",

  objectives: [
    "Measure a frame's true memory use, including `object` columns that hide their strings",
    "Explain what pandas 3's `str` dtype stores, and what `object` dtype costs in memory and speed",
    "Convert to `category` and know when it makes things worse",
    "Choose between NumPy dtypes, nullable dtypes and Arrow-backed dtypes",
    "Apply a dtype schema at read time rather than converting afterwards"
  ],

  prerequisites: ["3.1", "1.1"],

  blocks: [

    { t: "h2", n: "01", text: "Measuring what a frame actually costs", id: "measure" },

    {"kind": "matrix", "title": "What memory_usage counts, by dtype", "caption": "An `object` column stores 8-byte pointers, and the default report counts only those — ignoring the 50-plus-byte string object each one leads to. pandas 3's `str` dtype keeps the characters in one Arrow buffer, so the shallow and deep figures agree. `deep=True` is the only number worth quoting either way.", "cols": ["Counts", "On a text column"], "rows": ["memory_usage()", "memory_usage(deep=True)", "object dtype", "str (pandas 3 default)", "category"], "cells": [[{"text": "the column's own buffers", "tone": "warn"}, "8 bytes per row for object"], [{"text": "the objects too", "tone": "good"}, "about 4x the shallow figure for object"], [{"text": "a pointer per row", "tone": "crit"}, "plus a heap object per value"], [{"text": "contiguous bytes", "tone": "good"}, "shallow = deep; no per-value object"], [{"text": "codes plus one copy each", "tone": "good"}, "falls with distinct values, not rows"]], "t": "diagram", "id": "dg-3_3-01-2"},









    { t: "p", text: "**pandas 3 stopped reading text as `object`.** A text column now gets the `str` dtype, which keeps every character in one contiguous Arrow buffer when pyarrow is installed (as it is in almost every data environment) and falls back to Python objects when it is not. `object` columns still appear — from `astype(object)`, from columns that mix types, from JSON and from older code — and for those **`df.memory_usage()` understates badly**: it counts the 8-byte pointer per row and ignores the strings the pointers lead to." },

    { t: "dl", items: [
      ["`str` dtype", "pandas 3's default for text. Characters in one Arrow buffer plus offsets, no Python object per value, missing values as `NaN`. `dtype=\"string\"` is the same storage with `pd.NA` as its missing value."],
      ["`object` dtype", "A column of pointers to Python objects. Each pointer is 8 bytes; each string is a separate heap object of 50+ bytes. pandas 2's default for text; in pandas 3, what you get for mixed types or on request."],
      ["`memory_usage(deep=True)`", "Follows the pointers and counts the referenced objects. The only figure worth quoting for a frame with text."],
      ["`category`", "Stores each distinct value once in a `categories` array, plus a small integer code per row. Memory falls with the number of distinct values, not the row count."],
      ["Cardinality", "The number of distinct values in a column. Low cardinality relative to row count is exactly the condition `category` exploits."],
      ["Nullable dtypes", "`Int64`, `boolean`, `Float64` — capital letters. They carry a separate mask, so an integer column can hold missing values without becoming float."],
      ["Arrow-backed dtypes", "`str`, `\"string[pyarrow]\"` and the `ArrowDtype` family. Variable-length storage with no per-value Python object, and string operations that run in C."]
    ]},

    { t: "viz",
      title: "One string column, three representations",
      caption: "Object dtype pays for a Python object per row. Categorical pays once per distinct value. The `str` dtype pays once per character, with no object at all. The figures are measured in the code below.",
      svg: `<svg viewBox="0 0 880 300" role="img" aria-label="Object dtype pointers to string objects, categorical codes plus a small category array, and Arrow contiguous bytes with offsets">
  <text x="30" y="26" class="s-label" style="fill:var(--crit)">object — 1,000,000 rows, 10 distinct values (pandas 2's default)</text>
  <g stroke-width="1.5">
    <rect x="30" y="38" width="44" height="26" style="fill:var(--crit);fill-opacity:.14;stroke:var(--crit)"/>
    <rect x="74" y="38" width="44" height="26" style="fill:var(--crit);fill-opacity:.14;stroke:var(--crit)"/>
    <rect x="118" y="38" width="44" height="26" style="fill:var(--crit);fill-opacity:.14;stroke:var(--crit)"/>
    <rect x="162" y="38" width="44" height="26" style="fill:var(--crit);fill-opacity:.14;stroke:var(--crit)"/>
  </g>
  <text x="212" y="56" class="s-sub" style="fill:var(--ink-3)">… 1M pointers, 8 MB</text>
  <g style="stroke:var(--crit);stroke-width:1.2">
    <line x1="52" y1="64" x2="80" y2="92" marker-end="url(#dt-c)"/>
    <line x1="96" y1="64" x2="180" y2="92" marker-end="url(#dt-c)"/>
    <line x1="140" y1="64" x2="280" y2="92" marker-end="url(#dt-c)"/>
    <line x1="184" y1="64" x2="380" y2="92" marker-end="url(#dt-c)"/>
  </g>
  <g stroke-width="1.5" style="fill:var(--crit);fill-opacity:.22;stroke:var(--crit)">
    <rect x="50" y="94" width="70" height="22" rx="3"/>
    <rect x="150" y="94" width="70" height="22" rx="3"/>
    <rect x="250" y="94" width="70" height="22" rx="3"/>
    <rect x="350" y="94" width="70" height="22" rx="3"/>
  </g>
  <text x="440" y="110" class="s-sub" style="fill:var(--crit)">1M str objects, ~48 MB — total ≈ 56 MB</text>

  <text x="30" y="160" class="s-label" style="fill:var(--good)">category</text>
  <g stroke-width="1.5">
    <rect x="30" y="172" width="24" height="22" style="fill:var(--good);fill-opacity:.28;stroke:var(--good)"/>
    <rect x="54" y="172" width="24" height="22" style="fill:var(--good);fill-opacity:.28;stroke:var(--good)"/>
    <rect x="78" y="172" width="24" height="22" style="fill:var(--good);fill-opacity:.28;stroke:var(--good)"/>
    <rect x="102" y="172" width="24" height="22" style="fill:var(--good);fill-opacity:.28;stroke:var(--good)"/>
  </g>
  <text x="136" y="188" class="s-sub" style="fill:var(--ink-3)">… 1M int8 codes, 1 MB</text>
  <g stroke-width="1.5" style="fill:var(--good);fill-opacity:.18;stroke:var(--good)">
    <rect x="430" y="172" width="60" height="22" rx="3"/>
    <rect x="492" y="172" width="60" height="22" rx="3"/>
    <rect x="554" y="172" width="60" height="22" rx="3"/>
  </g>
  <text x="626" y="188" class="s-sub" style="fill:var(--good)">10 strings, once — total ≈ 1 MB</text>

  <text x="30" y="240" class="s-label" style="fill:var(--accent)">str — the pandas 3 default (Arrow)</text>
  <rect x="30" y="252" width="320" height="24" style="fill:var(--accent);fill-opacity:.20;stroke:var(--accent);stroke-width:1.5"/>
  <text x="44" y="269" class="s-sub" style="fill:var(--ink-2)">northsouthnortheast… contiguous bytes + offsets</text>
  <text x="370" y="269" class="s-sub" style="fill:var(--accent)">no Python objects — ~15 MB, and .str runs in C</text>

  <defs><marker id="dt-c" markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto"><path d="M0 0 L7 3.5 L0 7 z" style="fill:var(--crit)"/></marker></defs>
</svg>`
    },

    { t: "code", lang: "python", title: "the real number, and where it goes (pandas 3.1)", code: `
import pandas as pd
import numpy as np

rng = np.random.default_rng(0)
n = 1_000_000

df = pd.DataFrame({
    "user_id": rng.integers(1, 500_000, n),
    "region": rng.choice(["north", "south", "east", "west",
                          "central", "northeast", "southwest",
                          "northwest", "southeast", "midlands"], n),
    "status": rng.choice(["active", "churned", "trial"], n),
    "amount": rng.normal(500, 200, n),
    "is_paid": rng.random(n) > 0.5,
})
print(df.dtypes.astype(str).to_dict())          # text arrives as pandas 3's str

# PER COLUMN, deep, is where the decisions get made:
print((df.memory_usage(deep=True) / 1e6).round(1).to_dict())

# THE SAME FRAME WITH object TEXT -- what pandas 2 produced, and what you
# still get from astype(object), mixed-type columns and older code:
legacy = df.astype({"region": object, "status": object})
print(f"object text : shallow {legacy.memory_usage().sum() / 1e6:.1f} MB,"
      f" deep {legacy.memory_usage(deep=True).sum() / 1e6:.1f} MB")
print(f"str text    : shallow {df.memory_usage().sum() / 1e6:.1f} MB,"
      f" deep {df.memory_usage(deep=True).sum() / 1e6:.1f} MB")

# CONVERTING THE OBVIOUS CANDIDATES:
small = df.astype({"region": "category", "status": "category", "amount": np.float32})
small["user_id"] = pd.to_numeric(small["user_id"], downcast="unsigned")
print(f"optimised   : {small.memory_usage(deep=True).sum() / 1e6:.1f} MB")

# WHAT THE CATEGORY ACTUALLY STORES:
c = small["region"]
print(len(c.cat.categories), "categories |", "codes:", c.cat.codes.dtype,
      c.cat.codes.head().tolist())

# THE CARDINALITY RULE, stated properly:
def category_worthwhile(s, threshold=0.5):
    """Categorical helps when distinct values are few relative to rows."""
    if not (pd.api.types.is_string_dtype(s) or s.dtype == object):
        return False, "not a text column"
    ratio = s.nunique() / len(s)
    if ratio > threshold:
        return False, f"{ratio:.0%} distinct -- category will not help"
    before = s.memory_usage(deep=True)
    after = s.astype("category").memory_usage(deep=True)
    return bool(after < before), f"{before/1e6:.1f} MB -> {after/1e6:.1f} MB"

print(category_worthwhile(df["region"]))
print(category_worthwhile(legacy["region"]))

# WHEN CATEGORY MAKES IT WORSE -- a genuinely unique column:
ids = pd.Series([f"order-{i}" for i in range(n)])
print(f"unique ids: str {ids.memory_usage(deep=True) / 1e6:.1f} MB ->"
      f" category {ids.astype('category').memory_usage(deep=True) / 1e6:.1f} MB")
`,
      out: `{'user_id': 'int64', 'region': 'str', 'status': 'str', 'amount': 'float64', 'is_paid': 'bool'}
{'Index': 0.0, 'user_id': 8.0, 'region': 14.9, 'status': 14.0, 'amount': 8.0, 'is_paid': 1.0}
object text : shallow 33.0 MB, deep 127.9 MB
str text    : shallow 45.9 MB, deep 45.9 MB
optimised   : 11.0 MB
10 categories | codes: int8 [3, 5, 9, 7, 6]
(True, '14.9 MB -> 1.0 MB')
(True, '55.9 MB -> 1.0 MB')
unique ids: str 19.9 MB -> category 24.0 MB`,
      hl: [16, 23, 30, 56],
      caption: "**As `object`, the two text columns occupy about four times what `memory_usage()` reports; as `str` the two figures agree and the whole frame is a third of the size.** Converting the repeated labels to `category` and downcasting the numbers takes the frame from 46 MB to 11 MB. The unique ids are the exception: as a category they grow, from 20 MB to 24 MB."
    },

    { t: "callout", kind: "trap", title: "Categorical on a unique column makes it larger", body: [
      { t: "p", text: "A column of one million distinct order IDs goes from 20 MB as `str` to 24 MB as a category, because the categories array holds every string *and* you add a 4-byte code per row." },
      { t: "p", text: "**Categorical is a compression scheme.** Like every compression scheme it has an expansion case, and a high-cardinality identifier is precisely it." },
      { t: "p", text: "**Check the ratio before converting**, or simply measure `memory_usage(deep=True)` before and after — the conversion is cheap enough to test and the answer is unambiguous." }
    ]},

    { t: "h2", n: "02", text: "The three string representations", id: "strings" },

    {"kind": "trace", "title": "The same 500,000 strings, three ways", "caption": "**`object` costs four times the memory of `str` and about seven times the time per `.str` call** — it holds pointers to Python strings, so every `.str` call is a Python loop. `str` stores contiguous bytes with offsets and runs in C. **Categorical wins on both counts here only because there are four distinct values**, and it would lose on high-cardinality text. The last row is the decision rule. Figures are from the code below.", "left": "dtype", "codeW": 190, "vars": ["memory", "str.upper()", "missing value"], "steps": [{"code": "object (pandas 2 default)", "state": ["27 MB", "~64 ms - a Python loop", "None or NaN, as given"], "tone": "crit"}, {"code": "str (pandas 3 default)", "state": ["6 MB", "~9 ms - vectorised in C", "NaN, consistently"], "changed": [0, 1, 2], "tone": "good"}, {"code": "category, 4 distinct values", "state": ["0.5 MB", "~5 ms - mapped over 4 values", "NaN, not a category"], "changed": [0, 1, 2], "tone": "violet"}, {"code": "so the default choice", "state": ["str for text", "category for repeated labels", "object only for mixed types"], "changed": [0, 1, 2], "tone": "accent"}], "t": "diagram", "id": "dg-3_3-02-1"},


    { t: "p", text: "pandas offers four ways to hold text, and pandas 3 finally made a good one the default. **The choice affects memory, speed and how missing values behave** — all three, not just one." },

    { t: "table",
      head: ["dtype", "Storage", "Missing value", "`.str` speed", "Use when"],
      rows: [
        ["`str` (pandas 3 default)", "Contiguous bytes + offsets (Arrow)", "`NaN`; comparisons with it are `False`", "Fast — vectorised in C", "**Any text column** — you get it without asking"],
        ["`string`", "The same storage", "`pd.NA`; comparisons with it are `<NA>`", "Fast — vectorised in C", "When \"unknown\" must stay unknown through comparisons"],
        ["`category`", "Codes + distinct values", "`NaN`, not a category", "Fast on the categories, then mapped", "Low cardinality, repeated values"],
        ["`object`", "Pointers to Python objects", "Whatever it was given: `None` or `NaN`", "Slow — a Python loop", "Genuinely mixed types, or code written for pandas 2"]
      ],
      caption: "**In pandas 2 `object` was the default for text; in pandas 3 it is `str`.** A frame that still has `object` text columns usually came from `astype(object)`, a JSON payload or older code, and converting them with `astype(\"str\")` is the quickest memory win available."
    },

    { t: "code", lang: "python", title: "three text dtypes, measured, and how each treats a missing value", code: `
import timeit
import numpy as np
import pandas as pd

rng = np.random.default_rng(1)
text = pd.Series(rng.choice(["alpha", "beta", "gamma", "delta"], 500_000))

reps = {"object": text.astype(object), "str": text, "category": text.astype("category")}
for name, s in reps.items():
    ms = min(timeit.repeat(lambda: s.str.upper(), number=3, repeat=3)) / 3 * 1000
    print(f"{name:9} {s.memory_usage(deep=True) / 1e6:5.1f} MB   str.upper() {ms:5.1f} ms")
# The categorical wins because .str on a categorical operates on the
# CATEGORIES and then remaps the codes -- four operations, not 500,000.

# MISSING VALUES: str uses NaN, "string" uses pd.NA, object keeps whatever it was given.
o = pd.Series(["a", None, "c"], dtype=object)
d = pd.Series(["a", None, "c"])                     # the pandas 3 default: str
s = pd.Series(["a", None, "c"], dtype="string")     # same storage, pd.NA semantics
print("missing value :", repr(o[1]), "|", repr(d[1]), "|", repr(s[1]))
print("== 'a'        :", (o == "a").tolist(), "|", (d == "a").tolist(), "|", (s == "a").tolist())
#
# str says "unknown is not equal to 'a'" (False), like NaN in a float
# column. "string" says "unknown" (<NA>), which is more honest.
# Indexing with a mask treats <NA> as False; an if-statement refuses:
print("s[s == 'a']   :", s[s == "a"].tolist())
try:
    if s[1] == "a":
        pass
except TypeError as e:
    print("if <NA>       :", e)

# NULLABLE INTEGERS -- the other half of the same story:
plain = pd.Series([1, 2, None])
nullable = pd.Series([1, 2, None], dtype="Int64")    # capital I
print(plain.dtype, plain[0], "|", nullable.dtype, nullable[0], nullable[2] is pd.NA)
#
# THE FLOAT CONVERSION IS NOT HARMLESS. float64 represents integers
# exactly only up to 2**53. An int64 ID above that loses precision:
print(int(pd.Series([9007199254740993, None])[0]), "vs",
      pd.Series([9007199254740993, None], dtype="Int64")[0])

# CONVERTING A WHOLE FRAME:
frame = pd.DataFrame({"n": [1, 2, None], "t": ["x", None, "z"], "b": [True, None, False]})
print(frame.dtypes.astype(str).to_dict())
print(frame.convert_dtypes().dtypes.astype(str).to_dict())
`,
      out: `object     26.9 MB   str.upper()  93.6 ms
str         6.4 MB   str.upper()  12.2 ms
category    0.5 MB   str.upper()   6.7 ms
missing value : None | nan | <NA>
== 'a'        : [True, False, False] | [True, False, False] | [True, <NA>, False]
s[s == 'a']   : ['a']
if <NA>       : boolean value of NA is ambiguous
float64 1.0 | Int64 1 True
9007199254740992 vs 9007199254740993
{'n': 'float64', 't': 'str', 'b': 'object'}
{'n': 'Int64', 't': 'string', 'b': 'boolean'}`,
      hl: [9, 17, 25, 34],
      caption: "**The default `str` and the opt-in `string` store text the same way and differ only in the missing value**: `str` answers `False` to \"is this unknown value equal to 'a'?\", `string` answers `<NA>`. Indexing with a mask treats `<NA>` as `False`; using `<NA>` in an `if` raises. A `None` in an integer column still turns it into `float64`, exact only up to 2⁵³."
    },

    { t: "h2", n: "03", text: "Categoricals beyond memory", id: "beyond" },

    {"kind": "matrix", "title": "What a categorical buys beyond memory", "caption": "The memory saving is the advertised benefit and the smaller one. The real wins are that a groupby can use the codes directly, that an order can be declared and then sorted on, and that an unexpected value **raises** instead of being silently accepted.", "cols": ["object dtype", "category"], "rows": ["memory, 1M rows / 5 values", "groupby", "sorting", "an unseen value"], "cells": [[{"text": "~60 MB", "tone": "crit"}, {"text": "~1 MB", "tone": "good"}], ["hashes every string", {"text": "groups on integer codes", "tone": "good"}], ["alphabetical only", {"text": "a declared order, so low < mid < high", "tone": "good"}], [{"text": "silently accepted", "tone": "crit"}, {"text": "becomes NaN — visible", "tone": "good"}]], "t": "diagram", "id": "dg-3_3-03-0"},















    { t: "p", text: "**Categorical is not only a memory optimisation — it carries an ordering and a fixed value set**, and both change how the rest of pandas treats the column." },

    { t: "code", lang: "python", title: "ordering, unused categories and the groupby surprise", code: `
sizes = pd.Series(["small", "large", "medium", "small"])

# UNORDERED BY DEFAULT -- comparisons raise, which is correct:
c = sizes.astype("category")
try:
    c < "medium"
except TypeError:
    print("Unordered Categoricals can only compare equality")

# ORDERED CATEGORICAL -- sorting and comparison follow YOUR order:
order = pd.CategoricalDtype(["small", "medium", "large"], ordered=True)
c = sizes.astype(order)

c.sort_values().tolist()      # ['small','small','medium','large']
(c < "large").tolist()        # [True, False, True, True]
c.max()                       # 'large'
#
# Without this, sorting is ALPHABETICAL: large, medium, small -- which
# is wrong in a way that looks fine on a chart axis.

# THE GROUPBY SURPRISE -- unused categories still appear:
df2 = pd.DataFrame({
    "size": pd.Series(["small", "small", "large"], dtype=order),
    "n": [1, 2, 3],
})
df2.groupby("size", observed=False)["n"].sum()      # opt in to empty groups
# small     3
# medium    0     <- NO ROWS, but the category exists
# large     3
#
df2.groupby("size", observed=True)["n"].sum()      # only what is present
#
# observed=False was the pandas 2.x default; pandas 3 defaults to
# observed=True. observed=False produces rows for combinations that
# never occurred. On TWO categorical keys this is
# a cartesian product: 100 x 100 categories gives 10,000 rows from a
# frame with 50. It is the most common cause of a groupby that
# unexpectedly explodes.

# FILTERING DOES NOT DROP CATEGORIES -- deliberately:
sub = df2[df2["size"] == "small"]
sub["size"].cat.categories                 # still all three
sub["size"].cat.remove_unused_categories() # explicit cleanup

# COMBINING CATEGORICALS WITH DIFFERENT CATEGORIES falls back:
a = pd.Series(["x", "y"], dtype="category")
b = pd.Series(["y", "z"], dtype="category")
pd.concat([a, b]).dtype       # str (object in pandas 2) -- no longer a category
#
# Give both the SAME dtype and it survives:
shared = pd.CategoricalDtype(["x", "y", "z"])
pd.concat([a.astype(shared), b.astype(shared)]).dtype     # category

# ADDING A VALUE THAT IS NOT A CATEGORY GIVES NaN, not an error:
s = pd.Series(["x", "y"], dtype="category")
s.iloc[0] = "z"               # TypeError in recent pandas
s = s.cat.add_categories(["z"])
s.iloc[0] = "z"               # now fine
#
# THIS IS A FEATURE: a fixed category set is a schema constraint, and
# it catches a typo that an object column would accept silently.
`,
      hl: [18, 31, 41, 55],
      caption: "**`observed=False` produces a row for every category combination, including ones that never occurred.** On two categorical keys that is a cartesian product, and the single most common cause of a `groupby` that explodes."
    },

    { t: "p", text: "Two converters for a frame that arrived as `object` everywhere — a JSON payload, a scraped table, a `read_csv` with `dtype=str`. **`infer_objects()`** looks at each object column and, where every value is already a Python int, float or bool, gives it the proper NumPy dtype; it never parses strings. **`convert_dtypes()`** goes further and chooses the nullable extension types — `Int64`, `string`, `boolean` — so a column of integers with a gap stays integer. Neither turns `\"12\"` into 12; that is `pd.to_numeric`." },

    { t: "h2", n: "04", text: "Practice", id: "practice" },

    { t: "exercise",
      kind: "Build",
      title: "A dtype optimiser that reports what it changed and why",
      difficulty: "core",
      minutes: 28,
      body: [
        { t: "p", text: "Write a utility that takes a frame straight from `read_csv` and returns an optimised copy plus a report. It has to be safe to run unattended in a pipeline, which means it must never change a value, only a representation." },
        { t: "p", text: "Then produce a dtype schema from the result, so subsequent loads can be typed at read time instead of converted afterwards." }
      ],
      requirements: [
        "Downcast integers and floats only where the round trip is exact.",
        "Convert text columns (`str` or `object`) to category only where it actually saves memory, and `object` text to `str` otherwise.",
        "Never convert a column whose values would change.",
        "Report per-column before and after, with the reason for each decision.",
        "Emit a `dtype=` dict usable by `read_csv`.",
        "Include tests, including one proving values are unchanged."
      ],
      hint: "A float column of whole numbers looks like an integer candidate. Think about what happens if it contains NaN, and what happens next month if it does not today.",
      solution: {
        lang: "python",
        title: "optimise_dtypes.py",
        code: `import pandas as pd
import numpy as np


# =========================================================================
# THE PRINCIPLE
# =========================================================================
#
# This function may change a column's REPRESENTATION. It must never
# change a VALUE. Every conversion is therefore checked by round trip
# rather than by reasoning about ranges, because the reasoning is
# where the mistakes live.


def _roundtrips(s, dtype):
    """True if converting to dtype and back preserves every value."""
    try:
        converted = s.astype(dtype)
    except (ValueError, TypeError, OverflowError):
        return False

    back = converted.astype(s.dtype)
    both_na = s.isna() & back.isna()
    equal = (s == back) | both_na
    return bool(equal.all())


def optimise(df, *, category_max_ratio=0.5, float32_ok=True,
             protect=()):
    """Return a memory-optimised copy plus a per-column report.

    protect  column names that must keep their dtype -- currency,
             identifiers, anything a downstream system parses strictly
    """
    out = df.copy()
    report = {}
    before_total = df.memory_usage(deep=True).sum()

    for col in df.columns:
        s = df[col]
        before = s.memory_usage(deep=True)

        if col in protect:
            report[col] = {"from": str(s.dtype), "to": str(s.dtype),
                           "saved": 0, "why": "protected by caller"}
            continue

        new, why = _choose(s, category_max_ratio, float32_ok)

        if new is None:
            report[col] = {"from": str(s.dtype), "to": str(s.dtype),
                           "saved": 0, "why": why}
            continue

        out[col] = s.astype(new)
        after = out[col].memory_usage(deep=True)

        # REFUSE A CONVERSION THAT DOES NOT PAY. Categorical on a
        # high-cardinality column is the case this catches.
        if after >= before:
            out[col] = s
            report[col] = {"from": str(s.dtype), "to": str(s.dtype),
                           "saved": 0,
                           "why": f"{why}, but it grew -- reverted"}
            continue

        report[col] = {
            "from": str(s.dtype),
            "to": str(new),
            "before_mb": round(before / 1e6, 3),
            "after_mb": round(after / 1e6, 3),
            "saved": int(before - after),
            "why": why,
        }

    after_total = out.memory_usage(deep=True).sum()
    summary = {
        "before_mb": round(before_total / 1e6, 2),
        "after_mb": round(after_total / 1e6, 2),
        "reduction": round(1 - after_total / before_total, 4),
        "columns": report,
    }
    return out, summary


def _choose(s, category_max_ratio, float32_ok):
    """Pick a dtype for one column, with the reason."""

    if s.isna().all():
        return None, "all missing -- nothing to infer from"

    # --- BOOLEAN ------------------------------------------------------
    if s.dtype == bool:
        return None, "already minimal"

    # --- INTEGER ------------------------------------------------------
    if pd.api.types.is_integer_dtype(s):
        for dt in ("int8", "int16", "int32", "int64"):
            if _roundtrips(s, dt):
                if np.dtype(dt).itemsize < s.dtype.itemsize:
                    return dt, f"range fits {dt}"
                return None, "already narrowest"
        return None, "needs full width"

    # --- FLOAT --------------------------------------------------------
    if pd.api.types.is_float_dtype(s):
        # A FLOAT COLUMN OF WHOLE NUMBERS IS *NOT* AN INTEGER COLUMN.
        # It is almost always a float column that read_csv widened
        # because of a NaN, or an integer column that will acquire a
        # NaN next month. Converting to int64 makes the next load
        # fail; converting to Int64 (nullable) is the safe version.
        if not s.isna().any() and (s % 1 == 0).all():
            for dt in ("Int8", "Int16", "Int32", "Int64"):
                if _roundtrips(s, dt):
                    return dt, f"whole numbers -- nullable {dt} keeps room for NA"

        if float32_ok and _roundtrips(s, "float32"):
            return "float32", "float32 round trip is exact"
        return None, "float64 precision is required"

    # --- TEXT: str (the pandas 3 default) or object -------------------
    if pd.api.types.is_string_dtype(s) or s.dtype == object:
        non_null = s.dropna()
        if not len(non_null):
            return None, "no values"

        if s.dtype == object and not non_null.map(type).eq(str).all():
            kinds = sorted({type(v).__name__ for v in non_null.head(100)})
            return None, f"mixed types {kinds} -- leave as object"

        ratio = s.nunique(dropna=True) / len(s)
        if ratio <= category_max_ratio:
            return "category", f"{ratio:.1%} distinct -- category compresses"
        if s.dtype == object:
            return "str", f"{ratio:.1%} distinct -- too varied for category; str beats object"
        return None, f"{ratio:.1%} distinct -- already str, the compact choice"

    return None, "no rule for this dtype"


# =========================================================================
# EMITTING A SCHEMA FOR read_csv
# =========================================================================

def schema_from(df):
    """A dtype= dict for read_csv, so the next load is typed as it is
    read instead of being converted afterwards.

    NOTE: read_csv cannot produce a 'category' with a FIXED category
    list this way -- it infers the categories from the file. If the
    category set is a contract, apply a CategoricalDtype after loading
    instead, so an unexpected value becomes NaN rather than a new
    silent category.
    """
    out = {}
    for col, dt in df.dtypes.items():
        out[col] = "category" if str(dt) == "category" else str(dt)
    return out


# =========================================================================
# USING IT
# =========================================================================

rng = np.random.default_rng(0)
n = 200_000
raw = pd.DataFrame({
    "order_id": np.arange(n),
    "customer": rng.integers(1, 5000, n),
    "region": rng.choice(["north", "south", "east", "west"], n),
    "sku": [f"sku-{i}" for i in range(n)],           # unique -- no category
    "quantity": rng.integers(1, 9, n).astype(float), # whole floats
    "price": rng.normal(50, 10, n),
    "total_paid": (rng.normal(50, 10, n) * 100).round() / 100,
})

opt, rep = optimise(raw, protect=("total_paid",))

rep["reduction"]                          # 0.3932 -- text was already str
rep["columns"]["region"]["to"]            # 'category'
rep["columns"]["sku"]["why"]              # '100.0% distinct -- already str, ...'
rep["columns"]["quantity"]["to"]          # 'Int8'
rep["columns"]["total_paid"]["why"]       # 'protected by caller'


# =========================================================================
# TESTS
# =========================================================================

def _fixture():
    return pd.DataFrame({
        "small_int": [1, 2, 3, 4],
        "big_int": [2**40, 1, 2, 3],
        "whole_float": [1.0, 2.0, 3.0, 4.0],
        "real_float": [1.5, 2.25, 3.125, 4.0],
        "precise": [0.1234567890123, 1.0, 2.0, 3.0],
        "low_card": ["a", "b", "a", "b"],
        "high_card": ["p", "q", "r", "s"],
        "mixed": [1, "two", 3.0, None],
    })


def test_no_value_changes():
    """The property that makes this safe to run unattended."""
    df = _fixture()
    opt, _ = optimise(df)

    for col in df.columns:
        original = df[col]
        new = opt[col].astype(original.dtype)
        both_na = original.isna() & new.isna()
        assert ((original == new) | both_na).all(), col


def test_small_int_is_downcast():
    opt, rep = optimise(_fixture())

    assert rep["columns"]["small_int"]["to"] == "int8"


def test_large_int_is_not_downcast():
    opt, rep = optimise(_fixture())

    assert opt["big_int"].dtype == np.int64


def test_whole_floats_become_nullable_not_plain_int():
    """Plain int would break the next load if a NaN ever appears."""
    opt, rep = optimise(_fixture())

    assert str(opt["whole_float"].dtype).startswith("Int")
    assert opt["whole_float"].isna().sum() == 0

    with_na = opt["whole_float"].copy()
    with_na.iloc[0] = pd.NA                # still works -- would not on int8
    assert with_na.isna().sum() == 1


def test_precision_sensitive_float_is_left_alone():
    opt, rep = optimise(_fixture())

    assert opt["precise"].dtype == np.float64
    assert "precision" in rep["columns"]["precise"]["why"]


def test_low_cardinality_becomes_category():
    opt, rep = optimise(_fixture())

    assert str(opt["low_card"].dtype) == "category"


def test_unique_column_is_not_made_a_category():
    """Categorical on unique values makes the column bigger."""
    df = pd.DataFrame({"id": [f"order-{i}" for i in range(50_000)]})
    opt, rep = optimise(df)

    assert str(opt["id"].dtype) != "category"
    assert opt["id"].memory_usage(deep=True) <= df["id"].memory_usage(deep=True)


def test_mixed_type_column_is_left_alone():
    opt, rep = optimise(_fixture())

    assert opt["mixed"].dtype == object
    assert "mixed types" in rep["columns"]["mixed"]["why"]


def test_protected_columns_are_untouched():
    df = _fixture()
    opt, rep = optimise(df, protect=("small_int",))

    assert opt["small_int"].dtype == df["small_int"].dtype
    assert rep["columns"]["small_int"]["why"] == "protected by caller"


def test_schema_round_trips():
    opt, _ = optimise(_fixture())
    schema = schema_from(opt)

    assert schema["low_card"] == "category"
    assert set(schema) == set(opt.columns)


def test_all_missing_column_is_safe():
    df = pd.DataFrame({"empty": [None, None, None]})
    opt, rep = optimise(df)

    assert "all missing" in rep["columns"]["empty"]["why"]`,
        notes: [
          { t: "p", text: "**Every conversion is verified by round trip, not by reasoning about ranges.** The reasoning is exactly where mistakes live — a range check that looks right for today's data is the mechanism behind silent integer overflow." },
          { t: "callout", kind: "insight", title: "A float column of whole numbers is not an integer column", body: [
            { t: "p", text: "It is almost always a column `read_csv` widened because of a single `NaN`, or one that will acquire a `NaN` next month. **Converting it to `int64` makes the next load fail**; converting to nullable `Int64` keeps the memory saving and the room for missing values." },
            { t: "p", text: "This is the difference between an optimiser that runs unattended for a year and one that breaks on the first month with an incomplete record." }
          ]},
          { t: "p", text: "**The optimiser reverts any conversion that did not pay.** Categorical on a high-cardinality column grows the data, and measuring after the fact is more reliable than predicting from a cardinality ratio alone." },
          { t: "p", text: "**`protect=` exists because some columns are not the optimiser's business.** Currency and identifiers have correctness requirements that no memory measurement can see, and a pipeline utility that cannot be told to leave a column alone will eventually be run on one it should have." },
          { t: "p", text: "**`read_csv` cannot pin a category's value set.** It infers the categories from the file, so an unexpected value silently becomes a new category — apply a `CategoricalDtype` after loading when the set is a contract, and it becomes `NaN` instead." },
          { t: "p", text: "**Mixed-type object columns are left alone and reported.** Guessing a dtype for a column that holds integers, strings and `None` would change values; naming the types found is more useful than a conversion nobody asked for." }
        ]
      }
    },

    { t: "callout", kind: "production", title: "In production", body: [
      { t: "p", text: "**Type at read time, not afterwards.** `read_csv(path, dtype=schema)` builds each column in its final dtype; converting after the fact means peak memory is the *unoptimised* size, which is precisely the number you were trying to avoid." },
      { t: "p", text: "**A dtype schema is a contract worth version-controlling.** It documents what each column is, fails loudly when the source changes shape, and makes the memory characteristics of a job predictable rather than emergent." },
      { t: "p", text: "**Measure with `deep=True` or do not quote the number.** With `object` text the shallow figure is routinely a quarter of the truth — 33 MB reported for a frame that occupies 128 MB in section 01 — and capacity planning built on it is planning for a different program." }
    ]},

    { t: "callout", kind: "scenario", title: "Incident: a notebook that ran out of memory on a 2 GB file",
      body: [
        { t: "p", text: "**Symptom.** Loading a 2 GB order-history CSV crashed a 32 GB machine." },
        { t: "p", text: "**Mechanism.** The job ran on pandas 2, where text columns load as `object` dtype — a separate Python string per row. Several of them had a handful of distinct values — status, country, channel — and the in-memory size was many times the file size, while `memory_usage()` without `deep=True` had reported a small number." },
        { t: "p", text: "**Fix.** Low-cardinality columns are read as `category` and free text as Arrow-backed strings (the default after the move to pandas 3), and memory is measured with `deep=True`. The same file now loads in under 3 GB." }
      ] }
  ],

  takeaways: [
    "**pandas 3 reads text as the `str` dtype**, Arrow-backed when pyarrow is installed; `object` text now comes from mixed types, `astype(object)` or older code.",
    "**`memory_usage()` counts 8 bytes per row for object columns and ignores the strings** — only `deep=True` gives the real figure.",
    "**A million rows of ten distinct strings costs about 15 MB as `str`, 56 MB as `object` and 1 MB as category.**",
    "**Categorical stores each distinct value once plus a small integer code per row**, so memory scales with cardinality rather than row count.",
    "**Categorical on a unique column makes it larger** — it is a compression scheme, and identifiers are its expansion case.",
    "**`str` and `string` share the same Arrow storage and differ in the missing value**: `NaN` compares `False`, `pd.NA` compares `<NA>`.",
    "**A `None` in an integer column silently converts it to `float64`**, which represents integers exactly only up to 2⁵³.",
    "**Nullable dtypes use capital letters** — `Int64`, `boolean`, `Float64` — and carry a mask so integers stay integers.",
    "**Indexing with a mask treats `<NA>` as `False`, but `if pd.NA:` raises** — the ambiguity surfaces only where a single answer is forced.",
    "**An unordered categorical refuses `<` comparisons**, and sorting an unordered one is alphabetical — which looks fine on a chart axis and is wrong.",
    "**`observed=False` in `groupby` produces rows for combinations that never occurred**, a cartesian product on two categorical keys.",
    "**Concatenating categoricals with different category sets falls back to plain text**, silently discarding the saving.",
    "**Type at read time with a `dtype=` schema** — converting afterwards means peak memory was the unoptimised size anyway."
  ],

  quiz: {
    title: "Knowledge check",
    questions: [
      {
        stem: "A frame with `object` text columns reports 33 MB from `memory_usage().sum()` but occupies 128 MB. Why?",
        options: ["pandas adds overhead to every frame", "Object columns count pointers, not strings", "The index is left out of the count", "Memory is fragmented by the allocator"],
        answer: 1,
        why: "`deep=True` follows the pointers and counts the referenced Python objects. On text-heavy frames the shallow figure is routinely a quarter of the truth, so capacity planning built on it is planning for a different program."
      },
      {
        stem: "Converting a column of one million distinct order IDs to `category` does what to memory?",
        options: ["Halves it, by deduplicating the IDs", "Increases it: every ID plus a code per row", "Leaves it unchanged, since IDs are distinct", "Reduces it by about 90%"],
        answer: 1,
        why: "Categorical compresses by storing each distinct value once, so it saves nothing when every value is distinct and costs an extra 4 bytes per row for the code. Measure `memory_usage(deep=True)` before and after rather than converting on principle."
      },
      {
        stem: "`pd.Series([1, 2, None])` has what dtype, and why does it matter?",
        options: ["int64, with None treated as 0", "float64, exact only up to 2⁵³", "object, holding Python ints and None", "Int64, the nullable integer type"],
        answer: 1,
        why: "NumPy integers cannot hold a missing value, so pandas widens to float. Snowflake and Twitter-style IDs exceed 2⁵³, and `9007199254740993` silently becomes `...992`. `dtype=\"Int64\"` — capital I — keeps them exact."
      },
      {
        stem: "A `groupby` on two categorical columns returns 10,000 rows from a 50-row frame. What happened?",
        options: ["The join duplicated some rows", "observed=False: every combination", "The categories were not ordered", "The index was never reset first"],
        answer: 1,
        why: "With 100 categories in each column that is a 100×100 cartesian product. `observed=True` restricts the result to combinations actually present — this is the most common cause of a groupby that unexpectedly explodes on categorical keys."
      }
    ]
  },

  interview: {
    title: "Interview lens",
    sub: "Answer out loud before opening",
    questions: [
      {
        level: "core",
        q: "A DataFrame is using far more memory than expected. How would you investigate?",
        strong: "Start with `memory_usage(deep=True)` per column — the default understates object columns badly, since it counts only the 8-byte pointer. Usually one or two text columns dominate. Check whether they are `object` (convert to `str`, pandas 3's Arrow-backed default) and what their cardinality is: low-cardinality text becomes `category` for a huge saving, and numeric columns downcast where the round trip is exact.",
        answer: [
          { t: "p", text: "Leading with the measurement rather than with the fix is the right order, and the `deep=True` detail is the specific thing being probed." },
          { t: "p", text: "Adding that you would type at read time rather than convert afterwards shows you know peak memory is the number that matters." }
        ]
      },
      {
        level: "advanced",
        q: "When does converting to `category` make things worse?",
        strong: "When cardinality is high relative to row count. It stores every distinct value once plus a code per row, so on a unique identifier column you keep all the strings and add 4 bytes per row on top. It also falls back to plain text when concatenating frames whose category sets differ, and `observed=False` in groupby produces a cartesian product over categories that never occurred.",
        answer: [
          { t: "p", text: "Naming three distinct failure modes rather than one shows you have used it at scale." },
          { t: "p", text: "The groupby explosion is the one people hit in production and rarely anticipate, so it lands well." }
        ]
      },
      {
        level: "advanced",
        q: "Why do nullable integer dtypes exist?",
        strong: "Because NumPy integers cannot represent missing values, so a single `None` widens the column to `float64`. That is fine for small numbers and wrong for large ones — `float64` is exact only up to 2⁵³, and many database ID sequences exceed it. `Int64` carries a separate mask, so the values stay integers and missingness is explicit as `pd.NA`.",
        answer: [
          { t: "p", text: "The 2⁵³ precision limit turns this from a tidiness preference into a correctness argument, which is what makes the answer memorable." },
          { t: "p", text: "Mentioning that `pd.NA` propagates through comparisons — and that indexing treats it as `False` while an `if` raises — shows you have actually used the dtype rather than read about it." }
        ]
      }
    ]
  }
});
