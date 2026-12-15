"""Lesson 8.5 — Final Assessment: Twelve Problems."""
from functools import partial
from sqlkit import (CALLOUT, DIAGRAM, EX, GRID, H2, IQ, N, P, Q, SQL, TABLE, emit, grid_frame, lesson,
                    rows, solution_sql)

SETUP = """DROP TABLE IF EXISTS as_logins, as_invoices, as_contacts;
CREATE TABLE as_logins (user_id INTEGER NOT NULL, login_at TIMESTAMP NOT NULL);
CREATE TABLE as_invoices (invoice_no INTEGER PRIMARY KEY, issued_on DATE NOT NULL);
CREATE TABLE as_contacts (contact_id INTEGER PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL,
                          created_at TIMESTAMP NOT NULL);
INSERT INTO as_logins VALUES
 (1, '2025-03-01 08:10'), (1, '2025-03-02 09:00'), (1, '2025-03-03 07:45'), (1, '2025-03-05 12:00'),
 (1, '2025-03-06 08:30'), (1, '2025-03-08 10:00'), (1, '2025-03-09 11:15'), (1, '2025-03-10 09:20'),
 (1, '2025-03-11 08:05'), (2, '2025-03-01 18:00'), (2, '2025-03-03 18:30'), (2, '2025-03-05 19:00'),
 (3, '2025-03-02 07:00'), (3, '2025-03-03 07:05'), (3, '2025-03-03 21:40'), (3, '2025-03-04 06:55');
INSERT INTO as_invoices
SELECT n, DATE '2025-03-01' + (n - 1001) FROM generate_series(1001, 1015) AS n
WHERE  n NOT IN (1004, 1008, 1009, 1013);
INSERT INTO as_contacts VALUES
 (1, 'ana@example.com',   'Ana Ruiz',  '2025-01-04 10:00'), (2, ' Ana@Example.com', 'Ana R.',    '2025-02-11 09:30'),
 (3, 'ben@example.com',   'Ben Cole',  '2025-01-09 14:20'), (4, 'ben@example.com ', 'Ben Cole',  '2025-01-09 14:21'),
 (5, 'cai@example.com',   'Cai Lin',   '2025-02-01 16:00'), (6, 'ANA@example.com',  'Ana Ruiz',  '2025-03-02 08:15');"""

S = partial(SQL, chain=SETUP)
NEEDS = "-- needs the as_ tables: run the setup block in section 02 first\n"
SHOP = "-- uses the shop tables, already loaded on this page\n"

# ------------------------------------------------------ gaps-and-islands trace
ISL = """WITH days AS (SELECT DISTINCT user_id, login_at::date AS day FROM as_logins WHERE user_id = 1),
numbered AS (SELECT user_id, day, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day) AS rn FROM days)
SELECT day, rn, day - rn::int AS island FROM numbered ORDER BY day;"""
f, r = rows(ISL, chain=SETUP)
assert len(r) == 9, r
isl = {}
for i, row in enumerate(r):
    isl.setdefault(row[2], []).append(i)
groups = list(isl.values())
assert [len(g) for g in groups] == [3, 2, 4], groups
f2, r2 = rows("""WITH days AS (SELECT DISTINCT user_id, login_at::date AS day FROM as_logins WHERE user_id = 1),
numbered AS (SELECT user_id, day, day - (ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day))::int AS island FROM days)
SELECT MIN(day) AS first_day, MAX(day) AS last_day, COUNT(*) AS days FROM numbered GROUP BY island ORDER BY first_day;""", chain=SETUP)
frames = [
    grid_frame(f[:1], [[x[0]] for x in r], "User 1's distinct login days, in order. Two logins on one day must become one row first, or a streak would count the day twice. By eye there are runs of 3, 2 and 4 days; the query has to find them without comparing neighbours one pair at a time."),
    grid_frame(f[:2], [[x[0], x[1]] for x in r], "Number the days 1, 2, 3, ... with ROW_NUMBER. Inside a run of consecutive days, the day and the row number both go up by exactly one per row.", accent=[[i, 1] for i in range(len(r))]),
    grid_frame(f, [list(x) for x in r], "So day minus row number is constant inside a run, and jumps whenever a day is skipped. That difference is the island key: the same date for every row of one streak. Its value means nothing; only equality matters.",
               good=[[i, 2] for i in groups[0]], warn=[[i, 2] for i in groups[1]], accent=[[i, 2] for i in groups[2]]),
    grid_frame(f2, [list(x) for x in r2], "GROUP BY the island key: one row per streak, with its first day, last day and length. Keep the streaks of 3 or more days and the problem is solved. This is the gaps-and-islands pattern from 7.3."),
]
ISL_TRACE = GRID("Gaps and islands, one step per frame",
                 "Problem 10's technique on user 1's logins. Each frame is a query result from PostgreSQL; colours mark the three islands.",
                 frames, hint="Step through the technique.")

blocks = [
    H2("01", "how", "How to work an SQL problem"),
    P("This lesson is the course's final assessment: twelve problems of the kind asked in analyst, data and backend interviews, from beginner to advanced. Each has a **Check** button that compares your result with the reference. Attempt each one before opening the hints and the solution. A solution comes with its thought process, an alternative, the performance angle and a follow-up question, because in an interview the explanation is half the answer."),
    DIAGRAM("steps", "Seven steps, in this order",
            "Most wrong answers skip step 2 or step 4. Saying these steps out loud in an interview shows the interviewer how you think, which is what they are scoring.",
            items=[{"label": "Restate", "desc": "Say the problem back in one sentence; ask what ties and NULLs should do."},
                   {"label": "Name the grain", "desc": "What is one row of the answer? One per customer, per month, per streak?"},
                   {"label": "Find the tables", "desc": "Which tables hold the facts; which joins; which are one-to-many?"},
                   {"label": "List the edge cases", "desc": "Ties, NULLs, no rows, duplicates, the first and last period."},
                   {"label": "Build in steps", "desc": "One CTE per idea; run each before adding the next."},
                   {"label": "Verify by hand", "desc": "Check two or three rows against the raw data."},
                   {"label": "Discuss cost", "desc": "Indexes, sort sizes, and what changes at 100 million rows."}]),
    TABLE(["#", "Problem", "Level", "Pattern", "Target time"],
          [["1", "Second-highest salary", "beginner", "subquery / DENSE_RANK", "5 min"],
           ["2", "Nth-highest salary", "intermediate", "DENSE_RANK", "8 min"],
           ["3", "Employees earning more than their manager", "beginner", "self-join", "5 min"],
           ["4", "Highest-paid employee in each department", "intermediate", "top-N per group", "8 min"],
           ["5", "Department with the highest average salary", "intermediate", "GROUP BY, HAVING, ties", "8 min"],
           ["6", "Customers who never placed a paid order", "beginner", "anti-join", "5 min"],
           ["7", "Latest order for each customer", "intermediate", "DISTINCT ON / ROW_NUMBER", "8 min"],
           ["8", "Top two products by revenue in each category", "intermediate", "top-N per group, NULL groups", "10 min"],
           ["9", "Monthly revenue, running total and change", "intermediate", "GROUP BY + windows", "10 min"],
           ["10", "Streaks of three or more consecutive login days", "advanced", "gaps and islands", "15 min"],
           ["11", "Missing invoice numbers as ranges", "advanced", "LEAD, gaps", "12 min"],
           ["12", "Duplicate contacts: which rows to delete", "advanced", "normalise, ROW_NUMBER", "12 min"]],
          caption="The target times add up to about 105 minutes, which is interview pace. Score yourself: a Check pass on the first try is 2 points, after a hint 1 point. 20 or more is ready for most SQL rounds."),

    H2("02", "setup", "Data"),
    P("Problems 1 to 9 use the shop tables (customers, products, orders, order_items, employees), already loaded on this page. Problems 10 to 12 need three small tables of their own: logins, invoices and contacts. Run this block once before them."),
    SQL("Setup: three tables for problems 10 to 12", SETUP + """

SELECT 'as_logins' AS table_name, COUNT(*) AS row_count FROM as_logins
UNION ALL SELECT 'as_invoices', COUNT(*) FROM as_invoices
UNION ALL SELECT 'as_contacts', COUNT(*) FROM as_contacts;
-- =>
""", caption="Sixteen logins (user 3 logged in twice on 3 March), eleven invoices numbered 1001 to 1015 with four missing, and six contacts, three of which are the same person written differently."),
    SQL("The employees table, for problems 1 to 5", SHOP + """SELECT employee_id, name, manager_id, department, salary FROM employees ORDER BY salary DESC;
-- =>
""", caption="Ten people. Quentin and Rosa share a salary of 125,000, which is the tie several problems turn on. Nadia has no manager."),

    H2("03", "salary", "Problems 1 to 5: employees and salaries"),
    EX("Problem 1: the second-highest salary", "beginner", 5,
       ["Return the second-highest distinct salary in employees as a single column named second_highest. If there were no second salary, the query should return NULL rather than no row."],
       ["One row, one column", "Ties at the top must not count twice"],
       "The highest salary is MAX(salary). The second highest is the MAX of the salaries below that. A scalar subquery returns NULL, not zero rows, when nothing qualifies.",
       solution_sql("Second-highest salary", SHOP + """SELECT MAX(salary) AS second_highest
FROM   employees
WHERE  salary < (SELECT MAX(salary) FROM employees);
-- =>
""", [P("**Thought process.** 'Second highest' means second distinct value, so two people on the top salary must not make the top salary also the second. MAX below the MAX handles that, and an aggregate with no input rows returns NULL, which meets the 'NULL rather than no row' requirement for free."),
      P("**Alternative.** `SELECT DISTINCT salary FROM employees ORDER BY salary DESC LIMIT 1 OFFSET 1` is also correct for distinct values, but returns no row rather than NULL when there is no second salary; wrap it as a scalar subquery to get NULL."),
      P("**Performance.** With an index on salary both versions read a handful of index entries. **Follow-up:** 'now the third, or the Nth' leads to problem 2.")]),
       kind="Practice"),
    EX("Problem 2: the Nth-highest salary", "intermediate", 8,
       ["Return the 4th-highest distinct salary, as nth_salary. Write it so changing 4 to any N is a one-character edit."],
       ["Distinct salaries: equal salaries share a rank", "Return NULL if there are fewer than N distinct salaries"],
       "DENSE_RANK gives equal values the same rank and leaves no gaps, so rank N is the Nth distinct value. Wrap it in MAX so 'no such rank' gives NULL.",
       solution_sql("Nth-highest salary", SHOP + """SELECT MAX(salary) AS nth_salary
FROM  (SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS rnk
       FROM   employees) ranked
WHERE  rnk = 4;
-- =>
""", [P("**Thought process.** The distinct salaries are 190,000, 150,000, 131,000, 125,000 and so on, so the 4th is 125,000, earned by two people. DENSE_RANK numbers values 1, 2, 3, 4, 4, 5: ties share a rank and the next rank follows without a gap. RANK would give 1, 2, 3, 4, 4, 6, and ROW_NUMBER would give the tie two different numbers."),
      P("**Alternative.** `OFFSET N-1` on DISTINCT salaries, or a correlated count: the salary with exactly N-1 distinct salaries above it. The correlated version is O(n²) without an index and is the answer interviewers used to expect before window functions."),
      P("**Follow-up:** 'make it a function of N'. In PostgreSQL, `CREATE FUNCTION nth_salary(n int) RETURNS int LANGUAGE sql AS $$ ... WHERE rnk = n $$`, and say what it returns when n is 0 or negative.")]),
       kind="Practice"),
    EX("Problem 3: employees who earn more than their manager", "beginner", 5,
       ["List each employee who earns more than their direct manager: employee name, employee salary, manager name, manager salary."],
       ["Only direct managers", "Order by employee name"],
       "A self-join: employees e, joined to employees m where m.employee_id = e.manager_id. An inner join is right, because someone with no manager cannot out-earn one.",
       solution_sql("More than their manager", SHOP + """SELECT e.name AS employee, e.salary, m.name AS manager, m.salary AS manager_salary
FROM   employees e
JOIN   employees m ON m.employee_id = e.manager_id
WHERE  e.salary > m.salary
ORDER  BY e.name;
-- =>
""", [P("**Thought process.** Each employee row needs its manager's salary on the same row, and that salary lives in another row of the same table: the definition of a self-join. Tomas earns 131,000 under Quentin's 125,000."),
      P("**Alternative.** A correlated subquery, `WHERE salary > (SELECT salary FROM employees m WHERE m.employee_id = e.manager_id)`. Same result; the join is easier to extend when you also want the manager's name."),
      P("**Follow-up:** 'more than anyone above them in the chain, not just the direct manager' needs a recursive CTE walking up the hierarchy (4.3).")]),
       kind="Practice"),
    EX("Problem 4: the highest-paid employee in each department", "intermediate", 8,
       ["For each department, return the employee or employees with the highest salary: department, name, salary. If two people tie for the top, return both."],
       ["Order by department, then name"],
       "RANK() OVER (PARTITION BY department ORDER BY salary DESC) and keep rank 1. ROW_NUMBER would silently drop one of a tied pair.",
       solution_sql("Top earner per department", SHOP + """SELECT department, name, salary
FROM  (SELECT department, name, salary,
              RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS rnk
       FROM   employees) ranked
WHERE  rnk = 1
ORDER  BY department, name;
-- =>
""", [P("**Thought process.** 'Per department' is the partition; 'highest' is the order; 'include ties' picks RANK or DENSE_RANK over ROW_NUMBER. No department ties at the top in this data, so test the tie rule in your head: if Tomas earned 150,000 like Oscar, RANK would return both of them and ROW_NUMBER only one, chosen arbitrarily. Asking what ties should do earns credit before writing any SQL."),
      P("**Alternative.** Join to a grouped subquery: `JOIN (SELECT department, MAX(salary) AS top FROM employees GROUP BY department) t ON t.department = e.department AND e.salary = t.top`. It also keeps ties, and is the portable answer for engines without window functions. PostgreSQL's DISTINCT ON keeps exactly one row per department, so it does not keep ties."),
      P("**Performance.** An index on (department, salary DESC) lets PostgreSQL read each department's top without sorting the whole table.")]),
       kind="Practice"),
    EX("Problem 5: the department with the highest average salary", "intermediate", 8,
       ["Return the department or departments with the highest average salary, among departments with at least two employees: department, headcount and average salary rounded to two decimals."],
       ["Exclude single-person departments", "Return all departments tied for the top"],
       "GROUP BY department with HAVING COUNT(*) >= 2, then keep the rows whose average equals the maximum average. ORDER BY ... LIMIT 1 would drop a tie.",
       solution_sql("Highest average salary", SHOP + """WITH dept AS (
    SELECT department, COUNT(*) AS headcount, AVG(salary) AS avg_salary
    FROM   employees
    GROUP  BY department
    HAVING COUNT(*) >= 2
)
SELECT department, headcount, ROUND(avg_salary, 2) AS avg_salary
FROM   dept
WHERE  avg_salary = (SELECT MAX(avg_salary) FROM dept);
-- =>
""", [P("**Thought process.** Without the headcount rule the answer is 'exec', Nadia alone, which is a correct answer to a useless question. Interviewers often leave that rule out to see whether you ask. HAVING filters groups after aggregation; WHERE could not test COUNT(*)."),
      P("**Rounding last.** The comparison uses the unrounded average, and ROUND is applied only for display. Rounding first could make two different averages tie."),
      P("**Follow-up:** 'show every department with its rank by average salary' turns the WHERE into `RANK() OVER (ORDER BY AVG(salary) DESC)` in the grouped query.")]),
       kind="Practice"),

    H2("04", "orders", "Problems 6 to 9: customers and orders"),
    CALLOUT("trap", "NOT IN and NULL",
            "`WHERE customer_id NOT IN (SELECT customer_id FROM orders)` returns **no rows at all** if the subquery contains a single NULL, because `x NOT IN (1, NULL)` is never true. orders.customer_id is NOT NULL here, so it would work, until someone relaxes the column. NOT EXISTS has no such trap and is the answer to give (4.1)."),
    EX("Problem 6: customers who never placed a paid order", "beginner", 5,
       ["List customers with no paid order: customer_id and name, ordered by customer_id. Customers whose only orders were cancelled or refunded count as having no paid order."],
       ["Use NOT EXISTS or a LEFT JOIN, not NOT IN"],
       "NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id AND o.status = 'paid'). The status test belongs inside the subquery.",
       solution_sql("No paid order", SHOP + """SELECT c.customer_id, c.name
FROM   customers c
WHERE  NOT EXISTS (SELECT 1 FROM orders o
                   WHERE  o.customer_id = c.customer_id AND o.status = 'paid')
ORDER  BY c.customer_id;
-- =>
""", [P("**Thought process.** Mara has never ordered; Iker has one order, which was cancelled. 'Never placed a paid order' includes both, which is why the status filter goes inside the NOT EXISTS: moved outside, it could not see Mara at all."),
      P("**Alternative.** `LEFT JOIN orders o ON o.customer_id = c.customer_id AND o.status = 'paid' WHERE o.order_id IS NULL`. The status test must stay in the ON clause, for the same reason as in 2.2. PostgreSQL plans both as an anti-join."),
      P("**Follow-up:** 'customers who ordered in January but not in February' is the same anti-join with date conditions on each side.")]),
       kind="Practice"),
    EX("Problem 7: the latest order for each customer", "intermediate", 8,
       ["For every customer who has ordered, return their most recent order: customer name, order_id, placed_at and status. Order by customer name."],
       ["One row per customer", "Any status counts"],
       "ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY placed_at DESC) and keep row 1, or PostgreSQL's DISTINCT ON (customer_id) ... ORDER BY customer_id, placed_at DESC.",
       solution_sql("Latest order per customer", SHOP + """SELECT name, order_id, placed_at, status
FROM  (SELECT DISTINCT ON (o.customer_id)
              c.name, o.order_id, o.placed_at, o.status
       FROM   orders o JOIN customers c USING (customer_id)
       ORDER  BY o.customer_id, o.placed_at DESC, o.order_id DESC) latest
ORDER  BY name;
-- =>
""", [P("**Thought process.** 'Latest per customer' is top-1 per group. DISTINCT ON keeps the first row of each customer_id in the ORDER BY order, so the ORDER BY must start with the DISTINCT ON columns and then put the newest first. order_id DESC breaks a tie between two orders at the same moment, so the result is deterministic."),
      P("**Why the wrapper.** DISTINCT ON forces the inner ORDER BY to start with customer_id, so the rows come out in customer_id order. The task asks for name order, so an outer query re-sorts the seven survivors. The Check compares order too, because the reference sorts by name."),
      P("**Portable version and performance.** ROW_NUMBER in a subquery works in every engine. On a large table an index on (customer_id, placed_at DESC) turns both into one index scan, and a LATERAL join with LIMIT 1 per customer is fastest when customers are few and orders many.")]),
       kind="Practice"),
    EX("Problem 8: the top two products by revenue in each category", "intermediate", 10,
       ["Using paid orders only, return the two products with the most revenue in each category: category, product name and revenue. Keep ties. Products with no category form their own group, shown as '(none)'."],
       ["Revenue is qty × unit_price from order_items", "Order by category, then revenue descending"],
       "Aggregate revenue per product first, then RANK within category. COALESCE the category to '(none)' before partitioning, or decide deliberately that NULL forms its own partition (it does).",
       solution_sql("Top two per category", SHOP + """WITH revenue AS (
    SELECT COALESCE(p.category, '(none)') AS category, p.name,
           SUM(i.qty * i.unit_price) AS revenue
    FROM   order_items i
    JOIN   orders o   ON o.order_id = i.order_id AND o.status = 'paid'
    JOIN   products p ON p.product_id = i.product_id
    GROUP  BY 1, p.name
)
SELECT category, name, revenue
FROM  (SELECT *, RANK() OVER (PARTITION BY category ORDER BY revenue DESC) AS rnk FROM revenue) r
WHERE  rnk <= 2
ORDER  BY category, revenue DESC;
-- =>
""", [P("**Thought process.** Three steps: filter to paid orders, aggregate to one row per product, rank within category. Ranking before aggregating would rank order lines. The toaster sold twice, once in refunded order 103 and once in paid order 104, so its paid revenue is 45.00, not 90.00; without the status filter it would be overstated, and in a closer race it could take the wrong rank."),
      P("**NULL as a group.** PARTITION BY and GROUP BY both put NULLs together, so the gift card would form its own group even without COALESCE. The COALESCE is for the reader, who should never see a blank category."),
      P("**Follow-up:** 'include categories with no sales' needs the category list on the left of an outer join, from products rather than order_items.")]),
       kind="Practice"),
    EX("Problem 9: monthly revenue, running total and change", "intermediate", 10,
       ["For paid orders, return one row per month: month (first day), revenue, the running total of revenue so far, and the change from the previous month (NULL for the first month)."],
       ["Order by month"],
       "GROUP BY date_trunc('month', placed_at). Window functions run after GROUP BY, so SUM(SUM(...)) OVER (ORDER BY month) is the running total and LAG(SUM(...)) the previous month.",
       solution_sql("Monthly revenue", SHOP + """SELECT date_trunc('month', o.placed_at)::date              AS month,
       SUM(i.qty * i.unit_price)                             AS revenue,
       SUM(SUM(i.qty * i.unit_price)) OVER (ORDER BY date_trunc('month', o.placed_at)::date) AS running_total,
       SUM(i.qty * i.unit_price)
         - LAG(SUM(i.qty * i.unit_price)) OVER (ORDER BY date_trunc('month', o.placed_at)::date) AS change
FROM   orders o JOIN order_items i USING (order_id)
WHERE  o.status = 'paid'
GROUP  BY 1
ORDER  BY 1;
-- =>
""", [P("**Thought process.** Two levels: the GROUP BY makes one row per month, and the windows look across those month rows. `SUM(SUM(x)) OVER` reads oddly but is exactly that: the inner SUM is the month's revenue, the outer one accumulates it."),
      P("**Missing months.** If a month had no paid orders it would have no row, LAG would compare with two months back, and the change would be wrong. Joining to a generated list of months first (8.2) fixes it; mention it even when the data has no gaps."),
      P("**Follow-up:** 'percentage change' is `100.0 * (revenue - previous) / NULLIF(previous, 0)`; NULLIF prevents a division-by-zero error.")]),
       kind="Practice"),

    H2("05", "patterns", "Problems 10 to 12: patterns"),
    ISL_TRACE,
    EX("Problem 10: streaks of three or more consecutive login days", "advanced", 15,
       ["From as_logins, find every streak of three or more consecutive days on which a user logged in: user_id, first day, last day and length in days. A user may log in several times a day."],
       ["Order by user_id, then first day", "Run the setup block in section 02 first"],
       "Reduce to distinct (user, date) first. Then day minus ROW_NUMBER() OVER (PARTITION BY user ORDER BY day) is constant within a streak: group by it.",
       solution_sql("Login streaks", NEEDS + """WITH days AS (
    SELECT DISTINCT user_id, login_at::date AS day FROM as_logins
), islands AS (
    SELECT user_id, day,
           day - (ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day))::int AS island
    FROM   days
)
SELECT user_id, MIN(day) AS first_day, MAX(day) AS last_day, COUNT(*) AS days
FROM   islands
GROUP  BY user_id, island
HAVING COUNT(*) >= 3
ORDER  BY user_id, first_day;
-- =>
""", [P("**Thought process.** Comparing each day with the previous one (LAG) finds where streaks break but leaves the grouping still to do. Subtracting a row number turns 'consecutive' into 'equal', and equality is what GROUP BY understands. The step-through above shows the key for user 1."),
      P("**The DISTINCT is essential.** User 3 logged in twice on 3 March. Without DISTINCT the two rows get row numbers 2 and 3, the key changes between them, and the 3-day streak splits in two."),
      P("**Follow-up:** 'the longest streak per user' adds a ROW_NUMBER over the streaks ordered by length; 'streaks allowing one missed day' is a different problem, solved with LAG and a running count of breaks longer than two days.")], chain=SETUP),
       kind="Practice"),
    EX("Problem 11: missing invoice numbers, as ranges", "advanced", 12,
       ["Invoice numbers should be continuous. List the gaps as ranges: gap_start and gap_end (both missing numbers), ordered by gap_start. A single missing number is a range where start equals end."],
       ["Run the setup block in section 02 first"],
       "LEAD(invoice_no) OVER (ORDER BY invoice_no) gives the next number that exists. Wherever next > current + 1, the gap runs from current + 1 to next - 1.",
       solution_sql("Invoice gaps", NEEDS + """SELECT invoice_no + 1 AS gap_start, next_no - 1 AS gap_end
FROM  (SELECT invoice_no, LEAD(invoice_no) OVER (ORDER BY invoice_no) AS next_no
       FROM   as_invoices) n
WHERE  next_no > invoice_no + 1
ORDER  BY gap_start;
-- =>
""", [P("**Thought process.** A gap is visible only between two numbers that exist, so look at each number and the next one. The last invoice has no next number; its LEAD is NULL, the comparison is NULL, and the row drops out, which is right."),
      P("**Alternative.** `generate_series(MIN, MAX)` EXCEPT the existing numbers lists every missing number; collapsing those into ranges is then a gaps-and-islands problem. Correct, and much slower on a range of millions."),
      P("**Follow-up:** 'are numbers missing before the first or after the last?' needs the expected range from the business, not the data. Sequences in PostgreSQL leave gaps after rolled-back inserts, so gaps in an identity column are normal and not evidence of deletion.")], chain=SETUP),
       kind="Practice"),
    EX("Problem 12: duplicate contacts, and which rows to delete", "advanced", 12,
       ["as_contacts has the same email written in different ways (case, stray spaces). Treat emails as equal after trimming and lower-casing. For each duplicated email, keep the oldest contact and list the others to delete: contact_id, email as stored, the normalised email, and the contact_id being kept."],
       ["Order by contact_id", "Run the setup block in section 02 first"],
       "Normalise with lower(trim(email)). ROW_NUMBER() OVER (PARTITION BY the normalised email ORDER BY created_at, contact_id) = 1 is the keeper; FIRST_VALUE(contact_id) over the same window names it on every row.",
       solution_sql("Contacts to delete", NEEDS + """WITH ranked AS (
    SELECT contact_id, email, lower(trim(email)) AS normalised,
           ROW_NUMBER()  OVER w AS rn,
           FIRST_VALUE(contact_id) OVER w AS keep_id
    FROM   as_contacts
    WINDOW w AS (PARTITION BY lower(trim(email)) ORDER BY created_at, contact_id)
)
SELECT contact_id, email, normalised, keep_id
FROM   ranked
WHERE  rn > 1
ORDER  BY contact_id;
-- =>
""", [P("**Thought process.** 'Duplicate' must be defined before it can be found: here, equal after normalising. Ana appears three times and Ben twice; Ben's two rows were created a minute apart, the signature of a double-submitted form. The keeper is the oldest, with contact_id breaking any tie."),
      P("**Deleting safely.** `DELETE FROM as_contacts WHERE contact_id IN (SELECT contact_id FROM ranked WHERE rn > 1)`, run inside a transaction after checking the count, and after re-pointing anything that references the deleted ids to keep_id. Then add a unique index on `lower(trim(email))` so it cannot happen again (5.2)."),
      P("**Follow-up:** 'duplicates by name and phone where either may be missing' leads to fuzzy matching, which belongs in a data-cleaning pipeline (7.6) rather than one query.")], chain=SETUP),
       kind="Practice"),

    H2("06", "next", "After the assessment"),
    TABLE(["If you struggled with", "Revisit"],
          [["1, 2, 4, 7, 8: ties, ranks, top-N", "3.2 Ranking, 7.2 Top-N per group"],
           ["3, 6: self-joins and anti-joins", "2.2 Outer joins, 2.5 Self-joins, 4.1 Subqueries"],
           ["5, 9: grouping and windows together", "1.4 Aggregation, 3.4 LAG and LEAD"],
           ["10, 11: sequences and streaks", "7.3 Gaps and islands"],
           ["12: duplicates and cleaning", "7.6 Cleaning data in SQL"]],
          caption="The interview question bank (track switch at the top of the course page) has over a hundred more problems by topic."),
    CALLOUT("mental", "What interviewers are actually scoring",
            "A correct query is the minimum. The signal is in the questions you ask first (ties? NULLs? which statuses count?), the edge cases you name before being asked, building the query in readable steps, checking a row by hand, and knowing what would make it slow. A candidate who says 'RANK, because you said ties should both appear' beats one who silently writes ROW_NUMBER and happens to pass."),

    CALLOUT("scenario", "Incident: the interview question that reached production",
            "**Symptom.** A team's 'top customer per region' report quietly left out one of two customers who were tied for first place in two regions. One of the missing customers was a key account.",
            "**Mechanism.** The query used ROW_NUMBER, which gives tied rows different numbers in an arbitrary order and keeps one. It passed review because the test data had no ties.",
            "**Fix.** RANK, a test case with a tie, and a comment stating the tie rule. The same three-line change is problem 4 of this assessment, which is why the question is asked in interviews."),
]

L = lesson(
    "8.5",
    lede="**Twelve problems, each one a pattern you will meet again.** This is the course's final assessment and an interview rehearsal: work each problem before reading its solution, use Check to test your query against the reference, and read the solution notes for the thought process, an alternative, the performance angle and the follow-up an interviewer would ask next.",
    objectives=[
        "Apply a repeatable seven-step method to unfamiliar SQL problems",
        "Handle ties deliberately with DENSE_RANK, RANK, ROW_NUMBER and DISTINCT ON",
        "Write anti-joins that are safe with NULLs, and self-joins over hierarchies",
        "Combine GROUP BY with window functions for running totals and period changes",
        "Solve gaps-and-islands, sequence-gap and deduplication problems, and explain them",
    ],
    prerequisites=["3.2", "3.4", "4.1", "7.2", "7.3"],
    blocks=blocks,
    takeaways=[
        "**Restate the problem and name the grain of the answer** before writing SQL.",
        "**Ask what ties should do:** DENSE_RANK for the Nth distinct value, RANK to keep ties, ROW_NUMBER for exactly one.",
        "**An aggregate over no rows returns NULL;** a scalar subquery is how to return NULL instead of no row.",
        "**Use NOT EXISTS for 'never',** never NOT IN over a column that can hold NULL.",
        "**Put filters on the optional side of an outer join in ON,** or the join turns inner.",
        "**Window functions run after GROUP BY,** so SUM(SUM(x)) OVER is a running total of group totals.",
        "**Day minus ROW_NUMBER is constant inside a streak:** the gaps-and-islands key.",
        "**LEAD shows the next value that exists,** which is where every gap begins.",
        "**Define a duplicate before finding it,** and keep a deterministic survivor.",
    ],
    quiz=[
        Q("Which function returns the 4th-highest distinct salary when two people tie for 4th?",
          ["ROW_NUMBER() OVER (ORDER BY salary DESC) = 4", "DENSE_RANK() OVER (ORDER BY salary DESC) = 4", "RANK() OVER (ORDER BY salary DESC) = 4, always", "NTILE(4) OVER (ORDER BY salary DESC) = 4"], 1,
          "DENSE_RANK gives tied values the same rank and continues without a gap, so rank 4 is the 4th distinct salary. RANK also works here, but would skip ranks after an earlier tie; ROW_NUMBER splits ties; NTILE makes buckets of rows."),
        Q("`WHERE id NOT IN (SELECT customer_id FROM orders)` returns no rows. What is the likely cause?",
          ["Every customer has placed at least one order", "The subquery returns at least one NULL", "NOT IN cannot be used with a subquery", "The subquery returns duplicate customer ids"], 1,
          "x NOT IN (..., NULL) is never true: it is false when x matches and NULL otherwise. One NULL in the subquery empties the result. NOT EXISTS is not affected, which is why it is the safe choice."),
        Q("In the login-streak solution, why is `SELECT DISTINCT user_id, login_at::date` the first step?",
          ["To make the query faster on large login tables", "Two logins in a day would break the island key", "ROW_NUMBER requires DISTINCT input to work", "To drop the users who logged in only once overall"], 1,
          "Two rows for the same day get consecutive row numbers but the same date, so day minus row number changes between them and the streak splits. Reducing to one row per user per day first keeps the key constant."),
        Q("The top earner per department uses ROW_NUMBER and two people tie for the top. What happens?",
          ["Both appear, sharing row number 1", "One appears, chosen arbitrarily", "The query fails with a tie error", "Neither appears in the result"], 1,
          "ROW_NUMBER always gives distinct numbers, so one of the tied rows gets 1 and the other 2, in whatever order the engine reads them. The result is incomplete and can change between runs. RANK keeps both."),
    ],
    interview=[
        IQ("core", "Find the second-highest salary. What if there's a tie, or no second salary?",
           "`SELECT MAX(salary) FROM employees WHERE salary < (SELECT MAX(salary) FROM employees)`. It returns the second distinct value, so a tie at the top does not count twice, and it returns NULL when there is no second salary, because MAX over no rows is NULL. For the general Nth, DENSE_RANK in a subquery, wrapped in MAX to get NULL rather than no row.",
           "Answering the two edge cases before being asked is what interviewers hope to hear."),
        IQ("advanced", "Find users who logged in on three or more consecutive days.",
           "Reduce to one row per user and day, then compute day minus ROW_NUMBER() OVER (PARTITION BY user ORDER BY day). That value is constant within a run of consecutive days, so GROUP BY user and that key, and keep groups with COUNT(*) >= 3. I would mention the DISTINCT step, time zones when converting timestamps to dates, and that LAG-based solutions need a second pass to group the runs.",
           "Naming the pattern, gaps and islands, and the DISTINCT and time-zone details shows experience."),
        IQ("advanced", "How do you remove duplicate rows and keep one?",
           "Define equality first, for example lower(trim(email)). Rank the rows within each duplicate group with ROW_NUMBER, ordered by the rule for the survivor (oldest, most complete, with an id as tie-breaker). Delete where the row number is above 1, in a transaction, after re-pointing references to the survivor. Then add a unique constraint or index on the normalised value so it cannot recur.",
           "The prevention step, a unique index on the normalised expression, is the part most candidates leave out."),
    ],
)

emit(L, "courses/sql/lessons/08_projects/8.5.js", "Final Assessment: Twelve Problems")
