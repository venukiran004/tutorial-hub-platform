/* ============================================================================
   SQL — CURRICULUM
   ----------------------------------------------------------------------------
   A start-here module, then seven modules in the order a query is understood:
   what the engine does with the text, joins and grouping, windows and CTEs, then what happens
   under the hood — plans, indexes, transactions, schema — and finally the
   query patterns an ML engineer writes every week, then projects and a final
   assessment. SQL blocks written for PostgreSQL run in the page (assets/js/sqlrun.js);
   blocks in another engine's dialect are marked run: false.

   Every lesson runs against the same six-table shop, built so the traps
   exist: a customer who never ordered, an order that was cancelled, a NULL
   where a key should be, two salaries that tie. Every result table in the
   course was produced by executing the query.
   ========================================================================= */
(function () {
  EC.defineCourse({
    id: "sql",
    title: "SQL",
    short: "SQL",
    blurb: "Query correctness, window functions, execution plans, indexing and schema design — for engineers tired of guessing why a query is slow or why a count is wrong.",

    trackLabels: { learn: "SQL", interview: "Interview" },
    trackBlurbs: {
      learn: "A start-here module, seven modules in the order the engine itself works, then projects and a final assessment — every result produced by running the query, and every query runnable in the page.",
      interview: "A hundred and one questions, from the execution order to the tie-breaking window frame."
    },

    published: ["0.1", "0.2", "0.3", "1.1", "1.2", "1.3", "1.4", "1.5", "2.1", "2.2", "2.3", "2.4", "2.5", "2.6", "3.1", "3.2", "3.3", "3.4", "3.5", "4.1", "4.2", "4.3", "4.4", "4.5", "5.1", "5.2", "5.3", "5.4", "5.5", "5.6", "6.1", "6.2", "6.3", "6.4", "6.5", "6.6", "6.7", "6.8", "7.1", "7.2", "7.3", "7.4", "7.5", "7.6", "8.1", "8.2", "8.3", "8.4", "8.5", "i1.1", "i1.2", "i1.3", "i1.4", "i1.5", "i1.6", "i1.7"],

    modules: [

      /* ================================================================
         PHASE 0 · START HERE
         ================================================================ */
      {
        id: "start",
        short: "M0",
        dir: "00_start",
        numFrom: 0,
        phase: "Phase 0 · Start here",
        title: "Start Here: Tables, Queries and Changes",
        blurb: "What a relational database is, how to run every query in this course, reading one table with SELECT, and creating and changing data safely.",
        outcome: "You can read any single table with filters, sorting and summaries, create a table with its rules, and change rows inside a transaction without fear.",
        lessons: [
          { id: "0.1", title: "Databases, Tables and Keys", difficulty: "foundation", minutes: 30, tier: "must",
            summary: "What a DBMS adds to a file, rows and columns, primary and foreign keys, the catalog, the five command families, and running the course's SQL in the browser or locally.",
            keywords: ["database", "dbms", "rdbms", "primary key", "foreign key", "schema", "ddl", "dml", "dcl", "tcl", "postgresql", "setup"] },
          { id: "0.2", title: "Your First Queries: Reading One Table", difficulty: "foundation", minutes: 34, tier: "must",
            summary: "SELECT, FROM, WHERE with AND/OR and their precedence, IN, BETWEEN, LIKE, IS NULL, ORDER BY, LIMIT, DISTINCT, CASE, and the first aggregates with GROUP BY and HAVING.",
            keywords: ["select", "where", "and", "or", "in", "between", "like", "is null", "order by", "limit", "distinct", "case", "count", "group by"] },
          { id: "0.3", title: "Creating Tables and Changing Data", difficulty: "foundation", minutes: 36, tier: "must",
            summary: "Column types, CREATE TABLE with constraints and identity, INSERT, UPDATE, DELETE and RETURNING, the safe-change routine, upsert with ON CONFLICT, and ALTER, TRUNCATE and DROP.",
            keywords: ["data types", "create table", "constraint", "identity", "insert", "update", "delete", "returning", "transaction", "upsert", "alter", "truncate", "drop"] }
        ]
      },

      /* ================================================================
         PHASE 1 · READING AND WRITING QUERIES
         ================================================================ */
      {
        id: "foundations",
        short: "M1",
        dir: "01_foundations",
        numFrom: 1,
        phase: "Phase 1 · Reading and writing queries",
        title: "What a Query Means",
        blurb: "The logical order the engine follows, the three-valued logic that NULL brings, and the predicates and functions that shape a result.",
        outcome: "You can predict what a query returns — including the rows NULL removes — before you run it.",
        lessons: [
          { id: "1.1", title: "The Logical Order of a Query", difficulty: "foundation", minutes: 30, tier: "must",
            summary: "FROM, WHERE, GROUP BY, HAVING, SELECT, DISTINCT, ORDER BY, LIMIT — the order the engine evaluates, and every error that order explains.",
            keywords: ["logical order", "select", "where", "alias", "distinct", "limit", "offset"] },
          { id: "1.2", title: "NULL: Three-Valued Logic", difficulty: "core", minutes: 34, tier: "must",
            summary: "Unknown is not false. Where NULL hides in comparisons, NOT IN, aggregates, GROUP BY, DISTINCT, unique constraints and sort order.",
            keywords: ["null", "three-valued logic", "is null", "coalesce", "nullif", "not in", "is distinct from"] },
          { id: "1.3", title: "Predicates: Ranges, Patterns and Dates", difficulty: "core", minutes: 32, tier: "must",
            summary: "BETWEEN is inclusive, a date is not a timestamp, LIKE has two wildcards, and half-open ranges are the only safe way to slice time.",
            keywords: ["between", "like", "ilike", "regex", "in", "date range", "half-open", "timezone"] },
          { id: "1.4", title: "CASE and Conditional Aggregation", difficulty: "core", minutes: 30, tier: "must",
            summary: "The expression that turns a category into a number, a filter into a column, and three queries into one.",
            keywords: ["case", "conditional aggregation", "filter", "pivot", "bucketing"] },
          { id: "1.5", title: "Strings, Dates and Types", difficulty: "core", minutes: 34, tier: "should",
            summary: "Casting, concatenation with NULL, date arithmetic and truncation, EXTRACT, generate_series, and the implicit conversions that silently defeat an index.",
            keywords: ["cast", "string functions", "date_trunc", "extract", "interval", "generate_series", "implicit cast"] }
        ]
      },

      {
        id: "joins",
        short: "M2",
        dir: "02_joins",
        numFrom: 2,
        phase: "Phase 1 · Reading and writing queries",
        title: "Joins and Grouping",
        blurb: "Every join is a row multiplication followed by a filter; every aggregate is a collapse. The surprises come from forgetting which happened first.",
        outcome: "You can say how many rows a join produces before running it, and why a LEFT JOIN turned inner.",
        lessons: [
          { id: "2.1", title: "Joins as Row Multiplication", difficulty: "core", minutes: 34, tier: "must",
            summary: "INNER, LEFT, RIGHT, FULL and CROSS as one operation with different rules for the unmatched, and the row count each one guarantees.",
            keywords: ["inner join", "left join", "full join", "cross join", "on", "row count", "cartesian"] },
          { id: "2.2", title: "The Outer-Join Traps", difficulty: "core", minutes: 36, tier: "must",
            summary: "A WHERE on the right table turns LEFT into INNER; COUNT(*) is one for a customer with no orders; a NULL key matches nothing; a second join multiplies the sums.",
            keywords: ["on vs where", "count star", "null key", "fan-out", "pre-aggregate", "join multiplication"] },
          { id: "2.3", title: "Self, Semi and Anti Joins", difficulty: "core", minutes: 34, tier: "must",
            summary: "Rows that relate to other rows of the same table; the three ways to write 'has a match' and the four ways to write 'has none' — one of which returns nothing.",
            keywords: ["self join", "exists", "not exists", "in", "not in", "anti join", "semi join"] },
          { id: "2.4", title: "GROUP BY and HAVING", difficulty: "core", minutes: 32, tier: "must",
            summary: "What a group is, why every selected column must be grouped or aggregated, what aggregates do with NULL, and DISTINCT ON for the one row per group.",
            keywords: ["group by", "having", "aggregate", "count distinct", "distinct on", "grouping"] },
          { id: "2.5", title: "Advanced Aggregation", difficulty: "advanced", minutes: 34, tier: "should",
            summary: "GROUPING SETS, ROLLUP and CUBE for subtotals in one pass; FILTER; percentiles; string and array aggregation; the statistical aggregates.",
            keywords: ["grouping sets", "rollup", "cube", "filter", "percentile_cont", "string_agg", "array_agg"] },
          { id: "2.6", title: "Set Operations and Duplicates", difficulty: "core", minutes: 30, tier: "should",
            summary: "UNION, INTERSECT and EXCEPT as operations on whole rows, and the three honest ways to find, count and remove duplicates.",
            keywords: ["union", "union all", "intersect", "except", "duplicates", "distinct", "dedupe"] }
        ]
      },

      /* ================================================================
         PHASE 2 · WINDOWS AND CTEs
         ================================================================ */
      {
        id: "windows",
        short: "M3",
        dir: "03_windows",
        numFrom: 3,
        phase: "Phase 2 · Windows and CTEs",
        title: "Window Functions",
        blurb: "Aggregates that keep every row, rankings that respect ties, frames that define 'the last three', and the offsets that replace a self-join.",
        outcome: "You can write a running total, a top-n per group and a period-over-period change without a subquery, and know the default frame that gets LAST_VALUE wrong.",
        lessons: [
          { id: "3.1", title: "OVER: An Aggregate That Keeps the Rows", difficulty: "core", minutes: 32, tier: "must",
            summary: "PARTITION BY and ORDER BY inside OVER, the difference from GROUP BY, and the share-of-total and running-total patterns.",
            keywords: ["over", "partition by", "window", "running total", "share of total"] },
          { id: "3.2", title: "Ranking and Top-N per Group", difficulty: "core", minutes: 32, tier: "must",
            summary: "ROW_NUMBER, RANK, DENSE_RANK and NTILE on a tie, and the greatest-n-per-group pattern with QUALIFY where it exists.",
            keywords: ["row_number", "rank", "dense_rank", "ntile", "top-n per group", "qualify", "ties"] },
          { id: "3.3", title: "Frames: ROWS, RANGE and GROUPS", difficulty: "advanced", minutes: 36, tier: "must",
            summary: "The default frame that ORDER BY silently sets, moving averages, RANGE over intervals, and why two rows with the same date share a running total.",
            keywords: ["frame", "rows between", "range between", "groups", "unbounded", "moving average", "default frame"] },
          { id: "3.4", title: "LAG, LEAD and the Value Functions", difficulty: "core", minutes: 34, tier: "must",
            summary: "Period-over-period change, the previous event, FIRST_VALUE and the LAST_VALUE trap, and gaps between rows without a self-join.",
            keywords: ["lag", "lead", "first_value", "last_value", "nth_value", "period over period", "gap"] },
          { id: "3.5", title: "Window Patterns", difficulty: "advanced", minutes: 38, tier: "should",
            summary: "Gaps and islands, sessionisation, cumulative distinct counts, medians, percent rank and de-duplication — the patterns that used to need three self-joins.",
            keywords: ["gaps and islands", "sessionisation", "median", "percent_rank", "cumulative", "dedupe"] }
        ]
      },

      {
        id: "ctes",
        short: "M4",
        dir: "04_ctes",
        numFrom: 4,
        phase: "Phase 2 · Windows and CTEs",
        title: "Subqueries, CTEs and Reshaping",
        blurb: "Queries inside queries — where they are allowed, what they cost, when they recurse — and the reshaping of rows into columns and JSON into rows.",
        outcome: "You can name the steps of a query so it reads top to bottom, walk a hierarchy of unknown depth, and pull a field out of a JSON column with an index behind it.",
        lessons: [
          { id: "4.1", title: "Subqueries: Scalar, Table and Correlated", difficulty: "core", minutes: 34, tier: "must",
            summary: "Where a subquery may appear, what a correlated one costs, ANY and ALL, and LATERAL — the join that runs a subquery per row on purpose.",
            keywords: ["subquery", "scalar subquery", "correlated", "lateral", "any", "all", "derived table"] },
          { id: "4.2", title: "CTEs: Naming the Steps", difficulty: "core", minutes: 32, tier: "must",
            summary: "WITH as a readable pipeline, chained and reused CTEs, materialised versus inlined, and the data-modifying CTE with RETURNING.",
            keywords: ["cte", "with", "materialized", "inline", "returning", "temp table", "view"] },
          { id: "4.3", title: "Recursive CTEs", difficulty: "advanced", minutes: 36, tier: "must",
            summary: "Hierarchies, date spines, paths through a graph, bill-of-materials totals — and the cycle that recurses forever unless you guard it.",
            keywords: ["recursive cte", "hierarchy", "date spine", "graph", "cycle", "depth"] },
          { id: "4.4", title: "Reshaping: Pivot and Unpivot", difficulty: "core", minutes: 30, tier: "should",
            summary: "Rows to columns with conditional aggregation, columns to rows with UNION ALL and VALUES, native PIVOT where it exists, and the limit that makes pivots a presentation step.",
            keywords: ["pivot", "unpivot", "crosstab", "conditional aggregation", "values", "wide to long"] },
          { id: "4.5", title: "JSON and Arrays in SQL", difficulty: "advanced", minutes: 36, tier: "should",
            summary: "jsonb operators and paths, arrays and UNNEST, indexing a JSON field with GIN, and the point at which a JSON column should have been a table.",
            keywords: ["jsonb", "json", "->>", "jsonb_path", "unnest", "array", "gin"] }
        ]
      },

      /* ================================================================
         PHASE 3 · UNDER THE HOOD
         ================================================================ */
      {
        id: "performance",
        short: "M5",
        dir: "05_performance",
        numFrom: 5,
        phase: "Phase 3 · Under the hood",
        title: "Plans, Indexes and Speed",
        blurb: "What the planner does with your text, how to read what it chose, the index structures it can use, and the predicates that stop it using them.",
        outcome: "You can read EXPLAIN ANALYZE, name the node that is slow, and say whether the fix is an index, a rewrite or a schema change.",
        lessons: [
          { id: "5.1", title: "How a Query Runs", difficulty: "core", minutes: 32, tier: "must",
            summary: "Parser, planner, executor; the cost model and the statistics it depends on; why a stale ANALYZE makes a good plan bad; prepared statements and plan caching.",
            keywords: ["planner", "optimiser", "cost", "statistics", "analyze", "cardinality", "prepared statement"] },
          { id: "5.2", title: "Reading EXPLAIN", difficulty: "advanced", minutes: 38, tier: "must",
            summary: "Seq Scan, Index Scan, Index Only Scan and Bitmap; Hash, Merge and Nested Loop joins; Sort and HashAggregate; estimated versus actual rows — and the one number to look at first.",
            keywords: ["explain", "explain analyze", "seq scan", "index scan", "hash join", "nested loop", "rows estimate"] },
          { id: "5.3", title: "Indexes: B-tree and Beyond", difficulty: "core", minutes: 36, tier: "must",
            summary: "What a B-tree can answer, composite indexes and the leftmost prefix, covering and partial and expression indexes, GIN and BRIN, and the write cost every index charges.",
            keywords: ["b-tree", "composite index", "leftmost prefix", "covering index", "partial index", "expression index", "gin", "brin"] },
          { id: "5.4", title: "Sargability: Predicates an Index Can Use", difficulty: "advanced", minutes: 34, tier: "must",
            summary: "Functions on columns, implicit casts, leading wildcards, OR, NOT and inequality — the rewrites that let the index back in, and keyset pagination instead of OFFSET.",
            keywords: ["sargable", "function on column", "implicit cast", "leading wildcard", "keyset pagination", "offset"] },
          { id: "5.5", title: "Joins, Aggregates and Partitions at Scale", difficulty: "advanced", minutes: 36, tier: "should",
            summary: "Join order and algorithm choice, pre-aggregating before a join, COUNT DISTINCT at scale, materialised views, and range, list and hash partitioning with pruning.",
            keywords: ["join order", "pre-aggregate", "count distinct", "materialized view", "partitioning", "partition pruning"] },
          { id: "5.6", title: "The Slow Query Method", difficulty: "expert", minutes: 36, tier: "must",
            summary: "Find it, reproduce it, read the plan, find the widest node, choose the fix, measure it — and the table of causes that covers nine slow queries in ten.",
            keywords: ["slow query", "pg_stat_statements", "method", "widest node", "regression", "causes"] }
        ]
      },

      {
        id: "design",
        short: "M6",
        dir: "06_design",
        numFrom: 6,
        phase: "Phase 3 · Under the hood",
        title: "Transactions and Schema",
        blurb: "Correctness when many writers share a table, the statements that change data, and the shapes a schema takes for transactions and for analytics.",
        outcome: "You can choose an isolation level and say which anomaly it allows, write an upsert that survives a retry, and decompose a wide table to third normal form and back.",
        lessons: [
          { id: "6.1", title: "Transactions and ACID", difficulty: "core", minutes: 32, tier: "must",
            summary: "BEGIN, COMMIT, ROLLBACK and SAVEPOINT; what each ACID letter guarantees and which mechanism provides it; autocommit and the pipeline that must be idempotent.",
            keywords: ["transaction", "acid", "commit", "rollback", "savepoint", "atomicity", "durability", "idempotent"] },
          { id: "6.2", title: "Isolation Levels and Anomalies", difficulty: "advanced", minutes: 38, tier: "must",
            summary: "Dirty reads, non-repeatable reads, phantoms, lost updates and write skew; MVCC; what READ COMMITTED lets through; SELECT FOR UPDATE, optimistic locking and deadlocks.",
            keywords: ["isolation level", "read committed", "repeatable read", "serializable", "mvcc", "lost update", "write skew", "deadlock", "for update"] },
          { id: "6.3", title: "Writing Data: Upsert, Merge and Bulk", difficulty: "core", minutes: 34, tier: "must",
            summary: "INSERT, UPDATE with a join, DELETE with USING, RETURNING, ON CONFLICT and MERGE, batch inserts, soft deletes and an audit trail — each written to survive being run twice.",
            keywords: ["insert", "update from", "delete using", "returning", "on conflict", "merge", "upsert", "soft delete", "audit"] },
          { id: "6.4", title: "Keys, Constraints and Normal Forms", difficulty: "core", minutes: 36, tier: "must",
            summary: "Primary, foreign, unique and check constraints as the database's own tests; surrogate versus natural keys; 1NF to BCNF worked on one wide table; and when to denormalise on purpose.",
            keywords: ["primary key", "foreign key", "unique", "check", "surrogate key", "normalisation", "1nf", "3nf", "bcnf", "denormalisation"] },
          { id: "6.5", title: "Analytics Schemas: Star, Snowflake and Wide", difficulty: "advanced", minutes: 34, tier: "should",
            summary: "OLTP against OLAP, fact and dimension tables, slowly changing dimensions, feature tables, and why a columnar warehouse changes which query shapes are cheap.",
            keywords: ["oltp", "olap", "star schema", "fact table", "dimension", "scd", "columnar", "warehouse"] },
          { id: "6.6", title: "DDL, Views, Procedures and Migrations", difficulty: "core", minutes: 32, tier: "should",
            summary: "CREATE and ALTER without downtime, views against materialised views, functions, procedures and triggers, temporary tables, and expand–contract migrations.",
            keywords: ["ddl", "alter table", "view", "materialized view", "stored procedure", "trigger", "migration", "expand contract"] },
          { id: "6.7", title: "Dialects and the Wider Ecosystem", difficulty: "core", minutes: 30, tier: "should",
            summary: "Where PostgreSQL, MySQL, SQLite, SQL Server, BigQuery, Snowflake and DuckDB differ; SQL against NoSQL; CAP in one paragraph; and how to choose.",
            keywords: ["dialect", "postgresql", "mysql", "sqlite", "bigquery", "snowflake", "duckdb", "nosql", "cap"] },
          { id: "6.8", title: "Users, Roles and Row-Level Security", difficulty: "advanced", minutes: 34, tier: "should",
            summary: "Login and group roles, GRANT and REVOKE on tables and columns, default privileges, views as a boundary, row-level security policies, and SQL injection.",
            keywords: ["role", "grant", "revoke", "privilege", "least privilege", "view", "row level security", "policy", "sql injection"] }
        ]
      },

      /* ================================================================
         PHASE 4 · SQL FOR THE ML ENGINEER
         ================================================================ */
      {
        id: "patterns",
        short: "M7",
        dir: "07_patterns",
        numFrom: 7,
        phase: "Phase 4 · SQL for the ML engineer",
        title: "Patterns for Data Work",
        blurb: "The queries a data scientist writes every week — from Python, for features, for cohorts, for checks — and the classics every interview asks.",
        outcome: "You can pull a point-in-time feature set, a retention matrix and a stratified sample from SQL, safely from Python, and answer the interview classics with a verified query.",
        lessons: [
          { id: "7.1", title: "SQL from Python, Safely", difficulty: "core", minutes: 32, tier: "must",
            summary: "Parameters instead of f-strings, connection pooling, batch inserts, retries and timeouts, transactions in code, and DuckDB over Parquet when the database is a folder.",
            keywords: ["sql injection", "parameterised query", "connection pool", "executemany", "retry", "timeout", "duckdb"] },
          { id: "7.2", title: "Point-in-Time Features in SQL", difficulty: "advanced", minutes: 38, tier: "must",
            summary: "Lag and rolling features with windows, as-of joins with LATERAL, backfilling a feature table by date, and the leakage checks written as queries.",
            keywords: ["as-of join", "lateral", "feature table", "backfill", "rolling window", "leakage"] },
          { id: "7.3", title: "Cohorts, Retention, Funnels and RFM", difficulty: "advanced", minutes: 36, tier: "should",
            summary: "The cohort matrix by signup month, retention curves, a funnel with conditional aggregation, and RFM scoring with NTILE — each a single query.",
            keywords: ["cohort", "retention", "funnel", "rfm", "ntile", "conversion"] },
          { id: "7.4", title: "Sampling, Splits and Checks in SQL", difficulty: "core", minutes: 32, tier: "must",
            summary: "Deterministic hash splits instead of RANDOM(), stratified samples, TABLESAMPLE, and the reconciliation, null, duplicate and class-balance checks that run before any extract is trusted.",
            keywords: ["hash split", "random", "stratified sample", "tablesample", "reconciliation", "data checks"] },
          { id: "7.5", title: "The Interview Classics", difficulty: "advanced", minutes: 40, tier: "must",
            summary: "Second-highest salary, top three per department, employees paid more than their manager, consecutive logins, running totals, gaps, medians — every one verified against the shop.",
            keywords: ["interview", "second highest", "top n per department", "consecutive days", "median", "running total", "classics"] },
          { id: "7.6", title: "Cleaning Data in SQL", difficulty: "core", minutes: 36, tier: "must",
            summary: "Profiling, standardising text with a mapping table, safe parsing with pg_input_is_valid, survivor-rule deduplication, imputation with a flag, IQR outliers, and loading with a quarantine.",
            keywords: ["data cleaning", "profiling", "trim", "regexp_replace", "pg_input_is_valid", "deduplication", "imputation", "outlier", "iqr", "quarantine"] }
        ]
      },
      /* ================================================================
         PHASE 5 · PROJECTS AND ASSESSMENT
         ================================================================ */
      {
        id: "projects",
        short: "M8",
        dir: "08_projects",
        numFrom: 8,
        phase: "Phase 5 · Projects and assessment",
        title: "Projects and Final Assessment",
        blurb: "Four projects that combine the course into real jobs, each with its own dataset, tasks you check in the page, and a rubric, then a timed final assessment.",
        outcome: "You can take a brief to a schema, a set of verified reports and a set of data checks, and solve unseen interview problems against the clock.",
        lessons: [
          { id: "8.1", title: "Project: An Employee Database", difficulty: "core", minutes: 60, tier: "must",
            summary: "From a brief to five constrained tables, HR events as transactions with history, payroll and org-chart reports, and invariant checks that return nothing.",
            keywords: ["project", "schema design", "self join", "recursive cte", "transaction", "data checks", "hr"] },
          { id: "8.2", title: "Project: E-commerce Analytics", difficulty: "advanced", minutes: 60, tier: "must",
            summary: "Revenue, average order value and category mix, top products per category, customer segments, a funnel, cohort retention, and running totals with moving averages, all on PostgreSQL.",
            keywords: ["project", "kpi", "aov", "cohort", "retention", "funnel", "running total", "moving average", "segmentation"] },
          { id: "8.3", title: "Project: Banking Transactions", difficulty: "advanced", minutes: 60, tier: "should",
            summary: "Running balances and monthly statements from a signed ledger, five risk rules (velocity, impossible travel, structuring, dormancy, overdraft) as window queries, ledger checks, and a locked transfer function.",
            keywords: ["project", "running balance", "window functions", "fraud", "velocity", "structuring", "statement", "plpgsql", "ledger"] },
          { id: "8.4", title: "Project: A Small Warehouse", difficulty: "advanced", minutes: 60, tier: "should",
            summary: "A star schema built from the shop, a generated date dimension, type 1 and type 2 dimensions, an idempotent incremental load with MERGE and a look-back, as-was and as-is reports, and reconciliation.",
            keywords: ["project", "star schema", "fact table", "dimension", "scd type 2", "incremental load", "merge", "materialized view", "warehouse"] },
          { id: "8.5", title: "Final Assessment: Twelve Problems", difficulty: "advanced", minutes: 60, tier: "must",
            summary: "A mock interview: twelve problems from beginner to advanced (Nth salary, anti-joins, top-N per group, streaks, gaps, duplicates), each checked in the page, with hints and worked solutions kept separate.",
            keywords: ["assessment", "mock interview", "nth highest salary", "gaps and islands", "duplicates", "top n per group", "capstone"] }
        ]
      }

,

      {
        id: "iv_sql", short: "I1", dir: "01_iv_sql", track: "interview", numPrefix: "I",
        phase: "Interview",
        title: "SQL Interview Bank",
        blurb: "A hundred and one questions across SELECT and filtering, joins, grouping, window functions, subqueries and CTEs, string and date handling, performance, schema design and the ML-specific patterns.",
        outcome: "You can answer a SQL question with the execution order and what the optimiser will do with it.",
        lessons: [
          { id: "i1.1", title: "SELECT, filtering and the basics", difficulty: "advanced", minutes: 40, tier: "should",
            summary: "20 questions with the answers folded away.",
            keywords: ["select", "filtering", "basics"] },
          { id: "i1.2", title: "JOINs", difficulty: "advanced", minutes: 30, tier: "should",
            summary: "15 questions with the answers folded away.",
            keywords: ["joins"] },
          { id: "i1.3", title: "GROUP BY, HAVING and aggregation", difficulty: "advanced", minutes: 20, tier: "should",
            summary: "10 questions with the answers folded away.",
            keywords: ["group", "having", "aggregation"] },
          { id: "i1.4", title: "Window functions", difficulty: "advanced", minutes: 24, tier: "should",
            summary: "12 questions with the answers folded away.",
            keywords: ["window", "functions"] },
          { id: "i1.5", title: "Subqueries, CTEs and advanced SQL", difficulty: "advanced", minutes: 36, tier: "should",
            summary: "18 questions with the answers folded away.",
            keywords: ["subqueries", "ctes", "advanced"] },
          { id: "i1.6", title: "Performance, optimisation and schema design", difficulty: "advanced", minutes: 22, tier: "should",
            summary: "11 questions with the answers folded away.",
            keywords: ["performance", "optimisation", "schema", "design"] },
          { id: "i1.7", title: "ML-specific SQL patterns", difficulty: "advanced", minutes: 30, tier: "should",
            summary: "15 questions with the answers folded away.",
            keywords: ["specific", "patterns"] }
        ]
      }
    ]
  });
})();
