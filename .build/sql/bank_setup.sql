DROP TABLE IF EXISTS bk_transactions, bk_accounts;
DROP FUNCTION IF EXISTS bk_rand(int, int);
DROP FUNCTION IF EXISTS bk_transfer(int, int, numeric, timestamp);

-- the same repeatable pseudo-random function as project 8.2
CREATE FUNCTION bk_rand(n int, salt int) RETURNS numeric LANGUAGE sql IMMUTABLE AS $$
  WITH a AS (SELECT ((n::bigint * 1000003 + salt * 7919) % 4294967296) AS x),
       b AS (SELECT ((((x >> 16) # x) * 73244475) % 4294967296) AS x FROM a),
       c AS (SELECT ((((x >> 16) # x) * 73244475) % 4294967296) AS x FROM b)
  SELECT (((x >> 16) # x) / 4294967296.0)::numeric(12, 10) FROM c
$$;

CREATE TABLE bk_accounts (
    account_id      INTEGER PRIMARY KEY,
    holder          TEXT NOT NULL,
    kind            TEXT NOT NULL CHECK (kind IN ('checking', 'savings')),
    opened_on       DATE NOT NULL,
    overdraft_limit NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (overdraft_limit >= 0)
);
CREATE TABLE bk_transactions (
    txn_id       INTEGER PRIMARY KEY,
    account_id   INTEGER NOT NULL REFERENCES bk_accounts,
    at           TIMESTAMP NOT NULL,
    amount       NUMERIC(12, 2) NOT NULL CHECK (amount <> 0),   -- credit > 0, debit < 0
    kind         TEXT NOT NULL CHECK (kind IN ('deposit', 'card', 'atm', 'fee', 'transfer_in', 'transfer_out')),
    merchant     TEXT,
    country      CHAR(2),
    counterparty INTEGER REFERENCES bk_accounts               -- the other account of an internal transfer
);

INSERT INTO bk_accounts
SELECT i, (ARRAY['Ada','Ben','Cleo','Dev','Eli','Fay','Gus','Hana','Ivo','Jun','Kim','Lior','Mae','Nils','Oona',
                 'Pia','Quinn','Rafa','Saba','Teo'])[i],
       CASE WHEN i <= 15 THEN 'checking' ELSE 'savings' END,
       DATE '2024-12-01' + i, CASE WHEN i <= 15 THEN 500 ELSE 0 END
FROM generate_series(1, 20) AS i;

CREATE TEMP TABLE staging (LIKE bk_transactions INCLUDING DEFAULTS);
ALTER TABLE staging DROP COLUMN txn_id;

-- opening deposits
INSERT INTO staging SELECT account_id, TIMESTAMP '2025-01-01 08:00', CASE WHEN kind = 'checking' THEN 1500 ELSE 5000 END
    + CASE WHEN account_id = 9 THEN 7000 ELSE 0 END, 'deposit', 'Opening deposit', NULL, NULL FROM bk_accounts;
-- salaries on the 25th, card spending most days, a weekly cash withdrawal, a monthly fee
INSERT INTO staging SELECT a, (m + INTERVAL '24 days 9 hours')::timestamp, 2000 + 100 * floor(bk_rand(a, 1) * 25), 'deposit', 'Payroll', NULL, NULL
FROM generate_series(1, 15) a, generate_series(DATE '2025-01-01', DATE '2025-03-01', INTERVAL '1 month') m WHERE a <> 9;
INSERT INTO staging SELECT a, DATE '2025-01-01' + d + INTERVAL '8 hours' + floor(bk_rand(a * 1000 + d * 3 + k, 2) * 780) * INTERVAL '1 minute',
       -(5 + floor(bk_rand(a * 1000 + d * 3 + k, 3) * 4000) / 100),
       'card', (ARRAY['Grocer','Cafe','Fuel','Pharmacy','Bookshop','Transit'])[1 + floor(bk_rand(a * 1000 + d * 3 + k, 4) * 6)::int], 'GB', NULL
FROM generate_series(1, 15) a, generate_series(0, 89) d, generate_series(0, 2) k
WHERE bk_rand(a * 1000 + d * 3 + k, 5) < 0.5 AND NOT (a = 9 AND d >= 4);
INSERT INTO staging SELECT a, DATE '2025-01-01' + d + INTERVAL '18 hours 30 minutes', -(ARRAY[40, 60, 100])[1 + a % 3], 'atm', 'ATM', 'GB', NULL
FROM generate_series(1, 15) a, generate_series(0, 89) d WHERE d % 7 = a % 7 AND NOT (a = 9 AND d >= 4);
INSERT INTO staging SELECT a, TIMESTAMP '2025-02-01 00:05' + m * INTERVAL '1 month', -5, 'fee', 'Monthly fee', NULL, NULL
FROM generate_series(1, 15) a, generate_series(0, 1) m;
-- a monthly transfer from each checking account to a savings account: two rows, one per side
INSERT INTO staging SELECT x.* FROM generate_series(1, 15) a, generate_series(0, 2) m,
  LATERAL (VALUES (a, TIMESTAMP '2025-01-26 07:00' + m * INTERVAL '1 month', -(200 + 50 * (a % 5)), 'transfer_out', NULL, NULL, 16 + a % 5),
                  (16 + a % 5, TIMESTAMP '2025-01-26 07:00' + m * INTERVAL '1 month', 200 + 50 * (a % 5), 'transfer_in', NULL, NULL, a)) AS x
WHERE a <> 9;

-- the cases an analyst should find
INSERT INTO staging VALUES
 (7, '2025-03-14 21:02', -49.99, 'card', 'Online store', 'GB', NULL), (7, '2025-03-14 21:03', -49.99, 'card', 'Online store', 'GB', NULL),
 (7, '2025-03-14 21:05', -89.00, 'card', 'Online store', 'GB', NULL), (7, '2025-03-14 21:06', -89.00, 'card', 'Online store', 'GB', NULL),
 (7, '2025-03-14 21:08', -150.00, 'card', 'Online store', 'GB', NULL), (7, '2025-03-14 21:09', -150.00, 'card', 'Online store', 'GB', NULL),
 (3, '2025-02-11 22:40', -18.50, 'card', 'Taxi', 'GB', NULL), (3, '2025-02-11 23:30', -640.00, 'card', 'Paris Electronics', 'FR', NULL),
 (12, '2025-02-03 10:00', 9800, 'deposit', 'Cash deposit', NULL, NULL), (12, '2025-02-04 10:00', 9750, 'deposit', 'Cash deposit', NULL, NULL),
 (12, '2025-02-06 10:00', 9900, 'deposit', 'Cash deposit', NULL, NULL), (12, '2025-02-08 10:00', 9600, 'deposit', 'Cash deposit', NULL, NULL),
 (5, '2025-03-20 19:00', -6500.00, 'card', 'Electronics', 'GB', NULL),
 (9, '2025-03-28 11:15', -7900.00, 'transfer_out', 'External account', NULL, NULL),
 (14, '2025-03-03 13:15:07', -61.20, 'card', 'Fuel', 'GB', NULL), (14, '2025-03-03 13:15:07', -61.20, 'card', 'Fuel', 'GB', NULL),
 (2, '2025-03-27 07:00', -300.00, 'transfer_out', NULL, NULL, 17);

INSERT INTO bk_transactions
SELECT row_number() OVER (ORDER BY at, account_id, kind, amount), * FROM staging;
DROP TABLE staging;
