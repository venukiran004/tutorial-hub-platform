"""Lesson 9.1 — Evaluating Deep Models and Running Experiments."""
from mk import (CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson)

C = Cells()
SETUP = C.code("Data, model and training loop used on this page (executed)", '''
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F
from torchvision import datasets
NAMES = ["T-shirt", "Trouser", "Pullover", "Dress", "Coat", "Sandal", "Shirt", "Sneaker", "Bag", "Boot"]
tr, te = (datasets.FashionMNIST("data", train=t, download=True) for t in (True, False))
scale = lambda d: (d.data[:, None].float() / 255 - 0.286) / 0.353
X, y, Xt, yt = scale(tr), tr.targets, scale(te), te.targets
Xa, ya, Xv, yv = X[:6000], y[:6000], X[50000:55000], y[50000:55000]      # the test set is used once, at the end

def net(norm=True, drop=0.3):
    layers, c = [], 1
    for w in (24, 48, 96):
        layers += [nn.Conv2d(c, w, 3, padding=1), nn.BatchNorm2d(w) if norm else nn.Identity(), nn.ReLU(), nn.MaxPool2d(2)]; c = w
    return nn.Sequential(*layers, nn.Flatten(), nn.Dropout(drop), nn.Linear(96 * 9, 10))
def fit(seed=0, norm=True, drop=0.3, flip=True, lr=2e-3, wd=1e-2, epochs=6):
    torch.manual_seed(seed); m = net(norm, drop); opt = torch.optim.AdamW(m.parameters(), lr=lr, weight_decay=wd)
    for _ in range(epochs):
        m.train()
        for b in torch.randperm(len(Xa)).split(64):
            xb = Xa[b]
            if flip: xb = torch.where(torch.rand(len(b), 1, 1, 1) < 0.5, xb.flip(3), xb)
            opt.zero_grad(); F.cross_entropy(m(xb), ya[b]).backward(); opt.step()
    return m.eval()
@torch.no_grad()
def logits(m, x): return torch.cat([m(b) for b in x.split(1000)])
acc = lambda z, t: (z.argmax(1) == t).float().mean().item()
model = fit(epochs=15); zv = logits(model, Xv)
print(f"validation accuracy {acc(zv, yv):.1%} on {len(zv):,} images")
''')
ERR = C.code("Where are the errors? (executed)", '''
cm = torch.zeros(10, 10, dtype=torch.long)
for t, p in zip(yv, zv.argmax(1)): cm[t, p] += 1
recall, precision = cm.diag() / cm.sum(1), cm.diag() / cm.sum(0)
for i in recall.argsort()[:4]: print(f"{NAMES[i]:9s} recall {recall[i]:.1%}  precision {precision[i]:.1%}")
off = cm.clone().fill_diagonal_(0); total = off.sum().item()
print(f"{total} errors in all; the four largest confusions:")
for k in off.flatten().argsort(descending=True)[:4]: print(f"  true {NAMES[k // 10]:9s} called {NAMES[k % 10]:9s} {off.flatten()[k]:3d}  ({off.flatten()[k] / total:.0%} of errors)")
four = [0, 2, 4, 6]; print(f"errors among T-shirt, Pullover, Coat and Shirt: {off[four][:, four].sum() / total:.0%}")
''')
CAL = C.code("Is 90 % confidence right 90 % of the time? (executed)", '''
def ece(z, t, bins=10):
    """Average gap between confidence and accuracy, weighted by the number of predictions in each bin."""
    conf, pred = z.softmax(1).max(1); hit = (pred == t).float(); gap = 0.0
    for lo in torch.arange(bins) / bins:
        k = (conf > lo) & (conf <= lo + 1 / bins)
        if k.any(): gap += k.float().mean() * (conf[k].mean() - hit[k].mean()).abs()
    return float(gap)
half = torch.arange(len(zv)) % 2 == 0                            # fit T on one half of validation, judge it on the other
T = torch.ones(1, requires_grad=True); opt = torch.optim.LBFGS([T], max_iter=50)
def closure(): opt.zero_grad(); loss = F.cross_entropy(zv[half] / T, yv[half]); loss.backward(); return loss
opt.step(closure); T = T.item(); truth = yv[~half]
for name, t in (("as trained", 1.0), (f"divided by T = {T:.2f}", T)):
    z = zv[~half] / t
    print(f"{name:20s} accuracy {acc(z, truth):.1%}  mean confidence {z.softmax(1).max(1)[0].mean():.1%}  ECE {ece(z, truth):.3f}  log loss {F.cross_entropy(z, truth):.3f}")
''')
C.data("rel", '''
def rel(z, t):
    conf, pred = z.softmax(1).max(1); hit = (pred == t).float(); out = []
    for lo in (0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9):
        k = (conf > lo) & (conf <= lo + 0.1)
        if k.sum() >= 15: out.append([round(conf[k].mean().item(), 3), round(hit[k].mean().item(), 3)])
    return out
print(json.dumps([rel(zv[~half], truth), rel(zv[~half] / T, truth)]))
''')
SEEDS = C.code("The same experiment with five seeds (executed)", '''
full = [acc(logits(fit(s), Xv), yv) for s in range(5)]
print("accuracy by seed:", "  ".join(f"{a:.1%}" for a in full))
print(f"mean {np.mean(full):.2%}, standard deviation {np.std(full, ddof=1):.2%}, best minus worst {max(full) - min(full):.2%}")
''')
ABL = C.code("Ablation: take one thing away at a time (executed)", '''
print(f"{'full model':14s} {np.mean(full[:3]):.2%}")
for name, kw in (("no batch norm", dict(norm=False)), ("no dropout", dict(drop=0.0)), ("no flips", dict(flip=False))):
    a = [acc(logits(fit(s, **kw), Xv), yv) for s in range(3)]; d = np.array(a) - np.array(full[:3])      # same seed, so compare in pairs
    print(f"{name:14s} {np.mean(a):.2%}   change for each seed, in points: " + "  ".join(f"{v * 100:+.1f}" for v in d))
''')
FLIP = C.code("Testing the suspicion about flips (executed)", '''
for c in (5, 7, 9):
    x = Xa[ya == c] - Xa.min(); print(f"{NAMES[c]:8s} heavier on the right half: {(x[..., 14:].sum((1, 2, 3)) > x[..., :14].sum((1, 2, 3))).float().mean():.0%} of images")
for flip in (True, False):
    print(f"flips {str(flip):5s}:", end="")
    for s in range(3):
        p = logits(fit(s, flip=flip), Xv[yv == 7]).argmax(1); print(f"   seed {s}: sneaker recall {(p == 7).float().mean():.0%}, called boot {(p == 9).float().mean():.0%}", end="")
    print()
''')
TUNE = C.code("Random search on a log scale (executed)", '''
rng = np.random.default_rng(0); trials = []
for _ in range(10):
    lr, wd, drop = 10 ** rng.uniform(-4, -1.5), 10 ** rng.uniform(-4, -0.5), rng.uniform(0, 0.5)
    trials.append((acc(logits(fit(0, lr=lr, wd=wd, drop=drop, epochs=4), Xv), yv), lr, wd, drop))
for a, lr, wd, drop in sorted(trials, reverse=True): print(f"{a:.1%}   lr {lr:.1e}   weight decay {wd:.1e}   dropout {drop:.2f}")
''')
FINAL = C.code("The test set, once, with an interval (executed)", '''
_, lr, wd, drop = max(trials); final = fit(0, lr=lr, wd=wd, drop=drop, epochs=15)
hit = (logits(final, Xt).argmax(1) == yt).numpy(); rng = np.random.default_rng(0)
boot = lambda n: np.quantile([hit[rng.integers(0, len(hit), n)].mean() for _ in range(2000)], [0.025, 0.975])
(a, b), (c, d) = boot(len(hit)), boot(300)
print(f"test accuracy {hit.mean():.2%}, 95% interval {a:.2%} to {b:.2%} from {len(hit):,} images")
print(f"with only 300 test images the interval would be {c:.1%} to {d:.1%}")
''')
SOL = C.solution("solution.py", '''
ha, hb = ((logits(fit(0, norm=n, epochs=15), Xt).argmax(1) == yt).numpy() for n in (True, False))
only_a, only_b = int((ha & ~hb).sum()), int((~ha & hb).sum())
print(f"with batch norm {ha.mean():.2%}, without {hb.mean():.2%}; only the first is right on {only_a} images, only the second on {only_b}")
rng = np.random.default_rng(0); d = []
for _ in range(5000): i = rng.integers(0, len(ha), len(ha)); d.append(ha[i].mean() - hb[i].mean())
lo, hi = np.quantile(d, [0.025, 0.975])
print(f"difference {(ha.mean() - hb.mean()) * 100:+.2f} points, 95% interval {lo * 100:+.2f} to {hi * 100:+.2f}:", "clear" if lo * hi > 0 else "could be chance")
''', ["Both models see the same images, so draw one sample of images and compare the models on it. That removes the variation they share.",
      "This interval covers only the luck of the test set. The luck of the seed needs several trained models, as in section 04."])
C.run()
raw, cal = C["rel"]
diag = S([[0.3, 0.3], [1, 1]], "muted", label="perfect calibration", dash=True, width=1.4)
dots = lambda p, t: [{"x": a, "y": b, "tone": t, "r": 4} for a, b in p]
hi = max(raw, key=lambda p: p[0] - p[1])
trace = PLOT("Confidence against accuracy", "Validation predictions from the half not used to fit T, grouped by confidence. Bins with fewer than 15 predictions are left out.", [
    {"label": "what we want", "series": [diag], "note": "**On the dashed line, confidence is honest:** of all predictions made with 80 % confidence, 80 % are right."},
    {"label": "as trained", "series": [diag, S(raw, "crit", width=2.2, label="as trained")], "points": dots(raw, "crit"), "vars": f"largest gap: confidence {hi[0]:.2f}, accuracy {hi[1]:.2f}", "note": "**The trained network is overconfident.** Every point lies below the line: it promises more than it delivers. Cross-entropy keeps pushing for more confidence long after the answers on the training set are right."},
    {"label": "after scaling", "series": [diag, S(raw, "crit", width=1.2, label="as trained"), S(cal, "good", width=2.2, label="temperature scaled")], "points": dots(cal, "good"), "note": "**Dividing the logits by one number brings the points much closer.** The order of the classes does not change, so accuracy is the same. The bins with few predictions still wobble."}],
    xlim=[0.3, 1], ylim=[0.2, 1.3], xlabel="mean confidence in the bin", ylabel="accuracy in the bin", hint="Three steps")
blocks = [
    H2("01", "questions", "One number is not an evaluation"),
    P("\"87 % accuracy\" answers none of the questions you will be asked. Which cases fail? Can I trust the confidence? Would the result hold with another seed? Which part of the design helped? This lesson answers all of them for one small network."),
    SETUP,
    TABLE(["Task", "Main metrics", "Where it is taught"], [
        ["Classification", "Accuracy if balanced; otherwise F1, or average precision", "This lesson and 10.4"], ["Detection", "IoU and mean average precision", "2.7"], ["Segmentation", "IoU and Dice", "2.8 and 10.3"],
        ["Regression and forecasting", "MAE and RMSE against a naive forecast", "4.8 and 4.10"], ["Language models", "Cross-entropy, perplexity, bits per character", "10.5"], ["Retrieval and embeddings", "Recall at k", "8.1"], ["Any model giving probabilities", "Log loss and calibration", "This lesson"]]),
    H2("02", "errors", "Read the errors"), ERR,
    P("More than half of all the errors happen among four kinds of upper-body clothing, and that is no surprise at 28 pixels. The other finding is stranger: 84 **sneakers** are called boots. These two differ clearly in shape, so a mistake like this deserves a closer look. Section 05 comes back to it."),
    H2("03", "calibration", "Can you trust the confidence?"), CAL, trace,
    P("The **expected calibration error** (ECE) is the average gap between confidence and accuracy. **Temperature scaling** fits a single number T on validation data and divides the logits by it. Here ECE falls from 0.053 to 0.021 and log loss improves, while accuracy stays exactly the same. Do this whenever someone acts on the confidence."),
    H2("04", "seeds", "How much is luck?"), SEEDS,
    P("Nothing changed except the random seed, and the scores run from 80.5 % to 85.9 %. Four runs are close together and one is far off. If you had compared two ideas with one run each, a gap of five points could have meant nothing. Report the mean and the spread, and look at the individual runs."),
    H2("05", "ablation", "What is each part worth?"),
    P("An **ablation** removes one part at a time and keeps everything else. It is how you find out which of your choices matter:"), ABL,
    P("Two sensible-looking defaults are **hurting**. Without dropout the model is better with every seed, and the same is true without flips. Batch norm makes little difference in this setting."),
    P("Why would flips hurt? One idea: all the shoes in this dataset point the same way, so flipping creates shoes that never occur. That would also explain the sneakers called boots in section 02. It is a good story, so test it:"),
    FLIP,
    P("The first half is true: at least 93 % of the images of each kind of shoe are heavier on the same side. The second half is **not** supported. Without flips, sneakers are called boots less often with one seed and more often with the other two. The large confusion in section 02 was mostly a feature of that one training run. Flips do cost accuracy overall, but this experiment does not say why."),
    P("Dropout slows learning down, and six epochs on 6,000 images are short, so overfitting may not be the main problem yet. That is also only a guess until someone tests it with longer training. Treat the ablation as a result about *this* setup."),
    CALLOUT("trap", "A good story is not evidence", "It is easy to explain a result after seeing it, and the explanation usually sounds right. Turn it into a prediction that could fail, then check. The one above failed, in three minutes."),
    CALLOUT("insight", "The default settings are a hypothesis", "Dropout, flips and batch norm appear in almost every tutorial, including the model at the top of this page. Two of the three made it worse here. An ablation with three seeds took a few minutes, and no amount of reading would have told you."),
    H2("06", "tuning", "Tuning without fooling yourself"),
    P("Draw learning rate and weight decay on a **log scale**, because the difference between 0.0001 and 0.001 matters as much as between 0.001 and 0.01. Random search usually beats a grid: with the same number of runs it tries more different values of the setting that matters."),
    TUNE,
    P("Learning rates around 0.0005 to 0.004 all do well here, and both ends do worse. But the top four lie within 0.6 points, which is less than the variation between seeds. So the search found a good *region*, not a best setting. Rerun the top few with several seeds before you choose. Optuna automates the search and stops bad runs early."),
    H2("07", "test", "The test set, once"), FINAL,
    P("An interval says how far the score could be off because the test set is only a sample. With 10,000 images it is ±0.7 points, with 300 it is nearly ±4. It does not include the luck of the seed, which was larger than that here."),
    CALLOUT("trap", "Choosing on the test set", "If you try 20 models on the test set and report the best, the score is too high, even though each single measurement was correct. Make all choices on validation data: early stopping, settings, thresholds and temperature. If you looked at the test set and changed something afterwards, you need a new one."),
    DIAGRAM("steps", "What to record for every run", "If a result cannot be reproduced, it cannot be defended.", items=[
        {"label": "Code and configuration", "desc": "The commit, and every setting, including those you left at the default."}, {"label": "Data version and split", "desc": "A hash or snapshot, and which rows went where."},
        {"label": "Seeds and library versions", "desc": "Fixed seeds make a run repeatable on one machine. Other hardware can still differ in the last digits."}, {"label": "Curves, not just the final number", "desc": "Loss per epoch for training and validation."}, {"label": "The decision", "desc": "One line on what you concluded and why. MLflow (Lesson 10.6) stores the rest."}]),
    EX("Is the difference real?", "advanced", 40, ["Train the model with and without batch norm for 15 epochs. Compare them on the test images with a **paired** bootstrap: resample images, and compute the accuracy difference on each sample. Can you say which is better?"],
       ["Count the images where only one model is right", "Use the same resampled images for both models", "State what the interval does not cover"], "The difference depends only on the images where exactly one of the models is right.", SOL),
    CALLOUT("scenario", "The improvement that vanished", "A team reports that a new loss function adds 1.2 points, and plans a rollout. A colleague asks for the seeds. There was one run each. With five seeds each, the old loss ranges over 2 points and the means differ by 0.1. The team had spent three weeks on it. Now they measure the seed-to-seed spread once at the start of each project, and any claimed gain must be larger than that spread."),
]
L = lesson("9.1",
    lede="**Anyone can report one good number. The skill is knowing whether to believe it.** This lesson takes a small image classifier apart: its errors, its confidence, its luck, and which of its parts help. Two standard choices turn out to make it worse.",
    objectives=["Turn a confusion matrix into a plan", "Measure and repair calibration", "Report results over several seeds", "Run and read an ablation", "Tune on a log scale and use the test set once"],
    prerequisites=["0.4", "1.7"], blocks=blocks,
    takeaways=["Look at which classes are confused before you change the model.", "Networks trained with cross-entropy are often overconfident.", "Temperature scaling improves calibration and leaves accuracy unchanged.", "Here the seed alone moved accuracy by over five points.", "Ablate your defaults: dropout and flips both hurt in this setup.", "Search learning rate and weight decay on a log scale.", "Give an interval with a test score, and use the test set once."],
    quiz=[Q("A model is 92 % confident on average and 86 % accurate. What is it?", ["Underconfident on most images", "Overconfident, so poorly calibrated", "Well calibrated, but badly trained", "Overfitted, with a leaking test set"], 1, "Confidence above accuracy means the model promises more than it delivers. Temperature scaling on validation data usually fixes most of this."),
          Q("Why does temperature scaling not change accuracy?", ["It is applied only to the correct predictions", "Dividing all logits keeps their order", "It changes the labels and not the model", "The temperature is always very close to one"], 1, "The largest logit stays the largest after division by a positive number, so the predicted class is the same. Only the probabilities become softer or sharper."),
          Q("Model B beats model A by 0.5 points, one run each. Seeds vary by 2 points. What do you conclude?", ["Model B is better and should be released", "Nothing yet: run several seeds of each", "Model A is better, because it varies less", "The test set must be far too large for this"], 1, "The difference is smaller than the noise. Use several seeds per model, and compare them in pairs when they share the seed and the data."),
          Q("You have a convincing explanation for an error pattern. What is the next step?", ["Write it in the report as the cause", "Test a prediction that could prove it wrong", "Change the model so the pattern disappears", "Ask whether other teams have seen the same thing"], 1, "Explanations made after the fact are cheap. On this page a plausible one about flipped shoes failed as soon as it was tested with three seeds.")],
    interview=[IQ("Junior", "Why do you need both a validation and a test set?", "Choices on validation, honest final estimate on test.", "I use validation data to make choices, such as when to stop or which learning rate to use. After many choices the validation score is too optimistic, because I picked what looked good there. The test set played no part in any choice, so its score is an honest estimate. I look at it once.", "**Likely follow-up:** *What if data is scarce?* Cross-validation for the choices, with a small untouched test set at the end."),
               IQ("Mid", "How would you show that a change to a model really helps?", "Same data, several seeds, paired comparison, interval, per-class check.", "I change one thing, keep data and budget the same, and run at least three to five seeds of both versions. I compare them in pairs with the same seed and report the mean difference and its spread. On the test set I use a paired bootstrap over the examples. I also check the important classes separately, because a better average can hide a worse class.", "**Likely follow-up:** *What if you can afford only one run?* Then I say so, and treat small differences as unknown."),
               IQ("Senior", "Your team runs hundreds of experiments and progress feels random. What do you change?", "Noise floor, protected test set, tracking, hypotheses, ablations of the baseline.", "First I measure the noise: five seeds of the current baseline. Any claim smaller than that needs more runs. Then I lock the test set so that only a release check can use it. Every run is tracked with code, data version and settings. Each experiment starts with one sentence saying what we expect and which number would change our mind. And I would ablate the baseline itself. Old choices pile up, and in a recent ablation of mine two of three standard components were making the model worse. Removing them was worth more than any new idea that week.", "**Likely follow-up:** *How do you stop people overfitting the validation set?* Refresh it now and then, and limit how many variants are compared on it.")])
emit(L, "courses/dl/lessons/09_engineering/9.1.js", "Evaluating Deep Models and Running Experiments")
