"""Lesson 0.1 — Databases, Tables and Keys."""
from sqlkit import (CALLOUT, DIAGRAM, DL, EX, GRID, H2, IQ, N, P, Q, SQL, TABLE, emit, grid_frame, lesson,
                    rows, solution_sql)

# ------------------------------------------------------------ step-through
def rowtone(idx, ncols):
    return [[r, c] for r in idx for c in range(ncols)]

f1, r1 = rows("SELECT order_id, customer_id, placed_at, status FROM orders WHERE order_id = 104;")
f2, r2 = rows("SELECT customer_id, name, country, tier FROM customers ORDER BY customer_id;")
f3, r3 = rows("SELECT order_id, product_id, qty, unit_price FROM order_items WHERE order_id = 104 ORDER BY product_id;")
f4, r4 = rows("SELECT product_id, name, category FROM products ORDER BY product_id;")
f5, r5 = rows("""SELECT c.name AS customer, p.name AS product, oi.qty, oi.unit_price
FROM orders o JOIN customers c ON c.customer_id = o.customer_id
JOIN order_items oi ON oi.order_id = o.order_id JOIN products p ON p.product_id = oi.product_id
WHERE o.order_id = 104 ORDER BY p.product_id;""")
cust5 = [i for i, r in enumerate(r2) if r[0] == "5"]
prods = [i for i, r in enumerate(r4) if r[0] in {x[1] for x in r3}]
assert r1[0][1] == "5" and len(r3) == 3 and len(r5) == 3

KEYS = GRID(
    "One order, followed through its keys",
    "Order 104 stores no names at all, only numbers that point at rows in other tables. Following each key is exactly what a join does (2.1). Step through: every value shown was read from the shop tables.",
    [
        grid_frame(f1, r1, "Start at the orders row. Its primary key, order_id = 104, identifies it. Its customer_id = 5 is a foreign key: a promise that customer 5 exists.",
                   accent=[[0, 0]], crit=[[0, 1]]),
        grid_frame(f2, r2, "customer_id is the primary key of customers, so exactly one row can have the value 5. That row is Emeka. The order borrowed his identity with one number instead of copying his name.",
                   good=rowtone(cust5, len(f2)), dim=rowtone([i for i in range(len(r2)) if i not in cust5], len(f2))),
        grid_frame(f3, r3, "The items point back the other way: three order_items rows carry order_id = 104. One order, many items. That is a one-to-many relationship, and the many side holds the key.",
                   accent=[[i, 0] for i in range(len(r3))], crit=[[i, 1] for i in range(len(r3))]),
        grid_frame(f4, r4, "Each item's product_id is another foreign key. Products 10, 11 and 13 are the kettle, the toaster and the notebook.",
                   good=rowtone(prods, len(f4)), dim=rowtone([i for i in range(len(r4)) if i not in prods], len(f4))),
        grid_frame(f5, r5, "Put together, the keys answer a question no single table can: who bought what in order 104. The query that builds this view is the next block; Module 2 teaches it properly.",
                   good=rowtone(range(len(r5)), len(f5))),
    ],
    hint="Use the arrows or the slider to follow each key to the row it names.")

# ------------------------------------------------------------------ blocks
blocks = [
    H2("01", "dbms", "What a database adds to a file"),
    P("A CSV file holds data. A **database management system (DBMS)** holds data and also enforces rules on it, lets many programs read and write it at once without corrupting it, survives a power cut halfway through a write, and answers questions in a query language instead of a loop you write yourself. A **relational** DBMS (RDBMS), such as PostgreSQL, MySQL, SQL Server, Oracle or SQLite, stores everything as tables and lets you combine them by matching values. **SQL** (Structured Query Language) is the language for describing the result you want; the engine decides how to compute it."),
    DIAGRAM("matrix", "What each way of storing data guarantees",
             "The columns are the questions that decide where data should live. A spreadsheet answers one of them well. An RDBMS answers all of them, which is why it holds most business data, and why it is not always the right tool (section 05).",
             cols=["Many writers", "Rules enforced", "Crash-safe writes", "Ask any question"],
             rows=["CSV / Excel file", "Document store (MongoDB)", "Relational DB (PostgreSQL)"],
             cells=[[{"text": "no: last save wins", "tone": "crit"}, {"text": "none", "tone": "crit"}, {"text": "partly written file", "tone": "crit"}, {"text": "code you write", "tone": "warn"}],
                    [{"text": "yes", "tone": "good"}, {"text": "per document, optional", "tone": "warn"}, {"text": "yes", "tone": "good"}, {"text": "within a document", "tone": "warn"}],
                    [{"text": "yes, with isolation", "tone": "good"}, {"text": "types, keys, CHECK", "tone": "good"}, {"text": "yes: all or nothing", "tone": "good"}, {"text": "yes, across tables", "tone": "good"}]]),
    DL(["Database", "An organised collection of data managed by one server process. One PostgreSQL server can hold many databases."],
       ["DBMS", "The software that stores the data, enforces its rules and runs queries against it."],
       ["RDBMS", "A DBMS whose data model is the relation: named tables of rows with typed columns, related by matching key values."],
       ["SQL", "The standard language for defining, changing and querying relational data. Every engine speaks a dialect of it: the core is the same, the edges differ (6.7)."]),

    H2("02", "tables", "Tables, rows, columns and keys"),
    P("A **table** describes one kind of thing: customers, orders, products. Each **row** (record) is one of those things, and each **column** (field) is one fact about it, with a declared type. The order of rows in a table means nothing: a table is a set of rows, and only `ORDER BY` puts them in order (1.1)."),
    SQL("A table, read in full",
        """
SELECT * FROM customers;
-- =>
""",
        caption="Eight rows, five columns. Dalia's country is NULL: the value is unknown, which is not the same as empty text (1.2). Press Run to execute this on PostgreSQL in your browser; the result is the one printed here.",
        hl=[1]),
    P("A **primary key** is the column (or set of columns) whose value identifies exactly one row: `customer_id` in customers, `order_id` in orders, and the pair `(order_id, product_id)` in order_items. The database refuses a second row with the same key and refuses a NULL key. A **foreign key** is a column whose values must exist as a primary key somewhere else: `orders.customer_id` must name a real customer. Keys are how tables relate without copying data."),
    KEYS,
    SQL("The query behind the last frame",
        """
SELECT c.name AS customer, p.name AS product, oi.qty, oi.unit_price
FROM   orders o
JOIN   customers   c  ON c.customer_id = o.customer_id
JOIN   order_items oi ON oi.order_id   = o.order_id
JOIN   products    p  ON p.product_id  = oi.product_id
WHERE  o.order_id = 104
ORDER  BY p.product_id;
-- =>
""",
        caption="Each `JOIN … ON` follows one key. Do not worry about the syntax yet: 0.2 teaches SELECT and WHERE, and Module 2 teaches joins. The point here is that the answer comes from matching key values across tables.",
        hl=[3, 4, 5]),
    P("Keys are rules, and the database enforces them. Try to break each one:"),
    SQL("The rules the shop declares, refusing bad rows",
        """
INSERT INTO customers (customer_id, name, signed_up) VALUES (1, 'Zoe', '2025-05-01');
-- !>
INSERT INTO orders VALUES (200, 99, '2025-05-01 10:00', 'paid');
-- !>
INSERT INTO customers (customer_id, name, signed_up) VALUES (9, NULL, '2025-05-01');
-- !>
""",
        caption="Three refusals: a duplicate primary key, an order for a customer who does not exist, and a missing value in a NOT NULL column. Each one is a bug that never reaches the data. Nothing was inserted, so the shop is unchanged.",
        hl=[1, 3, 5]),
    CALLOUT("trap", "The database only enforces what was declared",
            "The events table has a `customer_id` column, but no foreign key was declared on it. So the database accepts an event for a customer who does not exist, and every later query has to cope with it.",
            SQL("An orphan the schema allowed",
                """
INSERT INTO events VALUES (19, 99, 'view', '2025-04-07 09:00');
-- =>
SELECT e.event_id, e.customer_id, c.name
FROM   events e LEFT JOIN customers c ON c.customer_id = e.customer_id
WHERE  c.customer_id IS NULL;
-- =>
""", caption="The insert succeeds, and the check query finds the orphan. A rule that lives only in application code is a rule that some script, import or hotfix will eventually skip. Press Reset data to remove the row."),
            "Declare the relationship (`REFERENCES customers(customer_id)`) and this insert fails like the order did. Event tables often skip the foreign key on purpose, because events arrive before or without a matching customer. Then the orphan check above belongs in the pipeline instead (7.4)."),

    H2("03", "schema", "Schemas and the catalog"),
    P("The **schema** is the set of definitions: the tables, their columns and types, and their keys and constraints. In PostgreSQL, a schema is also a namespace inside a database: tables live in `public` unless you say otherwise, so `orders` is really `public.orders`. The database describes itself in tables too. The standard `information_schema` views let a query list the columns of any table, which is how tools draw schema diagrams."),
    SQL("Asking the database about itself",
        """
SELECT column_name, data_type, is_nullable
FROM   information_schema.columns
WHERE  table_schema = 'public' AND table_name = 'orders'
ORDER  BY ordinal_position;
-- =>
SELECT tc.table_name, kcu.column_name, ccu.table_name AS references_table
FROM   information_schema.table_constraints tc
JOIN   information_schema.key_column_usage kcu ON kcu.constraint_name = tc.constraint_name
JOIN   information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name
WHERE  tc.constraint_type = 'FOREIGN KEY'
ORDER  BY 1, 2;
-- =>
""",
        caption="The first query is the shape of a table. The second lists every foreign key in the shop: three of them, on orders and order_items, and none on events.customer_id or employees.manager_id. In psql, `\\d orders` prints the same information in one command.",
        hl=[2, 7]),

    H2("04", "families", "The five families of SQL commands"),
    P("SQL statements fall into five families, and the family tells you what a statement can damage. Querying (DQL) changes nothing. DML changes rows, DDL changes the structure, DCL changes who may do what, and TCL decides whether any of those changes become permanent."),
    TABLE(["Family", "Statements", "Changes", "Taught in"],
          [["DQL: query", "SELECT", "nothing; reads rows", "0.2, Modules 1–4"],
           ["DML: manipulation", "INSERT, UPDATE, DELETE, MERGE", "rows", "0.3, 6.3"],
           ["DDL: definition", "CREATE, ALTER, DROP, TRUNCATE", "structure: tables, columns, indexes", "0.3, 6.4, 6.6"],
           ["DCL: control", "GRANT, REVOKE", "who may read or change what", "6.8"],
           ["TCL: transactions", "BEGIN, COMMIT, ROLLBACK, SAVEPOINT", "whether a group of changes becomes permanent", "0.3, 6.1"]]),
    SQL("One statement from each family, undone at the end",
        """
BEGIN;                                                         -- TCL: start a transaction
CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT);        -- DDL: new structure
-- =>
INSERT INTO notes VALUES (1, 'first'), (2, 'second');          -- DML: new rows
-- =>
GRANT SELECT ON notes TO PUBLIC;                               -- DCL: let every role read it
-- =>
SELECT * FROM notes;                                           -- DQL: read
-- =>
ROLLBACK;                                                      -- TCL: undo all of it
SELECT COUNT(*) FROM information_schema.tables WHERE table_name = 'notes';
-- =>
""",
        caption="In PostgreSQL even CREATE TABLE is transactional: the rollback removed the table as well as its rows. MySQL and Oracle commit DDL immediately, so the same script there would leave the table behind (6.7).",
        hl=[1, 2, 4, 6, 8, 10]),

    H2("05", "nosql", "Relational and non-relational"),
    P("Relational databases are not the only kind. The others are usually grouped as **NoSQL**, and each one gives up something the relational model guarantees in exchange for something it does better. Most systems end up with a relational database at the centre and one or two of these beside it."),
    DIAGRAM("compare", "Five data models, and what each is for",
            "Choose by the questions you will ask, not by fashion. If you cannot list the queries in advance, or you need constraints across records, the relational model is the safe default.",
            columns=[{"title": "Relational", "tone": "accent", "items": ["Tables, keys, joins", "Any question, asked later", "Constraints across tables", "PostgreSQL, MySQL, SQL Server"]},
                     {"title": "Document", "tone": "teal", "items": ["Nested JSON per record", "Fast reads of one whole record", "Weak cross-record rules", "MongoDB, Firestore"]},
                     {"title": "Key-value", "tone": "good", "items": ["get(key) and put(key)", "Microsecond lookups, caches", "No queries by value", "Redis, DynamoDB"]},
                     {"title": "Wide-column", "tone": "warn", "items": ["Huge write volume", "Query by partition key only", "Model built per query", "Cassandra, Bigtable"]},
                     {"title": "Graph", "tone": "violet", "items": ["Nodes and edges", "Many-hop traversals", "Fraud rings, social links", "Neo4j"]}]),
    P("The line has blurred: PostgreSQL stores and indexes JSON documents (4.5), and several NoSQL systems now accept SQL. Analytical warehouses such as Snowflake, BigQuery and Redshift are relational and speak SQL, but store data by column for scanning billions of rows (6.5, 6.7)."),

    H2("06", "engines", "Which database, and which dialect"),
    TABLE(["Engine", "Where you meet it", "Worth knowing"],
          [["PostgreSQL", "Web back ends, analytics, the default open-source choice", "Strict types, transactional DDL, rich SQL. This course's in-browser engine."],
           ["MySQL / MariaDB", "Web applications, especially older PHP stacks", "LIMIT like PostgreSQL; looser by default; DDL commits immediately."],
           ["SQLite", "A file inside an app: phones, browsers, tests", "No server; flexible typing; ideal for local work and tests."],
           ["SQL Server", "Microsoft shops, enterprise systems", "TOP instead of LIMIT; T-SQL procedures."],
           ["Oracle", "Banks, ERP, large enterprises", "FETCH FIRST; empty string is NULL; PL/SQL."],
           ["Snowflake, BigQuery, Redshift", "Cloud data warehouses", "Columnar, built for scans; QUALIFY, approximate counts (6.7)."]]),
    P("**This course writes PostgreSQL** and labels anything that belongs to one engine only. The core you learn here (SELECT, joins, GROUP BY, window functions, CTEs) runs nearly unchanged everywhere. Lesson 6.7 collects the differences you will meet when you move between engines."),

    H2("07", "setup", "Running the queries"),
    P("There are two ways to run every query in this course, and they give the same results."),
    DIAGRAM("steps", "Two ways to run the course's SQL",
            "The browser route needs nothing installed. The local route is what you will use at work, and it takes about ten minutes once.",
            items=[{"label": "In the page: press Run on any SQL block", "desc": "PostgreSQL compiled to WebAssembly starts in your browser, about 5 MB downloaded once", "code": "Run"},
                   {"label": "Edit the query and run it again", "desc": "Ctrl+Enter runs; Reset query restores the text; Reset data restores the six tables"},
                   {"label": "Locally: install PostgreSQL, or start it with Docker", "desc": "Any recent major version gives the results printed here", "code": "docker run"},
                   {"label": "Load the shop from shop.sql", "desc": "One file creates the six tables and their rows", "code": "psql -f shop.sql"},
                   {"label": "Query with psql or a GUI", "desc": "psql in a terminal, or DBeaver, pgAdmin, DataGrip, or VS Code"}]),
    {"t": "code", "lang": "bash", "title": "A local PostgreSQL with the shop loaded",
     "code": """# 1. a server: install PostgreSQL from postgresql.org, or run it in Docker
docker run --name sql-course -e POSTGRES_PASSWORD=change-me -p 5432:5432 -d postgres:18

# 2. a database, and the shop in it (download shop.sql from the link below)
createdb -h localhost -U postgres shop
psql -h localhost -U postgres -d shop -f shop.sql

# 3. an interactive session
psql -h localhost -U postgres -d shop
#   \\dt          list tables          \\d orders    describe one table
#   \\x           toggle wide rows     \\q           quit""",
     "caption": "The dataset file is [shop.sql](shop.sql): the same SQL that lesson 1.1 prints, generated from it. The password here is a placeholder for a local container only; never reuse it."},
    CALLOUT("production", "Your own database at work",
            "At work you will connect to a shared database rather than create one. Ask for a **read-only role** first (6.8). Run anything that changes data inside `BEGIN … ROLLBACK` until you are sure (0.3). Keep the connection string out of code and out of chat: it holds a password."),

    EX("Count every table", "beginner", 10,
       ["Write one query that returns each shop table's name and its number of rows, one row per table, largest first. Use `COUNT(*)` on each table and combine the six counts with `UNION ALL`: it stacks the rows of several queries, and 2.6 explains it fully.",
        "Then write a second query that returns the number of foreign keys declared on each table, from `information_schema.table_constraints`, for tables in the `public` schema that have at least one."],
       ["Part 1: columns `table_name` and `row_count`, six rows, ordered by row_count descending then table_name",
        "Part 2: columns `table_name` and `foreign_keys`, only tables with at least one, ordered by table_name",
        "Use Check to compare each part with the reference result"],
       "Each count is `SELECT 'customers' AS table_name, COUNT(*) AS row_count FROM customers`. For part 2, filter `constraint_type = 'FOREIGN KEY'` and `GROUP BY table_name`.",
       solution_sql("Both parts", """
SELECT 'customers' AS table_name, COUNT(*) AS row_count FROM customers
UNION ALL SELECT 'orders',      COUNT(*) FROM orders
UNION ALL SELECT 'order_items', COUNT(*) FROM order_items
UNION ALL SELECT 'products',    COUNT(*) FROM products
UNION ALL SELECT 'events',      COUNT(*) FROM events
UNION ALL SELECT 'employees',   COUNT(*) FROM employees
ORDER BY row_count DESC, table_name;
-- =>

SELECT table_name, COUNT(*) AS foreign_keys
FROM   information_schema.table_constraints
WHERE  table_schema = 'public' AND constraint_type = 'FOREIGN KEY'
GROUP  BY table_name
ORDER  BY table_name;
-- =>
""", [P("**The ORDER BY applies to the whole UNION ALL**, not to the last SELECT: it sorts the six stacked rows. No two counts tie on the shop (order_items 19, events 18), but `table_name` as a second sort key keeps the order fixed on data where two would."),
      P("**Part 2 shows the schema's blind spots.** order_items has two foreign keys and orders one; events and employees have none. Those are the two tables where an orphan can exist, which is what the trap in section 02 demonstrated.")]),
       kind="Build"),

    CALLOUT("scenario", "Incident: the spreadsheet that two people saved",
            "**Symptom.** A small team tracked customer orders in a shared spreadsheet. On a busy Monday, two people edited it at once; the second save silently replaced the first, and eleven orders disappeared. Nobody noticed for a week.",
            "**Mechanism.** A file has no concurrency control: the last save wins. It also has no keys, so two rows for the same order and an order for a customer who is not in the sheet were both possible, and both had happened.",
            "**Fix.** The data moved to a PostgreSQL database with a primary key on order_id and a foreign key to customers. Concurrent writes became safe, and the first import immediately rejected 23 rows that broke a rule. Those 23 rows were the old errors, found at last."),
]

L = lesson(
    "0.1",
    lede="**A database is data plus the rules that keep it true.** Before any query, it helps to know what a relational database stores, why its tables point at each other with keys instead of copying values, and what each family of SQL commands is allowed to change. This lesson also sets up the two ways to run every query in the course: in the page, with the Run button, or on a PostgreSQL of your own.",
    objectives=[
        "Explain what a DBMS adds to a file: concurrency, enforced rules, crash safety and a query language",
        "Read a table as a set of typed rows, and identify its primary key and its foreign keys",
        "Follow a foreign key from one table to the row it names, and say what the database refuses because of it",
        "Sort any SQL statement into DQL, DML, DDL, DCL or TCL, and say what each can change",
        "Run the course's queries in the browser, or load the shop into a local PostgreSQL",
    ],
    prerequisites=[],
    blocks=blocks,
    takeaways=[
        "**A DBMS adds what a file cannot give you:** many writers at once, rules it enforces, all-or-nothing writes and a query language.",
        "**A table is a set of rows with typed columns.** Its rows have no order until a query sorts them.",
        "**A primary key identifies exactly one row**; it is unique and never NULL.",
        "**A foreign key is a promise that the referenced row exists**, and the database refuses data that would break it.",
        "**The database enforces only what was declared.** A relationship that exists only in code will be broken by some script.",
        "**The catalog is queryable:** `information_schema` (or `\\d` in psql) tells you the shape of any table.",
        "**DQL reads, DML changes rows, DDL changes structure, DCL changes permissions, and TCL decides what becomes permanent.**",
        "**This course writes PostgreSQL** and labels what is specific to one engine. The core transfers everywhere.",
        "**Every SQL block runs in the page:** Run, edit, Ctrl+Enter, and Reset data to start again.",
    ],
    quiz=[
        Q("Why does `INSERT INTO orders VALUES (200, 99, '2025-05-01 10:00', 'paid')` fail on the shop?",
          ["Order 200 already exists in the orders table", "No customer 99 exists for the foreign key", "The timestamp literal is written wrongly", "The status column only accepts upper case"], 1,
          "orders.customer_id is declared as REFERENCES customers(customer_id), so the database checks that customer 99 exists before accepting the row. It does not, so the insert is refused and nothing changes."),
        Q("An event for customer 99 inserts without error. What does that tell you?",
          ["The events table has no foreign key on customer_id", "Customer 99 must have been deleted earlier on", "Inserts into events are never validated at all", "PostgreSQL skips foreign key checks on very large tables"], 0,
          "A database enforces only the constraints that were declared. events.customer_id has no REFERENCES clause, so any integer is accepted, and finding orphans becomes a query you must run yourself."),
        Q("Which family does `GRANT SELECT ON orders TO analyst` belong to?",
          ["DDL, because it changes the table", "DCL: it changes permissions only", "DML, because it changes the rows", "TCL, because it commits at once"], 1,
          "GRANT and REVOKE are data control language: they change who may do what. The table's structure and rows are untouched. Lesson 6.8 covers roles and privileges in depth."),
        Q("In PostgreSQL, `BEGIN; CREATE TABLE t (x INT); ROLLBACK;` leaves which result?",
          ["Table t exists but holds no rows", "No table t: DDL was rolled back", "An error, because DDL needs a commit", "Table t exists and is locked for writes"], 1,
          "PostgreSQL's DDL is transactional, so the rollback undoes the CREATE TABLE as well. MySQL and Oracle commit DDL implicitly, which is one of the dialect differences collected in 6.7."),
    ],
    interview=[
        IQ("core", "What is the difference between a primary key and a foreign key?",
           "A primary key identifies each row of its own table: unique, never NULL, one per table, possibly spanning several columns. A foreign key is a column in another table whose values must match an existing primary (or unique) key, which is how one row refers to another without copying it. The database enforces both: duplicates and orphans are rejected at write time.",
           "Mentioning that the foreign key can reference any unique key, that it can be composite, and what ON DELETE does (6.4) moves the answer from definition to practice."),
        IQ("core", "Why not keep everything in one wide table instead of several related ones?",
           "Copies drift. If a customer's country is stored on every order, changing it means updating many rows, and missing one leaves two answers to 'where does this customer live'. Separate tables linked by keys store each fact once, so it cannot disagree with itself. The cost is joins at read time, and analytics systems often denormalise on purpose for that reason (6.4, 6.5).",
           "Naming both sides, integrity for operational data and denormalisation for analytics, is what a strong answer does."),
        IQ("advanced", "When would you choose a non-relational database over PostgreSQL?",
           "When the access pattern is narrow and extreme: a cache read millions of times a second by key (Redis), a write-heavy time series partitioned by device (Cassandra), or many-hop traversals over a graph (Neo4j). I would keep the system of record relational when the questions are not known in advance or rules span records, and add the specialised store beside it, fed from the relational one.",
           "Interviewers listen for 'beside it, not instead of it' and for choosing by access pattern rather than by data size alone."),
    ],
)

emit(L, "courses/sql/lessons/00_start/0.1.js", "Databases, Tables and Keys")
