"""Lesson 4.7 — Timestamps, Time Zones and Messy Dates."""
from mk import (CALLOUT, DIAGRAM, DL, EX, GRID, H2, IQ, P, Q, TABLE, code, df_cells, emit, lesson, run, solution)

PARSE = r'''
import pandas as pd

raw = pd.Series(["2026-03-01", "2026-03-01 14:30", "2026-03-01T14:30:05.250",
                 "03/04/2026", "4 Mar 2026", "", "not a date"])

# 1. NO FORMAT: pandas infers ONE format from the first value, then
#    applies it to every row -- and the second row does not fit.
try:
    pd.to_datetime(raw)
except ValueError as e:
    print("ValueError:", str(e).splitlines()[0])

# 2. errors="coerce" with that inferred format: one date survives.
print(pd.to_datetime(raw, errors="coerce").tolist())

# 3. format="mixed": every value parsed on its own.
print(pd.to_datetime(raw, format="mixed", errors="coerce").tolist())

# 4. ... and dayfirst=True applies to EVERY value, ISO ones included.
print(pd.to_datetime(raw, format="mixed", dayfirst=True, errors="coerce").tolist()[:4])
'''

AMBIG = r'''
import pandas as pd

amb = pd.Series(["03/04/2026", "13/04/2026", "04/13/2026"])

day_first = pd.to_datetime(amb, format="%d/%m/%Y", errors="coerce")
month_first = pd.to_datetime(amb, format="%m/%d/%Y", errors="coerce")
print(pd.DataFrame({"raw": amb, "day_first": day_first, "month_first": month_first}))

# EVIDENCE FROM THE COLUMN: a first field above 12 proves day-first,
# a second field above 12 proves month-first. Count both.
parts = amb.str.split("/", expand=True).astype(int)
print("rows proving day-first  :", int((parts[0] > 12).sum()))
print("rows proving month-first:", int((parts[1] > 12).sum()))
print("rows that fit either    :", int(((parts[0] <= 12) & (parts[1] <= 12)).sum()))
'''

EPOCH = r'''
import pandas as pd

# The same instant, 1 March 2026 12:00 UTC, as three systems store it.
seconds, millis = 1772366400, 1772366400000
print(pd.to_datetime(seconds, unit="s"))
print(pd.to_datetime(millis, unit="ms"))

# THE SILENT ONE: milliseconds read as seconds. No error, no warning.
print(pd.to_datetime(millis, unit="s"))

# A RULE FROM MAGNITUDE: present-day epochs differ by a factor of 1000
# per unit, so the number of digits says which unit it is.
def epoch_unit(x: float) -> str:
    x = abs(x)
    return "s" if x < 1e11 else "ms" if x < 1e14 else "us" if x < 1e17 else "ns"
print([epoch_unit(v) for v in (seconds, millis, millis * 1000)])

# EXCEL SERIAL DAYS count from 1899-12-30 (the 1900 leap-year bug).
print(pd.to_datetime(46082, unit="D", origin="1899-12-30"))
'''

TZ = r'''
import pandas as pd

# Wall-clock times from a London till, written without an offset.
local = pd.Series(pd.to_datetime(["2026-03-29 00:30", "2026-03-29 01:30",
                                  "2026-03-29 02:30", "2026-10-25 01:30"]))

# 01:30 on 29 March never happened in London (clocks 01:00 -> 02:00),
# and 01:30 on 25 October happened twice (02:00 -> 01:00).
try:
    local.dt.tz_localize("Europe/London")
except ValueError as e:
    print("ValueError:", str(e)[:70])

aware = local.dt.tz_localize("Europe/London", nonexistent="NaT", ambiguous="NaT")
print(aware.tolist())
print(aware.dt.tz_convert("UTC").tolist())
'''

MIXED = r'''
import pandas as pd

# The same instant written with three different offsets.
mixed = pd.Series(["2026-03-01T09:00:00+00:00", "2026-03-01T10:00:00+01:00",
                   "2026-03-01T04:00:00-05:00"])
try:
    pd.to_datetime(mixed)
except ValueError as e:
    print("ValueError:", str(e)[:60])
utc = pd.to_datetime(mixed, utc=True)
print(utc.tolist())
print("one instant:", utc.nunique() == 1)

# NAIVE AND AWARE DO NOT COMPARE.
try:
    pd.Timestamp("2026-03-01 09:00", tz="UTC") > pd.Timestamp("2026-03-01 09:00")
except TypeError as e:
    print("TypeError:", e)

# "ONE DAY LATER" ACROSS THE CLOCK CHANGE: elapsed time or calendar day?
t = pd.Timestamp("2026-03-28 12:00", tz="Europe/London")
print("Timedelta(days=1):", t + pd.Timedelta(days=1))     # 24 hours elapsed
print("DateOffset(days=1):", t + pd.DateOffset(days=1))   # same wall-clock time
'''

GAPS = r'''
import pandas as pd

ts = pd.to_datetime(["2026-03-01 00:00", "2026-03-01 01:00", "2026-03-01 01:00",
                     "2026-03-01 02:00", "2026-03-01 05:00", "2026-03-01 06:00"])
s = pd.Series([10.0, 11.0, 11.5, 12.0, 15.0, 16.0], index=ts, name="reading")

print("unique:", s.index.is_unique, " duplicates:", int(s.index.duplicated().sum()),
      " sorted:", s.index.is_monotonic_increasing)
try:
    s.asfreq("h")
except ValueError as e:
    print("ValueError:", e)

# 1. DECIDE WHICH DUPLICATE WINS -- here the later write is the correction.
d = s.groupby(level=0).last()

# 2. FIND THE GAPS against the grid the data should be on.
grid = pd.date_range(d.index.min(), d.index.max(), freq="h")
print("missing hours:", [t.strftime("%H:%M") for t in grid.difference(d.index)])

# 3. MAKE THEM VISIBLE, then decide. limit=1 fills ONE hour of a 2-hour gap.
out = pd.DataFrame({"on_grid": d.reindex(grid),
                    "interp_limit1": d.reindex(grid).interpolate(limit=1)})
print(out)
'''

EXSOL = r'''
import pandas as pd

APP = pd.DataFrame({"event_id": ["a1", "a2", "a3"],
                    "ts": ["2026-03-29T00:15:00+00:00", "2026-03-29T03:10:00+01:00",
                           "2026-03-29T09:00:00-04:00"]})
TILL = pd.DataFrame({"event_id": ["t1", "t2", "t3", "t4"],
                     "ts": ["29/03/2026 00:40", "29/03/2026 01:20", "29/03/2026 02:05", "31/02/2026 10:00"]})
FEED = pd.DataFrame({"event_id": ["f1", "f2", "f2"],
                     "ts": [1774746600000, 1774750200000, 1774750200000]})


def to_utc(app: pd.DataFrame, till: pd.DataFrame, feed: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    """One UTC timeline from three sources, and a report of every row that did not make it."""
    a = app.assign(source="app", ts_utc=pd.to_datetime(app["ts"], utc=True, format="ISO8601"))

    # The till writes London wall-clock time, day first, with no offset.
    naive = pd.to_datetime(till["ts"], format="%d/%m/%Y %H:%M", errors="coerce")
    local = naive.dt.tz_localize("Europe/London", nonexistent="NaT", ambiguous="NaT")
    t = till.assign(source="till", ts_utc=local.dt.tz_convert("UTC"))

    # The feed writes epoch milliseconds; check the magnitude before trusting it.
    assert feed["ts"].abs().between(1e11, 1e14).all(), "feed is not in milliseconds"
    f = feed.assign(source="feed", ts_utc=pd.to_datetime(feed["ts"], unit="ms", utc=True))

    allrows = pd.concat([a, t, f], ignore_index=True)
    report = {
        "unparseable": t.loc[naive.isna(), "event_id"].tolist(),                       # failed the parse
        "nonexistent_local": t.loc[naive.notna() & local.isna(), "event_id"].tolist(),  # failed the zone
        "duplicates": int(allrows.duplicated(["event_id", "ts_utc"]).sum()),
    }
    clean = (allrows.dropna(subset=["ts_utc"])
                    .drop_duplicates(["event_id", "ts_utc"])
                    .sort_values("ts_utc", kind="stable")
                    .reset_index(drop=True)[["event_id", "source", "ts_utc"]])
    return clean, report


clean, report = to_utc(APP, TILL, FEED)
print(clean)
print(report)

# tests
assert str(clean["ts_utc"].dt.tz) == "UTC"
assert clean["ts_utc"].is_monotonic_increasing
assert report == {"unparseable": ["t4"], "nonexistent_local": ["t2"], "duplicates": 1}
assert len(clean) == 3 + 4 - 2 + 2                      # t2 and t4 out, one f2 twin out
# the till's 02:05 is BST (UTC+1), so 01:05 UTC
assert clean.set_index("event_id").loc["t3", "ts_utc"] == pd.Timestamp("2026-03-29 01:05", tz="UTC")
# the app's -04:00 row is 13:00 UTC
assert clean.set_index("event_id").loc["a3", "ts_utc"] == pd.Timestamp("2026-03-29 13:00", tz="UTC")
print("all checks passed")
'''

blocks = [
    H2("01", "parse", "Parsing: one format, many formats, and the ones that lie"),
    P("**A date column is text until something decides how to read it, and the decision is the bug surface.** pandas 3 infers *one* format from the first non-missing value and applies it to every row. That is fast and strict: a column that mixes formats raises instead of guessing."),
    code("inferred, coerced, mixed, and mixed with dayfirst", PARSE,
         caption="**Each option fails differently.** The inferred format (`%Y-%m-%d`, from row 0) rejects row 1, so `errors=\"coerce\"` keeps only one date out of five real ones. `format=\"mixed\"` parses all five. But `dayfirst=True` is applied to *every* value: `2026-03-01` becomes 3 January, because the parser now reads the ISO string as year-day-month."),
    TABLE(["The column holds", "Use", "Why"],
          [["One known format", "`format=\"%d/%m/%Y %H:%M\"`", "Fastest, and anything that does not fit becomes a counted failure, not a guess"],
           ["ISO 8601 with varying precision", "`format=\"ISO8601\"`", "Accepts dates, minutes, seconds and fractions in one column; still strict about order"],
           ["Several unrelated formats", "Split by pattern, parse each with its own `format`, then combine", "`format=\"mixed\"` guesses per value, and a guess cannot be audited"],
           ["Anything, for a quick look", "`format=\"mixed\", errors=\"coerce\"`", "Exploration only: count the NaT and look at what produced them"]],
          caption="`errors=\"coerce\"` is never the end of the decision. Count the NaT it produced, and look at the raw values behind them, before the column goes anywhere else."),
    code("day-first or month-first: let the column decide", AMBIG,
         caption="**`03/04/2026` is 3 April or 4 March, and nothing in that string says which.** The column can, though: a first field above 12 proves day-first. Here one row proves each convention, which means two sources were merged. That is a data question to take back to the owners, not a parsing option to pick."),
    CALLOUT("trap", "dayfirst is a hint, not a format",
            "With `format=\"mixed\"`, `dayfirst=True` changes how *every* ambiguous value is read, ISO strings included. With an explicit `format`, it is ignored. Neither tells you how many rows were ambiguous. Counting rows that prove each convention, as above, does."),

    H2("02", "epochs", "Numbers that are dates: epochs and spreadsheet serials"),
    P("**A timestamp stored as a number carries no unit, and the wrong unit does not raise.** Present-day epochs in seconds have 10 digits, in milliseconds 13, in microseconds 16. pandas 3 stores datetimes in microseconds by default, so a millisecond value read as seconds lands in the year 58134 instead of overflowing."),
    code("seconds, milliseconds, the silent mistake, and Excel days", EPOCH,
         caption="**The third line is the one that ships.** It is a valid timestamp, it sorts correctly and it is 56,000 years wrong. The magnitude rule turns the unit into an assertion you can run on every load. Excel stores days since 1899-12-30, not 1900-01-01, because Lotus 1-2-3 treated 1900 as a leap year and Excel copied it."),

    H2("03", "zones", "Time zones and the two days a year the clock lies"),
    P("**A naive timestamp is a wall-clock reading; an aware one is an instant.** Storing instants in UTC and converting to local time only for display avoids most problems. The rest come from data that arrives as local wall-clock time, because on daylight-saving days some local times do not exist and others happen twice."),
    DIAGRAM("flow", "From any source to one UTC column", "Each source gets the one conversion its format needs. Everything downstream — sorting, joins, windows, resampling — happens on the UTC column, and local time is computed from it only for display.",
            nodes=[{"id": "a", "label": "offset strings", "sub": "+01:00, -05:00", "tone": "accent"},
                   {"id": "b", "label": "local wall clock", "sub": "no offset", "tone": "warn"},
                   {"id": "c", "label": "epoch numbers", "sub": "s / ms / us", "tone": "violet"},
                   {"id": "d", "label": "to_datetime(utc=True)", "tone": "teal"},
                   {"id": "e", "label": "tz_localize → tz_convert", "sub": "decide DST gaps", "tone": "teal"},
                   {"id": "f", "label": "check magnitude, unit=", "tone": "teal"},
                   {"id": "g", "label": "one UTC column", "sub": "sort, join, resample here", "tone": "good"}],
            edges=[["a", "d"], ["b", "e"], ["c", "f"], ["d", "g"], ["e", "g"], ["f", "g"]], cols=3),
    code("localising wall-clock times across both clock changes", TZ,
         caption="**`tz_localize` refuses to guess and raises on the first impossible time.** With `nonexistent=\"NaT\"` and `ambiguous=\"NaT\"` the two problem rows become missing, so they can be counted and reported. 00:30 GMT is 00:30 UTC, and 02:30 BST is 01:30 UTC. `nonexistent=\"shift_forward\"` and `ambiguous=\"infer\"` are the alternatives, and each is a decision about what the till meant."),
    code("offsets, naive-versus-aware, and 'one day later'", MIXED,
         caption="**Mixed offsets need `utc=True`**, and then three different strings turn out to be one instant. Comparing a naive timestamp with an aware one raises rather than assuming a zone. Across the March clock change, `Timedelta(days=1)` adds 24 elapsed hours and lands at 13:00 local; `DateOffset(days=1)` keeps the wall-clock time. Billing by calendar day wants the second; measuring a duration wants the first."),
    TABLE(["Operation", "Naive (local)", "Aware (UTC stored)"],
          [["Sorting events from two zones", "Wrong order across zones", "Correct"],
           ["Duration across a clock change", "Off by an hour twice a year", "Correct"],
           ["Grouping by local calendar day", "Direct", "Convert first: `.dt.tz_convert(zone).dt.date`"],
           ["Joining two sources", "Only if both use the same zone, which nothing checks", "Correct"]],
          caption="Store UTC, compute local only for the operations that are about the local calendar."),

    H2("04", "gaps", "Duplicate and missing timestamps"),
    P("**A time series makes two promises: each timestamp appears once, and none is missing from the grid it claims to be on.** Raw feeds break both — retries write a reading twice, outages write nothing. `asfreq`, `resample` and `reindex` assume the first promise and hide breaks of the second, so both are checked explicitly."),
    code("detect duplicates, decide which wins, expose the gaps", GAPS,
         caption="**`asfreq` raises on the duplicate, which is the useful outcome.** `groupby(level=0).last()` makes the decision explicit — the later write wins. `reindex` onto the expected grid turns the two missing hours into visible NaN. Then `interpolate(limit=1)` fills 03:00 with 13.0 and leaves 04:00 missing: a half-filled gap that looks like real data. Fill a whole gap or none of it."),
    GRID("A gap made visible, then half-filled", "Four states of the same six readings. The duplicate is resolved first, because no grid operation works until each timestamp appears once.",
         [{**df_cells({"columns": ["reading"], "index": ["00:00", "01:00", "01:00", "02:00", "05:00", "06:00"], "data": [[10.0], [11.0], [11.5], [12.0], [15.0], [16.0]]}),
           "note": "**Raw: 01:00 appears twice and 03:00–04:00 are absent.** Nothing about the series says so until you check `is_unique` and compare it with the grid."},
          {**df_cells({"columns": ["reading"], "index": ["00:00", "01:00", "02:00", "05:00", "06:00"], "data": [[10.0], [11.5], [12.0], [15.0], [16.0]]}),
           "note": "**`groupby(level=0).last()`: the later 01:00 reading wins.** Choose first, last or mean on purpose, and say which in the code."},
          {**df_cells({"columns": ["reading"], "index": ["00:00", "01:00", "02:00", "03:00", "04:00", "05:00", "06:00"], "data": [[10.0], [11.5], [12.0], [None], [None], [15.0], [16.0]]}),
           "note": "**`reindex(grid)`: the missing hours exist and are NaN.** This is the honest state. A count of NaN here is the outage report."},
          {**df_cells({"columns": ["reading"], "index": ["00:00", "01:00", "02:00", "03:00", "04:00", "05:00", "06:00"], "data": [[10.0], [11.5], [12.0], [13.0], [None], [15.0], [16.0]]}),
           "note": "**`interpolate(limit=1)`: one hour of a two-hour gap is filled.** 13.0 looks measured. If a gap is longer than you are willing to fill, leave all of it missing."}],
         hint="Step through: duplicate resolved, gap exposed, gap half-filled."),

    H2("05", "practice", "Practice"),
    EX("One UTC timeline from three systems", "core", 35,
       ["Three systems log events for the same shop on the night the clocks went forward. The app writes ISO strings with offsets; the till writes London wall-clock time as `dd/mm/YYYY HH:MM`; a vendor feed writes epoch milliseconds and sometimes sends a record twice. Build one sorted UTC timeline and a report of every row that did not make it, and why."],
       ["The result has one tz-aware UTC column, sorted.",
        "Till times are localised to Europe/London; a time that did not exist that night is reported, not shifted.",
        "An impossible date such as 31 February is reported as unparseable.",
        "The feed's unit is asserted from magnitude before conversion.",
        "Exact duplicates are dropped and counted.",
        "Tests pin at least one converted value from each source."],
       "Convert each source with the one call its format needs, then concatenate. The till's NaT can come from two places — the parse or the localisation — so keep both intermediate columns to tell them apart.",
       solution("to_utc.py", EXSOL, [
           P("**Two different NaT, two different reasons.** `31/02/2026` fails the parse; `29/03/2026 01:20` parses and then fails the localisation, because London skipped from 01:00 to 02:00 that night. Keeping `naive` and `local` separate is what lets the report say which is which."),
           P("**02:05 at the till is 01:05 UTC**, because by then London was on BST. The test pins that value, which is the one a naive pipeline gets wrong by an hour."),
           P("**The magnitude assertion runs before the feed is converted.** If the vendor ever switches to seconds or microseconds, the load stops with a message instead of producing dates in the year 58134 or 1970."),
       ])),
    CALLOUT("scenario", "Incident: the hour that vanished from the daily report",
            "**Symptom.** Each spring, one day's revenue report came in about 4% low, and each autumn one day came in about 4% high.",
            "**Mechanism.** Events were stored as naive London time and the daily total summed 24 hourly buckets. On the spring-forward day the 01:00 bucket was always empty, and the day had 23 real hours; on the autumn day two real hours shared the 01:00 bucket and one was overwritten by a deduplication on timestamp.",
            "**Fix.** Events are stored in UTC. Daily totals group by the local calendar date computed from UTC (`tz_convert(\"Europe/London\").dt.date`), so a day has 23, 24 or 25 hours as it really did, and deduplication uses the event id, never the timestamp."),
]

L = lesson(
    "4.7",
    lede="**Dates arrive as text in several formats, as numbers in unknown units, and as wall-clock times in zones nobody wrote down.** Every one of these has a reading that parses without error and is wrong. This lesson makes each decision explicit: which format, which unit, which zone, what to do on the two days a year the clock jumps, and how to find duplicated and missing timestamps.",
    objectives=[
        "Parse a date column with an explicit format, `ISO8601`, or per-pattern formats, and count what failed",
        "Decide day-first versus month-first from evidence in the column",
        "Convert epoch numbers with a unit checked from magnitude, and Excel serial dates",
        "Localise wall-clock times, handle non-existent and ambiguous DST times, and store UTC",
        "Find duplicate and missing timestamps and decide what to do about each",
    ],
    prerequisites=["4.4", "3.4"],
    blocks=blocks,
    takeaways=[
        "**pandas 3 infers one format from the first value**; a mixed column raises, which is better than guessing.",
        "**`errors=\"coerce\"` is half a decision**: count the NaT and read the raw values behind them.",
        "**`dayfirst=True` with `format=\"mixed\"` rewrites ISO dates too.** Let rows with a field above 12 decide the convention.",
        "**An epoch's unit is in its magnitude**: 10 digits seconds, 13 milliseconds, 16 microseconds. Assert it before converting.",
        "**Store instants in UTC**; convert to local only for display and for grouping by local calendar day.",
        "**Local wall-clock data has impossible and repeated times** on clock-change days; `tz_localize` makes you choose.",
        "**`Timedelta(days=1)` is 24 hours; `DateOffset(days=1)` is one calendar day.** They differ twice a year.",
        "**Check `is_unique` and reindex onto the expected grid** before any time-series operation; fill a gap fully or not at all.",
    ],
    quiz=[
        Q("`pd.to_datetime(s)` raises `unconverted data remains` on a column of dates. What happened?",
          ["Missing values in the column broke it", "Row 0's format does not fit later rows", "pandas cannot parse dates that have times", "The strings need whitespace stripped"], 1,
          "pandas 3 infers a single format from the first non-missing value and applies it to all rows. A column mixing `2026-03-01` and `2026-03-01 14:30` fails on the second. Use `format=\"ISO8601\"` for mixed ISO precision, or split the column by pattern."),
        Q("A feed's timestamps convert to dates in the year 58134. What is the most likely cause?",
          ["The feed uses Excel serial dates", "Milliseconds were read as seconds", "The UTC offset was silently ignored", "The column was parsed as strings"], 1,
          "A 13-digit millisecond epoch read with `unit=\"s\"` is 1,000 times too far in the future. With microsecond storage pandas does not overflow, so it does not raise. Check the magnitude before converting."),
        Q("A London till records `2026-03-29 01:30`. What should the pipeline do?",
          ["Store it as 01:30 UTC unchanged", "Report it: that time never existed", "Shift it forward to 02:30 BST silently", "Drop the whole day as corrupt"], 1,
          "Clocks went from 01:00 to 02:00 that night, so 01:30 never happened in London. `tz_localize` raises by default; `nonexistent=\"NaT\"` lets you count and report it. Shifting is a valid choice only if someone decides that is what the till meant."),
        Q("A daily job adds `Timedelta(days=1)` to a London midnight to get the next run. What goes wrong?",
          ["Nothing, since a day is 24 hours", "At a clock change it runs an hour off", "It raises on tz-aware timestamps always", "It returns a naive timestamp"], 1,
          "A `Timedelta` is elapsed time. On a 23-hour or 25-hour day, 24 hours later is not the next midnight. `DateOffset(days=1)` moves by one calendar day and keeps the wall-clock time."),
    ],
    interview=[
        IQ("core", "How do you store timestamps from systems in different time zones?",
           "As tz-aware UTC instants. Each source is converted on the way in with the call its format needs: `utc=True` for offset strings, `tz_localize` then `tz_convert` for local wall-clock times, `unit=` after a magnitude check for epochs. Sorting, joining and windows all run on UTC; local time is derived for display and for grouping by local calendar day.",
           "Mentioning that local wall-clock input has non-existent and ambiguous times, and that you report them rather than guess, is what separates a strong answer."),
        IQ("core", "A date column has values like 03/04/2026. How do you decide between day-first and month-first?",
           "From the data and its owner, never from a default. I count rows whose first field is above 12, which proves day-first, and rows whose second field is above 12, which proves month-first. If both counts are non-zero, two sources were merged and need parsing separately. If neither is, I ask the owner and write the decision into the parse call as an explicit format.",
           "Saying that `dayfirst=True` with `format=\"mixed\"` also rewrites ISO dates shows you have been bitten by it."),
        IQ("advanced", "A sensor series has duplicate timestamps and gaps. What do you do before resampling?",
           "Check `index.is_unique` and `is_monotonic_increasing`. Resolve duplicates with an explicit rule — `groupby(level=0).last()` if later writes are corrections, `mean` if they are repeated measurements. Then reindex onto the expected grid so gaps become visible NaN, count them, and decide per gap length: fill short ones fully, leave long ones missing and flagged. Never let `interpolate(limit=...)` half-fill a gap.",
           "Naming the outage count as a data-quality metric, not just a cleaning step, is a strong addition."),
    ],
)

emit(L, "courses/data/lessons/04_groupby/4.7.js", "Timestamps, Time Zones and Messy Dates")
