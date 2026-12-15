"""Lesson 12.4 — Project: Customer Segmentation that a Marketing Team Can Use."""
from mk import (CALLOUT, Chain, DATA_BLOCK, EX, H2, IQ, P, PLOT, Q, TABLE, UL, emit, lesson)

C = Chain()

LOAD = '''
import numpy as np, pandas as pd
df = make_shoppers()
truth = df.pop("_segment")              # planted segments: hidden from the analysis, used only to score it
feats = ["recency_days", "orders_12m", "avg_order_value", "spend_12m", "discount_share", "categories"]
print(df[feats].describe().T[["mean", "50%", "max"]].round(1).to_string())
print("skew:", df[feats].skew().round(2).to_dict())
'''

SCALE = '''
from sklearn.cluster import KMeans
from sklearn.metrics import adjusted_rand_score
raw = KMeans(4, n_init=10, random_state=0).fit(df[feats])
print(f"k-means on raw columns: agreement with the planted segments (ARI) {adjusted_rand_score(truth, raw.labels_):.3f}")
print("how far apart the centres are, per column:", pd.DataFrame(raw.cluster_centers_, columns=feats).std().round(1).to_dict())
'''

PREP = '''
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import FunctionTransformer, StandardScaler
from sklearn.metrics import silhouette_score

use = ["recency_days", "orders_12m", "avg_order_value", "discount_share", "categories"]   # spend = orders × value: redundant
prep = make_pipeline(FunctionTransformer(np.log1p), StandardScaler())
Z = prep.fit_transform(df[use])
for k in range(2, 8):
    km = KMeans(k, n_init=10, random_state=0).fit(Z)
    sil = silhouette_score(Z, km.labels_, sample_size=2000, random_state=0)
    print(f"k={k}  inertia {km.inertia_:>6.0f}   silhouette {sil:.3f}   ARI vs planted {adjusted_rand_score(truth, km.labels_):.3f}")
'''

OTHERS = '''
from sklearn.mixture import GaussianMixture
from sklearn.cluster import DBSCAN
for k in range(2, 8):
    gm = GaussianMixture(k, n_init=3, random_state=0).fit(Z)
    print(f"GMM k={k}  BIC {gm.bic(Z):>7.0f}   ARI {adjusted_rand_score(truth, gm.predict(Z)):.3f}")
for eps in (0.5, 0.7, 0.9):
    lab = DBSCAN(eps=eps, min_samples=10).fit(Z).labels_
    print(f"DBSCAN eps={eps}: {len(set(lab)) - (-1 in lab)} clusters, {np.mean(lab == -1):.1%} noise, ARI {adjusted_rand_score(truth, lab):.3f}")
'''

PROFILE = '''
km = KMeans(4, n_init=10, random_state=0).fit(Z)
df["segment"] = km.labels_
profile = df.groupby("segment")[feats].median().round(1)
profile["customers"] = df.segment.value_counts().sort_index()
profile["share of revenue"] = (df.groupby("segment").spend_12m.sum() / df.spend_12m.sum()).round(3)
print(profile.to_string())
'''

STABLE = '''
from sklearn.utils import resample
agree = []
for s in range(10):
    idx = resample(np.arange(len(Z)), random_state=s)                 # a bootstrap sample of customers
    other = KMeans(4, n_init=10, random_state=s).fit(Z[idx]).predict(Z)
    agree.append(adjusted_rand_score(km.labels_, other))
print(f"agreement with the main clustering over 10 bootstraps: min {min(agree):.3f}, mean {np.mean(agree):.3f}")
'''

b_load = C.code("Six behavioural columns from a year of orders (executed)", LOAD)
b_scale = C.code("Clustering raw columns (executed)", SCALE)
b_prep = C.code("Log, standardise, then choose k (executed)", PREP)
b_oth = C.code("Two other methods, two other opinions (executed)", OTHERS)
b_prof = C.code("Four segments, described in the business's terms (executed)", PROFILE)
b_stab = C.code("Would the segments survive a different sample? (executed)", STABLE)

PCA = '''
from sklearn.decomposition import PCA
pca = PCA(2).fit(Z); Y = pca.transform(Z)
rng = np.random.default_rng(0); show = rng.choice(len(Z), 450, replace=False)
out = {"ev": pca.explained_variance_ratio_.round(3).tolist(), "pts": Y[show].round(3).tolist(), "lab": {}}
for k in (2, 3, 4, 6):
    m = KMeans(k, n_init=10, random_state=0).fit(Z)
    out["lab"][str(k)] = {"l": m.labels_[show].tolist(), "c": pca.transform(m.cluster_centers_).round(3).tolist(),
                          "ari": float(adjusted_rand_score(truth, m.labels_))}
out["raw"] = {"l": raw.labels_[show].tolist(), "ari": float(adjusted_rand_score(truth, raw.labels_))}
print(json.dumps(out))
'''
d = C.json(PCA)
TONES = ["accent", "crit", "good", "violet", "teal", "warn"]
pts = d["pts"]
xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
xl = [round(min(xs) - 0.3, 1), round(max(xs) + 0.3, 1)]; yl = [round(min(ys) - 0.3, 1), round(max(ys) + 0.3, 1)]


def frame(label, labs, note, centres=None, vars_=None):
    f = {"label": label, "points": [{"x": p[0], "y": p[1], "tone": TONES[l], "r": 2.4} for p, l in zip(pts, labs)], "note": note}
    if centres:
        f["points"] = f["points"] + [{"x": c[0], "y": c[1], "tone": "ink", "r": 6} for c in centres]
    if vars_:
        f["vars"] = vars_
    return f


frames = [
    {"label": "customers", "points": [{"x": p[0], "y": p[1], "tone": "muted", "r": 2.4} for p in pts],
     "note": f"**450 of the 4,000 customers, after log-transforming and standardising five behavioural columns, projected onto their first two principal components** ({d['ev'][0]:.0%} and {d['ev'][1]:.0%} of the variance). The projection is only for looking: the clustering runs on all five dimensions."},
    frame("raw columns, k = 4", d["raw"]["l"], f"**k-means on the raw columns, coloured on the same projection.** The colours cut across the visible groups, because raw recency (in days) and spend (in pounds) dwarf the other columns in Euclidean distance. Agreement with the planted segments: ARI {d['raw']['ari']:.2f}.",
          vars_=f"ARI vs planted {d['raw']['ari']:.3f}"),
]
for k, note in (("2", "**k = 2 on the prepared data**: active customers against everyone else. True, but too coarse to act on."),
                ("3", "**k = 3**: a third group splits off, but one cluster still spans two of the visible groups — two real segments merged into one."),
                ("4", "**k = 4**: four compact groups that match the planted segments almost exactly. Silhouette peaks here too."),
                ("6", "**k = 6**: the extra clusters slice real segments in two. Each piece is still a valid group of similar customers, but the marketing team now has six briefs where four would do; the extra split carries no new behaviour.")):
    v = d["lab"][k]
    frames.append(frame(f"k = {k}", v["l"], note, centres=v["c"], vars_=f"ARI vs planted {v['ari']:.3f}"))
trace = PLOT("The same customers, clustered six ways",
             "First two principal components of the prepared data; colours are cluster labels, large dots the centroids. ARI compares each clustering with the segments planted in the generator.",
             frames, xlim=xl, ylim=yl, xlabel="PC1", ylabel="PC2", hint="Six steps")

EXSOL = '''
import numpy as np, pandas as pd
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import FunctionTransformer, StandardScaler
from sklearn.cluster import KMeans

df = make_shoppers().drop(columns="_segment")
use = ["recency_days", "orders_12m", "avg_order_value", "discount_share", "categories"]
segmenter = make_pipeline(FunctionTransformer(np.log1p), StandardScaler(), KMeans(4, n_init=10, random_state=0))
labels = segmenter.fit_predict(df[use])

med = df.assign(c=labels).groupby("c")[use].median()
names = {}
names[med.recency_days.idxmax()] = "lapsed"
names[med.avg_order_value.idxmax()] = "occasional big spenders"
names[med.discount_share.idxmax()] = "discount hunters"
names[next(c for c in med.index if c not in names)] = "loyal regulars"
assert len(set(names.values())) == 4, "the rules must name four different clusters"

new = pd.DataFrame({"recency_days": [5, 300, 40, 20], "orders_12m": [30, 1, 2, 12],
                    "avg_order_value": [90, 40, 310, 28], "discount_share": [0.05, 0.3, 0.02, 0.5],
                    "categories": [7, 1, 2, 4]})
print(new.assign(segment=[names[c] for c in segmenter.predict(new)]).to_string())
print(pd.Series(labels).map(names).value_counts(normalize=True).round(3).to_dict())
'''

blocks = [
    H2("01", "brief", "The brief"),
    P("**An online retailer's marketing team sends the same newsletter to 4,000 customers and wants to stop.** They ask for 'segments': groups of customers who behave alike, small enough in number to write a different message for each, and described in terms they can act on. There is no label to predict, so there is no test set in the usual sense — which makes it more important, not less, to check the result."),
    P("The data is a year of order history summarised per customer: days since the last order, orders, average order value, total spend, share of orders bought on discount, and the number of product categories bought. The generator planted four segments; the analysis never sees them, and they are used only at the end to show how close each method came."),
    DATA_BLOCK("make_shoppers", what="the customers"),
    H2("02", "prepare", "Preparation decides the answer"),
    b_load,
    b_scale,
    P("**Raw k-means agrees with the planted segments only weakly (ARI 0.43).** The centres differ by hundreds of pounds of spend and dozens of days of recency but by fractions in discount share, and k-means measures all of them with one ruler. The columns are also skewed (average order value 2.0, spend 1.6). Three preparation choices follow, each for a stated reason."),
    TABLE(["Choice", "Why"],
          [["log(1 + x) on every column", "Skewed money and count columns: a difference between £20 and £40 should matter more than between £400 and £420"],
           ["Standardise after the log", "Every column gets the same weight in the distance unless there is a reason otherwise"],
           ["Drop spend", "Spend is orders × average value; keeping it counts the same information twice and over-weights it"]],
          caption="Preparation for distance-based clustering. Each row is a choice the marketing team could question, so each has a reason."),
    b_prep,
    P("**Inertia always falls as k grows**, so on its own it cannot choose k; the elbow is around 4. **Silhouette peaks clearly at k = 4 (0.543)**. And — the check only a known-truth project allows — k = 4 recovers the planted segments almost exactly (ARI 0.993)."),
    b_oth,
    P("A Gaussian mixture at k = 4 matches the truth too (ARI 0.997), but **its BIC keeps falling until k = 6**. The columns are counts and rounded values, and a mixture of Gaussians spends extra components fitting their lumpiness. DBSCAN never finds the four groups: the segments differ in density, and a single `eps` that separates the dense ones fragments the sparse ones. Three methods, three opinions about k — normal, and the reason the final choice also uses what the business can act on."),
    trace,
    CALLOUT("trap", "Choosing k by one score",
            "Elbow, silhouette, BIC and gap statistic answer different questions, and on real data they often disagree. Treat them as evidence, together with stability and usefulness: can the team write a different message for each segment, and is each segment big enough to be worth it? Four segments that drive four campaigns beat seven that drive the same one."),
    H2("03", "describe", "Describe, check, deliver"),
    b_prof,
    P("Read the medians as a marketer would. One segment orders about every two weeks, across six categories, rarely on discount, and brings in **61% of revenue** from 21% of customers: *loyal regulars*. One last ordered eight months ago and has bought twice: *lapsed*. One buys often but cheaply, 40% of the time on discount: *discount hunters*. One buys three times a year at about £260 an order: *occasional big spenders*. Each suggests a different action — recognition, win-back, promotions, new-arrival alerts."),
    b_stab,
    P("Refit on ten bootstrap samples and the segments are the same every time (ARI 1.0). Stability is necessary rather than sufficient — a stable split can still be useless — but an unstable one should never be shipped, because the segment a customer is in would depend on the sample."),
    CALLOUT("insight", "A segmentation is a model; deliver it as one",
            "The marketing team will want to assign *new* customers next month. That needs the fitted transformation and the fitted centroids — one pipeline, saved and versioned — and a rule for naming the clusters that does not depend on their arbitrary numbers. Then monitor segment shares: a growing 'lapsed' share is a business signal; a sudden change in every share is usually a data problem."),
    UL("**Report the four profiles in plain language**, with sizes and revenue shares.",
       "**Recommend one action per segment**, and a way to measure each action (a hold-out group per segment).",
       "**Hand over the pipeline**, the naming rules and a monthly report of segment shares."),
    EX("Package the segmentation for next month", "core", 25,
       ["Build one scikit-learn pipeline that prepares the five columns and clusters them, name the clusters with rules based on their medians rather than their numbers, and assign four new customers to segments."],
       ["Use `make_pipeline(FunctionTransformer(np.log1p), StandardScaler(), KMeans(...))`",
        "Name clusters by rules: highest median recency is 'lapsed', highest median order value 'occasional big spenders', highest discount share 'discount hunters', the remaining one 'loyal regulars'",
        "Assert that the rules produce four different names",
        "Score four hand-made customers and print the segment shares"],
       "`fit_predict` gives the training labels; `predict` on new rows uses the same log, scaling and centroids.",
       C.solution("segmenter.py", EXSOL, [
           P("**Naming by rules makes the output independent of k-means' arbitrary cluster numbers**, which change with the random seed or a retrain. The assertion catches the day the rules stop identifying four distinct groups — a sign that the segments themselves have changed."),
           P("**The four hand-made customers land where a marketer would put them**: the frequent full-price buyer is a loyal regular, the one with a single order 300 days ago is lapsed, the £310-per-order customer is an occasional big spender, and the 50%-on-discount buyer is a discount hunter."),
           P("**The whole pipeline is the deliverable**: saved with `joblib`, it applies exactly the same transformation and centroids next month."),
       ])),
    CALLOUT("scenario", "What a reviewer looks for in a segmentation",
            "**Preparation with reasons** — scaling, transforms, redundant columns. **More than one way of choosing k**, and an honest account of where they disagree. **Stability under resampling.** **Profiles in business language**, with sizes and value, and one recommended action each. **A deliverable that can assign new customers** and a plan to monitor segment shares over time."),
]

L = lesson(
    "12.4",
    lede="**Four thousand customers, one newsletter, and a request for 'segments'.** With no label to check against, every choice — which columns, how to scale them, how many clusters, which algorithm — has to be justified by reasoning and by checks. The data has four planted segments, so this project can show exactly how much each choice matters: from an agreement of 0.43 with raw columns to 0.99 after three reasoned preparation steps.",
    objectives=[
        "Prepare behavioural data for distance-based clustering, with a reason for each transformation",
        "Choose the number of clusters with several criteria and explain why they disagree",
        "Compare k-means, Gaussian mixtures and DBSCAN on the same data",
        "Check stability with bootstrap resampling and describe segments in business terms",
        "Package a segmentation as a pipeline that assigns new customers and can be monitored",
    ],
    prerequisites=["3.1", "7.1", "7.2", "7.3", "7.4"],
    blocks=blocks,
    takeaways=[
        "**Distance-based clustering measures every column with one ruler**: scale, and log-transform skewed money and counts.",
        "**Drop columns that repeat information** (spend = orders × value), or they get double weight.",
        "**Inertia always falls with k**; use silhouette, BIC, stability and usefulness together.",
        "**Methods disagree**: BIC chose 6 here because of lumpy count data; DBSCAN struggled with unequal densities.",
        "**Describe segments in the business's language**, with size and revenue share, and an action for each.",
        "**Stability is necessary, not sufficient**: refit on bootstraps and compare with ARI.",
        "**Deliver a pipeline and naming rules**, then monitor segment shares month by month.",
    ],
    quiz=[
        Q("k-means on raw columns matched the planted segments with ARI 0.43. What was the main problem?",
          ["k-means needs more than ten random initialisations", "Columns on large scales dominated the distance",
           "Four clusters were too few for 4,000 customers", "The data has missing values that k-means ignored"], 1,
          "Recency in days and spend in pounds vary by hundreds while discount share varies by fractions, so the raw Euclidean distance is almost entirely about two columns."),
        Q("Why was total spend dropped before clustering?",
          ["It had the highest skew of the six columns", "It is orders × order value, so it double-counts",
           "Money columns cannot be log-transformed safely", "It contained outliers that would distort k-means"], 1,
          "Spend is determined by two columns already present. Keeping it gives that information extra weight in the distance without adding anything new."),
        Q("Silhouette peaked at k = 4 but the mixture model's BIC kept falling to k = 6. What is a sensible reading?",
          ["BIC is always right, so six segments should be used", "They answer different questions; usefulness decides",
           "Silhouette is unreliable on standardised features", "The data must contain exactly five real segments"], 1,
          "BIC rewards fitting the density closely, including the lumpiness of count data; silhouette rewards compact, separated groups. Neither knows what the business can act on."),
        Q("A bootstrap stability check gives ARI 1.0. What does it show?",
          ["The segments are the correct ones for this business", "The segments do not depend on the particular sample",
           "The number of clusters was chosen correctly here", "The clusters will stay the same for future customers"], 1,
          "Stability shows the partition is not an accident of the sample. It does not prove the segments are useful, correct or permanent — behaviour can change, which is why shares are monitored."),
    ],
    interview=[
        IQ("core", "How would you segment customers with no labels?",
           "Start from what the segments are for, then build behavioural features (recency, frequency, value, discount use, breadth). Transform skewed columns, standardise, and drop redundant ones. Try k-means for several k and at least one other method; compare silhouette, BIC or gap, stability across bootstraps, and above all whether the profiles suggest different actions. Deliver profiles in business terms, a pipeline that assigns new customers, and a plan to measure the actions with hold-out groups.",
           "Starting from the purpose and ending with measurement is what separates a strong answer."),
        IQ("core", "Why does scaling matter so much for k-means?",
           "Because k-means minimises squared Euclidean distance, so a column measured in hundreds dominates one measured in fractions. Without scaling, the clusters are essentially clusters of the largest-scale column. Standardising gives each column equal weight by default; a log transform first makes differences in skewed columns proportional.",
           "Linking it to the objective k-means minimises, not just saying 'it is required', shows understanding."),
        IQ("advanced", "Six months later the share of 'lapsed' customers has doubled. What do you do?",
           "First check whether it is real: did the data pipeline change, did the recency calculation change, is there a seasonal pattern? If it is real, it is a business signal — the win-back campaign matters more, and the drivers of lapsing need investigating. I would also check whether the segments themselves still describe the customers: refit, compare profiles and stability, and only re-segment if the structure has changed, keeping names stable so reports remain comparable.",
           "Separating a data problem from a business change, and keeping segment names stable across refits, are the experienced touches."),
    ],
)

emit(L, "courses/ml/lessons/12_projects/12.4.js", "Project: Customer Segmentation that a Marketing Team Can Use")
