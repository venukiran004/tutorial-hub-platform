"""Lesson 0.2 — Your First Queries: Reading One Table."""
from sqlkit import (CALLOUT, DIAGRAM, DL, EX, GRID, H2, IQ, P, Q, SQL, TABLE, emit, grid_frame, lesson,
                    rows, solution_sql)


def rowtone(idx, ncols):
    return [[r, c] for r in idx for c in range(ncols)]


# ------------------------------------------------------- the pipeline trace
fa, ra = rows("SELECT product_id, name, category, unit_price FROM products ORDER BY product_id;")
keep = [i for i, r in enumerate(ra) if float(r[3]) < 40]
fs, rs = rows("SELECT product_id, name, category, unit_price FROM products WHERE unit_price < 40 ORDER BY unit_price DESC;")
fl, rl = rows("SELECT name, unit_price FROM products WHERE unit_price < 40 ORDER BY unit_price DESC LIMIT 3;")
assert len(rs) == len(keep) == 4 and len(rl) == 3

PIPE = GRID(
    "SELECT name, unit_price FROM products WHERE unit_price < 40 ORDER BY unit_price DESC LIMIT 3",
    "The engine reads the clauses in a different order from the one you write them in: FROM, then WHERE, then SELECT, then ORDER BY, then LIMIT. Each frame is the working table after one step, taken from the real query.",
    [
        grid_frame(fa, ra, "FROM products: all six rows, in no promised order. Everything that follows works on this table."),
        grid_frame(fa, ra, "WHERE unit_price < 40 tests each row on its own. Four rows pass; the toaster (45.00) and the headphones (89.00) are dropped before anything else happens.",
                   good=rowtone(keep, len(fa)), dim=rowtone([i for i in range(len(ra)) if i not in keep], len(fa))),
        grid_frame(fs, rs, "ORDER BY unit_price DESC sorts the survivors, most expensive first. Sorting needs the whole filtered set, which is why it comes after WHERE.",
                   accent=[[i, 3] for i in range(len(rs))]),
        grid_frame(fl, rl, "SELECT keeps two columns, and LIMIT 3 keeps the first three sorted rows. Without the ORDER BY, 'the first three' would be any three.",
                   good=rowtone(range(len(rl)), len(fl))),
    ],
    hint="Step through the clauses in the order the engine applies them.")

blocks = [
    H2("01", "select", "SELECT and FROM: which columns, from which table"),
    P("Every query that reads data starts with two clauses. `FROM` names the table and `SELECT` names the columns you want back. `SELECT *` means every column, which is handy while you explore and a bad habit in code you keep. Columns can be **expressions** (arithmetic, text joined with `||`, function calls), and `AS` gives a result column its name."),
    SQL("Columns, expressions and aliases",
        """
SELECT name, unit_price FROM products;
-- =>
SELECT name,
       unit_price,
       unit_price * 1.2          AS price_with_vat,
       'SKU-' || product_id      AS sku,
       UPPER(name)               AS shouting
FROM   products;
-- =>
""",
        caption="The second query computes three new columns for every row; nothing in the table changes. `AS` names a result column, and the name exists only in the result. Text literals use single quotes; double quotes are for names (1.1).",
        hl=[1, 9, 10, 11]),
    CALLOUT("trap", "Integer division drops the fraction",
            "`SELECT 7 / 2` returns 3 in PostgreSQL, because both sides are integers. Make one side a decimal (`7 / 2.0`, or `qty * 1.0 / n`) whenever a ratio is the point. MySQL and DuckDB return 3.5 for the same expression, which is why a query can be right on one engine and wrong on another (6.7)."),

    H2("02", "where", "WHERE: keeping the rows you want"),
    P("`WHERE` keeps the rows for which a condition is **true**. Comparisons are `=`, `<>` (or `!=`), `<`, `<=`, `>` and `>=`. They work on numbers, text (alphabetical order) and dates (written as `'2025-02-01'`). `AND`, `OR` and `NOT` combine conditions."),
    SQL("Comparisons and combined conditions",
        """
SELECT name, country, tier FROM customers WHERE country = 'DE';
-- =>
SELECT name, signed_up FROM customers WHERE signed_up >= '2025-02-01';
-- =>
SELECT name, country, tier FROM customers WHERE tier = 'plus' AND country <> 'GB';
-- =>
""",
        caption="The last query returns Mara but not Dalia, although Dalia is a plus customer whose country is not GB. Her country is NULL, so `country <> 'GB'` is unknown rather than true, and WHERE keeps only true. Lesson 1.2 is about exactly this.",
        hl=[5]),
    PIPE,
    P("`AND` binds more tightly than `OR`, the way multiplication binds more tightly than addition. A condition that mixes them without parentheses usually means something other than what its author intended."),
    SQL("The same words, two meanings",
        """
-- intended: plus customers who live in DE or GB
SELECT name, country, tier FROM customers
WHERE  country = 'DE' OR country = 'GB' AND tier = 'plus';
-- =>
SELECT name, country, tier FROM customers
WHERE  (country = 'DE' OR country = 'GB') AND tier = 'plus';
-- =>
""",
        caption="The first query reads as `country = 'DE' OR (country = 'GB' AND tier = 'plus')`, so it returns Bruno, a standard customer. Parentheses make the intent explicit. Use them whenever AND and OR appear together, even when the default happens to be right.",
        hl=[3, 6]),

    H2("03", "lists", "Lists, ranges, patterns and missing values"),
    TABLE(["Operator", "Means", "Example"],
          [["IN (…)", "equal to any value in the list", "country IN ('DE', 'FR')"],
           ["BETWEEN a AND b", "a ≤ value ≤ b, both ends included", "unit_price BETWEEN 25 AND 45"],
           ["LIKE", "text pattern: % is any run of characters, _ is exactly one", "name LIKE 'T%'"],
           ["ILIKE", "LIKE ignoring case (PostgreSQL)", "name ILIKE '%lamp%'"],
           ["IS NULL / IS NOT NULL", "the value is (not) missing", "category IS NULL"]]),
    SQL("Four shorthands, and the test for a missing value",
        """
SELECT name, country FROM customers WHERE country IN ('DE', 'FR', 'ES');
-- =>
SELECT name, unit_price FROM products WHERE unit_price BETWEEN 25 AND 45;
-- =>
SELECT name FROM products WHERE name LIKE '_e%';
-- =>
SELECT name FROM products WHERE name LIKE 't%';
-- =>
SELECT name FROM products WHERE name ILIKE 't%';
-- =>
SELECT name, category FROM products WHERE category IS NULL;
-- =>
""",
        caption="BETWEEN includes both ends, so the gift card at exactly 25.00 and the toaster at exactly 45.00 are in. `'_e%'` means any one character, then an e, then anything. LIKE is case-sensitive in PostgreSQL, so `'t%'` finds nothing, and ILIKE finds Toaster.",
        hl=[3, 5, 7, 9]),
    CALLOUT("trap", "`= NULL` is never true",
            "NULL means unknown, and comparing anything with an unknown gives unknown, not true or false. So `WHERE category = NULL` returns no rows, even though the gift card's category is NULL, and PostgreSQL gives no warning. The only tests for a missing value are `IS NULL` and `IS NOT NULL`.",
            SQL("Zero rows, then one", """
SELECT COUNT(*) FROM products WHERE category = NULL;
-- =>
SELECT COUNT(*) FROM products WHERE category IS NULL;
-- =>
""")),

    H2("04", "order", "ORDER BY, LIMIT and DISTINCT"),
    P("A table has no order, so a query's rows come back in whatever order is cheapest unless `ORDER BY` names one. `ASC` (the default) sorts up and `DESC` sorts down. A second key breaks ties in the first. `LIMIT n` keeps the first n rows of the sorted result and `OFFSET k` skips k first. `DISTINCT` removes duplicate result rows."),
    SQL("Sorting, trimming and de-duplicating",
        """
SELECT name, department, salary FROM employees ORDER BY department, salary DESC;
-- =>
SELECT name, salary FROM employees ORDER BY salary DESC LIMIT 3;
-- =>
SELECT name, salary FROM employees ORDER BY salary DESC, name LIMIT 3 OFFSET 3;
-- =>
SELECT DISTINCT department FROM employees ORDER BY department;
-- =>
""",
        caption="Quentin and Rosa both earn 125,000. In the third query `name` breaks the tie, so the page is the same on every run; without it, which of the two lands on this page is not guaranteed (1.1). DISTINCT applies to the whole result row, which here is one column.",
        hl=[1, 5, 7]),

    H2("05", "case", "CASE: a value chosen by condition"),
    P("`CASE` is SQL's if/else. It checks its `WHEN` conditions in order and returns the value of the first one that is true, or the `ELSE` value (NULL if there is no ELSE). It works anywhere a value can go: in SELECT, in ORDER BY, and inside aggregates (1.4)."),
    SQL("Price bands",
        """
SELECT name,
       unit_price,
       CASE WHEN unit_price < 10 THEN 'budget'
            WHEN unit_price < 40 THEN 'mid'
            ELSE 'premium'
       END AS band
FROM   products
ORDER  BY unit_price;
-- =>
""",
        caption="The kettle (32.00) is checked against `< 10` first, which is false, then `< 40`, which is true: 'mid'. Order the WHEN branches from the most specific, because the first true one wins.",
        hl=[3, 4, 5]),

    H2("06", "summaries", "Summaries: COUNT, SUM, AVG and GROUP BY"),
    P("An **aggregate** turns many rows into one value: `COUNT(*)` counts rows, `COUNT(col)` counts non-NULL values, and `SUM`, `AVG`, `MIN` and `MAX` do what their names say, skipping NULLs. `GROUP BY` splits the rows into groups first and returns one row per group. `HAVING` then filters those groups, because `WHERE` ran before any group existed."),
    SQL("One number, then one row per group",
        """
SELECT COUNT(*) AS customers, COUNT(country) AS with_country FROM customers;
-- =>
SELECT status, COUNT(*) AS orders FROM orders GROUP BY status ORDER BY orders DESC;
-- =>
SELECT department, COUNT(*) AS people, AVG(salary)::INTEGER AS avg_salary, MAX(salary) AS top
FROM   employees
GROUP  BY department
HAVING COUNT(*) > 1
ORDER  BY avg_salary DESC;
-- =>
""",
        caption="COUNT(*) is 8 but COUNT(country) is 7: Dalia's NULL is not counted. HAVING drops the exec department, which has one person. `::INTEGER` rounds the average to a whole number for display. Lessons 2.4 and 2.5 go further.",
        hl=[1, 7]),
    CALLOUT("mental", "The written order and the run order",
            "You write `SELECT … FROM … WHERE … GROUP BY … HAVING … ORDER BY … LIMIT`. The engine runs FROM, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, LIMIT. When a query surprises you, read it in the run order and count the rows at each step. Lesson 1.1 builds the whole course on this one idea."),

    EX("Five questions about the shop", "beginner", 20,
       ["Write one query for each question. Use Check after each one: it compares your result with the reference, row by row, without showing you the reference query.",
        "1. Customers in GB or DE who signed up in 2025: name, country and signed_up, oldest sign-up first.",
        "2. Products priced from 25 to 45 inclusive: name and unit_price, cheapest first, then by name.",
        "3. The number of orders in each status, most frequent first, then by status.",
        "4. The three highest-paid employees outside engineering: name, department and salary.",
        "5. Each department's total salary bill, only for departments whose bill is over 300,000, largest first."],
       ["Five separate queries, each ending with the ORDER BY the question asks for",
        "Dates compare as text in ISO format: `signed_up >= '2025-01-01'`",
        "Use parentheses whenever AND and OR are mixed"],
       "Question 1 needs `(country = 'GB' OR country = 'DE') AND signed_up >= '2025-01-01'`, or `country IN ('GB', 'DE')`, which needs no parentheses. Question 5 filters on SUM(salary), so the filter belongs in HAVING.",
       solution_sql("All five", """
SELECT name, country, signed_up FROM customers
WHERE  country IN ('GB', 'DE') AND signed_up >= '2025-01-01'
ORDER  BY signed_up;
-- =>

SELECT name, unit_price FROM products
WHERE  unit_price BETWEEN 25 AND 45
ORDER  BY unit_price, name;
-- =>

SELECT status, COUNT(*) AS orders FROM orders
GROUP  BY status
ORDER  BY orders DESC, status;
-- =>

SELECT name, department, salary FROM employees
WHERE  department <> 'engineering'
ORDER  BY salary DESC
LIMIT  3;
-- =>

SELECT department, SUM(salary) AS salary_bill FROM employees
GROUP  BY department
HAVING SUM(salary) > 300000
ORDER  BY salary_bill DESC;
-- =>
""", [P("**Question 1:** Asha (GB) signed up in 2024 and Bruno (DE) in December 2024, so the date condition removes both. `IN` avoids the AND/OR precedence trap altogether."),
      P("**Question 3:** refunded and cancelled tie at one order each, which is why the question names a second sort key. Without it the two could come back in either order, and a check that compares row order, like a test in CI, would fail at random."),
      P("**Question 5:** sales has four people and a bill of 363,000; exec's single salary (190,000) is under the bar. Writing `WHERE SUM(salary) > 300000` would fail, because WHERE runs before the groups exist.")]),
       kind="Build"),

    EX("Fix the mailing list", "beginner", 10,
       ["Marketing asked for 'plus-tier customers in Germany or Great Britain'. This query went out, and Bruno, a standard-tier customer, received the plus-tier offer.",
        {"t": "code", "lang": "sql", "title": "The query that was sent", "run": False,
         "code": "SELECT name, country, tier FROM customers\nWHERE  tier = 'plus' AND country = 'GB' OR country = 'DE';"},
        "Explain why Bruno is in the result, then write the query marketing meant."],
       ["Return name, country and tier of the intended customers, ordered by name",
        "State how PostgreSQL grouped the original conditions"],
       "AND is evaluated before OR. Put brackets around the part that should be evaluated together.",
       solution_sql("The corrected query", """
SELECT name, country, tier FROM customers
WHERE  tier = 'plus' AND (country = 'GB' OR country = 'DE')
ORDER  BY name;
-- =>
""", [P("**The original reads as `(tier = 'plus' AND country = 'GB') OR country = 'DE'`**, so every German customer qualifies whatever their tier: Bruno and Mara. Asha qualifies through the first half."),
      P("**The fix brackets the OR.** `country IN ('GB', 'DE')` says the same thing more briefly and cannot be mis-grouped.")]),
       kind="Debug"),

    CALLOUT("scenario", "Incident: the discount that went to everyone in one country",
            "**Symptom.** A loyalty discount meant for premium customers in two countries was emailed to every customer in one of them. Redemptions were four times the forecast before anyone looked at the list.",
            "**Mechanism.** The audience query was `WHERE tier = 'premium' AND country = 'X' OR country = 'Y'`. AND binds before OR, so every customer in Y qualified whatever their tier. The query ran without error and returned a plausible number of rows, so nobody checked it.",
            "**Fix.** Mixed AND/OR conditions now always carry parentheses, and audience queries go through review with a count by tier attached. A count by tier showed standard-tier customers immediately, which is the check that would have caught it."),
]

L = lesson(
    "0.2",
    lede="**Most SQL you will ever write reads one table and asks it a precise question.** Which columns, which rows, in what order, how many, and summarised how? This lesson covers every clause you need for that: SELECT, FROM, WHERE and its operators, ORDER BY, LIMIT, DISTINCT, CASE, and your first aggregates. Every example runs on the shop, and every result shown is the one the query returned.",
    objectives=[
        "Select columns and computed expressions from a table, and name them with AS",
        "Filter rows with comparisons, AND, OR, NOT, IN, BETWEEN, LIKE and IS NULL, using parentheses to fix the meaning",
        "Sort with ORDER BY on several keys, trim with LIMIT and OFFSET, and remove duplicates with DISTINCT",
        "Turn conditions into values with CASE",
        "Summarise rows with COUNT, SUM, AVG, MIN and MAX, per group with GROUP BY, filtered with HAVING",
    ],
    prerequisites=["0.1"],
    blocks=blocks,
    takeaways=[
        "**SELECT chooses columns and FROM chooses the table.** Expressions and AS create new result columns without changing the table.",
        "**WHERE keeps the rows whose condition is true.** False and unknown (NULL) are both dropped.",
        "**AND binds before OR.** Use parentheses whenever both appear.",
        "**IN, BETWEEN (inclusive) and LIKE are shorthands;** `IS NULL` is the only test for a missing value.",
        "**Rows have no order until ORDER BY.** Add a tie-breaker so LIMIT and OFFSET return the same rows every time.",
        "**DISTINCT removes duplicate result rows**, comparing every selected column.",
        "**CASE returns the value of the first true WHEN.** Order the branches from most to least specific.",
        "**COUNT(*) counts rows, COUNT(col) counts non-NULL values**, and the other aggregates skip NULLs.",
        "**WHERE filters rows before grouping; HAVING filters groups after it.**",
    ],
    quiz=[
        Q("`WHERE country = 'DE' OR country = 'GB' AND tier = 'plus'` returns Bruno, a standard customer in DE. Why?",
          ["OR is evaluated before AND, which changes the groups", "AND binds first, so any DE customer qualifies", "The comparison with 'DE' ignores the letter case", "Bruno's tier value is stored with trailing spaces"], 1,
          "AND has higher precedence, so the condition is country = 'DE' OR (country = 'GB' AND tier = 'plus'). Every German customer satisfies the first half on its own. Parentheses around the OR give the intended meaning."),
        Q("`SELECT COUNT(*) FROM products WHERE category = NULL` returns 0, yet the gift card has no category. Why?",
          ["The gift card's category is an empty string", "A comparison with NULL is unknown, never true", "COUNT(*) skips rows that contain any NULL value", "The products table is cached and out of date"], 1,
          "NULL means unknown, and a comparison with an unknown is itself unknown. WHERE keeps only rows where the condition is true, so none survive. `category IS NULL` is the correct test and returns 1."),
        Q("`ORDER BY salary DESC LIMIT 3 OFFSET 3` can show Rosa on one run and Quentin on another. What fixes it?",
          ["Add a unique tie-breaker such as name after salary", "Replace OFFSET with a WHERE condition on salary", "Sort ascending instead, because DESC sorting is unstable in SQL", "Wrap the whole query in SELECT DISTINCT"], 0,
          "Quentin and Rosa tie on salary, and ORDER BY promises nothing about the order of tied rows. A second key that is unique (name here, the primary key in general) fixes the order and therefore the page."),
        Q("Which query lists departments whose average salary is above 100,000?",
          ["WHERE AVG(salary) > 100000 GROUP BY department", "GROUP BY department HAVING AVG(salary) > 100000", "GROUP BY department WHERE AVG(salary) > 100000", "SELECT DISTINCT department WHERE salary > 100000"], 1,
          "The average exists only after GROUP BY has formed the groups, and HAVING is the clause that filters groups. WHERE runs before grouping and cannot contain an aggregate, and it must come before GROUP BY anyway."),
    ],
    interview=[
        IQ("core", "What is the difference between COUNT(*), COUNT(column) and COUNT(DISTINCT column)?",
           "COUNT(*) counts rows, whatever they contain. COUNT(column) counts rows where that column is not NULL. COUNT(DISTINCT column) counts the different non-NULL values. On the shop's customers they give 8, 7 and 5 for country: eight customers, seven with a country, five different countries.",
           "Giving the three numbers on one example shows you have run it rather than memorised it. Mention that SUM and AVG also skip NULLs, so AVG(x) is not SUM(x) / COUNT(*) when x has gaps."),
        IQ("core", "How do you return the top three products by price, and what can go wrong?",
           "`ORDER BY unit_price DESC LIMIT 3`. Two things go wrong. If prices tie at the boundary, which tied row is included is arbitrary, so add a unique tie-breaker or use `FETCH FIRST 3 ROWS WITH TIES` to include all of them. And LIMIT is spelt TOP in SQL Server and FETCH FIRST in the standard and in Oracle.",
           "Raising the tie at the cut-off unprompted is what interviewers are listening for; the dialect note is a bonus."),
        IQ("core", "Why does `WHERE salary * 12 AS annual > 1000000` not work, and what does?",
           "An alias belongs to the SELECT list and cannot be defined in WHERE. Even `SELECT salary * 12 AS annual … WHERE annual > 1000000` fails, because WHERE is evaluated before SELECT, so the alias does not exist yet. Repeat the expression in WHERE, or compute it in a subquery or CTE and filter outside.",
           "Explaining it with the evaluation order (FROM, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, LIMIT) rather than as a syntax rule is the strong version."),
    ],
)

emit(L, "courses/sql/lessons/00_start/0.2.js", "Your First Queries")
