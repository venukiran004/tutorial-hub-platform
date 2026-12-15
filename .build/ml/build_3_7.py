"""Lesson 3.7 — Exploratory Data Analysis for Machine Learning."""
from mk import (CALLOUT, Chain, DATA_BLOCK, DIAGRAM, EX, H2, IQ, N, P, PLOT, Q, TABLE, emit, lesson)

C = Chain()

SPLIT = '''
import numpy as np, pandas as pd
from sklearn.model_selection import train_test_split
df = make_churn()
train, test = train_test_split(df, test_size=0.25, stratify=df.churned, random_state=0)
print(f"{len(train):,} rows to explore; {len(test):,} locked away until the end")
print(train.dtypes.value_counts().to_dict())
print("target rate:", round(train.churned.mean(), 3), "  ids unique:", train.customer_id.is_unique)
'''

UNI = '''
num = train.select_dtypes("number").columns.drop("churned").tolist()
cat = [c for c in train.columns if c not in num + ["churned", "customer_id"]]
summary = pd.DataFrame({"missing": train[num].isna().mean(), "median": train[num].median(),
                        "skew": train[num].skew(), "unique": train[num].nunique()}).round(2)
print(summary.to_string())
print()
print(pd.DataFrame({"levels": train[cat].nunique(), "missing": train[cat].isna().mean().round(3),
                    "most common": train[cat].agg(lambda s: s.value_counts().index[0])}).to_string())
'''

TARGET = '''
def rate_table(col):
    g = train.groupby(col, observed=True).churned
    t = pd.DataFrame({"n": g.size(), "churn rate": g.mean()})
    t["± 2 s.e."] = 2 * np.sqrt(t["churn rate"] * (1 - t["churn rate"]) / t.n)     # how much is noise?
    return t.round(3)

for col in ["plan", "contract", "payment"]:
    print(rate_table(col).to_string(), end="\\n\\n")
train["tenure_band"] = pd.qcut(train.tenure_months, 5)
print(rate_table("tenure_band").to_string())
'''

LEAK = '''
from sklearn.metrics import roc_auc_score
def one_feature_auc(col):
    """How well does this column alone rank churners? Missing counts as its own value."""
    x = train[col]
    if x.dtype.kind in "biuf":
        x = x.fillna(x.median())                     # simple fill; missingness is checked separately below
        auc = roc_auc_score(train.churned, x)
    else:
        auc = roc_auc_score(train.churned, x.fillna("<missing>").map(train.groupby(x.fillna("<missing>")).churned.mean()))
    return max(auc, 1 - auc)                         # direction does not matter for screening

screen = pd.DataFrame({
    "one-feature AUC": {c: one_feature_auc(c) for c in num + cat},
    "churn rate if missing": {c: train.churned[train[c].isna()].mean() for c in num + cat},
    "churn rate if present": {c: train.churned[train[c].notna()].mean() for c in num + cat},
}).round(3).sort_values("one-feature AUC", ascending=False)
print(screen.to_string())
'''

INTER = '''
print(pd.crosstab(train.plan, train.fee_rise, values=train.churned, aggfunc="mean").round(3))
print()
print(pd.crosstab(train.plan, train.fee_rise))
'''

REDUND = '''
from sklearn.feature_selection import mutual_info_classif
corr = train[num].corr(method="spearman")
pairs = corr.where(np.triu(np.ones(corr.shape, bool), 1)).stack().sort_values(key=abs, ascending=False)
print("strongest feature-feature correlations (Spearman):")
print(pairs.head(4).round(3).to_string())
X = train[num].fillna(train[num].median())
mi = pd.Series(mutual_info_classif(X, train.churned, random_state=0), index=num).sort_values(ascending=False)
print()
print("mutual information with churn (nats):")
print(mi.round(4).to_string())
'''

b_split = C.code("Split first, then explore only the training part (executed)", SPLIT)
b_uni = C.code("One column at a time (executed)", UNI)
b_target = C.code("Each feature against the target, with its noise (executed)", TARGET)
b_leak = C.code("Screening for leaks: one feature at a time (executed)", LEAK)
b_inter = C.code("Looking for an interaction (executed)", INTER)
b_red = C.code("Redundancy and non-linear signal (executed)", REDUND)

BARS = '''
out = {"overall": float(train.churned.mean()), "features": {}}
for col, q in (("tenure_months", 5), ("logins_30d", 5), ("tickets_90d", None), ("login_trend", 5)):
    if q:
        b = pd.qcut(train[col], q, duplicates="drop")
        g = train.groupby(b, observed=True).churned.agg(["mean", "size"])
        labels = [f"{iv.left:.2f}–{iv.right:.2f}" if col == "login_trend" else f"{iv.left:.0f}–{iv.right:.0f}" for iv in g.index]
    else:
        g = train.groupby(train[col].clip(upper=3)).churned.agg(["mean", "size"])
        labels = [f"{int(v)}" if v < 3 else "3+" for v in g.index]
    out["features"][col] = [{"label": l, "rate": float(r), "n": int(n)} for l, r, n in zip(labels, g["mean"], g["size"])]
print(json.dumps(out))
'''
bars = C.json(BARS)
ov = bars["overall"]
frames = []
notes = {
    "tenure_months": "**Tenure: churn falls steadily with time as a customer.** The newest fifth churns at {first:.0%}, the longest-standing at {last:.0%}. A smooth, monotonic trend: a linear model will capture it, perhaps on a log scale.",
    "logins_30d": "**Logins in the last 30 days: less use, more churn.** {first:.0%} in the least active fifth against {last:.0%} in the most active. Engagement is one of the strongest signals in most churn data.",
    "tickets_90d": "**Support tickets: churn rises with each ticket**, from {first:.0%} with none to {last:.0%} with three or more. The last bar holds few customers, so its height is the least certain — always read rates with their counts.",
    "login_trend": "**Login trend: falling use predicts churn**, {first:.0%} in the most sharply declining fifth against {last:.0%} in the rising one. This column is 6% missing; the bars use only the rows where it is present.",
}
for col, rows in bars["features"].items():
    bl = [{"x0": i + 0.1, "x1": i + 0.9, "y": r["rate"], "tone": "warn" if r["rate"] > ov else "accent"} for i, r in enumerate(rows)]
    txt = [{"x": i + 0.5, "y": r["rate"] + 0.015, "text": f"n={r['n']}"} for i, r in enumerate(rows)]
    frames.append({"label": col, "bars": bl, "texts": txt,
                   "hlines": [{"y": ov, "tone": "muted", "label": f"overall {ov:.1%}"}],
                   "vars": "  ".join(f"{r['label']}: {r['rate']:.1%}" for r in rows),
                   "note": notes[col].format(first=rows[0]["rate"], last=rows[-1]["rate"])})
ymax = max(r["rate"] for rows in bars["features"].values() for r in rows) * 1.25
trace = PLOT("Churn rate across each numeric feature, binned",
             "Training data only. Each bar is one bin (fifths of the feature, or ticket counts); orange bars are above the overall churn rate.",
             frames, xlim=[0, 5], ylim=[0, ymax], xlabel="bin (lowest to highest)", ylabel="churn rate", hint="Four features")

EXSOL = '''
import numpy as np, pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.metrics import roc_auc_score

def feature_screen(df: pd.DataFrame, target: str, auc_alarm=0.9, gap_alarm=0.3) -> pd.DataFrame:
    """One row per column: missing share, one-feature AUC, and whether missingness itself predicts the target."""
    y = df[target]
    rows = []
    for col in df.columns.drop(target):
        x = df[col]
        miss = x.isna()
        if x.nunique() == len(x):
            rows.append((col, miss.mean(), np.nan, np.nan, "identifier: drop")); continue
        if x.dtype.kind in "biuf":
            score = x.fillna(x.median())
        else:
            key = x.fillna("<missing>")
            score = key.map(y.groupby(key).mean())              # target rate per level (fine for screening only)
        auc = roc_auc_score(y, score); auc = max(auc, 1 - auc)
        gap = abs(y[miss].mean() - y[~miss].mean()) if 0 < miss.mean() < 1 else 0.0
        flag = ("too good: check when it is recorded" if auc > auc_alarm else
                "missingness predicts target" if gap > gap_alarm else "")
        rows.append((col, miss.mean(), auc, gap, flag))
    return (pd.DataFrame(rows, columns=["feature", "missing", "auc", "missing_gap", "flag"])
              .set_index("feature").round(3).sort_values("auc", ascending=False))

df = make_churn()
train, _ = train_test_split(df, test_size=0.25, stratify=df.churned, random_state=0)
report = feature_screen(train, "churned")
print(report.to_string())
flagged = report[report.flag != ""]
assert "cancel_reason" in flagged.index and "customer_id" in flagged.index
print("\\nflagged:", flagged.flag.to_dict())
'''

blocks = [
    H2("01", "why", "EDA with a model in mind"),
    P("**Exploratory analysis for machine learning has a narrower purpose than general EDA**: to decide what goes into the model and how. Every look at the data should end in a decision — drop this column, impute that one, add this feature, use that metric, worry about this leak. The questions are about the *target*: what predicts it, what only seems to, and what will not exist when the model is used."),
    DIAGRAM("steps", "An EDA checklist for a supervised problem",
            "Each step ends in a modelling decision. The order matters: the split comes first, so nothing learned here leaks from the test set.",
            items=[{"label": "Split", "desc": "lock the test set away first"}, {"label": "Structure", "desc": "rows, types, target rate, ids"},
                   {"label": "Columns", "desc": "missing, skew, cardinality"}, {"label": "Against the target", "desc": "rates with their noise"},
                   {"label": "Leaks", "desc": "too good to be true?"}, {"label": "Interactions", "desc": "does one feature change another's effect?"},
                   {"label": "Redundancy", "desc": "correlated features, non-linear signal"}, {"label": "Decisions", "desc": "a written list for the pipeline"}]),
    DATA_BLOCK("make_churn", what="the churn data"),
    H2("02", "structure", "Split first, then look"),
    b_split,
    CALLOUT("trap", "EDA on the full dataset is a quiet leak",
            "Every choice made after looking at the test rows — which features to keep, where to put bin edges, which interaction to add — fits the model a little to the test set, and the final score becomes optimistic. Split first and explore only the training data. The test set is for one honest measurement at the end."),
    b_uni,
    P("**Decisions from this table**: `login_trend` is 6% missing, so it needs imputation (and perhaps a missing-indicator); `tenure_months` and `tickets_90d` are right-skewed, worth logging or capping for a linear model; `fee_rise` has two values and is really a flag. `cancel_reason` is mostly missing — which, as the next sections show, is the most important fact on this page. `customer_id` is unique per row: an identifier, never a feature."),
    H2("03", "target", "Each feature against the target"),
    b_target,
    P("**A rate without its noise is not evidence.** Monthly contracts churn at 28%, annual at 12%: a gap many times the ±2 standard errors, so real. PayPal customers churn at 17% against 24% on card — also outside the noise, though smaller. The three plans sit between 21% and 23%, within their noise: on its own, plan tells us almost nothing. Tenure bands fall steadily from 31% to 10%: a monotonic effect a linear model can use."),
    trace,
    H2("04", "leaks", "Hunting for leaks"),
    P("**A leak is a column that will not be available, or will not mean the same thing, at prediction time.** The quickest screen is to ask how well each column *alone* ranks the target. Genuine single features rarely reach an AUC above 0.8; a column that reaches 0.95 or more is usually telling you the answer."),
    b_leak,
    P("**`cancel_reason` ranks churners almost perfectly, and its missingness is the reason**: it is filled in only when a customer cancels, so 'present' means 'churned'. It is recorded *after* the outcome and must be dropped. Notice the screen caught it twice — through the AUC and through the gap between churn rates when missing and present. `login_trend`'s missingness, by contrast, does not change the churn rate at all (22.1% against 22.3%): an ordinary gap to impute."),
    CALLOUT("insight", "Questions to ask of every suspiciously good column",
            "When is this value recorded, and by whom? Would it exist for a customer we are scoring today? Is it derived from the target, or from an action taken because of it (a retention call, a refund)? Is it an ID or a timestamp that sorts with the outcome? If the answer to any is unclear, treat the column as a leak until proven otherwise."),
    H2("05", "interactions", "Interactions and redundancy"),
    b_inter,
    P("**The effect of a fee rise depends on the plan**: basic-plan customers with a fee rise churn at 33.9% against 18.8% without one, while on standard the rise adds about three points and on premium none at all. The plan that looked irrelevant on its own matters through this interaction. A linear model adds effects; it cannot express 'a fee rise matters *mostly on basic*' unless that product is given to it as a feature. The second table shows each cell has enough customers for the rates to be trusted. Lesson 12.2 adds exactly this feature and confirms it under cross-validation."),
    b_red,
    P("**No pair of features is strongly correlated**, so redundancy is not a concern here; with highly correlated pairs, linear-model coefficients become unstable and importance is split between them. **Mutual information** measures any dependence, not just linear: here it agrees with the rate tables, ranking logins and tenure highest. But it gives `fee_rise` a score of zero, although a fee rise raises basic-plan churn by 15 points: averaged over all plans the effect nearly cancels out. One-feature screens, MI included, cannot see interactions, so they are cross-checks rather than selection rules."),
    H2("06", "decisions", "From exploration to a pipeline"),
    TABLE(["Finding", "Decision"],
          [["`customer_id` unique per row", "Drop: an identifier"],
           ["`cancel_reason` present only for churners", "Drop: recorded after the outcome (leak)"],
           ["`login_trend` 6% missing, small rate gap", "Median-impute with a missing indicator, inside the pipeline"],
           ["`tickets_90d` skewed", "Leave for trees; consider capping or log for linear models"],
           ["Fee rise matters mostly on the basic plan", "Add a basic × fee_rise feature; verify with cross-validation"],
           ["Churn rate 22%, positives matter most", "Report ROC-AUC and PR-AUC; choose the threshold from costs"],
           ["Contract and engagement effects strong and monotonic", "Start with a regularised logistic regression as the baseline"]],
          caption="The output of EDA for ML is this list. Every row becomes a step in the pipeline or a choice in the evaluation, so nothing is decided by eye inside the model code."),
    EX("Write a reusable feature screen", "core", 25,
       ["Write `feature_screen(df, target)` that reports, for every column: the share missing, the AUC of the column alone, and the gap in target rate between missing and present rows; flag identifiers, columns with an AUC above 0.9, and columns whose missingness shifts the target rate by more than 30 points. Run it on the churn training data and check that it flags `cancel_reason` and `customer_id`."],
       ["Handle numeric and categorical columns", "Treat a column with one distinct value per row as an identifier",
        "Report AUC regardless of direction (max of AUC and 1 − AUC)", "Return a table sorted by AUC with a flag column"],
       "For a categorical column, score each row by its level's target rate; this overfits slightly, which is acceptable for a screen but never for a model.",
       C.solution("feature_screen.py", EXSOL, [
           P("**The screen is cheap and catches the most expensive mistakes**: an identifier and a post-outcome column, before any model is trained. Run it on every new dataset."),
           P("**It is deliberately crude.** Scoring categories by their own target rate is a form of target encoding without cross-fitting, so high-cardinality columns will look better than they are; the flag says *look at this*, not *this is a leak*. The decision still needs the question: when is this value recorded?"),
       ])),
    CALLOUT("scenario", "A leak found by EDA, not by the model",
            "Picture a hospital readmission model in which a column `discharge_status` ranks patients almost perfectly. EDA shows one value, 'transferred to hospice', almost never readmits — and the records show the column is finalised days after discharge, so at prediction time it is usually blank. Kept, it gives a superb offline score and a disappointing live one; dropped, the offline score falls to what the model can really do. The one-feature screen and the question *when is this recorded?* find it in minutes, before any model is trained."),
]

L = lesson(
    "3.7",
    lede="**EDA for machine learning is exploration with a purpose: every look at the data ends in a modelling decision.** On the churn data, this lesson splits first, profiles each column, reads each feature against the target with its noise, screens for leaks one column at a time, finds an interaction a linear model would miss, checks redundancy, and ends with the written list of decisions that becomes the pipeline.",
    objectives=[
        "Explain why EDA for a model is done on the training split only",
        "Profile columns for missingness, skew, cardinality and identifiers, and turn each finding into a decision",
        "Read feature–target relationships as rates with their uncertainty",
        "Screen for leaks with one-feature AUCs and missingness gaps, and question suspicious columns",
        "Find interactions and redundancy, and record decisions for the pipeline",
    ],
    prerequisites=["1.6", "3.3", "3.4"],
    blocks=blocks,
    takeaways=[
        "**Split before exploring**; EDA on the test rows biases the final score.",
        "**Every finding should end in a decision** for the pipeline or the evaluation.",
        "**Read rates with their standard errors** and counts; small groups mislead.",
        "**One-feature AUCs above about 0.9 are suspects**, not discoveries.",
        "**Missingness can itself be the leak**: compare target rates when missing and present.",
        "**Ask when each column is recorded**; anything recorded after the outcome must go.",
        "**Look for interactions** a linear model cannot express, then verify them by cross-validation.",
        "**Correlation and mutual information are cross-checks** that miss interactions, not automatic selection rules.",
    ],
    quiz=[
        Q("Why is EDA for a model done on the training split only?",
          ["The test split is usually far too small to be explored properly", "Choices made after seeing test rows bias the final score",
           "Pandas cannot profile two separate data frames at the same time", "The training split always has far fewer missing values in it"], 1,
          "Feature choices, bin edges and interactions picked after looking at the test set fit the model to it slightly, so the 'held-out' score is optimistic."),
        Q("A column has a one-feature AUC of 0.99. What is the right first reaction?",
          ["Keep it: it is clearly the strongest feature available to the model", "Ask when it is recorded and whether it exists at prediction",
           "Drop every other feature and keep this single one on its own", "Rescale it, since very high AUCs come from unscaled features"], 1,
          "Genuine single features rarely rank the target that well. The usual explanation is that the column is recorded after, or because of, the outcome."),
        Q("Basic-plan customers with a fee rise churn far more; other plans barely react. What does this suggest?",
          ["Dropping the fee_rise column from the model entirely", "An interaction feature, plan basic × fee_rise",
           "Scaling the fee_rise column before fitting the model", "Removing all basic-plan customers from the training data"], 1,
          "The effect of one feature depends on another. A linear model can only express that if the product is added as a feature; trees can find it themselves."),
        Q("Monthly contracts churn at 28% (± 2%), annual at 12% (± 2%). Basic and standard plans differ by 2 points (± 2). Which is evidence?",
          ["Both of the differences are evidence of real effects", "The contract difference; the plan one is within noise",
           "The plan difference, since it is the smaller and safer one", "Neither, because rates like these cannot be compared at all"], 1,
          "A difference far larger than its standard errors is unlikely to be noise; a 2-point difference with ±3 uncertainty could easily be."),
    ],
    interview=[
        IQ("core", "You receive a new tabular dataset for a classification problem. What do you do before modelling?",
           "Split off a test set first. Then check structure (rows, types, target rate, identifiers), each column's missingness, range and cardinality, and each feature against the target as rates with uncertainty. I screen for leaks with one-feature AUCs and missingness gaps and ask when each suspicious column is recorded. I look for interactions and redundancy, and I finish with a written list of decisions — drops, imputations, new features, the metric — that becomes the pipeline.",
           "Splitting first and ending with decisions are what distinguish ML-focused EDA."),
        IQ("core", "How do you detect target leakage?",
           "Suspiciously strong single features, especially with AUC near 1; missingness that predicts the target; columns whose meaning depends on the outcome, like a cancellation reason or a refund flag; timestamps or IDs that sort with the outcome; and a large gap between offline and live performance. For each suspect I ask when and by whom the value is recorded, and whether it would exist at prediction time.",
           "Naming 'when is it recorded' as the deciding question is the key."),
        IQ("advanced", "Mutual information ranks a feature highly, but it adds nothing in cross-validation. How can that be?",
           "Mutual information measures dependence with the target on its own; the feature may be redundant with others already in the model, so its information is already used. MI estimates are also noisy on small samples. The cross-validated contribution in context is the more relevant test for selection.",
           "Distinguishing marginal dependence from incremental value is the insight."),
    ],
)

emit(L, "courses/ml/lessons/03_features/3.7.js", "Exploratory Data Analysis for Machine Learning")
