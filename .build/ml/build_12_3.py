"""Lesson 12.3 — Project: Credit Risk, with Reasons and a Fairness Audit."""
from mk import (CALLOUT, Chain, DATA_BLOCK, EX, H2, IQ, P, PLOT, Q, TABLE, UL, emit, lesson)

C = Chain()

LOAD = '''
import numpy as np, pandas as pd
df = make_credit()
print(df.shape, f"default rate {df.default.mean():.3f}")
print(df.groupby("group").agg(applicants=("default", "size"), default_rate=("default", "mean"),
                              median_income=("income", "median"), median_history=("credit_history_years", "median")).round(3))
'''

COMPARE = '''
from sklearn.model_selection import train_test_split, StratifiedKFold, cross_validate
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler, FunctionTransformer
from sklearn.linear_model import LogisticRegression
import lightgbm as lgb

feats = ["income", "loan_amount", "term_months", "employment_years", "credit_history_years", "utilisation",
         "delinquencies_2y", "existing_debt", "debt_to_income"]          # 'group' is deliberately NOT a feature
X, y, g = df[feats], df.default, df.group
X_tr, X_te, y_tr, y_te, g_tr, g_te = train_test_split(X, y, g, test_size=0.3, stratify=y, random_state=0)

def domain(X):
    """Shapes a credit analyst would expect: a jump at high utilisation, a risky first year in a job,
    a thin-file effect that fades with history, and delinquencies that stop adding risk after two."""
    return X.assign(util_over_80=(X.utilisation > 0.8).astype(int),
                    job_under_1y=(X.employment_years < 1).astype(int),
                    thin_file=np.exp(-X.credit_history_years / 2.5),
                    delinq_capped=np.minimum(X.delinquencies_2y, 2)).drop(columns="delinquencies_2y")

cv = StratifiedKFold(5, shuffle=True, random_state=0)
models = {
    "logistic": make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)),
    "logistic + domain features": make_pipeline(FunctionTransformer(domain), StandardScaler(), LogisticRegression(max_iter=2000)),
    "lightgbm, regularised": lgb.LGBMClassifier(n_estimators=300, learning_rate=0.03, num_leaves=4, min_child_samples=100,
                                                reg_lambda=5, subsample=0.8, subsample_freq=1, colsample_bytree=0.8,
                                                verbose=-1, random_state=0)}
for name, m in models.items():
    r = cross_validate(m, X_tr, y_tr, cv=cv, scoring=["roc_auc", "neg_brier_score"])
    print(f"{name:28s} AUC {r['test_roc_auc'].mean():.3f} ± {r['test_roc_auc'].std():.3f}   Brier {-r['test_neg_brier_score'].mean():.4f}")
'''

CAL = '''
from sklearn.metrics import roc_auc_score
final = models["logistic + domain features"].fit(X_tr, y_tr)
p = final.predict_proba(X_te)[:, 1]                         # probability of default, "PD"
print(f"test AUC {roc_auc_score(y_te, p):.3f}")
fifth = pd.qcut(p, 5, labels=["lowest", "2nd", "3rd", "4th", "highest"])
print(pd.DataFrame({"mean PD": pd.Series(p).groupby(fifth, observed=True).mean(),
                    "observed default rate": y_te.reset_index(drop=True).groupby(fifth, observed=True).mean()}).round(3).T.to_string())
'''

REASONS = '''
scaler, lr = final[1], final[2]
D = domain(X_te)
contrib = pd.DataFrame(scaler.transform(D), columns=D.columns, index=D.index) * lr.coef_[0]   # log-odds vs the average applicant
i = X_te.index[np.argsort(p)[-25]]                          # a high-risk applicant
print(f"applicant {i}: PD {p[X_te.index.get_loc(i)]:.3f}   (average applicant: {y_tr.mean():.3f})")
print(pd.DataFrame({"value": D.loc[i].round(3), "contribution": contrib.loc[i].round(3)})
        .sort_values("contribution", ascending=False).to_string())
print("reason codes:", contrib.loc[i].nlargest(3).index.tolist())
'''

SHAP = '''
import shap
gbm = models["lightgbm, regularised"].fit(X_tr, y_tr)
sv = shap.TreeExplainer(gbm).shap_values(X_te)
sv = sv[1] if isinstance(sv, list) else sv
print(pd.Series(np.abs(sv).mean(0), index=feats).sort_values(ascending=False).round(3).to_string())
'''

FAIR = '''
T = 0.20                                                     # approve if PD < 20%
def audit(approve):
    d = pd.DataFrame({"group": g_te.values, "approve": approve, "default": y_te.values})
    return d.groupby("group").apply(lambda d: pd.Series({
        "approval rate": d.approve.mean(),
        "approved who default": d.default[d.approve].mean(),
        "good borrowers approved": d.approve[d.default == 0].mean(),
        "actual default rate": d.default.mean()})).round(3)
print(audit(p < T).to_string())

from sklearn.model_selection import cross_val_score
proxy = cross_val_score(lgb.LGBMClassifier(verbose=-1, random_state=0), X_tr, (g_tr == "B").astype(int), cv=5, scoring="roc_auc")
print(f"can the features identify the group? AUC {proxy.mean():.3f}")
'''

EQUAL = '''
b = (g_te == "B").values
T_B = np.quantile(p[b], (p[~b] < T).mean())                 # B's threshold that matches A's approval rate
print(f"threshold for group B to match group A's approval rate: {T_B:.3f}")
print(audit(np.where(b, p < T_B, p < T)).to_string())
'''

b_load = C.code("Load and compare the two groups (executed)", LOAD)
b_cmp = C.code("Three models; the group is not a feature (executed)", COMPARE)
b_cal = C.code("Is a predicted 20% really 20%? (executed)", CAL)
b_rea = C.code("Reasons for one decision (executed)", REASONS)
b_shap = C.code("A cross-check with the challenger model's SHAP values (executed)", SHAP)
b_fair = C.code("The fairness audit at one threshold (executed)", FAIR)
b_eq = C.code("What equal approval rates would cost (executed)", EQUAL)

HIST = '''
edges = np.linspace(0, 0.7, 29)
def hist(v):
    h, _ = np.histogram(np.clip(v, 0, 0.6999), bins=edges)
    return (h / len(v) / (edges[1] - edges[0])).round(3).tolist()
b = (g_te == "B").values
print(json.dumps({"edges": edges.round(3).tolist(), "all": hist(p), "A": hist(p[~b]), "B": hist(p[b]),
                  "appA": float((p[~b] < T).mean()), "appB": float((p[b] < T).mean()), "TB": float(T_B),
                  "appB2": float((p[b] < T_B).mean()), "defB2": float(y_te.values[b][p[b] < T_B].mean()),
                  "defB": float(y_te.values[b][p[b] < T].mean()), "defA": float(y_te.values[~b][p[~b] < T].mean()),
                  "meanA": float(p[~b].mean()), "meanB": float(p[b].mean())}))
'''
h = C.json(HIST)
E = h["edges"]
bars = lambda key, tone: [{"x0": E[i], "x1": E[i + 1], "y": v, "tone": tone} for i, v in enumerate(h[key])]
ymax = max(max(h["A"]), max(h["B"]), max(h["all"])) * 1.15
frames = [
    {"label": "all applicants", "bars": bars("all", "accent"),
     "note": f"**The model's predicted probability of default for 3,000 test applicants.** Most sit between 5% and 20%; a long right tail holds the applicants the model considers risky. The lender approves anyone below a cut-off."},
    {"label": "by group", "bars": bars("A", "accent") + bars("B", "crit"),
     "vars": f"mean PD: group A {h['meanA']:.3f}   group B {h['meanB']:.3f}",
     "note": f"**The same scores split by group (blue A, red B).** Group B's distribution sits further right — mean PD {h['meanB']:.1%} against {h['meanA']:.1%} — because B applicants have shorter credit histories and lower incomes. The model never saw the group; it sees features that differ between the groups."},
    {"label": "one threshold", "bars": bars("A", "accent") + bars("B", "crit"), "vlines": [{"x": 0.2, "tone": "warn", "label": "approve below 0.20"}],
     "vars": f"approved: A {h['appA']:.1%}   B {h['appB']:.1%}   |   approved who default: A {h['defA']:.1%}   B {h['defB']:.1%}",
     "note": f"**One threshold for everyone, 0.20.** {h['appA']:.1%} of A and {h['appB']:.1%} of B are approved. Among the approved, the default rates are close ({h['defA']:.1%} and {h['defB']:.1%}): the same score means the same risk in both groups. Equal treatment of scores produces unequal approval rates, because the underlying risk differs."},
    {"label": "group thresholds", "bars": bars("A", "accent") + bars("B", "crit"),
     "vlines": [{"x": 0.2, "tone": "accent", "label": "A: 0.20"}, {"x": round(h["TB"], 3), "tone": "crit", "label": f"B: {h['TB']:.2f}"}],
     "vars": f"approved: A {h['appA']:.1%}   B {h['appB2']:.1%}   |   approved B who default {h['defB2']:.1%}",
     "note": f"**A separate threshold for B, {h['TB']:.3f}, equalises approval rates at {h['appB2']:.1%}.** The cost is visible in the other column: approved B applicants now default at {h['defB2']:.1%} instead of {h['defB']:.1%}. Whether that trade is right is a policy and legal decision, not a modelling one; the model's job is to make the trade-off explicit."},
]
trace = PLOT("One model, two groups, and what a threshold does to each",
             "Predicted probability of default on the test set, as densities. Blue: group A; red: group B. Values above 0.7 are drawn in the last bar.",
             frames, xlim=[0, 0.7], ylim=[0, round(ymax, 1)], xlabel="predicted probability of default", ylabel="density", hint="Four steps")

EXSOL = '''
import numpy as np, pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler, FunctionTransformer
from sklearn.linear_model import LogisticRegression

df = make_credit()
feats = ["income", "loan_amount", "term_months", "employment_years", "credit_history_years", "utilisation",
         "delinquencies_2y", "existing_debt", "debt_to_income"]
X, y, g = df[feats], df.default, df.group
X_tr, X_te, y_tr, y_te, g_tr, g_te = train_test_split(X, y, g, test_size=0.3, stratify=y, random_state=0)

def domain(X):
    return X.assign(util_over_80=(X.utilisation > 0.8).astype(int), job_under_1y=(X.employment_years < 1).astype(int),
                    thin_file=np.exp(-X.credit_history_years / 2.5),
                    delinq_capped=np.minimum(X.delinquencies_2y, 2)).drop(columns="delinquencies_2y")

model = make_pipeline(FunctionTransformer(domain), StandardScaler(), LogisticRegression(max_iter=2000)).fit(X_tr, y_tr)
p = model.predict_proba(X_te)[:, 1]
LOSS, MARGIN = 0.6, 0.12          # a default loses 60% of the loan; a repaid loan earns 12% of it

def value(approve):
    amt = X_te.loan_amount.values
    return np.where(approve, np.where(y_te.values == 1, -LOSS * amt, MARGIN * amt), 0).sum()

ts = np.round(np.arange(0.05, 0.5, 0.01), 2)
best = ts[np.argmax([value(p < t) for t in ts])]
print(f"profit-maximising threshold: {best}   value £{value(p < best):,.0f}   approval rate {(p < best).mean():.1%}")
print(f"break-even PD from the economics: {MARGIN / (MARGIN + LOSS):.3f}")
b = (g_te == "B").values
for name, approve in [("single threshold", p < best),
                      ("equal approval", np.where(b, p < np.quantile(p[b], (p[~b] < best).mean()), p < best))]:
    print(f"{name:17s} value £{value(approve):,.0f}   approval A {approve[~b].mean():.1%}  B {approve[b].mean():.1%}")
'''

blocks = [
    H2("01", "brief", "The brief"),
    P("**A lender wants a model that estimates each applicant's probability of default (PD) over the next twelve months.** Applications below a PD cut-off are approved. Three requirements come with it, as they do in any regulated lending business: the probabilities must be **accurate as probabilities** (they feed pricing and capital), each decline must come with **reasons the applicant can be told**, and the model must be **audited for its effect on protected groups**."),
    P("The data has a protected attribute, `group`, recorded for auditing only. The risk formula that generated the defaults never uses it. But group B applicants are mostly recent arrivals with shorter credit histories and lower incomes — and a short history genuinely raises risk in this data. That is the realistic, difficult case."),
    DATA_BLOCK("make_credit", what="the loan applications"),
    b_load,
    P("Group B's default rate is 17.2% against 13.3% for A, and B's median credit history is far shorter. Any model that predicts default well will therefore give B higher scores on average. The audit will have to separate *the model treating the groups differently* from *the groups having different risk*."),
    H2("02", "model", "A scorecard and a challenger"),
    b_cmp,
    P("**The logistic model with four domain-shaped features is the best and the most stable (AUC 0.687 ± 0.003)**; the regularised LightGBM challenger matches the plain logistic model but not the shaped one. The shaped features encode what a credit analyst would expect — a jump in risk above 80% utilisation, a risky first year in a job — and they give the linear model the bends it could not draw. This is how credit scorecards are built in practice: an interpretable model, with domain knowledge in the features."),
    CALLOUT("insight", "AUC near 0.69 is normal for credit",
            "Default depends on events after the application — job loss, illness, a divorce — that no application form records. Credit models with AUCs around 0.65–0.80 are routine. What matters as much as ranking is that **the probabilities are right**, because they are multiplied by loan amounts to price the loan and set aside capital."),
    b_cal,
    P("Split the test applicants into fifths by predicted PD: in each fifth, the average prediction is close to the observed default rate — 6.1% against 7.0% at the bottom, 30.6% against 30.0% at the top. The model is **calibrated**, so a PD of 20% can be used as 20%."),
    H2("03", "reasons", "Reasons for a decision"),
    b_rea,
    P("For a linear model on standardised features, each feature's contribution to the log-odds — coefficient × standardised value — is exact: the contributions plus the intercept add up to the prediction. This applicant uses 87% of their available credit: being over the 80% line adds 1.19 to the log-odds and the utilisation level itself another 0.34, while a debt-to-income ratio of 0.63 adds 0.55. The largest contributions become the **reason codes** a lender would send. Two of the top three are the same reason in plain language — 'high use of existing credit' — so the letter would say that, then 'debt too high relative to income', then the next distinct reason, 'length of employment'. Mapping features to reasons is a design step, not a mechanical one."),
    b_shap,
    P("The challenger LightGBM, explained with SHAP, ranks the same five drivers at the top, in a similar order: debt-to-income, delinquencies, credit history, utilisation, employment. Two very different models agreeing on the drivers is evidence that the explanation reflects the data, not one model's quirks."),
    CALLOUT("trap", "Explanations describe the model, not the world",
            "A SHAP value or a coefficient says how the model's output moves with a feature. It does not say that changing the feature would change the applicant's risk. 'Reduce your utilisation' is a reasonable reason code, because utilisation causally affects risk; 'be older' would be a terrible one even if age had a large coefficient. Read explanations as a description of the scoring rule, and check reason codes for sense."),
    H2("04", "fairness", "The fairness audit"),
    b_fair,
    P("Three different questions, three different answers. **Approval rates differ a lot** (86.4% against 72.6%): demographic parity does not hold. **Among good borrowers, approval rates differ too** (88.5% against 77.8%): equal opportunity does not hold. **Among the approved, default rates are nearly equal** (11.0% against 11.5%): the score means the same thing in both groups, so predictive parity roughly holds. And the features identify the group with an AUC of 0.865, so leaving `group` out of the model does not make it blind to the group."),
    trace,
    b_eq,
    P("Equalising approval rates needs a threshold of 0.283 for B instead of 0.20. It works — about 86% approved in both groups, and more of B's good borrowers are approved — but approved B applicants now default at 13.7% instead of 11.5%. **When base rates differ, these fairness criteria cannot all hold at once.** This is the impossibility result, made concrete."),
    TABLE(["Criterion", "Question", "One threshold", "Group thresholds"],
          [["Demographic parity", "Same approval rate?", "No (86% vs 73%)", "Yes"],
           ["Equal opportunity", "Same approval rate among good borrowers?", "No (89% vs 78%)", "Closer (89% vs 90%)"],
           ["Predictive parity", "Same default rate among the approved?", "Nearly (11.0% vs 11.5%)", "No (11.0% vs 13.7%)"]],
          caption="The audit in one table. Which row matters most is a decision for the business, its regulator and the law."),
    CALLOUT("warn", "Group-specific thresholds may be unlawful",
            "Using a protected attribute at decision time — including to set different thresholds — is prohibited in many jurisdictions and sectors, even when the intent is to reduce disparity. The modeller's job is to measure and report the trade-offs; the choice of remedy, if any, belongs to legal and compliance teams. Other remedies exist: better data for thin-file applicants (rent and utility payment histories, for example) can lower B's measured risk honestly."),
    H2("05", "document", "What goes in the model documentation"),
    UL("**Purpose and limits**: PD for 12 months on personal loans; not for business lending; trained on one period.",
       "**Performance**: AUC 0.68 on held-out data, calibration by fifth, stability across folds.",
       "**Reason codes**: the top three contributions, with the wording sent to applicants.",
       "**Fairness audit**: the three criteria by group at the operating threshold, the proxy AUC, and the trade-off table.",
       "**Monitoring**: monthly calibration and approval rates by group; a trigger for review if either drifts."),
    EX("Set the threshold from the economics, then audit it", "advanced", 30,
       ["A defaulted loan loses 60% of its amount; a repaid one earns 12%. Find the threshold that maximises the lender's total value on the test set, compare it with the break-even PD the economics imply, and report the value and approval rates by group under a single threshold and under equal approval rates."],
       ["Value each approved loan as −0.6 × amount if it defaults and +0.12 × amount otherwise; declined loans are worth 0",
        "Search thresholds from 0.05 to 0.50 in steps of 0.01", "Compute the break-even PD, 0.12 / (0.12 + 0.6)",
        "Report total value and approval rate by group for both policies"],
       "A loan is worth approving when (1 − PD) × 0.12 > PD × 0.6; solve for PD to get the break-even point.",
       C.solution("credit_economics.py", EXSOL, [
           P("**The best threshold on the test set lands close to the break-even PD of 0.167.** That is not a coincidence: with calibrated probabilities, approving exactly the loans with positive expected value is the optimal policy, and the search rediscovers it."),
           P("**Equal approval rates cost the lender money**, because they approve B applicants whose expected value is negative. The size of that cost is the number to put in front of the people who decide the policy."),
           P("**The threshold choice also changes the fairness picture**: a lower threshold widens the approval gap, a higher one narrows it. Audit at the operating threshold, not at an arbitrary one."),
       ])),
    CALLOUT("scenario", "What a reviewer looks for in a credit model",
            "**Calibrated probabilities**, shown by bucket, not only an AUC. **Reason codes** that are exact for the model and sensible for the applicant. **A challenger model** that agrees on the drivers. **A fairness audit** with more than one criterion, the proxy check, and the trade-off made explicit — with the decision about remedies left to the people accountable for it. **Documentation** a regulator could read."),
]

L = lesson(
    "12.3",
    lede="**A probability-of-default model for personal loans, built the way a regulated lender needs it**: calibrated so its probabilities can price loans, explained so every decline comes with reasons, and audited for its effect on a protected group. The group is never a feature — and the audit shows why that alone does not settle anything, and what each definition of fairness would cost.",
    objectives=[
        "Build an interpretable credit model with domain-shaped features and compare it with a boosted challenger",
        "Check calibration by bucket and explain why it matters for credit decisions",
        "Produce exact per-applicant reason codes and cross-check drivers with SHAP",
        "Audit a model with demographic parity, equal opportunity and predictive parity, and a proxy test",
        "Quantify the trade-off between fairness criteria and set a threshold from loan economics",
    ],
    prerequisites=["2.5", "2.6", "4.5", "9.1", "9.2", "11.7"],
    blocks=blocks,
    takeaways=[
        "**Credit models need calibrated probabilities**, not just a good ranking; check by bucket.",
        "**Domain-shaped features let an interpretable model match a boosted one** — the scorecard approach.",
        "**Linear contributions give exact reason codes**; SHAP on a challenger is a useful cross-check.",
        "**Explanations describe the model, not causes** — check reason codes for sense before sending them.",
        "**Leaving the protected attribute out does not make a model blind to it**: test how well the features predict it.",
        "**Demographic parity, equal opportunity and predictive parity conflict when base rates differ.**",
        "**Measure and report the trade-off**; the remedy is a legal and policy decision.",
        "**Set the threshold from the economics**: with calibrated PDs, approve where expected value is positive.",
    ],
    quiz=[
        Q("Why does calibration matter more for a credit model than for a churn ranking?",
          ["Calibration raises the model's AUC on the test data", "PDs are multiplied by amounts to price and provision",
           "Regulators forbid any credit model with an AUC below 0.8", "Calibrated models need fewer features to be trained"], 1,
          "A lender uses the probability itself: expected loss is PD × exposure × loss rate. A model that ranks well but says 10% when the truth is 20% misprices every loan."),
        Q("The group is not a model feature. Why can the model still treat the groups differently?",
          ["scikit-learn infers the group from the row order", "Other features differ by group and act as proxies",
           "The logistic model adds the group automatically", "The test split was stratified on the group column"], 1,
          "Credit history and income differ by group, so the features predict the group with AUC 0.865. Omitting an attribute does not remove the information it carries."),
        Q("With one threshold, approved defaults are 11.0% (A) and 11.5% (B), approvals 86% and 73%. Which holds?",
          ["Demographic parity holds across both of the two groups", "Predictive parity holds roughly; demographic parity fails",
           "Equal opportunity holds for both groups at this cut-off point", "None of the three fairness criteria can be measured here"], 1,
          "Similar default rates among the approved mean the score carries the same meaning in both groups (predictive parity). Different approval rates mean demographic parity fails."),
        Q("Equalising approval rates raises approved B defaults from 11.5% to 13.7%. What does that illustrate?",
          ["That the model is badly calibrated for group B applicants", "That fairness criteria conflict when base rates differ",
           "That logistic regression is biased against group B", "That the threshold was chosen on the training set"], 1,
          "When the groups' true default rates differ, no threshold policy can satisfy demographic parity and predictive parity together; moving towards one moves away from the other."),
    ],
    interview=[
        IQ("core", "How do you generate reason codes for a declined loan?",
           "For a linear scorecard, each feature's contribution — coefficient times its value relative to a reference applicant — is exact, so the largest positive contributions are the reasons. For a tree ensemble I would use SHAP values, which also add up to the prediction. Either way, I map features to plain-language reasons, exclude anything the applicant cannot act on or that would be inappropriate to cite, and check that the reasons are stable for similar applicants.",
           "Mentioning that contributions must add up to the prediction, and that reasons need vetting, is what stands out."),
        IQ("advanced", "Your credit model approves 86% of one group and 73% of another. Is it biased?",
           "It depends on the definition. I would report three things: approval rates (demographic parity), approval rates among people who repaid (equal opportunity), and default rates among the approved (predictive parity), plus how well the features predict the group. If default rates among the approved are similar, the score means the same in both groups and the gap reflects different measured risk. Then the question becomes whether that measured risk is itself fair — thin credit files, for example — and what remedies are lawful, which is a decision for compliance and the business, informed by the trade-off numbers.",
           "Refusing to answer with one word, and laying out the criteria and their conflict, is the strong answer."),
        IQ("advanced", "How would you choose the approval threshold?",
           "From the economics: with a calibrated PD, approving a loan has expected value (1 − PD) × margin − PD × loss given default, so the break-even PD is margin / (margin + loss). I would confirm it with a value curve on validation data, then layer on constraints — risk appetite, capital, fairness review — and monitor approval and default rates after launch.",
           "Deriving the threshold from expected value, rather than from F1 or 0.5, is what an interviewer listens for."),
    ],
)

emit(L, "courses/ml/lessons/12_projects/12.3.js", "Project: Credit Risk, with Reasons and a Fairness Audit")
