"""Lesson 0.3 — Creating Tables and Changing Data."""
from sqlkit import (CALLOUT, DIAGRAM, DL, EX, GRID, H2, IQ, P, Q, SQL, TABLE, emit, grid_frame, lesson,
                    rows, solution_sql)

DDL = """CREATE TABLE reviews (
    review_id    INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id   INTEGER  NOT NULL REFERENCES products (product_id),
    customer_id  INTEGER  NOT NULL REFERENCES customers (customer_id),
    rating       SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    body         TEXT,
    verified     BOOLEAN  NOT NULL DEFAULT false,
    UNIQUE (product_id, customer_id)
);"""
REBUILD = """-- the reviews table from section 02, rebuilt so this block runs on its own
DROP TABLE IF EXISTS reviews;
CREATE TABLE reviews (review_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products, customer_id INTEGER NOT NULL REFERENCES customers, rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5), body TEXT, verified BOOLEAN NOT NULL DEFAULT false, UNIQUE (product_id, customer_id));
INSERT INTO reviews (product_id, customer_id, rating, body) VALUES (10, 1, 5, 'Boils fast'), (14, 2, 4, NULL), (13, 6, 2, 'Thin paper');
"""

# ------------------------------------------------------- the state trace
STEPS = [
    ("INSERT INTO reviews (product_id, customer_id, rating, body) VALUES (10, 1, 5, 'Boils fast'), (14, 2, 4, NULL), (13, 6, 2, 'Thin paper');",
     "INSERT adds three rows. review_id was generated (1, 2, 3) and verified took its DEFAULT, false. Bruno's body is NULL because he left none."),
    ("UPDATE reviews SET verified = true WHERE customer_id IN (SELECT customer_id FROM orders WHERE status = 'paid');",
     "UPDATE changes the rows its WHERE selects. All three reviewers have a paid order, so all three rows become verified. The WHERE is the whole safety of an UPDATE."),
    ("UPDATE reviews SET rating = 3, body = 'Thin paper, fair price' WHERE review_id = 3;",
     "A targeted UPDATE by primary key changes exactly one row, and two columns at once."),
    ("DELETE FROM reviews WHERE rating < 4;",
     "DELETE removes the rows its WHERE selects: review 3, now rated 3. review_id 3 is gone for good; the identity column will not reuse it."),
    ("INSERT INTO reviews (product_id, customer_id, rating) VALUES (10, 1, 4) ON CONFLICT (product_id, customer_id) DO UPDATE SET rating = EXCLUDED.rating;",
     "Asha reviews the kettle again. The UNIQUE (product_id, customer_id) rule makes the insert collide, and ON CONFLICT turns it into an update of her existing review. No duplicate, no error."),
    ("INSERT INTO reviews (product_id, customer_id, rating, body) VALUES (12, 3, 5, 'Bright');",
     "A new review gets review_id 5, not 4. Identity values are handed out once and never reused, even after the conflict consumed 4. Gaps in an id are normal and mean nothing."),
]
frames, done = [], DDL + "\n"
SHOW = "SELECT review_id, product_id, customer_id, rating, body, verified FROM reviews ORDER BY review_id;"
f0, r0 = rows(done + SHOW)
frames.append(grid_frame(f0, [["", "", "", "", "", ""]], "CREATE TABLE made an empty table with six columns and five rules: a generated primary key, two foreign keys, a CHECK on rating and a UNIQUE pair.", colLabels=f0, dim=[[0, c] for c in range(6)]))
prev = []
for stmt, note in STEPS:
    done += stmt + "\n"
    f, r = rows(done + SHOW)
    changed = [i for i, row in enumerate(r) if list(row) not in [list(p) for p in prev]]
    frames.append(grid_frame(f, r, note,
                             good=[[i, c] for i in changed for c in range(len(f))]))
    prev = r
assert [x[0] for x in prev] == ["1", "2", "5"], prev
STATE = GRID("One table through six statements",
             "Each frame is the reviews table after one more statement, read back from PostgreSQL. Changed or new rows are highlighted. The statements are the ones in sections 03 to 05.",
             frames, hint="Step forward to apply the next statement.")

blocks = [
    H2("01", "types", "Choosing a type for each column"),
    P("Every column has a **data type**, and the type is a rule: PostgreSQL refuses `'hello'` in an INTEGER column and `'2025-02-30'` in a DATE column. Choosing well matters more than it seems. The type decides which values are allowed, how they sort and compare, how much space they take, and whether arithmetic on them is exact."),
    TABLE(["Kind", "PostgreSQL type", "Use it for", "Watch out"],
          [["Whole numbers", "INTEGER, BIGINT, SMALLINT", "ids, counts, quantities", "INTEGER stops at about 2.1 billion; use BIGINT for ids that grow"],
           ["Exact decimals", "NUMERIC(p, s)", "money, prices, anything summed", "NUMERIC(8,2): 8 digits, 2 after the point"],
           ["Approximate", "REAL, DOUBLE PRECISION", "measurements, scientific values", "binary floating point: 0.1 + 0.2 ≠ 0.3"],
           ["Text", "TEXT, VARCHAR(n)", "names, codes, free text", "in PostgreSQL TEXT and VARCHAR perform the same"],
           ["True / false", "BOOLEAN", "flags", "three states with NULL: true, false, unknown"],
           ["Dates and times", "DATE, TIMESTAMP, TIMESTAMPTZ", "days, local times, instants", "store instants as TIMESTAMPTZ (1.5)"],
           ["Other", "UUID, JSONB, arrays", "external ids, documents, lists", "JSONB and arrays are 4.5"]]),
    SQL("Why money is NUMERIC and never floating point",
        """
SELECT 0.1::DOUBLE PRECISION + 0.2::DOUBLE PRECISION = 0.3 AS float_equal,
       0.1::NUMERIC + 0.2::NUMERIC = 0.3                 AS numeric_equal,
       (0.1::DOUBLE PRECISION + 0.2::DOUBLE PRECISION)::TEXT AS float_sum;
-- =>
SELECT '2025-02-30'::DATE;
-- !>
SELECT CAST('42' AS INTEGER) + 1 AS cast_ok, '42'::INTEGER * 2 AS shorthand;
-- =>
""",
        caption="A float cannot hold 0.1 exactly, so the sum is 0.30000000000000004 and the equality is false. NUMERIC is exact decimal arithmetic. The impossible date is refused at the cast, before it could reach a table. `::` is PostgreSQL's shorthand for CAST.",
        hl=[1, 2, 5]),

    H2("02", "create", "CREATE TABLE, with the rules written in"),
    P("A table definition lists the columns and their types, and then the **constraints**: rules the database checks on every insert and update. Declaring a rule once in the table is cheaper and safer than checking it in every program that writes to it."),
    DL(["PRIMARY KEY", "Unique and NOT NULL; identifies the row. One per table."],
       ["GENERATED ALWAYS AS IDENTITY", "The database numbers the rows itself. The modern replacement for SERIAL; MySQL writes AUTO_INCREMENT."],
       ["REFERENCES (FOREIGN KEY)", "The value must exist in the referenced table's key (0.1)."],
       ["NOT NULL", "A value is required."],
       ["CHECK (condition)", "Every row must satisfy the condition; a NULL result passes, so pair it with NOT NULL."],
       ["UNIQUE", "No two rows may share the value, or the combination of values."],
       ["DEFAULT", "The value used when an INSERT does not mention the column."]),
    SQL("A reviews table for the shop, and each rule refusing a bad row",
        DDL + """
-- =>
INSERT INTO reviews (product_id, customer_id, rating) VALUES (10, 1, 6);
-- !>
INSERT INTO reviews (product_id, customer_id, rating) VALUES (99, 1, 5);
-- !>
INSERT INTO reviews (product_id, customer_id) VALUES (10, 1);
-- !>
INSERT INTO reviews (review_id, product_id, customer_id, rating) VALUES (7, 10, 1, 5);
-- !>
INSERT INTO reviews (product_id, customer_id, rating) VALUES (10, 1, 5), (10, 1, 4);
-- !>
SELECT COUNT(*) AS rows_stored FROM reviews;
-- =>
""",
        caption="Five refusals: a rating outside 1–5, a product that does not exist, a missing rating, a hand-picked id in an ALWAYS identity column, and a second review of the same product by the same customer. The last statement inserts two rows and one breaks a rule, so neither is stored: a statement succeeds or fails as a whole.",
        hl=[2, 5, 8, 11, 13, 15, 17, 19]),
    TABLE(["Engine", "Auto-numbered key"],
          [["PostgreSQL", "INTEGER GENERATED ALWAYS AS IDENTITY (or the older SERIAL)"],
           ["MySQL / MariaDB", "INT AUTO_INCREMENT"],
           ["SQL Server", "INT IDENTITY(1, 1)"],
           ["SQLite", "INTEGER PRIMARY KEY (the rowid)"],
           ["Oracle", "NUMBER GENERATED AS IDENTITY"]],
           caption="The same idea under five spellings. Lesson 6.7 collects the other dialect differences."),

    H2("03", "insert", "INSERT: adding rows"),
    P("`INSERT INTO table (columns) VALUES (…)` adds rows. **Always name the columns.** An INSERT that relies on the table's column order breaks silently, or worse, keeps working with values in the wrong columns, the day someone adds or reorders a column. Several rows can go in one statement, and `INSERT … SELECT` copies the result of a query. `RETURNING` hands back what was stored, including generated ids and defaults."),
    SQL("Multi-row insert, RETURNING, and INSERT … SELECT",
        "DROP TABLE IF EXISTS reviews;\n" + DDL + """
INSERT INTO reviews (product_id, customer_id, rating, body)
VALUES (10, 1, 5, 'Boils fast'),
       (14, 2, 4, NULL),
       (13, 6, 2, 'Thin paper')
RETURNING review_id, product_id, rating, verified;
-- =>
-- every customer who bought the desk lamp, as a placeholder 3-star review
INSERT INTO reviews (product_id, customer_id, rating)
SELECT DISTINCT 12, o.customer_id, 3
FROM   orders o JOIN order_items oi ON oi.order_id = o.order_id
WHERE  oi.product_id = 12
RETURNING review_id, customer_id;
-- =>
""",
        caption="RETURNING shows the generated review_ids and the DEFAULT false, with no second query. The INSERT … SELECT added one row per customer the query found. In real use you would not invent reviews; the same shape copies rows into an archive or a summary table.",
        hl=[11, 15, 18, 22]),
    STATE,

    H2("04", "update", "UPDATE and DELETE, safely"),
    P("`UPDATE table SET column = value WHERE …` changes existing rows and `DELETE FROM table WHERE …` removes them. In both, **the WHERE clause decides which rows are affected**, and leaving it out affects every row. There is no undo after a commit. The habit that prevents disasters has three steps: SELECT with the same WHERE first, run the change inside a transaction, and commit only when the reported row count is the one you expected."),
    DIAGRAM("steps", "The safe-change routine",
            "Five steps, a few seconds each. The row count in step 3 is the check: if it is not the number you predicted in step 1, roll back.",
            items=[{"label": "SELECT with the WHERE you plan to use", "desc": "See exactly which rows, and how many", "code": "SELECT … WHERE"},
                   {"label": "BEGIN", "desc": "Nothing that follows is permanent yet", "code": "BEGIN;"},
                   {"label": "Run the change with RETURNING", "desc": "Read the row count and the new values", "code": "UPDATE … RETURNING", "tone": "warn"},
                   {"label": "Count matches? COMMIT", "desc": "The change becomes permanent and visible to others", "code": "COMMIT;", "tone": "good"},
                   {"label": "Count surprising? ROLLBACK", "desc": "Every change since BEGIN is undone", "code": "ROLLBACK;", "tone": "crit"}]),
    SQL("A price change, checked, then undone",
        """
SELECT product_id, name, unit_price FROM products WHERE category = 'office';
-- =>
BEGIN;
UPDATE products SET unit_price = ROUND(unit_price * 1.10, 2)
WHERE  category = 'office'
RETURNING product_id, name, unit_price;
-- =>
ROLLBACK;
SELECT product_id, name, unit_price FROM products WHERE category = 'office';
-- =>
""",
        caption="Two rows predicted, two rows changed, new prices visible in RETURNING. Here we roll back to leave the shop as it was; at work, this is the moment you would COMMIT. Inside the transaction other sessions still saw the old prices (6.1, 6.2).",
        hl=[1, 3, 4, 8]),
    CALLOUT("trap", "UPDATE without WHERE",
            "Highlighting part of a script and running it is how a WHERE clause gets left behind. The statement is valid, so the database does exactly what it says.",
            SQL("Every price set to zero, and saved by ROLLBACK", """
BEGIN;
UPDATE products SET unit_price = 0;
-- =>
ROLLBACK;
SELECT COUNT(*) AS free_products FROM products WHERE unit_price = 0;
-- =>
"""),
            "`UPDATE 6` is the moment to stop: six rows changed when you meant one. Outside a transaction it would already be permanent. In psql, `\\set AUTOCOMMIT off` makes every session start as if you had typed BEGIN, and many teams require it on production connections."),
    SQL("DELETE, and the foreign key that protects history",
        """
DELETE FROM customers WHERE customer_id = 1;
-- !>
BEGIN;
DELETE FROM events WHERE occurred_at < '2025-03-16'
RETURNING event_id, customer_id, event_type;
-- =>
ROLLBACK;
""",
        caption="Asha cannot be deleted, because her orders reference her and the foreign key has no ON DELETE rule, so the default (NO ACTION) refuses. That is usually what you want for business history. Events have no such reference, so the DELETE removes Asha's five events from 15 March; the rollback brings them back.",
        hl=[1, 4]),

    H2("05", "upsert", "Upsert: insert, or update if it exists"),
    P("A common need is 'insert this row, but if one with the same key already exists, update it instead'. PostgreSQL spells it `INSERT … ON CONFLICT (key columns) DO UPDATE`, where `EXCLUDED` is the row you tried to insert. `DO NOTHING` skips the duplicate silently. The conflict target must be a primary key or a UNIQUE constraint, which is one more reason to declare them."),
    SQL("Insert-or-update, and insert-or-skip",
        REBUILD + """
INSERT INTO reviews (product_id, customer_id, rating, body)
VALUES (10, 1, 4, 'Still good after a year')
ON CONFLICT (product_id, customer_id)
DO UPDATE SET rating = EXCLUDED.rating, body = EXCLUDED.body
RETURNING review_id, rating, body;
-- =>
INSERT INTO reviews (product_id, customer_id, rating)
VALUES (14, 2, 1), (11, 5, 4)
ON CONFLICT (product_id, customer_id) DO NOTHING
RETURNING review_id, product_id, customer_id;
-- =>
""",
        caption="The first statement updated review 1 in place: same review_id, new rating and body. The second offered two rows; Bruno already had a headphones review, so only Emeka's toaster review was inserted. RETURNING lists only the rows actually written.",
        hl=[8, 9, 14]),
    TABLE(["Engine", "Upsert syntax"],
          [["PostgreSQL, SQLite", "INSERT … ON CONFLICT (cols) DO UPDATE / DO NOTHING"],
           ["MySQL", "INSERT … ON DUPLICATE KEY UPDATE col = VALUES(col)"],
           ["SQL Server, Oracle, Snowflake, PostgreSQL 15+", "MERGE INTO target USING source ON … WHEN MATCHED / NOT MATCHED"]],
          caption="MERGE is the standard form and handles updates, inserts and deletes from a source table in one statement. Lesson 6.3 covers it, with bulk loading."),

    H2("06", "alter", "ALTER, TRUNCATE and DROP"),
    P("Tables change after they are created. `ALTER TABLE` adds, removes, renames and retypes columns and adds or drops constraints. Removing data has three tools that look similar and are not:"),
    TABLE(["Statement", "Removes", "WHERE?", "Speed", "Undo"],
          [["DELETE FROM t WHERE …", "the matching rows", "yes", "row by row; fires triggers", "ROLLBACK, inside a transaction"],
           ["TRUNCATE t", "every row; the table stays", "no", "instant, whatever the size", "ROLLBACK in PostgreSQL; not in MySQL"],
           ["DROP TABLE t", "the table itself, rows and definition", "no", "instant", "ROLLBACK in PostgreSQL; otherwise a backup"]]),
    SQL("Changing a table's shape",
        REBUILD + """
ALTER TABLE reviews ADD COLUMN helpful_votes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE reviews ADD CONSTRAINT body_not_blank CHECK (body IS NULL OR length(trim(body)) > 0);
ALTER TABLE reviews RENAME COLUMN body TO review_text;
SELECT review_id, rating, review_text, helpful_votes FROM reviews ORDER BY review_id;
-- =>
INSERT INTO reviews (product_id, customer_id, rating, review_text) VALUES (11, 5, 4, '   ');
-- !>
TRUNCATE reviews;
SELECT COUNT(*) AS after_truncate FROM reviews;
-- =>
DROP TABLE reviews;
SELECT to_regclass('reviews') AS still_exists;
-- =>
""",
        caption="The new column was filled with its DEFAULT for the existing rows. The new CHECK refuses a review that is only spaces, and it was validated against the rows already there before it was accepted. TRUNCATE emptied the table and DROP removed it: `to_regclass` returns NULL for a name that no longer exists.",
        hl=[6, 7, 8, 11, 13, 16]),
    CALLOUT("production", "ALTER on a big, busy table",
            "On the shop, every ALTER is instant. On a table with a billion rows that serves live traffic, some ALTERs rewrite the whole table or hold a lock that blocks every query behind it. Adding a nullable column, or one with a constant default, is fast in PostgreSQL 11 and later. Changing a column's type, or adding a NOT NULL column with a volatile default, rewrites the table. Lesson 6.6 covers safe migrations."),

    EX("A wishlist table", "beginner", 20,
       ["Customers want to save products for later. Design and fill a `wishlists` table, then query it.",
        "Rules: one row per customer and product, at most once each; both must exist in the shop; an optional `note` of at most 100 characters; a `priority` from 1 to 3 that defaults to 2; and an `added_on` date that is required."],
       ["CREATE TABLE wishlists with the constraints above (choose the primary key yourself)",
        "Insert: Mara (8) wants the headphones (14), priority 1, added 2025-04-06, note 'birthday'; Mara wants the kettle (10), added 2025-04-06; Iker (7) wants the toaster (11), priority 3, added 2025-04-07",
        "Upsert: Iker adds the toaster again on 2025-04-08 with priority 1; keep one row and update priority and date",
        "Query: customer name, product name, priority and added_on, ordered by customer name then priority, and use Check"],
       "A composite primary key `(customer_id, product_id)` gives you 'at most once each' and the conflict target for the upsert in one declaration. `VARCHAR(100)` limits the note's length; `CHECK (priority BETWEEN 1 AND 3)` limits the priority.",
       solution_sql("Table, rows, upsert and report", """
DROP TABLE IF EXISTS wishlists;
CREATE TABLE wishlists (
    customer_id  INTEGER  NOT NULL REFERENCES customers (customer_id),
    product_id   INTEGER  NOT NULL REFERENCES products (product_id),
    priority     SMALLINT NOT NULL DEFAULT 2 CHECK (priority BETWEEN 1 AND 3),
    note         VARCHAR(100),
    added_on     DATE     NOT NULL,
    PRIMARY KEY (customer_id, product_id)
);
INSERT INTO wishlists (customer_id, product_id, priority, added_on, note) VALUES
    (8, 14, 1, '2025-04-06', 'birthday'),
    (7, 11, 3, '2025-04-07', NULL);
INSERT INTO wishlists (customer_id, product_id, added_on) VALUES (8, 10, '2025-04-06');
INSERT INTO wishlists (customer_id, product_id, priority, added_on) VALUES (7, 11, 1, '2025-04-08')
ON CONFLICT (customer_id, product_id)
DO UPDATE SET priority = EXCLUDED.priority, added_on = EXCLUDED.added_on;

SELECT c.name AS customer, p.name AS product, w.priority, w.added_on
FROM   wishlists w
JOIN   customers c ON c.customer_id = w.customer_id
JOIN   products  p ON p.product_id  = w.product_id
ORDER  BY c.name, w.priority;
-- =>
""", [P("**The composite primary key does three jobs:** it identifies a row, it forbids the duplicate, and it is the conflict target the upsert needs. A separate `wishlist_id` would also work, but then you still need `UNIQUE (customer_id, product_id)`, or the upsert has nothing to conflict on."),
      P("**Mara's kettle row shows the DEFAULT working:** the INSERT did not mention priority, so it is 2. Iker's toaster is one row with priority 1 and the later date, not two rows."),
      P("**The report joins to names** for the reader, while the table stores only ids, as 0.1 recommends.")]),
       kind="Design"),

    CALLOUT("scenario", "Incident: the import that ran twice",
            "**Symptom.** A nightly job loaded supplier prices into a table. One night it crashed after loading, was restarted, and loaded everything again. Every product now had two prices, and the shop showed whichever the database happened to return first.",
            "**Mechanism.** The table had no primary key or UNIQUE constraint on (supplier, product), so the second load was accepted row for row. The job used plain INSERT, which assumes the rows are new.",
            "**Fix.** A UNIQUE constraint on (supplier_id, product_id), and the load rewritten as `INSERT … ON CONFLICT DO UPDATE`. Running the job twice now gives the same result as running it once. That property, idempotency, is what every load should have (6.3)."),
]

L = lesson(
    "0.3",
    lede="**Reading data is half of SQL; the other half creates tables and changes what is in them.** This lesson covers choosing column types, writing the rules into the table with constraints, INSERT, UPDATE, DELETE and upsert, and changing a table's shape. Above all, it covers the routine that lets you change production data without fear: look first, change inside a transaction, check the count, then commit.",
    objectives=[
        "Choose column types that make bad values impossible, and know why money is NUMERIC",
        "Write CREATE TABLE with a primary key, foreign keys, NOT NULL, CHECK, UNIQUE, DEFAULT and an identity column",
        "Add, change and remove rows with INSERT, UPDATE, DELETE and RETURNING",
        "Change data safely: SELECT first, then BEGIN, check the row count, then COMMIT or ROLLBACK",
        "Write an upsert with ON CONFLICT, and choose between DELETE, TRUNCATE and DROP",
    ],
    prerequisites=["0.2"],
    blocks=blocks,
    takeaways=[
        "**A column's type is a rule:** it decides which values are allowed, how they sort and whether arithmetic on them is exact.",
        "**Money is NUMERIC.** Floating point cannot store 0.1 exactly.",
        "**Constraints declared in the table are checked on every write**, whatever program does the writing.",
        "**A statement succeeds or fails as a whole:** one bad row in a multi-row INSERT stores none.",
        "**Always name the columns in an INSERT**, and use RETURNING to see generated ids and defaults.",
        "**The WHERE clause is the safety of UPDATE and DELETE.** Without it, every row is affected.",
        "**SELECT first, BEGIN, change, check the count, then COMMIT or ROLLBACK.**",
        "**ON CONFLICT turns a duplicate into an update or a skip**, and makes a load safe to re-run.",
        "**DELETE removes chosen rows, TRUNCATE empties the table, DROP removes the table.** In PostgreSQL all three can be rolled back inside a transaction.",
        "**Identity values are never reused.** Gaps in an id column are normal.",
    ],
    quiz=[
        Q("`INSERT INTO reviews (product_id, customer_id, rating) VALUES (10, 1, 5), (10, 1, 4)` fails on the UNIQUE pair. How many rows are stored?",
          ["One row: the first of the pair, before the conflict", "None, because a statement succeeds or fails whole", "Two rows, since the constraint is checked at commit", "One row: whichever the planner happened to insert first"], 1,
          "A single statement is atomic. When the second row violates UNIQUE (product_id, customer_id), the whole INSERT is rolled back, including the first row. The table is exactly as it was before the statement."),
        Q("Which column type should hold a product's price?",
          ["DOUBLE PRECISION, because it holds a wide range", "NUMERIC(8,2), because decimal arithmetic is exact", "TEXT, so that currency symbols can be stored", "INTEGER, storing the price in whole currency units"], 1,
          "NUMERIC stores decimal digits exactly, so sums of prices are exact. Floating point stores binary fractions and cannot represent 0.1. Integer cents also work, but whole currency units lose the cents."),
        Q("You run `UPDATE products SET unit_price = 0;` by accident, outside any transaction. What can undo it?",
          ["ROLLBACK, issued straight away in the same session", "Nothing in SQL: it is committed; use a backup", "TRUNCATE products, then run the update again", "Running the same UPDATE a second time reverses it"], 1,
          "Outside an explicit transaction each statement commits on its own, so the change is already permanent when UPDATE 6 is printed. Only a backup or point-in-time recovery restores the old prices. That is why changes go inside BEGIN."),
        Q("A nightly load must be safe to re-run after a crash. Which statement fits?",
          ["A plain INSERT of every row from the supplier file", "INSERT … ON CONFLICT on a declared UNIQUE key", "DELETE every row, then INSERT, in two transactions", "TRUNCATE the table first, then INSERT without a key"], 1,
          "ON CONFLICT against a UNIQUE key makes the second run update the rows the first run inserted, so running twice gives the same result as running once. Delete-then-insert in separate transactions leaves an empty table if the crash falls between them."),
    ],
    interview=[
        IQ("core", "What is the difference between DELETE, TRUNCATE and DROP?",
           "DELETE removes the rows its WHERE selects, one at a time, firing triggers and checking foreign keys; it can be rolled back. TRUNCATE removes every row at once by replacing the table's storage, so it is instant on any size, takes a strong lock and fires no row triggers. DROP removes the table itself, definition included. In PostgreSQL all three are transactional; in MySQL and Oracle TRUNCATE and DROP commit immediately.",
           "The dialect point, and the fact that TRUNCATE is refused when another table's foreign key references the table (unless CASCADE), are what lift this answer."),
        IQ("core", "How do you make a change to production data safely?",
           "Run a SELECT with the exact WHERE first and note the count. Open a transaction, run the UPDATE or DELETE with RETURNING, and compare the count with the prediction. Commit only if it matches, otherwise roll back. For large changes, work in batches by key range so locks stay short, and have a backup or the old values saved before starting.",
           "Mentioning batching and keeping the old values (an audit table, or a copy of the affected rows) shows you have done this on real data."),
        IQ("advanced", "How does an upsert work in PostgreSQL, and what does it need from the schema?",
           "`INSERT … ON CONFLICT (cols) DO UPDATE SET … = EXCLUDED.…` inserts the row, and if it would violate the unique index on those columns, updates the existing row instead, atomically, with no race between a check and an insert. It needs a primary key or unique constraint on exactly the conflict columns. MERGE (PostgreSQL 15+, and the standard) does the same from a whole source table and can delete too.",
           "Explaining why check-then-insert in application code races under concurrency, and that ON CONFLICT does not, is what interviewers look for."),
    ],
)

emit(L, "courses/sql/lessons/00_start/0.3.js", "Creating Tables and Changing Data")
