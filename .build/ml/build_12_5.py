"""Lesson 12.5 — Project: Card Fraud, Rare Events and a Review Queue."""
from mk import (CALLOUT, Chain, DATA_BLOCK, EX, H2, IQ, P, PLOT, Q, S, TABLE, UL, emit, lesson)

C = Chain()

LOAD = '''
import numpy as np, pandas as pd
tx = make_card_tx()
print(tx.shape, f"fraud rate {tx.is_fraud.mean():.4f}   frauds {tx.is_fraud.sum()}")
print(tx.groupby("is_fraud")[["amount", "km_from_home", "tx_last_hour", "card_present"]].median().round(1).to_string())
'''

SPLIT = '''
def features(d):
    return pd.DataFrame({
        "log_amount": np.log1p(d.amount),
        "amount_vs_usual": d.amount / d.usual_amount,           # this cardholder's normal spend, not everyone's
        "night": d.hour.between(0, 5).astype(int),
        "card_present": d.card_present,
        "log_km": np.log1p(d.km_from_home),
        "tx_last_hour": d.tx_last_hour,
        "merchant_category": d.merchant_category.astype("category")})

train, test = tx[tx.day < 22], tx[tx.day >= 22]                 # three weeks to learn, the last eight days to test
X_tr, y_tr, X_te, y_te = features(train), train.is_fraud, features(test), test.is_fraud
print(f"train {len(train):,} transactions, {y_tr.sum()} frauds   test {len(test):,}, {y_te.sum()} frauds")
'''

MODELS = '''
from sklearn.metrics import average_precision_score, roc_auc_score
from sklearn.ensemble import IsolationForest
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.compose import make_column_transformer
from sklearn.preprocessing import OneHotEncoder, StandardScaler
import lightgbm as lgb

num = ["log_amount", "amount_vs_usual", "night", "card_present", "log_km", "tx_last_hour"]
pre = make_column_transformer((StandardScaler(), num), (OneHotEncoder(handle_unknown="ignore"), ["merchant_category"]))

def caught_with_queue(score, per_day=25):
    """Analysts review the top `per_day` alerts each day; how many frauds do they see?"""
    day, caught = test.day.values, 0
    for dd in np.unique(day):
        m = day == dd
        caught += y_te.values[m][np.argsort(-score[m])[:per_day]].sum()
    return int(caught)

scores = {
    "isolation forest (no labels)": -IsolationForest(n_estimators=300, random_state=0).fit(X_tr[num]).score_samples(X_te[num]),
    "logistic": make_pipeline(pre, LogisticRegression(max_iter=3000)).fit(X_tr, y_tr).predict_proba(X_te)[:, 1],
    "logistic, class_weight=balanced": make_pipeline(pre, LogisticRegression(max_iter=3000, class_weight="balanced"))
                                         .fit(X_tr, y_tr).predict_proba(X_te)[:, 1],
    "lightgbm": lgb.LGBMClassifier(n_estimators=400, learning_rate=0.05, num_leaves=15, min_child_samples=20,
                                   verbose=-1, random_state=0).fit(X_tr, y_tr).predict_proba(X_te)[:, 1]}
for name, s in scores.items():
    print(f"{name:32s} ROC-AUC {roc_auc_score(y_te, s):.3f}   PR-AUC {average_precision_score(y_te, s):.3f}   "
          f"caught {caught_with_queue(s)}/{y_te.sum()} with 25 reviews a day")
'''

RESAMPLE = '''
from imblearn.over_sampling import SMOTE
Xs, Xt = pre.fit_transform(X_tr), pre.transform(X_te)
gbm = dict(n_estimators=400, learning_rate=0.05, num_leaves=15, verbose=-1, random_state=0)
Xr, yr = SMOTE(random_state=0).fit_resample(Xs, y_tr)
variants = {"lightgbm": lgb.LGBMClassifier(**gbm).fit(Xs, y_tr),
            "lightgbm + SMOTE": lgb.LGBMClassifier(**gbm).fit(Xr, yr),
            "lightgbm, scale_pos_weight=50": lgb.LGBMClassifier(**gbm, scale_pos_weight=50).fit(Xs, y_tr)}
for name, m in variants.items():
    s = m.predict_proba(Xt)[:, 1]
    print(f"{name:30s} PR-AUC {average_precision_score(y_te, s):.3f}   caught {caught_with_queue(s)}   "
          f"average predicted fraud probability {s.mean():.4f} (actual rate {y_te.mean():.4f})")
'''

MISSED = '''
s = scores["lightgbm"]
flag = np.zeros(len(test), bool)
for dd in np.unique(test.day):
    idx = np.where(test.day.values == dd)[0]
    flag[idx[np.argsort(-s[idx])[:25]]] = True
fraud = test[y_te.values == 1].assign(flagged=flag[y_te.values == 1])
print(fraud.groupby("flagged")[["amount", "km_from_home", "tx_last_hour", "card_present"]].median().round(1).to_string())
print(f"£ of fraud caught: {fraud.amount[fraud.flagged].sum():,.0f} of {fraud.amount.sum():,.0f}")
'''

b_load = C.code("120,000 transactions, 483 frauds (executed)", LOAD)
b_split = C.code("Features a fraud analyst would recognise, and a split by time (executed)", SPLIT)
b_models = C.code("Four scorers, judged by the review queue (executed)", MODELS)
b_res = C.code("Resampling and weighting on the encoded features: what they change (executed)", RESAMPLE)
b_miss = C.code("What the queue misses (executed)", MISSED)

CURVE = '''
ks = [1, 2, 3, 5, 8, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 125, 150, 200]
out = {"ks": ks, "total": int(y_te.sum()), "frauds_per_day": float(y_te.sum() / test.day.nunique())}
for name in ("lightgbm", "logistic", "isolation forest (no labels)"):
    out[name] = [caught_with_queue(scores[name], k) for k in ks]
print(json.dumps(out))
'''
cv = C.json(CURVE)
tot = cv["total"]
ks = cv["ks"]
ser = [S([[k, c] for k, c in zip(ks, cv["lightgbm"])], "accent", label="LightGBM"),
       S([[k, c] for k, c in zip(ks, cv["logistic"])], "good", label="logistic"),
       S([[k, c] for k, c in zip(ks, cv["isolation forest (no labels)"])], "violet", label="isolation forest")]
frames = []
for k, note in ((5, "**5 reviews a day: the queue is tiny, so only the most obvious frauds are seen.** LightGBM's top five each day contain {g} frauds over the eight test days, so precision is high ({gp:.0%}), but most fraud is missed."),
                (25, "**25 reviews a day, the team's actual capacity.** LightGBM's queue catches {g} of {t} frauds; logistic regression's {l}; the unsupervised isolation forest {i}. Same analysts, same hours: the model alone changes how much fraud they see."),
                (60, "**60 reviews a day.** LightGBM now catches {g}. The curve is flattening: each extra analyst-hour finds less fraud than the last, because the remaining frauds look like honest transactions."),
                (150, "**150 reviews a day: {g} of {t} caught.** The last frauds are nearly indistinguishable from honest behaviour in these features. Reaching them needs new information — device, merchant history, the cardholder's own travel — rather than a bigger queue.")):
    i = ks.index(k)
    g, l, iso = cv["lightgbm"][i], cv["logistic"][i], cv["isolation forest (no labels)"][i]
    frames.append({"label": f"{k} a day", "series": ser, "vlines": [{"x": k, "tone": "warn", "label": f"{k}/day"}],
                   "points": [{"x": k, "y": g, "tone": "accent", "r": 5}, {"x": k, "y": l, "tone": "good", "r": 4}, {"x": k, "y": iso, "tone": "violet", "r": 4}],
                   "vars": f"frauds caught: LightGBM {g}   logistic {l}   isolation forest {iso}   (of {tot})",
                   "note": note.format(g=g, l=l, i=iso, t=tot, gp=g / (k * 8))})
trace = PLOT("How many frauds the review queue catches, by queue size",
             "Test period: 8 days, 32,062 transactions, 139 frauds. Each day the analysts review that day's highest-scoring transactions.",
             frames, xlim=[0, 205], ylim=[0, round(tot * 1.45)], xlabel="reviews per day", ylabel="frauds caught in 8 days", hint="Four steps")

EXSOL = '''
import numpy as np, pandas as pd
import lightgbm as lgb

tx = make_card_tx()
def features(d):
    return pd.DataFrame({"log_amount": np.log1p(d.amount), "amount_vs_usual": d.amount / d.usual_amount,
                         "night": d.hour.between(0, 5).astype(int), "card_present": d.card_present,
                         "log_km": np.log1p(d.km_from_home), "tx_last_hour": d.tx_last_hour,
                         "merchant_category": d.merchant_category.astype("category")})
train, test = tx[tx.day < 22], tx[tx.day >= 22]
m = lgb.LGBMClassifier(n_estimators=400, learning_rate=0.05, num_leaves=15, verbose=-1, random_state=0)
p = m.fit(features(train), train.is_fraud).predict_proba(features(test))[:, 1]

REVIEW_COST = 4.0                                   # £ per alert reviewed
def value(per_day):
    caught_amount, n = 0.0, 0
    for dd in np.unique(test.day):
        idx = np.where(test.day.values == dd)[0]
        top = idx[np.argsort(-p[idx])[:per_day]]
        caught_amount += test.amount.values[top][test.is_fraud.values[top] == 1].sum()
        n += len(top)
    return caught_amount - REVIEW_COST * n

for k in (10, 25, 50, 100, 200):
    print(f"{k:>4} reviews/day   net £{value(k):>8,.0f}")
best = max(range(5, 301, 5), key=value)
print(f"best queue size: {best} a day, net £{value(best):,.0f}")

# amount-weighted ranking: expected loss = P(fraud) × amount
p_amount = p * test.amount.values
def value_by(score, per_day):
    tot = 0.0
    for dd in np.unique(test.day):
        idx = np.where(test.day.values == dd)[0]
        top = idx[np.argsort(-score[idx])[:per_day]]
        tot += test.amount.values[top][test.is_fraud.values[top] == 1].sum() - REVIEW_COST * len(top)
    return tot
print(f"25 a day, ranked by probability:   net £{value_by(p, 25):,.0f}")
print(f"25 a day, ranked by expected loss: net £{value_by(p_amount, 25):,.0f}")
'''

blocks = [
    H2("01", "brief", "The brief"),
    P("**A card issuer's fraud team can review 25 transactions a day.** A model scores every transaction; the 25 highest each day go to an analyst, who calls the cardholder. The question is not 'what is the model's accuracy?' — a model that calls nothing fraud is 99.6% accurate — but **how much fraud the analysts see, given the time they have**. That single sentence decides the metric, the threshold and the comparison."),
    DATA_BLOCK("make_card_tx", what="the card transactions"),
    b_load,
    P("Frauds are 0.4% of transactions. The medians already show the two planted patterns pulling apart from honest behaviour — fraudulent transactions are larger, further from home, more often card-not-present and in bursts — but each of these also happens honestly every day: people travel, shop online at night and buy televisions."),
    H2("02", "frame", "Features and a split that respect time"),
    b_split,
    P("**`amount_vs_usual` compares each transaction with that cardholder's own normal spend**, which is how an analyst thinks: £400 is ordinary for one customer and alarming for another. The split is by day: three weeks to learn, the last eight days to test. Fraud patterns change, and a random split would let the model learn this week's fraud ring from transactions after the ones it is tested on."),
    CALLOUT("trap", "Accuracy and ROC-AUC on rare events",
            "With 0.4% positives, accuracy rewards doing nothing, and ROC-AUC is dominated by the 99.6% of honest transactions: a model can rank fraud above *most* honest transactions (high ROC-AUC) and still bury it among thousands of honest ones with similar scores. Use **precision–recall AUC**, and better still the metric of the actual workflow: frauds found within the review capacity."),
    H2("03", "compare", "Four scorers, one queue"),
    b_models,
    P("**Every model has a ROC-AUC above 0.92, and they are very different in practice.** With 25 reviews a day over eight days, LightGBM puts 82 of the 139 frauds in front of an analyst; logistic regression 60; the unsupervised isolation forest 29. PR-AUC tracks the queue result; ROC-AUC does not — it even ranks the balanced logistic model (0.965) above the plain one (0.940), which catches nearly twice as many frauds. LightGBM wins because fraud here is a matter of *combinations* — far from home *and* card-not-present *and* at night — which trees capture directly."),
    CALLOUT("insight", "Unsupervised detection is a fallback, not a rival",
            "The isolation forest uses no labels: it flags what is unusual. That catches some fraud, but also every honest traveller and big spender, because unusual is not the same as fraudulent. When labels exist, even a few hundred of them, a supervised model is far better. Anomaly detection earns its place for new fraud types that no label describes yet."),
    b_res,
    P("**Neither SMOTE nor class weighting helps the queue here.** SMOTE nudges PR-AUC from 0.475 to 0.483 but the queue catches fewer frauds (78 against 85); weighting lowers both. And both inflate the predicted probabilities: the plain model averages 0.36% against a true 0.43%, SMOTE 1.75% and weighting 1.22%. (This plain LightGBM is refitted on the one-hot encoded matrix, which is why it catches 85 rather than 82.) Rebalancing changes what the model's scores *mean* far more than which transactions it ranks highest. If the output is a ranked queue, it buys little; if the probabilities are used as probabilities (expected loss, for example), it does harm unless recalibrated. Even plain `class_weight='balanced'` cut the logistic model's PR-AUC from 0.307 to 0.151 above."),
    trace,
    b_miss,
    P("**The queue finds the far-from-home, card-not-present bursts and misses the in-store frauds**: card present, close to home, a single purchase well above the cardholder's usual spend — which honest customers also make when they buy a television. Those missed frauds are *larger* (median £123 against £79), so the queue catches only £8,821 of £16,627, about 53% of the money. Ranking by **expected loss**, probability × amount, pushes large uncertain transactions up the queue; the exercise tests whether that pays."),
    H2("04", "deploy", "Running it"),
    TABLE(["Concern", "What to do"],
          [["Feedback delay", "Fraud labels arrive days or weeks later (chargebacks); evaluate on matured periods only"],
           ["Adversaries adapt", "Retrain often, monitor the score distribution and the share of caught fraud each week"],
           ["Selection bias", "Only reviewed transactions get confirmed labels; review a small random sample too, so the model learns from what it did not flag"],
           ["Latency", "Scoring happens while the card is at the till; features must be computable in milliseconds"],
           ["Explanations", "Analysts need the top reasons for each alert to make the call quickly"]],
          caption="Fraud detection is a system around a model. Most production failures come from this table, not from the algorithm."),
    EX("Size the queue by money, and rank by expected loss", "advanced", 30,
       ["Each review costs £4 of analyst time. Find the queue size (reviews per day) that maximises fraud amount caught minus review cost on the test period. Then compare ranking by fraud probability with ranking by expected loss, P(fraud) × amount, at 25 reviews a day."],
       ["Fit LightGBM on the first 22 days with the lesson's features", "For each queue size, take each day's top transactions and sum caught fraud amounts minus £4 per review",
        "Search queue sizes from 5 to 300 in steps of 5", "Compare the two rankings at 25 reviews a day"],
       "Expected loss is just `p * amount`; reuse the same per-day top-k loop for both scores.",
       C.solution("fraud_queue.py", EXSOL, [
           P("**The net value rises from £4,153 at 10 reviews a day to a peak of £11,060 at 60, then falls** (£9,346 at 200): beyond that point each extra review costs more than the fraud it finds. The current 25 a day earns £8,021, so the analysis is a staffing recommendation with a number attached — though it was found on the test period, so confirm it on the next month before hiring."),
           P("**Ranking by expected loss raises the net value at 25 reviews a day from £8,021 to £9,699**, because it trades some small frauds for the large in-store ones the probability ranking missed. Whether that is acceptable is a policy question — small frauds still hurt customers — but the trade-off is now explicit."),
           P("**Both analyses need calibrated probabilities** for the expected-loss ranking to be meaningful, which is one more reason not to resample the training data."),
       ])),
    CALLOUT("scenario", "What a reviewer looks for in a fraud project",
            "**A metric tied to the workflow** — frauds or money caught within capacity — with PR-AUC as the summary, not accuracy. **A time-based split.** **Rebalancing treated with suspicion** and checked against calibration. **A view of what is missed.** **A plan for delayed labels, selection bias and adaptation**, because those, more than the model, decide whether the system still works in three months."),
]

L = lesson(
    "12.5",
    lede="**A fraud team that can review 25 transactions a day, and a model that decides which 25.** With 0.4% of transactions fraudulent, accuracy is meaningless and ROC-AUC flatters every model; what matters is how much fraud reaches an analyst. This project compares supervised and unsupervised scorers by that measure, tests what resampling really does, and turns the queue into a money decision.",
    objectives=[
        "Choose evaluation for a rare-event problem from the business workflow, not from a default metric",
        "Build behavioural features and validate with a time-based split",
        "Compare supervised and unsupervised detectors by precision–recall and by catch within capacity",
        "Measure what SMOTE and class weights change in ranking and in calibration",
        "Size a review queue and choose a ranking by expected money caught",
    ],
    prerequisites=["2.2", "2.3", "6.4", "8.2", "9.5"],
    blocks=blocks,
    takeaways=[
        "**Start from capacity**: the metric is fraud caught within the reviews available.",
        "**Accuracy is useless and ROC-AUC flatters at 0.4% positives**; use PR-AUC and the queue metric.",
        "**Compare features with the customer's own history** (amount vs usual), as an analyst would.",
        "**Split by time**: fraud patterns change, and labels arrive late.",
        "**Supervised beats unsupervised when labels exist**; anomaly detection covers new, unlabelled patterns.",
        "**Resampling rarely improves ranking and always distorts probabilities**; recalibrate or avoid it.",
        "**Rank by expected loss when money matters**, and size the queue where an extra review stops paying.",
        "**Plan for delayed labels, selection bias and adaptive adversaries.**",
    ],
    quiz=[
        Q("A model labels every transaction honest. What is its accuracy on this data?",
          ["About 50%, since it ignores both of the classes", "About 99.6%, the share of honest transactions",
           "About 0.4%, the share of fraudulent transactions", "It cannot be computed without any positives"], 1,
          "With 0.4% fraud, predicting 'honest' is right 99.6% of the time while catching nothing — which is why accuracy is not used for rare events."),
        Q("All four scorers have ROC-AUC above 0.92, yet catch 29 to 82 frauds. Why does ROC-AUC barely separate them?",
          ["ROC-AUC is only ever computed on the training data", "It is dominated by the huge number of honest transactions",
           "ROC-AUC needs a probability threshold to be chosen first", "The isolation forest returns no probabilities at all, only scores"], 1,
          "ROC-AUC averages over all honest transactions; ranking fraud above most of them is easy. What matters is the top of the ranking, which PR-AUC and the queue metric measure."),
        Q("SMOTE left PR-AUC unchanged but raised the average predicted probability several-fold. What follows?",
          ["SMOTE should now be applied to every fraud dataset by default", "Probabilities need recalibration before use as risks",
           "The model has started to badly overfit the synthetic frauds", "The minority class has now become the majority class in the test"], 1,
          "Oversampling changes the class balance the model learns from, so its probabilities no longer match the real 0.4% rate. A ranking is unaffected; expected-loss calculations are not."),
        Q("Why might ranking by P(fraud) × amount be preferred to ranking by P(fraud)?",
          ["It always catches a larger number of individual frauds overall", "It puts the largest expected losses in front of analysts",
           "It removes the need for a human review team of analysts at all", "It makes the model's measured ROC-AUC considerably higher"], 1,
          "With fixed capacity, reviewing the transactions with the largest expected loss maximises money caught, even if it means fewer, larger frauds."),
    ],
    interview=[
        IQ("core", "How do you evaluate a fraud model?",
           "From the workflow: if analysts review a fixed number of alerts a day, I measure frauds — and money — caught within that capacity, on a time-based test set. As summary metrics, precision–recall AUC rather than ROC-AUC or accuracy. I also look at what is missed, and at calibration if the scores feed expected-loss decisions.",
           "Tying the metric to review capacity is the answer interviewers want to hear."),
        IQ("core", "Would you use SMOTE for fraud detection?",
           "Not by default. Resampling rarely improves the ranking that matters for a review queue, and it distorts the probabilities, so they need recalibrating before use. I would first try a model that handles imbalance well, such as gradient boosting with the true class balance, compare PR-AUC and queue catch on a time-based split, and only keep resampling or weighting if it clearly helps — then recalibrate.",
           "Mentioning the calibration cost of resampling shows real understanding."),
        IQ("advanced", "Your fraud model's performance drops a month after launch. What could cause it?",
           "Fraudsters adapting to the model; seasonal shifts in honest behaviour; a change in a feature's source; and label delay — recent fraud may simply not be confirmed yet, so the drop could be an artefact. There is also selection bias: if only flagged transactions are investigated, the labels the model learns from are increasingly the ones it already catches. I would check mature periods only, compare feature distributions, review a random sample of unflagged transactions, and retrain on recent data.",
           "Label delay and feedback-loop selection bias are the two points that separate experienced answers."),
    ],
)

emit(L, "courses/ml/lessons/12_projects/12.5.js", "Project: Card Fraud, Rare Events and a Review Queue")
