"""Lesson 12.2 — Project: Customer Churn, from Brief to Decision."""
from mk import (CALLOUT, Chain, DATA_BLOCK, EX, H2, IQ, P, PLOT, Q, S, TABLE, UL, emit, lesson)

C = Chain()

LOAD = '''
df = make_churn()
print(df.shape, f"churn rate {df.churned.mean():.3f}")
print("missing share:", df.isna().mean().round(3)[lambda s: s > 0].to_dict())
print(df.head(3).to_string())
'''

LEAK = '''
# churn rate split by whether cancel_reason is filled in
print(df.groupby(df.cancel_reason.notna()).churned.agg(["mean", "size"]))
'''

SETUP = '''
import numpy as np, pandas as pd
from sklearn.model_selection import train_test_split, StratifiedKFold, cross_validate
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.dummy import DummyClassifier

y = df.pop("churned")
X = df.drop(columns=["customer_id", "cancel_reason"])          # an id is not a feature; the reason is a leak
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)

num = ["monthly_fee", "tenure_months", "logins_30d", "login_trend", "tickets_90d", "fee_rise", "age"]
cat = ["plan", "contract", "payment"]
pre = ColumnTransformer([
    ("num", make_pipeline(SimpleImputer(strategy="median", add_indicator=True), StandardScaler()), num),
    ("cat", OneHotEncoder(handle_unknown="ignore"), cat)])

models = {
    "always 'stays'": DummyClassifier(strategy="prior"),
    "logistic": LogisticRegression(max_iter=2000),
    "random forest": RandomForestClassifier(400, min_samples_leaf=5, n_jobs=1, random_state=0),
    "gradient boosting": HistGradientBoostingClassifier(learning_rate=0.05, max_iter=300, random_state=0),
    "boosting, regularised": HistGradientBoostingClassifier(learning_rate=0.03, max_iter=400, max_leaf_nodes=8,
                                                            min_samples_leaf=60, l2_regularization=1.0, random_state=0)}
cv = StratifiedKFold(5, shuffle=True, random_state=0)
for name, m in models.items():
    r = cross_validate(make_pipeline(pre, m), X_tr, y_tr, cv=cv,
                       scoring=["roc_auc", "average_precision", "neg_log_loss"])
    print(f"{name:22s} ROC-AUC {r['test_roc_auc'].mean():.3f} ± {r['test_roc_auc'].std():.3f}"
          f"   PR-AUC {r['test_average_precision'].mean():.3f}   log-loss {-r['test_neg_log_loss'].mean():.3f}")
'''

CROSS = '''
# churn rate by plan and by whether the customer's fee just went up
print(pd.crosstab(X_tr.plan, X_tr.fee_rise, values=y_tr, aggfunc="mean").round(3))
'''

INTER = '''
def add_features(X):
    return X.assign(basic_fee_rise=((X.plan == "basic") & (X.fee_rise == 1)).astype(int))

pre2 = ColumnTransformer([
    ("num", make_pipeline(SimpleImputer(strategy="median", add_indicator=True), StandardScaler()),
     num + ["basic_fee_rise"]),
    ("cat", OneHotEncoder(handle_unknown="ignore"), cat)])
X2_tr, X2_te = add_features(X_tr), add_features(X_te)
r = cross_validate(make_pipeline(pre2, LogisticRegression(max_iter=2000)), X2_tr, y_tr, cv=cv,
                   scoring=["roc_auc", "average_precision"])
print(f"logistic + interaction  ROC-AUC {r['test_roc_auc'].mean():.3f}   PR-AUC {r['test_average_precision'].mean():.3f}")
'''

TEST = '''
from sklearn.metrics import roc_auc_score, average_precision_score
final = make_pipeline(pre2, LogisticRegression(max_iter=2000)).fit(X2_tr, y_tr)
p = final.predict_proba(X2_te)[:, 1]
print(f"test ROC-AUC {roc_auc_score(y_te, p):.3f}   PR-AUC {average_precision_score(y_te, p):.3f}   "
      f"churners {y_te.sum()} of {len(y_te)}")

OFFER, SAVE_RATE, VALUE = 20, 0.35, 180      # £ per offer; share of contacted churners who stay; £ value of one who stays
def profit(t):
    contact = p >= t
    tp = int((contact & (y_te == 1)).sum())
    return tp * SAVE_RATE * VALUE - contact.sum() * OFFER, int(contact.sum()), tp

rows = [(t, *profit(t)) for t in (0.1, 0.2, 0.25, 0.3, 0.35, 0.4, 0.5, 0.6)]
table = pd.DataFrame(rows, columns=["threshold", "profit £", "contacted", "churners reached"])
table["precision"] = (table["churners reached"] / table.contacted).round(3)
table["recall"] = (table["churners reached"] / y_te.sum()).round(3)
print(table.to_string(index=False))
print("contact everyone:", round(y_te.sum() * SAVE_RATE * VALUE - len(y_te) * OFFER))
'''

IMP = '''
from sklearn.inspection import permutation_importance
pi = permutation_importance(final, X2_te, y_te, scoring="roc_auc", n_repeats=10, random_state=0)
print(pd.Series(pi.importances_mean, index=X2_te.columns).sort_values(ascending=False).round(4).to_string())
'''

b_load = C.code("Load and look (executed)", LOAD)
b_leak = C.code("The column that knows the answer (executed)", LEAK)
b_setup = C.code("Split once, then five candidates under the same cross-validation (executed)", SETUP)
b_cross = C.code("A pattern the linear model cannot see on its own (executed)", CROSS)
b_inter = C.code("One engineered feature (executed)", INTER)
b_test = C.code("The test set, opened once, and the threshold that maximises profit (executed)", TEST)
b_imp = C.code("What the final model relies on (executed)", IMP)

SWEEP = '''
ts = [round(0.02 * i, 2) for i in range(1, 46)]
curve = [[t, profit(t)[0]] for t in ts]
pick = {}
for t in (0.1, 0.2, 0.3, 0.5, 0.7):
    v, c, tp = profit(t)
    pick[str(t)] = {"profit": v, "contacted": c, "tp": tp}
print(json.dumps({"curve": curve, "pick": pick, "churners": int(y_te.sum())}))
'''
sw = C.json(SWEEP)


def gbp(v):
    return ("−" if v < 0 else "") + f"£{abs(v):,.0f}"
best = max(sw["curve"], key=lambda r: r[1])
frames = []
notes = {
    "0.1": "**Threshold 0.1: contact almost everyone the model is even slightly worried about.** {c} customers get the £20 offer and {tp} of the {n} churners are reached, but most offers go to people who were staying anyway. Profit: {v}.",
    "0.2": "**Threshold 0.2.** {c} contacted, {tp} churners reached. Each step to the right drops customers whose churn probability is low, and the offers saved now outweigh the churners lost: profit {v}.",
    "0.3": "**Threshold 0.3, close to the top of the curve.** {c} contacted, {tp} churners reached, profit {v}. The curve's maximum is at {bt:.2f} ({bv}). Where it sits depends on the three business numbers, not on the model: a cheaper offer moves it left.",
    "0.5": "**Threshold 0.5, the default of `predict`.** Only {c} customers are contacted and {tp} churners reached. Profit falls to {v}, about half of what the best threshold earns. `predict` answers 'is churn more likely than not?', which is not the business question.",
    "0.7": "**Threshold 0.7: very sure, very few.** {c} contacted, {tp} churners reached, profit {v}. High precision, almost no recall: the model's confident cases are a small corner of the churners.",
}
for t in ("0.1", "0.2", "0.3", "0.5", "0.7"):
    v = sw["pick"][t]
    frames.append({"label": f"threshold {t}", "series": [S(sw["curve"], "accent", label="profit")],
                   "vlines": [{"x": float(t), "tone": "warn", "label": f"t = {t}"}],
                   "hlines": [{"y": 0, "tone": "muted"}],
                   "points": [{"x": float(t), "y": v["profit"], "tone": "crit", "r": 5}],
                   "vars": f"contacted {v['contacted']}   churners reached {v['tp']} of {sw['churners']}   profit {gbp(v['profit'])}",
                   "note": notes[t].format(c=v["contacted"], tp=v["tp"], n=sw["churners"], v=gbp(v["profit"]), bt=best[0], bv=gbp(best[1]))})
ys = [r[1] for r in sw["curve"]]
trace = PLOT("Expected profit of the retention campaign against the threshold",
             "Test set, 1,500 customers. Profit = churners reached × 0.35 × £180 − customers contacted × £20.",
             frames, xlim=[0, 0.92], ylim=[min(ys) - 500, max(ys) + 800], xlabel="contact if P(churn) ≥ threshold", ylabel="profit (£)",
             hint="Five steps")

EXSOL = '''
import numpy as np, pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression

df = make_churn()
y = df.pop("churned"); X = df.drop(columns=["customer_id", "cancel_reason"])
X = X.assign(basic_fee_rise=((X.plan == "basic") & (X.fee_rise == 1)).astype(int))
X_tr, X_rest, y_tr, y_rest = train_test_split(X, y, test_size=0.4, stratify=y, random_state=1)
X_val, X_te, y_val, y_te = train_test_split(X_rest, y_rest, test_size=0.5, stratify=y_rest, random_state=1)

num = ["monthly_fee", "tenure_months", "logins_30d", "login_trend", "tickets_90d", "fee_rise", "age", "basic_fee_rise"]
cat = ["plan", "contract", "payment"]
pre = ColumnTransformer([("num", make_pipeline(SimpleImputer(strategy="median", add_indicator=True), StandardScaler()), num),
                         ("cat", OneHotEncoder(handle_unknown="ignore"), cat)])
model = make_pipeline(pre, LogisticRegression(max_iter=2000)).fit(X_tr, y_tr)

def profit(p, y, t, offer=20, save=0.35, value=180):
    c = p >= t
    return (c & (y == 1)).sum() * save * value - c.sum() * offer

grid = np.round(np.arange(0.05, 0.9, 0.01), 2)
p_val, p_te = model.predict_proba(X_val)[:, 1], model.predict_proba(X_te)[:, 1]
t_best = grid[np.argmax([profit(p_val, y_val.values, t) for t in grid])]
print(f"threshold chosen on validation: {t_best}")
print(f"test profit at that threshold: £{profit(p_te, y_te.values, t_best):,.0f}")
print(f"test profit at 0.5:            £{profit(p_te, y_te.values, 0.5):,.0f}")
print(f"test profit, best in hindsight: £{max(profit(p_te, y_te.values, t) for t in grid):,.0f}")
for offer in (10, 40):
    tb = grid[np.argmax([profit(p_val, y_val.values, t, offer=offer) for t in grid])]
    print(f"offer £{offer}: best threshold {tb}")
'''

blocks = [
    H2("01", "brief", "The brief"),
    P("**A subscription business loses about one customer in five every 60 days.** The retention team can send an offer — a discounted month — to customers it thinks are about to leave. The offer costs **£20** whoever receives it. Past campaigns suggest that **35%** of churners who receive it stay, and a customer who stays is worth about **£180** in margin over the next year."),
    P("That turns the question from 'can we predict churn?' into **'whom should we contact, to make the most money?'** The model's job is to rank customers by risk; the threshold that decides who gets the offer comes from the three business numbers. Both parts are in this project, with every step executed."),
    TABLE(["Step", "What it produces", "The check that matters"],
          [["Frame", "Target, prediction moment, decision", "Is every feature known at the prediction moment?"],
           ["Explore", "Rates, missingness, suspicious columns", "Does any column know the answer?"],
           ["Baseline and compare", "Cross-validated scores for several models", "Same folds, same preprocessing, a dummy baseline"],
           ["Engineer", "One feature the data suggested", "Does it help under cross-validation, not just on test?"],
           ["Decide", "A threshold that maximises profit", "Chosen on data the final score is not measured on"],
           ["Explain", "What the model relies on", "Do the drivers make business sense?"]],
          caption="The project's six steps. The checks column is what a reviewer reads first."),
    DATA_BLOCK("make_churn", what="the churn table"),
    H2("02", "explore", "Explore, and find the leak"),
    b_load,
    P("6,000 customers, 22.3% churned. `login_trend` is missing for 6% (tracking started recently), which the pipeline will impute with an indicator so the model can learn whether missingness itself matters. `cancel_reason` is missing for 77.8% of rows — exactly the share who did not churn."),
    b_leak,
    CALLOUT("trap", "A column filled in after the outcome",
            "Every customer with a cancellation reason churned; every customer without one stayed. A model given this column would score near-perfect AUC and be useless, because on the day the model runs, nobody has a cancellation reason yet. The general test: **for each column, ask when its value becomes known.** If the answer is 'after the thing we predict', drop it."),
    H2("03", "compare", "Baseline, then compare under one protocol"),
    P("The test set is split off once and not touched until the end. Everything else — five candidate models, from a dummy that predicts the base rate to two gradient-boosting set-ups — is compared with the **same five stratified folds** and the **same preprocessing pipeline**, so the differences are differences between models and not between protocols."),
    b_setup,
    P("**The logistic regression wins: ROC-AUC 0.745, PR-AUC 0.448.** The default gradient boosting is clearly worse (0.709) and the most unstable across folds; regularising it — shallower trees, larger leaves, a smaller learning rate — recovers most of the gap (0.730) but not all of it. With 4,500 training rows and a relationship that is close to additive in the log-odds, a flexible model mostly adds variance."),
    CALLOUT("insight", "No algorithm is best in general",
            "Gradient boosting wins most tabular benchmarks, which makes it the right *first thing to try*, not the answer. Here the planted relationship is nearly linear in the log-odds and the dataset is small, so the simplest model is also the best. The only way to know is to compare under one protocol — and to include a baseline, so that 'best' means 'better than doing nothing'."),
    H2("04", "engineer", "One feature the data suggested"),
    b_cross,
    P("A fee rise raises churn on the **basic** plan from 18.8% to 33.9% in the training data and barely moves it on the others (on premium it is even lower, a small-group fluctuation). A logistic model with separate `plan` and `fee_rise` terms adds their effects; it cannot express 'only together'. One product feature can:"),
    b_inter,
    P("ROC-AUC rises from 0.745 to 0.749 and PR-AUC from 0.448 to 0.459 under the same folds. The gain is small because only basic-plan customers with a fee rise are affected, but it is consistent, cheap and explainable, so the final model keeps it."),
    H2("05", "decide", "From probabilities to a decision"),
    b_test,
    P("**The test ROC-AUC of 0.738 is close to the cross-validated 0.749**, which is what an honest protocol looks like: no large drop on first contact with new data. Now the money. At the default threshold of 0.5 the campaign earns £1,634; at 0.3 it earns £3,134 — almost twice as much from the same model. Contacting everyone would lose £8,958."),
    trace,
    CALLOUT("trap", "Choosing the threshold on the test set",
            "The table above picks the best threshold by looking at test outcomes, which makes £3,134 an optimistic estimate. In the real project, choose the threshold on a validation split or on out-of-fold predictions, then report the test profit at that threshold. The exercise does exactly that."),
    H2("06", "explain", "What the model relies on"),
    b_imp,
    P("Permutation importance on the test set shuffles one column at a time and measures how much ROC-AUC falls. **Login trend and tenure dominate, then contract type, then the engineered interaction and support tickets** — the drivers that were planted, in roughly their planted order. `plan` and `fee_rise` on their own add nothing once the interaction is present, and `age` and `payment` add almost nothing. Business reading: falling engagement and short tenure are the warning signs; the retention team should look at monthly contracts and basic-plan price rises."),
    UL("**Write it up as a decision, not a score:** contact customers with P(churn) ≥ 0.3; expected profit about £3,000 per 1,500 customers; the score is 0.74 ROC-AUC.",
       "**State what would change the threshold:** a different offer cost or save rate — rerun the profit curve, not the model.",
       "**Plan the follow-up:** a randomised hold-out group that is not contacted, so next quarter's save rate is measured, not assumed."),
    EX("Choose the threshold honestly", "core", 25,
       ["Split the data 60/20/20 into train, validation and test (stratified). Fit the final pipeline on train, choose the profit-maximising threshold on validation, and report test profit at that threshold, at 0.5, and the best in hindsight. Then show how the best threshold moves when the offer costs £10 or £40."],
       ["Use the same features as the final model, including `basic_fee_rise`", "Search thresholds on a fine grid using validation predictions only",
        "Report three test profits: at the chosen threshold, at 0.5, and the best possible", "Recompute the best threshold for offers of £10 and £40"],
       "Write `profit(p, y, t, offer=...)` once and reuse it; `np.argmax` over a grid of thresholds is enough.",
       C.solution("threshold_honest.py", EXSOL, [
           P("**Validation chose 0.35, and on this split it happens to be the best threshold in hindsight too (£2,943).** That is luck, not a rule: in general the validation choice falls a little short of the hindsight best, and that shortfall is exactly the optimism that choosing on the test set would hide. Only the validation route gives a number you can promise."),
           P("**It more than doubles the profit at 0.5 (£1,292).** The default threshold answers the wrong question for a campaign with these costs."),
           P("**A cheaper offer moves the best threshold down and a dearer one moves it up**: when contacting is cheap, it pays to contact more people. The model does not change; only the decision does."),
       ])),
    CALLOUT("scenario", "What a reviewer looks for in a churn project",
            "**The leak found and removed**, with the reason. **A dummy baseline** next to every score. **One protocol** for all models. **A threshold derived from costs**, chosen on validation data. **A plain-language driver list** that matches what the business already suspects, plus anything new it should investigate. **A plan to measure the campaign's real effect** with a control group — because the 35% save rate is an assumption until it is tested."),
]

L = lesson(
    "12.2",
    lede="**A retention campaign for a subscription business, from the brief to a contact list.** The model has to rank 6,000 customers by risk of cancelling in the next 60 days, and the threshold that decides who receives a £20 offer has to come from the business's own numbers. Along the way: a leaking column, five models compared under one protocol, a feature the data suggested, and a threshold that nearly doubles the campaign's profit over the default.",
    objectives=[
        "Frame a churn problem as a decision with costs, not as a classification score",
        "Find and remove a column that is only known after the outcome",
        "Compare several models against a dummy baseline under one cross-validation protocol",
        "Engineer a feature from an observed interaction and confirm it under cross-validation",
        "Choose a profit-maximising threshold on validation data and explain the model's drivers",
    ],
    prerequisites=["1.6", "2.3", "3.6", "4.5", "9.1"],
    blocks=blocks,
    takeaways=[
        "**Start from the decision:** who gets the offer, what it costs, what a saved customer is worth.",
        "**Ask when each column's value becomes known**; drop anything recorded after the outcome.",
        "**One protocol for every model, plus a dummy baseline**, or the comparison means nothing.",
        "**The flexible model is not automatically the best**; on small, nearly additive data the logistic regression won.",
        "**Interactions a linear model cannot express can be added as one feature** — then verified under cross-validation.",
        "**The threshold is a business choice**: here 0.3 earned almost twice what 0.5 did.",
        "**Choose the threshold on validation data**, and report the test profit at that threshold.",
        "**Check that the drivers make sense** and plan a control group to measure the real save rate.",
    ],
    quiz=[
        Q("Which column in the churn table must be removed before modelling?",
          ["`login_trend`, because 6% of its values are missing", "`cancel_reason`, as it is filled in after cancelling",
           "`customer_id`, because it predicts the label directly", "`fee_rise`, because it interacts with the plan column"], 1,
          "`cancel_reason` exists only for customers who already cancelled, so it encodes the label. `customer_id` must go too, but because it carries no signal, not because it predicts anything."),
        Q("Why did the plain logistic regression beat default gradient boosting here?",
          ["Boosting cannot handle one-hot encoded categorical inputs", "The relationship is nearly additive and the data is small",
           "Logistic regression always wins on customer churn data", "Boosting was evaluated on a different set of folds"], 1,
          "With 4,500 rows and log-odds that are close to linear in the features, extra flexibility mostly adds variance. Regularising the boosting model narrowed the gap, which supports that reading."),
        Q("The default threshold of 0.5 earned £1,634 and 0.3 earned £3,134. What sets the best threshold?",
          ["The model's ROC-AUC measured on the held-out test set", "Offer cost, save rate and the value of a saved customer",
           "The proportion of churners present in the training data", "The class weights that were used when fitting the model"], 1,
          "For a fixed ranking, the profit curve depends on what a contact costs and what a reached churner is worth. Change those numbers and the best threshold moves; the model stays the same."),
        Q("Why is choosing the threshold on the test set a mistake?",
          ["It makes the reported test profit optimistic", "It changes the model's predicted probabilities",
           "It lowers the ROC-AUC measured on the test data", "It forces the classes to be rebalanced beforehand"], 0,
          "Picking the best of many thresholds on the same data you report on is a form of overfitting: the reported profit includes luck. Choose on validation, report on test."),
    ],
    interview=[
        IQ("core", "You built a churn model with 0.74 AUC. How do you turn it into a campaign?",
           "I would ask for the cost of the intervention, the share of contacted churners it saves, and the value of a saved customer, then compute expected profit against the threshold on validation data and choose the maximum. I would report the campaign as 'contact customers above p, expected profit X per N customers', and propose a randomised control group so the save rate is measured next time rather than assumed.",
           "Talking in money and proposing a control group are the two things that separate a strong answer."),
        IQ("core", "Your best model is a logistic regression, but the team expected gradient boosting to win. What do you say?",
           "That both were compared under the same folds, preprocessing and metrics, with a dummy baseline; the logistic model won by a margin larger than the fold-to-fold spread; and the regularised boosting model came close, which suggests the relationship is nearly additive and the data too small for extra flexibility to pay. I would also point out the practical advantages: it is faster, easier to explain to the retention team and easier to monitor.",
           "Defending a simple model with evidence from a fair comparison is what the interviewer is testing."),
        IQ("advanced", "After launch, the campaign's measured save rate is 15%, not 35%. What changes?",
           "The model's ranking does not change, but the profit curve does: with a lower save rate each contact is worth less, so the best threshold moves up and fewer customers are contacted — possibly none, if the offer no longer pays for itself. I would recompute the curve with the measured rate, check whether the save rate differs by segment, and consider an uplift model that predicts who is *persuadable* rather than who is at risk.",
           "Separating the ranking from the decision, and naming uplift modelling, shows real experience."),
    ],
)

emit(L, "courses/ml/lessons/12_projects/12.2.js", "Project: Customer Churn, from Brief to Decision")
