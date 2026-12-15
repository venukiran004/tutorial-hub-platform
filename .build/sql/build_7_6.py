"""Lesson 7.6 — Cleaning Data in SQL."""
from functools import partial
from sqlkit import (CALLOUT, DIAGRAM, DL, EX, GRID, H2, IQ, N, P, Q, SQL, TABLE, emit, grid_frame, lesson,
                    query, rows, solution_sql)

RAW = r"""DROP TABLE IF EXISTS raw_signups;
CREATE TABLE raw_signups (id INTEGER, email TEXT, full_name TEXT, country TEXT, signed_up TEXT, plan TEXT, monthly_spend TEXT);
INSERT INTO raw_signups VALUES
 (1,  ' Asha.Patel@Example.com ', 'asha patel',    'UK',             '2025-01-05', 'Pro',   '$49.00'),
 (2,  'bruno@example.de',         'Bruno  Keller', 'Germany',        '05/01/2025', 'basic', '19'),
 (3,  'asha.patel@example.com',   'Asha Patel',    'GB',             '2025-01-09', 'pro',   '49'),
 (4,  'chen@example.com',         'CHEN WEI',      'United Kingdom', '2025-02-30', 'Basic', ''),
 (5,  'dalia@example',            'Dalia Haddad',  '',               '2025-02-11', 'pro',   '1,250.00'),
 (6,  NULL,                       'Emeka Obi',     'NG',             '2025-02-14', 'basic', '19.00'),
 (7,  'fatou@example.fr',         'Fatou Diallo',  'france',         '14/02/2025', 'BASIC', '-19'),
 (8,  'iker@example.es',          '  Iker Ruiz',   'ES',             '2025-03-01', 'pro',   '55'),
 (9,  'mara@example.de',          'Mara Weber',    'DE',             '2025-03-09', 'team',  '99999'),
 (10, 'bruno@example.de',         'Bruno Keller',  'DE',             '2025-03-10', 'pro',   '49'),
 (11, 'nina@example.com',         'Nina Park',     'U.K.',           'yesterday',  'basic', '19'),
 (12, 'omar@example.com',         'Omar Sy',       'FR',             '2025-03-15', 'basic', 'n/a');"""

SQLR = None  # set below
NEEDS = "-- needs raw_signups: run the first block of section 01 on this page first\n"

COUNTRY_MAP = """WITH country_map (raw, iso) AS (
    VALUES ('uk', 'GB'), ('u.k.', 'GB'), ('gb', 'GB'), ('united kingdom', 'GB'),
           ('germany', 'DE'), ('de', 'DE'), ('france', 'FR'), ('fr', 'FR'),
           ('ng', 'NG'), ('es', 'ES')
)"""

STANDARD = COUNTRY_MAP + r""",
standardised AS (
    SELECT id,
           NULLIF(lower(trim(email)), '')                                   AS email,
           initcap(regexp_replace(trim(full_name), '\s+', ' ', 'g'))        AS full_name,
           m.iso                                                            AS country,
           lower(trim(plan))                                                AS plan,
           signed_up, monthly_spend
    FROM   raw_signups r
    LEFT   JOIN country_map m ON m.raw = lower(trim(r.country))
)"""

PARSED = STANDARD + r""",
parsed AS (
    SELECT id, email, full_name, country, plan,
           CASE WHEN iso_text ~ '^\d{4}-\d{2}-\d{2}$' AND pg_input_is_valid(iso_text, 'date')
                THEN iso_text::DATE END                                     AS signed_up,
           CASE WHEN spend_text ~ '^-?\d+(\.\d+)?$'
                THEN spend_text::NUMERIC(10, 2) END                         AS monthly_spend,
           signed_up AS signed_up_raw, monthly_spend AS spend_raw
    FROM  (SELECT s.*,
                  regexp_replace(trim(signed_up), '^(\d{2})/(\d{2})/(\d{4})$', '\3-\2-\1') AS iso_text,
                  regexp_replace(monthly_spend, '[$,\s]', '', 'g')                     AS spend_text
           FROM   standardised s) x
)"""

SQLR = partial(SQL, chain=RAW)

# --------------------------------------------------------------- the trace
TRACE_IDS = "(1, 2, 3, 7, 10, 11)"
f1, r1 = rows(RAW + f"\nSELECT id, email, country, signed_up, monthly_spend FROM raw_signups WHERE id IN {TRACE_IDS} ORDER BY id;")
f2, r2 = rows(RAW + "\n" + STANDARD + f"\nSELECT id, email, country, signed_up, monthly_spend FROM standardised WHERE id IN {TRACE_IDS} ORDER BY id;")
f3, r3 = rows(RAW + "\n" + PARSED + f"\nSELECT id, email, country, signed_up, monthly_spend FROM parsed WHERE id IN {TRACE_IDS} ORDER BY id;")
f4, r4 = rows(RAW + "\n" + PARSED + f""",
ranked AS (SELECT p.*, ROW_NUMBER() OVER (PARTITION BY email ORDER BY signed_up DESC NULLS LAST, id DESC) AS rn FROM parsed p)
SELECT id, email, country, signed_up, monthly_spend, rn FROM ranked WHERE id IN {TRACE_IDS} ORDER BY email, rn;""")
f5, r5 = rows(RAW + "\n" + PARSED + f""",
ranked AS (SELECT p.*, ROW_NUMBER() OVER (PARTITION BY email ORDER BY signed_up DESC NULLS LAST, id DESC) AS rn FROM parsed p)
SELECT id, email, country, signed_up, monthly_spend FROM ranked
WHERE id IN {TRACE_IDS} AND rn = 1 AND signed_up IS NOT NULL AND monthly_spend >= 0 ORDER BY id;""")
changed = [[i, c] for i, (a, b) in enumerate(zip(r1, r2)) for c in range(5) if a[c] != b[c]]
nulled = [[i, c] for i, row in enumerate(r3) for c in (3, 4) if row[c] is None]
dups = [[i, c] for i, row in enumerate(r4) if row[5] != "1" for c in range(6)]
assert len(r5) == 2, r5
CLEAN_TRACE = GRID(
    "Six raw rows, cleaned one step at a time",
    "Six of the twelve raw sign-ups, followed through the pipeline this lesson builds. Every frame is the output of the real query at that step; the highlighted cells are the ones the step changed or rejected.",
    [
        grid_frame(f1, r1, "Raw, as the form and two imports delivered it: padded and mixed-case emails, four spellings of two countries, two date formats and the word 'yesterday', and money as text with a currency sign.", colLabels=f1),
        grid_frame(f2, r2, "Standardise: trim and lower-case the email, map every country spelling to an ISO code through a lookup table. Asha's two rows now have the same email, which is what makes them findable as duplicates.",
                   good=changed),
        grid_frame(f3, r3, "Parse: dates in DD/MM/YYYY are rewritten to ISO, then accepted only if they match the ISO pattern and are real dates. 'yesterday' is rejected (PostgreSQL would have accepted it). Spend loses its $ and becomes NUMERIC; -19 parses fine, which the next step deals with.",
                   crit=nulled, good=[[i, 3] for i, row in enumerate(r3) if row[3] is not None]),
        grid_frame(f4, r4, "Deduplicate: number the rows of each email, newest sign-up first. Rows numbered 2 are older copies of a person: Asha's first sign-up and Bruno's first.",
                   dim=dups),
        grid_frame(f5, r5, "Keep: the newest row per person, with a valid date and a non-negative spend. Two of the six survive. Of the other four, two are older copies dropped by the survivor rule, and two break a rule (a negative spend, an unparseable date) and go to a quarantine table with the reason (section 07).",
                   good=[[i, c] for i in range(len(r5)) for c in range(5)]),
    ],
    hint="Step through the cleaning stages.")

blocks = [
    H2("01", "profile", "Profile before you clean"),
    P("Real data arrives dirty: typed by people, exported by systems with different conventions, joined from sources that disagree. The shop's tables are clean, so this lesson uses a sign-ups table that is not. It is twelve rows with most of the problems you will meet in practice. The first rule of cleaning is to **measure before changing anything**, so you know what you are fixing and can prove afterwards that you fixed it."),
    SQL("The raw table, built so you can run every block in this lesson",
        RAW + """
SELECT * FROM raw_signups ORDER BY id;
-- =>
""",
        caption="Everything is TEXT, as it usually is in a landing table: a CSV import cannot fail on a bad date if the column is text. That is the right design for loading, and the reason a cleaning step must follow.",
        hl=[2]),
    SQLR("One profiling query: completeness, distinctness and junk per column",
        NEEDS + r"""
SELECT COUNT(*)                                                   AS total_rows,
       COUNT(email)                                               AS email_present,
       COUNT(DISTINCT lower(trim(email)))                         AS distinct_emails,
       COUNT(*) FILTER (WHERE trim(country) = '')                 AS blank_countries,
       COUNT(DISTINCT country)                                    AS country_spellings,
       COUNT(*) FILTER (WHERE signed_up !~ '^\d{4}-\d{2}-\d{2}$') AS non_iso_dates,
       COUNT(*) FILTER (WHERE monthly_spend !~ '^\d+(\.\d+)?$')   AS non_numeric_spend,
       COUNT(DISTINCT lower(trim(plan)))                          AS plans
FROM   raw_signups;
-- =>
""",
        caption="Eleven of twelve rows have an email, but only nine distinct ones once case and spaces are ignored: duplicates. Eleven distinct raw values of country for five countries, one of them the empty string. Three dates and five spend values do not have the expected shape, and a fourth date (30 February) has the right shape and is still wrong. `FILTER (WHERE …)` counts only the rows that match (1.4).",
        hl=[4, 5, 7, 8]),
    SQLR("The actual values behind the counts",
        NEEDS + """
SELECT country, COUNT(*) AS n FROM raw_signups GROUP BY country ORDER BY n DESC, country;
-- =>
""",
        caption="Grouping by the raw value is the quickest way to see variant spellings, and NULL and the empty string show up as separate groups. Each variant needs a decision: map it, or reject it."),

    H2("02", "standardise", "Standardise text"),
    P("Text problems are the commonest and the easiest to fix: stray spaces, inconsistent case, doubled spaces inside names, empty strings that should be NULL, and many spellings of one value. `trim`, `lower`, `initcap` and `regexp_replace` cover most of it. For value variants, a **mapping table** beats a long CASE expression: it is data, so it can be reviewed, extended and joined, and an unmapped value comes out as NULL instead of passing through unnoticed."),
    SQLR("Trim, case, collapse spaces, and map countries through a lookup",
        NEEDS + STANDARD + """
SELECT s.id, s.email, s.full_name, s.country, r.country AS country_raw, s.plan
FROM   standardised s JOIN raw_signups r USING (id)
ORDER  BY s.id;
-- =>
""",
        caption="Emails are trimmed and lower-cased, names collapse doubled spaces and get consistent capitals, and every country spelling maps to an ISO code. Dalia's empty string had no mapping, so it became NULL, which is what an unknown country should be. `initcap` is only a heuristic: it would turn 'McDonald' into 'Mcdonald'.",
        hl=["WITH country_map", "NULLIF(lower(trim(email))", "initcap(", "m.iso", "LEFT   JOIN country_map"]),
    CALLOUT("trap", "An empty string is not NULL, except in Oracle",
            "`COUNT(country)` counts Dalia's `''` as present, and `WHERE country IS NULL` does not find it. Convert blanks with `NULLIF(trim(x), '')` early, so every later step has one way to say 'unknown'. Oracle treats the empty string as NULL, so code moved from Oracle can hide this problem until it reaches PostgreSQL."),

    H2("03", "parse", "Parse types safely"),
    P("Casting a text column with `::DATE` or `::NUMERIC` stops the whole query at the first bad value. A cleaning query needs the opposite: convert what is valid, and turn what is not into NULL so it can be counted and quarantined. PostgreSQL 16 added `pg_input_is_valid(text, type)` for exactly this; SQL Server and Snowflake spell it `TRY_CAST`."),
    SQLR("Dates in two formats, money with symbols, and nothing allowed to crash",
        NEEDS + PARSED + """
SELECT id, signed_up_raw, signed_up, spend_raw, monthly_spend
FROM   parsed ORDER BY id;
-- =>
""",
        caption="DD/MM/YYYY dates are rewritten to ISO first, then accepted only if they are real dates: 30 February becomes NULL. The $ and the thousands comma are stripped from spend; '' and 'n/a' become NULL. Nothing raised an error, and every failure is visible as a NULL next to its raw value.",
        hl=["pg_input_is_valid(iso_text", "spend_text::NUMERIC", "'^(\\d{2})/", "'[$,\\s]'"]),
    CALLOUT("trap", "PostgreSQL accepts 'yesterday' as a date",
            "The date parser understands a few special words: 'today', 'yesterday', 'tomorrow', 'epoch', 'infinity'. A validity test alone would accept Nina's sign-up date and store whatever day the cleaning job happened to run. That is why the query above also requires the ISO pattern.",
            SQL("Valid input, invalid data", """
SELECT pg_input_is_valid('yesterday', 'date')  AS yesterday_ok,
       pg_input_is_valid('2025-02-30', 'date') AS feb_30_ok,
       pg_input_is_valid('05/01/2025', 'date') AS slashes_ok;
-- =>
""", caption="'05/01/2025' is valid too, but PostgreSQL reads it by the DateStyle setting (month first by default), so Bruno's 5 January would silently become 1 May. Ambiguous formats must be converted by an explicit rule that matches the source, never guessed."),
            ),

    H2("04", "dedupe", "Find and remove duplicates"),
    P("Duplicates are only findable after standardising, because ' Asha.Patel@Example.com ' and 'asha.patel@example.com' are different strings. Decide what makes two rows the same entity (here, the normalised email), and which copy survives (here, the latest sign-up, then the higher id as a tie-breaker). Then let `ROW_NUMBER` do the work. Lesson 2.6 compares this with DISTINCT ON and GROUP BY."),
    SQLR("The duplicates, and the survivor of each",
        NEEDS + PARSED + """,
ranked AS (
    SELECT p.*,
           ROW_NUMBER() OVER (PARTITION BY email ORDER BY signed_up DESC NULLS LAST, id DESC) AS rn,
           COUNT(*)     OVER (PARTITION BY email)                                          AS copies
    FROM   parsed p
    WHERE  email IS NOT NULL
)
SELECT id, email, signed_up, plan, rn, copies
FROM   ranked WHERE copies > 1
ORDER  BY email, rn;
-- =>
""",
        caption="Two people signed up twice. Asha's newer row keeps the pro plan at 49; Bruno's newer row moved him from basic to pro, which is a real event, not just a typo. That is why the business has to define the survivor rule; 'delete the duplicates' is not a specification.",
        hl=["ROW_NUMBER() OVER", "COUNT(*)     OVER"]),
    CLEAN_TRACE,

    H2("05", "missing", "Missing values: leave, default, impute or flag"),
    TABLE(["Choice", "Use when", "SQL"],
          [["Leave NULL", "unknown is the truth, and later steps handle it", "nothing; aggregates skip NULLs"],
           ["Default", "a business rule supplies the value", "COALESCE(country, 'unknown')"],
           ["Impute", "a model or report needs a number; a typical value is defensible", "median per group, via percentile_cont"],
           ["Flag", "always, alongside any of the above", "spend IS NULL AS spend_missing"]],
          caption="Imputing without a flag destroys information: nobody can later tell a measured value from an invented one."),
    SQLR("Median spend per plan, used to fill the gaps, with a flag",
        NEEDS + PARSED + """,
medians AS (
    SELECT plan, percentile_cont(0.5) WITHIN GROUP (ORDER BY monthly_spend) AS median_spend
    FROM   parsed WHERE monthly_spend >= 0
    GROUP  BY plan
)
SELECT p.id, p.plan, p.monthly_spend,
       COALESCE(p.monthly_spend, m.median_spend)::NUMERIC(10, 2) AS spend_filled,
       p.monthly_spend IS NULL                                   AS spend_imputed
FROM   parsed p LEFT JOIN medians m USING (plan)
ORDER  BY p.id;
-- =>
""",
        caption="Chen (basic, blank) and Omar (basic, 'n/a') get the basic median, 19, and are flagged. The median ignores the negative spend, which is invalid rather than missing. The median is used instead of the mean because one huge value would drag a mean far from a typical customer, as the next section shows.",
        hl=["percentile_cont(0.5)", "COALESCE(p.monthly_spend", "IS NULL      "]),

    H2("06", "outliers", "Outliers: detect, then decide"),
    P("An outlier is a value far from the rest, and it is either an error (99999 typed for 99.99) or a real and important case (a large customer). SQL can **detect** both ways that statistics offers. The **IQR rule** flags values beyond 1.5 interquartile ranges from the quartiles and is robust to the outliers themselves. The **z-score** flags values several standard deviations from the mean, and is easily fooled when the outlier inflates the standard deviation."),
    SQLR("IQR fences and z-scores on the same values",
        NEEDS + PARSED + """,
valid AS (SELECT id, plan, monthly_spend FROM parsed WHERE monthly_spend >= 0),
fences AS (
    SELECT percentile_cont(0.25) WITHIN GROUP (ORDER BY monthly_spend) AS q1,
           percentile_cont(0.75) WITHIN GROUP (ORDER BY monthly_spend) AS q3
    FROM   valid
)
SELECT v.id, v.plan, v.monthly_spend,
       ROUND(((v.monthly_spend - AVG(v.monthly_spend) OVER ()) / STDDEV_SAMP(v.monthly_spend) OVER ())::NUMERIC, 2) AS z,
       v.monthly_spend NOT BETWEEN f.q1 - 1.5 * (f.q3 - f.q1) AND f.q3 + 1.5 * (f.q3 - f.q1)                     AS iqr_outlier
FROM   valid v CROSS JOIN fences f
ORDER  BY v.monthly_spend DESC;
-- =>
""",
        caption="The IQR rule flags both 99999 and 1250. The z-score flags neither at the usual threshold of 3: 99999 is so large that it inflates the standard deviation enough to hide itself, and 1250 looks ordinary next to it. With small samples or extreme values, prefer the IQR rule.",
        hl=["percentile_cont(0.25)", "percentile_cont(0.75)", "STDDEV_SAMP", "NOT BETWEEN"]),
    CALLOUT("mental", "Flag in SQL, decide with people",
            "Detection is mechanical; the decision is not. 99999 on a 99-a-month plan is almost certainly a typo, and 1,250 for Dalia may be a real enterprise deal. Write the flag into the cleaned table, cap values for a model with `LEAST(x, upper_fence)` if you must, and keep the raw value. Deleting outliers in the cleaning query hides the question from the people who can answer it."),

    H2("07", "quarantine", "Validate, load, and quarantine the rest"),
    P("The cleaned data goes into a table whose **constraints describe a valid row**, so nothing that breaks the rules can get in, now or later. The rows that fail go to a **quarantine** table with the reasons, instead of disappearing. The final check is reconciliation: raw rows = loaded + quarantined + removed duplicates. If the counts do not add up, the pipeline lost data somewhere."),
    SQLR("Clean table with constraints, quarantine with reasons, and the reconciliation",
        NEEDS + r"""DROP TABLE IF EXISTS signups, signups_quarantine, checked;
CREATE TABLE signups (
    email          TEXT PRIMARY KEY CHECK (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
    full_name      TEXT NOT NULL,
    country        CHAR(2),
    plan           TEXT NOT NULL CHECK (plan IN ('basic', 'pro', 'team')),
    signed_up      DATE NOT NULL,
    monthly_spend  NUMERIC(10, 2) CHECK (monthly_spend >= 0),
    spend_outlier  BOOLEAN NOT NULL
);
CREATE TABLE signups_quarantine (id INTEGER, reasons TEXT[], raw raw_signups);

CREATE TEMP TABLE checked AS
""" + PARSED + r""",
ranked AS (SELECT p.*, ROW_NUMBER() OVER (PARTITION BY email ORDER BY signed_up DESC NULLS LAST, id DESC) AS rn FROM parsed p)
SELECT r.*,
       array_remove(ARRAY[
           CASE WHEN email IS NULL THEN 'missing email' END,
           CASE WHEN email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN 'invalid email' END,
           CASE WHEN signed_up IS NULL THEN 'invalid date' END,
           CASE WHEN monthly_spend < 0 THEN 'negative spend' END
       ], NULL) AS reasons
FROM   ranked r;

INSERT INTO signups
SELECT email, full_name, country, plan, signed_up, monthly_spend, COALESCE(monthly_spend > 1000, false)
FROM   checked WHERE rn = 1 AND cardinality(reasons) = 0;
-- =>
INSERT INTO signups_quarantine
SELECT c.id, c.reasons, r FROM checked c JOIN raw_signups r USING (id)
WHERE  cardinality(c.reasons) > 0;
-- =>
SELECT id, reasons FROM signups_quarantine ORDER BY id;
-- =>
SELECT (SELECT COUNT(*) FROM raw_signups)                                       AS raw_rows,
       (SELECT COUNT(*) FROM signups)                                           AS loaded,
       (SELECT COUNT(*) FROM signups_quarantine)                                AS quarantined,
       (SELECT COUNT(*) FROM checked WHERE rn > 1 AND cardinality(reasons) = 0) AS duplicates_dropped;
-- =>
""",
        caption="Five rows loaded, five quarantined with their reasons and the whole raw row kept for whoever fixes them, and two older duplicates dropped by rule: 5 + 5 + 2 = 12. Omar was loaded with a NULL spend, because a missing spend breaks no rule; Mara's 99999 was loaded and flagged. The CHECK constraints on signups duplicate the cleaning rules on purpose. If a future change to the query lets a bad row through, the INSERT fails loudly instead of loading it. The flag uses a business threshold of 1,000 here; section 06's fences are the statistical version.",
        hl=["CHECK (email ~", "CHECK (plan IN", "CHECK (monthly_spend >= 0)", "CREATE TABLE signups_quarantine", "array_remove(ARRAY[", "FROM   checked WHERE rn = 1", "WHERE  cardinality(c.reasons) > 0"]),
    DIAGRAM("flow", "A cleaning pipeline that loses nothing",
            "Every raw row ends in exactly one of three places, and the counts prove it. The raw table is never modified, so the whole pipeline can be re-run after a rule changes.",
            nodes=[N("raw", "raw_signups", "TEXT columns, untouched"), N("std", "standardise", "trim, case, map"), N("parse", "parse", "valid → typed, else NULL"),
                   N("dedupe", "deduplicate", "ROW_NUMBER per entity"), N("ok", "signups", "constraints enforce validity", "good"),
                   N("bad", "signups_quarantine", "reasons + raw row", "crit"), N("dup", "older duplicates", "counted, not loaded", "warn")],
            edges=[["raw", "std"], ["std", "parse"], ["parse", "dedupe"], ["dedupe", "ok", "valid"], ["dedupe", "bad", "fails a rule"], ["dedupe", "dup", "rn > 1"]],
            cols=4),

    EX("Clean a supplier price feed", "intermediate", 30,
       ["A supplier sends a weekly price file that lands in `raw_prices`. Copy this setup into the pad and run it first:",
        {"t": "code", "lang": "sql", "title": "raw_prices", "run": False, "code": """DROP TABLE IF EXISTS raw_prices;
CREATE TABLE raw_prices (sku TEXT, product TEXT, price TEXT, currency TEXT, valid_from TEXT);
INSERT INTO raw_prices VALUES
 (' kt-100', 'Kettle',     '32.00',   'EUR', '2025-04-01'),
 ('KT-100',  'Kettle',     '33.50',   'eur', '2025-04-08'),
 ('TS-200',  'Toaster',    '€45',     'EUR', '2025-04-01'),
 ('DL-300',  'Desk lamp',  '27,50',   'EUR', '01/04/2025'),
 ('NB-400',  'Notebook',   '',        'EUR', '2025-04-01'),
 ('HP-500',  'Headphones', '89.00',   'USD', '2025-04-01'),
 ('GC-600',  'Gift card',  '-25',     'EUR', '2025-04-01'),
 ('ts-200 ', 'Toaster',    '44.00',   'EUR', '2025-04-15');"""},
        "Prices use a comma or a point as the decimal separator; dates are ISO or DD/MM/YYYY; only EUR prices are accepted."],
       ["Normalise sku with trim and upper case; parse price after removing € and turning a decimal comma into a point; parse valid_from in both formats",
        "Valid rows: a parsed price greater than 0, currency EUR (any case), a parsed date",
        "Return the latest valid price per sku: sku, price (NUMERIC(8,2)), valid_from, ordered by sku, and use Check",
        "Bonus: a second query listing the rows rejected and why"],
       "Normalise first, then parse, then filter, then pick the newest row per sku with ROW_NUMBER() OVER (PARTITION BY sku ORDER BY valid_from DESC). A decimal comma becomes a point with replace(price, ',', '.').",
       solution_sql("Latest valid price per sku", r"""
DROP TABLE IF EXISTS raw_prices;
CREATE TABLE raw_prices (sku TEXT, product TEXT, price TEXT, currency TEXT, valid_from TEXT);
INSERT INTO raw_prices VALUES
 (' kt-100', 'Kettle',     '32.00',   'EUR', '2025-04-01'),
 ('KT-100',  'Kettle',     '33.50',   'eur', '2025-04-08'),
 ('TS-200',  'Toaster',    '€45',     'EUR', '2025-04-01'),
 ('DL-300',  'Desk lamp',  '27,50',   'EUR', '01/04/2025'),
 ('NB-400',  'Notebook',   '',        'EUR', '2025-04-01'),
 ('HP-500',  'Headphones', '89.00',   'USD', '2025-04-01'),
 ('GC-600',  'Gift card',  '-25',     'EUR', '2025-04-01'),
 ('ts-200 ', 'Toaster',    '44.00',   'EUR', '2025-04-15');

WITH norm AS (
    SELECT upper(trim(sku))                                                         AS sku,
           replace(regexp_replace(price, '[€\s]', '', 'g'), ',', '.')               AS price_txt,
           upper(trim(currency))                                                    AS currency,
           regexp_replace(trim(valid_from), '^(\d{2})/(\d{2})/(\d{4})$', '\3-\2-\1') AS date_txt
    FROM   raw_prices
),
parsed AS (
    SELECT sku, currency,
           CASE WHEN price_txt ~ '^-?\d+(\.\d+)?$' THEN price_txt::NUMERIC(8, 2) END              AS price,
           CASE WHEN date_txt ~ '^\d{4}-\d{2}-\d{2}$' AND pg_input_is_valid(date_txt, 'date')
                THEN date_txt::DATE END                                                           AS valid_from
    FROM   norm
),
ranked AS (
    SELECT *, ROW_NUMBER() OVER (PARTITION BY sku ORDER BY valid_from DESC) AS rn
    FROM   parsed
    WHERE  price > 0 AND currency = 'EUR' AND valid_from IS NOT NULL
)
SELECT sku, price, valid_from FROM ranked WHERE rn = 1 ORDER BY sku;
-- =>
""", [P("**Normalising the sku first is what makes TS-200 one product:** 'TS-200' and 'ts-200 ' collapse, and the 15 April price wins. Without it the report would show two toaster prices."),
      P("**Three rows drop out, each for a different rule.** The notebook has no price, the headphones are in USD, and the gift card's price is negative. A real pipeline writes them to a quarantine table, as section 07 does."),
      P("**The decimal comma is replaced after € is removed** and before the numeric test. If you swap those steps, '27,50' fails the pattern and the desk lamp disappears without a trace.")]),
       kind="Build"),

    CALLOUT("scenario", "Incident: revenue that doubled overnight",
            "**Symptom.** A dashboard showed monthly recurring revenue up 40% in a week with no change in sign-ups. Finance noticed before the board meeting, barely.",
            "**Mechanism.** A new import source sent amounts in cents. The cleaning query cast them straight to NUMERIC, and a handful of 9900s sat beside thousands of 99s. Nobody had an outlier flag, and the mean, which the dashboard used, moved; the median would have hardly changed.",
            "**Fix.** Every cleaning step now writes per-source profiles (count, median, IQR fences) and fails the load when a source's median moves more than a set amount. Amounts carry a unit column. Outliers are flagged, not silently loaded, and the dashboard shows the median beside the mean."),
]

L = lesson(
    "7.6",
    lede="**Cleaning is where most of the time in a data project goes, and most of it can be done in SQL, next to the data.** This lesson takes a deliberately messy sign-ups table through the whole routine: profile it, standardise text, parse types without crashing, remove duplicates by an explicit rule, deal with missing values and outliers, and load the result into a constrained table. Every rejected row goes to quarantine with its reasons, and the counts must reconcile.",
    objectives=[
        "Profile a raw table for completeness, distinctness and malformed values in one query",
        "Standardise text with trim, lower, regexp_replace and a mapping table, and turn blanks into NULL",
        "Parse dates and numbers safely with patterns and pg_input_is_valid, turning failures into NULL",
        "Remove duplicates by an explicit survivor rule, and choose how to handle missing values",
        "Detect outliers with IQR fences and z-scores, then load clean rows and quarantine the rest with reasons",
    ],
    prerequisites=["2.6", "3.2", "1.5"],
    blocks=blocks,
    takeaways=[
        "**Profile before you clean:** counts of present, distinct and malformed values tell you what to fix and prove you fixed it.",
        "**Land raw data as TEXT and never modify it;** cleaning reads from it, so the pipeline can always be re-run.",
        "**Map variants through a lookup table, not a long CASE:** an unmapped value comes out as NULL, where you can see it.",
        "**Turn blanks into NULL early** with NULLIF(trim(x), ''), so 'unknown' has one representation.",
        "**Parse with a pattern and pg_input_is_valid** (TRY_CAST elsewhere); a bad value becomes NULL instead of stopping the query.",
        "**PostgreSQL accepts 'yesterday' as a date, and reads 05/01 by DateStyle;** convert ambiguous formats by an explicit rule.",
        "**Duplicates appear only after standardising;** the survivor rule is a business decision, written into the ORDER BY of ROW_NUMBER.",
        "**Impute with a robust statistic and always flag it.** An unflagged imputed value cannot be told from a measured one.",
        "**IQR fences resist outliers; z-scores can be fooled by the outlier they should catch.**",
        "**Load into a constrained table, quarantine the rejects with reasons, and reconcile the counts.**",
    ],
    quiz=[
        Q("Why does the cleaning query check the ISO pattern before `pg_input_is_valid(x, 'date')`?",
          ["pg_input_is_valid only works on ISO-format strings", "The parser accepts words like 'yesterday'", "Checking the pattern first makes the query run faster", "Dates written with slashes always raise an error"], 1,
          "PostgreSQL's date input accepts special values such as 'today', 'yesterday' and 'epoch', and reads slashed dates by DateStyle. A validity test alone would accept them; requiring the YYYY-MM-DD shape first rejects them."),
        Q("On the valid spends (including 99999 and 1250), which detection rule flags both large values?",
          ["The z-score rule, with a threshold of 3", "The IQR rule with 1.5 × IQR fences", "Neither rule flags either value here", "Both rules flag both values equally"], 1,
          "The quartiles barely move when one value is extreme, so the IQR fences stay tight and both values fall outside. The 99999 inflates the standard deviation so much that no z-score reaches 3, which is the weakness of z-scores on small samples."),
        Q("Two rows share an email after normalising. What decides which one the cleaned table keeps?",
          ["The database keeps whichever row it happened to read first", "A business rule written into ROW_NUMBER's ORDER BY", "Whichever row has fewer NULL values in it", "Both rows are kept, as DISTINCT handles them"], 1,
          "ROW_NUMBER() OVER (PARTITION BY email ORDER BY …) numbers each email's rows in the order you specify, and rn = 1 survives. The ORDER BY is the survivor rule (latest sign-up here), and it must come from the business, because the rows can differ in meaningful ways."),
        Q("The reconciliation shows raw 12, loaded 5, quarantined 5, duplicates dropped 1. What does that tell you?",
          ["The pipeline is correct, since the counts are close", "One row was lost: 5 + 5 + 1 is 11, not 12", "The quarantine table holds one row too many", "The raw table must have changed during the run"], 1,
          "Every raw row must end in exactly one place, so the parts must sum to the whole. A gap of one means a row matched none of the paths, for example a duplicate that was dropped but not counted, and the pipeline is not trustworthy until it is found."),
    ],
    interview=[
        IQ("core", "How do you remove duplicate rows in SQL, keeping one per key?",
           "Rank the rows within each key with ROW_NUMBER() OVER (PARTITION BY key ORDER BY survivor rule), and keep rn = 1, either in a SELECT or by deleting rn > 1. The survivor rule, such as latest update or most complete row, belongs in the ORDER BY with a unique tie-breaker. PostgreSQL's DISTINCT ON does the same in one clause. Before any of it, normalise the key, or ' A@x.com' and 'a@x.com' stay separate.",
           "Asking what makes two rows 'the same' and which copy should survive, before writing SQL, is what interviewers want to hear."),
        IQ("core", "A column of dates arrives as text in several formats. How do you convert it safely?",
           "Leave the raw column untouched. Convert each known format explicitly, for example rewriting DD/MM/YYYY to ISO with a regex, then cast only values that match the ISO pattern and pass pg_input_is_valid (TRY_CAST in SQL Server or Snowflake), so failures become NULL instead of errors. Count the NULLs per source and send them to quarantine with the raw value. Never rely on the server's DateStyle to guess 05/01.",
           "Mentioning that the format is a property of the source, so the rule should be per source, shows experience."),
        IQ("advanced", "How would you detect outliers in a column using only SQL?",
           "Compute quartiles with percentile_cont(0.25) and (0.75) WITHIN GROUP, and flag values beyond Q1 − 1.5·IQR or Q3 + 1.5·IQR; partition by a segment if 'normal' differs between groups. A z-score from AVG and STDDEV OVER () works for large, roughly normal data, but a single extreme value inflates the standard deviation and can hide itself. I would flag rather than delete, keep the raw value, and send borderline cases for review.",
           "The point about z-scores hiding their own outlier, with an example, is the sign of someone who has actually tried both."),
    ],
)

emit(L, "courses/sql/lessons/07_patterns/7.6.js", "Cleaning Data in SQL")
