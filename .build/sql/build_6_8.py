"""Lesson 6.8 — Users, Roles and Row-Level Security."""
from sqlkit import (CALLOUT, DIAGRAM, DL, EX, GRID, H2, IQ, N, P, Q, SQL, TABLE, emit, grid_frame, lesson,
                    query, rows, solution_sql)

def clean(*names: str) -> str:
    """A prologue that drops these roles if they exist, so a block can be run twice on one page."""
    arr = ", ".join(f"'{n}'" for n in names)
    return ("-- start clean, so this block can be run again\n"
            "DO $$ DECLARE r text; BEGIN\n"
            f"  FOREACH r IN ARRAY ARRAY[{arr}] LOOP\n"
            "    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN\n"
            "      EXECUTE format('DROP OWNED BY %I', r); EXECUTE format('DROP ROLE %I', r);\n"
            "    END IF;\n"
            "  END LOOP;\n"
            "END $$;\n")


ROLES = clean("ana", "web", "shop_reader", "shop_app") + """CREATE ROLE shop_reader NOLOGIN;
CREATE ROLE shop_app    NOLOGIN;
CREATE ROLE ana LOGIN IN ROLE shop_reader;
CREATE ROLE web LOGIN IN ROLE shop_app;"""

RLS_SETUP = clean("storefront") + """DROP POLICY IF EXISTS own_orders ON orders;
CREATE ROLE storefront NOLOGIN;
GRANT SELECT, INSERT ON orders TO storefront;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_orders ON orders
    USING      (customer_id = current_setting('app.customer_id')::INTEGER)
    WITH CHECK (customer_id = current_setting('app.customer_id')::INTEGER);"""

# --------------------------------------------------------- RLS step-through
SHOW = "SELECT order_id, customer_id, placed_at::DATE AS placed, status FROM orders ORDER BY order_id;"
fa, ra = rows(SHOW)
fb, rb = rows(RLS_SETUP + "\nSET ROLE storefront;\nSET app.customer_id = '1';\n" + SHOW)
fc, rc = rows(RLS_SETUP + "\nSET ROLE storefront;\nSET app.customer_id = '2';\n" + SHOW)
res = query(RLS_SETUP + "\nSET ROLE storefront;\nSET app.customer_id = '2';\n"
            "INSERT INTO orders VALUES (300, 1, '2025-04-10 10:00', 'paid');\n-- !>")
err = res[-1]["error"]
assert len(ra) == 12 and len(rb) == 3 and len(rc) == 2 and "row-level security" in err, (len(rb), len(rc), err)
mine1 = [i for i, r in enumerate(ra) if r[1] == "1"]
TRACE_RLS = GRID(
    "The same query, three sessions",
    "Every frame runs `SELECT … FROM orders ORDER BY order_id`, word for word. Only the role and the session's customer id change. The rows come from PostgreSQL with the policy in this lesson enabled.",
    [
        grid_frame(fa, ra, "As the table's owner, the policy does not apply: all 12 orders. Owners and superusers bypass row-level security unless the table says FORCE ROW LEVEL SECURITY.",
                   accent=[[i, 1] for i in mine1]),
        grid_frame(fb, rb, "SET ROLE storefront and SET app.customer_id = '1'. The policy adds `customer_id = 1` to every query on orders, invisibly. Asha's three orders come back, and the other nine might as well not exist.",
                   good=[[i, c] for i in range(len(rb)) for c in range(len(fb))]),
        grid_frame(fc, rc, "Same role, customer id 2: Bruno's two orders. The application code never wrote a WHERE clause; it cannot forget one either.",
                   good=[[i, c] for i in range(len(rc)) for c in range(len(fc))]),
        grid_frame(["attempt", "result"], [["INSERT order 300 for customer 1, as customer 2", "refused"]],
                   "Writing is guarded too. As customer 2, inserting an order for customer 1 fails the WITH CHECK clause: \"" + err + "\".",
                   crit=[[0, 1]]),
    ],
    hint="Step through to change who is asking.")

blocks = [
    H2("01", "roles", "Roles: users and groups are the same thing"),
    P("PostgreSQL has one kind of account, the **role**. A role with `LOGIN` can connect, which makes it what other systems call a user. A role without it is a group: other roles are granted membership and inherit its privileges. The standard design is to grant privileges only to group roles that describe a job (read the shop, run the web app, run migrations), and make people and services members of those groups. Then onboarding and offboarding are one GRANT or REVOKE, and an audit asks one question: who is in which group?"),
    DIAGRAM("flow", "Login roles, group roles, privileges",
            "Arrows read 'is a member of' and 'may'. Nobody's personal role holds a privilege directly, so removing a person never leaves privileges behind.",
            nodes=[N("ana", "ana", "LOGIN · analyst"), N("raj", "raj", "LOGIN · analyst"), N("web", "web", "LOGIN · service"),
                   N("reader", "shop_reader", "NOLOGIN group", "accent"), N("app", "shop_app", "NOLOGIN group", "teal"),
                   N("sel", "SELECT on all shop tables", None, "good"), N("rw", "SELECT, INSERT, UPDATE on orders", None, "warn")],
            edges=[["ana", "reader"], ["raj", "reader"], ["web", "app"], ["reader", "sel"], ["app", "rw"]], cols=3),
    SQL("Group roles, login roles, and who belongs to what",
        ROLES + """
-- =>
SELECT r.rolname AS role, r.rolcanlogin AS can_login, g.rolname AS member_of
FROM   pg_roles r
LEFT   JOIN pg_auth_members m ON m.member = r.oid
LEFT   JOIN pg_roles g        ON g.oid    = m.roleid
WHERE  r.rolname IN ('shop_reader', 'shop_app', 'ana', 'web')
ORDER  BY r.rolcanlogin, r.rolname;
-- =>
""",
        caption="Four roles, two of each kind. In real use a LOGIN role also gets a password or, better, certificate or single-sign-on authentication configured in pg_hba.conf, which is outside SQL. These roles cannot log in to the in-browser engine, but SET ROLE (next section) lets you act as them.",
        hl=[1, 3]),

    H2("02", "grant", "GRANT and REVOKE: what each role may do"),
    P("A new role can do almost nothing: it cannot read a table it does not own until someone **grants** it a privilege. Privileges are per object and per action: SELECT, INSERT, UPDATE, DELETE and TRUNCATE on a table; USAGE on a schema; EXECUTE on a function. SELECT and UPDATE can be limited to particular columns. `REVOKE` takes a privilege away. `SET ROLE` lets a superuser or member act as a role, which is how you test a design before anyone depends on it."),
    SQL("Grant, then test as the role",
        ROLES + """
GRANT SELECT ON customers, orders, order_items, products TO shop_reader;
GRANT SELECT, INSERT, UPDATE ON orders TO shop_app;
GRANT SELECT (customer_id, name, tier) ON customers TO shop_app;   -- columns only: no country, no sign-up date

SET ROLE ana;
SELECT COUNT(*) AS ana_sees_orders FROM orders;
-- =>
UPDATE orders SET status = 'paid' WHERE order_id = 107;
-- !>
RESET ROLE;

SET ROLE web;
SELECT customer_id, name, tier FROM customers WHERE customer_id = 1;
-- =>
SELECT country FROM customers WHERE customer_id = 1;
-- !>
SELECT COUNT(*) FROM events;
-- !>
RESET ROLE;

SELECT grantee, table_name, string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privileges
FROM   information_schema.role_table_grants
WHERE  grantee IN ('shop_reader', 'shop_app')
GROUP  BY grantee, table_name
ORDER  BY grantee, table_name;
-- =>
""",
        caption="ana inherits SELECT from shop_reader, so she can read and cannot update. web can read three columns of customers and not the country, and cannot see events at all. The catalog query is the audit: every table each group can touch. Column grants do not appear in role_table_grants; they are listed in information_schema.column_privileges.",
        hl=[5, 6, 7, 9, 12, 16, 19, 21]),
    CALLOUT("trap", "New tables are not covered by old grants",
            "`GRANT SELECT ON ALL TABLES IN SCHEMA public TO shop_reader` covers the tables that exist when it runs. A table created next week is invisible to the analysts, and the usual 'fix' under pressure is to grant something far too broad.",
            "Set default privileges once, for the role that creates tables (often the migration role): `ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA public GRANT SELECT ON TABLES TO shop_reader;`. Every table that role creates from then on is readable by the group, with no step to forget."),
    TABLE(["Role", "Gets", "Never gets"],
          [["Analyst (shop_reader)", "SELECT on reporting tables or views", "write access; personal columns it does not need"],
           ["Application (shop_app)", "SELECT, INSERT, UPDATE on its own tables", "DDL, TRUNCATE, DROP; other teams' tables"],
           ["Migrations (migrator)", "ownership of the schema; CREATE, ALTER", "a login used by anything else"],
           ["Superuser (postgres)", "everything, bypassing every check", "use by any application or person day to day"]],
          caption="Least privilege: each role holds what its job needs and nothing more. A leaked application password then exposes the application's tables, not the database."),

    H2("03", "views", "Views as a boundary"),
    P("Sometimes a role should see a shaped version of a table: some columns hidden, some rows filtered, some values masked. A **view** is a stored query, and a role can be granted SELECT on the view without any privilege on the tables underneath. The view runs with its owner's rights, so the role sees exactly what the view's SELECT returns and nothing else."),
    SQL("A reporting view that hides names and countries",
        clean("shop_reader") + """CREATE ROLE shop_reader NOLOGIN;
CREATE OR REPLACE VIEW customer_report AS
SELECT customer_id,
       tier,
       date_trunc('month', signed_up)::DATE AS signup_month,
       COALESCE(country, 'unknown') = 'GB'   AS is_uk
FROM   customers;
GRANT SELECT ON customer_report TO shop_reader;

SET ROLE shop_reader;
SELECT * FROM customer_report ORDER BY customer_id LIMIT 4;
-- =>
SELECT name FROM customers LIMIT 1;
-- !>
RESET ROLE;
""",
        caption="The role reads the view and is refused the table. Names are absent and sign-up dates are coarsened to the month, which is often all an analysis needs. PostgreSQL 15 added `security_invoker` views, which check the caller's privileges instead; use them when the view should not lend its owner's rights.",
        hl=[2, 8, 10, 13]),

    H2("04", "rls", "Row-level security: a WHERE clause the database adds"),
    P("Privileges decide which tables and columns a role can touch. **Row-level security (RLS)** decides which rows. With RLS enabled on a table, every query by a non-owner role gets the table's **policies** added to it: `USING` filters the rows it can see, update and delete, and `WITH CHECK` validates the rows it tries to write. It is the standard way to keep tenants apart in a shared table: the application sets the tenant id once per connection, and no query can return another tenant's rows, however it is written."),
    SQL("A policy that limits each session to one customer's orders",
        RLS_SETUP + """

SET ROLE storefront;
SET app.customer_id = '3';
SELECT order_id, customer_id, status FROM orders ORDER BY order_id;
-- =>
SELECT COUNT(*) AS visible FROM orders WHERE customer_id = 1;
-- =>
INSERT INTO orders VALUES (301, 3, '2025-04-11 09:00', 'paid');
-- =>
INSERT INTO orders VALUES (302, 5, '2025-04-11 09:05', 'paid');
-- !>
RESET ROLE;
""",
        caption="Chen sees his two orders. Asking for customer 1 directly returns 0, not an error: the rows are simply not there for this session. Inserting his own order passes WITH CHECK; inserting one for Emeka is refused. The final RESET ROLE matters: the next block on this page runs as the owner again.",
        hl=[3, 5, 6, 8, 9, 16]),
    TRACE_RLS,
    CALLOUT("production", "Where RLS goes wrong",
            "The owner and superusers bypass policies, so test as the application's role, not as yourself. The tenant id must be set by trusted code: if a user can choose the value of `app.customer_id`, the policy protects nothing. Policies run on every row a query reads, so the column they filter on needs an index (5.3). Use `ALTER TABLE … FORCE ROW LEVEL SECURITY` if the owner role must obey them too."),

    H2("05", "injection", "SQL injection: the attack on query text"),
    P("Every privilege above can be undone by one line of application code that builds SQL by pasting user input into a string. If a search box sends `1 OR 1=1` and the code builds `\"... WHERE customer_id = \" + input`, the database receives a different query from the one the developer wrote, and it runs with the application's privileges."),
    SQL("What concatenation produced, and what a parameter does instead",
        """
-- the developer meant: one customer, chosen by the user
-- the user typed:      1 OR 1=1
SELECT customer_id, name FROM customers WHERE customer_id = 1 OR 1=1;
-- =>
PREPARE find_customer (INTEGER) AS
    SELECT customer_id, name FROM customers WHERE customer_id = $1;
EXECUTE find_customer (1);
-- =>
EXECUTE find_customer ('1 OR 1=1');
-- !>
DEALLOCATE find_customer;
""",
        caption="Concatenated, the input became part of the query and returned every customer. As a parameter it is only ever a value: PostgreSQL tries to read '1 OR 1=1' as an integer and refuses. Drivers do this for you with placeholders (`%s` in psycopg, `?` in JDBC); lesson 7.1 shows the Python side.",
        hl=[3, 5, 6, 9]),
    DL(["Parameters, always", "Values travel separately from the SQL text, so they can never change its structure."],
       ["Identifiers from a list", "A table or column name cannot be a parameter. Choose it from a fixed allow-list in code, never from input."],
       ["Least privilege", "If an injection does happen, the role's grants limit the damage: a reader cannot DROP."],
       ["RLS for tenants", "Even an injected query cannot see rows the policy hides from the session."]),

    EX("Lock down a support role", "intermediate", 25,
       ["The support team needs to look up orders and their items to answer customer emails. They must not see customers' countries or sign-up dates, must not change anything, and must not see the events table.",
        "Create a group role `support` and a login role `sam` in it. Grant exactly what the job needs. Then, acting as sam, run the report below; it must work."],
       ["support may read orders and order_items in full, products in full, and only customer_id, name and tier of customers",
        "No write privilege of any kind, and nothing on events or employees",
        "As sam: each customer's name with their number of orders and total paid revenue (qty × unit_price, paid orders only), highest revenue first, then by name; include customers with no paid orders as 0",
        "Finish with RESET ROLE, and use Check on the report"],
       "Revenue per customer needs customers LEFT JOIN orders LEFT JOIN order_items, with the status test inside the ON clause so customers without paid orders survive (2.2). sam can only reference customer columns he was granted.",
       solution_sql("Roles, grants and the report run as sam", clean("sam", "support") + """CREATE ROLE support NOLOGIN;
CREATE ROLE sam LOGIN IN ROLE support;
GRANT SELECT ON orders, order_items, products TO support;
GRANT SELECT (customer_id, name, tier) ON customers TO support;

SET ROLE sam;
SELECT c.name,
       COUNT(DISTINCT o.order_id)                     AS paid_orders,
       COALESCE(SUM(oi.qty * oi.unit_price), 0)       AS revenue
FROM   customers c
LEFT   JOIN orders o       ON o.customer_id = c.customer_id AND o.status = 'paid'
LEFT   JOIN order_items oi ON oi.order_id   = o.order_id
GROUP  BY c.customer_id, c.name
ORDER  BY revenue DESC, c.name;
-- =>
RESET ROLE;
""", [P("**Column-level SELECT is enough for the report** because it references only customer_id and name. If the query had said `SELECT c.*`, it would have failed with permission denied, which is the grant doing its job."),
      P("**The status test sits in the ON clause.** Moved to WHERE, it would drop Mara and Iker, who have no paid orders, and the 0 rows the requirement asks for would disappear (2.2)."),
      P("**Nothing was granted to sam directly.** When Sam leaves, `DROP ROLE sam` removes him and the support group's privileges stay intact for the next person.")]),
       kind="Build"),

    CALLOUT("scenario", "Incident: the reporting login that could drop tables",
            "**Symptom.** A dashboard tool's database password leaked through a misconfigured public repository. Within hours, someone had copied the customers table and dropped two others.",
            "**Mechanism.** The dashboard connected as the database owner, because that was the account the team had when they set it up. Reading needed SELECT on six tables; the role could read, write and drop everything.",
            "**Fix.** A `reporting` group with SELECT on views that exclude personal columns, a dashboard login that belongs only to that group, and default privileges so new reporting views are covered automatically. Credentials moved to a secrets manager and are rotated. A repeat leak would expose six views and nothing else."),
]

L = lesson(
    "6.8",
    lede="**A database that everyone connects to as the owner has no security, only a password.** PostgreSQL decides what each connection may do through roles, privileges on objects, views that shape what a role can see, and row-level policies that filter rows before a query sees them. This lesson builds each layer on the shop and tests it by acting as the role, then closes the gap that bypasses all of them: SQL built by pasting text.",
    objectives=[
        "Design login and group roles so privileges are granted to jobs, not people",
        "Grant and revoke table, column and schema privileges, and test them with SET ROLE",
        "Use a view to expose a shaped, minimal version of a table",
        "Write row-level security policies with USING and WITH CHECK, and know who bypasses them",
        "Explain SQL injection and why parameters, least privilege and RLS each limit it",
    ],
    prerequisites=["6.6", "0.3"],
    blocks=blocks,
    takeaways=[
        "**Users and groups are both roles;** LOGIN is the only difference.",
        "**Grant privileges to group roles that name a job**, and make people and services members.",
        "**A new role can do nothing** until it is granted SELECT, INSERT, UPDATE or DELETE, per table and optionally per column.",
        "**GRANT … ON ALL TABLES covers today's tables only;** ALTER DEFAULT PRIVILEGES covers tomorrow's.",
        "**Test a permission design with SET ROLE**, and always RESET ROLE afterwards.",
        "**A view granted on its own is a boundary:** the role sees the view's columns and rows, not the table's.",
        "**Row-level security adds the policy to every query on the table;** USING filters reads, WITH CHECK guards writes.",
        "**Owners and superusers bypass RLS** unless the table is set to FORCE it. Test as the application's role.",
        "**SQL injection turns input into query text.** Parameters keep values as values; least privilege limits what an injection could do.",
    ],
    quiz=[
        Q("Analysts were granted `SELECT ON ALL TABLES IN SCHEMA public` last month. They cannot read a table created yesterday. Why?",
          ["The new table's name is longer than the grant allows", "That GRANT covered only tables existing when it ran", "Analysts must reconnect to refresh their privileges", "Tables need a primary key before they can be granted"], 1,
          "GRANT … ON ALL TABLES expands to the tables that exist at that moment. New tables get only their owner's privileges unless ALTER DEFAULT PRIVILEGES was set for the role that creates them."),
        Q("With the own_orders policy enabled, the storefront role runs `SELECT COUNT(*) FROM orders WHERE customer_id = 1` as customer 3. What happens?",
          ["It fails with a permission denied error", "It returns 0: the policy hides those rows", "It returns 3, since WHERE overrides policies", "It returns 12, since COUNT ignores policies"], 1,
          "The policy's USING clause is added to the query, so the effective condition is customer_id = 1 AND customer_id = 3, which no row satisfies. RLS hides rows silently rather than raising errors on reads."),
        Q("Who is not restricted by a row-level security policy by default?",
          ["Any role that was granted SELECT on the table", "The table's owner and superusers", "Roles that connect from the same host as the server", "Roles whose names begin with the prefix pg_"], 1,
          "Superusers and roles with BYPASSRLS always bypass policies, and so does the table owner unless FORCE ROW LEVEL SECURITY is set. That is why testing a policy as yourself, usually the owner, proves nothing."),
        Q("Why does `EXECUTE find_customer ('1 OR 1=1')` fail instead of returning every customer?",
          ["PostgreSQL detects and blocks the text OR 1=1", "A parameter is a value: it is parsed as an integer", "Prepared statements may only ever return a single row", "The quotes in the call make the statement invalid"], 1,
          "With a parameter, the SQL text was fixed when it was prepared and the input is only ever data for $1. The input cannot become part of the query, so it is read as an integer and rejected as invalid input."),
    ],
    interview=[
        IQ("core", "How would you give an analytics team read access to a production database?",
           "Not with the application's credentials. A NOLOGIN group role with SELECT on the tables or views they need, each analyst a LOGIN member of it, and ALTER DEFAULT PRIVILEGES so new reporting tables are covered. Personal columns go behind views, or the group gets column-level grants. Preferably they query a read replica or the warehouse, so a heavy query cannot slow the application.",
           "Mentioning the replica or warehouse shows you think about load as well as permissions; mentioning default privileges shows you have run this for more than a week."),
        IQ("advanced", "How does row-level security work in PostgreSQL, and what are its pitfalls?",
           "Enabling RLS on a table makes PostgreSQL add every applicable policy's USING expression to queries by non-owner roles, and check WITH CHECK on rows they insert or update. Multi-tenant apps set a session variable such as app.tenant_id and the policy compares to it. Pitfalls: owners and superusers bypass it, so test as the app role; the tenant variable must be set by trusted code; the filtered column needs an index; and connection pools must reset the variable between tenants.",
           "The connection-pool point is the one most candidates miss: a pooled connection that keeps the last tenant's setting leaks data."),
        IQ("core", "What is SQL injection and how do you prevent it?",
           "Building a query by concatenating input lets the input change the query's structure: `1 OR 1=1` turns a lookup into a dump. Prevent it with parameterised queries, so values travel separately from the SQL text; validate identifiers against an allow-list because they cannot be parameters; and run the application with least privilege so a mistake cannot drop or read everything. ORMs parameterise by default, but raw SQL inside them does not.",
           "Naming defence in depth (parameters first, then least privilege, then RLS) rather than one fix is what lifts the answer."),
    ],
)

emit(L, "courses/sql/lessons/06_design/6.8.js", "Users, Roles and Row-Level Security")
