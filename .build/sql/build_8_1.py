"""Lesson 8.1 — Project: An Employee Database, from Schema to Report."""
from functools import partial
from sqlkit import (CALLOUT, DIAGRAM, DL, EX, GRID, H2, IQ, N, P, Q, SQL, TABLE, emit, grid_frame, lesson,
                    rows, solution_sql)

SETUP = """DROP TABLE IF EXISTS hr_assignments, hr_projects, hr_salary_history, hr_employees, hr_departments;

CREATE TABLE hr_departments (
    dept_id   INTEGER PRIMARY KEY,
    name      TEXT NOT NULL UNIQUE,
    budget    NUMERIC(12, 2) NOT NULL CHECK (budget > 0)
);
CREATE TABLE hr_employees (
    emp_id     INTEGER PRIMARY KEY,
    name       TEXT NOT NULL,
    email      TEXT NOT NULL UNIQUE,
    dept_id    INTEGER NOT NULL REFERENCES hr_departments,
    manager_id INTEGER REFERENCES hr_employees,
    title      TEXT NOT NULL,
    salary     NUMERIC(10, 2) NOT NULL CHECK (salary > 0),
    hired_on   DATE NOT NULL,
    left_on    DATE,
    CHECK (left_on IS NULL OR left_on >= hired_on),
    CHECK (manager_id <> emp_id)
);
CREATE TABLE hr_salary_history (
    emp_id     INTEGER NOT NULL REFERENCES hr_employees,
    effective  DATE NOT NULL,
    salary     NUMERIC(10, 2) NOT NULL CHECK (salary > 0),
    PRIMARY KEY (emp_id, effective)
);
CREATE TABLE hr_projects (
    project_id INTEGER PRIMARY KEY,
    name       TEXT NOT NULL,
    dept_id    INTEGER NOT NULL REFERENCES hr_departments,
    starts     DATE NOT NULL,
    ends       DATE,
    CHECK (ends IS NULL OR ends > starts)
);
CREATE TABLE hr_assignments (
    emp_id     INTEGER NOT NULL REFERENCES hr_employees,
    project_id INTEGER NOT NULL REFERENCES hr_projects,
    role       TEXT NOT NULL CHECK (role IN ('lead', 'member')),
    PRIMARY KEY (emp_id, project_id)
);

INSERT INTO hr_departments VALUES
 (1, 'Engineering', 900000), (2, 'Sales', 450000), (3, 'Finance', 300000), (4, 'Support', 200000), (5, 'Executive', 400000);
INSERT INTO hr_employees VALUES
 (1,  'Ines Ferreira', 'ines@corp.example',  5, NULL, 'CEO',            210000, '2018-03-01', NULL),
 (2,  'Karl Weiss',    'karl@corp.example',  1, 1,    'VP Engineering', 165000, '2018-09-10', NULL),
 (3,  'Lena Okafor',   'lena@corp.example',  2, 1,    'VP Sales',       140000, '2019-01-14', NULL),
 (4,  'Marco Rossi',   'marco@corp.example', 1, 2,    'Staff Engineer', 172000, '2019-05-20', NULL),
 (5,  'Noor Haddad',   'noor@corp.example',  1, 2,    'Engineer',       118000, '2021-02-01', NULL),
 (6,  'Omar Bakr',     'omar@corp.example',  1, 4,    'Engineer',       106000, '2022-07-11', NULL),
 (7,  'Pia Larsen',    'pia@corp.example',   2, 3,    'Account Exec',    92000, '2020-11-02', NULL),
 (8,  'Quinn Adeyemi', 'quinn@corp.example', 2, 3,    'Account Exec',    92000, '2023-03-06', NULL),
 (9,  'Rhea Kapoor',   'rhea@corp.example',  3, 1,    'Controller',     125000, '2019-08-19', NULL),
 (10, 'Sven Berg',     'sven@corp.example',  3, 9,    'Analyst',         78000, '2024-01-08', NULL),
 (11, 'Tara Ndlovu',   'tara@corp.example',  4, 3,    'Support Lead',    76000, '2020-04-27', NULL),
 (12, 'Ugo Mensah',    'ugo@corp.example',   4, 11,   'Support Agent',   54000, '2023-09-18', '2025-02-28');
INSERT INTO hr_salary_history VALUES
 (1, '2018-03-01', 180000), (1, '2022-01-01', 210000),
 (2, '2018-09-10', 140000), (2, '2021-01-01', 155000), (2, '2023-01-01', 165000),
 (3, '2019-01-14', 120000), (3, '2022-01-01', 140000),
 (4, '2019-05-20', 130000), (4, '2021-01-01', 150000), (4, '2023-01-01', 172000),
 (5, '2021-02-01',  98000), (5, '2023-01-01', 110000), (5, '2024-07-01', 118000),
 (6, '2022-07-11',  96000), (6, '2024-01-01', 104000),
 (7, '2020-11-02',  80000), (7, '2023-01-01',  92000),
 (8, '2023-03-06',  92000),
 (9, '2019-08-19', 105000), (9, '2022-01-01', 125000),
 (10, '2024-01-08', 78000),
 (11, '2020-04-27', 62000), (11, '2023-01-01', 76000),
 (12, '2023-09-18', 54000);
INSERT INTO hr_projects VALUES
 (1, 'Checkout rewrite', 1, '2024-09-01', NULL), (2, 'Data platform', 1, '2025-01-15', NULL),
 (3, 'EMEA expansion',   2, '2024-06-01', '2025-06-30'), (4, 'Close automation', 3, '2025-02-01', NULL),
 (5, 'Help centre',      4, '2025-03-01', NULL);
INSERT INTO hr_assignments VALUES
 (4, 1, 'lead'), (5, 1, 'member'), (6, 1, 'member'), (5, 2, 'lead'), (6, 2, 'member'), (4, 2, 'member'),
 (3, 3, 'lead'), (7, 3, 'member'), (8, 3, 'member'), (9, 4, 'lead'), (10, 4, 'member'),
 (11, 5, 'member'), (12, 5, 'member');"""

S = partial(SQL, chain=SETUP)
NEEDS = "-- needs the hr_ tables: run the setup block in section 02 first\n"

ORG = """WITH RECURSIVE org AS (
    SELECT emp_id, name, manager_id, 0 AS depth, name::TEXT AS path
    FROM   hr_employees WHERE manager_id IS NULL
    UNION ALL
    SELECT e.emp_id, e.name, e.manager_id, o.depth + 1, o.path || ' > ' || e.name
    FROM   hr_employees e JOIN org o ON e.manager_id = o.emp_id
    WHERE  e.left_on IS NULL
)"""

# ----------------------------------------------------- recursion step-through
frames = []
seen = []
for d in range(4):
    f, r = rows(ORG + f"\nSELECT depth, name, path FROM org WHERE depth <= {d} ORDER BY depth, path;", chain=SETUP)
    new = [i for i, row in enumerate(r) if row[0] == str(d)]
    note = {0: "The anchor runs once: the employee with no manager. That is the whole of iteration 0, and the working table holds one row.",
            1: "Iteration 1 joins hr_employees to the rows found in the last step: everyone whose manager_id is Ines. Three new rows, each path extended by one name.",
            2: "Iteration 2 joins to the three rows found in iteration 1 only, not to the whole result so far. Six people who report to Karl, Lena or Rhea.",
            3: "Iteration 3 finds Omar under Marco and nobody else: Ugo, under Tara, has left, so the WHERE excludes him. The next iteration finds no rows and the recursion stops."}[d]
    frames.append(grid_frame(f, r, note, good=[[i, c] for i in new for c in range(3)]))
f4, r4 = rows(ORG + "\nSELECT COUNT(*) FROM org;", chain=SETUP)
assert r4[0][0] == "11", r4
ORG_TRACE = GRID("WITH RECURSIVE, one iteration per frame",
                 "Each frame is the org chart after one more iteration, read from PostgreSQL by limiting the depth. New rows are highlighted. The recursion is a loop: each step sees only the previous step's rows (4.3).",
                 frames, hint="Step through the iterations.")

blocks = [
    H2("01", "brief", "The brief"),
    P("A 60-person company keeps its people data in spreadsheets: one for staff, one for salaries, one for projects. The spreadsheets disagree, nobody can say what the payroll is against budget, and an audit found someone still listed as active months after leaving. Your job is to **design the database, load it, keep it correct through everyday changes, and answer the questions management keeps asking**. The data here is a 12-person slice so every result fits on screen; the queries work unchanged on 60 people or 60,000."),
    TABLE(["Deliverable", "What 'done' means", "Lessons it draws on"],
          [["1. Schema", "every rule in the brief enforced by a constraint, not by hope", "0.3, 6.4"],
           ["2. Changes", "hire, raise, transfer and leave, each atomic and leaving history", "0.3, 6.1"],
           ["3. Reports", "payroll vs budget, pay against manager, org chart, staffing", "2.4, 3.2, 4.3"],
           ["4. Data checks", "queries that return no rows when the data is right", "7.4, 7.6"]]),

    H2("02", "schema", "The schema, and the rules it enforces"),
    P("Five tables. Employees belong to one department and report to one manager, who is also an employee (a **self-reference**). Salaries change over time, so the current salary lives on the employee and every change is a row in **salary history**. Employees and projects are many-to-many, so an **assignment** table sits between them with the role. Nobody is deleted when they leave: `left_on` records the date, because payroll, audits and history need the row."),
    DIAGRAM("flow", "Five tables and their keys",
            "Arrows point from the foreign key to the key it references. hr_employees references itself through manager_id; hr_assignments turns the many-to-many between people and projects into two one-to-manys.",
            nodes=[N("dep", "hr_departments", "dept_id · name · budget", "accent"), N("emp", "hr_employees", "emp_id · dept_id · manager_id", "teal"),
                   N("sal", "hr_salary_history", "(emp_id, effective)"), N("prj", "hr_projects", "project_id · dept_id"),
                   N("asg", "hr_assignments", "(emp_id, project_id) · role", "warn"), N("mgr", "manager_id → emp_id", "self-reference", "violet")],
            edges=[["emp", "dep", "dept_id"], ["sal", "emp", "emp_id"], ["prj", "dep", "dept_id"], ["asg", "emp"], ["asg", "prj"], ["emp", "mgr"]], cols=3),
    TABLE(["Rule from the brief", "Enforced by"],
          [["Every employee is in exactly one existing department", "dept_id NOT NULL REFERENCES hr_departments"],
           ["A manager must be a real employee, and not yourself", "manager_id REFERENCES hr_employees, CHECK (manager_id <> emp_id)"],
           ["Emails are unique", "email UNIQUE"],
           ["Nobody leaves before joining", "CHECK (left_on IS NULL OR left_on >= hired_on)"],
           ["One salary change per person per day", "PRIMARY KEY (emp_id, effective)"],
           ["One assignment per person per project, role lead or member", "PRIMARY KEY (emp_id, project_id), CHECK (role IN …)"]]),
    SQL("Setup: the five tables and their data (run this first)", SETUP + """

SELECT (SELECT COUNT(*) FROM hr_departments) AS departments, (SELECT COUNT(*) FROM hr_employees) AS employees,
       (SELECT COUNT(*) FROM hr_salary_history) AS salary_rows, (SELECT COUNT(*) FROM hr_projects) AS projects,
       (SELECT COUNT(*) FROM hr_assignments) AS assignments;
-- =>
""",
        caption="Run this once on the page; every later block and every Check uses these tables. It drops and recreates them, so running it again is also how you start the project over. Look for the deliberate problems: someone who earns more than their manager, two people on the same salary, a project with no lead, and one salary that does not match its history.",
        hl=["CHECK (manager_id <> emp_id)", "PRIMARY KEY (emp_id, effective)", "PRIMARY KEY (emp_id, project_id)"]),
    S("The rules at work", NEEDS + """
INSERT INTO hr_employees VALUES (13, 'Test', 'karl@corp.example', 1, 2, 'Engineer', 90000, '2025-04-01', NULL);
-- !>
UPDATE hr_employees SET manager_id = 5 WHERE emp_id = 5;
-- !>
UPDATE hr_employees SET left_on = '2017-01-01' WHERE emp_id = 10;
-- !>
DELETE FROM hr_employees WHERE emp_id = 12;
-- !>
""", caption="A duplicate email, a self-manager, a leaving date before the hiring date, and a hard delete of someone who has salary history and assignments: all refused. The last refusal is the soft-delete design defending itself."),

    EX("Add leave requests to the schema", "intermediate", 20,
       ["Employees request leave. Add an `hr_leave` table: each request has its own id (generated), the employee, a type (annual, sick or parental), a first and last day, a status (requested, approved or rejected; default requested), and the approver, who must be an employee.",
        "Rules: the last day cannot be before the first; an employee cannot approve their own leave; a request may not have an approver unless its status is approved or rejected."],
       ["CREATE TABLE hr_leave with every rule as a constraint",
        "Insert two valid requests: Noor (5), annual, 2025-05-05 to 2025-05-09, approved by Karl (2); Quinn (8), sick, 2025-04-14 to 2025-04-14, requested",
        "Check: list the constraint types on hr_leave and how many of each (from information_schema.table_constraints), ordered by type"],
       "A CHECK can compare two columns of the same row: CHECK (approver_id <> emp_id), CHECK (last_day >= first_day), and CHECK ((status = 'requested') = (approver_id IS NULL)) for the approver rule.",
       solution_sql("hr_leave", NEEDS + """DROP TABLE IF EXISTS hr_leave;
CREATE TABLE hr_leave (
    leave_id     INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    emp_id       INTEGER NOT NULL REFERENCES hr_employees,
    leave_type   TEXT NOT NULL CHECK (leave_type IN ('annual', 'sick', 'parental')),
    first_day    DATE NOT NULL,
    last_day     DATE NOT NULL,
    status       TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'approved', 'rejected')),
    approver_id  INTEGER REFERENCES hr_employees,
    CHECK (last_day >= first_day),
    CHECK (approver_id <> emp_id),
    CHECK ((status = 'requested') = (approver_id IS NULL))
);
INSERT INTO hr_leave (emp_id, leave_type, first_day, last_day, status, approver_id)
VALUES (5, 'annual', '2025-05-05', '2025-05-09', 'approved', 2);
INSERT INTO hr_leave (emp_id, leave_type, first_day, last_day)
VALUES (8, 'sick', '2025-04-14', '2025-04-14');

SELECT constraint_type, COUNT(*) AS n
FROM   information_schema.table_constraints
WHERE  table_name = 'hr_leave'
GROUP  BY constraint_type
ORDER  BY constraint_type;
-- =>
""", [P("**The CHECK count includes the NOT NULLs.** PostgreSQL reports each NOT NULL column as a CHECK constraint in information_schema, so the number is higher than the CHECKs you wrote. Your count matches the reference only if you declared the same NOT NULL columns, which is the point: every required field must be declared required."),
      P("**`(status = 'requested') = (approver_id IS NULL)` states the rule both ways in one line:** a requested leave has no approver, and a decided one has one. Two separate CHECKs would also work."),
      P("**The approver could be anyone.** Requiring the approver to be the employee's manager needs a lookup in another row, which a CHECK cannot do. That rule belongs in a trigger or in the application, and a data check (section 05) can catch violations.")], chain=SETUP),
       kind="Design"),

    H2("03", "changes", "Everyday changes, done atomically"),
    P("Each HR event touches more than one row: a raise changes the employee's salary **and** adds a history row; a hire adds an employee **and** their first history row. If only half happens, the tables disagree, which is exactly the spreadsheet problem this project exists to end. So every event is one transaction."),
    S("A raise: two statements, one transaction", NEEDS + """
BEGIN;
UPDATE hr_employees SET salary = 125000 WHERE emp_id = 5
RETURNING emp_id, name, salary;
-- =>
INSERT INTO hr_salary_history (emp_id, effective, salary) VALUES (5, '2025-04-01', 125000);
COMMIT;
SELECT effective, salary FROM hr_salary_history WHERE emp_id = 5 ORDER BY effective;
-- =>
""", caption="If the INSERT had failed, for example because a raise for Noor was already recorded on that date, the UPDATE would be undone with it. The history now has four rows and the current salary matches the latest one, which is the invariant section 05 checks.",
      hl=["BEGIN;", "UPDATE hr_employees", "INSERT INTO hr_salary_history", "COMMIT;"]),
    CALLOUT("trap", "Deleting a leaver",
            "The quick way to remove someone who left is `DELETE`. Here the foreign keys refuse it, and that is the design working: payroll for the months they worked, their salary history and their project work all reference the row. Set `left_on`, and filter on `left_on IS NULL` for 'current staff'. A view `hr_current_employees` makes that filter impossible to forget (6.6)."),

    EX("A morning of HR events", "intermediate", 25,
       ["Apply these events, each as its own transaction, then report the current staff."],
       ["Hire Vera Novak (emp 13, vera@corp.example) as an Engineer in Engineering, reporting to Karl, at 101000, starting 2025-04-01, with her first salary history row",
        "Transfer Sven Berg (10) to Engineering as a Data Engineer reporting to Marco (4), with a raise to 88000 effective 2025-04-01",
        "Report: emp_id, name, department name, manager name (NULL for the CEO) and salary of everyone who has not left, ordered by emp_id; use Check"],
       "The report needs hr_departments for the department name and a second copy of hr_employees, joined on manager_id, for the manager's name. LEFT JOIN that second copy, or the CEO disappears.",
       solution_sql("Events and report", NEEDS + """
BEGIN;
INSERT INTO hr_employees VALUES (13, 'Vera Novak', 'vera@corp.example', 1, 2, 'Engineer', 101000, '2025-04-01', NULL);
INSERT INTO hr_salary_history VALUES (13, '2025-04-01', 101000);
COMMIT;

BEGIN;
UPDATE hr_employees SET dept_id = 1, manager_id = 4, title = 'Data Engineer', salary = 88000 WHERE emp_id = 10;
INSERT INTO hr_salary_history VALUES (10, '2025-04-01', 88000);
COMMIT;

SELECT e.emp_id, e.name, d.name AS department, m.name AS manager, e.salary
FROM   hr_employees e
JOIN   hr_departments d ON d.dept_id = e.dept_id
LEFT   JOIN hr_employees m ON m.emp_id = e.manager_id
WHERE  e.left_on IS NULL
ORDER  BY e.emp_id;
-- =>
""", [P("**Twelve current staff:** eleven of the original twelve (Ugo has left) plus Vera. If you see Ugo, the `left_on IS NULL` filter is missing; if you see eleven, Vera's insert failed or the CEO was lost to an inner join on the manager."),
      P("**Sven's transfer changed four columns in one UPDATE** and added history in the same transaction. Splitting it into separate statements outside a transaction risks a reader seeing him in Engineering at his old salary."),
      P("**On a fresh setup these are the results shown.** If you ran section 03's raise first, Noor's salary reads 125000 here, and the Check still passes, because the reference runs on the same data as you.")], chain=SETUP),
       kind="Build"),

    H2("04", "reports", "The questions management asks"),
    S("Payroll against budget, by department", NEEDS + """
SELECT d.name AS department,
       COUNT(e.emp_id)                                  AS headcount,
       COALESCE(SUM(e.salary), 0)                       AS payroll,
       d.budget,
       ROUND(100.0 * COALESCE(SUM(e.salary), 0) / d.budget, 1) AS pct_of_budget
FROM   hr_departments d
LEFT   JOIN hr_employees e ON e.dept_id = d.dept_id AND e.left_on IS NULL
GROUP  BY d.dept_id, d.name, d.budget
ORDER  BY pct_of_budget DESC;
-- =>
""", caption="Sales is closest to its budget at 72.0%; Engineering, the largest payroll, is at 62.3%. The left_on test sits in the ON clause, so a department whose only people had left would still appear with headcount 0 (2.2). Putting it in WHERE would have removed that department instead.",
      hl=["LEFT   JOIN hr_employees e ON e.dept_id = d.dept_id AND e.left_on IS NULL"]),
    S("Who earns more than their manager, and the top earner per department", NEEDS + """
SELECT e.name AS employee, e.salary, m.name AS manager, m.salary AS manager_salary
FROM   hr_employees e JOIN hr_employees m ON m.emp_id = e.manager_id
WHERE  e.salary > m.salary AND e.left_on IS NULL;
-- =>
SELECT department, name, salary
FROM  (SELECT d.name AS department, e.name, e.salary,
              RANK() OVER (PARTITION BY e.dept_id ORDER BY e.salary DESC) AS rnk
       FROM   hr_employees e JOIN hr_departments d USING (dept_id)
       WHERE  e.left_on IS NULL) ranked
WHERE  rnk = 1
ORDER  BY salary DESC;
-- =>
""", caption="Marco earns 172,000 under Karl's 165,000: a staff engineer above a VP is common and not an error, but it is exactly what a compensation review asks for. RANK rather than ROW_NUMBER means a tie for the top would show both people (3.2); Sales' two account execs tie, but below Lena."),
    ORG_TRACE,
    S("The org chart as one recursive query", NEEDS + ORG + """
SELECT repeat('    ', depth) || name AS org_chart, depth
FROM   org
ORDER  BY path;
-- =>
""", caption="Ordering by the path string prints the tree in reading order, with indentation from the depth. Eleven people: Ugo is excluded by the WHERE inside the recursive step, so his subtree (empty here) would be excluded too. Lesson 4.3 explains the anchor, the recursive step and the stopping rule.",
      hl=["WITH RECURSIVE", "UNION ALL", "JOIN org o ON e.manager_id = o.emp_id"]),

    EX("Three management questions", "intermediate", 30,
       ["Answer each with one query, and Check each."],
       ["1. Salary growth: for each current employee, first salary, current salary and growth in percent (one decimal), highest growth first, then by name",
        "2. Staffing: each project with its lead's name (NULL if none) and number of members, ordered by project_id",
        "3. Tenure bands: current headcount per band, where the band is '< 2 years', '2–5 years' or '5+ years' of service on 2025-04-01, ordered by band in that order"],
       "1: the first salary is the history row with the earliest effective date: use FIRST_VALUE or MIN(effective) joined back. 2: conditional aggregation, MAX(name) FILTER (WHERE role = 'lead'). 3: AGE('2025-04-01', hired_on), or compare hired_on with '2025-04-01'::DATE - INTERVAL '2 years'.",
       solution_sql("Growth, staffing and tenure", NEEDS + """
SELECT e.name,
       first_sal.salary                                         AS first_salary,
       e.salary                                                 AS current_salary,
       ROUND(100.0 * (e.salary - first_sal.salary) / first_sal.salary, 1) AS growth_pct
FROM   hr_employees e
JOIN   LATERAL (SELECT salary FROM hr_salary_history h
                WHERE h.emp_id = e.emp_id ORDER BY effective LIMIT 1) first_sal ON true
WHERE  e.left_on IS NULL
ORDER  BY growth_pct DESC, e.name;
-- =>

SELECT p.project_id, p.name AS project,
       MAX(e.name) FILTER (WHERE a.role = 'lead')   AS lead,
       COUNT(*)    FILTER (WHERE a.role = 'member') AS members
FROM   hr_projects p
LEFT   JOIN hr_assignments a ON a.project_id = p.project_id
LEFT   JOIN hr_employees e   ON e.emp_id = a.emp_id
GROUP  BY p.project_id, p.name
ORDER  BY p.project_id;
-- =>

SELECT band, COUNT(*) AS headcount
FROM  (SELECT CASE WHEN hired_on >  DATE '2025-04-01' - INTERVAL '2 years' THEN '< 2 years'
                   WHEN hired_on >  DATE '2025-04-01' - INTERVAL '5 years' THEN '2–5 years'
                   ELSE '5+ years' END AS band
       FROM   hr_employees WHERE left_on IS NULL) b
GROUP  BY band
ORDER  BY CASE band WHEN '< 2 years' THEN 1 WHEN '2–5 years' THEN 2 ELSE 3 END;
-- =>
""", [P("**Growth uses the current salary from hr_employees and the first from history.** Omar's growth is computed against a current salary that the history does not support, which is the mismatch section 05 finds; a report built only on history would show 8.3% for him instead of 10.4%."),
      P("**FILTER inside the aggregates turns rows into columns** (1.4): one pass over the assignments gives both the lead and the member count. The Help centre has no lead, so its lead is NULL, which is a finding to report, not a bug in the query."),
      P("**A CASE in ORDER BY sorts labels in business order** instead of alphabetical order, where '5+ years' would come before '< 2 years'.")], chain=SETUP),
       kind="Build"),

    H2("05", "checks", "Data checks: queries that should return nothing"),
    P("Constraints catch what a single row can get wrong. Some rules span rows or tables, so they are written as **check queries**. Each one returns the violations, and the right answer is zero rows. Run them after every load and every batch of changes, and alert when one returns anything (7.4)."),
    S("Three invariants the constraints cannot express", NEEDS + """
-- 1. current salary must equal the latest salary history row
SELECT e.emp_id, e.name, e.salary AS current, h.salary AS latest_history
FROM   hr_employees e
JOIN   LATERAL (SELECT salary FROM hr_salary_history h WHERE h.emp_id = e.emp_id
                ORDER BY effective DESC LIMIT 1) h ON true
WHERE  e.salary <> h.salary;
-- =>
-- 2. every open project needs exactly one lead
SELECT p.name, COUNT(*) FILTER (WHERE a.role = 'lead') AS leads
FROM   hr_projects p LEFT JOIN hr_assignments a USING (project_id)
WHERE  p.ends IS NULL OR p.ends >= DATE '2025-04-01'
GROUP  BY p.project_id, p.name
HAVING COUNT(*) FILTER (WHERE a.role = 'lead') <> 1;
-- =>
-- 3. nobody who has left may still be assigned to an open project
SELECT e.name, e.left_on, p.name AS project
FROM   hr_assignments a
JOIN   hr_employees e USING (emp_id)
JOIN   hr_projects p USING (project_id)
WHERE  e.left_on IS NOT NULL AND (p.ends IS NULL OR p.ends > e.left_on);
-- =>
""", caption="Each check finds exactly one of the planted problems. Omar's salary is 106,000 but his history ends at 104,000: someone edited the salary without recording the change. The Help centre has no lead. Ugo left in February and is still on the Help centre project. All three are the kind of drift that made the spreadsheets untrustworthy, now found in seconds."),
    TABLE(["Criterion", "Excellent", "Needs work"],
          [["Schema", "every brief rule is a constraint; keys on every table", "rules enforced only by the queries"],
           ["Changes", "each event is one transaction that leaves history", "UPDATE without history, or several commits per event"],
           ["Correctness", "outer joins where rows may be missing; ties handled", "CEO or empty departments lost to inner joins"],
           ["Checks", "invariants written as queries that return nothing when right", "problems found by eye"],
           ["Readability", "CTEs and aliases that name each step", "one dense query nobody can review"]],
          caption="How to judge your own project, or someone else's in a code review."),

    CALLOUT("scenario", "Incident: the payroll run that paid a leaver",
            "**Symptom.** A company paid a former employee for three months after they left. The money was recovered, slowly and awkwardly.",
            "**Mechanism.** The leaver's row had been deleted from the HR spreadsheet, but the payroll extract was built from a different sheet that still listed them. There was no single record of employment with a leaving date, and no check comparing the two lists.",
            "**Fix.** One employees table with a `left_on` date, no deletes, and a payroll extract that reads only `left_on IS NULL OR left_on >= period_start`. A nightly check query lists anyone paid after their leaving date; it has returned no rows since."),
]

L = lesson(
    "8.1",
    lede="**A project is where separate skills become one job.** Here you design a small HR database from a brief, enforce its rules with constraints, apply everyday changes as transactions that leave history, answer the reports management asks for, and write the check queries that keep the data honest. The data is small enough to read in full, and it contains the problems that real HR data contains.",
    objectives=[
        "Turn a written brief into tables, keys and constraints, including a self-reference and a many-to-many",
        "Apply multi-row business events (hire, raise, transfer) as single transactions that keep history",
        "Report payroll against budget, pay against manager and top earners per group, with correct outer joins and tie handling",
        "Walk a hierarchy with a recursive CTE and print it as an org chart",
        "Write invariant checks that return no rows when the data is right",
    ],
    prerequisites=["0.3", "2.2", "3.2", "4.3", "6.4"],
    blocks=blocks,
    takeaways=[
        "**Start from the brief's rules and make each one a constraint;** what cannot be a constraint becomes a check query.",
        "**A self-referencing foreign key models a hierarchy;** a junction table models many-to-many.",
        "**Never delete people:** a leaving date keeps payroll, history and audits intact, and filters give 'current staff'.",
        "**A business event that touches several rows is one transaction.**",
        "**Keep the current value and its history, and check that they agree.**",
        "**LEFT JOIN where rows may be missing:** the CEO has no manager, a department may have no staff.",
        "**RANK shows ties at the top; ROW_NUMBER hides them.** Choose on purpose.",
        "**A recursive CTE walks a hierarchy one level per iteration,** and ordering by the built path prints it as a tree.",
        "**A check query returns the violations;** zero rows is the passing result.",
    ],
    quiz=[
        Q("Why does `DELETE FROM hr_employees WHERE emp_id = 12` fail?",
          ["Ugo is a manager, and managers cannot be deleted", "His salary history and assignments reference him", "Deleting rows requires a transaction to be open", "The CHECK on left_on forbids deleting a leaver"], 1,
          "hr_salary_history and hr_assignments have foreign keys to hr_employees with no ON DELETE action, so PostgreSQL refuses a delete that would orphan them. The design keeps leavers and marks them with left_on instead."),
        Q("The payroll report moves `e.left_on IS NULL` from the ON clause to WHERE. What changes?",
          ["Nothing, because ON and WHERE filter the same way", "Departments with no current staff vanish entirely", "Leavers are now counted in the payroll totals", "The query fails, as LEFT JOIN requires ON filters"], 1,
          "In WHERE, the condition is tested after the join, and a department with no matching employee has NULL there, which fails the test. In ON, the condition only decides which employees match, so the department row survives with a count of 0."),
        Q("In the recursive org chart, what does each iteration join hr_employees to?",
          ["Every row the query has produced so far", "Only the previous iteration's rows", "The anchor row, which is repeated each time", "A copy of hr_employees from before the query"], 1,
          "PostgreSQL evaluates the recursive term against the working table, which holds only the rows from the last step. That is why the loop ends when a step returns nothing, and why each row appears once rather than being re-derived."),
        Q("The salary check finds Omar at 106,000 with latest history 104,000. What is the most likely cause?",
          ["The history table rounds salaries to the nearest thousand", "His salary was edited without recording a history row", "The LATERAL subquery picked his first history row", "NUMERIC comparison is unreliable for large values"], 1,
          "The invariant says the current salary equals the latest history row. A mismatch means one table changed without the other, usually an UPDATE run outside the raise transaction, which is the drift the check exists to catch."),
    ],
    interview=[
        IQ("core", "How would you model employees, managers and departments?",
           "A departments table, and an employees table with a dept_id foreign key and a manager_id foreign key to employees itself, nullable for the top of the tree, with CHECK (manager_id <> emp_id). Salary history is its own table keyed by (emp_id, effective). Leavers get a left_on date rather than a delete. Projects relate through an assignments junction table with the role.",
           "Mentioning soft delete and salary history unprompted shows you have thought about how the data is used after it is written."),
        IQ("core", "Find employees who earn more than their manager.",
           "A self-join: `FROM employees e JOIN employees m ON m.emp_id = e.manager_id WHERE e.salary > m.salary`. An inner join is right here, because someone without a manager cannot earn more than one. I would add the current-staff filter, and say what to do with ties.",
           "Explaining why the inner join is correct here, when the org chart needed an outer join, shows judgement rather than habit."),
        IQ("advanced", "How do you keep a current value and its history consistent?",
           "Change both in one transaction, ideally through one function or procedure so no code path can update only one. Back it with a check query, current = latest history row, run after every load. Alternatively, derive the current value from history with a view, which cannot drift but costs a lookup per read. A trigger on the history table is a third option.",
           "Weighing the three designs, transaction discipline, a derived view and a trigger, and their trade-offs is the strong answer."),
    ],
)

emit(L, "courses/sql/lessons/08_projects/8.1.js", "Project: An Employee Database")
