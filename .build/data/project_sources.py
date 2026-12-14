"""Sources for the lesson 9.3 project: a CRM export, monthly JSON-lines order dumps and a product table.

Shared by build_9_3.py as hidden set-up code, so learners see only what landed."""
import json
from pathlib import Path

import numpy as np
import pandas as pd


def make_sources(root: Path = Path("landing"), seed: int = 42) -> Path:
    """A CRM export, monthly order dumps as JSON lines, and a product table."""
    rng = np.random.default_rng(seed)
    root.mkdir(parents=True, exist_ok=True)
    (root / "orders").mkdir(exist_ok=True)

    n = 1500
    first = rng.choice(["Ana", "Ben", "Chen", "Dara", "Eli", "Fatima", "Gus", "Hana", "Ivan", "Jo"], n)
    last = rng.choice(["Ng", "Okafor", "Patel", "Quinn", "Rossi", "Silva", "Tanaka", "Umar"], n)
    country = rng.choice(["United Kingdom", "UK", "GB", "Germany", "DE", "France", "fr", "Spain"], n,
                         p=[0.2, 0.12, 0.05, 0.18, 0.07, 0.17, 0.05, 0.16])
    signup = pd.Timestamp("2024-01-01") + pd.to_timedelta(rng.integers(0, 820, n), unit="D")
    crm = pd.DataFrame({
        "customer_id": [f"C{i:05d}" for i in range(n)],
        "name": [f"{a} {b}" for a, b in zip(first, last)],
        "email": [f"{a.lower()}.{b.lower()}{i}@mail.test" for i, (a, b) in enumerate(zip(first, last))],
        "country": country,
        "signup": signup.strftime("%Y-%m-%d"),
    })
    # 60 customers were created twice: new id, email in different case, padded name
    dup = crm.sample(60, random_state=1).copy()
    dup["customer_id"] = [f"C{i:05d}" for i in range(n, n + 60)]
    dup["email"] = dup["email"].str.upper()
    dup["name"] = "  " + dup["name"] + " "
    crm = pd.concat([crm, dup], ignore_index=True)
    crm.loc[rng.choice(len(crm), 25, replace=False), "signup"] = "unknown"
    crm.sample(frac=1, random_state=2).to_csv(root / "crm_customers.csv", index=False)

    products = pd.DataFrame({
        "sku": [f"S{i:03d}" for i in range(40)],
        "category": rng.choice(["home", "garden", "kitchen", "toys", "books"], 40),
        "price": rng.gamma(3, 12, 40).round(2),
    })
    products.to_parquet(root / "products.parquet", index=False)

    # activity: each customer has a rate that drifts down for some (churners)
    rate = rng.gamma(1.2, 1.0, len(crm)) * 1.4            # orders per month
    fading = rng.random(len(crm)) < 0.35
    k = 0
    months = pd.period_range("2026-01", "2026-06", freq="M")
    for m_i, m in enumerate(months):
        rows = []
        for c in range(len(crm)):
            r = rate[c] * (0.55 ** m_i if fading[c] else 1.0)
            for _ in range(rng.poisson(r)):
                k += 1
                day = m.start_time + pd.Timedelta(days=int(rng.integers(0, m.days_in_month)),
                                                  minutes=int(rng.integers(0, 1440)))
                items = [{"sku": f"S{rng.integers(0, 40):03d}", "qty": int(rng.integers(1, 4))}
                         for _ in range(rng.integers(1, 4))]
                rows.append({"order_id": f"O{k:06d}", "customer_id": crm.customer_id.iat[c],
                             "placed": day.strftime("%Y-%m-%dT%H:%M:%SZ"),
                             "status": rng.choice(["paid", "paid", "paid", "paid", "refunded"]),
                             "items": items})
        if m_i == 2:                                     # March's dump re-sends 40 of February's orders
            rows += prev[:40]
        if m_i == 4:                                     # May has a few broken records
            rows[3]["placed"] = None
            rows[10]["items"] = []
            rows[17]["customer_id"] = "C99999"
        with open(root / "orders" / f"{m}.jsonl", "w") as f:
            for r in rows:
                f.write(json.dumps(r) + "\n")
        prev = rows
    return root
