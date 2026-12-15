"""Lesson 10.3 — Project: Segmentation with U-Net."""
from mk import (CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson)

C = Cells()
DATA = C.code("Scenes where the correct mask is known (executed)", '''
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F
from torchvision import datasets
def scenes(n, train, seed):
    """64 x 64 images: two small digits to find, on a wavy background, with lines as distractors and noise."""
    d = datasets.MNIST("data", train=train, download=True).data.float()[:, None] / 255; g = np.random.default_rng(seed)
    x, m = np.zeros((n, 64, 64), np.float32), np.zeros((n, 64, 64), np.float32); r, c = np.mgrid[:64, :64]
    small = F.interpolate(d[:10000], size=20, mode="bilinear", antialias=True)[:, 0].numpy()
    for i in range(n):
        x[i] = 0.35 + 0.2 * np.sin(r / g.uniform(4, 12) + g.uniform(0, 6)) * np.cos(c / g.uniform(4, 12))
        for _ in range(4):
            k, s, w = g.integers(0, 64), g.uniform(-0.5, 0.5), g.uniform(0.8, 1.6); x[i][np.abs(r - k - s * c) < w] = g.uniform(0.6, 1)
        for _ in range(2):
            a, b = g.integers(0, 44, 2); s = small[g.integers(len(small))]; box = np.s_[a:a + 20, b:b + 20]
            x[i][box] = np.maximum(x[i][box], s * g.uniform(0.7, 1)); m[i][box] = np.maximum(m[i][box], s > 0.5)
        x[i] += g.normal(0, 0.08, (64, 64))
    return torch.tensor(x)[:, None], torch.tensor(m)[:, None]
(X, M), (Xv, Mv), (Xt, Mt) = scenes(1500, True, 0), scenes(200, True, 1), scenes(400, False, 2)
print("images", tuple(X.shape), " masks", tuple(M.shape))
print(f"pixels that belong to a digit: {M.mean():.1%}; calling everything background is right on {1 - Mt.mean():.1%} of test pixels")
''')
METRIC = C.code("IoU and Dice on a tiny example (executed)", '''
def counts(p, t):
    p, t = p.bool().flatten(1), t.bool().flatten(1); return (p & t).sum(1).float(), (p & ~t).sum(1).float(), (~p & t).sum(1).float()
def iou(p, t): tp, fp, fn = counts(p, t); return tp / (tp + fp + fn).clamp(min=1)
def dice(p, t): tp, fp, fn = counts(p, t); return 2 * tp / (2 * tp + fp + fn).clamp(min=1)
truth, guess = torch.zeros(1, 1, 6, 6), torch.zeros(1, 1, 6, 6)
truth[..., 1:4, 1:4] = 1; guess[..., 2:5, 2:5] = 1               # two 3 x 3 squares, one step apart
tp, fp, fn = (int(v) for v in counts(guess, truth))
print(f"tp {tp}, fp {fp}, fn {fn}")
print(f"IoU  = {tp} / {tp + fp + fn} = {iou(guess, truth).item():.3f}")
print(f"Dice = {2 * tp} / {2 * tp + fp + fn} = {dice(guess, truth).item():.3f}")
print(f"pixel accuracy = {(guess == truth).float().mean():.3f}")
''')
UNET = C.code("A small U-Net, with the shapes printed (executed)", '''
def double(a, b):
    return nn.Sequential(nn.Conv2d(a, b, 3, padding=1), nn.BatchNorm2d(b), nn.ReLU(), nn.Conv2d(b, b, 3, padding=1), nn.BatchNorm2d(b), nn.ReLU())
class UNet(nn.Module):
    def __init__(self, w=12, skips=True):
        super().__init__(); self.skips = skips; k = 2 if skips else 1
        self.d1, self.d2, self.d3, self.mid = double(1, w), double(w, 2 * w), double(2 * w, 4 * w), double(4 * w, 8 * w)
        self.u3, self.u2, self.u1 = (nn.ConvTranspose2d(2 * c, c, 2, 2) for c in (4 * w, 2 * w, w))
        self.c3, self.c2, self.c1 = (double(k * c, c) for c in (4 * w, 2 * w, w)); self.out = nn.Conv2d(w, 1, 1)
    def forward(self, x, show=False):
        a = self.d1(x); b = self.d2(F.max_pool2d(a, 2)); c = self.d3(F.max_pool2d(b, 2)); h = self.mid(F.max_pool2d(c, 2))
        if show: print("down ", *(tuple(t.shape[1:]) for t in (a, b, c, h)))
        seen = []
        for up, conv, skip in ((self.u3, self.c3, c), (self.u2, self.c2, b), (self.u1, self.c1, a)):
            h = up(h); h = conv(torch.cat([h, skip], 1) if self.skips else h); seen.append(tuple(h.shape[1:]))
        if show: print("up   ", *seen)
        return self.out(h)                                       # one logit per pixel
m = UNet(); print("output", tuple(m(X[:2], show=True).shape), f" {sum(p.numel() for p in m.parameters()):,} parameters")
''')
TRAIN = C.code("Training with and without skips, and with two losses (executed)", '''
def dice_loss(z, t):
    p, t = z.sigmoid().flatten(1), t.flatten(1); return 1 - ((2 * (p * t).sum(1) + 1) / (p.sum(1) + t.sum(1) + 1)).mean()
bce = F.binary_cross_entropy_with_logits
losses = {"BCE": bce, "BCE + Dice": lambda z, t: bce(z, t) + dice_loss(z, t)}
@torch.no_grad()
def predict(m, x): m.eval(); return torch.cat([m(b) for b in x.split(100)])
def fit(skips, loss, epochs=10):
    torch.manual_seed(0); m = UNet(skips=skips); opt = torch.optim.AdamW(m.parameters(), lr=3e-3)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, 3e-3, total_steps=epochs * 47); log = []
    for _ in range(epochs):
        m.train()
        for b in torch.randperm(len(X)).split(32):
            opt.zero_grad(); losses[loss](m(X[b]), M[b]).backward(); opt.step(); sched.step()
        log.append(iou(predict(m, Xv) > 0, Mv).mean().item())
    return m, log
runs = {}
for skips, loss in ((False, "BCE"), (False, "BCE + Dice"), (True, "BCE"), (True, "BCE + Dice")):
    runs[skips, loss] = m, log = fit(skips, loss)
    print(f"skips {str(skips):5s}  {loss:10s}  validation IoU after epochs 1, 4, 10:  " + "  ".join(f"{log[e]:.3f}" for e in (0, 3, 9)))
''')
C.data("logs", "print(json.dumps([[round(v, 4) for v in r[1]] for r in runs.values()]))")
TEST = C.code("Threshold on validation, then test once (executed)", '''
model = runs[True, "BCE + Dice"][0]; pv, pt = predict(model, Xv).sigmoid(), predict(model, Xt).sigmoid()
grid = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8]; pick = lambda s: max(grid, key=lambda c: iou(s > c, Mv).mean().item()); best = pick(pv)
for name, p in (("all background", pt > 2), ("brightness threshold", Xt > pick(Xv)), ("U-Net", pt > best)):
    print(f"{name:21s} IoU {iou(p, Mt).mean():.3f}   Dice {dice(p, Mt).mean():.3f}   pixel accuracy {(p == Mt.bool()).float().mean():.1%}")
each = iou(pt > best, Mt); print(f"U-Net threshold {best}; IoU of the worst image {each.min():.3f}, 5th percentile {each.quantile(0.05):.3f}, median {each.median():.3f}")
''')
C.data("show", '''
i = int(each.argsort()[200]); spots = [(Mt[i, 0, r:r + 20, c:c + 20].sum().item(), r, c) for r in range(0, 44, 2) for c in range(0, 44, 2)]
_, r, c = max(spots); w = lambda t, f: [[f(v) for v in row] for row in t[r:r + 20:2, c:c + 20:2].tolist()]
print(json.dumps([w(Xt[i, 0], lambda v: round(v, 1)), w(Mt[i, 0], int), w(pt[i, 0], lambda v: round(v, 1))]))
''')
SOL = C.solution("solution.py", '''
def edge(m): return F.max_pool2d(m, 3, 1, 1) + F.max_pool2d(-m, 3, 1, 1) > 0      # mask grown by a pixel, minus mask shrunk by a pixel
band = edge(Mt); print(f"the edge band covers {band.float().mean():.0%} of all pixels")
for (skips, loss), (m, _) in runs.items():
    p = (predict(m, Xt) > 0).float(); wrong = p != Mt
    print(f"skips {str(skips):5s} {loss:10s}  IoU {iou(p, Mt).mean():.3f}   wrong in the band {wrong[band].float().mean():.1%}, elsewhere {wrong[~band].float().mean():.2%}, share of all errors in the band {wrong[band].sum() / wrong.sum():.0%}")
''', ["`max_pool2d` with stride 1 grows a mask by one pixel, and applied to the negative it shrinks it. The difference is a band along the border.",
      "Real masks are drawn by people who disagree about the last pixel or two, so a perfect IoU is not a sensible target."])
C.run()
img, msk, prb = C["show"]
hit = lambda f: [[r, c] for r in range(10) for c in range(10) if f(r, c)]
trace = GRID("One digit as the network sees it", "Every second pixel of a 20 × 20 window around one digit in a test image.", [
    {"label": "input", "cells": img, "note": "**Brightness alone.** The digit, the distractor lines and parts of the background all reach 0.7 or more. Try to find the digit by eye: no threshold will do it."},
    {"label": "true mask", "cells": msk, "good": hit(lambda r, c: msk[r][c]), "note": "**The answer we want:** 1 where a pixel belongs to a digit."},
    {"label": "predicted", "cells": prb, "good": hit(lambda r, c: prb[r][c] > 0.6 and msk[r][c]), "crit": hit(lambda r, c: prb[r][c] > 0.6 and not msk[r][c]), "warn": hit(lambda r, c: prb[r][c] <= 0.6 and msk[r][c]),
     "note": "**The network's probabilities.** Green: found. Red: wrongly marked. Orange: missed, if there are any. The bright line at the bottom is correctly ignored, and the errors touch the digit's edge."}], hint="Three steps")
logs = C["logs"]; names = ["no skips, BCE", "no skips, BCE + Dice", "skips, BCE", "skips, BCE + Dice"]; tones = ["crit", "warn", "accent", "good"]
ser = lambda k: S([[i + 1, v] for i, v in enumerate(logs[k])], tones[k], label=names[k], width=2.2)
curves = PLOT("Four networks, two questions", "Validation IoU after each epoch. One seed per network.", [
    {"label": "no skips, BCE", "series": [ser(0)], "note": "**Almost nothing.** With 2.5 % digit pixels, saying \"background\" everywhere gives a low cross-entropy, and this network settles there."},
    {"label": "add Dice", "series": [ser(0), ser(1)], "note": f"**The Dice loss rescues it.** Predicting only background now costs a lot, so the network has to find the digits. It reaches {logs[1][-1]:.2f}."},
    {"label": "add skips", "series": [ser(0), ser(1), ser(2)], "note": f"**Skip connections matter more.** Even with plain BCE the IoU is {logs[2][-1]:.2f}, and it learns from the first epoch."},
    {"label": "both", "series": [ser(0), ser(1), ser(2), ser(3)], "note": f"**Both together: {logs[3][-1]:.2f}.** With skips in place, Dice adds only a little here. One seed cannot say whether that last difference is real."}],
    xlim=[0.7, 10.3], ylim=[0, 1.15], xlabel="epoch", ylabel="validation IoU", hint="Four steps")
blocks = [
    H2("01", "brief", "The brief"),
    P("Classification says *what* is in an image. Segmentation says *which pixels* belong to it. Doctors outline tumours this way, and cars find the road. You will build a **U-Net**, the standard network for this, and measure which of its ideas really matter."),
    P("The images here are constructed: two small handwritten digits on a wavy background, with bright lines as distractors and added noise. That makes the true mask exact and the project runnable on a laptop. The network, the losses and the metrics are the ones you would use on real scans."),
    DATA,
    P("The second number is the warning. Because digits are so small, an empty mask is right on 97.5 % of the pixels. **Pixel accuracy is useless here.**"),
    H2("02", "metrics", "IoU and Dice"),
    MATH("\\mathrm{IoU} = \\frac{TP}{TP + FP + FN}, \\qquad \\mathrm{Dice} = \\frac{2\\,TP}{2\\,TP + FP + FN}", "Both ignore correctly labelled background. Dice = 2·IoU / (1 + IoU), so they always rank two masks the same way."),
    METRIC,
    P("Two 3 × 3 squares that miss each other by one step share 4 pixels. Pixel accuracy says 0.72 and IoU says 0.29. Small shifts cost a lot on small objects."),
    H2("03", "unet", "The U-Net"),
    DIAGRAM("flow", "Down to understand, up to locate", "Skip connections carry the detail across. Shapes are (channels, height, width).", cols=4,
            nodes=[N("a", "12, 64, 64", "full detail", "accent"), N("b", "24, 32, 32", None, "accent"), N("c", "48, 16, 16", None, "accent"), N("m", "96, 8, 8", "sees a wide area", "violet"),
                   N("a2", "12, 64, 64", "one logit per pixel", "good"), N("b2", "24, 32, 32", None, "good"), N("c2", "48, 16, 16", None, "good")],
            edges=[["a", "b", "pool"], ["b", "c", "pool"], ["c", "m", "pool"], ["m", "c2", "up"], ["c2", "b2", "up"], ["b2", "a2", "up"], ["a", "a2", "skip", "dashed"], ["b", "b2", "skip", "dashed"], ["c", "c2", "skip", "dashed"]]),
    UNET,
    P("Going down, each step halves the size and doubles the channels. At the bottom, 8 × 8 cells know roughly *what* is *where*, but not which exact pixels. Going up restores the size, and the skips bring back the fine detail from the way down."),
    H2("04", "train", "Which parts matter?"),
    P("Train four versions: with and without skips, each with plain binary cross-entropy (BCE) and with **Dice loss** added. Dice loss rewards overlap directly, so a large background cannot drown the signal."),
    TRAIN, curves,
    CALLOUT("trap", "97.5 % accurate and completely useless", "The first network would look excellent in a report that shows only pixel accuracy. It has learned to say \"nothing here\". Whenever the object is small, compare with the empty mask, and use IoU or Dice."),
    H2("05", "test", "Test, and look at the bad cases"), TEST, trace,
    P("The mean IoU is 0.736, but the worst image scores 0.252 and one in twenty falls below 0.5. In practice those are the cases that matter, so report the low percentiles and look at those images. The threshold of 0.6 was chosen on validation data."),
    H2("06", "real", "What changes with real data"),
    TABLE(["Here", "In a real project"], [
        ["Exact masks for free", "Masks drawn by hand, slowly, with disagreement between people"], ["Network from scratch", "A pretrained encoder, for example from `segmentation_models_pytorch`"],
        ["64 × 64 images", "Large images cut into overlapping tiles, with predictions merged"], ["One class", "Several classes: softmax and cross-entropy plus Dice for each class"],
        ["No augmentation", "Image and mask must be cropped, flipped and rotated **together**"]]),
    EX("Where are the errors?", "advanced", 35, ["Mark a thin band along the border of every true mask. Compare the error rate inside the band with the rest of the image for all four networks. What share of all errors lies at the edges?"],
       ["Build the band with max pooling", "Report its share of all pixels", "Compare the four networks"], "Growing a mask by one pixel is a 3 × 3 max pool with stride 1.", SOL),
    P("The band covers 6 % of the pixels and holds about nine errors in ten. The networks without skips are wrong there more than twice as often: 30.8 % against 12.1 % with the same loss. That is exactly the detail that skips provide."),
    CALLOUT("scenario", "The same patient on both sides", "A hospital team reports a Dice of 0.91 on brain scans. Another hospital gets 0.68 with the same model. Each scan is a stack of 150 slices, and the team had split the *slices* at random. Neighbouring slices are nearly identical, so the test set was almost a copy of the training set. Split by patient, and test on a hospital that supplied no training data."),
]
L = lesson("10.3",
    lede="**Label every pixel instead of the whole image.** You will build a U-Net, train it with and without its famous skip connections, and find out why a model with 97.5 % pixel accuracy can be worthless.",
    objectives=["Compute IoU and Dice by hand", "Build a U-Net and trace its shapes", "Train with Dice loss when objects are small", "Show by ablation what skip connections add", "Report the bad cases, not only the mean"],
    prerequisites=["2.8", "9.1"], blocks=blocks,
    takeaways=["Pixel accuracy is useless when the object covers few pixels.", "IoU and Dice ignore the background that was labelled correctly.", "The encoder finds what is there, and skips restore where exactly.", "Without skips and Dice, the network learned to predict nothing.", "Adding Dice to cross-entropy protects small objects.", "About nine errors in ten lay within a thin band at the edges.", "Split medical images by patient, never by slice."],
    quiz=[Q("A mask overlaps the truth in 30 pixels, with 10 extra and 20 missed. What is the IoU?", ["0.30", "0.50", "0.60", "0.67"], 1, "30 / (30 + 10 + 20) = 0.50. Dice would be 60 / (60 + 30) = 0.67, which is always at least as high as IoU."),
          Q("What do skip connections in a U-Net carry?", ["The gradient of the loss at each step", "Fine spatial detail from the encoder", "The class of each object in the image", "A copy of the input at lower quality"], 1, "Pooling throws exact positions away. The skips hand the decoder the high-resolution feature maps from before each pooling step."),
          Q("Objects cover 1 % of the pixels. Why add Dice loss to cross-entropy?", ["It trains twice as fast on large images", "It depends on overlap, not on background", "It removes the need for any threshold", "It makes the masks smoother at the edges"], 1, "Cross-entropy averages over all pixels, and 99 % are easy background. Dice is computed from the overlap, so missing the object is expensive however small it is."),
          Q("How should a flip be applied as augmentation here?", ["To the image only, to add variety", "To the image and its mask together", "To the mask only, to save memory", "To neither, since masks cannot flip"], 1, "The mask is the label of each pixel. If only the image is flipped, the labels point at the wrong pixels.")],
    interview=[IQ("Junior", "Explain the U-Net architecture.", "Encoder, bottleneck, decoder, skips, per-pixel output.", "It has an encoder that shrinks the image while adding channels, so it understands what is there. A decoder enlarges the result back to full size and outputs one prediction per pixel. Skip connections concatenate the encoder's feature maps into the decoder at the same resolution, which restores exact positions lost in pooling.", "**Likely follow-up:** *Concatenate or add?* U-Net concatenates. Adding, as in ResNet, uses less memory and also works."),
               IQ("Mid", "Your segmentation model has 99 % pixel accuracy and the doctors say it misses lesions. What do you do?", "Right metric, per-lesion recall, loss, sampling, thresholds.", "Pixel accuracy is dominated by background, so I switch to Dice and to recall per lesion, because a missed small lesion hardly moves a pixel average. Then I change training: Dice or focal loss with cross-entropy, and patches sampled so that many contain a lesion. I lower the threshold on validation data to the recall the doctors need. And I look at the missed lesions together with them.", "**Likely follow-up:** *Why per lesion?* One large lesion can hide ten small misses in a pixel-based score."),
               IQ("Senior", "How would you take a segmentation model into clinical use?", "Data splits by patient and site, annotator agreement, failure detection, workflow, regulation.", "I split by patient and hold out whole hospitals. I have part of the data labelled by several experts, because their agreement is the ceiling a model can reach. I report Dice and lesion recall per site, scanner and lesion size, with intervals, and I study the lowest percentiles. The model proposes and the doctor edits, which keeps control with the doctor and produces new labels. I need a check for unusual inputs, such as another scanner, and monitoring of how much doctors correct. Medical software also needs regulatory clearance, so documentation and versioning start on the first day.", "**Likely follow-up:** *What is the first sign of trouble after launch?* The amount of editing per scan going up at one site.")])
emit(L, "courses/dl/lessons/10_projects/10.3.js", "Project: Segmentation with U-Net")
