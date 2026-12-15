"""Deterministic datasets for the ML projects and new lessons.

Every generator is offline and seeded, with structure that is known because it
was planted: the lessons can therefore say what a model *should* find, and a
learner can rebuild the exact table. The lessons show this source in a folded
block; the build prepends it to the code it runs.
"""
import numpy as np
import pandas as pd


def make_houses(n=3000, seed=7):
    """Sales of houses in one city. log(price) is additive in the features, with
    a neighbourhood effect, a size-by-quality interaction, a market trend of 0.4% a month,
    noise with standard deviation 0.11 on the log scale, missing lot sizes, and
    12 rows whose area was typed in square feet."""
    rng = np.random.default_rng(seed)
    hoods = np.array(["Riverside", "Old Town", "Hillcrest", "Eastgate", "Northfield"])
    hood_eff = {"Riverside": 0.18, "Old Town": 0.25, "Hillcrest": 0.10, "Eastgate": -0.12, "Northfield": -0.05}
    hood = rng.choice(hoods, n, p=[0.18, 0.12, 0.25, 0.25, 0.20])
    bedrooms = rng.choice([1, 2, 3, 4, 5], n, p=[0.07, 0.25, 0.38, 0.22, 0.08])
    area = np.round(28 + 24 * bedrooms + rng.gamma(4, 7, n), 0)
    bathrooms = np.clip(np.round(bedrooms / 2 + rng.normal(0, 0.5, n)), 1, 4).astype(int)
    age = np.clip(np.round(rng.gamma(2.2, 14, n)), 0, 120).astype(int)
    quality = np.clip(np.round(6 - age / 25 + rng.normal(0, 1.4, n)), 1, 10).astype(int)
    dist = np.round(np.clip(rng.gamma(2.5, 2.4, n) + np.where(hood == "Old Town", -2.5, 0), 0.3, 30), 1)
    garage = (rng.random(n) < 0.35 + 0.05 * bedrooms).astype(int)
    lot = np.round(area * rng.uniform(1.2, 4.0, n) + np.where(hood == "Northfield", 250, 0), 0)
    sold = pd.to_datetime("2023-01-01") + pd.to_timedelta(rng.integers(0, 3 * 365, n), unit="D")
    months = (sold - pd.Timestamp("2023-01-01")).days / 30.4
    logp = (11.2 + 0.0095 * area - 0.00002 * area ** 2 + 0.045 * quality + 0.0006 * area * (quality - 6) / 10
            - 0.0025 * age - 0.028 * dist + 0.05 * garage + 0.03 * bathrooms
            + np.vectorize(hood_eff.get)(hood) + 0.004 * months)
    price = np.round(np.exp(logp + rng.normal(0, 0.11, n)), -3)
    df = pd.DataFrame({"sale_date": sold, "neighbourhood": hood, "area_m2": area, "lot_m2": lot,
                       "bedrooms": bedrooms, "bathrooms": bathrooms, "age_years": age, "quality": quality,
                       "dist_centre_km": dist, "garage": garage, "price": price})
    df.loc[rng.choice(n, int(0.09 * n), replace=False), "lot_m2"] = np.nan
    feet = rng.choice(n, 12, replace=False)
    df.loc[feet, "area_m2"] = np.round(df.loc[feet, "area_m2"] * 10.764, 0)   # typed in square feet
    return df.sort_values("sale_date", ignore_index=True)


def make_churn(n=6000, seed=11):
    """Subscription customers observed on one date; churned = cancelled within 60
    days. Planted: short tenure, monthly contracts, recent support tickets and a
    falling login trend raise churn; a fee rise matters only on the basic plan;
    'cancel_reason' is filled in only after a customer cancels (a leak)."""
    rng = np.random.default_rng(seed)
    plan = rng.choice(["basic", "standard", "premium"], n, p=[0.45, 0.38, 0.17])
    fee = np.round(np.select([plan == "basic", plan == "standard"], [9.99, 15.99], 24.99) + rng.normal(0, 0.6, n), 2)
    contract = rng.choice(["monthly", "annual"], n, p=[0.62, 0.38])
    tenure = np.clip(np.round(rng.gamma(1.6, 14, n)), 1, 96).astype(int)
    logins_30d = rng.poisson(np.where(contract == "annual", 16, 11))
    login_trend = np.round(rng.normal(0, 0.25, n), 3)            # change in weekly logins over 8 weeks, as a fraction
    tickets_90d = rng.poisson(0.6, n)
    fee_rise = (rng.random(n) < 0.3).astype(int)
    payment = rng.choice(["card", "direct_debit", "paypal"], n, p=[0.5, 0.35, 0.15])
    age = np.clip(np.round(rng.normal(38, 12, n)), 18, 80).astype(int)
    z = (-1.2 - 0.035 * tenure + 0.9 * (contract == "monthly") - 0.05 * logins_30d - 2.2 * login_trend
         + 0.45 * tickets_90d + 0.9 * fee_rise * (plan == "basic") + 0.25 * (payment == "card") + rng.normal(0, 0.3, n))
    churned = (rng.random(n) < 1 / (1 + np.exp(-z))).astype(int)
    reasons = np.array(["price", "not using it", "competitor", "support", "moving"])
    cancel_reason = np.where(churned == 1, rng.choice(reasons, n), None)
    df = pd.DataFrame({"customer_id": [f"C{100000 + i}" for i in range(n)], "plan": plan, "monthly_fee": fee,
                       "contract": contract, "tenure_months": tenure, "logins_30d": logins_30d,
                       "login_trend": login_trend, "tickets_90d": tickets_90d, "fee_rise": fee_rise,
                       "payment": payment, "age": age, "cancel_reason": cancel_reason, "churned": churned})
    df.loc[rng.choice(n, int(0.06 * n), replace=False), "login_trend"] = np.nan   # new tracking, not yet for everyone
    return df


def make_credit(n=10000, seed=23):
    """Personal loans with a 12-month default label. Planted: debt-to-income,
    utilisation (with a jump above 80%), recent delinquencies (saturating at 2),
    very short employment and a thin credit history raise risk. 'group' is a
    protected attribute (A/B) that the risk formula never uses; but group B are
    mostly recent arrivals with shorter credit histories and lower incomes, so
    their default rate is genuinely higher and an accurate model approves fewer of them."""
    rng = np.random.default_rng(seed)
    group = rng.choice(["A", "B"], n, p=[0.6, 0.4])
    income = np.round(np.exp(rng.normal(np.where(group == "A", 10.75, 10.55), 0.45, n)), -2)
    loan = np.round(np.clip(rng.lognormal(9.1, 0.6, n), 1000, 60000), -2)
    term = rng.choice([12, 24, 36, 60], n, p=[0.15, 0.3, 0.35, 0.2])
    emp_years = np.clip(np.round(rng.gamma(2, 3.5, n), 1), 0, 40)
    history_years = np.round(np.where(group == "A", rng.gamma(3, 3.2, n), rng.gamma(1.6, 2.2, n)), 1)
    utilisation = np.round(np.clip(rng.beta(2, 3, n), 0, 1), 3)
    delinq_2y = rng.poisson(0.25, n)
    existing_debt = np.round(income * np.clip(rng.gamma(2, 0.12, n), 0, 1.5), -2)
    dti = np.round((existing_debt + loan / (term / 12)) / income, 3)
    z = (-3.3 + 2.2 * dti + 0.8 * utilisation + 1.3 * (utilisation > 0.8) + 0.75 * np.minimum(delinq_2y, 2)
         - 0.04 * emp_years + 0.7 * (emp_years < 1) + 0.9 * np.exp(-history_years / 2.5)
         + 0.15 * (term == 60) + rng.normal(0, 0.35, n))
    default = (rng.random(n) < 1 / (1 + np.exp(-z))).astype(int)
    return pd.DataFrame({"income": income, "loan_amount": loan, "term_months": term, "employment_years": emp_years,
                         "credit_history_years": history_years, "utilisation": utilisation, "delinquencies_2y": delinq_2y,
                         "existing_debt": existing_debt, "debt_to_income": dti, "group": group, "default": default})


def make_shoppers(n=4000, seed=5):
    """Customer-level features from a year of orders, generated from four latent
    segments the clustering should recover: loyal high spenders, discount hunters,
    occasional big-ticket buyers and lapsed customers."""
    rng = np.random.default_rng(seed)
    seg = rng.choice(4, n, p=[0.2, 0.35, 0.15, 0.3])
    rec = np.array([(12, 6), (25, 10), (70, 30), (240, 60)])[seg]
    frq = np.array([(26, 6), (14, 4), (3, 1.2), (2, 1)])[seg]
    aov = np.array([(85, 18), (32, 8), (260, 60), (45, 15)])[seg]
    disc = np.array([(0.08, 0.04), (0.45, 0.1), (0.05, 0.04), (0.2, 0.1)])[seg]
    recency = np.clip(np.round(rng.normal(rec[:, 0], rec[:, 1])), 1, 365).astype(int)
    frequency = np.clip(np.round(rng.normal(frq[:, 0], frq[:, 1])), 1, None).astype(int)
    avg_order = np.round(np.clip(rng.normal(aov[:, 0], aov[:, 1]), 5, None), 2)
    discount_share = np.round(np.clip(rng.normal(disc[:, 0], disc[:, 1]), 0, 1), 3)
    categories = np.clip(np.round(rng.normal(np.array([6, 4, 2, 2])[seg], 1.2)), 1, 10).astype(int)
    return pd.DataFrame({"customer_id": [f"S{50000 + i}" for i in range(n)], "recency_days": recency,
                         "orders_12m": frequency, "avg_order_value": avg_order, "spend_12m": np.round(frequency * avg_order, 2),
                         "discount_share": discount_share, "categories": categories, "_segment": seg})


def make_card_tx(n=120000, seed=31, fraud_rate=0.004):
    """Card transactions over 30 days. Fraud is rare and comes in two planted
    patterns: card-not-present bursts, often at night and far from home, and
    in-store purchases well above the cardholder's usual amount. Honest customers
    also travel, shop online at night and make big purchases, so the classes overlap."""
    rng = np.random.default_rng(seed)
    is_fraud = rng.random(n) < fraud_rate
    pattern = np.where(rng.random(n) < 0.6, 1, 2) * is_fraud
    cats = np.array(["grocery", "fuel", "restaurant", "online_retail", "electronics", "travel", "pharmacy"])
    cat = np.where(pattern == 1, rng.choice(cats, n, p=[0.06, 0.04, 0.08, 0.45, 0.22, 0.12, 0.03]),
          np.where(pattern == 2, rng.choice(cats, n, p=[0.1, 0.04, 0.06, 0.08, 0.5, 0.17, 0.05]),
                   rng.choice(cats, n, p=[0.3, 0.12, 0.2, 0.2, 0.05, 0.05, 0.08])))
    usual = np.round(rng.lognormal(3.4, 0.5, n), 2)
    amount = np.round(np.where(pattern == 2, usual * rng.uniform(2.5, 9, n),
                      np.where(pattern == 1, rng.lognormal(3.9, 0.8, n), usual * rng.lognormal(0, 0.6, n))), 2)
    night_p = np.r_[np.full(6, 0.06), np.full(18, 0.64 / 18)]
    day_p = np.r_[np.full(6, 0.01), np.full(18, 0.94 / 18)]
    hour = np.where(pattern == 1, rng.choice(24, n, p=night_p), rng.choice(24, n, p=day_p))
    card_present = np.where(pattern == 1, 0, np.where(pattern == 2, 1, (rng.random(n) < 0.7).astype(int)))
    dist = np.round(np.where(pattern == 1, rng.gamma(2, 120, n), rng.gamma(1.2, 8, n)), 1)
    tx_1h = np.where(pattern == 1, rng.poisson(1.5, n) + 1, rng.poisson(0.3, n) + 1)
    df = pd.DataFrame({"day": rng.integers(0, 30, n), "hour": hour, "amount": amount, "usual_amount": usual,
                       "merchant_category": cat, "card_present": card_present, "km_from_home": dist,
                       "tx_last_hour": tx_1h, "is_fraud": is_fraud.astype(int)})
    honest = df.is_fraud == 0
    big = honest & (rng.random(n) < 0.03)                       # honest big purchases
    df.loc[big, "amount"] = np.round(df.loc[big, "usual_amount"] * rng.uniform(2.5, 10, big.sum()), 2)
    far = honest & (rng.random(n) < 0.03)                       # honest customers travel
    df.loc[far, "km_from_home"] = np.round(rng.gamma(2, 120, far.sum()), 1)
    owl = honest & (df.card_present == 0) & (rng.random(n) < 0.06)   # honest night-time online shopping
    df.loc[owl, "hour"] = rng.integers(0, 6, owl.sum())
    busy = honest & (rng.random(n) < 0.04)                      # several purchases in an hour is normal sometimes
    df.loc[busy, "tx_last_hour"] = rng.poisson(1.5, busy.sum()) + 1
    return df.sort_values(["day", "hour"], ignore_index=True)


def make_baskets(n=3000, seed=3):
    """Supermarket baskets with planted associations: pasta→tomato sauce (strong),
    nappies→beer (weak but high lift), bread+butter (common), and popular items
    that go with everything (milk) and therefore have lift near 1."""
    rng = np.random.default_rng(seed)
    items = ["milk", "bread", "butter", "eggs", "pasta", "tomato sauce", "parmesan", "nappies", "beer", "crisps",
             "apples", "bananas", "coffee", "tea", "biscuits"]
    base = dict(milk=0.45, bread=0.35, butter=0.10, eggs=0.25, pasta=0.15, **{"tomato sauce": 0.05}, parmesan=0.03,
                nappies=0.06, beer=0.12, crisps=0.15, apples=0.2, bananas=0.25, coffee=0.15, tea=0.12, biscuits=0.18)
    out = []
    for _ in range(n):
        b = {i for i in items if rng.random() < base[i]}
        if "pasta" in b and rng.random() < 0.6: b.add("tomato sauce")
        if "pasta" in b and "tomato sauce" in b and rng.random() < 0.35: b.add("parmesan")
        if "bread" in b and rng.random() < 0.3: b.add("butter")
        if "nappies" in b and rng.random() < 0.35: b.add("beer")
        if "beer" in b and rng.random() < 0.3: b.add("crisps")
        if "coffee" in b and rng.random() < 0.25: b.add("biscuits")
        if b:
            out.append(sorted(b))
    return out
