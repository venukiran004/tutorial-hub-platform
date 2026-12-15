"""Lesson 8.3 — Project: Banking Transaction Analysis."""
from functools import partial
from pathlib import Path
from sqlkit import (CALLOUT, DIAGRAM, EX, GRID, H2, IQ, N, P, Q, SQL, TABLE, emit, grid_frame, lesson,
                    rows, solution_sql)

# The setup lives next to this script so it can be read and run on its own (psql -f bank_setup.sql).
SETUP = (Path(__file__).with_name("bank_setup.sql")).read_text(encoding="utf8").strip()

S = partial(SQL, chain=SETUP)
NEEDS = "-- needs the bk_ tables: run the setup block in section 02 first\n"

BAL = """SELECT txn_id, at, kind, merchant, amount,
       SUM(amount) OVER (PARTITION BY account_id ORDER BY at, txn_id) AS balance
FROM   bk_transactions"""

# ------------------------------------------------- running balance step-through
f, r = rows("SELECT at, kind, merchant, amount, balance FROM (" + BAL + " WHERE account_id = 5) b\n"
            "WHERE at BETWEEN '2025-03-19' AND '2025-03-25 12:00' ORDER BY at, txn_id;", chain=SETUP)
assert len(r) == 11 and r[3][3] == "-6500.00", r
bal = [float(x[4]) for x in r]
over = [i for i, b in enumerate(bal) if b < -500]
cuts = [3, 4, 7, 10, 11]
notes = [
    "Account 5 before the purchase: each balance is the sum of every amount up to and including that row, ordered by time and then txn_id. 3,943.49 is the money available.",
    "A 6,500 card payment. The balance falls to -2,556.51, far past the 500 overdraft limit. The running sum shows it on the row where it happens; a single 'current balance' would only show the end state.",
    "The card keeps being accepted. Three more payments go through while the account is already more than 2,000 beyond its limit. Each of these rows is a second finding: the authorisation system did not check the balance.",
    "Two more card payments and a cash withdrawal. The balance reaches -2,800.58, its lowest point.",
    "Payday. The salary deposit brings the balance back to 699.42. A monthly statement would show a positive closing balance and hide the days from 20 to 25 March when the account was over its limit.",
]
frames = []
for k, c in enumerate(cuts):
    cells = r[:c]
    crit = [[i, 4] for i in over if i < c]
    good = [[c - 1, j] for j in range(5)] if c - 1 not in over else []
    frames.append(grid_frame(f, cells, notes[k], crit=crit, good=good))
BAL_TRACE = GRID("A running balance, row by row",
                 "Account 5 from 19 to 25 March. The balance column is SUM(amount) OVER (PARTITION BY account_id ORDER BY at, txn_id), computed over the account's whole history and then filtered to these days. Red cells are below the -500 overdraft limit.",
                 frames, hint="Step through the rows.")

blocks = [
    H2("01", "brief", "The brief"),
    P("A small bank's risk team reviews accounts by hand, from spreadsheets exported every morning. They want SQL that does the first pass: **correct balances at any moment, monthly statements, and a review queue of accounts that match known risk patterns**, plus checks that the ledger itself is sound. The data is three months of activity on 20 accounts: 2,256 transactions, most of them ordinary and a handful planted to match the patterns."),
    TABLE(["Deliverable", "What it must do", "Lessons it draws on"],
          [["1. Balances", "the balance after every transaction, and at any date", "3.3"],
           ["2. Statements", "opening, credits, debits and closing per account per month", "1.4, 3.4"],
           ["3. Risk rules", "velocity, impossible travel, structuring, dormancy, overdraft", "3.4, 7.3"],
           ["4. Ledger checks", "duplicates, unmatched transfers, transfers that do not net to zero", "7.4, 7.6"],
           ["5. Safe posting", "a transfer that is atomic and refuses to overdraw", "0.3, 6.1"]]),

    H2("02", "data", "The ledger"),
    P("Two tables. An account has a holder, a kind (checking or savings) and an overdraft limit. A transaction is one signed amount: positive for money in, negative for money out. **There is no balance column**: the balance is always the sum of the transactions, which is how a ledger stays auditable. An internal transfer is two rows, a `transfer_out` on one account and a `transfer_in` on the other, each naming the other in `counterparty`."),
    DIAGRAM("flow", "Accounts, transactions and transfers",
            "Every row of bk_transactions belongs to one account. Internal transfers also point at the other account through counterparty, so each transfer can be matched with its other half. A payment to another bank has no counterparty.",
            nodes=[N("acc", "bk_accounts", "account_id · kind · overdraft_limit", "accent"),
                   N("txn", "bk_transactions", "txn_id · at · amount (signed) · kind", "teal"),
                   N("out", "transfer_out on A", "amount −300 · counterparty B", "warn"),
                   N("in", "transfer_in on B", "amount +300 · counterparty A", "good")],
            edges=[["txn", "acc", "account_id"], ["out", "in", "must pair"], ["out", "txn"], ["in", "txn"]], cols=2),
    SQL("Setup: accounts and three months of transactions (run this first)", SETUP + """

SELECT kind, COUNT(*) AS transactions, SUM(amount) AS total
FROM   bk_transactions
GROUP  BY kind
ORDER  BY kind;
-- =>
""",
        caption="Run this once on the page; it drops and recreates the bk_ tables, so it is also how you start again. The data is generated with the repeatable bk_rand function from project 8.2, and the last INSERT before the numbering plants the cases the rules should find. transfer_out has two more rows than transfer_in: one is a payment to another bank, and one is a fault for section 05 to find.",
        hl=["CREATE TABLE bk_transactions", "amount       NUMERIC(12, 2) NOT NULL CHECK (amount <> 0)", "-- the cases an analyst should find"]),

    H2("03", "balances", "Balances and statements"),
    P("A balance is a **running sum**: the window `SUM(amount) OVER (PARTITION BY account_id ORDER BY at, txn_id)` adds each transaction to everything before it on the same account. The `txn_id` in the ORDER BY matters: two transactions at the same second need a fixed order, or the intermediate balances could come out differently from one run to the next."),
    BAL_TRACE,
    S("Balance after every transaction, and balances at a date", NEEDS + """
SELECT account_id, txn_id, at, amount, balance
FROM  (SELECT account_id, txn_id, at, amount,
              SUM(amount) OVER (PARTITION BY account_id ORDER BY at, txn_id) AS balance
       FROM   bk_transactions) b
WHERE  account_id = 5 AND at >= '2025-03-20'
ORDER  BY at, txn_id
LIMIT  4;
-- =>

-- the balance of every account at the end of February: a plain SUM with a date filter
SELECT a.account_id, a.holder, a.kind,
       COALESCE(SUM(t.amount) FILTER (WHERE t.at < DATE '2025-03-01'), 0) AS balance_end_feb
FROM   bk_accounts a
LEFT   JOIN bk_transactions t USING (account_id)
GROUP  BY a.account_id, a.holder, a.kind
ORDER  BY balance_end_feb DESC
LIMIT  5;
-- =>
""", caption="The first query filters after the window, in an outer query, so the balance still includes every earlier transaction; filtering inside would restart the sum at 20 March. The second needs no window at all: a balance at a date is the sum of everything before it. Account 12 has the largest balance by far, the result of the cash deposits that section 04 flags.",
      hl=["SUM(amount) OVER (PARTITION BY account_id ORDER BY at, txn_id)", "FILTER (WHERE t.at < DATE '2025-03-01')"]),
    CALLOUT("trap", "Filtering inside the window query",
            "Putting `WHERE at >= '2025-03-20'` in the same SELECT as the window removes the earlier rows **before** the window runs, so the running sum starts from zero on 20 March and every balance is wrong. WHERE runs before window functions (3.1). Compute the window in a subquery or CTE, and filter outside it."),

    EX("Monthly statements", "intermediate", 25,
       ["Customers get a statement each month. For account 5, produce one row per month with: the month, the opening balance (the balance before the month's first transaction), total credits, total debits (as a negative number), and the closing balance. Order by month."],
       ["Opening of January is 0, because the account has no earlier transactions", "Closing = opening + credits + debits; make sure yours adds up", "Check your result against the reference"],
       "Aggregate per month first (credits and debits with FILTER, and the month's net). The closing balance is a running SUM of the monthly net over the months; the opening is closing minus that month's net.",
       solution_sql("Statement for account 5", NEEDS + """
WITH monthly AS (
    SELECT date_trunc('month', at)::date               AS month,
           SUM(amount) FILTER (WHERE amount > 0)       AS credits,
           SUM(amount) FILTER (WHERE amount < 0)       AS debits,
           SUM(amount)                                 AS net
    FROM   bk_transactions
    WHERE  account_id = 5
    GROUP  BY 1
)
SELECT month,
       SUM(net) OVER (ORDER BY month) - net AS opening,
       credits,
       debits,
       SUM(net) OVER (ORDER BY month)       AS closing
FROM   monthly
ORDER  BY month;
-- =>
""", [P("**Closing is a running total over months, opening is the previous closing.** Computing opening as `closing - net` avoids a LAG and gives 0 for the first month without a COALESCE."),
      P("**The filter on account 5 belongs inside the CTE here,** unlike in the trap above, because the monthly totals are computed from all of the account's rows and the window runs over months, not transactions."),
      P("**March closes at 186.26, which looks healthy.** The statement hides the days from 20 to 25 March when the account was more than 2,000 over its limit. A statement summarises; a risk rule must look at the running balance.")], chain=SETUP),
       kind="Build"),

    H2("04", "rules", "Risk rules as queries"),
    P("Each rule is a query that returns the transactions that match a pattern. Most need a window: a count over the last few minutes, the previous transaction's country, a gap since the last activity. Two details decide whether a rule works: **PARTITION BY account_id**, so one customer's activity is never compared with another's, and **RANGE with an interval** when the rule is about time rather than row counts."),
    TABLE(["Rule", "Pattern", "Window it needs"],
          [["Velocity", "4 or more card payments within 10 minutes", "COUNT(*) OVER (... RANGE BETWEEN INTERVAL '10 minutes' PRECEDING AND CURRENT ROW)"],
           ["Impossible travel", "card used in a different country within 2 hours of the last card payment", "LAG(country), LAG(at)"],
           ["Structuring", "3 or more cash deposits between 9,000 and 9,999.99 within 7 days", "COUNT(*) OVER (... RANGE BETWEEN INTERVAL '7 days' PRECEDING ...)"],
           ["Dormant reactivation", "a customer-initiated payment after 60+ days without one", "LAG(at) over customer-initiated rows only"],
           ["Overdraft", "balance below minus the overdraft limit", "running SUM(amount)"]],
          caption="Thresholds like these come from the risk team and regulators; the SQL just has to apply them exactly. Structuring is splitting cash deposits to stay under a reporting threshold, often 10,000."),
    S("Velocity and impossible travel", NEEDS + """
-- velocity: card payments counted over the 10 minutes up to each payment
SELECT account_id, at, amount, recent_card_payments
FROM  (SELECT account_id, at, amount,
              COUNT(*) OVER (PARTITION BY account_id ORDER BY at
                             RANGE BETWEEN INTERVAL '10 minutes' PRECEDING AND CURRENT ROW) AS recent_card_payments
       FROM   bk_transactions WHERE kind = 'card') v
WHERE  recent_card_payments >= 4
ORDER  BY account_id, at;
-- =>

-- impossible travel: compare each card payment with the previous one on the same account
SELECT account_id, previous_at, previous_country, at, country, amount
FROM  (SELECT account_id, at, country, amount,
              LAG(at)      OVER w AS previous_at,
              LAG(country) OVER w AS previous_country
       FROM   bk_transactions WHERE kind = 'card'
       WINDOW w AS (PARTITION BY account_id ORDER BY at, txn_id)) t
WHERE  country <> previous_country AND at - previous_at < INTERVAL '2 hours';
-- =>
""", caption="Velocity fires three times for one burst on account 7: six online payments in seven minutes, and the count reaches 4 at 21:06. A review queue would show the burst once, from its first alert. Impossible travel finds account 3: a taxi in Britain at 22:40 and a 640 purchase in France 50 minutes later. `WINDOW w AS (...)` names the window once for both LAGs.",
      hl=["RANGE BETWEEN INTERVAL '10 minutes' PRECEDING AND CURRENT ROW", "WINDOW w AS (PARTITION BY account_id ORDER BY at, txn_id)"]),
    S("Structuring, dormancy and overdraft", NEEDS + """
-- structuring: near-threshold cash deposits in a 7-day window
SELECT account_id, at, amount, deposits_in_7_days
FROM  (SELECT account_id, at, amount,
              COUNT(*) OVER (PARTITION BY account_id ORDER BY at
                             RANGE BETWEEN INTERVAL '7 days' PRECEDING AND CURRENT ROW) AS deposits_in_7_days
       FROM   bk_transactions
       WHERE  kind = 'deposit' AND amount BETWEEN 9000 AND 9999.99) s
WHERE  deposits_in_7_days >= 3;
-- =>

-- dormancy: gaps between payments the customer made (not fees or incoming money)
SELECT account_id, previous_at, at, amount
FROM  (SELECT account_id, at, amount, LAG(at) OVER (PARTITION BY account_id ORDER BY at, txn_id) AS previous_at
       FROM   bk_transactions WHERE kind IN ('card', 'atm', 'transfer_out')) d
WHERE  at - previous_at > INTERVAL '60 days';
-- =>

-- overdraft: the first moment each account went below its limit
SELECT DISTINCT ON (account_id) account_id, at, amount, balance, -overdraft_limit AS limit_floor
FROM  (SELECT t.account_id, t.at, t.txn_id, t.amount, a.overdraft_limit,
              SUM(t.amount) OVER (PARTITION BY t.account_id ORDER BY t.at, t.txn_id) AS balance
       FROM   bk_transactions t JOIN bk_accounts a USING (account_id)) b
WHERE  balance < -overdraft_limit
ORDER  BY account_id, at, txn_id;
-- =>
""", caption="Account 12 made four cash deposits between 9,600 and 9,900 in five days; the rule fires on the third and the fourth. Account 9 was silent from early January and then sent 7,900 to another bank on 28 March. Account 5 crossed its limit with the 6,500 purchase. DISTINCT ON keeps the first row per account in the ORDER BY, a PostgreSQL feature (7.2 shows the portable ROW_NUMBER version).",
      hl=["kind IN ('card', 'atm', 'transfer_out')", "SELECT DISTINCT ON (account_id)"]),
    CALLOUT("trap", "Fees make a dormant account look active",
            "The first version of the dormancy rule looked at every transaction, and found nothing: account 9 had a monthly fee on 1 February and 1 March, so the longest gap was under 60 days. Fees, interest and incoming transfers are things the bank or others do to an account. **Dormancy is about what the customer does**, so the rule filters to customer-initiated kinds before the LAG. The same question, 'which rows count?', decides most rules."),
    CALLOUT("mental", "ROWS for counts of events, RANGE for spans of time",
            "`ROWS BETWEEN 3 PRECEDING AND CURRENT ROW` is the last four payments however far apart; `RANGE BETWEEN INTERVAL '10 minutes' PRECEDING AND CURRENT ROW` is every payment in the last ten minutes, however many. Velocity rules are about time, so they need RANGE. With RANGE, rows at exactly the same time are peers and are always counted together (3.3)."),

    H2("05", "ledger", "Is the ledger itself sound?"),
    P("Risk rules assume the data is right. Three checks test that, and each should return nothing. **Duplicates**: the same transaction posted twice, usually by a retried batch. **Unmatched transfers**: half of an internal transfer missing. **Netting**: internal transfers move money between accounts, so together they must sum to zero."),
    S("Duplicates: the key decides what counts as the same", NEEDS + """
-- too loose: transfers to one savings account at the same moment look identical
SELECT COUNT(*) AS suspected_groups
FROM  (SELECT account_id, at, amount FROM bk_transactions
       GROUP BY account_id, at, amount HAVING COUNT(*) > 1) g;
-- =>

-- the full business key: everything that describes the transaction except its id
SELECT account_id, at, amount, kind, merchant, counterparty, COUNT(*) AS copies,
       array_agg(txn_id ORDER BY txn_id) AS txn_ids
FROM   bk_transactions
GROUP  BY account_id, at, amount, kind, merchant, counterparty
HAVING COUNT(*) > 1;
-- =>
""", caption="Grouping on account, time and amount alone finds 16 groups, but 15 of them are ordinary: several checking accounts send the same amount to the same savings account at 07:00 on the 26th, and only the counterparty tells those rows apart. With the full key, one duplicate remains: account 14's fuel payment, posted twice to the second. GROUP BY treats NULLs as equal, which is what a duplicate check needs.",
      hl=["GROUP  BY account_id, at, amount, kind, merchant, counterparty"]),
    S("Transfers: every out needs its in, and they net to zero", NEEDS + """
SELECT o.txn_id, o.account_id, o.at, o.amount, o.counterparty
FROM   bk_transactions o
WHERE  o.kind = 'transfer_out' AND o.counterparty IS NOT NULL
  AND  NOT EXISTS (SELECT 1 FROM bk_transactions i
                   WHERE  i.kind = 'transfer_in'
                     AND  i.account_id = o.counterparty AND i.counterparty = o.account_id
                     AND  i.at = o.at AND i.amount = -o.amount);
-- =>

SELECT SUM(amount) AS internal_transfers_net FROM bk_transactions WHERE counterparty IS NOT NULL;
-- =>
""", caption="One transfer of 300 left account 2 for savings account 17 and never arrived: the money has left one account and reached none. The netting check finds the same fault from the other side, as -300.00 instead of 0. Account 9's 7,900 is excluded on purpose: a payment to another bank has no counterparty here and no second row to match.",
      hl=["AND  NOT EXISTS", "WHERE counterparty IS NOT NULL"]),

    H2("06", "posting", "Posting a transfer safely"),
    P("The checks above find faults after the fact. Better to make them impossible. A transfer should be **one function** that locks the paying account, checks the balance, and writes both rows in one transaction, so no caller can write half a transfer or overdraw by racing another transfer. PL/pgSQL is PostgreSQL's procedural language; the function body runs inside the caller's transaction."),
    S("A transfer function that refuses to overdraw", NEEDS + """
CREATE OR REPLACE FUNCTION bk_transfer(p_from int, p_to int, p_amount numeric, p_at timestamp)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
    v_limit   numeric;
    v_balance numeric;
    v_next    int;
BEGIN
    IF p_amount <= 0 OR p_from = p_to THEN
        RAISE EXCEPTION 'invalid transfer';
    END IF;
    -- lock the paying account: a second transfer from it waits here until this one commits
    SELECT overdraft_limit INTO v_limit FROM bk_accounts WHERE account_id = p_from FOR UPDATE;
    SELECT COALESCE(SUM(amount), 0) INTO v_balance FROM bk_transactions WHERE account_id = p_from;
    IF v_balance - p_amount < -v_limit THEN
        RAISE EXCEPTION 'insufficient funds: balance %, limit %', v_balance, v_limit;
    END IF;
    SELECT MAX(txn_id) + 1 INTO v_next FROM bk_transactions;
    INSERT INTO bk_transactions VALUES
        (v_next,     p_from, p_at, -p_amount, 'transfer_out', NULL, NULL, p_to),
        (v_next + 1, p_to,   p_at,  p_amount, 'transfer_in',  NULL, NULL, p_from);
    RETURN format('moved %s from %s to %s', p_amount, p_from, p_to);
END $$;

SELECT bk_transfer(3, 18, 250.00, '2025-03-31 21:00');
-- =>
SELECT bk_transfer(9, 18, 1000.00, '2025-03-31 21:05');
-- !>
SELECT account_id, kind, amount, counterparty FROM bk_transactions WHERE at >= '2025-03-31 21:00' ORDER BY txn_id;
-- =>
""", caption="The first transfer succeeds and writes both halves. The second is refused: account 9 holds 342.17, and 1,000 more out would take it to -657.83, past its 500 overdraft limit. Because the exception aborts the whole call, neither half of the refused transfer is written, so the final query shows only the two rows from the first.",
      hl=["FOR UPDATE;", "RAISE EXCEPTION 'insufficient funds", "INSERT INTO bk_transactions VALUES"]),
    CALLOUT("production", "What a real ledger adds",
            "`MAX(txn_id) + 1` is fine for a teaching example and wrong under load: use an identity column. Real systems also add an **idempotency key** (a unique id the client sends with each request, so a retried request cannot post twice, which is how account 14's duplicate happened), store money as integer minor units or NUMERIC, never FLOAT, and keep the ledger append-only: a mistake is corrected by a reversing entry, never by UPDATE or DELETE."),

    EX("Build the review queue", "advanced", 35,
       ["The risk team wants one list to work through each morning: one row per account and rule, with the account holder, the rule name, the time the rule first fired, and the number of matching transactions. Combine the five rules from section 04 and the duplicate check from section 05. Order by the first time, earliest first."],
       ["One row per (account, rule), not per transaction", "Columns: account_id, holder, rule, first_seen, matches", "Check your result against the reference"],
       "Write each rule as a CTE that returns account_id and at for every matching transaction, UNION ALL them with a rule label, then GROUP BY account and rule with MIN(at) and COUNT(*). Join bk_accounts last for the holder's name.",
       solution_sql("Review queue", NEEDS + """
WITH velocity AS (
    SELECT account_id, at FROM (
        SELECT account_id, at, COUNT(*) OVER (PARTITION BY account_id ORDER BY at
               RANGE BETWEEN INTERVAL '10 minutes' PRECEDING AND CURRENT ROW) AS n
        FROM bk_transactions WHERE kind = 'card') x WHERE n >= 4
), travel AS (
    SELECT account_id, at FROM (
        SELECT account_id, at, country, LAG(at) OVER w AS pat, LAG(country) OVER w AS pc
        FROM bk_transactions WHERE kind = 'card'
        WINDOW w AS (PARTITION BY account_id ORDER BY at, txn_id)) x
    WHERE country <> pc AND at - pat < INTERVAL '2 hours'
), structuring AS (
    SELECT account_id, at FROM (
        SELECT account_id, at, COUNT(*) OVER (PARTITION BY account_id ORDER BY at
               RANGE BETWEEN INTERVAL '7 days' PRECEDING AND CURRENT ROW) AS n
        FROM bk_transactions WHERE kind = 'deposit' AND amount BETWEEN 9000 AND 9999.99) x WHERE n >= 3
), dormant AS (
    SELECT account_id, at FROM (
        SELECT account_id, at, LAG(at) OVER (PARTITION BY account_id ORDER BY at, txn_id) AS pat
        FROM bk_transactions WHERE kind IN ('card', 'atm', 'transfer_out')) x
    WHERE at - pat > INTERVAL '60 days'
), overdraft AS (
    SELECT account_id, at FROM (
        SELECT t.account_id, t.at, a.overdraft_limit,
               SUM(t.amount) OVER (PARTITION BY t.account_id ORDER BY t.at, t.txn_id) AS bal
        FROM bk_transactions t JOIN bk_accounts a USING (account_id)) x
    WHERE bal < -overdraft_limit
), duplicate AS (
    SELECT t.account_id, t.at FROM bk_transactions t
    JOIN  (SELECT account_id, at, amount, kind, merchant, counterparty FROM bk_transactions
           GROUP BY 1, 2, 3, 4, 5, 6 HAVING COUNT(*) > 1) d
      ON  (t.account_id, t.at, t.amount, t.kind) = (d.account_id, d.at, d.amount, d.kind)
     AND  t.merchant IS NOT DISTINCT FROM d.merchant AND t.counterparty IS NOT DISTINCT FROM d.counterparty
), hits AS (
              SELECT 'velocity' AS rule, * FROM velocity
    UNION ALL SELECT 'impossible travel', * FROM travel
    UNION ALL SELECT 'structuring', * FROM structuring
    UNION ALL SELECT 'dormant reactivation', * FROM dormant
    UNION ALL SELECT 'overdraft', * FROM overdraft
    UNION ALL SELECT 'duplicate posting', * FROM duplicate
)
SELECT h.account_id, a.holder, h.rule, MIN(h.at) AS first_seen, COUNT(*) AS matches
FROM   hits h JOIN bk_accounts a USING (account_id)
GROUP  BY h.account_id, a.holder, h.rule
ORDER  BY first_seen;
-- =>
""", [P("**Six rules, six accounts, one list.** Each CTE is a rule from the earlier sections, unchanged, which is the point of building them as separate queries first: each can be tested alone, then combined."),
      P("**Overdraft counts 7 matches** because every transaction while the account is below its limit matches, including the five card payments and the ATM withdrawal the bank should have declined. That count is itself useful to the reviewer."),
      P("**`IS NOT DISTINCT FROM` joins NULL to NULL.** A plain `=` on merchant or counterparty would drop the duplicate rows wherever those columns are NULL, as they are for transfers.")], chain=SETUP),
       kind="Analyse"),

    TABLE(["Criterion", "Excellent", "Needs work"],
          [["Balances", "running sum with a full tie-breaking order, filtered outside the window", "WHERE inside the window query"],
           ["Rules", "partitioned by account; RANGE for time spans; the right rows counted", "one customer's activity compared with another's"],
           ["Ledger", "duplicates found on the full business key; transfers matched and netted", "a key so loose that normal activity looks duplicated"],
           ["Posting", "one function, locked, checked, both rows or neither", "two separate INSERTs from application code"],
           ["Review queue", "one row per account and rule, with the first time and a count", "a list of raw transactions"]],
          caption="How to judge the project, yours or someone else's."),

    CALLOUT("scenario", "Incident: the batch that posted twice",
            "**Symptom.** One morning a few hundred customers saw the same card payments twice; some went overdrawn and were charged fees.",
            "**Mechanism.** The overnight card-settlement job failed after writing half its file, and the operator re-ran it from the start. The ledger had no unique constraint on the processor's transaction reference, so every row from the first half was inserted a second time.",
            "**Fix.** A unique constraint on (processor, external_reference), with re-runs using `INSERT ... ON CONFLICT DO NOTHING`, made the job safe to repeat. The duplicate check from this project now runs after every batch, and the fees were refused automatically for any account whose overdraft came from a duplicate."),
]

L = lesson(
    "8.3",
    lede="**A ledger is a list of signed amounts, and almost every question about it is a window function.** In this project you compute balances and statements from raw transactions, turn five risk patterns into queries, check that the ledger itself is sound, and write a transfer function that cannot leave money half-moved. The data hides a handful of real patterns among two thousand ordinary transactions.",
    objectives=[
        "Compute running balances and balances at a date from a signed ledger, filtering outside the window",
        "Produce monthly statements whose opening, movements and closing add up",
        "Express time-based risk rules with RANGE windows and LAG, partitioned by account",
        "Find duplicates on the right business key and match the two halves of every transfer",
        "Write an atomic, locked transfer function, and combine rules into one review queue",
    ],
    prerequisites=["3.3", "3.4", "6.1", "7.3", "8.2"],
    blocks=blocks,
    takeaways=[
        "**Store transactions, derive balances:** a running SUM over the account, ordered by time and a tie-breaker.",
        "**WHERE runs before window functions,** so filter in an outer query or the running sum restarts.",
        "**PARTITION BY the account** in every rule, or one customer is compared with another.",
        "**RANGE with an interval measures time; ROWS counts events.** Risk rules about minutes or days need RANGE.",
        "**Decide which rows count before writing the window:** dormancy is about what the customer does, not fees.",
        "**A duplicate check is only as good as its key;** include every column that tells legitimate rows apart.",
        "**Two halves of a transfer must match, and internal transfers must net to zero.**",
        "**Post money movements through one locked function** that writes both rows or neither.",
        "**Build rules as separate queries, then combine** them with UNION ALL into one review list.",
    ],
    quiz=[
        Q("Why is the running balance ordered by `at, txn_id` rather than `at` alone?",
          ["txn_id makes the window run faster on large ledgers", "Rows at the same time need a fixed order", "ORDER BY in a window needs at least two columns", "The window function rejects TIMESTAMP columns"], 1,
          "Two transactions in the same second have no defined order by time alone, so the intermediate balances could differ between runs or engines. Adding the unique txn_id makes the order total, and every balance repeatable."),
        Q("A velocity rule uses `ROWS BETWEEN 3 PRECEDING AND CURRENT ROW` instead of a 10-minute RANGE. What goes wrong?",
          ["Nothing, since four rows and ten minutes are the same", "It counts any four payments, however far apart", "It fails because ROWS cannot be used with COUNT", "It counts payments from every account at once"], 1,
          "ROWS takes the last four rows whatever their times, so four payments spread over a week would always count 4 and fire. The rule is about a span of time, which RANGE with an interval measures."),
        Q("The first dormancy rule found nothing for account 9, which was silent for almost three months. Why?",
          ["The LAG had no PARTITION BY clause", "Monthly fees kept the gaps under 60 days", "The 7,900 transfer had no counterparty", "INTERVAL comparisons ignore the time of day"], 1,
          "Fees were posted to the account on 1 February and 1 March, so measured over every transaction the longest gap was about a month. Filtering to customer-initiated kinds (card, ATM, outgoing transfer) before the LAG exposes the real gap."),
        Q("Grouping on account, time and amount finds 16 duplicate groups, but only one is real. What is missing from the key?",
          ["The txn_id, which differs between the copies", "The counterparty, which separates the transfers", "The month, to stop groups spanning a month boundary", "A HAVING clause on SUM(amount) per group"], 1,
          "Several checking accounts transfer the same amount to the same savings account at the same moment, so on the savings side the rows differ only by counterparty. Adding it, and the other descriptive columns, leaves just the fuel payment posted twice. txn_id must not be in the key: it is what differs between true duplicates."),
    ],
    interview=[
        IQ("core", "How do you compute a running balance per account in SQL?",
           "`SUM(amount) OVER (PARTITION BY account_id ORDER BY created_at, id)`. The PARTITION restarts the sum per account, the ORDER makes it cumulative, and the unique id breaks ties so the result is deterministic. If I need balances for a period only, I compute the window in a subquery and filter outside, or the sum restarts at the filter. For a balance at one date I would not use a window at all: just SUM with a date filter.",
           "The tie-breaker and the filter-outside point are what interviewers listen for."),
        IQ("advanced", "Find customers with 3 or more transactions within any 10-minute window.",
           "A RANGE window: `COUNT(*) OVER (PARTITION BY customer_id ORDER BY ts RANGE BETWEEN INTERVAL '10 minutes' PRECEDING AND CURRENT ROW)`, then filter where the count is at least 3 and take DISTINCT customers. Without RANGE support I would self-join each transaction to those in the 10 minutes before it and group. I would mention that RANGE treats equal timestamps as peers, and that ROWS would be wrong because it counts rows, not time.",
           "Offering the self-join fallback shows you know what the window replaces, and its cost."),
        IQ("advanced", "Design a transfer between two accounts that can't lose or duplicate money.",
           "One transaction that writes both legs, debit and credit, so either both commit or neither. Lock the paying account (SELECT ... FOR UPDATE, or lock both in a fixed order such as by id to avoid deadlocks), check the balance inside the lock, then insert. Make the request idempotent with a unique client-supplied key so retries cannot post twice. Keep the ledger append-only and verify that internal transfers net to zero.",
           "Covering atomicity, locking order, idempotency and an audit invariant in one answer is the senior-level response."),
    ],
)

emit(L, "courses/sql/lessons/08_projects/8.3.js", "Project: Banking Transactions")
