-- The SQL course's shop dataset: six tables, the same ones every result in the
-- course was produced from. Load it with:  psql -d yourdb -f shop.sql

CREATE TABLE customers (
    customer_id  INTEGER PRIMARY KEY,
    name         TEXT NOT NULL,
    country      TEXT,
    tier         TEXT NOT NULL DEFAULT 'standard',
    signed_up    DATE NOT NULL
);
CREATE TABLE products (
    product_id   INTEGER PRIMARY KEY,
    name         TEXT NOT NULL,
    category     TEXT,
    unit_price   NUMERIC(8,2) NOT NULL
);
CREATE TABLE orders (
    order_id     INTEGER PRIMARY KEY,
    customer_id  INTEGER NOT NULL REFERENCES customers(customer_id),
    placed_at    TIMESTAMP NOT NULL,
    status       TEXT NOT NULL                 -- paid | cancelled | refunded
);
CREATE TABLE order_items (
    order_id     INTEGER NOT NULL REFERENCES orders(order_id),
    product_id   INTEGER NOT NULL REFERENCES products(product_id),
    qty          INTEGER NOT NULL,
    unit_price   NUMERIC(8,2) NOT NULL,        -- the price at the time of sale
    PRIMARY KEY (order_id, product_id)
);
CREATE TABLE events (
    event_id     INTEGER PRIMARY KEY,
    customer_id  INTEGER NOT NULL,
    event_type   TEXT NOT NULL,                -- view | cart | checkout
    occurred_at  TIMESTAMP NOT NULL
);
CREATE TABLE employees (
    employee_id  INTEGER PRIMARY KEY,
    name         TEXT NOT NULL,
    manager_id   INTEGER,
    department   TEXT NOT NULL,
    salary       INTEGER NOT NULL,
    hired_on     DATE NOT NULL
);

INSERT INTO customers VALUES
 (1, 'Asha',  'GB', 'plus',     '2024-11-03'), (2, 'Bruno', 'DE', 'standard', '2024-12-19'),
 (3, 'Chen',  'GB', 'standard', '2025-01-08'), (4, 'Dalia', NULL, 'plus',     '2025-01-21'),
 (5, 'Emeka', 'NG', 'standard', '2025-02-02'), (6, 'Fatou', 'FR', 'standard', '2025-02-14'),
 (7, 'Iker',  'ES', 'standard', '2025-03-01'), (8, 'Mara',  'DE', 'plus',     '2025-03-09');

INSERT INTO products VALUES
 (10, 'Kettle', 'kitchen', 32.00), (11, 'Toaster', 'kitchen', 45.00), (12, 'Desk lamp', 'office', 27.50),
 (13, 'Notebook', 'office', 4.20), (14, 'Headphones', 'audio', 89.00), (15, 'Gift card', NULL, 25.00);

INSERT INTO orders VALUES
 (100, 1, '2025-01-05 09:12:00', 'paid'),      (101, 2, '2025-01-06 14:03:00', 'paid'),
 (102, 1, '2025-01-20 18:40:00', 'paid'),      (103, 3, '2025-02-02 11:15:00', 'refunded'),
 (104, 5, '2025-02-10 08:55:00', 'paid'),      (105, 2, '2025-02-11 16:20:00', 'paid'),
 (106, 4, '2025-02-25 20:05:00', 'paid'),      (107, 7, '2025-03-03 10:30:00', 'cancelled'),
 (108, 1, '2025-03-15 13:45:00', 'paid'),      (109, 6, '2025-03-18 09:00:00', 'paid'),
 (110, 3, '2025-03-27 17:25:00', 'paid'),      (111, 5, '2025-04-04 12:10:00', 'paid');

INSERT INTO order_items VALUES
 (100, 10, 1, 30.00), (100, 13, 3, 4.00),  (101, 14, 1, 85.00),
 (102, 12, 2, 27.50), (102, 13, 5, 4.20),  (103, 11, 1, 45.00),
 (104, 10, 1, 32.00), (104, 11, 1, 45.00), (104, 13, 2, 4.20),
 (105, 12, 1, 27.50), (106, 14, 1, 89.00), (106, 15, 2, 25.00),
 (107, 10, 2, 32.00), (108, 14, 1, 89.00), (108, 12, 1, 27.50),
 (109, 13, 10, 4.20), (110, 10, 1, 32.00), (111, 15, 1, 25.00), (111, 12, 1, 27.50);

INSERT INTO events VALUES
 (1, 1, 'view', '2025-03-15 13:02:00'),  (2, 1, 'view', '2025-03-15 13:09:00'),
 (3, 1, 'cart', '2025-03-15 13:20:00'),  (4, 1, 'checkout', '2025-03-15 13:45:00'),
 (5, 1, 'view', '2025-03-15 19:30:00'),  (6, 2, 'view', '2025-03-16 08:00:00'),
 (7, 2, 'cart', '2025-03-16 08:04:00'),  (8, 2, 'view', '2025-03-16 10:50:00'),
 (9, 3, 'view', '2025-03-27 17:00:00'),  (10, 3, 'cart', '2025-03-27 17:10:00'),
 (11, 3, 'checkout', '2025-03-27 17:25:00'), (12, 5, 'view', '2025-04-04 11:40:00'),
 (13, 5, 'view', '2025-04-04 11:52:00'), (14, 5, 'checkout', '2025-04-04 12:10:00'),
 (15, 6, 'view', '2025-04-05 21:15:00'), (16, 8, 'view', '2025-04-06 07:30:00'),
 (17, 8, 'cart', '2025-04-06 07:33:00'), (18, 8, 'view', '2025-04-06 12:00:00');

INSERT INTO employees VALUES
 (1, 'Nadia', NULL, 'exec', 190000, '2019-04-01'),      (2, 'Oscar', 1, 'engineering', 150000, '2019-09-16'),
 (3, 'Priya', 1, 'sales', 120000, '2020-02-03'),        (4, 'Quentin', 2, 'engineering', 125000, '2020-06-22'),
 (5, 'Rosa', 2, 'engineering', 125000, '2021-01-11'),   (6, 'Sami', 4, 'engineering', 98000, '2022-03-07'),
 (7, 'Tomas', 4, 'engineering', 131000, '2021-08-30'),  (8, 'Uma', 3, 'sales', 82000, '2022-10-17'),
 (9, 'Viktor', 3, 'sales', 91000, '2023-05-02'),        (10, 'Wen', 8, 'sales', 70000, '2024-01-15');
