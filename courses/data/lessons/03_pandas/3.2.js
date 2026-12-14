/* ============================================================================
   LESSON 3.2 — Selection: loc, iloc and the Traps
   ========================================================================= */
EC.receiveLesson({
  id: "3.2",

  lede: "**Since pandas 3.0, copy-on-write is always on: a chained write never reaches the original frame, and a write to a filtered subset changes only the subset — usually with no warning at all.** Knowing exactly which object each write lands in is what makes pandas selection stop being a matter of trial and error.",

  objectives: [
    "Choose between `.loc`, `.iloc` and `[]` for a given task",
    "Explain why `.loc` slices are inclusive and `.iloc` slices are not",
    "Describe what chained indexing does, and why under copy-on-write it never changes the original",
    "Read `ChainedAssignmentError` as a specific diagnosis, and spot the silent writes that raise nothing",
    "Write selection code that behaves the same on pandas 2 and pandas 3"
  ],

  prerequisites: ["3.1"],

  blocks: [

    { t: "h2", n: "01", text: "Three ways to select, and what each means", id: "three" },

    {"kind": "matrix", "title": "Three selectors, and what each one takes", "caption": "`.loc` and `.iloc` each do one thing. `[]` reads best and behaves least predictably, because what it returns depends on what you put inside it. The slice row is the one that bites: `.loc[2:5]` includes 5 and `.iloc[2:5]` does not.", "cols": ["Indexes by", "A slice"], "rows": [".loc[rows, cols]", ".iloc[rows, cols]", "df['col']", "df[2:5]", "df[mask]", "df[['a','b']]"], "cells": [[{"text": "labels", "tone": "good"}, {"text": "includes the endpoint", "tone": "warn"}], [{"text": "positions", "tone": "good"}, {"text": "excludes it, like Python", "tone": "good"}], [{"text": "selects a column", "tone": "accent"}, "a string means columns"], [{"text": "selects rows", "tone": "accent"}, "a slice means rows"], [{"text": "selects rows", "tone": "accent"}, "a mask means rows"], [{"text": "selects columns", "tone": "accent"}, "a list means columns"]], "t": "diagram", "id": "dg-3_2-01-0"},





    { t: "p", text: "pandas offers `[]`, `.loc` and `.iloc`, and they do overlapping but different things. **`[]` is context-dependent, which is why it reads well and behaves inconsistently.**" },

    { t: "dl", items: [
      ["`.loc[rows, cols]`", "Label-based. Takes index labels, column names, boolean masks, or callables. Slices are **inclusive of the endpoint**."],
      ["`.iloc[rows, cols]`", "Position-based. Takes integers and integer slices only. Slices are **exclusive of the endpoint**, like Python."],
      ["`df[...]`", "Context-dependent: a string selects a **column**, a slice selects **rows**, a boolean mask selects **rows**, a list selects **columns**."],
      ["`.at` / `.iat`", "Single-value access by label and by position. Faster than `.loc` / `.iloc` for one scalar, and useless for anything else."],
      ["Chained indexing", "Two consecutive `[]` operations — `df[\"col\"][3]` or `df[mask][\"col\"]`. Since pandas 3.0 the first one always behaves as a copy, so writing through the second never changes the original."]
    ]},

    { t: "code", lang: "python", title: "the selectors, side by side", code: `
import pandas as pd
import numpy as np

df = pd.DataFrame({
    "sales": [10, 20, 30, 40],
    "region": ["n", "s", "n", "e"],
    "margin": [0.1, 0.2, 0.3, 0.4],
}, index=["w", "x", "y", "z"])

# [] IS CONTEXT-DEPENDENT -- read it carefully every time:
df["sales"]                   # a COLUMN (Series)
df[["sales", "margin"]]       # COLUMNS (DataFrame)
df["w":"y"]                   # ROWS by label -- inclusive
df[0:2]                       # ROWS by position -- exclusive
df[df.sales > 15]             # ROWS by mask
#
# Five different behaviours from one operator. This is why explicit
# .loc and .iloc are preferred in code that others will read.

# .loc IS LABEL-BASED and INCLUSIVE:
df.loc["x"]                   # one row as a Series
df.loc["w":"y"]               # THREE rows -- w, x AND y
df.loc["w":"y", "sales"]      # rows and one column
df.loc[df.sales > 15, "margin"]        # mask plus column
df.loc[:, ["sales", "margin"]]         # all rows, two columns

# .iloc IS POSITION-BASED and EXCLUSIVE:
df.iloc[1]                    # second row
df.iloc[0:3]                  # rows 0, 1, 2 -- NOT 3
df.iloc[0:3, 0]               # and column 0
df.iloc[[0, 2], [0, 2]]       # arbitrary positions

# WHY .loc IS INCLUSIVE: labels have no "one past the end". With
# strings or dates there is no way to name the element after "y", so
# an exclusive endpoint would be unusable:
dates = pd.date_range("2026-01-01", periods=5)
ts = pd.Series(range(5), index=dates)
ts.loc["2026-01-01":"2026-01-03"]      # three days, as anyone would mean

# THE INTEGER INDEX TRAP -- when labels ARE integers:
weird = pd.Series([10, 20, 30], index=[2, 0, 1])
weird.loc[0]                  # 20 -- the row LABELLED 0
weird.iloc[0]                 # 10 -- the row AT POSITION 0
weird[0]                      # 20 in older pandas; deprecated/removed
#
# Bare [] on an integer index is genuinely ambiguous, which is why
# pandas has been removing it. Always say .loc or .iloc.

# BOOLEAN MASKS WORK IN .loc, NOT .iloc:
mask = df.sales > 15
df.loc[mask]                  # fine
df.iloc[mask.values]          # needs a raw array, not a Series
df.iloc[np.flatnonzero(mask)] # or positions

# CALLABLES AVOID NAMING THE INTERMEDIATE -- useful in a chain:
(df.assign(net=lambda d: d.sales * (1 - d.margin))
   .loc[lambda d: d.net > 15]
   .sort_values("net"))
#
# Each lambda receives the frame AT THAT POINT in the chain, so there
# is no stale variable and nothing to name.

# .at AND .iat FOR SINGLE VALUES -- roughly 3x faster:
df.at["x", "sales"]           # 20
df.iat[1, 0]                  # 20
# Only for scalars. Passing a slice raises.
`,
      hl: [18, 33, 42, 58],
      caption: "**`.loc` slices are inclusive because labels have no \"one past the end\".** With dates or strings there is no way to name the element after the last one you want."
    },

    { t: "h2", n: "02", text: "Chained indexing and copy-on-write", id: "chained" },

    {"kind": "steps", "title": "Why a chained write never lands", "caption": "`df[mask][\"col\"] = 0` is two separate operations. Before pandas 3 the first one returned a view or a copy depending on the frame's internal block layout, so the write sometimes landed. Since pandas 3.0 every selection behaves as a copy, so the write always goes into a temporary that is thrown away — and pandas emits a `ChainedAssignmentError` warning to say so.", "items": [{"label": "df[mask]", "desc": "the first [] runs and returns a new object", "code": "1", "tone": "accent"}, {"label": "an independent object", "desc": "copy-on-write: it never shares writes with df", "code": "CoW", "tone": "warn"}, {"label": "['col'] = 0", "desc": "the second [] writes into that temporary", "code": "2", "tone": "warn"}, {"label": "The original never changes", "desc": "ChainedAssignmentError warning; nothing written", "code": "lost", "tone": "crit"}, {"label": "df.loc[mask, 'col'] = 0", "desc": "one operation; writes to the original, always", "code": "fix", "tone": "good"}], "t": "diagram", "id": "dg-3_2-02-1"},





    { t: "p", text: "**Chained indexing means two separate `[]` operations.** In pandas 2 the first one could return a view or a copy depending on the frame's internal block layout, so a write through the second was a coin flip, flagged by `SettingWithCopyWarning`. **pandas 3.0 made copy-on-write permanent and removed that warning**: every selection now behaves as an independent object, so a chained write *never* reaches the original, and pandas emits a `ChainedAssignmentError` warning instead." },
    { t: "p", text: "**Copy-on-write also changes writes that are not chained.** A subset or a column you saved in a variable is now independent of the frame it came from: writing to it changes only it, and pandas says nothing, because that is a legitimate thing to do. The defect is when you meant to change the original." },

    { t: "viz",
      title: "Why a chained write never lands",
      caption: "The first operation returns a new object, and the write goes into it. One call to `.loc` addresses the original frame directly, so there is no intermediate for the write to get lost in.",
      svg: `<svg viewBox="0 0 880 300" role="img" aria-label="A chained indexing write going into a temporary, against a single loc write going into the frame">
  <text x="30" y="26" class="s-label" style="fill:var(--crit)">df[df.x &gt; 5]["y"] = 0    — two operations</text>
  <rect x="30" y="42" width="130" height="46" rx="5" style="fill:none;stroke:var(--line);stroke-width:1.5"/>
  <text x="66" y="70" class="s-sub" style="fill:var(--ink-2)">df</text>
  <line x1="160" y1="65" x2="230" y2="65" style="stroke:var(--crit);stroke-width:1.5" marker-end="url(#ci-c)"/>
  <text x="164" y="56" class="s-sub" style="fill:var(--ink-3)">[mask]</text>
  <rect x="236" y="42" width="170" height="46" rx="5" style="fill:var(--warn);fill-opacity:.16;stroke:var(--warn);stroke-width:2"/>
  <text x="252" y="62" class="s-sub" style="fill:var(--ink-2)">a new object</text>
  <text x="252" y="80" class="s-sub" style="fill:var(--warn)">copy-on-write</text>
  <line x1="406" y1="65" x2="476" y2="65" style="stroke:var(--crit);stroke-width:1.5" marker-end="url(#ci-c)"/>
  <text x="412" y="56" class="s-sub" style="fill:var(--ink-3)">["y"] = 0</text>
  <rect x="482" y="42" width="150" height="46" rx="5" style="fill:var(--crit);fill-opacity:.14;stroke:var(--crit);stroke-width:2"/>
  <text x="498" y="70" class="s-sub" style="fill:var(--ink-2)">the write lands here</text>
  <text x="660" y="60" class="s-sub" style="fill:var(--crit)">…a temporary that is</text>
  <text x="660" y="80" class="s-sub" style="fill:var(--crit)">thrown away at once</text>

  <text x="30" y="150" class="s-label" style="fill:var(--good)">df.loc[df.x &gt; 5, "y"] = 0    — one operation</text>
  <rect x="30" y="166" width="130" height="46" rx="5" style="fill:none;stroke:var(--line);stroke-width:1.5"/>
  <text x="66" y="194" class="s-sub" style="fill:var(--ink-2)">df</text>
  <line x1="160" y1="189" x2="482" y2="189" style="stroke:var(--good);stroke-width:2" marker-end="url(#ci-g)"/>
  <text x="230" y="180" class="s-sub" style="fill:var(--good)">.loc[mask, "y"] = 0 — one __setitem__ on df itself</text>
  <rect x="488" y="166" width="150" height="46" rx="5" style="fill:var(--good);fill-opacity:.18;stroke:var(--good);stroke-width:2"/>
  <text x="506" y="194" class="s-sub" style="fill:var(--ink-2)">always lands</text>

  <line x1="30" y1="240" x2="850" y2="240" style="stroke:var(--line);stroke-dasharray:3 3"/>
  <text x="30" y="264" class="s-sub" style="fill:var(--ink-3)">No intermediate object exists, so there is nothing for the write to go missing into.</text>
  <text x="30" y="286" class="s-sub" style="fill:var(--ink-3)">Before pandas 3 the chained form sometimes landed. Since 3.0 it never does, and warns ChainedAssignmentError.</text>

  <defs>
    <marker id="ci-c" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8 z" style="fill:var(--crit)"/></marker>
    <marker id="ci-g" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8 z" style="fill:var(--good)"/></marker>
  </defs>
</svg>`
    },

    { t: "code", lang: "python", title: "four writes, and which ones reach df (pandas 3.1)", code: `import warnings
import pandas as pd

warnings.simplefilter("always")     # show every warning, every time

df = pd.DataFrame({"x": [1, 2, 3, 4], "y": [10, 20, 30, 40]})

# CHAINED -- two operations. df[df.x > 2] returns a new object; the
# second [] writes into it; the temporary is then thrown away.
with warnings.catch_warnings(record=True) as caught:
    df[df.x > 2]["y"] = 0
print("chained write :", df["y"].tolist(),
      "| warning:", type(caught[0].message).__name__)

# THE CORRECT FORM -- one operation on df itself:
df.loc[df.x > 2, "y"] = 0
print("one .loc write:", df["y"].tolist())

# THE SAME TRAP THROUGH A VARIABLE -- and here pandas says NOTHING:
df = pd.DataFrame({"x": [1, 2, 3, 4], "y": [10, 20, 30, 40]})
subset = df[df.x > 2]
with warnings.catch_warnings(record=True) as caught:
    subset["y"] = 999
print("subset write  :", "df.y =", df["y"].tolist(), "| subset.y =",
      subset["y"].tolist(), "| warnings:", len(caught))

# A COLUMN PULLED OUT IS ALSO INDEPENDENT NOW:
col = df["y"]
col.iloc[0] = -1
print("column write  :", "df.y =", df["y"].tolist(), "| col =", col.tolist())

# THE FUNCTION-BOUNDARY VERSION -- the result depends on the caller:
def add_flag(frame):
    frame["flag"] = frame.x > 2     # mutates whatever it was given
    return frame

add_flag(df[df.x > 1])              # mutates a temporary; result ignored
print("after slice   :", df.columns.tolist())
add_flag(df)                        # mutates df itself
print("after df      :", df.columns.tolist())

# READING THROUGH A CHAIN IS FINE -- nothing is written:
print("chained read  :", df[df.x > 2]["y"].mean())`,
      out: `chained write : [10, 20, 30, 40] | warning: ChainedAssignmentError
one .loc write: [10, 20, 0, 0]
subset write  : df.y = [10, 20, 30, 40] | subset.y = [999, 999] | warnings: 0
column write  : df.y = [10, 20, 30, 40] | col = [-1, 20, 30, 40]
after slice   : ['x', 'y']
after df      : ['x', 'y', 'flag']
chained read  : 35.0`,
      hl: [11, 16, 23, 29],
      caption: "**Only the single `.loc` write and the call that passed `df` itself changed `df`.** The chained write warned and did nothing; the subset write and the column write changed only their own objects, silently — correct if that is what you meant, a lost update if it is not."
    },

    { t: "callout", kind: "trap", title: "It depends on the caller, not on the function", body: [
      { t: "p", text: "A helper that does `frame[\"flag\"] = ...` changes the caller's frame when handed the frame itself, and changes only a throwaway temporary when handed `df[mask]` — with no warning in pandas 3. **The defect is not in the function you are looking at.**" },
      { t: "p", text: "That is why this survives unit tests: the fixture is a fresh frame, and the pipeline passes a selection." },
      { t: "p", text: "**Make functions that modify take a copy at the boundary, or return a new frame instead of mutating.** Returning is better: it removes the question entirely and composes into a method chain." }
    ]},

    { t: "h2", n: "03", text: "Selection patterns worth knowing", id: "patterns" },

    { t: "code", lang: "python", title: "the selections that come up repeatedly", code: `
rng = np.random.default_rng(0)
df = pd.DataFrame({
    "customer": rng.integers(1, 50, 200),
    "region": rng.choice(["north", "south", "east"], 200),
    "amount": rng.normal(500, 200, 200).round(2),
    "status": rng.choice(["open", "closed", "pending"], 200),
})

# MULTIPLE CONDITIONS -- parenthesise every one:
df.loc[(df.amount > 500) & (df.region == "north")]
#
# 'and' raises here for the same reason it does in NumPy: it calls
# __bool__ on a whole Series.

# MEMBERSHIP instead of chained ORs:
df.loc[df.region.isin(["north", "south"])]
df.loc[~df.status.isin(["closed"])]           # negate with ~

# BETWEEN -- inclusive on both ends by default:
df.loc[df.amount.between(400, 600)]
df.loc[df.amount.between(400, 600, inclusive="neither")]

# STRING PREDICATES -- vectorised, and na= is not optional:
df.loc[df.region.str.startswith("n")]
df.loc[df.region.str.contains("out", na=False)]
#
# WITHOUT na=False, a missing value produces NaN in the mask, and a
# NaN in a boolean mask RAISES on indexing. It is not treated as False.

# query() FOR READABILITY on long conditions:
df.query("amount > 500 and region == 'north'")
threshold = 500
df.query("amount > @threshold")               # @ references a variable
#
# query is easier to read and slower on small frames (it parses a
# string). On large frames it can be faster, because it can use numexpr.

# SELECTING COLUMNS BY DTYPE -- the practical way to split a frame:
df.select_dtypes(include="number")
df.select_dtypes(include=["object", "category"])
df.select_dtypes(exclude="number").columns.tolist()

# NLARGEST BEATS SORT-THEN-HEAD:
df.nlargest(5, "amount")      # partial sort, O(n) rather than O(n log n)
df.sort_values("amount", ascending=False).head(5)      # same result

# SAMPLING:
df.sample(10, random_state=0)
df.sample(frac=0.1, random_state=0)
df.sample(10, weights=df["amount"].clip(lower=0), random_state=0)

# CONDITIONAL ASSIGNMENT -- three forms for three situations:
df.loc[df.amount < 0, "amount"] = 0                      # a mask
df["band"] = np.where(df.amount > 500, "high", "low")    # two branches
df["band"] = pd.cut(df.amount, [0, 300, 600, np.inf],    # ordered bins
                    labels=["low", "mid", "high"])

# mask AND where ARE INVERSES OF EACH OTHER, and both are the
# OPPOSITE of np.where's argument order:
df.amount.where(df.amount > 0, 0)      # KEEP where True, replace others
df.amount.mask(df.amount < 0, 0)       # REPLACE where True
#
# Series.where keeps the values where the condition holds. np.where
# selects the first argument where it holds. Mixing them up is a
# routine source of inverted logic.
`,
      hl: [27, 40, 58, 63],
      caption: "**`Series.where` keeps values where the condition is `True`; `np.where` selects its first argument where it is `True`.** The two read the same and mean opposite things."
    },

    { t: "ladder",
      title: "Adding a derived column to a filtered subset",
      rungs: [
        { level: "bad", label: "Chained write", code: `high = df[df.amount > 500]
high["tier"] = "premium"     # changes high only; df untouched`,
          note: "**Ambiguous by construction.** Fine if you meant only `high`, a lost update if you meant `df` — and pandas 3 raises no warning either way, so the code does not say which you intended. (pandas 2 warned `SettingWithCopyWarning` here.)" },
        { level: "ok", label: "Explicit copy", code: `high = df[df.amount > 500].copy()
high["tier"] = "premium"`,
          note: "**Correct and clear**: you have said the subset is independent, and pandas 2 needed it to avoid the warning. On pandas 3 it is optional — copy-on-write copies on the first write anyway — so it costs an eager copy that would otherwise be delayed, which only matters when the subset is large." },
        { level: "best", label: "Write into the original, or chain", code: `# modify in place, no intermediate at all
df.loc[df.amount > 500, "tier"] = "premium"

# or build a new frame without mutating anything
result = (df
    .assign(tier=lambda d: np.where(d.amount > 500, "premium", "standard"))
    .loc[lambda d: d.tier == "premium"])`,
          note: "**Neither form can suffer the problem.** `.loc` addresses `df` directly with one operation; the `assign` chain never mutates, so there is no view-or-copy question to get wrong." }
      ]
    },

    { t: "h2", n: "04", text: "Practice", id: "practice" },

    { t: "exercise",
      kind: "Debug",
      title: "The cleaning step that did nothing",
      difficulty: "core",
      minutes: 26,
      body: [
        { t: "p", text: "A cleaning function is supposed to fix negative amounts and flag suspicious rows. Downstream reports still contain negative amounts, nothing is ever flagged, and some runs crash with a `KeyError`." },
        { t: "code", lang: "python", numbered: false, title: "clean.py", code: `
import pandas as pd
import numpy as np

def clean(df):
    recent = df[df["date"] >= "2026-01-01"]

    recent["amount"][recent["amount"] < 0] = 0

    recent["suspicious"] = False
    recent["suspicious"][recent["amount"] > 10000] = True

    for i in range(len(recent)):
        if recent["region"][i] == "unknown":
            recent["region"][i] = "other"

    return recent`},
        { t: "p", text: "Find every defect. Explain which writes land on pandas 3, which do not, and why the behaviour is not consistent between runs. Then rewrite it." }
      ],
      requirements: [
        "Identify each defect and say whether it fails silently or loudly.",
        "Explain why the loop raises on some data and not on other data.",
        "Say which writes would have behaved differently on pandas 2, and why.",
        "Rewrite without chained indexing and without a loop.",
        "Keep the same intended behaviour.",
        "Include tests, including one that would have caught the silent failure."
      ],
      hint: "There are three separate chained writes and one indexing mistake that has nothing to do with copies.",
      solution: {
        lang: "python",
        title: "clean_fixed.py",
        code: `import pandas as pd
import numpy as np


# =========================================================================
# THE DEFECTS
# =========================================================================
#
# 1. recent = df[df["date"] >= ...] IS A NEW OBJECT.
#    Under copy-on-write (always on since pandas 3.0) it never shares
#    writes with df. Writing to recent is fine -- it is what the
#    function returns -- but nothing here ever changes df.
#
# 2. recent["amount"][mask] = 0  -- CHAINED WRITE.
#    Two operations: select the column, then set into it. The column
#    is a temporary, so the write is thrown away. pandas 3 emits a
#    ChainedAssignmentError WARNING, not an exception: the run carries
#    on and the negative amounts survive.
#
# 3. recent["suspicious"] = False  -- this one DOES land, because it is
#    ONE operation on recent itself. Which is exactly why the bug is
#    confusing: some writes work.
#
# 4. recent["suspicious"][mask] = True  -- CHAINED again.
#    Warns and does nothing: the column exists and is all False.
#
# 5. recent["region"][i] -- THIS IS NOT A COPY PROBLEM.
#    Series [] with an integer uses the LABEL, not the position. After
#    filtering, labels are a sparse subset like [4, 9, 17].
#
#      i = 0  -> KeyError if label 0 was filtered out
#      i = 4  -> the row LABELLED 4, not the fifth row
#
#    So the loop either raises KeyError or silently reads the wrong
#    rows, depending on which dates survived the filter. THAT is why
#    behaviour changes between runs: it is a function of the data.
#
# 6. THE LOOP ITSELF is O(n) Python iterations doing what one
#    vectorised call does, and it writes through a chain as well.
#
# 7. NO .copy() AND NO CLEAR CONTRACT. The caller cannot tell whether
#    clean() mutates its argument. Under the old behaviour it
#    sometimes did.
#
# ON PANDAS 2 (copy-on-write off by default):
#    The chained writes warned SettingWithCopyWarning and landed or not
#    depending on the internal block layout, so the same code could
#    behave differently on different data. pandas 3 made the outcome
#    consistent -- they never land -- but the code is equally wrong.


def demonstrate():
    df = pd.DataFrame({
        "date": pd.to_datetime(["2025-06-01", "2026-02-01",
                                "2026-03-01", "2026-04-01"]),
        "amount": [100.0, -50.0, 20000.0, 300.0],
        "region": ["north", "unknown", "south", "unknown"],
    })

    recent = df[df["date"] >= "2026-01-01"]
    recent.index.tolist()               # [1, 2, 3] -- NOT [0, 1, 2]

    # The loop's first iteration asks for label 0, which is gone:
    try:
        recent["region"][0]
    except KeyError:
        return "KeyError on the very first iteration"


# =========================================================================
# THE REWRITE
# =========================================================================

SUSPICIOUS_THRESHOLD = 10_000


def clean(df, *, cutoff="2026-01-01", threshold=SUSPICIOUS_THRESHOLD):
    """Filter to recent rows and normalise them.

    Returns a NEW frame. The input is never modified -- which is both
    the safe default and the reason there is no view-or-copy question
    anywhere in this function.
    """
    required = {"date", "amount", "region"}
    missing = required - set(df.columns)
    if missing:
        raise KeyError(f"missing columns: {sorted(missing)}")

    out = df.loc[pd.to_datetime(df["date"]) >= pd.Timestamp(cutoff)].copy()

    # ONE operation per write, all through .loc on a frame we own.
    out.loc[out["amount"] < 0, "amount"] = 0

    # Build the flag in one vectorised expression rather than
    # initialising and then patching.
    out["suspicious"] = out["amount"] > threshold

    # replace() handles the region fix without a loop and without
    # touching rows that do not need it.
    out["region"] = out["region"].replace("unknown", "other")

    return out


# THE CHAIN FORM, if the pipeline prefers it -- no mutation at all:
def clean_chained(df, *, cutoff="2026-01-01", threshold=SUSPICIOUS_THRESHOLD):
    return (
        df.loc[pd.to_datetime(df["date"]) >= pd.Timestamp(cutoff)]
          .assign(
              amount=lambda d: d["amount"].clip(lower=0),
              suspicious=lambda d: d["amount"].clip(lower=0) > threshold,
              region=lambda d: d["region"].replace("unknown", "other"),
          )
    )
#
# NOTE THE REPEATED clip IN THE CHAIN. assign evaluates every lambda
# against the ORIGINAL frame, not against the partially-updated one,
# so the suspicious lambda cannot see the clipped amount. Splitting into two
# assign calls is the clearer fix when this gets long.


# =========================================================================
# TESTS
# =========================================================================

def _fixture():
    return pd.DataFrame({
        "date": pd.to_datetime(["2025-06-01", "2026-02-01", "2026-03-01",
                                "2026-04-01", "2026-05-01"]),
        "amount": [100.0, -50.0, 20000.0, 300.0, -1.0],
        "region": ["north", "unknown", "south", "unknown", "east"],
    })


def test_negative_amounts_are_zeroed():
    """The write that silently did nothing in the original."""
    out = clean(_fixture())

    assert (out["amount"] >= 0).all()
    assert out["amount"].tolist() == [0.0, 20000.0, 300.0, 0.0]


def test_suspicious_flag_is_set():
    out = clean(_fixture())

    assert out["suspicious"].sum() == 1
    assert out.loc[out["amount"] == 20000.0, "suspicious"].all()


def test_unknown_regions_are_renamed():
    out = clean(_fixture())

    assert "unknown" not in out["region"].values
    assert (out["region"] == "other").sum() == 2


def test_old_rows_are_excluded():
    out = clean(_fixture())

    assert len(out) == 4
    assert out["date"].min() >= pd.Timestamp("2026-01-01")


def test_input_is_not_modified():
    df = _fixture()
    before = df.copy()

    clean(df)
    pd.testing.assert_frame_equal(df, before)


def test_the_original_loop_bug():
    """Series[int] uses the LABEL, and filtering leaves sparse labels."""
    df = _fixture()
    recent = df[df["date"] >= "2026-01-01"]

    assert recent.index.tolist() == [1, 2, 3, 4]

    try:
        recent["region"][0]
        assert False, "label 0 should not exist"
    except KeyError:
        pass

    assert recent["region"][1] == "unknown"     # label 1, not position 1
    assert recent["region"].iloc[0] == "unknown"


def test_chained_and_direct_agree():
    a = clean(_fixture()).reset_index(drop=True)
    b = clean_chained(_fixture()).reset_index(drop=True)

    pd.testing.assert_frame_equal(a[["amount", "region", "suspicious"]],
                                  b[["amount", "region", "suspicious"]])


def test_missing_column_raises():
    df = _fixture().drop(columns="region")

    try:
        clean(df)
        assert False, "should have raised"
    except KeyError as e:
        assert "region" in str(e)


def test_empty_after_filter():
    df = _fixture()
    out = clean(df, cutoff="2030-01-01")

    assert len(out) == 0
    assert "suspicious" in out.columns          # schema is still correct`,
        notes: [
          { t: "p", text: "**Some writes land and some do not, which is what makes this confusing.** `recent[\"suspicious\"] = False` is one operation on `recent` and works; `recent[\"suspicious\"][mask] = True` is chained and never does — so the column appears, full of `False`, and looks like a logic error rather than a write that vanished." },
          { t: "callout", kind: "trap", title: "The loop bug has nothing to do with copies", body: [
            { t: "p", text: "`recent[\"region\"][i]` uses the **label** `i`, not position `i`. After filtering, labels are a sparse subset like `[4, 9, 17]` — so `i = 0` raises `KeyError` and `i = 4` silently reads the wrong row." },
            { t: "p", text: "**That is why the behaviour changes between runs**: whether it raises depends entirely on which dates survived the filter. A dataset where row 0 happens to be recent runs clean; the next day's does not." }
          ]},
          { t: "p", text: "**On pandas 3 every chained write warns `ChainedAssignmentError` and does nothing, every time.** That is a real improvement over pandas 2, where the same code landed or not depending on the block layout — but it is a warning, not an exception, so the job still finishes with wrong data unless your tests turn it into an error." },
          { t: "p", text: "**Returning a new frame removes the question entirely.** With no mutation of the input there is no view-or-copy ambiguity anywhere in the function, and the caller can see the contract from the signature." },
          { t: "p", text: "**`assign` evaluates every lambda against the original frame**, not the partially-updated one — so `suspicious` cannot see the clipped `amount` without repeating the `clip`. When that repetition gets awkward, splitting into two `assign` calls is the clearer answer." },
          { t: "p", text: "**The empty-result test matters more than it looks.** A filter that matches nothing should still produce the right columns, or the next step in the pipeline fails on a missing key rather than on an empty frame." }
        ]
      }
    },

    { t: "callout", kind: "production", title: "In production", body: [
      { t: "p", text: "**Turn `ChainedAssignmentError` into an error in tests**: `pytest -W error::pandas.errors.ChainedAssignmentError`, or `warnings.filterwarnings(\"error\", category=pd.errors.ChainedAssignmentError)`. A chained write never works on pandas 3, so the warning always marks a real defect. The old `pd.options.mode.chained_assignment = \"raise\"` has had no effect since pandas 3.0." },
      { t: "p", text: "**Prefer functions that return new frames over functions that mutate.** A mutating helper is correct or incorrect depending on what its caller passed, which unit tests with clean fixtures will not reveal." },
      { t: "p", text: "**Assert the effect, not the call.** A test that checks `clean()` ran is useless here; a test that checks no negative amounts remain is the one that catches a write going nowhere." }
    ]},

    { t: "callout", kind: "scenario", title: "Incident: a price correction that silently did nothing",
      body: [
        { t: "p", text: "**Symptom.** A data-cleaning job meant to cap prices at 10,000 left every outlier in place, and logged a warning that nobody read." },
        { t: "p", text: "**Mechanism.** The code was `df[df.price > 10000]['price'] = 10000`. The first indexing step returned a new object, so the assignment wrote into a temporary that was discarded. pandas logged a warning — `SettingWithCopyWarning` on the old version, `ChainedAssignmentError` after the upgrade to pandas 3 — and the job finished normally." },
        { t: "p", text: "**Fix.** The assignment uses one `.loc` call — `df.loc[df.price > 10000, 'price'] = 10000` — the test suite runs with `-W error::pandas.errors.ChainedAssignmentError`, and a test asserts that no price above 10,000 remains." }
      ] }
  ],

  takeaways: [
    "**`.loc` is label-based and its slices include the endpoint**; `.iloc` is position-based and excludes it, like Python.",
    "**`.loc` is inclusive because labels have no \"one past the end\"** — you cannot name the date after the last one you want.",
    "**`[]` is context-dependent**: a string gives a column, a slice gives rows, a mask gives rows, a list gives columns.",
    "**Chained indexing is two `[]` operations**, and since pandas 3.0 the first always behaves as a copy, so a write through the second never reaches the original.",
    "**`ChainedAssignmentError` is a diagnosis, not a style note** — it replaced `SettingWithCopyWarning` in pandas 3 and means your write went nowhere.",
    "**A subset or column saved in a variable is independent under copy-on-write** — writing to it changes only it, with no warning.",
    "**Whether a mutating helper is correct depends on its caller**, so unit tests with fresh fixtures will not catch it.",
    "**`Series[i]` on an integer index uses the label, not the position** — after a filter, labels are sparse and `i = 0` may not exist.",
    "**Use `.copy()` to state that a subset is independent**, and `.loc[mask, col] = value` to write into the original.",
    "**`str.contains` needs `na=False`** — a `NaN` in a boolean mask raises on indexing rather than being treated as `False`.",
    "**`Series.where` keeps values where the condition holds; `np.where` selects its first argument** — the two read alike and mean opposites.",
    "**`ChainedAssignmentError` is a warning, not an exception** — escalate it in tests, because the old `chained_assignment` option no longer does anything."
  ],

  quiz: {
    title: "Knowledge check",
    questions: [
      {
        stem: "`df.loc[\"a\":\"c\"]` returns how many rows, if a, b and c are consecutive labels?",
        options: ["Two, a and b, like a Python slice", "Three: .loc includes the endpoint", "It raises a KeyError", "It depends on the index being sorted"],
        answer: 1,
        why: "Label slices are inclusive, because there is no way to name \"one past c\" when labels are strings or dates. `.iloc` slices are exclusive like ordinary Python — the asymmetry is deliberate and is the most common cause of an off-by-one in pandas."
      },
      {
        stem: "`df[df.x > 2][\"y\"] = 0` warns and the values are unchanged. Why?",
        options: ["The boolean mask selected no rows", "Two steps: the write hit a copy", "`.loc` is required for numeric columns", "The column's dtype blocked assignment"],
        answer: 1,
        why: "The first `[]` returns a new object — always, under pandas 3's copy-on-write — so the second writes into a temporary that is thrown away, and pandas warns `ChainedAssignmentError`. `df.loc[df.x > 2, \"y\"] = 0` is a single `__setitem__` on `df` itself and always lands."
      },
      {
        stem: "After `recent = df[df.date >= cutoff]`, why does `recent[\"region\"][0]` sometimes raise KeyError?",
        options: ["The region column does not exist there", "`[0]` is a label lookup; 0 was filtered out", "Chained indexing always raises a KeyError", "The filtered frame turned out to be empty"],
        answer: 1,
        why: "Filtering preserves labels, so the index might be `[4, 9, 17]`. This has nothing to do with views or copies: it raises when label 0 is gone and silently reads the wrong row when it survives — which is why the behaviour changes with the data."
      },
      {
        stem: "A helper does `frame[\"flag\"] = ...` and returns nothing. The flag appears in tests but not when the pipeline passes `df[df.x > 0]`. What is the fix?",
        options: ["Suppress the warning in the pipeline", "Return a new frame instead of mutating", "Add `.copy()` at every call site", "Use `.iloc` for the assignment instead"],
        answer: 1,
        why: "With the frame itself the helper mutates the caller's object; with a selection it mutates a temporary the caller never sees, and pandas 3 says nothing. That is why unit tests with a fresh frame miss it. Returning a new frame removes the question entirely and composes into a method chain."
      }
    ]
  },

  interview: {
    title: "Interview lens",
    sub: "Answer out loud before opening",
    questions: [
      {
        level: "core",
        q: "What is the difference between `.loc` and `.iloc`?",
        strong: "`.loc` takes labels and `.iloc` takes positions. The detail people miss is that `.loc` slices include the endpoint while `.iloc` slices do not — because labels have no successor you can name. When the index is integers the two disagree, which is why bare `[]` on an integer index has been deprecated.",
        answer: [
          { t: "p", text: "The inclusive/exclusive asymmetry with its reason is what makes this more than a definition." },
          { t: "p", text: "Adding that `[]` means five different things depending on what you pass shows why explicit selectors are worth the extra characters." }
        ]
      },
      {
        level: "advanced",
        q: "What happened to SettingWithCopyWarning, and what does ChainedAssignmentError mean?",
        strong: "pandas 3.0 made copy-on-write permanent and removed `SettingWithCopyWarning`. Every selection now behaves as an independent object, so a write through two chained `[]` operations always lands in a temporary and is lost; pandas warns `ChainedAssignmentError` to say so. The fix is a single `.loc[mask, col] = value`. A write to a subset held in a variable is now silent and changes only the subset, which is correct only if that is what you meant.",
        answer: [
          { t: "p", text: "Framing it as a correctness diagnosis rather than noise to be suppressed is the whole point of the question." },
          { t: "p", text: "Adding the silent case — the saved subset that no longer writes back — shows you understand copy-on-write rather than just the warning's new name." }
        ]
      },
      {
        level: "advanced",
        q: "How would you stop this class of bug appearing in a codebase?",
        strong: "Turn `ChainedAssignmentError` into an error in the test run (`-W error::pandas.errors.ChainedAssignmentError`), and prefer functions that return new frames over functions that mutate their arguments. A mutating helper's correctness depends on what the caller passed, so it passes unit tests with a clean fixture and fails in the pipeline. Tests should assert the effect — no negatives remain — rather than that the function ran.",
        answer: [
          { t: "p", text: "The caller-dependence point is the one that shows real experience: it explains why these bugs reach production despite test coverage." },
          { t: "p", text: "Turning the warning into a CI error is cheap, specific and easy to act on, which makes it a good closing suggestion." }
        ]
      }
    ]
  }
});
