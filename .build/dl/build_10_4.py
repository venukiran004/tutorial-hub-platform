"""Lesson 10.4 — Project: Anomaly Detection with an Autoencoder."""
from mk import (CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson)

C = Cells()
DATA = C.code("Only normal examples for training (executed)", '''
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F
from torchvision import datasets
from sklearn.metrics import average_precision_score, roc_auc_score
NAMES = ["T-shirt", "Trouser", "Pullover", "Dress", "Coat", "Sandal", "Shirt", "Sneaker", "Bag", "Boot"]
tr, te = (datasets.FashionMNIST("data", train=t, download=True) for t in (True, False))
pick = lambda d, c: d.data[d.targets == c][:, None].float() / 255
normal = pick(tr, 7); train, val = normal[:5000], normal[5000:]  # sneakers are the "normal product"
good = pick(te, 7); rest = te.data[te.targets != 7][:, None].float() / 255; kind = te.targets[te.targets != 7].numpy()
g = torch.Generator().manual_seed(0); i = torch.randperm(len(rest), generator=g)[:50]
Xt = torch.cat([good, rest[i]]); bad = np.r_[np.zeros(len(good), int), np.ones(50, int)]
print(f"train {len(train):,} normal, validation {len(val):,} normal, test {len(good):,} normal + 50 anomalies ({bad.mean():.1%})")
''')
AE = C.code("An autoencoder that has seen only sneakers (executed)", '''
class AE(nn.Module):
    def __init__(self, code=16):
        super().__init__()
        self.enc = nn.Sequential(nn.Conv2d(1, 16, 3, 2, 1), nn.ReLU(), nn.Conv2d(16, 32, 3, 2, 1), nn.ReLU(), nn.Flatten(), nn.Linear(32 * 49, code))
        self.dec = nn.Sequential(nn.Linear(code, 32 * 49), nn.ReLU(), nn.Unflatten(1, (32, 7, 7)), nn.ConvTranspose2d(32, 16, 4, 2, 1), nn.ReLU(),
                                 nn.ConvTranspose2d(16, 1, 4, 2, 1), nn.Sigmoid())
    def forward(self, x): return self.dec(self.enc(x))
def fit(code, data=train, epochs=15):
    torch.manual_seed(0); m = AE(code); opt = torch.optim.Adam(m.parameters(), lr=2e-3)
    for _ in range(epochs):
        for b in torch.randperm(len(data)).split(64): opt.zero_grad(); F.mse_loss(m(data[b]), data[b]).backward(); opt.step()
    return m.eval()
@torch.no_grad()
def error(m, x): return torch.cat([(m(b) - b).pow(2).mean((1, 2, 3)) for b in x.split(500)]).numpy()
ae = fit(16); ev, et = error(ae, val), error(ae, Xt)
for name, e in (("train", error(ae, train)), ("validation", ev), ("test, normal", et[bad == 0]), ("test, anomalies", et[bad == 1])): print(f"{name:16s} mean reconstruction error {e.mean():.4f}")
''')
THR = C.code("A threshold chosen without any anomaly (executed)", '''
for q in (0.95, 0.99, 0.995):
    t = np.quantile(ev, q); f = et > t; tp = int((f & (bad == 1)).sum())
    print(f"{q:.1%} quantile of validation error = {t:.4f}: flags {f.sum():3d}, finds {tp} of 50, precision {tp / f.sum():.0%}, false alarms {(f & (bad == 0)).sum() / (bad == 0).sum():.1%}")
''')
COMP = C.code("Against simpler methods (executed)", '''
from sklearn.decomposition import PCA
from sklearn.ensemble import IsolationForest
from sklearn.neighbors import NearestNeighbors
flat = lambda x: x.flatten(1).numpy(); A, B = flat(train), flat(Xt)
def show(name, s): print(f"{name:34s} ROC AUC {roc_auc_score(bad, s):.3f}   average precision {average_precision_score(bad, s):.3f}")
pca = PCA(16, random_state=0).fit(A)
show("distance from the mean image", ((B - A.mean(0)) ** 2).mean(1))
show("PCA reconstruction, 16 numbers", ((B - pca.inverse_transform(pca.transform(B))) ** 2).mean(1))
show("isolation forest", -IsolationForest(random_state=0).fit(A).score_samples(B))
show("distance to 5 nearest neighbours", NearestNeighbors(n_neighbors=5).fit(A).kneighbors(B)[0].mean(1))
show("autoencoder, 16 numbers", et)
print(f"guessing                           ROC AUC 0.500   average precision {bad.mean():.3f}")
''')
SIZE = C.code("The bottleneck decides what counts as strange (executed)", '''
for code in (2, 8, 16, 64, 256):
    m = fit(code); a, b = error(m, val).mean(), error(m, Xt)
    print(f"code {code:3d}: normal error {a:.4f}, anomaly error {b[bad == 1].mean():.4f}, ratio {b[bad == 1].mean() / a:4.1f}, average precision {average_precision_score(bad, b):.3f}")
''')
WHICH = C.code("Which anomalies get through? (executed)", '''
t = np.quantile(ev, 0.99); er = error(ae, rest); caught = {c: (er[kind == c] > t).mean() for c in range(10) if c != 7}
for c in sorted(caught, key=caught.get): print(f"{NAMES[c]:9s} caught {caught[c]:6.1%}")
hole = good.clone(); hole[:, :, 12:18, 10:16] = 0                # a piece missing from the shoe
stain = good.clone(); stain[:, :, 2:6, 2:6] = 1                  # a bright spot in the background
for name, x in (("sneaker with a hole", hole), ("sneaker with a stain", stain)): print(f"{name:21s} caught {(error(ae, x) > t).mean():.1%}")
''')
C.data("hist", '''
edges = np.linspace(0, 0.1, 26); mid = (edges[1:] + edges[:-1]) / 2
h = lambda v: [[round(float(m), 4), round(float(c), 4)] for m, c in zip(mid, np.histogram(np.minimum(v, 0.0999), edges)[0] / len(v))]
print(json.dumps([h(ev), h(er), float(np.quantile(ev, 0.95)), float(np.quantile(ev, 0.99))]))
''')
SOL = C.solution("solution.py", '''
g = torch.Generator().manual_seed(1); extra = tr.data[tr.targets != 7][:, None].float() / 255
for share in (0.0, 0.01, 0.05, 0.2):
    n = int(5000 * share); dirty = torch.cat([train[:5000 - n], extra[torch.randperm(len(extra), generator=g)[:n]]])
    s = error(fit(16, dirty), Xt); print(f"{share:4.0%} anomalies hidden in the training data: average precision {average_precision_score(bad, s):.3f}")
''', ["An autoencoder learns to rebuild whatever is common in its training data, including anomalies that nobody removed.",
      "A useful habit: train once, look at the training examples with the largest error, remove the wrong ones, and train again."])
C.run()
hn, ha, t95, t99 = C["hist"]
vl = lambda x, tone, label: S([[x, 0], [x, 0.5]], tone, label=label, dash=True)
nrm = S(hn, "good", width=2.4, label="normal"); anom = S(ha, "crit", width=2.4, label="anomalies")
trace = PLOT("Choosing the threshold", "Share of images by reconstruction error. Validation sneakers against every other class in the test set; errors above 0.1 are counted in the last bin.", [
    {"label": "normal only", "series": [nrm], "note": "**This is all you have when you set the threshold:** errors on sneakers the model did not train on. Almost all are below 0.025."},
    {"label": "99 % threshold", "series": [nrm, vl(t99, "warn", "threshold")], "vars": f"threshold = {t99:.4f}", "note": "**Accept 1 % false alarms.** Put the line at the 99 % quantile. You choose the false-alarm rate directly, without knowing a single anomaly."},
    {"label": "what arrives", "series": [nrm, anom, vl(t99, "warn", "threshold")], "note": "**Now the anomalies.** More than half have an error above 0.1 and are easy. But some lie to the left of the line. Those are mostly boots and sandals, which look like sneakers."},
    {"label": "95 % threshold", "series": [nrm, anom, vl(t95, "warn", "threshold")], "vars": f"threshold = {t95:.4f}", "note": "**Move the line left and you catch more,** but about four times as many good products are stopped. Where to stand depends on what a miss and a false alarm cost."}],
    xlim=[0, 0.1], ylim=[0, 0.75], xlabel="reconstruction error", ylabel="share of images", hint="Four steps")
blocks = [
    H2("01", "brief", "The brief"),
    P("A factory makes one product and wants a camera to spot anything wrong. It has thousands of pictures of good products and almost none of bad ones, and nobody can list what might go wrong. A classifier needs examples of both, so it does not fit. Instead, learn what **normal** looks like and flag whatever differs."),
    P("Here sneakers play the normal product, and the other nine Fashion-MNIST classes are the anomalies. This stand-in is easier than real defects, so section 06 adds two realistic ones."),
    DATA,
    H2("02", "model", "Reconstruction error as a score"),
    DIAGRAM("flow", "Why an autoencoder notices strange things", "Only the decoder's habits matter: it has only ever drawn sneakers.", cols=4,
            nodes=[N("x", "image", "784 numbers", "violet"), N("c", "code", "16 numbers", "accent"), N("r", "rebuilt image", "784 numbers", "accent"), N("e", "error", "mean squared difference", "crit")],
            edges=[["x", "c", "encode"], ["c", "r", "decode"], ["r", "e"], ["x", "e", "", "dashed"]]),
    AE,
    P("Training and validation errors are close, so the model has not just memorised its training shoes. The anomalies have an error about 20 times as large on average. An average says nothing about the hard cases, though."),
    H2("03", "threshold", "Pick a threshold without anomalies"), trace, THR,
    P("Only 4.8 % of the test images are anomalies, so even a 4 % false-alarm rate means that nearly half of all alarms are false. This is the base-rate effect. Report precision next to recall, because it is what the person who checks the alarms will feel."),
    H2("04", "compare", "Did we need a neural network?"), COMP,
    P("Not for this. The distance to the five nearest training images scores the same 0.971, and PCA with the same 16 numbers is close at 0.961. That is a useful result: start with these, because they take seconds. The autoencoder earns its place when images are large and varied. It also does not need the training images at prediction time, which nearest neighbours does."),
    P("Average precision is the better summary here. Every method scores above 0.99 ROC AUC, which hides the differences between them."),
    H2("05", "size", "How tight should the bottleneck be?"), SIZE,
    P("With 2 numbers the model cannot rebuild normal shoes well either. With 256 it starts to rebuild anomalies: their error falls from 0.174 to 0.094. The best value here lies in between, and the curve is flat enough that 8 or 16 both work."),
    H2("06", "misses", "What gets through"), WHICH,
    P("This table is the most important one on the page. Bags and shirts are easy. Boots and sandals pass more than half of the time, since they resemble a sneaker. A **hole** in the shoe is caught only 8.7 % of the time: it changes 36 of 784 pixels, and averaging over the whole image hides it."),
    CALLOUT("trap", "The average hides small defects", "Mean squared error over the full image asks whether the picture is strange *overall*. Real defects are usually small. Score the worst patch instead of the mean, compare features from a pretrained network instead of pixels, or train on synthetic defects. And test on the defects you care about: 0.971 average precision said nothing about the hole."),
    EX("What if the normal data is not clean?", "advanced", 35, ["In practice someone's 'good' folder contains a few bad products. Replace 1 %, 5 % and 20 % of the training images by anomalies, retrain, and measure average precision on the same test set."],
       ["Keep the test set fixed", "Keep the total number of training images at 5,000", "Explain why the score falls"], "The model is trained to rebuild whatever it sees.", SOL),
    CALLOUT("scenario", "Monday's false alarms", "An inspection camera works well for weeks, then flags one product in five on a Monday morning. The products are fine. Someone cleaned the lens on Sunday, every image is a little brighter, and all errors went up together. Watch the *typical* error of normal products as well as the alarms. When the whole distribution moves, the camera changed, not the product."),
]
L = lesson("10.4",
    lede="**You have five thousand pictures of good products and almost none of bad ones.** Train a network to rebuild normal images, and treat whatever it rebuilds badly as suspicious. Then find out which anomalies slip past it.",
    objectives=["Frame a problem as anomaly detection", "Use reconstruction error as a score", "Set a threshold from normal data only", "Compare with nearest neighbours, PCA and an isolation forest", "Test the detector on small, realistic defects"],
    prerequisites=["8.2", "9.1"], blocks=blocks,
    takeaways=["Use anomaly detection when bad examples are rare or unknown.", "Set the threshold from the errors of unseen normal data.", "With rare anomalies, report precision and average precision, not only ROC AUC.", "Nearest neighbours matched the autoencoder here, so try simple methods first.", "A mean over the whole image hides small defects: the hole was caught 8.7 % of the time.", "Anomalies in the training data teach the model to accept them.", "Track the typical error over time to notice changes in the camera."],
    quiz=[Q("How can you choose a threshold if you have no anomalies at all?", ["Use exactly half of the largest training error", "Use a quantile of normal validation errors", "Use the mean of the training errors", "It cannot be done without anomalies"], 1, "The quantile fixes the false-alarm rate: the 99 % quantile flags about 1 % of normal items. How many anomalies it catches stays unknown until you see some."),
          Q("A detector has 1 % false alarms and finds 90 % of anomalies. Only 1 in 1,000 items is bad. What will most alarms be?", ["Real anomalies, nearly every time", "Normal items flagged by mistake", "An even split between the two", "Impossible to say without the model"], 1, "In 100,000 items there are 100 anomalies, 90 of them found, and about 1,000 false alarms. So roughly one alarm in twelve is real."),
          Q("Why did a hole in the shoe go unnoticed so often?", ["The model had already seen many such holes in training", "Few pixels change, so the mean barely moves", "The threshold had been set on anomalies", "The code was too large for this image"], 1, "The hole covers 36 of 784 pixels. Averaged over the full image, its error is small. A score for the worst patch would show it."),
          Q("What happens with a very large bottleneck?", ["Training fails to converge at all", "Anomalies are rebuilt better too", "Normal items are rebuilt worse", "The threshold no longer matters"], 1, "With enough capacity the network learns to copy almost any image, so the gap between normal and strange narrows.")],
    interview=[IQ("Junior", "How does an autoencoder detect anomalies?", "Trained on normal data, high reconstruction error means unusual.", "I train it only on normal examples, so it learns to compress and rebuild those. An unusual input does not fit what it learned and is rebuilt badly. The reconstruction error is the score, and I flag values above a threshold taken from normal validation data.", "**Likely follow-up:** *When does it fail?* When the anomaly is small, or close to normal, or when the model is so large that it can copy anything."),
               IQ("Mid", "You have 20 labelled anomalies. How do you use them?", "Evaluation first, then maybe thresholds, beware of known types only.", "Mostly for evaluation. They tell me recall and which types I miss, which I cannot learn from normal data. I would not train a classifier on 20 examples, since it learns those types and may miss new ones. With more examples I would add a supervised model next to the detector, so that known defects are recognised and unknown ones still raise an alarm.", "**Likely follow-up:** *Which metric?* Average precision, and recall at the number of alarms a person can check per day."),
               IQ("Senior", "Design defect detection for a production line.", "Defines costs and defects, strong simple baseline, localisation, drift, human loop.", "I start with the inspectors: which defects matter, how small they are, what a miss and a false stop cost. That gives the image resolution and a false-alarm budget. My first model compares patch features from a pretrained network with a memory of normal patches, because it finds small defects and shows where they are. I collect a test set with real defects from several shifts and cameras. In operation, borderline cases go to an inspector and their decisions become labels. I track the error distribution of normal items by camera, so a lighting change is noticed before it floods the line with alarms.", "**Likely follow-up:** *Why not start with an autoencoder?* Averaged pixel error is weak on small defects. In my own test a visible hole was caught less than one time in ten.")])
emit(L, "courses/dl/lessons/10_projects/10.4.js", "Project: Anomaly Detection with an Autoencoder")
