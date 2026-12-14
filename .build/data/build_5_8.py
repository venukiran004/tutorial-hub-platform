"""Lesson 5.8 — Excel, XML, HTML and the Binary Formats."""
from mk import (CALLOUT, DIAGRAM, DL, EX, GRID, H2, IQ, P, Q, TABLE, code, df_cells, emit, lesson, solution)

FRAME = r'''
import pandas as pd

df = pd.DataFrame({
    "sku": ["007", "012", "1E5"],                   # identifiers that look like numbers
    "qty": [3, 0, 12],
    "price": [9.99, 120.0, 0.5],
    "ordered": pd.to_datetime(["2026-03-01", "2026-03-02", "2026-03-03"]),
    "region": pd.Categorical(["n", "s", "n"]),
})
'''

EXCEL = FRAME + r'''
with pd.ExcelWriter("book.xlsx") as w:
    df.to_excel(w, sheet_name="orders", index=False)
    pd.DataFrame({"note": ["generated 2026-03-04"]}).to_excel(w, sheet_name="meta", index=False)

# sheet_name=None reads EVERY sheet into a dict of frames.
book = pd.read_excel("book.xlsx", sheet_name=None)
print(list(book))
print(book["orders"])
print(book["orders"].dtypes.astype(str).to_dict())

# The fix is the same as for CSV: say what the identifier column is.
print(pd.read_excel("book.xlsx", sheet_name="orders", dtype={"sku": str})["sku"].tolist())
'''

MESSY_XLSX = r'''
import pandas as pd

# A report as people build them: a title, a blank row, the header on row 3,
# a totals row, and a footnote.
rows = [["Monthly sales — North", None, None], [None, None, None],
        ["sku", "units", "revenue"], ["007", 3, 29.97], ["012", 1, 120.0],
        ["Total", 4, 149.97], ["* revenue excludes VAT", None, None]]
pd.DataFrame(rows).to_excel("north.xlsx", sheet_name="North", header=False, index=False)

naive = pd.read_excel("north.xlsx")
print(naive.head(3))

clean = pd.read_excel("north.xlsx", header=2, dtype={"sku": str})
body = clean[pd.to_numeric(clean["units"], errors="coerce").notna() & (clean["sku"] != "Total")]
print(body)
print("totals agree:", body["revenue"].sum().round(2) == clean.loc[clean["sku"] == "Total", "revenue"].item())
'''

XML = r'''
import io
import pandas as pd

XML = """<orders>
  <order id="A1"><amount currency="GBP">120.00</amount><placed>2026-03-01</placed></order>
  <order id="A2"><amount currency="EUR">75.50</amount><placed>2026-03-02</placed></order>
</orders>"""

# read_xml flattens ONE level: each <order> is a row, its attributes and
# child TEXT become columns -- and the child's own attributes are dropped.
print(pd.read_xml(io.StringIO(XML)))

# The currency lives one level down. An xpath on <amount> gets it -- and
# loses the order id, which lives one level up.
print(pd.read_xml(io.StringIO(XML), xpath="//amount"))

# When the data spans levels, walk the tree yourself and say what you keep.
import xml.etree.ElementTree as ET
root = ET.fromstring(XML)
rows = [{"id": o.get("id"), "amount": float(o.findtext("amount")),
         "currency": o.find("amount").get("currency"), "placed": o.findtext("placed")}
        for o in root.iter("order")]
print(pd.DataFrame(rows))
'''

HTML = r'''
import io
import pandas as pd

HTML = """<table>
  <thead><tr><th>Region</th><th>Revenue (£)</th></tr></thead>
  <tbody><tr><td>North</td><td>1,234.50</td></tr>
         <tr><td>South</td><td>987</td></tr>
         <tr><td>Total</td><td>2,221.50</td></tr></tbody>
</table>"""

tables = pd.read_html(io.StringIO(HTML))          # a LIST: one frame per <table>
print(len(tables))
t = tables[0]
print(t)
print(t.dtypes.astype(str).to_dict())

# The page's Total row is now data. Summing the column counts it twice.
print("sum with the Total row:", t["Revenue (£)"].sum())
print("sum of the regions    :", t.loc[t["Region"] != "Total", "Revenue (£)"].sum())
'''

BINARY = FRAME + r'''
import os

for fmt, ext in [("csv", "csv"), ("parquet", "parquet"), ("feather", "feather"), ("pickle", "pkl")]:
    path = f"t.{ext}"
    if fmt == "csv":
        df.to_csv(path, index=False)
        back = pd.read_csv(path)
    else:
        getattr(df, f"to_{fmt}")(path)
        back = getattr(pd, f"read_{fmt}")(path)
    print(f"{fmt:8s} identical={back.equals(df)!s:5s}  sku={back['sku'].tolist()}  "
          f"region={back['region'].dtype}  ordered={back['ordered'].dtype}")
'''

BENCH = r'''
import os, time
import numpy as np
import pandas as pd

rng = np.random.default_rng(0)
n = 200_000
df = pd.DataFrame({"order_id": np.arange(n),
                   "customer": rng.integers(0, 50_000, n).astype(str),
                   "region": pd.Categorical(rng.choice(["north", "south", "east", "west"], n)),
                   "amount": rng.lognormal(3, 1, n).round(2),
                   "placed": pd.Timestamp("2026-01-01") + pd.to_timedelta(rng.integers(0, 86400 * 90, n), "s")})

def best_of(f, k=3):
    t = []
    for _ in range(k):
        s = time.perf_counter(); f(); t.append(time.perf_counter() - s)
    return min(t)

rows = []
for name, path, write, read in [
        ("csv", "b.csv", lambda: df.to_csv("b.csv", index=False), lambda: pd.read_csv("b.csv", parse_dates=["placed"])),
        ("parquet", "b.parquet", lambda: df.to_parquet("b.parquet"), lambda: pd.read_parquet("b.parquet")),
        ("feather", "b.feather", lambda: df.to_feather("b.feather"), lambda: pd.read_feather("b.feather"))]:
    write()
    rows.append({"format": name, "MB": round(os.path.getsize(path) / 1e6, 1), "read_ms": round(best_of(read) * 1000)})

small = df.head(5_000)
small.to_excel("b.xlsx", index=False)
xl_ms = best_of(lambda: pd.read_excel("b.xlsx"), k=1) * 1000
scale = n / len(small)
rows.append({"format": "excel", "MB": round(os.path.getsize("b.xlsx") / 1e6 * scale, 1), "read_ms": round(xl_ms * scale)})
print(pd.DataFrame(rows).to_string(index=False))
print("(excel: 5,000 rows written and timed, size and time scaled to", f"{n:,}", "rows)")
one = best_of(lambda: pd.read_parquet("b.parquet", columns=["amount"])) * 1000
print("parquet, one column:", round(one), "ms")
'''

PICKLE = r'''
import pickle

class Payload:
    def __reduce__(self):                       # what pickle calls to rebuild the object
        return (print, ("this ran during pickle.loads -- it could have been anything",))

blob = pickle.dumps(Payload())
pickle.loads(blob)                              # no attribute access, no call: loading ran it
'''

EXSOL = r'''
import io
import xml.etree.ElementTree as ET
import pandas as pd


def make_inputs():
    """The monthly workbook (one sheet per region, report-shaped) and the price list."""
    with pd.ExcelWriter("monthly.xlsx") as w:
        for region, body in {"North": [["007", 3], ["012", 1]], "South": [["007", 2], ["1E5", 5]]}.items():
            rows = [[f"Monthly units — {region}", None], [None, None], ["sku", "units"], *body,
                    ["Total", sum(r[1] for r in body)], ["* provisional", None]]
            pd.DataFrame(rows).to_excel(w, sheet_name=region, header=False, index=False)
    return """<prices>
      <item sku="007"><price currency="GBP">9.99</price></item>
      <item sku="012"><price currency="GBP">120.00</price></item>
      <item sku="1E5"><price currency="EUR">0.50</price></item>
    </prices>"""


def read_sheet(path: str, sheet: str) -> pd.DataFrame:
    raw = pd.read_excel(path, sheet_name=sheet, header=2, dtype={"sku": str})
    is_row = pd.to_numeric(raw["units"], errors="coerce").notna() & (raw["sku"] != "Total")
    body = raw[is_row].astype({"units": "int64"}).assign(region=sheet)
    total = raw.loc[raw["sku"] == "Total", "units"].item()
    assert body["units"].sum() == total, f"{sheet}: rows sum to {body['units'].sum()}, sheet says {total}"
    return body


def read_prices(xml: str) -> pd.DataFrame:
    root = ET.fromstring(xml)
    return pd.DataFrame([{"sku": i.get("sku"), "price": float(i.findtext("price")),
                          "currency": i.find("price").get("currency")} for i in root.iter("item")])


def consolidate(path: str, xml: str, out: str) -> pd.DataFrame:
    units = pd.concat([read_sheet(path, s) for s in pd.ExcelFile(path).sheet_names], ignore_index=True)
    prices = read_prices(xml)
    merged = units.merge(prices, on="sku", how="left", validate="many_to_one", indicator=True)
    assert (merged["_merge"] == "both").all(), "a sku has no price"
    result = merged.drop(columns="_merge").assign(revenue=lambda d: d["units"] * d["price"])
    result.to_parquet(out, index=False)
    return result


xml = make_inputs()
result = consolidate("monthly.xlsx", xml, "consolidated.parquet")
print(result)
back = pd.read_parquet("consolidated.parquet")

# tests
assert back.equals(result)                                  # the parquet round trip is exact
assert back["sku"].tolist() == ["007", "012", "007", "1E5"] # identifiers survived as text
assert back.groupby("region")["units"].sum().to_dict() == {"North": 4, "South": 7}
assert set(back["currency"]) == {"GBP", "EUR"}             # the attribute one level down was kept
assert not back["sku"].eq("Total").any()
print(back.groupby("currency")["revenue"].sum().round(2).to_dict())
print("all checks passed")
'''

blocks = [
    H2("01", "excel", "Excel: two sheets, one type system, many surprises"),
    P("**An `.xlsx` file is a zip of XML documents, and a cell has its own type: number, text, date or formula result.** pandas reads it through `openpyxl`, cell by cell. That makes Excel slow to read, and it means pandas re-infers every column's type, just as it does for CSV."),
    code("write two sheets, read them all, and lose the identifiers", EXCEL,
         caption="**`sheet_name=None` returns a dict, one frame per sheet.** The identifiers did not survive: `007` came back as 7.0 and `1E5` as 100000.0, because both look like numbers. The category became `str`, because Excel has no category type. `dtype={\"sku\": str}` keeps the text exactly as written."),
    code("a report-shaped sheet: header on row 3, a totals row, a footnote", MESSY_XLSX,
         caption="**Read naively, the title becomes the first column's name and the others are `Unnamed`.** `header=2` points at the real header row. The totals row and the footnote are still in the body, so a filter keeps only rows whose `units` is a number and whose `sku` is not `Total`. Then the totals row is used as a check: the rows must sum to it."),
    GRID("From a report-shaped sheet to rows you can sum", "The same sheet at each step. The sheet's own Total is not thrown away: it becomes the check on the rows that were kept.",
         [{**df_cells({"columns": ["A", "B", "C"], "index": ["1", "2", "3", "4", "5", "6", "7"],
                       "data": [["Monthly sales — North", None, None], [None, None, None], ["sku", "units", "revenue"], ["007", 3, 29.97], ["012", 1, 120.0], ["Total", 4, 149.97], ["* revenue excludes VAT", None, None]]}),
           "note": "**The sheet as a person sees it.** Title in row 1, blank row 2, header in row 3, two data rows, a total and a footnote."},
          {**df_cells({"columns": ["sku", "units", "revenue"], "index": ["0", "1", "2", "3"],
                       "data": [["007", 3, 29.97], ["012", 1, 120.0], ["Total", 4, 149.97], ["* revenue excludes VAT", None, None]]}),
           "note": "**`header=2, dtype={\"sku\": str}`.** The real header is used and `007` stays text, but the Total and the footnote are still rows."},
          {**df_cells({"columns": ["sku", "units", "revenue"], "index": ["0", "1"], "data": [["007", 3, 29.97], ["012", 1, 120.0]]}),
           "note": "**Keep rows whose `units` is a number and whose `sku` is not `Total`.** Two rows remain."},
          {**df_cells({"columns": ["check", "rows", "sheet"], "index": ["units", "revenue"], "data": [["sum", 4, 4], ["sum", 149.97, 149.97]]}),
           "note": "**The kept rows add up to the sheet's own Total.** If they did not, a row was lost or a total was kept, and the run should stop."}],
         hint="Step through: raw sheet, real header, data rows only, reconciliation."),
    CALLOUT("trap", "A totals row is data until you remove it",
            "Sheets built for people have subtotals, totals and notes in the same columns as the data. Summing the column after a naive read counts every total once more. Removing them is not enough: keep the sheet's own total and assert that the rows you kept add up to it."),

    H2("02", "markup", "XML and HTML: trees, not tables"),
    P("**XML and HTML are trees.** A table is one particular shape of tree, and `read_xml` and `read_html` work when the document has that shape. When values sit at different depths — an attribute on a child element, say — the one-call readers keep some of them and silently drop the rest."),
    code("read_xml at two depths, and walking the tree", XML,
         caption="**Each one-call read loses something.** The first keeps the order id and the amount's text but drops `currency`, which is an attribute of `<amount>`. The second, with `xpath=\"//amount\"`, gets the currency and loses the order id. Walking the tree with `ElementTree` takes ten lines and keeps exactly what you list."),
    code("read_html: a list of tables, and a Total that is now a row", HTML,
         caption="**`read_html` returns a list, one frame per `<table>`, and it parsed `1,234.50` as a number** because `thousands=\",\"` is its default. The page's Total row is now an ordinary row, so the column sum is 4,443.0 — twice the real 2,221.5. Scraped tables carry the page's layout decisions with them."),
    TABLE(["Source", "Reader", "What it decides for you", "Check"],
          [["`.xlsx` / `.xls`", "`read_excel`", "Each column's type, from the cells", "`dtype=` for identifiers; header row; totals"],
           ["XML", "`read_xml`", "Which level is a row; attributes below it are dropped", "Compare the columns with the schema; walk the tree if it spans levels"],
           ["HTML", "`read_html`", "Thousands separators, header rows, which tables exist", "Pick the table by `match=`; remove total and footnote rows"]],
          caption="All three readers infer. The check is what turns an inference into a decision."),

    H2("03", "binary", "Parquet, Feather, Pickle and ORC: formats that keep types"),
    P("**Text formats store characters, so every read re-infers the types; binary formats store the types with the data.** Parquet and Feather are Arrow-based and keep strings, categories and datetimes exactly. Pickle keeps any Python object, which is both its strength and its danger."),
    code("one frame, four formats, what comes back", BINARY,
         caption="**Only the CSV round trip changed the data.** It turned the SKUs into numbers and the category into text, and left `ordered` as text because nothing asked for it to be parsed. Parquet, Feather and Pickle all return a frame that `equals` the original."),
    code("size and read time at 200,000 rows", BENCH,
         caption="**Parquet is the smallest, and reading one column from it is faster than reading the whole file**, because columns are stored separately. Feather is larger but reads with almost no decoding. Excel is in a different league: the scaled read time is hundreds of times CSV's. Exact timings depend on the machine; the order between the formats does not."),
    code("why a pickle from someone else is never safe to load", PICKLE,
         caption="**Loading a pickle can run code.** The object tells `pickle` how to rebuild itself, and that recipe can be any function call. Use pickle only for files your own process wrote; never for downloads, uploads or anything that crossed a trust boundary."),
    TABLE(["Format", "Keeps types", "Read one column", "Who reads it", "Use for"],
          [["CSV", "No", "No", "Everything", "Exchange with people and unknown tools"],
           ["Parquet", "Yes", "Yes", "Spark, DuckDB, Polars, every warehouse", "Storage and exchange between pipelines (5.4)"],
           ["Feather (Arrow IPC)", "Yes", "Yes", "Arrow-based tools", "Fast local caches between steps"],
           ["ORC", "Yes", "Yes", "Hive, Spark, Presto", "Only when that ecosystem requires it; pandas writes it through pyarrow and does not support every dtype (categories, for one)"],
           ["Pickle", "Yes, any object", "No", "The same Python and library versions", "Short-lived caches you wrote yourself"],
           ["Excel", "Partly", "No", "People", "Final reports; never an intermediate step"]],
          caption="A pipeline step's output should be Parquet unless something specific requires otherwise."),
    DIAGRAM("flow", "Which format for which hop", "Text formats at the edges, where people and unknown systems are; binary formats in the middle, where pipelines talk to pipelines.",
            nodes=[{"id": "a", "label": "people send", "sub": "Excel, CSV, HTML", "tone": "warn"},
                   {"id": "b", "label": "systems send", "sub": "JSON, XML, CSV", "tone": "warn"},
                   {"id": "c", "label": "parse + type + check", "sub": "dtype=, header=, totals", "tone": "teal"},
                   {"id": "d", "label": "pipeline storage", "sub": "Parquet", "tone": "good"},
                   {"id": "e", "label": "step-to-step cache", "sub": "Feather", "tone": "good"},
                   {"id": "f", "label": "report out", "sub": "Excel / CSV", "tone": "accent"}],
            edges=[["a", "c"], ["b", "c"], ["c", "d"], ["d", "e"], ["d", "f"]], cols=3),

    H2("04", "practice", "Practice"),
    EX("Consolidate a monthly workbook and a price list", "core", 35,
       ["Finance sends a workbook with one sheet per region, each laid out as a report: a title, a blank row, the header on row 3, the data, a totals row and a footnote. Pricing sends an XML file in which each item's currency is an attribute of its price. Build one Parquet file of units, prices and revenue per SKU and region."],
       ["Every sheet is read, whatever the sheet names are.",
        "SKUs stay text exactly as written (`007`, `1E5`).",
        "Totals and footnotes are removed, and each sheet's rows are checked against its own Total.",
        "The price's currency attribute is kept.",
        "The merge is validated as many-to-one, and a SKU with no price stops the run.",
        "The Parquet output reads back identical to the frame that was written."],
       "`pd.ExcelFile(path).sheet_names` lists the sheets. `merge(..., validate=\"many_to_one\", indicator=True)` checks the key and tells you which rows found a match.",
       solution("consolidate.py", EXSOL, [
           P("**Each sheet is checked against its own Total before anything is combined.** If someone adds a row and forgets the total, or the footnote moves, the run stops and names the sheet."),
           P("**`dtype={\"sku\": str}` is the line that keeps `1E5` from becoming 100000.** Without it the merge with the price list, whose SKUs are text, would fail to match those rows — and `indicator=True` would say so."),
           P("**The revenue is still in two currencies**, and the output keeps the currency column so that nobody adds GBP to EUR. Converting needs a dated exchange rate, which is a separate input with its own checks."),
       ])),
    CALLOUT("scenario", "Incident: the gene names that became dates",
            "**Symptom.** A research group found that some gene names in published supplementary spreadsheets had turned into dates — `SEPT2` into `2-Sep`, `MARCH1` into `1-Mar`.",
            "**Mechanism.** Spreadsheet software inferred a type for each cell on entry or import, exactly as `read_excel` and `read_csv` infer a type for each column. Identifiers that looked like dates were converted, and the original text was lost on save. A 2016 survey of supplementary files found the problem in about a fifth of papers that shared gene lists in Excel.",
            "**Fix.** The naming committee renamed the affected genes (`SEPT2` became `SEPTIN2`). In pipelines the fix is the one in this lesson: declare identifier columns as text on every read, and never use a spreadsheet as an intermediate format."),
]

L = lesson(
    "5.8",
    lede="**CSV, JSON, Parquet and SQL cover most pipelines, but data still arrives as Excel workbooks, XML exports and tables on web pages, and leaves as files for other tools.** Each reader makes decisions for you — types, header rows, which level of a tree is a row — and each format keeps or loses types in its own way. This lesson covers the readers, their traps, and which format to use for which hop.",
    objectives=[
        "Read every sheet of a workbook, and a report-shaped sheet with title rows, totals and footnotes",
        "Keep identifier columns as text through Excel and CSV",
        "Read XML and HTML tables, and recognise what the one-call readers drop",
        "Compare CSV, Parquet, Feather, ORC, Pickle and Excel on types kept, size and read speed",
        "Explain why a pickle from an untrusted source must never be loaded",
    ],
    prerequisites=["5.1", "5.3", "5.4"],
    blocks=blocks,
    takeaways=[
        "**`read_excel` infers each column's type like `read_csv`**: `007` becomes 7.0 and `1E5` becomes 100000.0 unless you pass `dtype=`.",
        "**Report-shaped sheets need `header=`, a row filter, and a check against the sheet's own total.**",
        "**`read_xml` flattens one level**; attributes of child elements are dropped. Walk the tree when data spans levels.",
        "**`read_html` returns a list of tables and keeps the page's Total rows as data.**",
        "**Binary formats keep types; text formats re-infer them on every read.**",
        "**Parquet for storage and exchange, Feather for fast local caches, Excel only for people.**",
        "**Loading a pickle can execute code.** Only load pickles your own process wrote.",
    ],
    quiz=[
        Q("A workbook's `sku` column holds `007` and `1E5`. What does `pd.read_excel` return for them by default?",
          ["The strings `007` and `1E5`", "The numbers 7.0 and 100000.0", "An error about mixed column types", "Missing values for both of them"], 1,
          "pandas infers a numeric type because both look like numbers, so the leading zeros and the original text are lost. `dtype={\"sku\": str}` keeps them."),
        Q("`pd.read_xml` on `<order id=\"A1\"><amount currency=\"GBP\">120</amount></order>` returns `id` and `amount`. Where did `currency` go?",
          ["Stored in the frame's attrs metadata", "Dropped: it sits one level further down", "Merged into the text of the amount column", "Promoted to be the index of the frame"], 1,
          "`read_xml` makes each `<order>` a row and turns its attributes and child texts into columns. Attributes of the children are not kept. An `xpath` on `//amount` gets them but loses the order's id, so data spread over levels needs a tree walk."),
        Q("Why is Parquet a better intermediate format than CSV between two pipeline steps?",
          ["It is the one format every tool reads", "It keeps types and reads single columns", "It can be opened and checked in Excel", "It is always smaller than an equal pickle"], 1,
          "Parquet stores each column with its type and separately from the others, so a read returns exactly what was written and can skip columns it does not need. CSV re-infers every type on every read."),
        Q("A colleague shares a `.pkl` file of a trained model by email. What is the risk in loading it?",
          ["None if the file loads without error", "Loading it can execute arbitrary code", "It may load slower than a Parquet file", "It may need a newer pandas version"], 1,
          "Unpickling calls whatever function the file specifies to rebuild the object, so a crafted pickle runs code on load. Only load pickles produced by a process you trust, and prefer formats that store data, not code."),
    ],
    interview=[
        IQ("core", "You receive a monthly Excel report to ingest. What do you check?",
           "Which sheets exist and whether the names are stable; where the header row is; which columns are identifiers and must be read as text; whether there are totals, subtotals or footnotes in the data range; and whether the rows I keep add up to the sheet's own total. Then I write the result to Parquet so no later step re-reads Excel.",
           "Using the sheet's own total as a reconciliation check is the detail interviewers look for."),
        IQ("core", "When would you choose Parquet, Feather, CSV or Pickle?",
           "Parquet for anything stored or shared between systems: typed, compressed, columnar, readable by every engine. Feather for a fast local cache between steps of one pipeline. CSV at the edges, for people and tools that only read text. Pickle only for short-lived objects my own code wrote, because loading a pickle can run code and it is tied to library versions.",
           "Mentioning column pruning — reading one column from Parquet — shows you know why columnar matters."),
        IQ("advanced", "An XML export has order attributes, nested line items, and a currency attribute on each price. How do you turn it into tables?",
           "Into two tables, because there are two grains: orders and line items. I walk the tree with `ElementTree` or `lxml`, take the order id and attributes for the orders table, and for each line item take its fields, the currency attribute and the parent order id. Then I check that every line item's order id exists in the orders table and that counts match the export's own summary, if it has one.",
           "Recognising that a nested document is several tables, not one wide one, is the key point."),
    ],
)

emit(L, "courses/data/lessons/05_ingest/5.8.js", "Excel, XML, HTML and the Binary Formats")
