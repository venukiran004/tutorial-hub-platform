"""Lesson 12.1 — Project: House Prices, and the Error No Model Can Remove."""
from mk import (CALLOUT, Chain, DATA_BLOCK, EX, H2, IQ, P, PLOT, Q, TABLE, UL, emit, lesson)

C = Chain()

LOAD = '''
import numpy as np, pandas as pd
df = make_houses()
print(df.shape)
print(df.describe().T[["min", "50%", "max"]].round(1).to_string())
print("skew of price:", round(df.price.skew(), 2), "   skew of log(price):", round(np.log(df.price).skew(), 2))
'''

SUSPECT = '''
per_bed = df.area_m2 / df.bedrooms
print(df.loc[per_bed > 150, ["area_m2", "bedrooms", "lot_m2", "price"]].head(5).to_string())
print("rows with more than 150 m² per bedroom:", int((per_bed > 150).sum()),
      "| next largest ratio:", round(per_bed[per_bed <= 150].max(), 1))
'''

SPLIT = '''
# the 12 areas are about 10.76 times too large: square feet typed into a square-metre field
df["area_m2"] = np.where(df.area_m2 / df.bedrooms > 150, (df.area_m2 / 10.764).round(), df.area_m2)

cut = pd.Timestamp("2025-07-01")                        # train on the past, test on the last six months
train, test = df[df.sale_date < cut], df[df.sale_date >= cut]

def add_time(d):
    d = d.copy()
    d["months"] = (d.sale_date - pd.Timestamp("2023-01-01")).dt.days / 30.4    # the market trend, as a number
    return d.drop(columns=["sale_date"])

X_tr, y_tr = add_time(train.drop(columns="price")), train.price
X_te, y_te = add_time(test.drop(columns="price")), test.price
print(f"train {len(train)} sales to {train.sale_date.max().date()}, test {len(test)} sales from {test.sale_date.min().date()}")
'''

COMPARE = '''
from sklearn.compose import ColumnTransformer, TransformedTargetRegressor
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler, SplineTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LinearRegression, RidgeCV
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.model_selection import TimeSeriesSplit, cross_validate
from sklearn.dummy import DummyRegressor

num = ["area_m2", "lot_m2", "bedrooms", "bathrooms", "age_years", "quality", "dist_centre_km", "garage", "months"]
impute = SimpleImputer(strategy="median", add_indicator=True)
pre = ColumnTransformer([("num", make_pipeline(impute, StandardScaler()), num),
                         ("cat", OneHotEncoder(handle_unknown="ignore"), ["neighbourhood"])])
pre_spline = ColumnTransformer([("num", make_pipeline(impute, SplineTransformer(n_knots=5), StandardScaler()), num),
                                ("cat", OneHotEncoder(handle_unknown="ignore"), ["neighbourhood"])])
log = lambda m: TransformedTargetRegressor(m, func=np.log, inverse_func=np.exp)   # fit on log(price), predict in £

cands = {"median price": DummyRegressor(strategy="median"),
         "linear on price": make_pipeline(pre, LinearRegression()),
         "linear on log price": log(make_pipeline(pre, LinearRegression())),
         "ridge, log, splines": log(make_pipeline(pre_spline, RidgeCV(alphas=np.logspace(-3, 3, 13)))),
         "random forest, log": log(make_pipeline(pre, RandomForestRegressor(300, min_samples_leaf=3, n_jobs=1, random_state=0))),
         "gradient boosting, log": log(make_pipeline(pre, HistGradientBoostingRegressor(random_state=0)))}
cv = TimeSeriesSplit(5)                                   # every fold validates on sales later than it trains on
for name, m in cands.items():
    r = cross_validate(m, X_tr, y_tr, cv=cv, scoring=["neg_root_mean_squared_error", "neg_mean_absolute_error",
                                                       "neg_mean_absolute_percentage_error"])
    print(f"{name:24s} RMSE £{-r['test_neg_root_mean_squared_error'].mean():>7,.0f}   "
          f"MAE £{-r['test_neg_mean_absolute_error'].mean():>7,.0f}   MAPE {-r['test_neg_mean_absolute_percentage_error'].mean():.2%}")
'''

FLOOR = '''
# The generator adds noise with standard deviation 0.11 to log(price). Even a model that knew the
# true formula would be wrong by |1 - exp(-noise)| on each sale. Its expected size:
noise = np.random.default_rng(0).normal(0, 0.11, 1_000_000)
print(f"best possible MAPE ≈ {np.mean(np.abs(1 - np.exp(-noise))):.2%}")
'''

TUNE = '''
from sklearn.model_selection import RandomizedSearchCV
from scipy.stats import loguniform, randint
p = "regressor__histgradientboostingregressor__"
space = {p + "learning_rate": loguniform(0.02, 0.3), p + "max_leaf_nodes": randint(8, 64),
         p + "min_samples_leaf": randint(10, 100), p + "l2_regularization": loguniform(1e-3, 10),
         p + "max_iter": randint(100, 800)}
search = RandomizedSearchCV(cands["gradient boosting, log"], space, n_iter=30, cv=cv,
                            scoring="neg_mean_absolute_error", random_state=0, n_jobs=1).fit(X_tr, y_tr)
print(f"tuned boosting: CV MAE £{-search.best_score_:,.0f}")
print({k.removeprefix(p): (round(float(v), 4) if isinstance(v, float) else int(v)) for k, v in search.best_params_.items()})
'''

TEST = '''
from sklearn.metrics import mean_absolute_error, root_mean_squared_error, mean_absolute_percentage_error
final = {"linear on log price": cands["linear on log price"], "tuned boosting": search.best_estimator_}
for name, m in final.items():
    pred = m.fit(X_tr, y_tr).predict(X_te)
    print(f"{name:20s} test MAE £{mean_absolute_error(y_te, pred):,.0f}   RMSE £{root_mean_squared_error(y_te, pred):,.0f}"
          f"   MAPE {mean_absolute_percentage_error(y_te, pred):.2%}")
pred = final["linear on log price"].predict(X_te)
ape = np.abs(y_te - pred) / y_te
print(f"median absolute % error: {ape.median():.1%} overall;", ape.groupby(test.neighbourhood).median().round(3).to_dict())
'''

COEF = '''
lin = final["linear on log price"].regressor_
names = lin[0].get_feature_names_out()
coef = pd.Series(lin[-1].coef_, index=names)
sd = X_tr[num].std()
per_unit = {c: coef[f"num__{c}"] / sd[c] for c in ["area_m2", "quality", "age_years", "dist_centre_km", "garage", "months"]}
for c, b in per_unit.items():
    print(f"{c:15s} {np.expm1(b):+.2%} per unit")
print({k.removeprefix("cat__neighbourhood_"): round(float(np.expm1(v - coef['cat__neighbourhood_Eastgate'])), 3)
       for k, v in coef.items() if k.startswith("cat__")})
'''

b_load = C.code("Load and summarise (executed)", LOAD)
b_sus = C.code("Areas that cannot be right (executed)", SUSPECT)
b_split = C.code("Fix the typo rows, then split by time (executed)", SPLIT)
b_cmp = C.code("Six models, five forward-chaining folds (executed)", COMPARE)
b_floor = C.code("The error no model can remove (executed)", FLOOR)
b_tune = C.code("Tuning the boosting model: 30 random configurations (executed)", TUNE)
b_test = C.code("The last six months, scored once (executed)", TEST)
b_coef = C.code("What the linear model learned, in plain units (executed)", COEF)

PV = '''
out = {}
for name, m in [("median price", cands["median price"]), ("linear on price", cands["linear on price"]),
                ("linear on log price", final["linear on log price"]), ("tuned boosting", final["tuned boosting"])]:
    pr = m.fit(X_tr, y_tr).predict(X_te)
    out[name] = {"pts": [[round(a / 1000, 1), round(b / 1000, 1)] for a, b in zip(y_te, pr)],
                 "mae": float(mean_absolute_error(y_te, pr)), "mape": float(mean_absolute_percentage_error(y_te, pr)),
                 "neg": int((pr < 0).sum()), "top": float(np.median((pr - y_te)[y_te > y_te.quantile(0.9)]))}
print(json.dumps(out))
'''
pv = C.json(PV)
lo, hi = 50, 520
diag = [{"x1": lo, "y1": lo, "x2": hi, "y2": hi, "tone": "good"}]
notes = {
    "median price": "**Baseline: predict the training median, £{med}k, for every house.** Every point sits on one horizontal line; the vertical distance from the green diagonal is the error. MAE £{mae:,.0f}, MAPE {mape:.1%}. Any model that cannot beat this has learned nothing.",
    "linear on price": "**A linear model on price in pounds.** The cloud now follows the diagonal, MAE £{mae:,.0f}. But look at the ends: prices are multiplicative (a 10% better house costs 10% more), and a straight line in pounds under-predicts the most expensive houses: for the top 10% the median error is {top}.",
    "linear on log price": "**The same linear model, fitted to log(price).** Effects become percentages, the spread is the same width all along the diagonal, and the top-decile bias shrinks to {top}. MAE £{mae:,.0f}, MAPE {mape:.1%} — essentially at the noise floor of about 8.8%.",
    "tuned boosting": "**Tuned gradient boosting on log(price).** MAE £{mae:,.0f}, MAPE {mape:.1%}: good, but slightly worse than the linear model. The data has 2,510 training sales and a smooth, nearly log-linear structure; boosting approximates the smooth curves with steps and pays for its flexibility in variance.",
}
frames = []
for name in ("median price", "linear on price", "linear on log price", "tuned boosting"):
    v = pv[name]
    frames.append({"label": name, "segs": diag,
                   "points": [{"x": a, "y": b, "tone": "accent", "r": 2.2} for a, b in v["pts"]],
                   "vars": f"test MAE £{v['mae']:,.0f}   MAPE {v['mape']:.1%}",
                   "note": notes[name].format(mae=v["mae"], mape=v["mape"], top=("−" if v["top"] < 0 else "+") + f"£{abs(v['top']):,.0f}", med=round(v["pts"][0][1]))})
trace = PLOT("Predicted against actual on the last six months of sales",
             "490 test sales, prices in £ thousands. The green diagonal is a perfect prediction; distance from it is error.",
             frames, xlim=[lo, hi], ylim=[lo, hi], xlabel="actual price (£k)", ylabel="predicted price (£k)", hint="Four steps")

EXSOL = '''
import numpy as np, pandas as pd
from sklearn.compose import ColumnTransformer, TransformedTargetRegressor
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler, FunctionTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_percentage_error

def fix_area(X):
    """Rule-based repair as a pipeline step, so serving applies the same fix."""
    X = X.copy()
    feet = X["area_m2"] / X["bedrooms"] > 150
    X.loc[feet, "area_m2"] = (X.loc[feet, "area_m2"] / 10.764).round()
    return X

def add_time(X):
    X = X.copy()
    X["months"] = (X["sale_date"] - pd.Timestamp("2023-01-01")).dt.days / 30.4
    return X.drop(columns=["sale_date"])

df = make_houses()
cut = pd.Timestamp("2025-07-01")
train, test = df[df.sale_date < cut], df[df.sale_date >= cut]
num = ["area_m2", "lot_m2", "bedrooms", "bathrooms", "age_years", "quality", "dist_centre_km", "garage", "months"]
pre = ColumnTransformer([("num", make_pipeline(SimpleImputer(strategy="median", add_indicator=True), StandardScaler()), num),
                         ("cat", OneHotEncoder(handle_unknown="ignore"), ["neighbourhood"])])
model = TransformedTargetRegressor(
    make_pipeline(FunctionTransformer(fix_area), FunctionTransformer(add_time), pre, LinearRegression()),
    func=np.log, inverse_func=np.exp)
model.fit(train.drop(columns="price"), train.price)
pred = model.predict(test.drop(columns="price"))
print(f"test MAPE {mean_absolute_percentage_error(test.price, pred):.2%}")

# one raw row, exactly as a listing form would send it, typo included
row = test.drop(columns="price").iloc[[0]].copy()
row["area_m2"] = row["area_m2"] * 10.764
print(f"prediction with the area typed in square feet: £{model.predict(row)[0]:,.0f}"
      f"  (correct entry: £{model.predict(test.drop(columns='price').iloc[[0]])[0]:,.0f})")
'''

blocks = [
    H2("01", "brief", "The brief"),
    P("**An estate agency wants an automated valuation for houses coming onto the market**, to sanity-check the asking prices its agents propose. It has three years of sales from one city: size, rooms, age, a 1–10 quality grade, distance to the centre, neighbourhood, and the price. The valuation will be used on *future* listings, so the honest test is the most recent six months, which the model never sees during development."),
    P("The question to answer is not only 'which model?' but **'how good can any model be?'** Prices depend on things no table records — the view, the light, a buyer's hurry — and that error cannot be modelled away. Knowing where the floor is tells you when to stop tuning."),
    DATA_BLOCK("make_houses", what="the house sales"),
    H2("02", "explore", "Explore: skew and impossible values"),
    b_load,
    P("Price is right-skewed (skew 0.68) and its logarithm is almost symmetric (−0.10). That suggests modelling log(price): effects become percentages, which is how property prices behave, and the errors become similar in size across cheap and expensive houses. The maximum area, 2,067 m² for a house, is the other thing that jumps out."),
    b_sus,
    P("**Twelve houses have more than 150 m² per bedroom; the next largest ratio is far lower.** Their areas are about 10.76 times too large — the ratio of a square metre to a square foot — and their prices are ordinary. These are entry errors with a known cause, so they are repaired, not dropped."),
    CALLOUT("trap", "Repairing data in a notebook but not in production",
            "A fix applied to the training DataFrame does nothing for the listing that arrives tomorrow with the same typo. Rule-based repairs belong in the pipeline, as a step that runs at training and at serving time alike. The exercise moves this one into a `FunctionTransformer`."),
    b_split,
    P("**The split is by date, not at random.** A random split would let the model learn from sales after the ones it is tested on — including the market trend — and would overstate how well it values next month's listings. Cross-validation inside the training period uses `TimeSeriesSplit`, so every fold also trains on the past and validates on the future."),
    H2("03", "compare", "Six models and the floor"),
    b_cmp,
    P("**The linear model on log(price) is the best: MAPE 8.93%.** Moving from pounds to logs improves the linear model; adding splines and a ridge penalty changes almost nothing; the random forest and default gradient boosting are clearly worse. Before tuning anything, it is worth asking how much better *any* model could do."),
    b_floor,
    CALLOUT("insight", "Irreducible error sets the target",
            "The data was generated with noise of 0.11 on the log scale, so even the true formula would have a MAPE of about 8.8%. **The linear model on log(price) is already within a rounding error of that floor.** With real data you do not know the floor, but the same reasoning applies: when very different models converge on the same error, and extra flexibility makes things worse, the remaining error is probably noise, and the next gain must come from new information (new features), not a new algorithm."),
    b_tune,
    P("Tuning helps the boosting model — CV MAE falls from £21,246 with defaults to £20,559 — but it does not catch the linear model's £18,818. The best configuration is deliberately cautious: a small learning rate, small trees and a moderate penalty, which is the search telling you that the data rewards smoothness."),
    H2("04", "test", "The test, and what the model says"),
    b_test,
    trace,
    P("On the last six months the linear model's MAPE is 8.58%, slightly *below* the 8.8% floor — the floor is an average and 490 sales are a sample — and the tuned boosting model is almost a point worse at 9.42%. The median error by neighbourhood runs from 5.9% to 8.1%, with Old Town the easiest to value and Eastgate the hardest. The decision: ship the linear model on log(price), and report its error honestly as about 8.6% on average."),
    b_coef,
    P("Because the target is log(price), each coefficient converts into a percentage per unit. One more square metre adds about 0.43% (an average over a curved effect); each quality grade adds about 5.4%; each year of age costs about 0.24%; each kilometre from the centre costs about 2.7%; a garage adds about 5.4%; and prices rose by about 0.39% a month against a planted 0.4%. Neighbourhood premiums relative to Eastgate range from 6.4% (Northfield) to 44.7% (Old Town), against planted values of about 7% and 45%. That is the point of a known-truth project: the model is not only accurate but *right* about the effects."),
    UL("**Deliver the valuation with an error band**, not a single number: half of the test sales were within about 7% of the prediction.",
       "**Flag listings far outside the band for an agent to review**, rather than overriding the agent.",
       "**Retrain monthly**: the trend term will drift, and a time-based backtest is already set up to check each retrain."),
    EX("Make the repair part of the model", "core", 20,
       ["Rebuild the final model so that the square-feet repair and the date feature happen inside the pipeline. Fit it on the raw training rows, report the test MAPE, and show what it predicts for a listing whose area was typed in square feet."],
       ["Write `fix_area` and `add_time` as functions and wrap them in `FunctionTransformer`",
        "Keep `TransformedTargetRegressor` with log and exp around the whole pipeline",
        "Fit on the raw training DataFrame (no manual repairs before fitting)",
        "Predict one test listing twice: correctly entered, and with the area multiplied by 10.764"],
       "`FunctionTransformer(fix_area)` passes a DataFrame through unchanged in type, so the ColumnTransformer after it can still select columns by name.",
       C.solution("valuation_pipeline.py", EXSOL, [
           P("**The test MAPE is the same as before**, because the training-time repair was already right; what changed is that serving now repairs too."),
           P("**The mistyped listing is valued the same as the correct one.** Without the step, the model would see an area of over 1,000 m² and extrapolate the area effect far beyond anything in training — a valuation several times too high."),
           P("**Rules in pipelines are versioned with the model**: if the rule changes, the model changes, and the backtest checks both together."),
       ])),
    CALLOUT("scenario", "What a reviewer looks for in a valuation project",
            "**A time-based split** and time-aware cross-validation. **The log target, justified by the skew and by how prices behave.** **Entry errors repaired inside the pipeline.** **A floor estimate**, or at least the observation that very different models agree, before weeks of tuning. **Errors broken down by segment**, because an average hides the neighbourhood where the model is weak. **Coefficients translated into percentages** an agent can check against experience."),
]

L = lesson(
    "12.1",
    lede="**An automated valuation for a city's housing market, developed on three years of sales and tested on the six months that followed.** The project finds and repairs impossible values, chooses a log target for a reason, compares six models under time-aware cross-validation, tunes the most flexible one — and then shows that the simple model is already at the floor set by noise, which is when to stop tuning and start looking for new information.",
    objectives=[
        "Frame a valuation problem with a time-based test set that matches how the model will be used",
        "Detect and repair entry errors with a rule, and put the rule inside the pipeline",
        "Justify a log target from the data and from the way prices behave",
        "Compare models under forward-chaining cross-validation and tune one with a randomised search",
        "Estimate the irreducible error and use it to decide when further modelling is not worth it",
    ],
    prerequisites=["1.3", "1.5", "2.4", "4.1", "4.3", "8.1"],
    blocks=blocks,
    takeaways=[
        "**Test on the future** when the model will be used on the future: split by date and use `TimeSeriesSplit`.",
        "**Impossible values with a known cause are repaired, not dropped** — and the repair goes in the pipeline.",
        "**Model log(price)** when effects are multiplicative and the target is right-skewed; `TransformedTargetRegressor` keeps predictions in pounds.",
        "**Always include a baseline**: the median price had a MAPE of 23.6%.",
        "**Estimate the noise floor**: here no model can beat about 8.8% MAPE, and the linear model was already there.",
        "**Tuning helped boosting but did not beat the simpler model**; that is a result, not a failure.",
        "**Report errors by segment and honestly on average**, and translate coefficients into units people can check.",
    ],
    quiz=[
        Q("Why are the house sales split by date rather than at random?",
          ["A random split would put too few of the expensive houses into the test set", "The model values future listings, so it is tested on later sales",
           "TimeSeriesSplit runs much faster than shuffled K-fold splitting does", "Dates cannot be used as a model feature once rows are shuffled"], 1,
          "A random split lets the model learn from sales that happened after the ones it is tested on, including the market trend, which overstates its accuracy on next month's listings."),
        Q("Twelve houses have areas about 10.76 times too large. What is the right treatment?",
          ["Drop them all, since they are clear outliers", "Repair them with a rule inside the pipeline",
           "Cap every area at its 99th percentile value", "Leave them, because tree models are robust"], 1,
          "The cause is known (square feet typed as square metres) and the rest of each row is valid. A rule in the pipeline repairs them in training and in production alike."),
        Q("Very different models all reach about 8.9% MAPE, and more flexible ones do worse. What does it suggest?",
          ["All the models are underfitting and need many more trees", "The error left is mostly noise; new features matter more",
           "MAPE is the wrong metric here, and RMSE should be used", "The test set is far too small to rank the models reliably"], 1,
          "When models with very different biases converge on the same error, and added flexibility only adds variance, the error left is largely irreducible with the information available."),
        Q("A coefficient on log(price) for quality is 0.045 per grade. What does a one-grade rise do?",
          ["It adds £0.045 to the predicted price", "It multiplies the price by about 1.046",
           "It adds 45% to the predicted price", "It adds 0.045 to the price's standard deviation"], 1,
          "On the log scale effects are multiplicative: exp(0.045) ≈ 1.046, so each grade raises the predicted price by about 4.6%, whatever the house's price."),
    ],
    interview=[
        IQ("core", "How would you validate a house-price model?",
           "Hold out the most recent period as a test set, because the model will value future listings, and use forward-chaining cross-validation inside the training period. Report MAE and MAPE in pounds and percent, with a naive baseline, and break the errors down by neighbourhood and price band. I would also check the top decile separately, since a model on raw prices often under-predicts expensive houses.",
           "Matching the validation to how the model will be used is the core of the answer."),
        IQ("core", "Why model the log of price?",
           "Because effects on price are multiplicative — a better grade or a garage adds a percentage, not a fixed amount — and the target is right-skewed, so errors on expensive houses would dominate a model on raw prices. On the log scale the relationship is closer to linear and the errors are roughly constant in size. `TransformedTargetRegressor` handles the transform and its inverse, so predictions stay in pounds.",
           "Giving the behavioural reason (percentages) as well as the statistical one (skew) is what interviewers want."),
        IQ("advanced", "Your tuned gradient boosting model is worse than linear regression. Do you keep tuning?",
           "Not before checking the noise floor. If several very different models converge on the same error and flexibility only hurts, the remaining error is probably noise or missing information. I would look at the largest residuals to find what the table does not record — condition, views, renovation — and try to add that information. If I did keep tuning, I would watch the gap between CV and test to make sure the search is not overfitting the folds.",
           "Knowing when to stop tuning and look for features instead is the senior answer."),
    ],
)

emit(L, "courses/ml/lessons/12_projects/12.1.js", "Project: House Prices, and the Error No Model Can Remove")
