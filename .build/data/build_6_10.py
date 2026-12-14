"""Lesson 6.10 — Plots for Diagnosis: Seeing What Is Wrong."""
import json

from mk import (CALLOUT, DL, EX, GRID, H2, IQ, P, PLOT, Q, TABLE, code, emit, lesson, run, solution)

DELIVERY = r'''
import numpy as np
import pandas as pd

rng = np.random.default_rng(3)
n_dom, n_int = 1400, 600
orders = pd.DataFrame({
    "route": ["domestic"] * n_dom + ["international"] * n_int,
    "delivery_days": np.concatenate([rng.gamma(4, 0.5, n_dom), rng.normal(9, 1.2, n_int)]).round(1).clip(0.5),
})
d = orders["delivery_days"]
q1, med, q3 = d.quantile([0.25, 0.5, 0.75])
print(f"median {med:.1f}  IQR {q1:.1f}-{q3:.1f}  mean {d.mean():.1f}  share > 6 days {(d > 6).mean():.0%}")
print(orders.groupby("route")["delivery_days"].median().to_dict())
'''

DELIVERY_PLOTDATA = DELIVERY + r'''
import json
edges = np.arange(0, 14.5, 0.5)
h_all, _ = np.histogram(d, edges)
h_dom, _ = np.histogram(orders.loc[orders.route == "domestic", "delivery_days"], edges)
iqr = q3 - q1
lo_w = float(d[d >= q1 - 1.5 * iqr].min()); hi_w = float(d[d <= q3 + 1.5 * iqr].max())
print(json.dumps({"edges": edges.tolist(), "all": h_all.tolist(), "dom": h_dom.tolist(),
                  "box": [float(q1), float(med), float(q3), lo_w, hi_w]}))
'''

UNITS = r'''
import numpy as np
import pandas as pd

rng = np.random.default_rng(11)
amount = rng.lognormal(3.6, 0.6, 3000).round(2)          # order values in dollars
legacy = rng.random(3000) < 0.12                           # one legacy system sends cents
recorded = np.where(legacy, amount * 100, amount)
s = pd.Series(recorded)
print(s.describe().round(1).to_dict())
logs = np.log10(s)
print("share between 10^3 and 10^5:", f"{((logs > 3) & (logs < 5)).mean():.1%}")
fixed = s.where(s < 1000, s / 100)                         # the fix, once the cause is known
print("after the fix:", fixed.describe().round(1)[["mean", "50%", "max"]].to_dict())
'''

UNITS_PLOTDATA = UNITS + r'''
import json
lin_edges = np.linspace(0, 40000, 21)
log_edges = np.arange(0, 5.01, 0.2)
print(json.dumps({"lin_edges": lin_edges.tolist(), "lin": np.histogram(s, lin_edges)[0].tolist(),
                  "log_edges": log_edges.tolist(), "log": np.histogram(logs, log_edges)[0].tolist(),
                  "fixed": np.histogram(np.log10(fixed), log_edges)[0].tolist()}))
'''

MISSING = r'''
import numpy as np
import pandas as pd

rng = np.random.default_rng(5)
n = 4000
signups = pd.DataFrame({
    "week": rng.integers(1, 9, n),
    "channel": rng.choice(["web", "app", "store"], n, p=[0.5, 0.3, 0.2]),
})
signups["email"] = np.where(rng.random(n) < 0.03, None, "x@y.z")
signups["income"] = np.where(rng.random(n) < np.where(signups["week"] >= 6, 0.62, 0.04), np.nan, 1.0)
signups["referral"] = np.where(signups["channel"] == "store", None, np.where(rng.random(n) < 0.05, None, "r"))
cols = ["email", "income", "referral"]

print("overall missing rate:", signups[cols].isna().mean().round(2).to_dict())
by_week = signups[cols].isna().groupby(signups["week"]).mean().round(2)
print(by_week.T.to_string())
print(signups[cols].isna().groupby(signups["channel"]).mean().round(2).to_string())
'''

MISSING_PLOTDATA = MISSING + r'''
import json
bc = signups[cols].isna().groupby(signups["channel"]).mean().round(2)
print(json.dumps({"overall": signups[cols].isna().mean().round(2).tolist(),
                  "week": by_week.T.values.tolist(), "weeks": by_week.index.tolist(),
                  "chan": bc.T.values.tolist(), "chans": bc.index.tolist()}))
'''

ANSCOMBE = r'''
import numpy as np

# Anscombe's quartet (1973): four datasets built to share their summary statistics.
x = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5]
sets = {
    "I":   (x, [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68]),
    "II":  (x, [9.14, 8.14, 8.74, 8.77, 9.26, 8.10, 6.13, 3.10, 9.13, 7.26, 4.74]),
    "III": (x, [7.46, 6.77, 12.74, 7.11, 7.81, 8.84, 6.08, 5.39, 8.15, 6.42, 5.73]),
    "IV":  ([8, 8, 8, 8, 8, 8, 8, 19, 8, 8, 8], [6.58, 5.76, 7.71, 8.84, 8.47, 7.04, 5.25, 12.50, 5.56, 7.91, 6.89]),
}
for name, (a, b) in sets.items():
    a, b = np.array(a, float), np.array(b)
    slope, icept = np.polyfit(a, b, 1)
    print(f"{name:4s} mean x {a.mean():.1f}  mean y {b.mean():.2f}  var y {b.var(ddof=1):.2f}  "
          f"r {np.corrcoef(a, b)[0, 1]:.3f}  fit y = {icept:.2f} + {slope:.3f}x")
'''

ANSCOMBE_PLOTDATA = ANSCOMBE + r'''
import json
print(json.dumps({k: [list(map(float, a)), list(map(float, b))] for k, (a, b) in sets.items()}))
'''

MPL = r'''
import matplotlib
matplotlib.use("Agg")                     # draw to a file, no window
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

rng = np.random.default_rng(3)
df = pd.DataFrame({"route": ["domestic"] * 1400 + ["international"] * 600,
                   "days": np.concatenate([rng.gamma(4, 0.5, 1400), rng.normal(9, 1.2, 600)]).clip(0.5),
                   "amount": rng.lognormal(3.6, 0.6, 2000)})
df.loc[rng.choice(2000, 240, replace=False), "amount"] *= 100

fig, ax = plt.subplots(2, 2, figsize=(10, 7), layout="constrained")
ax[0, 0].hist(df["days"], bins=28)
ax[0, 0].set(title="Histogram: two humps", xlabel="delivery days", ylabel="orders")
ax[0, 1].boxplot([df.loc[df.route == r, "days"] for r in ["domestic", "international"]],
                 tick_labels=["domestic", "international"])
ax[0, 1].set(title="Box plot per group, not overall", ylabel="delivery days")
ax[1, 0].hist(np.log10(df["amount"]), bins=30)
ax[1, 0].set(title="log10(amount): a second hump 2 decades up", xlabel="log10(amount)")
ax[1, 1].imshow(df[["days", "amount"]].assign(gap=np.nan).isna().T, aspect="auto", interpolation="none")
ax[1, 1].set(title="Missingness map: rows across, columns down", yticks=[0, 1, 2],
             yticklabels=["days", "amount", "gap"])
fig.savefig("diagnostics.png", dpi=110)

from pathlib import Path
print([a.get_title() for a in fig.axes])
print("saved:", Path("diagnostics.png").stat().st_size > 10_000)
'''

EXSOL = r'''
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd


def missing_by_period(df: pd.DataFrame, date_col: str, freq: str = "W") -> pd.DataFrame:
    """Missing rate of every other column, one row per period."""
    cols = [c for c in df.columns if c != date_col]
    period = df[date_col].dt.to_period(freq)
    return df[cols].isna().groupby(period).mean()


def missing_shifts(rates: pd.DataFrame, baseline: int = 4, jump: float = 0.10) -> dict:
    """Columns whose latest missing rate exceeds the mean of the `baseline` periods before it by `jump`."""
    if len(rates) < baseline + 1:
        raise ValueError(f"need at least {baseline + 1} periods, got {len(rates)}")
    base = rates.iloc[-baseline - 1:-1].mean()
    latest = rates.iloc[-1]
    delta = latest - base
    return {c: (round(float(base[c]), 3), round(float(latest[c]), 3))
            for c in delta[delta > jump].sort_values(ascending=False).index}


def plot_missing(rates: pd.DataFrame, path: str) -> plt.Figure:
    fig, ax = plt.subplots(figsize=(8, 0.5 + 0.4 * rates.shape[1]), layout="constrained")
    im = ax.imshow(rates.T.values, aspect="auto", vmin=0, vmax=1, cmap="Greys")
    ax.set(yticks=range(rates.shape[1]), yticklabels=rates.columns,
           xticks=range(len(rates)), xticklabels=[str(p) for p in rates.index],
           title="Missing rate by period")
    ax.tick_params(axis="x", labelrotation=90)
    fig.colorbar(im, ax=ax, label="share missing")
    fig.savefig(path, dpi=100)
    return fig


# ---- tests -----------------------------------------------------------------
rng = np.random.default_rng(0)
n = 6000
dates = pd.Timestamp("2026-01-05") + pd.to_timedelta(rng.integers(0, 70, n), unit="D")
late = dates >= pd.Timestamp("2026-03-09")
df = pd.DataFrame({
    "signup": dates,
    "email": np.where(rng.random(n) < 0.03, None, "e"),
    "income": np.where(rng.random(n) < np.where(late, 0.55, 0.05), np.nan, 1.0),
    "phone": np.where(rng.random(n) < 0.20, None, "p"),       # always 20% missing: not a shift
})
rates = missing_by_period(df, "signup")
print(rates.round(2).tail(3).to_string())
shifts = missing_shifts(rates)
print(shifts)

assert list(rates.columns) == ["email", "income", "phone"]
assert set(shifts) == {"income"}                    # phone is high but steady; email is low and steady
assert shifts["income"][1] > 0.45
assert missing_shifts(rates.iloc[:-1]) == {}        # before the change, nothing fires
try:
    missing_shifts(rates.iloc[:3])
    raise AssertionError("too few periods should raise")
except ValueError:
    pass
fig = plot_missing(rates, "missing.png")
assert len(fig.axes) == 2                            # the heatmap and its colour bar
print("all checks passed")
'''


def data(src):
    return json.loads(run(src).strip().splitlines()[-1])


dv = data(DELIVERY_PLOTDATA)
un = data(UNITS_PLOTDATA)
ms = data(MISSING_PLOTDATA)
an = data(ANSCOMBE_PLOTDATA)


def hist_bars(edges, counts, tone, scale=1.0):
    return [{"x0": edges[i], "x1": edges[i + 1], "y": c * scale, "tone": tone} for i, c in enumerate(counts) if c]


q1, med, q3, lw, hw = dv["box"]
BOXY = max(dv["all"]) * 1.12


def box(y, h, tone="warn"):
    return {"regions": [{"rings": [[[q1, y - h], [q3, y - h], [q3, y + h], [q1, y + h]]], "tone": tone, "opacity": 0.25, "stroke": True}],
            "segs": [{"x1": med, "y1": y - h, "x2": med, "y2": y + h, "tone": tone},
                     {"x1": lw, "y1": y, "x2": q1, "y2": y, "tone": tone},
                     {"x1": q3, "y1": y, "x2": hw, "y2": y, "tone": tone}]}


dom = dv["dom"]
intl = [a - b for a, b in zip(dv["all"], dom)]
e = dv["edges"]
delivery_plot = PLOT(
    "One column, a box plot and a histogram", "Bars are the counts of `delivery_days` in half-day bins, computed from the block above; the box drawn over them is that column's quartiles and whiskers.",
    [
        {"label": "box plot", **box(BOXY, max(dv["all"]) * 0.05),
         "note": f"**The box plot alone: median {med:.1f} days, box from {q1:.1f} to {q3:.1f}, whiskers out to {hw:.1f}.** It says 'mostly two to eight days, slightly skewed'. Nothing in it suggests two kinds of order."},
        {"label": "histogram", "bars": hist_bars(e, dv["all"], "accent"), **box(BOXY, max(dv["all"]) * 0.05),
         "note": "**The histogram of the same values has two humps** and an almost empty gap between them. The box plot's quartiles fall in different humps, so the box spans the near-empty gap between them — a range where few orders actually are."},
        {"label": "split by route", "bars": hist_bars(e, dom, "teal") + [{"x0": e[i], "x1": e[i + 1], "y": c, "tone": "violet"} for i, c in enumerate(intl) if c],
         "note": "**Coloured by route, the humps are two populations**: domestic orders (teal) around two days and international ones (violet) around nine. Any summary of the pooled column — mean, median, an outlier rule — describes neither."},
    ],
    xlim=(0, 14), ylim=(0, BOXY * 1.12), xlabel="delivery days", ylabel="orders per half-day bin", hint="Step from the box plot to the histogram.")

le, lg = un["log_edges"], un["log"]
units_linear = PLOT(
    "Order amounts on a linear scale", "Counts from the block above, in bins of 2,000.",
    [{"label": "linear", "bars": hist_bars([x / 1000 for x in un["lin_edges"]], un["lin"], "accent"),
      "note": f"**On a linear scale, {un['lin'][0]:,} of the 3,000 orders fall in the first bar**, below 2,000, with a thin tail out to tens of thousands. It looks like a skewed column with some large orders."}],
    xlim=(0, 40), ylim=(0, un["lin"][0] * 1.1), xlabel="amount, thousands", ylabel="orders per bin")
units_plot = PLOT(
    "The same amounts on a log scale, before and after the fix", "Counts of log10(amount) in bins of 0.2 from the block above: each unit on the x-axis is a factor of ten.",
    [
        {"label": "log10", "bars": hist_bars(le, lg, "accent"),
         "note": "**On a log scale there are two humps exactly two decades apart.** A gap of a factor of 100 between two otherwise identical shapes is the signature of a unit error: one source records cents."},
        {"label": "after the fix", "bars": hist_bars(le, un["fixed"], "good"),
         "note": "**After dividing the second population by 100, one hump remains.** The fix came from the shape, not from an outlier rule — which would have clipped the cent-valued orders and kept them wrong."},
    ],
    xlim=(0, 5), ylim=(0, max(max(lg), max(un["fixed"])) * 1.1), xlabel="log10(amount)",
    ylabel="orders per bin", hint="Step from before to after.")


def pct(v):
    return f"{v:.0%}"


cols = ["email", "income", "referral"]
missing_grid = GRID(
    "Missing rates: overall, by week, by channel", "Each frame is a table the block above printed. Cells are the share of rows missing in that column.",
    [
        {"cells": [[pct(v) for v in ms["overall"]]], "colLabels": cols, "rowLabels": ["all rows"],
         "note": "**The overall rate says `income` and `referral` are each about 25% missing.** Both look like ordinary gaps to impute."},
        {"cells": [[pct(v) for v in row] for row in ms["week"]], "colLabels": [f"wk {w}" for w in ms["weeks"]], "rowLabels": cols,
         "note": "**By week, `income` jumps from about 4% to about 60% in week 6** — the week the sign-up form made it optional. That is a change in the process, not random gaps; imputing it as if it were would invent incomes for more than half of recent users."},
        {"cells": [[pct(v) for v in row] for row in ms["chan"]], "colLabels": ms["chans"], "rowLabels": cols,
         "note": "**By channel, `referral` is missing for every store sign-up and about 5% elsewhere.** The store has no referral field. Missing here means 'not applicable', and the right encoding is a category, not an imputed value."},
    ], hint="Step from the overall rate to the breakdowns.")

ATONES = {"I": "accent", "II": "teal", "III": "violet", "IV": "warn"}


def fitline(tone):
    return {"pts": [[2, 3 + 0.5 * 2], [20, 3 + 0.5 * 20]], "tone": tone, "dash": True}


anscombe_plot = PLOT(
    "Anscombe's quartet", "The four datasets from the block above, each with its least-squares line (dashed), which is y = 3.00 + 0.500x for all four.",
    [{"label": k, "points": [{"x": x, "y": y, "tone": ATONES[k]} for x, y in zip(*an[k])], "series": [fitline("muted")],
      "note": note}
     for k, note in [
         ("I", "**Set I is what the numbers suggest**: a noisy linear relationship, r = 0.816."),
         ("II", "**Set II is a smooth curve.** The correlation is the same, but a straight line is the wrong model; a quadratic fits it almost exactly."),
         ("III", "**Set III is a perfect line with one outlier.** Without the point at x = 13 the correlation would be almost exactly 1; with it, the fitted slope is pulled too steep."),
         ("IV", "**Set IV has no relationship at all**: ten points share x = 8, and one point at x = 19 creates the entire correlation by itself."),
     ]],
    xlim=(2, 20), ylim=(2, 14), xlabel="x", ylabel="y", hint="Step through the four datasets.")

blocks = [
    H2("01", "choose", "Choose the chart from the question"),
    P("**A diagnostic plot answers one question about the data, and the question decides the chart.** These plots are for you, not for a report: they are fast, unstyled, and drawn to find out what is wrong before any statistic is trusted. Summary statistics compress a column into a few numbers, and the compression hides exactly the structure that causes bugs — two populations, a unit error, a gap that started on a date."),
    TABLE(["Question", "Chart", "What it reveals that a summary hides"],
          [["What shape is this column?", "Histogram (vary the bin width); log scale for money and counts", "Several humps, a spike at a sentinel value, a unit error"],
           ["How do groups compare?", "Box or violin plot per group; overlaid histograms", "A shift in one group; different spreads"],
           ["How do two numbers relate?", "Scatter plot; hexbin when there are many points", "Curves, clusters, a single point that creates the correlation"],
           ["Where are values missing?", "Missingness map, or missing rate by time and by group", "Gaps that start on a date or belong to one source"],
           ["How does a value move over time?", "Line plot of a count or rate per period", "Breaks, duplicated loads, missing days"],
           ["Which features move together?", "Correlation heatmap, then scatter the strong pairs", "Redundant features; pairs worth looking at"],
           ["Did the cleaning do what I meant?", "The same chart before and after", "Values clipped that were real; a fix applied to the wrong rows"]],
          caption="pandas' `.plot`, matplotlib and seaborn draw all of these. The skill is in choosing the view, not the library."),

    H2("02", "shape", "Shape: what a box plot cannot show"),
    P("**A box plot draws five numbers. A histogram draws the distribution.** When a column mixes two populations, the five numbers can describe a shape that no row actually has."),
    code("delivery times: summary statistics", DELIVERY,
         caption="**The summary says median 2.5 days, mean 4.1.** Neither describes a typical order: domestic orders take about two days and international ones about nine, as the per-route medians show."),
    delivery_plot,
    CALLOUT("trap", "An outlier rule on a mixed column",
            "Apply a 1.5 × IQR rule to the pooled delivery times and it flags nothing, because the quartiles straddle both humps. Apply it to a column where one population is small and the rule flags that whole population as outliers. Split by the variable that defines the populations first, then look for outliers within each."),

    H2("03", "scale", "Scale: the log axis finds unit errors"),
    P("**Money, counts, durations and sizes usually span several orders of magnitude, and a linear axis squeezes almost everything into the first bar.** A log axis spreads them out, and a mistake in units — cents for dollars, milliseconds for seconds, grams for kilograms — shows up as a copy of the main shape shifted by an exact power of ten."),
    code("order amounts with one source sending cents", UNITS,
         caption="**The describe output shows a mean of 559 against a median of 41 and a maximum in the tens of thousands — consistent with a skewed column with large orders.** The log10 share says about 11% of orders sit between 1,000 and 100,000, which is the legacy source's share. Once the cause is known, dividing those by 100 brings the maximum down below 1,000."),
    units_linear,
    units_plot,
    CALLOUT("insight", "A gap that is an exact power of ten is a units problem",
            "Real distributions do not produce a second copy of themselves exactly 100 times larger. When a log histogram shows that, ask which source, device or field produced the second hump, and fix the units at that source rather than clipping."),

    H2("04", "missing", "Missingness: where and when, not just how much"),
    P("**A column's overall missing rate is one number, and it hides the two things you need: when the gaps started and which rows they belong to.** Break the rate down by time and by source, and most missing data turns out to have a cause."),
    code("missing rates overall, by week and by channel", MISSING,
         caption="**The overall rates are 3%, 25% and 25%.** By week, `income` is about 4% missing until week 5 and about 60% from week 6. By channel, `referral` is missing for 100% of store sign-ups. Two of the three columns have a cause, and neither cause is random."),
    missing_grid,

    H2("05", "relation", "Relationships: plot before you correlate"),
    P("**A correlation coefficient and a fitted line can be identical for data with completely different structure.** Anscombe built four small datasets in 1973 to show it, and they remain the clearest argument for plotting first."),
    code("four datasets, one set of statistics", ANSCOMBE,
         caption="**All four have mean x 9.0, mean y 7.50, variance of y 4.12–4.13, correlation 0.816–0.817 and the same fitted line.** The statistics are equal to two or three decimals; the data are not."),
    anscombe_plot,

    H2("06", "code", "Drawing them in Python"),
    P("**For diagnosis, one figure with a few small panels is more useful than one polished chart.** matplotlib draws everything; seaborn adds one-line versions of the statistical plots (`histplot`, `boxplot`, `violinplot`, `heatmap`, `pairplot`) on top of it; `DataFrame.plot` is quickest for a single look. Use `Agg` when the code runs without a screen, as in a scheduled job that writes figures to a report."),
    code("a 2 × 2 diagnostic figure", MPL,
         caption="**Four panels, four questions**: shape, groups, scale and missingness, saved to a file. The missingness panel draws the null mask directly with `imshow`, with one row per column — the all-missing `gap` column shows as a solid band. In seaborn the same panels are `histplot`, `boxplot(x=\"route\", y=\"days\")`, `histplot(log_scale=True)` and `heatmap(df.isna().T)`."),
    TABLE(["Want", "pandas", "seaborn", "matplotlib"],
          [["Histogram", "`s.plot.hist(bins=50)`", "`sns.histplot(df, x=c, hue=g)`", "`ax.hist(s, bins=50)`"],
           ["Box / violin by group", "`df.boxplot(column=c, by=g)`", "`sns.boxplot(df, x=g, y=c)` / `violinplot`", "`ax.boxplot([...])`"],
           ["Scatter", "`df.plot.scatter(x=a, y=b)`", "`sns.scatterplot(df, x=a, y=b, hue=g)`", "`ax.scatter(a, b, s=4, alpha=.3)`"],
           ["Many points", "`df.plot.hexbin(x=a, y=b)`", "`sns.histplot(df, x=a, y=b)`", "`ax.hexbin(a, b)`"],
           ["Correlation heatmap", "—", "`sns.heatmap(df.corr(numeric_only=True), annot=True)`", "`ax.imshow(corr)`"],
           ["Pairwise view", "`pd.plotting.scatter_matrix(df)`", "`sns.pairplot(df, hue=g)`", "—"]],
          caption="Each library call returns or draws on a matplotlib Axes, so titles and limits are set the same way whichever you start from."),
    DL(("Bin width", "Too wide hides humps; too narrow shows noise. Try two or three widths before deciding what a histogram says."),
       ("Overplotting", "With thousands of points a scatter is a blob. Use small markers with transparency, a hexbin, or a sample."),
       ("Shared axes", "When comparing panels, give them the same axis limits, or a difference in scale looks like a difference in data."),
       ("Before and after", "Draw the same chart, with the same bins and limits, before and after each cleaning step.")),

    H2("07", "practice", "Practice"),
    EX("Detect a shift in missingness over time", "intermediate", 30,
       ["A sign-up table gains missing values when a form or source changes. Write three functions: one that tabulates the missing rate of every column per period, one that flags columns whose latest rate jumps above their recent baseline, and one that draws the table as a heatmap and saves it."],
       ["`missing_by_period(df, date_col, freq)` returns one row per period and one column per other column.",
        "`missing_shifts(rates, baseline=4, jump=0.10)` compares the latest period with the mean of the `baseline` periods before it.",
        "A column that is always heavily missing is not flagged; one that jumps is.",
        "Too few periods raises a clear error.",
        "`plot_missing` saves a heatmap with a colour bar and returns the figure."],
       "`df[cols].isna()` is a frame of booleans; grouping it by `df[date_col].dt.to_period(freq)` and taking the mean gives rates.",
       solution("missing_shift.py", EXSOL, [
           P("**Comparing with a recent baseline, not with zero, is what separates `phone` from `income`.** `phone` is always about 20% missing, which is a known property of the column; `income` going from about 5% to about 55% is an event."),
           P("**The baseline is the mean of the periods before the latest**, so the latest period is never compared with itself. Checking the table without its last row returns nothing, which is the test that the detector is quiet when nothing changed."),
           P("**The heatmap has two axes, the plot and its colour bar**, which is what the last assertion checks. Fixing `vmin=0, vmax=1` keeps the colours comparable between runs."),
       ])),
    CALLOUT("scenario", "Incident: the model that learned the form change",
            "**Symptom.** A credit model's approval rate for new customers rose sharply over two months with no change in the applicants.",
            "**Mechanism.** The application form made income optional. Missing incomes were imputed with the training median, which was higher than most applicants' real incomes, so new applicants looked richer than they were.",
            "**Fix.** A weekly missing-rate table per column with an alert on jumps, an indicator column for 'income not provided', and a review of every imputation whenever a source changes its form."),
]

L = lesson(
    "6.10",
    lede="**Summary statistics compress a column into a few numbers, and the compression hides the structure that causes bugs: two populations in one column, values in the wrong units, gaps that started on a particular date.** This lesson chooses a diagnostic plot from the question being asked, uses histograms, log scales, missingness tables and scatter plots to find faults that statistics miss, and draws them with matplotlib, seaborn and pandas.",
    objectives=[
        "Choose a diagnostic chart from the question, and draw it with matplotlib, seaborn or pandas",
        "Use a histogram to find mixed populations that a box plot hides",
        "Use a log scale to find unit errors",
        "Break missing rates down by time and group to find their cause",
        "Explain why a correlation must be plotted before it is trusted, using Anscombe's quartet",
    ],
    prerequisites=["6.1", "6.5"],
    blocks=blocks,
    takeaways=[
        "**Pick the chart from the question**: shape, groups, relationship, missingness, time.",
        "**A box plot hides several humps**; plot the histogram, and split by the variable that defines the groups.",
        "**Use a log axis for money, counts and durations.** A copy of the shape at an exact power of ten is a unit error.",
        "**Break missing rates down by time and by source** — most gaps have a cause.",
        "**Equal correlations can come from completely different data**: plot before you trust r.",
        "**Draw the same chart before and after cleaning**, with the same bins and limits.",
    ],
    quiz=[
        Q("A column's box plot looks unremarkable, but its histogram has two humps. What is the likely explanation?",
          ["The box plot was drawn with the wrong whiskers", "The column mixes two populations", "The histogram has too few bins to be trusted", "The data are on a log scale"], 1,
          "A box plot shows five numbers and cannot show several modes. Two humps usually mean two groups — routes, devices, sources — that should be analysed separately."),
        Q("A log10 histogram of amounts shows two identical humps centred on 1.6 and 3.6. What do you check first?",
          ["Whether the bins are wide enough", "Whether a source records in cents", "Whether the mean is above the median", "Whether to clip the largest values"], 1,
          "A copy of the same shape exactly two decades higher is the signature of values recorded in units 100 times smaller. Find the source and fix the units; clipping would keep those values wrong."),
        Q("A column is 25% missing overall. What breakdown is most likely to reveal why?",
          ["Its standard deviation over the rows", "Its missing rate by week and by source", "Its correlation with the target column", "A histogram of the values that exist"], 1,
          "Missingness with a cause shows up as a jump at a date (a form or system change) or a concentration in one source. The overall rate averages those away."),
        Q("What does Anscombe's quartet demonstrate?",
          ["Correlation always implies a linear fit", "Equal statistics can hide different data", "Outliers never change a fitted regression slope", "Small samples cannot be correlated"], 1,
          "Four datasets share their means, variances, correlation and regression line to two or three decimals, yet one is linear, one curved, one a line with an outlier, and one a single influential point."),
    ],
    interview=[
        IQ("core", "You are handed a new dataset. Which plots do you make first, and why?",
           "A histogram of every numeric column, with a log axis for money and counts, to see shape, sentinels and unit errors; bar charts of category frequencies; missing rate per column broken down by time and by source; a line of row counts per day to see gaps and duplicate loads; and a correlation heatmap followed by scatter plots of the strongest pairs. Each answers a question a summary table cannot.",
           "Naming the question each plot answers, rather than listing chart types, is what makes the answer strong."),
        IQ("core", "When would you use a box plot, and when would it mislead you?",
           "To compare the centre and spread of one variable across many groups at once — it is compact and puts groups side by side. It misleads when a group's distribution has several modes, because five numbers cannot show them, and when samples are small, because the quartiles are unstable. I check the histogram or a violin plot before trusting a box plot.",
           "Mentioning multimodality is the key point."),
        IQ("advanced", "A feature's correlation with the target is 0.8. What do you check before using it?",
           "A scatter plot, to see whether the relationship is linear, curved, or created by a few points; whether the correlation holds within each segment and time period, or only in the pooled data; and whether the feature is available at prediction time or is derived from the target. A strong correlation is a reason to look closer, especially for leakage.",
           "Linking an unusually strong correlation to possible leakage shows judgement."),
    ],
)

emit(L, "courses/data/lessons/06_quality/6.10.js", "Plots for Diagnosis: Seeing What Is Wrong")
