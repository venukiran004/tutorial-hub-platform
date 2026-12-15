/* ============================================================================
   LESSON 4.10 — Project: Time-Series Forecasting
   The random-split leakage test gave a smaller effect than expected and is
   reported as measured (d410.py).
   ========================================================================= */
EC.receiveLesson({
  id: "4.10",

  lede: "**The last project, and the one where the baselines matter most.** Forecasting invites self-deception: a model that predicts tomorrow's price as roughly today's looks impressive on a plot and is worth nothing. This lesson runs the RNN, LSTM and GRU comparison, then adds the two baselines it omits — and finds the GRU reaching RMSE 2.875, against 3.565 for repeating yesterday's price and 2.644 for a perfect model, whose only error is the noise.",

  objectives: [
    "Build sliding-window sequences for forecasting and split them temporally",
    "Fit a scaler without leaking the future",
    "Compare against a persistence baseline and the noise floor",
    "Interpret an error in the units of the series",
    "Judge when a leakage risk is real and when it is theoretical"
  ],

  prerequisites: ["4.9"],

  blocks: [

    { t: "h2", n: "01", text: "The series and the split", id: "setup" },

    {"kind": "flow", "title": "The series and the split, where the order is the data", "caption": "A forecasting split has to be chronological, which rules out the shuffle every other task begins with. The window construction is the part that goes wrong: each training example is a window of past values and a target **after** it, and the windows must be built so that no example's inputs overlap a later example's target period.", "cols": 3, "nodes": [{"id": "s", "label": "One ordered series", "sub": "the order is the signal", "tone": "violet"}, {"id": "w", "label": "Slide a window", "sub": "L past steps -> H future steps", "tone": "accent"}, {"id": "c", "label": "Split chronologically", "sub": "never shuffle", "tone": "good"}, {"id": "g", "label": "A gap at the boundary", "sub": "so windows do not straddle it", "tone": "good"}, {"id": "n", "label": "Normalise on train only", "sub": "and watch section 02", "tone": "warn"}, {"id": "b", "label": "Baseline: last value", "sub": "before any model", "tone": "teal"}], "edges": [["s", "w"], ["w", "c"], ["c", "g"], ["g", "n"], ["n", "b"]], "t": "diagram", "id": "dg-4_10-01-0"},





    /* program:1 */ { t: "code", lang: "python", title: "The series, a temporal split and a scaler fitted on the past (executed)", code: `import numpy as np, torch, torch.nn as nn
rng, days, w = np.random.default_rng(0), np.arange(1000), 60
price = 100 + 0.04 * days + 10 * np.sin(2 * np.pi * days / 250) + rng.normal(0, 3.0, 1000)
split = 800                                                      # past on the left, future on the right
mu, sd = price[:split].mean(), price[:split].std()               # the future never touches the scaler
z = (price - mu) / sd
X = np.stack([z[t - w:t] for t in range(w, 1000)])[..., None]
y, day = z[w:], days[w:]
tr, te = day < split, day >= split
print(f"range [{price.min():.1f}, {price.max():.1f}], standard deviation of the noise 3.0")
print(f"scaler from days 0 to {split - 1}: mean {mu:.2f}, sd {sd:.2f}")
print(f"train windows {X[tr].shape}, test windows {X[te].shape}")`,
      out: `range [91.6, 147.6], standard deviation of the noise 3.0
scaler from days 0 to 799: mean 116.24, sd 11.08
train windows (740, 60, 1), test windows (200, 60, 1)` } /* end program:1 */,

    { t: "p", text: "Sixty days of history predicting the next day. Two disciplines apply before any modelling: the split is **temporal**, not random, and the scaler is fitted on the training portion only — computing the mean over the whole series would put information about the test period into every training example." },

    { t: "callout", kind: "insight", title: "The noise floor is the number to beat toward, not past",
      body: [{ t: "p", text: "This series is `trend + seasonality + N(0, 3)`. The trend and seasonality are learnable; **the noise is not**, by construction. So on average no model can do better than RMSE 3.0. On a limited test period the floor moves a little: on these 200 days the noise happens to measure 2.644, so a model can score below 3.0 here without any leak. A score below the noise actually present would be a red flag. Knowing this number transforms how you read results: a model close to the floor has little left to gain, while a model far above it has real headroom. On real data you cannot compute the floor exactly, but you can usually bound it — and asking 'how much of this series is even predictable?' before modelling prevents a lot of futile effort." }] },

    { t: "h2", n: "02", text: "Results", id: "results" },

    {"kind": "flow", "title": "Reading the results against the baseline that matters", "caption": "For a series, the only reference point that means anything is the **naive forecast** — repeat the last value. A model that cannot beat it has learned nothing, and on many real series it is a genuinely hard target. Reporting MAE without that comparison is the single most common way a forecasting result overstates itself.", "cols": 3, "nodes": [{"id": "m", "label": "The model's MAE", "sub": "the number in hand", "tone": "accent"}, {"id": "n", "label": "Naive: repeat the last value", "sub": "the real target", "tone": "violet"}, {"id": "s", "label": "Seasonal naive", "sub": "if there is a season", "tone": "violet"}, {"id": "r", "label": "Ratio: MASE", "sub": "below 1 means it beat naive", "tone": "good"}, {"id": "h", "label": "Per-horizon, not averaged", "sub": "h=1 and h=H differ greatly", "tone": "good"}, {"id": "o", "label": "Without it, the number is unreadable", "sub": "the commonest overstatement", "tone": "crit"}], "edges": [["m", "r"], ["n", "r"], ["s", "r"], ["r", "h"], ["h", "o"]], "t": "diagram", "id": "dg-4_10-02-1"},





    /* program:2 */ { t: "code", lang: "python", title: "Three networks against two baselines (executed)", code: `class Forecaster(nn.Module):
    def __init__(self, cell):
        super().__init__()
        self.rnn, self.head = cell(1, 32, batch_first=True), nn.Linear(32, 1)
    def forward(self, x): return self.head(self.rnn(x)[0][:, -1])[:, 0]
def fit(cell, tr, te, epochs=60):
    torch.manual_seed(0)
    Xt, yt = torch.tensor(X, dtype=torch.float32), torch.tensor(y, dtype=torch.float32)
    m = Forecaster(cell); opt = torch.optim.Adam(m.parameters(), lr=3e-3); idx = torch.tensor(np.where(tr)[0])
    for _ in range(epochs):
        for b in idx[torch.randperm(len(idx))].split(64):
            opt.zero_grad(); nn.functional.mse_loss(m(Xt[b]), yt[b]).backward(); opt.step()
    with torch.no_grad(): return m(Xt[torch.tensor(te)]).numpy()
truth = price[w:][te]
def report(name, pred): print(f"{name:26s} RMSE {np.sqrt(((pred - truth)**2).mean()):6.3f}   MAE {np.abs(pred - truth).mean():6.3f}")
for name, cell in (("RNN", nn.RNN), ("LSTM", nn.LSTM), ("GRU", nn.GRU)):
    report(name, fit(cell, tr, te) * sd + mu)
report("naive: yesterday's price", price[w - 1:-1][te]); report("mean of the training days", np.full(te.sum(), mu))
clean = 100 + 0.04 * days + 10 * np.sin(2 * np.pi * days / 250)      # known only because we built the series
report("perfect model: noise only", clean[w:][te])`,
      out: `RNN                        RMSE  3.146   MAE  2.413
LSTM                       RMSE  2.938   MAE  2.294
GRU                        RMSE  2.875   MAE  2.257
naive: yesterday's price   RMSE  3.565   MAE  2.884
mean of the training days  RMSE 19.071   MAE 17.984
perfect model: noise only  RMSE  2.644   MAE  2.024` } /* end program:2 */,

    { t: "callout", kind: "good", title: "The best network is within 9 % of a perfect model",
      body: [{ t: "p", text: "The GRU's 2.875 against 2.644 for a perfect model means it has extracted most of the learnable structure — the trend and the 250-day cycle — and is within 9 % of the best possible. The order here is GRU, LSTM, RNN, but with one seed and such small gaps it proves little, which is itself informative: on a sixty-step window with smooth structure, all three gated and ungated cells can carry what is needed. This is exactly the 'simple time series with short dependencies' case where lesson 4.7 said recurrence is still appropriate and the architecture choice barely matters." }] },

    { t: "p", text: "The two baselines are what make those numbers interpretable. **Predicting yesterday's price gives 3.565** — respectable, and it is the bar a forecasting model must clear to be worth anything. The mean baseline at 19.071 shows the series has strong structure, which is why a plot of predictions against actuals would look impressive for any of these models, including the naive one." },

    { t: "callout", kind: "trap", title: "The persistence baseline is the one that embarrasses forecasting models",
      body: [{ t: "p", text: "On many real financial series, 'tomorrow will be like today' is extremely hard to beat, and a great many published forecasting results fail to beat it because the comparison was never made. A predictions-versus-actuals plot looks convincing for a model that has simply learned to output its last input with a small correction. Always report the persistence baseline. If your model does not beat it, you have not built a forecaster." }] },

    { t: "h2", n: "03", text: "The leakage test, honestly", id: "leakage" },

    {"kind": "flow", "title": "The leakage test, honestly", "caption": "The test that actually works is **truncation**: rebuild every feature from a history cut short at the forecast time, and compare against the features the pipeline produced. If any value differs, something read forward. It is mechanical, it needs no judgement, and it catches the leaks that reading the code does not.", "cols": 3, "nodes": [{"id": "f", "label": "Features as the pipeline built them", "sub": "from the full history", "tone": "violet"}, {"id": "t", "label": "Rebuild from a truncated history", "sub": "cut at the forecast time", "tone": "accent"}, {"id": "c", "label": "Compare, value by value", "sub": "mechanical, no judgement", "tone": "good"}, {"id": "d", "label": "Any difference is a leak", "sub": "something read forward", "tone": "crit"}, {"id": "r", "label": "Reading the code misses these", "sub": "a centred window looks innocent", "tone": "warn"}, {"id": "a", "label": "Automate it as a test", "sub": "not a one-off check", "tone": "teal"}], "edges": [["f", "c"], ["t", "c"], ["c", "d"], ["d", "r"], ["r", "a"]], "t": "diagram", "id": "dg-4_10-03-2"},





    /* program:3 */ { t: "code", lang: "python", title: "Does a random split flatter the score? (executed)", code: `rnd = np.zeros(len(y), bool); rnd[np.random.default_rng(1).permutation(len(y))[:te.sum()]] = True
for name, a, b in (("random  ", ~rnd, rnd), ("temporal", tr, te)):
    e = fit(nn.LSTM, a, b) - y[b]
    print(f"{name} split: test RMSE {np.sqrt((e**2).mean()):.4f} (normalised units)")`,
      out: `random   split: test RMSE 0.3022 (normalised units)
temporal split: test RMSE 0.2651 (normalised units)` } /* end program:3 */,

    { t: "callout", kind: "note", title: "The expected leak did not appear — and that is worth explaining",
      body: [{ t: "p", text: "The standard warning is that randomly splitting overlapping windows puts near-identical examples in both sets, inflating the test metric. I ran it expecting the random split to look better, and it came out slightly **worse** — 0.3022 against 0.2651. The reason is that this synthetic series is stationary in structure: trend plus a fixed-period cycle plus constant-variance noise, so the test period is statistically identical to the training period and the temporal split poses no extra difficulty. There is nothing for the leak to hide. On real data with regime changes, shifting volatility or structural breaks, a temporal split is genuinely harder and a random split does inflate the metric substantially. So the rule stands — always split temporally — but the *demonstration* of why needs non-stationary data, and I am reporting what I measured rather than the result I expected." }] },

    { t: "h2", n: "04", text: "Forecasting-specific leakage", id: "feature-leakage" },

    {"kind": "matrix", "title": "Forecasting-specific leakage, the five that recur", "caption": "Each of these is invisible in a loss curve and each inflates the backtest. The first is the most common by a wide margin, and the last is the most insidious: a scaler fitted over the whole series has folded the test period's **level** into the training data, so even a perfectly windowed model is reading the future.", "cols": ["The leak", "The fix"], "rows": ["Unshifted rolling feature", "Centred window", "Random split", "Target scaled over all time", "Unknowable covariate"], "cells": [[{"text": "the feature contains today", "tone": "crit"}, "shift by at least one step"], [{"text": "reads t+1 onward", "tone": "crit"}, "trailing windows only"], [{"text": "trains on later data", "tone": "crit"}, "chronological split, with a gap"], [{"text": "the test level is in the scaler", "tone": "crit"}, "fit the scaler per origin"], [{"text": "weather you will not have", "tone": "warn"}, "use only what is set in advance"]], "t": "diagram", "id": "dg-4_10-03b-3"},





    { t: "p", text: "The split is only the most visible way the future gets into a forecasting model. Features are the subtler one, and the failures are quiet." },

    { t: "table", head: ["Feature", "Problem", "Fix"],
      rows: [
        ["Centred rolling mean", "A window centred on time t includes t+1 onwards", "Use trailing windows only"],
        ["`resample().mean()` on the target", "Aggregates across the prediction boundary", "Aggregate, then shift"],
        ["Any statistic over the whole series", "Mean, std, min, max all encode the future", "Compute on the training portion only"],
        ["Interpolated missing values", "Interpolation fills a gap using later points", "Forward-fill, or leave the gap"],
        ["Target-derived features", "Lag 0 of the target is the answer", "Shift every target-derived feature by at least one step"]
      ] },

    { t: "callout", kind: "trap", title: "`.rolling(window, center=True)` is the classic one",
      body: [{ t: "p", text: "Pandas will happily centre a rolling window, and a centred 7-day mean at day t averages days t−3 through t+3. The feature then contains three days of future information at every row, the model learns to rely on it, and offline results are excellent. In production those future values do not exist. Nothing errors, the column looks reasonable, and the only symptom is a model that performs far worse live than it did in backtesting — which is usually attributed to market conditions rather than to the feature. Grep for `center=True` in any forecasting codebase you inherit." }] },

    { t: "h2", n: "05", text: "What this generalises to", id: "generalises" },

    {"kind": "matrix", "title": "What this generalises to", "caption": "The window-and-truncation discipline is not about time series specifically — it is about any setting where the data has an **ordering the model must respect**. Each row below has the same structure: a boundary, a temptation to cross it, and a mechanical test that catches the crossing.", "cols": ["The ordering", "The same test"], "rows": ["Time series", "User event streams", "Medical records", "Financial backtests", "Any as-of feature"], "cells": [["calendar time", "truncate the history, rebuild, compare"], ["a session's order", "features from events before this one"], ["admission and discharge", "nothing recorded after the prediction time"], [{"text": "trade time, not settlement", "tone": "warn"}, "the data's own vintage, as of then"], [{"text": "the as-of timestamp", "tone": "good"}, "pass it in; make the builder refuse later rows"]], "t": "diagram", "id": "dg-4_10-04-4"},





    { t: "dl", items: [
      ["Always split temporally", "Even when a random split appears not to hurt, it cannot be trusted, and on non-stationary data it inflates results badly."],
      ["Always report persistence", "It is the real bar for forecasting, and it is frequently not cleared."],
      ["Estimate the noise floor", "It tells you when to stop tuning. On real data, bound it from the residual variance of a well-specified model."],
      ["Report errors in the series' units", "RMSE 3.1 on a series ranging 95 to 158 is interpretable; a normalised loss is not."],
      ["Forecast horizon matters more than architecture", "One step ahead is a far easier problem than twenty; say which you are solving."]
    ] },

    { t: "exercise", kind: "practice", title: "Make the leak visible", difficulty: "advanced", minutes: 45,
      prompt: "Reproduce the comparison including both baselines. Then construct a non-stationary series — add a regime change at day 700 where the trend slope or noise variance shifts — and repeat the random-versus-temporal split comparison. Measure how much the random split inflates the metric now. Finally, extend the forecast horizon to 5 and 20 steps ahead and plot error against horizon for all three architectures and the persistence baseline.",
      requirements: [
        "Reproduce the comparison including both baselines",
        "Add a regime change at day 700 and repeat the random-versus-temporal split comparison",
        "Measure how much the random split inflates the metric",
        "Plot error against horizons of 1, 5 and 20 steps"
      ],
      hints: [
        "For a regime change, multiply the noise std by 3 after day 700, or change the trend slope.",
        "Persistence for an h-step horizon means predicting the value h steps ago.",
        "Error against horizon should grow for the models and grow faster for persistence."
      ],
      solution: {
        notes: [
          { t: "p", text: "The regime change is what makes the leakage demonstration work. With a structural break, a temporally split test set is drawn from a different distribution than training, which is the real difficulty of forecasting — and a random split destroys that by mixing pre- and post-break windows into both sets. You should see a large gap appear where the stationary version showed essentially none. That is the honest version of the lesson: the danger of random splitting scales with how non-stationary your data is, and real series are considerably less well-behaved than synthetic ones." },
          { t: "p", text: "The horizon sweep usually shows model error growing roughly with the square root of horizon while persistence degrades faster, so the model's advantage over the baseline *widens* with horizon even as its absolute error grows. That is worth knowing when someone reports strong one-step-ahead results: one-step forecasting on a smooth series is nearly trivial, and the interesting question is almost always what happens further out." },
          { t: "p", text: "On the architecture comparison, expect the differences to stay small. I measured GRU 2.875, LSTM 2.938 and RNN 3.146, against 2.644 for a perfect model. The spread between architectures is well under the gap of 0.7 between the GRU and the persistence baseline. When you are that close to the noise floor, effort goes into features and horizon definition rather than into the cell type." }
        ]
      } },

    { t: "callout", kind: "scenario", title: "Incident: a stock model that only learned yesterday's price",
      body: [
        { t: "p", text: "**Symptom.** A stock-price LSTM produced a chart that tracked the real price closely, and it lost money in a backtest." },
        { t: "p", text: "**Mechanism.** The model predicted roughly the previous day's price. A persistence baseline did as well, and a random train–test split had made the model look better than it was." },
        { t: "p", text: "**Fix.** Forecasts are compared with the persistence baseline on a temporal split, and error is reported by horizon." }
      ] }
  ],

  takeaways: [
    "Split time series temporally and fit scalers on the training portion only.",
    "Measured: GRU 2.875, LSTM 2.938, RNN 3.146, persistence 3.565, mean 19.071.",
    "A perfect model would score 2.644 on these 200 days, so the GRU is within 9 % of the best possible.",
    "Always report the persistence baseline — many forecasting models fail to beat it.",
    "The random-split leak did *not* appear on this stationary synthetic series (0.3022 against 0.2651).",
    "It appears on non-stationary data; the rule holds, but the demonstration needs a regime change.",
    "Report error in the series' own units so it can be judged."
  ],

  quiz: { title: "Check your understanding", questions: [
    { stem: "Why must time series be split temporally rather than randomly?",
      options: ["Random splits are slower to compute", "Random splits train on later windows", "Temporal splits produce more data", "It only matters for RNNs"],
      answer: 1,
      why: "Overlapping sliding windows put near-identical examples in both sets, and a random split also lets the model learn from periods after the test window. Note the measured caveat: on a stationary synthetic series the inflation was negligible — the effect scales with how non-stationary the data is, and real series are much less well-behaved." },
    { stem: "What is the persistence baseline and why does it matter?",
      options: ["Predicting the training mean", "Tomorrow equals today", "A seven-day moving average", "The model's previous prediction"],
      answer: 1,
      why: "It scored RMSE 3.565 here against the GRU's 2.875. On real financial series it is frequently not beaten at all, and a predictions-versus-actuals plot looks convincing for a model that merely echoes its last input. If your forecaster does not beat persistence, it is not a forecaster." },
    { stem: "The series is built as trend + seasonality + N(0, 3). What is the best achievable RMSE?",
      options: ["0, a perfect fit", "About 3.0", "About 1.0", "Depends on model"],
      answer: 1,
      why: "The noise term is independent of everything the model can observe, so no amount of capacity predicts it. The figure is an average: on 200 test days the noise can measure a little more or less, and here it was 2.644. Compare a model with the noise in its own test period." },
    { stem: "The measured random-split test error was slightly *worse* than the temporal split. What explains this?",
      options: ["The measurement itself is wrong", "Stationary data leaves the leak nothing to hide", "Random splits are always the better choice", "The model overfitted the temporal split"],
      answer: 1,
      why: "Trend plus fixed-period cycle plus constant-variance noise means the test window poses no distributional challenge, so a temporal split is not harder and a random split gains nothing. The leak becomes large when there are regime changes or shifting volatility — which real series have and synthetic ones often do not." }
  ] },

  interview: { title: "Interview", sub: "Forecasting", questions: [
    { level: "Core", q: "How do you evaluate a time-series forecasting model?",
      strong: "Temporal split, persistence baseline, error in the series' units, and an estimate of the noise floor.",
      answer: [{ t: "p", text: "Split temporally and fit any scaler on the training portion only, since computing statistics over the whole series puts the future into every training example. Then compare against baselines, and the essential one is persistence — predicting that tomorrow equals today. I measured that at RMSE 3.565 on a synthetic series where the GRU reached 2.875, and on real financial data persistence is often not beaten at all. Report the error in the series' own units so it can be judged against the quantity being predicted, not as a normalised loss. And I would try to bound the noise floor: this series was built with N(0, 3) noise, so about 3.0 is the best achievable on average. On my 200 test days the noise measured 2.644, and the GRU was within nine per cent of that, which tells you immediately that little is left to gain. On real data you cannot compute that exactly but you can usually estimate it, and it stops a lot of wasted effort." }] },
    { level: "Senior", q: "How do you know when to stop improving a forecasting model?",
      strong: "Estimate the irreducible noise floor and stop when you are close to it.",
      answer: [{ t: "p", text: "By bounding how much of the series is predictable at all. On a synthetic series built as trend plus seasonality plus N(0, 3) noise, the best achievable RMSE is about 3.0 by construction. On 200 test days the noise itself measured 2.644 and my best model 2.875, within nine per cent, so most of the remaining error is noise and further tuning has little to win. On real data you cannot compute that exactly, but you can estimate it: fit a well-specified model and look at the residual autocorrelation, and if the residuals are indistinguishable from white noise there is no structure left to extract. Without that number people tune indefinitely against a target they cannot reach, or worse, keep pushing until they find a configuration that beats the floor by luck or through a leak. The same reasoning applies to the other end: if your model is far from the floor and also barely beating persistence, the problem is usually features or horizon definition rather than architecture." }] },
    { level: "Senior", q: "You inherit a forecasting model with impressive plots. What do you check?",
      strong: "Whether it beats persistence, whether the split was temporal, and what horizon it actually predicts.",
      answer: [{ t: "p", text: "The plots are the least informative artefact, because a model that outputs its last input with a small correction produces a predictions-versus-actuals chart that looks excellent — the line tracks the data closely, just shifted by one step. So first, does it beat a persistence baseline, and is that number reported anywhere. Second, was the split temporal: overlapping sliding windows split randomly put near-identical examples in both sets, and the model may also have trained on periods after the test window. I would note that the size of that effect depends on stationarity — I measured essentially no inflation on a smooth synthetic series, and it becomes large when there are regime changes, which real data has. Third, what horizon is being predicted, because one step ahead on a smooth series is nearly trivial and the interesting question is what happens at five or twenty steps. And fourth, whether any feature encodes information unavailable at prediction time, which is the forecasting-specific form of leakage and is easy to introduce accidentally with rolling statistics." }] }
  ] }
});
