"""Lesson 10.2 — Project: Image Classification with Augmentation and Transfer Learning."""
from mk import (CALLOUT, Cells, DIAGRAM, EX, GRID, H2, IQ, MATH, N, P, PLOT, Q, S, TABLE, emit, lesson)

C = Cells()
DATA = C.code("3,000 colour photographs (executed)", '''
import copy, numpy as np, torch, torch.nn as nn, torch.nn.functional as F
from torchvision import datasets, models
from torchvision.transforms import v2
tr, te = (datasets.CIFAR10("data", train=t, download=True) for t in (True, False))
part = lambda d, a, b: (torch.tensor(d.data[a:b]).permute(0, 3, 1, 2).float() / 255, torch.tensor(d.targets[a:b]))
(X, y), (Xv, yv), (Xt, yt) = part(tr, 0, 3000), part(tr, 40000, 41000), part(te, 0, 2000)
print("train", tuple(X.shape), " validation", len(Xv), " test", len(Xt)); print("per class:", y.bincount().tolist())
print("classes:", ", ".join(tr.classes))
mean, std = torch.tensor([0.485, 0.456, 0.406]).view(3, 1, 1), torch.tensor([0.229, 0.224, 0.225]).view(3, 1, 1)      # ImageNet statistics
prep = lambda x: (x - mean) / std
''')
SMALL = C.code("From scratch, with and without augmentation (executed)", '''
def small():
    layers, c = [], 3
    for w in (32, 64, 128): layers += [nn.Conv2d(c, w, 3, padding=1), nn.BatchNorm2d(w), nn.ReLU(), nn.MaxPool2d(2)]; c = w
    return nn.Sequential(*layers, nn.AdaptiveAvgPool2d(1), nn.Flatten(), nn.Dropout(0.2), nn.Linear(128, 10))
augment = v2.Compose([v2.RandomCrop(32, padding=4, padding_mode="reflect"), v2.RandomHorizontalFlip(), v2.ColorJitter(0.2, 0.2, 0.2)])
@torch.no_grad()
def acc(m, x, t): m.eval(); return (torch.cat([m(prep(b)) for b in x.split(250)]).argmax(1) == t).float().mean().item()
def fit(m, xs, ys, epochs, lr=4e-3, aug=None, seed=0):
    torch.manual_seed(seed); opt = torch.optim.AdamW(m.parameters(), lr=lr, weight_decay=0.01)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, lr, total_steps=epochs * -(-len(xs) // 64))
    for _ in range(epochs):
        m.train()
        for b in torch.randperm(len(xs)).split(64):
            xb = torch.stack([aug(i) for i in xs[b]]) if aug else xs[b]
            opt.zero_grad(); F.cross_entropy(m(prep(xb)), ys[b]).backward(); opt.step(); sched.step()
    return m
runs = {}
for name, aug in (("no augmentation", None), ("crop, flip, colour", augment)):
    torch.manual_seed(0); m = fit(small(), X, y, 40, aug=aug); runs[name] = m
    print(f"{name:19s} train {acc(m, X, y):.1%}   validation {acc(m, Xv, yv):.1%}")
''')
FROZEN = C.code("Pretrained and frozen: compute the features once (executed)", '''
from sklearn.linear_model import LogisticRegression
resnet = models.resnet18(weights=models.ResNet18_Weights.IMAGENET1K_V1).eval()
up = lambda x: F.interpolate(prep(x), size=112, mode="bilinear", antialias=True)          # 32 pixels are too few for this network
body = nn.Sequential(*list(resnet.children())[:-3])              # up to and including layer3
@torch.no_grad()
def features(x): return torch.cat([body(up(b)) for b in x.split(100)])
@torch.no_grad()
def last(f): return torch.cat([resnet.layer4(b).mean((2, 3)) for b in f.split(250)]).numpy()
Fa, Fv, Ft = features(X), features(Xv), features(Xt)
Pa, Pv, Pt = last(Fa), last(Fv), last(Ft)
print("after layer3:", tuple(Fa.shape), "  after layer4 and pooling:", Pa.shape)
probe = LogisticRegression(max_iter=2000, alpha=100).fit(Pa, y)
print(f"linear model on frozen features: train {probe.score(Pa, y):.1%}, validation {probe.score(Pv, yv):.1%}")
''')
FINE = C.code("Fine-tuning the last stage, with two learning rates (executed)", '''
def tune(epochs=6, body_lr=2e-4, head_lr=2e-3):
    torch.manual_seed(0)
    top = nn.Sequential(copy.deepcopy(resnet.layer4), nn.AdaptiveAvgPool2d(1), nn.Flatten(), nn.Dropout(0.2), nn.Linear(512, 10))
    opt = torch.optim.AdamW([{"params": top[0].parameters(), "lr": body_lr}, {"params": top[4].parameters(), "lr": head_lr}], weight_decay=0.01)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, epochs * 47); best, keep = 0, None
    for e in range(epochs):
        top.train()
        for b in torch.randperm(len(Fa)).split(64):
            opt.zero_grad(); F.cross_entropy(top(Fa[b]), y[b], label_smoothing=0.1).backward(); opt.step(); sched.step()
        top.eval()
        with torch.no_grad(): v = (top(Fv).argmax(1) == yv).float().mean().item()
        if v > best: best, keep = v, copy.deepcopy(top.state_dict())
        print(f"epoch {e}: validation {v:.1%}")
    top.load_state_dict(keep); return top.eval()
top = tune()
''')
FINAL = C.code("The test set, and the classes that stay hard (executed)", '''
with torch.no_grad(): zt = top(Ft)
print(f"small CNN, no augmentation {acc(runs['no augmentation'], Xt, yt):.1%}")
print(f"small CNN, augmented       {acc(runs['crop, flip, colour'], Xt, yt):.1%}")
print(f"frozen ResNet-18           {probe.score(Pt, yt):.1%}")
print(f"last stage fine-tuned      {(zt.argmax(1) == yt).float().mean():.1%}")
cm = torch.zeros(10, 10, dtype=torch.long)
for a, b in zip(yt, zt.argmax(1)): cm[a, b] += 1
r = cm.diag() / cm.sum(1); print("hardest classes:", ", ".join(f"{tr.classes[i]} {r[i]:.0%}" for i in r.argsort()[:3]))
off = cm.clone().fill_diagonal_(0); k = off.argmax().item(); print(f"most common mistake: {tr.classes[k // 10]} called {tr.classes[k % 10]}, {off.max()} times")
''')
SAVE = C.code("Save everything that is needed to predict (executed)", '''
full = nn.Sequential(body, top)
torch.save({"state": full.state_dict(), "classes": tr.classes, "size": 112, "mean": mean.flatten().tolist(), "std": std.flatten().tolist()}, "cifar.pt")
def load(path):
    ck = torch.load(path, weights_only=True); r = models.resnet18(weights=None)
    m = nn.Sequential(nn.Sequential(*list(r.children())[:-3]), nn.Sequential(r.layer4, nn.AdaptiveAvgPool2d(1), nn.Flatten(), nn.Dropout(0.2), nn.Linear(512, 10)))
    m.load_state_dict(ck["state"]); m.eval()
    pre = v2.Compose([v2.ToImage(), v2.ToDtype(torch.float32, scale=True), v2.Resize((ck["size"],) * 2, antialias=True), v2.Normalize(ck["mean"], ck["std"])])
    @torch.no_grad()
    def predict(image, k=3):
        p, i = m(pre(image)[None]).softmax(1)[0].topk(k); return [(ck["classes"][j], round(v, 3)) for v, j in zip(p.tolist(), i.tolist())]
    return predict
predict = load("cifar.pt"); image, label = te[0]                 # a PIL image, as a user would send it
print("true class:", te.classes[label], "  prediction:", predict(image))
''')
SOL = C.solution("solution.py", '''
for n in (100, 500, 3000):
    keep = torch.randperm(3000, generator=torch.Generator().manual_seed(0))[:n]
    frozen = LogisticRegression(max_iter=2000, alpha=100).fit(Pa[keep], y[keep]).score(Pv, yv)
    torch.manual_seed(0); scratch = acc(fit(small(), X[keep], y[keep], min(150, 120000 // n)), Xv, yv)
    print(f"{n:5d} images: from scratch {scratch:.1%}   frozen features {frozen:.1%}   gap {100 * (frozen - scratch):+.0f} points")
''', ["Pretrained features are ahead at every size, because they were learned from 1.28 million ImageNet photographs.",
      "They would help less on images that look nothing like photographs, such as spectrograms or microscope slides."])
C.run()
import math, re
rows = [[float(v) for v in re.findall(r"[\d.]+(?=%| images)", l)] for l in SOL["out"].splitlines()]
px = [math.log10(r[0]) for r in rows]
scr = [[round(x, 3), r[1]] for x, r in zip(px, rows)]; fro = [[round(x, 3), r[2]] for x, r in zip(px, rows)]
pt = lambda ps, t: [{"x": x, "y": y, "tone": t, "r": 4} for x, y in ps]
trace = PLOT("What pretraining is worth as labels grow", "Validation accuracy at 100, 500 and 3,000 training images, from the exercise at the end. The horizontal axis is log₁₀ of the number of images.", [
    {"label": "from scratch", "series": [S(scr, "warn", width=2.4, label="from scratch")], "points": pt(scr, "warn"), "vars": "   ".join(f"{int(r[0])}: {r[1]:.1f}%" for r in rows), "note": "**Training from scratch is hungry.** With 10 images per class the network reaches 32 %, where guessing gives 10 %. Every increase in data helps a lot."},
    {"label": "frozen features", "series": [S(scr, "warn", width=2.4, label="from scratch"), S(fro, "good", width=2.4, label="frozen ResNet-18")], "points": pt(scr, "warn") + pt(fro, "good"), "vars": "   ".join(f"{int(r[0])}: {r[2]:.1f}%" for r in rows), "note": "**The pretrained features start where the other ends.** With 100 images they match what the small network needs 3,000 for."},
    {"label": "the gap", "series": [S(scr, "warn", width=2.4, label="from scratch"), S(fro, "good", width=2.4, label="frozen ResNet-18")], "points": pt(scr, "warn") + pt(fro, "good"), "segs": [{"x1": a[0], "y1": a[1], "x2": b[0], "y2": b[1], "tone": "muted"} for a, b in zip(scr, fro)], "vars": "   ".join(f"gap {r[2] - r[1]:.0f}" for r in rows), "note": "**The gap narrows as data grows,** from about 30 points to 19. It may close with far more images, but few projects ever get there."}],
    xlim=[1.9, 3.6], ylim=[0, 110], xlabel="log₁₀ training images", ylabel="validation accuracy, %", hint="Three steps")
blocks = [
    H2("01", "brief", "The brief"),
    P("You get 3,000 labelled colour photographs in ten classes, a laptop without a GPU, and an afternoon. How good a classifier can you build? This is the usual situation at work, and it is where transfer learning matters most. The project tries four approaches on the same split and compares them."),
    DATA,
    P("The images come from CIFAR-10 and are tiny: 32 × 32 pixels. Each class has about 300 examples, so accuracy is a fair metric and guessing scores 10 %."),
    H2("02", "scratch", "Approach 1 and 2: from scratch"),
    P("First a small CNN trained on these images alone, with and without **augmentation**: random crops, left-right flips and small colour changes, new in every epoch."),
    SMALL,
    P("Without augmentation the network nearly memorises the training set: 98.8 % there and 62.7 % on validation. Augmentation makes memorising hard and narrows the gap to 12 points, but validation rises by only 2. It slows overfitting. It does not replace missing data. With 1,000 validation images a difference of two points could also be partly luck."),
    CALLOUT("trap", "Augment only the training images", "Validation and test images must look like what users will send. If you put random crops there too, the score becomes noisy and no longer measures the real task. Also check that each change keeps the label: a flipped dog is a dog, but a flipped \"b\" is a \"d\"."),
    H2("03", "frozen", "Approach 3: frozen pretrained features"),
    P("ResNet-18 was trained on 1.28 million ImageNet photographs. Use it as a fixed feature extractor and fit a linear model on its output:"),
    DIAGRAM("flow", "Split the network where training starts", "Everything left of the split is computed once and stored, so each later experiment takes seconds or a few minutes.", cols=4,
            nodes=[N("i", "images", "(N, 3, 112, 112)", "violet"), N("b", "stem to layer3", "frozen, run once → (N, 256, 7, 7)", None), N("l", "layer4", "fine-tuned later → (N, 512)", "accent"), N("h", "new head", "(N, 10)", "good")],
            edges=[["i", "b"], ["b", "l", "cached"], ["l", "h"]]),
    FROZEN,
    P("81.0 %, with no network training at all. Two details matter. The images are normalised with the **ImageNet** statistics, because the network expects them. And they are enlarged to 112 pixels, since ResNet shrinks its input 32 times, which would leave a single pixel of a 32-pixel image."),
    H2("04", "finetune", "Approach 4: fine-tune the last stage"), FINE,
    P("The pretrained stage gets a learning rate ten times smaller than the new head, for the reason given in Lesson 2.5. After 5 of the 6 epochs the score is flat, and the code keeps the weights of the best epoch. One weakness to admit: caching the features means no augmentation here, since the stored features belong to fixed images."),
    H2("05", "test", "One look at the test set"), FINAL,
    P("From 62.1 % to 85.7 % with the same 3,000 images. Nearly all of the gain comes from pretraining. Cats and dogs are confused most, which is a sensible mistake at 32 pixels and tells you which images to collect next."),
    trace,
    H2("06", "save", "Save what prediction needs"), SAVE,
    P("A checkpoint with weights alone is not enough. Whoever loads it also needs the class names in order, the input size and the normalisation. `weights_only=True` makes sure that loading a file cannot run code hidden in it."),
    EX("How much is pretraining worth?", "core", 40, ["Repeat the comparison between the small CNN and frozen features with 100, 500 and 3,000 training images. How does the gap change?"],
       ["Use the same images for both at each size", "Give the small CNN more epochs when it has fewer images", "Evaluate on the full validation set"], "The frozen features are already computed, so only the linear model has to be refitted.", SOL),
    CALLOUT("scenario", "97 % on validation, 70 % in the app", "A team sorts photos of used furniture and reports 97 %. Live accuracy is 70 %. Each seller had uploaded several photos of the same chair, and a random split put some in training and others in validation. The model recognised rooms and carpets. After splitting by seller, the validation score fell to 72 %, which was finally the truth, and the team could start to improve it."),
]
L = lesson("10.2",
    lede="**Three thousand photos, no GPU, one afternoon.** Four approaches on the same data go from 62 % to 86 % accuracy, and the biggest step comes from a network somebody else trained. You finish with a file that predicts on new images.",
    objectives=["Train a small CNN with and without augmentation", "Use a pretrained network as a feature extractor", "Cache features to make experiments cheap", "Fine-tune the last stage with two learning rates", "Save a model together with its preprocessing"],
    prerequisites=["2.5", "2.6", "0.4"], blocks=blocks,
    takeaways=["With little data, start from a pretrained network.", "Augmentation narrowed the overfitting gap but gained only about 2 points.", "A linear model on frozen features gave 81 % without training a network.", "Fine-tuning the last stage added about 4 more points on the test set.", "Cached features make experiments fast but rule out augmentation.", "Use the preprocessing the pretrained model was trained with.", "Save class names, input size and normalisation with the weights."],
    quiz=[Q("Training accuracy is 98.8 % and validation 62.7 %. What does this show?", ["The network is too small for the task", "The network has memorised its training images", "The learning rate was much too low to learn anything", "The validation labels must contain errors"], 1, "It fits the training images almost perfectly and does not generalise. More data, augmentation, regularisation or pretrained features address that."),
          Q("Why can the frozen layers be run only once?", ["Their outputs never change for a given image", "They contain no parameters at all that need updating", "PyTorch stores every output automatically", "The pretrained network runs only on a GPU"], 0, "Fixed weights and fixed images give fixed outputs. Once you augment the images or unfreeze the layers, the stored features are no longer valid."),
          Q("Why enlarge the 32-pixel images before ResNet-18?", ["To add detail that the small images lack", "The network shrinks its input 32 times", "PyTorch rejects any image below 112 pixels", "To make training use less memory overall"], 1, "Resizing adds no information. It gives the network's filters objects at a scale closer to what they saw in training, and a 7 × 7 map in place of a single cell."),
          Q("What should be stored with the weights?", ["Only the final test accuracy", "Class order, input size and normalisation", "The complete set of training images that was used", "The optimiser's momentum for each layer"], 1, "Without them the model cannot be used correctly. Wrong normalisation or a different class order gives wrong answers without any error.")],
    interview=[IQ("Junior", "When would you use transfer learning?", "Little data, similar inputs, freeze or fine-tune.", "Nearly always for images when I have fewer than tens of thousands of labels. I take a network pretrained on a large dataset and replace its last layer. With very little data I freeze the rest and train only the new layer. With more I unfreeze the last stages at a small learning rate.", "**Likely follow-up:** *When does it help less?* When the images differ greatly from photographs, though it is still a cheap first try."),
               IQ("Mid", "How do you decide how many layers to unfreeze?", "Frozen baseline, then unfreeze from the end while validation improves.", "I measure the frozen baseline first. Then I unfreeze one stage at a time from the output side, with a learning rate 10 or more times smaller than the head's, and go on as long as validation improves. In my project the frozen model had 81.0 % on validation and unfreezing the last stage gave 85.5 %. I also keep batch-norm layers of the frozen part in eval mode, so their statistics do not drift.", "**Likely follow-up:** *What if fine-tuning is worse than frozen?* The learning rate is probably too high, or there is too little data for that many weights."),
               IQ("Senior", "You have a budget for either 5,000 more labels or a month of model work. How do you decide?", "Learning curve, error analysis, label cost and quality.", "I draw a learning curve: train on a quarter, half and all of the data. If validation is still climbing steeply, more labels will pay. In my project, frozen features went from 75 % to 81 % between 500 and 3,000 images, so growth was slowing. Then I read the errors. If they sit in two classes, 500 targeted labels may beat 5,000 random ones. If they are label errors, I fix those first. Usually the best plan is a few days of model work to have a strong pretrained baseline, then labels chosen where that model is unsure.", "**Likely follow-up:** *How do you choose those images?* Those with the lowest confidence, plus a random share so that the sample does not become one-sided.")])
emit(L, "courses/dl/lessons/10_projects/10.2.js", "Project: Image Classification with Transfer Learning")
