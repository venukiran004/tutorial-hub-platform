"""Lesson 8.4 — Project: A Small Warehouse (star schema, SCD2, incremental loads)."""
from functools import partial
from sqlkit import (CALLOUT, DIAGRAM, EX, GRID, H2, IQ, N, P, Q, SQL, TABLE, emit, grid_frame, lesson,
                    rows, solution_sql)

SETUP = """DROP MATERIALIZED VIEW IF EXISTS dw_monthly_sales;
DROP TABLE IF EXISTS dw_fact_sales, dw_dim_customer, dw_dim_product, dw_dim_date, dw_batches,
                     src_order_items, src_orders, src_products, src_customers;

-- The source: a copy of the shop's tables, standing in for its production database.
CREATE TABLE src_customers   AS SELECT * FROM customers;
CREATE TABLE src_products    AS SELECT * FROM products;
CREATE TABLE src_orders      AS SELECT * FROM orders;
CREATE TABLE src_order_items AS SELECT * FROM order_items;

-- The warehouse: three dimensions, one fact table, and a log of loads.
CREATE TABLE dw_dim_date (
    date_key    INTEGER PRIMARY KEY,               -- 20250315
    full_date   DATE NOT NULL UNIQUE,
    year        INTEGER NOT NULL,
    quarter     INTEGER NOT NULL,
    month       INTEGER NOT NULL,
    month_name  TEXT NOT NULL,
    iso_week    INTEGER NOT NULL,
    is_weekend  BOOLEAN NOT NULL
);
CREATE TABLE dw_dim_product (
    product_key INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id  INTEGER NOT NULL UNIQUE,           -- the source's key: the natural key
    name        TEXT NOT NULL,
    category    TEXT
);
CREATE TABLE dw_dim_customer (                    -- type 2: one row per version of a customer
    customer_key INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    customer_id  INTEGER NOT NULL,
    name         TEXT NOT NULL,
    country      TEXT,
    tier         TEXT NOT NULL,
    valid_from   DATE NOT NULL,
    valid_to     DATE NOT NULL DEFAULT '9999-12-31',
    is_current   BOOLEAN NOT NULL DEFAULT true,
    CHECK (valid_to > valid_from)
);
CREATE UNIQUE INDEX one_current_version ON dw_dim_customer (customer_id) WHERE is_current;
CREATE TABLE dw_fact_sales (                      -- grain: one row per order line
    order_id     INTEGER NOT NULL,
    product_key  INTEGER NOT NULL REFERENCES dw_dim_product,
    customer_key INTEGER NOT NULL REFERENCES dw_dim_customer,
    date_key     INTEGER NOT NULL REFERENCES dw_dim_date,
    qty          INTEGER NOT NULL,
    unit_price   NUMERIC(8, 2) NOT NULL,
    revenue      NUMERIC(10, 2) NOT NULL,
    status       TEXT NOT NULL,
    PRIMARY KEY (order_id, product_key)
);
CREATE TABLE dw_batches (batch_id INTEGER PRIMARY KEY, loaded_through TIMESTAMP NOT NULL);

-- The date dimension is generated, not loaded: one row per day.
INSERT INTO dw_dim_date
SELECT to_char(d, 'YYYYMMDD')::int, d, EXTRACT(YEAR FROM d), EXTRACT(QUARTER FROM d), EXTRACT(MONTH FROM d),
       to_char(d, 'FMMonth'), EXTRACT(WEEK FROM d), EXTRACT(ISODOW FROM d) IN (6, 7)
FROM   generate_series(DATE '2024-11-01', DATE '2025-12-31', INTERVAL '1 day') AS g(d);

-- Batch 1, the initial load: everything up to the end of March.
INSERT INTO dw_dim_product (product_id, name, category)
SELECT product_id, name, category FROM src_products ORDER BY product_id;
INSERT INTO dw_dim_customer (customer_id, name, country, tier, valid_from)
SELECT customer_id, name, country, tier, signed_up FROM src_customers ORDER BY customer_id;
INSERT INTO dw_fact_sales
SELECT o.order_id, p.product_key, c.customer_key, to_char(o.placed_at, 'YYYYMMDD')::int,
       i.qty, i.unit_price, i.qty * i.unit_price, o.status
FROM   src_orders o
JOIN   src_order_items i ON i.order_id = o.order_id
JOIN   dw_dim_product p  ON p.product_id = i.product_id
JOIN   dw_dim_customer c ON c.customer_id = o.customer_id
                        AND o.placed_at::date >= c.valid_from AND o.placed_at::date < c.valid_to
WHERE  o.placed_at <= TIMESTAMP '2025-03-31 23:59:59';
INSERT INTO dw_batches VALUES (1, '2025-03-31 23:59:59');"""

SRC_CHANGES = """-- Meanwhile, in the shop's own database (the source), during the first days of April:
UPDATE src_customers SET country = 'IE'    WHERE customer_id = 1;    -- Asha moves to Ireland
UPDATE src_customers SET tier    = 'plus'  WHERE customer_id = 2;    -- Bruno upgrades
UPDATE src_products  SET category = 'gifts' WHERE product_id = 15;   -- a missing category is fixed
UPDATE src_orders    SET status  = 'refunded' WHERE order_id = 110;  -- a March order is refunded
INSERT INTO src_orders      VALUES (112, 1, '2025-04-05 10:20:00', 'paid');
INSERT INTO src_order_items VALUES (112, 14, 1, 89.00);"""

LOAD_PRODUCTS = """-- Type 1 dimension: overwrite in place
MERGE INTO dw_dim_product d
USING src_products s ON d.product_id = s.product_id
WHEN MATCHED AND (d.name, d.category) IS DISTINCT FROM (s.name, s.category) THEN
     UPDATE SET name = s.name, category = s.category
WHEN NOT MATCHED THEN
     INSERT (product_id, name, category) VALUES (s.product_id, s.name, s.category);"""

EXPIRE = """-- Type 2 dimension, step 1: close the current version of every customer that changed
UPDATE dw_dim_customer d
SET    valid_to = DATE '2025-04-05', is_current = false
FROM   src_customers s
WHERE  d.customer_id = s.customer_id AND d.is_current
  AND  (d.name, d.country, d.tier) IS DISTINCT FROM (s.name, s.country, s.tier);"""

NEW_VERSIONS = """-- Type 2 dimension, step 2: add a current version for every customer who has none
INSERT INTO dw_dim_customer (customer_id, name, country, tier, valid_from)
SELECT s.customer_id, s.name, s.country, s.tier, DATE '2025-04-05'
FROM   src_customers s
WHERE  NOT EXISTS (SELECT 1 FROM dw_dim_customer d WHERE d.customer_id = s.customer_id AND d.is_current)
ORDER  BY s.customer_id;"""

LOAD_FACTS = """-- Facts: new orders since the last load, plus a 30-day look-back for orders that changed
MERGE INTO dw_fact_sales f
USING (SELECT o.order_id, p.product_key, c.customer_key, to_char(o.placed_at, 'YYYYMMDD')::int AS date_key,
              i.qty, i.unit_price, i.qty * i.unit_price AS revenue, o.status
       FROM   src_orders o
       JOIN   src_order_items i ON i.order_id = o.order_id
       JOIN   dw_dim_product p  ON p.product_id = i.product_id
       JOIN   dw_dim_customer c ON c.customer_id = o.customer_id
                               AND o.placed_at::date >= c.valid_from AND o.placed_at::date < c.valid_to
       WHERE  o.placed_at >  (SELECT MAX(loaded_through) FROM dw_batches) - INTERVAL '30 days'
         AND  o.placed_at <= TIMESTAMP '2025-04-05 23:59:59') s
ON  f.order_id = s.order_id AND f.product_key = s.product_key
WHEN MATCHED AND f.status <> s.status THEN
     UPDATE SET status = s.status
WHEN NOT MATCHED THEN
     INSERT VALUES (s.order_id, s.product_key, s.customer_key, s.date_key, s.qty, s.unit_price, s.revenue, s.status);
INSERT INTO dw_batches VALUES (2, '2025-04-05 23:59:59') ON CONFLICT DO NOTHING;"""

BATCH2 = "\n\n".join([SRC_CHANGES, LOAD_PRODUCTS, EXPIRE, NEW_VERSIONS, LOAD_FACTS])
AFTER2 = SETUP + "\n" + BATCH2
S = partial(SQL, chain=SETUP)
S2 = partial(SQL, chain=AFTER2)
NEEDS = "-- needs the warehouse: run the setup block in section 03 first\n"
NEEDS2 = "-- needs the warehouse after batch 2: run the blocks in sections 03 and 04 first\n"

# ------------------------------------------------------- SCD2 step-through
DIMQ = "SELECT customer_key, customer_id, name, country, tier, valid_from, valid_to, is_current FROM dw_dim_customer WHERE customer_id <= 3 ORDER BY customer_id, valid_from;"
stages = [
    (SETUP, "After the initial load: one row per customer, all current, each valid from the sign-up date to 9999-12-31, which stands for 'no end yet'. customer_key is the warehouse's own key; customer_id is the shop's."),
    (SETUP + "\n" + SRC_CHANGES, "The source changes: Asha now lives in Ireland and Bruno is on the plus tier. The warehouse has not been loaded yet, so it still shows the old values. Chen did not change."),
    (SETUP + "\n" + SRC_CHANGES + "\n" + EXPIRE, "Step 1 closes the current row of each customer whose attributes differ from the source: valid_to becomes the batch date and is_current false. Nothing is deleted, so orders placed under the old values keep pointing at these rows."),
    (SETUP + "\n" + SRC_CHANGES + "\n" + EXPIRE + "\n" + NEW_VERSIONS, "Step 2 inserts a new current row for each customer who now has none: new surrogate keys 9 and 10, valid from the batch date. Asha has two rows: GB until 5 April, IE from then on. The ranges meet exactly, so every date belongs to one version."),
]
frames = []
prev = None
for k, (chain, note) in enumerate(stages):
    f, r = rows(DIMQ, chain=chain)
    if k == 2:
        crit = [[i, j] for i, row in enumerate(r) if row[7] == "f" for j in (6, 7)]
        frames.append(grid_frame(f, r, note, crit=crit))
    elif k == 3:
        good = [[i, j] for i, row in enumerate(r) if row[0] in ("9", "10") for j in range(8)]
        frames.append(grid_frame(f, r, note, good=good))
    else:
        frames.append(grid_frame(f, r, note))
f5, r5 = rows(DIMQ, chain=AFTER2 + "\n" + EXPIRE + "\n" + NEW_VERSIONS)
f4, r4 = rows(DIMQ, chain=AFTER2)
assert r5 == r4, "SCD2 load is not idempotent"
frames.append(grid_frame(f4, r4, "Running both steps again changes nothing: step 1 finds no current row that differs from the source, and step 2 finds every customer with a current row. A load you can safely re-run is idempotent, and that matters because failed loads get re-run."))
SCD_TRACE = GRID("A type 2 change, statement by statement",
                 "Rows of dw_dim_customer for customers 1 to 3, read from PostgreSQL after each step of batch 2. Red cells are versions being closed; green rows are new versions.",
                 frames, hint="Step through the load.")

blocks = [
    H2("01", "brief", "The brief"),
    P("The shop from the rest of this course wants reporting that does not slow down its live database and that **remembers history**: revenue by the country a customer lived in when they ordered, even after they move. Your job is a small warehouse: a **star schema**, an initial load, and a repeatable daily load that handles new orders, changed orders and changed customers. The source is the shop's own data, so every number can be checked against it."),
    TABLE(["Deliverable", "What 'done' means", "Lessons it draws on"],
          [["1. Star schema", "a fact table at a stated grain, with date, product and customer dimensions", "6.2, 6.3"],
           ["2. Initial load", "every fact row joined to the right dimension rows", "2.1, 0.3"],
           ["3. Daily load", "type 1 and type 2 dimensions, new and changed facts, safe to re-run", "6.5, 7.5"],
           ["4. Reports", "'as was' and 'as is' answers from the same tables", "2.4, 3.4"],
           ["5. Checks", "the warehouse reconciles with the source; history has no gaps or overlaps", "7.4"]]),

    H2("02", "design", "Star schema: facts in the middle, context around them"),
    P("An operational database is normalised for writing (6.2): many narrow tables, each fact stored once. A warehouse is shaped for reading. **Facts** are the measurable events at a stated **grain**, here one row per order line, with numbers you add up (quantity, revenue). **Dimensions** hold the context you filter and group by: when, what, who. Each fact row points at one row of each dimension by a **surrogate key**, a number the warehouse assigns, so the dimension can keep several versions of the same customer."),
    DIAGRAM("flow", "The star: one fact table, three dimensions",
            "Every arrow is a foreign key from the fact table to a dimension's surrogate key. A report joins the fact to the dimensions it needs and groups by their columns; it never joins two dimensions directly.",
            nodes=[N("fact", "dw_fact_sales", "grain: one order line · qty · revenue · status", "accent"),
                   N("date", "dw_dim_date", "date_key · year · quarter · month · is_weekend", "teal"),
                   N("prod", "dw_dim_product", "product_key · product_id · category  (type 1)", "teal"),
                   N("cust", "dw_dim_customer", "customer_key · customer_id · country · tier · valid_from/to  (type 2)", "violet")],
            edges=[["fact", "date", "date_key"], ["fact", "prod", "product_key"], ["fact", "cust", "customer_key"]], cols=2),
    DIAGRAM("compare", "Star or snowflake?",
            "A snowflake normalises the dimensions themselves, for example a separate category table referenced by product. It saves a little space and adds a join to every query that groups by category.",
            columns=[{"title": "Star", "tone": "good", "items": ["dimensions are wide and denormalised", "one join from fact to each dimension", "simple, fast queries; what most BI tools expect"]},
                     {"title": "Snowflake", "tone": "warn", "items": ["dimensions split into sub-tables", "more joins per query", "worth it only for very large or shared hierarchies"]}]),

    H2("03", "load", "The initial load"),
    P("The setup block plays both sides. It copies the shop's tables into `src_` tables, which stand in for the production database, then creates the warehouse and runs **batch 1**: the date dimension is generated with generate_series, the product and customer dimensions are copied, and each order line becomes a fact row, joined to the customer version that was valid on the order date."),
    SQL("Setup: source copy, warehouse tables and batch 1 (run this first)", SETUP + """

SELECT (SELECT COUNT(*) FROM dw_dim_date)     AS dates,
       (SELECT COUNT(*) FROM dw_dim_product)  AS products,
       (SELECT COUNT(*) FROM dw_dim_customer) AS customer_versions,
       (SELECT COUNT(*) FROM dw_fact_sales)   AS fact_rows,
       (SELECT MAX(loaded_through) FROM dw_batches) AS loaded_through;
-- =>
""",
        caption="Seventeen fact rows: the order lines of orders 100 to 110. Order 111, placed on 4 April, is after the batch-1 cut-off and arrives in batch 2. The partial unique index one_current_version makes 'two current rows for one customer' impossible, the most common type 2 bug.",
        hl=["CREATE UNIQUE INDEX one_current_version", "AND o.placed_at::date >= c.valid_from AND o.placed_at::date < c.valid_to", "FROM   generate_series(DATE '2024-11-01'"]),
    TABLE(["Type", "On a change", "History", "Use it for"],
          [["Type 1", "overwrite the value", "lost: old facts now show the new value", "corrections, and attributes nobody reports history on"],
           ["Type 2", "close the current row, add a new version", "kept: each fact points at the version valid when it happened", "attributes that change meaning: country, tier, segment"],
           ["Type 3", "keep the old value in a previous_ column", "one step back only", "a single planned change, such as a sales territory reorganisation"]],
          caption="Slowly changing dimensions. The choice is per attribute, and it is a business decision: 'should last year's revenue move to the customer's new country?'"),

    H2("04", "batch2", "Batch 2: a daily load"),
    P("Early in April the source changes in four ways at once: two customers change, a product's missing category is filled in, a March order is refunded, and new orders arrive. The load handles each with the right technique. Step through the customer dimension first, then read the whole batch."),
    SCD_TRACE,
    S("Batch 2: source changes, then the load", NEEDS + BATCH2 + """

SELECT customer_key, customer_id, name, country, tier, valid_from, valid_to, is_current
FROM   dw_dim_customer WHERE customer_id IN (1, 2) ORDER BY customer_id, valid_from;
-- =>
SELECT DISTINCT f.order_id, f.status, c.customer_key, c.country
FROM   dw_fact_sales f JOIN dw_dim_customer c USING (customer_key)
WHERE  f.order_id IN (102, 110, 112)
ORDER  BY f.order_id;
-- =>
""", caption="MERGE (PostgreSQL 15 and later) does an upsert with conditions: the product load overwrites the gift card's category in place, and the fact load inserts new lines and updates the status of changed ones. Asha's January order 102 still points at key 1 (GB), and her April order 112 at key 9 (IE). Order 110's refund was caught only because of the 30-day look-back: it was placed in March, before the watermark.",
      hl=["MERGE INTO dw_dim_product d", "IS DISTINCT FROM (s.name, s.country, s.tier)", "WHERE  NOT EXISTS", "- INTERVAL '30 days'", "WHEN MATCHED AND f.status <> s.status THEN"]),
    CALLOUT("trap", "`<>` cannot see a change to or from NULL",
            "Write the change test as `d.country <> s.country` and a customer whose country goes from NULL to 'ES' is never updated: `NULL <> 'ES'` is NULL, not true, so the row is skipped and the warehouse silently keeps the old value forever. `IS DISTINCT FROM` treats NULL as a value and returns true for NULL against 'ES' and false for NULL against NULL. Comparing whole rows, `(a, b, c) IS DISTINCT FROM (x, y, z)`, keeps the test to one line as columns are added."),
    S2("Running batch 2 again changes nothing", NEEDS2 + EXPIRE + "\n-- =>\n" + NEW_VERSIONS + "\n-- =>\n" + LOAD_FACTS.split("\nINSERT INTO dw_batches")[0] + "\n-- =>\n",
       caption="UPDATE 0, INSERT 0 0, MERGE 0: every step finds nothing to do. Idempotency comes from writing each step as 'make it so' (close what differs, add what is missing, merge on the key) rather than 'do this' (insert these rows). A load that is not idempotent duplicates data the first time a failure forces a re-run."),
    CALLOUT("mental", "The watermark and the look-back",
            "A watermark is the point the last load reached; the next load reads what is newer. Reading by creation time misses rows that change later, like the refund of an order placed in March. Three fixes, best first: the source keeps an `updated_at` column and the load reads by that; or the source publishes changes (change data capture); or, as here, the load re-reads a look-back window and lets MERGE ignore rows that did not change. The window must be longer than the latest a change can arrive."),

    H2("05", "query", "Querying the star: as was, and as is"),
    P("Type 2 history lets one warehouse answer two different questions. **As was**: revenue by the customer's country at the time of the order, joining the fact to the version it points at. **As is**: revenue by where customers live now, joining through customer_id to the current version. Neither is more correct; they answer different questions, and a report must say which it shows."),
    S2("Revenue by country, as was and as is", NEEDS2 + """
WITH as_was AS (
    SELECT COALESCE(c.country, '(unknown)') AS country, SUM(f.revenue) AS revenue
    FROM   dw_fact_sales f JOIN dw_dim_customer c USING (customer_key)
    WHERE  f.status = 'paid' GROUP BY 1
), as_is AS (
    SELECT COALESCE(cur.country, '(unknown)') AS country, SUM(f.revenue) AS revenue
    FROM   dw_fact_sales f
    JOIN   dw_dim_customer v   ON v.customer_key = f.customer_key
    JOIN   dw_dim_customer cur ON cur.customer_id = v.customer_id AND cur.is_current
    WHERE  f.status = 'paid' GROUP BY 1
)
SELECT country, w.revenue AS as_was, i.revenue AS as_is
FROM   as_was w FULL JOIN as_is i USING (country)
ORDER  BY 1;
-- =>
""", caption="as_was is the plain star join: each fact to the version it points at. as_is goes one step further, from that version to the current version of the same customer. Side by side: Asha's January to March orders count for GB as was and for IE as is. GB disappears from the as-is column entirely, because Chen, the other GB customer, has no paid orders left after the refund of order 110; the FULL JOIN keeps a country that exists on only one side. Dalia never gave a country, and the label is applied inside each CTE on purpose: NULL never equals NULL, so joining on a NULL country would split her revenue into two half-empty rows.",
       hl=["JOIN   dw_dim_customer cur ON cur.customer_id = v.customer_id AND cur.is_current", "FULL JOIN as_is i USING (country)"]),
    S2("Calendar questions are joins to the date dimension", NEEDS2 + """
SELECT d.year, d.month, d.month_name,
       COUNT(DISTINCT f.order_id)                         AS orders,
       SUM(f.revenue)                                     AS revenue,
       SUM(f.revenue) FILTER (WHERE d.is_weekend)         AS weekend_revenue
FROM   dw_fact_sales f JOIN dw_dim_date d USING (date_key)
WHERE  f.status = 'paid'
GROUP  BY d.year, d.month, d.month_name
ORDER  BY d.year, d.month;
-- =>
""", caption="Month names, quarters, ISO weeks and weekend flags are computed once in the date dimension, so every report uses the same definitions; 'weekend' never means one thing in finance and another in marketing. A real date dimension also carries fiscal periods and public holidays, which no date function can compute."),

    H2("06", "checks", "Checks: the warehouse must agree with the source"),
    S2("Reconcile, and check the history is well formed", NEEDS2 + """
-- 1. paid revenue loaded so far must equal the source's, for the same period
SELECT (SELECT SUM(revenue) FROM dw_fact_sales WHERE status = 'paid') AS warehouse,
       (SELECT SUM(i.qty * i.unit_price) FROM src_orders o JOIN src_order_items i USING (order_id)
        WHERE  o.status = 'paid' AND o.placed_at <= '2025-04-05 23:59:59')  AS source;
-- =>
-- 2. versions of one customer must not overlap (each date belongs to exactly one version)
SELECT a.customer_id, a.customer_key, b.customer_key AS overlaps_with
FROM   dw_dim_customer a JOIN dw_dim_customer b
       ON a.customer_id = b.customer_id AND a.customer_key < b.customer_key
      AND a.valid_from < b.valid_to AND b.valid_from < a.valid_to;
-- =>
-- 3. every fact must point at the version valid on its date
SELECT f.order_id, f.customer_key
FROM   dw_fact_sales f
JOIN   dw_dim_customer c USING (customer_key)
JOIN   dw_dim_date d USING (date_key)
WHERE  NOT (d.full_date >= c.valid_from AND d.full_date < c.valid_to);
-- =>
""", caption="The totals agree, and both history checks return nothing. The overlap test is the standard one for two ranges: they overlap when each starts before the other ends. With half-open ranges (valid_from included, valid_to excluded), a version ending on 5 April and the next starting on 5 April meet without overlapping."),
    S2("A summary for dashboards: a materialized view", NEEDS2 + """
CREATE MATERIALIZED VIEW dw_monthly_sales AS
SELECT d.year, d.month, p.category, SUM(f.revenue) AS revenue, SUM(f.qty) AS units
FROM   dw_fact_sales f
JOIN   dw_dim_date d    USING (date_key)
JOIN   dw_dim_product p USING (product_key)
WHERE  f.status = 'paid'
GROUP  BY d.year, d.month, p.category;
CREATE UNIQUE INDEX ON dw_monthly_sales (year, month, category);

SELECT * FROM dw_monthly_sales WHERE month = 4 ORDER BY category;
-- =>
REFRESH MATERIALIZED VIEW CONCURRENTLY dw_monthly_sales;   -- run after every load
-- =>
""", caption="A materialized view stores its result like a table, so dashboards read a few rows instead of aggregating facts. It does not update itself: the load must end with REFRESH. CONCURRENTLY lets readers keep reading during the refresh and needs a unique index. The gift card now reports under 'gifts', the type 1 change applied to every month, including the past.",
       hl=["CREATE MATERIALIZED VIEW", "REFRESH MATERIALIZED VIEW CONCURRENTLY"]),

    EX("Load batch 3", "advanced", 30,
       ["On 12 April two things happen in the source: Dalia (customer 4), whose country was never recorded, sets it to 'ES', and she places order 113 that day for one desk lamp (product 12) at 27.50, paid.",
        "Apply the source changes, then run the batch-3 load: close changed customer versions and add new ones effective 2025-04-12, and merge facts placed after the batch-2 watermark (keep a 30-day look-back) up to the end of 12 April. Record the batch."],
       ["Use IS DISTINCT FROM, or Dalia's change will be missed", "Report Dalia's versions (customer_key, country, valid_from, valid_to, is_current) ordered by valid_from", "Report each of Dalia's fact rows with order_id, the country on its version, and revenue, ordered by order_id"],
       "Copy the batch-2 statements and change the dates. For the fact MERGE the watermark is read from dw_batches, so it moves forward by itself once batch 2 has been recorded.",
       solution_sql("Batch 3", NEEDS2 + """
UPDATE src_customers SET country = 'ES' WHERE customer_id = 4;
INSERT INTO src_orders      VALUES (113, 4, '2025-04-12 15:40:00', 'paid');
INSERT INTO src_order_items VALUES (113, 12, 1, 27.50);

UPDATE dw_dim_customer d
SET    valid_to = DATE '2025-04-12', is_current = false
FROM   src_customers s
WHERE  d.customer_id = s.customer_id AND d.is_current
  AND  (d.name, d.country, d.tier) IS DISTINCT FROM (s.name, s.country, s.tier);
INSERT INTO dw_dim_customer (customer_id, name, country, tier, valid_from)
SELECT s.customer_id, s.name, s.country, s.tier, DATE '2025-04-12'
FROM   src_customers s
WHERE  NOT EXISTS (SELECT 1 FROM dw_dim_customer d WHERE d.customer_id = s.customer_id AND d.is_current);

MERGE INTO dw_fact_sales f
USING (SELECT o.order_id, p.product_key, c.customer_key, to_char(o.placed_at, 'YYYYMMDD')::int AS date_key,
              i.qty, i.unit_price, i.qty * i.unit_price AS revenue, o.status
       FROM   src_orders o
       JOIN   src_order_items i ON i.order_id = o.order_id
       JOIN   dw_dim_product p  ON p.product_id = i.product_id
       JOIN   dw_dim_customer c ON c.customer_id = o.customer_id
                               AND o.placed_at::date >= c.valid_from AND o.placed_at::date < c.valid_to
       WHERE  o.placed_at >  (SELECT MAX(loaded_through) FROM dw_batches) - INTERVAL '30 days'
         AND  o.placed_at <= TIMESTAMP '2025-04-12 23:59:59') s
ON  f.order_id = s.order_id AND f.product_key = s.product_key
WHEN MATCHED AND f.status <> s.status THEN UPDATE SET status = s.status
WHEN NOT MATCHED THEN
     INSERT VALUES (s.order_id, s.product_key, s.customer_key, s.date_key, s.qty, s.unit_price, s.revenue, s.status);
INSERT INTO dw_batches VALUES (3, '2025-04-12 23:59:59');

SELECT customer_key, country, valid_from, valid_to, is_current
FROM   dw_dim_customer WHERE customer_id = 4 ORDER BY valid_from;
-- =>
SELECT f.order_id, c.country, f.revenue
FROM   dw_fact_sales f JOIN dw_dim_customer c USING (customer_key)
WHERE  c.customer_id = 4
ORDER  BY f.order_id, f.product_key;
-- =>
""", [P("**Dalia now has two versions:** NULL country until 12 April, ES from then. Her February order 106 stays on the NULL version and order 113 lands on the new one. With `<>` in the change test, no version would have been closed, the INSERT would have found her current row, and order 113 would have been filed under an unknown country."),
      P("**The look-back now starts 30 days before 5 April,** read from dw_batches, so batch 3 re-reads early March onwards and MERGE leaves the unchanged rows alone. Recording each batch is what makes the next one find its starting point."),
      P("**Order 113 was placed on the day the change took effect.** The fact join uses `>= valid_from`, so a same-day order goes to the new version. Deciding which side a boundary day belongs to, and using half-open ranges so it is exactly one, avoids double counting.")], chain=AFTER2),
       kind="Build"),

    EX("Revenue by tier, as was and as is", "intermediate", 20,
       ["Finance asks how much paid revenue came from plus-tier customers. Answer both ways after batch 2: by the tier customers had when they ordered, and by their tier now. One row per tier with both columns, ordered by tier."],
       ["Use the warehouse tables only", "Check your result against the reference"],
       "As was joins the fact to the version it points at. As is joins that version to the current version of the same customer_id. Aggregate each in a CTE and FULL JOIN them on tier.",
       solution_sql("Tier as was and as is", NEEDS2 + """
WITH as_was AS (
    SELECT c.tier, SUM(f.revenue) AS revenue
    FROM   dw_fact_sales f JOIN dw_dim_customer c USING (customer_key)
    WHERE  f.status = 'paid' GROUP BY c.tier
), as_is AS (
    SELECT cur.tier, SUM(f.revenue) AS revenue
    FROM   dw_fact_sales f
    JOIN   dw_dim_customer v   ON v.customer_key = f.customer_key
    JOIN   dw_dim_customer cur ON cur.customer_id = v.customer_id AND cur.is_current
    WHERE  f.status = 'paid' GROUP BY cur.tier
)
SELECT tier, w.revenue AS as_was, i.revenue AS as_is
FROM   as_was w FULL JOIN as_is i USING (tier)
ORDER  BY tier;
-- =>
""", [P("**Bruno's January and February orders move from standard to plus as is.** He upgraded in April, so as was they are standard revenue; as is, they belong to a plus customer. 'Is the plus tier worth it?' wants as was; 'how valuable are our plus customers?' wants as is."),
      P("**The two columns have the same total.** Both views count every paid fact once; only the grouping differs. Checking that the totals agree is a quick test that neither join dropped or duplicated rows.")], chain=AFTER2),
       kind="Analyse"),

    TABLE(["Criterion", "Excellent", "Needs work"],
          [["Grain", "stated in a comment and enforced by the fact table's key", "unclear: some rows per order, some per line"],
           ["History", "type 2 where history matters; half-open ranges; one current row enforced", "everything overwritten, or overlapping versions"],
           ["Loads", "idempotent; watermark recorded; late changes caught", "re-running duplicates rows; refunds never arrive"],
           ["NULLs", "IS DISTINCT FROM in every change test", "<> that skips changes to and from NULL"],
           ["Trust", "reconciles with the source after every load", "totals nobody has compared"]],
          caption="How to judge a warehouse load, yours or someone else's."),

    CALLOUT("scenario", "Incident: last year's revenue moved countries",
            "**Symptom.** The finance team noticed that the previous year's revenue by country, in a report already sent to the board, had changed. Nobody had touched last year's data.",
            "**Mechanism.** The customer dimension was type 1: when customers moved, their country was overwritten, and every past order moved with them. A few hundred relocations had shifted revenue between countries in a closed year.",
            "**Fix.** Country, tier and region became type 2, with valid_from and valid_to, and facts joined to the version valid at the time. Board reports were defined as 'as was'. The old type 1 behaviour remained available, on purpose, as an 'as is' view."),
]

L = lesson(
    "8.4",
    lede="**A warehouse answers questions the operational database cannot, because it remembers.** In this project you design a star schema, load it from the shop's data, and write the daily load that real warehouses depend on: type 1 and type 2 dimensions, new and changed facts, a watermark, and a load that can be re-run without doing harm. Then you query it as was and as is, and prove it agrees with the source.",
    objectives=[
        "Design a star schema with a stated grain, surrogate keys and a generated date dimension",
        "Load type 1 and type 2 dimensions, and explain which attributes need which",
        "Write an idempotent incremental fact load with MERGE, a watermark and a look-back",
        "Answer 'as was' and 'as is' questions from the same type 2 dimension",
        "Reconcile the warehouse with its source and check that history has no gaps or overlaps",
    ],
    prerequisites=["0.3", "2.4", "6.2", "6.5", "7.5"],
    blocks=blocks,
    takeaways=[
        "**State the fact table's grain first;** here one row per order line, enforced by its key.",
        "**Facts are events with numbers; dimensions are the context you group by.**",
        "**Surrogate keys let a dimension hold several versions** of the same natural key.",
        "**Type 1 overwrites, type 2 versions, type 3 keeps one previous value;** choose per attribute.",
        "**A type 2 change is two steps:** close what differs, then add a current row for whoever has none.",
        "**Use IS DISTINCT FROM in change tests;** `<>` cannot see changes to or from NULL.",
        "**Make every load idempotent** and record how far it got, so a re-run is harmless.",
        "**Reading by creation time misses later changes;** use updated_at, change capture or a look-back.",
        "**As was and as is are different questions;** a report must say which it answers.",
        "**Reconcile with the source after every load,** and test that versions neither overlap nor leave gaps.",
    ],
    quiz=[
        Q("Why does the fact table store customer_key rather than customer_id?",
          ["Integer keys make every join faster than text ids", "It must point at one version of the customer", "The source system does not expose its customer_id", "customer_id is not unique in the source table"], 1,
          "With type 2 history, one customer_id has several rows in the dimension. The surrogate key identifies exactly one version, the one valid when the order was placed, which is what makes as-was reporting possible."),
        Q("A change test written as `d.country <> s.country` misses one customer's change. Which change?",
          ["A change from 'GB' to 'IE'", "A change from NULL to 'ES'", "A change of tier, not of country", "A change made on the batch date"], 1,
          "NULL <> 'ES' evaluates to NULL, which WHERE treats as false, so the row is never closed. IS DISTINCT FROM compares NULL as a value and returns true here. The tier change is missed too, but only because tier is not in that test."),
        Q("Batch 2 caught the refund of order 110, placed in March. What made that possible?",
          ["The MERGE scans all orders in the source every time", "The 30-day look-back before the watermark", "The refund updated the order's placed_at timestamp", "Type 2 history on the customer dimension"], 1,
          "The load reads orders placed after the watermark minus 30 days, so order 110 was re-read and MERGE saw that its status differed. Reading strictly after the watermark would have skipped it, and the warehouse would have counted refunded revenue as paid."),
        Q("What does 'idempotent' mean for a load, and why does it matter?",
          ["It runs in one transaction, so it cannot fail halfway", "Re-running it gives the same result as one run", "It loads only rows that are new since the last run", "It produces identical output on every database engine"], 1,
          "Failed or uncertain loads are re-run, often by someone at night. If a re-run inserts the same facts again or opens extra versions, the warehouse is silently wrong. Writing each step as 'make it so' (merge on keys, close what differs) makes re-runs harmless."),
    ],
    interview=[
        IQ("core", "Explain fact and dimension tables, and star versus snowflake schemas.",
           "A fact table records events at a stated grain, with additive measures such as quantity and revenue, and foreign keys to dimensions. Dimensions hold descriptive context: date, product, customer. A star keeps each dimension as one wide table, one join from the fact; a snowflake normalises dimensions into sub-tables, saving space but adding joins. I default to a star because queries are simpler and BI tools expect it.",
           "Mentioning grain first is what separates people who have built warehouses from those who have read about them."),
        IQ("advanced", "How do you implement a Type 2 slowly changing dimension?",
           "Add a surrogate key, valid_from, valid_to and an is_current flag, with a partial unique index guaranteeing one current row per natural key. Each load closes the current row where tracked attributes differ, using IS DISTINCT FROM so NULL changes are seen, then inserts a new current row for every key without one. Facts look up the version whose half-open range contains the event date. In tools that support it, a MERGE or a dbt snapshot does the same thing.",
           "Interviewers look for the NULL-safe comparison, the half-open range, and the guarantee of one current row."),
        IQ("advanced", "Your incremental load uses a created_at watermark. What can go wrong?",
           "Rows that change after creation, such as status updates and refunds, are never re-read. Rows committed late with an earlier timestamp can be skipped if a transaction was in flight at the cut-off. Clock differences between servers move rows across the boundary. Fixes: read by updated_at with a small overlap, use change data capture, or re-read a look-back window and merge idempotently. I would also reconcile totals against the source after each load.",
           "Naming the late-commit problem as well as updates shows real operational experience."),
    ],
)

emit(L, "courses/sql/lessons/08_projects/8.4.js", "Project: A Small Warehouse")
