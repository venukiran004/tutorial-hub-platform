"""Lesson 8.2 — Project: E-commerce Analytics."""
from functools import partial
from sqlkit import (CALLOUT, DIAGRAM, EX, GRID, H2, IQ, N, P, Q, SQL, TABLE, emit, grid_frame, lesson,
                    rows, solution_sql)

SETUP = """DROP TABLE IF EXISTS ec_events, ec_order_items, ec_orders, ec_products, ec_customers;
DROP FUNCTION IF EXISTS ec_rand(int, int);

-- A repeatable pseudo-random number in [0, 1): the same n and salt always give the same value,
-- in PostgreSQL 16, in the browser engine and on your machine. random() would not.
CREATE FUNCTION ec_rand(n int, salt int) RETURNS numeric LANGUAGE sql IMMUTABLE AS $$
  WITH a AS (SELECT ((n::bigint * 1000003 + salt * 7919) % 4294967296) AS x),
       b AS (SELECT ((((x >> 16) # x) * 73244475) % 4294967296) AS x FROM a),
       c AS (SELECT ((((x >> 16) # x) * 73244475) % 4294967296) AS x FROM b)
  SELECT (((x >> 16) # x) / 4294967296.0)::numeric(12, 10) FROM c
$$;

CREATE TABLE ec_customers (
    customer_id INTEGER PRIMARY KEY,
    signed_up   DATE NOT NULL,
    channel     TEXT NOT NULL
);
CREATE TABLE ec_products (
    product_id  INTEGER PRIMARY KEY,
    name        TEXT NOT NULL,
    category    TEXT NOT NULL,
    price       NUMERIC(8, 2) NOT NULL
);
CREATE TABLE ec_orders (
    order_id    INTEGER PRIMARY KEY,
    customer_id INTEGER NOT NULL REFERENCES ec_customers,
    ordered_on  DATE NOT NULL,
    status      TEXT NOT NULL CHECK (status IN ('paid', 'refunded', 'cancelled'))
);
CREATE TABLE ec_order_items (
    order_id    INTEGER NOT NULL REFERENCES ec_orders,
    product_id  INTEGER NOT NULL REFERENCES ec_products,
    qty         INTEGER NOT NULL CHECK (qty > 0),
    unit_price  NUMERIC(8, 2) NOT NULL,
    PRIMARY KEY (order_id, product_id)
);
CREATE TABLE ec_events (
    session_id  INTEGER NOT NULL,
    customer_id INTEGER REFERENCES ec_customers,
    event_type  TEXT NOT NULL CHECK (event_type IN ('view', 'cart', 'checkout', 'purchase')),
    at          TIMESTAMP NOT NULL
);

INSERT INTO ec_products VALUES
 (1, 'Kettle', 'kitchen', 39.00), (2, 'Toaster', 'kitchen', 49.00), (3, 'Knife set', 'kitchen', 89.00),
 (4, 'Desk lamp', 'office', 34.00), (5, 'Notebook pack', 'office', 12.00), (6, 'Monitor arm', 'office', 119.00),
 (7, 'Headphones', 'audio', 149.00), (8, 'Speaker', 'audio', 79.00), (9, 'Cable kit', 'audio', 15.00),
 (10, 'Mug set', 'kitchen', 24.00);

-- 400 customers who sign up between January and June 2025
INSERT INTO ec_customers
SELECT i,
       DATE '2025-01-01' + floor(ec_rand(i, 1) * 181)::int,
       CASE WHEN ec_rand(i, 2) < 0.40 THEN 'search' WHEN ec_rand(i, 2) < 0.65 THEN 'social'
            WHEN ec_rand(i, 2) < 0.85 THEN 'email' ELSE 'referral' END
FROM generate_series(1, 400) AS i;

-- each customer places 0 to 6 orders: the first on the day they sign up, then every few weeks
INSERT INTO ec_orders
SELECT row_number() OVER (ORDER BY ordered_on, customer_id, k) AS order_id, customer_id, ordered_on,
       CASE WHEN ec_rand(customer_id * 10 + k, 4) < 0.05 THEN 'cancelled'
            WHEN ec_rand(customer_id * 10 + k, 4) < 0.09 THEN 'refunded' ELSE 'paid' END
FROM (SELECT c.customer_id, k,
             c.signed_up + k * (12 + floor(ec_rand(c.customer_id, 5) * 40)::int) AS ordered_on
      FROM   ec_customers c
      CROSS  JOIN generate_series(0, 5) AS k
      WHERE  k < floor(ec_rand(c.customer_id, 3) * ec_rand(c.customer_id, 3) * 7)
         OR (k = 0 AND ec_rand(c.customer_id, 3) >= 0.30)) o
WHERE ordered_on <= DATE '2025-06-30';

-- one to three different products per order, at the list price
INSERT INTO ec_order_items
SELECT o.order_id,
       1 + (floor(ec_rand(o.order_id, 6) * 10)::int + m * 3) % 10,
       1 + floor(ec_rand(o.order_id * 3 + m, 7) * 3)::int,
       0
FROM   ec_orders o CROSS JOIN generate_series(0, 2) AS m
WHERE  m < 1 + floor(ec_rand(o.order_id, 8) * 3);
UPDATE ec_order_items i SET unit_price = p.price FROM ec_products p WHERE p.product_id = i.product_id;

-- 3,000 browsing sessions in June: every session views; some add to cart, check out and buy
INSERT INTO ec_events
SELECT s, CASE WHEN ec_rand(s, 9) < 0.6 THEN 1 + floor(ec_rand(s, 10) * 400)::int END,
       step, TIMESTAMP '2025-06-01' + (s % 30) * INTERVAL '1 day' + n * INTERVAL '3 minutes'
FROM   generate_series(1, 3000) AS s
CROSS  JOIN LATERAL (VALUES (0, 'view'), (1, 'cart'), (2, 'checkout'), (3, 'purchase')) AS f(n, step)
WHERE  n = 0
   OR (n = 1 AND ec_rand(s, 11) < 0.32)
   OR (n = 2 AND ec_rand(s, 11) < 0.32 * 0.55)
   OR (n = 3 AND ec_rand(s, 11) < 0.32 * 0.55 * 0.78)
   OR (n = 3 AND ec_rand(s, 12) < 0.01);"""

S = partial(SQL, chain=SETUP)
NEEDS = "-- needs the ec_ tables: run the setup block in section 02 first\n"

PAID = """WITH order_values AS (                    -- one row per paid order, with its value
    SELECT o.order_id, o.customer_id, o.ordered_on, SUM(i.qty * i.unit_price) AS order_value
    FROM   ec_orders o JOIN ec_order_items i USING (order_id)
    WHERE  o.status = 'paid'
    GROUP  BY o.order_id, o.customer_id, o.ordered_on
)"""

COHORTS = """WITH firsts AS (                          -- each buyer's cohort: the month of their first paid order
    SELECT customer_id, date_trunc('month', MIN(ordered_on))::date AS cohort
    FROM   ec_orders WHERE status = 'paid'
    GROUP  BY customer_id
), activity AS (                                  -- which months after that month they bought again
    SELECT DISTINCT f.customer_id, f.cohort,
           ((date_part('year', o.ordered_on) - date_part('year', f.cohort)) * 12
            + date_part('month', o.ordered_on) - date_part('month', f.cohort))::int AS month_n
    FROM   firsts f JOIN ec_orders o USING (customer_id)
    WHERE  o.status = 'paid'
)"""


def ret(k: int) -> str:
    return (f"       CASE WHEN cohort + INTERVAL '{k} month' <= DATE '2025-06-01'\n"
            f"            THEN ROUND(100.0 * COUNT(*) FILTER (WHERE month_n = {k}) / COUNT(*) FILTER (WHERE month_n = 0)) END AS m{k}")


MATRIX = COHORTS + "\nSELECT cohort, COUNT(*) FILTER (WHERE month_n = 0) AS size,\n" + ",\n".join(ret(k) for k in range(1, 6)) + \
    "\nFROM   activity\nGROUP  BY cohort\nORDER  BY cohort;"

# ------------------------------------------------------- cohort step-through
mf, mr = rows(MATRIX, chain=SETUP)
assert mf == ["cohort", "size", "m1", "m2", "m3", "m4", "m5"], mf
assert [r[0] for r in mr] == ["2025-01-01", "2025-02-01", "2025-03-01", "2025-04-01", "2025-05-01", "2025-06-01"], mr
notes = [
    "Start with the cohorts. Every buyer belongs to the month of their first paid order; size counts them. Nothing else is known yet.",
    "Month 1: of each cohort, the share who paid again in the next calendar month. June's cell is NULL, not 0: July has not happened, so nobody in that cohort could have returned yet.",
    "Month 2. Each column needs one more month of history, so one more cohort drops out as NULL. The NULLs form the triangle at the bottom right of every cohort table.",
    "Month 3. Read across a row to see one cohort age; read down a column to compare cohorts at the same age. Down a column is the comparison that matters: are newer customers coming back more or less?",
    "Month 4: only January and February are old enough. With cohorts of about 40 customers, one customer is 2 to 3 points, so differences of a few points are noise.",
    "Month 5: January alone. The finished table is the query in section 07; each cell is a COUNT with a FILTER, divided by the cohort size.",
]
frames = []
for k in range(6):
    cells = [[v if (j < 2 or j - 1 <= k) else "" for j, v in enumerate(r)] for r in mr]
    good = [[i, k + 1] for i in range(len(mr))] if k else [[i, 1] for i in range(len(mr))]
    dim = [[i, k + 1] for i, r in enumerate(mr) if k and r[k + 1] is None]
    fr = grid_frame(mf, cells, notes[k], good=[g for g in good if g not in dim], dim=dim)
    frames.append(fr)
COHORT_TRACE = GRID("A retention table, one month at a time",
                    "Rows are cohorts (the month of a customer's first paid order); column mK is the percentage of that cohort who paid again K months later. Each frame adds one column, read from the query in section 07. Dimmed cells are NULL because that month is still in the future.",
                    frames, hint="Step through the months.")

blocks = [
    H2("01", "brief", "The brief"),
    P("An online shop sells ten products in three categories. The founders want a **weekly analytics pack**: how revenue is trending, what sells, which customers are worth the most, whether new customers come back, and where shoppers drop out before paying. There is no BI tool yet, so every number comes from SQL. The data is six months of activity: 400 customers, 614 orders and 3,000 browsing sessions."),
    TABLE(["Deliverable", "The question it answers", "Lessons it draws on"],
          [["1. KPI board", "revenue, orders, average order value and growth, by month", "2.4, 3.4"],
           ["2. Daily trend", "running total and 7-day moving average without gaps", "3.3, 7.1"],
           ["3. Product mix", "best sellers per category and their share", "3.2"],
           ["4. Customer segments", "who is recent, who repeats, who has lapsed", "1.4, 7.2"],
           ["5. Cohort retention", "do customers come back, and are newer ones better?", "7.2"],
           ["6. Funnel", "where sessions drop out before purchase", "1.4, 7.3"]]),

    H2("02", "data", "The data, and why it is generated"),
    P("Five tables: customers with a sign-up channel, products, orders with a status, order lines with the price at the time of sale, and browsing events. The setup block creates them and **generates** the rows with `generate_series`, so about 90 lines of logic stand in for 7,000 rows of INSERT. It uses a small hash function, `ec_rand`, instead of `random()`, so every learner, the browser engine and the course build all get identical rows and identical answers."),
    DIAGRAM("flow", "Five tables, two kinds of facts",
            "Orders and order lines are transactions: the source of every money number. Events are behaviour: the source of the funnel. Only paid orders count as revenue; refunded and cancelled orders stay in the table for the record.",
            nodes=[N("cus", "ec_customers", "customer_id · signed_up · channel", "accent"), N("ord", "ec_orders", "order_id · ordered_on · status", "teal"),
                   N("itm", "ec_order_items", "(order_id, product_id) · qty · unit_price", "teal"), N("prd", "ec_products", "product_id · category · price"),
                   N("evt", "ec_events", "session_id · event_type · at", "violet")],
            edges=[["ord", "cus", "customer_id"], ["itm", "ord", "order_id"], ["itm", "prd", "product_id"], ["evt", "cus", "nullable"]], cols=3),
    SQL("Setup: generate six months of shop data (run this first)", SETUP + """

SELECT (SELECT COUNT(*) FROM ec_customers)   AS customers,
       (SELECT COUNT(DISTINCT customer_id) FROM ec_orders) AS customers_with_orders,
       (SELECT COUNT(*) FROM ec_orders)      AS orders,
       (SELECT COUNT(*) FROM ec_order_items) AS order_lines,
       (SELECT COUNT(DISTINCT session_id) FROM ec_events) AS sessions;
-- =>
SELECT status, COUNT(*) AS orders FROM ec_orders GROUP BY status ORDER BY orders DESC;
-- =>
""",
        caption="Run this once on the page. It drops and recreates the ec_ tables, so it is also how you start again. Of 400 customers, 279 have placed an order; 555 of the 614 orders are paid, and 269 customers have at least one paid order. Those 269 are the buyers in every later section. Every money number in this project filters on status = 'paid'.",
        hl=["CREATE FUNCTION ec_rand", "CROSS  JOIN generate_series(0, 5) AS k", "CROSS  JOIN LATERAL (VALUES"]),

    H2("03", "kpis", "The KPI board"),
    P("The first page of any pack: per month, revenue, paid orders, customers who bought, **average order value** (AOV) and growth on the previous month. The query first builds one row per paid order with its value, then aggregates those rows. That order of operations is the whole trick, as the trap below shows."),
    S("Monthly KPIs with month-on-month growth", NEEDS + PAID + """
SELECT date_trunc('month', ordered_on)::date AS month,
       COUNT(*)                              AS orders,
       COUNT(DISTINCT customer_id)           AS customers,
       SUM(order_value)                      AS revenue,
       ROUND(AVG(order_value), 2)            AS aov,
       ROUND(100.0 * (SUM(order_value) / LAG(SUM(order_value)) OVER (ORDER BY date_trunc('month', ordered_on)::date) - 1), 1)
                                             AS mom_growth_pct
FROM   order_values
GROUP  BY 1
ORDER  BY 1;
-- =>
""", caption="Revenue grew from 11,596 in January to 28,265 in June. March's 84.2% jump has two sources that the cohort table in section 07 separates: more first-time buyers than February, and repeat orders from earlier customers. April's dip of 4.6% is the kind of number a founder asks about: April has 30 days to March's 31, and the AOV barely moved, so the honest answer is 'slightly fewer orders, not a problem'. LAG works on the grouped rows because window functions run after GROUP BY (3.4).",
      hl=["LAG(SUM(order_value)) OVER"]),
    S("The fan-out trap: averaging over order lines", NEEDS + PAID + """
SELECT ROUND(AVG(i.qty * i.unit_price), 2) AS avg_over_lines,
       (SELECT ROUND(AVG(order_value), 2) FROM order_values) AS avg_over_orders
FROM   ec_orders o JOIN ec_order_items i USING (order_id)
WHERE  o.status = 'paid';
-- =>
""", caption="The first column joins orders to lines and averages the line values: that is the average line, not the average order. Orders have one to three lines, so it comes out at about half the true AOV. Joining a one-row-per-order table to its lines multiplies the rows, and every average, count or sum taken after the join counts lines."),
    CALLOUT("trap", "Aggregate to the grain of the question first",
            "**Average order value is a per-order number, so compute one row per order before averaging.** The same mistake inflates sums: joining orders to lines and then summing a shipping fee stored on the order counts the fee once per line. The defence is to ask 'one row per what?' before every aggregate and, if the join changed the answer, aggregate in a CTE first."),

    H2("04", "trend", "Daily trend: running totals and a moving average"),
    P("Daily revenue is noisy, so the pack shows a **running total** (revenue to date) and a **7-day moving average**. Both are window functions over days. The catch: there are 14 days in the half-year with no paid orders, and a day with no orders has **no row**. A window of '6 preceding rows' then spans more than seven days, and the average is wrong without any error."),
    S("A 7-day average with and without a calendar, around a gap", NEEDS + PAID + """, daily AS (       -- one row per day that HAS orders
    SELECT day, revenue,
           ROUND(AVG(revenue) OVER (ORDER BY day ROWS BETWEEN 6 PRECEDING AND CURRENT ROW), 2) AS rows_no_calendar
    FROM  (SELECT ordered_on AS day, SUM(order_value) AS revenue FROM order_values GROUP BY 1) d
), calendar AS (                                   -- every day, including days with no orders
    SELECT d::date AS day FROM generate_series(DATE '2025-01-01', DATE '2025-06-30', INTERVAL '1 day') AS d
), filled AS (
    SELECT c.day, COALESCE(d.revenue, 0) AS revenue, d.rows_no_calendar
    FROM   calendar c LEFT JOIN daily d USING (day)
), compared AS (
    SELECT f.day, f.revenue, f.rows_no_calendar,
           ROUND(AVG(f.revenue) OVER (ORDER BY f.day ROWS BETWEEN 6 PRECEDING AND CURRENT ROW), 2) AS seven_days,
           SUM(f.revenue) OVER (ORDER BY f.day) AS running_total
    FROM   filled f
)
SELECT * FROM compared WHERE day BETWEEN DATE '2025-01-14' AND DATE '2025-01-23' ORDER BY day;
-- =>
""", caption="The calendar CTE makes a row for every day, and the LEFT JOIN plus COALESCE turns missing days into 0. rows_no_calendar is the same window run on the daily table alone. It is NULL on 19 January because that day has no row at all, so a chart built from it skips the day; and from the 20th its seven rows reach back eight days and leave out the zero, so it overstates the trend (254.29 against 200.71). The rows before the 19th differ for the same reason: 13 January had no paid orders either, and the window on the 14th to the 18th skips it. seven_days is the honest number. The running total simply carries forward on a zero day.",
      hl=["generate_series(DATE '2025-01-01'", "LEFT JOIN daily d USING (day)", "ROWS BETWEEN 6 PRECEDING AND CURRENT ROW"]),
    CALLOUT("mental", "ROWS counts rows; RANGE measures values",
            "`ROWS BETWEEN 6 PRECEDING` is seven rows, whatever dates they hold. `RANGE BETWEEN INTERVAL '6 days' PRECEDING AND CURRENT ROW` is seven calendar days, so on the daily table it gets the **sum** right without a calendar, but AVG still divides by the number of rows present, not by 7. Filling the calendar fixes both, and it also gives the chart a point for every day (3.3)."),

    H2("05", "mix", "Product mix: what sells, within each category"),
    S("Top two products per category, with their share", NEEDS + """
SELECT category, product, revenue, share_of_category_pct
FROM  (SELECT p.category, p.name AS product,
              SUM(i.qty * i.unit_price) AS revenue,
              ROUND(100.0 * SUM(i.qty * i.unit_price)
                    / SUM(SUM(i.qty * i.unit_price)) OVER (PARTITION BY p.category), 1) AS share_of_category_pct,
              RANK() OVER (PARTITION BY p.category ORDER BY SUM(i.qty * i.unit_price) DESC) AS rnk
       FROM   ec_order_items i
       JOIN   ec_orders o   USING (order_id)
       JOIN   ec_products p USING (product_id)
       WHERE  o.status = 'paid'
       GROUP  BY p.category, p.name) ranked
WHERE  rnk <= 2
ORDER  BY category, rnk;
-- =>
""", caption="`SUM(SUM(...)) OVER (PARTITION BY category)` is a window over the grouped rows: the inner SUM is the product's revenue, the outer one adds those up per category, so each share is a fraction of its own category. The monitor arm alone is 67.6% of office revenue, a concentration worth knowing before a supplier problem. RANK keeps ties; top-N per group is pattern 7.2.",
      hl=["SUM(SUM(i.qty * i.unit_price)) OVER (PARTITION BY p.category)", "RANK() OVER (PARTITION BY p.category"]),

    H2("06", "segments", "Customer segments"),
    P("Marketing wants four groups to target differently. The classic recipe is **RFM**: recency (days since the last order), frequency (number of orders) and monetary value. Here the segments use two plain business rules, recent means bought in the last 30 days of the period and repeat means two or more paid orders, because rules a marketer can read are easier to act on and do not move when the data does."),
    S("Four segments from recency and frequency", NEEDS + PAID + """, per_customer AS (
    SELECT customer_id,
           DATE '2025-07-01' - MAX(ordered_on) AS days_since_last,
           COUNT(*)                            AS paid_orders,
           SUM(order_value)                    AS spend
    FROM   order_values
    GROUP  BY customer_id
)
SELECT CASE WHEN days_since_last <= 30 AND paid_orders >= 2 THEN '1 champions'
            WHEN days_since_last <= 30                      THEN '2 new or one-off, recent'
            WHEN paid_orders >= 2                           THEN '3 at risk'
            ELSE '4 lapsed' END                 AS segment,
       COUNT(*)                                 AS customers,
       ROUND(AVG(spend), 2)                     AS avg_spend,
       ROUND(AVG(days_since_last))              AS avg_days_since_last
FROM   per_customer
GROUP  BY 1
ORDER  BY 1;
-- =>
""", caption="The measurement date is fixed at 2025-07-01, the day after the data ends, so the result does not change when you rerun it tomorrow. CURRENT_DATE in a report is a common reason two people get different numbers from the same query. The digits in the labels keep the segments in business order."),
    CALLOUT("trap", "NTILE splits ties arbitrarily",
            "A textbook RFM scores each measure with `NTILE(4) OVER (ORDER BY ...)`. Most customers here have one or two orders, so hundreds tie on frequency, and NTILE must still cut them into four equal-sized groups: two customers with identical histories land in different quartiles, decided by whatever order the engine read them in. The segment counts then differ between runs and between databases. If you use NTILE, add a tie-breaker such as customer_id and accept that the cut is arbitrary, or use thresholds as above."),

    H2("07", "cohorts", "Cohort retention"),
    P("Revenue can grow while the business gets worse, if growth comes only from new customers who never return. A **cohort table** separates the two. Each buyer joins the cohort of the month of their first paid order; each cell shows what share of a cohort bought again K months later. Step through how the table fills in, then read the query."),
    COHORT_TRACE,
    S("The retention table", NEEDS + MATRIX + "\n-- =>\n",
      caption="Three steps: `firsts` gives each buyer a cohort; `activity` lists the months after that in which they paid, as month_n; the final SELECT turns month_n into columns with COUNT ... FILTER and divides by the month-0 count. The CASE returns NULL where the month has not happened yet, which is different from 0% and must not be averaged as one.",
      hl=["date_trunc('month', MIN(ordered_on))", "FILTER (WHERE month_n = 0)", "CASE WHEN cohort + INTERVAL '1 month'"]),
    CALLOUT("production", "Cohort tables in practice",
            "Real cohort tables are weekly for apps and monthly for shops, and are usually built once a day into a summary table (8.4) rather than computed on every dashboard load. Two decisions change every number and must be written down: what counts as active (any order, or a paid one; here paid) and whether a cell means 'bought in month K' (here) or 'bought in month K or later'."),

    H2("08", "funnel", "The purchase funnel"),
    P("Sessions move through view, cart, checkout and purchase. The funnel shows how many sessions reach each step and the conversion from one step to the next. Count **sessions**, not events: one session can add to cart three times. And decide whether a step requires the previous ones. Here 21 sessions bought through a one-click button and skipped checkout."),
    S("Funnel by session, reached versus strict", NEEDS + """
WITH s AS (                                       -- one row per session, one flag per step
    SELECT session_id,
           bool_or(event_type = 'cart')     AS cart,
           bool_or(event_type = 'checkout') AS checkout,
           bool_or(event_type = 'purchase') AS purchase
    FROM   ec_events
    GROUP  BY session_id
), steps AS (
    SELECT 1 AS n, 'view' AS step, COUNT(*) AS reached, COUNT(*) AS strict FROM s
    UNION ALL SELECT 2, 'cart',     COUNT(*) FILTER (WHERE cart),     COUNT(*) FILTER (WHERE cart) FROM s
    UNION ALL SELECT 3, 'checkout', COUNT(*) FILTER (WHERE checkout), COUNT(*) FILTER (WHERE cart AND checkout) FROM s
    UNION ALL SELECT 4, 'purchase', COUNT(*) FILTER (WHERE purchase), COUNT(*) FILTER (WHERE cart AND checkout AND purchase) FROM s
)
SELECT step, reached, strict,
       ROUND(100.0 * strict / LAG(strict) OVER (ORDER BY n), 1)         AS step_conversion_pct,
       ROUND(100.0 * strict / FIRST_VALUE(strict) OVER (ORDER BY n), 1) AS pct_of_sessions
FROM   steps
ORDER  BY n;
-- =>
""", caption="bool_or collapses each session's events into one flag per step, so repeated events cannot inflate the counts. 'reached' counts any session with the event; 'strict' requires every earlier step too, which is the usual funnel definition. The biggest loss is at the first step: about two thirds of sessions never add anything to the cart.",
      hl=["bool_or(event_type = 'cart')", "COUNT(*) FILTER (WHERE cart AND checkout AND purchase)", "LAG(strict) OVER (ORDER BY n)"]),

    EX("A channel scorecard", "intermediate", 25,
       ["Marketing spends money on four acquisition channels and wants to know what each brings in. For each sign-up channel, report: customers who signed up, buyers (customers with at least one paid order), conversion (buyers as a percentage of customers, one decimal), paid revenue, and revenue per signed-up customer (two decimals). Order by revenue, highest first."],
       ["Count every customer, including those who never bought", "Revenue from paid orders only", "Check your result against the reference"],
       "Compute revenue per customer in a CTE first, one row per customer, then LEFT JOIN customers to it. Joining customers straight to orders and lines would let the line count inflate the customer count; COUNT(DISTINCT ...) hides that for counts but not for sums.",
       solution_sql("Channel scorecard", NEEDS + PAID + """, per_customer AS (
    SELECT customer_id, SUM(order_value) AS revenue FROM order_values GROUP BY customer_id
)
SELECT c.channel,
       COUNT(*)                                                 AS customers,
       COUNT(p.customer_id)                                     AS buyers,
       ROUND(100.0 * COUNT(p.customer_id) / COUNT(*), 1)        AS conversion_pct,
       COALESCE(SUM(p.revenue), 0)                              AS revenue,
       ROUND(COALESCE(SUM(p.revenue), 0) / COUNT(*), 2)         AS revenue_per_customer
FROM   ec_customers c
LEFT   JOIN per_customer p USING (customer_id)
GROUP  BY c.channel
ORDER  BY revenue DESC;
-- =>
""", [P("**`COUNT(p.customer_id)` counts buyers** because it skips the NULLs the LEFT JOIN produces for customers with no paid order, while `COUNT(*)` counts every customer. One query, two denominators."),
      P("**Revenue per signed-up customer, not per buyer,** is what a channel's acquisition cost should be compared with: you pay for sign-ups, and some never buy."),
      P("**Search brings the most revenue because it brings the most customers,** but email earns 393.77 per sign-up against search's 292.34 and converts best, at 71.1%. Compare the per-customer column with what each sign-up costs before moving budget; that is the conversation the scorecard exists to start.")], chain=SETUP),
       kind="Build"),

    EX("Repeat purchase and time to second order", "advanced", 30,
       ["A common health metric: what share of buyers come back, and how long it takes them. Produce one row with: buyers, repeat buyers (two or more paid orders), the repeat rate in percent (one decimal), and the median number of days between a customer's first and second paid order."],
       ["Paid orders only", "The median over repeat buyers only", "Check your result against the reference"],
       "Number each customer's paid orders with ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY ordered_on, order_id). The second order is row 2. percentile_cont(0.5) WITHIN GROUP (ORDER BY ...) computes a median.",
       solution_sql("Repeat rate and median gap", NEEDS + """
WITH numbered AS (
    SELECT customer_id, ordered_on,
           ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY ordered_on, order_id) AS nth
    FROM   ec_orders
    WHERE  status = 'paid'
), first_two AS (
    SELECT customer_id,
           MAX(ordered_on) FILTER (WHERE nth = 1) AS first_order,
           MAX(ordered_on) FILTER (WHERE nth = 2) AS second_order
    FROM   numbered
    WHERE  nth <= 2
    GROUP  BY customer_id
)
SELECT COUNT(*)                                                  AS buyers,
       COUNT(second_order)                                       AS repeat_buyers,
       ROUND(100.0 * COUNT(second_order) / COUNT(*), 1)          AS repeat_rate_pct,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY second_order - first_order) AS median_days_to_second
FROM   first_two;
-- =>
""", [P("**`second_order - first_order` is an integer number of days** because both are DATEs. percentile_cont ignores the NULLs from one-time buyers, so the median is over repeat buyers only, as asked."),
      P("**The repeat rate here counts buyers with any paid order,** including those whose first order was in late June and who have had no time to return. A fairer version keeps only buyers whose first paid order is at least 60 days before the end of the data: 123 of 174, or 70.7% against 57.6%. Customers who have not had time to return drag the naive rate down."),
      P("**ORDER BY ordered_on, order_id** breaks ties when a customer orders twice on one day, so 'first' and 'second' are well defined and the result is the same everywhere.")], chain=SETUP),
       kind="Analyse"),

    H2("09", "review", "Checking the pack before it ships"),
    P("Analytics fails quietly: a wrong number looks exactly like a right one. Before the pack goes out, **reconcile**: totals computed different ways must agree. The KPI board's revenue must equal the sum of the product mix, and the segments must account for every buyer."),
    S("Three reconciliations that must agree", NEEDS + PAID + """
SELECT (SELECT SUM(order_value) FROM order_values)                       AS revenue_by_order,
       (SELECT SUM(i.qty * i.unit_price) FROM ec_order_items i
        JOIN ec_orders o USING (order_id) WHERE o.status = 'paid')       AS revenue_by_line,
       (SELECT COUNT(DISTINCT customer_id) FROM order_values)            AS buyers,
       (SELECT COUNT(*) FROM (SELECT DISTINCT customer_id FROM ec_orders
                              WHERE status = 'paid') b)                  AS buyers_check;
-- =>
""", caption="Revenue computed per order and per line agrees, and the two buyer counts agree. When numbers disagree, the difference is almost always a status filter applied in one place and not another, or a join that changed the grain."),
    TABLE(["Criterion", "Excellent", "Needs work"],
          [["Grain", "every aggregate states 'one row per what' and computes it first", "averages taken after a fan-out join"],
           ["Definitions", "paid-only revenue, fixed measurement date, written-down cohort rules", "CURRENT_DATE, mixed statuses"],
           ["Time series", "a calendar fills missing days before any window", "6 PRECEDING over whatever rows exist"],
           ["Honesty", "NULL for months not yet observed; small samples flagged", "0% for the future; 3-point swings reported as trends"],
           ["Reconciliation", "totals agree across queries", "never checked"]],
          caption="How to judge the pack, yours or a colleague's."),

    CALLOUT("scenario", "Incident: the dashboard that doubled average order value",
            "**Symptom.** A new dashboard showed average order value up 40% overnight. The marketing team announced it; finance could not find the money.",
            "**Mechanism.** An engineer added a join from orders to a promotions table so the dashboard could filter by promotion. Orders with two promotions now appeared twice, and the dashboard computed AOV as total revenue over distinct orders: the revenue was summed over the duplicated rows, the order count was not.",
            "**Fix.** Order values computed one row per order in a CTE before any other join, and a nightly reconciliation comparing dashboard revenue with the ledger. The 40% rise disappeared, and so did the next two bugs of the same kind before anyone saw them."),
]

L = lesson(
    "8.2",
    lede="**Analytics questions are easy to ask and easy to get subtly wrong.** In this project you build the weekly pack an online shop runs on: a KPI board, a gap-free daily trend, the product mix, customer segments, a cohort retention table and a purchase funnel. Each answer is checked against another, and each section names the trap that produces a believable wrong number.",
    objectives=[
        "Compute monthly KPIs and growth, aggregating to the right grain before averaging",
        "Build running totals and moving averages over a gap-free calendar",
        "Rank products within categories and express each as a share of its category",
        "Segment customers with readable rules, and explain why NTILE on tied values is unstable",
        "Build a cohort retention table and a session funnel, and reconcile totals before publishing",
    ],
    prerequisites=["2.4", "3.2", "3.3", "3.4", "7.2"],
    blocks=blocks,
    takeaways=[
        "**Ask 'one row per what?' before every aggregate;** a join to child rows changes the answer.",
        "**Average order value is computed over orders, not order lines.**",
        "**A day with no orders has no row:** fill a calendar with generate_series before any window over days.",
        "**ROWS counts rows, RANGE measures values;** neither divides by 7 for you on a gappy table.",
        "**`SUM(SUM(x)) OVER (PARTITION BY ...)` gives a share within a group** in one pass.",
        "**Fix the measurement date** instead of using CURRENT_DATE, so reports are repeatable.",
        "**NTILE cuts ties arbitrarily;** readable thresholds are often the better segment rule.",
        "**A cohort cell that has not happened yet is NULL, not 0%.**",
        "**Count sessions, not events, in a funnel,** and decide whether a step requires the earlier ones.",
        "**Reconcile:** the same total computed two ways must agree before the numbers ship.",
    ],
    quiz=[
        Q("Averaging `qty * unit_price` after joining orders to order lines gives about half the real AOV. Why?",
          ["Refunded orders are being included in the average", "It averages lines; most orders have several lines", "The join drops orders that have only a single line", "AVG skips the NULLs that the join has produced"], 1,
          "After the join there is one row per order line, so AVG divides by the number of lines. With one to three lines per order, the average line is roughly half the average order. Summing to one row per order first fixes it."),
        Q("Daily revenue has no rows for days without orders. What does `AVG(revenue) OVER (ORDER BY day ROWS BETWEEN 6 PRECEDING AND CURRENT ROW)` compute?",
          ["The true seven-day average, with missing days as 0", "The average of the last seven rows, whatever the dates", "An error, because a ROWS frame needs a continuous index", "The average of the last seven calendar days present"], 1,
          "ROWS counts physical rows in the window's order, so with gaps the window reaches back more than seven days and ignores the zero days. Filling a calendar with generate_series and COALESCE makes each row one day."),
        Q("The June cohort's month-1 cell is NULL rather than 0. Why is that the right choice?",
          ["Because ROUND returns NULL for a zero numerator", "July is not in the data, so return was impossible", "June customers are excluded from the cohort table", "NULL sorts last, keeping the table easy to read"], 1,
          "The data ends on 30 June, so no June customer could have bought in July. 0% would claim they all failed to return; NULL says the month has not been observed, and averages over the column then skip it rather than being dragged down."),
        Q("Why count `bool_or(event_type = 'cart')` per session rather than counting cart events?",
          ["Counting events is slower on large event tables", "One session can add to cart several times", "Cart events have no session id, so they cannot be grouped", "bool_or is required whenever FILTER is used"], 1,
          "Funnel conversion is a share of sessions. A shopper who adds three items creates three cart events, and counting events would overstate the cart step, sometimes above the number of views. Collapsing to one flag per session counts each once."),
    ],
    interview=[
        IQ("core", "Compute monthly revenue and month-over-month growth.",
           "Aggregate paid orders by `date_trunc('month', ordered_on)`, then use `LAG(SUM(revenue)) OVER (ORDER BY month)` in the same SELECT, since window functions run after GROUP BY. Growth is current over previous minus one. I would mention that the first month has no previous value, that the order value must be computed per order before any join to lines, and that a month with no sales would be missing unless I join to a calendar.",
           "Raising the missing-month and fan-out issues unprompted is what distinguishes an analyst who has shipped dashboards."),
        IQ("advanced", "How would you build a cohort retention table in SQL?",
           "Find each user's first activity month (MIN grouped by user), join back to their activity to get months since that month, then pivot with COUNT(DISTINCT user) FILTER (WHERE month_n = k) divided by the cohort size. I would return NULL for cells in the future, state what counts as active, and say whether a cell means active in month K or retained through month K.",
           "Interviewers listen for the definitions, active and retained, and for the right-censoring point; the SQL itself is routine once those are clear."),
        IQ("advanced", "A dashboard's revenue doesn't match finance's. How do you investigate?",
           "Reconcile step by step: same date range and time zone, same status filter (paid, refunded, cancelled), same grain (a join to a one-to-many table inflating sums), same currency and tax treatment. I would compute the total both ways, then group the difference by day and by status to find where it comes from.",
           "A systematic list beats a guess. Mentioning grain changes from joins and status filters covers the two most common causes."),
    ],
)

emit(L, "courses/sql/lessons/08_projects/8.2.js", "Project: E-commerce Analytics")
